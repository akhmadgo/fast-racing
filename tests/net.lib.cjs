// A pretend network and pretend computers for the online tests.
process.env.RACE_LIVE ??= '1';
const { worldData, env } = require('./race.lib.cjs'), fs = require('fs'), path = require('path');
require('vm').runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js/net.js'), 'utf8'), { filename: 'js/net.js' });
let fails = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) fails++; }, done = what => { console.log(fails ? `${fails} FAILED` : `All ${what} tests passed`); process.exit(fails ? 1 : 0); };
const N = G.Net, STEP = 1 / 120;

// ---------- pretend network and clock ----------
const fake = ({ delay = 150, jitter = 30, loss = 0.05, seed = 5 } = {}) => {
  const rnd = G.rng(seed), q = []; let t = 0, n = 0;
  const net = { get t() { return t; }, bytes: 0, delay, loss, jitter,
    run(to) { for (;;) { let b = -1; for (let i = 0; i < q.length; i++) if (q[i].at <= to && (b < 0 || q[i].at < q[b].at || q[i].at === q[b].at && q[i].n < q[b].n)) b = i; if (b < 0) break; const e = q.splice(b, 1)[0]; t = Math.max(t, e.at); e.f(); } t = to; },
    wires: new Map(), wire(pid) {      // a pretend introduction service: dial an address, get a link
      const w = { pid, dead: false, links: [], onlink: l => l.close(), dial: to => new Promise((yes, no) => { const o = net.wires.get(to); q.push({ at: t + (net.dial || net.delay * 4), n: n++, f: () => { if (w.dead || !o || o.dead || o.asleep) return no(Object.assign(Error('gone'), { why: o && (o.asleep || o.dead === 'silent') ? 'network' : 'gone' })); const [a, b] = net.pair(); a.pid = to; b.pid = pid; a.w = w; b.w = o; w.links.push(a); o.links.push(b); yes(a); o.onlink(b); } }); }), die() { w.dead = 'silent'; w.links.forEach(l => l.cut()); }, close() { w.dead = true; } }; net.wires.set(pid, w); return w; },
    pair() {
      const mk = () => ({ onmsg() {}, onfast() {}, onclose() {}, dead: false, get closed() { return this.dead; }, last: 0 }), a = mk(), b = mk();
      for (const [x, y] of [[a, b], [b, a]]) {
        x.send = m => { if (x.dead) return; let d = net.delay + rnd() * net.jitter; while (rnd() < net.loss) d += net.delay * 2 + 50; x.last = Math.max(x.last + .01, t + d); q.push({ at: x.last, n: n++, f: () => !y.dead && !y.w?.asleep && y.onmsg(m) }); };      // reliable: a lost packet comes late, in order
        x.fast = m => { net.bytes += m.byteLength; if (x.dead || rnd() < net.loss) return; q.push({ at: t + net.delay + rnd() * net.jitter, n: n++, f: () => !y.dead && !y.w?.asleep && y.onfast(m) }); };
        x.close = () => { if (x.dead) return; x.dead = true; q.push({ at: Math.max(x.last + .01, t + net.delay), n: n++, f: () => { if (!y.dead) { y.dead = true; y.onclose(); } } }); x.onclose(); }; x.cut = () => { x.dead = y.dead = true; };
      }
      return [a, b];
    } };
  return net;
};
// A computer: its own clock, its own session, its own copy of the race.
function player(net, name, clock, host) {
  const p = { name, log: [], ev: null, sim: -3, skill: .8, end: null }, now = () => net.t + clock, on = (k, d) => { p.log.push([k, d]); if (k === 'load') p.wait = d; if (k === 'end') p.end = d.why; };
  const wire = p.wire = net.wire(host ? 'guest-' + name + clock : 'host-' + name), o = { me: { name, color: N.COLORS[0] }, now, on, wire, random: G.rng(3) };
  if (host) { const [a, b] = net.pair(); p.link = b; a.pid = wire.pid; b.pid = host.wire.pid; b.w = wire; a.w = host.wire; wire.links.push(b); host.wire.links.push(a); host.s.accept(a); p.s = G.makeSeat({ ...o, link: b }); } else { p.s = G.makeSeat(o); p.s.online(wire.pid, 'ABCDEFGHJKLM'); }
  p.start = async () => { const r = p.r = p.wait; p.wait = null; const data = await worldData(r.def.world); p.sim = -3; p.ev = G.makeEvent(r.def, { data, env: env(r.def.world), seed: r.seed, players: r.players(), remote: r.place }); p.sim = -r.lead; r.bind(p.ev); p.s.loaded(); };
  p.frame = () => { p.s.tick(); if (!p.ev || p.r !== p.s.race) return; const to = p.r.time(); if (to == null) return; while (p.sim + STEP <= to) { p.sim += STEP; p.r.t = p.sim; p.ev.step(STEP, p.input ? p.input(p) : p.ev.autopilot(p.skill)); p.r.after(p.sim); } };
  return p;
}
const spin = (net, L, ms, each) => { const end = net.t + ms; while (net.t < end) { net.run(net.t + 1000 / 60); for (const p of L) p.frame(); each?.(); } };
const starts = async L => { for (const p of L) if (p.wait) await p.start(); };
const car = (p, id) => p.ev.units.find(u => u.id === id).vehicle;
const table = p => JSON.stringify((p.s.race.table || []).map(r => [r.id, r.st, r.ms]));

// Dialling is asynchronous, so these runs give promises a chance between pictures.
const roll = async (net, L, ms, each) => { const end = net.t + ms; while (net.t < end) { net.run(net.t + 1000 / 60); await null; await null; for (const p of L) p.frame(); each?.(); } };
module.exports = { N, STEP, fake, player, spin, starts, car, table, roll, ok, done };
