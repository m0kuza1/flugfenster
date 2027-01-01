import { tastatur } from './tastatur.js';
import { Federn, Insel, AUF, ZU, jetzt, spieleBilder, blendeEin, blendeAus, zeigInhalt } from './feder.js';
import { STUFEN, GLAS, kante, karten, unscharf } from './karte.js';
import { form } from './formen.js';
import { Weltkarte, stand, aufBahn } from './fern.js';
import { besteRoute } from './strecke.js';
import { Gross } from './gross.js';
import { Musik } from './musik.js';

const $ = id => document.getElementById(id), rad = d => d * Math.PI / 180;
const q = new URLSearchParams(location.search), DEMO = q.has('demo');
const FT = .3048, KN = .514444, HOERBAR = 60, HOER_KM = 2.6, HOER_H = 2600, HOLEN = 2000, MAX_FLIEGER = 24, MAX_BODEN = 20;
const POST = { method: 'POST', headers: { 'X-Flugfenster': '1' } };
let S = { lat: 50.9413, lon: 6.9583, alt: 10, rad: 20, ort: 'Köln', modus: 'auto', ansicht: 'karte', blick: 0 };          // Startwert: Kölner Dom

// ---------- Maße: alles in u, 800 u = Bildschirmhöhe ----------
let W, H, u;
function messen(){ W = innerWidth; H = innerHeight; u = Math.min(H / 800, W / 1180); document.documentElement.style.setProperty('--u', u + 'px'); }
messen();

// ---------- Geometrie ----------
function abstand(la1, lo1, la2, lo2){
  const p1 = rad(la1), p2 = rad(la2), dl = rad(lo2 - lo1), a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return { d: 12742000 * Math.asin(Math.min(1, Math.sqrt(a))), b: (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * 180 / Math.PI + 360) % 360 };
}
const merc = la => Math.log(Math.tan(Math.PI / 4 + rad(la) / 2));
// Ebene in Metern um den Standort, deckungsgleich mit den Kartenbildern: oben liegt die Blickrichtung (0 = Norden), x nach rechts, y nach unten
const dreh = (x, y, g) => { const c = Math.cos(rad(g)), s = Math.sin(rad(g)); return { x: x * c + y * s, y: y * c - x * s }; };
const ebene = (la, lo) => dreh(rad(lo - S.lon) * 6378137 * Math.cos(rad(S.lat)), (merc(S.lat) - merc(la)) * 6378137 * Math.cos(rad(S.lat)), S.blick);
const erdort = e => { const n = dreh(e.x, e.y, -S.blick); return { lat: S.lat - n.y / 111320, lon: S.lon + n.x / (111320 * Math.cos(rad(S.lat))) }; };

// ---------- Flugzeuge ----------
const flieger = new Map(), routen = new Map();
let schau = null;                                          // läuft gerade die Vorschau? { i, st, daten, teile }
const wo = (p, t) => { const s = Math.min(p.boden ? 9 : 60, (t - p.t0) / 1000), e = Math.exp(-Math.max(0, t - p.tk) / 500); return { x: p.x + p.vx * s + p.ex * e, y: p.y + p.vy * s + p.ey * e }; };
function nimm(liste){
  const t = jetzt(), da = new Set();
  for (const a of liste) {
    if (a.lat == null) continue;
    // Am Boden zählt nur, was rollt oder eben noch gerollt ist: sonst liegen am Flughafen hundert geparkte Flieger übereinander. Kategorie C sind Fahrzeuge
    const boden = a.alt_baro === 'ground', alter = flieger.get(a.hex), rollt = boden && (a.gs || 0) >= 3 ? t : alter ? alter.rollt || (boden ? t : 0) : 0;
    if (boden && (!a.t || /^(GRND|SERV|TWR)/.test(a.t) || /^C/.test(a.category || '') || t - rollt > 180000)) continue;
    const alt = boden ? (S.alt || 0) / FT : typeof a.alt_geom === 'number' ? a.alt_geom : a.alt_baro; if (typeof alt !== 'number') continue;
    da.add(a.hex);
    const e = ebene(a.lat, a.lon), gs = (boden && (a.gs || 0) < 3 ? 0 : a.gs || 0) * KN, kurs = (boden ? a.true_heading ?? a.track : a.track) ?? (alter ? alter.kurs : 0), k = rad((a.track ?? kurs) - S.blick), neu = !flieger.has(a.hex);
    const p = flieger.get(a.hex) || { hex: a.hex }, vorher = neu ? null : wo(p, t);
    Object.assign(p, { x: e.x, y: e.y, vx: gs * Math.sin(k), vy: -gs * Math.cos(k), t0: t - (a.seen_pos || 0) * 1000, tk: t, ex: 0, ey: 0, gesehen: t,
      gs, gs0: gs, boden, rollt, kurs, h0: alt * FT, vs: boden ? 0 : (a.geom_rate || a.baro_rate || 0) * FT / 60, cs: (a.flight || '').trim(), reg: a.r || '', typ: a.t || '', desc: a.desc || '', ownOp: a.ownOp || '', year: a.year || '', kat: a.category || '' });
    if (vorher) { const n = wo(p, t); p.ex = vorher.x - n.x; p.ey = vorher.y - n.y; }       // Korrektur gleitet, statt zu springen
    flieger.set(a.hex, p);
    if (p.cs.length > 2 && !routen.has(p.cs)) { routen.set(p.cs, undefined); schlange.push(p.cs); }
  }
  for (const [h, p] of flieger) if (!da.has(h) && t - p.gesehen > 40000) { if (p.el) p.el.remove(); flieger.delete(h); }
  if (routen.size > 800) for (const k of [...routen.keys()].slice(0, 400)) if (![...flieger.values()].some(p => p.cs === k)) routen.delete(k);
  pumpe();
}
const schlange = []; let laufend = 0;
function pumpe(){
  while (laufend < 3 && schlange.length) {
    const cs = schlange.shift(); laufend++;
    (DEMO && DEMOROUTEN[cs] ? Promise.resolve(DEMOROUTEN[cs]) : fetch('/api/route?cs=' + encodeURIComponent(cs)).then(r => { if (!r.ok) throw 0; return r.json(); }))
      .then(j => routen.set(cs, j.found ? j : null)).catch(() => setTimeout(() => routen.delete(cs), 60000)).finally(() => { laufend--; pumpe(); });
  }
}
function lage(p, t = jetzt()){
  const pos = wo(p, t), h = Math.max(0, p.h0 + p.vs * Math.min(45, (t - p.t0) / 1000)), d = Math.hypot(pos.x, pos.y);
  const km = Math.hypot(d, h - S.alt) / 1000;
  const db = 74 + (p.vs > 2.5 && h < 3500 ? 7 : 0) + (/A4|A5/.test(p.kat) ? 3 : 0) - 20 * Math.log10(Math.max(.15, km)) - 2 * km;
  return { ...pos, h, d, db, laut: !p.boden && db >= HOERBAR && km <= HOER_KM && h <= HOER_H, b: (Math.atan2(pos.x, -pos.y) * 180 / Math.PI + S.blick + 360) % 360 };
}

// ---------- Texte ----------
const z0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 }), z1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const km = d => (d < 10000 ? z1.format(d / 1000) : z0.format(d / 1000)) + ' km';
const RICHT = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
const DEUTSCH = { Cologne: 'Köln', Munich: 'München', Vienna: 'Wien', Zurich: 'Zürich', Geneva: 'Genf', Milan: 'Mailand', Rome: 'Rom', Venice: 'Venedig', Naples: 'Neapel', Lisbon: 'Lissabon', Prague: 'Prag', Warsaw: 'Warschau', Copenhagen: 'Kopenhagen', Brussels: 'Brüssel', Athens: 'Athen', Bucharest: 'Bukarest', Belgrade: 'Belgrad', Moscow: 'Moskau', Nuremberg: 'Nürnberg', Dusseldorf: 'Düsseldorf', 'Frankfurt am Main': 'Frankfurt', 'Palma de Mallorca': 'Palma', Singapore: 'Singapur', Cairo: 'Kairo', Nice: 'Nizza', Thessaloniki: 'Thessaloniki', Seville: 'Sevilla', Florence: 'Florenz', 'Tel Aviv': 'Tel Aviv', Beijing: 'Peking', 'New York': 'New York', Luxembourg: 'Luxemburg', Strasbourg: 'Straßburg', Gothenburg: 'Göteborg', Krakow: 'Krakau', Antalya: 'Antalya' };
const TYP = { A19N: 'Airbus A319neo', A20N: 'Airbus A320neo', A21N: 'Airbus A321neo', A318: 'Airbus A318', A319: 'Airbus A319', A320: 'Airbus A320', A321: 'Airbus A321', A332: 'Airbus A330-200', A333: 'Airbus A330-300', A339: 'Airbus A330-900neo', A343: 'Airbus A340-300', A346: 'Airbus A340-600', A359: 'Airbus A350-900', A35K: 'Airbus A350-1000', A388: 'Airbus A380', A306: 'Airbus A300-600', B734: 'Boeing 737-400', B737: 'Boeing 737-700', B738: 'Boeing 737-800', B739: 'Boeing 737-900', B38M: 'Boeing 737 MAX 8', B744: 'Boeing 747-400', B748: 'Boeing 747-8', B752: 'Boeing 757-200', B763: 'Boeing 767-300', B772: 'Boeing 777-200', B77L: 'Boeing 777F', B77W: 'Boeing 777-300ER', B788: 'Boeing 787-8', B789: 'Boeing 787-9', B78X: 'Boeing 787-10', BCS1: 'Airbus A220-100', BCS3: 'Airbus A220-300', E170: 'Embraer 170', E75L: 'Embraer 175', E190: 'Embraer 190', E195: 'Embraer 195', E290: 'Embraer E190-E2', E295: 'Embraer E195-E2', CRJ9: 'Bombardier CRJ900', AT76: 'ATR 72-600', AT75: 'ATR 72-500', DH8D: 'Dash 8 Q400', MD11: 'McDonnell MD-11', C172: 'Cessna 172', EC35: 'Hubschrauber EC135' };
// Strecke nur zeigen, wenn sie zu Ort, Richtung und Höhe des Flugzeugs passt (strecke.js). Neu geprüft bei jedem Datenabruf.
function route(p){
  const roh = p && routen.get(p.cs); if (!roh) return null; if (schau) return roh;
  if (p.rzeit === p.tk && p.rroh === roh) return p.rgut;
  const e = wo(p, p.tk), ort = { ...erdort(e), h: p.h0, kurs: p.kurs };
  const gut = besteRoute(roh, ort, p.rroh === roh ? p.rgut : null); Object.assign(p, { rzeit: p.tk, rroh: roh, rgut: gut }); return gut;
}
// undefined heißt: noch keine Antwort
const ohneRoute = p => routen.has(p.cs) && routen.get(p.cs) === undefined ? 'Route wird gesucht' : 'Route unbekannt';
// Flugzeugtyp ausgeschrieben und kurz (A320, 737-800, CRJ900)
function formatDesc(s){
  if (!s) return '';
  return s.trim().replace(/\b([A-Z]{4,})\b/g, w => w[0] + w.slice(1).toLowerCase()).replace(/\bAirbus A-/i, 'Airbus A');
}
const typName = p => TYP[p.typ] || formatDesc(p.desc) || p.typ || '', typKurz = p => typName(p).replace(/^(Airbus|Boeing|Bombardier|Embraer|McDonnell|Hubschrauber|Airbus Helicopters) /i, '');
const LAGE_SVG = {
  start: '<path d="M5 23.5h26v2H5z"/><path d="M6.5 18.8l3.2-1.8 3.8 1.5 6.3-3.6-5.2-6.4 2.4-1.4 8.2 5.3 4.8-2.7c1.2-.7 2.6-.3 3.2.7.5.9.1 2.2-1 2.8l-19.5 11-5.6-2.4-1.5-1.5c-.5-.6-.2-1.2.9-1.5z"/>',
  reise: '<path d="M4 13.4l4.6-1 3.5 1.8 6.5-.2-3.3-7.6 2.7-.2 6.2 7.5 5.4-.1c1.3 0 2.4.8 2.4 1.8s-1.1 1.8-2.4 1.8l-5.4.1-6.2 7.5-2.7-.2 3.3-7.6-6.5-.2-3.5 1.8-4.6-1 1.5-2.1z"/>',
  landung: '<path d="M5 23.5h26v2H5z"/><path d="M6.2 7.8l2.2.8 1.6 3.7 6.8 2.5 1.8-8.1 2.6.9-1 9.5 5.3 1.9c1.3.5 2 1.7 1.6 2.8-.4 1-1.6 1.5-2.9 1l-19.6-7.2-.2-6.1.3-1.4c.2-.6.8-.6 1.5-.3z"/>'
};
const stadt = a => { let c = (a.city || a.name || '').trim(); c = c.includes(',') ? c.split(',').pop().trim() : c; return (DEUTSCH[c] || c).slice(0, 15); };
const code = a => a.iata || a.icao || '?';
function nummer(p){ const r = routen.get(p.cs), c = r && /^([A-Z]{2}|[A-Z][0-9]|[0-9][A-Z])[0-9]/.test(r.iata || '') ? r.iata : p.cs || p.reg || p.hex.toUpperCase(); return c.replace(/^([A-Z]{2,3}|[A-Z]\d|\d[A-Z])(\d+[A-Z]*)$/, '$1 $2'); }
function reise(p, l){
  const r = route(p); if (!r || r.origin.lat == null || r.destination.lat == null) return null;
  if (schau) { const ganz = abstand(r.origin.lat, r.origin.lon, r.destination.lat, r.destination.lon).d, anteil = schau.teile.get(p.cs) || 0, rest = ganz * (1 - anteil); return { rest, weg: ganz * anteil, min: rest > 300000 ? rest / 235 / 60 + 15 : rest / p.gs / 60 * 1.08, ganz, anteil }; }
  const { lat: la, lon: lo } = erdort(l);
  const rest = abstand(la, lo, r.destination.lat, r.destination.lon).d, weg = abstand(r.origin.lat, r.origin.lon, la, lo).d;
  const min = rest > 300000 ? rest / 235 / 60 + 15 : p.gs > 30 ? rest / p.gs / 60 * 1.08 : null;
  p.auf = !p.boden && (p.auf ? p.vs < 2.5 : aufBahn({ gs: p.gs, vs: p.vs, h: l.h }, rest, weg, r.destination));       // aufgesetzt, meldet aber noch Flug
  // Bricht der Funk beim Ausrollen ab, bremst er in Gedanken weiter, sonst bliebe das Tempo stehen
  if ((p.boden || p.auf) && weg > rest) p.gs = Math.max(Math.min(p.gs0, 8), p.gs0 - 1.7 * Math.max(0, (jetzt() - p.t0) / 1000 - 3));
  return { rest, weg, min, ganz: abstand(r.origin.lat, r.origin.lon, r.destination.lat, r.destination.lon).d, anteil: Math.max(0, Math.min(1, weg / Math.max(1, weg + rest))) };
}
const dauer = m => m < 60 ? `${Math.max(1, Math.round(m))} Min` : `${Math.floor(Math.round(m) / 60)} Std ${Math.round(m) % 60} Min`;
// Anfang oder Ende der Reise? Am Boden entscheidet, welcher Flughafen näher ist
function amBoden(p, w){
  const kn = p.gs / KN; if (!w) return kn > 45 ? 'Auf der Startbahn' : kn < 3 ? 'Wartet' : 'Rollt';
  return w.weg < w.rest ? kn > 45 ? 'Startet gerade' : kn < 3 ? 'Wartet auf den Start' : 'Rollt zum Start' : kn > 45 ? 'Gerade gelandet' : 'Rollt zum Gate';
}
// Rollt oder wartet am Boden. Wer schneller als 45 Knoten rollt, startet oder landet gerade und zählt mit
const parkt = p => p.boden && p.gs <= 45 * KN;
const hoehe = (p, l) => p.boden || p.auf ? 'Am Boden' : z0.format(Math.round(l.h / 10) * 10) + ' m';
function status(p, l, w){
  if (p.boden || p.auf) return amBoden(p, w);
  const auf = p.vs > 2.5, ab = p.vs < -2.5;
  if (!w) return auf ? 'Im Steigflug' : ab ? 'Im Sinkflug' : 'Im Reiseflug';
  if (l.h < 2500 && auf) return w.weg < 80000 ? 'Gerade gestartet' : 'Im Steigflug';
  if (l.h < 2500 && ab) return w.rest < 60000 ? w.min > 2 ? `Landet in ${dauer(w.min)}` : 'Landet gleich' : 'Im Sinkflug';
  return w.min == null ? `Noch ${km(w.rest)}` : w.min <= 2 ? 'Landet gleich' : `Landet in ${dauer(w.min)}`;
}
// Haltung für das große Flugzeug. Anflug = nah am Ziel und tief, bleibt es auch, wenn der Flieger kurz waagerecht fliegt. Abflug = gerade gestartet.
const ebenLos = (p, w) => !p.boden && !p.auf && Date.now() - (p.erde || 0) < 40000 && p.gs > 30 && p.vs > -1.5 && (w ? w.weg < w.rest : p.vs > 1);
function phase(p, l, w){
  // Nach dem Aufsetzen bleiben die Klappen draußen, bis er von der Bahn rollt
  if (p.boden) p.erde = Date.now();
  if (p.boden || p.auf) { p.anflug = false; return w && w.weg > w.rest && p.gs > 45 * KN ? 'ausrollen' : 'boden'; }
  // Gerade abgehoben, das Steigen kommt im Funk oft erst Sekunden später an
  if (ebenLos(p, w)) { p.anflug = false; return 'abflug'; }
  const nah = w ? w.rest < 22000 && l.h < 2500 : l.h < 1000 && p.vs < -2.5;
  // Fliegt er kurz vor dem Ziel ein Stück waagerecht, bleiben die Räder draußen
  if (nah && p.vs < 2.5 && (p.vs < -1.5 || p.anflug || w && w.rest < 16000 && w.weg > 40000)) { p.anflug = true; return 'anflug'; } p.anflug = false;
  if (p.vs > 2.5 && (w ? w.weg < 18000 && l.h < 2500 : l.h < 1800)) return 'abflug';
  return p.vs > 2.5 ? 'steigt' : p.vs < -2.5 ? 'sinkt' : 'reise';
}
const setze = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const ohneLogo = new Set();
function logo(el, p){
  const icao = /^[A-Z]{3}\d/.test(p.cs) ? p.cs.slice(0, 3) : '', kurz = icao ? nummer(p).split(' ')[0].slice(0, 3) : '', k = icao + kurz;
  if (el._k === k) return; el._k = k; el.style.backgroundImage = ''; el.textContent = kurz; if (!icao) el.style.backgroundImage = 'url(../astrotoo/icons/muc-departure.svg)';
  if (!icao || ohneLogo.has(icao)) return;
  const b = new Image(); b.onload = () => { if (el._k === k) { el.textContent = ''; el.style.backgroundImage = `url(${b.src})`; } }; b.onerror = () => ohneLogo.add(icao); b.src = '/api/logo?icao=' + icao;
}

