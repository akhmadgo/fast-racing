// Puts the parts together: loads a world, runs the event at a fixed 120 steps a second, draws it, and hands results to the menus.
(async () => {
G.ALL_OPEN = true;                                              // every mission and race can be started from the beginning; false brings the locks back

const STEP = 1 / 120, $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)');
const ui = G.makeUI($('ui')), audio = G.makeAudio(), S = G.settings; G.Career.load();
let R, cam, cams, pad, world = null, run = null, token = 0, last = 0, acc = 0, broken = 0;
const t = globalThis.__t = { get run() { return run; }, get world() { return world; }, ui, audio, auto: 0, speed: 1, frames: [], errors: [], input: null };
const fail = e => { t.errors.push(String(e?.stack || e)); console.error(e); };
const lib = import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js').then(m => {
  G.THREE = m; R = t.R = new m.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); cam = t.cam = new m.PerspectiveCamera(62, innerWidth / innerHeight, .12, 20000); cams = t.cams = G.makeCameras(cam); pad = G.makePad(R); R.info.autoReset = false; size();
});
lib.catch(() => {});
function size() { if (!R) return; const top = { low: 1, medium: 1.5, high: 2 }[S.quality] || 2; R.setPixelRatio(Math.min(devicePixelRatio || 1, top)); R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); pad.layout(ui.bottom); }
addEventListener('resize', size);

