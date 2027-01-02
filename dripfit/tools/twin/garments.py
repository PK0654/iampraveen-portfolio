"""Every garment the Twin can wear. `python garments.py male tee shirt ...` writes GLBs to public/twin/."""
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import sys, os, json, struct, time
from cloth import *
from body import person, BUILDS, VT, F as BF, FT as BFT, GRP
OUT = os.environ.get('OUT', 'glb'); UP = np.array([0, 1., 0])

def unit(a): return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
def normals(v, f):
    n = np.zeros_like(v); c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3): np.add.at(n, f[:, i], c)
    return unit(n)

def sim(v, f, B, *a, **k):
    import hashlib; h = hashlib.md5(v.tobytes() + f.tobytes() + repr((a[0], k.get('bend'), k.get('comp'), k.get('scale'), k.get('mu'), None if k.get('ties') is None else k['ties'].tolist(), 0 if k.get('pin') is None else int(k['pin'].sum()))).encode() + (b'' if a[1] is None else a[1].tobytes()) + B.pose(1)[:NB].tobytes() + open(__file__.replace('garments', 'cloth'), 'rb').read()).hexdigest()[:12]; p = f'sim-{h}.npy'
    if not os.path.exists(p): np.save(p, drape(v, f, B, *a, **k))
    return tidy(v, f, np.load(p))
def tidy(v, f, x):
    """Hems are sewn, so they run in clean curves: relax each raw edge along its own length, leaving pattern corners sharp, and take solver noise out of the cloth."""
    x = smooth(x, f, 1, .4, fix=np.unique(np.concatenate(loops(f))) if loops(f) else None)
    for l in loops(f):
        a, b = unit(v[l] - v[np.roll(l, 1)]), unit(v[np.roll(l, -1)] - v[l]); k = np.where((a * b).sum(1) > .8, .5, 0)[:, None]; q = x[l]
        for _ in range(14): q = q + k * ((np.roll(q, 1, 0) + np.roll(q, -1, 0)) / 2 - q)
        d = q - x[l]; x[l] = q; e, _ = edges(f)
        s_ = np.zeros_like(x); s_[l] = d; m = np.zeros(len(x)); m[l] = 1
        for _ in range(2):  # carry the move into the cloth beside it
            t = np.zeros_like(x); c = np.zeros(len(x)); np.add.at(t, e[:, 0], s_[e[:, 1]] * m[e[:, 1], None]); np.add.at(t, e[:, 1], s_[e[:, 0]] * m[e[:, 0], None]); np.add.at(c, e[:, 0], m[e[:, 1]]); np.add.at(c, e[:, 1], m[e[:, 0]]); new = (m == 0) & (c > 0); s_[new] = t[new] / c[new][:, None] * .6; x[new] += s_[new]; m[new] = 1
    return x
class Ctx:
    def __init__(s, g):
        s.g = g; s.B = Body(g); s.V = Volumes(s.B); V = s.V; s.x0 = V.v0; s.x1 = V.v1; s.t0 = cKDTree(s.x0); s.t1 = cKDTree(s.x1); s.n1 = normals(s.x1, BODY_F)
        s.trunk = V.sdf(V.trunk); s.arm = [V.sdf(a) for a in V.arms]; s.neck = V.sdf(V.neck)
        s.hip = V.crotch; s.waist = V.waist; s.shoulder = V.j['upperarm_l'][1]
        s.knee = V.j['calf_l'][1]; s.ankle = V.j['foot_l'][1]
    def at(s, F, v): return nd.map_coordinates(F, ((v - LO) / VOX).T, order=1, mode='nearest')
    def armt(s, v):
        """Distance along whichever arm a point belongs to, else -1. Also which side."""
        t = np.full(len(v), -1.); L = 0; tr = s.at(s.trunk, v)
        for i, q in enumerate('lr'):
            a, b, h = (s.V.j[k + q] for k in ('upperarm_', 'lowerarm_', 'hand_')); d1, d2 = unit(b - a), unit(h - b); L1 = np.linalg.norm(b - a); L = L1 + np.linalg.norm(h - b)
            ad = s.at(s.arm[i], v); on = (ad < tr - .004) & (ad < .062);  # a long hem beside the hand is not a sleeve
            u = np.where((v - b) @ unit(d1 + d2) < 0, (v - a) @ d1, L1 + (v - b) @ d2); on &= u > .03; t[on] = u[on] / L
        return t
    def hips(s, k=.013):
        """Leave room for a waistband and trousers under an untucked hem."""
        y = s.x1[:, 1]; t = np.zeros(NB); t[(y > s.hip - .16) & (y < s.waist + .06)] = k; return t

def whole(v, f):
    """Keep the garment, drop scraps the pattern cut left behind."""
    e = f[:, [0, 1, 1, 2]].reshape(-1, 2); lab = connected_components(coo_matrix((np.ones(len(e)), e.T), shape=(len(v),) * 2), directed=False)[1]; n = np.bincount(lab); keep = n[lab] > .1 * n.max(); f = f[keep[f[:, 0]]]; u, inv = np.unique(f, return_inverse=True); return v[u], inv.reshape(-1, 3)
def top(c, **k): return top_(c, **{**k, **getattr(c, 'mod', {})})
def top_(c, sleeve=.33, hem=.02, ease=.02, aease=.02, neck=(.035, .03), tilt=.45, hang=1., taper=.07, open_=None, slit=0, body=None, thick=.004, bend=.08, edge=.0078, scale=1.0, skirt=False, waist=0, high=0., comp=.12, button=None, mu=.35, tail=0):
    V = c.V; c.sleeve = sleeve; y0 = c.hip + hem; src = V.trunk | V.legs[0] | V.legs[1]
    F = V.sdf(V.hull(src, hang=hang, ymin=y0 - .06, ymax=V.neckc[1] + .05, taper=taper)) - ease
    waist = max(waist, .016 if c.g == 'female' and (slit != 0 or thick < .008) else 0)
    if waist: yy = V.g[..., 1]; F = F + waist * np.exp(-((yy - c.waist - .06) / .1) ** 2)
    sl = sleeve > 0; Ft = F.copy()
    if sl:
        for a, q in zip(c.arm, 'lr'):  # closer at the shoulder, full ease from mid upper arm
            s0, e0 = V.j['upperarm_' + q], V.j['lowerarm_' + q]; h0 = V.j['hand_' + q]; u = (V.g - s0) @ unit(e0 - s0); u2 = (V.g - e0) @ unit(h0 - e0); a = np.maximum(a, u - sleeve * (np.linalg.norm(e0 - s0) + np.linalg.norm(h0 - e0)) - .04) if sleeve < .6 else a; F = smin(F, a - np.interp(u, [-.02, .16], [min(aease, .006), aease]) * np.interp(u2, [.06, .24], [1, .5]), .014)
    F = smin(F, c.neck - .006, .02); v, f = surface(F)
    n = unit(np.array([0, 1, tilt])); p0 = V.neckc + [0, neck[0] + high, neck[1]]
    phi = np.maximum((v - p0) @ n, y0 + tail * np.clip((np.abs(v[:, 0]) - .05) / .11, 0, 1) ** 1.5 - v[:, 1]); t = c.armt(v)
    if sl: phi = np.where((t > 0) & ((sleeve > .6) | (t < sleeve + .13) & (c.at(Ft, v) > .008)), np.maximum(phi, (t - sleeve) * .5), phi)  # a short sleeve never cuts the side of the body next to it
    else:  # armhole
        for q in 'lr':
            a = V.j['upperarm_' + q]; sd = np.sign(a[0]); phi = np.maximum(phi, np.where(v[:, 1] > a[1] - .13, (v[:, 0] * sd - abs(a[0]) + (.022 if not open_ else .008) + np.maximum(0, a[1] - .02 - v[:, 1]) * -.32), -1))
    if open_: fr = v[:, 2] > V.neckc[2] - .02; phi = np.where(fr, np.maximum(phi, open_(v[:, 1]) - np.abs(v[:, 0])), phi)
    if slit: phi = np.maximum(phi, np.where((v[:, 1] < y0 + slit) & (t < 0) & (abs(v[:, 0]) > .06), .003 - abs(v[:, 2] - V.neckc[2] - .01), -1))
    v, f = clip(v, f, phi); v, f = whole(v, f); v, f = remesh(v, f, edge); rest = v.copy(); bt = c.hips()
    if body is not None: bt = np.maximum(bt, body)
    ties = None
    if button is not None:  # fasten the front at these heights
        fr = np.flatnonzero(v[:, 2] > V.neckc[2] + .02); ties = np.array([[fr[np.argmin(np.hypot(v[fr, 0] - q * (float(open_(np.array([y]))[0]) + o), v[fr, 1] - y))] for q in (1, -1)] for y in button for o in (0, .012)])
    pin = None if open_ else (v - p0) @ n > -.012; x = sim(v, f, c.B, thick, bt, bend=bend, comp=comp, scale=scale, mu=mu, ties=ties, pin=pin); return dict(v=elbows(c, x, f, rest) if sleeve > .6 else x, f=f, r=rest)

def elbows(c, v, f, r):
    """The sleeve lies on the upper arm and hangs off the lower one, which left a hard step at the elbow: ease the cloth there, and keep it off the skin."""
    a, b, h = (c.V.j[n + 'l'] for n in ('upperarm_', 'lowerarm_', 'hand_')); L1 = np.linalg.norm(b - a); e = L1 / (L1 + np.linalg.norm(h - b)); t = c.armt(r); w = np.where(t > 0, np.exp(-((t - e - .02) / .075) ** 2), 0)[:, None] * .7; w[w < .01] = 0
    E = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); E = np.vstack([E, E[:, ::-1]]); M = coo_matrix((np.ones(len(E)), E.T), shape=(len(v),) * 2).tocsr(); M.data[:] = 1; deg = np.asarray(M.sum(1)); bn = normals(c.x1, BODY_F); x = v.copy()
    for i in range(36):
        x = x + w * (M @ x / deg - x)
        if i % 6 == 5: _, j = c.t1.query(x, k=4); d = ((x[:, None] - c.x1[j]) * bn[j]).sum(2).mean(1); x = x + unit(bn[j].mean(1)) * (np.maximum(0, .007 - d) * (w[:, 0] > 0))[:, None]
    return x
