(async () => {
const $ = id => document.getElementById(id), { V, WORLDS, Craft, maxThrust, rpmLimit, vt } = Sim;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fail = m => { $('go').textContent = 'Could not start'; $('start').querySelector('p').textContent = m; };

// ---------- load ----------
const files = { h: 'height.png', hf: 'height-far.png', g: 'ground.jpg', gf: 'ground-far.jpg' }, total = 5060539;
let got = 0;
async function grab(url) {
  const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status);
  const rd = r.body.getReader(), parts = [];
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length;
    $('go').textContent = `Loading terrain, ${Math.min(99, Math.round(got / total * 100))}%`; }
  return createImageBitmap(new Blob(parts, { type: url.endsWith('png') ? 'image/png' : 'image/jpeg' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
let THREE, img = {};
try {
  const [t, ...b] = await Promise.all([import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js'), ...Object.values(files).map(grab)]);
  THREE = t; Object.keys(files).forEach((k, i) => img[k] = b[i]);
} catch (e) { console.error(e); return fail('The terrain or the 3D library did not load. Check the connection and reload the page.'); }

function heights(bmp, base, step) {
  const c = document.createElement('canvas'); c.width = c.height = bmp.width;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.width).data, o = new Float32Array(c.width ** 2);
  for (let i = 0; i < o.length; i++) o[i] = base + (d[i * 4] * 256 + d[i * 4 + 1]) * step;
  return o;
}
const N = 1536, S = 2, HALF = N * S / 2, Y0 = -2550;          // near grid; world y = elevation - Y0
const H = heights(img.h, -2600 - Y0, .01), NF = 320, SF = 48, HF = heights(img.hf, -2700 - Y0, .02);
function ground(x, z) {                                        // same triangles as the mesh
  let i = Math.min(N - 1.001, Math.max(0, x / S + N / 2 - .5)), j = Math.min(N - 1.001, Math.max(0, z / S + N / 2 - .5));
  const a = i | 0, b = j | 0; i -= a; j -= b;
  const k = b * N + a, h00 = H[k], h10 = H[k + 1], h01 = H[k + N], h11 = H[k + N + 1];
  return i + j < 1 ? h00 + i * (h10 - h00) + j * (h01 - h00) : h11 + (1 - i) * (h01 - h11) + (1 - j) * (h10 - h11);
}

// ---------- renderer ----------
let R; try { R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { return fail('This browser has WebGL turned off, so the 3D view cannot run.'); }
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, .12, 16000);
const HAZE = new THREE.Color(0xc99a6e); 
const SKYF = `vec3 skyCol(vec3 n){float c=max(dot(n,SUNV),0.);vec3 k=mix(HZV,ZNV,smoothstep(.02,.75,n.y));return k+vec3(.42,.46,.52)*pow(c,24.)*.55+vec3(.3,.24,.18)*pow(c,5.)*.35;}`;
const az = 255 * Math.PI / 180, el = 36 * Math.PI / 180;       // sun: west-southwest, as in the satellite photo
const SUN = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
const sun = new THREE.DirectionalLight(0xffe3c2, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 160 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
scene.add(sun, sun.target, new THREE.HemisphereLight(0xe2b78f, 0x8a5233, 2.3));

const glv = v => `vec3(${v.map(n => n.toFixed(5)).join()})`, SKY = SKYF.replace('SUNV', glv(SUN.toArray())).replace('HZV', glv(HAZE.toArray())).replace('ZNV', glv(new THREE.Color(0x8a6549).toArray()));
const sky = new THREE.Mesh(new THREE.SphereGeometry(12000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;${SKY}void main(){vec3 n=normalize(d);vec3 k=skyCol(n)+vec3(9.,8.6,8.)*smoothstep(.99998,.999986,dot(n,${glv(SUN.toArray())}));gl_FragColor=vec4(k,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }` })); sky.renderOrder = -1;
{ const pm = new THREE.PMREMGenerator(R), es = new THREE.Scene(), fl = new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8a4c2a })); fl.position.y = -20; es.add(sky, fl); scene.environment = pm.fromScene(es, 0, 1, 20000).texture; }   // what the metal reflects
scene.add(sky);

// ---------- terrain ----------
// Normals and long cast shadows are baked from the full 2 m grid, so distant meshes can be coarse.
const nrm = new Uint8Array(N * N * 4);
{ const sh = new Float32Array(N), nx = new Float32Array(N), stepZ = -SUN.z / SUN.x, drop = S * Math.hypot(1, stepZ) * Math.tan(el);
  for (let i = 0; i < N; i++) {                                // sweep eastward, away from the sun
    for (let j = 0; j < N; j++) {
      const q = Math.min(N - 1.01, Math.max(0, j + stepZ)), a = q | 0, prev = i ? sh[a] + (q - a) * (sh[Math.min(N - 1, a + 1)] - sh[a]) - drop : -1e9;
      const k = j * N + i, h = H[k], l = 1 - Math.min(1, Math.max(0, (prev - h) / 1.2)); nx[j] = Math.max(h, prev);
      const gx = (H[k + (i < N - 1)] - H[k - (i > 0)]) / (2 * S), gz = (H[k + (j < N - 1 ? N : 0)] - H[k - (j > 0 ? N : 0)]) / (2 * S), m = 1 / Math.hypot(gx, 1, gz);
      nrm[k * 4] = 127.5 - gx * m * 127.5; nrm[k * 4 + 1] = m * 255; nrm[k * 4 + 2] = 127.5 - gz * m * 127.5; nrm[k * 4 + 3] = l * 255;
    } sh.set(nx); } }
const aniso = Math.min(8, R.capabilities.getMaxAnisotropy());
const tex = (t, rep) => { t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.flipY = false; t.needsUpdate = true; return t; };
const tN = tex(new THREE.DataTexture(nrm, N, N)), tG = tex(new THREE.Texture(img.g)), tF = tex(new THREE.Texture(img.gf));
// Fine soil: tiling noise, normal in rg and brightness in b
const tD = (() => { const n = 256, h = new Float32Array(n * n); let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (const [f, a] of [[8, .5], [16, .35], [32, .3], [64, .26], [128, .22]]) { const g = Array.from({ length: f * f }, rnd);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let u = x * f / n, v = y * f / n; const i = u | 0, j = v | 0; u -= i; v -= j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const p = (a, b) => g[(b % f) * f + a % f]; h[y * n + x] += a * ((p(i, j) * (1 - u) + p(i + 1, j) * u) * (1 - v) + (p(i, j + 1) * (1 - u) + p(i + 1, j + 1) * u) * v - .5); } }
  const d = new Uint8Array(n * n * 4), at = (x, y) => h[(y & 255) * n + (x & 255)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; d[k] = 128 - (at(x + 1, y) - at(x - 1, y)) * 260; d[k + 1] = 128 - (at(x, y + 1) - at(x, y - 1)) * 260; d[k + 2] = 128 + at(x, y) * 150; d[k + 3] = 255; }
  return tex(new THREE.DataTexture(d, n, n), true); })();
const TINT = `vec3 soil(float a){return mix(vec3(.085,.040,.022),vec3(.62,.345,.185),pow(clamp(a,0.,1.),1.15));}`;
const dentU = { value: new THREE.Vector3(0, 0, 0) };
function groundMat(near, patch) {
  const m = new THREE.MeshLambertMaterial({ side: near ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tN: { value: tN }, tG: { value: near ? tG : tF }, tD: { value: tD }, dent: dentU });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp,dn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=position;dn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wp,dn;uniform vec3 dent;uniform sampler2D tN,tG,tD;float lit=1.;\n${TINT}${SKY}`).replace('#include <tonemapping_fragment>', `{vec3 v=wp-cameraPosition;float q=length(v)*.00031;v.y=max(v.y,0.);gl_FragColor.rgb=mix(skyCol(normalize(v)),gl_FragColor.rgb,exp(-q*q));}\n#include <tonemapping_fragment>`);
    s.fragmentShader = near ? s.fragmentShader
      .replace('#include <map_fragment>', `${patch ? '' : 'if(distance(wp.xz,dent.xy)<dent.z)discard;'}vec2 uv=wp.xz/${(N * S).toFixed(1)}+.5;float dist=distance(wp,cameraPosition);float a=texture2D(tG,uv).r;
       vec3 d1=texture2D(tD,wp.xz*.021).rgb-.5,d2=texture2D(tD,wp.zx*.17+.3).rgb-.5,d3=texture2D(tD,wp.xz*1.1).rgb-.5;
       float f1=exp(-dist*.003),f2=exp(-dist*.022),f3=exp(-dist*.13);
       a=a*1.05+d1.b*.13*f1+d2.b*.17*f2+d3.b*.2*f3;${patch ? 'a*=1.-.5*dn.y;' : ''}diffuseColor.rgb=soil(a);vec4 nt=texture2D(tN,uv);lit=nt.a;`)
      .replace('#include <normal_fragment_begin>', `vec3 wn=normalize(vec3(nt.r*2.-1.,nt.g,nt.b*2.-1.));
       wn.xz+=d1.xy*.35*f1+vec2(d2.y,d2.x)*.6*f2+d3.xy*.75*f3;${patch ? 'wn.xz+=dn.xz*2.;' : ''}vec3 normal=normalize((viewMatrix*vec4(wn,0.)).xyz);vec3 nonPerturbedNormal=normal;`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=lit;')
      : s.fragmentShader.replace('#include <map_fragment>', `if(max(abs(wp.x),abs(wp.z))<${(HALF - 2).toFixed(1)})discard;diffuseColor.rgb=soil(texture2D(tG,wp.xz/${(NF * SF).toFixed(1)}+.5).r*.92);`);
  };
  m.customProgramCacheKey = () => patch ? 'patch' : near ? 'near' : 'far'; return m;
}
const chunks = [], CN = 128, lods = [1, 2, 4, 8].map(st => { const ix = [], w = CN + 1;
  for (let j = 0; j < CN; j += st) for (let i = 0; i < CN; i += st) { const a = j * w + i, b = a + st, c = a + st * w, d = c + st; ix.push(a, c, b, b, c, d); }
  const edge = (e, f, flip) => { for (let i = 0; i < CN; i += st) { const a = f(i), b = f(i + st), c = w * w + e * w + i, d = c + st; flip ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); } };
  edge(0, i => i, true); edge(1, i => CN * w + i, false); edge(2, i => i * w, false); edge(3, i => i * w + CN, true);
  return new THREE.BufferAttribute(new Uint16Array(ix), 1); });
{ const mat = groundMat(true), w = CN + 1;
  for (let cj = 0; cj < N / CN; cj++) for (let ci = 0; ci < N / CN; ci++) {
    const p = new Float32Array((w * w + 4 * w) * 3); let lo = 1e9, hi = -1e9;
    const put = (k, i, j, dn) => { const a = Math.min(N - 1, ci * CN + i), b = Math.min(N - 1, cj * CN + j), h = H[b * N + a]; lo = Math.min(lo, h - dn); hi = Math.max(hi, h);
      p[k * 3] = (a - N / 2 + .5) * S; p[k * 3 + 1] = h - dn; p[k * 3 + 2] = (b - N / 2 + .5) * S; };
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) put(j * w + i, i, j, 0);
    for (let i = 0; i < w; i++) { put(w * w + i, i, 0, 9); put(w * w + w + i, i, CN, 9); put(w * w + 2 * w + i, 0, i, 9); put(w * w + 3 * w + i, CN, i, 9); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(lods[3]);
    // Lambert needs a normal attribute even though the shader replaces it
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(p.length).fill(0), 3, true));
    const cx = (ci * CN + CN / 2 - N / 2) * S, cz = (cj * CN + CN / 2 - N / 2) * S;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (lo + hi) / 2, cz), Math.hypot(CN * S * .72, (hi - lo) / 2));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); chunks.push({ m, cx, cz, l: 3 });
  }
  const g = new THREE.PlaneGeometry(NF * SF - SF, NF * SF - SF, NF - 1, NF - 1).rotateX(-Math.PI / 2), q = g.attributes.position;
  for (let i = 0; i < q.count; i++) { const e = Math.max(Math.abs(q.getX(i)), Math.abs(q.getZ(i))); q.setY(i, HF[i] - 7 * Math.max(0, 1 - Math.max(0, e - HALF) / 350)); }   // tuck under the near map's edge
  g.computeVertexNormals(); g.computeBoundingSphere(); scene.add(new THREE.Mesh(g, groundMat(false)));
}
function lod(x, z) { for (const c of chunks) { const d = Math.hypot(c.cx - x, c.cz - z), l = d < 330 ? 0 : d < 700 ? 1 : d < 1350 ? 2 : 3; if (l !== c.l) { c.l = l; c.m.geometry.setIndex(lods[l]); } } }

// ---------- rocks (decoration) ----------
const rnd2 = (a, b, k) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(k, 2147483629); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const RC = 2600, rocks = [0, 1, 2].map(s => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = .78 + .28 * Math.sin(v.x * 3.1 + s * 5) * Math.cos(v.y * 2.7 + s) + .16 * Math.sin(v.z * 6.3 + s * 3 + v.x * 4);
    v.multiplyScalar(f); v.y = Math.max(-.3, v.y * .66); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), RC);
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; });
let rockKey = '', pads = [];
function placeRocks(x, z) {
  const C = 5, ci = Math.round(x / C), cj = Math.round(z / C), key = ci + ',' + cj; if (key === rockKey) return; rockKey = key;
  const n = [0, 0, 0], M = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), sc = new THREE.Vector3(), E = new THREE.Euler(), col = new THREE.Color();
  for (let j = cj - 22; j <= cj + 22; j++) for (let i = ci - 22; i <= ci + 22; i++) for (let k = 0; k < 4; k++) {
    const u = rnd2(i, j, k * 5 + 1), r = .028 / Math.pow(1 - u * .985, .62), px = (i + rnd2(i, j, k * 5 + 2)) * C, pz = (j + rnd2(i, j, k * 5 + 3)) * C, d = Math.hypot(px - x, pz - z);
    if (d > 105 || r < d * .0016 || pads.some(p => Math.hypot(px - p[0], pz - p[1]) < 3.5)) continue;
    const t = (rnd2(i, j, k * 5 + 4) * 3) | 0; if (n[t] >= RC) continue;
    E.set(0, u * 40, 0); P.set(px, ground(px, pz) - r * .06, pz); sc.set(r, r * (.7 + .5 * rnd2(i, j, k * 5 + 5)), r * .85);
    M.compose(P, q.setFromEuler(E), sc); rocks[t].setMatrixAt(n[t], M); const b = .55 + .5 * rnd2(j, i, k); rocks[t].setColorAt(n[t], col.setRGB(.30 * b, .165 * b, .105 * b)); n[t]++;
  }
  rocks.forEach((m, t) => { m.count = n[t]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
}

// ---------- helicopter, true size in metres ----------
const heli = new THREE.Group(), lean = new THREE.Group(); heli.add(lean); scene.add(heli);
const M = (c, r = .6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const foil = M(0xb9b4ad, .38, .75), dark = M(0x1c1d20, .5, .2), alu = M(0xcfd2d6, .35, .8), pv = M(0x141a38, .22, .4), gold = M(0xb98a3c, .35, .8);
const add = (g, m, x, y, z, par = lean) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; par.add(o); return o; };
const box = (a, b, c) => new THREE.BoxGeometry(a, b, c), cyl = (r, h, r2 = r, n = 16) => new THREE.CylinderGeometry(r, r2, h, n);
add(box(.136, .163, .195), foil, 0, .205, 0); add(box(.14, .012, .199), gold, 0, .15, 0); add(box(.14, .012, .199), gold, 0, .262, 0);
add(box(.07, .05, .006), dark, 0, .2, -.1); add(cyl(.012, .012), dark, .015, .2, -.105).rotation.x = Math.PI / 2; add(cyl(.009, .01), alu, -.02, .2, -.105).rotation.x = Math.PI / 2;
add(cyl(.011, .23), alu, 0, .37, 0); add(box(.165, .006, .425), alu, 0, .478, 0);
for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) add(box(.074, .003, .078), pv, -.04 + j * .08, .4825, -.164 + i * .082);
add(cyl(.0012, .09, .0012, 6), dark, .04, .52, .19);
for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, A = new THREE.Vector3(Math.sin(a) * .07, .285, Math.cos(a) * .07), B = new THREE.Vector3(Math.sin(a) * .34, .012, Math.cos(a) * .34), d = B.clone().sub(A);
  const l = add(cyl(.0055, d.length(), .0042, 8), dark, 0, 0, 0); l.position.copy(A).addScaledVector(d, .5); l.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  add(new THREE.SphereGeometry(.014, 12, 8), alu, B.x, B.y, B.z); }
