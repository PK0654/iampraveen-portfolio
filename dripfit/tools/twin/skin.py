"""Body GLBs and skin maps. R=tone detail, G=redness, B=brow+scalp hair, A unused. Regions in _MAT: scalp, beard, base layer."""
import numpy as np, sys, os, json, cv2
from garments import *
from garments import _b
from body import BODY_FT
S = 1024
def paint(c, val, faces, ft, size=S):
    """Rasterise a per-vertex scalar into UV space."""
    img = np.zeros((size, size), np.float32); cov = np.zeros((size, size), np.uint8); uv = np.c_[VT[:, 0], 1 - VT[:, 1]] * size
    for t, u in zip(faces, ft):
        p = uv[u]; x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int) + 1; x0, y0 = max(x0, 0), max(y0, 0); X, Y = np.meshgrid(np.arange(x0, min(x1, size)) + .5, np.arange(y0, min(y1, size)) + .5)
        d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-9: continue
        a = ((p[1, 1] - p[2, 1]) * (X - p[2, 0]) + (p[2, 0] - p[1, 0]) * (Y - p[2, 1])) / d; b = ((p[2, 1] - p[0, 1]) * (X - p[2, 0]) + (p[0, 0] - p[2, 0]) * (Y - p[2, 1])) / d; g = 1 - a - b; m = (a > -.03) & (b > -.03) & (g > -.03); yy, xx = Y[m].astype(int), X[m].astype(int); img[yy, xx] = (a * val[t[0]] + b * val[t[1]] + g * val[t[2]])[m]; cov[yy, xx] = 1
    return img, cov
