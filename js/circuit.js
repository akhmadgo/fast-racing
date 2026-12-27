// The asphalt circuit "Fallowmere": an invented track in invented hills. The first half is pure (no THREE, no DOM): centre line, heights,
// surfaces, walls, pit lane, grid. The second half (G.drawCircuit) draws it. Load after worlds.js and before terrain.js and events.js.
//
// Everything is described along the centre line: s = metres from the start line, d = metres to the right of the centre line, and
// e = metres outside the road edge (e = |d| - half width). Physics and the road shader use the same rules, so what you see is what the tyres feel.
// x east, z south. The lap runs clockwise. Side 0 = left of travel, side 1 = right.
{ globalThis.G ??= {};
const { abs, min, max, hypot, floor, round, sqrt, exp, sin, cos, atan2, sign, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const step = (a, b, v) => { const t = clamp((v - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, step5 = t => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const N = 1536, S = 2, HALF = N * S / 2;

// ---------- the design ----------
// Corner points of the lap: x, z, corner radius, height, room to the wall on the outside, name. The straight between 0 and 1 holds the start line.
const V = [
  { x: 690, z: 470, r: 80, h: 1, off: 24, name: 'Mill Bend' },           // last corner, on to the main straight
  { x: -770, z: 470, r: 21, h: 2, off: 54, name: 'Lantern Hairpin' },    // heavy braking: first overtaking place
  { x: -330, z: 300, r: 85, h: 5, off: 30, name: 'Fern Sweep' },
  { x: -560, z: 60, r: 80, h: 23, off: 34, name: 'Beacon' },             // uphill, the exit is hidden behind the crest
  { x: -375, z: -120, r: 150, h: 20, off: 28, name: 'Ribbon 1' },      // fast S section
  { x: -385, z: -300, r: 140, h: 21, off: 32, name: 'Ribbon 2' },
  { x: -170, z: -390, r: 140, h: 18, off: 28, name: 'Ribbon 3' },
  { x: -70, z: -530, r: 130, h: 19, off: 36, name: 'Ribbon 4' },
  { x: 640, z: -480, r: 30, h: 9, off: 30, name: 'Tollgate 1' },         // chicane after the back straight: second overtaking place
  { x: 670, z: -433, r: 30, h: 8.5, off: 18, name: 'Tollgate 2' },
  { x: 815, z: -410, r: 58, h: 6, off: 34, name: 'Harrow 1' },           // double right
  { x: 770, z: -190, r: 70, h: 3, off: 32, name: 'Harrow 2' },
  { x: 400, z: -60, r: 60, h: 12, off: 30, name: 'Quarry' },
  { x: 470, z: 170, r: 80, h: 9.5, off: 24, name: 'Orchard' },
  { x: 800, z: 230, r: 70, h: 3.5, off: 34, name: 'Weir' }];
const VIA = [[1.5, 2.5], [2.6, 11.5], [3.35, 22.8], [7.5, 12.5], [11.5, 6.5], [0.5, .6]];   // more heights, between corner points
const START_X = 230, GRID = 12, KERB = 1.5, KERB_H = .05, NEAR = 92, EDGE = 2;     // EDGE: the road mesh reaches this far behind the walls
const PIT = { from: -372, out: -232, a: -212, b: 32, back: 58, to: 205, d: 21.25, w: 7.75, lane: 2.75, speed: 80 / 3.6, wall: 4.8, box0: -170, gap: 15 };   // s values; from/to: leaves and joins the road

// ---------- hills ----------
const h3 = (a, b, k) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(k, 2147483629); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const vn = (x, z, k) => { const i = floor(x), j = floor(z), u = x - i, v = z - j, a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10); return mix(mix(h3(i, j, k), h3(i + 1, j, k), a), mix(h3(i, j + 1, k), h3(i + 1, j + 1, k), a), b) - .5; };
const hills = (x, z) => { const r = hypot(x - 60, z), far = step(900, 6500, r); return 7 + 20 * vn(x / 620 + 3.3, z / 620 + 8.1, 1) + 9 * vn(x / 260, z / 260, 2) + step(850, 1900, r) * (26 + 46 * vn(x / 900, z / 900, 3)) + far * (120 + 330 * vn(x / 3600 + .4, z / 3600, 4) + 90 * vn(x / 1100, z / 1100, 5)); };
const wood = (x, z) => vn(x / 210 + 9, z / 210, 7) + .55 * vn(x / 70, z / 70 + 4, 8);                // above about 0.14: trees

// Lays out one circuit from its design. Every circuit made in code uses this: Fallowmere here, the street circuit in js/harbour.js.
// d: V, VIA, START_X, GRID, PIT, hills(x, z), and, where a circuit differs from Fallowmere: HW(s, k), W(s, side, k), wall(side, s, room, k) with wallH, face and wallStep, rest (the surface beside the road), carve(H, D, k).
const lay = d => { const { V, VIA, START_X, GRID, PIT, hills } = d;
const smooth = (a, sig) => {                                        // Gaussian on a closed list, metre spacing
  const n = a.length, R = Math.ceil(sig * 3), w = [], q = new Float64Array(n + 2 * R), o = new Float64Array(n); let t = 0; for (let k = -R; k <= R; k++) { const v = exp(-k * k / (2 * sig * sig)); w.push(v); t += v; }
  for (let i = 0; i < q.length; i++) q[i] = a[(i - R + n) % n]; for (let i = 0; i < n; i++) { let v = 0; for (let k = 0; k <= 2 * R; k++) v += w[k] * q[i + k]; o[i] = v / t; } return o; };

// Centre line: arcs between straights, resampled every metre and smoothed so that the steering angle grows gradually.
const T = (() => {
  const n = V.length, raw = [], mark = [];
  for (let i = 0; i < n; i++) { const a = V[(i - 1 + n) % n], b = V[i], c = V[(i + 1) % n], l1 = hypot(b.x - a.x, b.z - a.z), l2 = hypot(c.x - b.x, c.z - b.z), ux = (b.x - a.x) / l1, uz = (b.z - a.z) / l1, vx = (c.x - b.x) / l2, vz = (c.z - b.z) / l2;
    const an = atan2(ux * vz - uz * vx, ux * vx + uz * vz), t = b.r * Math.tan(abs(an) / 2), sg = sign(an), px = b.x - ux * t, pz = b.z - uz * t, nx = -uz * sg, nz = ux * sg, m = max(8, Math.ceil(abs(an) * b.r / 2)), m0 = raw.length;
    for (let k = 0; k <= m; k++) { const q = abs(an) * k / m, C = 1 - cos(q), Z = sin(q); raw.push([px + nx * b.r * C + ux * b.r * Z, pz + nz * b.r * C + uz * b.r * Z]); }
    mark.push({ a: m0, b: raw.length - 1, turn: sg, angle: abs(an) }); }
  const cum = [0]; for (let i = 1; i <= raw.length; i++) { const p = raw[i - 1], q = raw[i % raw.length]; cum.push(cum[i - 1] + hypot(q[0] - p[0], q[1] - p[1])); }
  const L0 = cum[raw.length], M = round(L0), X0 = new Float64Array(M), Z0 = new Float64Array(M), at0 = cum[mark[0].b] + (raw[mark[0].b][0] - START_X);   // where the start line falls
  const sample = (M, L, get, cu) => { let j = 0; for (let i = 0; i < M; i++) { const s = L * i / M; while (cu[j + 1] <= s) j++; get(i, j, (s - cu[j]) / (cu[j + 1] - cu[j])); } };
  sample(M, L0, (i, j, f) => { const p = raw[j], q = raw[(j + 1) % raw.length]; X0[i] = mix(p[0], q[0], f); Z0[i] = mix(p[1], q[1], f); }, cum);
  const Xs = smooth(X0, 8), Zs = smooth(Z0, 8), k0 = round(at0 / L0 * M), X1 = Xs.map((_, i) => Xs[(i + k0) % M]), Z1 = Zs.map((_, i) => Zs[(i + k0) % M]), c1 = [0];
  for (let i = 1; i <= M; i++) c1.push(c1[i - 1] + hypot(X1[i % M] - X1[i - 1], Z1[i % M] - Z1[i - 1]));
  const L = c1[M], n1 = round(L), ds = L / n1, X = new Float64Array(n1), Z = new Float64Array(n1); sample(n1, L, (i, j, f) => { const q = (j + 1) % M; X[i] = mix(X1[j], X1[q], f); Z[i] = mix(Z1[j], Z1[q], f); }, c1);
  const ix = i => ((i % n1) + n1) % n1, TX = new Float64Array(n1), TZ = new Float64Array(n1), K = new Float64Array(n1);
  for (let i = 0; i < n1; i++) { const x = X[ix(i + 1)] - X[ix(i - 1)], z = Z[ix(i + 1)] - Z[ix(i - 1)], l = hypot(x, z); TX[i] = x / l; TZ[i] = z / l; }
  for (let i = 0; i < n1; i++) { const a = ix(i - 1), b = ix(i + 1); K[i] = (TX[a] * TZ[b] - TZ[a] * TX[b]) / (2 * ds); }                     // positive: bends right
  const back = q => ((cum[q] - at0) / L0 * L + L) % L, corners = mark.map((m, i) => ({ name: V[i].name, s0: back(m.a), s1: back(m.b), side: m.turn > 0 ? 1 : 0, r: V[i].r, h: V[i].h, off: V[i].off, angle: m.angle }));   // side: the inside
  return { n: n1, L, ds, ix, X, Z, TX, TZ, K, corners };
})();
const C = T.corners, near = (s, a) => { const q = s - a; return q - T.L * round(q / T.L); }, len = c => (c.s1 - c.s0 + T.L) % T.L, mid = c => (c.s0 + len(c) / 2) % T.L;
const fill = f => { const a = new Float64Array(T.n); for (let i = 0; i < T.n; i++) a[i] = f(i * T.ds, i); return a; };
const win = (s, a, b, ra, rb = ra) => { const h = ((b - a) % T.L + T.L) % T.L / 2, q = near(s, a + h); return q < -h ? ra ? step(-h - ra, -h, q) : 0 : q > h ? rb ? 1 - step(h, h + rb, q) : 0 : 1; };   // 1 from a to b, with soft ends

// Heights, banking, widths and what lies beside the road, one value a metre.
const P = (() => {
  const knots = [...C.map(c => [mid(c), c.h]), ...VIA.map(([q, h]) => { const a = mid(C[floor(q)]), b = mid(C[(floor(q) + 1) % C.length]); return [(a + (q % 1) * ((b - a + T.L) % T.L)) % T.L, h]; })].sort((a, b) => a[0] - b[0]);
  const Y = smooth(fill(s => { let j = knots.findIndex(k => k[0] > s); if (j < 0) j = 0; const a = knots[(j - 1 + knots.length) % knots.length], b = knots[j], l = (b[0] - a[0] + T.L) % T.L; return mix(a[1], b[1], ((s - a[0] + T.L) % T.L) / l); }), 38);
  const B = smooth(fill((s, i) => .058 * Math.tanh(T.K[i] * 110) * (abs(T.K[i]) > 1 / 40 ? .35 : 1)), 9);                                        // cross slope, positive: falls to the right
  const kit = { win, near, C, T }, HW = smooth(fill(d.HW ? s => d.HW(s, kit) : s => 6.5 + max(win(s, C[0].s1, C[1].s0, 40), .5 * win(s, C[1].s0, C[1].s1, 60)) - .3 * win(s, C[8].s0, C[9].s1, 40)), 12);
  const KA = [0, 1].map(q => smooth(fill(s => { let v = 0; for (const c of C) { const l = len(c); v = max(v, q === c.side ? win(s, c.s0 + l * .12, c.s1 - l * .06, 0) : max(win(s, c.s1 - min(14, l * .2), c.s1 + 42, 0), win(s, c.s0 - 34, c.s0 + 6, 0))); } return v; }), 2));
  kit.HW = HW; const W = [0, 1].map(q => smooth(fill(d.W ? s => d.W(s, q, kit) : s => { let v = q ? 7 : 8; for (const c of C) if (q !== c.side) v = max(v, mix(7, c.off, win(s, c.s0 - 34, c.s1 + 42, 46, 60))); return v; }), d.W ? .7 : 14));
  // the pit lane runs beside the main straight on the right
  const PD = fill(s => { const q = near(s, 0); return q < (PIT.a + PIT.b) / 2 ? mix(4.4, PIT.d, step5((q - PIT.from) / (PIT.out - PIT.from))) : mix(4.4, PIT.d, step5((PIT.to - q) / (PIT.to - PIT.back))); });
  const PW = fill(s => { const q = near(s, 0); return q < PIT.from || q > PIT.to ? 0 : mix(PIT.lane, PIT.w, min(step(PIT.out, PIT.a, q), 1 - step(PIT.b, PIT.back, q))); });
  for (let i = 0; i < T.n; i++) if (PW[i]) W[1][i] = max(W[1][i], PD[i] + PW[i] + mix(2.6, 1.2, step(PIT.lane, PIT.w, PW[i])) - HW[i]);
  { const w = smooth(W[1], 3); for (let i = 0; i < T.n; i++) W[1][i] = max(w[i], PW[i] ? PD[i] + PW[i] + 1.1 - HW[i] : 0); }
  // free room to each side before another part of the lap, or the centre of a tight corner, is as close
  const room = [0, 1].map(q => { const sd = q ? 1 : -1, a = fill((s, i) => { let v = 150; const x = T.X[i], z = T.Z[i], nx = -T.TZ[i] * sd, nz = T.TX[i] * sd; for (let j = i % 3; j < T.n; j += 3) { const dx = T.X[j] - x, dz = T.Z[j] - z, b = dx * nx + dz * nz; if (b > .5) { const R = (dx * dx + dz * dz) / (2 * b); if (R < v) v = R; } } return v; });
    const m = a.map((_, i) => { let v = 1e9; for (let k = -24; k <= 24; k++) v = min(v, a[T.ix(i + k)]); return v; }); return smooth(m, 11); });
  for (const q of [0, 1]) for (let i = 0; i < T.n; i++) W[q][i] = min(W[q][i], room[q][i] * .8 - HW[i]);
  const RO = [0, 1].map(q => fill(d.W ? () => 0 : (s, i) => { let v = 0; for (const c of C) if (q !== c.side) v = max(v, (c.r < 40 ? 16 : 11) * win(s, c.s0 - 40, c.s1 + 45, 20, 30)); return max(0, min(v, W[q][i] - 6)); }));                 // asphalt run-off beyond the kerb: room for a beginner's mistake
  const GA = [0, 1].map(q => fill((s, i) => KERB + RO[q][i] + 1.2)), GB = [0, 1].map(q => { const g = fill((s, i) => { const v = W[q][i] - 2.6 - GA[q][i]; return v > 6 && !(q && PW[i]) ? v : -1.5; }), t = smooth(g, 5); return fill(d.W ? (s, i) => GA[q][i] - 1 : (s, i) => GA[q][i] + min(t[i], max(-1, W[q][i] - 2.4 - GA[q][i]))); });   // gravel from, to
  const E0 = [0, 1].map(q => fill(d.W ? (s, i) => W[q][i] + EDGE : (s, i) => min(q ? mix(4 + W[q][i] * .3, 42, win(s, T.L + PIT.from, PIT.to, 120)) : 5 + W[q][i] * .25, room[q][i] * .5 - HW[i] + 2)));                                       // the road plane reaches this far, then it blends into the hills
  const E1 = [0, 1].map(q => fill((s, i) => d.W ? E0[q][i] + 14 : min(E0[q][i] + 30, room[q][i] * .88 - HW[i])));
  return { Y, B, HW, KA, W, PD, PW, RO, GA, GB, E0, E1, room };
})();
const lerpAt = (a, s) => { const q = ((s / T.ds) % T.n + T.n) % T.n, i = floor(q) % T.n; return mix(a[i], a[(i + 1) % T.n], q - floor(q)); };
const place = (s, d) => { const x = lerpAt(T.X, s), z = lerpAt(T.Z, s); let tx = lerpAt(T.TX, s), tz = lerpAt(T.TZ, s); const l = hypot(tx, tz); tx /= l; tz /= l; return { x: x - tz * d, z: z + tx * d, yaw: atan2(-tx, -tz), tx, tz }; };

// ---------- walls ----------
// Two closed rings, one each side, and the pit wall. A corner's outside gets tyres, the pit side concrete, the rest guard rail.
const WALLS = (() => {
  const out = [], kind = d.wall ? (q, s, i) => d.wall(q, s, P.W[q][i], { near, win, C }) : (q, s, i) => { const n = near(s, 0); if (n > -330 && n < 190 && (q || n > -260)) return 'concrete'; for (const c of C) if (q !== c.side && win(s, c.s0 + 2, c.s1 + 14, 0) === 1 && P.W[q][i] > 15) return 'tyres'; return 'rail'; };
  // face: how far the drawn wall stands out from its line towards the road (rail with its boards, foot of the concrete, tyre stacks); crash.js stops cars there
  const h = d.wallH || { tyres: 1.05, rail: .95, concrete: 1.05 }, face = d.face || { tyres: .17, rail: .13, concrete: .29 }, rings = [0, 1].map(q => { const l = []; for (let i = 0; i < T.n - 2; i += d.wallStep || 4) { const w = (P.HW[i] + P.W[q][i]) * (q ? 1 : -1); l.push({ x: T.X[i] - T.TZ[i] * w, z: T.Z[i] + T.TX[i] * w, s: i * T.ds, kind: kind(q, i * T.ds, i) }); } return l; });
  rings.forEach((l, q) => l.forEach((a, i) => { const b = l[(i + 1) % l.length]; out.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, h: h[a.kind], face: face[a.kind], kind: a.kind, side: q, s: a.s }); }));
  const a = PIT.out + 6, b = PIT.back + 4, m = round((b - a) / 5), pw = lerpAt(P.HW, 0) + PIT.wall, p = []; for (let i = 0; i <= m; i++) p.push({ ...place(a + (b - a) * i / m, pw), s: a + (b - a) * i / m, kind: 'concrete' });
  for (let i = 0; i < m; i++) out.push({ x1: p[i].x, z1: p[i].z, x2: p[i + 1].x, z2: p[i + 1].z, h: 1.05, face: .36, kind: 'concrete', side: 2, s: p[i].s });
  return { list: out, rings, pit: p };
})();

const track = (() => {
  const pts = [], hw = [], m = round(T.L / 3); for (let i = 0; i < m; i++) { const s = T.L * i / m, p = place(s, 0); pts.push([p.x, p.z]); hw.push(lerpAt(P.HW, s)); }
  const kerbs = []; for (const q of [0, 1]) { const a = P.KA[q], first = a.findIndex(v => v < .5); let from = -1; for (let k = 0; k <= T.n; k++) { const i = (first + k) % T.n; if (a[i] >= .5 && from < 0) from = i; else if (a[i] < .5 && from >= 0) { kerbs.push({ s0: from * T.ds, s1: i * T.ds, side: q ? 1 : -1, w: KERB, h: KERB_H }); from = -1; } } }
  const pit = { pts: [], speed: PIT.speed, boxes: [], entryS: T.L + PIT.from, exitS: PIT.to, limitS: [T.L + PIT.out, PIT.back] }; for (let s = PIT.from; s <= PIT.to; s += 4) { const p = place(s, mix(lerpAt(P.PD, s), PIT.d - 3.4, min(step(PIT.out, PIT.a + 10, s), 1 - step(PIT.b - 10, PIT.back, s)))); pit.pts.push([p.x, p.z]); }
  for (let i = 0; i < GRID; i++) { const p = place(PIT.box0 + (GRID - 1 - i) * PIT.gap, PIT.d + 3.9); pit.boxes.push({ x: p.x, z: p.z, yaw: p.yaw }); }                       // box 0 is the one nearest the exit
  const grid = []; for (let i = 0; i < GRID; i++) { const p = place(-6 - i * 8, i % 2 ? 3.3 : -3.3); grid.push({ x: p.x, z: p.z, yaw: p.yaw }); }
  return { pts, hw, closed: true, L: T.L, kerbs, pit, grid, corners: C.map(c => ({ name: c.name, s: mid(c), s0: c.s0, s1: c.s1, side: c.side ? 1 : -1, r: c.r })) };
})();
// Points for G.EVENTS: closer together in tight corners, so the race course follows the painted road within centimetres.
const points = (() => { const o = []; let s = 0; while (s < T.L - 5) { const p = place(s, 0); o.push([round(p.x * 1000) / 1000, round(p.z * 1000) / 1000]); s += clamp(.2 / (max(abs(lerpAt(T.K, s)), abs(lerpAt(T.K, s + 10)), abs(lerpAt(T.K, s + 20))) + .012), 5, 16); } return o; })();


function build() {
  const n = N * N, H = new Float32Array(n), near16 = new Int16Array(n).fill(-1), dist = new Float32Array(n).fill(NEAR * NEAR);
  // 1. which metre of the lap is closest to every map point near the track
  const R = Math.ceil(NEAR / S), gx = x => x / S + N / 2 - .5;
  for (let i = 0; i < T.n; i += 3) { const x = gx(T.X[i]), z = gx(T.Z[i]), a = max(0, floor(x) - R), b = min(N - 1, floor(x) + R), c = max(0, floor(z) - R), d = min(N - 1, floor(z) + R);
    for (let k = c; k <= d; k++) { const dz = (k - z) * S, z2 = dz * dz; for (let j = a, q = k * N + a; j <= b; j++, q++) { const dx = (j - x) * S, w = dx * dx + z2; if (w < dist[q]) { dist[q] = w; near16[q] = i; } } } }
  // 2. hills on a 16 m grid, pulled to the road heights near the track, then drawn as one smooth surface (cubic B-spline)
  const G0 = 16, M = N * S / G0 + 4, A = new Float32Array(M * M), at = j => (j - 1.5) * G0 - HALF, road = []; for (let s = 0; s < T.L; s += 14) { const p = place(s, 0); road.push([p.x, p.z, lerpAt(P.Y, s) - hills(p.x, p.z)]); }
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = at(i), z = at(j); let w = 1.6e-9, v = 0; for (const p of road) { const a = x - p[0], b = z - p[1], q = a * a + b * b; if (q > 2.5e5) continue; const u = 1 / ((q + 500) * (q + 500)); w += u; v += u * p[2]; } A[j * M + i] = hills(x, z) + v / w; }
  const B3 = new Float32Array(N * M), bw = [], bi = []; for (let i = 0; i < N; i++) { const q = ((i - N / 2 + .5) * S + HALF) / G0 + 1.5, a = floor(q), f = q - a; bi.push(a - 1); bw.push([(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6]); }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const w = bw[i], a = j * M + bi[i]; B3[j * N + i] = w[0] * A[a] + w[1] * A[a + 1] + w[2] * A[a + 2] + w[3] * A[a + 3]; }
  for (let j = 0; j < N; j++) { const w = bw[j], a = bi[j] * N; for (let i = 0; i < N; i++) H[j * N + i] = w[0] * B3[a + i] + w[1] * B3[a + N + i] + w[2] * B3[a + 2 * N + i] + w[3] * B3[a + 3 * N + i]; }
  // 3. the road plane and its shoulders. D is what gets drawn: under the road mesh it sinks out of sight
  const D = H.slice();
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { if (near16[k] < 0) continue; locate((i - N / 2 + .5) * S, (j - N / 2 + .5) * S, near16[k]); const hw = at2(P.HW), q = pd < 0 ? 0 : 1, out = abs(pd) - hw, a = at2(P.E0[q]), b = at2(P.E1[q]);
    if (out < b) { const h = at2(P.Y) - at2(P.B) * pd; H[k] = out <= a ? h : mix(h, H[k], step5((out - a) / (b - a))); } const e = at2(P.W[q]) + EDGE - out; D[k] = e > 3 ? H[k] - 1.2 * step(3, 8, e) - .12 : H[k]; }
  d.carve?.(H, D, (x, z, k) => { if (near16[k] < 0) return 99; locate(x, z, near16[k]); return abs(pd) - at2(P.HW) - at2(P.W[pd < 0 ? 0 : 1]) - EDGE; });      // metres beyond the drawn road, 99 far from it
  const NF = 512, SF = 60, HF = new Float32Array(NF * NF); for (let j = 0; j < NF; j++) for (let i = 0; i < NF; i++) HF[j * NF + i] = hills((i - NF / 2 + .5) * SF, (j - NF / 2 + .5) * SF);
  return { H, D, HF, near16, A, M, G0, soft: new Uint8Array(n) };
}

// Position along and across the track. Results go to pi (station), pf (part of the metre to the next one) and pd (metres right of the centre line).
let pi = 0, pf = 0, pd = 0;
const { X, Z, TX, TZ, K, n: TN, ds: DSM } = T;
const jump = (a, x, z, i) => { const m = 1 - K[i] * ((z - Z[i]) * TX[i] - (x - X[i]) * TZ[i]); a = a / (m > .25 ? m : .25) | 0; return a < 1 ? 1 : a > 90 ? 90 : a; };   // metres to walk along the line: fewer on the outside of a bend, more on the inside
function locate(x, z, guess) {
  let i = guess, f = 0;
  for (let it = 0; it < 14; it++) {                                 // walk to the metre whose two end lines enclose the point
    const j = i + 1 === TN ? 0 : i + 1, a = (x - X[i]) * TX[i] + (z - Z[i]) * TZ[i], b = (x - X[j]) * TX[j] + (z - Z[j]) * TZ[j];
    if (a < 0) { i -= jump(-a, x, z, i); if (i < 0) i += TN; f = 0; continue; } if (b >= 0) { i += jump(b, x, z, j); if (i >= TN) i -= TN; f = 0; continue; }
    // between the end lines: the foot point on evenly turning normals, by Newton's method
    f = a / (a - b); const ex = X[j] - X[i], ez = Z[j] - Z[i], tx = TX[j] - TX[i], tz = TZ[j] - TZ[i], rx = x - X[i], rz = z - Z[i];
    for (let k = 0; k < 2; k++) { const ux = rx - ex * f, uz = rz - ez * f, vx = TX[i] + tx * f, vz = TZ[i] + tz * f; f -= (ux * vx + uz * vz) / (ux * tx + uz * tz - ex * vx - ez * vz); }
    f = f < 0 ? 0 : f > 1 ? 1 : f; break;
  }
  const j = i + 1 === TN ? 0 : i + 1, vx = TX[i] + (TX[j] - TX[i]) * f, vz = TZ[i] + (TZ[j] - TZ[i]) * f, l = 1 / sqrt(vx * vx + vz * vz), ux = x - X[i] - (X[j] - X[i]) * f, uz = z - Z[i] - (Z[j] - Z[i]) * f;
  pi = i; pf = f; pd = (uz * vx - ux * vz) * l + (K[i] + (K[j] - K[i]) * f) * f * (1 - f) * .5 * DSM * DSM;   // last term: the arc bulges out of its chord
}
const at2 = a => { const j = pi + 1 === TN ? 0 : pi + 1, v = a[pi]; return v + (a[j] - v) * pf; };
const kerbShape = u => { const q = sin(PI * u / KERB); return KERB_H * q * q; };

// The wrapper around the plain world: exact road heights, surfaces with a kind, walls.
function finish(w) {
  const { near16, D, A, M, G0 } = w.extra, base = w.ground; delete w.extra;
  const guess = (x, z) => { const i = floor(x / S + N / 2), j = floor(z / S + N / 2); return i < 0 || j < 0 || i >= N || j >= N ? -1 : near16[j * N + i]; };
  const smoothHills = (x, z) => { const u = (x + HALF) / G0 + 1.5, v = (z + HALF) / G0 + 1.5, a = floor(u), b = floor(v), f = u - a, g = v - b, f2 = f * f, f3 = f2 * f, e = 1 - f, w0 = e * e * e / 6, w1 = (3 * f3 - 6 * f2 + 4) / 6, w2 = (-3 * f3 + 3 * f2 + 3 * f + 1) / 6, w3 = f3 / 6, row = k => A[k] * w0 + A[k + 1] * w1 + A[k + 2] * w2 + A[k + 3] * w3, k = (b - 1) * M + a - 1, g2 = g * g, g3 = g2 * g, h = 1 - g;
    return row(k) * h * h * h / 6 + row(k + M) * (3 * g3 - 6 * g2 + 4) / 6 + row(k + 2 * M) * (-3 * g3 + 3 * g2 + 3 * g + 1) / 6 + row(k + 3 * M) * g3 / 6; };
  // Between the walls the height comes from the formulas, not from the 2 m map: road plane, kerbs, then a soft blend into the hills.
  const ground = (x, z) => {
    const g = guess(x, z); if (!(g >= 0)) return base(x, z); locate(x, z, g); const q = pd < 0 ? 0 : 1, e = abs(pd) - at2(P.HW); let h = at2(P.Y) - at2(P.B) * pd; if (e < 0) return h;
    if (e < KERB) return h + kerbShape(e) * at2(P.KA[q]); const a = at2(P.E0[q]), W = at2(P.W[q]); if (e >= W + EDGE) return base(x, z);
    if (e > a) { const b = at2(P.E1[q]), t = e >= b ? 1 : step5((e - a) / (b - a)); if (t) h += (smoothHills(x, z) - h) * t; }
    if (e > W) { const t = (e - W) / EDGE; h += (base(x, z) - h) * t * t * (3 - 2 * t); } return h; };
  const normal = (x, z) => { const e = .25, a = (ground(x - e, z) - ground(x + e, z)) / (2 * e), c = (ground(x, z - e) - ground(x, z + e)) / (2 * e), m = 1 / hypot(a, 1, c); return [a * m, m, c * m]; };
  const surface = (x, z) => {
    const g = guess(x, z); if (!(g >= 0)) return SURF.grass; locate(x, z, g); const q = pd < 0 ? 0 : 1, e = abs(pd) - at2(P.HW); if (e <= 0) return SURF.asphalt;
    if (q && e < 30) { const w = at2(P.PW); if (w && abs(pd - at2(P.PD)) < w) return SURF.pit; }
    if (e < KERB && at2(P.KA[q]) > .5) return SURF.kerb; const ro = at2(P.RO[q]); if (ro > .3 && e < KERB + ro) return SURF.asphalt; if (e > at2(P.GA[q]) && e < at2(P.GB[q])) return SURF.gravel; return d.rest || SURF.grass; };
  // walls by 16 m squares; each square also lists what lies within 8 m of it
  const CELL = 16, map = new Map(), key = (a, b) => (a + 200) * 4096 + b + 200, none = [];
  WALLS.list.forEach(l => { for (let a = floor((min(l.x1, l.x2) - 8) / CELL); a <= floor((max(l.x1, l.x2) + 8) / CELL); a++) for (let b = floor((min(l.z1, l.z2) - 8) / CELL); b <= floor((max(l.z1, l.z2) + 8) / CELL); b++) { const k = key(a, b); if (!map.has(k)) map.set(k, []); map.get(k).push(l); } });
  const gap2 = (l, x, z) => { const dx = l.x2 - l.x1, dz = l.z2 - l.z1, t = clamp(((x - l.x1) * dx + (z - l.z1) * dz) / (dx * dx + dz * dz), 0, 1), a = l.x1 + dx * t - x, b = l.z1 + dz * t - z; return a * a + b * b; };
  const walls = (x, z, r = 3) => {
    if (r > 8) return WALLS.list.filter(q => gap2(q, x, z) <= r * r);
    const l = map.get(key(floor(x / CELL), floor(z / CELL))); if (!l) return none; let o = none; for (const q of l) if (gap2(q, x, z) <= r * r) o === none ? o = [q] : o.push(q); return o; };
  // where a point is on the lap: s along, d to the right; null far from the track
  const where = (x, z) => { const g = guess(x, z); if (!(g >= 0)) return null; locate(x, z, g); return { s: (pi + pf) * DSM, d: pd, hw: at2(P.HW) }; };
  track.reach = (x, z) => { const q = where(x, z), k = q ? q.s : 0; return lerpAt(P.HW, k) + max(lerpAt(P.W[0], k), lerpAt(P.W[1], k)); };                    // centre line to the farther wall: every car that stays inside the walls passes the gate
  return Object.assign(w, { ground, normal, surface, walls, where, track, D, rocks: () => [] });
}
// Reference numbers, all estimates. mu 1 on asphalt is for an ordinary good tyre; a racing slick multiplies it. Roll 0.012: usual for car tyres on asphalt.
const SURF = { asphalt: { mu: 1, roll: .012, soft: 0, kind: 'asphalt' }, kerb: { mu: .9, roll: .016, soft: 0, kind: 'kerb' }, pit: { mu: .98, roll: .012, soft: 0, kind: 'pit' }, grass: { mu: .5, roll: .06, soft: .25, kind: 'grass' }, gravel: { mu: .45, roll: .22, soft: .9, kind: 'gravel' } };
return { points, track, T, P, C, V, WALLS, PIT, KERB, KERB_H, EDGE, GRID, place, at: lerpAt, near, win, mid, kerbShape, HALF, step, mix, h3, vn, build, finish }; };
G.layCircuit = lay; const lap = lay({ V, VIA, START_X, GRID, PIT, hills });
const rho = 101325 * .0289652 / (8.314462618 * 288.15);
G.WORLDS ??= {};
G.WORLDS.circuit = { id: 'circuit', name: 'Fallowmere', place: 'An invented circuit on Earth', measured: false,
  blurb: 'A 5 km asphalt circuit in green hills. We designed it for this game. It does not exist, and it copies no real track.',
  g: 9.80665, rho, a: sqrt(1.4 * 8.314462618 * 288.15 / .0289652), tempC: 15, wind: 1.5, sun: { az: 205, el: 44 }, palette: { ink: '#17211a', accent: '#d8e06a' },
  ground: { mu: .5, roll: .06, soft: .25 }, hard: [.5, .06], deep: [.5, .06], rock: null,
  data: { y0: 0, base: 0, step: .001, nf: 512, sf: 60, fbase: 0, fstep: .02, R: 6371000 }, build: lap.build, finish: lap.finish,
  sources: [
    { label: 'Gravity 9.80665 m/s2, the standard value: NIST', url: 'https://physics.nist.gov/cgi-bin/cuu/Value?gn' },
    { label: 'Air at sea level, 15 °C and 1013.25 hPa: standard atmosphere, NASA Glenn', url: 'https://www.grc.nasa.gov/www/k-12/airplane/atmosmet.html' }],
  estimates: ['The place is invented: the hills, the road, the corner names, the buildings and every company name on the boards.', 'Tyre grip on asphalt, kerbs, grass and gravel is an estimate, and so is the drag of the gravel.', 'Road width (12 to 15 m), kerb height (5 cm), banking (up to 6%) and the pit lane limit (80 km/h) are our choices, picked to be usual for permanent circuits.'] };
G.Circuit = G.WORLDS.circuit.circuit = Object.assign(lap, { wood, hills });      // circuit on a world: its lap is made in code, so the race rules and the race screens apply
}
// ============================================================ drawing ============================================================
{
const { abs, min, max, hypot, floor, round, sqrt, sin, cos, atan2, PI } = Math, C = G.Circuit, { T, P, V, PIT, KERB, EDGE, WALLS, place, at, near, step, mix, h3, vn, wood } = C, JOIN = 5, corners = T.corners, lenOf = c => (c.s1 - c.s0 + T.L) % T.L;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, edge = (s, q) => at(P.HW, s) + at(P.W[q], s);            // distance from the centre line to the wall

// The line cars take, for the dark rubber on the road, and how hard they brake there (0..1).
const LINE = (() => { const st = 4, n = round(T.L / st), px = [], pz = [], nx = [], nz = [], hw = [], off = new Float64Array(n), ix = i => (i % n + n) % n; for (let i = 0; i < n; i++) { const p = place(T.L * i / n, 0); px.push(p.x); pz.push(p.z); nx.push(-p.tz); nz.push(p.tx); hw.push(at(P.HW, T.L * i / n) - 1.5); }
  const X = i => px[i] + nx[i] * off[i], Z = i => pz[i] + nz[i] * off[i]; for (const k of [16, 8, 4, 2, 1]) for (let it = 0; it < 60; it++) for (let i = 0; i < n; i++) { const a = ix(i - 2 * k), b = ix(i - k), d = ix(i + k), e = ix(i + 2 * k), x = (-X(a) + 4 * X(b) + 4 * X(d) - X(e)) / 6 - px[i], z = (-Z(a) + 4 * Z(b) + 4 * Z(d) - Z(e)) / 6 - pz[i]; off[i] = clamp(off[i] + .6 * (x * nx[i] + z * nz[i] - off[i]), -hw[i], hw[i]); }
  const get = s => { const q = ((s / T.L * n) % n + n) % n, i = floor(q); return mix(off[i], off[ix(i + 1)], q - i); }, brake = s => { let v = 0; for (const c of corners) { const q = -near(s, c.s0), l = c.r < 40 ? 130 : c.r < 75 ? 85 : c.r < 90 ? 60 : 0; if (l) v = max(v, q > 0 ? 1 - step(l * .75, l, q) : 1 - step(0, 25, -q)); } return v; }; return { get, brake }; })();

// ---------- the road mesh: pure, so a test can compare it with the physics height ----------
C.roadMesh = w => {
  const out = [], n = T.n - T.n % 2, per = 100;
  for (let c0 = 0; c0 < n; c0 += per) {
    const rows = []; for (let i = c0; i <= min(c0 + per, n); i += 2) rows.push(i); if (c0 + per < n) rows.push(c0 + per + 2);              // one row of overlap hides the seam between pieces
    const pos = [], ra = [], rb = [], rc = [], index = []; let lo = 1e9, hi = -1e9;
    for (const q of [0, 1]) {
      let wide = 0; for (const i of rows) wide = max(wide, P.W[q][i % T.n]); const M = max(7, Math.ceil((wide + EDGE - JOIN) / 1.7)), f = [0, .34, .67, .97], es = [0, .2, .4, .6, .75, .9, 1.1, 1.3, KERB, 2.2, 3, 4], nc = f.length + es.length + M + 1, base = pos.length / 3;
      for (const i of rows) { const k = i % T.n, s = i === n ? T.L : i * T.ds, hw = P.HW[k], sd = q ? 1 : -1, W = P.W[q][k], line = LINE.get(s), br = LINE.brake(s);
        for (let j = 0; j < nc; j++) { const d = sd * (j < 4 ? f[j] * hw : j < 4 + es.length ? hw + es[j - 4] : hw + JOIN + (W + EDGE - JOIN) * (j - 4 - es.length) / M), x = T.X[k] - T.TZ[k] * d, z = T.Z[k] + T.TX[k] * d, y = w.ground(x, z); lo = min(lo, y); hi = max(hi, y);
          pos.push(x, y, z); ra.push(s, d, hw, P.KA[q][k]); rb.push(P.RO[q][k], P.GA[q][k], P.GB[q][k], line); rc.push(q ? P.PD[k] : 0, q ? P.PW[k] : 0, br); } }
      for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < nc - 1; j++) { const a = base + r * nc + j, b = a + 1, c = a + nc, d = c + 1; q ? index.push(a, b, c, b, d, c) : index.push(a, c, b, b, c, d); } }
    out.push({ pos: new Float32Array(pos), ra: new Float32Array(ra), rb: new Float32Array(rb), rc: new Float32Array(rc), index: new Uint32Array(index), lo, hi });
  }
  return out;
};

