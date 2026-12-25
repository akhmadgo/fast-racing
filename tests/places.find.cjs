// Finds flat ground for the sites on the real height data. node tests/places.find.cjs <world> [site,site] : prints x, z, yaw. Sites not named keep their place.
const { world, courses } = require('./places.lib.cjs'), h = Math.hypot;
const NEAR = { 'earth-mast': [300, 500], 'earth-rover': [500, 800], 'moon-crate': [70, 150], 'moon-digs': [500, 900], 'titan-lamp': [400, 700], 'titan-wreck': [500, 900], 'proxima-relay': [200, 400], 'proxima-ridge': [500, 900], 'mars-solar': [160, 420], 'mars-farm': [150, 400], 'earth-ship': [250, 1400], 'moon-plant': [200, 600] };
(async () => {
  const id = process.argv[2], only = process.argv[3]?.split(','), data = await world(id); if (!data) return console.log('no data for ' + id);
  const flat = { ground: () => 0 }, F = G.sitesData(id, flat), lines = courses(id, data).flatMap(c => c.pts.filter((_, i) => i % 5 === 0)), done = [], base = G.SITES[id][0], mines = [].concat(G.MINES?.[id] || []);
  for (const s of G.SITES[id]) if (only && !only.includes(s.id)) done.push(s);
  for (const s of G.SITES[id]) { if (only && !only.includes(s.id)) continue;
    const parts = G.SITE_PARTS[s.id], solids = F.all.filter(o => o.site === s.id).map(o => { const q = F.local(s, o.x, o.z); return [...q, o.r]; }).filter((_, i, a) => i % Math.ceil(a.length / 90) === 0), pads = parts.filter(p => p.k === 'pad'), ext = Math.max(...solids.map(q => h(q[0], q[1])), 8);
    const G0 = data.ground, cand = [], big = s.id === base.id ? 420 : 900, step = 14, W = (x, z, a, q) => [x + q[0] * Math.cos(a) + q[1] * Math.sin(a), z + q[1] * Math.cos(a) - q[0] * Math.sin(a)];
    for (let x = -big; x <= big; x += step) for (let z = -big; z <= big; z += step) { if (h(x, z) > 890) continue; const D = h(x - base.x, z - base.z), n = NEAR[s.id]; if (s !== base && (n ? D < n[0] || D > n[1] : D < 150 || D > 900)) continue;
      if (done.some(o => h(o.x - x, o.z - z) < (s.id === 'moon-crate' && o === base ? 70 : 150))) continue; if (mines.some(m => h(m.x - x, m.z - z) < (m.r || 75) + ext + 60)) continue;
      let lo = 1e9, hi = -1e9; for (let a = 0; a < 6.28; a += .8) for (const r of [6, 14, 24]) if (r < ext + 6) { const g = G0(x + Math.cos(a) * r, z + Math.sin(a) * r); lo = Math.min(lo, g); hi = Math.max(hi, g); } cand.push([hi - lo, x, z]); }
    cand.sort((a, b) => a[0] - b[0]); let best = [1e9];
    for (const [, x, z] of cand.slice(0, s.id === 'earth-ship' ? 1500 : 260)) for (let a = 0; a < 6.2; a += s.id === 'moon-track' ? .2 : .5236) { let c = 0;
      if (lines.some(l => h(l[0] - x, l[1] - z) < ext + 95 && solids.some(q => { const w = W(x, z, a, q); return h(w[0] - l[0], w[1] - l[1]) < 90; }))) continue;
      for (const p of pads) { let lo = 1e9, hi = -1e9; const e = p.R || p.hw, f = p.R || p.hl; for (let i = -1; i <= 1; i += .25) for (let j = -1; j <= 1; j += .25) { if (p.R && h(i, j) > 1) continue; const w = W(x, z, a, [p.x + i * e, p.z + j * f]), g = G0(w[0], w[1]); lo = Math.min(lo, g); hi = Math.max(hi, g); } c += Math.max(0, hi - lo - .5) * 2 + (hi - lo) * .5; }
      let sl = 0; for (const q of solids) { const w = W(x, z, a, q), t = h(G0(w[0] + 2, w[1]) - G0(w[0] - 2, w[1]), G0(w[0], w[1] + 2) - G0(w[0], w[1] - 2)) / 4; sl = Math.max(sl, t); } c += sl * 12;
      if (s.id === 'moon-track') { let lo = 1e9, hi = -1e9; for (let t = -80; t <= 80; t += 4) { const w = W(x, z, a, [0, t]), g = G0(w[0], w[1]); lo = Math.min(lo, g); hi = Math.max(hi, g); } c += (hi - lo) * 3; }
      if (data.rocks(x, z, Math.min(ext, 30)).filter(r => r.r > .9).length) c += .4; if (data.surface) c += data.surface(x, z).soft * .6; c += (Math.max(Math.abs(x), Math.abs(z)) / 900) * .3;
      if (c < best[0]) best = [c, x, z, +a.toFixed(3), sl]; }
    if (best.length < 2) { console.log(s.id, 'NO PLACE'); done.push(s); continue; }
    Object.assign(s, { x: best[1], z: best[2], yaw: best[3] }); done.push(s); if (process.argv.includes('--write')) { const f = require('path').join(__dirname, '../js/sites.js'), fs = require('fs'), t = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, t.replace(new RegExp("(S\\('" + s.id + "', '[^']*', '[^']*', )[-\\d.]+, [-\\d.]+, [-\\d.]+"), `$1${best[1]}, ${best[2]}, ${best[3]}`)); } console.log(`${s.id}  ${best[1]}, ${best[2]}, ${best[3]}   score ${best[0].toFixed(2)} steepest ${(Math.atan(best[4]) * 57.3).toFixed(1)} deg`); }
})();
