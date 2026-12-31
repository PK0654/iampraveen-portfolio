import { lab } from './color';
import type { Dna } from './store';
/** Classic seasonal colour rules on Lab values: hue angle for undertone, lightness for depth, skin/hair gap for contrast. */
export function readDna(skin: string, hair: string, eyes: string, from: Dna['from']): Dna {
  const [L, a, b] = lab(skin), H = (Math.atan2(b, a) * 180) / Math.PI, gap = Math.abs(L - lab(hair)[0]);
  const undertone = H > 58 ? 'Warm' : H < 47 ? 'Cool' : 'Neutral', depth = L > 70 ? 'Light' : L > 48 ? 'Medium' : 'Deep', contrast = gap > 48 ? 'High' : gap > 24 ? 'Medium' : 'Soft';
  const warm = undertone === 'Warm' || (undertone === 'Neutral' && H >= 52);
  const season = warm
    ? depth === 'Light' ? (contrast === 'High' ? 'bright-spring' : 'light-spring') : depth === 'Medium' ? (contrast === 'Soft' ? 'soft-autumn' : 'true-autumn') : 'deep-autumn'
    : depth === 'Light' ? (contrast === 'High' ? 'true-winter' : 'light-summer') : depth === 'Medium' ? (contrast === 'High' ? 'true-winter' : 'soft-summer') : 'deep-winter';
  return { season, undertone, depth, contrast, skin, hair, eyes, from };
}
export const SKINS = ['#f3d3bd', '#e8b996', '#d29c72', '#b57b4f', '#8d5a38', '#6b422a', '#472b1e'];
export const HAIRS = ['#17120f', '#3a2418', '#6b4426', '#a87642', '#d8b67a', '#8d8a88', '#7a2f1a'];
