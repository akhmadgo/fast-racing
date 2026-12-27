// Puts the parts together: loads a world, runs the event at a fixed 120 steps a second, draws it, and hands results to the menus.
(async () => {
const STEP = 1 / 120, $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)');
const ui = G.makeUI($('ui')), audio = G.makeAudio(), S = G.settings; G.Career.load();
let R, pace, cam, cams, world = null, run = null, token = 0, last = 0, acc = 0, broken = 0;
const t = globalThis.__t = { get run() { return run; }, get world() { return world; }, ui, audio, auto: 0, speed: 1, frames: [], errors: [], input: null };
const fail = e => { t.errors.push(String(e?.stack || e)); console.error(e); };
const lib = import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js').then(m => {
  G.THREE = m; R = t.R = new m.WebGLRenderer({ canvas: $('view'), antialias: false, depth: false, powerPreference: 'high-performance' }); pace = t.pace = G.makePace(R); cam = t.cam = new m.PerspectiveCamera(62, innerWidth / innerHeight, .12, 20000); cams = t.cams = G.makeCameras(cam); R.info.autoReset = false; size();
});
lib.catch(() => {});
function size() { if (!R) return; const most = { low: 1, medium: 1.5, high: 2 }[S.quality] || 2; pace.fit(world?.id, world?.fine ? Math.min(1.5, most) : most); R.setSize(innerWidth, innerHeight); pace.fit(world?.id); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }      // the detailed look is as sharp at 1.5 dots
addEventListener('resize', size);

