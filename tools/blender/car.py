"""The detailed single-seater. Takes the fine shapes from car-export.cjs, engraves panel gaps, quick fasteners, rivets and vents, rounds every edge, and bakes all of that
and the shade between the parts into two pictures. Writes data/car/car.glb.gz and work/car.npy (three normals and the shade; pack.py makes the picture).
Blender --background --python car.py -- <work folder>
The scene keeps the game's axes (y up, -z ahead): nothing here depends on which way is up except the ground plane."""
import bpy, sys, os, json, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from common import *
WORK = sys.argv[sys.argv.index('--') + 1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'car'); os.makedirs(OUT, exist_ok=True); N = 2048
B = np.fromfile(os.path.join(WORK, 'car.bin'), np.float32); J = json.load(open(os.path.join(WORK, 'car.json')))
def part(n): return {k: B[a:a + l].reshape(-1, w) if w > 1 else B[a:a + l].astype(np.int64) for k, (a, l, w) in J[n].items()}

# ---------- engraving: a height picture laid over the same three strips as the lettering (left side, right side, top) ----------
from_px = 4; PX = 2048 / 5.4 * from_px; Z0 = -2.95; H = np.ones((1010 * from_px, 2048 * from_px), np.float32); HX = 340 / .9 * from_px; TX = 330 / 1.44 * from_px
def stroke(fx, fy, pts, r, depth, soft=1.2):               # a groove r pixels to each side of the line
    for (a, b), (c, d) in zip(pts, pts[1:]):
        x0, y0, x1, y1 = fx(a), fy(b), fx(c), fy(d); m = int(r + 4); X0, X1 = int(min(x0, x1)) - m, int(max(x0, x1)) + m; Y0, Y1 = int(min(y0, y1)) - m, int(max(y0, y1)) + m; X0 = max(X0, 0); Y0 = max(Y0, 0); y, x = np.mgrid[Y0:Y1, X0:X1]; L = max((x1 - x0) ** 2 + (y1 - y0) ** 2, 1e-6); t = np.clip(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / L, 0, 1); d = np.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0)); h = 1 - depth * np.clip((r + soft - d) / soft, 0, 1); s = H[Y0:Y1, X0:X1]; np.minimum(s, h[:s.shape[0], :s.shape[1]], out=s)
def bolt(X, Y, sy=1, r=5.2):                               # a quarter-turn fastener: a ring, a head and a slot
    m = 9; x0, y0 = int(X), int(Y); s = H[y0 - m:y0 + m + 1, x0 - m:x0 + m + 1]
    if s.shape != (2 * m + 1, 2 * m + 1): return
    y, x = np.mgrid[-m:m + 1, -m:m + 1]; d = np.hypot(x, y / sy); h = np.ones_like(s); h -= .55 * np.clip(1.4 - np.abs(d - r), 0, 1); h -= .7 * ((np.abs(x * .8 + y * .6) < 1.1) & (d < r * .7)); np.minimum(s, h, out=s)
SIDE = [[(-1.362, .1), (-1.362, .7)], [(-.62, .3), (-.62, .66)], [(-.62, .52), (.56, .6)], [(.6, .56), (.72, .72), (1.1, .67), (1.55, .5), (1.82, .33)], [(-.05, .13), (.02, .62)], [(.62, .1), (.7, .55), (.74, .62)], [(1.12, .1), (1.16, .5)], [(-.05, .235), (.64, .215), (1.12, .2)], [(1.0, .93), (1.0, .7)], [(1.7, .94), (1.66, .52)], [(-2.02, .2), (-2.02, .4)], [(-1.95, .33), (-1.36, .44), (-.62, .47)]]
TOP = [[(-1.362, -.3), (-1.362, .3)], [(-.62, -.3), (-.62, .3)], [(-1.3, .085), (-.66, .12)], [(-1.3, -.085), (-.66, -.12)], [(-.05, .3), (-.05, .72)], [(-.05, -.3), (-.05, -.72)], [(.64, .3), (.64, .72)], [(.64, -.3), (.64, -.72)], [(-2.02, -.2), (-2.02, .2)], [(-.62, .26), (.6, .33)], [(-.62, -.26), (.6, -.33)]]
def along(l, step, off):
    for (a, b), (c, d) in zip(l, l[1:]):
        L = math.hypot(c - a, d - b); n = max(1, int(L / step)); ux, uy = (c - a) / L, (d - b) / L
        for i in range(n): t = (i + .5) / n; yield a + (c - a) * t - uy * off, b + (d - b) * t + ux * off
