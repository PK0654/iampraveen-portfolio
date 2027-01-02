import { describe, expect, it } from 'vitest';
import type { Item } from '../src/lib/store';
import { tailor, truth, wornAs } from '../src/twin/assets';
import { onBody, paint, readLegs, readTop, type Pixels } from '../src/twin/photo';

type Shape = (x: number, y: number) => [number, number, number] | null;
const draw = (w: number, h: number, f: Shape): Pixels => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f(x, y); if (c) d.set([...c, 255], (y * w + x) * 4); } return { w, h, d }; };
const RED: [number, number, number] = [200, 30, 30], BLUE: [number, number, number] = [30, 40, 200];
/** A T-shaped top: body 120 wide from x 90, shoulders at y 20, sleeves reaching out and down. */
const top = (reach: number, col: (x: number, y: number) => [number, number, number] = () => RED) => draw(300, 300, (x, y) => { const s = Math.min(Math.abs(x - 90), Math.abs(x - 210)), out = x < 90 || x > 210, slope = 20 + (out ? s * 0.9 : 0); if (!out && y >= 20 && y < 270) return col(x, y); return out && s < reach && y >= slope && y < slope + 52 ? col(x, y) : null; });
const legs = (cuff: number) => draw(240, 400, (x, y) => { if (y < 10 || y > 390) return null; if (y < 120) return x > 60 && x < 180 ? BLUE : null; const c = (y - 120) / 270, m = 32 + c * 30; for (const s of [-1, 1]) if (Math.abs(x - 120 - s * m) < 30 - c * (30 - cuff)) return BLUE; return null; });

describe('reading a garment from its photo', () => {
  it('tells a short sleeve from a long one', () => { const a = readTop(top(30))!, b = readTop(top(85))!; expect(a).toBeTruthy(); expect(b).toBeTruthy(); expect(b.sleeve).toBeGreaterThan(a.sleeve + 0.25); });
  it('measures leg width at the hem', () => { const a = readLegs(legs(14))!, b = readLegs(legs(30))!; expect(a).toBeTruthy(); expect(b).toBeTruthy(); expect(b.cuff).toBeGreaterThan(a.cuff * 1.5); });
  it('gives up on a shape that is no garment', () => { expect(readLegs(draw(100, 100, (x, y) => (Math.hypot(x - 50, y - 50) < 30 ? RED : null)))).toBeNull(); });
  it('puts each part of the photo on the same part of the model', () => {
    const px = top(30, (x, y) => (y > 150 ? BLUE : RED)), r = readTop(px)!, o = paint(px, r, { k: 1, n: 256, tile: null, flat: 0, drop: 0, patterned: true, main: RED }), at = (x: number, y: number) => [...o.px.slice((y * 256 + x) * 4, (y * 256 + x) * 4 + 3)];
    expect(o.cover).toBeGreaterThan(0.95); expect(at(64, 20)).toEqual(RED); expect(at(64, 145)).toEqual(BLUE); /* and the back carries the same cloth at the same height */ expect(at(192, 145)).toEqual(BLUE);
    expect(onBody(r, 0, 1).y).toBeGreaterThan(onBody(r, 0, 0).y + 200);
  });
  it('a chest graphic stays off the back', () => { const px = top(30, (x, y) => (x > 130 && x < 170 && y > 100 && y < 150 ? BLUE : RED)), r = readTop(px)!, o = paint(px, r, { k: 1, n: 256, tile: null, flat: 0, drop: 0, patterned: false, graphic: true, main: RED }); let back = 0, front = 0; for (let y = 0; y < 150; y++) for (let x = 0; x < 128; x++) { if (o.px[(y * 256 + x) * 4 + 2] > 150) front++; if (o.px[(y * 256 + 128 + x) * 4 + 2] > 150) back++; } expect(front).toBeGreaterThan(200); expect(back).toBe(0); });
});
describe('choosing the cut', () => {
  const it_ = (p: Partial<Item>) => wornAs({ id: 'x', name: 'x', cat: 'shirts', color: '#fff', pattern: 'plain', material: 'Cotton', formality: 2, warmth: 2, wears: [], created: 1, source: 'photo', img: 'i', kind: 'shirt', ...p } as Item)[0], T = (sleeve: number) => ({ kind: 'top', sleeve }) as never, L = (cuff: number) => ({ kind: 'legs', cuff }) as never;
  it('follows the sleeve in the photo', () => { expect(tailor(it_({}), T(0.5)).shape).toBe('short'); expect(tailor(it_({}), T(1.4)).shape).toBe(''); expect(tailor(it_({ kind: 'tee' }), T(1.3)).shape).toBe('long'); expect(tailor(it_({ kind: 'camp' }), T(1.3)).item.kind).toBe('shirt'); });
  it('follows the leg in the photo', () => { expect(tailor(it_({ kind: 'jeans' }), L(0.36)).shape).toBe(''); expect(tailor(it_({ kind: 'jeans' }), L(0.5)).shape).toBe('straight'); expect(tailor(it_({ kind: 'jeans' }), L(0.7)).shape).toBe('wide'); });
  it('says what is real and what is not', () => { const i = it_({ pattern: 'check' }); expect(truth(i, true).text).toMatch(/come from your photo.*back is filled in/); expect(truth(i, false).text).toMatch(/couldn’t match/); expect(truth(i, true).level).toBe('type'); });
});
