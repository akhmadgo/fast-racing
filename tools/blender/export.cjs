// Writes what stands in one part of the lap, from the game's own code, for the Blender scripts. node export.cjs <work folder> [first metre] [last metre]
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', '..'), [, , out, A = 640, B = 1070] = process.argv, a = +A, b = +B;
for (const f of ['util', 'sim', 'worlds', 'circuit']) require(path.join(root, 'js', f + '.js'));
(async () => {
  const w = await G.worldData('circuit'), C = G.Circuit, { T, P, place, at, near } = C, { stands, trees, blocks } = C.scenery(w), r3 = v => Math.round(v * 1000) / 1000, inside = (s, m = 0) => { const q = ((s - a) % T.L + T.L) % T.L; return q <= b - a + m || q >= T.L - m; };
  // the lap, one row a metre: s, x, z, tx, tz, half width, and for each side: wall distance, run-off, gravel from and to, kerb
  const rows = []; for (let s = a; s <= b; s++) { const p = place(s, 0); rows.push([s, p.x, p.z, p.tx, p.tz, at(P.HW, s), ...[0, 1].flatMap(q => [at(P.W[q], s), at(P.RO[q], s), at(P.GA[q], s), at(P.GB[q], s), at(P.KA[q], s)])].map(r3)); }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const r of rows) for (const q of [0, 1]) { const d = (r[5] + r[6 + q * 5] + 4) * (q ? 1 : -1), x = r[1] - r[4] * d, z = r[2] + r[3] * d; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 = Math.floor(x0 / 8) * 8; z0 = Math.floor(z0 / 8) * 8; x1 = Math.ceil(x1 / 8) * 8; z1 = Math.ceil(z1 / 8) * 8;
  const KIND = { asphalt: 0, pit: 0, kerb: 1, grass: 2, gravel: 3 }, step = 1, m = 60, nx = (x1 - x0 + 2 * m) / step + 1, nz = (z1 - z0 + 2 * m) / step + 1, h = [], kind = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 - m + i * step, z = z0 - m + j * step; h.push(r3(w.ground(x, z))); kind.push(KIND[w.surface(x, z).kind]); }
  const wall = (l, side) => l.map((p, i) => ({ ...p, side, i })).filter(p => inside(p.s, 5)).map(p => ({ x: r3(p.x), z: r3(p.z), y: r3(w.ground(p.x, p.z)), s: p.s, kind: p.kind }));
  const inBox = (o, g) => o.x > x0 - g && o.x < x1 + g && o.z > z0 - g && o.z < z1 + g;
  fs.writeFileSync(path.join(out, 'scene.json'), JSON.stringify({ range: [a, b], rect: [x0, z0, x1, z1], grid: { x0: x0 - m, z0: z0 - m, step, nx, nz, h, kind }, rows, walls: C.WALLS.rings.map(wall), stands: stands.map((q, i) => ({ ...q, i })).filter(q => inside(q.s, 0)).map(q => ({ ...q, y: r3(q.y) })), trees: trees.filter(t => inBox(t, 45)).map(t => ({ x: r3(t.x), z: r3(t.z), y: r3(t.y), h: r3(t.h), kind: t.kind, a: r3(t.a), c: r3(t.c) })), corners: T.corners.map(c => ({ name: c.name, s0: c.s0, s1: c.s1, side: c.side, r: c.r, off: c.off })), boards: C.boards ? C.boards(a, b) : [] }));
  console.log(`scene.json: ${x1 - x0} x ${z1 - z0} m, ${trees.length} trees on the map`);
})();