function drop() { if (!run) return; const r = run; run = null; r.cast.forEach(c => c.model.dispose()); r.fx.dispose(); r.view.dispose(); r.line?.dispose(); r.sky?.dispose(); world.clearDents(); }
// Loads a world unless it is already here or on its way. It starts while the player reads about the race, so most of the wait is over before Play. gold: 1 for the low evening sun, which needs its own load.
let coming = null;
function bring(id, tell, gold = 0) {
  const asked = !!G.Fine?.wanted(id); if (coming && coming.id === id && coming.asked === asked && coming.gold === gold) { coming.tell = tell; return coming.p; } if (coming) coming.dead = true; if (!coming && world?.id === id && world.asked === asked && world.gold === gold) return Promise.resolve();
  const c = coming = { id, asked, gold, tell, dead: false }; world?.dispose(); world = null; R.renderLists.dispose();
  c.p = G.makeWorld(id, { renderer: R, gold, onProgress: p => c.tell?.(p) }).then(w => { if (c.dead) return w.dispose(); world = w; }).finally(() => { if (coming === c) coming = null; }); return c.p;
}
async function enter(id, me, tell, gold = 0) { await lib; if (me !== token) return false; await bring(id, tell, gold); return me === token && world?.id === id; }
const early = ({ id, def }) => { const d = def || G.EVENTS?.find(e => e.id === id), w = d?.world; if (w && !navigator.connection?.saveData) setTimeout(() => lib.then(() => { if (!run && ui.screen === 'brief') bring(w, null, G.Weather.find(w, G.Weather.peek(d))?.gold || 0).catch(() => {}); }).catch(() => {}), 350); };
// Everything that may come into view later is drawn once now: start lights, sparks, broken bits, the other shapes of the cars.
function warm(r) {
  const spare = new G.THREE.Group(); for (const c of new Map(r.cast.map(c => [c.model.kind, c])).values()) for (const g of c.model.shapes?.() || []) { const o = new G.THREE.Mesh(g, c.model.material); o.position.copy(c.model.root.position); o.castShadow = o.receiveShadow = true; spare.add(o); }
  world.scene.add(spare); world.setLights?.(5); G.warm(R, world.scene, () => { world.update(cam, focus, 0); world.update(cam, focus, 0); world.draw(cam); });      world.setLights?.(0); world.scene.remove(spare);      // update draws the mirror picture, every second time on a slow computer
}
async function start(def, vehicle, { race = null, quali = false } = {}) {                    // race: an online race from js/net.js
  const me = ++token; drop();
  try {
    await lib; if (me !== token) return;
    const wid = race ? race.weather : G.Weather.next(def);
    if (!await enter(def.world, me, p => me === token && ui.show('loading', { def, vehicle, progress: p * .85 }), G.Weather.find(def.world, wid)?.gold || 0)) return;
    ui.show('loading', { def, vehicle, progress: .88 }); await new Promise(r => setTimeout(r, 30));
    const d = { ...def, vehicle: vehicle || def.vehicle }, W = world.cfg, ev = G.makeEvent(d, { data: world, env: { g: W.g, rho: W.rho, a: W.a, wind: W.wind }, seed: race?.seed ?? 7, skySeed: race ? undefined : 1 + Math.random() * 1e6 | 0, weather: wid, quali: race ? race.quali : quali, host: race?.host, playerColor: '#e6542c', players: race?.players(), easy: race?.easy, remote: race?.place });
    const cast = ev.units.map(u => { const model = G.makeModel(d.vehicle, { color: u.color, rider: true, world: def.world }); world.scene.add(model.root); model.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return { u, v: u.vehicle, model, down: false }; });
    const r = { def, ev, cast, me: cast.find(c => c.u.player), fx: G.makeFx(world.scene, world), view: G.makeCourseView(world.scene, world, ev), sky: Object.assign(G.makeWeatherView(world, ev, R), { bolt: b => audio.thunder(b) }), shown: false, after: 0, over: null, ground: 0, net: race || null, sim: race ? -race.lead : -3 };
    run = r; size(); cams.reset(0); begin(); frame(0); warm(r); frame(0); pace.tune(() => world.draw(cam));
    await new Promise(q => setTimeout(q, 60)); if (me !== token) return; if (race) { race.bind(ev); net.loaded(); if (race.at == null) { ui.show('loading', { def, progress: .98, step: 'Waiting for the others to load' }); await new Promise(q => { net.onGo = q; }); if (me !== token) return; } audio.pause(false); } ui.show('play', { def, vehicle: d.vehicle }); acc = 0; last = performance.now();
  } catch (e) { fail(e); if (me === token && race) { const code = room; closeNet(); drop(); ui.show('neterr', { why: 'world', code }); } else if (me === token) { drop(); ui.show('events', { world: def.world }); ui.toast('This track did not load. Check the connection and try again.', 6000); } }
}
// Circuit events: the line on the road and the ghost of your best lap. Safe to call for any event.
function raceExtras(r) {
  if (!r.ev.rules) return; r.line ||= G.makeRaceView(world.scene, world, r.ev); if (!r.ev.ghost || r.cast.some(c => c.ghost)) return;
  const v = r.ev.ghost.vehicle, model = G.makeModel(v.kind, { color: '#bfe6ff', rider: true, world: r.def.world }); G.seeThrough(model.root); world.scene.add(model.root); r.cast.push({ u: { ghost: true }, v, model, down: false, ghost: true });
}
function raceLook(r) { if (!r.ev.rules) return; for (const c of r.cast) c.model.root.visible = c.ghost ? r.ev.ghost?.active : !c.v.gone; r.line?.update(S.help); }
function begin() { const r = run; r.runN = r.ev.run; raceExtras(r); r.shown = false; r.after = 0; r.over = null; acc = 0; r.fx.clear(); r.sky.clear(); world.clearDents(); r.cast.forEach(c => { c.down = false; c.was = null; c.model.reset(); }); cams.reset(cams.state.view); }