const bs = new THREE.Shape(); bs.moveTo(.03, -.012); bs.bezierCurveTo(.12, -.02, .16, -.045, .26, -.043); bs.bezierCurveTo(.4, -.04, .52, -.028, .6, -.012); bs.lineTo(.605, .006); bs.bezierCurveTo(.5, .02, .3, .026, .2, .024); bs.bezierCurveTo(.12, .022, .08, .012, .03, .012);
const bg = new THREE.ExtrudeGeometry(bs, { depth: .004, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2);
const blur = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 8, 128, 128, 127);
  g.addColorStop(0, 'rgba(20,20,24,.5)'); g.addColorStop(.4, 'rgba(24,24,28,.34)'); g.addColorStop(.9, 'rgba(30,30,34,.2)'); g.addColorStop(.965, 'rgba(230,220,205,.34)'); g.addColorStop(1, 'rgba(30,30,34,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const rotors = [.335, .425].map((y, i) => { const r = new THREE.Group(); r.position.y = y; lean.add(r); add(cyl(.022, .024), dark, 0, 0, 0, r);
  const bm = M(0x17181b, .45, .1); bm.transparent = true; bm.side = THREE.DoubleSide; for (let k = 0; k < 2; k++) { const b = add(bg, bm, 0, 0, 0, r); b.rotation.y = k * Math.PI; if (i) b.scale.z = -1; }
  const d = new THREE.Mesh(new THREE.CircleGeometry(.608, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blur, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 })); d.position.y = y; lean.add(d); return { r, bm, d }; });

