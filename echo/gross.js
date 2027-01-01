// Ansicht "Großes Flugzeug": die Maschine von der Seite, dahinter die echte Karte mit dir, dem Flieger und Radarringen, oben groß die Strecke.
// Bilder liegen in flieger/<Airline>/<Typ>.webp. Fehlt die Airline, kommt das weiße Blanko, fehlt der Typ, bleibt die Karte dahinter frei.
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

// Schubumkehr: schneidet das hintere Stück Triebwerk aus dem fertigen Bild, so bleibt jede Lackierung erhalten. Maße in T.schub auf 2172 x 724:
// [0 Hülse gleitet zurück oder 1 zwei Türen klappen auf, Lippe x, oben, unten, Fuge x, oben, unten, Wölbung der Lippe, links davon verdeckt ein anderes Triebwerk]
export function schubTeile(S, src, vx, vy){
  const q = (v, g) => (v / g * 100).toFixed(2) + '%';
  return S.map(([art, x, o, un, fx, fo, fu, w = 2, vor = 0]) => {
    const hub = (fx - x) * .5, bx = Math.min(x - w - hub, x) - 4, by = Math.min(o, fo) - 26, bw = fx + 14 - bx, bh = Math.max(un, fu) + 26 - by, fb = (fu - fo) * .05, m = (fo + fu) / 2, lm = (o + un) / 2;
    const viel = P => `clip-path:polygon(${P.map(([a, b]) => q(a - bx, bw) + ' ' + q(b - by, bh)).join(',')})`, bild = `<img alt="" src="${src}" style="width:${q(2172, bw)};height:${q(724, bh)};left:${q(-bx - vx, bw)};top:${q(-by - vy, bh)}">`;
    // Kante zwischen Lippe und Fuge, ganz leicht bauchig
    const kante = (a, unten) => { const s = (a - x) / (fx - x), y = unten ? un + (fu - un) * s : o + (fo - o) * s; return [a, y + (unten ? 1 : -1) * 6 * s * (1 - s)]; };
    const rund = [0, .08, .18, .3, .42, .5, .58, .7, .82, .92, 1], fuge = rund.map(v => [fx + fb * 4 * v * (1 - v), fo + (fu - fo) * v]), lippe = rund.map(v => [x - w * (2 * v - 1) ** 2, un + (o - un) * v]);
    const kasten = `left:${q(bx + vx, 2172)};top:${q(by + vy, 724)};width:${q(bw, 2172)};height:${q(bh, 724)};--hub:${q(-hub, bw)}${vor ? `;clip-path:inset(-20% -20% -20% ${q(vor - bx, bw)})` : ''}`;
    if (!art) { const g = fx - hub - 6; return `<div class="motor" style="${kasten}"><i class="gitter" style="${viel([kante(g), kante((g + fx) / 2), ...fuge.map(([a, b]) => [a + .6, b]), kante((g + fx) / 2, 1), kante(g, 1)])}"></i><div class="huelse" style="${viel([...fuge, kante(fx - hub, 1), ...lippe, kante(fx - hub)])}">${bild}</div></div>`; }
    // Türen: eine oben, eine unten, dazwischen bleibt der Träger stehen. Gelenk hinten, vorn schwenken sie nach außen auf uns zu
    const tr = (fu - fo) * .07, ob = [kante(x + 2), kante((x + fx) / 2), [fx, fo], [fx + fb * .8, m - tr], [x + 2, lm - tr]], ut = [kante(x + 2, 1), kante((x + fx) / 2, 1), [fx, fu], [fx + fb * .8, m + tr], [x + 2, lm + tr]], an = y => `transform-origin:${q(x + (fx - x) * .22 - bx, bw)} ${q(y - by, bh)}`;
    return `<div class="motor" style="${kasten}"><i class="gitter loch" style="${viel(ob)}"></i><i class="gitter loch" style="${viel(ut)}"></i><div class="tuer" style="${viel(ob)};${an(o + (un - o) * .28)};--a:1">${bild}</div><div class="tuer" style="${viel(ut)};${an(o + (un - o) * .72)};--a:-1">${bild}</div></div>`;
  }).join('');
}

