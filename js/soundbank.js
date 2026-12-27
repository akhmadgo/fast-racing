// Building blocks for js/audio.js: short pieces of sound worked out once by small physical models, and the few recordings from data/sound.
// The first half is pure (runs in Node, returns Float32Array), so tests/audio.test.cjs can measure it.
//
// The single-seater's engine is a turbocharged V6. Banks 90 degrees apart on a three-throw crank fire after 90 and 150 degrees in turn, so the
// pattern repeats three times in two turns: the strongest tones are 1.5, 3 and 4.5 times the crank speed. Every cylinder sends a pressure
// pulse down its pipe; six pipes meet in one turbine, which takes the edge off, and leave through one tailpipe. What is heard above about 1.5 kHz
// is rushing gas, noise that swells with every pulse, and not a row of tones. Recordings of such engines show the same picture.
{ globalThis.G ??= {};
const SR = 44100, { sin, cos, exp, abs, max, min, round, floor, PI, tanh, pow } = Math;
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const bell = R => (R() + R() + R() + R() - 2) * 1.73;              // about normal, spread 1

// Second-order filter, run in place. A loop is filtered twice around, so that its end runs into its beginning without a step.
const coef = (type, f, q, dB = 0) => {
  const w = 2 * PI * min(f, SR * .48) / SR, c = cos(w), a = sin(w) / (2 * q), A = pow(10, dB / 40); let b0, b1, b2, a0 = 1 + a, a1 = -2 * c, a2 = 1 - a;
  if (type === 'low') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'high') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else if (type === 'band') { b0 = a; b1 = 0; b2 = -a; } else { b0 = 1 + a * A; b1 = a1; b2 = 1 - a * A; a0 = 1 + a / A; a2 = 1 - a / A; }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]; };
const biquad = (x, type, f, q = .7, dB = 0, loop = true) => { const [b0, b1, b2, a1, a2] = coef(type, f, q, dB), n = x.length; let z1 = 0, z2 = 0; if (loop) for (let i = max(0, n - 6000); i < n; i++) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; }
  for (let i = 0; i < n; i++) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; x[i] = y; } return x; };
// Pipe with an echo from its open end: the sound comes back upside down and duller
const pipe = (x, ms, back, dull = .5) => { const n = x.length, d = max(1, round(ms * SR / 1000)), b = new Float32Array(d); let p = 0, l = 0; for (let k = max(0, n - 9000) - n; k < n; k++) { const i = k < 0 ? k + n : k; l += (b[p] - l) * dull; const y = x[i] - back * l; b[p] = y; if (++p === d) p = 0; if (k >= 0) x[i] = y; } return x; };
const rms = x => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };
const level = (x, r) => { const k = r / (rms(x) || 1); for (let i = 0; i < x.length; i++) x[i] *= k; return x; };
const peak = (x, r) => { let m = 0; for (const v of x) m = max(m, abs(v)); for (let i = 0; i < x.length; i++) x[i] *= r / (m || 1); return x; };
const noise = (n, R) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = R() * 2 - 1; return x; };

