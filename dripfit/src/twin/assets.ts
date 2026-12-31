import type { Kind } from '../data/taxonomy';
/**
 * Where 3D models come from. The bundled set lives in public/twin/<sex>/<kind>.glb (made by tools/twin).
 * To plug in better assets (scans, a designer's GLB, or an image-to-3D service), add them to EXTERNAL or call registerModel():
 * a file must be in metres, feet on y=0, facing +Z, in the Twin's pose, with a _MAT.x part id per primitive and optional build morphs.
 */
export const EXTERNAL: Partial<Record<`${'male' | 'female'}/${Kind}`, string>> = {};
export const registerModel = (sex: 'male' | 'female', kind: Kind, url: string) => { EXTERNAL[`${sex}/${kind}`] = url; };
const NONE: Kind[] = ['other'];
export const hasModel = (k: Kind) => !NONE.includes(k);
export const assetFor = (sex: 'male' | 'female', k: Kind) => EXTERNAL[`${sex}/${k}`] ?? `${['dress', 'skirt'].includes(k) ? 'female' : sex}/${k}.glb`;
export const twinUrl = (p: string) => (/^(https?:|blob:|data:)/.test(p) ? p : new URL(`twin/${p}`, document.baseURI).href);
