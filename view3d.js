// Flugfenster 3D: Blick aus deinem Fenster mit echten Flugzeugtypen in Airline-Lackierung.
import { createPlaneFactory } from './planes3d.js';

export function create(THREE, host, api){
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'gl';
  host.prepend(renderer.domElement);
  const factory = createPlaneFactory(THREE);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 5, 600000);
  camera.rotation.order = 'YXZ';
  scene.fog = new THREE.Fog(0x000000, 2500, 45000);
  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x1a1d24, 1.1); scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xffffff, 1.6); scene.add(sunLight);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(400000, 96), new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  // ---------- Skyline rund um dich ----------
  const rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const NB = 900, v = new THREE.Vector3();
  const bMat = new THREE.MeshStandardMaterial({ color: 0x161c28, roughness: 0.92, metalness: 0.05 });
  const buildings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bMat, NB);
  const winPos = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  for (let i = 0; i < NB; i++) {
    const ang = rnd(i) * Math.PI * 2, cl = 0.5 + 0.5 * Math.sin(ang * 3 + 1.3) * Math.cos(ang * 5.1);
    const dist = 1400 + Math.pow(rnd(i + 11), 1.3) * 9000;
    const h = Math.min(dist * 0.085, 15 + Math.pow(rnd(i + 23), 2.2) * 300 * (0.35 + 0.65 * cl));   // höchstens ~5° hoch
    const w = 30 + rnd(i + 31) * 70, d = 30 + rnd(i + 37) * 70;
    const x = Math.sin(ang) * dist, z = -Math.cos(ang) * dist;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd(i + 41) * Math.PI);
    m4.compose(v.set(x, h / 2, z), q, sc.set(w, h, d)); buildings.setMatrixAt(i, m4);
    if (h > 35) {
      const tx = -x / dist, tz = -z / dist, lx = -tz, lz = tx, face = Math.min(w, d) / 2 + 0.6, cnt = Math.min(40, Math.floor(h / 9));
      for (let k = 0; k < cnt; k++) {
        if (rnd(i * 71 + k) > 0.32) continue;
        const off = (rnd(i * 13 + k) - 0.5) * Math.min(w, d) * 0.8, hy = 3 + rnd(i * 7 + k) * (h - 4);
        winPos.push(x + tx * face + lx * off, hy, z + tz * face + lz * off);
      }
    }
  }
  scene.add(buildings);
  const winGeo = new THREE.BufferGeometry(); winGeo.setAttribute('position', new THREE.Float32BufferAttribute(winPos, 3));
  const winMat = new THREE.PointsMaterial({ color: 0xffc98a, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  scene.add(new THREE.Points(winGeo, winMat));

  // ---------- Sterne und Sonne ----------
  const starPos = [];
  for (let i = 0; i < 1400; i++) {
    const a = rnd(i + 3000) * Math.PI * 2, e = Math.asin(rnd(i + 4000) * 0.98 + 0.02), r = 300000;
    starPos.push(Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, -Math.cos(a) * Math.cos(e) * r);
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  scene.add(new THREE.Points(starGeo, starMat));
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: factory.glowTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  sunSprite.scale.set(40000, 40000, 1); scene.add(sunSprite);

  // ---------- Flugzeuge ----------
  const objs = new Map();
  function planeObj(p){
    let o = objs.get(p.hex);
    const name = api.airlineName(p) || '';
    if (o && o.name === name && o.type === p.type) return o;
    if (o) { o.g.remove(o.m.body); }
    else {
      const g = new THREE.Group(); g.rotation.order = 'YXZ';
      const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 120), 3)); trailGeo.setDrawRange(0, 0);
      const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
      scene.add(g, trail);
      o = { g, trail, hist: [], lastHist: 0 }; objs.set(p.hex, o);
    }
    o.m = factory.make(p, name, api.airColor(p)); o.g.add(o.m.body); o.name = name; o.type = p.type;
    return o;
  }

  let W = 1, H = 1;
  function resize(w, h){ W = w; H = h; renderer.setSize(w, h, false); }

  function render(list, heroHex, now, sky){
    const S = api.S();
    const hf = Math.min(S.fov, 120) * Math.PI / 180, aspect = W / H, vfov = 2 * Math.atan(Math.tan(hf / 2) / aspect);
    camera.position.set(0, S.alt + 2, 0); camera.rotation.set(vfov * 0.36, -S.dir * Math.PI / 180, 0);
    camera.fov = vfov * 180 / Math.PI; camera.aspect = aspect; camera.updateProjectionMatrix();

    const sun = sky.sun, sa = sun.alt * Math.PI / 180, sz = sun.az * Math.PI / 180;
    const sunDir = new THREE.Vector3(Math.sin(sz) * Math.cos(sa), Math.sin(sa), -Math.cos(sz) * Math.cos(sa));
    sunLight.position.copy(sunDir).multiplyScalar(1000);
    const day = Math.max(0, Math.min(1, (sun.alt + 4) / 14));
    sunLight.intensity = 0.25 + 1.8 * day; hemi.intensity = 0.55 + 0.8 * day; hemi.color.set(day > 0.3 ? 0xdbe8ff : 0x7d8cc4);
    scene.fog.color.set(sky.horizon);
    bMat.color.set(day > 0.5 ? 0x46546c : 0x121826);
    ground.material.color.set(day > 0.5 ? 0x1b2330 : 0x0b0e14);
    sunSprite.position.copy(sunDir).multiplyScalar(250000); sunSprite.visible = sun.alt > -3;
    starMat.opacity = sky.night;
    winMat.opacity = Math.max(sky.night, sun.alt < 3 ? 0.35 : 0);

    const seen = new Set(), out = [], strobeOn = (now % 1300) < 90, lights = Math.max(sky.night, sun.alt < 2 ? 0.5 : 0);
    for (const { p, st } of list) {
      if (st.d > S.rad * 1300) continue;
      seen.add(p.hex);
      const o = planeObj(p), enu = api.enu(st.lat, st.lon, st.h);
      const x = enu.x, z = enu.z, y = st.h - enu.drop;
      o.g.position.set(x, y, z);
      o.g.rotation.set(Math.atan2(p.vs || 0, Math.max(40, p.gs || 0)), -(p.track || 0) * Math.PI / 180, 0);
      // gut sichtbare Größe nach Blickwinkel
      const dist = camera.position.distanceTo(o.g.position), isHero = p.hex === heroHex;
      const target = (st.audible || isHero ? 7 : 3.2) * Math.PI / 180;
      o.g.scale.setScalar(Math.max(1, dist * Math.tan(target) / o.m.len));
      o.m.glow.material.opacity = st.h < 3500 && lights > 0.2 ? 0.9 * lights : 0;
      o.m.strobeGlow.material.opacity = strobeOn ? 0.9 : 0;
      o.m.navL.material.opacity = o.m.navR.material.opacity = 0.35 + lights * 0.6;
      o.m.halo.material.opacity = (st.audible || isHero) ? 0.45 : 0;
      if (now - o.lastHist > 1000) { o.hist.push([st.lat, st.lon, st.h]); if (o.hist.length > 90) o.hist.shift(); o.lastHist = now; }
      const tp = o.trail.geometry.attributes.position;
      o.hist.forEach((hh, i) => { const en = api.enu(hh[0], hh[1], hh[2]); tp.setXYZ(i, en.x, hh[2] - en.drop, en.z); });
      tp.setXYZ(o.hist.length, x, y, z); tp.needsUpdate = true; o.trail.geometry.setDrawRange(0, o.hist.length + 1);
      o.trail.material.opacity = isHero || st.audible ? 0.85 : 0.4;
      o.trail.material.color.set(isHero || st.audible ? 0xFFC53D : 0xffffff);
      v.set(x, y, z).project(camera);
      out.push({ p, st, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, on: v.z < 1 && Math.abs(v.x) <= 1.02 && Math.abs(v.y) <= 1.02, behind: v.z >= 1 });
    }
    for (const [hex, o] of objs) if (!seen.has(hex)) { scene.remove(o.g, o.trail); o.trail.geometry.dispose(); objs.delete(hex); }
    renderer.render(scene, camera);
    return { items: out };
  }
  function setVisible(on){ renderer.domElement.style.opacity = on ? 1 : 0; }
  return { render, resize, setVisible, factory };
}