function drop() { if (!run) return; const r = run; run = null; if (r.ex) return r.ex.dispose(); r.cast.forEach(c => c.model.dispose()); r.fx.dispose(); r.view.dispose(); r.line?.dispose(); world.clearDents(); }
async function enter(id, me, tell) {                           // loads a world unless it is already here
  await lib; if (me !== token) return false; if (world?.id === id) return true; world?.dispose(); world = null; R.renderLists.dispose();
  const w = await G.makeWorld(id, { renderer: R, onProgress: tell }); if (me !== token) { w.dispose(); return false; } world = w; return true;
}
// ---------- exploring and story ----------
const screen = (n, p) => { try { ui.show(n, p); return true; } catch (e) { fail(e); return false; } };
async function explore(def, quiet) {
  const me = ++token; drop(); film = null;
  try {
    if (!quiet) ui.show('loading', { def, progress: 0 }); if (!await enter(def.world, me, p => me === token && !quiet && ui.show('loading', { def, progress: p * .8 }))) return;
    if (!quiet) { ui.show('loading', { def, progress: .84, text: 'Placing buildings and vehicles' }); await new Promise(r => setTimeout(r, 30)); }
    cams.reset(0); const ex = G.makeExplore({ world, def, cams, audio }); run = { def, ex, cast: ex.cast, shown: false, ground: 0 }; pad.setWorld(world); exFrame(0, true); R.compile(world.scene, cam); exFrame(0, true); exFrame(0, true);
    await new Promise(q => setTimeout(q, 60)); if (me !== token) return; screen('play', { def, vehicle: ex.kind }); acc = 0; last = performance.now(); audio.pause(false);
  } catch (e) { fail(e); if (me === token) { drop(); ui.show('title'); ui.toast('This place did not load. Check the connection and try again.', 6000); } }
}
function endStory(ex, wait) {
  const m = ex.mission; if (!m || m.state === 'active' || run.shown) return; run.shown = true; ex.stop(); const d = m.state === 'done', got = d ? G.Story.complete(m) : null; if (d) audio.beep('finish');
  setTimeout(() => run?.ex === ex && run.shown && screen('missionEnd', { def: m.def, state: m.state, why: m.why, unlocked: got?.unlocked || [], next: (a => a.find(q => G.MISSIONS.indexOf(q) > G.MISSIONS.indexOf(m.def)) || a[0] || null)(G.Story.available().filter(q => q.id !== m.def.id && !q.optional)), ending: got?.ending || null }), wait);
}
function exPhysics(dt) {
  const ex = run.ex, inp = G.readInput(ex.kind); t.input = inp; if (inp && ui.playing) { if (ex.kind === 'walker' && drag2) { inp.look = [(inp.look?.[0] || 0) - drag2[0] * .004, (inp.look?.[1] || 0) - drag2[1] * .003]; drag2 = null; } if (lookLeft && ex.kind === 'walker') { inp.look = [(inp.look?.[0] || 0) + lookLeft[0], (inp.look?.[1] || 0) + lookLeft[1]]; } lookLeft = null; }
  acc += Math.min(dt, .1) * t.speed; let n = 0; const was = ex.active.impact || 0, look = inp?.look; if (look) inp.look = [0, 0];
  while (acc >= STEP - 1e-9 && n < 12 * t.speed) { acc -= STEP; n++; for (const c of run.cast) keep(c); const u = t.drive ? t.drive(ex) : cams.steer(ex.active, inp); if (look && n === 1 && !t.drive) u.look = look; ex.step(STEP, u); if (look && !t.drive) u.look = [0, 0]; if (inp?.recover) inp.recover = false; }
  if (look && !n) lookLeft = look;                              // no step this frame: turn on the next one
  for (const c of run.cast) { const v = c.v; if (v === ex.walker) continue; if (v.state === 'crashed' && !c.down) { c.down = true; if (ex.fault(v)?.level !== 'tipped') c.model.smash(v, world.scene); ex.fx.burst(v.x, v.y, v.z, v); if (v === ex.car) { audio.hit(1); cams.bump(.2); } } else if (v.state !== 'crashed') c.down = false; }
  const hit = ex.active.impact || 0; if (hit > was + 1.5) { audio.hit(Math.min(1, hit / 8)); cams.bump(Math.min(.15, hit * .015)); }
  if (ex.changed) { ex.changed = false; screen('play', { def: run.def, vehicle: ex.kind }); pad.layout(ui.bottom); }
  if (ex.panel) { const p = ex.panel; ex.panel = null; screen(p.name, p.props); }
  const m = ex.mission; if (m?.travel && !film) return trip(m.travel, () => { m.arrive(); ex.keep(); audio.pause(false); if (m.state === 'active') explore(run.def); else endStory(ex, 0); });
  endStory(ex, 1500);
}
function exFrame(dt, warm) {
  const ex = run.ex, p = ex.active, h = ex.mode === 'fly' && view() < 2; ex.frame(dt, cam); const eye = ex.mode === 'walk' ? cams.eyes(world, ex.walker) ? ex.model.eyePosition() : null : ex.model.eye;
  cams.update(dt || STEP, p, world, { calm: calm.matches, held: h, eye }); focus.x = p.x; focus.y = p.y; focus.z = p.z; world.update(cam, focus, dt); run.ground = p.y - world.ground(p.x, p.z);
  R.info.reset(); if (h) pad.feed(world, p, [ex.model.root], warm ? 1 : 2); R.render(world.scene, cam); t.draw = { tris: R.info.render.triangles, calls: R.info.render.calls };
  if (h) handset(dt, p, ex.mission?.objective?.distance);
}
// ---------- trips ----------
let film = null, drag2 = null, lookLeft = null;
async function trip(way, then) {
  const me = ++token, title = `${G.WORLDS[way.from]?.name || way.from} to ${G.WORLDS[way.to]?.name || way.to}`; film = { busy: true }; audio.pause(true); screen('travel', { title, caption: 'Boarding the ship', progress: 0 }); await new Promise(r => setTimeout(r, 40)); if (me !== token) { film = null; return; }
  try { const t1 = performance.now(), f = G.makeTravel(R, { from: way.from, to: way.to, mode: way.mode || (way.to === 'proxima' || way.from === 'proxima' ? 'jump' : 'transfer'), ship: way.ship, days: way.days, calm: calm.matches }); film = { f, then, title, me, cap: '' }; t.tripLoad = performance.now() - t1; size(); } catch (e) { fail(e); film = null; then(); }
}
function showFilm(dt) {
  const q = film, f = q.f; f.update(Math.min(dt, .05) * t.speed); f.camera.aspect = innerWidth / innerHeight; f.camera.updateProjectionMatrix(); R.info.reset(); R.render(f.scene, f.camera);
  const c = f.caption, text = typeof c === 'string' ? c : c?.text || '', part = Math.min(1, (f.t ?? f.time ?? 0) / (f.duration || 34)); if (text !== q.cap || (q.n = (q.n || 0) + 1) % 15 === 0) { q.cap = text; screen('travel', { title: q.title, caption: text, fiction: !!c?.fiction, progress: part }); }
  if (f.done) { film = null; f.dispose(); q.then(); }
}
async function start(def, vehicle, quali) {
  const me = ++token; drop();
  try {
    await lib; if (me !== token) return;
    if (!await enter(def.world, me, p => me === token && ui.show('loading', { def, vehicle, progress: p * .85 }))) return;
    ui.show('loading', { def, vehicle, progress: .88 }); await new Promise(r => setTimeout(r, 30));
    const d = { ...def, vehicle: vehicle || def.vehicle }, W = world.cfg, ev = G.makeEvent(d, { data: world, env: { g: W.g, rho: W.rho, a: W.a, wind: W.wind }, seed: 7, quali, playerColor: '#e6542c' });
    const cast = ev.units.map(u => { const model = G.makeModel(d.vehicle, { color: u.color, rider: true, world: def.world }); world.scene.add(model.root); model.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return { u, v: u.vehicle, model, down: false }; });
    const r = { def, ev, cast, me: cast.find(c => c.u.player), fx: G.makeFx(world.scene, world), view: G.makeCourseView(world.scene, world, ev), shown: false, after: 0, over: null, ground: 0 };
    pad.setWorld(world); run = r; cams.reset(0); begin(); frame(0, true); R.compile(world.scene, cam); if (d.vehicle === 'drone') pad.compile(); frame(0, true); frame(0, true);
    await new Promise(q => setTimeout(q, 60)); if (me !== token) return; ui.show('play', { def, vehicle: d.vehicle }); pad.layout(ui.bottom); acc = 0; last = performance.now();
  } catch (e) { fail(e); if (me === token) { drop(); ui.show('events', { world: def.world }); ui.toast('This world did not load. Check the connection and try again.', 6000); } }
}
// Circuit events: the line on the road and the ghost of your best lap. Safe to call for any event.
function raceExtras(r) {
  if (!r.ev.rules) return; r.line ||= G.makeRaceView(world.scene, world, r.ev); if (!r.ev.ghost || r.cast.some(c => c.ghost)) return;
  const v = r.ev.ghost.vehicle, model = G.makeModel(v.kind, { color: '#bfe6ff', rider: true, world: r.def.world }); G.seeThrough(model.root); world.scene.add(model.root); r.cast.push({ u: { ghost: true }, v, model, down: false, ghost: true });
}
function raceLook(r) { if (!r.ev.rules) return; for (const c of r.cast) c.model.root.visible = c.ghost ? r.ev.ghost?.active : !c.v.gone; r.line?.update(S.assist); }
function begin() { const r = run; r.runN = r.ev.run; raceExtras(r); r.shown = false; r.after = 0; r.over = null; acc = 0; r.fx.clear(); world.clearDents(); r.cast.forEach(c => { c.down = false; c.was = null; c.model.reset(); }); cams.reset(cams.state.view); }

