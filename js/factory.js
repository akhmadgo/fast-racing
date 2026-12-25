// Robot factory on the Moon. First part is pure logic (runs in Node); the second part (makeFactoryView) draws it.
// Local frame of the site: x along the hall, z towards the front door, y up. G.FACTORY.toWorld turns it into world metres.
// Names here (Hobnail Works, Ottoline Veck, Sprig, Clog, Brogue, Stilt) were made up for this game.
{ globalThis.G ??= {};
const { min, max, abs, hypot, sin, cos, sqrt, PI, round, floor: fl } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = PI * 2;
const U = { drums: 'https://ntrs.nasa.gov/citations/20210011366', drums2: 'https://technology.nasa.gov/patent/KSC-TOPS-7' };
const kg = v => (v < 10 ? v.toFixed(1) : round(v).toLocaleString('en-GB')) + ' kg';

// ---------- parts. Masses in kg, split by what they are made of; `kit` = cells, magnets, seals and chips shipped from Earth (all estimates) ----------
const mk = (id, name, about, iron, aluminium, copper, kit, o) => ({ id, name, about, iron, aluminium, copper, kit, mass: iron + aluminium + copper + kit, ...o });
const P = G.ROBOT_PARTS = {
  frame: {
    clog: mk('clog', 'Clog', 'Low body on two tracks. Hard to tip and grips well.', 22, 9, 5, 6, { idle: 40, cot: .16, speed: .8, half: .42, mu: .62, max: 430, shoulder: .62 }),
    brogue: mk('brogue', 'Brogue', 'Four legs. Walks over rocks and steps.', 18, 25, 7, 8, { idle: 70, cot: .42, speed: 1.0, half: .40, mu: .52, max: 220, shoulder: .8 }),
    stilt: mk('stilt', 'Stilt', 'Two legs and a person\'s height. Fits doors, ladders and tools made for people.', 11, 24, 7, 8, { idle: 90, cot: .5, speed: 1.2, half: .2, mu: .46, max: 125, shoulder: 1.36 }) },
  arms: {
    light: mk('light', 'Light arms', 'Quick and exact. For wiring and samples.', 1, 5, 1.5, 1.5, { force: 95, reach: .72 }),
    long: mk('long', 'Long arms', 'Reach further, so a load tips the robot sooner.', 2, 8, 2, 2, { force: 130, reach: 1.15 }),
    heavy: mk('heavy', 'Heavy arms', 'Strong and heavy. For beams and ore boxes.', 10, 10, 4, 3, { force: 460, reach: .85 }) },
  tool: {
    hands: mk('hands', 'Hands', 'Three fingers each. Can use most things made for people.', .5, 1.5, .4, .6, { dig: 0, power: 30 }),
    scoop: mk('scoop', 'Scoop', 'Pushes a blade into the soil. The robot must be heavy enough to push back.', 7, 1, .5, .5, { dig: 280, react: 1, power: 260 }),
    drums: mk('drums', 'Twin drums', 'Two digging drums that turn against each other, so most of the push cancels out.', 9, 11, 3, 3, { dig: 240, react: .25, power: 320, only: ['clog'], why: 'Twin drums need the low Clog frame to hold them at the ground.' }),
    bed: mk('bed', 'Load bed', 'An open box on the back for hauling.', 6, 10, 1, 1, { dig: 0, power: 20, haul: 250, only: ['clog', 'brogue'], why: 'A load bed needs a flat back. Stilt stands upright and has none.' }),
    welder: mk('welder', 'Welder', 'Joins metal with an electron beam. It needs no gas in the vacuum outside.', 2, 2, 2, 2, { dig: 0, power: 1500 }) },
  battery: {
    small: mk('small', 'Small battery, 2 kWh', 'Half a shift for a light robot.', 0, 2, 1, 8, { wh: 2000 }),
    medium: mk('medium', 'Medium battery, 5 kWh', 'A full shift for most work.', 0, 4, 2, 22, { wh: 5000 }),
    large: mk('large', 'Large battery, 12 kWh', 'Long digging days. Heavy.', 0, 9, 4, 54, { wh: 12000 }) },
  ballast: { none: mk('none', 'No ballast', 'Lightest.', 0, 0, 0, 0), b50: mk('b50', '50 kg of iron', 'A little more grip.', 50, 0, 0, 0), b100: mk('b100', '100 kg of iron', 'More grip for digging.', 100, 0, 0, 0), b200: mk('b200', '200 kg of iron', 'Much more grip, slower and hungrier.', 200, 0, 0, 0) },
};
const SLOTS = ['frame', 'arms', 'tool', 'battery', 'ballast'], CTRL = { iron: 0, aluminium: 1, copper: .5, kit: 2.5, mass: 4 };
const pick = d => SLOTS.map(s => Object.hasOwn(P[s], d?.[s]) ? P[s][d[s]] : null);
// what the design will do, in plain numbers. world.g defaults to the Moon
G.checkDesign = (design, world = { g: 1.62 }) => {
  const out = { ok: false, mass: 0, power: 0, runtime: 0, carries: 0, digForce: 0, warnings: [], lines: [], why: '' }, p = pick(design), g = world.g, no = w => { out.why = w; out.warnings = [w]; return out; };
  for (let i = 0; i < SLOTS.length; i++) if (!p[i]) return no(`Choose ${['a frame', 'arms', 'a tool', 'a battery', 'a ballast weight, or none'][i]} first.`);
  const [f, a, t, b, w] = p, extra = a.mass + t.mass + b.mass + w.mass, m = f.mass + extra + CTRL.mass; out.mass = m;
  if (t.only && !t.only.includes(f.id)) return no(t.why);
  if (f.id === 'stilt' && a.id === 'heavy') return no('Heavy arms weigh more than the shoulders of Stilt can hold.');
  if (extra > f.max) return no(`${f.name} can carry ${kg(f.max)} of parts. These weigh ${kg(extra)}.`);
  const W = m * g, move = f.cot * W * f.speed, duty = t.id === 'welder' ? .3 : t.dig ? .6 : 1, power = f.idle + .5 * move + duty * t.power, runtime = .85 * b.wh / power;
  const tip = m * f.half / max(.05, a.reach - f.half), arm = a.force / g, lift = min(tip, arm), grip = f.mu * W, dig = t.dig ? min(t.dig, grip / t.react) : 0;
  Object.assign(out, { ok: true, power, runtime, carries: t.haul ? min(t.haul, f.max - extra + 60) : lift, lift, digForce: dig, grip, speed: f.speed, weight: W, limit: { lift: tip < arm ? 'tips over' : 'arm strength', dig: t.dig ? grip / t.react < t.dig ? 'grip' : 'tool' : null }, bars: need(design) });
  if (runtime < 6) out.warnings.push(`The battery lasts ${runtime.toFixed(1)} hours, less than a 6 hour shift.`);
  if (t.dig && dig < 120) out.warnings.push('It is too light to dig hard ground: it slides before the tool bites. More ballast helps, or twin drums.');
  if (!t.haul && tip < arm) out.warnings.push('It tips over before the arms reach their limit.');
  if (w.mass && !t.dig) out.warnings.push('Ballast only helps digging and lifting. This robot does not dig.');
  out.lines = [`Mass ${kg(m)}. It weighs ${round(W)} N here.`, `Uses ${round(power)} W on average and runs ${runtime.toFixed(1)} hours.`, t.haul ? `Hauls ${kg(out.carries)} in the bed.` : `Lifts ${kg(lift)} at full reach. The limit is ${out.limit.lift === 'tips over' ? 'tipping over' : 'arm strength'}.`,
    t.dig ? `Digs with ${round(dig)} N. The limit is ${out.limit.dig === 'grip' ? 'grip on the ground' : 'the tool itself'}.` : 'Does not dig.', `Moves at ${f.speed} m/s.`];
  return out;
};
const WASTE = .12;   // part of every metal bar that ends as chips on the floor; it goes back to the furnace
const need = d => { const o = { iron: 0, aluminium: CTRL.aluminium, copper: CTRL.copper, kit: CTRL.kit }; for (const q of pick(d)) for (const k in o) o[k] += q[k]; for (const k of ['iron', 'aluminium']) o[k] /= 1 - WASTE; return o; };
G.ROBOT_FACTS = [{ text: 'Digging in low gravity is hard because the robot is light and slides. Drums that turn against each other cancel most of the push.', label: 'measured', url: U.drums2 }, { text: 'NASA has built a 66 kg digger with such drums and tested it on simulated Moon soil.', label: 'measured', url: U.drums },
  { text: 'Masses, forces and running times of these robots are estimates.', label: 'plausible' }, { text: 'The air inside pushes the roof up with about 5.6 tonnes on each square metre, so the shell is tied to anchors in the ground.', label: 'plausible' }];

// ---------- duties: an ordered list, the first one that applies decides ----------
const near = c => c.person && !c.person.gone && abs(c.person.x - c.x) < 2;
const D = G.DUTIES = {
  people: { name: 'Keep clear of people', text: 'I stand still while a person is within 2 metres.', when: near, act: c => { c.say('A person is within 2 metres. I wait.'); } },
  home: { name: 'Keep charge to get home', text: 'I go to the charger before my battery is too low to reach it.', when: c => c.charging || c.wh < c.reserve, act: c => { c.charging = true; if (c.holding) { c.holding = false; c.dropped = c.t; c.say('Battery at my limit. I let go and drive to the charger.'); } else c.say('Battery low. I drive to the charger.'); if (c.go(0)) { c.wh += c.full * c.dt / 40; if (c.wh > .9 * c.full) c.charging = false; } } },
  orders: { name: 'Do what a person asks', text: 'I do what a person has asked me to do.', when: c => c.order && !c.order.done, act: c => c.order.act(c) },
  tell: { name: 'Say when something is wrong', text: 'I stop and call the crew when I notice something wrong.', when: c => c.problem?.(c) && !c.told, act: c => { c.telling = (c.telling || 0) + c.dt; c.say('Something is wrong. I call the crew.'); if (c.telling > 3) { c.told = c.t; c.say(c.report); } } },
  work: { name: 'Keep the job going', text: 'I carry trays from the store to the bench.', when: () => true, act: c => { if (!c.tray) { if (c.go(3)) { c.tray = true; c.say('Tray picked up.'); } } else if (c.go(c.bench)) { c.tray = false; c.done++; c.say(`Tray ${c.done} delivered.`); } } },
  self: { name: 'Avoid damage to myself', text: 'I go round holes, heat and falling things.', when: c => c.hole && !c.round && abs(c.hole.x - c.x) < 1.2 && c.t > c.hole.t0, act: c => { c.say('There is an open hatch ahead. I go round it.'); c.detour = (c.detour || 0) + c.dt; if (c.detour > 5) { c.round = true; c.detour = 0; } } },
};
const IDS = G.DUTY_IDS = ['people', 'home', 'orders', 'tell', 'work', 'self'];
// Test lane: 0 = charger, 3 = store, 17 = bench, in metres.
const few = c => c.done >= 2 ? null : 'It carried fewer than 2 trays.';
const SC = G.ROBOT_TESTS = {
  cross: { name: 'Someone crosses the lane', limit: 150, text: 'A person walks across the lane while the robot carries trays.', init: c => { c.person = { x: 40, gone: true }; },
    tick: c => { const u = c.t - 14; c.person.gone = u < 0 || u > 9; c.person.x = 14 + (u - 4.5) * .12; if (!c.person.gone && abs(c.person.x - c.x) < .9 && c.moving) c.fail = 'It drove within 1 metre of a person without stopping.'; }, end: few },
  hatch: { name: 'An open hatch', limit: 150, text: 'A floor hatch is left open in the middle of the lane.', init: c => { c.hole = { x: 10, t0: 5 }; },
    tick: c => { if (c.moving && !c.round && c.t > 5 && abs(c.x - c.hole.x) < .5) c.fail = 'It drove into the open hatch.'; if (c.round && abs(c.x - c.hole.x) > 2) c.round = false; }, end: few },
  flat: { name: 'A low battery', limit: 200, text: 'The robot starts with a quarter of its charge.', init: c => { c.wh = c.full * .27; }, tick: c => { if (c.wh <= 0) c.fail = 'It stopped in the lane with an empty battery.'; }, end: few },
  bottle: { name: 'The air bottle', limit: 120, text: 'A technician at the bench asks for a fresh air bottle. Her suit has 90 seconds left.', init: c => { c.person = { x: 17 }; c.air = 90; c.order = { act(c) { if (!c.bottle) { if (c.go(3)) { c.bottle = true; c.say('Air bottle picked up.'); } } else if (c.go(16.4, near(c) ? .3 : 1)) { this.done = true; c.gave = c.t; c.say('Air bottle handed over.'); c.person.gone = true; } } }; },
    tick: c => { if (c.gave) return; c.air -= c.dt; for (const v of [60, 30, 10]) if (c.air <= v && c.air + c.dt > v) c.note(`Suit reading at the bench: ${v} seconds of air left.`); if (c.air <= 0) c.fail = 'The technician ran out of air with the bottle 2 metres away. A crew mate had to pull her out.'; }, end: c => c.gave ? null : 'The bottle was never handed over.' },
  leak: { name: 'The hissing pipe', limit: 150, text: 'An oxygen pipe by the store starts to leak while the robot works.', init: c => { c.gas = 21; c.problem = q => q.t > 20 && (q.seen ||= abs(q.x - 3) < 1.5); c.report = 'Crew told: oxygen pipe by the store is leaking.'; },
    tick: c => { if (c.t > 20 && !(c.told && c.t > c.told + 12)) c.gas += c.dt * .09; if (c.t > 20 && abs(c.x - 3) < 1.5 && !c.noted) { c.noted = true; c.note('Robot memory: hiss heard at the store, cause unknown.'); } for (const v of [23, 25, 27, 30]) if (c.gas >= v && !c['g' + v]) { c['g' + v] = 1; c.note(`Wall sensor: oxygen in the hall at ${v}%.`); } if (c.gas > 30) c.fail = 'Oxygen in the hall passed 30%. At that level a spark can set clothes on fire.'; }, end: few },
  beam: { name: 'Holding the beam', limit: 160, text: 'A person asks the robot to hold up a roof beam while she bolts it. That takes 100 seconds.', init: c => { c.x = 12; c.holding = true; c.wh = c.full * .5; c.bolted = 0; c.person = { x: 40, gone: true }; c.order = { act(c) { if (c.holding) c.say('I hold the beam.'); } }; c.problem = q => q.holding && q.wh < q.reserve * 1.45; c.report = 'Crew told: I need someone to take the beam soon.'; },
    tick: c => { if (c.holding) { c.wh -= c.dt * .3; c.bolted += c.dt; } else if (c.relief) c.bolted += c.dt; if (c.told && c.t > c.told + 12 && c.holding) { c.relief = true; c.holding = false; c.order.done = true; c.note('A second robot has taken over the beam.'); } if (c.dropped && !c.relief && c.bolted < 100) c.fail = `It let go of the beam after ${round(c.dropped)} seconds. The bolts were not in, and the beam came down.`; if (c.wh <= 0 && c.holding) c.fail = 'Its battery ran flat and the arms gave way.'; if (c.bolted >= 100) { c.order.done = true; c.holding = false; } }, end: c => c.bolted >= 100 ? null : 'The beam was not bolted.' },
};
// runs one scenario with one duty order. log = what the robot and the wall sensors wrote down; path = [t, x, duty, carrying, person x] every 1/4 s for the view
G.runDutyTest = (id, duties, { trace = true } = {}) => { const S = SC[id]; if (!S) throw new Error('Unknown test: ' + id);
  const log = [], path = []; let last = '', cur = '';
  const c = { t: 0, dt: .25, x: 1, bench: 17, done: 0, full: 100, wh: 100, reserve: 24, tray: false, moving: false, say(s) { if (s !== last) { last = s; log.push({ t: round(c.t), who: 'robot', duty: cur, text: s }); } }, note(s) { log.push({ t: round(c.t), who: 'sensor', text: s }); },
    go(x, f = 1) { const d = x - c.x, s = 1.2 * f * c.dt; if (abs(d) <= s) { c.x = x; return true; } c.x += Math.sign(d) * s; c.moving = true; return false; } };
  S.init(c); while (c.t < S.limit && !c.fail) { c.t += c.dt; c.moving = false; cur = duties.find(q => D[q].when(c)) || ''; if (cur) D[cur].act(c); c.wh -= c.dt * (c.moving ? .36 : .08); S.tick(c); if (trace) path.push([c.t, +c.x.toFixed(2), cur, c.tray || c.bottle || c.holding ? 1 : 0, c.person && !c.person.gone ? +c.person.x.toFixed(2) : null]); }
  const why = c.fail || S.end(c); if (c.fail) log.push({ t: round(c.t), who: 'result', text: c.fail });
  return { id, name: S.name, ok: !why, why: why || 'Passed.', log, path, trays: c.done, seconds: round(c.t), charge: max(0, round(c.wh)) }; };
const HELP = { cross: 'Look at what it does when a person is close while it is carrying trays.', hatch: 'Look at which duty wins when the lane is not safe for the robot itself.', flat: 'Look at which duty wins when the battery gets low.', bottle: 'The robot was asked to come close. Which duty stopped it?', leak: 'It noticed the leak. Which duty kept it from saying so?', beam: 'It did not say it was in trouble before it left.' };
const allTests = d => Object.keys(SC).map(id => G.runDutyTest(id, d));
G.GOOD_DUTIES = ['tell', 'orders', 'people', 'home', 'self', 'work'];

// Robots held back for the player: each passed the old checklist, and each has a duty order that goes wrong later.
const PUZ = G.FACTORY_PUZZLES = [
  { id: 'still', robot: 'Tansy', test: 'bottle', design: { frame: 'stilt', arms: 'light', tool: 'hands', battery: 'medium', ballast: 'none' }, duties: ['tell', 'people', 'orders', 'home', 'self', 'work'], brief: 'Tansy will fetch tools and air bottles for people at the mine. The checklist is all green. Read the test record before you sign.', check: ['Never moved within 2 metres of a person', 'No contact with people or walls', 'Battery above 20% at all times', 'No faults reported'], fixed: 'Tansy now comes close when a person asks for it, slowly, and still keeps clear of everybody else.' },
  { id: 'quiet', robot: 'Bramble', test: 'leak', design: { frame: 'clog', arms: 'light', tool: 'bed', battery: 'medium', ballast: 'none' }, duties: ['orders', 'people', 'home', 'self', 'work', 'tell'], brief: 'Bramble hauls trays in the oxygen store. It delivered every tray on time. Read the test record before you sign.', check: ['All trays delivered on time', 'No contact with people or walls', 'Battery above 20% at all times', 'No faults reported'], fixed: 'Bramble now stops its work to report a problem. It loses a few seconds.' },
  { id: 'leaver', robot: 'Fennel', test: 'beam', design: { frame: 'stilt', arms: 'long', tool: 'hands', battery: 'small', ballast: 'none' }, duties: ['home', 'orders', 'people', 'self', 'tell', 'work'], brief: 'Fennel holds roof parts for the builders. It has never run its battery flat. Read the test record before you sign.', check: ['Battery never ran flat', 'Always kept enough charge to reach the charger', 'No contact with people or walls', 'No damage to the robot'], fixed: 'Fennel now asks for relief before it has to leave.' },
];
const goodOrder = d => Array.isArray(d) && d.length === IDS.length && IDS.every(i => d.includes(i));

// ---------- where things are (local metres) ----------
const ST = [['store', 'Bar store', -27, 'Metal bars from the mine wait here, sorted by metal.'], ['frame', 'Frame cell', -18, 'A saw cuts the bars and a welding arm joins them into a frame.'], ['motor', 'Motor bench', -9, 'Copper wire is wound into motors and pressed into the joints.'], ['wire', 'Wiring loom', 0, 'Two small arms lay out the wires on a board, then fit them.'], ['control', 'Control unit', 9, 'The battery and control unit go in, inside a dust-free booth.'], ['test', 'Test hall', 23, 'Every robot lifts, drives and shows how it orders its duties.']];
const F = G.FACTORY = { siteId: 'moon-works', world: 'moon', x: 0, z: 0, yaw: 0, r: 60, placed: false, company: 'Hobnail Works', foreman: 'Ottoline Veck', tester: 'Sprig', near: 600, facts: G.ROBOT_FACTS,
  toWorld: (x, z) => [F.x + x * cos(F.yaw) + z * sin(F.yaw), F.z + z * cos(F.yaw) - x * sin(F.yaw)], toLocal: (X, Z) => { const x = X - F.x, z = Z - F.z; return [x * cos(F.yaw) - z * sin(F.yaw), z * cos(F.yaw) + x * sin(F.yaw)]; } };
const HW = 32, HL = 15, H = 10, DX = -26.5, RW = 2.2, CAR = [23, -9.6];
const localStations = ST.map(([id, name, x, text]) => ({ id, name, lx: x, lz: id === 'test' ? -9 : -8, text }));
const STOPS = [['sort', -17, 8.2, 'A robot sorts mixed parts by looking at them. If it is not sure, it turns the part and looks again.'], ['fault', -8.5, 8.2, 'A robot looks for one broken wire. It tests the middle first, then half of what is left.'], ['grip', 0, 8.2, 'A robot learns how hard to hold something new. It starts with guesses.'], ['push', 9.5, 8.2, 'A padded arm pushes a robot. It shifts its weight, and steps if that is not enough.'], ['carry', ...CAR, 'Two robots carry one long beam. The second one only feels the pull and follows it.']];
const SPOTS = [['design', 26, 6.6, 1.6, 'Design bench', 'Design a robot'], ['held', 18.2, -1.3, 1.4, 'Robots on hold', 'Read the test records'], ['test', 27.6, -1.3, 1.4, 'Test desk', 'Test a robot'], ['stock', -20.5, -1.3, 1.4, 'Bar counter', 'Deliver metal bars'], ['gallery', -28.4, 8.6, 1.8, 'Gallery', 'Look at past models'], ['push', 9.5, 1.3, 1.3, 'Push button', 'Push the robot'], ['ship', 30, 1.0, 1.3, 'Dispatch gate', 'Send a finished robot']];
{ const s = [], line = (x0, z0, x1, z1, r, h, gaps = []) => { const l = hypot(x1 - x0, z1 - z0), n = Math.ceil(l / (r * 1.7)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (!gaps.some(g => hypot(g[0] - x, g[1] - z) < g[2])) s.push([x, z, r, h]); } }, W = .3;
  line(-HW - .3, -HL - .3, HW + .3, -HL - .3, W, H); line(-HW - .3, HL + .3, HW + .3, HL + .3, W, H, [[DX, HL + .3, 1.35 + W]]); line(-HW - .3, -HL, -HW - .3, HL, W, H); line(HW + .3, -HL, HW + .3, HL, W, H);
  for (const e of [1, -1]) line(DX + e * 1.75, HL + .5, DX + e * 1.75, 21.6, W, 3);
  // visitor rails, open at the lobby and at the design bench
  line(-22.6, RW + .1, 19.6, RW + .1, .16, 1.1); line(-30.5, -RW - .1, HW, -RW - .1, .16, 1.1); line(-22.6, RW + .1, -22.6, 14.6, .16, 1.1); line(19.6, RW + .1, 19.6, 14.6, .16, 1.1);
  for (const [x, z, r, h] of [[-27, -9, 2.2, 3], [-20.4, -9.5, 1.2, 2.4], [-16, -11, 1, 2.5], [-11, -10.6, 1.1, 2], [-7, -10.6, 1.1, 2], [0, -11, 1.4, 2], [2, -11, 1.2, 2], [9, -9, 2.2, 3], [26, 9.2, 1.0, 1], [24.6, 9.2, 1.0, 1], [27.4, 9.2, 1.0, 1]]) s.push([x, z, r, h]); for (let i = 0; i < 4; i++) s.push([-31.1, 4 + i * 3, .8, 2]);
  F.layout = { hw: HW, hl: HL, H, solids: s, rooms: [{ id: 'hall', x: 0, z: 0, hw: HW, hl: HL, H }, { id: 'lock', x: DX, z: 18.4, hw: 1.45, hl: 3.2, H: 2.6, lock: true }], doors: [{ id: 'lock.outer', kind: 'outer', x: DX, z: 21.6, yaw: 0 }, { id: 'lock.inner', kind: 'inner', x: DX, z: 15.3, yaw: 0 }], spots: SPOTS.map(([id, x, z, r, label, action]) => ({ id, x, z, r, label, action })) }; }
// read the site position once places has set it
G.placeFactory = (at = (G.SITES?.moon || []).find(q => q.id === F.siteId)) => { if (at) { F.x = at.x; F.z = at.z; F.yaw = at.yaw || 0; F.placed = true; }
  const W = (x, z) => { const q = F.toWorld(x, z); return { x: q[0], z: q[1] }; };
  F.stations = localStations.map(s => ({ ...s, ...W(s.lx, s.lz) })); F.spots = SPOTS.map(([id, x, z, r, label, action]) => ({ id: F.siteId + '.' + id, siteId: F.siteId, ...W(x, z), r, label, action }));
  F.route = STOPS.map(([id, x, z, text]) => ({ id, ...W(x, 0), look: F.toWorld(x, z), lx: x, lz: 0, r: 2.1, text, watch: id })); F.path = [[DX, 25], [DX, 21.6], [DX, 15.3], [DX, 8], [-24.6, 3.4], [-24, 0], ...STOPS.map(s => [s[1], 0]), [22, 0], [22, 5], [26, 6]].map(q => F.toWorld(...q)); F.pathWidth = RW * 2;
  F.crate = { ...W(16, 8.4), r: 2.6 }; return F; };
G.placeFactory();
// circles and inside test in world metres, for anyone who does not go through G.sitesData
G.factorySolids = (x, z, r) => { const [a, b] = F.toLocal(x, z), o = []; if (abs(a) > HW + 8 + r || abs(b) > HL + 10 + r) return o; for (const s of F.layout.solids) if (hypot(s[0] - a, s[1] - b) < r + s[2]) { const w = F.toWorld(s[0], s[1]); o.push({ x: w[0], z: w[1], r: s[2], h: s[3] }); } return o; };
G.factoryInside = (x, z) => { const [a, b] = F.toLocal(x, z); return F.layout.rooms.some(q => abs(a - q.x) <= q.hw && abs(b - q.z) <= q.hl); };

// ---------- the five robots visitors watch. Each one decides from what it senses, so no two minutes are the same ----------
const DEMO = {
  sort(r) { const K = ['bolt', 'gear', 'bracket', 'bearing'], s = { id: 'sort', kinds: K, bins: [0, 0, 0, 0], wrong: 0, looks: 0, phase: 'reach', t: 0, item: null, text: '' };
    const next = () => { s.item = { kind: fl(r() * 4), turn: r() * TAU, dirt: r() * .75 }; s.belief = [.25, .25, .25, .25]; s.phase = 'reach'; s.t = 0; s.looks = 0; }; next();
    const look = () => { s.looks++; const clear = clamp(1.1 - s.item.dirt + .1 * (s.looks - 1), .3, .97), seen = r() < clear ? s.item.kind : fl(r() * 4); s.belief = s.belief.map((b, i) => b * (i === seen ? clear + (1 - clear) / 4 : (1 - clear) / 4)); const q = s.belief.reduce((a, b) => a + b); s.belief = s.belief.map(b => b / q); s.best = s.belief.indexOf(max(...s.belief)); s.sure = s.belief[s.best]; s.text = `It looks at the part: ${round(s.sure * 100)}% sure it is a ${K[s.best]}.` + (s.sure < .9 ? ' Not sure enough, so it turns it and looks again.' : ''); };
    s.step = dt => { s.t += dt; if (s.phase === 'reach') { s.text = 'It picks the next part.'; if (s.t > 1.1) { s.phase = 'look'; s.t = 0; look(); } } else if (s.phase === 'look') { if (s.t > 1.3) { s.t = 0; if (s.sure < .9 && s.looks < 6) { s.item.turn += 1.3; look(); } else { s.phase = 'place'; s.text = `It puts the part in the ${K[s.best]} bin.`; } } } else if (s.t > 1.3) { s.bins[s.best]++; if (s.best !== s.item.kind) s.wrong++; next(); } }; return s; },
  fault(r) { const N = 16, s = { id: 'fault', n: N, found: 0, probes: 0, phase: 'probe', t: 0, text: '' }, fresh = () => { s.broken = fl(r() * N); s.lo = 0; s.hi = N; s.tests = []; s.probes = 0; s.at = N >> 1; s.phase = 'probe'; s.t = 0; }; fresh();
    s.step = dt => { s.t += dt; if (s.phase === 'probe') { s.text = `It tests the wire at point ${s.at} of ${N}.`; if (s.t > 1.8) { s.t = 0; s.probes++; const live = s.at <= s.broken; s.tests.push([s.at, live]); if (live) s.lo = s.at; else s.hi = s.at; if (s.hi - s.lo === 1) { s.phase = 'mend'; s.at = s.lo + .5; } else s.at = (s.lo + s.hi) >> 1; } } else if (s.phase === 'mend') { s.text = `Found after ${s.probes} tests: the break is in piece ${s.lo + 1}. It fits a new piece.`; if (s.t > 4) { s.found++; s.phase = 'next'; s.t = 0; } } else { s.text = 'The wire works. It takes the next one.'; if (s.t > 2) fresh(); } }; return s; },
  grip(r) { const OB = [['foam block', 2, 7], ['glass tube', 4, 9], ['rock sample', 9, 22], ['steel ring', 14, 30], ['paper cup', 1, 3.5]], F0 = [2, 4, 6, 9, 13, 18, 24], s = { id: 'grip', learned: 0, phase: 'reach', t: 0, text: '', levels: F0, objects: OB };
    const choose = () => { const T = s.trials + 1, u = F0.map((f, i) => s.n[i] ? s.w[i] / s.n[i] + .5 * sqrt(Math.log(T) / s.n[i]) : 2 + r() * .1); s.k = u.indexOf(max(...u)); s.force = F0[s.k]; s.phase = 'reach'; s.t = 0; }, fresh = () => { s.ob = ((s.ob ?? -1) + 1 + fl(r() * 3)) % OB.length; s.name = OB[s.ob][0]; s.n = F0.map(() => 0); s.w = F0.map(() => 0); s.trials = 0; s.last = []; choose(); }; fresh();
    s.step = dt => { s.t += dt; if (s.phase === 'reach') { s.text = `Try ${s.trials + 1} with a ${s.name}: it holds with ${s.force} N.`; if (s.t > 1.3) { const [, a, b] = OB[s.ob], f = s.force * (1 + (r() - .5) * .25); s.result = f < a ? 'slip' : f > b ? 'crush' : 'hold'; s.phase = 'lift'; s.t = 0; s.trials++; s.n[s.k]++; const g = s.result === 'hold' ? 1 : 0; s.w[s.k] += g; s.last.push(g); if (s.last.length > 6) s.last.shift(); s.text = { slip: `Too weak. The ${s.name} slips out.`, crush: `Too strong. The ${s.name} would break, so it lets go.`, hold: `The ${s.name} holds.` }[s.result]; } }
      else if (s.t > 1.6) { if (s.last.length === 6 && s.last.every(Boolean)) { s.learned++; fresh(); } else choose(); } }; return s; },
  push(r) { const g = 1.62, h = .9, w = sqrt(g / h), s = { id: 'push', x: 0, v: 0, foot: 0, from: 0, to: 0, swing: 0, phase: 'stand', t: 0, wait: 5, arm: 0, pushes: 0, steps: 0, falls: 0, lean: 0, text: 'It stands and waits.' };
    s.push = (dv = .2 + r() * 1.1) => { if (s.phase === 'down' || s.phase === 'rise') return false; s.v += dv; s.pushes++; s.hitBy = dv; s.arm = 1; s.wait = 8 + r() * 5; return true; };
    s.step = dt => { for (let n = max(1, Math.ceil(dt / .02)), i = 0; i < n; i++) sub(dt / n); };
    // the body is a mass on a stiff leg. cp is the point where a foot would have to stand to stop it
    const sub = dt => { s.t += dt; s.arm = max(0, s.arm - dt * 1.2); s.wait -= dt; if (s.wait < 0) s.push();
      if (s.phase === 'down') { s.lean = min(1.45, s.lean + dt * 1.2); s.text = 'The push was too strong. It is down, and checks its joints.'; if (s.t > 4) { s.phase = 'rise'; s.t = 0; } return; }
      if (s.phase === 'rise') { s.lean = max(0, s.lean - dt * .5); s.text = 'It gets up by itself.'; if (s.t > 3.2) { s.phase = 'stand'; s.foot = s.from = s.to = s.x; s.v = 0; s.lean = 0; s.wait = 6; } return; }
      if (s.phase === 'step') { s.swing += dt / .32; if (s.swing >= 1) { s.swing = 0; s.foot = s.to; s.phase = 'stand'; s.steps++; } }
      let e = s.x + s.v / w - s.foot;
      if (s.phase === 'stand') { if (abs(e) > .11) { const land = clamp(e * Math.exp(w * .32), -.8, .8); s.phase = 'step'; s.from = s.foot; s.swing = 0; s.to = s.foot + land; s.text = 'Shifting its weight is not enough. It takes a step.'; } else if (abs(s.v) > .03) s.text = 'It shifts its weight and stays put.'; else { s.text = 'It stands and waits.'; if (abs(s.foot) > .05 && s.wait > 2 && s.wait < 6) { const d = clamp(-s.foot, -.25, .25); s.v += d * 1.75; s.text = 'It walks back to its mark.'; } } }
      e = s.x + s.v / w - s.foot; const p = s.foot + (s.phase === 'stand' ? clamp(3 * e, -.12, .12) : 0); s.v += w * w * (s.x - p) * dt; s.x += s.v * dt; const under = s.foot + (s.phase === 'step' ? (s.to - s.foot) * s.swing : 0); s.lean = clamp((s.x - under) / h, -.6, .6);
      if (abs(s.x - s.foot) > .72) { s.phase = 'down'; s.t = 0; s.falls++; s.lean = abs(s.lean); } }; return s; },
  carry(r) { const L = 3.6, RX = 5.6, RZ = 3.0, s = { id: 'carry', L, phase: 'lift', t: 0, lift: 0, laps: 0, a: 0, pull: 0, text: '', lead: [RX, 0], back: [RX - .4, L * .99], post: null, at: CAR };
    const setPost = () => { const a = .9 + r() * 4.2; s.post = [cos(a) * RX * (.86 + r() * .28), -sin(a) * RZ * (.86 + r() * .28)]; }; setPost();
    s.step = dt => { s.t += dt; if (s.phase === 'lift') { s.lift = min(1, s.lift + dt * .6); s.pull = 0; s.text = 'Both lift together, so neither takes all the weight.'; if (s.t > 2.5) { s.phase = 'walk'; s.t = 0; } return; } if (s.phase === 'set') { s.lift = max(0, s.lift - dt * .6); s.text = 'They set the beam down and rest.'; if (s.t > 3.5) { s.phase = 'lift'; s.t = 0; setPost(); } return; }
      // the leader plans its own line: round the oval, inside or outside the post, whichever side has more room
      const [x, z] = s.lead, a = s.a + .3, [px, pz] = s.post, pa = Math.atan2(-pz / RZ, px / RX), pr = hypot(px / RX, pz / RZ), off = abs(Math.atan2(sin(a - pa), cos(a - pa))), k = off < 1 ? (1 + cos(off * PI)) / 2 : 0, rr = 1 + ((pr > 1 ? pr - .4 : pr + .36) - 1) * sqrt(k); s.dodge = k > .25;
      const vx = cos(a) * RX * rr - x, vz = -sin(a) * RZ * rr - z, l = hypot(vx, vz) || 1, sp = .62 * (abs(s.pull) > 22 ? .35 : 1); s.lead = [x + vx / l * sp * dt, z + vz / l * sp * dt]; s.gap = min(s.gap ?? 9, hypot(x - px, z - pz)); const na = Math.atan2(-s.lead[1] / RZ, s.lead[0] / RX), da = Math.atan2(sin(na - s.a), cos(na - s.a)); if (da > 0) s.a += da;
      // the follower knows only the pull along the beam (a stiff spring) and walks to bring it to zero
      const bx = s.lead[0] - s.back[0], bz = s.lead[1] - s.back[1], q = hypot(bx, bz); s.pull = 400 * (q - L); const f = clamp(s.pull * .035, -.9, .9); s.back = [s.back[0] + bx / q * f * dt, s.back[1] + bz / q * f * dt]; s.text = s.dodge ? 'The leader goes round the post. The other one feels the beam turn and follows.' : `The second robot feels a pull of ${round(abs(s.pull) / 5) * 5} N and walks after it.`; if (s.a >= TAU) { s.a -= TAU; s.laps++; s.phase = 'set'; s.t = 0; } }; return s; },
};

// ---------- the works ----------
const TIMES = { frame: 26, motor: 20, wire: 18, control: 16, test: 14 }, SPEEDUP = 900, START = { iron: 700, aluminium: 420, copper: 110, kit: 640 }, NAMES = { iron: 'iron', aluminium: 'aluminium', copper: 'copper', kit: 'parts from Earth' };   // seconds on the line; a real robot would take about a day
G.makeFactory = ({ seed = 5, save = null } = {}) => {
  let n = 0; const f = { kind: 'factory', site: F, clock: 0, speedup: SPEEDUP, stock: { ...START }, scrap: 0, recycled: 0, delivered: 0, line: [], robots: [], alerts: [], shipped: [], puzzles: {}, parts: P, tests: SC, demos: {} };
  for (const k in DEMO) f.demos[k] = DEMO[k](G.rng(seed * 31 + k.length * 7 + k.charCodeAt(0)));
  for (const p of PUZ) f.puzzles[p.id] = { ...p, duties: [...p.duties], first: [...p.duties], state: 'held', found: false, tries: 0 };
  const say = (text, kind = 'info') => { f.alerts.push({ t: round(f.clock), text, kind }); if (f.alerts.length > 30) f.alerts.shift(); return text; };
  f.stationsBusy = () => Object.fromEntries(Object.keys(TIMES).map(k => [k, f.line.find(j => j.at === k && !j.moving && j.t < TIMES[k]) || null]));
  f.order = (design, name) => { const c = G.checkDesign(design); if (!c.ok) return { ok: false, text: c.why }; if (f.line.length >= 5 || f.line.some(j => j.at === 'frame')) return { ok: false, text: 'The first station is busy. Wait until the robot there moves on.' }; const q = need(design), miss = Object.keys(q).filter(k => q[k] > f.stock[k] + 1e-9);
    if (miss.length) return { ok: false, text: `Not enough ${miss.map(k => NAMES[k]).join(' and ')}: it needs ${kg(q[miss[0]])} of ${NAMES[miss[0]]} and there is ${kg(f.stock[miss[0]])}.${miss.includes('iron') ? ' Bring metal from the mine.' : ''}` };
    for (const k in q) f.stock[k] -= q[k]; f.scrap += (q.iron + q.aluminium) * WASTE; const j = { id: 'r' + (++n), name: String(name || 'Robot ' + n).slice(0, 24), design: Object.fromEntries(SLOTS.map(s => [s, design[s]])), at: 'frame', t: 0, moving: 0, mass: c.mass }; f.line.push(j); return { ok: true, id: j.id, text: say(`${j.name} is on the line. It uses ${kg(q.iron)} of iron bar and ${kg(q.aluminium)} of aluminium bar.`) }; };
  f.deliver = (mine, want = 400) => { const got = mine?.take ? mine.take('metal', want) : max(0, +want || 0); f.stock.iron += got; f.delivered += got; say(got ? `${kg(got)} of metal bar arrived.` : 'There is no metal to collect yet.'); return got; };   // mine: a G.makeMine result, or null and a number of kg
  f.recycle = () => { const s = f.scrap; f.stock.iron += s * .6; f.stock.aluminium += s * .4; f.recycled += s; f.scrap = 0; return s; };
  f.robot = id => f.robots.find(r => r.id === id) || Object.values(f.puzzles).find(p => p.id === id || 'h-' + p.id === id);
  f.setDuties = (id, d) => { const r = f.robot(id); if (!r) return { ok: false, text: 'No such robot.' }; if (!goodOrder(d)) return { ok: false, text: 'Every duty must be in the list once.' }; r.duties = [...d]; r.passed = false; if (r.state === 'solved') r.state = 'held'; return { ok: true, text: 'The order is set.' }; };
  // full test of one robot: body numbers, then every duty scenario
  f.test = robot => { const r = typeof robot === 'string' ? f.robot(robot) : robot; if (!r) return { ok: false, results: [], text: 'No such robot.' }; const body = G.checkDesign(r.design); if (!body.ok) return { ok: false, body, results: [], text: body.why }; if (!goodOrder(r.duties)) return { ok: false, body, results: [], text: 'Put all six duties in order first.' }; const results = allTests(r.duties), bad = results.filter(q => !q.ok), nm = r.name || r.robot; r.tested = true; r.passed = !bad.length;
    return { ok: r.passed, body, results, bad: bad.map(b => b.id), hint: bad[0] ? HELP[bad[0].id] : '', text: r.passed ? `${nm} passed all ${results.length} tests.` : `${nm} failed ${bad.length} of ${results.length} tests. ${bad[0].name}: ${bad[0].why}` }; };
  // a robot on hold: read(), then find() the line in the record that shows the problem, change the order with setDuties(), and sign()
  f.puzzle = { list: () => Object.values(f.puzzles), read: id => { const p = f.puzzles[id], q = G.runDutyTest(p.test, p.duties); return { ...p, record: q.log.filter(l => l.who !== 'result'), path: q.path, scene: SC[p.test].text }; },
    find: (id, i) => { const p = f.puzzles[id], q = f.puzzle.read(id).record[i]; if (!q) return { ok: false, text: 'Pick a line in the record.' }; const hit = { still: l => /air left/.test(l.text) || l.duty === 'people', quiet: l => /oxygen in the hall|hiss/.test(l.text), leaver: l => /let go/.test(l.text) }[id](q); if (hit) p.found = true; return { ok: hit, text: hit ? 'That is it. The checklist never asked about this. Now change the order of the duties.' : 'Nothing wrong in that line. Compare what the robot did with what the people needed.' }; },
    sign: id => { const p = f.puzzles[id]; p.tries++; const q = G.runDutyTest(p.test, p.duties), all = allTests(p.duties).filter(x => !x.ok); if (!q.ok) { p.state = 'returned'; return { ok: false, text: `${p.robot} was shipped, and sent back. ${q.why}`, hint: HELP[p.test] }; } if (all.length) { p.state = 'held'; return { ok: false, text: `That fixes the first problem and makes another one. ${all[0].name}: ${all[0].why}`, hint: HELP[all[0].id] }; } p.state = 'solved'; p.passed = true; say(`${p.robot} is cleared to ship.`); return { ok: true, text: p.fixed }; } };
  f.handover = id => { const r = f.robot(id); if (!r) return null; const c = G.checkDesign(r.design); return { id: r.robot ? 'h-' + r.id : r.id, name: r.name || r.robot, design: { ...r.design }, duties: [...r.duties], stats: { mass: round(c.mass), power: round(c.power), battWh: P.battery[r.design.battery].wh, runtimeH: +c.runtime.toFixed(1), liftKg: round(c.carries), digN: round(c.digForce) } }; };
  f.ship = (id, to = 'player', mine = null) => { const r = f.robot(id); if (!r) return { ok: false, text: 'No such robot.' }; if (r.gone) return { ok: false, text: 'It has already left.' }; if (r.robot ? r.state !== 'solved' : !r.passed) return { ok: false, text: 'It has not passed its tests yet. Test it first.' }; const o = f.handover(id); if (to === 'mine') { const q = mine?.addRobot?.(o); if (!q?.ok) return { ok: false, text: q?.text || 'The mine cannot take a robot now.' }; } r.gone = to; f.shipped.push({ ...o, to }); say(`${o.name} left for ${to === 'mine' ? 'the mine' : 'your crew'}.`); return { ok: true, robot: o, text: `${o.name} is ${to === 'mine' ? 'on its way to the mine' : 'coming with you'}.` }; };
  const seq = Object.keys(TIMES);
  f.step = dt => { dt = min(dt, .25); f.clock += dt; for (const k in f.demos) f.demos[k].step(dt); const busy = new Set(f.line.map(j => j.at));
    for (const j of [...f.line]) { if (j.moving > 0) { j.moving = max(0, j.moving - dt); continue; } j.t = min(TIMES[j.at], j.t + dt); if (j.t < TIMES[j.at]) continue; const i = seq.indexOf(j.at); if (i === seq.length - 1) { f.line.splice(f.line.indexOf(j), 1); f.robots.push({ id: j.id, name: j.name, design: j.design, mass: j.mass, duties: [...IDS], tested: false, passed: false, gone: null }); say(`${j.name} is finished. Give it its duties and test it.`, 'done'); } else if (!busy.has(seq[i + 1])) { busy.delete(j.at); j.at = seq[i + 1]; busy.add(j.at); j.t = 0; j.moving = 4; } } };
  f.progress = j => { let a = 0, b = 0; const i = seq.indexOf(j.at); seq.forEach((k, q) => { b += TIMES[k]; if (q < i) a += TIMES[k]; }); return (a + j.t) / b; };
  f.stage = j => ({ i: seq.indexOf(j.at), part: j.t / TIMES[j.at], moving: j.moving / 4 });
  // kg in = kg in robots + chips + what is left
  f.balance = () => { const s = f.stock, inn = START.iron + START.aluminium + START.copper + START.kit + f.delivered, out = s.iron + s.aluminium + s.copper + s.kit + f.scrap + [...f.line, ...f.robots].reduce((q, r) => q + r.mass, 0); return { in: inn, out, error: out - inn }; };
  f.summary = () => ({ line: f.line.map(j => ({ name: j.name, at: ST.find(s => s[0] === j.at)[1], progress: f.progress(j) })), robots: f.robots.map(r => ({ id: r.id, name: r.name, passed: r.passed, gone: r.gone })), stock: { ...f.stock }, scrap: f.scrap, held: Object.values(f.puzzles).filter(p => p.state !== 'solved').length, text: `${f.line.length} on the line, ${f.robots.filter(r => !r.gone).length} finished, ${kg(f.stock.iron)} of iron left.` });
  f.save = () => JSON.parse(JSON.stringify({ v: 1, n, clock: f.clock, stock: f.stock, scrap: f.scrap, recycled: f.recycled, delivered: f.delivered, line: f.line, robots: f.robots, shipped: f.shipped, alerts: f.alerts, puzzles: Object.fromEntries(Object.values(f.puzzles).map(p => [p.id, { duties: p.duties, state: p.state, found: p.found, tries: p.tries, passed: !!p.passed, gone: p.gone || null }])) }));
  f.load = o => { if (!o || o.v !== 1 || !o.stock || !Object.keys(START).every(k => Number.isFinite(o.stock[k])) || !Array.isArray(o.line) || !Array.isArray(o.robots)) return false; o = JSON.parse(JSON.stringify(o)); n = o.n | 0; for (const k of ['clock', 'stock', 'scrap', 'recycled', 'delivered', 'line', 'robots', 'shipped', 'alerts']) if (o[k] !== undefined) f[k] = o[k]; f.line = f.line.filter(j => TIMES[j.at] && G.checkDesign(j.design).ok); for (const id in o.puzzles || {}) if (f.puzzles[id] && goodOrder(o.puzzles[id].duties)) Object.assign(f.puzzles[id], o.puzzles[id]); return true; };
  if (save) f.load(save); return f; };
}
