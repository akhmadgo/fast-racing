// Things drawn on the circuit for the player: the driving line with its braking colours, and the see-through look of the ghost car.
{ globalThis.G ??= {};
const N = 46, STEP = 2, COL = [0x59c8ff, 0xffd23f, 0xff4b3a];       // fine, ease off, brake
G.makeRaceView = (scene, world, ev) => {
  const T = G.THREE, s = new T.Shape(); s.moveTo(-.55, -.9); s.lineTo(0, -.3); s.lineTo(.55, -.9); s.lineTo(.55, .3); s.lineTo(0, .9); s.lineTo(-.55, .3); s.closePath();
  const g = new T.ShapeGeometry(s).rotateX(-Math.PI / 2), m = new T.MeshBasicMaterial({ transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false }), mesh = new T.InstancedMesh(g, m, N);
  mesh.frustumCulled = false; mesh.renderOrder = 2; const M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), p = new T.Vector3(), k = new T.Vector3(), c = COL.map(h => new T.Color(h)); for (let i = 0; i < N; i++) mesh.setColorAt(i, c[0]); scene.add(mesh);
  return {
    // help: 'full' whole line, 'some' only where you must slow down, 'off' nothing
    update(help) {
      const on = help !== 'off' && ev.rules && ev.state !== 'done'; mesh.visible = !!on; if (!on) return;
      const L = ev.rules.guide(N, STEP); mesh.count = L.length; L.forEach((o, i) => { const show = help !== 'some' || o.k > 0 || ev.pit, y = world.ground(o.x, o.z), fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw), size = !show ? 0 : Math.min(1, (N - i) / 8) * (1 + i * .012); e.set(Math.atan2(world.ground(o.x + fx * 2, o.z + fz * 2) - y, 2), o.yaw, 0); M.compose(p.set(o.x, y + .04, o.z), q.setFromEuler(e), k.setScalar(size)); mesh.setMatrixAt(i, M); mesh.setColorAt(i, c[o.k]); });
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    },
    dispose() { scene.remove(mesh); g.dispose(); m.dispose(); mesh.dispose(); }
  };
};
G.seeThrough = root => root.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = false; const f = m => { m = m.clone(); m.transparent = true; m.opacity = .28; m.depthWrite = false; return m; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); });
}