const view = () => cams.state.view, eyes = () => view() === 1 && !cams.state.out;
function physics(dt) {
  const r = run, ev = r.ev, kind = r.me.v.kind; let inp = G.readInput(kind); if (ev.state === 'done') inp = null; t.input = inp; if (ev.rules) { r.me.v.assist = S.help; if (ev.run !== r.runN) begin(); }
  acc += Math.min(dt, .1) * t.speed;                             // time is never rounded; drawing blends the last two steps instead
  let n = 0, was = r.me.v.impact || 0; while (acc >= STEP - 1e-9 && n < 12 * t.speed) { acc -= STEP; n++; for (const c of r.cast) keep(c); ev.step(STEP, t.auto ? ev.autopilot(t.auto) : inp); if (inp?.recover) inp = { ...inp, recover: false }; } if (acc > STEP) acc %= STEP;      // time that could not be made up is dropped at once, not carried into the next pictures
  knocks(r, was);
}
function knocks(r, was) {                                      // sounds, shakes and broken cars after the steps of one frame
  for (const c of r.cast) { const v = c.v;
    if (v.state === 'crashed' && !c.down) { c.down = true; c.model.smash(v, world.scene); r.fx.burst(v.x, v.y, v.z, v); if (c === r.me) { audio.hit(1); cams.bump(.2); } }
    else if (v.state !== 'crashed') c.down = false; }
  const hit = r.me.v.impact || 0; if (!G.crashFeel?.(r.me.v, audio, cams) && hit > was + 1.5) { audio.hit(Math.min(1, hit / 8)); cams.bump(Math.min(.15, hit * .015)); }
}
const keep = c => { const v = c.v, p = c.was ||= { q: [0, 0, 0, 1] }; p.x = v.x; p.y = v.y; p.z = v.z; p.yaw = v.yaw; p.vx = v.vx; p.vy = v.vy; p.vz = v.vz; if (v.q) for (let i = 0; i < 4; i++) p.q[i] = v.q[i]; };
// Draws every vehicle where it is at this exact moment, then puts the true state back. The moment lies up to one physics step after the newest one, so the
// movement of that step goes on for as long: drawing between the last two steps instead showed everything 8 ms late. After a knock the new speed counts.
G.ahead = (v, p, k, dt) => {
  const o = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, q: v.q }; if (!o.q) delete o.q; if (!p || Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z) > 2) return o;
  const hit = Math.hypot(v.vx - p.vx, v.vy - p.vy, v.vz - p.vz) > 1; v.x += hit ? v.vx * dt * k : (o.x - p.x) * k; v.y += hit ? v.vy * dt * k : (o.y - p.y) * k; v.z += hit ? v.vz * dt * k : (o.z - p.z) * k; v.yaw += Math.atan2(Math.sin(o.yaw - p.yaw), Math.cos(o.yaw - p.yaw)) * k;
  if (o.q) { const d = o.q.reduce((n, a, i) => n + a * p.q[i], 0) < 0 ? -1 : 1, q = o.q.map((a, i) => a + (a - p.q[i] * d) * k), l = Math.hypot(...q) || 1; v.q = q.map(a => a / l); } return o;
};
function blended(draw) {
  const k = Math.min(1, acc / STEP), real = run.cast.map(({ v, was }) => G.ahead(v, was, k, STEP));
  try { draw(); } finally { run?.cast.forEach((c, i) => Object.assign(c.v, real[i])); }
}
const focus = { x: 0, y: 0, z: 0 }, skyCars = [];
function frame(dt) {
  const r = run, p = r.me.v, free = r.me.u?.free > 0; if (free && !r.free) cams.reset(view()); r.free = free;     // put back on the road: look along it again
  for (const c of r.cast) c.model.update(c.v, dt); raceLook(r); r.me.model.firstPerson?.(eyes());
  cams.update(dt || STEP, p, world, { calm: calm.matches, eye: r.me.model.eye }); focus.x = p.x; focus.y = p.y; focus.z = p.z;
  r.view.update(p); r.fx.update(r.cast.filter(c => !c.ghost && !c.v.gone).map(c => c.v), dt, cam); skyCars.length = 0; for (const c of r.cast) if (!c.ghost && !c.v.gone && !c.u.gone) skyCars.push(c.v); r.sky.update(cam, dt, skyCars, p); world.update(cam, focus, dt); r.ground = p.y - world.ground(p.x, p.z);
  R.info.reset(); pace.begin(); world.draw(cam); pace.end(); t.draw = { tris: R.info.render.triangles, calls: R.info.render.calls };
}
function finish() {
  const r = run, res = r.ev.result; if (r.shown || !res || (r.after += 1 / 60) < 1.6) return; r.shown = true; const c = G.Career.record(r.def.id, res); if (res.medal) audio.beep(res.medal); r.over = c;
  ui.show('results', { def: r.def, result: res, newBest: c.newBest, next: G.Career.next()?.id });
}
// ---------- racing friends (js/net.js) ----------
// The host's clock drives the race: every computer takes the physics steps that are due by that clock, also behind a menu or in a hidden tab.
let net = null, room = null, line = null, wire = null, fresh = false, ask = null, stopTick = null, invite = '', joinT = 0;
const idle = v => ({ gas: 0, brake: v.vf > 2 ? .5 : 0, steer: 0, handbrake: v.speed < 2, lean: 0 });
function netSteps(to, inp) {
  const r = run, ev = r.ev; let n = 0; if (to - r.sim > 1.5) { ev.skip(to - r.sim - .05); r.sim = to - .05; }                       // this computer slept: rejoin the present
  while (r.sim + STEP <= to + 1e-9 && n++ < 200) { r.sim += STEP; r.net.t = r.sim; for (const c of r.cast) keep(c); ev.step(STEP, t.auto ? ev.autopilot(t.auto) : inp || idle(r.me.v)); if (inp?.recover) inp = { ...inp, recover: false }; r.net.after(r.sim); }
  acc = Math.max(0, to - r.sim);
}
function netFrame(now, dt) {
  const r = run, to = r.net.time(now); if (to == null || !['hud', 'pause', 'keys', 'settings', 'netresults'].includes(ui.screen)) return; t.frames.push(dt * 1000); if (t.frames.length > 1200) t.frames.shift(); pace.step(dt * 1000, 0);
  const was = r.me.v.impact || 0, inp = ui.playing && !r.ev.result ? G.readInput(r.me.v.kind) : null; t.input = inp; net.setAway(!ui.playing && !r.ev.result); netSteps(Math.max(to, r.sim), inp); knocks(r, was);
  for (const c of r.cast) c.model.root.visible = !c.u.gone; blended(() => { frame(dt); nameTags(); }); if (ui.playing) { const e = cam.matrixWorld.elements; ui.hud({ event: r.ev, height: r.ground, camYaw: Math.atan2(e[8], e[10]), input: inp }); }
  audio.set({ vehicles: r.cast.filter(c => !c.u.gone).map(c => c.v), player: r.me.v, camera: cam, world, event: r.ev });
  const left = r.net.left(); if (left !== null && left < 30 && !r.warned && !r.ev.result) { r.warned = true; ui.toast('The race ends in 30 seconds.', 5000); }
  if (r.ev.result && !r.shown && (r.after += dt) > 1.6 && ui.playing || r.net.final && !r.shown) { r.shown = true; ui.show('netresults', netView()); }
}
const tagV = { v: null };
function nameTags() {
  const l = [], v = tagV.v ||= new G.THREE.Vector3(), e = cam.position; if (ui.playing) for (const c of run.cast) { const u = c.u, q = c.v; if (!u.remote || u.gone || u.driver) continue; const y = q.y + (q.kind === 'quad' ? 2 : 2.1), d = Math.hypot(q.x - e.x, y - e.y, q.z - e.z); if (d > 350) continue; v.set(q.x, y, q.z).project(cam); if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
    let hid = false; for (let i = 1; i < 10 && !hid; i++) { const k = i / 10; hid = world.ground(e.x + (q.x - e.x) * k, e.z + (q.z - e.z) * k) > e.y + (y - e.y) * k; } if (hid) continue;
    l.push({ id: u.id, name: u.name + (u.away && !u.finished ? ', away' : ''), color: u.color, x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, k: Math.max(0, 1 - d / 120), a: d < 5 ? .35 : 1 }); } ui.tags(l);
}
const netView = () => { const R = net.room, race = net.race; return { role: net.role, id: net.id, me: { name: S.name || R.players.find(p => p.id === net.id)?.name || '' }, room: R, link: invite, fresh, waiting: R.players.filter(p => !p.host && !p.ready).map(p => p.name), canStart: net.role === 'host' && net.canStart(), rows: race?.rows() || [], laps: race?.def.laps || 1, final: !!race?.final }; };
const again = () => { if (net?.room && (ui.screen === 'lobby' || ui.screen === 'netresults')) ui.show(ui.screen, netView()); };
function netEvent(k, d) {
  if (k === 'room') { if (ui.screen === 'netwait') ui.show('lobby', netView()); else again(); }
  else if (k === 'load') { ui.tags([]); start({ ...d.def, online: true }, d.def.vehicle, { race: d }); }
  else if (k === 'go') net.onGo?.();
  else if (k === 'table') { if (run?.net === d) for (const r of d.table) if (r.st === 'done' && r.id < 100 && r.id !== net.id && !(d.said ||= new Set()).has(r.id)) { d.said.add(r.id); if (ui.playing) ui.toast(`${d.grid.find(g => g.id === r.id).name} finished.`); } again(); }
  else if (k === 'left' || k === 'joined') { if (net && ui.screen !== 'lobby') ui.toast(`${d.name} ${k === 'left' ? 'left' : 'joined the room'}.`); }
  else if (k === 'lost') ui.toast(`${d.name} ${d.bye ? 'left' : 'does not answer'}. ${run?.net && !run.net.final ? 'Keep driving. The race goes on.' : 'The room stays open.'}`, 4000);
  else if (k === 'host') again();
  else if (k === 'deposed') { const c = room; ui.toast('Your friends went on without this computer. Joining them again.', 5000); joinRoom(c, 15000); }
  else if (k === 'sitout') { token++; drop(); ui.tags([]); ui.show('lobby', netView()); ui.toast('The race started before this computer was ready. You join the next one.', 6000); }
  else if (k === 'end') { const code = room; closeNet(); token++; drop(); ui.tags([]); ui.show('neterr', { why: d.why, code }); }
}
function closeNet() { joinT++; const n = net; net = null; room = null; invite = ''; try { n?.leave(); } catch {} line?.close(); line = null; wire?.close(); wire = null; fresh = false; stopTick?.(); stopTick = null; ui.tags([]); if (G.Net.readCode(location.hash)) try { history.replaceState(null, '', location.pathname + location.search); } catch {} }
function netTick() { if (!net) return; net.tick(); if (!net || !run?.net) return; if (document.hidden || performance.now() - last > 400) { const to = run.net.time(); if (to != null && !run.net.quit) { net.setAway(true); netSteps(Math.max(to, run.sim), null); } } }
const me0 = () => ({ name: S.name || 'Driver', color: S.color });
const seatOf = o => { const n = G.makeSeat({ me: me0(), now: () => performance.now(), on: netEvent, ...o }), me = joinT; n.onhost = code => { if (me === joinT) line = G.Net.keepLink(code, k => net === n ? n.accept(k) : k.close(), c => { if (net !== n) return; if (c !== room) { room = c; if (code !== c) fresh = true; } invite = G.Net.invite(c); n.online(wire.pid, c); again(); }); }; return n; };
async function hostRoom() {
  if (!S.netNote) { ask = hostRoom; return ui.show('netask', { name: S.name, host: true }); }
  token++; drop(); closeNet(); const me = joinT; net = seatOf({}); stopTick = G.Net.ticker(netTick); ui.show('lobby', netView());
  try { const l = await G.Net.peerHost(); if (me !== joinT) return l.wire.close(); wire = l.wire; room = l.code; net.plug(wire); net.online(wire.pid, l.code); invite = G.Net.invite(l.code); again(); }
  catch (e) { if (me !== joinT) return; if (!e.why) fail(e); closeNet(); ui.show('neterr', { why: e.why || 'service' }); }
}
async function joinRoom(code, patience) {
  if (!S.netNote) { ask = () => joinRoom(code); room = code; return ui.show('netask', { name: S.name }); }
  token++; drop(); closeNet(); const me = joinT; room = code; ui.show('netwait', {}); t.joinAt = performance.now();
  try { const k = await G.Net.peerJoin(code, patience); if (me !== joinT) return k.wire.close(); wire = k.wire; net = seatOf({ link: k.link, wire }); stopTick = G.Net.ticker(netTick); }
  catch (e) { if (me !== joinT) return; if (!e.why) fail(e); closeNet(); ui.show('neterr', { why: patience && e.why === 'gone' ? 'lost' : e.why || 'service', code, link: G.Net.PUBLIC + '#room=' + code }); room = code; }
}
ui.on('netHost', hostRoom); ui.on('netRetry', () => room && joinRoom(room)); ui.on('netLeave', () => { token++; closeNet(); drop(); audio.pause(true); }); ui.on('netMe', m => { net?.setMe(m); again(); }); ui.on('netSetup', m => net?.setup?.(m)); ui.on('netStart', () => net?.start?.()); ui.on('netEnd', () => net?.endRace?.());
ui.on('netLobby', () => { if (!net?.room) return; token++; if (run?.net) run.net.quit = true; drop(); audio.pause(true); ui.tags([]); ui.show('lobby', netView()); }); ui.on('netNote', () => { S.netNote = true; try { localStorage.setItem('fastracing.settings', JSON.stringify(S)); } catch {} const f = ask; ask = null; f?.(); });
addEventListener('pagehide', () => { try { net?.leave(); } catch {} }); addEventListener('hashchange', () => { const c = G.Net.readCode(location.hash); if (c && !(net && c === room)) joinRoom(c); });
Object.defineProperty(t, 'net', { get: () => net }); Object.defineProperty(t, 'invite', { get: () => invite });

