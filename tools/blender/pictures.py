"""Photographs for the ground and the sky, made small enough for the web. Plain Python with numpy and Pillow.
python3 pictures.py <folder with the downloads, see README.md> <out folder>
sky.webp      upper half of the panorama, turned so that its sun stands where the game's sun stands, colour c stored as sqrt(c / (c + 1))
*-c.webp      colour, *-h.webp height (grey). fine.js makes the normals from the height."""
import sys, os, json
import numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
SUN_AZ, SUN_EL = 205, 44                                  # degrees, as in js/circuit.js
E_SUN = 4.1                                               # strength of the sun in js/fine.js
info = {}

def rgbe(path):                                           # Radiance .hdr with run-length coded rows
    b = open(path, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); q = b[i:j].split(); h, w = int(q[1]), int(q[3]); p = j + 1
    a = np.zeros((h, 4, w), np.uint8)
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0
            while x < w:
                n = b[p]; p += 1
                if n > 128: a[y, c, x:x + n - 128] = b[p]; p += 1; x += n - 128
                else: a[y, c, x:x + n] = np.frombuffer(b, np.uint8, n, p); p += n; x += n
    a = a.transpose(0, 2, 1).astype(np.float32)
    return a[..., :3] * np.exp2(a[..., 3:] - 136)

def grey(im): return im @ np.array([.2126, .7152, .0722], np.float32)
def lin(a): return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def srgb(a): a = np.clip(a, 0, 1); return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
def load(p, n): return np.asarray(Image.open(os.path.join(src, p)).convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255
def save(a, name, q): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(out, name), quality=q, method=6)
def blur(a, s):                                           # wraps around, so tiles stay seamless
    f = np.fft.fft2(a, axes=(0, 1)); y = np.fft.fftfreq(a.shape[0])[:, None]; x = np.fft.fftfreq(a.shape[1])[None]; g = np.exp(-2 * (np.pi * s) ** 2 * (x * x + y * y)); return np.fft.ifft2(f * (g if a.ndim == 2 else g[..., None]), axes=(0, 1)).real.astype(np.float32)

# ---------- sky ----------
H = rgbe(os.path.join(src, 'sky/sky.hdr')); h, w, _ = H.shape
L = grey(H); y, x = np.unravel_index(np.argmax(L), L.shape); el0 = 90 - (y + .5) / h * 180
up = H[:h // 2].copy(); el = (np.pi / 2 - (np.arange(h // 2) + .5) / h * np.pi)
# irradiance of the sky without the sun itself: the sun's light comes from the game's lamp
yy, xx = np.mgrid[0:h // 2, 0:w]; d = np.hypot((yy - y), (xx - x) * np.cos(el)[:, None]); ring = (d > 60) & (d < 75); cap = np.percentile(grey(up[ring]), 90) * 1.6; up *= np.minimum(1, cap / np.maximum(grey(up), 1e-6))[..., None]
E = (up * (np.sin(el) * np.cos(el))[:, None, None]).sum((0, 1)) * (np.pi / h) * (2 * np.pi / w)
k = E_SUN * np.sin(np.radians(SUN_EL)) / 3.6 / grey(E)     # clear day: the sky gives about a quarter to a third of what the sun gives on flat ground
up *= k
# u of the game's sun: u = atan2(x, -z) / 2pi, so azimuth / 360 (clockwise from north, as x is east and z south)
up = np.roll(up, int(round(SUN_AZ / 360 * w)) - x, axis=1)
low = up[-1:].repeat(16, 0); img = np.concatenate([up, low])       # a little below the horizon
save(np.sqrt(img / (img + 1)), 'sky.webp', 88)
info['sky'] = dict(size=[w, img.shape[0]], sunElevationInPhoto=float(el0), irradiance=[float(v) for v in E * k], horizon=[float(v) for v in up[-40:-4].mean((0, 1))], zenith=[float(v) for v in up[:200].mean((0, 1))])

# ---------- ground ----------
N = 1024
def height(p, soft=40):                                   # height without its slow waves, 0.5 = middle
    a = grey(load(p, N)); a = a - blur(a, soft); s = np.percentile(np.abs(a), 99.5); return .5 + .5 * a / s
def flat(c, soft):                                        # takes out light and dark areas that would show the tile
    m = blur(c, soft); return c * (c.mean((0, 1)) / np.maximum(m, 1e-3))
a = lin(load('asphalt_track/Diffuse.jpg', N)); g = flat(a, 60); g = grey(g); save(srgb(g / g.mean() * .22), 'asphalt-c.webp', 82); save(height('asphalt_track/Displacement.jpg'), 'asphalt-h.webp', 80)
m = grey(lin(load('asphalt_04/Diffuse.jpg', N))); m = m / blur(m, 200); save((.5 + (blur(m, 1.2) - m.mean()) * 1.1)[::2, ::2], 'wear-c.webp', 82)
c = lin(load('acg_Grass004/Grass004_2K-JPG_Color.jpg', N)); c = flat(c, 50); info['grass'] = [float(v) for v in c.mean((0, 1))]; save(srgb(c), 'grass-c.webp', 80); save(height('acg_Grass004/Grass004_2K-JPG_Displacement.jpg'), 'grass-h.webp', 74)
c = lin(load('gravel_floor/Diffuse.jpg', N)); c = flat(c, 60); info['gravel'] = [float(v) for v in c.mean((0, 1))]; save(srgb(c), 'gravel-c.webp', 78); save(height('gravel_floor/Displacement.jpg'), 'gravel-h.webp', 74)
c = lin(load('concrete_wall_008/Diffuse.jpg', N)); info['concrete'] = [float(v) for v in c.mean((0, 1))]; c = c * .45 + grey(c)[..., None] * .55; save(srgb(c)[::2, ::2], 'concrete-c.webp', 80)
json.dump(info, open(os.path.join(out, 'pictures.json'), 'w'), indent=1); print(json.dumps(info))
