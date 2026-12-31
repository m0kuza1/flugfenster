// Einen Flug weltweit verfolgen: Rechnen und Strecke zeichnen. Die Weltkarte wird je Flug einmal als Bild
// gerechnet, danach bewegt sich nur noch der Flieger. So bleibt es auch auf dem Echo leicht.
import { stil, ladeMapLibre, gezeichnet, speicherFrei } from './karte.js';
import { strecke, kurs, besteRoute } from './strecke.js';
const rad = d => d * Math.PI / 180, grad = r => r * 180 / Math.PI;

export function punkt(a, b, f){                          // Punkt auf der kürzesten Strecke, f von 0 bis 1
  const d = strecke(a, b) / 6371000; if (d < 1e-6) return { lat: a.lat, lon: a.lon };
  const [la1, lo1, la2, lo2] = [a.lat, a.lon, b.lat, b.lon].map(rad), A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2), y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
  return { lat: grad(Math.atan2(A * Math.sin(la1) + B * Math.sin(la2), Math.hypot(x, y))), lon: grad(Math.atan2(y, x)) };
}
// Nach dem Aufsetzen melden viele Flieger noch 10 bis 30 Sekunden "in der Luft". Im Anflug sinkt aber jeder stetig:
// Wer kurz vor dem Ziel langsam und tief ist und kaum noch sinkt, rollt schon auf der Bahn. 300 m Spielraum, weil die gemeldete Höhe je nach Luftdruck daneben liegt
export const aufBahn = (l, rest, weg, ziel) => rest < 5000 && weg > rest && l.gs < 90 && l.h < (ziel.hoehe || 0) + 300 && l.vs > -1.6 && l.vs < 2.5;
const STILL = 90000;                                     // so lange ohne Signal, dann wird geschätzt
export function stand(f, t = Date.now()){
  const l = f.letzte, r = (l.boden ? null : besteRoute(f.route, l, f.gut)) || f.gut || null, z = r && r.destination, still = t - l.zeit > STILL;
  if (r) f.gut = r;                                      // einmal erkannt, bleibt die Strecke auch beim Kurven vor der Landung
  let ort = { lat: l.lat, lon: l.lon }, k = l.kurs, art = 'live';
  if (l.boden || z && aufBahn(l, strecke(ort, z), strecke(r.origin, ort), z)) art = z && strecke(ort, z) < 15000 ? 'gelandet' : 'boden';
  else if (still) {
    art = 'verloren';
    if (z) {
      const rest = strecke(ort, z), weit = l.gs * (t - l.zeit) / 1000;
      if (weit >= rest || (l.h < 3000 && rest < 80000 && t - l.zeit > 300000)) { art = 'gelandet'; ort = { lat: z.lat, lon: z.lon }; }
      else if (l.gs > 60) { art = 'geschaetzt'; ort = punkt(ort, z, weit / rest); k = kurs(ort, z); }
    }
  }
  const o = r && r.origin, rest = z ? strecke(ort, z) : null, weg = o ? strecke(o, ort) : null;
  const min = rest == null || art === 'gelandet' || art === 'boden' ? null : l.gs > 30 ? rest / l.gs / 60 + (l.h > 5000 ? 10 : 2) : null;
  return { ort, kurs: k, art, r, rest, weg, min, h: l.h, gs: l.gs, vs: l.vs, seit: Math.round((t - l.zeit) / 60000), anteil: weg == null ? 0 : art === 'gelandet' ? 1 : Math.max(0, Math.min(1, weg / Math.max(1, weg + rest))) };
}

const mx = lon => (lon + 180) / 360, my = lat => .5 - Math.log(Math.tan(Math.PI / 4 + rad(Math.max(-85, Math.min(85, lat))) / 2)) / (2 * Math.PI);
const linie = (a, b, n = 72) => Array.from({ length: n + 1 }, (_, i) => punkt(a, b, i / n));
// Längengrade fortlaufend machen, damit Strecken über die Datumsgrenze nicht quer über die Karte springen
function fortlaufend(ps, start){ let v = start; return ps.map(p => { let x = mx(p.lon); if (v != null) x += Math.round(v - x); v = x; return { x, y: my(p.lat) }; }); }

