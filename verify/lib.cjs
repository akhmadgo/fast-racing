// Shared helpers for the independent physics checks. Nothing here is taken from the game or its tests.
// Loads a committed snapshot of the game (never the shared working files) into this process.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { execFileSync } = require('child_process');
const GAME = path.join(__dirname, '..'), SCR = path.join(GAME, '..', 'scratch-verify');
const sh = (...a) => execFileSync('git', ['-C', GAME, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
exports.GAME = GAME; exports.SCR = SCR;
exports.snapshot = ref => { const sha = sh('rev-parse', '--short=10', ref + '^{commit}'), dir = path.join(SCR, 'snap', sha);
  if (!fs.existsSync(path.join(dir, '.ok'))) { fs.mkdirSync(dir, { recursive: true }); const have = sh('ls-tree', '--name-only', sha).split('\n').filter(f => f === 'js' || f === 'data');
    execFileSync('/bin/sh', ['-c', 'git -C "$1" archive "$2" ' + have.join(' ') + ' | tar -x -C "$3"', 'sh', GAME, sha, dir]); fs.writeFileSync(path.join(dir, '.ok'), sha); }
  return { sha, dir }; };
exports.load = (dir, files) => { for (const f of files) { const p = path.join(dir, 'js', f + '.js'); if (!fs.existsSync(p)) return false; require(p); } return true; };
exports.readPng = root => async file => { const b = fs.readFileSync(path.join(root, file)), parts = []; let p = 8, w, h, ch;   // written from the PNG specification
  while (p < b.length) { const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n); p += n + 12; if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = [1, 0, 3, 0, 2, 0, 4][d[9]]; } else if (t === 'IDAT') parts.push(d); }
  const raw = zlib.inflateSync(Buffer.concat(parts)), L = w * ch; let prev = Buffer.alloc(L); const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) { const f = raw[y * (L + 1)], cur = Buffer.from(raw.subarray(y * (L + 1) + 1, (y + 1) * (L + 1)));
    for (let x = 0; x < L; x++) { const l = x < ch ? 0 : cur[x - ch], u = prev[x], ul = x < ch ? 0 : prev[x - ch]; let e = 0; if (f === 1) e = l; else if (f === 2) e = u; else if (f === 3) e = (l + u) >> 1; else if (f === 4) { const q = l + u - ul, a = Math.abs(q - l), c = Math.abs(q - u), g = Math.abs(q - ul); e = a <= c && a <= g ? l : c <= g ? u : ul; } cur[x] = (cur[x] + e) & 255; }
    for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) data[(y * w + x) * 4 + c] = c === 3 ? (ch === 4 ? cur[x * ch + 3] : 255) : cur[x * ch + (ch > 2 ? c : 0)]; prev = cur; }
  return { width: w, height: h, data }; };
// classical RK4, f(t, y) -> dy
exports.rk4 = (f, y, t0, t1, n) => { const h = (t1 - t0) / n; let t = t0; y = y.slice(); const add = (a, b, k) => a.map((v, i) => v + b[i] * k);
  for (let i = 0; i < n; i++) { const a = f(t, y), b = f(t + h / 2, add(y, a, h / 2)), c = f(t + h / 2, add(y, b, h / 2)), d = f(t + h, add(y, c, h)); y = y.map((v, j) => v + h / 6 * (a[j] + 2 * b[j] + 2 * c[j] + d[j])); t += h; } return y; };
exports.bisect = (f, a, b, n = 40) => { const s = f(a); for (let i = 0; i < n; i++) { const m = (a + b) / 2; if (f(m) === s) a = m; else b = m; } return (a + b) / 2; };
// flat or tilted test ground: height = sx x + sz z
exports.plane = (s, sx = 0, sz = 0) => { const L = 1 / Math.hypot(sx, 1, sz); return { ground: (x, z) => sx * x + sz * z, normal: () => [-sx * L, L, -sz * L], surface: () => s, rocks: () => [], HALF: 1e7, y0: 0 }; };
exports.SOFT = { rock: 0, packed: .35, 'loose sand': .7, dune: 1 };
exports.surf = (W, soft) => ({ mu: W.hard[0] + (W.deep[0] - W.hard[0]) * soft, roll: W.hard[1] + (W.deep[1] - W.hard[1]) * soft, soft });
// rows go to the parent process. tol: allowed error in %, su: uncertainty of the source or of the ideal formula in %, kind: num | model | unknown | info
const rows = []; exports.rows = rows;
exports.row = (world, surface, q, exp, sim, unit, o = {}) => { const err = o.err ?? (exp ? (sim / exp - 1) * 100 : (sim - exp)), pass = o.pass ?? Math.abs(err) <= (o.tol ?? .1);
  rows.push({ world, surface, q, exp, sim, unit, err, su: o.su, kind: o.kind || 'num', pass, tol: o.tol, note: o.note || '' }); };
exports.done = () => { process.stdout.write('\n@@' + JSON.stringify(rows) + '\n'); };
