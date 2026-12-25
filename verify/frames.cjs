// Does the game clock run at real speed on every screen? Runs every statement that changes the step counter `acc` in js/main.js, in order, for each game loop.
const L = require('./lib.cjs'), fs = require('fs'), path = require('path'), { row } = L, src = fs.readFileSync(path.join(process.argv[2], 'js', 'main.js'), 'utf8');
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647, starts = [...src.matchAll(/acc \+= [^;]+;/g)]; let k = 0;
for (const s of starts) { k++; const end = src.indexOf('\n}', s.index), body = src.slice(s.index, end), loop = /while \((acc >= STEP[^{]*?)\) \{/.exec(body); if (!loop) { row('-', '-', `game loop ${k}: step loop not found, check by hand`, 0, 1, '', { err: 100 }); continue; }
  const pre = [...body.slice(0, loop.index).replace(/\/\/.*$/gm, '').matchAll(/[^;]*\bacc\b[^;]*;/g)].map(m => m[0]).filter(q => !/^\s*(const|let) was/.test(q)).join('\n');
  const f = Function('STEP', 't', `let acc = 0, n = 0, whole = 0; return dt => { n = 0; ${pre} while (${loop[1]}) { acc -= STEP; n++; } return n; };`);
  for (const hz of [50, 60, 75, 90, 100, 120, 144, 165, 240]) { const g = f(1 / 120, { speed: 1, auto: 0 }), r = rnd(5); let n = 0, T = 0; while (T < 60) { const dt = Math.round((1 / hz + (r() - .5) * .0003) * 1e4) / 1e4; T += dt; n += g(dt); } row('-', '-', `game loop ${k}: game time after 60 s on a ${hz} Hz screen`, T, n / 120, 's', { tol: .1 }); } }
if (!k) row('-', '-', 'step counter in main.js not found: check by hand', 0, 1, '', { err: 100 });
L.done();
