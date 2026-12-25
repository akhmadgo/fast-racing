// Walker physics. Expected values are worked out by hand in the comments, not copied from the code's output.
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..');
for (const f of ['js/util.js', 'js/sim.js', 'js/worlds.js', 'js/ground.js', 'js/walker.js']) if (fs.existsSync(path.join(ROOT, f))) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
let bad = 0, n = 0; const ok = (c, t) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t); }, near = (a, b, tol, t) => ok(Math.abs(a - b) <= tol, `${t}: ${(+a).toFixed(3)}, expected ${b} +- ${tol}`);
const dt = 1 / 120, W = { mars: { g: 3.71, rho: .016, wind: 0 }, moon: { g: 1.62, rho: 0, wind: 0 }, earth: { g: 9.81, rho: 1.16, wind: 0 }, titan: { g: 1.352, rho: 5.4, wind: 0 } };
const plane = (deg = 0, mu = .7, rocks = []) => { const t = Math.tan(deg * Math.PI / 180), c = Math.cos(deg * Math.PI / 180); // rises toward north (-z)
  return { HALF: 1536, y0: 0, ground: (x, z) => -z * t, normal: () => [0, c, t * c], surface: () => ({ mu, roll: .05, soft: 0 }), rocks: (x, z, r) => rocks.filter(o => Math.hypot(o.x - x, o.z - z) < r + o.r) }; };
const make = (w, d = plane()) => G.makeWalker({ data: d, env: W[w], seed: 1 }), run = (k, s, u, f) => { for (let i = 0; i < s * 120; i++) { k.step(dt, typeof u === 'function' ? u(i * dt, k) : u); f && f(k, i * dt); } return k; };

// 1. Jump. v^2 = 2 d (1600/m - g), h = v^2/2g, t = 2v/g. Suited mass 171 kg (75 + 96), Titan 110, Earth 100. Drag ignored by hand, so Titan gets a wider band.
for (const [w, h, t, tolH, tolT] of [['moon', .955, 2.172, .01, .02], ['mars', .304, .810, .005, .012], ['earth', .221, .425, .005, .012], ['titan', 1.95, 3.40, .25, .25]]) { const k = make(w); run(k, 6, s => ({ jump: s < .5 })); near(k.jumpHeight, h, tolH, `${w} full jump height m`); near(k.lastAir, t, tolT, `${w} full jump airtime s`); }
{ const k = make('moon'); run(k, 4, s => ({ jump: s < .04 })); near(k.jumpHeight, .42, .01, 'moon tap = John Young, height m'); near(k.lastAir, 1.45, .02, 'moon tap = John Young, airtime s'); }
{ const k = make('moon'); let c = 0; run(k, 12, { jump: true }, (k) => { if (k.landT === dt) c++; }); ok(c === 1, 'holding jump gives one jump, not a stream'); }
// running jump on the Moon: horizontal speed is kept (no air), so length = v * t
{ const k = make('moon'); run(k, 8, { fwd: 1, run: true }); const v = k.speed; let z0, z1, on = false; run(k, 4, s => ({ fwd: s < .5 ? 1 : -1, run: true, jump: s < .4 }), k => { if (!k.grounded && !on) { on = true; z0 = k.z; } if (on && k.grounded && z1 === undefined) z1 = k.z; }); near(z0 - z1, v * 2.172, .12, 'moon running jump length m (steering back in flight does nothing)'); }

