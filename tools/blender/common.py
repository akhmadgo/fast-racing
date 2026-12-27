"""Shared by all Blender scripts here: a clean scene, the GPU, the game's sun and sky, small mesh helpers and a GLB writer.
Game axes: x east, y up, z south. Blender axes: x east, y north, z up. to_b() goes from the game to Blender."""
import bpy, math, os, sys, json, struct
import numpy as np
SUN_AZ, SUN_EL, E_SUN = math.radians(205), math.radians(44), 4.1
SUN = (math.sin(SUN_AZ) * math.cos(SUN_EL), math.sin(SUN_EL), -math.cos(SUN_AZ) * math.cos(SUN_EL))      # game axes, towards the sun
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
DATA = os.path.join(ROOT, 'data', 'circuit', 'fine')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
WORK = args[0] if args else os.path.join(ROOT, 'work')
os.makedirs(WORK, exist_ok=True)

def to_b(p): p = np.asarray(p, np.float64); return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
def to_g(p): p = np.asarray(p, np.float64); return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)

def fresh(samples=64, denoise=True):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'METAL'
    c.device = 'GPU'; c.samples = samples; c.use_denoising = denoise; c.use_adaptive_sampling = False; c.max_bounces = 6; c.transparent_max_bounces = 16; c.caustics_reflective = c.caustics_refractive = False
    s.view_settings.view_transform = 'Raw'; s.render.film_transparent = False; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.resolution_percentage = 100
    return s

def sun(strength=E_SUN):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = strength; l.angle = math.radians(.7); l.color = (1, .93, .82); o = bpy.data.objects.new('sun', l); bpy.context.scene.collection.objects.link(o)
    from mathutils import Vector; o.rotation_euler = Vector(-to_b(SUN)).to_track_quat('-Z', 'Y').to_euler(); return o

