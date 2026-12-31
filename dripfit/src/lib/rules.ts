import { WEATHER, cutOfKind, coversOf, groupOf, shapeOf, type Kind } from '../data/taxonomy';
import { slotOf as slotFor, type Item } from './store';

/** What goes with what. These are plain rules, written down once: the outfit builder skips what they forbid and the Drip Score explains them. */
const is = (...k: Kind[]) => new Set<Kind>(k), has = (i: Item[], s: Set<Kind>) => i.find((x) => s.has(x.kind));
const SPORT = is('joggers', 'trackpants'), SHORT = is('shorts', 'denimshorts'), TAILORED = is('blazer', 'suit'), DRESSY = is('formalshirt', 'blazer', 'suit', 'tie', 'derbies', 'formalpants'), OPEN = is('sandals', 'slippers'), ETHNIC = is('kurta', 'kurtaset', 'dhoti', 'traditional'), COLLAR = is('shirt', 'formalshirt', 'oxford', 'linenshirt'), WARM = is('coat', 'puffer', 'knit', 'turtleneck', 'leatherjacket', 'cardigan', 'beanie', 'scarf');
const names = (a: Item, b: Item) => `${a.name} and ${b.name}`;

/** Pieces that don't belong together. An empty list means the outfit holds up. */
export function clashes(its: Item[]): string[] {
  const out: string[] = [], bad = (a: Item | undefined, b: Item | undefined, why: string) => { if (a && b && a !== b) out.push(`${names(a, b)}: ${why}`); };
  const g = (...k: Kind[]) => has(its, is(...k)), sport = has(its, SPORT), short = has(its, SHORT), eth = has(its, ETHNIC), tie = g('tie'), suit = g('suit'), open = has(its, OPEN), dhoti = g('dhoti');
  // two things on the same part of the body
  const seen = new Map<string, Item>(); for (const i of its) for (const s of coversOf(i.kind, slotFor(i))) if (s !== 'extra') { const o = seen.get(s); if (o) bad(o, i, 'only one of them can be worn at a time.'); else seen.set(s, i); }
  bad(sport, has(its, DRESSY), 'gym bottoms and dressy pieces pull in opposite directions.'); bad(sport, g('loafers', 'boots', 'gilet'), 'gym bottoms need trainers.');
  bad(short, has(its, DRESSY), 'shorts are too casual for this.'); bad(short, has(its, WARM), 'bare legs under a winter layer.'); bad(short, g('boots'), 'boots are too heavy for shorts.');
  if (tie && !has(its, COLLAR)) out.push(`${tie.name}: a tie needs a shirt with a collar.`); bad(tie, g('jeans', 'cargos', 'hoodie', 'hightops', 'cap', 'beanie', 'bucket'), 'a tie asks for dressier company.');
  if (!eth) { bad(open, has(its, DRESSY), 'open shoes undo a formal outfit.'); bad(open, has(its, WARM), 'open shoes with winter layers.'); bad(g('slippers'), g('trousers', 'chinos', 'jeans', 'oxford'), 'slippers stay at home.'); }
  bad(g('hightops'), has(its, DRESSY), 'high-tops are too sporty for this.'); bad(g('derbies'), g('cargos', 'hoodie', 'sweatshirt', 'tank'), 'dress shoes with sporty pieces.');
  bad(has(its, TAILORED), g('tank', 'hoodie', 'sweatshirt', 'cargos', 'cap', 'bucket', 'beanie', 'backpack', 'camp'), 'tailoring needs something smarter.'); bad(suit, g('tee', 'henley', 'jeans', 'printshirt', 'sneakers'), 'a suit wants a proper shirt and shoes.');
  if (eth) { const b = has(its, is('joggers', 'trackpants', 'shorts', 'denimshorts', 'cargos', 'skirt')); bad(eth, b, 'ethnic wear needs full, tidy bottoms.'); bad(eth, g('hoodie', 'bomber', 'puffer', 'denimjacket', 'leatherjacket', 'overshirt', 'cardigan', 'tie', 'hightops', 'boots', 'cap', 'beanie', 'bucket', 'backpack'), 'that takes the ethnic piece out of its setting.'); }
  if (dhoti && !g('kurta', 'traditional')) { const t = its.find((i) => slotFor(i) === 'top'); bad(dhoti, t, 'a dhoti is worn with a kurta or traditional top.'); }
  bad(g('cardigan'), g('hoodie', 'sweatshirt', 'knit', 'tank'), 'two loose knits on top of each other.');
  return [...new Set(out)];
}

