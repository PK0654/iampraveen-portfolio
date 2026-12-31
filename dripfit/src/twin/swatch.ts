import * as T from 'three';
import { getImage, toCanvas } from '../lib/images';
import { lab } from '../lib/color';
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
