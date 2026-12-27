// The single-seater: an open-wheel racing car with wings, slick tyres, eight gears and an electric boost. No graphics: runs in Node.
// Same rigid body, axes and Vehicle interface as js/ground.js; this file has its own tyres, engine, aerodynamics and driving help.
//
// Extra state: gear 1..8 (-1 reverse), revs 0..1 (1 = limiter), tyres { wear[4], temp[4] C, compound }, boost { store 0..1, on },
//   draft 0..1 and dirty 0..1 (set from outside, see G.wake), prev { x, y, z, cx, cy, cz, yaw } = where the car was before this step
//   (it moves 0.75 m in a step at 90 m/s: test walls along the line from prev to now), shifts (count).
// assist: 'full' (the player's default) = calm steering for keys, helps to run along the road and brakes for corners, plus all of
//   'some' = traction control, anti-lock brakes, a stability aid that brakes one front wheel, and steering that never asks for more than
//   the tyres can hold. 'off' = none of these: only the keys themselves build up with speed and grip. Input with raw: true (computer drivers) is left as it is.
//   braking true while the brake help is slowing the car. v.road comes from G.roadHelp each step; without it the car only loses that part.
// Extra input: boost. service({ tyres, wing }) is the work done at a pit stop.
{
globalThis.G ??= {};
const { sqrt, abs, min, max, hypot, sin, cos, atan, atan2, exp, sign, tan, PI } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, S = (label, url) => ({ label, url });

// ---------- sources ----------
const OPT = S('Limebeer, Perantoni, Rao: Optimal control of Formula One car energy recovery systems, appendix B: tyre grip at 2000 N and 6000 N, slip at the peak, inertia, wheelbase, centre of mass', 'https://ora.ox.ac.uk/objects/uuid:db0437cc-0b4f-495d-96d5-524ea4bfda5e');
const FIA = S('FIA 2022 technical regulations: 2.0 m wide, 8 gears, 120 kW and 4 MJ of electric boost, fuel flow against engine speed', 'https://www.fia.com/sites/default/files/2022_formula_1_technical_regulations_-_iss_4_-_2021-04-30.pdf');
const MASS = S('Speedcafe: minimum mass of 798 kg in 2022', 'https://speedcafe.com/minimum-weight-increase-for-2022-f1-cars/');
const WIKI = S('Wikipedia, Formula One car: 710 kW, 305 and 405 mm tyres of 720 mm diameter, braking at 5 to 6 g, cornering at 4 to 6.5 g', 'https://en.wikipedia.org/wiki/Formula_One_car');
const ACC = S('Motorsport Explained: 0 to 100 km/h in about 2.6 s', 'https://motorsportexplained.com/f1-accelerate-decelerate/');
const BRK = S('Brembo: 5.2 to 5.8 g at the first corner of Monza', 'https://www.conceptcarz.com/a47712/brembo-formula-1-monza-2022.aspx');
const AIR = S('The Race: downforce lost behind another car', 'https://www.the-race.com/formula-1/exclusive-new-data-f1-aero-losses-ruining-close-racing');

// ---------- data. "est" marks an estimate ----------
const F = G.SPEC.formula = {
  m0: 700, cg0: 0.28, I0: [580, 580, 110], ride: 0.45, reach: [0, 0],        // 800 kg with the driver. yaw: 450 kg m2 at 660 kg and 3.4 m, scaled by mass and length squared; pitch, roll est
  base: 3.5, zf: -1.90, tw: [1.695, 1.595],                                   // 2.0 m over the tyres
  R: [0.36, 0.36], wid: [0.305, 0.405], travel: [0.13, 0.13], sag: [0.011, 0.013], stop: 0.062,   // est: spring and tyre together, about 4.5 Hz
  Iw: [1.0, 1.3], vmax: 98, brake: 5.2, bf: 0.575, steer: 20 * PI / 180, rate: 1.6, arb: 0.5,     // brake: g the discs can hold; est
  P: 630e3, Pe: 120e3, store: 4e6, eta: 0.95,                                 // 750 kW together, 95% of it reaches the wheels (est)
  gears: [27, 36.5, 46.5, 57, 67.5, 78, 88, 98], shift: 0.045,               // road speed at the limiter, m/s; gap without drive in a gear change, s; est
  CdA: 1.30, ClA: 5.2, aero: 0.44,                                            // est: CdA from 330 km/h at 750 kW, ClA from 5 g cornering; share of the downforce on the front axle
  hard: 10, bump: 12, headHard: 5, batt: 4.7e9 / 2, radius: 2.4, circ: [0.75, 1.35], ch: 0.45,
  body: [[0, .28, -2.75], [-.85, .24, -2.6], [.85, .24, -2.6], [-.75, .3, -.2], [.75, .3, -.2], [-.7, .4, 1], [.7, .4, 1], [0, .3, 2.2], [-.5, .9, 2.1], [.5, .9, 2.1],
    [-.7, .55, .1], [.7, .55, .1], [0, .95, .55], [0, .9, -.35]], head: 99,
  under: [[-.6, .055, -1.2], [.6, .055, -1.2], [-.7, .055, .9], [.7, .055, .9], [-.85, .085, -2.55], [.85, .085, -2.55], [0, .11, 2.1]],   // plank, front wing, diffuser
  solid: [[0, .3, -2.4, .2], [-.6, .35, -2.5, .16], [.6, .35, -2.5, .16], [0, .4, -1.2, .3], [-.5, .4, .2, .3], [.5, .4, .2, .3], [0, .5, 1.2, .32], [0, .5, 2.0, .28]]
};
Object.assign(F, G.vehicleSpec('formula')); F.mRef = F.m; F.zr = F.zf + F.base;
{ const Nf = F.m * 9.81 * F.zr / F.base / 2, Nr = F.m * 9.81 / 2 - Nf; F.N0 = [Nf, Nr]; F.k = [Nf / F.sag[0], Nr / F.sag[1]]; F.c = [2 * sqrt(F.k[0] * Nf / 9.81), 2 * sqrt(F.k[1] * Nr / 9.81)]; }

// Grip of one slick against its load. The paper gives 1.80 sideways at 2000 N and 1.45 at 6000 N, 1.75 and 1.40 along; WIDE (est) stands for
// today's wider tyres. The curve is continued as a power law, so that it never reaches zero.
const WIDE = 1.18, POW = Math.log(1.80 / 1.45) / Math.log(3), slick = N => WIDE * 1.80 * (max(N, 700) / 2000) ** -POW, ALONG = 0.97;
const KP = 0.105, AP = [0.155, 0.142];                                          // slip at the peak: along, and across (8 to 9 degrees; the rear a little sooner)
const RELAX = 0.3, SUB = 1 / 720, LX = [-1, 1, -1, 1], AX = [0, 0, 1, 1];
// Rises to 1 at the peak (s = 1) and falls to 0.74 for a tyre that slides fully (est).
const curve = s => s < 1 ? s * (2 - s) : 1 - 0.26 * (1 - exp(-(s - 1) * 0.55));
// Rubber: working temperature, grip against the hard tyre, how fast it wears. est, order of size from tyre makers' public notes.
const RUBBER = { soft: { best: 98, grip: 1.0, life: 1 }, hard: { best: 108, grip: 0.965, life: 2.1 },
  wet: { best: 62, grip: 1, life: 0.9, warm: 60 } };      // grooved, soft, made for cold water: on a dry road it gets too hot and wears three times as fast. Its grip on water: js/weather.js
const heat = (T, best) => 1 - 0.13 * min(1.4, abs(T - best) / 45) ** 2, worn = w => 1 - 0.09 * w - 0.35 * max(0, w - 0.8);
// A tyre lasts about 18 laps in a real race. Here it wears 2.5 times as fast, so that it matters in a race of 5 laps.
const LIFE = 18e6 / 2.5;                                                        // J of sliding that use up a soft tyre
const paved = s => s.kind ? s.kind === 'asphalt' || s.kind === 'kerb' || s.kind === 'pit' : !(s.soft > 0.05);
const LOOSE = 0.62;                                                             // est: a smooth tyre on grass or stones keeps this share of the ground's reference grip

const press = env => 0.5 * (env.rho || 0) * F.ClA / F.m;                        // downforce: m/s2 for every (m/s)2
const FORMULA = G.FORMULA = {
  // most sideways push the car can hold at speed v, m/s2. mu: reference grip of the ground
  grip(v, env, mu = 1, k = 1) { const N = env.g + press(env) * k * v * v; return mu * 0.94 * slick(N * F.m / 4 * 1.12) * N; },
  // braking at speed v, m/s2: tyres and air, up to what the discs can hold
  decel(v, env, mu = 1) { return min(FORMULA.grip(v, env, mu) * 0.93, F.brake * 9.81) + 0.5 * (env.rho || 0) * F.CdA * v * v / F.m; },
  drag: (v, env) => 0.5 * (env.rho || 0) * F.CdA * v * v / F.m, slick, SUB, RUBBER, LIFE
};

class Formula extends G.Ground {
  constructor(o) { super('formula', o); this.assist = o.assist ?? 'full'; this.compound = o.compound || 'soft'; this.fit(this.compound); }
  fit(c) { c = RUBBER[c] ? c : 'soft'; const t = RUBBER[c].warm || 80; this.tyres = { wear: [0, 0, 0, 0], temp: [t, t, t, t], compound: c }; }     // tyres come from a heater at 80 C, those for rain at 60 C
  reset(x, z, yaw = 0) {
    super.reset(x, z, yaw);
    Object.assign(this, { gear: 1, revs: 0.3, shiftT: 0, shiftWait: 0, shifts: 0, boost: { store: 1, on: false }, draft: 0, dirty: 0, fuel: 1, gforce: [0, 0], load: 0 });
    this.fit(this.compound || 'soft'); this.mark(); return this;
  }
  recover() { super.recover(); this.revs = 0.3; this.shiftT = 0; this.mark(); return this; }
  mark() { const p = this.prev ||= {}; p.x = this.x; p.y = this.y; p.z = this.z; p.cx = this.cx; p.cy = this.cy; p.cz = this.cz; p.yaw = this.yaw; }
  service({ tyres = null, wing = false } = {}) {
    if (tyres) { this.fit(tyres); this.compound = this.tyres.compound; }
    if (wing && this.health) { this.health.fwing = 1; this.health.rwing = 1; }
  }
  // energy in the springs, for the tests
  mechanical() { const V = this.V, m = this.M, I = V.I, a = this.ox * m[0] + this.oy * m[1] + this.oz * m[2], b = this.ox * m[3] + this.oy * m[4] + this.oz * m[5], c = this.ox * m[6] + this.oy * m[7] + this.oz * m[8];
    let E = 0.5 * V.m * (this.vx ** 2 + this.vy ** 2 + this.vz ** 2) + 0.5 * (I[0] * a * a + I[1] * b * b + I[2] * c * c) + V.m * this.env.g * this.cy;
    this.wheels.forEach((w, i) => { const k = V.k[AX[i]]; E += 0.5 * V.Iw[AX[i]] * w.omega ** 2 + (w.contact ? 0.5 * k * w.comp ** 2 + 0.5 * 7 * k * max(0, w.comp - V.stop) ** 2 : 0); });
    for (const p of [0, 2]) { const A = this.wheels[p], B = this.wheels[p + 1]; E += 0.5 * V.arb * V.k[p / 2] * ((A.contact ? A.comp : 0) - (B.contact ? B.comp : 0)) ** 2; }
    return E; }

  step(dt, input) {
    const n = max(1, Math.ceil(dt / SUB - 1e-6)), vx = this.vx, vz = this.vz; this.mark(); this.look(this.cx, this.cz); this.impact = 0; this.into = 0;
    const T = this.tyres, h = this.health, e = 0.35, wash = this.water, sea = G.Weather?.grip;      // water: 0..1 under each wheel, set by js/race.js
    this.wheels.forEach((w, i) => {                        // ground under each wheel, once a step: kind, slope, and the grip factor of this tyre
      const x = w.gx || this.x, z = w.gz || this.z, s = this.data.surface ? this.data.surface(x, z) : null; if (s) { w.mu = s.mu; w.roll = s.roll; w.soft = s.soft || 0; w.kind = s.kind; }
      const hub = this.cy + 0.5, a = (this.floor(x - e, z, hub) - this.floor(x + e, z, hub)) / (2 * e), c = (this.floor(x, z - e, hub) - this.floor(x, z + e, hub)) / (2 * e), L = 1 / sqrt(1 + a * a + c * c); w.nx = a * L; w.ny = L; w.nz = c * L;
      const R = RUBBER[T.compound], su = h?.susp ? h.susp[i] : 1, on = w.on = !s || paved(s);
      w.grip = w.mu * R.grip * (on ? heat(T.temp[i], R.best) * (sea ? sea(T.compound, wash ? wash[i] : 0, this.speed) * (wash && s?.kind === 'kerb' ? 1 - 0.12 * min(1, wash[i]) : 1) : 1) : LOOSE * (wash ? 1 - 0.22 * min(1, wash[i]) : 1)) * worn(T.wear[i]) * (su < 0.1 ? 0.4 : 0.85 + 0.15 * su); w.su = su;
      w.drag = w.roll + (su < 0.1 ? 0.25 : 0) + (on ? 0 : (s.kind === 'gravel' ? 0.2 : 0.04) + 0.30 * min(1, this.speed / 60) ** 1.5);   // narrow loads sink: 200 kg on every tyre, and at speed the wheels dig in and the floor drags, est
    });
    this.aid(dt, input || {});
    for (let i = 0; i < n; i++) this.sub(dt / n);
    this.after(dt);
    const m = this.M, k = min(1, dt / 0.08), ax = (this.vx - vx) / dt, az = (this.vz - vz) / dt; this.gforce[0] += ((ax * m[0] + az * m[2]) / 9.81 - this.gforce[0]) * k; this.gforce[1] += (-(ax * m[6] + az * m[8]) / 9.81 - this.gforce[1]) * k;   // right, forward: for the display and the cameras
  }

  // ---------- controls and driving help ----------
  aid(dt, u) {
    const V = this.V, m = this.M, e = this.env, off = this.state === 'crashed', help = this.assist !== 'off', full = this.assist === 'full' && !u.raw, W = this.wheels;
    const ff = -(this.vx * m[6] + this.vy * m[7] + this.vz * m[8]), side = this.vx * m[0] + this.vy * m[1] + this.vz * m[2], yr = this.ox * m[3] + this.oy * m[4] + this.oz * m[5]; this.vf = ff;
    let gas = off ? 0 : clamp(+u.gas || 0, 0, 1), brk = off ? 0 : clamp(+u.brake || 0, 0, 1); let st = off ? 0 : clamp(+u.steer || 0, -1, 1); this.hand = !off && !!u.handbrake; this.braking = false;
    this.still = this.gear > 0 && brk > 0.05 && gas < 0.05 && ff < 0.4 && !this.airborne ? (this.still || 0) + dt : 0;      // brake held at a stop for a moment: reverse
    if (this.still > 0.25) this.gear = -1; else if (this.gear < 0 && (gas > 0.05 && ff > -0.4 || (brk < 0.05 && gas < 0.05))) this.gear = 1;
    if (this.gear < 0) [gas, brk] = [brk, gas];
    const v = max(ff, 0), road = full && this.gear > 0 && !off ? this.road : null;
    if (full && !off) {
      // Keys are all or nothing, so the push builds up over 0.07 s when slow and 0.15 s when fast, and goes away sooner. It starts at once.
      const up = 1 / (0.06 + v / 1000), was = this.cmd || 0; this.cmd = was + clamp(st - was, -dt * (st > was && was >= 0 ? up : 2.6 * up), dt * (st < was && was <= 0 ? up : 2.6 * up)); st = this.cmd;
      // On the road, a key turns the car up to 11 degrees (slow) or 4 degrees (fast) away from the way the road goes, instead of ever tighter: letting
      // go makes it run along the road again. With no key the help uses a third of the grip at most, so bends still have to be steered.
      if (road && !this.airborne) { const edge = road.lat * sign(st), damp = road.hold < 1 ? road.hold : 1, way = st * damp * clamp(0.28 - v * 0.0030, 0.085, 0.26) * (edge > 0 ? clamp((road.hw + 0.4 - edge) / 2.6, 0.12, 1) : 1);
        const near = max(0, abs(road.lat) - road.hw + 2), most = max(this.most || 20, 5), a = (road.k * v * v + 4 * v * (road.turn + 0.75 * way) - sign(road.lat) * near * 1.6 * min(1, v / 25)) / most, reach = (0.34 + 0.66 * min(1, abs(st) * 1.8)) * (damp < 1 ? 0.88 : 1);      // on a wet road a key turns the car more gently and leaves some grip for the engine
        const on = clamp((v - 6) / 6, 0, 1) * clamp((0.75 - abs(road.turn)) / 0.25, 0, 1) * clamp((road.hw + 9 - abs(road.lat)) / 4, 0, 1); st += (clamp(a, -reach, reach) - st) * on; }
    } else if (!u.raw && !off) {
      // The other two levels leave the steering to the driver. A key still asks for all or nothing, so here too the push builds up over a time that grows with speed (with some help never above 0.23 s); letting go or steering the other way is quick.
      const back = help ? 7 + 3 * clamp((v - 20) / 20, 0, 1) : 7, up = 1 / (help ? min(0.12 + v / 380, 0.23) : 0.16 + v / 280), was = this.cmd || 0; this.cmd = was + clamp(st - was, -dt * (st < was && was <= 0 ? up : back), dt * (st > was && was >= 0 ? up : back)); st = this.cmd * (0.72 + 0.28 * abs(this.cmd));
    } else this.cmd = st;
    if (road && v > (road.car < v ? 3 : 12)) { const over = v - min(road.safe, road.car ?? 99); if (over > 0.5) { this.braking = over > 2; brk = max(brk, clamp(over / 3.5, 0, 1)); gas = 0; } else if (over > -2) gas = min(gas, clamp(0.3 - over * 0.35, 0, 1)); }      // brake help
    this.gas += (gas - this.gas) * min(1, dt / (gas > this.gas ? 0.09 : 0.03)); this.brake += (brk - this.brake) * min(1, dt / 0.05);
    const beta = ff > 3 && !this.airborne ? atan2(side, ff) : 0;
    // The steering input asks for a share of the tightest turn the tyres can hold at this speed, so the wheel turns less and less as
    // speed rises. The turn rate is compared with the one asked for and corrected, and the front tyres are kept short of sliding.
    let mu = 0, touch = 0; for (const w of W) { mu += w.grip / 4 * (w.on ? 1 : 0.8); if (w.contact) touch++; }
    const hold = this.most = FORMULA.grip(v, e, mu, this.press ?? 1), tight = min(tan(V.steer) / V.base, hold * (help ? road?.hold < 1 ? 0.84 : 0.97 : u.raw ? 1.15 : 0.94 - 0.4 * min(1, this.brake * V.brake * 9.81 / max(FORMULA.grip(v, e, 1), 1))) / max(v * v, 1)), bend = st * tight; let want = atan(V.base * bend);
    // Keys on gas and brake: never more than the tyres have left next to the turn that is asked for. Without help this looks only at the pedals and the wheel, not at a slide.
    this.esc = 0; if (!u.raw && !off && !this.hand && touch > 1) { const used = clamp(max(abs(bend) * v * v, help ? abs(yr) * v : 0) / max(hold, 1), 0, 1), left = sqrt(1 - used * used), rear = min(1, min(W[2].grip, W[3].grip) / max(mu, 0.05)), most = (help ? 0.12 + 0.50 * left : (0.08 + 0.42 * left) * rear * clamp(1.5 - 5 * abs(beta), 0.1, 1)) * hold * V.m * max(v, full && this.gear === 1 ? 0.33 * V.gears[0] : 4) / V.P;      // below a third of the revs the engine gives no more push, so more gas is safe
      if (this.gear > 0 && used > 0.15) this.gas = min(this.gas, most); else if (this.gear > 0 && !help) this.gas = min(this.gas, 0.62 * rear * hold * V.m * max(v, 4) / V.P); if (!help) this.brake = min(this.brake, (0.05 + 0.75 * left) * hold / (V.brake * 9.81)); }
    if (ff > 4 && touch > 1) {
      const pf = atan2(side + yr * V.zf, ff), ar = -atan2(side + yr * V.zr, ff), ask = -bend * v;
      if (help && !this.hand) {
        const a = 0.35 * AP[0] * clamp(bend * v * v / max(hold, 1), -1, 1);        // tyres need some slip of their own before they push
        want += a + clamp(0.30 * (yr - ask), -0.2, 0.2) * min(1, (ff - 4) / 6);
        const lim = AP[0] * clamp(0.98 - 1.4 * max(0, abs(ar) / AP[1] - 0.95), -1, 0.98), B = AP[0] * 0.98; want = clamp(want, pf - (ar < 0 ? lim : B), pf + (ar < 0 ? B : lim));
        const drift = beta - (full ? atan2(-yr * V.zr, ff) * clamp((10 - ff) / 4, 0, 1) : 0);      // at walking pace a car with turned wheels always moves a little sideways: that is no slide
        const slide = max(abs(drift) - 0.09, abs(yr - ask) > 0.25 && sign(yr - ask) === sign(yr) ? (abs(yr - ask) - 0.25) * 0.4 : 0); if (slide > 0) this.gas = min(this.gas, clamp(1 - slide * 7, 0, 1));
        // Stability aid: when the car turns more than asked for, the outer front brake pulls it straight.
        // Not while it rubs along a car or a wall and for 0.4 s after: braking one wheel there pulls it further into the other.
        const rubs = max(this.rub?.t ?? -9, this.grind?.t ?? -9) > (this.clock || 0) - 0.4;
        if (!u.raw && !rubs) { const d = (x, z) => sign(x) * max(0, abs(x) - z); this.esc = clamp(5 * d(drift, 0.07) + 0.9 * d(yr - ask, 0.15), -1, 1); if (abs(this.esc) > 0.25) this.gas = min(this.gas, 0.1); }
      } else want = clamp(want, pf - AP[0] * 1.3, pf + AP[0] * 1.3);
    }
    want = clamp(want, -V.steer, V.steer); const rate = V.rate * (abs(want) < abs(this.steer) ? 1.7 : 1) / (1 + v / 70) * dt; this.steer += clamp(want - this.steer, -rate, rate);
    let grip = false; for (const w of W) if (w.contact && hypot(w.ux, w.uy) < 0.9 * RELAX * KP) grip = true;
    const slow = abs(ff) < 0.35 && abs(side) < 0.35; this.hold = !off && this.gas < 0.02 && !this.airborne && (slow || this.hold && grip && hypot(ff, side) < 1.5);
    this.leanX = clamp(-(this.gforce?.[0] || 0) / 5, -1, 1); this.leanZ = clamp(-(this.gforce?.[1] || 0) / 5, -1, 1);                           // the driver's head, for the picture
    this.limp = (this.energy > 0 ? 1 : 0.15) * (this.damage > 0.5 ? 1 - 0.5 * (this.damage - 0.5) / 0.5 : 1);
    // gearbox: automatic, by road speed so that spinning wheels do not confuse it
    this.shiftT = max(0, this.shiftT - dt); this.shiftWait = max(0, this.shiftWait - dt); const g = this.gear;
    if (g > 0 && !this.shiftWait && !off) { const at = v / V.gears[g - 1];
      if (g < 8 && at > 0.975 && this.gas > 0.1) { this.gear++; this.shiftT = V.shift; this.shiftWait = 0.12; this.shifts++; }
      else if (g > 1 && v < V.gears[g - 2] * (this.brake > 0.1 ? 0.9 : 0.8)) { this.gear--; this.shiftT = V.shift; this.shiftWait = 0.07; this.shifts++; } }
    // boost: 120 kW from the battery while the button is held, above 100 km/h as in the rules for a standing start
    const b = this.boost; b.on = !!u.boost && !off && this.gear > 0 && this.gas > 0.5 && ff > 27.8 && b.store > (b.on ? 0 : 0.02);
  }

  // One step: move half a step, take the forces there, change the speed, move the other half.
  sub(dt) {
    this.turn(dt / 2);
    const V = this.V, m = this.M, e = this.env, W = this.wheels, g = e.g, ux = m[3], uy = m[4], uz = m[5], T = this.tyres, H = this.health, help = this.assist !== 'off', dead = this.state === 'crashed';
    let Fx = 0, Fy = -V.m * g, Fz = 0, Tx = 0, Ty = 0, Tz = 0, touch = 0, drive = 0, deep = 0, saved = 0; const hard = []; this.scrape = 0;
    const force = (X, Y, Z, rx, ry, rz) => { Fx += X; Fy += Y; Fz += Z; Tx += ry * Z - rz * Y; Ty += rz * X - rx * Z; Tz += rx * Y - ry * X; };
    for (let i = 0; i < 4; i++) {                          // springs. The tyre bridges short steps: its height is the mean of two points under it
      const w = W[i], a = AX[i], R = V.R[a], bx = LX[i] * V.tw[a] / 2, by = R - V.sag[a] - V.cg, bz = a ? V.zr : V.zf, { nx, ny, nz } = w;
      const wx = m[0] * bx + m[3] * by + m[6] * bz, wy = m[1] * bx + m[4] * by + m[7] * bz, wz = m[2] * bx + m[5] * by + m[8] * bz, X = this.cx + wx, Y = this.cy + wy, Z = this.cz + wz;
      const hx = X + ux * w.comp, hy = Y + uy * w.comp, hz = Z + uz * w.comp, h = (this.floor(hx + m[6] * 0.15, hz + m[8] * 0.15, hy) + this.floor(hx - m[6] * 0.15, hz - m[8] * 0.15, hy)) / 2, un = ux * nx + uy * ny + uz * nz; w.un = un;
      let x = un > 0.5 ? (R - ((X - hx) * nx + (Y - h) * ny + (Z - hz) * nz)) / un : -1; w.over = x - V.travel[a]; const was = w.comp;
      if (x > 0) { x = min(x, V.travel[a]); w.rate = w.contact ? clamp((x - was) / dt, -6, 6) : 0; w.contact = true; } else { w.contact = false; x = max(0, w.comp - 2.5 * dt); w.ux = w.uy = w.rate = 0; }
      w.comp = x; w.rx = wx + ux * x - nx * R; w.ry = wy + uy * x - ny * R; w.rz = wz + uz * x - nz * R; deep = max(deep, x);
      if (un <= 0.5) {                                      // on its side or upside down: the tyre is a rigid disc
        const ax = m[0] * nx + m[1] * ny + m[2] * nz, sd = sqrt(max(0, 1 - ax * ax)), re = R * sd + V.wid[a] / 2 * abs(ax); w.over = re - (hy - h) * ny;
        if (w.over > 0) { w.rx = wx + ux * x - nx * re; w.ry = wy + uy * x - ny * re; w.rz = wz + uz * x - nz * re; hard.push(w); } }
      else if (w.over > 0) hard.push(w);
      w.gx = this.cx + w.rx; w.gy = this.cy + w.ry; w.gz = this.cz + w.rz;
    }
    // engine and gearbox: torque at each rear wheel
    const back = (W[2].omega + W[3].omega) / 2, lim = this.gear > 0 ? V.gears[this.gear - 1] / V.R[1] : 9 / V.R[1], turn = back * (this.gear > 0 ? 1 : -1) / lim;
    this.revs += (clamp(max(turn, this.gas > 0.02 || turn > 0.33 ? 0.33 + 0.3 * this.gas * (1 - min(1, max(0, turn) / 0.6)) : 0.33), 0, 1.02) - this.revs) * min(1, dt / 0.02);
    const N12 = this.revs * 12000, flow = min(1, (0.009 * N12 + 5.5) / 100), cut = this.shiftT > 0 || dead ? 0 : clamp((1.01 - turn) / 0.02, 0, 1);   // power follows the fuel the rules allow; 12000 rpm limiter, est
    let Tm = this.gas > 0 && cut ? (this.gear > 0 ? (V.P * flow * this.gas + (this.boost.on ? V.Pe : 0)) : 60e3 * this.gas) * V.eta * this.limp * cut / (max(this.revs, 0.33) * lim) * this.gear / abs(this.gear) : 0;
    const drag = this.gas < 0.05 && this.gear > 0 && turn > 0.35 ? 45e3 * this.revs / lim : 0;                        // engine braking, 45 kW at full revs, est
    // limited-slip differential: passes torque from the faster rear wheel to the slower one
    const lock = clamp(60 * (W[2].omega - W[3].omega), -900, 900);
    for (let i = 0; i < 4; i++) {
      const w = W[i], a = AX[i], R = V.R[a], vr = w.contact ? slick(w.load) * w.grip : 0; let Td = 0, Tb = 0, fx = 0, N = 0, s = 0;
      const sx = w.ux / RELAX / KP, sy = w.uy / RELAX / AP[a], full = hypot(sx, sy);
      if (a) { Td = Tm / 2; if (help && Td && !this.hand) { const dir = this.gear > 0 ? 1 : -1; Td = dir * min(abs(Td), w.contact ? 1.25 * vr * w.load * R + 60 : 0.1 * abs(Td)) * (w.contact ? clamp(1 - (max(sx * dir, 0) > 0.05 ? full - 0.9 : 0) * 3.5, 0, 1) : 1); } }   // traction control
      Tb = this.brake * V.brake * V.m * 9.81 / 2 * (a ? 1 - V.bf : V.bf) * R + (a ? drag / 2 : 0);
      if (!a && this.esc && w.contact && this.esc * LX[i] > 0) Tb += abs(this.esc) * 0.8 * vr * w.load * R;
      if (Tb && help && !this.hand && abs(this.vf) > 1.5) { const sl = w.contact ? -sx * sign(w.omega || this.vf) : (1 - w.omega * R / this.vf) / KP; Tb = min(Tb, w.contact ? 1.12 * vr * w.load * R + 40 : 200) * clamp(1 - (max(sl, sl > 0.2 ? full : 0) - 0.9) * 2.5, 0, 1); }   // anti-lock
      if (this.hand && a) { Tb = 1.3 * V.m * 9.81 / 2 * R; Td = 0; } if (this.hold || dead) Tb += V.m * 9.81 * 0.3 * R;
      if (a && this.brake > 0.05 && this.gear > 0) saved += min(Tb * abs(w.omega), V.Pe / 2);
      if (a) Td += i === 2 ? -lock : lock;
      const sdm = 1 - w.su, st = (a ? 0 : this.steer ? atan(V.base / (V.base / tan(this.steer) - LX[i] * V.tw[0] / 2)) : 0) + LX[i] * sdm * (a ? 0.012 : 0.03); w.steer = -st;   // a bent wheel points outward and pulls the car
      let Tr = Tb;
      if (w.contact) {
        const { nx, ny, nz, rx, ry, rz } = w, vx = this.vx + this.oy * rz - this.oz * ry, vy = this.vy + this.oz * rx - this.ox * rz, vz = this.vz + this.ox * ry - this.oy * rx;
        const o = W[i ^ 1], k = V.k[a] * (0.55 + 0.45 * w.su), bs = max(0, w.comp - V.stop), q0 = w.rate, damp = V.c[a] * (q0 > 0 ? 0.35 * (min(q0, 0.25) + 0.12 * max(0, q0 - 0.25)) : 0.6 * (max(q0, -0.25) + 0.12 * min(0, q0 + 0.25)));   // dampers soften above 0.25 m/s
        if (this.airborne) this.into = max(this.into, -(vx * nx + vy * ny + vz * nz));
        N = clamp(k * w.comp + 7 * k * bs + V.arb * k * (w.comp - (o.contact ? o.comp : 0)) + damp + (bs > 0 ? V.c[a] * 0.7 * clamp(q0, -1, 3) : 0), 0, V.m * 9.81 * 8) / max(w.un, 0.5); touch++;
        const cs = cos(st), sn = sin(st); let fxw = -m[6] * cs + m[0] * sn, fyw = -m[7] * cs + m[1] * sn, fzw = -m[8] * cs + m[2] * sn, d = fxw * nx + fyw * ny + fzw * nz; fxw -= d * nx; fyw -= d * ny; fzw -= d * nz; d = 1 / max(hypot(fxw, fyw, fzw), 1e-6); fxw *= d; fyw *= d; fzw *= d;
        const lx = fyw * nz - fzw * ny, ly = fzw * nx - fxw * nz, lz = fxw * ny - fyw * nx, vl = vx * fxw + vy * fyw + vz * fzw, vs = vx * lx + vy * ly + vz * lz, sl = w.omega * R - vl, Vr = max(abs(vl), abs(w.omega * R));
        const held = w.omega === 0, s0 = hypot(w.ux / KP, w.uy / AP[a]) / RELAX, fresh = max(min(Vr, 2 * abs(w.omega * R)), Vr * clamp((s0 - 0.7) / 0.3, 0, 1)), q = 1 / (1 + fresh * dt / RELAX), ox = w.ux, oy = w.uy;
        w.ux = (ox + sl * dt) * q; w.uy = (oy - vs * dt) * q; const big = hypot(w.ux, w.uy) / RELAX; if (big > 1) { w.ux /= big; w.uy /= big; }
        const x = w.ux / RELAX / KP, y = w.uy / RELAX / AP[a]; s = hypot(x, y); const lim2 = slick(N) * w.grip * N, f = s > 1e-9 ? lim2 * curve(s) / s : lim2 * 2;
        const calm = (held ? 1.8 : max(0, 1 - Vr / 1.5) * 0.9) * sqrt(lim2 * 2 / (KP * RELAX) * V.m / 4);              // carcass damping, matters only near rest
        fx = f * x * ALONG + calm * (w.ux - ox) / dt * (held ? 1 : 0.25); let fy = f * y + calm * (w.uy - oy) / dt; const Q = hypot(fx, fy); if (Q > lim2) { fx *= lim2 / Q; fy *= lim2 / Q; }
        Tr += N * R * min(w.drag, 0.03); const av = abs(vl), soil = -sign(vl) * min(N * (max(0, w.drag - 0.03) + 0.12 * w.soft * max(0, s - 1)) * min(1, av / 2), 0.3 * V.m / 4 / dt * av), fl = fx + soil;
        force(fl * fxw + fy * lx + N * nx, fl * fyw + fy * ly + N * ny, fl * fzw + fy * lz + N * nz, rx, ry, rz);
        // tyre: sliding heats it (half of that heat stays in the rubber) and wears it, the wind and the road cool it. est, set to settle near its best
        const work = hypot(fx * sl, fy * vs), t = T.temp[i], wet = this.water ? min(1, this.water[i]) : 0; w.vs = hypot(sl, vs); T.temp[i] = min(220, t + (0.42 * work + N * 0.02 * av - (60 + 2.1 * av) * (1 + 0.6 * wet) * (t - 30 + 8 * wet)) / 9000 * dt); T.wear[i] = min(1, T.wear[i] + work * dt / (LIFE * RUBBER[T.compound].life) * (t > 125 ? 2 : 1) * (T.compound === 'wet' ? 1 + 2 * max(0, 1 - 3 * wet) : 1));
        w.slip = clamp((s - 0.95) / 1.6, 0, 1);
      } else { w.slip = w.vs = 0; Tr += 0.4; T.temp[i] -= (60 + 2.1 * abs(this.vf)) * (T.temp[i] - 30) / 9000 * dt; }
      w.load = N; const I = V.Iw[a], o0 = w.omega; let o1 = o0 + (Td - fx * R) / I * dt; const dr = Tr / I * dt; o1 = abs(o1) <= dr ? 0 : o1 - sign(o1) * dr;
      w.omega = clamp(o1, -330, 330); const re = I * (w.omega - o0) / dt; Tx += re * m[0]; Ty += re * m[1]; Tz += re * m[2];
      w.spin += w.omega * dt; if (a) drive += abs(Tm / 2 * w.omega); w.travel = w.comp / V.travel[a]; w.y = R - V.sag[a] + w.comp; w.full = s;
    }
    this.contacts = touch; this.power = drive; this.load = drive / (V.P + V.Pe);
    const b = this.boost; b.store = clamp(b.store + (b.on ? -V.Pe / 0.95 : saved > 0 ? 0.95 * saved : this.gas > 0.9 && this.vf > 27.8 ? 30e3 : 0) * dt / V.store, 0, 1);   // braking gives 120 kW back; 30 kW from the exhaust turbine at full gas, est
    // Air. Downforce grows with the forward speed squared and is lost when the floor lifts off the road, in dirty air, and with broken wings.
    const wind = (e.wind || 0) * 0.67, ax = this.vx - wind, sp = hypot(ax, this.vy, this.vz), qd = 0.5 * (e.rho || 0), fw = max(0, -(ax * m[6] + this.vy * m[7] + this.vz * m[8]));
    if (sp > 0.5 && qd) {
      const w1 = H?.fwing ?? 1, w2 = H?.rwing ?? 1, bd = H?.body ?? 1, slipA = min(1, abs(ax * m[0] + this.vz * m[2]) / sp * 1.6), lift = clamp(1.25 - (this.cy - V.cg - (W[0].gy + W[1].gy + W[2].gy + W[3].gy) / 4) / 0.3, 0.35, 1);
      const A = V.aero * (1 - 0.55 * (1 - w1)) * (1 - 0.32 * (this.dirty || 0)), B = (1 - V.aero) * (1 - 0.45 * (1 - w2)) * (1 - 0.10 * (this.dirty || 0)), D = (0.85 + 0.15 * bd) * (1 - 0.5 * slipA * slipA) * lift, q = qd * V.ClA * fw * fw * D; this.press = clamp((A + B) * D, 0.3, 1);
      force(-ux * q * A, -uy * q * A, -uz * q * A, m[6] * V.zf, m[7] * V.zf, m[8] * V.zf); force(-ux * q * B, -uy * q * B, -uz * q * B, m[6] * V.zr, m[7] * V.zr, m[8] * V.zr);
      const d = qd * V.CdA * sp * (1 - 0.2 * (this.draft || 0)) * (1 - 0.07 * (1 - w1) - 0.2 * (1 - w2) + 0.15 * (1 - bd)) * (1 + 0.8 * slipA); Fx -= d * ax; Fy -= d * this.vy; Fz -= d * this.vz;
      const y = qd * 9 * sp; Tx -= y * this.ox * 2; Ty -= y * this.oy * 2; Tz -= y * this.oz;   // the long body resists turning in the air stream, est
    }
    if (touch < 4 || deep > V.sag[0] + 0.02 || m[4] < 0.98) for (const [a, h0, c] of V.under) {           // the plank and the wing end plates slide over the road: stiff, slippery, never a crash
      const y = h0 - V.cg, rx = m[0] * a + m[3] * y + m[6] * c, ry = m[1] * a + m[4] * y + m[7] * c, rz = m[2] * a + m[5] * y + m[8] * c, pen = this.data.ground(this.cx + rx, this.cz + rz) - this.cy - ry; if (pen <= 0) continue;
      const vx = this.vx + this.oy * rz - this.oz * ry, vy = this.vy + this.oz * rx - this.ox * rz, vz = this.vz + this.ox * ry - this.oy * rx, N = clamp(4e5 * min(pen, 0.06) - 7e3 * clamp(vy, -2, 2), 0, 3e4), t = hypot(vx, vz), k = t > 0.3 ? 0.2 * N / t : 0; force(-k * vx, N, -k * vz, rx, ry, rz); this.scrape = 1; }
    this.vx += Fx / V.m * dt; this.vy += Fy / V.m * dt; this.vz += Fz / V.m * dt; this.spinBy(Tx * dt, Ty * dt, Tz * dt);
    const s0 = this.scrape; for (const w of hard) if (w.un > 0.5) { w.nx = 0; w.ny = 1; w.nz = 0; w.un = max(uy, 0.51); w.over = min(w.over, 0.06); }   // bottomed out on a step: pushed up, not back
    if (hard.length || touch < 4 || m[4] < 0.9 || this.steep()) { this.contact(hard, dt); this.scrape ||= s0; } this.rock(dt);
    this.turn(dt / 2);
  }
  steep() { const m = this.M, G0 = this.data.ground; for (const z of [-2.75, 2.2]) if (G0(this.cx + m[6] * z, this.cz + m[8] * z) > this.cy + m[7] * z - this.V.cg + 0.2) return true; return false; }   // a bank that the nose or the tail runs into
  after(dt) { super.after(dt); this.rpm = clamp(this.revs, 0, 1); this.fuel = this.energy; }
}
G.Formula = Formula;

// Slipstream and dirty air for a list of vehicles: sets draft and dirty on the single-seaters. Call once a step (race.js does).
// est: 2022 cars keep 85% of the downforce 10 m behind another car and 95% at 20 m, later ones 65% and 80%; the drag saving fades over about 60 m.
G.wake = vs => {
  for (const v of vs) { if (v.kind !== 'formula') continue; let draft = 0, dirty = 0; const m = v.M, fx = -m[6], fz = -m[8];
    if (v.speed > 15) for (const o of vs) { if (o === v || o.speed < 15) continue; const dx = o.x - v.x, dz = o.z - v.z, a = dx * fx + dz * fz - 5.3; if (a < -3 || a > 90) continue;
      const l = abs(dx * -fz + dz * fx), w = 1.2 + 0.03 * a, c = exp(-((l / w) ** 2)), sp = clamp((o.speed - 15) / 20, 0, 1), gap = max(a, 0); draft = max(draft, sp * c * exp(-gap / 35)); dirty = max(dirty, sp * c * exp(-gap / 14)); }
    v.draft = draft; v.dirty = dirty; }
};

// Speed plans for a road with less grip. build(k) makes the plan for k times the usual grip; plans are made at steps of 0.1 when they are first needed and
// mixed in between. Returns the same array for the same k (to 0.02), so that callers can keep what they worked out from it.
G.gripPlans = build => { const at = new Map(), mix = new Map(), get = n => { let p = at.get(n); if (!p) at.set(n, p = build(n / 10)); return p; };
  return k => { const q = Math.round(clamp(k, 0.3, 1) * 50); let p = mix.get(q); if (!p) { const a = Math.floor(q / 5), f = q / 5 - a, A = get(a); if (!f) p = A; else { const B = get(a + 1); p = A.map((v, i) => v + (B[i] - v) * f); } mix.set(q, p); } return p; }; };
const less = (c, k) => k === 1 ? c : { ...c, mu: c.mu.map(m => m * k) };
G.lessGrip = less;

// What the driving help knows about the road, for the player's car: call once a step before v.step (race.js does). c: course, u: unit with i and lat.
// road.k: bend of the road just ahead, 1/m, positive to the right. turn: angle from the car's travel to the road, positive when the road is to the right.
// car: speed that keeps the car off the one in front, m/s. safe: speed for the bends ahead with a calm driver, m/s. It is also useful on the display: v.road.safe.
G.roadHelp = (c, u, env, all = []) => {
  const v = u.vehicle; if (v.kind !== 'formula') return; const R = v.road ||= { k: 0, turn: 0, lat: 0, hw: 0, safe: 99 };
  if (!c.calm) { const { n, ix, yawC, ds } = c, k = new Float64Array(n), m = Math.max(2, Math.round(9 / ds)), big = new Float64Array(n);      // bend of the middle of the road, over 18 m, and the tightest within 6 m
    for (let i = 0; i < n; i++) k[i] = -atan2(sin(yawC[ix(i + m)] - yawC[ix(i - m)]), cos(yawC[ix(i + m)] - yawC[ix(i - m)])) / (2 * m * ds); for (let i = 0; i < n; i++) for (let e = -2; e <= 2; e++) if (abs(k[ix(i + e)]) > abs(big[i])) big[i] = k[ix(i + e)];
    c.calm = { k, at: G.gripPlans(g => G.formulaPlan({ ...less(c, g), k: big }, env, { pace: 1, brk: 0.74 })), plan: null }; c.calm.plan = c.calm.at(1); }
  const hold = u.hold ?? 1, calm = hold < 1 ? c.calm.at(hold) : c.calm.plan;      // hold: grip of these tyres on this much water, against a dry road (js/race.js)
  const i = u.i, s = max(v.speed, 1), at = c.ix(i + Math.round(s * 0.12 / c.ds)), fx = -sin(c.yawC[at]), fz = -cos(c.yawC[at]), hx = s > 4 ? v.vx / s : -sin(v.yaw), hz = s > 4 ? v.vz / s : -cos(v.yaw);
  R.k = c.calm.k[at]; R.turn = clamp(hx * fz - hz * fx, -1, 1); R.lat = u.lat; R.hw = c.hw; R.hold = hold; const j = i + s * 0.1 / c.ds, a = Math.floor(j), q = v.most ? min(1, v.most / max(FORMULA.grip(s, env, c.mu[i] * hold), 1)) : 1;
  R.safe = (calm[c.ix(a)] * (1 - j + a) + calm[c.ix(a + 1)] * (j - a)) * sqrt(clamp(q, 0.4, 1)); if (hx * fx + hz * fz < 0.3) { R.turn = 0; R.k = 0; R.safe = 99; }
  R.car = 99; const m = v.M; for (const o of all) { if (o === v || o.gone) continue; const dx = o.x - v.x, dz = o.z - v.z; if (dx * dx + dz * dz > 14400) continue; const f = -(dx * m[6] + dz * m[8]) - 5.2, r = dx * m[0] + dz * m[2], vf = -(o.vx * m[6] + o.vz * m[8]), T = clamp(f / max(v.vf - vf, 1), 0, 0.7), r1 = r + ((o.vx - v.vx) * m[0] + (o.vz - v.vz) * m[2]) * T;
    if (f > -2.5 && min(abs(r), abs(r1)) < 1.9) R.car = min(R.car, max(4, sqrt(max(0, vf) ** 2 + 2 * 11 * max(0, f - 0.8)))); }      // a car right in front: the speed that still allows to stop behind it. Steering out ends this at once, and it never holds the car below 4 m/s, so nobody gets stuck behind a stopped car
};

// ---------- computer driver ----------
// Speed plan along the racing line: corners at a share of the grip, which grows with speed, then backwards from every corner at a share of the
// braking the car has. c: course from race.js. b: { pace, brk } 0..1 from the driver's skill; lat: share of the grip in corners if not that of braking, slow: the same in hairpins.
G.formulaPlan = (c, env, b) => {
  const { n, ix, ds, k, y, mu } = c, v = new Float64Array(n), top = F.vmax * (0.7 + 0.3 * b.pace), lat = 0.92 * (b.lat ?? b.brk), brk = 0.86 * b.brk;
  for (let i = 0; i < n; i++) { const q = max(abs(k[i]), 1e-5), lean = 0.9 * c.bank[i] * sign(k[i]) * env.g; let s = 12; for (let j = 0; j < 30; j++) s = min(top, sqrt(max(4, (FORMULA.grip(s, env, mu[i]) * (lat + (b.slow ? max(0, b.slow * 0.92 - lat) * clamp((30 - s) / 12, 0, 1) : 0)) + lean) / q))); v[i] = s; }
  for (let t = c.closed ? 2 * n : n - 1; t-- > 0;) { const i = ix(t), j = ix(t + 1), s = v[j], side = min(0.95, s * s * abs(k[i]) / FORMULA.grip(s, env, mu[i])), gr = (y[j] - y[i]) / ds;
    v[i] = min(v[i], sqrt(s * s + 2 * ds * max(1, (FORMULA.decel(s, env, mu[i]) - FORMULA.drag(s, env)) * brk * sqrt(1 - side * side) + FORMULA.drag(s, env) + env.g * gr))); }
  return v;
};
// Only produces inputs, like every rival. ev, unit, style: see makeDriver in race.js. skill 0..1: how close to the limit, how steady, how often it errs.
G.formulaDriver = (ev, unit, skill, style, seed) => {
  const v = unit.vehicle, c = ev.course, env = ev.env, rng = G.rng(seed), form = 1 + (rng() - 0.5) * 0.02, wrap = a => atan2(sin(a), cos(a));
  const style1 = { pace: clamp(0.1 + 0.9 * skill, 0, 1), brk: clamp((0.42 + 0.58 * skill) * form + (style.push || 0) * 0.015, 0.4, 1) }, plans = G.gripPlans(k => G.formulaPlan(less(c, k), env, style1)), plan = plans(1), held = () => unit.hold ?? 1;
  const mind = unit.player ? null : G.rivalMind?.(ev, unit, style, rng) || null, fast = mind ? mind.speed : i => (held() < 1 ? plans(held()) : plan)[c.ix(i)], hands = mind ? mind.hands : 1;      // mind: character and racecraft, js/rivals.js. Without one it is a driver that only follows the line and keeps clear
  const inp = { gas: 0, brake: 0, steer: 0, handbrake: false, lean: 0, boost: false, raw: true }, d = { skill, plan, mind, get mistakes() { return mind ? mind.mistakes : 0; }, get mode() { return mind ? mind.mode : ''; }, recoveries: 0, stuckTime: 0, worstStuck: 0, crashes: 0, input: inp };
  let acc = 0, off = 0, drift = 0, mood = 0, q = 1, was = v.state, down = 0, still = 0, back = 0, backs = 0, side = 1, ax = 0, az = 0, sx = 0, sz = 0, err = 0, cool = 0, lean = 0, wait = 0, kerb = 0, half = false, kept = 1e9, to = 0;
  const room = c.hw - 1.35, seen = new Map();             // seen: how fast every other car nearby gains or loses speed
  const pick = (i, sp) => {                                 // a lane beside the racing line: free of other cars, close to the line
    const near = []; for (const u of ev.units) { if (u === unit || u.away) continue;      // away: online, no news from that car. It is not solid, so nobody brakes for it or queues behind it
      const w = u.vehicle, dx = w.x - v.x, dz = w.z - v.z; if (dx * dx + dz * dz > 130 * 130) continue;
      let ahead = u.s - unit.s; if (c.closed) ahead -= Math.round(ahead / c.L) * c.L; const g = seen.get(u) || { v: u.along, a: 0, t: 0 }, dt = ev.total - g.t; if (dt > 0.3) g.a = 0; else if (dt > 0.01) g.a += (clamp((u.along - g.v) / dt, -60, 30) - g.a) * 0.4; if (dt > 0.01) { g.v = u.along; g.t = ev.total; } seen.set(u, g); if (ahead > -9) near.push({ u, side: w.vx * c.nx[u.i] + w.vz * c.nz[u.i], ahead, acc: g.a, me: (!!u.player || u.control === 'remote') && !u.auto, lat: u.lat, off: u.lat - c.off[u.i], along: u.along, len: 2.6 + (w.radius || 1), wide: 1.05 + (w.kind === 'formula' ? 1.05 : 0.9), go: w.state !== 'crashed' && u.along > 8 }); }
    let best = 1e18, bo = 0, cap = 1e9, ff = 0, turn = 0, wish = 1e9; for (let b = 0; b <= 1.2 * sp / c.ds; b += 3) wish = min(wish, fast(i + b)); wish = min(wish, sp + 9);      // wish: my speed if nobody were here
    for (let b = 0; b <= 1.4 * sp / c.ds; b += 2) turn = max(turn, abs(c.k[c.ix(i + b)])); const bendy = min(1, turn * 120), extra = 0.35 + 0.45 * bendy + (mind ? mind.extra : 0), soft = 14 - 7 * bendy + 0.15 * max(0, sp - 45);      // more room in a bend
    const goal = mind ? mind.goal : null, jg = c.ix(i + Math.round(0.4 * sp / c.ds)), early = mind ? mind.out : 4;
    for (const u of near) { const close = u.close = max(sp, wish) - u.along, space = u.space = u.ahead - u.len; u.wide1 = u.wide + extra + (u.me ? 0.9 : 0); u.line = []; u.there = [];      // both cars hold their place beside the line as it swings across the road
      const meet = u.ahead > 3 ? min(4, max(0, space) / max(close, 2)) : 0, by = min(2.5, 11 / max(close, 3));               // when I reach it, and how long the pass takes
      for (let t = 0; t < 5; t++) { const l = c.off[c.ix(i + Math.round((t ? sp * (meet + by * (t - 1) / 3) : max(0, u.ahead)) / c.ds))]; u.line.push(l); u.there.push(clamp(l + u.off, -room, room)); } }
    for (let e = -8; e <= 8; e++) { const o = e * 0.9; if (abs(c.off[i] + o) > room && e) continue; let cost = 0.10 * abs(o) ** 1.4 + 0.22 * abs(o - off) + (goal == null ? 0 : mind.pull * abs(clamp(c.off[jg] + o, -room, room) - goal)), slow = 1e9, fs = 0;
      for (const u of near) { const { close, space, wide1: wide, line, there } = u; let gap = 9;
        for (let t = 0; t < 5; t++) { const l = line[t] + o, me = l < -room ? -room : l > room ? room : l, a = there[t] - me, g = (a < 0 ? -a : a) - wide; if (g < gap) gap = g; if (u.me) { const b = abs(u.lat - me) - wide; if (b < gap) gap = b; } }      // a person may stay where they are instead
        const now = abs(u.lat - unit.lat) - u.wide;
        if (u.ahead > 3) { const T = space / max(close, 0.1); if (gap < 0 && (T < early || space < 8)) cost += (4 - 2.5 * gap) * (T < 1.6 || space < 5 ? 2 : 1);
          const aside = max(0, -now) / 3 + 0.4, time = u.ahead < 60 && space - (sp - u.along) * aside + 0.5 * min(0, u.acc) * aside * aside > 2;      // time to move out of its way before I reach it
          if (gap + extra - 0.3 < 0 || now < 0 && !time) { const keep = 2 + (gap < 0 ? 0.02 * sp : 0), m = sqrt(max(0, u.along) ** 2 + 2 * soft * max(0, space - keep)) - clamp((keep - space) * 0.8, 0, 6); if (m < slow) { slow = m; fs = min(0, u.along * u.acc + soft * (u.along - sp)) / max(m, 5); } } }      // the room to the car in front grows with speed, and I brake when it brakes
        else if (gap < 0) { cost += 9 - 4 * gap; if (u.ahead > 0.5 && gap < -0.2) slow = min(slow, u.along - 3); } }                         // beside me: leave it room, and the one behind gives way
      if (cost < best) { best = cost; bo = o; cap = slow; ff = fs; } }
    d.cap = cap; d.ff = ff; d.tight = near.some(u => abs(u.ahead) < 7 && abs(u.lat - unit.lat) < u.wide + (u.me ? 0.9 : 0.35)); d.near = near; return bo;
  };
  d.drive = (dt, stop) => {
    acc += dt; if (acc < 1 / 60 - 1e-9) return inp; const h = acc; acc = 0;
    const i = unit.i, sp = v.speed, up = 1 - 2 * (v.q[0] ** 2 + v.q[2] ** 2), fwd = -(v.vx * v.M[6] + v.vz * v.M[8]);
    if (v.state === 'crashed' && was !== 'crashed') d.crashes++; was = v.state; inp.handbrake = inp.boost = false;
    if (v.state === 'crashed' || up < 0.35) { down += h; inp.gas = inp.brake = inp.steer = 0; const jam = down < 6 && ev.units.some(u => u !== unit && !u.away && u.s > unit.s && hypot(u.vehicle.x - v.x, u.vehicle.z - v.z) < 7); if (down > 1.8 && !jam) { v.recover(); d.recoveries++; down = still = back = 0; } return inp; }
    down = 0; if (ev.state === 'countdown') return inp;
    drift += -drift * 0.4 * h + (1 - skill) * hands * 0.9 * sqrt(h) * (rng() - 0.5) * 2; mood += -mood * 0.25 * h + (1 - skill) * hands * 0.05 * sqrt(h) * (rng() - 0.5) * 2;      // unsteady hands, early and late braking
    // stuck: back out, turning the other way each time
    const far = hypot(v.x - ax, v.z - az); if (back <= 0 && far > 0.35) { ax = v.x; az = v.z; still = max(0, still - 0.4); }
    if (sp < 0.8 && back <= 0 && !stop) { still += h; d.stuckTime += h; d.worstStuck = max(d.worstStuck, d.stuckTime); } else { still = max(0, still - 2 * h); if (sp > 6) d.stuckTime = 0; if (hypot(v.x - sx, v.z - sz) > 25) backs = 0; }
    if (mind && still > 1.4 && wait < 8 && ev.units.some(u => u !== unit && !u.gone && !u.away && hypot(u.vehicle.x - v.x, u.vehicle.z - v.z) < 9)) { wait += h; still = 1.4; }      // a jam: wait for the others instead of backing into them
    else if (still <= 0) wait = 0;
    if (still > 1.4) { still = 0; ax = v.x; az = v.z; if (!backs) { sx = v.x; sz = v.z; } else if (backs > 1) { backs = 0; d.recoveries++; v.recover(); return inp; } back = 1.3 + 0.5 * min(backs, 5); backs++; d.recoveries++; side = backs % 2 ? -sign(err || 1) : -side; }
    if (back > 0) { back -= h; if (far > 3 + backs) back = min(back, 0); inp.gas = 0; inp.brake = 1; inp.steer = side * 0.8; if (back <= 0) off = clamp(-side * 2, -3, 3); return inp; }
    if (sp > 6 && fwd < 0.75 * sp) { inp.gas = 0; inp.brake = 1; inp.steer = fwd > 0 ? clamp(2.5 * (v.vx * v.M[0] + v.vz * v.M[2]) / sp, -1, 1) : 0; return inp; }      // spinning: brake, wheels towards where the car is going
    const miss = unit.missed;
    if (stop) { cool += h; pick(i, sp); const e = (c.off[i] > 0 ? 1 : -1) * (c.hw - 2) - c.off[i]; off += clamp(e - off, -2 * h, 2 * h); }           // after the flag: slow down at the side of the road, then park
    else { cool = 0; if (mind) mind.think(h, d.near || []); if (half && d.near) { half = false; d.cap = kept; for (const q of d.near) { const u = q.u, w = u.vehicle; q.ahead = u.s - unit.s; if (c.closed) q.ahead -= Math.round(q.ahead / c.L) * c.L; q.lat = u.lat; q.along = u.along; q.side = w.vx * c.nx[u.i] + w.vz * c.nz[u.i]; } } else { to = pick(i, sp); kept = d.cap; half = !!mind; }      // with a mind the lane is chosen 30 times a second, distances are kept fresh 60 times
      const go = (d.tight ? 5.5 : 3.4) * h; off += clamp(to - off, -go, go);
      for (const u of d.near) { const g = unit.lat - u.lat, w = u.wide + (u.me ? 0.8 : 0.5) - abs(g); if (abs(u.ahead) > 6 || w <= 0) continue; const s = sign(g) || side, k = min(6, 5 * w) * h; if (s * (c.off[i] + off) < room) off += s * k; if (u.ahead > 0) d.cap = min(d.cap, max(6, u.along - 2 - 2 * w)); } }      // too close side by side: both move apart, the one behind lets go
    // with a mind: whoever is beside me keeps its width of road, also where the line swings towards it. No room left for both: the one behind waits
    if (mind) kerb = max(0, kerb - 1.5 * h);
    if (mind && !stop) for (const u of d.near) { const g = unit.lat - u.lat, a = abs(u.ahead); if (a > 8 || !u.go || abs(g) < (a > 4.8 ? 1.7 : 0.6)) continue; const s = sign(g), need = u.wide + (u.me ? 1 : 0.6) + mind.extra; let full = false; const wide = room + (u.me ? 1.1 : 0);
      for (let t = 0.35; t < (u.me ? 1.3 : 0.4); t += 0.35) { const o = c.off[c.ix(i + Math.round(t * sp / c.ds))], lim = clamp(u.lat + clamp(u.side * 0.35, -1.5, 1.5), -room, room) + s * need, k = clamp(lim, -wide, wide) - o; full ||= s * lim > wide; if (s * lim > room && t < 0.6) kerb = min(1.1, kerb + 5 * h); if (s * (off - k) < 0) off += clamp(k - off, -7 * h, 7 * h); }      // a person may stay where it is, so I look farther ahead, and the kerb is mine to use
      if (full && u.ahead > -1.5) d.cap = min(d.cap, max(6, u.along - 1.5)); }
    // how much grip there is now against the plan's: worn or cold tyres, dirty air, a broken wing
    const ref = FORMULA.grip(max(fwd, 5), env, c.mu[i] * held()); q += (clamp((v.most || ref) / ref, 0.45, 1.01) - q) * min(1, h / 0.35);
    // my own path: the racing line moved sideways, bent back smoothly before the edge of the road
    if (mind) lean += clamp(mind.wide - lean, -3 * h, 3 * h);
    const edge = room + kerb, soft = edge - 1.8, at = j => { j = c.ix(j); const o = c.off[j] + off + drift + lean, a = abs(o), l = a < soft ? o : sign(o) * (soft + 1.8 * Math.tanh((a - soft) / 1.8)); return [c.pts[j][0] + c.nx[j] * l, c.pts[j][1] + c.nz[j] * l]; };
    const bow = j => { const [ax, az] = at(j - 3), [bx, bz] = at(j), [ex, ez] = at(j + 3), l1 = hypot(bx - ax, bz - az), l2 = hypot(ex - bx, ez - bz); return wrap(atan2(ez - bz, ex - bx) - atan2(bz - az, bx - ax)) * 2 / (l1 + l2 || 1); };
    const P = at(i), P1 = at(i + 1), P0 = at(i - 1), hx = P1[0] - P0[0], hz = P1[1] - P0[1], hl = hypot(hx, hz) || 1, tx = hx / hl, tz = hz / hl, lane = off + drift + lean;
    const ex = v.x - P[0], ez = v.z - P[1], slide = v.vx * -tz + v.vz * tx, face = -sin(v.yaw) * tx - cos(v.yaw) * tz, s = max(fwd, 0), out = abs(unit.lat) - c.hw; err = ex * -tz + ez * tx;
    const m = s * 0.13 / c.ds, a = Math.floor(m), kk = bow(i + a) * (1 - m + a) + bow(i + a + 1) * (m - a), hold = max(v.most || ref, 3); let ay, tight = 99;      // ay: wanted sideways push, positive to the right
    if (!miss && s > 5 && abs(err) < 9 && face > 0.6) { const w = clamp(sqrt(hold / 4.5), 1.2, 2.6) * (0.8 + 0.2 * skill); ay = kk * s * s - clamp(w * w * err, -0.45 * hold, 0.45 * hold) - 1.9 * w * slide * clamp(1.4 - s / 160, 0.8, 1.4); }
    else { const L = clamp(4 + s * 0.8, 7, 45) + max(0, abs(err) - 6) * 0.5; let j = c.ix(i + max(1, Math.round(L / c.ds))), o = clamp(c.off[j] + lane, -room, room) - c.off[j];
      if (miss) { const gi = ev.gates[unit.next].i, b = c.ix(gi - 8); o = 0; if (unit.behind) j = gi; else { j = b; if (hypot(c.lx[b] - v.x, c.lz[b] - v.z) < 9) unit.behind = true; } }
      const qx = c.lx[j] + c.nx[j] * o - v.x, qz = c.lz[j] + c.nz[j] * o - v.z, al = wrap(atan2(-qx, -qz) - v.yaw), R = max(9.6, hypot(qx, qz) / (2 * abs(sin(al)) + 0.01)); tight = max(5, sqrt(0.6 * hold * R));
      ay = -(abs(al) > 1.5 ? sign(al) / 9.6 : 2 * sin(al) / max(hypot(qx, qz), 3)) * max(s, 3) ** 2; }
    const full = min(tan(F.steer) / F.base * max(s, 3) ** 2, hold * 0.97), cmd = clamp(ay / full, -1, 1); inp.steer += clamp(cmd - inp.steer, -(7 + 4 * skill) * h, (7 + 4 * skill) * h);
    // speed: the plan a moment ahead, less with less grip, off the line, behind a slower car, or beside the road
    const t = s * (0.05 + 0.10 * (1 - skill)) / c.ds, i1 = Math.floor(t), pl = fast, bend = abs(c.k[c.ix(i + 3)]); let ffc = 0, vt = min(pl(i), pl(i + i1) * (1 - t + i1) + pl(i + i1 + 1) * (t - i1)) * (q < 1 ? sqrt(q) : 1) * (1 + mood) * (1 - min(0.12, abs(lane) * bend * 1.8));
    const next = pl(i + 2), ff = next < pl(i) && s > next - 3 ? (next * next - pl(i) ** 2) / (4 * c.ds) : 0; vt = min(vt, d.cap ?? 1e9, tight); if (out > 0.5) vt = min(vt, max(14, 34 - 3 * out)); if (abs(err) > 2.5) vt = min(vt, max(12, pl(i) * (1 - 0.05 * (abs(err) - 2.5)))); if (miss) vt = min(vt, unit.behind ? 9 : 13);
    if (stop) vt = min(vt, cool < 24 - 2 * unit.place ? 24 : 0);
    if (vt === d.cap) ffc = d.ff; const e = vt - s, air = FORMULA.drag(s, env), want = e * (2.2 + 1.2 * skill) + min(ff, ffc) * (e < 2 ? 1 : 0) + env.g * (c.y[c.ix(i + 1)] - c.y[c.ix(i - 1)]) / (2 * c.ds);
    if (stop && vt === 0 && s < 1) { inp.gas = inp.brake = 0; inp.handbrake = true; return inp; }
    if (want > -air * 0.8) { inp.brake = 0; const g = clamp((want + air + 0.4) * F.m * max(s, 8) / (F.P * 0.9), 0, mind ? mind.gas : 1); inp.gas += clamp(g - inp.gas, -12 * h, 7 * h); }
    else { inp.gas = 0; inp.brake += clamp(clamp((-want - air) / (F.brake * 9.81), 0, 1) - inp.brake, -12 * h, 12 * h); }
    // boost: on a straight that goes on for 1.5 s, to attack or to defend, otherwise only when the battery is well filled
    if (inp.gas > (mind ? 0.65 : 0.95) && s > 32 && !stop) { let run = 99; for (let b = 0; b <= 1.5 * s / c.ds; b += 3) run = min(run, pl(i + b)); const st = v.boost.store, fight = mind && mind.boost ? mind.boost === 'go' : (d.near || []).some(u => u.ahead > 5 && u.ahead < 45 || u.ahead < -5); if (run > s + 6 && st > (d.boosting ? 0.02 : fight ? 0.12 : 0.55 - 0.2 * skill)) { inp.boost = true; } } d.boosting = inp.boost;
    return inp;
  };
  return d;
};

G.VEHICLES.formula = { name: 'Single-seater', blurb: 'An open-wheel racing car. Its wings press it onto the road: the faster it goes, the harder it can turn and brake.', mass: F.m,
  specs: [['Mass with driver', '800 kg'], ['Power', '630 kW engine and 120 kW electric boost'], ['0 to 100 km/h', '2.6 s'], ['Top speed', '330 km/h'], ['Braking', 'up to 5 g'], ['Cornering', '2 g when slow, 5 g when fast'], ['Gears', '8, automatic'], ['Tyres', '720 mm across, 305 mm wide in front, 405 mm at the rear']],
  sources: [OPT, FIA, MASS, WIKI, ACC, BRK, AIR],
  estimates: ['Air drag area, 1.30 m2, and downforce area, 5.2 m2, set so that the top speed and the cornering match published figures', 'Tyre grip is 18% above the values in the paper, for today\'s wider tyres', 'Tyre temperature and wear. Tyres wear 2.5 times as fast as in a real race, so that they matter in 5 laps', 'Spring rates, gear ratios, gear change time and engine limiter', 'Drag saved behind another car, 20% at most, and downforce lost there', 'Grip and drag on grass and gravel', 'Moments of inertia in pitch and roll', 'Driving aids: traction control, anti-lock brakes, and steering that never asks for more than the tyres can hold. They move only the controls and never add grip', 'Crash limits'] };
}
