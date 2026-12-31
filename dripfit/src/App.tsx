import { MotionConfig, motion } from 'motion/react';
import { CalendarDays, FlaskConical, Globe, House } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { levelOf, set, streak, useStore } from './lib/store';
import { Avatar, Toasts, openSheet, useRoute } from './ui/kit';
import { tap } from './lib/feel';
import Stylo, { Logo } from './art/Stylo';
import Home from './screens/Home';
import HowTo from './screens/HowTo';
import Onboarding from './screens/Onboarding';
import Planner from './screens/Planner';
import Scene from './screens/Scene';
import Sheets from './screens/Sheets';
import Studio from './screens/Studio';
import You from './screens/You';

function Nav({ page }: { page: string }) {
  const s = useStore(), items: [string, string, React.ReactNode][] = [['home', 'Home', <House />], ['studio', 'Studio', <FlaskConical />], ['planner', 'Planner', <CalendarDays />], ['scene', 'Scene', <Globe />], ['you', 'You', <span className="me"><Avatar size={28} /><b>{levelOf(s.points).n}</b><b>{streak(s.days).cur}</b></span>]];
  return <nav className="nav" aria-label="Main"><div className="brand"><Logo /></div>{items.map(([id, l, i]) => <a key={id} href={'#' + id} className={page === id ? 'on' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => tap()}>{page === id && <motion.i layoutId="nav" className="blob" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}{i}<span>{l}</span></a>)}<div className="side-extra"><Stylo /><button className="btn lime" onClick={() => openSheet('stylo')}>Ask Stylo</button></div></nav>;
}
export default function App() {
  const s = useStore(), { page: raw, tab } = useRoute(), page = ['home', 'studio', 'planner', 'scene', 'you'].includes(raw) ? raw : 'home', main = useRef<HTMLElement>(null);
  useEffect(() => { main.current?.scrollTo(0, 0); }, [page, tab]);
  return <MotionConfig reducedMotion="user">{!s.onboarded ? <Onboarding /> : !s.howto ? <HowTo onDone={() => set({ howto: true })} /> : <div className="shell"><Nav page={page} /><main key={page} ref={main} className={'page ' + (page === 'studio' && !['find', 'explore'].includes(tab) ? 'fixed' : '')}>{page === 'home' ? <Home tab={tab} /> : page === 'studio' ? <Studio tab={tab} /> : page === 'planner' ? <Planner /> : page === 'scene' ? <Scene tab={tab} /> : <You />}</main></div>}{s.onboarded && <Sheets />}<Toasts /></MotionConfig>;
}
