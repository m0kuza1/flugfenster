// Der Boden aller Karten: Relief, Wasser, Wälder, Straßen und Lichter. MapLibre liefert dafür nur Rohbilder (Höhen, Flächen, Linien,
// Lichter bei Nacht), ein Shader macht daraus das fertige Bild. So rechnet die Grafikeinheit und die Oberfläche bleibt flüssig.
// Gerechnet wird in Kacheln und immer nur ein Bild gleichzeitig, damit der Grafikspeicher auf dem Echo reicht.
const rad = d => d * Math.PI / 180, RAND = 96, KACHEL = 1280, NAH = 7;      // ab NAH: Straßen und Siedlungen statt Lichter aus dem All
export const mx = lon => (lon + 180) / 360, my = lat => .5 - Math.log(Math.tan(Math.PI / 4 + rad(Math.max(-85, Math.min(85, lat))) / 2)) / (2 * Math.PI);
export const lonVon = x => x * 360 - 180, latVon = y => (2 * Math.atan(Math.exp((.5 - y) * 2 * Math.PI)) - Math.PI / 2) * 180 / Math.PI;

export async function ladeMapLibre(){
  if (!window.maplibregl) await new Promise((ok, nein) => { const s = document.createElement('script'); s.src = 'lib/maplibre-gl.js'; s.onload = ok; s.onerror = nein; document.head.append(s); });
}
// Geht dem Gerät der Grafikspeicher aus, liefert die Karte ein durchsichtiges Bild ohne jede Fehlermeldung.
// Eine echte Karte ist überall deckend, also reicht eine winzige Stichprobe.
export function istLeer(bild){
  const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d'); x.drawImage(bild, 0, 0, 12, 12);
  const d = x.getImageData(0, 0, 12, 12).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) return true; return false;
}
// Das Auslesen eines Bildes hält die ganze Seite an, bis die Grafikeinheit fertig ist. Deshalb erst fragen, ob sie so weit ist
async function grafikFertig(q){
  const g = q.getContext('webgl2'); if (!g || !g.fenceSync || g.isContextLost()) return; const s = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!s) return; g.flush();
  for (let i = 0; i < 250 && !g.isContextLost() && g.getSyncParameter(s, g.SYNC_STATUS) !== g.SIGNALED; i++) await new Promise(ok => setTimeout(ok, 12)); g.deleteSync(s);
}
// Vorarbeit macht Pause, solange jemand tippt oder wischt, höchstens aber ein paar Sekunden je Schritt
let getippt = -1e9; for (const n of ['pointerdown', 'pointermove', 'pointerup']) addEventListener(n, () => getippt = performance.now(), { capture: true, passive: true });
async function ruhe(lebt){ for (let i = 0; i < 40 && lebt() && performance.now() - getippt < 1800; i++) await new Promise(ok => setTimeout(ok, 150)); }
// Wartet, bis alles gezeichnet ist. Verliert das Gerät dabei die Grafik, gilt der Versuch als gescheitert.
// Braucht niemand das Bild mehr, ist sofort Schluss, sonst hielte ein abgebrochener Lauf den nächsten auf.
function gezeichnet(karte, ms, lebt){
  return new Promise((ok, nein) => {
    const q = karte.getCanvas(), weg = () => { clearTimeout(z); clearInterval(i); karte.off('idle', da); q.removeEventListener('webglcontextlost', aus); }, da = () => { weg(); grafikFertig(q).then(() => istLeer(q) ? nein(new Error('Karte ist leer')) : ok()).catch(nein); }, i = setInterval(() => { if (!lebt()) { weg(); ok(); } }, 80), aus = () => { weg(); nein(new Error('Grafik verloren')); }, z = setTimeout(() => { weg(); nein(new Error('Karte lädt zu lange')); }, ms);
    q.addEventListener('webglcontextlost', aus); karte.on('idle', da); karte.triggerRepaint();
  });
}

