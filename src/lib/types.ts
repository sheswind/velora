export type Aircraft = {
  hex: string; callsign: string; reg?: string; type?: string; desc?: string;
  lat: number; lon: number;
  alt: number | null;      // barometric feet
  ground: boolean;
  gs: number | null;       // knots
  track: number | null;    // degrees true
  vr: number | null;       // ft/min
  squawk?: string;
  oat?: number;            // outside air temperature, °C, when the aircraft reports it
  seen: number;            // epoch ms of the position report
};
export type Airport = {
  iata: string; icao: string; name: string; city: string; country: string;
  lat: number; lon: number; elevation: number; large: boolean; tz: string;
};
export type Route = {
  airline?: string; airlineIata?: string; flightNumber?: string;
  origin: Airport; destination: Airport;
};
export type Schedule = { gate?: string; terminal?: string; arrGate?: string; arrTerminal?: string; depScheduled?: number; depActual?: number; arrScheduled?: number; arrExpected?: number; status?: string };
export type FlightInfo = {
  schedule?: Schedule | null;
  aircraft: Aircraft | null;
  route: Route | null;
  routeSuspect?: boolean;
  meta: { model?: string; reg?: string; owner?: string };
  source: string;
};
export type Feed = { aircraft: Aircraft[]; source: string; at: number; coverage: 'global' | 'partial' | 'region'; stale?: boolean };
export type TrackPoint = { t: number; lat: number; lon: number; alt: number | null; gs: number | null; ground: boolean };
export type Journey = { id: string; hex: string; callsign: string; points: TrackPoint[]; source: string; from?: string; to?: string };
export type Metar = { raw: string; tempC?: number; windDir?: number | string; windKt?: number; visibility?: number | string; category?: string; time?: number };
export type BoardRow = { flight: string; airline?: string; place: string; time?: number; revised?: number; status: string; gate?: string; terminal?: string; aircraft?: string; hex?: string };
export type AirportBoard = {
  airport: Airport; metar: Metar | null; movements: Aircraft[];
  arrivals: BoardRow[]; departures: BoardRow[];
  mode: 'scheduled' | 'observed'; source: string;
};
