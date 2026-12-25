// The player on foot in a spacesuit: physics (runs in Node), mount and dismount rules, and the astronaut model.
// SI units. x east, y up, z south. walker.x,y,z is the point on the ground between the boots. yaw 0 faces north (-z).
//
// Where the numbers come from (full list with links in G.WALKER.sources, guesses in G.WALKER.estimates):
//  - Walk to run change at Froude number v^2 / (g L) = 0.5 (Kram, Domingo and Ferris 1997). Suited Apollo crews changed
//    near 0.36 to 0.48 (Carr and McGee 2009); unsuited people in real lunar gravity near 1.39 (De Witt 2014).
//  - Pressure suit: Apollo A7LB with backpack, 96 kg full, 7 h of life support plus 30 min of backup oxygen.
//  - Jump: a short tap on the Moon gives John Young's Apollo 16 jump, 1.17 m/s, 0.42 m, 1.45 s. Holding pushes from deeper knees.
// In the air only gravity and air drag act. A person who has left the ground cannot steer.
{
globalThis.G ??= {};
const { sqrt, abs, min, max, hypot, sin, cos, atan2, exp, PI, sign, floor: fl } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, num = v => Number.isFinite(+v) ? +v : 0, GE = 9.81;
const S = (label, url) => ({ label, url });

const LEG = 0.945, BODY = 75, HEIGHT = 1.75;             // leg = height / 1.85 as in Carr and McGee
const FR = 0.5, FR_TOP = 3.2;                            // Froude number at the walk-run change, and at top speed (estimate)
const R = 0.36, STEP = 0.35, REACH = 0.12;               // body radius, highest step taken without jumping, how far legs follow falling ground
const PMAX = 1500, PREST = 140, PMEAN = 270;             // W of body heat output: hardest steady effort, standing, mean of a moonwalk
const PUSH = 1600;                                       // N, both legs together
const SUITS = {
  // tap, full: how far the legs push in a short and in a full jump, m. cost: extra effort of moving the joints
  pressure: { name: 'Pressure suit', mass: 96, hours: 7, tap: 0.0884, full: 0.20, cost: 1.2, stride: 0.8 },
  cold: { name: 'Heated suit', mass: 35, hours: 7, tap: 0.09, full: 0.20, cost: 1.15, stride: 0.88 },
  light: { name: 'Light training suit', mass: 25, hours: 7, tap: 0.18, full: 0.35, cost: 1, stride: 1 }
};
const BACKUP = 1800;                                     // s of emergency oxygen after the main supply

// Speeds and jump for one world, in plain numbers. Everything the walker does follows from these.
const walkFacts = env => {
  const g = env.g, rho = env.rho || 0, breathable = env.breathable ?? abs(g - GE) < 0.06;
  const suit = SUITS[env.suit] || (rho < 0.6 ? SUITS.pressure : g < 6 ? SUITS.cold : SUITS.light), m = BODY + suit.mass;
  const walkRun = sqrt(FR * g * LEG), perMetre = 4 * m * g / GE * suit.cost;
  const run = max(walkRun * 1.15, min(sqrt(FR_TOP * g * LEG), (PMAX - PREST) / perMetre));
  const launch = d => sqrt(max(0.04, 2 * d * (PUSH / m - g)));
  const jump = launch(suit.full), tap = launch(suit.tap), k = sqrt(BODY / m);
  const T = 0.37 * (GE / g) ** 0.45, contact = min(0.27, T * 0.73);  // time of one running step, and the part with a boot on the ground
  return { g, rho, suit, breathable, mass: m, walkRun, walk: walkRun * 0.95, run, perMetre, tap, jump, jumpHeight: jump * jump / 2 / g, airTime: 2 * jump / g,
    safe: 6 * k, fatal: 12 * k, stepTime: T, contact, flight: T - contact, lope: g < 2.5 };
};

G.WALKER = {
  name: 'On foot', leg: LEG, radius: R, step: STEP, eye: 1.70, suits: SUITS, facts: walkFacts,
  sources: [
    S('Kram, Domingo and Ferris 1997: walk to run change in reduced gravity, Froude number about 0.5', 'https://ntrs.nasa.gov/citations/20040173033'),
    S('Carr and McGee 2009: gaits of 12 Apollo astronauts, suit masses, leg lengths', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2719915/'),
    S('De Witt and others 2014: walk to run change in real lunar gravity, 1.42 m/s without a suit', 'https://cob.silverchair.com/jeb/article-pdf/1883454/3200.pdf'),
    S('Apollo 11 Lunar Surface Journal: gaits, speeds and stopping on the Moon', 'https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.gaits.html'),
    S('Lunar Networks, quoting the Apollo Lunar Surface Journal: John Young jumped 0.42 m, 1.45 s off the ground', 'https://lunarnetworks.blogspot.com/2012/04/forty-years-ago-big-ol-navy-salute.html'),
    S('Apollo A7LB suit: 96 kg, 7 hours of life support, 30 minutes of backup', 'https://en.wikipedia.org/wiki/Apollo/Skylab_spacesuit'),
    S('Connolly and Carrier 2023: 776 Apollo bootprints, mean depth 7.6 mm', 'https://ntrs.nasa.gov/api/citations/20220018853/downloads/LPSC%202023%20Abstract_Connolly_Carrier_v2.pdf')],
  estimates: ['Top running speed, set at Froude number 3.2 and a body output of 1,500 W', 'Leg push of 1,600 N, and knee travel in a full jump', 'Running step time in low gravity',
    'Masses of the heated suit (35 kg) and the light training suit (25 kg)', 'Speed loss on slopes and in soft ground', 'Landing speeds that hurt: from 6 m/s without a suit, less with the extra suit mass',
    'Body heat output while walking and running, tuned to Apollo values of 326 to 429 W']
};

class Walker {
  constructor({ data, env, seed = 1 }) {
    Object.assign(this, { kind: 'walker', data, env, seed, radius: R, near: [], extra: [], vehicles: [], carrying: null });
    this.f = walkFacts(env); this.suit = this.f.suit; this.mass = this.f.mass; this.lim = (data.HALF || 1536) - 56; this.reset(0, 0, 0);
  }
  reset(x = 0, z = 0, yaw = 0) {
    Object.assign(this, { x: num(x), z: num(z), yaw: num(yaw), pitch: 0, vx: 0, vy: 0, vz: 0, grounded: true, gait: 0, cadence: 0, stance: 0.6, stepLength: 0, lift: 0, speed: 0, state: 'idle', why: '', hit: null,
      air: 1, reserve: BACKUP, health: 1, power: PREST, airTime: 0, lastAir: 0, top: 0, jumpHeight: 0, crouch: 0, landT: 9, impact: 0, stun: 0, slip: 0, ax: 0, az: 0, turn: 0, steps: 0, foot: null, dist: 0, held: false, fwd: 0, side: 0 });
    this.x = clamp(this.x, -this.lim, this.lim); this.z = clamp(this.z, -this.lim, this.lim); this.nx = 1e9; this.look(); this.free(); this.y = this.floor(this.x, this.z, 1e9); this.safe = [this.x, this.z]; return this;
  }
  // Stand up again on the last firm place. Keeps the air that is left, but never less than a tenth.
  recover() { const { air, yaw, carrying, dist, safe } = this; this.reset(safe[0], safe[1], yaw); this.air = max(air, 0.1); this.dist = dist; this.carrying = carrying; return this; }
  refill(dt = 1e9) { this.air = min(1, this.air + dt / 20); this.reserve = min(BACKUP, this.reserve + dt * 180); this.health = min(1, this.health + dt / 30); }   // full in 20 s, quicker than real life
  look() { if (hypot(this.x - this.nx, this.z - this.nz) < 1.5) return; this.nx = this.x; this.nz = this.z;
    this.near = (this.data.rocks ? this.data.rocks(this.x, this.z, 4) : []).map(o => ({ x: o.x, z: o.z, r: o.r, h: o.h ?? o.r, y: this.data.ground(o.x, o.z) + (o.h ?? o.r) })); }
  // Ground, low rocks as bumps to step over, and the tops of high rocks when the boots are level with them.
  floor(x, z, y) { let h = this.data.ground(x, z), top = h;
    for (const o of this.near) { const d2 = (x - o.x) ** 2 + (z - o.z) ** 2;
      if (o.h <= STEP) { const r = o.r + 0.12, t = 1 - d2 / (r * r); if (t > 0) top = max(top, h + o.h * min(1, 2 * t)); } else if (d2 < o.r * o.r && y >= o.y - STEP) top = max(top, o.y); }
    return top; }
  *solids() { for (const o of this.near) if (o.h > STEP && this.y < o.y - STEP) yield o; yield* this.extra; for (const v of this.vehicles) if (v.kind !== 'drone' && abs(v.y - this.y) < 2.5) for (const c of G.vehicleSolid(v)) yield c; }
  inSolid() { let w = 0; for (const o of this.solids()) w = max(w, o.r + R - hypot(this.x - o.x, this.z - o.z)); return w; }
  free() { for (let n = 0, y = this.y = this.data.ground(this.x, this.z); n < 24 && this.inSolid() > 1e-4; n++) { this.push(); this.nx = 1e9; this.look(); this.y = this.data.ground(this.x, this.z); if (n === 12) { this.x += 1.5; this.z += 0.7; } } }
  push() { let hitR = null; for (let k = 0; k < 4; k++) { let any = false;
      for (const o of this.solids()) { let dx = this.x - o.x, dz = this.z - o.z, d = hypot(dx, dz); const m = o.r + R; if (d >= m) continue; any = true; if (d < 1e-6) { dx = 1; dz = 0; d = 1; this.x = o.x; this.z = o.z; }
        dx /= d; dz /= d; this.x = o.x + dx * m; this.z = o.z + dz * m; const vn = (this.vx - (o.vx || 0)) * dx + (this.vz - (o.vz || 0)) * dz; if (vn < 0) { this.vx -= vn * dx; this.vz -= vn * dz; if (!hitR || -vn > hitR.speed) hitR = { x: o.x + dx * o.r, z: o.z + dz * o.r, speed: -vn, solid: o }; } }
      if (!any) break; } return hitR; }
  hurt(v, what) { this.impact = v; const { safe, fatal } = this.f; if (v <= safe) return; const d = (v - safe) / (fatal - safe); this.health = max(0, this.health - d); if (d > 0.12) this.stun = 0.8 + 1.6 * min(1, d);
    if (this.health <= 0) this.down(what); }
  down(why) { this.state = 'down'; this.why = why; }

  step(dt, u = {}) {
    const D = this.data, F = this.f, g = F.g; this.hit = null; this.foot = null; this.look();
    const L = u.look || [0, 0], dyaw = clamp(num(L[0]), -1, 1);
    if (this.state !== 'down') { this.yaw = atan2(sin(this.yaw + dyaw), cos(this.yaw + dyaw)); this.pitch = clamp(this.pitch + num(L[1]), -1.35, 1.35); } this.turn += (dyaw / dt - this.turn) * min(1, dt * 12);
    const act = this.state !== 'down' && this.stun <= 0; let f = act ? clamp(num(u.fwd), -1, 1) : 0, s = act ? clamp(num(u.right), -1, 1) : 0; const il = hypot(f, s); if (il > 1) { f /= il; s /= il; } this.fwd = f; this.side = s; this.stun = max(0, this.stun - dt);
    const n = D.normal ? D.normal(this.x, this.z) : [0, 1, 0], ny = max(0.05, n[1]), sf = D.surface ? D.surface(this.x, this.z) : { mu: 0.7, roll: 0.05, soft: 0.3 };
    const sy = sin(this.yaw), cy = cos(this.yaw), wasG = this.grounded, px = this.x, pz = this.z, py = this.y;
    let ax = 0, ay = -g, az = 0; this.slip = 0;
    if (wasG) {
      // speed wanted, by gait, direction, slope and softness of the ground
      let wx = -sy * f + cy * s, wz = -cy * f - sy * s; const w = hypot(wx, wz), back = f < 0 ? 0.6 : 1 - 0.3 * abs(s) * (1 - max(0, f)), grade = w > 0.01 ? -(n[0] * wx + n[2] * wz) / w / ny : 0;
      const top = (u.run && f > -0.1 ? F.run : F.walk) * back * (this.carrying ? 0.85 : 1) * (1 - 0.25 * clamp(sf.soft, 0, 1)) / (1 + (grade > 0 ? 3 * grade : -1.2 * grade)) * (0.55 + 0.45 * this.health);
      this.grade = grade; let cx = (wx * top - this.vx) * 9, cz = (wz * top - this.vz) * 9; const cl = hypot(cx, cz), cm = 0.5 * g; if (cl > cm) { cx *= cm / cl; cz *= cm / cl; }   // legs push the body sideways by at most half its weight
      // boot friction has to carry that push and the pull of the slope together
      const gx = g * n[0] * n[1], gz = g * n[2] * n[1]; let fx = cx - gx, fz = cz - gz; const len = (a, b) => hypot(a, b, (n[0] * a + n[2] * b) / ny), need = len(fx, fz), hold = sf.mu * g * ny;
      if (need > hold) {
        // slipping: friction only opposes the sliding, or the attempted push when standing
        const v = len(this.vx, this.vz), kf = 0.85 * hold; this.slip = min(1, need / hold - 1 + 0.2);
        if (g * hypot(n[0], n[2]) > hold && v > 0.05) { const st = 0.35; fx = -this.vx / v * kf * (1 - st) + fx / need * kf * st; fz = -this.vz / v * kf * (1 - st) + fz / need * kf * st; } else { fx *= kf / need; fz *= kf / need; }
      }
      ax = fx + gx; az = fz + gz; this.ax += (ax - this.ax) * min(1, dt * 10); this.az += (az - this.az) * min(1, dt * 10);
      // jump: press bends the knees, release (or full bend after 0.28 s) pushes off
      const j = act && !!u.jump; if (j && (this.crouch > 0 || !this.held)) this.crouch += dt; this.held = j;
      if (this.crouch > 0 && (!j || this.crouch >= 0.28)) { const k = clamp((this.crouch - 0.08) / 0.2, 0, 1), d = F.suit.tap + (F.suit.full - F.suit.tap) * k; this.crouch = 0;
        if (act) { const v0 = sqrt(max(0.04, 2 * d * (PUSH / F.mass - g))) / (this.carrying ? 1.12 : 1); this.vy = max(0, this.vy) + v0; this.grounded = false; this.airTime = 0; this.jumped = true; this.y0 = this.y; this.top = this.y; } }
    } else { this.held = !!u.jump; this.crouch = 0; this.ax *= 1 - min(1, dt * 4); this.az *= 1 - min(1, dt * 4); }
    if (F.rho) { const wx = num(this.env.wind) * 0.67, rx = this.vx - wx, rz = this.vz, ry = this.vy, k = 0.5 * F.rho * 0.9 * hypot(rx, ry, rz) / F.mass; if (!this.grounded) { ax -= k * rx; ay -= k * ry; az -= k * rz; } }

    // move
    const vy0 = this.vy; this.vx += ax * dt; this.vz += az * dt; this.vy += ay * dt; const nx = px + (this.vx - ax * dt / 2) * dt, nz = pz + (this.vz - az * dt / 2) * dt;
    this.x = nx; this.z = nz; let ghost = this.y + (vy0 + this.vy) / 2 * dt;
    if (wasG && this.vx * this.vx + this.vz * this.vz < 1e-6 && !this.slip) { this.x = px; this.z = pz; this.vx = this.vz = 0; }
    // high ledges and walls in the ground itself (site floors): slide along them
    const wall = (x, z) => D.ground(x, z) - max(py, ghost) > STEP;
    if (wall(this.x, this.z)) { const sp = hypot(this.vx, this.vz); if (!wall(this.x, pz)) { this.z = pz; this.vz = 0; } else if (!wall(px, this.z)) { this.x = px; this.vx = 0; } else { this.x = px; this.z = pz; this.vx = this.vz = 0; } this.hit = { x: this.x, z: this.z, speed: sp }; }
    const before = this.inSolid() > 1e-4 ? this.push() : null; if (before) { this.hit = before; if (before.speed > this.f.safe * 0.8) this.hurt(before.speed * 1.25, 'Hit too hard'); }
    if (abs(this.x) > this.lim) { this.x = clamp(this.x, -this.lim, this.lim); this.vx = 0; } if (abs(this.z) > this.lim) { this.z = clamp(this.z, -this.lim, this.lim); this.vz = 0; }
    if (this.inSolid() > 0.02 || wall(this.x, this.z)) { const sx = this.x, sz = this.z, a = this.inSolid(); this.x = px; this.z = pz; if (this.inSolid() > a) { this.x = sx; this.z = sz; } else this.vx = this.vz = 0; }

    // ground contact
    const gr = D.ground(this.x, this.z), h = this.floor(this.x, this.z, max(this.y, ghost) + 0.02), moved = [this.x - px, this.z - pz];
    if (!this.grounded || !wasG) {                                             // in the air
      this.airTime += dt; this.top = max(this.top, ghost);
      if (ghost <= h && (this.vy <= 0 || ghost < h - 0.02)) {
        const N = D.normal ? D.normal(this.x, this.z) : [0, 1, 0], flat = h > gr + 0.05, vn = flat ? this.vy : this.vx * N[0] + this.vy * N[1] + this.vz * N[2];
        if (h - ghost > 0.35 && this.vy > -1) ghost = min(h, ghost + 2.5 * dt); else ghost = h;
        if (vn < 0) { if (flat) this.vy = 0; else { this.vx -= vn * N[0]; this.vy -= vn * N[1]; this.vz -= vn * N[2]; } }
        this.grounded = true; this.lastAir = this.airTime; this.jumpHeight = this.jumped ? this.top - this.y0 : 0; this.jumped = false; this.landT = 0; this.landV = max(0, -vn); this.airTime = 0; this.hurt(max(0, -vn), 'Fell too hard');
        if (this.landV > 0.5) { this.foot = { x: this.x, z: this.z, yaw: this.yaw, side: 0, both: true, force: this.landV }; this.steps++; }
      }
    } else {
      const rate = (moved[0] * -n[0] + moved[1] * -n[2]) / ny / dt;            // climb rate of the slope under the boots
      if (ghost < h) { ghost = h - ghost > 0.1 ? min(h, ghost + 2.5 * dt) : h; this.vy = clamp(rate, -30, this.hit ? 0 : 30); }
      else if (ghost - h > REACH || (ghost - h > 0.03 && this.vy > 0.6)) { this.grounded = false; this.airTime = 0; this.jumped = false; this.top = ghost; }
      else if (this.vy > rate && this.hit) this.vy = rate;
    }
    this.y = ghost; const gy = D.ground(this.x, this.z); if (this.y < gy - STEP - 0.05) { this.y = gy; this.vy = max(0, this.vy); }
    if (!Number.isFinite(this.x + this.y + this.z + this.vx + this.vy + this.vz)) { this.reset(this.safe?.[0], this.safe?.[1], 0); return this; }
    this.speed = hypot(this.vx, this.vz); this.dist += hypot(moved[0], moved[1]); this.landT += dt;
    if (this.grounded && !this.slip && this.stun <= 0) { this.safeT = (this.safeT || 0) + dt; if (this.safeT > 1) { this.safeT = 0; this.safe = [this.x, this.z]; } }
    this.stride(dt); this.breathe(dt, sf); this.name(); return this;
  }

  // Step timing. gait 0..1 is one full stride: the left boot lands at 0, the right boot at 0.5.
  stride(dt) {
    const F = this.f, v = this.speed, run = v > F.walkRun; let T, tc;
    if (run) { const k = clamp((v / F.walkRun - 1) / 0.35, 0, 1); T = this.walkT(F.walkRun) * (1 - k) + F.stepTime * k; tc = T * 1.1 * (1 - k) + F.contact * k; } else { T = this.walkT(max(v, 0.15)); tc = T * 1.2; }
    this.stance = tc / (2 * T); this.stepLength = v * T;
    const turning = v < 0.2 && abs(this.turn) > 0.6, go = this.grounded && (v > 0.08 || turning) && this.state !== 'down' && this.slip < 0.5; this.cadence = go ? (turning ? 1.4 : 1 / T) : 0;
    const dir = (-sin(this.yaw) * this.vx - cos(this.yaw) * this.vz) < -0.05 ? -1 : 1, a = this.gait, was = fl(a * 2); let b = a + dir * this.cadence * dt / 2; b -= fl(b);
    if (go && fl(b * 2) !== was) { const side = dir > 0 ? (fl(b * 2) === 0 ? -1 : 1) : (was === 0 ? -1 : 1), c = 0.11 * side, ahead = turning ? 0 : min(0.45, v * tc / 2) * dir; this.steps++;
      const sy = sin(this.yaw), cy = cos(this.yaw), ux = v > 0.08 ? this.vx / v * dir : -sy, uz = v > 0.08 ? this.vz / v * dir : -cy;
      this.foot = { x: this.x + ux * ahead + cy * c, z: this.z + uz * ahead - sy * c, yaw: this.yaw, side, both: false, force: run ? F.g * F.flight / 2 + 0.4 : 0.4 }; }
    this.gait = b;
    // between running steps the body flies: its height follows from the flight time, h = g t (tf - t) / 2
    let lift = 0; if (go && tc < T) { const q = (b * 2 % 1) * T, t = q - tc; if (t > 0) lift = F.g * t * (T - tc - t) / 2; } this.lift = lift;
  }
  walkT(v) { const F = this.f, Fr = v * v / F.g / LEG; return 0.8 * LEG * F.suit.stride * (Fr / 0.25) ** 0.25 / v; }
  breathe(dt, sf) {
    const F = this.f, v = this.speed; let P = PREST; if (this.grounded && this.cadence) P += F.perMetre * v * (1 + 0.6 * sf.soft) * (this.carrying ? 1.1 : 1) + (this.grade > 0 ? F.mass * F.g * v * this.grade / 0.25 : 0); this.power += (min(P, 1900) - this.power) * min(1, dt / 20);
    if (this.data.inside?.(this.x, this.z)) return this.refill(dt); if (F.breathable) return;
    if (this.air > 0) this.air = max(0, this.air - this.power * dt / (PMEAN * F.suit.hours * 3600)); else if ((this.reserve -= dt * this.power / PMEAN) <= 0 && this.state !== 'down') { this.reserve = 0; this.down('Out of air'); }
  }
  // Time left at the present effort, in seconds, with the backup supply
  get airLeft() { return this.f.breathable ? Infinity : (this.air * this.f.suit.hours * 3600 + this.reserve) * PMEAN / this.power; }
  name() {
    if (this.state === 'down') return; this.why = '';
    this.state = !this.grounded ? (this.jumped && (this.vy > 0 || this.airTime < 2.2 * this.f.airTime) ? 'jump' : 'fall') : this.stun > 0 ? 'stumble' : this.slip > 0.15 && this.speed > 0.4 ? 'slide' : this.crouch > 0 ? 'crouch'
      : this.landT < 0.3 && this.landV > 0.5 ? 'land' : this.speed < 0.08 ? 'idle' : this.speed > this.f.walkRun ? (this.f.lope ? 'lope' : 'run') : 'walk';
  }
}
G.makeWalker = o => new Walker(o);

// ---------- getting in and out ----------
const SIZE = { quad: [0.5, 0.5, 3], buggy: [0.8, 0.8, 3], drone: [0.3, 0, 1] };            // circles along the body: radius, spacing, count
G.vehicleSolid = v => { const [r, d, n] = SIZE[v.kind] || [v.radius * 0.7, 0, 1], a = -sin(v.yaw), b = -cos(v.yaw), o = []; for (let i = 0; i < n; i++) { const k = (i - (n - 1) / 2) * d; o.push({ x: v.x + a * k, z: v.z + b * k, r, h: 99, vx: v.vx, vz: v.vz }); } return o; };
const gapTo = (x, z, v) => min(...G.vehicleSolid(v).map(o => hypot(x - o.x, z - o.z) - o.r));
// Empty text when the walker can get in now, otherwise one plain sentence for the player.
G.mountBlock = (w, v) => {
  if (!w || !v) return 'There is no vehicle here.'; if (gapTo(w.x, w.z, v) > R + 0.9 || abs(w.y - v.y) > 1.2) return 'Walk up to the vehicle.';
  if (w.state === 'down' || w.stun > 0) return 'Stand up first.'; if (!w.grounded) return 'Land first.'; if (v.state === 'crashed') return 'Set the vehicle upright first.';
  if (hypot(v.vx, v.vy, v.vz) > 0.6 || (v.airborne && v.kind !== 'drone')) return 'Wait until the vehicle has stopped.'; return '';
};
G.canMount = (w, v) => !G.mountBlock(w, v);
// A free, fairly level place beside the vehicle, nearest first: left, right, behind, ahead, then wider circles. null when there is none.
G.dismountSpot = (v, data) => {
  const near = (data.rocks ? data.rocks(v.x, v.z, 9) : []).map(o => ({ ...o, h: o.h ?? o.r })), lim = (data.HALF || 1536) - 56, y0 = data.ground(v.x, v.z), own = G.vehicleSolid(v), base = [PI / 2, -PI / 2, PI, 0, 2.2, -2.2, 0.9, -0.9];
  const ok = (x, z) => {
    if (abs(x) > lim || abs(z) > lim) return false; for (const o of own) if (hypot(x - o.x, z - o.z) < o.r + R + 0.1) return false;
    for (const o of near) if (hypot(x - o.x, z - o.z) < o.r + R + 0.1) return false;
    for (const [a, b] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) { const n = data.normal ? data.normal(x + a, z + b) : [0, 1, 0], t = hypot(n[0], n[2]) / max(0.05, n[1]), mu = data.surface ? data.surface(x + a, z + b).mu : 0.7; if (t > min(0.47, 0.75 * mu)) return false; if (abs(data.ground(x + a, z + b) - data.ground(x, z)) > 0.3) return false; }
    if (abs(data.ground(x, z) - y0) > 1.5) return false;
    const d = hypot(x - v.x, z - v.z), N = Math.ceil(d / 0.15); let py = y0;      // nothing solid and no ledge between the seat and the spot
    for (let i = 1; i <= N; i++) { const a = v.x + (x - v.x) * i / N, b = v.z + (z - v.z) * i / N, y = data.ground(a, b); if (abs(y - py) > 0.3) return false; py = y; for (const o of near) if (o.h > STEP && hypot(a - o.x, b - o.z) < o.r + 0.05) return false; }
    return true; };
  for (let ring = 0; ring < 9; ring++) for (const a0 of base) { const a = v.yaw + a0, ux = -sin(a), uz = -cos(a); let r = 0.3; while (min(...own.map(o => hypot(ux * r + v.x - o.x, uz * r + v.z - o.z) - o.r)) < R + 0.2 && r < 6) r += 0.05; r += ring * 0.5;
      const x = v.x + ux * r, z = v.z + uz * r; if (ok(x, z)) return { x, z, y: data.ground(x, z), yaw: v.yaw }; }
  return null;
};
}
