// Startbild: Ein Lichtpunkt wird zum Flieger, seine Bahn zeichnet das Kabinenfenster, dahinter geht die Sonne auf. Solange die App lädt, kreist er um den Rahmen.
// Ist die Ansicht dahinter bereit, taucht er ins Fenster und es geht durch die Scheibe hinein. Gemalt wird alles auf eine Fläche, Maße für 1280 x 800
// Dieselbe Schleife steckt in der Startanimation des Geräts (bootanimation.zip) und in der Wartseite start.html
(() => {
  const DAUER = 3, AUF = 3, WORT = 'Flugfenster', ENG = -1, ORT = document.currentScript.src.replace(/[^/]*$/, ''), PI = Math.PI, LB = 224, LH = 328, LR = 100;
  const klemme = x => x < 0 ? 0 : x > 1 ? 1 : x, glatt = x => { x = klemme(x); return x * x * (3 - 2 * x); };
  // Feder von 0 auf 1: schwingt über und beruhigt sich
  const feder = (t, hz = 2.1, d = .42) => { if (t <= 0) return 0; const w = hz * 2 * PI, e = Math.sqrt(1 - d * d); return 1 - Math.exp(-d * w * t) * (Math.cos(w * e * t) + d / e * Math.sin(w * e * t)); };
  const kasten = (g, b, h, r) => { g.beginPath(); g.roundRect(-b / 2, -h / 2, b, h, r); };
  // Bahn in der Mitte des Rahmens, u = Runden, rechts in der Mitte beginnend und nach oben
  const BB = 128, BH = 180, BR = 114, GH = BH - BR, GB = BB - BR, BOG = BR * PI / 2, UM = 4 * (GH + GB + BOG);
  function bahn(u){ let s = (u - Math.floor(u)) * UM; if (s < GH) return [BB, -s]; s -= GH; if (s > UM - 2 * GH) return [BB, UM - GH - s];
    for (const [cx, cy, a, lang, rx, ry] of [[GB, -GH, 0, 2 * GB, -1, 0], [-GB, -GH, PI / 2, 2 * GH, 0, 1], [-GB, GH, PI, 2 * GB, 1, 0], [GB, GH, 1.5 * PI, 2 * GH, 0, -1]]) {
      if (s < BOG) { const w = a + s / BR; return [cx + Math.cos(w) * BR, cy - Math.sin(w) * BR]; } s -= BOG; if (s < lang) return [cx + Math.cos(a + PI / 2) * BR + rx * s, cy - Math.sin(a + PI / 2) * BR + ry * s]; s -= lang; } return [BB, 0]; }
  const LOS = .62, runden = t => { t -= LOS; return t <= 0 ? 0 : t / DAUER + 1.1 * (1 - Math.exp(-t / .6)); };       // erst schnell, dann gemütlich
  const ort = (t, jetzt = t) => { const k = feder(jetzt - LOS, .95, .5), p = bahn(runden(t) + .018 * Math.sin(2 * PI * t / DAUER)); return [p[0] * k, p[1] * k]; };
  const FORM = new Path2D('M33 0C33-3.4 27-4.6 20-4.6L8-4.6-7-27-13.5-27-5.5-4.6-19-4-25-11.5-30-11.5-26.5 0-30 11.5-25 11.5-19 4-5.5 4.6-13.5 27-7 27 8 4.6 20 4.6C27 4.6 33 3.4 33 0Z');
  let z = 11; const wurf = () => (z = z * 16807 % 2147483647) / 2147483647, sterne = [...Array(34)].map(() => [wurf() * 236 - 118, wurf() * 210 - 172, .5 + wurf() * .8, wurf() * 6.28, .25 + wurf() * .6]);
  const licht = (g, x, y, r, ...p) => { const v = g.createRadialGradient(x, y, 0, x, y, r); p.forEach(q => v.addColorStop(...q)); g.fillStyle = v; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  const lauf = (g, x0, y0, x1, y1, ...p) => { const v = g.createLinearGradient(x0, y0, x1, y1); p.forEach(q => v.addColorStop(...q)); return v; };
  // Lichtkante, am hellsten beim Winkel w und dahinter auslaufend. lang = Anteil einer Runde
  const schein = (g, w, lang, hell, rest = 0) => { const v = g.createConicGradient(w, 0, 0); v.addColorStop(0, `rgba(255,255,255,${hell})`); v.addColorStop(lang * .25, `rgba(232,236,246,${hell * .6 + rest * .4})`); v.addColorStop(lang, `rgba(214,220,235,${rest})`); v.addColorStop(.965, `rgba(214,220,235,${rest})`); v.addColorStop(1, `rgba(255,255,255,${hell})`); return v; };
  // Blick nach draußen: die Sonne geht hinter dem Erdrand auf. an = wie weit sie schon da ist, blüh = Aufleuchten beim Abflug
  function himmel(g, t, an, blueh){
    const R = 430, s = 2 * PI * t / DAUER, y = 62 + (1 - an) * 150 - blueh * 26, m = y + R, sx = 30, sy = y + Math.abs(sx) * sx / (2 * R) + 1, kraft = an * (.94 + .06 * Math.sin(s)) + blueh * .9;
    g.fillStyle = lauf(g, 0, -164, 0, y, [0, '#04060f'], [.55, '#081029'], [1, '#12245f']); g.fillRect(-125, -175, 250, 350);
    g.fillStyle = '#fff'; for (const [x, v, r, p, h] of sterne) { g.globalAlpha = h * (.6 + .4 * Math.sin(p + s)) * an; g.beginPath(); g.arc(x, v, r, 0, 6.3); g.fill(); } g.globalAlpha = 1;
    licht(g, sx, sy, 210, [0, `rgba(120,160,255,${.5 * kraft})`], [.4, `rgba(70,110,240,${.2 * kraft})`], [1, 'rgba(50,80,220,0)']);
    const luft = g.createRadialGradient(0, m, R - 3, 0, m, R + 74); luft.addColorStop(0, `rgba(205,222,255,${.95 * an})`); luft.addColorStop(.05, `rgba(120,164,255,${.8 * an})`); luft.addColorStop(.22, `rgba(64,104,236,${.36 * an})`); luft.addColorStop(1, 'rgba(40,70,210,0)'); g.fillStyle = luft; g.fillRect(-125, -175, 250, 350);
    const erde = g.createRadialGradient(0, m, R - 150, 0, m, R); erde.addColorStop(0, '#03050d'); erde.addColorStop(.72, '#060d24'); erde.addColorStop(.95, '#0f2256'); erde.addColorStop(1, '#3a63cf'); g.fillStyle = erde; g.beginPath(); g.arc(0, m, R, 0, 2 * PI); g.fill();
    licht(g, sx, sy, 74 + 60 * blueh, [0, `rgba(255,255,255,${Math.min(1, kraft)})`], [.1, `rgba(255,246,232,${.9 * Math.min(1, kraft)})`], [.3, `rgba(170,198,255,${.42 * Math.min(1, kraft)})`], [1, 'rgba(110,150,255,0)']);
    g.fillStyle = lauf(g, sx - 130, 0, sx + 130, 0, [0, 'rgba(190,210,255,0)'], [.5, `rgba(235,242,255,${.75 * Math.min(1, kraft)})`], [1, 'rgba(190,210,255,0)']); g.fillRect(sx - 130, sy - .8, 260, 1.6);
    g.fillStyle = lauf(g, -112, -164, 60, 90, [0, 'rgba(255,255,255,.1)'], [.5, 'rgba(255,255,255,.015)'], [1, 'rgba(255,255,255,0)']); g.fillRect(-125, -175, 250, 350);
  }
  // Rahmen aus dunklem Glas mit Lichtkante, m = Größe, dick = 0 Linie bis 1 voller Rahmen, w = Winkel des Lichts
  function rahmen(g, m, dick, w, hell){
    const b = 128 * 2, h = 180 * 2, d = 24 * dick; g.fillStyle = lauf(g, -150 * m, -197 * m, 150 * m, 197 * m, [0, '#77797f'], [.16, '#3b3c41'], [.42, '#1b1b1e'], [.6, '#2a2b2f'], [.82, '#57595f'], [1, '#2b2c30']); g.beginPath(); for (const v of [d, -d]) g.roundRect(-(b + v) / 2 * m, -(h + v) / 2 * m, (b + v) * m, (h + v) * m, (114 + v / 2) * m); g.fill('evenodd');
    for (const [v, a] of [[d, .9], [-d, .7]]) { g.beginPath(); g.roundRect(-(b + v) / 2 * m, -(h + v) / 2 * m, (b + v) * m, (h + v) * m, (114 + v / 2) * m); g.lineWidth = 1.2 * Math.sqrt(m); g.strokeStyle = schein(g, w, .6, hell * a, .26 * a); g.stroke(); }
  }
  // t = Sekunden seit Beginn, e = Sekunden seit dem Abflug (kleiner 0: noch nicht). b, h in Einheiten des Entwurfs
  const WEG = .5, WEIT = 7.4, MITTE = -74, wachs = e => { const x = klemme((e - WEG) / 1.15); return Math.pow(WEIT, x * x * (1.9 - .9 * x)); };
  function male(g, t, e, b, h){
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(-b / 2, -h / 2, b, h); g.save(); g.translate(0, MITTE);
    const u = runden(t), p = ort(t), k = feder(t - LOS, .95, .5), zu = feder(t - 1.4, 1.5, .66), an = glatt((t - 1.15) / 1.5), ab = glatt(e / .5), hol = 1 - .07 * Math.sin(PI * klemme(e / WEG)), wank = klemme(t - 1.4) * (1 - glatt(e / .3)), w = Math.atan2(p[1], p[0]) - Math.max(0, e) * 2.4;
    if (an > 0 && e < WEG + .5) licht(g, 0, 20, 330, [0, `rgba(74,112,214,${.2 * an * (1 - glatt((e - WEG) / .5))})`], [1, 'rgba(50,80,210,0)']);
    g.save(); g.translate(p[0] * .03 * wank, p[1] * .025 * wank);
    if (e > WEG) {                                             // Der Glasrahmen fliegt am Auge vorbei, zwei feine Lichtlinien voraus
      for (const [d, a] of [[.1, .4]]) { const m = wachs(e + d * glatt((e - WEG) / .35)); g.lineWidth = 1.6 * Math.sqrt(m); g.strokeStyle = schein(g, w + d * 6, .6, a, a * .22); kasten(g, 280 * m, 384 * m, 126 * m); g.stroke(); }
      const m = wachs(e); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; kasten(g, 232 * m, 336 * m, 103 * m); g.fill(); g.globalCompositeOperation = 'source-over'; rahmen(g, m, 1, w, 1);
    } else if (t > LOS) {
      g.scale(hol, hol);
      if (e > 0) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; kasten(g, LB + 8, LH + 8, LR + 4); g.fill(); g.globalCompositeOperation = 'source-over'; }
      g.scale(k, k);
      if (an > 0) { g.save(); kasten(g, 2 * BB - 23 * zu, 2 * BH - 23 * zu, BR - 11.5 * zu); g.clip(); g.globalAlpha = klemme(an * 2.5) * (1 - glatt((e - .14) / .36)); if (g.globalAlpha > 0) himmel(g, t, an, ab); g.restore(); }
      if (zu > 0) rahmen(g, 1, zu, w, .95);
      // Lichtspur auf der Bahn, erst nur so weit, wie der Flieger schon war
      const lang = Math.min(.42, Math.max(.02, u * .9)), a = (1 - ab); g.beginPath(); if (u < 1) for (let i = 0; i <= 90; i++) { const q = bahn(u * i / 90); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } else g.roundRect(-BB, -BH, 2 * BB, 2 * BH, BR);
      const wi = Math.atan2(p[1], p[0]); g.lineCap = 'butt'; g.lineJoin = 'round'; if (a > 0) for (const [dick, hell] of [[14, .07], [6, .16], [2, .95]]) { g.lineWidth = dick; g.strokeStyle = schein(g, wi, lang, hell * a, dick < 3 ? .3 * a * (1 - klemme(zu)) : 0); g.stroke(); }
    }
    g.restore();
    // Erst ein Lichtpunkt, dann der Flieger. Beim Abflug taucht er in die Scheibe
    const rein = e > 0 ? glatt(e / .46) : 0, lage = x => { const q = ort(x, t), v = e > 0 ? glatt((e - (t - x)) / .46) : 0; return [q[0] * (1 - v) + 30 * v, q[1] * (1 - v) + 62 * v]; };
    const punkt = feder(t - .05, 1.6, .6), flug = feder(t - LOS + .02, 1.5, .62), q = lage(t), v = lage(t - .03);
    if (rein < 1) { const n = punkt * (1 - klemme(flug) * .45) * (1 - rein), puls = 1 + .25 * Math.sin(PI * klemme((t - .3) / .34)); licht(g, q[0], q[1], 62 * puls, [0, `rgba(170,194,255,${.6 * n})`], [.25, `rgba(110,142,255,${.24 * n})`], [1, 'rgba(90,120,255,0)']);
      if (flug < .6) { g.globalAlpha = klemme(punkt * 2) * (1 - flug / .6); g.fillStyle = '#fff'; g.beginPath(); g.arc(q[0], q[1], 7.5 * punkt * puls, 0, 2 * PI); g.fill(); g.globalAlpha = 1; }
      if (flug > 0) { const m = .86 * flug * (1 - rein * .9); g.save(); g.globalAlpha = klemme(flug * 2) * (1 - glatt((rein - .6) / .4)); g.translate(q[0], q[1]); g.rotate(Math.atan2(q[1] - v[1], q[0] - v[0])); g.scale(m, m); g.fillStyle = '#fff'; g.fill(FORM); g.restore(); } }
    // Schrift steigt weich auf und wird dort heller, wo der Flieger gerade vorbeikommt
    g.font = '600 44px Startschrift,-apple-system,sans-serif'; g.textAlign = 'center'; const ganz = g.measureText(WORT).width + (WORT.length - 1) * ENG;
    for (let i = 0; i < WORT.length; i++) { const c = WORT[i], x = g.measureText(WORT.slice(0, i + 1)).width + i * ENG - g.measureText(c).width / 2 - ganz / 2, x0 = klemme((t - 1.75 - i * .04) / .75), a = 1 - Math.pow(1 - x0, 4), f = glatt((e - i * .012) / .3); if (a <= 0 || f >= 1) continue;
      const nah = p[1] > 60 ? Math.exp(-Math.pow((p[0] - x) / 46, 2)) : 0; g.globalAlpha = a * (1 - f); g.fillStyle = `rgb(${Math.round(214 + 41 * nah)},${Math.round(215 + 40 * nah)},${Math.round(220 + 35 * nah)})`; g.fillText(c, x, 300 + (1 - a) * 26 + f * 16); }
    g.restore(); g.globalAlpha = 1;
  }
  const bereit = Promise.resolve();
  function bau(offen){
    const d = document.createElement('div'); d.id = 'start'; d.style.cssText = 'position:fixed;inset:0;z-index:99999;overflow:hidden;pointer-events:none';
    d.innerHTML = `<style>@font-face{font-family:Startschrift;font-weight:600;src:url(${ORT}schrift.woff2)}</style><canvas style="position:absolute;left:0;top:0;width:100%;height:100%"></canvas>`;
    document.documentElement.append(d); const c = d.querySelector('canvas'), g = c.getContext('2d'), t0 = performance.now(); let s = 1, ab = null, t1 = 0, tot = false; document.fonts.load('600 62px Startschrift').catch(() => 0);
    const mass = () => { const f = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * f; c.height = innerHeight * f; s = Math.min(innerHeight / 800, innerWidth / 1180) || 1; g.setTransform(s * f, 0, 0, s * f, c.width / 2, c.height / 2); }; mass(); addEventListener('resize', mass);
    const zeit = () => offen ? 60 * DAUER + Date.now() / 1000 % DAUER : (performance.now() - t0) / 1000; let vor = 0;
    const bild = () => { if (tot) return; let t = zeit(); if (offen) { if (vor && t < vor - 1) offen += DAUER; vor = t; t += +offen - 1; } male(g, t, ab ? ab.currentTime / 1000 : -1, innerWidth / s + 2, innerHeight / s + 2); requestAnimationFrame(bild); }; bild();
    // Durch die Scheibe. Die Ansicht dahinter ist weiter weg, wächst weniger und füllt die Öffnung dabei immer ganz aus, am Ende federt sie kurz nach
    const hinein = () => { const e = document.body, LANG = 2.3, rein = [], voll = Math.log(1.9), zuletzt = WEG + 1.15; let da = 0;
      for (let i = 0; i <= 92; i++) { const x = LANG * i / 92, p = Math.log(wachs(x)) / voll; if (p >= 1 && !da) da = x; rein.push({ transform: `scale(${.7 + .345 * glatt(p) - (da ? .045 * glatt((x - da) / (LANG - da)) : 0)})` }); }
      e.style.transformOrigin = `50% calc(50% + ${MITTE * s}px)`; ab = e.animate(rein, { duration: LANG * 1000, fill: 'backwards' });
      const fort = () => { if (!tot && (ab.playState === 'finished' || ab.currentTime / 1000 > zuletzt + .25)) { tot = true; d.remove(); removeEventListener('resize', mass); } if (!tot) requestAnimationFrame(fort); }; fort();
      ab.onfinish = () => { e.style.transformOrigin = ''; tot = true; d.remove(); window.STARTET = false; }; };
    return { hinein };
  }
  window.Startbild = { bau, male, bereit, AUF, DAUER };
  if (document.currentScript.dataset.app == null) return;
  // In der App nur beim echten Start, nicht bei Tests, Vorschau oder wenn sie sich nach einem Update neu lädt
  const q = new URLSearchParams(location.search), weiter = q.has('start'); let schon = false; try { schon = sessionStorage.gestartet; sessionStorage.gestartet = 1; } catch (e) { /* ohne Speicher einfach zeigen */ }
  if (!weiter && (location.search || schon)) return;
  window.STARTET = true; const b = bau(weiter ? 1 : 0), t0 = Date.now(); let karte = 0, da = 0;
  // Erst wenn Karte und Flieger stehen. Kommt nichts, nach 12 s trotzdem
  const uhr = setInterval(() => { const t = Date.now(), f = window.FF && window.FF.zustand(); if (!karte && document.body && document.body.classList.contains('karteDa')) karte = t; if (!da && f && f[2]) da = t;
    if (t - t0 < (weiter ? 800 : 3600) || !(karte && (da ? t - da > 3600 : t - karte > 3500)) && t - t0 < 12000) return; clearInterval(uhr); b.hinein(); }, 100);
})();
