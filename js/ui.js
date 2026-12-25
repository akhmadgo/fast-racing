// Front end: planet pictures, menus, HUD, input. Vanilla DOM. See the end of the file for G.makeUI / G.readInput.
{ globalThis.G ??= {};
const IDS = ['mars', 'moon', 'earth', 'titan'];
// ---------- planet pictures: a small ray-marched landscape per world, drawn once and kept as a flat picture ----------
const FRAG = `#version 300 es
precision highp float; out vec4 O; uniform vec2 R; uniform int W, AA, GL; uniform float SH;
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+71.7));}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p,int o){float a=.5,s=0.;for(int i=0;i<o;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
float rk(vec2 p,float s,float d,float flatn){vec2 c=floor(p/s);float m=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=c+vec2(i,j);if(h1(g+9.)<d){vec2 q=h2(g+4.);float r=s*(.07+.3*q.x*q.x*q.x);vec2 v=p-(g+.25+.5*q)*s;float an=atan(v.y,v.x);float l=length(v)/r*(1.+.16*sin(an*3.+q.x*20.)+.1*sin(an*5.+q.y*30.));if(l<1.)m=max(m,r*flatn*pow(1.-l*l,.42)*(.8+.4*ns(p/r*2.)));}}return m;}
float cr(vec2 p,float s,float d){vec2 c=floor(p/s);float m=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=c+vec2(i,j);if(h1(g+2.)<d){vec2 q=h2(g+7.);float r=s*(.12+.26*q.x*q.x);float l=length(p-(g+.3+.4*q)*s)/r;if(l<2.2)m+=r*(l<1.?.34*(l*l-1.)+.09:.09*exp(-(l-1.)*3.2));}}return m;}
float dn(float x){x=fract(x);return x<.72?smoothstep(0.,.72,x):1.-smoothstep(.72,1.,x);}
float H(vec2 p,int q){float D=length(p),h;
 if(W==0){h=(fb(p*.018,4)-.5)*9.;float m=fb(p*.0021+vec2(4.3,1.7),5);float e=smoothstep(190.,520.,D);h+=e*(smoothstep(.47,.56,m)*62.+smoothstep(.57,.63,m)*58.+(fb(p*.02,4)-.5)*26.*smoothstep(.45,.55,m));
  h+=smoothstep(.42,.62,ns(p*.03+7.))*.42*dn((p.y+p.x*.25)*.3+fb(p*.12,2)*2.2);if(D<170.){h+=rk(p,7.,.55,.62);if(q>0)h+=rk(p+31.,2.1,.6,.6);if(q>1)h+=rk(p+3.,.62,.5,.55)+.05*fb(p*4.,3);}}
 else if(W==1){h=(fb(p*.008,4)-.5)*16.+smoothstep(420.,1500.,D)*pow(fb(p*.0011+vec2(2.2,5.1),4),2.)*620.;h+=cr(p,150.,.7)*1.1+cr(p+40.,34.,.6)+cr(p+9.,9.,.55);if(D<130.){h+=cr(p+3.,2.6,.55)*.9;h+=rk(p,8.,.3,.7);if(q>0)h+=rk(p+17.,2.4,.35,.65);if(q>1)h+=.04*fb(p*6.,3)+rk(p+5.,.5,.3,.6);}}
 else if(W==2){float w=fb(p*.0045,3);float big=dn((p.y*.8+p.x*.45)*.0062+w*2.1);h=pow(big,1.25)*34.*smoothstep(10.,190.,D+60.*w)+ (fb(p*.01,3)-.5)*7.;float e=smoothstep(900.,1700.,D);h+=e*smoothstep(.46,.6,fb(p*.0013+vec2(1.,8.),5))*150.;h+=.13*dn((p.y*.9-p.x*.4)*.62+fb(p*.06,3)*5.)*smoothstep(260.,40.,D);if(D<80.&&q>0)h+=rk(p+12.,6.,.14,.6);if(q>1)h+=.012*ns(p*14.);}
 else{float w=fb(p*.004+3.,3);h=pow(dn((p.y+p.x*.12)*.0085+w*1.7),1.4)*24.*smoothstep(25.,190.,D)+(fb(p*.015,3)-.5)*5.;if(D<150.){h+=rk(p,4.,.42,.55);if(q>0)h+=rk(p+7.,1.3,.55,.55);if(q>1)h+=.03*fb(p*5.,3);}}
 return h;}
vec3 sunv(){return W==0?normalize(vec3(.72,.3,-.62)):W==1?normalize(vec3(-.82,.33,-.1)):W==2?normalize(vec3(-.62,.52,-.2)):normalize(vec3(.4,.6,-.5));}
vec3 sky(vec3 d,vec3 s){float y=max(d.y,0.),c=max(dot(d,s),0.);
 if(W==0){vec3 k=mix(vec3(.80,.56,.37),vec3(.47,.30,.20),pow(y,.55));k+=vec3(.30,.36,.42)*pow(c,26.)*.75+vec3(.16,.11,.07)*pow(c,5.);return mix(k,vec3(1.,.98,.96),smoothstep(.99975,.99988,c));}
 if(W==1){vec2 u=vec2(atan(d.x,-d.z),d.y)*170.;vec2 g=floor(u);float t=h1(g+5.);vec3 k=vec3(.9,.95,1.)*step(.972,t)*smoothstep(.55,.1,length(fract(u)-.5))*(.25+.75*h1(g));
  vec3 e=normalize(vec3(.40,.365,-1.));vec3 X=normalize(cross(e,vec3(0,1,0))),Y=cross(X,e);vec2 q=vec2(dot(d,X),dot(d,Y))/.062;float r=length(q);if(dot(d,e)>0.&&r<1.){vec3 n=vec3(q,sqrt(1.-r*r));float l=max(0.,dot(n,normalize(vec3(-.75,.35,.62))));vec2 m=n.xy*2.+n.z*.6;float land=smoothstep(.52,.58,fb(m*1.3+2.,5)),cl=smoothstep(.46,.72,fb(vec2(m.x*1.4+fb(m*2.,3)*1.3,m.y*2.8)+9.,5));vec3 a=mix(vec3(.05,.16,.38),vec3(.32,.30,.16),land);a=mix(a,vec3(.95),cl*.85);k=a*l*1.25+vec3(.2,.45,.9)*pow(1.-n.z,2.5)*l;}return k;}
 if(W==2){vec3 k=mix(vec3(.80,.86,.86),vec3(.16,.40,.66),pow(y,.48));k+=vec3(.5,.38,.2)*pow(c,9.)*.4;float cl=smoothstep(.5,.85,fb(d.xz/(d.y+.12)*vec2(.7,2.4),5));return mix(k,vec3(.97,.95,.9),cl*.42*smoothstep(0.03,.25,y));}
 return mix(vec3(.76,.50,.17),vec3(.50,.29,.08),pow(y,.6))+vec3(.16,.12,.05)*pow(c,3.);}
vec3 land(vec2 uv){vec3 s=sunv(),ro=vec3(0.,0.,0.);ro.y=H(ro.xz,0)+(W==1?2.6:W==2?7.:2.5);float P=W==1?.02:W==2?-.02:.015;
 vec3 d=normalize(vec3(uv.x*.62,uv.y*.62+P+SH,-1.));float t=.6,h=0.,far=W==1?3600.:3000.;bool hit=false;
 for(int i=0;i<340;i++){vec3 p=ro+d*t;h=p.y-H(p.xz,t<60.?1:0);if(h<.0012*t){hit=true;break;}t+=max(.012*t*.25,h*.38);if(t>far)break;}
 vec3 sk=sky(d,s);if(!hit)return sk;vec3 p=ro+d*t;float e=max(.012,.0014*t);int q=t<60.?2:1;float c0=H(p.xz,q);vec3 n=normalize(vec3(c0-H(p.xz+vec2(e,0),q),e,c0-H(p.xz+vec2(0,e),q)));
 float sd=1.,k=.05+.01*t;vec3 o=vec3(p.x,c0+.01+.002*t,p.z);for(int i=0;i<48;i++){vec3 w=o+s*k;float g=w.y-H(w.xz,t<40.?1:0);sd=min(sd,g/k*(W==1?60.:16.));if(sd<0.)break;k+=max(.03+.004*t,g*.5);if(k>500.)break;}sd=clamp(sd,0.,1.);
 float gr=fb(p.xz*3.,3),pa=fb(p.xz*.06,4),sl=1.-n.y;vec3 a;
 if(W==0){a=mix(vec3(.50,.245,.115),vec3(.66,.37,.20),pa);a=mix(a,vec3(.30,.165,.11),smoothstep(.12,.45,sl)*.75);if(t>160.)a=mix(a,vec3(.47,.26,.16)*(.75+.5*ns(vec2(p.y*.35,1.))),smoothstep(.15,.4,sl));}
 else if(W==1){a=vec3(.36,.355,.345)*(.75+.5*pa);}
 else if(W==2){a=mix(vec3(.84,.60,.35),vec3(.92,.70,.44),pa);if(t>850.)a=mix(a,vec3(.52,.34,.24),smoothstep(.12,.35,sl));}
 else{a=mix(vec3(.20,.125,.055),vec3(.40,.27,.12),pa);float ro2=t<150.?rk(p.xz,4.,.42,.55)+rk(p.xz+7.,1.3,.55,.55):0.;a=mix(a,vec3(.62,.50,.33),smoothstep(.02,.07,ro2));}
 a*=.8+.4*gr;float dif=max(dot(n,s),0.)*sd;vec3 c;
 if(W==1){c=a*(dif*3.1+.018);}
 else{vec3 sc=W==0?vec3(1.75,1.32,.98):W==2?vec3(1.95,1.62,1.2):vec3(.5,.34,.13);vec3 am=W==0?vec3(.44,.31,.23):W==2?vec3(.30,.38,.48):vec3(1.05,.66,.26);c=a*(sc*dif+am*(.55+.45*n.y));float f=1.-exp(-t/(W==0?1050.:W==2?2300.:330.));c=mix(c,sky(normalize(vec3(d.x,max(d.y,.015),d.z)),s),f);}
 return c;}
vec3 globe(vec2 u){float r=length(u);if(r>1.)return vec3(-1.);vec3 n=vec3(u,sqrt(1.-r*r));float l=pow(max(0.,dot(n,normalize(vec3(-.55,.42,.72)))),.8);vec2 m=vec2(atan(n.x,n.z),asin(n.y));vec3 a;
 float f=fb(m*vec2(1.7,2.3)+3.,6);
 if(W==0){a=mix(vec3(.38,.19,.12),vec3(.86,.48,.27),smoothstep(.36,.56,f));a=mix(a,vec3(.95,.93,.9),smoothstep(1.19,1.25,m.y+.12*f));}
 else if(W==1){a=mix(vec3(.34),vec3(.80,.79,.76),smoothstep(.38,.58,f))*(.82+.36*fb(m*9.,4));a+=.35*smoothstep(.09,.02,length(u-vec2(-.18,-.52)));}
 else if(W==2){float e=smoothstep(.47,.52,f+.04*sin(m.y*3.));a=mix(vec3(.05,.17,.36),mix(vec3(.78,.60,.36),vec3(.24,.38,.17),smoothstep(.25,.75,abs(m.y))),e);a=mix(a,vec3(.97),smoothstep(.5,.72,fb(vec2(m.x*2.+fb(m*3.,3)*1.6,m.y*4.)+11.,5))*.9);}
 else a=mix(vec3(.84,.56,.18),vec3(.92,.68,.30),.5+.5*sin(m.y*2.))*(.97+.06*f);
 vec3 c=a*(l*1.15+.03);if(W==2||W==3)c+=(W==2?vec3(.25,.5,.9):vec3(.55,.42,.5))*pow(r,7.)*l*.8;return c;}
vec3 tone(vec3 c){if(W!=1)c=c/(1.+.18*c);return pow(clamp(c,0.,1.),vec3(.86));}
void main(){vec3 c=vec3(0);float al=0.;for(int j=0;j<AA;j++)for(int i=0;i<AA;i++){vec2 f=gl_FragCoord.xy+(vec2(i,j)+.5)/float(AA)-.5;if(GL==1){vec3 g=globe((f-R*.5)/(R.y*.485));if(g.x>=0.){c+=tone(g);al+=1.;}}else{c+=tone(land((f-.5*R)/max(R.y,R.x*.56)*2.*vec2(1.)));al+=1.;}}
 float n2=float(AA*AA);O=vec4(c/n2,al/n2);if(GL==0)O.rgb+=(h1(gl_FragCoord.xy)-.5)/200.;}`;
const FLAT = { mars: ['#7d5035', '#cc9162', '#7a3f22', '#3a1c0f'], moon: ['#050506', '#0c0c0e', '#8b8985', '#2b2b2b'], earth: ['#3a72a8', '#cfdadb', '#d7a469', '#8b5a34'], titan: ['#8b5418', '#c98a35', '#6b451b', '#2c1c07'] };
const Scenes = (() => {
  let gl, cv, U, bad = false, busy = false, hold = false; const cache = new Map(), queue = [];
  function init() {
    if (gl || bad) return; try {
      cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: true }); if (!gl) throw 0;
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; }, p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0,1);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray()); U = n => gl.getUniformLocation(p, n);
    } catch (e) { bad = true; gl = null; if (e) console.info('Planet pictures use the plain version:', e.message || e); }
  }
  function flat(w, W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), k = FLAT[w] || FLAT.mars, y = H * .55, a = x.createLinearGradient(0, 0, 0, y), b = x.createLinearGradient(0, y, 0, H); a.addColorStop(0, k[0]); a.addColorStop(1, k[1]); b.addColorStop(0, k[2]); b.addColorStop(1, k[3]); x.fillStyle = a; x.fillRect(0, 0, W, y); x.fillStyle = b; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= 60; i++) x.lineTo(W * i / 60, y + Math.sin(i * .5) * H * .012 + Math.sin(i * 1.7) * H * .005); x.lineTo(W, H); x.fill(); return c; }
  async function run() {
    if (busy || hold || !queue.length) return; busy = true; const j = queue.shift(); init(); const { w, W, H, globe } = j; let out;
    if (!gl) out = globe ? flat(w, 8, 8) : flat(w, W, H); else {
      cv.width = W; cv.height = H; gl.viewport(0, 0, W, H); gl.uniform2f(U('R'), W, H); gl.uniform1i(U('W'), IDS.indexOf(w)); gl.uniform1i(U('AA'), globe ? 3 : 2); gl.uniform1i(U('GL'), globe ? 1 : 0); gl.uniform1f(U('SH'), H > W ? -.02 : -.10); gl.enable(gl.SCISSOR_TEST);
      const n = globe ? 1 : Math.max(4, Math.ceil(W * H / 90000)); for (let i = 0; i < n; i++) { gl.scissor(0, Math.floor(H * i / n), W, Math.ceil(H / n) + 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); if (n > 1) await new Promise(r => { let d = 0; const f = () => d++ || r(); requestAnimationFrame(f); setTimeout(f, 60); }); }
      out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d').drawImage(cv, 0, 0);
    }
    busy = false; j.done(out); run();
  }
  const ask = (key, job, first) => { let p = cache.get(key); if (!p) { cache.set(key, p = new Promise(done => queue[first ? 'unshift' : 'push']({ ...job, done }))); p.key = key; } else if (first) { const i = queue.findIndex(q => q.key === key); if (i > 0) queue.unshift(queue.splice(i, 1)[0]); } run(); return p; };
  return {
    land(w, first = true) { const s = Math.min(1, 1500 / Math.max(innerWidth, innerHeight)), W = Math.max(320, Math.round(innerWidth * s / 40) * 40), H = Math.max(320, Math.round(innerHeight * s / 40) * 40), key = w + W + 'x' + H; return ask(key, { w, W, H, key }, first); },
    globe(w) { return ask('g' + w, { w, W: 240, H: 240, globe: true, key: 'g' + w }, true); },
    hold(b) { hold = b; if (!b) run(); }
  };
})();
G.planetPicture = (id) => Scenes.land(id);