// ---------- the controller you hold: its own small scene, drawn over the world ----------
const cs = new THREE.Scene(), cc = new THREE.PerspectiveCamera(32, 1, .1, 50), pad = new THREE.Group(); cs.environment = scene.environment; cs.add(pad); cc.position.z = 8;
{ const k = new THREE.DirectionalLight(0xffe3c2, 2.6); k.position.set(-3, 5, 4); cs.add(k, new THREE.HemisphereLight(0xe2b78f, 0x8a5233, .7)); }
const feed = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType, samples: 4 }), feedCam = new THREE.PerspectiveCamera(70, 16 / 9, .1, 16000);
const sc2 = document.createElement('canvas'); sc2.width = 768; sc2.height = 432; const sx = sc2.getContext('2d'), sT = new THREE.CanvasTexture(sc2); sT.colorSpace = THREE.SRGBColorSpace; sT.anisotropy = 4;
const sticks = [];
{ const shell = M(0x2a2c30, .55, .1), trim = M(0x15161a, .45, .2), met = M(0xb9bdc4, .3, .9), rub = M(0x101114, .85), lamp = c => new THREE.MeshBasicMaterial({ color: c }), suit = M(0xd9d4cb, .9), cuff = M(0xc4552d, .7), palm = M(0x55585e, .9);
  const at = (g, m, x, y, z, p = pad) => add(g, m, x, y, z, p), flatC = (r, h, n = 40) => new THREE.CylinderGeometry(r, r, h, n).rotateX(Math.PI / 2);
  const rr = (w, h, q) => { const a = new THREE.Shape(), x = -w / 2, y = -h / 2; a.moveTo(x + q, y); a.lineTo(x + w - q, y); a.quadraticCurveTo(x + w, y, x + w, y + q); a.lineTo(x + w, y + h - q); a.quadraticCurveTo(x + w, y + h, x + w - q, y + h); a.lineTo(x + q, y + h); a.quadraticCurveTo(x, y + h, x, y + h - q); a.lineTo(x, y + q); a.quadraticCurveTo(x, y, x + q, y); return a; };
  const slab = (w, h, q, d, b = .02) => new THREE.ExtrudeGeometry(rr(w - 2 * b, h - 2 * b, q), { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 12 });
  // body with two hand grips
  const o = new THREE.Shape(); o.moveTo(-1.2, .6); o.lineTo(1.2, .6); o.bezierCurveTo(1.42, .6, 1.47, .44, 1.48, .25); o.bezierCurveTo(1.52, -.15, 1.56, -.5, 1.5, -.74); o.bezierCurveTo(1.44, -.95, 1.12, -.95, 1.04, -.76); o.bezierCurveTo(.98, -.6, .9, -.56, .74, -.56); o.lineTo(-.74, -.56);
  o.bezierCurveTo(-.9, -.56, -.98, -.6, -1.04, -.76); o.bezierCurveTo(-1.12, -.95, -1.44, -.95, -1.5, -.74); o.bezierCurveTo(-1.56, -.5, -1.52, -.15, -1.48, .25); o.bezierCurveTo(-1.47, .44, -1.42, .6, -1.2, .6);
  at(new THREE.ExtrudeGeometry(o, { depth: .22, bevelEnabled: true, bevelSize: .05, bevelThickness: .07, bevelSegments: 6, curveSegments: 20 }), shell, 0, 0, -.29);
  at(slab(1.5, .9, .05, .05), trim, 0, .06, 0);
  const scr = new THREE.PlaneGeometry(1.38, .776), f = at(scr, new THREE.MeshBasicMaterial({ map: feed.texture }), 0, .07, .073), t = at(scr, new THREE.MeshBasicMaterial({ map: sT, transparent: true, toneMapped: false }), 0, .07, .075); f.castShadow = t.castShadow = false;
  for (const s of [-1, 1]) {
    const X = s * 1.09, Y = .2; at(flatC(.27, .03), trim, X, Y, .0); at(new THREE.TorusGeometry(.265, .018, 12, 48), met, X, Y, .018); at(flatC(.225, .01), rub, X, Y, .018);
    const g = new THREE.Group(); g.position.set(X, Y, -.02); pad.add(g); at(new THREE.SphereGeometry(.15, 28, 14, 0, 6.2832, 0, 1.25).rotateX(Math.PI / 2), rub, 0, 0, -.02, g); at(flatC(.028, .24, 16), met, 0, 0, .2, g); at(flatC(.075, .05, 28), met, 0, 0, .33, g); at(flatC(.06, .02, 28), rub, 0, 0, .36, g);
    for (let i = 0; i < 10; i++) at(box(.012, .012, .03), trim, Math.cos(i * .628) * .066, Math.sin(i * .628) * .066, .362, g);
    // antennas, shoulder dials
    const an = at(slab(.2, .62, .06, .03), trim, s * .95, .98, -.24); an.rotation.set(.35, 0, -s * .16); at(new THREE.CylinderGeometry(.05, .05, .24, 20).rotateZ(Math.PI / 2), met, s * .9, .66, -.2);
    at(new THREE.CylinderGeometry(.09, .09, .16, 24).rotateZ(Math.PI / 2), met, s * 1.28, .62, -.16);
    // gloved hand: forearm, cuff, palm around the grip, thumb that follows the stick
    const arm = at(new THREE.CylinderGeometry(.3, .4, 2.2, 28), suit, s * 1.98, -1.9, -.4); arm.rotation.z = s * .34; const cu = at(new THREE.CylinderGeometry(.315, .325, .16, 28), cuff, s * 1.66, -.98, -.4); cu.rotation.z = s * .34;
    const pl = at(new THREE.SphereGeometry(.34, 28, 20), suit, s * 1.56, -.5, -.24); pl.scale.set(.74, 1.25, .8); pl.rotation.z = s * .2;
    for (let i = 0; i < 3; i++) { const fg = at(new THREE.CapsuleGeometry(.085, .16, 6, 14), palm, s * 1.55, .12 - i * .19, -.27); fg.rotation.set(0, s * .5, Math.PI / 2 - s * .15); }
    const th = [[.12, .15], [.1, .118]].map(([a, b]) => at(new THREE.CylinderGeometry(a, b, 1, 24, 1, true), suit, 0, 0, 0)), jn = [[.15, suit], [.119, suit], [.1, suit], [.088, palm]].map(([a, m]) => at(new THREE.SphereGeometry(a, 24, 18), m, 0, 0, 0));
    sticks.push({ g, th, jn, base: new THREE.Vector3(s * 1.55, -.45, .06), x: 0, y: 0, s });
  }
  for (const [x, y] of [[-.06, 0], [.06, 0], [0, .06], [0, -.06]]) at(flatC(.032, .03, 20), trim, -1.02 + x, -.3 + y, .0);
  at(flatC(.075, .03, 28), met, 1.02, -.3, 0); at(flatC(.05, .035, 28), lamp(0xe0452f), 1.02, -.3, .004);
  for (const x of [-.42, -.28, .28, .42]) at(slab(.1, .05, .02, .02, .006), trim, x, -.48, -.005);
  for (let i = 0; i < 4; i++) at(flatC(.013, .02, 12), lamp(0x9fe0ff), -.075 + i * .05, -.48, .0);
}
const Vup = new THREE.Vector3(0, 1, 0), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
const bone = (m, a, b) => { const d = vc.copy(b).sub(a), L = d.length(); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(Vup, d.divideScalar(L)); m.scale.set(1, L, 1); };
function layoutPad() { const w = innerWidth, h = innerHeight, b = $('help').offsetHeight; document.documentElement.style.setProperty('--b', b + 'px'); cc.aspect = w / h; cc.updateProjectionMatrix(); const H = 16 * Math.tan(16 * Math.PI / 180), W = H * w / h, wide = Math.min(W * .97 / 3.5, H * .42 / 1.9 * 1.12); pad.scale.setScalar(wide); pad.rotation.x = -.42; pad.position.set(0, -H / 2 + wide * (w < 600 ? 1.15 : .84) + H * b / h, 0); }
function drawPad(dt) {
  const u = control(), k = 1 - Math.exp(-dt * 16), T = [[u.turn, manual ? craft.thr * 2 - 1 : u.up], [u.right, u.fwd]];
  sticks.forEach((q, i) => { q.x += (T[i][0] - q.x) * k; q.y += (T[i][1] - q.y) * k; q.g.rotation.set(-q.y * .46, q.x * .46, 0); q.g.updateMatrix(); va.set(q.s * .02, -.02, .43).applyMatrix4(q.g.matrix); vb.copy(q.base).lerp(va, .52); vb.z += .17; vb.x += q.s * .07; bone(q.th[0], q.base, vb); bone(q.th[1], vb, va); q.jn[0].position.copy(q.base); q.jn[1].position.copy(vb); q.jn[2].position.copy(va); q.jn[3].position.copy(va); q.jn[3].position.z -= .03; });
  R.autoClear = false; R.clearDepth(); R.render(cs, cc); R.autoClear = true;
  if (document.body.classList.contains('touch')) { pad.updateMatrixWorld(); ['sl', 'sr'].forEach((id, i) => { va.setFromMatrixPosition(sticks[i].g.matrixWorld).project(cc); $(id).style.left = (va.x + 1) / 2 * innerWidth + 'px'; $(id).style.top = (1 - va.y) / 2 * innerHeight + 'px'; }); }
}
// ---------- breaking up ----------
const wreck = [], dentMesh = new THREE.Mesh(new THREE.BufferGeometry(), groundMat(true, true)); dentMesh.receiveShadow = true; dentMesh.frustumCulled = false; dentMesh.visible = false; scene.add(dentMesh);
const solid = M(0x17181b, .45, .1); solid.side = THREE.DoubleSide;
function clearWreck() { wreck.forEach(p => scene.remove(p.o)); wreck.length = 0; dentU.value.z = 0; dentMesh.visible = false; lean.visible = true; }
function dig(x, z, wide, depth) {                              // bowl with a raised rim, volume pushed outward
  const Rr = wide / 2, out = Rr * 3.2, nr = 36, na = 72, p = [], n = [], ix = [], prof = t => t < 1 ? -depth * (1 - t * t) + depth * .22 * t * t : depth * .22 * Math.exp(-(t - 1) * 3.2);
  for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const t = i / nr * 3.2, a = j / na * Math.PI * 2, w = 1 + .1 * Math.sin(a * 3 + x) + .06 * Math.sin(a * 7 + z), e = 1 - Math.max(0, (t - 2.6) / .6), X = x + Math.cos(a) * t * Rr, Z = z + Math.sin(a) * t * Rr, tt = t / w;
    p.push(X, ground(X, Z) + prof(tt) * e, Z); const sl = (prof(tt + .04) - prof(tt - .04)) / (.08 * Rr) * e; n.push(-Math.cos(a) * sl * .5, Math.max(0, (tt < 1 ? .8 : .8 * Math.exp(-(tt - 1) * (1.6 + Math.sin(a * 11) * .7))) * e), -Math.sin(a) * sl * .5);
    if (i < nr && j < na) { const k = i * (na + 1) + j; ix.push(k, k + 1, k + na + 1, k + 1, k + na + 2, k + na + 1); } }
  dentMesh.geometry.dispose(); const g = dentMesh.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); dentMesh.visible = true; dentU.value.set(x, z, out * .985);
}
function smash() {
  const k = craft.hit, all = k.v > 4, groups = {}, C = new THREE.Vector3(), rn = () => Math.random() * 2 - 1; clearWreck();
  heli.position.set(craft.x, craft.y, craft.z); heli.rotation.y = craft.yaw; lean.rotation.set(-craft.pitch, 0, -craft.roll); heli.updateMatrixWorld(true);
  const put = (name, m, mat) => { const c = new THREE.Mesh(m.geometry, mat || m.material); c.castShadow = c.receiveShadow = true; m.matrixWorld.decompose(c.position, c.quaternion, c.scale); (groups[name] ||= []).push(c); };
  for (const m of lean.children) if (m.isMesh && !rotors.some(r => r.d === m)) { const p = m.position, leg = p.y < .19 && Math.hypot(p.x, p.z) > .12; put(all && p.y > .47 ? 'panel' : all && leg ? 'leg' + (p.x > 0) + (p.z > 0) : 'body', m); }
  rotors.forEach((r, i) => r.r.children.forEach((m, j) => m.geometry === bg ? put('blade' + i + j, m, solid) : put('body', m)));
  for (const [name, ms] of Object.entries(groups)) {
    const o = new THREE.Group(); C.set(0, 0, 0); ms.forEach(m => C.add(m.position)); C.divideScalar(ms.length); if (name === 'body') C.set(0, .2, 0).applyMatrix4(lean.matrixWorld); if (name.startsWith('blade')) C.set(.3, 0, 0).applyMatrix4(new THREE.Matrix4().compose(ms[0].position, ms[0].quaternion, ms[0].scale));
    o.position.copy(C); ms.forEach(m => { m.position.sub(C); o.add(m); }); scene.add(o);
    const bl = name.startsWith('blade'), body = name === 'body', a = Math.random() * 6.283, sp = bl ? 1 + 8 * Math.random() * k.rpm / 2537 : body ? 0 : k.v * (.12 + .25 * Math.random());
    if (bl) { const cut = .5 + .5 * Math.random(); ms[0].scale.x *= cut; }                       // blades snap
    wreck.push({ o, r: body ? .085 : name === 'panel' ? .012 : .01, v: new THREE.Vector3(k.vx * .45 + Math.cos(a) * sp, Math.abs(k.vy) * .16 + (bl ? 1 + 2.5 * Math.random() : body ? .2 : 1 + Math.random()), k.vz * .45 + Math.sin(a) * sp), w: new THREE.Vector3(rn(), rn() * (bl ? 3 : 1), rn()).multiplyScalar(body ? 2.5 : 9), yaw: Math.random() * 6.283, flat: body ? new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, all ? Math.PI / 2 : 1.15)) : null, rest: 0 });
  }
  if (k.into > 1.5) { dig(craft.x, craft.z, k.wide, k.depth);
    for (let i = 0; i < 26; i++) { const o = new THREE.Mesh(rocks[i % 3].geometry, clod), a = Math.random() * 6.283, sp = k.into * (.1 + .3 * Math.random()), z = .008 + .02 * Math.random() ** 2; o.scale.setScalar(z); o.castShadow = true; o.position.set(craft.x + Math.cos(a) * .1, craft.y + .05, craft.z + Math.sin(a) * .1); scene.add(o); wreck.push({ o, r: z * .5, v: new THREE.Vector3(Math.cos(a) * sp, sp * (.7 + Math.random() * .8), Math.sin(a) * sp), w: new THREE.Vector3(rn() * 8, rn() * 8, rn() * 8), yaw: 0, flat: null, rest: 0 }); } }
  for (let i = 0; i < Math.min(DN, 60 + k.into * 34); i++) { const a = Math.random() * 6.283, sp = (.4 + k.into * .28) * Math.random(), j = di = (di + 1) % DN; dp[j * 3] = craft.x + Math.cos(a) * .15; dp[j * 3 + 1] = craft.y + .05; dp[j * 3 + 2] = craft.z + Math.sin(a) * .15; dv[j * 3] = Math.cos(a) * sp + k.vx * .15; dv[j * 3 + 1] = sp * (.4 + Math.random()); dv[j * 3 + 2] = Math.sin(a) * sp + k.vz * .15; dl[j] = .75 + Math.random() * .25; }
  lean.visible = false;
  thump(Math.min(1.6, .3 + k.v * .11), 900, .9); setTimeout(() => thump(.35, 2200, .25), 110); setTimeout(() => thump(.2, 1600, .2), 420);
}
const clod = new THREE.MeshLambertMaterial({ color: 0x6b3820, flatShading: true }), qa = new THREE.Quaternion(), nU = new THREE.Vector3(), wv = new THREE.Vector3();
function stepWreck(dt) {
  for (const p of wreck) { if (p.rest > 1.5) continue; const o = p.o.position;
    p.v.y -= env.g * dt; p.v.multiplyScalar(Math.exp(-env.rho * .25 * dt)); o.addScaledVector(p.v, dt); const L = p.w.length(); if (L > .01) p.o.quaternion.premultiply(qa.setFromAxisAngle(wv.copy(p.w).divideScalar(L), L * dt));
    const dx = o.x - craft.x, dz = o.z - craft.z, d = Math.hypot(dx, dz), Rr = craft.hit ? craft.hit.wide / 2 : 0, g = ground(o.x, o.z) + (dentMesh.visible && d < Rr ? -craft.hit.depth * (1 - (d / Rr) ** 2) : 0) + p.r;
    if (o.y < g) { o.y = g; if (p.v.y < 0) p.v.y *= -.22; const f = Math.exp(-dt * 6); p.v.x *= f; p.v.z *= f; p.w.multiplyScalar(Math.exp(-dt * 9));
      nU.set(ground(o.x - .5, o.z) - ground(o.x + .5, o.z), 1, ground(o.x, o.z - .5) - ground(o.x, o.z + .5)).normalize(); qa.setFromUnitVectors(Vup, nU).multiply(new THREE.Quaternion().setFromAxisAngle(Vup, p.yaw)); if (p.flat) qa.multiply(p.flat); p.o.quaternion.slerp(qa, 1 - Math.exp(-dt * 7));
      if (p.v.length() < .25) p.rest += dt; } }
}
let feedN = 0;
function drawFeed() {                                          // the drone's own camera, shown on the controller screen
  if (feedN++ % (document.body.classList.contains('touch') ? 4 : 2)) return;
  feedCam.position.set(craft.x - Math.sin(craft.yaw) * .14, craft.y + .2, craft.z - Math.cos(craft.yaw) * .14); feedCam.quaternion.setFromEuler(e2.set(-craft.pitch - .1, craft.yaw, -craft.roll));
  heli.visible = plumb.visible = spotM.visible = false; sky.position.copy(feedCam.position); R.shadowMap.autoUpdate = false; R.setRenderTarget(feed); R.render(scene, feedCam); R.setRenderTarget(null); R.shadowMap.autoUpdate = true; heli.visible = true;
}
function drawScreen(d, dir) {
  const h = Math.max(0, craft.y - ground(craft.x, craft.z)), W = V.m * env.g, x = sx, T = (t, X, Y, z, al = 'left', c = '#fff', w = 600) => { x.font = `${w} ${z}px Barlow, sans-serif`; x.textAlign = al; x.fillStyle = c; x.fillText(t, X, Y); };
  x.clearRect(0, 0, 768, 432); x.fillStyle = 'rgba(12,10,10,.72)'; x.fillRect(0, 0, 768, 58); x.fillRect(0, 318, 768, 114);
  T(manual ? 'Manual' : craft.state === 'flying' && Math.abs(control().up) < .05 ? 'Assisted, holding' : 'Assisted', 20, 40, 30); T(`${Math.round(craft.E / V.battWh * 100)}%`, 748, 40, 30, 'right', craft.E < 5 ? '#ff8d75' : '#fff'); T(`Ring ${Math.round(d)} m ${dir}`, 384 + 60, 40, 30, 'center', '#8fd4ff');
  T(f1(h) + ' m', 20, 368, 46); T('height', 20, 408, 26, 'left', '#e0bfa3', 500); T(f1(Math.hypot(craft.vx, craft.vz)) + ' m/s', 212, 368, 46); T('speed', 212, 408, 26, 'left', '#e0bfa3', 500);
  const mx = Math.max(craft.Tmax, W * 1.15), X = 452, L = 296; x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(X, 346, L, 22); x.fillStyle = '#fff'; x.fillRect(X, 346, L * craft.T / mx, 22); x.fillStyle = '#8fd4ff'; x.fillRect(X + L * W / mx - 3, 338, 6, 38);
  T('lift, weight in blue', X, 408, 26, 'left', '#e0bfa3', 500); if (craft.state === 'crashed') { x.fillStyle = 'rgba(12,10,10,.6)'; x.fillRect(0, 58, 768, 260); T('Signal lost', 384, 205, 54, 'center', '#ff8d75'); }
  sT.needsUpdate = true;
}