/** Kinds that don't suit an occasion at all. */
const NO: Record<string, Set<Kind>> = {
  office: is('tank', 'shorts', 'denimshorts', 'joggers', 'trackpants', 'slippers', 'sandals', 'hoodie', 'cap', 'bucket', 'beanie', 'camp', 'dhoti', 'sweatshirt', 'cargos'),
  wedding: is('tee', 'henley', 'tank', 'hoodie', 'sweatshirt', 'shorts', 'denimshorts', 'joggers', 'trackpants', 'cargos', 'jeans', 'slippers', 'hightops', 'cap', 'bucket', 'beanie', 'puffer', 'bomber', 'denimjacket', 'overshirt', 'camp', 'backpack'),
  festival: is('tank', 'hoodie', 'sweatshirt', 'shorts', 'denimshorts', 'joggers', 'trackpants', 'cargos', 'slippers', 'hightops', 'cap', 'bucket', 'beanie', 'puffer', 'backpack'),
  college: is('suit', 'tie', 'slippers', 'dhoti', 'traditional'), home: is('suit', 'tie', 'coat', 'derbies', 'traditional'), everyday: is('suit', 'tie', 'traditional', 'trackpants', 'slippers', 'dhoti'),
  date: is('tank', 'trackpants', 'joggers', 'slippers', 'cap', 'bucket', 'backpack', 'dhoti'), party: is('trackpants', 'slippers', 'joggers', 'backpack', 'dhoti'), travel: is('suit', 'tie', 'derbies', 'traditional', 'dhoti', 'slippers'),
  sport: is('formalshirt', 'oxford', 'shirt', 'linenshirt', 'printshirt', 'camp', 'blazer', 'suit', 'gilet', 'coat', 'jeans', 'chinos', 'trousers', 'formalpants', 'cargos', 'denimshorts', 'loafers', 'derbies', 'boots', 'sandals', 'slippers', 'kurta', 'kurtaset', 'dhoti', 'traditional', 'tie', 'belt', 'scarf', 'leatherjacket', 'denimjacket', 'overshirt', 'cardigan', 'knit', 'turtleneck', 'dress', 'skirt'),
};
export const wrongFor = (its: Item[], occasion?: string) => (occasion && NO[occasion] ? its.filter((i) => NO[occasion].has(i.kind)) : []);

