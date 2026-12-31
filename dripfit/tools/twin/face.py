"""Photographic skin for the head. Synthetic portraits (no real person) are generated to line up with our own head, then the light is taken out using the head's known normals
and the result is unwrapped round the head. Stored as a ratio to the mean skin colour, so every skin tone is applied live. `python face.py male female`"""
import numpy as np, cv2, os, sys
from body import *
from body import BODY_FT
from see import *
NB = 13380; SRC = os.environ.get('FACES_IN', '../ai'); OUT = os.environ.get('OUT', 'glb'); W, H = 704, 832; HALF = .138; TW, TH = 1024, 1024; SPAN = np.radians(118); TALL = .29
def body(g, f):
    b = Body(g, 'regular', FACES[f]); b.legs = 3.4; return b  # the stance the portraits were lined up with
def ref(g):
    """The unwrap is fixed once, on the first face: a cylinder round the head."""
    b = body(g, 'a'); v = b.pose(1); e = np.mean([v[14598:14670].mean(0), v[14670:14742].mean(0)], 0); e = np.array([abs(v[14598:14670].mean(0)[0]), e[1], e[2]]); top = v[:NB, 1].max(); z0 = e[2] - .082
    uv = np.c_[.5 + np.arctan2(v[:NB, 0], v[:NB, 2] - z0) / (2 * SPAN), (top + .004 - v[:NB, 1]) / TALL]; hd = b.W[:NB][:, [b.names.index('head'), b.names.index('neck_01')]].sum(1); return b, v, uv, hd, top, e
