// Vehicle physics checks. Run: node tests/vehicles.test.cjs [filter]
// Expected values are worked out by hand from the formulas next to each check, not copied from the program's output.
const path = require('path'), fs = require('fs'), root = path.join(__dirname, '..');
for (const f of ['util', 'sim', 'ground', 'crash']) require(path.join(root, 'js', f + '.js'));
const D = 1 / 120, KMH = 3.6, only = process.argv[2]; let bad = 0, n = 0;
const ok = (name, pass, info) => { n++; if (!pass) bad++; console.log((pass ? 'ok   ' : 'FAIL ') + name + '  ' + info); };
const near = (name, got, want, tol, unit = '') => ok(name, Math.abs(got - want) <= tol, `got ${got.toFixed(3)} want ${want.toFixed(3)} +/- ${tol.toFixed(3)} ${unit}`);
const test = (name, fn) => { if (!only || name.includes(only)) { console.log('\n# ' + name); fn(); } };
const W = { mars: { g: 3.71, rho: 0.016, a: 235 }, moon: { g: 1.62, rho: 0, a: 0 }, earth: { g: 9.81, rho: 1.1, a: 344 }, titan: { g: 1.352, rho: 5.4, a: 194 } };
const data = (o = {}) => { const { h = () => 0, mu = 0.6, roll = 0.05, soft = 0.3, rocks = [] } = o; return { ground: h, normal: () => [0, 1, 0], surface: () => ({ mu, roll, soft }), rocks: (x, z, r) => rocks.filter(q => Math.hypot(q.x - x, q.z - z) < r + q.r), HALF: 1e9 }; };
const make = (k, w, o) => G.makeVehicle(k, { data: data(o), env: { wind: 0, ...W[w] }, seed: 3 });
const run = (v, t, u = {}) => { for (let i = 0; i < Math.round(t / D); i++) v.step(D, u); return v; };
const KINDS = ['quad', 'buggy'], WS = Object.keys(W), spec = (k, w) => G.vehicleSpec(k, W[w]);

// 75 kg person plus suit: 96 kg on Mars and the Moon, 35 on Titan, 25 on Earth. Vehicles alone: 184 and 749 kg.
test('mass', () => { const want = { mars: 171, moon: 171, titan: 110, earth: 100 }, all = f => { for (const k of KINDS) for (const w of WS) { const v = make(k, w); near(`${k} ${w} mass ${f}`, v.mass, (k === 'quad' ? 184 : 749) + want[w], 0.01, 'kg'); } };
  // quad on Mars: (184 * 0.40 + 171 * 0.92) / 355 = 0.650 m; roll inertia 22 + 184 * 171 / 355 * 0.52^2 + 171 * (0.9^2 + 0.5^2) / 12 = 61.1 kg m2
  all('without walker.js'); near('quad mars centre of mass', make('quad', 'mars').V.cg, 0.650, 0.001, 'm'); near('quad mars roll inertia', make('quad', 'mars').V.I[2], 61.1, 0.2, 'kg m2'); const old = G.WALKER; try { require(path.join(root, 'js', 'walker.js')); } catch (e) { console.log('skip: walker.js ' + e.message); } if (G.WALKER?.facts) all('as on foot'); G.WALKER = old; });

test('rest', () => { for (const k of KINDS) for (const w of WS) { const v = make(k, w); run(v, 6);
  // each spring carries its share: x = sag * g / 9.81, so the body stands sag * (1 - g / 9.81) higher than on Earth
  const V = spec(k, w), f = -V.zf / V.base, sag = V.sag[0] * (1 - f) + V.sag[1] * f; near(`${k} ${w} height`, v.y, sag * (1 - W[w].g / 9.81 * V.m / V.mRef), 0.002, 'm');
  let lo = 1e9, hi = -1e9, s = 0; for (let i = 0; i < 600; i++) { v.step(D, {}); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); s = Math.max(s, v.speed); } ok(`${k} ${w} no jitter`, hi - lo < 1e-4 && s < 1e-3, `moves ${((hi - lo) * 1e6).toFixed(1)} um, ${(s * 1000).toFixed(3)} mm/s`);
  near(`${k} ${w} wheel load`, v.wheels.reduce((a, b) => a + b.load, 0), V.m * W[w].g, 0.01 * V.m * W[w].g, 'N'); } });

