export interface BrandPalette {
  primary: string;
  dark: string;
  accent: string;
  surface: string;
}
type RGB = [number, number, number];
function hex(rgb: RGB) {
  return (
    '#' +
    rgb
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
function mix(a: RGB, b: RGB, t: number): RGB {
  return a.map((v, i) => v * (1 - t) + b[i] * t) as RGB;
}
function luminance(rgb: RGB) {
  return rgb
    .map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    })
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
}
/** Ignore transparent/white background pixels; favor repeated, colorful logo pixels. */
export function paletteFromPixels(pixels: ArrayLike<number>): BrandPalette | null {
  const buckets = new Map<string, { rgb: RGB; count: number; score: number }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 180) continue;
    const rgb: [number, number, number] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const max = Math.max(...rgb),
      min = Math.min(...rgb);
    if (min > 235) continue;
    const key = rgb.map((v) => Math.round(v / 32)).join(',');
    const entry = buckets.get(key) || { rgb, count: 0, score: 0 };
    entry.count++;
    entry.score += 1 + (max - min) / 90;
    buckets.set(key, entry);
  }
  const colors = [...buckets.values()].sort((a, b) => b.score - a.score);
  if (!colors.length) return null;
  let primary: RGB = colors[0].rgb;
  // Buttons keep readable white text even for very bright logo colors.
  for (let i = 0; i < 20 && 1.05 / (luminance(primary) + 0.05) < 4.5; i++)
    primary = mix(primary, [0, 0, 0], 0.08);
  const secondary = colors.find(
    (c) => c.rgb.reduce((n, v, i) => n + Math.abs(v - colors[0].rgb[i]), 0) > 140,
  )?.rgb;
  return {
    primary: hex(primary),
    dark: hex(mix(primary, [0, 0, 0], 0.38)),
    accent: hex(secondary || mix(colors[0].rgb, [255, 255, 255], 0.6)),
    surface: hex(mix(primary, [255, 255, 255], 0.96)),
  };
}
