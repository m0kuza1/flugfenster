// Startbild: Kabinenfenster, die Blende geht hoch, draußen zieht ein Flieger vorbei. Ist die Ansicht dahinter bereit, geht es durch die Scheibe hinein.
// Dieselben Bilder stecken in der Startanimation des Geräts (bootanimation.zip) und in der Wartseite start.html
(() => {
  const B = 440, H = 600, X = 220, Y = 226, DAUER = 4, AUF = 2.6, ORT = document.currentScript.src.replace(/[^/]*$/, '');
  const klemme = x => Math.max(0, Math.min(1, x)), glatt = x => { x = klemme(x); return x * x * (3 - 2 * x); };
  let z = 7; const wurf = () => (z = z * 16807 % 2147483647) / 2147483647;
  function wolken(w, h, n, hell, farbe){ const k = document.createElement('canvas'); k.width = w; k.height = h; const q = k.getContext('2d');
    for (let i = 0; i < n; i++) { const r = 16 + wurf() * 34, x = wurf() * w, y = h * .42 + wurf() * h * .5 + r * .3; for (const d of [-w, 0, w]) { const v = q.createRadialGradient(x + d, y, 0, x + d, y, r); v.addColorStop(0, `rgba(${farbe},${hell})`); v.addColorStop(1, `rgba(${farbe},0)`); q.fillStyle = v; q.fillRect(x + d - r, y - r, 2 * r, 2 * r); } } return k; }
  const fern = wolken(300, 110, 70, .3, '214,150,160'), nah = wolken(450, 130, 90, .42, '120,112,170'), sterne = [...Array(26)].map(() => [wurf() * 210, wurf() * 120, .4 + wurf() * .8, wurf() * 6.28]), F = new Image();
  const bereit = new Promise(r => { F.onload = F.onerror = r; F.src = ORT + 'flieger.webp'; });
  const form = (g, b, h, r) => { g.beginPath(); g.roundRect(X - b / 2, Y - h / 2, b, h, r); }, lauf = (g, y0, y1, ...p) => { const v = g.createLinearGradient(0, y0, 0, y1); p.forEach(q => v.addColorStop(...q)); return v; };
  // Blick nach draußen. s = Sekunde der Schleife, auf = wie weit die Blende oben ist, da = Deckkraft des Fliegers
  function himmel(g, s, auf, da = 1){
    const L = X - 112, O = Y - 164; g.save(); g.clearRect(0, 0, B, H); form(g, 226, 330, 101); g.clip();
    g.fillStyle = lauf(g, O, O + 328, [0, '#0e1433'], [.34, '#35336e'], [.56, '#8c4f82'], [.72, '#e58066'], [.82, '#ffc27a'], [1, '#6b4a78']); g.fillRect(L - 1, O - 1, 226, 330);
    g.fillStyle = '#fff'; for (const [x, y, r, p] of sterne) { g.globalAlpha = (.35 + .35 * Math.sin(p + s / DAUER * 12.5664)) * (1 - y / 130); g.beginPath(); g.arc(L + x + 6, O + y + 8, r, 0, 6.3); g.fill(); } g.globalAlpha = 1;
    const zug = (k, y) => { for (let x = L - (s / DAUER * k.width) % k.width; x < L + 225; x += k.width) g.drawImage(k, Math.round(x), y); };       // ganze Pixel, sonst sieht man die Naht
    zug(fern, O + 178);
    const t = Math.min(1, s / 2.9), b = 212, h = b * (F.height / F.width || .3), x = L - b - 14 + t * (224 + b + 28), y = O + 128 - t * 34 + Math.sin(t * 12.566) * 1.6;
    if (F.width && da > 0) { g.save(); g.globalAlpha = da; g.translate(x + b / 2, y); g.rotate(-.075); g.drawImage(F, -b / 2, -h / 2, b, h);
      const blitz = Math.max(0, 1 - Math.abs((s % 1.333) - .2) / .1); if (blitz) { const v = g.createRadialGradient(-4, 15, 0, -4, 15, 15); v.addColorStop(0, `rgba(255,90,80,${blitz})`); v.addColorStop(1, 'rgba(255,60,60,0)'); g.fillStyle = v; g.fillRect(-22, -3, 36, 36); } g.restore(); }
    zug(nah, O + 218);
    if (auf < 1) { const u = O + 328 * (1 - auf); g.fillStyle = lauf(g, u - 328, u, [0, '#8d90a8'], [1, '#c9cad8']); g.fillRect(L - 1, u - 340, 226, 340); g.fillStyle = 'rgba(40,42,66,.5)'; g.fillRect(X - 30, u - 17, 60, 5); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(L - 1, u, 226, 5); }
    const v = g.createLinearGradient(L, O, L + 224, O + 240); v.addColorStop(0, 'rgba(255,255,255,.13)'); v.addColorStop(.38, 'rgba(255,255,255,.02)'); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(L - 1, O - 1, 226, 330); g.restore();
  }
  // Kabinenwand mit ausgestanztem Fenster. licht = Abendlicht auf der Wand, steigt mit der Blende
  function wand(g, licht){
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, B, H);
    const v = g.createRadialGradient(X, Y, 90, X, Y, 219); v.addColorStop(0, `rgba(226,140,110,${.46 * licht})`); v.addColorStop(.72, `rgba(226,140,110,${.1 * licht})`); v.addColorStop(1, 'rgba(226,140,110,0)'); g.fillStyle = v; g.fillRect(0, 0, B, H);
    form(g, 288, 392, 128); g.fillStyle = lauf(g, Y - 196, Y + 196, [0, '#3a4064'], [.5, '#272b47'], [1, '#4b4a6b']); g.fill();
    form(g, 252, 356, 112); g.fillStyle = lauf(g, Y - 178, Y + 178, [0, '#0d0f1d'], [1, '#2b2b45']); g.fill();
    g.globalCompositeOperation = 'destination-out'; form(g, 224, 328, 100); g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over';
    form(g, 224, 328, 100); g.lineWidth = 2; g.strokeStyle = 'rgba(255,214,190,.28)'; g.stroke();
  }
  function bau(offen){
    const d = document.createElement('div'); d.id = 'start';
    d.innerHTML = `<style>#start{position:fixed;inset:0;z-index:99999;overflow:hidden;--s:min(calc(100vh / 800),calc(100vw / 1180));pointer-events:none}#start .sraum{position:absolute;left:50%;top:50%;width:${B}px;height:${H}px;margin:${-H / 2}px 0 0 ${-B / 2}px;zoom:1;transform-origin:${X}px ${Y}px;will-change:transform}#start canvas{position:absolute;left:0;top:0;width:100%;height:100%}#start i{position:absolute;background:#000}
      #start b{position:absolute;left:0;right:0;top:482px;text-align:center;font:600 62px/1.2 Startschrift,Muc,sans-serif;color:#fff}#start u{position:absolute;inset:0;background:#000;transition:opacity .8s}
      @font-face{font-family:Startschrift;font-weight:600;src:url(${ORT}../fonts/barlow-latin-600-normal.woff2)}</style>
      <div class="sraum"><canvas width="${B}" height="${H}"></canvas><canvas width="${B * 2}" height="${H * 2}"></canvas><i style="left:-2000px;right:-2000px;top:-2000px;height:2001px"></i><i style="left:-2000px;right:-2000px;bottom:-2000px;height:2001px"></i><i style="left:-2000px;width:2001px;top:0;bottom:0"></i><i style="right:-2000px;width:2001px;top:0;bottom:0"></i><b>Flugfenster</b></div><u></u>`;
    document.documentElement.append(d); const raum = d.querySelector('.sraum'), [h, w] = d.querySelectorAll('canvas'), gh = h.getContext('2d'), gw = w.getContext('2d'), text = d.querySelector('b'), schwarz = d.querySelector('u'), s = Math.min(innerHeight / 800, innerWidth / 1180) || 1; gw.scale(2, 2);
    raum.style.transform = `scale(${s})`; raum.style.transformOrigin = '50% 50%'; text.style.opacity = offen ? 1 : 0; let los = performance.now(), an = true, licht = -1, weg = 0;
    const bild = () => { if (!an) return; const t = (performance.now() - los) / 1000 + (offen ? AUF : 0), auf = glatt((t - .7) / 1.35); himmel(gh, offen ? Date.now() / 1000 % DAUER : (t + DAUER - AUF) % DAUER, auf, weg ? 1 - (performance.now() - weg) / 350 : 1); if (Math.abs(auf - licht) > .02 || auf === 1 && licht !== 1) wand(gw, licht = auf); if (!offen) { const a = 1 - Math.pow(1 - klemme(t - 1.5), 3); text.style.opacity = a; text.style.transform = `translateY(${(1 - a) * 14}px)`; } requestAnimationFrame(bild); };
    bereit.then(() => { los = performance.now(); bild(); requestAnimationFrame(() => schwarz.style.opacity = 0); });
    // Durch die Scheibe: der Himmel löst sich in die echte Ansicht auf, dann rückt das Fenster näher, bis der Rahmen aus dem Bild ist
    const hinein = () => { const e = document.body, hoch = (H / 2 - Y) * s, weit = (innerHeight / 2 + hoch) / 64 * 1.08, rein = [], ran = [], ruck = (H / 2 - Y) * (1 - s);
      // Das Fenster wächst gleichmäßig auf uns zu. Die Ansicht dahinter ist weiter weg, wächst weniger und füllt die Öffnung dabei immer ganz aus
      for (let i = 0; i <= 48; i++) { const x = i / 48, q = x * x * x * (x * (6 * x - 15) + 10), w = Math.pow(weit / s, q) * s; ran.push({ transform: `translateY(${ruck}px) scale(${w})` }); rein.push({ transform: `scale(${.68 + .32 * glatt(q * Math.log(weit / s) / Math.log(1.98))})` }); }
      raum.style.transformOrigin = `${X}px ${Y}px`; raum.style.transform = ran[0].transform; e.style.transformOrigin = `50% calc(50% - ${hoch}px)`; weg = performance.now();
      text.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' }); h.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 800, delay: 300, easing: 'ease-in-out', fill: 'forwards' });
      const zeit = { duration: 2600, delay: 600 }, k = e.animate(rein, { ...zeit, fill: 'backwards' }); raum.animate(ran, { ...zeit, fill: 'forwards' });
      setTimeout(() => an = false, 1150); k.onfinish = () => { e.style.transformOrigin = ''; d.remove(); window.STARTET = false; }; };
    return { hinein };
  }
  window.Startbild = { bau, himmel, wand, bereit, AUF, DAUER };
  if (document.currentScript.dataset.app == null) return;
  // In der App nur beim echten Start, nicht bei Tests, Vorschau oder wenn sie sich nach einem Update neu lädt
  const q = new URLSearchParams(location.search), weiter = q.has('start'); let schon = false; try { schon = sessionStorage.gestartet; sessionStorage.gestartet = 1; } catch (e) { /* ohne Speicher einfach zeigen */ }
  if (!weiter && (location.search || schon)) return;
  window.STARTET = true; const b = bau(weiter), t0 = Date.now(); let karte = 0, da = 0;
  // Erst wenn Karte und Flieger stehen. Kommt nichts, nach 12 s trotzdem
  const uhr = setInterval(() => { const t = Date.now(), f = window.FF && window.FF.zustand(); if (!karte && document.body && document.body.classList.contains('karteDa')) karte = t; if (!da && f && f[2]) da = t;
    if (t - t0 < (weiter ? 800 : 3600) || !(karte && (da ? t - da > 3600 : t - karte > 3500)) && t - t0 < 12000) return; clearInterval(uhr); b.hinein(); }, 100);
})();
