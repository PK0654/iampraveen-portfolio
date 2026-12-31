/** Stylo's mark: a tailor's tape, coiled, with the end pulled out. A tool rather than a character. */
export default function Stylo({ pose = 'wave', className, size }: { pose?: 'wave' | 'think' | 'cheer' | 'snap'; className?: string; size?: number }) {
  const end = { wave: 150, think: 108, cheer: 196, snap: 170 }[pose], ticks = Math.floor((end - 66) / 7);
  return <svg viewBox={`4 2 ${end + 6} 108`} className={'stylo ' + pose + ' ' + (className ?? '')} style={size ? { width: size } : undefined} role="img" aria-label="Stylo">
    <g className="pull"><path d={`M58 78H${end}V104H58Z`} fill="#ffc81f" /><path d={Array.from({ length: ticks }, (_, i) => `M${72 + i * 7} 104v${i % 5 === 4 ? -15 : -8}`).join('')} stroke="#14161a" strokeWidth="2.2" /><path d={`M${end - 1} 74h7v34h-7Z`} fill="#8f97a3" /></g>
    <circle cx="60" cy="56" r="50" fill="#14161a" /><g className="coil"><circle cx="60" cy="56" r="42" fill="#ffc81f" /><path d="M60 56m-3 0a3 3 0 1 1 7 2a10 10 0 1 1 -18 -6a18 18 0 1 1 30 18a26 26 0 1 1 -8 -40" fill="none" stroke="#14161a" strokeWidth="2.6" strokeLinecap="round" /><path d={Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * 6.2832, r = i % 7 ? 37 : 33; return `M${(60 + 42 * Math.cos(a)).toFixed(1)} ${(56 + 42 * Math.sin(a)).toFixed(1)}L${(60 + r * Math.cos(a)).toFixed(1)} ${(56 + r * Math.sin(a)).toFixed(1)}`; }).join('')} stroke="#14161a" strokeWidth="2" /></g>
    <circle cx="60" cy="56" r="8" fill="#14161a" /><circle cx="60" cy="56" r="3" fill="#ffc81f" />
  </svg>;
}
export const Logo = ({ className }: { className?: string }) => <span className={'logo ' + (className ?? '')} aria-label="DRIPFIT" role="img">DRIPFIT</span>;
