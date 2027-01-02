import { Camera, CameraOff, ImagePlus, RefreshCw, SwitchCamera, Timer, X } from 'lucide-react';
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
/** Opens the phone's own camera app. It needs no camera permission for DRIPFIT, so it works where the in-app camera is blocked. */
export function SnapPhoto({ face, onPick, className, children }: { face?: boolean; onPick: (f: File[]) => void; className?: string; children: ReactNode }) {
  const r = useRef<HTMLInputElement>(null);
  return <><button type="button" className={className} onClick={() => { tap(); r.current!.click(); }}>{children}</button><input ref={r} type="file" accept="image/*" capture={face ? 'user' : 'environment'} hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onPick(f); }} /></>;
}
export type CamBlock = 'insecure' | 'embedded' | 'unsupported' | 'denied' | 'none' | 'busy' | 'silent' | 'failed';
type Env = { secure: boolean; framed: boolean; api: boolean; policy: boolean };
const env = (): Env => { const d = document as unknown as { permissionsPolicy?: { allowsFeature(f: string): boolean }; featurePolicy?: { allowsFeature(f: string): boolean } }, p = d.permissionsPolicy ?? d.featurePolicy; let framed = true; try { framed = self.self !== self.top; } catch { /* another site's frame */ } return { secure: isSecureContext, framed, api: !!navigator.mediaDevices?.getUserMedia, policy: p ? p.allowsFeature('camera') : true }; };
/** Reasons the camera can't even be asked for. Checked before any prompt. */
export const preflight = (e: Env): CamBlock | null => (!e.secure ? 'insecure' : !e.policy ? (e.framed ? 'embedded' : 'denied') : !e.api ? (e.framed ? 'embedded' : 'unsupported') : null);
/** What a refused request means. Inside someone else's page a refusal comes from that page, not from the person. */
export const readError = (name: string, framed: boolean): CamBlock => (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(name) ? (framed ? 'embedded' : 'denied') : ['NotFoundError', 'DevicesNotFoundError', 'OverconstrainedError'].includes(name) ? 'none' : ['NotReadableError', 'TrackStartError', 'AbortError'].includes(name) ? 'busy' : 'failed');
const ios = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const SAY: Record<CamBlock, [string, () => ReactNode]> = {
  insecure: ['The camera needs a secure address', () => <>Browsers only allow the camera on pages that start with https. Open DRIPFIT on its https address and it will work.</>],
  embedded: ['This window can’t use the camera', () => <>DRIPFIT is open inside another app or page, and that app decides about the camera. Open DRIPFIT in Safari or Chrome to use it here.</>],
  unsupported: ['This browser has no camera access', () => <>Open DRIPFIT in Safari or Chrome. A browser inside another app often leaves the camera out.</>],
  denied: ['The camera is switched off for DRIPFIT', () => ios() ? <>In Safari, tap the page menu in the address bar, then Website Settings, then Camera, and choose Allow. If it still says no, check Settings, Apps, Safari, Camera. Then tap Retry camera.</> : <>Tap the icon at the left of the address bar, open the site’s permissions and allow the camera. Then tap Retry camera.</>],
  none: ['I can’t find a camera', () => <>Nothing on this device answered. Connect a camera and retry, or use a photo.</>],
  busy: ['Another app is using the camera', () => <>Close the app or call that has it, then retry.</>],
  silent: ['The camera opened but sent no picture', () => <>This can happen after switching apps. Retrying usually fixes it.</>],
  failed: ['The camera didn’t start', () => <>Retry, or use a photo instead.</>],
};
type Phase = 'checking' | 'ask' | 'starting' | 'live' | CamBlock;
const LIVE: Phase[] = ['checking', 'ask', 'starting', 'live'];
/** In-app camera. It explains before it asks, and every way it can fail ends on a screen with a reason and something to tap. `rapid` keeps it open so pieces can be shot one after another. */
export function CameraView({ face, rapid, onShot, onFiles, onClose, tray }: { face?: boolean; rapid?: boolean; /** takes photos picked from the library together, instead of one by one through onShot */ onFiles?: (f: File[]) => void; onShot: (c: HTMLCanvasElement) => void; onClose: () => void; tray?: ReactNode }) {
  const v = useRef<HTMLVideoElement>(null), [front, setFront] = useState(!!face), [phase, setPhase] = useState<Phase>('checking'), [wait, setWait] = useState(0), [count, setCount] = useState(0), [flash, setFlash] = useState(0), box = useRef<HTMLDivElement>(null), stream = useRef<MediaStream | null>(null), run = useRef(0), clock = useRef(0);
  const stop = () => { stream.current?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); stream.current = null; if (v.current) v.current.srcObject = null; };
  const start = async (user: boolean) => {
    const me = ++run.current, here = () => me === run.current; stop(); const no = preflight(env()); if (no) return setPhase(no); setPhase('starting');
    try {
      const want = (video: MediaTrackConstraints | boolean) => navigator.mediaDevices.getUserMedia({ video, audio: false }); let st: MediaStream;
      try { st = await want({ facingMode: { ideal: user ? 'user' : 'environment' }, width: { ideal: 1600 } }); } catch (e) { if ((e as Error).name !== 'OverconstrainedError') throw e; st = await want(true); }
      if (!here()) return st.getTracks().forEach((t) => t.stop()); stream.current = st; const el = v.current!, track = st.getVideoTracks()[0]; const side = track.getSettings?.().facingMode; if (side) setFront(side === 'user');
      track.onended = () => { if (here()) { stop(); setPhase('busy'); } }; el.muted = true; el.srcObject = st; el.play().catch(() => 0);
      // "live" means a real frame arrived; a stream without one would be a black screen
      const t0 = performance.now(); while (here() && !(el.videoWidth && el.readyState >= 2) && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 80)); if (!here()) return; if (!el.videoWidth) { stop(); return setPhase('silent'); } setPhase('live');
    } catch (e) { if (here()) { stop(); setPhase(readError((e as Error).name, env().framed)); } }
  };
  useEffect(() => {
    box.current?.focus(); const no = preflight(env()); if (no) setPhase(no);
    // go straight in when the browser already said yes; otherwise explain first
    else (navigator.permissions?.query({ name: 'camera' as PermissionName }) ?? Promise.reject()).then((p) => (p.state === 'granted' ? start(!!face) : setPhase(p.state === 'denied' ? (env().framed ? 'embedded' : 'denied') : 'ask'))).catch(() => setPhase('ask'));
    const back = () => { if (document.visibilityState === 'visible' && stream.current) v.current?.play().catch(() => 0); }; document.addEventListener('visibilitychange', back);
    return () => { run.current++; clearInterval(clock.current); document.removeEventListener('visibilitychange', back); stop(); };
  // eslint-disable-next-line
  }, []);
  const live = phase === 'live', blocked = !LIVE.includes(phase);
  const snap = () => { const el = v.current; if (!el?.videoWidth) return; tap('good'); setFlash((f) => f + 1); /* everything on screen is kept: the frame is a guide, not a crop */ const c = document.createElement('canvas'), view = el.getBoundingClientRect(), k = Math.max(view.width / el.videoWidth, view.height / el.videoHeight), side = face ? Math.min(view.width, view.height) / k : 0, w = face ? side : view.width / k, h = face ? side : view.height / k; c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; if (front) { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(el, (el.videoWidth - w) / 2, (el.videoHeight - h) / 2, w, h, 0, 0, w, h); onShot(c); };
  const fire = () => { if (!wait) return snap(); setCount(wait); let n = wait; clock.current = window.setInterval(() => { n--; setCount(n); if (n <= 0) { clearInterval(clock.current); snap(); } }, 1000); };
  const use = async (fs: File[]) => { if (rapid && onFiles) return onFiles(fs); for (const f of rapid ? fs : fs.slice(0, 1)) try { onShot(await toCanvas(f, 1100)); } catch (e) { toast((e as Error).message); } };
  const what = face ? 'your selfie' : 'your clothes', touch = matchMedia('(pointer: coarse)').matches, ways = <>{touch && blocked && <SnapPhoto face={face} className="btn cam-line" onPick={use}><Camera />Use the phone’s camera app</SnapPhoto>}<PickPhotos className="btn cam-line" multiple={rapid} onPick={use}><ImagePlus />Choose {rapid ? 'photos' : 'a photo'}</PickPhotos></>;
  return createPortal(<div className="cam" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={face ? 'Take a selfie' : 'Drip Cam'} data-phase={phase} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
    <div className="row between"><button className="round" onClick={onClose} aria-label="Close camera"><X /></button><b>{rapid ? 'Drip Cam' : face ? 'Selfie' : 'Photo'}</b><button className="round" onClick={() => { tap(); setFront(!front); start(!front); }} aria-label={front ? 'Switch to the back camera' : 'Switch to the front camera'} disabled={!live || count > 0}><SwitchCamera /></button></div>
    <div className="view"><video ref={v} playsInline muted autoPlay hidden={!live} style={front ? { transform: 'scaleX(-1)' } : undefined} />
      {live ? <>{face ? <i className="oval" /> : <i className="frame" />}{count > 0 && <b style={{ position: 'relative', fontSize: 110, fontFamily: 'var(--pop)' }}>{count}</b>}{!!flash && <i className="flash" key={flash} />}</>
        : phase === 'ask' ? <div className="cam-say"><Camera /><h2>Use your camera?</h2><p>DRIPFIT opens it only while you photograph {what}. The picture stays on this device and nothing is recorded. Your browser will ask you to confirm.</p><button className="btn lime" onClick={() => { tap(); start(front); }}>Allow camera</button>{ways}<button className="btn text" onClick={onClose}>Not now</button></div>
          : blocked ? <div className="cam-say" role="alert"><CameraOff /><h2>{SAY[phase as CamBlock][0]}</h2><p>{SAY[phase as CamBlock][1]()}</p><button className="btn lime" onClick={() => { tap(); start(front); }}><RefreshCw />Retry camera</button>{ways}<button className="btn text" onClick={onClose}>{face ? 'Go back without a selfie' : rapid ? 'Done' : 'Close'}</button></div>
            : <div className="cam-say" role="status"><span className="tapeload" /><p>{phase === 'starting' ? 'Starting the camera. If your browser asks, choose Allow.' : 'Checking the camera…'}</p>{phase === 'starting' && ways}</div>}</div>
    {(live || (rapid && blocked)) && tray}
    {live && <div className="foot"><button className="btn sm" style={{ justifySelf: 'start', background: '#ffffff1f' }} onClick={() => { tap(); setWait(wait === 0 ? 3 : wait === 3 ? 10 : 0); }} aria-label={wait ? `Timer, ${wait} seconds` : 'Timer off'}><Timer />{wait ? wait + ' s' : 'Off'}</button><button className="shut" onClick={fire} disabled={count > 0} aria-label={rapid ? 'Shoot into wardrobe' : 'Take photo'} /><span style={{ justifySelf: 'end' }}>{rapid ? <button className="btn lime sm" onClick={onClose}>Done</button> : <PickPhotos className="round" label="Choose from library" onPick={use}><ImagePlus /></PickPhotos>}</span></div>}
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
