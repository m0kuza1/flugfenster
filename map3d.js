// Flugfenster Karte: MapLibre mit OpenFreeMap (frei, ohne Schlüssel), Farben im Apple-Maps-Stil,
// 3D-Gebäude und die Flugzeugmodelle als three.js-Ebene auf echter Höhe.
import { createPlaneFactory } from './planes3d.js';

const COLORS = {
  day: { land: '#F3F1EC', urban: '#EEEBE5', park: '#CBE8BF', water: '#9DD0F7', airport: '#E8E4F0', runway: '#D3CEE2',
    road: '#FFFFFF', roadCase: '#DCD7CE', major: '#FFFFFF', majorCase: '#D3CBBE', motorway: '#FFD86E', motorwayCase: '#E5AE45',
    building: '#E4E0D9', label: '#56595F', halo: '#FFFFFF', water2: '#4A87C0' },
  night: { land: '#1E1F23', urban: '#222327', park: '#20312A', water: '#1B3450', airport: '#2A2734', runway: '#3B3748',
    road: '#3A3D43', roadCase: '#27292D', major: '#4B4E55', majorCase: '#2C2E33', motorway: '#7A6432', motorwayCase: '#463A20',
    building: '#393B42', label: '#B5B7BC', halo: '#1E1F23', water2: '#6FA6D8' }
};