test('park', () => { for (const k of KINDS) for (const w of WS) { const v = make(k, w, { h: (x, z) => -0.36 * z }); v.reset(0, 0, 0); run(v, 1); const x = v.x, z = v.z; run(v, 20); near(`${k} ${w} holds on a 20 degree slope`, Math.hypot(v.x - x, v.z - z), 0, 0.02, 'm in 20 s'); } });

// stop with the brake while driving uphill, then let go of everything: the hill hold must carry it. The slope takes 0.5 or 0.75 of
// the grip. The braked tyres spring back: at most the peak deflection each way, 0.3 m * 0.3 * 1.12 = 0.10 m, twice = 0.20 m, and
// the body swings from nose-down to nose-up: about 5 degrees at 0.58 m height on Earth, 0.05 m more.
const slope = a => ({ h: (x, z) => -Math.tan(a) * z }), uphill = (v, a, s) => { v.vz = -s * Math.cos(a); v.vy = s * Math.sin(a); for (const w of v.wheels) w.omega = s / w.r; };
const SOILS = [[0.72, 0.03, 0], [0.6, 0.09, 0.5], [0.52, 0.16, 1]];
test('hill', () => { for (const k of KINDS) for (const w of WS) for (const [mu, roll, soft] of SOILS) for (const part of [0.5, 0.75]) { const a = Math.atan(mu) * part, v = make(k, w, { ...slope(a), mu, roll, soft }); run(v, 1); uphill(v, a, 5); for (let i = 0; -v.vz > 0.1 && i < 9999; i++) v.step(D, { brake: 1 }); const z = v.cz; let far = 0; for (let i = 0; i < 8 / D; i++) { v.step(D, {}); far = Math.max(far, Math.abs(v.cz - z)); }
  ok(`${k} ${w} stops uphill at ${(a * 57.3).toFixed(0)} degrees, mu ${mu}`, far < 0.25 && v.speed < 0.01, `rolls back ${far.toFixed(2)} m, then ${(v.speed * 1000).toFixed(1)} mm/s`); }
  for (const k of KINDS) { const a = Math.atan(0.6) * 1.15, v = make(k, 'mars', slope(a)); run(v, 4); ok(`${k} slides on a slope 15% past the limit`, v.speed > 1, `${v.speed.toFixed(1)} m/s after 4 s`); } });

// slide sideways to a stop, then give gas: the motors must turn the wheels at once, although the slide left the tyres bent
test('restart', () => { for (const k of KINDS) for (const w of WS) for (const [mu, roll, soft] of SOILS) { const v = make(k, w, { mu, roll, soft }); run(v, 1); v.vx = 5; let t = 0; for (; t < 30 && (t < 0.2 || v.speed > 0.3); t += D) v.step(D, { gas: 0 }); const z = v.cz; let dead = 0; for (let i = 0; i < 3 / D; i++) { v.step(D, { gas: 0.4 }); if (v.power < 1 && v.speed < 0.8) dead += D; }
  ok(`${k} ${w} gas after a sideways stop, mu ${mu}`, dead < 0.4 && z - v.cz > 0.5 * W[w].g * 0.05 * 9, `no motor power for ${dead.toFixed(2)} s, ${(z - v.cz).toFixed(1)} m in 3 s`); } });

// steepest slope on which full power still gains speed: net pull = grip minus soil drag (rolling drag above 0.03), tan(a) = mu - (roll - 0.03)
test('climb', () => { for (const k of KINDS) for (const w of ['mars', 'moon', 'earth']) for (const [mu, roll, soft] of SOILS) { let lo = 0.02, hi = 1; for (let n = 0; n < 9; n++) { const a = (lo + hi) / 2, v = make(k, w, { ...slope(a), mu, roll, soft }); run(v, 0.5); uphill(v, a, 6); run(v, 1, { gas: 1 }); const s = v.vf; run(v, 2, { gas: 1 }); v.vf > s ? lo = a : hi = a; }
  near(`${k} ${w} steepest climb, mu ${mu}, rolling drag ${roll}`, lo * 57.3, Math.atan(mu - roll + 0.03) * 57.3, 1, 'degrees'); } });

