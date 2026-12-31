import { describe, expect, it } from 'vitest';
import { CAPSULE, RACK } from '../src/data/rack';
import { SEASONS, hexOf } from '../src/data/colors';
import { nameOf, recipes } from '../src/lib/color';
import { readDna, HAIRS, SKINS } from '../src/lib/dna';
import { build, ctxOf, gaps, possibilities, reply, score, understand } from '../src/lib/engine';
import { fresh, fromRack, levelOf, revive, slotOf, streak, type State } from '../src/lib/store';

const byName = (n: string) => RACK.find((r) => r.name === n)!;
const closet = CAPSULE.map((c) => fromRack(byName(c)));
const state = (p: Partial<State> = {}): State => ({ ...fresh(), items: closet, ...p });

describe('outfit engine', () => {
  it('builds complete outfits, best first, without repeats', () => {
    const fits = build(closet, ctxOf(state()), { n: 8 });
    expect(fits.length).toBeGreaterThan(3);
    for (const f of fits) { const s = f.items.map(slotOf); expect(s).toContain('shoes'); expect(s.includes('full') || (s.includes('top') && s.includes('bottom'))).toBe(true); expect(s.filter((x) => x === 'shoes')).toHaveLength(1); }
    expect(new Set(fits.map((f) => f.items.map((i) => i.id).sort().join())).size).toBe(fits.length);
  });
  it('always keeps a locked piece', () => { const lock = closet.find((i) => i.kind === 'blazer')!; const fits = build(closet, ctxOf(state()), { n: 4, lock: [lock] }); expect(fits.length).toBeGreaterThan(0); fits.forEach((f) => expect(f.items).toContain(lock)); });
  it('offers nothing when the closet cannot make an outfit', () => { const tops = closet.filter((i) => slotOf(i) === 'top'); expect(build(tops, {})).toEqual([]); expect(possibilities(tops)).toBe(0); });
  it('keeps scores between 0 and 100', () => { for (const f of build(closet, ctxOf(state()), { n: 12 })) { expect(f.score.total).toBeGreaterThanOrEqual(0); expect(f.score.total).toBeLessThanOrEqual(100); } expect(score([]).total).toBeGreaterThanOrEqual(0); });
  it('ranks gaps that unlock outfits, with at most two per slot', () => { const g = gaps(state()); expect(g[0].unlocks).toBeGreaterThan(0); const n: Record<string, number> = {}; g.forEach((x) => { const s = slotOf(fromRack(x.piece)); n[s] = (n[s] ?? 0) + 1; expect(x.why).not.toMatch(/shoess|bottomss|2 pair /); }); expect(Math.max(...Object.values(n))).toBeLessThanOrEqual(2); });
});
describe('Stylo', () => {
  it('hears occasion, colour and no-jacket', () => { const r = understand('Office tomorrow in maroon, no jacket', state()); expect(r.ctx.occasion).toBe('office'); expect(r.ctx.want).toContain('Maroon'); expect(r.ctx.noOuter).toBe(true); const f = build(closet, r.ctx, { n: 1 })[0]; expect(f.items.some((i) => slotOf(i) === 'outer')).toBe(false); expect(f.items.some((i) => nameOf(i.color) === 'Maroon')).toBe(true); expect(reply(f, r).text.length).toBeGreaterThan(20); });
});
describe('colour and DNA', () => {
  it('maps every skin and hair pairing to a real season', () => { const ids = SEASONS.map((s) => s.id); for (const s of SKINS) for (const h of HAIRS) expect(ids).toContain(readDna(s, h, '#3a2418', 'manual' as never).season); });
  it('gives every season recipes and valid swatches', () => { for (const s of SEASONS) { [...s.power, ...s.neutrals].forEach((c) => expect(hexOf(c)).toMatch(/^#[0-9a-f]{6}$/i)); expect(recipes(s.power, s.neutrals).length).toBeGreaterThan(5); } });
});
describe('saved state', () => {
  it('survives junk and a round trip', () => { for (const j of [null, 5, 'x', [], { items: 'no' }, { v: 1, items: 'no', plans: null, scene: { following: 3 } }]) { const r = revive(j); expect(Array.isArray(r.items)).toBe(true); expect(r.plans).toEqual({}); expect(r.scene.following).toEqual([]); } const s = state({ points: 230 }); expect(revive(JSON.parse(JSON.stringify(s)))).toEqual(s); });
  it('counts streaks and levels', () => { expect(streak(['2026-01-29', '2026-01-30', '2026-01-31'], new Date(2026, 0, 31)).cur).toBe(3); expect(streak(['2026-01-20'], new Date(2026, 0, 31)).cur).toBe(0); expect(levelOf(230)).toMatchObject({ n: 2, into: 30 }); });
});
