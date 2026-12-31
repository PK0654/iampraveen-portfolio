import { Info } from 'lucide-react';
import type { Item } from '../lib/store';
import { Flat, ItemArt, Sheet, openSheet } from '../ui/kit';
import Twin3D from './Twin3D';
import { truth } from './assets';

/** Sits under every 3D view of real clothes, so a stand-in is never mistaken for the garment in the photo. */
export const TwinNote = ({ items }: { items: Item[] }) => <button className="t3d-note" onClick={() => openSheet('compare', { items })}><Info />Approximate 3D preview, not a try-on</button>;
/** Photo beside what the Twin puts on for it. */
export function CompareSheet({ items, k }: { items: Item[]; k: number }) {
  return <Sheet k={k} title="Your clothes and the 3D preview" sub="What’s real and what’s approximate" tall wide><div className="stack"><div className="vs"><figure><div className="card"><Flat items={items} /></div><figcaption>Your clothes, exactly as you added them</figcaption></figure><figure><div className="floor"><Twin3D items={items} note={false} /></div><figcaption>3D stand-ins of the same type and colour</figcaption></figure></div>
    <div className="list">{items.map((i) => { const t = truth(i); return <div key={i.id} data-truth={t.level}><span className="cell" style={{ width: 56, height: 62 }}><ItemArt item={i} /></span><span className="grow"><strong>{i.name}</strong><small>On the Twin: {t.text}.</small></span></div>; })}</div>
    <p className="small mut">The 3D preview shows shape, layering and colour together. It can’t show your garment’s exact cut, length, seams or fit. That needs a virtual try-on or photo-to-3D service, which isn’t connected.</p><button className="btn line full" onClick={() => openSheet('ai', { id: 'photo-3d' })}>What an exact version needs</button></div></Sheet>;
}
