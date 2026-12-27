"""Grows the trees and photographs each from eight sides under the game's sun and sky. Writes work/trees.blend (for the baked shadows) and work/trees.npy.
Blender --background --python trees.py -- <work folder>
A tree is grown by letting branches reach for points spread in a crown made of several lumps, then every twig gets a bunch of leaves."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils import Vector
VIEWS, W, H = 8, 384, 448
# shape: height 1, crown lumps (x, y, height, radius across, radius up); leaf colour; how far up the crown starts
KINDS = [
  dict(name='oak', h=13, seed=3, lumps=12, r=.46, y0=.13, cy=.54, ry=.44, leaf=(.070, .102, .022), n=130000, size=.12, droop=.25, trunk=1.9),
  dict(name='maple', h=13, seed=11, lumps=11, r=.36, y0=.10, cy=.53, ry=.45, leaf=(.098, .132, .026), n=120000, size=.12, droop=.3, trunk=1.6),
  dict(name='thorn', h=9, seed=23, lumps=11, r=.47, y0=.03, cy=.49, ry=.49, leaf=(.060, .088, .026), n=105000, size=.095, droop=.2, trunk=1.5),
  dict(name='lime', h=16, seed=31, lumps=13, r=.24, y0=.09, cy=.53, ry=.46, leaf=(.078, .114, .024), n=130000, size=.12, droop=.3, trunk=1.6),
  dict(name='poplar', h=18, seed=47, lumps=14, r=.15, y0=.05, cy=.52, ry=.48, leaf=(.086, .115, .034), n=120000, size=.11, droop=.0, trunk=1.5),
  dict(name='birch', h=14, seed=59, lumps=11, r=.24, y0=.10, cy=.55, ry=.45, leaf=(.108, .140, .034), n=90000, size=.09, droop=.9, bark=(.5, .47, .42), trunk=1.2) ]

def grow(k):
    R = np.random.default_rng(k['seed']); h = k['h']; lum = []
    for i in range(k['lumps']):                           # lumps wind around the crown
        a = i * 2.4 + R.random() * .8; t = (i + .5) / k['lumps']; y = k['cy'] + k['ry'] * (t * 2 - 1) * .62; q = math.sqrt(max(.05, 1 - ((y - k['cy']) / k['ry']) ** 2)); d = k['r'] * q * (.45 + .35 * R.random()); lum.append((math.cos(a) * d, math.sin(a) * d, y, k['r'] * (.34 + .30 * R.random()), k['ry'] * (.20 + .16 * R.random())))
    lum.append((0, 0, k['cy'] + k['ry'] * .55, k['r'] * .5, k['ry'] * .42)); lum = np.array(lum)
    n = 1900; i = R.integers(0, len(lum), n); u = R.normal(size=(n, 3)); u /= np.linalg.norm(u, axis=1)[:, None]; u *= (R.random(n) ** .38)[:, None]; P = lum[i, :3] + u * lum[i][:, [3, 3, 4]]; P = P[P[:, 2] > k['y0']] * h
    # branches: start from the trunk, always reach for the nearest free points
    step = h * .028; pts = [np.array([0, 0, 0.])]; par = [-1]; top = h * (k['y0'] + .12)
    while pts[-1][2] < top: p = pts[-1] + np.array([R.normal() * .12, R.normal() * .12, 1]) * step; par.append(len(pts) - 1); pts.append(p)
    if k['name'] in ('poplar', 'lime', 'birch'):
        while pts[-1][2] < h * .86: p = pts[-1] + np.array([R.normal() * .16, R.normal() * .16, 1]) * step; par.append(len(pts) - 1); pts.append(p)
    A = P.copy()
    for it in range(150):
        if len(A) < 8: break
        Q = np.array(pts); d = ((A[:, None] - Q[None]) ** 2).sum(-1); j = d.argmin(1); m = d[np.arange(len(A)), j]; keep = m > (step * 1.7) ** 2; new = {}
        for a, b, z in zip(A, j, m):
            if z < (h * .5) ** 2: v = (a - Q[b]); new.setdefault(b, []).append(v / np.linalg.norm(v))
        if not new: break
        for b, l in new.items():
            v = np.mean(l, 0) + R.normal(size=3) * .22 + np.array([0, 0, .10]); v /= np.linalg.norm(v); pts.append(Q[b] + v * step); par.append(int(b))
        A = A[keep]
    Q = np.array(pts); par = np.array(par); kids = np.zeros(len(Q), int); w = np.zeros(len(Q))
    for i in range(len(Q) - 1, 0, -1): w[i] = max(w[i], 1); w[par[i]] += w[i]; kids[par[i]] += 1
    rad = .010 * h / 13 * w ** .46 * 1.35 * (1 + (k['trunk'] - 1) * np.clip(np.log(np.maximum(w, 1)) / np.log(max(w[1], 2)), 0, 1) ** 3); rad[:4] *= [1.6, 1.3, 1.12, 1.04]
    v = []; f = []; seg = 7
    for i in range(1, len(Q)):
        p = par[i]; a, b = Q[p], Q[i]; t = b - a; t /= np.linalg.norm(t); x = np.cross(t, [0.3, .9, .2]); x /= np.linalg.norm(x); y = np.cross(t, x); o = len(v); ra = min(rad[p], rad[i] * 1.5)
        for c, r in ((a, ra), (b, rad[i])):
            for s in range(seg): q = s / seg * 2 * math.pi; v.append(c + (x * math.cos(q) + y * math.sin(q)) * r)
        f += [(o + s, o + (s + 1) % seg, o + seg + (s + 1) % seg, o + seg + s) for s in range(seg)]
    wood = (np.array(v), f)
    # leaves: bunches on the thin ends
    ends = np.where(w <= 3)[0]; ends = ends[Q[ends][:, 2] > h * k['y0'] * .9]; n = k['n']; e = R.choice(ends, n); u = np.clip(R.normal(size=(n, 3)), -1.35, 1.35) * np.array([1, 1, .62]) * h * .021 * (1.25 if k['name'] == 'oak' else 1); c = Q[e] + u; c[:, 2] -= k['droop'] * (np.minimum(1.6, np.abs(R.normal(size=n))) * h * .022)
    ctr = np.array([0, 0, h * k['cy']]); out = c - ctr; out /= np.linalg.norm(out, axis=1)[:, None]; nn = out * .55 + np.array([0, 0, .7]) + R.normal(size=(n, 3)) * .55; nn /= np.linalg.norm(nn, axis=1)[:, None]; x = np.cross(nn, R.normal(size=(n, 3))); x /= np.linalg.norm(x, axis=1)[:, None]; y = np.cross(nn, x); s = k['size'] * (.7 + .6 * R.random(n))[:, None]
    V = np.stack([c - y * s * .55, c + x * s * .30 + nn * s * .06, c + y * s * .55, c - x * s * .30 + nn * s * .06], 1).reshape(-1, 3); F = np.arange(n * 4).reshape(n, 4)
    tone = np.repeat((.75 + .5 * R.random(n)) * (1 + .22 * np.sin(e * 1.7)), 4)[:, None] * np.array(k['leaf']); tone[:, 0] *= np.repeat(.85 + .4 * R.random(n), 4); return wood, V, F, tone

s = fresh(samples=48); sun(); sky()
leaf = bpy.data.materials.new('leaf'); leaf.use_nodes = True; n = leaf.node_tree.nodes; l = leaf.node_tree.links; n.clear(); o = n.new('ShaderNodeOutputMaterial'); a = n.new('ShaderNodeVertexColor'); a.layer_name = 'col'; d = n.new('ShaderNodeBsdfDiffuse'); t = n.new('ShaderNodeBsdfTranslucent'); g = n.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = .45; m = n.new('ShaderNodeMixShader'); m.inputs[0].default_value = .40; m2 = n.new('ShaderNodeMixShader'); m2.inputs[0].default_value = .05
bright = n.new('ShaderNodeVectorMath'); bright.operation = 'MULTIPLY'; bright.inputs[1].default_value = (1.35, 1.5, .55); l.new(a.outputs[0], d.inputs[0]); l.new(a.outputs[0], bright.inputs[0]); l.new(bright.outputs[0], t.inputs[0]); l.new(d.outputs[0], m.inputs[1]); l.new(t.outputs[0], m.inputs[2]); l.new(m.outputs[0], m2.inputs[1]); l.new(g.outputs[0], m2.inputs[2]); l.new(m2.outputs[0], o.inputs[0])
lawn = mesh('lawn', [(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [(0, 1, 2, 3)], mat('lawn', (.055, .075, .025), .9)); lawn.visible_camera = False
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = W, H
only = os.environ.get('ONLY'); sheet = np.zeros((len(KINDS) * H, VIEWS * W, 4), np.float32); made = []; info = []
for i, k in enumerate(KINDS):
    if only and k['name'] != only: continue
    wood, V, F, tone = grow(k); bark = mat('bark' + k['name'], k.get('bark', (.085, .065, .048)), .95); a = mesh(k['name'] + '_wood', *wood, bark, True); b = mesh(k['name'] + '_leaf', V, F, leaf, False, tone); made += [a, b]
    lo, hi = V.min(0), V.max(0); r = max(np.abs(V[:, :2]).max(), .5) * 1.04; tall = hi[2] * 1.03; scale = max(tall, 2 * r * H / W); info.append(dict(name=k['name'], tall=float(tall), half=float(r), frame=float(scale))); cam.data.ortho_scale = max(scale, scale * W / H)    # frame: metres from bottom to top of the picture
    for q in range(VIEWS):
        az = q / VIEWS * 2 * math.pi; el = math.radians(5); D = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el))); c = Vector((0, 0, scale / 2 - .05)); cam.location = c + D * 60; cam.rotation_euler = (-D).to_track_quat('-Z', 'Y').to_euler()     # view q: camera stands at azimuth q * 45 degrees from the tree (0 north, clockwise)
        sheet[i * H:(i + 1) * H, q * W:(q + 1) * W] = render(os.path.join(WORK, 'tree.exr'))
    a.hide_render = b.hide_render = True; print('TREE', k['name'], len(F), 'leaves', len(wood[1]), 'branch pieces', flush=True)
np.save(os.path.join(WORK, 'trees.npy'), sheet); json.dump(info, open(os.path.join(WORK, 'trees.json'), 'w'))
for o in made: o.hide_render = False
bpy.data.libraries.write(os.path.join(WORK, 'trees.blend'), set(made), compress=True)
