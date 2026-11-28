// Flugzeugmodelle nach Typ (Schmalrumpf, Großraum, Vierstrahler, Propeller) mit vereinfachter Airline-Lackierung.
// Alles wird im Code erzeugt, keine Modelldateien nötig. Nase zeigt nach -z, oben ist +y, Maße in Metern.

// Lackierungen: Leitwerk (Farben + Stil), Bauch, Zierstreifen, Triebwerke, Schriftfarbe. Nur Farben, keine Logos.
export const LIVERIES = {
  THA: { tail: ['#5B2C83', '#C5168C', '#D4A017'], style: 'orchid', cheat: ['#5B2C83', '#C5168C'], nac: '#5B2C83', text: '#5B2C83', name: 'THAI' },
  AIQ: { tail: ['#E31837'], style: 'solid', belly: '#E31837', nac: '#E31837', text: '#E31837', name: 'airasia' },
  AXM: { tail: ['#E31837'], style: 'solid', belly: '#E31837', nac: '#E31837', text: '#E31837', name: 'airasia' },
  TAX: { tail: ['#E31837'], style: 'solid', belly: '#E31837', nac: '#E31837', text: '#E31837', name: 'airasia X' },
  XAX: { tail: ['#E31837'], style: 'solid', belly: '#E31837', nac: '#E31837', text: '#E31837', name: 'airasia X' },
  TVJ: { tail: ['#E8112D', '#FFD200'], style: 'diag', belly: '#E8112D', nac: '#FFD200', text: '#E8112D', name: 'Vietjet' },
  VJC: { tail: ['#E8112D', '#FFD200'], style: 'diag', belly: '#E8112D', nac: '#FFD200', text: '#E8112D', name: 'Vietjet' },
  BKP: { tail: ['#0B5CAD', '#18A9C9', '#7BC043'], style: 'stripes', cheat: ['#0B5CAD', '#18A9C9'], nac: '#0B5CAD', text: '#0B5CAD', name: 'Bangkok Airways' },
  TLM: { tail: ['#E2231A', '#FFFFFF'], style: 'diag', cheat: ['#E2231A'], nac: '#E2231A', text: '#E2231A', name: 'Thai Lion Air' },
  NOK: { tail: ['#FFD100', '#F28C00'], style: 'diag', nose: '#FFD100', nac: '#FFD100', text: '#1A1A1A', name: 'nok' },
  SIA: { tail: ['#1D2F6F', '#F0AB00'], style: 'diag', nac: '#1D2F6F', cheat: ['#1D2F6F', '#F0AB00'], text: '#1D2F6F', name: 'SINGAPORE AIRLINES' },
  CPA: { tail: ['#00645A', '#FFFFFF'], style: 'brush', nac: '#9AA3AA', cheat: ['#00645A'], text: '#00645A', name: 'CATHAY PACIFIC' },
  UAE: { tail: ['#D71921', '#00843D', '#FFFFFF', '#1A1A1A'], style: 'flag', nac: '#D71921', text: '#B08D57', name: 'Emirates' },
  QTR: { tail: ['#5C0632'], style: 'solid', top: '#5C0632', nac: '#5C0632', text: '#5C0632', name: 'QATAR' },
  ETD: { tail: ['#B8862B', '#8C6A2E'], style: 'diag', nac: '#B8862B', text: '#8C6A2E', name: 'ETIHAD' },
  KAL: { tail: ['#FFFFFF', '#E6007E', '#0064DE'], style: 'disk', top: '#8FC9EE', nac: '#FFFFFF', text: '#0064DE', name: 'KOREAN AIR' },
  JAL: { tail: ['#FFFFFF', '#C8102E'], style: 'disk', nac: '#C8C8C8', text: '#1A1A1A', name: 'JAL' },
  ANA: { tail: ['#13448F', '#00A6E0'], style: 'band', nac: '#13448F', cheat: ['#13448F', '#00A6E0'], text: '#13448F', name: 'ANA' },
  EVA: { tail: ['#0B7A4B', '#F08A00'], style: 'band', nac: '#0B7A4B', cheat: ['#0B7A4B', '#F08A00'], text: '#0B7A4B', name: 'EVA AIR' },
  CAL: { tail: ['#FFFFFF', '#D81B7F'], style: 'disk', nac: '#1A3A6B', cheat: ['#1A3A6B'], text: '#1A3A6B', name: 'CHINA AIRLINES' },
  MAS: { tail: ['#1B4FA0', '#CC0000'], style: 'diag', nac: '#1B4FA0', cheat: ['#CC0000', '#1B4FA0'], text: '#1B4FA0', name: 'MALAYSIA' },
  GIA: { tail: ['#0094D3', '#00A79D'], style: 'diag', nac: '#0094D3', text: '#0094D3', name: 'GARUDA INDONESIA' },
  AIC: { tail: ['#D7261E', '#F5A623'], style: 'diag', nac: '#D7261E', cheat: ['#D7261E'], text: '#D7261E', name: 'AIR INDIA' },
  IGO: { tail: ['#2A3B8F', '#FFFFFF'], style: 'dots', belly: '#2A3B8F', nac: '#2A3B8F', text: '#2A3B8F', name: 'IndiGo' },
  ALK: { tail: ['#1C3C78', '#F28C00'], style: 'diag', nac: '#1C3C78', cheat: ['#1C3C78'], text: '#1C3C78', name: 'SriLankan' },
  CES: { tail: ['#C8102E', '#1A2F6F'], style: 'disk', nac: '#1A2F6F', cheat: ['#1A2F6F'], text: '#1A2F6F', name: 'CHINA EASTERN' },
  CSN: { tail: ['#1565C0', '#E3263B'], style: 'disk', nac: '#1565C0', cheat: ['#1565C0'], text: '#1565C0', name: 'CHINA SOUTHERN' },
  CCA: { tail: ['#C8102E'], style: 'solid', nac: '#9AA3AA', text: '#1A1A1A', name: 'AIR CHINA' },
  DLH: { tail: ['#05164D', '#FFAD00'], style: 'disk', nac: '#05164D', text: '#05164D', name: 'Lufthansa' },
  BAW: { tail: ['#C8102E', '#1F5FAF', '#FFFFFF'], style: 'stripes', belly: '#1A2F6F', nac: '#9AA3AA', text: '#1A2F6F', name: 'BRITISH AIRWAYS' },
  AFR: { tail: ['#FFFFFF', '#002157', '#C8102E'], style: 'stripes', nac: '#9AA3AA', text: '#002157', name: 'AIRFRANCE' },
  KLM: { tail: ['#00A1DE'], style: 'solid', top: '#00A1DE', nac: '#00A1DE', text: '#FFFFFF', name: 'KLM' },
  THY: { tail: ['#C70A0C', '#FFFFFF'], style: 'disk', nac: '#9AA3AA', text: '#C70A0C', name: 'TURKISH AIRLINES' },
  SVA: { tail: ['#0E7A45', '#B08D57'], style: 'band', nac: '#0E7A45', text: '#0E7A45', name: 'SAUDIA' },
  ETH: { tail: ['#078930', '#FCDD09', '#DA121A'], style: 'stripes', nac: '#078930', text: '#078930', name: 'Ethiopian' },
  HVN: { tail: ['#0B5F7A', '#D4A017'], style: 'diag', nac: '#0B5F7A', text: '#0B5F7A', name: 'VIETNAM AIRLINES' },
  PAL: { tail: ['#1E4FBF', '#E31837', '#FFD100'], style: 'stripes', nac: '#1E4FBF', text: '#1E4FBF', name: 'PHILIPPINE AIRLINES' },
  FDX: { tail: ['#4D148C', '#FF6200'], style: 'solid', top: '#4D148C', nac: '#9AA3AA', text: '#FFFFFF', name: 'FedEx' },
  UPS: { tail: ['#351C15', '#FFB500'], style: 'band', top: '#351C15', nac: '#351C15', text: '#FFB500', name: 'UPS' },
  BOX: { tail: ['#FFFFFF', '#2D5DA8'], style: 'band', nac: '#2D5DA8', text: '#2D5DA8', name: 'AeroLogic' },
  LOT: { tail: ['#FFFFFF', '#11396B'], style: 'disk', nac: '#11396B', text: '#11396B', name: 'LOT' },
  SWR: { tail: ['#E2001A', '#FFFFFF'], style: 'solid', nac: '#9AA3AA', text: '#1A1A1A', name: 'SWISS' },
  FIN: { tail: ['#0B1560', '#FFFFFF'], style: 'disk', nac: '#9AA3AA', text: '#0B1560', name: 'FINNAIR' }
};