// ---------- landing ring ----------
const ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x8fd4ff, side: THREE.DoubleSide, transparent: true, opacity: .85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
const beam = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, 160, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fd4ff, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide, fog: false }));
scene.add(ring, beam);
function setRing(x, z) { const p = [], ix = [], n = 64; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; for (const r of [2.6, 3]) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; p.push(X, ground(X, Z) + .06, Z); } if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  ring.geometry.dispose(); ring.geometry = new THREE.BufferGeometry(); ring.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); ring.geometry.setIndex(ix); beam.position.set(x, ground(x, z) + 80, z); }

// ---------- plumb line: shows where the drone is above the ground ----------
const plumb = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fd4ff, transparent: true, opacity: .55, depthWrite: false }));
const spotM = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8fd4ff, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide })); scene.add(plumb, spotM);
function setPlumb() { const g = ground(craft.x, craft.z), h = craft.y - g, on = playing && view < 2 && craft.state === 'flying' && h > .4; plumb.visible = spotM.visible = on; if (!on) return;
  const w = cam.position.distanceTo(v1) * Math.tan(cam.fov * Math.PI / 360) * .0032; plumb.scale.set(w, h, w); plumb.position.set(craft.x, g + h / 2, craft.z);
  const e = .6; nU.set(ground(craft.x - e, craft.z) - ground(craft.x + e, craft.z), 2 * e, ground(craft.x, craft.z - e) - ground(craft.x, craft.z + e)).normalize(); spotM.quaternion.setFromUnitVectors(Vup, nU); spotM.position.set(craft.x, g + .06, craft.z); spotM.scale.setScalar(Math.max(.7, w * 14)); }

