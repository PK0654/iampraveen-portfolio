/** The 3D Twin. One WebGL renderer is shared by every view; each view is a plain canvas the result is copied into, so many can exist at once. */
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Build, Item } from '../lib/store';
import { shade } from '../lib/color';
import { cloth, eye, hair, skin, type Part, type Reveal } from './materials';
import { assetFor, twinUrl, wornAs, type Worn } from './assets';
import { graphicOf, printOf, swatchOf } from './swatch';

export type Look = { sex: 'male' | 'female'; build: Build; skin: string; hair: string; eyes: string; hairStyle: string; beard: string; items: Item[] };
type Prim = { base: Float32Array; morph: Record<string, Float32Array>; index: ArrayLike<number>; uv: T.BufferAttribute; mat: T.BufferAttribute; part: Part; ids?: Uint16Array };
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
        prims.push({ base, morph, index: m.geometry.index!.array, uv: plain(m.geometry.attributes.uv as T.BufferAttribute, 2), mat, part: Math.round(mat.getX(0) * 255 / 32) as Part, ids: isBody && !prims.length ? Uint16Array.from({ length: mat.count }, (_, i) => Math.round(mat.getX(i) * 255) + 256 * Math.round(mat.getY(i) * 255)) : undefined });
      });
      const c = extras.covers as string | undefined; return { prims, extras, covers: c ? Uint8Array.from(atob(c), (x) => x.charCodeAt(0)) : undefined };
    });
    p.catch(() => files.delete(path)); files.set(path, p);
  }
  return p;
}
/** Fit a model to a build (and tuck it under a jacket). Done once on the CPU, then cached. */
function fit(path: string, m: Model, build: Build, under: boolean) {
  const key = `${path}|${build}|${under}`; let g = geos.get(key); if (g) return g;
  g = m.prims.map((p) => { const v = p.base.slice(), a = p.morph[build], b = under ? p.morph.under : undefined; for (let i = 0; i < v.length; i++) v[i] += (a ? a[i] : 0) + (b ? b[i] : 0); const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(v, 3)); o.setAttribute('uv', p.uv); o.setIndex(new T.BufferAttribute(p.index as Uint16Array, 1)); o.computeVertexNormals(); weld(o); return o; });
  if (geos.size > 60) { const k = geos.keys().next().value!; geos.get(k)!.forEach((x) => x.dispose()); geos.delete(k); } geos.set(key, g); return g;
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
let R: T.WebGLRenderer | null = null, env: T.Texture | null = null, dead = false; const tex = new Map<string, Promise<T.Texture>>();
export const canRender = () => { if (dead) return false; if (R) return true; try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; } };
function renderer() {
  if (R) return R;
  R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); R.toneMapping = T.CustomToneMapping; R.toneMappingExposure = 0.92; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.setPixelRatio(1);
  const pm = new T.PMREMGenerator(R); env = pm.fromScene(new RoomEnvironment(), 0.05).texture; pm.dispose();
  R.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); R = null; env = null; views.forEach((v) => v.relight()); });
  return R;
}
const texture = (path: string) => { let p = tex.get(path); if (!p) { p = new T.TextureLoader().loadAsync(twinUrl(path)).then((t) => { t.flipY = false; t.colorSpace = T.NoColorSpace; t.anisotropy = 4; return t; }); p.catch(() => tex.delete(path)); tex.set(path, p); } return p; };
const views = new Set<Stage>();
/** Which layer a piece sits on, bottom up, in metres of depth. */
const LAYER = (k: string) => (SHOES.includes(k) ? 0 : BOTTOMS.includes(k) ? 0.012 : k === 'belt' ? 0.014 : ['tie', 'necklace'].includes(k) ? 0.05 : OUTER.includes(k) ? 0.074 : ['scarf', 'backpack', 'crossbody', 'tote'].includes(k) ? 0.086 : ['watch', 'bracelet', 'ring', 'glasses', 'cap', 'beanie', 'bucket'].includes(k) ? 0 : 0.045);
const BOTTOMS = ['jeans', 'chinos', 'trousers', 'cargos', 'joggers', 'shorts', 'skirt', 'dhoti'], TOPS = ['tee', 'tank', 'polo', 'henley', 'camp', 'shirt', 'knit', 'turtleneck', 'hoodie', 'kurta', 'dress'], OUTER = ['bomber', 'blazer', 'denimjacket', 'overshirt', 'coat', 'puffer', 'gilet', 'cardigan'], HATS: Record<string, number> = { cap: 0.062, beanie: 0.05, bucket: 0.062 }, SHOES = ['sneakers', 'hightops', 'loafers', 'derbies', 'boots', 'sandals'];
/** One garment per place on the body, so trousers and a skirt can never be drawn at once and what is shown is always what was picked first. */
function dressed(l: Item[]): Worn[] { const seen = new Set<string>(), out: Worn[] = []; for (const i of l) for (const w of wornAs(i)) { const at = BOTTOMS.includes(w.kind) ? 'bottom' : TOPS.includes(w.kind) ? 'top' : OUTER.includes(w.kind) ? 'outer' : SHOES.includes(w.kind) ? 'shoes' : w.kind in HATS ? 'hat' : w.kind; if (seen.has(at) || (at === 'bottom' && seen.has('dress'))) continue; seen.add(at); if (w.kind === 'dress') { seen.add('bottom'); seen.add('dress'); const b = out.findIndex((x) => BOTTOMS.includes(x.kind)); if (b >= 0) out.splice(b, 1); } out.push(w); } return out; }
export const lookKey = (l: Look) => [l.sex, l.build, l.skin, l.hair, l.eyes, l.hairStyle, l.beard, ...l.items.map((i) => [i.id, i.kind, i.color, i.color2, i.pattern, i.material, i.img, i.model, i.print].join(':')).sort()].join('|');

