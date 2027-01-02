import * as T from 'three';
import { getImage, toCanvas } from '../lib/images';
import { lab, toRgb as hexRgb } from '../lib/color';
import { paint, readLegs, readTop, tileOf, type Read } from './photo';
import { mainColor } from '../lib/images';
import type { Item } from '../lib/store';
import { wornAs } from './assets';
const cache = new Map<string, Promise<T.Texture | null>>();
/** A patch of the real fabric from the owner's photo, mirrored so it repeats cleanly. Used for patterned pieces only. */
export function swatchOf(img: string) {
  let p = cache.get(img);
  if (!p) { p = getImage(img).then(async (b) => { if (!b) return null; const c = await toCanvas(b, 700), s = Math.round(Math.min(c.width, c.height) * 0.3), x = Math.round(c.width * 0.5 + (c.width * 0.04)), y = Math.round(c.height * 0.42), d = c.getContext('2d')!.getImageData(Math.min(x, c.width - s), y, s, s).data; let solid = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 240) solid++; if (solid / (s * s) < 0.97) return null;
    const o = document.createElement('canvas'); o.width = o.height = 512; const g = o.getContext('2d')!; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.save(); g.translate(i ? 512 : 0, j ? 512 : 0); g.scale(i ? -1 : 1, j ? -1 : 1); g.drawImage(c, Math.min(x, c.width - s), y, s, s, 0, 0, 256, 256); g.restore(); }
    const t = new T.CanvasTexture(o); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }).catch(() => null); cache.set(img, p); }
  return p;
}

/** The graphic on a T-shirt or sweatshirt, lifted from the owner's photo: everything on the chest that isn't the cloth's own colour. */
const graphics = new Map<string, Promise<T.Texture | null>>();
export function graphicOf(img: string, color: string) {
  const k = img + color; let p = graphics.get(k);
  if (!p) { p = getImage(img).then(async (b) => {
    if (!b) return null; const c = await toCanvas(b, 700), w = c.width, h = c.height, g0 = c.getContext('2d')!, all = g0.getImageData(0, 0, w, h).data, on = (x: number, y: number) => all[(y * w + x) * 4 + 3] > 200, cx = w >> 1;
    // the body of the garment, below the sleeves
    let l = cx, r = cx; const yy = Math.round(h * 0.72); while (l > 0 && on(l, yy)) l--; while (r < w - 1 && on(r, yy)) r++; if (r - l < w * 0.2) return null; let top = 0; while (top < h * 0.4 && !on(cx, top)) top++;
    const o = document.createElement('canvas'); o.width = 512; o.height = 640; const g = o.getContext('2d', { willReadFrequently: true })!; g.drawImage(c, l, top, r - l, h - top, 0, 0, 512, 640); const im = g.getImageData(0, 0, 512, 640), d = im.data, m = lab(color);
    for (let i = 0, y = 0; y < 640; y++) for (let x = 0; x < 512; x++, i += 4) { const q = lab([d[i], d[i + 1], d[i + 2]]), far = Math.hypot((q[0] - m[0]) * 0.55, q[1] - m[1], q[2] - m[2]), side = Math.min(1, Math.min(x - 34, 478 - x) / 30, (y - 60) / 40, (600 - y) / 40); d[i + 3] = d[i + 3] < 200 ? 0 : 255 * Math.max(0, Math.min(1, (far - 12) / 9)) * Math.max(0, side); }
    g.putImageData(im, 0, 0); const t = new T.CanvasTexture(o); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }).catch(() => null); graphics.set(k, p); }
  return p;
}
const prints = new Map<string, Promise<T.Texture | null>>();
/** A ready-made tileable picture of one garment's cloth. */
export function printOf(url: string) { let p = prints.get(url); if (!p) { p = new T.TextureLoader().loadAsync(url).then((t) => { t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; return t as T.Texture; }).catch(() => null); prints.set(url, p); } return p; }

