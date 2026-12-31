import { useState } from 'react';
import { HAIRS, SKINS } from '../lib/dna';
import { tap } from '../lib/feel';
import { itemsOf } from '../ui/kit';
import { setProfile, useStore, type Build, type Item, type State } from '../lib/store';
import Twin3D, { TwinShot, lookOf } from './Twin3D';

export const BUILDS: [Build, string][] = [['slim', 'Slim'], ['athletic', 'Athletic'], ['regular', 'Regular'], ['broad', 'Broad'], ['big', 'Big']];
const HAIR: [string, string][] = [['crop', 'Crop'], ['short', 'Short'], ['curly', 'Curly'], ['bob', 'Bob'], ['long', 'Long'], ['bun', 'Bun'], ['none', 'None']];
const FACE: [State['profile']['facial'], string][] = [['none', 'Clean'], ['stubble', 'Stubble'], ['beard', 'Beard']];
const EYES = ['#3b2417', '#6b4423', '#7a7a3c', '#4f7a5a', '#4d7ea8', '#7d8791'];
type Part = 'body' | 'skin' | 'hair' | 'face';
/** Change the Twin's body and appearance while looking at the real model. */
export default function TwinLab({ items }: { items?: Item[] }) {
  const s = useStore(), p = s.profile, [part, setPart] = useState<Part>('body'), look = lookOf(s), wear = items ?? (s.outfits[0] ? itemsOf(s.outfits[0], s.items) : []), tone = (t: NonNullable<State['profile']['tone']>) => { tap(); setProfile({ tone: { ...p.tone, ...t } }); };
  const Dots = ({ list, on, set, label }: { list: string[]; on: string; set: (c: string) => void; label: string }) => <div className="dotpick" role="group" aria-label={label}>{(list.includes(on) ? list : [on, ...list]).map((c, i) => <button key={c} aria-label={`${label} ${i + 1}`} aria-pressed={on === c} className={on === c ? 'on' : ''} style={{ background: c }} onClick={() => set(c)} />)}</div>;
  return <div className="twinlab"><div className="floor"><Twin3D items={wear} focus={part === 'body' ? undefined : 'face'} /></div>
    <div className="seg" role="tablist" aria-label="What to change">{([['body', 'Body'], ['skin', 'Skin'], ['hair', 'Hair'], ['face', 'Face']] as [Part, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={part === k} onClick={() => { tap(); setPart(k); }}>{part === k && <i className="blob" />}<span>{l}</span></button>)}</div>
    {part === 'body' && <><div className="chips" role="group" aria-label="Body">{([['male', 'Male body'], ['female', 'Female body']] as const).map(([b, l]) => <button key={b} className={'chip ' + (p.body === b ? 'on' : '')} aria-pressed={p.body === b} onClick={() => { tap(); setProfile({ body: b, ...(b === 'female' ? { facial: 'none' } : {}) }); }}>{l}</button>)}</div>
      <div className="builds">{BUILDS.map(([b, l]) => <button key={b} className={p.build === b ? 'on' : ''} aria-pressed={p.build === b} onClick={() => { tap(); setProfile({ build: b }); }}><TwinShot w={70} h={118} who={{ ...s, profile: { ...p, build: b } }} alt="" />{l}</button>)}</div></>}
    {part === 'skin' && <Dots label="Skin tone" list={SKINS} on={look.skin} set={(skin) => tone({ skin })} />}
    {part === 'hair' && <><div className="chips" role="group" aria-label="Hair style">{HAIR.map(([h, l]) => <button key={h} className={'chip ' + (p.hairStyle === h ? 'on' : '')} aria-pressed={p.hairStyle === h} onClick={() => { tap(); setProfile({ hairStyle: h }); }}>{l}</button>)}</div><Dots label="Hair colour" list={HAIRS} on={look.hair} set={(hair) => tone({ hair })} /></>}
    {part === 'face' && <>{p.body === 'male' && <div className="chips" role="group" aria-label="Facial hair">{FACE.map(([f, l]) => <button key={f} className={'chip ' + (p.facial === f ? 'on' : '')} aria-pressed={p.facial === f} onClick={() => { tap(); setProfile({ facial: f }); }}>{l}</button>)}</div>}<Dots label="Eye colour" list={EYES} on={look.eyes} set={(eyes) => tone({ eyes })} /></>}</div>;
}