def sky(strength=1):                                      # the same picture the game shows, with a lawn-coloured lower half
    im = bpy.data.images.load(os.path.join(DATA, 'sky.webp')); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.zeros(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)[::-1][:w // 4, :, :3]
    v = np.minimum(a, .985) ** 2; v = v / (1 - v); f = np.zeros((w // 2, w, 4), np.float32); f[..., 3] = 1; f[:w // 4, :, :3] = v; f[w // 4:, :, :3] = (.055, .07, .03)
    # the game's u runs clockwise from north; Blender's equirectangular map runs from +x... turned with the mapping node below
    o = bpy.data.images.new('sky', w // 4, w // 8, float_buffer=True); o.colorspace_settings.name = 'Non-Color'; q = f.reshape(w // 8, 4, w // 4, 4, 4).mean((1, 3)); o.pixels.foreach_set(q[::-1].ravel()); o.pack()
    W = bpy.data.worlds.new('w'); bpy.context.scene.world = W; W.use_nodes = True; n = W.node_tree.nodes; k = W.node_tree.links; n.clear(); out = n.new('ShaderNodeOutputWorld'); bg = n.new('ShaderNodeBackground'); t = n.new('ShaderNodeTexEnvironment'); t.image = o; m = n.new('ShaderNodeMapping'); g = n.new('ShaderNodeTexCoord')
    # Blender: u = .5 at -y... direction (x, y): u = atan2(y, -x) / 2pi + .5 -> north (+y) is .75, east (+x) is 0. Ours: north 0, east .25.
    m.vector_type = 'TEXTURE'; m.inputs['Rotation'].default_value = (0, 0, W_ROT); k.new(g.outputs['Generated'], m.inputs['Vector']); k.new(m.outputs[0], t.inputs[0]); k.new(t.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = strength; k.new(bg.outputs[0], out.inputs[0]); return bg
W_ROT = math.radians(-90)

def mat(name, color=(.8, .8, .8), rough=.6, metal=0, trans=0, attr=None, vary=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; k = m.node_tree.links; b = n.get('Principled BSDF'); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if attr: a = n.new('ShaderNodeVertexColor'); a.layer_name = attr; k.new(a.outputs[0], b.inputs['Base Color'])
    return m

def mesh(name, v, f, m=None, smooth=False, colors=None, uv=None, link=True):   # v in Blender axes; f list of index tuples or an int array n x 3/4
    d = bpy.data.meshes.new(name); d.from_pydata(np.asarray(v, float).tolist(), [], f.tolist() if hasattr(f, 'tolist') else f); d.update()
    if smooth: d.polygons.foreach_set('use_smooth', np.ones(len(d.polygons), bool))
    if colors is not None: a = d.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(v), 4), np.float32); c[:, :3] = colors; a.data.foreach_set('color', c.ravel())
    if m: d.materials.append(m)
    o = bpy.data.objects.new(name, d)
    if link: bpy.context.scene.collection.objects.link(o)
    return o

def render(path):
    s = bpy.context.scene; s.render.filepath = path; bpy.ops.render.render(write_still=True); return read(path)
def read(path):                                           # rows from the top
    im = bpy.data.images.load(path, check_existing=False); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.zeros(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1]

def glb(path, meshes, gz=True):
    """meshes: { name: { POSITION: float n x 3, NORMAL: float n x 3, index: ints, other attributes: uint8 / uint16 / float32 arrays, extras: {} } }. Positions become 16-bit, normals 8-bit."""
    import gzip
    B = bytearray(); views = []; acc = []; nodes = []; ms = []
    def put(a, target, norm=False):
        while len(B) % 4: B.append(0)
        ct = {'int8': 5120, 'uint8': 5121, 'int16': 5122, 'uint16': 5123, 'uint32': 5125, 'float32': 5126}[a.dtype.name]; st = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}[1 if a.ndim == 1 else a.shape[1]]
        q = a
        if a.ndim > 1 and a.itemsize * a.shape[1] % 4: n = (4 - a.itemsize * a.shape[1] % 4) // a.itemsize; q = np.concatenate([a, np.zeros((len(a), n), a.dtype)], 1)
        v = dict(buffer=0, byteOffset=len(B), byteLength=q.nbytes, target=target)
        if target == 34962: v['byteStride'] = q.itemsize * (1 if q.ndim == 1 else q.shape[1])
        views.append(v); B.extend(q.tobytes()); e = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=st)
        if norm: e['normalized'] = True
        acc.append(e); return len(acc) - 1
    for name, m in meshes.items():
        p = np.asarray(m['POSITION'], np.float64); lo, hi = p.min(0), p.max(0); mid = (lo + hi) / 2; s = max((hi - lo).max() / 2, 1e-6); q = np.round((p - mid) / s * 32767).astype(np.int16); at = {'POSITION': put(q, 34962, True)}; acc[at['POSITION']].update(min=[float(v) for v in q.min(0) / 32767], max=[float(v) for v in q.max(0) / 32767])
        for k, a in m.items():
            if k in ('POSITION', 'index', 'extras'): continue
            if k == 'NORMAL': at[k] = put(np.round(np.asarray(a) * 127).astype(np.int8), 34962, True)
            else: at[k] = put(a, 34962, a.dtype.name != 'float32')
        ix = np.asarray(m['index']).ravel(); ix = ix.astype(np.uint16 if len(p) < 65536 else np.uint32); i = put(ix, 34963)
        ms.append(dict(name=name, primitives=[dict(attributes=at, indices=i)])); nodes.append(dict(name=name, mesh=len(ms) - 1, translation=[float(v) for v in mid], scale=[float(s)] * 3, **({'extras': m['extras']} if 'extras' in m else {})))
    while len(B) % 4: B.append(0)
    j = json.dumps(dict(asset=dict(version='2.0', generator='planet-racers tools/blender'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=ms, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(B))]), separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4); o = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + 8 + len(B)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B)
    if gz: o = gzip.compress(o, 9, mtime=0)
    open(path, 'wb').write(o); print(path, len(o) // 1024, 'KB', sum(len(m['index']) // (1 if np.ndim(m['index']) > 1 else 3) for m in meshes.values()), 'triangles')

def pack(path, meshes):
    """Our own small format for the stretches, read by js/fine-load.js: a line of JSON, then one row of bytes for every component of every attribute.
    Each row holds the difference from the value before it, low bytes first and high bytes after, which gzip then makes small."""
    import gzip
    B = bytearray(); H = {}
    def put(a):
        a = np.asarray(a); a = a[:, None] if a.ndim == 1 else a; bits = a.dtype.itemsize; u = a.astype(a.dtype).view('u%d' % bits); o = len(B)
        for c in range(u.shape[1]):
            d = np.diff(u[:, c].astype(np.int64), prepend=0) & ((1 << 8 * bits) - 1)
            for b in range(bits): B.extend(((d >> 8 * b) & 255).astype(np.uint8).tobytes())
        return [o, len(a), u.shape[1], bits]
    for name, m in meshes.items():
        p = np.asarray(m['POSITION'], np.float64)
        if not len(p): continue
        lo, hi = p.min(0), p.max(0); mid = (lo + hi) / 2; s = max((hi - lo).max() / 2, 1e-6); e = {'kind': m['extras']['kind'], 'mid': [float(v) for v in mid], 'size': float(s), 'a': {'position': put(np.round((p - mid) / s * 32767).astype(np.int16))}}
        for k, a in m.items():
            if k in ('POSITION', 'index', 'extras'): continue
            if k == 'NORMAL': e['a']['normal'] = put(np.round(np.asarray(a) * 127).astype(np.int8))
            elif k == 'TEXCOORD_0': e['a']['uv'] = put(np.round(np.asarray(a) * 256).astype(np.uint16) if a.dtype.kind == 'f' else a)
            else: e['a'][k] = put(a)
        if 'index' in m: e['a']['index'] = put(np.asarray(m['index']).ravel().astype(np.uint16 if len(p) < 65536 else np.uint32))
        H[name] = e
    j = json.dumps(H, separators=(',', ':'), allow_nan=False).encode(); j += b' ' * (-len(j) % 4); o = struct.pack('<I', len(j)) + j + bytes(B); z = gzip.compress(o, 9, mtime=0); open(path, 'wb').write(z); print('PACK', os.path.basename(path), len(z) // 1024, 'KB of', len(o) // 1024, {k: e['a']['index'][1] // 3 if 'index' in e['a'] else e['a']['position'][1] for k, e in H.items()}, flush=True)
