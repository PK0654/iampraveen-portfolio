import { LIFESTYLES, OCCASIONS } from '../data/taxonomy';
import { tap } from '../lib/feel';
import { setProfile, useStore } from '../lib/store';

/** Everyday lifestyle: one main answer, any number of others. `lead` also lines up the occasions, for first-time setup. */
export default function Life({ lead }: { lead?: boolean }) {
  const p = useStore().profile, main = LIFESTYLES.find((l) => l.id === p.lifestyle);
  const save = (id: string, too: string[]) => { tap(); const l = LIFESTYLES.find((x) => x.id === id)!, want = new Set([...l.occasions, ...too.map((t) => LIFESTYLES.find((x) => x.id === t)!.occasions[0])]); setProfile({ lifestyle: id, lifestyleToo: too, ...(lead ? { occasions: OCCASIONS.map((o) => o.id).filter((o) => want.has(o)) } : {}) }); };
  return <div className="stack"><div className="lifes" role="radiogroup" aria-label="Main lifestyle">{LIFESTYLES.map((l) => <button key={l.id} type="button" role="radio" aria-checked={p.lifestyle === l.id} className={p.lifestyle === l.id ? 'on' : ''} onClick={() => save(l.id, p.lifestyleToo.filter((x) => x !== l.id))}><i /><span><strong>{l.label}</strong><small>{l.line}</small></span></button>)}</div>
    {(p.lifestyle === 'other' || p.lifestyleToo.includes('other')) && <label className="field">In your own words (optional)<input value={p.lifestyleNote} maxLength={60} placeholder="Chef, on my feet all day" onChange={(e) => setProfile({ lifestyleNote: e.target.value })} /></label>}
    {main && <div className="field" role="group" aria-label="Other lifestyles">Part of your week too? (optional)<div className="chips">{LIFESTYLES.filter((l) => l.id !== main.id).map((l) => { const on = p.lifestyleToo.includes(l.id); return <button key={l.id} type="button" className={'chip ' + (on ? 'on' : '')} aria-pressed={on} onClick={() => save(main.id, on ? p.lifestyleToo.filter((x) => x !== l.id) : [...p.lifestyleToo, l.id])}>{l.label}</button>; })}</div></div>}</div>;
}
