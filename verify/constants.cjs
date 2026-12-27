// World numbers against published measurements. Every expected value is worked out here; sources in the notes.
const L = require('./lib.cjs'), { row } = L; L.load(process.argv[2], ['util', 'worlds']); const W = G.WORLDS, Ru = 8.314462618, D = Math.PI / 180;
{ const lat = 32.97, h = 90, s2 = Math.sin(lat * D) ** 2, g0 = 9.7803253359 * (1 + .00193185265241 * s2) / Math.sqrt(1 - .00669437999013 * s2); row('earth', '-', 'gravity at the site', g0 - 3.086e-6 * h, W.earth.g, 'm/s2', { tol: .1, su: .01, kind: 'model', note: 'WGS84 normal gravity (Somigliana), free-air correction' });
  const P = 101325 * (1 - .0065 * h / 288.15) ** 5.2559, T = W.earth.tempC + 273.15; row('earth', '-', 'air density', P / 287.055 / T, W.earth.rho, 'kg/m3', { tol: 1, su: 2, kind: 'model', note: 'standard atmosphere pressure, dry air; damp air is up to 1% lighter' }); row('earth', '-', 'speed of sound', 331.3 * Math.sqrt(T / 273.15), W.earth.a, 'm/s', { tol: .2, su: .2, kind: 'model' }); }
for (const w of Object.values(W)) row(w.id, '-', 'grip, drag and softness labelled as estimates', 1, +(w.estimates || []).some(e => /grip|drag|soft/i.test(e)), '', { kind: 'unknown', tol: 0 });
L.done();
