import { limited } from '@/lib/server/cache';
import { globalFeed } from '@/lib/server/providers';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const stop = limited(req); if (stop) return stop;
  try { return Response.json(await globalFeed(), { headers: { 'cache-control': 'public, s-maxage=8, stale-while-revalidate=30' } }); }
  catch { return Response.json({ error: 'Live traffic is unavailable right now.' }, { status: 502 }); }
}
