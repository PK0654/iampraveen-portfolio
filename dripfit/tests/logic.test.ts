import { describe, expect, it, vi } from 'vitest';
import { CAPSULE, RACK } from '../src/data/rack';
import { SEASONS, hexOf } from '../src/data/colors';
import { nameOf, recipes } from '../src/lib/color';
import { readDna, HAIRS, SKINS } from '../src/lib/dna';
import { alike, build, ctxOf, gaps, possibilities, reply, score, understand } from '../src/lib/engine';
import { clashes, wrongFor } from '../src/lib/rules';
import { dayOccasion } from '../src/lib/desk';
import { planWeek } from '../src/screens/Planner';
import { assetFor, truth, wornAs } from '../src/twin/assets';
import { BASE_CM, FACES, cleanShape, warp, type Shape } from '../src/twin/shape';
import { lookOf } from '../src/twin/Twin3D';
import { fabricFile } from '../src/twin/materials';
import { preflight, readError } from '../src/ui/capture';
import { readCloth, splits } from '../src/lib/look';
import { existsSync, readFileSync } from 'node:fs';
import { CATEGORIES, KINDS, LIFESTYLES, OCCASIONS, catOfKind, slotOfKind, type Kind } from '../src/data/taxonomy';
import { FLAGS } from '../src/data/flags';
import { classify, decide, groups, openHead } from '../src/lib/vision';
import { addDays, dayKey, fresh, fromRack, get, levelOf, revive, savedFits, set, slotOf, streak, type Item, type State } from '../src/lib/store';

const mk = (id: string, kind: Kind, p: Partial<Item> = {}): Item => ({ id, name: id, kind, cat: catOfKind(kind).id, color: '#f4f4f1', pattern: 'plain', material: 'Cotton', formality: KINDS[kind][1], warmth: KINDS[kind][2], wears: [], created: 1, source: 'photo', ...p });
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
  it('loads a saved wardrobe on a fresh page', async () => { const saved = JSON.stringify(state({ onboarded: true, points: 40 })), mem = new Map([['dripfit.v1', saved]]); vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v) }); vi.resetModules(); const m = await import('../src/lib/store'); expect(m.get().onboarded).toBe(true); expect(m.get().items).toHaveLength(14); mem.set('dripfit.v1', '{broken'); vi.resetModules(); vi.spyOn(console, 'error').mockImplementation(() => {}); expect((await import('../src/lib/store')).get().items).toHaveLength(0); expect(mem.get('dripfit.v1.unreadable')).toBe('{broken'); vi.unstubAllGlobals(); });
  it('counts streaks and levels', () => { expect(streak(['2026-01-29', '2026-01-30', '2026-01-31'], new Date(2026, 0, 31)).cur).toBe(3); expect(streak(['2026-01-20'], new Date(2026, 0, 31)).cur).toBe(0); expect(levelOf(230)).toMatchObject({ n: 2, into: 30 }); });
});

