import * as T from 'three';
import type { Item } from '../lib/store';
import { shade } from '../lib/color';

const GLSL_NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float aa(float d){float w=fwidth(d)*.7+1e-5;return smoothstep(-w,w,d);}`;
/** What each part of a garment file is: 0 cloth, 1 second layer (pockets, collars), 2 rib, 3 hardware, 4 second colour, 5 sole, 6 lens. */
export type Part = 0 | 1 | 2 | 3 | 4 | 5 | 6;
const PAT: Record<string, number> = { plain: 0, stripe: 1, pinstripe: 2, check: 3, gingham: 4, dot: 5, camo: 6, print: 7 };
const ROUGH: Record<string, [number, number, number]> = { Leather: [0.38, 0, 0], Silk: [0.42, 0.5, 0.2], Polyester: [0.55, 0.2, 0.3], Metal: [0.28, 0, 0], Suede: [0.95, 0.9, 1.4], Corduroy: [0.9, 0.8, 0.6], Wool: [0.95, 0.7, 1.3], Knit: [0.95, 0.7, 1.3], Denim: [0.86, 0.15, 1.2], Canvas: [0.85, 0.1, 1.2], Linen: [0.9, 0.15, 1.5], Cotton: [0.86, 0.25, 0.8] };
/** Scanned cloth: which map, the size of one tile in metres, how deep the weave is, how much its threads vary. */
const FABRIC: Record<string, [string, number, number, number]> = { denim: ['denim', 0.3, 0.9, 1.15], cotton: ['cotton', 0.13, 0.8, 1], twill: ['twill', 0.13, 0.45, 0.35], linen: ['linen', 0.26, 1.1, 1.5], wool: ['wool', 0.3, 0.9, 1], suiting: ['suiting', 0.11, 0.55, 0.45], knit: ['knit', 0.135, 1.15, 1.6], cord: ['cord', 0.13, 0.9, 1], canvas: ['canvas', 0.1, 0.7, 0.6], leather: ['leather', 0.24, 0.8, 0.5], suede: ['suede', 0.25, 0.9, 1.4], smooth: ['cotton', 0.07, 0.35, 0.5] };
const KNITS = ['knit', 'turtleneck', 'cardigan', 'beanie', 'scarf'], HEAVY = ['chinos', 'trousers', 'cargos', 'shorts', 'overshirt', 'bomber', 'coat', 'cap', 'bucket', 'tote', 'backpack', 'crossbody'], SOLE = ['sneakers', 'hightops', 'loafers', 'derbies', 'boots', 'sandals'];
export function fabricOf(it: { kind: string; material: string }): keyof typeof FABRIC {
  const { kind: k, material: m } = it; if (m === 'Denim') return 'denim'; if (m === 'Leather') return 'leather'; if (m === 'Suede') return 'suede'; if (m === 'Linen') return 'linen'; if (m === 'Corduroy') return 'cord'; if (m === 'Canvas') return 'canvas'; if (KNITS.includes(k)) return 'knit';
  if (m === 'Wool' || m === 'Knit') return k === 'coat' || m === 'Knit' ? 'wool' : 'suiting'; if (m === 'Silk' || m === 'Polyester' || k === 'puffer' || k === 'gilet') return 'smooth'; if (k === 'jeans' || k === 'denimjacket') return 'denim'; if (k === 'blazer') return 'suiting'; return HEAVY.includes(k) ? 'twill' : SOLE.includes(k) ? 'canvas' : 'cotton';
}
export const fabricFile = (it: { kind: string; material: string }) => `fabric/${FABRIC[fabricOf(it)][0]}.webp`;
/** How freely a piece swings when the Twin turns: [share of the turn it lags by, height in metres below which it is loose]. */
const LOOSE: Record<string, number> = { kurta: 1, dress: 1, skirt: 1, dhoti: 0.9, coat: 0.8, scarf: 0.9, blazer: 0.4, cardigan: 0.5, overshirt: 0.4, camp: 0.4, shirt: 0.3, tee: 0.25, hoodie: 0.15, trousers: 0.35, cargos: 0.3, shorts: 0.35 };
/** Shared by every garment on one Twin: x = lag angle, y = outward flare, z = hip height. */
export type Sway = { value: T.Vector3 };
const METALISH = ['watch', 'bracelet', 'necklace', 'ring', 'belt'];
export type Reveal = { value: number };
/** Light that never reaches the bottom of a fold: baked per point, taken fully from the ambient and partly from the lamps. */
const AO = `{float o=clamp(pow(vS.x,1.25)*1.06,0.,1.);reflectedLight.indirectDiffuse*=o;reflectedLight.indirectSpecular*=o;reflectedLight.directDiffuse*=mix(1.,o,.62);reflectedLight.directSpecular*=o;}`;
/** Layers never fight for the same pixel: each one is drawn a hair closer to the camera than the one below it. `z` is that step in metres. */
const layered = (v: string) => v.replace('#include <common>', '#include <common>\nuniform float uLayer;').replace('#include <project_vertex>', `#include <project_vertex>
{float facing=dot(normalize(transformedNormal),normalize(-mvPosition.xyz));vec4 near=projectionMatrix*vec4(mvPosition.xyz+normalize(-mvPosition.xyz)*uLayer*smoothstep(-.35,-.1,facing),1.);gl_Position.z=near.z/near.w*gl_Position.w;}`);
// Neutral tone mapping deepens colours to make up for glossy reflections. Cloth is matt, so most of that step is left out and a garment keeps the colour it was photographed in.
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
 color *= toneMappingExposure; float x = min(color.r, min(color.g, color.b)); color -= .3 * (x < .08 ? x - 6.25 * x * x : .04);
 float peak = max(color.r, max(color.g, color.b)); if (peak < .76) return color; float d = 1. - .76, q = 1. - d * d / (peak + d - .76); color *= q / peak; return mix(color, vec3(q), 1. - 1. / (.15 * (peak - q) + 1.)); }`);

