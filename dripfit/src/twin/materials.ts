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
const METALISH = ['watch', 'bracelet', 'necklace', 'ring', 'belt'];
export type Reveal = { value: number };
/** Layers never fight for the same pixel: each one is drawn a hair closer to the camera than the one below it. `z` is that step in metres. */
const layered = (v: string) => v.replace('#include <common>', '#include <common>\nuniform float uLayer;').replace('#include <project_vertex>', `#include <project_vertex>
{float facing=dot(normalize(transformedNormal),normalize(-mvPosition.xyz));vec4 near=projectionMatrix*vec4(mvPosition.xyz+normalize(-mvPosition.xyz)*uLayer*smoothstep(-.35,-.1,facing),1.);gl_Position.z=near.z/near.w*gl_Position.w;}`);
// Neutral tone mapping deepens colours to make up for glossy reflections. Cloth is matt, so most of that step is left out and a garment keeps the colour it was photographed in.
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
 color *= toneMappingExposure; float x = min(color.r, min(color.g, color.b)); color -= .3 * (x < .08 ? x - 6.25 * x * x : .04);
 float peak = max(color.r, max(color.g, color.b)); if (peak < .76) return color; float d = 1. - .76, q = 1. - d * d / (peak + d - .76); color *= q / peak; return mix(color, vec3(q), 1. - 1. / (.15 * (peak - q) + 1.)); }`);

/** Cloth. Colour, pattern and weave are applied here at draw time, so one model serves every colour a person owns. */
export type Decal = { map: T.Texture; box: [number, number, number, number]; z: number };
export function cloth(it: Item, part: Part, reveal: Reveal, swatch?: T.Texture | null, layer = 0, decal?: Decal | null) {
  const shoe = ['sneakers', 'hightops', 'loafers', 'derbies', 'boots', 'sandals'].includes(it.kind), [ro, sheen, weave] = ROUGH[it.material] ?? ROUGH.Cotton, c = it.color;
  const second = it.color2 ?? (shoe ? '#f4f3ee' : it.kind === 'watch' ? '#33363c' : it.kind === 'hoodie' || it.kind === 'joggers' ? shade(c, 0.55) : shade(c, -0.35));
  const metal = part === 3 && (METALISH.includes(it.kind) || ['jeans', 'denimjacket', 'cargos'].includes(it.kind));
  const col = part === 3 ? (metal ? (METALISH.includes(it.kind) && it.kind !== 'belt' ? c : '#b9bbbd') : shoe ? (it.kind === 'derbies' ? shade(c, -0.4) : '#f6f5f1') : ['blazer', 'coat'].includes(it.kind) ? shade(c, -0.45) : '#efece2')
    : part === 5 ? (['sneakers', 'hightops'].includes(it.kind) ? '#f3f2ec' : '#241c18') : part === 6 ? '#14161a' : part === 4 ? second : part === 2 && it.kind === 'boots' ? '#1b1b1d' : part === 1 && it.kind === 'sneakers' ? (it.color2 ?? shade(c, c < '#888888' ? 0.1 : -0.06)) : c;
  const m = new T.MeshPhysicalMaterial({ color: col, side: T.DoubleSide, roughness: ro, metalness: metal ? 0.9 : 0, sheen: part < 3 ? sheen * 0.6 : 0, sheenRoughness: 0.6, sheenColor: new T.Color(shade(col, 0.35)), specularIntensity: it.material === 'Leather' ? 0.8 : 0.35, envMapIntensity: metal ? 1.6 : 1 });
  if (part === 3) m.roughness = metal ? 0.24 : 0.4; if (part === 5) m.roughness = 0.75;
  if (part === 6) { m.roughness = 0.08; m.transparent = true; m.opacity = 0.82; m.envMapIntensity = 1.8; }
  if (part === 0 && it.kind === 'watch') { m.roughness = 0.2; m.color.set(it.color2 ?? '#1b2230'); }
  const cloths = part <= 2 || part === 4, pat = cloths && part !== 2 && part !== 4 && !shoe ? PAT[it.pattern === 'graphic' ? 'plain' : it.pattern] ?? 0 : 0;
  const u = { uLayer: { value: layer }, uPat: { value: pat }, uCol2: { value: new T.Color(it.color2 ?? shade(c, 0.72)) }, uWeave: { value: cloths && !shoe && !['watch', 'glasses', 'belt'].includes(it.kind) ? weave : 0 }, uKnit: { value: ['Knit', 'Wool'].includes(it.material) && ['knit', 'turtleneck', 'beanie', 'scarf', 'cardigan'].includes(it.kind) ? 1 : 0 }, uRib: { value: part === 2 && !shoe ? 1 : 0 }, uDenim: { value: it.material === 'Denim' && part < 2 ? 1 : 0 }, uCord: { value: it.material === 'Corduroy' && part < 2 ? 1 : 0 }, uSw: { value: swatch ?? null }, uHas: { value: swatch && cloths ? 1 : 0 }, uReveal: reveal, uTape: { value: new T.Color('#ffc400') }, uDec: { value: decal?.map ?? null }, uDecOn: { value: decal && part < 2 ? 1 : 0 }, uDecBox: { value: new T.Vector4(...(decal?.box ?? [0, 0, 1, 1])) }, uDecZ: { value: decal?.z ?? 9 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM;varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=uv;vP=position;');s.vertexShader = layered(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vM;varying vec3 vP;uniform float uPat,uWeave,uKnit,uRib,uDenim,uCord,uHas,uReveal;uniform vec3 uCol2,uTape;uniform sampler2D uSw,uDec;uniform float uDecOn,uDecZ;uniform vec4 uDecBox;${GLSL_NOISE}
float height(vec2 p){float f=1.-smoothstep(.0,.0022,fwidth(p.x)+fwidth(p.y));float h=0.;
 if(uRib>.5)h+=.0011*abs(sin(p.x*620.))*(1.-smoothstep(.0,.004,fwidth(p.x)));
 else if(uKnit>.5)h+=.0009*abs(sin(p.x*520.+1.2*abs(sin(p.y*420.))))*(1.-smoothstep(.0,.004,fwidth(p.x)));
 else if(uCord>.5)h+=.0010*abs(sin(p.x*900.))*(1.-smoothstep(.0,.003,fwidth(p.x)));
 else if(uDenim>.5)h+=.00035*sin((p.x+p.y)*3600.)*f;
 else h+=.00016*uWeave*(sin(p.x*4200.)*sin(p.y*4200.))*f;
 return h+.0004*uWeave*vn(p*240.)*f;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if(vP.y<uReveal)discard;
vec2 q=vM;vec3 base=diffuseColor.rgb;
if(uHas>.5&&uPat>.5){base=texture2D(uSw,q/.24).rgb;}
else if(uPat>.5&&uPat<1.5)base=mix(base,uCol2,aa(sin(q.x*6.2832/.026)-.15));
else if(uPat>1.5&&uPat<2.5)base=mix(base,uCol2,.7*aa(sin(q.x*6.2832/.02)-.94));
else if(uPat>2.5&&uPat<3.5){float a=aa(sin(q.x*6.2832/.075)-.1),b=aa(sin(q.y*6.2832/.075)-.1);base=mix(base,uCol2,.5*a+.42*b);base=mix(base,base*.6,.6*max(aa(sin(q.x*6.2832/.075+2.2)-.985),aa(sin(q.y*6.2832/.075+2.2)-.985)));}
else if(uPat>3.5&&uPat<4.5){float a=aa(sin(q.x*6.2832/.016)),b=aa(sin(q.y*6.2832/.016));base=mix(uCol2,base,.5*a+.5*b);}
else if(uPat>4.5&&uPat<5.5){vec2 g=q/.022;g.x+=.5*mod(floor(g.y),2.);base=mix(uCol2,base,aa(length(fract(g)-.5)-.16));}
else if(uPat>5.5&&uPat<6.5){float n=vn(q*17.)+.5*vn(q*38.);base=mix(base,uCol2,aa(n-.86));base=mix(base,base*.45,aa(vn(q*15.+7.)+.5*vn(q*35.)-.95));}
else if(uPat>6.5){vec2 g=q/.085;vec2 i=floor(g),f=fract(g)-.5;float r=h21(i),a=atan(f.y+.12*(r-.5),f.x+.12*(h21(i+3.)-.5)),d=length(f);base=mix(base,uCol2,aa(.17+.1*sin(a*5.+r*6.)-d));base=mix(base,mix(base,vec3(1.),.4),aa(.05-d));}
if(uDecOn>.5&&vP.z>uDecZ){vec2 d=(vP.xy-uDecBox.xy)/(uDecBox.zw-uDecBox.xy);if(all(greaterThan(d,vec2(0.)))&&all(lessThan(d,vec2(1.)))){vec4 t=texture2D(uDec,d);base=mix(base,t.rgb,t.a);}}
if(uDenim>.5){float t=.5+.5*sin((q.x+q.y)*3600.);float f=1.-smoothstep(.0,.0009,fwidth(q.x)+fwidth(q.y));base*=mix(1.,.86+.26*t,f);base=mix(base,base*1.35+.03,.55*vn(q*vec2(9.,3.)+3.)*vn(q*70.));}
base*=.965+.07*vn(q*vec2(1100.,1100.)*.35);
if(uKnit>.5||uRib>.5)base*=.93+.07*smoothstep(0.,.001,height(q));
diffuseColor.rgb=base;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{float H=height(vM);vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);vec3 g=sign(det)*(dFdx(H)*r1+dFdy(H)*r2);normal=normalize(abs(det)*normal-g*faceDirection);}`)
      .replace('#include <opaque_fragment>', `float edge=smoothstep(.02,.0,vP.y-uReveal)*step(-.05,uReveal);outgoingLight=mix(outgoingLight,uTape*1.1,edge);
#include <opaque_fragment>`);
  };
  m.defines = { ...m.defines, USE_UV: '' }; m.customProgramCacheKey = () => 'cloth5';
  return m;
}