// y = g t^2 / 2 without air; a placed vehicle stands still
test('fall', () => { for (const k of ['quad', 'buggy', 'drone']) for (const [w, e] of Object.entries(W)) { const v = G.makeVehicle(k, { data: data(), env: { ...e, rho: k === 'drone' ? 1e-5 : 0, wind: 0 }, seed: 1 }); run(v, 0.5); if (k === 'drone') { v.craft.state = 'flying'; v.craft.y = 500; } else v.cy = 500; const y = () => k === 'drone' ? v.craft.y : v.cy; run(v, 2); near(`${k} ${w} drop in 2 s`, 500 - y(), 2 * e.g, 0.001 * 2 * e.g, 'm'); }
  for (const k of KINDS) for (const w of WS) for (const a of [0, 0.2]) { const v = make(k, w, slope(a)), y = v.cy; let m = 0; for (let i = 0; i < 6 / D; i++) { v.step(D, {}); m = Math.max(m, Math.abs(v.cy - y)); } ok(`${k} ${w} placed on ${(a * 57.3).toFixed(0)} degrees`, m < (a ? 0.02 : 0.002), `moves ${(m * 1000).toFixed(1)} mm up or down`); } });

test('sprint', () => { for (const k of KINDS) for (const w of ['mars', 'moon', 'earth']) { const v = make(k, w); run(v, 2); let t = 0; while (v.speed * KMH < 50 && t < 60) { v.step(D, { gas: 1 }); t += D; }
  // grip limited: a = mu g, so t = 13.89 / (0.6 g); the motor could push harder than that at every speed below 50 km/h
  const T = 50 / KMH / (0.6 * W[w].g); near(`${k} ${w} 0 to 50 km/h`, t, T * 1.06, T * 0.1 + 0.1, 's'); } });

test('top', () => { for (const k of KINDS) for (const w of WS) { const v = make(k, w); run(v, 100, { gas: 1 }); const V = spec(k, w), e = W[w];
  // speed where motor force (or grip, if smaller) equals drag plus rolling resistance
  let a = 0, b = V.vmax; for (let i = 0; i < 50; i++) { const s = (a + b) / 2, F = Math.min(V.F0, V.P / s) * Math.min(1, (V.vmax - s) / (0.06 * V.vmax)), roll = 0.05 * V.m * e.g; (Math.min(F - roll, 0.6 * V.m * e.g) > 0.5 * e.rho * V.CdA * s * s ? a = s : b = s); }
  near(`${k} ${w} top speed`, v.speed * KMH, a * KMH, a * KMH * 0.04, 'km/h'); } });

test('brake', () => { for (const k of KINDS) for (const w of WS) { const v0 = w === 'titan' ? 8 : 10, v = make(k, w); for (let i = 0; v.speed < v0 + 0.4 && i < 9999; i++) v.step(D, { gas: 1 }); while (v.speed > v0) v.step(D, {}); const z = v.z, s = v.speed; while (v.vf > 0.02) v.step(D, { brake: 1 });
  // grip, soil drag (0.05 - 0.03 = 0.02 of the weight) and air drag c v^2: with b = mu + 0.02, L = m / 2c * ln(1 + c v^2 / (b m g)), which is v^2 / (2 mu g) without air; add 0.05 s for the pedal filter
  const V = spec(k, w), L0 = s * s / (2 * 0.6 * W[w].g), c = Math.max(1e-6, 0.5 * W[w].rho * V.CdA), L = V.m / 2 / c * Math.log(1 + c * s * s / (0.62 * V.m * W[w].g)); near(`${k} ${w} stop from ${v0} m/s`, Math.abs(v.z - z), L + 0.05 * s, L * 0.06, `m (v^2/2 mu g = ${L0.toFixed(1)})`); } });

