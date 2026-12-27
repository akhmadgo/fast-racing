"""The light on the ground of the whole lap, half a metre a dot: the shade of all trees, joined with what the stretches found (work/ground-NN.npz).
Blender --background --python lap.py -- <work folder>      reads work/lap.json (export.cjs lap) and work/trees.blend; writes work/lap.npz. pack.py lap turns it all into pictures."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
S = json.load(open(os.path.join(WORK, 'lap.json'))); G = S['grid']; x0, z0, x1, z1 = S['rect']; H = np.array(G['h']).reshape(G['nz'], G['nx']); s = fresh(64); L = sun(); W = sky(); s.world.cycles.sampling_method = 'MANUAL'
with bpy.data.libraries.load(os.path.join(WORK, 'trees.blend')) as (src, dst): dst.objects = list(src.objects)
TREE = {o.name: o.data for o in dst.objects}; KIND = [['oak', 'maple', 'thorn', 'oak'], ['lime', 'poplar', 'birch', 'lime']]; TH = {k['name']: k['tall'] for k in json.load(open(os.path.join(WORK, 'trees.json')))}
for i, q in enumerate(S['trees']):
    k = KIND[q['kind']][int(q['c'] * 3.999)]
    for w in ('_wood', '_leaf'): o = bpy.data.objects.new('t%d%s' % (i, w), TREE[k + w]); s.collection.objects.link(o); o.location = to_b((q['x'], q['y'] - .1, q['z'])); z = q['h'] / TH[k] * 1.12; o.scale = (z, z, z); o.visible_camera = False
jj, ii = np.mgrid[0:G['nz'], 0:G['nx']]; v = to_b(np.stack([G['x0'] + ii * G['step'], H, G['z0'] + jj * G['step']], -1).reshape(-1, 3)); q = (jj * G['nx'] + ii)[:-1, :-1].ravel(); m = mat('ground', rough=1); land = mesh('land', v, np.stack([q, q + G['nx'], q + G['nx'] + 1, q + 1], 1), m, True)
n = m.node_tree.nodes; k = m.node_tree.links; d = n.new('ShaderNodeBsdfDiffuse'); lp = n.new('ShaderNodeLightPath'); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; k.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); mx.inputs[6].default_value = (.06, .075, .03, 1); mx.inputs[7].default_value = (1, 1, 1, 1); k.new(mx.outputs[2], d.inputs[0]); k.new(d.outputs[0], n.get('Material Output').inputs[0])
s.render.resolution_x, s.render.resolution_y = (x1 - x0) * 2, (z1 - z0) * 2; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(x1 - x0, z1 - z0); cam.location = to_b(((x0 + x1) / 2, 200, (z0 + z1) / 2)); cam.data.clip_end = 400
W.inputs[1].default_value = 0; s.cycles.max_bounces = 0; a = render(os.path.join(WORK, 'sun.exr'))[..., :3]; W.inputs[1].default_value = 1; s.cycles.max_bounces = 4; s.cycles.samples = 96; b = render(os.path.join(WORK, 'all.exr'))[..., :3]
lum = np.array([.2126, .7152, .0722]); full = E_SUN * np.array([1, .93, .82]) @ lum / math.pi * SUN[1]; np.savez(os.path.join(WORK, 'lap.npz'), sun=np.clip(a @ lum / full, 0, 1).astype(np.float16), sky=np.maximum(b - a, 0).astype(np.float16), rect=S['rect']); print('LAP', a.shape, np.median(b - a, (0, 1)), flush=True)