// Nur zeichnen, was im Bild liegt. Herangezoomt wäre eine Strecke sonst Millionen Pixel lang und das Echo bliebe stehen.
function pfad(ps, xy, W, H){
  const r = 200, teile = []; let vor = null, offen = false, lang = 0, erst = null;
  ps.forEach((p, i) => {
    const q = xy(p); if (!vor) { vor = q; return; } const dx = q[0] - vor[0], dy = q[1] - vor[1], l = Math.hypot(dx, dy); if (l < 1.5 && i < ps.length - 1) return;
    let a = 0, b = 1; for (const [d, von, bis] of [[dx, -r - vor[0], W + r - vor[0]], [dy, -r - vor[1], H + r - vor[1]]]) { if (!d) { if (von > 0 || bis < 0) b = -1; } else { const [m, n] = d > 0 ? [von / d, bis / d] : [bis / d, von / d]; a = Math.max(a, m); b = Math.min(b, n); } }
    if (a <= b) { const z = t => (vor[0] + dx * t).toFixed(1) + ' ' + (vor[1] + dy * t).toFixed(1); if (!offen || a > 0) { teile.push('M' + z(a)); if (erst == null) erst = lang + l * a; } teile.push('L' + z(b)); offen = b >= 1; } else offen = false;
    lang += l; vor = q;
  });
  return { d: teile.join(''), start: erst || 0 };
}
const LUECKE = 1080000;                                  // so lange ohne Messpunkt: dort ist der Weg nur vermutet. Geradeaus meldet OpenSky nur alle 15 Minuten
const SCHRITTE = [5, 10, 15, 30, 60, 120, 180, 360];     // Minuten zwischen zwei Uhrzeiten an der Spur
const uhrzeit = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const mitteVon = ps => { const m = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length }; return { ...m, w: ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0 }; };

