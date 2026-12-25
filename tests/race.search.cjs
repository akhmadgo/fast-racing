// Offline course finder: searches a world's real height data for routes and prints control points for js/events.js.
// node tests/race.search.cjs loop|sprint|jump|pads <world> <vehicle> <length m> <seed> [tries] [cx cz spread] [maxSlopeDeg]
const L = require('./race.lib.cjs'), T = G.raceTools;
const [, , mode, world, vehicle, len, seed = 1, tries = 200, cx, cz, spread, maxS = 20] = process.argv, LEN = +len;
const deg = 180 / Math.PI, hyp = Math.hypot;
(async () => {
  const data = await L.worldData(world), env = L.env(world), rng = G.rng(+seed), E = 1400, C = 8, N = Math.floor(2 * E / C);
  const slope = (x, z, e = 2) => Math.atan(hyp(data.ground(x + e, z) - data.ground(x - e, z), data.ground(x, z + e) - data.ground(x, z - e)) / (2 * e)) * deg;
  const X = i => -E + (i + .5) * C, cost = new Float32Array(N * N), lim = vehicle === 'drone' ? 60 : +maxS;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = X(i), z = X(j); let m = 0, h0 = data.ground(x, z), rough = 0;
    for (const [a, b] of [[0, 0], [-3, -3], [3, -3], [-3, 3], [3, 3]]) m = Math.max(m, slope(x + a, z + b));
    rough = Math.abs(data.ground(x - 4, z) + data.ground(x + 4, z) - 2 * h0) + Math.abs(data.ground(x, z - 4) + data.ground(x, z + 4) - 2 * h0);
    let big = 0; if (m < lim) for (const r of data.rocks(x, z, 6) || []) big += r.r > .8 ? 1 : .15;
    cost[j * N + i] = m > lim ? 1e6 : 1 + (m / 9) ** 3 + rough * 1.5 + big * .6 + (data.surface(x, z).soft || 0) * 1.0;
  }
  const at = (x, z) => { const i = Math.floor((x + E) / C), j = Math.floor((z + E) / C); return i < 1 || j < 1 || i >= N - 1 || j >= N - 1 ? 1e6 : cost[j * N + i]; };
  const snap = (x, z, r) => { let b = [1e9, x, z]; for (let a = -r; a <= r; a += C) for (let c = -r; c <= r; c += C) { const v = at(x + a, z + c) + hyp(a, c) / r; if (v < b[0]) b = [v, x + a, z + c]; } return b; };
  function astar(a, b) {
    const s = [Math.floor((a[0] + E) / C), Math.floor((a[1] + E) / C)], t = [Math.floor((b[0] + E) / C), Math.floor((b[1] + E) / C)], S = s[1] * N + s[0], Tt = t[1] * N + t[0];
    const g = new Map([[S, 0]]), from = new Map(), heap = [[0, S]], push = v => { heap.push(v); let i = heap.length - 1; while (i && heap[i >> 1][0] > heap[i][0]) { [heap[i], heap[i >> 1]] = [heap[i >> 1], heap[i]]; i >>= 1; } };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i; if (c === 0) c = 1; let m = i; for (const k of [c, c + 1]) if (k < heap.length && heap[k][0] < heap[m][0]) m = k; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return r; };
    let it = 0; const done = new Set();
    while (heap.length && it++ < 40000) {
      const [, u] = pop(); if (done.has(u)) continue; done.add(u); if (u === Tt) { const p = []; let q = u; while (q !== undefined) { p.push([X(q % N), X(Math.floor(q / N))]); q = from.get(q); } return p.reverse(); }
      const ux = u % N, uz = Math.floor(u / N);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const x = ux + dx, z = uz + dz; if (x < 1 || z < 1 || x >= N - 1 || z >= N - 1) continue; const w = z * N + x, k = cost[w]; if (k > 1e5) continue;
        const v = g.get(u) + k * hyp(dx, dz); if (v < (g.get(w) ?? 1e18)) { g.set(w, v); from.set(w, u); push([v + hyp(x - t[0], z - t[1]), w]); } }
    }
    return null;
  }
  const relax = (p, closed, it) => { for (let k = 0; k < it; k++) p = p.map((q, i) => { if (!closed && (i === 0 || i === p.length - 1)) return q; const a = p[(i - 1 + p.length) % p.length], b = p[(i + 1) % p.length]; return [q[0] * .5 + (a[0] + b[0]) * .25, q[1] * .5 + (a[1] + b[1]) * .25]; }); return p; };
  const thin = (p, closed, d) => { const S = [0]; const q = closed ? [...p, p[0]] : p; for (let i = 1; i < q.length; i++) S.push(S[i - 1] + hyp(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); const n = Math.max(6, Math.round(S.at(-1) / d)), o = []; let j = 0; for (let i = 0; i < (closed ? n : n + 1); i++) { const s = S.at(-1) * i / n; while (j < S.length - 2 && S[j + 1] < s) j++; const f = (s - S[j]) / (S[j + 1] - S[j] || 1); o.push([Math.round(q[j][0] + (q[j + 1][0] - q[j][0]) * f), Math.round(q[j][1] + (q[j + 1][1] - q[j][1]) * f)]); } return o; };
  const spot = () => cx !== undefined && cx !== '-' ? [+cx + (rng() - .5) * 2 * +spread, +cz + (rng() - .5) * 2 * +spread] : [(rng() - .5) * 2 * 1050, (rng() - .5) * 2 * 1050];

  function judge(points, closed) {
    const def = { vehicle, points, closed, width: vehicle === 'drone' ? 9 : 16 }, c = T.makeCourse(def, data), n = c.n;
    let kmax = 0, climb = 0, smax = 0, side = 0, lo = 1e9, hi = -1e9, turn = 0, fly = 0, block = 0, bad = 0;
    for (let i = 0; i < n; i++) {
      const j = c.ix(i + 1), g = [data.ground(c.lx[i], c.lz[i]), data.ground(c.lx[j], c.lz[j])], d = g[1] - g[0]; if (d > 0) climb += d; const sl = Math.atan(Math.abs(d) / c.ds) * deg; smax = Math.max(smax, sl); if (sl > lim - 3) bad++;
      kmax = Math.max(kmax, Math.abs(c.k[i])); turn += Math.abs(c.k[i]) * c.ds; lo = Math.min(lo, g[0]); hi = Math.max(hi, g[0]);
      side = Math.max(side, Math.atan(Math.abs(data.ground(...c.at(i, 5)) - data.ground(...c.at(i, -5))) / 10) * deg);
      if (c.rocks) for (const r of c.rocks[i]) if (Math.abs(r.lat - c.off[i]) - r.r < T.LIMITS[vehicle].r + .15) block++;
    }
    let close = 0; for (let i = 0; i < n; i += 4) for (let j = i + 24; j < n; j += 4) { const w = closed ? Math.min(j - i, n - j + i) : j - i; if (w > 24 && hyp(c.pts[i][0] - c.pts[j][0], c.pts[i][1] - c.pts[j][1]) < 34) close++; }
    const b = { pace: 1, brave: 1, brk: 1 }, v = T.speedPlan(c, vehicle, env, b); let t = 0, vmin = 99; for (let i = 0; i < n; i++) { t += c.ds / v[i]; vmin = Math.min(vmin, v[i]); }
    if (vehicle !== 'drone') for (let i = 0; i < n; i++) { const w = v[i]; let x = T.landing(c, i, w, env.g); if (x > .6) fly++; }
    return { points, L: c.L, t, v: c.L / t, vmin, kmax, climb, range: hi - lo, smax, side, turn: turn * deg, fly, block, close, bad };
  }
  const out = [];
  if (mode === 'loop' || mode === 'sprint') for (let q = 0; q < +tries; q++) {
    const closed = mode === 'loop', o = spot(), a0 = rng() * 6.283, way = rng() < .5 ? 1 : -1, anchors = [];
    if (closed) { const m = 4 + Math.floor(rng() * 4), R = LEN / 6.283 / 1.12; for (let i = 0; i < m; i++) { const a = a0 + way * (i + (rng() - .5) * .5) / m * 6.283, r = R * (.6 + .8 * rng()); anchors.push([o[0] + Math.cos(a) * r, o[1] + Math.sin(a) * r]); } }
    else { let a = a0, p = [o[0] - Math.cos(a) * LEN * .4, o[1] - Math.sin(a) * LEN * .4]; anchors.push(p); const m = 4 + Math.floor(rng() * 2); for (let i = 0; i < m; i++) { a = a0 + (rng() - .5) * 1.9; p = [p[0] + Math.cos(a) * LEN * .9 / m, p[1] + Math.sin(a) * LEN * .9 / m]; anchors.push(p); } }
    const s = anchors.map(p => snap(p[0], p[1], 40)); if (s.some(v => v[0] > 60)) continue;
    let path = [], ok = true; for (let i = 0; i < (closed ? s.length : s.length - 1) && ok; i++) { const p = vehicle === 'drone' ? [[s[i][1], s[i][2]], [(s[i][1] + s[(i + 1) % s.length][1]) / 2, (s[i][2] + s[(i + 1) % s.length][2]) / 2], [s[(i + 1) % s.length][1], s[(i + 1) % s.length][2]]] : astar([s[i][1], s[i][2]], [s[(i + 1) % s.length][1], s[(i + 1) % s.length][2]]); if (!p) ok = false; else path.push(...p.slice(0, -1)); if (!closed && i === s.length - 2 && p) path.push(p.at(-1)); }
    if (!ok || path.length < 8) continue;
    const d = vehicle === 'drone' ? 45 : 32; path = thin(relax(thin(path, closed, 12), closed, vehicle === 'buggy' ? 14 : 8), closed, d);
    if (path.some(p => Math.abs(p[0]) > 1440 || Math.abs(p[1]) > 1440)) continue;
    const r = judge(path, closed); if (r.L < LEN * .75 || r.L > LEN * 1.3) continue;
    const drone = vehicle === 'drone';
    r.score = Math.min(r.climb / r.L * 60, 5) + Math.min(r.turn / r.L * 8, 5) + Math.min(r.fly / r.L * 400, 3) + r.v * .12 - r.block * 3 - r.close * 1.5 - r.bad * .4 - Math.max(0, r.side - (lim - 4)) * .4 - Math.max(0, r.kmax - (drone ? .08 : vehicle === 'buggy' ? .05 : .075)) * 120;
    out.push(r);
  }
  if (mode === 'jump') for (let q = 0; q < +tries; q++) {     // straight run-up, natural lip, level landing
    const o = spot(), a = rng() * 6.283, dx = Math.cos(a), dz = Math.sin(a), M = Math.round(LEN / 2), h = []; let ok = true, side = 0;
    if (Math.abs(o[0] + dx * LEN) > 1440 || Math.abs(o[1] + dz * LEN) > 1440 || Math.abs(o[0]) > 1440 || Math.abs(o[1]) > 1440) continue;
    for (let i = 0; i <= M && ok; i++) { h.push(data.ground(o[0] + dx * i * 2, o[1] + dz * i * 2)); if (i > 1 && Math.abs(h[i] - h[i - 1]) > 2 * Math.tan((lim + 6) / deg)) ok = false; }
    if (!ok) continue;
    const mu = data.surface(o[0], o[1]).mu, acc = Math.min(vehicle === 'quad' ? 4 : 5, mu * env.g * .55), top = T.LIMITS[vehicle].top; let v = 0, best = null;
    for (let i = 1; i < M - 40; i++) {
      const gr = (h[i] - h[i - 1]) / 2; v = Math.min(top, Math.sqrt(Math.max(0, v * v + 2 * (acc * Math.min(1, 14 / Math.max(v, 1)) - env.g * gr) * 2)));
      const c0 = 1 / hyp(1, gr), vx = v * c0, vy = v * gr * c0; let high = 0;
      for (let j = 1; i + j < M; j++) { const t = j * 2 / vx, y = h[i] + vy * t - .5 * env.g * t * t; high = Math.max(high, y - h[i + j]); if (y <= h[i + j]) { const s = (h[i + j] - h[i + j - 1]) / 2, into = (vx * s - vy + env.g * t) / hyp(1, s); if (high > .25 && i * 2 > 60) { const w = j * 2 - Math.max(0, into - 3) * 14; if (!best || w > best.w) best = { w, d: j * 2, into, v, at: i * 2, high }; } break; } }
      if (best && i * 2 > best.at + 30) break;
    }
    if (!best) continue; const end = Math.min(LEN, best.at + best.d + 110); let rocks = 0, bump = 0;
    for (let s = 0; s < end; s += 4) { const x = o[0] + dx * s, z = o[1] + dz * s; for (const r of data.rocks(x, z, 6) || []) if (Math.abs((r.x - o[0]) * -dz + (r.z - o[1]) * dx) < 2.6 + r.r) rocks++; side = Math.max(side, Math.atan(Math.abs(data.ground(x - dz * 4, z + dx * 4) - data.ground(x + dz * 4, z - dx * 4)) / 8) * deg); }
    const p = []; for (let s = 0; s <= end + 1; s += end / 6) p.push([Math.round(o[0] + dx * s), Math.round(o[1] + dz * s)]);
    out.push({ points: p, ...best, side, rocks, end, score: best.w - rocks * 6 - Math.max(0, side - 5) * 2 });
  }
  if (mode === 'pads') for (let q = 0; q < +tries; q++) {     // level spots for drone pads, LEN apart
    const o = spot(), a = rng() * 6.283, o2 = [o[0] + Math.cos(a) * LEN, o[1] + Math.sin(a) * LEN]; const flat = (x, z) => { let b = [99, x, z]; for (let i = -40; i <= 40; i += 8) for (let j = -40; j <= 40; j += 8) { let m = 0; for (let e = 0; e < 8; e++) for (const rr of [0, 3, 7]) m = Math.max(m, slope(x + i + Math.cos(e * .785) * rr, z + j + Math.sin(e * .785) * rr, 1)); m += (data.rocks(x + i, z + j, 7) || []).length * 1.5; if (m < b[0]) b = [m, Math.round(x + i), Math.round(z + j)]; } return b; };
    if ([...o, ...o2].some(v => Math.abs(v) > 1400)) continue; const A = flat(...o), B = flat(...o2), hA = data.ground(A[1], A[2]), hB = data.ground(B[1], B[2]); let top = -1e9, low = 1e9; for (let f = 0; f <= 1; f += .02) { const y = data.ground(A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f); top = Math.max(top, y); low = Math.min(low, y); }
    out.push({ points: [[A[1], A[2]], [B[1], B[2]]], flat: [A[0], B[0]], dh: hB - hA, over: top - Math.max(hA, hB), under: Math.min(hA, hB) - low, score: -A[0] - B[0] + Math.min(20, Math.abs(hB - hA)) * .15 + Math.min(20, top - low) * .15 });
  }
  out.sort((a, b) => b.score - a.score);
  for (const r of out.slice(0, +process.env.TOP || 4)) { const { points, ...m } = r; console.log(Object.entries(m).map(([k, v]) => k + '=' + (Array.isArray(v) ? v.map(x => x.toFixed(1)) : v.toFixed(k === 'kmax' ? 3 : 1))).join(' ')); console.log('  ' + JSON.stringify(points)); }
  if (!out.length) console.log('nothing found');
})();
