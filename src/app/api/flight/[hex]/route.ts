import { limited } from '@/lib/server/cache';
import { airframe, flightSchedule, hasSchedules, lookup, routeFor } from '@/lib/server/providers';
import { routePlausible } from '@/lib/geo';
import type { FlightInfo } from '@/lib/types';
export async function GET(req: Request, ctx: { params: Promise<{ hex: string }> }) {
  const stop = limited(req); if (stop) return stop;
  const hex = (await ctx.params).hex.toLowerCase();
  if (!/^~?[0-9a-f]{6}$/.test(hex)) return Response.json({ error: 'Unknown aircraft id' }, { status: 400 });
  try {
    const live = await lookup('hex', hex);
    const aircraft = live.aircraft[0] ?? null;
    const [route, meta] = await Promise.all([
      aircraft ? routeFor(aircraft.callsign).catch(() => null) : null,
      airframe(hex).catch(() => ({}) as { model?: string; reg?: string; owner?: string }),
    ]);
    const suspect = !!(aircraft && route && !routePlausible(aircraft, route.origin, route.destination));
    const schedule = hasSchedules() && !suspect && route?.flightNumber
      ? await flightSchedule(route.flightNumber, route.origin.iata, route.destination.iata, aircraft!.callsign).catch(() => null) : null;
    return Response.json({ schedule, aircraft, route: suspect ? null : route, routeSuspect: suspect, meta, source: live.source } satisfies FlightInfo, { headers: { 'cache-control': 'public, s-maxage=4, stale-while-revalidate=8' } });
  } catch { return Response.json({ error: 'Flight data is unavailable right now.' }, { status: 502 }); }
}