const FIRE = [0, 90, 240, 330, 480, 570].map(a => a / 720);        // where in the two turns each cylinder fires
// One loop of the engine at a steady speed. load 1 = full throttle, 0 = throttle closed and the car pushing the engine.
// Returns { data, hz } where hz = working cycles (two turns) a second in the loop.
function engine({ rpm, load = 1, secs = 2, seed = 1 }) {
  const R = rng(seed * 7919 + rpm), N = round(secs * rpm / 120), n = round(N * SR * 120 / rpm), P = n / N, x = new Float32Array(n), air = new Float32Array(n), ms = SR / 1000;
  const own = FIRE.map((_, c) => (c % 2 ? .80 : 1.16) * (1 + bell(R) * (load ? .05 : .16))), late = FIRE.map((_, c) => bell(R) * .004 + (c % 2 ? .10 * ms / P : 0)), rough = load ? .055 : .24, high = min(1, rpm / 11000);
  let drift = 0;
  for (let k = 0; k < N; k++) { drift += (bell(R) - drift) * .3;
    for (let c = 0; c < 6; c++) {
      const a = own[c] * (1 + bell(R) * rough + drift * rough * .8), t0 = (k + FIRE[c] + late[c] + bell(R) * .0009) * P, i0 = Math.ceil(t0), rise = (.16 + .10 * (1 - load)) * ms, fall = (load ? .62 : .95) * ms, push = P * .17, end = min(n, floor(push + fall * 5));
      for (let j = 0; j < end; j++) { const t = i0 + j - t0, blow = (1 - exp(-t / rise)) * exp(-t / fall), u = t / push, flow = u < 1 ? sin(PI * u) ** 2 : 0, v = a * (load ? blow * 1.5 + flow * .62 : blow * .35 + flow * .55 - (u < 1 ? .25 * sin(2 * PI * u) : 0)); let i = i0 + j; while (i >= n) i -= n; if (i < 0) i += n; x[i] += v; air[i] += abs(a) * (load ? blow * 1.3 + flow : flow * .8 + blow * .3); } } }
  let mean = 0; for (const v of x) mean += v / n; for (let i = 0; i < n; i++) x[i] -= mean;
  const hiss = noise(n, R), deep = noise(n, R);                      // rushing gas: thick with every pulse, thinner between them
  biquad(hiss, 'high', 700, .6); biquad(hiss, 'low', 5200, .6); biquad(deep, 'band', 420, .5);
  for (let i = 0; i < n; i++) { hiss[i] *= .16 + .84 * min(1.6, air[i]); deep[i] *= .35 + .65 * min(1.6, air[i]); }
  biquad(x, 'low', load ? 3300 : 1500, .6);                        // the turbine
  for (let i = 0; i < n; i++) x[i] = tanh((x[i] * 1.15 + deep[i] * (load ? .5 : .32)) * (load ? 1.5 : .9)) + hiss[i] * (load ? .25 : .13) * (.55 + .45 * high);
  pipe(x, 2.9, .42, .45); pipe(x, 1.27, .28, .5);
  biquad(x, 'peak', 330, .9, load ? 4 : 2); biquad(x, 'peak', 1050, 1, load ? 5.5 : 0); biquad(x, 'high', 95, .7); biquad(x, 'low', load ? 9000 : 5200, .6);
  return { data: level(x, load ? .2 : .11), hz: SR / P };
}
// The same engine heard from the seat: intake roar, valve gear and injectors, everything that comes through the frame and not out of the pipe
function inside({ rpm, secs = 2, seed = 5 }) {
  const R = rng(seed * 131 + rpm), N = round(secs * rpm / 120), n = round(N * SR * 120 / rpm), P = n / N, x = new Float32Array(n), tick = new Float32Array(n);
  for (let k = 0; k < N; k++) for (let c = 0; c < 6; c++) { const a = 1 + bell(R) * .1, i0 = round((k + FIRE[c] + .11) * P), l = floor(P * .2); for (let j = 0; j < l; j++) x[(i0 + j) % n] -= a * sin(PI * j / l) ** 2; for (const [o, g] of [[0, 1], [.045, .5]]) { const i1 = round((k + FIRE[c] + o + bell(R) * .0012) * P) + n, h = g * (.6 + .8 * R()); for (let j = 0; j < 160; j++) tick[(i1 + j) % n] += h * exp(-j / 26) * (R() * 2 - 1); } }
  let mean = 0; for (const v of x) mean += v / n; const rush = noise(n, R); biquad(rush, 'band', 1500, .5);
  for (let i = 0; i < n; i++) { const v = x[i] - mean; x[i] = v + rush[i] * .55 * max(.15, -x[i]); }
  biquad(x, 'peak', 240, 1.2, 6); biquad(x, 'peak', 620, 1.6, 5); biquad(x, 'low', 2400, .7); biquad(tick, 'band', 3300, .7); for (let i = 0; i < n; i++) x[i] += tick[i] * .3; biquad(x, 'high', 70);
  return { data: level(x, .16), hz: SR / P };
}
// Unburnt fuel going off in the hot pipe after the throttle shuts: one short bang
function pop(seed) { const R = rng(seed * 977), n = floor(SR * .22), x = new Float32Array(n), f = 95 + 60 * R(), d = .010 + .014 * R(); for (let i = 0; i < n; i++) { const t = i / SR; x[i] = (1 - exp(-t / .0002)) * ((R() * 2 - 1) * exp(-t / d) + .9 * sin(2 * PI * f * t * (1 + .5 * exp(-t / .01))) * exp(-t / .03)); } biquad(x, 'low', 3800, .7, 0, false); pipe(x, 2.9, .5, .45); biquad(x, 'peak', 700, 1, 5, false); for (let i = 0; i < n; i++) x[i] = tanh(x[i] * 2) * min(1, (n - i) / 600); return peak(x, .8); }
// Kerb blocks passing under a tyre. 24 blocks in the loop, no two alike
function kerb() { const R = rng(41), B = 24, w = 1500, n = B * w, x = new Float32Array(n); for (let b = 0; b < B; b++) { const a = .75 + .5 * R(), at = b * w + floor(R() * 90); for (let j = 0; j < w * 1.5; j++) { const t = j / SR; x[(at + j) % n] += a * (sin(2 * PI * 88 * t) * exp(-t / .012) + (R() * 2 - 1) * .55 * exp(-t / .004)) * min(1, j / 25); } } biquad(x, 'low', 1900, .6); return { data: level(x, .22), hz: SR / w }; }
// Stones thrown against the floor of the car
function stones(secs = 2.6) { const R = rng(77), n = floor(SR * secs), x = noise(n, R); biquad(x, 'band', 1500, .35); let g = 0; for (let i = 0; i < n; i++) { if (i % 90 === 0) g += (.35 + .9 * R() - g) * .5; x[i] *= g * .5; }
  for (let k = 0; k < secs * 95; k++) { const i0 = floor(R() * n), f = 700 + 3800 * R() * R(), a = .15 + .9 * R() ** 4, d = .002 + .006 * R(); for (let j = 0; j < 900; j++) { const t = j / SR; x[(i0 + j) % n] += a * sin(2 * PI * f * t) * exp(-t / d); } } return level(x, .16); }
