"""Builds what stands beside one stretch of the lap and bakes its light. Reads work/scene.json (export.cjs) and work/trees.blend (trees.py).
Blender --background --python stretch.py -- <work folder>      parts of the job: STEP=set,ground (both by default)
Writes data/circuit/fine/sNN.bin.gz: solid (steel, walls, stands ...), print (boards), net (fences), tyres and seats (one point each); and work/ground-NN.npz, the light on the ground."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
S = json.load(open(os.path.join(WORK, 'scene.json'))); G = S['grid']; HG = np.array(G['h']).reshape(G['nz'], G['nx']); KG = np.array(G['kind']).reshape(G['nz'], G['nx']); A0, A1 = S['range']; F0 = S['first']; K = S['k']; PIT = S['PIT']; R = np.random.default_rng(5 + K); STEP = os.environ.get('STEP', 'set,ground').split(',')
ROW = np.array(S['rows']); hyp = math.hypot

def ground(x, z):
    u = (x - G['x0']) / G['step']; v = (z - G['z0']) / G['step']; i = min(max(int(u), 0), G['nx'] - 2); j = min(max(int(v), 0), G['nz'] - 2); f = u - i; g = v - j; return (HG[j, i] * (1 - f) + HG[j, i + 1] * f) * (1 - g) + (HG[j + 1, i] * (1 - f) + HG[j + 1, i + 1] * f) * g
def at(s, k): q = min(max(s - F0, 0), len(ROW) - 1.001); i = int(q); return ROW[i, k] * (1 - q + i) + ROW[i + 1, k] * (q - i)
def place(s, d): tx, tz = at(s, 3), at(s, 4); l = hyp(tx, tz); tx /= l; tz /= l; return at(s, 1) - tz * d, at(s, 2) + tx * d, tx, tz
def edge(s, q): return at(s, 5) + at(s, 6 + 5 * q)

# ---------- a bag of quads ----------
KEYS = ['ad%d' % i for i in range(8)] + ['b150', 'b100', 'b50', 'chevR', 'chevL', 'white'] + ['n%d' % i for i in range(15)] + ['back', 'name', 'tv'] + ['g%d' % i for i in range(12)]
hexc = lambda v: tuple((lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)((v >> s & 255) / 255) for s in (16, 8, 0))
class Bag:
    def __init__(b): b.p = []; b.n = []; b.c = []; b.m = []; b.u = []; b.k = []; b.f = []
    def quad(b, a, q, r, s, col, rm=(.6, 0), nor=None, uv=None, key=0):      # corners counter-clockwise from outside
        P = np.array([a, q, r, s], float); n = np.cross(P[2] - P[0], P[3] - P[1]); n = n / (np.linalg.norm(n) or 1); i = len(b.p); b.p += list(P); b.n += list(nor) if nor is not None else [n] * 4; b.c += [col] * 4 if not isinstance(col, list) else col; b.m += [rm] * 4; b.u += uv or [(0, 0)] * 4; b.k += [key] * 4; b.f.append((i, i + 1, i + 2, i + 3))
    def box(b, c, ax, ay, az, hx, h, hz, col, rm=(.6, 0), skip='', seg=1):    # c: middle of the bottom; ax, ay, az unit vectors; half length, height, half depth
        c, ax, ay, az = (np.asarray(v, float) for v in (c, ax, ay, az))
        if np.dot(np.cross(ax, ay), az) < 0: az = -az; skip = skip.translate(str.maketrans('ns', 'sn'))      # keep the outside outside
        f = lambda i, j, k: c + ax * hx * i + ay * h * j + az * hz * k
        for t in range(seg):
            l, r = -1 + 2 * t / seg, -1 + 2 * (t + 1) / seg
            if 'n' not in skip: b.quad(f(l, 0, 1), f(r, 0, 1), f(r, 1, 1), f(l, 1, 1), col, rm)
            if 's' not in skip: b.quad(f(r, 0, -1), f(l, 0, -1), f(l, 1, -1), f(r, 1, -1), col, rm)
            if 't' not in skip: b.quad(f(l, 1, 1), f(r, 1, 1), f(r, 1, -1), f(l, 1, -1), col, rm)
            if 'u' not in skip: b.quad(f(l, 0, -1), f(r, 0, -1), f(r, 0, 1), f(l, 0, 1), col, rm)
        if 'e' not in skip: b.quad(f(1, 0, 1), f(1, 0, -1), f(1, 1, -1), f(1, 1, 1), col, rm)
        if 'w' not in skip: b.quad(f(-1, 0, -1), f(-1, 0, 1), f(-1, 1, 1), f(-1, 1, -1), col, rm)
    def rod(b, a, q, r, col, rm=(.4, .8), seg=6):
        a, q = np.asarray(a, float), np.asarray(q, float); t = q - a; l = np.linalg.norm(t)
        if l < 1e-4: return
        t /= l; x = np.cross(t, (.31, .9, .2)); x /= np.linalg.norm(x); y = np.cross(t, x)
        for i in range(seg):
            m, o = i / seg * 2 * math.pi, (i + 1) / seg * 2 * math.pi; u, v = x * math.cos(m) + y * math.sin(m), x * math.cos(o) + y * math.sin(o); b.quad(a + u * r, a + v * r, q + v * r, q + u * r, col, rm, [u, v, v, u])
BAGS = {}
def bag(kind, s): return BAGS.setdefault((kind, int(max(0, s - A0) // 110)), Bag())
UP = np.array([0, 1, 0.]); ZINC = (.33, .35, .36); ZRM = (.42, .85); POST = (.24, .255, .265); WHITE = (.62, .62, .60); BLACK = (.02, .02, .022); RED = (.46, .022, .016); CONC = (.42, .40, .36)

# ---------- barriers ----------
WP = [(0, -.155), (.012, -.15), (.028, -.125), (.078, -.095), (.084, -.075), (.078, -.055), (.024, -.022), (.018, 0), (.024, .022), (.078, .055), (.084, .075), (.078, .095), (.028, .125), (.012, .15), (0, .155)]        # the two-wave steel rail: out from the wall, up
WN = []
for i in range(len(WP)): a, b = WP[max(i - 1, 0)], WP[min(i + 1, len(WP) - 1)]; t = (b[0] - a[0], b[1] - a[1]); l = hyp(*t); WN.append((t[1] / l, -t[0] / l))
def wall(w): return tuple(dict(x=v[0], y=v[1], z=v[2], s=w['s']) for v in (w['a'], w['b']))
def rail(p, q, side, hs=(.33, .72), back=0):
    a, b = np.array([p['x'], p['y'], p['z']]), np.array([q['x'], q['y'], q['z']]); t = b - a; L = np.linalg.norm(t); t /= L; f = np.cross(t, UP) * (1 if side == 0 else -1); f = np.array([f[0], 0, f[2]]); f /= np.linalg.norm(f); B = bag('solid', p['s']); a = a - f * back; b = b - f * back; wob = lambda x: .006 * math.sin(x * .9) + .004 * math.sin(x * 2.3)
    tone = .9 + .2 * R.random(); col = tuple(c * tone for c in ZINC)
    for h in hs:
        for x0, x1, lift in ((-.12, L * .5, .004), (L * .5, L + .0, .0)):
            for i in range(len(WP) - 1):
                (o0, h0), (o1, h1) = WP[i], WP[i + 1]; P = lambda x, o, hh: a + (b - a) * (x / L) + UP * (h + hh) + f * (.03 + o + lift + wob(p['s'] + x)); N = [f * WN[i][0] + UP * WN[i][1], f * WN[i + 1][0] + UP * WN[i + 1][1]]
                v = [P(x0, o0, h0), P(x1, o0, h0), P(x1, o1, h1), P(x0, o1, h1)]; n = [N[0], N[0], N[1], N[1]]
                if side == 1: v = [v[1], v[0], v[3], v[2]]
                B.quad(*v, col, ZRM, n)
        for x in (.05, L * .5):                            # bolt heads
            c = a + t * x + UP * h + f * (.03 + .022 + .006); B.box(c - UP * .016, t, UP, f, .016, .032, .012, (.4, .41, .42), (.35, .9), 'us')
    for x in (.05, L * .5 + .02):                          # posts: a rolled C, with a block that holds the rail
        c = a + t * x - f * .11; B.box(c - UP * .4, t, UP, f, .035, max(hs) + .62, .006, POST, (.55, .7), 'u'); B.box(c - UP * .4 - f * .1, t, UP, f, .035, max(hs) + .62, .006, POST, (.55, .7), 'u'); B.box(c - UP * .4 - f * .05, t, UP, f, .005, max(hs) + .62, .05, POST, (.55, .7), 'u')
        for h in hs: B.box(c - UP * (.11 - h) + f * .07, t, UP, f, .05, .22, .062, (.27, .285, .29), (.5, .8), 'n')
TYRES = []                                                 # place, which way it faces, size, colour
def tyres(p, q, side):                                     # stacks of five, two rows deep, bolted together, faces painted in groups; a belt runs along the top
    a, b = np.array([p['x'], p['y'], p['z']]), np.array([q['x'], q['y'], q['z']]); t = b - a; L = np.linalg.norm(t); t /= L; f = np.cross(t, UP) * (1 if side == 0 else -1); f[1] = 0; f /= np.linalg.norm(f); m = max(1, round(L / .63)); B = bag('solid', p['s'])
    for j in range(m):
        for row in (0, 1):
            c0 = a + t * (L * (j + .5) / m) - f * (.16 + row * .6); tyres.run += row == 0; paint = (WHITE, RED)[(tyres.run // 6) % 2] if row == 0 else (.028, .028, .03)
            for k in range(5) if row == 0 else (4,):
                dirt = .72 + .28 * R.random() - .1 * (k == 0); TYRES.append((c0 + UP * (k * .207 - .02) + t * R.normal() * .012 + f * (R.normal() * .012 - .01), f, 1 + R.normal() * .02, tuple(v * dirt for v in paint)))
            if row == 0: B.box(c0 + UP * 1.02, t, UP, f, .31, .012, .11, (.03, .03, .032), (.8, 0), 'u')
    c = (a + b) / 2 - f * 1.12; B.box(c - UP * .3, t, UP, f, L / 2 + .02, 1.55, .05, CONC, (.85, 0), 'uew')      # concrete behind
tyres.run = 0
def concrete(p, q, side, foot, top, h=1.05, thick=.12):    # precast blocks with a sloping foot, a dark joint and lifting eyes. foot, top: how far each stands out from the line
    a, b = np.array([p['x'], p['y'], p['z']]), np.array([q['x'], q['y'], q['z']]); t = b - a; L = np.linalg.norm(t); t /= L; f = np.cross(t, UP) * (1 if side == 0 else -1); f = np.array([f[0], 0, f[2]]); f /= np.linalg.norm(f); B = bag('solid', p['s']); tone = .82 + .3 * R.random(); col = tuple(c * tone for c in CONC); g = .015
    for (o0, h0), (o1, h1) in (((foot, -.1), (foot, .07)), ((foot, .07), (top + .04, .32)), ((top + .04, .32), (top, h - .03)), ((top, h - .03), (top - .03, h)), ((top - .03, h), (-thick + .03, h)), ((-thick + .03, h), (-thick, h - .03)), ((-thick, h - .03), (-thick, -.1))):
        v = [a + t * g + f * o0 + UP * h0, b - t * g + f * o0 + UP * h0, b - t * g + f * o1 + UP * h1, a + t * g + f * o1 + UP * h1]; B.quad(*(v if side == 0 else [v[1], v[0], v[3], v[2]]), col, (.85, 0))
    c = (a + b) / 2; B.box(c - UP * .1, t, UP, f, L / 2, h + .06, min(top, thick) - .03, (.12, .115, .105), (.9, 0), 'u')
    for u in (-L * .3, L * .3): B.rod(c + t * u + UP * (h - .01), c + t * u + UP * (h + .05), .018, ZINC, seg=5)
for side, l in enumerate(S['walls']):
    for w in l:
        p, q = wall(w)
        if w['kind'] == 'tyres': tyres(p, q, side)
        elif w['kind'] == 'rail': rail(p, q, side)
        else: concrete(p, q, side, .22, .06)
for w in S['pit']: concrete(*wall(w), 1, .35, .19, thick=.25)

# ---------- printed boards on the rails ----------
def on_wall(s, side, off, up=0):
    sd = 1 if side else -1; x, z, tx, tz = place(s, sd * (edge(s, side) - off)); return np.array([x, ground(x, z) + up, z]), np.array([tx, 0, tz]), np.array([-tz * -sd, 0, tx * -sd])
def panel(s, p, t, f, hw, h, key, lean=0, thick=.03, frame=True, back=None):             # a sheet of printed metal on a frame, facing f
    rt = np.array([f[2], 0, -f[0]]); up = UP * math.cos(lean) - f * math.sin(lean); P = lambda u, v, o=0: p + rt * hw * u + up * h * v + f * o; n = f * math.cos(lean) + UP * math.sin(lean); B = bag('print', s)
    for i in range(3): u0, u1 = -1 + 2 * i / 3, -1 + 2 * (i + 1) / 3; B.quad(P(u0, 0), P(u1, 0), P(u1, 1), P(u0, 1), (.85, .85, .85), (.38, 0), [n] * 4, [((u0 + 1) / 2, 0), ((u1 + 1) / 2, 0), ((u1 + 1) / 2, 1), ((u0 + 1) / 2, 1)], KEYS.index(key))
    if frame: bag('solid', s).box(P(0, 0) - f * (thick + .004), rt, up, n, hw, h, thick, (.2, .21, .215), (.5, .6), 'n')
    if back: panel(s, p - f * (thick * 2 + .012), -t, -f, hw * .97, h, back, 0, .01, False)
def ad(g, side): return 'ad%d' % ((0, 5, 4, 1, 6, 2, 7, 3)[(g + side * 3) % 8])
kind_at = [sorted((w['s'], w['kind']) for w in l) for l in S['walls']]
def kind(s, side): return next((k for q, k in reversed(kind_at[side]) if q <= s), None) if kind_at[side] and s < kind_at[side][-1][0] + 4 else None
for side in (0, 1):
    s = A0 + 2
    while s < A1 - 8:
        g = int(s // 74); a, b = kind(s, side), kind(s + 3, side)
        if a == b == 'rail' and ((g * 7 + side * 4) % 9) < 5 and s % 74 < 66: p, t, f = on_wall(s + 1.5, side, .165, .16); panel(s, p, t, f, 1.47, .84, ad(int(s // 9), side), .035 + .01 * R.random())
        elif a == b == 'concrete': p, t, f = on_wall(s + 1.5, side, .17, .33); panel(s, p, t, f, 1.47, .66, ad(int(s // 15), side), .03, .02)
        s += 3.0
for w in S['pit'][1:-1]:                                   # the pit wall: boards towards the track, a railing with mesh on top
    (p, q), s = wall(w), w['s']; a, b = np.array([p['x'], p['y'], p['z']]), np.array([q['x'], q['y'], q['z']]); t = b - a; L = np.linalg.norm(t); t /= L; f = -np.cross(t, UP); f /= np.linalg.norm(f); m = (a + b) / 2; panel(s, m + f * .275 + UP * .33, t, f, L / 2 - .04, .66, ad(int(s // 10), 1), .03, .02); B = bag('solid', s)
    for h in (.5, .95): B.rod(a + UP * (1.05 + h), b + UP * (1.05 + h), .022, ZINC)
    for u in (0, .5): B.rod(a + t * L * u + UP * .95, a + t * L * u + UP * 2.0, .024, ZINC)
    bag('net', s).quad(a + UP * 1.1, b + UP * 1.1, b + UP * 2, a + UP * 2, (.3, .3, .3), (.5, .7), None, [(0, 0), (L, 0), (L, .9), (0, .9)])

# ---------- signs ----------
def sign(s, side, back, key, hw, h, y0, face=None, back_key='back'):
    sd = 1 if side else -1; x, z, tx, tz = place(s, sd * (edge(s, side) + back)); y = ground(x, z); t = np.array([tx, 0, tz]); f = -t if face is None else face; rt = np.array([f[2], 0, -f[0]]); p = np.array([x, y + y0, z]); panel(s, p, t, f, hw, h, key, 0, .02, back=back_key); B = bag('solid', s)
    for e in (-.7, .7): B.rod(np.array([x, y - .3, z]) + rt * hw * e - f * .07, p + rt * hw * e - f * .08 + UP * h * .92, .032, POST, (.5, .7), 6)
def inside(s): return A0 <= s < A1
for o in S['brake']: sign(o['s'], o['q'], .55, 'b%d' % o['v'], .95, 1.45, 1.25)
for c in S['corners']:
    i = c['i']; q = 0 if c['side'] else 1; sd = 1 if q else -1; l = c['s1'] - c['s0']; tight = c['r'] < 40; n = 6 if tight else 5; z = min(max(c['off'] / 26, 1), 1.6); lo, hi = (4, l * .75) if tight else (l * .12, l * .7)
    for j in range(n):
        s = c['s0'] + lo + (hi - lo) * j / (n - 1)
        if not inside(s): continue
        x, z0, _, _ = place(s, sd * (edge(s, q) + 1.6)); X, Z, _, _ = place(max(c['s0'] - 30, s - 60), 0); f = np.array([X - x, 0, Z - z0]); f /= np.linalg.norm(f); sign(s, q, 1.6, 'chevR' if c['side'] else 'chevL', 1.45 * z, 2.05 * z, 1.2, f)
    if inside(c['s0'] - 14): sign(c['s0'] - 14, q, 1, 'n%d' % i, 1.5, .56, 1.5, back_key=None)

# ---------- marshal posts ----------
SEATS = []                                                 # places for people: where, which way they look, metre of the lap, 0 sits / 1 stands
for o in S['posts']:
    s, q = o['s'], o['q']; sd = 1 if q else -1; x, z, tx, tz = place(s, sd * (edge(s, q) + 2.1)); y = ground(x, z); t = np.array([tx, 0, tz]); f = np.array([tz * sd, 0, -tx * sd]) ; c = np.array([x, y, z]); B = bag('solid', s); OR = (.62, .16, .02)
    B.box(c - UP * .5, t, UP, f, 1.0, 1.4, .8, (.55, .55, .53), (.7, 0), 'u'); B.box(c + UP * .9, t, UP, f, 1.06, .08, .86, OR, (.5, 0))
    for a in (-1, 1):
        for b in (-1, 1): B.rod(c + t * a * .94 + f * b * .72 + UP * .9, c + t * a * .94 + f * b * .72 + UP * 2.35, .025, POST)
    B.box(c + UP * 2.32, t, UP, f, 1.2, .07, 1.0, OR, (.5, 0)); B.box(c + UP * .98 - f * .6, t, UP, f, .9, 1.3, .02, (.5, .5, .48), (.6, 0)); SEATS.append((c + UP * .2 + t * .3, f, s, 1)); SEATS.append((c + t * 1.7, f, s, 1))

# ---------- catch fence ----------
def fence(s0, s1, side):
    s = s0; sd = 1 if side else -1
    pts = []
    while s <= s1: p, t, f = on_wall(s, side, -.34); pts.append((s, p, t, f)); s += 4
    top = lambda p, f: [p + UP * .2, p + UP * 3.1, p + UP * 3.55 + f * .28, p + UP * 3.75 + f * .7]
    for i, (s, p, t, f) in enumerate(pts):
        B = bag('solid', s); q = top(p, f); B.box(p - UP * .4, t, UP, f, .05, 3.5, .06, POST, (.5, .75), 'u')
        for a, b in zip(q[1:], q[2:]): d = b - a; l = np.linalg.norm(d); d /= l; B.box(a, t, d, np.cross(t, d), .045, l, .05, POST, (.5, .75), 'u')
        B.rod(p - UP * .2 - f * 1.3, p + UP * 2.2, .03, POST)
        if i + 1 < len(pts):
            q2 = top(pts[i + 1][1], pts[i + 1][3])
            for a, b in ((q[0], q2[0]), (q[1], q2[1]), (q[3], q2[3]), ((q[0] + q[1]) / 2, (q2[0] + q2[1]) / 2)): B.rod(a + f * .07, b + f * .07, .009, (.4, .41, .42), (.35, .9), 4)
            N = bag('net', s); v = 0
            for k in range(3):
                h = np.linalg.norm(q[k + 1] - q[k]); vs = [q[k], q2[k], q2[k + 1], q[k + 1]]; uv = [(0, v), (4, v), (4, v + h), (0, v + h)]; v += h
                if side: vs = [vs[1], vs[0], vs[3], vs[2]]; uv = [uv[1], uv[0], uv[3], uv[2]]
                N.quad(*[w + f * .07 for w in vs], (.3, .3, .3), (.5, .7), None, uv)

# ---------- stands ----------
def stand(a):
    f = np.array([a['fx'], 0, a['fz']]); t = np.cross(UP, f); o = np.array([a['x'], 0, a['z']]); L, rows = a['len'], a['rows']; s = a['s']; B = bag('solid', s); Y = a['y'] + 1.25; P = lambda u, v, y=0: o + t * u - f * v + UP * y; n = max(8, int(L / 2.2)); CL = (.40, .405, .40); ST = (.30, .31, .32); seat = [(.03, .085, .26), (.36, .03, .02), (.04, .2, .10), (.45, .24, .02)][int(s) % 4]
    base = min(ground(*P(e * L / 2, v)[[0, 2]]) for e in (-1, 0, 1) for v in (0, rows * .85)) - .4
    # front wall, with a rail on it
    B.box(P(0, .05, base), t, UP, f, L / 2, Y - base, .1, CL, (.85, 0), 'u', n)
    for h in (.45, .85): B.rod(P(-L / 2, .05, Y + h), P(L / 2, .05, Y + h), .022, ZINC)
    for i in range(int(L / 2) + 1): B.rod(P(-L / 2 + i * L / int(L / 2), .05, Y), P(-L / 2 + i * L / int(L / 2), .05, Y + .85), .02, ZINC, seg=5)
    ail = [-L / 6, L / 6] if L > 45 else [0]
    for r in range(rows):
        v = .55 + r * .85; h = Y + .42 * r
        B.box(P(0, v + .1, h - .14), t, UP, f, L / 2, .14, .425, CL, (.9, 0), 'us', n); B.box(P(0, v - .325, h - .42), t, UP, f, L / 2, .42, .02, (.3, .305, .3), (.9, 0), 'ust', n)
        off = R.random() * .1
        for i in range(int((L - .8) / .53)):
            u = -L / 2 + .6 + off + i * .53
            if any(abs(u - q) < .72 for q in ail): continue
            tone = .85 + .3 * R.random(); col = tuple(c * tone for c in seat); c = P(u, v + .16, h); taken = R.random() < .86 - .25 * (r > rows - 3) - .3 * (abs(u) > L * .44)
            if not taken or r < 2 or R.random() < .25:
                B.box(c + UP * .38 + f * .02, t, UP, f, .21, .045, .2, col, (.45, 0), 'u'); B.quad(c + UP * .42 - f * .2 - t * .21, c + UP * .42 - f * .2 + t * .21, c + UP * .8 - f * .26 + t * .2, c + UP * .8 - f * .26 - t * .2, col, (.45, 0)); 
            if taken: SEATS.append((c, f, s, 0))
        for q in ail:
            B.box(P(q, v - .12, h), t, UP, f, .55, .21, .2, (.5, .49, .40), (.9, 0), 'u')
            if r % 2 == 0: B.rod(P(q + .62, v, h), P(q + .62, v, h + .95), .02, ZINC, seg=5)
        for q in ail:
            if r + 2 < rows and r % 2 == 0: B.rod(P(q + .62, v, h + .95), P(q + .62, v + 1.7, h + .95 + .84), .02, ZINC, seg=5)
    top = Y + rows * .42; back = .6 + rows * .85
    # back: ribbed cladding on a frame, and the steel below the rows seen from the side
    for i in range(n * 3):
        u0 = -L / 2 + L * i / (n * 3); u1 = u0 + L / (n * 3); w = .035 * (i % 2); y1 = top + (3.0 if a['roof'] else 1.15)
        for y in range(3): h0 = base + (y1 - base) * y / 3; h1 = base + (y1 - base) * (y + 1) / 3; B.quad(P(u0, back - w, h0), P(u1, back - w, h0), P(u1, back - w, h1), P(u0, back - w, h1), (.34, .36, .37), (.5, .3)); B.quad(P(u1, back + .05 + w, h0), P(u0, back + .05 + w, h0), P(u0, back + .05 + w, h1), P(u1, back + .05 + w, h1), (.34, .36, .37), (.5, .3))
    for e in (-1, 1):
        for r in range(0, rows + 1, 3):
            v = .55 + r * .85; hh = Y + .42 * r - .3
            if hh - base > .3: B.box(P(e * L / 2, v, base), t, UP, f, .07, hh - base, .07, ST, (.5, .5), 'u')
            if r + 3 <= rows + 1: B.rod(P(e * L / 2, v, base + .3), P(e * L / 2, min(v + 2.55, back), Y + .42 * min(r + 3, rows) - .35), .045, ST); 
        B.quad(*([P(e * L / 2, .1, Y - .45), P(e * L / 2, back, top - .45), P(e * L / 2, back, top - .1), P(e * L / 2, .1, Y - .1)][::-e]), CL, (.8, 0)); B.quad(*([P(e * L / 2 - e * .02, .1, Y - .45), P(e * L / 2 - e * .02, back, top - .45), P(e * L / 2 - e * .02, back, top - .1), P(e * L / 2 - e * .02, .1, Y - .1)][::e]), CL, (.8, 0))
        for h in (.5, .95): B.rod(P(e * L / 2, .1, Y + h), P(e * L / 2, back, top + h), .022, ZINC)
        for r in range(0, rows + 1, 2): B.rod(P(e * L / 2, .3 + r * .85, Y + .42 * r - .1), P(e * L / 2, .3 + r * .85, Y + .42 * r + 1.05), .02, ZINC, seg=5)
    if a['roof']:                                          # a thin deck carried by tapered trusses that hang over the rows
        hb, hf = top + 2.7, top + 3.5; fr = -1.4; m = max(3, round(L / 8.2)); deck = lambda v: hb + (hf - hb) * (back - v) / (back - fr)
        for i in range(n):
            u0, u1 = -L / 2 - .4 + (L + .8) * i / n, -L / 2 - .4 + (L + .8) * (i + 1) / n
            for j in range(6): v0 = fr + (back + .3 - fr) * j / 6; v1 = fr + (back + .3 - fr) * (j + 1) / 6; B.quad(P(u0, v0, deck(v0) + .1), P(u1, v0, deck(v0) + .1), P(u1, v1, deck(v1) + .1), P(u0, v1, deck(v1) + .1), (.58, .585, .58), (.45, .1)); B.quad(P(u1, v0, deck(v0)), P(u0, v0, deck(v0)), P(u0, v1, deck(v1)), P(u1, v1, deck(v1)), (.50, .505, .50), (.6, 0))
        for i in range(m + 1):
            u = -L / 2 + .2 + (L - .4) * i / m; B.box(P(u, back - .15, base), t, UP, f, .11, hb - base, .13, ST, (.45, .5), 'u'); N = 7
            low = lambda v: deck(v) - .10 - .75 * ((v - fr) / (back - fr)) ** .8
            for j in range(N):
                v0 = fr + .1 + (back - .2 - fr) * j / N; v1 = fr + .1 + (back - .2 - fr) * (j + 1) / N; B.rod(P(u, v0, deck(v0) - .05), P(u, v1, deck(v1) - .05), .05, ST, (.45, .5), 5); B.rod(P(u, v0, low(v0)), P(u, v1, low(v1)), .045, ST, (.45, .5), 5); B.rod(P(u, v0, low(v0)) if j % 2 else P(u, v0, deck(v0)), P(u, v1, deck(v1)) if j % 2 else P(u, v1, low(v1)), .028, ST, (.45, .5), 4)
        for v in (fr + .5, fr + 3, fr + 5.6, back - 1.2): B.box(P(0, v, deck(v) - .11), t, UP, f, L / 2 + .3, .1, .04, ST, (.45, .5), '', n)
        B.box(P(0, fr - .03, deck(fr) - .38), t, UP, f, L / 2 + .42, .56, .03, (.05, .055, .06), (.5, .2), '', n); q = int(L // 9)
        for i in range(q): panel(s, P((i - (q - 1) / 2) * 9, fr - .075, deck(fr) - .36), t, f, 3.2, .5, 'ad%d' % ((i * 3 + int(s)) % 8), 0, .01, False)
        for i in range(m): u = -L / 2 + .2 + (L - .4) * (i + .5) / m; B.box(P(u, fr + .35, deck(fr) - .3), t, UP, f, .28, .16, .2, (.04, .04, .045), (.5, .2))
    if a['roof'] or L > 30: fence(max(A0, s - L / 2 - 8), min(A1, s + L / 2 + 8), a['side'])
    if a['roof'] and K == 0:                               # flags along the roof
        for i in range(7): flag(s, P((i - 3) * L / 6.4, back - 1.5, deck(back - 1.5) + .1), t, f, i)
FLAG = [((.42, .03, .02), (.6, .6, .58)), ((.03, .08, .26), (.6, .6, .58)), ((.55, .42, .03), (.04, .05, .06)), ((.03, .2, .10), (.6, .6, .58)), ((.12, .04, .2), (.6, .6, .58))]
def flag(s, p, t, f, i, h=4.2, w=1.9, d=1.1):
    B = bag('solid', s); B.rod(p, p + UP * h, .035, (.5, .5, .5), (.4, .6)); c = FLAG[i % len(FLAG)]; a = R.random() * 6; q = lambda u: p + UP * (h - .1 - .12 * u * u) + t * u * w * .97 + f * .22 * u * math.sin(a + u * 5.5)
    for k in range(6):
        for j in range(3): u, v = k / 6, (k + 1) / 6; x = [q(u) - UP * d * (j + 1) / 3, q(v) - UP * d * (j + 1) / 3, q(v) - UP * d * j / 3, q(u) - UP * d * j / 3]; e = c[j == 1]; B.quad(*x, e, (.8, 0)); B.quad(*x[::-1], e, (.8, 0))
for a in S['stands']: stand(a)

# ---------- things that stand around ----------
DARK = (.03, .03, .035); GLASS = (.02, .026, .033); GRM = (.06, 0); PALE = (.60, .605, .59); TEAM = [hexc(v) for v in (0xc8452e, 0x2f6fb5, 0xe0a52a, 0x3f8f63, 0x7a55b0, 0xd06a9a, 0x50a7b5, 0x8a949c, 0xb5502a, 0x46506a, 0x93a83b, 0xa33d55)]
def beside(s, q, off):                                     # a place behind the wall: point, along, towards the track
    sd = 1 if q else -1; x, z, tx, tz = place(s, sd * (edge(s, q) + off)); f = np.array([tz * sd, 0, -tx * sd]); return np.array([x, ground(x, z), z]), np.cross(UP, f), f
def across(s, d):                                          # a point on the road's cross line, along the road, to the right
    x, z, tx, tz = place(s, d); return np.array([x, ground(x, z), z]), np.array([tx, 0, tz]), np.array([-tz, 0, tx])
def tower_tv(s, q):                                        # scaffolding for a television camera
    c, t, f = beside(s, q, 5); B = bag('solid', s); H = 5.2
    for a in (-1, 1):
        for b in (-1, 1): B.rod(c + t * a + f * b - UP * .3, c + t * a + f * b + UP * (H + 1), .035, ZINC)
    for k in range(4):
        h = .2 + k * 1.3
        for (a0, b0), (a1, b1) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))): p, r = c + t * a0 + f * b0, c + t * a1 + f * b1; B.rod(p + UP * h, r + UP * h, .025, ZINC, seg=5); B.rod(p + UP * h, r + UP * (h + 1.3), .02, ZINC, seg=4)
    B.box(c + UP * H, t, UP, f, 1.15, .06, 1.15, (.36, .28, .18), (.8, 0)); panel(s, c + UP * (H + .06) + f * 1.16, t, f, 1.1, .5, 'ad%d' % (int(s) % 8)); B.box(c + UP * (H + 1.05) + f * .5, t, UP, f, .13, .26, .35, DARK, (.4, .2)); B.rod(c + UP * (H + 1.18) + f * .8, c + UP * (H + 1.18) + f * 1.35, .1, DARK, (.3, .3), 10); B.box(c + UP * (H + 2.0), t, UP, f, 1.3, .05, 1.3, (.55, .55, .53), (.6, 0)); SEATS.append((c + UP * (H + .06) - f * .3, f, s, 1))
def wheels(B, c, t, f, us, w, r=.34):
    for a in us:
        for b in (-1, 1): B.rod(c + t * a + f * b * (w - .27) + UP * r, c + t * a + f * b * w + UP * r, r, BLACK, (.8, 0), 14); B.rod(c + t * a + f * b * (w - .01) + UP * r, c + t * a + f * b * (w + .01) + UP * r, r * .6, (.4, .4, .4), (.4, .6), 10); B.box(c + t * a + f * b * w * .99 + UP * r, t, UP, f, r * .5, .02, .012, DARK)
def van(s, q, off, col):
    c, t, f = beside(s, q, off); B = bag('solid', s)
    B.box(c + UP * .35, t, UP, f, 2.6, .75, .98, col, (.3, 0), 'u'); B.box(c + UP * 1.1 - t * .5, t, UP, f, 2.1, 1.25, .93, col, (.3, 0), 'u'); B.box(c + UP * 1.12 + t * 1.2, t, UP, f, .75, .75, .9, GLASS, GRM, 'u'); B.box(c + UP * 1.35 + t * .1, t, UP, f, .45, .5, .945, GLASS, GRM, 'u'); wheels(B, c, t, f, (-1.7, 1.75), 1.0); B.box(c + UP * .3, t, UP, f, 2.65, .16, .99, DARK, (.7, 0)); B.box(c + UP * .62, t, UP, f, 2.3, .16, .99, (.45, .03, .02), (.4, 0), 'tu')
def cabin(s, q, off, col):
    c, t, f = beside(s, q, off); B = bag('solid', s); B.box(c - UP * .3, t, UP, f, 3, 2.9, 1.2, col, (.6, 0), 'u', 4); B.box(c + UP * 2.6, t, UP, f, 3.06, .1, 1.26, (.2, .2, .2), (.7, 0))
    for u in (-1.7, .1): B.box(c + t * u + UP * 1.05, t, UP, f, .6, .9, 1.215, GLASS, GRM); B.box(c + t * u + UP * .98, t, UP, f, .66, .07, 1.25, PALE)
    B.box(c + t * 1.9 + UP * .1, t, UP, f, .45, 2.05, 1.22, (.18, .2, .22), (.5, 0))
def crowd(s0, s1, q, n):                                   # people standing on the bank behind a low fence
    s = s0
    while s < s1:
        a, _, _ = beside(s, q, 4.2); b, _, _ = beside(s + 2.5, q, 4.2); B = bag('solid', s); B.rod(a - UP * .2, a + UP * 1.05, .035, (.5, .49, .46), (.8, 0), 5)
        for h in (.5, 1.0): B.rod(a + UP * h, b + UP * h, .02, ZINC, seg=4)
        s += 2.5
    for i in range(n):
        s = s0 + (s1 - s0) * R.random(); c, t, f = beside(s, q, 4.7 + 5.5 * R.random() ** 1.6); SEATS.append((c, f, s, 1))
        if i % 24 == 0: B = bag('solid', s); c = c - f * 1.2; k = [(.5, .03, .02), (.55, .55, .53), (.03, .1, .3), (.6, .4, .03)][i // 24 % 4]; B.rod(c, c + UP * 2.2, .022, ZINC, seg=5); [B.quad(c + UP * 2.45, *[c + UP * 2.05 + (t * math.cos(x) + f * math.sin(x)) * 1.25 for x in (j / 8 * 2 * math.pi, (j + .5) / 8 * 2 * math.pi, (j + 1) / 8 * 2 * math.pi)][::e], k if j % 2 else PALE, (.8, 0)) for j in range(8) for e in (1, -1)]
def truss(B, a, b, u, v, w, h, r=.05, n=None, col=ZINC):  # a box of rods from a to b; u, v: across and up
    d = b - a; L = np.linalg.norm(d); d = d / L; n = n or max(2, round(L / 1.6)); C = [(-w, 0), (w, 0), (w, h), (-w, h)]
    for x, y in C: B.rod(a + u * x + v * y, b + u * x + v * y, r, col, seg=7)
    for i in range(n):
        for j in range(4): (x0, y0), (x1, y1) = C[j], C[(j + 1) % 4]; p, e = a + d * L * i / n, a + d * L * (i + 1) / n; B.rod(p + u * x0 + v * y0, p + u * x1 + v * y1, r * .5, col, seg=4); B.rod(p + u * (x0 if i % 2 else x1) + v * (y0 if i % 2 else y1), e + u * (x1 if i % 2 else x0) + v * (y1 if i % 2 else y0), r * .5, col, seg=4)
def bridge(o):
    s, h, th = o['s'], o['h'], o['th']; start = o['key'] == 'name'; e0 = -edge(s, 0) - .8; e1 = at(s, 5) + PIT['wall'] + .6 if start else edge(s, 1) + .8; m, t, r = across(s, 0); y = m[1] + h; B = bag('solid', s); pt = lambda d, up=0: np.array([place(s, d)[0], up, place(s, d)[1]])
    if start:                                              # the start: a light truss with the name on it and the lamps under it
        truss(B, pt(e0, y), pt(e1, y), t, UP, .5, th, .055)
        for d in (e0, e1): g = ground(*pt(d)[[0, 2]]); truss(B, pt(d, g - .3), pt(d, y + th), r, t, .35, 0, .06); truss(B, pt(d, g - .3) - t * .35, pt(d, y + th) - t * .35, r, t, .35, .7, .05); B.box(pt(d, g - .3), t, UP, r, .8, .55, .7, CONC, (.85, 0))
        for f in (-t, t): panel(s, pt(0, y + .1) + f * .58, np.cross(UP, f), f, min(8, (e1 - e0) / 2 - 1), th - .2, 'name', 0, .03)
        for i in range(5): c = pt((i - 2) * 1.25, y - 1.55) - t * .6; B.box(c, r, UP, -t, .5, 1.6, .12, (.012, .012, .014), (.5, 0)); B.rod(c + UP * 1.6, c + UP * 1.75, .04, POST); [B.rod(c + UP * (.42 + j * .76) - t * .12, c + UP * (.42 + j * .76) - t * .2, .36, (.012, .012, .014), (.6, 0), 14) for j in (0, 1)]
        for d in (e0 + 1.5, e1 - 1.5): B.box(pt(d, y - .5) - t * .4, r, UP, t, .28, .4, .22, DARK)
        return
    a, b = pt(e0, y), pt(e1, y); L = e1 - e0; W = 1.5; c = (a + b) / 2; B.box(c - UP * .22, r, UP, t, L / 2, .22, W, (.3, .31, .31), (.7, .2), '', 6); B.box(c + UP * 2.75, r, UP, t, L / 2 + .3, .09, W + .25, PALE, (.5, .1), '', 6)       # a closed footbridge with stairs
    for f in (-1, 1):
        n = round(L / 3); [B.box(a + r * L * i / n + t * f * W, r, UP, t, .05, 2.75, .05, (.42, .43, .43), (.5, .6), 'u') for i in range(n + 1)]; [B.rod(a + r * L * (i + i % 2 * 0) / n + t * f * W + UP * (1.2 if i % 2 else 2.7), a + r * L * (i + 1) / n + t * f * W + UP * (2.7 if i % 2 else 1.2), .04, (.42, .43, .43), seg=5) for i in range(n)]
        B.box(c + t * f * (W + .02) - UP * .25, r, UP, t, L / 2, 1.5, .03, (.05, .055, .06), (.5, .2), '', 6); q = max(1, int(L // 9.8)); [panel(s, c + r * (i - (q - 1) / 2) * 9.7 + t * f * (W + .07) - UP * .2, np.cross(UP, t * f), t * f, 4.7, 1.4, o['key'], 0, .01, False) for i in range(q)]
        bag('net', s).quad(a + t * f * W + UP * 1.25, b + t * f * W + UP * 1.25, b + t * f * W + UP * 2.7, a + t * f * W + UP * 2.7, (.3, .3, .3), (.5, .7), None, [(0, 0), (L, 0), (L, 1.4), (0, 1.4)])
    for d, sg in ((e0, -1), (e1, 1)):
        g = ground(*pt(d)[[0, 2]]); H = y - g; [B.box(pt(d + sg * .3, g - .4) + t * k * 1.2, r, UP, t, .16, H + .2, .16, (.42, .43, .43), (.5, .6), 'u') for k in (-1, 1)]; st = 14; run = 4.6
        for k in range(st): B.box(pt(d + sg * 1.4, y - H * (k + 1) / st) + t * (W + (k + .5) * run / st - 1.2), r, UP, t, .95, .05, run / st / 2 + .02, (.36, .37, .37), (.6, .3))
        for v in (-.95, .95): p, e = pt(d + sg * 1.4 + v, y) + t * (W - 1.2), pt(d + sg * 1.4 + v, g) + t * (W + run - 1.2); B.rod(p, e, .07, (.42, .43, .43)); B.rod(p + UP, e + UP, .03, ZINC); [B.rod(p + (e - p) * k / 6, p + (e - p) * k / 6 + UP, .02, ZINC, seg=4) for k in range(7)]
        B.box(pt(d + sg * 1.4, y - .1) - t * .6, r, UP, t, 1.0, .1, 1.0, (.36, .37, .37), (.6, .3)); [B.box(pt(d + sg * 1.4 + u, ground(*pt(d + sg * 1.4)[[0, 2]]) - .4) - t * 1.4, r, UP, t, .08, H + .3, .08, (.42, .43, .43), (.5, .6), 'u') for u in (-.9, .9)]
    for i in range(16): u = R.random(); f = t * (1 if i % 2 else -1); SEATS.append((a + (b - a) * u + f * .7, f, s, 1))
for o in S['over']: bridge(o)
def screen(s, q, off, hw=5.2, h=5.8, y0=3.4):              # a large television picture
    c, t, f = beside(s, q, off); f = f * .82 - np.cross(UP, f) * .57 * (1 if q == 0 else -1); f /= np.linalg.norm(f); t = np.cross(UP, f); B = bag('solid', s); B.box(c + UP * (y0 - .25), t, UP, f, hw + .25, h + .5, .3, DARK, (.5, .2)); panel(s, c + UP * y0 + f * .33, t, f, hw, h, 'tv', 0, .01, False)
    for u in (-hw * .7, hw * .7): truss(B, c + t * u - f * .8 - UP * .4, c + t * u - f * .8 + UP * (y0 + h), t, f, .35, .5, .05)
    B.box(c - UP * .4, t, UP, f, hw, .9, 1.1, CONC, (.85, 0), 'u', 4)

# ---------- the pit building, the tower, the garages and the crews ----------
def bays():
    n, gap = 12, PIT['gap']; b = next((o for o in S['blocks'] if o['kind'] == 'pit'), None)
    if not b: return
    front, dp, H = b['d'] - b['w'], 2 * b['w'], b['h']; base = across(b['s'], PIT['d'])[0][1]; RS = lambda i: b['s'] + (5.5 - i) * gap
    for i in range(n):
        s = RS(i); x, t0, r = across(s, front); f = -r; t = np.cross(UP, f); o = np.array([x[0], base, x[2]]); P = lambda u, v, y=0: o + t * u - f * v + UP * y; B = bag('solid', s); T = TEAM[i]; h = gap / 2; G0, G1 = 3.95, 5.15; LT = (.55, .555, .56)
        B.box(P(0, dp / 2, -.6), t, UP, f, h, .62, dp / 2, (.20, .205, .21), (.25, 0), 'u', 4)                                             # painted floor
        for e in (-1, 1): B.box(P(e * (h - .2), .1, 0), t, UP, f, .2, H, .3, PALE, (.6, 0), 'u'); B.box(P(e * (h - .06), 4.4, 0), t, UP, f, .06, G0, 4.1, LT, (.5, 0), 'u', 3); B.box(P(e * (h - .125), 4.4, 1.5), t, UP, f, .012, .5, 4.0, T, (.4, 0), 'tu', 3)
        B.box(P(0, 8.5, 0), t, UP, f, h, G0, .06, LT, (.5, 0), 'u', 4); B.box(P(0, 8.42, 2.1), t, UP, f, h * .92, .9, .03, T, (.4, 0), 'u', 3); panel(s, P(0, 8.38, 2.2), t, f, 3.2, .7, 'g%d' % i, 0, .01, False); B.box(P(0, 4.3, G0), t, UP, f, h, .1, 4.3, (.22, .225, .23), (.8, 0), '', 4)
        for v in (1.6, 4.2, 6.8):
            for u in (-4.6, -1.55, 1.55, 4.6): B.box(P(u, v, G0 - .1), t, UP, f, 1.25, .06, .16, (.3, .3, .3)); q = [P(u + a * 1.2, v + c * .12, G0 - .11) for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; bag('print', s).quad(*q, (.95, .95, .95), (.5, 0), None, [(0, 0), (1, 0), (1, 1), (0, 1)], KEYS.index('white'))
            l = bpy_lamps.append((P(0, v, G0 - .25), t, f))
        # tool chests, tyre racks, screens, and the car under its cover
        for k in range(5): u = -4.2 + k * 1.7; B.box(P(u, 7.9, .08), t, UP, f, .78, .95, .36, T if k % 2 else DARK, (.35, .1)); B.box(P(u, 7.9, 1.03), t, UP, f, .8, .04, .38, (.4, .4, .4), (.3, .8)); [B.box(P(u, 7.53, .2 + j * .2), t, UP, f, .7, .015, .01, (.5, .5, .5), (.3, .9)) for j in range(4)]
        for e in (-1, 1):
            B.box(P(e * 6.2, 5.2, 0), t, UP, f, .5, 1.9, 1.1, DARK, (.4, .1)); B.box(P(e * 5.68, 5.2, 1.0), t, UP, f, .015, .55, .45, (.05, .12, .2), (.1, 0))
            for k in range(4): TYRES.append((P(e * 5.6, 2.2 + k * .75, 0), f, 1, (.03, .03, .03))); TYRES.append((P(e * 5.6, 2.2 + k * .75, .21), f, 1, (.03, .03, .03))); TYRES.append((P(e * 5.6, 2.2 + k * .75, .42), f, 1, (.03, .03, .03)))
        if i % 3 != 1:
            N, M = 14, 8; prof = lambda a: .16 + (.62 * math.exp(-((a - .62) / .17) ** 2) + .28 * math.exp(-((a - .16) / .1) ** 2) * 1.0 + .5 * math.exp(-((a - .95) / .05) ** 2) + .2)
            def q(a, c): w = .95 - .35 * math.exp(-((a - .3) / .16) ** 2); y = prof(a) * (1 - abs(c) ** 3 * .92); return P(c * w, 1.2 + a * 5.2, .02 + y)
            for a in range(N):
                for c in range(M): a0, a1, c0, c1 = a / N, (a + 1) / N, -1 + 2 * c / M, -1 + 2 * (c + 1) / M; B.quad(q(a0, c0), q(a0, c1), q(a1, c1), q(a1, c0), tuple(v * .8 for v in T), (.75, 0))
        # above the doors: the team's name, a dark band of glass set back behind a balcony, the roof
        B.box(P(0, .05, G0), t, UP, f, h, G1 - G0 + .15, .22, T, (.4, 0), 'u', 4); panel(s, P(0, -.19, G0 + .12), t, f, 6.4, .8, 'g%d' % i, 0, .01, False); B.box(P(0, -.55, G1 + .1), t, UP, f, h, .16, .95, PALE, (.6, 0), '', 4)
        for k in range(4): u = -h + (k + .5) * gap / 4; B.box(P(u, -1.42, G1 + .3), t, UP, f, gap / 8 - .05, .85, .012, (.10, .13, .14), (.05, 0), 'u'); B.rod(P(u - gap / 8, -1.42, G1 + .2), P(u - gap / 8, -1.42, G1 + 1.22), .025, ZINC, seg=5)
        B.rod(P(-h, -1.42, G1 + 1.2), P(h, -1.42, G1 + 1.2), .03, ZINC); B.box(P(0, 1.2, G1 + .26), t, UP, f, h, 2.7, .05, GLASS, GRM, 'u', 5)
        for k in range(9): B.box(P(-h + k * gap / 8, 1.13, G1 + .26), t, UP, f, .035, 2.7, .05, PALE, (.4, .3), 'u')
        B.box(P(0, 1.13, G1 + 2.1), t, UP, f, h, .06, .05, PALE, (.4, .3)); B.box(P(0, dp / 2 - .7, H - .3), t, UP, f, h, .3, dp / 2 + 1.5, PALE, (.55, 0), '', 5); B.box(P(0, -2.22, H - .36), t, UP, f, h, .42, .03, (.10, .105, .11), (.4, .3)); B.box(P(0, 5.2, H), t, UP, f, h, .9, 3.6, (.34, .35, .35), (.7, 0), 'u', 3)
        for k in range(2): u = -3.5 + k * 6 + R.random(); B.box(P(u, 9.5, H), t, UP, f, .9, .95, .8, (.45, .46, .46), (.6, .2), 'u'); B.rod(P(u, 9.5, H + .95), P(u, 9.5, H + 1.03), .5, DARK, seg=12)
        flag(s, P(-h, -1.9, H), t, f, i, 3.4, 1.7, 1.0)
        B.box(P(0, dp, -.6), t, UP, f, h, H + .6, .08, (.42, .43, .42), (.7, 0), 'u', 4); [B.box(P(-4.5 + k * 3, dp + .08, y), t, UP, f, .9, 1.2, .05, GLASS, GRM) for k in range(4) for y in (1.3, 5.6)]
        # crews: on the balcony, at the doors, and at their places by the pit wall
        for k in range(int(R.integers(3, 7))): SEATS.append((P((R.random() - .5) * gap * .92, -.7 - .5 * R.random(), G1 + .26), f, s, 1))
        for k in range(int(R.integers(3, 6))): SEATS.append((P((R.random() - .5) * 11, .4 + 1.6 * R.random() if k else -1.1, 0), f, s, 1))
        for k in range(3):
            if R.random() < .8: c = P((-1) ** i * (6.7 - k * .75), -.55, 0); c[1] = ground(c[0], c[2]); [TYRES.append((c + UP * .207 * j, f, 1, (.03, .03, .03))) for j in range(int(R.integers(2, 5)))]
        c = P((-1) ** i * 4.2, -.6, 0); c[1] = ground(c[0], c[2]); B.box(c + UP * .12, t, UP, f, .5, .75, .3, T, (.35, .1)); B.box(c + UP * .87, t, UP, f, .52, .04, .32, DARK); B.rod(c + t * .56 + UP * .5, c + t * .56 + UP * 1.05, .02, ZINC, seg=5)
        # the stand by the pit wall: a roof on posts over a row of screens and stools
        x, t0, r = across(s, at(s, 5) + PIT['wall'] + 1.35); f = -r; t = np.cross(UP, f); Q = lambda u, v, y=0: x + t * u - f * v + UP * y
        B.box(Q(0, .1, -.1), t, UP, f, 1.9, .42, .75, (.25, .255, .26), (.6, .3), 'u'); B.box(Q(0, -.55, .32), t, UP, f, 1.75, .95, .22, T, (.35, .1), 'u'); B.box(Q(0, -.42, 1.27), t, UP, f, 1.8, .05, .36, DARK)
        for k in range(4): u = -1.2 + k * .8; B.box(Q(u, -.62, 1.42), t, UP, f, .34, .42, .03, (.04, .10, .16), (.12, 0)); B.box(Q(u, -.65, 1.40), t, UP, f, .36, .46, .02, DARK); B.rod(Q(u, .15, .32), Q(u, .15, .92), .03, ZINC, seg=6); B.box(Q(u, .15, .92), t, UP, f, .19, .07, .18, DARK, (.8, 0))
        for k in range(4):
            if R.random() < .75: SEATS.append((Q(-1.2 + k * .8, .15, .55), f, s, 0))
        for e in (-1, 1): B.box(Q(e * 1.82, .3, .3), t, UP, f, .04, 2.35, .05, POST, (.4, .6), 'u'); B.rod(Q(e * 1.82, .3, 2.2), Q(e * 1.82, -.7, 2.6), .025, ZINC)
        B.box(Q(0, -.05, 2.62), t, UP, f, 2.0, .1, 1.05, PALE, (.4, .1)); B.box(Q(0, -1.12, 2.5), t, UP, f, 2.0, .3, .03, T, (.35, .1)); panel(s, Q(0, -1.16, 2.52), t, f, 1.75, .25, 'g%d' % i, 0, .01, False)
    for e in (-1, 1):                                      # end walls
        s = RS(5.5) + e * 6 * gap; x, t0, r = across(s, front + dp / 2); B = bag('solid', min(max(s, A0), A1 - 1)); f = t0 * e; B.box(np.array([x[0], base - .6, x[2]]), np.cross(UP, f), UP, f, dp / 2, H + .6, .15, PALE, (.6, 0), 'u', 4); panel(min(max(s, A0), A1 - 1), np.array([x[0], base + H - 2.6, x[2]]) + f * .17, np.cross(UP, f), f, 5.6, .95, 'name', 0, .01, False)
def control(b):                                            # the tower: a white shaft with glass bands, a wide room for race control on top
    s = b['s']; B = bag('solid', s); c, t0, r = across(s, b['d']); f = -r; t = np.cross(UP, f); H = b['h']; w = 4.4; y = c - UP * .6
    B.box(y, t, UP, f, w, H - 3.4, w, PALE, (.55, 0), 'u', 3)
    for k in range(3): B.box(c + UP * (1.2 + k * 4.0), t, UP, f, w + .02, 2.3, w + .02, GLASS, GRM, 'tu', 3); [[B.box(c + UP * (1.1 + k * 4.0) + d * (w + .04) + np.cross(UP, d) * (j - 3) * 1.4, np.cross(UP, d), UP, d, .05, 2.5, .06, (.5, .505, .5), (.4, .3)) for j in range(7)] for d in (f, -f, t, -t)]
    B.box(c + UP * (H - 4.1), t, UP, f, 6.3, .35, 6.3, PALE, (.55, 0), '', 3)
    for d in (f, -f, t, -t):
        a = np.cross(UP, d)
        for j in range(8): u0, u1 = -1 + j / 4, -1 + (j + 1) / 4; lo, hi = 5.5, 6.1; q = [c + a * u0 * lo + d * lo + UP * (H - 3.75), c + a * u1 * lo + d * lo + UP * (H - 3.75), c + a * u1 * hi + d * hi + UP * (H - .7), c + a * u0 * hi + d * hi + UP * (H - .7)]; B.quad(*q, GLASS, GRM); B.rod(q[0], q[3], .06, PALE, (.4, .3), 5)
        B.rod(c + a * -6.2 + d * 6.2 + UP * (H - 2.8), c + a * 6.2 + d * 6.2 + UP * (H - 2.8), .03, ZINC, seg=5)
    B.box(c + UP * (H - .7), t, UP, f, 6.6, .4, 6.6, PALE, (.55, 0), '', 3); B.box(c + UP * (H - .3), t, UP, f, 2.4, 1.2, 2.0, (.4, .41, .41), (.6, .1))
    for u, h in ((-3, 6), (3.4, 4.2), (4.4, 5)): B.rod(c + t * u + UP * (H - .3), c + t * u + UP * (H + h), .05, ZINC); B.rod(c + t * u + UP * (H + h * .7) - t * .7, c + t * u + UP * (H + h * .7) + t * .7, .025, ZINC, seg=4)
    panel(s, c + UP * (H - 4.05) + f * 6.34, t, f, 5.6, .3, 'name', 0, .01, False); panel(s, c + UP * .4 + f * (w + .1), t, f, 2.4, .7, 'ad7')
def lorry(b, i):                                           # team lorries parked with their backs to the building
    s = b['s']; B = bag('solid', s); c, t0, r = across(s, b['d']); f = r; t = np.cross(UP, f); T = TEAM[i % 12]; body = T if i % 3 else (.6, .6, .58); P = lambda u, v, y=0: c + t * u + f * v + UP * y
    B.box(P(0, -1.2, 1.05), t, UP, f, 1.27, 2.85, 5.9, body, (.28, 0), 'u', 1); B.box(P(0, -1.2, 1.5), t, UP, f, 1.285, .5, 5.7, (.6, .6, .58) if i % 3 else T, (.28, 0), 'tu'); B.box(P(0, -1.2, .95), t, UP, f, 1.2, .14, 5.8, DARK); B.box(P(0, 6.3, .55), t, UP, f, 1.22, 2.9, 1.05, T, (.25, 0), 'u'); B.box(P(0, 7.36, 1.75), t, UP, f, 1.08, 1.0, .02, GLASS, GRM); B.box(P(0, 6.7, 1.85), t, UP, f, 1.235, .8, .45, GLASS, GRM, 'tu'); B.box(P(0, 4.9, .7), t, UP, f, .9, .3, 1.6, DARK); wheels(B, c, f, t, (-5.8, -4.6, -3.4, 4.3, 6.4), 1.2, .5)
    for e in (-1, 1): panel(s, P(e * 1.3, -1.2, 2.4), np.cross(UP, t * e), t * e, 4.6, 1.2, 'g%d' % (i % 12), 0, .01, False)
bpy_lamps = []
def things():
    bays()
    for b in S['blocks']:
        if b['kind'] == 'tower': control(b)
        if b['kind'] == 'truck': lorry(b, b['col'])
    if K == 0: screen(A0 + 40, 0, 12); 
    if K == 1: screen(222, 0, 8)
    if K == 2: tower_tv(948, 0); van(985, 0, 9, (.55, .55, .54)); van(745, 0, 9.5, (.5, .5, .48)); cabin(962, 0, 6, (.30, .36, .33)); cabin(1012, 0, 7, (.42, .42, .40)); crowd(990, 1060, 0, 90); return
    far = lambda s, g: all(hyp(place(s, 0)[0] - a['x'], place(s, 0)[1] - a['z']) > a['len'] / 2 + g for a in S['stands']) and not any(abs(o['s'] - s) < 12 for o in S['over'] + S['posts'])
    for c in S['corners']:                                 # television, helpers and people at each bend, on its outside
        q = 0 if c['side'] else 1; m = (c['s0'] + c['s1']) / 2
        if inside(c['s1'] + 6) and far(c['s1'] + 6, 30): tower_tv(c['s1'] + 6, q)
        if inside(c['s1'] + 26) and far(c['s1'] + 26, 30): van(c['s1'] + 26, q, 8, [(.55, .55, .54), (.03, .08, .2), (.5, .5, .48)][c['i'] % 3])
        if inside(c['s0'] - 30) and far(c['s0'] - 30, 24): cabin(c['s0'] - 30, q, 7, [(.30, .36, .33), (.42, .42, .40), (.1, .16, .24)][c['i'] % 3])
        for a in np.arange(c['s0'] - 20, c['s1'] + 60, 20):
            if inside(a) and inside(a + 20) and far(a + 10, 34) and abs(a + 10 - c['s1'] - 16) > 24 and abs(a + 10 - c['s0'] + 30) > 14: crowd(a, a + 20, q, int(R.integers(14, 40)))
    s = A0 + 60
    while s < A1 - 30:                                     # and something now and then beside the straights
        if all(abs(s - (c['s0'] + c['s1']) / 2) > 130 for c in S['corners']) and far(s, 40) and K: q = int(R.integers(0, 2)); (van(s, q, 9, (.5, .5, .48)) if R.random() < .5 else cabin(s, q, 8, (.42, .42, .40))) if R.random() < .6 else crowd(s - 12, s + 12, q, 26)
        s += 95
things()

# ---------- light ----------
s = fresh(96); L_SUN = sun(); L_SKY = sky(); s.world.cycles.sampling_method = 'MANUAL'
def vcol(name, rough=.7): return mat(name, rough=rough, attr='col')
VC = vcol('set')
with bpy.data.libraries.load(os.path.join(WORK, 'trees.blend')) as (src, dst): dst.objects = list(src.objects)
TREE = {o.name: o.data for o in dst.objects}; KIND = [['oak', 'maple', 'thorn', 'oak'], ['lime', 'poplar', 'birch', 'lime']]; TH = {k['name']: k['tall'] for k in json.load(open(os.path.join(WORK, 'trees.json')))}
for i, q in enumerate(S['trees']):
    k = KIND[q['kind']][int(q['c'] * 3.999)]
    for w in ('_wood', '_leaf'): o = bpy.data.objects.new('t%d%s' % (i, w), TREE[k + w]); s.collection.objects.link(o); o.location = to_b((q['x'], q['y'] - .1, q['z'])); z = q['h'] / TH[k] * 1.12; o.scale = (z, z, z)
# ground: the real colours for bounced light, white for the camera
ALB = np.array([(.085, .085, .088), (.3, .12, .11), (.055, .075, .025), (.34, .27, .18)]); jj, ii = np.mgrid[0:G['nz'], 0:G['nx']]; gv = to_b(np.stack([G['x0'] + ii * G['step'], HG, G['z0'] + jj * G['step']], -1).reshape(-1, 3)); q = (jj * G['nx'] + ii)[:-1, :-1].ravel(); gf = np.stack([q, q + G['nx'], q + G['nx'] + 1, q + 1], 1)
gm = mat('ground', attr='col', rough=.95); land = mesh('land', gv, gf, gm, True, ALB[KG.ravel()])
OB = {}; LAMPS = []
def bmesh_of(key, b):
    p = np.array(b.p); f = np.array(b.f); c = p[f].mean(1)[:, None]; v = p[f]; d = np.linalg.norm(v - c, axis=2, keepdims=True); w = v + (c - v) * np.minimum(.12, .03 / np.maximum(d, 1e-6)); n = np.cross(v[:, 2] - v[:, 0], v[:, 3] - v[:, 1]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]; w += n[:, None] * .002
    q = np.zeros_like(p); q[f.ravel()] = w.reshape(-1, 3); return q, n
N_OF = {}
for key, b in BAGS.items():
    q, fn = bmesh_of(key, b)
    if key[0] == 'net' or not b.f: continue                 # nets throw next to no shade
    o = mesh('%s%d' % key, to_b(q), b.f, VC, False, np.array(b.c)); OB[key] = o; N_OF[key] = np.repeat(fn, 4, 0)
# people and tyres: a small upright card for each, to learn how much light reaches it
def cards(name, c, f, w, h0, h1, off, col):
    t = np.stack([-f[:, 2], 0 * f[:, 0], f[:, 0]], 1); v = np.stack([c + UP * h - t * x * w + f * off for x, h in ((-1, h0), (1, h0), (1, h1), (-1, h1))], 1).reshape(-1, 3); return mesh(name, to_b(v), np.arange(len(v)).reshape(-1, 4), mat(name, col))
sp = np.array([q[0] for q in SEATS]).reshape(-1, 3); sf = np.array([q[1] for q in SEATS]).reshape(-1, 3); up = np.array([q[3] for q in SEATS]); PEO = cards('people', sp + UP * (.45 * up[:, None]), sf, .16, .6, 1.05, .28, (.25, .2, .18)) if len(SEATS) else None
if TYRES:
    prof = [(.0, .204), (.23, .204), (.318, .14), (.318, .07), (.23, 0)]; an = np.linspace(0, 2 * math.pi, 13)[:-1]; tv = np.array([(r * math.cos(x), r * math.sin(x), h) for r, h in prof for x in an]); tf = np.array([(i * 12 + j, i * 12 + (j + 1) % 12, i * 12 + 12 + (j + 1) % 12, i * 12 + 12 + j) for i in range(4) for j in range(12)])
    TM = [mesh('tyre%d' % i, tv, tf, mat('tyre%d' % i, c, .8), True, link=False).data for i, c in enumerate((WHITE, RED, (.03, .03, .03)))]; TO = []
    for i, (c, f, z, col) in enumerate(TYRES): o = bpy.data.objects.new('y%d' % i, TM[2 if max(col) < .06 else 1 if col[0] > col[1] * 3 else 0]); o.location = to_b(c); s.collection.objects.link(o); TO.append(o)
    tp = np.array([q[0] for q in TYRES]); tn = np.array([q[1] for q in TYRES]); black = np.array([max(q[3]) < .06 for q in TYRES]); TYC = cards('tycards', tp, tn, .1, .05, .16, .335, (.3, .3, .3))
for c, t, f in bpy_lamps:                                  # strip lights in the garages
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy = 12, .5, 150; o = bpy.data.objects.new('l', l); o.location = to_b(c); o.rotation_euler = (0, 0, math.atan2(*to_b(t)[[1, 0]])); s.collection.objects.link(o); LAMPS.append(l)
print('SET', {k: len(b.f) for k, b in BAGS.items()}, 'people', len(SEATS), flush=True)

def lamps(on):
    for l in LAMPS: l.energy = 150 * on
if 'set' in STEP:
    def bake(objs, name, filt, samples):
        s.cycles.samples = samples; s.cycles.use_denoising = False; bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            a = o.data.color_attributes.get(name) or o.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a; o.data.color_attributes.render_color_index = o.data.color_attributes.find('col') if 'col' in o.data.color_attributes else 0; o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.bake(type='DIFFUSE', pass_filter=filt, target='VERTEX_COLORS', use_clear=True)
        out = []
        for o in objs: d = np.zeros(len(o.data.vertices) * 4, np.float32); o.data.color_attributes[name].data.foreach_get('color', d); out.append(d.reshape(-1, 4)[:, :3])
        return out
    keys = list(OB); objs = [OB[k] for k in keys] + ([PEO] if PEO else []) + ([TYC] if TYRES else [])
    bg = L_SKY; bg.inputs[1].default_value = 0; lamps(0); sunp = bake(objs, 'sunlight', {'DIRECT'}, 48); bg.inputs[1].default_value = 1; lamps(1); allp = bake(objs, 'alllight', {'DIRECT', 'INDIRECT'}, 192); print('BAKED', flush=True)
    SG = np.array(SUN); lum = np.array([.2126, .7152, .0722]); SC = E_SUN * np.array([1, .93, .82]) @ lum / math.pi
    def light(i, n, sharp=True):
        a, b = sunp[i], allp[i]; c = np.maximum(n @ SG, 0); vis = np.where(c > .06, (b * 0 + a) @ lum / (SC * np.maximum(c, .06)), 1); amb = np.maximum(b - a, 0); return np.clip(vis, 0, 1), np.sqrt(np.clip(amb / .6, 0, 1))
    out = {}
    def smooth4(v, f):                                      # takes the grain out: each corner looks a little at the rest of its face
        m = v[f].mean(1, keepdims=True); q = v.copy(); q[f.ravel()] = (v[f] * .7 + m * .3).reshape(-1, *v.shape[1:]); return q
    for i, k in enumerate(keys):
        b = BAGS[k]; f = np.array(b.f); vis, amb = light(i, N_OF[k]); amb = smooth4(amb, f); tri = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]], 1).reshape(-1, 3); e = dict(POSITION=np.array(b.p), NORMAL=np.array(b.n), index=tri, _col=np.concatenate([np.sqrt(np.clip(np.array(b.c), 0, 1)) * 255, np.array(b.m)[:, :1] * 255], 1).round().astype(np.uint8), _lit=np.concatenate([amb * 255, vis[:, None] * 255], 1).round().astype(np.uint8), _met=(np.array(b.m)[:, 1] * 255).round().astype(np.uint8)[:, None].repeat(4, 1))
        if k[0] == 'print': e['TEXCOORD_0'] = (np.array(b.u) * 65535).round().astype(np.uint16); e['_met'][:, 1] = b.k; 
        e['extras'] = dict(kind=k[0]); out['%s%d' % k] = e
    for k, b in BAGS.items():
        if k[0] == 'net': f = np.array(b.f); out['net%d' % k[1]] = dict(POSITION=np.array(b.p), NORMAL=np.array(b.n), index=np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]], 1).reshape(-1, 3), TEXCOORD_0=np.array(b.u, np.float32), extras=dict(kind='net'))
    n0 = len(keys)
    def points(f):                                         # the light on each card
        global n0; vis, amb = light(n0, np.repeat(f, 4, 0)); n0 += 1; return np.concatenate([amb.reshape(-1, 4, 3).mean(1) * 255, vis.reshape(-1, 4).mean(1)[:, None] * 255], 1).round().astype(np.uint8)
    if PEO: out['seats'] = dict(POSITION=sp, _way=np.stack([np.arctan2(sf[:, 0], sf[:, 2]) / 2 / math.pi % 1 * 65535, up], 1).round().astype(np.uint16), _lit=points(sf), extras=dict(kind='seats'))
    if TYRES: out['tyres'] = dict(POSITION=tp, _way=np.stack([np.arctan2(tn[:, 0], tn[:, 2]) / 2 / math.pi % 1 * 65535, np.array([q[2] for q in TYRES]) * 10000], 1).round().astype(np.uint16), _col=np.concatenate([np.sqrt(np.clip(np.array([q[3] for q in TYRES]), 0, 1)) * 255, 0 * tp[:, :1]], 1).round().astype(np.uint8), _lit=points(tn), extras=dict(kind='tyres'))
    # weld what is the same, so the file is small
    for k, e in out.items():
        if 'index' not in e: continue
        cols = [np.round(e['POSITION'] * 400).astype(np.int64), np.round(e['NORMAL'] * 100).astype(np.int64)] + [(e[c].astype(np.int64) // (6 if c == '_lit' else 1)) for c in ('_col', '_lit', '_met') if c in e] + ([np.round(e['TEXCOORD_0'].astype(float) * 1).astype(np.int64)] if 'TEXCOORD_0' in e else [])
        _, first, inv = np.unique(np.concatenate(cols, 1), axis=0, return_index=True, return_inverse=True); order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); first = first[order]; e['index'] = rank[inv.ravel()][e['index']]
        for c in list(e):
            if c not in ('index', 'extras'): e[c] = e[c][first]
    pack(os.path.join(DATA, 's%02d.bin.gz' % K), out)

if 'ground' in STEP:
    for o in ([PEO] if PEO else []) + ([TYC] if TYRES else []): o.hide_render = True
    x0, z0, x1, z1 = S['rect']; px = max(.16, max(x1 - x0, z1 - z0) / 3072); W, H = round((x1 - x0) / px), round((z1 - z0) / px); s.render.resolution_x, s.render.resolution_y = W, H; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(x1 - x0, z1 - z0); cam.location = to_b(((x0 + x1) / 2, 200, (z0 + z1) / 2)); cam.data.clip_end = 400
    for o in s.objects:
        if o.type == 'MESH' and o is not land: o.visible_camera = False
    n = gm.node_tree.nodes; k = gm.node_tree.links; b = n.get('Principled BSDF'); col = b.inputs['Base Color'].links[0].from_socket; out = n.get('Material Output'); d = n.new('ShaderNodeBsdfDiffuse'); lp = n.new('ShaderNodeLightPath'); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; k.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); k.new(col, mx.inputs[6]); mx.inputs[7].default_value = (1, 1, 1, 1); k.new(mx.outputs[2], d.inputs[0]); k.new(d.outputs[0], out.inputs[0])
    s.cycles.use_denoising = True; s.cycles.samples = 64; lamps(0); L_SKY.inputs[1].default_value = 0; bounce = s.cycles.max_bounces; s.cycles.max_bounces = 0; a = render(os.path.join(WORK, 'sun.exr'))[..., :3]; lamps(1); L_SKY.inputs[1].default_value = 1; s.cycles.max_bounces = bounce; s.cycles.samples = 128; b = render(os.path.join(WORK, 'all.exr'))[..., :3]
    lum = np.array([.2126, .7152, .0722]); full = E_SUN * np.array([1, .93, .82]) @ lum / math.pi * SUN[1]; np.savez(os.path.join(WORK, 'ground-%02d.npz' % K), sun=np.clip(a @ lum / full, 0, 1).astype(np.float16), sky=np.maximum(b - a, 0).astype(np.float16), rect=S['rect']); print('GROUND', np.median(a, (0, 1)), np.median(b - a, (0, 1)), flush=True)
