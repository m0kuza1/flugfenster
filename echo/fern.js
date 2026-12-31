// Einen Flug weltweit verfolgen: Rechnen und Strecke zeichnen. Der Boden wird je Flug einmal als Bild gerechnet und
// schräg in den Raum gelegt (das macht der Browser), die Strecke liegt als Bogen darüber. So bleibt es auch auf dem Echo leicht.
import { boden, mx, my } from './grund.js';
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

const linie = (a, b, n = 72) => Array.from({ length: n + 1 }, (_, i) => punkt(a, b, i / n));
// Längengrade fortlaufend machen, damit Strecken über die Datumsgrenze nicht quer über die Karte springen
function fortlaufend(ps, start){ let v = start; return ps.map(p => { let x = mx(p.lon); if (v != null) x += Math.round(v - x); v = x; return { x, y: my(p.lat) }; }); }

const LUECKE = 1080000;                                  // so lange ohne Messpunkt: dort ist der Weg nur vermutet. Geradeaus meldet OpenSky nur alle 15 Minuten
const SCHRITTE = [5, 10, 15, 30, 60, 120, 180, 360];     // Minuten zwischen zwei Uhrzeiten an der Spur
const uhrzeit = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const mitteVon = ps => { const m = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length }; return { ...m, w: ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0 }; };

const NAHE = 512 * 2 ** 3.8, TIEFE = 1500, mischen = (a, b, t) => a + (b - a) * t;      // Abstand der Kamera
const FARBE = {
  dunkel: { von: [120, 128, 240], bis: [255, 200, 70], rest: 'rgba(214,218,255,.85)', kern: 'rgba(255,255,255,.65)', schatten: 'rgba(0,0,0,', ring: '190,196,255', punkt: '#fff', schild: '#CDD0FB', schildtext: '#171A28', licht: '#FFE2A8', ort: '#D5D8F4', hof: 'rgba(12,14,30,.75)', lot: 'rgba(255,214,120,.55)', fleck: 'rgba(255,205,90,.4)', schein: '255,205,90,.5', flieger: '#FFC52E', matt: '#A0A4C0', rand: '#14172A', zeit: '#B4B9FA' },
  hell: { von: [98, 105, 214], bis: [240, 150, 20], rest: 'rgba(62,69,168,.75)', kern: 'rgba(255,255,255,.7)', schatten: 'rgba(60,66,150,', ring: '62,69,168', punkt: '#23263B', schild: '#23263B', schildtext: '#fff', licht: '#5B5E78', ort: '#4A4D68', hof: 'rgba(240,241,252,.85)', lot: 'rgba(60,66,150,.5)', fleck: 'rgba(60,66,150,.3)', schein: '245,170,30,.35', flieger: '#F0A314', matt: '#8A8DA6', rand: '#fff', zeit: '#3E45A8' } };

