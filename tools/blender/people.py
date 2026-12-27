"""Spectators: simple rounded figures, posed by chance, photographed from five sides under the game's light. Writes work/crowd.npy.
Blender --background --python people.py -- <work folder>
Rows: one person each (18 sitting, then 6 standing). Columns: camera 60, 30, 0, -30, -60 degrees round from straight ahead. One picture is 1.3 m high, feet at the bottom; standing people are 1.9 m."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils import Vector, Matrix
import bmesh
N, NS, W, H = 24, 18, 80, 104; R = np.random.default_rng(12)
s = fresh(96); bpy.data.objects
sun(); sky(); s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = W, H
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'
floor = mesh('floor', [(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [(0, 1, 2, 3)], mat('floor', (.3, .3, .3))); floor.visible_camera = False
SKIN = [(.55, .33, .22), (.45, .25, .15), (.62, .40, .29), (.22, .11, .06), (.09, .045, .028)]; HAIR = [(.02, .014, .01), (.06, .03, .015), (.2, .12, .05), (.012, .012, .012), (.3, .3, .29)]
CLOTH = [(.42, .03, .02), (.62, .62, .6), (.03, .07, .22), (.6, .33, .02), (.03, .16, .08), (.02, .02, .025), (.55, .16, .02), (.2, .36, .5), (.12, .13, .15), (.7, .68, .6), (.25, .02, .03), (.06, .09, .12), (.62, .12, .015), (.5, .5, .52)]
made = []
def ball(p, r, m, sc=(1, 1, 1), rot=None):
    me = bpy.data.meshes.new('b'); b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=20, v_segments=12, radius=1); b.to_mesh(me); b.free(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(m); o = bpy.data.objects.new('b', me); s.collection.objects.link(o); M = Matrix.Translation(p) @ (rot or Matrix()) @ Matrix.Diagonal((r * sc[0], r * sc[1], r * sc[2], 1)); o.matrix_world = M; made.append(o)
def limb(a, b, r0, r1, m):                                # a tapered rod with round ends
    a, b = Vector(a), Vector(b); d = b - a; me = bpy.data.meshes.new('l'); k = bmesh.new(); bmesh.ops.create_cone(k, segments=16, radius1=r0, radius2=r1, depth=d.length, cap_ends=False); k.to_mesh(me); k.free(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(m); o = bpy.data.objects.new('l', me); s.collection.objects.link(o); o.matrix_world = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); made.append(o); ball(a, r0, m); ball(b, r1, m)
def person(i):                                            # faces +y (north), sun from the south-south-west as in the stands by the hairpin
    for o in made: bpy.data.objects.remove(o)
    made.clear(); sit = i < NS; skin = mat('s', SKIN[int(R.integers(0, 5))], .55); top = mat('t', CLOTH[i % len(CLOTH)], .85); leg = mat('g', [(.02, .03, .07), (.03, .03, .035), (.22, .17, .1), (.05, .08, .15)][int(R.integers(0, 4))], .9); hair = mat('h', HAIR[int(R.integers(0, 5))], .7); w = .92 + .16 * R.random(); lean = R.normal() * .05; hip = .47 if sit else .92; tw = R.normal() * .25
    c = Vector((0, 0, hip)); ch = c + Vector((R.normal() * .02, .03 + lean, .36)); nk = ch + Vector((0, .02, .15)); hd = nk + Vector((R.normal() * .02, .035, .135))
    limb(c, ch, .15 * w, .165 * w, top); ball((c + ch) / 2 + Vector((0, 0, .02)), .19 * w, top, (1, .72, 1.25)); limb(ch + Vector((-.15, 0, .07)), ch + Vector((.15, 0, .07)), .075 * w, .075 * w, top); limb(ch, nk + Vector((0, 0, .03)), .1, .055, skin)
    ball(hd, .102, skin, (.84, .98, 1.14)); capped = R.random() < .45
    if capped: cm = mat('c', CLOTH[int(R.integers(0, len(CLOTH)))], .8); ball(hd + Vector((0, -.008, .035)), .112, cm, (.88, 1.0, .85)); ball(hd + Vector((0, .1, .045)), .075, cm, (.95, 1.1, .16))
    else: ball(hd + Vector((0, -.022, .028)), .112, hair, (.9, .98, 1.1)); (R.random() < .4) and ball(hd + Vector((0, -.06, -.09)), .1, hair, (.95, .6, 1.4))
    if R.random() < .3: ball(hd + Vector((0, .09, .01)), .05, mat('g', (.01, .01, .012), .15), (1.4, .35, .45))
    pose = R.random()
    for k in (-1, 1):
        sh = ch + Vector((k * .2 * w, 0, .06)); skn = top if R.random() < .35 else skin
        if pose < .55: el = sh + Vector((k * .05, .08, -.27)); ha = el + Vector((-k * .1, .23, -.03 if sit else .02))          # hands in the lap
        elif pose < .75: el = sh + Vector((k * .1, .2, -.12)); ha = hd + Vector((k * .07, .2, -.02))                          # looks through a phone or glasses
        elif pose < .9 and k == 1: el = sh + Vector((.13, .06, .22)); ha = el + Vector((.02, .02, .26))                       # waves
        else: el = sh + Vector((k * .07, .1, -.26)); ha = el + Vector((-k * .16, .16, .1))
        limb(sh, el, .056, .047, top); limb(el, ha, .042, .033, skn); ball(ha, .045, skin)
        hp = c + Vector((k * .09, 0, 0))
        if sit: kn = hp + Vector((k * .05, .42, .02)); ft = kn + Vector((0, .02 + R.normal() * .04, -.44))
        else: kn = hp + Vector((k * .02, .02, -.44)); ft = kn + Vector((0, -.02, -.42))
        limb(hp, kn, .085, .062, leg); limb(kn, ft, .058, .045, leg); ball(ft + Vector((0, .06, .0)), .055, mat('b', (.05, .05, .05) if R.random() < .5 else (.5, .5, .5)), (.8, 1.8, .7))
    if .55 <= pose < .75: ball(hd + Vector((0, .21, -.01)), .05, mat('p', (.01, .01, .012), .2), (1.5, .3, .9))
    for o in made: o.rotation_mode = 'XYZ'
sheet = np.zeros((N * H, 5 * W, 4), np.float32)
for i in range(N):
    person(i); hgt = 1.3 if i < NS else 1.95; cam.data.ortho_scale = hgt
    for q, a in enumerate((60, 30, 0, -30, -60)):
        z = math.radians(a); D = Vector((math.sin(z), math.cos(z), -.05)).normalized(); c = Vector((0, .1, hgt / 2 - .02)); cam.location = c + D * 10; cam.rotation_euler = (-D).to_track_quat('-Z', 'Y').to_euler(); sheet[i * H:(i + 1) * H, q * W:(q + 1) * W] = next(im for im in (render(os.path.join(WORK, 'p.exr')) for _ in range(9)) if .02 < im[..., 3].mean() < .9)
np.save(os.path.join(WORK, 'crowd.npy'), np.concatenate([sheet[:N // 2 * H], sheet[N // 2 * H:]], 1))