// ---------- small helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, num = (v, d = 0) => Number.isFinite(+v) && v !== null && v !== '' ? +v : d;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), CAREER = () => G.Career || {};
const call = (f, ...a) => { try { return typeof f === 'function' ? f.apply(CAREER(), a) : undefined; } catch { return undefined; } };
const WORDS = {
  mars: { name: 'Mars', air: 'Thin carbon dioxide', drive: 'You weigh about a third of your Earth weight, so the tyres grip less. Jumps go far and corners need early braking.' },
  moon: { name: 'Moon', air: 'None', drive: 'You weigh a sixth of your Earth weight. Every bump can lift the wheels, and stopping takes a long time. There is no air, so drones cannot fly.' },
  earth: { name: 'Earth desert', air: 'Normal air', drive: 'Full weight on the tyres gives the shortest stops of the four worlds. Deep sand slows you down.' },
  titan: { name: 'Titan', air: 'Thick, cold nitrogen', drive: 'Gravity is weaker than on the Moon, but the air is thicker than on Earth. It slows you at speed, and drones lift off with little effort.' }
};
const KIND = { race: 'Race', trial: 'Time trial', jump: 'Longest jump', land: 'Precision landing', deliver: 'Delivery', dronerace: 'Drone race', free: 'Free roam', roam: 'Free roam' };
const VEH = { quad: 'Quad bike', buggy: 'Desert buggy', drone: 'Drone' };
const world = id => ({ id, name: WORDS[id]?.name || id, ...(G.WORLDS?.[id] || {}) }), wname = id => WORDS[id]?.name || world(id).name || id, vname = k => G.VEHICLES?.[k]?.name || VEH[k] || k;
const isRoam = d => !d || !d.medals, eventsOf = w => (G.EVENTS || []).filter(e => e.world === w), byId = x => typeof x === 'string' ? (G.EVENTS || []).find(e => e.id === x) : x;
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const clock = (s, d = 1) => { if (!Number.isFinite(s)) return '–'; const k = 10 ** d, r = Math.floor(Math.max(0, s) * k + 1e-6) / k, m = Math.floor(r / 60); return m + ':' + (r - m * 60).toFixed(d).padStart(d ? 3 + d : 2, '0'); };
const value = (d, v) => G.formatValue && d.medals ? G.formatValue(d, v) : v == null || !Number.isFinite(+v) ? '–' : (d.unit || 's') === 's' ? clock(+v, 1) : dist(+v, 1);
const settings = { volume: .8, muted: false, units: 'kmh', quality: 'high', drone: 'assisted', hints: true, coached: {} };
const SKEY = 'planetgame.settings'; try { Object.assign(settings, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch {}
const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {} };
G.settings = settings;
const mph = () => settings.units === 'mph', spd = v => Math.round(Math.abs(v) * (mph() ? 2.23694 : 3.6)), sunit = () => mph() ? 'mph' : 'km/h';
const dist = (m, d = 0) => mph() ? (m * 3.28084 >= 1000 ? (m / 1609.34).toFixed(1) + ' mi' : (m * 3.28084).toFixed(d && m < 30 ? 1 : 0) + ' ft') : m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m.toFixed(d) + ' m';
const best = d => { const b = call(CAREER().best, d.id); return b == null ? null : typeof b === 'object' ? b : { value: b, medal: medalFor(d, b) }; };
const medalFor = (d, v) => { const m = d.medals; if (G.medalFor) return G.medalFor(d, v); if (!m || v == null) return null; const up = m.gold > m.bronze; return ['gold', 'silver', 'bronze'].find(k => up ? v >= m[k] : v <= m[k]) || null; };
const points = () => num(call(CAREER().points)), open = d => { const u = call(CAREER().unlocked, d.id); return u === undefined ? num(d.needs) <= points() : !!u; };
const MED = { gold: ['#f0c23c', '#8a6410'], silver: ['#d9dee3', '#6e7780'], bronze: ['#d18a55', '#7a4320'] };
const medal = (k, label) => { const c = MED[k]; return `<svg class="medal" viewBox="0 0 30 38" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${c ? `<path d="M7 0h7l3 13h-6zM23 0h-7l-3 13h6z" fill="${c[1]}"/><circle cx="15" cy="24" r="13" fill="${c[1]}"/><circle cx="15" cy="23.2" r="12.4" fill="${c[0]}"/><path d="M7 27a9 9 0 0 1 12-12" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/><circle cx="15" cy="23.2" r="6.4" fill="none" stroke="${c[1]}" stroke-opacity=".55" stroke-width="1.6"/>` : '<circle cx="15" cy="23.2" r="11.6" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.8" stroke-dasharray="4 4"/>'}</svg>`; };
const kb = (t, o) => `<kbd${o ? ' class="o"' : ''}>${esc(t)}</kbd>`;

// Side views. Wheels drawn at the axle; one light from upper left.
const wheel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#231a15"/><circle cx="${x}" cy="${y}" r="${r * .93}" fill="none" stroke="#5a4b41" stroke-width="${r * .16}" stroke-dasharray="${r * .2} ${r * .13}"/><circle cx="${x}" cy="${y}" r="${r * .55}" fill="#a9a39b"/><circle cx="${x}" cy="${y}" r="${r * .42}" fill="#5e5852"/>${[0, 60, 120].map(a => `<path d="M${x - r * .5} ${y}h${r}" stroke="#c9c3ba" stroke-width="${r * .1}" transform="rotate(${a} ${x} ${y})"/>`).join('')}<circle cx="${x}" cy="${y}" r="${r * .15}" fill="#e8e2d8"/>`;
const SIDE = {
  quad: `<g transform="translate(0 6)"><path d="M92 128L150 96H226L268 130" stroke="#4d4640" stroke-width="9" fill="none"/><path d="M84 92q30-26 76-18l22 12h40l30-14q34 0 48 28l-34 2-22-12-24 16h-66l-24-16q-24 0-42 18z" fill="#e6542c"/><path d="M84 92q30-26 76-18l8 4q-40-2-66 16z" fill="#ff8a5e"/><path d="M116 72q24-10 78-2l-4 12h-66z" fill="#2c2622"/><path d="M226 84l10-34 14-6" stroke="#4d4640" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="152" y="98" width="62" height="24" rx="4" fill="#3a332e"/><path d="M158 104h50M158 111h50" stroke="#6b625a" stroke-width="2"/><g><path d="M158 72l26 4 20 34 16 2v8h-26l-24-28-22 2z" fill="#d8d3c8"/><path d="M146 70q-4-34 18-48l22 4 8 26-12 24z" fill="#efeae0"/><path d="M170 30l36 24 30-4 2 9-34 7-36-22z" fill="#d8d3c8"/><rect x="138" y="24" width="18" height="38" rx="5" fill="#b9b2a5"/><circle cx="180" cy="9" r="17" fill="#efeae0"/><path d="M182-2q16 2 15 14l-13 6q-9-10-2-20z" fill="#31424d"/></g>${wheel(92, 128, 34)}${wheel(268, 128, 34)}</g>`,
  buggy: `<g transform="translate(0 4)"><path d="M70 112L300 112" stroke="#3a332e" stroke-width="13"/><path d="M58 98q6-20 40-24l54-2 24 30h64l22-24 62 12q18 6 16 22l-20 8H66q-12-6-8-22z" fill="#e6542c"/><path d="M58 98q6-20 40-24l54-2 6 8-54 2q-30 2-40 18z" fill="#ff8a5e"/><path d="M262 78l62 12q10 4 14 12l-84-12z" fill="#ff8a5e"/><path d="M96 74L142 18H208L262 78M142 18L176 102M208 18L176 102M142 18L100 100" stroke="#d9d4ca" stroke-width="7" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M154 100l-8-42q12-8 20 2l10 30h24v10z" fill="#2c2622"/><path d="M160 90q-6-30 8-38l16 2 8 22 22 2v7l-28 1-4 12z" fill="#efeae0"/><circle cx="180" cy="42" r="15" fill="#efeae0"/><path d="M183 32q14 2 12 13l-11 5q-8-9-1-18z" fill="#31424d"/><path d="M88 74l-6-40M76 34h12" stroke="#d9d4ca" stroke-width="3"/><rect x="58" y="80" width="46" height="18" rx="3" fill="#3a332e"/><path d="M276 124l-16-34M92 124l24-34" stroke="#c9c3ba" stroke-width="6"/>${wheel(88, 122, 38)}${wheel(284, 126, 34)}</g>`,
  drone: `<g transform="translate(0 8)"><path d="M180 14v98" stroke="#a9a39b" stroke-width="6"/><path d="M26 34q76-10 148-3h12q72-7 148 3l-148 5h-12z" fill="#2c2622"/><path d="M26 34q76-10 148-3v3z" fill="#6b625a"/><path d="M30 60q74-10 144-3h12q72-7 144 3l-144 5h-12z" fill="#2c2622"/><path d="M30 60q74-10 144-3v3z" fill="#6b625a"/><rect x="146" y="2" width="68" height="7" rx="2" fill="#31577a"/><rect x="170" y="26" width="20" height="16" rx="3" fill="#8b857c"/><rect x="170" y="52" width="20" height="16" rx="3" fill="#8b857c"/><rect x="152" y="86" width="56" height="42" rx="4" fill="#c8a15a"/><path d="M152 90q0-4 4-4h48q4 0 4 4l-56 12z" fill="#ecd094"/><circle cx="196" cy="116" r="6" fill="#1d1916"/><path d="M158 112Q112 118 94 162M202 112Q248 118 266 162M168 118Q146 130 138 162M192 118Q214 130 222 162" stroke="#d9d4ca" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M86 163h16M258 163h16M131 163h14M215 163h14" stroke="#d9d4ca" stroke-width="5" stroke-linecap="round"/></g>`
};
const veh = (k, cls = 'veh') => `<svg class="${cls}" viewBox="20 -20 320 190" aria-hidden="true">${SIDE[k] || SIDE.quad}</svg>`;

function track(d) {
  let p = d && d.points; if (!Array.isArray(p) || !p.length) return '';
  p = p.map(q => Array.isArray(q) ? [q[0], q[q.length > 2 ? 2 : 1]] : [q.x, q.z]).filter(q => Number.isFinite(q[0]) && Number.isFinite(q[1])); if (!p.length) return '';
  const xs = p.map(q => q[0]), zs = p.map(q => q[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0 || 1, h = Math.max(...zs) - z0 || 1, k = Math.min(300 / w, 150 / h), P = p.map(q => [(20 + (300 - w * k) / 2 + (q[0] - x0) * k), (20 + (150 - h * k) / 2 + (q[1] - z0) * k)]), loop = num(d.laps, 1) > 1 || d.closed;
  const n = P.length, at = i => loop ? P[(i + n) % n] : P[clamp(i, 0, n - 1)]; let s = `M${P[0].map(v => v.toFixed(1))}`;
  for (let i = 0; i < (loop ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2); s += `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(v => v.toFixed(1))}`; }
  return `<svg class="map" viewBox="0 0 340 190" role="img" aria-label="Map of the route"><path class="ln" d="${s}"/>${(n > 6 && !/land|deliver/.test(d.kind) ? loop ? [] : [P[n - 1]] : P.slice(1)).map(q => `<circle class="gt" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="4.5"/>`).join('')}<circle class="st" cx="${P[0][0].toFixed(1)}" cy="${P[0][1].toFixed(1)}" r="8"/></svg>`;
}
const rivalsOf = d => Array.isArray(d?.rivals) ? d.rivals.length : num(d?.rivals);
const sub = d => [KIND[d.kind] || d.kind, vname(d.vehicle), num(d.laps) > 1 ? d.laps + ' laps' : '', rivalsOf(d) ? rivalsOf(d) + (rivalsOf(d) === 1 ? ' rival' : ' rivals') : ''].filter(Boolean).join(', ');
const targets = d => isRoam(d) ? '' : `<dl class="targets" aria-label="Medal targets">${['gold', 'silver', 'bronze'].map(k => `<div>${medal(k)}<dt>${k[0].toUpperCase() + k.slice(1)}</dt><dd class="num">${value(d, d.medals[k])}</dd></div>`).join('')}</dl>`;
const nextUp = w => { if (!w) { const n = call(CAREER().next); if (n) return n; } const l = (w ? eventsOf(w) : G.EVENTS || []).filter(d => !isRoam(d) && open(d)); return l.find(d => !best(d)?.medal) || l.find(d => best(d)?.medal !== 'gold'); };
const count = w => { const l = eventsOf(w).filter(d => !isRoam(d)); return [l.filter(d => best(d)?.medal).length, l.length]; };
const ratio = (v, one, unit) => v < 1e-4 ? 'No air' : v >= .1 ? (v >= 1.05 ? v.toFixed(1) + ' × Earth' : v > .95 ? 'Same as Earth' : Math.round(v * 100) + '% of Earth') : '1/' + Math.round(1 / v) + ' of Earth';
const stopLen = w => { const v = 50 / 3.6, g = num(w.g, 9.81), mu = num(w.ground?.mu, .6) + num(w.ground?.roll, .05), c = .5 * num(w.rho) * 1.1 / 450; return c > 1e-6 ? Math.log(1 + c * v * v / (mu * g)) / (2 * c) : v * v / (2 * mu * g); };

// ---------- controls: words, keys, hints ----------
const HELP = {
  ground: [['W', 'Go'], ['S', 'Brake, then reverse'], ['A D', 'Steer'], ['Space', 'Handbrake'], ['Q E', 'Lean'], ['R', 'Back on wheels'], ['C', 'Camera'], ['Esc', 'Pause'], ['H', 'Hide this']],
  drone: [['W A S D', 'Move'], ['↑ ↓', 'Climb, descend'], ['← →', 'Turn'], ['M', 'Manual or assisted'], ['X', 'Cut motors'], ['R', 'Recover'], ['C', 'Camera'], ['Esc', 'Pause'], ['H', 'Hide this']]
};
const hintBar = k => (HELP[k === 'drone' ? 'drone' : 'ground']).map(([a, b]) => `<span>${a.split(' ').map(q => kb(q)).join('')}${b}</span>`).join('');
const cap = (k, t, at, o) => `<div class="cap${o ? ' opt' : ''}" style="grid-area:${at}"><b>${k}</b><span>${t}</span></div>`;
function keysFor(kind) {
  const drone = kind === 'drone', row = l => `<ul class="more">${l.map(([a, b]) => `<li>${a.split(' ').map(q => kb(q)).join('')}<span>${b}</span></li>`).join('')}</ul>`;
  if (document.documentElement.classList.contains('touch')) return `<div class="keys"><h2>On-screen controls</h2><ul class="tpad">${(drone ? [['<circle cx="48" cy="30" r="26" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="48" cy="18" r="12" fill="currentColor"/>', '<b>Left stick</b>: up to climb, down to descend, sideways to turn'], ['<circle cx="48" cy="30" r="26" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="58" cy="30" r="12" fill="currentColor"/>', '<b>Right stick</b>: move forward, back and sideways']] : [['<rect x="4" y="6" width="88" height="48" rx="24" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="62" cy="30" r="15" fill="currentColor"/>', '<b>Left thumb</b>: slide sideways to steer'], ['<rect x="52" y="4" width="36" height="52" rx="8" fill="currentColor"/><rect x="10" y="18" width="34" height="38" rx="8" fill="none" stroke="currentColor" stroke-width="2"/>', '<b>Right thumb</b>: hold Go to drive, Brake to slow down. Brake again to reverse']]).map(([s, t]) => `<li><svg viewBox="0 0 96 60" aria-hidden="true">${s}</svg><span>${t}</span></li>`).join('')}</ul></div>`;
  if (drone) return `<div class="keys"><h2>Hold a key to fly. Let go and the drone holds its place.</h2><div class="kb"><div class="cluster">${cap('W', 'Forward', '1/2')}${cap('A', 'Left', '2/1')}${cap('S', 'Back', '2/2')}${cap('D', 'Right', '2/3')}</div><div class="cluster">${cap('↑', 'Climb', '1/2')}${cap('←', 'Turn left', '2/1')}${cap('↓', 'Descend', '2/2')}${cap('→', 'Turn right', '2/3')}</div></div>${row([['X', 'cut the motors'], ['M', 'manual or assisted flying'], ['R', 'set the drone upright again'], ['C', 'change camera'], ['Esc', 'pause']])}</div>`;
  return `<div class="keys"><h2>Hold a key to drive. Your left hand rests on these.</h2><div class="kb"><div class="cluster" style="flex:1 1 320px;max-width:390px;grid-template-columns:repeat(3,minmax(0,1fr))">${cap('Q', 'Lean back', '1/1', 1)}${cap('W', 'Go', '1/2')}${cap('E', 'Lean forward', '1/3', 1)}${cap('A', 'Steer left', '2/1')}${cap('S', 'Brake, reverse', '2/2')}${cap('D', 'Steer right', '2/3')}<div class="cap opt space" style="grid-area:3/1/4/4"><b>Space</b><span>Handbrake</span></div></div></div>${row([['R', 'back on your wheels'], ['C', 'change camera'], ['Esc', 'pause'], ['↑ ↓ ← →', 'also drive']])}</div>`;
}

// ---------- input ----------
const keys = Object.create(null), axes = { steer: 0, gas: 0, brake: 0, lean: 0, fwd: 0, right: 0, up: 0, turn: 0 }, tch = { steer: 0, gas: 0, brake: 0, hb: false, l: [0, 0], r: [0, 0] };
const DRIVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
let tIn = 0, flip1 = false, padWas = [], bus = () => {}, manual = settings.drone === 'manual', padSeen = false;
const dropKeys = () => { for (const k in keys) delete keys[k]; Object.assign(tch, { steer: 0, gas: 0, brake: 0, hb: false, l: [0, 0], r: [0, 0] }); document.querySelectorAll('.pad.on').forEach(e => e.classList.remove('on')); };
const gamepad = () => { if (!padSeen) return null; try { return [...(navigator.getGamepads?.() || [])].find(p => p && p.connected && p.mapping === 'standard') || null; } catch { return null; } };
const dz = v => Math.abs(v) < .13 ? 0 : (v - Math.sign(v) * .13) / .87;
G.readInput = kind => {
  const now = performance.now(), dt = clamp((now - tIn) / 1000, 0, .1); tIn = now;
  const k = (...c) => c.some(q => keys[q]) ? 1 : 0, p = gamepad(), B = i => p?.buttons[i]?.value || 0, X = i => p ? dz(p.axes[i] || 0) : 0;
  const go = (n, to, up, down) => { const v = axes[n], r = (Math.abs(to) > Math.abs(v) && to * v >= 0 ? up : down) * dt; return axes[n] = Math.abs(to - v) <= r ? to : v + Math.sign(to - v) * r; };
  if (p) { const e = (i, n) => { const d = B(i) > .5; if (d && !padWas[i]) bus(n); padWas[i] = d; }; e(9, 'pause'); e(3, 'camera'); e(2, 'recover'); if (kind === 'drone') { e(1, 'cut'); e(0, 'manual'); } }
  const rec = flip1; flip1 = false; if (kind === 'drone') {
    const o = { fwd: k('KeyW') - k('KeyS'), right: k('KeyD') - k('KeyA'), up: k('ArrowUp') - k('ArrowDown'), turn: k('ArrowRight') - k('ArrowLeft') };
    return { fwd: clamp(go('fwd', o.fwd, 7, 12) + tch.r[1] - X(3), -1, 1), right: clamp(go('right', o.right, 7, 12) + tch.r[0] + X(2), -1, 1), up: clamp(go('up', o.up, 7, 12) + tch.l[1] - X(1), -1, 1), turn: clamp(go('turn', o.turn, 5, 10) + tch.l[0] + X(0), -1, 1), manual, recover: rec };
  }
  const st = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
  return { gas: clamp(go('gas', k('KeyW', 'ArrowUp'), 5, 9) + tch.gas + B(7), 0, 1), brake: clamp(go('brake', k('KeyS', 'ArrowDown'), 6, 12) + tch.brake + B(6), 0, 1),
    steer: clamp(go('steer', st, 3.2, 6) + tch.steer + X(0), -1, 1), handbrake: !!(keys.Space || tch.hb || B(0) > .5), lean: clamp(go('lean', k('KeyE') - k('KeyQ'), 4, 6) - X(3), -1, 1), recover: rec };
};
G.readInput.clear = () => { dropKeys(); flip1 = false; for (const a in axes) axes[a] = 0; };

// ---------- the interface ----------
G.makeUI = root => {
  const H = {}, html = document.documentElement, $ = s => root.querySelector(s); let cur = null, props = {}, back = [], hud = null, picked = 'mars', scr, sceneW = null, playing = false, ride = null;
  const emit = (n, d) => { for (const f of H[n] || []) try { f(d); } catch (e) { console.error(e); } }, on = (n, f) => { (H[n] ||= []).push(f); return ui; };
  const snd = k => emit('sound', k);
  root.innerHTML = '<div class="scene"></div><div class="layer"></div><div class="toasts" role="status"></div>'; const scene = $('.scene'), layer = $('.layer');
  if (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches) html.classList.add('touch');
  addEventListener('touchstart', () => { if (!html.classList.contains('touch')) { html.classList.add('touch'); if (cur === 'brief') show('brief', props); } }, { passive: true, capture: true });

  let sceneJob = 0;
  function backdrop(w, visible = true) {
    scene.hidden = !visible; if (!visible) { sceneW = null; return; } html.dataset.world = w; const key = w + innerWidth + 'x' + innerHeight; if (sceneW === key) return; sceneW = key; scene.dataset.ready = ''; const job = ++sceneJob;
    Scenes.land(w).then(c => { if (job !== sceneJob) return; const v = document.createElement('canvas'); v.width = c.width; v.height = c.height; v.getContext('2d').drawImage(c, 0, 0); scene.append(v); v.offsetWidth; v.classList.add('on'); setTimeout(() => { if (job === sceneJob) scene.dataset.ready = w; while (scene.children.length > 1 && scene.lastChild === v) scene.firstChild.remove(); }, 520); if (cur === 'worlds') IDS.forEach(i => Scenes.land(i, false)); });
  }
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (!scene.hidden && sceneW) backdrop(html.dataset.world); if (hud) hud.size(); }, 250); });

  const topbar = (label, right = '') => `<header class="top"><button class="back" data-a="back">${kb('Esc', 1)}<span>${label}</span></button><div class="r">${right}</div></header>`;
  const wmap = { title: () => 'mars', worlds: p => p.world || picked, events: p => p.world || picked, brief: p => p.def.world, loading: p => p.def?.world || p.world || picked };

  const S = {
    title() {
      const n = nextUp(), pts = points(), save = pts > 0;
      return { cls: 'title', h: `<header class="top"><div class="r"><claude-share></claude-share><button data-a="nav:garage">Vehicles</button><button data-a="nav:sources">Real numbers</button><button data-a="nav:settings">Settings</button></div></header>
      <div class="copy"><h1 tabindex="-1">Planet racers</h1><p>Race a quad bike, a desert buggy and a drone on four real worlds. Each one has its own gravity and air.</p>
      <div class="acts"><button class="main" data-f ${save && n ? `data-a="brief:${esc(n.id)}"` : 'data-a="nav:worlds"'}>${save && n ? 'Continue' : 'Choose a planet'}</button>${save && n ? `<button data-a="nav:worlds">Choose a planet</button><span class="dim">Next: ${esc(n.name)}, ${esc(wname(n.world))}. You have ${pts} medal points.</span>` : ''}</div>
      <p class="how">${html.classList.contains('touch') ? 'You drive with on-screen buttons. Each one is explained before you start.' : `<span>Menus work with the mouse, or with ${kb('↑')} ${kb('↓')} ${kb('←')} ${kb('→')} and ${kb('Enter')}</span><span>Driving keys are explained before each event</span>`}</p></div><div class="hero"></div>`,
        after() { const h = scr.querySelector('.hero'); let n = 0; const f = () => { if (h.isConnected && !render3('buggy', h, 'car') && n++ < 60) setTimeout(f, 400); }; f(); } };
    },
    worlds(p) {
      picked = p.world || picked; const w = world(picked), t = WORDS[picked] || {}, g = num(w.g) / 9.81, r = num(w.rho) / 1.225;
      return { cls: 'worlds', h: `${topbar('Title', '<button data-a="nav:garage">Vehicles</button><button data-a="nav:settings">Settings</button>')}
      <div class="copy"><h1 tabindex="-1">${esc(wname(picked))}</h1><p class="blurb">${w.place ? esc(w.place) + '. ' : ''}${esc(w.blurb)}</p><p>${esc(t.drive)}</p>
      <dl class="facts"><div><dd class="num">${ratio(g)}</dd><dt>gravity, ${num(w.g).toFixed(2)} m/s²</dt></div><div><dd class="num">${ratio(r)}</dd><dt>${r < 1e-4 ? 'so sound does not travel here' : 'air density, ' + (w.rho < .1 ? w.rho.toFixed(3) : w.rho.toFixed(1)) + ' kg/m³'}</dt></div><div><dd class="num">${dist(stopLen(w))}</dd><dt>to stop from ${spd(50 / 3.6)} ${sunit()}, calculated</dt></div></dl>
      <button class="main" data-f data-a="world:${picked}">See ${esc(wname(picked))} events</button></div>
      <div class="pick" role="group" aria-label="Planets, drawn to the same scale">${IDS.map(i => { const [a, b] = count(i); return `<button data-a="look:${i}" id="pick-${i}" aria-pressed="${i === picked}"><span class="globe" data-g="${i}"></span><b>${esc(wname(i))}</b><span>${b ? `${a} of ${b} medals` : ''}</span></button>`; }).join('')}</div>`,
        after() { const R = { earth: 1, mars: .532, titan: .404, moon: .2727 }; scr.querySelectorAll('.globe').forEach(async e => { const c = await Scenes.globe(e.dataset.g), v = document.createElement('canvas'), s = Math.round(e.clientWidth * R[e.dataset.g]); v.width = v.height = s * 2; v.style.cssText = `width:${s}px;height:${s}px`; const x = v.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s * 2, s * 2); e.replaceChildren(v); }); } };
    },
    events(p) {
      picked = p.world || picked; const l = eventsOf(picked), n = nextUp(picked), pts = points(), locked = l.filter(d => !open(d));
      const row = d => { const roam = isRoam(d), o = open(d), b = best(d), need = num(d.needs) - pts; return `<li><button class="ev${d === n ? ' nextup' : ''}" ${d === n ? 'data-f' : ''} data-a="${o ? 'brief' : 'locked'}:${esc(d.id)}" data-e="${esc(d.id)}" ${o ? '' : 'aria-disabled="true"'}>${veh(d.vehicle || 'buggy')}<b>${esc(d.name)}</b><span class="sub">${d === n ? 'Do this next. ' : ''}${roam ? 'No clock. Take any vehicle' : esc(sub(d))}</span><span class="got">${!o ? `<span>Locked<br>${need} more ${need === 1 ? 'point' : 'points'}</span>` : isRoam(d) ? '<span>Open</span>' : `<span class="num">${b && b.value != null ? 'Best ' + value(d, b.value) : 'Not done yet'}</span>${medal(b?.medal, b?.medal ? b.medal + ' medal' : 'No medal')}`}</span></button></li>`; };
      return { cls: 'events', h: `${topbar('Planets', `<span class="num">${pts} medal points</span>`)}<div class="body"><div class="head"><h1 tabindex="-1">${esc(wname(picked))}</h1><p>${locked.length ? 'Medals open locked events. Gold is worth 3 points, silver 2, bronze 1. Points from any planet count.' : 'Every event here is open.'}</p></div><ul>${l.map(row).join('') || '<li>No events here yet.</li>'}</ul><div class="prev" aria-live="off"></div></div>`,
        after() { const pv = scr.querySelector('.prev'), put = d => { if (d) pv.innerHTML = `<h2>${esc(d.name)}</h2>${track(d) || veh(d.vehicle || 'buggy', 'map')}<p>${esc(d.brief)}</p>${targets(d)}`; }; put(n || l[0]); scr.querySelectorAll('.ev').forEach(e => { const f = () => put(byId(e.dataset.e)); e.onfocus = f; e.onpointerenter = f; }); } };
    },
    brief(p) {
      const d = p.def = byId(p.def || p.id), b = best(d), w = world(d.world), roam = isRoam(d), k = p.vehicle ||= d.vehicle || d.vehicles?.[0] || 'quad', cars = (d.vehicles || ['quad', 'buggy', 'drone']).filter(i => i !== 'drone' || w.drone !== false);
      return { cls: 'brief', h: `${topbar('Event list')}<div class="body"><div>${roam ? '' : track(d)}<h1 tabindex="-1">${esc(d.name)}</h1><p class="goal">${esc(d.brief)}</p><p class="bits">${roam ? '' : esc(sub(d)) + '. '}${esc(wname(d.world))}, gravity ${ratio(num(w.g) / 9.81)}.${b?.value != null ? ` Your best is ${value(d, b.value)}.` : ''}</p>${roam ? `<h2 style="margin-top:22px">Your vehicle</h2><div class="tabs cars">${cars.map(i => `<button data-a="ride:${i}" id="ride-${i}" aria-pressed="${i === k}">${veh(i)}${esc(vname(i))}</button>`).join('')}</div>${cars.includes('drone') ? '' : '<p class="bits">No drone here: there is no air for its blades to push.</p>'}` : targets(d)}<div class="acts go"><button class="main" data-f data-a="go">Start</button></div></div>${keysFor(k)}</div>` };
    },
    loading(p) {
      const d = byId(p.def), id = d?.world || p.world || picked, w = world(id);
      return { cls: 'loading', h: `<div class="copy"><h1 tabindex="-1">${d ? esc(d.name) : esc(wname(id))}</h1><p>${esc(WORDS[id]?.drive || w.blurb || '')}</p><div class="prog" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100"><i></i></div><div class="row"><span class="lt"></span><span class="lp num"></span></div></div>`, after: () => progress(p) };
    },
    pause(p) {
      return { cls: 'over pause', over: true, h: `<div class="body"><h1 tabindex="-1">Paused</h1><div class="acts"><button class="main" data-f data-a="resume">Carry on ${kb('Esc', 1)}</button><button data-a="restart">Start this event again</button><button data-a="nav:keys">Show the controls</button><button data-a="nav:settings">Settings</button><button data-a="quit">Leave the event</button></div></div>` };
    },
    keys(p) { const d = byId(p.def || props.def) || {}; return { cls: 'over brief', over: true, h: `${topbar('Back')}<div class="body" style="grid-template-columns:minmax(0,1fr)"><div>${keysFor(hud?.kind || d.vehicle)}</div></div>` }; },
    results(p) {
      const d = p.def = byId(p.def), r = p.result || {}, m = r.medal, b = best(d), un = (p.unlocked || r.unlocked || []).map(byId).filter(Boolean), nx = p.next = [byId(p.next), after(d)].find(q => q && q.id !== d.id) || null;
      const up = d.medals && d.medals.gold > d.medals.bronze, ladder = ['bronze', 'silver', 'gold'], goal = d.medals && ladder[ladder.indexOf(m) + 1], gap = goal && r.value != null ? Math.abs(r.value - d.medals[goal]) : null, had = r.value != null;
      const plc = d.unit === 'place'; const head = m ? `${m[0].toUpperCase() + m.slice(1)} medal` : had ? 'No medal this time' : 'Not finished', why = p.why || r.why;
      const t = Array.isArray(r.table) ? r.table : [], me = q => q.player || q.you || q.isPlayer || /^you$/i.test(q.name);
      const again = !m, nb = nx ? `<button class="${again ? '' : 'main'}" ${again ? '' : 'data-f'} data-a="next">Next event: ${esc(nx.name)}</button>` : '';
      const ag = `<button class="${again || !nx ? 'main' : ''}" ${again || !nx ? 'data-f' : ''} data-a="restart">Try again</button>`;
      return { cls: 'over results', over: true, h: `<div class="body"><div class="head">${medal(m)}<h1 tabindex="-1">${head}</h1><p>${had ? goal ? plc ? `Finish ${value(d, d.medals[goal])} for ${goal}.` : `You need ${(d.unit || 's') === 's' ? gap.toFixed(1) + ' s ' + (up ? 'more' : 'less') : dist(gap, 1) + (up ? ' more' : ' closer')} for ${goal}.` : 'That is the top medal for this event.' : esc(why || 'You did not reach the finish.')}</p></div>
      <div><dl class="facts">${r.place && (plc || t.length > 1) ? `<div><dd>${ord(r.place)}</dd><dt>place, of ${Math.max(t.length, rivalsOf(d) + 1)}</dt></div>` : ''}${had && !plc ? `<div><dd class="num">${value(d, r.value)}</dd><dt>${(d.unit || 's') === 's' ? 'your time' : 'your result'}${p.newBest ? ', new best' : ''}</dt></div>` : ''}${had && (d.unit || 's') !== 's' && r.time ? `<div><dd class="num">${clock(r.time)}</dd><dt>${plc ? 'your time' + (p.newBest ? ', new best' : '') : 'time taken'}</dt></div>` : ''}${!p.newBest && b?.value != null ? `<div><dd class="num">${value(d, b.value)}</dd><dt>your best</dt></div>` : ''}</dl>
      ${un.length ? `<div class="unl"><h2>Now unlocked</h2><ul>${un.map(u => `<li>${veh(u.vehicle)}<span>${esc(u.name)}, ${esc(wname(u.world))}</span></li>`).join('')}</ul></div>` : ''}</div>
      ${t.length > 1 ? `<table class="table"><tbody>${t.map((q, i) => `<tr class="${me(q) ? 'me' : ''}"><td>${q.place || i + 1}</td><td>${q.color != null && !me(q) ? `<i class="dot" style="background:${css(q.color)}"></i>` : ''}${esc(me(q) ? 'You' : q.name)}</td><td>${q.time != null ? (q.projected ? 'about ' : '') + clock(+q.time) : 'not finished'}</td></tr>`).join('')}</tbody></table>` : `<div>${targets(d)}</div>`}
      <div class="acts">${again ? ag + nb : nb + ag}<button data-a="list">All ${esc(wname(d.world))} events</button></div></div>` };
    },
    settings() {
      const seg = (k, o) => `<div class="seg" role="group" aria-labelledby="l-${k}">${o.map(([v, t]) => `<button data-a="set:${k}:${v}" id="s-${k}-${v}" aria-pressed="${settings[k] === v}">${t}</button>`).join('')}</div>`;
      return { cls: 'doc ' + (playing ? 'over sheet' : 'sheet'), over: playing, h: `${topbar('Back')}<div class="body"><h1 tabindex="-1">Settings</h1><div class="set">
      <div><label for="vol">Sound volume<small><span id="volt"></span></small></label><input id="vol" type="range" min="0" max="100" step="5" value="${settings.muted ? 0 : Math.round(settings.volume * 100)}"></div>
      <div><span class="lab" id="l-units">Speed and distance</span>${seg('units', [['kmh', 'km/h, metres'], ['mph', 'mph, feet']])}</div>
      <div><span class="lab" id="l-quality">Graphics<small>Choose a lower setting if the picture stutters</small></span>${seg('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}</div>
      <div><span class="lab" id="l-drone">Drone flying<small>Assisted holds height and position for you. Manual gives you the raw throttle and tilt</small></span>${seg('drone', [['assisted', 'Assisted'], ['manual', 'Manual']])}</div>
      <div><span class="lab" id="l-hints">Key hints along the bottom</span>${seg('hints', [[true, 'Show'], [false, 'Hide']])}</div>
      ${playing ? '' : '<div class="rs"><span class="lab">Saved progress<small>Best results, medals and unlocked events on this device</small></span><button data-a="wipe" id="wipe">Reset progress</button></div>'}</div></div>`, after: volText };
    },
    garage(p) {
      const k = p.kind || 'quad', v = G.VEHICLES?.[k] || {}, l = Object.keys(G.VEHICLES || VEH);
      return { cls: 'doc sheet', h: `${topbar('Back')}<div class="body"><h1 tabindex="-1">Vehicles</h1><div class="tabs">${l.map(i => `<button data-a="car:${i}" id="car-${i}" aria-pressed="${i === k}" ${i === k ? 'data-f' : ''}>${esc(vname(i))}</button>`).join('')}</div><div class="gar"><div><div class="view3">${veh(k, 'pic')}</div><p>${esc(v.blurb)}</p></div><table><tbody>${v.mass && !(v.specs || []).some(q => /^mass/i.test(q[0])) ? `<tr><td>Mass</td><td>${num(v.mass).toLocaleString('en')} kg</td></tr>` : ''}${v.mass ? `<tr><td>Weighs as much as this on Earth</td><td>${IDS.map(i => `${esc(wname(i))} ${v.mass * num(world(i).g) / 9.81 < 10 ? (v.mass * num(world(i).g) / 9.81).toFixed(1) : Math.round(v.mass * num(world(i).g) / 9.81)} kg`).join(', ')}</td></tr>` : ''}${(v.specs || []).map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div></div>`, after() { render3(k, scr.querySelector('.view3')); } };
    },
    sources() {
      const sec = (n, o) => `<section><h2>${esc(n)}</h2><div><h3>${o.measured === false ? 'Published, ground shape is modelled' : 'Measured or published'}</h3><ul>${(o.sources || []).map(s => `<li>${s.url ? `<a href="${esc(/^https?:/.test(s.url) ? s.url : '#')}" target="_blank" rel="noopener">${esc(s.label || s.url)}</a>` : esc(s.label || s)}</li>`).join('') || '<li>None listed</li>'}</ul></div><div><h3>Estimated</h3><ul>${(o.estimates || []).map(s => `<li>${esc(s)}</li>`).join('') || '<li>None listed</li>'}</ul></div></section>`;
      return { cls: 'doc sheet src', h: `${topbar('Back')}<div class="body"><h1 tabindex="-1">Real numbers and estimates</h1><p style="max-width:66ch;margin:10px 0 20px">Everything measured or published has its source here. Everything we had to estimate is listed beside it. All sound is synthesized.</p>${IDS.filter(i => G.WORLDS?.[i]).map(i => sec(wname(i), G.WORLDS[i])).join('')}${Object.keys(G.VEHICLES || {}).map(i => sec(vname(i), G.VEHICLES[i])).join('')}</div>` };
    }
  };
  const css = c => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : /^#?[\w]+$/.test(c) ? c : '#ccc';
  const after = d => { const l = eventsOf(d.world).filter(q => !isRoam(q)), i = l.findIndex(q => q.id === d.id); return [...l.slice(i + 1), ...l.slice(0, Math.max(0, i))].find(q => open(q) && !best(q)?.medal) || nextUp() || l.slice(i + 1).find(open) || null; };
  const volText = () => { const e = $('#volt'); if (e) e.textContent = settings.muted ? 'Off' : Math.round(settings.volume * 100) + '%'; };

  // A real 3D picture of the vehicle when the models and the 3D library are loaded; the drawing stays otherwise.
  const shots = new Map(); function render3(k, box, cls = 'pic') {
    if (!box || !G.THREE || !G.makeModel) return false; try {
      if (!shots.has(k)) { const T = G.THREE, W = 1600, Hh = 1300, R = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setSize(W, Hh, false); R.toneMapping = T.ACESFilmicToneMapping; const sc = new T.Scene(), m = G.makeModel(k, { color: '#e6542c', rider: true }), key = new T.DirectionalLight(0xfff0dd, 3.4), fill = new T.DirectionalLight(0x9fc4ff, 1.1);
        key.position.set(-4, 6, 5); fill.position.set(5, 2, -3); try {      // let the real vehicle settle on flat ground, so springs and wheels sit where they should
          const flat = { ground: () => 0, normal: () => [0, 1, 0], surface: () => ({ mu: .7, roll: .05, soft: .2 }), rocks: () => [], HALF: 1536, y0: 0 }, w = world('mars'), v = G.makeVehicle(k, { data: flat, env: { g: num(w.g, 3.71), rho: num(w.rho, .016), a: num(w.a, 235), wind: 0 }, seed: 1 }); v.reset(0, 0, 0);
          for (let i = 0; i < 240; i++) v.step(1 / 120, k === 'drone' ? { fwd: 0, right: 0, up: 0, turn: 0, manual: false } : { gas: 0, brake: 0, steer: 0, handbrake: true, lean: 0 }); for (let i = 0; i < 8; i++) m.update(v, 1 / 60);
        } catch (e) { console.info('Vehicle picture not settled:', e.message); } sc.add(m.root, key, fill, new T.HemisphereLight(0xffffff, 0x6b4a36, 1.6)); m.root.updateMatrixWorld(true); const b = new T.Box3().setFromObject(m.root), c = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).length() / 2, cam = new T.PerspectiveCamera(26, W / Hh, .05, 200); cam.position.copy(c).add(new T.Vector3(-.95, .42, -.9).normalize().multiplyScalar(r * 4.3)); cam.lookAt(c); R.render(sc, cam);
        const o = document.createElement('canvas'), x = o.getContext('2d', { willReadFrequently: true }); o.width = W; o.height = Hh; x.drawImage(R.domElement, 0, 0);
        const a = x.getImageData(0, 0, W, Hh).data; let x0 = W, x1 = 0, y0 = Hh, y1 = 0; for (let y = 0; y < Hh; y += 2) for (let q = 0; q < W; q += 2) if (a[(y * W + q) * 4 + 3] > 8) { x0 = Math.min(x0, q); x1 = Math.max(x1, q); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }   // trim the empty edge
        if (x1 > x0) { const w = x1 - x0 + 12, h = y1 - y0 + 12, c2 = x.getImageData(x0 - 6, y0 - 6, w, h); o.width = w; o.height = h; x.putImageData(c2, 0, 0); } shots.set(k, o.toDataURL('image/png')); m.dispose?.(); R.dispose(); R.forceContextLoss?.(); }
      const i = new Image(); i.className = cls; i.alt = vname(k); i.src = shots.get(k); box.replaceChildren(i); return true;
    } catch (e) { console.info('Vehicle picture uses the drawing:', e.message); return true; }
  }

  function progress(p) { const v = clamp(num(p.progress), 0, 1), b = $('.prog'); if (!b) return; b.firstChild.style.width = v * 100 + '%'; b.ariaValueNow = Math.round(v * 100); $('.lp').textContent = Math.round(v * 100) + '%'; $('.lt').textContent = p.text || (v < .99 ? 'Loading the ground and sky' : 'Placing the vehicles'); }

  function show(name, p = {}) {
    if (name === 'hud' || name === 'play' || !name) return play(p);
    if (!S[name]) throw Error('No screen called ' + name);
    if (name === 'loading' && cur === 'loading') { Object.assign(props, p); return progress(props); }
    const same = cur === name, keep = same && document.activeElement?.id; if (playing && !['pause', 'results', 'settings', 'keys', 'loading'].includes(name)) endPlay();
    if (name === 'loading' && playing) endPlay();
    if (['title', 'loading'].includes(name)) back = []; cur = name; props = p; G.readInput.clear();
    const s = S[name](p); layer.querySelectorAll('.screen').forEach(e => e.remove()); scr = document.createElement('section'); scr.className = 'screen ' + s.cls; scr.dataset.screen = name; scr.innerHTML = s.h; layer.append(scr);
    if (hud) hud.el.hidden = true; if (!(s.over || playing)) backdrop((wmap[name] || (() => html.dataset.world || 'mars'))(props)); Scenes.hold(playing);
    s.after?.(); const f = keep && scr.querySelector('#' + CSS.escape(keep)) || scr.querySelector('[data-f]') || scr.querySelector('h1'); f?.focus({ preventScroll: true, ...(html.classList.contains('touch') ? { focusVisible: false } : {}) }); if (s.over) toastBox.replaceChildren();
  }
  const nav = (name, p = {}) => { if (cur && cur !== name) back.push([cur, props]); show(name, p); };
  function goBack() { snd('click'); if (cur === 'title') return; if (cur === 'pause') return resume(); if (cur === 'results') return list(); if (cur === 'loading') return;
    const fixed = { brief: () => ['events', { world: props.def.world }], events: () => ['worlds', { world: picked }], worlds: () => ['title', {}] }[cur], b = fixed ? fixed() : back.pop() || ['title', {}]; if (fixed) back = []; show(b[0], b[1]); }
  function play(p = {}) {
    layer.querySelectorAll('.screen').forEach(e => e.remove()); scr = null; cur = 'hud'; const def = byId(p.def) || hud?.def, kind = p.vehicle || (def && ride?.id === def.id && ride.vehicle) || def?.vehicle || hud?.kind || 'quad';
    if (def?.world || p.world) html.dataset.world = def?.world || p.world; if (!hud || !playing || hud.def !== def || hud.kind !== kind) { hud?.el.remove(); hud = makeHud(def, kind); } hud.el.hidden = false; playing = true; Scenes.hold(true); backdrop(null, false); G.readInput.clear(); document.activeElement?.blur?.(); emit('manual', manual);
  }
  function endPlay() { G.readInput.clear(); playing = false; hud?.el.remove(); hud = null; }
  const pause = () => { if (cur !== 'hud') return; const def = hud.def; show('pause', { def }); emit('pause', { def }); }, resume = () => { play({}); emit('resume'); }, list = () => { const w = byId(props.def)?.world || picked; endPlay(); emit('quit', { world: w }); back = []; show('events', { world: w }); };
  const begin = (d, vehicle) => { d = byId(d); vehicle ||= d.vehicle || d.vehicles?.[0] || 'quad'; back = []; endPlay(); ride = { id: d.id, vehicle }; show('loading', { def: d, progress: 0 }); emit('start', { id: d.id, def: d, vehicle }); };
  const set = (k, v) => { settings[k] = v; saveSettings(); if (k === 'drone') { manual = v === 'manual'; emit('manual', manual); } if (k === 'hints' && hud) hud.hints(); emit('setting', { key: k, value: v, all: settings }); };
  const mute = () => { set('muted', !settings.muted); toast(settings.muted ? 'Sound off' : 'Sound on'); hud?.tools(); };
  const flip = () => { set('drone', manual ? 'assisted' : 'manual'); toast(manual ? 'Manual flying: you control throttle and tilt' : 'Assisted flying: the drone holds its place'); };
  const hintsOn = () => { set('hints', !settings.hints); if (!settings.hints) toast('Key hints hidden. Press H to show them'); };
  const act = { pause, camera: () => emit('camera'), recover: () => { flip1 = true; emit('recover'); }, cut: () => emit('cut'), manual: flip, mute, hints: hintsOn }; bus = n => { if (cur === 'hud') act[n]?.(); else if (n === 'pause' && cur === 'pause') resume(); };

  function click(a) {
    const [k, v, x] = a.split(':');
    if (act[k] && cur === 'hud') { act[k](); return document.activeElement?.blur?.(); }
    if (k !== 'back') snd('click');
    if (k === 'nav') nav(v, v === 'keys' ? { def: props.def } : {}); else if (k === 'back') goBack(); else if (k === 'look') { picked = v; show('worlds', { world: v }); } else if (k === 'world') { emit('pickWorld', { id: v }); nav('events', { world: v }); }
    else if (k === 'brief') { const d = byId(v); emit('pickEvent', { id: v, def: d }); nav('brief', { def: d }); } else if (k === 'locked') { const d = byId(v), n = num(d.needs) - points(), u = nextUp(d.world) || nextUp(); toast(`${d.name} needs ${n} more medal ${n === 1 ? 'point' : 'points'}.${u ? ` Try ${u.name} next.` : ''}`); }
    else if (k === 'go') begin(props.def, props.vehicle); else if (k === 'resume') resume(); else if (k === 'restart') { const d = byId(props.def) || hud?.def; play({ def: d }); hud.reset(); emit('restart', { def: d, vehicle: hud.kind }); } else if (k === 'quit' || k === 'list') list();
    else if (k === 'next') { const d = props.next; emit('next', { id: d.id, def: d }); endPlay(); back = []; show('brief', { def: d }); } else if (k === 'ride') show('brief', { def: props.def, vehicle: v }); else if (k === 'car') show('garage', { kind: v });
    else if (k === 'set') { set(v, x === 'true' ? true : x === 'false' ? false : x); scr.querySelectorAll(`[data-a^="set:${v}:"]`).forEach(e => e.ariaPressed = e.dataset.a === a); }
    else if (k === 'wipe') { const r = $('.rs'); r.innerHTML = '<span class="lab">Erase all medals and best results?<small>This cannot be undone</small></span><div class="seg"><button data-a="unwipe" id="nowipe">Keep them</button><button data-a="wipe2" class="danger">Erase</button></div>'; $('#nowipe').focus(); }
    else if (k === 'unwipe' || k === 'wipe2') { if (k === 'wipe2') { call(CAREER().reset); settings.coached = {}; saveSettings(); emit('setting', { key: 'reset', value: true, all: settings }); toast('Progress erased'); } show('settings', props); $('#wipe')?.focus(); }
  }
  root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) click(b.dataset.a); });
  root.addEventListener('input', e => { if (e.target.id === 'vol') { settings.volume = e.target.value / 100; settings.muted = settings.volume === 0; saveSettings(); volText(); emit('setting', { key: 'volume', value: settings.volume, all: settings }); } });

  function arrows(dir) {
    const a = document.activeElement, l = [...scr.querySelectorAll('button,input,a[href]')].filter(e => e.offsetParent); if (!l.length) return; if (!l.includes(a)) return (scr.querySelector('[data-f]') || l[0]).focus();
    const r = a.getBoundingClientRect(), hz = dir[0] !== 0; let bst = null, bs = 1e9;
    for (const e of l) { if (e === a) continue; const q = e.getBoundingClientRect(), gap = hz ? (dir[0] > 0 ? q.left - r.right : r.left - q.right) : (dir[1] > 0 ? q.top - r.bottom : r.top - q.bottom); if (gap < -6) continue; const off = hz ? Math.max(0, Math.max(q.top - r.bottom, r.top - q.bottom)) : Math.max(0, Math.max(q.left - r.right, r.left - q.right)), side = hz ? Math.abs((q.top + q.bottom - r.top - r.bottom) / 2) : Math.abs((q.left - r.left)), s = Math.max(0, gap) + off * 3 + side * .15; if (hz && off > 0) continue; if (s < bs) { bs = s; bst = e; } }
    bst?.focus(); bst?.scrollIntoView({ block: 'nearest' }); if (bst?.dataset.a?.startsWith('look:')) { click(bst.dataset.a); }
  }
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (cur === 'hud') {
      if (DRIVE.has(e.code)) { keys[e.code] = 1; e.preventDefault(); return; } if (e.repeat) return;
      const m = { KeyR: 'recover', KeyC: 'camera', KeyN: 'mute', KeyH: 'hints', Escape: 'pause', KeyP: 'pause', ...(hud.kind === 'drone' ? { KeyM: 'manual', KeyX: 'cut' } : {}) }[e.code]; if (m) { act[m](); e.preventDefault(); } return;
    }
    if (!scr) return; const D = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (D) { if (e.target.type === 'range' && D[0]) return; if (cur === 'sources' && D[1]) { scr.scrollBy({ top: D[1] * 90 }); e.preventDefault(); return; } arrows(D); e.preventDefault(); }
    else if (e.repeat) return; else if (e.code === 'Escape' || (cur === 'pause' && e.code === 'KeyP')) { goBack(); e.preventDefault(); } else if (e.code === 'KeyN' && !e.shiftKey) mute();
    else if (e.code === 'KeyR' && cur === 'results') click('restart'); else if (e.code === 'Enter' && !e.target.closest?.('button,a,input')) { scr.querySelector('[data-f]')?.click(); e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (cur === 'hud' && DRIVE.has(e.code)) e.preventDefault(); delete keys[e.code]; });
  addEventListener('blur', dropKeys); document.addEventListener('visibilitychange', () => { if (document.hidden) { dropKeys(); pause(); } });
  addEventListener('gamepadconnected', () => { padSeen = true; toast('Gamepad connected'); let w = []; const f = () => { if (!padSeen) return; const p = gamepad(); if (p && cur !== 'hud' && scr) { const b = i => p.buttons[i]?.pressed, one = (i, g) => { if (b(i) && !w[i]) g(); w[i] = b(i); }; one(12, () => arrows([0, -1])); one(13, () => arrows([0, 1])); one(14, () => arrows([-1, 0])); one(15, () => arrows([1, 0])); one(0, () => document.activeElement?.click?.()); one(1, goBack); one(9, () => cur === 'pause' && resume()); } else w = p ? p.buttons.map(q => q.pressed) : []; requestAnimationFrame(f); }; f(); });
  addEventListener('gamepaddisconnected', () => { padSeen = false; });

  // ---------- HUD ----------
  function makeHud(def, kind) {
    const el = document.createElement('div'), drone = kind === 'drone', roam = isRoam(def), many = rivalsOf(def) > 0, laps = num(def?.laps, 1); el.className = 'hud' + (drone ? ' drone' : '');
    const tool = (a, k, t, p) => `<button data-a="${a}" aria-label="${t}">${kb(k, 1)}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg><span>${t}</span></button>`;
    el.innerHTML = `<div class="stand box num" ${roam ? 'hidden' : ''}><div class="big pl"></div><div class="clk"></div><span class="plt"></span><span class="lap"></span></div>
    <div class="aim box num" hidden><svg viewBox="-26 -26 52 52" aria-hidden="true"><path d="M0-22L17 16 0 7-17 16z"/></svg><b></b><span></span></div>
    <div class="tools">${tool('camera', 'C', 'Camera', '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>')}${tool('mute', 'N', 'Sound', '<path d="M4 9v6h4l5 4V5L8 9z"/><path class="w" d="M17 9q2 3 0 6M20 6q4 6 0 12"/>')}${tool('pause', 'Esc', 'Pause', '<path d="M8 5v14M16 5v14" stroke-width="4"/>')}</div>
    <div class="mid"><div class="say box" role="status" hidden></div><div class="count num" aria-live="assertive" hidden></div></div>
    <div class="dash box num"><div class="v"><span></span><small></small></div>${drone ? '<div class="alt"><span>Height</span><b></b><span class="cl"></span></div>' : ''}<div class="bat"><span>Battery</span><span class="bp"></span></div><div class="bar"><i></i></div></div>
    <canvas class="mini" aria-label="Map around you"></canvas><div class="hints">${hintBar(kind)}</div>
    <div class="pads">${drone ? '<div class="pad stk l" data-p="l"><em>Climb, turn</em><i></i></div><div class="pad stk r" data-p="r"><em>Move</em><i></i></div><button class="pad rec" data-a="recover">Recover</button>' : '<div class="pad steer" data-p="steer"><em>Steer</em><i></i></div><div class="pad hb" data-p="hb">Slide</div><div class="pad brake" data-p="brake">Brake</div><div class="pad gas" data-p="gas">Go</div><button class="pad rec" data-a="recover">Flip up</button>'}</div>`;
    layer.prepend(el); const q = s => el.querySelector(s), E = { pl: q('.pl'), plt: q('.plt'), clk: q('.clk'), lap: q('.lap'), aim: q('.aim'), arr: q('.aim path'), ad: q('.aim b'), at: q('.aim span'), say: q('.say'), cnt: q('.count'), v: q('.dash .v span'), u: q('.dash .v small'), ah: q('.alt b'), cl: q('.cl'), bp: q('.bp'), bar: q('.bar'), bi: q('.bar i'), map: q('.mini') };
    const memo = new Map(), T = (e, v) => { if (e && memo.get(e) !== v) { memo.set(e, v); e.textContent = v; } }, Hm = (e, v) => { if (memo.get(e) !== v) { memo.set(e, v); e.innerHTML = v; } };
    let stuck = 0, tip = 0, last = 0, cN = null, was = {}, goT = 0, idle = 0, drove = 0, steered = 0, hintT = 0; const ctx = E.map.getContext('2d');
    // touch pads
    el.querySelectorAll('.pad[data-p]').forEach(d => { const k = d.dataset.p, knob = d.querySelector('i'); let id = null;
      const mv = e => { if (e.pointerId !== id) return; const r = d.getBoundingClientRect(), x = clamp((e.clientX - r.left - r.width / 2) / (r.width / 2 - 24), -1, 1), y = clamp((e.clientY - r.top - r.height / 2) / (r.height / 2 - 24), -1, 1); if (k === 'steer') { tch.steer = dz(x) * (.55 + .45 * Math.abs(x)); knob.style.transform = `translateX(${x * (r.width / 2 - 38)}px)`; } else if (k === 'l' || k === 'r') { const m = Math.max(1, Math.hypot(x, y)); tch[k] = [dz(x / m), -dz(y / m)]; knob.style.transform = `translate(${x / m * 40}px,${y / m * 40}px)`; } else { tch[k] = k === 'hb' ? true : 1; d.classList.add('on'); } };
      const up = e => { if (e.pointerId !== id) return; id = null; tch[k] = k === 'hb' ? false : k === 'l' || k === 'r' ? [0, 0] : 0; if (knob) knob.style.transform = ''; d.classList.remove('on'); };
      d.onpointerdown = e => { if (id !== null) return; id = e.pointerId; try { d.setPointerCapture(id); } catch {} mv(e); e.preventDefault(); }; d.onpointermove = mv; d.onpointerup = d.onpointercancel = d.onlostpointercapture = up; });
    let mw = 0; const size = () => { const s = E.map.clientWidth || 160, r = Math.min(2, devicePixelRatio || 1); mw = s; E.map.width = E.map.height = s * r; ctx.setTransform(r, 0, 0, r, 0, 0); };
    const hints = () => { el.classList.toggle('nohint', !settings.hints); const h = settings.hints && !html.classList.contains('touch') ? q('.hints').offsetHeight : 0; el.style.setProperty('--b', h + 'px'); };
    const tools = () => { q('[data-a=mute]').querySelector('.w').style.display = settings.muted ? 'none' : ''; q('[data-a=mute] span').textContent = settings.muted ? 'Sound off' : 'Sound'; };
    requestAnimationFrame(() => { size(); hints(); }); hints(); tools();

    function map(ev, p, head) {
      if (!mw) return; const R = mw / 2, sc = R / clamp(150 + Math.abs(num(p.speed)) * 7, 150, 460), st = getComputedStyle(html), ink = st.getPropertyValue('--ink'), hot = st.getPropertyValue('--hot'), gr = st.getPropertyValue('--ground'), c = Math.cos(head), s = Math.sin(head);
      const P = (x, z) => { const dx = x - p.x, dz = z - p.z; return [R + (dx * c - dz * s) * sc, R + (dx * s + dz * c) * sc]; };
      ctx.clearRect(0, 0, mw, mw); ctx.save(); ctx.beginPath(); ctx.arc(R, R, R, 0, 7); ctx.clip(); const L = ev.line || [];
      if (L.length > 1) { ctx.beginPath(); L.forEach((a, i) => { const [x, y] = P(a[0] ?? a.x, a[1] ?? a.z); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); if (num(ev.def?.laps, 1) > 1 || ev.def?.closed) ctx.closePath(); ctx.lineJoin = 'round'; ctx.strokeStyle = ink; ctx.globalAlpha = .5; ctx.lineWidth = 5; ctx.stroke(); ctx.globalAlpha = 1; }
      (ev.gates || []).forEach((g, i) => { const [x, y] = P(g.x, g.z); if (i !== ev.next) { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); } });
      for (const r of ev.rivals || []) { const v = r.vehicle; if (!v) continue; const [x, y] = P(v.x, v.z); ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 7); ctx.fillStyle = css(r.color ?? '#ccc'); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = gr; ctx.stroke(); }
      const g = ev.gates?.[ev.next]; if (g) { let [x, y] = P(g.x, g.z); const dx = x - R, dy = y - R, l = Math.hypot(dx, dy), m = R - 11; if (l > m) { x = R + dx / l * m; y = R + dy / l * m; } ctx.beginPath(); ctx.arc(x, y, 7.5, 0, 7); ctx.fillStyle = hot; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = gr; ctx.stroke(); }
      ctx.restore(); ctx.save(); ctx.translate(R, R); ctx.rotate(-wrap(num(p.yaw) - head)); ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7.5, 8); ctx.lineTo(0, 4); ctx.lineTo(-7.5, 8); ctx.closePath(); ctx.fillStyle = ink; ctx.fill(); ctx.strokeStyle = gr; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
    }
    const touch = () => html.classList.contains('touch'), key = (k, t) => touch() ? t : `Hold ${kb(k)}`;
    function coach(p, st) {                                     // first minutes with each kind of vehicle: one instruction at a time
      if (settings.coached[kind] || st !== 'running') return ''; if (drone) { if (p.airborne !== true && num(st.height) < 1 && drove < 1) return touch() ? 'Push the left stick up to take off' : `Hold ${kb('↑')} to take off`; return ''; }
      return '';
    }
    function held(pos) { const h = !!pos; if (memo.get('held') !== h) { memo.set('held', h); el.classList.toggle('held', h); size(); if (!h) el.querySelectorAll('.stk').forEach(e => { e.style.left = e.style.top = ''; }); } if (h) el.querySelectorAll('.stk').forEach((e, i) => { const v = pos[i]; if (v) { e.style.left = v[0].toFixed(0) + 'px'; e.style.top = v[1].toFixed(0) + 'px'; } }); }
    function update(s) {
      const ev = s.event || {}, p = ev.player || s.player; if (!p) return; held(drone && s.stickPositions || null); const now = performance.now(), dt = clamp((now - last) / 1000, 0, .25); last = now;
      const st = ev.state || 'running', head = num(s.camYaw, num(p.yaw)), sp = Math.abs(num(p.speed)), run = st === 'running';
      T(E.v, String(spd(sp))); T(E.u, sunit());
      const e = clamp(num(p.energy, 1), 0, 1); T(E.bp, Math.round(e * 100) + '%'); const tr = `scaleX(${e.toFixed(3)})`; if (memo.get(E.bi) !== tr) { memo.set(E.bi, tr); E.bi.style.transform = tr; E.bar.classList.toggle('low', e < .2); }
      const h = Number.isFinite(s.height) ? Math.max(0, s.height) : null; if (drone) { T(E.ah, h == null ? '–' : dist(h, h < 10 ? 1 : 0)); const vy = num(p.vy); Hm(E.cl, vy > .25 ? `↑ ${Math.abs(vy).toFixed(1)}<i> m/s</i>` : vy < -.25 ? `↓ ${Math.abs(vy).toFixed(1)}<i> m/s</i>` : 'level'); }
      if (!roam) { T(E.clk, clock(num(ev.clock))); const total = (ev.rivals || []).length + 1;
        if (many || total > 1) { Hm(E.pl, `${ord(num(ev.place, 1))} <small>of ${total}</small>`); T(E.plt, 'Place'); } else { const g = def.medals, up = g.gold > g.bronze, air = p.airborne && num(ev.jump?.now) > 2; if (def.kind === 'jump') { Hm(E.pl, `${(air ? ev.jump.now : num(ev.jump?.best)).toFixed(1)} <small>m</small>`); T(E.plt, air ? 'In the air' : 'Best jump'); } else { const go = up || (def.unit || 's') !== 's' ? 'gold' : ['gold', 'silver', 'bronze'].find(k => num(ev.clock) <= g[k]); Hm(E.pl, go ? `${value(def, g[go])}` : 'Finish'); T(E.plt, go ? go[0].toUpperCase() + go.slice(1) + ' target' : 'No medal time left'); } }
        T(E.lap, def.kind === 'jump' ? `Gold ${value(def, def.medals.gold)}` : laps > 1 ? `Lap ${clamp(num(ev.lap, 1), 1, laps)} of ${laps}` : def.kind === 'land' ? 'Time' : (ev.gates?.length > 1 ? `${def.kind === 'deliver' ? 'Pad' : 'Gate'} ${Math.min(Math.max(1, num(ev.next)), ev.gates.length - 1)} of ${ev.gates.length - 1}` : 'Time')); }
      const g = ev.gates?.[ev.next]; E.aim.hidden = !g || st === 'done';
      if (g) { const dx = g.x - p.x, dz2 = g.z - p.z, d = Math.hypot(dx, dz2), rel = wrap(Math.atan2(-dx, -dz2) - head), deg = Math.round(-rel * 57.3); if (memo.get(E.arr) !== deg) { memo.set(E.arr, deg); E.arr.setAttribute('transform', `rotate(${deg})`); }
        T(E.ad, dist(d < 100 ? d : Math.round(d / 5) * 5)); const end = (ev.next === ev.gates.length - 1 && !def?.closed) || g.kind === 'start', last = num(ev.lap, 1) >= laps, nm = { pad: 'Landing pad', land: 'Landing ring', ring: 'Ring', drop: 'Drop-off', pickup: 'Pick-up', finish: 'Finish', ramp: 'Jump ramp', jump: 'Jump ramp' }[g.kind] || (end ? last ? 'Finish line' : 'Start line, next lap' : 'Next gate'); const dy = drone && Number.isFinite(g.y) ? g.y - p.y : 0; T(E.at, Math.abs(deg) > 110 ? nm + ', behind you' : drone && Math.abs(dy) > 4 && d > 6 ? `${nm}, ${dist(Math.abs(dy))} ${dy > 0 ? 'higher' : 'lower'}` : nm); }
      map(ev, p, head);
      // countdown
      const cd = num(ev.countdown), cn = st === 'countdown' ? Math.max(1, Math.ceil(cd)) : null; if (cn !== cN) { if (cn !== null && cn <= 3) snd('count'); else if (cn === null && cN !== null && run) { snd('go'); goT = now + 900; } cN = cn; }
      const ct = cn !== null && cn <= 9 ? String(cn) : now < goT ? 'Go' : ''; T(E.cnt, ct); E.cnt.hidden = !ct;
      // sounds on change
      if (run && was.st === 'running') { if (ev.lap !== was.lap && ev.lap > was.lap) snd('lap'); else if (ev.next !== was.next) snd('gate'); if (ev.wrongWay && !was.ww) snd('wrong'); } was = { st, lap: ev.lap, next: ev.next, ww: ev.wrongWay };
      // one message at a time, most urgent first
      const u = p.q ? 1 - 2 * (p.q[0] ** 2 + p.q[2] ** 2) : Math.cos(num(p.roll)) * Math.cos(num(p.pitch)); if (run) { drove += sp > 3 ? dt : 0; const press = num(s.input?.gas) || num(s.input?.brake) || keys.KeyW || keys.ArrowUp || tch.gas; idle = sp < 1.5 && !press ? idle + dt : 0; stuck = !drone && sp < .8 && press ? stuck + dt : sp > 2 ? 0 : stuck; tip = !drone && u < .35 && sp < 4 ? tip + dt : 0; steered += Math.abs(num(s.input?.steer, axes.steer)) > .4 ? dt : 0; if (drove > 6 && (drone || steered > .5) && !settings.coached[kind]) { settings.coached[kind] = true; saveSettings(); } }
      const R1 = touch() ? `Tap <b>${drone ? 'Recover' : 'Flip up'}</b>` : `Press ${kb('R')}`; let m = '', c = '';
      if (st === 'countdown') { m = drone ? touch() ? 'Left stick up to take off when it says Go' : `When it says Go, hold ${kb('↑')} to take off` : touch() ? 'Hold Go to drive when it says Go' : `When it says Go, hold ${kb('W')} to drive`; }
      else if (p.state === 'crashed') { m = `${esc(p.why || 'Crashed.')} ${R1} to carry on`; c = 'bad'; }
      else if (tip > .6) { m = R1 + ' to get back on your wheels'; c = 'key'; } else if (stuck > 2.6) { m = touch() ? 'Stuck? Hold Brake to back out, or tap Flip up' : `Stuck? Hold ${kb('S')} to back out, or press ${kb('R')}`; c = 'key'; }
      else if (ev.wrongWay && run) { m = 'Wrong way. Turn around and follow the arrow'; c = 'bad'; }
      else if (run && idle > 1.6 && !drone) m = touch() ? 'Hold Go to drive' : `Hold ${kb('W')} to drive`; else if (run && drone && h != null && h < .6 && idle > 1.6) m = touch() ? 'Push the left stick up to take off' : `Hold ${kb('↑')} to take off`;
      else if (ev.message) m = esc(ev.message);
      else if (run && !settings.coached[kind] && !drone && drove > 1.2 && steered < .5 && (hintT += dt) < 8) m = touch() ? 'Slide your left thumb to steer. Follow the arrow' : `${kb('A')} steers left, ${kb('D')} steers right. Follow the arrow`;
      else if (run && !settings.coached[kind] && drone && h > 2 && drove < 2 && (hintT += dt) < 8) m = touch() ? 'Right stick moves you. Follow the arrow' : `${kb('W')} flies forward. ${kb('←')} ${kb('→')} turn. Follow the arrow`;
      else if (e < .12 && e > 0) m = 'Battery is low';
      Hm(E.say, m); E.say.hidden = !m; const cl = 'say ' + (c || 'box'); if (memo.get('c') !== cl) { memo.set('c', cl); E.say.className = cl; }
    }
    return { el, def, kind, update, size, hints, tools, reset() { stuck = tip = goT = idle = hintT = 0; cN = null; was = {}; } };
  }

  const toastBox = $('.toasts'); function toast(t, ms = 2800) { const p = document.createElement('p'); p.textContent = t; toastBox.append(p); while (toastBox.children.length > 2) toastBox.firstChild.remove(); setTimeout(() => p.remove(), ms); }
  const ui = { show, hud(s) { if (hud && cur === 'hud') hud.update(s || {}); }, toast, on, settings, get screen() { return cur; }, get playing() { return cur === 'hud'; }, get bottom() { return hud && !html.classList.contains('touch') && settings.hints ? hud.el.querySelector('.hints').offsetHeight : 0; } };
  return ui;
}; }