test('corner', () => { for (const k of KINDS) for (const w of WS) { const v0 = w === 'earth' ? 9 : 5, v = make(k, w); let a = 0, m = 0, s = 0; for (let i = 0; i < 40 / D; i++) { const X = v.vx, Z = v.vz; v.step(D, { gas: Math.max(0, Math.min(1, (v0 - v.speed) * 0.6)), steer: 1 }); if (i > 25 / D) { const c = Math.abs(X * v.vz - Z * v.vx) / Math.max(v.speed, 1) / D; a += c; s += v.speed; m++; } } a /= m; s /= m;
  const g = W[w].g; ok(`${k} ${w} turn at ${s.toFixed(1)} m/s`, a <= 0.6 * g * 1.01 && a > 0.72 * 0.6 * g && v.state === 'moving', `sideways ${(a / 0.6 / g).toFixed(2)} of mu g, radius ${(s * s / a).toFixed(1)} m, speed / sqrt(mu g r) = ${Math.sqrt(a / 0.6 / g).toFixed(2)}`); } });

// a yaw kick at speed, hands off. The most the front tyres can do is a torque of mu m g / 2 * (axle to centre), so the time to stop
// 1 rad/s is at least t = I / that torque: 0.94 s for the quad and 1.41 s for the buggy on the Moon at mu 0.7. Target: 3 t + 0.5 s.
test('settle', () => { for (const k of KINDS) for (const w of WS) for (const sp of w === 'titan' ? [8] : [10, 15]) for (const gas of [0, 1]) { const V = spec(k, w), T = 3 * V.I[1] / (0.7 * V.m * W[w].g / 2 * -V.zf) + 0.5, v = make(k, w, { mu: 0.7 }); run(v, 1); v.vz = -sp; for (const q of v.wheels) q.omega = sp / q.r; run(v, 0.5); v.oy = 1; let last = 0, i = 0; for (; i < 10 / D; i++) { v.step(D, { gas }); if (Math.abs(v.oy) > 0.1) last = i * D; } ok(`${k} ${w} ${sp} m/s ${gas ? 'full power' : 'hands off'}, 1 rad/s kick`, last < T, `below 0.1 rad/s for good after ${last.toFixed(2)} s, target ${T.toFixed(2)}`); }
  for (const k of KINDS) for (const [w, vy] of [['mars', 2.8], ['moon', 1.3], ['titan', 1.1]]) for (const off of [5, 15]) { const v = make(k, w, { mu: 0.7, soft: 0.5 }), sp = w === 'titan' ? 8 : 17; v.reset(0, 0, off * Math.PI / 180); run(v, 1); v.vz = -sp; v.vy = vy; v.cy += 0.3; for (const q of v.wheels) q.omega = sp / q.r; let air = 0, kick = 0, at = 0, seen = false; for (let i = 0; i < 6 / D; i++) { v.step(D, {}); if (v.airborne && !seen) { air = v.airTime; at = Math.abs(G.wrapAngle(v.yaw - Math.atan2(-v.vx, -v.vz))); } else if (air > 0.3) seen = true; if (seen) kick = Math.max(kick, Math.abs(v.oy)); }
    ok(`${k} ${w} hop of ${air.toFixed(1)} s with the nose ${off} degrees off`, seen && at * 57.3 < 4 && kick < 0.5, `lands ${(at * 57.3).toFixed(1)} degrees off, largest yaw rate after contact ${kick.toFixed(2)} rad/s`); } });