// Typ-Daten: Länge, Spannweite, Rumpfradius, Triebwerksradius, Bauform
const TYPE = {
  A319: [33.8, 35.8, 2.0, 1.0, 'n'], A320: [37.6, 35.8, 2.0, 1.0, 'n'], A321: [44.5, 35.8, 2.0, 1.0, 'n'],
  A19N: [33.8, 35.8, 2.0, 1.1, 'n'], A20N: [37.6, 35.8, 2.0, 1.1, 'n'], A21N: [44.5, 35.8, 2.0, 1.1, 'n'],
  B737: [33.6, 35.8, 1.9, 0.95, 'n'], B738: [39.5, 35.8, 1.9, 0.95, 'n'], B739: [42.1, 35.8, 1.9, 0.95, 'n'],
  B38M: [39.5, 35.9, 1.9, 1.05, 'n'], B39M: [42.1, 35.9, 1.9, 1.05, 'n'], B752: [47.3, 38.0, 1.9, 1.15, 'n'],
  E190: [36.2, 28.7, 1.5, 0.85, 'n'], E195: [38.7, 28.7, 1.5, 0.85, 'n'], BCS3: [38.7, 35.1, 1.8, 1.0, 'n'],
  A332: [58.8, 60.3, 2.8, 1.45, 'w'], A333: [63.7, 60.3, 2.8, 1.45, 'w'], A339: [63.7, 64.0, 2.8, 1.6, 'w'],
  A359: [66.8, 64.8, 3.0, 1.6, 'w'], A35K: [73.8, 64.8, 3.0, 1.65, 'w'],
  B763: [54.9, 47.6, 2.5, 1.3, 'w'], B772: [63.7, 60.9, 3.1, 1.65, 'w'], B77L: [63.7, 64.8, 3.1, 1.8, 'w'],
  B773: [73.9, 60.9, 3.1, 1.65, 'w'], B77W: [73.9, 64.8, 3.1, 1.8, 'w'],
  B788: [56.7, 60.1, 2.9, 1.5, 'w'], B789: [62.8, 60.1, 2.9, 1.5, 'w'], B78X: [68.3, 60.1, 2.9, 1.5, 'w'],
  A388: [72.7, 79.8, 3.6, 1.5, 'q'], B744: [70.7, 64.4, 3.25, 1.3, 'q'], B748: [76.3, 68.4, 3.25, 1.4, 'q'],
  A343: [63.6, 60.3, 2.8, 1.2, 'q'], A346: [75.3, 63.5, 2.8, 1.3, 'q'],
  AT72: [27.2, 27.1, 1.4, 0.65, 'p'], AT76: [27.2, 27.1, 1.4, 0.65, 'p'], DH8D: [32.8, 28.4, 1.4, 0.7, 'p']
};
const DEFAULT = [38, 35.8, 2.0, 1.0, 'n'];

