// The race display for circuit events: place and gaps, lap and sector times, the next corner, gear, speed, revs, boost, tyres and damage,
// starting lights, pit choices. Built by js/ui.js, which hands over its small helpers in X. Also the full classification table.
{ globalThis.G ??= {};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, num = (v, d = 0) => Number.isFinite(+v) && v !== null && v !== '' ? +v : d, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const signed = t => (t < 0 ? '−' : '+') + Math.abs(t).toFixed(Math.abs(t) < 10 ? 2 : 1);
// One word and one colour for the tyres. wear: 0 new, 1 used up. Temperatures: a slick tyre works best at about 80 to 110 C (estimate).
G.tyreWord = t => { if (!t) return null; const w = Math.max(...t.wear), c = t.temp?.length ? t.temp.reduce((a, b) => a + b, 0) / t.temp.length : 90; return w > .85 ? ['Worn out', 'bad'] : c > (t.compound === 'wet' ? 95 : 125) ? ['Too hot', 'bad'] : w > .6 ? ['Worn', 'used'] : c < (t.compound === 'wet' ? 28 : 55) ? ['Cold', 'cold'] : ['Good', 'good']; };
const TYRE = { soft: 'Soft', hard: 'Hard', wet: 'Wet' };
const wearCls = w => w > .85 ? 'bad' : w > .6 ? 'used' : 'good', partCls = h => h < .35 ? 'bad' : h < .8 ? 'used' : 'ok';

G.makeRaceHud = (def, kind, X) => {
  const { esc, kb, clock, ord, spd, sunit, dist, css, html, settings, saveSettings, wirePads, tool, snd, layer, axes } = X, el = document.createElement('div'), car = kind === 'formula', laps = num(def.laps, 1), trial = def.kind === 'trial'; el.className = 'hud rc' + (car ? '' : ' plain');
  el.innerHTML = `<div class="twr box num"><div class="hd"><b class="pl"></b><span class="lapn"></span></div><ol></ol></div>
  <div class="topc num"><div class="lapt box"><b class="cur"></b><span class="sub"></span><div class="sect"><i></i><i></i><i></i></div></div><div class="bend box" hidden><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M27 36V20q0-7-7-7H11" fill="none" stroke="currentColor" stroke-width="6"/><path d="M14 3v20L2 13z" fill="currentColor"/></svg><b></b><span></span></div></div>
  <div class="tools">${car && !trial ? tool('pitstop', 'B', 'Pit stop', '<path d="M4 20V5h9q5 0 5 4.5t-5 4.5H8v6z" fill="none" stroke="currentColor" stroke-width="3"/>') : ''}${tool('camera', 'C', 'Camera', '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>')}${tool('mute', 'N', 'Sound', '<path d="M4 9v6h4l5 4V5L8 9z"/><path class="w" d="M17 9q2 3 0 6M20 6q4 6 0 12"/>')}${tool('pause', 'Esc', def.online ? 'Menu' : 'Pause', '<path d="M8 5v14M16 5v14" stroke-width="4"/>')}</div>
  <div class="mid"><div class="lights" role="img" aria-label="Starting lights" hidden><i></i><i></i><i></i><i></i><i></i></div><div class="wx box" hidden></div><div class="say box" role="status" hidden></div><button class="opt1" data-a="tyre" hidden></button><button class="opt1 skipq" data-a="skipq" hidden>${kb('G', 1)}<span>Skip qualifying</span></button><div class="count num" hidden></div></div>
  <div class="dash box num"><div class="revs"><i></i></div><div class="gr"><b></b><span>Gear</span></div><div class="v"><span></span><small></small></div>
  <div class="st"><svg viewBox="0 0 44 76" aria-hidden="true"><path class="p body" d="M18 12h8l2 22 6 8v16l-7 8H17l-7-8V42l6-8z"/><path class="p fw" d="M6 4h32v7H6z"/><path class="p rw" d="M9 68h26v6H9z"/><rect class="t t0" x="3" y="15" width="9" height="16" rx="3"/><rect class="t t1" x="32" y="15" width="9" height="16" rx="3"/><rect class="t t2" x="1" y="49" width="10" height="18" rx="3"/><rect class="t t3" x="33" y="49" width="10" height="18" rx="3"/></svg><div><b></b><span></span></div></div>
  <div class="bst"><span>${car ? 'Boost' : 'Battery'}</span><div class="bar"><i></i></div></div></div>
  <canvas class="mini" aria-label="Map around you"></canvas><div class="hints">${X.hintBar(kind)}</div>
  <div class="pads"><div class="pad steer" data-p="steer"><em>Steer</em><i></i></div>${car ? '<div class="pad hb boost" data-p="boost">Boost</div>' : '<div class="pad hb" data-p="hb">Slide</div>'}<div class="pad brake" data-p="brake">Brake</div><div class="pad gas" data-p="gas">Go</div><button class="pad rec" data-a="recover">Recover</button></div>`;
  layer.prepend(el); wirePads(el); const q = s => el.querySelector(s), E = { twr: q('.twr'), pl: q('.pl'), lapn: q('.lapn'), list: q('.twr ol'), cur: q('.cur'), sub: q('.lapt .sub'), sec: [...el.querySelectorAll('.sect i')], bend: q('.bend'), bb: q('.bend b'), bs: q('.bend span'), arr: q('.bend svg'), lights: q('.lights'), lt: [...el.querySelectorAll('.lights i')], say: q('.say'), wx: q('.wx'), skipt: q('.skipq span'), tyre: q('[data-a=tyre]'), skip: q('.skipq'), cnt: q('.count'), dash: q('.dash'), rev: q('.revs i'), gear: q('.gr b'), v: q('.v span'), u: q('.v small'), st: q('.st'), word: q('.st b'), sub2: q('.st span'), bst: q('.bst'), bi: q('.bst i'), map: q('.mini') };
  const parts = { body: q('.body'), fw: q('.fw'), rw: q('.rw'), t: [0, 1, 2, 3].map(i => q('.t' + i)) }, memo = new Map(), once = (e, v, f) => { if (memo.get(e) !== v) { memo.set(e, v); f(v); } }, T = (e, v) => once(e, v, t => e.textContent = t), Hm = (e, v) => once(e, v, t => e.innerHTML = t), hide = (e, h) => { if (e.hidden !== h) e.hidden = h; };
  const key = {}, C = (e, k, v) => once(key[k] ||= {}, v, () => e.setAttribute('class', v)), touch = () => html.classList.contains('touch'), ctx = E.map.getContext('2d');
  let mw = 0, last = 0, was = {}, stuck = 0, tip = 0, idle = 0, drove = 0, goT = 0, tip1 = null, warned = 0, was2 = false, redT = 0, tipT = 0, tipGap = 5, tw = 0, ev = {};
  const size = () => { const s = E.map.clientWidth || 150, r = Math.min(2, devicePixelRatio || 1); mw = s; E.map.width = E.map.height = s * r; ctx.setTransform(r, 0, 0, r, 0, 0); };
  const hints = () => { el.classList.toggle('nohint', !settings.hints); el.style.setProperty('--b', (settings.hints && !touch() ? q('.hints').offsetHeight : 0) + 'px'); };
  const tools = () => { q('[data-a=mute] .w').style.display = settings.muted ? 'none' : ''; q('[data-a=mute] span').textContent = settings.muted ? 'Sound off' : 'Sound'; };
  requestAnimationFrame(() => { size(); hints(); }); hints(); tools(); const pb = q('[data-a=pitstop]');

  const lines = new WeakMap(); let skip = false;                // the road is put together once, then only turned
  function map(p, head) {
    if (!mw || G.thrift && (skip = !skip)) return; const R = mw / 2, sc = R / clamp(170 + Math.abs(num(p.speed)) * 4, 170, 420), { ink, gr } = G.inks(), c = Math.cos(head), s = Math.sin(head), P = (x, z) => { const dx = x - p.x, dz = z - p.z; return [R + (dx * c - dz * s) * sc, R + (dx * s + dz * c) * sc]; };
    ctx.clearRect(0, 0, mw, mw); ctx.save(); ctx.beginPath(); ctx.arc(R, R, R, 0, 7); ctx.clip(); ctx.lineJoin = 'round';
    const road = (L, close, w, al, dash = []) => { if (!(L?.length > 1)) return; let q = lines.get(L); if (!q) { q = new Path2D(); L.forEach((a, i) => i ? q.lineTo(a[0], a[1]) : q.moveTo(a[0], a[1])); if (close) q.closePath(); lines.set(L, q); } ctx.save(); ctx.transform(c * sc, s * sc, -s * sc, c * sc, R - (p.x * c - p.z * s) * sc, R - (p.x * s + p.z * c) * sc); ctx.setLineDash(dash.map(v => v / sc)); ctx.strokeStyle = ink; ctx.globalAlpha = al; ctx.lineWidth = w / sc; ctx.stroke(q); ctx.restore(); };
    road(ev.data?.track?.pit?.pts, false, 2.5, .8, [4, 3]); road(ev.line, true, 6, .5);
    for (const u of ev.units || ev.rivals || []) { const v = u.vehicle; if (!v || v === p || u.gone) continue; const [x, y] = P(v.x, v.z); ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fillStyle = css(u.color ?? '#ccc'); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = gr; ctx.stroke(); }
    ctx.restore(); ctx.save(); ctx.translate(R, R); ctx.rotate(-wrap(num(p.yaw) - head)); ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7.5, 8); ctx.lineTo(0, 4); ctx.lineTo(-7.5, 8); ctx.closePath(); ctx.fillStyle = ink; ctx.fill(); ctx.strokeStyle = gr; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
  }
  // New things are explained once each, one at a time, when they first matter.
  const LESSONS = [
    ['rc-line', p => settings.help === 'full' && drove > 2.5, () => 'Follow the coloured line. Yellow: ease off. Red: brake'],
    ['rc-boost', p => p.boost?.store > .6 && drove > 14 && !ev.corner && p.speed > 25, () => touch() ? 'Hold <b>Boost</b> on a straight for extra power' : `Hold ${kb('Shift')} on a straight for extra power`],
    ['rc-draft', p => p.draft > .45 && p.speed > 35, () => 'The car ahead breaks the wind for you. Pull out late and pass'],
    ['rc-dirty', p => p.dirty > .4 && ev.corner && ev.corner.dist < 40 && drove > 40, () => 'Close behind a car you have less grip in bends. Leave a gap'],
    ['rc-pit', p => ev.weather?.dry !== false && ev.rules?.mayPit && !ev.rules.wantsPit && num(ev.lap) >= 2 && laps - num(ev.lap) >= 1 && !ev.corner, () => `${touch() ? 'Tap <b>Pit stop</b>' : `Press ${kb('B')}`} if you want new tyres. The line will lead you in`],
    ['rc-tyres', p => p.tyres && Math.max(...p.tyres.wear) > .5, () => 'Your tyres are wearing. The small car picture turns yellow, then red'],
    ['rc-ghost', () => ev.ghost?.active && drove > 4, () => 'The see-through car is your best lap']
  ];
  function lesson(p, dt) {
    if (tip1) { tipT -= dt; if (tipT > 0) return tip1; tip1 = null; tipGap = 7; } if ((tipGap -= dt) > 0) return ''; const l = LESSONS.find(([k, when]) => !settings.coached[k] && when(p)); if (!l) return ''; settings.coached[l[0]] = true; saveSettings(); tipT = 6; return tip1 = l[2]();
  }
  function tower() {
    const small = innerHeight < 480 || innerWidth < 560, rows = ev.rules?.tower?.(small ? 4 : 7) || []; if (trial || rows.length < 2) { hide(E.list, true); return; } hide(E.list, false);
    const quali = ev.phase === 'quali'; Hm(E.list, rows.map(r => `<li class="${r.player ? 'me' : ''}"><b>${r.place}</b><i class="dot" style="background:${css(r.color ?? '#ccc')}"></i><span>${esc(r.player ? 'You' : r.name)}</span><em>${esc(r.note || (r.gap == null ? '' : quali ? clock(r.gap, 1) : signed(r.gap).replace(/(\.\d)\d$/, '$1')))}</em></li>`).join(''));
  }
  function update(s) {
    ev = s.event || {}; const p = ev.player || s.player; if (!p) return; const now = performance.now(), dt = clamp((now - last) / 1000, 0, .25); last = now;
    const st = ev.state || 'running', run = st === 'running', head = num(s.camYaw, num(p.yaw)), sp = Math.abs(num(p.speed)), tm = ev.timing || {}, quali = ev.phase === 'quali';
    // car
    T(E.v, String(spd(sp))); T(E.u, sunit()); if (car) { T(E.gear, sp < .5 && st === 'countdown' ? 'N' : p.gear < 0 || p.gear === 0 ? 'R' : String(p.gear ?? '–')); const r = clamp(num(p.revs), 0, 1); E.rev.style.transform = `scaleX(${r.toFixed(2)})`; C(E.rev, 'rev', r > .93 ? 'hi' : r > .8 ? 'md' : ''); }
    const store = clamp(num(car ? p.boost?.store : p.energy, 1), 0, 1); E.bi.style.transform = `scaleX(${store.toFixed(3)})`; C(E.bst, 'bst', 'bst' + (p.boost?.on ? ' on' : '') + (store < .12 ? ' low' : ''));
    const H = p.health, w = G.tyreWord(p.tyres); C(parts.fw, 'fw', 'p fw ' + partCls(num(H?.fwing, 1))); C(parts.rw, 'rw', 'p rw ' + partCls(num(H?.rwing, 1))); C(parts.body, 'bd', 'p body ' + partCls(num(H?.body, 1)));
    parts.t.forEach((e, i) => C(e, 't' + i, `t t${i} ` + (num(H?.susp?.[i], 1) < .35 ? 'bad' : w?.[1] === 'cold' ? 'cold' : wearCls(num(p.tyres?.wear?.[i])))));
    const hurt = H && G.damageWord(H); T(E.word, hurt || (w ? w[0] : 'Car is fine')); T(E.sub2, hurt ? w ? 'Tyres: ' + w[0].toLowerCase() : '' : w ? TYRE[p.tyres.compound] + ' tyres' : ''); C(E.word, 'wd', hurt ? 'bad' : w?.[1] || 'good');
    // place, laps, times
    const n = ev.units?.filter(u => !u.left).length || (ev.rivals?.length || 0) + 1; if (trial) { T(E.pl, 'Time trial'); T(E.lapn, tm.best != null ? 'Best ' + clock(tm.best, 2) : 'Set your first time'); } else { Hm(E.pl, quali ? 'Qualifying' : `${ord(num(ev.place, 1))} <small>of ${n}</small>`); T(E.lapn, quali ? ev.rules?.tries ? `Lap ${ev.rules.tries.lap} of ${ev.rules.tries.of}, the best counts` : 'The best lap counts' : `Lap ${clamp(num(ev.lap, 1), 1, laps)} of ${laps}`); }
    if ((tw -= dt) <= 0) { tw = .25; tower(); }
    T(E.cur, clock(num(tm.lap), 1)); const dl = tm.delta; Hm(E.sub, tm.deleted ? '<em class="bad">Lap will not count</em>' : dl != null && run ? `<em class="${dl <= 0 ? 'up' : 'dn'}">${signed(dl)}</em> to your best` : tm.last != null ? `Last ${clock(tm.last, 1)}${tm.best != null && !trial ? `, best ${clock(tm.best, 1)}` : ''}` : 'This lap');
    E.sec.forEach((e, i) => { const q = tm.sectors?.[i]; C(e, 's' + i, q ? q.diff == null || q.diff <= 0 ? 'up' : 'dn' : i === (tm.sector || 0) ? 'now' : ''); T(e, q ? q.t.toFixed(1) : ''); });
    const b = run && settings.help !== 'off' && !ev.pit ? ev.corner : null; hide(E.bend, !b); if (b) { C(E.bend, 'bend', 'bend box' + (b.pit ? ' pit' : '') + (b.brake === 2 ? ' brk' : b.brake ? ' ease' : '')); once(E.arr, b.dir, d => E.arr.style.transform = d === 'right' ? 'scaleX(-1)' : ''); T(E.bb, `${Math.round(spd(b.speed) / 5) * 5} ${sunit()}`); T(E.bs, b.pit ? b.brake === 2 ? 'Brake for the pits' : b.dist < 25 ? `Turn ${b.dir} now` : `Pits ${b.dir} in ${dist(Math.round(b.dist / 10) * 10)}` : b.brake === 2 ? 'Brake' : b.brake ? 'Ease off' : b.dist < 12 ? (b.dir === 'left' ? 'Left bend' : 'Right bend') : `${b.dir === 'left' ? 'Left' : 'Right'} in ${dist(Math.round(b.dist / 10) * 10)}`); }
    map(p, head);
    // start: red lights, or 3 2 1 before a timed lap
    const L = ev.lights, cd = st === 'countdown'; hide(E.lights, !(cd && L)); if (cd && L) E.lt.forEach((e, i) => C(e, 'l' + i, i < L.on ? 'on' : '')); const cn = cd && !L ? Math.max(1, Math.ceil(num(ev.countdown))) : null;
    if (cd && (L ? L.on : cn) !== was.cn && (L ? L.on : true)) snd('count'); if (run && was.st === 'countdown') { snd('go'); goT = now + 900; } const ct = cn ? String(cn) : now < goT ? 'Go' : ''; T(E.cnt, ct); hide(E.cnt, !ct);
    if (run && was.st === 'running') { if (ev.lap > was.lap) snd('lap'); else if ((tm.sector || 0) > (was.sec || 0)) snd('gate'); if (ev.wrongWay && !was.ww) snd('wrong'); } was = { st, cn: L ? L.on : cn, lap: ev.lap, sec: tm.sector || 0, ww: ev.wrongWay };
    // braking point: two short beeps, again every half second while you are still far too fast, and for a newcomer the word with its key
    const red = run && b && b.brake === 2 && p.state !== 'crashed'; if (red && !(num(s.input?.brake) > .3) && now - warned > (was2 ? 500 : 0)) { snd('brake'); warned = now; } if (red && !was2) redT = now; if (was2 && !red && now - redT > 250) { settings.braked = num(settings.braked) + 1; if (settings.braked < 13) saveSettings(); } was2 = red; const shout = red && settings.help === 'full' && num(settings.braked) < 12;
    if (pb) { hide(pb, !ev.rules?.mayPit); C(pb, 'pb', 'tool' + (ev.rules?.wantsPit ? ' on' : '')); }
    // choices: tyres before the start and in the pit lane, skip qualifying
    const pit = ev.pit, choose = car && ev.phase === 'race' && p.service && (cd || pit && pit.stage !== 'leave'), nt = cd ? p.tyres?.compound : pit?.tyre; ask = choose && (cd ? !L || L.on < 3 : pit.stage === 'lane' && pit.dist > 80); hide(E.tyre, !ask); if (ask) Hm(E.tyre, `<span>${cd ? 'You have' : 'You will get'} <b>${(TYRE[nt] || 'Soft').toLowerCase()} tyres</b>.</span>${kb('T', 1)}<span>${touch() ? 'Tap for' : 'Change to'} ${nt === 'hard' && ev.weather && !ev.weather.dry ? 'wet (for rain)' : nt === 'hard' || nt === 'wet' ? 'soft (faster)' : 'hard (last longer)'}</span>`);
    // one message at a time, most urgent first
    const u = p.q ? 1 - 2 * (p.q[0] ** 2 + p.q[2] ** 2) : 1, press = num(s.input?.gas) || num(s.input?.brake); if (run) { drove += sp > 3 ? dt : 0; idle = sp < 1.5 && !press ? idle + dt : 0; stuck = p.state === 'crashed' || ev.units?.find(q => q.player)?.free > 0 ? 0 : sp < .8 && press && !pit ? stuck + dt : sp > 2 ? 0 : stuck; tip = u < .35 && sp < 4 ? tip + dt : 0; }
    const R1 = touch() ? 'Tap <b>Recover</b>' : `Press ${kb('R')}`, B1 = touch() ? 'Tap <b>Pit stop</b>' : `Press ${kb('B')}`; let m = '', c = '';
    if (cd) m = L ? settings.help === 'full' ? touch() ? 'Hold Go. The car leaves by itself when the lights go out' : `Hold ${kb('W')}. The car leaves when the red lights go out` : 'Wait. Go when the red lights go out' : touch() ? 'Hold Go to drive when it says Go' : `When it says Go, hold ${kb('W')} to drive`;
    if (ask) m = ''; const wl = cd && !trial ? X.skyLine?.(ev.weather) || '' : ''; Hm(E.wx, wl); hide(E.wx, !wl);
    if (cd && /lights went out/.test(ev.message || '')) { m = esc(ev.message); c = 'bad'; }
    else if (p.state === 'crashed') { m = `${esc(p.why || 'You crashed.')} ${R1} to carry on`; c = 'bad'; } else if (tip > .6) { m = `${R1} to get back on your wheels`; c = 'key'; } else if (stuck > 2) { m = `Stuck? ${R1} to get going again`; c = 'key'; }
    else if (run && ev.wrongWay) { m = 'Wrong way. Turn around'; c = 'bad'; } else if (shout) { m = touch() ? 'Hold <b>Brake</b>' : `Brake! Hold ${kb('S')}`; c = 'bad big'; } else if (run && idle > 1.4 && !pit) m = touch() ? 'Hold Go to drive' : `Hold ${kb('W')} to drive`;
    else if (!cd && !ask && ev.message) { m = esc(ev.message).replace('Use Recover (R)', R1).replace(/Press (Pit stop \(B\)|B(?= for))/, B1); if (ev.flag && ev.message === ev.flag.text) c = 'fl ' + ev.flag.kind; else if (/seconds are added|will not count|Warning|broken|worn out/.test(ev.message)) c = 'key'; } else if (run && !ask) m = lesson(p, dt);
    if (quali) T(E.skipt, ev.rules?.tries?.best != null ? 'Start the race with your time' : 'Skip qualifying'); hide(E.skip, !(quali && !ev.quali) || !!m); Hm(E.say, m); hide(E.say, !m); C(E.say, 'say', 'say ' + (c || 'box'));
  }
  return { el, def, kind, update, size, hints, tools, tyre: () => ev.rules?.nextTyre?.(), skipq: () => ev.rules?.skipQuali?.(), pitstop: () => ev.rules?.wantPit?.(), reset() { stuck = tip = idle = drove = goT = tw = 0; was = {}; tip1 = null; warned = redT = 0; was2 = false; } };
};

