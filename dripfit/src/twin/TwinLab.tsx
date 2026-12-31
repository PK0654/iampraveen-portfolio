import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { HAIRS, SKINS } from '../lib/dna';
import { tap } from '../lib/feel';
import { itemsOf } from '../ui/kit';
import { setProfile, useStore, type Build, type Item, type State } from '../lib/store';
import { BASE_CM, BODY_SLIDERS, FACES, FACE_SLIDERS, HEIGHTS, type Shape } from './shape';
import Twin3D, { TwinShot, lookOf } from './Twin3D';

export const BUILDS: [Build, string][] = [['slim', 'Slim'], ['athletic', 'Athletic'], ['regular', 'Regular'], ['broad', 'Broad'], ['big', 'Plus size']];
const HAIR: Record<State['profile']['body'], [string, string][]> = {
  male: [['short', 'Side part'], ['crop', 'Crop'], ['quiff', 'Quiff'], ['wavy', 'Wavy'], ['curly', 'Curly'], ['bun', 'Man bun'], ['long', 'Long'], ['none', 'Shaved']],
  female: [['long', 'Long'], ['bob', 'Bob'], ['bun', 'Low bun'], ['wavy', 'Short wavy'], ['curly', 'Curly'], ['short', 'Pixie'], ['none', 'Shaved']],
};
const FACE: [State['profile']['facial'], string][] = [['none', 'Clean'], ['stubble', 'Stubble'], ['trim', 'Short beard'], ['beard', 'Full beard'], ['moustache', 'Moustache']];
const EYES = ['#3b2417', '#6b4423', '#7a7a3c', '#4f7a5a', '#4d7ea8', '#7d8791'];
export const feet = (cm: number) => { const n = Math.round(cm / 2.54); return `${Math.floor(n / 12)}′${n % 12}″`; };
/** A slider that moves the Twin while it is dragged, and saves once the finger stops. */
function Slide({ label, lo, hi, value, min = -1, max = 1, step = 0.05, say, set }: { label: string; lo: string; hi: string; value: number; min?: number; max?: number; step?: number; say?: (v: number) => string; set: (v: number) => void }) {
  const [v, setV] = useState(value), t = useRef<number>(0), push = useRef(set); push.current = set; useEffect(() => setV(value), [value]); useEffect(() => () => clearTimeout(t.current), []);
  return <label className="slide"><span><b>{label}</b>{say && <em>{say(v)}</em>}</span><input type="range" min={min} max={max} step={step} value={v} aria-valuetext={say ? say(v) : v === 0 ? 'As drawn' : `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? lo : hi}`} onChange={(e) => { const n = +e.target.value; setV(n); clearTimeout(t.current); t.current = window.setTimeout(() => push.current(n), 60); }} /><small><i>{lo}</i><i>{hi}</i></small></label>;
}
type Part = 'body' | 'skin' | 'hair' | 'face';
/** Change the Twin's body and appearance while looking at the real model. */
export default function TwinLab({ items }: { items?: Item[] }) {
  const s = useStore(), p = s.profile, [part, setPart] = useState<Part>('body'), look = lookOf(s), wear = items ?? (s.outfits[0] ? itemsOf(s.outfits[0], s.items) : []), sex = p.body, tall = p.shape.height ?? BASE_CM[sex].normal, bend = (x: Partial<Shape>) => setProfile({ shape: { ...p.shape, ...x } }), wipe = (keys: (keyof Shape)[]) => { tap(); const n = { ...p.shape }; keys.forEach((k) => delete n[k]); setProfile({ shape: n }); }, set = (keys: [keyof Shape, ...string[]][]) => keys.some(([k]) => p.shape[k]), tone = (t: NonNullable<State['profile']['tone']>) => { tap(); setProfile({ tone: { ...p.tone, ...t } }); };
  const Dots = ({ list, on, set, label }: { list: string[]; on: string; set: (c: string) => void; label: string }) => <div className="dotpick" role="group" aria-label={label}>{(list.includes(on) ? list : [on, ...list]).map((c, i) => <button key={c} aria-label={`${label} ${i + 1}`} aria-pressed={on === c} className={on === c ? 'on' : ''} style={{ background: c }} onClick={() => set(c)} />)}</div>;
  return <div className="twinlab"><div className="floor"><Twin3D items={wear} focus={part === 'body' ? undefined : 'face'} /></div>
    <div className="seg" role="tablist" aria-label="What to change">{([['body', 'Body'], ['skin', 'Skin'], ['hair', 'Hair'], ['face', 'Face']] as [Part, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={part === k} onClick={() => { tap(); setPart(k); }}>{part === k && <i className="blob" />}<span>{l}</span></button>)}</div>
    {part === 'body' && <><div className="chips" role="group" aria-label="Body">{([['male', 'Male body'], ['female', 'Female body']] as const).map(([b, l]) => <button key={b} className={'chip ' + (p.body === b ? 'on' : '')} aria-pressed={p.body === b} onClick={() => { tap(); setProfile({ body: b, hairStyle: HAIR[b].some(([h]) => h === p.hairStyle) ? p.hairStyle : HAIR[b][0][0], ...(b === 'female' ? { facial: 'none' } : {}) }); }}>{l}</button>)}</div>
      <div className="builds">{BUILDS.map(([b, l]) => <button key={b} className={p.build === b ? 'on' : ''} aria-pressed={p.build === b} onClick={() => { tap(); setProfile({ build: b }); }}><TwinShot w={70} h={118} who={{ ...s, profile: { ...p, build: b } }} alt="" />{l}</button>)}</div>
      <div className="slides"><Slide label="Height" lo={`${HEIGHTS.min} cm`} hi={`${HEIGHTS.max} cm`} min={HEIGHTS.min} max={HEIGHTS.max} step={1} value={tall} say={(v) => `${v} cm, ${feet(v)}`} set={(height) => bend({ height })} />
        {BODY_SLIDERS.map(([k, l, lo, hi]) => <Slide key={k} label={l} lo={lo} hi={hi} value={p.shape[k] ?? 0} set={(n) => bend({ [k]: n })} />)}</div>
      {(set(BODY_SLIDERS) || p.shape.height) && <button className="btn line sm" style={{ justifySelf: 'start' }} onClick={() => wipe(['height', ...BODY_SLIDERS.map(([k]) => k)])}><RotateCcw />Reset proportions</button>}</>}
    {part === 'skin' && <Dots label="Skin tone" list={SKINS} on={look.skin} set={(skin) => tone({ skin })} />}
    {part === 'hair' && <><div className="chips" role="group" aria-label="Hair style">{HAIR[sex].map(([h, l]) => <button key={h} className={'chip ' + (p.hairStyle === h ? 'on' : '')} aria-pressed={p.hairStyle === h} onClick={() => { tap(); setProfile({ hairStyle: h }); }}>{l}</button>)}</div><Dots label="Hair colour" list={HAIRS} on={look.hair} set={(hair) => tone({ hair })} /></>}
    {part === 'face' && <><div className="builds faces" role="group" aria-label="Face shape">{FACES.map(([f, l]) => <button key={f} className={p.face === f ? 'on' : ''} aria-pressed={p.face === f} onClick={() => { tap(); setProfile({ face: f }); }}><TwinShot w={70} h={88} zoom={5.4} who={{ ...s, profile: { ...p, face: f } }} alt="" />{l}</button>)}</div>
      {p.body === 'male' && <div className="chips" role="group" aria-label="Facial hair">{FACE.map(([f, l]) => <button key={f} className={'chip ' + (p.facial === f ? 'on' : '')} aria-pressed={p.facial === f} onClick={() => { tap(); setProfile({ facial: f }); }}>{l}</button>)}</div>}<Dots label="Eye colour" list={EYES} on={look.eyes} set={(eyes) => tone({ eyes })} />
      <div className="slides">{FACE_SLIDERS.map(([k, l, lo, hi]) => <Slide key={k} label={l} lo={lo} hi={hi} value={p.shape[k] ?? 0} set={(n) => bend({ [k]: n })} />)}</div>
      {set(FACE_SLIDERS) && <button className="btn line sm" style={{ justifySelf: 'start' }} onClick={() => wipe(FACE_SLIDERS.map(([k]) => k))}><RotateCcw />Reset face</button>}</>}</div>;
}
