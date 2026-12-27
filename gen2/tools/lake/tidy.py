# Takes the few stray puffs of cloud out of the sunset, between the peaks: the sky round each one flows in over it, with the thin cloud from higher up on top.
# python3 tools/lake/tidy.py app/pictures/lake-sunset.webp   (once)
import sys
import numpy as np
from PIL import Image

at = sys.argv[1]; pic = np.asarray(Image.open(at).convert('RGB')).astype(float)
PUFFS = [((640, 376, 708, 430), (84, -66)), ((730, 390, 784, 428), (88, -58)), ((684, 434, 736, 470), (112, -92)), ((768, 410, 866, 456), (56, -84)), ((828, 232, 866, 260), (60, 40))]  # where it is, and how far off the thin cloud is
def soft(a, r):
    k = np.exp(-(np.arange(-3 * r, 3 * r + 1) / r) ** 2 / 2); k /= k.sum()
    for ax in (0, 1): a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 3 * r, 'edge'), k, 'valid'), ax, a)
    return a
for (x0, y0, x1, y1), (dx, dy) in PUFFS:
    pad = 14; ys, xs = slice(y0 - pad, y1 + pad), slice(x0 - pad, x1 + pad); here = pic[ys, xs].copy(); sky = here[..., 2] > 110
    yy, xx = np.mgrid[y0 - pad:y1 + pad, x0 - pad:x1 + pad]; hole = (np.hypot((xx - (x0 + x1) / 2) / ((x1 - x0) / 2), (yy - (y0 + y1) / 2) / ((y1 - y0) / 2)) < 1.12) & sky; known = sky & ~hole
    # (first roughly, from far to near, then until it's settled; the ground's never drawn on)
    fill = np.where(known[..., None], here, 0); w = known.astype(float)
    for r in (3, 6, 12, 24):
        a, b = soft(fill * known[..., None], r), soft(known[..., None].astype(float), r); need = hole & (w == 0) & (b[..., 0] > .02); fill[need] = a[need] / b[need]; w[need] = 1
    for _ in range(1500):
        p = np.pad(fill, ((1, 1), (1, 1), (0, 0)), 'edge'); m = np.pad((known | hole).astype(float), 1)[..., None]; near = sum(p[a:a - 2 or None, b:b - 2 or None] * m[a:a - 2 or None, b:b - 2 or None] for a, b in ((0, 1), (2, 1), (1, 0), (1, 2))); n = sum(m[a:a - 2 or None, b:b - 2 or None] for a, b in ((0, 1), (2, 1), (1, 0), (1, 2))); fill[hole] = (near / np.maximum(n, 1))[hole]
    thin = pic[y0 - pad + dy:y1 + pad + dy, x0 - pad + dx:x1 + pad + dx]; thin = thin - soft(thin, 9); by = soft(hole[..., None].astype(float), 3) * hole[..., None]
    pic[ys, xs] = np.where(hole[..., None], fill + thin * by * .9, here)
Image.fromarray(np.clip(pic, 0, 255).astype('uint8')).save(at, quality=84, method=6)
