import { CAPSULE, RACK } from '../data/rack';
import { go } from '../ui/kit';
import type { Fit } from './engine';
import { addItems, dayKey, fromRack, slotOf, type Outfit, type State } from './store';

/** Small helpers shared by the screens that hand outfits to each other. */
export const planned = (s: State) => Object.keys(s.plans).filter((k) => k >= dayKey()).length;
export const addCapsule = () => addItems(CAPSULE.map((n) => fromRack(RACK.find((r) => r.name === n)!)));
export const fitName = (f: { items: Fit['items'] }) => { const hero = f.items.find((i) => slotOf(i) === 'outer') ?? f.items.find((i) => ['top', 'full'].includes(slotOf(i))) ?? f.items[0], b = f.items.find((i) => slotOf(i) === 'bottom'); return b && b !== hero ? `${hero.name} + ${b.name.toLowerCase()}` : hero.name; };
export const studioLoad: { next: { ids: string[]; board?: Outfit['board'] } | null } = { next: null };
export const toStudio = (ids: string[], board?: Outfit['board']) => { studioLoad.next = { ids, board }; if (location.hash === '#studio') dispatchEvent(new Event('studio-load')); else go('studio'); };