// Zwei Lagen Bild: unten die ganze Strecke, darüber der scharfe Ausschnitt, sobald man herangeht.
// grund = Blick auf die ganze Strecke, frei = selbst gewählter Blick, sicht = was gerade gilt
export class Weltkarte {
  constructor(el, form, beiFrei){ this.el = el; this.form = form; this.beiFrei = beiFrei || (() => {}); this.bild = null; this.lauf = 0; this.key = ''; el.innerHTML = '<svg></svg>'; this.svg = el.querySelector('svg'); speicherFrei.add(() => this._gibFrei()); }
  _gibFrei(){ clearTimeout(this.freiZ); if (this.rechnet) return; if (this.karte) { this.karte.weg(); this.karte = null; } }      // das fertige Bild bleibt stehen
  leeren(){ this.ruh(); this.lauf++; this.key = ''; this.grund = this.sicht = null; if (this.bild) { URL.revokeObjectURL(this.bild.src); this.bild.remove(); this.bild = null; } this.svg.innerHTML = ''; }
  async zeige(f, s, m){                                  // m: {W, H, u, dunkel, links, oben, rechts, unten, spur, namen, zeiten}
    const o = s.r && s.r.origin, z = s.r && s.r.destination, spur = m.spur && m.spur.length > 1 ? m.spur : null, flug = f.hex + f.nr;
    if (this.flug !== flug) { this.ruh(); this.flug = flug; }
    const vor = this.ort; this.ort = s.ort; this.jetzt = [f, s, m];
    const key = [f.hex, f.nr, o ? o.icao + z.icao : Math.round(s.ort.lat / 6) + '|' + Math.round(s.ort.lon / 6), m.W, m.H, m.dunkel, spur ? spur[0][0] : ''].join('_');
    if (key !== this.key) {
      const wechsel = this.key.split('_')[0] !== f.hex; this.key = key; const lauf = ++this.lauf; if (wechsel) { this.svg.innerHTML = ''; if (this.bild) this.bild.style.opacity = 0; }
      const hin = spur ? spur.map(p => ({ lat: p[1], lon: p[2] })) : [], ps = fortlaufend(o ? [...(spur ? [o, ...hin, s.ort] : linie(o, s.ort)), ...linie(s.ort, z)] : [...hin, s.ort]), xs = ps.map(p => p.x), ys = ps.map(p => p.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), bw = m.W - m.links - m.rechts, bh = m.H - m.oben - m.unten;
      const zoom = Math.max(.6, Math.min(7.5, o || spur ? Math.log2(Math.min(bw / Math.max(1e-6, x1 - x0), bh / Math.max(1e-6, y1 - y0)) / 512) : 5)), g = 512 * 2 ** zoom;
      const cx = (x0 + x1) / 2 - (m.links + bw / 2 - m.W / 2) / g, cy = (y0 + y1) / 2 - (m.oben + bh / 2 - m.H / 2) / g;
      try { await this._rechne(cx, cy, zoom, m, lauf); } catch (e) { console.warn('Weltkarte', e); if (lauf === this.lauf) { this.grund = { cx, cy, g }; setTimeout(() => { if (lauf === this.lauf) this.key = ''; }, 60000); } }
      if (lauf !== this.lauf) return; if (!this.frei) this.sicht = this.grund; else this._fein();
    } else if (this.frei && this.folgt && !this.hand && vor && (vor.lat !== s.ort.lat || vor.lon !== s.ort.lon)) {      // herangezoomt fährt die Karte mit dem Flieger mit
      const dx = mx(s.ort.lon) - mx(vor.lon); this._gleite({ ...this.frei, cx: this.frei.cx + dx - Math.round(dx), cy: this.frei.cy + my(s.ort.lat) - my(vor.lat) }, 900, () => this._fein());
    }
    if (this.sicht) this._zeichne();
  }
  _stil(m, nah){                                         // von weitem nur Länder und große Städte, nah alles
    const f = m.u * .8, st = stil(f, m.dunkel), L = id => st.layers.find(l => l.id === id), stadt = L('city'), auto = L('auto'), bahn = L('bahn');
    stadt.layout = { ...stadt.layout, 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 2, 19 * f, 6, 24 * f, 11, 32 * f], 'text-padding': (nah ? 18 : 34) * f }; auto.minzoom = 7; bahn.minzoom = 9;
    auto.paint = { ...auto.paint, 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.2 * f, 14, 11 * f] };
    st.layers = st.layers.filter(l => nah ? l.id !== 'stadt' : ['bg', 'gruen', 'wasser', 'grenze', ...(m.namen ? ['city'] : [])].includes(l.id));
    if (m.namen || nah) st.layers.splice(st.layers.findIndex(l => l.id === 'city'), 0, { ...stadt, id: 'land', maxzoom: 5.5, filter: ['all', ['==', ['get', 'class'], 'country'], ['<=', ['get', 'rank'], nah ? 6 : 3]], layout: { ...stadt.layout, 'text-size': 19 * f, 'text-letter-spacing': .12, 'text-transform': 'uppercase', 'text-padding': 10 * f }, paint: { ...stadt.paint, 'text-opacity': .62 } });
    return st;
  }
  _karte(v, m, nah){
    const box = document.createElement('div'); box.style.cssText = `position:fixed;left:-9999px;top:0;width:${m.W}px;height:${m.H}px`; document.body.append(box);
    const karte = new window.maplibregl.Map({ container: box, style: this._stil(m, nah), ...this._blick(v), interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: Math.min(2, devicePixelRatio || 1), preserveDrawingBuffer: true, maxTileCacheSize: 40 });
    karte.weg = () => { karte.remove(); box.remove(); }; return karte;
  }
  _blick(v){ return { center: [v.cx * 360 - 180, grad(2 * Math.atan(Math.exp((.5 - v.cy) * 2 * Math.PI)) - Math.PI / 2)], zoom: Math.log2(v.g / 512) }; }
  // Am Kartenrand schiebt MapLibre die Mitte zurück. Deshalb zählt die echte Mitte, nicht die gewünschte.
  _echt(karte, v){ const c = karte.getCenter(); return { cx: mx(c.lng) + Math.round(v.cx - mx(c.lng)), cy: my(c.lat), g: 512 * 2 ** karte.getZoom() }; }
  async _rechne(cx, cy, zoom, m, lauf){
    await ladeMapLibre(); if (lauf !== this.lauf) return; const v = { cx, cy, g: 512 * 2 ** zoom }, karte = this._karte(v, m, false);
    try {
      await gezeichnet(karte, 60000);
      const echt = this._echt(karte, v), blob = await new Promise(ok => karte.getCanvas().toBlob(ok, 'image/png')); if (lauf !== this.lauf) return;
      const b = new Image(); b.src = URL.createObjectURL(blob); await b.decode(); if (lauf !== this.lauf) return URL.revokeObjectURL(b.src);
      this.grund = echt; if (this.bild) { URL.revokeObjectURL(this.bild.src); this.bild.remove(); } this.bild = b; this.el.prepend(b);
    } finally { karte.weg(); }
  }
  // ----- Zoomen und Schieben -----
  _halt(v){ const { W, H } = this.jetzt[2], g = Math.max(H, this.grund.g * .5, Math.min(512 * 2 ** 12.5, v.g)), r = H / 2 / g; return { cx: v.cx, cy: Math.max(r, Math.min(1 - r, v.cy)), g }; }
  _setze(v){ const neu = !this.frei; this.frei = this.sicht = this._halt(v); if (neu) this.beiFrei(true); this._zeichne(); }
  greif(ps){ if (!this.sicht || !this.grund) return; cancelAnimationFrame(this.fahrt); const p = mitteVon(ps), v = this.sicht, { W, H } = this.jetzt[2]; this.hand = { g: v.g, w: p.w, px: (p.x - W / 2) / v.g + v.cx, py: (p.y - H / 2) / v.g + v.cy, spur: this.hand ? this.hand.spur : [] }; }
  zieh(ps){
    if (!this.hand) return; this.ps = ps; if (this.malt) return;
    this.malt = requestAnimationFrame(() => { this.malt = 0; const h = this.hand; if (!h) return; const p = mitteVon(this.ps), { W, H } = this.jetzt[2], g = this._halt({ ...this.sicht, g: p.w && h.w ? h.g * p.w / h.w : h.g }).g;
      this._setze({ cx: h.px - (p.x - W / 2) / g, cy: h.py - (p.y - H / 2) / g, g }); h.spur.push({ t: performance.now(), ...this.sicht }); if (h.spur.length > 6) h.spur.shift(); });
  }
  los(){
    const h = this.hand; this.hand = null; if (!h || !this.frei) return;
    const a = h.spur[0], b = h.spur[h.spur.length - 1], v = this.sicht; if (v.g < this.grund.g * 1.04 && a && Math.abs(Math.log(v.g / this.grund.g)) > .001) return this.zurueck();      // ganz rausgezogen: wieder die ganze Strecke
    this._merkeFolgen();
    if (a && b && b.t - a.t > 8 && performance.now() - b.t < 80) { const f = 160 / (b.t - a.t); this._gleite({ cx: v.cx + (b.cx - a.cx) * f, cy: v.cy + (b.cy - a.cy) * f, g: v.g }, 450, () => { this._merkeFolgen(); this._fein(); }); } else this._fein();
  }
  _merkeFolgen(){ const v = this.sicht, { W, H } = this.jetzt[2], x = mx(this.ort.lon), dx = (x + Math.round(v.cx - x) - v.cx) * v.g, dy = (my(this.ort.lat) - v.cy) * v.g; this.folgt = Math.abs(dx) < W / 2 && Math.abs(dy) < H / 2; }
  rad(x, y, f){ if (!this.sicht || !this.grund) return; this.greif([{ x, y }]); const h = this.hand, { W, H } = this.jetzt[2], g = this._halt({ ...this.sicht, g: this.sicht.g * f }).g; this.hand = null; if (f < 1 && g < this.grund.g * 1.04) return this.frei && this.zurueck(); this._setze({ cx: h.px - (x - W / 2) / g, cy: h.py - (y - H / 2) / g, g }); clearTimeout(this.radZ); this.radZ = setTimeout(() => { if (this.frei) { this._merkeFolgen(); this._fein(); } }, 220); }
  _gleite(ziel, ms, dann){
    cancelAnimationFrame(this.fahrt); const a = { ...this.sicht }, z = this._halt(ziel), t0 = performance.now();
    const n = t => { const k = Math.min(1, Math.max(0, (t - t0) / ms)), e = 1 - (1 - k) ** 3; if (!this.frei) return; this._setze({ cx: a.cx + (z.cx - a.cx) * e, cy: a.cy + (z.cy - a.cy) * e, g: a.g * (z.g / a.g) ** e }); if (k < 1) this.fahrt = requestAnimationFrame(n); else dann(); };
    this.fahrt = requestAnimationFrame(n);
  }
  zurueck(){ if (this.frei) this._gleite(this.grund, 420, () => this.ruh()); }
  ruh(){                                                 // zurück auf die ganze Strecke, Speicher freigeben
    cancelAnimationFrame(this.fahrt); clearTimeout(this.radZ); this.hand = null; const war = this.frei; this.frei = null; if (this.abbruch) this.abbruch(); if (this.karte) { this.karte.weg(); this.karte = null; } if (this.fein) { this.fein.remove(); this.fein = null; }
    if (this.grund) { this.sicht = this.grund; if (war && this.jetzt) this._zeichne(); } if (war) this.beiFrei(false);
  }
  async _fein(){                                         // scharfen Ausschnitt nachreichen, die Karte dafür bleibt noch 45 Sekunden im Speicher
    if (this.rechnet) { this.nochmal = true; return; } this.rechnet = true;
    try {
      await ladeMapLibre(); if (!this.frei) return; const v = { ...this.sicht }, m = this.jetzt[2], art = [m.W, m.H, m.dunkel].join();
      if (this.karte && this.karte.art !== art) { this.karte.weg(); this.karte = null; }
      if (this.karte) this.karte.jumpTo(this._blick(v)); else { this.karte = this._karte(v, m, true); this.karte.art = art; }
      const karte = this.karte; await Promise.race([gezeichnet(karte, 25000), new Promise((ok, nein) => { this.abbruch = () => nein(null); })]);
      this.abbruch = null; if (!this.frei || karte !== this.karte) return;
      const q = karte.getCanvas(), c = document.createElement('canvas'); c.width = q.width; c.height = q.height; c.getContext('2d').drawImage(q, 0, 0); c._v = this._echt(karte, v);
      const alt = this.fein; this.fein = c; this.svg.before(c); this._lege(); c.animate([{ opacity: 0 }, { opacity: 1 }], 220).onfinish = () => alt && alt.remove();
    } catch (e) { if (e) { console.warn('Ausschnitt', e); if (this.karte) { this.karte.weg(); this.karte = null; } } } finally { this.abbruch = null; this.rechnet = false; clearTimeout(this.freiZ); this.freiZ = setTimeout(() => this._gibFrei(), 45000); if (this.nochmal) { this.nochmal = false; if (this.frei) this._fein(); } }
  }
  _lege(){                                               // Bilder an den gerade gültigen Blick anpassen
    const v = this.sicht, { W, H } = this.jetzt[2];
    this.el.querySelectorAll('canvas,img').forEach(e => { const b = e === this.bild ? this.grund : e._v; if (!b) return; const s = v.g / b.g, d = b.cx - v.cx; e.style.transform = b === v ? '' : `translate(${((d - Math.round(d)) * v.g + W / 2 - W / 2 * s).toFixed(1)}px,${((b.cy - v.cy) * v.g + H / 2 - H / 2 * s).toFixed(1)}px) scale(${s.toFixed(5)})`; });
  }
  _zeichne(){ if (!this.jetzt || !this.sicht) return; this._lege(); this._male(...this.jetzt); }
  // Weg in Kartenmaßen, nur neu gerechnet, wenn der Flieger sich bewegt hat
  _weg(f, s, m){
    const o = s.r && s.r.origin, z = s.r && s.r.destination, spur = m.spur && m.spur.length > 1 ? m.spur : null, key = [this.key, s.ort.lat, s.ort.lon, spur ? spur.length : 0].join(); if (this.wegK === key) return this.wegW; this.wegK = key;
    const x0 = mx(s.ort.lon), hin = [], zeiten = []; let ps = [{ x: x0, y: my(s.ort.lat) }], ende = x0;
    if (spur) {
      // Rückwärts vom Flieger bis zum Start. Wo länger kein Empfänger mithörte, liegt nur die vermutete Linie
      const alle = [...spur, [Date.now(), s.ort.lat, s.ort.lon]], stueck = (a, b, luecke) => { const t = fortlaufend(luecke ? linie(b, a, 24) : [b, a], ende); ende = t[t.length - 1].x; const l = hin[hin.length - 1]; if (l && l.luecke === luecke) l.ps.push(...t.slice(1)); else hin.push({ luecke, ps: t }); return t; };
      for (let i = alle.length - 1; i > 0; i--) { const [a, b] = [alle[i - 1], alle[i]], A = { lat: a[1], lon: a[2] }, B = { lat: b[1], lon: b[2] }, m = strecke(A, B), luecke = b[0] - a[0] > LUECKE && m > 60000 || m > 20000 && m / Math.max(1, (b[0] - a[0]) / 1000) > 500, t = stueck(A, B, luecke); if (!luecke) zeiten.push([a[0], t[1], b[0], t[0]]); }
      const erst = { lat: spur[0][1], lon: spur[0][2] }; if (o && strecke(o, erst) > 5000) stueck({ lat: o.lat, lon: o.lon }, erst, strecke(o, erst) > 60000);
    } else if (o) hin.push({ luecke: false, ps: fortlaufend(linie(s.ort, o), x0) });
    return this.wegW = { x0, ort: ps[0], hin, zeiten, rest: z ? fortlaufend(linie(s.ort, z), x0) : [] };
  }
  _male(f, s, m){
    const v = this.sicht, u = m.u, w = this._weg(f, s, m), { W, H } = m, ab = Math.round(v.cx - w.x0), xy = p => [(p.x + ab - v.cx) * v.g + W / 2, (p.y - v.cy) * v.g + H / 2];
    const o = s.r && s.r.origin, z = s.r && s.r.destination, [fx, fy] = xy(w.ort), neu = [this.key, this.wegK === this.gemaltW ? '' : 'neu', v.cx * v.g | 0, v.cy * v.g | 0, v.g.toFixed(1), fx.toFixed(0), fy.toFixed(0), Math.round(s.kurs), s.art].join();
    if (neu === this.gemalt && this.svg.firstChild) return; this.gemalt = neu; this.gemaltW = this.wegK;      // nur neu zeichnen, wenn sich wirklich etwas bewegt
    const belegt = [[fx, fy, 62 * u]], drin = (x, y) => x > -80 && y > -80 && x < W + 80 && y < H + 80;
    const ziel = (a, p, n) => { const [x, y] = xy(p); if (!drin(x, y)) return ''; const t = a.iata || a.icao || '', b = (t.length * 17 + 26) * u, hoch = (y > fy ? 1 : -1) * (Math.hypot(x - fx, y - fy) < 60 * u ? 66 : 40) * u; belegt.push([x, y, 40 * u], [x, y + hoch, 58 * u]);      // dem Flieger ausweichen
      return `<circle cx="${x}" cy="${y}" r="${9 * u}" class="fpunkt"/><g transform="translate(${x} ${y + hoch})"><rect x="${-b / 2}" y="${-18 * u}" width="${b}" height="${36 * u}" rx="${18 * u}" class="fschild"/><text y="${8 * u}" font-size="${23 * u}" data-n="${n}"></text></g>`; };
    const orte = o ? ziel(o, w.hin[w.hin.length - 1].ps.slice(-1)[0], 0) + ziel(z, w.rest[w.rest.length - 1], 1) : '', rest = o && pfad(w.rest, xy, W, H);
    const strich = (d, kl, b, mehr = '') => d ? `<path d="${d}" class="${kl}" stroke-width="${b * u}"${mehr}/>` : '', hin = w.hin.map(t => ({ ...t, d: pfad(t.ps, xy, W, H).d }));
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.svg.innerHTML = (rest ? strich(rest.d, 'frest', 6, ` stroke-dasharray="${.1 * u} ${12 * u}" stroke-dashoffset="${(rest.start % (12.1 * u)).toFixed(1)}"`) : '')
      + hin.map(t => t.luecke ? strich(t.d, 'fhin fluecke', 5) : strich(t.d, 'fhin fschein', 18)).join('') + hin.map(t => t.luecke ? '' : strich(t.d, 'fhin', 7)).join('')
      + orte + (m.zeiten || this.frei ? this._zeiten(w, xy, u, belegt, drin) : '')
      + `<g transform="translate(${fx.toFixed(1)} ${fy.toFixed(1)}) rotate(${Math.round(s.kurs)}) scale(${(2.9 * u).toFixed(3)})" class="fflieger${s.art === 'live' ? '' : ' matt'}"><path d="${this.form(f.typ)}"/></g>`;
    this.svg.querySelectorAll('text[data-n]').forEach(t => { const a = [o, z][t.dataset.n]; t.textContent = a.iata || a.icao || ''; });      // fremde Daten nie als HTML
  }
  _zeiten(w, xy, u, belegt, drin){                       // wann er wo war, in deiner Zeit
    if (w.zeiten.length < 2) return ''; let px = 0, min = 0; for (const [t0, a, t1, b] of w.zeiten) { const [p, q] = [xy(a), xy(b)]; px += Math.hypot(p[0] - q[0], p[1] - q[1]); min += (t1 - t0) / 60000; }
    const schritt = SCHRITTE.find(n => n * px / Math.max(1, min) > 125 * u); if (!schritt) return ''; const ms = schritt * 60000, zone = new Date().getTimezoneOffset() * 60000; let aus = '';
    for (const [t0, a, t1, b] of w.zeiten) for (let t = Math.ceil((t0 - zone) / ms) * ms + zone; t < t1; t += ms) {
      const k = (t - t0) / (t1 - t0), [x, y] = xy({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); if (!drin(x, y) || belegt.some(q => Math.hypot(q[0] - x, q[1] - y) < q[2] + 14 * u)) continue; belegt.push([x, y, 60 * u]);
      const [ax, ay] = xy(a), [bx, by] = xy(b), l = Math.hypot(bx - ax, by - ay) || 1; let nx = -(by - ay) / l, ny = (bx - ax) / l; if (ny > 0) { nx = -nx; ny = -ny; }
      aus += `<g class="fzeit"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${5.5 * u}"/><text x="${(x + nx * 42 * u).toFixed(1)}" y="${(y + ny * 28 * u + 7 * u).toFixed(1)}" font-size="${20 * u}">${uhrzeit(t)}</text></g>`;
    }
    return aus;
  }
}
