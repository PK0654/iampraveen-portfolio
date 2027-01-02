/**
 * On-device vision. Two open models run in the browser through MediaPipe (Apache-2.0): one separates the garment from its
 * background, one describes the picture so a small classifier trained for DRIPFIT can say what the piece is.
 * Nothing is uploaded. Both load on first use.
 */
import type { ImageEmbedder, InteractiveSegmenter } from '@mediapipe/tasks-vision';
import { CATEGORIES, KINDS, type Audience, type Kind } from '../data/taxonomy';
import { newCanvas, offPage } from './canvas';
import { crop, floodFill } from './images';
import { twoLegs } from './look';

const asset = (f: string) => new URL('vision/' + f, offPage ? self.location.href.replace(/(assets|src\/lib)\/[^/]*$/, '') : document.baseURI).href;
const files = { wasmLoaderPath: '', wasmBinaryPath: '' };
const lib = () => { files.wasmLoaderPath = asset(offPage ? 'vision_wasm_module_internal.js' : 'vision_wasm_internal.js'); files.wasmBinaryPath = asset('vision_wasm_internal.wasm'); return import('@mediapipe/tasks-vision'); };
const lazy = <X,>(make: () => Promise<X>) => { let p: Promise<X> | null = null; return () => (p ??= make().catch((e) => { p = null; throw e; })); };
const segmenter = lazy<InteractiveSegmenter>(async () => { const m = await lib(); return m.InteractiveSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: asset('segment.tflite'), delegate: 'CPU' }, outputCategoryMask: false, outputConfidenceMasks: true }); });
const embedder = lazy<ImageEmbedder>(async () => { const m = await lib(); return m.ImageEmbedder.createFromOptions(files, { baseOptions: { modelAssetPath: asset('embed.tflite'), delegate: 'CPU' }, runningMode: 'IMAGE', l2Normalize: true }); });
type Head = { kinds: Kind[]; hidden: number; a: string; as_: number[]; ab: number[]; b: string; bs: number[]; bb: number[]; t: number; sure: number; margin: number };
export type Net = Head & { A: Int8Array; B: Int8Array };
const bytes = (b: string) => Int8Array.from(atob(b), (c) => c.charCodeAt(0));
export const openHead = (h: Head): Net => ({ ...h, A: bytes(h.a), B: bytes(h.b) });
const head = lazy(async () => openHead((await (await fetch(asset('garments.json'))).json()) as Head));
/** Load both models and the classifier. Resolves when they are ready, and fails if none of them will run here. */
export const loadVision = async () => { const r = await Promise.allSettled([segmenter(), embedder(), head()]); if (r.every((x) => x.status === 'rejected')) throw (r[0] as PromiseRejectedResult).reason; if (offPage && r.some((x) => x.status === 'rejected')) throw new Error('A model did not load in the background.'); };

export type Mask = { w: number; h: number; a: Float32Array };
export type Cut = { canvas: HTMLCanvasElement; mask: Mask; box: Box; touches: string[] };
export type Box = { x: number; y: number; w: number; h: number };

