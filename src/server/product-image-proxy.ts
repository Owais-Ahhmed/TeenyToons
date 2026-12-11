import { Router } from 'express';
import sharp from 'sharp';
import { environment } from '../environments/environment';

export const productImageProxy = Router();
const cache = new Map<string, { bytes: Buffer; expires: number }>();
const pending = new Map<string, Promise<Buffer>>();
let cacheBytes = 0;
const maxCacheBytes = 32 * 1024 * 1024;

// Concurrent thumbnail sizes share a single upstream download. Originals are
// released after conversion starts; only the bounded thumbnail cache is retained.
const originals = new Map<string, Promise<Buffer>>();
function originalImage(file: string): Promise<Buffer> {
  const existing = originals.get(file);
  if (existing) return existing;
  const request = (async () => {
          const url = new URL(`/Images/Products/${file}`, environment.apiBaseUrl);
          const response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'error' });
          if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error();
          const reader = response.body?.getReader();
          if (!reader) throw new Error();
          const chunks: Uint8Array[] = [];
          let size = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 12 * 1024 * 1024) { await reader.cancel(); throw new Error(); }
            chunks.push(value);
          }

    return Buffer.concat(chunks);
  })().finally(() => originals.delete(file));
  originals.set(file, request);
  return request;
}

productImageProxy.get('/product-image', async (req, res) => {
  const file = String(req.query['file'] || '');
  const width = Number(req.query['width']);
  // Product Service filenames may contain spaces, parentheses, or other
  // ordinary filename characters. Keep path separators out to prevent the
  // proxy from being used to request arbitrary paths.
  if (!/^[^/\\]+\.(png|jpe?g|webp)$/i.test(file) || ![240, 320, 480, 960, 1920, 2560].includes(width)) {
    res.sendStatus(400);
    return;
  }
  const key = `${file}:${width}`;
  try {
    let entry = cache.get(key);
    if (!entry || entry.expires <= Date.now()) {
      let request = pending.get(key);
      if (!request) {
        request = (async () => {
          const original = await originalImage(file);
          return sharp(original, { limitInputPixels: 25000000 })
            .rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
        })().finally(() => pending.delete(key));
        pending.set(key, request);
      }
      const bytes = await request;
      // Another waiter may already have installed this shared result.
      entry = cache.get(key);
      if (!entry || entry.bytes !== bytes) {
        if (entry) { cacheBytes -= entry.bytes.length; cache.delete(key); }
        while (cache.size && cacheBytes + bytes.length > maxCacheBytes) {
          const oldest = cache.keys().next().value!;
          cacheBytes -= cache.get(oldest)!.bytes.length;
          cache.delete(oldest);
        }
        entry = { bytes, expires: Date.now() + 3600000 };
        cache.set(key, entry);
        cacheBytes += bytes.length;
      }
    }
    res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
    res.send(entry.bytes);
  } catch {
    res.sendStatus(502);
  }
});