// ---------- Karte und Kamera ----------
const welt = $('welt'), ich = $('ich'), stufen = new Map();
const kam = new Federn({ cx: 0, cy: 0, lk: Math.log(.03), fx: W / 2, fy: H / 2 });
let frei = 0, N = kante(W), kartenLauf = 0, kartenFehler = 0, kamEnde = 0;
const RUHE = [0, .1, .25, .5, .9, 1.6, 2.6, 15, 30];       // Zeitpunkte der Bewegung zwischen zwei Datenabrufen (s)
const bild = (c, p) => { const k = Math.exp(c.lk); return `translate(${((p.x - c.cx) * k + c.fx).toFixed(2)}px,${((p.y - c.cy) * k + c.fy).toFixed(2)}px)`; };
const bildStufe = (c, R, kl = N, ox = 0, oy = 0) => { const k = Math.exp(c.lk), s = k * 2000 * R / kl; return `translate(${((-R * 1000 - c.cx) * k + c.fx - ox).toFixed(2)}px,${((-R * 1000 - c.cy) * k + c.fy - oy).toFixed(2)}px) scale(${s.toFixed(5)})`; };
// Glasflächen: zeigen die unscharfe Kartenkopie genau an der Stelle, an der sie liegen
const glaeser = [$('dockglas'), document.createElement('div')].map(el => ({ el, x: 0, y: 0, b: new Map() }));
const [dockGlas, inselGlas] = glaeser; inselGlas.el.className = 'glas'; inselGlas.el.style.opacity = 0;
function legeGlas(g, r){ g.x = r.x; g.y = r.y; Object.assign(g.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', borderRadius: r.r + 'px' }); welt._steht = -1; zeigeWelt(); }
function stufenWahl(c){                                   // kleinste Stufe, die den ganzen Bildschirm füllt
  const k = Math.exp(c.lk), m = Math.max(Math.abs(c.cx - c.fx / k), Math.abs(c.cx + (W - c.fx) / k), Math.abs(c.cy - c.fy / k), Math.abs(c.cy + (H - c.fy) / k)) / 1000;
  const da = STUFEN.filter(R => stufen.has(R)); return da.find(R => R >= m) || da[da.length - 1];
}
function setzeSofort(el, tf){ if (el._a) { el._a.cancel(); el._a = null; } el.style.transform = tf; }
function zeigeWelt(sofort){
  const direkt = sofort || !!(geste && finger.size);
  const t0 = jetzt(), rest = direkt ? 0 : kamEnde - t0, an = stufenWahl(kam.ziel());
  for (const [R, el] of stufen) {
    const soll = R === an; clearTimeout(el._z);
    for (const g of glaeser) { const b = g.b.get(R); if (b) b.classList.toggle('an', soll); }
    if (soll) { el.style.display = 'block'; if (!el.classList.contains('an')) { el.offsetWidth; el.classList.add('an'); } }
    else if (el.classList.contains('an')) { const weg = () => { el.classList.remove('an'); el._z = setTimeout(() => el.style.display = 'none', 400); }; R < an ? weg() : el._z = setTimeout(weg, 450); }
  }
  if (direkt) {
    const c = kam.ziel();
    for (const [R, el] of stufen) if (el.style.display !== 'none') setzeSofort(el, bildStufe(c, R));
    for (const g of glaeser) for (const [R, b] of g.b) if (R === an) setzeSofort(b, bildStufe(c, R, GLAS, g.x, g.y));
    setzeSofort(ich, bild(c, { x: 0, y: 0 }));
    for (const p of flieger.values()) if (p.el) setzeSofort(p.el, bild(c, wo(p, t0)));
    welt._steht = -1;
    clearTimeout(welt._z);
    return;
  }
  // Kamera fährt: fein abgetastet. Kamera steht: nur die Flugzeuge gleiten weiter.
  const n = 44, zeiten = rest > 0 ? Array.from({ length: n + 1 }, (_, i) => rest * i / n) : RUHE.map(s => s * 1000);
  const ende = zeiten[zeiten.length - 1], cs = zeiten.map(t => rest > 0 ? kam.bei(t0 + t) : kam.ziel());
  if (rest > 0 || welt._steht !== kamEnde) {
    for (const [R, el] of stufen) if (el.style.display !== 'none') { el.style.transform = ''; spieleBilder(el, cs.map((c, i) => ({ transform: bildStufe(c, R), offset: zeiten[i] / ende })), t0, ende); }
    for (const g of glaeser) for (const [R, b] of g.b) if (R === an || rest > 0) { b.style.transform = ''; spieleBilder(b, cs.map((c, i) => ({ transform: bildStufe(c, R, GLAS, g.x, g.y), offset: zeiten[i] / ende })), t0, ende); }
    ich.style.transform = '';
    spieleBilder(ich, cs.map((c, i) => ({ transform: bild(c, { x: 0, y: 0 }), offset: zeiten[i] / ende })), t0, ende);
    if (rest <= 0) welt._steht = kamEnde;
  }
  for (const p of flieger.values()) if (p.el) { p.el.style.transform = ''; spieleBilder(p.el, cs.map((c, i) => ({ transform: bild(c, wo(p, t0 + zeiten[i])), offset: zeiten[i] / ende })), t0, ende); }
  clearTimeout(welt._z); if (rest > 0) welt._z = setTimeout(zeigeWelt, rest + 20);
}
function fahre(ziel, art = { resp: .85, damp: .9 }){ kam.nach(ziel, art); kamEnde = jetzt() + 1500; welt._steht = -1;
  // Erst die Antwort auf den Finger zeigen, dann Karte und Flieger durchrechnen: das dauert auf dem Echo eine Zehntelsekunde
  clearTimeout(welt._f); welt._f = setTimeout(() => { kamEnde = Math.max(kamEnde, jetzt() + 1400); zeigeWelt(); }, 34); }
const grenzen = () => ({ min: Math.log(Math.max(W, H) / 150000), max: Math.log(W / 7000) });
function ausschnitt(){                                    // Du und das Flugzeug im freien Teil des Bildschirms
  const breit = !['pille', 'ruhig'].includes(zustand), links = breit ? 620 * u : 0, oben = breit ? 30 * u : 110 * u, unten = 130 * u;
  const bw = W - links, bh = H - oben - unten, p = flieger.get(held), l = p ? lage(p, jetzt() + 6000) : null;
  if (istGross() && l) {                         // zwischen Kopfzeile und großem Flugzeug
    const eng = zustand === 'daten', frei = ohneBild && !eng, k = Math.min(620 * u / Math.max(1, Math.abs(l.x)), (eng ? 64 : frei ? 230 : 150) * u / Math.max(1, Math.abs(l.y)));
    const lk = Math.max(grenzen().min + (eng ? .15 : 0), Math.min(Math.log(W / 24000), Math.log(k))), dy = l.y / 2 * Math.exp(lk);
    // bei allen Daten ist nur der Streifen über dem Rumpf frei, dort muss der gelbe Flieger liegen
    return { cx: l.x / 2, cy: l.y / 2, lk, fx: W / 2, fy: frei ? 400 * u : !eng ? 305 * u : dy < 0 ? Math.max(226 * u, 202 * u - dy) : Math.min(226 * u, 256 * u - dy) };
  }
  const g = grenzen(), mitte = { fx: links + bw / 2, fy: oben + bh / 2 };
  if (!l) return { cx: 0, cy: 0, lk: Math.max(g.min, Math.log(Math.min(bw, bh) / 2 / (S.rad * 1000))), ...mitte };
  const k = Math.min((bw - 260 * u) / Math.max(1, Math.abs(l.x)), (bh - 190 * u) / Math.max(1, Math.abs(l.y)));
  return { cx: l.x / 2, cy: l.y / 2, lk: Math.max(g.min, Math.min(Math.log(W / (breit ? 15000 : 24000)), Math.log(k))), ...mitte };
}
function folge(sofort){
  if (frei > Date.now() && !sofort) return;
  const a = ausschnitt(), z = kam.ziel(), k = Math.exp(z.lk);
  // Nur nachfahren, wenn es sich lohnt. Eine stehende Karte kostet keine Rechenzeit.
  if (sofort || Math.abs(a.lk - z.lk) > .22 || Math.hypot(a.cx - z.cx, a.cy - z.cy) * k > 90 * u) fahre(a, sofort ? undefined : { resp: 1.2, damp: 1 });
}
let dunkel = false;
function ladeKarten(wechsel){
  const lauf = ++kartenLauf, da = () => lauf === kartenLauf, m = dunkel; let leer = false;
  const leeren = () => { if (leer) return; leer = true; for (const el of stufen.values()) el.remove(); stufen.clear(); document.body.classList.remove('karteDa'); for (const g of glaeser) { for (const b of g.b.values()) b.remove(); g.b.clear(); } };
  if (!wechsel) leeren();                                 // beim Hell/Dunkel-Wechsel bleibt die alte Karte, bis die neue da ist
  const jetztR = stufenWahl(kam.ziel()) || 32, reihe = [jetztR, ...[32, 20, 13, 51, 8, 82].filter(R => R !== jetztR)];
  karten(S.lat, S.lon, N, m, S.blick, reihe, async (R, b) => {
    const url = await unscharf(b); if (!da()) return URL.revokeObjectURL(url); leeren();
    b.className = 'stufe'; b.style.cssText = `width:${N}px;height:${N}px;z-index:0;display:none`;
    const nach = [...stufen].filter(([r]) => r > R).sort((x, y) => x[0] - y[0])[0];       // schärfere Stufen liegen oben
    nach ? nach[1].after(b) : welt.prepend(b); stufen.set(R, b); document.body.classList.add('karteDa');
    for (const g of glaeser) { const i = new Image(); i.src = url; g.b.set(R, i); g.el.append(i); }
    welt._steht = -1; zeigeWelt();
  }, da).then(() => { kartenFehler = 0; return da() && karten(S.lat, S.lon, N, !m, S.blick, STUFEN, () => {}, da, true); })            // andere Darstellung schon mal vorbereiten
    .catch(e => {
      console.warn('Karte', e); if (!da()) return; const n = kartenFehler++;
      // Dreimal gescheitert und noch gar keine Karte da: Seite einmal frisch starten, das räumt den Grafikspeicher auf. Höchstens alle 30 Minuten
      if (n >= 2 && !stufen.size && navigator.onLine && Date.now() - (+localStorage.kartenNeustart || 0) > 1800000) { localStorage.kartenNeustart = Date.now(); return location.reload(); }
      setTimeout(() => da() && ladeKarten(true), [4000, 15000, 60000][n] || 120000);
    });
}
// Hell oder dunkel, automatisch nach Sonnenstand am Standort
function sonne(d = new Date(), ort = S){
  const n = d / 86400000 + 2440587.5 - 2451545, g = rad(357.529 + .98560028 * n), L = rad(280.459 + .98564736 * n) + rad(1.915) * Math.sin(g) + rad(.02) * Math.sin(2 * g), e = rad(23.439);
  const dek = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), st = rad((18.697374558 + 24.06570982441908 * n) % 24 * 15 + ort.lon) - ra;
  return Math.asin(Math.sin(rad(ort.lat)) * Math.sin(dek) + Math.cos(rad(ort.lat)) * Math.cos(dek) * Math.cos(st)) * 180 / Math.PI;
}
// Richtig Nacht: Sonne mehr als 6 Grad unter dem Horizont, unabhängig von Hell/Dunkel. ?nacht=1 oder 0 zum Ausprobieren
const nachts = () => schau ? !!schau.st.nacht : q.has('nacht') ? q.get('nacht') !== '0' : sonne(new Date(), istWeit() && fern ? stand(fern).ort : S) < -6;      // beim verfolgten Flug zählt die Sonne dort, wo er fliegt
function stimmung(sofort){
  document.documentElement.classList.toggle('nachts', nachts());
  const m = schau ? (schau.st.nacht ? 'dunkel' : 'hell') : q.get('modus') || S.modus, soll = m === 'dunkel' || (m !== 'hell' && sonne() < -1); if (soll === dunkel && !sofort) return;
  const setz = () => { document.documentElement.dataset.m = dunkel ? 'dunkel' : 'hell'; }; dunkel = soll; if (sofort) return setz();
  const b = $('blende'); b.style.background = dunkel ? '#171A28' : '#F3F3FA';      // gleich in die Zielfarbe blenden
  const a = b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 170, easing: 'ease-in', fill: 'forwards' });
  a.onfinish = () => { setz(); ladeKarten(true); setTimeout(() => { b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 480, easing: 'ease-out' }); a.cancel(); }, 160); };
}