def raster(uv, tri, rad):
    F = np.full((TH, TW), -1, int); Z = np.full((TH, TW), -9.); B = np.zeros((TH, TW, 3), np.float32); p_ = uv * [TW, TH]
    for i, t in enumerate(tri):
        p = p_[t]; x0, y0 = np.maximum(np.floor(p.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + 1, [TW, TH])
        if x1 <= x0 or y1 <= y0 or np.ptp(p[:, 0]) > TW * .3: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-9: continue
        a = ((p[1, 1] - p[2, 1]) * (X - p[2, 0]) + (p[2, 0] - p[1, 0]) * (Y - p[2, 1])) / d; b = ((p[2, 1] - p[0, 1]) * (X - p[2, 0]) + (p[0, 0] - p[2, 0]) * (Y - p[2, 1])) / d; c = 1 - a - b; m = (a > -.02) & (b > -.02) & (c > -.02); z = a * rad[t[0]] + b * rad[t[1]] + c * rad[t[2]]; yy, xx = Y.astype(int), X.astype(int); m &= z > Z[yy, xx]; F[yy[m], xx[m]] = i; Z[yy[m], xx[m]] = z[m]; B[yy[m], xx[m]] = np.stack([a, b, c], -1)[m]  # lips over teeth: the outermost surface wins
    return F, B
def flat(im, n, F):
    """Divide out the light: fit second-order harmonics of the normal to log colour, ignoring brows, lips, eyes and beard as outliers, then ease what glow is left."""
    L = np.log(np.clip(cv2.cvtColor(im, cv2.COLOR_BGR2RGB).astype(np.float32) / 255, .01, 1) ** 2.2); x, y, z = n[..., 0], n[..., 1], n[..., 2]; A = np.stack([np.ones_like(x), x, y, z, x * y, y * z, x * z, x * x - y * y, 3 * z * z - 1], -1); m = (F >= 0) & (F < len(BODY_F)); a = A[m][::7]; o = np.empty_like(L)
    for c in range(3):
        l = L[..., c][m][::7]; w = np.ones(len(l))
        for _ in range(12): k = np.linalg.lstsq(a * w[:, None], l * w, rcond=None)[0]; r = l - a @ k; w = np.where(r < 0, 1 / (1 + (r / .1) ** 2), 1 / (1 + (r / .22) ** 2))
        o[..., c] = L[..., c] - A @ k
    M = m.astype(np.float32); Y = o @ np.float32([.3, .59, .11]); ch = np.clip(o - Y[..., None], -.3, .3)
    def b(a, s): a = a if a.ndim == 3 else a[..., None]; q = cv2.GaussianBlur(a * M[..., None], (0, 0), s); return (q if q.ndim == 3 else q[..., None]) / (cv2.GaussianBlur(M, (0, 0), s)[..., None] + 1e-3)
    cl = np.clip(Y, -.2, .3); g1, g2 = b(cl, 30)[..., 0], b(cl, 9)[..., 0]; Y = Y - .9 * g1 - np.where(g2 > g1, .75, .15) * (g2 - g1); Y = np.where(Y > .06, .06 + .22 * np.tanh((Y - .06) / .3), Y)
    ch = .5 * (ch - b(ch, 26)); return np.exp(np.clip(Y, -3, .4)[..., None] + ch) * m[..., None]
def view(g, f, yaw, tag, uv, FB, v):
    p = f'{SRC}/g_{g}_{f}_{yaw}{tag}.png'; z = np.load(f'{SRC}/v_{g}_{f}_{yaw}.npz'); im = cv2.imread(p); alb = flat(im, z['n'], z['F']); F, B = FB; ok = F >= 0; t = BODY_F[np.maximum(F, 0)]; P = (v[t] * B[..., None]).sum(2); a = np.radians(yaw); rt = np.array([np.cos(a), 0, -np.sin(a)]); fw = np.array([np.sin(a), 0, np.cos(a)]); C = z['C']; q = P - C
    X = ((q @ rt) / (HALF * W / H) + 1) / 2 * W - .5; Y = (1 - (q[..., 1]) / HALF) / 2 * H - .5; s = cv2.remap(alb.astype(np.float32), X.astype(np.float32), Y.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT)
    tf = z['F']; dep = np.where((tf >= 0)[..., None], 0, 0); full = np.concatenate([BODY_F, tris(np.isin(GRP, ['helper-l-eye', 'helper-r-eye']))[0]]); D = (v[full[np.maximum(tf, 0)]] * z['b'][..., None]).sum(2) @ fw; D[tf < 0] = -9; dz = cv2.remap(D.astype(np.float32), X.astype(np.float32), Y.astype(np.float32), cv2.INTER_NEAREST, borderValue=-9); vis = (P @ fw) > dz - .004
    c = np.cross(v[t[..., 1]] - v[t[..., 0]], v[t[..., 2]] - v[t[..., 0]]); nz = (c @ fw) / (np.linalg.norm(c, axis=-1) + 1e-12); nz = cv2.GaussianBlur(nz.astype(np.float32), (0, 0), 3); w = np.clip((nz - .22) / .45, 0, 1) ** 1.5 * vis * ok * (s.min(2) > .02); return s, cv2.erode(w.astype(np.float32), np.ones((3, 3)))
def fill(s, w):
    """Push colour outward over eye openings and folds so nothing dark bleeds in."""
    a, b = s * w[..., None], w.copy()
    for k in (2, 4, 8, 16, 32): ga, gb = cv2.GaussianBlur(a, (0, 0), k), cv2.GaussianBlur(b, (0, 0), k); h = np.clip(1 - b * 3, 0, 1); a = a + (ga / (gb[..., None] + 1e-4)) * h[..., None] * .999 * np.minimum(1, gb * 50)[..., None]; b = np.minimum(1, b + h * np.minimum(1, gb * 50))
    return a / (b[..., None] + 1e-4)
def unwrap(g, f, tag=''):
    b, v0, uv, hd, top, e = ref(g); key = f'uv-{g}.npz'; on = hd[BODY_F].min(1) > .5
    if not os.path.exists(key): F, B = raster(uv, BODY_F * on[:, None], np.hypot(v0[:NB, 0], v0[:NB, 2] - e[2] + .082)); np.savez(key, F=F, B=B)
    z = np.load(key); FB = z['F'], z['B']; v = body(g, f).pose(1); s, w = view(g, f, 0, tag, uv, FB, v); acc, tot = s * w[..., None], w.copy(); va = v if f == 'a' else body(g, 'a').pose(1)
    p = f'{SRC}/g_{g}_a_62{tag}.png'
    if not os.path.exists(p): tag2 = '' ; p = f'{SRC}/g_{g}_a_62.png'
    else: tag2 = tag
    if os.path.exists(p):
        s2, w2 = view(g, 'a', 62, tag2, uv, FB, va); w2 = w2 * np.clip((np.arange(TW) - TW / 2) / 90 - .3, 0, 1)[None] * .8
        for S, Q in ((s2, w2), (s2[:, ::-1], w2[:, ::-1])): Q = Q * (1 - np.clip(w * 1.6, 0, 1)) ; acc += S * Q[..., None]; tot += Q
    alb = acc / (tot[..., None] + 1e-4); conf = np.clip(tot * 2.2, 0, 1); return alb, tot, conf, (uv, top, e, FB, v0)
def soften(im, F, beard=None, lips=None, eye=None):
    """What is left of the studio light sits in the eye sockets, under the nose and round the mouth. Lift it, but keep brows, lashes and nostrils. A clean shave also loses the fine dark grain of stubble."""
    m = (F >= 0).astype(np.float32); Y = np.log(np.clip(im @ np.float32([.3, .59, .11]), .02, 3)); w = m * np.clip((Y + 1.25) / .5, 0, 1)
    def b(a, s, w=w): return cv2.GaussianBlur(a * w, (0, 0), s) / (cv2.GaussianBlur(w, (0, 0), s) + 1e-3)
    lo = b(Y, 11); up = np.where(lo < 0, -.62 * lo, -.35 * lo); up = b(up, 5, m); hair = np.clip((-Y - .95) / .5, 0, 1); hair = cv2.GaussianBlur(hair.astype(np.float32), (0, 0), 1.5); out = im * np.exp(up * (1 - .6 * hair))[..., None]
    if eye is not None:  # the socket itself: skin, not make-up. Only the last millimetre at the lashes stays dark
        Y1 = np.log(np.clip(out @ np.float32([.3, .59, .11]), .02, 3)); lift = np.where(Y1 < -.1, -.72 * (Y1 + .1), 0); out = out * np.exp(lift * eye)[..., None]
    if beard is not None:
        z = np.clip(cv2.GaussianBlur(cv2.dilate(beard, np.ones((31, 31))), (0, 0), 14) * 1.3, 0, 1) * (1 - lips); Y2 = np.log(np.clip(out @ np.float32([.3, .59, .11]), .02, 3)); q = b(np.clip(Y2, -.25, .2), 16, m); fine = np.clip(Y2 - b(Y2, 5, m), -.07, .07); want = .35 * q + .5 * fine + .02; out = out * (1 - z[..., None]) + np.exp(want)[..., None] * (1 + .5 * (out / np.exp(Y2)[..., None] - 1)) * z[..., None]
    return out
def anat(g, name, ch, F, B):
    """A channel of the painted body map, moved into the face unwrap."""
    mk = cv2.imread(f'{OUT}/{g}/{name}.webp')[..., ch].astype(np.float32) / 255; t2 = BODY_FT[np.maximum(F, 0)]; U = (np.c_[VT[:, 0], 1 - VT[:, 1]][t2] * B[..., None]).sum(2) * mk.shape[0]; return cv2.remap(mk, U[..., 0].astype(np.float32), U[..., 1].astype(np.float32), cv2.INTER_LINEAR) * (F >= 0)
def save(p, rgb, a, q=84):
    cv2.imwrite(p, (np.clip(np.concatenate([rgb[..., ::-1], a[..., None]], -1), 0, 1) * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q]); print(p, os.path.getsize(p) // 1024, 'KB', flush=True)
def pores(p, n=512, k=1500):
    """Skin relief, tiling: pits at the pores joined by the fine creases between them."""
    rng = np.random.default_rng(4); from scipy.spatial import cKDTree; q = rng.random((k, 2)); q = np.concatenate([q + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); Y, X = np.meshgrid((np.arange(n) + .5) / n, (np.arange(n) + .5) / n, indexing='ij'); d = cKDTree(q).query(np.c_[X.ravel(), Y.ravel()], k=2)[0].reshape(n, n, 2) * np.sqrt(k)
    crease = np.exp(-((d[..., 1] - d[..., 0]) / .16) ** 2); h = -.55 * crease - .9 * np.exp(-(d[..., 0] / .26) ** 2) + .25 * np.cos(np.minimum(d[..., 0], 1) * np.pi)
    h = cv2.GaussianBlur(np.tile(h, (3, 3)), (0, 0), 1.3)[n:2 * n, n:2 * n]; gx, gy = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * 2.2, (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 2.2; N = np.stack([gx, -gy, np.ones_like(h)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); im = (N * .5 + .5) * 255; im = im[..., ::-1]; im[..., 0] = 255; os.makedirs(os.path.dirname(p), exist_ok=True); cv2.imwrite(p, im.round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80]); print(p, os.path.getsize(p) // 1024, 'KB')
if __name__ == '__main__':
    pores(f'{OUT}/fabric/pores.webp')
    for g in sys.argv[1:]:
        os.makedirs(f'{OUT}/{g}', exist_ok=True); clean = None
        for f in FACES:
            if not os.path.exists(f'{SRC}/g_{g}_{f}_0.png'): continue
            alb, tot, conf, (uv, top, e, (F, B), v0) = unwrap(g, f); b = ref(g)[0]; hd = b.W[:NB][:, b.names.index('head')].sum() * 0 + b.W[:NB][:, b.names.index('head')]; t = BODY_F[np.maximum(F, 0)]; P = (v0[t] * B[..., None]).sum(2); h = (hd[t] * B).sum(2)
            im = fill(alb, np.clip(tot, 0, 1)); n = np.median(im[(conf > .8) & (h > .9)], 0); im = im / n.mean(); lip = np.clip((cv2.GaussianBlur(anat(g, 'skin', 1, F, B), (0, 0), 2) - .45) / .25, 0, 1); ex = np.abs(P[..., 0]) - abs(e[0]); ey = P[..., 1] - e[1]; op = np.hypot(ex / .0165, (ey - .0005) / np.where(ey > 0, .0072, .0066)); socket = np.clip((op - 1.02) / .22, 0, 1) * np.clip((1.75 - np.hypot(ex / .019, (ey + .003) / .0125)) / .5, 0, 1) * np.clip((.0128 - .0 - ey) / .003, 0, 1); im = soften(im, F, anat(g, 'mask', 1, F, B), lip, socket)
            a = conf * np.clip((h - .55) / .35, 0, 1) * np.clip((top - .028 - P[..., 1]) / .02, 0, 1); a = cv2.GaussianBlur(cv2.erode(a.astype(np.float32), np.ones((9, 9))), (0, 0), 7); a = np.where(F >= 0, a, 0); save(f'{OUT}/{g}/face-{f}.webp', im * .5, np.where(F >= 0, a, cv2.GaussianBlur(a.astype(np.float32), (0, 0), 5)))
            if g == 'male' and f == 'a':  # facial hair, generated on the same head, kept only where hair grows
                mk = cv2.dilate(anat(g, 'mask', 1, F, B), np.ones((25, 25)))
                for tag, name in (('_stub', 'stubble'), ('_beard', 'beard'), ('_short', 'trim'), ('_mous', 'moustache')):
                    if not os.path.exists(f'{SRC}/g_male_a_0{tag}.png'): continue
                    al, to, co, _ = unwrap(g, 'a', tag); q = fill(al, np.clip(to, 0, 1)); q = q / np.median(q[(co > .8) & (h > .9) & (mk < .05)], 0).mean(); w = mk * co if tag != '_mous' else mk * co * np.clip((P[..., 1] - (e[1] - .073)) / .004, 0, 1) * np.clip((.036 - np.abs(P[..., 0])) / .006, 0, 1) * (P[..., 2] > e[2] - .02); w = cv2.GaussianBlur(w.astype(np.float32), (0, 0), 8); save(f'{OUT}/male/over-{name}.webp', q * .5, np.where(F >= 0, w, 0))