describe('categories', () => {
  it('has the requested main categories and subcategories, and every kind lives in exactly one', () => {
    const want: Record<string, string[]> = { Tops: ['T-shirts', 'Polos', 'Henley', 'Tank tops'], Shirts: ['Casual', 'Formal', 'Oxford', 'Linen', 'Printed'], Bottoms: ['Trousers', 'Formal pants', 'Chinos', 'Cargos'], Denim: ['Jeans', 'Denim shorts'], 'Casual bottoms': ['Joggers', 'Track pants', 'Shorts'], Outerwear: ['Hoodies', 'Sweatshirts', 'Sweaters', 'Cardigans'], Jackets: ['Denim', 'Bomber', 'Leather', 'Puffer'], Formalwear: ['Blazers', 'Suits', 'Waistcoats'], 'Ethnic wear': ['Kurtas', 'Kurta sets', 'Dhoti', 'Traditional wear'], Footwear: ['Sneakers', 'Loafers', 'Derbies', 'Boots', 'Sandals and slippers'], Accessories: ['Watches', 'Belts', 'Sunglasses', 'Caps', 'Bags', 'Jewellery'], Others: [] };
    for (const [l, subs] of Object.entries(want)) { const c = CATEGORIES.find((x) => x.label === l); expect(c, l).toBeTruthy(); for (const x of subs) expect(c!.subs.map((y) => y.label), l).toContain(x); }
    for (const k of Object.keys(KINDS)) expect(CATEGORIES.flatMap((c) => c.subs).filter((c) => c.kinds.includes(k as Kind)), k).toHaveLength(1);
  });
  it('wears a hoodie as a top although it is filed under Outerwear', () => expect(slotOfKind('hoodie')).toBe('top'));
  it('refiles wardrobes saved by 0.1 and 0.2, without losing a piece', () => {
    const s = revive({ v: 1, order: ['tops', 'tshirts', 'jeans', 'cX'], custom: [{ id: 'cX', label: 'Mine' }], items: [mk('a', 'chinos', { cat: 'trousers' }), mk('b', 'shirt', { cat: 'tops' }), mk('c', 'jeans', { cat: 'bottoms' }), mk('d', 'sneakers', { cat: 'shoes' }), mk('e', 'tee', { cat: 'tshirts' }), mk('f', 'blazer', { cat: 'outerwear' }), mk('g', 'tee', { cat: 'cX' }), mk('h', 'other', { cat: 'other' })] });
    expect(Object.fromEntries(s.items.map((i) => [i.id, i.cat]))).toEqual({ a: 'bottoms', b: 'shirts', c: 'denim', d: 'footwear', e: 'tops', f: 'formalwear', g: 'cX', h: 'others' });
    expect(s.order).toEqual([...CATEGORIES.map((c) => c.id), 'cX']);
  });
  it('lets a piece in Others join outfits only when told how it is worn', () => { expect(slotOf(mk('x', 'other', { cat: 'others' }))).toBe('extra'); expect(slotOf(mk('x', 'other', { cat: 'others', as: 'top' }))).toBe('top'); });
});
describe('styling rules', () => {
  const tee = mk('t', 'tee'), shirt = mk('s', 'formalshirt'), jeans = mk('j', 'jeans', { color: '#1e2a47' }), pants = mk('p', 'formalpants', { color: '#3a3f47' }), jog = mk('g', 'joggers'), snk = mk('k', 'sneakers'), drb = mk('d', 'derbies', { color: '#14161a' }), blz = mk('b', 'blazer', { color: '#1e2a47' }), kur = mk('u', 'kurta'), skirt = mk('w', 'skirt');
  it('flags combinations that do not belong together', () => { for (const x of [[shirt, jog, drb], [blz, tee, jog, snk], [kur, jog, snk], [tee, jeans, skirt, snk], [mk('h', 'hoodie'), pants, snk, mk('i', 'tie')], [mk('n', 'suit'), tee, snk]]) expect(clashes(x).length, x.map((i) => i.kind).join()).toBeGreaterThan(0); for (const x of [[tee, jeans, snk], [shirt, pants, drb, blz], [kur, pants, mk('l', 'loafers')], [mk('n', 'suit'), shirt, drb]]) expect(clashes(x), x.map((i) => i.kind).join()).toEqual([]); });
  it('never suggests a clash or a banned piece when something better exists', () => { const all = RACK.map(fromRack).filter((i) => !['dress', 'skirt'].includes(i.kind)); for (const o of OCCASIONS) for (const w of ['hot', 'monsoon', 'cool'] as const) for (const f of build(all, ctxOf(state({ items: all }), { occasion: o.id, weather: w }), { n: 6, seed: 9 })) { expect(clashes(f.items)).toEqual([]); expect(wrongFor(f.items, o.id), o.id).toEqual([]); } });
  it('says when nothing owned suits the day', () => { const f = build([tee, jeans, snk], ctxOf(state(), { occasion: 'wedding' }), { n: 1 })[0]; expect(f.stretch).toBe(true); expect(f.score.total).toBeLessThanOrEqual(62); });
  it('scores the same outfit differently by occasion, and caps clashes', () => { const x = [shirt, pants, drb]; expect(score(x, { occasion: 'office' }).total).toBeGreaterThan(score(x, { occasion: 'sport' }).total + 25); expect(score([shirt, jog, drb], { occasion: 'office' }).total).toBeLessThanOrEqual(50); });
  it('does not hand out 97s: every top-and-bottoms pair in the rack stays under it and scores spread out', () => { const R = RACK.map(fromRack), by = (s: string) => R.filter((i) => slotOf(i) === s), l: number[] = []; for (const t of by('top')) for (const b of by('bottom')) for (const s of by('shoes')) l.push(score([t, b, s], { occasion: 'everyday' }).total); l.sort((a, b) => a - b); expect(l.at(-1)!).toBeLessThan(97); expect(l[Math.floor(l.length * 0.9)] - l[Math.floor(l.length * 0.1)]).toBeGreaterThan(20); });
  it('gives every part a reason', () => { for (const f of build(closet, ctxOf(state(), { occasion: 'office' }), { n: 6 })) for (const p of f.score.parts) expect(p.why.length, p.label).toBeGreaterThan(8); });
  it('listens to the fit the owner sets', () => { const loose = [mk('a', 'tee', { cut: 'loose' }), mk('b', 'jeans', { cut: 'loose' }), snk], bal = [mk('a', 'tee', { cut: 'loose' }), mk('b', 'jeans', { cut: 'slim' }), snk], part = (x: Item[]) => score(x).parts.find((p) => p.label === 'Fit and shape')!.value; expect(part(bal)).toBeGreaterThan(part(loose)); });
});
describe('lifestyle', () => {
  const all = RACK.map(fromRack).filter((i) => !['dress', 'skirt'].includes(i.kind)), share = (life: string, kinds: Kind[], occasion = 'everyday') => { const st = state({ items: all }); st.profile = { ...st.profile, lifestyle: life }; let n = 0; for (let k = 0; k < 6; k++) for (const f of build(all, ctxOf(st, { occasion }), { n: 5, seed: k * 77 })) n += f.items.some((i) => kinds.includes(i.kind)) ? 1 : 0; return n / 30; };
  it('pulls students towards tees and sneakers and office workers towards shirts', () => { const c: Kind[] = ['tee', 'hoodie', 'sneakers', 'hightops'], f: Kind[] = ['formalshirt', 'oxford', 'shirt', 'loafers', 'derbies']; expect(share('student', c)).toBeGreaterThan(share('office', c)); expect(share('office', f)).toBeGreaterThan(share('student', f)); });
  it('sets the occasion of a working day', () => { const st = state(), wed = new Date(2027, 1, 3); st.profile = { ...st.profile, lifestyle: 'student', occasions: ['college', 'everyday'] }; expect(dayOccasion(st, wed)).toBe('college'); st.profile = { ...st.profile, lifestyle: 'wfh', occasions: ['home'] }; expect(dayOccasion(st, wed)).toBe('home'); st.profile = { ...st.profile, region: 'north' }; expect(dayOccasion(st, new Date(2027, 9, 29))).toBe('festival'); expect(LIFESTYLES).toHaveLength(8); });
});
describe('weekly planner', () => {
  const run = (items: Item[], p = {}) => { set({ ...fresh(), items, profile: { ...fresh().profile, lifestyle: 'office', occasions: ['office', 'everyday', 'date'], ...p } }); planWeek(false); const s = get(); return Array.from({ length: 7 }, (_, i) => { const pl = s.plans[dayKey(addDays(new Date(), i))], o = s.outfits.find((x) => x.id === pl?.outfitId); return o ? o.items.map((id) => items.find((x) => x.id === id)!) : []; }); };
  it('fills seven different days from owned pieces only, with no clash', () => { const all = RACK.map(fromRack).filter((i) => !['dress', 'skirt'].includes(i.kind)), w = run(all); for (const d of w) { expect(d.length).toBeGreaterThan(2); expect(d.every(Boolean)).toBe(true); expect(clashes(d)).toEqual([]); } for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) expect(alike(w[i], w[j]), `${i} ${j}`).toBe(false); });
  it('does the same with a 14-piece capsule', () => { const w = run(closet), seen = new Set(w.map((d) => d.map((i) => i.id).sort().join())); expect(seen.size).toBe(7); for (let i = 1; i < 7; i++) expect(w[i].find((x) => slotOf(x) === 'top')!.id).not.toBe(w[i - 1].find((x) => slotOf(x) === 'top')!.id); });
  it('keeps planned outfits out of Fits, and a redo leaves worn days alone', () => { run(closet); expect(savedFits(get())).toHaveLength(0); const k = dayKey(), first = get().plans[k]; set({ plans: { ...get().plans, [k]: { ...first, worn: true } } }); planWeek(true); expect(get().plans[k].outfitId).toBe(first.outfitId); });
  it('plans nothing without a complete outfit', () => expect(run(closet.filter((i) => slotOf(i) !== 'shoes')).every((d) => !d.length)).toBe(true));
});
describe('3D preview', () => {
  it('never turns trousers or jeans into a skirt, and dresses a suit as two garments', () => { for (const k of ['jeans', 'trousers', 'formalpants', 'chinos', 'cargos', 'joggers', 'trackpants'] as Kind[]) { const w = wornAs(mk('x', k)); expect(w).toHaveLength(1); expect(['jeans', 'trousers', 'chinos', 'cargos', 'joggers']).toContain(w[0].kind); } expect(wornAs(mk('x', 'suit')).map((i) => i.kind)).toEqual(['blazer', 'trousers']); });
  it('has a file for every kind it claims to show', () => { for (const k of Object.keys(KINDS) as Kind[]) for (const w of wornAs(mk('x', k))) for (const sex of ['male', 'female'] as const) expect(existsSync('public/twin/' + assetFor(sex, w)), `${sex} ${k}`).toBe(true); });
  it('only calls a garment exact when it has a model of its own', () => { for (const k of Object.keys(KINDS) as Kind[]) expect(truth(mk('x', k)).level).not.toBe('exact'); expect(truth(mk('x', 'tee', { model: 'https://x/y.glb' })).level).toBe('exact'); expect(assetFor('male', wornAs(mk('x', 'tee', { model: 'https://x/y.glb' }))[0])).toBe('https://x/y.glb'); });
});
describe('camera', () => {
  const ok = { secure: true, framed: false, api: true, policy: true };
  it('explains each reason it cannot open', () => { expect(preflight(ok)).toBeNull(); expect(preflight({ ...ok, secure: false, api: false })).toBe('insecure'); expect(preflight({ ...ok, framed: true, policy: false })).toBe('embedded'); expect(preflight({ ...ok, api: false })).toBe('unsupported'); expect(readError('NotAllowedError', false)).toBe('denied'); expect(readError('NotAllowedError', true)).toBe('embedded'); expect(readError('NotFoundError', false)).toBe('none'); expect(readError('NotReadableError', false)).toBe('busy'); expect(readError('Weird', false)).toBe('failed'); });
});
describe('reading cloth', () => {
  const pic = (f: (x: number, y: number) => number[]) => { const w = 80, h = 96, d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set([...f(x, y), 255], (y * w + x) * 4); return readCloth({ w, h, d }).pattern; }, N = [30, 42, 71], W = [240, 240, 238];
  it('tells plain, striped, checked and graphic apart', () => { expect(pic(() => N)).toBe('plain'); expect(pic((_, y) => N.map((c) => c + (y % 40) / 2))).toBe('plain'); expect(pic((_, y) => (y % 10 < 4 ? N : W))).toBe('stripe'); expect(pic((x, y) => (x % 12 < 4 || y % 12 < 4 ? N : W))).toBe('check'); expect(pic((x, y) => (Math.hypot(x - 40, y - 44) < 9 ? W : N))).toBe('graphic'); });
  it('sees two legs in trousers and one shape in a skirt', () => { const m = (f: (x: number, y: number) => boolean) => { const d = new Uint8ClampedArray(60 * 80 * 4); for (let y = 0; y < 80; y++) for (let x = 0; x < 60; x++) d[(y * 60 + x) * 4 + 3] = f(x, y) ? 255 : 0; return splits(d, 60, 80); }; expect(m((x, y) => x > 8 && x < 52 && (y < 30 || Math.abs(x - 30) > 4))).toBe(true); expect(m((x) => x > 8 && x < 52)).toBe(false); });
});
describe('garment classifier', () => {
  const h = openHead(JSON.parse(readFileSync('public/vision/garments.json', 'utf8')));
  it('ships a complete, valid network', () => { expect(h.A).toHaveLength(h.hidden * 1280); expect(h.B).toHaveLength(h.hidden * h.kinds.length); for (const k of h.kinds) expect(k in KINDS, k).toBe(true); });
  it('rules out skirts and dresses for menswear, and asks when that leaves doubt', () => { const g = (kind: Kind, p: number) => ({ kind, p }), o = { sure: 0.7, margin: 0.25 }; const d = decide([g('skirt', 0.9), g('chinos', 0.08), g('jeans', 0.02)], o, { audience: 'men' }); expect(d.best.some((b) => b.kind === 'skirt')).toBe(false); expect(d.sure).toBe(false); expect(decide([g('skirt', 0.4), g('chinos', 0.55), g('trousers', 0.05)], o, { legs: true }).best[0].kind).toBe('chinos'); expect(decide([g('skirt', 0.9), g('chinos', 0.1)], o, { audience: 'women' }).best[0].kind).toBe('skirt'); });
  it('gives probabilities that add up, and combines them by category', () => { const v = new Float32Array(1280).fill(1 / Math.sqrt(1280)), d = classify([v], h); expect(d.best.reduce((a, b) => a + b.p, 0)).toBeCloseTo(1, 5); expect(d.best[0].p).toBeGreaterThanOrEqual(d.best[1].p); expect(groups(d.best).reduce((a, b) => a + b.p, 0)).toBeCloseTo(1, 5); });
});
describe('Scene', () => { it('is switched off', () => expect(FLAGS.scene).toBe(false)); });

