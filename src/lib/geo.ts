import type { Airport, Aircraft, Route } from './types';

const R = 6371; // km
export const rad = (d: number) => (d * Math.PI) / 180;
export const deg = (r: number) => (r * 180) / Math.PI;
type LL = { lat: number; lon: number };

export function distanceKm(a: LL, b: LL) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function bearing(a: LL, b: LL) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}
/** Great-circle destination given start, bearing and distance. */
export function project(a: LL, brg: number, km: number): LL {
  const d = km / R, b = rad(brg), p = rad(a.lat);
  const lat = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b));
  const lon = rad(a.lon) + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(lat));
  return { lat: deg(lat), lon: ((deg(lon) + 540) % 360) - 180 };
}
export function interpolate(a: LL, b: LL, f: number): LL {
  const km = distanceKm(a, b);
  return km < 0.01 ? a : project(a, bearing(a, b), km * f);
}
/** Position advanced from its last report by speed and track. Capped so stale data never drifts far. */
export function deadReckon(a: Aircraft, now = Date.now()): LL {
  if (a.gs == null || a.track == null || a.ground) return a;
  const sec = Math.min(Math.max((now - a.seen) / 1000, 0), 60);
  return project(a, a.track, (a.gs * 1.852 * sec) / 3600);
}
export function progress(ac: Aircraft, route: Route) {
  const done = distanceKm(route.origin, ac);
  const left = distanceKm(ac, route.destination);
  const fraction = Math.min(1, Math.max(0, done / Math.max(1, done + left)));
  const etaMs = !ac.ground && ac.gs && ac.gs > 80 ? Date.now() + (left / (ac.gs * 1.852)) * 3_600_000 : null;
  return { done, left, fraction, etaMs };
}
/** Callsign routes are community-maintained: reject ones the aircraft is nowhere near. */
export function routePlausible(ac: LL, o: Airport, d: Airport) {
  const direct = distanceKm(o, d);
  return distanceKm(o, ac) + distanceKm(ac, d) <= direct * 1.25 + 400;
}
export function phase(a: Aircraft, route?: Route | null): string {
  if (a.ground) return (a.gs ?? 0) > 3 ? 'Taxiing' : 'On the ground';
  const alt = a.alt ?? 0, vr = a.vr ?? 0;
  if (route && distanceKm(a, route.destination) < 60 && alt < route.destination.elevation + 9000 && vr < 200) return 'On approach';
  if (vr > 400) return 'Climbing';
  if (vr < -400) return 'Descending';
  return alt > 18000 ? 'Cruising' : 'Airborne';
}
/** Subsolar point, accurate to about a degree. */
export function sunPosition(t = Date.now()): LL {
  const d = t / 86400000 - 10957.5;
  const g = rad(357.529 + 0.98560028 * d), q = 280.459 + 0.98564736 * d;
  const L = rad(q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
  const e = rad(23.439);
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ra = deg(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)));
  const gmst = (280.46061837 + 360.98564736629 * d) % 360;
  return { lat: deg(dec), lon: ((((ra - gmst) % 360) + 540) % 360) - 180 };
}
