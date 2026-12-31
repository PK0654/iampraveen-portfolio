import { LIFESTYLES, OCCASIONS, STYLES, WEATHER, coversOf, groupOf, shapeOf, type Kind, type WeatherId } from '../data/taxonomy';
import { SEASONS, hexOf } from '../data/colors';
import { RACK, type RackPiece } from '../data/rack';
import { dist, harmony, isNeutral, lab, lch, nameOf } from './color';
import { balance, clashes, comfort, shape, wrongFor } from './rules';
import { dayKey, fromKey, fromRack, slotOf, type Item, type State } from './store';

export type Ctx = { occasion?: string; weather?: WeatherId; season?: string; want?: string[]; noOuter?: boolean; /** lifestyle ids, the main one first */ life?: string[]; styles?: string[] };
export type Part = { label: string; value: number; why: string };
export type Score = { total: number; parts: Part[]; notes: string[]; /** reasons the total is held down */ holds: string[] };
const clamp = (n: number) => Math.max(0, Math.min(1, n)), low = (s: string) => s.toLowerCase();

function colour(core: Item[]): Part {
  const cs = core.flatMap((i) => (i.color2 && i.pattern !== 'plain' ? [i.color, i.color2] : [i.color])), value = clamp(harmony(cs)), loud = core.filter((i) => !isNeutral(i.color)); let why = '';
  if (core.length < 2) why = 'One colour so far.';
  else if (!loud.length) why = 'All neutrals. Safe, and a little quiet.';
  else if (loud.length === 1) why = `${nameOf(loud[0].color)} leads and the neutrals stay out of its way.`;
  else { let worst = { d: -1, a: loud[0], b: loud[1] }; for (let i = 0; i < loud.length; i++) for (let j = i + 1; j < loud.length; j++) { const d = Math.abs(lch(loud[i].color).H - lch(loud[j].color).H), x = d > 180 ? 360 - d : d, bad = x < 28 ? 0 : x < 60 ? 1 : x < 105 ? 3 : x < 145 ? 2 : 0.5; if (bad > worst.d) worst = { d: bad, a: loud[i], b: loud[j] }; } const p = `${nameOf(worst.a.color)} and ${low(nameOf(worst.b.color))}`; why = worst.d >= 2 ? `${p} pull against each other. A neutral in between would help.` : worst.d >= 1 ? `${p} are close, but not quite a match.` : `${p} work together.`; }
  return { label: 'Colour', value, why };
}
const QUIET: Kind[] = ['watch', 'glasses', 'belt', 'ring', 'bracelet', 'necklace', 'other'];
const everyday = (c: Ctx) => { const l = LIFESTYLES.find((x) => x.id === c.life?.[0]); return l?.everyday ?? 2.1; };
/** The Drip Score: six styling rules, each read from the pieces themselves. No model is involved and nothing is rounded up. */
export function score(items: Item[], c: Ctx = {}): Score {
  if (!items.length) return { total: 0, parts: [], notes: ['Add a top, bottoms and shoes to get a score.'], holds: [] };
  const core = items.filter((i) => slotOf(i) !== 'extra'), cols = core.length ? core : items, f = items.filter((i) => !QUIET.includes(i.kind)), dressy = f.map((i) => i.formality), avg = dressy.reduce((a, b) => a + b, 0) / (f.length || 1);
  const occ = OCCASIONS.find((o) => o.id === c.occasion), wrong = wrongFor(items, c.occasion), clash = clashes(items), parts: Part[] = [colour(cols)];
  if (occ) { const want = occ.id === 'everyday' ? everyday(c) : occ.formality, d = avg - want, eth = items.some((i) => ['kurta', 'kurtaset', 'dhoti', 'traditional'].includes(i.kind)), fest = occ.id === 'festival' || occ.id === 'wedding'; let v = clamp(0.97 - Math.max(0, Math.abs(d) - 0.12) * 0.42 - wrong.length * 0.3); if (fest) v = clamp(v + (eth ? 0.08 : -0.12)); parts.push({ label: 'Occasion', value: v, why: wrong.length ? `${wrong[0].name} isn’t right for ${low(occ.label)}.` : d > 0.6 ? `Dressier than ${low(occ.label)} asks for.` : d < -0.6 ? `A bit casual for ${low(occ.label)}.` : fest && eth ? 'Ethnic wear fits the day.' : fest ? 'Fits, though a kurta would say it better.' : `Pitched right for ${low(occ.label)}.` }); }
  const hi = f.reduce((a, i) => (i.formality > a.formality ? i : a), f[0] ?? items[0]), lo = f.reduce((a, i) => (i.formality < a.formality ? i : a), f[0] ?? items[0]), spread = dressy.length ? hi.formality - lo.formality : 0;
  parts.push({ label: 'Dress code', value: clamp(1.02 - Math.max(0, spread - 0.4) * 0.27), why: spread > 1.7 ? `The ${low(hi.name)} is dressy and the ${low(lo.name)} is casual. Bring one closer to the other.` : spread > 0.9 ? 'Dressed-up and casual pieces meet in the middle.' : 'Every piece is equally dressed.' });
  const sh = shape(core), ba = balance(items, (h) => lab(h)[0]), wx = comfort(items, c.weather ?? 'warm'); parts.push({ label: 'Fit and shape', ...sh }, { label: 'Balance', ...ba }, { label: 'Weather', ...wx });
  const sea = SEASONS.find((x) => x.id === c.season); if (sea) { const pal = [...sea.power, ...sea.neutrals].map(hexOf), near = cols.map((i) => { const d = Math.min(...pal.map((p) => dist(p, i.color))); return clamp(1.05 - d / 46 + (isNeutral(i.color) ? 0.06 : 0)); }), v = near.reduce((a, b) => a + b, 0) / near.length, best = cols[near.indexOf(Math.max(...near))]; parts.push({ label: 'Your colours', value: v, why: v > 0.7 ? `${nameOf(best.color)} is close to your Drip DNA.` : 'Mostly outside your Drip DNA colours.' }); }
  const W: Record<string, number> = { Colour: 0.24, Occasion: 0.2, 'Dress code': 0.16, 'Fit and shape': 0.14, Balance: 0.13, Weather: 0.13, 'Your colours': 0.1 }, sum = parts.reduce((a, p) => a + W[p.label], 0), mean = parts.reduce((a, p) => a + p.value * W[p.label], 0) / sum, worst = Math.min(...parts.filter((p) => p.label !== 'Your colours').map((p) => p.value));
  const got = new Set(core.flatMap((i) => coversOf(i.kind, slotOf(i)))), miss = ([['top', 'a top'], ['bottom', 'bottoms'], ['shoes', 'shoes']] as const).filter(([x]) => !got.has(x)).map((x) => x[1]), holds: string[] = [];
  // one weak rule drags the whole outfit down, the way it does in a mirror
  let t = mean * 0.82 + worst * 0.18; if (miss.length) { t *= 1 - 0.24 * miss.length; holds.push(`Still needs ${miss.join(' and ')}.`); }
  if (clash.length) { t = Math.min(t, 0.5) - 0.06 * (clash.length - 1); holds.push(...clash); } if (wrong.length) { t = Math.min(t, 0.62) - 0.05 * (wrong.length - 1); if (!clash.length) holds.push(`${wrong.map((i) => i.name).join(', ')}: not for ${low(occ!.label)}.`); }
  const by = [...parts].sort((a, b) => a.value - b.value), weak = by.filter((p) => p.value < 0.72).slice(0, 2), strong = [...by].reverse().filter((p) => p.value >= 0.8).slice(0, 2);
  return { total: Math.round(100 * clamp(t)), parts, holds, notes: [...new Set([...holds, ...(core.length > 1 ? [...strong.slice(0, holds.length ? 0 : 1).map((p) => p.why), ...weak.map((p) => p.why), ...(weak.length || holds.length ? [] : strong.slice(1).map((p) => p.why))] : [])])].slice(0, 4) };
}
export const verdict = (n: number) => (n >= 90 ? 'Rare. Everything agrees.' : n >= 80 ? 'Strong. Wear it with confidence.' : n >= 68 ? 'Good, with room to sharpen.' : n >= 52 ? 'Works, but something is off.' : n ? 'Not there yet.' : '');
export const ctxOf = (s: State, o: Ctx = {}): Ctx => ({ weather: s.profile.climate, season: s.dna?.season, life: [s.profile.lifestyle, ...s.profile.lifestyleToo].filter(Boolean), styles: s.profile.styles, ...o });
export function possibilities(items: Item[]) {
  const n = (x: string) => items.filter((i) => slotOf(i) === x && i.kind !== 'suit').length, suits = items.filter((i) => i.kind === 'suit').length;
  return ((n('top') * n('bottom') + n('full')) * (1 + n('outer')) + suits * n('top')) * n('shoes');
}
/** How much a person's days pull a piece forward. The main lifestyle counts double. */
export function pull(i: Item, c: Ctx) {
  let v = 0; (c.life ?? []).forEach((id, k) => { if (LIFESTYLES.find((l) => l.id === id)?.likes.includes(i.kind)) v += k ? 1.5 : 3; });
  const free = c.life?.[0] === 'freelance' || c.life?.[0] === 'other'; (c.styles ?? []).forEach((id) => { if (STYLES.find((x) => x.id === id)?.kinds.some((k) => k === i.kind || k === shapeOf(i.kind))) v += free ? 2.5 : 1.2; });
  if (c.occasion === 'festival' || c.occasion === 'wedding') { if (['kurta', 'kurtaset', 'traditional', 'gilet', 'dhoti'].includes(i.kind)) v += 5; } return v;
}
export type Fit = { items: Item[]; score: Score; /** true when nothing in the wardrobe really suits the occasion and this is the nearest */ stretch?: boolean };
/** Two outfits a friend would call the same: same top and bottoms, or all but one main piece in common. */
export function alike(a: Item[], b: Item[]) { const m = (x: Item[]) => x.filter((i) => slotOf(i) !== 'extra'), p = m(a), q = m(b), same = p.filter((i) => q.some((j) => j.id === i.id)), body = same.filter((i) => slotOf(i) !== 'shoes'); return body.length >= 2 || (body.length === 1 && slotOf(body[0]) === 'full') || same.length >= Math.max(p.length, q.length) - 1; }
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
/** Sample many complete outfits, drop the ones that clash, and return the best that are different from each other. Only ever uses the pieces it is given. */
export function build(all: Item[], c: Ctx, o: { n?: number; lock?: Item[]; seed?: number; avoid?: string[]; /** outfits already in use nearby, most recent last */ recent?: Item[][] } = {}): Fit[] {
  const rand = rng(o.seed ?? (Math.random() * 1e9) | 0), lock = o.lock ?? [], by = (s: string) => { const l = lock.filter((i) => slotOf(i) === s); return l.length ? l : all.filter((i) => slotOf(i) === s); };
  const locked = (s: string) => lock.some((i) => slotOf(i) === s), fits = (l: Item[]) => { if (l.some((i) => lock.includes(i))) return l; const ok = l.filter((i) => !wrongFor([i], c.occasion).length); return ok.length ? ok : l; };
  const tops = fits(by('top')), bots = fits(by('bottom')), shoes = fits(by('shoes')), outs = by('outer').filter((i) => lock.includes(i) || !wrongFor([i], c.occasion).length), full = locked('bottom') ? [] : by('full').filter((i) => lock.includes(i) || (!wrongFor([i], c.occasion).length && (i.kind === 'suit' ? tops.length : !locked('top')))), ext = all.filter((i) => slotOf(i) === 'extra' && i.kind !== 'other' && !(i.warmth >= 2 && ['hot', 'warm', 'monsoon'].includes(c.weather ?? 'warm')) && !wrongFor([i], c.occasion).length);
  if (!shoes.length || (!(tops.length && bots.length) && !full.length)) return [];
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)], w = WEATHER.find((x) => x.id === (c.weather ?? 'warm'))!, pool = new Map<string, Fit & { rank: number }>(), spare: (Fit & { rank: number })[] = [], today = Date.now();
  for (let k = 0; k < 620; k++) {
    const useFull = full.length && (locked('full') || !(tops.length && bots.length) || rand() < 0.35), one = useFull ? pick(full) : null;
    const set = one ? (one.kind === 'suit' ? [one, pick(tops), pick(shoes)] : [one, pick(shoes)]) : [pick(tops), pick(bots), pick(shoes)];
    if (one?.kind !== 'suit' && (locked('outer') || (outs.length && !c.noOuter && rand() < clamp((w.warmth - 4) / 5 + (c.occasion === 'wedding' || c.occasion === 'festival' ? 0.25 : 0))))) set.push(pick(outs));
    const cats = new Set<string>(); lock.filter((i) => slotOf(i) === 'extra').forEach((i) => { set.push(i); cats.add(groupOf(i.kind)); });
    for (const e of [...ext].sort(() => rand() - 0.5)) if (!cats.has(groupOf(e.kind)) && cats.size < 2 && rand() < 0.6 && !clashes([...set, e]).length) { set.push(e); cats.add(groupOf(e.kind)); }
    const key = fitKey(set); if (pool.has(key) || o.avoid?.includes(key)) continue;
    const bad = clashes(set).length, wrong = wrongFor(set, c.occasion).length, sc = score(set, c); let rank = sc.total + rand() * 6 + Math.min(12, set.reduce((a, i) => a + pull(i, c), 0));
    if (c.want?.length) rank += c.want.filter((x) => set.some((i) => i.kind === x || shapeOf(i.kind) === x || nameOf(i.color) === x)).length * 30;
    for (const i of set) { const last = i.wears[i.wears.length - 1]; if (last && today - fromKey(last).getTime() < 4 * 864e5) rank -= 4; if (i.fav) rank += 2; }
    (o.recent ?? []).forEach((r, x, l) => { const age = l.length - x; if (alike(set, r)) rank -= 60; for (const i of set) if (r.some((q) => q.id === i.id)) rank -= slotOf(i) === 'top' || slotOf(i) === 'full' ? 16 : slotOf(i) === 'bottom' ? (age === 1 ? 12 : 5) : slotOf(i) === 'outer' ? 5 : slotOf(i) === 'shoes' ? 2 : 1; });
    const f = { items: set, score: sc, rank: rank - wrong * 40 - bad * 60, ...(wrong ? { stretch: true } : {}) }; if (bad) { if (lock.length > 1) spare.push(f); continue; } pool.set(key, f);
  }
  const out: Fit[] = [], n = o.n ?? 1;
  // pieces the owner locked together stay together, even if I'd never pair them
  const rest = [...(pool.size ? pool.values() : spare)].sort((a, b) => b.rank - a.rank);
  while (out.length < n && rest.length) {
    let bi = 0, bv = -1e9;
    rest.slice(0, 160).forEach((f, i) => { const same = Math.max(0, ...out.map((x) => x.items.filter((a) => slotOf(a) !== 'extra' && f.items.includes(a)).length)); const v = f.rank - same * 9 - (out.some((x) => alike(x.items, f.items)) ? 22 : 0); if (v > bv) { bv = v; bi = i; } });
    out.push(rest.splice(bi, 1)[0]);
  }
  return out;
}
/** What is missing before an occasion can be dressed properly from this wardrobe. */
export function short(all: Item[], occasion: string): string[] { const ok = all.filter((i) => !wrongFor([i], occasion).length), has = (x: string) => ok.some((i) => coversOf(i.kind, slotOf(i)).includes(x as never)); return ([['top', 'top'], ['bottom', 'bottoms'], ['shoes', 'shoes']] as const).filter(([x]) => !has(x)).map((x) => x[1]); }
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
  const kinds: [RegExp, string][] = [[/polo/, 'polo'], [/t-?shirt|\btee\b/, 'tee'], [/\bshirt/, 'shirt'], [/jeans|denim/, 'jeans'], [/chino/, 'chinos'], [/blazer/, 'blazer'], [/kurta/, 'kurta'], [/hoodie/, 'hoodie'], [/sneaker/, 'sneakers'], [/loafer/, 'loafers'], [/henley/, 'henley'], [/suit\b/, 'suit'], [/linen/, 'linenshirt'], [/jogger/, 'joggers'], [/cardigan/, 'cardigan'], [/dhoti/, 'dhoti'], [/boot/, 'boots'], [/shorts/, 'shorts'], [/dress\b/, 'dress']];
  kinds.forEach(([r, k]) => r.test(t) && !(k === 'shirt' && /t-?shirt/.test(t)) && want.push(k));
  const noOuter = /no (jacket|coat|layer|blazer)|without (a )?(jacket|coat)/.test(t);
  return { ctx: ctxOf(s, { occasion: occ?.id ?? 'everyday', ...(wx ? { weather: wx.id } : {}), want, noOuter }), said: [occ?.label, wx?.label, ...want].filter((x): x is string => !!x) };
}
export function reply(f: Fit, r: Read): { text: string; tips: string[] } {
  const by = (x: string) => f.items.find((i) => slotOf(i) === x), top = by('top') ?? by('full'), bot = by('bottom'), sh = by('shoes'), out = by('outer'), occ = OCCASIONS.find((o) => o.id === r.ctx.occasion);
  const low = (i?: Item) => i?.name.toLowerCase(), opener = occ ? `For ${occ.label.toLowerCase()}, I’d go ${occ.line}.` : 'Here’s what I’d put on today.';
  const near = f.stretch ? `Nothing you own is quite right for ${occ?.label.toLowerCase() ?? 'this'}, so this is the closest. ` : '', text = `${near}${opener} Start with the ${low(top)}${bot ? `, then the ${low(bot)}` : ''}, and finish with the ${low(sh)}.${out ? ` Throw the ${low(out)} over it.` : ''}`;
  const tips: string[] = [];
  if (top && bot) { const a = nameOf(top.color), b = nameOf(bot.color); tips.push(isNeutral(bot.color) || isNeutral(top.color) ? `${a} gets to lead because ${b === a ? 'the rest is tonal' : `${b.toLowerCase()} stays calm`}.` : `${a} and ${b.toLowerCase()} is a confident pair. Keep the rest simple.`); }
  if (top && shapeOf(top.kind) === 'shirt') tips.push(f.items.some((i) => i.kind === 'belt') ? 'Tuck the shirt so the belt earns its place.' : 'Roll the sleeves twice, just below the elbow.');
  else if (out?.kind === 'blazer') tips.push('Leave the blazer open. It relaxes the whole thing.'); else if (bot && shapeOf(bot.kind) === 'jeans') tips.push('One small cuff on the jeans shows off the shoes.'); else if (bot) tips.push('Half-tuck the front so your legs look longer.');
  tips.push(f.score.notes[f.score.notes.length - 1] ?? 'Simple and tidy.');
  return { text, tips: [...new Set(tips)] };
}
export const wornToday = (s: State) => s.plans[dayKey()];
