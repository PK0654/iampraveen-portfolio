/** The Drip Score, read off a tape measure. */
export default function Score({ v, big, label = 'Drip Score' }: { v: number; big?: boolean; label?: string }) {
  return <span className={'gauge ' + (big ? 'big' : '')} role="img" aria-label={v ? `${label} ${v} of 100` : 'No score yet'}><b>{v || '–'}</b><span className="tape"><i style={{ width: v + '%' }} /></span></span>;
}
