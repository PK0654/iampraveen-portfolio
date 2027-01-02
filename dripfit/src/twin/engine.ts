/** The 3D Twin. One WebGL renderer is shared by every view; each view is a plain canvas the result is copied into, so many can exist at once. */
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Build, Item } from '../lib/store';
import { shade } from '../lib/color';
import { cloth, eye, fabricFile, hair, skin, type Part, type Reveal, type Sway } from './materials';
import { shapeKey, warp, type Marks, type Shape } from './shape';
import { assetFor, tailor, twinUrl, wornAs, type Worn } from './assets';
import { graphicOf, photoOf, printOf, swatchOf } from './swatch';
import type { Read } from './photo';

export type Look = { sex: 'male' | 'female'; build: Build; skin: string; hair: string; eyes: string; hairStyle: string; beard: string; face: string; shape: Shape; items: Item[] };
type Prim = { base: Float32Array; morph: Record<string, Float32Array>; index: ArrayLike<number>; uv: T.BufferAttribute; mat: T.BufferAttribute; part: Part; ids?: Uint16Array; aM?: T.BufferAttribute; face?: T.BufferAttribute; /** where each point sits on the flat garment, see panels() in tools/twin/garments.py */ aA?: T.BufferAttribute; aB?: T.BufferAttribute };
/** Sizes of the model in metres, to hold against the photo. */
type Size = { kind: 'top'; hem: number; pit: number; top: number; chest: number; sleeve: number } | { kind: 'legs'; hem: number; crotch: number; top: number; waist: number; cuff: number };
type Model = { prims: Prim[]; covers?: Uint8Array; extras: Record<string, unknown> };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), files = new Map<string, Promise<Model>>(), geos = new Map<string, T.BufferGeometry[]>();

const floats = (a: T.BufferAttribute | T.InterleavedBufferAttribute, k = 1) => { const o = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { o[i * 3] = a.getX(i) * k; o[i * 3 + 1] = a.getY(i) * k; o[i * 3 + 2] = a.getZ(i) * k; } return o; };
const plain = (a: T.BufferAttribute | T.InterleavedBufferAttribute, n: number) => { const o = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) o[i * n + j] = a.getComponent(i, j); return new T.BufferAttribute(o, n); };
function load(path: string): Promise<Model> {
  let p = files.get(path);
  if (!p) {
    p = loader.loadAsync(twinUrl(path)).then((g) => {
      const prims: Prim[] = []; let extras: Record<string, unknown> = {}; g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => {
        const m = o as T.Mesh; if (!m.isMesh) return; extras = { ...extras, ...m.userData, ...m.parent?.userData };
        const e = m.matrixWorld.elements, k = e[0], base = floats(m.geometry.attributes.position as T.BufferAttribute, k); for (let i = 0; i < base.length; i++) base[i] += e[12 + (i % 3)];
        const names = (extras.targetNames as string[]) ?? Object.keys(m.morphTargetDictionary ?? {}), morph: Record<string, Float32Array> = {}; (m.geometry.morphAttributes.position ?? []).forEach((a, i) => { morph[names[i] ?? i] = floats(a as T.BufferAttribute, k); });
        const mat = plain(m.geometry.attributes._mat as T.BufferAttribute, 4), isBody = path.endsWith('body.glb');
        const aM = isBody || path.includes('/hair-') ? undefined : new T.BufferAttribute(Float32Array.from({ length: mat.count * 4 }, (_, i) => (i % 4 === 3 ? (Math.round(mat.getX(i >> 2) * 255) & 31) / 31 : mat.getComponent(i >> 2, 1 + (i % 4)))), 4), f1 = m.geometry.attributes.uv1 as T.BufferAttribute | undefined;
        const A = m.geometry.attributes._pa as T.BufferAttribute | undefined, B = m.geometry.attributes._pb as T.BufferAttribute | undefined;
        prims.push({ aA: A && plain(A, 4), aB: B && plain(B, 3), aM, face: f1 ? plain(f1, 2) : undefined, base, morph, index: m.geometry.index!.array, uv: plain(m.geometry.attributes.uv as T.BufferAttribute, 2), mat, part: (Math.round(mat.getX(0) * 255) >> 5) as Part, ids: isBody && !prims.length ? Uint16Array.from({ length: mat.count }, (_, i) => Math.round(mat.getX(i) * 255) + 256 * Math.round(mat.getY(i) * 255)) : undefined });
      });
      const c = extras.covers as string | undefined; return { prims, extras, covers: c ? Uint8Array.from(atob(c), (x) => x.charCodeAt(0)) : undefined };
    });
    p.catch(() => files.delete(path)); files.set(path, p);
  }
  return p;
}
/** Stands in for a skin texture that did not arrive: the painted skin underneath shows instead. */
const clear = () => { const t = new T.DataTexture(new Uint8Array([128, 128, 255, 0]), 1, 1); t.needsUpdate = true; return t; };
/** The shapes a look mixes: its build, its face and the face sliders. */
const mixOf = (l: Look, under: boolean): [string, number][] => { const o: [string, number][] = [[l.build, 1]]; if (l.face !== 'a') o.push(['face-' + l.face, 1]); for (const k of ['nose', 'lips', 'jaw', 'eyesize'] as const) if (l.shape[k]) o.push([k, l.shape[k]!]); if (under) o.push(['under', 1]); return o; };
const blend = (p: Prim, mix: [string, number][]) => { const v = p.base.slice(); for (const [n, w] of mix) { const a = p.morph[n]; if (a) for (let i = 0; i < v.length; i++) v[i] += a[i] * w; } return v; };
/** Pieces with no lower sleeve stay put when the arms swing out. */
const STILL = /\/(dress|skirt|tee|tee-loose|shirt-short|tank|polo|camp|gilet|(jeans|chinos|trousers|cargos|joggers|shorts|dhoti)(-\w+)?)\.glb$/;
/** How much longer or shorter the real piece is than the model, going by its photo. Kept within what the drape can take. */
const lengthOf = (r: Read | null | undefined, s: Size | undefined) => { if (!r || !s || r.kind !== s.kind) return 1; if (s.kind === 'top') return Math.round(Math.min(1.14, Math.max(0.86, (r.length * s.chest - (s.top - s.pit)) / (s.pit - s.hem))) * 50) / 50;
  // full-length trousers are bought to fit the leg, so only a clearly cropped pair is shortened
  const l = r as { length: number; crotch: number; top: number; w: number }, k = (l.length + (l.crotch - l.top) / l.w) / ((s.top - s.hem) / s.waist); return k > 0.84 ? 1 : Math.round(Math.max(0.6, 1 - (1 - k) * 1.3) * 50) / 50; };
