// Flight physics for a 1.8 kg coaxial helicopter. No graphics here, so it can be tested alone.
// Units are SI. World axes: x east, y up, z south. Origin of the craft is at its feet.
{
const V = {                    // vehicle
  m: 1.8, R: 0.605,            // mass, rotor radius (1.21 m diameter)
  CTmax: 0,                    // set below from NASA's 30% thrust margin at 0.0145 kg/m3
  kInd: 1.15, eta: 0.8,        // estimates: induced-power factor, motor + gearbox efficiency
  kProf: 0,                    // set below so Mars hover draws NASA's typical 350 W
  avionics: 10,                // W, estimate
  CdA: 0.05,                   // m2, estimate: body and legs
  battWh: 25.02,               // 35.75 Wh usable minus the 10.73 Wh reserve
  contW: 480,                  // W, tested continuous battery load
  maxTilt: 25 * Math.PI / 180, // estimate
  vMax: 10, climbMax: 3,       // autopilot limits, m/s
  hardV: 2.5, hardH: 1.2       // touchdown limits, m/s (sideways limit is an estimate)
};
V.A = Math.PI * V.R ** 2;
const G_MARS = 3.71, RPM = 2537, vt = rpm => rpm * Math.PI / 30 * V.R;
V.CTmax = 1.3 * V.m * G_MARS / (0.0145 * V.A * vt(RPM) ** 2);
const W0 = V.m * G_MARS, rho0 = 0.0175;
V.kProf = (350 * V.eta - V.kInd * W0 * Math.sqrt(W0 / (2 * rho0 * V.A))) / (rho0 * V.A * vt(RPM) ** 3);

const WORLDS = {
  mars:  { g: 3.71, rho: 0.0160, a: Math.sqrt(1.3 * 8314.46 / 43.49 * 223), rpm: 2537, wind: 3 },
  earth: { g: 9.81, rho: 1.225,  a: 340.3, rpm: 520, wind: 3 }
};

// Any world: rotor speed is held by the first of three limits. 1. Blade tips stay at the share of the speed of sound they
// reach on Mars. 2. The battery can hold it. 3. No more thrust than 3 times the weight, to save power (estimate).
// Tilt is 25 degrees; in very thick air with little gravity that would be too slow, so up to 55 is allowed (estimate).
function envFor(e) {
  const o = { g: e.g, rho: e.rho || 0, a: e.a || 0, wind: e.wind || 0 };
  if (!(o.rho > 1e-6)) return { ...o, rho: 0, rpm: RPM, tilt: V.maxTilt };
  const W = V.m * o.g, tip = vt(RPM) / WORLDS.mars.a, per = V.CTmax * o.rho * V.A;
  o.rpm = e.rpm || Math.min(tip * (o.a || 1e9), Math.sqrt(3 * W / per)) / V.R * 30 / Math.PI;
  o.rpm = Math.min(o.rpm, rpmLimit(o.rho));
  o.tilt = e.tilt || Math.min(55 * Math.PI / 180, Math.max(V.maxTilt, Math.atan(0.5 * o.rho * V.CdA * V.vMax ** 2 / W)));
  return o;
}
const maxThrust = (rho, rpm) => V.CTmax * rho * V.A * vt(rpm) ** 2;
function induced(T, rho, vh, vc) {            // Glauert momentum theory
  if (!(rho > 0)) return 0;
  const h2 = Math.max(T, 0) / (2 * rho * V.A); let vi = Math.sqrt(h2);
  const c = Math.max(vc, -0.5 * vi);
  for (let i = 0; i < 12; i++) vi = 0.5 * vi + 0.5 * h2 / Math.max(Math.hypot(vh, c + vi), 1e-3);
  return vi;
}
function power(T, rho, rpm, vh = 0, vc = 0, ge = 1) {   // motor input, W
  const u = vt(rpm), mu = u > 1 ? vh / u : 0;
  const shaft = V.kInd * T * induced(T, rho, vh, vc) / ge + T * vc + V.kProf * rho * V.A * u ** 3 * (1 + 4.65 * mu * mu);
  return Math.max(shaft, 0) / V.eta;
}
// Fastest rotor speed the battery can hold with no lift: in thick air this is what limits you.
const rpmLimit = rho => !(rho > 0) ? Infinity : Math.cbrt(V.contW * V.eta / (V.kProf * rho * V.A)) / V.R * 30 / Math.PI;
const groundEffect = z => 1 / (1 - Math.min((V.R / (4 * Math.max(z + 0.33, 0.33))) ** 2, 0.3));  // Cheeseman-Bennett

// Exact answers for one time step t with a constant target. lag: first-order filter, returns [value, mean over the step].
// ease: critically damped second-order filter of rate w, returns [value, rate].
const lag = (x, to, tau, t) => { const k = Math.exp(-t / tau); return [to + (x - to) * k, to + (x - to) * tau / t * (1 - k)]; };
const ease = (x, r, to, w, t) => { const A = x - to, B = r + w * A, k = Math.exp(-w * t); return [to + (A + B * t) * k, (B - w * (A + B * t)) * k]; };

class Craft {
  constructor(ground, env = WORLDS.mars, rng = Math.random) { this.ground = ground; this.env = { ...env }; this.rng = rng; this.reset(0, 0, 0); }
  canFly() { const e = this.env; return e.rho > 0 && maxThrust(e.rho, Math.min(e.rpm, rpmLimit(e.rho))) > V.m * e.g; }
  reset(x, z, yaw) {
    Object.assign(this, { x, z, y: this.ground(x, z), vx: 0, vy: 0, vz: 0, yaw, yawR: 0, pitch: 0, roll: 0, pR: 0, rR: 0,
      rpm: 0, T: 0, Tmax: 0, P: 0, E: V.battWh, t: 0, dx: 0, dz: 0, wx: 0, wz: 0, gx: 0, gz: 0,
      state: 'landed', on: false, idle: 0, touch: 0, why: '', thr: 0, cut: false, hit: null, dist: 0, top: 0 });
  }
  slope(x = this.x, z = this.z) {
    const e = 1, g = this.ground;
    return Math.atan(Math.hypot(g(x + e, z) - g(x - e, z), g(x, z + e) - g(x, z - e)) / (2 * e));
  }
  // u: {fwd, right, up, turn} each -1..1, manual: bool
  step(dt, u) {                                           // the autopilot acts at least 240 times a second
    const n = Math.max(1, Math.ceil(dt * 240 - 1e-6)); let touch = 0;
    for (let i = 0; i < n; i++) { this.sub(dt / n, u); touch = Math.max(touch, this.touch); }
    this.touch = touch;
  }
  sub(dt, u) {
    const e = this.env, W = V.m * e.g, tilt = e.tilt || V.maxTilt, rnd = this.rng;
    if (this.state === 'crashed') { this.rpm *= Math.exp(-dt * 3); this.P = 0; this.T = 0; return; }
    // Manual: up/down moves a throttle lever that stays where you leave it, like a real transmitter.
    if (u.manual && this.E > 0) { this.thr = Math.max(0, Math.min(1, this.thr + u.up * 0.35 * dt)); if (u.up > 0.05) this.cut = false; this.on = this.thr > 0.02 && !this.cut; }
    else if (u.up > 0.05 && this.E > 0) { this.on = true; this.cut = false; }
    const target = this.on ? Math.min(e.rpm, rpmLimit(e.rho)) : 0;
    this.rpm = lag(this.rpm, target, 0.9, dt)[0];
    // Move half a step, take the forces there, change the speed, move the other half: exact for constant gravity.
    const half = () => { this.x += this.vx * dt / 2; this.y += this.vy * dt / 2; this.z += this.vz * dt / 2; };
    if (this.state === 'flying') half();
    // wind: steady part from the west plus a gust that wanders (Ornstein-Uhlenbeck, 2.5 s memory)
    const s = e.wind * 0.25, q = Math.sqrt(2 * dt / 2.5), n = () => (rnd() + rnd() + rnd() - 1.5) * 2;
    this.gx += -this.gx * dt / 2.5 + s * q * n(); this.gz += -this.gz * dt / 2.5 + s * q * n();
    const agl = this.y - this.ground(this.x, this.z);
    const shear = Math.min(1, Math.log(1 + Math.max(agl, 0) / 0.01) / Math.log(1 + 10 / 0.01));
    this.wx = (e.wind + this.gx) * shear; this.wz = this.gz * shear;

    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fx;
    const ge = groundEffect(agl), spun = this.rpm > 0.9 * target && this.on;
    this.Tmax = maxThrust(e.rho, this.rpm) * ge;
    const dead = this.E <= 0, flying = this.state === 'flying';
    let tp = 0, tr = 0, Tc = 0;
    const cosT = 1 / Math.sqrt(1 + Math.tan(this.pitch) ** 2 + Math.tan(this.roll) ** 2);
    const up = dead ? -0.35 : u.up;
    if (u.manual && !dead) {
      tp = u.fwd * tilt; tr = u.right * tilt;
      Tc = this.thr * this.Tmax;                                // nothing holds height for you
    } else {
      const L = V.vMax, cf = u.fwd * L, cr = u.right * L, k = Math.min(1, 1 / Math.max(1, Math.hypot(u.fwd, u.right)));
      // sticks centred: brake, then hold the spot where it stopped
      let hx = 0, hz = 0; if (Math.abs(u.fwd) + Math.abs(u.right) > 0.02 || !flying) this.spot = null; else if (!this.spot && Math.hypot(this.vx, this.vz) < 0.5) this.spot = [this.x, this.z];
      if (this.spot) { hx = 0.7 * (this.spot[0] - this.x); hz = 0.7 * (this.spot[1] - this.z); const d = Math.hypot(hx, hz); if (d > 1) { hx /= d; hz /= d; } }
      const ex = (fx * cf + rx * cr) * k + hx - this.vx, ez = (fz * cf + rz * cr) * k + hz - this.vz;
      const lim = e.g * Math.tan(tilt);
      let ax = 1.8 * ex + this.dx, az = 1.8 * ez + this.dz;   // dx, dz: cancel measured drag
      const am = Math.hypot(ax, az);
      if (am > lim) { ax *= lim / am; az *= lim / am; }
      if (flying) { tp = Math.atan((ax * fx + az * fz) / e.g); tr = Math.atan((ax * rx + az * rz) / e.g); }
      let vc = up * V.climbMax; if (vc < 0 && agl < 4) vc = Math.max(vc, -0.4 - agl * 0.4);   // gentle flare
      Tc = V.m * (e.g + 2.5 * (vc - this.vy)) / cosT;
      if (!flying && up <= 0.05) Tc = 0;
    }
    if (!spun && !flying) Tc = 0;
    Tc = Math.max(0, Math.min(Tc, this.Tmax));
    const [Tend, Tmean] = lag(this.T, Tc, 0.08, dt), T = Math.min(Tmean, this.Tmax);   // T: mean thrust over this step
    this.T = Math.min(Tend, this.Tmax);
    // attitude: critically damped second-order response, 5 rad/s
    const w = 5;
    const pm = ease(this.pitch, this.pR, tp, w, dt / 2)[0], rm = ease(this.roll, this.rR, tr, w, dt / 2)[0];   // half-way through the step
    [this.pitch, this.pR] = ease(this.pitch, this.pR, tp, w, dt); [this.roll, this.rR] = ease(this.roll, this.rR, tr, w, dt);
    const [yr, ym] = lag(this.yawR, flying ? -u.turn * 1.4 : 0, 0.25, dt); this.yawR = yr; this.yaw += ym * dt;

    const a = Math.tan(pm), b = Math.tan(rm), c = 1 / Math.sqrt(1 + a * a + b * b);
    const ux = this.vx - this.wx, uz = this.vz - this.wz, us = Math.hypot(ux, this.vy, uz), uh = Math.hypot(ux, uz);
    const body = 0.5 * e.rho * V.CdA * us, rot = uh > 0.01 ? 0.5 * T / Math.max(vt(this.rpm), 5) : 0; // rotor drag, estimate
    const Fx = T * c * (fx * a + rx * b) - (body + rot) * ux, Fz = T * c * (fz * a + rz * b) - (body + rot) * uz;
    this.dx = (body + rot) * ux / V.m; this.dz = (body + rot) * uz / V.m;
    const Fy = T * c - W - body * this.vy;
    this.P = this.rpm > 5 ? power(T, e.rho, this.rpm, uh, this.vy, ge) + V.avionics : 0;
    this.E = Math.max(0, this.E - this.P * dt / 3600);
    this.touch = 0;
    if (!flying) {
      if (Fy > 0 && this.on) this.state = 'flying';
      else {
        this.idle = u.up > 0.05 ? 0 : this.idle + dt; if ((this.idle > 2.5 && !u.manual) || dead) this.on = false;
        this.vx = this.vy = this.vz = 0; return;
      }
    }
    this.idle = 0; this.t += dt;
    this.vx += Fx / V.m * dt; this.vy += Fy / V.m * dt; this.vz += Fz / V.m * dt;
    if (flying) half(); else { this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt; }
    const vh = Math.hypot(this.vx, this.vz); this.dist += vh * dt;
    const g = this.ground(this.x, this.z), h = this.y - g; this.top = Math.max(this.top, h);
    // rotor tips against rising ground
    for (let i = 0; i < 8 && h < 3; i++) {
      const q = i * Math.PI / 4, tx = Math.cos(q) * V.R, tz = Math.sin(q) * V.R;
      const lean = -(tx * fx + tz * fz) * a - (tx * rx + tz * rz) * b;
      if (this.ground(this.x + tx, this.z + tz) > this.y + 0.33 + lean) return this.crash('A rotor blade hit the ground.');
    }
    if (h <= 0) {
      // speed into the surface, not straight down, so skimming a slope is judged fairly
      const d = 1, gxs = (this.ground(this.x + d, this.z) - this.ground(this.x - d, this.z)) / 2, gzs = (this.ground(this.x, this.z + d) - this.ground(this.x, this.z - d)) / 2;
      const into = -(this.vy - this.vx * gxs - this.vz * gzs) / Math.sqrt(1 + gxs * gxs + gzs * gzs);
      this.y = g; this.touch = into;
      if (into > V.hardV) return this.crash(`Hit the ground at ${into.toFixed(1)} m/s. The legs absorb up to 2.5.`);
      if (vh > V.hardH) return this.crash(`Touched down moving sideways at ${vh.toFixed(1)} m/s and tipped over.`);
      if (Math.atan(Math.hypot(gxs, gzs)) > 25 * Math.PI / 180) return this.crash('The slope is too steep to stand on.');
      if (u.manual && !dead ? this.T * c < W : up <= 0.05) { this.state = 'landed'; this.T = 0; this.vx = this.vz = this.pitch = this.roll = this.pR = this.rR = 0; }
      this.vy = Math.max(0, this.vy);
    }
  }
  cutMotors() { this.on = false; this.cut = true; this.thr = 0; }   // rotors coast down; climbing again restarts them
  crash(why) {
    const v = Math.hypot(this.vx, this.vy, this.vz), into = Math.max(this.touch, 0), g = this.env.g;
    // Low-speed impact into loose grains (Uehara et al. 2003). Soil values are estimates: 1500 kg/m3, friction 0.6.
    const D = 0.165, rb = V.m / (0.136 * 0.163 * 0.195), rg = 1500, mu = 0.6, H = into * into / (2 * g);
    this.hit = { v, into, vx: this.vx, vy: this.vy, vz: this.vz, rpm: this.rpm, J: 0.5 * V.m * v * v,
      depth: 0.14 / mu * Math.sqrt(rb / rg) * D ** (2 / 3) * H ** (1 / 3), wide: 0.9 * (rb / (rg * mu * mu)) ** 0.25 * D ** 0.75 * H ** 0.25 };
    this.state = 'crashed'; this.why = why; this.on = false; this.vx = this.vy = this.vz = 0; this.y = Math.max(this.y, this.ground(this.x, this.z)); }
}
globalThis.Sim = { V, WORLDS, envFor, Craft, maxThrust, power, rpmLimit, vt };
}
