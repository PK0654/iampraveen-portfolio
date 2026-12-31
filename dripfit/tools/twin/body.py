"""Builds the DRIPFIT Twin bodies from the CC0 MakeHuman base mesh (shipped in the `anny` PyPI wheel).
Usage: from body import Body; b = Body('male', 'regular'); b.pose(1.0)"""
import gzip, itertools, json, os
import numpy as np

DATA = os.environ.get('MPFB2', 'an/anny/data/mpfb2')
BUILDS = {  # muscle, weight, proportions, height
    'slim': (.42, .3, 1., .6), 'athletic': (.8, .45, 1., .62), 'regular': (.56, .47, 1., .6), 'broad': (.86, .68, .95, .62), 'big': (.5, .95, .6, .58)}
# The weight axis alone moves the surface about 25 mm, so fuller and leaner builds also use the local controls.
def soft(k, belly, hip, leg): return [('torso/measure-waist-circ-incr', k * .9), ('torso/measure-hips-circ-incr', k * hip), ('torso/measure-bust-circ-incr', k * .55), ('torso/measure-underbust-circ-incr', k * .7), ('torso/torso-scale-depth-incr', k * .45), ('stomach/stomach-pregnant-incr', belly), ('arms/*-upperarm-fat-incr', k * .9), ('arms/*-lowerarm-fat-incr', k * .6),
    ('legs/*-upperleg-fat-incr', k * leg), ('legs/*-lowerleg-fat-incr', k * leg * .6), ('neck/measure-neck-circ-incr', k * .5)]
EXTRA = {'big': soft(1.05, .3, .25, .5), 'big-f': soft(.95, .16, .65, .45), 'broad': [('torso/measure-shoulder-dist-incr', .45), ('torso/torso-scale-depth-incr', .25), ('torso/measure-waist-circ-incr', .25), ('arms/*-upperarm-muscle-incr', .3), ('neck/measure-neck-circ-incr', .3)],
         'slim': [('torso/measure-shoulder-dist-decr', .3), ('torso/torso-scale-horiz-decr', .25), ('arms/*-upperarm-fat-decr', .4), ('legs/*-upperleg-fat-decr', .4)], 'athletic': [('torso/torso-vshape-incr', .25), ('arms/*-upperarm-shoulder-muscle-incr', .3)]}
BASE = {'male': [('torso/measure-shoulder-dist-decr', .45), ('arms/*-upperarm-shoulder-muscle-decr', .25), ('neck/neck-scale-horiz-decr', .15)], 'female': [('hip/hip-scale-horiz-decr', .15)]}
# Face structures. India has no single face: these span narrow to broad, high to soft bridges, deep-set to open eyes. "*" means both sides.
RACE = {'caucasian': .62, 'african': .2, 'asian': .18}
FACES = {
    'a': [('head/head-oval', .5), ('nose/nose-hump-incr', .25), ('nose/nose-width3-decr', .2), ('mouth/mouth-lowerlip-volume-incr', .25), ('chin/chin-prominent-incr', .25), ('eyes/*-eye-scale-incr', .25)],
    'b': [('head/head-square', .55), ('chin/chin-width-incr', .45), ('chin/chin-bones-incr', .5), ('nose/nose-width2-incr', .4), ('nose/nose-point-width-incr', .35), ('mouth/mouth-scale-horiz-incr', .35), ('eyes/*-eye-height2-decr', .55), ('head/head-scale-horiz-incr', .2), ('forehead/forehead-nubian-incr', .2)],
    'c': [('head/head-rectangular', .6), ('head/head-scale-vert-incr', .3), ('nose/nose-hump-incr', .6), ('nose/nose-scale-vert-incr', .3), ('nose/nose-scale-depth-incr', .3), ('cheek/*-cheek-bones-incr', .5), ('cheek/*-cheek-volume-decr', .5), ('chin/chin-width-decr', .3), ('eyes/*-eye-trans-in', .12)],
    'd': [('head/head-round', .6), ('cheek/*-cheek-volume-incr', .45), ('nose/nose-scale-horiz-incr', .45), ('nose/nose-curve-concave', .35), ('nose/nose-flaring-incr', .35), ('mouth/mouth-upperlip-volume-incr', .5), ('mouth/mouth-lowerlip-volume-incr', .5), ('eyes/*-eye-scale-incr', .35), ('chin/chin-height-decr', .3)],
    'e': [('head/head-diamond', .55), ('cheek/*-cheek-bones-incr', .7), ('eyes/*-eye-corner2-up', .45), ('eyes/*-eye-epicanthus-in', .45), ('nose/nose-curve-concave', .3), ('nose/nose-scale-depth-decr', .3), ('mouth/mouth-scale-horiz-decr', .15), ('chin/chin-triangle', .3)]}
