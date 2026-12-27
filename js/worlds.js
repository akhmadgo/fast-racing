// World numbers and the pure (Node-safe) ground, rock and surface lookups. Rendering is in terrain.js.
{ globalThis.G ??= {};
const Ru = 8.314462618, gas = (P, M, T, gamma) => ({ rho: P * M / (Ru * T), a: Math.sqrt(gamma * Ru * T / M) });
const earthAir = gas(100200, .0289652, 303.15, 1.4);
const N = 1536, S = 2, HALF = N * S / 2;

// data: how the height files are packed. hard/deep: tyre numbers on firm ground and in deep sand. rock: solid rock layer (cell size m, chance, radius range m, size law).
G.WORLDS = {
  earth: { id: 'earth', name: 'Earth', place: 'Imperial Sand Dunes, California', measured: true,
    blurb: 'The Algodones dune field near Glamis, a real off-road riding area. Steep sand ridges up to 70 m high, with flat firm ground between them.',
    g: 9.795, rho: earthAir.rho, a: earthAir.a, tempC: 30, wind: 3.5, sun: { az: 248, el: 30 }, palette: { ink: '#2b2115', accent: '#e2b566' },
    ground: { mu: .58, roll: .11, soft: .7 }, hard: [.8, .03], deep: [.52, .16], rock: null,
    data: { y0: 85, base: 73.1, step: 0.004, nf: 512, sf: 60, fbase: -20, fstep: .02, R: 6371000 },
    sources: [
      { label: 'Height: USGS 3D Elevation Program, 1 m lidar (CA SaltonSea EarthMRI 2021), resampled to 2 m', url: 'https://www.usgs.gov/3d-elevation-program' },
      { label: 'Ground photo: USDA National Agriculture Imagery Program, 30 May 2022, resampled to 1 m', url: 'https://naip-usdaonline.hub.arcgis.com/' }],
    estimates: ['Air density is worked out for 1002 hPa and 30 °C.', 'Tyre grip, rolling drag and softness are estimates. They follow the shape and colour of the ground.', 'Shrubs stand where dark plants show in the photo. Their height and shape are estimates.', 'The photo colours are warmed up to remove haze.', 'How far you can see in blowing dust is an estimate. It changes the view only, not the driving.'] }
};

// ---------- PNG reading without a canvas: exact bytes in every browser, and the same code works in Node ----------
G.unpng = async buf => {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.length), parts = []; let p = 8, w = 0, h = 0, ch = 3;
  while (p < b.length) { const n = v.getUint32(p), t = String.fromCharCode(...b.subarray(p + 4, p + 8)), d = b.subarray(p + 8, p + 8 + n);
    if (t === 'IHDR') { w = v.getUint32(p + 8); h = v.getUint32(p + 12); if (d[8] !== 8 || d[12]) throw Error('png: only 8-bit, not interlaced'); ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[d[9]]; if (!ch) throw Error('png: colour type ' + d[9]); }
    else if (t === 'IDAT') parts.push(d); else if (t === 'IEND') break; p += n + 12; }
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), L = w * ch, o = new Uint8Array(L * h), data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) { const f = raw[y * (L + 1)], s = y * (L + 1) + 1, q = y * L;
    for (let x = 0; x < L; x++) { const A = x >= ch ? o[q + x - ch] : 0, B = y ? o[q + x - L] : 0, r = raw[s + x]; let e = 0;
      if (f === 1) e = A; else if (f === 2) e = B; else if (f === 3) e = A + B >> 1; else if (f === 4) { const C = x >= ch && y ? o[q + x - L - ch] : 0, a = Math.abs(B - C), c = Math.abs(A - C), d = Math.abs(A + B - 2 * C); e = a <= c && a <= d ? A : c <= d ? B : C; }
      o[q + x] = r + e; } }
  for (let i = 0, n = w * h; i < n; i++) { const k = i * ch; data[i * 4] = o[k]; data[i * 4 + 1] = ch > 2 ? o[k + 1] : o[k]; data[i * 4 + 2] = ch > 2 ? o[k + 2] : o[k]; data[i * 4 + 3] = ch === 4 ? o[k + 3] : 255; }
  return { width: w, height: h, data };
};
const fetchPng = async path => { const r = await fetch(path); if (!r.ok) throw Error(path + ' ' + r.status); return G.unpng(await r.arrayBuffer()); };