/** Skin: one painted map per sex, tinted live. The neutral base layer is part of the body and cannot be switched off. */
export function skin(maps: { skin: T.Texture; mask: T.Texture }, o: { skin: string; hair: string; beard: number; scalp: number; base: string; line: string }) {
  const m = new T.MeshPhysicalMaterial({ color: '#fff', roughness: 0.56, specularIntensity: 0.42, sheen: 0.16, sheenRoughness: 0.45, sheenColor: new T.Color(o.skin).lerp(new T.Color('#ff9a80'), 0.3) });
  const u = { uMap: { value: maps.skin }, uMask: { value: maps.mask }, uSkin: { value: new T.Color(o.skin) }, uHair: { value: new T.Color(o.hair) }, uBeard: { value: o.beard }, uScalp: { value: o.scalp }, uBase: { value: new T.Color(o.base) }, uTop: { value: new T.Color(o.line) } }; m.userData.top = u.uTop;
  m.defines = { ...m.defines, USE_UV: '' }; m.customProgramCacheKey = () => 'skin5';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM;varying float vY;attribute float aHand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=uv;vY=position.y;').replace('#include <project_vertex>', `#include <project_vertex>
{vec4 near=projectionMatrix*vec4(mvPosition.xyz+normalize(-mvPosition.xyz)*.075*aHand,1.);gl_Position.z=near.z/near.w*gl_Position.w;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vM;varying float vY;uniform vec3 uTop;uniform sampler2D uMap,uMask;uniform vec3 uSkin,uHair,uBase;uniform float uBeard,uScalp;float gB,gH;`)
      .replace('#include <color_fragment>', `vec4 t=texture2D(uMap,vM),k=texture2D(uMask,vM);gB=smoothstep(.12,.2,k.b);float L=dot(uSkin,vec3(.3,.59,.11));
vec3 c=uSkin*(1.+(t.r-.5)*1.15);vec3 red=uSkin*mix(vec3(1.06,.56,.54),vec3(1.0,.62,.6),smoothstep(.0,.35,L));c=mix(c,red,clamp(t.g*.95,0.,1.));
c=mix(c,uHair*.9,clamp(t.b*1.25,0.,.93));c=mix(c,mix(uSkin*.4,uHair,.985),clamp(k.r*1.15,0.,1.)*uScalp);c=mix(c,mix(uSkin*.5,uHair,.85),k.g*uBeard);
c=mix(c,mix(uBase,uTop,step(1.08,vY))*mix(1.,.86,smoothstep(.8,.95,k.b)),gB);gH=max(max(k.r*uScalp,k.g*uBeard),gB);diffuseColor.rgb=mix(vec3(dot(c,vec3(.3,.59,.11))),c,mix(.84,1.,gH));`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor*=1.-gH;')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(roughness-.22*smoothstep(.55,.9,t.g)+(t.r-.5)*.5,.92,gB);`);
  };
  return m;
}
export function eye(color: string) {
  const m = new T.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.8 }), u = { uIris: { value: new T.Color(color) } };
  m.defines = { ...m.defines, USE_UV: '' }; m.customProgramCacheKey = () => 'eye3';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vM;uniform vec3 uIris;${GLSL_NOISE}`).replace('#include <color_fragment>', `float r=vM.x;vec3 w=mix(vec3(.80,.77,.74),vec3(.66,.5,.46),smoothstep(.75,1.4,r));float f=vn(vec2(vM.y*22.,r*7.))*.6+vn(vec2(vM.y*60.,r*3.))*.4;vec3 i=uIris*(.65+.9*f)*mix(1.5,.7,smoothstep(.2,.5,r));
