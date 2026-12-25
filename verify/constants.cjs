// World numbers against published measurements. Every expected value is worked out here; sources in the notes.
const L = require('./lib.cjs'), { row } = L; L.load(process.argv[2], ['util', 'worlds']); const W = G.WORLDS, Ru = 8.314462618, D = Math.PI / 180;
// gravity of a turning, flattened planet at a latitude and radius: central term, J2, spin
const grav = (GM, J2, Re, w, lat, r) => { const s = Math.sin(lat * D), c = Math.cos(lat * D), q = (Re / r) ** 2, gr = GM / r ** 2 * (1 - 1.5 * J2 * q * (3 * s * s - 1)) - w * w * r * c * c, gt = GM / r ** 2 * 3 * J2 * q * s * c + w * w * r * s * c; return Math.hypot(gr, gt); };
{ // Mars: GM 42828.37 km3/s2, J2 1.95661e-3 (Konopliv 2016), radii 3396.19 / 3376.20 km (IAU). Jezero 18.46 N, 2550 m below datum
  const f = (3396.19 - 3376.2) / 3396.19, s = Math.sin(18.46 * D), r = 3396190 * (1 - f * s * s) - 2550, g = grav(4.282837e13, 1.95661e-3, 3396190, 7.088218e-5, 18.46, r);
  row('mars', '-', 'gravity at the site', g, W.mars.g, 'm/s2', { tol: .1, su: .1, kind: 'model', note: 'GM + J2 + spin + height; local anomalies add up to 0.004' });
  const M = (.951 * 44.0095 + .0259 * 28.0134 + .0194 * 39.948 + .00161 * 31.998 + .00058 * 28.01) / (.951 + .0259 + .0194 + .00161 + .00058) / 1000, P = 700, T = W.mars.tempC + 273.15;   // Trainer 2019 mix; MEDA pressures 640 to 780 Pa over a year
  row('mars', '-', 'air density', P * M / Ru / T, W.mars.rho, 'kg/m3', { tol: 10, su: 10, kind: 'model', note: 'MEDA: 625 to 780 Pa over the year, 190 to 250 K over a day' });
  const cp = 735 + (T - 200) * .98 + 2, R = Ru / .0440095; row('mars', '-', 'speed of sound', Math.sqrt(1.333 * Ru / M * T), W.mars.a, 'm/s', { tol: 2, su: 2, kind: 'model', note: 'CO2 at 223 K: cp/cv 1.33 (NIST); microphones on Perseverance: about 240 (Maurice 2022)' }); }
row('moon', '-', 'gravity at the site', 1.626946, W.moon.g, 'm/s2', { tol: .1, su: .0003, kind: 'model', note: 'MEASURED there: Apollo 17 gravimeter, 162694.6 +- 5 mGal at the lander (Talwani)' });
row('moon', '-', 'air density', 0, W.moon.rho, 'kg/m3', { tol: 0, kind: 'model', note: 'about 1e-12 at most' });
{ const lat = 32.97, h = 90, s2 = Math.sin(lat * D) ** 2, g0 = 9.7803253359 * (1 + .00193185265241 * s2) / Math.sqrt(1 - .00669437999013 * s2); row('earth', '-', 'gravity at the site', g0 - 3.086e-6 * h, W.earth.g, 'm/s2', { tol: .1, su: .01, kind: 'model', note: 'WGS84 normal gravity (Somigliana), free-air correction' });
  const P = 101325 * (1 - .0065 * h / 288.15) ** 5.2559, T = W.earth.tempC + 273.15; row('earth', '-', 'air density', P / 287.055 / T, W.earth.rho, 'kg/m3', { tol: 1, su: 2, kind: 'model', note: 'standard atmosphere pressure, dry air; damp air is up to 1% lighter' }); row('earth', '-', 'speed of sound', 331.3 * Math.sqrt(T / 273.15), W.earth.a, 'm/s', { tol: .2, su: .2, kind: 'model' }); }
{ // Titan: GM 8978.14 km3/s2 (Durante 2019), radius 2574.73 km, one turn in 15.945 days
  row('titan', '-', 'gravity at the site', 8.97814e12 / 2574730 ** 2 - (2 * Math.PI / 15.945 / 86400) ** 2 * 2574730, W.titan.g, 'm/s2', { tol: .1, su: .05, kind: 'model', note: 'GM (Durante 2019), equator' });
  // real gas: Z = 1 + B P / (R T). B in cm3/mol near 94 K: N2 from the NIST correlation (Hellmann, Garberoglio and Harvey 2023, doi 10.1063/5.0354088: -181.4 at 93.65 K), N2-CH4 -265, CH4 -480 (extrapolated)
  const aB = [377.901252, -55.4851973, -315.831429, -120.574085, -40.6097668, -5.42293842, -.165143509, -9.11990703e-4, -6.36887692e-7, -7.35438549e-11], bB = [-.27224891, -.103437798, -.414337589, -1.20494828, -2.47526988, -4.22530239, -6.45504579, -9.1645001, -12.3536653, -16.0225414], N2 = T => aB.reduce((s, v, i) => s + v * (T / 100) ** bB[i], 0);
  const y = .0565, B = ((1 - y) ** 2 * N2(93.65) + 2 * y * (1 - y) * -265 + y * y * -480) * 1e-6, P = 146700, T = 93.65, M = (1 - y) * .0280134 + y * .0160425, Z = 1 + B * P / Ru / T;
  row('titan', '-', 'air density', P * M / (Z * Ru * T), W.titan.rho, 'kg/m3', { tol: 1, su: .7, kind: 'model', note: 'cold nitrogen is not an ideal gas; HASI pressure and temperature' });
  row('titan', '-', 'speed of sound', 194.0, W.titan.a, 'm/s', { tol: 1, su: .8, kind: 'model', note: 'MEASURED: Huygens API-V, 194 m/s at the surface (Rosenberg 2007; Hagermann 2007)' }); }
if (W.proxima) row('proxima', '-', 'gravity', NaN, W.proxima.g, 'm/s2', { kind: 'unknown', pass: W.proxima.measured === false && W.proxima.g > 9 && W.proxima.g < 13.5, note: 'least mass 1.06 Earths (Faria 2022), radius not measured: 9.8 to 13 is possible' });
for (const w of Object.values(W)) row(w.id, '-', 'grip, drag and softness labelled as estimates', 1, +(w.estimates || []).some(e => /grip|drag|soft/i.test(e)), '', { kind: 'unknown', tol: 0 });
L.done();
