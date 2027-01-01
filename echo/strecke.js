// Rechnen auf der Erdkugel und die Frage: Passt diese Strecke zu dem, was das Flugzeug gerade tut?
const rad = d => d * Math.PI / 180, grad = r => r * 180 / Math.PI;
export function strecke(a, b){                           // Meter
  const p1 = rad(a.lat), p2 = rad(b.lat), h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function kurs(a, b){
  const p1 = rad(a.lat), p2 = rad(b.lat), dl = rad(b.lon - a.lon);
  return (grad(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl))) + 360) % 360;
}
// Die Datenbanken kennen nur die übliche Strecke zum Rufzeichen und liegen oft daneben (KLM35G: Düsseldorf → Amsterdam
// statt Amsterdam → Bukarest). Deshalb zählen Umweg, Flugrichtung und Höhe. l: {lat, lon, h in m, kurs}
// Ergebnis: null = passt nicht, sonst je kleiner desto besser. Gleiche Regel wie passung() in server.py.
export function passung(r, l){
  const o = r && r.origin, z = r && r.destination; if (!o || !z || o.lat == null || z.lat == null) return null;
  const ganz = strecke(o, z) / 1000, weg = strecke(o, l) / 1000, rest = strecke(l, z) / 1000;
  if (ganz < 20) return null;
  const grenze = 40 + .15 * ganz + Math.max(0, ganz - 4000) * .15 + (Math.min(weg, rest) < 80 ? 40 : 0), umweg = weg + rest - ganz;
  if (umweg > grenze) return null;
  const ab = Math.abs((l.kurs - kurs(l, z) + 540) % 360 - 180);
  if (l.h > 3000 && weg > 40 && rest > 120 && ab > 100) return null;       // fliegt vom Ziel weg
  if (l.h > 6000 && (rest < l.h / 90 || weg < l.h / 200)) return null;      // viel zu hoch für so nah am Flughafen
  return umweg / grenze + (l.h > 1200 ? ab / 90 : 0);
}
// Beste Strecke aus allen Quellen. bisher: bleibt, solange die andere nicht deutlich besser passt.
export function besteRoute(r, l, bisher){
  if (!r) return null; let best = null, bw = 9, alt = null;
  for (const k of [r, ...(r.andere || [])]) {
    let w = passung(k, l); if (w == null) continue;
    if (k.heim === false) w += .6;                          // berührt das Heimatland der Airline nicht, eine andere Quelle kennt meist die richtige
    if (bisher && k.origin.icao === bisher.origin.icao && k.destination.icao === bisher.destination.icao) alt = { k, w };
    if (w < bw - .02) { bw = w; best = k; }
  }
  if (alt && alt.w < bw + .3) best = alt.k;
  return best && { ...r, origin: best.origin, destination: best.destination };
}