// ---------- what stands around the track: pure positions, shared by the shadows on the ground and the models ----------
let SC = null;
const scenery = w => { if (SC) return SC; const r = G.rng(77), stands = [], trees = [], blocks = [];
  const stand = (s, len, q, gap, rows, roof) => { const sd = q ? 1 : -1, e = max(edge(s - len / 2, q), edge(s, q), edge(s + len / 2, q)) + gap, p = place(s, sd * e); stands.push({ s, len, rows, roof, x: p.x, z: p.z, fx: -sd * -p.tz, fz: -sd * p.tx, tx: p.tx, tz: p.tz, y: w.ground(p.x, p.z) }); };   // f: toward the track
  for (const a of [-205, -120, -35, 50, 135]) stand(a, 78, 0, 5, 14, true); const c = i => corners[i], m = i => C.mid(c(i));
  stand(c(1).s0 - 60, 66, 0, 5, 12, true); stand(m(1), 34, 0, 7, 10, false); stand(c(7).s1 + 70, 72, 0, 5, 10, false); stand(c(8).s0 - 55, 70, 0, 5, 12, true); stand(m(10), 60, 0, 7, 9, false); stand(m(14), 60, 0, 7, 10, true); stand(m(3), 50, 0, 8, 8, false); stand(m(12), 46, 1, 7, 9, false);
  // pit building, tower, trucks: centre, half size along and across, height
  const block = (s, d, l, wd, h, kind, col) => { const p = place(s, d); blocks.push({ s, d, x: p.x, z: p.z, tx: p.tx, tz: p.tz, l, w: wd, h, kind, col, y: w.ground(p.x, p.z) }); }, front = PIT.d + PIT.w + 1.6;
  block(PIT.box0 + 5.5 * PIT.gap, front + 6.5, 6 * PIT.gap, 6.5, 8.4, 'pit'); block(PIT.box0 + 12 * PIT.gap + 4, front + 6, 6, 6, 17, 'tower'); for (let i = 0; i < 13; i++) block(PIT.box0 + i * 13.5 - 3, front + 25 + (i % 3) * .6, 1.3, 7, 3.6, 'truck', i);
  const clear = (x, z, g) => { for (const a of stands) { const dx = x - a.x, dz = z - a.z, u = dx * a.tx + dz * a.tz, v = -(dx * a.fx + dz * a.fz); if (abs(u) < a.len / 2 + g && v > -g && v < a.rows * .9 + g + 3) return false; } for (const b of blocks) { const dx = x - b.x, dz = z - b.z; if (abs(dx * b.tx + dz * b.tz) < b.l + g && abs(dz * b.tx - dx * b.tz) < b.w + g) return false; } return true; };
  for (let j = -124; j < 124; j++) for (let i = -124; i < 124; i++) { const x = (i + r()) * 11.5, z = (j + r()) * 11.5, u = r(), v = r(), k = wood(x, z), far = max(abs(x) - 900, abs(z) - 640, 0); if (abs(x) > 1430 || abs(z) > 1430) continue; if (u > (k > .17 ? .72 : k > .11 ? .22 : .022) * (far > 260 ? .7 : 1)) continue;
    const e = w.where(x, z); if (e && abs(e.d) < edge(e.s, e.d < 0 ? 0 : 1) + 13) continue; if (!clear(x, z, 7)) continue; const tall = vn(x / 300, z / 300, 12) + v * .3 > .22, h = (tall ? 9 : 7) + 7 * r() + (k > .17 ? 2 : 0); trees.push({ x, z, y: w.ground(x, z), h, r: h * (tall ? .24 : .46) * (.85 + .3 * r()), kind: tall ? 1 : 0, a: r() * 6.28, c: r() }); }
  return SC = { stands, trees, blocks }; };
