"""Looks at a mesh without a browser: ray casts normals, position and triangle ids. Used to check anatomy and to line up skin photographs."""
import numpy as np, warp as wp
wp.config.quiet = True; wp.init()
@wp.kernel
def cast(m: wp.uint64, o: wp.array(dtype=wp.vec3), d: wp.array(dtype=wp.vec3), f: wp.array(dtype=int), b: wp.array(dtype=wp.vec2), t: wp.array(dtype=float)):
    i = wp.tid(); q = wp.mesh_query_ray(m, o[i], d[i], 10.0); f[i] = -1
    if q.result: f[i] = q.face; b[i] = wp.vec2(q.u, q.v); t[i] = q.t
def look(v, f, yaw, center, half, w, h):
    """Orthographic view from `yaw` degrees. Returns face ids, barycentrics, and the camera axes."""
    a = np.radians(yaw); fw = np.array([np.sin(a), 0, np.cos(a)]); rt = np.array([np.cos(a), 0, -np.sin(a)]); up = np.array([0, 1., 0])
    X, Y = np.meshgrid((np.arange(w) + .5) / w * 2 - 1, 1 - (np.arange(h) + .5) / h * 2); o = center + fw * 2 + X[..., None] * half * w / h * rt + Y[..., None] * half * up; o = o.reshape(-1, 3); d = np.broadcast_to(-fw, o.shape).copy()
    m = wp.Mesh(wp.array(v, dtype=wp.vec3), wp.array(f.flatten().astype(np.int32), dtype=wp.int32)); F = wp.zeros(len(o), dtype=int); B = wp.zeros(len(o), dtype=wp.vec2); T = wp.zeros(len(o), dtype=float)
    wp.launch(cast, len(o), [m.id, wp.array(o, dtype=wp.vec3), wp.array(d, dtype=wp.vec3), F, B, T]); F = F.numpy().reshape(h, w); b = B.numpy().reshape(h, w, 2); b = np.concatenate([b, 1 - b.sum(-1, keepdims=True)], -1); return F, b, (rt, up, fw)
def lerp(a, f, F, b): return (a[f[np.maximum(F, 0)]] * b[..., None]).sum(2) * (F >= 0)[..., None]
def clay(v, f, n, yaw, center, half, w, h):
    F, b, (rt, up, fw) = look(v, f, yaw, center, half, w, h); N = lerp(n, f, F, b); l = np.array([.45, .55, .7]); l /= np.linalg.norm(l); L = l[0] * rt + l[1] * up + l[2] * fw; s = .22 + .78 * np.clip(N @ L * .5 + .5, 0, 1) ** 2; return np.where(F >= 0, s * 235, 238).astype(np.uint8)