/** Cloth. Colour, pattern and weave are applied here at draw time, so one model serves every colour a person owns. */
export type Decal = { map: T.Texture; box: [number, number, number, number]; z: number };
export function cloth(it: Item, part: Part, reveal: Reveal, swatch?: T.Texture | null, layer = 0, decal?: Decal | null, fab?: T.Texture | null, sway?: Sway, photo?: { map: T.Texture; tile: T.Texture | null; /** metres */ size: [number, number]; legs: boolean } | null) {
  swatch = photo ? photo.tile : swatch;
  const shoe = SOLE.includes(it.kind), [ro, sheen] = ROUGH[it.material] ?? ROUGH.Cotton, c = it.color, name = fabricOf(it), [, tile, bump, tone] = FABRIC[name], denim = name === 'denim';
  const second = it.color2 ?? (shoe ? '#f4f3ee' : it.kind === 'watch' ? '#33363c' : it.kind === 'hoodie' || it.kind === 'joggers' ? shade(c, 0.55) : shade(c, -0.35));
  const metal = part === 3 && (METALISH.includes(it.kind) || ['jeans', 'denimjacket', 'cargos'].includes(it.kind));
  const col = part === 3 ? (metal ? (METALISH.includes(it.kind) && it.kind !== 'belt' ? c : '#a98a5c') : shoe ? (it.kind === 'derbies' ? shade(c, -0.4) : '#f6f5f1') : ['blazer', 'coat', 'overshirt', 'cardigan'].includes(it.kind) ? shade(c, -0.45) : '#e6e1d3')
    : part === 5 ? (['sneakers', 'hightops'].includes(it.kind) ? '#eceae2' : '#241c18') : part === 6 ? '#14161a' : part === 4 ? second : part === 2 && it.kind === 'boots' ? '#1b1b1d' : part === 1 && it.kind === 'sneakers' ? (it.color2 ?? shade(c, c < '#888888' ? 0.1 : -0.13)) : c;
  const shiny = it.material === 'Leather' || it.material === 'Silk', m = new T.MeshPhysicalMaterial({ color: col, side: T.DoubleSide, roughness: ro, metalness: metal ? 0.9 : 0, sheen: part < 3 ? sheen * 0.5 : 0, sheenRoughness: 0.65, sheenColor: new T.Color(shade(col, 0.3)), specularIntensity: it.material === 'Leather' ? 0.75 : shiny ? 0.5 : 0.22, envMapIntensity: metal ? 1.6 : 1 });
  if (part === 3) m.roughness = metal ? 0.3 : 0.38; if (part === 5) m.roughness = 0.78;
  if (part === 6) { m.roughness = 0.08; m.transparent = true; m.opacity = 0.82; m.envMapIntensity = 1.8; }
  if (part === 0 && it.kind === 'watch') { m.roughness = 0.2; m.color.set(it.color2 ?? '#1b2230'); }
  const cloths = part <= 2 || part === 4, woven = cloths && !['watch', 'glasses'].includes(it.kind) && !(it.kind === 'belt' && part !== 0), pat = cloths && part !== 2 && part !== 4 && !shoe ? PAT[it.pattern === 'graphic' ? 'plain' : it.pattern] ?? 0 : 0, knit = name === 'knit' || (['tee', 'polo', 'henley', 'tank', 'hoodie', 'joggers'].includes(it.kind) && name === 'cotton');
  // stitching: how far in from the edge a seam is sewn, for the cloth itself and for pieces laid on top of it
  const hem = part === 0 ? ({ jeans: 14, chinos: 24, trousers: 0, shorts: 22, cargos: 20, shirt: 7, camp: 14, tee: 17, polo: 17, kurta: 12, denimjacket: 0, overshirt: 9, dress: 14, skirt: 14 } as Record<string, number>)[it.kind] ?? 0 : part === 1 ? (denim ? 2.4 : ['blazer', 'coat', 'trousers', 'dress', 'skirt', 'hoodie', 'puffer'].includes(it.kind) || shoe ? (shoe ? 2 : 0) : 2) : 0;
  const u = { uLayer: { value: layer }, uPat: { value: pat }, uCol2: { value: new T.Color(it.color2 ?? shade(c, 0.72)) }, uFab: { value: fab ?? null }, uFabK: { value: new T.Vector4(1 / tile, fab && woven ? bump * (knit && name !== 'knit' ? 0.55 : 1) : 0, fab && woven ? tone * (photo ? 0.45 : 1) : 0, part === 2 && !shoe ? 1 : 0) }, uSew: { value: new T.Vector3(hem, part < 2 && !shoe && !['belt', 'scarf', 'tie', 'cap', 'beanie', 'bucket', 'tote', 'backpack', 'crossbody'].includes(it.kind) ? 1 : 0, denim ? 1 : 0) }, uThread: { value: new T.Color(denim ? '#b9853f' : shade(col, c < '#777777' ? 0.14 : -0.1)) }, uFade: { value: it.kind === 'jeans' && denim && !photo ? 1 : 0 }, uSway: sway ?? { value: new T.Vector3() }, uLoose: { value: LOOSE[it.kind] ?? 0 },
    uSw: { value: swatch ?? null }, uHas: { value: swatch && cloths ? 1 : 0 }, uSwK: { value: new T.Vector2(1 / (photo?.size[0] ?? 0.24), 1 / (photo?.size[1] ?? 0.24)) }, uPh: { value: photo && cloths ? (photo.legs ? 2 : 1) : 0 }, uPhoto: { value: photo?.map ?? null }, uReveal: reveal, uTape: { value: new T.Color('#ffc400') }, uDec: { value: decal?.map ?? null }, uDecOn: { value: decal && part < 2 ? 1 : 0 }, uDecBox: { value: new T.Vector4(...(decal?.box ?? [0, 0, 1, 1])) }, uDecZ: { value: decal?.z ?? 9 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM,aA;attribute vec3 aB;varying vec4 vA;varying vec3 vB;varying vec2 vM;varying vec3 vP,vO;varying vec4 vS;uniform vec3 uSway;uniform float uLoose;').replace('#include <begin_vertex>', `#include <begin_vertex>
vM=uv;vA=aA;vB=aB;vP=position;vS=aM;vO=normal;
{float w=uLoose*smoothstep(uSway.z+.22,uSway.z-.42,position.y),a=uSway.x*w,c=cos(a),n=sin(a);transformed.xz=mat2(c,-n,n,c)*transformed.xz;transformed.xz+=normal.xz*uSway.y*w;}`); s.vertexShader = layered(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vA;varying vec3 vB;uniform sampler2D uPhoto;uniform float uPh;uniform vec2 uSwK;varying vec2 vM;varying vec3 vP,vO;varying vec4 vS;uniform vec3 uSway;uniform float uPat,uHas,uReveal,uFade;uniform vec3 uCol2,uTape,uSew,uThread;uniform vec4 uFabK;uniform sampler2D uSw,uDec,uFab;uniform float uDecOn,uDecZ;uniform vec4 uDecBox;float gThread;${GLSL_NOISE}
// the same layout as paint() in photo.ts
vec4 panel(){float right=step(0.,vP.x),sg=right*2.-1.;vec2 dx=dFdx(vA.xz),dy=dFdy(vA.xz),sx=dFdx(vB.xy),sy=dFdy(vB.xy);
 if(uPh>1.5){float u=mix(1.-vA.x,vA.x,right);vec2 t=vec2((clamp(u,.01,.99)+right+(vA.y>.5?0.:2.))*.25,vA.z);return textureGrad(uPhoto,t,dx*vec2(.25,1.),dy*vec2(.25,1.));}
 if(vB.z>.5)return textureGrad(uPhoto,vec2((clamp(vB.x,.01,.99)+right)*.5,.6+.4*clamp(vB.y,.02,.98)),sx*vec2(.5,.4),sy*vec2(.5,.4));
 return textureGrad(uPhoto,vec2((clamp(.5+.5*sg*vA.x,.004,.996)+(vA.y>.5?0.:1.))*.5,.6*clamp(vA.z,.004,.985)),dx*vec2(.25,.6),dy*vec2(.25,.6));}
float line(float d,float w){float a=fwidth(d);return clamp((w-abs(d))/max(a,1e-4)+.5,0.,1.)*min(1.,2.*w/max(a,1e-4));}
float dash(){return smoothstep(.12,.3,abs(fract((vM.x+vM.y)*270.)-.5));}
float edgeMm(){return vS.y*51.;} float seamMm(){float s=vS.z*51.-25.6;return vS.w<.5?s:s<0.?-25.:25.;}
float height(vec2 p){float h=0.,e=edgeMm(),s=seamMm();
 if(uFabK.w>.5)h+=.0011*abs(sin(p.x*620.))*(1.-smoothstep(.0,.004,fwidth(p.x)));
 if(uSew.y>.5){h-=.0009*exp(-s*s*.9);h+=.0005*exp(-(s-1.6)*(s-1.6)*.8);h+=.00035*vn(vec2((p.x+p.y)*150.,s*.12))*exp(-s*s*.02);}
 if(uSew.x>.5){float d=e-uSew.x;h-=.0005*exp(-d*d*1.4);h+=.0004*vn(vec2((p.x+p.y)*170.,e*.15))*smoothstep(uSew.x+4.,uSew.x,e);}
 return h+.0005*gThread;}
mat3 frameOf(vec3 p,vec3 n,vec2 q){vec3 a=dFdx(p),b=dFdy(p);vec2 c=dFdx(q),d=dFdy(q);vec3 k=cross(b,n),l=cross(n,a),t=k*c.x+l*d.x,o=k*c.y+l*d.y;float m=max(dot(t,t),dot(o,o));m=m==0.?0.:inversesqrt(m);return mat3(t*m,o*m,n);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if(vP.y<uReveal)discard;
vec2 q=vM;vec3 base=diffuseColor.rgb;vec3 fab=texture2D(uFab,q*uFabK.x).rgb;
bool shot=uPh>.5&&vA.w>.5;if(shot)base=panel().rgb;else if(uHas>.5&&uPat>.5)base=texture2D(uSw,q*uSwK).rgb;
else if(uPat>.5&&uPat<1.5)base=mix(base,uCol2,aa(sin(q.x*6.2832/.026)-.15));
else if(uPat>1.5&&uPat<2.5)base=mix(base,uCol2,.7*aa(sin(q.x*6.2832/.02)-.94));
else if(uPat>2.5&&uPat<3.5){float a=aa(sin(q.x*6.2832/.075)-.1),b=aa(sin(q.y*6.2832/.075)-.1);base=mix(base,uCol2,.5*a+.42*b);base=mix(base,base*.6,.6*max(aa(sin(q.x*6.2832/.075+2.2)-.985),aa(sin(q.y*6.2832/.075+2.2)-.985)));}
else if(uPat>3.5&&uPat<4.5){float a=aa(sin(q.x*6.2832/.016)),b=aa(sin(q.y*6.2832/.016));base=mix(uCol2,base,.5*a+.5*b);}
else if(uPat>4.5&&uPat<5.5){vec2 g=q/.022;g.x+=.5*mod(floor(g.y),2.);base=mix(uCol2,base,aa(length(fract(g)-.5)-.16));}
else if(uPat>5.5&&uPat<6.5){float n=vn(q*17.)+.5*vn(q*38.);base=mix(base,uCol2,aa(n-.86));base=mix(base,base*.45,aa(vn(q*15.+7.)+.5*vn(q*35.)-.95));}
else if(uPat>6.5){vec2 g=q/.085;vec2 i=floor(g),f=fract(g)-.5;float r=h21(i),a=atan(f.y+.12*(r-.5),f.x+.12*(h21(i+3.)-.5)),d=length(f);base=mix(base,uCol2,aa(.17+.1*sin(a*5.+r*6.)-d));base=mix(base,mix(base,vec3(1.),.4),aa(.05-d));}
if(uDecOn>.5&&vP.z>uDecZ){vec2 d=(vP.xy-uDecBox.xy)/(uDecBox.zw-uDecBox.xy);if(all(greaterThan(d,vec2(0.)))&&all(lessThan(d,vec2(1.)))){vec4 t=texture2D(uDec,d);base=mix(base,t.rgb,t.a);}}
float e=edgeMm(),sm=seamMm();
if(uFade>.5){float front=smoothstep(.1,.9,abs(vO.z)),th=exp(-pow((vP.y-uSway.z+.17)/.19,2.)),wear=front*th*(.55+.45*vn(q*vec2(16.,5.)))+.3*vn(q*vec2(7.,2.5)+4.)*vn(q*40.);base=mix(base,mix(base*1.55+.045,vec3(dot(base,vec3(.33)))*1.6+.05,.35),clamp(wear*.75,0.,1.));}
if(uSew.z>.5){float rub=exp(-e*e*.35)*step(e,8.)+.5*exp(-pow(abs(sm)-1.2,2.)*.7);base=mix(base,base*1.7+.05,.5*rub*(.4+.6*vn(q*vec2(420.,420.))));}
base*=mix(1.,fab.b*2.,uFabK.z);
gThread=0.;float sw=0.;if(uSew.x>.5)sw=max(sw,line(e-uSew.x,.32));if(uSew.x>.5&&uSew.z>.5)sw=max(sw,line(e-uSew.x-5.,.32));if(uSew.z>.5&&uSew.y>.5)sw=max(sw,max(line(sm-3.,.32),line(sm-8.5,.32)));gThread=sw*dash();base=mix(base,uThread,gThread*(uSew.z>.5?.85:.6));
if(uSew.y>.5)base*=1.-.4*line(sm,.35);
if(uFabK.w>.5)base*=.9+.1*smoothstep(0.,.001,height(q));
diffuseColor.rgb=base*.86;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{if(uFabK.y>0.){vec3 n=vec3(fab.rg*2.-1.,1.);n.xy*=uFabK.y;normal=normalize(frameOf(-vViewPosition,normal,vM)*n);}
float H=height(vM);vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);vec3 g=sign(det)*(dFdx(H)*r1+dFdy(H)*r2);normal=normalize(abs(det)*normal-g*faceDirection);}`)
      .replace('#include <aomap_fragment>', AO)
      .replace('#include <opaque_fragment>', `float edge=smoothstep(.02,.0,vP.y-uReveal)*step(-.05,uReveal);outgoingLight=mix(outgoingLight,uTape*1.1,edge);
#include <opaque_fragment>`);
  };
  m.defines = { ...m.defines, USE_UV: '' }; m.customProgramCacheKey = () => 'cloth8';
  return m;
}