export function createPlaneFactory(THREE){
  const texCache = new Map(), geoCache = new Map(), matCache = new Map();
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,240,210,.8)'); gr.addColorStop(0.5, 'rgba(255,210,150,.15)'); gr.addColorStop(1, 'rgba(255,210,150,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const liveryFor = (icao, fallbackColor, name) => {
    const l = LIVERIES[icao];
    if (l) return l;
    return { tail: [fallbackColor, '#FFFFFF'], style: 'diag', nac: '#B8C0CC', cheat: [fallbackColor], text: fallbackColor, name: name || '' };
  };
  const shortName = n => (n || '').replace(/\b(International|Airlines|Airways|Air Lines|Co\.?|Ltd\.?|Limited|Public Company)\b/gi, '').replace(/\s+/g, ' ').trim();

  // Rumpf-Lackierung: u = rundherum (0 oben, .25 rechts, .5 Bauch, .75 links), v = Heck (unten) bis Nase (oben)
  function fuselageTex(key, l, kind){
    if (texCache.has(key)) return texCache.get(key);
    const W = 512, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    g.fillStyle = '#F7F8FA'; g.fillRect(0, 0, W, H);
    const U = u => u * W, V = v => (1 - v) * H;
    if (l.top) { g.fillStyle = l.top; g.fillRect(0, 0, U(0.17), H); g.fillRect(U(0.83), 0, W, H); }
    if (l.belly) { g.fillStyle = l.belly; g.fillRect(U(0.36), 0, U(0.28), H); }
    else { g.fillStyle = '#C9CED6'; g.fillRect(U(0.42), 0, U(0.16), H); }
    if (l.nose) { g.fillStyle = l.nose; g.fillRect(0, V(1), W, V(0.86) - V(1)); }
    if (l.cheat) l.cheat.forEach((col, i) => { g.fillStyle = col; const w = U(0.018);
      g.fillRect(U(0.30) + i * w * 1.4, V(0.92), w, V(0.06) - V(0.92)); g.fillRect(U(0.70) - (i + 1) * w * 1.4, V(0.92), w, V(0.06) - V(0.92)); });
    // Fensterreihe beidseitig, Türen, Cockpit
    const decks = kind === 'q' && key.includes('A388') ? [0.205, 0.255] : [0.215];
    g.fillStyle = '#28303C';
    for (const du of decks) for (const side of [1, -1]) {
      const u = side > 0 ? du : 1 - du;
      for (let v = 0.16; v < 0.86; v += 0.0105) g.fillRect(U(u) - 3, V(v), 6, 6);
    }
    g.fillStyle = '#1A1F28';
    for (const side of [1, -1]) { const u0 = side > 0 ? 0.14 : 0.74; g.fillRect(U(u0), V(0.965), U(0.12), V(0.952) - V(0.965)); }
    // Airline-Name an beiden Seiten, oben zur Rumpfoberseite lesbar
    if (l.name) {
      g.fillStyle = l.text || '#1A1A1A'; g.textBaseline = 'middle'; g.textAlign = 'center';
      const fs = Math.min(64, Math.round(780 / Math.max(4, l.name.length)));
      g.font = `800 ${fs}px "Inter Tight", Arial, sans-serif`;
      g.save(); g.translate(U(0.175), V(0.55)); g.rotate(-Math.PI / 2); g.fillText(l.name, 0, 0); g.restore();  // rechte Seite
      g.save(); g.translate(U(0.825), V(0.55)); g.rotate(Math.PI / 2); g.fillText(l.name, 0, 0); g.restore();   // linke Seite
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    texCache.set(key, t); return t;
  }
  // Leitwerk-Motiv, auf beiden Seiten gleich (ohne Schrift, damit nichts spiegelverkehrt ist)
  function tailTex(key, l){
    if (texCache.has(key)) return texCache.get(key);
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    const [a, b, d, e] = l.tail;
    g.fillStyle = a; g.fillRect(0, 0, S, S);
    if (l.style === 'diag' && b) { g.fillStyle = b; g.beginPath(); g.moveTo(0, S); g.lineTo(S, S * 0.15); g.lineTo(S, S * 0.45); g.lineTo(S * 0.3, S); g.fill(); }
    if (l.style === 'orchid') { g.fillStyle = b; g.beginPath(); g.ellipse(S * 0.55, S * 0.45, S * 0.28, S * 0.2, -0.6, 0, 7); g.fill(); g.fillStyle = d; g.beginPath(); g.ellipse(S * 0.55, S * 0.45, S * 0.1, S * 0.07, -0.6, 0, 7); g.fill(); }
    if (l.style === 'disk') { g.fillStyle = b; g.beginPath(); g.arc(S * 0.55, S * 0.5, S * 0.22, 0, 7); g.fill(); if (d) { g.fillStyle = d; g.beginPath(); g.arc(S * 0.55, S * 0.5, S * 0.22, 0, Math.PI); g.fill(); } }
    if (l.style === 'band' && b) { g.fillStyle = b; g.fillRect(0, S * 0.55, S, S * 0.18); }
    if (l.style === 'stripes') { const cols = l.tail; cols.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, i * S / cols.length, S, S / cols.length + 1); }); }
    if (l.style === 'flag') { g.fillStyle = a; g.fillRect(0, 0, S * 0.3, S); [b, d, e].forEach((col, i) => { g.fillStyle = col; g.fillRect(S * 0.3, i * S / 3, S * 0.7, S / 3 + 1); }); }
    if (l.style === 'brush' && b) { g.strokeStyle = b; g.lineWidth = S * 0.08; g.lineCap = 'round'; g.beginPath(); g.moveTo(S * 0.25, S * 0.7); g.quadraticCurveTo(S * 0.6, S * 0.2, S * 0.85, S * 0.35); g.stroke(); }
    if (l.style === 'dots' && b) { g.fillStyle = b; for (let i = 0; i < 40; i++) { const x = (i * 37) % S, y = ((i * 71) % S); g.beginPath(); g.arc(x, y, 4 + (i % 3) * 2, 0, 7); g.fill(); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set(key, t); return t;
  }
  const mat = (key, make) => { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); };
  const wingMat = () => mat('wing', () => new THREE.MeshStandardMaterial({ color: 0xD9DEE5, roughness: 0.45, metalness: 0.25, emissive: 0x2a2f38, emissiveIntensity: 0.35 }));
  const darkMat = () => mat('dark', () => new THREE.MeshBasicMaterial({ color: 0x15181d }));

  // Flacher Körper aus Umriss (für Flügel, Leitwerk), mit Dicke
  const slab = (pts, depth) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) s.lineTo(p[0], p[1]); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); };
  function geometryFor(code){
    if (geoCache.has(code)) return geoCache.get(code);
    const [L, span, r, re, kind] = TYPE[code] || DEFAULT;
    // Rumpf als Drehkörper: Heck (v=0) bis Nase (v=1)
    const prof = [];
    const N = 40;
    for (let i = 0; i <= N; i++) {
      const v = i / N; let rad;
      if (v < 0.22) rad = r * (0.18 + 0.82 * Math.pow(v / 0.22, 0.75));
      else if (v > 0.86) { const t = (v - 0.86) / 0.14; rad = r * Math.sqrt(Math.max(0, 1 - t * t * (kind === 'p' ? 1 : 1))) * (1 - 0.02 * t); }
      else rad = r;
      prof.push(new THREE.Vector2(Math.max(0.05, rad), -L / 2 + v * L));
    }
    const fus = new THREE.LatheGeometry(prof, 28);
    fus.rotateX(-Math.PI / 2);
    // Heck leicht nach oben ziehen, A380 etwas höher
    const pos = fus.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i), t = (z - L * 0.28) / (L * 0.22);
      if (t > 0) pos.setY(i, pos.getY(i) + Math.pow(Math.min(1, t), 2) * r * 0.55);
      if (code === 'A388') pos.setY(i, pos.getY(i) * (pos.getY(i) > 0 ? 1.18 : 1));
      if (code.startsWith('B74') && z < -L * 0.12 && pos.getY(i) > 0) pos.setY(i, pos.getY(i) * (1 + 0.35 * Math.max(0, Math.min(1, (-z - L * 0.12) / (L * 0.12))) * Math.max(0, 1 - Math.max(0, (-z - L * 0.36) / (L * 0.1)))));
    }
    fus.computeVertexNormals();
    // Flügel: Halbflügel mit Pfeilung, Zuspitzung, V-Form
    const semi = span / 2 - r, c0 = kind === 'p' ? L * 0.09 : L * (kind === 'n' ? 0.17 : 0.2), c1 = c0 * (kind === 'p' ? 0.6 : 0.26);
    const sweep = kind === 'p' ? 0.04 : Math.tan((kind === 'n' ? 25 : 31) * Math.PI / 180);
    const wingHalf = side => {
      const g = slab([[0, 0], [semi, semi * sweep], [semi, semi * sweep + c1], [0, c0]], kind === 'p' ? 0.35 : 0.5);
      g.rotateX(Math.PI / 2); if (side < 0) g.scale(-1, 1, 1);
      g.rotateZ(side * (kind === 'p' ? -0.02 : 0.08)); g.translate(side * r * 0.85, 0, 0);
      return g;
    };
    const stabSemi = span * (kind === 'p' ? 0.17 : 0.17), sc0 = c0 * 0.5;
    const stabHalf = side => { const g = slab([[0, 0], [stabSemi, stabSemi * 0.55], [stabSemi, stabSemi * 0.55 + sc0 * 0.4], [0, sc0]], 0.3); g.rotateX(Math.PI / 2); if (side < 0) g.scale(-1, 1, 1); g.rotateZ(side * 0.06); return g; };
    const finH = kind === 'p' ? r * 4 : r * (kind === 'q' ? 3.3 : 3.6), finC = L * 0.17;
    const finShape = [[0, 0], [finC, 0], [finC + finH * 0.45, finH], [finC * 0.55 + finH * 0.45, finH]];
    const fin = new THREE.ShapeGeometry((() => { const s = new THREE.Shape(); s.moveTo(...finShape[0]); finShape.slice(1).forEach(p => s.lineTo(...p)); s.closePath(); return s; })());
    // UV des Leitwerks auf 0..1 ziehen
    { const p = fin.attributes.position, uv = fin.attributes.uv, mx = finC + finH * 0.45; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / mx, p.getY(i) / finH); }
    fin.rotateY(-Math.PI / 2);
    // Triebwerk als Drehkörper
    const ep = []; const eL = re * (kind === 'p' ? 4.5 : 3.6);
    [[0.92, 0], [1.0, 0.08], [1.05, 0.35], [0.98, 0.7], [0.72, 1]].forEach(([rr, t]) => ep.push(new THREE.Vector2(re * rr, -eL / 2 + t * eL)));
    const eng = new THREE.LatheGeometry(ep.reverse(), 18); eng.rotateX(-Math.PI / 2);
    const fan = new THREE.CircleGeometry(re * 0.88, 18); fan.translate(0, 0, -eL / 2 + 0.05); fan.rotateY(Math.PI);
    const prop = kind === 'p' ? new THREE.CircleGeometry(L * 0.075, 24) : null;
    const g = { L, span, r, re, kind, fus, wingL: wingHalf(-1), wingR: wingHalf(1), stabL: stabHalf(-1), stabR: stabHalf(1), fin, finC, finH, eng, eL, fan, prop, c0, semi, sweep };
    geoCache.set(code, g); return g;
  }

  // Ein Flugzeug: Gruppe mit Lichtern; Lackierung nach Airline, Form nach Typ
  function make(p, airlineName, fallbackColor){
    const code = TYPE[p.type] ? p.type : 'A320', G = geometryFor(code), icao = (p.cs || '').slice(0, 3).toUpperCase();
    const l = liveryFor(icao, fallbackColor, shortName(airlineName).toUpperCase().slice(0, 22));
    const key = icao + '|' + l.name + '|' + code;
    const body = new THREE.Group();
    const fusMat = mat('f' + key, () => new THREE.MeshStandardMaterial({ map: fuselageTex('f' + key, l, G.kind), roughness: 0.32, metalness: 0.12, emissive: 0x3a3f4a, emissiveIntensity: 0.25 }));
    const tailMat = mat('t' + key, () => new THREE.MeshStandardMaterial({ map: tailTex('t' + icao + l.style + l.tail.join(), l), roughness: 0.4, side: THREE.DoubleSide, emissive: 0x222222, emissiveIntensity: 0.2 }));
    const nacMat = mat('n' + l.nac, () => new THREE.MeshStandardMaterial({ color: l.nac || '#C0C6CF', roughness: 0.35, metalness: 0.3, emissive: 0x1a1a1a, emissiveIntensity: 0.3 }));
    body.add(new THREE.Mesh(G.fus, fusMat));
    const wingY = G.kind === 'p' ? G.r * 0.88 : -G.r * 0.55, wingZ = G.kind === 'p' ? -G.L * 0.06 : -G.L * 0.1;
    for (const w of [G.wingL, G.wingR]) { const m = new THREE.Mesh(w, wingMat()); m.position.set(0, wingY, wingZ); body.add(m); }
    const tailZ = G.L * 0.5 - G.finC - G.L * 0.015, finY = G.r * 0.55;
    const fin = new THREE.Mesh(G.fin, tailMat); fin.position.set(0, finY, tailZ); body.add(fin);
    const stabY = G.kind === 'p' ? finY + G.finH * 0.95 : G.r * 0.25, stabZ = G.kind === 'p' ? tailZ + G.finH * 0.42 : tailZ + G.finC * 0.15;
    for (const s of [G.stabL, G.stabR]) { const m = new THREE.Mesh(s, wingMat()); m.position.set(0, stabY, stabZ); body.add(m); }
    // Triebwerke
    const engX = G.kind === 'q' ? [-0.62, -0.32, 0.32, 0.62] : G.kind === 'p' ? [-0.3, 0.3] : [-0.34, 0.34];
    for (const fx of engX) {
      const x = fx * G.span / 2, along = Math.abs(x) - G.r * 0.85, zLE = wingZ + Math.max(0, along) * G.sweep;
      const e = new THREE.Mesh(G.eng, nacMat);
      const ey = G.kind === 'p' ? wingY - G.re * 0.3 : wingY - G.re * 1.05 + Math.abs(fx) * 0.8;
      e.position.set(x, ey, zLE - G.eL * 0.35); body.add(e);
      const fan = new THREE.Mesh(G.fan, darkMat()); fan.position.copy(e.position); body.add(fan);
      if (G.prop) { const pr = new THREE.Mesh(G.prop, mat('prop', () => new THREE.MeshBasicMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0.35, side: THREE.DoubleSide }))); pr.position.set(x, ey, e.position.z - G.eL / 2 - 0.3); body.add(pr); }
    }
    // Lichter: links rot, rechts grün, Heck-Blitzer, Landescheinwerfer
    const lightGeo = mat('lg', () => new THREE.SphereGeometry(0.45, 8, 6));
    const tipZ = wingZ + G.semi * G.sweep + 1;
    const red = new THREE.Mesh(lightGeo, mat('red', () => new THREE.MeshBasicMaterial({ color: 0xff2a2a, fog: false }))); red.position.set(-G.span / 2, wingY, tipZ); body.add(red);
    const green = new THREE.Mesh(lightGeo, mat('green', () => new THREE.MeshBasicMaterial({ color: 0x2aff6a, fog: false }))); green.position.set(G.span / 2, wingY, tipZ); body.add(green);
    const sprite = (col, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 })); sp.scale.set(s, s, 1); return sp; };
    const strobeGlow = sprite(0xffffff, G.L * 0.4); strobeGlow.position.set(0, G.r * 0.4, G.L / 2); body.add(strobeGlow);
    const glow = sprite(0xffffff, G.L * 0.6); glow.position.set(0, -G.r * 0.4, -G.L / 2 - 2); body.add(glow);
    const navL = sprite(0xff3030, G.L * 0.25); navL.position.copy(red.position); body.add(navL);
    const navR = sprite(0x30ff70, G.L * 0.25); navR.position.copy(green.position); body.add(navR);
    const halo = sprite(0xFFC53D, G.L * 2.2); halo.material.depthTest = false; body.add(halo);
    return { body, glow, strobeGlow, navL, navR, halo, len: G.L, key };
  }
  return { make, glowTex };
}