for s in (0, 1):
    fx = (lambda z: (z - Z0) * PX) if s == 0 else (lambda z: 2048 * from_px - (z - Z0) * PX); fy = lambda y, s=s: (340 * (s + 1)) * from_px - (y - .06) * HX
    for l in SIDE: stroke(fx, fy, l, 2.3, 1)
    for l in SIDE[:-1]:
        for z, y in along(l, .095, .02): bolt(fx(z), fy(y))
    for i in range(6): z = 1.18 + i * .062; stroke(fx, fy, [(z, .60 - i * .018), (z + .034, .685 - i * .022)], 9, 1.0, 9)       # gills in the engine cover
    for i in range(4): z = -.98 + i * .05; stroke(fx, fy, [(z, .26), (z + .02, .31)], 5, .8, 5)                               # small ones beside the driver's legs
    stroke(fx, fy, [(.93, .905), (1.62, .9)], 1.2, .5)                                                                       # stiffening line in the fin
fx = lambda z: (z - Z0) * PX; fy = lambda q: 680 * from_px + 330 * from_px * (.5 - q / 1.44)
for l in TOP: stroke(fx, fy, l, 2.0, 1)
for l in TOP:
    for z, q in along(l, .1, .022): bolt(fx(z), fy(q), TX * 1.0 / PX)
def png(a, name): im = bpy.data.images.new(name, a.shape[1], a.shape[0], float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; q = np.ones((*a.shape, 4), np.float32); q[..., :3] = a[..., None]; im.pixels.foreach_set(q[::-1].ravel()); im.pack(); return im

# ---------- the parts as Blender meshes: same corners joined, the smooth directions kept ----------
s = fresh(192, True); hi = png(H, 'height'); OWN = ['chassis', 'floor', 'side1', 'side-1', 'nose', 'fwing', 'rwing', 'halo', 'armF', 'armR', 'bars']; SRC = {}; OBJ = {}
def build(n):
    a = part(n); I = a['index'].reshape(-1, 3); P = a['position']; key = np.round(P / 2e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); F = inv[I]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); I, F = I[ok], F[ok]
    q = P[first]; ar = np.linalg.norm(np.cross(q[F[:, 1]] - q[F[:, 0]], q[F[:, 2]] - q[F[:, 0]]), axis=1); ok = ar > 1e-10; I, F = I[ok], F[ok]; d = bpy.data.meshes.new(n); d.from_pydata(q.tolist(), [], F.tolist()); d.update(); d.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); L = I.ravel()
    sh = d.uv_layers.new(name='sheet'); t = a['aT'][L]; u = np.where((t[:, :1] >= 0) & (np.abs(t[:, 2:3] - 1) < .5), t[:, :2], np.array([[2., 2.]])); y = (1 - u[:, 1]) * 1536; u = np.stack([np.where((u[:, 0] <= 1) & (y < 1010), u[:, 0], .0004), np.where((u[:, 0] <= 1) & (y < 1010), 1 - y / 1010, .0004)], 1); sh.data.foreach_set('uv', u.astype(np.float32).ravel()); d.uv_layers.new(name='bake')
    nn = a['normal'][L]; nn = nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9); d.normals_split_custom_set(nn.tolist()); o = bpy.data.objects.new(n, d); bpy.context.scene.collection.objects.link(o); assert len(d.polygons) == len(F); SRC[n] = (a, L); return o
