import * as T from 'three';
import { getImage, toCanvas } from '../lib/images';
const cache = new Map<string, Promise<T.Texture | null>>();
/** A patch of the real fabric from the owner's photo, mirrored so it repeats cleanly. Used for patterned pieces only. */
export function swatchOf(img: string) {
  let p = cache.get(img);
  if (!p) { p = getImage(img).then(async (b) => { if (!b) return null; const c = await toCanvas(b, 700), s = Math.round(Math.min(c.width, c.height) * 0.3), x = Math.round(c.width * 0.5 + (c.width * 0.04)), y = Math.round(c.height * 0.42), d = c.getContext('2d')!.getImageData(Math.min(x, c.width - s), y, s, s).data; let solid = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 240) solid++; if (solid / (s * s) < 0.97) return null;
    const o = document.createElement('canvas'); o.width = o.height = 512; const g = o.getContext('2d')!; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.save(); g.translate(i ? 512 : 0, j ? 512 : 0); g.scale(i ? -1 : 1, j ? -1 : 1); g.drawImage(c, Math.min(x, c.width - s), y, s, s, 0, 0, 256, 256); g.restore(); }
    const t = new T.CanvasTexture(o); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }).catch(() => null); cache.set(img, p); }
  return p;
}
