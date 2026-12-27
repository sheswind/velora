import { limited } from '@/lib/server/cache';
import { airport } from '@/lib/server/airports';
import { hasSchedules, metar, region, routeFor, schedule } from '@/lib/server/providers';
import { distanceKm, routePlausible } from '@/lib/geo';
import type { Aircraft, AirportBoard, BoardRow } from '@/lib/types';
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const stop = limited(req, 40); if (stop) return stop;
  const ap = airport((await ctx.params).code);
  if (!ap) return Response.json({ error: 'Airport not found' }, { status: 404 });
  const [wx, traffic, sched] = await Promise.all([
    metar(ap.icao).catch(() => null),
    region(ap.lat, ap.lon, 150).catch(() => null),
    hasSchedules() ? schedule(ap.icao).catch(() => null) : null,
  ]);
  const near: Aircraft[] = (traffic?.aircraft ?? []).sort((a, b) => distanceKm(a, ap) - distanceKm(b, ap));
  let arrivals: BoardRow[] = sched?.arrivals ?? [], departures: BoardRow[] = sched?.departures ?? [];
  if (!sched) {
    // No schedule key: build the boards from aircraft actually seen whose filed route touches this airport.
    const candidates = near.filter(a => /^[A-Z]{3}\d/.test(a.callsign)).slice(0, 45);
    const rows = await Promise.all(candidates.map(async a => ({ a, r: await routeFor(a.callsign).catch(() => null) })));
    for (const { a, r } of rows) {
      if (!r || !routePlausible(a, r.origin, r.destination)) continue;
      const d = distanceKm(a, ap);
      const base = { flight: r.flightNumber ?? a.callsign, airline: r.airline, aircraft: a.type, hex: a.hex };
      if (r.destination.icao === ap.icao) arrivals.push({ ...base, place: r.origin.city || r.origin.iata,
        time: !a.ground && a.gs && a.gs > 80 ? Date.now() + (d / (a.gs * 1.852)) * 3600_000 : undefined,
        status: a.ground ? 'Landed' : d < 60 ? 'On approach' : 'En route' });
      else if (r.origin.icao === ap.icao) departures.push({ ...base, place: r.destination.city || r.destination.iata,
        status: a.ground ? 'On the ground' : (a.vr ?? 0) > 300 ? 'Climbing out' : 'Departed' });
    }
    arrivals.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
  }
  return Response.json({
    airport: ap, metar: wx, movements: near.filter(a => distanceKm(a, ap) < 110).slice(0, 80), arrivals, departures,
    mode: sched ? 'scheduled' : 'observed', source: sched ? 'AeroDataBox schedules' : traffic ? `Observed by ${traffic.source}` : 'Live traffic unavailable',
  } satisfies AirportBoard);
}