C.scenery = scenery;
// The lap in stretches, for the detailed look (fine.js): each is built, lit and loaded on its own. A stretch runs from its number to the next one.
const CUTS = C.CUTS = [4600, 100, 600, 1100, 1400, 1700, 2100, 2500, 2900, 3300, 3700, 4100]; C.stretch = s => { s = (s % T.L + T.L) % T.L; let k = 0; for (let i = 1; i < CUTS.length; i++) if (s >= CUTS[i]) k = i; return s >= CUTS[0] ? 0 : k; };
C.range = i => { const a = CUTS[i], b = CUTS[(i + 1) % CUTS.length]; return [a, b > a ? b : b + T.L]; };
C.OVER = [[2660, 5.6, 1.7, 'ad3'], [1110, 5.6, 1.5, 'ad6'], [4120, 5.6, 1.6, 'ad1'], [9, 6.6, 1.3, 'name']];       // bridges, and the start lights: where, how high, how deep, whose name
const BRAKE = [1, 2, 3, 8, 10, 12, 14];
C.signs = w => { const brake = [], posts = [], { stands } = scenery(w); for (const i of BRAKE) { const c = corners[i]; for (const v of [150, 100, 50]) { const s = c.s0 - v; if (!corners.some(o => o !== c && near(s, o.s0) > -8 && near(s, o.s1) < 5)) for (const q of [0, 1]) brake.push({ s, q, v }); } }
  for (let i = 0, s = 60; s < T.L; s += 236, i++) { const q = i % 2, n = near(s, 0); if (n > PIT.from && n < PIT.to && q) continue; const p = place(s, (q ? 1 : -1) * (edge(s, q) + 2.1)); if (!stands.some(a => hypot(a.x - p.x, a.z - p.z) < a.len / 2 + 8)) posts.push({ s, q, i }); } return { brake, posts }; };

