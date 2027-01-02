import { Undecoded, perform, type Ask, type Answer } from './read';
/** Reads photos away from the page, so scrolling, tapping and the progress bar stay smooth while the models work. One at a time. */
let line: Promise<unknown> = Promise.resolve();
const say = (a: Answer) => (self as unknown as { postMessage(m: Answer): void }).postMessage(a);
self.onmessage = (e: MessageEvent<Ask>) => { const q = e.data; line = line.then(async () => { try { say({ id: q.id, ok: await perform(q) }); } catch (x) { say({ id: q.id, no: (x as Error)?.message || 'This photo could not be read.', undecoded: x instanceof Undecoded }); } }); };