// ---------- Flugzeuge auf der Karte ----------
function maleFlieger(){
  const liste = aufKarte();
  const zeig = new Set([...liste.filter(x => !x.p.boden).slice(0, MAX_FLIEGER), ...liste.filter(x => x.p.boden).slice(0, MAX_BODEN)].map(x => x.p)); if (flieger.get(held)) zeig.add(flieger.get(held));
  for (const p of flieger.values()) {
    if (!zeig.has(p)) { if (p.el) { p.el.remove(); p.el = null; } continue; }
    if (!p.el) {
      p.el = document.createElement('div'); p.el.className = 'punkt flieger';
      p.el.innerHTML = `<span class="welle"></span><span class="welle"></span><div class="gross"><div class="dreh"><span class="spur"></span><svg viewBox="-12 -12 24 24"><path/><path class="fein"/></svg></div></div><b></b>`;
      welt.append(p.el); p.neu = true; p.umriss = null;
    }
    const um = form(p.typ); if (p.umriss !== um) { p.umriss = um; const w = p.el.querySelectorAll('path'); w[0].setAttribute('d', um.d); w[1].setAttribute('d', um.fein); }      // der Typ kommt manchmal erst später
    const nase = p.el.querySelector('.dreh'), g = Math.round(p.kurs - S.blick); if (p.g !== g) { p.g = g; nase.style.transform = `rotate(${g}deg)`; }
    setze(p.el.querySelector('b'), nummer(p));
    p.el.classList.toggle('held', p.hex === held); p.el.classList.toggle('laut', lage(p).laut); p.el.classList.toggle('amBoden', !!p.boden);
  }
  // Schilder nur dort, wo Platz ist
  const c = kam.ziel(), k = Math.exp(c.lk), belegt = [];
  const reihe = [...zeig].map(p => ({ p, l: lage(p) })).sort((a, b) => (b.p.hex === held) - (a.p.hex === held) || a.l.d - b.l.d);
  for (const { p, l } of reihe) { if (p.boden && p.hex !== held) continue; const x = l.x * k, y = l.y * k, eng = belegt.some(b => Math.abs(b.x - x) < 130 * u && Math.abs(b.y - y) < 74 * u); p.el.classList.toggle('eng', eng); belegt.push({ x, y }); }
}

// ---------- Inseln ----------
let held = null, zustand = 'ruhig', reiter = 'flug', gewaehlt = 0, offenSeit = 0;
const A = { ruhig: $('aRuhig'), pille: $('aPille'), karte: $('aKarte'), mehr: $('aMehr'), liste: $('aListe'), einst: $('aEinst'), musik: $('aMusik'), fern: $('aFern'), gross: $('aGross') };
const heim = () => schau || S.ansicht === 'gross' ? 'gross' : 'karte';      // was der Reiter Flug zeigt
const istGross = (z = zustand) => z === 'gross' || z === 'daten';      // daten = großes Flugzeug mit allen Werten darunter
const istWeit = (z = zustand) => z === 'weit' || z === 'weitdaten';      // dasselbe für den verfolgten Flug
const flach = z => istGross(z) || istWeit(z);
let ohneBild = false;                                       // kein Bild zu diesem Typ: Karte statt Flugzeug
const pruefeBild = () => { if (!!gross.leer === ohneBild) return; ohneBild = !!gross.leer; document.body.classList.toggle('leerAn', ohneBild); if (istGross()) folge(true); };
const haupt = z => z === 'mehr' ? 'karte' : flach(z) ? 'gross' : z, klein = z => z === 'pille' || z === 'ruhig';
function formA(z){
  if (klein(z)) { const w = A[z].offsetWidth; return { x: (W - w) / 2, y: 28 * u, w, h: 84 * u, r: 42 * u }; }
  if (z === 'gross' || z === 'weit') { const w = Math.min(614 * u, dockOrt().x - 44 * u); return { x: 24 * u, y: H - 212 * u, w, h: 176 * u, r: 58 * u }; }
  if (z === 'daten' || z === 'weitdaten') { const d = dockOrt(); return { ...d, x: 24 * u, w: Math.min(614 * u, d.x - 44 * u) }; }
  return { x: 20 * u, y: 24 * u, w: z === 'mehr' ? W - 40 * u : 600 * u, h: H - 44 * u, r: 44 * u };
}
const inselA = new Insel($('a'), { x: W / 2 - 40, y: -120 * u, w: 80, h: 84 * u, r: 42 * u });
inselA.huelle.before(inselGlas.el);
inselA.beiStart = () => { inselGlas.el.style.transitionDuration = '.09s'; inselGlas.el.style.opacity = 0; };
inselA.beiRuhe = r => { legeGlas(inselGlas, r); inselGlas.el.style.transitionDuration = '.35s'; inselGlas.el.style.opacity = 1; };

