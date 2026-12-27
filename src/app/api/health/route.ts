import { hasOpenSky, hasSchedules } from '@/lib/server/providers';
export const dynamic = 'force-dynamic';
export const GET = () => Response.json({ opensky: hasOpenSky(), schedules: hasSchedules() });
