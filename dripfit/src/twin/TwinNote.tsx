import { Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Item } from '../lib/store';
import { Flat, ItemArt, Sheet, openSheet } from '../ui/kit';
import Twin3D from './Twin3D';
import { truth } from './assets';

/** Sits with every 3D view of real clothes, so a stand-in is never mistaken for the garment in the photo. */
export const TwinNote = ({ items }: { items: Item[] }) => <button className="t3d-note" onClick={() => openSheet('compare', { items })}><Info />Approximate 3D preview, not a try-on</button>;
/** The owner's own photos, always in view beside the preview. */
export function TwinPhotos({ items }: { items: Item[] }) {
  const own = items.filter((i) => i.img), max = own.length > 5 ? 4 : 5; if (!own.length) return null;
  return <button className="t3d-photos" aria-label={`Your photos of ${own.map((i) => i.name).join(', ')}. Compare them with the 3D preview.`} onClick={() => openSheet('compare', { items })}><b>Your photos</b>{own.slice(0, max).map((i) => <span key={i.id} className="cell"><ItemArt item={i} /></span>)}{own.length > max && <em>+{own.length - max}</em>}</button>;
}
/** Photo beside what the Twin puts on for it. */
export function CompareSheet({ items, k }: { items: Item[]; k: number }) {
  const [worn, setWorn] = useState<Record<string, boolean>>({});
  useEffect(() => { let on = true; void import('./swatch').then(async (m) => { for (const i of items) { if (!i.img) continue; const y = await m.isMapped(i).catch(() => false); if (!on) return; setWorn((w) => ({ ...w, [i.id]: y })); } }); return () => { on = false; }; }, [items]);
  return <Sheet k={k} title="Your clothes and the 3D preview" sub="What’s real and what’s approximate" tall wide><div className="stack"><div className="vs"><figure><div className="card"><Flat items={items} /></div><figcaption>Your clothes, exactly as you added them</figcaption></figure><figure><div className="floor"><Twin3D items={items} note={false} /></div><figcaption>Approximate 3D preview. The cloth comes from your photo where I could match it, on a model of the same type</figcaption></figure></div>
    <div className="list">{items.map((i) => { const t = truth(i, worn[i.id]); return <div key={i.id} data-truth={t.level} data-mapped={worn[i.id]}><span className="cell" style={{ width: 56, height: 62 }}><ItemArt item={i} /></span><span className="grow"><strong>{i.name}</strong><small>On the Twin: {t.text}.</small></span></div>; })}</div>
    <p className="small mut">This is a guide to how colour, pattern and proportions sit together, not proof of fit. The cut and folds are a model’s, one photo never shows the back, and your size isn’t measured. An exact version needs a virtual try-on or photo-to-3D service, which isn’t connected.</p><button className="btn line full" onClick={() => openSheet('ai', { id: 'photo-3d' })}>What an exact version needs</button></div></Sheet>;
}
