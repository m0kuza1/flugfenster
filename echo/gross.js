// Ansicht "Großes Flugzeug": die Maschine von der Seite, dahinter die echte Karte mit dir, dem Flieger und Radarringen, oben groß die Strecke.
// Bilder liegen in flieger/<Airline>/<Typ>.webp. Fehlt die Airline, kommt das weiße Blanko, fehlt der Typ, die Draufsicht.
// Kennzeichen, Flagge, Typ und Taufname schreibt die App selbst drauf, die Stellen dafür stehen in flieger/bilder.json.
const NS = 'http://www.w3.org/2000/svg', rad = d => d * Math.PI / 180;
const BILD = { A19N: 'a319', A318: 'a319', A319: 'a319', A320: 'a320', A20N: 'a320neo', A321: 'a321', A21N: 'a321neo', A332: 'a330-200', A333: 'a330-300', A338: 'a330-900', A339: 'a330-900', A342: 'a340-300', A343: 'a340-300', A345: 'a340-600', A346: 'a340-600', A359: 'a350-900', A35K: 'a350-1000', A388: 'a380', A306: 'a300-600f', A30B: 'a300-600f',
  BCS1: 'a220-100', BCS3: 'a220-300', B712: 'b717', B736: 'b737-700', B737: 'b737-700', B738: 'b737-800', B739: 'b737-900', B37M: 'b737-max8', B38M: 'b737-max8', B3XM: 'b737-max9', B39M: 'b737-max9', B744: 'b747-400', B748: 'b747-8', B752: 'b757-200', B753: 'b757-300', B762: 'b767-300', B763: 'b767-300', B764: 'b767-400', B772: 'b777-200', B77L: 'b777-200', B773: 'b777-300er', B77W: 'b777-300er', B788: 'b787-8', B789: 'b787-9', B78X: 'b787-10',
  E170: 'e170', E75L: 'e175', E75S: 'e175', E190: 'e190', E195: 'e195', E290: 'e190-e2', E295: 'e195-e2', E135: 'erj-145', E145: 'erj-145', E45X: 'erj-145', CRJ1: 'crj200', CRJ2: 'crj200', CRJ7: 'crj700', CRJ9: 'crj900', CRJX: 'crj1000', AT43: 'atr42', AT45: 'atr42', AT46: 'atr42', AT72: 'atr72', AT73: 'atr72', AT75: 'atr72', AT76: 'atr72', DH8A: 'dash8-300', DH8B: 'dash8-300', DH8C: 'dash8-300', DH8D: 'dash8-400', SF34: 'saab340', SU95: 'superjet100', C919: 'c919', AJ27: 'c909', C909: 'c909' };
const FRACHT = { a321: 'a321f', 'a330-200': 'a330f', 'a330-300': 'a330f', 'b737-800': 'b737-800f', 'b747-400': 'b747-400f', 'b747-8': 'b747-8f', 'b757-200': 'b757-200f', 'b767-300': 'b767-300f', 'b777-200': 'b777f' };
// Flaggen nach Kennzeichen, nur die einfachen. q = Querstreifen, l = Längsstreifen, k = nordisches Kreuz (Grund, Kreuz, Innenkreuz)
const FLAGGEN = { 'D-': 'q111,d00,fc0', 'PH-': 'qa91f32,fff,1e4785', 'F-': 'l002654,fff,ce1126', 'OE-': 'qc8102e,fff,c8102e', 'OO-': 'l111,fdda25,ef3340', 'LX-': 'qef3340,fff,00a3e0', 'EI-': 'l169b62,fff,ff883e', 'I-': 'l009246,fff,ce2b37', 'SE-': 'k006aa7,fecc02', 'OY-': 'kc8102e,fff', 'OH-': 'kfff,002f6c', 'LN-': 'kba0c2f,fff,00205b', 'TF-': 'k02529c,fff,dc1e35', 'LY-': 'qfdb913,006a44,c1272d', 'ES-': 'q0072ce,111,fff', 'YL-': 'q9e3039,fff,9e3039', 'SP-': 'qfff,dc143c', 'YR-': 'l002b7f,fcd116,ce1126', 'LZ-': 'qfff,00966e,d62612', 'HA-': 'qce2939,fff,477050', 'EC-': 'qaa151b,f1bf00,f1bf00,aa151b', 'HS-': 'qa51931,f4f5f8,2d2a4a,2d2a4a,f4f5f8,a51931', 'PK-': 'qff0000,fff' };
const flagge = reg => { const k = Object.keys(FLAGGEN).find(k => reg.startsWith(k)); return k && FLAGGEN[k]; };
function maleFlagge(f, x, y, w, h){
  const c = f.slice(1).split(',').map(v => '#' + v), n = c.length, r = (a, b, d, e, v) => `<rect x="${(x + a).toFixed(1)}" y="${(y + b).toFixed(1)}" width="${d.toFixed(1)}" height="${e.toFixed(1)}" fill="${v}"/>`;
  if (f[0] === 'q') return c.map((v, i) => r(0, h * i / n, w, h / n + .3, v)).join('');
  if (f[0] === 'l') return c.map((v, i) => r(w * i / n, 0, w / n + .3, h, v)).join('');
  const kreuz = (b, v) => r(w * .36 - b / 2, 0, b, h, v) + r(0, h / 2 - b / 2, w, b, v); return r(0, 0, w, h, c[0]) + kreuz(h * .26, c[1]) + (c[2] ? kreuz(h * .13, c[2]) : '');
}
const EU = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#039"/>` + Array.from({ length: 12 }, (_, i) => `<circle cx="${(x + w / 2 + h * .32 * Math.cos(rad(i * 30))).toFixed(1)}" cy="${(y + h / 2 + h * .32 * Math.sin(rad(i * 30))).toFixed(1)}" r="${(h * .06).toFixed(1)}" fill="#fc0"/>`).join('');

