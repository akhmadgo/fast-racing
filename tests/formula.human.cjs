// A stand-in for a keyboard beginner: keys are fully down or up, pass through the same ramps as in js/ui.js, are chosen 0.25 s late from what
// is seen on the road ahead, and gas is held most of the time. Looks at the middle of the road, not at the racing line.
// lead: seconds by which the driver expects the turn of the car to go on; needed without the full help, where the car does not straighten itself.
module.exports = function human(ev, u, { delay = 0.25, look = 0.9, dead = 0.06, care = 0.62, seed = 1, lead = 0 } = {}) {
  const v = u.vehicle, c = ev.course, ax = { gas: 0, brake: 0, steer: 0 }, q = [], rng = G.rng(seed); let key = { gas: 0, brake: 0, steer: 0 }, t = 0, next = 0;
  const go = (n, to, up, down, dt) => { const w = ax[n], r = (Math.abs(to) > Math.abs(w) && to * w >= 0 ? up : down) * dt; ax[n] = Math.abs(to - w) <= r ? to : w + Math.sign(to - w) * r; return ax[n]; };
  const drive = dt => { t += dt;
    if (t >= next) { next = t + 0.08 + 0.06 * rng();           // decides 7 to 12 times a second
      const s = Math.max(v.speed, 4), j = c.ix(u.i + Math.max(2, Math.round(s * look / c.ds))); let lane = 0, slow = false;
      for (const o of ev.units) if (o !== u) { const w = o.vehicle, dx = w.x - v.x, dz = w.z - v.z, f = -(dx * v.M[6] + dz * v.M[8]), r = dx * v.M[0] + dz * v.M[2]; if (f > 0 && f < 12 + s * 1.2 && Math.abs(r) < 2.6) { lane = o.lat > 0 ? -3.4 : 3.4; if (f < 7 + Math.max(0, s - w.speed) * 1.1 && Math.abs(r) < 2) slow = true; } }      // goes round a car in front, or lifts
      const al = Math.atan2(-(c.pts[j][0] + c.nx[j] * lane - v.x), -(c.pts[j][1] + c.nz[j] * lane - v.z)) - v.yaw, a = Math.atan2(Math.sin(al), Math.cos(al)) + (rng() - 0.5) * 0.02 - (v.oy || 0) * lead, was = q.length ? q[q.length - 1][1].steer : 0;
      const steer = Math.abs(a) < (was ? dead * 0.5 : dead) ? 0 : -Math.sign(a); let brake = slow ? 1 : 0;
      for (let d = 0; d < s * 3; d += c.ds) { let k = 0; for (let e = -3; e <= 3; e++) { const i = c.ix(u.i + Math.round(d / c.ds) + e), p = c.ix(i + 3), m = c.ix(i - 3); k += Math.atan2(Math.sin(c.yawC[p] - c.yawC[m]), Math.cos(c.yawC[p] - c.yawC[m])) / (6 * c.ds) / 7; } k = Math.max(Math.abs(k), 1e-4);
        let safe = 8; for (let n = 0; n < 12; n++) safe = Math.min(90, Math.sqrt(care * G.FORMULA.grip(safe, ev.env) / k)); if (s > safe + 1 && (s * s - safe * safe) / (2 * Math.max(d, 1)) > 0.5 * G.FORMULA.decel(s, ev.env)) brake = 1; }
      q.push([t + delay, { gas: brake ? 0 : 1, brake, steer }]); }
    while (q.length && q[0][0] <= t) key = q.shift()[1];
    return { gas: go('gas', key.gas, 20, 30, dt), brake: go('brake', key.brake, 20, 30, dt), steer: go('steer', key.steer, 30, 30, dt), handbrake: false, lean: 0 }; };
  Object.defineProperty(drive, 'key', { get: () => key }); return drive;      // key: what is held down now, for real key presses
};