// A tyre at the edge of grip. Rubber grabs and lets go; the rate wanders, so it is never one pure tone
function squeal(seed = 3, f0 = 760, secs = 2.8) { const R = rng(seed), n = floor(SR * secs), x = new Float32Array(n), T = 1 / secs; const wob = t => .035 * sin(2 * PI * 3 * T * t + 1) + .022 * sin(2 * PI * 8 * T * t) + .012 * sin(2 * PI * 23 * T * t + 2); let ph = 0, g = 0, jit = 0;
  for (let i = 0; i < n; i++) { if (i % 50 === 0) { g += (R() - g) * .25; jit += (bell(R) - jit) * .4; } ph += f0 * (1 + wob(i / SR)) / SR; const q = 2 * PI * ph + jit * .35; x[i] = (sin(q) + .5 * sin(2 * q + .6) + .3 * sin(3 * q + 1.9) + .13 * sin(4 * q)) * (.5 + .7 * g); }
  const h = noise(n, R); biquad(h, 'band', 1500, .5); for (let i = 0; i < n; i++) x[i] += h[i] * .8; return level(join(x, 1800), .16); }
// Makes a loop out of any piece: the last f samples are laid over the first ones
function join(x, f) { const n = x.length; for (let i = 0; i < f; i++) { const k = i / f; x[i] = x[i] * Math.sqrt(k) + x[n - f + i] * Math.sqrt(1 - k); } return x.slice(0, n - f); }
// Slow random movement around 0, for gusts and small wavering of pitch
function drift(secs, hz, seed) { const R = rng(seed), k = round(secs * hz), p = Array.from({ length: k }, () => bell(R) * .6), n = floor(secs * 3000), x = new Float32Array(n); for (let i = 0; i < n; i++) { const u = i / n * k, a = floor(u), f = u - a, s = (1 - cos(PI * f)) / 2; x[i] = p[a % k] * (1 - s) + p[(a + 1) % k] * s; } return x; }
// Snow pressed under a tyre: soft hiss full of small creaks
function snow(secs = 3) { const R = rng(23), n = floor(SR * secs), x = noise(n, R), y = noise(n, R); biquad(x, 'band', 520, .5); biquad(y, 'band', 1900, .8); let g = 0, h = 0; for (let i = 0; i < n; i++) { if (i % 160 === 0) g = R() ** 3 * 2.2; h += (g - h) * .02; x[i] = x[i] * (.45 + .5 * h) + y[i] * .7 * h; } biquad(x, 'low', 3600, .6); return level(join(x, 4000), .16); }
// Rain: thousands of small drops, each a short tick with its own ringing bubble, over the hiss of all the far ones. body: drops on bodywork and helmet, fewer and fuller
function rain(secs = 3.4, body = 0) { const R = rng(body ? 61 : 59), n = floor(SR * secs), x = noise(n, R), y = noise(n, R); biquad(x, 'band', 5200, .4); biquad(y, 'band', 1100, .4); for (let i = 0; i < n; i++) x[i] = body ? 0 : x[i] * .8 + y[i] * .35;
  for (let k = 0; k < secs * (body ? 130 : 900); k++) { const i0 = floor(R() * n), f = body ? 260 + 900 * R() * R() : 1400 + 6500 * R(), a = (body ? .9 : .55) * (.15 + R() ** 4), d = body ? .004 + .010 * R() : .0012 + .003 * R(); for (let j = 0, m = floor(d * SR * 5); j < m; j++) { const t = j / SR; x[(i0 + j) % n] += a * (sin(2 * PI * f * t * (1 + (body ? 0 : 6 * t))) + (body ? .7 * (R() * 2 - 1) * exp(-t / .0008) : 0)) * exp(-t / d) * min(1, j / 6); } } if (body) biquad(x, 'low', 2600, .6); return level(join(x, 4000), .16); }
