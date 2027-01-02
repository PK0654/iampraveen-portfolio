import { dist } from './color';
import { newCanvas, offPage } from './canvas';
import { useEffect, useState } from 'react';
import { lab, toHex, type RGB } from './color';
/* Photos live in IndexedDB, with a memory fallback for private windows. */
const mem = new Map<string, Blob>(), urls = new Map<string, string>();
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('dripfit', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('img', mode), r = f(t.objectStore('img')); t.oncomplete = () => { ok(r.result); db.close(); }; t.onerror = t.onabort = () => { no(t.error); db.close(); }; }); }
/** False once a photo could not be written to this device. It then lasts only until the page closes, and the owner is told. */
export let kept = true;
export async function putImage(b: Blob, id = 'i' + Math.random().toString(36).slice(2) + Date.now().toString(36)) { mem.set(id, b); try { await tx('readwrite', (s) => s.put(b, id)); } catch { /* stays in memory */ kept = false; } return id; }
export async function getImage(id: string): Promise<Blob | undefined> { if (mem.has(id)) return mem.get(id); try { const b = await tx<Blob>('readonly', (s) => s.get(id)); if (b) mem.set(id, b); return b; } catch { return undefined; } }
export async function clearImages() { mem.clear(); urls.clear(); try { await tx('readwrite', (s) => s.clear()); } catch { /* nothing stored */ } }
export async function imageUrl(id: string) { if (urls.has(id)) return urls.get(id)!; const b = await getImage(id); if (!b) return ''; const u = URL.createObjectURL(b); urls.set(id, u); return u; }
export function useImage(id?: string) { const [u, set] = useState(id ? (urls.get(id) ?? '') : ''); useEffect(() => { let on = true; if (!id) set(''); else imageUrl(id).then((x) => on && set(x)); return () => { on = false; }; }, [id]); return u; }
/** Like useImage, but says when the photo is gone from this browser instead of leaving a hole. */
export function usePhoto(id?: string): { url: string; gone: boolean } { const [s, set] = useState({ id, url: id ? (urls.get(id) ?? '') : '', gone: false }); useEffect(() => { let on = true; if (!id) set({ id, url: '', gone: false }); else imageUrl(id).then((url) => on && set({ id, url, gone: !url })); return () => { on = false; }; }, [id]); /* never show the last item's photo for a new item */ return s.id === id ? s : { url: id ? (urls.get(id) ?? '') : '', gone: false }; }
export const toDataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(b); });

export const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('This file is not a photo the browser can open.')); i.src = src; });
export async function toCanvas(src: Blob | string, max = 900) {
  const u = typeof src === 'string' ? src : URL.createObjectURL(src);
  try { const i = await loadImg(u), k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = newCanvas(Math.max(1, Math.round(i.naturalWidth * k)), Math.max(1, Math.round(i.naturalHeight * k))); c.getContext('2d', { willReadFrequently: true })!.drawImage(i, 0, 0, c.width, c.height); return c; }
  finally { if (typeof src !== 'string') URL.revokeObjectURL(u); }
}
export const toBlob = (c: HTMLCanvasElement, type = 'image/png') => (offPage ? (c as unknown as OffscreenCanvas).convertToBlob({ type, quality: 0.9 }) : new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not save the image.'))), type, 0.9)));
export function crop(c: HTMLCanvasElement, x: number, y: number, w: number, h: number) { const o = newCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); o.getContext('2d', { willReadFrequently: true })!.drawImage(c, x, y, w, h, 0, 0, o.width, o.height); return o; }

