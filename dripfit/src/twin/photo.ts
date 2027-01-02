/**
 * From a cut-out photo of one garment to the cloth of its 3D model.
 *   read():  finds the parts in the silhouette (torso, shoulder line, armpits, sleeves, or hips, crotch and legs) and measures them
 *   paint(): lays the photo on the model's flat panels, part by part, so a check, a print or a pocket lands where it sits on the real piece
 * Nothing here guesses at what the photo does not show: the back is filled with cloth sampled from the front.
 */
export type Pixels = { w: number; h: number; d: Uint8ClampedArray };
type Pt = { x: number; y: number };
/** A sleeve or a leg: matching points on its two edges, from where it joins the body to its end. */
type Limb = { out: Pt[]; inn: Pt[]; len: number; end: number };
export type Top = { kind: 'top'; w: number; L: [number, number]; R: [number, number]; pit: number; hem: number; tip: [[number, number], [number, number]]; arms: [Limb | null, Limb | null]; /** total length, sleeve length and cuff, all over the chest width */ length: number; sleeve: number };
export type Legs = { kind: 'legs'; w: number; top: number; crotch: number; mid: [number, number]; edge: [Float32Array, Float32Array]; arms: [Limb, Limb]; length: number; cuff: number };
export type Read = Top | Legs;
const N = 26, lerp = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1] ?? 0; }, pct = (v: number[], p: number) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0; };
/** Straight line through points, ignoring the odd ones out. */
function line(p: [number, number][]): [number, number] {
  let q = p, a = 0, b = 0;
  for (let k = 0; k < 4; k++) { const n = q.length, mx = q.reduce((s, c) => s + c[0], 0) / n, my = q.reduce((s, c) => s + c[1], 0) / n, v = q.reduce((s, c) => s + (c[0] - mx) ** 2, 0); a = v ? q.reduce((s, c) => s + (c[0] - mx) * (c[1] - my), 0) / v : 0; b = my - a * mx; const e = med(q.map((c) => Math.abs(c[1] - a * c[0] - b))) * 2.5 + 0.6, r = q.filter((c) => Math.abs(c[1] - a * c[0] - b) < e); if (r.length < 4 || r.length === n) break; q = r; }
  return [a, b];
}
/** The garment's silhouette, in one piece. */
export function silhouette({ w, h, d }: Pixels) {
  const m = new Uint8Array(w * h), id = new Int32Array(w * h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 140 ? 1 : 0;
  let best = 0, size = 0, k = 0; for (let s = 0; s < m.length; s++) if (m[s] && !id[s]) { k++; let n = 0; const st = [s]; id[s] = k; while (st.length) { const p = st.pop()!, x = p % w; n++; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < m.length && m[q] && !id[q]) { id[q] = k; st.push(q); } } if (n > size) { size = n; best = k; } }
  for (let i = 0; i < m.length; i++) m[i] = id[i] === best ? 1 : 0; return { m, size };
}
const runs = (m: Uint8Array, w: number, y: number, min = 3) => { const o: [number, number][] = []; let s = -1; for (let x = 0; x <= w; x++) { const on = x < w && m[y * w + x]; if (on && s < 0) s = x; if (!on && s >= 0) { if (x - s >= min) o.push([s, x - 1]); s = -1; } } return o; };
/** Walks a limb from the pixels it starts at, so a bent sleeve is followed round the bend. `side` is -1 for the left of the photo. */
function limb(m: Uint8Array, w: number, h: number, seed: number[], side: number, from?: [Pt, Pt], short?: { point: Pt; max: number }): Limb | null {
  const step: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]];
  const walk = (from: number[]) => { const far = new Float32Array(w * h).fill(1e9); let q = from; for (const p of q) far[p] = 0;
  for (let g = 0; q.length && g < 4000; g++) { const nx: number[] = []; for (const p of q) { const x = p % w, y = (p / w) | 0; for (const [a, b, c] of step) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const r = Y * w + X; if (m[r] && far[p] + c < far[r] - 0.01) { far[r] = far[p] + c; nx.push(r); } } } q = nx; } return far; }, reach = (f: Float32Array) => { const a: number[] = []; for (let i = 0; i < f.length; i++) if (f[i] < 1e8) a.push(f[i]); return a; };
  const start = seed.filter((p) => m[p]); if (start.length < 3) return null; const go = walk(start), all = reach(go); if (all.length < 40) return null; const L = pct(all, 0.985); if (L < 4) return null;
  if (short && L < short.max) { // a short sleeve is one flat piece: the two corners of its cuff, carried straight back to the point of the shoulder
    const c = { x: 0, y: 0, a: 0, b: 0, n: 0, m: 0 }; for (const p of start) { c.x += p % w; c.y += (p / w) | 0; c.n++; } for (let i = 0; i < go.length; i++) if (go[i] > L * 0.7 && go[i] <= L) { c.a += i % w; c.b += (i / w) | 0; c.m++; }
    const ax = c.a / c.m - c.x / c.n, ay = c.b / c.m - c.y / c.n, l = Math.hypot(ax, ay) || 1, d = { x: ax / l, y: ay / l }; let n = { x: d.y, y: -d.x }; if (n.x * side - n.y * 0.6 < 0) n = { x: -n.x, y: -n.y };
    const corner = (k: number) => { let b = -1e9, at = { x: 0, y: 0 }; for (let i = 0; i < go.length; i++) if (go[i] < 1e8) { const x = i % w, y = (i / w) | 0, v = x * (d.x + n.x * k) + y * (d.y + n.y * k); if (v > b) { b = v; at = { x, y }; } } return at; }, o = corner(0.62), e = corner(-0.62), S = short.point, I = { x: S.x + e.x - o.x, y: S.y + e.y - o.y }, run = (p: Pt, q: Pt) => Array.from({ length: N + 1 }, (_, k) => ({ x: lerp(p.x, q.x, k / N), y: lerp(p.y, q.y, k / N) }));
    return { out: run(S, o), inn: run(I, e), len: Math.hypot((o.x + e.x - S.x - I.x) / 2, (o.y + e.y - S.y - I.y) / 2), end: Math.hypot(o.x - e.x, o.y - e.y) };
  }
  // the end of the limb is a straight cut across it. Measuring back from there keeps every level square to the cloth, even where it meets the body at a slant
  const mean = (lo: number, hi: number) => { let x = 0, y = 0, n = 0; for (let i = 0; i < go.length; i++) if (go[i] >= lo && go[i] <= hi) { x += i % w; y += (i / w) | 0; n++; } return { x: x / (n || 1), y: y / (n || 1) }; }, A = mean(L * 0.55, L * 0.7), B = mean(L * 0.82, L * 0.95), dl = Math.hypot(B.x - A.x, B.y - A.y) || 1, pr0: [number, number][] = [];
  for (let i = 0; i < go.length; i++) if (go[i] < 1e8 && go[i] > L * 0.72) pr0.push([((i % w) * (B.x - A.x) + ((i / w) | 0) * (B.y - A.y)) / dl, i]); const top = pct(pr0.map((q) => q[0]), 0.985), back = walk(pr0.filter((q) => q[0] >= top - 1).map((q) => q[1])), len = pct(reach(back), 0.985), far = back.map((v) => (v < 1e8 ? Math.max(0, len - v) : v));
  const mid: Pt[] = [], cells: Pt[][] = Array.from({ length: N + 1 }, () => []); for (let i = 0; i < far.length; i++) if (far[i] < 1e8) { const k = Math.round((far[i] / len) * N); if (k <= N) cells[k].push({ x: i % w, y: (i / w) | 0 }); }
  for (const c of cells) mid.push(c.length ? { x: c.reduce((s, p) => s + p.x, 0) / c.length, y: c.reduce((s, p) => s + p.y, 0) / c.length } : mid[mid.length - 1]);
  const out: Pt[] = [], inn: Pt[] = [];
  for (let k = 0; k <= N; k++) { const a = mid[Math.max(0, k - 3)], b = mid[Math.min(N, k + 3)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; let nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l; if (nx * side - ny * 0.6 < 0) { nx = -nx; ny = -ny; } const c = cells[k].length ? cells[k] : [mid[k]], pr = c.map((p) => (p.x - mid[k].x) * nx + (p.y - mid[k].y) * ny), hi = pct(pr, 0.98), lo = pct(pr, 0.02); out.push({ x: mid[k].x + nx * hi, y: mid[k].y + ny * hi }); inn.push({ x: mid[k].x + nx * lo, y: mid[k].y + ny * lo }); }
  // at the cut end the last rows are thin, so they follow on from the ones before; at the shoulder a sleeve narrows to a corner, so it keeps its width and runs on into the body
  for (const v of [out, inn]) for (let k = N - 1; k <= N; k++) v[k] = { x: v[N - 2].x + ((v[N - 2].x - v[N - 5].x) / 3) * (k - N + 2), y: v[N - 2].y + ((v[N - 2].y - v[N - 5].y) / 3) * (k - N + 2) };
  if (from) for (let k = 0; k < 7; k++) { out[k] = { x: lerp(from[0].x, out[7].x, k / 7), y: lerp(from[0].y, out[7].y, k / 7) }; inn[k] = { x: lerp(from[1].x, inn[7].x, k / 7), y: lerp(from[1].y, inn[7].y, k / 7) }; }
  else { const W = pct(out.map((p, i) => Math.hypot(p.x - inn[i].x, p.y - inn[i].y)), 0.6); for (let k = 0; k < N * 0.6; k++) { const d = { x: inn[k].x - out[k].x, y: inn[k].y - out[k].y }, l = Math.hypot(d.x, d.y) || 1; if (l < W * 0.95) { const j = Math.round(N * 0.6), e = { x: inn[j].x - out[j].x, y: inn[j].y - out[j].y }, el = Math.hypot(e.x, e.y) || 1, q = { x: e.x / el, y: e.y / el }, ql = Math.hypot(q.x, q.y) || 1; inn[k] = { x: out[k].x + (q.x / ql) * W, y: out[k].y + (q.y / ql) * W }; } } }
  const soft = (v: Pt[]) => v.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(N, i + 1); return { x: (v[a].x + 2 * v[i].x + v[b].x) / 4, y: (v[a].y + 2 * v[i].y + v[b].y) / 4 }; });
  const O = soft(out), I = soft(inn); return { out: O, inn: I, len, end: med([N - 4, N - 3, N - 2].map((k) => Math.hypot(O[k].x - I[k].x, O[k].y - I[k].y))) };
}
const at = (l: [number, number], y: number) => l[0] * y + l[1];

