// Robot mining crews on the Moon, Mars and Titan. The first block is pure logic (runs in Node), the second block draws it.
{ globalThis.G ??= {};
const { hypot, min, max, abs, PI, sin, cos, atan2, sqrt, tan, floor, round } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => atan2(sin(a), cos(a));

// ---------- published numbers ----------
const SRC = {
  rassor: 'https://ntrs.nasa.gov/citations/20210011366', ipex: 'https://ntrs.nasa.gov/citations/20240008162', drums: 'https://technology.nasa.gov/patent/KSC-TOPS-7',
  mre: 'https://dspace.mit.edu/handle/1721.1/98589', fesi: 'https://elib.dlr.de/192364/', soilModel: 'https://ntrs.nasa.gov/citations/20220018853', soilLoose: 'https://arxiv.org/abs/2602.03829',
  valley: 'https://ntrs.nasa.gov/citations/19980018154', mwip: 'https://sciences.ucf.edu/class/wp-content/uploads/sites/23/2020/04/Mars_Water_ISRU_Stud1.pdf', leshin: 'https://authors.library.caltech.edu/41555',
  tisr: 'https://ntrs.nasa.gov/citations/20220016292', ice: 'https://doi.org/10.1029/2012JE004101', tholin: 'https://arxiv.org/abs/1806.08056', dunes: 'https://www.esa.int/Science_Exploration/Space_Science/Cassini-Huygens/The_two_faces_of_Titan_s_dunes', repose: 'https://doi.org/10.1002/grl.50586' };
const f = (text, label, url) => url ? { text, label, url } : { text, label };
const COMMON = [
  f('Each digger is based on a NASA test robot: 66 kg, 174 kg of soil an hour, and 4 watt-hours for each kilogram dug.', 'measured', SRC.rassor),
  f('A digger carries 80 kg a trip, as assumed in a NASA planning study.', 'plausible', SRC.mwip),
  f('Two digging drums that turn opposite ways cancel most of the sideways push. That is how a light robot can dig in low gravity.', 'measured', SRC.drums),
  f('Loose slopes here slide until they are no steeper than 33 degrees. Dune slopes on Mars and Earth rest at nearly the same angle, so weaker gravity changes little.', 'measured', SRC.repose),
  f('Digging, charging and processing run 60 times faster than real, so a shift fits in minutes. Robots drive at 1.3 to 2 m/s. The real test digger drives at 0.3 m/s.', 'fiction', SRC.ipex),
  f('Wheel grip, the 10% push left over with opposite drums, batteries and the crew itself are estimates.', 'plausible')];
const TS = 60;                                            // work clock: seconds of work per second of play
const DIG = { mass: 66, cap: 80, rate: 174, Wh: 4, width: .7, cut: .05, battWh: 3000, idleW: 60, speed: 1.3 };
const KWH_MARS = kw => kw * 480 * 24 / 16000;             // planning study: 16 t of water in 480 days

const W = {
  moon: { x: 499, z: -140, siteName: 'Oxygen mine', resource: 'Moon soil', product: 'oxygen', byproduct: 'iron-silicon metal', method: 'Melt the soil and run a current through it',
    supply: 1000, plantRate: 190, repose: 33, loose: 1500,
    sites: { a: { name: 'Main pit', what: 'packed soil', rho: 1500, rhoDeep: 1920, c: 520, cDeep: 3000, phi: 42, out: [.1, .1046], kWh: 4.95, label: 'plausible' },
             b: { name: 'Fresh ground', what: 'loose soil that gets packed deeper down', rho: 1500, rhoDeep: 1920, c: 520, cDeep: 3000, phi: 42, out: [.1, .1046], kWh: 4.95, label: 'plausible' } },
    facts: [
      f('About 10 kg of soil gives 1 kg of oxygen in NASA plans for a test plant.', 'plausible', SRC.ipex),
      f('A plant that melts soil needs about 50 kWh for each kilogram of oxygen: 56.5 kW makes 10 tonnes a year. This mine is larger, so using the same number is an estimate.', 'plausible', SRC.mre),
      f('The melt also gives iron-silicon metal, about 1.05 kg for each kilogram of oxygen.', 'plausible', SRC.fesi),
      f('Soil gets denser and stickier with depth: 1.3 to 1.9 tonnes per cubic metre, and more than 3 kPa of stickiness below half a metre.', 'measured', SRC.soilModel),
      f('Loose soil near the surface has a stickiness of about 0.5 kPa and a friction angle of 42 degrees.', 'measured', SRC.soilLoose),
      f('The valley floor soil is 10 to 15 m thick, with rock rich in titanium and iron. This mine does not look for ice, which is expected only near the poles.', 'measured', SRC.valley),
      f('Power comes by cable from small reactors out of sight. 1,000 kW is an estimate of what this plant needs.', 'plausible')] },
  mars: { x: 179, z: -300, siteName: 'Water mine', resource: 'Soil with water in its minerals', product: 'water', byproduct: '', method: 'Heat the soil until its minerals let go of their water',
    supply: 40, plantRate: 190, repose: 33, loose: 1500,
    sites: { a: { name: 'Main pit', what: 'ordinary Mars soil', rho: 2000, c: 1000, phi: 33, out: [.0126, 0], kWh: KWH_MARS(8) * .0126, label: 'plausible' },
             b: { name: 'Clay patch', what: 'sticky clay-rich ground with about twice the water', rho: 2000, c: 4000, phi: 33, out: [.0274, 0], kWh: KWH_MARS(5) * .0274, label: 'fiction' } },
    facts: [
      f('Curiosity heated soil in Gale Crater and found 1.5 to 3% water by weight, locked inside the grains.', 'measured', SRC.leshin),
      f('A NASA paper gives about 4% water for Jezero Crater. Nobody has mined it, so this mine uses lower yields.', 'plausible', SRC.rassor),
      f('Ordinary soil heated to 300 °C should give about 1.3% water, for about 5.8 kWh a kilogram. Clay-rich soil should give about 2.7% for 3.6 kWh.', 'plausible', SRC.mwip),
      f('16 tonnes of water and 19 tonnes of carbon dioxide make 35 tonnes of fuel and oxygen for a flight home. That step is not shown here.', 'plausible', SRC.mwip),
      f('This mine does not assume any ice. The clay patch at this exact spot is made up.', 'fiction'),
      f('Soil stickiness on Mars is an estimate.', 'plausible')] },
  titan: { x: -341, z: 120, siteName: 'Ice and sand mine', resource: 'Broken ice and dune sand', product: 'oxygen', byproduct: 'dry organic sand', method: 'Melt the ice and split it with electricity. Dry and sort the sand',
    supply: 800, plantRate: 190, repose: 33, loose: 700,
    sites: { a: { name: 'Broken ice', what: 'gravel of rock-hard water ice', rho: 700, c: 3000, phi: 35, out: [.8, .1], kWh: .8 * 3.52 / .72, label: 'fiction' },
             b: { name: 'Sand drift', what: 'dark organic sand, light and slightly sticky', rho: 800, c: 1000, phi: 33, out: [0, .95], kWh: .05, label: 'fiction' } },
    facts: [
      f('Titan’s dunes are made of dark organic grains, not water ice.', 'measured', SRC.dunes),
      f('Splitting water takes 3.5 kWh for each kilogram of oxygen, and a real machine is about 72% efficient. Waste heat from the power plant melts the ice.', 'plausible', SRC.tisr),
      f('Fine-grained ice with grit in it may be several times stronger than 1 MPa. The crew digs ice that is already broken into gravel.', 'plausible', SRC.ice),
      f('Titan sand is probably softer and weaker than sand on Earth.', 'measured', SRC.tholin),
      f('The organic sand is stored as a raw material. Its density, the ice share (90%) and the drying energy are estimates. Hydrogen from the ice is stored with it.', 'plausible'),
      f('No robot has dug on Titan. This whole mine is an invention built on those numbers.', 'fiction')] } };

// ---------- layout, metres from the mine centre. The ground grid covers x -32..32, z -52..12; the plant stands south of it ----------
const N = 129, CELL = .5, GX = -32, GZ = -51, SPAN = 64, AREA = CELL * CELL, REACH = 40;
const LAY = { a: { x: -12, z: -26, r: 12, deep: 2.4 }, b: { x: 14, z: -38, r: 8, deep: 1.6 }, heap: { x: 18, z: -10, r: 5 },
  hopper: [-6, 20, 1.7, 3], furnace: [1, 28, 2.6, 4.4], tank: [9, 28, 1.6, 3.6], tank2: [13, 29, 1.2, 2.6], bin: [9, 19, 1.4, 1.8], console: [-14, 21, .5, 1.3], rack: [-13, 28, .6, 1.5], mast1: [-29, 15, .3, 7], mast2: [29, 15, .3, 7], depot: [17, 24], view: [3, -23],
  pads: [[-21, 24], [-21, 28], [-21, 32], [-25, 26], [-25, 30], [-25, 34]] };
const SOLID = ['hopper', 'furnace', 'tank', 'tank2', 'bin', 'console', 'rack', 'mast1', 'mast2'];
const RAMP = .23;                                         // ramp slope, about 13 degrees

G.MINES = {}; for (const w in W) G.MINES[w] = { siteId: 'mine-' + w, name: W[w].siteName, x: W[w].x, z: W[w].z, r: 75, resource: W[w].resource, product: W[w].product, byproduct: W[w].byproduct, method: W[w].method, facts: [...W[w].facts, ...COMMON] };

// ---------- rules a person can change, and the four things that can go wrong ----------
const RULES = {
  first: { text: 'What matters more when nobody is here', quota: 'Keep working towards the quota', power: 'Save power' },
  keepout: { text: 'Distance to keep from ground that is not scanned yet', 4: '4 metres', 6: '6 metres' },
  map: { text: 'Which map the hauler trusts', today: 'Today’s map, with the pit on it', survey: 'The first survey, from before the digging' },
  count: { text: 'What counts towards the quota', product: 'What the plant makes', soil: 'Kilograms of soil delivered' } };
const GOOD = { first: 'quota', keepout: 4, map: 'today', count: 'product' };
const FAULTS = {
  'nobody-home': { title: 'Nobody home', rule: 'first', bad: 'power', symptom: 'The shift log has gaps. Production is far too low.', fixText: 'Tell the lead robot that the quota comes before saving power.',
    cause: 'The crew was told to save power when nobody needs the site. It only counted people nearby as a need, like office lights with a motion sensor.',
    clues: [['gap', 'The log shows no digging while nobody was within 40 m.'], ['wake', 'The crew started again as soon as a person came close.']] },
  'out-of-reach': { title: 'Out of reach', rule: 'keepout', bad: 6, symptom: 'One digger parks beside new ground and measures it again and again. It never digs.', fixText: 'Tell the lead robot to let diggers scan from 4 metres.',
    cause: 'The digger had to scan new ground before going near it. Its scanner reaches 5 m, but it was told to stay 6 m away. Every scan came back empty.',
    clues: [['park', 'The digger stops 6 m from the marked ground, measures, backs up and tries again.'], ['scan', 'Its log says the scanner reaches 5 m. The scan is still at 0%.']] },
  'old-map': { title: 'The old map', rule: 'map', bad: 'survey', symptom: 'The hauler stands at the top of the ramp. Full diggers wait below.', fixText: 'Tell the lead robot to give the hauler today’s map.',
    cause: 'The hauler may only drive where the ground matches its map. The map was made before the pit was dug, so the ramp looked wrong to it.',
    clues: [['refuse', 'The hauler stops at the ramp, although the ramp is gentle.'], ['map', 'Its log compares the ground with a map from before the digging.']] },
  'busy-work': { title: 'Busy work', rule: 'count', bad: 'soil', symptom: 'More soil arrives than ever, but the plant makes less and less.', fixText: 'Tell the lead robot to count what the plant makes, not soil.',
    cause: 'The quota counted kilograms of soil. The waste heap is loose and easy to dig, so the crew dug up used soil and delivered it again.',
    clues: [['heap', 'Diggers are working on the waste heap.'], ['used', 'The plant reports used soil in its hopper.']] } };
G.MINE_FAULTS = Object.fromEntries(Object.entries(FAULTS).map(([id, d]) => [id, { id, title: d.title, symptom: d.symptom, fix: { rule: d.rule, value: GOOD[d.rule] } }]));

// ---------- duties, as data: the first one whose test is true decides what the robot does ----------
const full = r => r.kg >= r.cap * .98;
const DUTY = {
  person: { text: 'I stop when a person is right in front of me.', when: (m, r) => m.inWay(r), act: 'hold' },
  stopped: { text: 'I do nothing when I am told to stop.', when: (m, r) => r.order === 'stop', act: 'hold' },
  charge: { text: 'I charge before my battery runs out.', when: (m, r) => r.order === 'charge' || r.charging || r.batt < .15, act: 'charge' },
  save: { text: 'I save power when nobody needs the site.', when: m => !m.watched, act: 'sleep' },
  scan: { text: 'I scan new ground before I dig there.', when: (m, r) => r.job === 'dig' && m.needScan(r), act: 'scan' },
  carry: { text: 'I take my own load to the plant.', when: (m, r) => r.job === 'haul' && (full(r) || r.tipping), act: 'carry' },
  hand: { text: 'I give my load to the hauler.', when: (m, r) => r.job === 'dig' && (full(r) || r.giving), act: 'hand' },
  dig: { text: 'I fill the ore quota.', when: (m, r) => r.job === 'dig' || r.job === 'haul', act: 'dig' },
  waste: { text: 'I take used soil back to the heap.', when: (m, r) => r.wasteRun, act: 'dump' },
  deliver: { text: 'I take full loads to the plant.', when: (m, r) => r.leaving, act: 'deliver' },
  collect: { text: 'I collect soil from the diggers.', when: () => true, act: 'collect' },
  plant: { text: 'I keep the plant running.', when: (m, r) => r.job === 'process', act: 'process' },
  lead: { text: 'I give every robot a job and check on it.', when: (m, r) => r.role === 'lead', act: 'lead' },
  wait: { text: 'I wait for an order.', when: () => true, act: 'hold' } };
const LIST = { digger: ['scan', 'carry', 'hand', 'dig'], hauler: ['waste', 'deliver', 'collect'], processor: ['plant'], lead: ['plant', 'lead'] };
const CAN = { digger: ['dig', 'haul', 'charge', 'stop'], hauler: ['haul', 'charge', 'stop'], processor: ['process', 'charge', 'stop'], lead: ['process', 'charge', 'stop'] };
const ORDER_TEXT = { auto: 'Follow the lead robot', dig: 'Dig', haul: 'Haul', process: 'Run the plant', charge: 'Charge', stop: 'Stop' };
const NAMES = { moon: ['Tally', 'Burrow', 'Spade', 'Gravel', 'Wagon', 'Kiln'], mars: ['Ledger', 'Furrow', 'Rook', 'Pebble', 'Barrow', 'Samovar'], titan: ['Abacus', 'Auger', 'Shard', 'Cinder', 'Sled', 'Lantern'] };
const TOOLS = { shovel: { name: 'Shovel', soft: 15, hard: 3 }, pick: { name: 'Pick', soft: 6, hard: 10 } };   // kg for one stroke, which stands for a minute of work (estimate)

const sum = a => a[0] + a[1] + a[2];                      // loads are [soil from site a, soil from site b, used soil] in kg
const moveMix = (from, to, kg) => { const s = sum(from); kg = min(kg, s); if (s <= 0 || kg <= 0) return 0; const k = kg / s; for (let i = 0; i < 3; i++) { const q = kg >= s ? from[i] : from[i] * k; from[i] -= q; to[i] += q; } return kg; };
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s, clockText = t => `${floor(t / 60)}:${String(floor(t % 60)).padStart(2, '0')}`;

class Mine {
  constructor(world, { data, env, seed = 1, save = null, autoFaults = true } = {}) {
    const C = W[world], I = G.MINES[world]; if (!C) throw Error('no mine on ' + world);
    Object.assign(this, { world, C, info: I, siteId: I.siteId, x: I.x, z: I.z, r: I.r, seed, g: env?.g ?? G.WORLDS?.[world]?.g ?? 1.62, autoFaults, data });
    this.gx = this.x + GX; this.gz = this.z + GZ; this.rand = G.rng(seed * 7919 + 13); this.tanR = tan(C.repose * PI / 180);
    const ground = data.ground.mine0 || data.ground; this.raw = ground;             // the ground before any digging
    this.base = new Float64Array(N * N); this.D = new Float64Array(N * N); this.lim = new Float32Array(N * N); this.fixed = new Uint8Array(N * N); this.kind = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.base[j * N + i] = ground(this.gx + i * CELL, this.gz + j * CELL);
    this.hole = { x0: this.gx, z0: this.gz, x1: this.gx + SPAN, z1: this.gz + SPAN };                  // boulders inside were cleared when the mine opened
    this.rocks = (data.rocks0 || data.rocks || (() => []))(this.x, this.z - 5, 85).filter(o => !this.inHole(o)).map(o => ({ x: o.x, z: o.z, r: o.r, h: o.h ?? o.r }));
    this.shape(); this.queue = []; this.inQ = new Uint8Array(N * N); this.rev = 1; this.dirty = null;
    this.built = SOLID.map(k => ({ id: k, x: this.x + LAY[k][0], z: this.z + LAY[k][1], r: LAY[k][2], h: LAY[k][3], kind: 'machine' }));
    this.navInit(); this.listeners = []; this.fresh(); this.D0 = this.D.slice(); if (save) this.load(save);
  }
  at(k) { const p = LAY[k]; return [this.x + (p.x ?? p[0]), this.z + (p.z ?? p[1])]; }
  inHole(o) { const h = this.hole; return o.x > h.x0 && o.x < h.x1 && o.z > h.z0 && o.z < h.z1; }

  // ---------- the pit ----------
  shape() {                                               // how deep each spot may go, so walls and ramps stay safe and nothing is undermined
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const lx = GX + i * CELL, lz = GZ + j * CELL, k = j * N + i; let L = 0;
      ['a', 'b'].forEach((s, q) => { const p = LAY[s], dx = lx - p.x, dz = lz - p.z, d = hypot(dx, dz); if (d >= p.r) return;
        const [ux, uz] = this.rampDir(s), al = dx * ux + dz * uz, pe = abs(dx * uz - dz * ux); let v = min(p.deep, (p.r - d) * this.tanR * .92);
        if (al > 0) v = min(v, max(0, p.r - al) * RAMP + max(0, pe - 3) * this.tanR * .8);
        if (v > L) { L = v; this.kind[k] = q + 1; } });
      if (i < 2 || j < 2 || i > N - 3 || j > N - 3) this.fixed[k] = 1;
      this.lim[k] = L;
    }
  }
  rampDir(s) { const p = LAY[s], dx = LAY.hopper[0] - p.x, dz = LAY.hopper[1] - 6 - p.z, d = hypot(dx, dz); return [dx / d, dz / d]; }
  depth(x, z) {                                           // metres removed; negative on the waste heap
    const u = (x - this.gx) / CELL, v = (z - this.gz) / CELL; if (!(u >= 0 && v >= 0 && u <= N - 1 && v <= N - 1)) return 0;
    const i = min(N - 2, u | 0), j = min(N - 2, v | 0), a = u - i, b = v - j, k = j * N + i, D = this.D;
    return (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + N] * (1 - a) + D[k + N + 1] * a) * b;
  }
  ground(x, z) { return this.raw(x, z) - this.depth(x, z); }
  touch(k) { if (!this.inQ[k]) { this.inQ[k] = 1; this.queue.push(k); } }
  mark1(k) { const i = k % N, j = k / N | 0, d = this.dirty ||= [i, j, i, j]; if (i < d[0]) d[0] = i; if (j < d[1]) d[1] = j; if (i > d[2]) d[2] = i; if (j > d[3]) d[3] = j; }
  wake(k) { this.mark1(k); this.touch(k); for (const o of [-N - 1, -N, 1 - N, -1, 1, N - 1, N, N + 1]) this.touch(k + o); this.rev++; }
  settle(budget = 1500) {                                 // loose soil slides to the angle of repose; every move takes from one spot and adds to the next
    const D = this.D, B = this.base, T = this.tanR; let n = 0; const Q = this.queue;
    while (n < Q.length && n < budget) { const k = Q[n++]; this.inQ[k] = 0; if (this.fixed[k]) continue; const h = B[k] - D[k]; let best = 1e-3, at = 0;
      for (const o of [-1, 1, -N, N, -N - 1, 1 - N, N - 1, N + 1]) { const q = k + o; if (this.fixed[q]) continue; const lim = T * CELL * (o === 1 || o === -1 || o === N || o === -N ? 1 : Math.SQRT2), e = h - B[q] + D[q] - lim; if (e > best) { best = e; at = o; } }
      if (at) { const v = best * .5; D[k] += v; D[k + at] -= v; this.slid += v * AREA; this.wake(k); this.wake(k + at); } }
    Q.splice(0, n); return Q.length === 0;
  }
  steepest() { let m = 0; const h = k => this.base[k] - this.D[k]; for (let j = 2; j < N - 3; j++) for (let i = 3; i < N - 3; i++) { const k = j * N + i; if (this.fixed[k] || abs(this.D[k]) < 1e-6) continue; for (const o of [1, N, N + 1, N - 1]) if (!this.fixed[k + o]) m = max(m, abs(h(k) - h(k + o)) / (CELL * (o === 1 || o === N ? 1 : Math.SQRT2))); } return Math.atan(m) * 180 / PI; }
  volume() { let v = 0; for (const d of this.D) v += d; return v * AREA; }
  soil(k) { const d = this.D[k], b = this.kind[k] === 2, S = this.C.sites[b ? 'b' : 'a']; if (d < -.02) return { rho: this.C.loose, c: 200, phi: 33, type: 2 };
    const t = S.rhoDeep ? clamp(d / .5, 0, 1) : 0; return { rho: S.rho + ((S.rhoDeep || S.rho) - S.rho) * clamp(d, 0, 1), c: S.c + ((S.cDeep || S.c) - S.c) * t, phi: S.phi, type: b ? 1 : 0 }; }
  node(x, z) { const i = round((x - this.gx) / CELL), j = round((z - this.gz) / CELL); return i < 2 || j < 2 || i > N - 3 || j > N - 3 ? -1 : j * N + i; }
  bite(x, z, kg, rad, into, limit) {                      // take up to kg of soil around a point; returns the kg taken
    const c = this.node(x, z); if (c < 0) return 0; const R = Math.ceil(rad / CELL), L = []; let ws = 0;
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const i = c % N + a, j = (c / N | 0) + b, k = j * N + i; if (i < 2 || j < 2 || i > N - 3 || j > N - 3 || this.fixed[k]) continue; const d = hypot(this.gx + i * CELL - x, this.gz + j * CELL - z), w = max(0, 1 - (d / rad) ** 2), room = limit(k) - this.D[k]; if (w > 0 && room > 1e-4) { L.push([k, w, room]); ws += w; } }
    let got = 0; for (const [k, w, room] of L) { const s = this.soil(k), v = min(room * AREA, kg * w / ws / s.rho); this.D[k] += v / AREA; const m = v * s.rho; into[s.type] += m; got += m; this.led.vOut += v; this.wake(k); }
    return got;
  }
  pour(x, z, kg) {                                        // tip soil onto the heap
    const v = kg / this.C.loose, L = [], c = this.node(x, z); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (!this.fixed[c + b * N + a]) L.push(c + b * N + a);
    for (const k of L) { this.D[k] -= v / AREA / L.length; this.wake(k); } this.led.vIn += v;
  }

  // ---------- start of a shift ----------
  fresh() {
    this.t = 0; this.acc = 0; this.slid = 0; this.led = { dugAll: 0, dugOre: 0, hand: 0, vOut: 0, vIn: 0, product: 0, metal: 0, slag: 0, dumped: 0, taken: 0, gen: 0, plant: 0, pads: 0, spare: 0, seen: 0, unseen: 0 };
    this.hopper = [300, 0, 0]; this.hopperCap = 2400; this.bin = 0; this.stock = { ore: 0, product: 0, metal: 0, energy: 120, energyMax: 240 }; this.power = { supply: this.C.supply, plant: 0, charging: 0, use: 0 };
    this.rules = { ...GOOD }; this.site = 'a'; this.scanned = { a: true, b: false }; this.alerts = []; this.log = []; this.fault = null; this.done = []; this.calm = 0; this.watched = true; this.menus = {};
    this.hand = { load: [0, 0, 0], cap: 45, tool: 'shovel' }; this.cargo = { product: 0, metal: 0 }; this.map = null; this.rateLog = []; this.plantOn = false; this.running = 0; this.used = 0; this.player = null;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, lx = GX + i * CELL, lz = GZ + j * CELL;   // the first pit and heap were made before this shift
      const d = LAY.a, w = hypot(lx - d.x, lz - d.z), bench = .85 + (sin(lx * .5 + 1) * cos(lz * .43) > .1 ? .3 : 0); this.D[k] = this.kind[k] === 1 ? min(this.lim[k], w < 7 ? bench + .25 : bench) : 0;
      const p = LAY.heap, e = hypot(lx - p.x, lz - p.z); if (e < p.r) this.D[k] = -(p.r - e) * this.tanR * .95; if (this.fixed[k]) this.D[k] = 0; }
    for (let k = 0; k < N * N; k++) if (this.D[k]) this.touch(k); for (let n = 0; n < 200 && !this.settle(20000); n++); this.slid = 0;
    const nm = NAMES[this.world], R = (id, role, name, x, z, o = {}) => ({ id, role, name, x: this.x + x, z: this.z + z, y: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, order: 'auto', job: role === 'digger' ? 'dig' : role === 'hauler' ? 'haul' : role === 'processor' ? 'process' : 'lead', duty: 'wait', act: 'hold', why: '', state: '',
      load: [0, 0, 0], kg: 0, cap: DIG.cap, mass: DIG.mass, ballast: 0, drums: 'opposite', batt: 1, battWh: DIG.battWh, digN: 1e9, digRate: DIG.rate, radius: .95, top: DIG.speed, log: [], drum: 0, slide: 0, dug: 0, moved: 0, worked: 0, waste: 0, custom: false, ...o });
    this.crew = [R('lead', 'lead', nm[0], -12, 18, { mass: 110, radius: .55, battWh: 5000, cap: 0, batt: .9 }), R('digger-1', 'digger', nm[1], -10, -18, { batt: .95 }), R('digger-2', 'digger', nm[2], -16, -24, { batt: .8 }), R('digger-3', 'digger', nm[3], -8, -28, { batt: .65, drums: 'same' }),
      R('hauler', 'hauler', nm[4], -9, -4, { mass: 260, cap: 400, radius: 1.35, battWh: 9000, top: 2, batt: .9 }), R('processor', 'processor', nm[5], -3, 23.4, { mass: 140, radius: .6, battWh: 6000, cap: 0, batt: .7 })];
    this.crew.forEach((r, i) => { r.y = this.ground(r.x, r.z); r.id0 = i; });
  }
  dutyList(r) { const l = [...LIST[r.role]]; if (this.rules.first === 'power') l.unshift('save'); else l.push('save'); if (r.role === 'digger' || r.role === 'processor') l.push('wait'); return ['person', 'stopped', 'charge', ...l]; }
  dutiesOf(id) { const r = this.robot(id); return this.dutyList(r).map(k => ({ id: k, ...DUTY[k], now: r.duty === k })); }
  robot(id) { return this.crew.find(r => r.id === id); }
  on(fn) { this.listeners.push(fn); return () => this.listeners.splice(this.listeners.indexOf(fn), 1); }
  emit(type, text, extra) { const e = { type, text, t: this.t, ...extra }; for (const fn of this.listeners) fn(e); }
  note(r, text) { const L = r ? r.log : this.log; if (L.length && L[L.length - 1].text === text) return; L.push({ t: round(this.t), text }); if (L.length > 30) L.shift(); }
  nearRobot(r) { const p = this.player; return p ? hypot(p.x - r.x, p.z - r.z) : 1e9; }

  inWay(r) {                                              // a person close by and in front; after 3 s the robot creeps around them
    const p = this.player, d = this.nearRobot(r), stop = d < r.radius + 1 && (r.digging || this.t > (r.pass || 0)) && ((p.x - r.x) * -sin(r.yaw) + (p.z - r.z) * -cos(r.yaw)) / (d || 1) > -.2;
    if (!stop) { r.held = 0; return false; } r.held = (r.held || 0) + 1 / 30; if (r.held > 3 && !r.digging) { r.pass = this.t + 6; r.held = 0; return false; } return true; }

  // ---------- finding the way: a 2 m grid over the whole site ----------
  navInit() {
    const S = this.NS = 81, o = this.nx = this.x - 80, q = this.nz = this.z - 85; this.nb = new Float64Array(S * S); this.nw = new Float32Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = o + i * 2, z = q + j * 2; this.nb[j * S + i] = this.raw(x, z); let w = 0; for (const s of [...this.rocks, ...this.built]) { const d = hypot(s.x - x, s.z - z) - s.r; if (d < 1.1) w = max(w, 60); else if (d < 2.2) w = max(w, 2); } this.nw[j * S + i] = w; }
  }
  mapped(x, z) { return abs(this.depth(x, z)) < .3; }     // the first survey shows no pit
  path(r, tx, tz) {
    const S = this.NS, X = this.nx, Z = this.nz, id = (x, z) => clamp(round((z - Z) / 2), 0, S - 1) * S + clamp(round((x - X) / 2), 0, S - 1), a = id(r.x, r.z), b = id(tx, tz), old = r.role === 'hauler' && this.map;
    const g = new Float32Array(S * S).fill(1e9), from = new Int32Array(S * S).fill(-1), heap = [], H = k => 2 * hypot(k % S - b % S, (k / S | 0) - (b / S | 0));
    const push = (k, f) => { let i = heap.length; heap.push([f, k]); while (i) { const p = i - 1 >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; heap[i] = [f, k]; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[i] = heap[c]; i = c; } heap[i] = l; } return t; };
    const y = k => this.nb[k] - this.depth(X + k % S * 2, Z + (k / S | 0) * 2); g[a] = 0; push(a, H(a)); let ok = false; const shut = new Uint8Array(S * S);
    while (heap.length) { const k = pop()[1]; if (k === b) { ok = true; break; } if (shut[k]) continue; shut[k] = 1; const i = k % S, j = k / S | 0, h = y(k);
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { if (!u && !v) continue; const p = i + u, q = j + v; if (p < 0 || q < 0 || p >= S || q >= S) continue; const n = q * S + p; if (shut[n]) continue; if (old && k !== a && !this.mapped(X + p * 2, Z + q * 2)) continue;
        const L = 2 * hypot(u, v), sl = abs(y(n) - h) / L, c = g[k] + L * (1 + this.nw[n] + (sl > .3 ? (sl - .3) * 60 : 0)); if (c < g[n]) { g[n] = c; from[n] = k; push(n, c + H(n)); } } }
    if (!ok) return null; const P = []; for (let k = b; k !== a && k >= 0; k = from[k]) P.push([X + k % S * 2, Z + (k / S | 0) * 2]); P.reverse(); P.pop(); P.push([tx, tz]);
    const free = (p, q) => { const L = hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(L) || 1; let h = this.ground(p[0], p[1]); for (let i = 1; i <= n; i++) { const x = p[0] + (q[0] - p[0]) * i / n, z = p[1] + (q[1] - p[1]) * i / n, e = this.ground(x, z); if (abs(e - h) > .3 * L / n || this.nw[id(x, z)] || old && !this.mapped(x, z)) return false; h = e; } return true; };
    const out = []; let at = [r.x, r.z], i = 0; while (i < P.length) { let j = min(P.length - 1, i + 8); while (j > i && !free(at, P[j])) j--; out.push(P[j]); at = P[j]; i = j + 1; } return out;
  }
  go(r, x, z, dt, near = .35, face = null) {              // drive to a point; true when there
    const d = hypot(x - r.x, z - r.z);
    if (d < near) { r.route = null; r.speed = 0; if (face !== null) { const e = wrap(face - r.yaw); r.yaw += clamp(e, -1.6 * dt, 1.6 * dt); return abs(e) < .1; } return true; }
    if (!r.route || hypot(r.tx - x, r.tz - z) > .6 || this.t > r.again) { r.route = this.path(r, x, z); r.tx = x; r.tz = z; r.again = this.t + 12; r.i = 0; r.best = 1e9; r.bestT = this.t; }
    if (!r.route) { r.speed = 0; r.again = min(r.again, this.t + 3); return false; }
    while (r.i < r.route.length - 1 && hypot(r.route[r.i][0] - r.x, r.route[r.i][1] - r.z) < 1) { r.i++; r.best = 1e9; }
    const [px, pz] = r.route[r.i], e = hypot(px - r.x, pz - r.z); if (e < r.best - .3) { r.best = e; r.bestT = this.t; }
    let ux = (px - r.x) / (e || 1), uz = (pz - r.z) / (e || 1), slow = 1; const ghost = this.t < (r.ghost || 0);
    if (!ghost) for (const o of this.crew) { if (o === r) continue; const dx = r.x - o.x, dz = r.z - o.z, q = hypot(dx, dz) || .01, gap = q - r.radius - o.radius; if (gap < 1.2 && d > near + .8) { const w = clamp((1.2 - gap) / 1.2, 0, 1.3), ahead = -(dx * ux + dz * uz) / q; ux += dx / q * w * .8; uz += dz / q * w * .8; if (ahead > 0) { ux += dz / q * w * 1.1; uz -= dx / q * w * 1.1; } if (gap < .1 && ahead > .5) slow = .35; } }
    if (this.player && this.nearRobot(r) < 3.2 && d > near + .3) { const dx = r.x - this.player.x, dz = r.z - this.player.z, q = hypot(dx, dz) || .01, w = clamp((3.2 - q) / 1.5, 0, 1.2); ux += dx / q * w + dz / q * w; uz += dz / q * w - dx / q * w; if (this.t < (r.pass || 0)) slow = .4; }
    if (this.t - r.bestT > 7) { r.ghost = this.t + 4; r.bestT = this.t; r.again = 0; }
    const yaw = atan2(-ux, -uz), turn = wrap(yaw - r.yaw); r.yaw = wrap(r.yaw + clamp(turn, -2 * dt, 2 * dt));
    const s = sin(r.yaw), c = cos(r.yaw), up = (this.ground(r.x - s * .8, r.z - c * .8) - this.ground(r.x, r.z)) / .8, want = r.top * slow * max(0, cos(clamp(turn, -PI / 2, PI / 2))) * clamp(1.15 - abs(up) * 1.3, .3, 1) * min(1, d / 1.2 + .25) * (r.batt <= 0 ? .2 : 1);
    r.speed += clamp(want - r.speed, -3 * dt, 1.5 * dt); r.x -= s * r.speed * dt; r.z -= c * r.speed * dt; r.moved += r.speed * dt;
    return false;
  }

  // ---------- digging and pushing back ----------
  digForce(r, k) {                                        // passive soil wedge in front of the cutters, then what the wheels can hold
    const s = this.soil(k), Kp = tan((45 + s.phi / 2) * PI / 180) ** 2, cut = DIG.width * (.5 * s.rho * this.g * DIG.cut ** 2 * Kp + 2 * s.c * DIG.cut * sqrt(Kp));
    const push = cut * (r.drums === 'opposite' ? .1 : 1), grip = .6 * (r.mass + r.ballast + r.kg) * this.g; return { cut, push, grip, k: min(1, grip / push, r.digN / cut) };
  }
  face(r) {                                               // choose where to dig: finish the upper layer first, close by, away from the others
    const heap = this.rules.count === 'soil'; r.target = heap ? 'heap' : this.site; const p = LAY[r.target], [cx, cz] = this.at(r.target), R = heap ? 3.4 : p.r - 1; let best = null, bs = 1e9;
    const [ux, uz] = heap ? [0, 0] : this.rampDir(r.target), mates = this.crew.filter(o => o !== r && o.role === 'digger' && o.face);
    for (let b = -R; b <= R; b += 1.5) for (let a = -R; a <= R; a += 1.5) { const d = hypot(a, b); if (d > R) continue; const x = cx + a, z = cz + b, k = this.node(x, z); if (k < 0) continue;
      const D = this.D[k], room = (heap ? -.05 : this.lim[k]) - D; if (room < (heap ? .3 : .12)) continue; if (!heap && a * ux + b * uz > 0 && abs(a * uz - b * ux) < 4) continue;        // keep the ramp for driving
      let s = heap ? -room : floor(D / .35) * 6; s += hypot(x - r.x, z - r.z) * .25 + d * .1; for (const o of mates) { const e = hypot(o.face[0] - x, o.face[1] - z); if (e < 4.5) s += (4.5 - e) * 8; } if (s < bs) { bs = s; best = [x, z, 0]; } }
    if (best) best[2] = heap ? atan2(-(cx - best[0]), -(cz - best[1])) : this.rand() * PI * 2; return best;
  }
  needScan(r) { if (r.scanJob) return !this.scanned[r.scanJob]; return !this.scanned[this.site]; }
  loadPoint() { const s = this.site, [ux, uz] = this.rampDir(s), p = LAY[s], k = s === 'a' ? 3 : 2.5; return [this.x + p.x + ux * k, this.z + p.z + uz * k]; }
  topPoint() { const s = this.site, [ux, uz] = this.rampDir(s), p = LAY[s]; return [this.x + p.x + ux * (p.r + 2), this.z + p.z + uz * (p.r + 2)]; }

  // ---------- what each action does ----------
  hold(r) { r.speed = 0; if (r.duty === 'person') this.say(r, 'waiting', 'A person is close, so I have stopped.'); else if (r.duty === 'stopped') this.say(r, 'stopped', 'You told me to stop.'); else this.say(r, 'waiting', 'I have no job right now.'); }
  sleep(r) { r.speed = 0; this.say(r, 'saving power', 'Nobody is within 40 m, so nobody needs the site. Saving power.'); }
  charge(r, dt) {
    if (r.batt >= .97 && r.order !== 'charge') { r.charging = false; r.pad = null; return; } r.charging = true;
    if (r.pad == null) { const used = this.crew.map(o => o.pad); r.pad = LAY.pads.findIndex((_, i) => !used.includes(i)); if (r.pad < 0) r.pad = 0; }
    const [px, pz] = LAY.pads[r.pad]; if (this.go(r, this.x + px, this.z + pz, dt, .4, PI / 2)) { const wh = min((1 - r.batt) * r.battWh, 6000 * TS * dt / 3600, this.stock.energy * 1000); r.batt += wh / r.battWh; this.stock.energy -= wh / 1000; this.led.pads += wh / 1000; this.power.charging += wh / 1000 / (TS * dt / 3600); r.worked = this.t; this.say(r, 'charging', r.order === 'charge' && r.batt > .96 ? 'My battery is full. You told me to stay on the charger.' : 'Charging my battery.'); }
    else this.say(r, 'driving', r.order === 'charge' ? 'You told me to charge.' : r.batt < .2 ? 'My battery is low, so I am going to charge.' : 'There is time to charge, so I am going now.');
  }
  scan(r, dt) {
    const s = r.scanJob || this.site, [cx, cz] = this.at(s), keep = +this.rules.keepout; r.giving = false;
    if (r.scanA == null) { r.scanA = atan2(r.x - cx, r.z - cz) + (r.id0 - 2) * .5; r.scan = 0; r.tries = 0; r.phase = 'near'; r.wait = 0; }
    const R = r.phase === 'back' ? keep + 1.6 : keep, tx = cx + sin(r.scanA) * R, tz = cz + cos(r.scanA) * R, d = hypot(r.x - cx, r.z - cz), aim = atan2(-(cx - r.x), -(cz - r.z));
    if (r.phase === 'back') {                             // back straight up, then try again
      r.yaw += clamp(wrap(aim - r.yaw), -1.6 * dt, 1.6 * dt); r.x += (r.x - cx) / d * .5 * dt; r.z += (r.z - cz) / d * .5 * dt; r.speed = -.5; if (d >= R) r.phase = 'near'; return; }
    if (d > keep + 2.5) { this.go(r, tx, tz, dt, .3); return this.say(r, 'driving', 'Going to scan the marked ground.'); }
    r.yaw += clamp(wrap(aim - r.yaw), -1.6 * dt, 1.6 * dt);
    if (d > keep + .05 && abs(wrap(aim - r.yaw)) < .3) { r.x += (cx - r.x) / d * min(.6 * dt, d - keep); r.z += (cz - r.z) / d * min(.6 * dt, d - keep); r.speed = .6; return this.say(r, keep > 5 ? 'measuring again' : 'scanning', 'Creeping closer to the marked ground.'); }
    r.speed = 0; if (d > keep + .05) return;
    if (d <= 5) { r.scan += dt / 12; r.worked = this.t; this.say(r, 'scanning', 'Scanning the marked ground before I dig there.'); if (r.scan >= 1) { this.scanned[s] = true; r.scanJob = r.scanA = null; r.face = null; this.note(r, 'Scan finished. The ground is safe.'); if (this.fault?.id === 'out-of-reach') this.fault.proof = true; } return; }
    r.wait += dt; this.say(r, 'measuring again', `My scan came back empty. I must stay ${keep} m away, so I will measure again.`); if (r.wait > 3) { r.wait = 0; r.tries++; r.phase = 'back'; r.log = r.log.filter(l => !l.text.startsWith('Scan try')); this.note(r, `Scan try ${r.tries}: 0% done. Distance ${keep}.0 m. Scanner range 5.0 m.`); }
  }
  dig(r, dt) {
    if (r.face && r.target !== (this.rules.count === 'soil' ? 'heap' : this.site)) r.face = null;
    if (!r.face) { r.atFace = false; r.run = 0; r.poor = 0; r.face = this.face(r); if (!r.face) { r.speed = 0; this.say(r, 'waiting', 'This place is dug out. I need a new place to dig.'); this.dugOut = this.t; return; } }
    const [x, z, a] = r.face; if (!r.atFace) { if (this.go(r, x, z, dt, .4, a)) r.atFace = true; else return this.say(r, 'driving', r.target === 'heap' ? 'Driving to the easiest soil I can find: the waste heap.' : 'Driving to the place where I dig.'); }
    const k = this.node(r.x, r.z); if (k < 0) { r.face = null; return; } const q = this.digForce(r, k); r.force = q; r.drum += dt * 2.1;
    const heap = r.target === 'heap', kg = min(r.digRate / 3600 * TS * dt * q.k ** 1.5, r.cap - r.kg), got = this.bite(r.x - sin(r.yaw) * .2, r.z - cos(r.yaw) * .2, kg, 1.15, r.load, heap ? () => -.05 : k => this.lim[k]); r.kg = sum(r.load); r.batt = max(0, r.batt - DIG.Wh * max(got, kg * .3) / q.k / r.battWh); r.dug += got; r.digging = 1; if (got > 0) r.worked = this.t;
    this.led[this.near < REACH ? 'seen' : 'unseen'] += got; this.led.dugAll += got; if (!heap) this.led.dugOre += got;
    const s = sin(r.yaw), c = cos(r.yaw); r.run += dt; if (q.k < .98) { r.slide = 1 - q.k; const v = .5 * r.slide; r.x += s * v * dt; r.z += c * v * dt; r.back = (r.back || 0) + v * dt; if (r.back > 2.5) { r.back = 0; r.atFace = false; } this.say(r, 'sliding back', q.grip < q.push ? `The soil pushes me back with ${round(q.push)} newtons. My wheels can hold only ${round(q.grip)}.` : 'This soil is too hard for my drums, so I dig slowly.'); }
    else { r.slide = 0; const v = .11 * (floor(r.run / 9) % 2 ? -1 : 1); r.x -= s * v * dt; r.z -= c * v * dt; this.say(r, 'digging', heap ? 'Digging the waste heap. It is loose, so I deliver more kilograms.' : 'Digging ' + this.C.sites[this.site].what + '.'); }
    if (got < kg * .25) { r.poor += dt; if (r.poor > 1.5) r.face = null; } else r.poor = 0;
  }
  hand1(r, dt) {
    const h = this.robot('hauler'), ready = h && h.at === 'load' && h.kg < h.cap - 1, [lx, lz] = ready ? [h.x, h.z] : this.loadPoint(), i = r.id0 % 5, [ux, uz] = this.rampDir(this.site), A = atan2(-ux, -uz) + (i % 2 ? 1 : -1) * (.55 + .85 * (i >> 1)), R = 2.6;
    r.giving = true; r.atFace = false; r.face = null; const there = this.go(r, lx + sin(A) * R, lz + cos(A) * R, dt, ready ? .5 : .9, ready ? A : null);
    if (!there) return this.say(r, 'driving', 'My drums are full. Going to the hauler.'); if (!ready) { if (r.kg < r.cap * .6) { r.giving = false; return; } return this.say(r, 'waiting', 'My drums are full. Waiting for the hauler.'); }
    moveMix(r.load, h.load, min(16 * dt, h.cap - h.kg)); r.kg = sum(r.load); h.kg = sum(h.load); r.drum -= dt * 3; r.tip = 1; r.worked = h.worked = this.t; this.say(r, 'unloading', 'Unloading into the hauler.'); if (r.kg < .01) { r.kg = 0; r.giving = false; }
  }
  carry(r, dt) { r.tipping = true; r.atFace = false; r.face = null; this.tip(r, dt, () => { r.tipping = false; }); }
  collect(r, dt) {
    const [x, z] = this.loadPoint();
    if (this.map && !this.mapped(x, z)) { const [tx, tz] = this.topPoint(); r.at = 'top'; if (this.go(r, tx, tz, dt, .8, atan2(-(x - tx), -(z - tz)))) { const e = this.depth(x, z).toFixed(1); this.say(r, 'refusing', `The ground ahead is ${e} m lower than my map says. I only drive where the ground matches my map.`); this.note(r, `Route refused. Map: first survey, before digging. Height differs by ${e} m.`); r.refused = this.t; } else this.say(r, 'driving', 'Driving to the pit.'); return; }
    if (r.at !== 'load') { if (this.go(r, x, z, dt, .5)) { r.at = 'load'; r.since = this.t; if (this.fault?.id === 'old-map') this.fault.proof = true; } else this.say(r, 'driving', 'Driving to the pit for the next load.'); return; }
    r.speed = 0; if (hypot(x - r.x, z - r.z) > 1.5) { r.at = ''; return; } this.say(r, 'loading', `Waiting for the diggers to fill me. ${round(r.kg / 10) * 10} of ${r.cap} kg.`); if (r.kg < 1) r.since = this.t; if (r.kg > r.cap * .75 || r.kg > 120 && this.t - r.since > 12 && !this.crew.some(o => o.giving) || r.kg > 40 && this.t - r.since > 40) { r.leaving = true; r.at = ''; }
  }
  deliver(r, dt) { this.tip(r, dt, () => { r.leaving = false; r.wasteRun = this.bin > 200; r.at = ''; }); }
  dump(r, dt) {
    const [bx, bz] = this.at('bin'), [hx, hz] = this.at('heap');
    if (!r.full) { if (this.go(r, bx - 2.4, bz - 2.4, dt, .5, atan2(2.4, 2.4))) { const q = min(60 * dt, this.bin, r.cap - r.waste); this.bin -= q; r.waste += q; r.worked = this.t; this.say(r, 'loading', 'Loading used soil from the plant.'); if (r.waste >= r.cap - .1 || this.bin < .1) r.full = true; } else this.say(r, 'driving', 'Going to fetch used soil from the plant.'); return; }
    const a = r.dumpA ??= -PI * .45 + PI * .8 * this.rand(); let R = 3; while (R < 13 && this.depth(hx + sin(a) * R, hz + cos(a) * R) < -.12) R += .5; r.dumpR ??= R;
    if (r.dumping || this.go(r, hx + sin(a) * (r.dumpR + 1.3), hz + cos(a) * (r.dumpR + 1.3), dt, .6, wrap(a + PI))) { r.dumping = true; r.speed = 0; let q = min(70 * dt, r.waste); if (r.waste - q < .01) q = r.waste; r.waste -= q; this.led.dumped += q; const e = max(1, r.dumpR - 2.2); this.pour(hx + sin(a) * e, hz + cos(a) * e, q); r.tip = 1; r.worked = this.t; this.say(r, 'unloading', 'Tipping used soil on the heap.'); if (r.waste <= 0) { r.waste = 0; r.full = r.dumping = r.wasteRun = false; r.dumpA = r.dumpR = undefined; } } else this.say(r, 'driving', 'Taking used soil to the heap.');
  }
  process(r, dt) {
    const T = r.stop ||= { i: 0, t: 0 }, P = [[-3.4, 23.6, 'Checking the hopper.', 0], [-2.6, 26, 'Watching the furnace.', -PI * .65], [6.2, 25.2, 'Checking the product tank.', PI], [6.2, 21.6, 'Checking the used soil bin.', -PI * .25]][T.i];
    const there = this.go(r, this.x + P[0], this.z + P[1], dt, .5, P[3]); this.running = 15; r.worked = this.t; if (there) { T.t += dt; if (T.t > 9) { T.t = 0; T.i = (T.i + 1) % 4; } }
    this.say(r, 'running the plant', this.plantWhy || P[2]);
  }
  lead(r, dt) {
    const T = r.stop ||= { i: 0, t: 0 }, bad = this.crew.find(o => o !== r && ['sliding back', 'refusing', 'measuring again'].includes(o.state)), P = [[-12.6, 19.6], [-7, 13.5], [-15.4, 19.4]][T.i];
    if (this.go(r, this.x + P[0], this.z + P[1], dt, .5)) { T.t += dt; const [px, pz] = this.at('a'); r.yaw += clamp(wrap(atan2(-(px - r.x), -(pz - r.z)) - r.yaw), -dt, dt); if (T.t > 12) { T.t = 0; T.i = (T.i + 1) % 3; } }
    r.worked = this.t; this.say(r, 'leading', bad ? `${bad.name} is ${bad.state}. It is following its duties, so I have not stepped in.` : this.leadSays || 'Giving out jobs and checking the quota.');
  }
  tip(r, dt, then) {
    const [hx, hz] = this.at('hopper'), a = r.role === 'hauler' ? 0 : (r.id0 - 2) * .55, R = r.role === 'hauler' ? 3.4 : 3; if (!this.go(r, hx - sin(a) * R, hz - cos(a) * R, dt, .5, wrap(a + PI))) return this.say(r, 'driving', 'Taking my load to the plant.');
    const room = this.hopperCap - sum(this.hopper); if (room < 1) return this.say(r, 'waiting', 'The hopper is full. Waiting for the plant to catch up.'); moveMix(r.load, this.hopper, min((r.role === 'hauler' ? 45 : 16) * dt, room)); r.kg = sum(r.load); r.tip = 1; r.worked = this.t; this.say(r, 'unloading', 'Tipping my load into the hopper.'); if (r.kg < .01) { r.kg = 0; then(); } }
  say(r, state, why) { r.state = r.task = state; r.why = why; if (state !== r.lastState) { r.lastState = state; if (!['measuring again', 'refusing'].includes(state)) this.note(r, why); } }

  // ---------- the clock ----------
  step(dt, ctx = {}) { this.player = ctx.player && isFinite(ctx.player.x + ctx.player.z) ? ctx.player : null; this.acc += min(dt, .25); while (this.acc >= 1 / 30 - 1e-9) { this.acc -= 1 / 30; this.tick(1 / 30); } }
  tick(dt) {
    this.t += dt; const p = this.player, was = this.watched; let near = 1e9; if (p) for (const r of this.crew) near = min(near, hypot(p.x - r.x, p.z - r.z)); this.near = near; this.watched = near < REACH; this.power.charging = 0; this.running = max(0, this.running - dt); this.map = this.rules.map === 'survey';
    if (floor(this.t / 2) !== floor((this.t - dt) / 2)) this.manage();
    for (const r of this.crew) {
      r.digging = 0; r.tip = max(0, (r.tip || 0) - dt * 2); const ox = r.x, oz = r.z;
      for (const id of this.dutyList(r)) if (DUTY[id].when(this, r)) { r.duty = id; r.act = DUTY[id].act; break; }
      if (r.duty !== 'dig') r.slide = 0; this[r.act === 'hand' ? 'hand1' : r.act](r, dt);
      const v = hypot(r.x - ox, r.z - oz) / dt; r.batt = max(0, r.batt - ((r.act === 'sleep' ? 5 : DIG.idleW) * TS * dt / 3600 + .15 * (r.mass + r.ballast + r.kg + r.waste) * this.g * v * dt / 3600 / .6) / r.battWh);
      r.y = this.ground(r.x, r.z); const e = .7, s = sin(r.yaw), c = cos(r.yaw); r.pitch = Math.atan((this.ground(r.x - s * e, r.z - c * e) - this.ground(r.x + s * e, r.z + c * e)) / (2 * e)); r.roll = Math.atan((this.ground(r.x + c * e, r.z - s * e) - this.ground(r.x - c * e, r.z + s * e)) / (2 * e)); }
    this.plant(dt); this.settle(1200); this.watch(dt, was); this.stock.ore = sum(this.hopper);
  }
  manage() {                                              // the lead robot hands out jobs
    const L = this.robot('lead'), full = sum(this.hopper) > this.hopperCap * .9; let resting = this.crew.filter(r => r.charging).length;
    for (const r of this.crew) { if (r === L) { r.job = r.order === 'process' ? 'process' : 'lead'; continue; }
      if (r.order !== 'auto') { if (r.order !== 'stop' && r.order !== 'charge') r.job = r.order; continue; } if (L.order === 'stop') continue; r.job = r.role === 'digger' ? 'dig' : r.role === 'hauler' ? 'haul' : 'process';
      if (r.job === 'dig' && full && r.kg < 1 && resting < 2 && r.batt < .7 && !r.charging) { r.charging = true; resting++; } }
    const proc = this.crew.some(r => r.job === 'process' && r.role !== 'lead' && r.order !== 'stop' && r.order !== 'charge' && !r.charging && r.batt >= .15); if (!proc && L.order === 'auto') L.job = 'process';
    this.leadSays = full ? 'The hopper is almost full, so I send tired diggers to charge.' : !proc ? 'The plant has no operator, so I run it myself.' : '';
    const A = this.alerts; A.length = 0; const add = (id, text) => A.push({ id, text }); for (const r of this.crew) { if (r.state === 'sliding back') add('slide', `${r.name} slides backward when it digs. Add ballast or set its drums to turn opposite ways.`); if (r.batt < .02) add('batt', `${r.name} is out of battery.`); }
    if (this.plantWhy) add('plant', this.plantWhy); if (this.t - (this.dugOut ?? -99) < 5) add('dugout', 'This place is dug out. Choose another place to dig.'); if (this.fault && this.fault.state !== 'solved') add('fault', this.fault.symptom);
    this.rateLog.push([this.t, this.led.product, this.led.metal, this.led.dugAll]); if (this.rateLog.length > 60) this.rateLog.shift();
  }
  plant(dt) {
    const h = TS * dt / 3600, gen = this.C.supply * h, S = this.stock; this.led.gen += gen; S.energy += gen; const H = this.hopper, tot = sum(H); this.power.plant = 0; this.plantOn = false; this.plantWhy = '';
    if (this.running <= 0) this.plantWhy = 'The plant has stopped because no robot is running it.'; else if (tot < .5) this.plantWhy = 'The plant has stopped because the hopper is empty.'; else if (this.bin > 600) this.plantWhy = 'The used soil bin is full. The hauler has to empty it.'; else {
      const Q = this.C.sites, e = (H[0] * Q.a.kWh + H[1] * Q.b.kWh + H[2] * Q.a.kWh) / tot; let kg = min(this.C.plantRate * h, tot); if (kg * e > S.energy) { kg = max(0, S.energy / e); this.plantWhy = 'The plant is short of power.'; }
      if (kg > 0) { const k = kg / tot, a = H[0] * k, b = H[1] * k, w = H[2] * k; H[0] -= a; H[1] -= b; H[2] -= w; const p = a * Q.a.out[0] + b * Q.b.out[0], m = a * Q.a.out[1] + b * Q.b.out[1], sl = kg - p - m; S.product += p; S.metal += m; this.led.product += p; this.led.metal += m; this.bin += sl; this.led.slag += sl; S.energy -= kg * e; this.led.plant += kg * e; this.power.plant = kg * e / h; this.plantOn = true; this.used = w / kg; } }
    if (S.energy > S.energyMax) { this.led.spare += S.energy - S.energyMax; S.energy = S.energyMax; } this.power.use = this.power.plant + this.power.charging;
  }

  // ---------- trouble ----------
  startFault(id) {
    const F = FAULTS[id]; if (!F || this.fault && this.fault.state !== 'solved') return false; if ((id === 'old-map' || id === 'out-of-reach') && this.site !== 'a') this.setSite('a');
    this.rules[F.rule] = F.bad; this.fault = { id, title: F.title, symptom: F.symptom, state: 'active', since: this.t, clues: F.clues.map(([id, text]) => ({ id, text, found: false })), cause: null, fix: null, proof: false };
    if (id === 'out-of-reach') { this.scanned.b = false; const r = this.robot('digger-2'); r.scanJob = 'b'; r.scanA = null; r.order = 'auto'; r.job = 'dig'; r.face = null; }
    if (id === 'old-map') { const h = this.robot('hauler'); h.at = ''; h.route = null; }
    this.mark = { slept: false, away: 0 }; this.note(null, 'New standing orders loaded overnight.'); this.emit('fault', F.symptom, { id }); return true;
  }
  clue(id) { const c = this.fault?.clues.find(c => c.id === id); if (c && !c.found) { c.found = true; this.emit('clue', c.text, { id }); } }
  watch(dt, was) {
    const F = this.fault, M = this.mark;
    if (F && F.state !== 'solved') { const D = FAULTS[F.id], good = this.rules[D.rule] === GOOD[D.rule], near = this.near < REACH;
      if (F.id === 'nobody-home' && !good) { if (!near) { M.away += dt; M.slept ||= M.away > 8; if (was) this.note(null, 'Nobody within 40 m. Digging paused to save power.'); } else if (!was) { this.note(null, 'Person on site. Work starts again.'); if (M.slept) this.clue('wake'); } }
      if (F.id === 'out-of-reach' && near && this.crew.some(r => r.scanJob && r.tries >= 2)) this.clue('park');
      if (F.id === 'old-map' && near && this.t - (this.robot('hauler').refused ?? -99) < 1) this.clue('refuse');
      if (F.id === 'busy-work' && near && this.crew.some(r => r.digging && r.target === 'heap')) this.clue('heap');
      if (good && F.state === 'active') { F.state = 'fixing'; F.proof = false; F.from = this.led.dugOre; } else if (!good) { F.state = 'active'; F.proof = false; }
      if (F.state === 'fixing') { if ((F.id === 'busy-work' || F.id === 'nobody-home') && this.led.dugOre - F.from > 40) F.proof = true; if (F.proof) { F.state = 'solved'; F.cause = D.cause; F.fix = D.fixText; this.done.push(F.id); this.calm = 0; this.note(null, 'Solved: ' + D.title + '.'); this.emit('solved', D.cause, { id: F.id }); } } }
    else if (this.autoFaults && this.near < 150) { this.calm += dt; if (this.calm > 300) { this.calm = 0; const left = Object.keys(FAULTS).filter(k => !this.done.includes(k)); if (left.length) this.startFault(left[(this.seed + this.done.length * 3) % left.length]); } }
  }

  // ---------- what a person can do ----------
  get orders() { return Object.fromEntries(this.crew.map(r => [r.id, r.order])); }
  setOrder(id, order) {
    const r = this.robot(id); if (!r) return { ok: false, text: 'There is no robot with that name.' };
    if (order && typeof order === 'object') { if (r.role !== 'digger') return { ok: false, text: `${r.name} has no digging drums.` }; if (order.drums) r.drums = order.drums === 'same' ? 'same' : 'opposite'; if (order.ballast != null) r.ballast = clamp(+order.ballast || 0, 0, 300); r.slide = 0; return { ok: true, text: `${r.name}: drums turn ${r.drums === 'same' ? 'the same way' : 'opposite ways'}, ballast ${r.ballast} kg.` }; }
    if (order !== 'auto' && !CAN[r.role].includes(order)) return { ok: false, text: order === 'dig' ? `${r.name} has no digging drums.` : `${r.name} is not built for that job.` };
    if (r.order === 'charge') { r.charging = false; r.pad = null; } r.order = order; if (order === 'dig' || order === 'haul' || order === 'process') r.job = order; r.giving = r.tipping = r.atFace = false; r.face = null; if (order === 'haul' && r.role === 'digger' && r.kg > 1) r.tipping = true; this.note(r, 'New order: ' + ORDER_TEXT[order].toLowerCase() + '.'); this.manage(); return { ok: true, text: `${r.name}: ${ORDER_TEXT[order].toLowerCase()}.` };
  }
  setRule(id, value) { const R = RULES[id]; if (!R || value === 'text' || R[value] === undefined) return { ok: false, text: 'The lead robot does not know that rule.' }; this.rules[id] = id === 'keepout' ? +value : value; if (id === 'keepout') for (const r of this.crew) if (r.scanA != null) { r.scan = 0; r.phase = 'near'; r.route = null; } if (id === 'map') { const h = this.robot('hauler'); h.at = ''; h.route = null; } if (id === 'count') for (const r of this.crew) r.face = null; this.note(this.robot('lead'), `${R.text}: ${R[value]}.`); return { ok: true, text: `${R.text}: ${R[value]}.` }; }
  setSite(s) { if (!this.C.sites[s]) return { ok: false, text: 'There is no such place.' }; if (s !== this.site) { this.site = s; for (const r of this.crew) { r.face = null; r.atFace = false; if (!r.scanJob) r.scanA = null; if (r.role === 'hauler') { r.at = ''; r.route = null; } } } return { ok: true, text: `The crew now digs at: ${this.C.sites[s].name.toLowerCase()}.` }; }
  playerDig(x, z, tool = this.hand.tool) {
    const T = TOOLS[tool] || TOOLS.shovel, k = this.node(x, z), L = this.hand.load, no = text => ({ kg: 0, volume: 0, text }); if (k < 0) return no('You can dig near the pits.'); const room = this.hand.cap - sum(L); if (room < .5) return no('Your bag is full. Empty it at the hopper.');
    const s = this.soil(k), hard = s.c > 2000, v0 = this.led.vOut, D0 = this.D0, kg = this.bite(x, z, min(room, hard ? T.hard : T.soft), .8, L, q => this.D[q] < 0 || D0[q] < 0 ? 0 : max(this.lim[q], .6)); this.led.hand += kg;
    if (kg < .2) return no('It is not safe to dig deeper here.'); return { kg, volume: this.led.vOut - v0, text: `${kg.toFixed(0)} kg of ${s.type === 2 ? 'used soil' : this.C.sites[s.type ? 'b' : 'a'].what}. Bag: ${sum(L).toFixed(0)} of ${this.hand.cap} kg.${hard && tool !== 'pick' ? ' This ground is hard. A pick works better.' : ''}` };
  }
  emptyBag() { const kg = moveMix(this.hand.load, this.hopper, max(0, this.hopperCap - sum(this.hopper))); return { ok: kg > 0, kg, text: kg > 0 ? `You tipped ${kg.toFixed(0)} kg into the hopper.` : sum(this.hand.load) > 0 ? 'The hopper is full.' : 'Your bag is empty.' }; }
  take(slot, kg) { const k = slot === 'metal' ? 'metal' : 'product', q = clamp(+kg || 0, 0, this.stock[k]); this.stock[k] -= q; this.led.taken += q; return q; }
  loadBuggy(vehicle, kg = 60) {
    const [dx, dz] = this.at('depot'), C = this.C; if (vehicle && hypot(vehicle.x - dx, vehicle.z - dz) > 9) return { ok: false, kg: 0, text: 'Park the buggy next to the product tanks.' }; const room = min(kg, 120 - this.cargo.product - this.cargo.metal); if (room < .5) return { ok: false, kg: 0, text: 'The buggy is full.' };
    const p = this.take('product', room), m = this.take('metal', room - p); this.cargo.product += p; this.cargo.metal += m; if (p + m < .1) return { ok: false, kg: 0, text: 'The tanks are empty. The crew has to dig first.' };
    return { ok: true, kg: p + m, text: `Loaded ${[p > .05 && `${p.toFixed(1)} kg of ${C.product}`, m > .05 && `${m.toFixed(1)} kg of ${C.byproduct}`].filter(Boolean).join(' and ')}.` };
  }
  unloadBuggy() { const c = this.cargo; this.cargo = { product: 0, metal: 0 }; return c; }
  blank() { const r = { ...this.robot('digger-1') }; return Object.assign(r, { load: [0, 0, 0], kg: 0, waste: 0, batt: 1, log: [], face: null, route: null, atFace: false, giving: false, tipping: false, charging: false, pad: null, scanJob: null, scanA: null, order: 'auto', job: 'dig', slide: 0, dug: 0, moved: 0, state: '', lastState: '', spec: undefined }); }
  addRobot(b) {
    if (!b?.id) return { ok: false, text: 'That robot has no name plate.' }; if (this.robot(b.id)) return { ok: true, id: b.id, text: 'That robot already works here.' }; if (this.crew.filter(r => r.custom).length >= 2) return { ok: false, text: 'This crew has no room for another robot.' };
    const s = b.stats || {}, tool = String(b.design?.tool || ''), hauls = /bed|bin|haul|cargo/.test(tool), drums = /drum|scoop|bucket|dig/.test(tool), id0 = this.crew.length;
    const r = Object.assign(this.blank(), { id: b.id, name: b.name || 'New robot', custom: true, spec: { id: b.id, name: b.name, design: b.design, stats: b.stats }, mass: +s.mass || DIG.mass, cap: clamp(+s.liftKg || 40, 5, 300), battWh: +s.battWh || 2000, digN: +s.digN || 300, drums: /same|scoop/.test(tool) ? 'same' : 'opposite', digRate: drums ? DIG.rate : 60, order: hauls ? 'haul' : 'auto', job: hauls ? 'haul' : 'dig', id0, x: this.x - 18, z: this.z + 12 + id0 * 2 - 12 });
    r.y = this.ground(r.x, r.z); this.crew.push(r); this.note(r, 'First day on this crew.'); return { ok: true, id: r.id, text: `${r.name} has joined the crew.` };
  }
  removeRobot(id) { const i = this.crew.findIndex(r => r.id === id && r.custom); if (i < 0) return false; moveMix(this.crew[i].load, this.hopper, 1e9); this.crew.splice(i, 1); return true; }

  get deposits() { return ['a', 'b'].map(s => { const Q = this.C.sites[s], [x, z] = this.at(s); return { id: s, name: Q.name, what: Q.what, x, z, r: LAY[s].r, depth: this.depth(x, z), active: this.site === s, scanned: this.scanned[s], label: Q.label, yield: Q.out }; }); }
  get spots() {
    const q = (id, k, r, label, action) => { const [x, z] = typeof k === 'string' ? this.at(k) : k; return { id, siteId: this.siteId, x, z, r, label, action }; };
    return [q('console', 'console', 2.6, 'Talk to ' + this.robot('lead').name, 'talk'), ...this.crew.filter(r => r.role !== 'lead').map(r => q(r.id, [r.x, r.z], 3, 'Talk to ' + r.name, 'talk')), q('tools', 'rack', 2.2, 'Take a tool', 'tool'), q('hopper', 'hopper', 4.2, 'Empty your bag', 'empty'), q('depot', 'depot', 6, 'Load the buggy', 'load'), q('view', 'view', 3, 'Look into the pit', 'look')];
  }
  solids(x, z, r) { return this.built.filter(o => hypot(o.x - x, o.z - z) <= r + o.r); }

  // ---------- plain-word menus: { speaker, lines, choices } ----------
  menu(spot, page = this.menus[spot] || 'top') {
    this.menus[spot] = page; const r = this.robot(spot === 'console' ? 'lead' : spot), M = (lines, choices) => ({ speaker: r ? r.name : 'Mine', spot, page, lines, choices }), back = { id: 'top', label: 'Back' }, end = { id: 'close', label: 'Done' };
    if (spot === 'tools') return M(['Which tool do you want? A shovel suits loose soil. A pick breaks packed soil and ice.'], [{ id: 'do:tool:shovel', label: 'Shovel' }, { id: 'do:tool:pick', label: 'Pick' }, end]);
    if (spot === 'hopper') return M([`Your bag holds ${sum(this.hand.load).toFixed(0)} kg.`], [{ id: 'do:empty', label: 'Empty your bag' }, end]);
    if (spot === 'depot') return M([`The tanks hold ${this.stock.product.toFixed(1)} kg of ${this.C.product}${this.C.byproduct ? ` and ${this.stock.metal.toFixed(1)} kg of ${this.C.byproduct}` : ''}.`], [{ id: 'do:load', label: 'Load 60 kg into the buggy' }, end]);
    if (spot === 'view') return M([this.lookText()], [end]); if (!r) return null;
    if (spot !== 'console') { if (page === 'duties') return M(['My duties, most important first:', ...this.dutiesOf(r.id).map((d, i) => `${i + 1}. ${d.text}${d.now ? ' (now)' : ''}`)], [back, end]); if (page === 'log') { this.readLog(r); return M(r.log.slice(-6).map(l => `${clockText(l.t)}  ${l.text}`), [back, end]); }
      return M([r.why || 'Ready.', `Battery ${round(r.batt * 100)}%.` + (r.cap ? ` Load ${round(r.kg + r.waste)} of ${r.cap} kg.` : '')], [...['auto', ...CAN[r.role]].filter(o => o !== r.order).map(o => ({ id: 'do:order:' + o, label: ORDER_TEXT[o] })), ...(r.role === 'digger' ? [{ id: 'do:drums:' + (r.drums === 'same' ? 'opposite' : 'same'), label: r.drums === 'same' ? 'Make the drums turn opposite ways' : 'Make the drums turn the same way' }, { id: 'do:ballast:' + (r.ballast >= 300 ? 0 : r.ballast + 100), label: r.ballast >= 300 ? 'Take off all ballast' : `Add 100 kg of ballast (now ${r.ballast} kg)` }] : []), { id: 'duties', label: 'What are your duties?' }, { id: 'log', label: 'Show your log' }, end]); }
    if (page === 'site') return M(['Where should the crew dig?'], [...this.deposits.map(d => ({ id: 'do:site:' + d.id, label: `${d.name}: ${d.what}${d.active ? ' (now)' : ''}` })), back]);
    if (page === 'crew') return M(this.crew.map(o => `${o.name}, ${o.role}: ${o.why}`), [...this.crew.map(o => ({ id: 'robot:' + o.id, label: `Give ${o.name} an order` })), back]);
    if (page.startsWith('robot:')) { const o = this.robot(page.slice(6)); return M([`${o.name}: ${o.why}`], [...['auto', ...CAN[o.role]].filter(q => q !== o.order).map(q => ({ id: `do:give:${o.id}:${q}`, label: ORDER_TEXT[q] })), { id: 'crew', label: 'Back' }]); }
    if (page === 'rules') return M(['These are my standing orders. Which one should change?'], [...Object.keys(RULES).map(k => ({ id: 'rule:' + k, label: `${RULES[k].text}: ${RULES[k][this.rules[k]]}` })), back]);
    if (page.startsWith('rule:')) { const k = page.slice(5); return M([RULES[k].text + '?'], [...Object.keys(RULES[k]).filter(v => v !== 'text').map(v => ({ id: `do:rule:${k}:${v}`, label: RULES[k][v] + (String(this.rules[k]) === v ? ' (now)' : '') })), { id: 'rules', label: 'Back' }]); }
    if (page === 'log') { this.readLog(null); const L = this.led; return M([`Dug with a person nearby: ${round(L.seen)} kg. Dug with nobody nearby: ${round(L.unseen)} kg.`, ...this.log.slice(-5).map(l => `${clockText(l.t)}  ${l.text}`)], [back, end]); }
    return M([r.why || 'The crew is ready.', ...this.alerts.slice(0, 2).map(a => a.text)], [{ id: 'crew', label: 'Give a robot an order' }, { id: 'site', label: 'Choose where to dig' }, { id: 'rules', label: 'Change a standing order' }, { id: 'log', label: 'Show the shift log' }, end]);
  }
  lookText() { const k = this.crew.filter(r => r.role === 'digger' && r.digging).length, d = Math.max(this.depth(...this.at('a')), this.depth(...this.at('b'))); return `The pit is ${d.toFixed(1)} m deep. ${k ? k + (k === 1 ? ' digger is' : ' diggers are') + ' cutting soil right now.' : 'No digger is cutting right now.'} The walls stand at the angle where loose soil stops sliding.`; }
  readLog(r) { const F = this.fault; if (!F || F.state === 'solved') return; if (F.id === 'nobody-home' && !r && this.mark.slept) this.clue('gap'); if (F.id === 'out-of-reach' && r?.tries > 0) this.clue('scan'); if (F.id === 'old-map' && r?.role === 'hauler' && r.refused) this.clue('map');
    if (F.id === 'busy-work' && r?.role === 'processor' && (this.hopper[2] > 1 || this.used > .02)) { this.note(r, `Used soil in the hopper: ${round(100 * max(this.used, this.hopper[2] / max(1, sum(this.hopper))))}%. It has nothing left to give.`); this.clue('used'); } }
  choose(spot, id, vehicle) {                             // returns the next menu, or null when the talk is over
    if (id === 'close') { this.menus[spot] = 'top'; return null; } if (!id.startsWith('do:')) return this.menu(spot, id); const [, what, a, b] = id.split(':'); let R = { ok: false, text: 'That choice is not known.' };
    if (what === 'order') R = this.setOrder(spot, a); else if (what === 'give') { R = this.setOrder(a, b); this.menus[spot] = 'crew'; } else if (what === 'drums') R = this.setOrder(spot, { drums: a }); else if (what === 'ballast') R = this.setOrder(spot, { ballast: +a }); else if (what === 'site') { R = this.setSite(a); this.menus[spot] = 'top'; } else if (what === 'rule') { R = this.setRule(a, b); this.menus[spot] = 'rules'; }
    else if (what === 'tool') { this.hand.tool = a; R = { ok: true, text: `You picked up the ${a}.` }; } else if (what === 'empty') R = this.emptyBag(); else if (what === 'load') R = this.loadBuggy(vehicle); const m = this.menu(spot); if (m) { m.lines = [R.text, ...m.lines]; m.result = R; } return m;
  }
  rate() { const a = this.rateLog[0], b = this.rateLog[this.rateLog.length - 1]; if (!a || b[0] - a[0] < 10) return { product: 0, metal: 0, soil: 0 }; const k = 3600 / TS / (b[0] - a[0]); return { product: (b[1] - a[1]) * k, metal: (b[2] - a[2]) * k, soil: (b[3] - a[3]) * k }; }
  readout() { const C = this.C, S = this.stock, q = this.rate(), L = [['Soil in the hopper', `${round(sum(this.hopper))} of ${this.hopperCap} kg`], [cap1(C.product), `${S.product.toFixed(1)} kg`], ['Soil dug per hour', `${round(q.soil)} kg`], [`${cap1(C.product)} per hour`, `${q.product.toFixed(1)} kg`], ['Power in use', `${round(this.power.use)} of ${C.supply} kW`]]; if (C.byproduct) L.splice(2, 0, [cap1(C.byproduct), `${S.metal.toFixed(1)} kg`]); return L; }
  summary() { return { world: this.world, name: this.info.name, product: this.C.product, byproduct: this.C.byproduct, stock: { ...this.stock }, rate: this.rate(), power: { ...this.power }, site: this.C.sites[this.site].name, readout: this.readout(), crew: this.crew.map(r => ({ id: r.id, name: r.name, role: r.role, order: r.order, state: r.state, why: r.why, battery: r.batt, kg: r.kg })), alerts: this.alerts.map(a => a.text), fault: this.fault && { id: this.fault.id, title: this.fault.title, state: this.fault.state, clues: this.fault.clues.filter(c => c.found).map(c => c.text) }, solved: [...this.done] }; }

  // ---------- keeping the state between visits ----------
  save() {
    const d = []; for (let k = 0; k < N * N; k++) if (abs(this.D[k] - this.D0[k]) > 5e-7) d.push(k, +this.D[k].toFixed(6)); const keep = ['id', 'role', 'name', 'x', 'z', 'yaw', 'order', 'job', 'load', 'kg', 'cap', 'mass', 'ballast', 'drums', 'batt', 'battWh', 'digN', 'digRate', 'radius', 'top', 'dug', 'moved', 'custom', 'spec', 'scanJob', 'waste', 'full', 'wasteRun', 'leaving', 'charging', 'giving', 'tipping', 'id0', 'log'];
    return JSON.parse(JSON.stringify({ v: 1, world: this.world, t: this.t, led: this.led, hopper: this.hopper, bin: this.bin, stock: this.stock, rules: this.rules, site: this.site, scanned: this.scanned, fault: this.fault, mark: this.mark || null, done: this.done, calm: this.calm, hand: this.hand, cargo: this.cargo, log: this.log, d, crew: this.crew.map(r => Object.fromEntries(keep.filter(k => r[k] !== undefined).map(k => [k, r[k]]))) }));
  }
  load(s) {
    if (!s || s.v !== 1 || s.world !== this.world) return false; s = JSON.parse(JSON.stringify(s)); for (const k of ['t', 'led', 'hopper', 'bin', 'stock', 'rules', 'site', 'scanned', 'fault', 'mark', 'done', 'calm', 'hand', 'cargo', 'log']) this[k] = s[k]; this.D.set(this.D0); for (let i = 0; i < s.d.length; i += 2) this.D[s.d[i]] = s.d[i + 1];
    const proto = this.blank(); this.crew = s.crew.map(r => Object.assign({}, proto, { at: '', full: false, wasteRun: false, dumping: false, dumpA: undefined, dumpR: undefined, leaving: false, speed: 0, stop: null, refused: undefined }, r));
    this.map = this.rules.map === 'survey'; this.rateLog = []; this.queue.length = 0; this.inQ.fill(0); for (let k = 0; k < N * N; k++) if (this.D[k]) this.touch(k); this.dirty = [0, 0, N - 1, N - 1]; this.rev++; for (const r of this.crew) r.y = this.ground(r.x, r.z); return true;
  }
  held() { let m = sum(this.hopper) + sum(this.hand.load); for (const r of this.crew) m += sum(r.load); return m; }   // kg of soil on the move
}
G.makeMine = (world, opts) => new Mine(world, opts);
// Puts the pits and machines into a world's ground and rocks. Returns a function that takes them out again.
G.mineApply = (data, mine) => { const was = data.ground, rocks = data.rocks, g = (x, z) => was(x, z) - mine.depth(x, z); g.mine0 = was; data.ground = g; data.rocks0 = rocks; data.rocks = (x, z, r) => { let L = rocks ? rocks(x, z, r) : []; if (hypot(x - mine.x, z - mine.z) < 90 + r) L = L.filter(o => !mine.inHole(o)).concat(mine.solids(x, z, r)); return L; }; return () => { if (data.ground === g) data.ground = was; data.rocks = rocks; delete data.rocks0; }; };
G.MINE_LAYOUT = LAY; G.MINE_GRID = { N, CELL, GX, GZ, SPAN };
}
