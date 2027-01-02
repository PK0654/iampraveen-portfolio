import { useEffect, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useStore, type Item, type State } from '../lib/store';
import { Flat } from '../ui/kit';
import type { Look, Stage } from './engine';
import { TwinNote, TwinPhotos } from './TwinNote';

type Who = Pick<State, 'profile' | 'dna'>;
/** Styles an older save may hold that this body does not have. */
const hairFor = (body: Look['sex'], h: string) => (body === 'male' ? (h === 'bob' ? 'long' : h) : h === 'crop' || h === 'quiff' ? 'short' : h);
export const lookOf = (s: Who, items: Item[] = []): Look => ({ sex: s.profile.body, build: s.profile.build, skin: s.profile.tone?.skin ?? s.dna?.skin ?? '#b57b4f', hair: s.profile.tone?.hair ?? s.dna?.hair ?? '#17120f', eyes: s.profile.tone?.eyes ?? s.dna?.eyes ?? '#3b2417', hairStyle: hairFor(s.profile.body, s.profile.hairStyle), beard: s.profile.facial, face: s.profile.face, shape: s.profile.shape, items });
const engine = () => import('./engine');
let ok: boolean | null = null; const gl = () => (ok ??= (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })());

/** The live 3D Twin. Drag to turn, pinch or use the buttons to zoom, tap Front/Side/Back. */
export default function Twin3D({ items = [], who, controls = true, className = '', yaw = 0, focus, note = true }: { note?: boolean; items?: Item[]; who?: Who; controls?: boolean; className?: string; yaw?: number; focus?: 'face' }) {
  const s = useStore(), w = who ?? s, cv = useRef<HTMLCanvasElement>(null), st = useRef<Stage | null>(null), [busy, setBusy] = useState(true), [err, setErr] = useState(gl() ? '' : 'This browser can’t show 3D graphics (WebGL is off).'), [side, setSide] = useState(0), [try_, setTry] = useState(0), [ready, setReady] = useState(false), first = useRef(true), [shown, setShown] = useState(false), [lost, setLost] = useState<string[]>([]);
  const look = lookOf(w, items), key = JSON.stringify([look.sex, look.build, look.skin, look.hair, look.eyes, look.hairStyle, look.beard, look.face, look.shape, items.map((i) => [i.id, i.kind, i.color, i.color2, i.pattern, i.material, i.img, i.model, i.print])]);
  useEffect(() => {
    if (!gl()) return; let dead = false, ro: ResizeObserver | undefined;
    engine().then(({ Stage }) => { if (dead || !cv.current) return; const x = (st.current = new Stage(cv.current, { onBusy: setBusy, onError: setErr, onMissing: setLost, onYaw: (y) => setSide(((Math.round(y / (Math.PI / 2)) % 4) + 4) % 4) })); x.yaw = yaw; ro = new ResizeObserver(() => { x.dirty = true; x.tick(); }); ro.observe(cv.current); setReady(true); }).catch(() => setErr('The 3D engine could not load. Check your connection.'));
    return () => { dead = true; ro?.disconnect(); st.current?.dispose(); st.current = null; };
  }, [try_]);
  useEffect(() => { const x = st.current; if (!ready || !x) return; setErr(''); x.show(look, !first.current).then(() => { first.current = false; setShown(true); if (focus === 'face') x.zoomTo(3.6); }); }, [ready, key, try_]);
  useEffect(() => { if (ready) st.current?.zoomTo(focus === 'face' ? 3.6 : 1, 0); }, [focus, ready]);
  // gestures: horizontal drags turn, vertical drags scroll the page unless zoomed in
  const pts = useRef(new Map<number, { x: number; y: number }>()), v = useRef({ t: 0, d: 0 });
  const down = (e: React.PointerEvent) => { const x = st.current; if (!x || !controls) return; pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); (e.target as Element).setPointerCapture(e.pointerId); x.vy = 0; v.current = { t: performance.now(), d: 0 }; };
  const move = (e: React.PointerEvent) => {
    const x = st.current, p = pts.current.get(e.pointerId); if (!x || !p) return; const all = [...pts.current.values()];
    if (all.length === 2) { const o = all.find((q) => q !== p)!, a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); x.zoomTo(x.tz * (b / Math.max(20, a))); }
    else { const dx = e.clientX - p.x, dy = e.clientY - p.y, now = performance.now(); x.drag(dx); if (x.tz > 1.05) x.zoomTo(x.tz, x.tp + dy * 0.0035 / x.tz); const dt = Math.max(8, now - v.current.t); x.vy = 0.6 * x.vy + 0.4 * ((dx * 0.0095 * 1000) / dt); v.current.t = now; }
    p.x = e.clientX; p.y = e.clientY;
  };
  const up = (e: React.PointerEvent) => { const x = st.current; pts.current.delete(e.pointerId); if (x) { if (performance.now() - v.current.t > 90) x.vy = 0; x.vy = Math.max(-7, Math.min(7, x.vy)); x.tick(); } };
  const worn = items.length ? 'Your Twin wearing ' + items.map((i) => i.name).join(', ') : 'Your Twin';
  return <div className={'t3d ' + (shown ? 'seen ' : '') + className} data-ready={ready && !busy && !err ? '1' : undefined}>
    <canvas ref={cv} role="img" aria-label={worn + '. Turn with the arrow keys.'} tabIndex={controls ? 0 : -1} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: controls ? 'pan-y' : 'auto', pointerEvents: controls ? 'auto' : 'none' }}
      onDoubleClick={() => { const x = st.current; if (x) x.zoomTo(x.tz > 1.1 ? 1 : 2.4); }} onKeyDown={(e) => { const x = st.current; if (!x) return; const d = { ArrowLeft: -0.4, ArrowRight: 0.4 }[e.key]; if (d) { e.preventDefault(); x.face(x.yaw + d); } if (e.key === '+' || e.key === '=') x.zoomTo(x.tz * 1.3); if (e.key === '-') x.zoomTo(x.tz / 1.3); }} />
    {busy && !err && <div className="t3d-load" role="status"><span className="tapeload" /><span>Fitting…</span></div>}
    {err && <div className={'t3d-err' + (items.length ? ' has' : '')} role="alert">{items.length > 0 && <div className="t3d-flat"><Flat items={items} /></div>}<p>{err}{items.length > 0 && ' Here are your clothes instead.'}</p>{gl() && <button className="btn soft sm" onClick={() => { setErr(''); setReady(false); first.current = true; setTry((n) => n + 1); }}>Try again</button>}</div>}
    {!err && lost.length > 0 && <p className="t3d-lost" role="status">No 3D for {lost.join(', ')} right now. The rest of the outfit is on.</p>}
    {controls && note && !err && <TwinPhotos items={items} />}
    {controls && note && !err && items.length > 0 && <TwinNote items={items} />}
    {controls && !err && <div className="t3d-ctl"><div className="seg sm" role="group" aria-label="Turn the Twin">{(['Front', 'Side', 'Back'] as const).map((l, i) => <button key={l} aria-pressed={side === [0, 1, 2][i] || (i === 1 && side === 3)} className={side === i || (i === 1 && side === 3) ? 'on' : ''} onClick={() => st.current?.face([0, Math.PI / 2, Math.PI][i])}>{l}</button>)}</div>
      <button className="ib" aria-label="Zoom out" onClick={() => { const x = st.current; if (x) x.zoomTo(x.tz / 1.6); }}><ZoomOut /></button><button className="ib" aria-label="Zoom in" onClick={() => { const x = st.current; if (x) x.zoomTo(x.tz * 1.6); }}><ZoomIn /></button><button className="ib" aria-label="Reset the view" onClick={() => { const x = st.current; if (x) { x.zoomTo(1, 0); x.face(0); } }}><RotateCcw /></button></div>}
  </div>;
}
/** A still rendered from the same 3D scene, for small places. */
export function TwinShot({ items = [], who, w, h, zoom, yaw, className, alt }: { items?: Item[]; who?: Who; w: number; h: number; zoom?: number; yaw?: number; className?: string; alt?: string }) {
  const s = useStore(), p = who ?? s, [src, set] = useState(''), key = JSON.stringify([lookOf(p, items), w, h, zoom, yaw]);
  useEffect(() => { let on = true; if (!gl()) return; const k = Math.min(2, devicePixelRatio || 1); engine().then((e) => e.snapshot(lookOf(p, items), Math.round(w * k), Math.round(h * k), { zoom, yaw })).then((u) => on && set(u)).catch(() => 0); return () => { on = false; }; }, [key]);
  return src ? <img src={src} alt={alt ?? 'Your Twin'} className={'tshot ' + (className ?? '')} draggable={false} /> : <span className={'tshot wait ' + (className ?? '')} role="img" aria-label="Loading your Twin" />;
}
