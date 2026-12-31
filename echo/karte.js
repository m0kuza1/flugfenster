// Karte als Bild: Der Standort ändert sich fast nie. Also rechnet das Gerät die Karte einmal in mehreren
// Maßstäben aus, speichert die Bilder beim Server und verschiebt danach nur noch Bilder.
const STIL = 2;                                          // hochzählen, wenn sich das Aussehen ändert
export const STUFEN = [8, 13, 20, 32, 51, 82];          // halbe Kantenlänge in km
const HELL = { hof: '#FFFFFF', iata: '#3E45A8', land: '#F3F3FA', stadt: '#EAEAF5', gruen: '#E3EDE8', wasser: '#BFCBF4', flugh: '#D9DAF4', bahn: '#7F85D2',
  str: '#FFFFFF', gross: '#FFFFFF', rand: '#D6D7E8', auto: '#C6C8E6', text: '#5B5E78', grenze: '#B9BBD8' };
const DUNKEL = { hof: '#171A28', iata: '#B4B9FA', land: '#171A28', stadt: '#1D2133', gruen: '#1A2629', wasser: '#2A3668', flugh: '#2B2F52', bahn: '#9299F0', str: '#2B3047', gross: '#363C58', rand: '#1B1F30', auto: '#4A5180', text: '#A9ADCB', grenze: '#4A4F74' };