// Tread tearing a film of water off the road: a bright hiss that never stands still, with a low rush under it
function wet(secs = 3) { const R = rng(67), n = floor(SR * secs), x = noise(n, R), y = noise(n, R), z = noise(n, R); biquad(x, 'high', 2600, .6); biquad(x, 'low', 9000, .6); biquad(y, 'band', 1300, .6); biquad(z, 'band', 240, .7); let g = 0, h = 0; for (let i = 0; i < n; i++) { if (i % 220 === 0) g = R(); h += (g - h) * .01; x[i] = x[i] * (.55 + .6 * h) + y[i] * .55 + z[i] * .5 * (1.4 - h); } return level(join(x, 4000), .16); }
// A storm far away: the thunder of many bends of one bolt arrives over seconds, and distance has taken all high tones
function thunder(secs = 7, seed = 71) { const R = rng(seed), n = floor(SR * secs), x = new Float32Array(n), e = new Float32Array(n); for (let k = 0; k < 16; k++) { const t0 = .1 + (secs - 3) * R() ** 1.6, a = (.3 + .7 * R()) * exp(-t0 * .35), up = .05 + .15 * R(), dn = .4 + .9 * R(); for (let i = floor(t0 * SR); i < n; i++) { const t = i / SR - t0; e[i] += a * (1 - exp(-t / up)) * exp(-t / dn); } }
  let l = 0, m = 0; for (let i = 0; i < n; i++) { l += ((R() * 2 - 1) - l) * .022; m += (l - m) * .03; x[i] = m * e[i] * min(1, (n - i) / SR); } biquad(x, 'high', 28, .7, 0, false); return peak(x, .9); }
// Something hard breaking: a crack, then loose pieces landing. hard: 0 plastic, 1 metal
function crack(seed, secs, size, hard = 0) { const R = rng(seed), n = floor(SR * secs), x = new Float32Array(n); for (let j = 0; j < n; j++) { const t = j / SR; x[j] = (R() * 2 - 1) * (exp(-t / (.006 + .01 * size)) * 1.4 + .5 * size * exp(-t / .09)); }
  for (let k = 0; k < 10 + 30 * size; k++) { const t0 = R() * R() * secs * .7, i0 = floor(t0 * SR), f = (hard ? 900 : 420) + 3200 * R(), a = (.2 + .8 * R()) * exp(-t0 * 1.6), d = hard ? .02 + .05 * R() : .004 + .01 * R(); for (let j = 0; j < SR * .14 && i0 + j < n; j++) { const t = j / SR; x[i0 + j] += a * (sin(2 * PI * f * t) + .6 * sin(2 * PI * f * 1.62 * t)) * exp(-t / d) * min(1, j / 8); } }
  biquad(x, 'high', 150, .7, 0, false); biquad(x, 'low', 7500, .7, 0, false); for (let i = 0; i < 1500; i++) x[n - 1 - i] *= i / 1500; return peak(x, .9); }