const view = () => cams.state.view, eyes = () => run.me.v.kind !== 'drone' && view() === 1, held = () => run.me.v.kind === 'drone' && view() < 2;
function physics(dt) {
  const r = run, ev = r.ev, kind = r.me.v.kind; let inp = G.readInput(kind); if (ev.state === 'done') inp = null; t.input = inp; if (ev.rules) { r.me.v.help = S.assist; r.me.v.assist = S.assist !== 'none'; if (ev.run !== r.runN) begin(); }
  acc += Math.min(dt, .1) * t.speed;                             // time is never rounded; drawing blends the last two steps instead
  let n = 0, was = r.me.v.impact || 0; while (acc >= STEP - 1e-9 && n < 12 * t.speed) { acc -= STEP; n++; for (const c of r.cast) keep(c); ev.step(STEP, t.auto ? ev.autopilot(t.auto) : cams.steer(r.me.v, inp)); if (inp?.recover) inp = { ...inp, recover: false }; }
  for (const c of r.cast) { const v = c.v;
    if (v.state === 'crashed' && !c.down) { c.down = true; c.model.smash(v, world.scene); r.fx.burst(v.x, v.y, v.z, v); if (v.kind === 'drone' && v.hit?.wide) world.dig(v.x, v.z, v.hit.wide, v.hit.depth); if (c === r.me) { audio.hit(1); cams.bump(.2); } }
    else if (v.state !== 'crashed') c.down = false; }
  const hit = r.me.v.impact || 0; if (hit > was + 1.5) { audio.hit(Math.min(1, hit / 8)); cams.bump(Math.min(.15, hit * .015)); }
}
const keep = c => { const v = c.v, p = c.was ||= { q: [0, 0, 0, 1] }; p.x = v.x; p.y = v.y; p.z = v.z; p.yaw = v.yaw; if (v.q) for (let i = 0; i < 4; i++) p.q[i] = v.q[i]; };
// Draws every vehicle where it was at this exact moment, between two physics steps, then puts the true state back.
function blended(draw) {
  const k = Math.min(1, acc / STEP), real = run.cast.map(({ v, was: p }) => { const o = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, q: v.q }; if (!o.q) delete o.q; if (!p || Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z) > 2) return o;
    v.x = p.x + (o.x - p.x) * k; v.y = p.y + (o.y - p.y) * k; v.z = p.z + (o.z - p.z) * k; v.yaw = p.yaw + Math.atan2(Math.sin(o.yaw - p.yaw), Math.cos(o.yaw - p.yaw)) * k;
    if (!o.q) { delete o.q; return o; } const d = o.q.reduce((n, a, i) => n + a * p.q[i], 0) < 0 ? -1 : 1, q = o.q.map((a, i) => p.q[i] * d * (1 - k) + a * k), l = Math.hypot(...q) || 1; v.q = q.map(a => a / l); return o; });
  try { draw(); } finally { run?.cast.forEach((c, i) => Object.assign(c.v, real[i])); }
}
const focus = { x: 0, y: 0, z: 0 };
function frame(dt, warm) {
  const r = run, p = r.me.v; for (const c of r.cast) c.model.update(c.v, dt); raceLook(r); r.me.model.firstPerson?.(eyes());
  cams.update(dt || STEP, p, world, { calm: calm.matches, held: held(), eye: r.me.model.eye }); focus.x = p.x; focus.y = p.y; focus.z = p.z;
  r.view.update(p); r.fx.update(r.cast.filter(c => !c.ghost && !c.v.gone).map(c => c.v), dt, cam); world.update(cam, focus, dt); r.ground = p.y - world.ground(p.x, p.z);
  R.info.reset(); if (held()) pad.feed(world, p, [r.me.model.root], warm ? 1 : 2); R.render(world.scene, cam); t.draw = { tris: R.info.render.triangles, calls: R.info.render.calls };
  if (held()) { const g = r.ev.gates[r.ev.next]; handset(dt, p, g ? Math.hypot(g.x - p.x, g.z - p.z) : null); }
}
function handset(dt, p, far) {
  const u = t.input || { fwd: 0, right: 0, up: 0, turn: 0 }, c = p.craft || {};
  pad.screen({ mode: u.manual ? 'Manual' : 'Assisted', battery: p.energy, target: far != null ? `${Math.round(far)} m to go` : '', height: Math.max(0, run.ground), speed: Math.hypot(p.vx, p.vy, p.vz), lift: c.T || 0, weight: (p.mass || c.m || 1.8) * world.cfg.g, lost: p.state === 'crashed' }); pad.render(dt || STEP, u, u.manual ? c.thr ?? 0 : null);
}
function finish() {
  const r = run, res = r.ev.result; if (r.shown || !res || (r.after += 1 / 60) < 1.6) return; r.shown = true; const c = G.Career.record(r.def.id, res); if (res.medal) audio.beep(res.medal); r.over = c;
  ui.show('results', { def: r.def, result: res, newBest: c.newBest, unlocked: c.unlocked, next: G.Career.next()?.id });
}
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; if (broken > 5 || !run && !film) return;
  try {
    if (film) { if (film.f && !document.hidden) showFilm(dt); return; }
    if (run.ex) { if (document.hidden || !ui.playing && ui.screen !== 'missionEnd') return; t.frames.push(dt * 1000); if (t.frames.length > 1200) t.frames.shift(); exPhysics(dt); if (!run || film) return; const ex = run.ex; blended(() => exFrame(dt));
      if (ui.playing) { const e = cam.matrixWorld.elements; ui.hud({ ...ex.hud(), height: run.ground, camYaw: Math.atan2(e[8], e[10]), input: t.input, stickPositions: ex.mode === 'fly' && view() < 2 ? pad.stickPositions() : null }); }
      audio.set({ vehicles: ex.cars, player: ex.active, camera: cam, world, event: null }); broken = 0; return; }
    const on = ui.playing || ui.screen === 'results'; if (!on || document.hidden) return; t.frames.push(dt * 1000); if (t.frames.length > 1200) t.frames.shift();
    physics(dt); if (!run) return; blended(() => frame(dt));
    if (ui.playing) { const p = run.me.v, e = cam.matrixWorld.elements; ui.hud({ event: run.ev, height: run.ground, camYaw: Math.atan2(e[8], e[10]), input: t.input, stickPositions: held() ? pad.stickPositions() : null }); }
    audio.set({ vehicles: run.cast.filter(c => !c.ghost && !c.v.gone).map(c => c.v), player: run.me.v, camera: cam, world, event: run.ev }); if (run.ev.state === 'done') finish(); broken = 0;
  } catch (e) { fail(e); if (++broken > 5) ui.toast('The game hit a problem. Reload the page to continue.', 9000); }
}

