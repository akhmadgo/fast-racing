// Scripted player for the story tests: real walker and vehicle physics on real worlds and sites, with route finding round walls and rocks.
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..');
globalThis.G ??= {};
const has = f => fs.existsSync(path.join(ROOT, f));
for (const f of ['util', 'sim', 'worlds', 'ground', 'crash', 'walker', 'sites', 'robots', 'ships', 'mining', 'factory', 'missions', 'story', 'tour']) if (has(`js/${f}.js`)) vm.runInThisContext(fs.readFileSync(path.join(ROOT, `js/${f}.js`), 'utf8'), { filename: f + '.js' });
const { hypot, abs, min, max, atan2, sin, cos, round } = Math, DT = 1 / 120, clamp = (v, a, b) => max(a, min(b, v)), wrap = a => atan2(sin(a), cos(a));
const readPng = f => G.unpng(fs.readFileSync(path.join(ROOT, f))), cache = {}, standins = [];
const flat = () => ({ ground: () => 0, normal: () => [0, 1, 0], surface: () => ({ mu: 0.7, roll: 0.05, soft: 0.2 }), rocks: () => [], HALF: 1536, y0: 0 });
// world data with buildings merged in, the way main.js does it
const world = id => cache[id] ||= (async () => {
  let raw; if (G.WORLDS[id] && (G.WORLDS[id].data === undefined || has(`data/${id}/height.png`))) raw = await G.worldData(id, readPng); else { raw = flat(); standins.push('world ' + id); }
  const s = G.sitesData(id, raw), W = G.WORLDS[id] || { g: 10.9, rho: 1.2, a: 300, wind: 2 }, g = s.ground;
  const data = { ...raw, ground: g, rawGround: raw.ground, rocks: (x, z, r) => [...raw.rocks(x, z, r).filter(o => !s.clear(o.x, o.z, o.r)), ...s.solids(x, z, r)], inside: s.inside,
    normal: (x, z) => { const e = 0.5, a = g(x - e, z) - g(x + e, z), b = g(x, z - e) - g(x, z + e), l = hypot(a, 2 * e, b); return [a / l, 2 * e / l, b / l]; } };
  return { id, raw, s, data, env: { g: W.g, rho: W.rho, a: W.a, wind: W.wind } };
})();

// A* on a lazy grid. free(x, z) says a spot is usable; hop limits the height change between neighbours.
function route(from, to, reach, { cell, free, ground, hop, limit = 400000 }) {
  const K = (i, j) => (i + 4096) * 8192 + (j + 4096), px = i => i * cell, si = round(from[0] / cell), sj = round(from[1] / cell), open = [], best = new Map(), prev = new Map(), ok = new Map(), hs = new Map();
  const F = (i, j) => { const k = K(i, j); let v = ok.get(k); if (v === undefined) ok.set(k, v = free(px(i), px(j))); return v; }, H = (i, j) => { const k = K(i, j); let v = hs.get(k); if (v === undefined) hs.set(k, v = ground(px(i), px(j))); return v; };
  const h = (i, j) => max(0, hypot(px(i) - to[0], px(j) - to[1]) - reach);
  const push = n => { let c = open.push(n) - 1; while (c) { const p = c - 1 >> 1; if (open[p][0] <= open[c][0]) break; [open[p], open[c]] = [open[c], open[p]]; c = p; } };
  const pop = () => { const o = open[0], l = open.pop(); if (open.length) { open[0] = l; let p = 0; for (;;) { let c = 2 * p + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1][0] < open[c][0]) c++; if (open[p][0] <= open[c][0]) break; [open[p], open[c]] = [open[c], open[p]]; p = c; } } return o; };
  best.set(K(si, sj), 0); push([h(si, sj), 0, si, sj]); let n = 0;
  while (open.length && n++ < limit) {
    const [, g, i, j] = pop(), k = K(i, j); if (g > best.get(k)) continue;
    if (hypot(px(i) - to[0], px(j) - to[1]) <= max(reach, cell * 0.75)) { const p = []; let c = k; while (c !== undefined) { p.push([px(Math.floor(c / 8192) - 4096), px(c % 8192 - 4096)]); c = prev.get(c); } return p.reverse(); }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const u = i + a, v = j + b; if (!F(u, v) || a && b && (!F(i + a, j) || !F(i, j + b))) continue; const L = hypot(a, b) * cell, dh = abs(H(u, v) - H(i, j)); if (dh > hop * hypot(a, b)) continue;
      const q = g + L + dh * 2, kk = K(u, v); if (q < (best.get(kk) ?? 1e9)) { best.set(kk, q); prev.set(kk, k); push([q + h(u, v), q, u, v]); } }
  }
  return null;
}

