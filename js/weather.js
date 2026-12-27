// The weather: which one a race gets, how it changes, and what water does to grip. Pure: no THREE, no DOM, runs in Node.
//
// The game picks the weather itself. G.Weather.choose(def, { seen, last, r }) gives an id: the standard weather of the track for time trials,
// free driving and the first race of a new player, otherwise one by chance, never the one of the race before on that track.
// G.Weather.plan(world, id, { seed, laps }) is the whole weather of one race. plan.at(t, out) gives the state t seconds after the start:
//   rain 0..1 falling now        wet 0..1 water beside the racing line    line 0..1 water on the racing line (it dries first)
//   cloud 0 sunny .. 1 grey      haze 0 clear .. 1 thick mist             snow, sand 0..1 falling and blowing      gold 0..1 low evening sun     shine 0..1 how wet the road looks
// It follows from the seed and the race time alone, so every computer of an online race sees the same.
// G.forceWeather('rain') or a play.html address with ?weather=rain: every race from now on gets that weather, where the track has it. null: automatic again.
// A track may bring its own list: G.WORLDS[id].weathers = [{ id, name, icon, line, chance, standard, ... }], see LIST below.
{
globalThis.G ??= {};
const { min, max, abs, floor, exp, sqrt } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// ---------- the weathers of every track ----------
// chance: how often, against the others. standard: time trials, free driving and tests. line: the one sentence the player reads.
// rain, cloud, haze, snow, sand: a number, or [[when, how much]...]; when 0 = start, 1 = about the end of the race for a beginner, straight lines in between.
// soaked: the road is already wet at the start. mu: grip of the ground where water is not worked out (snow, sand). thunder: chance of a distant storm.
// look: extra shine of the road that costs no grip. The standard weather of a track must not change grip: its medal times were set in it.
const LIST = {
  circuit: [
    { id: 'clear', name: 'Sunny', icon: 'sun', line: 'Sunny and dry.', chance: 3, standard: true },
    { id: 'clouds', name: 'Light cloud', icon: 'cloudsun', line: 'A few clouds. The road is dry.', chance: 2, cloud: [[0, .30], [.3, .5], [.6, .22], [1, .42]] },
    { id: 'overcast', name: 'Cloudy', icon: 'cloud', line: 'Grey sky. The road is dry.', chance: 2, cloud: .92, haze: .12 },
    { id: 'rain', name: 'Rain', icon: 'rain', line: 'Rain today. The road is slippery: brake earlier.', chance: 2, cloud: 1, haze: .42, rain: [[0, .72], [.4, .9], [.7, .6], [1, .8]], soaked: .95, thunder: .35 },
    { id: 'rainlater', name: 'Rain later', icon: 'rain', line: 'Dry now, but rain is coming.', chance: 1.3, starts: [.24, .42], cloud: [[-.24, .55], [-.04, .95], [.1, 1]], haze: [[-.2, .06], [.1, .38]], rain: [[0, 0], [.06, .45], [.2, .9], [1, .85]], thunder: .3 },
    { id: 'drying', name: 'Rain, then dry', icon: 'cloudrain', line: 'The road is wet, but the rain will stop soon. Brake earlier.', chance: 1.3, starts: [.14, .26], cloud: [[-.1, 1], [.1, .9], [.4, .55], [.7, .3]], haze: [[-.1, .36], [.4, .08]], rain: [[-.1, .6], [0, 0]], soaked: .8 }
  ],
  harbour: [
    { id: 'damp', name: 'Damp night', icon: 'moon', line: 'The rain has stopped. The streets still shine.', chance: 2, standard: true, shine: .62 },
    { id: 'rain', name: 'Heavy rain', icon: 'rain', line: 'Heavy rain tonight. The road is slippery: brake earlier.', chance: 2, haze: .45, cloud: 1, rain: [[0, .9], [.5, 1], [1, .85]], soaked: 1, thunder: .6 },
    { id: 'dry', name: 'Clear night', icon: 'moon', line: 'A clear, dry night.', chance: 1.6, shine: 0 },
    { id: 'mist', name: 'Mist', icon: 'mist', line: 'Mist from the harbour. The road is dry, but you see less.', chance: 1.6, haze: 1, cloud: .8, shine: .1 }
  ],
  castelmira: [
    { id: 'clear', name: 'Evening sun', icon: 'evening', line: 'Clear evening sun. The road is dry.', chance: 3, standard: true },
    { id: 'overcast', name: 'Cloudy', icon: 'cloud', line: 'Clouds over the sea. The road is dry.', chance: 2, cloud: .92, haze: .15 },
    { id: 'rain', name: 'Rain', icon: 'rain', line: 'Rain today. The road is slippery: brake earlier.', chance: 2, cloud: 1, haze: .5, rain: [[0, .75], [.4, .9], [.7, .65], [1, .8]], soaked: .95, thunder: .35 },
    { id: 'rainlater', name: 'Rain later', icon: 'rain', line: 'Dry now, but rain is coming from the sea.', chance: 1.3, starts: [.24, .42], cloud: [[-.24, .55], [-.04, .95], [.1, 1]], haze: [[-.2, .06], [.1, .45]], rain: [[0, 0], [.06, .45], [.2, .9], [1, .85]], thunder: .3 }
  ],
  alps: [
    { id: 'clear', name: 'Clear and cold', icon: 'sun', line: 'Clear and cold.', chance: 3, standard: true, snow: .1 },
    { id: 'snow', name: 'Snowfall', icon: 'snow', line: 'It is snowing. Fresh snow is a little more slippery.', chance: 2.4, snow: 1, cloud: 1, haze: .55, mu: .93 },
    { id: 'lowcloud', name: 'Low cloud', icon: 'mist', line: 'Low cloud today. You see less of the road ahead.', chance: 1.6, snow: .12, cloud: .8, haze: 1 }
  ],
  earth: [
    { id: 'clear', name: 'Sunny', icon: 'sun', line: 'Hot and clear.', chance: 2.4, standard: true },
    { id: 'evening', name: 'Late sun', icon: 'evening', line: 'Late sun. Long shadows show the dunes well.', chance: 2, gold: 1 },
    { id: 'sand', name: 'Blowing sand', icon: 'wind', line: 'Wind today. Blowing sand hides the ground at times.', chance: 1.6, sand: [[0, .55], [.25, .8], [.5, .5], [.75, .9], [1, .6]], haze: .6, cloud: .25, wind: 9 }
  ]
};
const PLAIN = { id: 'clear', name: 'Clear', icon: 'sun', line: '', chance: 1, standard: true };
const list = world => { const W = globalThis.G.WORLDS?.[world]; return W?.weathers?.length ? W.weathers : LIST[world] || [PLAIN]; };
const find = (world, id) => list(world).find(w => w.id === id) || null, standard = world => list(world).find(w => w.standard) || list(world)[0];

// ---------- the choice ----------
let forced = null;
const force = G.forceWeather = id => (forced = id || null);
// seen: how many races this player has started on the track. last: the weather of the one before. r: a random number 0..1.
function choose(def, { seen = 1, last = null, r = 0 } = {}) {
  const w = def.world, S = standard(w); if (forced && find(w, forced)) return forced; if (def.kind !== 'race' || ((w === 'circuit' || w === 'castelmira') && !seen)) return S.id;
  const l = list(w).filter(q => q.id !== last && q.chance > 0); if (!l.length) return S.id; let x = r * l.reduce((a, q) => a + q.chance, 0); for (const q of l) if ((x -= q.chance) < 0) return q.id; return l[l.length - 1].id;
}
// The same with a memory in this browser. A race started again gets new weather too.
const KEY = 'fastracing.weather';
const memory = () => { try { const m = JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}'); return m && typeof m === 'object' ? m : {}; } catch { return {}; } };
function next(def, r = Math.random()) {
  const m = memory(), o = m[def.world] || { n: 0, last: null }, was = def.kind === 'race' && !forced && shown.get(def.id), id = was || choose(def, { seen: o.n, last: o.last, r }); shown.clear();
  if (def.kind === 'race') { m[def.world] = { n: (o.n | 0) + 1, last: id }; try { globalThis.localStorage?.setItem(KEY, JSON.stringify(m)); } catch {} } return id;
}

// The start card shows the weather before the race begins: peek(def) decides it, next(def) uses what was shown.
const shown = new Map();
const peek = def => { if (def.kind !== 'race') return choose(def); let id = shown.get(def.id); if (!id || forced) { const o = memory()[def.world] || { n: 0 }; shown.set(def.id, id = choose(def, { seen: o.n, last: o.last, r: Math.random() })); } return id; };

// ---------- one race ----------
const LAP = 108, DT = 1;                                      // seconds a beginner needs for a lap at Fallowmere: the unit of "when" is laps times this
function curve(v, t0, T) { if (v == null) return () => 0; if (!Array.isArray(v)) return () => v; const p = v.map(([a, b]) => [(t0 + a) * T, b]); return t => { if (t <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (t < p[i][0]) return mix(p[i - 1][1], p[i][1], ease((t - p[i - 1][0]) / (p[i][0] - p[i - 1][0]))); return p[p.length - 1][1]; }; }
function plan(world, id, { seed = 1, laps = 2, lap = LAP } = {}) {
  const d = find(world, id) || standard(world), rng = G.rng((seed * 2654435761 + 977) >>> 0), T = max(1, laps) * lap, t0 = d.starts ? mix(d.starts[0], d.starts[1], rng()) : 0;
  const rain = curve(d.rain, t0, T), cloud = curve(d.cloud, t0, T), haze = curve(d.haze, t0, T), snow = curve(d.snow, t0, T), sand = curve(d.sand, t0, T), N = d.rain ? Math.ceil(T * 3 / DT) + 2 : 0;
  // Water on the road, second by second. est: rain of full strength soaks a dry road in about 45 s. Without rain it drains and dries; on the racing line the tyres throw the water out, so that it dries about three times as fast.
  const wet = new Float32Array(N), line = new Float32Array(N); let a = d.soaked || 0, b = a * .9;
  for (let i = 0; i < N; i++) { wet[i] = a; line[i] = b; const r = rain(i * DT), up = .034 * r, to = min(1, .35 + .75 * r); a += (up * max(0, to - a) * 1.6 - .0035 * (1 - r) * (a > .02 ? 1 : a * 50)) * DT; b += (up * max(0, to * .92 - b) * 1.6 - .0100 * (1 - r) ** 2 * (b > .02 ? 1 : b * 50)) * DT; a = clamp(a, 0, 1); b = clamp(b, 0, a); }
  const read = (A, t) => { if (!N) return 0; const f = clamp(t / DT, 0, N - 1.001), i = floor(f); return A[i] + (A[i + 1] - A[i]) * (f - i); };
  const storm = d.thunder && rng() < d.thunder, bolts = []; if (storm) for (let t = 14 + 40 * rng(), n = 0; n < 6 && t < T * 2; n++, t += 45 + 90 * rng()) if (rain(t) > .5) bolts.push({ t, far: .3 + .7 * rng(), side: rng() * 2 - 1 });
  const P = { world, id: d.id, name: d.name, icon: d.icon, line: d.line, def: d, seed, standard: d === standard(world), bolts, mu: d.mu || 1, wind: d.wind || 0, starts: null, stops: null,
    at(t, o = {}) { t = max(0, t); o.t = t; o.rain = rain(t); o.wet = read(wet, t); o.line = read(line, t); o.cloud = cloud(t); o.haze = haze(t); o.snow = snow(t); o.sand = sand(t); o.gold = d.gold || 0; o.shine = max(d.shine || 0, min(1, o.wet * 1.25)); return o; } };
  if (d.rain) { if (!d.soaked) P.starts = t0 * T; else if (d.starts) P.stops = t0 * T; let w = 0; for (let i = 0; i < N; i++) w = max(w, line[i]); P.wettest = w; } else P.wettest = 0;
  P.dry = !d.rain; return P;
}

// ---------- water and grip ----------
// Share of the dry grip of a tyre on asphalt with this much water, 0 dry .. 1 soaked. Set from published lap times: a race in full rain is about 18% slower than a dry one
// (Spa pole laps 2020 and 2021), and a slick gives up against a tyre with grooves once laps are 10 to 12% slower (Pirelli). Lap time goes about with the square root of grip.
const TREAD = { slick: w => 1 - .80 * w + .32 * w * w, wet: w => .865 - .165 * w, knob: w => 1 - .24 * w };
// Floating on water, on purpose only a mild loss. est: slicks begin at about 40 m/s, grooves (85 litres a second for each tyre at 300 km/h) at about 72 m/s
const FLOAT = { slick: [40, .16], wet: [72, .10], knob: [30, .10] };
const kind = c => c === 'wet' ? 'wet' : c === 'knob' ? 'knob' : 'slick';
function grip(compound, w, v = 0) { if (!(w > 0) && compound !== 'wet') return 1; const k = kind(compound), [from, most] = FLOAT[k]; return TREAD[k](min(w, 1)) * (1 - most * clamp((v - from) / 45, 0, 1) * clamp((w - .35) / .6, 0, 1.4)); }
// Lap time on this much water, 1 = a dry lap on slicks (measured with the computer driver). best(plan, t, laps, lap): the tyre that is quicker over the next laps.
const cost = (c, w) => c === 'wet' ? 1.08 + .11 * w + .05 * max(0, 1 - 6 * w) : 1 + .56 * w;
function gain(P, t, laps, lap = LAP) { if (P.dry) return -1; let g = 0, o = {}; const n = max(1, Math.round(laps * 4)); for (let i = 0; i < n; i++) { const w = P.at(t + (i + .5) / n * laps * lap, o).line; g += (cost('slick', w) - cost('wet', w)) / n; } return g * laps * lap; }      // seconds that wet tyres save
// Puddles lie at fixed places: the same smooth random field here and in the shaders (whole numbers below 2^24, so both agree to the bit).
const perm = x => { x = ((x % 289) + 289) % 289; return ((34 * x + 1) * x) % 289; }, cell = (x, z) => perm(perm(x) + z) / 289;
function puddle(x, z, w) { if (w < .3) return 0; x /= 7; z /= 7; const i = floor(x), j = floor(z), u = ease(x - i), v = ease(z - j), n = mix(mix(cell(i, j), cell(i + 1, j), u), mix(cell(i, j + 1), cell(i + 1, j + 1), u), v), e = 1.02 - .26 * w; return ease((n - e) / .09); }
const PUDDLE = `float wPerm(float x){ x=mod(x,289.); return mod((34.*x+1.)*x,289.); }
float wCell(vec2 p){ return wPerm(wPerm(p.x)+p.y)/289.; }
float wNoise(vec2 q){ vec2 i=floor(q), f=q-i; f=f*f*(3.-2.*f); return mix(mix(wCell(i),wCell(i+vec2(1.,0.)),f.x),mix(wCell(i+vec2(0.,1.)),wCell(i+vec2(1.,1.)),f.x),f.y); }
float wPuddle(vec2 p, float w){ float e=1.02-.26*w; return w<.3?0.:smoothstep(e,e+.09,wNoise(p/7.)); }`;
// Water at a place on a track: wx state, lat metres from the middle, off the racing line there, x, z. roof 1 = under cover (a tunnel).
function water(wx, d, x, z, roof = 0) { if (!wx || wx.wet <= 0) return 0; const q = d / 1.9, w = wx.wet + (wx.line - wx.wet) * exp(-q * q); return roof >= 1 ? 0 : (w + .55 * puddle(x, z, wx.wet)) * (1 - roof); }

G.Weather = { LIST, list, find, standard, choose, next, peek, plan, force, get forced() { return forced; }, grip, cost, gain, puddle, water, PUDDLE, TREAD, LAP, KEY };
try { const q = new URLSearchParams(globalThis.location?.search || '').get('weather'); if (q) force(q); } catch {}
}
