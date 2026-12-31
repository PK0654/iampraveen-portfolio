"""Builds the DRIPFIT Twin bodies from the CC0 MakeHuman base mesh (shipped in the `anny` PyPI wheel).
Usage: from body import Body; b = Body('male', 'regular'); b.pose(1.0)"""
import gzip, itertools, json, os
import numpy as np

DATA = os.environ.get('MPFB2', 'an/anny/data/mpfb2')
BUILDS = {  # muscle, weight, proportions, height
    'slim': (.42, .28, .8, .52), 'athletic': (.82, .46, .95, .56), 'regular': (.58, .5, .8, .5), 'broad': (.9, .72, .85, .55), 'big': (.5, .93, .55, .5)}

def load_obj():
    v, vt, f, ft, grp, g = [], [], [], [], [], ''
    for l in open(f'{DATA}/3dobjs/base.obj'):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '): g = l.split()[1]
        elif l.startswith('f '):
            p = [x.split('/') for x in l.split()[1:]]
            f.append([int(x[0]) - 1 for x in p]); ft.append([int(x[1]) - 1 for x in p]); grp.append(g)
    return np.array(v), np.array(vt), f, ft, np.array(grp)

V0, VT, F, FT, GRP = load_obj()
_cache = {}
def target(path):
    if path not in _cache:
        d = np.zeros_like(V0); p = f'{DATA}/targets/{path}.target.gz'
        if not os.path.exists(p): _cache[path] = None
        else:
            for l in gzip.open(p, 'rt'):
                if l.strip() and l[0] != '#':
                    i, x, y, z = l.split(); d[int(i)] = float(x), float(y), float(z)
            _cache[path] = d
    return _cache[path]

def axis(x, lo, mid, hi):
    return {lo: 1 - 2 * x, mid: 2 * x} if x < .5 else {mid: 2 - 2 * x, hi: 2 * x - 1}

def shape(gender, build, extra=()):
    m, w, p, h = BUILDS[build]
    if gender == 'female': m, w = m * .8, w * .93
    M = axis(m, 'minmuscle', 'averagemuscle', 'maxmuscle'); W = axis(w, 'minweight', 'averageweight', 'maxweight'); v = V0.copy()
    race = {'caucasian': .42, 'african': .2, 'asian': .38}
    for r, k in race.items(): v += k * target(f'macrodetails/{r}-{gender}-young')
    for (mm, a), (ww, b) in itertools.product(M.items(), W.items()):
        for path, k in ((f'macrodetails/universal-{gender}-young-{mm}-{ww}', 1), (f'macrodetails/proportions/{gender}-young-{mm}-{ww}-idealproportions', max(0, p * 2 - 1)),
                        (f'macrodetails/height/{gender}-young-{mm}-{ww}-maxheight', max(0, h * 2 - 1))):
            t = target(path)
            if t is not None: v += a * b * k * t
    for path, k in extra: v += k * target(path)
    return v

RIG = json.load(open(f'{DATA}/rigs/standard/rig.game_engine.json')); RIG = RIG.get('bones', RIG)
WT = json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json')); WT = WT.get('weights', WT)

def euler(axis_, deg):
    a = np.asarray(axis_, float); a /= np.linalg.norm(a); t = np.radians(deg); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K

