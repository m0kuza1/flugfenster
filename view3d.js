// Flugfenster 3D: Fensterblick mit Flugzeugmodellen und eine drehende 3D-Karte.
// Wird von index.html mit three.js geladen. Kein Build-Schritt nötig.

export function create(THREE, host, api){
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'gl';
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 5, 600000);
  camera.rotation.order = 'YXZ';
  scene.fog = new THREE.Fog(0x000000, 15000, 150000);
  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x1a1d24, 1.1); scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xffffff, 1.6); scene.add(sunLight);
  const cityGlow = new THREE.PointLight(0xffb070, 0, 0, 0); scene.add(cityGlow);  // Stadtlicht von unten bei Nacht

  // ---------- Boden ----------
  const ground = new THREE.Mesh(new THREE.CircleGeometry(400000, 96), new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const ringGroup = new THREE.Group(); scene.add(ringGroup);
  for (const r of [5000, 10000, 20000, 40000]) {
    const pts = []; for (let i = 0; i <= 128; i++) { const a = i / 128 * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(a) * r, 2, -Math.cos(a) * r)); }
    ringGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07 })));
  }

  // ---------- Karte als Boden (für den Kartenmodus) ----------
  const mapMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const mapMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mapMat);
  mapMesh.rotation.x = -Math.PI / 2; mapMesh.position.y = 3; mapMesh.renderOrder = 1; scene.add(mapMesh);
  let mapKey = '';
  function buildMap(S){
    const R = S.rad * 1000 * 1.9, size = 1536;
    const mppWanted = (2 * R) / size, cosL = Math.cos(S.lat * Math.PI / 180);
    const z = Math.max(5, Math.min(14, Math.round(Math.log2(156543.03 * cosL / mppWanted))));
    const key = [S.lat.toFixed(3), S.lon.toFixed(3), z].join('|'); if (key === mapKey) return; mapKey = key;
    const n = 2 ** z, scale = 256 * n, sl = Math.sin(S.lat * Math.PI / 180);
    const cx = (S.lon + 180) / 360 * scale, cy = (0.5 - Math.log((1 + sl) / (1 - sl)) / (4 * Math.PI)) * scale;
    const x0 = cx - size / 2, y0 = cy - size / 2;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const c2 = canvas.getContext('2d'); c2.fillStyle = '#16181d'; c2.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    mapMat.map = tex; mapMat.needsUpdate = true;
    const mpp = 156543.03 * cosL / n;
    mapMesh.scale.set(size * mpp, size * mpp, 1);
    for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + size) / 256); tx++)
      for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + size) / 256); ty++) {
        if (ty < 0 || ty >= n) continue;
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = () => { c2.drawImage(img, Math.round(tx * 256 - x0), Math.round(ty * 256 - y0)); tex.needsUpdate = true; };
        img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${z}/${ty}/${((tx % n) + n) % n}`;
      }
  }

  // ---------- Dein Standort im Kartenmodus ----------
  const me = new THREE.Group(); scene.add(me);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 1, 16), new THREE.MeshBasicMaterial({ color: 0x0A84FF, transparent: true, opacity: 0.9, fog: false }));
  me.add(beam);
  const dotMe = new THREE.Mesh(new THREE.SphereGeometry(260, 20, 14), new THREE.MeshBasicMaterial({ color: 0x0A84FF, fog: false })); me.add(dotMe);
  const hearRing = new THREE.Mesh(new THREE.RingGeometry(4400, 4600, 96), new THREE.MeshBasicMaterial({ color: 0xFFC53D, transparent: true, opacity: 0.85, side: THREE.DoubleSide, fog: false, depthWrite: false }));
  hearRing.rotation.x = -Math.PI / 2; hearRing.position.y = 8; hearRing.renderOrder = 3; me.add(hearRing);
  const hearFill = new THREE.Mesh(new THREE.CircleGeometry(4400, 96), new THREE.MeshBasicMaterial({ color: 0xFFC53D, transparent: true, opacity: 0.08, side: THREE.DoubleSide, fog: false, depthWrite: false }));
  hearFill.rotation.x = -Math.PI / 2; hearFill.position.y = 6; hearFill.renderOrder = 2; me.add(hearFill);
  let wedge = null, wedgeKey = '';
  function buildWedge(S){
    const key = [S.dir, S.fov, S.rad].join('|'); if (key === wedgeKey) return; wedgeKey = key;
    if (wedge) { me.remove(wedge); wedge.geometry.dispose(); }
    const start = (90 - (S.dir + S.fov / 2)) * Math.PI / 180;
    wedge = new THREE.Mesh(new THREE.CircleGeometry(S.rad * 1000, 64, start, S.fov * Math.PI / 180),
      new THREE.MeshBasicMaterial({ color: 0xFFC53D, transparent: true, opacity: 0.1, side: THREE.DoubleSide, fog: false, depthWrite: false }));
    wedge.rotation.x = -Math.PI / 2; wedge.position.y = 5; wedge.renderOrder = 2; me.add(wedge);
  }

  // ---------- Skyline rund um dich ----------
  const rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const NB = 900;
  const bMat = new THREE.MeshStandardMaterial({ color: 0x161c28, roughness: 0.92, metalness: 0.05 });
  const buildings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bMat, NB);
  const winPos = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < NB; i++) {
    const ang = rnd(i) * Math.PI * 2, cl = 0.5 + 0.5 * Math.sin(ang * 3 + 1.3) * Math.cos(ang * 5.1);   // Hochhaus-Gruppen
    const dist = 1400 + Math.pow(rnd(i + 11), 1.3) * 9000;
    // höchstens etwa 5° über dem Horizont, damit der Himmel frei bleibt
    const h = Math.min(dist * 0.085, 15 + Math.pow(rnd(i + 23), 2.2) * 300 * (0.35 + 0.65 * cl));
    const w = 30 + rnd(i + 31) * 70, d = 30 + rnd(i + 37) * 70;
    const x = Math.sin(ang) * dist, z = -Math.cos(ang) * dist;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd(i + 41) * Math.PI);
    m4.compose(v.set(x, h / 2, z), q, sc.set(w, h, d)); buildings.setMatrixAt(i, m4);
    if (h > 35) {                                         // Fenster auf der Seite, die zu dir zeigt
      const tx = -x / dist, tz = -z / dist, lx = -tz, lz = tx, face = Math.min(w, d) / 2 + 0.6;
      const cnt = Math.min(40, Math.floor(h / 9));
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
  const windows = new THREE.Points(winGeo, winMat); scene.add(windows);

  // ---------- Sterne und Sonne ----------
  const starPos = [];
  for (let i = 0; i < 1400; i++) {
    const a = rnd(i + 3000) * Math.PI * 2, e = Math.asin(rnd(i + 4000) * 0.98 + 0.02), r = 300000;
    starPos.push(Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, -Math.cos(a) * Math.cos(e) * r);
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  scene.add(new THREE.Points(starGeo, starMat));
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,240,210,.85)'); gr.addColorStop(0.45, 'rgba(255,200,140,.18)'); gr.addColorStop(1, 'rgba(255,200,140,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  sunSprite.scale.set(40000, 40000, 1); scene.add(sunSprite);

  // ---------- Flugzeugmodell ----------
  const shapeGeo = (pts, depth) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) s.lineTo(p[0], p[1]); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); };
  const G = {
    fus: new THREE.CapsuleGeometry(2.1, 36, 6, 14),
    wing: shapeGeo([[0, -5], [19.5, 4.5], [19.5, 7], [2.5, 4.5], [-2.5, 4.5], [-19.5, 7], [-19.5, 4.5]], 0.7),
    stab: shapeGeo([[0, 14], [7.5, 19], [7.5, 20.5], [0, 19], [-7.5, 20.5], [-7.5, 19]], 0.45),
    fin: shapeGeo([[0, 0], [5, 0], [9, 9.5], [6.2, 9.5]], 0.5),
    eng: new THREE.CylinderGeometry(1.3, 1.1, 5, 14),
    light: new THREE.SphereGeometry(0.9, 8, 6)
  };
  G.fus.rotateX(Math.PI / 2);
  G.wing.rotateX(Math.PI / 2); G.stab.rotateX(Math.PI / 2);
  G.fin.rotateY(-Math.PI / 2);
  G.eng.rotateX(Math.PI / 2);
  const white = new THREE.MeshStandardMaterial({ color: 0xf3f5f9, roughness: 0.38, metalness: 0.2, emissive: 0x5a6274, emissiveIntensity: 0.55 });
  const grey = new THREE.MeshStandardMaterial({ color: 0xb8c0cc, roughness: 0.5, metalness: 0.3, emissive: 0x3a4150, emissiveIntensity: 0.5 });
  const redL = new THREE.MeshBasicMaterial({ color: 0xff2a2a, fog: false }), greenL = new THREE.MeshBasicMaterial({ color: 0x2aff6a, fog: false });
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const tailMats = new Map();
  const tailMat = col => { if (!tailMats.has(col)) tailMats.set(col, new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, emissive: col, emissiveIntensity: 0.15 })); return tailMats.get(col); };
  function makePlane(color){
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    body.add(new THREE.Mesh(G.fus, white));
    const wing = new THREE.Mesh(G.wing, grey); wing.position.y = -0.9; body.add(wing);
    const stab = new THREE.Mesh(G.stab, grey); stab.position.y = 0.4; body.add(stab);
    const fin = new THREE.Mesh(G.fin, tailMat(color)); fin.position.set(-0.25, 1.4, 11); body.add(fin);
    for (const sx of [-7.5, 7.5]) { const e = new THREE.Mesh(G.eng, grey); e.position.set(sx, -2.4, -1.2); body.add(e); }
    const l = new THREE.Mesh(G.light, redL); l.position.set(-19.5, -0.5, 6); body.add(l);
    const r = new THREE.Mesh(G.light, greenL); r.position.set(19.5, -0.5, 6); body.add(r);
    const st = new THREE.Mesh(G.light, strobeMat); st.position.set(0, 0.5, 20.5); body.add(st);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    glow.position.set(0, -1, -22); glow.scale.set(26, 26, 1); body.add(glow);
    const strobeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    strobeGlow.position.copy(st.position); strobeGlow.scale.set(18, 18, 1); body.add(strobeGlow);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xFFC53D, transparent: true, depthWrite: false, depthTest: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    halo.scale.set(110, 110, 1); body.add(halo);
    // Lot zum Boden und Spur
    const drop = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, fog: false }));
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false, fog: false }));
    shadow.rotation.x = -Math.PI / 2;
    const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 120), 3)); trailGeo.setDrawRange(0, 0);
    const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
    scene.add(g, drop, shadow, trail);
    return { g, body, glow, strobeGlow, halo, drop, shadow, trail, hist: [], lastHist: 0, color };
  }
  const objs = new Map();

  // ---------- Kamera ----------
  let mode = 'auto', blend = 0, lastAudible = 0, orbit = 0, lastT = performance.now();
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const poseW = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 60 }, poseM = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 50 };
  const tmpCam = new THREE.PerspectiveCamera(); tmpCam.rotation.order = 'YXZ';
  let W = 1, H = 1;
  function resize(w, h){ W = w; H = h; renderer.setSize(w, h, false); }

  function render(list, heroHex, now, sky){
    const S = api.S(), t = performance.now(), dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
    if (list.some(it => it.st.audible)) lastAudible = now;
    const wantMap = mode === 'map' || (mode === 'auto' && now - lastAudible > 20000 && !list.some(it => it.st.audible));
    blend += (wantMap ? 1 : -1) * dt / 2.4; blend = Math.max(0, Math.min(1, blend));
    const e = ease(blend), EX = 1 + 3 * e;             // im Kartenmodus Höhen vierfach, damit man sie sieht

    // Fensterblick
    const hf = Math.min(S.fov, 120) * Math.PI / 180, aspect = W / H;
    const vfov = 2 * Math.atan(Math.tan(hf / 2) / aspect);
    tmpCam.position.set(0, S.alt + 2, 0); tmpCam.rotation.set(vfov * 0.36, -S.dir * Math.PI / 180, 0);
    poseW.p.copy(tmpCam.position); poseW.q.setFromEuler(tmpCam.rotation); poseW.fov = vfov * 180 / Math.PI;
    // Karte, langsam kreisend, startet hinter dir in Blickrichtung
    orbit += dt * (wantMap ? 0.05 : 0);
    const R = S.rad * 1000, cb = (S.dir + 180) * Math.PI / 180 + orbit;   // Kamera steht hinter dir und kreist
    tmpCam.position.set(Math.sin(cb) * R * 1.05, R * 0.78, -Math.cos(cb) * R * 1.05);
    tmpCam.lookAt(0, 0, 0); poseM.p.copy(tmpCam.position); poseM.q.copy(tmpCam.quaternion); poseM.fov = 48;
    if (!wantMap && blend === 0) orbit = 0;
    camera.position.lerpVectors(poseW.p, poseM.p, e);
    camera.quaternion.slerpQuaternions(poseW.q, poseM.q, e);
    camera.fov = poseW.fov + (poseM.fov - poseW.fov) * e; camera.aspect = aspect; camera.near = 5 + e * 200; camera.updateProjectionMatrix();

    // Licht und Atmosphäre
    const sun = sky.sun, sa = sun.alt * Math.PI / 180, sz = sun.az * Math.PI / 180;
    const sunDir = new THREE.Vector3(Math.sin(sz) * Math.cos(sa), Math.sin(sa), -Math.cos(sz) * Math.cos(sa));
    sunLight.position.copy(sunDir).multiplyScalar(1000);
    const day = Math.max(0, Math.min(1, (sun.alt + 4) / 14));
    sunLight.intensity = 0.2 + 1.6 * day; hemi.intensity = 0.45 + 0.8 * day;
    hemi.color.set(day > 0.3 ? 0xdbe8ff : 0x7d8cc4);
    cityGlow.intensity = 0;
    scene.fog.color.set(sky.horizon); scene.fog.near = 2500 + e * 300000; scene.fog.far = 45000 + e * 900000;
    bMat.color.set(day > 0.5 ? 0x46546c : 0x121826);
    sunSprite.position.copy(sunDir).multiplyScalar(250000); sunSprite.visible = sun.alt > -3 && e < 0.9;
    starMat.opacity = sky.night * (1 - e * 0.5);
    winMat.opacity = Math.max(sky.night, sun.alt < 3 ? 0.35 : 0) * (1 - e);
    buildings.visible = windows.visible = e < 0.95;
    bMat.transparent = e > 0.02; bMat.opacity = 1 - e;
    ground.material.color.set(day > 0.5 ? 0x1b2330 : 0x0b0e14);
    ringGroup.visible = e > 0.05; ringGroup.children.forEach(l => { l.material.opacity = 0.1 * e; });
    if (e > 0.01) buildMap(S);
    mapMat.opacity = e;
    me.visible = e > 0.02; buildWedge(S);
    beam.renderOrder = 3; dotMe.renderOrder = 3; beam.scale.y = R * 0.05; beam.position.y = R * 0.025;

    // Flugzeuge
    const seen = new Set(), out = [], strobeOn = (now % 1300) < 90;
    const nightGlow = Math.max(sky.night, sun.alt < 2 ? 0.5 : 0);
    for (const { p, st } of list) {
      if (!st.inRange && st.d > S.rad * 1300) continue;
      seen.add(p.hex);
      let o = objs.get(p.hex); if (!o) { o = makePlane(api.airColor(p)); objs.set(p.hex, o); }
      const enu = api.enu(st.lat, st.lon, st.h);
      const x = enu.x, z = enu.z, y = st.h * EX - enu.drop * (1 - e);
      o.g.position.set(x, y, z);
      const yaw = -(p.track || 0) * Math.PI / 180, pitch = Math.atan2(p.vs || 0, Math.max(40, p.gs || 0));
      o.g.rotation.set(0, 0, 0); o.g.rotation.order = 'YXZ'; o.g.rotation.set(pitch, yaw, 0);
      // gut sichtbare Größe: im Fenster nach Blickwinkel, auf der Karte nach Kartengröße
      const dist = camera.position.distanceTo(o.g.position);
      const isHero = p.hex === heroHex, target = (st.audible || isHero ? 7 : 3.2) * Math.PI / 180;
      const sWin = Math.max(1, dist * Math.tan(target) / 45), sMap = R * (isHero || st.audible ? 0.05 : 0.032) / 45;
      const s = sWin + (sMap - sWin) * e; o.g.scale.setScalar(s);
      o.glow.material.opacity = st.h < 3500 && nightGlow > 0.2 ? 0.9 * nightGlow : 0;
      o.glow.scale.setScalar(26 + 30 * nightGlow);
      o.strobeGlow.material.opacity = strobeOn ? 0.9 : 0;
      o.halo.material.opacity = (st.audible || isHero) ? 0.55 * (1 - e * 0.6) : 0;
      // Lot und Schatten nur auf der Karte
      o.drop.visible = o.shadow.visible = e > 0.05;
      if (o.drop.visible) {
        const pa = o.drop.geometry.attributes.position; pa.setXYZ(0, x, y, z); pa.setXYZ(1, x, 4, z); pa.needsUpdate = true;
        o.drop.material.opacity = 0.35 * e;
        o.shadow.position.set(x, 4, z); o.shadow.scale.setScalar(s * 14); o.shadow.material.opacity = 0.5 * e;
      }
      // Spur der letzten 90 s
      if (now - o.lastHist > 1000) { o.hist.push([st.lat, st.lon, st.h]); if (o.hist.length > 90) o.hist.shift(); o.lastHist = now; }
      const tp = o.trail.geometry.attributes.position;
      o.hist.forEach((hh, i) => { const en = api.enu(hh[0], hh[1], hh[2]); tp.setXYZ(i, en.x, hh[2] * EX - en.drop * (1 - e), en.z); });
      tp.setXYZ(o.hist.length, x, y, z); tp.needsUpdate = true; o.trail.geometry.setDrawRange(0, o.hist.length + 1);
      o.trail.material.opacity = isHero || st.audible ? 0.85 : 0.4;
      o.trail.material.color.set(isHero || st.audible ? 0xFFC53D : 0xffffff);
      // Bildschirmposition für die Schilder
      v.set(x, y, z).project(camera);
      const on = v.z < 1 && Math.abs(v.x) <= 1.02 && Math.abs(v.y) <= 1.02;
      out.push({ p, st, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, on, behind: v.z >= 1 });
    }
    for (const [hex, o] of objs) if (!seen.has(hex)) { scene.remove(o.g, o.drop, o.shadow, o.trail); o.trail.geometry.dispose(); o.drop.geometry.dispose(); objs.delete(hex); }
    renderer.render(scene, camera);
    return { items: out, mapBlend: e, mode, wantMap };
  }
  let firstMode = true;
  function setMode(m){                                   // beim Start ohne Kamerafahrt
    mode = m;
    if (firstMode) { blend = m === 'map' ? 1 : 0; firstMode = false; }
  }
  function getMode(){ return mode; }
  return { render, resize, setMode, getMode };
}