// ---------- dust ----------
const DN = 420, dp = new Float32Array(DN * 3), dl = new Float32Array(DN), dv = new Float32Array(DN * 3), dg = new THREE.BufferGeometry(); let di = 0;
dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('life', new THREE.BufferAttribute(dl, 1));
const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 1 }, big: { value: 1 }, c: { value: new THREE.Color(0xd8a678) } },
  vertexShader: 'attribute float life;varying float l;uniform float px,big;void main(){l=life;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=life>0.?min(px*big*(.25+(1.-life)*1.1)/-m.z,400.):0.;}',
  fragmentShader: `varying float l;uniform vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,smoothstep(1.,0.,r)*.26*l);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }` })); dust.frustumCulled = false; scene.add(dust);
function stepDust(dt) {
  const h = craft.y - ground(craft.x, craft.z), wash = Math.sqrt(craft.T / (2 * craft.env.rho * V.A)), s = craft.T > .6 && h < 3 ? (1 - h / 3) : 0;
  for (let k = s * 170 * dt + Math.random(); k > 1; k--) { const a = Math.random() * 6.283, r = .35 + Math.random() * .5, sp = Math.min(wash, 14) * (.12 + .22 * Math.random()), i = di = (di + 1) % DN;
    dp[i * 3] = craft.x + Math.cos(a) * r; dp[i * 3 + 2] = craft.z + Math.sin(a) * r; dp[i * 3 + 1] = ground(dp[i * 3], dp[i * 3 + 2]) + .05; dv[i * 3] = Math.cos(a) * sp; dv[i * 3 + 1] = .15 + Math.random() * .4; dv[i * 3 + 2] = Math.sin(a) * sp; dl[i] = 1; }
  for (let i = 0; i < DN; i++) if (dl[i] > 0) { dl[i] = Math.max(0, dl[i] - dt * (craft.state === 'crashed' ? .28 : .6)); const f = Math.exp(-dt * 1.4); dv[i * 3] = craft.wx * (1 - f) * .5 + dv[i * 3] * f; dv[i * 3 + 2] *= f; for (let c = 0; c < 3; c++) dp[i * 3 + c] += dv[i * 3 + c] * dt; }
  dust.material.uniforms.big.value = craft.state === 'crashed' ? 1.7 : 1;
  dg.attributes.position.needsUpdate = dg.attributes.life.needsUpdate = true;
}

// ---------- sites ----------
function flat(x, z, r) { let b = [x, z], bs = 1e9; for (let i = -r; i <= r; i += 4) for (let j = -r; j <= r; j += 4) { const X = x + i, Z = z + j; let lo = 1e9, hi = -1e9; for (const [a, c] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const h = ground(X + a, Z + c); lo = Math.min(lo, h); hi = Math.max(hi, h); } const s = hi - lo + Math.hypot(i, j) * .002; if (s < bs) { bs = s; b = [X, Z]; } } return b; }
const SITES = [
  { n: 'Delta cliff', from: flat(-139, -139, 24), to: flat(-517, -307, 60), t: 'Land on top of the delta' },
  { n: 'Kodiak butte', from: flat(-860, 1100, 24), to: flat(-1360, 1330, 40), t: 'Go around the butte and land' },
  { n: 'Crater rim', from: flat(380, 400, 24), to: flat(575, 285, 40), t: 'Land on the crater floor' }];