// Dock: liegt immer an derselben Stelle, die Markierung dehnt sich beim Wechsel wie ein Tropfen
const REITER = ['flug', 'map', 'liste', 'einst'], PANEL = ['liste', 'einst', 'musik'], tasten = $('tasten'), marke = new Insel($('marke'), { x: 0, y: 0, w: 128 * u, h: 80 * u, r: 40 * u });
const dockOrt = () => { const w = 556 * u; return { x: (600 * u + W - w) / 2, y: H - 136 * u, w, h: 100 * u, r: 50 * u }; };
const markeOrt = () => { const d = dockOrt(), i = REITER.indexOf(reiter); const s = 544 / REITER.length; return { x: d.x + 10 * u + i * s * u, y: d.y + 10 * u, w: (s - 8) * u, h: 80 * u, r: 40 * u }; };
function zeigeReiter(sofort){
  tasten.querySelectorAll('button').forEach(b => b.classList.toggle('an', b.dataset.r === reiter));
  const n = markeOrt(), a = marke.f.ziel(); if (sofort) return marke.springe(n); if (Math.abs(n.x - a.x) < 1) return;
  const rechts = n.x > a.x, weit = { ...n, x: Math.min(n.x, a.x), w: Math.abs(n.x - a.x) + n.w, y: n.y + 5 * u, h: n.h - 10 * u, r: 35 * u };
  // erst zur neuen Taste strecken, dann hinten nachziehen
  marke.schlucke({ ...weit, x: rechts ? a.x + (n.x - a.x) * .25 : n.x, w: n.w + Math.abs(n.x - a.x) * .75 }, n, () => {});
}
function gehe(r){
  offenSeit = Date.now(); const z = PANEL.includes(r) ? r : !flieger.get(held) ? 'ruhig' : r === 'map' ? 'pille' : heim();
  reiter = r; zeigeReiter(); zeigeA(z);
}
tasten.addEventListener('click', e => { const b = e.target.closest('button'); if (b) gehe(b.dataset.r); });
function stelleGroessen(){
  for (const z of ['karte', 'liste', 'einst', 'musik', 'fern']) A[z].style.height = H - 44 * u + 'px';
  A.mehr.style.cssText += `;left:${600 * u}px;width:${W - 640 * u}px;height:${H - 44 * u}px`;
  const d = dockOrt(); Object.assign(tasten.style, { left: d.x + 'px', top: d.y + 'px', width: d.w + 'px' }); Object.assign($('schau').style, { left: d.x + 'px', top: d.y + 'px', width: d.w + 'px', height: d.h + 'px' }); Object.assign($('fernWahl').style, { left: d.x + 'px', top: H - 212 * u + 'px', width: d.w + 'px' }); Object.assign($('routeLos').style, { left: d.x + 'px', top: H - 212 * u + 'px' }); Object.assign($('flugHer').style, { left: d.x + 'px', top: H - 212 * u + 'px' }); Object.assign($('muMini').style, { left: d.x + d.w - 300 * u + 'px', top: H - 212 * u + 'px' }); legeGlas(dockGlas, d); zeigeReiter(true);
}
function gestaffelt(el, start, schritt, art){ el.querySelectorAll('[data-s]').forEach((e, i) => blendeEin(e, { warte: start + i * schritt, ...art })); }
function zeigeA(z){
  if (zustand === z) return; inselA.fertig(); const alt = zustand, hA = haupt(alt), hZ = haupt(z); zustand = z;
  if (z !== 'ruhig') { reiter = { pille: 'map', liste: 'liste', einst: 'einst', musik: 'musik', fern: 'liste', weit: 'liste', weitdaten: 'liste' }[z] || 'flug'; if (fernOffen(z) && fern && fern.blick) reiter = 'flug'; zeigeReiter(); }
  if (!fernOffen(z)) blickWeg();
  document.body.classList.toggle('musikAn', z === 'musik'); musik.zeige(z === 'musik');
  fuelle(); fuelleListe(); fuelleFern(); if (istGross(z)) fuelleGross(); offenSeit = Date.now(); document.body.classList.toggle('mehrAuf', z === 'mehr'); document.body.classList.toggle('fernAn', z === 'fern'); document.body.classList.toggle('weitAn', istWeit(z)); document.body.classList.toggle('grossAn', flach(z)); if (!flach(z)) gross.bahn(); document.body.classList.toggle('datenAn', z === 'daten' || z === 'weitdaten');
  if (istWeit(z) !== istWeit(alt)) stimmung();
  if (z !== 'fern') welt2.ruh(); if (!istWeit(z)) welt3.ruh(); if (istGross(alt) !== istGross(z)) frei = 0; zoomKlasse();
  if (!schau) { if (fernOffen(z)) { if (!fern || !fern.blick) merkeAuf(true); } else if (!PANEL.includes(z)) merkeAuf(false); }
  if (alt === 'mehr') blendeAus(A.mehr, 90);
  const rein = warte => {
    if (hZ === hA) return;
    if (klein(z)) return blendeEin(A[z], { warte: warte + 20, dy: 0, s: .9 });
    blendeEin(A[hZ], { warte, dy: 0, s: 1 });
    if (hZ === 'karte') { gestaffelt(A.karte, warte, 30); weg(true); }
    if (hZ === 'fern') gestaffelt(A.fern, warte, 30);
    if (hZ === 'liste') [...$('zeilen').children].slice(0, 8).forEach((e, i) => blendeEin(e, { warte: warte + i * 26, dy: 30 }));
  };
  if (hZ !== hA) blendeAus(A[hA], 115);
  const g = formA(z);
  if (!klein(z) && !klein(alt) && hZ !== hA && alt !== 'mehr' && !flach(z) && !flach(alt)) inselA.schlucke({ ...g, x: g.x + g.w * .03, w: g.w * .92, h: g.h * .9, r: 58 * u }, g, () => rein(0));
  else { inselA.nach(g, klein(z) || alt === 'mehr' ? ZU : AUF); rein(50); }
  if (z === 'mehr') { zeigInhalt(A.mehr); gestaffelt(A.mehr, 110, 34, { dx: -50, dy: 0 }); }
  if (z === 'daten' || z === 'weitdaten') gestaffelt(gross.e.daten, 160, 26, { dy: 26, s: 1 });
  folge(klein(z) !== klein(alt) || istGross(z) || istGross(alt)); routeKnopf();
}
// Musik gibt es nur, wo der Server sie meldet: dann kommt ein fünfter Reiter dazu
const musik = new Musik(POST, da => { if (da) REITER.push('musik'); else { REITER.length = 4; if (zustand === 'musik') gehe('flug'); } zeigeReiter(true); });
$('muMini').onclick = () => gehe('musik');
let wegP = null;
const wegF = new Federn({ p: 0 });
function weg(vonVorn){                                    // Fortschrittsbalken und Flieger darauf
  const p = flieger.get(held), w = p && reise(p, lage(p)), box = A.karte.querySelector('.weg'); box.style.visibility = w ? '' : 'hidden'; if (!w) { wegP = null; return; }
  if (!vonVorn && wegP !== null && Math.abs(w.anteil - wegP) < .002) return;
  if (vonVorn) wegF.setze({ p: 0 }); wegP = w.anteil;
  const t0 = jetzt() + (vonVorn ? 200 : 0), b = box.offsetWidth, r = 52 * u; wegF.nach({ p: w.anteil }, { resp: .9, damp: .82 }, t0);
  const pr = Array.from({ length: 41 }, (_, i) => Math.max(0, Math.min(1, wegF.bei(t0 + i * 40).p))), x = v => `translateX(${((b - r) * v).toFixed(2)}px)`;
  spieleBilder(box.querySelector('u'), pr.map(v => ({ transform: `translateX(${(((b - r) * v + r / 2) / b * 100 - 100).toFixed(3)}%)` })), t0, 1600);
  for (const el of [box.querySelector('svg'), box.querySelector('s')]) spieleBilder(el, pr.map(v => ({ transform: x(v) })), t0, 1600);
}
function wert(el, t, ab){ setze(el, t); el.classList.toggle('l', t.length > ab); }
function fuelle(){
  const p = flieger.get(held); if (!p) return;
  const l = lage(p), r = route(p), w = reise(p, l), K = A.karte;
  logo(A.pille.querySelector('.logo'), p); setze(A.pille.querySelector('.pnr'), nummer(p)); setze(A.pille.querySelector('.pweg'), r ? `${code(r.origin)} → ${code(r.destination)}` : km(l.d)); setze(A.pille.querySelector('.ptyp'), r ? typKurz(p) : '');
  logo(K.querySelector('.kopf .logo'), p); setze(K.querySelector('.nr'), nummer(p));
  setze(K.querySelector('.sub'), typName(p) || p.reg || 'Flugzeug-Infos');
  const c = K.querySelector('.codes'), o = K.querySelector('.orte'), a = r ? [code(r.origin), code(r.destination)] : [typName(p) || 'Unbekannt', ''];
  c.className = 'codes' + (!r ? a[0].length > 16 ? ' ohne laenger' : ' ohne' : a.join('').length > 6 ? ' lang' : '');
  [0, 1].forEach(i => { setze(c.children[i], a[i]); setze(o.children[i], r ? stadt(i ? r.destination : r.origin) : i ? '' : ohneRoute(p)); });
  const st = status(p, l, w), symArt = (p.vs < -2.5 || st.startsWith('Landet gleich') || st === 'Im Sinkflug') ? 'landung' : (p.vs > 2.5 || st === 'Gerade gestartet' || st === 'Im Steigflug') ? 'start' : 'reise', im = $('lageSym');
  if (im._s !== symArt) { im._s = symArt; im.innerHTML = LAGE_SVG[symArt]; } setze(K.querySelector('.lage span'), st); K.querySelector('.hoer').hidden = !l.laut;
  wert($('wH'), p.boden ? 'Boden' : hoehe(p, l), 8); wert($('wE'), km(l.d), 8); wert($('wR'), RICHT[Math.round(l.b / 45) % 8], 7);
  const an = w && w.min != null && !p.boden ? new Date(Date.now() + w.min * 60000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr' : '–';
  const m = [['Tempo', z0.format(p.gs * 3.6) + ' km/h'], ['Steigrate', (p.vs > .5 ? '+' : '') + z1.format(Math.abs(p.vs) < .5 ? 0 : p.vs) + ' m/s'], ['Noch in der Luft', w && w.min != null && !p.boden ? dauer(w.min) : '–'], ['Ankunft, deine Zeit', an],
    ['Strecke', w ? km(w.ganz) : '–'], ['Noch', w ? km(w.rest) : '–'], ['Airline', r && r.airline || '–'], ['Kennzeichen', p.reg || '–']];
  if (!A.mehr.children.length) A.mehr.innerHTML = m.map(x => `<div class="wert" data-s>${x[0]}<b></b></div>`).join('');
  m.forEach((x, i) => wert(A.mehr.children[i].lastChild, x[1], 10));
}
const gross = new Gross($('gross'), t => form(t).d, () => { if (istGross()) fuelleGross(); else if (istWeit()) fuelleFern(); });
function fuelleGross(seite){
  const p = flieger.get(held); if (!p) return; const l = lage(p), r = route(p), w = reise(p, l), K = A.gross, name = typName(p) || 'Flugzeug';
  const al = gross.daten.airlines[p.cs.slice(0, 3)], airline = al && al.name || r && r.airline || (p.ownOp ? formatDesc(p.ownOp) : 'Privat'), kurz = typKurz(p) || 'Flugzeug';
  gross.zeige({ p, l, r, name, von: r ? [code(r.origin), stadt(r.origin)] : [airline.slice(0, 18), ohneRoute(p)], nach: r ? [code(r.destination), stadt(r.destination)] : [kurz, ''], anteil: w ? w.anteil : null, status: r || p.boden ? status(p, l, w) : '', phase: phase(p, l, w), werte: [
    ['Entfernung', km(l.d)], ['Höhe', hoehe(p, l)], ['Tempo', z0.format(p.gs * 3.6) + ' km/h'], [p.vs < -.5 ? 'Sinkt' : 'Steigt', p.boden ? '' : (Math.abs(p.vs) < .5 ? '0' : z1.format(Math.abs(p.vs))) + ' m/s'],
    ['Ankunft, deine Zeit', w && w.min != null && !p.boden ? uhr(w.min) : ''], ['Noch', w ? km(w.rest) : ''], ['Strecke', w ? km(w.ganz) : ''], ['Zu sehen im', RICHT[Math.round(l.b / 45) % 8]]].filter(x => x[1]) }, seite);
  pruefeBild(); const f = $('faden'), fb = l.d * Math.exp(kam.ziel().lk);
  // Weich nur, wenn die Kamera fährt: eine Breite, die dauernd nachgleitet, lässt den Echo 60-mal pro Sekunde die ganze Seite neu berechnen
  f.style.transition = Math.abs(fb - (f._b || 0)) > 12 * u ? '' : 'none'; f._b = fb; f.style.width = fb.toFixed(1) + 'px'; f.style.transform = `rotate(${(l.b - S.blick - 90).toFixed(1)}deg)`;
  logo(K.children[0], p); const [o, n, m] = K.children[1].children;
  setze(o.children[0], r ? airline : nummer(p)); setze(n.children[0], km(l.d) + ' entfernt'); setze(n.children[1], hoehe(p, l));
  setze(m.children[0], r ? `${kurz} · ${nummer(p)}` : p.reg); setze(m.children[1], z0.format(p.gs * 3.6) + ' km/h');
}
function fuelleListe(){
  const liste = unterwegs(), oben = liste.length; setze($('zahl'), String(oben)); $('zahl').hidden = !oben;
  if (zustand !== 'liste') return;
  const box = $('zeilen');
  while (box.children.length > liste.length) box.lastChild.remove();
  liste.forEach(({ p, l }, i) => {
    let z = box.children[i]; if (!z) { z = document.createElement('button'); z.className = 'zeile'; z.innerHTML = '<div class="logo"></div><div><span></span><small></small></div><div class="rechts"><span></span><small></small></div>'; box.append(z); }
    const r = route(p); z.dataset.hex = p.hex; z.classList.toggle('held', p.hex === held); logo(z.firstChild, p);
    setze(z.children[1].firstChild, nummer(p)); setze(z.children[1].lastChild, r ? `${stadt(r.origin)} → ${stadt(r.destination)}` : ohneRoute(p)); setze(z.lastChild.firstChild, p.boden ? amBoden(p, reise(p, l)) : km(l.d)); setze(z.lastChild.lastChild, typKurz(p));
  });
}

// ---------- Wer ist dran? ----------
// Die Karte zeigt alles in ihrem Ausschnitt, der Umkreis bestimmt nur, was von allein erscheint
const aufKarte = () => [...flieger.values()].map(p => ({ p, l: lage(p) })).sort((a, b) => a.l.d - b.l.d), sichtbar = () => aufKarte().filter(x => schau || x.l.d <= S.rad * 1000);
// Am Boden steht nur auf der Karte: Automatik, Liste und Wischen nehmen, was fliegt, startet oder landet
const unterwegs = () => sichtbar().filter(x => !parkt(x.p));
function waehle(hex, vonHand, seite = 0){
  if (vonHand) { gewaehlt = Date.now(); frei = 0; }
  if (held === hex && hex) { if (vonHand) folge(true); return; }
  inselA.fertig(); held = hex; wegP = null; const p = flieger.get(hex), panel = ['liste', 'einst', 'musik', 'fern', 'weit', 'weitdaten'].includes(zustand);
  if (!p) { held = null; if (panel) return; if (!istGross()) return zeigeA('ruhig'); const ms = gross.raus(); rausBis = Date.now() + ms; setTimeout(() => !held && istGross() && zeigeA('ruhig'), ms); return; }
  maleFlieger();
  if (panel) return folge(true);
  if (zustand === 'ruhig') return zeigeA(reiter === 'map' ? 'pille' : heim());
  if (istGross()) { fuelleGross(seite); blendeAus(A.gross, 125); setTimeout(() => istGross() && blendeEin(A.gross, { dy: 0 }), 200); return folge(frei < Date.now()); }
  // Die Insel zieht sich zusammen, tauscht den Inhalt und federt wieder auf
  const z = zustand, g = formA(z), k = z === 'pille' ? { ...g, x: g.x + g.w * .16, w: g.w * .68 } : { ...g, x: g.x + (seite || 0) * -26 * u, w: g.w * .84, h: g.h * .8, r: 64 * u };
  blendeAus(z === 'pille' ? A.pille : A.karte, 125); if (z === 'mehr') blendeAus(A.mehr, 90);
  if (z === 'pille') setTimeout(() => zustand === 'pille' && inselA.nach(formA('pille'), AUF), 150);      // Breite passt sich dem neuen Text an
  inselA.schlucke(k, g, () => {
    fuelle();
    if (z === 'pille') return blendeEin(A.pille, { dy: 0 });
    blendeEin(A.karte, { dy: 0, s: 1 }); gestaffelt(A.karte, 0, 30, { dx: seite * 70, dy: seite ? 0 : 18 }); weg(true);
    if (z === 'mehr') { zeigInhalt(A.mehr); gestaffelt(A.mehr, 140, 34, { dx: -50, dy: 0 }); }
  });
  folge(true);
}
const MINDEST = 30000, NACHLAUF = 5000; let buehne = { hex: null, seit: 0, bis: 0, luft: false }, rausBis = 0;
// Spielt sich gerade etwas an der Bahn ab? Startlauf und erste Steigung, letzter Anflug und Abbremsen. Ohne Route zählt die Höhe über deinem Ort
function moment({ p, l }){
  const w = reise(p, l), r = route(p);
  // Gelandet ist fertig, sobald die Schubumkehr zugeht. Beim Startlauf zählt jedes Tempo über Schritt
  if ((p.boden || p.auf) && jetzt() - p.t0 > 20000) return false;       // seit 20 s kein Funk mehr
  if (p.boden || p.auf) return p.gs > ((w ? w.weg > w.rest : p.auf || p.hex === buehne.hex && buehne.luft) ? 33 : 45 * KN);
  const tief = a => l.h - (a && a.hoehe != null ? a.hoehe : S.alt) < 330;
  return w ? w.rest < 6500 && tief(r.destination) || w.weg < 6500 && (p.vs > 1.5 || ebenLos(p, w)) && tief(r.origin) : Math.abs(p.vs) > 1.5 && tief();
}
const landetGleich = ({ p, l }) => { const w = reise(p, l); return !!w && w.rest < 12000 && p.vs < -1.5 && phase(p, l, w) === 'anflug'; };
function entscheide(){
  const leer = `Kein Flieger in ${km(S.rad * 1000)}`; if (A.ruhig.textContent !== leer) { A.ruhig.textContent = leer; if (zustand === 'ruhig') inselA.nach(formA('ruhig'), AUF); }
  const liste = sichtbar(), jetzig = aufKarte().find(x => x.p.hex === held), t = Date.now();
  if (flieger.has(held) && t - gewaehlt < 60000) return liste;       // von Hand gewählt, auch außerhalb des Umkreises
  if (buehne.hex !== held) buehne = { hex: held, seit: t, bis: 0, luft: false };
  // Start und Landung laufen immer zu Ende, danach bleibt er noch kurz. Alle anderen stehen mindestens eine halbe Minute
  const weit = x => x.l.d > S.rad * 1000;
  if (jetzig && !jetzig.p.boden) buehne.luft = true;
  if (jetzig) { if (moment(jetzig)) { buehne.bis = t + NACHLAUF; return liste; } if (t < buehne.bis || t - buehne.seit < MINDEST && !weit(jetzig) && !parkt(jetzig.p)) return liste; }
  const dran = liste.filter(x => !parkt(x.p)), laut = dran.filter(x => x.l.laut).sort((a, b) => b.l.db - a.l.db)[0], gleich = dran.filter(moment)[0], best = gleich || laut || dran[0];
  if (!best) { if (held) waehle(null); else if (t > rausBis && ['karte', 'mehr', 'pille', 'gross', 'daten'].includes(zustand)) zeigeA('ruhig'); return liste; }
  // Nur wechseln, wenn es sich lohnt: erst Start und Landung, dann laut über dir, dann deutlich näher. Wer gleich landet, wird nicht mehr abgelöst
  const bleibt = jetzig && !weit(jetzig) && !parkt(jetzig.p), wechsel = !bleibt || best.p !== jetzig.p && (gleich ? true : landetGleich(jetzig) ? false : laut ? !jetzig.l.laut || best.l.db > jetzig.l.db + 3 : best.l.d < jetzig.l.d * .75);
  if (wechsel) waehle(best.p.hex);
  return liste;
}
function takt(){
  const liste = entscheide(); fuelle(); if (['karte', 'mehr'].includes(zustand)) weg(false); if (istGross()) fuelleGross(); fuelleListe(); fuelleFern(); maleFlieger(); stimmung(); routeKnopf();
  for (const p of flieger.values()) if (p.neu) { p.neu = false; zeigeWelt(); break; }
  // Nach einer Minute ohne Berührung zurück zum Flug. Die große Karte bleibt, wenn man sie gewählt hat.
  if (Date.now() - offenSeit > 60000 && (['mehr', 'daten', 'liste', 'einst'].includes(zustand) || zustand === 'musik' && !musik.j.laeuft && Date.now() - offenSeit > (musik.j.geraet ? 60000 : 300000) || zustand === 'karte' && heim() === 'gross') && document.activeElement !== $('ort') && document.activeElement !== $('nummer') && !fernSucht && $('fzModal').hidden) fernAuf && fern && zustand !== 'karte' && zustand !== 'daten' && zustand !== 'mehr' ? zeigeA(fernArt()) : gehe('flug');
  if (istWeit() && welt3.frei && Date.now() - offenSeit > 60000) welt3.zurueck(); zoomKlasse();
  if (zustand === 'weitdaten' && Date.now() - offenSeit > 60000) zeigeA('weit');
}

// ---------- Flugzeug-Detailansicht (Foto, Alter, Hersteller, Betreiber) ----------
const fzCache = new Map(); let fzLauf = 0;
function schliesseFlugzeug(){ $('fzModal').hidden = true; offenSeit = Date.now(); }
function zeigeFlugzeug(p){
  if (!p || schau) return;
  offenSeit = Date.now();
  const modal = $('fzModal'), foto = $('fzFoto'), leer = $('fzLeer'), credit = $('fzCredit'), grid = $('fzGrid'), st = $('fzStatus');
  modal.hidden = false;
  foto.hidden = true; foto.removeAttribute('src'); foto.parentNode.style.aspectRatio = '';
  credit.hidden = true; credit.textContent = '';
  leer.hidden = false; leer.textContent = 'Lade Foto & Daten …';
  setze($('fzTitel'), typName(p) || 'Flugzeug');
  const r = route(p);
  setze($('fzUnter'), [nummer(p), p.reg, r && r.airline].filter(Boolean).join(' · '));
  st.textContent = '';
  const male = d => {
    const alterTxt = d.alter_jahre != null ? `${z1.format(d.alter_jahre)} Jahre` : (d.baujahr_zahl ? `Baujahr ${d.baujahr_zahl}` : 'Unbekannt');
    const bauTxt = d.baujahr_zahl ? String(d.baujahr_zahl) : (d.erstflug ? d.erstflug.slice(0, 4) : '–');
    const titel = [d.hersteller, d.modell_detail || d.modell].filter(Boolean).join(' ').trim();
    if (titel && titel.length > (typName(p) || '').length) setze($('fzTitel'), formatDesc(titel));
    const felder = [
      ['Alter', alterTxt],
      ['Baujahr', bauTxt],
      ['Hersteller', d.hersteller || (typName(p).split(' ')[0] || '–')],
      ['Betreiber', d.betreiber || d.besitzer || p.ownOp || (r && r.airline) || '–'],
      ['Kennzeichen', [d.reg || p.reg || '–', d.land].filter(Boolean).join(' · ')],
      ['Triebwerke / MSN', d.triebwerke || (d.seriennr ? 'MSN ' + d.seriennr : d.typ || p.typ || '–')],
    ];
    grid.innerHTML = felder.map(([k, v]) => `<div class="wert">${k}<b class="${String(v).length > 13 ? 'l' : ''}"></b></div>`).join('');
    felder.forEach(([, v], i) => { grid.children[i].lastChild.textContent = v; });
    if (d.foto) {
      foto.onload = () => { foto.parentNode.style.aspectRatio = Math.max(1.5, foto.naturalWidth / foto.naturalHeight); foto.hidden = false; leer.hidden = true; };   // Rahmen wie das Foto: Nase und Heck bleiben drauf
      foto.onerror = () => { foto.hidden = true; leer.hidden = false; leer.textContent = 'Kein Foto verfügbar'; };
      foto.src = d.foto;
      if (d.fotograf) { credit.textContent = 'Foto: ' + d.fotograf; credit.hidden = false; }
    } else {
      leer.textContent = 'Kein Foto für diese Maschine gefunden';
    }
    st.textContent = d.db_bereit === false ? 'Alters-Datenbank wird gerade einmalig geladen …' : `ICAO24: ${p.hex.toUpperCase()}`;
  };
  if (fzCache.has(p.hex)) return male(fzCache.get(p.hex));
  const lauf = ++fzLauf;
  fetch('/api/flugzeug?hex=' + encodeURIComponent(p.hex) + '&reg=' + encodeURIComponent(p.reg || ''))
    .then(res => res.json())
    .then(d => { if (lauf !== fzLauf || modal.hidden) return; if (d.db_bereit !== false) fzCache.set(p.hex, d); male(d); })
    .catch(() => { if (lauf === fzLauf && !modal.hidden) { leer.textContent = 'Flugzeugdaten gerade nicht erreichbar'; } });
}
$('typKnopf').addEventListener('pointerdown', e => e.stopPropagation());
$('typKnopf').addEventListener('pointerup', e => e.stopPropagation());
$('typKnopf').addEventListener('click', e => { e.stopPropagation(); zeigeFlugzeug(flieger.get(held)); });
$('fzZu').addEventListener('click', schliesseFlugzeug);
$('fzModal').addEventListener('click', e => { if (e.target === $('fzModal')) schliesseFlugzeug(); });

// ---------- Einen Flug weltweit verfolgen ----------
let fern = null, fernSucht = 0, fernZeit = 0, gemerkt = 0;
const welt2 = new Weltkarte($('fern'), form), welt3 = new Weltkarte($('fernWeit'), form, () => zoomKlasse()), FERN_HOLEN = 12000;
// Verfolgten Flug als Karte ('fern') oder als großes Flugzeug ('weit') zeigen. Gemerkt auf diesem Gerät, sonst wie die normale Fluganzeige.
let weitP = null;
const ohneModell = f => !!gross.bereit && !gross.waehleBild(f);      // dann gibt es beim Verfolgen nur die Karte
const fernArt = () => { if (!schau && fern && ohneModell(fern)) return 'fern'; let a = null; try { a = localStorage.getItem('fernArt'); } catch (e) { /* gesperrt */ } return a === 'fern' || a === 'weit' ? a : S.ansicht === 'gross' ? 'weit' : 'fern'; };
const punktAus = a => { const alt = typeof a.alt_geom === 'number' ? a.alt_geom : typeof a.alt_baro === 'number' ? a.alt_baro : 0;
  return { lat: a.lat, lon: a.lon, h: alt * FT, gs: (a.gs || 0) * KN, vs: (a.geom_rate || a.baro_rate || 0) * FT / 60, kurs: a.track || 0, boden: a.alt_baro === 'ground', zeit: Date.now() - (a.seen_pos || 0) * 1000 }; };
const fernNr = f => f.nr.replace('-', '') === (f.reg || f.ac && f.ac[0] && f.ac[0].r || '-').replace('-', '') ? f.nr : f.nr.replace(/^([A-Z]{2}|[A-Z]\d|\d[A-Z])(\d+[A-Z]*)$/, '$1 $2');
const fernText = s => ({ gelandet: 'Gelandet', boden: 'Noch am Boden', verloren: `Kein Signal seit ${dauer(s.seit)}`, geschaetzt: 'Position geschätzt' })[s.art] || (s.r ? status(s, s, s) : status(s, s, null));
const uhr = min => new Date(Date.now() + min * 60000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const FERN_MAX = 8, fernOffen = (z = zustand) => z === 'fern' || istWeit(z);
// Ein verfolgter Flug bleibt stehen, bis man selbst etwas anderes öffnet, auch nach Neustart oder Update
let fernAuf = false; try { fernAuf = localStorage.getItem('fernAuf') === '1'; } catch (e) { /* gesperrt */ }
function merkeAuf(an){ if (fernAuf === an || !bereitF) return; fernAuf = an; try { localStorage.setItem('fernAuf', an ? '1' : '0'); } catch (e) { /* gesperrt */ } }
let bereitF = false;
let ferne = [], fernLauf = 0;                              // alle verfolgten Flüge, fern ist der gerade gezeigte
function merkeFern(){ gemerkt = Date.now(); if (!DEMO) fetch('/api/einstellungen', { ...POST, body: JSON.stringify({ fluege: ferne.filter(f => !f.blick), flug: ferne.find(f => !f.blick) || null }) }).catch(() => {}); }
function verfolge(a, nr, route){
  const cs = (a.flight || '').trim(), rest = ferne.filter(f => f.hex !== a.hex);
  if (rest.length >= FERN_MAX) return fernHinweis(`Du verfolgst schon ${FERN_MAX} Flüge. Lösche erst einen aus der Liste.`);
  fern = { hex: a.hex, nr, cs, reg: a.r || '', typ: a.t || '', desc: a.desc || '', route: route && route.found ? route : null, letzte: punktAus(a), geholt: Date.now() };
  ferne = [fern, ...rest]; merkeFern(); $('fernTreffer').textContent = ''; $('nummer').value = ''; $('nummer').blur(); zeigeA(fernArt()); holeSpur(fern); clearTimeout(fernZeit); fernZeit = setTimeout(holeFern, 4000);
}
function fernWeg(f){ ferne = ferne.filter(x => x !== f); if (fern === f) { fern = ferne[0] || null; welt2.leeren(); welt3.leeren(); } offenSeit = Date.now(); merkeFern(); fuelleFern(); }
// Ganze Route eines Fliegers in der Nähe: nur ein Blick, er kommt nicht in die Liste und ist beim Verlassen wieder weg
function zeigeRoute(){
  const p = flieger.get(held), r = p && route(p); if (!r || schau) return;
  let f = ferne.find(f => f.hex === p.hex && f.cs === p.cs);
  if (!f) { f = { hex: p.hex, nr: nummer(p), cs: p.cs, reg: p.reg || '', typ: p.typ || '', desc: p.desc || '', route: r, letzte: { ...erdort(wo(p, jetzt())), h: p.h0, gs: p.gs, vs: p.vs, kurs: p.kurs, boden: p.boden, zeit: Date.now() }, geholt: Date.now(), blick: true }; ferne = [f, ...ferne]; }
  fern = f; zeigeA('fern'); holeSpur(f); clearTimeout(fernZeit); fernZeit = setTimeout(holeFern, 4000);
}
function blickWeg(){ if (!ferne.some(f => f.blick)) return; ferne = ferne.filter(f => !f.blick); if (fern && fern.blick) { fern = ferne[0] || null; welt2.leeren(); welt3.leeren(); } }
function routeKnopf(){ const p = flieger.get(held); document.body.classList.toggle('routeDa', !schau && ['gross', 'karte'].includes(zustand) && !!p && !!route(p)); }
function fernEnde(){ const f = fern; if (f && f.blick) { if (flieger.has(f.hex)) waehle(f.hex, true); return gehe('flug'); } merkeAuf(false); gehe('liste'); fernWeg(f); }
function fernBlaettern(art){ if (schau) return schritt(schau.i + (art === 'links' ? 1 : -1)); const n = ferne.length; if (n < 2) return; fern = ferne[(ferne.indexOf(fern) + (art === 'links' ? 1 : n - 1)) % n]; fuelleFern(); holeSpur(fern); stimmung(); }
// Der wirklich geflogene Weg: einmal vom Server geholt, danach mit jeder Meldung weitergeschrieben. Nicht in den Einstellungen gespeichert.
const spuren = new Map(), spurVon = f => { const k = f.hex + f.cs; if (!spuren.has(k)) spuren.set(k, { ps: [], geholt: 0 }); return spuren.get(k); };
function spurPunkt(f, p){ const s = spurVon(f).ps, l = s[s.length - 1]; if (l && (p.zeit - l[0] < 20000 || Math.hypot(p.lat - l[1], p.lon - l[2]) < .001)) return; s.push([p.zeit, p.lat, p.lon]); if (s.length > 3000) s.splice(1, 1); }
async function holeSpur(f){
  const s = spurVon(f), t = Date.now(); if (schau || DEMO || t - s.geholt < (s.voll ? 2700000 : 300000)) return; s.geholt = t;
  try {
    const r = await fetch(`/api/spur?hex=${encodeURIComponent(f.hex)}&cs=${encodeURIComponent(f.cs)}`), j = r.ok && await r.json(); if (!j || !j.punkte.length) return;
    const bis = j.punkte[j.punkte.length - 1][0]; s.voll = true; s.ps = [...j.punkte, ...s.ps.filter(p => p[0] > bis + 20000)]; if (f === fern) fuelleFern();
  } catch (e) { /* dann bleibt die gerade Linie */ }
}
// Alle 4 Sekunden höchstens eine Abfrage: der gezeigte Flug alle 12 Sekunden, die anderen reihum
async function holeFern(){
  clearTimeout(fernZeit); if (schau || !ferne.length) return; const lauf = ++fernLauf, t = Date.now();
  const alt = f => t - (f.geholt || 0), dran = f => alt(f) >= (stand(f).art === 'gelandet' ? 120000 : f === fern && fernOffen() ? FERN_HOLEN - 500 : 30000);
  const f = fern && fernOffen() && dran(fern) ? fern : ferne.filter(dran).sort((a, b) => alt(b) - alt(a))[0];
  if (f) {
    f.geholt = t; const vorher = stand(f).art;
    try {
      const r = await fetch('/api/flug?hex=' + encodeURIComponent(f.hex)), a = r.ok && (await r.json()).ac[0];
      // Funkt die Maschine ein anderes Rufzeichen, ist sie schon auf dem nächsten Flug. Fehlt es, war nur der Empfang zu dünn: weiter derselbe
      if (a && [f.cs, ''].includes((a.flight || '').trim())) { const p = punktAus(a); if (!p.boden && f.letzte.gs > 60) { if (a.gs == null) p.gs = f.letzte.gs; if (a.track == null) p.kurs = f.letzte.kurs; } if (p.zeit > f.letzte.zeit) { f.letzte = p; spurPunkt(f, p); } }
    } catch (e) { /* kein Netz: stand() schätzt weiter */ }
    if (f === fern && fernOffen()) holeSpur(f);
    if (ferne.includes(f) && (Date.now() - gemerkt > 600000 || stand(f).art !== vorher)) merkeFern();      // damit ein Neustart nicht bei null anfängt
    if (!schau) fuelleFern();
  }
  if (lauf === fernLauf) { clearTimeout(fernZeit); fernZeit = setTimeout(holeFern, 4000); }
}
function fuelleFernListe(){
  $('fernBox').hidden = !ferne.length; const box = $('fernZeilen'); while (box.children.length > ferne.length) box.lastChild.remove();
  ferne.forEach((f, i) => {
    let z = box.children[i]; if (!z) { z = document.createElement('div'); z.className = 'fzeile'; z.innerHTML = '<button class="zeile" type="button"><div class="logo"></div><div><span></span><small></small></div><div class="rechts"><span></span><small></small></div></button><button class="fzzu" type="button">×</button>'; box.append(z); }
    const s = stand(f), r = s.r || f.route, [b, x] = z.children, da = s.art === 'gelandet', boden = s.art === 'boden'; z._f = f; x.setAttribute('aria-label', fernNr(f) + ' nicht mehr verfolgen');
    logo(b.firstChild, { cs: f.cs, typ: f.typ, desc: f.desc, reg: f.reg, hex: f.hex }); setze(b.children[1].firstChild, fernNr(f)); setze(b.children[1].lastChild, r ? `${code(r.origin)} → ${code(r.destination)}` : 'Route unbekannt');
    b.children[1].firstChild.className = s.art === 'live' ? 'funkt' : ''; setze(b.lastChild.firstChild, da ? 'Gelandet' : boden ? 'Am Boden' : s.art === 'verloren' ? 'Kein Signal' : s.min != null ? dauer(s.min) : z0.format(Math.round(s.h / 10) * 10) + ' m'); setze(b.lastChild.lastChild, da || boden ? typKurz(f) : s.min != null ? 'Ankunft ' + uhr(s.min) : typKurz(f));
  });
}
function fuelleFern(){
  if (zustand === 'liste') return fuelleFernListe(); if (!fern || !fernOffen()) return;
  const s = stand(fern), K = A.fern, r = s.r || s.art === 'boden' && fern.route || null, p = { cs: fern.cs, typ: fern.typ, desc: fern.desc, reg: fern.reg, hex: fern.hex }, nr = fernNr(fern), st = fernText(s);
  $('fernWahl').firstElementChild.style.visibility = ohneModell(fern) ? 'hidden' : '';
  $('fernWahl').querySelectorAll('.fwahl button').forEach(b => b.classList.toggle('an', b.dataset.v === (istWeit() ? 'weit' : 'fern')));
  if (istWeit()) return fuelleWeit(s);
  if (zustand !== 'fern') return;
  logo(K.querySelector('.logo'), p); setze(K.querySelector('.nr'), nr); setze(K.querySelector('.fsub'), [typName(p), fern.reg].filter(Boolean).join(' · '));
  const c = K.querySelector('.codes'), o = K.querySelector('.orte'), a = r ? [code(r.origin), code(r.destination)] : [typName(p) || 'Unbekannt', ''];
  c.className = 'codes' + (!r ? a[0].length > 16 ? ' ohne laenger' : ' ohne' : a.join('').length > 6 ? ' lang' : '');
  [0, 1].forEach(i => { setze(c.children[i], a[i]); setze(o.children[i], r ? stadt(i ? r.destination : r.origin) : i ? '' : 'Route unbekannt'); });
  const box = K.querySelector('.weg'), b = box.offsetWidth, k = 52 * u; box.style.visibility = r ? '' : 'hidden';
  box.querySelector('svg').style.transform = `translateX(${((b - k) * s.anteil).toFixed(1)}px)`; box.querySelector('u').style.transform = `translateX(${(((b - k) * s.anteil + k / 2) / b * 100 - 100).toFixed(2)}%)`;
  const sym = K.querySelector('.symbol'), art = s.art === 'gelandet' || (s.art === 'live' && s.vs < -2.5) ? 'landung' : s.art === 'live' && s.vs > 2.5 ? 'start' : 'reise'; if (sym._s !== art) { sym._s = art; sym.innerHTML = LAGE_SVG[art]; }
  setze(K.querySelector('.lage span'), st);
  const w = K.querySelectorAll('.wert b'), da = s.art === 'gelandet';
  wert(w[0], da || s.art === 'boden' ? 'Boden' : z0.format(Math.round(s.h / 10) * 10) + ' m', 7); wert(w[1], da ? '0 km' : s.rest != null ? km(s.rest) : '–', 7); wert(w[2], s.min != null ? uhr(s.min) : '–', 8); w[2].nextElementSibling.hidden = s.min == null;
  welt2.zeige(fern, s, { W, H, u, dunkel, spur: spurVon(fern).ps, zeiten: true, kipp: 38, bogen: 95 * u, rahmen: [700 * u, 130 * u, W - 90 * u, H - 260 * u], sperre: (x, y) => x < 640 * u || y > H - 230 * u });
}
// Der verfolgte Flug als großes Flugzeug: gleiche Ansicht wie beim Flug über dir, im Hintergrund die Weltkarte mit seiner Strecke
function fuelleWeit(s){
  const hex = 'fern-' + fern.hex + fern.cs; if (!weitP || weitP.hex !== hex) weitP = { hex };
  const p = Object.assign(weitP, { cs: fern.cs, reg: fern.reg, typ: fern.typ, desc: fern.desc, gs: s.art === 'gelandet' || s.art === 'boden' ? 0 : s.gs, vs: s.vs, kurs: s.kurs }), r = s.r || s.art === 'boden' && fern.route || null, K = A.gross, nr = fernNr(fern), kurz = typKurz(p) || 'Flugzeug';
  const unten = s.art === 'gelandet' || s.art === 'boden', al = gross.daten.airlines[p.cs.slice(0, 3)], airline = al && al.name || fern.route && fern.route.airline || nr, hoehe = unten ? 'Am Boden' : z0.format(Math.round(s.h / 10) * 10) + ' m', tempo = z0.format(unten ? 0 : p.gs * 3.6) + ' km/h';
  const w = s.rest != null ? { rest: s.rest, weg: s.weg } : null, fernVonDir = abstand(S.lat, S.lon, s.ort.lat, s.ort.lon).d;
  gross.zeige({ p, l: s, r, name: typName(p) || 'Flugzeug', von: r ? [code(r.origin), stadt(r.origin)] : [airline.slice(0, 18), 'Route unbekannt'], nach: r ? [code(r.destination), stadt(r.destination)] : [kurz, ''], anteil: r ? s.anteil : null, status: s.art === 'live' && s.min > 2 && !(s.h < 2500 && s.vs > 2.5) ? `Landet um ${uhr(s.min)}` : fernText(s), phase: unten ? 'boden' : s.art === 'live' ? phase(p, s, w) : 'reise', werte: [
    ['Noch', s.rest != null ? km(s.rest) : ''], ['Höhe', hoehe], ['Tempo', tempo], [p.vs < -.5 ? 'Sinkt' : 'Steigt', unten ? '' : (Math.abs(p.vs) < .5 ? '0' : z1.format(Math.abs(p.vs))) + ' m/s'],
    ['Ankunft, deine Zeit', s.min != null ? uhr(s.min) : ''], ['Geflogen', s.weg != null ? km(s.weg) : ''], ['Strecke', r ? km(abstand(r.origin.lat, r.origin.lon, r.destination.lat, r.destination.lon).d) : ''], ['Weg von dir', km(fernVonDir)]].filter(x => x[1]) });
  logo(K.children[0], p); const [o, n, m] = K.children[1].children;
  setze(o.children[0], r ? airline : nr); setze(n.children[0], s.min != null ? `Noch ${dauer(s.min)}` : s.rest != null && !unten ? `Noch ${km(s.rest)}` : unten && r ? s.art === 'gelandet' ? 'Gelandet' : 'Vor dem Start' : `${km(fernVonDir)} entfernt`); setze(n.children[1], hoehe);
  setze(m.children[0], r ? `${kurz} · ${nr}` : fern.reg); setze(m.children[1], tempo);
  pruefeBild(); welt3.zeige(fern, s, { W, H, u, dunkel, spur: spurVon(fern).ps, kipp: 56, bogen: 62 * u, zielOben: true, rahmen: ohneBild ? [200 * u, 318 * u, W - 130 * u, H - 270 * u] : [400 * u, 250 * u, W - 90 * u, H - 388 * u],
    // Städtenamen nur, wo weder Kopfzeile, Insel noch das große Flugzeug liegen
    sperre: (x, y, nah) => y < 205 * u || y > H - 235 * u || y < 245 * u && (x < 400 * u || x > W - 350 * u) || !nah && !ohneBild && (y > 418 * u || y > 235 * u && x < 150 * u + (y - 240 * u) * 1.35) });
}
const fernHinweis = t => { const d = document.createElement('div'); d.className = 'hinweis'; d.textContent = t; $('fernTreffer').replaceChildren(d); };
// Steht er gerade am Himmel? Das sagt das Schild rechts im Treffer.
const LIVE = { live: ['Live', 'an'], boden: ['Am Boden', 'boden'], gelandet: ['Am Boden', 'boden'], weg: ['Nicht live', ''], sucht: ['Sucht …', ''], unklar: ['Unklar', ''] };
function fernKarte(j, a, route, ohne = 'weg'){
  const s = a && stand({ route, letzte: punktAus(a) }), p = a ? { cs: (a.flight || '').trim(), typ: a.t || '', desc: a.desc || '', reg: a.r || '', hex: a.hex } : { cs: route && route.icao || j.nr, typ: '', desc: '', reg: '', hex: '' };
  const b = document.createElement(a ? 'button' : 'div'), [text, art] = s ? LIVE[s.art] || ['Kein Signal', ''] : LIVE[ohne], r = s && s.r || route;
  b.className = 'zeile treffer'; b.innerHTML = '<div class="logo"></div><div><span></span><small></small></div><div class="rechts"><span class="live"></span><small></small></div>'; logo(b.firstChild, p);
  b.children[1].firstChild.textContent = j.sicher || !a ? fernNr(j) : p.cs; b.children[1].lastChild.textContent = !j.sicher && a ? typName(p) : r ? `${code(r.origin)} → ${code(r.destination)}` : a ? typName(p) : 'Strecke unbekannt';
  const l = b.lastChild; l.firstChild.textContent = text; l.firstChild.className = 'live ' + art; l.lastChild.textContent = s && s.art === 'live' && s.min != null ? 'Ankunft ' + uhr(s.min) : a ? typKurz(p) : '';
  if (a) b.onclick = () => verfolge(a, j.sicher && route && route.iata || j.nr, route); return b;
}
function fernZeig(teile){ $('fernTreffer').replaceChildren(...teile.map((t, i) => { if (typeof t !== 'string') return t; const d = document.createElement('div'); d.className = 'hinweis'; d.textContent = t; return d; })); offenSeit = Date.now(); }
// Zwei Flughäfen statt einer Nummer: alle zeigen, die gerade auf der Strecke fliegen
async function sucheStrecke(von, nach){
  const nr = ++fernSucht, da = () => nr === fernSucht; $('nummer').blur(); fernHinweis(`Suche alle Flüge ${von} → ${nach} …`);
  const frag = async mehr => { const r = await fetch(`/api/strecke?von=${von}&nach=${nach}${mehr}`); if (!r.ok) throw r.status; return r.json(); };
  let da0 = null; const zeig = (j, weg) => { fernZeig([`${weg}: ${j.ac.length === 1 ? 'ein Flug' : j.ac.length + ' Flüge'} unterwegs. Tippen zum Verfolgen.`, ...j.ac.map(a => { const n = a.route.iata || (a.flight || '').trim(); return fernKarte({ nr: n, sicher: true }, a, { ...a.route, iata: n }); })]); da0 = $('fernTreffer').firstChild; };
  try {
    const j = await frag(''); if (!da()) return; if (j.fehlt) return fernHinweis(`Den Flughafen ${j.fehlt.join(' und ')} kenne ich nicht.`);
    const weg = `${stadt(j.von)} → ${stadt(j.nach)}`; if (!j.bekannt) return fernHinweis(`${weg}: Dazu kenne ich keinen Direktflug.`);
    if (j.ac.length) zeig(j, weg);
    // Zweiter Blick: Flüge derselben Airlines, deren Rufzeichen in keiner Liste stehen
    const m = await frag('&mehr=1').catch(() => j); if (!da()) return;
    if (m.ac.length > j.ac.length) { if (!da0 || da0 === $('fernTreffer').firstChild) zeig(m, weg); }
    else if (!j.ac.length) fernHinweis(m.ganz ? `${weg}: Gerade ist keiner zu sehen. Über dem Meer und in dünn besiedelten Gegenden fehlt oft der Empfang.` : 'Flugdaten gerade nicht erreichbar, versuch es gleich nochmal.');
  } catch (e) { if (da() && e === 400) fernHinweis('Bitte zwei verschiedene Flughäfen eingeben, z. B. FRA JFK'); else if (da() && !da0) fernHinweis('Die Strecke konnte ich gerade nicht absuchen, versuch es gleich nochmal.'); }
  finally { if (da()) { fernSucht = 0; offenSeit = Date.now(); fernAufraeumen(); } }
}
function fernAufraeumen(){ const k = $('fernTreffer').firstChild; setTimeout(() => { if (k && k === $('fernTreffer').firstChild && !fernSucht) $('fernTreffer').textContent = ''; }, 120000); }
async function sucheFlug(){
  const paar = $('nummer').value.trim().toUpperCase().match(/^([A-Z]{3,4})(?:\s*[-–>→/,]\s*|\s+(?:NACH\s+)?)([A-Z]{3,4})$/) || $('nummer').value.trim().toUpperCase().match(/^([A-Z]{3})([A-Z]{3})$/);
  if (paar) return sucheStrecke(paar[1], paar[2]);
  const t = $('nummer').value.trim(), nr = ++fernSucht, da = () => nr === fernSucht; offenSeit = Date.now(); if (t.length < 3) { fernSucht = 0; return fernHinweis('Bitte eine Flugnummer oder Strecke eingeben, z. B. LH 400 oder FRA JFK'); }
  $('nummer').blur(); fernHinweis('Suche weltweit …'); const frag = async mehr => { const r = await fetch('/api/suche?q=' + encodeURIComponent(t) + mehr); if (r.status === 400) return null; if (!r.ok) throw 0; return r.json(); };
  let karte = null;
  try {
    let j = await frag(''); if (!da()) return; if (!j) return fernHinweis('Das kenne ich nicht. Beispiele: LH 400 oder FRA JFK');
    if (j.sicher && j.ac.length) {
      const a = j.ac[0], w = j.route || await routeVon(a), r = w && w.found ? w : null; if (!da()) return; const k = fernKarte(j, a, r), los = document.createElement('button'); los.className = 'knopf breit'; los.type = 'button'; los.textContent = 'Verfolgen'; los.onclick = k.onclick;
      return fernZeig([k, los]);
    }
    if (j.sicher ? false : !j.bekannt) return fernHinweis(`Zu ${fernNr(j)} kenne ich keinen Flug. Stimmt die Nummer?`);
    const j0 = j; karte = o => fernKarte(j0, null, j0.route, o); const tipp = 'Er funkt gerade nicht: noch nicht gestartet, schon gelandet oder über dem Meer ohne Empfang.';
    if (!j.weiter) return fernZeig([karte(), tipp]);
    fernZeig([karte('sucht'), 'Unter dieser Nummer funkt er nicht. Ich suche noch auf der Strecke …']);
    j = await frag('&strecke=1'); if (!da()) return;
    if (j && j.ac.length) return fernZeig([`${fernNr(j)} funkt nicht unter dieser Nummer. ${j.ac.length === 1 ? 'Auf der Strecke fliegt gerade der hier. Ist er das?' : 'Auf der Strecke fliegen gerade diese. Welcher ist es?'}`, ...j.ac.map(a => fernKarte(j, a, j.route))]);
    fernZeig([karte(j && j.ganz ? 'weg' : 'unklar'), j && j.ganz ? tipp : 'Er funkt nicht unter dieser Nummer. Die Strecke konnte ich nicht ganz absuchen, versuch es gleich nochmal.']);
  } catch (e) { if (da()) fernZeig(karte ? [karte('unklar'), 'Die Strecke konnte ich nicht absuchen, versuch es gleich nochmal.'] : ['Flugdaten gerade nicht erreichbar. Ob er live ist, weiß ich deshalb nicht.']); }
  finally { if (da()) { fernSucht = 0; offenSeit = Date.now(); fernAufraeumen(); } }
}
const routeVon = a => fetch('/api/route?cs=' + encodeURIComponent((a.flight || '').trim())).then(r => r.ok ? r.json() : null).catch(() => null);
$('nummerLos').onclick = sucheFlug; $('nummer').onkeydown = e => { offenSeit = Date.now(); if (e.key === 'Enter') { e.preventDefault(); sucheFlug(); } };
$('fernWahl').firstElementChild.onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.v === zustand) return; if (!schau) try { localStorage.setItem('fernArt', b.dataset.v); } catch (e) { /* gesperrt */ } zeigeA(b.dataset.v); };
$('fernZeilen').onclick = e => { const z = e.target.closest('.fzeile'); if (!z) return; if (e.target.closest('.fzzu')) return fernWeg(z._f); fern = z._f; zeigeA(fernArt()); holeSpur(fern); holeFern(); };
$('routeLos').onclick = zeigeRoute;
$('fernZu').onclick = $('weitZu').onclick = () => schau ? schauEnde() : fernEnde();

