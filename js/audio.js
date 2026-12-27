// The sound of the game. Nothing exists before start(), which must be called from a click or key press.
// Engines, motors, wind and tyres are synthesized (js/soundbank.js); crashes, gravel, snow, crowd, birds and the wheel gun are CC0 recordings
// from data/sound (js/soundclips.js) once those have arrived, and synthesized until then.
//
//   own vehicle ─┬─ through the gas (duller where the gas is thin, silent where there is none) ─┐
//                └─ through the frame (dull, everywhere) ───────────────────────────────────────┤
//   other cars ──── distance, direction, Doppler shift ─────────────────────────────────────────┼─ game ─ master ─ limiter
//   impacts, place, echo of tunnels and houses ─────────────────────────────────────────────────┘
//
// What a world may say about itself (all optional): world.echo = 0..1, or { tunnel, street }, or a function (x, z) giving either;
// world.cfg.sound = { crowd, birds } 0..1; surface(x, z).kind, see GROUND. Unknown kinds fall back on how soft the ground is.
{ globalThis.G ??= {};
const { abs, min, max, hypot, sqrt, sin, cos, exp, log2, PI, random } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, fin = (v, d = 0) => Number.isFinite(v) ? v : d, ramp = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

// How a world's gas passes sound to a camera a few metres away. cut = low-pass for sound through the gas, near = its level, body = the same through
// the frame and the seat, far = metres after which another car has lost half its level (0: nothing arrives).
// Mars: thin CO2 swallows high pitch within metres (heard by the Perseverance microphones). Titan: 4x denser than Earth air.
const MEDIUM = {
  mars:  { cut: 1000,  near: .5, body: 520, bodyG: .55, far: 5 },
  moon:  { cut: 60,    near: 0,  body: 420, bodyG: 1.45, far: 0 },
  earth: { cut: 15000, near: 1,  body: 500, bodyG: .15, far: 11 },
  titan: { cut: 6500,  near: 1,  body: 500, bodyG: .15, far: 16 }
};
const medium = w => MEDIUM[w?.id] || (fin(w?.rho, w?.cfg?.rho) < .001 ? MEDIUM.moon : fin(w?.cfg?.rho, 1) < .1 ? MEDIUM.mars : MEDIUM.earth);

// What a tyre rolls on: shares of road, kerb, grass, gravel, sand, snow, ice
const GROUND = { asphalt: { road: 1 }, tarmac: { road: 1 }, concrete: { road: 1.1 }, pit: { road: .9 }, escape: { road: 1 }, paint: { road: .8 }, kerb: { road: .6, kerb: 1 }, cobbles: { road: .8, kerb: .5 }, metal: { road: 1, kerb: .25 }, wood: { road: .8, kerb: .3 },
  grass: { grass: 1 }, dirt: { gravel: .45, sand: .5 }, gravel: { gravel: 1 }, rock: { gravel: .5, road: .5 }, sand: { sand: 1 }, snow: { snow: 1 }, ice: { ice: 1 } }, LAYERS = ['road', 'kerb', 'grass', 'gravel', 'sand', 'snow', 'ice'];
const soften = (soft, id) => id === 'alps' ? soft < .06 ? 'ice' : 'snow' : id === 'europa' ? 'ice' : null;

const ON = [3900, 5000, 6500, 8300, 10700], OFF = [4400, 7000, 10700], IN = [5000, 9400];      // crank speeds of the engine loops in soundbank.js

G.makeAudio = () => {
  let A = null, muted = false, vol = .8, paused = false, last = 0, lastHit = -9, step = 0, serial = 0;
  const voices = new Map(), MAXV = 6, list = [], seen = { state: null, lights: 0, stage: '', place: 0, run: null };

  // ---------- small tools ----------
  // Moves a value smoothly. The last target is remembered on the parameter, so an unchanged value costs nothing.
  const S = (p, v, k = .05) => { v = fin(v); const w = p._to; if (w !== undefined && abs(v - w) <= abs(w) * .002 + 1e-5) return; p._to = v; p.setTargetAtTime(v, A.c.currentTime, k); };
  const level = () => A && S(A.master.gain, muted ? 0 : vol, .03);

  function build() {
    const c = new (globalThis.AudioContext || globalThis.webkitAudioContext)(), bank = G.SoundBank.all();
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const filt = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
    const buf = (x, rate = G.SoundBank.SR) => { const b = c.createBuffer(1, x.length, rate); b.copyToChannel ? b.copyToChannel(x, 0) : b.getChannelData(0).set(x); return b; };
    // master -> compressor -> soft clip: straight up to 0.6, then bending, never above 0.89 -> speakers
    const clip = c.createWaveShaper(), n = 2049, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = abs(x); cv[i] = Math.sign(x) * (a < .6 ? a : .6 + .29 * Math.tanh((a - .6) / .29)); }
    clip.curve = cv; clip.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -13; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = .003; comp.release.value = .16; comp.connect(clip);
    const master = gain(0, comp), trim = gain(.58, master), game = gain(1, trim), ui = gain(.8, master), B = {};
    for (const k of ['on0', 'on1', 'on2', 'on3', 'on4', 'off0', 'off1', 'off2', 'in0', 'in1', 'kerb', 'stones', 'snow', 'squeal', 'noise']) B[k] = buf(bank[k].data);
    B.pops = bank.pops.map(x => buf(x)); B.cracks = bank.cracks.map(x => buf(x)); B.drift = bank.drift.map(x => buf(x, 3000));
    const loop = (b, to, at = 0) => { const q = c.createBufferSource(); q.buffer = b; q.loop = true; q.connect(to); q.start(0, at); return q; };
    const hub = at => { const g = gain(1); loop(B.noise, g, at); return g; }, hiss = [hub(0), hub(1.37), hub(2.61)], noise = (to, k = 0) => { hiss[k % 3].connect(to); return to; };      // three streams of noise shared by everything
    const gust = gain(1), flutter = gain(1); loop(B.drift[0], gust); loop(B.drift[1], flutter);
    const wave = o => { const k = max(...Object.keys(o)) + 1, re = new Float32Array(k), im = new Float32Array(k); for (const i in o) { const a = +i * 2.4; re[i] = o[i] * sin(a); im[i] = o[i] * cos(a); } return c.createPeriodicWave(re, im); };
    // own vehicle: to the ear through the gas and through the frame
    const own = gain(1), airG = gain(1, game), air = filt('lowpass', 15000, .5, airG), bodyG = gain(0, game), body2 = filt('lowpass', 500, .6, bodyG), body = filt('lowpass', 500, .6, body2); own.connect(air); own.connect(body);
    const others = gain(1, game);
    // echo: two rooms, connected only while they are heard
    const send = gain(1); own.connect(send); others.connect(send); const rooms = {}; for (const k of ['tunnel', 'street']) { const v = c.createConvolver(), r = G.SoundBank.room(k, c.sampleRate), b = c.createBuffer(2, r[0].length, c.sampleRate); v.normalize = false; b.getChannelData(0).set(r[0]); b.getChannelData(1).set(r[1]); v.buffer = b; const g = gain(0); g.connect(v); v.connect(game); rooms[k] = { g, on: false, at: 0 }; }
    // your own noise thrown back by a wall beside you, left and right
    const back = [-.8, .8].map(p => { const f = filt('lowpass', 3200, .5), d = c.createDelay(.12), g = gain(0); own.connect(f); f.connect(d); d.connect(g); pan(c, g, p, game); return { d, g }; });
    // wind: a rumble around the car or helmet and a hiss, both moved by gusts
    const wind = gain(0, game), rum = gain(1, wind), rl = filt('lowpass', 210, .6, rum), his = gain(.35, wind), wf = filt('bandpass', 700, .45, his); noise(rl, 0); noise(wf, 1); const swing = gain(.25), shake = gain(0); gust.connect(swing); swing.connect(rum.gain); swing.connect(his.gain); flutter.connect(shake); shake.connect(rum.gain); shake.connect(his.gain);
    return { c, gain, filt, noise, unhook: (k, s) => { try { hiss[k].disconnect(s); } catch {} }, live: 0, loop, buf, wave, comp, clip, master, game, ui, B, own, air, airG, body, body2, bodyG, others, send, rooms, back, wind, wf, rl, his, shake, gust, flutter, nb: B.noise,
      motor: wave(G.SoundBank.ORDERS), gears: wave(G.SoundBank.GEARS), blade: wave(Object.fromEntries(Array.from({ length: 18 }, (_, i) => [i + 1, 1 / (i + 1) ** .95]))), hz: bank, beds: {} };
  }
  function pan(c, from, v, to) { if (!c.createStereoPanner) { from.connect(to); return null; } const p = c.createStereoPanner(); p.pan.value = v; from.connect(p); p.connect(to); return p; }

  // One-shot: a buffer played once. at: seconds from now
  function shot(b, g, to, { at = 0, rate = 1, p = 0, off = 0, len = 0, f = 0 } = {}) {
    if (!b || !(g > .0005) || A.live > 40) return; const { c } = A, t = c.currentTime + at, q = c.createBufferSource(), a = c.createGain(); q.buffer = b; q.playbackRate.value = rate; a.gain.value = g; let e = q; if (f) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; q.connect(l); e = l; } e.connect(a);
    const s = p && c.createStereoPanner ? c.createStereoPanner() : null; if (s) { s.pan.value = p; a.connect(s); s.connect(to); } else a.connect(to);
    if (len) { a.gain.setValueAtTime(g, t + len * .5); a.gain.linearRampToValueAtTime(0, t + len); } q.start(t, off); if (len) q.stop(t + len + .02); A.live = (A.live || 0) + 1; q.onended = () => { A.live--; try { (s || a).disconnect(); } catch {} };
  }
  // A bed is a loop that exists only while it is wanted. name: a recording; other: what stands in for it
  function bed(name, other, to, want, k = .08, rate = 1) {
    const now = A.c.currentTime; let b = A.beds[name]; if (!b) { if (!(want > .001)) return; const r = G.SoundClips?.got[name] || other; if (!r) return; b = A.beds[name] = { g: A.gain(0, to) }; b.q = A.loop(r, b.g, random() * r.duration * .8); b.real = r !== other; }
    if (want > .001) { b.at = now; if (!b.real && G.SoundClips?.got[name] && !b.old) { const n = A.gain(0, to), q = b.q, g = b.g; g.gain.setTargetAtTime(0, now, .1); q.stop(now + .8); b.g = n; b.q = A.loop(G.SoundClips.got[name], n, 0); b.real = true; } } else if (now - b.at > 4) { b.q.stop(); b.g.disconnect(); delete A.beds[name]; return; }
    S(b.g.gain, want, k); if (rate !== 1 || b.r) { b.r = 1; S(b.q.playbackRate, rate, k); }
  }

  // ---------- voices ----------
  function voice(o, me) {
    const { c, gain, filt, noise, loop, B } = A, kind = o.kind, out = gain(0), v = { kind, me, out, src: [], spd: 0, load: 0, gear: fin(o.gear, 1), n: serial++, boom: 0, spool: 0, ld: 0 };
    if (me) out.connect(A.own); else { v.lp = filt('lowpass', 8000, .5); out.connect(v.lp); if (c.createStereoPanner) { v.pan = c.createStereoPanner(); v.lp.connect(v.pan); v.pan.connect(A.others); } else v.lp.connect(A.others); }
    const osc = (w, g) => { const q = c.createOscillator(); if (w) q.setPeriodicWave(w); q.connect(g); q.start(); v.src.push(q); return q; }, wob = (p, hz) => { const g = gain(hz); (v.n % 2 ? A.gust : A.flutter).connect(g); g.connect(p); (v.wob ||= []).push(g); return g; };
    const reel = (names, cents, to) => names.map((k, i) => { const g = gain(0, to), q = c.createBufferSource(); q.buffer = B[k]; q.loop = true; q.playbackRate.value = 0; const r = gain(1 / A.hz[k].hz, q.playbackRate); v.speed.connect(r); q.connect(g); q.start(0, floorCycle(k, v.n)); v.src.push(q); return { g: g.gain, rpm: cents[i] }; });
    if (kind === 'formula') {
      v.speed = c.createConstantSource(); v.speed.offset.value = 30; v.speed.start(); v.src.push(v.speed); wob(v.speed.offset, .22);          // working cycles a second: one value turns all loops, so they stay in step
      v.exg = gain(1, out); v.ef = filt('lowpass', 6000, .5, v.exg); v.gate = gain(1, v.ef); v.on = reel(me ? ['on0', 'on1', 'on2', 'on3', 'on4'] : ['on1', 'on3', 'on4'], me ? ON : [ON[1], ON[3], ON[4]], v.gate); v.off = reel(me ? ['off0', 'off1', 'off2'] : ['off1'], me ? OFF : [OFF[1]], v.gate);
      v.lim = gain(0, v.gate.gain); const lf = c.createOscillator(); lf.type = 'square'; lf.frequency.value = 17; const ls = filt('lowpass', 90, .5, v.lim); lf.connect(ls); lf.start(); v.src.push(lf);                          // limiter: the spark is cut in a quick rhythm
      v.wg = gain(0, out); v.wh = osc(null, v.wg); wob(v.wh.frequency, 14); v.wh2 = osc(null, gain(.35, v.wg)); v.wnf = filt('bandpass', 2600, 9, gain(5, v.wg)); noise(v.wnf, v.n);                                                             // turbocharger
      v.mg = gain(0, out); v.m1 = osc(A.motor, v.mg); wob(v.m1.frequency, .8);                                                                        // electric motor on the crank
      if (me) { v.ing = gain(0, out); v.ingate = gain(1, v.ing); v.inn = reel(['in0', 'in1'], IN, v.ingate); v.gg = gain(0, out); v.g1 = osc(A.gears, v.gg); wob(v.g1.frequency, .35); }
      v.tg = gain(0, out); v.tf = filt('bandpass', 700, .4, v.tg); noise(v.tf, v.n + 1);                                                              // air torn by wings and wheels
    } else if (kind === 'drone') {
      v.bg = gain(0, out); v.rot = Array.from({ length: me ? 4 : 2 }, () => { const q = osc(A.blade, v.bg); wob(q.frequency, 1); return q; }); v.cg = gain(0, out); const chop = gain(.6, v.cg); v.cf = filt('bandpass', 900, .5, chop); noise(v.cf, v.n); v.lfo = osc(null, gain(.4, chop.gain)); v.wg = gain(0, out); v.wh = osc(null, v.wg); wob(v.wh.frequency, 9);
    } else {
      v.mg = gain(0, out); v.mf = filt('lowpass', 3000, .6, v.mg); v.m1 = osc(A.motor, v.mf); v.m2 = osc(A.motor, gain(.7, v.mf)); wob(v.m1.frequency, .35); wob(v.m2.frequency, -.3);
      v.gg = gain(0, out); v.g1 = osc(A.gears, v.gg); wob(v.g1.frequency, .2); v.tg = gain(0, out); v.tf = filt('bandpass', 500, .5, v.tg); noise(v.tf, v.n + 1);
    }
    if (me && kind !== 'drone') tyres(v); else if (kind !== 'drone') { v.sg = gain(0, out); v.sq = loop(G.SoundClips?.got.squeal || B.squeal, v.sg, 1); v.src.push(v.sq); }
    v.kill = () => { out.gain.setTargetAtTime(0, c.currentTime, .05); const t = c.currentTime + .4; for (const q of v.src) try { q.stop(t); } catch {} v.src[0].onended = () => { try { (v.pan || v.lp || out).disconnect(); out.disconnect(); for (const g of v.wob || []) for (const s of [A.gust, A.flutter]) try { s.disconnect(g); } catch {} for (const s of [v.tf, v.wnf, v.cf, v.scf, v.gsf, v.sdf]) if (s) for (const k of [0, 1, 2]) A.unhook(k, s); } catch {} }; };
    return v;
  }
  const floorCycle = (k, n) => { const b = A.hz[k], cycles = Math.round(b.data.length / G.SoundBank.SR * b.hz); return (n * 7 % cycles) / b.hz; };    // every car starts at another place in the loop, always at the start of a cycle
  // your own tyres: scrub, squeal front and rear, kerb, and the loose grounds
  function tyres(v) {
    const { gain, filt, noise, loop, B } = A, got = G.SoundClips?.got || {}, out = v.out, q = (b, to, at) => { const s = loop(b, to, at); v.src.push(s); return s; };
    v.sc = gain(0, out); v.scf = filt('bandpass', 620, .8, v.sc); noise(v.scf, 2); v.s1g = gain(0, out); v.s1 = q(got.squeal || B.squeal, v.s1g, .4); v.s2g = gain(0, out); v.s2 = q(got.squeal2 || B.squeal, v.s2g, .2);
    v.kg = gain(0, out); v.k1 = q(B.kerb, v.kg, 0); v.gsg = gain(0, out); v.gsf = filt('lowpass', 1100, .5, v.gsg); noise(v.gsf, 0); v.sdg = gain(0, out); v.sdf = filt('bandpass', 1700, .4, v.sdg); noise(v.sdf, 1); for (const s of [v.s1, v.s2]) { const g = gain(.035); A.gust.connect(g); g.connect(s.playbackRate); v.wob.push(g); }
  }

  // ---------- one-shots ----------
  function thump(v, f = 300, len = .35, type = 'lowpass', to = A.own) {
    const { c, nb } = A, t = c.currentTime, q = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain();
    q.buffer = nb; l.type = type; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(max(40, f * .4), t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0004, t + len); g.gain.linearRampToValueAtTime(0, t + len + .01); q.connect(l).connect(g).connect(to); q.start(t, random() * 2); q.stop(t + len + .02);
  }
  function drop(v, f0, f1, len, to = A.own) {                    // low body thud
    const { c } = A, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0004, t + len); g.gain.linearRampToValueAtTime(0, t + len + .01); o.connect(g).connect(to); o.start(t); o.stop(t + len + .02);
  }
  function tone(f, at, len, v, type = 'sine') {                  // a struck note: the pitch, and a quieter octave that fades sooner
    const { c } = A, t = c.currentTime + at; for (const [k, g0, l] of [[1, 1, len], [2, .22, len * .45], [3, .07, len * .25]]) { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f * k;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * g0, t + .006); g.gain.setTargetAtTime(0, t + .012, l / 3); o.connect(g).connect(A.ui); o.start(t); o.stop(t + l * 2.4); }
  }
  const chord = (l, at, len, v) => l.forEach((f, i) => tone(f, at + i * .012, len, v));
  const TUNES = {
    count: () => tone(466, 0, .24, .26), go: () => { tone(932, 0, .6, .26); tone(1397, 0, .4, .07); },
    gate: () => { tone(784, 0, .16, .13); tone(1175, .07, .26, .13); }, lap: () => [659, 880, 1319].forEach((f, i) => tone(f, i * .09, .34, .15)),
    wrong: () => { tone(330, 0, .18, .2, 'triangle'); tone(262, .17, .28, .2, 'triangle'); }, warn: () => tone(950, 0, .09, .15), brake: () => [0, .13].forEach(d => tone(880, d, .1, .2, 'triangle')),
    bronze: () => { [392, 523].forEach((f, i) => tone(f, i * .14, .4, .15)); chord([262, 392, 659], .3, 1.4, .1); }, silver: () => { [523, 659, 784].forEach((f, i) => tone(f, i * .12, .4, .14)); chord([262, 523, 784, 1046], .38, 1.7, .09); },
    gold: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * .11, .4, .14)); chord([131, 262, 523, 784, 1046, 1319], .46, 2.4, .085); },
    medal: () => TUNES.silver(),
    finish: () => { tone(523, 0, .3, .15); chord([392, 659, 784], .15, 1, .1); }, fail: () => [392, 330].forEach((f, i) => tone(f, i * .2, .45, .15, 'triangle')),
    click: () => tone(540, 0, .035, .06), unlock: () => [880, 1175].forEach((f, i) => tone(f, i * .1, .3, .12))
  };

  const L = { x: 0, y: 0, z: 0, rx: 1, rz: 0, vx: 0, vy: 0, vz: 0 };
  function listener(cam, p) {
    const e = cam?.matrixWorld?.elements, q = cam?.position || cam; if (e) { L.x = e[12]; L.y = e[13]; L.z = e[14]; L.rx = e[0]; L.rz = e[2]; } else if (q) { L.x = fin(q.x); L.y = fin(q.y); L.z = fin(q.z); L.rx = cos(fin(cam.yaw)); L.rz = -sin(fin(cam.yaw)); } else { L.x = p.x; L.y = p.y + 2; L.z = p.z; L.rx = cos(fin(p.yaw)); L.rz = -sin(fin(p.yaw)); }
    L.vx = fin(p.vx); L.vy = fin(p.vy); L.vz = fin(p.vz); return L; }

  // Two neighbouring loops share the sound; they run in step, so their levels simply add up to one
  function spread(reel, rpm, g, k) { const n = reel.length; for (let i = 0; i < n; i++) { const a = reel[i].rpm; let w = 1; if (rpm < a) w = i ? clamp((rpm - reel[i - 1].rpm) / (a - reel[i - 1].rpm), 0, 1) : 1; else if (rpm > a) w = i < n - 1 ? clamp((reel[i + 1].rpm - rpm) / (reel[i + 1].rpm - a), 0, 1) : 1; S(reel[i].g, w * g, k); } }

  function drive(v, o, me, M, W, dt, ev) {
    const { c, B } = A, now = c.currentTime, dx = o.x - L.x, dy = fin(o.y) - L.y, dz = o.z - L.z, d = max(.3, hypot(dx, dy, dz)), spd = abs(fin(o.speed)), acc = dt > 0 ? (spd - v.spd) / dt : 0; v.spd = spd;
    v.load += (clamp(fin(o.load, .25 + abs(acc) * .16), 0, 1) - v.load) * min(1, dt * 14); const dead = o.state === 'crashed' ? 0 : 1; let dop = 1, rear = .5, near = 1;
    if (!me) {                                                    // where it is, how fast it comes or goes, and which end points here
      const flat = max(.001, hypot(dx, dz)), side = (dx * L.rx + dz * L.rz) / flat, a = W.a || 340, vs = (fin(o.vx) * dx + fin(o.vy) * dy + fin(o.vz) * dz) / d, vl = (L.vx * dx + L.vy * dy + L.vz * dz) / d; dop = clamp((a + vl) / max(a * .3, a + vs), .55, 1.9);
      rear = .5 + .5 * (-sin(fin(o.yaw)) * dx - cos(fin(o.yaw)) * dz) / flat; near = M.far ? 1 / (1 + (max(0, d - 2.5) / M.far) ** 1.25) : 0;                                        // rear 1: we look at its tailpipe
      if (v.pan) S(v.pan.pan, side * clamp(d / 5, .25, .9), .035); S(v.lp.frequency, clamp(M.cut * (.34 + .66 * rear) / (1 + d / (M.far * 11 || 1)), 160, 16000), .04); S(v.out.gain, near * W.rival, .04);
    } else S(v.out.gain, 1);
    const seat = me ? W.seat : 0, roof = me ? W.roof : 0;
    if (v.kind === 'formula') {                                   // revs 0..1 of 12000 a minute. The upper gears are close together: the ear gets each step up to 45% wider than the rev counter shows
      let r = clamp(fin(o.revs, .3), .2, 1.05), gas = fin(o.gas, v.load), cut = fin(o.shiftT) > 0; const gear = fin(o.gear, 1);
      if (!me && ev?.state === 'countdown' && ev.lights?.on >= 2) { r = .62 + .1 * sin(now * 5.1 + v.n * 2) * sin(now * 1.7 + v.n); gas = .75; }                          // rivals hold their revs for the start
      v.ld += ((cut ? .05 : gas > .04 ? clamp(max(gas * .9, v.load), 0, 1) : 0) - v.ld) * min(1, dt * (gas > .04 ? 28 : 40)); const ld = v.ld, rpm = (r - .45 * (1 - r) * ramp(.45, .8, r)) * 12000, live = dead * (.3 + .7 * dead);
      S(v.speed.offset, rpm / 120 * dop, me ? .012 : .025); const full = sqrt(ld), idle = 1 - .85 * full; spread(v.on, rpm, full * (.45 + .55 * r * r) * live, .014); spread(v.off, rpm, idle * (.45 + .55 * r) * live, .03);
      // gear change: the spark goes out for a moment and comes back with a crack; on the way down the engine is blipped up to speed
      if (gear !== v.gear) { const up = gear > v.gear; v.gear = gear; if (spd > 6 && dead) { const g = v.gate.gain; g.cancelScheduledValues(now); g._to = undefined; if (up) { g.setTargetAtTime(.02, now, .005); g.setTargetAtTime(1.4, now + .052, .004); g.setTargetAtTime(1, now + .085, .07); if (v.ingate) { const h = v.ingate.gain; h.cancelScheduledValues(now); h.setTargetAtTime(.12, now, .005); h.setTargetAtTime(1, now + .052, .01); } if (ld > .3 || gas > .5) shot(B.pops[(v.n + gear) % 6], .34 * (.5 + .5 * r), v.exg, { at: .050, rate: 1.15 + .2 * random() }); if (seat || roof) shot(B.cracks[0], .06, v.out, { rate: .5, len: .09 }); }
          else { g.setTargetAtTime(1.9, now + .012, .012); g.setTargetAtTime(1, now + .085, .04); shot(B.pops[(v.n * 3 + gear) % 6], .22, v.exg, { at: .05 + .03 * random(), rate: .9 + .3 * random() }); if (random() < .5) shot(B.pops[gear % 6], .14, v.exg, { at: .11 + .05 * random(), rate: 1.2 }); } } }
      // throttle shut at high revs: a short run of bangs in the pipe
      if (ld > .55) v.hot = min(1, fin(v.hot) + dt * 2); else if (gas < .05 && v.hot > 0 && dead) { v.hot -= dt * 1.5; if (r > .5 && random() < dt * 15 * v.hot * r) shot(B.pops[random() * 6 | 0], (.07 + .2 * random() ** 2) * r, v.exg, { rate: .8 + .5 * random(), at: random() * .012 }); }
      const pit = me && ev?.pit && ev.pit.stage !== 'work' && spd > 16 && spd < 24, lim = pit ? .42 : gas > .5 && r > .992 ? .32 : 0; S(v.lim.gain, lim * dead, .02);
      S(v.ef.frequency, (seat ? 800 : roof ? 2000 : 2400) + (seat ? 2000 : 9800) * ld * ramp(.3, 1.04, r) ** 1.5, .03); S(v.exg.gain, seat ? .50 : roof ? .60 : me ? .82 : .45 + .75 * rear, .05);
      v.spool += ((.25 + .75 * ld) * (.35 + .65 * r) - v.spool) * min(1, dt * (ld > .4 ? 3.2 : 2)); const sp = v.spool, tf = (900 + 1500 * sp) * dop; S(v.wh.frequency, tf, .04); S(v.wh2.frequency, tf * 2.01, .04); S(v.wnf.frequency, tf * 1.9, .04); S(v.wg.gain, live * (seat ? .016 : .011) * sp * (1.5 - ld), .05);
      const bo = o.boost?.on, br = fin(o.brake) > .1 && spd > 12; S(v.m1.frequency, (70 + 95 * r) * dop, .02); S(v.mg.gain, dead * (bo ? .11 : br ? .07 : .008) * (seat ? 1.3 : 1), .05);
      if (me) { spread(v.inn, rpm, (.35 + .65 * full) * live, .02); S(v.ing.gain, seat ? .62 : roof ? .56 : .12, .05); S(v.g1.frequency, 4 + spd * 1.05, .03); S(v.gg.gain, live * (seat ? .05 : roof ? .03 : .008) * ramp(2, 30, spd) * (.5 + .5 * max(ld, br ? .8 : 0)), .05); }
      const k = clamp(spd / 90, 0, 1); S(v.tf.frequency, (380 + 900 * k) * dop, .04); S(v.tg.gain, me ? .05 * k * k : .55 * k ** 2.2, .04);
    } else if (v.kind === 'drone') {
      const r = clamp(fin(o.rpm), 0, 1.3) * dead, f = max(3, o.craft?.rpm > 0 ? o.craft.rpm / 30 * dead : r * (W.rho > 1 ? 34 : 85)) * dop, k = min(1, r * 1.5), n = v.rot.length;      // two blades: two beats a turn. The four rotors never turn alike
      for (let i = 0; i < n; i++) S(v.rot[i].frequency, f * (1 + (i - 1.5) * .011 + (i % 2 ? .02 : -.02) * clamp(fin(o.roll) + fin(o.pitch), -1, 1)), .04); for (const w of v.wob) S(w.gain, f * .012, .2);
      S(v.lfo.frequency, f, .04); S(v.cf.frequency, clamp(f * 9, 300, 3200)); S(v.wh.frequency, max(20, f * 7), .04); S(v.bg.gain, k * (.10 + .10 * v.load) * (4 / n) ** .5); S(v.cg.gain, k * (.16 + .2 * v.load)); S(v.wg.gain, k * .02); return;
    } else {                                                      // quad and buggy: electric motors behind a gear, silent when still
      const wh = o.wheels || [], vm = fin(o.V?.vmax, 26), turn = max(fin(o.rpm) * vm, spd) * dead, base = turn * (v.kind === 'buggy' ? 3.7 : 4.8) * dop, idle = ramp(.15, 3, turn), h = v.load; S(v.m1.frequency, base, .03); S(v.m2.frequency, base * 1.013, .03); S(v.g1.frequency, turn * .62 * dop, .03);
      S(v.mf.frequency, 900 + 1800 * h + 60 * turn); S(v.mg.gain, idle * (.035 + .13 * h) * (seat ? 1.15 : 1)); S(v.gg.gain, idle * (.010 + .03 * h) * (seat ? 1.4 : 1)); const k = clamp(spd / 25, 0, 1); S(v.tf.frequency, (300 + 500 * k) * dop); S(v.tg.gain, me ? 0 : .5 * k);
    }
    if (me) feet(v, o, W, spd, dt, now); else { const s = clamp(fin(o.slip), 0, 1) * ramp(3, 12, spd); S(v.sg.gain, W.paved ? .5 * ramp(.3, .9, s) : 0, .05); S(v.sq.playbackRate, .92 + .1 * sin(v.n * 9) + .1 * s, .06); }
  }

  // What your own tyres say. Slip under the peak is a dull scrub; past it the rubber squeals, the rear a little lower than the front
  const w8 = {}; function feet(v, o, W, spd, dt, now) {
    const wh = o.wheels || [], n = wh.length || 1; for (const k of LAYERS) w8[k] = 0; let F = 0, R = 0, lock = 0, spin = 0, touch = 0; const id = W.id, all = clamp(fin(o.slip), 0, 1), race = v.kind === 'formula';
    for (let i = 0; i < wh.length; i++) { const w = wh[i]; if (!w.contact) continue; touch++; const kind = w.kind || W.kind || soften(fin(w.soft, W.soft), id), g = GROUND[kind], soft = fin(w.soft, W.soft); if (g) for (const k in g) w8[k] += g[k] / n; else if (soft < .06) w8.road += 1 / n; else if (soft < .3 && W.paved) w8.grass += 1 / n; else { w8.sand += min(1, .35 + soft) / n; w8.gravel += max(0, .55 - soft) * .7 / n; }
      const s = race ? fin(w.full, all ? .95 + 1.6 * all : 0) : fin(w.slip, all) > 0 ? .7 + 1.3 * fin(w.slip, all) : 0; if (i < 2) F = max(F, s); else R = max(R, s); if (race && w.omega !== undefined && spd > 6) { const u = abs(w.omega) * (i < 2 ? .36 : .36); if (u < spd * .35) lock = max(lock, 1 - u / spd); if (u > spd * 1.35 + 2) spin = max(spin, clamp((u - spd) / 12, 0, 1)); } }
    if (!wh.length) w8.road = 1; const k = clamp(spd / (race ? 80 : 24), 0, 1.1), firm = clamp(w8.road, 0, 1), mv = ramp(1.5, 9, spd);
    const loud = race ? 1 : .8; S(v.tg.gain, (race ? .05 * k * k : 0) + firm * (race ? .085 : .12) * k * (W.seat ? 1.2 : 1), .06); if (race) S(v.tf.frequency, 300 + 700 * k); else S(v.tf.frequency, 260 + 500 * k);
    S(v.sc.gain, firm * mv * loud * .5 * ramp(.5, 1.15, max(F, R)) * (.4 + .6 * min(1, k * 1.6)), .05); S(v.scf.frequency, 420 + 380 * min(1, k) + 160 * ramp(.6, 1.4, F), .06);
    const sq = race ? .62 : .45, a = max(ramp(.94, 1.65, F), .9 * ramp(.5, .9, lock)), b = max(ramp(.94, 1.65, R), .7 * spin); S(v.s1g.gain, firm * mv * sq * a, .05); S(v.s1.playbackRate, (lock > .5 ? .84 : 1.02) + .1 * min(1, k) + .06 * a, .07); S(v.s2g.gain, firm * mv * sq * b, .05); S(v.s2.playbackRate, .80 + .1 * min(1, k) + .06 * b, .07);
    S(v.kg.gain, w8.kerb * ramp(1, 14, spd) * (race ? .75 : .5), .02); S(v.k1.playbackRate, clamp(spd / .62 / A.hz.kerb.hz, .12, 3), .04);                                                              // blocks 0.62 m apart
    const hard = 1 + .9 * all, M = min(1, k * 1.5); S(v.gsg.gain, w8.grass * M * .85 * hard, .05); S(v.gsf.frequency, 500 + 900 * k); S(v.sdg.gain, (w8.sand * .42 * M + w8.ice * .16 * M) * hard, .05); S(v.sdf.frequency, w8.ice > w8.sand ? 3400 : 700 + 900 * k + 500 * all, .08);
    bed('gravel', A.B.stones, A.own, w8.gravel * (race ? .95 : .7) * M * hard, .05, .75 + .5 * k); bed('snow', A.B.snow, A.own, w8.snow * .8 * M * hard, .06, .8 + .45 * k);
    // the springs: how fast they are pushed in
    if (wh.length) { const tr = v.tr ||= []; let m = 0; for (let i = 0; i < wh.length; i++) { const t = fin(wh[i].travel); if (tr[i] !== undefined && dt > 0) m = max(m, abs(t - tr[i]) / dt); tr[i] = t; } if (m > (race ? 2 : .7) && now - fin(v.th, -9) > .11) { v.th = now; const q = clamp((m - .5) / (race ? 9 : 3.2), .06, 1); thump(q * .34, 210 + q * 200, .16 + q * .14); if (q > .35) drop(q * .28, 95, 42, .2); } }
  }

  // ---------- the place ----------
  const near2 = (p, x, z) => hypot(p[0] - x, p[1] - z);
  function place(world, cfg, W, M, p, ev, now, dt) {
    const e0 = typeof world?.echo === 'function' ? world.echo(L.x, L.z) : world?.echo ?? cfg.echo, tun = clamp(fin(typeof e0 === 'object' && e0 ? e0.tunnel : fin(e0) > .7 ? (e0 - .4) / .6 : 0), 0, 1), str = clamp(fin(typeof e0 === 'object' && e0 ? e0.street : fin(e0)), 0, 1), on = M.far ? 1 : 0;
    for (const [k, w] of [['tunnel', tun * .9 * on], ['street', str * .5 * (1 - tun) * on]]) { const r = A.rooms[k]; if (w > .01) { r.at = now; if (!r.on) { A.send.connect(r.g); r.on = true; } } else if (r.on && now - r.at > 3) { A.send.disconnect(r.g); r.on = false; } S(r.g.gain, w, .09); }
    // a wall within a few metres throws your own noise back
    if (now - fin(A.wallT, -9) > .05) { A.wallT = now; let l = 99, r = 99; const w = on && M !== MEDIUM.mars && world?.walls?.(p.x, p.z, 8); if (w) for (const q of w) { const dx = q.x2 - q.x1, dz = q.z2 - q.z1, t = clamp(((p.x - q.x1) * dx + (p.z - q.z1) * dz) / (dx * dx + dz * dz || 1), 0, 1), X = q.x1 + dx * t - p.x, Z = q.z1 + dz * t - p.z, m = hypot(X, Z), s = X * L.rx + Z * L.rz; if (s < 0) l = min(l, m); else r = min(r, m); }
      [l, r].forEach((m, i) => { const b = A.back[i]; S(b.g.gain, m < 9 ? .55 * (1 - m / 9) ** 1.3 : 0, .05); if (m < 9) S(b.d.delayTime, clamp(2 * m / 340, .003, .1), .06); }); }
    if (!on) { bed('crowd', null, A.game, 0); bed('birds', null, A.game, 0); return; }
    const hint = cfg.sound || (cfg.id === 'circuit' ? { crowd: 1, birds: 1 } : world?.track && ev ? { crowd: .8 } : {}), T = world?.track; let cr = 0;
    if (hint.crowd && T?.pts && ev) { const m = T.pts.length, at = (s, len, g) => { const q = T.pts[((Math.round(s / fin(T.L, m * 3) * m) % m) + m) % m]; cr = max(cr, g / (1 + (max(0, near2(q, L.x, L.z) - len) / 45) ** 1.6)); }; at(0, 130, 1); for (const i of [1, 8, 10, 14]) if (T.corners?.[i]) at(T.corners[i].s, 40, .6); }
    const fast = clamp(fin(p.speed) / 60, 0, 1), up = clamp(fin(A.cheer) - (now - fin(A.cheerT, -99)) / 9, 0, 1); bed('crowd', null, A.game, hint.crowd ? cr * hint.crowd * (.16 + .3 * up) * (1 - .35 * fast) : 0, .4);
    bed('birds', null, A.game, hint.birds ? hint.birds * .06 * (1 - ramp(.1, .5, fast)) * (1 - .8 * cr) : 0, .6); A.crowdAt = cr * fin(hint.crowd);
  }
  const cheer = g => { if (!A.crowdAt) return; A.cheer = 1; A.cheerT = A.c.currentTime; shot(G.SoundClips?.got.cheer, g * A.crowdAt, A.game, { rate: .96 + .08 * random() }); };
  // Things the event says: the start, the finish, the work in the pit
  function news(ev, W) {
    if (!ev) { seen.state = null; seen.stage = ''; return; } const st = ev.state; if (st !== seen.state || ev.run !== seen.run) { if (st === 'running' && seen.state === 'countdown') cheer(.55); if (st === 'done' && seen.state === 'running') cheer(.8); seen.state = st; seen.run = ev.run; }
    const stage = ev.pit?.stage || ''; if (stage !== seen.stage) { const g = G.SoundClips?.got.wrench; if (stage === 'work') { drop(.2, 70, 45, .16); for (const [t, p] of [[.25, -.7], [.36, .7], [.45, -.5], [.6, .5]]) shot(g || A.B.cracks[2], .3, A.game, { at: t, p, rate: .95 + .12 * random(), len: 1 }); } else if (seen.stage === 'work') { drop(.4, 90, 38, .22); thump(.25, 500, .2); shot(g || A.B.cracks[2], .22, A.game, { p: .4, rate: 1.1, len: .5 }); } seen.stage = stage; }
  }

  const W = {}; const sorted = [];
  const api = {
    get ready() { return !!A; }, get muted() { return muted; }, _nodes: () => A, _voices: () => voices,
    start() { try { if (!A) { A = build(); G.SoundClips?.load(A.c); } A.c.resume?.(); level(); return true; } catch (e) { A = null; globalThis.console?.warn("No sound:", e); return false; } },
    mute(b = !muted) { muted = !!b; level(); return muted; },
    volume(v) { vol = clamp(fin(v, .8), 0, 1); level(); },
    pause(b) { paused = !!b; if (A) S(A.game.gain, paused ? 0 : 1, .06); },
    set({ vehicles, player, camera, world, event } = {}) {
      if (!A) return; const now = A.c.currentTime, dt = clamp(now - last, 0, .1); last = now;
      if (!player) { for (const v of voices.values()) v.kill(); voices.clear(); S(A.wind.gain, 0); for (const k in A.beds) bed(k, null, A.game, 0); return; }
      const cfg = world?.cfg || world || {}, id = world?.id || cfg.id, M = medium({ id, cfg }); listener(camera, player); const foot = player.kind === 'walker';
      W.id = id; W.g = fin(cfg.g, 9.8); W.rho = fin(cfg.rho); W.a = fin(cfg.a); W.soft = fin(cfg.ground?.soft, .4); W.kind = null; W.paved = !!world?.track; if (world?.surface) try { const s = world.surface(player.x, player.z); W.soft = fin(s?.soft, W.soft); W.kind = s?.kind; } catch {} else if (Number.isFinite(player.soft)) W.soft = player.soft;
      const dc = hypot(L.x - player.x, L.y - player.y, L.z - player.z), car = player.kind === 'formula'; W.seat = !foot && player.kind !== 'drone' && dc < (car ? 1.15 : 1.75) ? 1 : 0; W.roof = car && !W.seat && dc < 2.2 ? 1 : 0; W.rival = foot ? 1.7 : W.seat ? .95 : 1.35;
      S(A.air.frequency, W.seat && M.cut > 5000 ? min(M.cut, 9000) : M.cut); S(A.airG.gain, M.near * (dc > 9 ? .8 : 1)); S(A.body.frequency, M.body); S(A.body2.frequency, M.body); S(A.bodyG.gain, M.bodyG * (W.seat ? 1.8 : player.kind === 'drone' ? .4 : 1));
      if (foot && player.grounded !== false && fin(player.speed) > .3) { const h = Math.floor(fin(player.gait) * 2) % 2; if (h !== step) { step = h; const k = min(1, fin(player.speed) / 4), snow = W.kind === 'snow' || soften(W.soft, id) === 'snow'; thump(.06 + k * .12, W.rho < .001 ? 170 : min(M.cut, (snow ? 1500 : 420) + 500 * (1 - W.soft)), snow ? .14 : .09); } }   // boots: through the suit where there is no air, through the gas elsewhere
      // you, and the nearest others
      list.length = sorted.length = 0; if (!foot) list.push(player); if (M.far && vehicles) for (const o of vehicles) { if (!o || o === player || o.kind === 'walker') continue; const q = hypot(o.x - L.x, o.z - L.z); if (q < 420) { o._d = q; sorted.push(o); } } if (sorted.length > MAXV - 1) sorted.sort((a, b) => a._d - b._d); for (let i = 0; i < sorted.length && i < MAXV - 1; i++) list.push(sorted[i]);
      for (const [o, v] of voices) if (!list.includes(o) || v.me !== (o === player)) { v.kill(); voices.delete(o); }
      for (const o of list) { let v = voices.get(o); if (!v) voices.set(o, v = voice(o, o === player)); drive(v, o, o === player, M, W, dt, event); }
      // wind follows dynamic pressure, softened with a square root so Mars is a faint hiss and Titan a deep rush. In the wake of another car it is weaker but beats
      const air = hypot(fin(player.vx) + fin(cfg.wind), fin(player.vy), fin(player.vz)), q = .5 * W.rho * air * air, dr = clamp(max(fin(player.draft), fin(player.dirty)), 0, 1), w = W.rho < .001 ? 0 : clamp(car ? (q / 5000) ** .8 * (W.seat ? .40 : W.roof ? .36 : .17) : sqrt(q) * .009, 0, .5) * (1 - .4 * dr);
      S(A.wind.gain, w, .12); S(A.shake.gain, .12 + 1.1 * dr, .15); S(A.wf.frequency, min(M.cut, 380 + air * 13), .12); S(A.rl.frequency, 130 + air * 1.6, .12); S(A.his.gain, W.seat ? .24 : .36, .1);
      place(world, cfg, W, M, player, event, now, dt); news(event, W);
    },
    // strength 0..1 (about impact speed / 12 m/s). what: 'tyres', 'rail', 'concrete', 'vehicle', 'ground', 'rock' or nothing
    hit(strength = .5, what = '') {
      if (!A) return; const t = A.c.currentTime; if (t - lastHit < .05) return; lastHit = t; const k = clamp(fin(strength, .5), .05, 1), got = G.SoundClips?.got || {}, soft = what === 'tyres', to = A.own, C = A.B.cracks, r = .92 + .16 * random();
      drop(.12 + k * .5, soft ? 85 : 120, 34, .2 + k * .24); thump((soft ? .3 : .14) + k * .38, soft ? 420 : 500 + k * 1500, .16 + k * .4); if (soft) { shot(C[0], .12 * k, to, { rate: .6 }); if (k > .3) drop(.3 * k, 60, 30, .3); }
      if (k > .14) shot(k > .45 ? C[1] : C[0], (soft ? .25 : .5) * (.3 + .7 * k), to, { rate: r }); if (k > .5) shot(got.crash || C[2], (soft ? .4 : .8) * k, to, { rate: r }); else if (k > .22 && !soft) shot(got.crash2 || C[2], .75 * k, to, { rate: r });
      if (k > .45) { shot(got.debris || C[1], .5 * k, to, { at: .22 + .1 * random(), rate: r }); if (k > .75) shot(C[0], .3 * k, to, { at: .55 + .3 * random(), rate: 1.3, p: random() - .5 }); }
    },
    // metal or bodywork dragged along something, 0..1, called every frame; how: 'metal' or 'soft'
    scrape(k = 0, how = 'metal') { if (!A) return; k = clamp(fin(k), 0, 1); if (!A.rub) { if (!(k > 0)) return; A.rub = A.gain(0, A.own); A.rubF = A.filt('bandpass', 2400, .8, A.rub); A.noise(A.rubF, 2); } const m = how === 'metal'; S(A.rub.gain, k * (m ? .16 : .34), .04); S(A.rubF.frequency, (m ? 2300 : 560) * (.7 + .5 * k), .05); bed('scrape', null, A.own, m ? k * .6 : k * .12, .05, .8 + .35 * k); },
    beep(kind) { if (A && !muted) (TUNES[kind] || TUNES.click)(); }
  };
  return api;
}; }
