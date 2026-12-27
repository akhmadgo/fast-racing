// Takes the pictures of the front page, the menus and the README from the real game. Needs Chrome.
// node docs/shots.cjs [name,name...] [out dir]   Without names: all of them, into their places. With an out dir: only there, for trying.
// Each picture: the event, seconds to let the computer drive, whose car to look at, and where the camera stands from that car:
// [distance, angle (0 behind, 3.14 in front), height, height it looks at, opening angle, metres to look ahead of the car].
const { chromium } = require('playwright-core'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), names = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : null, dir = process.argv[3];
const S = process.env.MORE ? JSON.parse(process.env.MORE) : [
  { n: 'hero', to: 'data/site/hero.webp', ev: 'circuit-gp', t: 34, who: 'me', cam: [8.2, 2.62, .95, .75, 40, 1.5], size: [1920, 1080], q: .72 },
  { n: 'hero-tall', to: 'data/site/hero-tall.webp', ev: 'circuit-gp', t: 34, who: 'me', cam: [8.6, 2.75, 1.5, -.6, 52, 0], size: [860, 1500], q: .7 },
  { n: 'preview', to: 'data/site/preview.jpg', ev: 'circuit-gp', t: 34, who: 'me', cam: [8.2, 2.62, .95, .75, 40, 1.5], size: [1200, 630], q: .82 },
  { n: 'title', to: 'data/title.jpg', ev: 'circuit-gp', t: 34, who: 'me', cam: [8.2, 2.62, .95, .75, 40, 1.5], size: [1600, 900], q: .8 },
  { n: 'circuit', to: 'data/site/circuit.webp', ev: 'circuit-gp', t: 21, who: 'mira', cam: [10.5, 2.5, 2.6, .5, 46, 0], size: [1200, 800], q: .72, menu: 'data/circuit/menu.jpg' },
  { n: 'friends', to: 'data/site/friends.webp', ev: 'circuit-gp', t: 12, who: 'nadia', cam: [11, -2.4, 3.4, .4, 46, 0], size: [1200, 750], q: .7 },
  ...['mira', 'kesi', 'nadia', 'rafa', 'ilya'].map((k, i) => ({ n: k, to: `data/site/${k}.webp`, ev: 'circuit-gp', t: 26, who: k, cam: [6.6, 2.72, 1.25, .5, 40, 0], size: [480, 600], q: .74 })),
  { n: 'harbour', to: 'data/site/harbour.webp', ev: 'harbour-gp', t: 20, who: 'me', cam: [9, 2.6, 1.5, .7, 48, 0], size: [1200, 800], q: .72, menu: 'data/harbour/menu.jpg' },
  { n: 'alps', to: 'data/site/alps.webp', ev: 'alps-descent', t: 14, who: 'kesi', cam: [9, .7, 2.2, .9, 50, 4], size: [1200, 800], q: .72, menu: 'data/alps/menu.jpg' },
  { n: 'earth', to: 'data/site/earth.webp', ev: 'earth-buggy', t: 11, who: 'me', cam: [8, 2.5, 1.5, .8, 48, 0], size: [1200, 800], q: .72, menu: 'data/earth/menu.jpg' }
]; const LIST = S.filter(s => !names || names.includes(s.n)), mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => console.log('error', e.message));
  await p.addInitScript(() => localStorage.setItem('fastracing.settings', JSON.stringify({ muted: true, help: 'full', hints: false, quality: 'high' }))); await p.goto(`http://127.0.0.1:${srv.address().port}/play.html`); await p.waitForFunction(() => !!(window.__t && G.THREE));
  let on = null, at = 0; for (const s of LIST.sort((a, b) => a.ev === b.ev ? a.t - b.t : a.ev < b.ev ? -1 : 1)) try {
    if (on !== s.ev) { on = s.ev; at = 0; await p.evaluate(id => __t.ui.show('brief', { def: G.EVENTS.find(e => e.id === id) }), s.ev); await p.click('[data-a="go"]'); await p.waitForFunction(() => __t.ui.playing && __t.run, null, { timeout: 60000 }); await p.evaluate(() => __t.ui.show('pause', { def: __t.run.def })); }
    await p.setViewportSize({ width: s.size[0], height: s.size[1] }); await p.waitForTimeout(400);
    const url = await p.evaluate(([s, more]) => { const r = __t.run, ev = r.ev, W = __t.world, cam = __t.cam; for (let i = 0; i < more * 120; i++) { ev.step(1 / 120, ev.autopilot(s.pace || .85)); if (i % 2) for (const c of r.cast) c.model.update(c.v, 1 / 60); }
      const u = s.who === 'me' ? ev.units.find(q => q.player) : ev.units.find(q => (q.driver || q.id) === s.who) || ev.units[1], v = u.vehicle, [d, a, h, look, fov, ahead] = s.cam, Y = v.yaw + a, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), y = W.ground(v.x, v.z);
      cam.fov = fov; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.clearViewOffset?.(); cam.up.set(0, 1, 0); cam.position.set(v.x + Math.sin(Y) * d, 0, v.z + Math.cos(Y) * d); cam.position.y = Math.max(W.ground(cam.position.x, cam.position.z) + .35, y + h); cam.lookAt(v.x + fx * ahead, y + look, v.z + fz * ahead); cam.updateMatrixWorld(true);
      for (const c of r.cast) { c.model.root.visible = !c.ghost && !c.v.gone; c.model.firstPerson?.(false); } r.view.update(v); r.line?.update('off'); for (let i = 0; i < 6; i++) W.update(cam, { x: v.x, y: v.y, z: v.z }, 1 / 60); W.draw(cam); W.draw(cam);
      const cv = document.getElementById('view'), out = document.createElement('canvas'); out.width = s.size[0]; out.height = s.size[1]; const x = out.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, out.width, out.height); window.__out = out; return [out.toDataURL(s.to.endsWith('jpg') ? 'image/jpeg' : 'image/webp', s.q), out.toDataURL('image/jpeg', .8), `${u.name || 'player'} ${v.state} ${(v.speed * 3.6).toFixed(0)} km/h at ${u.s?.toFixed(0)} m; others ${ev.units.filter(q => q !== u).map(q => (q.s - u.s).toFixed(0)).join(' ')}`]; }, [s, s.t - at]); at = s.t;
    const put = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); return Math.round(fs.statSync(f).size / 1024) + ' KB'; };
    console.log(s.n, url[2], dir ? put(path.join(dir, s.n + '.jpg'), url[1]) : put(path.join(root, s.to), url[0]) + (s.menu ? ', menu ' + put(path.join(root, s.menu), url[1]) : ''));
  } catch (e) { console.log('FAIL', s.n, e.message.slice(0, 300)); }
  await b.close(); srv.close(); process.exit();
});