def body(c):
    g = c.g; P = BODY_F; T = BODY_FT; x = c.x1; e = B_eye(c); pos = []
    # texel -> position on the body, so every feature is painted by anatomy rather than by hand
    H = 2048
    for i in range(3): im, cv = paint(c, x[:, i], P, T, H); pos.append(im)
    X, Y, Z = pos; k = np.ones((5, 5), np.uint8); cov = cv > 0
    lab = np.isin(c.V.lab, 5).astype(float); head, _ = paint(c, lab, P, T, H); nz, _ = paint(c, c.n1[:, 2], P, T, H); hand, _ = paint(c, (c.B.W[:NB][:, [i for i, n in enumerate(c.B.names) if n.split('_')[0] in ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')]].sum(1)), P, T, H)
    D = os.environ.get('MPFB2', 'an/anny/data/mpfb2') + '/textures/mpfb_'; tex = lambda n: cv2.resize(cv2.imread(D + n + '.jpg', 0), (H, H)).astype(np.float32) / 255
    lips, lids, nails, ears = tex('lips'), tex('eyelids'), np.maximum(tex('fingernails'), tex('toenails')), tex('ears'); aur = tex('aureolae')
    rng = np.random.default_rng(3); N_ = lambda s: (lambda a: (a - a.mean()) / a.std())(cv2.GaussianBlur(rng.standard_normal((H, H)).astype(np.float32), (0, 0), s))
    ax = np.abs(X); G_ = lambda cx, cy, cz, r: np.exp(-(((ax - cx) ** 2 + (Y - cy) ** 2 + (Z - cz) ** 2) / r ** 2))
    f = x[(c.V.lab == 5) & (abs(x[:, 0]) < .006) & (x[:, 2] > 0)]; nose = f[np.argmax(f[:, 2])]; chin = f[f[:, 1] < nose[1] - .05]; chin = chin[np.argmax(chin[:, 2])]; topy = x[:, 1].max()
    lipv = lips > .5; my = np.median(Y[lipv & cov]); mw = np.percentile(ax[lipv & cov], 99); mz = np.median(Z[lipv & cov])
    j = lambda n: joint1(c, n); kn = j('calf_l'); el = j('lowerarm_l')
    tone = .5 + .022 * N_(1.1) + .02 * N_(5) + .024 * N_(26) + .02 * N_(90) - .055 * lids - .05 * G_(0, e[1] - .012, e[2] + .02, .0) if False else .5 + .02 * N_(1.1) + .018 * N_(5) + .024 * N_(26) + .02 * N_(90) - .06 * lids
    tone += -.05 * G_(e[0], e[1] - .017, e[2] + .014, .016) + .05 * G_(0, e[1] + .06, e[2] + .02, .04) + .04 * G_(0, nose[1] + .02, nose[2] - .012, .014) + .09 * nails
    spots = cv2.GaussianBlur((rng.random((H, H)) > .99993).astype(np.float32), (0, 0), 1.6); tone -= np.clip(spots * 9, 0, .22) * (1 - lips)
    red = .92 * cv2.GaussianBlur(lips, (0, 0), 2.5) + .34 * G_(e[0] + .014, nose[1] + .008, e[2] + .004, .027) + .3 * G_(0, nose[1], nose[2], .017) + .3 * ears + .3 * nails + .16 * hand * (.6 + .4 * N_(10)) + .22 * G_(kn[0], kn[1], kn[2] + .05, .055) + .22 * G_(el[0], el[1], el[2] - .04, .04) + .4 * lids * .5 + .03 * N_(14) + .05
    # brows: hair strokes inside an arched band
    bx = (ax - .011) / (.049 if g == 'male' else .047); by = e[1] + (.0205 if g == 'male' else .023) + .0075 * np.sin(np.clip(bx, 0, 1) * 2.35) - .0085 * np.clip(bx - .62, 0, 1); th = (.0052 if g == 'male' else .0034) * np.interp(bx, [0, .15, .55, 1], [.7, 1, .85, .22]); band_ = np.clip(1.25 - ((Y - by) / th) ** 2, 0, 1) * np.clip(bx * 9 + .3, 0, 1) * np.clip((1.02 - bx) * 7, 0, 1) * (head > .5) * (Z > e[2] - .03)
    st = cv2.GaussianBlur(rng.standard_normal((H, H)).astype(np.float32), (0, 0), 1); st = cv2.filter2D(st, -1, cv2.getRotationMatrix2D((4, 4), 0, 1)[:1, :1].astype(np.float32) * 0 + 1); st = np.sin((ax * 1.1 + (Y - by) * 1.0) * 4200 + N_(2) * 1.4) * .5 + .5; brow = np.clip(band_ * (.55 + .6 * st), 0, 1)
    lash = np.zeros_like(brow)
    for q_ in (1, -1):
        fl = c.B.pose(1); i_ = [slice(14598, 14670), slice(14670, 14742)]; i_ = i_[0] if fl[i_[0]].mean(0)[0] * q_ > 0 else i_[1]; ce = fl[i_].mean(0); r_ = np.linalg.norm(fl[i_] - ce, axis=1).mean(); d_ = np.sqrt((X - ce[0]) ** 2 + (Y - ce[1]) ** 2 + (Z - ce[2]) ** 2) - r_; lash = np.maximum(lash, np.clip(1.25 - np.abs(d_ - .0004) / .0013, 0, 1) * np.where(Y > ce[1] - .001, 1, .4) * (np.abs(X - ce[0]) < .02) * (Z > ce[2]))
    brow = np.maximum(brow, lash)
    # scalp: above a hairline that dips at the temples and runs behind the ears
    a = np.arctan2(ax, Z - (e[2] - .085)); hl = np.interp(a, [0, .5, .85, 1.15, 1.5, 1.9, 2.4, 3.15], [topy - .053, topy - .055, topy - .066, e[1] + .034, e[1] + .012, e[1] - .035, e[1] - .062, e[1] - .07]); scalp = np.clip((Y - hl) / .013 + .5 + .16 * N_(.9) + .1 * N_(6), 0, 1) * (head > .5) * (1 - ears)
    # beard: jaw, chin, moustache; clear of lips and cheeks
    ja = np.interp(ax, [0, .03, .05, .066, .09], [my + .006, my + .004, my + .014, e[1] - .012, e[1] + .0]); jaw = np.clip((ja - Y) / .009, 0, 1) * np.clip((Y - (chin[1] - .034 - .1 * np.clip(.0 + Z * -1 + .06, 0, 1))) / .012, 0, 1) * np.clip((Z - (e[2] - .098)) / .01, 0, 1)
    mou = np.clip(1.3 - ((Y - (my + .0145 - .22 * np.clip(ax - .012, 0, 1))) / .0062) ** 2, 0, 1) * np.clip((mw + .01 - ax) / .008, 0, 1) * (Z > e[2] - .01); beard = np.clip(np.maximum(jaw, mou), 0, 1) * (head > .3) * (1 - cv2.GaussianBlur(cv2.dilate(lips, k), (0, 0), 2)) * (1 - ears); beard = cv2.GaussianBlur(beard.astype(np.float32), (0, 0), 2.5)
    # base layer: always worn
    arm = c.armt; hip, w = c.hip, c.waist; sm = lambda d: np.clip(d / .0016 + .5, 0, 1); isarm, _ = paint(c, np.isin(c.V.lab, (1, 2)).astype(float), P, T, H); notarm = isarm < .5
    base = sm(np.minimum(w - .045 - Y, Y - (hip - (.1 if g == 'male' else .035)))) * notarm; bandm = sm(np.minimum(w - .045 - Y, Y - (w - .078))) * notarm
    ch = c.V.j['spine_03'][1]
    if g == 'female':
        ny = c.V.neckc[1]; bust = x[(np.abs(x[:, 0]) > .05) & (np.abs(x[:, 0]) < .12) & (c.V.lab == 0) & (x[:, 1] > w + .08) & (x[:, 1] < ny - .1)]; by_ = bust[np.argmax(bust[:, 2])][1]
        aw, _ = paint(c, c.B.W[:NB][:, [i for i, n in enumerate(c.B.names) if n.split('_')[0] in ('upperarm', 'lowerarm', 'hand')]].sum(1), P, T, H); aw = cv2.GaussianBlur(aw, (0, 0), 3)
        line = np.interp(ax, [0, .035, .06, .072], [0, .006, .03, .3]) + np.where(Z > .0, ny - .085, ny - .06); bra = sm(np.minimum(np.minimum(line - Y, Y - (by_ - .11)), (.3 - aw) * .03)) * (head < .5) * sm(.125 - ax + np.where(Y < ny - .1, 1, 0)); base = np.maximum(base, bra); bandm = np.maximum(bandm, sm(np.minimum(by_ - .085 - Y, Y - (by_ - .11))) * notarm)
    pack = lambda *c_: np.stack([np.clip(cv2.dilate(q.astype(np.float32), k) * (~cov) + q * cov, 0, 1) for q in c_][::-1], -1)
    def save(n, im, q):
        im = (im * 255).astype(np.uint8); m = cv2.dilate((~cov).astype(np.uint8), k); m = (~cov).astype(np.uint8); im = cv2.inpaint(im, cv2.erode(m, np.ones((1, 1), np.uint8)) * (cv2.dilate(cov.astype(np.uint8), np.ones((13, 13), np.uint8))), 3, cv2.INPAINT_TELEA); cv2.imwrite(n, im, [cv2.IMWRITE_WEBP_QUALITY, q]); print(n, os.path.getsize(n) // 1024, 'KB')
    os.makedirs(f'{OUT}/{g}', exist_ok=True); save(f'{OUT}/{g}/skin.webp', pack(tone, red, brow), 82); save(f'{OUT}/{g}/mask.webp', pack(scalp, beard, np.clip(base * .7 + bandm * .3, 0, 1)), 84)
    np.savez(f'{OUT}/{g}/scalp.npz', e=e, topy=topy)
    # mesh, split along UV seams. Shapes: builds, face structures (b-e; a is the base) and face sliders at +1
    from body import person, FACES, FACE_SLIDERS; from face import ref
    key = np.unique(np.stack([P.ravel(), T.ravel()], 1), axis=0, return_inverse=True); vi, ti = key[0].T; F_ = key[1].reshape(-1, 3); from body import REST_FACE; calm = person(g, more=REST_FACE[g])[:NB] - person(g)[:NB]; v = (x + calm)[vi]; bl = ['slim', 'athletic', 'broad', 'big']; raw = c.B.pose(1); full = person(g, more=REST_FACE[g])
    D_ = {b: person(g, b) for b in bl} | {'face-' + f: person(g, face=f) for f in FACES if f != 'a'} | {k_: person(g, more=t) for k_, t in FACE_SLIDERS.items()}; bl = list(D_); uv1 = ref(g)[2]
    prims = [dict(v=v, f=F_, uv=np.c_[VT[ti, 0], 1 - VT[ti, 1]], uv1=uv1[vi], mat=np.c_[vi & 255, vi >> 8, np.zeros((len(vi), 2))], d={b: D_[b][vi] - x[vi] for b in bl})]
    for s in (1, -1):  # eyeballs: true spheres, uv = angle from the gaze axis
        ids = [slice(14598, 14670), slice(14670, 14742)]; ids = ids[0] if full[ids[0]].mean(0)[0] * s > 0 else ids[1]; rad = lambda q: np.linalg.norm(q - q.mean(0), axis=1).mean(); q = full[ids]; ce = q.mean(0); r = rad(q); a, b = np.meshgrid(np.linspace(0, np.pi * .62, 26), np.linspace(0, 2 * np.pi, 41)); dirs = np.stack([np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)], -1); bulge = r * (1 + .035 * np.exp(-(a / .36) ** 4)); gr = grid(ce + dirs * bulge[..., None]); gr['f'] = gr['f'][:, ::-1] if np.einsum('ij,ij->i', normals(gr['v'], gr['f']), gr['v'] - ce).mean() < 0 else gr['f']
        prims.append(dict(v=gr['v'], f=gr['f'], uv=np.stack([a, b], -1).reshape(-1, 2), uv1=np.zeros((len(gr['v']), 2)), mat=np.zeros((len(gr['v']), 4)), d={b_: D_[b_][ids].mean(0) - raw[ids].mean(0) + (gr['v'] - ce) * (rad(D_[b_][ids]) / rad(raw[ids]) - 1) for b_ in bl}))
    J_ = lambda n: float(joint1(c, n)[1]); nk = [i for i, n in enumerate(c.B.names) if n == 'neck_01']
    write(f'{OUT}/{g}/body.glb', prims, bl, dict(eye=[float(q) for q in e], top=float(topy), marks=dict(waist=float(c.waist), hip=float(c.hip), shoulder=J_('upperarm_l'), neck=J_('head') - .02, z=float(c.V.neckc[2] + .012)), heights={b: float(D_[b][:NB, 1].max()) for b in ('slim', 'athletic', 'broad', 'big')} | dict(regular=float(topy))))
    print(g, 'body', os.path.getsize(f'{OUT}/{g}/body.glb') // 1024, 'KB'); return dict(e=e, topy=topy)

# ---- hair and beards: thousands of tapered strands grown from the scalp mask ----
def curtain(c, wm, p, nn, jit, e, topy, hc, style, K=16):
    """Long hair is combed from a parting over the dome of the head, then falls as a curtain that frames the face and rests on the shoulders."""
    rng = np.random.default_rng(9); n = len(p); side = np.where(p[:, 0] + .008 > 0, 1., -1.); C = np.array([0, e[1] + .012, hc[2]]); vol = rng.uniform(0, 1, n) ** .6; ax_ = np.array([.079, topy - C[1] + .004, .103]) + vol[:, None] * [.014, .013, .012]
    d = p - C; th0 = np.arctan2(np.abs(d[:, 0] + .008) + .004, d[:, 2]); f0 = np.arccos(np.clip(d[:, 1] / np.linalg.norm(d / ax_ * ax_[:, 1:2], axis=1), -1, 1)); low = f0 > .95; f0 = np.where(low, rng.uniform(.5, 1.45, n), f0);  # low roots would all surface at one height and draw a line, so spread them
    th1 = 1.02 + (np.pi - 1.02) * (th0 / np.pi) ** .85 + jit[:, 0] * .1 + np.abs(jit[:, 1]) * .05
    end = (e[1] - (.25 if style == 'long' else .112)) + rng.uniform(-.03, .012, n) * (1 if style == 'long' else .45) - (.03 * np.cos(th1) * -1 if style == 'long' else 0); arc = (np.pi / 2 - f0) * .1; fall = C[1] - end; tot = arc + fall; out = []
    for i in range(K):
        s = i / (K - 1) * tot; a = np.clip(s / np.maximum(arc, 1e-3), 0, 1); f = f0 + (np.pi / 2 - f0) * a; q = np.clip(s / (.11 + .022 * jit[:, 2]).clip(.06), 0, 1); q = q * q * (3 - 2 * q); th = th0 + (th1 - th0) * q; dn = np.maximum(0, s - arc); k = dn / fall
        wave = .0055 * np.sin(dn * 46 + th * 5 + vol * 1.5) * np.clip(dn / .1, 0, 1) if style == 'long' else 0
        rad = 1 + np.where(style == 'long', -.1 * np.sin(np.clip(dn / .16, 0, 1) * np.pi) * .5, -.16 * np.clip((k - .7) / .3, 0, 1) ** 1.5 + .06 * np.sin(k * np.pi)); x = np.stack([side * (ax_[:, 0] * np.sin(f) * np.sin(th) * rad + wave), C[1] + (ax_[:, 1] - vol * .012 * (1 - np.clip(f / .75, 0, 1))) * np.cos(f) - dn, C[2] + (ax_[:, 2] * np.sin(f) * np.cos(th)) * rad * np.where(th > np.pi / 2, 1 - .12 * k, 1) + wave * .5], 1)
        if i == 0: x = np.where(low[:, None], x, p - nn * .002)
        o = wp.zeros(n, dtype=wp.vec3); wp.launch(pushout, n, [wm.id, wp.array(x, dtype=wp.vec3), o, .0]); m = o.numpy(); g = np.minimum(1, i / 2) * (.004 + .009 * vol); o = wp.zeros(n, dtype=wp.vec3); off = np.linalg.norm(m - x, axis=1)
        for t in (.005, .009, .013):
            sel = np.abs(g - t) <= .0021 if t != .005 else g <= .0071
            if i and sel.any(): u = wp.zeros(n, dtype=wp.vec3); wp.launch(pushout, n, [wm.id, wp.array(x, dtype=wp.vec3), u, t]); x = np.where(sel[:, None], u.numpy(), x)
        out.append(x)
    Q = np.stack(out, 1); Q[:, 2:-1] = (Q[:, 1:-2] + 2 * Q[:, 2:-1] + Q[:, 3:]) / 4; bad = ((Q[..., 2] > e[2] - .03) & (Q[..., 1] < e[1] + .03) & (Q[..., 1] > e[1] - .13) & (np.abs(Q[..., 0]) < .06)).any(1); return Q[~bad], unit(Q[:, 2] - C)[~bad], jit[~bad], K
def strands(c, style):
    g = c.g; m = cv2.imread(f'{OUT}/{g}/mask.webp'); z = np.load(f'{OUT}/{g}/scalp.npz'); e, topy = z['e'], float(z['topy']); rng = np.random.default_rng(5); beard = style in ('beard', 'trim', 'moustache')
    ch = m[..., 1 if beard else 2].astype(float) / 255; uv = np.c_[VT[:, 0], 1 - VT[:, 1]]; tri = c.x1[BODY_F]; ar = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1); cen = uv[BODY_FT].mean(1); H = m.shape[0]; w = cv2.dilate(ch, np.ones((9, 9)))[np.clip((cen[:, 1] * H).astype(int), 0, H - 1), np.clip((cen[:, 0] * H).astype(int), 0, H - 1)] > .1; pr = ar * w * (c.V.lab[BODY_F[:, 0]] == 5); pr /= pr.sum()
    n = {'short': 6500, 'crop': 7000, 'curly': 3000, 'quiff': 6000, 'wavy': 4200, 'long': 4200, 'bun': 3600, 'bob': 4000, 'beard': 9000, 'trim': 9000, 'moustache': 1500}[style]
    t = rng.choice(len(pr), n * 3, p=pr); r = rng.random((n * 3, 2)); s = r.sum(1) > 1; r[s] = 1 - r[s]; W_ = np.c_[1 - r.sum(1), r]; p = (c.x1[BODY_F[t]] * W_[..., None]).sum(1); q = (uv[BODY_FT[t]] * W_[..., None]).sum(1); nn = unit((c.n1[BODY_F[t]] * W_[..., None]).sum(1)); d = ch[np.clip((q[:, 1] * H).astype(int), 0, H - 1), np.clip((q[:, 0] * H).astype(int), 0, H - 1)]; ed = np.ones(n * 3) if beard else np.clip((cv2.GaussianBlur(ch, (0, 0), 14)[np.clip((q[:, 1] * H).astype(int), 0, H - 1), np.clip((q[:, 0] * H).astype(int), 0, H - 1)] - .45) / .4, 0, 1); d = d ** 1.6 * (.4 + .6 * ed); ok = np.flatnonzero((rng.random(n * 3) < d) & ((p[:, 1] > e[1] - .073) & (np.abs(p[:, 0]) < .034) & (p[:, 2] > e[2] - .02) if style == 'moustache' else True))[:n]; p, nn, ed = p[ok], nn[ok], ed[ok]; n = len(p); hc = np.array([0, e[1] + .03, e[2] - .085]); jit = rng.standard_normal((n, 3)); ln = rng.uniform(.75, 1.15, n)
    up = np.clip((p[:, 1] - e[1] - .02) / (topy - e[1] - .02), 0, 1); fr = np.clip((p[:, 2] - hc[2]) / .09, -1, 1)
    F = None; m_ = trimesh.Trimesh(c.x1, BODY_F, process=False); wm = wp.Mesh(wp.array(c.x1, dtype=wp.vec3), wp.array(BODY_F.flatten(), dtype=wp.int32))
    if style in ('short', 'crop', 'quiff'):
        # faded sides that grow into length on top
        hi = np.clip((up - .3) / .35, 0, 1); hi = hi * hi * (3 - 2 * hi); clump = np.sin(p[:, 0] * 420 + np.sin(p[:, 2] * 160) * 2) * .28; one = np.ones(n)
        if style == 'crop': L = .006 + .024 * hi; comb = np.stack([clump * .8, -.15 * one, .95 * one], 1); K, lift, grav, wd = 6, .62, .8, .0046
        elif style == 'short': L = .008 + .046 * hi; comb = np.stack([.95 * np.tanh((p[:, 0] + .034) / .02) + clump * .6, .1 - .5 * (1 - hi), .15 - .35 * hi], 1); K, lift, grav, wd = 8, .75, .95, .0046
        else: L = .008 + (.05 + .018 * np.clip(fr, 0, 1)) * hi; comb = np.stack([.4 * np.tanh((p[:, 0] + .03) / .03) + clump * .7, .75 * hi - .4 * (1 - hi), -.8 * hi], 1); K, lift, grav, wd = 9, 1.05, 1.1, .0046
    elif style == 'wavy': L = .05 + .055 * up; clump = np.sin(np.arctan2(p[:, 0], p[:, 2] - hc[2]) * 26 + up * 9); comb = np.stack([.9 * np.tanh((p[:, 0] + .012) / .02) + clump * .3, -.35 + .55 * up, .2 - 1.5 * np.clip(fr * 1.4, 0, 1)], 1); K, lift, grav, wd = 13, .85, 1.35, .0054
    elif style == 'curly': L = .03 + .04 * up; comb = jit * .5; K, lift, grav, wd = 11, 1.1, .1, .0052
    elif style in ('long', 'bob'): L = (.36 if style == 'long' else .15) * np.ones(n) + .02 * up; side = np.sign(p[:, 0] + .012); comb = np.stack([side * (.8 - .3 * np.clip(fr, 0, 1)), -.75 + .5 * up, -.45 - 1.3 * np.clip(fr * 1.6, 0, 1)], 1); K, lift, grav, wd = 13, .1, 2.6, .0046
    elif style == 'bun': L = np.full(n, .19); comb = None; K, lift, grav, wd = 9, .2, 0, .0095
    elif beard: L = np.interp(p[:, 1], [e[1] - .12, e[1] - .08, e[1] - .03], [.0085, .0065, .004]); comb = np.stack([0 * L, -1 + 0 * L, .1 + 0 * L], 1); L = L * {'beard': 1.1, 'trim': .5, 'moustache': .9}[style]; K, lift, grav, wd = 3, .22, .5, .0008
    top = lambda y: (lambda t: t * t * (3 - 2 * t))(np.clip(((y - e[1] - .02) / (topy - e[1] - .02) - .12) / .8, 0, 1))  # how thick the cut is at a height: clipped sides, length on top
    lay = {'short': lambda q: .006 + .02 * top(q[:, 1]), 'crop': lambda q: .005 + .013 * top(q[:, 1]), 'quiff': lambda q: .006 + (.014 + .026 * np.clip((q[:, 2] - hc[2]) / .09, 0, 1)) * top(q[:, 1]), 'wavy': lambda q: .014 + .018 * top(q[:, 1])}.get(style)
    L = L * ln; pts = [p - nn * .001]; dirn = unit(nn * lift + (comb if comb is not None else 0) + jit * (.13 if not beard else .25)); knot = np.array([0, topy - .012, e[2] - .165]) if g == 'male' else np.array([0, e[1] + .012, e[2] - .2]); vel = dirn
    for i in range(1, K):
        u = i / (K - 1); step = (L / (K - 1))[:, None]
        if style == 'bun': to = knot + jit * .008 - pts[-1]; dist_ = np.linalg.norm(to, axis=1, keepdims=True); vel = unit(unit(to) * 1. + jit * .06); step = np.minimum(step * 1.6, dist_)
        elif style == 'curly': ph = rng.random(1) * 0 + u * 15 + (jit[:, :1] * 3); a_ = unit(np.cross(nn, jit)); b_ = np.cross(nn, a_); vel = unit(nn * .55 + a_ * np.cos(ph) * 1.2 + b_ * np.sin(ph) * 1.2 + [0, -.12 * u, 0])
        else: vel = unit(vel + np.array([0, -grav * u * 1.1, 0]) + (unit(comb) * .5 if style in ('short', 'long', 'bob', 'crop', 'quiff', 'wavy') and u < .5 else 0)); vel = unit(vel + unit(np.cross(nn, vel)) * (.62 * np.cos(u * 12 + p[:, 1] * 60 + clump * 1.2))[:, None]) if style == 'wavy' else vel
        if style in ('long', 'bob'):  # lie along the head, then hang
            h_ = pts[-1] - (hc + [0, -.01, 0]); on = (pts[-1][:, 1] > e[1] - .06)[:, None]; r_ = unit(h_ * [1, .9, .85]); vel = np.where(on, unit(vel - r_ * np.maximum((vel * r_).sum(1, keepdims=True), 0) * 1.0), unit(vel * [.35, 1, .5] + [0, -.8, 0]))
        x_ = pts[-1] + vel * step; o = wp.zeros(n, dtype=wp.vec3); wp.launch(pushout, n, [wm.id, wp.array(x_, dtype=wp.vec3), o, .0035 + (.0045 if style in ('long', 'bob') else .0)]); y_ = o.numpy()
        if style == 'bun': o = wp.zeros(n, dtype=wp.vec3); wp.launch(pullin, n, [wm.id, wp.array(y_, dtype=wp.vec3), o, .011]); y_ = np.where(np.linalg.norm(y_ - knot, axis=1, keepdims=True) > .045, o.numpy(), y_)
        if lay is not None: o = wp.zeros(n, dtype=wp.vec3); wp.launch(pullto, n, [wm.id, wp.array(y_, dtype=wp.vec3), o, wp.array(lay(y_) * (.5 + .45 * ln) * min(1, .45 + u), dtype=float)]); y_ = o.numpy()
        vel = unit(vel * .6 + unit(y_ - pts[-1]) * .4) if style != 'curly' else vel; pts.append(y_)
    Q = np.stack(pts, 1)
    if style in ('wavy', 'curly', 'quiff', 'short', 'bun'): bad = ((Q[..., 2] > e[2] - .035) & (Q[..., 1] < topy - (.066 if style != 'bun' else .06) - .02 * np.clip((np.abs(Q[..., 0]) - .03) / .04, 0, 1) * (style == 'bun'))).any(1) | ((ed < .3) & (style == 'bun')); Q, nn, ed, jit, hi = Q[~bad], nn[~bad], ed[~bad], jit[~bad], (hi[~bad] if style in ('short', 'quiff') else 0); n = len(Q)
    if style in ('long', 'bob'): Q, nn, jit, K = curtain(c, wm, p, nn, jit, e, topy, hc, style); n = len(Q); wd = .0135
    if style == 'bun':  # the knot: strands wound round a ball
        kn = 700; a_ = unit(rng.standard_normal((kn, 3))); b_ = unit(np.cross(a_, rng.standard_normal((kn, 3)) * .4 + [0, .2, 1])); th = np.linspace(0, 2.2, K); cc = knot + [0, .014, -.004]; extra = cc + (a_[:, None] * np.cos(th)[None, :, None] + b_[:, None] * np.sin(th)[None, :, None]) * (rng.uniform(.028, .037, (kn, 1, 1))) * [1.1, 1, .85]; Q = np.concatenate([Q, extra]); nn = np.concatenate([nn, a_]); ed = np.r_[ed, np.ones(kn)]; n = len(Q)
    wk = (.42 + .58 * ed) * ((.4 + .6 * hi) if style in ('short', 'crop', 'quiff') else 1) if style in ('short', 'crop', 'quiff', 'wavy', 'curly', 'bun') else np.ones(n); tan = unit(np.gradient(Q, axis=1)); cen = hc if style != 'bun' else hc; out = unit(Q - cen) if not beard else nn[:, None].repeat(K, 1)
    if style == 'bun': out[-700:] = unit(Q[-700:] - (knot + [0, .014, -.004]))
    sd = unit(np.cross(tan, out)); ww = wd * wk[:, None, None] * np.linspace(1, .45, K)[None, :, None] ** .7 * np.where(np.arange(K)[None, :, None] == 0, .8, 1); A = Q - sd * ww / 2; Bq = Q + sd * ww / 2; V_ = np.stack([A, Bq], 2).reshape(-1, 3); i0 = np.arange(n * K).reshape(n, K) * 2; a_, b_ = i0[:, :-1].ravel(), i0[:, 1:].ravel(); f = np.concatenate([np.c_[a_, a_ + 1, b_], np.c_[b_, a_ + 1, b_ + 1]])
    rnd = np.repeat(rng.random(n), K * 2); al = np.tile(np.repeat(np.linspace(0, 1, K), 2), n); N2 = unit(out + .35 * nn[:, None]); N2 = np.repeat(N2.reshape(-1, 3), 2, 0);
    write(f'{OUT}/{g}/hair-{style}.glb', [dict(v=V_, f=f, uv=np.c_[rnd, al], mat=np.c_[(N2 * .5 + .5) * 255, np.zeros(len(V_))], d={})], [], dict(steps=K)); print(g, style, len(V_), os.path.getsize(f'{OUT}/{g}/hair-{style}.glb') // 1024, 'KB')
@wp.kernel
def pushout(m: wp.uint64, p: wp.array(dtype=wp.vec3), o: wp.array(dtype=wp.vec3), t: float):
    i = wp.tid(); q = wp.mesh_query_point_sign_normal(m, p[i], 0.3, 1e-3); o[i] = p[i]
    if q.result:
        c = wp.mesh_eval_position(m, q.face, q.u, q.v); r = p[i] - c; l = wp.length(r) * q.sign
        if l < t: o[i] = c + wp.mesh_eval_face_normal(m, q.face) * t
@wp.kernel
def pullto(m: wp.uint64, p: wp.array(dtype=wp.vec3), o: wp.array(dtype=wp.vec3), t: wp.array(dtype=float)):
    i = wp.tid(); q = wp.mesh_query_point_sign_normal(m, p[i], 0.3, 1e-3); o[i] = p[i]
    if q.result:
        c = wp.mesh_eval_position(m, q.face, q.u, q.v); r = p[i] - c; l = wp.length(r)
        if l > t[i]: o[i] = c + r * (t[i] / l)
@wp.kernel
def pullin(m: wp.uint64, p: wp.array(dtype=wp.vec3), o: wp.array(dtype=wp.vec3), t: float):
    i = wp.tid(); q = wp.mesh_query_point_sign_normal(m, p[i], 0.3, 1e-3); o[i] = p[i]
    if q.result:
        c = wp.mesh_eval_position(m, q.face, q.u, q.v); r = p[i] - c; l = wp.length(r)
        if l > t: o[i] = c + r * (t / l)
if __name__ == '__main__':
    c = Ctx(sys.argv[1]); only = sys.argv[2:]
    if not only: body(c)
    for s in only or (['short', 'crop', 'quiff', 'wavy', 'curly', 'long', 'bob', 'bun'] + (['beard', 'trim', 'moustache'] if c.g == 'male' else [])): strands(c, s)
