import { festivalOn } from '../data/india';
import { LIFESTYLES } from '../data/taxonomy';
import { CAPSULE, RACK } from '../data/rack';
import { go } from '../ui/kit';
import type { Fit } from './engine';
import { addItems, dayKey, fromRack, slotOf, type Outfit, type State } from './store';

/** Small helpers shared by the screens that hand outfits to each other. */
export const planned = (s: State) => Object.keys(s.plans).filter((k) => k >= dayKey()).length;
export const addCapsule = () => addItems(CAPSULE.map((n) => fromRack(RACK.find((r) => r.name === n)!)));
export const fitName = (f: { items: Fit['items'] }) => { const hero = f.items.find((i) => slotOf(i) === 'outer') ?? f.items.find((i) => ['top', 'full'].includes(slotOf(i))) ?? f.items[0], b = f.items.find((i) => slotOf(i) === 'bottom'); return b && b !== hero ? `${hero.name} + ${b.name.toLowerCase()}` : hero.name; };
/** What a day most likely calls for: a festival, the person's working day, or one of the things they go out for. */
export function dayOccasion(s: State, d: Date): string {
  const p = s.profile.occasions, life = LIFESTYLES.find((l) => l.id === s.profile.lifestyle), f = festivalOn(dayKey(d), s.profile.region), wk = d.getDay() === 0 || d.getDay() === 6;
  if (f?.dress && (s.profile.region || p.includes('festival'))) return 'festival';
  if (!wk) return life ? (p.includes(life.weekday) || !p.length ? life.weekday : p[0]) : ['office', 'college', 'home'].find((x) => p.includes(x)) ?? p[0] ?? 'everyday';
  const out = p.filter((o) => !['office', 'college', 'home', 'wedding', 'festival', 'sport'].includes(o)); return out[d.getDay() ? 0 : 1 % (out.length || 1)] ?? 'everyday';
}
export const studioLoad: { next: { ids: string[]; board?: Outfit['board'] } | null } = { next: null };
export const toStudio = (ids: string[], board?: Outfit['board']) => { studioLoad.next = { ids, board }; if (location.hash === '#studio') dispatchEvent(new Event('studio-load')); else go('studio'); };