// kicker: 12 m long, rises smoothly to 17 degrees, then drops to flat ground
const ramp = (x, z) => { const d = -z - 60; return d > 0 && d < 12 ? 0.0127 * d * d : 0; };
test('jump', () => { for (const k of KINDS) for (const w of WS) { const v = make(k, w, { h: ramp, soft: 0, mu: 0.8, roll: 0.03 }), v0 = w === 'titan' ? 6 : 11; let s = null, t = 0, p = null, land = false;
  for (let i = 0; i < 90 / D && !land; i++) { const on = v.z > -62; v.step(D, { gas: on ? Math.max(0, Math.min(1, (v0 - v.speed) * 1.5)) : 0 });
    if (v.airborne && v.z < -71 && !s) { s = { y: v.cy, z: v.cz, vy: v.vy, vz: v.vz }; t = 0; } else if (s && v.airborne) { t += D; p = { y: v.cy, z: v.cz, a: Math.abs(v.pitch) }; } else if (s) land = true; }
  const g = W[w].g; if (!s || !p) { ok(`${k} ${w} jump`, false, `no flight, ended ${v.state} ${v.why} z ${v.z.toFixed(1)}`); continue; }
  const y = s.y + s.vy * t - 0.5 * g * t * t, drag = W[w].rho > 0.5; near(`${k} ${w} centre of mass on a ballistic arc after ${t.toFixed(2)} s`, p.y, y, drag ? (w === 'titan' ? 0.6 : 0.12) : 0.02, 'm');
  // from launch height above flat ground h: T = (vy + sqrt(vy^2 + 2 g h)) / g, h down to where the lower axle touches, wheels hanging
  const h = s.y - (spec(k, w).cg + spec(k, w).sag[1] + Math.sin(p.a) * spec(k, w).base / 2), T = (s.vy + Math.sqrt(s.vy ** 2 + 2 * g * h)) / g; near(`${k} ${w} air time`, t, T, T * (w === 'titan' ? 0.2 : 0.09) + 0.04, 's'); ok(`${k} ${w} lands upright`, v.M[4] > 0.85 && v.state !== 'crashed', `up ${v.M[4].toFixed(2)} ${v.state} landing ${v.touch.toFixed(1)} m/s`); run(v, 3); ok(`${k} ${w} drives on`, v.state !== 'crashed' && v.M[4] > 0.9, v.state + ' ' + v.why); } });

test('rollover', () => { for (const k of KINDS) { const V = spec(k, 'earth'), T = V.tw[1] / 2, lean = V.shift[0];
  // tips when tan(slope) > (half track + rider shift) / centre height; spring lean makes it tip somewhat earlier
  const crit = Math.atan((T + lean) / V.cg) * 180 / Math.PI; const tips = d => { const s = Math.tan(d * Math.PI / 180), v = make(k, 'earth', { h: x => -s * x, mu: 3, soft: 0 }); v.reset(0, 0, 0); let m = 1; for (let i = 0; i < 6 / D; i++) { v.step(D, {}); m = Math.min(m, (v.M[4] + s * v.M[3]) / Math.hypot(1, s)); } return m < 0.5; };
  ok(`${k} stands on a side slope of ${(crit - 12).toFixed(0)} degrees`, !tips(crit - 12), `limit by hand ${crit.toFixed(0)}`); ok(`${k} rolls over at ${(crit + 5).toFixed(0)} degrees`, tips(crit + 5), ''); }
  const v = make('quad', 'mars'); v.q = [0, 0, 1, 0]; v.basis(); v.cy = 1.2; run(v, 8); ok('upside down ends the run', v.state === 'crashed' && /over|rider/i.test(v.why), v.why); v.recover(); run(v, 1); ok('recover stands it up', v.state === 'ready' && v.M[4] > 0.999, `state ${v.state}`); });

const bumps = (x, z) => 0.35 * Math.sin(x * 0.4) * Math.cos(z * 0.33) + 0.12 * Math.sin(z * 1.3 + x * 0.5);
test('energy', () => { for (const k of KINDS) for (const w of ['moon', 'mars', 'earth']) { const v = make(k, w, { h: bumps }); run(v, 5, { gas: 1 }); run(v, 1); let lo = 1e18, up = 0; const E0 = v.mechanical(); for (let i = 0; i < 25 / D; i++) { v.step(D, {}); const E = v.mechanical(); lo = Math.min(lo, E); up = Math.max(up, E - lo); }
  ok(`${k} ${w} coasting over bumps`, up < 0.01 * Math.abs(E0), `largest rise ${up.toFixed(1)} J of ${E0.toFixed(0)} J`); }
  for (const w of WS) { const v = make('quad', w); v.reset(0, 0, 0); v.cy += 4; v.ox = 5; v.oz = 3; v.vx = 6; let lo = 1e18, up = 0; const E0 = v.mechanical(); v.crash('test'); for (let i = 0; i < 20 / D; i++) { v.step(D, {}); const E = v.mechanical(); lo = Math.min(lo, E); up = Math.max(up, E - lo); } ok(`quad ${w} tumbling wreck`, up < 0.02 * E0, `largest rise ${up.toFixed(1)} J of ${E0.toFixed(0)} J, ends at ${v.speed.toFixed(3)} m/s`); } });

