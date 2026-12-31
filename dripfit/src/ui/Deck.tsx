import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react';
import { Check, Info, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { nameOf } from '../lib/color';
import { build, ctxOf, fitKey, type Ctx, type Fit } from '../lib/engine';
import { tap } from '../lib/feel';
import { get, slotOf, useStore, type Item } from '../lib/store';
import { OCCASIONS } from '../data/taxonomy';
import Twin3D from '../twin/Twin3D';
import { Bar, Flat, openSheet, type View } from './kit';

type Past = { f: Fit; dir: 1 | -1; undo?: () => void };
/** How long a swipe holds the deck. Long enough that one flick can never count twice. */
const HOLD = 420;
/**
 * The one way to look through outfits: right keeps, left passes, a tap opens the details, Undo brings the last card back.
 * Cards always show the real pieces from the wardrobe. `onKeep` does the saving and returns how to take it back.
 */
export default function Deck({ occasion, ctx, onKeep, onTop, view = 'photos', bare, recent, first, empty }: { occasion: string; ctx?: Partial<Ctx>; onKeep: (f: Fit) => (() => void) | void; onTop?: (f: Fit | null) => void; view?: View; /** leave the score and colours to the screen around it */ bare?: boolean; recent?: Item[][]; /** an outfit to skip because it is the one being replaced */ first?: string; empty?: ReactNode }) {
  const s = useStore(), [deck, setDeck] = useState<Fit[]>([]), [past, setPast] = useState<Past[]>([]), [out, setOut] = useState<1 | -1>(1), [from, setFrom] = useState<{ key: string; dir: number } | null>(null), [held, setHeld] = useState(false), hold = useRef(false), timer = useRef(0), seen = useRef<string[]>([]), root = useRef<HTMLDivElement>(null), ids = s.items.map((i) => i.id).join(), started = useRef(''), top: Fit | undefined = deck[0], c = () => ctxOf(get(), { occasion, ...ctx });
  const more = (keep: Fit[]) => setDeck([...keep, ...build(get().items, c(), { n: 6, recent, avoid: [...(first ? [first] : []), ...seen.current, ...keep.map((k) => fitKey(k.items))] })]);
  useEffect(() => { const k = [occasion, ids, s.profile.climate, s.dna?.season, s.profile.lifestyle, first].join('|'); if (started.current === k) return; started.current = k; seen.current = []; setPast([]); more([]); /* eslint-disable-next-line */ }, [occasion, ids, s.profile.climate, s.dna, s.profile.lifestyle, first]);
  useEffect(() => { onTop?.(top ?? null); /* eslint-disable-next-line */ }, [top && fitKey(top.items)]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const lock = () => { if (hold.current) return false; hold.current = true; setHeld(true); timer.current = window.setTimeout(() => { hold.current = false; setHeld(false); }, HOLD); return true; };
  const act = (yes: boolean) => { const f = deck[0]; if (!f || !lock()) return; tap(yes ? 'good' : 'no'); const dir = yes ? 1 : -1; setOut(dir); setFrom(null); seen.current.push(fitKey(f.items)); const undo = yes ? onKeep(f) || undefined : undefined, rest = deck.slice(1); setPast((p) => [...p.slice(-19), { f, dir, undo }]); if (rest.length < 3) more(rest); else setDeck(rest); };
  const undo = () => { const p = past[past.length - 1]; if (!p || !lock()) return; tap(); p.undo?.(); const k = fitKey(p.f.items); seen.current = seen.current.filter((x) => x !== k); setFrom({ key: k, dir: p.dir }); setPast(past.slice(0, -1)); setDeck([p.f, ...deck.filter((x) => fitKey(x.items) !== k)]); };
  const details = () => top && openSheet('peek', { ids: top.items.map((i) => i.id), occasion, onKeep: () => act(true), onPass: () => act(false) });
  useEffect(() => { const k = (e: KeyboardEvent) => { const over = document.querySelectorAll('.sheet,.dialog,.cam'), last = over[over.length - 1]; if (e.repeat || /INPUT|TEXTAREA|SELECT|CANVAS/.test((e.target as HTMLElement).tagName) || (last && !last.contains(root.current))) return; if (e.key === 'ArrowRight') act(true); if (e.key === 'ArrowLeft') act(false); if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const bar = <div className="deckbar" role="group" aria-label="Decide"><button className="press" disabled={!top || held} onClick={() => act(false)}><X />Pass</button><button aria-label="Undo the last swipe" className="press" disabled={!past.length || held} onClick={undo}><RotateCcw /></button><button aria-label="Outfit details" className="press" disabled={!top} onClick={details}><Info /></button><button className="yes press" disabled={!top || held} onClick={() => act(true)}><Check />Keep</button></div>;
  if (!top) return <div ref={root} className="deckwrap">{!s.items.length || !build(s.items, c(), { n: 1 }).length ? empty : <div className="empty"><h3>That’s every outfit I’d suggest</h3><p>Add a piece for new combinations, or go round again.</p><button className="btn pri" onClick={() => { seen.current = []; more([]); }}>Start over</button></div>}{!!past.length && bar}</div>;
  return <div ref={root} className="deckwrap">{view === '3d' ? <div className="floor decktwin"><Twin3D items={top.items} /></div> : <div className={'deck ' + (held ? 'held' : '')}><AnimatePresence custom={out}>{deck.slice(0, 3).reverse().map((f) => { const k = fitKey(f.items); return <Card key={k} f={f} i={deck.indexOf(f)} out={out} from={from?.key === k ? from.dir : 0} label={f.stretch ? `Closest you own for ${OCCASIONS.find((o) => o.id === occasion)?.label.toLowerCase()}` : undefined} bare={bare} act={act} open={details} free={!held} />; })}</AnimatePresence></div>}{bar}</div>;
}
function Card({ bare, f, i, out, from, label, act, open, free }: { bare?: boolean; f: Fit; i: number; out: number; from: number; label?: string; act: (y: boolean) => void; open: () => void; free: boolean }) {
  const x = useMotionValue(0), rotate = useTransform(x, [-200, 200], [-7, 7]), yes = useTransform(x, [20, 110], [0, 1]), no = useTransform(x, [-110, -20], [1, 0]), tint = useTransform(x, [-140, 0, 140], ['#e9ebee', '#ffffff', '#fff4cf']), dragged = useRef(false), core = f.items.filter((q) => slotOf(q) !== 'extra');
  return <motion.div className="dcard" data-ids={fitKey(f.items)} style={{ x, rotate, background: tint }} drag={i === 0 && free ? 'x' : false} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.9} initial={from ? { x: from * 420, rotate: from * 9, opacity: 0.4, scale: 1 } : { scale: 0.86, opacity: 0, y: 30 }} animate={{ scale: 1 - i * 0.045, y: i * 13, opacity: 1, ...(from ? { x: 0, rotate: 0 } : {}) }} transition={{ type: 'spring', stiffness: 360, damping: 32 }} variants={{ exit: (d: number) => ({ x: d * 480, rotate: d * 10, opacity: 0, transition: { duration: 0.3, ease: 'easeOut' } }) }} custom={out} exit="exit"
    onPointerDown={() => { dragged.current = false; }} onDragStart={() => { dragged.current = true; }} onTap={() => { if (i === 0 && !dragged.current) open(); }}
    onDragEnd={(_, d) => { if (d.offset.x > 95 || d.velocity.x > 650) act(true); else if (d.offset.x < -95 || d.velocity.x < -650) act(false); else animate(x, 0, { type: 'spring', stiffness: 420, damping: 30 }); }}>
    {!bare && <Bar colors={[...new Set(core.map((q) => q.color))]} />}<div className="row between small" style={{ marginTop: 6 }}><span className="mut" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label ?? [...new Set(core.map((q) => nameOf(q.color)))].join(', ')}</span>{!bare && <span className="tag lime">{f.score.total}</span>}</div><Flat items={f.items} /><motion.span className="stick yes" style={{ opacity: yes }}>Keep</motion.span><motion.span className="stick no" style={{ opacity: no }}>Pass</motion.span></motion.div>;
}
