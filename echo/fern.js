// Einen Flug weltweit verfolgen: Rechnen und Strecke zeichnen. Die Weltkarte wird je Flug einmal als Bild
// gerechnet, danach bewegt sich nur noch der Flieger. So bleibt es auch auf dem Echo leicht.
import { stil, ladeMapLibre } from './karte.js';
const rad = d => d * Math.PI / 180, grad = r => r * 180 / Math.PI;

export function strecke(a, b){                           // Meter auf der Erdkugel
  const p1 = rad(a.lat), p2 = rad(b.lat), h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function punkt(a, b, f){                          // Punkt auf der kürzesten Strecke, f von 0 bis 1
  const d = strecke(a, b) / 6371000; if (d < 1e-6) return { lat: a.lat, lon: a.lon };
  const [la1, lo1, la2, lo2] = [a.lat, a.lon, b.lat, b.lon].map(rad), A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2), y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
  return { lat: grad(Math.atan2(A * Math.sin(la1) + B * Math.sin(la2), Math.hypot(x, y))), lon: grad(Math.atan2(y, x)) };
}
function kurs(a, b){
  const p1 = rad(a.lat), p2 = rad(b.lat), dl = rad(b.lon - a.lon);
  return (grad(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl))) + 360) % 360;
}
// Route aus der Datenbank nur zeigen, wenn das Flugzeug ungefähr darauf liegt
export function routeZu(route, ort){
  const o = route && route.origin, z = route && route.destination; if (!o || !z || o.lat == null || z.lat == null) return null;
  return !ort || strecke(o, ort) + strecke(ort, z) < 250000 + strecke(o, z) * 1.15 ? route : null;
}
const STILL = 90000;                                     // so lange ohne Signal, dann wird geschätzt
export function stand(f, t = Date.now()){
  const l = f.letzte, r = routeZu(f.route, l), z = r && r.destination, still = t - l.zeit > STILL;
  let ort = { lat: l.lat, lon: l.lon }, k = l.kurs, art = 'live';
  if (l.boden) art = z && strecke(ort, z) < 15000 ? 'gelandet' : 'boden';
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

export class Weltkarte {
  constructor(el, form){ this.el = el; this.form = form; this.bild = null; this.lauf = 0; this.key = ''; el.innerHTML = '<svg></svg>'; this.svg = el.querySelector('svg'); }
  leeren(){ this.lauf++; this.key = ''; if (this.bild) { URL.revokeObjectURL(this.bild.src); this.bild.remove(); this.bild = null; } this.svg.innerHTML = ''; }
  async zeige(f, s, m){                                  // m: {W, H, u, dunkel, links, oben, rechts, unten}
    const o = s.r && s.r.origin, z = s.r && s.r.destination;
    const key = [f.hex, f.nr, o ? o.icao + z.icao : Math.round(s.ort.lat / 6) + '|' + Math.round(s.ort.lon / 6), m.W, m.H, m.dunkel].join('_');
    if (key !== this.key) {
      const wechsel = this.key.split('_')[0] !== f.hex; this.key = key; const lauf = ++this.lauf; if (wechsel) { this.svg.innerHTML = ''; if (this.bild) this.bild.style.opacity = 0; }
      const ps = fortlaufend(o ? [...linie(o, s.ort), ...linie(s.ort, z)] : [s.ort]), xs = ps.map(p => p.x), ys = ps.map(p => p.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), bw = m.W - m.links - m.rechts, bh = m.H - m.oben - m.unten;
      const zoom = Math.max(.6, Math.min(7.5, o ? Math.log2(Math.min(bw / Math.max(1e-6, x1 - x0), bh / Math.max(1e-6, y1 - y0)) / 512) : 5)), g = 512 * 2 ** zoom;
      const cx = (x0 + x1) / 2 - (m.links + bw / 2 - m.W / 2) / g, cy = (y0 + y1) / 2 - (m.oben + bh / 2 - m.H / 2) / g;
      try { await this._rechne(cx, cy, zoom, m, lauf); } catch (e) { console.warn('Weltkarte', e); if (lauf === this.lauf) { this.sicht = { cx, cy, g, W: m.W, H: m.H }; setTimeout(() => { if (lauf === this.lauf) this.key = ''; }, 60000); } }
      if (lauf !== this.lauf) return;
    }
    if (this.sicht) this._male(f, s, m);
  }
  async _rechne(cx, cy, zoom, m, lauf){
    await ladeMapLibre(); if (lauf !== this.lauf) return;
    const box = document.createElement('div'); box.style.cssText = `position:fixed;left:-9999px;top:0;width:${m.W}px;height:${m.H}px`; document.body.append(box);
    let karte;
    try {
      const st = stil(m.u * .8, m.dunkel); st.layers = st.layers.filter(l => ['bg', 'gruen', 'wasser', 'grenze'].includes(l.id));
      karte = new window.maplibregl.Map({ container: box, style: st, center: [cx * 360 - 180, grad(2 * Math.atan(Math.exp((.5 - cy) * 2 * Math.PI)) - Math.PI / 2)], zoom, interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: Math.min(2, devicePixelRatio || 1), preserveDrawingBuffer: true });
      await new Promise((ok, nein) => { const t = setTimeout(() => nein(new Error('Karte lädt zu lange')), 60000); karte.once('idle', () => { clearTimeout(t); ok(); }); });
      const c = karte.getCenter(), blob = await new Promise(ok => karte.getCanvas().toBlob(ok, 'image/png')); if (lauf !== this.lauf) return;
      // Am Kartenrand schiebt MapLibre die Mitte zurück. Deshalb zählt die echte Mitte, nicht die gewünschte.
      this.sicht = { cx: mx(c.lng) + Math.round(cx - mx(c.lng)), cy: my(c.lat), g: 512 * 2 ** karte.getZoom(), W: m.W, H: m.H };
      const b = new Image(); b.src = URL.createObjectURL(blob); await b.decode(); if (lauf !== this.lauf) return URL.revokeObjectURL(b.src);
      if (this.bild) { URL.revokeObjectURL(this.bild.src); this.bild.remove(); } this.bild = b; this.svg.before(b);
    } finally { if (karte) karte.remove(); box.remove(); }
  }
  _male(f, s, m){
    const v = this.sicht, u = m.u, xy = p => [(p.x - v.cx) * v.g + v.W / 2, (p.y - v.cy) * v.g + v.H / 2];
    const nah = p => { const x = mx(p.lon); return { x: x + Math.round(v.cx - x), y: my(p.lat) }; };
    const d = ps => ps.map((p, i) => (i ? 'L' : 'M') + xy(p).map(n => n.toFixed(1)).join(' ')).join(''), o = s.r && s.r.origin, z = s.r && s.r.destination;
    const start = nah(s.ort).x, hin = o ? fortlaufend(linie(s.ort, o), start) : [], rest = o ? fortlaufend(linie(s.ort, z), start) : [], [fx, fy] = xy(nah(s.ort));
    const ziel = (a, ps) => { const [x, y] = xy(ps[ps.length - 1]), t = a.iata || a.icao || '', b = (t.length * 17 + 26) * u, hoch = (y > fy ? 1 : -1) * (Math.hypot(x - fx, y - fy) < 60 * u ? 66 : 40) * u;      // dem Flieger ausweichen
      return `<circle cx="${x}" cy="${y}" r="${9 * u}" class="fpunkt"/><g transform="translate(${x} ${y + hoch})"><rect x="${-b / 2}" y="${-18 * u}" width="${b}" height="${36 * u}" rx="${18 * u}" class="fschild"/><text y="${8 * u}" font-size="${23 * u}"></text></g>`; };
    // Nur neu zeichnen, wenn sich auf dem Bildschirm wirklich etwas bewegt
    const neu = [this.key, fx.toFixed(0), fy.toFixed(0), Math.round(s.kurs), s.art].join(); if (neu === this.gemalt && this.svg.firstChild) return; this.gemalt = neu;
    this.svg.setAttribute('viewBox', `0 0 ${v.W} ${v.H}`);
    this.svg.innerHTML = (o ? `<path d="${d(rest)}" class="frest" stroke-width="${4 * u}" stroke-dasharray="${.1 * u} ${11 * u}"/><path d="${d(hin)}" class="fhin" stroke-width="${6 * u}"/>${ziel(o, hin)}${ziel(z, rest)}` : '')
      + `<g transform="translate(${fx.toFixed(1)} ${fy.toFixed(1)}) rotate(${Math.round(s.kurs)}) scale(${(2.9 * u).toFixed(3)})" class="fflieger${s.art === 'live' ? '' : ' matt'}"><path d="${this.form(f.typ)}"/></g>`;
    if (o) [o, z].forEach((a, i) => { this.svg.querySelectorAll('text')[i].textContent = a.iata || a.icao || ''; });      // fremde Daten nie als HTML
  }
}
