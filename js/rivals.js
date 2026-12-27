// How the computer rivals of the single-seater think: who they are, where they attack, when they defend, what goes wrong under pressure,
// what they learn about the others during a race, and how hard they push. No graphics: runs in Node.
//
// G.rivalMind(ev, unit, style, rng) belongs to one rival. G.formulaDriver in js/formula.js asks it twelve times a second what it wants to do and turns that into
// steering, gas and brake. A mind never touches the car: it only chooses a place on the road, a pace and when to use the boost. Physics, grip and power are
// those of the player. Everything follows from the seed and from what happens on the road, so it also works online, where the host thinks for all rivals.
//   goal, pull   where it wants to be on the road (metres right of the middle) and how much it wants that. null: the racing line
//   pace         0..1, how much of the grip it uses. alone on the road 0.2 laps in about 101 s, 0.5 in 90 s, 0.95 in 79 s
//                with "some" help down to -2, for races against a person who drives slowly: brakes early and is slow in bends, but not on a straight
//   out          seconds before reaching a slower car at which it pulls out
//   boost        'go' use it now, 'save' keep it, null as usual
//   mode         '', 'follow', 'attack', 'outside', 'switch', 'defend': for tests and messages
// ev.rivalNews: one short line for the player, { text, t }. js/racing.js shows it when nothing more important is there.
{
globalThis.G ??= {};
const { abs, min, max, sign, round, sqrt } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------- the drivers ----------
// spread   pace against the player's: + faster      place    seconds ahead of the player it likes to be
// attack   chance of trying when a pass looks possible       run     m/s it expects to gain in the slipstream: a bold driver starts from farther back
// late     how much later it brakes in an attack    side     goes round the outside when the inside is taken, 0..1
// cut      stays behind into the bend, goes in wide and comes out faster, for a pass on the way out, 0..1
// defend   chance of covering the inside            room     extra metres it leaves beside another car
// slip     mistakes: chance a bend when alone       nerve    0 pressure ruins its driving, 1 it does not care
// rain     pace on a wet road against its own in the dry: + better      dare   seconds a stop for other tyres must win before it comes in: high = gambles on staying out
// slow, fast   pace it finds in slow and in fast bends       hands   how unsteady: 1 usual
const DRIVERS = G.RIVALS = {
  mira:  { spread: .05, place: .5, attack: .95, run: 5.5, late: .30, side: .3, cut: 0, defend: .45, room: 0, slip: .012, nerve: .8, slow: .05, fast: -.02, hands: .8, rain: -.02, dare: 7 },      // late on the brakes, dives to the inside
  kesi:  { spread: .03, place: .4, attack: .55, run: 4.5, late: .08, side: .3, cut: 1, defend: .25, room: .2, slip: .008, nerve: .9, slow: 0, fast: .04, hands: .5, rain: .05, dare: 0 },          // smooth and patient: waits for a mistake, then uses a better exit
  nadia: { spread: .03, place: 0, attack: .80, run: 5, late: .20, side: .8, cut: 0, defend: .35, room: 0, slip: .045, nerve: .1, slow: -.03, fast: .07, hands: 1.3, rain: -.10, dare: 3 },     // fastest in the quick bends, makes mistakes when somebody is behind her
  rafa:  { spread: .03, place: .8, attack: .60, run: 5, late: .15, side: .1, cut: 0, defend: .95, room: 0, slip: .02, nerve: .6, slow: .02, fast: 0, hands: 1, rain: -.02, dare: 1 },              // covers the inside every time
  ilya:  { spread: .03, place: 1.2, attack: .45, run: 3, late: 0, side: 0, cut: .5, defend: 0, room: .5, slip: .006, nerve: .7, slow: 0, fast: 0, hands: .5, rain: .11, dare: -3 }             // careful: leaves room, passes only when it is easy
};
const PACE = G.RIVAL_PACE = { range: .36, up: .45, start: .14, gap: .1, catch: .11, most: .32, day: 2.8, field: 1.2, give: 4.2, end: 900, hunt: .12, calm: .4 };      // range, up: most that the pace follows the player below and above the rival's own level. gap, catch: pace for every second ahead of its place and behind it, at most "most". end: over the last metres nobody waits for anybody. give: seconds less for a person who drives slowly, and more for a fast one. day, field: seconds by which a good or bad day moves the place of one rival, and of all of them together. hunt: extra pace to catch a car less than 3 s ahead
const FIRST = { lat: .49, slow: .94, brk: .34 }, CALM = { lat: .21, slow: .6, brk: .34 }, CRAWL = { lat: .135, slow: .45, brk: .32 }, SOAKED = { lat: .065, slow: .28, brk: .3 };      // pace -1, -2 and, on a wet road, -3, only in races with "some" help (ev.easy): shares of the grip in bends, in hairpins and on the brakes of somebody who drives a fast car for the first time
const NEWS = { rest: 12, first: 16, again: 50 };

// ---------- the road, once for a course ----------
// plans: three speed plans, pace 0, 0.5 and 1. bends: places worth a pass, each with where braking starts, the turn-in, the slowest point and the way out (stations).
G.rivalRoad = (c, env) => {
  if (c.minds) return c.minds; const { n, ix, ds } = c, mk = w => G.gripPlans(k => G.formulaPlan(G.lessGrip(c, k), env, { pace: 1, lat: .49 + .51 * w, slow: .94 + .06 * w, brk: .34 + .66 * w })), wide = [mk(0), mk(.5), mk(1)], plans = wide.map(f => f(1)), P = plans[1],
    // paces 0, -.5, -1 and so on to -3, only for races with "some" help. Close together, because a mix of two plans that brake at different places is a long soft lift
    mid = (a, b, k) => G.gripPlans(g => G.formulaPlan(G.lessGrip(c, g), env, { pace: 1, lat: a.lat + (b.lat - a.lat) * k, slow: a.slow + (b.slow - a.slow) * k, brk: a.brk + (b.brk - a.brk) * k })), soft = [mid(FIRST, CALM, 0), mid(FIRST, CALM, .5), mid(CALM, CRAWL, 0), mid(CALM, CRAWL, .5), mid(CALM, CRAWL, 1), mid(CRAWL, SOAKED, .5), mid(CRAWL, SOAKED, 1)];
  const reach = (p, q) => { const v = p.slice(), a = s => min(7 + 4 * q, 630e3 * .95 * (.6 + .2 * q) / (800 * max(s, 10))) - .5 * (env.rho || 0) * 1.3 * s * s / 800; for (let t = 0; t < 2 * n; t++) { const i = ix(t), j = ix(t + 1); v[j] = min(v[j], sqrt(v[i] ** 2 + 2 * ds * max(a(v[i]), 0))); } return v; }, quick = plans.map(reach), low = new Map();
  const add = (o, k) => { let g, s; return Object.defineProperties(o, { gentle: { get: () => g ||= soft.map(f => f(k)) }, slow: { get: () => s ||= reach(o.gentle[2], 0) } }); };      // worked out when a race needs them
  // the same for tyres that hold only k times as much as on a dry road
  const at = k => { if (k >= 1) return R; const q = round(k * 50); let o = low.get(q); if (!o) { const p = wide.map(f => f(q / 50)); low.set(q, o = add({ plans: p, quick: p.map(reach) }, q / 50)); } return o; };      // what a car really reaches, out of the bends too
  const bends = [], m = k => round(k / ds); let last = -1e9;
  for (let i = 0; i < n; i++) { let low = true; for (let k = -m(75); k <= m(75) && low; k++) if (P[ix(i + k)] < P[i] || P[ix(i + k)] === P[i] && k < 0) low = false; if (!low || i - last < m(80)) continue;
    let from = i, top = P[i]; for (let k = 1; k < m(420); k++) { const v = P[ix(i - k)]; if (v > top + .02) { top = v; from = i - k; } else if (k * ds > 160 && v < top - 12) break; } const drop = top - P[i]; if (drop < 9) continue;
    let turn = from; while (turn < i && abs(c.k[ix(turn)]) < .0045) turn++; let to = i + m(20); while (to < i + m(110) && abs(c.k[ix(to)]) > .003) to++; let run = 0; while (run < m(700) && P[ix(from - run)] > top * .93) run++;
    bends.push({ from, turn, apex: i, to, dir: sign(c.k[ix(turn)]) || 1, drop, v: P[i], run: run * ds, n: bends.length }); last = i; }
  const T = new Float64Array(n + 1); for (let i = 0; i < n; i++) T[i + 1] = T[i] + ds / max(quick[0][i], 5); const time = s => { const l = Math.floor(s / c.L), k = min(n - 1, (s - l * c.L) / ds | 0); return l * T[n] + T[k]; };      // seconds from the line to s at an easy pace
  const R = add({ plans, quick, bends, at, time }, 1); return c.minds = R;
};

// ---------- what everybody can see: how the others drive ----------
// ev.seen.of(u): { w pace of a person as it would be on the scale of the rivals, entry[], apex[] speed against the plan bend by bend, 0 = not seen }.
G.rivalWatch = (ev, road) => {
  const c = ev.course, ds = c.ds, W = ev.seen = { t: -1, all: new Map(), news: new Map(), field: null }; ev.rivalNews = null; ev.rivalNewsFor = {}; const person = u => !!u.player || u.control === 'remote'; W.person = person;
  W.of = u => { let o = W.all.get(u); if (!o) W.all.set(u, o = { w: null, any: null, free: null, all: { A: 0, L: 0, H: 0, C: 0, d: 0 }, clear: { A: 0, L: 0, H: 0, C: 0, d: 0 }, entry: road.bends.map(() => 0), apex: road.bends.map(() => 0), b: -1, e: 0, en: 0, low: 1e9 }); return o; };
  W.step = () => {
    const h = ev.total - W.t; if (h < .05) return; W.t = ev.total; if (h > .5) return;
    for (const u of ev.units) { if (u.gone || u.finished || u.vehicle.state === 'crashed' || u.pit?.in) continue; const o = W.of(u), i = u.i, s = u.along, now = road.at(u.hold ?? 1), [lo, , hi] = now.quick;
      if (person(u) && u.s > road.bends[0].to * ds && s > (ev.easy ? ev.wx?.line ? .08 : .2 : .35) * lo[i] && abs(u.lat) < c.hw + 2) {       // behind another car a person cannot show more than its pace, so clear road counts for more
        const d = s * h, k = Math.exp(-d / 1600), add = q => { q.A = q.A * k + h; q.L = q.L * k + d / lo[i]; q.H = q.H * k + d / hi[i]; if (ev.easy) q.C = q.C * k + d / now.slow[i]; q.d += d; return q.d > (ev.easy ? 120 : 350) ? ev.easy && q.A > q.L ? max(-1.5 - (ev.wx?.line || 0), (q.L - q.A) / max(q.C - q.L, .1)) : clamp((q.L - q.A) / max(q.L - q.H, .1), ev.wx?.line ? -.18 : -.3, 1.2) : null; }, jam = ev.units.some(q => q !== u && !q.gone && q.s > u.s && q.s - u.s < 12 + s * .7);
        o.any = add(o.all); if (!jam) o.free = add(o.clear); const w = o.free == null ? o.any == null ? null : o.any + .05 : max(o.free, o.any); o.w = w == null ? null : max(w, (o.w ?? -1) - (ev.easy ? o.all.d < 1300 ? .03 : .005 + .015 * (ev.wx?.line || 0) : .003) * h); }      // held up or off the road for a while: still the same driver
      let b = road.bends.findIndex(b => { const k = c.ix(i - b.from); return k <= b.apex - b.from + 4; });
      if (b !== o.b) { if (o.b >= 0 && o.en) { const B = road.bends[o.b], e = o.e / o.en, a = o.low / now.plans[1][c.ix(B.apex)]; o.entry[o.b] = o.entry[o.b] ? (o.entry[o.b] + e) / 2 : e; o.apex[o.b] = o.apex[o.b] ? (o.apex[o.b] + a) / 2 : a; } o.b = b; o.e = o.en = 0; o.low = 1e9; }
      if (b >= 0) { o.e += s / now.plans[1][i]; o.en++; o.low = min(o.low, s); } }
  };
  return W;
};

// ---------- one rival ----------
G.rivalMind = (ev, unit, style, rng) => {
  const who = DRIVERS[unit.driver] ? unit.driver : unit.id, D = DRIVERS[who]; if (!D || !ev.course.closed || !ev.racing) return null;
  const c = ev.course, road = G.rivalRoad(c, ev.env), v = unit.vehicle, S = ev.seen && (ev.total ? ev.seen.t >= 0 : ev.seen.t < 0) ? ev.seen : G.rivalWatch(ev, road), name = unit.name.split(' ')[0], base = unit.skill, hw = c.hw, floor = ev.easy ? -2 : 0, rate = ev.easy ? .06 : .03; let [P0, P1, P2] = road.plans, soft = ev.easy && road.gentle, grip = 1;
  const luck = () => clamp((rng() + rng() + rng() - 1.5) * 1.63, -2, 2), day = luck(), slowDay = luck() * .04, fastDay = luck() * .04, launch = rng();      // good and bad days: overall, in slow and in fast bends, off the line
  const gift = road.bends.map(b => (b.v < 40 ? D.slow + slowDay : D.fast + fastDay) + (rng() - .5) * .07);              // good at some bends, less good at others: this is what makes chances
  const M = { D, name, goal: null, pull: 0, pace: base, top: 98, gas: 1, out: 4, boost: null, mode: '', extra: D.room, hands: D.hands, wide: 0, mistakes: 0, tries: 0, won: 0, covers: 0, pressure: 0, foe: null };
  let acc = 0, first = ev.easy ? min(base - PACE.start, ev.wx?.line > .3 ? .05 : PACE.calm) : base - PACE.start, w = clamp(first, floor, 1), act = null, slip = null, tried = -1, rolled = -1, moved = -1, row = -1, col = 1, held = 0; S.field ??= luck() * PACE.field; const form = day * .05, place = D.place + day * PACE.day + S.field;
  const tell = (text, u, once) => {                                                                    // to the person it is about: here, or by way of js/net.js to a guest
    if (!u || !S.person(u) || ev.total < NEWS.first || ev.state !== 'running') return; const N = S.news.get(u) || { t: -99, said: {} }; if (ev.total - N.t < NEWS.rest || N.said[text] > (once ? 0 : ev.total - NEWS.again)) return;
    N.said[text] = N.t = ev.total; S.news.set(u, N); if (u.player) ev.rivalNews = { text, t: ev.total }; else ev.rivalNewsFor[u.id] = { text, t: ev.total }; };
  M.speed = i => { i = c.ix(i); const p = M.pace; if (soft && p < 0) { const a = min(5, Math.floor(-p * 2)), g = soft[a][i]; return min(M.top, g + (soft[a + 1][i] - g) * (-p * 2 - a)); } return min(M.top, p < .5 ? P0[i] + (P1[i] - P0[i]) * p * 2 : P1[i] + (P2[i] - P1[i]) * (p - .5) * 2); };
  const inside = (b, u) => hw - 1.2 - b.dir * u.lat - 1.05;                                            // free road on the inside of a car, metres

  M.think = (h, near) => {
    S.step(); acc += h; if (acc < 1 / 12) return; const dt = acc; acc = 0; { const k = unit.hold ?? 1; if (k !== grip) { grip = k; const g = road.at(k); [P0, P1, P2] = g.plans; soft = ev.easy && g.gentle; } } const wet = ev.wx?.line || 0; const i = unit.i, sp = max(v.speed, 5), L = c.L, race = ev.phase === 'race', calm = race && ev.total > 8 && unit.s > road.bends[0].to * c.ds;      // the start and the first bend: just the racing line, no tricks
    let b = null, dA = 1e9; for (const q of road.bends) { const d = c.ix(q.to - i); if (d < dA) { dA = d; b = q; } } const lap = Math.floor((unit.s + dA * c.ds) / L), key = lap * 100 + b.n, k = q => (dA - (b.to - q)) * c.ds, toBrake = k(b.from) - (grip < 1 ? (b.apex - b.from) * c.ds * (1 / grip - 1) * .6 : 0), toTurn = k(b.turn), toApex = k(b.apex);

    M.extra = D.room + (calm ? 0 : .35);
    // who is around
    let A = null, B = null; for (const u of near) { if (!u.go || u.u.finished || u.u.pit?.in) continue; if (u.ahead > 0 && (!A || u.ahead < A.ahead)) A = u; if (u.ahead <= 0 && (!B || u.ahead > B.ahead) && abs(u.u.s - unit.s) < L / 2) B = u; }
    const tb = B ? -B.ahead / sp : 9; M.pressure = clamp(M.pressure + (tb < 1 ? dt * (B.me ? .24 : .16) * (1.2 - tb) : -dt * .12), 0, 1);

    // pace: that of the person it races, with its own place around it, never far from its own level
    let H = null, hd = 1e18, lead = 0; if (race) for (const u of ev.units) if (S.person(u) && !u.gone && !u.left && !u.finished) { const d = abs(u.s - unit.s); if (d < hd) { hd = d; H = u; } }
    let want = base + D.spread, ease = 0, push = 0; if (H) { const o = S.of(H), gap = wet ? lead = (road.time(unit.s) - road.time(H.s)) / Math.sqrt(grip) : (unit.s - H.s) / 48, left = ev.laps * L - unit.s, known = o.w == null ? 0 : ev.easy && o.w < 0 ? clamp((o.all.d - 120) / 380, 0, 1) : clamp((o.all.d - 300) / 1200, 0, 1); want = first * (1 - known) + (known ? (o.w + D.spread) * known : 0); if (ev.easy && gap < 0) push = .18; if (left > PACE.end * (1 - .7 * wet)) { const far = place + (D.rain * 14 + (ev.easy ? 3 : ev.def.wetLead ?? 3)) * wet - PACE.give * clamp((.6 - (o.w ?? .35)) / .4, -.5, ev.easy ? 1.9 : .8) - gap; if (tb < 1.5) ease = clamp(-far / 2.5, 0, 1) * (B.me ? 1 : .6); want += clamp((far - clamp(far, -.5, .5)) * (far > 0 ? PACE.catch : PACE.gap), ev.easy ? -.6 - .7 * wet : -PACE.most, ev.easy && gap < 0 ? .45 : .22); } else want += .03; }
    if (A && race) want += PACE.hunt * D.attack * clamp(1.5 - A.ahead / sp / 2, 0, 1);
    if (wet && race) want += D.rain * wet;
    const low = ev.easy ? floor - wet : wet && H ? -wet * (.3 + .22 * clamp((lead - 1.5) / 2.5, 0, 1)) : 0; M.low = low;      // on a wet road a person can be slower still; whoever is well ahead eases off a little more
    want = clamp(want + form, ev.easy ? low : wet ? max(low, base - PACE.range * (1 + 1.4 * wet) + D.spread * .6) : max(0, base - PACE.range + D.spread * .6), min(1, base + PACE.up + D.spread * .6 + push)); w += clamp(want - w, -rate * dt, rate * (ev.easy ? 1.6 : 1) * dt);

    // mistakes: rolled once a bend, likelier with somebody close behind
    if (slip && unit.s > slip.end) slip = null;
    if (calm && toBrake < 12 && rolled !== key) { rolled = key; const p = D.slip * (act?.kind === 'attack' ? 1.8 : 1) * (1 + wet * clamp(.8 - 8 * D.rain, 0, 1.6)) + .22 * M.pressure * (1 - D.nerve) ** 1.3, q = rng(), kind = rng(), big = .6 + .4 * rng();
      if (q < p && !near.some(u => abs(u.ahead) < 9 && abs(u.lat - unit.lat) < 4)) { slip = { kind: kind < .5 ? 'deep' : kind < .8 ? 'wide' : 'early', big, turn: unit.s + toTurn, apex: unit.s + toApex, end: unit.s + dA * c.ds + 45, dir: b.dir }; M.mistakes++; if (A?.me || B?.me) { const u = B?.me ? B : A; if (slip.kind !== 'early') tell(`${name} makes a mistake. This is your chance.`, u.u); } } }
    M.wide = 0; let more = 0; if (slip) { const f = slip.kind === 'deep' ? 1 : .8, on = clamp((unit.s - slip.turn + 10) / 40, 0, 1) * clamp((slip.end - unit.s) / 45, 0, 1); if (slip.kind === 'early') more = unit.s < slip.apex ? -.25 * slip.big : 0; else { M.wide = -slip.dir * 2.8 * f * slip.big * on; more = slip.kind === 'deep' ? unit.s < slip.turn ? .12 : -.28 * on : -.22 * on; } }

    // what to do
    if (act) { const u = near.find(q => q.u === act.foe); act.t += dt; if (!u || !u.go || act.t > 20 || unit.s > act.end) act = null; else if (act.kind === 'defend' ? u.ahead > 1 : u.ahead < -8 || u.ahead > 45) { if (act.kind !== 'defend' && u.ahead < -8) M.won++; act = null; } else act.now = u; }
    if (calm && !slip) {
      if ((!act || act.kind === 'defend') && A && tried !== key && toBrake > 5 && b.drop > 12) {
        const o = S.of(A.u), slack = o.entry[b.n] ? clamp((M.speed(b.from + 20) / P1[c.ix(b.from + 20)] - o.entry[b.n]) * 2.5, -.1, .4) : 0, hurt = A.u.ai?.mind?.slipping?.() ? 1 : 0;      // slack: this one brakes early here, I have seen it
        const space = A.ahead - 5.4, gain = clamp(sp - A.along, -3, 8) * .5 + D.run * (1 + slack), need = space - gain * min(toBrake, 700) / max(sp, 45);      // metres still missing at the braking point after a run in the slipstream
        if (need < 5 + 10 * slack && space < 55 && (toBrake > sp * .9 || space < 2.5)) { tried = key; if (rng() < D.attack + slack + hurt) { M.tries++; act = { kind: 'attack', foe: A.u, now: A, b, t: 0, end: unit.s + dA * c.ds + 30, brake: unit.s + toBrake, turn: unit.s + toTurn, apex: unit.s + toApex, side: 0, slack }; if (slack > .15 && A.me) tell(`${name} has seen that you brake early here.`, A.u, true); } }
      }
      if (!act && B && moved !== key && toBrake > 25 && toBrake < 420 && b.drop > 12 && B.ahead < (B.me ? -11 : -8.5) && tb < 1.1 && B.along > sp - 4) { moved = key; if (rng() < D.defend + (B.along > sp + 3 ? .1 : 0)) { M.covers++; act = { kind: 'defend', foe: B.u, now: B, b, t: 0, end: unit.s + toApex }; if (B.me) tell(`${name} covers the inside. Try the outside.`, B.u); } }
    }
    M.goal = null; M.pull = 0; M.out = 4; M.boost = null; M.mode = ''; M.foe = act?.foe || null;
    if (act?.kind === 'defend') { const u = act.now; M.mode = 'defend'; M.boost = 'go'; act.goal ??= b.dir * (hw - 2.7); if (u.ahead > -7.5 && !act.froze) { act.froze = true; act.goal = unit.lat; } M.goal = act.goal; M.pull = act.froze ? .3 : .7; }      // one move, early. With the other car alongside it stays where it is
    else if (act) { const u = act.now, B1 = act.b, space = u.ahead - 5.4, close = sp - u.along, toBrake = act.brake - unit.s, toTurn = act.turn - unit.s, toApex = act.apex - unit.s; M.mode = act.kind;
      if (act.kind === 'attack') {
        M.boost = toApex > 0 ? 'go' : null; M.out = 1.7;
        if (!act.side && (toBrake < sp * 1.9 || space < max(4, close * 1.5))) { const free = inside(B1, u); act.side = space > 1 && toBrake < 200 && rng() < D.cut ? 2 : free > 2.4 + (u.me ? .5 : 0) ? 1 : rng() < D.side ? -1 : 2; if (act.side === 2) act.kind = 'switch'; if (act.side > 0) tell(act.side === 1 ? `${name} is looking to the inside.` : `${name} is right behind you.`, u.u); else tell(`${name} is trying the outside.`, u.u); }
        if (!act.side) { M.goal = u.lat; M.pull = .12; M.mode = 'follow'; }                       // in the slipstream until it is time to pull out
        else if (act.side === 1) { M.goal = B1.dir * clamp(B1.dir * u.lat + 3.2 + (u.me ? .5 : 0), hw - 3.6, hw - 1.6); M.pull = toApex > 0 ? .8 : .3; if (toApex > 0 && space < 9) more += D.late + max(0, act.slack) * .3; if (toBrake < -25 && space > 1.5) { act.end = 0; } }      // not alongside when it is time to turn: gives up
        else { M.mode = 'outside'; M.goal = -B1.dir * (hw - 1.7); M.pull = toApex > 0 ? .7 : 0; if (toBrake > 0) more += D.late * .5; if (toTurn < 0 && toApex > 0) more -= .04; if (toTurn < 0 && space > 2) act.kind = 'switch'; }
      } else { M.mode = 'switch'; M.boost = toApex < 0 ? 'go' : 'save'; if (toApex > 0) { M.goal = -B1.dir * (hw - 1.9); M.pull = .4; if (toTurn < 40) more -= .06; } else { more += .1; act.end = act.apex + 380; } } }      // goes in wide and slow, comes out straight and early on the gas
    else if (race && A && b.v < 25 && A.ahead < 18 && toBrake < 0 && toApex > -25) {          // a queue into the slowest bend: two rows, one inside, one outside, instead of one behind the other
      if (row !== key) { row = key; col = abs(unit.lat - A.lat) > .8 ? sign(unit.lat - A.lat) : A.lat * b.dir > 0 ? -b.dir : b.dir; } M.mode = 'follow'; M.goal = col * (hw - 2.1); M.pull = .3; }
    else if (A && A.ahead / sp < 1.2) { M.mode = 'follow'; if (v.boost.store < .45) M.boost = 'save'; }
    if (D.room > .3 && near.some(u => abs(u.ahead) < 6)) more -= .05;                              // careful: lets go when somebody is beside
    // ahead of its place with somebody right behind: slower in the middle of the bend, wide and late on the gas on the way out. The one behind gets the better run onto the straight
    const p = road.bends[(b.n || road.bends.length) - 1], past = c.ix(i - p.apex) * c.ds, tail = c.ix(p.to - p.apex) * c.ds + 25, exit = toApex < 0 ? clamp((8 - toApex) / 20, 0, 1) : past < tail ? 1 - past / tail : 0, late = act && act.kind !== 'defend' ? 0 : ease * min(1, exit * 1.6);
    if (ease && !act) { if (toTurn < 0 && toApex > -10) more -= .1 * ease; if (!slip && late && !near.some(u => abs(u.ahead) < 11 && abs(u.lat - unit.lat) > 1)) M.wide = -(toApex < 0 ? b.dir : p.dir) * 1.8 * late; }
    if (race && !calm && toBrake < 0) more += .15;      // the first bend: no waiting about, or the queue grows
    const in1 = toBrake < 60 ? gift[b.n] : 0; let goal = clamp(w + in1 + more, low, 1); if (B?.me && tb < 1.1 && toApex > 0 && !slip) goal = max(goal, min((S.of(B.u).w ?? base) + (toBrake < 90 ? .22 : .08), base + PACE.up));      // never brakes early in front of a person who is close behind
    M.pace += clamp(goal - M.pace, -1.2 * dt, 1.2 * dt); M.base = w; { const p = max(0, M.pace); const go = !!act && M.boost === 'go'; M.top = go || ev.easy ? 98 : 98 * (.76 + .24 * p); M.gas = calm ? go ? 1 : ev.easy ? (1 + .22 * clamp(M.pace, -2, 0)) * (1 - .4 * late) : (.6 + .4 * p) * (1 - .5 * late) : ev.total < .05 + .35 * launch ? 0 : toApex < 0 ? .95 : (.5 + .5 * (ev.easy && ev.def.narrow ? 1 : base)) * (.85 + .15 * (1 - launch)); }     // a slower driver is gentler on the gas and lifts earlier at the end of a straight, except in a fight. Everybody is careful at the start
  };
  M.slipping = () => !!slip; M.news = tell; return M;
};
}
