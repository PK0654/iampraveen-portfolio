import { COLORS } from '../data/colors';
export type RGB = [number, number, number];
export const toRgb = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const toHex = (c: number[]) => '#' + c.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** t > 0 mixes toward white, t < 0 toward black */
export const shade = (h: string, t: number) => toHex(toRgb(h).map((v) => (t > 0 ? v + (255 - v) * t : v * (1 + t))));
/** Every outfit score asks about the same few colours, so answers are kept. */
const memo = <T,>(f: (h: string) => T) => { const m = new Map<string, T>(); return (h: string) => { let v = m.get(h); if (v === undefined) { if (m.size > 4000) m.clear(); m.set(h, (v = f(h))); } return v; }; };
const labOf = memo((h) => toLab(toRgb(h)));
export const lab = (h: string | RGB): RGB => (typeof h === 'string' ? labOf(h) : toLab(h));
function toLab(c: RGB): RGB {
  const [r, g, b] = c.map((v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export function lch(h: string) { const [L, a, b] = lab(h); return { L, C: Math.hypot(a, b), H: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 }; }
export const dist = (a: string, b: string) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
export const nameOf = memo((h) => COLORS.reduce((best, c) => { const d = dist(h, c.hex); return d < best.d ? { d, n: c.name } : best; }, { d: 1e9, n: '' }).n);
export const isDark = (h: string) => lab(h)[0] < 58;
const EASY = new Set(['Navy', 'Midnight', 'Denim', 'Light Denim', 'Camel', 'Sand', 'Tan', 'Coffee', 'Espresso', 'Khaki', 'Stone', 'Oat', 'Ivory']);
export const isNeutral = memo((h) => lch(h).C < 13 || EASY.has(nameOf(h)));

/** 0 to 1. How well a set of colours sits together: hue relationship, light/dark contrast, and not too many loud notes. */
export function harmony(hexes: string[]): number {
  const u = [...new Set(hexes)];
  if (u.length < 2) return u.length ? 0.72 : 0;
  const loud = u.filter((h) => !isNeutral(h)).map(lch);
  let hue = 0.86, n = 1;
  for (let i = 0; i < loud.length; i++) for (let j = i + 1; j < loud.length; j++) {
    const d = Math.abs(loud[i].H - loud[j].H), x = d > 180 ? 360 - d : d;
    const s = x < 28 ? 0.92 : x < 60 ? 0.78 : x < 105 ? 0.5 : x < 145 ? 0.62 : 0.88;
    const clash = Math.min(loud[i].C, loud[j].C) > 55 ? 0.12 : 0;
    hue += s - clash; n++;
  }
  const Ls = u.map((h) => lab(h)[0]), spread = Math.max(...Ls) - Math.min(...Ls);
  const contrast = spread > 65 ? 1 : spread > 35 ? 0.92 : spread > 18 ? 0.72 : 0.5;
  const crowd = Math.max(0, loud.length - 2) * 0.14;
  return Math.max(0, Math.min(1, (hue / n) * 0.66 + contrast * 0.34 - crowd));
}
export type Recipe = { colors: string[]; name: string; score: number };
const list = (a: string[]) => (a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
/** Colour recipes built around a palette. Deterministic so a person's Drop Book never changes under them. */
export function recipes(power: string[], neutrals: string[], max = 48): Recipe[] {
  const all = [...power, ...neutrals], out: Recipe[] = [], seen = new Set<string>();
  const hex = (n: string) => COLORS.find((c) => c.name === n)!.hex;
  const add = (names: string[]) => { const k = [...names].sort().join(); if (new Set(names).size < names.length || seen.has(k)) return; seen.add(k); const colors = names.map(hex); out.push({ colors, name: list(names), score: harmony(colors) }); };
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) add([all[i], all[j]]);
  for (let i = 0; i < power.length; i++) for (const n of [...neutrals, 'Navy', 'Sand', 'Charcoal', 'Ivory']) add([power[i], n, power[(i + 3) % power.length]]);
  for (let i = 0; i < power.length; i++) add([power[i], neutrals[i % 2], power[(i + 4) % power.length], ['Navy', 'Camel', 'Grey'][i % 3]]);
  const use: Record<string, number> = {}, pick: Recipe[] = [];
  for (const rx of out.sort((a, b) => b.score - a.score)) {
    if (rx.colors.some((c) => (use[c] ?? 0) > 12) || pick.filter((p) => p.colors.length === rx.colors.length).length >= max / 2.4) continue;
    rx.colors.forEach((c) => (use[c] = (use[c] ?? 0) + 1)); pick.push(rx); if (pick.length >= max) break;
  }
  return pick;
}
