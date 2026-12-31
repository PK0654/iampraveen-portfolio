import { Heart, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { KINDS, OCCASIONS, type Kind } from '../data/taxonomy';
import { nameOf } from '../lib/color';
import { addCapsule } from '../lib/desk';
import { tap } from '../lib/feel';
import { setSetting, useStore, visibleCats, type Item } from '../lib/store';
import { Coach, Flat, ItemArt, Tabs, go, itemsOf, openSheet, useSheets } from '../ui/kit';
import Garment from '../art/Garment';

const ICON: Partial<Record<Kind, string>> = { polo: '#24472f', shirt: '#a9cbea', tee: '#ffffff', chinos: '#c2ab84', jeans: '#2d4a7c', shorts: '#6d7f56', sneakers: '#f4f4f1', hoodie: '#3a3f47', bomber: '#3a3f47', kurta: '#c79a1f', dress: '#8f1d2f', watch: '#1e2a47' };
export function PieceCard({ i, label }: { i: Item; label?: string }) {
  return <button className="piececard press" onClick={() => openSheet('item', { id: i.id })}><div className="im"><ItemArt item={i} /></div>{i.fav && <Heart className="fav" aria-label="Favourite" />}<span><strong>{i.name}</strong><small><i style={{ background: i.color }} />{label ?? nameOf(i.color)}</small></span></button>;
}
function Pieces() {
  const s = useStore(), sheets = useSheets(), [cat, setCat] = useState('all'), [q, setQ] = useState(''), [find, setFind] = useState(false), cats = visibleCats(s), n = (id: string) => s.items.filter((i) => i.cat === id).length, cur = cats.find((c) => c.id === cat);
  const list = useMemo(() => { const w = q.trim().toLowerCase(); return s.items.filter((i) => (cat === 'all' || i.cat === cat) && (!w || `${i.name} ${i.brand ?? ''} ${i.material} ${i.pattern} ${KINDS[i.kind][0]} ${cats.find((c) => c.id === i.cat)?.label ?? ''} ${nameOf(i.color)}`.toLowerCase().includes(w))); }, [s.items, cat, q, s.order, s.custom]);
  return <><div className="catrow" role="toolbar" aria-label="Categories" data-coach="cats"><button className={cat === 'all' ? 'on' : ''} aria-pressed={cat === 'all'} onClick={() => { tap(); setCat('all'); }}><i style={{ display: 'grid', placeItems: 'center', font: '840 21px var(--pop)', fontStretch: '116%' }}>{s.items.length}</i>All</button>{cats.map((c) => <button key={c.id} className={cat === c.id ? 'on' : ''} aria-pressed={cat === c.id} onClick={() => { tap(); setCat(c.id); }}><i><Garment kind={c.icon} color={ICON[c.icon] ?? '#8d96a2'} /></i><span>{c.label}{n(c.id) ? <em> {n(c.id)}</em> : null}</span></button>)}</div>
    <div className="row" style={{ marginBottom: 12 }}>{find ? <><input className="input grow" autoFocus type="search" aria-label="Search your wardrobe" placeholder="Name, colour, brand" value={q} onChange={(e) => setQ(e.target.value)} /><button className="round" aria-label="Close search" onClick={() => { setFind(false); setQ(''); }}><X /></button></> : <><h2 className="grow" style={{ fontSize: 20 }}>{cur ? cur.label : 'Everything'}</h2><button className="round" aria-label="Search" onClick={() => setFind(true)}><Search /></button><button className="round" data-coach="arr" aria-label="Arrange folders" onClick={() => openSheet('arrange')}><SlidersHorizontal /></button></>}</div>
    {!s.items.length ? <div className="empty"><h3>Nothing hanging here yet</h3><p>Photograph what you own, or start from basics and swap in your own later.</p><div className="row wrap"><button className="btn grad" onClick={() => openSheet('add')}><Plus />Add clothes</button><button className="btn line" onClick={addCapsule}>Use 14 basics</button></div></div>
      : q.trim() && !list.length ? <div className="empty"><h3>No match for “{q}”</h3><p>Try a colour, a brand or a type of piece.</p><button className="btn line" onClick={() => setQ('')}>Clear the search</button></div>
      : <div className="pieces">{list.map((i) => <PieceCard key={i.id} i={i} label={cat === 'all' ? cats.find((c) => c.id === i.cat)?.label : undefined} />)}{!q.trim() && <button className="addtile press" onClick={() => openSheet('add', cat === 'all' ? {} : { cat })}><Plus />{cur ? `Add ${cur.one.replace(/^(?=[aeiou])/i, 'an ').replace(/^(?!an )/, 'a ')}` : 'Add a piece'}</button>}</div>}
    {s.settings.hint && s.items.length > 0 && s.items.length < 6 && !q && <section className="card row" style={{ marginTop: 14 }}><p className="grow">A few more pieces and I can really get going. Shoes and a second pair of trousers go furthest.</p><button className="btn text sm" onClick={() => setSetting({ hint: false })}>Hide</button></section>}
    {!sheets.length && s.items.length > 0 && <Coach id="wardrobe" steps={[{ at: 'cats', title: 'Twelve categories', body: 'Every piece is filed by what it is. Change one here and it changes everywhere.' }, { at: 'add', title: 'Add from anywhere', body: 'Photograph your clothes or pick basics. If I’m unsure what a piece is, I’ll ask.' }]} />}</>;
}
function Fits() {
  const s = useStore(), [f, setF] = useState('all'), list = s.outfits.filter((o) => f === 'all' || (f === 'fav' ? o.fav : o.occasion === f));
  return <><div className="chips scroll" style={{ margin: '4px -16px 14px' }}>{[['all', 'All'], ['fav', 'Favourites'], ...OCCASIONS.filter((o) => s.outfits.some((x) => x.occasion === o.id)).map((o) => [o.id, o.label])].map(([k, l]) => <button key={k} className={'chip ' + (f === k ? 'on' : '')} aria-pressed={f === k} onClick={() => setF(k)}>{l}</button>)}</div>
    {list.length ? <div className="fits">{list.map((o) => <button className="fit press" key={o.id} onClick={() => openSheet('fit', { id: o.id })}><span className="tag lime sc">{o.score}</span><Flat items={itemsOf(o, s.items)} /><div className="meta"><strong>{o.name}</strong><span className="small mut">{OCCASIONS.find((x) => x.id === o.occasion)?.label ?? 'Anytime'}{o.fav ? ', favourite' : ''}</span></div></button>)}</div> : <div className="empty"><h3>{s.outfits.length ? 'Nothing under this filter' : 'Every look you save lands here'}</h3><p>Swipe a few, or build one in the Studio.</p><div className="row wrap" style={{ justifyContent: 'center' }}><button className="btn pri" onClick={() => go('studio-swipe')}>Start swiping</button><button className="btn line" onClick={() => go('studio')}>Open Studio</button></div></div>}</>;
}
export default function Wardrobe({ tab }: { tab: string }) {
  const on = tab === 'fits' ? 'fits' : 'pieces', s = useStore();
  return <><Tabs id="wardrobetabs" tabs={[['pieces', 'Pieces'], ['fits', `Fits${s.outfits.length ? ` (${s.outfits.length})` : ''}`]]} on={on} set={(t) => go(t === 'fits' ? 'wardrobe-fits' : 'wardrobe')} />{on === 'pieces' ? <Pieces /> : <Fits />}</>;
}
