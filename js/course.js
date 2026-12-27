// What marks the course in the world: gates, rings, landing pads and side markers. The next gate is bright, the rest are dim.
{ globalThis.G ??= {};
// On the asphalt circuit the road is painted, so there are no posts: only the start lights, and arrows on the road that show the line and when to brake.
function circuitView(scene, data, ev) {
  const T = G.THREE, root = new T.Group(), N = 30, guide = (data.cfg?.circuit || G.Circuit).makeGuide(ev); scene.add(root); let lastS = 0;
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1.3, 0, .75, 0, 0, -.75, 0, 0, .15, 1.3, 0, .75], 3)); g.setIndex([0, 2, 1, 2, 3, 1]);
  const m = new T.MeshBasicMaterial({ transparent: true, opacity: .9, depthWrite: false, side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), o = new T.InstancedMesh(g, m, N), COL = [0x37d67a, 0xffc62b, 0xff3b30].map(c => new T.Color(c)), M4 = new T.Matrix4(), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(); o.frustumCulled = false; o.renderOrder = 1; for (let i = 0; i < N; i++) o.setColorAt(i, COL[0]); root.add(o);
  return { root, plumb: null,
    update(p) {
      data.setLights?.(ev.lights ? ev.lights.on : (ev.state === 'countdown' ? Math.min(5, Math.floor((3 - ev.countdown) / .6) + 1) : 0));      // one light after another; all out means go
      if (ev.racing) { o.visible = false; return; }
      const w = data.where(p.x, p.z), me = ev.units?.find(u => u.player), lost = !w || !guide || ev.state === 'done' || me?.missed || ev.wrongWay || Math.abs(w.d) > w.hw + 12, v = Math.hypot(p.vx, p.vz); ev.turn = lost ? null : guide.turn(w.s, v); if (w) lastS = w.s; ev.back = lost && guide && ev.state !== 'done' && !me?.missed ? guide.at(lastS + 25) : null; o.visible = !lost && G.settings?.hints !== false; if (!o.visible) return;
      const step = 7, s0 = Math.ceil((w.s + 9) / step) * step, reach = Math.min(200, 45 + v * 2.2); let n = 0;
      for (let s = s0; s < w.s + reach && n < N; s += step) { const q = guide.at(s), h = data.ground(q.x, q.z), e = data.normal(q.x, q.z); Y.set(...e); Z.set(-q.tx, 0, -q.tz); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); const k = 1 + (s - w.s) / 160; M4.makeBasis(X.multiplyScalar(k), Y, Z.multiplyScalar(k * 1.6)).setPosition(q.x, h + .035, q.z); o.setMatrixAt(n, M4); o.setColorAt(n, COL[guide.state(s, v)]); n++; }
      o.count = n; o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; },
    dispose() { data.setLights?.(0); scene.remove(root); g.dispose(); m.dispose(); o.dispose(); } };
}
G.makeCourseView = (scene, data, ev) => {
  if (data.track && ev.course) return circuitView(scene, data, ev);
  const T = G.THREE, root = new T.Group(), junk = [], own = o => (junk.push(o), o); scene.add(root);
  const cssv = (document.documentElement.dataset.world = ev.def.world, getComputedStyle(document.documentElement).getPropertyValue('--hot').trim()), HOT = new T.Color(cssv || '#ff7a2e'); const post = own(new T.MeshStandardMaterial({ color: G.WORLDS[ev.def.world]?.gates?.[0] ?? 0xe9e6df, roughness: .55 })), dim = own(new T.MeshStandardMaterial({ color: G.WORLDS[ev.def.world]?.gates?.[1] ?? 0x9aa3aa, roughness: .7 })), hot = own(new T.MeshBasicMaterial({ color: HOT, toneMapped: false, fog: false })), glow = own(new T.MeshBasicMaterial({ color: HOT, transparent: true, opacity: .28, side: T.DoubleSide, depthWrite: false, toneMapped: false, fog: false }));
  const pole = own(new T.CylinderGeometry(.07, .09, 1, 10)), bar = own(new T.BoxGeometry(1, .5, .06)), foot = own(new T.CylinderGeometry(.35, .42, .12, 16)), drone = ev.def.vehicle === 'drone', add = (g, m, p, x, y, z) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const gates = ev.gates.map((g, i) => {
    const o = new T.Group(), parts = [], pad = ['pad', 'land', 'drop', 'pickup', 'finish'].includes(g.kind) && drone && ['land', 'deliver'].includes(ev.def.kind); o.position.set(g.x, 0, g.z); root.add(o);
    if (pad || drone && i === 0 && !ev.course) {                          // ring that lies on the ground, following its slope
      const R = g.width / 2, n = 96, p = [], ix = []; for (let k = 0; k <= n; k++) for (const r of [R - .16, R + .16]) { const a = k / n * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; p.push(x, data.ground(g.x + x, g.z + z) + .05, z); }
      for (let k = 0; k < n; k++) { const q = k * 2; ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } const b = own(new T.BufferGeometry()); b.setAttribute('position', new T.Float32BufferAttribute(p, 3)); b.setIndex(ix); b.computeVertexNormals(); const m = new T.Mesh(b, dim); m.material.side = T.DoubleSide; o.add(m); parts.push(m);
      const beam = new T.Mesh(own(new T.CylinderGeometry(.14, .14, 60, 8, 1, true)), glow); beam.position.y = data.ground(g.x, g.z) + 30; o.add(beam); return { g, o, parts, beam };
    }
    if (drone) { const t = add(own(new T.TorusGeometry(g.width / 2, .13, 12, 72)), dim, o, 0, g.y, 0); o.rotation.y = g.yaw; parts.push(t); const y = data.ground(g.x, g.z), h = g.y - g.width / 2 - y; if (h > .2) { const s = add(pole, post, o, 0, y + h / 2, 0); s.scale.y = h; } return { g, o, parts }; }
    const W = g.width / 2, c = Math.cos(g.yaw), s = Math.sin(g.yaw), ys = [-1, 1].map(q => data.ground(g.x + c * W * q, g.z - s * W * q)), top = Math.max(...ys) + 4.4; o.rotation.y = g.yaw;
    [-1, 1].forEach((q, k) => { const p = add(pole, post, o, W * q, (ys[k] + top) / 2, 0); p.scale.y = top - ys[k]; add(foot, post, o, W * q, ys[k] + .05, 0); const f = add(bar, dim, o, W * q, top - .9, 0); f.scale.set(.32, 3.4, 5); parts.push(f); });
    const wide = i === 0 || g.kind === 'finish'; const b = add(bar, dim, o, 0, top - .1, 0); b.scale.set(W * 2, wide ? 1.7 : .55, 1); parts.push(b); return { g, o, parts };
  });
  // small stakes along both edges, so the way ahead reads from the driver's seat
  data.courseView?.(ev); const c = ev.course; if (c && !drone && !data.courseView) { const L = []; for (let i = 0, q = Math.max(4, Math.round(24 / c.ds)); i < c.n; i += q) for (const s of [-1, 1]) L.push([c.pts[i][0] + c.nx[i] * (c.hw + 1) * s, c.pts[i][1] + c.nz[i] * (c.hw + 1) * s, s]);
    const g = own(new T.CylinderGeometry(.035, .05, 1.1, 6)), cap = own(new T.BoxGeometry(.13, .26, .13)), a = new T.InstancedMesh(g, post, L.length), b = new T.InstancedMesh(cap, own(new T.MeshStandardMaterial({ roughness: .5, emissiveIntensity: .35, emissive: 0x552200 })), L.length), m = new T.Matrix4(), k = new T.Color();
    L.forEach(([x, z, s], i) => { const y = data.ground(x, z); a.setMatrixAt(i, m.makeTranslation(x, y + .5, z)); b.setMatrixAt(i, m.makeTranslation(x, y + 1.1, z)); b.setColorAt(i, k.set(s > 0 ? 0xff7a2e : 0xf4f1ea)); }); a.castShadow = b.castShadow = true; a.computeBoundingSphere(); b.computeBoundingSphere(); root.add(a, b); junk.push(a, b); }
  const drop = own(new T.LineBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: .75, toneMapped: false })), lg = own(new T.BufferGeometry()); lg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(6), 3)); const plumb = new T.Line(lg, drop); plumb.frustumCulled = false; plumb.visible = false; root.add(plumb);
  let was = -1;
  return { root, plumb,
    update(p) {
      const n = ev.state === 'done' ? -1 : ev.next; if (n !== was) { gates.forEach((q, i) => { q.parts.forEach(m => m.material = i === n ? hot : dim); if (q.beam) q.beam.visible = i === n; }); was = n; }
      if (p.kind === 'drone') { const y = data.ground(p.x, p.z), a = lg.attributes.position; plumb.visible = p.state !== 'crashed' && p.y - y > .6; a.setXYZ(0, p.x, p.y, p.z); a.setXYZ(1, p.x, y + .03, p.z); a.needsUpdate = true; }
    },
    dispose() { scene.remove(root); junk.forEach(o => o.dispose()); } };
};
}
