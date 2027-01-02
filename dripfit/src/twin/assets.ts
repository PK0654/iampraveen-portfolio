import { KINDS, shapeOf, type Kind } from '../data/taxonomy';
import { nameOf } from '../lib/color';
import type { Item } from '../lib/store';
import type { Read } from './photo';
type Sex = 'male' | 'female';
/**
 * Where 3D garments come from, most specific first:
 *   1. a file made for one garment (item.model, or registerItemModel), for example from a photo-to-3D service or an artist
 *   2. a file for a kind (EXTERNAL, or registerModel)
 *   3. the bundled set in public/twin/<sex>/<shape>.glb (made by tools/twin)
 * A file must be in metres, feet on y=0, facing +Z, in the Twin's pose, with a _MAT.x part id per primitive and optional build morphs.
 * Cloth works the same way: item.print is a tileable picture of this garment's fabric; without one, fabric is read from the owner's photo.
 */
export const EXTERNAL: Partial<Record<`${Sex}/${Kind}`, string>> = {};
export const registerModel = (sex: Sex, kind: Kind, url: string) => { EXTERNAL[`${sex}/${kind}`] = url; };
const OWN = new Map<string, string>();
export const registerItemModel = (itemId: string, url: string) => { OWN.set(itemId, url); };
const own = (i: Pick<Item, 'id' | 'model'>) => i.model ?? OWN.get(i.id);

/** Kinds with a 3D shape of their own. Everything else borrows the nearest shape and says so. */
const MESH: Kind[] = ['henley', 'cardigan', 'dhoti'];
const meshOf = (k: Kind): Kind => (MESH.includes(k) ? k : shapeOf(k));
export const hasModel = (k: Kind) => k !== 'other';
/** A suit and a kurta set are two garments in one piece. */
export type Worn = Item & { /** the kind it was before it was given a shape */ was: Kind };
export const wornAs = (i: Item): Worn[] => {
  if (!hasModel(i.kind) && !own(i)) return []; if (own(i)) return [{ ...i, was: i.kind }];
  if (i.kind === 'suit') return [{ ...i, kind: 'blazer', was: 'suit' }, { ...i, kind: 'trousers', was: 'suit' }]; if (i.kind === 'kurtaset') return [{ ...i, kind: 'kurta', was: 'kurtaset' }, { ...i, kind: 'trousers', pattern: 'plain', was: 'kurtaset' }];
  return [{ ...i, kind: meshOf(i.kind), was: i.kind }];
};
export const assetFor = (sex: Sex, i: Worn, shape = '') => own(i) ?? EXTERNAL[`${sex}/${i.was}`] ?? EXTERNAL[`${sex}/${i.kind}`] ?? `${['dress', 'skirt'].includes(i.kind) ? 'female' : sex}/${i.kind}${shape && '-' + shape}.glb`;
/** Shapes cut for the same kind, each its own draped model in public/twin/<sex>/<kind>-<name>.glb. */
const SHAPES: Partial<Record<Kind, string[]>> = { tee: ['long', 'loose'], shirt: ['short', 'loose'], jeans: ['straight', 'wide'], chinos: ['straight'], trousers: ['wide'] };
/** Picks the shape closest to the real piece: sleeves and leg width as measured in the photo, and looseness if the owner said so. */
export function tailor(i: Worn, r: Read | null): { item: Worn; shape: string } {
  let item = i, shape = ''; if (own(i)) return { item, shape };
  if (r?.kind === 'top') { const long = r.sleeve > 0.62; if (i.kind === 'camp' && long) item = { ...i, kind: 'shirt' }; else if (i.kind === 'tee' && long) shape = 'long'; else if (i.kind === 'shirt' && r.sleeve > 0.1 && !long) shape = 'short'; }
  if (r?.kind === 'legs') { if (i.kind === 'jeans') shape = r.cuff > 0.58 ? 'wide' : r.cuff > 0.47 ? 'straight' : ''; if (i.kind === 'chinos' && r.cuff > 0.47) shape = 'straight'; if (i.kind === 'trousers' && r.cuff > 0.56) shape = 'wide'; }
  if (i.cut === 'loose' && !shape) shape = i.kind === 'jeans' || i.kind === 'trousers' ? 'wide' : 'loose'; if (i.cut === 'loose' && i.kind === 'chinos') shape = 'straight'; if (i.cut === 'slim' && ['jeans', 'chinos', 'trousers'].includes(i.kind)) shape = '';
  return { item, shape: SHAPES[item.kind]?.includes(shape) ? shape : '' };
}
export const twinUrl = (p: string) => (/^(https?:|blob:|data:)/.test(p) ? p : new URL(`twin/${p}`, document.baseURI).href);

const a = (s: string) => (/s$/.test(s) && !/ss$/.test(s) ? s : (/^[aeiou]/.test(s) ? 'an ' : 'a ') + s);
/** What the Twin really shows for a piece. Said out loud, because a 3D stand-in is not the garment in the photo. */
export type Truth = { level: 'exact' | 'type' | 'near' | 'none'; text: string };
export function truth(i: Item, /** whether the photo's own cloth was laid on the model; undefined until that has been tried */ mapped?: boolean): Truth {
  if (own(i)) return { level: 'exact', text: 'its own 3D model' }; if (!hasModel(i.kind)) return { level: 'none', text: 'not shown, I have no 3D shape for it' };
  const kind = KINDS[i.kind][0].toLowerCase(), hue = nameOf(i.color).toLowerCase(), cloth = mapped ? '. Its colour, pattern and details come from your photo; the back is filled in from the front' : i.img && mapped === false ? `${i.pattern === 'plain' ? '' : ', with a patch of cloth from your photo'}. I couldn’t match the photo’s outline, so only the ${i.pattern === 'plain' ? 'colour is' : 'colour and pattern are'} yours` : i.pattern === 'plain' ? '' : i.pattern === 'graphic' ? (i.img ? ', graphic copied from your photo' : '') : i.img ? ', pattern sampled from your photo' : `, ${i.pattern}`, m = meshOf(i.kind), near = m !== i.kind && ['traditional', 'slippers', 'sweatshirt'].includes(i.kind);
  return near ? { level: 'near', text: `closest shape I have, ${a(KINDS[m][0].toLowerCase())}, in ${hue}${cloth}` } : { level: 'type', text: `${a('3D ' + kind).replace(/^an 3D/, 'a 3D')} in ${hue}${cloth}` };
}
