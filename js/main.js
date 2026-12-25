// Puts the parts together: loads a world, runs the event at a fixed 120 steps a second, draws it, and hands results to the menus.
(async () => {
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

function drop() { if (!run) return; const r = run; run = null; r.cast.forEach(c => c.model.dispose()); r.fx.dispose(); r.view.dispose(); world.clearDents(); }
async function start(def, vehicle) {
  const me = ++token; drop();
  try {
    await lib; if (me !== token) return;
    if (world?.id !== def.world) { world?.dispose(); world = null; R.renderLists.dispose(); const w = await G.makeWorld(def.world, { renderer: R, onProgress: p => me === token && ui.show('loading', { def, vehicle, progress: p * .85 }) }); if (me !== token) return w.dispose(); world = w; }
    ui.show('loading', { def, vehicle, progress: .88 }); await new Promise(r => setTimeout(r, 30));
    const d = { ...def, vehicle: vehicle || def.vehicle }, W = world.cfg, ev = G.makeEvent(d, { data: world, env: { g: W.g, rho: W.rho, a: W.a, wind: W.wind }, seed: 7, playerColor: '#e6542c' });
    const cast = ev.units.map(u => { const model = G.makeModel(d.vehicle, { color: u.color, rider: true, world: def.world }); world.scene.add(model.root); model.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return { u, v: u.vehicle, model, down: false }; });
    const r = { def, ev, cast, me: cast.find(c => c.u.player), fx: G.makeFx(world.scene, world), view: G.makeCourseView(world.scene, world, ev), shown: false, after: 0, over: null, ground: 0 };
    pad.setWorld(world); run = r; cams.reset(0); begin(); frame(0, true); R.compile(world.scene, cam); if (d.vehicle === 'drone') pad.compile(); frame(0, true); frame(0, true);
    await new Promise(q => setTimeout(q, 60)); if (me !== token) return; ui.show('play', { def, vehicle: d.vehicle }); pad.layout(ui.bottom); acc = 0; last = performance.now();
  } catch (e) { fail(e); if (me === token) { drop(); ui.show('events', { world: def.world }); ui.toast('This world did not load. Check the connection and try again.', 6000); } }
}
function begin() { const r = run; r.shown = false; r.after = 0; r.over = null; acc = 0; r.fx.clear(); world.clearDents(); r.cast.forEach(c => { c.down = false; c.was = null; c.model.reset(); }); cams.reset(cams.state.view); }

const view = () => cams.state.view, eyes = () => run.me.v.kind !== 'drone' && view() === 1, held = () => run.me.v.kind === 'drone' && view() < 2;
function physics(dt) {
  const r = run, ev = r.ev, kind = r.me.v.kind; let inp = G.readInput(kind); if (ev.state === 'done') inp = null; t.input = inp;
  acc += Math.min(dt, .1) * t.speed;                             // time is never rounded; drawing blends the last two steps instead
  let n = 0, was = r.me.v.impact || 0; while (acc >= STEP - 1e-9 && n < 12 * t.speed) { acc -= STEP; n++; for (const c of r.cast) keep(c); ev.step(STEP, t.auto ? ev.autopilot(t.auto) : inp); if (inp?.recover) inp = { ...inp, recover: false }; }
  for (const c of r.cast) { const v = c.v;
    if (v.state === 'crashed' && !c.down) { c.down = true; c.model.smash(v, world.scene); r.fx.burst(v.x, v.y, v.z, v); if (v.kind === 'drone' && v.hit?.wide) world.dig(v.x, v.z, v.hit.wide, v.hit.depth); if (c === r.me) { audio.hit(1); cams.bump(.2); } }
    else if (v.state !== 'crashed') c.down = false; }
  const hit = r.me.v.impact || 0; if (hit > was + 1.5) { audio.hit(Math.min(1, hit / 8)); cams.bump(Math.min(.15, hit * .015)); }
}
const keep = c => { const v = c.v, p = c.was ||= { q: [0, 0, 0, 1] }; p.x = v.x; p.y = v.y; p.z = v.z; p.yaw = v.yaw; for (let i = 0; i < 4; i++) p.q[i] = v.q[i]; };
// Draws every vehicle where it was at this exact moment, between two physics steps, then puts the true state back.
function blended(draw) {
  const k = Math.min(1, acc / STEP), real = run.cast.map(({ v, was: p }) => { const o = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, q: v.q }; if (!p || Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z) > 2) return o;
    v.x = p.x + (o.x - p.x) * k; v.y = p.y + (o.y - p.y) * k; v.z = p.z + (o.z - p.z) * k; v.yaw = p.yaw + Math.atan2(Math.sin(o.yaw - p.yaw), Math.cos(o.yaw - p.yaw)) * k;
    const d = o.q.reduce((n, a, i) => n + a * p.q[i], 0) < 0 ? -1 : 1, q = o.q.map((a, i) => p.q[i] * d * (1 - k) + a * k), l = Math.hypot(...q) || 1; v.q = q.map(a => a / l); return o; });
  try { draw(); } finally { run?.cast.forEach((c, i) => Object.assign(c.v, real[i])); }
}
const focus = { x: 0, y: 0, z: 0 };
function frame(dt, warm) {
  const r = run, p = r.me.v; for (const c of r.cast) c.model.update(c.v, dt); r.me.model.firstPerson?.(eyes());
  cams.update(dt || STEP, p, world, { calm: calm.matches, held: held(), eye: r.me.model.eye }); focus.x = p.x; focus.y = p.y; focus.z = p.z;
  r.view.update(p); r.fx.update(r.cast.map(c => c.v), dt, cam); world.update(cam, focus, dt); r.ground = p.y - world.ground(p.x, p.z);
  R.info.reset(); if (held()) pad.feed(world, p, [r.me.model.root], warm ? 1 : 2); R.render(world.scene, cam); t.draw = { tris: R.info.render.triangles, calls: R.info.render.calls };
  if (held()) { const u = t.input || { fwd: 0, right: 0, up: 0, turn: 0 }, g = r.ev.gates[r.ev.next], c = p.craft || {}; pad.screen({ mode: u.manual ? 'Manual' : 'Assisted', battery: p.energy, target: g ? `${Math.round(Math.hypot(g.x - p.x, g.z - p.z))} m to go` : '', height: Math.max(0, r.ground), speed: Math.hypot(p.vx, p.vy, p.vz), lift: c.T || 0, weight: (p.mass || c.m || 1.8) * world.cfg.g, lost: p.state === 'crashed' }); pad.render(dt || STEP, u, u.manual ? c.thr ?? 0 : null); }
}
function finish() {
  const r = run, res = r.ev.result; if (r.shown || !res || (r.after += 1 / 60) < 1.6) return; r.shown = true; const c = G.Career.record(r.def.id, res); if (res.medal) audio.beep(res.medal); r.over = c;
  ui.show('results', { def: r.def, result: res, newBest: c.newBest, unlocked: c.unlocked, next: G.Career.next()?.id });
}
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; if (!run || broken > 5) return;
  try {
    const on = ui.playing || ui.screen === 'results'; if (!on || document.hidden) return; t.frames.push(dt * 1000); if (t.frames.length > 1200) t.frames.shift();
    physics(dt); if (!run) return; blended(() => frame(dt));
    if (ui.playing) { const p = run.me.v, e = cam.matrixWorld.elements; ui.hud({ event: run.ev, height: run.ground, camYaw: Math.atan2(e[8], e[10]), input: t.input, stickPositions: held() ? pad.stickPositions() : null }); }
    audio.set({ vehicles: run.cast.map(c => c.v), player: run.me.v, camera: cam, world, event: run.ev }); if (run.ev.state === 'done') finish(); broken = 0;
  } catch (e) { fail(e); if (++broken > 5) ui.toast('The game hit a problem. Reload the page to continue.', 9000); }
}