/** One garment's photo, read once: how it is cut, and its cloth laid out flat for the 3D model. */
export type Photo = { read: Read; cover: number; map: () => T.Texture; tile: T.Texture | null; /** size of the repeat as a share of the chest or waist width */ size: [number, number] };
const photos = new Map<string, Promise<Photo | null>>();
const LEGWEAR = ['jeans', 'chinos', 'trousers', 'cargos', 'joggers', 'shorts'], BODYWEAR = ['tee', 'tank', 'polo', 'camp', 'henley', 'shirt', 'knit', 'turtleneck', 'hoodie', 'kurta', 'dress', 'bomber', 'blazer', 'denimjacket', 'overshirt', 'coat', 'puffer', 'gilet', 'cardigan'];
const lin = (v: number) => ((v / 255) ** 2.2), out = (v: number) => 255 * Math.min(1, v) ** (1 / 2.2);
/** Null when there is no photo, or when its outline can't be matched to this kind of garment (folded, cropped, worn at an angle). The model then falls back to colour and pattern. */
export function photoOf(it: { img?: string; kind: string; was?: string; color: string; pattern: string; material: string }): Promise<Photo | null> {
  const legs = LEGWEAR.includes(it.kind); if (!it.img || ['suit', 'kurtaset'].includes(it.was ?? '') || (!legs && !BODYWEAR.includes(it.kind))) return Promise.resolve(null);
  const key = [it.img, legs, it.color, it.pattern === 'plain' || it.pattern === 'graphic' ? it.pattern : 'pat', it.material === 'Denim'].join(); let p = photos.get(key);
  if (!p) { p = getImage(it.img).then(async (b) => {
    if (!b) return null; const c = await toCanvas(b, 1000), k0 = Math.min(1, 360 / Math.max(c.width, c.height)), s = document.createElement('canvas'); s.width = Math.round(c.width * k0); s.height = Math.round(c.height * k0); const g = s.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, s.width, s.height);
    const small = { w: s.width, h: s.height, d: g.getImageData(0, 0, s.width, s.height).data }, read = legs ? readLegs(small) : readTop(small); if (!read) return null;
    const full = { w: c.width, h: c.height, d: c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data }, k = c.width / s.width, calm = it.pattern === 'plain' || it.pattern === 'graphic', seen = hexRgb(mainColor(c)), want = hexRgb(it.color), gain = [0, 1, 2].map((i) => Math.max(0.2, Math.min(4, lin(want[i]) / Math.max(0.004, lin(seen[i])))));
    // the owner's colour wins: if they corrected what was read from the photo, the cloth shifts with it
    if (Math.hypot(want[0] - seen[0], want[1] - seen[1], want[2] - seen[2]) > 14) for (let i = 0; i < full.d.length; i += 4) for (let j = 0; j < 3; j++) full.d[i + j] = out(lin(full.d[i + j]) * gain[j]);
    const t = tileOf(full, read, !calm, k, want), done = paint(full, read, { k, tile: t, patterned: !calm, graphic: it.pattern === 'graphic', flat: it.pattern !== 'plain' ? 0 : it.material === 'Denim' ? 0.25 : 0.72, drop: ['tee', 'tank', 'knit', 'henley'].includes(it.kind) ? 0.07 : it.kind === 'turtleneck' ? 0.16 : it.kind === 'hoodie' ? 0.09 : 0, main: want }); if (done.cover < 0.8) return null;
    const tex = (px: Uint8ClampedArray, w: number, h: number, rep: boolean) => { const o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0); const q = new T.CanvasTexture(o); q.colorSpace = T.SRGBColorSpace; q.anisotropy = 4; if (rep) q.wrapS = q.wrapT = T.RepeatWrapping; return q; };
    const map = tex(done.px, done.n, done.n, false); map.flipY = false; return { read, cover: done.cover, map: () => map, tile: t && !calm ? tex(t.px, t.w, t.h, true) : null, size: t ? [t.sw, t.sh] : [0.4, 0.4] } as Photo;
  }).catch((e) => { console.warn('photo not mapped', e); return null; }); if (photos.size > 24) photos.delete(photos.keys().next().value!); photos.set(key, p); }
  return p;
}
/** Whether a piece wears its own photo on the Twin. */
export const isMapped = async (i: Item): Promise<boolean> => { const w = wornAs(i)[0]; return !!w && !!(await photoOf(w)); };
