import { limited } from '@/lib/server/cache';
import { track } from '@/lib/server/providers';
export async function GET(req: Request, ctx: { params: Promise<{ hex: string }> }) {
  const stop = limited(req, 30); if (stop) return stop;
  const hex = (await ctx.params).hex.toLowerCase();
  const time = Math.max(0, Math.floor(Number(new URL(req.url).searchParams.get('time')) || 0));
  if (!/^[0-9a-f]{6}$/.test(hex)) return Response.json({ error: 'Unknown aircraft id' }, { status: 400 });
  try {
    const j = await track(hex, time);
    return j ? Response.json(j) : Response.json({ error: 'No recorded track for this flight.' }, { status: 404 });
  } catch { return Response.json({ error: 'The track service is unavailable right now.' }, { status: 502 }); }
}
