import 'server-only';
import { z } from 'zod';
import type { Aircraft, BoardRow, Feed, Journey, Metar, Route, Schedule, TrackPoint } from '../types';
import { airport, nearest } from './airports';
import { cached, throttle } from './cache';
import { distanceKm } from '../geo';

const env = (k: string, d: string) => process.env[k] || d;
const ADSBLOL = env('ADSBLOL_BASE', 'https://api.adsb.lol');
const APLIVE = env('AIRPLANESLIVE_BASE', 'https://api.airplanes.live');
const ADSBDB = env('ADSBDB_BASE', 'https://api.adsbdb.com');
const OPENSKY = env('OPENSKY_BASE', 'https://opensky-network.org');
const OPENSKY_AUTH = env('OPENSKY_AUTH_URL', 'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token');
const AVWX = env('AVWX_BASE', 'https://aviationweather.gov');

async function getJson(url: string, init: RequestInit = {}, gapMs = 1100) {
  await throttle(new URL(url).host, gapMs);
  const res = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(9000), headers: { 'user-agent': 'VELORA/1.0', accept: 'application/json', ...init.headers } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${new URL(url).host} responded ${res.status}`);
  if (res.status === 204) return null;
  return res.json();
}

/* ---------- ADS-B (readsb / ADSBexchange v2 format) ---------- */
const num = z.number().finite().optional().catch(undefined);
const str = z.string().optional().catch(undefined);
const Raw = z.object({
  hex: z.string(), flight: str, r: str, t: str, desc: str, lat: num, lon: num,
  alt_baro: z.union([z.number(), z.literal('ground')]).optional().catch(undefined),
  oat: num, gs: num, track: num, true_heading: num, baro_rate: num, geom_rate: num, squawk: str, seen_pos: num,
});
function fromReadsb(json: unknown): Aircraft[] {
  const body = json as { ac?: unknown[]; aircraft?: unknown[]; now?: number } | null;
  const now = body?.now && body.now > 1e12 ? body.now : Date.now();
  return (body?.ac ?? body?.aircraft ?? []).flatMap(item => {
    const p = Raw.safeParse(item);
    if (!p.success || p.data.lat == null || p.data.lon == null) return [];
    const a = p.data;
    return [{
      hex: a.hex.toLowerCase(), callsign: a.flight?.trim() ?? '', reg: a.r, type: a.t, desc: a.desc,
      lat: a.lat!, lon: a.lon!, ground: a.alt_baro === 'ground',
      alt: typeof a.alt_baro === 'number' ? a.alt_baro : a.alt_baro === 'ground' ? 0 : null,
      gs: a.gs ?? null, track: a.track ?? a.true_heading ?? null, vr: a.baro_rate ?? a.geom_rate ?? null,
      squawk: a.squawk, oat: a.oat, seen: now - (a.seen_pos ?? 0) * 1000,
    }];
  });
}

type Query = { kind: 'area'; lat: number; lon: number; nm: number } | { kind: 'hex' | 'callsign' | 'reg' | 'type'; value: string };
async function readsb(q: Query): Promise<{ aircraft: Aircraft[]; source: string }> {
  const e = q.kind === 'area' ? '' : encodeURIComponent(q.value);
  const tries: [string, string, number][] = [
    ['adsb.lol', q.kind === 'area' ? `${ADSBLOL}/v2/lat/${q.lat}/lon/${q.lon}/dist/${q.nm}` : `${ADSBLOL}/v2/${q.kind}/${e}`, 400],
    ['airplanes.live', q.kind === 'area' ? `${APLIVE}/v2/point/${q.lat}/${q.lon}/${q.nm}` : `${APLIVE}/v2/${q.kind}/${e}`, 1100],
  ];
  let error: unknown;
  for (const [source, url, gap] of tries) {
    try { return { aircraft: fromReadsb(await getJson(url, {}, gap)), source }; } catch (err) { error = err; }
  }
  throw error;
}
export const lookup = (kind: 'hex' | 'callsign' | 'reg' | 'type', value: string) =>
  cached(`${kind}:${value}`, 4000, () => readsb({ kind, value }));
export const region = (lat: number, lon: number, nm: number): Promise<Feed> =>
  cached(`area:${lat.toFixed(1)}:${lon.toFixed(1)}:${nm}`, 5000, async () => ({
    ...(await readsb({ kind: 'area', lat: +lat.toFixed(3), lon: +lon.toFixed(3), nm })), at: Date.now(), coverage: 'region' as const,
  }));

/* ---------- OpenSky ---------- */
export const hasOpenSky = () => !!(process.env.OPENSKY_CLIENT_ID && process.env.OPENSKY_CLIENT_SECRET);
const token = () => cached('opensky-token', 25 * 60_000, async () => {
  const res = await fetch(OPENSKY_AUTH, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(3500),
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: process.env.OPENSKY_CLIENT_ID!, client_secret: process.env.OPENSKY_CLIENT_SECRET! }),
  });
  if (!res.ok) throw new Error(`OpenSky sign-in failed (${res.status})`);
  return (await res.json()).access_token as string;
});
let openskyDownUntil = 0;
// OpenSky may drop cloud-provider IPs. After a failure, skip it for 10 minutes instead of waiting on every request.
async function opensky(path: string) {
  if (Date.now() < openskyDownUntil) throw new Error('OpenSky is unreachable from this server');
  try {
    return await getJson(`${OPENSKY}/api${path}`, hasOpenSky() ? { headers: { authorization: `Bearer ${await token()}` } } : {});
  } catch (err) {
    openskyDownUntil = Date.now() + 10 * 60_000;
    throw err;
  }
}

async function openskyStates(): Promise<Aircraft[]> {
  const j = await opensky('/states/all');
  return ((j?.states ?? []) as unknown[][]).flatMap(s => {
    const [hex, cs, , tPos, , lon, lat, baro, ground, vel, trk, vr, , , squawk] = s as [string, string, string, number, number, number, number, number, boolean, number, number, number, unknown, number, string];
    if (lat == null || lon == null) return [];
    return [{
      hex, callsign: cs?.trim() ?? '', lat, lon, ground, squawk,
      alt: ground ? 0 : baro != null ? Math.round(baro * 3.28084) : null,
      gs: vel != null ? Math.round(vel * 1.94384) : null, track: trk ?? null,
      vr: vr != null ? Math.round(vr * 196.85) : null, seen: (tPos ?? j.time) * 1000,
    }];
  });
}

/* ---------- Global picture ---------- */
// Without OpenSky, the globe is assembled from 250 nm circles over the busiest airspace.
const HUBS: [number, number][] = [
  [51.5, -0.4], [50, 8.6], [40.5, -3.6], [41.8, 12.3], [41, 29], [55.6, 37.3], [25.3, 55.4], [28.6, 77.1], [19.1, 72.9], [13.7, 100.7],
  [2.7, 101.7], [-6.1, 106.7], [22.3, 113.9], [31.1, 121.8], [40, 116.6], [35.5, 139.8], [37.5, 126.4], [-33.9, 151.2], [-37.7, 144.8],
  [40.6, -73.8], [33.6, -84.4], [42, -87.9], [32.9, -97], [39.9, -104.7], [33.9, -118.4], [47.4, -122.3], [25.8, -80.3], [19.4, -99.1],
  [-23.4, -46.5], [4.7, -74.1], [30.1, 31.4], [-26.1, 28.2],
];
const sweep = new Map<number, { at: number; aircraft: Aircraft[] }>();
let cursor = 0;
async function hubSweep(): Promise<Feed> {
  // A bounded batch per call: fills progressively and works on serverless hosts.
  const batch = Array.from({ length: 6 }, () => cursor++ % HUBS.length);
  const results = await Promise.allSettled(batch.map(async i => {
    const [lat, lon] = HUBS[i];
    const r = await readsb({ kind: 'area', lat, lon, nm: 250 });
    sweep.set(i, { at: Date.now(), aircraft: r.aircraft });
    return r.source;
  }));
  const ok = results.find(r => r.status === 'fulfilled');
  const merged = new Map<string, Aircraft>();
  for (const s of sweep.values()) if (Date.now() - s.at < 180_000) for (const a of s.aircraft) merged.set(a.hex, a);
  if (!ok && !merged.size) throw new Error('No live data provider is reachable.');
  return { aircraft: [...merged.values()], source: ok?.status === 'fulfilled' ? ok.value : 'adsb.lol', at: Date.now(), coverage: 'partial', stale: !ok };
}
export async function globalFeed(): Promise<Feed> {
  if (hasOpenSky()) {
    try {
      // 4 credits per call, 4000 a day: one call every 90 s stays inside the allowance.
      return await cached('global', 90_000, async () => ({ aircraft: await openskyStates(), source: 'OpenSky Network', at: Date.now(), coverage: 'global' as const }));
    } catch { /* fall through to the community feeds */ }
  }
  return cached('sweep', 7000, hubSweep);
}

/* ---------- Routes and airframes ---------- */
export const routeFor = (callsign: string): Promise<Route | null> => !callsign ? Promise.resolve(null) :
  cached(`route:${callsign}`, 6 * 3600_000, async () => {
    const j = await getJson(`${ADSBDB}/v0/callsign/${encodeURIComponent(callsign)}`, {}, 150);
    const f = j?.response?.flightroute;
    if (!f) return null;
    const origin = airport(f.origin?.icao_code ?? ''), destination = airport(f.destination?.icao_code ?? '');
    if (!origin || !destination) return null;
    return { airline: f.airline?.name, airlineIata: f.airline?.iata ?? undefined, flightNumber: f.callsign_iata ?? undefined, origin, destination };
  });
export const airframe = (hex: string) => cached(`frame:${hex}`, 24 * 3600_000, async () => {
  const j = await getJson(`${ADSBDB}/v0/aircraft/${hex}`, {}, 150);
  const a = j?.response?.aircraft;
  return a ? { model: [a.manufacturer, a.type].filter(Boolean).join(' ') as string, reg: a.registration as string, owner: a.registered_owner as string } : {};
});

/* ---------- Weather ---------- */
export const metar = (icao: string): Promise<Metar | null> => cached(`metar:${icao}`, 10 * 60_000, async () => {
  const j = await getJson(`${AVWX}/api/data/metar?ids=${icao}&format=json`, {}, 300);
  const m = j?.[0];
  return m ? { raw: m.rawOb, tempC: m.temp, windDir: m.wdir, windKt: m.wspd, visibility: m.visib, category: m.fltCat ?? m.fltcat, time: m.obsTime ? m.obsTime * 1000 : undefined } : null;
});

/* ---------- Schedules (optional, keyed) ---------- */
export const hasSchedules = () => !!(process.env.AERODATABOX_APIMARKET_KEY || process.env.AERODATABOX_RAPIDAPI_KEY);
/** AeroDataBox is sold through two marketplaces, each with its own address and key header. */
function aerodatabox(path: string) {
  const market = process.env.AERODATABOX_APIMARKET_KEY?.trim();
  return market
    ? getJson(`https://prod.api.market/api/v1/aedbx/aerodatabox${path}`, { headers: { 'x-api-market-key': market } })
    : getJson(`https://aerodatabox.p.rapidapi.com${path}`, { headers: { 'x-rapidapi-key': process.env.AERODATABOX_RAPIDAPI_KEY!, 'x-rapidapi-host': 'aerodatabox.p.rapidapi.com' } });
}
export const schedule = (icao: string) => cached(`sched:${icao}`, 30 * 60_000, async () => {
  const j = await aerodatabox(`/flights/airports/Icao/${icao}?offsetMinutes=-60&durationMinutes=480&withLeg=false&direction=Both&withCancelled=true&withCodeshared=false`);
  const time = (s?: { utc?: string }) => s?.utc ? Date.parse(s.utc.replace(' ', 'T')) : undefined;
  type F = { number: string; status?: string; airline?: { name?: string }; aircraft?: { model?: string }; movement: { airport?: { iata?: string; name?: string }; scheduledTime?: { utc: string }; revisedTime?: { utc: string }; gate?: string; terminal?: string } };
  const row = (f: F): BoardRow => ({
    flight: f.number, airline: f.airline?.name, aircraft: f.aircraft?.model, status: f.status && f.status !== 'Unknown' ? f.status : 'Scheduled',
    place: f.movement.airport?.name ?? f.movement.airport?.iata ?? '—', time: time(f.movement.scheduledTime), revised: time(f.movement.revisedTime),
    gate: f.movement.gate, terminal: f.movement.terminal,
  });
  return { arrivals: ((j?.arrivals ?? []) as F[]).map(row), departures: ((j?.departures ?? []) as F[]).map(row) };
});