FACE_SLIDERS = {
    'nose': [('nose/nose-scale-horiz-incr', .7), ('nose/nose-flaring-incr', .4), ('nose/nose-width2-incr', .35)],
    'lips': [('mouth/mouth-upperlip-volume-incr', .8), ('mouth/mouth-lowerlip-volume-incr', .8), ('mouth/mouth-upperlip-height-incr', .3), ('mouth/mouth-lowerlip-height-incr', .3)],
    'jaw': [('chin/chin-width-incr', .7), ('chin/chin-bones-incr', .8), ('head/head-square', .25)],
    'eyesize': [('eyes/*-eye-scale-incr', .7), ('eyes/*-eye-height2-incr', .35)]}
def both(l): return [(p.replace('*', q), k) for p, k in l for q in (('l', 'r') if '*' in p else ('',))]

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
    for r, k in RACE.items(): v += k * target(f'macrodetails/{r}-{gender}-young')
    for (mm, a), (ww, b) in itertools.product(M.items(), W.items()):
        for path, k in ((f'macrodetails/universal-{gender}-young-{mm}-{ww}', 1), (f'macrodetails/proportions/{gender}-young-{mm}-{ww}-idealproportions', max(0, p * 2 - 1)),
                        (f'macrodetails/height/{gender}-young-{mm}-{ww}-maxheight', max(0, h * 2 - 1))):
            t = target(path)
            if t is not None: v += a * b * k * t
    for path, k in both(BASE[gender] + list(EXTRA.get(build + '-f' if gender == 'female' and build + '-f' in EXTRA else build, [])) + list(extra)):
        t = target(path)
        if t is None: raise KeyError(path)
        v += k * t
    return v

RIG = json.load(open(f'{DATA}/rigs/standard/rig.game_engine.json')); RIG = RIG.get('bones', RIG)
WT = json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json')); WT = WT.get('weights', WT)

def euler(axis_, deg):
    a = np.asarray(axis_, float); a /= np.linalg.norm(a); t = np.radians(deg); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K

_patch = {}
def chest_patch(gender):
    if gender not in _patch:
        b = Body(gender, 'regular'); n = 13380; q = b.v[:n] * .1; fv = q[BODY_F]; fn = np.cross(fv[:, 1] - fv[:, 0], fv[:, 2] - fv[:, 0]); vn = np.zeros((n, 3)); [np.add.at(vn, BODY_F[:, i], fn) for i in range(3)]; nz = vn[:, 2] / (np.linalg.norm(vn, axis=1) + 1e-9)
        arm = b.W[:n][:, [i for i, k in enumerate(b.names) if k.split('_')[0] in ('upperarm', 'lowerarm', 'hand')]].sum(1); lo, hi = b.head['spine_02'][1] * .1 + .04, b.head['upperarm_l'][1] * .1 - .03; front = (arm < .4) & (nz > .1); out = []
        import cv2; m = cv2.imread(f'{DATA}/textures/mpfb_aureolae.jpg', 0); T = VT[BODY_FT.ravel()]; hit = np.zeros(n); np.maximum.at(hit, BODY_F.ravel(), m[np.clip(((1 - T[:, 1]) * m.shape[0]).astype(int), 0, m.shape[0] - 1), np.clip((T[:, 0] * m.shape[1]).astype(int), 0, m.shape[1] - 1)])
        for sd in (1, -1):
            t = (hit > 100) & (q[:, 0] * sd > 0); assert 5 < t.sum() < 400, t.sum(); c = q[t].mean(0); d = np.where(front, np.linalg.norm(q - c, axis=1), 9); r0 = .04 if gender == 'female' else .034
            inn = np.flatnonzero(d < r0 * 1.25); out.append((inn, np.flatnonzero((d >= r0) & (d < r0 * 2.1)), np.clip((r0 * 1.25 - d[inn]) / (r0 * .25), 0, 1)))
        _patch[gender] = out
    return _patch[gender]