// ---------- Finger ----------
const finger = new Map(); let geste = null;
function tippen(el, los){                                 // Wischen und Tippen auf einer Insel
  let s = null;
  el.addEventListener('pointerdown', e => { s = { x: e.clientX, y: e.clientY }; offenSeit = Date.now(); });
  el.addEventListener('pointerup', e => { if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y, g = Math.hypot(dx, dy); s = null; los(g < 16 * u ? 'tipp' : Math.abs(dx) > 50 * u && Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'links' : 'rechts') : Math.abs(dy) > 50 * u ? (dy < 0 ? 'hoch' : 'runter') : '', e); });
  el.addEventListener('pointercancel', () => { s = null; });
}
function fliegerBei(e, bd){                              // nächster Flieger auf der Karte unter dem Finger
  const c = kam.ziel(), k = Math.exp(c.lk); let best = null;
  for (const p of flieger.values()) if (p.el) { const l = lage(p), d = Math.hypot((l.x - c.cx) * k + c.fx - e.clientX, (l.y - c.cy) * k + c.fy - e.clientY); if (d < bd) { bd = d; best = p; } }
  return best;
}
// Beim großen Flugzeug liegt die Karte dahinter: ein Tipp auf ein Symbol wählt diesen Flieger
function tippKarte(art, e){ if (art !== 'tipp' || schau || !istGross() || !e) return false; const p = fliegerBei(e, 42 * u); if (!p || p.hex === held) return false; waehle(p.hex, true); return true; }
function blaettern(art){ if (schau) return schritt(schau.i + (art === 'links' ? 1 : -1)); const l = unterwegs(), i = l.findIndex(x => x.p.hex === held), n = l.length; if (n > 1 || n && i < 0) waehle(l[art === 'links' ? (i + 1) % n : (Math.max(i, 0) + n - 1) % n].p.hex, true, art === 'links' ? 1 : -1); }
tippen($('a'), art => {
  if ((zustand === 'fern' || istWeit()) && (art === 'links' || art === 'rechts')) return fernBlaettern(art);
  if (['liste', 'einst', 'musik', 'fern'].includes(zustand)) return;
  if (istWeit()) { if (art) zeigeA(zustand === 'weit' ? 'weitdaten' : 'weit'); return; }
  if (art === 'links' || art === 'rechts') blaettern(art);
  else if (zustand === 'ruhig') return;
  else if (istGross()) { if (art) zeigeA(zustand === 'gross' ? 'daten' : 'gross'); }      // ein Tipp: alle Daten, noch einer: zurück
  else if (art === 'hoch') zeigeA(zustand === 'mehr' ? 'karte' : zustand === 'karte' ? heim() === 'gross' ? 'gross' : 'pille' : 'pille');
  else if (art === 'tipp' || art === 'runter') zeigeA(zustand === 'karte' ? 'mehr' : 'karte');
});
const aufGross = (art, e) => tippKarte(art, e) || (istWeit() && (art === 'links' || art === 'rechts') ? fernBlaettern(art) : istWeit() ? art && zeigeA(zustand === 'weit' ? 'weitdaten' : 'weit') : art === 'links' || art === 'rechts' ? blaettern(art) : art && zeigeA(zustand === 'gross' ? 'daten' : 'gross'));
tippen($('gross'), (art, e) => { if (kartenzug > Date.now()) return; if (art === 'tipp' && zoomAn()) { flugHer(); return; } aufGross(art, e); });
function flugHer(){ offenSeit = Date.now(); if (istWeit()) welt3.zurueck(); else { frei = 0; folge(true); } zoomKlasse(); }      // vom selbst gewählten Ausschnitt zurück zum Flugzeug
$('flugHer').onclick = flugHer;

