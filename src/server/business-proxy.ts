import { Router } from 'express';
import { environment } from '../environments/environment';
import { BUSINESS_CONFIG } from '../app/config/business.config';
import { loginWithCredentials } from './business-auth';

/** Fixed-purpose proxy. Privileged credentials and tokens never reach the browser. */
export const businessProxy = Router();
let tokenPromise: Promise<string> | undefined;
let tokenExpires = 0;
let logoSource = '';
let logoCache: { source: string; bytes: Buffer; type: string; expires: number } | undefined;
let logoRequest:
  Promise<{ source: string; bytes: Buffer; type: string; expires: number }> | undefined;
businessProxy.get('/business-logo', async (req, res) => {
  if (req.query['code'] !== BUSINESS_CONFIG.shortCode || !logoSource) {
    res.sendStatus(404);
    return;
  }
  try {
    const source = logoSource;
    if (!logoCache || logoCache.source !== source || logoCache.expires < Date.now()) {
      if (!logoRequest)
        logoRequest = (async () => {
          const response = await fetch(source, {
            signal: AbortSignal.timeout(10000),
            redirect: 'error',
          });
          const type = (response.headers.get('content-type') || '').split(';')[0];
          if (
            !response.ok ||
            !['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'].includes(type)
          )
            throw new Error();
          const reader = response.body?.getReader();
          if (!reader) throw new Error();
          const chunks: Uint8Array[] = [];
          let size = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 2 * 1024 * 1024) {
              await reader.cancel();
              throw new Error();
            }
            chunks.push(value);
          }
          return { source, bytes: Buffer.concat(chunks), type, expires: Date.now() + 600000 };
        })().finally(() => {
          logoRequest = undefined;
        });
      logoCache = await logoRequest;
    }
    res.setHeader('Content-Type', logoCache.type);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.send(logoCache.bytes);
  } catch {
    res.sendStatus(502);
  }
});
async function login(): Promise<string> {
  const token = await loginWithCredentials(environment.apiBaseUrl, {
    userName: process.env['POS_AUTH_USERNAME'],
    password: process.env['POS_AUTH_PASSWORD'],
  });
  tokenExpires = Date.now() + 4 * 60 * 1000;
  return token;
}
async function authToken() {
  if (!tokenPromise || Date.now() >= tokenExpires) {
    tokenExpires = Date.now() + 15000;
    tokenPromise = login().catch((e) => {
      tokenPromise = undefined;
      throw e;
    });
  }
  return tokenPromise;
}
businessProxy.get('/business', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.query['code'] !== BUSINESS_CONFIG.shortCode) {
    res.status(400).json({ message: 'Unknown storefront.' });
    return;
  }
  try {
    const call = async () =>
      fetch(
        `${environment.apiBaseUrl}/businessService/Business/GetBusinessByShortCode?code=${encodeURIComponent(BUSINESS_CONFIG.shortCode)}`,
        {
          headers: { Authorization: `Bearer ${await authToken()}` },
          signal: AbortSignal.timeout(15000),
        },
      );
    let response = await call();
    if (response.status === 401) {
      tokenPromise = undefined;
      response = await call();
    }
    if (!response.ok) {
      res.status(502).json({ message: 'Business service is unavailable.' });
      return;
    }
    const data = await response.json();
    let logo: string | null = null;
    logoSource = '';
    if (typeof data.logo === 'string' && data.logo) {
      try {
        const url = new URL(data.logo, new URL(environment.apiBaseUrl).origin);
        if (url.origin === new URL(environment.apiBaseUrl).origin) {
          logoSource = url.href;
          logo = `/storefront-api/business-logo?code=${encodeURIComponent(BUSINESS_CONFIG.shortCode)}`;
        } else if (url.protocol === 'https:') {
          logoSource = '';
          logo = url.href;
        }
      } catch {
        /* Invalid logo uses the business-name fallback. */
      }
    } else logoSource = '';
    // Some business responses use city IDs. Enrich only this business's known branches.
    const locationCities = new Map<string, string>();
    if (
      (data.businessLocations ?? []).some(
        (l: Record<string, unknown>) =>
          typeof l['city'] === 'string' && /^[0-9a-f-]{36}$/i.test(l['city'] as string),
      )
    ) {
      try {
        const citiesResponse = await fetch(
          `${environment.apiBaseUrl}/businessService/BusinessLocation/get-business-location-list?BusinessId=${encodeURIComponent(data.id)}`,
          {
            headers: { Authorization: `Bearer ${await authToken()}` },
            signal: AbortSignal.timeout(8000),
          },
        );
        if (citiesResponse.ok) {
          const locations = await citiesResponse.json();
          for (const row of locations.data ?? []) {
            if (
              row.businessId === data.id &&
              typeof row.city === 'string' &&
              !/^[0-9a-f-]{36}$/i.test(row.city)
            )
              locationCities.set(row.id, row.city);
          }
        }
      } catch {
        /* The primary business lookup still works if city enrichment is unavailable. */
      }
    }
    // Expose only the public storefront fields, not tax or audit records.
    res.json({
      id: data.id,
      name: data.name,
      shortCode: data.shortCode,
      logo,
      published: data.published,
      deleted: data.deleted,
      businessLocations: (data.businessLocations ?? []).map((l: Record<string, unknown>) => ({
        id: l['id'],
        name: l['name'],
        address: l['address'],
        phone: l['phone'],
        city:
          locationCities.get(String(l['id'])) ||
          (typeof l['city'] === 'string' && !/^[0-9a-f-]{36}$/i.test(l['city']) ? l['city'] : ''),
        published: l['published'],
        deleted: l['deleted'],
      })),
    });
  } catch {
    res
      .status(503)
      .json({ message: 'Business lookup is unavailable. Check server authentication settings.' });
  }
});

