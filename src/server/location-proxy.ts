import { Router } from 'express';

export const locationProxy = Router();
let lastRequest = 0;
const cache = new Map<string, { city: string; area: string; expires: number }>();
locationProxy.post('/reverse-location', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { lat, lng } = req.body ?? {};
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    res.status(400).json({ message: 'Invalid map coordinates.' });
    return;
  }
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) {
    res.json({ city: hit.city, area: hit.area });
    return;
  }
  if (Date.now() - lastRequest < 1100) {
    res.status(429).json({ message: 'Please wait a moment before trying another location.' });
    return;
  }
  lastRequest = Date.now();
  try {
    const base = process.env['GEOCODER_BASE_URL'] || 'https://photon.komoot.io';
    const url = new URL('/reverse', base);
    url.search = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      lang: 'en',
      limit: '1',
    }).toString();
    const result = await fetch(url, {
      headers: { 'User-Agent': 'RestaurantStorefront/1.0 (delivery city lookup)' },
      signal: AbortSignal.timeout(12000),
    });
    if (!result.ok) throw new Error();
    const data = await result.json();
    const p = data.features?.[0]?.properties;
    if (!p) {
      res.status(404).json({ message: 'No address found at this pin.' });
      return;
    }
    if (p.countrycode?.toUpperCase() !== 'PK') {
      res.status(422).json({ message: 'Please select a location in Pakistan.' });
      return;
    }
    const city = p.city || p.town || p.county || p.state || '';
    // Photon spreads neighbourhood details across different fields. Keep the
    // block/sector/phase with the locality so delivery-area matching can be
    // precise instead of stopping at "Gulistan e Johar".
    const parts = [p.locality, p.neighbourhood, p.suburb, p.quarter, p.district, p.block, p.sector]
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      .map(value => value.trim());
    const areaParts = Array.from(new Set(parts));
    if (!areaParts.length && typeof p.name === 'string' && p.name.trim()) areaParts.push(p.name.trim());
    const area = areaParts.join(' ');
    if (!city) throw new Error();
    if (cache.size >= 300) cache.delete(cache.keys().next().value!);
    cache.set(key, { city, area, expires: Date.now() + 86400000 });
    res.json({ city, area });
  } catch {
    res
      .status(502)
      .json({ message: 'Location lookup is unavailable. Choose your city and area manually.' });
  }
});