// Dims the baked sunlight where trees, stands and buildings throw a shadow. o: the byte map from terrain.js, light in the fourth byte. sun: unit vector.
C.stampShade = (o, w, sun) => { const { stands, trees, blocks } = scenery(w), N = 1536, l = hypot(sun[0], sun[2]), dx = -sun[0] / l, dz = -sun[2] / l, cot = l / sun[1];
  const dot = (x, z, r, v) => { const i0 = Math.ceil((x - r) / 2 + N / 2 - .5), i1 = floor((x + r) / 2 + N / 2 - .5), j0 = Math.ceil((z - r) / 2 + N / 2 - .5), j1 = floor((z + r) / 2 + N / 2 - .5); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (i < 0 || j < 0 || i >= N || j >= N) continue; const a = (i - N / 2 + .5) * 2 - x, b = (j - N / 2 + .5) * 2 - z; if (a * a + b * b < r * r) { const k = (j * N + i) * 4 + 3; if (o[k] > v) o[k] = v; } } };
  for (const t of trees) for (let q = .25; q <= 1; q += .15) dot(t.x + dx * cot * t.h * q, t.z + dz * cot * t.h * q, max(1.5, t.r * (q > .9 ? .5 : q < .35 ? .5 : .95)), 70);
  const box = (x, z, ax, az, l, wd, h) => { for (let u = -l; u <= l; u += 1.6) for (let v = -wd; v <= wd; v += 1.6) for (let q = 0; q <= h * cot; q += 1.6) dot(x + ax * u - az * v + dx * q, z + az * u + ax * v + dz * q, 1.5, 50); };
  for (const b of blocks) box(b.x, b.z, b.tx, b.tz, b.l, b.w, b.h); for (const a of stands) { const d = a.rows * .45 + 1; box(a.x - a.fx * d, a.z - a.fz * d, a.tx, a.tz, a.len / 2, d, a.roof ? 8 : a.rows * .3); } };

// Colour of the ground, near (3 m a dot) and far (30 m a dot): grass, meadows, fields, woods.
C.pictures = () => {
  const make = (n, size, f) => { const d = new Uint8Array(n * n * 4); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const c = f((i + .5 - n / 2) * size / n, (j + .5 - n / 2) * size / n); d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; } return { data: d, w: n, h: n, close() {} }; };
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], LUSH = [92, 118, 50], DRY = [136, 138, 78], WOOD = [52, 72, 34], CROP = [[158, 148, 84], [118, 134, 62], [98, 122, 54], [140, 142, 80], [110, 128, 66], [150, 134, 88]];
  const field = (x, z, s) => { const u = x * .94 + z * .34 + 60 * vn(x / 700, z / 700, 31), v = z * .94 - x * .34 + 60 * vn(x / 700, z / 700, 32), i = floor(u / s), j = floor(v / (s * .7) + h3(i, 0, 33)), a = u / s - i, b = v / (s * .7) + h3(i, 0, 33) - j, hedge = min(a, 1 - a) * s < 7 || min(b, 1 - b) * s * .7 < 7; return { c: CROP[floor(h3(i, j, 34) * 6)], hedge }; };
  const col = (x, z, coarse) => { const r = max(abs(x - 60) - 820, abs(z) - 580, 0), q = vn(x / 90, z / 90, 21), p = vn(x / 330, z / 330, 22); let c = mix3(LUSH, DRY, clamp(.32 + 1.1 * p + .7 * q, 0, 1)); if (r > 60) { const f = field(x, z, 250); c = mix3(c, f.hedge && !coarse ? WOOD : f.c, step(60, 160, r) * .85); } const k = wood(x, z); return mix3(c, WOOD, step(.1, .2, k) * (r > 0 ? .85 : .5)); };
  return [make(1024, 3072, (x, z) => col(x, z, false)), make(1024, 30720, (x, z) => { const c = col(x, z, true), k = vn(x / 1500, z / 1500, 23) + .6 * vn(x / 420, z / 420, 24); return mix3(c, WOOD, step(.06, .18, k) * .9); })]; };

