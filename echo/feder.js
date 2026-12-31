// Federn wie bei der Dynamic Island: Position UND Tempo werden bei jeder Unterbrechung übernommen.
// Die Kurve wird einmal ausgerechnet und als fertige Bewegung an die Grafikeinheit gegeben. So bleibt
// sie flüssig, auch wenn der Prozessor gerade Flugdaten verarbeitet. Bewegt wird nur transform/opacity.
export const jetzt = () => document.timeline.currentTime || performance.now();

function loese(s, ms){
  const t = Math.max(0, (ms - s.t0) / 1000), w = 2 * Math.PI / s.resp, z = Math.min(0.999, s.damp);
  const d = s.von - s.nach, wd = w * Math.sqrt(1 - z * z), B = (s.v + z * w * d) / wd;
  const e = Math.exp(-z * w * t), c = Math.cos(wd * t), n = Math.sin(wd * t);
  return [s.nach + e * (d * c + B * n), e * ((B * wd - z * w * d) * c - (d * wd + z * w * B) * n)];
}

export class Federn {
  constructor(werte){ this.s = {}; for (const k in werte) this.s[k] = { von: werte[k], nach: werte[k], v: 0, t0: 0, resp: .4, damp: 1 }; }
  nach(ziel, art, t = jetzt()){                         // art: {resp, damp} für alle oder je Wert
    for (const k in ziel) {
      const s = this.s[k], [x, v] = loese(s, t), a = art[k] || art;
      this.s[k] = { von: x, nach: ziel[k], v, t0: t, resp: a.resp || .4, damp: a.damp || 1 };
    }
  }
  setze(werte){ for (const k in werte) Object.assign(this.s[k], { von: werte[k], nach: werte[k], v: 0 }); }
  bei(t){ const o = {}; for (const k in this.s) o[k] = loese(this.s[k], t)[0]; return o; }
  ziel(){ const o = {}; for (const k in this.s) o[k] = this.s[k].nach; return o; }
}

// Fertige Bewegung aus einer Funktion(zeit) -> transform
export function spiele(el, fn, t0, dauer, schritte, dann){
  const bilder = [];
  for (let i = 0; i <= schritte; i++) bilder.push({ transform: fn(t0 + dauer * i / schritte) });
  return spieleBilder(el, bilder, t0, dauer, dann);
}
// Steht ein Teil am Ende still, bleibt nur der fertige Wert stehen. Dutzende beendete Bewegungen kosten den Echo sonst bei jedem Tippen Zeit.
export function spieleBilder(el, bilder, t0, dauer, dann){
  const ende = bilder[bilder.length - 1].transform;
  if (!dann && bilder.every(b => b.transform === ende)) { if (el._a) { el._a.cancel(); el._a = null; } el.style.transform = ende; return null; }
  const satz = { transform: bilder.map(b => b.transform) }; if (bilder[0].offset != null) satz.offset = bilder.map(b => b.offset);      // als Liste je Eigenschaft liest es der Browser schneller ein
  const a = el.animate(satz, { duration: dauer, fill: 'both' });
  a.startTime = t0;                                     // alle Teile exakt gleichzeitig
  if (el._a) el._a.cancel();
  el._a = a;
  a.onfinish = () => { if (el._a === a) { el.style.transform = ende; el._a = null; a.cancel(); } if (dann) dann(); };
  return a;
}

// Einblenden mit Feder
const REIN = (() => {
  const f = new Federn({ p: 0 }); f.nach({ p: 1 }, { resp: .46, damp: .78 }, 0);
  return Array.from({ length: 25 }, (_, i) => f.bei(i * 700 / 24).p);
})();
// Zeigt einen Inhalt der Insel und holt das Mitwachsen nach, das im Verborgenen gespart wurde
export function zeigInhalt(el){ el.style.visibility = 'visible'; const h = el.parentNode; if (h._spaet) { h._spaet(); h._spaet = null; } }
export function blendeEin(el, { warte = 0, dy = 18, dx = 0, s = .92 } = {}){
  if (el.parentNode.className === 'skal') zeigInhalt(el);   // Teile darin erben das
  if (el._b) el._b.cancel();
  el._b = el.animate(REIN.map((p, i) => ({ opacity: Math.min(1, i / 5), transform: `translate(${dx * (1 - p)}px,${dy * (1 - p)}px) scale(${s + (1 - s) * p})` })),
    { duration: 700, delay: warte, fill: 'backwards' });
}
export function blendeAus(el, dauer = 110){
  if (el.style.visibility !== 'visible') return;
  if (el._b) el._b.cancel();
  const b = el._b = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.95)' }], { duration: dauer, easing: 'ease-in', fill: 'forwards' });
  b.onfinish = () => { el.style.visibility = 'hidden'; b.cancel(); };
}

