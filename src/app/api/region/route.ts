import { limited } from '@/lib/server/cache';
import { region } from '@/lib/server/providers';
export async function GET(req: Request) {
  const stop = limited(req); if (stop) return stop;
  const q = new URL(req.url).searchParams;
  const lat = Number(q.get('lat') ?? NaN), lon = Number(q.get('lon') ?? NaN), nm = Math.min(250, Math.max(10, Number(q.get('nm')) || 250));
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return Response.json({ error: 'lat and lon are required' }, { status: 400 });
  try { return Response.json(await region(lat, lon, Math.round(nm)), { headers: { 'cache-control': 'public, s-maxage=5, stale-while-revalidate=10' } }); }
  catch { return Response.json({ error: 'Live traffic is unavailable right now.' }, { status: 502 }); }
}
