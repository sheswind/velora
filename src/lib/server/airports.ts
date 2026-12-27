import 'server-only';
import raw from '../airports.json';
import type { Airport } from '../types';
import { distanceKm } from '../geo';

export const AIRPORTS: Airport[] = (raw as unknown as [string, string, string, string, string, number, number, number, number, string][]).map(
  ([iata, icao, name, city, country, lat, lon, elevation, large, tz]) => ({ iata, icao, name, city, country, lat, lon, elevation, large: !!large, tz }));
const byCode = new Map<string, Airport>();
for (const a of AIRPORTS) { byCode.set(a.icao, a); byCode.set(a.iata, a); }
export const airport = (code: string) => byCode.get(code.toUpperCase());

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export function searchAirports(q: string, limit = 8) {
  const n = fold(q);
  return AIRPORTS.map(a => {
    const s = fold(a.iata) === n || fold(a.icao) === n ? 100
      : fold(a.city).startsWith(n) ? 60 : fold(a.name).startsWith(n) ? 50
      : n.length > 2 && fold(`${a.name} ${a.city}`).includes(n) ? 30 : 0;
    return { a, s: s && s + (a.large ? 10 : 0) };
  }).filter(x => x.s).sort((x, y) => y.s - x.s).slice(0, limit).map(x => x.a);
}
export const nearest = (p: { lat: number; lon: number }, maxKm: number) => {
  let best: Airport | undefined, d = maxKm;
  for (const a of AIRPORTS) { const k = distanceKm(a, p); if (k < d) { d = k; best = a; } }
  return best;
};