// Felge aus dem Fahrwerksbild ausgeschnitten, einmal scharf und einmal über einen Viertelkreis verwischt, mit etwas Licht, damit man die Drehung sieht
const felgen = new Map();
function felge(im, x, y, d){
  const k = im.src + x, alt = felgen.get(k); if (alt) return alt; const N = 64, b = im.naturalWidth, r = d / 200 * b, mal = bild => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.translate(N / 2, N / 2); bild(g); return `url(${c.toDataURL()})`; };
  const teil = g => g.drawImage(im, x / 100 * b - r, y / 100 * im.naturalHeight - r, 2 * r, 2 * r, -N / 2, -N / 2, N, N);
  const neu = [mal(teil), mal(g => { for (let i = 0; i < 24; i++) { g.save(); g.rotate((i - 12) * Math.PI / 26); g.globalAlpha = 1 / (i + 1); teil(g); g.restore(); } const v = g.createConicGradient(0, 0, 0); [[0, 255, 0], [.14, 255, .5], [.28, 255, 0], [.42, 0, .36], [.5, 0, 0], [.64, 255, .45], [.78, 255, 0], [.92, 0, .36], [1, 0, 0]].forEach(([o, f, a]) => v.addColorStop(o, `rgba(${f},${f},${f},${a})`)); g.globalCompositeOperation = 'source-atop'; g.fillStyle = v; g.beginPath(); g.arc(0, 0, N * .47, 0, 7); g.fill(); })];
  felgen.set(k, neu); return neu;
}
export class Gross {
  constructor(el, form, hin){
    this.el = el; this.form = form; this.felgen = []; this.drall = [0, 0]; this.daten = { airlines: {}, bilder: {}, sonder: {}, namen: {}, teile: {} }; this.nr = 0;
    fetch('flieger/bilder.json').then(r => r.json()).then(j => { this.daten = j; this.bereit = true; this.k = null; hin(); }).catch(() => {});
    el.innerHTML = `<svg class="huegel" viewBox="0 0 1280 800" preserveAspectRatio="none"><defs><filter id="nachtlicht" color-interpolation-filters="sRGB"><feColorMatrix values=".50 0 0 0 0 0 .52 0 0 0 0 0 .62 0 .01 0 0 0 1 0"/></filter>${[3, 4].map(i => `<linearGradient id="hg${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--h${i}a)"/><stop offset="1" stop-color="var(--h${i}b)"/></linearGradient>`).join('')}</defs>
      <path d="M0 560C260 470 420 560 660 566S1040 470 1280 476V800H0Z" fill="url(#hg3)"/><path d="M0 690C300 620 520 690 760 676S1100 610 1280 640V800H0Z" fill="url(#hg4)"/></svg>
      <div class="ggrund"></div><div class="gmitte"><div class="gort"><b></b><span></span></div><div class="gweg"><i><u></u></i><svg viewBox="-12 -12 24 24"><path transform="rotate(90)" d="M0-10.5C1-10.5 1.6-9 1.6-7V-2.4L10 2.6V4.8L1.6 2.4 1.2 7.2 4.2 9.4V10.8L0 9.8-4.2 10.8V9.4L-1.2 7.2-1.6 2.4-10 4.8V2.6L-1.6-2.4V-7C-1.6-9-1-10.5 0-10.5Z"/></svg><b></b></div><div class="gort nach"><b></b><span></span></div>
      <div class="gflug"><div class="gwolken"><img alt="" src="flieger/teile/wolke4.webp" style="--b:460;--y:300;--t:34s;--v:-6s;--d:var(--w1)"><img alt="" src="flieger/teile/wolke1.webp" style="--b:520;--y:410;--t:27s;--v:-19s;--d:var(--w1)"><img alt="" src="flieger/teile/wolke3.webp" style="--b:700;--y:330;--t:11s;--v:-4s;--d:var(--w2)"><img alt="" src="flieger/teile/wolke2.webp" style="--b:820;--y:520;--t:8.5s;--v:-8s;--d:var(--w2)"><i style="--b:260;--y:352;--t:1.9s;--v:-0.3s;--d:0.8"></i><i style="--b:180;--y:478;--t:1.5s;--v:-1.1s;--d:0.7"></i><i style="--b:320;--y:590;--t:1.25s;--v:-0.6s;--d:0.9"></i></div><div class="gbahn"><div class="belag"><div class="zug flecken"></div><div class="zug striche"></div><b></b><div class="zug lampen"></div></div><i></i><i></i><i></i></div><div class="gbild"><div class="gneig"><div class="gschweb"><div class="gbau"><div class="gteile unten"></div><img alt="" hidden><img class="logolicht" alt="" hidden><div class="gteile fensterreihe"></div><div class="gteile oben"></div><div class="gteile prop"></div><svg class="gtext" viewBox="0 0 2172 724"></svg><div class="gteile lichter"></div></div><svg class="gersatz" viewBox="-12 -12 24 24" hidden><path transform="rotate(90)"/></svg></div></div></div><div class="rauch">${[[1, 0, 0], [2, 1, .07], [1, 0, .16], [2, 1, .27], [1, .5, .4], [2, .5, .56]].map(([n, h, v]) => `<img alt="" src="flieger/teile/rauch${n}.webp" style="--h:${h};--v:${v}s">`).join('')}</div><div class="gwolken"><img alt="" src="flieger/teile/wolke2.webp" style="--b:1150;--y:500;--t:4.4s;--v:-1.3s;--d:var(--w3)"><img alt="" src="flieger/teile/wolke1.webp" style="--b:1250;--y:255;--t:7s;--v:-5.6s;--d:var(--w1)"><i style="--b:380;--y:440;--t:1.05s;--v:-0.4s;--d:0.55"></i></div></div><div class="gdaten"></div></div>`;
    const f = s => el.querySelector(s); this.e = { von: f('.gort'), nach: f('.nach'), weg: f('.gweg'), daten: f('.gdaten'), bild: f('.gbild'), img: f('.gbau>img'), logo: f('.logolicht'), bau: f('.gbau'), neig: f('.gneig'), unten: f('.unten'), oben: f('.oben'), prop: f('.prop'), reihe: f('.fensterreihe'), lichter: f('.lichter'), text: f('.gtext'), ersatz: f('.gersatz'), bahn: f('.gbahn'), rauch: f('.rauch') };
    // Bahn zieht nach hinten weg. Die Dauer gilt für 1 m/s, das Tempo des Fliegers ist die Abspielrate (17 Einheiten sind ein Meter)
    this.zuege = [...el.querySelectorAll('.gbahn .zug')].map((z, i) => { const b = [1330, 840, 1020][i], a = z.animate([{ transform: 'none' }, { transform: `translateX(calc(${-b}*var(--u)))` }], { duration: b / 17 * 1000, iterations: Infinity }); a.pause(); return a; });
    new MutationObserver(() => this.klappen()).observe(el, { attributes: true, attributeFilter: ['class'] });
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
    // Mit Fahrwerk: so weit hoch, dass die Räder frei über der Leiste hängen, und kleiner, falls die Heckflosse sonst in den Stadtnamen ragt
    const B = k && this.daten.bilder[k], T = B && (this.daten.teile || {})[B.t || k.split('/')[1].replace('-100j', '')];
    if (T) { const tief = 393 * (Math.max(T.bug[1] + T.bug[3], T.haupt[1] + T.haupt[3] + (T.hang || 0)) / 724 - un) * s, hub = Math.max(10, tief - 14), spitze = 578 - h * s - hub + 14, st = this.e.neig.style;
      st.setProperty('--heb', (-hub).toFixed(1)); st.setProperty('--klein', Math.min(1, 334 / (574 - spitze)).toFixed(3));
      // Wo stehen die Räder? Das Bugrad steht auf der Mittellinie, die Haupträder näher bei uns und damit etwas tiefer
      const kl = Math.min(1, 334 / (574 - spitze)), ho = Y => 318 + ((393 * Y / 724 - 196.5) * s + 196.5 + y - 235.8) * kl + 235.8 - hub, qu = X => 50 + ((1180 * X / 2172 - 590) * s + 590 - 613.6) * kl + 613.6, a = ho(T.haupt[1] + T.haupt[3]), m = ho(T.bug[1] + T.bug[3]), bs = this.e.bahn.style, kr = this.e.bahn.querySelectorAll(':scope>i');
      bs.setProperty('--y', Math.min(a - 7, m).toFixed(1)); bs.setProperty('--n', (a - Math.min(a - 7, m)).toFixed(1));
      [[640, 1060 * s * kl, a - 9, 30], [qu(T.haupt[0] + T.haupt[2] / 2), T.haupt[2] * .8 * s * kl, a - 7, 11], [qu(T.bug[0] + T.bug[2] / 2), T.bug[2] * .9 * s * kl, m - 6, 9]].forEach(([x, b, yy, h], i) => { kr[i].style.cssText = `--x:${(x - b / 2).toFixed(1)};--b:${b.toFixed(1)};--t:${(yy - Math.min(a - 7, m)).toFixed(1)};--h:${h}`; });
      // Drehpunkt beim Abheben: die Nabe der Haupträder, bei mehreren Achsen die hinteren
      const rund = Math.min(20, T.haupt[2] * .42 * s * kl); this.el.style.setProperty('--hx', (qu(T.haupt[0] + T.haupt[2] * (T.wagen ? .3 : .5)) - 50).toFixed(1)); this.el.style.setProperty('--hy', (a - 318 - rund).toFixed(1));
      this.e.rauch.style.cssText = `--x:${qu(T.haupt[0] + T.haupt[2] * .2).toFixed(1)};--y:${a.toFixed(1)};--b:${(T.haupt[2] * .45 * s * kl).toFixed(1)}`; }
    this.e.bau.style.transform = `translateY(calc(${y.toFixed(1)}*var(--u))) scale(${s.toFixed(3)})`;
  }
  // Fahrwerk, Klappen und Lichter: ein Satz je Flugzeugtyp, passt unter jede Lackierung. Das Fahrwerk steckt hinter dem Rumpf, die Klappen unter dem Flügel.
  setzeTeile(k){
    const B = k && this.daten.bilder[k], t = B && (B.t || k.split('/')[1].replace('-100j', '')), T = t && (this.daten.teile || {})[t], e = this.e; e.unten.innerHTML = e.oben.innerHTML = e.reihe.innerHTML = e.lichter.innerHTML = ''; this.el.classList.toggle('mitRad', !!T);
    // Nachts leuchten die Fenster. Jede Lackierung hat ihr eigenes Leuchtbild (B.w), weil die Fenster überall etwas anders sitzen
    if (B && B.w) e.reihe.innerHTML = `<img class="fenster" alt="" loading="lazy" src="flieger/${k}-nacht.webp">`;
    // Propeller: Scheibe dreht hinter der Nabe. Steht der Flieger, kommen die gemalten Blätter zurück (Klasse steht)
    const P = B && B.p && (this.daten.prop || {})[t]; e.prop.innerHTML = '';
    if (P) { const [cx, cy, a, b, x, y, w, h] = P, [dx, dy] = B.p, q = v => (v / 12.8).toFixed(3) + '%', s = v => (v / 4.27).toFixed(3) + '%', kasten = `left:${q(x + dx)};top:${s(y + dy)};width:${q(w)};height:${s(h)}`;
      e.prop.innerHTML = `<img class="pblatt" alt="" src="flieger/${k}-blatt.webp" style="${kasten}"><div class="dreher" style="left:${q(cx + dx - b)};top:${s(cy + dy - b)};width:${q(2 * b)};height:${s(2 * b)};transform:scaleX(${(a / b).toFixed(3)})"><i style="--p:url(flieger/teile/${t}-propeller.webp);--pn:url(flieger/teile/${t}-propeller-nacht.webp)"></i></div><img class="pnabe" alt="" src="flieger/${k}-nabe.webp" style="${kasten}">`; }
    this.felgen = []; if (!T) return;
    // B.v: so viele Pixel liegt der Flügel dieser Lackierung neben dem Blanko
    const [vx, vy] = B.v || [0, 0], pz = (v, g) => (v / g * 100).toFixed(3) + '%', ort = ([x, y, w, h]) => `left:${pz(x + vx, 2172)};top:${pz(y + vy, 724)};width:${pz(w, 2172)};height:${pz(h, 724)}`, bild = n => `<img alt="" src="flieger/teile/${t}-${n}.webp">`;
    // T.hang = so viele Pixel hängt das schräge Rad tiefer als am Boden. T.wagen = Radwagen mit mehreren Achsen: [x, y, Breite, Höhe, Gelenk x, y in Prozent, Winkel in der Luft]. Plus heißt vordere Räder tiefer. Am Boden liegen sie flach.
    // T.klapp[n] = [Gelenk x, Gelenk y, Hub, Drehung in Grad oder 0 fürs Einklappen zur Mitte], Maße in Pixeln des Teils
    const rund = n => ((T.felgen || {})[n] || []).map(([x, y, d]) => `<i class="felge" data-o="${x},${y},${d}" style="left:${x - d / 2}%;top:${y}%;width:${d}%"><b><u></u></b></i>`).join('');
    const rad = n => { const [gx, gy, hub, dreh] = T.klapp[n], q = T[n]; return `<div class="rad rad-${n}${T.vorn && n === 'haupt' ? ' rad-vorn' : ''}" style="${ort(q)};--gx:${pz(gx, q[2])};--gy:${pz(gy, q[3])};--hub:${pz(-hub, q[3])};${dreh ? `--zu:rotate(${dreh}deg);--auf:rotate(0deg)` : '--zu:scaleY(.2);--auf:scaleY(1)'}"><div class="feder"><div class="bein">${n === 'haupt' && T.wagen ? bild('bein') + T.wagen.map(([x, y, w, h, mx, my, g], i) => `<div class="wagen" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;--o:${mx}% ${my}%;--w:${g}deg">${bild('wagen' + (i + 1))}${rund('wagen' + (i + 1))}</div>`).join('') : bild(n) + rund(n)}</div></div></div>`; }, punkt = (n, p) => p ? `<i class="licht ${n}" style="left:${pz(p[0] + vx, 2172)};top:${pz(p[1] + vy, 724)}"></i>` : '';
    e.unten.innerHTML = rad('bug') + (T.vorn ? '' : rad('haupt'));
    // Klappen: ein Bogen mit 24 Stellungen untereinander, dahinter ein Stück Rumpf (B.f), das die eingefahrenen Streben verdeckt
    e.oben.innerHTML = (T.vorn ? rad('haupt') : '') + (T.klappen ? `<div class="klappe" style="${ort(T.klappen)}">${B.f ? `<img class="rumpf" alt="" src="flieger/${k}-rumpf.webp">` : ''}<img class="bogen" alt="" src="flieger/teile/${t}-klappen.webp"></div>` : '') + (T.schub ? schubTeile(T.schub, `flieger/${k}.webp`, vx, vy) : ''); this.kIst = 0; this.klappen(); e.lichter.innerHTML += punkt('blitz', T.spitze) + punkt('gruen', T.spitze) + punkt('rot', T.bauch) + punkt('schein', T.schein);
    for (const i of this.el.querySelectorAll('.felge')) { const im = i.parentNode.querySelector('img'), b = i.firstChild, [x, y, d] = i.dataset.o.split(',').map(Number), a = b.animate([{ transform: 'none' }, { transform: 'rotate(360deg)' }], { duration: 1000, iterations: Infinity }); a.pause(); this.felgen.push({ a, u: b.firstChild, n: i.closest('.rad-bug') ? 1 : 0 });
      const los = () => { const [s, v] = felge(im, x, y, d); b.style.backgroundImage = s; b.firstChild.style.backgroundImage = v; }; im.complete && im.naturalWidth ? los() : im.addEventListener('load', los, { once: true }); }
    this.drall = [0, 0];
  }
  // Räder: am Boden drehen sie so schnell, wie er rollt. Beim Aufsetzen reißt die Bahn erst die Haupträder an, das Bugrad, sobald die Nase unten ist. In der Luft laufen sie aus
  raeder(){
    const t = Date.now(), ph = this.phase, v = this.tempo || 0, unten = ph === 'boden' || ph === 'ausrollen', seit = t - (this.auf || 0); this.ziel = [unten && seit > 380 || t < (this.hebt || 0) ? v / 3.8 : 0, unten && seit > 2760 ? v / 2.5 : 0];
    if (!this.dw) { const takt = () => { let ruhe = true; this.drall = this.drall.map((d, i) => { const z = this.ziel[i], n = d + (z - d) * (z > d ? .55 : z ? .3 : .12), fertig = Math.abs(z - n) < .03; if (!fertig) ruhe = false; return fertig ? z : n; });
      // Mehr als gut zwei Umdrehungen je Sekunde kann der Bildschirm nicht zeigen, darüber übernimmt die Unschärfe
      for (const f of this.felgen) { const d = this.drall[f.n]; if (d) { f.a.updatePlaybackRate(Math.min(2.3, d)); if (f.a.playState !== 'running') f.a.play(); } else f.a.pause(); f.u.style.opacity = Math.max(0, Math.min(1, (d - .9) / 1.8)).toFixed(2); }
      this.dw = ruhe ? 0 : setTimeout(takt, 90); }; takt(); }
  }
  // Fährt die Klappen Bild für Bild zur Stellung, die die Klassen vorgeben: 0 eingefahren, 12 Start, 24 Landung
  klappen(){
    clearTimeout(this.kw); const c = this.el.classList, m = this.e.oben.querySelector('.klappe'); if (!m) return;
    const ziel = !c.contains('klappenRaus') ? 0 : this.phase === 'anflug' || this.phase === 'ausrollen' ? 24 : 12, b = m.lastChild, f = m.children.length > 1 && m.firstChild;
    if (c.contains('sofort')) this.kIst = ziel; else if (this.kIst !== ziel) this.kIst += Math.sign(ziel - this.kIst);
    m.style.visibility = this.kIst ? 'visible' : 'hidden'; if (this.kIst) b.style.transform = `translateY(${(-(this.kIst - 1) / .24).toFixed(4)}%)`; if (f) f.style.opacity = Math.max(0, Math.min(1, (this.kIst - 1) / 4));
    if (this.kIst !== ziel) this.kw = setTimeout(() => this.klappen(), ziel > this.kIst ? 105 : 85);
  }
  // Bahn unter dem Flieger: am Boden immer, kurz vor dem Aufsetzen rückt sie mit der Höhe heran.
  // Hebt er vor unseren Augen ab, fällt sie nach eigener Uhr weg (Klasse faellt): die gefunkte Höhe kommt dafür Sekunden zu spät. Sie ist fort, bevor die Räder einklappen
  bahn(d){
    const c = this.e.bahn.classList, ph = this.phase, r = d && d.r, zieht = Date.now() < (this.hebt || 0), unten = ph === 'boden' || ph === 'ausrollen' || zieht, platz = r && (ph === 'abflug' ? r.origin : r.destination), h = unten ? 0 : d ? Math.max(0, d.l.h - (platz && platz.hoehe || 0)) : 999;
    const da = !!d && this.el.classList.contains('mitRad') && (unten || ph === 'anflug' && h < 110 || ph === 'abflug' && !this.hebt && h < 50), gs = d ? d.p.gs : 0, faellt = !!d && ph === 'abflug' && !!this.hebt && !zieht;
    // Schubumkehr: nach dem Aufsetzen auf, unter 80 Knoten wieder zu. Spätestens nach 13 s, auch wenn kein Funk mehr kommt
    if (!d || ph !== 'ausrollen') this.roll = 0; else this.roll = this.roll || Date.now();
    this.el.classList.toggle('schub', !!this.roll && gs > 41 && Date.now() - this.roll < 13000);
    // Startlauf: Klappen in Startstellung
    if (ph === 'boden' && gs > 23 && !this.el.classList.contains('klappenRaus')) { this.el.classList.add('klappenRaus'); this.klappen(); }
    c.toggle('faellt', faellt); c.toggle('da', da); c.toggle('rollweg', da && unten && Math.max(gs, this.tempo || 0) < 23); this.e.bahn.style.setProperty('--ab', unten ? 0 : (12 + Math.min(110, h) * (ph === 'abflug' ? 2.4 : .9)).toFixed(1)); this.e.bahn.style.setProperty('--nah', (1 - Math.min(110, h) / 130).toFixed(2));
    if (!da) { this.tempo = 0; clearTimeout(this.bw); this.bw = setTimeout(() => this.zuege.forEach(a => a.pause()), faellt ? 2600 : 900); this.raeder(); return; }
    clearTimeout(this.bw); this.tempo = this.tempo ? this.tempo + (gs - this.tempo) * .4 : gs; if (gs < 1 && this.tempo < 1.5) this.tempo = 0; for (const a of this.zuege) if (!this.tempo) a.pause(); else { a.updatePlaybackRate(this.tempo); if (a.playState !== 'running') a.play(); }
    this.raeder();
  }
  // Haltung nach Flugphase. Erst einfliegen lassen, dann die Klappen, dann das Fahrwerk.
  setzePhase(ph, warte){
    if (ph === this.phase && !warte) return; const alt = this.phase, c = this.el.classList, unten = x => x === 'boden' || x === 'ausrollen'; this.phase = ph; clearTimeout(this.w1); clearTimeout(this.w2);
    // Setzt er vor unseren Augen auf, federt er ein: erst die Haupträder, dann kommt die Nase herunter
    if (warte || !unten(ph)) { c.remove('setztauf'); this.auf = 0; } else if (alt === 'anflug') { c.add('setztauf'); this.auf = Date.now(); for (const ms of [400, 2780]) setTimeout(() => this.raeder(), ms); }
    // Hebt er vor unseren Augen ab: erst zieht er die Nase hoch und steht noch auf den Haupträdern, dann löst er sich von der Bahn
    if (warte || unten(ph)) { c.remove('hebt'); this.hebt = 0; } else if (ph === 'abflug' && unten(alt) && c.contains('mitRad')) { c.add('hebt'); this.hebt = Date.now() + 1750; setTimeout(() => this.hebt && this.bahn(this.d), 1800); }
    for (const n of ['steigt', 'sinkt', 'anflug', 'abflug', 'boden']) c.toggle(n, ph === n || n === 'boden' && ph === 'ausrollen');
    if (ph === 'ausrollen') { c.add('klappenRaus', 'radRaus'); return; }
    // Start: Fahrwerk und Klappen fahren schon beim Hereinfliegen ein. Steht er im Bild, ist alles drin
    if (ph === 'abflug') { if (warte) { c.add('sofort', 'klappenRaus', 'radRaus'); this.klappen(); this.el.offsetWidth; c.remove('sofort'); }
      // Hebt er vor unseren Augen ab, federn die Beine erst aus und die Räder kippen in ihre Schräglage, dann fährt alles ein
      if (!warte && unten(alt)) { c.add('klappenRaus'); this.w1 = setTimeout(() => c.remove('radRaus'), 4300); this.w2 = setTimeout(() => c.remove('klappenRaus'), 7500); return; }
      const kurz = warte < 4000; this.w1 = setTimeout(() => c.remove('radRaus'), (warte || 0) * (kurz ? .1 : .17)); this.w2 = setTimeout(() => c.remove('klappenRaus'), (warte || 0) * (kurz ? .22 : .36)); return; }
    if (ph === 'boden') { c.remove('klappenRaus'); c.add('radRaus'); return; }
    const an = ph === 'anflug'; if (!an) { c.remove('klappenRaus', 'radRaus'); return; }
    this.w1 = setTimeout(() => c.add('klappenRaus'), warte || 0); this.w2 = setTimeout(() => c.add('radRaus'), (warte || 0) + 1500);
  }
  setzeBild(p, name, seite){
    const k = this.waehleBild(p), voll = p.hex + '|' + k + '|' + p.reg, e = this.e; if (this.k === voll) return; const neu = this.hex !== p.hex, flach = this.phase === 'boden' || this.phase === 'ausrollen'; if (neu) this.bahn(); this.k = voll; this.hex = p.hex;
    const nr = ++this.nr, box = e.bild, u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 1;
    const rein = () => { if (nr !== this.nr) return;
      this.el.classList.toggle('ohneBild', !k); e.img.hidden = e.logo.hidden = !k; if (k) e.logo.src = e.img.src; e.text.style.display = k ? '' : 'none'; e.ersatz.toggleAttribute('hidden', !!k); this.stelle(k); this.setzeTeile(k); e.text.innerHTML = k ? this.beschrifte(p, k, name) : ''; if (!k) e.ersatz.firstChild.setAttribute('d', this.form(p.typ));
      // Ohne Bild keine Animation: die Silhouette steht einfach da
      if (!k) { box.getAnimations().forEach(a => a.cancel()); return this.setzePhase(this.soll); }
      // Kommt immer mit der Nase voran von links, bremst ab und federt kurz nach
      if (neu) { const c = this.el.classList, los = this.soll === 'abflug', d = los ? (seite ? 3000 : 4800) : seite ? 1500 : 2800; c.remove('klappenRaus', 'radRaus');
        // Wer am Boden ist, rollt waagerecht ins Bild
        if (this.soll === 'boden' || this.soll === 'ausrollen') { box.animate([{ transform: `translateX(${-1300 * u}px)`, opacity: 1, easing: 'cubic-bezier(.2,.6,.3,1)' }, { transform: 'none', opacity: 1 }], { duration: d, fill: 'both' }); this.setzePhase(this.soll, d); this.bahn(this.d); return; }
        box.animate([{ transform: `translate(${-1300 * u}px,${70 * u}px) rotate(-5deg) scale(.86)`, opacity: 1, easing: 'cubic-bezier(.22,.5,.3,1)' }, { transform: `translate(${16 * u}px,${-5 * u}px) rotate(-.7deg) scale(1.004)`, offset: .76, easing: 'cubic-bezier(.45,0,.4,1)' }, { transform: 'none', opacity: 1 }], { duration: d, fill: 'both' }); this.setzePhase(this.soll, los ? d : d - 150);
      } else { box.getAnimations().forEach(a => a.cancel()); if (this.soll === 'anflug') this.setzePhase(this.soll, 300); }
      this.bahn(this.d);
    };
    const lade = () => { if (nr !== this.nr) return; if (!k) return rein(); const b = new Image(); b.onload = () => { if (nr === this.nr) { e.img.src = b.src; (e.img.decode ? e.img.decode() : Promise.resolve()).catch(() => {}).then(rein); } }; b.onerror = () => { if (nr === this.nr) { delete this.daten.bilder[k]; this.k = null; } }; b.src = 'flieger/' + k + (this.daten.bilder[k].p ? '-ohne' : '') + '.webp'; };
    const fort = this.fort; this.fort = false; if (!neu || e.img.hidden || fort) return lade();
    box.animate([{ transform: 'none' }, { transform: flach ? `translateX(${1300 * u}px)` : `translate(${1300 * u}px,${-60 * u}px) rotate(-4deg)` }], { duration: seite ? 320 : 620, easing: 'cubic-bezier(.55,0,.9,.5)', fill: 'both' }).onfinish = lade;
  }
  // Keiner mehr da: der letzte fliegt oder rollt nach rechts hinaus, erst dann kommt die Karte
  raus(){
    if (this.e.img.hidden || !this.k) return 0; const flach = this.phase === 'boden' || this.phase === 'ausrollen', u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 1, ms = flach ? 1500 : 800;
    this.e.bild.animate([{ transform: 'none' }, { transform: flach ? `translateX(${1300 * u}px)` : `translate(${1300 * u}px,${-60 * u}px) rotate(-4deg)` }], { duration: ms, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' }); this.nr++; this.k = this.hex = null; this.fort = true; return ms;
  }
  // d = { p, l, name, von: [groß, klein], nach: [groß, klein], anteil, status, werte: [[Name, Wert], …] }
  zeige(d, seite){
    this.leer = this.bereit && !this.waehleBild(d.p);
    const e = this.e, setze = (el, t) => { if (el.textContent !== t) el.textContent = t; }, u = 'var(--u)';
    // Die Strecke ist das Wichtigste und muss quer durchs Zimmer lesbar sein. Ohne Strecke stehen dort Airline und Typ.
    [[e.von, d.von], [e.nach, d.nach]].forEach(([el, [gr, kl]]) => { setze(el.firstChild, gr); setze(el.lastChild, kl); });
    this.el.classList.toggle('ohne', d.anteil == null); const w = e.weg.children; setze(w[2], d.status);
    if (d.anteil != null) { w[0].firstChild.style.width = w[1].style.left = (6 + d.anteil * 88).toFixed(1) + '%'; }
    while (e.daten.children.length > d.werte.length) e.daten.lastChild.remove();
    d.werte.forEach(([n, v], i) => { let z = e.daten.children[i]; if (!z) { z = document.createElement('div'); z.dataset.s = ''; z.innerHTML = '<span></span><b></b>'; e.daten.append(z); } setze(z.firstChild, n); setze(z.lastChild, v); });
    const wechsel = this.hex !== d.p.hex; this.d = d; this.soll = d.phase; this.el.classList.toggle('steht', d.phase === 'boden' && d.p.gs < 1); this.setzeBild(d.p, d.name, seite); if (!wechsel) { this.setzePhase(d.phase); this.bahn(d); }
  }
}
