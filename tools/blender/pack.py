"""Turns the raw pictures of the Blender scripts into small files. python3 pack.py <work folder> <out folder> trees|light|crowd ..."""
import sys, os, json
import numpy as np
from PIL import Image
work, out = sys.argv[1:3]
def srgb(a): a = np.clip(a, 0, 1); return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
def u8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
def bleed(c, a, n=24):                                    # carries colour into the empty parts, so that small copies of the picture get no dark rim
    c = c * (a[..., None] > .02); k = (a > .02).astype(np.float32)
    for _ in range(n):
        s = sum(np.roll(c, d, ax) for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1))); m = sum(np.roll(k, d, ax) for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1))); f = (k == 0) & (m > 0); c[f] = s[f] / m[f][:, None]; k[f] = 1
    return c
def cards(name, gain, q=80):                              # premultiplied linear pictures with alpha -> sRGB colour and alpha
    a = np.load(os.path.join(work, name + '.npy')); A = np.clip(a[..., 3], 0, 1); c = a[..., :3] / np.maximum(A, 1e-3)[..., None]; c = bleed(c, A); Image.fromarray(np.dstack([u8(srgb(c * gain)), u8(A)])).save(os.path.join(out, name + '.webp'), quality=q, method=6, alpha_quality=70); print(name, a.shape, os.path.getsize(os.path.join(out, name + '.webp')) // 1024, 'KB')
for w in sys.argv[3:]:
    if w == 'trees': cards('trees', 1.6, 78); open(os.path.join(out, 'trees.json'), 'w').write(open(os.path.join(work, 'trees.json')).read())
    if w == 'crowd': cards('crowd', 1.0, 80)
    if w == 'light':
        a = np.load(os.path.join(work, 'ground-sky.npy')); s = np.load(os.path.join(work, 'ground-sun.npy')); Image.fromarray(u8(np.sqrt(a[..., :3] / .6))).save(os.path.join(out, 'light-sky.webp'), quality=82, method=6); Image.fromarray(u8(s)).save(os.path.join(out, 'light-sun.webp'), quality=82, method=6); print('light', a.shape)
    if w == 'car':                                        # four grey pictures under each other: normal x, y, z and shade. Grey keeps fine lines sharp
        a = np.load(os.path.join(work, 'car.npy')); os.makedirs(out, exist_ok=True); Image.fromarray(u8(np.concatenate([a[..., i] for i in range(4)], 0))).convert('RGB').save(os.path.join(out, 'car.webp'), quality=84, method=6); print('car', a.shape, os.path.getsize(os.path.join(out, 'car.webp')) // 1024, 'KB')