// Ground colours in the shader. turf(): grass everywhere. road(): everything between the walls, from the same numbers the physics uses.
C.GLSL = {
  vs: 'attribute vec4 ra,rb;attribute vec3 rc;varying vec4 vA,vB;varying vec3 vC;', vsMain: 'vA=ra;vB=rb;vC=rc;', fs: 'varying vec4 vA,vB;varying vec3 vC;',
  turf: `${G.WeatherView?.ROAD || ''}float gloss=0.;
  vec3 turf(vec3 b,vec3 p,float dist){float f=exp(-dist*.004),g=exp(-dist*.03),h=exp(-dist*.12);float a=texture2D(tD,p.xz*.031).b-.5,c=texture2D(tD,p.zx*.17+.3).b-.5,d=texture2D(tD,p.xz*.93).b-.5,e=texture2D(tD,p.zx*4.1).b-.5;
   float s2=texture2D(tD,vec2(p.x*2.3,p.z*.7)).b-.5;b*=1.+a*.46*f+c*.55*f+d*.85*g+(e*1.3+s2*.6)*h;b=mix(b,b*vec3(1.28,1.05,.66),clamp(.5+a*1.8+c*1.2+d*.5*g,0.,1.)*.5);return b*vec3(.92,.90,.95)*mix(vec3(1.),vec3(.74,.80,.72),min(wA.x,1.));}`,
  road: `float band(float x,float a,float b){float w=max(fwidth(x),1e-4);return clamp((x-a)/w+.5,0.,1.)*clamp((b-x)/w+.5,0.,1.);}
  float bandw(float x,float a,float b,float w){return clamp((x-a)/w+.5,0.,1.)*clamp((b-x)/w+.5,0.,1.);}
  float digit(float n){return n;}
  vec3 road(vec3 g,vec3 p,float dist,inout vec3 wn){
   float s=vA.x,d=vA.y,hw=vA.z,ka=vA.w,ro=vB.x,ga=vB.y,gb=vB.z,ln=vB.w,pd=vC.x,pw=vC.y,br=vC.z,e=abs(d)-hw,sg=d<0.?-1.:1.,L=${T.L.toFixed(3)};float sn=s>L*.5?s-L:s;
   float f1=exp(-dist*.004),f2=exp(-dist*.03),f3=exp(-dist*.13),ws=max(fwidth(s),1e-4);
   float n0=texture2D(tD,vec2(s*.0041,d*.021)).b-.5,n1=texture2D(tD,vec2(s*.013,d*.11)).b-.5,n2=texture2D(tD,p.xz*.33).b-.5,n3=texture2D(tD,p.xz*2.7).b-.5,n4=texture2D(tD,p.zx*7.9).b-.5;
   // asphalt: aggregate, long streaks, newer and older sections, joints between paving strips
   float sec=floor(s/210.),tone=fract(sin(sec*12.9898)*43758.5)*.16-.08;vec3 A=vec3(.074,.075,.079)*(1.+tone+n0*.40+n1*.46*f1+n2*.24*f1+n3*.42*f2+n4*1.1*f3);
   A*=1.-.30*bandw(abs(abs(d)-2.9),-1.,.018,max(fwidth(d),.02))*f2;
   A*=1.-.35*bandw(fract(s/210.)*210.,-1.,.10,ws);
   float x=d-ln,rub=exp(-x*x*.13)*.46+(exp(-(x-.85)*(x-.85)*3.2)+exp(-(x+.85)*(x+.85)*3.2))*(.13+.30*br);rub*=.75+.8*n1+.5*n0;A*=1.-clamp(rub,0.,.66);
   float dirt=smoothstep(-2.2,-.2,e)*.16;A=mix(A,vec3(.15,.14,.11),dirt*(1.+n1));
   vec3 paint=vec3(.60,.61,.60)*(1.+n2*.28*f1+n3*.3*f2),k=A;float gl=1.;
   k=mix(k,paint,band(e,-.32,-.12)*(.92+n1*.3));
   if(abs(sn)<140.){                                          // start line, grid boxes
    if(e<0.){float ck=mod(floor(d/.5)+floor(sn/.5),2.);k=mix(k,mix(vec3(.03),paint,ck),band(sn,0.,1.)*step(-.35-hw,-abs(d)-.0));
     float q=(-sn-2.2)/8.,i=floor(q),y=fract(q)*8.;if(i>=0.&&i<12.){float lat=mod(i,2.)<.5?-3.3:3.3,u=abs(d-lat);k=mix(k,paint,bandw(y,1.05,1.25,ws)*band(u,-1.,1.35));k=mix(k,paint,bandw(y,1.05,2.6,ws)*band(u,1.17,1.35));}}
   }
   if(e>0.){
    float pit=d>0.&&pw>0.?band(d,pd-pw,pd+pw+1.9*step(7.,pw)):0.;vec3 R=mix(vec3(.150,.150,.150),vec3(.125,.125,.127),clamp(.5+n0*2.,0.,1.))*(1.+n1*.3*f1+n2*.22*f1+n3*.3*f2+n4*.5*f3);
    vec3 green=vec3(.055,.16,.085)*(1.+n1*.5*f1+n3*.35*f2);
    float isR=ro>.3?band(e,-1.,${KERB.toFixed(2)}+ro):0.;R=mix(R,green,band(e,-1.,${KERB.toFixed(2)}+1.4)*step(.3,ro));R=mix(R,paint,band(e,${KERB.toFixed(2)}+ro-.16,${KERB.toFixed(2)}+ro));
    float gv=gb>ga?band(e,ga,gb):0.;vec3 S1=texture2D(tB,p.xz*.55).rgb-.5,S2=texture2D(tB,p.zx*1.9).rgb-.5;float rk=sin(e*5.2+n2*3.)*.5;vec3 S=vec3(.47,.385,.245)*(1.+S1.b*.75*f2+S2.b*.8*f3+n1*.3+n2*.35*f1+rk*.16*f2);
    vec3 B=turf(g,p,dist);B*=1.+.10*(step(.5,fract(e/5.6))-.5)*f1;
    k=mix(B,S,gv);k=mix(k,R,isR);gl=isR*.6;
    wn.xz+=(S1.xy*1.1*f2+S2.xy*.9*f3)*gv*(1.-isR);
    if(pit>0.){vec3 Q=vec3(.125,.127,.131)*(1.+tone+n1*.3*f1+n2*.2*f1+n3*.3*f2+n4*.5*f3);float u=d-pd;Q=mix(Q,paint,band(pw-abs(u),.12,.28));
     if(pw>7.){Q=mix(Q,paint,band(u,-1.2,-1.05));float bx=mod(sn-(${PIT.box0.toFixed(1)}-7.5),${PIT.gap.toFixed(1)}),a=abs(bx-7.5);Q=mix(Q,paint*vec3(1.,.82,.12),max(bandw(a,4.6,4.75,ws)*band(u,.6,6.4),bandw(a,-1.,4.75,ws)*max(band(u,.6,.75),band(u,6.25,6.4)))*step(${(PIT.box0 - 7.5).toFixed(1)},sn)*step(sn,${(PIT.box0 + 11.5 * PIT.gap).toFixed(1)}));Q*=1.-.35*exp(-(a-3.2)*(a-3.2)*3.)*band(u,1.,6.);}
     Q=mix(Q,paint,max(bandw(sn,${PIT.out.toFixed(1)},${(PIT.out + .5).toFixed(1)},ws),bandw(sn,${PIT.back.toFixed(1)},${(PIT.back + .5).toFixed(1)},ws)));k=mix(k,Q,pit);gl=mix(gl,1.,pit);gv*=1.-pit;}
    if(ka>.5&&e<${(KERB + .1).toFixed(2)}&&pit<.5){float c=mod(s,3.),wm=clamp(ws*1.2,0.,1.),st=mix(bandw(c,0.,1.5,ws),.5,smoothstep(1.2,3.,ws));vec3 Kb=mix(vec3(.62,.62,.60),vec3(.50,.022,.018),st)*(1.+n2*.35*f1+n3*.3*f2);Kb*=1.-.45*exp(-e*2.2)*(.6+n1);k=mix(k,Kb,band(e,-1.,${KERB.toFixed(2)}));gl=.5;}
   }
   gloss=gl*(1.-.5*f3);wn.xz+=(texture2D(tD,p.xz*2.7).rg-.5)*.12*f2*gl;{float rg=.5;wetRoad(p,x,dist,n0+n1*1.2,k,rg,wn,normalize(dn),min(gl*1.6,1.));}return k;}`,
  after: `{vec3 v0=normalize(wp-cameraPosition),r0=reflect(v0,normalize(dn));r0.y=abs(r0.y);float fr=pow(1.-clamp(-dot(v0,normalize(dn)),0.,1.),5.);gl_FragColor.rgb=mix(gl_FragColor.rgb,skyCol(r0),max(gloss*fr*.24*mix(.35,1.,lit),wetF*gloss*(.04+.72*fr)));}`
};

// ---------- models ----------
// A bag of coloured quads and boxes that becomes one mesh. uv only matters with the picture sheet.
function Bag() { const p = [], n = [], c = [], u = [], ix = []; const b = { p, n, c, u, ix,
  quad(a, q, r, s, col, uv) { const x1 = q[0] - a[0], y1 = q[1] - a[1], z1 = q[2] - a[2], x2 = s[0] - a[0], y2 = s[1] - a[1], z2 = s[2] - a[2]; let X = y1 * z2 - z1 * y2, Y = z1 * x2 - x1 * z2, Z = x1 * y2 - y1 * x2; const l = hypot(X, Y, Z) || 1, k = p.length / 3; for (const [i, v] of [a, q, r, s].entries()) { p.push(...v); n.push(X / l, Y / l, Z / l); c.push(...col); u.push(...(uv ? uv[i] : [0, 0])); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); },     // corners counter-clockwise seen from outside
  // box: centre bottom (x,y,z), half length l along (ax,az), half width w across, height h
  box(x, y, z, ax, az, l, w, h, col, faces = 'fblrtu') { const f = (a, q, e) => [x + ax * a * l - az * q * w, y + e, z + az * a * l + ax * q * w], h1 = h; if (faces.includes('f')) b.quad(f(1, 1, 0), f(1, -1, 0), f(1, -1, h1), f(1, 1, h1), col); if (faces.includes('b')) b.quad(f(-1, -1, 0), f(-1, 1, 0), f(-1, 1, h1), f(-1, -1, h1), col); if (faces.includes('r')) b.quad(f(-1, 1, 0), f(1, 1, 0), f(1, 1, h1), f(-1, 1, h1), col); if (faces.includes('l')) b.quad(f(1, -1, 0), f(-1, -1, 0), f(-1, -1, h1), f(1, -1, h1), col); if (faces.includes('t')) b.quad(f(-1, 1, h1), f(1, 1, h1), f(1, -1, h1), f(-1, -1, h1), col); if (faces.includes('u')) b.quad(f(-1, -1, 0), f(1, -1, 0), f(1, 1, 0), f(-1, 1, 0), col); } }; return b; }
const hex = v => [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255].map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);

