// Measures the computer rivals of the single-seater race over many seeds, three processes at most.
// node tools/rivals.cjs [seeds 20] [seats beginner,medium,fast] [helps full] [--root folder] [--from 1] [--json file] [--jobs 3]
const { fork } = require('child_process'), fs = require('fs'), path = require('path');
if (process.send) { const { race } = require('../tests/rivals.lib.cjs'); process.on('message', async o => process.send(o && await race(o))); process.send(null); } else {
  const a = process.argv.slice(2), opt = n => { const i = a.indexOf('--' + n); return i < 0 ? null : a.splice(i, 2)[1]; }, root = opt('root'), from = +(opt('from') || 1), json = opt('json'), many = Math.min(3, +(opt('jobs') || 3)), [n = 20, seats = 'beginner,medium,fast', helps = 'full'] = a, jobs = [], done = [];
  for (const assist of helps.split(',')) for (const who of seats.split(',')) for (let s = 0; s < n; s++) jobs.push({ who, assist, seed: from + s });
  const queue = jobs.slice(), one = () => new Promise(end => { const p = fork(__filename, { env: { ...process.env, ...(root ? { RIVALS_ROOT: root } : {}) } }); p.on('message', r => { if (r) done.push(r); const j = queue.shift(); if (j) p.send(j); else { p.kill(); end(); } }); p.on('exit', c => { if (c) { console.log('a process failed'); process.exitCode = 1; end(); } }); });
  Promise.all(Array.from({ length: many }, one)).then(() => { if (json) fs.writeFileSync(json, JSON.stringify(done)); report(done); });
}
function report(all) {
  const av = (l, f) => l.reduce((x, r) => x + (f(r) || 0), 0) / l.length, f1 = x => x == null ? '-' : x.toFixed(1), f2 = x => x.toFixed(2);
  for (const k of [...new Set(all.map(r => r.assist + ' ' + r.who))]) { const l = all.filter(r => r.assist + ' ' + r.who === k), P = [1, 2, 3, 4, 5, 6].map(p => l.filter(r => r.place === p).length);
    console.log(`\n${k}, ${l.length} races. Places 1..6: ${P.join(' ')}, mean ${f1(av(l, r => r.place))}. Best lap ${f1(av(l, r => r.lap))} s. To the winner ${f1(av(l, r => -r.win))} s, to the next car at the flag ${f1(av(l, r => r.next))} s, rivals first to last ${f1(av(l, r => r.spread))} s`);
    console.log(`  nearest car: median ${f1(av(l, r => r.near))} s, within 3 s ${(100 * av(l, r => r.close)).toFixed(0)}% of the race, within 1.5 s ${(100 * av(l, r => r.close1)).toFixed(0)}%; ${f1(av(l, r => r.news.length))} messages about rivals; in the lead ${f1(av(l, r => r.lead))} s`);
    console.log(`  passes: rivals ${f1(av(l, r => r.passes.rivals))}, by the player ${f1(av(l, r => r.passes.gained))}, on the player ${f1(av(l, r => r.passes.lost))}; side by side ${f1(av(l, r => r.sides))} s`);
    console.log(`  touches: rivals ${f2(av(l, r => r.touches.rivals))}, with the player ${f2(av(l, r => r.touches.me))} (rival's fault ${f2(av(l, r => r.touches.byRival))}), above 3 m/s ${f2(av(l, r => r.touches.hard))}, first 14 s ${f2(av(l, r => r.touches.start))}; damage rivals ${f2(av(l, r => r.hurt))}, player ${f2(av(l, r => r.damage))}`);
    console.log(`  rivals: mistakes ${f1(av(l, r => r.mistakes))}, off the road ${f1(av(l, r => r.offs))} times ${f1(av(l, r => r.off))} s, crashes ${f2(av(l, r => r.crashes))}, out ${f2(av(l, r => r.retired))}; ${f2(av(l, r => r.ms))} ms per rival per second`);
    console.log('  ' + Object.keys(l[0].by).map(n => { const b = r => r.by[n]; return `${n}: place ${f1(av(l, r => b(r).place))} (${Math.min(...l.map(r => b(r).place))} to ${Math.max(...l.map(r => b(r).place))}), lap ${f1(av(l, r => b(r).lap))}, passes ${f1(av(l, r => b(r).passes))}, attacks ${f1(av(l, r => b(r).tries))} (${f1(av(l, r => b(r).won))} worked), covers ${f1(av(l, r => b(r).covers))}, blamed ${f2(av(l, r => b(r).blamed))}, mistakes ${f1(av(l, r => b(r).mistakes))}`; }).join('\n  ')); }
}