def bottom(c, **k): return bottom_(c, **{**k, **getattr(c, 'mod', {})})
def bottom_(c, hem=.07, ease=.012, leg=(.016, .03), rise=0., thick=.004, bend=.1, edge=.0086, taper=.085, hang=1., comp=.12):
    V = c.V; w = c.waist - .035 + rise; yy = V.g[..., 1]; tr = V.hull(V.trunk | V.legs[0] | V.legs[1], hang=0, ymin=c.hip + .012, ymax=w + .1); F = V.sdf(tr) - np.interp(yy, [w - .12, w - .01], [ease, .004])
    for l, q in zip(V.legs, 'lr'):
        a, b = V.j['thigh_' + q], V.j['foot_' + q]; m = V.g[..., 0] * (1 if q == 'l' else -1) > .004; F = smin(F, V.sdf(V.hull(l & m, hang=hang, ymin=hem - .05, ymax=c.hip + .04, taper=taper, lean=tuple((b - a)[[0, 2]] / (a - b)[1]))) - np.interp(yy, [.05, c.hip], [leg[1], leg[0]]), .012)
    v, f = surface(F); v, f = clip(v, f, np.maximum(v[:, 1] - w - .012 * (V.neckc[2] - v[:, 2]) / .1, hem - v[:, 1])); v, f = remesh(v, f, edge)
    foot = np.interp(c.x1[:, 1], [.09, .2], [.016, .002]); x = sim(v, f, c.B, thick, foot, pin=v[:, 1] > w - .035, bend=bend, comp=comp); return dict(v=x, f=f, r=v, waist=w)

def skirt(c, hem, flare=.03):
    V = c.V; w = c.waist; yy = V.g[..., 1]; tr = V.hull(V.trunk | V.legs[0] | V.legs[1], hang=1, ymin=hem - .05, ymax=w + .1, taper=-.1); F = V.sdf(tr) - np.interp(yy, [hem, w - .1, w - .01], [flare, .012, .004]); v, f = surface(F)
    v, f = clip(v, f, np.maximum(v[:, 1] - w, hem - v[:, 1])); v, f = remesh(v, f, .009); x = sim(v, f, c.B, .004, None, pin=v[:, 1] > w - .03, bend=.14); return dict(v=x, f=f, r=v, waist=w)

# ---- details, all cut from the draped cloth itself so they follow every fold ----
def patch(g, phi, off=.0022, lift=0):
    """A second layer (pocket, placket, rib, lapel): the region phi<0 of the cloth, raised, with a rim that catches light."""
    m = np.isfinite(phi); v = np.c_[g['v'], g['r'], normals(g['v'], g['f'])]
    keep = phi < 0; tri = keep[g['f']].any(1); cut = {}; V_ = list(v); P = list(phi); out = []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cut: t = min(max(P[a] / (P[a] - P[b]), .001), .999); cut[k] = len(V_); V_.append(V_[a] * (1 - t) + V_[b] * t)
        return cut[k]
    for t in g['f'][tri]:
        n = keep[t].sum()
        if n == 3: out.append(tuple(t)); continue
        i = int(np.flatnonzero(keep[t] if n == 1 else ~keep[t])[0]); a, b, c_ = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; p, q = mid(a, b), mid(a, c_)
        out += [(a, p, q)] if n == 1 else [(p, b, c_), (p, c_, q)]
    if not out: return None
    V_ = np.array(V_); f = np.array(out); u, inv = np.unique(f, return_inverse=True); V_ = V_[u]; e_ = np.maximum(-np.r_[P, np.zeros(max(0, u.max() + 1 - len(P)))][u], 0); f = inv.reshape(-1, 3); nn = unit(V_[:, 6:9]); base = V_[:, :3]
    top_ = base + nn * off; vs = [top_]; rs = [V_[:, 3:6]]; fs = [f]; es = [e_]; k = len(base)
    for l in loops(f):
        a = np.arange(len(l)); vs.append(base[l] - nn[l] * .003); rs.append(V_[l, 3:6]); es.append(np.zeros(len(l))); b = (a + 1) % len(l); fs.append(np.c_[l[a], k + a, l[b]]); fs.append(np.c_[l[b], k + a, k + b]); k += len(l)
    return dict(v=np.concatenate(vs), f=np.concatenate(fs), r=np.concatenate(rs), e=np.concatenate(es))
def rim(v, f):
    """Distance from every vertex to the nearest raw edge."""
    p = [v[l][:, None] * (1 - t) + np.roll(v[l], -1, 0)[:, None] * t for l in loops(f) for t in (np.linspace(0, .8, 5)[None, :, None],)]
    return cKDTree(np.concatenate([q.reshape(-1, 3) for q in p])).query(v)[0] if p else np.full(len(v), 1.)
def hems(g, depth=.012, th=.0022):
    """Turn every raw edge inwards so cloth has visible thickness."""
    v, f, r = g['v'], g['f'], g['r']; n = normals(v, f); V_ = [v]; R = [r]; F_ = [f]; k = len(v); E_ = [g['e'] if 'e' in g else rim(v, f)]
    for l in loops(f):
        if len(l) < 8: continue
        a = np.arange(len(l)); b = (a + 1) % len(l); tan = unit(v[l[b]] - v[l[a - 1]]); inw = unit(np.cross(n[l], tan)); 
        c1 = v[l] - n[l] * th; c2 = c1 + inw * depth * -1
        chk = np.sign(((v[f].mean(1)[cKDTree(v[f].mean(1)).query(v[l])[1]] - v[l]) * inw).sum(1).mean()); c2 = c1 + inw * depth * chk
        V_ += [c1, c2]; R += [r[l], r[l]]; E_.append(np.zeros(2 * len(l)))
        F_ += [np.c_[l[a], k + a, l[b]], np.c_[l[b], k + a, k + b], np.c_[k + a, k + len(l) + a, k + b], np.c_[k + b, k + len(l) + a, k + len(l) + b]]; k += 2 * len(l)
    return dict(v=np.concatenate(V_), f=np.concatenate(F_), r=np.concatenate(R), e=np.concatenate(E_))
def grid(P, closed=False):
    """Triangulate an (n,m,3) lattice."""
    n, m = P.shape[:2]; f = []; idx = np.arange(n * m).reshape(n, m); e = n if closed else n - 1
    for i in range(e):
        j = (i + 1) % n; a, b, c_, d = idx[i, :-1], idx[i, 1:], idx[j, :-1], idx[j, 1:]; f += [np.c_[a, c_, b], np.c_[b, c_, d]]
    v = P.reshape(-1, 3); L = lambda q, ax: np.concatenate([np.zeros_like(q.take([0], ax)), np.cumsum(q, ax)], ax); U = L(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1, keepdims=True).repeat(m, 1), 0); W = L(np.linalg.norm(np.diff(P, axis=1), axis=2), 1); return dict(v=v, f=np.concatenate(f), r=v.copy(), uv=np.stack([U, W], -1).reshape(-1, 2))  # a piece of its own, with its own straight grain
