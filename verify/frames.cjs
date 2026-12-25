// Does the game clock run at real speed on every screen? Uses the step-counting lines of js/main.js as they stand in the commit.
const L = require('./lib.cjs'), fs = require('fs'), path = require('path'), { row } = L, src = fs.readFileSync(path.join(process.argv[2], 'js', 'main.js'), 'utf8');
const a = src.indexOf('  acc += Math.min(dt'), m = /while \(acc >= STEP[^{]*\{[^;]*;[^;]*;/.exec(src);
if (a < 0 || !m) row('-', '-', 'step counter in main.js not found: check by hand', 0, 1, '', { err: 100 });
else { const STEPS = src.slice(a, src.indexOf('while (acc >= STEP', a)) + m[0].replace(/\{[\s\S]*$/, '{ acc -= STEP; n++; }'), before = src.slice(0, a), decl = [...before.matchAll(/^let .*$/gm)].map(q => q[0]).join('\n');
  const f = Function('STEP', 't', `let acc = 0, debt = 0, drift = 0, slack = 0, r = { me: { v: {} } }, inp = {}, ev = {}, held = () => 0; return dt => { ${STEPS}; return n; };`);
  for (const hz of [50, 60, 75, 90, 100, 120, 144, 165, 240]) { const s = f(1 / 120, { speed: 1, auto: 0 }), r = G_rng(5); let n = 0, T = 0; while (T < 60) { const dt = Math.round((1 / hz + (r() - .5) * .0003) * 1e4) / 1e4; T += dt; n += s(dt); } row('-', '-', `game time after 60 s on a ${hz} Hz screen`, T, n / 120, 's', { tol: .1 }); } }
function G_rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
L.done();
