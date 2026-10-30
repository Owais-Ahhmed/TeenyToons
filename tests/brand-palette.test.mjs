import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paletteFromPixels } from '../src/app/core/models/brand-palette.ts';
const repeat = (pixel, count) => Array.from({ length: count }, () => pixel).flat();
test('white/transparent backgrounds do not override the colored logo', () => {
  const result = paletteFromPixels([
    ...repeat([255, 255, 255, 255], 100),
    ...repeat([255, 0, 0, 0], 50),
    ...repeat([30, 100, 50, 255], 10),
  ]);
  assert.equal(result.primary, '#1e6432');
});
test('all-white or transparent images retain the configured fallback theme', () => {
  assert.equal(paletteFromPixels(repeat([255, 255, 255, 255], 20)), null);
  assert.equal(paletteFromPixels(repeat([20, 50, 80, 0], 20)), null);
});
test('bright logo colors are darkened enough for white button text', () => {
  const result = paletteFromPixels(repeat([250, 220, 20, 255], 10));
  const rgb = result.primary
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16) / 255);
  const l = rgb
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  assert.ok(1.05 / (l + 0.05) >= 4.5);
});
test('monochrome logos generate a neutral brand rather than an unrelated color', () =>
  assert.equal(paletteFromPixels(repeat([0, 0, 0, 255], 10)).primary, '#000000'));