let work = 0;
function loop(now) {
  requestAnimationFrame(loop); const t0 = performance.now(), dt = Math.min(.1, (now - last) / 1000 || 0); last = now; if (broken > 5 || !run) return;
  try {
    if (run?.net) { if (!document.hidden) netFrame(now, dt); broken = 0; return; }
    const on = ui.playing || ui.screen === 'results'; if (!on || document.hidden) return; t.frames.push(dt * 1000); if (t.frames.length > 1200) t.frames.shift();
    pace.step(dt * 1000, work); physics(dt); if (!run) return; blended(() => frame(dt));
    if (ui.playing) { const p = run.me.v, e = cam.matrixWorld.elements; ui.hud({ event: run.ev, height: run.ground, camYaw: Math.atan2(e[8], e[10]), input: t.input }); }
    audio.set({ vehicles: run.cast.filter(c => !c.ghost && !c.v.gone).map(c => c.v), player: run.me.v, camera: cam, world, event: run.ev }); if (run.ev.state === 'done') finish(); broken = 0;
  work = performance.now() - t0; } catch (e) { fail(e); if (++broken > 5) ui.toast('The game hit a problem. Reload the page to continue.', 9000); }
}

ui.on('start', ({ def, vehicle, quali }) => start(def, vehicle, { quali })); ui.on('restart', ({ def, again }) => { if (!run) return; if (again && def?.kind === 'race' && !run.net) { audio.pause(false); return start(run.def, run.me.v.kind); } run.ev.restart(); begin(); audio.pause(false); });
ui.on('quit', () => { token++; drop(); audio.pause(true); }); ui.on('next', () => { token++; drop(); }); ui.on('pause', () => audio.pause(true)); ui.on('resume', () => { audio.pause(false); last = performance.now(); acc = 0; });
ui.on('pickEvent', early); ui.on('next', early); ui.on('camera', () => { if (run) ui.toast(cams.next(run.me.v.kind), 1200); }); ui.on('sound', k => audio.beep(k));
ui.on('setting', ({ key }) => { audio.volume(S.volume); audio.mute(S.muted); if (key === 'quality') size(); });
const wake = () => { audio.start(); audio.volume(S.volume); audio.mute(S.muted); if (ui.playing) audio.pause(false); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake);
document.addEventListener('visibilitychange', () => audio.pause(document.hidden || !ui.playing));
let drag = null; const cv = $('view'); cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch {} }); cv.addEventListener('pointermove', e => { if (drag && run) { cams.look(e.clientX - drag[0], e.clientY - drag[1]); drag = [e.clientX, e.clientY]; } }); cv.addEventListener('pointerup', () => drag = null); cv.addEventListener('pointercancel', () => drag = null);
cv.addEventListener('wheel', e => { if (cams) cams.state.zoom = Math.min(2.5, Math.max(.6, cams.state.zoom * Math.exp(e.deltaY * .001))); }, { passive: true });
ui.show('title'); { const c = G.Net.readCode(location.hash); if (c) joinRoom(c); else if (location.hash === '#friends') { history.replaceState(null, '', location.pathname + location.search); hostRoom(); } } requestAnimationFrame(loop);
})();