class Body:
    def __init__(s, gender='male', build='regular', extra=()):
        s.gender = gender
        s.v = shape(gender, build, extra); s.names = list(RIG)
        s.W = np.zeros((len(s.v), len(s.names)))
        for j, n in enumerate(s.names):
            for i, w in WT.get(n, []): s.W[int(i), j] = w
        t = s.W.sum(1, keepdims=True); s.W = np.divide(s.W, t, out=np.zeros_like(s.W), where=t > 0)
        s.head = {n: s._joint(RIG[n]['head']) for n in s.names}; s.tail = {n: s._joint(RIG[n]['tail']) for n in s.names}

    def _joint(s, j):
        k = j.get('strategy')
        if k == 'CUBE': 
            g = [i for i, x in enumerate(GRP) if x == j['cube_name']]; return s.v[sorted({q for i in g for q in F[i]})].mean(0)
        if k == 'MEAN': return s.v[j['vertex_indices']].mean(0)
        if k == 'VERTEX': return s.v[j['vertex_index']]
        return np.array([j['default_position'][0], j['default_position'][2], -j['default_position'][1]])

    def _mannequin(s, p):
        """Chest and groin are smoothed to a plain garment form, as on a shop mannequin: the Twin never shows anatomical detail."""
        from scipy.sparse import coo_matrix, diags
        if not hasattr(s, '_L'):
            e = np.concatenate([BODY_F[:, [0, 1]], BODY_F[:, [1, 2]], BODY_F[:, [2, 0]]]); n = 13380; A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1; s._L = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
            fv = s.v[BODY_F]; fn = np.cross(fv[:, 1] - fv[:, 0], fv[:, 2] - fv[:, 0]); vn = np.zeros((n, 3)); [np.add.at(vn, BODY_F[:, i], fn) for i in range(3)]; s.n0 = vn[:, 2] / (np.linalg.norm(vn, axis=1) + 1e-9)
            j = s.head; m = lambda k: np.array(j[k]); base = s.v[:n]; sh = m('upperarm_l'); pel = m('pelvis'); q = base; arm = s.W[:n][:, [i for i, k in enumerate(s.names) if k.split('_')[0] in ('upperarm', 'lowerarm', 'hand')]].sum(1)
            chest = m('spine_03'); tip = q[(np.abs(q[:, 0]) > .3) & (np.abs(q[:, 0]) < 1.4) & (arm < .3) & (q[:, 1] > m('spine_02')[1] + .4) & (q[:, 1] < sh[1] - .3)]; tip = tip[np.argmax(tip[:, 2])]
            s._tip = tip; s._front = (arm < .4) & (s.n0 > .1)
            cr = m('thigh_l')[1]; g2 = np.exp(-((q[:, 0] / .75) ** 2 + ((q[:, 1] - cr + .35) / .8) ** 2) ** 2) * (q[:, 2] > m('thigh_l')[2] - .2); s._soft = np.clip(g2 * 1.3, 0, 1)[:, None]
        q = p[:13380].copy(); vol = q.copy()
        for i in range(60): q += s._soft * .6 * (s._L @ q - q)
        # chest: refill each side with a thin-plate surface through the ring around it
        from scipy.interpolate import RBFInterpolator; r0 = .042 if s.gender == 'female' else .028
        for sd in (1, -1):
            c = np.flatnonzero(s._front & (s.v[:13380, 0] * sd > 0)); i = c[np.argmin(np.hypot(s.v[c, 0] - s._tip[0] * np.sign(s._tip[0]) * sd, s.v[c, 1] - s._tip[1]))]; ctr = q[i].copy()
            d = np.linalg.norm(q[c][:, :2] - ctr[:2], axis=1); inn = c[d < r0 * 1.25]; ring = c[(d >= r0) & (d < r0 * 2.1)]; f = RBFInterpolator(q[ring][:, :2], q[ring][:, 2], kernel='thin_plate_spline', smoothing=1e-5, neighbors=90); w = np.clip((r0 * 1.25 - np.linalg.norm(q[inn][:, :2] - ctr[:2], axis=1)) / (r0 * .25), 0, 1); q[inn, 2] = q[inn, 2] * (1 - w) + f(q[inn][:, :2]) * w
        p = p.copy(); p[:13380] = q; return p
    def pose(s, t=1.0):
        """t=0 rest A-pose, t=1 relaxed stand. Returns every vertex in metres, feet on the floor."""
        G = {}
        def rot(n):
            side = 1 if n.endswith('_l') else -1; b = n[:-2]
            d = s.tail[n] - s.head[n]; ax = lambda v: np.array(v, float)
            if b == 'upperarm': return euler(ax([0, 0, 1]), -side * (28 if s.gender == 'male' else 23) * t) @ euler(ax([1, 0, 0]), 5 * t)
            if b == 'lowerarm': return euler(ax([1, 0, 0]), 15 * t) @ euler(ax([0, 0, 1]), -side * 4 * t) @ euler(d, -side * 16 * t)
            if b == 'hand': return euler(d, -side * 6 * t)
            if b == 'clavicle': return euler(ax([0, 0, 1]), -side * 8 * t)
            if b in ('index_01', 'middle_01', 'ring_01', 'pinky_01', 'index_02', 'middle_02', 'ring_02', 'pinky_02', 'index_03', 'middle_03', 'ring_03', 'pinky_03'):
                across = s.head['index_01' + n[-2:]] - s.head['pinky_01' + n[-2:]]; k = {'index': .7, 'middle': .9, 'ring': 1.05, 'pinky': 1.15}[b[:-3]]
                return euler(across, -side * k * {'01': 13, '02': 22, '03': 14}[b[-2:]] * t)
            if b == 'thigh': return euler(ax([0, 0, 1]), -side * 3.4 * t)
            if b == 'foot': return euler(ax([0, 0, 1]), side * 3.4 * t)
            return np.eye(3)
        def world(n):
            if n in G: return G[n]
            R = rot(n); h = s.head[n]; L = np.eye(4); L[:3, :3] = R; L[:3, 3] = h - R @ h
            p = RIG[n].get('parent'); G[n] = (world(p) @ L) if p else L; return G[n]
        M = np.stack([world(n) for n in s.names]); h = np.c_[s.v, np.ones(len(s.v))]
        out = np.einsum('ij,jkl,il->ik', s.W, M, h)[:, :3]; none = s.W.sum(1) == 0; out[none] = s.v[none]
        out = out * .1; out[:, 1] -= out[:13380, 1].min(); return s._mannequin(out)

def tris(sel):
    f, ft = [], []
    for i in np.flatnonzero(sel):
        q, u = F[i], FT[i]
        for k in range(1, len(q) - 1): f.append([q[0], q[k], q[k + 1]]); ft.append([u[0], u[k], u[k + 1]])
    return np.array(f), np.array(ft)
BODY_F, BODY_FT = tris(GRP == 'body')