export function buildStyle(night, flat){
  const C = COLORS[night ? 'night' : 'day'];
  const name = ['coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];
  const cls = (list) => ['in', ['get', 'class'], ['literal', list]];
  const w = (a, b) => ['interpolate', ['exponential', 1.6], ['zoom'], 10, a, 17, b];
  const road = (id, classes, color, caseColor, wa, wb) => [
    { id: id + '-case', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: cls(classes), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': caseColor, 'line-width': w(wa * 1.6 + 0.5, wb * 1.25 + 2) } },
    { id, type: 'line', source: 'omt', 'source-layer': 'transportation', filter: cls(classes), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': w(wa, wb) } }
  ];
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': C.land } },
      { id: 'urban', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: cls(['residential', 'suburb', 'neighbourhood', 'commercial', 'industrial', 'retail']), paint: { 'fill-color': C.urban } },
      { id: 'green', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: cls(['grass', 'wood', 'farmland', 'wetland', 'scrub']), paint: { 'fill-color': C.park, 'fill-opacity': 0.75 } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': C.park } },
      { id: 'airport', type: 'fill', source: 'omt', 'source-layer': 'aeroway', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': C.airport } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': C.water } },
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': C.water, 'line-width': w(1, 8) } },
      { id: 'runway', type: 'line', source: 'omt', 'source-layer': 'aeroway', filter: cls(['runway']), paint: { 'line-color': C.runway, 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 10, 4, 16, 120] } },
      { id: 'taxiway', type: 'line', source: 'omt', 'source-layer': 'aeroway', filter: cls(['taxiway']), paint: { 'line-color': C.runway, 'line-width': w(0.5, 12) } },
      ...road('road-minor', ['minor', 'service'], C.road, C.roadCase, 0.3, 9),
      ...road('road-mid', ['tertiary', 'secondary'], C.road, C.roadCase, 0.8, 14),
      ...road('road-major', ['primary', 'trunk'], C.major, C.majorCase, 1.2, 18),
      ...road('road-motorway', ['motorway'], C.motorway, C.motorwayCase, 1.6, 20),
      { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: cls(['rail', 'transit']), paint: { 'line-color': C.roadCase, 'line-width': w(0.5, 3), 'line-dasharray': [3, 2] } },
      flat
        ? { id: 'buildings', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': C.building, 'fill-outline-color': C.roadCase } }
        : { id: 'buildings', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13,
            paint: { 'fill-extrusion-color': C.building, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.94, 'fill-extrusion-vertical-gradient': true } },
      { id: 'water-label', type: 'symbol', source: 'omt', 'source-layer': 'water_name', layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 13, 'text-letter-spacing': 0.05 }, paint: { 'text-color': C.water2, 'text-halo-color': C.halo, 'text-halo-width': 1 } },
      { id: 'place-label', type: 'symbol', source: 'omt', 'source-layer': 'place', filter: cls(['suburb', 'town']),
        layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-transform': 'uppercase', 'text-letter-spacing': 0.14, 'text-max-width': 8 },
        paint: { 'text-color': C.label, 'text-halo-color': C.halo, 'text-halo-width': 1.4 } },
      { id: 'city-label', type: 'symbol', source: 'omt', 'source-layer': 'place', filter: cls(['city']),
        layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': 17 }, paint: { 'text-color': C.label, 'text-halo-color': C.halo, 'text-halo-width': 1.6 } },
      { id: 'airport-label', type: 'symbol', source: 'omt', 'source-layer': 'aerodrome_label', layout: { 'text-field': ['coalesce', ['get', 'iata'], name], 'text-font': ['Noto Sans Bold'], 'text-size': 14 }, paint: { 'text-color': '#8E6AD8', 'text-halo-color': C.halo, 'text-halo-width': 1.5 } }
    ]
  };
}

export function create(maplibregl, THREE, host, api){
  const el = document.createElement('div'); el.className = 'map3d'; host.prepend(el);
  const S0 = api.S();
  let night = api.isNight(), ready = false, visible = false;
  const map = new maplibregl.Map({ container: el, style: buildStyle(night), center: [S0.lon, S0.lat], zoom: 13.4, pitch: 62, bearing: S0.dir,
    interactive: false, attributionControl: false, maxPitch: 70, fadeDuration: 0, antialias: true, preserveDrawingBuffer: false });
  const factory = createPlaneFactory(THREE);

  // three.js-Szene in Metern um deinen Standort (x Ost, y oben, z Süd)
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.4); scene.add(hemi);
  const sunL = new THREE.DirectionalLight(0xffffff, 1.8); scene.add(sunL);
  let renderer = null, projM = new THREE.Matrix4();
  const objs = new Map(), vec = new THREE.Vector4();
  const EX = 1.2;                                     // Höhen leicht überhöht

  const planesLayer = {
    id: 'planes', type: 'custom', renderingMode: '3d',
    onAdd(m, gl){ if (!renderer) { renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true }); renderer.autoClear = false; } },
    render(gl, matrix){
      const S = api.S(), mc = maplibregl.MercatorCoordinate.fromLngLat([S.lon, S.lat], 0), s = mc.meterInMercatorCoordinateUnits();
      const l = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(s, -s, s)).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(1, 0, 0), Math.PI / 2));
      projM = new THREE.Matrix4().fromArray(matrix).multiply(l);
      camera.projectionMatrix = projM;
      renderer.resetState(); renderer.render(scene, camera);
    }
  };
  function addOverlays(){
    map.addSource('me', { type: 'geojson', data: overlayData() });
    map.addLayer({ id: 'wedge', type: 'fill', source: 'me', filter: ['==', ['get', 'k'], 'wedge'], paint: { 'fill-color': '#FFC53D', 'fill-opacity': 0.06 } }, 'buildings');
    map.addLayer({ id: 'hear-fill', type: 'fill', source: 'me', filter: ['==', ['get', 'k'], 'hear'], paint: { 'fill-color': '#FFC53D', 'fill-opacity': 0.08 } }, 'buildings');
    map.addLayer({ id: 'hear-line', type: 'line', source: 'me', filter: ['==', ['get', 'k'], 'hear'], paint: { 'line-color': '#F5A623', 'line-width': 2.5, 'line-dasharray': [2, 2] } }, 'buildings');
    map.addLayer({ id: 'me-dot', type: 'circle', source: 'me', filter: ['==', ['get', 'k'], 'me'], paint: { 'circle-radius': 8, 'circle-color': '#0A84FF', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3, 'circle-pitch-alignment': 'map' } });
    map.addLayer(planesLayer);
  }
  let overlayKey = '';
  function overlayData(){
    const S = api.S(), ring = [], wedge = [[S.lon, S.lat]];
    for (let i = 0; i <= 96; i++) { const [la, lo] = api.move(S.lat, S.lon, i / 96 * 360, 4500); ring.push([lo, la]); }
    for (let i = 0; i <= 40; i++) { const [la, lo] = api.move(S.lat, S.lon, S.dir - S.fov / 2 + S.fov * i / 40, 9000); wedge.push([lo, la]); }
    wedge.push([S.lon, S.lat]);
    return { type: 'FeatureCollection', features: [
      { type: 'Feature', properties: { k: 'wedge' }, geometry: { type: 'Polygon', coordinates: [wedge] } },
      { type: 'Feature', properties: { k: 'hear' }, geometry: { type: 'Polygon', coordinates: [ring] } },
      { type: 'Feature', properties: { k: 'me' }, geometry: { type: 'Point', coordinates: [S.lon, S.lat] } } ] };
  }
  map.on('style.load', () => { addOverlays(); ready = true; overlayKey = ''; });

  function planeObj(p){
    let o = objs.get(p.hex); const name = api.airlineName(p) || '';
    if (o && o.name === name && o.type === p.type) return o;
    if (o) o.g.remove(o.m.body);
    else {
      const g = new THREE.Group(); g.rotation.order = 'YXZ';
      const drop = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x5a6070, transparent: true, opacity: 0.55 }));
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 120), 3)); trailGeo.setDrawRange(0, 0);
      const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.7 }));
      scene.add(g, drop, shadow, trail);
      o = { g, drop, shadow, trail, hist: [], lastHist: 0 }; objs.set(p.hex, o);
    }
    o.m = factory.make(p, name, api.airColor(p)); o.g.add(o.m.body); o.name = name; o.type = p.type;
    return o;
  }

  let W = 1, H = 1, cam = null, camT = 0;
  function resize(w, h){ W = w; H = h; map.resize(); }

  function update(list, heroHex, now, sky){
    const S = api.S();
    if (api.isNight() !== night) { night = !night; ready = false; map.setStyle(buildStyle(night)); }
    if (!ready || !visible) return { items: [] };
    const key = [S.lat, S.lon, S.dir, S.fov].join('|');
    if (key !== overlayKey) { overlayKey = key; map.getSource('me').setData(overlayData()); }
    // Kamera: von dir aus in Richtung des Hauptflugs, so weit, dass beide ins Bild passen
    const tgt = list.find(it => it.p.hex === heroHex) || list.filter(it => it.st.inRange).sort((a, b) => a.st.d - b.st.d)[0];
    const cosL = Math.cos(S.lat * Math.PI / 180);
    let want;
    if (tgt) {
      const D = Math.max(2500, tgt.st.d), [la, lo] = api.move(S.lat, S.lon, tgt.st.b, D * 0.58);
      const mppW = Math.max(3, D * 1.5 / Math.max(300, H));
      want = { lat: la, lon: lo, bearing: tgt.st.b + Math.sin(now / 26000) * 12, zoom: Math.max(9.5, Math.min(14.2, Math.log2(40075016.686 * cosL / (512 * mppW)))) };
    } else {
      const b = S.dir + Math.sin(now / 26000) * 22, [la, lo] = api.move(S.lat, S.lon, b, 1800);
      want = { lat: la, lon: lo, bearing: b, zoom: 13.35 };
    }
    const k = cam ? 1 - Math.exp(-Math.min(0.5, (now - camT) / 1000) * 0.9) : 1; camT = now;
    if (!cam) cam = { ...want };
    cam.lat += (want.lat - cam.lat) * k; cam.lon += (want.lon - cam.lon) * k; cam.zoom += (want.zoom - cam.zoom) * k;
    cam.bearing += ((((want.bearing - cam.bearing) % 360) + 540) % 360 - 180) * k;
    map.jumpTo({ center: [cam.lon, cam.lat], bearing: cam.bearing, pitch: 48, zoom: cam.zoom });
    const mpp = 40075016.686 * Math.cos(S.lat * Math.PI / 180) / (512 * Math.pow(2, map.getZoom()));
    // Licht nach Sonnenstand
    const sa = sky.sun.alt * Math.PI / 180, sz = sky.sun.az * Math.PI / 180;
    sunL.position.set(Math.sin(sz) * Math.cos(sa), Math.max(0.25, Math.sin(sa)), -Math.cos(sz) * Math.cos(sa));
    sunL.intensity = night ? 0.5 : 1.9; hemi.intensity = night ? 0.9 : 1.4;
    const lights = night ? 1 : 0, strobeOn = (now % 1300) < 90, seen = new Set(), out = [];
    for (const { p, st } of list) {
      if (st.d > S.rad * 1300) continue;
      seen.add(p.hex);
      const o = planeObj(p), en = api.enu(st.lat, st.lon, st.h), y = st.h * EX, isHero = p.hex === heroHex;
      o.g.position.set(en.x, y, en.z);
      o.g.rotation.set(Math.atan2(p.vs || 0, Math.max(40, p.gs || 0)), -(p.track || 0) * Math.PI / 180, 0);
      const px = isHero || st.audible ? 84 : 44, sc = mpp * px / o.m.len;
      o.g.scale.setScalar(sc);
      o.m.glow.material.opacity = lights * (st.h < 3500 ? 0.9 : 0);
      o.m.strobeGlow.material.opacity = strobeOn ? 0.9 : 0;
      o.m.navL.material.opacity = o.m.navR.material.opacity = 0.3 + lights * 0.6;
      o.m.halo.material.opacity = 0;
      const dp = o.drop.geometry.attributes.position; dp.setXYZ(0, en.x, y, en.z); dp.setXYZ(1, en.x, 0, en.z); dp.needsUpdate = true;
      o.shadow.position.set(en.x, 1, en.z); o.shadow.scale.setScalar(o.m.len * sc * 0.45);
      if (now - o.lastHist > 1000) { o.hist.push([st.lat, st.lon, st.h]); if (o.hist.length > 90) o.hist.shift(); o.lastHist = now; }
      const tp = o.trail.geometry.attributes.position;
      o.hist.forEach((hh, i) => { const e2 = api.enu(hh[0], hh[1], hh[2]); tp.setXYZ(i, e2.x, hh[2] * EX, e2.z); });
      tp.setXYZ(o.hist.length, en.x, y, en.z); tp.needsUpdate = true; o.trail.geometry.setDrawRange(0, o.hist.length + 1);
      o.trail.material.color.set(isHero || st.audible ? 0xF5A623 : (night ? 0xFFFFFF : 0x5a6070));
      // Bildschirmposition aus der Kartenprojektion
      vec.set(en.x, y, en.z, 1).applyMatrix4(projM);
      const on = vec.w > 0 && Math.abs(vec.x / vec.w) <= 1.02 && Math.abs(vec.y / vec.w) <= 1.02;
      out.push({ p, st, x: (vec.x / vec.w + 1) / 2 * W, y: (1 - vec.y / vec.w) / 2 * H, on, behind: vec.w <= 0 });
    }
    for (const [hex, o] of objs) if (!seen.has(hex)) { scene.remove(o.g, o.drop, o.shadow, o.trail); o.trail.geometry.dispose(); o.drop.geometry.dispose(); objs.delete(hex); }
    map.triggerRepaint();
    return { items: out };
  }
  function setVisible(on){ if (on && !visible) map.resize(); visible = on; }
  return { update, resize, setVisible, map, el };
}