// ---------- Rohbilder: jede Farbe ist eine Maske ----------
// Flächen: Rot Wasser, Grün Siedlung (von weitem Grenzen), Blau Wald, Weiß Flughafen. Linien: Rot Autobahn, Grün große, Blau kleine Straßen, Weiß Landebahn, Türkis Grenze
const kl = l => ['in', ['get', 'class'], ['literal', l]];
function stil(f, grob){                                // grob: Höhen und Lichter eine Kachelstufe gröber, ein Viertel der Daten
  const o = { source: 'o' }, b = (a, c) => ['interpolate', ['exponential', 1.5], ['zoom'], 9, a * f, 14, c * f], rund = { 'line-cap': 'round', 'line-join': 'round' };
  const linie = (id, k, farbe, breite, min) => ({ id, type: 'line', ...o, 'source-layer': 'transportation', minzoom: Math.max(NAH, min || 0), filter: kl(k), layout: rund, paint: { 'line-color': farbe, 'line-width': breite } });
  const bild = (id, url, max) => ({ type: 'raster', tiles: [url], tileSize: grob ? 512 : 256, maxzoom: max }), grenze = ['all', ['<=', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]];
  return { version: 8, transition: { duration: 0, delay: 0 }, sources: {
    o: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    l: bild('l', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png', 8),
    d: bild('d', 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', 13) }, layers: [
    { id: 'grund', type: 'background', paint: { 'background-color': '#000' } },
    { id: 'stadt', type: 'fill', ...o, 'source-layer': 'landuse', minzoom: NAH, filter: kl(['residential', 'suburb', 'neighbourhood', 'commercial', 'industrial', 'retail']), paint: { 'fill-color': '#0f0' } },
    { id: 'wald', type: 'fill', ...o, 'source-layer': 'landcover', minzoom: NAH, filter: kl(['wood']), paint: { 'fill-color': '#00f' } },
    { id: 'flugh', type: 'fill', ...o, 'source-layer': 'aeroway', minzoom: NAH, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#fff' } },
    { id: 'wasser', type: 'fill', ...o, 'source-layer': 'water', paint: { 'fill-color': '#f00' } },
    { id: 'fluss', type: 'line', ...o, 'source-layer': 'waterway', minzoom: NAH, filter: kl(['river']), paint: { 'line-color': '#f00', 'line-width': b(1.2, 5) } },
    { id: 'grenzeFern', type: 'line', ...o, 'source-layer': 'boundary', maxzoom: NAH, filter: grenze, paint: { 'line-color': '#0f0', 'line-width': 1.3 * f } },
    { id: 'x-grund', type: 'background', minzoom: NAH, paint: { 'background-color': '#000' } },
    { id: 'x-grenze', type: 'line', ...o, 'source-layer': 'boundary', minzoom: NAH, filter: grenze, layout: rund, paint: { 'line-color': '#0ff', 'line-width': 2 * f } },
    linie('x-klein', ['minor'], '#005', b(.3, 2.2), 11), linie('x-mittel', ['tertiary', 'secondary'], '#00f', b(.8, 4), 9), linie('x-gross', ['primary', 'trunk'], '#0f0', b(1.2, 6), 8), linie('x-auto', ['motorway'], '#f00', b(2.2, 9)),
    { id: 'x-bahn', type: 'line', ...o, 'source-layer': 'aeroway', minzoom: NAH, filter: kl(['runway']), paint: { 'line-color': '#fff', 'line-width': b(3, 16) } },
    { id: 'licht-null', type: 'background', paint: { 'background-color': '#000' } },
    { id: 'licht', type: 'raster', source: 'l', paint: { 'raster-fade-duration': 0 } },
    { id: 'hoch-null', type: 'background', paint: { 'background-color': '#800000' } },
    { id: 'hoch', type: 'raster', source: 'd', paint: { 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } }] };
}

// ---------- Shader ----------
const z1 = v => (+v).toFixed(4), v3 = c => `vec3(${c.map(v => z1(v / 255)).join(',')})`;
const rampe = (n, R) => `vec3 ${n}(float x){vec3 c=${v3(R[0][1])};${R.slice(1).map((r, i) => `c=mix(c,${v3(r[1])},clamp((x-(${z1(R[i][0])}))/${z1(r[0] - R[i][0])},0.,1.));`).join('')}return c;}`;
const KOPF = `precision highp float;uniform vec2 uG;uniform float uKopf;vec2 ort(){vec2 p=gl_FragCoord.xy;if(uKopf>.5)p.y=uG.y-p.y;return p/uG;}
float hoehe(vec3 c){return dot(c,vec3(65280.,255.,.99609375))-32768.;}
vec3 packe(float h){float v=clamp((h+11000.)/20000.,0.,.999999)*255.;float r=floor(v);v=(v-r)*256.;float g=floor(v);return vec3(r,g,floor((v-g)*256.))/255.;}
float lies(sampler2D t,vec2 p){vec3 c=floor(texture2D(t,p).rgb*255.+.5);return(c.r+c.g/256.+c.b/65536.)/255.*20000.-11000.;}`;
// Weichzeichner in einer Richtung, 17 Proben. HOCH: gepackte Höhen statt Farben
const WEICH = `uniform sampler2D uT;uniform vec2 uR;uniform float uS;uniform float uRoh;void main(){vec2 p=ort();float w=0.;float st=max(1.,uS*2.3/8.);
#ifdef HOCH
float s=0.;for(int i=-8;i<=8;i++){float o=floor(float(i)*st+.5),k=exp(-.5*o*o/(uS*uS));vec2 q=p+uR*o/uG;s+=k*(uRoh>.5?hoehe(texture2D(uT,q).rgb):lies(uT,q));w+=k;}gl_FragColor=vec4(packe(s/w),1.);
#else
vec4 s=vec4(0.);for(int i=-8;i<=8;i++){float o=float(i)*uS*2.3/8.,k=exp(-.5*o*o/(uS*uS));s+=k*texture2D(uT,p+uR*o/uG);w+=k;}gl_FragColor=s/w;
#endif
}`;
const FERN = { dunkel: { tl: [[0, [50, 57, 112]], [400, [60, 67, 130]], [1500, [84, 91, 170]], [3500, [130, 138, 220]], [5500, [196, 202, 255]]], nl: [[0, [24, 27, 48]], [600, [32, 36, 66]], [2000, [46, 51, 96]], [4500, [84, 92, 158]], [6000, [120, 128, 200]]], tw: [[-6000, [22, 34, 92]], [-3500, [29, 46, 122]], [-200, [45, 68, 164]], [0, [56, 82, 184]]], nw: [[-6000, [9, 12, 30]], [-3500, [13, 18, 46]], [-200, [22, 31, 76]], [0, [29, 40, 94]]] },
  hell: { tl: [[0, [236, 238, 248]], [500, [226, 228, 244]], [1800, [205, 208, 236]], [4200, [245, 246, 255]], [6500, [255, 255, 255]]], nl: [[0, [196, 199, 230]], [1500, [180, 184, 222]], [5000, [215, 218, 244]]], tw: [[-6000, [142, 160, 226]], [-3000, [164, 181, 238]], [-200, [190, 204, 247]], [0, [205, 217, 250]]], nw: [[-6000, [118, 132, 204]], [-200, [150, 164, 226]], [0, [164, 177, 233]]] } };
const TAG = `uniform float uTag;uniform vec2 uM;uniform vec4 uD;uniform float uW;uniform vec3 uSonne;vec2 welt(vec2 p){vec2 q=(p-.5)*uG/uW;return uM+vec2(q.x*uD.x-q.y*uD.y,q.x*uD.y+q.y*uD.x);}
float sonne(vec2 p){vec2 m=welt(p);float la=2.*atan(exp((.5-m.y)*6.2831853))-1.5707963;return sin(la)*uSonne.x+cos(la)*uSonne.y*cos(uSonne.z+(m.x-.5)*6.2831853);}`;
const hauptFern = hell => TAG + Object.entries(FERN[hell ? 'hell' : 'dunkel']).map(([n, R]) => rampe(n, R)).join('') + `uniform sampler2D uH,uA,uL;uniform float uEx;uniform float uHart;void main(){vec2 p=ort(),e=1./uG;float so=sonne(p),t=uTag<0.?smoothstep(-.16,.12,so):uTag,w=texture2D(uA,p).r,h=lies(uH,p),k=uEx/(w>.5?420.:190.);
vec2 g=vec2(lies(uH,p+vec2(e.x,0.))-lies(uH,p-vec2(e.x,0.)),lies(uH,p+vec2(0.,e.y))-lies(uH,p-vec2(0.,e.y)))*k;float li=clamp((dot(g,vec2(.55,.6))+.82)/sqrt(dot(g,g)+1.)/.82,.45,1.75);${hell ? 'li=mix(1.,li,.5);' : ''}
vec3 c=mix(mix(nl(max(0.,h)),tl(max(0.,h)),t),mix(nw(min(0.,h)),tw(min(0.,h)),t),w)*li;${hell ? '' : 'float dm=exp(-pow((so+.02)/.07,2.))*.2*(uTag<0.?1.:0.);c+=vec3(1.,.588,.47)*dm*(1.-w*.45);'}
c=mix(c,${hell ? 'vec3(.47,.486,.706)' : 'vec3(.588,.62,.922)'},texture2D(uA,p).g*(1.-w)*.38);float lx=0.;${hell ? '' : 'vec3 l=texture2D(uL,p).rgb;lx=pow(clamp((dot(l,vec3(.5,.4,.1))-.2745)/.7255,0.,1.),1.+uHart*.55)*(1.-t)*(1.-uHart*.12);c+=vec3(1.,.808,.51)*pow(lx,.8)*1.15;'}
if(uAus>.5)gl_FragColor=vec4(vec3(1.,.745,.392)*lx,1.);else gl_FragColor=vec4(c${hell ? '' : '+texture2D(uG1,p).rgb*.75+texture2D(uG2,p).rgb*.5'},1.);}`;
const NAHF = { nacht: { l: [[0, [21, 24, 43]], [.5, [31, 35, 65]], [1, [52, 58, 108]]], wald: [17, 24, 46], w: [[30, 44, 108], [16, 24, 64]], ort: [34, 33, 56], x: .62 }, tag: { l: [[0, [62, 70, 136]], [.5, [82, 90, 166]], [1, [124, 132, 214]]], wald: [56, 76, 138], w: [[62, 100, 214], [38, 64, 160]], ort: [112, 118, 190], x: .6 }, hell: { l: [[0, [241, 242, 251]], [.5, [230, 232, 247]], [1, [218, 221, 243]]], wald: [219, 231, 232], w: [[186, 203, 250], [150, 172, 238]], ort: [226, 227, 242], x: .45 } };
// Straßenfarben je Stimmung: Flughafen, klein, groß, Autobahn, Landebahn, Grenze
const STR = { nacht: 'c=mix(c,vec3(.18,.204,.408),fl*.7);float n=(1.-w*.8)*(st*.8+.2);c=mix(c,vec3(.34,.25,.2),kl*.3*n);c=mix(c,vec3(.45,.3,.19),gs*.5*(.45+.55*st));c=mix(c,vec3(.6,.4,.22),au*.62);c=mix(c,vec3(.3,.33,.52),ba);c=mix(c,vec3(.667),gr*.5);',
  tag: 'c=mix(c,vec3(.384,.416,.769),fl*.7);c=mix(c,vec3(.573,.596,.863),kl*.55);c=mix(c,vec3(.714,.733,.957),gs*.8);c=mix(c,vec3(.886,.898,1.),au*.95);c=mix(c,vec3(1.),ba);c=mix(c,vec3(.667),gr*.5);',
  hell: 'c=mix(c,vec3(.831,.839,.953),fl*.8);c=mix(c,vec3(1.),kl*.8);c=mix(c,vec3(1.),gs);c=mix(c,vec3(.667,.682,.886),au*.95);c=mix(c,vec3(.44,.47,.84),ba);c=mix(c,vec3(.588),gr*.5);' };
const nahF = n => { const p = NAHF[n]; return rampe('l' + n, p.l) + `vec3 m${n}(float hh,float li,float w,float o,float wa,float st,float wt,float fl,float kl,float gs,float au,float ba,float gr){vec3 c=mix(mix(mix(l${n}(clamp(hh,0.,1.)),${v3(p.wald)},wa*.55),${v3(p.ort)},max(o*.5,st*.45)),mix(${v3(p.w[0])},${v3(p.w[1])},min(1.,wt*1.15)),w)*mix(1.,li,${z1(p.x)}*(1.-w));${STR[n]}return c;}`; };
// Nachts bestehen Straßen und Orte aus einzelnen Lichtern: ein verwürfeltes Raster, jeder Punkt fragt die Masken, ob dort eine Laterne steht.
// Wie dicht und hell es ist, sagt die echte Aufnahme der NASA (uL). Die Punkte hängen am Bild, nicht an der Kachel, sonst gäbe es Nähte
const LICHTER = `uniform sampler2D uL;uniform vec2 uVoll,uVers;uniform float uF;
vec3 wurf(vec2 c){vec3 q=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float all(vec2 p){return clamp((dot(texture2D(uL,p).rgb,vec3(.5,.4,.1))-.09)/.8,0.,1.);}
vec3 farbe(float r){return r<.62?mix(vec3(1.,.56,.2),vec3(1.,.74,.42),r/.62):r<.93?vec3(1.,.87,.68):vec3(.78,.87,1.);}
vec3 lichter(vec2 px,float zelle,float art){zelle*=uF;vec3 s=vec3(0.);vec2 k=floor(px/zelle);for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 c=k+vec2(float(i),float(j));vec3 r=wurf(c+art*57.),v=wurf(c.yx+art*91.+13.);vec2 q=(c+.1+.8*r.xy)*zelle,u=(q-uVers)/uVoll;
vec3 a=texture2D(uA,u).rgb,b=texture2D(uB,u).rgb;float ba=min(b.r,min(b.g,b.b)),fl=min(a.r,min(a.g,a.b)),gr=min(b.g,b.b)-ba,hell=all(u),m;b-=ba;b.gb-=max(0.,gr);
if(art<.5){float st=max(b.r,max(b.g*.8,b.b*.62));m=step(.16,st)*(.3+.7*st)*(.55+.55*hell)+step(.35,ba)*.9;}else{float da=max(a.g*(1.-fl),hell*.3)*(1.-a.r*(1.-fl))+fl*.12;m=step(1.-da*(.05+.3*hell),r.z)*(.35+.5*hell)*(1.-step(.2,ba));}
float d=length(px-q)/uF,g=.55+1.05*v.x*v.x*v.x+(art<.5?b.r*.35:0.);s+=mix(farbe(v.y),vec3(.86,.92,1.),clamp(ba*2.+fl*.7,0.,1.))*m*(.35+.95*v.z)*(exp(-d*d/(g*g))+.1*exp(-d*d/(g*g*9.)));}return s;}`;
const hauptNah = hell => TAG + (hell ? nahF('hell') : nahF('nacht') + nahF('tag')) + `uniform sampler2D uH,uFein,uA,uB,uW2;uniform float uEx;uniform vec2 uHoch;${hell ? '' : LICHTER}vec2 gr2(sampler2D t,vec2 p,vec2 e){return vec2(lies(t,p+vec2(e.x,0.))-lies(t,p-vec2(e.x,0.)),lies(t,p+vec2(0.,e.y))-lies(t,p-vec2(0.,e.y)))*.5;}
void main(){vec2 p=ort(),e=1./uG;vec3 a=texture2D(uA,p).rgb,b=texture2D(uB,p).rgb;vec4 q=texture2D(uW2,p);float fl=min(a.r,min(a.g,a.b)),ba=min(b.r,min(b.g,b.b));a-=fl;b-=ba;float gr=min(b.g,b.b);b.gb-=gr;fl*=1.-a.r;
vec2 g=(gr2(uH,p,e)*.65+gr2(uFein,p,e)*.35)*uEx;float li=clamp((dot(g,vec2(.55,.6))+.82)/sqrt(dot(g,g)+1.)/.82,.5,1.7),hh=(lies(uH,p)-uHoch.x)/(uHoch.y-uHoch.x),lx=0.;
${hell ? 'vec3 c=mhell(hh,li,a.r,a.g,a.b,q.g,q.r,fl,b.b,b.g,b.r,ba,gr);' : 'float t=uTag<0.?smoothstep(-.16,.12,sonne(p)):uTag;vec3 c=mix(mnacht(hh,li,a.r,a.g,a.b,q.g,q.r,fl,b.b,b.g,b.r,ba,gr),mtag(hh,li,a.r,a.g,a.b,q.g,q.r,fl,b.b,b.g,b.r,ba,gr),t);float al=all(p);lx=min(1.,b.r*.5+b.g*.26*(.4+.6*q.g)+b.b*.12+a.g*(.02+.09*al)+al*al*.05)*(1.-fl)*(1.-t);if(uAus<.5&&t<1.){vec2 px=p*uVoll+uVers;c+=(lichter(px,3.8,0.)*.95+lichter(px,5.5,1.)*.6+lichter(px,11.,2.)*.95)*(1.-t);}'}
if(uAus>.5)gl_FragColor=vec4(vec3(1.,.698,.345)*lx,1.);else gl_FragColor=vec4(c${hell ? '' : '+texture2D(uG1,p).rgb*.55+texture2D(uG2,p).rgb*.6'},1.);}`;

function sonnenstand(t){                                 // Sinus und Kosinus der Deklination, Stundenwinkel in Greenwich
  const jd = t / 86400000 + 2440587.5 - 2451545, L = rad((280.46 + .9856474 * jd) % 360), g = rad((357.528 + .9856003 * jd) % 360), l = L + rad(1.915) * Math.sin(g) + rad(.02) * Math.sin(2 * g), e = rad(23.439);
  const dek = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)); return [Math.sin(dek), Math.cos(dek), rad((280.46061837 + 360.98564736629 * jd) % 360) - ra];
}

class Maler {                                            // die Rechenschritte auf der Grafikeinheit
  constructor(){ this.c = document.createElement('canvas'); const g = this.g = this.c.getContext('webgl', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true }); if (!g) throw new Error('Keine Grafik'); this.p = {}; this.t = {}; const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.disable(g.DITHER); this.f = g.createFramebuffer(); }
  programm(name, quelle){
    if (this.p[name]) return this.p[name]; const g = this.g, p = g.createProgram();
    for (const [art, q] of [[g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [g.FRAGMENT_SHADER, quelle]]) { const s = g.createShader(art); g.shaderSource(s, q); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error('Shader ' + name + ': ' + g.getShaderInfoLog(s)); g.attachShader(p, s); }
    g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('Shader ' + name); return this.p[name] = p;
  }
  textur(n, w, h, quelle, weich){
    const g = this.g; let t = this.t[n]; if (!t) { t = this.t[n] = { id: g.createTexture() }; }
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t.id);
    if (quelle) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, quelle); else if (t.w !== w || t.h !== h) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    if (t.w !== w || t.h !== h) { const f = weich ? g.LINEAR : g.NEAREST; for (const [k, v] of [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); } t.w = w; t.h = h; return t;
  }
  lauf(p, ziel, w, h, bilder, werte){                    // ziel null = Leinwand
    const g = this.g; if (ziel) { const t = this.textur(ziel, w, h, null, !/^h/.test(ziel)); g.bindFramebuffer(g.FRAMEBUFFER, this.f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t.id, 0); } else g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, w, h); g.useProgram(p); const u = n => g.getUniformLocation(p, n); g.uniform2f(u('uG'), w, h); g.uniform1f(u('uKopf'), ziel ? 0 : 1);
    Object.entries(bilder).forEach(([n, t], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, this.t[t].id); g.uniform1i(u(n), i); });
    for (const [n, v] of Object.entries(werte)) Array.isArray(v) ? g['uniform' + v.length + 'fv'](u(n), v) : g.uniform1f(u(n), v);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }
  weich(von, nach, w, h, s, roh){ const H = /^h/.test(nach), p = this.programm(H ? 'wh' : 'w', KOPF + (H ? '\n#define HOCH\n' : '\n') + WEICH), tmp = (H ? 'h' : '') + 'tmp' + (H ? '' : w); this.lauf(p, tmp, w, h, { uT: von }, { uR: [1, 0], uS: s, uRoh: roh ? 1 : 0 }); this.lauf(p, nach, w, h, { uT: tmp }, { uR: [0, 1], uS: s, uRoh: 0 }); }
  weg(){ const e = this.g.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); this.c.width = this.c.height = 1; }
}

