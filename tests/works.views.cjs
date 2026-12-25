const ship = a => { const s = stage(a.w, a.az ?? .8, a.el ?? .6), q = G.makeShip(a.id, { landed: !!a.landed }); s.add(q.root); q.update(1, { thrust: a.th || 0, rho: s.userData.rho, ...a.st }); for (const m of a.men || []) man(s, ...m); if (a.y) q.root.position.y = a.y; const o = snap(s, a.p, a.t, a.fov); return { ...o, model: q.tris, far: q.farTris }; };
module.exports = { ships: [
  ['dabchick', ship, { id: 'dabchick', w: 'moon', landed: 1, p: [-9, 4.5, -13], t: [0, 3.8, 0], az: -2.2, men: [[-3.5, -5]] }],
  ['dabchick-back', ship, { id: 'dabchick', w: 'moon', landed: 1, p: [9, 3, 12], t: [0, 3.8, 0], az: .2, men: [[1.6, 5]] }],
  ['stonecurlew', ship, { id: 'stonecurlew', w: 'mars', landed: 1, p: [30, 8, 62], t: [0, 24, 0], fov: 46, az: 1.2, men: [[3, 14], [-6, 16]] }],
  ['stonecurlew-base', ship, { id: 'stonecurlew', w: 'mars', landed: 1, p: [15, 2.2, 23], t: [0, 7, 0], fov: 55, az: .9, men: [[2.4, 11]] }],
  ['stonecurlew-flight', ship, { id: 'stonecurlew', w: 'space', p: [45, -18, 75], t: [0, 17, 0], fov: 46, th: 1, az: 1, st: { shield: 1 } }],
  ['eider', ship, { id: 'eider', w: 'space', p: [62, 38, 62], t: [0, 0, 0], fov: 46, th: 1, az: .9, men: [[4, 24, 6]] }],
  ['godwit', ship, { id: 'godwit', w: 'space', p: [95, 32, 70], t: [0, 0, 0], fov: 46, th: 1, az: 1.2 }],
  ['godwit-near', ship, { id: 'godwit', w: 'space', p: [32, 14, -52], t: [0, 0, -18], fov: 50, az: 1.6, men: [[4, -26, 5]] }],
  ['dipper', ship, { id: 'dipper', w: 'titan', landed: 1, p: [-17, 5, -19], t: [0, 2.6, 0], az: -2, men: [[-4.4, -11]] }],
  ['dipper-back', ship, { id: 'dipper', w: 'titan', landed: 1, p: [14, 8, 20], t: [0, 2.6, 1], az: .6, men: [[1.5, 10.5]] }],
  ['whimbrel', ship, { id: 'whimbrel', w: 'space', p: [230, 90, -250], t: [0, 0, 5], fov: 46, th: .6, az: 2 }],
  ['whimbrel-back', ship, { id: 'whimbrel', w: 'space', p: [180, 60, 210], t: [0, 0, 30], fov: 46, th: 1, az: 1 }],
] };
const launch = a => { sunSpan = 160; const s = stage(a.w, a.az ?? .8, .7), L = G.makeLaunch(a.id, { world: a.w, count: 1 }), v = G.makeLaunchView(L, s); while (L.t < a.at) { L.step(1 / 30); v.update(1 / 30, cam); } for (const m of a.men || []) man(s, ...m); cam.fov = a.fov || 45; v.update(0, cam); const P = new THREE.Vector3(0, L.alt * (a.follow ?? .6), 0); return { ...snap(s, a.p, [P.x, P.y + (a.ty || 12), P.z], a.fov || 45), alt: L.alt, text: L.caption(), at: L.at(a.p[0]) }; };
module.exports.launch = [
  ['launch-moon-3', launch, { id: 'stonecurlew', w: 'moon', at: 3, p: [150, 6, 130], men: [[140, 122]] }],
  ['launch-moon-7', launch, { id: 'stonecurlew', w: 'moon', at: 7, p: [230, 10, 160], follow: .5 }],
  ['launch-hopper', launch, { id: 'dabchick', w: 'moon', at: 4, p: [40, 4, 30], ty: 3, men: [[33, 26]] }],
  ['launch-mars-3', launch, { id: 'stonecurlew', w: 'mars', at: 3.4, p: [150, 6, 130], men: [[140, 122]] }],
  ['launch-mars-9', launch, { id: 'stonecurlew', w: 'mars', at: 9, p: [260, 12, 200], follow: .6 }],
  ['launch-titan', launch, { id: 'dipper', w: 'titan', at: 18, p: [38, 5, 30], ty: 3 }],
];
// the factory: camera positions are in its own frame (x along the hall, z to the front door)
const hall = a => { sunSpan = 60; if (!window.F0) { const s = stage('moon', a.az ?? 1.4, .45), f = G.makeFactory({ seed: 5 }), v = G.makeFactoryView(f, s, null); G.placeFactory({ x: 0, z: 0, yaw: 0 }); for (let i = 0; i < 1500; i++) f.step(.1); window.F0 = { s, f, v }; for (let i = 0; i < 40; i++) { f.step(.05); v.update(.05, { x: 0, z: 0 }); } for (const m of [[-24, 24], [-20, 26], [-9, .6], [1, -1], [22.6, .6]]) man(s, m[0], m[1], .05); } const { s, f, v } = F0; if (a.test) f.test({ name: 'Pip', duties: a.test, design: { frame: 'stilt', arms: 'light', tool: 'hands', battery: 'medium', ballast: 'none' } }); v.design = a.design || null; for (let t = 0; t < (a.run || 3); t += .05) { f.step(.05); cam.position.set(...a.p); v.update(.05, { x: 0, z: 0 }, cam); } return { ...snap(s, a.p, a.t, a.fov || 60), all: v.tris, text: a.d ? f.demos[a.d].text : '', line: f.line.map(j => j.at).join() }; };
module.exports.factory = [
  ['factory-out', hall, { p: [-48, 13, 58], t: [-4, 3, 0], fov: 45 }],
  ['factory-door', hall, { p: [-20, 1.8, 33], t: [-22, 3, 14], fov: 60 }],
  ['factory-back', hall, { p: [52, 24, -48], t: [0, 3, 0], fov: 45 }],
  ['factory-lobby', hall, { p: [-26.5, 1.7, 13], t: [-14, 1.8, -6], fov: 68 }],
  ['factory-line', hall, { p: [-14, 2.0, -.6], t: [-6, 1.2, -9], fov: 65 }],
  ['factory-cell', hall, { p: [-15.6, 1.8, -2.6], t: [-18.6, 1.1, -8], fov: 60 }],
  ['factory-hall', hall, { p: [-20, 3.6, 0], t: [10, 1.5, 0], fov: 70 }],
  ['factory-sort', hall, { p: [-16.2, 1.7, 4.2], t: [-17, 1.5, 9.5], fov: 55, d: 'sort' }],
  ['factory-fault', hall, { p: [-8.0, 1.7, 5.0], t: [-8.5, 1.5, 9.5], fov: 55, d: 'fault' }],
  ['factory-grip', hall, { p: [.6, 1.6, 6.4], t: [0, 1.3, 9.5], fov: 55, d: 'grip', run: 1.8 }],
  ['factory-push', hall, { p: [10, 1.7, 2.6], t: [9.2, 1.4, 9], fov: 55, d: 'push', run: 5 }],
  ['factory-carry', hall, { p: [21, 1.7, -2.0], t: [23, 1.3, -9.6], fov: 65, d: 'carry', run: 6 }],
  ['factory-gallery', hall, { p: [-25.4, 1.7, 6], t: [-31, 1.1, 9], fov: 62 }],
  ['factory-bench', hall, { p: [26, 1.7, 4.6], t: [27, 1.4, 10], fov: 68, design: { frame: 'clog', arms: 'light', tool: 'drums', battery: 'medium', ballast: 'b100' } }],
  ['factory-test', hall, { p: [24, 1.8, -.2], t: [24.6, 1, -5], fov: 70, test: ['tell', 'orders', 'people', 'home', 'self', 'work'], run: 2.4 }],
];
module.exports.memory = [['factory-memory', () => { const s = stage('moon'), f = G.makeFactory({ seed: 5 }), v = G.makeFactoryView(f, s, null), F = G.FACTORY, at = { x: F.x, z: F.z }, away = { x: F.x + 900, z: F.z }, out = []; for (let i = 0; i < 4; i++) { for (let k = 0; k < 30; k++) { f.step(1); v.update(.05, at); } snap(s, [40, 20, 60], [0, 0, 0]); const a = R.info.memory.geometries; v.update(.05, away); snap(s, [40, 20, 60], [0, 0, 0]); out.push([a, R.info.memory.geometries, R.info.memory.textures]); } return out; }, {}]];
