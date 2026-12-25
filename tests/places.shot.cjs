// Screenshots of places: node tests/places.shot.cjs <out dir> <world> '<json list of views>'   (views: see places.html)
const path = require('path'), fs = require('fs'), http = require('http'), root = path.join(__dirname, '..'), nm = path.join(root, '../test/node_modules'), { chromium } = require(path.join(nm, 'playwright-core'));
const [, , out, world, list] = process.argv, MT = { html: 'text/html', js: 'text/javascript', png: 'image/png', jpg: 'image/jpeg' }, views = JSON.parse(fs.existsSync(list) ? fs.readFileSync(list) : list); fs.mkdirSync(out, { recursive: true });
const s = http.createServer((q, r) => { const u = q.url.split('?')[0], f = u.startsWith('/three/') ? path.join(nm, u) : path.join(root, u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MT[f.split('.').pop()] || 'application/octet-stream', 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('console', m => ['error', 'warning'].includes(m.type()) && !/404|ReadPixels/.test(m.text()) && console.log(m.type(), m.text().slice(0, 700))); p.on('pageerror', e => console.log('PAGEERR', e.message, e.stack?.slice(0, 400)));
  await p.goto(`http://127.0.0.1:${s.address().port}/tests/places.html?w=${world}`); await p.waitForFunction(() => window.ready, null, { timeout: 50000 });
  for (const v of views) { console.log(v.name, await p.evaluate(o => view(o), v)); await p.screenshot({ path: path.join(out, v.name + '.png') }); }
  await b.close(); s.close();
});