export class Stage {
  scene = new T.Scene(); cam = new T.PerspectiveCamera(24, 1, 0.1, 30); rig = new T.Group(); body = new T.Group(); clothes = new Map<string, T.Group>(); hairG: T.Group | null = null;
  yaw = 0; vy = 0; zoom = 1; tz = 1; pan = 0; tp = 0; tyaw: number | null = null; dirty = true; token = 0; key = ''; bodyKey = ''; lift = 0; height = 1.76; eyeY = 1.6; wide = false; busy = false; raf = 0; last = 0; reveals = new Set<{ r: Reveal; t: number; from: number; to: number }>(); shadow: T.Mesh; lost = 0;
  constructor(public out: HTMLCanvasElement | null, public opt: { onBusy?: (b: boolean) => void; onError?: (m: string) => void; onYaw?: (y: number) => void; shadows?: boolean } = {}) {
    const key = new T.DirectionalLight('#fff3e8', 2.35); key.position.set(1.7, 3.1, 2.9); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 1.2, bottom: -1.1, near: 1, far: 7 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 5; key.target.position.set(0, 0.95, 0);
    const rim = new T.DirectionalLight('#dfe8ff', 1.9); rim.position.set(-2.4, 2.4, -2.2); const fill = new T.DirectionalLight('#eaf0ff', 0.55); fill.position.set(-2.4, 1.2, 2.4);
    this.scene.add(key, key.target, rim, fill, this.rig); this.rig.add(this.body);
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(14,17,24,.55)'); gr.addColorStop(0.45, 'rgba(14,17,24,.24)'); gr.addColorStop(1, 'rgba(14,17,24,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    this.shadow = new T.Mesh(new T.PlaneGeometry(0.8, 0.46), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.set(0, 0.001, 0.02); this.scene.add(this.shadow); views.add(this);
  }
  relight() { this.dirty = true; this.tick(); }
  setBusy(b: boolean) { if (this.busy !== b) { this.busy = b; this.opt.onBusy?.(b); } }
  /** Show a look. Only what changed is swapped; the person and the camera stay put. */
  async show(l: Look, animate = true) {
    const k = lookKey(l); if (k === this.key) return; const mine = ++this.token; this.setBusy(true);
    try {
      const items = dressed(l.items), outer = items.find((i) => OUTER.includes(i.kind));
      const [bodyM, sk, mk, hr, brd, ...ms] = await Promise.all([load(`${l.sex}/body.glb`), texture(`${l.sex}/skin.webp`), texture(`${l.sex}/mask.webp`), l.hairStyle === 'none' ? null : load(`${l.sex}/hair-${l.hairStyle}.glb`), l.beard === 'none' || l.sex === 'female' ? null : load(`male/hair-${l.beard}.glb`), ...items.map((i) => load(assetFor(l.sex, i)))]);
      const sw = await Promise.all(items.map((i) => (i.print ? printOf(i.print) : i.img && !['plain', 'graphic'].includes(i.pattern) ? swatchOf(i.img) : null))), dec = await Promise.all(items.map((i) => (i.img && i.pattern === 'graphic' && TOPS.includes(i.kind) ? graphicOf(i.img, i.color) : null)));
      if (mine !== this.token) return; renderer(); this.scene.environment = env; this.scene.environmentIntensity = 0.5;
      const bk = [l.sex, l.build, l.skin, l.hair, l.eyes, l.hairStyle, l.beard].join(), changed = bk !== this.bodyKey, first = !this.bodyKey, ex = bodyM.extras as { heights: Record<string, number>; eye: number[] };
      this.height = ex.heights[l.build] ?? 1.76; this.eyeY = ex.eye[1] * (this.height / ex.heights.regular); this.lift = items.some((i) => SHOES.includes(i.kind)) ? 0.022 : 0;
      // body, minus the skin that clothes cover
      const cover = new Uint8Array(Math.ceil(13380 / 8)); ms.forEach((m) => m.covers?.forEach((b, i) => { cover[i] |= b; }));
      const gb = fit(`${l.sex}/body.glb`, bodyM, l.build, false), p0 = bodyM.prims[0], ids = p0.ids!, hid = (i: number) => (cover[ids[i] >> 3] >> (ids[i] & 7)) & 1, ix: number[] = [];
      for (let i = 0; i < p0.index.length; i += 3) { const a = p0.index[i], b = p0.index[i + 1], c = p0.index[i + 2]; if (!(hid(a) && hid(b) && hid(c))) ix.push(a, b, c); }
      const g0 = new T.BufferGeometry(); g0.setAttribute('position', gb[0].attributes.position); g0.setAttribute('normal', gb[0].attributes.normal); g0.setAttribute('uv', gb[0].attributes.uv); g0.setIndex(ix); g0.setAttribute('aHand', handsOf(p0.base, p0.index));
      const old = this.body.children[0] as T.Mesh | undefined;
      if (changed) {
        this.body.children.forEach((c) => c.traverse((o) => ((o as T.Mesh).material as T.Material | undefined)?.dispose())); this.body.clear();
        const buzz = l.hairStyle === 'none' ? 0 : 1, dark = shade(l.hair, -0.1);
        const b = new T.Mesh(g0, skin({ skin: sk, mask: mk }, { skin: l.skin, hair: dark, beard: l.beard === 'none' || l.sex === 'female' ? 0 : l.beard === 'stubble' ? 0.42 : 0.7, scalp: buzz, base: '#c9ccd1', line: '#c9ccd1' })); b.castShadow = b.receiveShadow = true; this.body.add(b);
        gb.slice(1).forEach((g) => this.body.add(new T.Mesh(g, eye(l.eyes)))); this.hairG = new T.Group();
        for (const h of [hr, brd]) if (h) { const p = h.prims[0], g = new T.BufferGeometry(), n = new Float32Array(p.mat.count * 3), f = (h.extras.fit as Record<string, number[]>)[l.build]; for (let i = 0; i < p.mat.count; i++) { n[i * 3] = p.mat.getX(i) * 2 - 1; n[i * 3 + 1] = p.mat.getY(i) * 2 - 1; n[i * 3 + 2] = p.mat.getZ(i) * 2 - 1; } g.setAttribute('position', new T.BufferAttribute(p.base, 3)); g.setAttribute('normal', new T.BufferAttribute(n, 3)); g.setAttribute('uv', p.uv); g.setIndex(new T.BufferAttribute(p.index as Uint32Array, 1)); const m = new T.Mesh(g, hair(h === brd ? shade(l.hair, -0.12) : l.hair, h === hr ? ex.eye[1] - 0.09 : -9, h === brd)); m.castShadow = h === hr; m.receiveShadow = true; m.userData.scalp = h === hr; if (f) { m.scale.setScalar(f[0]); m.position.set(f[1], f[2], f[3]); } this.hairG.add(m); }
        this.body.add(this.hairG); this.bodyKey = bk;
      } else if (old) { old.geometry.dispose(); old.geometry = g0; }
      const inner = items.find((i) => TOPS.includes(i.kind)); (((this.body.children[0] as T.Mesh).material as T.Material).userData.top as { value: T.Color }).value.set(inner?.color ?? '#c9ccd1');
      const hat = items.find((i) => i.kind in HATS); this.hairG?.children.forEach((c) => { const m = c as T.Mesh; if (m.userData.scalp) ((m.material as T.Material).userData.clip as { value: number }).value = hat ? ex.eye[1] + HATS[hat.kind] - 0.004 : 99; });
      // clothes: keep what stays, wipe in what is new
      const want = new Map<string, { it: Worn; m: (typeof ms)[number]; sw: (typeof sw)[number]; dc: (typeof dec)[number]; under: boolean }>(items.map((it, i) => { const under = !!outer && outer.kind !== 'gilet' && it !== outer; return [`${l.sex}|${l.build}|${it.kind}|${it.color}|${it.color2}|${it.pattern}|${it.material}|${it.img ?? ''}|${it.model ?? ''}|${it.print ?? ''}|${under}`, { it, m: ms[i], sw: sw[i], dc: dec[i], under }] as const; }));
      for (const [id, g] of this.clothes) if (!want.has(id)) { this.rig.remove(g); g.traverse((o) => ((o as T.Mesh).material as T.Material | undefined)?.dispose()); this.clothes.delete(id); }
      for (const [id, { it, m, sw: s, dc, under }] of want) {
        if (this.clothes.has(id)) continue; const path = assetFor(l.sex, it), g = new T.Group(), gs = fit(path, m, l.build, under), box = new T.Box3(); gs.forEach((x) => { x.computeBoundingBox(); box.union(x.boundingBox!); });
        const chest = dc ? { map: dc, box: [-0.185, box.min.y + 0.01, 0.185, this.height * 0.845] as [number, number, number, number], z: 0.02 } : null, r = { value: -9 }; if (animate && !changed && !first && !still()) { r.value = box.max.y + 0.01; this.reveals.add({ r, t: 0, from: box.max.y + 0.01, to: box.min.y - 0.06 }); }
        gs.forEach((x, i) => { const me = new T.Mesh(x, cloth(it, m.prims[i].part, r, s, LAYER(it.kind) + (m.prims[i].part === 3 ? 0.007 : m.prims[i].part ? 0.004 : 0), chest)); me.castShadow = me.receiveShadow = m.prims[i].part !== 6; if (OUTER.includes(it.kind)) me.renderOrder = 1; g.add(me); }); this.rig.add(g); this.clothes.set(id, g);
      }
      this.key = k; this.dirty = true; if (this.out) this.tick(); this.setBusy(false);
    } catch (e) { if (mine === this.token) { this.setBusy(false); console.error(e); this.opt.onError?.('The 3D model could not load. Check your connection and try again.'); } }
  }
  frame(w: number, h: number) {
    const full = this.height + 0.25, a = w / h, f = Math.tan((this.cam.fov * Math.PI) / 360), need = Math.max(full / 2 / f, (this.wide ? 0.92 : 0.72) / 2 / f / a), d = need / this.zoom, cy = T.MathUtils.lerp(this.height / 2 + 0.03, this.eyeY - 0.03, Math.min(1, Math.max(0, (this.zoom - 1) / 3))) + this.pan;
    this.cam.aspect = a; this.cam.position.set(0, cy + 0.12 * d * 0.35, d); this.cam.lookAt(0, cy, 0); this.cam.updateProjectionMatrix(); this.rig.rotation.y = this.yaw; this.rig.position.y = this.lift; this.shadow.rotation.z = 0;
  }
  draw(w: number, h: number) { const r = renderer(); if (this.scene.environment !== env) this.scene.environment = env; const s = r.getSize(new T.Vector2()); if (s.x !== w || s.y !== h) r.setSize(w, h, false); this.frame(w, h); r.setClearColor(0, 0); r.render(this.scene, this.cam); return r.domElement; }
  step = (t: number) => {
    this.raf = 0; const dt = Math.min(0.05, (t - (this.last || t)) / 1000 || 0.016); this.last = t; let more = false;
    if (this.tyaw !== null) { const d = this.tyaw - this.yaw; this.yaw += d * Math.min(1, dt * 7); if (Math.abs(d) < 0.002) { this.yaw = this.tyaw; this.tyaw = null; } more = true; }
    else if (Math.abs(this.vy) > 0.02) { this.yaw += this.vy * dt; this.vy *= Math.exp(-dt * 3.4); more = true; }
    if (Math.abs(this.tz - this.zoom) > 0.002 || Math.abs(this.tp - this.pan) > 0.0005) { this.zoom += (this.tz - this.zoom) * Math.min(1, dt * 9); this.pan += (this.tp - this.pan) * Math.min(1, dt * 9); more = true; }
    for (const a of this.reveals) { a.t = Math.min(1, a.t + dt / 0.75); const e = 1 - (1 - a.t) ** 3; a.r.value = a.from + (a.to - a.from) * e; if (a.t >= 1) { a.r.value = -9; this.reveals.delete(a); } more = true; }
    if (more || this.dirty) { this.dirty = false; this.paint(); this.opt.onYaw?.(this.yaw); } if (more) this.tick(); else this.last = 0;
  };
  paint() { const c = this.out; if (!c || !this.key || !c.clientWidth) return; const k = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d')!; try { const s = this.draw(w, h); g.clearRect(0, 0, w, h); g.drawImage(s, 0, 0); } catch (e) { dead = true; console.error(e); this.opt.onError?.('This browser stopped 3D graphics.'); } }
  tick() { if (!this.raf) this.raf = requestAnimationFrame(this.step); }
  drag(dx: number) { this.tyaw = null; this.yaw += dx * 0.0095; this.dirty = true; this.tick(); }
  face(y: number) { const two = Math.PI * 2, c = Math.round((this.yaw - y) / two) * two; this.vy = 0; this.tyaw = y + c; this.tick(); }
  zoomTo(z: number, pan = this.tp) { this.tz = Math.max(1, Math.min(4.6, z)); this.tp = this.tz <= 1.02 ? 0 : Math.max(-this.height / 2 - 0.45, Math.min(0.35, pan)); this.tick(); }
  dispose() { cancelAnimationFrame(this.raf); this.token++; views.delete(this); this.scene.traverse((o) => { const m = o as T.Mesh; if (m.isMesh) (m.material as T.Material).dispose(); }); (this.body.children[0] as T.Mesh | undefined)?.geometry.dispose(); }
}
const still = () => document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const preload = (l: Look) => Promise.allSettled([load(`${l.sex}/body.glb`), texture(`${l.sex}/skin.webp`), texture(`${l.sex}/mask.webp`), ...dressed(l.items).map((i) => load(assetFor(l.sex, i)))]);

/* Stills for avatars and share cards are renders of the same 3D scene. */
let snap: Stage | null = null, line: Promise<unknown> = Promise.resolve(); const shots = new Map<string, Promise<string>>();
export function snapshot(l: Look, w: number, h: number, o: { zoom?: number; yaw?: number } = {}): Promise<string> {
  const k = `${lookKey(l)}|${w}|${h}|${o.zoom}|${o.yaw}`; let p = shots.get(k); if (p) return p;
  p = line.then(async () => { snap ??= new Stage(null); let err = ''; snap.opt.onError = (m) => { err = m; }; await snap.show(l, false); if (err) throw new Error(err); snap.zoom = o.zoom ?? 1; snap.yaw = o.yaw ?? 0; const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.drawImage(snap.draw(w, h), 0, 0); return c.toDataURL('image/webp', 0.92); });
  line = p.catch(() => 0); p.catch(() => shots.delete(k)); shots.set(k, p); if (shots.size > 80) shots.delete(shots.keys().next().value!); return p;
}
