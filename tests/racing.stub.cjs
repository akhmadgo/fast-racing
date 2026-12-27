// Stand-ins for the circuit tests: a small stadium circuit with a pit lane, and a simple single-seater. Pure Node.
require('./race.lib.cjs'); const { Car } = require('./race.stub.cjs');
G.formulaDriver = G.formulaPlan = null;                                          // the simple car below needs the simple driver
G.raceTools.LIMITS.formula = { r: 1, base: 1.3, lat: .42, brk: .4, tip: 3, lock: .6, land: 3, top: 60, low: .1, push: 6, power: 400 };
class F1 extends Car {
  constructor(k, o) { super(k, o); this.fix(); this.wheels = [[-.8, -1.6], [.8, -1.6], [-.8, 1.5], [.8, 1.5]].map(([x, z]) => ({ x, z, r: .34, spin: 0 })); this.served = []; }
  fix() { this.health = { fwing: 1, rwing: 1, susp: [1, 1, 1, 1], body: 1 }; this.tyres = { wear: [0, 0, 0, 0], temp: [90, 90, 90, 90], compound: 'soft' }; this.boost = { store: 1, on: false }; }
  reset(x, z, yaw) { super.reset(x, z, yaw); this.fix(); this.impact = 0; return this; }
  service(o) { this.served.push(o); if (o.tyres) { this.tyres.compound = o.tyres; this.tyres.wear.fill(0); } if (o.wing) this.health.fwing = 1; }
}
const make = (k, o) => new F1(k, o);
// 1.3 km stadium: two straights of 400 m along z, half circles of radius 80 m. Runs north on x = 0, west turn. Pit lane right of the first straight.
const HW = 7, P = []; const arc = (cx, cz, a0) => { for (let i = 0; i <= 25; i++) { const a = a0 + Math.PI * i / 25; P.push([cx + 80 * Math.cos(a), cz - 80 * Math.sin(a)]); } };
for (let z = -40; z >= -200; z -= 8) P.push([0, z]); arc(-80, -208, 0); for (let z = -200; z <= 200; z += 8) P.push([-160, z]); arc(-80, 208, Math.PI); for (let z = 200; z > -40; z -= 8) P.push([0, z]);
let L = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; L += Math.hypot(a[0] - b[0], a[1] - b[1]); }
const pitPts = []; for (let z = 180; z >= -160; z -= 5) { const k = Math.min(1, (180 - z) / 40, (z + 160) / 40); pitPts.push([5 + 9 * k, z]); }
const middle = (x, z) => { let d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ez = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - a[0] - ex * k, z - a[1] - ez * k)); } return d; };
const world = { HALF: 1536, y0: 0, ground: () => 0, normal: () => [0, 1, 0], rocks: () => [], surface(x, z) { const inPit = x > HW + .5 && x < 19 && z < 165 && z > -145; const d = x > -60 && Math.abs(z) < 200 ? Math.abs(x) : x < -100 && Math.abs(z) < 200 ? Math.abs(x + 160) : middle(x, z); const kind = d <= HW ? 'asphalt' : d <= HW + 1 ? 'kerb' : inPit ? 'pit' : 'grass'; return { mu: .9, roll: .012, soft: 0, kind }; },
  track: { pts: P, L, closed: true, grid: Array.from({ length: 12 }, (_, q) => ({ x: q % 2 ? 3 : -3, z: -40 + 8 + q * 8, yaw: 0 })), pit: { pts: pitPts, speed: 22, entryS: L - 220, exitS: 120, boxes: Array.from({ length: 6 }, (_, q) => ({ x: 17, z: 60 - q * 14, yaw: 0 })) } } };
const gp = { id: 'circuit-gp', world: 'circuit', kind: 'race', vehicle: 'formula', closed: true, points: P.filter((_, i) => i % 3 === 0), width: HW * 2, laps: 5, unit: 'place', grid: 2, medals: { gold: 1, silver: 2, bronze: 3 }, rivals: Object.keys(G.DRIVERS || {}).slice(0, 5).map((d, i) => [d, .95 - i * .07]) };
const trial = { ...gp, id: 'circuit-trial', kind: 'trial', laps: 1, unit: 's', rivals: [], medals: { gold: 40, silver: 60, bronze: 90 }, flying: 200 };
module.exports = { F1, make, world, gp, trial, L, env: { g: 9.81, rho: 1.2, a: 340, wind: 0 } };
