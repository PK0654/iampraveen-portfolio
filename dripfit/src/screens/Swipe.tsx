import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react';
import { ArrowRight, Check, Palette, Plus, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { OCCASIONS } from '../data/taxonomy';
import { nameOf } from '../lib/color';
import { addCapsule, fitName, toStudio } from '../lib/desk';
import { build, ctxOf, fitKey, possibilities, type Fit } from '../lib/engine';
import { tap } from '../lib/feel';
import { get, saveOutfit, slotOf, useStore, type Outfit } from '../lib/store';
import { Bar, Flat, closeAll, go, itemsOf, openSheet } from '../ui/kit';

/** Swipe deck: complete outfits from the wardrobe, best first. */
export default function Swipe({ inSheet }: { inSheet?: boolean }) {
  const s = useStore(), [occ, setOcc] = useState(s.profile.occasions[0] ?? 'everyday'), [deck, setDeck] = useState<Fit[]>([]), [kept, setKept] = useState<Outfit[]>([]), seen = useRef<string[]>([]), [out, setOut] = useState<1 | -1>(1), last = useRef<Fit | null>(null);
  const more = (o: string, keep: Fit[]) => { const f = build(get().items, ctxOf(get(), { occasion: o }), { n: 6, avoid: [...seen.current, ...keep.map((k) => fitKey(k.items))] }); setDeck([...keep, ...f]); };
  useEffect(() => { seen.current = []; more(occ, []); /* eslint-disable-next-line */ }, [occ, s.items.length]);
  const act = (yes: boolean) => { const f = deck[0]; if (!f) return; tap(yes ? 'good' : 'no'); setOut(yes ? 1 : -1); last.current = f; seen.current.push(fitKey(f.items)); if (yes) { const o = saveOutfit({ name: fitName(f), items: f.items.map((i) => i.id), score: f.score.total, occasion: occ }); setKept((k) => [o, ...k.filter((x) => x.id !== o.id)]); } const rest = deck.slice(1); if (rest.length < 3) setTimeout(() => more(occ, rest), 0); setDeck(rest); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).tagName === 'INPUT') return; if (e.key === 'ArrowRight') act(true); if (e.key === 'ArrowLeft') act(false); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const top = deck[0];
  return <div><div className="chips scroll" style={{ marginBottom: 12 }}>{OCCASIONS.map((o) => <button key={o.id} className={'chip ' + (occ === o.id ? 'on' : '')} aria-pressed={occ === o.id} onClick={() => { tap(); setOcc(o.id); }}>{o.label}</button>)}</div>
    {!top ? <div className="empty">{possibilities(s.items) ? <><h3>You’ve seen them all</h3><p>Add a piece for new combinations, or go round again.</p><button className="btn pri" onClick={() => { seen.current = []; more(occ, []); }}>Start over</button></> : <><h3>I need a top, bottoms and shoes</h3><p>Three pieces and the deck opens up.</p><button className="btn pri" onClick={() => openSheet('add')}><Plus />Add clothes</button><button className="btn text" onClick={addCapsule}>Try it with 14 basics</button></>}</div>
      : <><div className="deck"><AnimatePresence custom={out}>{deck.slice(0, 3).reverse().map((f) => <Card key={fitKey(f.items)} f={f} i={deck.indexOf(f)} out={out} act={act} />)}</AnimatePresence></div>
        <div className="deckbar"><button aria-label="Pass" className="press" onClick={() => act(false)}><X />Pass</button><button aria-label="Open in Studio" className="press" onClick={() => { toStudio(top.items.map((i) => i.id)); if (inSheet) closeAll(); }}><Palette /></button><button aria-label="Try on" className="press" onClick={() => openSheet('tryon', { ids: top.items.map((i) => i.id) })}><UserRound /></button><button aria-label="Keep" className="yes press" onClick={() => act(true)}><Check />Keep</button></div>
        {!inSheet && <p className="small mut center">Swipe right to keep, left to pass. Arrow keys work too.</p>}</>}
    {!!kept.length && <div style={{ marginTop: 16 }}><div className="row between"><h3>Kept just now</h3><button className="btn text sm" onClick={() => go('wardrobe-fits')}>All fits<ArrowRight /></button></div><div className="strip">{kept.map((o) => <button key={o.id} className="cell press" style={{ width: 84, height: 108 }} aria-label={o.name} onClick={() => openSheet('fit', { id: o.id })}><Flat items={itemsOf(o, s.items)} /></button>)}</div></div>}</div>;
}
function Card({ f, i, out, act }: { f: Fit; i: number; out: number; act: (y: boolean) => void }) {
  const x = useMotionValue(0), rotate = useTransform(x, [-200, 200], [-7, 7]), yes = useTransform(x, [20, 110], [0, 1]), no = useTransform(x, [-110, -20], [1, 0]);
  return <motion.div className="dcard" style={{ x, rotate }} drag={i === 0 ? 'x' : false} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.9} initial={{ scale: 0.86, opacity: 0, y: 30 }} animate={{ scale: 1 - i * 0.045, y: i * 13, opacity: 1 }} variants={{ exit: (d: number) => ({ x: d * 480, rotate: d * 10, opacity: 0, transition: { duration: 0.3 } }) }} custom={out} exit="exit" onDragEnd={(_, d) => { if (d.offset.x > 95 || d.velocity.x > 650) act(true); else if (d.offset.x < -95 || d.velocity.x < -650) act(false); else animate(x, 0); }}>
    <Bar colors={[...new Set(f.items.filter((q) => slotOf(q) !== 'extra').map((q) => q.color))]} /><div className="row between small" style={{ marginTop: 6 }}><span className="mut" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{[...new Set(f.items.filter((q) => slotOf(q) !== 'extra').map((q) => nameOf(q.color)))].join(', ')}</span><span className="tag lime">{f.score.total}</span></div><Flat items={f.items} /><motion.span className="stick yes" style={{ opacity: yes }}>Keep</motion.span><motion.span className="stick no" style={{ opacity: no }}>Pass</motion.span></motion.div>;
}