/* ---- masks ---- */
const at = (m: Mask, x: number, y: number) => m.a[y * m.w + x];
function resize(m: Mask, w: number, h: number): Mask {
  if (m.w === w && m.h === h) return m; const a = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const v = Math.max(0, Math.min(m.h - 1.001, ((y + 0.5) * m.h) / h - 0.5)), j = v | 0, q = v - j; for (let x = 0; x < w; x++) { const u = Math.max(0, Math.min(m.w - 1.001, ((x + 0.5) * m.w) / w - 0.5)), i = u | 0, p = u - i; a[y * w + x] = (at(m, i, j) * (1 - p) + at(m, i + 1, j) * p) * (1 - q) + (at(m, i, j + 1) * (1 - p) + at(m, i + 1, j + 1) * p) * q; } }
  return { w, h, a };
}
function blur(a: Float32Array, w: number, h: number, r: number) {
  const o = new Float32Array(a.length), t = new Float32Array(a.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * w + Math.max(0, Math.min(w - 1, x))]; for (let x = 0; x < w; x++) { t[y * w + x] = s / n; s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.max(0, Math.min(h - 1, y)) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return o;
}
/** Guided filter: pulls a soft mask onto the real edges in the photo, so cuffs and collars keep their outline. */
function snapToEdges(m: Mask, src: HTMLCanvasElement, r: number, eps = 0.0008): Mask {
  const { w, h } = m, d = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data, I = new Float32Array(w * h), mul = (a: Float32Array, b: Float32Array) => a.map((v, i) => v * b[i]);
  for (let i = 0; i < I.length; i++) I[i] = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255;
  const mI = blur(I, w, h, r), mp = blur(m.a, w, h, r), cII = blur(mul(I, I), w, h, r), cIp = blur(mul(I, m.a), w, h, r), A = new Float32Array(I.length), B = new Float32Array(I.length);
  for (let i = 0; i < I.length; i++) { A[i] = (cIp[i] - mI[i] * mp[i]) / (cII[i] - mI[i] * mI[i] + eps); B[i] = mp[i] - A[i] * mI[i]; }
  const a = blur(A, w, h, r), b = blur(B, w, h, r), o = new Float32Array(I.length);
  for (let i = 0; i < o.length; i++) { const q = a[i] * I[i] + b[i], sure = m.a[i]; const v = sure > 0.97 ? 1 : sure < 0.02 ? 0 : (q - 0.28) / 0.44; o[i] = Math.max(0, Math.min(1, v)); }
  return { w, h, a: o };
}
/** Drop specks, keep every real part (a pair of shoes is two parts). */
function tidy(m: Mask): Mask {
  const { w, h, a } = m, id = new Int32Array(w * h), size = [0]; let n = 0;
  for (let s = 0; s < a.length; s++) { if (id[s] || a[s] < 0.4) continue; id[s] = ++n; size[n] = 0; const st = [s]; while (st.length) { const p = st.pop()!, x = p % w; size[n]++; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < a.length && !id[q] && a[q] >= 0.4) { id[q] = n; st.push(q); } } }
  const top = Math.max(...size), keep = size.map((s) => s > top * 0.045); if (n < 2) return m;
  const near = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) if (id[i] && keep[id[i]]) { const x = i % w, y = (i / w) | 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) near[Y * w + X] = 1; } }
  return { w, h, a: a.map((v, i) => (near[i] ? v : 0)) };
}
const area = (m: Mask) => { let s = 0; for (const v of m.a) if (v > 0.5) s++; return s / m.a.length; };
const overlap = (a: Mask, b: Mask) => { let i = 0, u = 0, sa = 0, sb = 0; for (let k = 0; k < a.a.length; k++) { const x = a.a[k] > 0.5, y = b.a[k] > 0.5; if (x) sa++; if (y) sb++; if (x && y) i++; if (x || y) u++; } return { iou: i / (u || 1), part: i / (Math.min(sa, sb) || 1) }; };
const union = (a: Mask, b: Mask): Mask => ({ ...a, a: a.a.map((v, i) => Math.max(v, b.a[i])) });
/** How much of the outline of `a` sits inside `b`: 1 means `a` is a detail (a pocket, a print) of `b`. */
const inside = (a: Mask, b: Mask) => { let n = 0, t = 0; const { w, h } = a; for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) { const i = y * w + x; if (a.a[i] <= 0.5) continue; for (const [q, far] of [[i - 1, i - 4], [i + 1, i + 4], [i - w, i - 4 * w], [i + w, i + 4 * w]]) if (a.a[q] <= 0.5) { t++; if (b.a[far] > 0.5) n++; } } return n / (t || 1); };
const border = (m: Mask) => { let n = 0, t = 0; const f = (i: number) => { t++; if (m.a[i] > 0.5) n++; }; for (let x = 0; x < m.w; x++) { f(x); f((m.h - 1) * m.w + x); } for (let y = 0; y < m.h; y++) { f(y * m.w); f(y * m.w + m.w - 1); } return n / t; };

