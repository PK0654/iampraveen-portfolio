import { FACES, cleanShape, type Shape } from '../twin/shape';
import { useSyncExternalStore } from 'react';
import { CATEGORIES, KINDS, LIFESTYLES, OLD_CATS, catOfKind, slotOfKind, type Audience, type Cut, type Kind, type Pattern, type Slot, type WeatherId } from '../data/taxonomy';
import type { Region } from '../data/india';
import { hexOf } from '../data/colors';
import type { RackPiece } from '../data/rack';

export type Item = {
  id: string; name: string; cat: string; kind: Kind; color: string; color2?: string; pattern: Pattern; material: string;
  formality: number; warmth: number; brand?: string; price?: number;
  /** Cut-out shown in the app, the untouched original (for re-cropping), and height / width of the cut-out. */
  img?: string; raw?: string; ratio?: number; fav?: boolean;
  /** How it fits, if the owner said. How a piece in Others is worn, if it can go in an outfit. */
  cut?: Cut; as?: Slot;
  /** Files made for this one garment, by an artist or a photo-to-3D service. They win over the shared models. */
  model?: string; print?: string; /** fingerprint of the photo it came from, so the same photo isn't added twice */ shot?: string; wears: string[]; created: number; source: 'photo' | 'rack';
};
export type Placed = { id: string; x: number; y: number; w: number; z: number; lock?: boolean };
export type Outfit = { id: string; name: string; items: string[]; board?: Placed[]; score: number; occasion?: string; created: number; fav?: boolean; /** made for a planned day and not saved to Fits */ auto?: boolean };
export type Plan = { outfitId: string; occasion?: string; note?: string; worn?: boolean };
export type Build = 'slim' | 'athletic' | 'regular' | 'broad' | 'big';
export type Dna = { season: string; undertone: 'Warm' | 'Neutral' | 'Cool'; depth: 'Light' | 'Medium' | 'Deep'; contrast: 'Soft' | 'Medium' | 'High'; skin: string; hair: string; eyes: string; from: 'selfie' | 'picked' };
export type Msg = { from: 'me' | 'them'; text: string; at: number; outfit?: string[]; tips?: string[] };
export type State = {
  v: 1; onboarded: boolean; howto: boolean; coach: string[];
  profile: { handle: string; audience: Audience; lifestyle: string; lifestyleToo: string[]; lifestyleNote: string; region: Region; styles: string[]; occasions: string[]; climate: WeatherId; build: Build; photo?: string; selfie?: string; hairStyle: string; beard: boolean; body: 'male' | 'female'; facial: 'none' | 'stubble' | 'trim' | 'beard' | 'moustache'; /** face structure, a to e */ face: string; /** height in cm and proportions */ shape: Shape; /** hand-picked Twin colours; without them the Twin uses the DNA reading */ tone?: { skin?: string; hair?: string; eyes?: string }; currency: string; city: string; measure: Record<string, string> };
  dna: Dna | null; twin: boolean;
  items: Item[]; outfits: Outfit[]; plans: Record<string, Plan>;
  board: Placed[]; canvas: string; points: number; days: string[]; awarded: string[];
  order: string[]; custom: { id: string; label: string }[];
  settings: { haptics: boolean; sounds: boolean; hint: boolean; samples: boolean; news: boolean; publicProfile: boolean };
  scene: { agreed: boolean; following: string[]; blocked: string[]; reports: { id: string; at: number }[]; liked: string[]; messages: Record<string, Msg[]>; listings: { itemId: string; price: number }[]; bookings: { service: string; date: string }[] };
  chat: Msg[]; planInterest: string | null; aiInterest: string[]; log: { at: number; what: string }[];
};
const KEY = 'dripfit.v1';
export const fresh = (): State => ({
  v: 1, onboarded: false, howto: false, coach: [],
  profile: { handle: '', audience: 'men', lifestyle: '', lifestyleToo: [], lifestyleNote: '', region: '', styles: [], occasions: ['everyday'], climate: 'warm', build: 'regular', hairStyle: 'short', beard: false, body: 'male', facial: 'none', face: 'a', shape: {}, currency: '₹', city: '', measure: {} },
  dna: null, twin: false, items: [], outfits: [], plans: {}, board: [], canvas: '#eef0f2', points: 0, days: [], awarded: [],
  order: CATEGORIES.map((c) => c.id), custom: [],
  settings: { haptics: true, sounds: false, hint: true, samples: true, news: false, publicProfile: false },
  scene: { agreed: false, following: [], blocked: [], reports: [], liked: [], messages: {}, listings: [], bookings: [] },
  chat: [], planInterest: null, aiInterest: [], log: [],
});
/** Keep a saved value only when it has the same shape as the default, so an old or edited backup can't break a screen. */
const kind = (v: unknown) => (Array.isArray(v) ? 'list' : v === null ? 'null' : typeof v);
const merge = <T extends object>(base: T, saved: unknown): T => {
  const out = { ...base } as Record<string, unknown>; if (kind(saved) !== 'object') return base;
  for (const [k, v] of Object.entries(saved as object)) if (!(k in base) || kind(out[k]) === 'null' || kind(out[k]) === kind(v)) out[k] = v;
  return out as T;
};
export function revive(raw: unknown): State {
  const f = fresh(), r = (raw ?? {}) as Partial<State>;
  if (r.v !== 1) return f;
  const m = merge(f, r), p = (r.profile ?? {}) as Partial<State['profile']>, mine = new Set((Array.isArray(m.custom) ? m.custom : []).map((c) => c.id)), known = new Set(CATEGORIES.map((c) => c.id));
  // the kind decides the folder; pieces the owner put in a folder of their own stay there, and unknown pieces keep their category if it still exists
  const file = (i: Item) => (mine.has(i.cat) || known.has(i.cat) && (i.kind === 'other' || catOfKind(i.kind).id === i.cat) ? i : { ...i, cat: i.kind === 'other' ? OLD_CATS[i.cat] ?? 'others' : catOfKind(i.kind).id });
  m.items = m.items.filter((i) => i && typeof i.id === 'string' && i.kind in KINDS).map((i) => ({ ...i, wears: Array.isArray(i.wears) ? i.wears : [] })).map(file);
  m.order = m.order.some((o) => ['tshirts', 'trousers', 'jeans', 'shoes', 'other', 'watches'].includes(o)) ? [...f.order, ...m.order.filter((o) => mine.has(o))] : m.order.filter((o) => known.has(o) || mine.has(o));
  if (!p.body && p.audience === 'women') f.profile.body = 'female'; if (!p.facial && p.beard) f.profile.facial = 'beard';
  if (!LIFESTYLES.some((l) => l.id === p.lifestyle)) { delete p.lifestyle; }
  const profile = merge(f.profile, p); profile.shape = cleanShape(profile.shape); if (!FACES.some(([id]) => id === profile.face)) profile.face = 'a';
  return { ...m, profile, settings: merge(f.settings, r.settings), scene: merge(f.scene, r.scene), order: [...new Set([...m.order, ...f.order])] };
}
/** Runs while this file is still loading, so it may only use what is defined above it. If saved data can't be read, a copy is kept before anything new is written. */
function load(): State { let raw: string | null = null; try { raw = localStorage.getItem(KEY); return revive(JSON.parse(raw ?? 'null')); } catch (e) { if (raw) { console.error('Saved wardrobe could not be read. A copy was kept.', e); try { localStorage.setItem(KEY + '.unreadable', raw); } catch { /* storage is full */ } } return fresh(); } }
let state = load();
export let storageOk = true;
const subs = new Set<() => void>();
export const get = () => state;
export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; } catch { storageOk = false; }
  subs.forEach((f) => f());
}
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, get);
export const setProfile = (p: Partial<State['profile']>) => set((s) => ({ profile: { ...s.profile, ...p } }));
export const setSetting = (p: Partial<State['settings']>) => set((s) => ({ settings: { ...s.settings, ...p } }));
export const setScene = (p: Partial<State['scene']>) => set((s) => ({ scene: { ...s.scene, ...p } }));

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/* ---- toasts ---- */
export type Toast = { id: string; text: string; points?: number; undo?: () => void };
let toasts: Toast[] = []; const tsubs = new Set<() => void>();
export const useToasts = () => useSyncExternalStore((f) => { tsubs.add(f); return () => tsubs.delete(f); }, () => toasts);
export const dropToast = (id: string) => { toasts = toasts.filter((t) => t.id !== id); tsubs.forEach((f) => f()); };
export function toast(text: string, o: { points?: number; undo?: () => void } = {}) {
  const id = uid(); toasts = [...toasts.filter((t) => t.undo).slice(-1), { id, text, ...o }]; tsubs.forEach((f) => f());
  setTimeout(() => dropToast(id), o.undo ? 6000 : 3000);
}
/** Record an action: adds points, counts today toward the streak, writes the diagnostics log. `once` makes a reward one-time. */
export function award(points: number, what: string, once?: string) {
  const s = state; if (once && s.awarded.includes(once)) points = 0;
  const today = dayKey();
  set({ points: s.points + points, awarded: once && !s.awarded.includes(once) ? [...s.awarded, once] : s.awarded, days: s.days.includes(today) ? s.days : [...s.days, today], log: [...s.log.slice(-79), { at: Date.now(), what }] });
  return points;
}
export const LEVELS = ['Getting Dressed', 'Warming Up', 'Fitted', 'Sharp', 'Dialled In', 'Tastemaker', 'Main Character', 'Drip Lord'];
export const levelOf = (p: number) => ({ n: Math.floor(p / 100), name: LEVELS[Math.min(LEVELS.length - 1, Math.floor(p / 100))], into: p % 100 });
export function streak(days: string[], now = new Date()) {
  const has = new Set(days); let cur = 0, d = has.has(dayKey(now)) ? now : addDays(now, -1);
  while (has.has(dayKey(d))) { cur++; d = addDays(d, -1); }
  let best = 0; for (const k of has) { if (has.has(dayKey(addDays(fromKey(k), -1)))) continue; let n = 0, x = fromKey(k); while (has.has(dayKey(x))) { n++; x = addDays(x, 1); } best = Math.max(best, n); }
  return { cur, best, today: has.has(dayKey(now)) };
}
/* ---- wardrobe ---- */
export const catOf = (id: string) => CATEGORIES.find((c) => c.id === id);
export const catForKind = (k: Kind) => catOfKind(k).id;
export const slotOf = (i: Pick<Item, 'cat' | 'kind' | 'as'>): Slot => slotOfKind(i.kind) ?? i.as ?? (i.cat === 'others' ? 'extra' : catOf(i.cat)?.slot) ?? 'extra';
export function fromRack(p: RackPiece): Item {
  const [, f, w] = KINDS[p.kind];
  return { id: uid(), name: p.name, cat: catForKind(p.kind), kind: p.kind, color: hexOf(p.color), color2: p.color2 && hexOf(p.color2), pattern: p.pattern ?? 'plain', material: p.material, formality: f, warmth: w, wears: [], created: Date.now(), source: 'rack' };
}
export function addItems(all: Item[]) {
  const here = new Set(state.items.map((i) => i.id)), items = all.filter((i) => !here.has(i.id) && !!here.add(i.id)); if (!items.length) return;
  const first = !state.items.length;
  set((s) => ({ items: [...items, ...s.items] }));
  const p = award(items.length * 5, `Added ${items.length} piece${items.length > 1 ? 's' : ''}`) + (first ? award(20, 'First piece', 'first-item') : 0);
  toast(items.length === 1 ? `${items[0].name} is in your wardrobe` : `${items.length} pieces are in your wardrobe`, { points: p });
}
export const patchItem = (id: string, p: Partial<Item>) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }));
export function removeItem(id: string) {
  const before = state;
  set((s) => ({ items: s.items.filter((i) => i.id !== id), board: s.board.filter((b) => b.id !== id), scene: { ...s.scene, listings: s.scene.listings.filter((l) => l.itemId !== id) } }));
  toast('Piece removed', { undo: () => set({ items: before.items, board: before.board, scene: before.scene }) });
}
export function saveOutfit(o: Omit<Outfit, 'id' | 'created'>): Outfit {
  const key = [...o.items].sort().join(), old = state.outfits.find((x) => [...x.items].sort().join() === key);
  if (old?.auto) { const n = { ...old, ...o, auto: undefined }; set((s) => ({ outfits: s.outfits.map((x) => (x.id === old.id ? n : x)) })); toast('Saved to Fits', { points: award(10, 'Saved a fit') + award(15, 'First fit', 'first-fit') }); return n; }
  if (old) { if (o.board) set((s) => ({ outfits: s.outfits.map((x) => (x.id === old.id ? { ...x, board: o.board } : x)) })); toast('Already in Fits'); return old; }
  const n = { ...o, id: uid(), created: Date.now() }; set((s) => ({ outfits: [n, ...s.outfits] }));
  toast('Saved to Fits', { points: award(10, 'Saved a fit') + award(15, 'First fit', 'first-fit') }); return n;
}
/** Planned looks that no day uses any more are dropped, unless they were saved to Fits. */
export const tidyFits = (s: State): Outfit[] => { const used = new Set(Object.values(s.plans).map((p) => p.outfitId)); return s.outfits.filter((o) => !o.auto || used.has(o.id)); };
export const savedFits = (s: State) => s.outfits.filter((o) => !o.auto);
/** An outfit for one day. It reuses an identical look if there is one, and stays out of Fits until it is saved. */
export function lookFor(o: Omit<Outfit, 'id' | 'created' | 'auto'>): Outfit { const key = [...o.items].sort().join(), old = state.outfits.find((x) => [...x.items].sort().join() === key); if (old) return old; const n: Outfit = { ...o, id: uid(), created: Date.now(), auto: true }; set((s) => ({ outfits: [n, ...s.outfits] })); return n; }
export function plan(day: string, p: Plan) { set((s) => { const plans = { ...s.plans, [day]: p }; return { plans, outfits: tidyFits({ ...s, plans }) }; }); award(5, 'Planned a day', 'plan-' + day); }
export function markWorn(ids: string[], day = dayKey()) {
  set((s) => ({ items: s.items.map((i) => (ids.includes(i.id) && !i.wears.includes(day) ? { ...i, wears: [...i.wears, day] } : i)) }));
  toast('Logged as worn', { points: award(5, 'Wore an outfit', 'worn-' + day) });
}
export const visibleCats = (s: State) => {
  const custom = s.custom.map((c) => ({ id: c.id, label: c.label, one: 'piece', icon: 'other' as Kind, slot: 'extra' as Slot, kinds: ['other' as Kind], mine: true }));
  const all = [...CATEGORIES, ...custom];
  return [...s.order, ...custom.map((c) => c.id).filter((i) => !s.order.includes(i))].map((id) => all.find((c) => c.id === id)).filter((c) => !!c)
    .filter((c) => !('for' in c) || !c.for || s.profile.audience !== 'men' || s.items.some((i) => i.cat === c.id));
};