class Bot {
  constructor(W, def) {
    this.W = W; const s = W.s, spot = s.spots.find(q => q.id === def.start); if (!spot) throw Error(def.id + ': no start spot ' + def.start);
    this.w = G.makeWalker({ data: W.data, env: W.env, seed: 1 }); this.w.reset(spot.x, spot.z, 0);
    this.park = G.storyParking(def, W.data, s); this.vs = this.park.map(p => { const v = G.makeVehicle(p.kind, { data: W.data, env: W.env, seed: 2 }); v.reset(p.x, p.z, p.yaw); return v; });
    this.w.vehicles = this.vs; this.mode = 'walk'; this.v = null; this.t = 0; this.drove = 0; this.walked = 0; this.falls = 0; this.crashes = 0; this.robots = {};
    for (const r of def.robots || []) { const q = s.spots.find(u => u.id === r.spot); this.robots[r.id] = { id: r.id, ...this.beside(q) }; }
    this.m = G.makeMission(def, this.ctx());
  }
  beside(q) { for (let r = 1.4; r < 4; r += 0.4) for (let a = 0; a < 6.28; a += 0.4) { const x = q.x + sin(a) * r, z = q.z + cos(a) * r; if (!this.W.data.rocks(x, z, 0.5).length && route([x, z], [q.x, q.z], 1.2, this.foot(2000))) return { x, z }; } return { x: q.x, z: q.z }; }
  ctx() { return { walker: this.w, vehicle: this.v, mode: this.mode, robots: this.robots, spots: this.W.s.spots, clock: this.t, world: this.W.id, data: this.W.data }; }
  foot(limit = 150000) { const D = this.W.data; return { cell: 0.4, hop: 0.3, limit, ground: D.ground, free: (x, z) => !D.rocks(x, z, 0.44).some(o => (o.h ?? o.r) > 0.3) && !(this.vs || []).some(v => v.kind !== 'drone' && G.vehicleSolid(v).some(o => hypot(o.x - x, o.z - z) < o.r + 0.42)) }; }
  wheels(tight, hop = 0.75) { const D = this.W.data, sx = this.v.x, sz = this.v.z; return { cell: 3, hop, limit: 400000, ground: D.ground, free: (x, z) => abs(x) < 1440 && abs(z) < 1440 && !D.rocks(x, z, tight && hypot(x - sx, z - sz) < 7 ? 1.3 : 2.3).some(o => (o.h ?? o.r) > 0.25) && !D.inside(x, z) }; }
  tick(u = {}) {
    this.t += DT; if (this.mode === 'walk') this.w.step(DT, u); else { this.v.step(DT, u); if (this.mode === 'drive') { this.w.x = this.v.x; this.w.z = this.v.z; this.w.y = this.v.y; } else this.w.step(DT, {}); }
    if (this.w.state === 'down') { this.falls++; this.w.recover(); } this.m.step(DT, this.ctx());
  }
  walk(x, z, reach, run) {
    if (this.mode !== 'walk') this.off(); const w = this.w; if (hypot(w.x - x, w.z - z) <= reach) return true;
    for (let tries = 0; tries < 4; tries++) {
      const p = route([w.x, w.z], [x, z], max(0.2, reach - 0.4), this.foot()); if (!p) return false; let i = 0, t = 0, lx = w.x, lz = w.z;
      while (t < 600) {
        if (hypot(w.x - x, w.z - z) <= reach) return true;
        while (i < p.length - 1 && hypot(p[i][0] - w.x, p[i][1] - w.z) < 0.55) i++;
        const e = wrap(atan2(-(p[i][0] - w.x), -(p[i][1] - w.z)) - w.yaw), x0 = w.x, z0 = w.z; this.tick({ run, fwd: abs(e) < 0.6 ? 1 : 0.15, look: [clamp(e * 0.12, -0.05, 0.05), 0] }); this.walked += hypot(w.x - x0, w.z - z0); t += DT;
        if ((t * 120 | 0) % 360 === 359) { if (hypot(w.x - lx, w.z - lz) < 0.3) break; lx = w.x; lz = w.z; }
      }
    }
    return false;
  }
  on(kind) {
    if (this.mode === 'drive' && this.v.kind !== 'drone') return true; if (this.mode !== 'walk') this.off();
    const v = this.vs.filter(q => kind ? q.kind === kind : q.kind !== 'drone').sort((a, b) => hypot(a.x - this.w.x, a.z - this.w.z) - hypot(b.x - this.w.x, b.z - this.w.z))[0]; if (!v) return false;
    for (const r of [2.6, 2.2, 1.8, 1.5]) { if (!this.walk(v.x, v.z, r)) break; for (let i = 0; i < 60; i++) this.tick({}); if (G.canMount(this.w, v)) { this.v = v; this.mode = 'drive'; return true; } }
    this.block = G.mountBlock(this.w, v); return false;
  }
  off() { const v = this.v; if (this.mode === 'drive') { for (let i = 0; i < 1200 && v.speed > 0.1; i++) this.tick({ brake: v.speed > 0.4 ? 1 : 0, handbrake: true }); const d = G.dismountSpot(v, this.W.data) || { x: v.x + 2, z: v.z }; this.w.reset(d.x ?? d[0], d.z ?? d[1], d.yaw || 0); } this.v = null; this.mode = 'walk'; }
  drive(x, z, reach) {
    if (!this.on()) return false; const v = this.v; let back = 0;
    for (let tries = 0; tries < 8; tries++) {
      if (hypot(v.x - x, v.z - z) <= reach) { this.halt(); return true; } const go = q => route([v.x, v.z], [x, z], reach - 1, q), p = go(this.wheels(tries > 3)) || go(this.wheels(true)) || go(this.wheels(true, 1.15)); /* gentle slopes first: a quad with a rider stalls on a soft 30 degree bank */ if (!p) { this.block = `no route from ${v.x.toFixed(1)}, ${v.z.toFixed(1)}`; return false; } let i = 0, t = 0, lx = v.x, lz = v.z;
      while (t < 700) {
        const d = hypot(v.x - x, v.z - z); if (d <= reach) { this.halt(); return true; }
        const look = 4 + v.speed * 0.8; while (i < p.length - 1 && hypot(p[i][0] - v.x, p[i][1] - v.z) < look) i++;
        const e = wrap(atan2(-(p[i][0] - v.x), -(p[i][1] - v.z)) - v.yaw), end = p[p.length - 1], left = hypot(end[0] - v.x, end[1] - v.z), G0 = this.W.env.g, want = min(9, sqrt(0.5 * G0 * left) + 1.2) / (1 + 2.6 * abs(e)), dv = want - v.speed, x0 = v.x, z0 = v.z;
        this.tick({ gas: dv > 0 ? min(1, 0.25 + dv * 0.5) : 0, brake: dv < -0.8 ? min(1, -dv * 0.3) : 0, steer: clamp(-e * 1.6, -1, 1) }); this.drove += hypot(v.x - x0, v.z - z0); t += DT;
        if (v.state === 'crashed') { this.crashes++; if (process.env.DBG) console.log(v.why, v.x.toFixed(0), v.z.toFixed(0)); for (let k = 0; k < 120; k++) this.tick({}); v.recover(); break; }
        if ((t * 120 | 0) % 480 === 479) { if (hypot(v.x - lx, v.z - lz) < 0.8) { back++; for (let k = 0; k < 300; k++) this.tick({ brake: 1, steer: k & 128 ? 0.5 : -0.5 }); break; } lx = v.x; lz = v.z; }
      }
    }
    return false;
  }
  halt() { const v = this.v; for (let i = 0; i < 1800 && v.speed > 0.15; i++) this.tick({ brake: v.speed > 0.6 ? 0.8 : 0, handbrake: v.speed <= 0.6 }); }
  fly(x, z, reach, done) {
    if (this.mode !== 'fly') { if (this.mode === 'drive') this.off(); const v = this.vs.find(q => q.kind === 'drone'); if (!v) return false; this.v = v; this.mode = 'fly'; }
    const v = this.v, D = this.W.data; if (v.state === 'crashed') v.recover();
    for (let t = 0; t < 500; t += DT) {
      if (done()) return true; if (v.state === 'crashed') { this.crashes++; if (process.env.DBG) console.log('drone', v.why, v.x.toFixed(0), v.z.toFixed(0), (v.y - D.ground(v.x, v.z)).toFixed(1), 'E', v.energy.toFixed(2)); v.recover(); }
      const d = hypot(x - v.x, z - v.z), a = -sin(v.yaw), b = -cos(v.yaw), h = v.y - max(D.ground(v.x, v.z), D.ground(v.x + v.vx * 3, v.z + v.vz * 3)), sp = h > 10 ? min(9, d * 0.22) : 0, ux = (x - v.x) / max(d, 1) * sp / 10, uz = (z - v.z) / max(d, 1) * sp / 10;
      this.tick({ fwd: ux * a + uz * b, right: ux * -b + uz * a, up: clamp((24 - h) * 0.3, -1, 1), turn: 0, manual: false });
    }
    return false;
  }
  // get within reach of a target on foot; takes a vehicle when it is far
  near(x, z, reach) { if (hypot(this.w.x - x, this.w.z - z) > 70 && this.vs.some(v => v.kind !== 'drone')) for (const r of [9, 16, 26, 40]) if (this.drive(x, z, r)) { this.off(); break; } return this.walk(x, z, reach); }
}
const sqrt = Math.sqrt;
module.exports = { Bot, world, route, standins, DT, has, ROOT };
