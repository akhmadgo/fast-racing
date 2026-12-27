// Writes what stands in one stretch of the lap, from the game's own code, for the Blender scripts. node export.cjs <work folder> <number of the stretch, or "lap">
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', '..'), [, , out, which] = process.argv;
for (const f of ['util', 'sim', 'worlds', 'circuit']) require(path.join(root, 'js', f + '.js'));
(async () => {
  const w = await G.worldData('circuit'), C = G.Circuit, { T, P, PIT, place, at, near } = C, { stands, trees, blocks } = C.scenery(w), r3 = v => Math.round(v * 1000) / 1000, tree = t => ({ x: r3(t.x), z: r3(t.z), y: r3(t.y), h: r3(t.h), kind: t.kind, a: r3(t.a), c: r3(t.c) });
  if (which === 'lap') {                                      // the whole lap from far away: ground every 2 m, all trees, the large things as boxes
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.n; i++) { x0 = Math.min(x0, T.X[i]); x1 = Math.max(x1, T.X[i]); z0 = Math.min(z0, T.Z[i]); z1 = Math.max(z1, T.Z[i]); } x0 = Math.floor(x0 / 8) * 8 - 72; z0 = Math.floor(z0 / 8) * 8 - 72; x1 = Math.ceil(x1 / 8) * 8 + 72; z1 = Math.ceil(z1 / 8) * 8 + 72;
    const step = 2, m = 60, nx = (x1 - x0 + 2 * m) / step + 1, nz = (z1 - z0 + 2 * m) / step + 1, h = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h.push(r3(w.ground(x0 - m + i * step, z0 - m + j * step)));
    fs.writeFileSync(path.join(out, 'lap.json'), JSON.stringify({ rect: [x0, z0, x1, z1], grid: { x0: x0 - m, z0: z0 - m, step, nx, nz, h }, trees: trees.filter(t => t.x > x0 - 45 && t.x < x1 + 45 && t.z > z0 - 45 && t.z < z1 + 45).map(tree) })); return console.log(`lap.json: ${x1 - x0} x ${z1 - z0} m`); }
  const k = +which, [a, b] = C.range(k), mid = (a + b) / 2, S = s => r3(mid + near(s, mid)), inside = s => { const q = S(s); return q >= a && q < b; }, M = 60;      // S: metres along the lap, counted on past the start line inside the first stretch
  // the lap, one row a metre: s, x, z, tx, tz, half width, and for each side: wall distance, run-off, gravel from and to, kerb
  const rows = []; for (let s = a - M; s <= b + M; s++) { const p = place(s, 0); rows.push([s, p.x, p.z, p.tx, p.tz, at(P.HW, s), ...[0, 1].flatMap(q => [at(P.W[q], s), at(P.RO[q], s), at(P.GA[q], s), at(P.GB[q], s), at(P.KA[q], s)])].map(r3)); }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const grow = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
  for (const r of rows) if (r[0] >= a && r[0] <= b) for (const q of [0, 1]) { const d = (r[5] + r[6 + q * 5] + 4) * (q ? 1 : -1); grow(r[1] - r[4] * d, r[2] + r[3] * d); }
  const bl = blocks.filter(o => inside(o.s)); for (const o of bl) for (const u of [-1, 1]) for (const v of [-1, 1]) grow(o.x + o.tx * o.l * u - o.tz * (o.w + 3) * v, o.z + o.tz * o.l * u + o.tx * (o.w + 3) * v);
  x0 = Math.floor(x0 / 8) * 8; z0 = Math.floor(z0 / 8) * 8; x1 = Math.ceil(x1 / 8) * 8; z1 = Math.ceil(z1 / 8) * 8;
  const KIND = { asphalt: 0, pit: 0, kerb: 1, grass: 2, gravel: 3 }, step = 1, m = 60, nx = (x1 - x0 + 2 * m) / step + 1, nz = (z1 - z0 + 2 * m) / step + 1, h = [], kind = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 - m + i * step, z = z0 - m + j * step; h.push(r3(w.ground(x, z))); kind.push(KIND[w.surface(x, z).kind]); }
  // the walls as pieces between two points, each in one stretch only
  const pieces = (l, side, closed) => l.map((p, i) => [p, l[(i + 1) % l.length]]).slice(0, closed ? l.length : -1).filter(([p]) => inside(p.s) && !(closed && side && near(p.s, 0) > PIT.box0 - 9 && near(p.s, 0) < PIT.box0 + 12.1 * PIT.gap)).map(([p, q]) => ({ s: S(p.s), kind: p.kind, a: [p.x, w.ground(p.x, p.z), p.z].map(r3), b: [q.x, w.ground(q.x, q.z), q.z].map(r3) }));
  const g = C.signs(w), put = l => l.filter(o => inside(o.s)).map(o => ({ ...o, s: S(o.s) })), side = q => w.where(q.x, q.z)?.d < 0 ? 0 : 1;
  fs.writeFileSync(path.join(out, 'scene.json'), JSON.stringify({ k, L: T.L, range: [a, b], first: a - M, rect: [x0, z0, x1, z1], grid: { x0: x0 - m, z0: z0 - m, step, nx, nz, h, kind }, rows, walls: C.WALLS.rings.map((l, q) => pieces(l, q, true)), pit: pieces(C.WALLS.pit, 1, false), stands: put(stands.map((q, i) => ({ ...q, i, side: side(q) }))).map(q => ({ ...q, y: r3(q.y) })), trees: trees.filter(t => t.x > x0 - 45 && t.x < x1 + 45 && t.z > z0 - 45 && t.z < z1 + 45).map(tree),
    corners: T.corners.map((c, i) => ({ i, name: c.name, s0: S(c.s0), s1: S(c.s0) + (c.s1 - c.s0 + T.L) % T.L, side: c.side, r: c.r, off: c.off })), brake: put(g.brake), posts: put(g.posts), blocks: put(blocks), over: put(C.OVER.map(([s, h, th, key]) => ({ s, h, th, key }))), PIT, HW0: at(P.HW, 0) }));
  console.log(`scene.json: stretch ${k}, ${a} to ${b | 0}, ${x1 - x0} x ${z1 - z0} m`);
})();