let site = 0, camYaw = 0, camEl = .24, camD = 5.2, view = 1, gy = 0, gp = 0, zoom = 8, won = false, log = [], flights = 0;
const craft = new Craft(ground), keys = {}, stick = { l: [0, 0], r: [0, 0] }; let manual = false, playing = false, world = 'mars';
SITES.forEach((s, i) => $('site').add(new Option(s.n, i)));
const camPos = new THREE.Vector3(), look = new THREE.Vector3();
function restart() {
  const s = SITES[site], [x, z] = s.from; pads = [s.from, s.to]; rockKey = '';
  clearWreck(); craft.reset(x, z, Math.atan2(-(s.to[0] - x), -(s.to[1] - z))); setRing(...s.to); won = false; log = []; flights = 0; camYaw = 0; fell = null; say(''); snap = true;
}
let snap = true, sayT = 0, fell = null, told = false;
function say(t, hold = 0) { if ($('msg').textContent !== t) $('msg').textContent = t; $('msg').hidden = !t || !playing; sayT = hold; }

// ---------- controls ----------
const env = craft.env;
function setWorld(w, keep) { world = w; if (!keep) Object.assign(env, WORLDS[w]); const m = w === 'mars', r = $('rho');
  r.min = m ? .008 : .8; r.max = m ? .024 : 1.4; $('mars').ariaPressed = m; $('earth').ariaPressed = !m; ['rho', 'rpm', 'wind'].forEach(k => $(k).value = env[k]); show(); }
function show() {
  $('rhoo').textContent = `${env.rho.toFixed(world === 'mars' ? 4 : 2)} kg/m³`; $('rpmo').textContent = `${Math.round(env.rpm).toLocaleString('en-US')} rpm`; $('windo').textContent = `${env.wind.toFixed(1)} m/s`;
  const lim = rpmLimit(env.rho), use = Math.min(lim, env.rpm), k = maxThrust(env.rho, use) / (V.m * env.g), need = use / Math.sqrt(k);
  $('note').textContent = (k < 1 ? `Too weak to take off. It needs at least ${(Math.ceil(need / 10) * 10).toLocaleString('en-US')} rpm in this air.` : `Maximum lift is ${k.toFixed(2)} times its weight.`) + (lim < env.rpm ? ` The battery cannot spin the rotors faster than ${Math.round(lim).toLocaleString('en-US')} rpm here.` : '');
}
$('mars').onclick = () => setWorld('mars'); $('earth').onclick = () => setWorld('earth');
for (const k of ['rho', 'rpm', 'wind']) $(k).oninput = e => { env[k] = +e.target.value; show(); };
const mode = m => { if (m && !manual) craft.thr = craft.Tmax > 0 && craft.state === 'flying' ? craft.T / craft.Tmax : 0; manual = m; $('auto').ariaPressed = !m; $('man').ariaPressed = m; $('mode').textContent = m ? 'Manual' : 'Assisted'; $('hu').textContent = m ? 'throttle' : 'climb, descend'; $('hl').textContent = m ? 'throttle, turn' : 'climb, turn'; $('hm').textContent = m ? 'assisted' : 'manual'; layoutPad();
  $('mnote').textContent = m ? '↑ ↓ set the throttle and it stays there. Below hover throttle, it falls.' : 'Let go and the autopilot holds height and stops.'; };
$('mode').onclick = () => { mode(!manual); say(manual ? 'Manual. ↑ ↓ move the throttle, and nothing holds height for you.' : 'Assisted. Let go and it holds height.', 4); };
$('cut').onclick = () => cut();
function cut() { if (craft.state !== 'flying') return; craft.cutMotors(); fell = { h: craft.y - ground(craft.x, craft.z), t: craft.t }; say('Motors cut. Climb to restart them.', 3); } $('auto').onclick = () => mode(false); $('man').onclick = () => mode(true);
$('site').onchange = e => { site = +e.target.value; restart(); e.target.blur(); };
$('reset').onclick = restart; $('open').onclick = () => { const h = $('panel').hidden = !$('panel').hidden; $('open').ariaExpanded = !h; };
const nextCam = () => { view = (view + 1) % 4; snap = true; camYaw = 0; camEl = .24; $('cam').textContent = VIEWS[view]; }; $('cam').onclick = nextCam; const VIEWS = ['Follow view', 'Pilot view', 'Drone camera', 'Top view'];
$('src').onclick = () => $('dlg').showModal(); $('dx').onclick = () => $('dlg').close();
$('log').onclick = async () => { const b = $('log'), t = 't_s,x_east_m,y_up_m,z_south_m,yaw_rad,pitch_rad,roll_rad,speed_m_s,rpm,power_W,energy_Wh\n' + log.map(r => r.join()).join('\n');
  try { await navigator.clipboard.writeText(t); b.textContent = `Copied ${log.length} rows`; } catch { b.textContent = 'Copy blocked'; } setTimeout(() => b.textContent = 'Copy flight data', 2000); };
const MAP = { KeyW: 'f', KeyS: 'b', KeyA: 'l', KeyD: 'r', ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'tl', ArrowRight: 'tr' };
addEventListener('keydown', e => { if (!playing || $('dlg').open || /INPUT|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return; if (MAP[e.code]) { keys[MAP[e.code]] = 1; e.preventDefault(); } else if (e.repeat) return; else if (e.code === 'KeyC') nextCam(); else if (e.code === 'KeyR') restart(); else if (e.code === 'KeyM') $('mode').click(); else if (e.code === 'KeyX') cut(); else if (e.code === 'KeyN') $('snd').click(); else if (e.code === 'KeyH') { $('help').hidden = !$('help').hidden; layoutPad(); } });
addEventListener('keyup', e => { if (MAP[e.code]) keys[MAP[e.code]] = 0; });
const drop = () => { for (const k in keys) keys[k] = 0; }; addEventListener('blur', drop);
document.querySelectorAll('input[type=range]').forEach(i => i.addEventListener('change', () => i.blur()));
for (const [id, k] of [['sl', 'l'], ['sr', 'r']]) { const s = $(id), n = s.querySelector('i'); let pid = null;
  const mv = e => { if (e.pointerId !== pid) return; const b = s.getBoundingClientRect(); let x = (e.clientX - b.left - 62) / 50, y = (e.clientY - b.top - 62) / 50; const m = Math.max(1, Math.hypot(x, y)); x /= m; y /= m; const dz = v => Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86; stick[k] = [dz(x), -dz(y)]; n.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
  s.onpointerdown = e => { pid = e.pointerId; s.setPointerCapture(pid); mv(e); e.preventDefault(); }; s.onpointermove = mv; s.onpointerup = s.onpointercancel = () => { pid = null; stick[k] = [0, 0]; n.style.transform = ''; }; }
const cv = $('view'); let drag = null;
const touch = () => { document.body.classList.add('touch'); layoutPad(); }; if (matchMedia('(pointer:coarse)').matches) touch(); addEventListener('touchstart', touch, { once: true, passive: true });
cv.onpointerdown = e => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); }; cv.onpointerup = cv.onpointercancel = () => drag = null;
cv.onpointermove = e => { if (!drag) return; camYaw -= (e.clientX - drag[0]) * .006; camEl = Math.min(1.4, Math.max(-.25, camEl + (e.clientY - drag[1]) * .005)); drag = [e.clientX, e.clientY]; };
cv.addEventListener('wheel', e => { e.preventDefault(); camD = Math.min(60, Math.max(1.3, camD * Math.exp(e.deltaY * .001))); }, { passive: false });

