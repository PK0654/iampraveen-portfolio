import type { Audience } from '../data/taxonomy';
import { toCanvas } from './images';
import { big, perform, type Ask, type Answer, type Reading, type Small, type Source } from './read';
import type { Box, Detection, Mask } from './vision';
/**
 * The page's side of the photo worker. If the worker can't start (an old browser, or a page that blocks workers), the same
 * code runs on the page instead: slower to the touch, same result.
 */
type Body = Ask extends infer A ? (A extends { id: number } ? Omit<A, 'id'> : never) : never;
let w: Worker | null = null, ready: Promise<boolean> | null = null, n = 0; const wait = new Map<number, { ok: (v: unknown) => void; no: (e: Error) => void }>();
class Lost extends Error {}
const drop = () => { w?.terminate(); w = null; ready = Promise.resolve(false); for (const p of wait.values()) p.no(new Lost('The photo worker stopped.')); wait.clear(); };
const send = (q: Body, move: Transferable[] = []) => new Promise<unknown>((ok, no) => { const id = ++n; wait.set(id, { ok, no }); w!.postMessage({ ...q, id }, move); });
const start = () => (ready ??= (async () => {
  try {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return false;
    w = new Worker(new URL('./photo.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<Answer>) => { const a = e.data, p = wait.get(a.id); wait.delete(a.id); if (!p) return; if (a.no) p.no(Object.assign(new Error(a.no), { undecoded: a.undecoded })); else p.ok(a.ok); };
    w.onerror = (e) => { e.preventDefault(); drop(); };
    // the models are a one-time 29 MB download, so a slow first start is normal; silence for this long is not
    await Promise.race([send({ op: 'warm' }), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 90000))]); return true;
  } catch (e) { console.warn('Reading photos on the page instead of in the background.', e); drop(); return false; }
})());
async function run(q: Body): Promise<unknown> {
  if (await start()) { try { return await send(q); } catch (e) { if (!(e instanceof Lost)) throw e; } }
  return perform({ ...q, id: 0 } as Ask);
}
/** Start loading as soon as a person opens Add. */
export const warmUp = () => { void start().then((ok) => { if (!ok) void perform({ id: 0, op: 'warm' }).catch(() => 0); }); };
/** 'worker' or 'page': where photos are being read. */
export const where = async () => ((await start()) ? 'worker' : 'page');
export async function read(src: Source, smart: boolean, audience: Audience, max = 1100): Promise<Reading> {
  try { return (await run({ op: 'read', src, smart, audience, max })) as Reading; }
  catch (e) {
    // some phones can open a HEIC photo on the page but not in a worker
    if (!(e as { undecoded?: boolean }).undecoded || !(src instanceof Blob)) throw e; const c = await toCanvas(src, max); return (await run({ op: 'read', src: await createImageBitmap(c), smart, audience, max })) as Reading;
  }
}
export async function maskAt(c: HTMLCanvasElement, tap: { x: number; y: number }): Promise<Mask | null> { const m = (await run({ op: 'mask', src: await createImageBitmap(c), tap })) as Small | null; return m && big(m); }
export const look = async (raw: Blob, art: Blob | null, box: Box | null, audience: Audience) => (await run({ op: 'detect', raw, art, box, audience })) as Detection;