// 2. Speeds on firm level ground. Change at sqrt(.5 g .945); walking input stays 5% below. Top sqrt(3.2 g .945), Earth limited by 1360 W / (4 J/kg/m * 100 kg).
for (const [w, walk, top] of [['moon', .831, 2.213], ['mars', 1.258, 3.349], ['titan', .759, 2.022], ['earth', 2.045, 3.40]]) { const a = run(make(w), 15, { fwd: 1 }), b = run(make(w), 15, { fwd: 1, run: true }); near(a.speed, walk, .02, `${w} walk m/s`); near(b.speed, top, .05, `${w} run m/s`); ok(a.state === 'walk' && b.state === (w === 'moon' || w === 'titan' ? 'lope' : 'run'), `${w} gait names ${a.state}, ${b.state}`); }
// stopping: at most half the weight as push, so distance = v^2 / g and at least that. Apollo 11: two or three steps to stop.
{ const k = run(make('moon'), 15, { fwd: 1, run: true }), z = k.z, s0 = k.steps, v = k.speed; run(k, 8, {}); near(z - k.z, v * v / 1.62, .35, 'moon stopping distance m'); ok(k.steps - s0 >= 2 && k.steps - s0 <= 5, `moon stop takes ${k.steps - s0} steps`); ok(k.speed === 0, 'stands still'); }
// flight between lope steps is ballistic: g tf^2 / 8 with tf = .37 (9.81/1.62)^.45 - .27 = .562 s -> .064 m
{ let m = 0; const k = run(make('moon'), 15, { fwd: 1, run: true }, k => m = Math.max(m, k.lift)); near(m, .064, .003, 'moon lope bounce m'); near(k.stepLength, 2.213 * .832, .05, 'moon lope step m'); }

// 3. Slopes: friction .7 holds to atan(.7) = 35.0 deg
for (const w of Object.keys(W)) { const a = run(make(w, plane(33)), 6, {}), b = run(make(w, plane(37)), 6, {}); ok(Math.abs(a.z) < .01, `${w} stands on 33 deg`); ok(b.z > .3 && b.state === 'slide', `${w} slides down 37 deg (${b.z.toFixed(2)} m, ${b.state})`); const c = run(make(w, plane(45)), 5, { fwd: 1, run: true }); ok(c.z > 0, `${w} cannot climb 45 deg`); const d = run(make(w, plane(20)), 6, { fwd: 1 }); ok(d.z < -1, `${w} climbs 20 deg (${(-d.z).toFixed(1)} m in 6 s)`); }
{ const a = run(make('mars', plane(20)), 6, { fwd: -1, run: true }); ok(a.y >= a.data.ground(a.x, a.z) - 1e-6 && a.y - a.data.ground(a.x, a.z) < .13, 'walks downhill in contact with the ground'); }

// 4. Solids. Rock r 1 at 5 m: body centre stops at 5 - 1 - .36 = 3.64 m
{ const d = plane(0, .7, [{ x: 0, z: -5, r: 1, h: 2 }]), k = run(make('mars', d), 8, { fwd: 1, run: true }); near(-k.z, 3.64, .01, 'stops at a rock m'); const s = make('mars', d); s.reset(.3, 0, 0); let m = 9; run(s, 12, { fwd: 1 }, k => m = Math.min(m, Math.hypot(k.x, k.z + 5))); ok(s.z < -6 && m > 1.359, `slides around a rock, closest ${m.toFixed(3)} m`); }
{ const wall = []; for (let i = -20; i <= 20; i++) wall.push({ x: i * .4, z: -4, r: .3, h: 3 }); const r = G.rng(5), k = make('moon', plane(0, .7, wall)); let m = -9; run(k, 60, s => ({ fwd: 1, right: Math.sin(s * 1.7), run: true, jump: r() < .02 }), k => { if (Math.abs(k.x) < 8) m = Math.max(m, -k.z); }); ok(m < 3.38, `never passes a wall of posts, furthest ${m.toFixed(3)} m`); }
{ const d = plane(0, .7, [{ x: 0, z: -3, r: .5, h: .3 }]), k = run(make('mars', d), 6, { fwd: 1 }); ok(k.z < -5, 'steps over a 0.3 m rock'); const s = make('mars', d); s.reset(0, -3, 0); near(s.y, .3, .001, 'stands on a low rock m'); }
{ const d = { ...plane(), ground: (x, z) => z < -3 ? .2 : 0 }, e = { ...plane(), ground: (x, z) => z < -3 ? 1 : 0 }; ok(run(make('mars', d), 6, { fwd: 1 }).z < -5, 'climbs a 0.2 m floor edge'); near(-run(make('mars', e), 6, { fwd: 1, run: true }).z, 3, .05, 'a 1 m ledge blocks m'); }