// How a place answers. [left, right]. Tunnel: many strong echoes close together, dull at the end. Street: a few late ones from the house fronts, then a short tail
function room(kind, rate = SR) { return [0, 1].map(ch => { const R = rng(kind.length * 31 + ch), tun = kind === 'tunnel', n = floor(rate * (tun ? 1.5 : .95)), x = new Float32Array(n); let l = 0;
  for (let i = 0; i < n; i++) { const t = i / rate, dull = tun ? .55 * exp(-t * 1.6) + .06 : .5 * exp(-t * 3) + .08; l += ((R() * 2 - 1) - l) * dull; x[i] = l * (tun ? exp(-t * 4.2) * min(1, t / .008) : exp(-t * 7) * .55 * min(1, t / .05)); }
  for (const [ms, g] of tun ? [[11, .8], [17, .7], [26, .6], [31, .5], [43, .45], [58, .35]] : [[38, .9], [61, .75], [94, .5], [133, .35], [187, .25]]) { const i0 = floor((ms + ch * 3.7) * rate / 1000); for (let j = 0; j < 60; j++) x[i0 + j] += g * 1.1 * exp(-j / 14) * (R() * 1.2 - .3); }
  return level(x, 1 / Math.sqrt(n)); }); }

// Orders of an electric motor with its gears, as sine parts for a PeriodicWave whose base is one turn of the motor: 6, 12 and 24 are the
// pull of the magnets, 17 and 34 the teeth, and the neighbours of each come from a shaft that never runs quite true.
const ORDERS = { 1: .10, 2: .07, 5: .05, 6: .55, 7: .07, 11: .06, 12: .42, 13: .05, 16: .10, 17: .60, 18: .13, 23: .05, 24: .22, 25: .04, 33: .05, 34: .22, 35: .06, 48: .08, 51: .07 };
const GEARS = { 1: .05, 18: .04, 19: .35, 20: .05, 30: .08, 31: 1, 32: .10, 61: .05, 62: .30, 63: .05 };

let store = null;
const LIST = [['on0', () => engine({ rpm: 3900 })], ['on1', () => engine({ rpm: 5000 })], ['on2', () => engine({ rpm: 6500 })], ['on3', () => engine({ rpm: 8300 })], ['on4', () => engine({ rpm: 10700 })],
  ['off0', () => engine({ rpm: 4400, load: 0 })], ['off1', () => engine({ rpm: 7000, load: 0 })], ['off2', () => engine({ rpm: 10700, load: 0 })], ['in0', () => inside({ rpm: 5000 })], ['in1', () => inside({ rpm: 9400 })],
  ['pops', () => [1, 2, 3, 4, 5, 6].map(pop)], ['kerb', kerb], ['snow', () => ({ data: snow() })], ['stones', () => ({ data: stones() })], ['squeal', () => ({ data: squeal() })], ['rain', () => ({ data: rain() })], ['patter', () => ({ data: rain(3.1, 1) })], ['wet', () => ({ data: wet() })], ['thunder', () => [thunder()]], ['drift', () => [drift(7.3, 1.6, 9), drift(5.1, 7, 12)]], ['cracks', () => [crack(5, .5, .25), crack(6, 1.3, .8), crack(7, 1.2, .7, 1)]], ['noise', () => ({ data: noise(SR * 4, rng(99)) })]];
G.SoundBank = { SR, engine, inside, pop, kerb, squeal, stones, snow, rain, wet, thunder, crack, room, drift, join, ORDERS, GEARS, FIRE, names: LIST.map(q => q[0]),
  // One piece at a time while the page is idle, so that nothing waits for it; all() does what is left at once
  step() { store ||= {}; const q = LIST.find(q => !store[q[0]]); if (q) store[q[0]] = q[1](); return !!q; }, all() { while (this.step()); return store; }, get ready() { return !!store && LIST.every(q => store[q[0]]); } };
if (globalThis.document) { const go = () => { if (G.SoundBank.step()) setTimeout(go, 40); }; addEventListener('load', () => setTimeout(go, 400)); }
}
