import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { ChevronLeft, ImageOff, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { award, dropToast, get, set, slotOf, useToasts, type Item, type Outfit, type Placed } from '../lib/store';
import Garment, { boxOf } from '../art/Garment';
import { TwinShot } from '../twin/Twin3D';
import { useImage, usePhoto } from '../lib/images';
import { tap } from '../lib/feel';
import { groupOf } from '../data/taxonomy';

/* ---- routes: plain #names so links and the back button work ---- */
const subs = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export const useRoute = () => { const h = useSyncExternalStore(subs, () => location.hash.slice(1)) || 'home'; const [page, ...t] = h.split('-'); return { page, tab: t.join('-') }; };
export const go = (r: string) => { tap(); location.hash = r; };

/* ---- one stack of sheets for the whole app ---- */
export type SheetName = 'add' | 'item' | 'edit' | 'folder' | 'stylo' | 'day' | 'tryon' | 'book' | 'settings' | 'plan' | 'fit' | 'dna' | 'arrange' | 'pick' | 'swipe' | 'score' | 'ai' | 'person' | 'invite' | 'service' | 'sell' | 'look' | 'planfit' | 'howto' | 'info' | 'peek' | 'compare';
type Open = { key: number; name: SheetName; props: any };
let stack: Open[] = [], n = 0; const ss = new Set<() => void>(), ping = () => ss.forEach((f) => f());
export const openSheet = (name: SheetName, props: any = {}) => { tap(); stack = [...stack, { key: ++n, name, props }]; ping(); };
export const closeSheet = (key?: number) => { stack = key ? stack.filter((s) => s.key !== key) : stack.slice(0, -1); ping(); };
export const closeAll = () => { stack = []; ping(); };
export const useSheets = () => useSyncExternalStore((f) => { ss.add(f); return () => ss.delete(f); }, () => stack);

export function Sheet({ title, sub, onClose, back, tall, wide, foot, children, k }: { title: string; sub?: string; onClose?: () => void; back?: () => void; tall?: boolean; wide?: boolean; foot?: ReactNode; children: ReactNode; k?: number }) {
  const close = onClose ?? (() => closeSheet(k)), drag = useDragControls(), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const last = document.activeElement as HTMLElement | null; box.current?.focus();
    const f = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('.sheet,.dialog'); if (all[all.length - 1] !== box.current) return;
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { const els = [...box.current!.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href]')].filter((x) => !(x as HTMLButtonElement).disabled && x.offsetParent); if (!els.length) return; const a = els[0], z = els[els.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === box.current)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    };
    addEventListener('keydown', f); return () => { removeEventListener('keydown', f); last?.focus?.(); };
  // eslint-disable-next-line
  }, []);
  return <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onPointerDown={(e) => e.target === e.currentTarget && close()}>
    <motion.div ref={box} tabIndex={-1} style={{ outline: 'none' }} role="dialog" aria-modal="true" aria-label={title} className={`sheet ${tall ? 'tall' : ''} ${wide ? 'wide' : ''}`} initial={{ y: 380 }} animate={{ y: 0 }} exit={{ y: 500 }} transition={{ type: 'spring', stiffness: 380, damping: 36 }} drag="y" dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.8 }} onDragEnd={(_, i) => (i.offset.y > 130 || i.velocity.y > 700) && close()}>
      <div className="aurora" />
      <header onPointerDown={(e) => !(e.target as HTMLElement).closest('button') && drag.start(e)}>{back ? <button className="round" onClick={back} aria-label="Back"><ChevronLeft /></button> : <span />}<div><h2>{title}</h2>{sub && <p>{sub}</p>}</div><button className="round" onClick={close} aria-label="Close"><X /></button></header>
      <div className="body">{children}</div>{foot && <footer>{foot}</footer>}
    </motion.div>
  </motion.div>;
}
export function Dialog({ children, onClose, label }: { children: ReactNode; onClose?: () => void; label: string }) {
  const r = useRef<HTMLDivElement>(null); useEffect(() => { r.current?.focus(); const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose?.(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [onClose]);
  return <motion.div className="scrim mid" style={{ zIndex: 75 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}><motion.div ref={r} tabIndex={-1} style={{ outline: 'none' }} role="dialog" aria-modal="true" aria-label={label} className="dialog" initial={{ scale: 0.86, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.94, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>{children}</motion.div></motion.div>;
}
export function Toasts() { const ts = useToasts(); return <div className="toasts" role="status" aria-live="polite"><AnimatePresence>{ts.map((t) => <motion.div layout key={t.id} className="toast" initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -30, opacity: 0 }}>{t.text}{!!t.points && <b>+{t.points} Drip</b>}{t.undo && <button onClick={() => { t.undo!(); dropToast(t.id); }}>Undo</button>}</motion.div>)}</AnimatePresence></div>; }
export const Tabs = ({ tabs, on, set: s, id }: { tabs: [string, string][]; on: string; set: (t: string) => void; id: string }) => <div className="tabs" role="tablist" data-coach={id}>{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={on === k} className={on === k ? 'on' : ''} onClick={() => s(k)}>{l}{on === k && <motion.i layoutId={'bar' + id} className="bar" />}</button>)}</div>;
export const Seg = ({ opts, on, set: s, id }: { opts: [string, ReactNode][]; on: string; set: (t: string) => void; id: string }) => <div className="seg" role="tablist">{opts.map(([k, l]) => <button key={k} role="tab" aria-selected={on === k} className={on === k ? 'on' : ''} onClick={() => { tap(); s(k); }}>{on === k && <motion.i layoutId={'seg' + id} className="blob" />}<span className="row" style={{ gap: 6 }}>{l}</span></button>)}</div>;
export type View = 'photos' | '3d';
/** The two ways to see an outfit, always named the same: the real clothes, or a 3D stand-in. */
export const ViewSwitch = ({ on, set: s }: { on: View; set: (v: View) => void }) => <div className="seg sm viewsw" role="group" aria-label="Show">{([['photos', 'My clothes'], ['3d', '3D preview']] as const).map(([k, l]) => <button key={k} aria-pressed={on === k} className={on === k ? 'on' : ''} onClick={() => { tap(); s(k); }}>{l}</button>)}</div>;
export const Switch = ({ on, set: s, label }: { on: boolean; set: (b: boolean) => void; label: string }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => { tap(); s(!on); }} />;

/* ---- art ---- */
/** A piece, exactly as its owner added it. A photographed piece is only ever its own photo, tied to its wardrobe id: if the photo is gone, this says so and never draws a stand-in. */
export function ItemArt({ item, raw }: { item: Item; raw?: boolean }) { const id = raw ? (item.raw ?? item.img) : item.img, { url, gone } = usePhoto(id); if (!item.img) return <Garment {...item} />; return url ? <img className="photo" src={url} alt="" draggable={false} data-item={item.id} data-img={id} /> : gone ? <span className="gone" data-item={item.id}><ImageOff />Photo missing</span> : <span />; }
export const ratioOf = (i: Item) => { if (i.img) return i.ratio ?? 1.2; const [w, h] = boxOf(i.kind); return h / w; };
/** Lays pieces out like a stylist's flat lay. x, y are centres in % of the board; w is % of board width. */
export function layout(items: Item[], studio = false): Placed[] {
  const has = (s: string) => items.some((i) => slotOf(i) === s), jacket = has('outer') || items.some((i) => i.kind === 'suit'), side: [number, number][] = [[14, 55], [84, 58], [15, 78], [14, 10], [87, 12], [86, 40], [50, 7]]; let e = 0;
  const spot: Record<string, [number, number, number]> = { watch: [14, 54, 13], belt: [80, 60, 22], bag: [15, 80, 21], glasses: [50, 5, 22], hat: [15, 9, 21], neck: [89, 58, 11], necklace: [87, 9, 13], bracelet: [13, 66, 12], ring: [88, 70, 8] };
  return items.map((i, z) => {
    const s = slotOf(i), tall = ['coat', 'kurta', 'kurtaset', 'traditional', 'dress'].includes(i.kind); let [x, y, w] = s === 'outer' ? [69, tall ? 35 : 29, 45] : s === 'top' ? [jacket ? 30 : 48, tall ? 36 : 29, jacket ? 44 : 50] : s === 'full' ? [jacket ? 30 : i.kind === 'suit' ? 66 : 46, 42, i.kind === 'suit' ? 50 : 54] : s === 'bottom' ? [46, 69, 32] : s === 'shoes' ? [76, 84, 33] : (spot[groupOf(i.kind)] ?? [...side[e++ % side.length], 15]);
    // a photo keeps its own proportions: a tall piece gets narrower instead of spilling over its neighbours
    if (i.img) { const max = { outer: 58, top: 50, full: 78, bottom: 54, shoes: 24, extra: 20 }[s]; w = Math.min(w, max / ratioOf(i) * 1.12); }
    if (studio) { y = 27 + y * 0.52; x = 9 + x * 0.78; w *= 0.8; }
    return { id: i.id, x, y, w, z: s === 'bottom' ? 1 : s === 'extra' ? 20 + z : 5 + z };
  });
}
export function Flat({ items, board }: { items: Item[]; board?: Placed[] }) {
  const l = useMemo(() => layout(items), [items]), b = board ? undefined : l;
  return <div className="flat">{(b ?? l).map((p) => { const it = items.find((i) => i.id === p.id); return it && <div key={p.id} data-piece={it.id} style={{ left: p.x + '%', top: p.y + '%', width: p.w + '%', aspectRatio: 1 / ratioOf(it), zIndex: p.z }}><ItemArt item={it} /></div>; })}</div>;
}
export const itemsOf = (o: Pick<Outfit, 'items'>, all: Item[]) => o.items.map((id) => all.find((i) => i.id === id)).filter((i): i is Item => !!i);
export const Bar = ({ colors }: { colors: string[] }) => <div className="colorbar">{colors.map((c, i) => <i key={i} style={{ background: c }} />)}</div>;
export function Avatar({ size, s = get() }: { size: number; s?: ReturnType<typeof get> }) { const u = useImage(s.profile.selfie); return <span className="avatar" style={{ width: size, height: size }}>{u ? <img src={u} alt="" /> : <TwinShot w={size} h={size} zoom={4.4} who={s} alt="Your Twin" />}</span>; }

/* ---- twill: a slowly shifting weave, used behind the DNA screens ---- */
export function Mosaic({ colors, cell = 11, gap = 1.5, base }: { colors: string[]; cell?: number; gap?: number; base?: string }) {
  const r = useRef<HTMLCanvasElement>(null), key = colors.join();
  useEffect(() => {
    const c = r.current!, g = c.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)').matches; let id = 0, last = 0, w = 0, h = 0;
    const size = () => { const b = c.getBoundingClientRect(); w = c.width = b.width; h = c.height = b.height; draw(0); };
    const draw = (t: number) => { g.clearRect(0, 0, w, h); if (base) { g.fillStyle = base; g.fillRect(0, 0, w, h); } g.lineWidth = Math.max(1, cell * 0.42 - gap * 0.4); for (let x = 0; x < w; x += cell) for (let y = 0; y < h; y += cell) { const v = Math.sin(x * 0.021 + t * 0.0006) + Math.sin(y * 0.043 - t * 0.0008) + Math.sin((x + y) * 0.017 + t * 0.0004) + ((x * 7919 + y * 104729) % 97) / 97; g.strokeStyle = colors[Math.abs(Math.floor(v * 1.7 + 40)) % colors.length]; g.beginPath(); g.moveTo(x, y + cell); g.lineTo(x + cell, y); g.stroke(); } };
    const loop = (t: number) => { if (t - last > 90) { draw(t); last = t; } id = requestAnimationFrame(loop); };
    const ro = new ResizeObserver(size); ro.observe(c); if (!still) id = requestAnimationFrame(loop); return () => { cancelAnimationFrame(id); ro.disconnect(); };
  // eslint-disable-next-line
  }, [key, cell, gap, base]);
  return <canvas ref={r} aria-hidden="true" />;
}
export const Confetti = () => <div className="confetti" aria-hidden="true">{Array.from({ length: 46 }, (_, i) => { const a = i * 2.4, d = 120 + (i * 37) % 260; return <i key={i} style={{ background: ['#ffc81f', '#14161a', '#ffc81f', '#4a6079', '#fff'][i % 5], '--x': Math.cos(a) * d + 'px', '--y': Math.sin(a) * d + 130 + 'px', '--r': i * 97 + 'deg' } as React.CSSProperties} />; })}</div>;

/* ---- coach marks ---- */
export type CoachStep = { at: string; title: string; body: string };
export function Coach({ id, steps }: { id: string; steps: CoachStep[] }) {
  const [i, setI] = useState(0), [box, setBox] = useState<DOMRect | null>(null), [gone, setGone] = useState(get().coach.includes(id)), btn = useRef<HTMLButtonElement>(null);
  const seen = useRef(gone);
  useLayoutEffect(() => {
    if (seen.current) return; const el = document.querySelector(`[data-coach="${steps[i].at}"]`); if (!el) { finish(); return; }
    el.scrollIntoView({ block: 'nearest' }); const f = () => setBox(el.getBoundingClientRect()); f(); const t = setTimeout(f, 420); btn.current?.focus(); addEventListener('resize', f); return () => { clearTimeout(t); removeEventListener('resize', f); };
  // eslint-disable-next-line
  }, [i]);
  const finish = () => { document.querySelector('.page')?.scrollTo({ top: 0 }); seen.current = true; setGone(true); set((s) => ({ coach: [...new Set([...s.coach, id])] })); award(5, 'Took a tour', 'coach-' + id); };
  if (gone || !box) return null;
  const p = 7, tall = box.height > innerHeight * 0.4, below = box.bottom + 190 < innerHeight, top = tall ? Math.min(innerHeight - 260, box.bottom - 190) : below ? box.bottom + 18 : Math.max(12, box.top - 184), left = Math.max(16, Math.min(innerWidth - Math.min(310, innerWidth - 32) - 16, box.left + box.width / 2 - 155));
  return <><div className="coach-block" /><div className="coach-hole" style={{ left: box.left - p, top: box.top - p, width: box.width + p * 2, height: box.height + p * 2, borderRadius: 8 }} /><div className="coach" role="dialog" aria-label={steps[i].title} style={{ top, left }} onKeyDown={(e) => e.key === 'Escape' && finish()}><h3>{steps[i].title}</h3><p>{steps[i].body}</p><div className="row"><div className="dots" aria-label={`${i + 1} of ${steps.length}`}>{steps.map((_, j) => <i key={j} className={j === i ? 'on' : ''} />)}</div><button ref={btn} onClick={() => { tap(); if (i + 1 < steps.length) setI(i + 1); else finish(); }}>{i + 1 < steps.length ? 'Next' : 'Got it'}</button></div></div></>;
}
export const icon = (bg: string, el: ReactNode) => <span className="ic" style={{ background: bg }}>{el}</span>;
