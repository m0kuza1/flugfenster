// Flugfenster Karte für schwache Geräte (Echo Show): MapLibre im Apple-Maps-Stil, flache Gebäude,
// leicht gekippt. Flugzeuge zeichnet index.html als Typ-Umrisse auf die Ebene darüber.
import { buildStyle } from './map3d.js';

export function create(maplibregl, host, api){
  const el = document.createElement('div'); el.className = 'map3d'; host.prepend(el);
  const S0 = api.S();
  let night = api.isNight(), ready = false, visible = false, cam = null, camT = 0, W = 1, H = 1;
  const PITCH = 38;
  const map = new maplibregl.Map({ container: el, style: buildStyle(night, true), center: [S0.lon, S0.lat], zoom: 12, pitch: PITCH, bearing: S0.dir,
    interactive: false, attributionControl: false, maxPitch: 60, fadeDuration: 0, antialias: false });

  let overlayKey = '';
  function overlayData(){
    const S = api.S(), ring = [], wedge = [[S.lon, S.lat]];
    for (let i = 0; i <= 72; i++) { const [la, lo] = api.move(S.lat, S.lon, i / 72 * 360, 4500); ring.push([lo, la]); }
    for (let i = 0; i <= 30; i++) { const [la, lo] = api.move(S.lat, S.lon, S.dir - S.fov / 2 + S.fov * i / 30, 9000); wedge.push([lo, la]); }
    wedge.push([S.lon, S.lat]);
    return { type: 'FeatureCollection', features: [
      { type: 'Feature', properties: { k: 'wedge' }, geometry: { type: 'Polygon', coordinates: [wedge] } },
      { type: 'Feature', properties: { k: 'hear' }, geometry: { type: 'Polygon', coordinates: [ring] } },
      { type: 'Feature', properties: { k: 'me' }, geometry: { type: 'Point', coordinates: [S.lon, S.lat] } } ] };
  }
  map.on('style.load', () => {
    map.addSource('me', { type: 'geojson', data: overlayData() });
    map.addLayer({ id: 'wedge', type: 'fill', source: 'me', filter: ['==', ['get', 'k'], 'wedge'], paint: { 'fill-color': '#FFC53D', 'fill-opacity': 0.06 } });
    map.addLayer({ id: 'hear-fill', type: 'fill', source: 'me', filter: ['==', ['get', 'k'], 'hear'], paint: { 'fill-color': '#FFC53D', 'fill-opacity': 0.08 } });
    map.addLayer({ id: 'hear-line', type: 'line', source: 'me', filter: ['==', ['get', 'k'], 'hear'], paint: { 'line-color': '#F5A623', 'line-width': 2.5, 'line-dasharray': [2, 2] } });
    map.addLayer({ id: 'me-dot', type: 'circle', source: 'me', filter: ['==', ['get', 'k'], 'me'], paint: { 'circle-radius': 8, 'circle-color': '#0A84FF', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3, 'circle-pitch-alignment': 'map' } });
    ready = true; overlayKey = '';
  });

  function resize(w, h){ W = w; H = h; map.resize(); }
  function update(list, heroHex, now){
    const S = api.S();
    if (api.isNight() !== night) { night = !night; ready = false; map.setStyle(buildStyle(night, true)); }
    if (!ready || !visible) return { items: [], night };
    const key = [S.lat, S.lon, S.dir, S.fov].join('|');
    if (key !== overlayKey) { overlayKey = key; map.getSource('me').setData(overlayData()); }
    // Kamera: von dir aus Richtung Hauptflug, beide im Bild
    const tgt = list.find(it => it.p.hex === heroHex) || list.filter(it => it.st.inRange).sort((a, b) => a.st.d - b.st.d)[0];
    const cosL = Math.cos(S.lat * Math.PI / 180);
    let want;
    if (tgt) {
      const D = Math.max(2500, tgt.st.d), [la, lo] = api.move(S.lat, S.lon, tgt.st.b, D * 0.55);
      const mppW = Math.max(3, D * 1.6 / Math.max(300, H));
      want = { lat: la, lon: lo, bearing: tgt.st.b, zoom: Math.max(9.5, Math.min(14, Math.log2(40075016.686 * cosL / (512 * mppW)))) };
    } else {
      const [la, lo] = api.move(S.lat, S.lon, S.dir, 1500);
      want = { lat: la, lon: lo, bearing: S.dir, zoom: 13 };
    }
    const k = cam ? 1 - Math.exp(-Math.min(0.5, (now - camT) / 1000) * 0.9) : 1; camT = now;
    if (!cam) cam = { ...want };
    cam.lat += (want.lat - cam.lat) * k; cam.lon += (want.lon - cam.lon) * k; cam.zoom += (want.zoom - cam.zoom) * k;
    cam.bearing += ((((want.bearing - cam.bearing) % 360) + 540) % 360 - 180) * k;
    map.jumpTo({ center: [cam.lon, cam.lat], bearing: cam.bearing, pitch: PITCH, zoom: cam.zoom });
    // Bildschirmpunkte: Boden (Schatten) und angehobene Position nach Flughöhe
    const mpp = 40075016.686 * cosL / (512 * Math.pow(2, map.getZoom()));
    const lift = Math.sin(PITCH * Math.PI / 180) * 1.3 / mpp;
    const out = [];
    for (const { p, st } of list) {
      if (st.d > S.rad * 1300) continue;
      const g = map.project([st.lon, st.lat]);
      const y = g.y - st.h * lift;
      out.push({ p, st, gx: g.x, gy: g.y, x: g.x, y, on: g.x > -40 && g.x < W + 40 && y > -40 && g.y < H + 40, angle: (p.track || 0) - map.getBearing(), mpp });
    }
    return { items: out, night };
  }
  function setVisible(on){ if (on && !visible) map.resize(); visible = on; }
  return { update, resize, setVisible, el, map };
}