ui.on('start', ({ def, vehicle }) => start(def, vehicle)); ui.on('restart', () => { if (!run) return; run.ev.restart(); begin(); audio.pause(false); });
ui.on('quit', () => { token++; drop(); audio.pause(true); }); ui.on('next', () => { token++; drop(); }); ui.on('pause', () => audio.pause(true)); ui.on('resume', () => { audio.pause(false); last = performance.now(); acc = 0; });
ui.on('camera', () => { if (run) ui.toast(cams.next(run.me.v.kind), 1200); }); ui.on('cut', () => run?.me.v.craft?.cutMotors?.()); ui.on('sound', k => audio.beep(k));
ui.on('setting', ({ key }) => { audio.volume(S.volume); audio.mute(S.muted); if (key === 'quality') size(); if (key === 'hints') setTimeout(() => pad?.layout(ui.bottom), 0); });
const wake = () => { audio.start(); audio.volume(S.volume); audio.mute(S.muted); if (ui.playing) audio.pause(false); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake);
document.addEventListener('visibilitychange', () => audio.pause(document.hidden || !ui.playing));
let drag = null; const cv = $('view'); cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch {} }); cv.addEventListener('pointermove', e => { if (drag && run) { cams.look(e.clientX - drag[0], e.clientY - drag[1]); drag = [e.clientX, e.clientY]; } }); cv.addEventListener('pointerup', () => drag = null); cv.addEventListener('pointercancel', () => drag = null);
cv.addEventListener('wheel', e => { if (cams) cams.state.zoom = Math.min(2.5, Math.max(.6, cams.state.zoom * Math.exp(e.deltaY * .001))); }, { passive: true });
ui.show('title'); requestAnimationFrame(loop);
})();
