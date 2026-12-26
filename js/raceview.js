// Things drawn on the circuit for the player: the driving line with its braking colours, and the see-through look of the ghost car.
{ globalThis.G ??= {};
const N = 46, STEP = 2, COL = [0x59c8ff, 0xffd23f, 0xff4b3a];       // fine, ease off, brake
G.makeRaceView = (scene, world, ev) => {
  const T = G.THREE, s = new T.Shape(); s.moveTo(-.55, -.9); s.lineTo(0, -.3); s.lineTo(.55, -.9); s.lineTo(.55, .3); s.lineTo(0, .9); s.lineTo(-.55, .3); s.closePath();
  const g = new T.ShapeGeometry(s).rotateX(-Math.PI / 2), m = new T.MeshBasicMaterial({ transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false }), mesh = new T.InstancedMesh(g, m, N);
  mesh.frustumCulled = false; mesh.renderOrder = 2; const M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), p = new T.Vector3(), k = new T.Vector3(), c = COL.map(h => new T.Color(h)); for (let i = 0; i < N; i++) mesh.setColorAt(i, c[0]); scene.add(mesh);
  const signs = pitSigns(scene, world, ev);
  return {
    // help: 'full' whole line, 'some' only where you must slow down, 'off' nothing
    update(help) {
      const on = help !== 'off' && ev.rules && ev.state !== 'done'; mesh.visible = !!on; if (!on) return;
      const L = ev.rules.guide(N, STEP); mesh.count = L.length; L.forEach((o, i) => { const show = help !== 'some' || o.k > 0 || ev.pit, y = world.ground(o.x, o.z), fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw), size = !show ? 0 : Math.min(1, (N - i) / 8) * (1 + i * .012); e.set(Math.atan2(world.ground(o.x + fx * 2, o.z + fz * 2) - y, 2), o.yaw, 0); M.compose(p.set(o.x, y + .04, o.z), q.setFromEuler(e), k.setScalar(size)); mesh.setMatrixAt(i, M); mesh.setColorAt(i, c[o.k]); });
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    },
    dispose() { signs?.(); scene.remove(mesh); g.dispose(); m.dispose(); mesh.dispose(); }
  };
};
// Boards beside the road, 300, 200 and 100 m before the pit lane leaves it, and one with an arrow where it does.
function pitSigns(scene, world, ev) {
  const T = G.THREE, k = world.track || ev.data?.track, pits = G.Racing.pitLane(k), c = ev.course; if (!pits || !ev.racing || ev.def.kind !== 'race' || !ev.player.service) return null;
  const root = new T.Group(), q = pits.at(0), i0 = c.near(q[0], q[1], c.ix(Math.round(pits.entryS / c.ds)), 14), side = (q[0] - c.pts[i0][0]) * c.nx[i0] + (q[1] - c.pts[i0][1]) * c.nz[i0] < 0 ? -1 : 1, junk = [];
  for (const m of [300, 200, 100, 0]) { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = '#1450c8'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#fff'; x.lineWidth = 12; x.strokeRect(10, 10, 236, 236); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 100px Barlow, Arial, sans-serif'; x.fillText('PITS', 128, 116);
    if (m) { x.font = '800 92px Barlow, Arial, sans-serif'; x.fillText(String(m), 128, 212); } else { x.save(); x.translate(128, 178); x.scale(side, 1); x.beginPath(); x.moveTo(-80, -16); x.lineTo(20, -16); x.lineTo(20, -46); x.lineTo(84, 0); x.lineTo(20, 46); x.lineTo(20, 16); x.lineTo(-80, 16); x.fill(); x.restore(); }
    const map = new T.CanvasTexture(cv); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; const mat = new T.MeshBasicMaterial({ map, toneMapped: false }), back = new T.MeshLambertMaterial({ color: 0x6b7075 }), g = new T.BoxGeometry(2.4, 2.4, .08), post = new T.BoxGeometry(.12, 1.2, .12), i = c.ix(Math.round((pits.entryS - m + (m ? 0 : 8)) / c.ds)), hw = Math.abs((k.hw?.[i] ?? c.hw)) || c.hw, o = side * (m ? hw + 3.4 : -(hw + 3.4)), X = c.pts[i][0] + c.nx[i] * o, Z = c.pts[i][1] + c.nz[i] * o, y = world.ground(X, Z), b = new T.Mesh(g, [back, back, back, back, mat, back]), p = new T.Mesh(post, back); b.position.set(X, y + 2.3, Z); p.position.set(X, y + .6, Z); b.rotation.y = p.rotation.y = c.yawC[i]; root.add(b, p); junk.push(map, mat, back, g, post); }
  scene.add(root); return () => { scene.remove(root); junk.forEach(j => j.dispose()); };
}
G.seeThrough = root => root.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = false; const f = m => { m = m.clone(); m.transparent = true; m.opacity = .28; m.depthWrite = false; return m; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); });
}