// ---------- sound: two blades pass twice per turn, about 85 Hz at 2,537 rpm ----------
let au = null, beepT = 0;
function buildAudio() {
  const c = new (window.AudioContext || window.webkitAudioContext)(), G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
  const comp = c.createDynamicsCompressor(); comp.connect(c.destination); const m = G(.9, comp), g = G(0, m), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.connect(g);
  const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const noise = () => { const q = c.createBufferSource(); q.buffer = nb; q.loop = true; q.start(); return q; };
  const N1 = 14, re = new Float32Array(N1), im = new Float32Array(N1); for (let i = 1; i < N1; i++) im[i] = 1 / Math.pow(i, .55);      // blade slap: strong overtones, so small speakers carry it
  const blade = c.createOscillator(); blade.setPeriodicWave(c.createPeriodicWave(re, im)); blade.connect(G(.42, lp)); blade.start();
  const blade2 = c.createOscillator(); blade2.setPeriodicWave(c.createPeriodicWave(re, im)); blade2.connect(G(.26, lp)); blade2.start();   // second rotor, slightly off
  const chop = G(.5, lp), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = .6; noise().connect(bp); bp.connect(chop); const lfo = c.createOscillator(); lfo.connect(G(.5, chop.gain)); lfo.start();   // chopped air
  const whine = c.createOscillator(), wg = G(0, m); whine.connect(wg); whine.start();                                                  // 46-pole motor
  const wb = c.createBiquadFilter(), windG = G(0, m); wb.type = 'bandpass'; wb.frequency.value = 330; wb.Q.value = .5; noise().connect(wb); wb.connect(windG);
  return { c, m, g, lp, blade, blade2, lfo, whine, wg, windG, nb, on: false };
}
function soundOn(on) { try { au ||= buildAudio(); au.on = on; au.c.resume(); $('snd').textContent = on ? 'Sound on' : 'Sound off'; $('snd').ariaPressed = on; } catch { $('snd').textContent = 'No sound here'; } }
$('snd').onclick = () => soundOn(!(au && au.on));
function thump(vol, f = 500, len = .5) { if (!au || !au.on) return; const c = au.c, t = c.currentTime, q = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); q.buffer = au.nb; l.type = 'lowpass'; l.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); q.connect(l).connect(g).connect(au.m); q.start(t, Math.random()); q.stop(t + len); }
function tone(f, len, vol) { const c = au.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.setValueAtTime(vol, t + len - .02); g.gain.linearRampToValueAtTime(0, t + len); o.connect(g).connect(au.m); o.start(t); o.stop(t + len); }
function stepAudio(dt) {
  if (!au) return; const t = au.c.currentTime, S = (p, v) => p.setTargetAtTime(v, t, .05), rps = craft.rpm / 60, W = V.m * env.g, run = au.on && playing ? 1 : 0, far = cam.position.distanceTo(v1), near = run / (1 + (view === 1 ? far : 5) / 45), mars = world === 'mars';
  S(au.blade.frequency, Math.max(4, rps * 2)); S(au.blade2.frequency, Math.max(4, rps * 2 * 1.007)); S(au.lfo.frequency, Math.max(4, rps * 2)); S(au.whine.frequency, Math.max(20, rps * 23));
  S(au.lp.frequency, mars ? 1100 : 3200); S(au.g.gain, near * .95 * Math.min(1, craft.rpm / (env.rpm * .8)) * (.4 + .6 * Math.min(1.5, craft.T / W))); S(au.wg.gain, near * .03 * Math.min(1, craft.rpm / (env.rpm * .8)));
  S(au.windG.gain, run * Math.min(.25, .015 + env.wind * .006 + (craft.state === 'flying' && craft.vy < -3 ? -craft.vy * .012 : 0)));
  // height warning from the controller: beeps while descending, faster near the ground
  const h = craft.y - ground(craft.x, craft.z); beepT -= dt; if (run && craft.state === 'flying' && craft.vy < -.25 && h < 20 && beepT <= 0) { tone(h < 3 ? 1250 : 950, .07, .2); beepT = Math.min(1, Math.max(.11, h * .06)); }
}
function pilotFov() {                                         // zoom in with distance, but always wide enough to keep the ground in view
  const d = cam.position.distanceTo(v1), up = Math.max(0, Math.asin(Math.min(1, (v1.y - cam.position.y) / d))) * 180 / Math.PI;
  return Math.min(80, Math.max(Math.min(58, Math.max(3.5, 2 * Math.atan(zoom / d) * 180 / Math.PI)), up * 1.7 + 6));
}
// ---------- frame ----------
function size() { const w = innerWidth, h = innerHeight; R.setPixelRatio(ratio); R.setSize(w, h, false); cam.aspect = w / h; $('osd').setAttribute('viewBox', `${-200 * w / h} -200 ${400 * w / h} 400`); cam.updateProjectionMatrix(); layoutPad(); dust.material.uniforms.px.value = h * ratio * .9; }
let ratio = Math.min(devicePixelRatio || 1, 2), slow = 0; addEventListener('resize', size); size();
const e2 = new THREE.Euler(0, 0, 0, 'YXZ'), v1 = new THREE.Vector3(), f1 = (v, n = 1) => { const s = v.toFixed(n); return Object.is(+s, -0) ? (0).toFixed(n) : s; };
let acc = 0, last = performance.now(), hudT = 0, logT = 0, spin = 0, was = 'landed', upWant = false;
function control() { const k = (a, b) => (keys[a] || 0) - (keys[b] || 0), c = v => Math.max(-1, Math.min(1, v));
  return { fwd: c(k('f', 'b') + stick.r[1]), right: c(k('r', 'l') + stick.r[0]), up: c(k('u', 'd') + stick.l[1]), turn: c(k('tr', 'tl') + stick.l[0]), manual }; }
