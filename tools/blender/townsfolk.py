"""Summer spectators of Castelmira: rounded figures, posed by chance, photographed from five sides in even white light, so the picture holds colour and soft shade only; the game adds the sun.
Blender --background --python townsfolk.py -- <work folder>, then python3 townsfolk.py <work folder> <out folder> packs the picture.
Rows: one person each (8 sitting, then 16 standing), 12 rows a half. Columns: camera 60, 30, 0, -30, -60 degrees round from straight ahead. A sitting picture is 1.5 m high, a standing one 2.25 m, feet at the bottom."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
N, NS, W, H = 24, 8, 112, 176
if '--' not in sys.argv:
    import numpy as np
    from PIL import Image
    a = np.load(os.path.join(sys.argv[1], 'townsfolk.npy')); A = np.clip(a[..., 3], 0, 1); c = a[..., :3] / np.maximum(A, 1e-3)[..., None] * (A[..., None] > .02); k = (A > .02).astype(np.float32); D = ((1, 0), (-1, 0), (1, 1), (-1, 1))
    for _ in range(20):
        s = sum(np.roll(c, d, x) for d, x in D); m = sum(np.roll(k, d, x) for d, x in D); f = (k == 0) & (m > 0); c[f] = s[f] / m[f][:, None]; k[f] = 1
    c = np.clip(c, 0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); o = os.path.join(sys.argv[2], 'crowd.webp'); Image.fromarray((np.dstack([c, A]) * 255 + .5).astype(np.uint8)).save(o, quality=82, method=6, alpha_quality=75); print(a.shape, os.path.getsize(o) // 1024, 'KB'); sys.exit()
from common import *
from mathutils import Vector, Matrix
import bmesh
R = np.random.default_rng(41); s = fresh(64)
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = W, H
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'
floor = mesh('floor', [(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [(0, 1, 2, 3)], mat('floor', (.35, .3, .25))); floor.visible_camera = False
SKIN = [(.60, .36, .24), (.48, .27, .16), (.66, .43, .31), (.26, .13, .07), (.12, .06, .035), (.55, .32, .20)]; HAIR = [(.02, .014, .01), (.07, .035, .018), (.28, .17, .07), (.012, .012, .012), (.45, .43, .4), (.16, .06, .025)]
TOP = [(.80, .78, .72), (.10, .20, .42), (.72, .20, .13), (.78, .70, .52), (.30, .48, .60), (.80, .80, .78), (.04, .06, .12), (.80, .48, .12), (.62, .74, .72), (.70, .36, .34), (.76, .74, .70), (.16, .30, .20)]; LEG = [(.62, .54, .40), (.05, .08, .16), (.70, .67, .60), (.10, .10, .11), (.18, .24, .36), (.34, .26, .17)]
made = []
def keep(me, M, m):
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(m); o = bpy.data.objects.new('p', me); s.collection.objects.link(o); o.matrix_world = M; made.append(o)
def ball(p, r, m, sc=(1, 1, 1)):
    me = bpy.data.meshes.new('b'); b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=20, v_segments=12, radius=1); b.to_mesh(me); b.free(); keep(me, Matrix.Translation(p) @ Matrix.Diagonal((r * sc[0], r * sc[1], r * sc[2], 1)), m)
def rod(a, b, r0, r1, m, sx=1):
    a, b = Vector(a), Vector(b); d = b - a; me = bpy.data.meshes.new('l'); k = bmesh.new(); bmesh.ops.create_cone(k, segments=20, radius1=r0, radius2=r1, depth=d.length, cap_ends=False); k.to_mesh(me); k.free(); keep(me, Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((sx, 1, 1, 1)), m)
def limb(a, b, r0, r1, m): rod(a, b, r0, r1, m); ball(a, r0, m); ball(b, r1, m)
POSE = ['lap', 'wave', 'phone', 'lap', 'both', 'lap', 'clap', 'phone', 'wave', 'rail', 'both', 'phone', 'hips', 'fold', 'flag', 'rail', 'wave', 'walk', 'fold', 'both', 'phone', 'walk', 'flag', 'hips']
def person(i):                                            # faces +y
    for o in made: bpy.data.objects.remove(o)
    made.clear(); sit = i < NS; pose = POSE[i]; woman = i % 2 == 1; dress = woman and i % 4 == 3 and not sit; skin = mat('s', SKIN[int(R.integers(0, 6))], .6); top = mat('t', TOP[(i * 5) % 12], .9); leg = mat('g', LEG[int(R.integers(0, 6))], .9); hair = mat('h', HAIR[int(R.integers(0, 6))], .7)
    w = (.90 if woman else 1.0) + .10 * R.random(); hip = .47 if sit else .93; shift = R.normal() * .03; c = Vector((shift, 0, hip)); ch = c + Vector((-shift * .6, .02 + R.normal() * .03, .37)); nk = ch + Vector((0, .015, .14)); hd = nk + Vector((R.normal() * .02, .03, .13))
    rod(c + Vector((0, 0, -.06)), c + Vector((0, 0, .15)), .165 * w, .135 * w, top, 1.0); rod(c + Vector((0, 0, .14)), ch + Vector((0, 0, .05)), .135 * w, .165 * w, top); ball(c + Vector((0, 0, -.03)), .165 * w, top if dress else leg, (1, .85, .8)); limb(ch + Vector((-.13 * w, 0, .06)), ch + Vector((.13 * w, 0, .06)), .072 * w, .072 * w, top); ball(ch + Vector((0, 0, .0)), .17 * w, top, (1, .72, .8)); limb(ch, nk + Vector((0, 0, .04)), .07, .05, skin)
    if woman: ball(ch + Vector((0, .07, .0)), .12, top, (1.15, .8, .7))
    ball(hd, .10, skin, (.82, .96, 1.16)); ball(hd + Vector((0, .095, -.01)), .018, skin); k0 = R.random()
    if k0 < .28: hm = mat('c', [(.85, .78, .60), (.80, .78, .74), (.62, .50, .30)][i % 3], .8); ball(hd + Vector((0, -.005, .05)), .105, hm, (.92, 1, .85)); ball(hd + Vector((0, 0, .045)), .20, hm, (1, 1, .07))                      # straw hat
    elif k0 < .55: cm = mat('c', TOP[int(R.integers(0, 12))], .8); ball(hd + Vector((0, -.008, .038)), .108, cm, (.88, 1, .85)); ball(hd + Vector((0, .1, .045)), .075, cm, (.95, 1.1, .14))
    else: ball(hd + Vector((0, -.022, .03)), .110, hair, (.9, .97, 1.08))
    if woman: ball(hd + Vector((0, -.065, -.07)), .10, hair, (.95, .6, 1.5))
    if R.random() < .5: gl = mat('gl', (.01, .01, .012), .15); [ball(hd + Vector((x, .085, .015)), .030, gl, (1.1, .5, .8)) for x in (-.036, .036)]
    for k in (-1, 1):
        sh = ch + Vector((k * .19 * w, 0, .06)); el = sh + Vector((k * .05, -.02, -.28)); ha = el + Vector((k * .01, .07, -.25))
        if pose == 'lap': el = sh + Vector((k * .05, .08, -.27)); ha = el + Vector((-k * .1, .23, -.03))
        elif pose == 'phone': el = sh + Vector((k * .08, .2, -.13)); ha = hd + Vector((k * .06, .24, .0))
        elif pose == 'both' or pose == 'wave' and k == 1: el = sh + Vector((k * .14, .05, .23)); ha = el + Vector((k * (.05 - .1 * R.random()), .04, .26))
        elif pose == 'flag' and k == 1: el = sh + Vector((.10, .20, -.02)); ha = el + Vector((.05, .12, .24))
        elif pose == 'rail': el = sh + Vector((k * .08, .14, -.25)); ha = el + Vector((-k * .08, .22, -.02))
        elif pose == 'hips': el = sh + Vector((k * .17, -.05, -.22)); ha = c + Vector((k * .16, .06, .08))
        elif pose == 'fold': el = sh + Vector((k * .05, .08, -.26)); ha = ch + Vector((-k * .11, .20, -.10 - .03 * k))
        elif pose == 'clap': el = sh + Vector((k * .07, .14, -.2)); ha = ch + Vector((k * .03, .34, .02))
        elif pose == 'walk': el = sh + Vector((k * .04, -k * .07, -.27)); ha = el + Vector((0, .10 - k * .06, -.23))
        sl = sh.lerp(el, .62); limb(sh, el, .052, .043, skin); limb(sh, sl, .062, .058, top); limb(el, ha, .040, .031, skin); ball(ha, .043, skin, (.8, 1, 1.2))
        hp = c + Vector((k * .085, 0, -.03)); st = k * .16 if pose == 'walk' else k * .03 * R.normal()
        if sit: kn = hp + Vector((k * .05, .42, .02)); ft = kn + Vector((0, .03, -.42))
        else: kn = hp + Vector((k * .02, st * .6, -.44)); ft = Vector((kn.x + k * .02, st - (.05 if pose == 'walk' else 0), .06))
        short = R.random() < .4 or dress; limb(hp, kn, .085, .060, leg if not dress else skin); limb(kn, ft, .055, .040, skin if short else leg); ball(ft + Vector((0, .06, -.015)), .05, mat('b', (.75, .73, .7) if R.random() < .5 else (.12, .07, .04)), (.85, 1.9, .7))
    if dress: rod(Vector((c.x, 0, .45)), c + Vector((0, 0, .05)), .27, .14, top)
    if pose == 'phone': ball(hd + Vector((0, .27, .01)), .055, mat('p', (.01, .01, .012), .2), (1.5, .2, .8))
    if pose == 'flag': p = ch + Vector((.19 * w + .15, .32, .28)); rod(p + Vector((0, 0, -.1)), p + Vector((.05, 0, .42)), .008, .008, mat('q', (.8, .8, .8))); [rod(p + Vector((.045 + .10 * j, 0, .36 - .02 * j)), p + Vector((.145 + .10 * j, 0, .34 - .02 * j)), .085, .085, mat('f%d' % j, [(.66, .10, .06), (.85, .8, .7), (.10, .32, .36)][j]), 1) for j in range(3)]
sheet = np.zeros((N * H, 5 * W, 4), np.float32)
for i in range(N):
    person(i); hgt = 1.5 if i < NS else 2.25; cam.data.ortho_scale = hgt
    for q, a in enumerate((60, 30, 0, -30, -60)):
        z = math.radians(a); D = Vector((math.sin(z), math.cos(z), -.03)).normalized(); c = Vector((0, .08, hgt / 2 - .02)); cam.location = c + D * 10; cam.rotation_euler = (-D).to_track_quat('-Z', 'Y').to_euler(); sheet[i * H:(i + 1) * H, q * W:(q + 1) * W] = next(im for im in (render(os.path.join(WORK, 'p.exr')) for _ in range(9)) if .02 < im[..., 3].mean() < .9)
np.save(os.path.join(WORK, 'townsfolk.npy'), np.concatenate([sheet[:N // 2 * H], sheet[N // 2 * H:]], 1))