// 5. Falls. Impact = sqrt(2 g h). Hurts above 6 sqrt(75/171) = 3.97 m/s, deadly at 7.95: on the Moon 4.87 m and 19.5 m, on Mars 2.12 m and 8.5 m.
const cliff = (w, h) => { const k = make(w); k.y = h; k.grounded = false; run(k, 20, {}); return k; };
near(cliff('moon', 4).impact, Math.sqrt(2 * 1.62 * 4), .03, 'moon 4 m fall, impact m/s'); ok(cliff('moon', 4.5).health === 1, 'moon 4.5 m fall is harmless'); ok(cliff('moon', 10).health < 1 && cliff('moon', 10).state !== 'down', 'moon 10 m fall hurts'); ok(cliff('moon', 20).state === 'down', 'moon 20 m fall ends it'); ok(cliff('mars', 1.9).health === 1 && cliff('mars', 5).health < 1 && cliff('mars', 9).state === 'down', 'mars 1.9 m safe, 5 m hurts, 9 m ends it');
{ const k = cliff('mars', 9); ok(k.why === 'Fell too hard', 'says why'); k.recover(); ok(k.state === 'idle' && k.health === 1, 'recover stands up'); }

// 6. Air: 7 h at 270 W is 13.5 h standing at 140 W; running on Mars 140 + 4*171*.378*1.2*3.35 = 1180 W gives 1.6 h
{ const k = make('mars'); for (let i = 0; i < 3600 * 10; i++) k.breathe(.1, { soft: 0 }); near(1 - k.air, 1 / 13.5, .004, 'air used by 1 h standing'); }
{ const k = run(make('mars'), 200, { fwd: 1, run: true }); near(k.air * 7 * 270 / k.power, 1.6, .12, 'hours of air while running on mars'); }
{ const k = make('moon'); k.air = 0; k.reserve = 2; run(k, 6, {}); ok(k.state === 'down' && k.why === 'Out of air', 'ends when the backup runs out'); const e = make('earth'); e.breathe(1e5, { soft: 0 }); ok(e.air === 1, 'Earth air is free'); const h = make('mars', { ...plane(), inside: () => 'home' }); h.air = .2; run(h, 20, {}); ok(h.air === 1, 'refills inside a pressurised site'); }

// 7. Feet: left and right take turns, half a step apart
{ const f = []; run(make('mars'), 8, { fwd: 1, run: true }, k => { if (k.foot && !k.foot.both) f.push(k.foot); }); ok(f.length > 10 && f.every((a, i) => !i || a.side !== f[i - 1].side), `${f.length} footfalls, sides alternate`); const g = f.slice(-5); near(Math.abs(g[1].z - g[0].z), 3.35 * .572, .1, 'mars running step on the ground m'); }

// 8. Getting in and out
if (G.makeVehicle) for (const kind of ['quad', 'buggy']) {
  const d = plane(), v = G.makeVehicle(kind, { data: d, env: { ...W.mars }, seed: 1 }), k = make('mars', d); v.reset(0, 0, .7); k.reset(10, 0, 0); ok(!G.canMount(k, v), `${kind}: too far to get in`);
  const s = G.dismountSpot(v, d); k.reset(s.x, s.z, 0); ok(G.canMount(k, v), `${kind}: can get in from where you get out`); ok(s.x * -Math.cos(.7) + s.z * Math.sin(.7) > .5, `${kind}: gets out on the left`); v.vx = 3; ok(!G.canMount(k, v), `${kind}: not while moving (${G.mountBlock(k, v)})`); v.vx = 0;
  k.vehicles = [v]; let m = 9; run(k, 20, t => ({ fwd: 1, look: [Math.sin(t * 3) * .02, 0] }), k => { for (const o of G.vehicleSolid(v)) m = Math.min(m, Math.hypot(k.x - o.x, k.z - o.z) - o.r); }); ok(m > .355, `${kind}: cannot walk through it`);
  const L = plane(0, .7, [{ x: -2, z: 0, r: 1, h: 1.5 }]); v.data = L; v.reset(0, 0, 0); const q = G.dismountSpot(v, L); ok(q && Math.hypot(q.x + 2, q.z) > 1.36 && q.x > 0, `${kind}: rock on the left, gets out on the right`);
  // posts so close that no gap beside the body is left: quad needs .5 + .46 m plus .46 m to the posts, buggy .8 + .92 m
  const ring = [], rr = kind === 'quad' ? 1.7 : 2.2; for (let i = 0; i < 40; i++) ring.push({ x: Math.cos(i * Math.PI / 20) * rr, z: Math.sin(i * Math.PI / 20) * rr, r: .5, h: 2 }); const none = G.dismountSpot(v, plane(0, .7, ring)); ok(none === null, `${kind}: walled in, no spot`); ok(G.dismountSpot(v, plane(32)) === null, `${kind}: no spot on a 32 deg slope`);
}

