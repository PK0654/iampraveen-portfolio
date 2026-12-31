/** The person's own proportions. Height is in centimetres; everything else runs from -1 to 1 with 0 as drawn. */
export type Shape = { height?: number; shoulders?: number; waist?: number; hips?: number; legs?: number; nose?: number; lips?: number; jaw?: number; eyesize?: number; /** set by the renderer: how far the arms swing out to clear fuller hips */ arms?: number };
/** `model` is how tall the mesh stands, `normal` the height a new Twin starts with. */
export const BASE_CM = { male: { model: 188.8, normal: 173 }, female: { model: 175.5, normal: 160 } } as const;
export const HEIGHTS = { min: 140, max: 205 };
export const BODY_SLIDERS: [keyof Shape, string, string, string][] = [['shoulders', 'Shoulders', 'Narrower', 'Wider'], ['waist', 'Waist', 'Slimmer', 'Fuller'], ['hips', 'Hips', 'Slimmer', 'Fuller'], ['legs', 'Legs', 'Shorter', 'Longer']];
export const FACE_SLIDERS: [keyof Shape, string, string, string][] = [['nose', 'Nose', 'Narrower', 'Wider'], ['lips', 'Lips', 'Thinner', 'Fuller'], ['jaw', 'Jaw', 'Softer', 'Stronger'], ['eyesize', 'Eyes', 'Smaller', 'Larger']];
export const FACES: [string, string][] = [['a', 'Oval'], ['b', 'Square'], ['c', 'Long'], ['d', 'Round'], ['e', 'Diamond']];
const KEYS = ['height', 'shoulders', 'waist', 'hips', 'legs', 'nose', 'lips', 'jaw', 'eyesize'] as const;
export const shapeKey = (s: Shape) => KEYS.map((k) => s[k] ?? '').join(',');
/** Anything read back from storage is forced into range, so an old or damaged save can never bend the Twin out of shape. */
export function cleanShape(v: unknown): Shape { const o: Shape = {}; if (v && typeof v === 'object') for (const k of KEYS) { const n = (v as Record<string, unknown>)[k]; if (typeof n === 'number' && Number.isFinite(n)) o[k] = k === 'height' ? Math.round(Math.min(HEIGHTS.max, Math.max(HEIGHTS.min, n))) : Math.min(1, Math.max(-1, n)); } return o; }
export type Marks = { waist: number; hip: number; shoulder: number; neck: number; z: number };
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, bump = (y: number, c: number, s: number) => Math.exp(-(((y - c) / s) ** 2));
/** Height and proportions. One smooth bend of space is applied to the body, the hair and every garment alike, so clothes follow the person exactly and nothing has to be modelled twice. The head only scales, gently: tall people do not have proportionally bigger heads. */
export function warp(v: Float32Array, h: Shape, k: Marks, sex: 'male' | 'female') {
  const top = BASE_CM[sex].model / 100, want = (h.height ?? BASE_CM[sex].normal) / 100, leg = (h.legs ?? 0) * 0.055 + ((want - BASE_CM[sex].normal / 100) / top) * 0.25, body = k.neck + k.hip * leg;
  let s = want / top; for (let i = 0; i < 6; i++) s *= want / (body * s + (top - k.neck) * s ** 0.62); // longer legs take from the torso, so the height on the slider is the height you get
  const hs = s ** 0.62, sh = ((h.shoulders ?? 0) - (sex === 'male' ? 0.45 : 0.55)) * 0.026, wa = (h.waist ?? 0) * 0.15, hi = (h.hips ?? 0) * 0.11, neck = body * s;
  for (let i = 0; i < v.length; i += 3) {
    let x = v[i], y = v[i + 1], z = v[i + 2]; const ax = Math.abs(x), q = Math.sign(x), head = ss(k.neck, k.neck + 0.07, y);
    if (head < 1) {
      const b = 1 - head, w = wa * bump(y, k.waist + 0.01, 0.13), p = hi * bump(y, k.hip + 0.05, 0.13), m = Math.min(ax, 0.17), dz = Math.max(-0.16, Math.min(0.16, z - k.z)), lo = 0.07 + 0.13 * (1 - ss(k.shoulder - 0.34, k.shoulder - 0.05, y));
      x += q * b * (m * (w + p) + sh * ss(lo, lo + 0.08, ax)); z += b * dz * (w * (dz > 0 ? 1.5 : 0.7) + p * (dz > 0 ? 0.5 : 1.1));
    }
    if (h.arms) x += q * h.arms * ss(0.2, 0.26, ax) * (1 - ss(k.waist, k.shoulder - 0.06, y)) * ss(k.hip - 0.24, k.hip - 0.12, y);
    y += Math.min(Math.max(y, 0), k.hip) * leg; x *= s; y *= s; z *= s;
    if (head > 0) { const f = hs / s, cz = k.z * s; x = x * (1 - head) + x * f * head; y = y * (1 - head) + (neck + (y - neck) * f) * head; z = z * (1 - head) + (cz + (z - cz) * f) * head; }
    v[i] = x; v[i + 1] = y; v[i + 2] = z;
  }
  return v;
}