// ---------- Karte hinter dem Flugzeug und Weltkarte: zwei Finger zoomen, danach einer schiebt ----------
const FREI = 15000;                                        // so lange bleibt ein selbst gewählter Ausschnitt ohne Berührung stehen
let kartenzug = 0;                                         // bis dahin gehören die Finger der Karte, nicht dem Wischen
const zoomAn = () => istWeit() ? !!welt3.frei : istGross() && frei > Date.now();
function zoomKlasse(){ const z = zoomAn(); document.body.classList.toggle('zoomAn', z); document.body.classList.toggle('kartFrei', !schau && (z || frei > Date.now() && !!held && ['karte', 'pille'].includes(zustand))); }      // herangezoomt macht das große Flugzeug Platz
const nahKarte = {                                         // die Karte um dich herum, gleiche Handgriffe wie bei der Weltkarte
  nimm(ps){ finger.clear(); ps.forEach((p, i) => finger.set('k' + i, p)); },
  greif(ps){ this.nimm(ps); geste = { weit: 999, spur: geste ? geste.spur : [] }; packe(); }, zieh(ps){ this.nimm(ps); if (!malen) malen = requestAnimationFrame(ziehe); }, los(){ finger.clear(); const g = geste; geste = null; if (g) schwung(g); },
  rad(x, y, f){ const c = kam.ziel(), gr = grenzen(), k = Math.exp(c.lk), lk = Math.max(gr.min, Math.min(gr.max, c.lk + Math.log(f))), k2 = Math.exp(lk); frei = Date.now() + FREI; kam.setze({ cx: (x - c.fx) / k + c.cx - (x - c.fx) / k2, cy: (y - c.fy) / k + c.cy - (y - c.fy) / k2, lk }); welt._steht = -1; zeigeWelt(); }
};
function kartenFinger(el, ziel, schiebt){                  // schiebt(): darf schon ein Finger allein die Karte bewegen?
  const fi = new Map(); let an = null, start = null; const ps = () => [...fi.values()].slice(0, 2), rahmen = () => { kartenzug = Date.now() + 350; offenSeit = Date.now(); zoomKlasse(); };
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; fi.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fi.size === 1) start = { x: e.clientX, y: e.clientY }; if (fi.size > 1 && ziel()) { an = an || ziel(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* schon weg */ } an.greif(ps()); rahmen(); } });
  el.addEventListener('pointermove', e => {
    if (!fi.has(e.pointerId)) return; fi.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!an && fi.size === 1 && ziel() && schiebt() && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12 * u) { an = ziel(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* schon weg */ } an.greif(ps()); }
    if (an) { an.zieh(ps()); rahmen(); }
  });
  const auf = e => { if (!fi.delete(e.pointerId) || !an) return; rahmen(); if (fi.size) return an.greif(ps()); an.los(); an = null; };
  el.addEventListener('pointerup', auf); el.addEventListener('pointercancel', auf);
  // Mac: scrollen oder auf dem Trackpad auf- und zuziehen
  const um = (x, y, f) => { const z = ziel(); if (z) { offenSeit = Date.now(); z.rad(x, y, f); zoomKlasse(); } };
  el.addEventListener('wheel', e => { e.preventDefault(); um(e.clientX, e.clientY, Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 20 : 1))) * (e.ctrlKey ? .012 : .004))); }, { passive: false });
  let sc = 1; el.addEventListener('gesturestart', e => { e.preventDefault(); sc = 1; }); el.addEventListener('gesturechange', e => { e.preventDefault(); if (!fi.size) um(e.clientX, e.clientY, e.scale / sc); sc = e.scale; });
}
kartenFinger($('fern'), () => zustand === 'fern' && welt2, () => true);
kartenFinger($('gross'), () => zustand === 'weit' ? welt3 : zustand === 'gross' && !schau ? nahKarte : null, () => zoomAn());
welt.addEventListener('wheel', e => { e.preventDefault(); offenSeit = Date.now(); nahKarte.rad(e.clientX, e.clientY, Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .012 : .004))); zoomKlasse(); }, { passive: false });
$('zeilen').onclick = e => { const z = e.target.closest('.zeile'); if (z) { const hex = z.dataset.hex; if (hex !== held) { held = hex; wegP = null; } gewaehlt = Date.now(); frei = 0; gehe('flug'); maleFlieger(); folge(true); } };

