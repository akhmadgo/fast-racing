// Suggests medal targets from AI runs: node tests/race.medals.cjs [event id]. Gold sits between the 0.8 and 0.6 drivers, bronze well behind the weakest.
const L = require('./race.lib.cjs');
const cp = require('child_process'), ids = G.EVENTS.filter(e => ['trial', 'deliver', 'jump'].includes(e.kind)).map(e => e.id);
if (!process.argv[2]) Promise.all(ids.map(id => new Promise(done => { let t = ''; const p = cp.spawn(process.execPath, [__filename, id], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', d => t += d); p.on('close', () => done(JSON.parse(t))); }))).then(a => console.log(JSON.stringify(Object.assign({}, ...a))));
else (async () => {
  const out = {};
  for (const e of G.EVENTS) {
    if (!['trial', 'deliver', 'jump'].includes(e.kind) || (process.argv[2] && process.argv[2] !== e.id)) continue; const q = {};
    for (const s of [1, 0.8, 0.6, 0.45, 0.3, 0.15]) { q[s] = []; for (let seed = 1; seed < 6; seed++) { const r = await L.run({ ...e, medals: e.kind === 'jump' ? { ...e.medals, bronze: e.medals.bronze } : e.medals, limit: 900 }, { skill: s, seed }); q[s].push(r.result?.value ?? NaN); } }
    const mid = s => q[s].filter(isFinite).sort((a, b) => a - b)[Math.floor(q[s].filter(isFinite).length / 2)], r5 = v => Math.round(v / 5) * 5;
    out[e.id] = e.kind === 'jump' ? { gold: Math.floor(mid(0.8) * 0.88), silver: Math.floor((mid(0.6) + mid(0.45)) / 2), bronze: Math.floor(Math.min(...q[0.3].filter(isFinite)) * 0.8) } : { gold: r5((mid(0.8) + mid(0.6)) / 2), silver: r5((mid(0.45) + mid(0.3)) / 2 + 2), bronze: r5(mid(0.3) * 1.4) };
    const m = out[e.id], up = e.kind === 'jump'; if (up) { m.silver = Math.min(m.silver, m.gold - 2); m.bronze = Math.min(m.bronze, m.silver - 2); } else { m.silver = Math.max(m.silver, m.gold + 5); m.bronze = Math.max(m.bronze, m.silver + 10); }   // always strictly ordered
    // slack: within a few percent, mostly on the easier side, take the value furthest from any AI run, so small physics changes do not flip a medal
    const step = up ? 0.5 : 1, cap = up ? 0.5 : 2, reach = up ? 0.12 : 0.05, all = Object.values(q).flat().filter(isFinite);
    for (const k of ['gold', 'silver', 'bronze']) {
      let best = [-1e9, m[k]]; for (let v = Math.ceil(m[k] * (1 - (up ? reach : 0.01)) / step) * step; v <= m[k] * (1 + (up ? 0.02 : reach)); v += step) { const score = Math.min(cap, ...all.map(a => Math.abs(a - v))) / cap - 0.3 * Math.abs(v - m[k]) / (m[k] * reach); if (score > best[0]) best = [score, v]; }
      m[k] = best[1];
    }
    console.error(e.id.padEnd(16), Object.entries(q).sort((a, b) => b[0] - a[0]).map(([s, v]) => s + ': ' + v.map(x => x.toFixed(e.kind === 'jump' ? 1 : 0)).join(' ')).join(' | '), JSON.stringify(out[e.id]));
  }
  console.log(JSON.stringify(out));
})();