/** Timetable for one flight number, matched to the airports it is flying between. */
export const flightSchedule = (number: string, from: string, to: string, callsign = ''): Promise<Schedule | null> => cached(`fs:${number}:${callsign}:${from}:${to}`, 15 * 60_000, async () => {
  // A number ending in a letter (EK3Q) is only a radio callsign in disguise, so search by callsign instead.
  const by = callsign && /[A-Z]$/i.test(number) ? `callsign/${encodeURIComponent(callsign)}` : `number/${encodeURIComponent(number)}`;
  const j = await aerodatabox(`/flights/${by}`);
  type T = { utc?: string };
  type Leg = { airport?: { iata?: string }; scheduledTime?: T; revisedTime?: T; predictedTime?: T; runwayTime?: T; gate?: string; terminal?: string };
  const time = (s?: T) => s?.utc ? Date.parse(s.utc.replace(' ', 'T')) : undefined;
  const near = ((j ?? []) as { status?: string; departure?: Leg; arrival?: Leg }[])
    .filter(f => f.departure?.airport?.iata === from && f.arrival?.airport?.iata === to)
    .map(f => ({ f, gap: Math.abs((time(f.arrival?.scheduledTime) ?? 0) - Date.now()) }))
    .sort((a, b) => a.gap - b.gap)[0];
  if (!near || near.gap > 20 * 3600_000) return null;
  const { departure: d, arrival: a, status } = near.f;
  return { status, depScheduled: time(d?.scheduledTime), depActual: time(d?.runwayTime) ?? time(d?.revisedTime), arrScheduled: time(a?.scheduledTime), arrExpected: time(a?.predictedTime) ?? time(a?.revisedTime), gate: d?.gate, terminal: d?.terminal, arrGate: a?.gate, arrTerminal: a?.terminal };
});

