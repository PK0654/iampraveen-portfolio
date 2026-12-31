import { Camera, ImagePlus, SwitchCamera, Timer, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { tap } from '../lib/feel';
import { toCanvas } from '../lib/images';
import { toast } from '../lib/store';

/** Opens the photo library. Works everywhere, including where the camera is blocked. */
export function PickPhotos({ onPick, multiple, className, children, label }: { onPick: (f: File[]) => void; multiple?: boolean; className?: string; children: ReactNode; label?: string }) {
  const r = useRef<HTMLInputElement>(null);
  return <><button type="button" className={className} aria-label={label} onClick={() => { tap(); r.current!.click(); }}>{children}</button><input ref={r} type="file" accept="image/*" multiple={multiple} hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onPick(f); }} /></>;
}
/** In-app camera. `rapid` keeps it open so pieces can be shot one after another. */
export function CameraView({ face, rapid, onShot, onClose, tray }: { face?: boolean; rapid?: boolean; onShot: (c: HTMLCanvasElement) => void; onClose: () => void; tray?: ReactNode }) {
  const v = useRef<HTMLVideoElement>(null), [front, setFront] = useState(!!face), [err, setErr] = useState(''), [wait, setWait] = useState(0), [count, setCount] = useState(0), [flash, setFlash] = useState(0), box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => {
    let st: MediaStream | undefined, on = true; setErr('');
    (async () => { try { if (!navigator.mediaDevices?.getUserMedia) throw 0; st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? 'user' : 'environment', width: { ideal: 1600 } } }); if (!on) return st.getTracks().forEach((t) => t.stop()); v.current!.srcObject = st; await v.current!.play(); } catch { on && setErr('DRIPFIT can’t reach your camera here. Allow it in your browser settings, or choose a photo instead.'); } })();
    return () => { on = false; st?.getTracks().forEach((t) => t.stop()); };
  }, [front]);
  const snap = () => { const el = v.current!; if (!el.videoWidth) return; tap('good'); setFlash((f) => f + 1); /* everything on screen is kept: the frame is a guide, not a crop */ const c = document.createElement('canvas'), view = el.getBoundingClientRect(), k = Math.max(view.width / el.videoWidth, view.height / el.videoHeight), side = face ? Math.min(view.width, view.height) / k : 0, w = face ? side : view.width / k, h = face ? side : view.height / k; c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; if (front) { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(el, (el.videoWidth - w) / 2, (el.videoHeight - h) / 2, w, h, 0, 0, w, h); onShot(c); };
  const fire = () => { if (!wait) return snap(); setCount(wait); let n = wait; const t = setInterval(() => { n--; setCount(n); if (n <= 0) { clearInterval(t); snap(); } }, 1000); };
  return createPortal(<div className="cam" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={face ? 'Take a selfie' : 'Drip Cam'} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
    <div className="row between"><button className="round" onClick={onClose} aria-label="Close camera"><X /></button><b>{rapid ? 'Drip Cam' : face ? 'Selfie' : 'Photo'}</b><button className="round" onClick={() => setFront(!front)} aria-label="Switch camera" disabled={!!err}><SwitchCamera /></button></div>
    <div className="view">{err ? <div className="empty" style={{ color: '#fff', position: 'relative' }}><Camera /><p>{err}</p><PickPhotos className="btn lime" multiple={rapid} onPick={async (fs) => { for (const f of fs) try { onShot(await toCanvas(f, 1100)); } catch (e) { toast((e as Error).message); } }}><ImagePlus />Choose {rapid ? 'photos' : 'a photo'}</PickPhotos></div> : <><video ref={v} playsInline muted style={front ? { transform: 'scaleX(-1)' } : undefined} />{face ? <i className="oval" /> : <i className="frame" />}{count > 0 && <b style={{ position: 'relative', fontSize: 110, fontFamily: 'var(--pop)' }}>{count}</b>}{!!flash && <i className="flash" key={flash} />}</>}</div>
    {tray}
    <div className="foot"><button className="btn sm" style={{ justifySelf: 'start', background: '#ffffff1f' }} onClick={() => { tap(); setWait(wait === 0 ? 3 : wait === 3 ? 10 : 0); }}><Timer />{wait ? wait + ' s' : 'Off'}</button><button className="shut" onClick={fire} disabled={!!err || count > 0} aria-label={rapid ? 'Shoot into wardrobe' : 'Take photo'} /><span style={{ justifySelf: 'end' }}>{rapid ? <button className="btn lime sm" onClick={onClose}>Done</button> : <PickPhotos className="round" label="Choose from library" onPick={async ([f]) => { try { onShot(await toCanvas(f, 1100)); } catch (e) { toast((e as Error).message); } }}><ImagePlus /></PickPhotos>}</span></div>
  </div>, document.body);
}
/** Line your face up with the oval: DNA zones are measured relative to it. */
export function Cropper({ src, onChange }: { src: HTMLCanvasElement; onChange: (c: HTMLCanvasElement) => void }) {
  const [url] = useState(() => src.toDataURL('image/jpeg', 0.9)), [z, setZ] = useState(1), [p, setP] = useState({ x: 0.5, y: 0.5 }), ref = useRef<HTMLDivElement>(null), d = useRef<{ x: number; y: number; p: typeof p } | null>(null);
  const min = Math.min(src.width, src.height), side = min / z, clamp = (q: typeof p, s = side) => ({ x: Math.max(s / 2 / src.width, Math.min(1 - s / 2 / src.width, q.x)), y: Math.max(s / 2 / src.height, Math.min(1 - s / 2 / src.height, q.y)) }), q = clamp(p);
  useEffect(() => { const c = document.createElement('canvas'); c.width = c.height = 480; c.getContext('2d', { willReadFrequently: true })!.drawImage(src, q.x * src.width - side / 2, q.y * src.height - side / 2, side, side, 0, 0, 480, 480); onChange(c); /* eslint-disable-next-line */ }, [z, p]);
  const pc = (n: number) => n * 100 + '%';
  return <><div className="cropper" ref={ref} onPointerDown={(e) => { ref.current!.setPointerCapture(e.pointerId); d.current = { x: e.clientX, y: e.clientY, p: q }; }} onPointerMove={(e) => { if (!d.current) return; const w = ref.current!.clientWidth; setP(clamp({ x: d.current.p.x - ((e.clientX - d.current.x) / w) * (side / src.width), y: d.current.p.y - ((e.clientY - d.current.y) / w) * (side / src.height) })); }} onPointerUp={() => (d.current = null)}><img src={url} alt="Your photo" style={{ width: pc(src.width / side), left: pc(-(q.x * src.width - side / 2) / side), top: pc(-(q.y * src.height - side / 2) / side) }} /><i className="oval" /></div><label className="small mut center" style={{ display: 'block' }}>Drag to line your face up with the oval, then zoom<input type="range" min="1" max="4" step="0.02" value={z} onChange={(e) => setZ(+e.target.value)} aria-label="Zoom" /></label></>;
}
