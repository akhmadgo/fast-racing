// How the weather looks: grey light, wet road, falling rain, splashes and the spray behind the cars. What the weather is, and what it does to grip, is in js/weather.js.
//
// Three sets of numbers (U) reach every shader of a track; the shaders read them through HEAD:
//   wA  water beside the line, water on the line, rain falling now, seconds       wB  cloud 0..1, haze 0..1, sun left after clouds 0..1, shine of the road 0..1
//   wL  light of a grey sky on a white surface (rgb), .w: brightness of a distant flash
// Rules for speed: everything is made while the track loads and stays in the scene (amount zero when it is not needed), every change is a number in a uniform, and all motion is
// worked out on the graphics chip. The processor only writes the birth of each puff of spray. Nothing is made anew while driving.
{ globalThis.G ??= {};
const { min, max, abs, floor, exp, sqrt, hypot, random } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, step = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, wrap = (v, b) => ((v % b) + b) % b;
const four = (x, y, z, w) => ({ value: { x, y, z, w, isVector4: true } }), U = { wA: four(0, 0, 0, 0), wB: four(0, 0, 1, .62), wL: four(.5, .52, .55, 0) }, set = (u, x, y, z, w) => { const v = u.value; v.x = x; v.y = y; v.z = z; v.w = w; };

// wSky: the colour of a grey sky, darker at the horizon as on real overcast days. wOver: clear sky colour c in direction n, with the clouds of today.
const HEAD = `
#ifndef W_UNI
#define W_UNI
uniform vec4 wA,wB,wL;
vec3 wSky(vec3 n){return wL.rgb*(.72+.42*max(n.y,0.));}
vec3 wOver(vec3 c,vec3 n){return mix(c,wSky(n),wB.x)+wL.w*vec3(.8,.85,1.)*wB.x;}
#endif
`;
// The road in the wet. Water fills the gaps between the stones: the asphalt gets darker, then it shines, and puddles lie at fixed places.
// off: metres from the racing line. low: how deep this spot lies between the stones. k, rough, n: colour, roughness and normal of the road, changed here. flat0: normal of still water. hard: 1 asphalt, 0 grass.
// Leaves behind wetW (water, 0..1.5) and wetF (how closed the water surface is, 0..1).
const ROAD = `
${G.Weather?.PUDDLE || ''}
float wetW=0.,wetF=0.,wetP=0.;
vec2 wHash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec2 wRings(vec2 p,float t){vec2 s=vec2(0.);for(int k=0;k<2;k++){vec2 q=p*(k==0?2.6:3.7)+float(k)*7.3;vec2 i=floor(q);float a=t*(1.5+.3*float(k))+wHash(i).x*9.,c=floor(a);a-=c;vec2 h=wHash(i+c*17.3)*.5+.25,d=q-i-h;float r=length(d),R=a*.30;s+=d/max(r,1e-3)*sin((r-R)*60.)*exp(-(r-R)*(r-R)*900.)*(1.-a);}return s;}
void wetRoad(vec3 p,float off,float dist,float low,inout vec3 k,inout float rough,inout vec3 n,vec3 flat0,float hard){
  float q=off/1.9;wetW=mix(wA.x,wA.y,exp(-q*q));if(wetW<=.001)return;float pud=wPuddle(p.xz,wA.x);wetW+=.55*pud;wetP=pud;
  wetF=smoothstep(.04,.62,wetW*1.15+low*.30*(1.-min(wetW,1.)));float dark=smoothstep(0.,.22,wetW+low*.05);
  k*=mix(1.,.46,dark*hard)*mix(1.,.80,dark*(1.-hard));k*=1.-.35*pud*hard;
  float f=wetF*hard;rough=mix(rough,mix(.34,.10,max(pud,wetF*.6)),f);n=normalize(mix(n,flat0,f*(.72+.26*pud)));
  if(wA.z>.02&&dist<34.){vec2 r=wRings(p.xz,wA.w)*wA.z*smoothstep(34.,10.,dist)*f;n.xz+=r*.16;}
}`;

// For the camera pass of the detailed look (fine.js). The road writes minus its mirror strength into the alpha of the picture; there each dot follows its mirrored ray through the depth of
// the picture and takes the colour it meets: cars, barriers, trees, lamps. What is not in the picture keeps the colour of the sky, which the road has drawn already.
const POST = { decl: `${HEAD}
vec2 wH2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec4 wT(vec2 p){return texture2D(tC,min(p*kM.xy,kM.zw));}
vec2 wLens(vec2 u,float asp){if(wA.z<.03)return vec2(0.);vec2 p=u*vec2(asp,1.)*6.5,i=floor(p),h=wH2(i+3.);float t=wA.w*.22+h.x*5.,c=floor(t);t-=c;h=wH2(i*1.7+c*5.3);if(h.x>.07*wA.z+.01)return vec2(0.);vec2 f=p-i-.22-.56*wH2(i+c*9.1);f.y*=.86;float R=.05+.07*h.y,r=length(f)/R;return r<1.?-f*.16*sqrt(1.-r*r)*smoothstep(0.,.04,t)*smoothstep(1.,.75,t):vec2(0.);}
vec3 wMirror(vec3 c,vec2 q,float z,vec2 tn,mat4 back){float k=-wT(q).a;if(z>220.)return c;{vec4 a4=vec4(wT(q+vec2(px.x,0.)).a,wT(q-vec2(px.x,0.)).a,wT(q+vec2(0.,px.y)).a,wT(q-vec2(0.,px.y)).a);float kn=-min(min(a4.x,a4.y),min(a4.z,a4.w));if(k<kn*.9&&kn>.015)k=kn*clamp((k+1.)/(kn+1.),0.,1.);}if(k<.015)return c;
 vec3 P=vec3((q*2.-1.)*tn*z,-z),W=(back*vec4(P,1.)).xyz;vec2 g=(wH2(floor(W.xz*24.)+floor(wA.w*8.)*wA.z)-.5)*vec2(.020,.020)*(1.+wA.z);vec3 N=normalize(vec3(g.x,1.,g.y)*mat3(back)),V=normalize(P),D=reflect(V,N);float t=.22+z*.012,a=0.,hit=0.;vec2 s=q;
 for(int i=0;i<15;i++){vec3 X=P+D*t;if(X.z>-.2)break;s=X.xy/(-X.z*tn)*.5+.5;if(s.y>1.||s.y<0.)break;s.x=clamp(s.x,.003,.997);float d=-X.z-zz(s);if(d>0.){if(d<t*.5+.5){float b=t;for(int j=0;j<4;j++){float m=(a+b)*.5;X=P+D*m;s=X.xy/(-X.z*tn)*.5+.5;s.x=clamp(s.x,.003,.997);if(-X.z-zz(s)>0.)b=m;else a=m;}hit=1.;t=b;break;}}a=t;t*=1.42;}
 if(hit<.5)return c;float e=smoothstep(1.,.93,s.y);vec2 v=vec2(0.,.0035+.010*min(t*.06,1.));vec3 m=min(wT(s).rgb,vec3(6.))*.4+min(wT(s+v).rgb,vec3(6.))*.3+min(wT(max(s-v,vec2(0.))).rgb,vec3(6.))*.3;
 return max(c+k*e*(m-wOver(vec3(.40,.54,.80),vec3(0.,.12,0.))),c*.35);}` };

// The cars mirror a picture of the clear sky; under clouds they mirror the grey one. chunk: three's own code for that picture.
const cars = chunk => HEAD + chunk.replace('return PI * envMapColor.rgb * envMapIntensity;', 'return PI*mix(envMapColor.rgb,wL.rgb*(.62+.38*worldNormal.y),wB.x)*envMapIntensity;').replace('return envMapColor.rgb * envMapIntensity;', 'return mix(envMapColor.rgb,wSky(reflectVec)*mix(.16,1.,smoothstep(-.10-roughness*.4,.06+roughness*.4,reflectVec.y)),wB.x)*envMapIntensity;');

// Blowing sand: pale bands that run over the ground with the wind. wB.w is the strength there.
const SNAKES = 'if(wB.w>.01&&wx.x>.02){vec2 w=vec2(dot(wp.xz,vec2(.933,.359)),dot(wp.xz,vec2(-.359,.933)));float a=texture2D(tD,vec2(w.x*.0052-wA.w*.060,w.y*.034)).b,b=texture2D(tD,vec2(w.x*.0021-wA.w*.026,w.y*.011+.4)).b,s=smoothstep(.47,.66,a*.62+b*.44)*wB.w;gl_FragColor.rgb=mix(gl_FragColor.rgb,skyCol(vec3(0.,.02,1.))*vec3(1.12,1.05,.98),s*.62*smoothstep(1.5,7.,length(wp-cameraPosition)));}';
const LOW = () => G.settings?.quality === 'low', MID = () => G.settings?.quality === 'medium';
// light of the grey sky, by track
const GREY = { fine: [.50, .52, .555], circuit: [.60, .625, .66], alps: [.56, .625, .72], earth: [.62, .58, .52], harbour: [.075, .072, .080] };

// ---------- light and air: called by terrain.js after it worked out its own light ----------
// c: { sun, hemi, scene, WX, L, fine, id, film }, o: the state (rain, cloud, haze, shine, flash). Only strengths and colours change, never which lights there are.
let tint = null; const FOG = .0062, REST = { cloud: 0, haze: 0, rain: 0, flash: 0 };
function grade(c, o) {
  const m = tint ||= new G.THREE.Color(), k = o.cloud, g = GREY[c.fine ? 'fine' : c.id] || c.L.grey || GREY.circuit, d = (1 - .30 * o.rain) * (1 + o.flash * .6), night = c.id === 'harbour' || c.L.night;
  set(U.wB, night ? 0 : k, o.haze, (1 - k) ** 2, c.id === 'earth' ? o.sand : o.shine); set(U.wL, g[0] * d, g[1] * d, g[2] * d, o.flash * .25); if (night) { const M = c.L.mist, f = c.scene.fog; if (M && f) { const q = c.film(M, c.L.exp); f.color.lerp(m.setRGB(q[0], q[1], q[2]), .85 * o.haze); f.density *= 1 + 12 * o.haze; } return; }
  c.sun.intensity *= 1 - .97 * k; c.sun.shadow.intensity *= 1 - .6 * k; c.WX.value.w *= max(0, 1 - 1.6 * k) ** 2; if (o.sand > 0) { c.WX.value.x = max(c.WX.value.x, .75 * o.sand); c.WX.value.w *= 1 - .6 * o.sand; }
  const h = c.fine ? 3.4 : c.L.hemi[2] * (c.id === 'alps' ? 1.85 : 1.55), e = 1 / max(g[0], g[1], g[2]); c.hemi.color.lerp(m.setRGB(g[0] * e, g[1] * e, g[2] * e), k); c.hemi.intensity = mix(c.hemi.intensity, h * g[2] * d, k); c.scene.environmentIntensity *= 1 - .3 * k;
  if (c.scene.fog) { const f = c.film([g[0] * d * .78, g[1] * d * .78, g[2] * d * .78], c.L.exp); c.scene.fog.color.lerp(m.setRGB(f[0], f[1], f[2]), k); if (c.fine) c.scene.fog.density *= 1 + 7 * o.haze; else if (c.L.fog) c.scene.fog.density = c.L.fog(o.haze); else { c.scene.fog.density += FOG * 1.5 * o.haze; if (o.sand > 0) { const s = c.film([.50, .37, .22], c.L.exp); c.scene.fog.color.lerp(m.setRGB(s[0], s[1], s[2]), .7 * o.sand); } } }
}

// The same place about an hour before sunset: a warm low sun, long shadows, a sky that goes from orange to deep blue.
const evening = L => ({ ...L, exp: L.exp * 1.12, sun: [0xffb26a, L.sun[1] * .95], hemi: [0x9fa9d6, 0xa8764c, L.hemi[2] * .80], disc: .99996, discC: [34, 18, 7], sky: [[.86, .50, .27], [.075, .135, .36], [1.10, .52, .16], 40, [.52, .24, .08], 4], lo: -.02, hi: .55 });

// a sheet of four soft puffs
function puffs(T) { const n = 128, N = 256, d = new Uint8Array(N * N * 4), r = G.rng(12), grid = Array.from({ length: 65 * 65 }, () => r()), at = (x, y) => { const i = floor(x), j = floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (p, q) => grid[(q & 63) * 65 + (p & 63)]; return mix(mix(g(i, j), g(i + 1, j), a), mix(g(i, j + 1), g(i + 1, j + 1), a), b); };
  for (let q = 0; q < 4; q++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = (x + .5) / n * 2 - 1, Y = (y + .5) / n * 2 - 1, R = hypot(X, Y), a = X * 2.2 + q * 11, b = Y * 2.2 + q * 7, f = .5 * at(a + 9, b + 9) + .28 * at(a * 2.1 + 3, b * 2.1) + .14 * at(a * 4.3, b * 4.3 + 5) + .08 * at(a * 9, b * 9), e = step(1, .1, R + (f - .5) * .8) * step(1, .82, R), i = ((y + (q >> 1) * n) * N + x + (q & 1) * n) * 4; d[i] = d[i + 1] = d[i + 2] = 255 * clamp(.62 + (f - .5) * 1.1 + Y * .14, 0, 1); d[i + 3] = 255 * e * clamp(.25 + 1.25 * f, 0, 1); }
  const t = new T.DataTexture(d, N, N); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

const TONE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
// ---------- everything that moves ----------
G.makeWeatherView = (world, ev, renderer) => {
  const T = G.THREE, P = ev.weather, scene = world.scene, W = world.cfg, rainy = !!P && !P.dry, sandy = !!P?.def.sand, junk = [], own = o => (junk.push(o), o), S = { cloud: 0, haze: 0, rain: 0, sand: 0, shine: 0, flash: 0, gold: 0 }, root = new T.Group(); root.name = 'weather'; scene.add(root);
  const light = { value: new T.Color(.5, .5, .55) }, clock = { value: 0 }, quad = own(new T.PlaneGeometry(1, 1)), eye = new T.Vector3(), was = new T.Vector3(), vel = new T.Vector3(), dir = new T.Vector3(0, 0, -1); let time = 0, fresh = true, flash = 0, boltAt = 0, cover = 0, count = 0;
  const calm = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const inst = n => { const g = own(new T.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = n; return g; }, draw = (g, m, order) => { const o = new T.Mesh(g, own(m)); o.frustumCulled = false; o.renderOrder = order; o.matrixAutoUpdate = false; root.add(o); return o; }, mat = (uniforms, vertexShader, fragmentShader) => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms, vertexShader, fragmentShader: fragmentShader + TONE });
  const seeds = (g, n, s) => { const a = new Float32Array(n * 4), r = G.rng(s); for (let i = 0; i < a.length; i++) a[i] = r(); g.setAttribute('at', new T.InstancedBufferAttribute(a, 4)); };

  // ----- drops in the air (or grains of blown sand): thin lines in a box that travels with the camera -----
  const NR = LOW() ? 700 : MID() ? 1500 : 2400, box = sandy ? [30, 2.4, 30] : [24, 13, 24], fall = sandy ? [13, -.15, 5] : [1.6, -8.6, .9], blur = sandy ? .035 : .017; let drops = null, R = null;
  if (rainy || sandy) { const g = inst(1); seeds(g, NR, 31); R = { light, B: { value: new T.Vector3(...box) }, off: { value: new T.Vector3() }, mid: { value: new T.Vector3() }, dash: { value: new T.Vector3() }, px: { value: new T.Vector2(1, 1) }, k: { value: 0 } };
    drops = draw(g, mat(R, `attribute vec4 at;uniform vec3 B,off,mid,dash;uniform vec2 px;varying float a,v;void main(){vec3 p=mod(at.xyz*B+off,B)-B*.5+mid,q=p+dash*(.7+.6*at.w);vec4 c0=projectionMatrix*viewMatrix*vec4(p,1.),c1=projectionMatrix*viewMatrix*vec4(q,1.);float d=c0.w;a=0.;v=position.y+.5;
      if(c0.w<.35||c1.w<.35){gl_Position=vec4(2.,2.,2.,1.);return;}vec2 s0=c0.xy/c0.w,s1=c1.xy/c1.w,t=(s1-s0)*px;float l=length(t);t=l>1e-3?t/l:vec2(0.,1.);vec4 c=position.y>0.?c1:c0;float w=.0042*px.y/c0.w,o=max(w,.75);c.xy+=(vec2(-t.y,t.x)*position.x*2.*o+t*(position.y>0.?.8:-.8))/px*c.w;gl_Position=c;a=min(1.,w/o*1.5)*smoothstep(.5,1.6,d)*smoothstep(B.x*.72,B.x*.45,d)*min(1.,26./max(l,1.)+.30);}`,
      `uniform vec3 light;uniform float k;varying float a,v;void main(){gl_FragColor=vec4(light*${sandy ? '1.' : W.lampLight ? '2.4' : '1.35'},a*k*smoothstep(0.,.25,v)*smoothstep(1.,.6,v));`), 12); }

  // ----- where drops hit the ground near the car -----
  const NS = LOW() ? 0 : MID() ? 130 : 260; let Z = null;
  if (rainy && NS) { const g = inst(NS); seeds(g, NS, 32); Z = { light, t: clock, mid: { value: new T.Vector3() }, tilt: { value: new T.Vector2() }, k: { value: 0 } };
    draw(g, mat(Z, `attribute vec4 at;uniform float t,k;uniform vec3 mid;uniform vec2 tilt;varying vec3 u;float h(float n){return fract(sin(n)*43758.5453);}void main(){float a=t*(4.5+2.*at.w)+at.x*9.,c=floor(a);a-=c;if(h(c+at.w*37.)>k){gl_Position=vec4(2.,2.,2.,1.);return;}vec2 p=vec2(h(c*1.7+at.y*91.),h(c*2.3+at.z*73.))*22.;p=mod(p-mid.xz,22.)-11.;vec3 q=vec3(mid.x+p.x,mid.y+dot(p,tilt)+.012,mid.z+p.y);vec4 m=viewMatrix*vec4(q,1.);m.xy+=vec2(position.x*1.5,position.y+.3)*(.045+.05*at.w)*(.45+a);gl_Position=projectionMatrix*m;u=vec3(position.xy*2.,(1.-a)*smoothstep(1.,2.5,-m.z)*smoothstep(15.,8.,-m.z));}`,
      'uniform vec3 light;varying vec3 u;void main(){float r=length((u.xy+vec2(0.,.6))*vec2(1.,3.2)),b=smoothstep(.35,.0,abs(r-.75))*.6+smoothstep(.55,.0,length((u.xy+vec2(0.,.15))*vec2(2.6,1.1)));gl_FragColor=vec4(light*' + (W.lampLight ? '1.3' : '1.1') + ',min(1.,b)*u.z*.26);'), 6); }

  // ----- spray thrown up by the tyres: a ring of puffs, each written once and moved by the graphics chip -----
  const NP = LOW() ? 200 : MID() ? 520 : 900, range = [{ start: 0, count: 0 }, { start: 0, count: 0 }], due = new Float32Array(24); let data = null, buf = null, head = 0;
  if (rainy) { data = new Float32Array(NP * 12); for (let i = 0; i < NP; i++) data[i * 12 + 8] = -1; buf = new T.InstancedInterleavedBuffer(data, 12, 1); buf.setUsage(T.DynamicDrawUsage); const g = inst(NP); g.setAttribute('p', new T.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('v', new T.InterleavedBufferAttribute(buf, 4, 4)); g.setAttribute('w', new T.InterleavedBufferAttribute(buf, 4, 8));
    // p: place and time of birth, v: speed and size, w: life, strength, a random number, how much it grows
    draw(g, mat({ light, t: clock, map: { value: own(puffs(T)) } }, `attribute vec4 p,v,w;uniform float t;varying vec3 q;varying float hy;void main(){float a=t-p.w,l=a/max(w.x,.01);if(w.x<=0.||l<0.||l>1.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 c=p.xyz+v.xyz*(1.-exp(-1.9*a))/1.9-vec3(0.,.35*a*a,0.);float s=v.w*(1.+w.w*sqrt(l)),r=(w.z-.5)*(2.+l*1.4),cr=cos(r),sr=sin(r);vec4 m=viewMatrix*vec4(c,1.);vec2 e=mat2(cr,sr,-sr,cr)*position.xy*s;m.xy+=e;hy=c.y+dot(e,(viewMatrix*vec4(0.,1.,0.,0.)).xy)-p.y+.25;gl_Position=projectionMatrix*m;q=vec3((position.xy+.5+vec2(step(.5,fract(w.z*7.)),step(.5,fract(w.z*13.))))*.5,w.y*smoothstep(0.,.10,l)*(1.-l)*(1.-l*.35)*smoothstep(.8,4.5,-m.z));}`,
      'uniform vec3 light;uniform sampler2D map;varying vec3 q;varying float hy;void main(){vec4 c=texture2D(map,q.xy);gl_FragColor=vec4(light*(.62+.62*c.r),c.a*q.z*smoothstep(0.,.45,hy));'), 8); }
  function puff(x, y, z, vx, vy, vz, size, life, alpha, grow) { const i = head % NP * 12; data[i] = x; data[i + 1] = y; data[i + 2] = z; data[i + 3] = time; data[i + 4] = vx; data[i + 5] = vy; data[i + 6] = vz; data[i + 7] = size; data[i + 8] = life; data[i + 9] = alpha; data[i + 10] = random(); data[i + 11] = grow; head++; }
  function spray(cars, dt, me) { const from = head, q = (LOW() ? .4 : MID() ? .7 : 1) * (G.thrift ? .6 : 1);
    for (let c = 0; c < cars.length && c < 24; c++) { const v = cars[c], w = v.water; if (!w || v.speed < 9) { due[c] = 0; continue; } if (hypot(v.x - eye.x, v.z - eye.z) > 170) continue;
      let wet = 0; for (let e = 0; e < 4; e++) wet += min(1.2, w[e]) * (v.wheels[e].contact ? .25 : 0); if (wet < .03) continue; const k = min(1, v.speed / 70), mine = v === me ? .38 : 1; due[c] += dt * q * (12 + 54 * k) * min(1, .35 + wet); let n = min(6, due[c] | 0); due[c] -= n;
      while (n-- > 0) { const e = random() < .28 ? (random() < .5 ? 0 : 1) : (random() < .5 ? 2 : 3), u = v.wheels[e], a = random(), b = random() * 2 - 1, back = random() * dt, gx = u.gx || v.x, gz = u.gz || v.z, y = world.ground(gx, gz);
        // either the sharp fan right behind a tyre, or the cloud that hangs behind the car and hides the road
        if (random() < .30) puff(gx + v.vx * back, y + .22, gz + v.vz * back, v.vx * (.62 + .2 * a) + b * 1.6, 1.4 + 3.2 * a * k, v.vz * (.62 + .2 * a) - b * 1.6, .42 + .3 * a, .34 + .2 * a, .46 * wet * mine, 2.6);
        else puff(gx + v.vx * back + b * .4, y + .35 + .5 * a, gz + v.vz * back + b * .3, v.vx * (.40 + .22 * a) + b * 2.2, .9 + 2.4 * a * k, v.vz * (.40 + .22 * a) - b * 2.2, .9 + .9 * a, .9 + 1.0 * a, (.15 + .30 * k) * min(1, wet) * mine, 2.6 + 2.0 * k); } }
    if (head === from) return; const n = min(NP, head - from), i = (head - n) % NP, one = min(n, NP - i), L = buf.updateRanges; L.length = 0; range[0].start = i * 12; range[0].count = one * 12; L.push(range[0]); if (n > one) { range[1].start = 0; range[1].count = (n - one) * 12; L.push(range[1]); } buf.needsUpdate = true; }

  function lightHere() { const c = light.value, g = U.wL.value, l = W.dustLight?.(eye.x, eye.z); if (l) c.setRGB(.05 + .20 * l[0], .05 + .20 * l[1], .055 + .20 * l[2]); else if (W.lampLight) { const k = W.lampLight(); c.setRGB(.46 * k, .45 * k, .44 * k); } else if (sandy) c.setRGB(.92, .74, .50); else c.setRGB(g.x * .92, g.y * .93, g.z * .95); }
  const off = (a, b) => abs(a - b) > .004;
  const self = {
    bolt: null, state: S,
    // cars: the vehicles seen now, me: the player's one
    update(cam, dt, cars, me) {
      if (!P) return; dt = min(.1, dt || 0); time += dt; clock.value = time; const o = ev.wx; cam.updateMatrixWorld(); cam.getWorldPosition(eye); if (fresh || eye.distanceToSquared(was) > 400) { vel.set(0, 0, 0); was.copy(eye); } if (dt > .001) { const k = min(1, dt * 12); vel.x += ((eye.x - was.x) / dt - vel.x) * k; vel.y += ((eye.y - was.y) / dt - vel.y) * k; vel.z += ((eye.z - was.z) / dt - vel.z) * k; } was.copy(eye);
      const now = ev.phase === 'quali' ? 0 : ev.total || 0; if (boltAt < P.bolts.length && now >= P.bolts[boltAt].t) { const b = P.bolts[boltAt++]; if (now - b.t < 1) { flash = calm ? 0 : .9 - .4 * b.far; self.bolt?.(b); } } flash *= exp(-dt * 5);
      if (W.roof && count++ % 6 === 0) { const w = world.where?.(eye.x, eye.z); cover = w ? W.roof(w.s) : 0; }
      if (fresh || off(S.cloud, o.cloud) || off(S.haze, o.haze) || off(S.rain, o.rain) || off(S.sand, o.sand) || off(S.shine, o.shine) || off(S.flash, flash < .01 ? 0 : flash)) { S.cloud = o.cloud; S.haze = o.haze; S.rain = o.rain; S.sand = o.sand; S.shine = o.shine; S.flash = flash < .01 ? 0 : flash; S.gold = o.gold; world.setAir?.(S); W.sky?.(S); lightHere(); W.setSnow?.(o.snow); } else if (W.dustLight || W.lampLight) lightHere();
      fresh = false; set(U.wA, o.wet, o.line, o.rain * (1 - cover), time % 600); cam.getWorldDirection(dir);
      if (drops) { const on = (sandy ? o.sand : o.rain) * (1 - cover), m = R.mid.value, f = R.off.value; drops.geometry.instanceCount = max(1, NR * min(1, .25 + .85 * on) | 0); R.k.value = on > .01 ? (sandy ? .55 : .40) * min(1, .4 + on) : 0;
        m.set(eye.x + dir.x * box[0] * .36, sandy ? world.ground(eye.x + dir.x * 10, eye.z + dir.z * 10) + 1.1 : eye.y + dir.y * 4 + 1.5, eye.z + dir.z * box[2] * .36); f.set(wrap(fall[0] * time - m.x + box[0] / 2, box[0]), wrap(fall[1] * time - m.y + box[1] / 2, box[1]), wrap(fall[2] * time - m.z + box[2] / 2, box[2]));
        const D = R.dash.value.set((fall[0] - vel.x) * blur, (fall[1] - vel.y) * blur, (fall[2] - vel.z) * blur), l = D.length(); if (l > .85) D.multiplyScalar(.85 / l); R.px.value.set(G.dots.w * .5, G.dots.h * .5); }
      if (Z) { const m = Z.mid.value, c = me || eye, x = c.x + dir.x * 3, z = c.z + dir.z * 3; m.set(x, world.ground(x, z), z); Z.tilt.value.set((world.ground(x + 6, z) - world.ground(x - 6, z)) / 12, (world.ground(x, z + 6) - world.ground(x, z - 6)) / 12); Z.k.value = o.rain * (1 - cover) * (hypot(vel.x, vel.z) > 45 ? .5 : 1); }
      if (data) spray(cars, dt, me);
    },
    clear() { if (data) { for (let i = 0; i < NP; i++) data[i * 12 + 8] = -1; buf.updateRanges.length = 0; buf.needsUpdate = true; } flash = 0; boltAt = 0; fresh = true; due.fill(0); },
    dispose() { scene.remove(root); for (const o of junk) o.dispose(); world.setAir?.(null); W.sky?.(REST); set(U.wA, 0, 0, 0, 0); set(U.wB, 0, 0, 1, .62); W.setSnow?.(.1); }
  }; return self;
};
G.WeatherView = { FOG, SNAKES, U, HEAD, ROAD, POST, cars, evening, grade, GREY };
}
