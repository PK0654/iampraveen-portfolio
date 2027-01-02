import { KINDS, slotOfKind, type Kind } from '../data/taxonomy';
import { nameOf } from './color';
import { putImage, toBlob } from './images';
import type { Cloth } from './look';
import { read } from './reader';
import type { Reading, Small } from './read';
import { catForKind, catOf, get, uid, type Item } from './store';
import { groups, type Box, type Detection } from './vision';

/** One piece waiting to be checked. Its pictures are files, not canvases, so a big batch stays light. */
export type Draft = { item: Item; raw: Blob; art: Blob; url: string; ratio: number; cut: { mask: Small; box: Box; touches: string[] } | null; det: Detection; cloth: Cloth; sleeve?: number; ok: boolean };
const MATERIAL: Partial<Record<Kind, string>> = { jeans: 'Denim', denimjacket: 'Denim', denimshorts: 'Denim', knit: 'Knit', turtleneck: 'Knit', beanie: 'Knit', cardigan: 'Knit', scarf: 'Wool', blazer: 'Wool', suit: 'Wool', trousers: 'Wool', formalpants: 'Wool', coat: 'Wool', tie: 'Silk', traditional: 'Silk', linenshirt: 'Linen', leatherjacket: 'Leather', trackpants: 'Polyester', sneakers: 'Leather', loafers: 'Leather', derbies: 'Leather', boots: 'Leather', sandals: 'Leather', belt: 'Leather', watch: 'Metal', necklace: 'Metal', bracelet: 'Metal', ring: 'Metal', puffer: 'Polyester', bomber: 'Polyester', hightops: 'Canvas', backpack: 'Canvas', tote: 'Canvas' };
export const asKind = (k: Kind): Partial<Item> => ({ kind: k, formality: KINDS[k][1], warmth: KINDS[k][2], material: MATERIAL[k] ?? 'Cotton' });
export const nameFor = (k: Kind, c: string) => (k === 'other' ? 'Other item' : `${nameOf(c)} ${KINDS[k][0].toLowerCase()}`);
/** What the recogniser says, sharpened by what the cloth and the outline show. Fabric can't be told from a photo; a print and a long sleeve can. */
export const refine = (k: Kind, p: Cloth, sleeve?: number): Kind => { const printed = ['print', 'graphic', 'dot'].includes(p.pattern); if (k === 'camp' && (sleeve ?? 0) > 0.75) k = 'shirt'; return k === 'shirt' && printed ? 'printshirt' : k; };
/** Patterns are read for clothes. On shoes, watches and bags the same signs are laces, dials and straps. */
export const clothFor = (k: Kind, p: Cloth, cut: boolean): Cloth => { const s = slotOfKind(k); if (!cut || !s || ['shoes', 'extra'].includes(s) || ['jeans', 'denimjacket', 'cargos', 'blazer', 'coat', 'suit', 'puffer'].includes(k)) return { pattern: 'plain' }; return s !== 'top' && !['hoodie', 'sweatshirt'].includes(k) && p.pattern === 'graphic' ? { pattern: 'plain' } : k === 'shirt' && p.pattern === 'graphic' ? { pattern: 'plain' } : p; };

/** What was read from a photo, as a piece to check. `cat` is set when it was added from a folder. */
export function toDraft(r: Reading, cat?: string, shot?: string): Draft {
  // a folder is a strong hint, not proof: jeans added from Tops are still jeans, so that gets asked
  const det = r.det, folder = cat ? catOf(cat) : undefined, top = groups(det.best)[0], odd = !!folder && det.sure && !folder.kinds.includes(top.kind), known: Kind = cat === 'others' ? 'other' : folder ? det.best.find((b) => folder.kinds.includes(b.kind))?.kind ?? folder.kinds[0] : cat && !det.sure ? 'other' : top.kind;
  const cloth = clothFor(known, r.cloth, !!r.cut), kind = refine(known, cloth, r.sleeve);
  return { raw: r.raw, art: r.art, ratio: r.ratio, cut: r.cut, cloth: r.cloth, sleeve: r.sleeve, url: URL.createObjectURL(r.art), det, ok: cat ? cat === 'others' || !odd : det.sure, item: { id: uid(), name: nameFor(kind, r.color), cat: cat ?? catForKind(kind), color: r.color, ...cloth, ...asKind(kind), kind, wears: [], created: Date.now(), source: 'photo', ...(shot ? { shot } : {}) } as Item };
}
export const draftFrom = async (src: Blob | HTMLCanvasElement, smart: boolean, cat?: string, o: { shot?: string; max?: number } = {}): Promise<Draft> => toDraft(await read(src instanceof Blob ? src : await toBlob(src, 'image/jpeg'), smart, get().profile.audience, o.max), cat, o.shot);
/** Put the pictures away for good and hand back the finished piece. */
export async function finishDraft(d: Draft): Promise<Item> { const i = { ...d.item, img: await putImage(d.art), ratio: d.ratio, raw: await putImage(d.raw) }; return i.name.trim() ? i : { ...i, name: nameFor(i.kind, i.color) }; }
export const dropDraft = (d: Draft) => URL.revokeObjectURL(d.url);

/** A photo's fingerprint, made from the file's own bytes: the same file always gives the same one, whatever it is called. */
export async function markOf(f: Blob): Promise<string> {
  const b = await f.arrayBuffer(); if (globalThis.crypto?.subtle) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', b)); return Array.from(h.slice(0, 12), (x) => x.toString(16).padStart(2, '0')).join(''); }
  let h = 2166136261, g = 5381; const v = new Uint8Array(b); for (let i = 0; i < v.length; i++) { h = Math.imul(h ^ v[i], 16777619); g = (Math.imul(g, 33) + v[i]) | 0; } return (h >>> 0).toString(16) + (g >>> 0).toString(16) + v.length.toString(16);
}
export type Job = { file: Blob; name: string; max?: number; /** a piece boxed by hand out of a bigger photo: several can come from one picture */ part?: boolean };
export type Batch<D> = { total: number; done: number; /** the photo being worked on now */ now: string; made: D[]; failed: { job: Job; why: string }[]; twice: Job[]; stopped: boolean; over: boolean };
/** Work through photos one at a time. A photo that fails is set aside with its reason and the rest carry on; a photo that is already here is never added twice. */
export async function runBatch<D>(jobs: Job[], o: { make: (j: Job, mark?: string) => Promise<D>; mark: (f: Blob) => Promise<string>; known: Set<string>; tell: (b: Batch<D>) => void; stop?: () => boolean; again?: boolean }): Promise<Batch<D>> {
  const b: Batch<D> = { total: jobs.length, done: 0, now: jobs[0]?.name ?? '', made: [], failed: [], twice: [], stopped: false, over: false }, seen = new Set(o.known), tell = () => o.tell({ ...b, made: [...b.made], failed: [...b.failed], twice: [...b.twice] }); tell();
  for (const j of jobs) {
    if (o.stop?.()) { b.stopped = true; break; } b.now = j.name; tell();
    try { const m = j.part ? undefined : await o.mark(j.file).catch(() => undefined); if (m && !o.again && seen.has(m)) b.twice.push(j); else { b.made.push(await o.make(j, m)); if (m) seen.add(m); } } catch (e) { b.failed.push({ job: j, why: (e as Error)?.message || 'This photo could not be read.' }); }
    b.done++; tell();
  }
  b.over = true; tell(); return b;
}
