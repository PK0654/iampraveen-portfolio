import { MotionConfig, motion } from 'motion/react';
import { CalendarDays, Palette, Plus, Shirt, SunMedium } from 'lucide-react';
import { Suspense, lazy, useEffect, useRef } from 'react';
import { FLAGS } from './data/flags';
import { levelOf, set, useStore } from './lib/store';
import { Avatar, Toasts, openSheet, useRoute } from './ui/kit';
import { tap } from './lib/feel';
import Stylo, { Logo } from './art/Stylo';
import HowTo from './screens/HowTo';
import Onboarding from './screens/Onboarding';
import Planner from './screens/Planner';
import Sheets from './screens/Sheets';
import Studio from './screens/Studio';
import Today from './screens/Today';
import Wardrobe from './screens/Wardrobe';
import You from './screens/You';

/** Scene is built but switched off (see data/flags.ts). It is not in the bundle's first load and has no route while the flag is false. */
const Scene = lazy(() => import('./screens/Scene'));
/** Addresses from earlier versions keep working. */
const MOVED: Record<string, string> = { 'home-swipe': 'studio-swipe', 'home-fits': 'wardrobe-fits', 'home-wardrobe': 'wardrobe' };

function Nav({ page }: { page: string }) {
  const s = useStore(), items: [string, string, React.ReactNode][] = [['home', 'Today', <SunMedium />], ['wardrobe', 'Wardrobe', <Shirt />], ['studio', 'Studio', <Palette />], ['planner', 'Planner', <CalendarDays />]];
  const link = ([id, l, i]: (typeof items)[number]) => <a key={id} href={'#' + id} className={page === id ? 'on' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => tap()}>{page === id && <motion.i layoutId="nav" className="blob" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}{i}<span>{l}</span></a>;
  return <nav className="nav" aria-label="Main"><div className="brand"><Logo /></div>{link(items[0])}{link(items[1])}<button className="add" data-coach="add" aria-label="Add clothes" onClick={() => openSheet('add')}><span><Plus strokeWidth={2.6} /><b className="sideonly">Add clothes</b></span></button>{link(items[2])}{link(items[3])}
    <div className="side-extra"><button onClick={() => openSheet('stylo')}><Stylo />Ask Stylo</button><a href="#you" className={page === 'you' ? 'on' : ''} aria-current={page === 'you' ? 'page' : undefined}><Avatar size={32} />@{s.profile.handle || 'you'}</a></div></nav>;
}
const AppBar = ({ page }: { page: string }) => { const s = useStore(); return <header className="appbar"><Logo /><button className="askb press" onClick={() => openSheet('stylo')}><Stylo />Ask Stylo</button><a href="#you" className={'meb ' + (page === 'you' ? 'on' : '')} aria-label={`You, level ${levelOf(s.points).n}`} aria-current={page === 'you' ? 'page' : undefined} onClick={() => tap()}><Avatar size={34} /></a></header>; };
export default function App() {
  const s = useStore(), { page: raw, tab } = useRoute(), full = tab ? raw + '-' + tab : raw, pages = ['home', 'wardrobe', 'studio', 'planner', 'you', ...(FLAGS.scene ? ['scene'] : [])], page = pages.includes(raw) ? raw : 'home', main = useRef<HTMLElement>(null);
  useEffect(() => { if (MOVED[full]) location.replace('#' + MOVED[full]); else if (!pages.includes(raw)) location.replace('#home'); }, [full]);
  useEffect(() => { main.current?.scrollTo(0, 0); }, [page, tab]);
  return <MotionConfig reducedMotion="user">{!s.onboarded ? <Onboarding /> : !s.howto ? <HowTo onDone={() => set({ howto: true })} /> : <div className="shell"><AppBar page={page} /><Nav page={page} />
    <motion.main key={page} ref={main} className={'page ' + (page === 'studio' && !['find', 'explore', 'swipe'].includes(tab) ? 'fixed' : '')} initial={{ opacity: 0, clipPath: 'inset(0 0 0 6%)' }} animate={{ opacity: 1, clipPath: 'inset(0 0 0 0%)' }} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>{page === 'home' ? <Today /> : page === 'wardrobe' ? <Wardrobe tab={tab} /> : page === 'studio' ? <Studio tab={tab} /> : page === 'planner' ? <Planner /> : page === 'scene' ? <Suspense><Scene tab={tab} /></Suspense> : <You />}</motion.main></div>}{s.onboarded && <Sheets />}<Toasts /></MotionConfig>;
}
