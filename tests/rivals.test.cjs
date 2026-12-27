// The computer rivals of the single-seater (js/rivals.js): close racing, no rough driving, five different characters, same seed same race. node tests/rivals.test.cjs
// A short version of tools/rivals.cjs, which measures many more races.
const { race, L, sum } = require('./rivals.lib.cjs');
let bad = 0, n = 0; const ok = (c, m, x = '') => { n++; if (!c) { bad++; console.log('FAIL', m, x); } };
(async () => {
  // characters: every driver has one, and no two are alike
  const list = Object.entries(G.RIVALS), gp = G.EVENTS.find(e => e.id === 'circuit-gp'); ok(gp.rivals.every(([id]) => G.RIVALS[id] && G.DRIVERS[id]), 'every rival of the race has a character');
  const top = k => list.slice().sort((a, b) => b[1][k] - a[1][k])[0][0], low = k => list.slice().sort((a, b) => a[1][k] - b[1][k])[0][0];
  ok(top('late') === 'mira' && top('cut') === 'kesi' && top('fast') === 'nadia' && low('nerve') === 'nadia' && top('defend') === 'rafa' && top('room') === 'ilya' && low('attack') === 'ilya', 'the characters fit what the game says about the drivers');

  const near = [], R = []; let worst = 0;
  const plan = [['beginner', 'full', 1], ['beginner', 'full', 2], ['medium', 'full', 1], ['medium', 'full', 2], ['fast', 'full', 1], ['fast', 'some', 2], ['fast', 'off', 1]];
  for (const [who, assist, seed] of plan) { const at = new Map(), r = await race({ who, assist, seed, watch: ev => { for (const u of ev.units) { const v = u.vehicle, k = at.get(u); if (k && !u.gone && !v.hits?.length) worst = Math.max(worst, Math.hypot(v.x - k[0], v.z - k[1])); at.set(u, [v.x, v.z]); } } }); R.push(r);
    console.log(`${who}, help ${assist}, seed ${seed}: place ${r.place}, within 3 s ${(r.close * 100).toFixed(0)}%, passes ${r.passes.rivals}/${r.passes.gained}/${r.passes.lost}, touches ${r.touches.rivals}/${r.touches.me} (by rivals ${r.touches.byRival}), mistakes ${r.mistakes}, ${r.ms.toFixed(2)} ms`); }
  const tot = f => sum(R.map(f)), by = f => tot(r => sum(Object.values(r.by).map(f)));
  ok(R.every(r => r.time && r.place >= 1), 'the player finishes'); ok(tot(r => r.retired) === 0, 'no rival drops out'); ok(tot(r => r.crashes) <= 1, 'rivals do not crash', tot(r => r.crashes));
  ok(tot(r => r.close) / R.length > .85, 'a car is within 3 s for most of the race', tot(r => r.close) / R.length);
  ok(tot(r => r.touches.byRival) <= 2, 'rivals do not drive into the player', tot(r => r.touches.byRival)); ok(tot(r => r.touches.rivals) <= 4, 'rivals do not drive into each other', tot(r => r.touches.rivals)); ok(tot(r => r.touches.start) <= 3, 'a clean start', tot(r => r.touches.start));
  ok(tot(r => r.passes.rivals) >= 7, 'rivals pass each other', tot(r => r.passes.rivals)); ok(by(b => b.tries) >= 14 && by(b => b.won) >= 1, 'they plan attacks', by(b => b.tries) + ' ' + by(b => b.won)); ok(tot(r => r.mistakes) >= 4 && tot(r => r.mistakes) <= 45, 'some mistakes, not many', tot(r => r.mistakes));
  ok(R.filter(r => r.who === 'fast').every(r => r.place <= 3 && r.win > -4), 'a fast driver is at the front, but not alone', R.filter(r => r.who === 'fast').map(r => r.place + ' ' + r.win.toFixed(1)).join()); ok(R.filter(r => r.who === 'beginner').every(r => r.win > -30), 'a beginner is not left behind');
  ok(R.every(r => r.news.length <= 8), 'few messages', R.map(r => r.news.length).join()); ok(worst < 1, 'nobody jumps (a finished car is parked in its box)', worst.toFixed(2));
  ok(Math.min(...R.map(r => r.ms)) < 1.2, 'cheap to compute, ms of processor time for a rival and a second', R.map(r => r.ms.toFixed(2)).join());

  // same seed, same race: also after another race, and it starts from nothing each time
  const key = r => JSON.stringify([r.time, r.place, Object.values(r.by).map(b => b.time), r.says]), again = await race({ who: 'fast', assist: 'full', seed: 1 }); ok(key(again) === key(R[4]), 'the same seed gives the same race');
  // a slow person on the narrow street track, help on Normal: the field drives at that pace, without anything sudden
  const human = require('./formula.human.cjs'), street = G.EVENTS.find(e => e.id === 'castelmira-gp'), data = await L.worldData('castelmira'), mk = o => G.makeEvent(street, { data, env: L.env('castelmira'), seed: 3, ...o });
  { const ev = mk({ assist: 'some' }), me = ev.units.find(u => u.player), h = human(ev, me, { seed: 3, lead: .4, care: .5 }), was = new Map(); let t = 0, n = 0, rate = 0, low = 1, down = 0;
    while (t < 400 && ev.state !== 'done') { const i = ev.state === 'running' ? h(1 / 120) : { gas: 0, brake: 0, steer: 0 }; down = me.vehicle.state === 'crashed' ? down + 1 : 0; ev.step(1 / 120, down === 180 ? { ...i, recover: true } : i); t += 1 / 120; if (++n % 60 === 0) for (const u of ev.units) if (u !== me && u.ai?.mind?.base !== undefined) { const b = u.ai.mind.base, k = was.get(u); if (k !== undefined) rate = Math.max(rate, Math.abs(b - k) * 2); was.set(u, b); low = Math.min(low, b); } }
    const T = ev.result?.table || [], y = T.findIndex(x => x.player), gap = y > 0 ? T[y].time - T[y - 1].time : 0; ok(y >= 0 && T[y].time && gap < 15, 'a beginner stays with the field', `${y + 1} ${gap} ${ev.state} ${t.toFixed(0)} ${me.s.toFixed(0)} ${T.length}`); ok(low < -.5, 'the rivals slow down for a beginner', low); ok(rate <= .12, 'the pace changes slowly', rate); console.log(`beginner, help some, street track: place ${y + 1}, ${gap.toFixed(1)} s behind the car in front, slowest pace ${low.toFixed(2)}`); }
  // who asks for it: the driver's own setting, or online the host, whatever this computer is set to
  const two = [{ id: 1, name: 'A', control: 'me' }, { id: 100, name: 'Mira', driver: 'mira', skill: .5, control: 'remote' }];
  ok(!mk({ assist: 'full' }).easy && !mk({ assist: 'off' }).easy && mk({ players: two, easy: true, assist: 'full' }).easy && !mk({ players: two, assist: 'some' }).easy, 'online the host decides');
  console.log(bad ? `${bad} of ${n} rival checks failed` : `rivals: ${n} checks passed`); process.exit(bad ? 1 : 0);
})();
