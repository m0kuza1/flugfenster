// Karte als Bild: Der Standort ändert sich fast nie. Also rechnet das Gerät die Karte einmal in mehreren
// Maßstäben aus, speichert die Bilder beim Server und verschiebt danach nur noch Bilder.
import { boden, istLeer } from './grund.js';
const STIL = 5;                                          // hochzählen, wenn sich das Aussehen ändert
export const STUFEN = [8, 13, 20, 32, 51, 82];          // halbe Kantenlänge in km
const NAMEN = { hell: { text: '#4A4D68', hof: 'rgba(243,243,251,.9)', iata: '#3E45A8' }, dunkel: { text: '#E2E4FA', hof: 'rgba(14,16,34,.85)', iata: '#C3C7FF' } };
export const kante = breitePx => Math.max(1280, Math.min(2560, Math.round(breitePx * 2 / 128) * 128));
export const schluessel = (lat, lon, N, R, dunkel, blick = 0) => `${lat.toFixed(4)}x${lon.toFixed(4)}_${N}_${R}_s${STIL}${dunkel ? 'd' : ''}${blick ? '_g' + blick : ''}`.replace(/-/g, 'm');
function lade(src){ return new Promise((ok, nein) => { const b = new Image(); b.onload = () => ok(b); b.onerror = nein; b.src = src; }); }

// Namen aufs fertige Bild: Flughäfen zuerst, dann große Städte, kleine Orte nur, wo Platz ist
async function beschrifte(b, orte, lat, lon, N, g, dunkel, blick){
  await Promise.all(['500', '600'].map(w => document.fonts.load(w + ' 30px Muc'))).catch(() => {});
  const x = b.getContext('2d'), f = N / 2560, F = NAMEN[dunkel ? 'dunkel' : 'hell'], z = Math.log2(g / 512), mx = (lon + 180) / 360, my = .5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI), B = blick * Math.PI / 180, belegt = [];
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  for (const o of orte) {
    if (o.art === 'viertel' && z < 11.6 || o.art === 'town' && z < 9.4) continue;
    const dx = (o.x - mx) * g, dy = (o.y - my) * g; let py; const px = dx * Math.cos(B) + dy * Math.sin(B) + N / 2, gr = (o.art === 'city' ? 31 : o.art === 'flughafen' ? 27 : 21) * f;
    x.font = `${o.art === 'city' || o.art === 'flughafen' ? 600 : 500} ${gr}px Muc, Barlow, sans-serif`; const w = x.measureText(o.n).width / 2; py = dy * Math.cos(B) - dx * Math.sin(B) + N / 2;
    if (Math.abs(px - N / 2) < w + 26 * f && Math.abs(py - N / 2) < gr / 2 + 30 * f) py = N / 2 + 30 * f + gr;      // der eigene Standort sitzt in der Mitte, der Name rückt darunter
    const luft = o.art === 'viertel' ? 46 * f : 14 * f, q = [px - w - luft, py - gr - luft * .5, px + w + luft, py + gr + luft * .5];
    if (q[0] < 0 || q[1] < 0 || q[2] > N || q[3] > N || belegt.some(k => k[0] < q[2] && k[2] > q[0] && k[1] < q[3] && k[3] > q[1])) continue; belegt.push(q);
    x.globalAlpha = o.art === 'viertel' ? .72 : 1; x.lineWidth = 5 * f; x.strokeStyle = F.hof; x.strokeText(o.n, px, py); x.fillStyle = o.art === 'flughafen' ? F.iata : F.text; x.fillText(o.n, px, py); x.globalAlpha = 1;
  }
}
// Ruft fertig(R, bild) für jede Stufe, sobald sie da ist. Vorhandene zuerst, fehlende werden gerechnet.
// blick: Himmelsrichtung, die auf dem Bild oben liegt. Die Namen bleiben trotzdem waagerecht
export async function karten(lat, lon, N, dunkel, blick, reihenfolge, fertig, aktuell, da = false){
  const fehlen = [];      // da: es ist schon eine Karte zu sehen, der Rest hat Zeit
  for (const R of reihenfolge) {
    try { const b = await lade('/api/karte/' + schluessel(lat, lon, N, R, dunkel, blick)); if (!aktuell()) return; if (istLeer(b)) throw 0; da = true; fertig(R, b); } catch (e) { fehlen.push(R); }
  }
  for (const R of fehlen) {
    if (!aktuell()) return; const g = 40075016.686 * Math.cos(lat * Math.PI / 180) / (2000 * R / N);
    const k = await boden.male({ x: (lon + 180) / 360, y: .5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI), g, w: N, h: N, f: N / 2560, blick, hell: !dunkel, tag: 0, lebt: aktuell, hinten: true, eilig: !da, grob: true }); if (!k || !aktuell()) return;
    await beschrifte(k.bild, k.orte, lat, lon, N, g, dunkel, blick);
    const jpg = await new Promise(ok => k.bild.toBlob(ok, 'image/jpeg', .9)); k.bild.width = k.bild.height = 1; if (!jpg) throw new Error('Kein Speicher für die Karte');
    // Fehlte unterwegs etwas, gilt das Bild nur bis zum nächsten Start. Ebenso, wenn der Server nicht speichern konnte
    const key = '/api/karte/' + schluessel(lat, lon, N, R, dunkel, blick), r = k.ganz ? await fetch(key, { method: 'POST', headers: { 'X-Flugfenster': '1' }, body: jpg }).catch(() => null) : null;
    const b = await lade(r && r.ok ? key : URL.createObjectURL(jpg)).catch(() => lade(URL.createObjectURL(jpg))); if (!aktuell()) return; da = true; fertig(R, b);
  }
}

// Unscharfe Mini-Kopie für das Glas. Einmal gerechnet, danach nur verschoben: Milchglas ohne teuren Live-Filter.
export const GLAS = 320;
export function unscharf(bild){
  const c = document.createElement('canvas'); c.width = c.height = GLAS; const x = c.getContext('2d');
  x.filter = 'blur(3.5px) saturate(1.9)'; x.drawImage(bild, -6, -6, GLAS + 12, GLAS + 12);
  return new Promise(ok => c.toBlob(b => ok(URL.createObjectURL(b)), 'image/png'));
}
