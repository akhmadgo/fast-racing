// Shared by the places tests: pure scripts, real height data, event courses.
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..');
globalThis.G ??= {};
const load = f => { const p = path.join(ROOT, f); if (fs.existsSync(p)) vm.runInThisContext(fs.readFileSync(p, 'utf8'), { filename: f }); };
['js/util.js', 'js/worlds.js', 'js/ships.js', 'js/sites.js', 'js/robots.js', 'js/race.js', 'js/events.js', 'js/mining.js', 'js/factory.js', 'js/walker.js', 'js/missions.js'].forEach(load);
const readPng = f => G.unpng(fs.readFileSync(path.join(ROOT, f))), cache = {};
const world = async id => cache[id] ||= G.WORLDS[id] && fs.existsSync(path.join(ROOT, 'data', id, 'height.png')) || G.WORLDS[id]?.data === undefined && G.WORLDS[id] ? await G.worldData(id, readPng) : null;
// centrelines of every course in a world, as points about 4 m apart
const courses = (id, data) => (G.EVENTS || []).filter(e => e.world === id).map(e => { let p = [], nl = 1e9; try { const ev = G.makeEvent(e, { data, env: { ...G.WORLDS[id] }, seed: 1 }); nl = (ev.line || []).length - 1; p = [...(ev.line || []), ...(ev.gates || []).map(g => [g.x, g.z]), [ev.player.x, ev.player.z]]; } catch (err) { p = e.points || []; }
  const o = []; p.forEach((q, i) => { o.push(q); const n = p[i + 1]; if (n) { const d = Math.hypot(n[0] - q[0], n[1] - q[1]); if (d < (i < nl ? 1200 : 0)) for (let t = 4; t < d; t += 4) o.push([q[0] + (n[0] - q[0]) * t / d, q[1] + (n[1] - q[1]) * t / d]); } }); return { id: e.id, pts: o }; });
module.exports = { ROOT, load, world, courses };
