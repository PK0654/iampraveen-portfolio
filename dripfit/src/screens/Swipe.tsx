import { ArrowRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { OCCASIONS } from '../data/taxonomy';
import { addCapsule, fitName } from '../lib/desk';
import { short, type Ctx, type Fit } from '../lib/engine';
import { tap } from '../lib/feel';
import { get, saveOutfit, set, useStore, type Outfit } from '../lib/store';
import Deck from '../ui/Deck';
import { Flat, go, itemsOf, openSheet } from '../ui/kit';

/** Keep an outfit in Fits and hand back a way to undo exactly that. */
export const keepFit = (f: Fit, occasion?: string) => { const b = get(), o = saveOutfit({ name: fitName(f), items: f.items.map((i) => i.id), score: f.score.total, occasion }), was = b.outfits.find((x) => x.id === o.id); return { o, undo: () => set((s) => ({ points: was && !was.auto ? s.points : b.points, awarded: was && !was.auto ? s.awarded : b.awarded, outfits: was ? s.outfits.map((x) => (x.id === o.id ? was : x)) : s.outfits.filter((x) => x.id !== o.id) })) }; };
export const NoOutfit = ({ occasion }: { occasion: string }) => { const s = useStore(), miss = short(s.items, 'any'), label = OCCASIONS.find((o) => o.id === occasion)?.label.toLowerCase(); return <div className="empty"><h3>{!s.items.length ? 'Your wardrobe is empty' : miss.length ? `I still need ${miss.join(' and ')}` : `Nothing works together for ${label} yet`}</h3><p>{miss.length ? 'A top, bottoms and shoes are enough for a first outfit.' : 'Add a piece that suits it, or pick another occasion.'}</p><button className="btn pri" onClick={() => openSheet('add')}><Plus />Add clothes</button>{!s.items.length && <button className="btn text" onClick={addCapsule}>Try it with 14 basics</button>}</div>; };

/** Swipe deck: complete outfits from the wardrobe, best first. */
export default function Swipe({ inSheet, occasion, ctx }: { inSheet?: boolean; occasion?: string; ctx?: Partial<Ctx> }) {
  const s = useStore(), [occ, setOcc] = useState(occasion ?? s.profile.occasions[0] ?? 'everyday'), [kept, setKept] = useState<Outfit[]>([]), mine = OCCASIONS.filter((o) => s.profile.occasions.includes(o.id)), rest = OCCASIONS.filter((o) => !s.profile.occasions.includes(o.id));
  return <div><div className="chips scroll" style={{ marginBottom: 12 }}>{[...mine, ...rest].map((o) => <button key={o.id} className={'chip ' + (occ === o.id ? 'on' : '')} aria-pressed={occ === o.id} onClick={() => { tap(); setOcc(o.id); }}>{o.label}</button>)}</div>
    <Deck occasion={occ} ctx={ctx} empty={<NoOutfit occasion={occ} />} onKeep={(f) => { const { o, undo } = keepFit(f, occ); setKept((k) => [o, ...k.filter((x) => x.id !== o.id)]); return () => { undo(); setKept((k) => k.filter((x) => x.id !== o.id)); }; }} />
    {!inSheet && <p className="small mut center">Right keeps, left passes. Tap the card for details.</p>}
    {!!kept.length && <div style={{ marginTop: 16 }}><div className="row between"><h3>Kept just now</h3><button className="btn text sm" onClick={() => go('wardrobe-fits')}>All fits<ArrowRight /></button></div><div className="strip">{kept.map((o) => <button key={o.id} className="cell press" style={{ width: 84, height: 108 }} aria-label={o.name} onClick={() => openSheet('fit', { id: o.id })}><Flat items={itemsOf(o, s.items)} /></button>)}</div></div>}</div>;
}
