// Circuit racing on top of race.js: slipstream, starting lights, qualifying, pit stops, track limits, flags, penalties,
// lap and sector times, the ghost car of your best lap, and the final classification.
// Pure: no THREE, no DOM. Only events in a world with a circuit use it (G.Racing.on(def)); older events never reach this file.
//
// What it puts on the event:
//   ev.phase    'quali' | 'race' | 'trial'     ev.run   goes up by one at every (re)start, so the drawing side can reset itself
//   ev.lights   { on 0..5, out }  red lights before a race. They go out at a moment nobody can know in advance (seeded).
//   ev.flag     null | { kind:'yellow'|'blue', text }     ev.quali  null | { rows, left }  result of qualifying, shown before the race
//   ev.timing   { lap, last, best, delta, sectors:[{ t, diff }], sector, deleted }  for the player, seconds
//   ev.ghost    null | { vehicle, active, time }  pose of the car that drove your best lap. No collision.
//   ev.pit      null | { stage:'lane'|'work'|'leave', dist, left, total, tyre, wing }  while the player is in the pit lane
//   ev.corner   null | { dir:'left'|'right', dist m, speed m/s, brake 0 fine, 1 ease off, 2 brake }  the next corner that needs less speed
//   ev.rules    guide(n) = points of the racing line ahead for the line on the road: { x, z, yaw, k 0..2 as brake }
//               snapshot(), apply(s), tower(n), classification(), nextTyre(), callPit(), skipQuali(), startRace(ids), log
// unit extras: id, penalty, warnings, stops, lapTimes, retired, gone, deleted.
//
// Online: every computer judges the cars it drives itself (vehicle.remote is false there). snapshot() is plain JSON with those cars and, on
// the host, the phase, the grid order and the lights. apply(snapshot) takes over the rows of cars that are remote here. Send it about
// twice a second and after every new ev.rules.log entry. The driving help level is read from vehicle.assist: 'full', 'some' or 'off'. opts: host (false on guests), quali, seed (must be the same everywhere).
{
globalThis.G ??= {};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot, mod = (a, n) => (a % n + n) % n;
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'), r3 = v => v == null ? null : Math.round(v * 1000) / 1000;
// Game values, chosen for play and not measured. Real tyre stops take 2 to 3 s; a new nose takes about 10 s.
const RULES = { lights: 5, gap: 1, falseStart: 5, warnings: 3, limit: 5, tyres: 3, wing: 5, moved: 0.4, retireAfter: 10, free: 3, tries: 2, lost: 1.8, help: 3, runup: 420, wrecks: 2 };
const HZ = 20;                                    // ghost samples a second

const R = G.Racing = { RULES };
R.on = def => !!def && (def.world === 'circuit' || !!G.WORLDS?.[def.world]?.circuit) && (def.kind === 'race' || def.kind === 'trial');

// ---------- slipstream ----------
// How much of the wake of car w reaches car v: [drag help, disturbed air], both 0..1. The wake starts at the tail, spreads and fades.
R.wake = (v, w) => {
  const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw), dx = v.x - w.x, dz = v.z - w.z, back = -(dx * fx + dz * fz); if (back < 2 || back > 110) return [0, 0];
  const side = Math.abs(dx * -fz + dz * fx), str = clamp((hyp(w.vx, w.vz) - 8) / 25, 0, 1) * Math.max(0, Math.cos(v.yaw - w.yaw)) * clamp((back - 2) / 3, 0, 1);
  const far = Math.max(0, back - 7);
  return [str * Math.exp(-far / 30) * Math.exp(-((side / (1.1 + 0.04 * back)) ** 2)), str * Math.exp(-far / 16) * Math.exp(-((side / (1.4 + 0.05 * back)) ** 2))];
};
// Sets v.draft and v.dirty on every car. Two cars ahead add up but never past 1.
R.slipstream = (cars, dt = 1) => {
  const k = 1 - Math.exp(-dt / 0.12);
  for (const v of cars) { let a = 1, b = 1; for (const w of cars) { if (w === v || (w.x - v.x) ** 2 + (w.z - v.z) ** 2 > 12100) continue; const [d, t] = R.wake(v, w); a *= 1 - d; b *= 1 - t; }
    v.draft = (v.draft || 0) + (1 - a - (v.draft || 0)) * k; v.dirty = (v.dirty || 0) + (1 - b - (v.dirty || 0)) * k; }
};

// ---------- starting lights ----------
R.lightPlan = (seed, run = 0) => ({ total: RULES.lights * RULES.gap + 0.5 + 2.3 * G.rng((seed * 7919 + run * 104729 + 17) >>> 0)() });      // seconds from the start of the count to "out"

// ---------- ghost: position 20 times a second, packed as 8 bytes a sample ----------
R.ghost = {
  key: def => `fastracing.ghost.${def.id}.${def.vehicle}`,
  // rec: { time, sectors:[s], tyre, p:[[x,y,z,yaw]...] }
  encode(rec) {
    const n = rec.p.length, a = new Int16Array(n * 4), o = [0, 0, 0], s = rec.p[0].slice(0, 3).map(r3);
    for (let i = 1; i < n; i++) for (let e = 0; e < 3; e++) { const d = clamp(Math.round((rec.p[i][e] - s[e]) * 100) - o[e], -32767, 32767); a[i * 4 + e] = d; o[e] += d; }     // steps in cm, measured from the rounded position so errors do not add up
    for (let i = 0; i < n; i++) a[i * 4 + 3] = Math.round(wrap(rec.p[i][3]) * 1e4);
    const b = new Uint8Array(a.buffer); let t = ''; for (let i = 0; i < b.length; i += 4096) t += String.fromCharCode(...b.subarray(i, i + 4096));
    return JSON.stringify({ v: 1, time: r3(rec.time), sectors: (rec.sectors || []).map(r3), tyre: rec.tyre || null, s, d: btoa(t) });
  },
  decode(text) {
    try { const j = JSON.parse(text); if (j.v !== 1 || !(j.time > 0)) return null; const t = atob(j.d), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i);
      const a = new Int16Array(b.buffer), o = [0, 0, 0], p = []; for (let i = 0; i < a.length / 4; i++) { for (let e = 0; e < 3; e++) o[e] += a[i * 4 + e]; p.push([j.s[0] + o[0] / 100, j.s[1] + o[1] / 100, j.s[2] + o[2] / 100, a[i * 4 + 3] / 1e4]); }
      return p.length > 1 ? { time: j.time, sectors: j.sectors || [], tyre: j.tyre, p } : null; } catch (e) { return null; }
  },
  at(rec, t) { const f = t * HZ, i = Math.floor(f), n = rec.p.length; if (i < 0 || i >= n - 1) return null; const a = rec.p[i], b = rec.p[i + 1], k = f - i; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + wrap(b[3] - a[3]) * k, hyp(b[0] - a[0], b[2] - a[2]) * HZ]; },
  load: def => { try { return R.ghost.decode(globalThis.localStorage?.getItem(R.ghost.key(def)) || ''); } catch (e) { return null; } },
  save: (def, rec) => { try { globalThis.localStorage?.setItem(R.ghost.key(def), R.ghost.encode(rec)); return true; } catch (e) { return false; } }
};

// ---------- pit lane geometry ----------
R.pitLane = track => {
  const p = track?.pit; if (!p?.pts?.length || !p.boxes?.length) return null;
  const P = p.pts, S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = S[S.length - 1];
  const on = (x, z) => { let b = [1e18]; for (let i = 0; i < P.length - 1; i++) { const ax = P[i][0], az = P[i][1], ex = P[i + 1][0] - ax, ez = P[i + 1][1] - az, l = ex * ex + ez * ez || 1e-9, k = clamp(((x - ax) * ex + (z - az) * ez) / l, 0, 1), dx = x - ax - ex * k, dz = z - az - ez * k, d = dx * dx + dz * dz; if (d < b[0]) b = [d, S[i] + k * (S[i + 1] - S[i]), (dx * -ez + dz * ex) / Math.sqrt(l)]; } return { d: Math.sqrt(b[0]), s: b[1], lat: b[2] }; };   // lat: right of travel is positive
  const at = (s, lat = 0) => { s = clamp(s, 0, L); let i = 0; while (i < P.length - 2 && S[i + 1] < s) i++; const l = S[i + 1] - S[i] || 1, k = (s - S[i]) / l, ex = (P[i + 1][0] - P[i][0]) / l, ez = (P[i + 1][1] - P[i][1]) / l; return [P[i][0] + ex * l * k - ez * lat, P[i][1] + ez * l * k + ex * lat]; };
  return { pts: P, L, on, at, speed: p.speed || 22, entryS: p.entryS, exitS: p.exitS, boxes: p.boxes.map(b => { const q = on(b.x, b.z); return { ...b, s: q.s, lat: q.lat }; }) };
};

