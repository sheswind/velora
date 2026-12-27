import { limited } from '@/lib/server/cache';
import { globalFeed, lookup } from '@/lib/server/providers';
import { searchAirports } from '@/lib/server/airports';
import { AIRLINES } from '@/lib/airlines';
import type { Aircraft } from '@/lib/types';
export async function GET(req: Request) {
  const stop = limited(req, 60); if (stop) return stop;
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 40);
  if (q.length < 2) return Response.json({ airports: [], airlines: [], flights: [], degraded: false });
  const up = q.toUpperCase().replace(/\s+/g, ''), low = q.toLowerCase();
  const airlines = AIRLINES.filter(a => a.name.toLowerCase().includes(low) || a.icao === up || a.iata === up).slice(0, 5);
  const found = new Map<string, Aircraft & { match: string }>();
  let failures = 0;
  const add = (list: Aircraft[], match: string) => list.slice(0, 25).forEach(a => found.has(a.hex) || found.set(a.hex, { ...a, match }));
  const jobs: Promise<void>[] = [];
  const run = (kind: 'hex' | 'callsign' | 'reg' | 'type', value: string, match: string) =>
    jobs.push(lookup(kind, value).then(r => add(r.aircraft, match)).catch(() => { failures++; }));
  if (/^[A-Z0-9-]{3,8}$/.test(up)) {
    run('callsign', up, 'Flight');
    // Passengers type IATA flight numbers (BA117); aircraft broadcast ICAO callsigns (BAW117).
    const m = up.match(/^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/);
    const al = m && AIRLINES.find(a => a.iata === m[1]);
    if (al) run('callsign', al.icao + m![2], 'Flight');
    run('reg', up, 'Registration');
    if (/^[A-Z][A-Z0-9]{2,3}$/.test(up)) run('type', up, 'Aircraft type');
    if (/^[0-9A-F]{6}$/.test(up)) run('hex', up.toLowerCase(), 'ICAO address');
  }
  await Promise.all(jobs);
  // Airline and partial-callsign matches come from the current global snapshot.
  if (airlines.length || up.length >= 3) {
    try {
      const feed = await globalFeed();
      const codes = airlines.map(a => a.icao);
      add(feed.aircraft.filter(a => codes.some(c => a.callsign.startsWith(c))), 'Airline');
      add(feed.aircraft.filter(a => a.callsign.startsWith(up)), 'Flight');
    } catch { failures++; }
  }
  return Response.json({ airports: searchAirports(q), airlines, flights: [...found.values()].slice(0, 40), degraded: failures > 0 });
}