export class Boden {
  constructor(){ this.reihe = []; this.dran = null; }
  // Bild einer Gegend. x, y: Mitte in Kartenmaßen (0 bis 1), g: Pixel für die ganze Welt, f: Strichstärke, blick: was oben liegt
  // tag: 0 immer Nacht, sonst nach Sonnenstand. Ergebnis: { bild, orte, ganz }
  // hinten: Vorarbeit für später. Sie macht Platz, sobald jemand etwas sehen will, und fängt danach neu an
  male(a){ return new Promise((ok, nein) => { this.reihe.push({ a, ok, nein }); if (!a.hinten && this.dran && this.dran.a.hinten) this.dran.stopp = true; this._weiter(); }); }
  async _weiter(){
    if (this.dran || !this.reihe.length) return; const i = this.reihe.findIndex(j => !j.a.hinten), j = this.dran = this.reihe.splice(Math.max(0, i), 1)[0], lebt = j.a.lebt || (() => true); j.stopp = false;
    try { const b = await this._male({ ...j.a, lebt: () => !j.stopp && lebt() }); if (!b && j.stopp && lebt()) this.reihe.unshift(j); else j.ok(b); } catch (e) { j.nein(e); }
    this.dran = null; this._weiter();
  }
  weg(){ clearTimeout(this.uhr); if (this.karte) { this.karte.remove(); this.box.remove(); this.karte = null; } if (this.maler) { this.maler.weg(); this.maler = null; } }
  _karte(w, h, f, mitte, zoom, blick, grob){
    if (this.karte && (this.f !== f || this.grob !== grob)) { this.karte.remove(); this.box.remove(); this.karte = null; }
    if (this.karte) { if (this.w !== w || this.h !== h) { this.box.style.width = w + 'px'; this.box.style.height = h + 'px'; this.karte.resize(); } this.karte.jumpTo({ center: mitte, zoom, bearing: blick }); }
    else {
      const b = this.box = document.createElement('div'); b.style.cssText = `position:fixed;left:-9999px;top:0;width:${w}px;height:${h}px`; document.body.append(b);
      this.karte = new window.maplibregl.Map({ container: b, style: stil(f, grob), center: mitte, zoom, bearing: blick, minZoom: -2, interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: 1, preserveDrawingBuffer: true, maxTileCacheSize: 24 });
      this.steht = new Promise(ok => this.karte.once('style.load', ok)); this.karte.on('error', e => { if (e.sourceId) this.fehlt++; });
    }
    this.w = w; this.h = h; this.f = f; this.grob = grob; return this.karte;
  }
  async _male(a){
    const lebt = a.lebt || (() => true); if (!lebt()) return null; clearTimeout(this.uhr); this.fehlt = 0;
    try { await ladeMapLibre(); const r = await this._rechne(a, lebt); this.uhr = setTimeout(() => this.weg(), 12000); return r; } catch (e) { this.weg(); throw e; }
  }
  async _rechne(a, lebt){
    const { x, y, g, w, h, f = 1, blick = 0, hell = false, tag = -1, zeit = Date.now(), grob = false } = a, zoom = Math.log2(g / 512), nah = zoom >= NAH, B = rad(blick), co = Math.cos(B), si = Math.sin(B), ms = 60000;
    const nx = Math.ceil(w / KACHEL), ny = Math.ceil(h / KACHEL), tw = Math.ceil(w / nx), th = Math.ceil(h / ny), pw = tw + 2 * RAND, ph = th + 2 * RAND, qw = Math.ceil(pw / 4), qh = Math.ceil(ph / 4);
    const aus = document.createElement('canvas'); aus.width = w; aus.height = h; const ax = aus.getContext('2d'), orte = new Map(), mpp = 40075016.686 * Math.cos(rad(latVon(y))) / g;
    const mitte = (u, v) => { const dx = (u - w / 2) / g, dy = (v - h / 2) / g; return [x + dx * co - dy * si, y + dx * si + dy * co]; }, ll = m => [lonVon(m[0]), latVon(m[1])], sicht = (id, an) => k.setPaintProperty(id, id.endsWith('null') ? 'background-opacity' : 'raster-opacity', an ? 1 : 0);
    let k = null, werte = null; const zeigen = async (hoch, licht, linien) => { if (a.hinten && !a.eilig) await ruhe(lebt); sicht('hoch', hoch); sicht('hoch-null', hoch); sicht('licht', licht); sicht('licht-null', licht); for (const l of this.linien || (this.linien = stil(1).layers.filter(l => l.id.startsWith('x-')))) k.setPaintProperty(l.id, l.type + '-opacity', linien ? 1 : 0); await gezeichnet(k, ms, lebt); };
    // Aus der Nähe an die Gegend anpassen: flaches Land bekommt Form, Berge kippen nicht um
    if (nah) {
      const s = Math.min(pw / w, ph / h); k = this._karte(pw, ph, f, ll([x, y]), zoom + Math.log2(s), blick, grob); await this.steht; await gezeichnet(k, ms, lebt); if (!lebt()) return null;
      werte = this._eichen(k.getCanvas(), pw, ph, w * s, h * s, mpp / s);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const m = mitte((i + .5) * tw, (j + .5) * th); k = this._karte(pw, ph, f, ll(m), zoom, blick, grob); await this.steht;
      await zeigen(true, true, true); if (!lebt()) return null; if (!this.maler) this.maler = new Maler(); const M = this.maler, q = k.getCanvas(); if (M.c.width !== pw || M.c.height !== ph) { M.c.width = pw; M.c.height = ph; }
      M.textur('hroh', pw, ph, q); this._namen(k, orte, nah);
      if (!nah) { await zeigen(false, true, true); if (!lebt()) return null; M.textur('licht', pw, ph, q, true); } else { await zeigen(false, false, true); if (!lebt()) return null; M.textur('linien', pw, ph, q, true); if (!hell) { await zeigen(false, true, false); if (!lebt()) return null; M.textur('licht', pw, ph, q, true); } }
      await zeigen(false, false, false); if (!lebt()) return null; M.textur('flaechen', pw, ph, q, true); this._mische(M, { pw, ph, qw, qh, nah, hell, tag, m, g, co, si, f, mpp, zoom, werte, vers: [i * tw - RAND, j * th - RAND], punkt: 2 ** (zoom + 1 - Math.min(13, Math.round(zoom + (grob ? 0 : 1)))), sonne: sonnenstand(zeit) });
      if (M.g.isContextLost()) throw new Error('Grafik verloren'); ax.drawImage(M.c, RAND, RAND, tw, th, i * tw, j * th, tw, th);
    }
    await zeigen(true, true, true).catch(() => {}); return { bild: aus, orte: [...orte.values()].sort((p, q) => p.rang - q.rang), ganz: !this.fehlt };
  }
  _eichen(q, pw, ph, bw, bh, mpp){
    const c = document.createElement('canvas'); c.width = pw; c.height = ph; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(q, 0, 0); const d = x.getImageData(0, 0, pw, ph).data, r = Math.max(2, Math.round(110 / mpp)), x0 = (pw - bw) / 2, y0 = (ph - bh) / 2, hs = []; let v = 0, n = 0;
    const h = (a, b) => { const i = (Math.max(0, Math.min(ph - 1, b)) * pw + Math.max(0, Math.min(pw - 1, a))) * 4; return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768; }, um = (a, b) => { const s = Math.max(1, r >> 1); return (h(a, b) * 2 + h(a - s, b) + h(a + s, b) + h(a, b - s) + h(a, b + s)) / 6; };
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const a = Math.round(x0 + (i + .5) / 64 * bw), b = Math.round(y0 + (j + .5) / 64 * bh); hs.push(um(a, b)); const gx = (um(a + r, b) - um(a - r, b)) / (2 * r * mpp), gy = (um(a, b + r) - um(a, b - r)) / (2 * r * mpp); v += gx * gx + gy * gy; n++; }
    hs.sort((a, b) => a - b); const h0 = hs[hs.length * .03 | 0]; return { h0, h1: Math.max(h0 + 140, hs[hs.length * .98 | 0]), steil: Math.min(.42 / Math.sqrt(v / n + 1e-9), 25.6) };      // je Meter Gefälle
  }
  _mische(M, o){
    const { pw, ph, qw, qh, nah, hell, mpp } = o, mit = '\nuniform sampler2D uG1,uG2;uniform float uAus;', p = M.programm((nah ? 'n' : 'f') + hell, KOPF + mit + (nah ? hauptNah(hell) : hauptFern(hell))), welt = { uTag: o.tag, uM: o.m, uD: [o.co, o.si, 0, 0], uW: o.g, uSonne: o.sonne };
    let bilder, w2;
    if (nah) {
      M.weich('hroh', 'hfein', pw, ph, Math.max(1.6, 18 / mpp, o.punkt * .8), true); M.weich('hroh', 'hgrob', pw, ph, Math.min(38, Math.max(5, 115 / mpp, o.punkt * 1.2)), true); M.weich('flaechen', 'dichte', qw, qh, Math.min(10, Math.max(1, 190 / mpp / 4)));
      bilder = { uH: 'hgrob', uFein: 'hfein', uA: 'flaechen', uB: 'linien', uW2: 'dichte', ...(hell ? {} : { uL: 'licht' }) }; w2 = { ...welt, uVoll: [pw, ph], uVers: o.vers, uF: o.f, uEx: o.werte.steil / mpp, uHoch: [o.werte.h0, o.werte.h1] };
    } else { 
      // je näher, desto rauer das Gelände: stärker glätten und flacher beleuchten, die Lichter einzelner Städte nicht überstrahlen lassen
      const n = Math.max(0, o.zoom - 3.4), z = o.zoom - n * .55; M.weich('hroh', 'hgrob', pw, ph, Math.max(.8 + n * .55, o.punkt > 1.5 ? o.punkt * .75 : 0), true); bilder = { uH: 'hgrob', uA: 'flaechen', uL: 'licht' }; w2 = { ...welt, uHart: n, uEx: .55 * Math.max(.9, 2.6 - o.zoom * .12) * 2 ** (z - 3.2) / (hell ? 1 : .9) };
    }
    if (!hell) { for (const n of ['g1', 'g2']) M.textur(n, qw, qh, null, true); M.lauf(p, 'schein', qw, qh, { ...bilder, uG1: 'g1', uG2: 'g2' }, { ...w2, uAus: 1 }); M.weich('schein', 'g1', qw, qh, (nah ? 7 : 5) * o.f / 4); M.weich('schein', 'g2', qw, qh, (nah ? 26 : 16) * o.f / 4); }
    M.lauf(p, null, pw, ph, hell ? bilder : { ...bilder, uG1: 'g1', uG2: 'g2' }, { ...w2, uAus: 0 });
  }
  _namen(k, orte, nah){                                  // Orte stehen schon in den Kartendaten
    const nimm = (s, art) => { for (const e of k.querySourceFeatures('o', { sourceLayer: s })) { const p = e.properties, a = art(p); if (!a || e.geometry.type !== 'Point') continue; const n = s === 'place' ? p['name:de'] || p['name:latin'] || p.name : p.iata; if (!n) continue; const [lo, la] = e.geometry.coordinates, key = n + '|' + Math.round(lo * 5) + '|' + Math.round(la * 5); if (!orte.has(key)) orte.set(key, { n, x: mx(lo), y: my(la), art: a, rang: (a === 'flughafen' ? -50 : a === 'city' ? 0 : a === 'town' ? 100 : 200) + (p.rank || 20) }); } };
    nimm('place', p => p.class === 'city' ? 'city' : nah && p.class === 'town' ? 'town' : nah && ['suburb', 'village'].includes(p.class) ? 'viertel' : null); if (nah) nimm('aerodrome_label', p => p.iata && 'flughafen');
  }
}
export const boden = new Boden();
