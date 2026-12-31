import { useId } from 'react';
/** Stylo: a well-dressed drop of ink with a tape-measure scarf. */
export default function Stylo({ pose = 'wave', className, size }: { pose?: 'wave' | 'think' | 'cheer' | 'snap'; className?: string; size?: number }) {
  const u = useId().replace(/[^a-zA-Z0-9]/g, '');
  return <svg viewBox="0 0 200 210" className={'stylo ' + pose + ' ' + (className ?? '')} style={size ? { width: size } : undefined} role="img" aria-label="Stylo">
    <defs>
      <radialGradient id={u + 'a'} cx=".36" cy=".34" r=".85"><stop offset="0" stopColor="#6fa0ff" /><stop offset=".42" stopColor="#2a55f5" /><stop offset=".8" stopColor="#1530b8" /><stop offset="1" stopColor="#0c1c78" /></radialGradient>
      <radialGradient id={u + 'r'} cx=".7" cy=".86" r=".5"><stop offset="0" stopColor="#46e0e6" stopOpacity=".75" /><stop offset="1" stopColor="#46e0e6" stopOpacity="0" /></radialGradient>
      <linearGradient id={u + 't'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e4ff6a" /><stop offset="1" stopColor="#a9d816" /></linearGradient>
    </defs>
    <ellipse cx="100" cy="200" rx="46" ry="7" fill="#0c1c78" opacity=".16" />
    <path d="M80 184q-2 14-14 14M120 184q2 14 14 14" stroke="#0c1c78" strokeWidth="9" strokeLinecap="round" fill="none" />
    <path className="arm-l" d={pose === 'cheer' ? 'M44 120Q22 104 20 82' : 'M46 128Q24 134 28 154'} stroke="#1530b8" strokeWidth="13" strokeLinecap="round" fill="none" />
    <path className="arm-r" d={pose === 'think' ? 'M154 134Q168 150 140 152' : 'M156 122Q180 108 180 84'} stroke="#1530b8" strokeWidth="13" strokeLinecap="round" fill="none" />
    <path d="M112 10Q92 18 98 38Q78 62 58 84Q38 106 40 134Q44 188 100 190T160 134Q162 104 134 78Q114 60 112 42Q104 28 122 20Q124 10 112 10Z" fill={`url(#${u}a)`} />
    <path d="M112 10Q92 18 98 38Q78 62 58 84Q38 106 40 134Q44 188 100 190T160 134Q162 104 134 78Q114 60 112 42Q104 28 122 20Q124 10 112 10Z" fill={`url(#${u}r)`} />
    <path d="M64 92Q52 108 52 124" stroke="#fff" strokeWidth="8" strokeLinecap="round" opacity=".6" fill="none" /><circle cx="74" cy="78" r="4.500" fill="#fff" opacity=".6" />
    <g><ellipse cx="80" cy="116" rx="17" ry="19" fill="#fff" /><ellipse cx="120" cy="116" rx="17" ry="19" fill="#fff" /><g className="pupils"><circle cx="84" cy="118" r="9.500" fill="#0b1230" /><circle cx="116" cy="118" r="9.500" fill="#0b1230" /><circle cx="87.500" cy="114" r="3.200" fill="#fff" /><circle cx="119.500" cy="114" r="3.200" fill="#fff" /></g>
      <path d="M62 108Q80 94 98 106L98 96Q80 88 62 98Z" fill="#1a3bd0" /><path d="M102 104Q120 92 138 104L139 95Q120 84 102 95Z" fill="#1a3bd0" />
      <path d="M64 93Q78 85 94 92M106 88Q122 78 137 88" stroke="#0b1a66" strokeWidth="5" strokeLinecap="round" fill="none" /></g>
    <path d={pose === 'think' ? 'M90 144Q102 140 112 145' : 'M82 139Q102 160 122 137Q118 158 101 158T82 139Z'} fill={pose === 'think' ? 'none' : '#0b1230'} stroke="#0b1230" strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round" />
    {pose !== 'think' && <path d="M93 154Q102 148 110 154Q102 160 93 154Z" fill="#f0705c" />}
    <path d="M46 158Q100 186 155 156L157 170Q100 200 48 172Z" fill={`url(#${u}t)`} /><path d="M118 172L134 166L146 196L128 202Z" fill="#b8e61e" />
    <path d="M58 164v7M68 168v10M78 171v7M88 173v10M98 174v7M108 173v10M118 171v7M138 163v9M148 160v7M127 176l7-2M130 183l11-3M133 190l7-2" stroke="#26340a" strokeWidth="2.200" strokeLinecap="round" />
    {pose === 'snap' && <g transform="translate(150 52) rotate(10)"><rect width="40" height="28" rx="6" fill="#0b1230" /><circle cx="20" cy="14" r="8" fill="#46e0e6" /><circle cx="20" cy="14" r="4" fill="#0b1230" /></g>}
  </svg>;
}
export const Logo = ({ className }: { className?: string }) => <span className={'logo ' + (className ?? '')}>DRIP<i>FIT</i></span>;
