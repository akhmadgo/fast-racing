// readPng(path) -> {width,height,data RGBA} for Node. Relative paths start at the game folder.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), root = path.join(__dirname, '..');
module.exports = async file => { const b = fs.readFileSync(path.resolve(root, file)), parts = []; let p = 8, w, h, ch;
  while (p < b.length) { const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n); p += n + 12; if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[d[9]]; if (d[8] !== 8 || d[12] || !ch) throw Error('png format'); } else if (t === 'IDAT') parts.push(d); }
  const raw = zlib.inflateSync(Buffer.concat(parts)), L = w * ch, o = new Uint8Array(L * h), data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) { const f = raw[y * (L + 1)], s = y * (L + 1) + 1, q = y * L; for (let x = 0; x < L; x++) { const A = x >= ch ? o[q + x - ch] : 0, B = y ? o[q + x - L] : 0, C = x >= ch && y ? o[q + x - L - ch] : 0; let e = 0;
    if (f === 1) e = A; else if (f === 2) e = B; else if (f === 3) e = A + B >> 1; else if (f === 4) { const a = Math.abs(B - C), c = Math.abs(A - C), d = Math.abs(A + B - 2 * C); e = a <= c && a <= d ? A : c <= d ? B : C; } o[q + x] = raw[s + x] + e; } }
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = c === 3 ? (ch === 4 ? o[i * ch + 3] : 255) : o[i * ch + (ch > 2 ? c : 0)];
  return { width: w, height: h, data }; };