/** A shirt, tee, hoodie or jacket, photographed from the front. Null when the outline does not read as one. */
export function readTop(p: Pixels): Top | null {
  const { w, h } = p, { m, size } = silhouette(p); let y0 = h, y1 = 0; for (let y = 0; y < h; y++) if (runs(m, w, y).length) { y0 = Math.min(y0, y); y1 = y; } const H = y1 - y0; if (H < 40 || size < w * h * 0.12 || size > w * h * 0.94) return null;
  const xs: number[] = []; for (let y = Math.round(y0 + H * 0.45); y < y0 + H * 0.9; y++) for (let x = 0; x < w; x += 2) if (m[y * w + x]) xs.push(x); const cx = med(xs);
  const row = (y: number) => { const r = runs(m, w, y); return r.find(([a, b]) => a <= cx && b >= cx) ?? null; };
  const mid: { y: number; a: number; b: number }[] = []; for (let y = Math.round(y0 + H * 0.36); y < y1 - H * 0.04; y++) { const r = row(y); if (r) mid.push({ y, a: r[0], b: r[1] }); } if (mid.length < H * 0.3) return null;
  const first = (x: number) => { x = Math.round(x); if (x < 0 || x >= w) return y1; for (let y = y0; y < y1; y++) if (m[y * w + x]) return y; return y1; };
  // each side of the body, from the rows where the sleeve is out of the way. A sleeve that hangs against the body the whole way down is cut off at the shoulder's corner instead
  const sides = ([-1, 1] as const).map((s) => {
    const d = mid.map((r) => [r.y, s < 0 ? cx - r.a : r.b - cx] as [number, number]), near = pct(d.map((q) => q[1]), 0.12), clear = d.filter((q) => q[1] < near * 1.1); let corner = near, steep = 0; const st = Math.max(2, Math.round(near * 0.05));
    for (let x = near * 0.62; x < near * 1.02; x++) { const a = first(cx + s * x), b = first(cx + s * (x + st)); steep = b - a > st * 1.25 ? steep + 1 : 0; if (steep > st) { corner = x - steep * 0.5; break; } }
    if (near > corner * 1.12) return [0, cx + s * corner * 0.97] as [number, number];
    const l = line(clear.map((q) => [q[0], cx + s * q[1]])), span = clear.length ? clear[clear.length - 1][0] - clear[0][0] : 0; return Math.abs(l[0]) > 0.14 || span < H * 0.14 ? ([0, cx + s * med(clear.map((q) => q[1]))] as [number, number]) : l;
  }), [L, R] = sides, w0 = at(R, y0 + H * 0.6) - at(L, y0 + H * 0.6); if (w0 < w * 0.16) return null;
  // the shoulder line on each side: outward from the neck, clear of a hood, a collar or a hanger, up to where the sleeve turns down
  const tip = ([-1, 1] as const).map((s) => {
    const c = (at(L, y0 + H * 0.35) + at(R, y0 + H * 0.35)) / 2, hw = s < 0 ? c - at(L, y0 + H * 0.35) : at(R, y0 + H * 0.35) - c, st = Math.max(2, Math.round(hw * 0.04)), pts: [number, number][] = [];
    for (const dir of [-1, 1]) for (let u = dir < 0 ? 0.72 : 0.72 + st / hw; u > 0.4 && u < 0.96; u += (dir * st) / hw) { const y = first(c + s * u * hw), p = pts.length ? (dir < 0 ? pts[pts.length - 1][1] : pts.find((q) => Math.abs(q[0] - (u - st / hw)) < 1e-6)?.[1] ?? pts[0][1]) : y; if (Math.abs(y - p) > st * 1.15) break; pts.push([u, y]); }
    const l = pts.length > 4 ? line(pts) : [w0 * 0.14, 0], k = clamp(l[0], w0 * 0.05, w0 * 0.24); return [k, med(pts.map((q) => q[1] - k * q[0]))] as [number, number];
  }) as Top['tip'];
  // the top of the sleeve, just outside the body, can't be far below the neck: that catches a hood or a wide collar taken for a shoulder
  for (const i of [0, 1]) { const c = (at(L, y0 + H * 0.35) + at(R, y0 + H * 0.35)) / 2, hw = (at(R, y0 + H * 0.35) - at(L, y0 + H * 0.35)) / 2, y = first(c + (i ? 1 : -1) * hw * 1.07); if (y < y0 + H * 0.5 && at(tip[i], 0.36) < y - w0 * 0.22) tip[i] = [w0 * 0.17, y - w0 * 0.17]; }
  const hps = (at(tip[0], 0.36) + at(tip[1], 0.36)) / 2; let hem = pct(Array.from({ length: 21 }, (_, i) => { const x = Math.round(lerp(at(L, y1 - H * 0.1), at(R, y1 - H * 0.1), 0.1 + i * 0.04)); for (let y = y1; y > y0; y--) if (m[y * w + clamp(x, 0, w - 1)]) return y; return y1; }), 0.8);
  // armpits: the highest row where the body still stands clear of the sleeve
  const pits = ([-1, 1] as const).map((s) => { let best = 0, run = 0; for (let y = hem - 2; y > hps + w0 * 0.24; y--) { const r = row(y); const ok = r && (s < 0 ? r[0] > at(L, y) - w0 * 0.055 : r[1] < at(R, y) + w0 * 0.055); run = ok ? run + 1 : 0; if (run >= Math.max(3, H * 0.02)) best = y; } return best || 0; }), good = pits.filter((y) => y > hps + w0 * 0.28 && y < hps + w0 * 0.68), pit = good.length ? Math.max(...good) : hps + w0 * 0.44;
  if (hem - pit < w0 * 0.25) return null; hem = Math.max(hem, pit + w0 * 0.3);
  const arms = ([-1, 1] as const).map((s) => { const a = new Uint8Array(w * h), seed: number[] = []; let n = 0; const edge = (y: number) => { const c = (at(L, y) + at(R, y)) / 2, e = s < 0 ? at(L, y) : at(R, y); return lerp(c, e, y < pit ? lerp(0.87, 1, clamp((y - hps) / (pit - hps))) : 1.01); };
    for (let y = Math.max(0, Math.round(hps)); y < h; y++) { const e = Math.round(edge(y)); for (let x = s < 0 ? 0 : e + 1; s < 0 ? x < e : x < w; x++) if (m[y * w + x]) { a[y * w + x] = 1; n++; } if (y <= pit) { const q = y * w + clamp(e + s, 0, w - 1); if (a[q]) seed.push(q); } } return n > w0 * w0 * 0.035 ? limb(a, w, h, seed, s, undefined, { max: w0 * 0.72, point: { x: lerp((at(L, pit) + at(R, pit)) / 2, s < 0 ? at(L, pit) : at(R, pit), 0.87), y: at(tip[s < 0 ? 0 : 1], 0.9) + 2 } }) : null; }) as Top['arms'];
  for (const i of [0, 1]) if (arms[i] && arms[i]!.len < w0 * 0.14) arms[i] = null; const l = arms.filter((a): a is Limb => !!a).map((a) => a.len / w0), length = (hem - hps) / w0; if (length < 0.55 || length > 3.2) return null;
  return { kind: 'top', w: w0, L, R, pit, hem, tip, arms, length, sleeve: l.length ? Math.max(...l) : 0 };
}
/** Trousers, jeans or shorts, from the front, laid out with both legs showing. */
export function readLegs(p: Pixels): Legs | null {
  const { w, h } = p, { m, size } = silhouette(p); let y0 = h, y1 = 0; for (let y = 0; y < h; y++) if (runs(m, w, y).length) { y0 = Math.min(y0, y); y1 = y; } const H = y1 - y0; if (H < 40 || size < w * h * 0.12 || size > w * h * 0.94) return null;
  const big = (y: number) => runs(m, w, y, Math.max(3, w * 0.07)), wide: number[] = []; for (let y = y0 + Math.round(H * 0.03); y < y0 + H * 0.16; y++) { const r = runs(m, w, y); if (r.length) wide.push(r[r.length - 1][1] - r[0][0]); } const w0 = med(wide); if (w0 < w * 0.14) return null;
  // the crotch: the highest row from which the legs stay apart
  let cr = -1, gap = 0, n = 0; for (let y = Math.round(y0 + H * 0.12); y < y1 - H * 0.04; y++) { const r = big(y); if (r.length === 2) { n++; if (cr < 0) { let k = 0; for (let j = 0; j < H * 0.05; j++) if (big(y + j).length === 2) k++; if (k > H * 0.04) { cr = y; gap = (r[0][1] + r[1][0]) / 2; } } } }
  if (cr < 0 || n < (y1 - cr) * 0.5) { // legs pressed together: split down the middle, as long as the outline is a plain upright one
    if (H / w0 < 1.15 || H / w0 > 3.6) return null; const foot = runs(m, w, Math.round(y1 - H * 0.05)); if (!foot.length || foot[foot.length - 1][1] - foot[0][0] < w0 * 0.45) return null; const c: number[] = []; for (let y = y0; y < y1; y += 3) { const r = runs(m, w, y); if (r.length && r[r.length - 1][1] - r[0][0] > w0 * 1.5) return null; } for (let y = y0; y < y1; y += 2) { const r = runs(m, w, y); if (r.length) c.push((r[0][0] + r[r.length - 1][1]) / 2); } if (pct(c, 0.95) - pct(c, 0.05) > w0 * 0.3) return null; cr = Math.round(y0 + Math.min(w0 * 0.68, H * 0.62)); gap = med(c); }
  if (cr - y0 < w0 * 0.3 || cr - y0 > w0 * 1.3) return null;
  const e: [Float32Array, Float32Array] = [new Float32Array(h), new Float32Array(h)]; for (let y = 0; y < h; y++) { const r = runs(m, w, y); e[0][y] = r.length ? r[0][0] : 0; e[1][y] = r.length ? r[r.length - 1][1] : 0; }
  const tops: number[] = []; for (let i = 0; i <= 20; i++) { const x = Math.round(lerp(e[0][y0 + Math.round(H * 0.05)], e[1][y0 + Math.round(H * 0.05)], 0.1 + i * 0.04)); for (let y = y0; y < y1; y++) if (m[y * w + x]) { tops.push(y); break; } } const top = pct(tops, 0.6), wm = (e[0][Math.round(top + H * 0.04)] + e[1][Math.round(top + H * 0.04)]) / 2;
  const mid: [number, number] = [(gap - wm) / (cr - top), 0]; mid[1] = gap - mid[0] * cr;
  const arms = ([-1, 1] as const).map((s) => { const a = new Uint8Array(w * h), seed: number[] = []; let c = gap; for (let y = cr; y < h; y++) { const r = big(y); if (r.length === 2) c += clamp((r[0][1] + r[1][0]) / 2 - c, -2, 2); const k = Math.round(c); for (let x = s < 0 ? 0 : k + 1; s < 0 ? x <= k : x < w; x++) if (m[y * w + x]) { a[y * w + x] = 1; if (y < cr + 2) seed.push(y * w + x); } } const c0 = Math.round(gap); return limb(a, w, h, seed, s, [{ x: e[s < 0 ? 0 : 1][cr], y: cr }, { x: c0, y: cr }]); });
  if (!arms[0] || !arms[1] || Math.min(arms[0].len, arms[1].len) < Math.max(arms[0].len, arms[1].len) * 0.6) return null;
  const len = Math.max(arms[0].len, arms[1].len); return { kind: 'legs', w: w0, top, crotch: cr, mid, edge: e, arms: arms as [Limb, Limb], length: len / w0, cuff: (arms[0].end + arms[1].end) / 2 / w0 };
}
const onLimb = (l: Limb, u: number, t: number): Pt => { const k = clamp(t) * N, i = Math.min(N - 1, k | 0), f = k - i, a = { x: lerp(l.out[i].x, l.out[i + 1].x, f), y: lerp(l.out[i].y, l.out[i + 1].y, f) }, b = { x: lerp(l.inn[i].x, l.inn[i + 1].x, f), y: lerp(l.inn[i].y, l.inn[i + 1].y, f) }; return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) }; };
/** Where a point of the front of the body is in the photo. u runs from -1 (left of the photo) to 1, v from 0 at the shoulder or waist to 1 at the hem. */
export function onBody(r: Top, u: number, v: number, drop = 0): Pt {
  let s = u < 0 ? 0 : 1, a = Math.abs(u), y = v > 0.4 ? lerp(r.pit, r.hem, (v - 0.4) / 0.6) : lerp(at(r.tip[s], Math.max(0.36, a)), r.pit, v / 0.4), k = v > 0.4 ? 1 : lerp(0.87, 1, v / 0.4), c = (at(r.L, y) + at(r.R, y)) / 2; if (drop && v < 0.4 && a < 0.42) { const q = clamp((0.42 - a) / 0.14); y += drop * r.w * (1 - v / 0.4) * q * q * (3 - 2 * q); } return { x: lerp(c, s ? at(r.R, y) : at(r.L, y), a * k * 0.985), y };
}
export function onLeg(r: Legs, side: 0 | 1, a: number, v: number): Pt { if (v > 0.3) return onLimb(r.arms[side], lerp(0.985, 0.015, a) , lerp(0.01, 0.985, (v - 0.3) / 0.7)); const y = lerp(r.top + 1, r.crotch, v / 0.3); return { x: lerp(at(r.mid, y), r.edge[side][Math.round(y)], a * 0.985), y }; }

