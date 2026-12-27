'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Globe, type Pick } from '@/lib/client/globe';
import { api, usePoll } from '@/lib/client/hooks';
import { useStore } from '@/lib/client/store';
import { simFleet, simFlight } from '@/lib/client/sim';
import type { Aircraft, Airport, Feed, FlightInfo } from '@/lib/types';
import { phase, progress } from '@/lib/geo';
import { altitude, duration, speed } from '@/lib/format';
import { FollowButton, Progress, SourceBadge, Unavailable } from './ui';

const REGIONS = [['World', 20, 40, 3.4], ['Europe', 49, 10, 1.55], ['N. America', 39, -96, 1.85], ['SE Asia', 6, 108, 1.6], ['Middle East', 26, 50, 1.6], ['East Asia', 34, 122, 1.7]] as const;

export default function Explore() {
  const holder = useRef<HTMLDivElement>(null);
  const globe = useRef<Globe | null>(null);
  const prefs = useStore();
  const focus = useSearchParams().get('flight');
  const [pick, setPick] = useState<Pick>(null);
  const [view, setView] = useState({ lat: 20, lon: 70, dist: 3.4 });
  const [webgl, setWebgl] = useState(true);
  const [area, setArea] = useState('World');

  const world = usePoll<Feed>(prefs.demo ? 'sim' : 'live', async s => prefs.demo ? { aircraft: simFleet(), source: 'Simulation', at: Date.now(), coverage: 'global' } : api('/api/traffic', s), prefs.demo ? 4000 : 9000);
  // Zoomed in: fetch the denser, fresher picture for what is on screen.
  const near = !prefs.demo && view.dist < 1.75 ? `${Math.round(view.lat)},${Math.round(view.lon)}` : null;
  const local = usePoll<Feed>(near, s => { const [la, lo] = near!.split(','); return api(`/api/region?lat=${la}&lon=${lo}&nm=250`, s); }, 6000);
  const fleet = useMemo(() => {
    const m = new Map<string, Aircraft>();
    world.data?.aircraft.forEach(a => m.set(a.hex, a));
    local.data?.aircraft.forEach(a => m.set(a.hex, a));
    return [...m.values()];
  }, [world.data, local.data]);

  const hex = pick?.kind === 'aircraft' ? pick.aircraft.hex : null;
  const info = usePoll<FlightInfo>(hex, async s => hex!.startsWith('sim') ? simFlight(hex!) : api(`/api/flight/${hex}`, s), 10000);
  const selected = hex ? fleet.find(a => a.hex === hex) ?? info.data?.aircraft ?? (pick?.kind === 'aircraft' ? pick.aircraft : null) : null;
  const route = info.data?.route;
  const prog = selected && route ? progress(selected, route) : null;

  useEffect(() => {
    let g: Globe;
    try { g = new Globe(holder.current!); } catch { setWebgl(false); return; }
    globe.current = g;
    g.onPick = p => setPick(p);
    g.onView = setView;
    api<Airport[]>('/api/airports').then(a => g.setAirports(a)).catch(() => {});
    return () => { g.destroy(); globe.current = null; };
  }, []);
  useEffect(() => { if (globe.current) { globe.current.motion = prefs.motion; globe.current.showBorders(prefs.borders); } }, [prefs.motion, prefs.borders]);
  useEffect(() => { globe.current?.setFleet(fleet); }, [fleet]);
  useEffect(() => { globe.current?.select(hex); globe.current?.setOffset(pick && innerWidth < 768 ? .2 : 0); }, [hex, pick]);
  useEffect(() => {
    if (route && selected) globe.current?.setRoute([route.origin, route.destination], selected);
    else globe.current?.setRoute(null);
  }, [route, selected]);
  const flown = useRef<string | null>(null);
  useEffect(() => {
    if (pick?.kind === 'airport') globe.current?.flyTo(pick.airport, 1.45);
    else if (selected && flown.current !== selected.hex) { flown.current = selected.hex; globe.current?.flyTo(selected, Math.min(view.dist, 1.9)); }
    if (!pick) flown.current = null;
  }, [pick, selected, view.dist]);
  useEffect(() => {
    if (!focus) return;
    const a = fleet.find(x => x.hex === focus);
    if (a) setPick(p => p ?? { kind: 'aircraft', aircraft: a });
  }, [focus, fleet]);

  return (
    <main className="fixed inset-0 overflow-hidden">
      <h1 className="sr-only">VÉLORA: explore live air traffic</h1>
      <div ref={holder} className="absolute inset-0" />
      {!webgl && <p className="absolute inset-x-6 top-1/3 text-center text-mist">This device could not start 3D graphics. <Link className="text-sky underline" href="/search">Search flights</Link> still works.</p>}

      <header className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-ink/80 to-transparent p-4 pt-[max(1rem,env(safe-area-inset-top))] md:pl-28 md:pt-6">
        <div className="flex items-start justify-between gap-3">
          <div className="enter">
            <p className="display !font-light text-3xl !tracking-[.28em] md:text-4xl">VÉLORA</p>
            <p className="eyebrow mt-1">The living sky</p>
          </div>
          <div className="enter text-right">
            <p className="display text-4xl md:text-5xl">{fleet.length ? fleet.length.toLocaleString('en-US') : '—'}</p>
            <p className="eyebrow">aircraft in view</p>
          </div>
        </div>
        <div className="mt-3"><SourceBadge demo={prefs.demo} source={world.data?.source} error={world.error} note={world.data?.coverage === 'partial' ? 'busiest airspace' : undefined} /></div>
      </header>

      <div className="absolute inset-x-0 bottom-24 z-10 px-3 md:inset-x-auto md:bottom-6 md:left-28 md:right-6">
        {world.error && !fleet.length && !prefs.demo && <div className="mb-3 max-w-md"><Unavailable message={world.error} retry={world.retry} /></div>}

        {!pick && (
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {REGIONS.map(([name, lat, lon, dist]) => (
              <button key={name} aria-pressed={area === name} className={`btn glass shrink-0 ${area === name ? 'text-amber' : ''}`} onClick={() => { setArea(name); globe.current?.flyTo({ lat, lon }, dist); }}>{name}</button>
            ))}
          </div>
        )}

        {pick?.kind === 'aircraft' && selected && (
          <section aria-label="Selected flight" className="glass enter ml-auto max-w-md rounded-[28px] p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="eyebrow">{route?.airline ?? (selected.desc || selected.type || 'Aircraft')}</p>
                <p className="display mt-1 text-3xl">{route?.flightNumber ?? (selected.callsign || selected.reg || selected.hex.toUpperCase())}</p>
              </div>
              <button aria-label="Close" className="btn !min-h-9 !px-3" onClick={() => setPick(null)}>✕</button>
            </div>
            {route ? (
              <div className="mt-3">
                <p className="display text-2xl">{route.origin.city || route.origin.iata} <span className="text-amber">→</span> {route.destination.city || route.destination.iata}</p>
                <p className="mb-1 text-xs text-mist">{phase(selected, route)}{prog?.etaMs ? ` · about ${duration(prog.etaMs - Date.now())} to go` : ''}</p>
                <Progress fraction={prog!.fraction} from={route.origin.iata} to={route.destination.iata} />
              </div>
            ) : <p className="mt-3 text-sm text-mist">{info.loading ? 'Looking up the route…' : `${phase(selected)} · no route on file`}</p>}
            <p className="mt-2 text-sm text-mist">{altitude(selected.alt, prefs.units).join(' ')} · {speed(selected.gs, prefs.units).join(' ')}</p>
            <div className="mt-4 flex gap-2">
              <Link href={`/flight/${selected.hex}`} className="btn btn-amber flex-1">Board this flight</Link>
              <FollowButton hex={selected.hex} callsign={selected.callsign} reg={selected.reg} />
            </div>
          </section>
        )}

        {pick?.kind === 'airport' && (
          <section aria-label="Selected airport" className="glass enter ml-auto max-w-md rounded-[28px] p-5">
            <div className="flex justify-between"><p className="eyebrow">{pick.airport.iata} · {pick.airport.icao}</p><button aria-label="Close" className="btn !min-h-9 !px-3" onClick={() => setPick(null)}>✕</button></div>
            <p className="display text-3xl">{pick.airport.name}</p>
            <p className="mt-1 text-sm text-mist">{pick.airport.city}, {pick.airport.country}</p>
            <Link href={`/airports/${pick.airport.iata}`} className="btn btn-amber mt-4 w-full">Open airport</Link>
          </section>
        )}
      </div>
    </main>
  );
}
