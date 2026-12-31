import { OCCASIONS, WEATHER, groupOf, type WeatherId } from '../data/taxonomy';
import { SEASONS, hexOf } from '../data/colors';
import { RACK, type RackPiece } from '../data/rack';
import { dist, harmony, isNeutral, nameOf } from './color';
import { dayKey, fromKey, fromRack, slotOf, type Item, type State } from './store';

export type Ctx = { occasion?: string; weather?: WeatherId; season?: string; want?: string[]; noOuter?: boolean };
export type Score = { total: number; parts: { label: string; value: number }[]; notes: string[] };
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** The Drip Score. Five rules, each 0–1, weighted. Everything shown to the user comes from here. */
export function score(items: Item[], c: Ctx = {}): Score {
  const core = items.filter((i) => slotOf(i) !== 'extra'), notes: string[] = [];
  if (!items.length) return { total: 0, parts: [], notes: ['Add a top, bottoms and shoes to get a score.'] };
  const cols = core.length ? core : items;
  let colour = harmony(cols.flatMap((i) => (i.color2 && i.pattern !== 'plain' ? [i.color, i.color2] : [i.color])));
  const busy = core.filter((i) => i.pattern !== 'plain').length; if (busy > 1) { colour -= 0.14 * (busy - 1); notes.push('Two patterns are competing. Swap one for a plain piece.'); }
  const f = items.filter((i) => !['watch', 'glasses', 'belt', 'ring', 'bracelet', 'necklace', 'other'].includes(i.kind)).map((i) => i.formality), spread = f.length ? Math.max(...f) - Math.min(...f) : 0;
  const occ = OCCASIONS.find((o) => o.id === c.occasion), avg = f.reduce((a, b) => a + b, 0) / (f.length || 1);
  let dress = clamp(1.08 - spread * 0.24); if (occ) dress = dress * 0.5 + clamp(1.05 - Math.abs(avg - occ.formality) * 0.42) * 0.5;
  if (spread > 2.4) notes.push('The dressiest and most casual pieces are far apart.');
  const w = WEATHER.find((x) => x.id === (c.weather ?? 'warm'))!, warmth = core.reduce((a, i) => a + i.warmth, 0);
  const comfort = clamp(1.05 - Math.abs(warmth - w.warmth) * (warmth > w.warmth ? 0.17 : 0.13));
  if (warmth - w.warmth > 2.5) notes.push(`Warm for ${w.label.toLowerCase()} weather. Drop a layer.`); else if (w.warmth - warmth > 3) notes.push(`Light for ${w.label.toLowerCase()} weather. Add a layer.`);
  const sea = SEASONS.find((x) => x.id === c.season);
  let you = 0.7; if (sea) { const pal = [...sea.power, ...sea.neutrals].map(hexOf); you = cols.reduce((a, i) => { const d = Math.min(...pal.map((p) => dist(p, i.color))); return a + clamp(1.12 - d / 48 + (isNeutral(i.color) ? 0.12 : 0)); }, 0) / cols.length; }
  const slots = new Set(core.map(slotOf)), whole = slots.has('full') ? (slots.has('shoes') ? 1 : 0.6) : ['top', 'bottom', 'shoes'].filter((x) => slots.has(x as never)).length / 3;
  const miss = slots.has('full') ? (slots.has('shoes') ? [] : ['shoes']) : ([['top', 'a top'], ['bottom', 'bottoms'], ['shoes', 'shoes']] as const).filter(([x]) => !slots.has(x)).map((x) => x[1]);
  if (miss.length) notes.unshift(`Still needs ${miss.join(' and ')}.`);
  if (colour > 0.84 && core.length > 1) notes.push('The colours sit together well.'); else if (colour < 0.6 && core.length > 1) notes.push('The colours are fighting. Try a neutral in the mix.');
  const parts = [{ label: 'Colour', value: clamp(colour) }, { label: 'Dress code', value: dress }, { label: 'Weather', value: comfort }, { label: 'Your DNA', value: clamp(you) }, { label: 'Complete', value: whole }];
  const base = parts[0].value * 0.36 + parts[1].value * 0.2 + parts[2].value * 0.18 + parts[3].value * 0.26;
  return { total: Math.round(100 * clamp(base * 1.06) * (0.35 + 0.65 * whole)), parts, notes };
}
export const ctxOf = (s: State, o: Ctx = {}): Ctx => ({ weather: s.profile.climate, season: s.dna?.season, ...o });
export function possibilities(items: Item[]) {
  const n = (x: string) => items.filter((i) => slotOf(i) === x).length;
  return (n('top') * n('bottom') + n('full')) * n('shoes') * (1 + n('outer'));
}
export type Fit = { items: Item[]; score: Score };
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
/** Sample many complete outfits, score them, return the best ones that are different from each other. */
export function build(all: Item[], c: Ctx, o: { n?: number; lock?: Item[]; seed?: number; avoid?: string[] } = {}): Fit[] {
  const rand = rng(o.seed ?? (Math.random() * 1e9) | 0), lock = o.lock ?? [], by = (s: string) => { const l = lock.filter((i) => slotOf(i) === s); return l.length ? l : all.filter((i) => slotOf(i) === s); };
  const locked = (s: string) => lock.some((i) => slotOf(i) === s);
  const tops = by('top'), bots = by('bottom'), shoes = by('shoes'), outs = by('outer'), full = locked('top') || locked('bottom') ? [] : by('full'), ext = all.filter((i) => slotOf(i) === 'extra');
  if (!shoes.length || (!(tops.length && bots.length) && !full.length)) return [];
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)], w = WEATHER.find((x) => x.id === (c.weather ?? 'warm'))!, pool = new Map<string, Fit & { rank: number }>(), today = Date.now();
  for (let k = 0; k < 420; k++) {
    const useFull = full.length && (locked('full') || !(tops.length && bots.length) || rand() < 0.35);
    const set = useFull ? [pick(full), pick(shoes)] : [pick(tops), pick(bots), pick(shoes)];
    if (locked('outer') || (outs.length && !c.noOuter && rand() < clamp((w.warmth - 4) / 5))) set.push(pick(outs));
    const cats = new Set<string>(); lock.filter((i) => slotOf(i) === 'extra').forEach((i) => { set.push(i); cats.add(groupOf(i.kind)); });
    for (const e of [...ext].sort(() => rand() - 0.5)) if (!cats.has(groupOf(e.kind)) && cats.size < 3 && !(e.kind === 'tie' && !set.some((i) => i.kind === 'shirt')) && rand() < 0.6) { set.push(e); cats.add(groupOf(e.kind)); }
    const key = set.map((i) => i.id).sort().join(); if (pool.has(key) || o.avoid?.includes(key)) continue;
    const sc = score(set, c); let rank = sc.total + rand() * 7;
    if (c.want?.length) rank += c.want.filter((x) => set.some((i) => i.kind === x || nameOf(i.color) === x)).length * 30;
    for (const i of set) { const last = i.wears[i.wears.length - 1]; if (last && today - fromKey(last).getTime() < 4 * 864e5) rank -= 3; if (i.fav) rank += 2; }
    pool.set(key, { items: set, score: sc, rank });
  }
  const out: Fit[] = [], n = o.n ?? 1;
  const rest = [...pool.values()].sort((a, b) => b.rank - a.rank);
  while (out.length < n && rest.length) {
    let bi = 0, bv = -1e9;
    rest.slice(0, 160).forEach((f, i) => { const same = Math.max(0, ...out.map((x) => x.items.filter((a) => slotOf(a) !== 'extra' && f.items.includes(a)).length)); const v = f.rank - same * 11; if (v > bv) { bv = v; bi = i; } });
    out.push(rest.splice(bi, 1)[0]);
  }
  return out;
}
export const fitKey = (i: { id: string }[]) => i.map((x) => x.id).sort().join();