class Body:
    def __init__(s, gender='male', build='regular', extra=None):
        extra = FACES['a'] if extra is None else extra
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
            s._chest = chest_patch(s.gender)
            cr = m('thigh_l')[1]; g2 = np.exp(-((q[:, 0] / .75) ** 2 + ((q[:, 1] - cr + .35) / .8) ** 2) ** 2) * (q[:, 2] > m('thigh_l')[2] - .2); s._soft = np.clip(g2 * 1.3, 0, 1)[:, None]
        q = p[:13380].copy(); vol = q.copy()
        for i in range(60): q += s._soft * .6 * (s._L @ q - q)
        # chest: the same vertices on every build and size, replaced by a smooth dome fitted to the ring around them
        for inn, ring, w in s._chest:
            c = q[ring][:, :2].mean(0); P = lambda v: np.c_[np.ones(len(v)), v - c, (v - c) ** 2, np.prod(v - c, 1)]; k = np.linalg.lstsq(P(q[ring][:, :2]), q[ring][:, 2], rcond=None)[0]; q[inn, 2] = q[inn, 2] * (1 - w) + (P(q[inn][:, :2]) @ k) * w
        p = p.copy(); p[:13380] = q; return p
    def _arm(s, side, b, t):
        """Arms hang the way they do at rest: upper arm just off the ribs, a slight bend, palm to the thigh, thumb forward."""
        k = (side, t)
        if not hasattr(s, '_arms'): s._arms = {}
        if k not in s._arms:
            q = '_l' if side > 0 else '_r'; h = s.head; un = lambda v: v / np.linalg.norm(v)
            def to(a, b_, f):
                a, b_ = un(a), un(b_); ax = np.cross(a, b_); g = np.linalg.norm(ax); return np.eye(3) if g < 1e-6 else euler(ax, np.degrees(np.arctan2(g, a @ b_)) * f)
            C = euler([0, 0, 1], -side * 4 * t); f = s.gender == 'female'; out = {}
            d1 = C @ (h['lowerarm' + q] - h['upperarm' + q]); R1 = to(d1, np.array([side * (.13 if f else .15), -1, -.03]), t); W1 = R1 @ C
            d2 = W1 @ (h['hand' + q] - h['lowerarm' + q]); R2 = to(d2, np.array([side * (.10 if f else .06), -1, .2]), t); W2 = R2 @ W1
            fing = h['middle_01' + q] - h['hand' + q]; d3 = W2 @ fing; R3 = to(d3, np.array([side * .01, -1, .13]), t); W3 = R3 @ W2
            ax = un(W3 @ fing); th = W3 @ (h['index_01' + q] - h['pinky_01' + q]); th = un(th - ax * (th @ ax)); want = np.array([-side * .28, 0, 1.]); want = un(want - ax * (want @ ax)); tw = np.degrees(np.arctan2(np.cross(th, want) @ ax, th @ want)) * t
            a2 = un(R2 @ d2); T1 = euler(un(R1 @ d1), tw * .2); T2 = euler(a2, tw * .45); L2 = T2 @ R2
            # local rotations: each undoes what its parent already did
            W1f = T1 @ W1; W2f = T2 @ W2; W3f = euler(ax, tw) @ W3
            out['upperarm'] = np.linalg.inv(C) @ W1f; out['lowerarm'] = np.linalg.inv(W1f) @ W2f; out['hand'] = np.linalg.inv(W2f) @ W3f; s._arms[k] = out
        return s._arms[k][b]
    legs = 5.4  # degrees each leg swings in from the wide A-pose
    def pose(s, t=1.0, joints=False):
        """t=0 rest A-pose, t=1 relaxed stand. Returns every vertex in metres, feet on the floor."""
        G = {}
        def rot(n):
            side = 1 if n.endswith('_l') else -1; b = n[:-2]
            d = s.tail[n] - s.head[n]; ax = lambda v: np.array(v, float)
            if b in ('upperarm', 'lowerarm', 'hand'): return s._arm(side, b, t)
            if b == 'clavicle': return euler(ax([0, 0, 1]), -side * 4 * t)
            if b in ('index_01', 'middle_01', 'ring_01', 'pinky_01', 'index_02', 'middle_02', 'ring_02', 'pinky_02', 'index_03', 'middle_03', 'ring_03', 'pinky_03'):
                across = s.head['index_01' + n[-2:]] - s.head['pinky_01' + n[-2:]]; k = {'index': .7, 'middle': .9, 'ring': 1.05, 'pinky': 1.15}[b[:-3]]
                return euler(across, -side * k * {'01': 13, '02': 22, '03': 14}[b[-2:]] * t)
            if b == 'thigh': return euler(ax([0, 0, 1]), -side * s.legs * t)
            if b == 'foot': return euler(ax([0, 0, 1]), side * s.legs * t)
            return np.eye(3)
        def world(n):
            if n in G: return G[n]
            R = rot(n); h = s.head[n]; L = np.eye(4); L[:3, :3] = R; L[:3, 3] = h - R @ h
            p = RIG[n].get('parent'); G[n] = (world(p) @ L) if p else L; return G[n]
        if joints: return {n: (world(n) @ np.r_[s.head[n], 1])[:3] * .1 for n in s.names}
        M = np.stack([world(n) for n in s.names]); h = np.c_[s.v, np.ones(len(s.v))]
        out = np.einsum('ij,jkl,il->ik', s.W, M, h)[:, :3]; none = s.W.sum(1) == 0; out[none] = s.v[none]
        out = out * .1; s.floor = out[:13380, 1].min(); out[:, 1] -= s.floor; return s._mannequin(out)