vec3 c=mix(i,uIris*.18,smoothstep(.42,.52,r));c=mix(c,w,smoothstep(.505,.56,r));c=mix(vec3(.012),c,smoothstep(.17,.21,r));diffuseColor.rgb=c*mix(.62,1.,smoothstep(-.9,.2,-sin(vM.y)*r));`);
  }; return m;
}
export function hair(color: string, fall = 99, beard = false) {
  const m = new T.MeshPhysicalMaterial({ color, roughness: beard ? 0.85 : 0.42, side: T.DoubleSide, specularIntensity: beard ? 0.1 : 0.55, sheen: beard ? 0 : 0.5, sheenRoughness: 0.35, sheenColor: new T.Color(shade(color, 0.3)) }), u = { uClip: { value: 99 }, uFall: { value: fall } };
  m.defines = { ...m.defines, USE_UV: '' }; m.customProgramCacheKey = () => 'hair4'; m.userData.clip = u.uClip;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM;varying vec3 vP;uniform float uFall;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=uv;vP=position;').replace('#include <project_vertex>', `#include <project_vertex>
{vec4 near=projectionMatrix*vec4(mvPosition.xyz+normalize(-mvPosition.xyz)*.095*smoothstep(uFall,uFall-.05,position.y),1.);gl_Position.z=near.z/near.w*gl_Position.w;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vM;varying vec3 vP;uniform float uClip;').replace('#include <color_fragment>', 'if(vP.y+vP.z*-.12>uClip)discard;diffuseColor.rgb*=(.55+.75*vM.x)*mix(.5,1.12,smoothstep(0.,.55,vM.y));').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);');
  }; return m;
}