/** Light travels a little way through skin before it comes back out, red furthest, so shadows end softly and warm. */
const lit = (from: string, to: string) => { const a = T.ShaderChunk.lights_physical_pars_fragment; if (!a.includes(from)) throw new Error('three.js lighting changed: ' + from); return a.replace(from, to); };
const FLESH = lit('reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );', 'vec3 W=vec3(.32,.17,.12)*(1.-gH);reflectedLight.directDiffuse+=clamp((vec3(dot(geometryNormal,directLight.direction))+W)/((1.+W)*(1.+.35*W)),0.,1.)*directLight.color*diffuseBRDF*(1.-F);');
/** Skin: a painted map of the whole body, and over the face a photographic one stored relative to the mean skin colour. Tone, facial hair and base layer are applied live. The base layer is part of the body and cannot be switched off. */
export function skin(maps: { skin: T.Texture; mask: T.Texture; face: T.Texture; over: T.Texture | null; pores: T.Texture }, o: { skin: string; hair: string; beard: number; scalp: number; base: string; line: string; split: number }) {
  const m = new T.MeshPhysicalMaterial({ color: '#fff', roughness: 0.5, specularIntensity: 0.5, sheen: 0.1, sheenRoughness: 0.5, sheenColor: new T.Color(o.skin).lerp(new T.Color('#ffb59a'), 0.3) });
  const u = { uMap: { value: maps.skin }, uMask: { value: maps.mask }, uFace: { value: maps.face }, uOver: { value: maps.over }, uPore: { value: maps.pores }, uSkin: { value: new T.Color(o.skin) }, uHair: { value: new T.Color(o.hair) }, uBeard: { value: maps.over ? o.beard : 0 }, uScalp: { value: o.scalp }, uBase: { value: new T.Color(o.base) }, uTop: { value: new T.Color(o.line) }, uSplit: { value: o.split } }; m.userData.top = u.uTop;
  m.defines = { ...m.defines, USE_UV: '' }; m.customProgramCacheKey = () => 'skin6';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM,vF;varying float vY;attribute float aHand;attribute vec2 aFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=uv;vF=aFace;vY=position.y;').replace('#include <project_vertex>', `#include <project_vertex>
{vec4 near=projectionMatrix*vec4(mvPosition.xyz+normalize(-mvPosition.xyz)*.075*aHand,1.);gl_Position.z=near.z/near.w*gl_Position.w;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vM,vF;varying float vY;uniform vec3 uTop;uniform sampler2D uMap,uMask,uFace,uOver,uPore;uniform vec3 uSkin,uHair,uBase;uniform float uBeard,uScalp,uSplit;float gB,gH,gA,gL;
mat3 frameOf(vec3 p,vec3 n,vec2 q){vec3 a=dFdx(p),b=dFdy(p);vec2 c=dFdx(q),d=dFdy(q);vec3 k=cross(b,n),l=cross(n,a),t=k*c.x+l*d.x,o=k*c.y+l*d.y;float m=max(dot(t,t),dot(o,o));m=m==0.?0.:inversesqrt(m);return mat3(t*m,o*m,n);}`).replace('#include <lights_physical_pars_fragment>', FLESH)
      .replace('#include <color_fragment>', `vec4 t=texture2D(uMap,vM),k=texture2D(uMask,vM),f=texture2D(uFace,vF);gB=smoothstep(.12,.2,k.b);gA=f.a;float L=dot(uSkin,vec3(.3,.59,.11));gL=smoothstep(.5,.85,t.g);
vec3 sk=mix(vec3(L),uSkin,.84),c=sk*(1.+(t.r-.5)*mix(1.,.25,gA));vec3 red=sk*mix(vec3(1.0,.6,.6),vec3(.98,.64,.64),smoothstep(.0,.35,L));c=mix(c,red,clamp(t.g*.8,0.,1.));
c*=mix(vec3(1.),pow(f.rgb*2.,vec3(1.06)),gA);c=mix(c,uHair*.9,clamp(t.b*1.25,0.,.93)*(1.-gA));
float sc=clamp(k.r*1.1,0.,1.)*uScalp;c=mix(c,mix(uSkin*.4,uHair,.96),sc);float bh=0.;if(uBeard>0.){vec4 o=texture2D(uOver,vF);float d=clamp(1.-dot(o.rgb,vec3(.667)),0.,1.);bh=o.a*uBeard;c=mix(c,mix(sk*mix(vec3(dot(o.rgb,vec3(.333))),o.rgb,.25)*2.,uHair*.8,smoothstep(.42,.9,d)*.7),bh);bh*=smoothstep(.3,.7,d);}
c=mix(c,mix(uBase,uTop,step(uSplit,vY))*mix(1.,.86,smoothstep(.8,.95,k.b)),gB);gH=max(max(sc,bh),gB);diffuseColor.rgb=c;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec2 q=gA>.02?vF*vec2(15.,12.5):vM*62.;vec3 n=vec3(texture2D(uPore,q).rg*2.-1.,1.);n.xy*=.42*(1.-gB)*(1.-.6*gL);normal=normalize(frameOf(-vViewPosition,normal,q)*n);}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor*=1.-gH;')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(mix(roughness+(t.r-.5)*.4,.33,gL*.8),.92,max(gB,gH*.8));`)
      .replace('#include <aomap_fragment>', '{float o=mix(1.,smoothstep(.12,.62,dot(f.rgb,vec3(.667))),gA*.55);reflectedLight.indirectSpecular*=o;reflectedLight.directSpecular*=o;}');
  };
  return m;
}
export function eye(color: string) {
  const m = new T.MeshPhysicalMaterial({ roughness: 0.3, specularIntensity: 0.3, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.9 }), u = { uIris: { value: new T.Color(color) } };
  m.defines = { ...m.defines, USE_UV: '' }; m.customProgramCacheKey = () => 'eye4';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vM;uniform vec3 uIris;${GLSL_NOISE}`).replace('#include <color_fragment>', `float r=vM.x,a=vM.y;vec3 w=mix(vec3(.40,.365,.335),vec3(.35,.22,.19),smoothstep(.72,1.35,r)+.12*vn(vec2(a*9.,r*14.)));
float f=vn(vec2(a*26.,r*6.))*.6+vn(vec2(a*70.,r*4.))*.4,ring=smoothstep(.2,.3,r)*smoothstep(.36,.26,r);vec3 i=uIris*(.55+1.05*f)*mix(1.35,.75,smoothstep(.2,.5,r))+uIris*ring*.5;
vec3 c=mix(i,uIris*.16,smoothstep(.41,.5,r));c=mix(c,w,smoothstep(.49,.565,r));c=mix(vec3(.008),c,smoothstep(.165,.2,r));
float lid=smoothstep(-.1,.4,.33-sin(a)*r)*smoothstep(1.32,.8,r);diffuseColor.rgb=c*mix(.3,1.,lid);`);
  }; return m;
}
/** Hair: each ribbon carries several separate hairs, cut out per pixel, lit along the strand the way real hair is (two highlights, the second tinted by the hair itself). */
const STRAND = lit('vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', `vec3 hh=normalize(directLight.direction+geometryViewDir);vec3 t1=normalize(gT+geometryNormal*(-.12+gR*.22)),t2=normalize(gT+geometryNormal*(.14+gR*.25));float s1=sqrt(max(0.,1.-pow(dot(t1,hh),2.))),s2=sqrt(max(0.,1.-pow(dot(t2,hh),2.)));vec3 specularBRDF=uShine*(vec3(.034)*pow(s1,120.)+(material.diffuseContribution*1.8+.004)*pow(s2,30.));`);
export function hair(color: string, fall = 99, beard = false, long = false, curl = false) {
  const m = new T.MeshPhysicalMaterial({ color, roughness: beard ? 0.8 : 0.55, side: T.DoubleSide, specularIntensity: beard ? 0.08 : 0.14 }), u = { uClip: { value: 99 }, uFall: { value: fall }, uShine: { value: beard ? 0.35 : 1 }, uN: { value: beard ? 2 : long ? 9 : curl ? 3 : 6 }, uLong: { value: long ? 1 : 0 } };
  m.defines = { ...m.defines, USE_UV: '' }; m.customProgramCacheKey = () => 'hair8'; m.userData.clip = u.uClip;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aX;attribute vec3 aT;varying vec2 vM;varying vec3 vP,vT;varying float vX;uniform float uFall,uLong;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=uv;vP=position;vX=aX;vT=normalMatrix*aT;').replace('#include <project_vertex>', `#include <project_vertex>
{vec4 near=projectionMatrix*vec4(mvPosition.xyz+normalize(-mvPosition.xyz)*mix(.095,.13*smoothstep(-.15,.12,dot(normalize(normalMatrix*normal),normalize(-mvPosition.xyz))),uLong)*smoothstep(uFall,uFall-.05,position.y),1.);gl_Position.z=near.z/near.w*gl_Position.w;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vM;varying vec3 vP,vT;varying float vX;uniform float uClip,uShine,uN,uLong;vec3 gT;float gR;${GLSL_NOISE}`).replace('#include <lights_physical_pars_fragment>', STRAND).replace('#include <color_fragment>', `if(vP.y+vP.z*-.12>uClip)discard;
{float x=vX*uN+.6*sin(vM.y*3.+vM.x*40.)*(vX-.5),i=floor(x),f=abs(fract(x)-.5),h=h21(vec2(i,floor(vM.x*4096.))),len=mix(mix(.62,.86,uLong),1.,h),w=mix(.17,mix(.46,.5,uLong),smoothstep(0.,mix(.22,.035,uLong),vM.y))*mix(1.,.2,smoothstep(mix(.3,.84,uLong),1.,vM.y/len)),p=max(fwidth(x),1e-3),a=clamp((w-f)/p+.5,0.,1.);a=mix(a,min(1.,2.1*w),smoothstep(.7,1.6,p))*step(vM.y,len);
if(a<=.04+.92*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;
gR=h-.5;gT=normalize(vT);diffuseColor.rgb*=(.62+.62*h)*mix(mix(.42,.86,uLong),1.08,smoothstep(0.,mix(.5,.14,uLong),vM.y));}`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <aomap_fragment>', '{float o=mix(mix(.3,.8,uLong),1.,smoothstep(0.,mix(.55,.16,uLong),vM.y));reflectedLight.indirectDiffuse*=o;reflectedLight.indirectSpecular*=o*.5;reflectedLight.directSpecular*=o;}');
  }; return m;
}
