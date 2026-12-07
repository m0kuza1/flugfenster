// Nur zum Testen (?demo): feste Flüge um Köln, damit Ansichten vergleichbar bleiben. Keine echten Daten.
const fh = (iata, city, lat, lon) => ({ iata, city, lat, lon });
const CGN = fh('CGN', 'Cologne', 50.866, 7.143), DUS = fh('DUS', 'Dusseldorf', 51.289, 6.767);
const r = (iata, airline, origin, destination) => ({ found: true, iata, airline, origin, destination });
export const ROUTEN = {
  EWG1AB: r('EW583', 'Eurowings', fh('PMI', 'Palma de Mallorca', 39.55, 2.74), CGN), DLH9TK: r('LH2005', 'Lufthansa', DUS, fh('MUC', 'Munich', 48.354, 11.786)),
  THY4KD: r('TK1674', 'Turkish Airlines', CGN, fh('IST', 'Istanbul', 41.26, 28.74)), UAE57: r('EK57', 'Emirates', fh('DXB', 'Dubai', 25.25, 55.36), DUS),
  RYR82LM: r('FR2474', 'Ryanair', CGN, fh('STN', 'London', 51.885, .235)), KLM1827: r('KL1827', 'KLM', fh('AMS', 'Amsterdam', 52.31, 4.76), fh('FRA', 'Frankfurt am Main', 50.03, 8.57)) };
const F = [['a1', 'EWG1AB', 'A320', 'D-ABZN', 50.972, 6.99, 4200, 190, 138, -900, 'A3'], ['a2', 'DLH9TK', 'A21N', 'D-AIEB', 51.06, 6.86, 14200, 340, 135, 1900, 'A3'], ['a3', 'THY4KD', 'B38M', 'TC-LCA', 50.88, 7.2, 5200, 250, 110, 2300, 'A3'],
  ['a4', 'UAE57', 'A388', 'A6-EOT', 50.9, 6.72, 9800, 290, 350, -1400, 'A5'], ['a5', 'RYR82LM', 'B738', 'EI-DWL', 51.03, 7.13, 11200, 310, 300, 1500, 'A3'], ['a6', 'KLM1827', 'E190', 'PH-EZL', 50.83, 6.9, 24000, 420, 140, 0, 'A3'], ['a7', 'DEKTM', 'C172', 'D-EKTM', 50.95, 6.83, 1800, 95, 60, 0, 'A1']];
export function start(){
  const t0 = Date.now();
  return () => F.map(([hex, flight, t, reg, lat, lon, alt, gs, track, rate, category]) => {
    const s = (Date.now() - t0) / 1000 % 240, w = gs * .514444 * s, k = track * Math.PI / 180;
    return { hex, flight, t, r: reg, lat: lat + w * Math.cos(k) / 111320, lon: lon + w * Math.sin(k) / (111320 * Math.cos(lat * Math.PI / 180)), alt_baro: alt + rate * s / 60, gs, track, baro_rate: rate, category, seen_pos: 0 };
  });
}