export class Gross {
  constructor(el, form, hin){
    this.el = el; this.form = form; this.daten = { airlines: {}, bilder: {}, sonder: {}, namen: {} }; this.nr = 0;
    fetch('flieger/bilder.json').then(r => r.json()).then(j => { this.daten = j; this.k = null; hin(); }).catch(() => {});
    el.innerHTML = `<svg class="huegel" viewBox="0 0 1280 800" preserveAspectRatio="none"><defs>${[3, 4].map(i => `<linearGradient id="hg${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--h${i}a)"/><stop offset="1" stop-color="var(--h${i}b)"/></linearGradient>`).join('')}</defs>
      <path d="M0 560C260 470 420 560 660 566S1040 470 1280 476V800H0Z" fill="url(#hg3)"/><path d="M0 690C300 620 520 690 760 676S1100 610 1280 640V800H0Z" fill="url(#hg4)"/></svg>
      <div class="ggrund"></div><div class="gmitte"><div class="gort"><b></b><span></span></div><div class="gweg"><i><u></u></i><svg viewBox="-12 -12 24 24"><path transform="rotate(90)" d="M0-10.5C1-10.5 1.6-9 1.6-7V-2.4L10 2.6V4.8L1.6 2.4 1.2 7.2 4.2 9.4V10.8L0 9.8-4.2 10.8V9.4L-1.2 7.2-1.6 2.4-10 4.8V2.6L-1.6-2.4V-7C-1.6-9-1-10.5 0-10.5Z"/></svg><b></b></div><div class="gort nach"><b></b><span></span></div>
      <div class="gflug"><div class="gbild"><img alt="" hidden><svg class="gtext" viewBox="0 0 2172 724"></svg><svg class="gersatz" viewBox="-12 -12 24 24" hidden><path transform="rotate(90)"/></svg></div></div><div class="gdaten"></div></div>`;
    const f = s => el.querySelector(s); this.e = { von: f('.gort'), nach: f('.nach'), weg: f('.gweg'), daten: f('.gdaten'), bild: f('.gbild'), img: f('.gbild img'), text: f('.gtext'), ersatz: f('.gersatz') };
  }
  // Welches Bild passt? Sonderlackierung vor Airline vor Blanko.
  waehleBild(p){
    const D = this.daten, icao = /^[A-Z]{3}\d/.test(p.cs) ? p.cs.slice(0, 3) : '', a = D.airlines[icao]; let t = BILD[p.typ]; if (!t) return null;
    if (a && a.fracht || p.typ === 'B77L' && !(a && !a.fracht)) t = FRACHT[t] || t;
    const s = D.sonder[p.reg]; if (s && D.bilder[s]) return s;
    for (const k of [a && a.id + '/' + t, 'blanko/' + t]) if (k && D.bilder[k]) return k;
    return null;
  }
  beschrifte(p, k, name){
    const o = this.daten.bilder[k], T = []; if (!o) return '';
    const sauber = s => String(s).replace(/[<&]/g, '');
    if (o.r && p.reg) { const [x, y, h, farbe] = o.r, f = flagge(p.reg), fw = h * 1.5, dh = k.startsWith('dlh/') && p.reg.startsWith('D-'); let dx = x;
      if (dh) { T.push(EU(dx, y - h, fw, h)); dx += fw + h * .3; } if (f) { T.push(maleFlagge(f, dx, y - h, fw, h)); dx += fw + h * .35; }
      T.push(`<text x="${dx}" y="${y}" font-size="${h * 1.4}" fill="${farbe}">${sauber(p.reg)}</text>`); }
    if (o.n) { const [x, y, h, farbe] = o.n, n = this.daten.namen[p.reg]; T.push(`<text x="${x}" y="${y}" font-size="${h}" fill="${farbe}">${sauber(name)}${n ? `<tspan x="${x}" dy="${h * 1.08}">${sauber(n)}</tspan>` : ''}</text>`); }
    return T.join('');
  }
  // Alle Flieger stehen mit der Unterkante knapp über der Leiste, hohe Typen werden etwas kleiner
  stelle(k){
    const [o, un] = k && this.daten.bilder[k].b || [.2, .8], h = 393 * (un - o), s = Math.min(1, 335 / h), y = 578 - 318 - 393 / 2 - (393 * un - 393 / 2) * s;
    for (const el of [this.e.img, this.e.text]) el.style.transform = `translateY(calc(${y.toFixed(1)}*var(--u))) scale(${s.toFixed(3)})`;
  }
  setzeBild(p, name, seite){
    const k = this.waehleBild(p), voll = p.hex + '|' + k + '|' + p.reg, e = this.e; if (this.k === voll) return; const neu = this.hex !== p.hex; this.k = voll; this.hex = p.hex;
    const nr = ++this.nr, box = e.bild, u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 1;
    const rein = () => { if (nr !== this.nr) return;
      e.img.hidden = !k; e.text.style.display = k ? '' : 'none'; e.ersatz.toggleAttribute('hidden', !!k); this.stelle(k); e.text.innerHTML = k ? this.beschrifte(p, k, name) : ''; if (!k) e.ersatz.firstChild.setAttribute('d', this.form(p.typ));
      if (neu) box.animate([{ transform: `translateX(${-(seite || 1) * 420 * u}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' }); else box.getAnimations().forEach(a => a.cancel());
    };
    const lade = () => { if (nr !== this.nr) return; if (!k) return rein(); const b = new Image(); b.onload = () => { if (nr === this.nr) { e.img.src = b.src; (e.img.decode ? e.img.decode() : Promise.resolve()).catch(() => {}).then(rein); } }; b.onerror = () => { if (nr === this.nr) { delete this.daten.bilder[k]; this.k = null; } }; b.src = 'flieger/' + k + '.webp'; };
    if (!neu || e.img.hidden && e.ersatz.hasAttribute('hidden')) return lade();
    box.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${(seite || 1) * 380 * u}px)`, opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.5,0,.9,.4)', fill: 'both' }).onfinish = lade;
  }
  // d = { p, l, name, von: [groß, klein], nach: [groß, klein], anteil, status, werte: [[Name, Wert], …] }
  zeige(d, seite){
    const e = this.e, setze = (el, t) => { if (el.textContent !== t) el.textContent = t; }, u = 'var(--u)';
    // Die Strecke ist das Wichtigste und muss quer durchs Zimmer lesbar sein. Ohne Strecke stehen dort Airline und Typ.
    [[e.von, d.von], [e.nach, d.nach]].forEach(([el, [gr, kl]]) => { setze(el.firstChild, gr); setze(el.lastChild, kl); });
    this.el.classList.toggle('ohne', d.anteil == null); const w = e.weg.children; setze(w[2], d.status);
    if (d.anteil != null) { w[0].firstChild.style.width = w[1].style.left = (6 + d.anteil * 88).toFixed(1) + '%'; }
    while (e.daten.children.length > d.werte.length) e.daten.lastChild.remove();
    d.werte.forEach(([n, v], i) => { let z = e.daten.children[i]; if (!z) { z = document.createElement('div'); z.dataset.s = ''; z.innerHTML = '<span></span><b></b>'; e.daten.append(z); } setze(z.firstChild, n); setze(z.lastChild, v); });
    this.setzeBild(d.p, d.name, seite);
  }
}