def tris(sel):
    f, ft = [], []
    for i in np.flatnonzero(sel):
        q, u = F[i], FT[i]
        for k in range(1, len(q) - 1): f.append([q[0], q[k], q[k + 1]]); ft.append([u[0], u[k], u[k + 1]])
    return np.array(f), np.array(ft)
BODY_F, BODY_FT = tris(GRP == 'body')

def person(gender, build='regular', face='a', more=()):
    """A finished person: the build changes everything below the jaw, the face stays exactly the same."""
    base = Body(gender).pose(1); b = Body(gender); hw = b.W[:, b.names.index('head')]; hw = np.where(b.W.sum(1) > 0, hw, (base[:, 1] > base[:13380][hw[:13380] > .9][:, 1].min()) * 1.)
    if build != 'regular': p = Body(gender, build).pose(1); up = hw > .98; base = p * (1 - hw[:, None]) + (base + (p[up] - base[up]).mean(0)) * hw[:, None]
    if face != 'a' or more: q = Body(gender, 'regular', list(FACES[face]) + list(more)).pose(1); nw = np.clip(b.W[:, [b.names.index('head'), b.names.index('neck_01')]].sum(1) + hw, 0, 1); base = base + (q - Body(gender).pose(1)) * nw[:, None]
    return base
SMILE = [('mouth/mouth-angles-up', .9), ('mouth/mouth-lowerlip-ext-up', .25), ('eyes/*-eye-height2-decr', .3), ('eyebrows/eyebrows-trans-up', .8), ('eyebrows/eyebrows-angle-up', .5)]  # at rest, but not stern. Added after the portraits are unwrapped, which use a neutral mouth
SOFT = [('chin/chin-width-decr', .75), ('chin/chin-bones-decr', .9), ('chin/chin-height-decr', .2), ('nose/nose-scale-horiz-decr', .45), ('nose/nose-point-width-decr', .3), ('nose/nose-hump-decr', .45), ('nose/nose-scale-depth-decr', .25), ('nose/nose-scale-vert-decr', .25), ('eyes/*-eye-scale-incr', .4), ('mouth/mouth-upperlip-volume-incr', .3), ('forehead/forehead-nubian-decr', .3), ('neck/neck-scale-horiz-decr', .3)]
REST_FACE = {'male': SMILE, 'female': SMILE + SOFT}
