import { limited } from '@/lib/server/cache';
import { AIRPORTS, airport, searchAirports } from '@/lib/server/airports';
export function GET(req: Request) {
  const stop = limited(req); if (stop) return stop;
  const p = new URL(req.url).searchParams;
  const codes = p.get('codes'), q = p.get('q');
  if (codes) return Response.json(codes.split(',').slice(0, 40).flatMap(c => airport(c) ?? []));
  if (q) return Response.json(searchAirports(q, 30));
  return Response.json(AIRPORTS.filter(a => a.large), { headers: { 'cache-control': 'public, max-age=3600, s-maxage=86400' } });
}
