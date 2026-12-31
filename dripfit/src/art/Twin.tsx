import { useId } from 'react';
import type { Item, State } from '../lib/store';
import { shade } from '../lib/color';
import { useImage } from '../lib/images';
import { GarmentShape } from './Garment';

const BUILD = { slim: 0.9, athletic: 1, regular: 1.02, broad: 1.1, big: 1.22 } as const;
const T = 'translate(10 66)', LEGS = 'translate(27.5 211.6) scale(1.18 1.27)';
function Photo({ it }: { it: Item }) {
  const u = useImage(it.img), box = ({ jackets: [22, 92, 176, 165], tops: [28, 94, 164, 152], kurtas: [22, 92, 176, 226], dresses: [30, 92, 160, 260], bottoms: [58, 218, 104, 262], shoes: [66, 466, 88, 44], hats: [80, 2, 60, 42], glasses: [90, 40, 40, 18], bags: [150, 236, 56, 66], watches: [26, 214, 16, 22], neckwear: [94, 98, 32, 100], belts: [74, 214, 72, 16], necklaces: [90, 92, 40, 40], bracelets: [176, 214, 18, 16] } as Record<string, number[]>)[it.cat];
  return u && box ? <image href={u} x={box[0]} y={box[1]} width={box[2]} height={box[3]} preserveAspectRatio={it.cat === 'bottoms' ? 'none' : 'xMidYMin meet'} /> : null;
}
/** The Twin: an illustrated double. It wears drawn pieces properly and shows photo pieces in position. Photoreal try-on needs an AI service. */
export default function Twin({ s, items = [], className, glow }: { s: Pick<State, 'profile' | 'dna'>; items?: Item[]; className?: string; glow?: boolean }) {
  const u = useId().replace(/[^a-zA-Z0-9]/g, ''), skin = s.dna?.skin ?? '#b57b4f', hair = s.dna?.hair ?? '#17120f', k = BUILD[s.profile.build], fem = s.profile.audience === 'women';
  const suit = '#eef1f8', sh = shade(skin, -0.16), f = (c: string) => items.find((i) => i.cat === c);
  const jacket = f('jackets');
  const wear = (it?: Item) => it && (it.img ? <Photo it={it} /> : <GarmentShape {...it} worn under={!!jacket && jacket.kind !== 'gilet' && it.cat !== 'jackets'} />);
  const hs = s.profile.hairStyle, shoe = f('shoes'), bag = f('bags'), bot = f('bottoms'), top = f('dresses') ?? f('tops') ?? f('kurtas'), arm = top ? skin : suit, body = f('dresses') || (top && bot) ? skin : suit;
  const topT = (it?: Item) => it && (it.img ? <Photo it={it} /> : <g transform={T}>{wear(it)}</g>);
  return <svg viewBox="0 0 220 524" className={'twin ' + (glow ? 'glow ' : '') + (className ?? '')} role="img" aria-label={items.length ? 'Your Twin wearing ' + items.map((i) => i.name).join(', ') : 'Your Twin'}>
    <defs><linearGradient id={u + 'b'} x1="0" x2="1"><stop offset="0" stopColor="#1e2a47" stopOpacity=".2" /><stop offset=".3" stopColor="#fff" stopOpacity=".5" /><stop offset=".7" stopColor="#fff" stopOpacity=".1" /><stop offset="1" stopColor="#1e2a47" stopOpacity=".22" /></linearGradient></defs>
    <ellipse cx="110" cy="506" rx="58" ry="9" fill="#1e2a47" opacity=".12" />
    <g transform={`translate(${110 - 110 * k} 0) scale(${k} 1)`}>
      {/* hands, legs, torso */}
      {[0, 1].map((i) => <g key={i} transform={i ? 'translate(220 0) scale(-1 1)' : undefined}>
        <path d="M34 226Q28 240 32 252Q36 262 42 256Q47 246 47 230Z" fill={skin} />
        <path d="M74 106Q58 108 52 128L33 226Q40 232 48 230L70 164Z" fill={arm} /><path d="M74 106Q58 108 52 128L33 226Q40 232 48 230L70 164Z" fill={`url(#${u}b)`} />
        {!shoe && <path d="M80 472Q74 492 78 500Q88 506 98 500Q100 488 98 472Z" fill={skin} />}
      </g>)}
      {[body, `url(#${u}b)`].map((p) => <path key={p} d={(fem ? 'M74 106Q110 92 146 106Q142 150 138 182Q150 222 146 262' : 'M72 106Q110 92 148 106Q148 160 142 200Q147 232 144 262') + 'L140 350L138 476Q130 482 122 476L114 350L110 266L106 350L98 476Q90 482 82 476L80 350L' + (fem ? '74 262Q70 222 82 182Q78 150 74 106Z' : '76 262Q73 232 78 200Q72 160 72 106Z')} fill={p} />)}
      {bot && (bot.img ? <Photo it={bot} /> : <g transform={LEGS}>{wear(bot)}</g>)}
      {shoe && (shoe.img ? <Photo it={shoe} /> : [0, 1].map((i) => { const c = shoe.color, hi = ['boots', 'hightops'].includes(shoe.kind) && bot?.kind === 'shorts', sole = ['sneakers', 'hightops'].includes(shoe.kind) ? '#fbfbf8' : shade(c, -0.55); return <g key={i} transform={i ? 'translate(220 0) scale(-1 1)' : undefined}><path d={`M79 ${hi ? 448 : 470}Q88 ${hi ? 444 : 466} 98 ${hi ? 448 : 470}L103 494Q102 504 88 505Q73 504 73 494Z`} fill={c} stroke={shade(c, -0.4)} strokeWidth=".8" /><path d="M72 495Q88 502 104 495L104 501Q100 508 88 508T72 501Z" fill={sole} stroke="#0003" strokeWidth=".6" /><path d="M83 478H95M82 484H96" stroke={shade(c, 0.5)} strokeWidth="1.6" strokeLinecap="round" /></g>; }))}
      {f('belts') && <path d="M74 224Q110 232 146 224L146 233Q110 241 74 233Z" fill={f('belts')!.color} />}
      {/* neck sits behind collars */}
      <path d="M98 74H122V98Q122 108 110 110Q98 108 98 98Z" fill={sh} />
      {topT(f('dresses'))}{topT(f('tops') ?? f('kurtas'))}
      {f('necklaces') && (f('necklaces')!.img ? <Photo it={f('necklaces')!} /> : <path d="M95 100Q110 136 125 100" fill="none" stroke={f('necklaces')!.color} strokeWidth="2.4" />)}
      {f('neckwear') && (f('neckwear')!.img ? <Photo it={f('neckwear')!} /> : f('neckwear')!.kind === 'tie' ? <g transform="translate(96.5 100) scale(.39 .56)">{wear(f('neckwear'))}</g> : <g transform="translate(77 88) scale(.6 .62)">{wear(f('neckwear'))}</g>)}
      {topT(f('jackets'))}
      {f('watches') && <><path d="M34 220L48 224" stroke={f('watches')!.color2 ?? '#3d4046'} strokeWidth="7" /><circle cx="41" cy="222" r="5.4" fill={f('watches')!.img ? '#fff' : f('watches')!.color} stroke="#b9bec6" strokeWidth="2" /></>}
      {f('bracelets') && <path d="M172 226L187 221" stroke={f('bracelets')!.color} strokeWidth="5" strokeDasharray="1 4.5" strokeLinecap="round" />}
      {bag && (bag.img ? <Photo it={bag} /> : <g transform="translate(152 238) scale(.4)">{wear(bag)}</g>)}
    </g>
    {/* head */}
    {(hs === 'long' || hs === 'bun') && <path d={hs === 'long' ? 'M80 50Q78 10 110 10T140 50L144 104Q132 112 126 96H94Q88 112 76 104Z' : 'M98 14a12 11 0 1 1 24 0z'} fill={hair} />}
    <path d="M85 50Q80 48 81 57T88 66ZM135 50Q140 48 139 57T132 66Z" fill={sh} />
    <path d="M86 44Q86 18 110 18T134 44V60Q132 82 110 86Q88 82 86 60Z" fill={skin} />
    {s.profile.beard && <path d="M86 56Q90 64 98 65Q110 61 122 65Q130 64 134 56V62Q132 86 110 90Q88 86 86 62ZM103 71Q110 74 117 71Q114 69 110 69.6T103 71Z" fillRule="evenodd" fill={hair} opacity=".93" />}
    <path d="M94 47Q99 44 104 47M116 47Q121 44 126 47" stroke={hair} strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <ellipse cx="99.5" cy="53.5" rx="2.2" ry="2.6" fill="#1a1512" /><ellipse cx="120.5" cy="53.5" rx="2.2" ry="2.6" fill="#1a1512" />
    <path d="M110 53L108 62.5Q110 64 112.500 63" stroke={sh} strokeWidth="1.8" fill="none" strokeLinecap="round" /><path d="M103.500 71.500Q110 76 116.500 71.500" stroke={shade(skin, -0.42)} strokeWidth="2" fill="none" strokeLinecap="round" />
    {hs !== 'none' && !f('hats') && <path d={hs === 'curly' ? 'M84 46Q76 34 86 26Q84 12 98 13Q106 3 117 10Q132 7 134 21Q145 29 136 46Q134 34 126 33Q118 36 112 31Q102 37 94 33Q87 36 84 46Z' : 'M85 46Q80 12 110 11T135 46Q133 33 127 30Q110 34 95 27Q87 33 85 46Z'} fill={hair} />}
    {f('glasses') && (f('glasses')!.img ? <Photo it={f('glasses')!} /> : <g transform="translate(87.500 44.500) scale(.25 .27)">{wear(f('glasses'))}</g>)}
    {f('hats') && (f('hats')!.img ? <Photo it={f('hats')!} /> : <g transform={f('hats')!.kind === 'beanie' ? 'translate(80 -2) scale(.4 .36)' : 'translate(76 2) scale(.4 .38)'}>{wear(f('hats'))}</g>)}
  </svg>;
}
