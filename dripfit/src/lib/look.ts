import type { Pattern } from '../data/taxonomy';
import { newCanvas } from './canvas';
import { lab, toHex } from './color';

/** What a photo says about the cloth: plain, striped, checked, printed all over, or plain with a graphic on it. Works on the cut-out, so the background never counts. */
export type Cloth = { pattern: Pattern; color2?: string };
const N = 160;
export type Pixels = { w: number; h: number; d: Uint8ClampedArray };
export function readCloth(px: Pixels): Cloth {
  const c = firstLook(px), v = weave(px), lo = Math.min(v.row, v.col), hi = Math.max(v.row, v.col); if (v.n < 6) return c; const two = c.color2 ? c : { ...c, color2: otherTone(px) };
  if (v.sd > 8 && v.busy > 0.84 && ((lo >= 0.265 && lo + hi >= 0.66) || (c.pattern === 'check' && lo >= 0.2))) return { ...two, pattern: 'check' };
  if (c.pattern === 'check') return { ...c, pattern: hi > 0.5 ? 'stripe' : v.busy < 0.8 ? 'graphic' : 'print' }; if (c.pattern === 'stripe' && (hi < 0.3 || v.busy < 0.8)) return { ...c, pattern: v.busy < 0.8 ? 'graphic' : 'print' };
  if (c.pattern === 'print' && (v.busy < 0.8 || v.rim < 0.9 || v.arm < 0.75)) return { ...c, pattern: 'graphic' }; if (c.pattern === 'graphic' && v.busy < 0.15 && c.color2 && sameHue(px, c.color2)) return { pattern: 'plain' }; if (c.pattern === 'plain' && v.sd > 7 && hi < 0.3 && v.busy > 0.6) return { ...two, pattern: 'print' };
  return c;
}
/** A deep fold is the cloth's own colour in shade, not a second colour. */
function sameHue({ w, h, d }: Pixels, other: string) { const l: number[][] = []; for (let y = Math.round(h * 0.3); y < h * 0.8; y += 3) for (let x = Math.round(w * 0.3); x < w * 0.7; x += 3) { const p = (y * w + x) * 4; if (d[p + 3] > 230) l.push(lab([d[p], d[p + 1], d[p + 2]])); } const m = [0, 1, 2].map((k) => l.map((c) => c[k]).sort((a, b) => a - b)[l.length >> 1] ?? 0), o = lab(other), a = Math.hypot(m[1], m[2]), b = Math.hypot(o[1], o[2]); if (a < 14 || b < 10) return a < 8 && b < 8 && Math.abs(m[0] - o[0]) < 22; const t = Math.abs(Math.atan2(m[2], m[1]) - Math.atan2(o[2], o[1])); return Math.min(t, 2 * Math.PI - t) < 0.45; }
/** The colour furthest from the main one that still covers a fair share of the cloth. */
function otherTone({ w, h, d }: Pixels) { const l: number[][] = []; for (let y = Math.round(h * 0.3); y < h * 0.8; y += 2) for (let x = Math.round(w * 0.3); x < w * 0.7; x += 2) { const p = (y * w + x) * 4; if (d[p + 3] > 230) l.push(lab([d[p], d[p + 1], d[p + 2]])); } if (!l.length) return undefined; const m = [0, 1, 2].map((k) => l.map((c) => c[k]).sort((a, b) => a - b)[l.length >> 1]); l.sort((a, b) => Math.hypot(b[0] - m[0], b[1] - m[1], b[2] - m[2]) - Math.hypot(a[0] - m[0], a[1] - m[1], a[2] - m[2])); return labHex(l[Math.floor(l.length * 0.08)]); }
function firstLook({ w, h, d }: Pixels): Cloth {
  const X0 = Math.round(w * 0.3), X1 = Math.round(w * 0.7), Y0 = Math.round(h * 0.26), Y1 = Math.round(h * 0.78), W = X1 - X0, H = Y1 - Y0, L = new Float32Array(W * H), A = new Float32Array(W * H), B = new Float32Array(W * H), on = new Uint8Array(W * H); let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = ((y + Y0) * w + x + X0) * 4; if (d[p + 3] < 230) continue; const c = lab([d[p], d[p + 1], d[p + 2]]), i = y * W + x; L[i] = c[0]; A[i] = c[1]; B[i] = c[2]; on[i] = 1; n++; }
  if (n < W * H * 0.45) return { pattern: 'plain' };
  // two tones: the common one, and the most common one that is clearly a different colour rather than the same cloth in a fold
  const bins = new Map<string, number[]>(); for (let i = 0; i < on.length; i++) if (on[i]) { const k = `${Math.round(L[i] / 9)},${Math.round(A[i] / 9)},${Math.round(B[i] / 9)}`, b = bins.get(k) ?? [0, 0, 0, 0]; b[0] += L[i]; b[1] += A[i]; b[2] += B[i]; b[3]++; bins.set(k, b); }
  const tones = [...bins.values()].sort((a, b) => b[3] - a[3]).map((b) => [b[0] / b[3], b[1] / b[3], b[2] / b[3], b[3]]), main = tones[0], far = (c: number[]) => Math.hypot((c[0] - main[0]) * 0.5, c[1] - main[1], c[2] - main[2]), second = tones.filter((t) => far(t) > 15 && t[3] > n * 0.012)[0]; if (!second) return { pattern: 'plain' };
  const other = new Float32Array(W * H); let m = 0; for (let i = 0; i < on.length; i++) if (on[i]) { const c = [L[i], A[i], B[i]]; if (far(c) > 11 && Math.hypot((c[0] - second[0]) * 0.5, c[1] - second[1], c[2] - second[2]) < far(c) * 1.15) { other[i] = 1; m++; } }
  const share = m / n; if (share < 0.045) return { pattern: 'plain' };
  const rows: number[] = [], cols: number[] = []; for (let y = 0; y < H; y++) { let a = 0, b = 0; for (let x = 0; x < W; x++) { a += other[y * W + x]; b += on[y * W + x]; } rows.push(b > W * 0.4 ? a / b : -1); } for (let x = 0; x < W; x++) { let a = 0, b = 0; for (let y = 0; y < H; y++) { a += other[y * W + x]; b += on[y * W + x]; } cols.push(b > H * 0.4 ? a / b : -1); }
  // stripes repeat: count how often the profile along one direction crosses its own middle, and how strongly it swings
  const swing = (v: number[]) => { const u = v.filter((x) => x >= 0), mid = u.reduce((a, b) => a + b, 0) / (u.length || 1), sd = Math.sqrt(u.reduce((a, b) => a + (b - mid) ** 2, 0) / (u.length || 1)); let k = 0, s = 0; for (const x of u) { const t = x > mid + sd * 0.4 ? 1 : x < mid - sd * 0.4 ? -1 : 0; if (t && t !== s) { if (s) k++; s = t; } } return { sd, k }; };
  const r = swing(rows), c = swing(cols), hor = r.sd > 0.16 && r.k >= 4, ver = c.sd > 0.16 && c.k >= 4, q = [...bins.values()].length ? second : main, color2 = labHex(q as number[]);
  if ((hor && ver) || (r.sd > 0.11 && c.sd > 0.11 && r.k >= 5 && c.k >= 5)) return { pattern: 'check', color2 };
  // a graphic sits in one place with plain cloth around it; a print runs to the edges
  let edge = 0, en = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < W * 0.13 || x > W * 0.87 || y > H * 0.88) { const i = y * W + x; if (on[i]) { en++; edge += other[i]; } }
  const e = edge / (en || 1); if (e < share * 0.35) return { pattern: 'graphic', color2 }; if (hor || ver) return { pattern: 'stripe', color2 }; return e > 0.08 && share > 0.1 ? { pattern: 'print', color2 } : { pattern: 'plain' };
}
/** How much of the change in colour runs along rows and along columns, measured in small tiles so hanging cloth may lean a little. Near 1 for stripes, split between the two for a check, low in both for a print. */
export function weave({ w, h, d }: Pixels) {
  const X0 = Math.round(w * 0.24), X1 = Math.round(w * 0.76), Y0 = Math.round(h * 0.3), Y1 = Math.round(h * 0.84), S = Math.max(8, Math.round(Math.min(w, h) * 0.17)); let all = 0, row = 0, col = 0, n = 0, busy = 0, rim = 0, rimBusy = 0;
  for (let y = Y0; y + S <= Y1; y += S >> 1) for (let x = X0; x + S <= X1; x += S >> 1) { const c = new Float32Array(S * S * 3); let full = true; for (let j = 0; j < S && full; j++) for (let i = 0; i < S; i++) { const p = ((y + j) * w + x + i) * 4; if (d[p + 3] < 230) { full = false; break; } const q = lab([d[p], d[p + 1], d[p + 2]]); c.set([q[0] * 0.7, q[1], q[2]], (j * S + i) * 3); } if (!full) continue; const was = all;
    for (let k = 0; k < 3; k++) { const r = new Float32Array(S), v = new Float32Array(S); let m = 0, t = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const e = c[(j * S + i) * 3 + k]; r[j] += e / S; v[i] += e / S; m += e / (S * S); } for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) t += (c[(j * S + i) * 3 + k] - m) ** 2; all += t; for (let i = 0; i < S; i++) { row += (r[i] - m) ** 2 * S; col += (v[i] - m) ** 2 * S; } } n++; if (all - was > S * S * 42) busy++; if (x < w * 0.3 || x + S > w * 0.7 || y + S > h * 0.78) { rim++; if (all - was > S * S * 42) rimBusy++; } }
  // sleeves: an all-over print runs onto them, a chest graphic does not
  let arm = 0, armBusy = 0; for (let y = Math.round(h * 0.04); y + S < h * 0.46; y += S >> 1) for (const x0 of [0, 1, 2, 3].flatMap((k) => [Math.round(k * S * 0.5), w - S - Math.round(k * S * 0.5)])) { let m = 0, q = 0, full = true; for (let j = 0; j < S && full; j++) for (let i = 0; i < S; i++) { const p = ((y + j) * w + x0 + i) * 4; if (d[p + 3] < 230) { full = false; break; } const l = lab([d[p], d[p + 1], d[p + 2]])[0]; m += l; q += l * l; } if (full) { arm++; if (q / (S * S) - (m / (S * S)) ** 2 > 36) armBusy++; } }
  return { arm: arm > 1 ? armBusy / arm : 1, busy: busy / (n || 1), rim: rimBusy / (rim || 1), row: row / (all || 1), col: col / (all || 1), sd: Math.sqrt(all / (n * S * S || 1)), n };
}
const labHex = ([L, a, b]: number[]) => { const fy = (L + 16) / 116, f = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787), x = 0.95047 * f(fy + a / 500), y = f(fy), z = 1.08883 * f(fy - b / 200), g = (v: number) => 255 * (v > 0.0031308 ? 1.055 * v ** (1 / 2.4) - 0.055 : 12.92 * v); return toHex([g(3.2406 * x - 1.5372 * y - 0.4986 * z), g(-0.9689 * x + 1.8758 * y + 0.0415 * z), g(0.0557 * x - 0.204 * y + 1.057 * z)]); };
export function clothOf(c: HTMLCanvasElement): Cloth { const k = N / Math.max(c.width, c.height), o = newCanvas(Math.max(8, Math.round(c.width * k)), Math.max(8, Math.round(c.height * k))); const g = o.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); return readCloth({ w: o.width, h: o.height, d: g.getImageData(0, 0, o.width, o.height).data }); }
/** Trousers show daylight between the legs, a skirt never does. True when the lower half of the cut-out splits in two. */
export function twoLegs(c: HTMLCanvasElement): boolean {
  const o = newCanvas(60, 80); const g = o.getContext('2d', { willReadFrequently: true })!; g.drawImage(c, 0, 0, 60, 80); return splits(g.getImageData(0, 0, 60, 80).data, 60, 80);
}
export function splits(d: Uint8ClampedArray, w: number, h: number) { let n = 0, all = 0; for (let y = Math.round(h * 0.6); y < h * 0.95; y++) { all++; let runs = 0, len = 0, gap = 0, was = false; for (let x = 0; x < w; x++) { const on = d[(y * w + x) * 4 + 3] > 128; if (on) { len++; if (!was && (runs === 0 || gap >= 2)) runs++; gap = 0; } else gap++; was = on; } if (runs === 2 && len > w * 0.15) n++; } return n > all * 0.45; }
