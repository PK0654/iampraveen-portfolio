import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clothFor, markOf, refine, runBatch, type Batch, type Job } from '../src/lib/intake';

const job = (name: string, body = name): Job => ({ name, file: new Blob([body]) });
const run = (jobs: Job[], o: Partial<Parameters<typeof runBatch<string>>[1]> = {}) => { const seen: Batch<string>[] = []; return runBatch<string>(jobs, { make: async (j) => j.name, mark: async (f) => await f.text(), known: new Set(), tell: (b) => seen.push(b), ...o }).then((end) => ({ end, seen })); };

describe('adding many photos', () => {
  beforeEach(() => vi.restoreAllMocks());
  it.each([5, 20, 30, 64])('works through all %i photos and counts each one', async (n) => {
    const { end, seen } = await run(Array.from({ length: n }, (_, i) => job('p' + i)));
    expect(end.made).toHaveLength(n); expect(end.over).toBe(true); expect(new Set(seen.map((b) => b.done)).size).toBe(n + 1);
    expect(seen.every((b, i) => !i || b.done >= seen[i - 1].done)).toBe(true); expect(seen[0]).toMatchObject({ done: 0, total: n, over: false });
  });
  it('keeps the good ones when some fail, and says which and why', async () => {
    const { end } = await run(['a', 'b', 'c', 'd'].map((x) => job(x)), { make: async (j) => { if (j.name === 'b') throw new Error('Not a photo'); return j.name; } });
    expect(end.made).toEqual(['a', 'c', 'd']); expect(end.failed).toMatchObject([{ job: { name: 'b' }, why: 'Not a photo' }]); expect(end.done).toBe(4);
  });
  it('never adds the same photo twice, in one batch or against the wardrobe', async () => {
    const { end } = await run([job('a', 'X'), job('copy of a', 'X'), job('old', 'Y'), job('new', 'Z')], { known: new Set(['Y']) });
    expect(end.made).toEqual(['a', 'new']); expect(end.twice.map((j) => j.name)).toEqual(['copy of a', 'old']);
  });
  it('adds a repeat when asked to, and lets several pieces come from one picture', async () => {
    expect((await run([job('old', 'Y')], { known: new Set(['Y']), again: true })).end.made).toEqual(['old']);
    expect((await run([{ ...job('1', 'P'), part: true }, { ...job('2', 'P'), part: true }])).end.made).toEqual(['1', '2']);
  });
  it('a photo that failed can be tried again', async () => { let first = true; const make = async (j: Job) => { if (first) { first = false; throw new Error('no'); } return j.name; }; const a = await run([job('a')], { make }); expect(a.end.failed).toHaveLength(1); expect((await run(a.end.failed.map((f) => f.job), { make })).end.made).toEqual(['a']); });
  it('stops when told to and keeps what is done', async () => { let n = 0; const { end } = await run(['a', 'b', 'c', 'd'].map((x) => job(x)), { make: async (j) => { n++; return j.name; }, stop: () => n >= 2 }); expect(end.made).toEqual(['a', 'b']); expect(end).toMatchObject({ stopped: true, over: true, done: 2 }); });
  it('fingerprints the bytes, not the name', async () => { const a = await markOf(new Blob(['same'])); expect(await markOf(new Blob(['same']))).toBe(a); expect(await markOf(new Blob(['Same']))).not.toBe(a); });
});
describe('what the photo says about the type', () => {
  it('a long sleeve is never filed as a camp collar shirt', () => { expect(refine('camp', { pattern: 'check' }, 1.35)).toBe('shirt'); expect(refine('camp', { pattern: 'print' }, 1.4)).toBe('printshirt'); expect(refine('camp', { pattern: 'print' }, 0.5)).toBe('camp'); expect(refine('camp', { pattern: 'plain' })).toBe('camp'); });
  it('a hoodie keeps the graphic on its chest; trousers and shoes never get one', () => { const g = { pattern: 'graphic' as const }; expect(clothFor('hoodie', g, true).pattern).toBe('graphic'); expect(clothFor('tee', g, true).pattern).toBe('graphic'); expect(clothFor('chinos', g, true).pattern).toBe('plain'); expect(clothFor('sneakers', g, true).pattern).toBe('plain'); });
});
