import { SEASONS, hexOf } from '../data/colors';
import Garment from '../art/Garment';
import Stylo from '../art/Stylo';
import Twin from '../art/Twin';
import { recipes } from './color';
import { getImage, loadImg, toBlob, toDataUrl } from './images';
import { toast, type Item, type Placed, type State } from './store';
import { layout, ratioOf } from '../ui/kit';

const POP = '"Rubik Variable", sans-serif', UI = '"Onest Variable", sans-serif';
async function svgImg(el: React.ReactElement, w: number, h: number) { const { renderToStaticMarkup } = await import('react-dom/server'), m = renderToStaticMarkup(el).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `); return loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(m)); }
async function itemImg(i: Item) { if (i.img) { const b = await getImage(i.img); if (b) return loadImg(await toDataUrl(b)); } return svgImg(<Garment {...i} />, 600, 600 * ratioOf(i)); }
async function drawBoard(g: CanvasRenderingContext2D, items: Item[], board: Placed[], x: number, y: number, w: number, h: number, tall: number) {
  // Lay out in the board's own proportions, then scale what's on it to fill the card.
  const ps = [...board].sort((a, b) => a.z - b.z).flatMap((p) => { const it = items.find((i) => i.id === p.id); return it ? [{ it, cx: p.x, cy: p.y * tall, bw: p.w, bh: p.w * ratioOf(it) }] : []; }); if (!ps.length) return;
  const l = Math.min(...ps.map((p) => p.cx - p.bw / 2)), r = Math.max(...ps.map((p) => p.cx + p.bw / 2)), t = Math.min(...ps.map((p) => p.cy - p.bh / 2)), b = Math.max(...ps.map((p) => p.cy + p.bh / 2)), z = Math.min(w / (r - l), h / (b - t));
  for (const p of ps) { const im = await itemImg(p.it), bw = p.bw * z, bh = p.bh * z, k = Math.min(bw / im.width, bh / im.height), iw = im.width * k, ih = im.height * k; g.shadowColor = '#0e143033'; g.shadowBlur = 24; g.shadowOffsetY = 12; g.drawImage(im, x + w / 2 + (p.cx - (l + r) / 2) * z - iw / 2, y + h / 2 + (p.cy - (t + b) / 2) * z - ih / 2, iw, ih); }
  g.shadowColor = 'transparent';
}
const rr = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, f: string) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = f; g.fill(); };
const make = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
function strip(g: CanvasRenderingContext2D, cs: string[], x: number, y: number, w: number, h: number, r: number) { g.save(); g.beginPath(); g.roundRect(x, y, w, h, r); g.clip(); cs.forEach((c, i) => { g.fillStyle = c; g.fillRect(x + (i * w) / cs.length, y, w / cs.length + 1, h); }); g.restore(); }

export async function fitCard(o: { items: Item[]; board?: Placed[]; tall?: number; name: string; score: number; handle: string; twin?: Pick<State, 'profile' | 'dna'> }): Promise<Blob> {
  await document.fonts.ready; const [c, g] = make(1080, 1440), bg = g.createLinearGradient(0, 0, 1080, 1440); bg.addColorStop(0, '#e4f7fb'); bg.addColorStop(0.5, '#eef2ff'); bg.addColorStop(1, '#f3fcc9'); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1440); rr(g, 50, 50, 980, 1140, 54, '#ffffffd9');
  if (o.twin) { const t = await svgImg(<Twin s={o.twin} items={o.items.filter((i) => !i.img)} />, 440, 1048); g.drawImage(t, 320, 90, 440, 1048); } else await drawBoard(g, o.items, o.board ?? layout(o.items), 110, 100, 860, 1040, o.board ? (o.tall ?? 1.3) : 1.3);
  strip(g, [...new Set(o.items.map((i) => i.color))].slice(0, 6), 50, 1222, 980, 40, 20);
  g.fillStyle = '#0e1430'; g.font = `800 54px ${UI}`; g.fillText(o.name, 50, 1336, 700); g.fillStyle = '#586180'; g.font = `560 30px ${UI}`; g.fillText(`@${o.handle || 'me'}  ·  Drip Score ${o.score}`, 50, 1388);
  g.textAlign = 'right'; g.font = `italic 900 52px ${POP}`; g.fillStyle = '#2447f9'; g.fillText('DRIPFIT', 1030, 1380); return toBlob(c);
}
export async function dnaCard(s: State, story: boolean): Promise<Blob> {
  await document.fonts.ready; const H = story ? 1920 : 1440, [c, g] = make(1080, H), d = s.dna!, sea = SEASONS.find((x) => x.id === d.season)!, power = sea.power.map(hexOf), neutral = sea.neutrals.map(hexOf), off = story ? 110 : 0;
  const bg = g.createLinearGradient(0, 0, 700, H); bg.addColorStop(0, '#0a1138'); bg.addColorStop(0.55, '#1b34c4'); bg.addColorStop(1, '#0f7f9c'); g.fillStyle = bg; g.fillRect(0, 0, 1080, H);
  for (let i = 0; i < 110; i++) { g.globalAlpha = 0.05 + (i % 5) * 0.022; rr(g, ((i * 7919) % 27) * 40 + 4, ((i * 104729) % (H / 40)) * 40, 32, 32, 7, [...power, '#ffffff'][i % 11]); } g.globalAlpha = 1;
  const t = (x: string, y: number, f: string, fill = '#fff', cx = 540, max = 960) => { g.textAlign = 'center'; g.font = f; g.fillStyle = fill; g.fillText(x, cx, y, max); };
  g.textAlign = 'left'; g.font = `italic 900 42px ${POP}`; g.fillStyle = '#fff'; g.fillText('DRIP DNA', 60, 96); g.textAlign = 'right'; g.font = `600 34px ${UI}`; g.fillText('@' + (s.profile.handle || 'me'), 1020, 94);
  const ay = 262 + off, r = 128; g.save(); g.beginPath(); g.arc(540, ay, r, 0, 7); g.fillStyle = '#c9f3f3'; g.fill(); g.clip();
  const sb = s.profile.selfie && (await getImage(s.profile.selfie)); if (sb) g.drawImage(await loadImg(await toDataUrl(sb)), 540 - r, ay - r, r * 2, r * 2); else g.drawImage(await svgImg(<Twin s={s} />, 520, 1238), 540 - 260, ay - r - 4, 520, 1238); g.restore();
  g.lineWidth = 9; power.forEach((p, i) => { g.beginPath(); g.strokeStyle = p; g.arc(540, ay, r + 13, (i / 10) * 6.283 - 1.57, ((i + 0.86) / 10) * 6.283 - 1.57); g.stroke(); });
  let y = ay + 246; t(sea.name, y, `italic 900 104px ${POP}`); y += 34;
  [`${d.undertone} undertone`, `${d.depth} depth`, `${d.contrast} contrast`].forEach((x, i) => { rr(g, 96 + i * 302, y, 286, 58, 29, '#ffffff24'); t(x, y + 39, `640 28px ${UI}`, '#fff', 239 + i * 302, 262); });
  y += 116; const all = [...power, ...neutral]; for (let i = 0; i < 22; i++) { const x = 90 + i * 43, a = i * 0.62, y1 = y + 40 + Math.sin(a) * 34, y2 = y + 40 - Math.sin(a) * 34; g.strokeStyle = '#ffffff40'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y2); g.stroke(); [[y1, all[i % 12], 15 + Math.cos(a) * 4], [y2, all[(i + 5) % 12], 15 - Math.cos(a) * 4]].forEach(([yy, f, q]) => { g.beginPath(); g.arc(x, yy as number, q as number, 0, 7); g.fillStyle = f as string; g.fill(); g.strokeStyle = '#fff'; g.stroke(); }); }
  y += 126; const ph = story ? 640 : 424; rr(g, 60, y, 960, ph, 44, '#ffffff1f'); t('Power colours', y + 58, `700 32px ${UI}`);
  const sh = story ? 104 : 66; power.forEach((p, i) => { const x = 92 + (i % 5) * 182, yy = y + 86 + Math.floor(i / 5) * (sh + 56); rr(g, x, yy, 168, sh, 20, p); g.strokeStyle = '#ffffff55'; g.lineWidth = 2; g.stroke(); t(sea.power[i], yy + sh + 32, `560 24px ${UI}`, '#e6ecff', x + 84, 170); });
  const rs = recipes(sea.power, sea.neutrals).slice(0, story ? 8 : 4); rs.forEach((q, i) => strip(g, q.colors, 92 + (i % 4) * 228, y + (story ? 440 : 342) + Math.floor(i / 4) * 78, 212, 56, 16));
  const st = await svgImg(<Stylo />, 230, 242); g.drawImage(st, 800, H - 260, 210, 221); g.textAlign = 'left'; g.font = `560 30px ${UI}`; g.fillStyle = '#cfe0ff'; g.fillText('Read by Stylo at', 60, H - 116); g.font = `italic 900 64px ${POP}`; g.fillStyle = '#d4f53c'; g.fillText('DRIPFIT', 60, H - 52); return toBlob(c);
}
export function save(b: Blob, name: string) { const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('Saved ' + name); }
export async function share(b: Blob, name: string, text: string) {
  const f = new File([b], name, { type: b.type }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  save(b, name); toast('Sharing isn’t available here, so the image was saved instead');
}
export async function copy(text: string, ok = 'Copied') { try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast('Couldn’t copy. Select the text instead.'); } }