test('drop', () => { for (const k of KINDS) for (const [h, die] of k === 'quad' ? [[1, 0], [3, 0], [9, 1]] : [[1, 0], [4, 0], [12, 1]]) { const v = make(k, 'earth'); v.cy += h; let low = 9; for (let i = 0; i < 5 / D; i++) { v.step(D, {}); low = Math.min(low, v.y); } ok(`${k} dropped ${h} m on Earth (${Math.sqrt(2 * 9.81 * h).toFixed(1)} m/s)`, (v.state === 'crashed') === !!die && low > -0.45, `${v.state}, damage ${v.damage.toFixed(2)}, lowest ${low.toFixed(2)} m, wheels never pass the ground by more than ${Math.max(0, -low - spec(k, 'earth').travel[0] + spec(k, 'earth').sag[0]).toFixed(2)} m`); }
  const v = make('buggy', 'moon'); v.cy += 12; run(v, 12); ok('buggy dropped 12 m on the Moon (6.2 m/s)', v.state !== 'crashed', v.state); });

test('rocks', () => { const R = [{ x: 0, z: -30, r: 1, h: 1.2 }];
  for (const k of KINDS) { let v = make(k, 'mars', { rocks: R }); run(v, 1); while (v.z > -24 && v.state !== 'crashed') v.step(D, { gas: v.speed < 3 ? 0.5 : 0 }); let far = 0; for (let i = 0; i < 6 / D; i++) { v.step(D, { gas: v.speed < 3 ? 0.4 : 0 }); far = Math.min(far, v.z); } ok(`${k} is stopped by a rock at 3 m/s`, v.z > -30 && v.state !== 'crashed', `z ${v.z.toFixed(2)} ${v.state}`);
    v = make(k, 'mars', { rocks: R }); v.vz = -14; for (const w of v.wheels) w.omega = 14 / w.r; run(v, 4); ok(`${k} is wrecked by a rock at 14 m/s`, v.state === 'crashed' && /rock/.test(v.why), v.why);
    v = make(k, 'mars', { rocks: [{ x: 0.5, z: -30, r: 0.3, h: 0.14 }, { x: -0.5, z: -31, r: 0.3, h: 0.12 }] }); run(v, 12, { gas: 0.3 }); ok(`${k} drives over 14 cm stones`, v.z < -40 && v.state !== 'crashed', `z ${v.z.toFixed(1)} ${v.state}`); } });

test('collide', () => { for (const [a, b] of [['quad', 'quad'], ['quad', 'buggy'], ['buggy', 'buggy']]) { const A = make(a, 'mars'), B = make(b, 'mars'); A.reset(0, 0, 0); B.reset(0.3, -6, 0); A.vz = -5; for (const w of A.wheels) w.omega = 5 / w.r; let dp = 0, E = 0, hit = 0, gap = 9; for (let i = 0; i < 3 / D; i++) { A.step(D, {}); B.step(D, {}); const p = A.mass * A.vz + B.mass * B.vz, e = A.mechanical() + B.mechanical(); G.collide([A, B]); dp = Math.max(dp, Math.abs(A.mass * A.vz + B.mass * B.vz - p)); E = Math.max(E, A.mechanical() + B.mechanical() - e); hit |= B.speed > 0.5; gap = Math.min(gap, Math.hypot(A.x - B.x, A.z - B.z)); }
  ok(`${a} into ${b} at 5 m/s`, hit && dp < 1e-6 && E < 15 && gap > 0.8, `momentum change ${dp.toExponential(1)}, energy gain ${E.toFixed(1)} J, B ends ${B.speed.toFixed(2)} m/s, closest ${gap.toFixed(2)} m`); } });