/** Plain-background mask: flood in from the edges. Returns null when the background is not plain. Shadows count as background, cloth never does unless it matches the wall. */
export type Flood = { w: number; h: number; a: Float32Array; /** surely background */ out: Float32Array; /** surely garment: a different colour, not just a shadow */ inn: Float32Array };
export function floodFill(src: HTMLCanvasElement): Flood | null {
  const W = src.width, H = src.height, d = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H).data, N = W * H;
  const edge: number[] = []; for (let x = 0; x < W; x += 3) edge.push(x, (H - 1) * W + x); for (let y = 0; y < H; y += 3) edge.push(y * W, y * W + W - 1);
  // cluster the border colours: up to 3 background tones
  const seeds: { c: number[]; n: number }[] = [];
  for (const p of edge) { const c = [d[p * 4], d[p * 4 + 1], d[p * 4 + 2]], s = seeds.find((z) => Math.hypot(z.c[0] - c[0], z.c[1] - c[1], z.c[2] - c[2]) < 34); if (s) { s.n++; s.c = s.c.map((v, i) => v + (c[i] - v) / s.n); } else seeds.push({ c, n: 1 }); }
  const bg = seeds.sort((a, b) => b.n - a.n).slice(0, 3).filter((s) => s.n > edge.length * 0.08);
  if (!bg.length || bg.reduce((a, s) => a + s.n, 0) < edge.length * 0.62) return null;
  const a = new Float32Array(N).fill(1), stack = edge.slice(); let gone = 0;
  const near = (p: number) => { let m = 1e9; for (const s of bg) m = Math.min(m, Math.hypot(d[p * 4] - s.c[0], d[p * 4 + 1] - s.c[1], d[p * 4 + 2] - s.c[2])); return m; };
  while (stack.length) {
    const p = stack.pop()!; if (!a[p] || near(p) > 34) continue; a[p] = 0; gone++;
    const x = p % W; if (x) stack.push(p - 1); if (x < W - 1) stack.push(p + 1); if (p >= W) stack.push(p - W); if (p < N - W) stack.push(p + W);
  }
  if (gone / N < 0.06 || gone / N > 0.97) return null;
  const out = new Float32Array(N), inn = new Float32Array(N), lum = (c: number[]) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  // a shadow is the background made darker, so it keeps the background's colour direction; real cloth does not
  for (let p = 0; p < N; p++) { if (!a[p]) { if (near(p) < 17) out[p] = 1; continue; } let shade = false; const c = [d[p * 4], d[p * 4 + 1], d[p * 4 + 2]]; for (const s of bg) { const k = lum(c) / (lum(s.c) || 1); if (k > 0.4 && k < 1.16 && Math.hypot(c[0] - s.c[0] * k, c[1] - s.c[1] * k, c[2] - s.c[2] * k) < 32) { shade = true; break; } } if (!shade) inn[p] = 1; }
  return { w: W, h: H, a, out, inn };
}
/** Most common colour, weighted to the middle of the photo, ignoring transparent pixels. */
export function mainColor(c: HTMLCanvasElement): string {
  const W = c.width, H = c.height, d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H).data, bins = new Map<number, number[]>();
  const step = Math.max(1, Math.round(Math.sqrt((W * H) / 9000)));
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) { const p = (y * W + x) * 4; if (d[p + 3] < 200) continue; const w = 1.3 - Math.hypot(x / W - 0.5, y / H - 0.5), k = ((d[p] >> 5) << 6) | ((d[p + 1] >> 5) << 3) | (d[p + 2] >> 5), b = bins.get(k) ?? [0, 0, 0, 0]; b[0] += d[p] * w; b[1] += d[p + 1] * w; b[2] += d[p + 2] * w; b[3] += w; bins.set(k, b); }
  const top = [...bins.values()].sort((a, b) => b[3] - a[3])[0]; return top ? toHex(top.slice(0, 3).map((v) => v / top[3])) : '#8c8f94';
}
const median = (a: number[]) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
const med = (p: RGB[]): RGB => [0, 1, 2].map((i) => median(p.map((c) => c[i]))) as RGB;
export type FaceRead = { skin: string; hair: string; eyes: string; lips: string; sure: boolean };
/** Reads tones from a face framed in the oval guide. Samples real pixels from set zones; there is no face detection. */
export function readFace(c: HTMLCanvasElement): FaceRead {
  const W = c.width, H = c.height, g = c.getContext('2d', { willReadFrequently: true })!;
  const zone = (x: number, y: number, w: number, h: number) => { const d = g.getImageData(Math.round(x * W), Math.round(y * H), Math.max(2, Math.round(w * W)), Math.max(2, Math.round(h * H))).data, o: RGB[] = []; for (let i = 0; i < d.length; i += 16) o.push([d[i], d[i + 1], d[i + 2]]); return o; };
  const isSkin = ([r, gg, b]: RGB) => { const cb = 128 - 0.169 * r - 0.331 * gg + 0.5 * b, cr = 128 + 0.5 * r - 0.419 * gg - 0.081 * b; return cb > 76 && cb < 130 && cr > 132 && cr < 178; };
  const face = [...zone(0.32, 0.5, 0.12, 0.12), ...zone(0.56, 0.5, 0.12, 0.12), ...zone(0.42, 0.29, 0.16, 0.07)], sk = face.filter(isSkin), sure = sk.length > face.length * 0.45;
  const darkest = (p: RGB[], f: number) => p.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]).slice(0, Math.max(3, Math.floor(p.length * f)));
  const skin = toHex(med(sk.length > 8 ? sk : face)), seen = toHex(med(darkest([...zone(0.33, 0.37, 0.11, 0.1), ...zone(0.56, 0.37, 0.11, 0.1)], 0.12)));
  // an iris that reads as skin means the eyes were not where I looked: say brown rather than give the Twin skin-coloured eyes
  const eyes = dist(seen, skin) < 14 ? '#3b2417' : seen;
  return { skin, eyes, hair: toHex(med(darkest(zone(0.34, 0.08, 0.32, 0.12), 0.5))), lips: toHex(med(zone(0.44, 0.69, 0.12, 0.04))), sure };
}
export { lab };
