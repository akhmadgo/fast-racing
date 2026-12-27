"""Builds what stands beside one part of the lap and bakes its light. Reads work/scene.json (export.cjs) and work/trees.blend (trees.py).
Blender --background --python corner.py -- <work folder>      parts of the job: STEP=set,ground (both by default)
Writes data/circuit/fine/corner.glb.gz: solid (steel, tyres, stands ...), print (boards), net (fences), seats (places for people); and work/ground-*.npy, the light on the ground."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
S = json.load(open(os.path.join(WORK, 'scene.json'))); G = S['grid']; HG = np.array(G['h']).reshape(G['nz'], G['nx']); KG = np.array(G['kind']).reshape(G['nz'], G['nx']); A0, A1 = S['range']; R = np.random.default_rng(5); STEP = os.environ.get('STEP', 'set,ground').split(',')
ROW = np.array(S['rows']); hyp = math.hypot

def ground(x, z):
    u = (x - G['x0']) / G['step']; v = (z - G['z0']) / G['step']; i = min(max(int(u), 0), G['nx'] - 2); j = min(max(int(v), 0), G['nz'] - 2); f = u - i; g = v - j; return (HG[j, i] * (1 - f) + HG[j, i + 1] * f) * (1 - g) + (HG[j + 1, i] * (1 - f) + HG[j + 1, i + 1] * f) * g
def at(s, k): q = min(max(s - A0, 0), len(ROW) - 1.001); i = int(q); return ROW[i, k] * (1 - q + i) + ROW[i + 1, k] * (q - i)
def place(s, d): tx, tz = at(s, 3), at(s, 4); l = hyp(tx, tz); tx /= l; tz /= l; return at(s, 1) - tz * d, at(s, 2) + tx * d, tx, tz
def edge(s, q): return at(s, 5) + at(s, 6 + 5 * q)

# ---------- a bag of quads ----------
KEYS = ['ad%d' % i for i in range(8)] + ['b150', 'b100', 'b50', 'chevR', 'chevL', 'white'] + ['n%d' % i for i in range(15)]
hexc = lambda v: tuple((lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)((v >> s & 255) / 255) for s in (16, 8, 0))
class Bag:
    def __init__(b): b.p = []; b.n = []; b.c = []; b.m = []; b.u = []; b.k = []; b.f = []
    def quad(b, a, q, r, s, col, rm=(.6, 0), nor=None, uv=None, key=0):      # corners counter-clockwise from outside
        P = np.array([a, q, r, s], float); n = np.cross(P[2] - P[0], P[3] - P[1]); n = n / (np.linalg.norm(n) or 1); i = len(b.p); b.p += list(P); b.n += list(nor) if nor is not None else [n] * 4; b.c += [col] * 4 if not isinstance(col, list) else col; b.m += [rm] * 4; b.u += uv or [(0, 0)] * 4; b.k += [key] * 4; b.f.append((i, i + 1, i + 2, i + 3))
    def box(b, c, ax, ay, az, hx, h, hz, col, rm=(.6, 0), skip='', seg=1):    # c: middle of the bottom; ax, ay, az unit vectors; half length, height, half depth
        c, ax, ay, az = (np.asarray(v, float) for v in (c, ax, ay, az)); f = lambda i, j, k: c + ax * hx * i + ay * h * j + az * hz * k
        for t in range(seg):
            l, r = -1 + 2 * t / seg, -1 + 2 * (t + 1) / seg
            if 'n' not in skip: b.quad(f(l, 0, 1), f(r, 0, 1), f(r, 1, 1), f(l, 1, 1), col, rm)
            if 's' not in skip: b.quad(f(r, 0, -1), f(l, 0, -1), f(l, 1, -1), f(r, 1, -1), col, rm)
            if 't' not in skip: b.quad(f(l, 1, 1), f(r, 1, 1), f(r, 1, -1), f(l, 1, -1), col, rm)
            if 'u' not in skip: b.quad(f(l, 0, -1), f(r, 0, -1), f(r, 0, 1), f(l, 0, 1), col, rm)
        if 'e' not in skip: b.quad(f(1, 0, 1), f(1, 0, -1), f(1, 1, -1), f(1, 1, 1), col, rm)
        if 'w' not in skip: b.quad(f(-1, 0, -1), f(-1, 0, 1), f(-1, 1, 1), f(-1, 1, -1), col, rm)
    def rod(b, a, q, r, col, rm=(.4, .8), seg=6):
        a, q = np.asarray(a, float), np.asarray(q, float); t = q - a; t /= np.linalg.norm(t); x = np.cross(t, (.31, .9, .2)); x /= np.linalg.norm(x); y = np.cross(t, x)
        for i in range(seg):
            m, o = i / seg * 2 * math.pi, (i + 1) / seg * 2 * math.pi; u, v = x * math.cos(m) + y * math.sin(m), x * math.cos(o) + y * math.sin(o); b.quad(a + u * r, a + v * r, q + v * r, q + u * r, col, rm, [u, v, v, u])
BAGS = {}
def bag(kind, s): return BAGS.setdefault((kind, int(max(0, s - A0) // 110)), Bag())
UP = np.array([0, 1, 0.]); ZINC = (.33, .35, .36); ZRM = (.42, .85); POST = (.24, .255, .265); WHITE = (.62, .62, .60); BLACK = (.02, .02, .022); RED = (.46, .022, .016); CONC = (.42, .40, .36)

# ---------- barriers ----------
WP = [(0, -.155), (.012, -.15), (.028, -.125), (.078, -.095), (.084, -.075), (.078, -.055), (.024, -.022), (.018, 0), (.024, .022), (.078, .055), (.084, .075), (.078, .095), (.028, .125), (.012, .15), (0, .155)]        # the two-wave steel rail: out from the wall, up
WN = []
for i in range(len(WP)): a, b = WP[max(i - 1, 0)], WP[min(i + 1, len(WP) - 1)]; t = (b[0] - a[0], b[1] - a[1]); l = hyp(*t); WN.append((t[1] / l, -t[0] / l))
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
def tyres(p, q, side):                                     # stacks of five, two rows deep, bolted together, faces painted in groups; a belt runs along the top
    a, b = np.array([p['x'], p['y'], p['z']]), np.array([q['x'], q['y'], q['z']]); t = b - a; L = np.linalg.norm(t); t /= L; f = np.cross(t, UP) * (1 if side == 0 else -1); f[1] = 0; f /= np.linalg.norm(f); m = max(1, round(L / .63)); B = bag('solid', p['s'])
    prof = [(.23, .006), (.300, .022), (.318, .070), (.318, .140), (.300, .188), (.23, .204)]; nr = [(-.2, -1), (.70, -.71), (.98, -.18), (.98, .18), (.70, .71), (-.2, 1)]
    for j in range(m):
        for row in (0, 1):
            c0 = a + t * (L * (j + .5) / m) - f * (.16 + row * .6); tyres.run += row == 0; paint = (WHITE, RED)[(tyres.run // 6) % 2] if row == 0 else (.028, .028, .03)
            for k in range(5):
                c = c0 + UP * (k * .207 - .02) + t * R.normal() * .012 + f * (R.normal() * .012 - .01); sc = 1 + R.normal() * .02; seg = 7 if row == 0 else 5; w0 = R.random() * .3; dirt = .72 + .28 * R.random() - .1 * (k == 0)
                an = [(-1.75 + 3.5 * i / seg) for i in range(seg + 1)]
                for i in range(seg):
                    u = [f * math.cos(x) + t * math.sin(x) for x in (an[i], an[i + 1])]
                    for z in range(len(prof) - 1):
                        if row == 1 and (k < 4 or z < 2): continue
                        (r0, h0), (r1, h1) = prof[z], prof[z + 1]; tread = 1 <= z <= 3; col = tuple(v * dirt for v in paint) if tread else (.026, .026, .028); v = [c + u[0] * r0 * sc + UP * h0, c + u[1] * r0 * sc + UP * h0, c + u[1] * r1 * sc + UP * h1, c + u[0] * r1 * sc + UP * h1]; n = [u[0] * nr[z][0] + UP * nr[z][1], u[1] * nr[z][0] + UP * nr[z][1], u[1] * nr[z + 1][0] + UP * nr[z + 1][1], u[0] * nr[z + 1][0] + UP * nr[z + 1][1]]
                        if np.dot(np.cross(v[1] - v[0], v[3] - v[0]), u[0] * nr[z][0] + UP * nr[z][1]) < 0: v = v[::-1]; n = n[::-1]
                        B.quad(*v, col, (.62 if tread and row == 0 else .85, 0), n)
            if row == 0: B.box(c0 + UP * 1.02, t, UP, f, .31, .012, .11, (.03, .03, .032), (.8, 0), 'u')
    c = (a + b) / 2 - f * 1.12; B.box(c - UP * .3, t, UP, f, L / 2 + .02, 1.55, .05, CONC, (.85, 0), 'uew')      # concrete behind
tyres.run = 0
for side, l in enumerate(S['walls']):
    for p, q in zip(l, l[1:]):
        if q['s'] - p['s'] > 6 or q['s'] - p['s'] < 0: continue
        if p['kind'] == 'tyres': tyres(p, q, side)
        else: rail(p, q, side)

# ---------- printed boards on the rails ----------
def on_wall(s, side, off, up=0):
    sd = 1 if side else -1; x, z, tx, tz = place(s, sd * (edge(s, side) - off)); return np.array([x, ground(x, z) + up, z]), np.array([tx, 0, tz]), np.array([-tz * -sd, 0, tx * -sd])
def panel(s, p, t, f, hw, h, key, lean=0, thick=.03, frame=True):             # a sheet of printed metal on a frame, facing f
    rt = np.array([f[2], 0, -f[0]]); up = UP * math.cos(lean) - f * math.sin(lean); P = lambda u, v, o=0: p + rt * hw * u + up * h * v + f * o; n = f * math.cos(lean) + UP * math.sin(lean); B = bag('print', s)
    for i in range(3): u0, u1 = -1 + 2 * i / 3, -1 + 2 * (i + 1) / 3; B.quad(P(u0, 0), P(u1, 0), P(u1, 1), P(u0, 1), (.85, .85, .85), (.38, 0), [n] * 4, [((u0 + 1) / 2, 0), ((u1 + 1) / 2, 0), ((u1 + 1) / 2, 1), ((u0 + 1) / 2, 1)], KEYS.index(key))
    if frame: bag('solid', s).box(P(0, 0) - f * (thick + .004), rt, up, n, hw, h, thick, (.2, .21, .215), (.5, .6), 'n')
def ad(g, side): return 'ad%d' % ((0, 5, 4, 1, 6, 2, 7, 3)[(g + side * 3) % 8])
for side in (0, 1):
    s = A0 + 2
    while s < A1 - 8:
        kind = min(S['walls'][side], key=lambda w: abs(w['s'] - s))['kind']; g = int(s // 74)
        if kind == 'rail' and ((g * 7 + side * 4) % 9) < 5 and s % 74 < 66:
            p, t, f = on_wall(s + 1.5, side, .165, .16); panel(s, p, t, f, 1.47, .84, ad(int(s // 9), side), .035 + .01 * R.random())
        s += 3.0

# ---------- signs ----------
def sign(s, side, back, key, hw, h, y0, face=None):
    sd = 1 if side else -1; x, z, tx, tz = place(s, sd * (edge(s, side) + back)); y = ground(x, z); t = np.array([tx, 0, tz]); f = -t if face is None else face; rt = np.array([f[2], 0, -f[0]]); p = np.array([x, y + y0, z]); panel(s, p, t, f, hw, h, key, 0, .02); B = bag('solid', s)
    for e in (-.7, .7): B.rod(np.array([x, y - .3, z]) + rt * hw * e - f * .07, p + rt * hw * e - f * .07 + UP * h * .92, .032, POST, (.5, .7), 6)
for i, c in enumerate(S['corners']):
    for v in (150, 100, 50):
        s = c['s0'] - v
        if i in (1, 2) and A0 < s < A1 and not (i == 2 and s < S['corners'][1]['s1'] + 5):
            for side in (0, 1): sign(s, side, .55, 'b%d' % v, .95, 1.45, 1.25)
    q = 0 if c['side'] else 1; l = c['s1'] - c['s0']
    if i == 1:
        for j in range(6):
            s = c['s0'] + 4 + (l * .75 - 4) * j / 5; sd = 1 if q else -1; x, z, _, _ = place(s, sd * (edge(s, q) + 1.6)); X, Z, _, _ = place(max(c['s0'] - 30, s - 60), 0); f = np.array([X - x, 0, Z - z]); f /= np.linalg.norm(f); sign(s, q, 1.6, 'chevR' if c['side'] else 'chevL', 2.3, 3.3, 1.2, f)
        sign(c['s0'] - 14, q, 1, 'n%d' % i, 1.5, .56, 1.5)

# ---------- marshal posts ----------
for i in range(3, 6):
    s = 60 + 236 * i; q = i % 2
    if not A0 < s < A1: continue
    sd = 1 if q else -1; x, z, tx, tz = place(s, sd * (edge(s, q) + 2.1)); y = ground(x, z); t = np.array([tx, 0, tz]); f = np.array([tz * sd, 0, -tx * sd]) ; c = np.array([x, y, z]); B = bag('solid', s); OR = (.62, .16, .02)
    B.box(c - UP * .5, t, UP, f, 1.0, 1.4, .8, (.55, .55, .53), (.7, 0), 'u'); B.box(c + UP * .9, t, UP, f, 1.06, .08, .86, OR, (.5, 0))
    for a in (-1, 1):
        for b in (-1, 1): B.rod(c + t * a * .94 + f * b * .72 + UP * .9, c + t * a * .94 + f * b * .72 + UP * 2.35, .025, POST)
    B.box(c + UP * 2.32, t, UP, f, 1.2, .07, 1.0, OR, (.5, 0)); B.box(c + UP * .98 - f * .6, t, UP, f, .9, 1.3, .02, (.5, .5, .48), (.6, 0))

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
    f = np.array([a['fx'], 0, a['fz']]); t = np.array([a['tx'], 0, a['tz']]); o = np.array([a['x'], 0, a['z']]); L, rows = a['len'], a['rows']; s = a['s']; B = bag('solid', s); Y = a['y'] + 1.25; P = lambda u, v, y=0: o + t * u - f * v + UP * y; n = max(8, int(L / 2.2)); CL = (.40, .405, .40); ST = (.30, .31, .32); seat = [(.03, .085, .26), (.36, .03, .02), (.04, .2, .10), (.45, .24, .02)][int(s) % 4]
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
            if taken: SEATS.append((c + UP * (.0), f, s))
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
    if a['roof'] or L > 30: fence(max(A0, s - L / 2 - 8), min(A1, s + L / 2 + 8), 0 if a['i'] in (5, 6) else 1)
SEATS = []
for a in S['stands']: stand(a)

# ---------- things that stand around: a camera tower, a van, cabins, spare tyres ----------
def things():
    s = 948; x, z, tx, tz = place(s, -(edge(s, 0) + 5)); y = ground(x, z); t = np.array([tx, 0, tz]); f = np.array([-tz, 0, tx]); c = np.array([x, y, z]); B = bag('solid', s)      # television tower
    H = 5.2
    for a in (-1, 1):
        for b in (-1, 1): B.rod(c + t * a * 1.0 + f * b * 1.0 - UP * .3, c + t * a * 1.0 + f * b * 1.0 + UP * (H + 1), .035, ZINC)
    for k in range(4):
        h = .2 + k * 1.3
        for (a0, b0), (a1, b1) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))): p, q = c + t * a0 + f * b0, c + t * a1 + f * b1; B.rod(p + UP * h, q + UP * h, .025, ZINC, seg=5); B.rod(p + UP * h, q + UP * (h + 1.3), .02, ZINC, seg=4)
    B.box(c + UP * H, t, UP, f, 1.15, .06, 1.15, (.36, .28, .18), (.8, 0)); B.box(c + UP * (H + .06) + f * 1.1, t, UP, f, 1.12, .95, .02, (.05, .1, .2), (.5, 0)); B.box(c + UP * (H + 1.05) + f * .5, t, UP, f, .13, .26, .35, (.03, .03, .035), (.4, .2)); B.rod(c + UP * (H + 1.18) + f * .8, c + UP * (H + 1.18) + f * 1.35, .1, (.03, .03, .035), (.3, .3), 10); B.box(c + UP * (H + 2.0), t, UP, f, 1.3, .05, 1.3, (.55, .55, .53), (.6, 0))
    for s, d, col in ((985, 9, (.55, .55, .54)), (745, 9.5, (.5, .5, .48))):       # vans
        q = 0; x, z, tx, tz = place(s, -(edge(s, q) + d)); y = ground(x, z); t = np.array([tx, 0, tz]); f = np.array([-tz, 0, tx]); c = np.array([x, y, z]); B = bag('solid', s); g = (.02, .024, .03)
        B.box(c + UP * .35, t, UP, f, 2.6, .75, .98, col, (.3, 0), 'u'); B.box(c + UP * 1.1 - t * .5, t, UP, f, 2.1, 1.25, .93, col, (.3, 0), 'u'); B.box(c + UP * 1.12 + t * 1.2, t, UP, f, .75, .75, .9, g, (.1, 0), 'u'); B.box(c + UP * 1.35 + t * .1, t, UP, f, .45, .5, .945, g, (.1, 0), 'u')
        for a in (-1.7, 1.75):
            for b in (-1, 1): B.rod(c + t * a + f * b * .72 + UP * .34, c + t * a + f * b * 1.0 + UP * .34, .34, BLACK, (.8, 0), 14); B.rod(c + t * a + f * b * .99 + UP * .34, c + t * a + f * b * 1.005 + UP * .34, .2, (.4, .4, .4), (.4, .6), 10)
    for s, d in ((962, 6), (1012, 7)):                      # site cabins
        x, z, tx, tz = place(s, -(edge(s, 0) + d)); y = ground(x, z); t = np.array([tx, 0, tz]); f = np.array([-tz, 0, tx]); c = np.array([x, y, z]); B = bag('solid', s); B.box(c, t, UP, f, 3, 2.6, 1.2, (.30, .36, .33) if s < 1000 else (.42, .42, .40), (.6, 0), 'u', 4); B.box(c + UP * 2.6, t, UP, f, 3.06, .1, 1.26, (.2, .2, .2), (.7, 0))
        for u in (-1.7, .1): B.box(c + t * u + UP * 1.05, t, UP, f, .6, .9, 1.215, (.03, .04, .05), (.12, 0)); 
        B.box(c + t * 1.9 + UP * .1, t, UP, f, .45, 2.05, 1.22, (.18, .2, .22), (.5, 0))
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
OB = {}
def bmesh_of(key, b):
    p = np.array(b.p); f = np.array(b.f); c = p[f].mean(1)[:, None]; v = p[f]; d = np.linalg.norm(v - c, axis=2, keepdims=True); w = v + (c - v) * np.minimum(.12, .03 / np.maximum(d, 1e-6)); n = np.cross(v[:, 2] - v[:, 0], v[:, 3] - v[:, 1]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]; w += n[:, None] * .002
    q = np.zeros_like(p); q[f.ravel()] = w.reshape(-1, 3); return q, n
N_OF = {}
for key, b in BAGS.items():
    q, fn = bmesh_of(key, b)
    if key[0] == 'net': continue                            # nets throw next to no shade
    o = mesh('%s%d' % key, to_b(q), b.f, VC, False, np.array(b.c)); OB[key] = o; N_OF[key] = np.repeat(fn, 4, 0)
# people: a small upright card for each, to learn how much light reaches it
sp = np.array([c for c, f, _ in SEATS]); sf = np.array([f for c, f, _ in SEATS]); st = np.stack([-sf[:, 2], 0 * sf[:, 0], sf[:, 0]], 1)
cards = np.stack([sp + UP * h - st * x * .16 + sf * .28 for x, h in ((-1, .6), (1, .6), (1, 1.05), (-1, 1.05))], 1).reshape(-1, 3); PEO = mesh('people', to_b(cards), np.arange(len(cards)).reshape(-1, 4), mat('p', (.25, .2, .18)))
print('SET', {k: len(b.f) for k, b in BAGS.items()}, 'people', len(SEATS), flush=True)

if 'set' in STEP:
    def bake(objs, name, filt, samples):
        s.cycles.samples = samples; s.cycles.use_denoising = False; bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            a = o.data.color_attributes.get(name) or o.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a; o.data.color_attributes.render_color_index = o.data.color_attributes.find('col') if 'col' in o.data.color_attributes else 0; o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.bake(type='DIFFUSE', pass_filter=filt, target='VERTEX_COLORS', use_clear=True)
        out = []
        for o in objs: d = np.zeros(len(o.data.vertices) * 4, np.float32); o.data.color_attributes[name].data.foreach_get('color', d); out.append(d.reshape(-1, 4)[:, :3])
        return out
    keys = list(OB); objs = [OB[k] for k in keys] + [PEO]
    bg = L_SKY; bg.inputs[1].default_value = 0; sunp = bake(objs, 'sunlight', {'DIRECT'}, 48); bg.inputs[1].default_value = 1; allp = bake(objs, 'alllight', {'DIRECT', 'INDIRECT'}, 192); print('BAKED', flush=True)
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
    vis, amb = light(len(keys), np.repeat(sf, 4, 0)); vis = vis.reshape(-1, 4).mean(1); amb = amb.reshape(-1, 4, 3).mean(1)
    out['seats'] = dict(POSITION=sp, NORMAL=sf, index=np.zeros(3, int), _lit=np.concatenate([amb * 255, vis[:, None] * 255], 1).round().astype(np.uint8), extras=dict(kind='seats'))
    # weld what is the same, so the file is small
    for k, e in out.items():
        if k == 'seats': continue
        cols = [np.round(e['POSITION'] * 400).astype(np.int64), np.round(e['NORMAL'] * 100).astype(np.int64)] + [(e[c].astype(np.int64) // (6 if c == '_lit' else 1)) for c in ('_col', '_lit', '_met') if c in e] + ([np.round(e['TEXCOORD_0'].astype(float) * 1).astype(np.int64)] if 'TEXCOORD_0' in e else [])
        _, first, inv = np.unique(np.concatenate(cols, 1), axis=0, return_index=True, return_inverse=True); order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); first = first[order]; e['index'] = rank[inv.ravel()][e['index']]
        for c in list(e):
            if c not in ('index', 'extras'): e[c] = e[c][first]
    glb(os.path.join(DATA, 'corner.glb.gz'), out)

if 'ground' in STEP:
    PEO.hide_render = True; x0, z0, x1, z1 = S['rect']; W = 3072; H = round(W * (z1 - z0) / (x1 - x0)); s.render.resolution_x, s.render.resolution_y = W, H; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = x1 - x0; cam.location = to_b(((x0 + x1) / 2, 200, (z0 + z1) / 2)); cam.data.clip_end = 400
    for o in s.objects:
        if o.type == 'MESH' and o is not land: o.visible_camera = False
    n = gm.node_tree.nodes; k = gm.node_tree.links; b = n.get('Principled BSDF'); col = b.inputs['Base Color'].links[0].from_socket; out = n.get('Material Output'); d = n.new('ShaderNodeBsdfDiffuse'); lp = n.new('ShaderNodeLightPath'); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; k.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); k.new(col, mx.inputs[6]); mx.inputs[7].default_value = (1, 1, 1, 1); k.new(mx.outputs[2], d.inputs[0]); k.new(d.outputs[0], out.inputs[0])
    s.cycles.use_denoising = True; s.cycles.samples = 64; L_SKY.inputs[1].default_value = 0; bounce = s.cycles.max_bounces; s.cycles.max_bounces = 0; a = render(os.path.join(WORK, 'sun.exr'))[..., :3]; L_SKY.inputs[1].default_value = 1; s.cycles.max_bounces = bounce; s.cycles.samples = 128; b = render(os.path.join(WORK, 'all.exr'))[..., :3]
    lum = np.array([.2126, .7152, .0722]); full = E_SUN * np.array([1, .93, .82]) @ lum / math.pi * SUN[1]; np.save(os.path.join(WORK, 'ground-sun.npy'), np.clip(a @ lum / full, 0, 1).astype(np.float32)); np.save(os.path.join(WORK, 'ground-sky.npy'), np.maximum(b - a, 0).astype(np.float32)); json.dump(dict(rect=S['rect'], range=S['range'], open=np.median((b - a).reshape(-1, 3), 0).tolist()), open(os.path.join(DATA, 'corner.json'), 'w')); print('GROUND', np.median(a, (0, 1)), np.median(b - a, (0, 1)), flush=True)