const wild = (R, s) => { if (R() < 0.02) { s.gas = R() < 0.7 ? R() * 1.4 : 0; s.brake = R() < 0.25 ? R() : 0; s.steer = R() * 2 - 1; s.handbrake = R() < 0.1; s.lean = R() * 2 - 1; s.fwd = R() * 2 - 1; s.right = R() * 2 - 1; s.up = R() * 2 - 0.8; s.turn = R() * 2 - 1; s.manual = R() < 0.1; } return s; };
const sane = v => [v.x, v.y, v.z, v.vx, v.vy, v.vz, v.yaw, v.pitch, v.roll, v.speed, v.slip, v.energy, v.rpm, ...v.q, ...v.wheels.flatMap(w => [w.x, w.y, w.z, w.spin, w.steer, w.travel, w.load, w.slip])].every(Number.isFinite);
const fuzz = (name, dat, env, seeds, start, box) => { for (const k of ['quad', 'buggy', 'drone']) { let nan = 0, deep = 0, vmax = 0, crash = 0, air = 0, ms = 0, reasons = {}; for (let s = 1; s <= seeds; s++) { const v = G.makeVehicle(k, { data: dat, env, seed: s }), R = G.rng(s * 77), u = {}; const p = start(R); v.reset(...p); const t0 = performance.now();
    for (let i = 0; i < 60 / D; i++) { wild(R, u); if (s % 2 && k !== 'drone') { u.gas = 1; u.brake = 0; } v.step(D, u); if (!sane(v)) { nan++; break; } const low = Math.min(...(v.M ? [v.cy] : [v.y])) - dat.ground(v.cx ?? v.x, v.cz ?? v.z); deep = Math.min(deep, low); vmax = Math.max(vmax, v.speed); air = Math.max(air, v.airTime); if (v.state === 'crashed' && i % 240 === 0) { crash++; const w = v.why.replace(/[\d.]+/g, 'N'); reasons[w] = (reasons[w] || 0) + 1; v.recover(); } if (box && Math.max(Math.abs(v.x), Math.abs(v.z)) > box) v.reset(...start(R)); } ms += performance.now() - t0; }
    ok(`${name} ${k} random input, ${seeds} x 60 s`, !nan && deep > -0.25 && vmax < 75, `lowest centre ${deep.toFixed(2)} m, fastest ${(vmax * KMH).toFixed(0)} km/h, longest flight ${air.toFixed(1)} s, crashes ${crash} ${JSON.stringify(reasons)}, ${(ms / seeds / 7200 * 1000).toFixed(0)} us a step`); } };
test('fuzz', () => { const R = G.rng(5), rocks = Array.from({ length: 900 }, () => ({ x: (R() - 0.5) * 400, z: (R() - 0.5) * 400, r: 0.25 + R() * R() * 2, h: 0.1 + R() * R() * 1.8 })), hill = (x, z) => bumps(x, z) + 3 * Math.sin(x * 0.05) * Math.sin(z * 0.06); for (const w of WS) fuzz(w, data({ h: hill, rocks, soft: 0.5 }), { ...W[w], wind: 2 }, 4, r => [r() * 200 - 100, r() * 200 - 100, r() * 6]); });

