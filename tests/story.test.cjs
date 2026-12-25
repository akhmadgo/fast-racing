// node tests/story.test.cjs [mission ids]   Rules of the story data, every branch, save and load at every step, then a full play-through with real physics.
const { Bot, world, standins } = require('./story.lib.cjs'), only = process.argv.slice(2);
let bad = 0, n = 0; const ok = (c, t) => { n++; if (!c) { bad++; console.log('FAIL', t); } return c; };
const { hypot, max, min } = Math, all = [];
const walkSteps = (def, f) => { const go = (s, p) => { f(s, p); (s.choices || []).forEach((c, i) => (c.steps || []).forEach(q => go(q, `${p}/${s.id}[${i}]`))); }; def.steps.forEach(s => go(s, def.id)); };
const plain = m => { const { ctx, ...o } = m.save(); return JSON.stringify([o, m.objective, m.dialog, m.gauges]); };

(async () => {
  // ---- text and structure
  const ids = new Set(G.MISSIONS.map(m => m.id)), TYPES = ['goto', 'talk', 'use', 'carry', 'drive', 'fly', 'choice', 'survive', 'travel', 'tour'], BAN = /starship|optimus|tesla|spacex|\bperfect|\bgreat\b|excellent|amazing|awesome|[\u{1F300}-\u{1FAFF}]|!/iu;
  ok(ids.size === G.MISSIONS.length && ids.size >= 12, 'at least 12 missions with unique ids'); let puzzles = 0;
  for (const def of G.MISSIONS) {
    ok(def.title && def.brief && def.brief.length <= 110 && def.reward && def.start && def.needs.every(k => ids.has(k)), def.id + ' header'); const seen = new Set(); if (def.steps.some(s => s.robot)) puzzles++;
    for (const t of [def.title, def.brief, def.reward]) ok(!BAN.test(t), `${def.id} wording: ${t}`);
    walkSteps(def, (s, p) => {
      ok(TYPES.includes(s.type), `${p}/${s.id} type`); ok(!seen.has(p + s.id), `${p}/${s.id} twice`); seen.add(p + s.id);
      for (const t of [s.text, s.text2]) if (t !== undefined) { ok(t.length <= 110, `${p}/${s.id} text ${t.length} characters`); ok(/[.!?"]$/.test(t), `${p}/${s.id} text has no full stop`); }
      ok(!!s.text, `${p}/${s.id} has no text`); if (s.type === 'fly') ok(G.WORLDS[def.world]?.drone !== false, `${p}/${s.id} drone on a world without air`);
      const said = [...(s.say || []), ...(s.radio ? [s.radio] : []), ...(s.choices || []).flatMap(c => [...(c.reply || []), ['', c.text]])]; for (const [, l] of said) ok(!BAN.test(l) && l.length <= 170, `${p}/${s.id} line: ${l}`);
      if (s.type === 'choice') { ok(s.choices.some(c => c.ok), `${p}/${s.id} has no way on`); if (!s.free) ok(s.choices.some(c => !c.ok) && s.choices.filter(c => !c.ok).every(c => c.steps?.length && c.reply?.length), `${p}/${s.id} wrong answers need consequences`); }
    });
  }
  ok(puzzles >= 3, 'three robot puzzles'); const done = new Set(); for (let k = 0; k < 99; k++) for (const m of G.MISSIONS) if (m.needs.every(q => done.has(q))) done.add(m.id); ok(done.size === ids.size, 'every mission can be unlocked'); ok(G.MISSIONS.filter(m => !m.needs.length && !m.optional).length === 1, 'one first mission');

  // ---- every branch, saving and loading before every single action. The player is placed at each target.
  let saves = 0, paths = 0;
  for (const def of G.MISSIONS) {
    if (def.optional) continue;                                      // the tour has its own test, story.tour.test.cjs
    const W = await world(def.world), robots = Object.fromEntries((def.robots || []).map(r => { const q = W.s.spots.find(s => s.id === r.spot); ok(q, `${def.id} robot spot ${r.spot}`); return [r.id, { id: r.id, x: q?.x, z: q?.z }]; }));
    const used = new Set(), endings = new Set(); let more = true;
    for (let run = 0; run < 12 && more; run++) {                    // each run prefers answers nobody has tried yet
      const walker = { x: 0, z: 0, state: 'idle' }, ctx = { walker, vehicle: null, mode: 'walk', robots, spots: W.s.spots, world: def.world, data: W.data, clock: 0 }; let m = G.makeMission(def, ctx), i = 0;
      const act = () => {
        const s = m.cur; if (m.dialog) { const c = m.dialog.choices; if (!c) return m.choose(0); let k = c.findIndex((_, q) => !used.has(`${s.id}${m.stepId}:${q}`)); if (k < 0) k = s.choices.findIndex(q => q.ok); used.add(`${s.id}${m.stepId}:${k}`); return m.choose(k); }
        if (m.travel) return m.arrive(); const g = m.target(); if (!ok(g || s.type === 'choice', `${def.id}/${s.id} no target`)) return; if (g) { walker.x = g.x; walker.z = g.z; }
        ctx.mode = s.type === 'drive' ? 'drive' : s.type === 'fly' ? 'fly' : 'walk'; ctx.vehicle = ctx.mode === 'walk' ? null : { kind: ctx.mode === 'fly' ? 'drone' : 'quad', x: g.x, z: g.z, state: 'ready' };
        m.step(0.5, ctx); if (m.cur === s && !m.dialog && !m.travel) m.interact();
      };
      for (; i < 4000 && m.state === 'active'; i++) {
        const a = plain(m), o = m.save(), k = G.makeMission(def, ctx); ok(k.load(JSON.parse(JSON.stringify(o))), 'load'); if (plain(k) !== a) { ok(false, `${def.id} ${m.stepId} save and load differ`); break; } saves++; m = k; act();   // go on with the loaded copy
      }
      ok(m.state === 'done', `${def.id} run ${run} stuck at ${m.stepId} ${m.cur?.id}`); if (m.flags.ending) endings.add(m.flags.ending); paths++;
      more = false; const walkC = (s, id) => (s.choices || []).forEach((c, q) => { if (!used.has(`${s.id}${id}:${q}`)) more = true; }); def.steps.forEach((s, q) => walkC(s, String(q)));
    }
    ok(!more, def.id + ' has answers no run reached'); if (def.id === 'p2') ok(endings.size === 2, 'two endings reached');
    // a time limit fails the step, retry starts it again
    const lim = def.steps.findIndex(s => s.limit); if (lim >= 0) { const ctx = { walker: { x: 0, z: 0 }, mode: 'walk', robots, spots: W.s.spots, world: def.world }, m = G.makeMission(def, ctx); m.i = lim; m.enter(); m.step(def.steps[lim].limit + 1, ctx); ok(m.state === 'failed' && m.why, def.id + ' time limit'); ok(m.retry() && m.state === 'active' && m.i === lim, def.id + ' retry'); }
  }

  // ---- progress, save game, side finds
  const mem = {}; globalThis.localStorage ??= { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }; G.Story.reset(); ok(G.Story.available()[0].id === 'e1' && G.Story.available().length === 1, 'fresh start');
  { const W = await world('earth'), ctx = { walker: { x: 0, z: 0 }, mode: 'walk', spots: W.s.spots, robots: {}, world: 'earth' }, m = G.makeMission('e1', ctx); G.Story.keep(m); G.Story.load(); ok(G.Story.resume(ctx)?.def.id === 'e1', 'resume'); m.state = 'done'; const r = G.Story.complete(m); ok(r.unlocked[0].id === 'e2' && !G.Story.resume(ctx), 'complete unlocks the next'); }
  { const m = { def: G.Story.mission('p2'), state: 'done', time: 1, flags: { ending: 'home', cargo: 'seeds' } }, e = G.Story.complete(m).ending; ok(e.title === G.STORY.endings.home.title && e.text.includes('seed box'), 'ending remembers the cargo'); }
  const F = G.STORY.finds; ok(F.length >= 12 && new Set(F.map(f => f.id)).size === F.length, 'at least 12 finds');
  for (const w of new Set(F.map(f => f.world))) { const W = await world(w); G.Story.place(w, W.data, W.s); }
  for (const f of F) { ok(/^https:/.test(f.url) && f.text.length <= 220 && !BAN.test(f.text), 'find ' + f.id); const W = await world(f.world), D = W.data; ok(Math.abs(f.x) < 1300 && Math.abs(f.z) < 1300 && !D.rocks(f.x, f.z, 1).length && D.normal(f.x, f.z)[1] > 0.93, `find ${f.id} stands on open, walkable ground`);
    ok(W.s.spots.every(s => hypot(s.x - f.x, s.z - f.z) > 25) && F.every(q => q === f || q.world !== f.world || hypot(q.x - f.x, q.z - f.z) > 40), `find ${f.id} is apart from sites and other finds`); ok(G.Story.collect(f.world, f.x + 2, f.z)?.id === f.id && !G.Story.collect(f.world, f.x, f.z), 'collect once ' + f.id); }
  G.Story.reset();
  console.log(`rules and branches: ${n} checks, ${bad} failed. ${paths} logic runs, ${saves} save and load points.`);

  // ---- full play-through with the real walker, vehicles, drone, buildings and rocks
  console.log('\nmission  world    steps  choices  time      walked  driven  falls crashes  result');
  for (const def of G.MISSIONS) {
    if (only.length && !only.includes(def.id)) continue;
    const W = await world(def.world), b = new Bot(W, def), m = b.m, t0 = Date.now(); ok(b.vs.length === def.vehicles.length, def.id + ' parking'); let read = 0, why = '';
    for (let i = 0; i < 400 && m.state === 'active'; i++) {
      const s = m.cur, g = m.target(), id = m.stepId;
      if (m.dialog && m.tour) { b.t += 6; const d = m.dialog; m.choose(max(0, d.choices.findIndex(c => !c.tried))); continue; }
      if (m.dialog) { const d = m.dialog, words = [...d.lines, ...(d.choices || []).map(c => c.text)].join(' ').split(' ').length, wait = 1 + words / 3.3; read += wait; b.t += wait; m.choose(d.choices ? s.choices.findIndex(c => c.ok) : 0); continue; }   // 200 words a minute
      if (m.travel) { m.arrive(); continue; }
      if (m.tour) { const T = m.tour, q = T.people[0]; if (hypot(b.w.x - q.x, b.w.z - q.z) > (T.state === 'walk' ? 6 : 9)) b.walk(q.x, q.z, 5, true); else for (let k = 0; k < 60 && !m.dialog; k++) b.tick(); i -= 0.98; if (b.t > 3000) break; continue; }
      let r = true; const reach = s.r && !['use', 'talk', 'carry', 'choice', 'travel'].includes(s.type) ? s.r - 0.5 : g.r + 1;
      if (s.type === 'drive') r = b.drive(g.x, g.z, reach); else if (s.type === 'fly') { const p = m.p; r = b.fly(g.x, g.z, reach, () => m.cur !== s || m.dialog || m.p !== p); } else r = s.type === 'goto' && !s.foot && hypot(b.w.x - g.x, b.w.z - g.z) < 70 || !m.near ? b.near(g.x, g.z, reach) : true;
      if (!r) { why = `cannot reach ${s.id} (${Math.round(g.x)}, ${Math.round(g.z)}) from (${b.w.x.toFixed(1)}, ${b.w.z.toFixed(1)}) ${b.block || ''}`; break; }
      if (m.stepId !== id || m.dialog) continue; b.tick(); if (m.stepId !== id || m.dialog) continue;
      if (m.objective.prompt || m.objective.hint) { if (b.mode !== 'walk') { b.off(); continue; } m.interact(); }
      for (let k = 0; k < 120 * 60 && m.stepId === id && !m.dialog && (m.holding || s.type === 'survive'); k++) b.tick();
    }
    let steps = 0, ch = 0; walkSteps(def, s => { steps++; if (s.type === 'choice') ch++; }); const mm = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
    ok(m.state === 'done', `${def.id} ${why || m.state + ' at ' + m.cur?.id + ' ' + m.why}`); all.push(b.t);
    console.log(def.id.padEnd(8), def.world.padEnd(8), String(def.steps.length + (steps > def.steps.length ? '+' + (steps - def.steps.length) : '')).padEnd(6), String(ch).padEnd(8), mm(b.t).padEnd(9), (Math.round(b.walked) + ' m').padEnd(7), (Math.round(b.drove) + ' m').padEnd(7), String(b.falls).padEnd(5), String(b.crashes).padEnd(8), m.state === 'done' ? 'done' : why, `(${((Date.now() - t0) / 1000).toFixed(1)} s to run)`);
  }
  if (all.length) console.log(`total ${(all.reduce((a, b) => a + b, 0) / 60).toFixed(0)} min, one path, no wandering.`);
  if (standins.length) console.log('stand-ins used (not in the repo yet): ' + standins.join(', '));
  console.log(bad ? `${bad} FAILED of ${n}` : `all ${n} checks passed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
