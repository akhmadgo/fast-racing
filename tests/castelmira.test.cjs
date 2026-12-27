// Checks Castelmira in Node: lap, width, walls, escape roads, harbour, grid, road mesh, events. node tests/castelmira.test.cjs
const path = require('path'), root = path.join(__dirname, '..'); for (const f of ['util', 'worlds', 'circuit', 'castelmira', 'ground', 'formula', 'race', 'events']) require(path.join(root, 'js', f + '.js'));
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('  FAIL ' + m); } }, H = Math.hypot;
(async () => {
  const w = await G.worldData('castelmira'), C = G.WORLDS.castelmira.circuit, { T, P, place, at, near, corners = T.corners } = C; let k = 0, grade = 0, crest = 0, wall = 1e9, hw = 1e9;
  ok(T.L > 2500 && T.L < 3700, 'length ' + T.L); ok(corners.length === 11, 'corners ' + corners.length);
  for (let i = 0; i < T.n; i++) { const a = P.Y[T.ix(i - 1)], b = P.Y[i], c = P.Y[T.ix(i + 1)]; k = Math.max(k, Math.abs(T.K[i])); grade = Math.max(grade, Math.abs(c - a) / 2 / T.ds); crest = Math.max(crest, Math.abs(a - 2 * b + c)); hw = Math.min(hw, P.HW[i]); wall = Math.min(wall, P.W[0][i], P.W[1][i]); }
  ok(hw * 2 >= 11, 'narrowest ' + hw * 2); ok(wall >= 1 && wall <= 3, 'closest wall ' + wall); ok(1 / k > 12.5, 'tightest radius ' + 1 / k); ok(grade < .10, 'steepest ' + grade); ok(crest < 1 / 500, 'crest radius ' + 1 / crest); ok(Math.max(...P.Y) - Math.min(...P.Y) > 50, 'height change');
  // every point on the road is road, at the height the lap says, and dry land or bridge above the water
  for (let s = 0; s < T.L; s += 9.7) for (const f of [-.95, 0, .95]) { const p = place(s, f * at(P.HW, s)), g = w.ground(p.x, p.z), q = w.where(p.x, p.z); ok(q && Math.abs(near(q.s, s)) < 3, 'where at ' + s); ok(Math.abs(g - at(P.Y, s)) < .5, `height at ${s}: ${g} for ${at(P.Y, s)}`); ok(g > 1, 'under water at ' + s); }
  // heavy braking places have room straight on: 25 m and more of wide outside
  for (const name of ['Quay Corner', 'Candle Street', 'Palace Square', 'Viaduct Hairpin', 'Old Gate']) { const c = corners.find(q => q.name === name); let m = 0; for (let s = c.s0 - 10; s < c.s1 + 10; s++) m = Math.max(m, at(P.W[c.side ? 0 : 1], s)); ok(m > 20, `${name}: escape road ${m}`); }
  // the starting places stand on the road, clear of each other
  const g = C.GRID && Array.from({ length: 6 }, (_, i) => place(-3 - i * 8, i % 2 ? 3.3 : -3.3)); for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) ok(H(g[i].x - g[j].x, g[i].z - g[j].z) > 6, 'grid places touch');
  // the drawn road lies on the ground the cars drive on
  let worst = 0, tri = 0; for (const m of C.roadMesh(w)) { tri += m.index.length / 3; for (let i = 0; i < m.pos.length; i += 3 * 37) worst = Math.max(worst, Math.abs(m.pos[i + 1] - w.ground(m.pos[i], m.pos[i + 2]))); } ok(worst < .02, 'road drawn off the ground by ' + worst);
  const ev = G.EVENTS.filter(e => e.world === 'castelmira'); ok(ev.map(e => e.id).join() === 'castelmira-gp,castelmira-trial', 'events ' + ev.map(e => e.id)); for (const e of ev) { ok(e.closed && e.vehicle === 'formula' && e.points.length > 20, e.id); }
  const echo = s => { const p = place(s, 0); return { ...G.WORLDS.castelmira.echo(p.x, p.z) }; }, town = echo(840), view = echo(1900), quay = echo(200); ok(town.street > .8, 'echo in the street ' + town.street); ok(view.street < .1 && view.tunnel === 0, 'echo on the open road ' + view.street); ok(quay.street < town.street, 'echo by the harbour'); let was = echo(0), top = 0; for (let s = 1; s < T.L; s++) { const q = echo(s); top = Math.max(top, q.tunnel); ok(Math.abs(q.tunnel - was.tunnel) < .15 && Math.abs(q.street - was.street) < .15, 'echo jumps at ' + s); was = q; } ok(top > .3, 'echo under the tram ' + top);
  // the harbour lies beside the start straight, close enough to see from the car
  for (let s = -250; s < 330; s += 20) { const p = place(s, -24); ok(C.sea(p.x, p.z) > 0, 'water beside the start straight at ' + s); ok(at(P.Y, s) < 3.2, 'the quay is low at ' + s); }
  let t0 = performance.now(); for (let i = 0; i < 1e4; i++) G.WORLDS.castelmira.echo(i % 600 - 300, 100); ok(performance.now() - t0 < 100, 'echo is slow');
  ok(/^<svg/.test(C.badge()), 'badge');
  console.log(`${T.L.toFixed(0)} m, narrowest ${(hw * 2).toFixed(1)} m, closest wall ${wall.toFixed(1)} m, tightest radius ${(1 / k).toFixed(1)} m, steepest ${(grade * 100).toFixed(1)}%, road mesh ${tri} triangles`); console.log(bad ? `castelmira: ${bad} failed` : 'castelmira: all passed'); process.exit(bad ? 1 : 0);
})();
