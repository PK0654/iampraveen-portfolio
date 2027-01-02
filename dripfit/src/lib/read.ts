import type { Audience } from '../data/taxonomy';
import { free, newCanvas, offPage } from './canvas';
import { crop, mainColor, toBlob, toCanvas } from './images';
import { clothOf, type Cloth } from './look';
import { detect, findMask, loadVision, smartCut, type Box, type Detection, type Mask } from './vision';
import { readTop } from '../twin/photo';

/** Everything DRIPFIT works out from one photo. Pictures are kept as files and the mask as bytes, so 30 of them fit in a phone's memory. */
export type Small = { w: number; h: number; a: Uint8Array };
export type Reading = {
  /** the photo itself, and the piece cut out of it (or the photo again when there was no cut-out) */
  raw: Blob; art: Blob; ratio: number;
  cut: { mask: Small; box: Box; touches: string[] } | null; det: Detection; color: string; cloth: Cloth;
  /** sleeve length over chest width, when the outline shows it */
  sleeve?: number;
};
export type Source = Blob | ImageBitmap;
export type Ask = { id: number } & ({ op: 'warm' } | { op: 'read'; src: Source; smart: boolean; audience: Audience; max: number } | { op: 'mask'; src: Source; tap?: { x: number; y: number } } | { op: 'detect'; raw: Blob; art: Blob | null; box: Box | null; audience: Audience });
export type Answer = { id: number; ok?: unknown; no?: string; /** the photo couldn't be decoded here; the page may still manage it */ undecoded?: boolean };

export const small = (m: Mask): Small => ({ w: m.w, h: m.h, a: Uint8Array.from(m.a, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255)) });
export const big = (m: Small): Mask => ({ w: m.w, h: m.h, a: Float32Array.from(m.a, (v) => v / 255) });
/** Breathe between heavy steps, so the page can paint when this runs on it. */
const rest = () => (offPage ? Promise.resolve() : new Promise<void>((r) => setTimeout(r, 0)));

export class Undecoded extends Error {}
export async function open(src: Source, max: number): Promise<HTMLCanvasElement> {
  if (!offPage && src instanceof Blob) return toCanvas(src, max);
  let b: ImageBitmap; try { b = src instanceof Blob ? await createImageBitmap(src) : src; } catch { throw new Undecoded('This file is not a photo the browser can open.'); }
  const k = Math.min(1, max / Math.max(b.width, b.height)), c = newCanvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k))), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0, c.width, c.height); b.close(); return c;
}
const sleeveOf = (art: HTMLCanvasElement) => { const k = Math.min(1, 300 / Math.max(art.width, art.height)), c = newCanvas(Math.max(8, Math.round(art.width * k)), Math.max(8, Math.round(art.height * k))), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(art, 0, 0, c.width, c.height); const t = readTop({ w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }); free(c); return t?.sleeve; };

export async function readPhoto(src: Source, smart: boolean, audience: Audience, max: number): Promise<Reading> {
  const raw = await open(src, max); await rest();
  const cut = smart ? await smartCut(raw).catch(() => null) : null; await rest();
  const det = await detect(raw, cut, audience); await rest();
  const art = cut?.canvas ?? raw, mid = cut ? null : crop(raw, raw.width * 0.22, raw.height * 0.22, raw.width * 0.56, raw.height * 0.56);
  let sleeve: number | undefined; if (cut) try { sleeve = sleeveOf(art); } catch { /* not the outline of a top */ }
  const r: Reading = { raw: await toBlob(raw, 'image/jpeg'), art: await toBlob(art, cut ? 'image/png' : 'image/jpeg'), ratio: +(art.height / art.width).toFixed(3), cut: cut && { mask: small(cut.mask), box: cut.box, touches: cut.touches }, det, color: mainColor(mid ?? art), cloth: cut ? clothOf(art) : { pattern: 'plain' }, sleeve };
  free(raw, cut?.canvas, mid); return r;
}
/** The same work, wherever it runs: in the photo worker, or on the page when a browser won't start one. */
export async function perform(q: Ask): Promise<unknown> {
  if (q.op === 'warm') return loadVision();
  if (q.op === 'read') return readPhoto(q.src, q.smart, q.audience, q.max);
  if (q.op === 'mask') { const c = await open(q.src, 4096), m = await findMask(c, q.tap); free(c); return m && small(m); }
  const c = await open(q.raw, 4096), a = q.art && q.box ? await open(q.art, 4096) : null, d = await detect(c, a && { canvas: a, box: q.box!, mask: { w: 1, h: 1, a: new Float32Array(1) }, touches: [] }, q.audience); free(c, a); return d;
}