/** Fit a model to a person (and tuck it under a jacket). Done once on the CPU, then cached. */
function fit(path: string, m: Model, l: Look, k: Marks, under: boolean, long = 1) {
  const mix = mixOf(l, under), shape = STILL.test(path) ? { ...l.shape, arms: 0 } : l.shape, key = `${path}|${l.sex}|${mix.join()}|${shapeKey(l.shape)}|${long}`; let g = geos.get(key); if (g) return g;
  g = m.prims.map((p) => { const q = blend(p, mix), z = m.extras.size as Size | undefined; if (z && long !== 1) { const y0 = z.kind === 'top' ? z.pit : z.crotch; for (let i = 1; i < q.length; i += 3) if (q[i] < y0) q[i] = y0 + (q[i] - y0) * long; } const v = warp(q, shape, k, l.sex), o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(v, 3)); o.setAttribute('uv', p.uv); if (p.aM) o.setAttribute('aM', p.aM); if (p.aA) { o.setAttribute('aA', p.aA); o.setAttribute('aB', p.aB!); } if (p.face) o.setAttribute('aFace', p.face); o.setIndex(new T.BufferAttribute(p.index as Uint16Array, 1)); o.computeVertexNormals(); weld(o); return o; });
  if (geos.size > 50) { const k = geos.keys().next().value!; geos.get(k)!.forEach((x) => x.dispose()); geos.delete(k); } geos.set(key, g); return g;
}
/** Hair grows from the scalp: every strand follows the point of the head it is rooted in, whatever the face or build. */
const roots = new Map<string, Uint16Array>();
function groom(path: string, m: Model, body: Prim, l: Look, k: Marks) {
  const p = m.prims[0], K = (m.extras.steps as number) * 2, n = p.base.length / 3 / K, mix = mixOf(l, false).filter(([x]) => body.morph[x]); let at = roots.get(path);
  if (!at) { at = new Uint16Array(n); const hd: number[] = []; for (let i = 0; i < body.base.length / 3; i++) if (body.base[i * 3 + 1] > k.neck - 0.06) hd.push(i); for (let s = 0; s < n; s++) { const o = s * K * 3, x = p.base[o], y = p.base[o + 1], z = p.base[o + 2]; let b = 9, w = 0; for (const i of hd) { const d = (body.base[i * 3] - x) ** 2 + (body.base[i * 3 + 1] - y) ** 2 + (body.base[i * 3 + 2] - z) ** 2; if (d < b) { b = d; w = i; } } at[s] = w; } roots.set(path, at); }
  const v = p.base.slice(); for (let s = 0; s < n; s++) for (let c = 0; c < 3; c++) { let d = 0; for (const [x, w] of mix) d += body.morph[x][at[s] * 3 + c] * w; if (d) for (let j = 0; j < K; j++) v[(s * K + j) * 3 + c] += d; }
  warp(v, l.shape, k, l.sex); const g = new T.BufferGeometry(), N = p.mat.count, nn = new Float32Array(N * 3), ax = new Float32Array(N), t = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { nn[i * 3] = p.mat.getX(i) * 2 - 1; nn[i * 3 + 1] = p.mat.getY(i) * 2 - 1; nn[i * 3 + 2] = p.mat.getZ(i) * 2 - 1; ax[i] = i & 1; const s = i % K, a = i - (s > 1 ? 2 : 0), b = i + (s < K - 2 ? 2 : 0), x = v[b * 3] - v[a * 3], y = v[b * 3 + 1] - v[a * 3 + 1], z = v[b * 3 + 2] - v[a * 3 + 2], q = Math.hypot(x, y, z) || 1; t[i * 3] = x / q; t[i * 3 + 1] = y / q; t[i * 3 + 2] = z / q; }
  g.setAttribute('position', new T.BufferAttribute(v, 3)); g.setAttribute('normal', new T.BufferAttribute(nn, 3)); g.setAttribute('uv', p.uv); g.setAttribute('aX', new T.BufferAttribute(ax, 1)); g.setAttribute('aT', new T.BufferAttribute(t, 3)); g.setIndex(new T.BufferAttribute(p.index as Uint32Array, 1)); return g;
}
/** Average normals where texture seams split a vertex, so no line shows. */
function weld(g: T.BufferGeometry) {
  const p = g.attributes.position as T.BufferAttribute, n = g.attributes.normal as T.BufferAttribute, at = new Map<string, number[]>();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 8e3)},${Math.round(p.getY(i) * 8e3)},${Math.round(p.getZ(i) * 8e3)}`, l = at.get(k); if (l) l.push(i); else at.set(k, [i]); }
  for (const l of at.values()) if (l.length > 1) { const a = l.map((i) => new T.Vector3().fromBufferAttribute(n, i)); l.forEach((i, x) => { const s = new T.Vector3(); a.forEach((v) => { if (v.dot(a[x]) > 0.5) s.add(v); }); s.normalize(); n.setXYZ(i, s.x, s.y, s.z); }); }
}
/** Hands rest close to the hips, so they are lifted with the clothes: a jacket never swallows a hand. */
const handSets = new WeakMap<Float32Array, T.BufferAttribute>();
function handsOf(v: Float32Array, index: ArrayLike<number>) {
  let a = handSets.get(v); if (a) return a; const n = v.length / 3, o = new Float32Array(n), near: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < index.length; i += 3) for (let j = 0; j < 3; j++) near[index[i + j]].push(index[i + ((j + 1) % 3)], index[i + ((j + 2) % 3)]);
  // texture seams split vertices, so join the ones that share a place
  const at = new Map<string, number>(); for (let i = 0; i < n; i++) { const k = `${Math.round(v[i * 3] * 4e3)},${Math.round(v[i * 3 + 1] * 4e3)},${Math.round(v[i * 3 + 2] * 4e3)}`, j = at.get(k); if (j === undefined) at.set(k, i); else { near[i].push(j); near[j].push(i); } }
  for (const side of [1, -1]) { let tip = -1; for (let i = 0; i < n; i++) if (v[i * 3 + 1] > 0.55 && v[i * 3 + 1] < 0.95 && (tip < 0 || v[i * 3] * side > v[tip * 3] * side)) tip = i; const todo = [tip]; let low = v[tip * 3 + 1]; o[tip] = 1; for (let k = 0; k < todo.length; k++) for (const j of near[todo[k]]) if (!o[j] && v[j * 3 + 1] < v[tip * 3 + 1] + 0.1) { o[j] = 1; low = Math.min(low, v[j * 3 + 1]); todo.push(j); } for (const j of todo) if (v[j * 3 + 1] > low + 0.17) o[j] = 0; }
  a = new T.BufferAttribute(o, 1); handSets.set(v, a); return a;
}
/** A photographer's studio: a big soft key at the front left, a wide weaker fill, two tall strips behind for the edges, and a pale floor that bounces light back up. */
function studio() {
  const s = new T.Scene(), room = new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying float y;void main(){y=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;void main(){vec3 c=mix(vec3(.44,.42,.40),vec3(.30,.31,.33),smoothstep(-.5,.1,y));c=mix(c,vec3(.52,.53,.55),smoothstep(.2,1.,y));gl_FragColor=vec4(c,1.);}' })); s.add(room);
  const box = (x: number, y: number, z: number, w: number, h: number, k: number, c: string) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  box(4.2, 3.4, 5, 4.4, 4.4, 7, '#fff4ea'); box(-6, 1.2, 4, 5, 5.5, 1.5, '#eef3ff'); box(-5, 2.4, -5, 1.6, 6, 6, '#f4f7ff'); box(5.4, 2.4, -4.6, 1.4, 6, 4.5, '#fff6ee'); box(0, 8, 0.5, 5, 4, 2.6, '#ffffff'); return s;
}
let R: T.WebGLRenderer | null = null, env: T.Texture | null = null, dead = false; const tex = new Map<string, Promise<T.Texture>>();
export const canRender = () => { if (dead) return false; if (R) return true; try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; } };
function renderer() {
  if (R) return R;
  R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); R.toneMapping = T.CustomToneMapping; R.toneMappingExposure = 1; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.setPixelRatio(1);
  const pm = new T.PMREMGenerator(R), st = studio(); env = pm.fromScene(st, 0.03).texture; pm.dispose(); st.traverse((o) => { const m = o as T.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as T.Material).dispose(); } });
  R.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); R = null; env = null; views.forEach((v) => v.relight()); });
  return R;
}
const texture = (path: string, tile = false) => { let p = tex.get(path); if (!p) { p = new T.TextureLoader().loadAsync(twinUrl(path)).then((t) => { t.flipY = false; t.colorSpace = T.NoColorSpace; t.anisotropy = tile ? 8 : 4; if (tile) t.wrapS = t.wrapT = T.RepeatWrapping; return t; }); p.catch(() => tex.delete(path)); tex.set(path, p); } return p; };
const views = new Set<Stage>();
/** Which layer a piece sits on, bottom up, in metres of depth. */
const LAYER = (k: string) => (SHOES.includes(k) ? 0 : BOTTOMS.includes(k) ? 0.012 : k === 'belt' ? 0.014 : ['tie', 'necklace'].includes(k) ? 0.05 : OUTER.includes(k) ? 0.074 : ['scarf', 'backpack', 'crossbody', 'tote'].includes(k) ? 0.086 : ['watch', 'bracelet', 'ring', 'glasses', 'cap', 'beanie', 'bucket'].includes(k) ? 0 : 0.045);
const BOTTOMS = ['jeans', 'chinos', 'trousers', 'cargos', 'joggers', 'shorts', 'skirt', 'dhoti'], TOPS = ['tee', 'tank', 'polo', 'henley', 'camp', 'shirt', 'knit', 'turtleneck', 'hoodie', 'kurta', 'dress'], OUTER = ['bomber', 'blazer', 'denimjacket', 'overshirt', 'coat', 'puffer', 'gilet', 'cardigan'], HATS: Record<string, number> = { cap: 0.062, beanie: 0.05, bucket: 0.062 }, SHOES = ['sneakers', 'hightops', 'loafers', 'derbies', 'boots', 'sandals'];
/** One garment per place on the body, so trousers and a skirt can never be drawn at once and what is shown is always what was picked first. */
function dressed(l: Item[]): Worn[] { const seen = new Set<string>(), out: Worn[] = []; for (const i of l) for (const w of wornAs(i)) { const at = BOTTOMS.includes(w.kind) ? 'bottom' : TOPS.includes(w.kind) ? 'top' : OUTER.includes(w.kind) ? 'outer' : SHOES.includes(w.kind) ? 'shoes' : w.kind in HATS ? 'hat' : w.kind; if (seen.has(at) || (at === 'bottom' && seen.has('dress'))) continue; seen.add(at); if (w.kind === 'dress') { seen.add('bottom'); seen.add('dress'); const b = out.findIndex((x) => BOTTOMS.includes(x.kind)); if (b >= 0) out.splice(b, 1); } out.push(w); } return out; }
/** Fuller builds carry their arms a little wider. */
const posed = (l: Look): Look => (l.build === 'big' ? { ...l, shape: { ...l.shape, arms: l.sex === 'female' ? 0.04 : 0.015 } } : l);
export const lookKey = (l: Look) => [l.sex, l.build, l.face, shapeKey(l.shape), l.skin, l.hair, l.eyes, l.hairStyle, l.beard, ...l.items.map((i) => [i.id, i.kind, i.color, i.color2, i.pattern, i.material, i.img, i.model, i.print, i.cut].join(':')).sort()].join('|');

export class Stage {
  scene = new T.Scene(); cam = new T.PerspectiveCamera(15, 1, 0.5, 40); rig = new T.Group(); body = new T.Group(); clothes = new Map<string, T.Group>(); hairG: T.Group | null = null;
  yaw = 0; vy = 0; zoom = 1; tz = 1; pan = 0; tp = 0; tyaw: number | null = null; dirty = true; token = 0; key = ''; bodyKey = ''; lift = 0; height = 1.76; eyeY = 1.6; wide = false; busy = false; raf = 0; last = 0; was = 0; reveals = new Set<{ r: Reveal; t: number; from: number; to: number }>(); shadow: T.Mesh; lost = 0; sway: Sway = { value: new T.Vector3(0, 0, 0.9) }; sv = 0; sharp = true; slow = 0; cap = 2;
  constructor(public out: HTMLCanvasElement | null, public opt: { onBusy?: (b: boolean) => void; onError?: (m: string) => void; /** garments whose 3D file did not load; the rest of the outfit is still shown */ onMissing?: (names: string[]) => void; onYaw?: (y: number) => void; shadows?: boolean } = {}) {
    const key = new T.DirectionalLight('#fff3e6', 1.95); key.position.set(1.7, 3.1, 2.9); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 1.2, bottom: -1.1, near: 1, far: 7 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 7; key.shadow.intensity = 0.82; key.target.position.set(0, 0.95, 0);
    const rim = new T.DirectionalLight('#e6edff', 1.15); rim.position.set(-2.4, 2.4, -2.2); const fill = new T.DirectionalLight('#eaf0ff', 0.3); fill.position.set(-2.4, 1.2, 2.4);
    this.scene.add(key, key.target, rim, fill, this.rig); this.rig.add(this.body);
    // where the feet meet the floor: a wide faint pool and a dark, tight one under each foot
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!, pool = (x: number, y: number, rx: number, ry: number, a: number) => { g.save(); g.translate(x, y); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(18,16,18,${a})`); q.addColorStop(0.5, `rgba(18,16,18,${a * 0.42})`); q.addColorStop(1, 'rgba(18,16,18,0)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
    pool(128, 128, 126, 122, 0.3); pool(94, 132, 34, 66, 0.62); pool(162, 132, 34, 66, 0.62);
    this.shadow = new T.Mesh(new T.PlaneGeometry(0.98, 0.72), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.set(0, 0.001, 0.02); this.scene.add(this.shadow); views.add(this);
  }
  relight() { this.dirty = true; this.tick(); }
  setBusy(b: boolean) { if (this.busy !== b) { this.busy = b; this.opt.onBusy?.(b); } }
  /** Show a look. Only what changed is swapped; the person and the camera stay put. */
  async show(l: Look, animate = true) {
    l = posed(l);
    const k = lookKey(l); if (k === this.key) return; const mine = ++this.token, slow = this.key ? setTimeout(() => mine === this.token && this.setBusy(true), 160) : (this.setBusy(true), 0);
    try {
      let items = dressed(l.items); const shots = new Map(await Promise.all(items.map(async (i) => [i.id + i.kind, await photoOf(i)] as const))), cutOf = new Map<Item, string>();
      items = items.map((i) => { const ph = shots.get(i.id + i.kind), t = tailor(i, ph?.read ?? null); shots.set(t.item.id + t.item.kind, ph ?? null); cutOf.set(t.item, t.shape); return t.item; }); const pathOf = (i: Worn) => assetFor(l.sex, i, cutOf.get(i)); if (mine !== this.token) return;
      const hairy = l.beard !== 'none' && l.sex === 'male', hp = `${l.sex}/hair-${l.hairStyle}.glb`, bp = `male/hair-${l.beard}.glb`;
      const [bodyM, sk, mk, fc, ov, pr, hr, brd, ...got] = await Promise.all([load(`${l.sex}/body.glb`), texture(`${l.sex}/skin.webp`), texture(`${l.sex}/mask.webp`), texture(`${l.sex}/face-${l.face}.webp`).catch(clear), hairy ? texture(`male/over-${l.beard}.webp`).catch(() => null) : null, texture('fabric/pores.webp', true).catch(clear), l.hairStyle === 'none' ? null : load(hp).catch(() => null), hairy && l.beard !== 'stubble' ? load(bp).catch(() => null) : null, ...items.map((i) => load(pathOf(i)).catch(() => { const base = assetFor(l.sex, i); if (pathOf(i) === base) return null; cutOf.set(i, ''); return load(base).catch(() => null); }))]);
      const lost = items.filter((_, i) => !got[i]), ms = got.filter((m): m is Model => !!m); items = items.filter((_, i) => got[i]); if (mine === this.token) this.opt.onMissing?.([...new Set(lost.map((i) => i.name))]);
      const outer = items.find((i) => OUTER.includes(i.kind)), fabs = await Promise.all(items.map((i) => texture(fabricFile(i), true).catch(() => null)));
      const sw = await Promise.all(items.map((i) => (shots.get(i.id + i.kind) ? null : i.print ? printOf(i.print) : i.img && !['plain', 'graphic'].includes(i.pattern) ? swatchOf(i.img) : null))), dec = await Promise.all(items.map((i) => (!shots.get(i.id + i.kind) && i.img && i.pattern === 'graphic' && TOPS.includes(i.kind) ? graphicOf(i.img, i.color) : null)));
      if (mine !== this.token) return; renderer(); this.scene.environment = env; this.scene.environmentIntensity = 0.5;
      const bk = [l.sex, l.build, l.face, shapeKey(l.shape), l.skin, l.hair, l.eyes, l.hairStyle, l.beard].join(), changed = bk !== this.bodyKey, first = !this.bodyKey, ex = bodyM.extras as { heights: Record<string, number>; eye: number[]; marks: Marks }, spot = (y: number, z = 0) => warp(new Float32Array([0, y, z]), l.shape, ex.marks, l.sex)[1];
      this.height = spot(ex.heights[l.build] ?? 1.76); this.eyeY = spot(ex.eye[1] + (ex.heights[l.build] ?? ex.heights.regular) - ex.heights.regular); this.sway.value.z = spot(ex.marks.hip); this.lift = items.some((i) => SHOES.includes(i.kind)) ? 0.022 : 0;
      // body, minus the skin that clothes cover
      const cover = new Uint8Array(Math.ceil(13380 / 8)), p1 = bodyM.prims[0]; ms.forEach((m, i) => { const z = m.extras.size as Size | undefined, long = lengthOf(shots.get(items[i].id + items[i].kind)?.read, z); let c = m.covers; if (c && z && long < 1) { const y0 = z.kind === 'top' ? z.pit : z.crotch, hem = y0 - (y0 - z.hem) * long + 0.05; c = c.slice(); p1.ids!.forEach((id, v) => { if (p1.base[v * 3 + 1] < hem) c![id >> 3] &= ~(1 << (id & 7)); }); } c?.forEach((b, j) => { cover[j] |= b; }); });
      const gb = fit(`${l.sex}/body.glb`, bodyM, l, ex.marks, false), p0 = bodyM.prims[0], ids = p0.ids!, hid = (i: number) => (cover[ids[i] >> 3] >> (ids[i] & 7)) & 1, ix: number[] = [];
      for (let i = 0; i < p0.index.length; i += 3) { const a = p0.index[i], b = p0.index[i + 1], c = p0.index[i + 2]; if (!(hid(a) && hid(b) && hid(c))) ix.push(a, b, c); }
      const g0 = new T.BufferGeometry(); g0.setAttribute('position', gb[0].attributes.position); g0.setAttribute('normal', gb[0].attributes.normal); g0.setAttribute('uv', gb[0].attributes.uv); g0.setAttribute('aFace', p0.face!); g0.setIndex(ix); g0.setAttribute('aHand', handsOf(p0.base, p0.index));
      const old = this.body.children[0] as T.Mesh | undefined;
      if (changed) {
        this.body.children.forEach((c) => c.traverse((o) => ((o as T.Mesh).material as T.Material | undefined)?.dispose())); this.hairG?.children.forEach((c) => (c as T.Mesh).geometry.dispose()); this.body.clear();
        const buzz = l.hairStyle === 'none' ? 0 : 1, dark = shade(l.hair, -0.1);
        const b = new T.Mesh(g0, skin({ skin: sk, mask: mk, face: fc, over: ov, pores: pr }, { skin: l.skin, hair: dark, beard: 1, scalp: buzz, base: '#c9ccd1', line: '#c9ccd1', split: spot(1.08) })); b.castShadow = b.receiveShadow = true; this.body.add(b);
        gb.slice(1).forEach((g) => this.body.add(new T.Mesh(g, eye(l.eyes)))); this.hairG = new T.Group();
        for (const h of [hr, brd]) if (h) { const m = new T.Mesh(groom(h === hr ? hp : bp, h, p0, l, ex.marks), hair(h === brd ? shade(l.hair, -0.12) : l.hair, h === hr ? this.eyeY : -9, h === brd, (h.extras.steps as number) >= 9 && l.hairStyle !== 'wavy' && l.hairStyle !== 'curly' && l.hairStyle !== 'quiff', l.hairStyle === 'curly')); m.castShadow = h === hr; m.receiveShadow = true; m.userData.scalp = h === hr; this.hairG.add(m); }
        this.body.add(this.hairG); this.bodyKey = bk;
      } else if (old) { old.geometry.dispose(); old.geometry = g0; }
      const inner = items.find((i) => TOPS.includes(i.kind)); (((this.body.children[0] as T.Mesh).material as T.Material).userData.top as { value: T.Color }).value.set(inner?.color ?? '#c9ccd1');
      const hat = items.find((i) => i.kind in HATS); this.hairG?.children.forEach((c) => { const m = c as T.Mesh; if (m.userData.scalp) ((m.material as T.Material).userData.clip as { value: number }).value = hat ? this.eyeY + HATS[hat.kind] - (hat.kind === 'beanie' ? 0.006 : 0.024) : 99; });
      // clothes: keep what stays, wipe in what is new
      const want = new Map<string, { it: Worn; m: (typeof ms)[number]; sw: (typeof sw)[number]; dc: (typeof dec)[number]; fb: T.Texture | null; under: boolean }>(items.map((it, i) => { const under = !!outer && outer.kind !== 'gilet' && it !== outer; return [`${l.sex}|${l.build}|${l.face}|${shapeKey(l.shape)}|${it.kind}|${it.color}|${it.color2}|${it.pattern}|${it.material}|${it.img ?? ''}|${it.model ?? ''}|${it.print ?? ''}|${it.cut ?? ''}|${under}`, { it, m: ms[i], sw: sw[i], dc: dec[i], fb: fabs[i], under }] as const; }));
      for (const [id, g] of this.clothes) if (!want.has(id)) { this.rig.remove(g); g.traverse((o) => ((o as T.Mesh).material as T.Material | undefined)?.dispose()); this.clothes.delete(id); }
      for (const [id, { it, m, sw: s, dc, fb, under }] of want) {
        if (this.clothes.has(id)) continue; const path = pathOf(it), shot = shots.get(it.id + it.kind), z = m.extras.size as Size | undefined, unit = z ? (z.kind === 'top' ? z.chest : z.waist) : 0.5, photo = shot && z ? { map: shot.map(), tile: shot.tile, size: [shot.size[0] * unit, shot.size[1] * unit] as [number, number], legs: z.kind === 'legs' } : null, g = new T.Group(), gs = fit(path, m, l, ex.marks, under, lengthOf(shot?.read, z)), box = new T.Box3(); gs.forEach((x) => { x.computeBoundingBox(); box.union(x.boundingBox!); });
        const chest = dc ? { map: dc, box: [-0.185, box.min.y + 0.01, 0.185, this.height * 0.845] as [number, number, number, number], z: 0.02 } : null, r = { value: -9 }; if (animate && !changed && !first && !still()) { r.value = box.max.y + 0.01; this.reveals.add({ r, t: 0, from: box.max.y + 0.01, to: box.min.y - 0.06 }); }
        gs.forEach((x, i) => { const raw = m.prims[i].part as number, part = (raw === 7 ? 1 : raw) as Part; if (photo && m.prims.some((q) => q.aA) && (raw === 3 || raw === 4)) return; const me = new T.Mesh(x, cloth(it, part, r, s, LAYER(it.kind) + (under && TOPS.includes(it.kind) && items.some((q) => q.kind === 'skirt') ? 0.022 : 0) + (BOTTOMS.includes(it.kind) ? (m.prims[i].part ? 0.002 : 0) : m.prims[i].part === 3 ? 0.007 : m.prims[i].part ? 0.004 : 0), chest, fb, this.sway, m.prims[i].aA ? photo : null)); me.castShadow = me.receiveShadow = m.prims[i].part !== 6; if (OUTER.includes(it.kind)) me.renderOrder = 1; g.add(me); }); this.rig.add(g); this.clothes.set(id, g);
      }
      this.key = k; this.dirty = true; if (this.out) this.tick(); clearTimeout(slow); this.setBusy(false);
    } catch (e) { clearTimeout(slow); if (mine === this.token) { this.setBusy(false); console.error(e); this.opt.onError?.('The 3D model could not load. Check your connection and try again.'); } }
  }
  frame(w: number, h: number) {
    const full = Math.max(this.height * 0.6 + 1.76 * 0.4 + 0.2, this.height + 0.17), a = w / h, f = Math.tan((this.cam.fov * Math.PI) / 360), need = Math.max(full / 2 / f, (this.wide ? 0.92 : 0.72) / 2 / f / a), d = need / this.zoom, cy = T.MathUtils.lerp(this.height / 2 + 0.03, this.eyeY - 0.03, Math.min(1, Math.max(0, (this.zoom - 1) / 3))) + this.pan;
    this.cam.aspect = a; this.cam.position.set(0, cy + 0.035 * d, d); this.cam.lookAt(0, cy, 0); this.cam.updateProjectionMatrix(); this.rig.rotation.y = this.yaw; this.rig.position.y = this.lift; this.shadow.rotation.z = 0;
  }
  draw(w: number, h: number) { const r = renderer(); if (this.scene.environment !== env) this.scene.environment = env; const s = r.getSize(new T.Vector2()); if (s.x !== w || s.y !== h) r.setSize(w, h, false); this.frame(w, h); r.setClearColor(0, 0); r.render(this.scene, this.cam); return r.domElement; }
  step = (t: number) => {
    this.raf = 0; const dt = Math.min(0.05, (t - (this.last || t)) / 1000 || 0.016); this.last = t; let more = false;
    if (this.tyaw !== null) { const d = this.tyaw - this.yaw; this.yaw += d * Math.min(1, dt * 7); if (Math.abs(d) < 0.002) { this.yaw = this.tyaw; this.tyaw = null; } more = true; }
    else if (Math.abs(this.vy) > 0.02) { this.yaw += this.vy * dt; this.vy *= Math.exp(-dt * 3.4); more = true; }
    if (Math.abs(this.tz - this.zoom) > 0.002 || Math.abs(this.tp - this.pan) > 0.0005) { this.zoom += (this.tz - this.zoom) * Math.min(1, dt * 9); this.pan += (this.tp - this.pan) * Math.min(1, dt * 9); more = true; }
    for (const a of this.reveals) { a.t = Math.min(1, a.t + dt / 0.75); const e = 1 - (1 - a.t) ** 3; a.r.value = a.from + (a.to - a.from) * e; if (a.t >= 1) { a.r.value = -9; this.reveals.delete(a); } more = true; }
    // cloth lags behind a turn, swings past and settles
    if (!still()) { const turn = (this.yaw - this.was) / Math.max(dt, 0.004), want = Math.max(-0.16, Math.min(0.16, -turn * 0.035)), s = this.sway.value; this.sv += ((want - s.x) * 90 - this.sv * 9) * dt; s.x += this.sv * dt; s.y += (Math.min(0.022, Math.abs(turn) * 0.005) - s.y) * Math.min(1, dt * 6); if (Math.abs(s.x) > 0.0012 || Math.abs(this.sv) > 0.012 || s.y > 0.0006) more = true; else { s.x = s.y = this.sv = 0; } } this.was = this.yaw;
    if (more) { if (dt > 0.034) this.slow++; else if (this.slow) this.slow -= 0.5; if (this.slow > 10 && this.cap > 1) { this.cap = Math.max(1, this.cap - 0.35); this.slow = 0; } }
    if (more || this.dirty) { this.dirty = false; this.sharp = !more; this.paint(); this.opt.onYaw?.(this.yaw); } if (more) this.tick(); else { this.last = 0; if (!this.sharp) { this.dirty = true; this.tick(); } }
  };
  paint() { const c = this.out; if (!c || !this.key || !c.clientWidth) return; const dpr = devicePixelRatio || 1, k = this.sharp ? Math.min(Math.max(dpr, 2), Math.sqrt(3.4e6 / (c.clientWidth * c.clientHeight))) : Math.min(this.cap, dpr), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d')!; try { const s = this.draw(w, h); g.clearRect(0, 0, w, h); g.drawImage(s, 0, 0); } catch (e) { dead = true; console.error(e); this.opt.onError?.('This browser stopped 3D graphics.'); } }
  tick() { if (!this.raf) this.raf = requestAnimationFrame(this.step); }
  drag(dx: number) { this.tyaw = null; this.yaw += dx * 0.0095; this.dirty = true; this.tick(); }
  face(y: number) { const two = Math.PI * 2, c = Math.round((this.yaw - y) / two) * two; this.vy = 0; this.tyaw = y + c; this.tick(); }
  zoomTo(z: number, pan = this.tp) { this.tz = Math.max(1, Math.min(4.6, z)); this.tp = this.tz <= 1.02 ? 0 : Math.max(-this.height / 2 - 0.45, Math.min(0.35, pan)); this.tick(); }
  dispose() { cancelAnimationFrame(this.raf); this.token++; views.delete(this); this.scene.traverse((o) => { const m = o as T.Mesh; if (m.isMesh) (m.material as T.Material).dispose(); }); (this.body.children[0] as T.Mesh | undefined)?.geometry.dispose(); }
}
const still = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const preload = (l: Look) => Promise.allSettled([load(`${l.sex}/body.glb`), texture(`${l.sex}/skin.webp`), texture(`${l.sex}/mask.webp`), texture(`${l.sex}/face-${l.face}.webp`), ...dressed(l.items).flatMap((i) => [load(assetFor(l.sex, i)), texture(fabricFile(i), true)])]);

/* Stills for avatars and share cards are renders of the same 3D scene. */
let snap: Stage | null = null, line: Promise<unknown> = Promise.resolve(); const shots = new Map<string, Promise<string>>();
export function snapshot(l: Look, w: number, h: number, o: { zoom?: number; yaw?: number } = {}): Promise<string> {
  const k = `${lookKey(l)}|${w}|${h}|${o.zoom}|${o.yaw}`; let p = shots.get(k); if (p) return p;
  p = line.then(async () => { snap ??= new Stage(null); let err = ''; snap.opt.onError = (m) => { err = m; }; await snap.show(l, false); if (err) throw new Error(err); snap.zoom = o.zoom ?? 1; snap.yaw = o.yaw ?? 0; const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, k = Math.min(2, Math.sqrt(4e6 / (w * h))); g.imageSmoothingQuality = 'high'; g.drawImage(snap.draw(Math.round(w * k), Math.round(h * k)), 0, 0, w, h); return c.toDataURL('image/webp', 0.92); });
  line = p.catch(() => 0); p.catch(() => shots.delete(k)); shots.set(k, p); if (shots.size > 80) shots.delete(shots.keys().next().value!); return p;
}
