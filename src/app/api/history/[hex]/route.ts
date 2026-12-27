import { limited } from '@/lib/server/cache';
import { hasOpenSky, pastFlights } from '@/lib/server/providers';
export async function GET(req: Request, ctx: { params: Promise<{ hex: string }> }) {
  const stop = limited(req, 30); if (stop) return stop;
  const hex = (await ctx.params).hex.toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(hex)) return Response.json({ error: 'Unknown aircraft id' }, { status: 400 });
  if (!hasOpenSky()) return Response.json({ configured: false, flights: [] });
  try { return Response.json({ configured: true, flights: await pastFlights(hex) }); }
  catch { return Response.json({ configured: true, flights: [], error: 'OpenSky history is unavailable right now.' }); }
}