const worst = v => v.tyres?.wear ? Math.max(...v.tyres.wear) : 0, wing = v => v.health?.fwing ?? 1;
const broken = v => !!v.health && ((v.health.body ?? 1) <= 0.02 || (v.health.susp || []).some(q => q <= 0.02));

// ---------- one event ----------
// H, from race.js: c course, laps, G0 gates a lap, need gate passages, data, seed, opts, units, me, say(text, s), restart(), finish(unit)
R.make = (ev, H) => {
  const { c, laps, G0, need, data, opts, units, me } = H, def = ev.def, L = c.L, isRace = def.kind === 'race', host = opts.host !== false;
  const pits = R.pitLane(data.track), lim = G.raceTools?.LIMITS?.[def.vehicle] || { base: 3, lock: 0.35, r: 1 }, kinds = typeof data.surface(c.pts[0][0], c.pts[0][1])?.kind === 'string';
  const cuts = data.track?.sectors?.length === 2 ? data.track.sectors : [L / 3, L * 2 / 3];
  units.forEach((u, q) => { u.id ??= u.player ? 'me' : u.name || 'car' + q; u.grid0 = u.grid; u.boxN = q; });
  const byId = id => units.find(u => String(u.id) === String(id)), local = u => !u.vehicle.remote, assist = () => me.vehicle.assist || 'some', fixable = () => !!(pits && me.vehicle.service);
  let run = 0, total = 0, t0 = 0, tick = 0, judge = 0, best = null, trace = null, rec = null, tyre = null, logN = 0, hintT = 0, seen = {}, best3 = [];
  ev.phase = !isRace ? 'trial' : opts.quali ? 'quali' : 'race'; ev.run = 0; ev.racing = true; ev.ghost = null;
  const flying = () => ev.phase !== 'race', race = () => ev.phase === 'race';
  const kindAt = (x, z) => data.surface(x, z)?.kind;
  const log = (u, kind, text, sec = 0) => { rules.log.push({ n: ++logN, t: r3(ev.total), id: u?.id ?? null, kind, sec, text }); if (rules.log.length > 24) rules.log.shift(); if (u === me && text) H.say(text, 4.5); };

  // ---------- weather: which tyres, when to change them, what to tell the player (js/weather.js) ----------
  const sky = ev.weather && !ev.weather.dry && G.Weather || null, rainy = !!sky && fixable(), lapS = L / 43, soaked = () => rainy && sky.gain(ev.weather, 0, 1, lapS) > 0;      // lapS: about a beginner's lap, seconds
  const wetGain = n => rainy ? sky.gain(ev.weather, flying() ? 0 : ev.total + 12, Math.max(n, 0.5), lapS) : -1, STOP = 23;      // STOP: seconds a pit stop costs
  const bestTyre = n => wetGain(n) > 0 ? 'wet' : n >= 3 ? 'hard' : 'soft';
  function wrongTyre(u) { const n = laps - u.lap, g = wetGain(n), wet = u.vehicle.tyres?.compound === 'wet'; return n < 1 ? -99 : (wet ? -g : g) - STOP; }      // seconds that a stop for other tyres would win
  const SKY = { t: 0, said: {} };
  function skies(dt) {                            // one line, for a few seconds, each only once
    const P = ev.weather; if (!race() || ev.state !== 'running') return ''; const t = ev.total, wet = me.vehicle.tyres?.compound === 'wet', left = laps - me.lap, can = fixable() && left >= 1 && !me.pit.want && !me.pit.in, once = (k, text, s = 7) => (SKY.said[k] = (SKY.said[k] || 0) + dt) < s ? text : '';
    if (wet && can && t > 5 && ev.wx?.shine < (sky ? 1 : .2) && (!sky || ev.wx.line < .03 && !(P.starts != null && P.starts > t - 40))) return once('driest', 'The road is dry. Press B for a pit stop with dry tyres.', 8);
    if (!sky) return '';
    if (P.starts != null) { const to = P.starts - t; if (to > 0 && to < 62 && t > 2.5) return once('soon', `Rain in about ${to > 45 ? 'one minute' : to > 25 ? 'half a minute' : 'a few seconds'}. ${can && !wet ? 'Press B for wet tyres.' : 'The road will be slippery.'}`);
      if (ev.wx.line > 0.12 && !wet) return can && wrongTyre(me) > -8 ? once('wet', 'The road is getting wet. Press B for wet tyres, and brake earlier.', 9) : once('slip', 'The road is getting wet. Brake earlier.', 6); }
    if (P.stops != null) { if (t > P.stops + 4 && t < P.stops + 11) return once('dry', 'The rain has stopped. The dark road is still wet, the pale line is drying.', 7); if (wet && can && wrongTyre(me) > 0) return once('slicks', 'The road is nearly dry. Press B for dry tyres.', 8); }
    return '';
  }

  // ---------- places on the road ----------
  function spot(q) {                              // starting position of grid place q (0 = front)
    const g = data.track?.grid?.[q]; if (race() && g) return [g.x, g.z, g.yaw];
    if (race()) { const i = c.ix(-Math.round((8 + q * 8) / c.ds)), [x, z] = c.at(i, (q % 2 ? 1 : -1) * Math.min(3, c.hw * 0.4)); return [x, z, c.yawC[i]]; }
    const n = units.length, up = Math.min(def.flying || RULES.runup, L * 0.3), gap = Math.min(60, L * 0.15 / n), i = c.ix(-Math.round((up + q * gap) / c.ds)), [x, z] = c.at(i, 0); return [x, z, c.yawC[i]];
  }
  // Recover on the circuit: back on the track where nobody is, and for a moment no other car can touch it. Without this two cars that
  // recover on the same spot hit each other for ever. A broken wing stays broken: the pits mend it.
  const guard = u => { const v = u.vehicle, raw = v.recover; if (!raw || v.remote || v.guarded) return; v.guarded = true; v.recover = () => rescue(u, raw); }; units.forEach(guard);
  // Online: this computer goes on with a car that another one drove, on the tyres it had.
  function adopt(u) { guard(u); const v = u.vehicle, inPit = u.pit.in; if (v.tyres) v.compound = v.tyres.compound; u.t0 = u.lapTimes.reduce((a, b) => a + b, 0); startLap(u); u.pit = { ...u.pit, in: false, call: inPit, want: false, asked: u.lap, work: 0, done: false }; u.react = u.offT = u.slowT = u.downT = 0; }
  function rescue(u, raw) {
    const v = u.vehicle, H0 = v.health && { ...v.health }; if (u.retired) return v;
    if (!u.player && race() && ev.state === 'running' && !u.finished && broken(v) && ++u.wrecks > RULES.wrecks) { u.retired = true; u.outT = 0; log(u, 'retired', ''); H.say(`${u.name} is out of the race.`, 3); return v; }
    raw.call(v); if (H0 && v.health && pits) { v.health.fwing = Math.min(v.health.fwing, H0.fwing); v.health.rwing = Math.min(v.health.rwing, H0.rwing); }
    if (u.pit.in || !v.place) return v; let bi = c.near(v.x, v.z), at = null; const side = (v.x - c.pts[bi][0]) * c.nx[bi] + (v.z - c.pts[bi][1]) * c.nz[bi], room = Math.max(0, c.hw - 2);
    for (let k = 0; k < 24 && !at; k++) { const i = c.ix(bi - Math.round((k >> 2) * 7 / c.ds)), o = [clamp(side, -room, room), side > 0 ? room : -room, side > 0 ? -room : room, 0][k % 4], [x, z] = c.at(i, o); if (alone(u, x, z, 5.5)) at = [x, z, c.yawC[i]]; }
    if (at) { v.nx = 1e9; v.look?.(at[0], at[1]); v.place(...at); } u.free = RULES.free; return v;
  }
  function alone(u, x, z, d) { return units.every(o => o === u || o.gone || hyp(o.vehicle.x - x, o.vehicle.z - z) > d); }
  function helped(u, dt) {                        // after a recovery: untouchable for 3 s and until nobody is on the same spot. With full help the car recovers by itself
    const v = u.vehicle; if (u.free > 0) { u.free -= dt; if (u.free <= 0 && !alone(u, v.x, v.z, 5.5) && u.free > -6) u.free = 0.1; }
    if (u !== me || me.finished || ev.state !== 'running') return; const down = v.state === 'crashed' || 1 - 2 * ((v.q?.[0] ?? 0) ** 2 + (v.q?.[2] ?? 0) ** 2) < 0.35; u.downT = down ? (u.downT || 0) + dt : 0;
    const away = Math.abs(u.lat) - (u.latWas ?? 0) > -0.8 * dt; u.latWas = Math.abs(u.lat);     // off the road and not coming back to it
    u.lostT = !u.pit.in && (u.offT > 1 || u.pit.near && u.offT === 0 && !onRoad(u)) && ((v.speed || 0) < 5 || away && (v.speed || 0) < 14) ? (u.lostT || 0) + dt : 0;
    if ((u.downT > RULES.help || u.lostT > RULES.lost) && assist() === 'full') { u.downT = u.lostT = 0; v.recover(); u.offT = 0; }
  }
  function restart() {                            // called by race.js after every vehicle is on its spot
    ev.run = ++run; SKY.said = {}; t0 = 0; judge = tick = 0; hintT = 0; ev.flag = null; ev.quali = null; ev.pit = null; seen = {}; rec = null;
    total = race() ? R.lightPlan(H.seed, run).total : 3; ev.countdown = total; ev.lights = race() ? { on: 0, out: false } : null;
    units.forEach((u, q) => {
      const v = u.vehicle, w = G.rng(H.seed * 53 + q * 11 + run);
      Object.assign(u, { gx: v.x, gz: v.z, penalty: 0, warnings: 0, falseStart: false, stops: 0, retired: false, wrecks: 0, gone: false, deleted: false, qtime: null, qlaps: 0, qbest: null, lapsDone: 0, t0: 0, sx: u.s, offT: 0, offFrom: 0, offHit: false, onT: 1, hitT: 9, slowT: 0, outT: 0, trace: new Float32Array(Math.ceil(laps * L / HZ) + 4), traceN: 0, sect: [], lastSect: null, bestSect: [null, null, null], free: 0, downT: 0, lapTimes: [], react: 0.15 + 0.35 * (1 - (u.skill ?? 0.8)) + 0.2 * w(), pit: { in: false, call: false, want: false,  asked: 0, s: 0, lat: 0, work: 0, need: 0, done: false, tyre: null } });
      v.gone = false; v.draft = v.dirty = 0;
      if (flying()) { u.passed = -1; u.next = 0; }
      if (v.service && !u.player && local(u)) { const t = w() < 0.5 ? 'soft' : 'hard'; v.service({ tyres: soaked() ? 'wet' : t, wing: false }); }
    });
    if (me.vehicle.service && (tyre || rainy)) me.vehicle.service({ tyres: tyre || (soaked() ? 'wet' : 'soft'), wing: false });      // the right tyres for the start, without asking
    me.pit.tyre = null; best3 = [];
    if (ev.phase === 'trial') { best = R.ghost.load(def); trace = best && traceOf(best); if (best) { const v = ev.ghost?.vehicle || G.makeVehicle(def.vehicle, { data, env: ev.env, seed: 1 }); ev.ghost = { vehicle: v, active: false, time: best.time }; } else ev.ghost = null; } else { best = trace = ev.ghost = null; }
    me.lapTrace = new Float32Array(c.n + 1); ev.timing = { lap: 0, last: null, best: best?.time ?? null, delta: null, sectors: [], sector: 0, deleted: false };
  }
  function traceOf(g) {                           // time at every station of a recorded lap
    const T = new Float32Array(c.n + 1).fill(-1); let i = c.near(g.p[0][0], g.p[0][2], 0, 0); if (i > c.n / 2) i = 0; T[0] = 0; let top = 0;
    g.p.forEach(([x, , z], k) => { i = c.near(x, z, i, 14); if (i > top && i - top < 40) { const t = k / HZ; for (let j = top + 1; j <= i; j++) T[j] = T[top] + (t - T[top]) * (j - top) / (i - top); top = i; } });
    for (let j = top + 1; j <= c.n; j++) T[j] = T[top] + (g.time - T[top]) * (j - top) / (c.n - top); return T;
  }

  // ---------- before the physics step ----------
  function pre(dt) {
    if (ev.state === 'countdown' && ev.lights) ev.lights.on = clamp(Math.floor((total - ev.countdown) / RULES.gap), 0, RULES.lights);
    else if (ev.lights && !ev.lights.out && ev.state !== 'countdown') { ev.lights.on = 0; ev.lights.out = true; }
    const run = units.filter(u => !u.gone && !u.pit.in).map(u => u.vehicle); if (ev.phase === 'quali') for (const v of run) v.draft = v.dirty = 0; else R.slipstream(run, dt);
    for (const u of units) if (u.pit.in || u.gone) u.vehicle.draft = u.vehicle.dirty = 0;
  }
  // Inputs for a computer driver when the usual one must not drive: waiting to react, in the pit lane, slowing down after the finish.
  function pilot(u, dt, asPlayer) {
    const v = u.vehicle;
    if (!asPlayer && ev.total < u.react) return { gas: 0, brake: 0, steer: 0, handbrake: true, lean: 0 };
    if (!pits || u.finished) return null;
    const s = mod(u.sx, L), to = mod(pits.entryS - s, L), sp = v.speed || 0, p = u.pit;
    if (!asPlayer && race() && v.service && !p.call && !p.in && p.asked !== u.lap && to < 260 && to > 120) { p.asked = u.lap; const left = laps - u.lap; p.call = left >= 1 && (wrongTyre(u) > (G.RIVALS?.[u.driver || u.id]?.dare ?? 0) || worst(v) > (left > 1 ? 0.65 : 0.78) || wing(v) < 0.45); }
    if (!p.call) return null;
    const stopD = Math.max(0, sp * sp - pits.speed ** 2) / 14; const q = pits.on(v.x, v.z), inside = p.in || (q.d < 6 && q.s > 3 && q.s < pits.L / 2);
    if (!inside && to > stopD + 60 && to < L - 25) return null;                    // not there yet
    if (inside && q.s > pits.L - 4) { p.call = false; return null; }
    const box = pits.boxes[u.boxN % pits.boxes.length], togo = box.s - q.s, look = clamp(4 + sp * 0.45, 5, 30); let want = pits.speed - 0.3, x, z;
    const lane = s => { if (p.done && s > box.s + 3) return box.lat * clamp(1 - (s - box.s - 3) / 12, 0, 1); return box.lat * clamp(1 - Math.abs(box.s - s) / 14, 0, 1); };
    if (!inside) { const e = pits.at(0), k = c.near(e[0], e[1], c.ix(Math.round(pits.entryS / c.ds)), 14), lat = (e[0] - c.pts[k][0]) * c.nx[k] + (e[1] - c.pts[k][1]) * c.nz[k]; const d = hyp(e[0] - v.x, e[1] - v.z);
      if (d > look) [x, z] = c.at(c.ix(u.i + Math.round(look / c.ds)), clamp(lat, -c.hw + 1.2, c.hw - 1.2)); else [x, z] = pits.at(look - d); const P = u.ai?.plan || planned(); want = Math.min(Math.sqrt(pits.speed ** 2 + 2 * 7 * Math.max(0, d - 4)), P[u.i] * 0.95, P[c.ix(u.i + 3)] * 0.95); }
    else { const s1 = Math.max(q.s + look, 0); [x, z] = pits.at(!p.done && togo > 0 ? Math.min(s1, box.s + 3) : s1, lane(!p.done && togo > 0 ? Math.min(s1, box.s) : s1)); if (!p.done && togo > -2) want = Math.min(want, Math.sqrt(2 * 3.5 * Math.max(0, togo - 0.2)));
      for (const o of units) if (o !== u && !o.gone && o.pit.in && o.pit.s > q.s + 1 && o.pit.s < q.s + 14 && Math.abs(o.pit.lat - q.lat) < 2.4) want = Math.min(want, Math.max(0, (o.vehicle.speed || 0) + (o.pit.s - q.s - 8) * 0.8)); }
    const al = wrap(Math.atan2(-(x - v.x), -(z - v.z)) - v.yaw), dist = Math.max(hyp(x - v.x, z - v.z), 2);
    // The single-seater steers by sideways push (see G.formulaDriver), the others by wheel angle.
    const steer = v.kind === 'formula' && v.most ? -2 * Math.sin(al) / dist * sp * sp / Math.max(0.1, Math.min(0.104 * sp * sp, v.most * 0.97)) : -Math.atan(2 * Math.sin(al) * lim.base / dist) / lim.lock;
    return { gas: clamp((want - sp) * 0.35, 0, 1), brake: clamp((sp - want - 0.2) * (v.most ? 0.15 : 0.4), 0, 1), steer: clamp(steer, -1, 1), handbrake: false, lean: 0, raw: true };
  }
  // Last word on every input of a car driven here: the start, the pit limiter, the box, boost for the computer drivers.
  function drive(u, w, dt, input) {
    const v = u.vehicle, sp = v.speed || 0, p = u.pit; if (!local(u)) return w;
    if (ev.state === 'countdown') {
      if (!u.player || !race() || assist() === 'full' || u.falseStart || !input) return w;
      return input.gas > 0.02 ? { ...input, handbrake: false, boost: false } : { ...w, steer: input.steer || 0 };
    }
    if (u.finished) { const slow = sp > (u.player ? 30 : 45); return { ...w, gas: slow ? 0 : Math.min(w.gas || 0, 0.6), brake: slow ? Math.max(w.brake || 0, 0.12) : w.brake || 0, boost: false }; }
    if (p.in) {
      const box = pits.boxes[u.boxN % pits.boxes.length], togo = box.s - p.s; w = { ...w, boost: false };
      if (p.work > 0 && !p.done) return { gas: 0, brake: 1, steer: 0, handbrake: true, lean: 0 };
      if (sp > pits.speed + 0.2) { w.gas = 0; w.brake = Math.max(w.brake || 0, clamp((sp - pits.speed) * 0.25, 0.1, 1)); } else if (sp > pits.speed - 1.5) w.gas = Math.min(w.gas || 0, (pits.speed - sp) * 0.5 + 0.1);
      if (u.player && v.service && !p.done && assist() !== 'off' && togo > -2.4) { const most = Math.sqrt(2 * 4 * Math.max(0, togo - 0.3)); if (sp > most) { w.gas = 0; w.brake = Math.max(w.brake || 0, clamp((sp - most) * 0.6 + 0.15, 0, 1)); } if (Math.abs(togo) < 1.2) { w.gas = 0; w.brake = 1; } }
      return w;
    }
    if (!u.player && v.boost && w.boost === undefined) { const near = units.some(o => o !== u && !o.gone && o.sx < u.sx && u.sx - o.sx < 25); return { ...w, boost: w.gas > 0.95 && sp > 25 && Math.abs(w.steer) < 0.12 && v.boost.store > (v.boost.on ? 0.05 : 0.4) && (v.draft > 0.25 || near) }; }
    return w;
  }

  // ---------- gates, laps, sectors ----------
  function lapTime(u) { return ev.total - u.t0; }
  function relap(u) { u.passed = 0; u.next = 1 % G0; u.lap = 1; u.s -= L; u.sx -= L; u.t0 = ev.total; startLap(u); }
  function startLap(u) { u.sect = []; u.deleted = false; u.traceN = u.traceN || 0; if (u === me) { me.lapTrace.fill(0); me.lapTop = 0; rec = ev.phase === 'trial' ? { p: [] } : null; tick = 0; ev.timing.sectors = []; ev.timing.sector = 0; ev.timing.deleted = false; ev.timing.delta = null; } }
  function sectorDone(u, n, t) {                  // n: 0, 1, 2. t: lap time at the end of it
    const time = t - u.sect.reduce((a, b) => a + b, 0), ref = u === me && best ? best.sectors?.[n] : u.bestSect[n]; u.sect[n] = time; const own = u.bestSect[n]; if (!u.deleted && (own == null || time < own)) u.bestSect[n] = time;
    if (u === me) { ev.timing.sectors[n] = { t: time, diff: ref != null ? time - ref : null }; ev.timing.sector = n + 1; }
  }
  // Called for every gate passage. Returns true when race.js must not go on with its usual end-of-race check.
  function passed(u, lap) {
    if (flying() && u.passed === 0) { u.t0 = ev.total; startLap(u); u.lap = 1; u.next = 1 % G0; if (u === me) H.say(ev.phase === 'quali' ? 'Your qualifying lap starts now.' : 'Your timed lap starts now.', 2.5); return true; }
    if (u.passed % G0 || u.passed <= 0) return false;
    const t = lapTime(u), ok = !u.deleted; if (!local(u) && !flying()) { u.t0 = ev.total; u.lapsDone++; return false; }
    if (u.sect.length === 2) sectorDone(u, 2, t); u.lastSect = u.sect.slice();
    if (ok || race()) u.lapTimes.push(t); u.lapsDone++;
    if (u === me) {
      ev.timing.last = t; const good = ok && (ev.timing.best == null || t < ev.timing.best); if (good) { ev.timing.best = t; }
      if (ev.phase === 'trial' && good) { if (rec) { const v = u.vehicle; rec.p.push([v.x, v.y, v.z, v.yaw]); best = { time: t, sectors: u.sect.slice(), tyre: v.tyres?.compound, p: rec.p }; R.ghost.save(def, best); ev.saved = true; } }
      if (race() && good) { me.lapTrace[c.n] = t; trace = me.lapTrace.slice(); best3 = u.sect.slice(); }
    }
    if (ev.phase === 'quali') { if (u.qtime == null) {       // a person has RULES.tries timed laps and the best one counts, a rival has one
        u.qlaps++; if (ok) u.qbest = Math.min(u.qbest ?? Infinity, t); const more = (u.player || u.control === 'remote') && u.qlaps < RULES.tries; if (!more) u.qtime = u.qbest ?? Infinity;
        if (u === me) log(u, 'quali', !more ? '' : ok ? 'That lap counts. One more lap to beat it.' : 'Lap 2 of 2 starts now. This one can count.'); }
      relap(u); return true; }
    if (ev.phase === 'trial') { if (!ok) { relap(u); H.say('That lap did not count. A new timed lap starts now.', 5); return true; } return false; }
    u.t0 = ev.total; startLap(u);
    if (u.passed < need && units.some(o => o.finished && o.lapsDone >= laps)) { if (u === me) H.say('The winner has finished, so your race ends here too.', 5); H.finish(u); return true; }
    return false;
  }
  function finished(u) { u.time = flying() ? lapTime(u) : ev.total; u.lapsDone = Math.min(u.lapsDone, laps); }

  // ---------- rules, after the physics step ----------
  function wheels(v) { const s = Math.sin(v.yaw), k = Math.cos(v.yaw); return (v.wheels?.length ? v.wheels : [{ x: -0.8, z: -1.5 }, { x: 0.8, z: -1.5 }, { x: -0.8, z: 1.5 }, { x: 0.8, z: 1.5 }]).map(w => Number.isFinite(w.gx) && (w.gx || w.gz) ? [w.gx, w.gz] : [v.x + k * w.x + s * w.z, v.z - s * w.x + k * w.z]); }
  const onRoad = u => kinds ? wheels(u.vehicle).some(([x, z]) => { const k = kindAt(x, z); return k === 'asphalt' || k === 'kerb' || k === 'pit'; }) : wheels(u.vehicle).some(([x, z]) => Math.abs((x - c.pts[u.i][0]) * c.nx[u.i] + (z - c.pts[u.i][1]) * c.nz[u.i]) <= c.hw + 0.8);
  function limits(u, h) {
    const v = u.vehicle, ok = v.airborne || u.pit.in || u.pit.near || onRoad(u);
    if (!ok) { if (u.offT === 0) { u.offFrom = Math.max(v.speed || 0, 1); u.offHit = u.hitT < 1.5; let b = 0; for (let j = -12; j <= 12; j++) b += c.k[c.ix(u.i + j)]; u.offIn = Math.abs(b) > 0.05 && b * u.lat > 0; } u.offT += h; u.onT = 0; if (u.offT > 0.12 && flying() && !u.deleted && u.passed >= 0 && u.qtime == null) { u.deleted = true; if (u === me) { ev.timing.deleted = true; log(u, 'deleted', ev.phase !== 'quali' ? 'All four wheels left the track. This lap will not count.' : u.qlaps + 1 < RULES.tries ? 'You left the track, so this lap will not count. You get one more lap after it.' : u.qbest != null ? 'You left the track, so this lap will not count. Your first lap still counts.' : 'You left the track, so this lap will not count. You start from your usual place.'); } } return; }
    if (u.offT > 0 && (u.onT += h) > 0.3) { const long = u.offT; u.offT = 0; if (!race() || long < 0.12) return;
      if (u.offHit || (v.speed || 0) < u.offFrom * 0.7) return;                   // pushed off, or it cost plenty of time already: no warning
      if (u === me && assist() === 'full' && !u.offIn) return;                       // with full help only a cut across the inside of a bend counts
      u.warnings++; if (u.warnings <= RULES.warnings) log(u, 'warning', `All four wheels left the track. Warning ${u.warnings} of ${RULES.warnings}.`); else { u.penalty += RULES.limit; log(u, 'penalty', `You left the track again. ${RULES.limit} seconds are added to your time.`, RULES.limit); } }
  }
  function pitStep(u, dt) {
    const v = u.vehicle, p = u.pit, s = mod(u.sx, L), near = p.in || p.call || mod(s - pits.entryS + 60, L) < mod(pits.exitS - pits.entryS, L) + 120; if (!near) { p.near = false; return; }
    const q = pits.on(v.x, v.z), inside = q.d < 9 && q.s > 0.5 && q.s < pits.L - 0.5 && (kinds ? kindAt(v.x, v.z) === 'pit' : q.d < 5 && Math.abs((v.x - c.pts[u.i][0]) * c.nx[u.i] + (v.z - c.pts[u.i][1]) * c.nz[u.i]) > c.hw);
    p.s = q.s; p.lat = q.lat; p.near = q.d < 5;             // also the bits of road in and out of the pit lane
    if (inside && !p.in) { p.in = true; p.want = false; p.done = false; p.work = 0; p.inT = 0; if (u === me) H.say('Pit lane. The car holds the speed limit for you.', 3); }
    // when rain sends everybody in at once, cars can get wedged between two boxes: a car that wants to leave and cannot for 2 s (or that waits 9 s for its box) goes through the others until it is out
    if (!p.in) { p.wedge = 0; p.loose = false; } else if (!p.loose) { p.wedge = (v.speed || 0) < 1 && !(p.work > 0 && !p.done) ? (p.wedge || 0) + dt : 0; p.loose = p.wedge > (p.done ? 2 : 9) && (u !== me || p.done); }
    p.inT = inside ? 0 : (p.inT || 0) + dt; if (p.in && p.inT > 0.4) { p.in = p.call = false; if (u === me) H.say(p.done ? 'Back in the race. The speed limit is off.' : 'You are out of the pit lane.', 3); }
    if (!p.in || !v.service || p.done || !race()) return;
    const box = pits.boxes[u.boxN % pits.boxes.length];
    if (p.work > 0 || (Math.abs(box.s - q.s) < 2.6 && Math.abs(box.lat - q.lat) < 8.5 && (v.speed || 0) < 0.6)) {
      if (!p.work) { p.wing = wing(v) < 0.97 || (v.health?.rwing ?? 1) < 0.97; p.need = RULES.tyres + (p.wing ? RULES.wing : 0); if (!u.player) p.tyre = bestTyre(laps - u.lap); }
      p.work += dt; if (p.work >= p.need) { v.service({ tyres: p.tyre || nextFor(v), wing: p.wing }); p.done = true; u.stops++; p.tyre = null; log(u, 'stop', 'Go. Drive out of the pit lane.'); }
    }
  }
  const nextFor = v => bestTyre(laps - me.lap);
  function passedPits() {                         // meant to stop but drove past
    const p = me.pit, to = mod(pits.entryS - me.sx, L); if (!p.want || p.in) { p.close = false; return; } if (to < 60) p.close = true; else if (p.close && L - to > 60 && L - to < 400) { p.close = false; H.say('You passed the pit lane. The line will lead you in on the next lap.', 5); }
  }
  function retire(u, dt) {
    const v = u.vehicle; if (u.player) return;
    u.slowT = (v.speed || 0) < 2 && !u.pit.in ? u.slowT + dt : 0;
    if (!u.retired && !u.finished && broken(v) && u.slowT > 4 && u.wrecks < RULES.wrecks) { u.slowT = 0; v.recover(); }
    if (!u.retired && !u.finished && ((broken(v) && u.slowT > 4) || u.slowT > 30)) { u.retired = true; u.outT = 0; log(u, 'retired', ''); H.say(`${u.name} is out of the race.`, 3); }
    if (u.retired || u.finished) { u.outT += dt; const far = hyp(v.x - me.vehicle.x, v.z - me.vehicle.z); if ((u.retired && u.outT > RULES.retireAfter && far > 25) || (u.finished && u.outT > 6 && far > 160)) clear(u); }
  }
  function clear(u) { u.gone = true; const v = u.vehicle, b = pits?.boxes[u.boxN % pits.boxes.length]; if (b) v.reset(b.x, b.z, b.yaw); v.gone = true; v.vx = v.vy = v.vz = v.speed = 0; u.lat = 1e4; u.along = 0; }
  function flags() {
    ev.flag = null; if (ev.state !== 'running' || !race() || me.finished || me.pit.in) return; const s = mod(me.sx, L);
    for (const u of units) { if (u === me || u.gone || u.pit.in) continue; const v = u.vehicle, d = mod(u.sx - s, L);
      if (ev.total > 12 && (v.speed || 0) < 6 && d > 15 && d < 350) { ev.flag = { kind: 'yellow', text: 'Danger ahead: a slow car on the track. Slow down.' }; return; }
      if (!u.finished && u.sx - me.sx > L - 80 && L - d < 80 && u.along > 5) ev.flag = { kind: 'blue', text: 'A faster car is about to lap you. Let it pass.' }; }
  }
  function endQuali(dt, now) {
    const e = t => t == null ? 1e8 : t === Infinity ? 1e9 : t;
    if (!ev.quali) {
      const men = units.filter(u => u.player || u.control === 'remote'), left = now || ev.total > (def.limit || 600) || (host && men.some(u => u.qtime != null) && (hintT += dt) > 45); if (!men.every(u => u.qtime != null) && !left) return; if (!host) return;
      for (const u of units) if (u.qtime == null) u.qtime = u.qbest ?? (local(u) && u.passed >= 0 && !u.deleted && u.sx > L * 0.4 ? lapTime(u) / clamp(u.sx / L, 0.1, 1) : Infinity);
      const rows = units.slice().sort((a, b) => e(a.qtime) - e(b.qtime) || a.grid0 - b.grid0);
      // Qualifying must not cost a person a place for leaving the track: without a time (alone also with a slow one) they start where they would have without it, online 4th at best
      for (const u of men.slice().sort((a, b) => a.grid0 - b.grid0)) { const q = rows.indexOf(u), floor = men.length > 1 ? Math.max(u.grid0, 3) : u.grid0; if (q > floor && (men.length < 2 || !Number.isFinite(u.qtime))) { rows.splice(q, 1); rows.splice(floor, 0, u); } }
      ev.quali = { left: 7, rows: rows.map((u, q) => ({ place: q + 1, id: u.id, name: u.name, color: u.color, player: !!u.player, time: Number.isFinite(u.qtime) ? r3(u.qtime) : null })) };
    }
    if (host && (ev.quali.left -= dt) <= 0) startRace(ev.quali.rows.map(r => r.id));
  }
  function startRace(ids) { ev.phase = 'race'; (ids || units.slice().sort((a, b) => a.grid0 - b.grid0).map(u => u.id)).forEach((id, q) => { const u = byId(id); if (u) u.grid = q; }); H.restart(); }

  function post(dt) {
    for (const u of units) { if (u.gone) continue; const v = u.vehicle; u.sx = u.s + (v.x - c.pts[u.i][0]) * c.nz[u.i] - (v.z - c.pts[u.i][1]) * c.nx[u.i]; u.hitT = (v.impact || 0) > 1.5 ? 0 : u.hitT + dt; }
    if (ev.state === 'countdown') { if (race() && local(me) && !me.falseStart && hyp(me.vehicle.x - me.gx, me.vehicle.z - me.gz) > RULES.moved) { me.falseStart = true; me.penalty += RULES.falseStart; log(me, 'false start', `You moved before the lights went out. ${RULES.falseStart} seconds are added to your time.`, RULES.falseStart); } return; }
    if (!race() || ev.state !== 'countdown') for (const u of units) {
      if (u.gone) continue; const base = Math.max(0, u.passed < 0 ? 0 : Math.floor(u.passed / G0)) * L, ls = u.sx - base;
      if (u.passed >= 0 && !u.finished) { const k = Math.floor(u.sx / HZ); while (u.traceN <= k && u.traceN < u.trace.length) u.trace[u.traceN++] = ev.total;
        const n = u.sect.length; if (n < 2 && ls >= cuts[n] && ls < L) sectorDone(u, n, lapTime(u)); }
      if (local(u) && pits) pitStep(u, dt); if (local(u) && race()) retire(u, dt); if (local(u)) helped(u, dt);
    }
    judge += dt; if (judge > 0.05) { const h = judge; judge = 0; if (pits) passedPits(); for (const u of units) if (!u.gone && local(u) && !u.finished && !u.retired) limits(u, h); flags(); if (!me.finished && !me.pit.in) corner(); else ev.corner = null; }
    if (ev.phase === 'quali') endQuali(dt);
    mine(dt); order();
  }
  function mine(dt) {                             // the player's clock, time difference, ghost and pit picture
    const T = ev.timing, v = me.vehicle, live = me.passed >= 0 && !me.finished; T.lap = live ? lapTime(me) : 0;
    if (live) {
      const s = me.sx - Math.floor(me.passed / G0) * L, k = clamp(Math.floor(s / c.ds), 0, c.n); for (let j = (me.lapTop || 0) + 1; j <= k; j++) me.lapTrace[j] = T.lap; me.lapTop = Math.max(me.lapTop || 0, k);
      if (trace && s > 5) { const f = clamp(s / c.ds, 0, c.n - 0.001), i = Math.floor(f); T.delta = T.lap - (trace[i] + (trace[i + 1] - trace[i]) * (f - i)); } else T.delta = null;
      if (rec && tick++ % (120 / HZ) === 0 && rec.p.length < 12000) rec.p.push([v.x, v.y, v.z, v.yaw]);
    }
    if (ev.ghost) { const a = live && best ? R.ghost.at(best, T.lap) : null, g = ev.ghost; g.active = !!a; if (a) { const o = g.vehicle, p = g.pitch = (g.pitch || 0) + (Math.atan2((R.ghost.at(best, T.lap + 0.1) || a)[1] - a[1], Math.max(a[4] * 0.1, 0.5)) - (g.pitch || 0)) * 0.1; o.x = a[0]; o.y = a[1]; o.z = a[2]; o.yaw = a[3]; o.speed = a[4]; o.vx = -Math.sin(a[3]) * a[4]; o.vz = -Math.cos(a[3]) * a[4]; const sy = Math.sin(a[3] / 2), cy = Math.cos(a[3] / 2), sp = Math.sin(p / 2), cp = Math.cos(p / 2); o.q = [cy * sp, sy * cp, -sy * sp, cy * cp]; for (const w of o.wheels || []) w.spin = (w.spin || 0) + a[4] / (w.r || 0.35) * dt; } }
    const p = me.pit; ev.pit = !p.in ? null : { stage: p.done || !v.service || !race() ? 'leave' : p.work > 0 ? 'work' : 'lane', dist: pits.boxes[me.boxN % pits.boxes.length].s - p.s, left: Math.max(0, p.need - p.work), total: p.need, tyre: p.tyre || nextFor(v), wing: !!p.wing };
  }

  // ---------- who is where ----------
  const done = u => !u.finished ? u.progress : u.lapsDone >= laps ? 1e12 : u.lapsDone * L;      // a lapped car that was waved off stays behind those still ahead of it on the road
  const rankKey = (a, b) => (!!a.left - !!b.left) || (a.retired - b.retired) || (a.finished && b.finished ? b.lapsDone - a.lapsDone || (a.time + a.penalty) - (b.time + b.penalty) : done(b) - done(a)) || a.grid - b.grid;
  function order() {
    if (ev.phase === 'quali') { const f = u => u.qtime ?? 1e8; units.slice().sort((a, b) => f(a) - f(b) || a.grid - b.grid).forEach((u, q) => u.place = q + 1); }
    else units.slice().sort(rankKey).forEach((u, q) => u.place = q + 1); if (!ev.result) ev.place = me.place;
  }
  const passT = (u, s) => { const f = s / HZ, i = Math.floor(f); return i < 0 || i + 1 >= u.traceN ? null : u.trace[i] + (u.trace[i + 1] - u.trace[i]) * (f - i); };   // when u was at s
  function tower(max = 99) {                      // rows for the position list, gap in seconds behind the car in the lead
    const l = units.filter(u => !u.left).sort((a, b) => a.place - b.place), a = l[0];      // left: that player has gone (online)
    let rows = l.map(u => { let gap = null, note = ''; if (ev.phase === 'quali') { gap = Number.isFinite(u.qtime) ? u.qtime : null; note = u.qtime === Infinity ? 'No time' : gap == null ? 'On track' : ''; } else if (u.retired) note = 'Out'; else if (u.pit.in) note = 'Pit'; else if (u === a) note = 'Leader'; else if (u.finished && a.finished && u.lapsDone < a.lapsDone) note = `${a.lapsDone - u.lapsDone} lap${a.lapsDone - u.lapsDone > 1 ? 's' : ''}`; else if (u.finished && a.finished) gap = u.time + u.penalty - a.time - a.penalty; else { const n = Math.floor((a.sx - u.sx) / L); const t = passT(a, u.sx); if (n >= 1) note = `${n} lap${n > 1 ? 's' : ''}`; else if (t != null && u.sx > 0) gap = Math.max(0, ev.total - t); }
      return { place: u.place, id: u.id, name: u.name, color: u.color, player: !!u.player, gap, note, penalty: u.penalty, finished: u.finished }; });
    if (rows.length > max) { const m = rows.findIndex(r => r.player), from = clamp(m - (max >> 1) + 1, 1, rows.length - max + 1); rows = [rows[0], ...rows.slice(from, from + max - 1)]; } return rows;
  }
  function classification(fail) {
    const now = ev.total, run = units.map(u => { let time = u.finished ? u.time : null, laps1 = u.finished ? u.lapsDone : laps, status = u.finished ? 'finished' : u.retired ? 'retired' : 'running';
      if (status === 'running' && u.player && fail) status = 'not finished'; else if (status === 'running') { const all = laps * L, d = clamp(u.sx, 1, all); time = now + (all - d) / clamp(d / Math.max(now, 1), 3, 95); }
      return { id: u.id, name: u.name, color: u.color, player: !!u.player, status, projected: status === 'running', laps: status === 'retired' || status === 'not finished' ? u.lapsDone : laps1, time, penalty: u.penalty, warnings: u.warnings, falseStart: u.falseStart, stops: u.stops, grid: u.grid + 1, bestLap: u.lapTimes.length ? Math.min(...u.lapTimes) : null, dist: u.sx }; });
    const lead = Math.min(...run.filter(r => r.time != null && r.laps >= laps).map(r => r.time)); for (const r of run) if (r.projected && laps > 1 && r.time > lead) { const lt = r.time / laps, n = Math.min(laps - 1, Math.floor((r.time - lead) / lt)); r.laps -= n; r.time -= n * lt; }
    for (const r of run) if (r.time != null) r.time += r.penalty; const out = r => r.status === 'retired' || r.status === 'not finished';
    run.sort((a, b) => (out(a) - out(b)) || (out(a) ? b.dist - a.dist : b.laps - a.laps || a.time - b.time) || a.grid - b.grid);
    const quick = run.reduce((m, r) => r.bestLap != null && (!m || r.bestLap < m.bestLap) ? r : m, null);
    run.forEach((r, q) => { r.place = q + 1; r.fastest = r === quick; r.lapsDown = out(r) ? 0 : run[0].laps - r.laps; r.gap = q && !out(r) && !r.lapsDown ? r.time - run[0].time : null; delete r.dist; }); return run;
  }
  function result(r, fail) {                      // fills the result object of race.js
    r.table = classification(fail); const m = r.table.find(q => q.player); r.place = m.place; r.phase = ev.phase; r.laps = laps;
    if (race()) { r.time = m.time ?? ev.clock; r.penalty = me.penalty; r.warnings = me.warnings; r.falseStart = me.falseStart; r.stops = me.stops; r.grid = m.grid; r.bestLap = m.bestLap; }
    else { r.sectors = (me.lastSect || []).map(r3); r.sectorDiff = ev.timing.sectors.map(q => q?.diff ?? null); r.table = []; r.record = !!ev.saved; ev.saved = false; }
  }

  // ---------- how fast to take the road ahead ----------
  let plan = null; const speeds = G.gripPlans?.(k => G.raceTools.speedPlan(k === 1 ? c : G.lessGrip(c, k), def.vehicle, ev.env, { pace: 0.92, brave: 0.8, brk: 0.8 })), planned = () => { const k = me.hold ?? 1; return assist() === 'full' && c.calm ? k < 1 ? c.calm.at(k) : c.calm.plan : k < 1 ? speeds(k) : (plan ||= speeds ? speeds(1) : G.raceTools.speedPlan(c, def.vehicle, ev.env, { pace: 0.92, brave: 0.8, brk: 0.8 })); };    // a calm driver's speeds, a little below what the car can do. With full help: the speeds the brake help of the car aims for
  const level = (sp, most) => sp > most * 1.1 + 1 ? 2 : sp > most * 1.02 + 0.5 ? 1 : 0;
  let bends = null, bendsOf = null; function bendList() {         // stretches that turn one way and need less than full speed
    const P = planned(), top = P.reduce((a, b) => Math.max(a, b), 0), l = []; let b = null;
    for (let i = 0; i < c.n; i++) { const d = Math.sign(c.k[i]); if (Math.abs(c.k[i]) < 0.0025) continue; if (b && b.d === d && i - b.to < 18 / c.ds) b.to = i; else l.push(b = { d, from: i, to: i, v: 1e9 }); }
    if (l.length > 1 && l[0].d === l.at(-1).d && l[0].from + c.n - l.at(-1).to < 18 / c.ds) { l[0].from = l.at(-1).from - c.n; l.pop(); }     // one bend across the start line
    for (const q of l) for (let i = q.from; i <= q.to; i++) q.v = Math.min(q.v, P[c.ix(i)]); return l.filter(q => q.v < top * 0.85 && (q.to - q.from) * c.ds > 8);
  }
  function corner() {
    const P = planned(), l = bendsOf === P ? bends : (bendsOf = P, bends = bendList()), i = c.near(me.vehicle.x, me.vehicle.z, me.i, 6), sp = me.vehicle.speed || 0, ahead = t => c.ix(i + Math.ceil(sp * t / c.ds)); ev.corner = null; let b = null, bd = 1e9;
    for (const q of l) { const d = mod(q.from - i, c.n), inside = mod(i - q.from, c.n) <= q.to - q.from; if (inside) { b = q; bd = 0; break; } if (d < bd) { bd = d; b = q; } }
    if (b && bd * c.ds < clamp(sp * 7, 120, 450)) ev.corner = { dir: b.d > 0 ? 'right' : 'left', dist: bd * c.ds, speed: b.v, brake: Math.max(level(sp, Math.min(P[ahead(0.35)], P[i])), assist() === 'full' ? Math.max(Math.min(1, level(sp, P[ahead(1.1)])), sp > P[ahead(0.5)] * 1.1 + 1 ? 2 : 0) : 0) };   // a third of a second ahead, the time a person needs; a beginner is told earlier
    const to = pits && race() && !me.pit.in && me.pit.want ? mod(pits.entryS - me.sx, L) : 1e9; if (to < L && L - to < 60) ev.corner = { pit: true, dir: pitSide().endsWith('left') ? 'left' : 'right', dist: 0, speed: pits.speed, brake: level(sp, pits.speed) };
    else if (to < 340 && !(ev.corner && ev.corner.dist < to - 60 && P[i] < 60 && bd > 0 && b.v < entrySpeed(to))) ev.corner = { pit: true, dir: pitSide().endsWith('left') ? 'left' : 'right', dist: to, speed: pits.speed, brake: Math.max(level(sp, entrySpeed(Math.max(0, to - sp * (assist() === 'full' ? 0.7 : 0.35)))), ev.corner?.brake || 0) };
  }
  // Driving help on the way to the pits. The help of the car keeps it on the road, so a beginner could never leave it: once the player steers
  // towards the pit lane at its start, slowly enough, the help follows the pit lane instead and brakes to its speed limit.
  const entrySpeed = to => Math.sqrt(pits.speed ** 2 + 2 * 9 * Math.max(0, to - 12));     // calm braking to the limit of the pit lane, done 12 m before it
  const stops = u => !!u.vehicle.service && race() && !u.pit.done;
  function laneLat(u, s) { const box = pits.boxes[u.boxN % pits.boxes.length]; return box.lat * (stops(u) ? clamp(1 - Math.abs(box.s - s) / 14, 0, 1) : u.pit.done ? clamp(1 - (s - box.s - 3) / 12, 0, 1) : 0); }
  let entry = 0; function road(u, w, dt) {        // after G.roadHelp has filled v.road
    const v = u.vehicle, R = v.road, p = u.pit; if (!R || !pits || u !== me) return; if (!p.in) {
      const to = mod(pits.entryS - u.sx, L), here = to < 90 || L - to < 110; if (p.want && to < 340) R.safe = Math.min(R.safe, entrySpeed(to)); if (!here || u.finished) { p.aim = false; entry = 0; return; }
      entry ||= pitSide().endsWith('left') ? -1 : 1; const st = (w.steer || 0) * entry; p.aimT = clamp((p.aimT || 0) + (st > 0.4 ? dt : st < -0.4 ? -dt : 0), 0, p.aim ? 0.5 : 1);
      if (!p.want && (p.aim ? p.aimT <= 0 : !(p.aimT > 0.8 && u.lat * entry > c.hw * 0.75 && (v.speed || 0) < pits.speed * 1.9))) { p.aim = false; return; } p.aim = true; if (to < 90 && to > 3) { R.safe = Math.min(R.safe, entrySpeed(to)); return; }
    }
    const q = pits.on(v.x, v.z), s = q.s + 2 + (v.speed || 0) * 0.12, dir = s => { const a = pits.at(s - 2, laneLat(u, s - 2)), b = pits.at(s + 2, laneLat(u, s + 2)); return Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); }, y = dir(s), go = (v.speed || 0) > 3 ? Math.atan2(-v.vx, -v.vz) : v.yaw;
    R.k = clamp(wrap(y - dir(s + 6)) / 6, -0.2, 0.2); R.turn = clamp(wrap(go - y), -1, 1); R.lat = q.lat - laneLat(u, q.s); R.hw = 2.2; R.safe = pits.speed;
  }
  function pitGuide(n) {                          // the way through the pit lane: to your box, red where you stop, then out
    const p = me.pit, box = pits.boxes[me.boxN % pits.boxes.length], stop = stops(me), out = [], lat = s => laneLat(me, s);
    for (let m = 1, s = Math.ceil((p.s + 3) / 4) * 4; m <= n; m++, s += 4) { if (s > pits.L || (stop && s > box.s + 1)) break; const a = pits.at(s - 1, lat(s - 1)), b = pits.at(s + 1, lat(s + 1)); out.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, yaw: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])), k: stop && s > box.s - 9 ? 2 : 0 }); } return out;
  }
  function guide(n = 60, step = 1) {              // points stay on fixed stations of the course, so the line does not slide along with the car
    if (me.pit.in) return pitGuide(n);
    const to = pits && me.pit.want ? mod(pits.entryS - me.sx, L) : 1e9, past = to < L && L - to < 60; if (to < 340 || past) {      // the way into the pits: over to its side of the road, then in
      const P = planned(), sp = me.vehicle.speed || 0, out = [], q0 = pits.at(0), e = (() => { const k = c.near(q0[0], q0[1], c.ix(Math.round(pits.entryS / c.ds)), 14); return (q0[0] - c.pts[k][0]) * c.nx[k] + (q0[1] - c.pts[k][1]) * c.nz[k]; })(), at = d => { if (d >= 0) return pits.at(d); const i = c.ix(Math.round((pits.entryS + d) / c.ds)), k = clamp(1 + (d + 15) / 130, 0, 1), o = c.off[i] + (e - c.off[i]) * k * k * (3 - 2 * k); return [c.pts[i][0] + c.nx[i] * o, c.pts[i][1] + c.nz[i] * o]; };
      const s0 = past ? L - to : -to, st = step * c.ds; for (let d = (Math.floor(s0 / st) + 1) * st, m = 0; m < n; m++, d += st) { const a = at(d - 2), b = at(d + 2), most = d < 0 ? Math.min(entrySpeed(-d), P[c.ix(Math.round((pits.entryS + d) / c.ds))]) : pits.speed; out.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, yaw: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])), k: level(sp, most) }); } return out;
    }
    const P = planned(), sp = me.vehicle.speed || 0, i = (Math.floor(me.i / step) + 1) * step, out = []; for (let m = 0; m < n; m++) { const j = c.ix(i + m * step), b = c.ix(j + 1), a = c.ix(j - 1); out.push({ x: c.lx[j], z: c.lz[j], yaw: Math.atan2(-(c.lx[b] - c.lx[a]), -(c.lz[b] - c.lz[a])), k: level(sp, P[j]) }); } return out;
  }

  // ---------- plain words for the player ----------
  function advice(dt) {
    if (ev.state !== 'running') return ''; const p = ev.pit, v = me.vehicle, left = laps - me.lap;
    if (p?.stage === 'work') return `${p.wing ? 'New tyres and a new wing' : 'New tyres'}: ${p.left.toFixed(1)} s`;
    if (p?.stage === 'lane') return p.dist < -2.6 ? 'You passed your box. Drive out and come back next lap.' : `Stop in your box, ${Math.max(0, Math.round(p.dist))} m ahead.`;
    if (p) return 'Drive to the end of the pit lane.';
    if (ev.quali) { const m = ev.quali.rows.find(r => r.player); return `You start ${ord(m.place)}. The race begins in ${Math.max(1, Math.ceil(ev.quali.left))}.`; }
    if (ev.phase === 'quali' && me.qtime != null) return 'Lap done. Waiting for the others.';
    if (flying() && me.passed < 0) return 'Get up to speed. The clock starts at the line.';
    if (ev.flag && me.offT < 2.5) return ev.flag.text;
    if (me.free > 0) return 'Back on the track. No car can touch you for a moment.';
    if (me.offT > 4 && (v.speed || 0) < 8) return 'Use Recover (R) to go back to the track.';
    if (me.offT > 2.5) { const j = c.ix(me.i + Math.round(15 / c.ds)), r = wrap(Math.atan2(-(c.pts[j][0] - v.x), -(c.pts[j][1] - v.z)) - v.yaw); return `You are off the track. It is ${Math.abs(r) < 0.35 ? 'straight ahead' : Math.abs(r) > 2.3 ? 'behind you' : r > 0 ? 'on your left' : 'on your right'}.`; }
    { const s = !me.pit.want && !me.finished ? skies(dt) : ''; if (s) return s; }
    if (race() && fixable() && left >= 1) { const w = worst(v) > 0.7, f = wing(v) < 0.5, to = mod(pits.entryS - me.sx, L);
      if (me.pit.want || to < 60) return news(); const k = f ? 'wing' : w ? 'tyres' : ''; if (k && (seen[k] = (seen[k] || 0) + dt) < 7) return f ? 'Front wing broken. The car will not turn well. Press Pit stop (B) to have it fixed.' : 'Your tyres are worn out. Press Pit stop (B) for new ones.'; }
    return news();
  }
  const news = () => { const n = ev.rivalNews; return n && race() && ev.total >= n.t && ev.total - n.t < 3 ? n.text : ''; };      // what a rival near you is up to, from js/rivals.js
  function pitSide() { const e = pits.at(Math.min(30, pits.L * 0.2)), k = c.near(e[0], e[1], c.ix(Math.round(pits.entryS / c.ds)), 20), lat = (e[0] - c.pts[k][0]) * c.nx[k] + (e[1] - c.pts[k][1]) * c.nz[k]; return `Pit lane on the ${lat < 0 ? 'left' : 'right'}`; }

  // ---------- what others may read, send and call ----------
  const pack = u => ({ penalty: u.penalty, warnings: u.warnings, falseStart: u.falseStart, stops: u.stops, retired: u.retired, gone: u.gone, finished: u.finished, time: u.finished ? r3(u.time) : null, lapsDone: u.lapsDone, lapTimes: u.lapTimes.map(r3), qtime: u.qtime === Infinity ? -1 : r3(u.qtime), pit: u.pit.in, tyre: u.vehicle.tyres?.compound ?? null, wear: u.vehicle.tyres?.wear?.map(w => Math.round(w * 1000) / 1000) ?? null });
  const rules = ev.rules = { log: [], tower, classification, guide,
    snapshot() { const s = { v: 1, rows: {}, log: rules.log.slice(-8).map(q => ({ ...q })) }; if (host) s.host = { run, phase: ev.phase, grid: units.slice().sort((a, b) => a.grid - b.grid).map(u => u.id), countdown: ev.state === 'countdown' ? r3(ev.countdown) : 0, quali: ev.quali ? { left: r3(ev.quali.left), rows: ev.quali.rows.map(r => ({ ...r })) } : null }; for (const u of units) if (local(u)) s.rows[u.id] = pack(u); return s; },
    apply(s) {
      if (!s || s.v !== 1) return; const h = s.host;
      if (h && !host) { if (h.phase === 'race' && ev.phase === 'quali') startRace(h.grid); else if (h.quali) ev.quali = { ...h.quali, rows: h.quali.rows.map(r => ({ ...r, player: r.id === me.id })) }; if (ev.state === 'countdown' && h.countdown && Math.abs(h.countdown - ev.countdown) > 0.1) ev.countdown = h.countdown; }
      for (const id in s.rows || {}) { const u = byId(id), r = s.rows[id]; if (!u || local(u)) continue; if (r.finished && !u.finished) { u.lapsDone = r.lapsDone; H.finish(u); }
        Object.assign(u, { penalty: r.penalty, warnings: r.warnings, falseStart: r.falseStart, stops: r.stops, retired: r.retired, lapTimes: r.lapTimes || [], lapsDone: r.lapsDone ?? u.lapsDone, qtime: r.qtime === -1 ? Infinity : r.qtime }); u.gone = u.vehicle.gone = !!r.gone; u.pit.in = !!r.pit; if (r.wear && u.vehicle.tyres) u.vehicle.tyres.wear = r.wear.slice(); if (r.finished) { u.time = r.time; u.lapsDone = r.lapsDone; } }
    },
    nextTyre() { const v = me.vehicle; if (!v.service || (!race() && ev.state !== 'countdown')) return null; const turn = { soft: 'hard', hard: rainy ? 'wet' : 'soft', wet: 'soft' }; if (ev.state === 'countdown') { tyre = turn[v.tyres?.compound] || 'soft'; v.service({ tyres: tyre, wing: false }); return tyre; } return me.pit.tyre = turn[me.pit.tyre || nextFor(v)]; },
    nextIs: () => me.pit.tyre || nextFor(me.vehicle), callPit() { me.pit.call = true; }, wantPit() { if (!rules.mayPit || ev.state !== 'running') return null; if (!me.pit.want && me.lap >= laps) { H.say('This is the last lap. A stop would only cost you time.', 4); return false; } me.pit.want = !me.pit.want; me.pit.off = 0; H.say(me.pit.want ? 'Pit stop at the end of this lap. The line will lead you in.' : 'No pit stop. Carry on racing.', 4); return me.pit.want; }, get mayPit() { return fixable() && race() && !me.finished && !me.pit.in; }, get wantsPit() { return !!me.pit.want; }, skipQuali() { if (ev.phase !== 'quali' || !host || ev.quali) return; if (me.qbest != null && !units.some(u => u.control === 'remote')) endQuali(0, true); else startRace(null); }, get tries() { return { lap: Math.min(me.qlaps + 1, RULES.tries), of: RULES.tries, best: me.qbest }; }, startRace
  };
  return { restart, adopt, spot, pre, post, pilot, drive, road, passed, finished, result, advice, solid: all => ev.phase === 'quali' ? [] : units.filter(u => !u.gone && !(u.free > 0) && !u.pit?.loose).map(u => u.vehicle),
    clock: () => !flying() ? ev.total : me.passed < 0 ? 0 : lapTime(me) };
};
}
