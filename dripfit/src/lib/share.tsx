import { SEASONS, hexOf } from '../data/colors';
import Garment from '../art/Garment';
import { lookOf } from '../twin/Twin3D';
import { recipes } from './color';
import { getImage, loadImg, toBlob, toDataUrl } from './images';
import { toast, type Item, type Placed, type State } from './store';
import { layout, ratioOf } from '../ui/kit';

const POP = '"Archivo Variable", sans-serif', UI = '"Archivo Variable", sans-serif';
async function svgImg(el: React.ReactElement, w: number, h: number) { const { renderToStaticMarkup } = await import('react-dom/server'), m = renderToStaticMarkup(el).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `); return loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(m)); }
/** A photographed piece is only ever drawn from its own photo. If that is gone, the card says so. */
const Gone = ({ w, h }: { w: number; h: number }) => <svg viewBox={`0 0 ${w} ${h}`}><rect width={w} height={h} rx="16" fill="#e6e9ed" /><text x={w / 2} y={h / 2} fontSize="52" fontFamily="sans-serif" textAnchor="middle" fill="#565d67">Photo missing</text></svg>;
async function itemImg(i: Item) { const h = Math.round(600 * ratioOf(i)); if (i.img) { const b = await getImage(i.img); return b ? loadImg(await toDataUrl(b)) : svgImg(<Gone w={600} h={h} />, 600, h); } return svgImg(<Garment {...i} />, 600, 600 * ratioOf(i)); }
async function drawBoard(g: CanvasRenderingContext2D, items: Item[], board: Placed[], x: number, y: number, w: number, h: number, tall: number) {
  // Lay out in the board's own proportions, then scale what's on it to fill the card.
  const ps = [...board].sort((a, b) => a.z - b.z).flatMap((p) => { const it = items.find((i) => i.id === p.id); return it ? [{ it, cx: p.x, cy: p.y * tall, bw: p.w, bh: p.w * ratioOf(it) }] : []; }); if (!ps.length) return;
  const l = Math.min(...ps.map((p) => p.cx - p.bw / 2)), r = Math.max(...ps.map((p) => p.cx + p.bw / 2)), t = Math.min(...ps.map((p) => p.cy - p.bh / 2)), b = Math.max(...ps.map((p) => p.cy + p.bh / 2)), z = Math.min(w / (r - l), h / (b - t));
  for (const p of ps) { const im = await itemImg(p.it), bw = p.bw * z, bh = p.bh * z, k = Math.min(bw / im.width, bh / im.height), iw = im.width * k, ih = im.height * k; g.shadowColor = '#14161a33'; g.shadowBlur = 24; g.shadowOffsetY = 12; g.drawImage(im, x + w / 2 + (p.cx - (l + r) / 2) * z - iw / 2, y + h / 2 + (p.cy - (t + b) / 2) * z - ih / 2, iw, ih); }
  g.shadowColor = 'transparent';
}
const rr = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, f: string) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = f; g.fill(); };
/** A run of tape measure: the DRIPFIT edge. */
function ruler(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) { g.fillStyle = '#ffc81f'; g.fillRect(x, y, w, h); g.fillStyle = '#14161a'; for (let i = 0; i * 12 < w; i++) g.fillRect(x + 6 + i * 12, y, i % 5 ? 1.5 : 2.5, i % 5 ? h * 0.42 : h * 0.72); }
const make = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
function strip(g: CanvasRenderingContext2D, cs: string[], x: number, y: number, w: number, h: number, r: number) { g.save(); g.beginPath(); g.roundRect(x, y, w, h, r); g.clip(); cs.forEach((c, i) => { g.fillStyle = c; g.fillRect(x + (i * w) / cs.length, y, w / cs.length + 1, h); }); g.restore(); }

export async function fitCard(o: { items: Item[]; board?: Placed[]; tall?: number; name: string; score: number; handle: string; twin?: Pick<State, 'profile' | 'dna'> }): Promise<Blob> {
  await document.fonts.ready; const [c, g] = make(1080, 1440), bg = g.createLinearGradient(0, 0, 1080, 1440); bg.addColorStop(0, '#f1f2f4'); bg.addColorStop(1, '#f1f2f4'); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1440); rr(g, 50, 50, 980, 1140, 14, '#ffffff'); ruler(g, 0, 0, 1080, 26);
  if (o.twin) { const t = await loadImg(await (await import('../twin/engine')).snapshot(lookOf(o.twin, o.items), 940, 1100)); g.drawImage(t, 70, 70, 940, 1100); g.fillStyle = '#565d67'; g.font = `600 28px ${UI}`; g.textAlign = 'center'; g.fillText('Approximate 3D preview, not a photo', 540, 1164); g.textAlign = 'left'; } else await drawBoard(g, o.items, o.board ?? layout(o.items), 110, 100, 860, 1040, o.board ? (o.tall ?? 1.3) : 1.3);
  strip(g, [...new Set(o.items.map((i) => i.color))].slice(0, 6), 50, 1218, 980, 40, 6);
  g.fillStyle = '#14161a'; g.font = `760 50px ${UI}`; g.fillText(o.name, 50, 1336, 700); g.fillStyle = '#565d67'; g.font = `560 30px ${UI}`; g.fillText(`@${o.handle || 'me'}  ·  Drip Score ${o.score}`, 50, 1388);
  g.textAlign = 'right'; g.font = `900 46px ${POP}`; g.fillStyle = '#14161a'; g.fillText('DRIPFIT', 1030, 1386); return toBlob(c);
}
export async function dnaCard(s: State, story: boolean): Promise<Blob> {
  await document.fonts.ready; const H = story ? 1920 : 1440, [c, g] = make(1080, H), d = s.dna!, sea = SEASONS.find((x) => x.id === d.season)!, power = sea.power.map(hexOf), neutral = sea.neutrals.map(hexOf), off = story ? 110 : 0;
  const bg = g.createLinearGradient(0, 0, 700, H); bg.addColorStop(0, '#14161a'); bg.addColorStop(1, '#14161a'); g.fillStyle = bg; g.fillRect(0, 0, 1080, H);
  power.forEach((p, i) => { g.fillStyle = p; g.fillRect((i * 1080) / power.length, 0, 1080 / power.length + 1, 22); }); ruler(g, 0, H - 26, 1080, 26);
  const t = (x: string, y: number, f: string, fill = '#fff', cx = 540, max = 960) => { g.textAlign = 'center'; g.font = f; g.fillStyle = fill; g.fillText(x, cx, y, max); };
  g.textAlign = 'left'; g.font = `900 40px ${POP}`; g.fillStyle = '#fff'; g.fillText('DRIP DNA', 60, 96); g.textAlign = 'right'; g.font = `600 34px ${UI}`; g.fillText('@' + (s.profile.handle || 'me'), 1020, 94);
  const ay = 262 + off, r = 128; g.save(); g.beginPath(); g.arc(540, ay, r, 0, 7); g.fillStyle = '#dfe3e8'; g.fill(); g.clip();
  const sb = s.profile.selfie && (await getImage(s.profile.selfie)); if (sb) g.drawImage(await loadImg(await toDataUrl(sb)), 540 - r, ay - r, r * 2, r * 2); else g.drawImage(await loadImg(await (await import('../twin/engine')).snapshot(lookOf(s), 512, 512, { zoom: 4.4 })), 540 - r, ay - r, r * 2, r * 2); g.restore();
  g.lineWidth = 9; power.forEach((p, i) => { g.beginPath(); g.strokeStyle = p; g.arc(540, ay, r + 13, (i / 10) * 6.283 - 1.57, ((i + 0.86) / 10) * 6.283 - 1.57); g.stroke(); });
  let y = ay + 246; t(sea.name, y, `880 100px ${POP}`); y += 34;
  [`${d.undertone} undertone`, `${d.depth} depth`, `${d.contrast} contrast`].forEach((x, i) => { rr(g, 96 + i * 302, y, 286, 58, 6, '#ffffff24'); t(x, y + 39, `640 28px ${UI}`, '#fff', 239 + i * 302, 262); });
  y += 116; [...power, ...neutral].forEach((c, i, l) => { g.fillStyle = c; g.fillRect(90 + (i * 900) / l.length, y, 900 / l.length + 1, 84); });
  y += 126; const ph = story ? 640 : 424; rr(g, 60, y, 960, ph, 12, '#ffffff14'); t('Power colours', y + 58, `700 32px ${UI}`);
  const sh = story ? 104 : 66; power.forEach((p, i) => { const x = 92 + (i % 5) * 182, yy = y + 86 + Math.floor(i / 5) * (sh + 56); rr(g, x, yy, 168, sh, 6, p); g.strokeStyle = '#ffffff55'; g.lineWidth = 2; g.stroke(); t(sea.power[i], yy + sh + 32, `560 24px ${UI}`, '#e6e8eb', x + 84, 170); });
  const rs = recipes(sea.power, sea.neutrals).slice(0, story ? 8 : 4); rs.forEach((q, i) => strip(g, q.colors, 92 + (i % 4) * 228, y + (story ? 440 : 342) + Math.floor(i / 4) * 78, 212, 56, 5));
  g.textAlign = 'left'; g.font = `560 30px ${UI}`; g.fillStyle = '#c9ced6'; g.fillText('Read by Stylo at', 60, H - 128); g.font = `900 60px ${POP}`; g.fillStyle = '#ffc81f'; g.fillText('DRIPFIT', 60, H - 62); return toBlob(c);
}
export function save(b: Blob, name: string) { const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('Saved ' + name); }
export async function share(b: Blob, name: string, text: string) {
  const f = new File([b], name, { type: b.type }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  save(b, name); toast('Sharing isn’t available here, so the image was saved instead');
}
export async function copy(text: string, ok = 'Copied') { try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast('Couldn’t copy. Select the text instead.'); } }