ui.on('start', ({ def, vehicle, quali }) => start(def, vehicle, quali)); ui.on('restart', () => { if (!run) return; if (run.ex) return explore(run.def); run.ev.restart(); begin(); audio.pause(false); });
ui.on('quit', () => { token++; if (film?.f) film.f.dispose(); film = null; drop(); audio.pause(true); }); ui.on('next', () => { token++; drop(); }); ui.on('pause', () => audio.pause(true)); ui.on('resume', () => { audio.pause(false); last = performance.now(); acc = 0; });
ui.on('camera', () => { if (cams.state.watch) return run.ex?.unwatch(); if (run) ui.toast(cams.next(run.ex ? run.ex.kind : run.me.v.kind), 1200); }); ui.on('cut', () => (run?.ex ? run.ex.car : run?.me.v)?.craft?.cutMotors?.()); ui.on('sound', k => audio.beep(k));
ui.on('setting', ({ key }) => { audio.volume(S.volume); audio.mute(S.muted); if (key === 'quality') size(); if (key === 'hints') setTimeout(() => pad?.layout(ui.bottom), 0); });
const mdef = id => { const m = G.MISSIONS.find(q => q.id === id); return { id, kind: 'story', world: m.world, name: m.title, brief: m.brief }; };
ui.on('startStory', ({ id, fresh }) => { if (fresh) { if (run?.ex) run.ex.fresh = true; G.Story.state.current = null; G.Story.save(); } explore(mdef(id)); }); ui.on('startExplore', ({ world: w, site, vehicle }) => explore({ site, vehicle, id: 'explore-' + w, kind: 'explore', world: w, name: 'Explore ' + (G.WORLDS[w]?.name || w), brief: 'Walk, drive and fly where you like.' }));
ui.on('use', () => run?.ex?.use()); ui.on('choose', ({ i }) => run?.ex?.choose(i)); ui.on('skipWalk', () => run?.ex?.skipWalk()); ui.on('retry', () => { if (!run?.ex) return; run.shown = false; run.ex.retry(); screen('play', { def: run.def, vehicle: run.ex.kind }); });
ui.on('skipTravel', () => film?.f?.skip()); ui.on('closePanel', () => { if (run?.ex) screen('play', { def: run.def, vehicle: run.ex.kind }); }); ui.on('trip', w => { const d = { id: 'explore-' + w.to, kind: 'explore', world: w.to, name: 'Explore ' + (G.WORLDS[w.to]?.name || w.to), brief: '' }; trip(w, () => explore(d)); });
Object.assign(t, { explore: ex => explore(ex), mdef, trip: (w, f) => trip(w, f || (() => ui.show('title'))), drive: null }); Object.defineProperty(t, 'film', { get: () => film });
const wake = () => { audio.start(); audio.volume(S.volume); audio.mute(S.muted); if (ui.playing) audio.pause(false); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake);
document.addEventListener('visibilitychange', () => audio.pause(document.hidden || !ui.playing));
let drag = null; const cv = $('view'); cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch {} }); cv.addEventListener('pointermove', e => { if (drag && run?.ex?.mode === 'walk') { drag2 = [(drag2?.[0] || 0) + e.clientX - drag[0], (drag2?.[1] || 0) + e.clientY - drag[1]]; drag = [e.clientX, e.clientY]; } else if (drag && run) { cams.look(e.clientX - drag[0], e.clientY - drag[1]); drag = [e.clientX, e.clientY]; } }); cv.addEventListener('pointerup', () => drag = null); cv.addEventListener('pointercancel', () => drag = null);
cv.addEventListener('wheel', e => { if (cams) cams.state.zoom = Math.min(2.5, Math.max(.6, cams.state.zoom * Math.exp(e.deltaY * .001))); }, { passive: true });
ui.show('title'); requestAnimationFrame(loop);
})();