// Die Insel: weiße Form, die zwischen Pille, Karte und Vollbild fließt.
// Vier Kreise und zwei Rechtecke statt Breite/Höhe: kein Neuzeichnen, nur Verschieben und Skalieren.
export class Insel {
  constructor(el, rect){
    this.el = el; this.f = new Federn(rect); this.wartet = 0; this.offen = null;
    const neu = c => { const d = document.createElement('i'); d.className = c; return d; };
    this.schatten = neu('sch'); this.k = [0, 1, 2, 3].map(() => neu('kr')); this.q = neu('re'); this.h = neu('re');
    el.prepend(this.schatten, ...this.k, this.q, this.h);
    this.huelle = el.querySelector('.huelle');
    // Jeder Inhalt bekommt eine Hülle, die mit der Form mitwächst. So ragt nie etwas heraus.
    this.inhalt = [...(this.huelle ? this.huelle.children : [])].map(k => { const s = document.createElement('div'); s.className = 'skal'; k.replaceWith(s); s.append(k); return { s, k }; });
    this._male(0);
  }
  nach(rect, art = AUF){ this.f.nach(rect, art); this._male(950); }
  fertig(){ if (!this.offen) return; clearTimeout(this.wartet); const o = this.offen; this.offen = null; o(); }   // angefangenes Schlucken zu Ende bringen
  // Kurz zusammenziehen, dann mit Schwung wieder auf: der Moment, in dem ein neues Flugzeug kommt
  schlucke(klein, gross, mitte){
    this.fertig();
    this.nach(klein, ZU);
    this.offen = () => { mitte(); this.nach(gross, AUF); };
    this.wartet = setTimeout(() => this.fertig(), 130);
  }
  springe(rect){ this.fertig(); this.f.setze(rect); this._male(0); }
  _male(dauer){
    const t0 = jetzt(), n = dauer ? 48 : 1, f = this.f; dauer = dauer || 1;
    const werte = Array.from({ length: n + 1 }, (_, i) => { const r = f.bei(t0 + dauer * i / n); r.r = Math.max(1, Math.min(r.r, r.w / 2, r.h / 2)); return r; });
    const los = (el, fn) => spieleBilder(el, werte.map(r => ({ transform: fn(r) })), t0, dauer);
    const z = v => v.toFixed(3), e = f.ziel();             // Schatten: Ecken passend zur Zielform
    const ecke = () => { this.schatten.style.borderRadius = `${e.r / e.w * 200}px / ${e.r / e.h * 200}px`; };
    clearTimeout(this.eckZeit); if (dauer > 1) this.eckZeit = setTimeout(ecke, 180); else ecke();
    this.k.forEach((el, i) => los(el, r => `translate(${z(i % 2 ? r.x + r.w - 2 * r.r : r.x)}px,${z(i > 1 ? r.y + r.h - 2 * r.r : r.y)}px) scale(${(r.r / 64).toFixed(5)})`));
    los(this.q, r => `translate(${z(r.x)}px,${z(r.y + r.r)}px) scale(${(r.w / 100).toFixed(5)},${(Math.max(0, r.h - 2 * r.r) / 100).toFixed(5)})`);
    los(this.h, r => `translate(${z(r.x + r.r)}px,${z(r.y)}px) scale(${(Math.max(0, r.w - 2 * r.r) / 100).toFixed(5)},${(r.h / 100).toFixed(5)})`);
    los(this.schatten, r => `translate(${z(r.x)}px,${z(r.y)}px) scale(${(r.w / 200).toFixed(5)},${(r.h / 200).toFixed(5)})`);
    if (this.beiStart && dauer > 1) this.beiStart();
    if (this.beiRuhe) { clearTimeout(this.ruheZeit); this.ruheZeit = setTimeout(() => this.beiRuhe(this.f.ziel()), dauer > 1 ? 800 : 0); }
    if (!this.huelle) return;
    los(this.huelle, r => `translate(${z(r.x)}px,${z(r.y)}px)`);
    for (const { s, k } of this.inhalt) {
      if (k.dataset.fest != null) continue;
      const mit = () => { const b = k.offsetWidth || 1, h = k.offsetHeight || 1; los(s, r => { const m = Math.min(1, r.w / b, r.h / h); return `translate(${z((Math.min(r.w, b) - m * b) / 2)}px,0) scale(${m.toFixed(5)})`; }); };
      if (k.style.visibility === 'visible') { s._spaet = null; mit(); } else s._spaet = mit;      // Unsichtbares wächst erst mit, wenn es gebraucht wird
    }
  }
}
// Breite läuft voraus, Höhe zieht nach: das macht die Bewegung flüssig-zäh statt blechern
export const AUF = { x: { resp: .42, damp: .8 }, w: { resp: .42, damp: .74 }, y: { resp: .5, damp: .8 }, h: { resp: .52, damp: .74 }, r: { resp: .45, damp: 1 } };
export const ZU = { x: { resp: .4, damp: .86 }, w: { resp: .42, damp: .84 }, y: { resp: .36, damp: .88 }, h: { resp: .34, damp: .88 }, r: { resp: .4, damp: 1 } };