function griff(){ const f = [...finger.values()], m = { x: f.reduce((s, a) => s + a.x, 0) / f.length, y: f.reduce((s, a) => s + a.y, 0) / f.length }; return { ...m, w: f.length > 1 ? Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y) : 0 }; }
function packe(){ const c = kam.bei(jetzt()), g = griff(), k = Math.exp(c.lk); kam.setze(c); kamEnde = 0; geste = { ...(geste || { weit: 0 }), lk: c.lk, w: g.w, px: (g.x - c.fx) / k + c.cx, py: (g.y - c.fy) / k + c.cy, x: g.x, y: g.y }; }
welt.addEventListener('pointerdown', e => { welt.setPointerCapture(e.pointerId); finger.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (finger.size === 1) geste = { weit: 0, sx: e.clientX, sy: e.clientY, spur: [] }; packe(); });
let malen = 0;
welt.addEventListener('pointermove', e => {
  if (!finger.has(e.pointerId) || !geste) return; finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
  geste.weit = Math.max(geste.weit, Math.hypot(e.clientX - geste.sx, e.clientY - geste.sy)); if (geste.weit < 12 * u) return;
  if (!malen) malen = requestAnimationFrame(ziehe);
});
function ziehe(){
  malen = 0; if (!geste || !finger.size) return; frei = Date.now() + FREI; offenSeit = Date.now();
  const g = griff(), gr = grenzen(), c = kam.ziel(), lk = Math.max(gr.min, Math.min(gr.max, g.w && geste.w ? geste.lk + Math.log(g.w / geste.w) : geste.lk)), k = Math.exp(lk);
  const halt = v => Math.max(-60000, Math.min(60000, v));
  const n = { cx: halt(geste.px - (g.x - c.fx) / k), cy: halt(geste.py - (g.y - c.fy) / k), lk };
  geste.spur.push({ t: performance.now(), ...n }); if (geste.spur.length > 6) geste.spur.shift();
  kam.setze(n); zeigeWelt(true); zoomKlasse();
}
function los(e){
  if (!finger.delete(e.pointerId) || !geste) return; if (finger.size) return packe();
  const g = geste; geste = null;
  if (g.weit < 12 * u) {
    const best = fliegerBei(e, 60 * u);
    if (best) { if (PANEL.includes(zustand)) gehe('flug'); waehle(best.hex, true); } else if (PANEL.includes(zustand)) gehe('flug'); else if (zustand === 'karte') zeigeA('pille'); else if (zustand === 'pille') zeigeA('karte');
    return;
  }
  schwung(g);
}
function schwung(g){                                       // Schwung mitnehmen
  const a = g.spur[0], b = g.spur[g.spur.length - 1];
  if (a && b && b.t - a.t > 8 && performance.now() - b.t < 80) { const f = 160 / (b.t - a.t); fahre({ cx: b.cx + (b.cx - a.cx) * f, cy: b.cy + (b.cy - a.cy) * f, lk: b.lk }, { resp: .6, damp: 1 }); }
  else { welt._steht = -1; zeigeWelt(); }
}
welt.addEventListener('pointerup', los); welt.addEventListener('pointercancel', e => { geste = geste && { ...geste, weit: 999, spur: [] }; los(e); });