// One picture sheet for every board, door and window. All names are invented.
const NAMES = [['VELDRAK', '#12325c', '#f4f1e8'], ['OMBRINE', '#c43a1d', '#fff4e2'], ['TARROWBY TEA', '#0f4a38', '#f1e3b4'], ['SKARNHOLT', '#f0c419', '#17181a'], ['QUILLOMAR', '#5a2a6e', '#ffffff'], ['PELLWICK TOOLS', '#e9e6dc', '#a3231b'], ['NORVANTE', '#111417', '#66d1e0'], ['FALLOWMERE', '#d8e06a', '#17211a']];
function sheet(T3, fine) { const W = 2048, H = fine ? 4096 : 2048, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), R = {}; x.textAlign = 'center'; x.textBaseline = 'middle';
  const put = (k, X, Y, w, h, f) => { x.save(); x.translate(X, Y); x.beginPath(); x.rect(0, 0, w, h); x.clip(); f(w, h); x.restore(); R[k] = [(X + 3) / W, 1 - (Y + h - 3) / H, (X + w - 3) / W, 1 - (Y + 3) / H]; };
  const text = (t, X, Y, size, wmax, col, wt = 800) => { x.fillStyle = col; let s = size; do { x.font = `${wt} ${s}px Barlow, "Helvetica Neue", Arial, sans-serif`; s -= 4; } while (x.measureText(t).width > wmax && s > 10); x.fillText(t, X, Y); };
  NAMES.forEach(([t, bg, fg], i) => put('ad' + i, (i % 2) * 1024, (i >> 1) * 160, 1024, 160, (w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; if (i % 3 === 0) { x.beginPath(); x.moveTo(40, h - 34); x.lineTo(90, 34); x.lineTo(140, h - 34); x.closePath(); x.fill(); } else if (i % 3 === 1) { x.beginPath(); x.arc(88, h / 2, 44, 0, 7); x.fill(); x.fillStyle = bg; x.beginPath(); x.arc(104, h / 2 - 8, 34, 0, 7); x.fill(); } else for (let q = 0; q < 3; q++) x.fillRect(44 + q * 34, 40, 20, h - 80); text(t, w / 2 + 60, h / 2 + 6, 118, w - 260, fg); }));
  [150, 100, 50].forEach((v, i) => put('b' + v, i * 256, 660, 256, 200, (w, h) => { x.fillStyle = '#fbfbf7'; x.fillRect(0, 0, w, h); x.fillStyle = '#c01818'; x.fillRect(0, 0, w, 14); x.fillRect(0, h - 14, w, 14); text(String(v), w / 2, h / 2 + 8, 150, w - 20, '#101214'); }));
  for (const [k, dir] of [['chevR', 1], ['chevL', -1]]) put(k, 768 + (dir < 0 ? 256 : 0), 660, 256, 200, (w, h) => { x.fillStyle = '#ffd21a'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.translate(w / 2, 0); x.scale(dir, 1); for (const o of [-88, 20]) { x.beginPath(); x.moveTo(o, 12); x.lineTo(o + 42, 12); x.lineTo(o + 92, h / 2); x.lineTo(o + 42, h - 12); x.lineTo(o, h - 12); x.lineTo(o + 50, h / 2); x.fill(); } });
  const crew = ['#c8452e', '#2f6fb5', '#e0a52a', '#3f8f63', '#7a55b0', '#d06a9a', '#50a7b5', '#8a949c', '#b5502a', '#46506a', '#93a83b', '#a33d55'];
  for (let i = 0; i < 12; i++) put('door' + i, (i % 6) * 340, 880 + (i / 6 | 0) * 200, 340, 200, (w, h) => { x.fillStyle = '#d9dbd8'; x.fillRect(0, 0, w, h); x.fillStyle = crew[i]; x.fillRect(0, 0, w, 44); text(`${i + 1}`, w / 2, 24, 40, 100, '#fff'); x.fillStyle = '#1d2124'; x.fillRect(22, 56, w - 44, h - 56); const g = x.createLinearGradient(0, 56, 0, h); g.addColorStop(0, '#4b5358'); g.addColorStop(1, '#8a9196'); x.fillStyle = g; x.fillRect(34, 70, w - 68, h - 70); x.fillStyle = crew[i]; x.fillRect(48, 110, 44, 60); x.fillRect(w - 98, 120, 50, 50); x.fillStyle = '#2a2f33'; x.fillRect(120, 96, 100, 30); x.fillStyle = 'rgba(255,255,255,.7)'; for (let q = 0; q < 3; q++) x.fillRect(60 + q * 86, 74, 50, 6); });
  put('glass', 0, 1290, 1024, 128, (w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9fc0d6'); g.addColorStop(.55, '#54707f'); g.addColorStop(1, '#2d3d46'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#e8eae8'; for (let i = 0; i <= 16; i++) x.fillRect(i * w / 16 - 4, 0, 8, h); x.fillRect(0, 0, w, 10); x.fillRect(0, h - 10, w, 10); });
  put('name', 0, 1430, 2048, 180, (w, h) => { x.fillStyle = '#17211a'; x.fillRect(0, 0, w, h); x.fillStyle = '#d8e06a'; x.fillRect(0, 0, w, 14); x.fillRect(0, h - 14, w, 14); text('FALLOWMERE CIRCUIT', w / 2, h / 2 + 6, 140, w - 200, '#f4f6e6'); });
  put('flag', 1100, 1290, 256, 128, (w, h) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { x.fillStyle = (i + j) % 2 ? '#101010' : '#fafafa'; x.fillRect(i * 32, j * 32, 32, 32); } });
  put('white', 1400, 1290, 64, 64, (w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }); 
  corners.forEach((q, i) => put('n' + i, (i % 4) * 512, 1620 + (i >> 2) * 100, 512, 96, (w, h) => { x.fillStyle = '#17211a'; x.fillRect(0, 0, w, h); text(`${i === 0 ? corners.length : i}  ${q.name.replace(/ \d$/, '')}`, w / 2, h / 2 + 4, 62, w - 30, '#eef3d2', 700); }));
  if (fine) {                                                  // backs of signs, team names over the garages, and what the big screens show
    const lap = (X, Y, k, col, wd) => { x.strokeStyle = col; x.lineWidth = wd; x.lineJoin = 'round'; x.beginPath(); C.track.pts.forEach(([a, b], i) => i % 8 || x[i ? 'lineTo' : 'moveTo'](X + (a - 60) * k, Y + b * k)); x.closePath(); x.stroke(); };
    put('back', 0, 2060, 512, 400, (w, h) => { x.fillStyle = '#1b2b20'; x.fillRect(0, 0, w, h); x.fillStyle = '#d8e06a'; x.fillRect(0, h - 26, w, 26); lap(w / 2, 158, .26, '#eef0e2', 13); text('FALLOWMERE', w / 2, h - 82, 66, w - 60, '#eef0e2'); });
    const TEAM = ['VELDRAK RACING', 'OMBRINE', 'TARROWBY', 'SKARNHOLT WORKS', 'QUILLOMAR', 'PELLWICK', 'NORVANTE', 'FALLOWMERE JUNIOR', 'VELDRAK TWO', 'OMBRINE BLUE', 'TARROWBY TEA GP', 'PELLWICK TOOLS'];
    crew.forEach((col, i) => put('g' + i, (i % 2) * 1024, 2480 + (i >> 1) * 132, 1024, 128, (w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.34)'; x.fillRect(0, 0, 150, h); x.fillRect(0, h - 10, w, 10); text(String(i + 1), 75, h / 2 + 5, 104, 130, '#fff'); text(TEAM[i], w / 2 + 75, h / 2 + 3, 92, w - 220, '#fff'); }));
    put('tv', 520, 2060, 720, 400, (w, h) => { x.fillStyle = '#0d1712'; x.fillRect(0, 0, w, h); x.fillStyle = '#d8e06a'; x.fillRect(0, 0, w, 62); text('FALLOWMERE  GRAND PRIX', w / 2, 34, 42, w - 40, '#17211a'); lap(500, 236, .22, '#4a5a4e', 18); lap(500, 236, .22, '#eef0e2', 9); ['1  MIRA', '2  KESI', '3  NADIA', '4  TOVA', '5  RAFA', '6  OTTO'].forEach((q, i) => { x.fillStyle = crew[(i * 5) % 12]; x.fillRect(24, 84 + i * 50, 12, 38); x.textAlign = 'left'; text(q, 50, 104 + i * 50, 34, 230, '#f2f4ea'); x.textAlign = 'center'; }); });
  }
  const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8; return { t, R }; }

function leafTex(T3) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = G.rng(9); for (let i = 0; i < 620; i++) { const a = r() * 6.283, d = sqrt(r()) * 108, X = 128 + cos(a) * d, Y = 128 + sin(a) * d * .92, v = 120 + r() * 110 - d * .15; x.fillStyle = `rgb(${v * (.92 + .12 * r())},${v},${v * (.6 + .12 * r())})`; x.beginPath(); x.ellipse(X, Y, 8 + 5 * r(), 4.5 + 3 * r(), r() * 3.14, 0, 7); x.fill(); } const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4; return t; }
function treeGeo(T3, tall) {                                         // crown: leaf cards on an ovoid, lit as one round shape. Height 1, radius 1
  const p = [], n = [], u = [], c = [], ix = [], r = G.rng(tall ? 21 : 20), N = tall ? 15 : 17, card = (cx, cy, cz, nx, ny, nz, sz, sy, dark) => { const l = hypot(nx, nz) || 1, ax = -nz / l, az = nx / l, k = p.length / 3, tilt = (r() - .5) * .8; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(cx + ax * i * sz + nx * j * sz * tilt * .4, cy + j * sy, cz + az * i * sz + nz * j * sz * tilt * .4); const mx = cx + ax * i * sz * .6, my = (cy - .62) * 1.6 + j * .25, mz = cz + az * i * sz * .6, q = hypot(mx, my, mz) || 1; n.push(mx / q, max(-.2, my / q) + .35, mz / q); u.push((i + 1) / 2, (j + 1) / 2); c.push(dark, dark, dark); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let i = 0; i < N; i++) { const t = (i + .5) / N, y = tall ? .18 + t * .74 : .36 + t * .52, a = i * 2.4, w = tall ? sqrt(max(0, 1 - ((y - .5) / .5) ** 2)) * .55 : sqrt(max(0, 1 - ((y - .62) / .36) ** 2)) * .62, nx = cos(a), nz = sin(a); card(nx * w, y, nz * w, nx, .2, nz, tall ? .55 : .52, tall ? .15 : .19, .62 + .45 * (y - .2)); }
  card(0, tall ? .9 : .84, 0, 1, 0, .2, tall ? .3 : .5, tall ? .1 : .14, 1.02); card(0, tall ? .9 : .84, 0, .2, 0, 1, tall ? .3 : .5, tall ? .1 : .14, 1.02);
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(u, 2)); g.setAttribute('color', new T3.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g; }

// Builds everything on the track. mat(kind) comes from terrain.js. Returns { root, setLights(n), update(camera position) }.
G.drawCircuit = ({ scene, data, mat, own, junk, fine }) => {
  const T3 = G.THREE, F = G.Fine, root = new T3.Group(), { stands, trees, blocks } = scenery(data), ground = data.ground; root.name = 'circuit'; scene.add(root);
  const roadMats = [], roadMat = i => { if (roadMats[i]) return roadMats[i]; const m = roadMats[i] = mat('road', null, fine?.sun1[i]); m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; return m; };
  const olds = fine && C.CUTS.map((_, i) => { const g = new T3.Group(); if (!fine.have(i)) root.add(g); return g; }), home = s => fine ? olds[C.stretch(s)] : root;          // the plain things of each stretch, until the detailed ones arrive
  for (const m of C.roadMesh(data)) { const g = own(new T3.BufferGeometry()); g.setAttribute('position', new T3.BufferAttribute(m.pos, 3)); g.setAttribute('ra', new T3.BufferAttribute(m.ra, 4)); g.setAttribute('rb', new T3.BufferAttribute(m.rb, 4)); g.setAttribute('rc', new T3.BufferAttribute(m.rc, 3)); g.setIndex(new T3.BufferAttribute(m.index, 1)); g.computeVertexNormals(); g.computeBoundingSphere(); const o = new T3.Mesh(g, roadMat(fine ? C.stretch(m.ra[0] + 10) : 0)); o.receiveShadow = true; o.matrixAutoUpdate = false; if (fine) o.renderOrder = 6; root.add(o); }
  const { t: map, R: UV } = sheet(T3, fine); own(map); const plain = own(new T3.MeshLambertMaterial({ vertexColors: true })), pics = own(new T3.MeshLambertMaterial({ map, vertexColors: true })), PC = 200, bags = new Map(), trash = Bag(), done = s => !!fine && fine.have(C.stretch(s)), bag = (k, s) => { if (done(s)) return trash; const key = k + floor(((s % T.L + T.L) % T.L) / PC) + (fine ? '/' + C.stretch(s) : ''); if (!bags.has(key)) bags.set(key, { k, b: Bag(), s }); return bags.get(key).b; };
  const uv = (k, flip) => { const [a, b, c, d] = UV[k]; return flip ? [[c, b], [a, b], [a, d], [c, d]] : [[a, b], [c, b], [c, d], [a, d]]; }, W1 = [1, 1, 1];
  // a flat board: centre bottom, facing (fx,fz), half width, height. Readable from the side it faces, plain on the back.
  const board = (s, x, y, z, fx, fz, hw, h, k, back = [.16, .17, .18]) => { const rx = fz, rz = -fx, A = [x - rx * hw, y, z - rz * hw], B = [x + rx * hw, y, z + rz * hw], up = q => [q[0], q[1] + h, q[2]]; bag('pic', s).quad(A, B, up(B), up(A), W1, uv(k)); const o = q => [q[0] - fx * .04, q[1], q[2] - fz * .04]; bag('col', s).quad(o(B), o(A), up(o(A)), up(o(B)), back); };

  // ----- barriers -----
  const steel = hex(0xb4babd), post = hex(0x7c8488), conc = hex(0xc9c8c1), RED = hex(0xc22a20), WHITE = hex(0xe8e8e4), BLUE = hex(0x24538f);
  const ring = (l, closed, side) => { const m = closed ? l.length : l.length - 1; for (let i = 0; i < m; i++) { const a = l[i], b = l[(i + 1) % l.length], s = a.s, L = hypot(b.x - a.x, b.z - a.z) || 1, tx = (b.x - a.x) / L, tz = (b.z - a.z) / L, sd = side ? -1 : 1, fx = -tz * sd, fz = tx * sd, gn = near(s, 0); if (side === 1 && closed && gn > PIT.box0 - 9 && gn < PIT.box0 + 12.1 * PIT.gap) continue; const ya = ground(a.x, a.z), yb = ground(b.x, b.z), B = bag('col', s);      // f points at the road
      const strip = (o0, h0, o1, h1, c) => { const p = (q, y, o, h) => [q.x + fx * o, y + h, q.z + fz * o], v = [p(a, ya, o0, h0), p(b, yb, o0, h0), p(b, yb, o1, h1), p(a, ya, o1, h1)]; sd > 0 ? B.quad(...v.reverse(), c) : B.quad(...v, c); };
      if (a.kind === 'rail') { for (const h of [.18, .55]) { strip(.02, h, .07, h + .08, steel); strip(.07, h + .08, .0, h + .15, steel); strip(0, h + .15, .07, h + .22, steel); strip(.07, h + .22, .02, h + .3, steel); } B.box(a.x - fx * .1, ya - .3, a.z - fz * .1, tx, tz, .05, .07, 1.25, post, 'fblrt'); const o = p => p; strip(-.02, .85, -.02, .18, post); }
      else if (a.kind === 'concrete') { const w = side === 2 ? .25 : .12; strip(w + .1, -.1, w, .3, conc); strip(w, .3, w - .06, 1.05, conc); strip(w - .06, 1.05, -w, 1.05, conc); const p = (q, y, h) => [q.x - fx * w, y + h, q.z - fz * w], v = [p(b, yb, -.1), p(a, ya, -.1), p(a, ya, 1.05), p(b, yb, 1.05)]; sd > 0 ? B.quad(...v.reverse(), conc) : B.quad(...v, conc); }
      else { strip(-.55, -.2, -.55, 1.05, post); strip(-.5, 1.0, -.75, 1.0, post); } } };
  WALLS.rings.forEach((l, q) => ring(l, true, q)); ring(WALLS.pit, false, 1); { const l = WALLS.pit; for (const q of [l[0], l[l.length - 1]]) bag('col', q.s).box(q.x, ground(q.x, q.z), q.z, q.tx, q.tz, .5, .42, 1.12, hex(0xf0c419)); }
  // painted boards on the walls beside straights
  for (let s = 0; s < T.L; s += 9) for (const q of [0, 1]) { const w = WALLS.rings[q][min(WALLS.rings[q].length - 1, floor(s / T.ds / 4))]; if (w.kind !== 'concrete' && at(P.W[q], s) > 9 || w.kind === 'tyres') continue; if (q && near(s, 0) > PIT.a && near(s, 0) < PIT.b + 8) continue; const g = floor(s / 90); if (w.kind === 'rail' && h3(g, q, 5) < .45) continue; const sd = q ? 1 : -1, off = w.kind === 'rail' ? .11 : .27, a = place(s + .2, sd * (edge(s + .2, q) - off)), b = place(s + 8.8, sd * (edge(s + 8.8, q) - off)), k = 'ad' + floor(h3(g, q, 6) * NAMES.length), ya = ground(a.x, a.z) + .12, yb = ground(b.x, b.z) + .12, A = [a.x, ya, a.z], B = [b.x, yb, b.z], up = v => [v[0], v[1] + .86, v[2]]; q ? bag('pic', s).quad(B, A, up(A), up(B), W1, uv(k)) : bag('pic', s).quad(A, B, up(B), up(A), W1, uv(k)); }
  // tyre walls: stacks of four, red and white in groups so a bend shows from far away
  { const p = [], n = [], c = [], ix = [], seg = 8, prof = []; for (let k = 0; k < 4; k++) for (const [r, h] of [[.24, 0], [.315, .06], [.315, .2], [.24, .26]]) prof.push([r, k * .262 + h, k]); prof.push([.12, 1.05, 3]);
    prof.forEach(([r, y, k], i) => { for (let j = 0; j <= seg; j++) { const a = j / seg * 2 * PI, e = i % 4 === 0 ? -.5 : i % 4 === 3 ? .5 : 0, d = k === 3 || k === 1 ? 1 : .06; p.push(cos(a) * r, y, sin(a) * r); n.push(cos(a), i === prof.length - 1 ? 2 : e, sin(a)); c.push(d, d, d); if (i && j) { const q = i * (seg + 1) + j; ix.push(q - seg - 2, q - 1, q - seg - 1, q - 1, q, q - seg - 1); } } });
    const g = own(new T3.BufferGeometry()); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(c, 3)); g.setIndex(ix);
    const M = own(new T3.MeshLambertMaterial({ vertexColors: true })), put = new Map(); let run = 0; WALLS.rings.forEach((l, q) => l.forEach((a, i) => { if (a.kind !== 'tyres' || done(a.s)) { run = 0; return; } const b = l[(i + 1) % l.length], L = hypot(b.x - a.x, b.z - a.z), m = max(1, round(L / .63)), sd = q ? -1 : 1, fx = -(b.z - a.z) / L * sd, fz = (b.x - a.x) / L * sd, k = floor(a.s / PC) + (fine ? C.stretch(a.s) * 100 : 0); if (!put.has(k)) put.set(k, Object.assign([], { s: a.s })); for (let j = 0; j < m; j++) { const t = (j + .5) / m; for (const o of [.16]) put.get(k).push([mix(a.x, b.x, t) - fx * o, mix(a.z, b.z, t) - fz * o, (run++ / 5 | 0) % 2]); } }));
    const m4 = new T3.Matrix4(), col = new T3.Color(); for (const l of put.values()) { const o = new T3.InstancedMesh(g, M, l.length); l.forEach(([x, z, k], i) => { o.setMatrixAt(i, m4.makeTranslation(x, ground(x, z) - .03, z)); o.setColorAt(i, col.setRGB(...(k ? WHITE : RED))); }); o.receiveShadow = true; o.castShadow = !fine; o.computeBoundingSphere(); home(l.s).add(o); junk.push(o); } }

  // ----- boards that tell the driver what comes next -----
  const signs = C.signs(data); for (const { s, q, v } of signs.brake) { const p = place(s, (q ? 1 : -1) * (edge(s, q) + .55)), y = ground(p.x, p.z); board(s, p.x, y + 1.25, p.z, -p.tx, -p.tz, .95, 1.45, 'b' + v); bag('col', s).box(p.x, y, p.z, p.tx, p.tz, .05, .08, 1.3, post, 'fblr'); }
  corners.forEach((c, i) => { const q = c.side ? 0 : 1, sd = q ? 1 : -1, l = lenOf(c), e = place(c.s0 - 25, 0), m = c.r < 40 ? 6 : 5, z = clamp(c.off / 26, 1, 1.6), from = c.s0 + (c.r < 40 ? 4 : l * .12), to = c.s0 + (c.r < 40 ? l * .75 : l * .7); for (let j = 0; j < m; j++) { const s = mix(from, to, j / (m - 1)), p = place(s, sd * (edge(s, q) + 1)), y = ground(p.x, p.z), f = place(max(c.s0 - 30, s - 60), 0); let fx = f.x - p.x, fz = f.z - p.z; const k = hypot(fx, fz); fx /= k; fz /= k; board(s, p.x, y + 1.2, p.z, fx, fz, 1.55 * z, 2.3 * z, c.side ? 'chevR' : 'chevL'); bag('col', s).box(p.x - fx * .1, y, p.z - fz * .1, fz, -fx, 1.2 * z, .06, 1.25, post, 'fblr'); }
    const s = c.s0 - 14, p = place(s, sd * (edge(s, q) + 1)), y = ground(p.x, p.z); board(s, p.x, y + 1.25, p.z, -p.tx, -p.tz, 1.9, .72, 'n' + i); bag('col', s).box(p.x, y, p.z, p.tx, p.tz, .05, .1, 1.3, post, 'fblr'); });

  // ----- catch fences -----
  { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.strokeStyle = 'rgba(190,198,202,1)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 0); x.lineTo(64, 64); x.moveTo(64, 0); x.lineTo(0, 64); x.stroke(); const t = own(new T3.CanvasTexture(c)); t.wrapS = t.wrapT = T3.RepeatWrapping; t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8;
    const M = own(new T3.MeshLambertMaterial({ map: t, transparent: true, side: T3.DoubleSide, depthWrite: false, opacity: .75 })), wants = (s, q) => { for (const a of stands) { const n = near(s, a.s); if (abs(n) < a.len / 2 + 14) { const p = place(s, (q ? 1 : -1) * edge(s, q)); if (hypot(p.x - a.x, p.z - a.z) < a.len / 2 + 22) return true; } } return false; };
    let b = null, key = -1, at0 = 0; const flush = () => { if (!b || !b.ix.length) return; const g = own(new T3.BufferGeometry()); g.setAttribute('position', new T3.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(b.u, 2)); g.setIndex(b.ix); const o = new T3.Mesh(g, M); o.renderOrder = 2; home(at0).add(o); };
    for (const q of [0, 1]) for (let s = 0; s < T.L - 4; s += 4) { if (q && near(s, 0) > PIT.from && near(s, 0) < PIT.to) continue; const k = floor(s / PC) + q * 1000 + (fine ? C.stretch(s) * 1e4 : 0); if (k !== key) { flush(); b = Bag(); key = k; at0 = s; } if (!wants(s + 2, q) || done(s)) continue; const o = q ? .3 : -.3, a = place(s, (q ? 1 : -1) * edge(s, q) + o), e = place(s + 4, (q ? 1 : -1) * edge(s + 4, q) + o), ya = ground(a.x, a.z) + .9, yb = ground(e.x, e.z) + .9; b.quad([a.x, ya, a.z], [e.x, yb, e.z], [e.x, yb + 2.7, e.z], [a.x, ya + 2.7, a.z], W1, [[0, 0], [26, 0], [26, 18], [0, 18]]); bag('col', s).box(a.x, ya - .9, a.z, a.tx, a.tz, .045, .045, 3.65, post, 'fblr'); } flush(); }

  // ----- grandstands and people -----
  const SKIN = [0xf0c8a0, 0xd9a272, 0x9a6844, 0x5f3d28].map(hex), CLOTH = [0xc8392b, 0xe8e6df, 0x2b5fa8, 0xf0c02c, 0x2e7d52, 0x1f2428, 0xd97b29, 0x7fb7d6, 0x8b4a9c, 0xb9bec2].map(hex), crowd = own(new T3.MeshLambertMaterial({ vertexColors: true }));
  const person = (() => { const b = Bag(); b.box(0, .02, 0, 1, 0, .12, .21, .52, W1, 'fblrt'); b.box(0, .57, 0, 1, 0, .095, .085, .22, [2, 2, 2], 'fblrt'); const g = own(new T3.BufferGeometry()); g.setAttribute('position', new T3.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(b.c, 3)); g.setIndex(b.ix); return g; })();
  crowd.onBeforeCompile = c => { c.vertexShader = c.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nif(color.r>1.5)vColor.rgb=mix(vec3(.82,.52,.34),vec3(.20,.10,.06),fract(instanceMatrix[3].x*7.31+instanceMatrix[3].z*3.7));'); };
  const RN = G.rng(31), m4 = new T3.Matrix4(), col = new T3.Color(), q4 = new T3.Quaternion(), UP = new T3.Vector3(0, 1, 0);
  const people = fine && F.cards(fine, 'crowd'); if (fine) fine.people = (l, to) => { for (let i = 0; i < l.length; i += 700) to.add(people(l.slice(i, i + 700), 1.5)); };
  for (const a of stands) { if (done(a.s)) continue; const { fx, fz, tx, tz, len, rows } = a, B = bag('col', a.s), G1 = hex(0x9aa0a3), G2 = hex(0x5d666b), seat = hex([0x2b5fa8, 0xb23a2c, 0x3b7a57, 0xc79a2a][floor(h3(round(a.s), 1, 3) * 4)]), pt = (u, v) => [a.x + tx * u - fx * v, a.z + tz * u - fz * v], y0 = a.y + 1.1, spots = [];
    B.box(...((p) => [p[0], a.y - 3, p[1]])(pt(0, .1)), tx, tz, len / 2, .1, 4.1, G1);
    for (let r = 0; r < rows; r++) { const v = .6 + r * .85, h = .42 * r, [x, z] = pt(0, v); B.box(x, y0 + h - .42, z, tx, tz, len / 2, .43, .42, r % 2 ? G1 : hex(0x8a9094), 'fblrt'); const [x2, z2] = pt(0, v + .1); B.box(x2, y0 + h, z2, tx, tz, len / 2 - .3, .16, .3, seat, 'fblrt'); const w = RN() * .3; for (let u = -len / 2 + .7 + w; u < len / 2 - .6; u += .56) { if (abs(abs(u) - len / 6) < .7 || RN() < .2) continue; const [X, Z] = pt(u + RN() * .12, v + .12); spots.push([X, y0 + h + .26, Z]); } }
    const top = y0 + rows * .42, [bx, bz] = pt(0, .6 + rows * .85); B.box(bx, a.y - 3, bz, tx, tz, len / 2, .12, top - a.y + 4.2, G2); for (const e of [-1, 1]) for (let r = 0; r < rows; r += 2) { const [x, z] = pt(e * len / 2, .6 + (r + .5) * .85); B.box(x, a.y - 3, z, tx, tz, .1, .86, y0 + (r + 1) * .42 - a.y + 3, G2); }
    if (a.roof) { const hr = top + 3.1, [x, z] = pt(0, rows * .45), dp = rows * .47 + .8; B.box(x, hr, z, tx, tz, len / 2 + .5, dp, .28, WHITE); for (let u = -len / 2 + 1; u <= len / 2; u += (len - 2) / 5) { const [X, Z] = pt(u, .6 + rows * .85); B.box(X, a.y, Z, tx, tz, .14, .14, hr - a.y, post, 'fblr'); } const [px, pz] = pt(0, -.45); for (let i = 0; i < floor(len / 13); i++) { const u = (i - (floor(len / 13) - 1) / 2) * 13, [X, Z] = pt(u, -.42); board(a.s, X, hr - .55, Z, fx, fz, 6.2, 1.1, 'ad' + floor(h3(i, round(a.s), 9) * NAMES.length)); } }
    if (fine) { fine.people(spots.map(([x, y, z], i) => F.person(x, y - .26 - .1, z, fx, fz, a.roof && i % rows > 3 ? [150, 160, 185, 40] : [165, 175, 205, 235], RN(), RN() < .12)), home(a.s)); continue; }
    const o = new T3.InstancedMesh(person, crowd, spots.length), rot = q4.setFromAxisAngle(UP, atan2(-fz, fx)).clone(), one = new T3.Vector3(), at3 = new T3.Vector3(); spots.forEach(([x, y, z], i) => { const k = .92 + .2 * RN(); m4.compose(at3.set(x, y, z), rot, one.set(k, k, k)); o.setMatrixAt(i, m4); o.setColorAt(i, col.setRGB(...CLOTH[floor(RN() * CLOTH.length)])); }); o.computeBoundingSphere(); root.add(o); junk.push(o); }

  // ----- pit building, tower, trucks, pit wall stands -----
  for (const b of blocks) { const B = bag('col', b.s), { x, z, tx, tz, l, w, h, y } = b, fx = tz, fz = -tx;                       // f: toward the pit lane
    if (b.kind === 'pit') { const base = ground(...(p => [p.x, p.z])(place(b.s, PIT.d))); for (let i = 0; i < 12; i++) { const s = PIT.box0 + (11 - i) * PIT.gap, p = place(s, b.d - w), K = bag('col', s), c = place(s, b.d); K.box(c.x, base - 1, c.z, tx, tz, PIT.gap / 2, w, 1 + h, hex(0xd4d6d2), 'rt'); board(s, p.x + fx * .06, base, p.z + fz * .06, fx, fz, PIT.gap / 2, 4.5, 'door' + i); board(s, p.x + fx * .06, base + 5.1, p.z + fz * .06, fx, fz, PIT.gap / 2, 2.6, 'glass'); K.box(p.x + fx * .9, base + 4.5, p.z + fz * .9, tx, tz, PIT.gap / 2, 1.0, .55, WHITE); K.box(p.x + fx * .5, base + h - .35, p.z + fz * .5, tx, tz, PIT.gap / 2, .9, .45, hex(0x2a3036)); }
      for (const e of [-1, 1]) B.box(x + tx * e * l, base - 1, z + tz * e * l, tx, tz, .15, w, h + 1, hex(0xb9bcb8)); const n = place(b.s, b.d - w + .1); for (const e of [-1, 0, 1]) { const q = place(b.s + e * 60, b.d - w - .3); board(b.s, q.x, base + h, q.z, fx, fz, 13, 2.3, 'name'); } }
    else if (b.kind === 'tower') { B.box(x, y - 1, z, tx, tz, l * .72, w * .72, h - 3, hex(0xcfd2cf)); B.box(x, y + h - 4, z, tx, tz, l, w, .5, WHITE); B.box(x, y + h - .4, z, tx, tz, l * 1.08, w * 1.08, .5, WHITE); for (const [a, c] of [[fx, fz], [-fx, -fz], [tx, tz], [-tx, -tz]]) board(b.s, x + a * l * .96, y + h - 3.5, z + c * l * .96, a, c, l * .95, 3.1, 'glass'); board(b.s, x + fx * w * .74, y + 5, z + fz * w * .74, fx, fz, 4.1, 1.4, 'ad7'); }
    else { const c = hex([0xc8452e, 0x2f6fb5, 0xe0a52a, 0x3f8f63, 0x7a55b0, 0x50a7b5][b.col % 6]); B.box(x, y + .9, z, tx, tz, l, w, 2.9, b.col % 3 ? c : WHITE); B.box(x + fx * (w + 1.4), y + .5, z + fz * (w + 1.4), tx, tz, l * .95, 1.1, 2.5, c); B.box(x, y + .1, z, tx, tz, l * .8, w * .9, .8, hex(0x1b1d1f), 'fblr'); } }
  for (let i = 0; i < 12; i++) { const s = PIT.box0 + i * PIT.gap, p = place(s, at(P.HW, s) + PIT.wall + 1.35), y = ground(p.x, p.z), B = bag('col', s); B.box(p.x, y, p.z, p.tx, p.tz, 1.7, .5, 1.25, hex(0x5b6870)); for (const e of [-1, 1]) B.box(p.x + p.tx * 1.6 * e, y + 1.2, p.z + p.tz * 1.6 * e, p.tx, p.tz, .04, .04, 1.4, post, 'fblr'); B.box(p.x, y + 2.55, p.z, p.tx, p.tz, 1.9, .75, .12, WHITE); }

  // ----- marshal posts -----
  for (const { s, q, i } of signs.posts) { const p = place(s, (q ? 1 : -1) * (edge(s, q) + 2.1)), y = ground(p.x, p.z), B = bag('col', s); B.box(p.x, y - 1, p.z, p.tx, p.tz, .95, .8, 1.9, WHITE); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.box(p.x + p.tx * .88 * a - p.tz * .72 * b, y + .9, p.z + p.tz * .88 * a + p.tx * .72 * b, p.tx, p.tz, .04, .04, 1.5, post, 'fblr'); B.box(p.x, y + 2.35, p.z, p.tx, p.tz, 1.1, .95, .14, hex(0xe8741e)); B.box(p.x, y + .92, p.z, p.tx, p.tz, .17, .22, .95, hex(0xe8741e)); B.box(p.x, y + 1.87, p.z, p.tx, p.tz, .1, .1, .24, SKIN[i % 4]); }

  // ----- start lights and bridges -----
  const over = (s, h, th, k, both) => { const e0 = -edge(s, 0) - .8, e1 = s > PIT.from && s < 60 ? at(P.HW, s) + PIT.wall + .6 : edge(s, 1) + .8, a = place(s, e0), b = place(s, e1), base = ground(place(s, 0).x, place(s, 0).z), m = place(s, (e0 + e1) / 2), B = bag('col', s), hl = (e1 - e0) / 2; for (const p of [a, b]) { const y = ground(p.x, p.z) - .5; B.box(p.x, y, p.z, p.tx, p.tz, .35, .35, base + h + th - y, hex(0x3a4247)); } B.box(m.x, base + h, m.z, -m.tz, m.tx, hl, .55, th, hex(0x3a4247)); const c = place(s, 0); board(s, c.x - c.tx * .6, base + h + .1, c.z - c.tz * .6, -c.tx, -c.tz, min(8, hl - 1), th - .2, k); if (both) board(s, c.x + c.tx * .6, base + h + .1, c.z + c.tz * .6, c.tx, c.tz, min(8, hl - 1), th - .2, k); return { base, c }; };
  const gan = C.OVER.map(o => over(...o, true)).at(-1), lamps = [], dark = own(new T3.MeshLambertMaterial({ color: 0x2a0503 })), lit = own(new T3.MeshBasicMaterial({ color: new T3.Color(6, .16, .05), fog: false })), halo = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,60,30,.9)'); g.addColorStop(.35, 'rgba(255,30,15,.35)'); g.addColorStop(1, 'rgba(255,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return own(new T3.SpriteMaterial({ map: own(new T3.CanvasTexture(c)), depthWrite: false, blending: T3.AdditiveBlending, fog: false })); })(), disc = own(new T3.CircleGeometry(.31, 24));
  for (let i = 0; i < 5; i++) { const s = 8.2, p = place(s, (i - 2) * 1.25), y = gan.base + 5.15; bag('col', s).box(p.x + p.tx * .12, y - .1, p.z + p.tz * .12, p.tx, p.tz, .12, .5, 1.6, hex(0x0c0d0e)); for (const j of [0, 1]) { const o = new T3.Mesh(disc, dark); o.position.set(p.x - p.tx * .03, y + .32 + j * .76, p.z - p.tz * .03); o.rotation.y = atan2(-p.tx, -p.tz); root.add(o); const h = new T3.Sprite(halo); h.position.copy(o.position); h.position.x -= p.tx * .1; h.position.z -= p.tz * .1; h.scale.setScalar(1.9); h.visible = false; root.add(h); lamps.push({ i, o, h }); } }
  let shown = 0; const setLights = n => { n = clamp(round(+n || 0), 0, 5); if (n === shown) return; shown = n; for (const l of lamps) { l.o.material = l.i < n ? lit : dark; l.h.visible = l.i < n; } };

  // ----- all quads and boxes -----
  for (const { k, b, s } of bags.values()) { if (!b.ix.length) continue; const g = own(new T3.BufferGeometry()); g.setAttribute('position', new T3.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(b.c, 3)); if (k === 'pic') g.setAttribute('uv', new T3.Float32BufferAttribute(b.u, 2)); g.setIndex(b.ix); const o = new T3.Mesh(g, k === 'pic' ? pics : plain); o.receiveShadow = true; o.castShadow = !fine; o.matrixAutoUpdate = false; home(s).add(o); }

  // ----- trees, in squares of 300 m so hidden ones cost nothing -----
  if (fine) { for (const o of F.trees(fine, trees)) root.add(o); }
  else { const leaf = own(leafTex(T3)), M = own(new T3.MeshLambertMaterial({ map: leaf, alphaTest: .42, side: T3.DoubleSide, vertexColors: true })), bark = own(new T3.MeshLambertMaterial({ color: 0x5b4a38 })), trunk = own(new T3.CylinderGeometry(.018, .032, .5, 6, 1, true).translate(0, .22, 0)), geo = [own(treeGeo(T3, false)), own(treeGeo(T3, true))], cells = new Map(); M.onBeforeCompile = c => { c.fragmentShader = c.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); };
    for (const t of trees) { const k = t.kind + ',' + floor(t.x / 300) + ',' + floor(t.z / 300); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
    const pos = new T3.Vector3(), sc = new T3.Vector3(); for (const l of cells.values()) { const o = new T3.InstancedMesh(geo[l[0].kind], M, l.length), w = new T3.InstancedMesh(trunk, bark, l.length); l.forEach((t, i) => { q4.setFromAxisAngle(UP, t.a); m4.compose(pos.set(t.x, t.y - .1, t.z), q4, sc.set(t.r, t.h, t.r)); o.setMatrixAt(i, m4); m4.compose(pos, q4, sc.set(t.h, t.h, t.h)); w.setMatrixAt(i, m4); const v = .5 + .22 * t.c; o.setColorAt(i, col.setRGB(v * (.78 + .32 * h3(i, 3, 8)), v * 1.02, v * .62)); }); for (const m of [o, w]) { m.computeBoundingSphere(); root.add(m); junk.push(m); } } }
  const grass = fine && F.grass(fine, data, mat); if (grass) root.add(grass.root);
  // ----- the detailed stretches: those already here now, the others one after another, always the next one ahead -----
  let jobs = [], busy = false, age = 0; const asked = new Set(), make = fine && F.set(fine, map, UV), arrive = (i, d) => { const g = new T3.Group(), old = olds[i]; root.add(g); fine.sunny(i, d.sun); return [...make(d.set, g), () => { root.remove(old); old.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.isInstancedMesh && o.dispose(); } }); }]; };
  if (fine) fine.got.forEach((d, i) => { asked.add(i); if (d) for (const f of arrive(i, d)) f(); });
  const next = (x, z) => { if (jobs.length) return jobs.shift()(); if (busy || ++age < 40 || asked.size >= C.CUTS.length) return; const s = data.where(x, z)?.s || 0; let i = -1, best = 1e9; C.CUTS.forEach((a, k) => { if (asked.has(k)) return; const q = ((a - s) % T.L + T.L) % T.L, d = C.stretch(s) === k ? 0 : q; if (d < best) { best = d; i = k; } });
    asked.add(i); busy = true; fine.mail.get(i).then(d => { jobs = arrive(i, d); }, e => console.warn('Stretch ' + i + ' not loaded, the plain look stays there.', e)).finally(() => { busy = false; }); };
  return { root, setLights, fine(c) { grass.update(c.position.x, c.position.z); next(c.position.x, c.position.z); }, stretches: () => asked.size - busy - (jobs.length > 0), dispose() { if (grass) grass.dispose(); } };
};
// Tells the driver about the next bend: which way, how far, how fast. plan: a calm driver's speed for every point of the course.
// turn(v): { right, sharp 0..1, dist m, speed m/s, brake: too fast for what comes } or null. ahead(v): points of the line with 'go', 'ease' or 'brake'.
C.makeGuide = ev => { const c = ev.course, k = ev.def.vehicle, L = G.raceTools?.LIMITS[k]; if (!c || !L) return null; let plan; try { plan = G.raceTools.speedPlan(c, k, ev.env, { pace: 1, brave: 1, brk: .82 }); } catch (e) { return null; } const top = max(...plan), of = c.L / T.L, idx = s => c.ix(round(s * of / c.ds));
  const bends = corners.map(q => { let v = 1e9; const l = lenOf(q); for (let d = -6; d < l; d += 2) v = min(v, plan[idx(q.s0 + d)]); return { right: q.side === 1, sharp: clamp((q.angle * 57.3 - 25) / 120, 0, 1), s0: q.s0, l, v }; }).filter(q => q.v < top * .93 && q.v < L.top * .93).sort((a, b) => a.s0 - b.s0);
  return { plan, bends, turn(s, v) { let best = null, bd = 1e9; for (const b of bends) { let d = b.s0 - s; d -= T.L * floor(d / T.L); if (T.L - d < b.l * .55) d = 0; if (d < bd) { bd = d; best = b; } } if (!best) return null; const far = min(170, 12 + v * 1.1); let brake = false; for (let d = 0; d <= far; d += 6) { const p = plan[idx(s + d)]; if (v * v - p * p > 2 * d * L.brk * 9.8 * .6 + 2 * p + 8) { brake = true; break; } } return { right: best.right, sharp: best.sharp, dist: bd, speed: best.v, brake }; },
    state(s, v) { const p = plan[idx(s)]; return v > p * 1.05 + .5 ? 2 : v > p * .93 ? 1 : 0; }, at(s) { const i = idx(s); return { x: c.lx[i], z: c.lz[i], tx: c.nz[i], tz: -c.nx[i] }; } }; };
// A small picture of the lap for the track list.
C.badge = () => { const p = C.track.pts.filter((_, i) => i % 6 === 0).map(q => `${(q[0] - 60) / 9 | 0},${q[1] / 9 | 0}`).join(' '); return `<svg viewBox="-120 -120 240 240" width="100%" height="100%" aria-hidden="true"><circle r="118" fill="#5d7a35"/><polygon points="${p}" fill="none" stroke="#24282b" stroke-width="17" stroke-linejoin="round"/><polygon points="${p}" fill="none" stroke="#eef0ea" stroke-width="7" stroke-linejoin="round"/></svg>`; };
}