describe('the 3D Twin', () => {
  const k = { waist: 1.12, hip: 0.86, shoulder: 1.55, neck: 1.62, z: 0 }, top = (sex: 'male' | 'female', h: Shape) => warp(new Float32Array([0, BASE_CM[sex].model / 100, 0]), h, k, sex)[1] * 100;
  it('stands exactly as tall as the slider says, whatever the leg length', () => { for (const sex of ['male', 'female'] as const) for (const height of [142, 160, 181, 203]) for (const legs of [-1, 0, 1]) expect(top(sex, { height, legs })).toBeCloseTo(height, 0); expect(top('male', {})).toBeCloseTo(BASE_CM.male.normal, 0); });
  it('keeps the feet on the floor and both sides the same', () => { const v = warp(new Float32Array([0.1, 0, 0.05, 0.16, 1.1, 0.1, -0.16, 1.1, 0.1]), { height: 190, waist: 1, hips: -0.5, shoulders: 1 }, k, 'male'); expect(v[1]).toBe(0); expect(v[3]).toBeCloseTo(-v[6], 5); expect(v[4]).toBeCloseTo(v[7], 5); });
  it('ignores damaged proportions and faces from an old save', () => { expect(cleanShape({ height: 900, waist: 'x', nose: -7, junk: 1 })).toEqual({ height: 205, nose: -1 }); expect(cleanShape(null)).toEqual({}); const s = revive({ v: 1, profile: { build: 'broad', facial: 'beard', hairStyle: 'curly', face: 'zz' } }); expect(s.profile).toMatchObject({ build: 'broad', facial: 'beard', hairStyle: 'curly', face: 'a', shape: {} }); });
  it('gives an older save a hairstyle its body has', () => { const st = (body: 'male' | 'female', hairStyle: string) => { const s = fresh(); s.profile = { ...s.profile, body, hairStyle }; return lookOf(s).hairStyle; }; expect(st('male', 'bob')).toBe('long'); expect(st('female', 'quiff')).toBe('short'); expect(st('female', 'bun')).toBe('bun'); });
  it('ships every face, hairstyle, beard and fabric it offers', () => {
    const src = readFileSync('src/twin/TwinLab.tsx', 'utf8'), has = (p: string) => expect(existsSync('public/twin/' + p), p).toBe(true);
    for (const sex of ['male', 'female'] as const) { FACES.forEach(([f]) => has(`${sex}/face-${f}.webp`)); const row = src.match(new RegExp(`  ${sex}: \\[(.*)\\],`))![1]; for (const [, h] of row.matchAll(/\['(\w+)',/g)) if (h !== 'none') has(`${sex}/hair-${h}.glb`); }
    for (const b of ['stubble', 'trim', 'beard', 'moustache']) { has(`male/over-${b}.webp`); if (b !== 'stubble') has(`male/hair-${b}.glb`); }
    for (const kind of Object.keys(KINDS) as Kind[]) for (const material of ['Cotton', 'Linen', 'Denim', 'Wool', 'Leather', 'Knit', 'Polyester', 'Silk', 'Suede', 'Corduroy', 'Canvas']) has(fabricFile({ kind, material }));
  });
});
