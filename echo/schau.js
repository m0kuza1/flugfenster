// Vorschau: eine geführte Runde mit gestellten Flügen, um das Flugfenster jemandem zu zeigen. Keine echten Daten.
// zeig = Ansicht (gross, daten, karte, fern), s = Dauer in Sekunden, nacht = dunkel mit leuchtenden Fenstern
import { punkt } from './fern.js';
import { kurs } from './strecke.js';
const o = (iata, city, lat, lon) => ({ iata, city, lat, lon });
const MUC = o('MUC', 'Munich', 48.354, 11.786), FRA = o('FRA', 'Frankfurt am Main', 50.033, 8.57), CGN = o('CGN', 'Cologne', 50.866, 7.143), JFK = o('JFK', 'New York', 40.64, -73.78), SIN = o('SIN', 'Singapore', 1.36, 103.99),
  IAD = o('IAD', 'Washington', 38.94, -77.46), DXB = o('DXB', 'Dubai', 25.25, 55.36), DUS = o('DUS', 'Dusseldorf', 51.289, 6.767), STN = o('STN', 'London', 51.885, .235), AMS = o('AMS', 'Amsterdam', 52.31, 4.76), HND = o('HND', 'Tokio', 35.55, 139.78), MEM = o('MEM', 'Memphis', 35.04, -89.98);
// x, y = Lage in km östlich und nördlich vom Standort, h in Fuß, v in Knoten, vs in Fuß je Minute, teil = geschaffter Anteil der Strecke
const flug = (cs, nr, airline, typ, reg, von, nach, teil, x, y, k, h, v, vs) => ({ cs, nr, airline, typ, reg, von, nach, teil, x, y, k, h, v, vs });
const LH415 = flug('DLH415', 'LH415', 'Lufthansa', 'A359', 'D-AIXP', IAD, MUC, .998, -2.2, .7, 86, 3300, 145, -750), SQ = flug('SIA26', 'SQ26', 'Singapore Airlines', 'A359', '9V-SMF', SIN, FRA, .97, -3, 2.4, 118, 15000, 330, -1300);
const mitte = punkt(FRA, JFK, .52);
const LH400 = () => ({ hex: 'schau', nr: 'LH400', cs: 'DLH400', reg: 'D-ABYA', typ: 'B748', desc: '', route: { found: true, iata: 'LH400', airline: 'Lufthansa', origin: FRA, destination: JFK },
    letzte: { ...mitte, h: 10970, gs: 245, vs: 0, kurs: kurs(mitte, JFK), boden: false, zeit: Date.now() } });
export const STATIONEN = [
  { zeig: 'gross', s: 13, titel: 'Landeanflug', text: 'Klappen und Fahrwerk fahren aus', flug: LH415 },
  { zeig: 'gross', s: 11, titel: 'Start', text: 'Räder und Klappen fahren ein', flug: flug('RYR82LM', 'FR2474', 'Ryanair', 'B738', 'EI-DWL', CGN, STN, .012, -1.4, -.8, 80, 2700, 165, 2300) },
  { zeig: 'gross', s: 11, titel: '700 Lackierungen', text: 'Auf 60 Flugzeugtypen', flug: flug('UAE57', 'EK57', 'Emirates', 'A388', 'A6-EOT', DXB, DUS, .93, -4, 1.2, 92, 31000, 470, 0) },
  { zeig: 'daten', s: 11, titel: 'Alle Flugdaten', text: 'Einmal auf das Flugzeug tippen', flug: flug('KLM1827', 'KL1827', 'KLM', 'B78X', 'PH-BKA', AMS, SIN, .04, -3, -1, 95, 24000, 420, 1500) },
  { zeig: 'karte', s: 12, titel: 'Kartenansicht', text: 'Alle Flüge in deiner Nähe', flug: SQ, dazu: [
    flug('EWG1AB', 'EW583', 'Eurowings', 'A320', 'D-ABZN', MUC, CGN, .9, 1.9, 3, 235, 9000, 250, -900), flug('THY4KD', 'TK1674', 'Turkish Airlines', 'B38M', 'TC-LCA', CGN, SIN, .1, -4.6, -.6, 75, 12000, 300, 1500),
    flug('AFR61', 'AF61', 'Air France', 'A320', 'F-HBNA', FRA, STN, .4, 2.4, -1.2, 300, 26000, 420, 0), flug('BAW9C', 'BA9', 'British Airways', 'A320', 'G-EUYA', STN, MUC, .6, -1.6, 4.2, 130, 33000, 440, 0)] },
  { zeig: 'fern', s: 12, titel: 'Flug verfolgen', text: 'Weltweit, mit Flugnummer', flug: SQ, fern: LH400 },
  { zeig: 'weit', s: 12, titel: 'Auch als Flugzeug', text: 'Oben umschalten', flug: SQ, fern: LH400 },
  { zeig: 'gross', s: 14, nacht: true, titel: 'Bei Nacht', text: 'Die Fenster leuchten', flug: flug('DLH715', 'LH715', 'Lufthansa', 'A35K', 'D-AIFA', HND, MUC, .999, -2, .7, 88, 3300, 145, -750) },
  { zeig: 'gross', s: 11, nacht: true, titel: 'Fracht bei Nacht', text: 'Auch die Frachter sind dabei', flug: flug('FDX5', 'FX5', 'FedEx', 'B77L', 'N850FD', CGN, MEM, .0009, -1.4, -.8, 84, 2700, 165, 2300) }
];
const rad = d => d * Math.PI / 180;
// Daten im selben Format wie vom Server, damit die App nichts Besonderes können muss
export function daten(st, S, lauf){
  const t = (Date.now() - lauf.t0) / 1000;
  return [st.flug, ...(st.dazu || [])].map((f, i) => { const w = f.v * .514444 * t / 1000, x = f.x + w * Math.sin(rad(f.k)), y = f.y + w * Math.cos(rad(f.k));
    return { hex: `schau${lauf.nr}-${i}`, flight: f.cs, t: f.typ, r: f.reg, lat: S.lat + y / 111.32, lon: S.lon + x / (111.32 * Math.cos(rad(S.lat))), alt_baro: Math.max(900, f.h + f.vs * t / 60), gs: f.v, track: f.k, baro_rate: f.vs, category: 'A3', seen_pos: 0 }; });
}
export const strecken = st => [st.flug, ...(st.dazu || [])].map(f => [f.cs, { found: true, iata: f.nr, airline: f.airline, origin: f.von, destination: f.nach }, f.teil]);