async function ask(src: HTMLCanvasElement, x: number, y: number): Promise<Mask> {
  const s = await segmenter(); return new Promise((ok, no) => { try { s.segment(src, { keypoint: { x, y } }, (r) => { const m = r.confidenceMasks?.[r.confidenceMasks.length - 1]; if (!m) return no(new Error('No mask')); ok({ w: m.width, h: m.height, a: m.getAsFloat32Array().slice() }); }); } catch (e) { no(e); } });
}
/** Find the garment. `tap` (0–1) is where a person says it is; without it, several guesses down the middle are combined. */
export async function findMask(src: HTMLCanvasElement, tap?: { x: number; y: number }): Promise<Mask | null> {
  const k = Math.min(1, 512 / Math.max(src.width, src.height)), W = Math.max(8, Math.round(src.width * k)), H = Math.max(8, Math.round(src.height * k));
  const flood = floodFill(src), at512 = (a: Float32Array) => resize({ w: flood!.w, h: flood!.h, a }, W, H), fm: Mask | null = flood && at512(flood.a); let best: Mask | null = null;
  try {
    // ask at points that lie on the piece, so the gap between two trouser legs is never the starting point
    const pts = tap ? [tap] : [[0.5, 0.5], [0.5, 0.3], [0.5, 0.7], [0.36, 0.5], [0.64, 0.5]].filter(([x, y]) => !fm || at(fm, Math.min(W - 1, (x * W) | 0), Math.min(H - 1, (y * H) | 0)) > 0.5).slice(0, 3).map(([x, y]) => ({ x, y }));
    const got = (await Promise.all((pts.length ? pts : [{ x: 0.5, y: 0.5 }]).map((p) => ask(src, p.x, p.y)))).map((m) => resize(m, W, H)).filter((m) => { const s = area(m); return s > 0.008 && s < 0.97; }).sort((a, b) => area(b) - area(a));
    const good = got.filter((m) => tap || border(m) < 0.62); best = good[0] ?? null; for (const m of good.slice(1)) if (best && overlap(best, m).part > 0.5) best = union(best, m);
  } catch (e) { console.warn('Segmenter unavailable, using the plain-background cut-out.', e); }
  // On a plain background, colour knows two things the model can miss: the gap between trouser legs, and thin parts like straps.
  if (flood && fm) {
    if (!best) best = fm;
    else {
      const o = overlap(best, fm);
      if (o.iou > 0.78) {
        const near = blur(best.a.map((v) => (v > 0.5 ? 1 : 0)), W, H, Math.max(3, Math.round(Math.max(W, H) * 0.022))), out = at512(flood.out).a, inn = at512(flood.inn).a;
        best = { ...best, a: best.a.map((v, i) => (out[i] > 0.5 ? Math.min(v, 1 - out[i]) : inn[i] > 0.5 && near[i] > 0.02 ? Math.max(v, inn[i]) : v)) };
      }
      // the model caught only a pocket or a print: take the whole shape when it is one clean piece
      else if (!tap && o.part > 0.85 && area(fm) > area(best) * 1.25 && area(fm) < 0.85 && border(fm) < 0.12 && area(tidy(fm)) > area(fm) * 0.9 && inside(best, fm) > 0.7) best = tidy(fm);
    }
  }
  return best && area(best) > 0.006 ? tidy(best) : null;
}
/** Apply a mask: soft edges, no background halo, padded, original proportions. */
export function apply(src: HTMLCanvasElement, mask: Mask, box?: Box, soft = true): Cut | null {
  const W = src.width, H = src.height, m = soft ? snapToEdges(resize(mask, W, H), src, Math.max(2, Math.round(Math.max(W, H) / 260))) : resize(mask, W, H), g = src.getContext('2d', { willReadFrequently: true })!, im = g.getImageData(0, 0, W, H), d = im.data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1; const bx = box && { x: Math.round(box.x * W), y: Math.round(box.y * H), X: Math.round((box.x + box.w) * W), Y: Math.round((box.y + box.h) * H) };
  // edge pixels take the colour of the nearest solid cloth so no background shows through
  const col = new Uint8ClampedArray(d); for (let pass = 0; pass < 3; pass++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (m.a[i] <= 0.02 || m.a[i] >= 0.96) continue; let b = i, v = m.a[i]; for (const q of [i - 1, i + 1, i - W, i + W]) if (m.a[q] > v) { v = m.a[q]; b = q; } if (b !== i) { col[i * 4] = col[b * 4]; col[i * 4 + 1] = col[b * 4 + 1]; col[i * 4 + 2] = col[b * 4 + 2]; } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let a = m.a[i]; if (bx && (x < bx.x || x >= bx.X || y < bx.y || y >= bx.Y)) a = 0; if (a > 0.25) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } d[i * 4] = col[i * 4]; d[i * 4 + 1] = col[i * 4 + 1]; d[i * 4 + 2] = col[i * 4 + 2]; d[i * 4 + 3] = a * 255; }
  if (x1 <= x0 || y1 <= y0) return null;
  const all = newCanvas(W, H); all.getContext('2d', { willReadFrequently: true })!.putImageData(im, 0, 0);
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.035), o = newCanvas(x1 - x0 + 1 + pad * 2, y1 - y0 + 1 + pad * 2); o.getContext('2d', { willReadFrequently: true })!.drawImage(all, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1);
  const t = 2, side = (f: (i: number) => number, n: number) => { let c = 0; for (let i = 0; i < n; i++) if (m.a[f(i)] > 0.6) c++; return c / n > 0.05; }, touches = [side((i) => t * W + i, W) && 'top', side((i) => (H - 1 - t) * W + i, W) && 'bottom', side((i) => i * W + t, H) && 'left', side((i) => i * W + W - 1 - t, H) && 'right'].filter((x): x is string => !!x);
  return { canvas: o, mask: m, box: { x: x0 / W, y: y0 / H, w: (x1 - x0 + 1) / W, h: (y1 - y0 + 1) / H }, touches };
}
export async function smartCut(src: HTMLCanvasElement, tap?: { x: number; y: number }): Promise<Cut | null> { const m = await findMask(src, tap); return m && apply(src, m); }