// ---------- Einstellungen ----------
function wahl(id, werte, feld){
  const box = $(id); box.innerHTML = werte.map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('');
  const an = () => box.querySelectorAll('button').forEach(b => b.classList.toggle('an', b.dataset.v === String(S[feld]))); an();
  box.onclick = e => { const b = e.target.closest('button'); if (b) { speichere({ [feld]: isNaN(b.dataset.v) ? b.dataset.v : +b.dataset.v }); an(); } };
}
// Umkreis frei einstellbar, 1 bis 80 km in Schritten von 0,1. Die Bahn ist gestaucht: kleine Werte bekommen mehr Platz.
const zeigeRegler = {};
const RAD = { rund: x => Math.round(Math.max(1, Math.min(80, x)) * 10) / 10, zu: v => Math.log(v) / Math.log(80), von: t => 80 ** t, form: v => z1.format(v) + ' km', schritt: .1, schnell: 10 };
// Blickrichtung in Grad, läuft im Kreis: 359 und 0 liegen nebeneinander
const BLICK = { rund: x => (Math.round(x) % 360 + 360) % 360, zu: v => v / 359, von: t => t * 359, form: v => `${RICHT[Math.round(v / 45) % 8]} · ${v}°`, schritt: 1, schnell: 5 };
function regler(id, { rund, zu, von, form, schritt: weite, schnell }){
  const [weniger, bahn, mehr] = $(id).children, [zahl, linie, punkt] = bahn.children;
  let v = S[id], zieht = false, tick = 0, spaeter = 0;
  const male = () => { const t = zu(v), b = bahn.clientWidth - 64 * u;
    setze(zahl, form(v)); bahn.setAttribute('aria-valuetext', form(v)); linie.firstChild.style.transform = `scaleX(${t})`; punkt.style.transform = `translateX(${t * b}px)`; };
  const merke = () => { clearTimeout(spaeter); spaeter = 0; if (v !== S[id]) speichere({ [id]: v }); };
  const aus = e => { const r = bahn.getBoundingClientRect(), t = Math.max(0, Math.min(1, (e.clientX - r.left - 32 * u) / (r.width - 64 * u))); v = rund(von(t)); offenSeit = Date.now(); male(); };
  bahn.onpointerdown = e => { bahn.setPointerCapture(e.pointerId); zieht = true; aus(e); };
  bahn.onpointermove = e => { if (zieht) aus(e); };
  bahn.onpointerup = bahn.onpointercancel = () => { if (zieht) { zieht = false; merke(); } };
  const schritt = d => { v = rund(v + d); offenSeit = Date.now(); male(); clearTimeout(spaeter); spaeter = setTimeout(merke, 600); };
  bahn.onkeydown = e => { const d = { ArrowLeft: -weite, ArrowDown: -weite, ArrowRight: weite, ArrowUp: weite }[e.key]; if (d) { e.preventDefault(); schritt(d); } };
  for (const [k, d] of [[weniger, -weite], [mehr, weite]]) {       // tippen: ein Schritt, halten: läuft weiter und wird schneller
    const halt = () => { clearTimeout(tick); tick = 0; };
    k.onpointerdown = e => { k.setPointerCapture(e.pointerId); schritt(d); let n = 0; const lauf = () => { schritt(++n > 25 ? d * schnell : d); tick = setTimeout(lauf, 70); }; halt(); tick = setTimeout(lauf, 450); };
    k.onpointerup = k.onpointercancel = halt;
  }
  zeigeRegler[id] = () => { if (!zieht && !spaeter) v = S[id]; male(); }; male();
}
// Ist die Karte gedreht, zeigt ein kleines N am eigenen Punkt, wo Norden liegt
function zeigeNord(){ $('nord').hidden = !S.blick; $('nord').style.transform = `rotate(${-S.blick}deg)`; $('nord').firstChild.style.transform = `rotate(${S.blick}deg)`; }
function speichere(neu, vomServer){
  const ort = 'lat' in neu || 'blick' in neu; Object.assign(S, neu); for (const k in zeigeRegler) if (k in neu) zeigeRegler[k](); zeigeNord();
  if (!DEMO && !vomServer) fetch('/api/einstellungen', { ...POST, body: JSON.stringify(neu) }).catch(() => {});
  if (ort) { for (const p of flieger.values()) if (p.el) p.el.remove(); flieger.clear(); held = null; if (zustand !== 'einst') zeigeA('ruhig'); ladeKarten(); }
  if ('ansicht' in neu) { $('ansicht').querySelectorAll('button').forEach(b => b.classList.toggle('an', b.dataset.v === S.ansicht)); if (vomServer && ['karte', 'gross'].includes(zustand) && flieger.get(held)) zeigeA(heim()); if (Object.keys(neu).length === 1) return; }
  if ('modus' in neu) { stimmung(); if (Object.keys(neu).length === 1) return; }
  hole(); frei = 0; folge(true);
}
let suche = 0, sucheNr = 0;
const treffer = $('treffer'), hinweis = t => { treffer.innerHTML = ''; const d = document.createElement('div'); d.className = 'hinweis'; d.textContent = t; treffer.append(d); };
// Beim Tippen schnelle Vorschläge, mit Enter gründlich (auch über OpenStreetMap)
function sucheOrt(t, ganz){
  const nr = ++sucheNr, aktuell = () => nr === sucheNr && $('ort').value.trim() === t; if (ganz) hinweis('Suche …');
  fetch('/api/ort?q=' + encodeURIComponent(t) + (ganz ? '&ganz=1' : '')).then(r => r.json()).then(l => {
    if (!aktuell()) return;
    if (!Array.isArray(l)) return hinweis(ganz ? 'Suche gerade nicht erreichbar, gleich nochmal versuchen' : 'Enter drücken zum Suchen');
    if (!l.length) return hinweis(ganz ? 'Nichts gefunden' : 'Enter drücken zum Suchen');
    treffer.textContent = '';
    l.forEach((o, i) => { const b = document.createElement('button'); b.className = 'zeile'; b.textContent = o.name; b.onclick = () => { treffer.textContent = ''; $('ort').value = ''; $('ort').placeholder = o.name; $('ort').blur(); gehe('flug'); speichere({ lat: o.lat, lon: o.lon, ort: o.name }); }; treffer.append(b); blendeEin(b, { warte: i * 30 }); });
  }).catch(() => aktuell() && hinweis('Kein Internet'));
}
$('ort').oninput = () => { clearTimeout(suche); const t = $('ort').value.trim(); if (t.length < 3) { sucheNr++; treffer.textContent = ''; return; } if (!treffer.querySelector('button')) hinweis('Suchen tippen …'); suche = setTimeout(() => sucheOrt(t, false), 450); };
$('ort').onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); clearTimeout(suche); const t = $('ort').value.trim(); if (t.length > 1) sucheOrt(t, true); };
$('ortSuchen').onclick = () => { clearTimeout(suche); const t = $('ort').value.trim(); if (t.length > 1) { $('ort').blur(); sucheOrt(t, true); } else hinweis('Bitte Straße oder Ort eingeben'); };
$('ortAuto').onclick = () => {
  clearTimeout(suche); $('ort').blur(); hinweis('Orte über Netzwerk …');
  fetch('/api/autoort').then(r => { if (!r.ok) throw 0; return r.json(); }).then(o => {
    $('ort').value = ''; $('ort').placeholder = o.ort;
    hinweis(`Erkannt (ca. Stadt): ${o.ort}. Für genaue Straße oben eintippen.`);
    speichere({ lat: o.lat, lon: o.lon, ort: o.ort });
  }).catch(() => hinweis('Automatische Ortung gerade nicht erreichbar'));
};

// ---------- Vorschau ----------
// Geführte Runde mit gestellten Flügen (schau.js). Speichert nichts und kehrt am Ende von selbst zu den echten Flügen zurück.
let schauModul = null, schauUhr = 0, schauNr = 0, vorFern = null;
async function schauStart(){
  if (schau) return; try { schauModul = schauModul || await import('./schau.js'); } catch (e) { return; }
  if (schau) return; vorFern = fern; clearTimeout(fernZeit); frei = 0; document.body.classList.add('schauAn'); schritt(0);
}
function leereFlieger(){ for (const p of flieger.values()) if (p.el) p.el.remove(); flieger.clear(); if (schau) for (const cs of schau.teile.keys()) routen.delete(cs); }
function schritt(i){
  const L = schauModul.STATIONEN; if (i >= L.length) return schauEnde(); i = Math.max(0, i); clearTimeout(schauUhr); leereFlieger();
  const st = L[i], lauf = { t0: Date.now(), nr: ++schauNr }, wege = schauModul.strecken(st);
  schau = { i, st, teile: new Map(wege.map(([cs, , teil]) => [cs, teil])), daten: () => schauModul.daten(st, S, lauf) };
  for (const [cs, r] of wege) routen.set(cs, r);
  fern = st.fern ? st.fern() : null; frei = 0; stimmung(); nimm(schau.daten());
  const hex = flieger.keys().next().value;
  if (istGross() && ['gross', 'daten'].includes(st.zeig)) { waehle(hex, true); zeigeA(st.zeig); }
  else { inselA.fertig(); held = hex; wegP = null; gewaehlt = Date.now(); maleFlieger(); zeigeA(st.zeig); folge(true); }
  offenSeit = Date.now(); takt(); zeigeWelt();
  const b = $('schau'); setze($('schauTitel'), st.titel); setze($('schauText'), st.text); setze($('schauNr'), `Vorschau\n${i + 1} / ${L.length}`);
  const f = $('schauLauf'); f.getAnimations().forEach(a => a.cancel()); f.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: st.s * 1000, fill: 'both' });
  blendeEin(b.firstElementChild, { dy: 10 * u, s: 1 }); const w = L[i + 1]; if (w) { const k = gross.waehleBild({ cs: w.flug.cs, typ: w.flug.typ, reg: w.flug.reg }); if (k) new Image().src = 'flieger/' + k + '.webp'; }
  schauUhr = setTimeout(() => schritt(i + 1), st.s * 1000);
}
function schauEnde(){
  if (!schau) return; clearTimeout(schauUhr); leereFlieger(); schau = null; held = null; gewaehlt = 0; fern = vorFern; vorFern = null; welt2.leeren(); welt3.leeren(); holeFern();
  document.body.classList.remove('schauAn'); stimmung(); gehe('flug'); fuelleListe(); hole();
}
$('schauLos').onclick = schauStart; $('schauZu').onclick = schauEnde; $('schauWeiter').onclick = () => schau && schritt(schau.i + 1);

// ---------- Daten ----------
const DEMOROUTEN = {}; let demo = null, holt = false, holZeit = 0;
async function hole(){
  clearTimeout(holZeit); holZeit = setTimeout(hole, schau ? 1000 : HOLEN); if (holt) return; holt = true; const wo0 = S.lat + '|' + S.lon, schau0 = schau;
  try {
    const r = demo || schau ? null : await fetch(`/api/ac?lat=${S.lat}&lon=${S.lon}&dist=${Math.ceil(Math.max(S.rad * 1.4, Math.min(S.rad * 2.8, 60)) / 1.852)}`);
    if (demo || schau0 || r.ok) { const j = schau0 ? { ac: schau0.daten() } : demo ? { ac: demo() } : await r.json(); if (schau0 === schau && wo0 === S.lat + '|' + S.lon) { nimm(j.ac); takt(); zeigeWelt(); folge(); } }
  } catch (e) { if (!(e instanceof TypeError && /fetch/i.test(e.message))) throw e; } finally { holt = false; }
}
// Touchgeräte bekommen die eigene Tastatur, am Rechner tippt man normal
if (q.get('tastatur') || matchMedia('(pointer: coarse)').matches) tastatur([[$('nummer'), 'flug'], [$('ort'), 'ort']]);
let groesse = 0;
addEventListener('resize', () => { clearTimeout(groesse); groesse = setTimeout(() => {
  if ([$('ort'), $('nummer')].includes(document.activeElement) && innerWidth === W) return;                  // nur die Tastatur ging auf
  const n = kante(innerWidth); messen(); stelleGroessen(); inselA.springe(formA(zustand)); if (n !== N) { N = n; ladeKarten(); } folge(true);
}, 150); });

(async () => {
  if (DEMO) { const d = await import('./demo.js'); Object.assign(DEMOROUTEN, d.ROUTEN); demo = d.start(); }
  else { try { Object.assign(S, await (await fetch('/api/einstellungen')).json()); } catch (e) { /* Startwerte */ } }
  if (q.get('ansicht')) S.ansicht = q.get('ansicht');
  for (const k of ['lat', 'lon', 'rad', 'blick']) if (q.get(k)) S[k] = +q.get(k);
  await Promise.race([document.fonts.load('600 20px Muc').then(() => document.fonts.load('500 20px Muc')).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  $('ort').placeholder = S.ort || 'Straße, Hausnr., Ort';
  regler('rad', RAD); regler('blick', BLICK); zeigeNord();
  wahl('modus', [['auto', 'Auto'], ['hell', 'Hell'], ['dunkel', 'Dunkel']], 'modus'); wahl('ansicht', [['karte', 'Karte'], ['gross', 'Großes Flugzeug']], 'ansicht');
  stimmung(true); kam.setze(ausschnitt()); stelleGroessen(); fuelleListe();
  inselA.nach(formA('ruhig'), AUF); blendeEin(A.ruhig, { warte: 150, dy: 0 });
  ladeKarten(); hole(); setInterval(takt, 1000); zeigeWelt();
  ferne = Array.isArray(S.fluege) ? S.fluege : S.flug ? [S.flug] : []; fern = ferne[0] || null; holeFern();                  // nach einem Neustart weiter verfolgen
  setTimeout(() => { bereitF = true; if (fernAuf && fern && !schau && !fernOffen()) { zeigeA(fernArt()); holeSpur(fern); } else if (!fern) merkeAuf(false); }, 1800);
  if (q.has('vorschau')) setTimeout(schauStart, 1500);
  // Lebenszeichen: Daran erkennt der Wächter, dass eine neue Version wirklich läuft
  const abgleich = async () => {                         // aus der Ferne geänderte Werte übernehmen
    if (DEMO || schau || q.get('lat')) return; const j = await (await fetch('/api/einstellungen')).json(), neu = {};
    for (const k of ['lat', 'lon', 'alt', 'rad', 'modus', 'ansicht', 'blick']) if (k in j && j[k] !== S[k]) neu[k] = j[k];
    if (!Object.keys(neu).length) return; if ('lat' in neu || 'lon' in neu) { neu.lat = j.lat; neu.lon = j.lon; neu.ort = j.ort; $('ort').placeholder = j.ort || ''; } speichere(neu, true);
  };
  setInterval(() => abgleich().catch(() => {}), 30000);
  const puls = () => { setze($('ver'), (window.VERSION || '').slice(0, 12)); fetch('/api/puls', { ...POST, body: JSON.stringify({ version: window.VERSION }) }).catch(() => {}); };
  setTimeout(puls, 4000); setInterval(puls, 30000);
})();
window.FF = { weltkarten: () => [welt2, welt3], zeigeA, gehe, waehle, sichtbar, aufKarte, stufen, sonne, zustand: () => [zustand, reiter, held], kam };
