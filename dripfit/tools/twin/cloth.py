"""Garment shells and cloth simulation for the Twin. Shells are cut from an inflated body volume, then draped with XPBD on the posed body."""
import numpy as np, warp as wp, pymeshlab, trimesh
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from skimage import measure
from body import Body, BODY_F
wp.config.quiet = True; wp.init()
VOX = .007; LO = np.array([-.78, -.03, -.36]); N = np.array([224, 280, 108])
NB = 13380
REST = .5  # cloth is cut with the arms half lowered: wide enough to reach the armpit, close enough that sleeves hang without ballooning

def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)

class Volumes:
    """Signed distance fields of the A-posed body: whole trunk (made convex per slice, as cloth bridges hollows), each arm, each leg."""
    def __init__(s, B):
        s.B = B; s.v0 = B.pose(REST)[:NB]; J = B.pose(REST, True); fl = B.floor; s.v1 = B.pose(1)[:NB]
        g = np.stack(np.meshgrid(*[LO[i] + VOX * np.arange(N[i]) for i in range(3)], indexing='ij'), -1); s.g = g
        m = trimesh.Trimesh(s.v0, BODY_F, process=False)
        vox = s._fill(m); idx = [B.names.index(n) for n in B.names]; W = B.W[:NB]
        def w(*ns): return W[:, [B.names.index(n) for n in ns]].sum(1)
        hand = [n for n in B.names if n.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb', 'hand')]
        lab = np.argmax(np.stack([w(*[n for n in B.names if n in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r')]), w('upperarm_l', 'lowerarm_l', *[n for n in hand if n.endswith('_l')]), w('upperarm_r', 'lowerarm_r', *[n for n in hand if n.endswith('_r')]),
            w('thigh_l', 'calf_l', 'foot_l', 'ball_l'), w('thigh_r', 'calf_r', 'foot_r', 'ball_r'), w('neck_01', 'head')]), 0)
        s.lab = lab; pts = g[vox]; near = lab[cKDTree(s.v0).query(pts)[1]]
        def part(*ks): o = np.zeros(N, bool); o[tuple(np.argwhere(vox)[np.isin(near, ks)].T)] = True; return o
        s.trunk = part(0); s.arms = [part(1), part(2)]; s.legs = [part(3), part(4)]; s.neck = part(5); s.all = vox
        j = lambda n: J[n] - [0, fl, 0]
        s.j = {n: j(n) for n in B.names}; s.crotch = s._crotch(); s.waist = s.j['spine_02'][1] - .02
        s.neckc = s.j['neck_01']
    def _fill(s, m):
        import hashlib, os; k = f"vol-{hashlib.md5(m.vertices.tobytes() + N.tobytes()).hexdigest()[:10]}.npy"
        if os.path.exists(k): return np.load(k)
        r = s._fill0(m); np.save(k, r); return r
    def _fill0(s, m):
        mesh = wp.Mesh(wp.array(m.vertices, dtype=wp.vec3), wp.array(m.faces.flatten(), dtype=wp.int32), support_winding_number=True)
        out = wp.zeros(int(N.prod()), dtype=wp.int32); wp.launch(inside, int(N.prod()), [mesh.id, wp.array(s.g.reshape(-1, 3), dtype=wp.vec3), out]); return out.numpy().reshape(N).astype(bool)
    def _crotch(s):
        c = np.flatnonzero(s.trunk[N[0] // 2 - 2:N[0] // 2 + 2].any((0, 2)) | s.legs[0][N[0] // 2 - 1].any(1)); return LO[1] + VOX * c.min()
    def sdf(s, m): return (nd.distance_transform_edt(~m) - nd.distance_transform_edt(m)) * VOX
    def hull(s, m, hang=0., ymin=0., ymax=9., taper=0., lean=(0., 0.)):
        """Per-slice convex hull. hang=1: cloth falls from the widest point above, closing by `taper` m per m; `lean` is its sideways drift (splayed legs)."""
        import cv2; o = np.zeros_like(m); lev = None
        for y in range(N[1] - 1, -1, -1):
            yy = LO[1] + VOX * y
            if yy > ymax or yy < ymin: continue
            a = m[:, y].astype(np.uint8)
            if a.any(): h = cv2.convexHull(np.argwhere(a)[:, ::-1].astype(np.int32)); a = np.zeros_like(a); cv2.fillConvexPoly(a, h, 1)
            if hang > 0:
                f = nd.distance_transform_edt(a == 0) - nd.distance_transform_edt(a) if a.any() else np.full(a.shape, 99.)
                if lev is not None: lev = nd.shift(lev, lean, order=1, mode='nearest') if any(lean) else lev; f = np.minimum(f, lev + taper)
                lev = f; a = f < 0
            o[:, y] = a
        return o

@wp.kernel
def inside(m: wp.uint64, p: wp.array(dtype=wp.vec3), o: wp.array(dtype=wp.int32)):
    i = wp.tid(); q = wp.mesh_query_point_sign_winding_number(m, p[i], 3.0)
    if q.result and q.sign < 0.0: o[i] = 1

def surface(F):
    # the nudge keeps flat walls off the exact grid planes, where marching cubes leaves holes
    F = nd.gaussian_filter(F, 1.1) + 1.7e-4; v, f, _, _ = measure.marching_cubes(F, 0, spacing=(VOX,) * 3); v = v + LO
    m = trimesh.Trimesh(v, f[:, ::-1], process=True); c = m.split(only_watertight=False); m = max(c, key=lambda x: len(x.faces))
    if m.volume < 0: m.invert()
    return np.array(m.vertices), np.array(m.faces)

def clip(v, f, phi):
    """Keep phi<0, splitting triangles along phi=0 for clean hems."""
    keep = phi < 0; v = list(map(tuple, v)); cut = {}; out = []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cut: t = phi[a] / (phi[a] - phi[b]); t = min(max(t, .02), .98); cut[k] = len(v); v.append(tuple(np.array(v[a]) * (1 - t) + np.array(v[b]) * t))
        return cut[k]
    for t in f:
        n = keep[t].sum()
        if n == 3: out.append(tuple(t))
        elif n == 1:
            i = int(np.flatnonzero(keep[t])[0]); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; out.append((a, mid(a, b), mid(a, c)))
        elif n == 2:
            i = int(np.flatnonzero(~keep[t])[0]); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; p, q = mid(a, b), mid(a, c); out += [(p, b, c), (p, c, q)]
    m = trimesh.Trimesh(np.array(v), np.array(out), process=False); m.remove_unreferenced_vertices(); m.merge_vertices()
    c = m.split(only_watertight=False); m = max(c, key=lambda x: len(x.faces)) if len(c) else m
    return np.array(m.vertices), np.array(m.faces)

def remesh(v, f, edge):
    ms = pymeshlab.MeshSet(verbose=False); ms.add_mesh(pymeshlab.Mesh(v, f))
    ms.meshing_isotropic_explicit_remeshing(iterations=8, targetlen=pymeshlab.PureValue(edge), featuredeg=60, checksurfdist=False)
    m = ms.current_mesh(); return m.vertex_matrix(), m.face_matrix()

def edges(f):
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); return np.unique(e, axis=0, return_counts=True)
def loops(f):
    """Ordered boundary loops."""
    d = {}; h = set(map(tuple, np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])))
    for a, b in h:
        if (b, a) not in h: d[a] = b
    out = []
    while d:
        s = next(iter(d)); l = [s]; n = d.pop(s)
        while n != s and n in d: l.append(n); n = d.pop(n)
        out.append(np.array(l))
    return sorted(out, key=len, reverse=True)

# ---- XPBD ----
@wp.kernel
def predict(x: wp.array(dtype=wp.vec3), v: wp.array(dtype=wp.vec3), w: wp.array(dtype=float), p: wp.array(dtype=wp.vec3), dt: float, damp: float):
    i = wp.tid()
    if w[i] > 0.0: v[i] = (v[i] + wp.vec3(0.0, -7.0, 0.0) * dt) * damp; p[i] = x[i] + v[i] * dt
    else: p[i] = x[i]
@wp.kernel
def dist(p: wp.array(dtype=wp.vec3), w: wp.array(dtype=float), e: wp.array(dtype=wp.vec2i), L: wp.array(dtype=float), ks: float, kc: float, d: wp.array(dtype=wp.vec3), n: wp.array(dtype=float)):
    k = wp.tid(); a = e[k][0]; b = e[k][1]; g = p[a] - p[b]; l = wp.length(g); W = w[a] + w[b]
    if W == 0.0 or l < 1e-7: return
    c = l - L[k]; s = ks
    if c < 0.0: s = kc
    q = g / l * (c * s / W); wp.atomic_sub(d, a, q * w[a]); wp.atomic_add(d, b, q * w[b]); wp.atomic_add(n, a, 1.0); wp.atomic_add(n, b, 1.0)
@wp.kernel
def apply(p: wp.array(dtype=wp.vec3), d: wp.array(dtype=wp.vec3), n: wp.array(dtype=float), om: float):
    i = wp.tid()
    if n[i] > 0.0: p[i] = p[i] + d[i] * (om / n[i])
    d[i] = wp.vec3(0.0, 0.0, 0.0); n[i] = 0.0
@wp.kernel
def collide(m: wp.uint64, x: wp.array(dtype=wp.vec3), p: wp.array(dtype=wp.vec3), w: wp.array(dtype=float), th: wp.array(dtype=float), thv: wp.array(dtype=float), mv: wp.array(dtype=wp.vec3), mu: float):
    i = wp.tid()
    if w[i] == 0.0: return
    q = wp.mesh_query_point_sign_normal(m, p[i], 0.09, 1e-3)
    if q.result:
        c = wp.mesh_eval_position(m, q.face, q.u, q.v); r = p[i] - c; l = wp.length(r); nrm = wp.mesh_eval_face_normal(m, q.face)
        a = wp.mesh_get_index(m, q.face * 3); b = wp.mesh_get_index(m, q.face * 3 + 1); k = wp.mesh_get_index(m, q.face * 3 + 2)
        t = wp.max(th[i], q.u * thv[a] + q.v * thv[b] + (1.0 - q.u - q.v) * thv[k])
        s = l * q.sign
        if l > 1e-5: nrm = r / l * q.sign
        if s < t:
            y = c + nrm * t; bv = mv[a] * q.u + mv[b] * q.v + mv[k] * (1.0 - q.u - q.v)
            dx = y - x[i] - bv; dn = nrm * wp.dot(dx, nrm); tan = dx - dn; tl = wp.length(tan); f = wp.min(1.0, mu * (t - s) * 14.0 / wp.max(tl, 1e-6)); p[i] = y - tan * f
@wp.kernel
def finish(x: wp.array(dtype=wp.vec3), v: wp.array(dtype=wp.vec3), p: wp.array(dtype=wp.vec3), w: wp.array(dtype=float), dt: float, vm: float):
    i = wp.tid()
    if w[i] > 0.0:
        u = (p[i] - x[i]) / dt; l = wp.length(u)
        if l > vm: u = u * (vm / l)
        v[i] = u; x[i] = p[i]

def tethers(v, f):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import dijkstra
    e, _ = edges(f); L = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1); n = len(v); G = coo_matrix((np.r_[L, L], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); rng = np.random.default_rng(1); P, D = [], []
    src = rng.permutation(n)[:min(n, 1100)]; dm = dijkstra(G, indices=src, limit=.36)
    for r in (.05, .12, .3):
        for i, a in enumerate(src):
            c = np.flatnonzero(np.abs(dm[i] - r) < .012)
            if len(c): c = c[np.argsort(-np.abs(v[c, 1] - v[a, 1]))[:max(3, len(c) // 6)]]; c = rng.choice(c, min(4, len(c)), replace=False); P += [(a, j) for j in c]; D += list(dm[i][c] * .985)
    return np.array(P), np.array(D)

def drape(v, f, B, thick=.004, body_thick=None, pin=None, bend=.25, stretch=1., comp=.18, frames=40, settle=48, sub=8, iters=6, scale=1., mu=.35, ties=None):
    """Simulate from A-pose to the relaxed stand. body_thick: extra clearance per body vertex (room for trousers under a shirt)."""
    pos = [B.pose(t)[:NB] for t in np.linspace(REST, 1, 13)]
    def at(t): k = min(t * 12, 11.999); i = int(k); return pos[i] * (1 - (k - i)) + pos[i + 1] * (k - i)
    e, c = edges(f); L = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1) * scale
    opp = {}
    for t in f:
        for i in range(3): opp.setdefault((min(t[i], t[(i + 1) % 3]), max(t[i], t[(i + 1) % 3])), []).append(t[(i + 2) % 3])
    be = np.array([o for o in opp.values() if len(o) == 2]); bl = np.linalg.norm(v[be[:, 0]] - v[be[:, 1]], axis=1) * scale
    A = lambda a, t: wp.array(a, dtype=t); n = len(v); x = A(v, wp.vec3); vel = wp.zeros(n, dtype=wp.vec3); p = A(v, wp.vec3); w0 = np.ones(n); bind = None
    if pin is not None and pin.any():
        w0[pin] = 0; tr = cKDTree(pos[0]); dd, bi = tr.query(v[pin], k=6); bw = 1 / (dd + 1e-3); bw /= bw.sum(1, keepdims=True); bind = (bi, bw)
    w = A(w0, float); E = A(e, wp.vec2i); EL = A(L, float); BE = A(be, wp.vec2i); BL = A(bl, float); d = wp.zeros(n, dtype=wp.vec3); cn = wp.zeros(n, dtype=float)
    tp, tl = tethers(v, f); TP = A(tp, wp.vec2i); TL = A(tl * max(scale, 1), float)
    if ties is not None: TI = A(ties, wp.vec2i); T0 = wp.zeros(len(ties), dtype=float)
    th = A(np.broadcast_to(thick, n).copy(), float); tv = A(np.zeros(NB) if body_thick is None else body_thick, float)
    m = wp.Mesh(A(pos[0], wp.vec3), A(BODY_F.flatten(), wp.int32)); mv = wp.zeros(NB, dtype=wp.vec3); dt = 1 / 60 / sub; prev = pos[0]; H = frames + settle
    for s in range(H * sub):
        t = min(1, (s + 1) / (frames * sub)); t = t * t * (3 - 2 * t); cur = at(t); m.points.assign(cur); mv.assign(cur - prev)
        if s % sub == 0: m.refit()
        if bind: xn = x.numpy(); xn[pin] += ((cur - prev)[bind[0]] * bind[1][..., None]).sum(1); x.assign(xn)
        prev = cur; wp.launch(predict, n, [x, vel, w, p, dt, .992 if s < frames * sub else .975])
        for k in range(iters):
            wp.launch(dist, len(e), [p, w, E, EL, stretch, comp, d, cn]); wp.launch(apply, n, [p, d, cn, 1.5])
            if ties is not None: wp.launch(dist, len(ties), [p, w, TI, T0, min(1., s / (30 * sub)), 0., d, cn]); wp.launch(apply, n, [p, d, cn, 1.])
            wp.launch(dist, len(tp), [p, w, TP, TL, .8, 0., d, cn]); wp.launch(apply, n, [p, d, cn, 1.])
            wp.launch(dist, len(be), [p, w, BE, BL, bend, bend, d, cn]); wp.launch(apply, n, [p, d, cn, 1.])
            if k % 3 == 2 or k == iters - 1: wp.launch(collide, n, [m.id, x, p, w, th, tv, mv, mu])
        wp.launch(finish, n, [x, vel, p, w, dt, 2.])
    return x.numpy().astype(float)

def smooth(v, f, it=2, k=.4, fix=None):
    e, _ = edges(f); v = v.copy()
    for _ in range(it):
        s = np.zeros_like(v); c = np.zeros(len(v)); np.add.at(s, e[:, 0], v[e[:, 1]]); np.add.at(s, e[:, 1], v[e[:, 0]]); np.add.at(c, e.ravel(), 1); d = s / c[:, None] - v
        if fix is not None: d[fix] = 0
        v += k * d
    return v