test('drone', () => { const flat = () => 0, V = Sim.V, near2 = (a, b, c, d, u) => near(a, b, c, d, u);
  near2('Mars top thrust at 0.0145 kg/m3', Sim.maxThrust(0.0145, 2537) / (1.8 * 3.71), 1.3, 0.001, 'x weight, NASA margin 30%'); near2('Mars hover power at 0.0175 kg/m3', Sim.power(1.8 * 3.71, 0.0175, 2537), 350, 1, 'W, NASA typical 350');
  near2('blade tip speed on Mars', Sim.vt(2537) / Sim.WORLDS.mars.a, 0.7, 0.03, 'of the speed of sound'); near2('tip limit keeps the Mars rotor speed', Sim.envFor({ g: 3.71, rho: 0.0145, a: Sim.WORLDS.mars.a }).rpm, 2537, 1, 'rpm');
  for (const w of WS) { const v = G.makeVehicle('drone', { data: data(), env: { ...W[w], wind: 0 }, seed: 1 }); run(v, 1); run(v, 8, { up: 1 });
    if (w === 'moon') { ok('moon drone stays down and says why', v.state === 'ready' && v.y === 0 && /no air/.test(v.why) && !v.canFly && sane(v), v.why); continue; }
    const h = v.y; ok(`${w} drone climbs`, h > 4 && v.airborne, `${h.toFixed(1)} m in 8 s at ${(v.craft.env.rpm).toFixed(0)} rpm, tilt limit ${(v.craft.env.tilt * 57.3).toFixed(0)} deg`); run(v, 2); const y = v.y; run(v, 5); near2(`${w} drone holds height`, v.y, y, 0.15, 'm'); let top = 0; for (let i = 0; i < 12 / D; i++) { v.step(D, { fwd: 1 }); top = Math.max(top, v.speed); } ok(`${w} drone flies forward`, -v.z > 25 && top < 11, `top ${top.toFixed(1)} m/s`); ok(`${w} drone nose drops to go forward`, v.pitch <= 0.02 && sane(v), `pitch ${v.pitch.toFixed(2)}`); run(v, 12); for (let i = 0; i < 60 / D && v.state === 'moving'; i++) v.step(D, { up: -1 }); ok(`${w} drone lands`, v.state === 'ready', v.state + ' ' + v.why); }
  const v = G.makeVehicle('drone', { data: data({ rocks: [{ x: 0, z: -40, r: 3, h: 9 }] }), env: { ...W.mars, wind: 0 }, seed: 1 }); run(v, 4.5, { up: 1 }); run(v, 15, { fwd: 1 }); ok('drone breaks on a rock', v.state === 'crashed', v.why); const E = v.energy; v.recover(); ok('drone recovers with the charge it had', v.state === 'ready' && v.energy === E, v.energy.toFixed(3)); });

test('worlds', () => { module.exports.pending = (async () => { try { require(path.join(root, 'js', 'worlds.js')); } catch { return console.log('skip: js/worlds.js is not there yet'); } if (!G.worldData) return console.log('skip: no G.worldData yet');
  const zlib = require('zlib'), png = f => { const b = fs.readFileSync(f); let p = 8, w, h, ct, bd; const id = []; while (p < b.length) { const L = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + L); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; } if (t === 'IDAT') id.push(d); p += L + 12; }
    const c = { 0: 1, 2: 3, 4: 2, 6: 4 }[ct], z = zlib.inflateSync(Buffer.concat(id)), st = w * c, o = new Uint8Array(st * h); if (bd !== 8) throw Error('png depth ' + bd); for (let y = 0; y < h; y++) { const f = z[y * (st + 1)]; for (let x = 0; x < st; x++) { const v = z[y * (st + 1) + 1 + x], a = x >= c ? o[y * st + x - c] : 0, u = y ? o[(y - 1) * st + x] : 0, q = x >= c && y ? o[(y - 1) * st + x - c] : 0; let r = v; if (f === 1) r += a; else if (f === 2) r += u; else if (f === 3) r += (a + u) >> 1; else if (f === 4) { const e = a + u - q, A = Math.abs(e - a), U = Math.abs(e - u), Q = Math.abs(e - q); r += A <= U && A <= Q ? a : U <= Q ? u : q; } o[y * st + x] = r; } }
    const out = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { out[i * 4] = o[i * c]; out[i * 4 + 1] = c > 2 ? o[i * c + 1] : o[i * c]; out[i * 4 + 2] = c > 2 ? o[i * c + 2] : o[i * c]; out[i * 4 + 3] = 255; } return { width: w, height: h, data: out }; };
  const read = async p => png([p, path.join('data', p)].map(q => path.isAbsolute(q) ? q : path.join(root, q)).find(fs.existsSync));
  for (const id of Object.keys(G.WORLDS)) { let d; try { d = await G.worldData(id, async (...a) => read(typeof a[0] === 'string' && a[0].includes('/') ? a[0] : path.join('data', id, a[0]))); } catch (e) { ok(`${id} loads`, false, e.message); continue; } const c = G.WORLDS[id]; fuzz('real ' + id, d, { g: c.g, rho: c.rho, a: c.a, wind: c.wind }, 3, r => [r() * 1000 - 500, r() * 1000 - 500, r() * 6], 1400); } })(); });
(async () => { await module.exports.pending; console.log(`\n${n - bad} of ${n} checks passed`); process.exit(bad ? 1 : 0); })();