/* ---- cloth sampled from the photo ---- */
export type Tile = { px: Uint8ClampedArray; w: number; h: number; /** size on the garment, as a share of the chest or waist width */ sw: number; sh: number };
const grab = (p: Pixels, x: number, y: number, o: number[]) => { const X = clamp(x, 0, p.w - 1.01), Y = clamp(y, 0, p.h - 1.01), i = X | 0, j = Y | 0, f = X - i, g = Y - j, k = (j * p.w + i) * 4, d = p.d; for (let c = 0; c < 4; c++) o[c] = (d[k + c] * (1 - f) + d[k + 4 + c] * f) * (1 - g) + (d[k + p.w * 4 + c] * (1 - f) + d[k + p.w * 4 + 4 + c] * f) * g; return o; };
/** The repeat of a stripe or check: the shift at which the cloth matches itself best, or 0. */
function repeat(l: Float32Array, n: number, k: number, along: boolean) { const at2 = (i: number, j: number) => (along ? l[j * n + i] : l[i * n + j]); let best = 0, top = 0.55; const line: number[] = []; for (let s = Math.round(n * 0.12); s <= n * 0.72; s++) { let a = 0, b = 0, c = 0, ma = 0, mb = 0, m = 0; for (let j = 0; j < k; j += 2) for (let i = 0; i + s < n; i += 2) { const p = at2(i, j), q = at2(i + s, j); ma += p; mb += q; m++; } ma /= m; mb /= m; for (let j = 0; j < k; j += 2) for (let i = 0; i + s < n; i += 2) { const p = at2(i, j) - ma, q = at2(i + s, j) - mb; a += p * q; b += p * p; c += q * q; } line.push(a / Math.sqrt(b * c || 1)); } for (let i = 1; i < line.length - 1; i++) if (line[i] > top + 0.04 && line[i] >= line[i - 1] && line[i] >= line[i + 1]) { top = line[i]; best = i + Math.round(n * 0.12); } return best; }
/** A repeating piece of this garment's own cloth, taken from a clear part of the body: clear of the front opening, the pocket and the edges. */
export function tileOf(p: Pixels, r: Read, patterned: boolean, k: number, main: [number, number, number]): Tile | null {
  const W = r.w * k, size = W * (r.kind === 'legs' ? 0.3 : patterned ? 0.4 : 0.17), n = Math.round(Math.min(size, 200)), o = [0, 0, 0, 0]; let best: Uint8ClampedArray | null = null, score = 1e9;
  const spots: Pt[] = r.kind === 'legs' ? [0, 1].flatMap((s) => [0.45, 0.55, 0.65].map((v) => onLeg(r, s as 0 | 1, 0.5, v))) : !patterned ? [0.35, 0.5, 0.65, 0.8, 0.9].flatMap((v) => [0.5, -0.5, 0.8, -0.8].map((u) => onBody(r, u, v))) : [0.5, 0.6, 0.7, 0.8, 0.42].flatMap((v) => [0.47, -0.47, 0.55, -0.55].map((u) => onBody(r, u, v)));
  spots.forEach((c, i) => { const q = new Uint8ClampedArray(n * n * 4); let solid = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { grab(p, c.x * k + (x / n - 0.5) * size, c.y * k + (y / n - 0.5) * size, o); q.set(o, (y * n + x) * 4); if (o[3] > 235) solid++; } if (solid < n * n * 0.985) return; let s = 0, m = 0; for (let j = 0; j < q.length; j += 16) { const l = q[j] + q[j + 1] + q[j + 2]; s += l * l; m += l; } const c2 = q.length / 16, sd = Math.sqrt(Math.max(0, s / c2 - (m / c2) ** 2)), z = patterned ? i : sd / 3 + Math.abs(m / c2 / 3 - (main[0] + main[1] + main[2]) / 3); if (z < score) { score = z; best = q; } });
  if (!best) return null; const b: Uint8ClampedArray = best;
  if (!patterned) { const G = 8, g = new Float32Array(G * G * 3), ct = new Float32Array(G * G); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const j = Math.floor((y / n) * G) * G + Math.floor((x / n) * G); ct[j]++; for (let c = 0; c < 3; c++) g[j * 3 + c] += b[(y * n + x) * 4 + c]; } for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = clamp((x / n) * G - 0.5, 0, G - 1.001), Y = clamp((y / n) * G - 0.5, 0, G - 1.001), i = X | 0, j = Y | 0, f = X - i, q = Y - j, e = (y * n + x) * 4, v = (I: number, J: number, c: number) => g[(J * G + I) * 3 + c] / ct[J * G + I]; for (let c = 0; c < 3; c++) b[e + c] = main[c] + clamp((b[e + c] - ((v(i, j, c) * (1 - f) + v(i + 1, j, c) * f) * (1 - q) + (v(i, j + 1, c) * (1 - f) + v(i + 1, j + 1, c) * f) * q)) * 0.7, -18, 18); } }
  const lum = new Float32Array(n * n); for (let i = 0; i < lum.length; i++) lum[i] = b[i * 4] * 0.3 + b[i * 4 + 1] * 0.59 + b[i * 4 + 2] * 0.11;
  const px = patterned ? repeat(lum, n, n, true) : 0, py = patterned ? repeat(lum, n, n, false) : 0, w = px || n * 2, h = py || n * 2, out = new Uint8ClampedArray(w * h * 4);
  // a clean repeat is used as it is, softened where it joins; anything else is mirrored so no edge shows
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = px ? x : x < n ? x : 2 * n - 1 - x, Y = py ? y : y < n ? y : 2 * n - 1 - y, i = (Y * n + X) * 4, j = (y * w + x) * 4, f = px ? Math.max(0, 1 - x / (px * 0.12)) : 0, g = py ? Math.max(0, 1 - y / (py * 0.12)) : 0, X2 = Math.min(n - 1, X + (px || 0)), Y2 = Math.min(n - 1, Y + (py || 0)); for (let c = 0; c < 3; c++) { const v = lerp(b[i + c], b[(Y * n + X2) * 4 + c], f * (px && X + px < n ? 1 : 0)), v2 = g && Y + py < n ? lerp(v, b[(Y2 * n + X) * 4 + c], g) : v; out[j + c] = v2; } out[j + 3] = 255; }
  return { px: out, w, h, sw: (w / n) * (size / W), sh: (h / n) * (size / W) };
}

