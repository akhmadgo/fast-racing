// Small stand-ins that follow the contract: a flat or Mars-height world and simple vehicles. Used by the pure logic tests only.
const L = require('./race.lib.cjs');
function flat(h = () => 0) { return { HALF: 1536, y0: 0, ground: h, normal: () => [0, 1, 0], surface: () => ({ mu: .7, roll: .05, soft: .2 }), rocks: () => [] }; }
function marsHeights() { const p = L.readPng('data/mars/height.png'), N = p.width, H = new Float32Array(N * N); for (let i = 0; i < H.length; i++) H[i] = (p.data[i * 4] * 256 + p.data[i * 4 + 1]) * .01 - 50;
  return flat((x, z) => { const u = Math.max(0, Math.min(N - 1.001, x / 2 + N / 2 - .5)), v = Math.max(0, Math.min(N - 1.001, z / 2 + N / 2 - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b; }); }
class Car {
  constructor(kind, o) { this.kind = kind; this.data = o.data; this.env = o.env; this.radius = 1; this.wheels = []; this.maxSteer = .6; this.reset(0, 0, 0); }
  reset(x, z, yaw) { Object.assign(this, { x, z, y: this.data.ground(x, z), vx: 0, vy: 0, vz: 0, yaw, pitch: 0, roll: 0, speed: 0, slip: 0, airborne: false, airTime: 0, state: 'ready', why: '', q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], energy: 1 }); }
  recover() { this.state = 'ready'; this.why = ''; }
  step(dt, u) {
    if (this.state === 'crashed') return; const g = this.env.g, mu = .7, f = [-Math.sin(this.yaw), -Math.cos(this.yaw)], r = [-f[1], f[0]]; let vf = this.vx * f[0] + this.vz * f[1], vs = this.vx * r[0] + this.vz * r[1];
    if (this.kind === 'drone') { const k = Math.min(1, 1 / Math.max(1, Math.hypot(u.fwd, u.right))), lim = g * .46; let ax = .9 * ((f[0] * u.fwd + r[0] * u.right) * k * 10 - this.vx), az = .9 * ((f[1] * u.fwd + r[1] * u.right) * k * 10 - this.vz); const m = Math.hypot(ax, az); if (m > lim) { ax *= lim / m; az *= lim / m; }
      if (!this.airborne && u.up > .05) this.airborne = true; if (this.airborne) { this.vx += ax * dt; this.vz += az * dt; this.vy += (u.up * 3 - this.vy) * 2 * dt; this.yaw -= u.turn * 1.4 * dt; } }
    else { if (!this.airborne) { let a = (u.gas || 0) * mu * g * .6 - (u.handbrake ? Math.sign(vf) * Math.min(mu * g, Math.abs(vf) / dt) : 0) - .05 * g * Math.sign(vf); a -= vf > .3 || !u.brake ? (u.brake || 0) * mu * g * .8 : 2 * u.brake; vf += a * dt; vs *= Math.exp(-6 * dt); const yr = -vf * Math.tan((u.steer || 0) * .6) / 1.3, m = mu * g / Math.max(Math.abs(vf), 1); this.yaw += Math.max(-m, Math.min(m, yr)) * dt; const F = [-Math.sin(this.yaw), -Math.cos(this.yaw)]; this.vx = F[0] * vf - F[1] * vs; this.vz = F[1] * vf + F[0] * vs; } }
    this.x += this.vx * dt; this.z += this.vz * dt; const h = this.data.ground(this.x, this.z);
    if (this.kind === 'drone') { this.y += this.vy * dt; if (this.y <= h) { this.y = h; this.vy = 0; if (u.up <= .05) { this.airborne = false; this.vx = this.vz = 0; } } }
    else { const was = this.y; this.vy -= g * dt; this.y += this.vy * dt; if (this.y <= h + .02) { this.vy = Math.max(this.vy, (h - (this.gy ?? h)) / dt); this.y = Math.max(h, this.y); this.airborne = this.y > h + .02; } else this.airborne = this.y > h + .1; this.gy = h; }
    this.speed = Math.hypot(this.vx, this.vz); this.q = [0, Math.sin(this.yaw / 2), 0, Math.cos(this.yaw / 2)]; this.state = this.speed > .1 ? 'moving' : 'ready'; this.airTime = this.airborne ? this.airTime + dt : 0;
  }
}
const make = (kind, o) => new Car(kind, o);
module.exports = { flat, marsHeights, Car, make };
