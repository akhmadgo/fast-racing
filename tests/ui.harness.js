// Replaces js/main.js in the UI test: same wiring as the real game, with a painted ground and a time-driven event.
{ const root = document.getElementById('ui'), ui = G.makeUI(root), audio = G.makeAudio(), log = [], T = globalThis.__u = { ui, audio, log, ev: null, over: {}, input: null, auto: true };
for (const n of ['pickWorld', 'pickEvent', 'start', 'restart', 'next', 'quit', 'resume', 'pause', 'setting', 'camera', 'recover', 'cut', 'manual', 'sound']) ui.on(n, d => { log.push(n + (n === 'sound' ? ':' + d : '')); });
ui.on('sound', k => audio.beep(k)); addEventListener('pointerdown', () => audio.start()); addEventListener('keydown', () => audio.start());
const begin = def => { T.ev = G.fakeEvent(def); ui.show('play', { def }); paint(def); };
ui.on('start', async ({ def }) => { for (let i = 0; i <= 10; i++) { ui.show('loading', { def, progress: i / 10 }); await new Promise(r => setTimeout(r, T.slow || 25)); } if (!T.stay) begin(def); }); ui.on('restart', ({ def }) => begin(def));
async function paint(def) { const cv = document.getElementById('view'), c = await G.planetPicture(def.world); cv.width = c.width; cv.height = c.height; const x = cv.getContext('2d'); x.drawImage(c, 0, 0); x.fillStyle = '#e6542c'; const w = innerWidth, k = cv.width / w; x.fillRect(cv.width / 2 - 70 * k, cv.height * .56, 140 * k, 90 * k); }
let last = performance.now(); const f = () => { const n = performance.now(), dt = Math.min(.05, (n - last) / 1000); last = n; if (T.ev && ui.playing) { T.input = G.readInput(T.ev.def.vehicle); if (T.auto) T.ev.step(dt); Object.assign(T.ev, T.over); ui.hud({ event: T.ev, height: T.ev.player.y - 1, camYaw: T.ev.player.yaw, input: T.input, stickPositions: T.sticks }); } requestAnimationFrame(f); }; f();
ui.show('title'); }