function tick(dt) {
  const u = control(); upWant = u.up > .05; acc += dt;
  while (acc >= 1 / 120) { acc -= 1 / 120; const px = craft.x, pz = craft.z; craft.step(1 / 120, u);
    const L = HALF - 40; if (Math.abs(craft.x) > L) { craft.x = Math.sign(craft.x) * L; craft.vx = 0; say('Edge of the detailed map. Turn back.', 2); } if (Math.abs(craft.z) > L) { craft.z = Math.sign(craft.z) * L; craft.vz = 0; say('Edge of the detailed map. Turn back.', 2); }
    logT += 1 / 120; if (logT >= .1 && craft.state === 'flying' && log.length < 12000) { logT = 0; log.push([craft.t.toFixed(1), craft.x.toFixed(2), craft.y.toFixed(2), craft.z.toFixed(2), craft.yaw.toFixed(4), craft.pitch.toFixed(4), craft.roll.toFixed(4), Math.hypot(craft.vx, craft.vz).toFixed(2), Math.round(craft.rpm), Math.round(craft.P), craft.E.toFixed(3)]); } }
  if (craft.state !== was) { const s = SITES[site], d = Math.hypot(craft.x - s.to[0], craft.z - s.to[1]);
    if (craft.state === 'crashed') { smash(); const q = craft.hit; say(`${fell && craft.cut ? `Fell ${f1(fell.h)} m in ${f1(craft.t - fell.t)} s. ` : ''}${craft.why}${q.into > 1.5 ? ` The impact carried ${Math.round(q.J)} J and left a dent about ${Math.round(q.depth * 100)} cm deep and ${Math.round(q.wide * 100)} cm wide.` : ''} Press R or Restart to fly again.`, 1e9); }
    else if (craft.state === 'landed' && craft.t > 1) { thump(.5, 260, .22); if (d < 3) { won = true; say(`Landed ${f1(d)} m from the centre, using ${f1(V.battWh - craft.E)} Wh in ${Math.round(craft.t)} s.`, 9); } else say(`Landed. The ring is ${Math.round(d)} m away.`, 4); }
    else if (craft.state === 'flying') say('');
    was = craft.state; }
  if (upWant && craft.state === 'landed' && craft.rpm > .9 * Math.min(env.rpm, rpmLimit(env.rho)) && craft.Tmax < V.m * env.g) say(`Not enough lift: ${f1(craft.Tmax)} N of the ${f1(V.m * env.g)} N it weighs. Raise the rotor speed under Physics.`, 3);
  if (craft.E <= 0 && craft.state === 'flying') say('Flight energy used up. Descending on reserve.', 1);
  if (!told && !manual && craft.state === 'flying' && craft.t > 3 && Math.abs(u.up) < .05 && craft.on) { told = true; say('The autopilot is holding height. Press M to control the lift yourself.', 6); }
  if (sayT > 0 && (sayT -= dt) <= 0) say('');
}
function hud() {
  const h = craft.y - ground(craft.x, craft.z), W = V.m * env.g, mx = Math.max(craft.Tmax, W * 1.15, .1), s = SITES[site], dx = s.to[0] - craft.x, dz = s.to[1] - craft.z, d = Math.hypot(dx, dz);
  $('alt').textContent = f1(Math.max(0, h)); $('spd').textContent = f1(Math.hypot(craft.vx, craft.vz)); $('vs').textContent = `climb ${f1(craft.vy)}`;
  $('lt').textContent = `${f1(craft.T)} of ${f1(craft.Tmax)} N`; $('lb').children[0].style.width = craft.T / mx * 100 + '%'; $('lb').children[1].style.left = W / mx * 100 + '%';
  $('et').textContent = `${f1(craft.E)} Wh, ${Math.round(craft.P)} W`; $('eb').children[0].style.width = craft.E / V.battWh * 100 + '%'; $('eb').className = craft.E < 5 ? 'bar low' : 'bar';
  $('rt').textContent = `${Math.round(craft.rpm).toLocaleString('en-US')} rpm`; const tip = vt(craft.rpm); $('mt').textContent = `${Math.round(tip)} m/s, Mach ${(tip / env.a).toFixed(2)}`; $('wt').textContent = `${f1(Math.hypot(craft.wx, craft.wz))} m/s`;
  let b = Math.atan2(-dx, -dz) - craft.yaw; b = Math.atan2(Math.sin(b), Math.cos(b)); const deg = Math.round(Math.abs(b) * 180 / Math.PI), up = Math.round(ground(...s.to) - craft.y);
  drawScreen(d, deg < 8 ? 'ahead' : deg + '° ' + (b > 0 ? 'left' : 'right'));
  $('g1').textContent = won ? 'Landed in the ring' : craft.state === 'landed' && craft.t === 0 ? (document.body.classList.contains('touch') ? 'Left stick up to take off' : 'Hold ↑ to take off') : s.t;
  $('g2').textContent = won ? 'Pick another site under Physics' : `Ring ${Math.round(d)} m ${deg < 8 ? 'ahead' : `away, ${deg}° ${b > 0 ? 'left' : 'right'}`}, ${Math.abs(up)} m ${up >= 0 ? 'above' : 'below'} you`;
}
function draw(dt) {
  heli.position.set(craft.x, craft.y, craft.z); heli.rotation.y = craft.yaw; lean.rotation.set(-craft.pitch, 0, -craft.roll);
  stepWreck(dt);
  spin += craft.rpm * Math.PI / 30 * dt; const f = Math.min(1, craft.rpm / 450); rotors.forEach((r, i) => { r.r.rotation.y = i ? -spin : spin; r.bm.opacity = 1 - .72 * f; r.d.material.opacity = f; });
  lod(cam.position.x, cam.position.z); placeRocks(craft.x, craft.z); stepDust(dt);
  sun.target.position.copy(heli.position); sun.position.copy(heli.position).addScaledVector(SUN, 80); beam.visible = !won && Math.hypot(craft.x - beam.position.x, craft.z - beam.position.z) > 8;
  const hold = playing && view < 2; if (hold !== document.body.classList.contains('held')) { document.body.classList.toggle('held', hold); if (!hold) for (const i of ['sl', 'sr']) $(i).style.left = $(i).style.top = ''; }
  if (hold) drawFeed();
  heli.visible = true; v1.set(craft.x, craft.y + .3, craft.z);
  if (view === 0 || !playing) {                                // chase
    const a = craft.yaw + camYaw, k = snap ? 1 : 1 - Math.exp(-dt * 5), want = new THREE.Vector3(Math.sin(a) * Math.cos(camEl), Math.sin(camEl), Math.cos(a) * Math.cos(camEl)).multiplyScalar(camD);
    camPos.lerp(want, k); cam.position.copy(v1).add(camPos); look.copy(v1); look.y += camD * .1;
    const g = ground(cam.position.x, cam.position.z) + .3; if (cam.position.y < g) cam.position.y = g; cam.up.set(0, 1, 0); cam.lookAt(look);
  } else if (view === 1) {                                     // standing at the launch point, zooming in as it flies away
    const f = SITES[site].from, a = Math.atan2(-(SITES[site].to[0] - f[0]), -(SITES[site].to[1] - f[1])), px = f[0] + Math.sin(a) * 9, pz = f[1] + Math.cos(a) * 9;
    cam.position.set(px, ground(px, pz) + 1.7, pz); 
    // The pilot stays put. The drone crosses the view freely, and the head turns only as it nears the edge.
    const X = v1.x - px, Y = v1.y - cam.position.y, Z = v1.z - pz, ty = Math.atan2(-X, -Z), tp = Math.atan2(Y, Math.hypot(X, Z)), vf = cam.fov * Math.PI / 180, wrap = q => Math.atan2(Math.sin(q), Math.cos(q));
    const spot = (innerWidth < 600 ? .1 : .27) + .46 * Math.min(1, Math.max(0, tp) / .7), aim = tp - Math.atan((spot - (innerWidth < 600 ? .04 : .38)) * Math.tan(vf / 2));
    if (snap) { gy = ty; gp = aim; } else { const e = wrap(ty - gy), l = vf * Math.min(.42, cam.aspect * .3); gy += (Math.abs(e) > l ? (e - Math.sign(e) * l) * (1 - Math.exp(-dt * 10)) : 0) + e * dt * .12; gp += (aim - gp) * (1 - Math.exp(-dt * 9)); }
    cam.quaternion.setFromEuler(e2.set(gp, gy, 0));
  } else if (view === 2) {                                     // nose
    e2.set(-craft.pitch + .12 - (camEl - .24), craft.yaw + camYaw, -craft.roll); cam.quaternion.setFromEuler(e2); cam.position.set(craft.x - Math.sin(craft.yaw) * .14, craft.y + .2, craft.z - Math.cos(craft.yaw) * .14); heli.visible = false;
  } else { cam.position.set(craft.x, craft.y + Math.max(12, camD * 5), craft.z + .01); cam.up.set(-Math.sin(craft.yaw), 0, -Math.cos(craft.yaw)); cam.lookAt(v1); }
  { const w = innerWidth, h = innerHeight; if (hold) cam.setViewOffset(w, h, 0, h * (w < 600 ? .02 : .19), w, h); else if (playing) cam.clearViewOffset(); else w > 760 ? cam.setViewOffset(w, h, -w * .2, 0, w, h) : cam.setViewOffset(w, h, 0, h * .17, w, h); }
  zoom += ((craft.state === 'crashed' ? 3 : 8) - zoom) * (craft.state === 'crashed' ? 1 - Math.exp(-dt * 2.2) : 1);   // look closer at a wreck
  const pilot = playing && view === 2, fv = pilot ? 72 : playing && view === 1 ? pilotFov() : 58; if (cam.fov !== fv) { cam.fov = fv; cam.updateProjectionMatrix(); }
  $('osd').style.display = pilot && Math.abs(camYaw) < .5 && craft.state !== 'crashed' ? '' : 'none';
  if (pilot) { const px = 400 / (2 * Math.tan(fv * Math.PI / 360)), pit = -craft.pitch + .12 - (camEl - .24);   // horizon line sits on the true horizon
    $('hz').setAttribute('transform', `rotate(${(craft.roll * -180 / Math.PI).toFixed(2)}) translate(0 ${(Math.tan(pit) * px).toFixed(1)})`); }
  dust.material.uniforms.px.value = innerHeight * ratio * .5 / Math.tan(cam.fov * Math.PI / 360); snap = false; sky.position.copy(cam.position); setPlumb(); R.render(scene, cam);
  { const far = cam.position.distanceTo(v1), on = playing && view < 2 && craft.state === 'flying', vy = craft.vy, hh = craft.y - ground(craft.x, craft.z); $('tag').style.display = on ? '' : 'none';
    if (on) { va.copy(v1).project(cam); $('tag').style.transform = `translate(${(va.x + 1) / 2 * innerWidth}px,${(1 - va.y) / 2 * innerHeight}px)`; $('tagb').style.display = view === 1 && far > 18 ? '' : 'none'; $('tagd').textContent = `${vy < -.15 ? '▼' : vy > .15 ? '▲' : '●'} ${f1(Math.max(0, hh))} m high`; $('tagv').textContent = (vy < -.15 ? `going down ${f1(-vy)} m/s` : vy > .15 ? `going up ${f1(vy)} m/s` : 'holding height') + (view === 1 && far > 35 ? `, ${Math.round(far)} m away` : ''); $('tag').className = vy < -3.4 ? 'fast' : ''; } }
  if (hold) drawPad(dt);
}
function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now;
  if (playing && !$('dlg').open) tick(dt); else if (!playing && !calm) camYaw += dt * .02;
  draw(dt); if (playing && (hudT += dt) > .08) { hudT = 0; hud(); }
  stepAudio(dt);
  if (raw < .2) slow = slow * .97 + (raw > .03 ? .03 : 0); if (slow > .8 && ratio > .8) { ratio *= .8; slow = 0; size(); }   // drop resolution on slow devices
  requestAnimationFrame(frame);
}
// keep the settings and craft when a new version reloads the page
const boot = d => { if (d && d.env) { site = d.site || 0; $('site').value = site; } restart(); if (d && d.env) { Object.assign(env, d.env); setWorld(d.world, true); mode(!!d.manual); } else setWorld('mars'); };
boot(window.claude?.hot?.data); window.claude?.hot?.snapshot?.(() => ({ site, world, manual, env: { ...env } }));
camYaw = -1.25; camEl = .12; camD = 2.7;
globalThis.__t = { au: () => au, craft, keys, chunks, R, cam, SITES, ground, restart, tick, draw, hud, set: o => { if ('view' in o) view = o.view; if ('camD' in o) camD = o.camD; if ('camEl' in o) camEl = o.camEl; if ('camYaw' in o) camYaw = o.camYaw; snap = true; } };
R.compile(scene, cam); R.compile(cs, cc);   // build every shader now, so nothing stalls mid-flight
$('go').disabled = false; $('go').textContent = 'Start flying';
$('go').onclick = () => { playing = true; $('start').hidden = true; $('hud').hidden = false; camYaw = 0; camEl = .24; camD = 5.2; snap = true; $('go').blur(); soundOn(true); layoutPad(); hud(); };
requestAnimationFrame(frame);
})();
