"""Turns the raw pictures of the Blender scripts into small files. python3 pack.py <work folder> <out folder> trees|lap|crowd ..."""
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
def birch(c, n=6):                                         # the white bark of the last kind shines through its leaves: grey-brown, darker towards the top
    h = c.shape[0] // n; r = c[-h:]; m = r.max(-1); t = np.clip((r[..., 2] / np.maximum(r[..., 1], 1e-4) - .45) / .25, 0, 1)[..., None]; y = np.linspace(0, 1, h)[:, None, None]; c[-h:] = r * (1 - t) + t * m[..., None] * np.array([1, .9, .76]) * (.16 + .26 * np.clip((y - .62) / .15, 0, 1))
def cards(name, gain, q=80, fix=None):                              # premultiplied linear pictures with alpha -> sRGB colour and alpha
    a = np.load(os.path.join(work, name + '.npy')); A = np.clip(a[..., 3], 0, 1); c = a[..., :3] / np.maximum(A, 1e-3)[..., None]
    if fix: fix(c)
    c = bleed(c, A); Image.fromarray(np.dstack([u8(srgb(c * gain)), u8(A)])).save(os.path.join(out, name + '.webp'), quality=q, method=6, alpha_quality=70); print(name, a.shape, os.path.getsize(os.path.join(out, name + '.webp')) // 1024, 'KB')
for w in sys.argv[3:]:
    if w == 'trees': cards('trees', 1.6, 78, birch); open(os.path.join(out, 'trees.json'), 'w').write(open(os.path.join(work, 'trees.json')).read())
    if w == 'crowd': cards('crowd', 1.0, 80)
    if w == 'lap':                                        # the light of the whole lap at half a metre, and the sharper sun of each stretch
        import glob
        L = np.load(os.path.join(work, 'lap.npz')); X0, Z0, X1, Z1 = L['rect']; sun, sky = L['sun'].astype(np.float32), L['sky'].astype(np.float32); info = dict(rect=[int(v) for v in L['rect']], open=[.21435546875, .2490234375, .35986328125], stretches=[None] * 12)
        for f in sorted(glob.glob(os.path.join(work, 'ground-[0-9]*.npz'))):
            q = np.load(f); x0, z0, x1, z1 = (int(v) for v in q['rect']); a = q['sun'].astype(np.float32); u = q['sky'].astype(np.float32); w2, h2 = (x1 - x0) * 2, (z1 - z0) * 2; i, j = (x0 - X0) * 2, (z0 - Z0) * 2; small = lambda m: np.array(Image.fromarray(m).resize((w2, h2), Image.BOX))
            sun[j:j + h2, i:i + w2] = np.minimum(sun[j:j + h2, i:i + w2], small(a))
            for c in range(3): sky[j:j + h2, i:i + w2, c] = np.minimum(sky[j:j + h2, i:i + w2, c], small(u[..., c]))
            n = os.path.basename(f)[7:9]; Image.fromarray(u8(a)).save(os.path.join(out, 's%s.webp' % n), quality=80, method=6); info['stretches'][int(n)] = dict(rect=[x0, z0, x1, z1])
        Image.fromarray(u8(np.sqrt(sky / .6))).save(os.path.join(out, 'lap-sky.webp'), quality=80, method=6); Image.fromarray(u8(sun)).save(os.path.join(out, 'lap-sun.webp'), quality=80, method=6); json.dump(info, open(os.path.join(out, 'lap.json'), 'w')); print('lap', sun.shape, [os.path.getsize(os.path.join(out, 'lap-%s.webp' % k)) // 1024 for k in ('sky', 'sun')], 'KB')
    if w == 'car':                                        # four grey pictures under each other: normal x, y, z and shade. Grey keeps fine lines sharp
        a = np.load(os.path.join(work, 'car.npy')); os.makedirs(out, exist_ok=True); Image.fromarray(u8(np.concatenate([a[..., i] for i in range(4)], 0))).convert('RGB').save(os.path.join(out, 'car.webp'), quality=84, method=6); print('car', a.shape, os.path.getsize(os.path.join(out, 'car.webp')) // 1024, 'KB')
