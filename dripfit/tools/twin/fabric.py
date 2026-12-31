"""Scanned cloth -> small tiling maps. R,G = surface normal, B = light and dark of the threads around a mean of one half. `python -I fabric.py <scans> <out>`"""
import sys, os, re, glob, cv2, numpy as np
PICK = dict(denim='Fabric003', cotton='Fabric060', twill='Fabric077', linen='Fabric036', wool='Fabric034', suiting='Fabric030', knit='Fabric019', cord='Fabric025', canvas='Fabric063', leather='Leather030', suede='Leather039')
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
for n, i in PICK.items():
    f = lambda k: min((q for q in glob.glob(f'{src}/{i}_*') if re.search(k + r'\.(jpg|png)$', q)), key=os.path.getsize)
    S = 512; crop = lambda a: cv2.resize(a, (S, S), interpolation=cv2.INTER_AREA)
    c = crop(cv2.imread(f('Color')).astype(np.float32)).mean(2); nm = crop(cv2.imread(f('NormalGL')).astype(np.float32))
    p = np.tile(c, (3, 3)); low = cv2.GaussianBlur(p, (0, 0), 40)[S:2 * S, S:2 * S]; d = c / (low + 1e-3); d = 1 + (d - 1) * min(1, .16 / (d.std() + 1e-6)) if d.std() > .16 else d
    b = np.clip(d * .5, 0, 1) * 255; im = np.stack([b, nm[..., 1], nm[..., 2]], -1); cv2.imwrite(f'{out}/{n}.webp', im.clip(0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86]); print(n, os.path.getsize(f'{out}/{n}.webp') // 1024, 'KB', d.std().round(3))