/* ---- the painted panels ---- */
export type Panels = { px: Uint8ClampedArray; n: number; /** share of the front that the photo really covers */ cover: number };
/** One square picture: for tops the front and back of the body over the two sleeves, for trousers the two fronts and the two backs. Must match `panel()` in materials.ts. */
export function paint(p: Pixels, r: Read, o: { k: number; n?: number; tile: Tile | null; flat: number; /** how far below the shoulder the front neckline sits, over the chest width, beyond the model's own */ drop: number; patterned: boolean; /** a picture on the chest: the front keeps its own light and dark */ graphic?: boolean; main: [number, number, number] }): Panels {
  const n = o.n ?? 1024, px = new Uint8ClampedArray(n * n * 4), q = [0, 0, 0, 0], K = o.k; let seen = 0, all = 0;
  const region = (x0: number, y0: number, w: number, h: number, f: (u: number, v: number) => Pt, count: boolean) => {
    const E = Math.max(1, Math.round(K * 1.1)), solid = (x: number, y: number) => { const X = Math.round(x), Y = Math.round(y); return X >= 0 && Y >= 0 && X < p.w && Y < p.h && p.d[(Y * p.w + X) * 4 + 3] > 232; };
    // a point counts only if the cloth around it is solid too, so no rim of background is carried over
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f((x + 0.5) / w, (y + 0.5) / h), X = c.x * K, Y = c.y * K, i = ((y0 + y) * n + x0 + x) * 4; if (count) all++; if (solid(X, Y) && solid(X - E, Y) && solid(X + E, Y) && solid(X, Y - E) && solid(X, Y + E)) { grab(p, X, Y, q); px[i] = q[0]; px[i + 1] = q[1]; px[i + 2] = q[2]; px[i + 3] = 255; if (count) seen++; } }
    // gaps: below a curved hem or above a collar the cloth runs on along its length, anywhere else from the side
    const copy = (to: number, from: number) => { if (!px[to + 3] && px[from + 3]) { px.copyWithin(to, from, from + 3); px[to + 3] = 254; } }, I = (x: number, y: number) => ((y0 + y) * n + x0 + x) * 4;
    for (let x = 0; x < w; x++) for (const [from, to, step] of [[Math.round(h * 0.6), h, 1], [Math.round(h * 0.4), -1, -1]]) { let edge = -1; for (let y = from; y !== to; y += step) { if (px[I(x, y) + 3] === 255) edge = -1; else if (edge < 0) edge = y - step * 5; /* the cloth carries on past its edge as a mirror of itself, so a check or a print doesn't end in streaks */ if (edge >= 0 && !px[I(x, y) + 3]) { const m = 2 * edge - y; if (m >= 0 && m < h) copy(I(x, y), I(x, m)); } } }
    for (let y = 0; y < h; y++) { for (let x = 1; x < w; x++) copy(I(x, y), I(x - 1, y)); for (let x = w - 2; x >= 0; x--) copy(I(x, y), I(x + 1, y)); }
    for (let x = 0; x < w; x++) { for (let y = 1; y < h; y++) copy(I(x, y), I(x, y - 1)); for (let y = h - 2; y >= 0; y--) copy(I(x, y), I(x, y + 1)); } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[I(x, y) + 3] = 255;
  };
  const t = o.tile, cloth = (i: number, x: number, y: number, a = 1) => { const c = t ? (Math.floor((((y / t.sh) % 1) + 1) % 1 * t.h) * t.w + Math.floor((((x / t.sw) % 1) + 1) % 1 * t.w)) * 4 : 0; for (let j = 0; j < 3; j++) px[i + j] = lerp(px[i + j], t ? t.px[c + j] : o.main[j], a); px[i + 3] = 255; };
  const tall = r.length + (r.kind === 'legs' ? (r.crotch - r.top) / r.w : 0), half = n / 2, body = Math.round(n * 0.6);
  if (r.kind === 'top') {
    region(0, 0, half, body, (u, v) => onBody(r, (u * 2 - 1) * 0.955, v, o.drop), true); // the back of a patterned piece is the same cloth as its front, so it is carried round the side seam; the open neck is left out. A plain back is plain cloth
    const nk = Math.round(body * 0.4); for (let y = 0; y < body; y++) { const Y = y < nk ? 2 * nk - y : y; if (o.patterned) px.copyWithin((y * n + half) * 4, Y * n * 4, (Y * n + half) * 4); else for (let x = 0; x < half; x++) cloth((y * n + half + x) * 4, x / half, (y / body) * tall); }
    const [a, b] = r.arms; for (const s of [0, 1] as const) { const l = (s ? b : a) ?? (s ? a : b); if (l) region(s * half, body, half, n - body, (u, v) => onLimb(l, lerp(0.13, 0.93, u), lerp(0.02, 0.96, v)), false); else for (let y = body; y < n; y++) for (let x = 0; x < half; x++) cloth((y * n + s * half + x) * 4, (x / half) * 0.45, ((y - body) / (n - body)) * Math.max(0.35, r.sleeve)); }
  } else {
    const c = n / 4; for (const s of [0, 1] as const) region(s * c, 0, c, n, (u, v) => onLeg(r, s, s ? u : 1 - u, v), true);
    // the back of a leg is cloth like its front; the seat has no photo, so it gets plain cloth
    for (let y = 0; y < n; y++) { const v = y / n, seat = clamp((0.36 - v) / 0.1); for (let x = 0; x < half; x++) { const i = (y * n + x) * 4, j = i + half * 4; px.copyWithin(j, i, i + 4); if (seat) cloth(j, (x % c) / c * 0.5, v * tall, seat); } }
  }
  if (o.flat > 0 || (o.graphic && r.kind === 'top')) even(px, n, r.kind === 'top' ? [...(o.graphic ? [] : [[0, 0, half, body]]), [half, 0, half, body], [0, body, half, n - body], [half, body, half, n - body]] : [[0, 0, n / 4, n], [n / 4, 0, n / 4, n], [half, 0, n / 4, n], [half + n / 4, 0, n / 4, n]], o.graphic ? 0.72 : o.flat, o.main);
  return { px, n, cover: all ? seen / all : 0 };
}
/** Takes most of the light and shade of the room out of the photo, panel by panel, so the folds of the model are lit by the studio and not twice. */
function even(px: Uint8ClampedArray, n: number, boxes: number[][], k: number, main: number[]) {
  const M = Math.max(12, main[0] * 0.3 + main[1] * 0.59 + main[2] * 0.11), G = 24;
  for (const [x0, y0, w, h] of boxes) { const g = new Float32Array(G * G), c = new Float32Array(G * G); for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const i = ((y0 + y) * n + x0 + x) * 4, j = Math.floor((y / h) * G) * G + Math.floor((x / w) * G); g[j] += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; c[j]++; } for (let i = 0; i < g.length; i++) g[i] /= c[i] || 1;
    for (let pass = 0; pass < 2; pass++) { const s = g.slice(); for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let a = 0, b = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < G && Y < G) { a += s[Y * G + X]; b++; } } g[y * G + x] = a / b; } }
    for (let y = 0; y < h; y++) { const fy = clamp((y / h) * G - 0.5, 0, G - 1.001), j = fy | 0, b = fy - j; for (let x = 0; x < w; x++) { const fx = clamp((x / w) * G - 0.5, 0, G - 1.001), i = fx | 0, a = fx - i, l = (g[j * G + i] * (1 - a) + g[j * G + i + 1] * a) * (1 - b) + (g[j * G + G + i] * (1 - a) + g[j * G + G + i + 1] * a) * b, q = ((y0 + y) * n + x0 + x) * 4, f = clamp((M / Math.max(10, l)) ** k, 0.74, y0 ? 2.4 : 1.4); px[q] *= f; px[q + 1] *= f; px[q + 2] *= f; } } }
}