const hash = (a, b, k) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(k, 2147483629); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
G.hash3 = hash;

G.worldData = async (id, readPng = fetchPng) => {
  const W = G.WORLDS[id]; if (!W) throw Error('unknown world ' + id); const D = W.data, NF = D.nf, SF = D.sf;
  if (W.build) { const b = W.build(); return W.finish(lookups(W, id, b.H, b.HF, b.soft, new Map(), 0, b)); }                // a world made in code (circuit.js)
  const [near, far] = await Promise.all([readPng(`data/${id}/height.png`), readPng(`data/${id}/height-far.png`)]);
  if (near.width !== N || far.width !== NF) throw Error(id + ': unexpected height map size');
  const H = new Float32Array(N * N), HF = new Float32Array(NF * NF), soft = new Uint8Array(N * N), d = near.data, f = far.data, plants = new Map(); let nPlants = 0;
  for (let i = 0; i < H.length; i++) { const k = i * 4, b = d[k + 2]; H[i] = D.base - D.y0 + (d[k] * 256 + d[k + 1]) * D.step; soft[i] = (b >> 4) * 17;
    const v = b & 15; if (v) { const x = (i % N - N / 2 + .5) * S + hash(i, 1, 7) * 2 - 1, z = ((i / N | 0) - N / 2 + .5) * S + hash(i, 2, 7) * 2 - 1, R = v * .15, key = (x + 4096 >> 5) * 1024 + (z + 4096 >> 5);
      if (!plants.has(key)) plants.set(key, []); plants.get(key).push(W.plant ? W.plant(x, z, v, i) : { x, z, r: Math.max(.25, R * .45), h: R * (1 + .5 * hash(i, 3, 7)), wide: R, kind: 'shrub', seed: i }); nPlants++; } }
  // Undo rounding: move each height towards its neighbours' average, never more than half a step from the stored value. Stops 4 mm stairs from shaking the wheels.
  { const Q = H.slice(), lim = D.step * .5; for (let n = 0; n < 3; n++) { const A = H.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1, k = j * N + 1; i < N - 1; i++, k++) { const m = (A[k - 1] + A[k + 1] + A[k - N] + A[k + N]) * .2 + A[k] * .2 - Q[k]; H[k] = Q[k] + (m > lim ? lim : m < -lim ? -lim : m); } } }
  for (let i = 0; i < HF.length; i++) HF[i] = D.fbase - D.y0 + (f[i * 4] * 256 + f[i * 4 + 1]) * D.fstep;
  const w = lookups(W, id, H, HF, soft, plants, nPlants); return W.finish ? W.finish(w) : w;                                 // finish: a world with its own surfaces
};
function lookups(W, id, H, HF, soft, plants, nPlants, extra) {
  const D = W.data, NF = D.nf, SF = D.sf;
  const nearH = (x, z) => {                                     // same triangles as the mesh
    let i = Math.min(N - 1.001, Math.max(0, x / S + N / 2 - .5)), j = Math.min(N - 1.001, Math.max(0, z / S + N / 2 - .5));
    const a = i | 0, b = j | 0; i -= a; j -= b; const k = b * N + a, h00 = H[k], h10 = H[k + 1], h01 = H[k + N], h11 = H[k + N + 1];
    return i + j < 1 ? h00 + i * (h10 - h00) + j * (h01 - h00) : h11 + (1 - i) * (h01 - h11) + (1 - j) * (h10 - h11);
  };
  const farH = (x, z) => {
    let i = Math.min(NF - 1.001, Math.max(0, x / SF + NF / 2 - .5)), j = Math.min(NF - 1.001, Math.max(0, z / SF + NF / 2 - .5)); const a = i | 0, b = j | 0; i -= a; j -= b; const k = b * NF + a;
    return (HF[k] * (1 - i) + HF[k + 1] * i) * (1 - j) + (HF[k + NF] * (1 - i) + HF[k + NF + 1] * i) * j;
  };
  const ground = (x, z) => { const e = Math.max(Math.abs(x), Math.abs(z)); if (e <= HALF) return nearH(x, z);   // outside the sharp map: slide over to the coarse one
    const t = Math.min(1, (e - HALF) / 350), k = t * t * (3 - 2 * t); return nearH(x, z) * (1 - k) + farH(x, z) * k; };
  const normal = (x, z) => { const e = 1, a = (ground(x - e, z) - ground(x + e, z)) / (2 * e), c = (ground(x, z - e) - ground(x, z + e)) / (2 * e), m = 1 / Math.hypot(a, 1, c); return [a * m, m, c * m]; };
  const softAt = (x, z) => { let i = Math.min(N - 1.001, Math.max(0, x / S + N / 2 - .5)), j = Math.min(N - 1.001, Math.max(0, z / S + N / 2 - .5)); const a = i | 0, b = j | 0; i -= a; j -= b; const k = b * N + a;
    return ((soft[k] * (1 - i) + soft[k + 1] * i) * (1 - j) + (soft[k + N] * (1 - i) + soft[k + N + 1] * i) * j) / 255; };
  const surface = (x, z) => { const s = softAt(x, z); return { mu: W.hard[0] + (W.deep[0] - W.hard[0]) * s, roll: W.hard[1] + (W.deep[1] - W.hard[1]) * s, soft: s }; };

  const K = W.rock, cache = new Map();
  const cellRock = (i, j) => { const key = i * 4096 + j; let c = cache.get(key); if (c !== undefined) return c; c = null;
    const x = (i + hash(i, j, 12)) * K.cell, z = (j + hash(i, j, 13)) * K.cell;
    if (Math.max(Math.abs(x), Math.abs(z)) < HALF - 4) {
      const group = hash(Math.floor(i / 4), Math.floor(j / 4), 14), s = softAt(x, z);             // rocks come in groups, and rarely in deep sand
      if (hash(i, j, 11) < K.p * (.35 + 1.3 * group) * Math.max(0, 1.25 - 1.5 * s)) { const u = hash(i, j, 15), r = Math.min(K.max, K.min / Math.pow(1 - u * .97, 1 / K.k)); c = { x, z, r, h: r * (.55 + .5 * hash(i, j, 16)), kind: 'rock', seed: key }; }
    }
    cache.set(key, c); return c; };
  const rocks = (x, z, r) => { const out = [], hit = o => { if (o && Math.hypot(o.x - x, o.z - z) <= r + o.r) out.push(o); };
    if (K) { const m = r + K.max; for (let j = Math.floor((z - m) / K.cell); j <= Math.floor((z + m) / K.cell); j++) for (let i = Math.floor((x - m) / K.cell); i <= Math.floor((x + m) / K.cell); i++) hit(cellRock(i, j)); }
    if (nPlants) for (let a = x - r - 1 + 4096 >> 5; a <= x + r + 1 + 4096 >> 5; a++) for (let b = z - r - 1 + 4096 >> 5; b <= z + r + 1 + 4096 >> 5; b++) { const l = plants.get(a * 1024 + b); if (l) l.forEach(hit); }
    return out; };
  return { id, ground, normal, surface, rocks, HALF, y0: D.y0, H, HF, N, S, NF, SF, soft, softAt, plants: nPlants, extra };
}
}
