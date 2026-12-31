import { get } from './store';
let ac: AudioContext | null = null;
/** A small tap: vibration where the phone allows it, a soft pop when sounds are on. */
export function tap(kind: 'light' | 'good' | 'no' = 'light') {
  const s = get().settings;
  if (s.haptics) try { navigator.vibrate?.(kind === 'good' ? [12, 30, 18] : kind === 'no' ? 22 : 8); } catch { /* unsupported */ }
  if (!s.sounds) return;
  try { ac ??= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime, f = kind === 'good' ? 620 : kind === 'no' ? 210 : 420; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (kind === 'no' ? 0.7 : 1.5), t + 0.07); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.13); } catch { /* no audio */ }
}
