// Vorschau: eine geführte Runde mit gestellten Flügen, um das Flugfenster jemandem zu zeigen. Keine echten Daten.
// zeig = Ansicht (gross, daten, karte, fern), s = Dauer in Sekunden, nacht = dunkel mit leuchtenden Fenstern
import { punkt } from './fern.js';
import { kurs } from './strecke.js';
const o = (iata, city, lat, lon, hoehe = 0) => ({ iata, city, lat, lon, hoehe });
const MUC = o('MUC', 'Munich', 48.354, 11.786, 453), FRA = o('FRA', 'Frankfurt am Main', 50.033, 8.57, 111), JFK = o('JFK', 'New York', 40.64, -73.78), SIN = o('SIN', 'Singapore', 1.36, 103.99), DXB = o('DXB', 'Dubai', 25.25, 55.36), DOH = o('DOH', 'Doha', 25.273, 51.608),
  AUH = o('AUH', 'Abu Dhabi', 24.433, 54.651), ICN = o('ICN', 'Seoul', 37.469, 126.451), HKG = o('HKG', 'Hongkong', 22.309, 113.915), LHR = o('LHR', 'London', 51.471, -.461), HND = o('HND', 'Tokio', 35.55, 139.78), LUX = o('LUX', 'Luxembourg', 49.623, 6.204, 376);
// Nur Großraumflieger und schöne Airlines. Kennzeichen sind echt, auf der Karte bleiben sie leer
// x, y = Lage in km östlich und nördlich vom Standort, h in Fuß, v in Knoten, vs in Fuß je Minute, teil = geschaffter Anteil der Strecke. Statt v ein Ablauf (landet, startet), dann gilt der
const flug = (cs, nr, airline, typ, reg, von, nach, teil, x, y, k, h, v, vs) => ({ cs, nr, airline, typ, reg, von, nach, teil, x, y, k, h, v, vs });
// Aufsetzen und Abheben vor unseren Augen: Sekunde der Station -> [Höhe über der Bahn in Fuß oder null am Boden, Knoten, Fuß je Minute]
const landet = s => s < 8 ? [14 * (8 - s), 141, -690] : s < 9 ? [0, 138, -40] : [null, Math.max(12, 132 - 11 * (s - 9)), 0];
const startet = s => s < 5 ? [null, 118 + 6 * s, 0] : [(s - 5) * 40, 155, 2400];
const EK49 = flug('UAE49', 'EK49', 'Emirates', 'A388', 'A6-EOT', DXB, MUC, .9997, -2.2, .7, 86, 0, landet), SQ = flug('SIA26', 'SQ26', 'Singapore Airlines', 'A359', '9V-SMF', SIN, FRA, .97, -3, 2.4, 118, 15000, 330, -1300);
const mitte = punkt(FRA, JFK, .52);
const LH400 = () => ({ hex: 'schau', nr: 'LH400', cs: 'DLH400', reg: 'D-ABYA', typ: 'B748', desc: '', route: { found: true, iata: 'LH400', airline: 'Lufthansa', origin: FRA, destination: JFK },
    letzte: { ...mitte, h: 10970, gs: 245, vs: 0, kurs: kurs(mitte, JFK), boden: false, zeit: Date.now() } });
export const STATIONEN = [
  { zeig: 'gross', s: 18, titel: 'Landung', text: 'Aufsetzen, Schubumkehr, Ausrollen', flug: EK49 },
  { zeig: 'gross', s: 15, titel: 'Start', text: 'Abheben, dann fahren die Räder ein', flug: flug('QTR58', 'QR58', 'Qatar Airways', 'B77W', 'A7-BOG', MUC, DOH, .0005, -1.4, -.8, 80, 0, startet) },
  { zeig: 'gross', s: 11, titel: '700 Lackierungen', text: 'Auf 60 Flugzeugtypen', flug: flug('KAL945', 'KE945', 'Korean Air', 'B748', 'HL7644', ICN, FRA, .93, -4, 1.2, 92, 31000, 470, 0) },
  { zeig: 'daten', s: 11, titel: 'Alle Flugdaten', text: 'Einmal auf das Flugzeug tippen', flug: flug('ETD122', 'EY122', 'Etihad', 'B78X', 'A6-BMA', MUC, AUH, .04, -3, -1, 95, 24000, 420, 1500) },
  { zeig: 'karte', s: 12, titel: 'Kartenansicht', text: 'Alle Flüge in deiner Nähe', flug: SQ, dazu: [
    flug('UAE47', 'EK47', 'Emirates', 'A388', '', DXB, FRA, .97, 1.9, 3, 235, 9000, 250, -900), flug('QTR70', 'QR70', 'Qatar Airways', 'A35K', '', FRA, DOH, .02, -4.6, -.6, 75, 12000, 300, 1500),
    flug('CPA257', 'CX257', 'Cathay Pacific', 'B77W', '', HKG, LHR, .94, 2.4, -1.2, 300, 36000, 480, 0), flug('VIR3', 'VS3', 'Virgin Atlantic', 'A35K', '', LHR, JFK, .1, -1.6, 4.2, 290, 33000, 470, 0)] },
  { zeig: 'fern', s: 12, titel: 'Flug verfolgen', text: 'Weltweit, mit Flugnummer', flug: SQ, fern: LH400 },
  { zeig: 'weit', s: 12, titel: 'Auch als Flugzeug', text: 'Oben umschalten', flug: SQ, fern: LH400 },
  { zeig: 'gross', s: 18, nacht: true, titel: 'Bei Nacht', text: 'Die Fenster leuchten', flug: flug('DLH715', 'LH715', 'Lufthansa', 'A35K', 'D-AIFA', HND, MUC, .9998, -2, .7, 88, 0, landet) },
  { zeig: 'gross', s: 15, nacht: true, titel: 'Fracht bei Nacht', text: 'Auch die Frachter sind dabei', flug: flug('CLX77', 'CV77', 'Cargolux', 'B748', 'LX-VCF', LUX, HKG, .0003, -1.4, -.8, 84, 0, startet) }
];
const rad = d => d * Math.PI / 180;
// Daten im selben Format wie vom Server, damit die App nichts Besonderes können muss
export function daten(st, S, lauf){
  const t = (Date.now() - lauf.t0) / 1000;
  return [st.flug, ...(st.dazu || [])].map((f, i) => { const lage = typeof f.v === 'function' ? f.v(t) : null, [hoch, v, vs] = lage || [0, f.v, f.vs]; let kn = v * t; if (lage) { kn = 0; for (let s = .25; s < t; s += .5) kn += f.v(s)[1] * .5; }
    const platz = lage && (f.v === landet ? f.nach : f.von), w = kn * .514444 / 1000, x = f.x + w * Math.sin(rad(f.k)), y = f.y + w * Math.cos(rad(f.k));
    return { hex: `schau${lauf.nr}-${i}`, flight: f.cs, t: f.typ, r: f.reg, lat: S.lat + y / 111.32, lon: S.lon + x / (111.32 * Math.cos(rad(S.lat))), alt_baro: !lage ? Math.max(900, f.h + vs * t / 60) : hoch == null ? 'ground' : Math.round(platz.hoehe / .3048 + hoch), gs: v, track: f.k, baro_rate: vs, category: 'A3', seen_pos: 0 }; });
}
export const strecken = st => [st.flug, ...(st.dazu || [])].map(f => [f.cs, { found: true, iata: f.nr, airline: f.airline, origin: f.von, destination: f.nach }, f.teil]);