// 9. 60 s of random keys per world, on the real maps when they are there
(async () => {
  const png = fs.existsSync(path.join(__dirname, 'readpng.cjs')) && require('./readpng.cjs');
  for (const w of Object.keys(W)) {
    let d, src = 'real map'; try { d = await G.worldData(w, png); } catch (e) { src = 'made-up ground (' + e.message.slice(0, 50) + ')'; const h = (x, z) => 6 * Math.sin(x / 23) * Math.cos(z / 17) + 1.5 * Math.sin(x / 5 + z / 7); d = { HALF: 1536, ground: h, normal: (x, z) => { const a = h(x - .1, z) - h(x + .1, z), b = h(x, z - .1) - h(x, z + .1), l = Math.hypot(a, .2, b); return [a / l, .2 / l, b / l]; }, surface: () => ({ mu: .6, soft: .6, roll: .1 }), rocks: (x, z, r) => { const o = []; for (let i = Math.floor((x - r - 2) / 4); i <= (x + r + 2) / 4; i++) for (let j = Math.floor((z - r - 2) / 4); j <= (z + r + 2) / 4; j++) o.push({ x: i * 4, z: j * 4, r: .3 + ((i * 7 + j * 13) & 3) * .3, h: .2 + ((i * 5 + j * 3) & 3) * .4 }); return o; } }; }
    const env = G.WORLDS?.[w] || W[w], r = G.rng(77); let nan = 0, under = 0, inside = 0, jumps = 0, worst = 0, steps = 0, t0 = process.hrtime.bigint(), count = 0;
    for (let a = 0; a < 6; a++) { const k = G.makeWalker({ data: d, env, seed: a }); k.reset((r() - .5) * 2600, (r() - .5) * 2600, r() * 6); let u = {};
      for (let i = 0; i < 7200; i++) { if (i % 30 === 0) u = { fwd: r() * 2 - .7, right: r() * 2 - 1, run: r() < .6, jump: r() < .3, look: [(r() - .5) * .1, (r() - .5) * .05] }; if (r() < .0003) u = { fwd: NaN, right: 1e9, look: [NaN, 1e9] }; k.step(dt, u); count++;
        if (![k.x, k.y, k.z, k.vx, k.vy, k.vz, k.yaw, k.pitch, k.gait, k.air, k.lift, k.power].every(Number.isFinite)) nan++; const e = d.ground(k.x, k.z) - k.y; worst = Math.max(worst, e); if (e > .05) under++; if (k.inSolid() > .02) inside++; if (k.state === 'jump') jumps++; if (k.state === 'down') k.recover(); } steps += k.steps; }
    const us = Number(process.hrtime.bigint() - t0) / 1e3 / count; ok(!nan && !under && !inside && jumps > 100, `${w} fuzz on ${src}: 6 x 60 s, bad numbers ${nan}, below ground ${under} (worst ${worst.toFixed(3)} m), inside rock ${inside}, ${steps} steps, ${us.toFixed(1)} us per step`);
    if (G.makeVehicle && src === 'real map') { let none = 0, wrong = 0; const v = G.makeVehicle('buggy', { data: d, env, seed: 1 }); for (let i = 0; i < 300; i++) { v.reset((r() - .5) * 2700, (r() - .5) * 2700, r() * 6); const s = G.dismountSpot(v, d); if (!s) { none++; continue; } const nn = d.normal(s.x, s.z); if (d.rocks(s.x, s.z, 3).some(o => Math.hypot(o.x - s.x, o.z - s.z) < o.r + .36) || nn[1] < Math.cos(25.3 * Math.PI / 180)) wrong++; } ok(!wrong, `${w} getting out at 300 random places: ${wrong} bad spots, ${none} places too steep or blocked`); }
  }
  console.log(`${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
})();
