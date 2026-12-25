// Cameras. Ground vehicles: chase, driver's eyes, wide. Drone: standing pilot, follow, onboard, from above.
{ globalThis.G ??= {};
G.VIEWS = { ground: ['Chase view', "Driver's view", 'Wide view'], drone: ['Pilot view', 'Follow view', 'Drone camera', 'Top view'] };
G.makeCameras = cam => {
  const T = G.THREE, p = new T.Vector3(), t = new T.Vector3(), tmp = new T.Vector3(), qa = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), UP = new T.Vector3(0, 1, 0);
  const s = { view: 0, orbit: 0, lift: 0, zoom: 1, snap: true, yaw: 0, gy: 0, gp: 0, shake: 0, home: null, near: 8 };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = (dt, k) => s.snap ? 1 : 1 - Math.exp(-dt * k);
  const aboveGround = (v, d, h) => { const g = d.ground(v.x, v.z) + h; if (v.y < g) v.y = g; };
  function drive(dt, v, d, calm, eye) {
    const hv = Math.hypot(v.vx, v.vz), travel = hv > 3 ? Math.atan2(-v.vx, -v.vz) : v.yaw, off = wrap(travel - v.yaw);
    const want = v.yaw + (Math.abs(off) < 1.6 ? off * Math.min(.55, hv / 25) : 0); s.yaw += wrap(want - s.yaw) * ease(dt, v.airborne ? 2.2 : 5);
    let fov = 58 + Math.min(16, hv * .55);
    if (s.view === 1) {                                        // driver's eyes
      const seat = eye || (v.kind === 'buggy' ? [0, 1.32, .1] : [0, 1.44, .28]); tmp.set(...seat); qa.set(...v.q); p.copy(tmp.applyQuaternion(qa)).add(t.set(v.x, v.y, v.z)); cam.position.copy(p);
      cam.quaternion.slerp(qa.multiply(new T.Quaternion().setFromEuler(e.set(s.lift - .06, s.orbit, 0))), ease(dt, calm ? 10 : 22)); fov = 74;
    } else {
      const wide = s.view === 2, dist = (wide ? 13 : 5.6) * s.zoom, a = s.yaw + s.orbit, up = (wide ? 4.6 : 2.15) * s.zoom + s.lift * dist;
      tmp.set(v.x + Math.sin(a) * dist, v.y + up, v.z + Math.cos(a) * dist); aboveGround(tmp, d, .8); p.lerp(tmp, ease(dt, 9)); if (s.snap) p.copy(tmp);
      // do not let quick acceleration leave the vehicle behind
      const lag = p.distanceTo(t.set(v.x, v.y + .8, v.z)), mx = dist * 1.55; if (lag > mx) p.sub(t).multiplyScalar(mx / lag).add(t); aboveGround(p, d, .6); cam.position.copy(p);
      if (s.shake > .002 && !calm) { cam.position.x += (Math.random() - .5) * s.shake; cam.position.y += (Math.random() - .5) * s.shake; }
      cam.up.copy(UP); t.set(v.x - Math.sin(a) * 2.6, v.y + 1.05, v.z - Math.cos(a) * 2.6); cam.lookAt(t);
    }
    s.shake *= Math.exp(-dt * 6); s.near = p.distanceTo(t.set(v.x, v.y, v.z)); return { fov, shift: 0 };
  }
  function fly(dt, v, d, calm, held) {
    const c = t.set(v.x, v.y + .3, v.z), crashed = v.state === 'crashed'; let fov = 58;
    if (s.view === 0) {                                        // the pilot stands still and turns their head
      s.home ||= { x: v.x + Math.sin(v.yaw) * 9, z: v.z + Math.cos(v.yaw) * 9 }; cam.position.set(s.home.x, d.ground(s.home.x, s.home.z) + 1.7, s.home.z);
      const X = c.x - cam.position.x, Y = c.y - cam.position.y, Z = c.z - cam.position.z, D = Math.hypot(X, Y, Z), ty = Math.atan2(-X, -Z), tp = Math.atan2(Y, Math.hypot(X, Z)), up = Math.max(0, tp) * 180 / Math.PI;
      s.close = (s.close ?? 8) + ((crashed ? 3 : 8) - (s.close ?? 8)) * (crashed ? ease(dt, 2.2) : 1);
      fov = Math.min(80, Math.max(Math.min(58, Math.max(3.5, 2 * Math.atan(s.close / D) * 180 / Math.PI)), up * 1.7 + 6));
      const vf = fov * Math.PI / 180, sm = innerWidth < 600, spot = (sm ? .1 : .27) + .46 * Math.min(1, Math.max(0, tp) / .7), aim = tp - Math.atan((spot - (held ? sm ? .04 : .38 : 0)) * Math.tan(vf / 2));
      if (s.snap) { s.gy = ty; s.gp = aim; } else { const q = wrap(ty - s.gy), l = vf * Math.min(.42, cam.aspect * .3); s.gy += (Math.abs(q) > l ? (q - Math.sign(q) * l) * (1 - Math.exp(-dt * 10)) : 0) + q * dt * .12; s.gp += wrap(aim - s.gp) * (1 - Math.exp(-dt * 9)); }
      cam.quaternion.setFromEuler(e.set(s.gp + s.lift * .3, s.gy + s.orbit, 0));
    } else if (s.view === 1) {
      const a = v.yaw + s.orbit, l = .24 + s.lift, r = 5.2 * s.zoom; tmp.set(Math.sin(a) * Math.cos(l), Math.sin(l), Math.cos(a) * Math.cos(l)).multiplyScalar(r); p.lerp(tmp, ease(dt, 5)); if (s.snap) p.copy(tmp);
      cam.position.copy(c).add(p); aboveGround(cam.position, d, .3); cam.up.copy(UP); cam.lookAt(tmp.copy(c).setY(c.y + r * .1));
    } else if (s.view === 2) { cam.position.set(v.x - Math.sin(v.yaw) * .14, v.y + .2, v.z - Math.cos(v.yaw) * .14); cam.quaternion.setFromEuler(e.set(-v.pitch + .12 + s.lift, v.yaw + s.orbit, -v.roll)); fov = 72;
    } else { cam.position.set(v.x, v.y + 26 * s.zoom, v.z + .01); cam.up.set(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)); cam.lookAt(c); }
    s.near = cam.position.distanceTo(t.set(v.x, v.y, v.z)); return { fov, shift: held && s.view < 2 ? innerWidth < 600 ? .02 : .19 : 0 };
  }
  return { state: s, names: k => G.VIEWS[k === 'drone' ? 'drone' : 'ground'],
    next(kind) { s.view = (s.view + 1) % this.names(kind).length; s.orbit = s.lift = 0; s.snap = true; return this.names(kind)[s.view]; },
    reset(view = 0) { Object.assign(s, { view, orbit: 0, lift: 0, zoom: 1, snap: true, home: null, close: 8, shake: 0 }); },
    look(dx, dy) { s.orbit -= dx * .006; s.lift = Math.max(-.2, Math.min(1.1, s.lift + dy * .004)); },
    bump(k) { s.shake = Math.min(.25, s.shake + k); },
    update(dt, v, d, { calm = false, held = false, eye = null } = {}) {
      if (s.snap) s.yaw = v.yaw; const o = v.kind === 'drone' ? fly(dt, v, d, calm, held) : drive(dt, v, d, calm, eye);
      if (Math.abs(cam.fov - o.fov) > .01) cam.fov = s.snap || v.kind === 'drone' ? o.fov : cam.fov + (o.fov - cam.fov) * ease(dt, 4);
      if (o.shift) cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * o.shift, innerWidth, innerHeight); else cam.clearViewOffset();
      cam.updateProjectionMatrix(); s.snap = false; } };
};
}
