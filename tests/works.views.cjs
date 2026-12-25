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