/* ---------- History (OpenSky) ---------- */
export type PastFlight = { hex: string; callsign: string; start: number; end: number; from?: string; to?: string };
export const pastFlights = (hex: string): Promise<PastFlight[]> => cached(`past:${hex}`, 30 * 60_000, async () => {
  const end = Math.floor(Date.now() / 1000), begin = end - 2 * 86400 + 60;
  const j = await opensky(`/flights/aircraft?icao24=${hex}&begin=${begin}&end=${end}`);
  return ((j ?? []) as { callsign?: string; firstSeen: number; lastSeen: number; estDepartureAirport?: string; estArrivalAirport?: string }[])
    .map(f => ({ hex, callsign: f.callsign?.trim() ?? '', start: f.firstSeen, end: f.lastSeen, from: f.estDepartureAirport ?? undefined, to: f.estArrivalAirport ?? undefined }))
    .sort((a, b) => b.start - a.start);
});
export const track = (hex: string, time: number): Promise<Journey | null> => cached(`track:${hex}:${time}`, time ? 3600_000 : 30_000, async () => {
  const j = await opensky(`/tracks/all?icao24=${hex}&time=${time}`);
  if (!j?.path?.length) return null;
  const points: TrackPoint[] = (j.path as [number, number, number, number | null, number, boolean][])
    .filter(p => p[1] != null && p[2] != null)
    .map(([t, lat, lon, alt, , ground]) => ({ t: t * 1000, lat, lon, ground, alt: ground ? 0 : alt != null ? Math.round(alt * 3.28084) : null, gs: null }));
  // Tracks carry no speed: derive it from spacing between waypoints.
  for (let i = 1; i < points.length; i++) {
    const h = (points[i].t - points[i - 1].t) / 3600_000;
    const kt = h > 0 ? distanceKm(points[i - 1], points[i]) / 1.852 / h : NaN;
    points[i].gs = kt < 750 ? Math.round(kt) : points[i - 1].gs;
  }
  if (points.length < 2) return null;
  points[0].gs = points[1].gs;
  return {
    id: `${hex}-${time}`, hex, callsign: j.callsign?.trim() ?? '', points, source: 'OpenSky Network track (waypoints are sparse; speed derived)',
    from: nearest(points[0], 30)?.icao, to: points.at(-1)!.ground || (points.at(-1)!.alt ?? 1e5) < 4000 ? nearest(points.at(-1)!, 30)?.icao : undefined,
  };
});