/* ---- what is it? ---- */
export type Guess = { kind: Kind; p: number };
export type Detection = { best: Guess[]; sure: boolean; from: 'model' | 'shape'; /** the category is clear but the type inside it needs a look */ loose?: boolean };
/** Fit a picture into a white square without stretching it: the exact framing the classifier was trained on. */
export function squareUp(c: HTMLCanvasElement, n = 224) { const o = newCanvas(n, n); const g = o.getContext('2d', { willReadFrequently: true })!, k = n / Math.max(c.width, c.height); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.imageSmoothingQuality = 'high'; g.drawImage(c, (n - c.width * k) / 2, (n - c.height * k) / 2, c.width * k, c.height * k); return o; }
export async function embed(c: HTMLCanvasElement) { const e = await embedder(); return Float32Array.from(e.embed(squareUp(c)).embeddings[0].floatEmbedding!); }
/** A small network on top of the image embedding, trained for DRIPFIT on real clothes (docs/CLASSIFIER.md). It looks at the photo and at the cut-out and combines both views. */
export function classify(v: Float32Array[], h: Net): Detection {
  const n = h.kinds.length, H = h.hidden, D = v[0].length, z = new Array<number>(n).fill(0), gelu = (x: number) => { const y = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * y), e = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-y * y); return x * 0.5 * (1 + (x < 0 ? -e : e)); };
  for (const x of v) { const m = new Float64Array(H); for (let j = 0; j < H; j++) { let s = 0; for (let i = 0; i < D; i++) s += h.A[j * D + i] * x[i]; m[j] = gelu(s * h.as_[j] + h.ab[j]); } for (let k = 0; k < n; k++) { let s = 0; for (let j = 0; j < H; j++) s += h.B[k * H + j] * m[j]; z[k] += (s * h.bs[k] + h.bb[k]) / v.length; } }
  const top = Math.max(...z), e = z.map((x) => Math.exp((x - top) / h.t)), sum = e.reduce((a, b) => a + b, 0), best = h.kinds.map((kind, i) => ({ kind, p: e[i] / sum })).sort((a, b) => b.p - a.p);
  return { best, sure: false, from: 'model' };
}
/** Look at the piece twice (in the photo, and cut out on white), then answer with a calibrated confidence. */
export async function detect(src: HTMLCanvasElement, cut?: Cut | null, audience: Audience = 'all'): Promise<Detection> {
  try {
    const h = await head(), views = [cut ? crop(src, ...frame(src, cut.box)) : src, ...(cut ? [cut.canvas] : [])], v: Float32Array[] = []; for (const x of views) v.push(await embed(x));
    return decide(classify(v, h).best, h, { audience, legs: !!cut && twoLegs(cut.canvas) });
  } catch (e) { console.warn('Classifier unavailable; asking the owner instead.', e); return { best: (Object.keys(KINDS) as Kind[]).filter((k) => k !== 'other').map((kind) => ({ kind, p: 0 })), sure: false, from: 'shape' }; }
}
/** Turn raw guesses into an answer. A skirt or dress is ruled out when the wardrobe has none, and when the piece plainly has two legs. */
export function decide(raw: Guess[], h: Pick<Head, 'sure' | 'margin'>, o: { audience?: Audience; legs?: boolean } = {}): Detection {
  let best = raw.filter((g) => !(['dress', 'skirt'].includes(g.kind) && (o.audience === 'men' || o.legs))); const sum = best.reduce((a, b) => a + b.p, 0) || 1, lost = 1 - sum; best = best.map((g) => ({ ...g, p: g.p / sum }));
  const by = groups(best), top = by[0], kind = best.find((g) => g.kind === top.kind)!; return { best, from: 'model', sure: lost < 0.5 && top.p >= h.sure && top.p - (by[1]?.p ?? 0) >= h.margin && top.id !== 'others', loose: kind.p < 0.6 };
}
const frame = (c: HTMLCanvasElement, b: Box): [number, number, number, number] => { const p = 0.04, x = Math.max(0, b.x - b.w * p), y = Math.max(0, b.y - b.h * p), X = Math.min(1, b.x + b.w * (1 + p)), Y = Math.min(1, b.y + b.h * (1 + p)); return [x * c.width, y * c.height, (X - x) * c.width, (Y - y) * c.height]; };
/** Add kinds up into categories: being unsure between boots and derbies is still sure about Footwear. */
export const groups = (best: Guess[]) => CATEGORIES.map((c) => ({ id: c.id, label: c.label, p: best.filter((b) => c.kinds.includes(b.kind)).reduce((a, b) => a + b.p, 0), kind: best.find((b) => c.kinds.includes(b.kind))?.kind ?? c.kinds[0] })).sort((a, b) => b.p - a.p);