// The classification after a race, as a table. X: esc, clock, ord, css
G.raceTable = (t, laps, X) => {
  const { esc, clock, css } = X, note = q => q.status === 'retired' ? 'Out' : q.status === 'not finished' ? 'Not finished' : q.lapsDown ? `${q.lapsDown} lap${q.lapsDown > 1 ? 's' : ''} behind` : q.gap ? '+' + q.gap.toFixed(q.gap < 100 ? 1 : 0) + ' s' : clock(q.time, 1), pits = t.some(q => q.stops), pen = t.some(q => q.penalty);
  return `<table class="table rct"><thead><tr><th></th><th>Driver</th><th>Time</th><th>Best lap</th><th class="xs">Started</th>${pits ? '<th class="xs">Stops</th>' : ''}${pen ? '<th>Penalty</th>' : ''}</tr></thead><tbody>${t.map(q => `<tr class="${q.player ? 'me' : ''}"><td>${q.place}</td><td><i class="dot" style="background:${css(q.color ?? '#ccc')}"></i>${esc(q.player ? 'You' : q.name)}</td><td>${q.projected ? 'about ' : ''}${note(q)}</td><td class="${q.fastest ? 'fast' : ''}">${q.bestLap != null ? clock(q.bestLap, 1) : '–'}${q.fastest ? '<small> fastest</small>' : ''}</td><td class="xs">${q.grid}</td>${pits ? `<td class="xs">${q.stops || 0}</td>` : ''}${pen ? `<td>${q.penalty ? '+' + q.penalty + ' s' : ''}</td>` : ''}</tr>`).join('')}</tbody></table>`;
};
}
