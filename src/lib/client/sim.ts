// SIMULATED traffic for demo mode only. Never mixed with live data; every screen that uses it says so.
import type { Aircraft, Airport, FlightInfo, Journey, Route, TrackPoint } from '../types';
import { bearing, distanceKm, interpolate } from '../geo';
import raw from '../airports.json';

const airports: Airport[] = (raw as unknown as [string, string, string, string, string, number, number, number, number, string][])
  .filter(r => r[8]).map(([iata, icao, name, city, country, lat, lon, elevation, , tz]) => ({ iata, icao, name, city, country, lat, lon, elevation, large: true, tz }));
const by = (c: string) => airports.find(a => a.iata === c)!;
const FIXED = [['KUL', 'LHR'], ['DXB', 'JFK'], ['SIN', 'SYD'], ['HND', 'SFO'], ['CDG', 'GRU']];
const rand = (i: number) => { const x = Math.sin(i * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };
const pairs: [Airport, Airport][] = FIXED.map(([a, b]) => [by(a), by(b)]);
for (let i = 1; pairs.length < 1400 && i < 9000; i++) {
  const a = airports[Math.floor(rand(i) * airports.length)], b = airports[Math.floor(rand(i + 0.5) * airports.length)];
  const d = distanceKm(a, b);
  if (d > 500 && d < 11000) pairs.push([a, b]);
}
const KTS = 465;
function at(i: number, f: number, now: number): Aircraft {
  const [a, b] = pairs[i], p = interpolate(a, b, f), total = distanceKm(a, b);
  const edge = Math.min(f * total, (1 - f) * total), alt = Math.round(Math.min(37000, 2000 + edge * 170));
  const vr = edge > 205 ? 0 : f < 0.5 ? 1800 : -1500;
  return {
    hex: `sim${String(i).padStart(4, '0')}`, callsign: `SIM${String(i).padStart(3, '0')}`, reg: 'SIMULATED', type: 'DEMO',
    lat: p.lat, lon: p.lon, alt, ground: false, gs: Math.round(Math.min(KTS, 180 + edge * 2)), track: bearing(p, b), vr, seen: now,
  };
}
const fraction = (i: number, now: number) => {
  const dur = (distanceKm(...pairs[i]) / (KTS * 1.852)) * 3600_000;
  return (rand(i + 0.25) + now / dur) % 1;
};
export const simFleet = (now = Date.now()) => pairs.map((_, i) => at(i, fraction(i, now), now));
export function simFlight(hex: string): FlightInfo {
  const i = Number(hex.slice(3));
  if (!pairs[i]) return { aircraft: null, route: null, meta: {}, source: 'Simulation' };
  const [origin, destination] = pairs[i];
  const route: Route = { airline: 'Simulated flight', origin, destination, flightNumber: `SIM${String(i).padStart(3, '0')}` };
  return { aircraft: at(i, fraction(i, Date.now()), Date.now()), route, meta: { model: 'Demo airliner', reg: 'SIMULATED' }, source: 'Simulation' };
}
export function simJourney(): Journey {
  const [a, b] = pairs[0], dur = (distanceKm(a, b) / (KTS * 1.852)) * 3600_000, start = Date.UTC(2026, 0, 1, 1);
  const points: TrackPoint[] = Array.from({ length: 241 }, (_, k) => {
    const ac = at(0, k / 240, start + (dur * k) / 240);
    const end = k === 0 || k === 240;
    return { t: ac.seen, lat: ac.lat, lon: ac.lon, alt: end ? 0 : ac.alt, gs: end ? 0 : ac.gs, ground: end };
  });
  return { id: 'sim', hex: 'sim0000', callsign: 'SIM000', points, source: 'SIMULATED journey for demonstration', from: a.icao, to: b.icao };
}
