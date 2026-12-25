// node tests/story.tour.test.cjs   The guided tour on the real Moon data and sites: group walking, waiting, talk, questions, launch, save and load.
const { world } = require('./story.lib.cjs'), { hypot, max, min } = Math; let bad = 0, n = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } };
(async () => {
  const W = await world('moon'), make = seed => G.makeTour({ data: W.data, sites: W.s, seed }), DT = 1 / 60;
  ok(G.TOUR.people.length >= 7 && G.TOUR.people.length <= 11 && new Set(G.TOUR.people.map(p => p.name)).size === G.TOUR.people.length, 'a guide and 6 to 10 visitors');
  const lines = []; for (const s of G.TOUR.stops) for (const l of s.lines) { if (Array.isArray(l)) lines.push(l); else { lines.push([l.ask, l.text]); for (const c of l.choices) { ok(c.reply.length > 0, 'answer without a reply'); lines.push(...c.reply, ['player', c.text]); } ok(l.choices.some(c => !c.again), s.id + ' question ends'); } }
  lines.push(...G.TOUR.walk.flat()); for (const [who, t, o] of lines) { ok(t.length <= 175 && !/!|\bgreat\b|perfect|amazing|awesome|[\u{1F300}-\u{1FAFF}]/iu.test(t), who + ' wording: ' + t); if (o?.fact) ok(['measured', 'plausible', 'fiction'].includes(o.fact.label) && (o.fact.label !== 'measured' || /^https:/.test(o.fact.url)), 'fact label: ' + o.fact.text); }
  ok(G.TOUR.stops.length >= 5, 'stops');

  // the player follows the guide, walks off once and comes back. tries every answer when pick < 0
  const play = (T, { pick = 0, stray = false, log = [] } = {}) => {
    const g = T.people[0], pl = { x: g.x, z: g.z }; let t = 0, lastN = 0, off = 0, strays = 0; const r = { jump: 0, wall: 0, lag: 0, spoke: new Set(), looks: 0, frames: 0, crowd: 9, waited: 0, noRoute: 0, leg: 0 };
    for (; t < 4000 && !(T.state === 'done' && !T.line); t += DT) {
      if (stray && strays < 2 && off <= 0 && T.i === 1 + strays && T.state === (strays ? 'show' : 'walk')) { strays++; off = 70; }
      const d = hypot(g.x - pl.x, g.z - pl.z), v = 1.6 * DT; if (off > 0) { off -= DT; if (off > 35) pl.x += v; r.waited += T.away ? DT : 0; if (off < 5) ok(T.away, 'the guide notices that the player is gone'); } else if (d > 5) { pl.x += (g.x - pl.x) / d * v; pl.z += (g.z - pl.z) / d * v; }
      const was = T.people.map(p => [p.x, p.z]), s0 = T.s, i0 = T.i, away = T.away; T.step(DT, pl); if (away && T.away && T.state === 'walk' && T.i === i0) ok(T.s === s0, 'no walking on without the player');
      T.people.forEach((p, i) => { r.jump = max(r.jump, hypot(p.x - was[i][0], p.z - was[i][1]) / DT); if (W.data.rocks(p.x, p.z, 0.2).some(o => o.h > 0.3)) r.wall++; r.lag = max(r.lag, p.lag || 0); if (p.look) r.looks++; if (!Number.isFinite(p.x + p.z + p.y + p.yaw)) r.nan = 1; for (let k = 0; k < i; k++) r.crowd = min(r.crowd, hypot(p.x - T.people[k].x, p.z - T.people[k].z)); }); r.frames += T.people.length;
      if (T.noRoute) r.noRoute = 1; if (T.i !== r.at) { r.at = T.i; r.leg += T.leg || 0; }
      if (T.line && T.line.n !== lastN) { lastN = T.line.n; r.spoke.add(T.line.id); log.push(T.line.text); } if (T.dialog) { const c = T.dialog.choices, k = pick < 0 ? c.findIndex(q => !q.tried) : pick; T.choose(k < 0 || c[k].tried ? c.length - 1 : k); }
    }
    r.t = t; return r;
  };
  const A = [], B = [], C = [], a = make(3), ra = play(a, { pick: -1, log: A }); ok(a.state === 'done', 'finishes'); play(make(3), { pick: -1, log: B }); play(make(4), { pick: -1, log: C }); ok(A.join() === B.join(), 'same seed, same tour'); ok(A.join() !== C.join(), 'another seed, other talk');
  ok(ra.jump < 6, 'nobody jumps: fastest ' + ra.jump.toFixed(1) + ' m/s'); ok(ra.wall === 0, 'nobody stands in a wall: ' + ra.wall); ok(ra.lag < 25, 'nobody gets lost: ' + ra.lag.toFixed(1)); ok(!ra.nan, 'numbers'); ok(ra.crowd > 0.25, 'people keep apart: ' + ra.crowd.toFixed(2)); ok(!ra.noRoute, 'a clear way between all stops'); ok(ra.spoke.size >= G.TOUR.people.length, 'everybody speaks'); ok(ra.looks / ra.frames > 0.5, 'people look at things');
  ok(a.fx.crate === 'delivered' && a.fx.stone === 'out' && a.launch.t > 30 && a.launch.height > 1000, 'crate, stone and launch');
  for (const pick of [0, 1, 2]) { const T = make(9); play(T, { pick }); ok(T.state === 'done', 'answers ' + pick); }
  const S = make(5), rs = play(S, { stray: true }); ok(S.state === 'done' && rs.waited > 10, 'waits and goes on after the player returns');
  { const T = make(6), g = T.people[0]; for (let t = 0; t < 1200; t += DT) T.step(DT, { x: g.x + 300, z: g.z }); ok(T.state !== 'done' && T.i === 0 && T.objective.text.length < 110, 'waits for as long as it takes'); }
  // save and load every 20 s must give the same tour from there on
  { const L1 = [], L2 = []; play(make(8), { log: L1 }); let T = make(8), next = 20; const pl = { x: T.people[0].x, z: T.people[0].z }; let last = 0, saves = 0;
    for (let t = 0; t < 4000 && !(T.state === 'done' && !T.line); t += DT) { const q = T.people[0], d = hypot(q.x - pl.x, q.z - pl.z); if (d > 5) { pl.x += (q.x - pl.x) / d * 1.6 * DT; pl.z += (q.z - pl.z) / d * 1.6 * DT; } T.step(DT, pl); if (T.line && T.line.n !== last) { last = T.line.n; L2.push(T.line.text); } if (T.dialog) T.choose(T.dialog.choices[0].tried ? T.dialog.choices.length - 1 : 0);
      if (t > next) { next += 20; saves++; const o = JSON.parse(JSON.stringify(T.save())), k = make(8); ok(k.load(o) && JSON.stringify(k.save()) === JSON.stringify(o), 'save and load ' + t.toFixed(0)); T = k; } } ok(L1.join() === L2.join(), 'same words after ' + saves + ' loads'); }
  // inside the mission: questions, action key, save and load through the mission
  { const w = { x: 0, z: 0, state: 'idle' }, ctx = { walker: w, mode: 'walk', spots: W.s.spots, sites: W.s, robots: {}, world: 'moon', data: W.data }; let m = G.makeMission('tour', ctx), asked = 0, loads = 0; ok(m.tour && m.objective.text.length <= 110, 'mission starts the tour');
    for (let t = 0; t < 3000 && m.state === 'active'; t += DT) { const T = m.tour, g = T.people[0]; w.x = g.x + 1; w.z = g.z + 1; m.step(DT, ctx); if (m.tour?.canSkip) m.tour.skipWalk(); if (m.dialog) { asked++; m.choose(m.dialog.choices.length - 1); } if ((t / DT | 0) % 1500 === 1499 && m.state === 'active') { const o = m.save(), k = G.makeMission('tour', ctx); ok(k.load(o) && JSON.stringify(k.save()) === JSON.stringify(o), 'mission save and load'); m = k; loads++; } }
    ok(m.state === 'done' && asked === 4 && loads > 8, `mission ends: ${m.state}, ${asked} questions, ${loads} loads`); }
  // skipping the walks, and talking to visitors
  { const T = make(2); let pl = { x: T.people[0].x, z: T.people[0].z }, t = 0; const talked = new Set(); for (; t < 2500 && !(T.state === 'done' && !T.line); t += DT) { T.step(DT, pl); if (T.canSkip) { pl = T.skipWalk(); ok(hypot(pl.x - T.people[0].x, pl.z - T.people[0].z) < 14 && !W.data.rocks(pl.x, pl.z, 0.4).some(o => o.h > 0.3), 'skip puts the player with the group'); } if (T.dialog) T.choose(T.dialog.choices.length - 1); }
    ok(T.state === 'done', 'done with skipping'); for (const p of T.people.slice(1)) { for (let k = 0; k < 900 && !(T.prompt && T.beside() === p); k++) T.step(DT, { x: p.x + 0.85, z: p.z }); if (T.interact()) talked.add(p.id); } ok(talked.size >= 6, 'visitors answer: ' + talked.size); console.log(`with every walk skipped: ${(t / 60).toFixed(1)} min`); }
  console.log(`full tour: ${(ra.t / 60).toFixed(1)} min, ${ra.leg.toFixed(0)} m on foot, ${A.length} lines. stops: ${a.stops.map(s => s.used).join(', ')}`); if (a.missing.length) console.log('stand-in stops (site not in the repo yet): ' + a.missing.join(', '));
  console.log(bad ? `${bad} FAILED of ${n}` : `all ${n} checks passed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
