// A flat asphalt test track for the single-seater: long straight, tight hairpin, fast curves, a chicane. Not a place in the game.
const path = require('path'), root = path.join(__dirname, '..'); for (const f of ['util', 'sim', 'ground', 'formula', 'rivals', 'events', 'race']) require(path.join(root, 'js', f + '.js'));
const ENV = { g: 9.81, rho: 1.2, a: 340, wind: 0 }, ASPHALT = { mu: 1, roll: .012, soft: 0, kind: 'asphalt' };
// [length, radius]: straight when the radius is 0, positive turns right. The list closes to within a few metres; the rest is spread along it.
function lay(parts, step = 12) { let x = 0, z = 0, a = 0; const p = [[0, 0]]; for (const [L, R] of parts) { const n = Math.max(1, Math.round(L / step)), d = L / n; for (let i = 0; i < n; i++) { const t = R ? d / R : 0; a += t / 2; x += Math.sin(a) * d; z -= Math.cos(a) * d; a += t / 2; p.push([x, z]); } }
  const n = p.length - 1, [ex, ez] = p[n]; return { pts: p.slice(0, n).map((q, i) => [q[0] - ex * i / n, q[1] - ez * i / n]), gap: Math.hypot(ex, ez), turn: a }; }
const A = Math.PI, T = (deg, R) => [R * Math.abs(deg) * A / 180, R * Math.sign(deg)];
const parts = [[1124, 0], T(60, 90), [236, 0], T(75, 130), [1041, 0], T(180, 16), [209, 0], T(-120, 45), [881, 0], T(110, 170), [343, 0], T(-45, 30), [20, 0], T(45, 30), [43, 0], T(55, 60)];
function flat(kind = ASPHALT, h = () => 0) { return { HALF: 1e9, y0: 0, ground: h, normal: () => [0, 1, 0], surface: typeof kind === 'function' ? kind : () => kind, rocks: () => [] }; }
module.exports = { root, ENV, ASPHALT, lay, parts, T, flat, D: 1 / 120 };