export type Read = { value: number; why: string };
const clamp = (n: number) => Math.max(0, Math.min(1, n));
/** Shape: how slim and loose pieces sit against each other. Sizes and photos of you wearing it would be needed for more than this. */
export function shape(its: Item[]): Read {
  const cut = (i: Item) => ({ slim: 0, regular: 1, loose: 2 })[i.cut ?? cutOfKind(i.kind)], by = (s: string) => its.find((i) => coversOf(i.kind, slotFor(i)).includes(s as never)), t = by('top'), b = by('bottom'), o = by('outer');
  if (!t && !b) return { value: 0.5, why: 'Needs a top and bottoms to judge the shape.' }; if (!t || !b) return { value: 0.6, why: 'Half an outfit, so the shape is open.' }; if (t === b) return { value: 0.84, why: 'One piece sets the whole line.' };
  let v = 0.86, why = 'Easy, even proportions.'; const x = cut(t), y = cut(b);
  if (x === 2 && y === 2) { v = 0.56; why = 'Loose on top and below. One slimmer piece would give it shape.'; } else if (x === 0 && y === 0) { v = 0.76; why = 'Slim all over. Neat, a little tight-lined.'; } else if (Math.abs(x - y) === 2) { v = 0.95; why = x > y ? 'A loose top over slim bottoms balances well.' : 'A slim top over loose bottoms balances well.'; } else if (x === 1 && y === 1) { v = 0.82; why = 'Regular on regular. Clean, if a little safe.'; }
  if (o && o !== b && cut(o) < x) { v -= 0.16; why = `The ${o.name.toLowerCase()} is slimmer than what’s under it, so it will bunch.`; }
  if (['camp', 'overshirt'].includes(shapeOf(t.kind)) && b.kind === 'formalpants') v -= 0.06; return { value: clamp(v), why };
}
/** Balance: one thing to look at, the rest in support. */
export function balance(its: Item[], light: (h: string) => number): Read {
  const core = its.filter((i) => slotFor(i) !== 'extra'), extra = its.filter((i) => slotFor(i) === 'extra' && i.kind !== 'other'), loud = core.filter((i) => i.pattern !== 'plain'), good: string[] = [], bad: string[] = []; let v = 0.74;
  if (loud.length > 1) { v -= 0.2 * (loud.length - 1); bad.push(`${loud[0].name} and ${loud[1].name} both have a pattern and compete.`); } else if (loud.length === 1) { v += 0.08; good.push(`The ${loud[0].pattern === 'graphic' ? 'graphic' : loud[0].pattern} on the ${loud[0].name.toLowerCase()} is the one thing to look at.`); }
  if (!extra.length) { v -= 0.05; bad.push('No accessory yet. A watch or belt would finish it.'); } else if (extra.length <= 2) { v += 0.09; good.push(`The ${extra[0].name.toLowerCase()} finishes it.`); } else if (extra.length > 3) { v -= 0.12; bad.push('That’s a lot of accessories.'); }
  const belt = its.find((i) => i.kind === 'belt'), sh = its.find((i) => slotFor(i) === 'shoes' && ['loafers', 'derbies', 'boots'].includes(i.kind)); if (belt && sh) { const d = Math.abs(light(belt.color) - light(sh.color)); if (d < 14) { v += 0.09; good.push('Belt and shoes match.'); } else { v -= 0.09; bad.push('Belt and shoes are different leathers.'); } }
  const t = core.find((i) => slotFor(i) === 'top'), b = core.find((i) => slotFor(i) === 'bottom'); if (t && b && Math.abs(light(t.color) - light(b.color)) < 9 && loud.length === 0) { v -= 0.1; bad.push('Top and bottoms are nearly the same tone, so the middle disappears.'); }
  const o = core.find((i) => slotFor(i) === 'outer'); if (o && t && t.kind !== 'hoodie') v += 0.05; if (o?.kind === 'denimjacket' && b && ['jeans', 'denimshorts'].includes(b.kind)) { v -= Math.abs(light(o.color) - light(b.color)) < 20 ? 0.18 : 0.04; bad.push('Denim on denim needs two clearly different washes.'); }
  return { value: clamp(v), why: (bad.length ? bad : good).slice(0, 2).join(' ') || 'Simple and tidy. Nothing leads.' };
}
/** Weather, using how warm each piece is and what rain does to it. */
export function comfort(its: Item[], id: string): Read {
  const w = WEATHER.find((x) => x.id === id) ?? WEATHER[2], core = its.filter((i) => slotFor(i) !== 'extra'), warm = core.reduce((a, i) => a + i.warmth, 0), d = warm - w.warmth; let v = clamp(1 - Math.max(0, Math.abs(d) - 0.5) * (d > 0 ? 0.17 : 0.13)), why = d > 2 ? `Warm for ${w.label.toLowerCase()} weather. Drop a layer or go lighter.` : d < -2.4 ? `Light for ${w.label.toLowerCase()} weather. Add a layer.` : `Right weight for ${w.label.toLowerCase()} weather.`;
  const linen = core.find((i) => i.material === 'Linen'); if (linen && (id === 'hot' || id === 'monsoon')) { v = clamp(v + 0.05); if (d <= 2) why = `The ${linen.name.toLowerCase()} breathes well in this.`; }
  if (id === 'monsoon') { const wet = core.find((i) => i.material === 'Suede' || (i.material === 'Wool' && i.kind !== 'gilet')) ?? core.find((i) => i.kind === 'derbies' || i.kind === 'loafers'), pale = core.find((i) => slotFor(i) === 'bottom' && parseInt(i.color.slice(1, 3), 16) > 225); if (wet) { v -= wet.material === 'Suede' ? 0.3 : 0.14; why = `Rain is hard on the ${wet.name.toLowerCase()}.`; } if (pale) { v -= 0.1; why += ` Pale bottoms will show every splash.`; } }
  return { value: clamp(v), why };
}
