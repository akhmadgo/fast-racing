// Suggests medal targets from AI runs: node tests/race.medals.cjs [event id]. Gold sits between the 0.8 and 0.6 drivers, bronze well behind the weakest.
const L = require('./race.lib.cjs');
(async () => {
  const out = {};
  for (const e of G.EVENTS) {
    if (!['trial', 'deliver', 'jump'].includes(e.kind) || (process.argv[2] && process.argv[2] !== e.id)) continue; const q = {};
    for (const s of [1, 0.8, 0.6, 0.45, 0.3, 0.15]) { q[s] = []; for (let seed = 1; seed < 6; seed++) { const r = await L.run({ ...e, medals: e.kind === 'jump' ? { ...e.medals, bronze: e.medals.bronze } : e.medals, limit: 900 }, { skill: s, seed }); q[s].push(r.result?.value ?? NaN); } }
    const mid = s => q[s].filter(isFinite).sort((a, b) => a - b)[Math.floor(q[s].filter(isFinite).length / 2)], r5 = v => Math.round(v / 5) * 5;
    out[e.id] = e.kind === 'jump' ? { gold: Math.floor(mid(0.8)), silver: Math.floor((mid(0.6) + mid(0.45)) / 2), bronze: Math.floor(Math.min(...q[0.3].filter(isFinite)) * 0.8) } : { gold: r5((mid(0.8) + mid(0.6)) / 2), silver: r5((mid(0.45) + mid(0.3)) / 2 + 2), bronze: r5(mid(0.3) * 1.4) };
    const m = out[e.id], up = e.kind === 'jump'; if (up) { m.silver = Math.min(m.silver, m.gold - 2); m.bronze = Math.min(m.bronze, m.silver - 2); } else { m.silver = Math.max(m.silver, m.gold + 5); m.bronze = Math.max(m.bronze, m.silver + 10); }   // always strictly ordered
    console.error(e.id.padEnd(16), Object.entries(q).sort((a, b) => b[0] - a[0]).map(([s, v]) => s + ': ' + v.map(x => x.toFixed(e.kind === 'jump' ? 1 : 0)).join(' ')).join(' | '), JSON.stringify(out[e.id]));
  }
  console.log(JSON.stringify(out));
})();
