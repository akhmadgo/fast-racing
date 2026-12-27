// Runs beside the game (a worker): fetches and unpacks one stretch of the detailed circuit, so that the picture does not stall while driving.
// The format of the .bin.gz files is written by pack() in tools/blender/common.py.
const TYPE = { position: Float32Array, normal: Int8Array }, WIDE = { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array };
const rows = (u, o, n, w, bits) => {                          // puts one attribute together again: every component is a row of differences, low bytes first
  const a = new WIDE[bits](n * w); for (let c = 0; c < w; c++) { let v = 0; for (let i = 0; i < n; i++) { let d = 0; for (let b = 0; b < bits; b++) d |= u[o + b * n + i] << 8 * b; v += d; a[i * w + c] = v; v = a[i * w + c]; } o += n * bits; } return a; };
async function shapes(url) {
  const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status); let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2); if (h[0] === 31 && h[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const jl = new DataView(b).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, jl))), u = new Uint8Array(b, 4 + jl), out = {};
  for (const [name, m] of Object.entries(J)) { const o = out[name] = { kind: m.kind, a: {} }; for (const [k, [at, n, w, bits]] of Object.entries(m.a)) { const v = rows(u, at, n, w, bits);
      if (k === 'position') { const s = new Int16Array(v.buffer), f = new Float32Array(n * 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { const c = i % 3, x = f[i] = s[i] / 32767 * m.size + m.mid[c]; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; } o.a[k] = { v: f, w: 3 }; const c = [0, 1, 2].map(i => (lo[i] + hi[i]) / 2); o.ball = [...c, Math.hypot(hi[0] - c[0], hi[1] - c[1], hi[2] - c[2])]; }
      else o.a[k] = { v: k === 'normal' ? new Int8Array(v.buffer) : v, w }; } }
  return out; }
async function grey(url) {                                    // a black and white picture as plain bytes
  const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); const p = x.getImageData(0, 0, b.width, b.height).data, o = new Uint8Array(b.width * b.height); for (let i = 0; i < o.length; i++) o[i] = p[i * 4]; return { d: o, w: b.width, h: b.height }; }
onmessage = async e => { const { i, dir, n } = e.data; try { const [set, sun] = await Promise.all([shapes(`${dir}s${n}.bin.gz`), grey(`${dir}s${n}.webp`)]), move = [sun.d.buffer]; for (const o of Object.values(set)) for (const a of Object.values(o.a)) move.push(a.v.buffer); postMessage({ i, set, sun }, move); } catch (err) { postMessage({ i, error: String(err?.message || err) }); } };
