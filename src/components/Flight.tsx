'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Cinema, type Shot } from '@/lib/client/cinema';
import { api, useNow, usePoll } from '@/lib/client/hooks';
import { addTrip, record, stop, useStore } from '@/lib/client/store';
import { simFlight } from '@/lib/client/sim';
import type { FlightInfo } from '@/lib/types';
import type { PastFlight } from '@/lib/server/providers';
import { familyOf } from '@/lib/client/aircraft';
import { phase, progress } from '@/lib/geo';
import { altitude, climb, clock, distance, duration, speed } from '@/lib/format';
import Photo from './Photo';
import { FollowButton, Progress, SourceBadge, Unavailable } from './ui';

export default function Flight({ hex }: { hex: string }) {
  const sim = hex.startsWith('sim');
  const prefs = useStore();
  const now = useNow();
  const holder = useRef<HTMLDivElement>(null);
  const stage = useRef<Cinema | null>(null);
  const [cinema, setCinema] = useState(false);
  const [shot, setShot] = useState<Shot>('chase');
  const info = usePoll<FlightInfo>(hex, async s => sim ? simFlight(hex) : api(`/api/flight/${hex}`, s), sim ? 2000 : 5000);
  const past = usePoll<{ configured: boolean; flights: PastFlight[]; error?: string }>(sim ? null : `past-${hex}`, s => api(`/api/history/${hex}`, s), 0);
  // Keep the last position if the aircraft drops out of coverage.
  const [last, setLast] = useState<FlightInfo>();
  useEffect(() => { if (info.data?.aircraft) setLast(info.data); }, [info.data]);
  const d = info.data?.aircraft ? info.data : last;
  const ac = d?.aircraft, route = d?.route;
  const lost = !!info.data && !info.data.aircraft;
  const stale = !!ac && now > 0 && now - ac.seen > 60_000;
  const prog = ac && route ? progress(ac, route) : null;
  const sched = d?.schedule;
  const pin = useRef<HTMLDivElement>(null);
  const [faded, setFaded] = useState(false);
  const flightNo = route?.flightNumber ?? (ac?.callsign || d?.meta.reg || hex.toUpperCase());

  useEffect(() => {
    try { stage.current = new Cinema(holder.current!); } catch { return; }
    return () => { stage.current?.destroy(); stage.current = null; };
  }, []);
  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    const fit = () => { s.pin = pin.current; s.offsetY = cinema ? 0 : innerWidth >= 900 ? -.07 : .03; s.offsetX = !cinema && innerWidth >= 900 ? .17 : 0; s.resize(); };
    fit(); addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [cinema]);
  useEffect(() => { if (stage.current) { stage.current.motion = prefs.motion; stage.current.night = !prefs.realSun; } }, [prefs.motion, prefs.realSun]);
  useEffect(() => { if (ac) stage.current?.setData(ac, route?.destination); }, [ac, route]);
  useEffect(() => {
    if (!sim && ac) record(hex, ac.callsign, { t: ac.seen, lat: ac.lat, lon: ac.lon, alt: ac.alt, gs: ac.gs, ground: ac.ground }, route?.origin.icao, route?.destination.icao);
  }, [ac, route, hex, sim]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setCinema(false);
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc);
  }, []);

  // "On time" is only ever claimed when a timetable says so; otherwise the pill shows the flight phase.
  const arrival = sched?.arrExpected ?? prog?.etaMs ?? null;
  const late = sched?.arrExpected && sched.arrScheduled ? Math.round((sched.arrExpected - sched.arrScheduled) / 60000) : null;
  const flightPhase = ac ? phase(ac, route) : '';
  const pill = !ac && (info.error || lost) ? ['No signal', 'bg-red-400'] : lost || stale ? ['Signal lost', 'bg-red-400'] : /cancel|divert/i.test(sched?.status ?? '') ? [sched!.status!, 'bg-red-400']
    : late != null ? (late > 15 ? [`Delayed ${duration(late * 60000)}`, 'bg-amber'] : ['On time', 'bg-emerald-400']) : [flightPhase || 'Locating', 'bg-emerald-400'];
  const stats = ac ? [['Vertical speed', ...climb(ac.vr, prefs.units)], ['Heading', ac.track == null ? '—' : String(Math.round(ac.track)).padStart(3, '0'), '°']] : [];
  // Reported temperature when the aircraft sends it, otherwise the standard-atmosphere value, marked as such.
  const outside = !ac || ac.alt == null ? null : ac.oat ?? Math.max(-56.5, 15 - 0.0019812 * ac.alt);
  const main = ac ? [['Speed', ...speed(ac.gs, prefs.units)], ['Altitude', ...altitude(ac.alt, prefs.units)], [ac.oat != null ? 'Outside' : 'Outside (typical)', outside == null ? '—' : `${outside < 0 ? '−' : ''}${Math.abs(Math.round(outside))}`, '°C']] : [];
  const big = (ms: number) => {
    const m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60);
    const unit = 'ml-1 mr-3 text-[.36em] font-medium tracking-normal text-ivory/80';
    return <p className="display whitespace-nowrap text-[4.8rem] !leading-[.95] md:text-[8rem]">{h > 0 && <>{h}<span className={unit}>h</span></>}{h > 0 ? String(m % 60).padStart(2, '0') : m}<span className={unit}>m</span></p>;
  };
  const label = 'text-lg font-medium text-ivory/80';
  const hero = !ac ? null : prog && route ? (
    ac.ground && prog.left < 15 ? <><p className={label}>Arrived in</p><p className="display text-6xl">{route.destination.city}</p></>
      : arrival && now && !ac.ground ? <><p className={label}>{route.destination.city || route.destination.iata} in</p>{big(arrival - now)}</>
        : <><p className={label}>Bound for</p><p className="display text-6xl">{route.destination.city}</p></>
  ) : <><p className={label}>{flightPhase}</p><p className="display text-6xl">{altitude(ac.alt, prefs.units).join(' ')}</p></>;
  const share = async () => {
    const data = { title: `${flightNo} on VÉLORA`, url: location.href };
    try { if (navigator.share) await navigator.share(data); else await navigator.clipboard.writeText(data.url); } catch { /* cancelled */ }
  };

  return (
    <main className="fixed inset-0 overflow-hidden bg-gradient-to-b from-[#0b1030] via-[#222a5c] to-ink">
      <h1 className="sr-only">Flight {flightNo}</h1>
      <div ref={holder} className={`absolute inset-0 transition-opacity duration-1000 ${ac ? 'opacity-100' : 'opacity-0'}`} />
      <div className={`pointer-events-none absolute left-0 top-0 transition-opacity ${faded && !cinema ? '!opacity-0' : ''}`}>
        <div ref={pin} className="glass rounded-full px-3 py-1.5 text-sm font-semibold opacity-0">
          {route?.destination.iata}{prog ? <span className="ml-2 text-[11px] font-medium text-mist">{distance(prog.left, prefs.units)}</span> : null}
        </div>
      </div>

      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-4 pt-[max(.9rem,env(safe-area-inset-top))]">
        {cinema ? <button aria-label="Exit cinema" className="glass orb text-lg" onClick={() => setCinema(false)}>✕</button>
          : <Link aria-label="Back to globe" href="/" className="glass orb"><svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 5l-7 7 7 7" /></svg></Link>}
        <p role="status" className="glass flex min-h-11 min-w-40 items-center justify-center gap-2.5 rounded-xl px-6 text-base font-semibold"><i className={`size-2.5 rounded-full ${pill[1]}`} />{pill[0]}</p>
        <button aria-label="Share this flight" className="glass orb" onClick={share}><svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 15V4M8 7l4-4 4 4M7 11H5v10h14V11h-2" /></svg></button>
      </div>

      {ac && !cinema && <div className={`enter pointer-events-none absolute left-7 top-[calc(max(.9rem,env(safe-area-inset-top))+74px)] z-10 [text-shadow:0_2px_24px_rgb(5_8_25/.75)] transition-opacity duration-300 ${faded ? 'opacity-0' : ''}`}>{hero}</div>}

      {!ac && (
        <div className="absolute inset-x-4 top-1/3 mx-auto max-w-md">
          {info.error ? <Unavailable message={info.error} retry={info.retry} demo={false} />
            : lost ? <div className="glass rounded-2xl p-6"><p className="display text-3xl">Not broadcasting</p><p className="mt-2 text-sm text-mist">This aircraft is on the ground, out of receiver range or switched off. Past journeys may be in Replay.</p><Link href="/replay" className="btn mt-4">Open Replay</Link></div>
              : <div aria-busy="true"><div className="shimmer h-8 w-40" /><div className="shimmer mt-3 h-20 w-full" /></div>}
        </div>
      )}

      {ac && cinema && (
        <div className="enter pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-ink/90 to-transparent p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-8">
          <div>{hero}<p className="mt-1 text-sm text-mist">{flightNo}{route ? ` · ${route.origin.iata} → ${route.destination.iata}` : ''}</p></div>
          <div className="pointer-events-auto mt-4 flex flex-wrap gap-2" role="group" aria-label="Camera">
            {(['chase', 'wing', 'above', 'front'] as Shot[]).map(s => <button key={s} aria-pressed={shot === s} className={`btn glass capitalize ${shot === s ? 'text-amber' : ''}`} onClick={() => { setShot(s); stage.current?.setShot(s); }}>{s}</button>)}
          </div>
          <p className="mt-3 text-[10px] text-mist">3D visualisation of {sim ? 'simulated' : 'reported'} flight data, not a camera feed. {familyOf(ac.type) ? <>{familyOf(ac.type)} model by <a className="pointer-events-auto underline" href="https://github.com/amvlab/aircraft-models" target="_blank" rel="noreferrer">amvlab</a>, <a className="pointer-events-auto underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, adapted.</> : 'Generic aircraft shape.'} Lighting, clouds and terrain are illustrative; height is exaggerated.</p>
        </div>
      )}

      {ac && !cinema && (
        <div className="absolute inset-0 overflow-y-auto [scrollbar-width:none]" onScroll={e => setFaded(e.currentTarget.scrollTop > 60)}>
          {/* The first screenful is sky, aircraft and the route card; detail scrolls up from below. */}
          <div className="pointer-events-none h-[max(14rem,calc(100dvh-24.5rem))] min-[900px]:hidden" />
          <div className="relative mx-3 mb-4 space-y-3 min-[900px]:absolute min-[900px]:bottom-4 min-[900px]:right-4 min-[900px]:top-24 min-[900px]:m-0 min-[900px]:w-[420px] min-[900px]:overflow-y-auto min-[900px]:[scrollbar-width:none]">
            <section aria-label="Route" className="pass enter">
              <div className="px-6 pb-4 pt-5">
                <div className="flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium opacity-60">{route?.airline ?? d.meta.owner ?? 'Flight'}</p>
                    <p className="display text-[3.4rem] !leading-none">{flightNo}</p>
                  </div>
                  <p className="pb-1 text-right text-xs font-medium opacity-60">{d.meta.model || ac.type || ''}</p>
                </div>
                {route ? (
                  <>
                    <div className="mt-4 flex items-end justify-between">
                      <Link href={`/airports/${route.origin.iata}`} className="display text-[2.6rem] !leading-none">{route.origin.iata}</Link>
                      <Link href={`/airports/${route.destination.iata}`} className="display text-[2.6rem] !leading-none">{route.destination.iata}</Link>
                    </div>
                    <Progress fraction={prog!.fraction} />
                    {/* Each end of the trip reads downwards: time, city, gate. A dash means nobody has said; ≈ is an estimate. */}
                    <div className="mt-1 grid grid-cols-2 gap-4">
                      {[
                        { time: sched?.depActual || sched?.depScheduled ? clock((sched.depActual ?? sched.depScheduled)!, route.origin.tz) : '—', city: route.origin.city, terminal: sched?.terminal, gate: sched?.gate },
                        { time: sched?.arrExpected ? clock(sched.arrExpected, route.destination.tz) : arrival ? `≈ ${clock(arrival, route.destination.tz)}` : sched?.arrScheduled ? clock(sched.arrScheduled, route.destination.tz) : '—', city: route.destination.city, terminal: sched?.arrTerminal, gate: sched?.arrGate },
                      ].map((e, i) => (
                        <div key={i} className={i ? 'text-right' : ''}>
                          <p className="display whitespace-nowrap text-3xl"><span className="sr-only">{i ? 'Lands' : 'Departs'} </span>{e.time}</p>
                          <p className="text-sm">{e.city}</p>
                          <p className="mt-2 text-xs font-medium opacity-60">{e.terminal ? `Terminal ${e.terminal} · ` : ''}Gate</p>
                          <p className="display text-2xl">{e.gate ?? '—'}</p>
                        </div>
                      ))}
                    </div>
                  </>
                ) : <p className="mt-4 text-sm opacity-60">{d.routeSuspect ? 'The route on file does not match where this aircraft is, so it is hidden.' : 'No route is on file for this callsign.'}</p>}
              </div>
              <dl className="stub grid grid-cols-3 px-6 py-4">
                {main.map(([k, v, u]) => <div key={k}><dt className="text-[11px] font-medium opacity-60">{k}</dt><dd className="display whitespace-nowrap text-2xl">{v}<span className="ml-1 text-sm">{u}</span></dd></div>)}
              </dl>
            </section>

            <div className="grid grid-cols-2 gap-3">
              {stats.map(([k, v, u]) => <div key={k} className="glass rounded-2xl p-5"><p className="text-xs text-mist">{k}</p><p className="display mt-1 text-3xl">{v}<span className="ml-1 text-sm font-medium text-mist">{u}</span></p></div>)}
            </div>
            <button className="btn btn-amber !min-h-14 w-full !text-base" onClick={() => setCinema(true)}>Enter Flight Cinema</button>

            {route && !sim && (() => {
              const date = new Intl.DateTimeFormat('en-CA', { timeZone: route.origin.tz }).format(sched?.depActual ?? sched?.depScheduled ?? Date.now());
              const saved = prefs.trips.some(t => t.date === date && t.flight === flightNo && t.from.iata === route.origin.iata);
              return <button className="btn !min-h-14 w-full !text-base" disabled={saved} onClick={() => addTrip({ date, flight: flightNo, from: stop(route.origin), to: stop(route.destination), aircraft: d.meta.model || ac.type || '', seat: '', hex })}>{saved ? '✓ In your Passport' : 'I’m on this flight · add to Passport'}</button>;
            })()}

            <section aria-label="Aircraft" className="glass rounded-2xl p-6">
              {!sim && <Photo hex={hex} />}
              <p className="eyebrow mb-3">{route?.airline ?? d.meta.owner ?? 'Aircraft'} · {flightNo}</p>
              <dl className="space-y-2 text-sm">
                {[['Status', flightPhase], ['Aircraft', d.meta.model || ac.desc || ac.type || 'Not reported'], ['Registration', d.meta.reg || ac.reg || 'Not reported'], ['ICAO address', hex.toUpperCase()], ['Callsign', ac.callsign || '—'], ...(prog ? [['Flown', distance(prog.done, prefs.units)], ['To go', distance(prog.left, prefs.units)]] : []), ['Position report', now ? `${Math.max(0, Math.round((now - ac.seen) / 1000))}s ago` : '—']].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4"><dt className="text-mist">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
                ))}
              </dl>
              {route && <p className="mt-3 text-[11px] text-mist">{sched?.arrExpected ? 'Times from the airline timetable feed.' : '≈ marks an arrival time estimated from distance and ground speed.'} Route is the one on file for this callsign.</p>}
              <div className="mt-5 flex gap-2">
                <FollowButton hex={hex} callsign={ac.callsign} reg={ac.reg} className="flex-1" />
                <Link href={`/?flight=${hex}`} className="btn flex-1">Show on globe</Link>
              </div>
              <div className="mt-3"><SourceBadge demo={sim} source={d.source} error={info.error} /></div>

            <h2 className="eyebrow mt-7">Journeys</h2>
            {sim ? <Link href="/replay/sim" className="row text-sm">Replay the simulated journey →</Link> : (
              <>
                {prefs.recordings[hex]?.points.length > 1 && <Link href={`/replay/rec-${hex}`} className="row text-sm">Replay what this device has seen →</Link>}
                <Link href={`/replay/os-${hex}-0`} className="row text-sm">Replay the current track (OpenSky) →</Link>
                {past.data?.flights.slice(0, 6).map(f => (
                  <Link key={f.start} href={`/replay/os-${hex}-${f.start + 60}`} className="row justify-between text-sm">
                    <span>{f.from ?? '????'} → {f.to ?? '????'} <span className="text-mist">{f.callsign}</span></span><span className="text-mist">{new Date(f.start * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                  </Link>
                ))}
                {past.data && !past.data.configured && <p className="mt-2 text-xs text-mist">Add OpenSky credentials to list completed flights.</p>}
                {past.data?.error && <p className="mt-2 text-xs text-mist">{past.data.error}</p>}
              </>
            )}
            </section>
          </div>
        </div>
      )}
    </main>
  );
}
