// Small stand-ins that follow the contract: a flat world and simple vehicles. Used by the pure logic tests only.
function flat(h = () => 0) { return { HALF: 1536, y0: 0, ground: h, normal: () => [0, 1, 0], surface: () => ({ mu: .7, roll: .05, soft: .2 }), rocks: () => [] }; }
class Car {
  constructor(kind, o) { this.kind = kind; this.data = o.data; this.env = o.env; this.radius = 1; this.wheels = []; this.maxSteer = .6; this.reset(0, 0, 0); }
  reset(x, z, yaw) { Object.assign(this, { x, z, y: this.data.ground(x, z), vx: 0, vy: 0, vz: 0, yaw, pitch: 0, roll: 0, speed: 0, slip: 0, airborne: false, airTime: 0, state: 'ready', why: '', q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], energy: 1 }); }
  recover() { this.state = 'ready'; this.why = ''; }
  step(dt, u) {
    if (this.state === 'crashed') return; const g = this.env.g, mu = .7, f = [-Math.sin(this.yaw), -Math.cos(this.yaw)], r = [-f[1], f[0]]; let vf = this.vx * f[0] + this.vz * f[1], vs = this.vx * r[0] + this.vz * r[1];
    { if (!this.airborne) { let a = (u.gas || 0) * mu * g * .6 - (u.handbrake ? Math.sign(vf) * Math.min(mu * g, Math.abs(vf) / dt) : 0) - .05 * g * Math.sign(vf); a -= vf > .3 || !u.brake ? (u.brake || 0) * mu * g * .8 : 2 * u.brake; vf += a * dt; vs *= Math.exp(-6 * dt); const yr = -vf * Math.tan((u.steer || 0) * .6) / 1.3, m = mu * g / Math.max(Math.abs(vf), 1); this.yaw += Math.max(-m, Math.min(m, yr)) * dt; const F = [-Math.sin(this.yaw), -Math.cos(this.yaw)]; this.vx = F[0] * vf - F[1] * vs; this.vz = F[1] * vf + F[0] * vs; } }
    this.x += this.vx * dt; this.z += this.vz * dt; const h = this.data.ground(this.x, this.z);
    { const was = this.y; this.vy -= g * dt; this.y += this.vy * dt; if (this.y <= h + .02) { this.vy = Math.max(this.vy, (h - (this.gy ?? h)) / dt); this.y = Math.max(h, this.y); this.airborne = this.y > h + .02; } else this.airborne = this.y > h + .1; this.gy = h; }
    this.speed = Math.hypot(this.vx, this.vz); this.q = [0, Math.sin(this.yaw / 2), 0, Math.cos(this.yaw / 2)]; this.state = this.speed > .1 ? 'moving' : 'ready'; this.airTime = this.airborne ? this.airTime + dt : 0;
  }
}
const make = (kind, o) => new Car(kind, o);
module.exports = { flat, Car, make };