export function stil(f, dunkel){
  const F = dunkel ? DUNKEL : HELL;
  const kl = l => ['in', ['get', 'class'], ['literal', l]];
  const b = (a, c) => ['interpolate', ['exponential', 1.5], ['zoom'], 9, a * f, 14, c * f];
  const name = ['coalesce', ['get', 'name:de'], ['get', 'name:latin'], ['get', 'name']];
  const linie = (id, klassen, farbe, breite, min) => ({ id, type: 'line', source: 'o', 'source-layer': 'transportation', minzoom: min || 0, filter: kl(klassen), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': farbe, 'line-width': breite } });
  const ort = (id, klassen, gr, font, min, max) => ({ id, type: 'symbol', source: 'o', 'source-layer': 'place', minzoom: min, maxzoom: max || 24, filter: kl(klassen),
    layout: { 'text-field': name, 'text-font': [font], 'text-size': gr * f, 'text-max-width': 7, 'text-padding': 16 * f }, paint: { 'text-color': F.text, 'text-halo-color': F.land, 'text-halo-width': 2.5 * f } });
  return { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { o: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': F.land } },
      { id: 'stadt', type: 'fill', source: 'o', 'source-layer': 'landuse', filter: kl(['residential', 'suburb', 'neighbourhood', 'commercial', 'industrial', 'retail']), paint: { 'fill-color': F.stadt } },
      { id: 'gruen', type: 'fill', source: 'o', 'source-layer': 'landcover', filter: kl(['wood', 'grass']), paint: { 'fill-color': F.gruen, 'fill-opacity': .8 } },
      { id: 'flugh', type: 'fill', source: 'o', 'source-layer': 'aeroway', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': F.flugh } },
      { id: 'wasser', type: 'fill', source: 'o', 'source-layer': 'water', paint: { 'fill-color': F.wasser } },
      { id: 'fluss', type: 'line', source: 'o', 'source-layer': 'waterway', filter: kl(['river']), paint: { 'line-color': F.wasser, 'line-width': b(1, 5) } },
      { id: 'grenze', type: 'line', source: 'o', 'source-layer': 'boundary', filter: ['<=', ['get', 'admin_level'], 2], paint: { 'line-color': F.grenze, 'line-width': 2.5 * f, 'line-dasharray': [4, 3] } },
      linie('klein', ['minor'], F.str, b(.2, 2.5), 12.4), linie('mittel', ['tertiary', 'secondary'], F.str, b(.6, 5), 10.8),
      linie('gross-r', ['primary', 'trunk'], F.rand, b(1.4, 10), 10), linie('gross', ['primary', 'trunk'], F.gross, b(.8, 7), 10),
      linie('auto', ['motorway'], F.auto, b(2, 11)),
      { id: 'bahn', type: 'line', source: 'o', 'source-layer': 'aeroway', filter: kl(['runway']), paint: { 'line-color': F.bahn, 'line-width': b(3, 16) } },
      ort('viertel', ['suburb', 'town', 'village'], 20, 'Noto Sans Regular', 12.2), ort('kleinstadt', ['town'], 20, 'Noto Sans Regular', 10, 12.2),
      ort('city', ['city'], 30, 'Noto Sans Bold', 0),
      { id: 'iata', type: 'symbol', source: 'o', 'source-layer': 'aerodrome_label', filter: ['has', 'iata'], layout: { 'text-field': ['get', 'iata'], 'text-font': ['Noto Sans Bold'], 'text-size': 26 * f, 'text-allow-overlap': true }, paint: { 'text-color': F.iata, 'text-halo-color': F.hof, 'text-halo-width': 3 * f } }
    ] };
}
export const kante = breitePx => Math.max(1280, Math.min(2560, Math.round(breitePx * 2 / 128) * 128));
export const schluessel = (lat, lon, N, R, dunkel, blick = 0) => `${lat.toFixed(4)}x${lon.toFixed(4)}_${N}_${R}_s${STIL}${dunkel ? 'd' : ''}${blick ? '_g' + blick : ''}`.replace(/-/g, 'm');

export async function ladeMapLibre(){
  if (!window.maplibregl) await new Promise((ok, nein) => { const s = document.createElement('script'); s.src = 'lib/maplibre-gl.js'; s.onload = ok; s.onerror = nein; document.head.append(s); });
}
// Geht dem Gerät der Grafikspeicher aus, liefert die Karte ein durchsichtiges Bild ohne jede Fehlermeldung.
// Eine echte Karte ist überall deckend, also reicht eine winzige Stichprobe.
export function istLeer(bild){
  const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d'); x.drawImage(bild, 0, 0, 12, 12);
  const d = x.getImageData(0, 0, 12, 12).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) return true; return false;
}
export const speicherFrei = new Set();                   // wer eine Karte offen hält, gibt sie hier auf Zuruf frei
// Wartet, bis alles gezeichnet ist. Verliert das Gerät dabei die Grafik, gilt der Versuch als gescheitert.
export function gezeichnet(karte, ms){
  return new Promise((ok, nein) => {
    const q = karte.getCanvas(), weg = () => { clearTimeout(z); q.removeEventListener('webglcontextlost', aus); }, aus = () => { weg(); nein(new Error('Grafik verloren')); }, z = setTimeout(() => { weg(); nein(new Error('Karte lädt zu lange')); }, ms);
    q.addEventListener('webglcontextlost', aus); karte.once('idle', () => { weg(); istLeer(q) ? nein(new Error('Karte ist leer')) : ok(); }); karte.triggerRepaint();
  });
}
function lade(src){ return new Promise((ok, nein) => { const b = new Image(); b.onload = () => ok(b); b.onerror = nein; b.src = src; }); }

// Ruft fertig(R, bild) für jede Stufe, sobald sie da ist. Vorhandene zuerst, fehlende werden gerechnet.
// blick: Himmelsrichtung, die auf dem Bild oben liegt. Die Namen bleiben trotzdem waagerecht
export async function karten(lat, lon, N, dunkel, blick, reihenfolge, fertig, aktuell){
  const fehlen = [];
  for (const R of reihenfolge) {
    try { const b = await lade('/api/karte/' + schluessel(lat, lon, N, R, dunkel, blick)); if (!aktuell()) return; if (istLeer(b)) throw 0; fertig(R, b); } catch (e) { fehlen.push(R); }
  }
  if (!fehlen.length || !aktuell()) return;
  await ladeMapLibre(); for (const f of speicherFrei) f();
  const ml = window.maplibregl, el = document.createElement('div');
  el.style.cssText = `position:fixed;left:-9999px;top:0;width:${N}px;height:${N}px`; document.body.append(el);
  let karte;
  try {
    karte = new ml.Map({ container: el, style: stil(N / 2560, dunkel), center: [lon, lat], zoom: 10, interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: 1, preserveDrawingBuffer: true, maxTileCacheSize: 20 });
    for (const R of fehlen) {
      const mpp = 2000 * R / N;
      karte.jumpTo({ center: [lon, lat], bearing: blick, zoom: Math.log2(40075016.686 * Math.cos(lat * Math.PI / 180) / (512 * mpp)) });
      await gezeichnet(karte, 90000);
      if (!aktuell()) return;
      if (!karte.areTilesLoaded()) throw new Error('Karte unvollständig');
      const png = await new Promise(ok => karte.getCanvas().toBlob(ok, 'image/png'));
      const key = schluessel(lat, lon, N, R, dunkel, blick);
      const r = await fetch('/api/karte/' + key, { method: 'POST', headers: { 'X-Flugfenster': '1' }, body: png });
      const url = r.ok ? '/api/karte/' + key : URL.createObjectURL(png);
      const b = await lade(url).catch(() => lade(URL.createObjectURL(png))); if (!aktuell()) return; fertig(R, b);      // konnte der Server nicht speichern, gilt das Bild trotzdem
    }
  } finally { if (karte) karte.remove(); el.remove(); }
}

// Unscharfe Mini-Kopie für das Glas. Einmal gerechnet, danach nur verschoben: Milchglas ohne teuren Live-Filter.
export const GLAS = 320;
export function unscharf(bild){
  const c = document.createElement('canvas'); c.width = c.height = GLAS; const x = c.getContext('2d');
  x.filter = 'blur(3.5px) saturate(1.9)'; x.drawImage(bild, -6, -6, GLAS + 12, GLAS + 12);
  return new Promise(ok => c.toBlob(b => ok(URL.createObjectURL(b)), 'image/png'));
}