for n in OWN: OBJ[n] = build(n)
bpy.ops.object.select_all(action='DESELECT')
for o in OBJ.values(): o.select_set(True); o.data.uv_layers.active = o.data.uv_layers['bake']; o.data.uv_layers['bake'].active_render = True
bpy.context.view_layer.objects.active = OBJ['chassis']; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=.0016, area_weight=.4, correct_aspect=True, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=.0016, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
uv = {n: np.array([0.] * 0) for n in OWN}
for n, o in OBJ.items(): u = np.zeros(len(o.data.loops) * 2, np.float32); o.data.uv_layers['bake'].data.foreach_get('uv', u); uv[n] = u.reshape(-1, 2)
lo = min(u.min() for u in uv.values()); hiu = max(u.max() for u in uv.values()); area = 0
for n in OWN: u = uv[n].reshape(-1, 3, 2); area += np.abs(np.cross(np.pad(u[:, 1] - u[:, 0], ((0, 0), (0, 1))), np.pad(u[:, 2] - u[:, 0], ((0, 0), (0, 1))))[:, 2]).sum() / 2
print('CAR uv', lo, hiu, 'filled', area)

# ---------- materials ----------
target = bpy.data.images.new('t', N, N, float_buffer=True, alpha=False); target.colorspace_settings.name = 'Non-Color'
def material(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True; n = m.node_tree.nodes; k = m.node_tree.links; b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (.5, .5, .5, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
    t = n.new('ShaderNodeTexImage'); t.image = target; n.active = t; t.select = True
    if kind != 'shade':
        u = n.new('ShaderNodeUVMap'); u.uv_map = 'sheet'; h = n.new('ShaderNodeTexImage'); h.image = hi; h.interpolation = 'Cubic'; k.new(u.outputs[0], h.inputs[0])
        if kind == 'normal': v = n.new('ShaderNodeBevel'); v.samples = 12; v.inputs['Radius'].default_value = .0035; p = n.new('ShaderNodeBump'); p.inputs['Distance'].default_value = .0022; p.inputs['Strength'].default_value = 1; k.new(h.outputs[0], p.inputs['Height']); k.new(v.outputs[0], p.inputs['Normal']); k.new(p.outputs[0], b.inputs['Normal'])
        else: e = n.new('ShaderNodeEmission'); k.new(h.outputs[0], e.inputs[0]); k.new(e.outputs[0], n['Material Output'].inputs[0])
    return m
def bake(kind, type, samples, **kw):
    m = material(kind); target.generated_color = (0, 0, 0, 1); s.cycles.samples = samples
    for o in OBJ.values(): o.data.materials.clear(); o.data.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT')
    for o in OBJ.values(): o.select_set(True)
    bpy.context.view_layer.objects.active = OBJ['chassis']; bpy.ops.object.bake(type=type, margin=6, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES', **kw); a = np.zeros(N * N * 4, np.float32); target.pixels.foreach_get(a); return a.reshape(N, N, 4)[::-1, :, :3].copy()
nor = bake('normal', 'NORMAL', 24, normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Y', normal_b='POS_Z'); print('CAR normals'); cav = bake('cavity', 'EMIT', 4)[..., 0]
# the shade: everything in its place, a grey road below, light from all over the sky
def place(o, loc, rot=(0, 0, 0), sc=(1, 1, 1)): o.location = loc; o.rotation_mode = 'YXZ'; o.rotation_euler = rot; o.scale = sc
grey = mat('grey', (.35, .35, .35), 1); road = mat('road', (.10, .10, .10), 1); extra = []
def dummy(n, *a): o = build(n + ''); o.data.materials.append(grey); place(o, *a); extra.append(o); return o
for sx in (-1, 1): dummy('tyreF', (sx * .847, .36, -1.9), (0, 0 if sx > 0 else math.pi, 0)); dummy('tyreR', (sx * .797, .36, 1.6), (0, 0 if sx > 0 else math.pi, 0))
dummy('torso', (0, .23, .06), (.62, 0, 0)); place(OBJ['bars'], (0, .59, -.13), (-.42, 0, 0)); h = dummy('head', (0, .23 + .5 * math.cos(.62), .06 + .5 * math.sin(.62)), (.1, 0, 0))
place(OBJ['armF'], (.16, .36, -1.9), sc=(.6, 1, 1)); place(OBJ['armR'], (.13, .36, 1.6), sc=(.5, 1, 1)); dummy('armF', (-.16, .36, -1.9), (0, math.pi, 0), (.6, 1, 1)); dummy('armR', (-.13, .36, 1.6), (0, math.pi, 0), (.5, 1, 1))
mesh('road', [(-9, 0, -9), (-9, 0, 9), (9, 0, 9), (9, 0, -9)], [(0, 1, 2, 3)], road); W = bpy.data.worlds.new('w'); s.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
shade = bake('shade', 'DIFFUSE', 320, pass_filter={'DIRECT', 'INDIRECT'})[..., 0]; print('CAR shade', shade.mean(), shade.max())
up = nor[..., 1] * 2 - 1; shade = shade / ((1 + up) / 2 + (1 - up) / 2 * .1)                 # the game's reflections already know that the road is darker than the sky
shade = np.clip(shade, 0, 1) * (1 - .72 * np.clip(1 - cav, 0, 1)); np.save(os.path.join(WORK, 'car.npy'), np.concatenate([np.clip(nor, 0, 1), shade[..., None]], 2).astype(np.float32))

# ---------- the light model ----------
out = {}
for n in OWN:
    a, L = SRC[n]; u = np.clip(uv[n], 0, 1); u16 = np.round(np.stack([u[:, 0], 1 - u[:, 1]], 1) * 65535).astype(np.uint16); u16 = np.maximum(u16, 1); t = a['aT'][L]; A = {'POSITION': a['position'][L], 'NORMAL': a['normal'][L], 'TEXCOORD_1': u16, 'COLOR_0': np.round(np.concatenate([np.sqrt(np.clip(a['color'][L], 0, 1)), np.ones((len(L), 1))], 1) * 255).astype(np.uint8), '_m': np.round(np.clip(a['aM'][L] * [1, 1, .5, 1], 0, 1) * 255).astype(np.uint8), '_t': np.round(np.stack([np.where(t[:, 0] < 0, 0, t[:, 0] * .5 + .5), np.where(t[:, 0] < 0, 0, t[:, 1] * .5 + .5), t[:, 2] / 255, t[:, 3]], 1) * 65535).astype(np.uint16)}
    k = np.concatenate([np.round(A['POSITION'] / 2e-5).astype(np.int64), np.round(A['NORMAL'] * 60).astype(np.int64), A['TEXCOORD_1'].astype(np.int64) // 6, A['COLOR_0'], A['_m'], A['_t'][:, :3].astype(np.int64) // 4], 1); _, f, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); order = np.argsort(np.argsort(f)); fs = np.sort(f); out[n] = {q: v[fs] for q, v in A.items()}; out[n]['index'] = order[inv.ravel()].reshape(-1, 3)

# ---------- a gloved hand closed round the grip: rounded bones joined into one skin, with pads on the back and the fingers ----------
def skin(bones, voxel, faces, soft=6):
    V, F = [], []
    for a, b, r0, r1 in bones:
        a, b = np.array(a), np.array(b); ax = b - a; L = np.linalg.norm(ax); ax = ax / L; u = np.cross(ax, [0, 0, 1.] if abs(ax[2]) < .9 else [1., 0, 0]); u /= np.linalg.norm(u); w = np.cross(ax, u); o = len(V); rings = [(-r0 * math.cos(t), r0 * math.sin(t)) for t in np.linspace(.15, math.pi / 2, 5)] + [(L + r1 * math.sin(t), r1 * math.cos(t)) for t in np.linspace(0, math.pi / 2 - .15, 5)]
        for h, r in rings: V += [a + ax * h + (u * math.cos(q) + w * math.sin(q)) * r for q in np.linspace(0, 2 * math.pi, 12, endpoint=False)]
        for i in range(len(rings) - 1): F += [(o + i * 12 + k, o + i * 12 + (k + 1) % 12, o + i * 12 + 12 + (k + 1) % 12, o + i * 12 + 12 + k) for k in range(12)]
        F += [tuple(o + k for k in range(11, -1, -1)), tuple(o + (len(rings) - 1) * 12 + k for k in range(12))]
    o = mesh('hand', V, F); m = o.modifiers.new('a', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m = o.modifiers.new('b', 'SMOOTH'); m.iterations = soft; m.factor = .5; m = o.modifiers.new('d', 'TRIANGULATE'); bpy.context.view_layer.update(); n0 = len(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons); m = o.modifiers.new('c', 'DECIMATE'); m.ratio = min(1, faces / max(n0, 1)); d = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); p = np.zeros(len(d.vertices) * 3); d.vertices.foreach_get('co', p); q = np.zeros(len(d.vertices) * 3); d.vertices.foreach_get('normal', q); d.calc_loop_triangles(); t = np.zeros(len(d.loop_triangles) * 3, np.int64); d.loop_triangles.foreach_get('vertices', t); print('CAR hand', n0, len(t) // 3); return p.reshape(-1, 3), q.reshape(-1, 3), t.reshape(-1, 3)
X = [-.031, -.0105, .0105, .031]; bones, pads = [((-.012, .196, 0), (.012, .196, 0), .026, .026)], []
for i, x in enumerate(X):
    r = [.0112, .0125, .0125, .0118][i]; y = [.292, .300, .301, .294][i]; k = (x, y, .008); a = (x, y + .012, -.026); b = (x * .97, y - .012, -.058); c = (x * .95, y - .038, -.056); bones += [((x * .62, .212, .001), k, .0165, .0145), (k, a, r + .0012, r), (a, b, r, r * .96), (b, c, r * .95, r * .82)]; m = lambda p, q, t: tuple(p[j] + (q[j] - p[j]) * t for j in range(3)); up = lambda p, dy, dz: (p[0], p[1] + dy, p[2] + dz); pads += [(up(m(k, a, .28), .0052, .0028), up(m(k, a, .78), .0052, .0022), .0098, .0092)]
bones += [((.030, .222, -.004), (.046, .250, -.020), .0175, .0145), ((.046, .250, -.020), (.047, .276, -.044), .0135, .012), ((.047, .276, -.044), (.036, .292, -.060), .0118, .0098)]
back = [((x, .238, .0165), (x * 1.05, .280, .0205), .0088, .0085) for x in np.linspace(-.021, .021, 4)]
hands = [(skin(bones, .0024, 4200), (.0091, .0097, .0110), 0), (skin(back, .0018, 700, 4), (.85, .85, .85), 1)] + [(skin([p], .0018, 160, 3), (.85, .85, .85), 1) for p in pads]
a = part('farm'); I = a['index'].reshape(-1, 3); keep = I[a['position'][I][:, :, 1].mean(1) < .2215]; use = np.unique(keep); ren = np.zeros(len(a['position']), np.int64); ren[use] = np.arange(len(use)); P, Nn, C, M, Tt, Ix = [a['position'][use]], [a['normal'][use]], [a['color'][use]], [a['aM'][use]], [np.stack([np.ones(len(use)) * 11, np.ones(len(use)) * .8], 1)], [ren[keep]]; at = len(use)
for (p, q, t), col, team in hands: P.append(p); Nn.append(q); C.append(np.tile(col, (len(p), 1))); M.append(np.tile([.88, 0, 0, team], (len(p), 1))); Tt.append(np.stack([np.ones(len(p)) * 11, np.clip(.62 + q[:, 2] * .35 + (p[:, 2] < -.03) * -.15, .25, 1)], 1)); Ix.append(t + at); at += len(p)
P, Nn, C, M, Tt = map(np.concatenate, (P, Nn, C, M, Tt)); u8 = lambda v: np.round(np.clip(v, 0, 1) * 255).astype(np.uint8)
out['farm'] = dict(POSITION=P, NORMAL=Nn, TEXCOORD_1=np.zeros((len(P), 2), np.uint16), COLOR_0=u8(np.concatenate([np.sqrt(C), np.ones((len(P), 1))], 1)), _m=u8(M * [1, 1, .5, 1]), _t=np.round(np.stack([Tt[:, 0] * 0, Tt[:, 0] * 0, Tt[:, 0] / 255, Tt[:, 1]], 1) * 65535).astype(np.uint16), index=np.concatenate(Ix))
glb(os.path.join(OUT, 'car.glb.gz'), out); print('CAR done', sum(len(v['POSITION']) for v in out.values()), 'corners')
