import { Brush, Check, Crop, Eraser, Pointer, RotateCw, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { crop } from '../lib/images';
import { maskAt } from '../lib/reader';
import { apply, type Box, type Cut } from '../lib/vision';
import { toast } from '../lib/store';
import { tap } from '../lib/feel';

export type Edited = { canvas: HTMLCanvasElement; cut: Cut | null; src: HTMLCanvasElement };
type Mode = 'pick' | 'crop' | 'add' | 'erase';
const FULL: Box = { x: 0, y: 0, w: 1, h: 1 };
/** Fix a cut-out by hand: tap the piece, pull the frame, or paint cloth back in and background out. The original photo is never changed. */
export default function CutEditor({ src: first, cut, onDone, onClose }: { src: HTMLCanvasElement; cut: Cut | null; onDone: (e: Edited) => void; onClose: () => void }) {
  const [src, setSrc] = useState(first), [mode, setMode] = useState<Mode>(cut ? 'crop' : 'pick'), [box, setBox] = useState<Box>(() => (cut ? grow(cut.box) : FULL)), [size, setSize] = useState(26), [busy, setBusy] = useState(false), [rev, setRev] = useState(0), [undo, setUndo] = useState(0), [bare, setBare] = useState(!!cut);
  const mask = useRef<Float32Array>(cut ? scale(cut, first) : new Float32Array(first.width * first.height).fill(1)), past = useRef<{ m: Float32Array; box: Box; bare: boolean }[]>([]), cv = useRef<HTMLCanvasElement>(null), wrap = useRef<HTMLDivElement>(null), stroke = useRef<{ x: number; y: number } | null>(null), grab = useRef<{ k: string; x: number; y: number; b: Box } | null>(null), root = useRef<HTMLDivElement>(null);
  useEffect(() => { const last = document.activeElement as HTMLElement | null; root.current?.focus(); return () => last?.focus?.(); }, []);
  const save = () => { past.current = [...past.current.slice(-7), { m: mask.current.slice(), box, bare }]; setUndo(past.current.length); };
  // the photo, with everything that will be removed dimmed
  useEffect(() => {
    const c = cv.current!, W = src.width, H = src.height; c.width = W; c.height = H; const g = c.getContext('2d')!; g.drawImage(src, 0, 0); const im = g.getImageData(0, 0, W, H), d = im.data, m = mask.current;
    for (let i = 0; i < m.length; i++) if (m[i] < 1) { const k = 0.2 + 0.8 * m[i], q = (((i % W) >> 3) + ((i / W) >> 3)) & 1 ? 236 : 220; d[i * 4] = d[i * 4] * k + q * (1 - k); d[i * 4 + 1] = d[i * 4 + 1] * k + q * (1 - k); d[i * 4 + 2] = d[i * 4 + 2] * k + (q + 3) * (1 - k); } g.putImageData(im, 0, 0);
  }, [src, rev]);
  const pos = (e: { clientX: number; clientY: number }) => { const b = cv.current!.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }; };
  const paint = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const W = src.width, H = src.height, r = (size / cv.current!.getBoundingClientRect().width) * W * 0.5, n = Math.max(1, Math.ceil(Math.hypot((b.x - a.x) * W, (b.y - a.y) * H) / (r * 0.4))), m = mask.current, on = mode === 'add';
    for (let s = 0; s <= n; s++) { const cx = (a.x + ((b.x - a.x) * s) / n) * W, cy = (a.y + ((b.y - a.y) * s) / n) * H; for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, cx + r); x++) { const v = Math.max(0, Math.min(1, (r - Math.hypot(x - cx, y - cy)) / Math.max(1.5, r * 0.18))), i = y * W + x; m[i] = on ? Math.max(m[i], v) : Math.min(m[i], 1 - v); } }
    if (on) setBox((q) => { const rx = r / W, ry = r / H, x0 = Math.max(0, Math.min(q.x, b.x - rx)), y0 = Math.max(0, Math.min(q.y, b.y - ry)), x1 = Math.min(1, Math.max(q.x + q.w, b.x + rx)), y1 = Math.min(1, Math.max(q.y + q.h, b.y + ry)); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; });
    setRev((v) => v + 1);
  };
  const pick = async (p: { x: number; y: number }) => { if (busy) return; setBusy(true); try { const m = await maskAt(src, p), c = m && apply(src, m); if (c) { save(); mask.current = c.mask.a.slice(); setBox(grow(c.box)); setBare(true); setRev((v) => v + 1); tap('good'); } else toast('I couldn’t find an outline there. Try the middle of the piece, or paint it in.'); } catch { toast('The cut-out tool could not load. You can still crop and paint.'); } setBusy(false); };
  const down = (e: React.PointerEvent) => {
    const k = (e.target as HTMLElement).dataset.h, p = pos(e); if (mode === 'crop') { if (k) { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); save(); grab.current = { k, ...p, b: box }; } return; }
    if (mode === 'pick') { if (p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) void pick(p); return; } (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); save(); setBare(true); stroke.current = p; paint(p, p);
  };
  const move = (e: React.PointerEvent) => {
    const p = pos(e); if (stroke.current) { paint(stroke.current, p); stroke.current = p; return; } const g = grab.current; if (!g) return; const dx = p.x - g.x, dy = p.y - g.y, b = g.b, min = 0.06; let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
    if (g.k === 'm') { x0 = Math.max(0, Math.min(1 - b.w, b.x + dx)); y0 = Math.max(0, Math.min(1 - b.h, b.y + dy)); x1 = x0 + b.w; y1 = y0 + b.h; } else { if (g.k.includes('w')) x0 = Math.max(0, Math.min(x1 - min, x0 + dx)); if (g.k.includes('e')) x1 = Math.min(1, Math.max(x0 + min, x1 + dx)); if (g.k.includes('n')) y0 = Math.max(0, Math.min(y1 - min, y0 + dy)); if (g.k.includes('s')) y1 = Math.min(1, Math.max(y0 + min, y1 + dy)); }
    setBox({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  };
  const up = () => { stroke.current = null; grab.current = null; };
  const back = () => { const p = past.current.pop(); if (!p) return; if (p.m.length === mask.current.length) mask.current = p.m; setBox(p.box); setBare(p.bare); setUndo(past.current.length); setRev((v) => v + 1); };
  const turn = () => { const W = src.width, H = src.height, c = document.createElement('canvas'); c.width = H; c.height = W; const g = c.getContext('2d', { willReadFrequently: true })!; g.translate(H, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0); const o = new Float32Array(W * H), m = mask.current; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[x * H + (H - 1 - y)] = m[y * W + x]; mask.current = o; past.current = []; setUndo(0); setBox({ x: 1 - box.y - box.h, y: box.x, w: box.h, h: box.w }); setSrc(c); setRev((v) => v + 1); };
  const keep = () => { save(); mask.current.fill(1); setBare(false); setBox(FULL); setMode('crop'); setRev((v) => v + 1); };
  const done = () => { const W = src.width, H = src.height; if (!bare) return onDone({ canvas: crop(src, box.x * W, box.y * H, box.w * W, box.h * H), cut: null, src }); const c = apply(src, { w: W, h: H, a: mask.current }, box, false); if (!c) return toast('Nothing is left inside the frame. Tap the piece or paint it back in.'); onDone({ canvas: c.canvas, cut: c, src }); };
  const pc = (n: number) => n * 100 + '%', tools: [Mode, string, React.ReactNode][] = [['pick', 'Tap piece', <Pointer />], ['crop', 'Frame', <Crop />], ['add', 'Restore', <Brush />], ['erase', 'Erase', <Eraser />]];
  const hint = { pick: 'Tap the piece and I’ll trace its outline.', crop: 'Pull the edges. Nothing is stretched or squared off.', add: 'Paint over any part I missed, like a sleeve or hem.', erase: 'Paint away anything that isn’t the piece.' }[mode];
  return createPortal(<div className="cutter" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Adjust the cut-out" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
    <header><button className="round" aria-label="Cancel" onClick={onClose}><X /></button><b>Adjust</b><button className="btn pri sm" onClick={done} disabled={busy}><Check />Use this</button></header>
    <div className="cutter-stage" ref={wrap} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-mode={mode}><div className="cutter-fit" style={{ aspectRatio: `${src.width} / ${src.height}`, width: `min(100%, calc((100dvh - 258px) * ${src.width / src.height}))` }}><canvas ref={cv} aria-label="Your photo, with removed areas dimmed" role="img" />
      <div className={'cropbox ' + (mode === 'crop' ? 'on' : '')} style={{ left: pc(box.x), top: pc(box.y), width: pc(box.w), height: pc(box.h) }} data-h={mode === 'crop' ? 'm' : undefined}>{mode === 'crop' && ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => <i key={h} data-h={h} className={'h ' + h} />)}</div>{busy && <div className="t3d-load" role="status"><span className="tapeload" /><span>Tracing…</span></div>}</div></div>
    <p className="cutter-hint">{hint}</p>
    <label className="cutter-size" style={{ visibility: mode === 'add' || mode === 'erase' ? 'visible' : 'hidden' }}>Brush<input type="range" min="8" max="90" value={size} onChange={(e) => setSize(+e.target.value)} aria-label="Brush size" /></label>
    <div className="cutter-tools" role="toolbar" aria-label="Cut-out tools">{tools.map(([k, l, i]) => <button key={k} className={mode === k ? 'on' : ''} aria-pressed={mode === k} onClick={() => { tap(); setMode(k); }}>{i}{l}</button>)}<span className="sep" /><button onClick={turn}><RotateCw />Turn</button><button onClick={back} disabled={!undo}><Undo2 />Undo</button></div>
    <button className="link" onClick={keep}>Keep the whole photo instead</button>
  </div>, document.body);
}
const grow = (b: Box): Box => { const p = 0.015, x = Math.max(0, b.x - p), y = Math.max(0, b.y - p); return { x, y, w: Math.min(1, b.x + b.w + p) - x, h: Math.min(1, b.y + b.h + p) - y }; };
const scale = (c: Cut, s: HTMLCanvasElement) => (c.mask.w === s.width && c.mask.h === s.height ? c.mask.a.slice() : new Float32Array(s.width * s.height).fill(1));
