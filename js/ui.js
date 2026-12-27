// Front end: menus, race display for the desert and the mountain, input. Vanilla DOM. See the end of the file for G.makeUI / G.readInput.
{ globalThis.G ??= {};
const IDS = ['circuit', 'harbour', 'castelmira', 'alps', 'earth'], paved = w => !!G.WORLDS?.[w]?.circuit;      // the tracks, in the order of the menu. paved: asphalt, with the single-seater display of js/racehud.js
const PHOTO = Object.fromEntries(IDS.map(i => [i, `data/${i}/menu.jpg`])); PHOTO.title = globalThis.matchMedia?.('(max-width:560px)')?.matches ? 'data/site/hero-tall.webp' : 'data/title.jpg';
const picOk = new Map(), picture = src => { let p = picOk.get(src); if (!p) picOk.set(src, p = new Promise(r => { const i = new Image(); i.onload = () => r(true); i.onerror = () => r(false); i.src = src; })); return p; };

// ---------- small helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, num = (v, d = 0) => Number.isFinite(+v) && v !== null && v !== '' ? +v : d;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), CAREER = () => G.Career || {};
const call = (f, ...a) => { try { return typeof f === 'function' ? f.apply(CAREER(), a) : undefined; } catch { return undefined; } };
const WORDS = {
  earth: { name: 'Glamis dunes', short: 'Buggies on real desert dunes', drive: 'Firm ground grips well. Deep sand slows you down, so stay on the pale, hard ground between the dunes.' },
  circuit: { name: 'Fallowmere', short: 'A fast circuit in the hills', drive: 'Asphalt grips well, so you can brake late and corner fast. Arrows on the road turn red where you should brake. Grass and gravel slow you down.' },
  harbour: { name: 'Port Velane', short: 'City streets at night, between walls', drive: 'City streets at night, with walls beside the road. Brake at the 100 board before the sharp corners. If you miss a corner, the blue road straight ahead gives you room to stop.' }
};
for (const [k, w] of Object.entries(G.WORLDS || {})) { if (w.words) WORDS[k] = { short: 'Buggies on snow and ice', ...w.words }; if (w.picture) PHOTO[k] = w.picture; }      // tracks that bring their own words and picture
const KIND = { race: 'Race', trial: 'Time trial', free: 'Free driving' };
const VEH = { quad: 'Quad bike', buggy: 'Desert buggy', formula: 'Single-seater' };
const world = id => ({ id, name: WORDS[id]?.name || id, ...(G.WORLDS?.[id] || {}) }), wname = id => WORDS[id]?.name || world(id).name || id, vname = k => G.VEHICLES?.[k]?.name || VEH[k] || k;
const isRoam = d => !d || !d.medals, eventsOf = w => (G.EVENTS || []).filter(e => e.world === w), byId = x => typeof x === 'string' ? (G.EVENTS || []).find(e => e.id === x) : x;
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const clock = (s, d = 1) => { if (!Number.isFinite(s)) return '–'; const k = 10 ** d, r = Math.floor(Math.max(0, s) * k + 1e-6) / k, m = Math.floor(r / 60); return m + ':' + (r - m * 60).toFixed(d).padStart(d ? 3 + d : 2, '0'); };
const value = (d, v) => G.formatValue && d.medals ? G.formatValue(d, v) : v == null || !Number.isFinite(+v) ? '–' : (d.unit || 's') === 's' ? clock(+v, 1) : dist(+v, 1);
const settings = { volume: .8, muted: false, units: 'kmh', quality: 'high', help: 'full', hints: true, coached: {}, name: '', color: '', netNote: false };
const SKEY = 'fastracing.settings'; try { Object.assign(settings, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch {}
const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {} };
G.settings = settings;
const mph = () => settings.units === 'mph', spd = v => Math.round(Math.abs(v) * (mph() ? 2.23694 : 3.6)), sunit = () => mph() ? 'mph' : 'km/h';
const dist = (m, d = 0) => mph() ? (m * 3.28084 >= 1000 ? (m / 1609.34).toFixed(1) + ' mi' : (m * 3.28084).toFixed(d && m < 30 ? 1 : 0) + ' ft') : m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m.toFixed(d) + ' m';
const best = d => { const b = call(CAREER().best, d.id); return b == null ? null : typeof b === 'object' ? b : { value: b, medal: medalFor(d, b) }; };
const medalFor = (d, v) => { const m = d.medals; if (G.medalFor) return G.medalFor(d, v); if (!m || v == null) return null; const up = m.gold > m.bronze; return ['gold', 'silver', 'bronze'].find(k => up ? v >= m[k] : v <= m[k]) || null; };
const MED = { gold: ['#f0c23c', '#8a6410'], silver: ['#d9dee3', '#6e7780'], bronze: ['#d18a55', '#7a4320'] };
const medal = (k, label) => { const c = MED[k]; return `<svg class="medal" viewBox="0 0 30 38" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${c ? `<path d="M7 0h7l3 13h-6zM23 0h-7l-3 13h6z" fill="${c[1]}"/><circle cx="15" cy="24" r="13" fill="${c[1]}"/><circle cx="15" cy="23.2" r="12.4" fill="${c[0]}"/><path d="M7 27a9 9 0 0 1 12-12" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/><circle cx="15" cy="23.2" r="6.4" fill="none" stroke="${c[1]}" stroke-opacity=".55" stroke-width="1.6"/>` : '<circle cx="15" cy="23.2" r="11.6" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.8" stroke-dasharray="4 4"/>'}</svg>`; };
const kb = (t, o) => `<kbd${o ? ' class="o"' : ''}>${esc(t)}</kbd>`;

// Small weather pictures, one line weight, drawn in the colour of the text.
const RAY = '<path d="M12 2v2.4M12 19.6V22M2 12h2.4M19.6 12H22M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7"/>', CLD = (y = 0) => `<path d="M7 ${18 + y}a4.2 4.2 0 0 1-.4-8.4 5.6 5.6 0 0 1 10.8-1.2A4.8 4.8 0 0 1 17 ${18 + y}z"/>`;
const SKY = { sun: '<circle cx="12" cy="12" r="4.4"/>' + RAY, cloudsun: '<circle cx="8.6" cy="8" r="3.2"/><path d="M8.6 1.6v1.6M2.2 8h1.6M4 3.4l1.2 1.2M13.2 3.4L12 4.6"/><path d="M9 20.5a3.6 3.6 0 0 1-.3-7.2 4.8 4.8 0 0 1 9.2-1A4.1 4.1 0 0 1 17.6 20.5z"/>', cloud: CLD(), rain: CLD(-3.5) + '<path d="M8 17.5l-1.2 4M12.4 17.5l-1.2 4M16.8 17.5l-1.2 4"/>', cloudrain: CLD(-3.5) + '<path d="M9.5 17.5l-1 3.4M15 17.5l-1 3.4"/>', snow: CLD(-3.5) + '<path d="M8 18v.1M12 20.5v.1M16 18v.1M10 22v.1M14 23v.1" stroke-width="2.6"/>', moon: '<path d="M20 14.2A8.4 8.4 0 0 1 9.8 4 8.4 8.4 0 1 0 20 14.2z"/>', mist: '<path d="M3 7.5h12M18.5 7.5H21M5 12h16M3 16.5h9M15.5 16.5H21"/>', evening: '<path d="M2 18h20M6.6 14.5a5.5 5.5 0 0 1 10.8 0M12 4v2.4M4.6 7.6l1.7 1.6M19.4 7.6l-1.7 1.6M6 21.5h12"/>', wind: '<path d="M3 9h11a2.8 2.8 0 1 0-2.7-3.6M3 13.5h15.5a2.7 2.7 0 1 1-2.6 3.4M3 18h8"/>' };
G.weatherIcon = k => `<svg class="wxi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SKY[k] || SKY.sun}</svg>`;
// The weather in one short line, for the start card and the start lights. w: a row of js/weather.js or the plan of a race.
const skyLine = w => w?.line ? `<p class="sky">${G.weatherIcon(w.icon)}<span>${esc(w.line)}</span></p>` : '';

// Side views. Wheels drawn at the axle; one light from upper left.
const wheel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#231a15"/><circle cx="${x}" cy="${y}" r="${r * .93}" fill="none" stroke="#5a4b41" stroke-width="${r * .16}" stroke-dasharray="${r * .2} ${r * .13}"/><circle cx="${x}" cy="${y}" r="${r * .55}" fill="#a9a39b"/><circle cx="${x}" cy="${y}" r="${r * .42}" fill="#5e5852"/>${[0, 60, 120].map(a => `<path d="M${x - r * .5} ${y}h${r}" stroke="#c9c3ba" stroke-width="${r * .1}" transform="rotate(${a} ${x} ${y})"/>`).join('')}<circle cx="${x}" cy="${y}" r="${r * .15}" fill="#e8e2d8"/>`;
const SIDE = {
  quad: `<g transform="translate(0 6)"><path d="M92 128L150 96H226L268 130" stroke="#4d4640" stroke-width="9" fill="none"/><path d="M84 92q30-26 76-18l22 12h40l30-14q34 0 48 28l-34 2-22-12-24 16h-66l-24-16q-24 0-42 18z" fill="#e6542c"/><path d="M84 92q30-26 76-18l8 4q-40-2-66 16z" fill="#ff8a5e"/><path d="M116 72q24-10 78-2l-4 12h-66z" fill="#2c2622"/><path d="M226 84l10-34 14-6" stroke="#4d4640" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="152" y="98" width="62" height="24" rx="4" fill="#3a332e"/><path d="M158 104h50M158 111h50" stroke="#6b625a" stroke-width="2"/><g><path d="M158 72l26 4 20 34 16 2v8h-26l-24-28-22 2z" fill="#d8d3c8"/><path d="M146 70q-4-34 18-48l22 4 8 26-12 24z" fill="#efeae0"/><path d="M170 30l36 24 30-4 2 9-34 7-36-22z" fill="#d8d3c8"/><rect x="138" y="24" width="18" height="38" rx="5" fill="#b9b2a5"/><circle cx="180" cy="9" r="17" fill="#efeae0"/><path d="M182-2q16 2 15 14l-13 6q-9-10-2-20z" fill="#31424d"/></g>${wheel(92, 128, 34)}${wheel(268, 128, 34)}</g>`,
  buggy: `<g transform="translate(0 4)"><path d="M70 112L300 112" stroke="#3a332e" stroke-width="13"/><path d="M58 98q6-20 40-24l54-2 24 30h64l22-24 62 12q18 6 16 22l-20 8H66q-12-6-8-22z" fill="#e6542c"/><path d="M58 98q6-20 40-24l54-2 6 8-54 2q-30 2-40 18z" fill="#ff8a5e"/><path d="M262 78l62 12q10 4 14 12l-84-12z" fill="#ff8a5e"/><path d="M96 74L142 18H208L262 78M142 18L176 102M208 18L176 102M142 18L100 100" stroke="#d9d4ca" stroke-width="7" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M154 100l-8-42q12-8 20 2l10 30h24v10z" fill="#2c2622"/><path d="M160 90q-6-30 8-38l16 2 8 22 22 2v7l-28 1-4 12z" fill="#efeae0"/><circle cx="180" cy="42" r="15" fill="#efeae0"/><path d="M183 32q14 2 12 13l-11 5q-8-9-1-18z" fill="#31424d"/><path d="M88 74l-6-40M76 34h12" stroke="#d9d4ca" stroke-width="3"/><rect x="58" y="80" width="46" height="18" rx="3" fill="#3a332e"/><path d="M276 124l-16-34M92 124l24-34" stroke="#c9c3ba" stroke-width="6"/>${wheel(88, 122, 38)}${wheel(284, 126, 34)}</g>`,
  formula: `<g transform="translate(0 6)"><path d="M30 136h70l18 6h128l66-4v-6H30z" fill="#231a15"/><path d="M30 126h46v10H30z" fill="#e6542c"/><path d="M52 126q60-18 96-24l22-8 12-26q14-10 24 2l64 24 40 6v32H118q-20-6-66-6z" fill="#e6542c"/><path d="M52 126q60-18 96-24l22-8-4 10q-60 8-114 22z" fill="#ff8a5e"/><path d="M176 134q4-30 34-32h58l10 32z" fill="#b93d1c"/><path d="M150 100q10-14 34-16M184 84v14" stroke="#231a15" stroke-width="5" fill="none"/><circle cx="172" cy="86" r="11" fill="#efeae0"/><path d="M164 80h14v7h-16z" fill="#31424d"/><path d="M290 62h32v34h-32z" fill="#e6542c"/><path d="M290 62h32v6h-32zM300 96h8v30h-8z" fill="#231a15"/>${wheel(100, 124, 25)}${wheel(272, 124, 25)}</g>`
};
const veh = (k, cls = 'veh') => `<svg class="${cls}" viewBox="20 -20 320 190" aria-hidden="true">${SIDE[k] || SIDE.quad}</svg>`;

function track(d) {
  let p = d && d.points; if (!Array.isArray(p) || !p.length) return '';
  p = p.map(q => Array.isArray(q) ? [q[0], q[q.length > 2 ? 2 : 1]] : [q.x, q.z]).filter(q => Number.isFinite(q[0]) && Number.isFinite(q[1])); if (!p.length) return '';
  const xs = p.map(q => q[0]), zs = p.map(q => q[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0 || 1, h = Math.max(...zs) - z0 || 1, k = Math.min(300 / w, 150 / h), P = p.map(q => [(20 + (300 - w * k) / 2 + (q[0] - x0) * k), (20 + (150 - h * k) / 2 + (q[1] - z0) * k)]), loop = num(d.laps, 1) > 1 || d.closed;
  const n = P.length, at = i => loop ? P[(i + n) % n] : P[clamp(i, 0, n - 1)]; let s = `M${P[0].map(v => v.toFixed(1))}`;
  for (let i = 0; i < (loop ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2); s += `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(v => v.toFixed(1))}`; }
  return `<svg class="map" viewBox="0 0 340 190" role="img" aria-label="Map of the route"><path class="ln" d="${s}"/>${(n > 6 ? loop ? [] : [P[n - 1]] : P.slice(1)).map(q => `<circle class="gt" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="4.5"/>`).join('')}<circle class="st" cx="${P[0][0].toFixed(1)}" cy="${P[0][1].toFixed(1)}" r="8"/></svg>`;
}
const rivalsOf = d => Array.isArray(d?.rivals) ? d.rivals.length : num(d?.rivals);
const sub = d => [KIND[d.kind] || d.kind, vname(d.vehicle), num(d.laps) > 1 ? d.laps + ' laps' : '', rivalsOf(d) ? rivalsOf(d) + (rivalsOf(d) === 1 ? ' rival' : ' rivals') : ''].filter(Boolean).join(', ');
const targets = d => isRoam(d) ? '' : `<dl class="targets" aria-label="Medal targets">${['gold', 'silver', 'bronze'].map(k => `<div>${medal(k)}<dt>${k[0].toUpperCase() + k.slice(1)}</dt><dd class="num">${value(d, d.medals[k])}</dd></div>`).join('')}</dl>`;
// The race the title offers: the first one without a medal, single-seaters first. Then the first race again.
const nextUp = w => { const l = (w ? eventsOf(w) : IDS.flatMap(eventsOf)).filter(d => !isRoam(d)), n = l.filter(d => d.kind === 'race').sort((a, b) => (b.vehicle === 'formula') - (a.vehicle === 'formula')); return n.find(d => !best(d)?.medal) || l.find(d => !best(d)?.medal) || n.find(d => best(d)?.medal !== 'gold') || (w ? null : n[0]); };
const count = w => { const l = eventsOf(w).filter(d => !isRoam(d)); return [l.filter(d => best(d)?.medal).length, l.length]; };

// ---------- controls: words, keys, hints ----------
const HELP = {
  ground: [['W', 'Go'], ['S', 'Brake, then reverse'], ['A D', 'Steer'], ['Space', 'Handbrake'], ['Q E', 'Lean'], ['R', 'Back on wheels'], ['C', 'Camera'], ['Esc', 'Pause'], ['H', 'Hide this']],
  formula: [['W', 'Go'], ['S', 'Brake'], ['A D', 'Steer'], ['Shift', 'Boost'], ['R', 'Recover'], ['C', 'Camera'], ['Esc', 'Pause'], ['H', 'Hide this']]
};
const hintBar = k => (HELP[k] || HELP.ground).map(([a, b]) => `<span>${a.split(' ').map(q => kb(q)).join('')}${b}</span>`).join('');
const cap = (k, t, at, o) => `<div class="cap${o ? ' opt' : ''}" style="grid-area:${at}"><b>${k}</b><span>${t}</span></div>`;
function keysFor(kind, circuit) {
  const row = l => `<ul class="more">${l.map(([a, b]) => `<li>${a.split(' ').map(q => kb(q)).join('')}<span>${b}</span></li>`).join('')}</ul>`;
  if (document.documentElement.classList.contains('touch')) return `<div class="keys"><h2>The buttons on the screen</h2><ul class="tbtn">${[['Steer', 'left thumb: slide sideways'], ['Go', 'hold it to drive'], ['Brake', kind === 'formula' ? 'hold it before a bend' : 'slow down, then reverse'], ...(kind === 'formula' ? [['Boost', 'more power on a straight'], ['Recover', 'back to the track after a crash'], ['Pit stop', 'new tyres after this lap']] : [['Slide', 'handbrake'], [circuit ? 'Recover' : 'Flip up', 'back on your wheels']])].map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul></div>`;
  if (kind === 'formula') return `<div class="keys"><h2>Hold a key to drive. The gears change by themselves.</h2><div class="kb"><div class="cluster">${cap('W', 'Go', '1/2')}${cap('A', 'Steer left', '2/1')}${cap('S', 'Brake', '2/2')}${cap('D', 'Steer right', '2/3')}</div><div class="cluster">${cap('Shift', 'Boost: extra power on a straight', '1/1/2/3')}</div></div>${row([['R', 'get going again after a crash'], ['B', 'pit stop'], ['T', 'choose tyres'], ['C', 'change camera'], ['Esc', 'pause'], ['↑ ↓ ← →', 'also drive']])}</div>`;
  return `<div class="keys"><h2>Hold a key to drive. Your left hand rests on these.</h2><div class="kb"><div class="cluster" style="flex:1 1 320px;max-width:390px;grid-template-columns:repeat(3,minmax(0,1fr))">${cap('Q', 'Lean back', '1/1', 1)}${cap('W', 'Go', '1/2')}${cap('E', 'Lean forward', '1/3', 1)}${cap('A', 'Steer left', '2/1')}${cap('S', 'Brake, reverse', '2/2')}${cap('D', 'Steer right', '2/3')}<div class="cap opt space" style="grid-area:3/1/4/4"><b>Space</b><span>Handbrake</span></div></div></div>${row([['R', 'back on your wheels'], ['C', 'change camera'], ['Esc', 'pause'], ['↑ ↓ ← →', 'also drive']])}</div>`;
}

// ---------- input ----------
const keys = Object.create(null), axes = { steer: 0, gas: 0, brake: 0, lean: 0 }, tch = { steer: 0, gas: 0, brake: 0, hb: false, boost: 0 };
const DRIVE = new Set(['ShiftLeft', 'ShiftRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
let tIn = 0, flip1 = false, padWas = [], bus = () => {}, padSeen = false;
const dropKeys = () => { for (const k in keys) delete keys[k]; Object.assign(tch, { steer: 0, gas: 0, brake: 0, hb: false, boost: 0 }); document.querySelectorAll('.pad.on').forEach(e => e.classList.remove('on')); };
const gamepad = () => { if (!padSeen) return null; try { return [...(navigator.getGamepads?.() || [])].find(p => p && p.connected && p.mapping === 'standard') || null; } catch { return null; } };
const dz = v => Math.abs(v) < .13 ? 0 : (v - Math.sign(v) * .13) / .87;
G.readInput = kind => {
  const now = performance.now(), dt = clamp((now - tIn) / 1000, 0, .1); tIn = now;
  const k = (...c) => c.some(q => keys[q]) ? 1 : 0, p = gamepad(), B = i => p?.buttons[i]?.value || 0, X = i => p ? dz(p.axes[i] || 0) : 0;
  const go = (n, to, up, down) => { const v = axes[n], r = (Math.abs(to) > Math.abs(v) && to * v >= 0 ? up : down) * dt; return axes[n] = Math.abs(to - v) <= r ? to : v + Math.sign(to - v) * r; };
  if (p) { const e = (i, n) => { const d = B(i) > .5; if (d && !padWas[i]) bus(n); padWas[i] = d; }; e(9, 'pause'); e(3, 'camera'); e(2, 'recover'); }
  const rec = flip1; flip1 = false;
  const st = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), F = kind === 'formula';      // the single-seater shapes key presses itself (js/formula.js): smoothing them here as well felt like lag
  // A key turns the wheel quickly for the first third, so that the vehicle answers at once, and then slowly, so that a tap stays small.
  return { gas: clamp(go('gas', k('KeyW', 'ArrowUp'), F ? 20 : 5, F ? 30 : 9) + tch.gas + B(7), 0, 1), brake: clamp(go('brake', k('KeyS', 'ArrowDown'), F ? 20 : 6, F ? 30 : 12) + tch.brake + B(6), 0, 1),
    steer: clamp(go('steer', st, F ? 30 : Math.abs(axes.steer) < .35 ? 8 : 3.2, F ? 30 : 6) + tch.steer + X(0), -1, 1), handbrake: !!(keys.Space || tch.hb || B(0) > .5), lean: clamp(go('lean', k('KeyE') - k('KeyQ'), 4, 6) - X(3), -1, 1), boost: !!(k('ShiftLeft', 'ShiftRight', 'Enter') || tch.boost || B(1) > .5 || B(5) > .5), recover: rec };
};
G.readInput.clear = () => { dropKeys(); flip1 = false; for (const a in axes) axes[a] = 0; };

// ---------- the interface ----------
G.makeUI = root => {
  const H = {}, html = document.documentElement, $ = s => root.querySelector(s); let cur = null, props = {}, back = [], hud = null, picked = 'circuit', scr, sceneW = null, playing = false, ride = null;
  const emit = (n, d) => { for (const f of H[n] || []) try { f(d); } catch (e) { console.error(e); } }, on = (n, f) => { (H[n] ||= []).push(f); return ui; };
  const snd = k => emit('sound', k);
  root.innerHTML = '<div class="scene"></div><div class="tags" aria-hidden="true"></div><div class="layer"></div><div class="toasts" role="status"></div>'; const scene = $('.scene'), layer = $('.layer');
  if (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches) html.classList.add('touch');
  addEventListener('touchstart', () => { if (!html.classList.contains('touch')) { html.classList.add('touch'); if (cur === 'brief') show('brief', props); } }, { passive: true, capture: true });

  let sceneJob = 0;
  function backdrop(w, visible = true) {                       // the picture behind the menus; the next one fades in over it once it has loaded
    scene.hidden = !visible; if (!visible) { sceneW = null; return; } html.dataset.world = w; if (sceneW === w) return; sceneW = w; scene.dataset.ready = ''; const job = ++sceneJob, src = PHOTO[w] || PHOTO.circuit;
    picture(src).then(ok => { if (job !== sceneJob) return; if (ok) { const v = new Image(); v.alt = ''; v.src = src; scene.append(v); v.offsetWidth; v.classList.add('on'); setTimeout(() => { while (scene.children.length > 1 && scene.lastChild === v) scene.firstChild.remove(); }, 520); } scene.dataset.ready = w; });
  }
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => hud?.size(), 250); });

  const topbar = (label, right = '') => `<header class="top"><button class="back" data-a="back">${kb('Esc', 1)}<span>${label}</span></button><div class="r">${right}</div></header>`;
  const wmap = { title: () => 'title', tracks: () => 'title', trials: () => 'title', garage: () => 'title', sources: () => 'title', events: p => p.world || picked, brief: p => p.def.world, loading: p => p.def?.world || p.world || picked };

  // A list of events with a preview of the one under the pointer or the focus: one track, or all time trials.
  function listing({ title, text, list: l, next: n = null, where, back: name }) {
    const row = d => { const roam = isRoam(d), b = best(d); return `<li><button class="ev${d === n ? ' nextup' : ''}" ${d === n ? 'data-f' : ''} data-a="brief:${esc(d.id)}" data-e="${esc(d.id)}">${veh(d.vehicle || 'buggy')}<b>${esc(d.name)}</b><span class="sub">${where ? esc(wname(d.world)) + ', ' + esc(vname(d.vehicle).toLowerCase()) : roam ? 'No clock. Take the buggy or the quad bike' : esc(sub(d))}</span><span class="got">${roam ? '' : `<span class="num">${b && b.value != null ? 'Best ' + value(d, b.value) : 'Not done yet'}</span>${medal(b?.medal, b?.medal ? b.medal + ' medal' : 'No medal')}`}</span></button></li>`; };
    return { cls: 'events', h: `${topbar(name)}<div class="body"><div class="head"><h1 tabindex="-1">${esc(title)}</h1><p>${esc(text)}</p></div><ul>${l.map(row).join('') || '<li>No events here yet.</li>'}</ul><div class="prev" aria-live="off"></div></div>`,
      after() { const pv = scr.querySelector('.prev'), put = d => { if (d) pv.innerHTML = `<h2>${esc(d.name)}</h2>${track(d) || veh(d.vehicle || 'buggy', 'map')}<p>${esc(d.brief)}</p>${targets(d)}`; }; put(n || l[0]); scr.querySelectorAll('.ev').forEach(e => { const f = () => put(byId(e.dataset.e)); e.onfocus = f; e.onpointerenter = f; }); } };
  }
  const S = {
    title() {
      const d = nextUp(), first = !IDS.some(w => count(w)[0]), b = best(d);
      return { cls: 'title', h: `<header class="top"><div class="r"><button data-a="nav:garage">Cars</button><button data-a="nav:sources">Real numbers</button></div></header>
      <div class="copy"><h1 tabindex="-1"><img src="assets/brand/logo-stack.svg" width="689" height="330" alt="Fast Racing"></h1><i class="kerb"></i>
      <button class="race" data-f data-a="brief:${esc(d.id)}"><b>Race</b><span>${first ? `${esc(wname(d.world))}, two laps against five rivals. Start here` : `${esc(d.name)}${b?.value != null ? `. Your best: ${value(d, b.value)}` : ''}`}</span></button>
      <nav class="menu"><button data-a="nav:tracks">Tracks</button><button data-a="nav:trials">Time trials</button>${G.Net ? '<button data-a="nhost">Race friends</button>' : ''}<button data-a="nav:settings">Settings</button></nav></div>` };
    },
    tracks() {
      return { cls: 'tracks', h: `${topbar('Title')}<div class="body"><h1 tabindex="-1">Choose a track</h1><div class="grid">${IDS.map(i => { const [a, n] = count(i), l = eventsOf(i); return `<button class="trk" id="trk-${i}" data-a="world:${i}" ${i === picked ? 'data-f' : ''}><img src="${PHOTO[i]}" alt="" loading="eager"><span class="tx"><b>${esc(wname(i))}</b><span>${esc(WORDS[i]?.short || '')}</span><small>${l.length} events, ${a ? `${a} of ${n} medals` : 'no medals yet'}</small></span></button>`; }).join('')}</div></div>` };
    },
    trials() { return listing({ title: 'Time trials', text: 'You alone against the clock. On the single-seater tracks your best lap comes back as a see-through car.', list: IDS.flatMap(eventsOf).filter(d => d.kind === 'trial'), where: true, back: 'Title' }); },
    events(p) { picked = p.world || picked; return listing({ title: wname(picked), text: world(picked).blurb || '', list: eventsOf(picked), next: nextUp(picked), back: 'Tracks' }); },
    brief(p) {
      const d = p.def = byId(p.def || p.id), b = best(d), wx = G.Weather && d.kind === 'race' ? G.Weather.find(d.world, G.Weather.peek(d)) : null, say = wx && !wx.standard, roam = isRoam(d), k = p.vehicle ||= d.vehicle || 'buggy', cars = d.vehicles || ['buggy', 'quad'];
      return { cls: 'brief', h: `${topbar(wname(d.world))}<div class="body"><div>${roam ? '' : track(d)}<h1 tabindex="-1">${esc(d.name)}</h1><p class="goal">${esc(d.brief)}</p>${say ? skyLine(wx) : ''}<p class="bits">${roam ? '' : esc(sub(d)) + '. '}${say && paved(d.world) ? '' : esc(WORDS[d.world]?.drive || '')}${b?.value != null ? ` Your best is ${value(d, b.value)}.` : ''}</p>${['harbour', 'castelmira'].includes(d.world) && settings.help !== 'full' ? '<p class="tip">The walls here are close. We recommend Beginner help for this track. <button data-a="set:help:full" id="tiphelp">Turn it on</button></p>' : ''}${roam ? `<h2 style="margin-top:22px">Your car</h2><div class="tabs cars">${cars.map(i => `<button data-a="ride:${i}" id="ride-${i}" aria-pressed="${i === k}">${veh(i)}${esc(vname(i))}</button>`).join('')}</div>` : targets(d)}<div class="acts go"><button class="main" data-f data-a="go">Start${paved(d.world) && d.kind === 'race' ? ' the race' : ''}</button>${paved(d.world) && d.kind === 'race' ? '<button class="q2" data-a="go:quali"><b>Qualify first</b><span>Two laps. The best one decides your starting place</span></button>' : ''}</div></div>${keysFor(k, paved(d.world))}</div>` };
    },
    loading(p) {
      const d = byId(p.def), id = d?.world || p.world || picked, w = world(id);
      return { cls: 'loading', h: `<div class="copy"><h1 tabindex="-1">${d ? esc(d.name) : esc(wname(id))}</h1><p>${esc(WORDS[id]?.drive || w.blurb || '')}</p><div class="prog" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100"><i></i></div><div class="row"><span class="lt"></span><span class="lp num"></span></div></div>`, after: () => progress(p) };
    },
    pause(p) {
      return { cls: 'over pause', over: true, h: `<div class="body"><h1 tabindex="-1">${p.def?.online ? 'The race goes on' : 'Paused'}</h1>${p.def?.online ? '<p class="live">Your friends are still driving. Your car rolls to a stop until you carry on.</p>' : ''}<div class="acts"><button class="main" data-f data-a="resume">Carry on ${kb('Esc', 1)}</button>${p.def?.online || isRoam(byId(p.def)) ? '' : '<button data-a="restart">Start this event again</button>'}<button data-a="nav:keys">Show the controls</button><button data-a="nav:settings">Settings</button><button data-a="${p.def?.online ? 'nleave' : 'quit'}">${p.def?.online ? 'Leave the race' : 'Leave the event'}</button></div></div>` };
    },
    keys(p) { const d = byId(p.def || props.def) || {}; return { cls: 'over brief', over: true, h: `${topbar('Back')}<div class="body" style="grid-template-columns:minmax(0,1fr)"><div>${keysFor(p.kind || hud?.kind || d.vehicle)}</div></div>` }; },
    results(p) {
      const d = p.def = byId(p.def), r = p.result || {}, m = r.medal, b = best(d), nx = p.next = (paved(d.world) ? [after(d), byId(p.next)] : [byId(p.next), after(d)]).find(q => q && q.id !== d.id) || null;
      const up = d.medals && d.medals.gold > d.medals.bronze, ladder = ['bronze', 'silver', 'gold'], goal = d.medals && ladder[ladder.indexOf(m) + 1], gap = goal && r.value != null ? Math.abs(r.value - d.medals[goal]) : null, had = r.value != null;
      const plc = d.unit === 'place'; const head = m ? `${m[0].toUpperCase() + m.slice(1)} medal` : had ? 'No medal this time' : 'Not finished', why = p.why || r.why;
      const t = Array.isArray(r.table) ? r.table : [], me = q => q.player || q.you || q.isPlayer || /^you$/i.test(q.name);
      const again = !m, nb = nx ? `<button class="${again ? '' : 'main'}" ${again ? '' : 'data-f'} data-a="next">Next event: ${esc(nx.name)}</button>` : '';
      const ag = `<button class="${again || !nx ? 'main' : ''}" ${again || !nx ? 'data-f' : ''} data-a="restart">Try again</button>`;
      return { cls: 'over results', over: true, h: `<div class="body"><div class="head">${medal(m)}<h1 tabindex="-1">${head}</h1><p>${had ? goal ? plc ? `Finish ${value(d, d.medals[goal])} for ${goal}.` : `You need ${(d.unit || 's') === 's' ? gap.toFixed(1) + ' s ' + (up ? 'more' : 'less') : dist(gap, 1) + (up ? ' more' : ' closer')} for ${goal}.` : 'That is the top medal for this event.' : esc(why || 'You did not reach the finish.')}</p></div>
      <div><dl class="facts">${r.place && (plc || t.length > 1) ? `<div><dd>${ord(r.place)}</dd><dt>place, of ${Math.max(t.length, rivalsOf(d) + 1)}</dt></div>` : ''}${had && !plc ? `<div><dd class="num">${value(d, r.value)}</dd><dt>${(d.unit || 's') === 's' ? 'your time' : 'your result'}${p.newBest ? ', new best' : ''}</dt></div>` : ''}${r.sectors?.length === 3 ? r.sectors.map((q, i) => `<div><dd class="num">${q.toFixed(2)}</dd><dt>part ${i + 1}${r.sectorDiff?.[i] != null ? `, ${Math.abs(r.sectorDiff[i]).toFixed(2)} s ${r.sectorDiff[i] <= 0 ? 'faster' : 'slower'} than your best` : ''}</dt></div>`).join('') : ''}${had && (d.unit || 's') !== 's' && r.time ? `<div><dd class="num">${clock(r.time)}</dd><dt>${plc ? 'your time' + (p.newBest ? ', new best' : '') : 'time taken'}</dt></div>` : ''}${!p.newBest && b?.value != null ? `<div><dd class="num">${value(d, b.value)}</dd><dt>your best</dt></div>` : ''}</dl></div>
      ${r.phase === 'race' && G.raceTable ? `${raceNote(r)}${G.raceTable(t, d.laps, { esc, clock, css })}` : t.length > 1 ? `<table class="table"><tbody>${t.map((q, i) => `<tr class="${me(q) ? 'me' : ''}"><td>${q.place || i + 1}</td><td>${q.color != null && !me(q) ? `<i class="dot" style="background:${css(q.color)}"></i>` : ''}${esc(me(q) ? 'You' : q.name)}</td><td>${q.time != null ? (q.projected ? 'about ' : '') + clock(+q.time) : 'not finished'}</td></tr>`).join('')}</tbody></table>` : `<div>${targets(d)}</div>`}
      <div class="acts">${again ? ag + nb : nb + ag}<button data-a="list">All ${esc(wname(d.world))} events</button></div></div>` };
    },
    settings() {
      const seg = (k, o) => `<div class="seg" role="group" aria-labelledby="l-${k}">${o.map(([v, t]) => `<button data-a="set:${k}:${v}" id="s-${k}-${v}" aria-pressed="${settings[k] === v}">${t}</button>`).join('')}</div>`;
      return { cls: 'doc ' + (playing ? 'over sheet' : 'sheet'), over: playing, h: `${topbar('Back')}<div class="body"><h1 tabindex="-1">Settings</h1><div class="set">
      <div><label for="vol">Sound volume<small><span id="volt"></span></small></label><input id="vol" type="range" min="0" max="100" step="5" value="${settings.muted ? 0 : Math.round(settings.volume * 100)}"></div>
      <div><span class="lab" id="l-units">Speed and distance</span>${seg('units', [['kmh', 'km/h, metres'], ['mph', 'mph, feet']])}</div>
      <div><span class="lab" id="l-quality">Graphics<small>Choose a lower setting if the picture stutters</small></span>${seg('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}</div>
      <div><span class="lab" id="l-help">Help in the single-seater<small>Beginner: a coloured line shows the way and where to brake, the car helps you to stay on the road, to brake and not to spin, and it waits for the start lights. Normal: the braking points, and wheels that do not spin or lock. None: you are on your own. With Normal the rivals in every race suit their pace to yours, with None they are at their fastest. Gears always change by themselves</small></span>${seg('help', [['full', 'Beginner'], ['some', 'Normal'], ['off', 'None']])}</div>
      <div><span class="lab" id="l-hints">Key hints along the bottom</span>${seg('hints', [[true, 'Show'], [false, 'Hide']])}</div>
      ${playing ? '' : '<div class="rs"><span class="lab">Saved progress<small>Best results and medals on this device</small></span><button data-a="wipe" id="wipe">Reset progress</button></div>'}</div></div>`, after: volText };
    },
    garage(p) {
      const k = p.kind || 'formula', v = G.VEHICLES?.[k] || {}, l = ['formula', 'buggy', 'quad'].filter(i => G.VEHICLES?.[i]);
      return { cls: 'doc sheet', h: `${topbar('Back')}<div class="body"><h1 tabindex="-1">Cars</h1><div class="tabs">${l.map(i => `<button data-a="car:${i}" id="car-${i}" aria-pressed="${i === k}" ${i === k ? 'data-f' : ''}>${esc(vname(i))}</button>`).join('')}</div><div class="gar"><div><div class="view3">${veh(k, 'pic')}</div><p>${esc(v.blurb)}</p></div><table><tbody>${v.mass && !(v.specs || []).some(q => /^mass/i.test(q[0])) ? `<tr><td>Mass</td><td>${num(v.mass).toLocaleString('en')} kg</td></tr>` : ''}${(v.specs || []).map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div></div>`, after() { render3(k, scr.querySelector('.view3')); } };
    },
    sources() {
      const sec = (n, o) => `<section><h2>${esc(n)}</h2><div><h3>${o.measured === false ? 'Published, ground shape is modelled' : 'Measured or published'}</h3><ul>${(o.sources || []).map(s => `<li>${s.url ? `<a href="${esc(/^https?:/.test(s.url) ? s.url : '#')}" target="_blank" rel="noopener">${esc(s.label || s.url)}</a>` : esc(s.label || s)}</li>`).join('') || '<li>None listed</li>'}</ul></div><div>${[['Estimated', (o.estimates || []).filter(q => !FIC.test(q))], ['Fiction', [...(o.fiction || []), ...(o.estimates || []).filter(q => FIC.test(q))]]].filter(q => q[1].length || q[0] === 'Estimated' && !o.fiction).map(([t, l]) => `<h3>${t}</h3><ul>${l.map(s => `<li>${esc(s)}</li>`).join('') || '<li>None listed</li>'}</ul>`).join('')}</div></section>`, FIC = /\bfiction\b|made up|invented/i;
      return { cls: 'doc sheet src', h: `${topbar('Back')}<div class="body"><h1 tabindex="-1">Real numbers and estimates</h1><p style="max-width:66ch;margin:10px 0 20px">Everything measured or published has its source here. Everything we had to estimate or make up is listed beside it. Engines, motors, tyres and wind are synthesized. Crashes, gravel, the crowd, birds and the wheel gun are recordings that their makers gave to everyone (CC0).</p>${IDS.map(i => sec(wname(i), G.WORLDS[i])).join('')}${Object.keys(G.VEHICLES || {}).map(i => sec(vname(i), G.VEHICLES[i])).join('')}</div>` };
    }
  };
  // ---------- racing friends (js/net.js). Parts of these screens change while people type, so only the part that changed is drawn again. ----------
  const NET = G.Net, NWHY = {
    blocked: ['This page cannot connect to your friends', 'The game is running inside another page that blocks connections. Open it at its own address to race friends. Everything else works here.'],
    service: ['Could not make the connection', 'The service that introduces players did not answer. Check that you are online. School and work networks sometimes block it, so try another network or your phone.'],
    network: ['Could not reach your friend\'s computer', 'The room is there, but the two computers could not connect. A VPN or a strict firewall is the usual cause. Turn the VPN off, or try another network.'],
    gone: ['This room is closed', 'The friend who made it has probably left or closed the game. Ask for a new link.'], closed: ['This room is closed', 'The friend who made it has probably left or closed the game. Ask for a new link.'],
    timeout: ['The room did not answer', 'Your friend\'s computer may be asleep, or its connection may be slow. Try again.'], full: ['This room is full', 'Six people can race together. Ask your friend to tell you when somebody leaves.'],
    version: ['Your games are different versions', 'One of you has an older copy of the game. Both reload the page, then open the link again.'], browser: ['This browser cannot race friends', 'It has no support for direct connections. A current Chrome, Edge, Firefox or Safari does.'],
    lost: ['The connection to the room was lost', 'Your friend\'s computer stopped answering. Your own connection may also have dropped. Try the link again.'], world: ['The race did not load', 'The ground of this track could not be loaded. Check your connection and open the link again.']
  };
  const and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1], linkBox = (u, main) => `<div class="inv"><input type="text" id="nlink" readonly aria-label="Invite link" value="${esc(u)}"><button data-a="ncopy" id="ncopy" class="${main ? 'main' : ''}">Copy link</button></div>`;
  const dot = c => `<i class="dot" style="background:${css(c)}"></i>`, step = (k, v, a, b, t) => `<div class="stepper"><span id="l-${k}">${t}</span><button data-a="n${k}:${v - 1}" id="n${k}-a" aria-label="Fewer ${t.toLowerCase()}" ${v <= a ? 'disabled' : ''}>−</button><b class="num" aria-live="polite">${v}</b><button data-a="n${k}:${v + 1}" id="n${k}-b" aria-label="More ${t.toLowerCase()}" ${v >= b ? 'disabled' : ''}>+</button></div>`;
  const startWord = p => p.waiting.length && p.canStart ? `Start without ${and(p.waiting.slice(0, 2))}${p.waiting.length > 2 ? ' and others' : ''}` : 'Start';
  function netParts(p) {
    const R = p.room, host = p.role === 'host', me = R.players.find(q => q.id === p.id) || {}, boss = R.players.find(q => q.host)?.name || 'the host', d = byId(R.event), many = R.players.length, busy = R.phase !== 'lobby', [la, lb] = NET.lapsFor(d);
    const say = host ? !p.link ? 'Making your link. This takes a moment.' : many < 2 ? 'Send this link to a friend. They open it and land here.' : p.waiting.length ? `Waiting for ${and(p.waiting)} to press I am ready.` : 'Everyone is ready. Press Start.' : busy ? 'A race is running. You join the next one.' : me.ready ? `Waiting for ${boss} to start the race.` : 'Press I am ready.';
    return {
      say: esc(say), link: host ? p.link ? linkBox(p.link, many < 2) + (p.fresh ? '<p>This link is new. The old one may no longer work.</p>' : '') : '<div class="inv wait"></div>' : '',
      color: NET.COLORS.map((c, i) => { const by = R.players.find(q => q.color === c); return `<button class="sw" id="nc-${i}" data-a="ncolor:${i}" style="--c:${c}" aria-pressed="${by?.id === p.id}" aria-label="Colour ${i + 1}${by && by.id !== p.id ? ', taken by ' + esc(by.name) : ''}" ${by && by.id !== p.id ? 'disabled' : ''}></button>`; }).join(''),
      people: `<h2>In the room <span>${many} of ${NET.MAX_PEOPLE}</span></h2><ul class="who">${R.players.map(q => `<li>${dot(q.color)}<b>${esc(q.name)}</b><span>${q.id === p.id ? 'You' : q.host ? 'Starts the race' : ''}${q.ping > 250 ? `${q.id === p.id || q.host ? ', ' : ''}slow connection` : ''}</span><em class="${q.host || q.ready ? 'yes' : ''}">${q.away ? 'Away' : q.racing ? 'Racing' : q.host ? '' : q.ready ? 'Ready' : 'Not ready'}</em></li>`).join('')}</ul>`,
      race: `<h2>The race</h2>${host ? `<div class="tabs evs" role="group" aria-label="Race">${NET.events().sort((a, b) => IDS.indexOf(a.world) - IDS.indexOf(b.world)).map(e => `<button data-a="nevent:${esc(e.id)}" id="ne-${esc(e.id)}" aria-pressed="${e.id === R.event}">${esc(e.name)}<small>${esc(wname(e.world))}, ${esc(vname(e.vehicle).toLowerCase())}</small></button>`).join('')}</div>${lb > la ? step('laps', R.laps, la, lb, 'Laps') : ''}${step('bots', R.bots, 0, 5, 'Computer drivers')}` : `<div class="pick1">${track(d)}<p><b>${esc(d.name)}</b><br>${esc(wname(d.world))}, ${esc(vname(d.vehicle).toLowerCase())}, ${R.laps === 1 ? 'one lap' : R.laps + ' laps'}${R.bots ? `, ${R.bots} computer driver${R.bots > 1 ? 's' : ''}` : ''}</p></div>`}`,
      keys: html.classList.contains('touch') ? '<span>You drive with buttons on the screen: Steer, Go and Brake.</span>' : hintBar(d.vehicle).split('</span>').slice(0, 3).join('</span>') + `</span><span>${kb('R')}${paved(d.world) ? 'Get going again' : 'Back on wheels'}</span>`,
      go: host ? `<button class="main" id="ngo" data-a="nstart" ${p.canStart ? '' : 'disabled'}>${esc(startWord(p))}</button>` : `<button class="main" id="ngo" data-a="nready:${me.ready ? 0 : 1}" aria-pressed="${!!me.ready}">${me.ready ? 'Ready. Press to undo' : 'I am ready'}</button>`
    };
  }
  function resultParts(p) {
    const R = p.room, host = p.role === 'host', me = p.rows.find(r => r.me) || {}, mine = R.players.find(q => q.id === p.id) || {}, driving = p.rows.filter(r => !r.bot && r.st === 'race' && !r.me), boss = R.players.find(q => q.host)?.name || 'the host', down = r => p.laps - (r.laps || p.laps), got = r => (r.st === 'done' || r.st === 'est') && down(r) > 0 ? `${down(r)} lap${down(r) > 1 ? 's' : ''} behind` : r.st === 'done' ? clock(r.ms / 1000 + (r.pen || 0), 2) + (r.pen ? `<small> with ${r.pen} s penalty</small>` : '') : r.st === 'est' ? 'about ' + clock(r.ms / 1000 + (r.pen || 0), 0) : { race: 'still driving', left: 'left the race' }[r.st] || 'not finished';
    return {
      head: `<h1 tabindex="-1">${me.st === 'done' ? p.final ? `You came ${ord(me.place)}` : 'You finished' : 'You did not finish'}</h1><p role="status">${esc(!p.final ? `${and(driving.map(r => r.name)) || 'Somebody'} ${driving.length > 1 ? 'are' : 'is'} still driving.` : host ? p.waiting.length ? `Waiting for ${and(p.waiting)} to press Race again.` : p.canStart ? 'Everyone wants another race.' : 'Everyone else has left the room.' : mine.ready ? `Waiting for ${boss} to start.` : 'The race is over.')}</p>`,
      table: `<table class="table"><thead><tr><th></th><th>Driver</th>${p.laps > 1 ? '<th>Best lap</th>' : ''}<th>Time</th></tr></thead><tbody>${p.rows.map(r => `<tr class="${r.me ? 'me' : ''}"><td>${r.st === 'done' || r.st === 'est' ? r.place : ''}</td><td>${dot(r.color)}${esc(r.name)}${r.bot ? '<small> computer</small>' : ''}</td>${p.laps > 1 ? `<td>${r.best ? clock(r.best / 1000, 2) : ''}</td>` : ''}<td>${got(r)}</td></tr>`).join('')}</tbody></table>`,
      go: `${!p.final ? host ? '<button data-a="nend" id="nend">End the race now</button>' : '' : host ? `<button class="main" id="ngo" data-a="nstart" ${p.canStart ? '' : 'disabled'}>${p.waiting.length && p.canStart ? esc(startWord(p)) : 'Race again'}</button>` : `<button class="main" id="ngo" data-a="nready:${mine.ready ? 0 : 1}" aria-pressed="${!!mine.ready}">${mine.ready ? 'Ready. Press to undo' : 'Race again'}</button>`}<button data-a="nlobby" id="nlobby">Back to the room</button><button data-a="nleave" id="nleave">Leave</button>`
    };
  }
  const NPART = { lobby: netParts, netresults: resultParts }, part = (P, k, c = '') => `<div data-n="${k}" class="n-${k} ${c}">${P[k]}</div>`; let nmemo = {};
  function repaint(p) { const P = NPART[cur](Object.assign(props, p)), id = document.activeElement?.id; for (const k in P) if (nmemo[k] !== P[k]) { nmemo[k] = P[k]; const e = scr.querySelector(`[data-n="${k}"]`); if (e) e.innerHTML = P[k]; } if (id && document.activeElement?.id !== id) scr.querySelector('#' + CSS.escape(id))?.focus({ preventScroll: true }); if (cur === 'lobby') backdrop(byId(props.room.event).world); }
  Object.assign(wmap, { lobby: p => byId(p.room.event).world, netwait: () => 'title', netask: () => 'title', neterr: () => 'title' });
  if (NET) Object.assign(S, {
    lobby(p) { const P = nmemo = netParts(p); return { cls: 'lobby sheet', h: `${topbar('Leave the room')}<div class="body"><div class="l"><h1 tabindex="-1">Race friends</h1><p class="goal" role="status" data-n="say">${P.say}</p>${part(P, 'link')}<div class="n-me"><label for="nname">Your name</label><input type="text" id="nname" maxlength="16" autocomplete="off" spellcheck="false" value="${esc(p.me.name)}">${`<div data-n="color" class="sws" role="group" aria-label="Your car's colour">${P.color}</div>`}</div>${part(P, 'go', 'acts')}${part(P, 'keys')}</div><div class="r2">${part(P, 'people')}${part(P, 'race')}</div></div>`, after: () => { const m = scr.querySelector('.n-link .main,.n-go .main:not([disabled])'); m?.setAttribute('data-f', ''); } }; },
    netask(p) { return { cls: 'sheet neterr netask', h: `${topbar('Title')}<div class="body"><h1 tabindex="-1">${p.host ? 'Race friends' : 'A friend invited you to race'}</h1><p class="goal">The computers in a room connect directly to each other, so the people in it can see your internet address. Only race with people you know.</p><div class="n-me"><label for="nname">Your name</label><input type="text" id="nname" maxlength="16" autocomplete="off" spellcheck="false" value="${esc(p.name || 'Driver')}"></div><div class="acts"><button class="main" id="njoin" data-f data-a="nnote">${p.host ? 'Make a room' : 'Join race'}</button></div></div>` }; },
    netwait(p) { return { cls: 'loading', h: `<div class="copy"><h1 tabindex="-1">Joining your friend</h1><p role="status">Connecting the two computers. This takes a few seconds.</p><div class="acts" style="margin-top:20px"><button data-a="nleave" data-f>Cancel</button></div></div>` }; },
    neterr(p) { const [a, b] = NWHY[p.why] || NWHY.service, open = p.why === 'blocked'; return { cls: 'sheet neterr', h: `<div class="body"><h1 tabindex="-1">${a}</h1><p class="goal">${b}</p>${open ? linkBox(p.link || NET.PUBLIC, true) : ''}<div class="acts">${open ? `<a class="btn" href="${esc(p.link || NET.PUBLIC)}" target="_blank" rel="noopener">Open the game</a>` : p.code && !['gone', 'closed', 'browser'].includes(p.why) ? '<button class="main" data-f data-a="nretry">Try again</button>' : p.why === 'browser' ? '' : `<button class="main" data-f data-a="nhost">${p.code ? 'Make a new room' : 'Try again'}</button>`}<button data-a="nav:title">Title</button></div></div>` }; },
    netresults(p) { const P = nmemo = resultParts(p); return { cls: 'over results net', over: true, h: `<div class="body">${part(P, 'head')}${part(P, 'table')}${part(P, 'go', 'acts')}</div>`, after: () => scr.querySelector('#ngo')?.setAttribute('data-f', '') }; }
  });
  function clickNet(k, v) {
    const M = { nstart: 'netStart', nend: 'netEnd', nlobby: 'netLobby', nretry: 'netRetry', nhost: 'netHost' }; if (M[k]) { emit(M[k]); return true; } if (k === 'nleave') { endPlay(); emit('netLeave'); show('title'); return true; }
    if (k === 'nnote') { setName(); emit('netNote'); return true; }
    if (k === 'nready') { emit('netMe', { ready: v === '1' }); return true; } if (k === 'ncolor') { const c = NET.COLORS[+v]; settings.color = c; saveSettings(); emit('netMe', { color: c }); return true; } if (k === 'nevent') { emit('netSetup', { event: v }); return true; } if (k === 'nlaps' || k === 'nbots') { emit('netSetup', { [k.slice(1)]: +v }); return true; }
    if (k === 'ncopy') { const i = $('#nlink'), b = $('#ncopy'), done = () => { b.textContent = 'Copied'; setTimeout(() => { if (b.isConnected) b.textContent = 'Copy link'; }, 2500); }, old = () => { i.select(); try { if (document.execCommand('copy')) return done(); } catch {} toast('The link is selected. Copy it with your keyboard.', 4000); }; if (navigator.clipboard?.writeText) navigator.clipboard.writeText(i.value).then(done, old); else old(); return true; }
    return false;
  }
  let nameT = 0; const setName = () => { if (!$('#nname')?.isConnected) return; const e = $('#nname'); clearTimeout(nameT); if (!e) return; const n = NET.cleanName(e.value); if (n && n !== settings.name) { settings.name = n; saveSettings(); emit('netMe', { name: n }); } };
  root.addEventListener('input', e => { if (e.target.id === 'nname') { clearTimeout(nameT); nameT = setTimeout(setName, 500); } }); root.addEventListener('change', e => { if (e.target.id === 'nname') setName(); }); root.addEventListener('focusin', e => { if (e.target.id === 'nlink' || e.target.id === 'nname') e.target.select(); });
  // Names above friends' cars: list of { id, name, color, x, y, k } in pixels, k = size 0..1. Left out = not shown.
  const tagBox = $('.tags'), tagOf = new Map();
  function tags(l) { const seen = new Set(); for (const q of l) { seen.add(q.id); let e = tagOf.get(q.id); if (!e) { e = document.createElement('span'); tagBox.append(e); tagOf.set(q.id, e); } if (e.dataset.t !== q.name) { e.dataset.t = q.name; e.textContent = q.name; e.style.setProperty('--c', css(q.color)); } e.style.transform = `translate(-50%,-100%) translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) scale(${(.72 + .28 * q.k).toFixed(3)})`; e.style.opacity = q.a ?? 1; } for (const [id, e] of tagOf) if (!seen.has(id)) { e.remove(); tagOf.delete(id); } }

  const css = c => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : /^#?[\w]+$/.test(c) ? c : '#ccc';
  const after = d => { const l = eventsOf(d.world).filter(q => !isRoam(q)), i = l.findIndex(q => q.id === d.id); return [...l.slice(i + 1), ...l.slice(0, Math.max(0, i))].find(q => !best(q)?.medal) || nextUp(); };
  const raceNote = r => { const l = []; if (r.falseStart) l.push('You moved before the lights went out: 5 s.'); const k = num(r.penalty) - (r.falseStart ? 5 : 0); if (k > 0) l.push(`You left the track too often: ${k} s.`); return l.length ? `<p class="rnote">Added to your time. ${l.join(' ')}</p>` : ''; };
  const volText = () => { const e = $('#volt'); if (e) e.textContent = settings.muted ? 'Off' : Math.round(settings.volume * 100) + '%'; };

  // A real 3D picture of the vehicle when the models and the 3D library are loaded; the drawing stays otherwise.
  const shots = new Map(); function render3(k, box, cls = 'pic') {
    if (!box || !G.THREE || !G.makeModel) return false; try {
      if (!shots.has(k)) { const T = G.THREE, W = 1600, Hh = 1300, R = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setSize(W, Hh, false); R.toneMapping = T.ACESFilmicToneMapping; const sc = new T.Scene(), m = G.makeModel(k, { color: '#e6542c', rider: true }), key = new T.DirectionalLight(0xfff0dd, 3.4), fill = new T.DirectionalLight(0x9fc4ff, 1.1);
        key.position.set(-4, 6, 5); fill.position.set(5, 2, -3); try {      // let the real vehicle settle on flat ground, so springs and wheels sit where they should
          const flat = { ground: () => 0, normal: () => [0, 1, 0], surface: () => ({ mu: .7, roll: .05, soft: .2 }), rocks: () => [], HALF: 1536, y0: 0 }, w = world('earth'), v = G.makeVehicle(k, { data: flat, env: { g: w.g, rho: w.rho, a: w.a, wind: 0 }, seed: 1 }); v.reset(0, 0, 0);
          for (let i = 0; i < 240; i++) v.step(1 / 120, { gas: 0, brake: 0, steer: 0, handbrake: true, lean: 0 }); for (let i = 0; i < 8; i++) m.update(v, 1 / 60);
        } catch (e) { console.info('Vehicle picture not settled:', e.message); } sc.add(m.root, key, fill, new T.HemisphereLight(0xffffff, 0x6b4a36, 1.6)); m.root.updateMatrixWorld(true); const b = new T.Box3().setFromObject(m.root), c = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).length() / 2, cam = new T.PerspectiveCamera(26, W / Hh, .05, 200); cam.position.copy(c).add(new T.Vector3(-.95, .42, -.9).normalize().multiplyScalar(r * 4.3)); cam.lookAt(c); R.render(sc, cam);
        const o = document.createElement('canvas'), x = o.getContext('2d', { willReadFrequently: true }); o.width = W; o.height = Hh; x.drawImage(R.domElement, 0, 0);
        const a = x.getImageData(0, 0, W, Hh).data; let x0 = W, x1 = 0, y0 = Hh, y1 = 0; for (let y = 0; y < Hh; y += 2) for (let q = 0; q < W; q += 2) if (a[(y * W + q) * 4 + 3] > 8) { x0 = Math.min(x0, q); x1 = Math.max(x1, q); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }   // trim the empty edge
        if (x1 > x0) { const w = x1 - x0 + 12, h = y1 - y0 + 12, c2 = x.getImageData(x0 - 6, y0 - 6, w, h); o.width = w; o.height = h; x.putImageData(c2, 0, 0); } shots.set(k, o.toDataURL('image/png')); m.dispose?.(); R.dispose(); R.forceContextLoss?.(); }
      const i = new Image(); i.className = cls; i.alt = vname(k); i.src = shots.get(k); box.replaceChildren(i); return true;
    } catch (e) { console.info('Vehicle picture uses the drawing:', e.message); return true; }
  }

  function progress(p) { const v = clamp(num(p.progress), 0, 1), b = $('.prog'); if (!b) return; b.firstChild.style.width = v * 100 + '%'; b.ariaValueNow = Math.round(v * 100); $('.lp').textContent = Math.round(v * 100) + '%'; $('.lt').textContent = p.step || (v < .99 ? 'Loading the ground and sky' : 'Placing the cars'); }

  function show(name, p = {}) {
    if (name === 'hud' || name === 'play' || !name) return play(p);
    if (!S[name]) throw Error('No screen called ' + name);
    if (NPART[name] && cur === name) return repaint(p);
    if (name === 'loading' && cur === 'loading') { Object.assign(props, p); return progress(props); }
    const same = cur === name, keep = same && document.activeElement?.id; if (playing && !['pause', 'results', 'settings', 'keys', 'loading', 'netresults'].includes(name)) endPlay();
    if (name === 'loading' && playing) endPlay();
    if (['title', 'loading'].includes(name)) back = []; cur = name; props = p; G.readInput.clear();
    const s = S[name](p); layer.querySelectorAll('.screen').forEach(e => e.remove()); scr = document.createElement('section'); scr.className = 'screen ' + s.cls; scr.dataset.screen = name; scr.innerHTML = s.h; layer.append(scr);
    if (hud) hud.el.hidden = true; if (!(s.over || playing)) backdrop((wmap[name] || (() => html.dataset.world || 'title'))(props));
    s.after?.(); const f = keep && scr.querySelector('#' + CSS.escape(keep)) || scr.querySelector('[data-f]') || scr.querySelector('h1'); f?.focus({ preventScroll: true, ...(html.classList.contains('touch') ? { focusVisible: false } : {}) }); if (s.over) toastBox.replaceChildren();
  }
  const nav = (name, p = {}) => { if (cur && cur !== name) back.push([cur, props]); show(name, p); };
  function goBack() { snd('click'); if (cur === 'title') return; if (cur === 'lobby' || cur === 'netwait') return click('nleave'); if (cur === 'netresults') return click('nlobby'); if (cur === 'neterr' || cur === 'netask') return show('title'); if (cur === 'pause') return resume(); if (cur === 'results') return list(); if (cur === 'loading') return;
    const fixed = { brief: () => ['events', { world: props.def.world }], events: () => ['tracks', {}], tracks: () => ['title', {}], trials: () => ['title', {}] }[cur], b = fixed ? fixed() : back.pop() || ['title', {}]; if (fixed) back = []; show(b[0], b[1]); }
  function play(p = {}) {
    layer.querySelectorAll('.screen').forEach(e => e.remove()); scr = null; cur = 'hud';
    const def = byId(p.def) || hud?.def, kind = p.vehicle || (def && ride?.id === def.id && ride.vehicle) || def?.vehicle || hud?.kind || 'buggy';
    if (def?.world || p.world) html.dataset.world = def?.world || p.world; if (!hud || !playing || hud.def !== def || hud.kind !== kind) { hud?.el.remove(); hud = paved(def?.world) && !isRoam(def) && G.makeRaceHud ? G.makeRaceHud(def, kind, { esc, kb, clock, ord, spd, sunit, dist, css, html, settings, saveSettings, wirePads, tool, snd, layer, hintBar, skyLine }) : makeHud(def, kind); } hud.el.hidden = false; playing = true; backdrop(null, false); G.readInput.clear(); document.activeElement?.blur?.();
  }
  function endPlay() { G.readInput.clear(); playing = false; hud?.el.remove(); hud = null; }
  const pause = () => { if (cur !== 'hud') return; const def = hud.def; show('pause', { def }); emit('pause', { def }); }, resume = () => { play({}); emit('resume'); }, list = () => { const w = byId(props.def)?.world || picked; endPlay(); emit('quit', { world: w }); back = []; show('events', { world: w }); };
  const begin = (d, vehicle, quali) => { d = byId(d); vehicle ||= d.vehicle || 'buggy'; back = []; endPlay(); ride = { id: d.id, vehicle }; show('loading', { def: d, progress: 0 }); emit('start', { id: d.id, def: d, vehicle, quali: !!quali }); };
  const set = (k, v) => { settings[k] = v; saveSettings(); if (k === 'hints' && hud) hud.hints(); emit('setting', { key: k, value: v, all: settings }); };
  const mute = () => { set('muted', !settings.muted); toast(settings.muted ? 'Sound off' : 'Sound on'); hud?.tools(); };
  const hintsOn = () => { set('hints', !settings.hints); if (!settings.hints) toast('Key hints hidden. Press H to show them'); };
  const act = { pause, camera: () => emit('camera'), recover: () => { hud?.unstick?.(); flip1 = true; emit('recover'); }, mute, hints: hintsOn, tyre: () => hud?.tyre?.(), skipq: () => hud?.skipq?.(), pitstop: () => hud?.pitstop?.() }; bus = n => { if (cur === 'hud') act[n]?.(); else if (n === 'pause' && cur === 'pause') resume(); };

  function click(a) {
    const [k, v, x] = a.split(':');
    if (act[k] && cur === 'hud') { act[k](); return document.activeElement?.blur?.(); }
    if (k !== 'back') snd('click'); if (clickNet(k, v)) return;
    if (k === 'nav') nav(v, v === 'keys' ? { def: props.def } : {}); else if (k === 'back') goBack(); else if (k === 'world') { emit('pickWorld', { id: v }); nav('events', { world: v }); }
    else if (k === 'brief') { const d = byId(v); emit('pickEvent', { id: v, def: d }); nav('brief', { def: d }); }
    else if (k === 'go') begin(props.def, props.vehicle, v === 'quali'); else if (k === 'resume') resume(); else if (k === 'restart') { const d = byId(props.def) || hud?.def, again = cur === 'results'; play({ def: d }); hud.reset(); emit('restart', { def: d, vehicle: hud.kind, again }); } else if (k === 'quit' || k === 'list') list();
    else if (k === 'next') { const d = props.next; emit('next', { id: d.id, def: d }); endPlay(); back = []; show('brief', { def: d }); } else if (k === 'ride') show('brief', { def: props.def, vehicle: v }); else if (k === 'car') show('garage', { kind: v });
    else if (k === 'set') { set(v, x === 'true' ? true : x === 'false' ? false : x); scr.querySelectorAll(`[data-a^="set:${v}:"]`).forEach(e => e.ariaPressed = e.dataset.a === a); if (cur === 'brief') show('brief', props); }
    else if (k === 'wipe') { const r = $('.rs'); r.innerHTML = '<span class="lab">Erase all medals and best results?<small>This cannot be undone</small></span><div class="seg"><button data-a="unwipe" id="nowipe">Keep them</button><button data-a="wipe2" class="danger">Erase</button></div>'; $('#nowipe').focus(); }
    else if (k === 'unwipe' || k === 'wipe2') { if (k === 'wipe2') { call(CAREER().reset); settings.coached = {}; saveSettings(); emit('setting', { key: 'reset', value: true, all: settings }); toast('Progress erased'); } show('settings', props); $('#wipe')?.focus(); }
  }
  root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) click(b.dataset.a); });
  root.addEventListener('input', e => { if (e.target.id === 'vol') { settings.volume = e.target.value / 100; settings.muted = settings.volume === 0; saveSettings(); volText(); emit('setting', { key: 'volume', value: settings.volume, all: settings }); } });

  function arrows(dir) {
    const a = document.activeElement, l = [...scr.querySelectorAll('button,input,a[href]')].filter(e => e.offsetParent); if (!l.length) return; if (!l.includes(a)) return (scr.querySelector('[data-f]') || l[0]).focus();
    const r = a.getBoundingClientRect(), hz = dir[0] !== 0; let bst = null, bs = 1e9;
    for (const e of l) { if (e === a) continue; const q = e.getBoundingClientRect(), gap = hz ? (dir[0] > 0 ? q.left - r.right : r.left - q.right) : (dir[1] > 0 ? q.top - r.bottom : r.top - q.bottom); if (gap < -6) continue; const off = hz ? Math.max(0, Math.max(q.top - r.bottom, r.top - q.bottom)) : Math.max(0, Math.max(q.left - r.right, r.left - q.right)), side = hz ? Math.abs((q.top + q.bottom - r.top - r.bottom) / 2) : Math.abs((q.left - r.left)), s = Math.max(0, gap) + off * 3 + side * .15; if (hz && off > 0) continue; if (s < bs) { bs = s; bst = e; } }
    bst?.focus(); bst?.scrollIntoView({ block: 'nearest' });
  }
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (cur === 'hud') {
      if (DRIVE.has(e.code) || e.code === 'Enter' && hud.tyre) { keys[e.code] = 1; e.preventDefault(); return; } if (e.repeat) return;
      const m = { KeyR: 'recover', KeyC: 'camera', KeyN: 'mute', KeyH: 'hints', Escape: 'pause', KeyP: 'pause', ...(hud.tyre ? { KeyT: 'tyre', KeyG: 'skipq', KeyB: 'pitstop' } : {}) }[e.code]; if (m) { act[m](); e.preventDefault(); } return;
    }
    if (cur === 'loading' && DRIVE.has(e.code)) { keys[e.code] = 1; e.preventDefault(); return; }      // held before the race appears: it counts
    if (!scr) return; if (e.target.type === 'text') { if (e.code === 'Escape' || e.code === 'Enter') { e.target.blur(); e.preventDefault(); } return; } const D = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (D) { if (e.target.type === 'range' && D[0]) return; if (cur === 'sources' && D[1]) { scr.scrollBy({ top: D[1] * 90 }); e.preventDefault(); return; } arrows(D); e.preventDefault(); }
    else if (e.repeat) return; else if (e.code === 'Escape' || (cur === 'pause' && e.code === 'KeyP')) { goBack(); e.preventDefault(); } else if (e.code === 'KeyN' && !e.shiftKey) mute();
    else if (e.code === 'KeyR' && cur === 'results') click('restart'); else if (e.code === 'Enter' && !e.target.closest?.('button,a,input')) { scr.querySelector('[data-f]')?.click(); e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (cur === 'hud' && DRIVE.has(e.code)) e.preventDefault(); delete keys[e.code]; });
  addEventListener('blur', dropKeys); document.addEventListener('visibilitychange', () => { if (document.hidden) { dropKeys(); pause(); } });
  addEventListener('gamepadconnected', () => { padSeen = true; toast('Gamepad connected'); let w = []; const f = () => { if (!padSeen) return; const p = gamepad(); if (p && cur !== 'hud' && scr) { const b = i => p.buttons[i]?.pressed, one = (i, g) => { if (b(i) && !w[i]) g(); w[i] = b(i); }; one(12, () => arrows([0, -1])); one(13, () => arrows([0, 1])); one(14, () => arrows([-1, 0])); one(15, () => arrows([1, 0])); one(0, () => document.activeElement?.click?.()); one(1, goBack); one(9, () => cur === 'pause' && resume()); } else w = p ? p.buttons.map(q => q.pressed) : []; requestAnimationFrame(f); }; f(); });
  addEventListener('gamepaddisconnected', () => { padSeen = false; });

  function wirePads(el) {
    el.querySelectorAll('.pad[data-p]').forEach(d => { const k = d.dataset.p, knob = d.querySelector('i'); let id = null;
      const mv = e => { if (e.pointerId !== id) return; const r = d.getBoundingClientRect(), x = clamp((e.clientX - r.left - r.width / 2) / (r.width / 2 - 24), -1, 1); if (k === 'steer') { tch.steer = dz(x) * (.55 + .45 * Math.abs(x)); knob.style.transform = `translateX(${x * (r.width / 2 - 38)}px)`; } else { tch[k] = k === 'hb' ? true : 1; d.classList.add('on'); } };
      const up = e => { if (e.pointerId !== id) return; id = null; tch[k] = k === 'hb' ? false : 0; if (knob) knob.style.transform = ''; d.classList.remove('on'); };
      d.onpointerdown = e => { if (id !== null) return; id = e.pointerId; try { d.setPointerCapture(id); } catch {} mv(e); e.preventDefault(); }; d.onpointermove = mv; d.onpointerup = d.onpointercancel = d.onlostpointercapture = up; });
  }
  const tool = (a, k, t, p) => `<button data-a="${a}" aria-label="${t}">${kb(k, 1)}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg><span>${t}</span></button>`;
  // ---------- the race display off the asphalt ----------
  function makeHud(def, kind) {
    const el = document.createElement('div'), roam = isRoam(def), many = rivalsOf(def) > 0, laps = num(def?.laps, 1); el.className = 'hud';
    el.innerHTML = `<div class="stand box num" ${roam ? 'hidden' : ''}><div class="big pl"></div><div class="clk"></div><span class="plt"></span><span class="lap"></span></div>
    <div class="aim box num" hidden><svg viewBox="-26 -26 52 52" aria-hidden="true"><path d="M0-22L17 16 0 7-17 16z"/></svg><b></b><span></span></div>
    <div class="tools">${tool('camera', 'C', 'Camera', '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>')}${tool('mute', 'N', 'Sound', '<path d="M4 9v6h4l5 4V5L8 9z"/><path class="w" d="M17 9q2 3 0 6M20 6q4 6 0 12"/>')}${tool('pause', 'Esc', def.online ? 'Menu' : 'Pause', '<path d="M8 5v14M16 5v14" stroke-width="4"/>')}</div>
    <div class="mid"><div class="wx box" hidden></div><div class="say box" role="status" hidden></div><div class="count num" aria-live="assertive" hidden></div></div>
    <div class="dash box num"><div class="v"><span></span><small></small></div><div class="bat"><span>Battery</span><span class="bp"></span></div><div class="bar"><i></i></div></div>
    <canvas class="mini" aria-label="Map around you"></canvas><div class="hints">${hintBar(kind)}</div>
    <div class="pads"><div class="pad steer" data-p="steer"><em>Steer</em><i></i></div><div class="pad hb" data-p="hb">Slide</div><div class="pad brake" data-p="brake">Brake</div><div class="pad gas" data-p="gas">Go</div><button class="pad rec" data-a="recover">Flip up</button></div>`;
    layer.prepend(el); const q = s => el.querySelector(s), E = { pl: q('.pl'), plt: q('.plt'), clk: q('.clk'), lap: q('.lap'), aim: q('.aim'), arr: q('.aim path'), ad: q('.aim b'), at: q('.aim span'), say: q('.say'), wx: q('.wx'), cnt: q('.count'), v: q('.dash .v span'), u: q('.dash .v small'), bp: q('.bp'), bar: q('.bar'), bi: q('.bar i'), map: q('.mini') };
    const memo = new Map(), T = (e, v) => { if (e && memo.get(e) !== v) { memo.set(e, v); e.textContent = v; } }, Hm = (e, v) => { if (memo.get(e) !== v) { memo.set(e, v); e.innerHTML = v; } };
    let stuck = 0, tip = 0, last = 0, cN = null, was = {}, goT = 0, idle = 0, drove = 0, steered = 0, hintT = 0; const ctx = E.map.getContext('2d');
    // touch pads
    wirePads(el);
    let mw = 0; const size = () => { const s = E.map.clientWidth || 160, r = Math.min(2, devicePixelRatio || 1); mw = s; E.map.width = E.map.height = s * r; ctx.setTransform(r, 0, 0, r, 0, 0); };
    const hints = () => { el.classList.toggle('nohint', !settings.hints); const h = settings.hints && !html.classList.contains('touch') ? q('.hints').offsetHeight : 0; el.style.setProperty('--b', h + 'px'); };
    const tools = () => { q('[data-a=mute]').querySelector('.w').style.display = settings.muted ? 'none' : ''; q('[data-a=mute] span').textContent = settings.muted ? 'Sound off' : 'Sound'; };
    requestAnimationFrame(() => { size(); hints(); }); hints(); tools();

    function map(ev, p, head) {
      if (!mw) return; const R = mw / 2, sc = R / clamp(150 + Math.abs(num(p.speed)) * 7, 150, 460), { ink, hot, gr } = G.inks(), c = Math.cos(head), s = Math.sin(head);
      const P = (x, z) => { const dx = x - p.x, dz = z - p.z; return [R + (dx * c - dz * s) * sc, R + (dx * s + dz * c) * sc]; };
      ctx.clearRect(0, 0, mw, mw); ctx.save(); ctx.beginPath(); ctx.arc(R, R, R, 0, 7); ctx.clip(); const L = ev.line || [];
      if (L.length > 1) { ctx.beginPath(); L.forEach((a, i) => { const [x, y] = P(a[0] ?? a.x, a[1] ?? a.z); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); if (num(ev.def?.laps, 1) > 1 || ev.def?.closed) ctx.closePath(); ctx.lineJoin = 'round'; ctx.strokeStyle = ink; ctx.globalAlpha = .5; ctx.lineWidth = 5; if (ev.data?.track) { const k = ev.data.track, w = Math.max(7, 14 * sc), way = l => { ctx.beginPath(); l.forEach((a, i) => { const [x, y] = P(a[0], a[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); }; ctx.globalAlpha = 1; ctx.strokeStyle = gr; way(k.pit.pts); ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = '#8f979c'; ctx.lineWidth = 3; ctx.stroke(); way(k.pts); ctx.closePath(); ctx.strokeStyle = gr; ctx.lineWidth = w + 4; ctx.stroke(); ctx.strokeStyle = ink; ctx.lineWidth = w; } ctx.stroke(); ctx.globalAlpha = 1; }
      (ev.gates || []).forEach((g, i) => { const [x, y] = P(g.x, g.z); if (i !== ev.next && !ev.data?.track) { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); } });
      for (const r of ev.rivals || []) { const v = r.vehicle; if (!v) continue; const [x, y] = P(v.x, v.z); ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 7); ctx.fillStyle = css(r.color ?? '#ccc'); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = gr; ctx.stroke(); }
      const g = ev.gates?.[ev.next]; if (g) { let [x, y] = P(g.x, g.z); const dx = x - R, dy = y - R, l = Math.hypot(dx, dy), m = R - 11; if (l > m) { x = R + dx / l * m; y = R + dy / l * m; } ctx.beginPath(); ctx.arc(x, y, 7.5, 0, 7); ctx.fillStyle = hot; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = gr; ctx.stroke(); }
      ctx.restore(); ctx.save(); ctx.translate(R, R); ctx.rotate(-wrap(num(p.yaw) - head)); ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7.5, 8); ctx.lineTo(0, 4); ctx.lineTo(-7.5, 8); ctx.closePath(); ctx.fillStyle = ink; ctx.fill(); ctx.strokeStyle = gr; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
    }
    const touch = () => html.classList.contains('touch'), key = (k, t) => touch() ? t : `Hold ${kb(k)}`;
    function update(s) {
      const ev = s.event || {}, p = ev.player || s.player; if (!p) return; const now = performance.now(), dt = clamp((now - last) / 1000, 0, .25); last = now;
      const st = ev.state || 'running', head = num(s.camYaw, num(p.yaw)), sp = Math.abs(num(p.speed)), run = st === 'running';
      T(E.v, String(spd(sp))); T(E.u, sunit());
      const e = clamp(num(p.energy, 1), 0, 1); T(E.bp, Math.round(e * 100) + '%'); const tr = `scaleX(${e.toFixed(3)})`; if (memo.get(E.bi) !== tr) { memo.set(E.bi, tr); E.bi.style.transform = tr; E.bar.classList.toggle('low', e < .2); }
      if (!roam) { T(E.clk, clock(num(ev.clock))); const total = (ev.rivals || []).length + 1;
        if (many || total > 1) { Hm(E.pl, `${ord(num(ev.place, 1))} <small>of ${total}</small>`); T(E.plt, 'Place'); } else { const g = def.medals, go = ['gold', 'silver', 'bronze'].find(k => num(ev.clock) <= g[k]); Hm(E.pl, go ? `${value(def, g[go])}` : 'Finish'); T(E.plt, go ? go[0].toUpperCase() + go.slice(1) + ' target' : 'No medal time left'); }
        T(E.lap, laps > 1 || ev.data?.track ? `Lap ${clamp(num(ev.lap, 1), 1, laps)} of ${laps}` : (ev.gates?.length > 1 ? `Gate ${Math.min(Math.max(1, num(ev.next)), ev.gates.length - 1)} of ${ev.gates.length - 1}` : 'Time')); }
      const g = ev.back ? { x: ev.back.x, z: ev.back.z, kind: 'road' } : ev.gates?.[ev.next]; E.aim.hidden = !g || st === 'done';
      const bend = ev.turn; E.aim.classList.toggle('brake', !!bend?.brake); if (bend) { const deg = Math.round((bend.right ? 1 : -1) * (45 + 75 * bend.sharp)); if (memo.get(E.arr) !== deg) { memo.set(E.arr, deg); E.arr.setAttribute('transform', `rotate(${deg})`); } const v = `${spd(Math.round(bend.speed * .36) / .36)} ${sunit()}`, side = bend.right ? 'Right' : 'Left'; T(E.ad, bend.brake ? 'Brake' : bend.dist > 8 ? `${side} in ${dist(Math.round(bend.dist / 10) * 10)}` : `${side} now`); T(E.at, bend.brake ? `${side} turn, slow to ${v}` : `Take it at ${v}`); }
      else if (g) { const dx = g.x - p.x, dz2 = g.z - p.z, d = Math.hypot(dx, dz2), rel = wrap(Math.atan2(-dx, -dz2) - head), deg = Math.round(-rel * 57.3); if (memo.get(E.arr) !== deg) { memo.set(E.arr, deg); E.arr.setAttribute('transform', `rotate(${deg})`); }
        T(E.ad, dist(d < 100 ? d : Math.round(d / 5) * 5)); const end = (ev.next === ev.gates.length - 1 && !def?.closed) || g.kind === 'start', last = num(ev.lap, 1) >= laps, nm = g.kind === 'road' ? 'Back to the road' : (end ? last ? 'Finish line' : 'Start line, next lap' : 'Next gate'); T(E.at, Math.abs(deg) > 110 ? nm + ', behind you' : nm); }
      map(ev, p, head);
      // countdown
      const cd = num(ev.countdown), cn = st === 'countdown' ? Math.max(1, Math.ceil(cd)) : null; if (cn !== cN) { if (cn !== null && cn <= 3) snd('count'); else if (cn === null && cN !== null && run) { snd('go'); goT = now + 900; } cN = cn; }
      const ct = cn !== null && cn <= 9 ? ev.data?.track ? '' : String(cn) : now < goT ? 'Go' : ''; T(E.cnt, ct); E.cnt.hidden = !ct;
      // sounds on change
      if (run && was.st === 'running') { if (ev.lap !== was.lap && ev.lap > was.lap) snd('lap'); else if (ev.next !== was.next) snd('gate'); if (ev.wrongWay && !was.ww) snd('wrong'); } was = { st, lap: ev.lap, next: ev.next, ww: ev.wrongWay };
      // one message at a time, most urgent first
      const u = p.q ? 1 - 2 * (p.q[0] ** 2 + p.q[2] ** 2) : Math.cos(num(p.roll)) * Math.cos(num(p.pitch)); if (run) { drove += sp > 3 ? dt : 0; const press = num(s.input?.gas) || num(s.input?.brake) || keys.KeyW || keys.ArrowUp || tch.gas; idle = sp < 1.5 && !press ? idle + dt : 0; stuck = p.state === 'crashed' ? 0 : sp < .8 && press ? stuck + dt : sp > 2 ? 0 : stuck; tip = u < .35 && sp < 4 ? tip + dt : 0; steered += Math.abs(num(s.input?.steer, axes.steer)) > .4 ? dt : 0; if (drove > 6 && steered > .5 && !settings.coached[kind]) { settings.coached[kind] = true; saveSettings(); } }
      const R1 = touch() ? 'Tap <b>Flip up</b>' : `Press ${kb('R')}`; let m = '', c = '';
      if (st === 'countdown') { m = touch() ? 'Hold Go to drive when it says Go' : `When it says Go, hold ${kb('W')} to drive`; }
      else if (p.state === 'crashed') { m = `${esc(p.why || 'Crashed.')} ${R1} to carry on`; c = 'bad'; }
      else if (tip > .6) { m = R1 + ' to get back on your wheels'; c = 'key'; } else if (stuck > 2.6) { m = touch() ? 'Stuck? Hold Brake to back out, or tap Flip up' : `Stuck? Hold ${kb('S')} to back out, or press ${kb('R')}`; c = 'key'; }
      else if (ev.wrongWay && run) { m = 'Wrong way. Turn around and follow the arrow'; c = 'bad'; }
      else if (run && idle > 1.6) m = touch() ? 'Hold Go to drive' : `Hold ${kb('W')} to drive`;
      else if (ev.message) m = esc(ev.message);
      else if (run && !settings.coached[kind] && drove > 1.2 && steered < .5 && (hintT += dt) < 8) m = touch() ? 'Slide your left thumb to steer. Follow the arrow' : `${kb('A')} steers left, ${kb('D')} steers right. Follow the arrow`;
      else if (e < .12 && e > 0) m = 'Battery is low';
      const wl = st === 'countdown' && !roam && def.kind === 'race' ? skyLine(ev.weather) : ''; Hm(E.wx, wl); E.wx.hidden = !wl;
      Hm(E.say, m); E.say.hidden = !m; const cl = 'say ' + (c || 'box'); if (memo.get('c') !== cl) { memo.set('c', cl); E.say.className = cl; }
    }
    return { el, def, kind, update, size, hints, tools, unstick() { stuck = 0; }, reset() { stuck = tip = goT = idle = hintT = 0; cN = null; was = {}; } };
  }

  const toastBox = $('.toasts'); function toast(t, ms = 2800) { for (const q of [...toastBox.children]) if (q.textContent === t) q.remove(); const p = document.createElement('p'); p.textContent = t; toastBox.append(p); while (toastBox.children.length > 2) toastBox.firstChild.remove(); setTimeout(() => p.remove(), ms); }
  const ui = { show, tags, hud(s) { if (hud && cur === 'hud') hud.update(s || {}); }, toast, on, settings, get screen() { return cur; }, get playing() { return cur === 'hud'; }, };
  return ui;
}; }