// Der Boden liegt um kipp Grad geneigt vor der Kamera. Zwei Lagen Bild: unten die ganze Strecke, darüber der scharfe Ausschnitt,
// sobald man herangeht. grund = Blick auf die ganze Strecke, frei = selbst gewählter Blick, sicht = was gerade gilt
export class Weltkarte {
  constructor(el, form, beiFrei){
    this.el = el; this.form = form; this.beiFrei = beiFrei || (() => {}); this.lauf = 0; this.key = ''; this.laut = new Map(); this.orte = [];
    el.innerHTML = '<div class="fboden"></div><div class="fdunst"></div><canvas class="fweg"></canvas><canvas class="fnamen"></canvas>'; [this.unten, , this.weg, this.namen] = el.children;
  }
  leeren(){ this.ruh(); this.lauf++; this.key = ''; this.grund = this.sicht = this.jetzt = null; this.orte = []; this.laut.clear(); this._tausche('bild', null); this._leer(); }
  _leer(){ for (const c of [this.weg, this.namen]) c.width = c.width; this.gemalt = ''; }
  // m: {W, H, u, dunkel, rahmen: [links, oben, rechts, unten], kipp, bogen, spur, zeiten, sperre(x, y, frei), zielOben}
  async zeige(f, s, m){
    const o = s.r && s.r.origin, z = s.r && s.r.destination, spur = m.spur && m.spur.length > 1 ? m.spur : null, flug = f.hex + f.nr;
    if (this.flug !== flug) { this.leeren(); this.flug = flug; }
    const vor = this.ort; this.ort = s.ort; this.jetzt = [f, s, m]; this.co = Math.cos(rad(m.kipp)); this.si = Math.sin(rad(m.kipp));
    // Alle halbe Stunde neu, damit die Grenze zwischen Tag und Nacht mitwandert
    const key = [flug, o ? o.icao + z.icao : Math.round(s.ort.lat / 6) + '|' + Math.round(s.ort.lon / 6), m.W, m.H, m.rahmen.map(Math.round), m.dunkel, spur ? spur[0][0] : '', Math.floor(Date.now() / 1800000)].join('_');
    if (key !== this.key) {
      this.key = key; const lauf = ++this.lauf; this.grund = this._einpassen(this._weg(f, s, m), m); if (!this.frei) this.sicht = this.grund; this._zeichne();
      const lebt = () => lauf === this.lauf;
      try {
        // Beim ersten Mal kommt schnell eine gröbere Fassung, die scharfe wird danach eingeblendet
        for (const grob of this.bild || this.grund.g > NAHE ? [false] : [true, false]) { const t = await this._textur(this.grund, m, .05, () => lebt() && (grob || !this.bild || !this.frei), grob); if (!lebt()) return; if (!t) break; this._tausche('bild', t); this._zeichne(); }      // wer schon hineinzoomt, bekommt zuerst seinen Ausschnitt
        if (this.frei) this._fein(true);
      }
      catch (e) { console.warn('Weltkarte', e); setTimeout(() => { if (lebt()) this.key = ''; }, 30000); }
      return;
    }
    if (this.frei && this.folgt && !this.hand && vor && (vor.lat !== s.ort.lat || vor.lon !== s.ort.lon)) {      // herangezoomt fährt die Karte mit dem Flieger mit
      const dx = mx(s.ort.lon) - mx(vor.lon); this._gleite({ ...this.frei, cx: this.frei.cx + dx - Math.round(dx), cy: this.frei.cy + my(s.ort.lat) - my(vor.lat) }, 900, () => this._fein());
    }
    this._zeichne();
  }
  // ----- Kamera -----
  _pr(v, p, z = 0){ const { W, H } = this.jetzt[2], x = (p.x - v.cx) * v.g, y = (p.y - v.cy) * v.g, k = TIEFE / (TIEFE - y * this.si - z * this.co); return [W / 2 + v.ox + x * k, H / 2 + v.oy + (y * this.co - z * this.si) * k]; }
  _boden(v, X, Y){ const { W, H } = this.jetzt[2], q = (Y - H / 2 - v.oy) / TIEFE, y = q * TIEFE / (this.co + q * this.si); return [(X - W / 2 - v.ox) * (TIEFE - y * this.si) / TIEFE, y]; }      // Stelle am Boden in Pixeln ab der Mitte
  _hoch(f){ const { bogen } = this.jetzt[2]; return this.wegW && this.wegW.rest.length ? bogen * Math.sin(Math.PI * Math.max(0, Math.min(1, f))) ** .8 : 0; }
  _einpassen(w, m){                                      // ganze Strecke samt Bogen in den freien Rahmen
    const ps = [...w.hin.flatMap(t => t.ps), w.ort, ...w.rest], xs = ps.map(p => p.x), ys = ps.map(p => p.y), [x0, y0, x1, y1] = m.rahmen, max = 512 * 2 ** (w.rest.length || ps.length > 2 ? 8 : 5.5);
    const v = { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2, g: 512, ox: 0, oy: 0 }, box = () => { const q = ps.map(p => this._pr(v, p, this._hoch(p.f))); return [Math.min(...q.map(a => a[0])), Math.min(...q.map(a => a[1])), Math.max(...q.map(a => a[0])), Math.max(...q.map(a => a[1]))]; };
    for (let i = 0; i < 50; i++) { const b = box(), k = Math.min((x1 - x0) / Math.max(1, b[2] - b[0]), (y1 - y0) / Math.max(1, b[3] - b[1])); v.g = Math.max(500, Math.min(max, v.g * k ** .7)); const d = box(); v.ox += (x0 + x1) / 2 - (d[0] + d[2]) / 2; v.oy += (y0 + y1) / 2 - (d[1] + d[3]) / 2; }
    return v;
  }
  // ----- Bodenbild -----
  _flaeche(v, m, mehr){                                  // was vom Boden zu sehen ist, in Kartenmaßen
    const { W, H } = m, a = [[-W * mehr, 0], [W * (1 + mehr), 0], [-W * mehr, H * (1 + mehr)], [W * (1 + mehr), H * (1 + mehr)]].map(([x, y]) => this._boden(v, x, y)), xs = a.map(p => p[0] / v.g + v.cx), ys = a.map(p => p[1] / v.g + v.cy);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }
  async _textur(v, m, mehr, lebt, grob){
    const b = this._flaeche(v, m, mehr), fein = (window.devicePixelRatio || 1) > 1.4, q = Math.min(fein ? 1.7 : grob ? 1 : 1.15, (fein ? 3400 : 2048) / ((b.x1 - b.x0) * v.g), (fein ? 2600 : 1536) / ((b.y1 - b.y0) * v.g)), g = v.g * q, luft = 100 / g;
    const oben = b.y0 < luft, unten = b.y1 > 1 - luft; b.y0 = Math.max(luft, b.y0); b.y1 = Math.min(1 - luft, b.y1); const w = Math.round((b.x1 - b.x0) * g), h = Math.round((b.y1 - b.y0) * g);
    const r = await boden.male({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, g, w, h, f: Math.max(.5, Math.round(q * m.u * 4) / 4), hell: !m.dunkel, lebt, grob: !!grob || v.g > NAHE }); if (!r) return null;
    // Wo die Weltkarte zu Ende ist, läuft sie weich aus statt mit einer Kante
    const x = r.bild.getContext('2d'); x.globalCompositeOperation = 'destination-out'; for (const [an, a, e] of [[oben, 0, h * .16], [unten, h, h * .84]]) if (an) { const l = x.createLinearGradient(0, a, 0, e); l.addColorStop(0, '#000'); l.addColorStop(.35, 'rgba(0,0,0,.6)'); l.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = l; x.fillRect(0, Math.min(a, e), w, h * .16); } x.globalCompositeOperation = 'source-over';
    return Object.assign(r.bild, { _b: b, _g: v.g, _orte: r.orte, _grob: !!grob && v.g <= NAHE });
  }
  _tausche(n, neu){                                      // neues Bild weich einblenden, altes danach freigeben
    const alt = this[n]; this[n] = neu; const weg = () => { if (alt) { alt.remove(); alt.width = alt.height = 1; } };
    if (!neu) weg(); else { n === 'bild' && this.fein ? this.fein.before(neu) : this.unten.append(neu); this._lege(); neu.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' }).onfinish = weg; }
    const orte = new Map(); for (const t of [this.fein, this.bild]) if (t) for (const o of t._orte) { const k = o.n + Math.round(o.x * 400) + '|' + Math.round(o.y * 400); if (!orte.has(k)) orte.set(k, o); } this.orte = [...orte.values()].sort((a, b) => a.rang - b.rang); this.gemalt = '';
  }
  _lege(){                                               // Bodenbilder unter die gerade gültige Kamera legen
    const v = this.sicht; if (!v) return; const { W, H, kipp } = this.jetzt[2];
    for (const c of this.unten.children) { const b = c._b, s = (b.x1 - b.x0) * v.g / c.width, d = b.x0 - v.cx, mitte = (b.x0 + b.x1) / 2 - v.cx; c.style.transform = `translate(${(W / 2 + v.ox).toFixed(2)}px,${(H / 2 + v.oy).toFixed(2)}px) perspective(${TIEFE}px) rotateX(${kipp}deg) translate(${((d - Math.round(mitte)) * v.g).toFixed(2)}px,${((b.y0 - v.cy) * v.g).toFixed(2)}px) scale(${s.toFixed(6)})`; }
  }
  // ----- Zoomen und Schieben -----
  _halt(v){ return { ...this.grund, cx: v.cx, cy: Math.max(.04, Math.min(.96, v.cy)), g: Math.max(this.grund.g * .6, Math.min(512 * 2 ** 12.5, v.g)) }; }
  _setze(v){ const neu = !this.frei; this.frei = this.sicht = this._halt(v); if (neu) this.beiFrei(true); this._zeichne(); }
  greif(ps){ if (!this.sicht || !this.grund) return; cancelAnimationFrame(this.fahrt); const p = mitteVon(ps), v = this.sicht, [x, y] = this._boden(v, p.x, p.y); this.hand = { g: v.g, w: p.w, px: x / v.g + v.cx, py: y / v.g + v.cy, spur: this.hand ? this.hand.spur : [] }; }
  _halte(h, X, Y, g){ const [x, y] = this._boden(this.sicht, X, Y); this._setze({ cx: h.px - x / g, cy: h.py - y / g, g }); }      // die gegriffene Stelle bleibt unter dem Finger
  zieh(ps){
    if (!this.hand) return; this.ps = ps; if (this.malt) return;
    this.malt = requestAnimationFrame(() => { this.malt = 0; const h = this.hand; if (!h || !this.sicht) return; const p = mitteVon(this.ps); this._halte(h, p.x, p.y, this._halt({ ...this.sicht, g: p.w && h.w ? h.g * p.w / h.w : h.g }).g); h.spur.push({ t: performance.now(), ...this.sicht }); if (h.spur.length > 6) h.spur.shift(); });
  }
  los(){
    const h = this.hand; this.hand = null; if (!h || !this.frei) return;
    const a = h.spur[0], b = h.spur[h.spur.length - 1], v = this.sicht; if (v.g < this.grund.g * 1.04 && a && Math.abs(Math.log(v.g / this.grund.g)) > .001) return this.zurueck();      // ganz rausgezogen: wieder die ganze Strecke
    this._merkeFolgen();
    if (a && b && b.t - a.t > 8 && performance.now() - b.t < 80) { const f = 160 / (b.t - a.t); this._gleite({ cx: v.cx + (b.cx - a.cx) * f, cy: v.cy + (b.cy - a.cy) * f, g: v.g }, 450, () => { this._merkeFolgen(); this._fein(); }); } else this._fein();
  }
  _merkeFolgen(){ const v = this.sicht, { W, H } = this.jetzt[2], x = mx(this.ort.lon), [X, Y] = this._pr(v, { x: x + Math.round(v.cx - x), y: my(this.ort.lat) }); this.folgt = X > 0 && X < W && Y > 0 && Y < H; }
  rad(x, y, f){ if (!this.sicht || !this.grund) return; this.greif([{ x, y }]); const h = this.hand, g = this._halt({ ...this.sicht, g: this.sicht.g * f }).g; this.hand = null; if (f < 1 && g < this.grund.g * 1.04) return this.frei && this.zurueck(); this._halte(h, x, y, g); clearTimeout(this.radZ); this.radZ = setTimeout(() => { if (this.frei) { this._merkeFolgen(); this._fein(); } }, 220); }
  _gleite(ziel, ms, dann){
    cancelAnimationFrame(this.fahrt); const a = { ...this.sicht }, z = this._halt(ziel), t0 = performance.now();
    const n = t => { const k = Math.min(1, Math.max(0, (t - t0) / ms)), e = 1 - (1 - k) ** 3; if (!this.frei) return; this._setze({ cx: a.cx + (z.cx - a.cx) * e, cy: a.cy + (z.cy - a.cy) * e, g: a.g * (z.g / a.g) ** e }); if (k < 1) this.fahrt = requestAnimationFrame(n); else dann(); };
    this.fahrt = requestAnimationFrame(n);
  }
  zurueck(){ if (this.frei) this._gleite(this.grund, 420, () => this.ruh()); }
  ruh(){                                                 // zurück auf die ganze Strecke, Speicher freigeben
    cancelAnimationFrame(this.fahrt); clearTimeout(this.radZ); this.hand = null; this.feinLauf = (this.feinLauf || 0) + 1; const war = this.frei; this.frei = null; if (this.fein) this._tausche('fein', null); if (war && this.bild && this.bild._grob) this.key = '';      // scharfe Gesamtkarte nachholen
    if (this.grund) { this.sicht = this.grund; if (war && this.jetzt) this._zeichne(); } if (war) this.beiFrei(false);
  }
  async _fein(immer){                                    // scharfen Ausschnitt nachreichen, wenn der vorhandene nicht mehr passt
    if (!this.frei) return; const v = { ...this.sicht }, m = this.jetzt[2], passt = t => { if (!t) return false; const b = t._b, f = this._flaeche(v, m, 0), d = Math.round((b.x0 + b.x1) / 2 - v.cx), k = v.g / t._g; return f.x0 + d >= b.x0 && f.x1 + d <= b.x1 && f.y0 >= b.y0 - 1e-9 && f.y1 <= b.y1 + 1e-9 && k < 1.25 && k > .6; };
    if (!immer && (passt(this.fein) || passt(this.bild))) return; const lauf = this.feinLauf = (this.feinLauf || 0) + 1, lebt = () => lauf === this.feinLauf && !!this.frei;
    try { const t = await this._textur(v, m, .15, lebt, true); if (t && lebt()) { this._tausche('fein', t); this._zeichne(); } } catch (e) { console.warn('Ausschnitt', e); }
  }
  // Weg in Kartenmaßen, nur neu gerechnet, wenn der Flieger sich bewegt hat. f = wie weit auf der Strecke, von 0 bis 1
  _weg(f, s, m){
    const o = s.r && s.r.origin, z = s.r && s.r.destination, spur = m.spur && m.spur.length > 1 ? m.spur : null, key = [this.key, s.ort.lat, s.ort.lon, spur ? spur.length : 0].join(); if (this.wegK === key) return this.wegW; this.wegK = key;
    const x0 = mx(s.ort.lon), hin = [], zeiten = []; let ende = x0;
    if (spur) {
      // Rückwärts vom Flieger bis zum Start. Wo länger kein Empfänger mithörte, liegt nur die vermutete Linie
      const alle = [...spur, [Date.now(), s.ort.lat, s.ort.lon]], stueck = (a, b, luecke) => { const t = fortlaufend(luecke ? linie(b, a, 24) : [b, a], ende); ende = t[t.length - 1].x; const l = hin[hin.length - 1]; if (l && l.luecke === luecke) { t[0] = l.ps[l.ps.length - 1]; l.ps.push(...t.slice(1)); } else hin.push({ luecke, ps: t }); return t; };
      for (let i = alle.length - 1; i > 0; i--) { const [a, b] = [alle[i - 1], alle[i]], A = { lat: a[1], lon: a[2] }, B = { lat: b[1], lon: b[2] }, m = strecke(A, B), luecke = b[0] - a[0] > LUECKE && m > 60000 || m > 20000 && m / Math.max(1, (b[0] - a[0]) / 1000) > 500, t = stueck(A, B, luecke); if (!luecke) zeiten.push([a[0], t[t.length - 1], b[0], t[0]]); }
      const erst = { lat: spur[0][1], lon: spur[0][2] }; if (o && strecke(o, erst) > 5000) stueck({ lat: o.lat, lon: o.lon }, erst, strecke(o, erst) > 60000);
    } else if (o) hin.push({ luecke: false, ps: fortlaufend(linie(s.ort, o), x0) });
    const rest = z ? fortlaufend(linie(s.ort, z), x0) : [], ort = { x: x0, y: my(s.ort.lat) }; let l = 0, vor = ort; for (const p of hin.flatMap(t => t.ps)) { l += Math.hypot(p.x - vor.x, p.y - vor.y); p.l = l; vor = p; }
    let r = 0; vor = ort; for (const p of rest) { r += Math.hypot(p.x - vor.x, p.y - vor.y); p.l = r; vor = p; } const ganz = l + r || 1; for (const p of hin.flatMap(t => t.ps)) p.f = (l - p.l) / ganz; for (const p of rest) p.f = (l + p.l) / ganz; ort.f = l / ganz;
    return this.wegW = { x0, ort, hin, zeiten, rest, ganz };
  }
  // ----- Zeichnen -----
  // Nur zeichnen, was im Bild und vor der Kamera liegt. Herangezoomt wäre eine Strecke sonst Millionen Pixel lang und das Echo bliebe stehen.
  _bahn(ps, ab, flach){
    const v = this.sicht, { W, H } = this.jetzt[2], r = 200, aus = []; let vor = null, teil = null, lang = 0;
    const cam = p => { const z = flach ? 0 : this._hoch(p.f), y = (p.y - v.cy) * v.g; return [(p.x + ab - v.cx) * v.g, y * this.co - z * this.si, y * this.si + z * this.co]; }, bild = q => { const k = TIEFE / (TIEFE - q[2]); return [W / 2 + v.ox + q[0] * k, H / 2 + v.oy + q[1] * k]; }, nah = TIEFE * .8;
    for (const p of ps) {
      const q = cam(p); if (!vor) { vor = q; continue; } let a = vor, b = q; vor = q; if (a[2] > nah && b[2] > nah) { teil = null; continue; }
      const kappe = (i, o) => { const t = (nah - o[2]) / (i[2] - o[2]); return [mischen(o[0], i[0], t), mischen(o[1], i[1], t), nah]; }; if (a[2] > nah) { a = kappe(a, b); teil = null; } const schnitt = b[2] > nah; if (schnitt) b = kappe(b, a);
      const A = bild(a), Bb = bild(b), dx = Bb[0] - A[0], dy = Bb[1] - A[1], l = Math.hypot(dx, dy); let t0 = 0, t1 = 1; for (const [d, von, bis] of [[dx, -r - A[0], W + r - A[0]], [dy, -r - A[1], H + r - A[1]]]) { if (!d) { if (von > 0 || bis < 0) t1 = -1; } else { const [m, n] = d > 0 ? [von / d, bis / d] : [bis / d, von / d]; t0 = Math.max(t0, m); t1 = Math.min(t1, n); } }
      if (t0 <= t1) { const z = t => [A[0] + dx * t, A[1] + dy * t]; if (!teil || t0 > 0) { teil = { ab: lang + l * t0, ps: [z(t0)] }; aus.push(teil); } teil.ps.push(z(t1)); if (t1 < 1 || schnitt) teil = null; } else teil = null; lang += l;
    }
    return aus;
  }
  _zeichne(){
    if (!this.jetzt || !this.sicht) return; this._lege(); const [f, s, m] = this.jetzt, v = this.sicht, w = this._weg(f, s, m);
    const neu = [this.key, this.wegK, v.cx * v.g | 0, v.cy * v.g | 0, v.g.toFixed(1), Math.round(s.kurs), s.art, !!this.frei, this.orte.length, Math.floor(Date.now() / 60000)].join(); if (neu === this.gemalt && !this.unruhig) return; this.gemalt = neu;      // nur neu zeichnen, wenn sich wirklich etwas bewegt
    const S = Math.min(2, devicePixelRatio || 1); for (const c of [this.weg, this.namen]) { if (c.width !== Math.round(m.W * S) || c.height !== Math.round(m.H * S)) { c.width = Math.round(m.W * S); c.height = Math.round(m.H * S); } const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(S, 0, 0, S, 0, 0); }
    this._maleWeg(this.weg.getContext('2d'), f, s, m, w); this._maleNamen(this.namen.getContext('2d'), s, m, w);
    if (this.unruhig && !this.wach) this.wach = requestAnimationFrame(() => { this.wach = 0; this._zeichne(); });
  }
  _maleWeg(g, f, s, m, w){
    const v = this.sicht, u = m.u, F = FARBE[m.dunkel ? 'dunkel' : 'hell'], ab = Math.round(v.cx - w.x0), xy = p => this._pr(v, { x: p.x + ab, y: p.y }, this._hoch(p.f)), zug = t => { g.beginPath(); for (const { ps } of t) ps.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); };
    const [fx, fy] = xy(w.ort), hoch = this._hoch(w.ort.f) > 2; g.lineCap = g.lineJoin = 'round';
    if (w.rest.length) for (const [b, a] of [[9, .14], [4, .24]]) { g.lineWidth = b * u; g.strokeStyle = F.schatten + a + ')'; for (const ps of [...w.hin.map(t => t.ps), w.rest]) { zug(this._bahn(ps, ab, true)); g.stroke(); } }      // Schatten am Boden
    if (w.rest.length) { g.lineWidth = 3.6 * u; g.strokeStyle = F.rest; const p = [.1 * u, 9 * u]; g.setLineDash(p); for (const t of this._bahn(w.rest, ab)) { g.lineDashOffset = t.ab % (p[0] + p[1]); zug([t]); g.stroke(); } g.setLineDash([]); }
    // Geflogen: von Violett zu Gold, zum Flieger hin heller
    const letztes = w.hin[w.hin.length - 1], [sx, sy] = letztes ? (() => { const b = w.hin.flatMap(t => this._bahn(t.ps, ab)), t = b[b.length - 1]; return t ? t.ps[t.ps.length - 1] : [fx - 1, fy]; })() : [fx - 1, fy], verlauf = (a, gleich) => { const l = g.createLinearGradient(sx, sy, fx + .01, fy); for (let i = 0; i <= 8; i++) { const t = i / 8, k = t ** 1.6; l.addColorStop(t, `rgba(${[0, 1, 2].map(j => Math.round(mischen(F.von[j], F.bis[j], k)))},${(a * (gleich ? 1 : .35 + .65 * t)).toFixed(3)})`); } return l; };
    const teile = w.hin.map(t => ({ luecke: t.luecke, b: this._bahn(t.ps, ab) }));
    for (const [b, a] of [[34, .05], [25, .07], [17, .11], [11, .2]]) { g.lineWidth = b * u; g.strokeStyle = verlauf(a); for (const t of teile) if (!t.luecke) { zug(t.b); g.stroke(); } }
    for (const t of teile) { g.lineWidth = (t.luecke ? 5 : 6.5) * u; g.strokeStyle = verlauf(t.luecke ? .5 : 1, true); zug(t.b); g.stroke(); if (!t.luecke) { g.lineWidth = 2 * u; g.strokeStyle = F.kern; g.stroke(); } }
    // Flieger mit Lot zum Boden. Er zeigt dorthin, wohin er wirklich fliegt, der Bogen gibt nur die Neigung dazu
    if (fx < -200 || fx > m.W + 200 || fy < -200 || fy > m.H + 200) return;
    if (hoch) { const [bx, by] = this._pr(v, { x: w.ort.x + ab, y: w.ort.y }); g.setLineDash([2 * u, 5 * u]); g.lineWidth = 1.6 * u; g.strokeStyle = F.lot; g.beginPath(); g.moveTo(fx, fy); g.lineTo(bx, by); g.stroke(); g.setLineDash([]); g.beginPath(); g.ellipse(bx, by, 9 * u, 4.5 * u, 0, 0, 7); g.fillStyle = F.fleck; g.fill(); }
    const d = 24 / v.g, k = rad(s.kurs || 0), [nx, ny] = this._pr(v, { x: w.ort.x + ab + Math.sin(k) * d, y: w.ort.y - Math.cos(k) * d }, this._hoch(w.ort.f + d / w.ganz)), live = s.art === 'live', sch = g.createRadialGradient(fx, fy, 0, fx, fy, 70 * u);
    if (live) { sch.addColorStop(0, `rgba(${F.schein})`); sch.addColorStop(1, 'rgba(255,205,90,0)'); g.fillStyle = sch; g.beginPath(); g.arc(fx, fy, 70 * u, 0, 7); g.fill(); }
    const { d: umriss, fein } = this.form(f.typ), form = this.umriss === umriss ? this.p2 : (this.umriss = umriss, this.p2 = new Path2D(umriss)); g.save(); g.translate(fx, fy); g.rotate(Math.atan2(ny - fy, nx - fx) + Math.PI / 2); g.scale(3.1 * u, 3.1 * u);
    g.lineWidth = 1.3; g.strokeStyle = F.rand; g.stroke(form); g.fillStyle = live ? F.flieger : F.matt; g.fill(form); if (fein) { g.lineWidth = .42; g.globalAlpha = .55; g.stroke(new Path2D(fein)); } g.restore();
  }
  _maleNamen(g, s, m, w){
    const v = this.sicht, u = m.u, { W, H } = m, F = FARBE[m.dunkel ? 'dunkel' : 'hell'], ab = Math.round(v.cx - w.x0), xy = (p, flach) => this._pr(v, { x: p.x + ab, y: p.y }, flach ? 0 : this._hoch(p.f)), drin = (x, y) => x > -80 && y > -80 && x < W + 80 && y < H + 80, vorn = p => (p.y - v.cy) * v.g * this.si < TIEFE * .8;
    const [fx, fy] = xy(w.ort), belegt = [[fx - 62 * u, fy - 52 * u, fx + 62 * u, fy + 80 * u]], frei = q => !belegt.some(k => k[0] < q[2] && k[2] > q[0] && k[1] < q[3] && k[3] > q[1]), o = s.r && s.r.origin, z = s.r && s.r.destination, schrift = (n, d) => { g.font = `${d} ${n * u}px Muc,Barlow,sans-serif`; };
    // Start und Ziel
    const ende = (a, p, oben) => {
      if (!p || !vorn(p)) return; const [x, y] = xy(p, true); if (!drin(x, y)) return; for (const [r, al] of [[22, .27], [14, .5]]) { g.beginPath(); g.ellipse(x, y, r * u, r * u * Math.max(.45, this.co), 0, 0, 7); g.strokeStyle = `rgba(${F.ring},${al})`; g.lineWidth = 2 * u; g.stroke(); } g.beginPath(); g.ellipse(x, y, 7 * u, 7 * u * Math.max(.6, this.co), 0, 0, 7); g.fillStyle = F.punkt; g.fill();
      if (Math.hypot(x - fx, y - fy) < 70 * u) oben = fy > y; const t = a.iata || a.icao || ''; schrift(23, 600); const b = g.measureText(t).width + 28 * u, h = y + (oben ? -58 : 22) * u; g.fillStyle = F.schild; g.beginPath(); rund(g, x - b / 2, h, b, 36 * u, 18 * u); g.fill(); g.fillStyle = F.schildtext; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, h + 19 * u); belegt.push([x - b / 2 - 8 * u, Math.min(h, y - 24 * u) - 6 * u, x + b / 2 + 8 * u, Math.max(h + 36 * u, y + 24 * u) + 6 * u]);
    };
    if (o) { const l = w.hin[w.hin.length - 1]; ende(o, l && l.ps[l.ps.length - 1], true); } if (z) ende(z, w.rest[w.rest.length - 1], m.zielOben);
    for (const ps of [...w.hin.map(t => t.ps), w.rest]) for (const t of this._bahn(ps, ab)) for (let i = 1; i < t.ps.length; i++) { const [a, b] = [t.ps[i - 1], t.ps[i]], n = Math.min(200, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (24 * u))); for (let j = 0; j < n; j++) { const x = mischen(a[0], b[0], j / n), y = mischen(a[1], b[1], j / n); belegt.push([x - 9 * u, y - 9 * u, x + 9 * u, y + 9 * u]); } }
    if (m.zeiten || this.frei) this._zeiten(g, w, xy, u, belegt, drin, F, schrift);
    // Städte weich ein- und ausblenden, große zuerst
    const soll = new Set(), sperre = (x, y) => m.sperre && m.sperre(x, y, !!this.frei), max = this.frei ? 40 : 22; schrift(17, 500); g.textAlign = 'left'; g.textBaseline = 'middle'; const lage = new Map();
    for (const p of this.orte) { if (!vorn(p)) continue; const dreh = Math.round(v.cx - p.x), [x, y] = this._pr(v, { x: p.x + dreh, y: p.y }); if (x < 20 * u || y < 30 * u || x > W || y > H - 20 * u) continue; const b = g.measureText(p.n).width, id = p.n + p.x.toFixed(4); lage.set(id, [p.n, x, y]); if (soll.size >= max || x + b > W - 24 * u || sperre(x, y) || sperre(x + b + 9 * u, y)) continue; const q = [x - 8 * u, y - 13 * u, x + b + 14 * u, y + 13 * u]; if (!frei(q)) continue; belegt.push([q[0] - 22 * u, q[1] - 9 * u, q[2] + 22 * u, q[3] + 9 * u]); soll.add(id); }
    this.unruhig = false; for (const id of new Set([...soll, ...this.laut.keys()])) { const an = soll.has(id), alt = this.laut.get(id) || 0, a = Math.max(0, Math.min(1, alt + (an ? .12 : -.2))), l = lage.get(id); if (a <= 0 || !l) { this.laut.delete(id); continue; } this.laut.set(id, a); if (a !== (an ? 1 : 0)) this.unruhig = true; const [n, x, y] = l; g.globalAlpha = a; g.beginPath(); g.arc(x, y, 2.8 * u, 0, 7); g.fillStyle = F.licht; g.fill(); g.lineWidth = 4 * u; g.lineJoin = 'round'; g.strokeStyle = F.hof; g.strokeText(n, x + 9 * u, y + u); g.fillStyle = F.ort; g.fillText(n, x + 9 * u, y + u); } g.globalAlpha = 1;
  }
  _zeiten(g, w, xy, u, belegt, drin, F, schrift){        // wann er wo war, in deiner Zeit
    const vorn = p => (p.y - this.sicht.cy) * this.sicht.g * this.si < TIEFE * .8, da = w.zeiten.filter(e => vorn(e[1]) && vorn(e[3])); if (da.length < 2) return; let px = 0, min = 0; for (const [t0, a, t1, b] of da) { const [p, q] = [xy(a), xy(b)]; px += Math.hypot(p[0] - q[0], p[1] - q[1]); min += (t1 - t0) / 60000; }
    const schritt = SCHRITTE.find(n => n * px / Math.max(1, min) > 125 * u); if (!schritt) return; const orte = [], ms = schritt * 60000, zone = new Date().getTimezoneOffset() * 60000; schrift(20, 600); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const [t0, a, t1, b] of da) for (let t = Math.ceil((t0 - zone) / ms) * ms + zone; t < t1; t += ms) {
      const k = (t - t0) / (t1 - t0), [x, y] = xy({ x: mischen(a.x, b.x, k), y: mischen(a.y, b.y, k), f: mischen(a.f, b.f, k) }); if (!drin(x, y)) continue;
      const [ax, ay] = xy(a), [bx, by] = xy(b), l = Math.hypot(bx - ax, by - ay) || 1; let nx = -(by - ay) / l, ny = (bx - ax) / l; if (ny > 0) { nx = -nx; ny = -ny; } const tx = x + nx * 42 * u, ty = y + ny * 28 * u, q = [tx - 32 * u, ty - 12 * u, tx + 32 * u, ty + 12 * u]; if (belegt.slice(0, 3).some(k => k[0] < q[2] && k[2] > q[0] && k[1] < q[3] && k[3] > q[1]) || orte.some(k => Math.hypot(k[0] - x, k[1] - y) < 90 * u)) continue; orte.push([x, y]);
      g.beginPath(); g.arc(x, y, 5.5 * u, 0, 7); g.fillStyle = F.hof; g.fill(); g.lineWidth = 3 * u; g.strokeStyle = F.zeit; g.stroke(); const n = uhrzeit(t); g.lineWidth = 5 * u; g.strokeStyle = F.hof; g.strokeText(n, tx, ty); g.fillStyle = F.ort; g.fillText(n, tx, ty); belegt.push(q);
    }
  }
}
// Abgerundetes Schild, auch für ältere Browser
function rund(g, x, y, w, h, r){ g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