def resample(p, n, closed=False):
    if closed: p = np.vstack([p, p[:1]])
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; q = np.linspace(0, d[-1], n, endpoint=not closed); return np.stack([np.interp(q, d, p[:, i]) for i in range(3)], 1)
def neckloop(g, n=96, open_=False):
    """Neck edge as an ordered line from the wearer's front centre round the back to the front centre."""
    v = g['v']; ls = loops(g['f']); 
    if open_:
        l = ls[0]; p = v[l]; i = np.argmax(p[:, 1] - 4 * (p[:, 2] > .03) * 0 - abs(p[:, 0])); top_ = p[:, 1].max(); return p
    l = max((l for l in ls if len(l) > 12), key=lambda l: v[l, 1].mean()); p = v[l]; i = np.argmax(p[:, 2] - abs(p[:, 0]) * .5); p = np.roll(p, -i, 0)
    if p[len(p) // 4, 0] < 0: p = np.r_[p[:1], p[1:][::-1]]
    q = resample(p, n, True)
    for _ in range(6): q = (np.roll(q, 1, 0) + 2 * q + np.roll(q, -1, 0)) / 4
    return q
def collar(p, stand=.03, fall=.046, point=.026, gap=.012, on=None, spread=.034):
    """Two-piece shirt collar: a band that stands and leans to the neck, then a leaf that folds over it and ends in two points. The leaf rests on the garment `on`."""
    n = len(p); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; m = np.minimum(d, d[-1] - d); c_ = p.mean(0); out = p - c_; out[:, 1] = 0; out = unit(out); sd = np.where(np.arange(n) < n / 2, 1, -1) * np.sign(p[n // 4, 0]); X = np.array([1., 0, 0])
    f1 = np.clip(1 - m / .085, 0, 1) ** 1.15; f2 = np.exp(-(m / .05) ** 2); p = p.copy(); p[:, 0] += sd * gap * f2 * .5
    st = p - out * .007 + UP * (stand * (1 - .22 * f2))[:, None]; rim = st + out * .003 + UP * .0025; roll = rim + out * .0035 - UP * .003
    L = fall + point * f1; down = unit(out * (.42 - .1 * f1[:, None]) - UP); e = roll + down * L[:, None] + (sd * spread * f1)[:, None] * X; rows = [p, st, rim, roll] + [roll + (e - roll) * t + out * .0035 * np.sin(t * np.pi) for t in (.3, .65, 1)]; e = rows[-1]; rows += [e - out * .0025, roll + (e - roll) * .5 - out * .001]
    if on is not None:  # lie on the shirt, never inside it
        t_ = cKDTree(on['v']); nn = normals(on['v'], on['f'])
        for k, lift in ((4, .006), (5, .006), (6, .006), (7, .0035), (8, .003)):
            for _ in range(2):
                dd, i = t_.query(rows[k], k=5); w = 1 / (dd + 1e-3); w /= w.sum(1, keepdims=True); q = (on['v'][i] * w[..., None]).sum(1); a = unit((nn[i] * w[..., None]).sum(1)); h = ((rows[k] - q) * a).sum(1); rows[k] = rows[k] + a * np.maximum(lift - h, 0)[:, None]
            if k == 6: rows[k][1:-1] = (rows[k][:-2] + 2 * rows[k][1:-1] + rows[k][2:]) / 4
    return sewn(grid(np.stack(rows, 1)), n, 6, 3)
def sewn(g, n, edge, top=0):
    """Distance to the outer edge of a collar leaf, so it can be top-stitched."""
    u = g['uv'].reshape(n, -1, 2); d = np.minimum(np.abs(u[..., 1] - u[:, [edge], 1]), np.minimum(u[..., 0], u[-1:, :, 0] - u[..., 0])); d[:, :top] = 1; g['e'] = d.reshape(-1); g['neck'] = 1; return g
def band(p, h=.03, lean=.004, th=.003, gap=0):
    c_ = p.mean(0); o = p - c_; o[:, 1] = 0; o = unit(o); a = p + o * th; b = p - o * lean + UP * h; m = (a + b) / 2 + o * th * .6; return dict(grid(np.stack([p - UP * .004 + o * .001, a, m, b + o * th, b + UP * .002, b - o * .001, p - o * .001], 1), closed=not gap), neck=1)
def tube(path, r, k=8, closed=False, flat=1.):
    path = np.asarray(path, float); n = len(path); t = unit(np.gradient(path, axis=0)) if not closed else unit(np.roll(path, -1, 0) - np.roll(path, 1, 0)); up = unit(np.cross(t, np.array([.3, .2, 1.])))
    b = np.cross(t, up); r = np.broadcast_to(r, n)[:, None, None]; a = np.linspace(0, 2 * np.pi, k + 1); return grid(path[:, None] + r * (np.cos(a)[None, :, None] * up[:, None] + flat * np.sin(a)[None, :, None] * b[:, None]), closed)
def disc(p, n, r=.0055, h=.0022):
    n = unit(n); a = unit(np.cross(n, [0, 1, .01])); b = np.cross(n, a); A = np.linspace(0, 2 * np.pi, 13); ring = lambda q, z: p + z * n + q * (np.cos(A)[:, None] * a + np.sin(A)[:, None] * b); return grid(np.stack([ring(r, 0), ring(r, h * .7), ring(r * .85, h), ring(r * .6, h * .75), ring(0, h * .75)], 1))
def box(c_, s, R=np.eye(3), rnd=.35, n=9):
    u = np.linspace(-1, 1, n); m = trimesh.creation.box((2, 2, 2)).subdivide().subdivide().subdivide(); v = m.vertices; l = np.linalg.norm(v, axis=1, keepdims=True); q = v * (1 - rnd) + v / l * rnd * 1.18; q = np.clip(q, -1, 1); v = (q * np.array(s) / 2) @ R.T + c_; return dict(v=v, f=np.array(m.faces), r=v.copy())
def front(g, x, y, z=1):
    """Point and normal on the front (z=1) or back of a garment at (x, y)."""
    v = g['v']; n = normals(v, g['f']); s = np.flatnonzero(n[:, 2] * z > .15); i = s[np.argmin(np.hypot(v[s, 0] - x, v[s, 1] - y))]; j = s[np.argsort(np.hypot(v[s, 0] - x, v[s, 1] - y))[:4]]; p = v[j].mean(0); p[0], p[1] = x, y; return p, unit(n[j].mean(0))
def buttons(g, x, ys, r=.0055): return [disc(p + n * .0015, n, r) for p, n in (front(g, x, y) for y in ys)]
def rect(g, x0, x1, y0, y1, z=1, r=.008):
    """Rounded rectangle on the front or back, in fabric coordinates."""
    v = g['r']; q = np.abs(v[:, 0] - (x0 + x1) / 2) - (x1 - x0) / 2 + r; w = np.abs(v[:, 1] - (y0 + y1) / 2) - (y1 - y0) / 2 + r; d = np.hypot(np.maximum(q, 0), np.maximum(w, 0)) + np.minimum(np.maximum(q, w), 0) - r; return np.where(normals(g['r'], g['f'])[:, 2] * z > .1, d, 9)
def merge(*gs):
    gs = [g for g in gs if g is not None]; k = np.cumsum([0] + [len(g['v']) for g in gs]); return dict(v=np.concatenate([g['v'] for g in gs]), f=np.concatenate([g['f'] + o for g, o in zip(gs, k)]), r=np.concatenate([g['r'] for g in gs]), e=np.concatenate([g['e'] if 'e' in g else np.full(len(g['v']), 1.) for g in gs]), uv=np.concatenate([g['uv'] if 'uv' in g else np.full((len(g['v']), 2), np.nan) for g in gs]))

# ---- parts: 0 cloth, 1 raised cloth, 2 rib, 3 buttons/metal, 4 second colour, 5 sole ----
def build(c, k):
    V = c.V; arm = lambda g: c.armt(g['r']); W = c.waist; neck_y = V.neckc[1]; fem = c.g == 'female'; P = []; add = lambda t, g: g is not None and P.append((t, g)); jb = np.full(NB, .015)
    hemd = lambda g: np.abs(g['r'][:, 1] - g['r'][:, 1].min())
    def cuffs(g, w, t0, part=2, off=.002): t = arm(g); add(part, patch(g, np.where(t > 0, (t0 - w - t) * .5, 9), off))
    def neckrib(g, w=.018, off=.0018): p = neckloop(g); d = cKDTree(p).query(g['v'])[0]; add(2, patch(g, d - w, off))
    if k in ('tee', 'tank', 'polo', 'camp', 'henley'):
        g = top(c, **{'henley': dict(sleeve=1.02, hem=.0, ease=.019, aease=.017, neck=(.008, .03), tilt=.62, bend=.035, comp=.95, edge=.0074), 'tee': dict(sleeve=.33, hem=.0, ease=.018, neck=(.006, .03), tilt=.62, bend=.032, comp=.95, edge=.0072), 'tank': dict(sleeve=0, hem=.0, ease=.014, neck=(.02, .03) if fem else (-.03, .04), tilt=.66 if fem else 1., bend=.035, comp=.95, edge=.0072), 'polo': dict(sleeve=.33, hem=.0, ease=.019, neck=(.004, .024), tilt=.8, bend=.05, comp=.95, edge=.0074), 'camp': dict(sleeve=.38, hem=-.005, ease=.032, aease=.03, neck=(.01, .028) if fem else (.004, .028), tilt=.75, bend=.045, comp=.92, edge=.0074)}[k]); add(0, hems(g))
        if k in ('tee', 'tank', 'henley'): neckrib(g, .017 if k != 'tank' else .012)
        if k == 'henley': y = neckloop(g)[:, 1].min(); add(1, patch(g, rect(g, -.015, .015, y - .125, y + .05), .002)); [add(3, b) for b in buttons(g, 0, [y - .025, y - .065, y - .105], .0045)]; cuffs(g, .05, 1.02)
        if k == 'polo': p = neckloop(g); add(1, collar(p, .022, .036, .02, .012, g, .02)); y = p[:, 1].min(); add(1, patch(g, rect(g, -.016, .016, y - .13, y + .05), .002)); [add(3, b) for b in buttons(g, 0, [y - .035, y - .08, y - .118], .005)]; cuffs(g, .035, .33)
        if k == 'camp': p = neckloop(g); y = p[:, 1].min(); add(1, collar(p, stand=.02, fall=.05, point=.034, gap=.03, spread=.05, on=g)); add(1, patch(g, rect(g, -.017, .017, 0, y + .05), .0018)); [add(3, b) for b in buttons(g, 0, np.arange(y - .05, c.hip + .06, -.095))]; add(7, patch(g, rect(g, .055, .15, y - .2, y - .085), .0022))
    elif k == 'shirt':
        g = top(c, sleeve=1.02, hem=-.02, ease=.016, aease=.013, neck=(.012 if fem else .006, .024), tilt=.75, bend=.1 if fem else .055, comp=.5 if fem else .9, edge=.0074, tail=.05, waist=.014 if fem else .004); add(0, hems(g)); p = neckloop(g); add(1, collar(p, on=g)); y = p[:, 1].min(); add(1, patch(g, rect(g, -.017, .017, 0, y + .05), .0018)); [add(3, b) for b in buttons(g, 0, np.arange(y - .055, c.hip + .02, -.092))]; cuffs(g, .115, 1.02, 1); add(7, patch(g, rect(g, .055, .145, y - .2, y - .085), .002))
    elif k in ('knit', 'turtleneck', 'hoodie'):
        h = k == 'hoodie'; g = top(c, sleeve=1.03, hem=.0 if h else .01, ease=.034 if h else .024, aease=.032 if h else .022, neck=(.01, .03) if k == 'knit' else (.018, .03) if h else (.032, .03), tilt=.55, thick=.006, bend=.07, comp=.95, edge=.0084, hang=1, taper=.14); add(0, hems(g, th=.004)); cuffs(g, .11 if h else .1, 1.03); add(2, patch(g, hemd(g) - .055, .003))
        if k == 'knit': neckrib(g, .024, .003)
        if k == 'turtleneck': p = neckloop(g); add(2, band(p, .062, .004, .006)); q = p + UP * .058; add(2, band(q, -.04, -.007, .006))
        if h:
            p = neckloop(g); u = np.linspace(0, 2 * np.pi, len(p), endpoint=False); back = (1 - np.cos(u)) / 2; o = p - p.mean(0); o[:, 1] = 0; o = unit(o); A = np.linspace(0, 2 * np.pi, 13); rr = .012 + .036 * back; rows = []
            ctr = p + o * (rr * .55 + .016 * back)[:, None] + UP * (.009 - .012 * back)[:, None]
            for a in A: rows.append(ctr + (rr * np.cos(a))[:, None] * o * (1 + .35 * back)[:, None] + UP * (rr * np.sin(a) * (1 - .35 * back) - .055 * back * max(np.cos(a), 0))[:, None])
            add(1, grid(np.stack(rows, 1), True)); add(7, patch(g, np.maximum(rect(g, -.15, .15, c.hip + .065, c.hip + .24), (np.abs(g['r'][:, 0]) - .15 + np.maximum(0, g['r'][:, 1] - c.hip - .12) * .5)), .004))
            for s in (-1, 1): q, n = front(g, s * .035, p[:, 1].min() - .01); path = np.array([q + n * .006 + UP * .03, q + n * .008, q + n * .009 - UP * .06, q + n * .01 - UP * .13 + [s * .004, 0, 0]]); add(4, tube(resample(path, 14), .0028, 6))
    elif k == 'kurta':
        g = top(c, sleeve=1.02, hem=-.3, ease=.026, aease=.022, neck=(.018 if fem else .01, .024), tilt=.75, slit=.17, bend=.045, comp=.9, taper=.02, edge=.0086); add(0, hems(g)); p = neckloop(g); add(1, band(p, .03, .009)); y = p[:, 1].min(); add(1, patch(g, rect(g, -.017, .017, y - .34, y + .05), .002)); [add(3, b) for b in buttons(g, 0, np.arange(y - .05, y - .33, -.07), .005)]; t = arm(g)
    elif k in ('dress',):
        g = top(c, sleeve=.2, hem=c.knee - c.hip + .03, ease=.013, aease=.016, neck=(-.01, .035), tilt=.85, waist=.03, taper=-.05, bend=.04, comp=.9, edge=.0088); add(0, hems(g)); neckrib(g, .012, .0012); add(1, patch(g, abs(g['r'][:, 1] - W - .05) - .014, .002))
    elif k in ('blazer', 'overshirt', 'denimjacket', 'bomber', 'coat', 'puffer', 'gilet', 'cardigan'):
        bt = W + .02; ny = neck_y
        vee = lambda y: np.where(y > bt, .012 + (y - bt) / (ny - bt) * .062, .012 + (bt - y) * .16)
        strt = lambda y: .034 + np.maximum(0, y - ny + .06) * .25
        S = {'cardigan': dict(sleeve=1.03, hem=.0, ease=.03, aease=.024, open_=lambda y: np.where(y > bt + .06, .022 + (y - bt - .06) / (ny - bt - .06) * .055, .022), neck=(.032, .02), tilt=.4, bend=.07, comp=.9, thick=.006), 'blazer': dict(sleeve=1.0, hem=-.03, ease=.026, aease=.019, button=[bt - .015], open_=vee, neck=(.03, .02), tilt=.35, bend=.45, thick=.006), 'coat': dict(sleeve=1.03, hem=c.knee - c.hip + .03, ease=.038, aease=.027, button=[bt - .015, bt - .13], open_=lambda y: vee(y) + .012, neck=(.032, .02), tilt=.35, bend=.5, thick=.008, taper=.0, edge=.0096),
             'overshirt': dict(sleeve=1.02, hem=-.03, ease=.031, aease=.024, open_=strt, neck=(.032, .02), tilt=.4, bend=.2, comp=.3, thick=.005), 'denimjacket': dict(sleeve=1.02, hem=.07, ease=.029, aease=.022, open_=strt, neck=(.032, .02), tilt=.4, bend=.3, comp=.3, thick=.005),
             'bomber': dict(sleeve=1.03, hem=.055, ease=.038, aease=.03, open_=strt, neck=(.032, .02), tilt=.4, bend=.3, comp=.3, thick=.006, scale=1.02), 'puffer': dict(sleeve=1.03, hem=.03, ease=.042, aease=.034, open_=strt, neck=(.036, .02), tilt=.35, bend=.5, thick=.01, edge=.0095), 'gilet': dict(sleeve=0, hem=.02, ease=.036, aease=.02, open_=strt, neck=(.03, .02), tilt=.4, bend=.4, thick=.008)}[k]
        g = top(c, body=jb, **{'comp': .2, **S}); r = g['r']; ax = np.abs(r[:, 0]); fr = r[:, 2] > V.neckc[2] - .02; op = S['open_']; de = np.where(fr, ax - op(r[:, 1]), 9)
        if k == 'puffer' or k == 'gilet':
            t = arm(g); per = .062; ph = np.where(t > 0, t * .55 / per, (r[:, 1] - c.hip) / per); g['v'] = g['v'] + normals(g['v'], g['f']) * ((.016 if k == 'puffer' else .009) * np.sqrt(np.abs(np.sin(ph * np.pi))) - .004)[:, None] * np.clip(rim(g['v'], g['f']) / .03, 0, 1)[:, None] ** .5
        add(0, hems(g, .02, .004))
        yo = r[:, 1]; nl = [l for l in loops(g['f'])][0]; lp = g['v'][nl]; lr = g['r'][nl]
        # the neck edge: the part of the long front-and-neck loop that lies on the neck plane
        n = unit(np.array([0, 1, S['tilt']])); p0 = V.neckc + [0, S['neck'][0], S['neck'][1]]; on = lr[:, 1] > ny - .012 if k in ('blazer', 'coat') else np.abs((lr - p0) @ n) < .006; h = np.flatnonzero(on); i = int(np.argmax(np.diff(np.r_[h, h[0] + len(on)]))) if len(h) else 0; q = np.roll(lp, -h[(i + 1) % len(h)], 0)[:(h[i] - h[(i + 1) % len(h)]) % len(on) + 1] if len(h) else lp[:0]  # everything outside the longest stretch off the neck line, so one stray point can't cut a collar in two
        if len(q) > 6:
            q = q if q[0, 0] > q[-1, 0] else q[::-1]; q = resample(q, 60)
            for _ in range(40 if k in ('blazer', 'coat') else 4): q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
            if k in ('blazer', 'coat'): add(1, collar(q, .026, .05 if k == 'blazer' else .062, .004, 0, g, .012))
            elif k in ('bomber',): add(2, bandopen(q, .042))
            elif k == 'puffer': add(1, bandopen(q, .06, .012))
            elif k == 'gilet': add(1, bandopen(q, .04, .006))
            elif k != 'cardigan': add(1, collar(q, .024, .052, .022, 0, g, .02))
        if k in ('blazer', 'coat'):
            top_ = ny - .01; wmax = .082 if k == 'blazer' else .1; u = np.clip((yo - bt) / (top_ - bt), 0, 1); width = wmax * np.where(u < .74, u / .74, np.where(u < .79, .62, .8)) ** .9
            add(1, patch(g, np.where(fr & (yo > bt - .002), de - width, 9), .0045)); dy = c.hip + .075
            for s in (-1, 1): add(1, patch(g, rect(g, *sorted((s * .075, s * .185)), dy, dy + .045), .003))
            add(1, patch(g, rect(g, .085, .165, ny - .2, ny - .185, r=.003), .002)); [add(3, b) for b in buttons(g, -.012, [bt - .012, bt - .1], .009)]
        else:
            if k != 'puffer': add(2 if k == 'cardigan' else 1, patch(g, np.where(yo < ny - .02, np.maximum(de - (.03 if k != 'bomber' else .012), -9), 9), .002))
            if k in ('overshirt', 'denimjacket'):
                for s in (-1, 1):
                    a = sorted((s * .075, s * .175)); add(1, patch(g, rect(g, *a, ny - .27, ny - .15), .0025)); add(1, patch(g, rect(g, *a, ny - .175, ny - .14), .0045))
                xb = -strt(np.array([W]))[0] - .015; [add(3, b) for b in buttons(g, xb, np.arange(ny - .09, r[:, 1].min() + .04, -.1), .0075)]; cuffs(g, .085, 1.02, 1); add(1, patch(g, hemd(g) - (.04 if k == 'denimjacket' else .02), .002))
            if k in ('bomber', 'cardigan'): cuffs(g, .1, 1.03); add(2, patch(g, hemd(g) - .06, .003))
            if k == 'cardigan': [add(3, b) for b in buttons(g, -.036, np.arange(bt + .03, r[:, 1].min() + .04, -.095), .0075)]
    elif k in ('jeans', 'chinos', 'trousers', 'cargos', 'joggers', 'shorts', 'dhoti'):
        S = {'dhoti': dict(leg=(.034, .07), ease=.03, hem=.07, bend=.04, comp=.9, taper=.0, thick=.003), 'jeans': dict(leg=(.009, .014), ease=.007, hem=.062, bend=.12, taper=.1, comp=.85, edge=.008), 'chinos': dict(leg=(.011, .015), ease=.008, hem=.062, bend=.1, comp=.9, taper=.095, edge=.008), 'trousers': dict(leg=(.017, .022), ease=.014, hem=.058, bend=.09, comp=.9, taper=.06, edge=.0082), 'cargos': dict(leg=(.021, .024), ease=.015, bend=.09, comp=.9, taper=.06), 'joggers': dict(leg=(.022, .026), ease=.016, hem=.075, bend=.06, comp=.95, taper=.1), 'shorts': dict(leg=(.024, .036), ease=.013, hem=c.knee + .06, bend=.09, comp=.9, taper=.03)}[k]
        g = bottom(c, **S); r = g['r']; w = g['waist']; add(0, hems(g)); y = r[:, 1] - .012 * (V.neckc[2] - r[:, 2]) / .1; add(2 if k == 'joggers' else 1, patch(g, w - .036 - y, .0022))
        if k == 'dhoti':  # gathered front pleats that fall from the waist
            for i, x in enumerate((-.034, -.012, .012, .034)): add(1, patch(g, rect(g, x - .009, x + .009, c.knee - .02, w - .02, r=.006), .006 + .003 * (i % 2)))
            return P
        add(1, patch(g, rect(g, -.002, .022, c.hip + .045, w - .03, r=.012), .0016))
        if k != 'joggers': add(3, disc(*(lambda p, n: (p + n * .003, n))(*front(g, .003, w - .018)), .008, .003))
        else: add(2, patch(g, hemd(g) - .05, .003)); [add(4, tube(resample(np.array([q + n * .004, q + n * .008 - UP * .03, q + n * .009 - UP * .11 + [s * .012, 0, 0]]), 12), .003, 6)) for s in (-1, 1) for q, n in [front(g, s * .012, w - .02)]]
        if k in ('jeans', 'chinos', 'trousers', 'cargos'):
            for s in (-1, 1): a = sorted((s * .045, s * .135)); add(1, patch(g, rect(g, *a, w - .22, w - .085, -1, .012), .0018 if k != 'jeans' else .0024))
        if k == 'cargos':
            for s in (-1, 1):
                th = r[:, 0] * s; kz = np.abs(r[:, 2] - .015); ym = c.knee + .16; d = np.maximum(kz - .075, np.abs(r[:, 1] - ym) - .085); nn = normals(r, g['f'])[:, 0] * s; add(1, patch(g, np.where((nn > .45) & (th > .1), d, 9), .012)); add(1, patch(g, np.where((nn > .45) & (th > .1), np.maximum(kz - .08, np.abs(r[:, 1] - ym - .075) - .024), 9), .016))
    elif k == 'skirt': g = skirt(c, c.knee + .04); add(0, hems(g)); add(1, patch(g, g['waist'] - .034 - g['r'][:, 1], .002))
    elif k in SHOES: shoes(c, k, add)
    else: extras(c, k, add)
    return P

def bandopen(p, h=.042, th=.004): c_ = p.mean(0) + [0, 0, .02]; o = p - c_; o[:, 1] = 0; o = unit(o); b = p + UP * h - o * .002; return grid(np.stack([p + o * .002, p + o * th * 1.6 + UP * h * .3, p + o * th * 1.6 + UP * h * .7, b + o * th, b + UP * .003, b - o * .002, p - o * .002], 1))
def lapelcollar(p, stand, fall):
    n = len(p); u = np.linspace(0, 1, n); e = np.minimum(u, 1 - u); c_ = p.mean(0) + [0, 0, .02]; o = p - c_; o[:, 1] = 0; o = unit(o); st = p + UP * (stand * np.clip(e / .16, .12, 1))[:, None] - o * .002; down = unit(o * .55 - UP + np.array([0, 0, .35]) * np.exp(-(e / .1) ** 2)[:, None]); L = (fall * np.clip(.72 + e * 3, 0, 1))[:, None]
    ed = st + o * .004 + down * L; m = (st + ed) / 2 + o * .008; return grid(np.stack([p - o * .001, st, st + o * .005 + UP * .002, m, ed, ed - o * .003], 1))

# ---- shoes: solid shapes grown from the foot ----
SHOES = ('sneakers', 'hightops', 'loafers', 'derbies', 'boots', 'sandals')
def shoes(c, k, add):
    import cv2; h = .0032
    for s in (1, -1):
        sel = (c.x1[:, 0] * s > 0) & (c.x1[:, 1] < .32); p = c.x1[sel]; fm = trimesh.Trimesh(c.x1, BODY_F[sel[BODY_F].all(1)], process=False)
        lo = p[p[:, 1] < .13].min(0) - .035; hi = p[p[:, 1] < .13].max(0) + .035; lo[1] = -.03; hi[1] = .24; n = np.ceil((hi - lo) / h).astype(int); g = np.stack(np.meshgrid(*[lo[i] + h * np.arange(n[i]) for i in range(3)], indexing='ij'), -1)
        mesh = wp.Mesh(wp.array(c.x1, dtype=wp.vec3), wp.array(BODY_F.flatten(), dtype=wp.int32), support_winding_number=True); o = wp.zeros(int(n.prod()), dtype=wp.int32); wp.launch(inside, int(n.prod()), [mesh.id, wp.array(g.reshape(-1, 3), dtype=wp.vec3), o]); m = o.numpy().reshape(n).astype(bool)
        # fill between toes: convex hull of each height slice, low down only
        for j in range(n[1]):
            y = lo[1] + h * j; a = m[:, j].astype(np.uint8)
            if a.any() and y < .075: b = np.zeros_like(a); cv2.fillConvexPoly(b, cv2.convexHull(np.argwhere(a)[:, ::-1].astype(np.int32)), 1); m[:, j] = b
        fp = m[:, (np.arange(n[1]) * h + lo[1]) < .06].any(1); toe = p[p[:, 1] < .06][:, 2].max(); heel = p[p[:, 1] < .06][:, 2].min(); L = toe - heel; dress = k in ('loafers', 'derbies', 'boots')
        E = nd.distance_transform_edt; sd = (E(~m) - E(m)) * h; Y = g[..., 1]; Z = g[..., 2]; fz = (Z - heel) / L
        fd = nd.gaussian_filter((E(~fp) - E(fp)) * h, 3.5) - .001; ext = .014 if dress else .008; cz = np.clip((fz - .75) / .25, 0, 1); fdy = fd[:, None, :].repeat(n[1], 1)
        # a last: longer and cleaner than the foot, toe box rounded
        roof = .062 - .028 * np.clip((fz - .5) / .5, 0, 1) if not k in ('sneakers', 'hightops') else .068 - .03 * np.clip((fz - .5) / .5, 0, 1)
        last = np.maximum(nd.shift(fdy, (0, 0, ext / h), mode='nearest'), 0 - 9); last = np.minimum(last, fdy) - .006; box_ = -smin(-last, roof - Y, .034); up = smin(sd - .0055, np.where(fz > .5, box_, .05), .014); up = nd.gaussian_filter(up, 2.2)
        top_y = {'sneakers': .078, 'hightops': .15, 'loafers': .066, 'derbies': .076, 'boots': .175, 'sandals': .2}[k]
        def mc(F, q=1.): v, f, _, _ = measure.marching_cubes(nd.gaussian_filter(F, .9), 0, spacing=(h,) * 3); v = v + lo; t = trimesh.Trimesh(v, f[:, ::-1]); t = max(t.split(only_watertight=False), key=lambda x: len(x.faces)); return np.array(t.vertices), np.array(t.faces)
        v, f = mc(np.maximum(up, -Y - .002)); fzv = (v[:, 2] - heel) / L
        line = top_y + np.where(fzv < .2, .012 * (1 - fzv / .2), 0) if k not in ('boots', 'hightops') else np.full(len(v), top_y)
        def fin(v, f, e): v, f = remesh(v, f, e); return dict(v=v, f=f, r=v.copy())
        st = {'sneakers': .02, 'hightops': .02, 'loafers': .012, 'derbies': .014, 'boots': .016, 'sandals': .018}[k]; heelh = .012 if dress else 0
        sole_up = {'sneakers': .008, 'hightops': .008}.get(k, .0); w = .003 if k in ('sneakers', 'hightops') else .0015
        S = np.maximum(np.minimum(fdy, nd.shift(fdy, (0, 0, ext / h), mode='nearest')) - w - .006, np.maximum(Y - sole_up, -.022 - Y)); arch = np.where((fz > .3) & (Y < -.022 + heelh), 1, 0) if dress else np.zeros_like(Y); S = np.where(arch > 0, .01, S)
        sv, sf = mc(S); add(5, fin(sv, sf, .007))
        if k == 'sandals':
            for a, b in ((.6, .78), (.28, .4)):
                q, r_ = clip(v, f, np.maximum(np.maximum(np.maximum(a - fzv, fzv - b) * L, -.001 - v[:, 1]), v[:, 1] - .066)); add(0, hems(fin(q, r_, .006), .006, .002))
            q, r_ = clip(v, f, np.maximum(np.abs(v[:, 1] - .075 - .02 * fzv) - .009, -9)); add(0, hems(fin(q, r_, .006), .006, .002)); continue
        q, r_ = clip(v, f, v[:, 1] - line); u = fin(q, r_, .0062); add(0, hems(u, .012, .003)); fz2 = (u['r'][:, 2] - heel) / L; nn = normals(u['v'], u['f'])
        if k in ('sneakers', 'hightops', 'derbies'):
            cx = lambda z: np.interp(z, np.linspace(.35, .8, 10), [np.median(u['v'][(abs(fz2 - t) < .03) & (nn[:, 1] > .5), 0]) if ((abs(fz2 - t) < .03) & (nn[:, 1] > .5)).any() else np.nan for t in np.linspace(.35, .8, 10)])
            xc = np.nan_to_num(cx(fz2), nan=s * .12); tongue = np.maximum(np.abs(u['v'][:, 0] - xc) - .014, np.maximum(.3 - fz2, fz2 - .68) * L)
            add(1, patch(u, np.where(nn[:, 1] > -.1, np.maximum(np.maximum(-(np.abs(u['v'][:, 0] - xc) - .013), np.abs(u['v'][:, 0] - xc) - .034), np.maximum(.3 - fz2, fz2 - .7) * L), 9), .0022))
            if k != 'derbies': add(4 if k == 'hightops' else 1, patch(u, np.maximum((.8 - fz2) * L, .012 - u['v'][:, 1]), .002)); add(1, patch(u, np.maximum((fz2 - .16) * L, u['v'][:, 1] - .06), .002))
            for t in np.linspace(.4, .66, 5):
                i = np.flatnonzero((abs(fz2 - t) < .02) & (nn[:, 1] > .1)); x0 = xc[i].mean(); ps = []
                for dx in np.linspace(-.021, .021, 7): j = i[np.argmin(abs(u['v'][i, 0] - x0 - dx))]; ps.append(u['v'][j] + nn[j] * .0045)
                add(4 if k == 'hightops' else 3, tube(resample(np.array(ps), 9), .0027, 6, flat=.6))
        if k == 'loafers':
            add(1, patch(u, np.maximum(np.abs(fz2 - .57) * L - .016, .02 - u['v'][:, 1]), .003)); top_mask = np.where(nn[:, 1] > .35, np.abs(np.hypot((u['v'][:, 0] - np.median(u['v'][nn[:, 1] > .5, 0])) / .034, (fz2 - .62) / .27) - 1) * .03 - .0035, 9); add(1, patch(u, np.maximum(top_mask, (.5 - fz2) * L), .002))
        if k == 'boots':
            for sd_ in (1, -1): add(2, patch(u, np.maximum(np.where(nn[:, 0] * sd_ > .4, np.abs(fz2 - .27) * L - .024 - .06 * (u['v'][:, 1] - .12), 9), .055 - u['v'][:, 1]), .0012))

def shell(c, F, phi, edge=.008): v, f = surface(F); v, f = clip(v, f, phi(v)); v, f = remesh(v, f, edge); return dict(v=v, f=f, r=v.copy())
def extras(c, k, add):
    V = c.V; g = V.g; B1 = c.x1
    if not hasattr(c, 'post'):  # posed-body fields for things that are worn, not draped
        m = trimesh.Trimesh(B1, BODY_F, process=False); occ = V._fill(m); near = V.lab[cKDTree(B1).query(g[occ])[1]]; idx = np.argwhere(occ)
        def part(*ks): o = np.zeros(N, bool); o[tuple(idx[np.isin(near, ks)].T)] = True; return o
        c.post = dict(trunk=V.hull(part(0, 3, 4), ymin=c.hip), head=part(5), arm=[part(1), part(2)], all=occ)
    p = c.post; W = c.waist - .035; bone = lambda n: np.array(joint1(c, n)); ey = B_eye(c)
    if k == 'belt':
        F = V.sdf(p['trunk']) - .0125; b = shell(c, F, lambda v: np.abs(v[:, 1] - W + .018 - .012 * (V.neckc[2] - v[:, 2]) / .1) - .016, .009); add(0, hems(b, .004, .004)); q, n = front(b, 0, W - .02); R = np.stack([[1, 0, 0], UP, [0, 0, 1]], 1)
        for d, s in (((0, .02, 0), (.05, .006, .005)), ((0, -.02, 0), (.05, .006, .005)), ((.022, 0, 0), (.006, .044, .005)), ((-.022, 0, 0), (.006, .044, .005)), ((.004, 0, 0), (.036, .004, .004))): add(3, box(q + np.array(d) + [0, 0, .004], s, R))
    elif k in ('watch', 'bracelet'):
        a, b = bone('lowerarm_l'), bone('hand_l'); d = unit(b - a); w = b - d * .028; F = V.sdf(p['arm'][0]); far = lambda v: np.where(np.linalg.norm(v - w, axis=1) < .07, np.abs((v - w) @ d), 1)
        if k == 'watch':
            s = shell(c, F - .0045, lambda v: far(v) - .0095, .005); add(4, hems(s, .003, .002)); out = unit(np.array([1., 0, .25]) - d * (np.array([1., 0, .25]) @ d)); j = np.argmax((s['v'] - w) @ out); q = w + out * ((s['v'][j] - w) @ out); ax = np.cross(d, out); A = np.linspace(0, 2 * np.pi, 33)
            ring = lambda r, z: q + out * z + r * (np.cos(A)[:, None] * d + np.sin(A)[:, None] * ax); add(3, grid(np.stack([ring(.0195, -.004), ring(.0205, .002), ring(.0205, .006), ring(.019, .0082), ring(.0172, .0082), ring(.0168, .0072)], 1))); add(0, grid(np.stack([ring(.0169, .0073), ring(.009, .0074), ring(0., .0074)], 1)))
            for t, l in ((.9, .009), (2.6, .013)): e = np.cos(t) * d + np.sin(t) * ax; add(3, tube(np.array([q + out * .0082, q + out * .0082 + e * l * .5, q + out * .0082 + e * l]), .0006, 5))
            add(3, tube(np.array([q + ax * .02 + out * .003, q + ax * .0225 + out * .003, q + ax * .0245 + out * .003]), .0024, 8))
        else:
            s = shell(c, F - .006, lambda v: far(v) - .003, .005); ls = loops(s['f']); q = resample(s['v'][ls[0]], 30, True); [add(0 if i % 5 else 3, dict(v=u.vertices * .0042 + x, f=np.array(u.faces), r=u.vertices * .0042 + x)) for i, x in enumerate(q) for u in [trimesh.creation.icosphere(1)]]
    elif k in ('cap', 'beanie', 'bucket'):
        H = V.hull(p['head'], ymin=ey[1] - .01); yy = ey[1] + .052; ztil = {'cap': .12, 'beanie': .2, 'bucket': .06}[k]; F = V.sdf(p['head'] if k == 'beanie' else H) - (.013 if k == 'beanie' else .012); F = nd.gaussian_filter(F, 1.5); zc = ey[2] - .09
        base = lambda v: yy + ztil * (v[:, 2] - zc) - .012
        s = shell(c, F, lambda v: base(v) - v[:, 1], .0085); 
        if k == 'beanie': s['v'][:, 1] += .02 * np.clip((s['v'][:, 1] - yy - .05) / .06, 0, 1); s['r'] = s['v'].copy(); add(2, hems(s, .012, .004)); add(2, patch(s, s['v'][:, 1] - base(s['v']) - .048, .006))
        else:
            add(0, hems(s, .01, .003)); l = loops(s['f'])[0]; q = resample(s['v'][l], 72, True); cc = q.mean(0)
            if k == 'cap':
                ang = np.linspace(-1.12, 1.12, 33); th = np.arctan2(q[:, 0] - cc[0], q[:, 2] - cc[2]); o = np.argsort(th); E0 = np.stack([np.interp(ang, th[o], q[o, i]) for i in range(3)], 1); rows = []
                for u in np.linspace(0, 1, 7): rows.append(E0 + np.stack([np.sin(ang) * .012 * u, -.018 * u - .012 * u * (np.sin(ang) ** 2) - .008 * u * u, .074 * u * np.cos(ang * .92) ** .6], 1))
                rows = np.stack(rows, 1); add(1, grid(np.concatenate([rows, rows[:, ::-1] - UP * .003], 1))); add(1, disc(s['v'][np.argmax(s['v'][:, 1])], UP, .007, .005))
            else: o = q - cc; o[:, 1] = 0; o = unit(o); add(1, grid(np.stack([q + o * .055 * u - UP * .034 * u + UP * .001 for u in np.linspace(0, 1, 6)] + [q + o * .055 * u - UP * .034 * u - UP * .003 for u in np.linspace(1, 0, 6)], 1), True))
    elif k == 'glasses':
        for s in (1, -1):
            e = B_eye(c, s); ctr = e + [s * .003, -.008, .031]; A = np.linspace(0, 2 * np.pi, 41)[:-1]; sq = lambda a, r: np.sign(np.cos(a)) * np.abs(np.cos(a)) ** r; pt = np.stack([ctr[0] + .0262 * np.sign(np.cos(A)) * np.abs(np.cos(A)) ** .72, ctr[1] + .021 * np.sign(np.sin(A)) * np.abs(np.sin(A)) ** .72, ctr[2] - 6 * (np.cos(A) * .026) ** 2 * 1. - s * np.cos(A) * .003], 1); add(1, tube(pt, .0021, 8, True)); add(6, grid(np.stack([ctr + (pt - ctr) * u + [0, 0, .0015 * (1 - u)] for u in (.98, .6, .3, 0.)], 1), True))
            hx = ctr + [s * .027, .006, -.004]; ear = c.x1[(c.x1[:, 0] * s > .06) & (abs(c.x1[:, 1] - e[1]) < .02) & (abs(c.x1[:, 2] - e[2] + .085) < .012)]; ex = ear[:, 0][np.argmax(ear[:, 0] * s)] if len(ear) else s * .078; add(1, tube(resample(np.array([hx, [s * (abs(ex) + .001), hx[1], e[2] - .03], [s * (abs(ex) + .003), hx[1] + .001, e[2] - .085], [s * (abs(ex) + .001), hx[1] - .022, e[2] - .112]]), 26), .0018, 6))
        a, b = B_eye(c, 1), B_eye(c, -1); add(1, tube(resample(np.array([a + [-.021, -.003, .0305], (a + b) / 2 + [0, .001, .034], b + [.021, -.003, .0305]]), 12), .002, 7))
    elif k in ('necklace', 'tie', 'scarf'):
        ny = V.neckc[1]; tr = V.sdf(p['trunk'] | p['head']); hit = lambda x, y, off: next((np.array([x, y, z]) for z in np.arange(.3, -.1, -.002) if c.at(tr, np.array([[x, y, z]]))[0] < off), np.array([x, y, .05]))
        if k == 'necklace':
            a = np.linspace(-1, 1, 61); pth = np.array([hit(.062 * np.sin(t * 1.5), ny + .035 - .115 * np.cos(t * np.pi / 2) ** 1.3, .021) for t in a]); add(3, tube(pth, .0019, 7))
        elif k == 'tie':
            y0 = ny - .005; y1 = c.waist - .05; Y = np.linspace(y0, y1, 34); off = .034; mid = np.array([hit(0, y, off) for y in Y])
            for i in range(1, len(mid)): mid[i, 2] = max(mid[i, 2], mid[i - 1, 2] - .004)
            mid[:, 2] = nd.gaussian_filter1d(mid[:, 2], 2); u = np.linspace(0, 1, 34); w = np.where(u < .07, .017 + .05 * (.07 - u), .0155 + .026 * ((u - .07) / .93) ** .8); w[-1] = .001; w[-2] = .02; X = np.linspace(-1, 1, 9); P_ = mid[:, None] + np.stack([w[:, None] * X[None], np.zeros((34, 9)), .005 * (1 - X[None] ** 2) + np.where(u[:, None] < .07, .009 * (1 - X[None] ** 2), 0)], -1); add(0, grid(P_[:, ::-1])); add(0, grid(P_ - [0, 0, .004]))
        else:
            a = np.linspace(0, 2 * np.pi, 61)[:-1]; ctr = V.neckc + [0, .045, .012]
            for q, dy in ((1., 0), (1.08, -.03)): pt = ctr + np.stack([np.sin(a) * .088 * q, dy + .012 * np.sin(3 * a) - .022 * np.cos(a), np.cos(a) * .082 * q], 1); add(0, tube(pt, .024 + .004 * np.sin(5 * a), 12, True))
            for s, y1 in ((.05, ny - .42), (-.045, ny - .33)): Y = np.linspace(ny + .01, y1, 26); X = np.linspace(-1, 1, 11); m = np.array([hit(s, y, .04) for y in Y]); m[:, 2] = nd.gaussian_filter1d(np.maximum.accumulate(m[:, 2] * 1.) * .5 + m[:, 2] * .5, 2); P_ = m[:, None] + np.stack([np.linspace(.03, .058, 26)[:, None] * X[None], 0 * X + np.zeros((26, 1)), .006 * np.cos(X * 9)[None] + np.zeros((26, 1))], -1); add(0, grid(P_[:, ::-1])); add(0, grid(P_ - [0, 0, .005]))
    elif k in ('backpack', 'crossbody', 'tote'):
        F = V.sdf(V.hull(p['trunk'] | c.V.trunk * False, hang=0, ymin=c.hip)); F = nd.gaussian_filter(F, 1.5); ny = V.neckc[1]
        if k == 'backpack':
            back = B1[(abs(B1[:, 0]) < .1) & (abs(B1[:, 1] - ny + .2) < .15)][:, 2].min(); add(0, box([0, ny - .25, back - .1], (.29, .43, .15), rnd=.3)); add(1, box([0, ny - .33, back - .18], (.22, .2, .05), rnd=.35))
            for s in (1, -1): st = shell(c, F - .034, lambda v: np.maximum(np.abs(v[:, 0] - s * .105) - .021, np.maximum(ny - .36 - v[:, 1], -(v[:, 2] + .03))), .009); add(1, hems(st, .004, .005))
        elif k == 'crossbody': add(1, hems(shell(c, F - .036, lambda v: np.abs(v[:, 1] - (ny - .24) + .95 * v[:, 0]) - .017, .009), .004, .004)); add(0, box([.2, c.hip + .13, .06], (.07, .17, .23), rnd=.3))
        else:
            h = bone('middle_01_r') + [0, -.03, 0]; add(0, box(h + [-.01, -.4, 0], (.1, .3, .36), rnd=.16))
            for z in (.0, ): pt = np.array([h + [-.01, -.255, -.09], h + [0, -.12, -.06], h + [0, .0, -.02], h + [0, .0, .02], h + [0, -.12, .06], h + [-.01, -.255, .09]]); add(1, tube(resample(pt, 40), .0055, 8))
    elif k == 'ring': a = bone('ring_01_l'); b = bone('ring_02_l'); add(3, ringgeo((a + b) / 2, unit(b - a), .0102, .0016))
def ringgeo(p, d, R, r): a = unit(np.cross(d, [0, .1, 1])); b = np.cross(d, a); A = np.linspace(0, 2 * np.pi, 25)[:-1]; return tube(p + R * (np.cos(A)[:, None] * a + np.sin(A)[:, None] * b), r, 8, True)
def B_eye(c, s=1):
    full = c.B.pose(1); i = slice(14598, 14670) if s == 1 else slice(14670, 14742); e = full[i].mean(0); 
    if e[0] * s < 0: e = full[slice(14670, 14742) if s == 1 else slice(14598, 14670)].mean(0)
    return e
def joint1(c, n):  # a joint after posing: ride the nearest body ring
    p0 = c.V.j[n]; d, i = c.t0.query(p0, k=24); return p0 + (c.x1[i] - c.x0[i]).mean(0)

# ---- fit to the other builds and write GLB ----
_b = {}
def fitted(c, v, r):
    """Follow each build: take the body's own change under every point, smoothed so cloth bridges cleanly, and keep clearance."""
    out = {}; worn = np.abs(r - v).max(1) < 1e-9  # pieces built straight on the finished pose; the rest is matched where arms and body are still apart
    d, i = c.t0.query(r, k=10); d1, i1 = c.t1.query(v, k=10); d[worn], i[worn] = d1[worn], i1[worn]; w = 1 / (d ** 2 + 2e-5); w /= w.sum(1, keepdims=True)
    for b in BUILDS:
        if b == 'regular': continue
        if (c.g, b) not in _b: _b[c.g, b] = person(c.g, b)[:NB]
        q = _b[c.g, b]; out[b] = ((q - c.x1)[i] * w[..., None]).sum(1)
    return out
def write(path, prims, builds, extras_=None):
    """GLB: quantised positions, one morph target per build, custom _MAT (part, seam distance)."""
    bufs, views, acc, meshes = [], [], [], []; off = 0; S = 2.0
    def put(a, ct, ty, norm=False, target=34962, mm=False):
        nonlocal off; b = a.tobytes(); b += b'\0' * (-len(b) % 4); views.append(dict(buffer=0, byteOffset=off, byteLength=len(b), **({'target': target} if target else {}), **({'byteStride': len(a.tobytes()) // len(a)} if target == 34962 else {}))); bufs.append(b); off += len(b); d = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=ty)
        if norm: d['normalized'] = True
        if mm: d['min'] = [int(x) for x in a[:, :3].min(0)]; d['max'] = [int(x) for x in a[:, :3].max(0)]
        acc.append(d); return len(acc) - 1
    q = lambda v: np.c_[np.round(np.clip(v / S, -1, 1) * 32767), np.zeros(len(v))].astype('<i2')
    P = []
    for g in prims:
        A = dict(POSITION=put(q(g['v']), 5122, 'VEC3', True, mm=True), TEXCOORD_0=put(g['uv'].astype('<f4'), 5126, 'VEC2'), **(dict(TEXCOORD_1=put(np.clip(g['uv1'], 0, 1).astype('<f4'), 5126, 'VEC2')) if 'uv1' in g else {}), **(dict(_PA=put(np.round(g['pa'] * 65535).astype('<u2'), 5123, 'VEC4', True), _PB=put(np.round(np.c_[np.clip(g['pb'], 0, 1), np.zeros(len(g['v']))] * 65535).astype('<u2'), 5123, 'VEC4', True)) if 'pa' in g else {}), _MAT=put(g['mat'].astype('u1'), 5121, 'VEC4', True)); t = [dict(POSITION=put(q(g['d'][b]), 5122, 'VEC3', True, mm=True)) for b in builds]; f = g['f'].astype('<u4' if len(g['v']) > 65535 else '<u2'); P.append(dict(attributes=A, **({'targets': t} if t else {}), indices=put(f.reshape(-1), 5125 if len(g['v']) > 65535 else 5123, 'SCALAR', target=34963)))
    J = dict(asset=dict(version='2.0', generator='DRIPFIT twin tools', copyright='CC0-1.0, based on the MakeHuman base mesh'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0, scale=[S] * 3)], meshes=[dict(primitives=P, extras=dict(targetNames=builds, **(extras_ or {})))], accessors=acc, bufferViews=views, buffers=[dict(byteLength=off)])
    j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); B_ = b''.join(bufs); os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    with open(path, 'wb') as h: h.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(B_)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(B_), 0x004E4942) + B_)
@wp.kernel
def ray(m: wp.uint64, p: wp.array(dtype=wp.vec3), d: wp.array(dtype=wp.vec3), o: wp.array(dtype=wp.int32), far: float):
    i = wp.tid(); q = wp.mesh_query_ray(m, p[i] - d[i] * 0.004, d[i], far)
    if q.result: o[i] = 1
def covered(c, g):
    """Body vertices hidden by this garment, kept three rings clear of its openings. Packed as bits."""
    import base64; m = wp.Mesh(wp.array(g['v'], dtype=wp.vec3), wp.array(g['f'].flatten(), dtype=wp.int32)); hit = np.ones(NB, bool); a = unit(np.cross(c.n1, [.3, 1, .2])); b = np.cross(c.n1, a)
    for d in (c.n1, unit(c.n1 + .5 * a), unit(c.n1 - .5 * a), unit(c.n1 + .5 * b), unit(c.n1 - .5 * b)): o = wp.zeros(NB, dtype=wp.int32); wp.launch(ray, NB, [m.id, wp.array(c.x1, dtype=wp.vec3), wp.array(d, dtype=wp.vec3), o, .1]); hit &= o.numpy() > 0
    e, _ = edges(BODY_F)
    for _ in range(2): n = hit.copy(); np.logical_and.at(n, e[:, 0], hit[e[:, 1]]); np.logical_and.at(n, e[:, 1], hit[e[:, 0]]); hit = n
    return base64.b64encode(np.packbits(hit, bitorder='little').tobytes()).decode(), int(hit.sum())
@wp.kernel
def shade(m: wp.uint64, p: wp.array(dtype=wp.vec3), n: wp.array(dtype=wp.vec3), d: wp.array(dtype=wp.vec3), o: wp.array(dtype=float), far: float):
    i = wp.tid(); nn = n[i]; a = wp.normalize(wp.cross(nn, wp.vec3(0.31, 0.21, 0.93))); b = wp.cross(nn, a); s = float(0.0)
    for k in range(d.shape[0]):
        q = wp.mesh_query_ray(m, p[i] + nn * 0.003, a * d[k][0] + b * d[k][1] + nn * d[k][2], far)
        if q.result: s += 1.0 - 0.75 * q.t / far
    o[i] = 1.0 - s / float(d.shape[0])
def occlusion(v, n, f, far=.16, k=72):
    """How open each point is to the sky of the studio: folds, armpits and the space under a collar come out darker."""
    i = np.arange(k) + .5; z = np.sqrt(i / k); t = i * 2.399963; d = np.c_[np.sqrt(1 - z * z) * np.cos(t), np.sqrt(1 - z * z) * np.sin(t), z]; m = wp.Mesh(wp.array(v, dtype=wp.vec3), wp.array(f.flatten().astype(np.int32), dtype=wp.int32)); o = wp.zeros(len(v), dtype=float); wp.launch(shade, len(v), [m.id, wp.array(v, dtype=wp.vec3), wp.array(n, dtype=wp.vec3), wp.array(d, dtype=wp.vec3), o, far]); return o.numpy()
OUTERS = ('blazer', 'overshirt', 'denimjacket', 'bomber', 'coat', 'puffer', 'gilet', 'cardigan')
LEGS = ('jeans', 'chinos', 'trousers', 'cargos', 'joggers', 'shorts', 'dhoti')
def lay(c, k, r):
    """Fabric coordinates in metres, measured around the body or limb from its front centre so stripes and weave do not stretch at the sides, and the signed distance to the nearest sewn seam."""
    V = c.V; J = V.j; ar = c.armt(r); uv = r[:, :2].copy(); s = np.full(len(r), 1.); zc = V.neckc[2] + .012
    def arc(a, b, R): return np.abs(np.arctan2(a, b)) * R
    def near(cur, new, on): return np.where(on & (np.abs(new) < np.abs(cur)), new, cur)
    if k in LEGS:
        t = np.clip((r[:, 1] - J['foot_l'][1]) / (c.hip - J['foot_l'][1]), 0, 1); q = np.sign(r[:, 0]) + (r[:, 0] == 0); cx = J['foot_l'][0] + (J['thigh_l'][0] - J['foot_l'][0]) * t; cz = J['foot_l'][2] + (J['thigh_l'][2] - J['foot_l'][2]) * t; x = r[:, 0] * q - cx; z = r[:, 2] - cz; uv[:, 0] = arc(x, z, .085); s = near(s, z, np.abs(x) > .02); up = r[:, 1] > c.hip - .01; s = near(np.where(up & (x < 0), 1., s), r[:, 0], up)
        return uv, s
    if k == 'skirt': uv[:, 0] = arc(r[:, 0], r[:, 2] - zc, .17); return uv, near(s, r[:, 2] - zc, np.abs(r[:, 0]) > .08)
    uv[:, 0] = arc(r[:, 0], (r[:, 2] - zc) * 1.25, .165); body = ar <= 0; sh = J['upperarm_l']; pit = sh[1] - .11
    s = near(s, r[:, 2] - zc, body & (np.abs(r[:, 0]) > .1) & (r[:, 1] < pit)); s = near(s, r[:, 2] - zc + .012, body & (r[:, 1] > sh[1]) & (np.abs(r[:, 0]) > .06) & (np.abs(r[:, 0]) < abs(sh[0]) + .012))
    for q, sd in (('l', 1), ('r', -1)):
        a, b, h = (J[n + q] for n in ('upperarm_', 'lowerarm_', 'hand_')); d1, d2 = unit(b - a), unit(h - b); m = (ar > 0) & (r[:, 0] * sd > 0); low = (r - b) @ unit(d1 + d2) > 0; o = np.where(low[:, None], b, a); d = np.where(low[:, None], d2, d1); al = ((r - o) * d).sum(1); p = r - o - al[:, None] * d; out = unit(np.cross(np.cross(d, [sd, 0, 0]), d)); fr = np.cross(d, out) * sd * -1; fr = np.where((fr[:, 2] < 0)[:, None], -fr, fr)
        uv[m, 0] = arc((p * out).sum(1), (p * fr).sum(1), .058)[m]; uv[m, 1] = (a[1] - al - low * np.linalg.norm(b - a))[m]; s = near(s, r[:, 0] * sd - abs(a[0]) - .012 + np.maximum(0, a[1] - .03 - r[:, 1]) * .28, (r[:, 0] * sd > .1) & (r[:, 1] > pit - .015) & (ar < .3))
    return uv, s
def quarter(x, z, a, b):
    """How far round a quarter of an oval a point sits, 0 at the front or back centre and 1 at the side, by length of cloth."""
    th = np.arctan2(np.abs(x) / a, np.abs(z) / b); g = np.linspace(0, np.pi / 2, 65); k = np.clip(b / a, .2, 3); i = np.clip(th / (np.pi / 2) * 64, 0, 63.999); j = i.astype(int)
    ds = np.hypot(np.cos(g)[None], np.sin(g)[None] * k[:, None]); cum = np.cumsum(np.c_[np.zeros(len(k)), (ds[:, 1:] + ds[:, :-1]) / 2], 1); n = np.arange(len(k)); return (cum[n, j] * (1 - i + j) + cum[n, j + 1] * (i - j)) / cum[:, -1]
def extents(y, x, z):
    """Half width and front and back depth of the garment at every height."""
    b = np.arange(y.min() - .005, y.max() + .02, .012); k = np.clip(np.digitize(y, b) - 1, 0, len(b) - 1); o = np.full((3, len(b)), np.nan)
    for i in range(len(b)):
        m = k == i
        if m.sum() > 5: o[0, i] = np.abs(x[m]).max(); o[1, i] = max(z[m].max(), .02); o[2, i] = max(-z[m].min(), .02)
    for q in o: bad = np.isnan(q); q[bad] = np.interp(b[bad], b[~bad], q[~bad]); q[:] = nd.gaussian_filter1d(q, 1.5, mode='nearest')
    return [np.interp(y, b + .006, q) for q in o]
def panels(c, k, r, main, sleeve):
    """Where each point sits on the flat garment, so a front photo can be laid on it. A: [centre to side, front or back, height], B: [outer fold to under seam, shoulder to cuff, on the sleeve]. Also the sizes the app needs to compare with the photo."""
    V = c.V; J = V.j; x, y, z = r.T; ax = np.abs(x); zc = V.neckc[2] + .012; M = main; my = M[:, 1]; A = np.zeros((len(r), 3)); B = np.zeros((len(r), 3)); hem = float(np.percentile(my, .3)); soft = lambda d, w=.03: np.clip(.5 + d / w / 2, 0, 1)
    def round_(y, x, z, My, Mx, Mz): a, f, b = [np.interp(y, np.sort(My), e[np.argsort(My)]) for e in extents(My, Mx, Mz)]; return quarter(x, z, np.maximum(a, 1e-3), np.where(z > 0, f, b))
    if k in LEGS:
        cr = c.hip - .012; w = float(my.max()); tt = lambda y: np.clip((y - J['foot_l'][1]) / (c.hip - J['foot_l'][1]), 0, 1)
        cx = lambda y: J['foot_l'][0] + (J['thigh_l'][0] - J['foot_l'][0]) * tt(y); cz = lambda y: J['foot_l'][2] + (J['thigh_l'][2] - J['foot_l'][2]) * tt(y)
        phi = np.degrees(np.arctan2(ax - cx(y), z - cz(y))); leg = np.where(np.abs(phi) <= 90, (phi / 90 + 1) / 2, np.where(phi > 90, 1 - (phi - 90) / 180, (-90 - phi) / 180)); up = my > c.hip - .03; zh = M[up][:, 2].mean(); hip = round_(np.maximum(y, c.hip - .02), x, z - zh, my[up], M[up][:, 0], M[up][:, 2] - zh); u = np.clip((y - c.hip + .03) / .07, 0, 1); u = u * u * (3 - 2 * u)
        A[:, 0] = leg * (1 - u) + hip * u; A[:, 1] = soft((z - cz(y)) * (1 - u) + (z - zh) * u); A[:, 2] = np.where(y > cr, .3 * (w - y) / (w - cr), .3 + .7 * (cr - y) / (cr - hem)); lg = (my < c.hip - .05) & (my > c.hip - .09) & (M[:, 0] > 0); hm = (my < hem + .03) & (M[:, 0] > 0); wb = (my > w - .05); ring = lambda m: round(float(perim(M[m][:, [0, 2]])), 4)
        return A, B, dict(kind='legs', hem=hem, crotch=cr, top=w, waist=ring(wb) / 2, thigh=ring(lg) / 2, cuff=ring(hm) / 2)
    ar = c.armt(r); mar = c.armt(M); tor = mar <= 0; sh = J['upperarm_l']; pit = sh[1] - .11; T = M[tor]; zT = zc
    sx = lambda y: abs(sh[0]) + .012 - np.maximum(0, sh[1] - .03 - y) * .28; low = round_(np.minimum(y, pit + .02), x, z - zT, T[:, 1], T[:, 0], T[:, 2] - zT); u = np.clip((y - pit + .03) / .08, 0, 1); u = u * u * (3 - 2 * u); A[:, 0] = np.clip(low * (1 - u) + ax / sx(y) * u, 0, 1)
    tipx = sx(sh[1]); topat = lambda f: float(np.percentile(T[(np.abs(np.abs(T[:, 0]) - f * tipx) < .012) & (T[:, 1] > pit)][:, 1], 99)); y1, y2 = topat(.55), topat(.9); hps = y1 + (y1 - y2) / .35 * .19; line = np.where(A[:, 0] < .36, hps, hps + (y2 - y1) / .35 * (A[:, 0] - .36))
    A[:, 1] = soft(z - zT + .012 * np.clip((y - sh[1]) / .03, 0, 1)); A[:, 2] = np.where(y < pit, 1 - .6 * (y - hem) / (pit - hem), .4 * (1 - (y - pit) / (line - pit)))
    L = 0; cf = 0
    if sleeve > 0:
        for q, sd in (('l', 1), ('r', -1)):
            a, b, h = (J[n + q] for n in ('upperarm_', 'lowerarm_', 'hand_')); d1, d2 = unit(b - a), unit(h - b); L1 = np.linalg.norm(b - a); L2 = np.linalg.norm(h - b); m = x * sd > 0; lo = (r - b) @ unit(d1 + d2) > 0; o = np.where(lo[:, None], b, a); d = np.where(lo[:, None], d2, d1); al = ((r - o) * d).sum(1); p = r - o - al[:, None] * d; out = unit(np.cross(np.cross(d, [sd, 0, 0]), d)); fr = np.cross(d, out)
            B[m, 0] = (np.abs(np.arctan2((p * fr).sum(1), (p * out).sum(1))) / np.pi)[m]; B[m, 1] = np.clip((al + lo * L1 + .06) / (sleeve * (L1 + L2) + .06), 0, 1)[m]; L = sleeve * (L1 + L2) + .045; en = (mar > sleeve - .08) & (mar < sleeve - .02) & (M[:, 0] * sd > 0); cf = perim((M[en] - b) @ np.stack([unit(np.cross(d2, UP)), unit(np.cross(d2, np.cross(d2, UP)))], 1)) / 2 if en.sum() > 9 else 0
        s = ax - abs(sh[0]) - .012 + np.maximum(0, sh[1] - .03 - y) * .28; B[:, 2] = np.where(((ar > 0) | (y > pit + .03) & (s > -.02)) & (ax > .1), soft(np.maximum(s, np.where(ar > .2, .03, -1)), .02), 0)
    ch = (T[:, 1] < pit) & (T[:, 1] > pit - .04); hm = T[:, 1] < hem + .05
    return A, B, dict(kind='top', hem=hem, pit=float(pit), top=float(hps), chest=float(perim(T[ch][:, [0, 2]])) / 2, bottom=float(perim(T[hm][:, [0, 2]])) / 2, sleeve=float(L), cuff=float(cf))
def perim(p):
    from scipy.spatial import ConvexHull
    return ConvexHull(p).area
def bake(c, k):
    t = time.time(); parts = build(c, k); by = {}
    for p, g in parts: by.setdefault(p, []).append(g)
    prims = []; V = c.V; tops = k in ('henley', 'tee', 'tank', 'polo', 'camp', 'shirt', 'knit', 'turtleneck', 'hoodie', 'kurta', 'dress'); every = merge(*[g for _, g in parts], dict(v=c.x1, f=BODY_F, r=c.x1)); ao = occlusion(every['v'], normals(every['v'], every['f']), every['f']); at = {}; o = 0
    worn = k in SHOES + ('belt', 'watch', 'bracelet', 'cap', 'beanie', 'bucket', 'glasses', 'necklace', 'tie', 'scarf', 'backpack', 'crossbody', 'tote', 'ring'); first = 0 if worn else len(parts[0][1]['v'])
    back = occlusion(every['v'], -normals(every['v'], every['f']), every['f']); ao[first:] = np.maximum(ao, back)[first:]
    for i, (_, g) in enumerate(parts): at[id(g)] = ao[o:o + len(g['v'])]; o += len(g['v'])
    photo = k in LEGS and k != 'dhoti' or tops or k in OUTERS; size = None
    for p, gs in sorted(by.items()):
        g = merge(*gs); r = g['r']; uv, s = (r[:, :2].copy(), np.full(len(r), 1.)) if worn else lay(c, k, r)
        if worn: uv[:, 0] = r[:, 0] + r[:, 2]
        own = np.isfinite(g['uv'][:, 0]); uv[own] = g['uv'][own]; s[own] = 1.
        # packed bytes: part (top 3 bits) and how far the nearest seam is (0 at a seam, so a mere change of side far from one draws nothing), light, distance to edge (0-51 mm), signed distance to seam (+-25 mm)
        mat = np.c_[p * 32 + np.round(np.clip(np.abs(s) / .025, 0, 1) * 31), np.concatenate([at[id(q)] for q in gs]) * 255, np.clip(g['e'] * 5000, 0, 255), np.clip(s * 5000 + 128, 0, 255)].round()
        D = fitted(c, g['v'], r)
        if photo: pa, pb, size = panels(c, k, r, parts[0][1]['r'], getattr(c, 'sleeve', 0)); 
        if photo and size['kind'] == 'top':  # the photo shows a collar's shadowed inside, so a collar is cut from the cloth of the chest
            nk = np.concatenate([np.full(len(q['v']), 'neck' in q) for q in gs]); cz = r[nk, 2].mean() if nk.any() else 0; pa[nk] = np.c_[.2 + .62 * np.abs(np.arctan2(r[nk, 0], r[nk, 2] - cz)) / np.pi, np.ones(nk.sum()), np.clip(.46 + (size['top'] - r[nk, 1]) * 1.4, .25, .75)]; pb[nk] = 0
            own = own & ~nk
        if photo: pa = np.c_[np.clip(pa, 0, 1), ~own]
        if tops:  # `under` hugs the body so a jacket can go over the top
            on = np.abs(r - g['v']).max(1) < 1e-9; d, i = c.t0.query(r, k=6); d1, i1 = c.t1.query(g['v'], k=6); d[on], i[on] = d1[on], i1[on]; w = 1 / (d + 1e-3); w /= w.sum(1, keepdims=True); pt = (c.x1[i] * w[..., None]).sum(1); n = unit((c.n1[i] * w[..., None]).sum(1)); h = ((g['v'] - pt) * n).sum(1); lim = np.interp(g['v'][:, 1], [c.waist - .06, c.waist], [.021, .0065]) + (.0025 if p in (1, 2, 3) else 0); keep = np.clip((g['v'][:, 1] - V.neckc[1] + .035) / .03, 0, 1); D['under'] = -n * (np.maximum(0, h - lim) * (1 - keep) * np.clip((g['v'][:, 1] - c.hip - .02) / .07, 0, 1))[:, None]; near_ = cKDTree(g['v']).query(g['v'], k=14)[1]; D['under'] = D['under'][near_].mean(1)[near_].mean(1)
        else: D['under'] = np.zeros_like(g['v'])
        prims.append(dict(v=g['v'], f=g['f'], uv=uv, mat=mat, d=D, **(dict(pa=pa, pb=pb) if photo else {})))
    cov = None if k in ('necklace', 'tie', 'ring', 'glasses', 'watch', 'bracelet', 'belt', 'backpack', 'crossbody', 'tote', 'sandals', 'scarf') else covered(c, merge(*[x for _, x in parts]))[0]
    path = f"{OUT}/{c.g}/{k}{getattr(c, 'tag', '')}.glb"; write(path, prims, ['slim', 'athletic', 'broad', 'big', 'under'], dict(parts=sorted(by), covers=cov, **(dict(size={a: round(b, 4) if isinstance(b, float) else b for a, b in size.items()}) if size else {})))
    print(c.g, k + getattr(c, 'tag', ''), sum(len(p['v']) for p in prims), 'verts', os.path.getsize(path) // 1024, 'KB', round(time.time() - t), 's', flush=True)
# the same kind cut another way: base kind and what changes. The app picks one from the photo, see tailor() in src/twin/assets.ts
SHAPES = {'tee-long': ('tee', dict(sleeve=1.02, aease=.016)), 'tee-loose': ('tee', dict(ease=.044, aease=.034, sleeve=.44, hem=-.03)), 'shirt-short': ('shirt', dict(sleeve=.38, aease=.024, hem=-.005, tail=.03)), 'shirt-loose': ('shirt', dict(ease=.034, aease=.022, hem=-.03)),
          'jeans-straight': ('jeans', dict(leg=(.014, .026), taper=.045)), 'jeans-wide': ('jeans', dict(leg=(.018, .034), taper=.0, ease=.01)), 'chinos-straight': ('chinos', dict(leg=(.015, .028), taper=.045)), 'trousers-wide': ('trousers', dict(leg=(.021, .036), taper=.0))}
ALL = 'tee tank polo camp shirt knit turtleneck hoodie kurta blazer overshirt denimjacket bomber coat puffer gilet jeans chinos trousers cargos joggers shorts henley cardigan dhoti sneakers hightops loafers derbies boots sandals belt watch bracelet cap beanie bucket glasses necklace tie scarf backpack crossbody tote ring dress skirt'.split()
if __name__ == '__main__':
    c = Ctx(sys.argv[1]); import traceback
    for k in sys.argv[2:] or ALL + list(SHAPES):
        base, c.mod = SHAPES.get(k, (k, {})); c.tag = k[len(base):]
        try: bake(c, base)
        except Exception: print('FAIL', k); traceback.print_exc()