export type Gap = { piece: RackPiece; unlocks: number; best: number; why: string };
/** Which single staple would add the most good outfits to this closet? */
export function gaps(s: State): Gap[] {
  const c = ctxOf(s), have = s.items, now = possibilities(have);
  return RACK.filter((p) => !['dress', 'skirt'].includes(p.kind) || s.profile.audience !== 'men').map((piece) => {
    const it = fromRack(piece), slot = slotOf(it); if (slot === 'extra' || have.some((h) => h.kind === piece.kind && dist(h.color, it.color) < 12)) return null;
    const unlocks = possibilities([it, ...have]) - now, fits = build([...have, it], c, { n: 1, lock: [it], seed: 7 }), best = fits[0]?.score.total ?? 0;
    const same = have.filter((h) => slotOf(h) === slot).length, label = { outer: 'jacket', top: 'top', bottom: 'pair of bottoms', shoes: 'pair of shoes', full: 'dress', extra: 'extra' }[slot];
    return { piece, unlocks, best, why: same === 0 ? `You have no ${label} yet, so this opens everything.` : unlocks ? `Only ${same} ${same === 1 ? label : label.startsWith('pair ') ? label.replace('pair', 'pairs') : label === 'dress' ? 'dresses' : label + 's'} so far. This goes with what you own.` : 'Add a top, bottoms and shoes first.' };
  }).filter((g): g is Gap => !!g).sort((a, b) => b.unlocks * (0.4 + b.best / 100) - a.unlocks * (0.4 + a.best / 100)).filter((g, i, a) => a.findIndex((x) => x.piece.kind === g.piece.kind) === i).filter((g, i, a) => a.slice(0, i).filter((x) => slotOf(fromRack(x.piece)) === slotOf(fromRack(g.piece))).length < 2).slice(0, 8);
}
export type Read = { ctx: Ctx; said: string[] };
/** Stylo's ear: keyword rules, not a language model. */
export function understand(text: string, s: State): Read {
  const occ = OCCASIONS.find((o) => o.words.test(text)), wx = WEATHER.find((w) => w.words.test(text)), t = text.toLowerCase();
  const want: string[] = [];
  const named = [...new Set(s.items.map((i) => nameOf(i.color)))]; named.forEach((n) => { if (t.includes(n.toLowerCase()) || (n === 'Maroon' && /\bred\b/.test(t)) || (['Navy', 'Cobalt', 'Powder Blue'].includes(n) && /\bblue\b/.test(t)) || (['Forest', 'Olive', 'Emerald'].includes(n) && /green/.test(t))) want.push(n); });
  const kinds: [RegExp, string][] = [[/polo/, 'polo'], [/t-?shirt|\btee\b/, 'tee'], [/\bshirt/, 'shirt'], [/jeans|denim/, 'jeans'], [/chino/, 'chinos'], [/blazer/, 'blazer'], [/kurta/, 'kurta'], [/hoodie/, 'hoodie'], [/sneaker/, 'sneakers'], [/loafer/, 'loafers'], [/boot/, 'boots'], [/shorts/, 'shorts'], [/dress\b/, 'dress']];
  kinds.forEach(([r, k]) => r.test(t) && !(k === 'shirt' && /t-?shirt/.test(t)) && want.push(k));
  const noOuter = /no (jacket|coat|layer|blazer)|without (a )?(jacket|coat)/.test(t);
  return { ctx: ctxOf(s, { occasion: occ?.id, ...(wx ? { weather: wx.id } : {}), want, noOuter }), said: [occ?.label, wx?.label, ...want].filter((x): x is string => !!x) };
}
export function reply(f: Fit, r: Read): { text: string; tips: string[] } {
  const by = (x: string) => f.items.find((i) => slotOf(i) === x), top = by('top') ?? by('full'), bot = by('bottom'), sh = by('shoes'), out = by('outer'), occ = OCCASIONS.find((o) => o.id === r.ctx.occasion);
  const low = (i?: Item) => i?.name.toLowerCase(), opener = occ ? `For ${occ.label.toLowerCase()}, I’d go ${occ.line}.` : 'Here’s what I’d put on today.';
  const text = `${opener} Start with the ${low(top)}${bot ? `, then the ${low(bot)}` : ''}, and finish with the ${low(sh)}.${out ? ` Throw the ${low(out)} over it.` : ''}`;
  const tips: string[] = [];
  if (top && bot) { const a = nameOf(top.color), b = nameOf(bot.color); tips.push(isNeutral(bot.color) || isNeutral(top.color) ? `${a} gets to lead because ${b === a ? 'the rest is tonal' : `${b.toLowerCase()} stays calm`}.` : `${a} and ${b.toLowerCase()} is a confident pair. Keep the rest simple.`); }
  if (top?.kind === 'shirt') tips.push(f.items.some((i) => i.kind === 'belt') ? 'Tuck the shirt so the belt earns its place.' : 'Roll the sleeves twice, just below the elbow.');
  else if (out?.kind === 'blazer') tips.push('Leave the blazer open. It relaxes the whole thing.'); else if (bot?.kind === 'jeans') tips.push('One small cuff on the jeans shows off the shoes.'); else if (bot) tips.push('Half-tuck the front so your legs look longer.');
  tips.push(f.score.notes[f.score.notes.length - 1] ?? 'Nothing here is fighting. Wear it.');
  return { text, tips: [...new Set(tips)] };
}
export const wornToday = (s: State) => s.plans[dayKey()];
