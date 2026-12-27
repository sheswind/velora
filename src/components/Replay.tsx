'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Globe } from '@/lib/client/globe';
import { api, usePoll } from '@/lib/client/hooks';
import { recordingJourney, useStore } from '@/lib/client/store';
import { simJourney } from '@/lib/client/sim';
import type { Journey, TrackPoint } from '@/lib/types';
import { bearing, distanceKm, interpolate } from '@/lib/geo';
import { altitude, distance, duration, speed } from '@/lib/format';
import { SourceBadge, Unavailable } from './ui';

function sample(p: TrackPoint[], t: number) {
  let i = 1;
  while (i < p.length - 1 && p[i].t < t) i++;
  const a = p[i - 1], b = p[i], f = Math.min(1, Math.max(0, (t - a.t) / Math.max(1, b.t - a.t)));
  const mix = (x: number | null, y: number | null) => x == null || y == null ? x ?? y : x + (y - x) * f;
  const pos = interpolate(a, b, f);
  return { ...pos, i, alt: mix(a.alt, b.alt), gs: mix(a.gs, b.gs), track: bearing(a, b), ground: f < .5 ? a.ground : b.ground, vr: ((b.alt ?? 0) - (a.alt ?? 0)) / Math.max(1 / 60, (b.t - a.t) / 60000) };
}
function phases(p: TrackPoint[]) {
  const out: { name: string; t: number }[] = [];
  const max = Math.max(...p.map(x => x.alt ?? 0));
  const add = (name: string, q?: TrackPoint) => q && !out.some(o => o.name === name) && out.push({ name, t: q.t });
  add(p[0].ground ? 'Departure' : 'First contact', p[0]);
  const up = p.find(x => !x.ground && (x.alt ?? 0) > 500);
  if (p[0].ground) add('Take-off', up);
  const top = p.find(x => (x.alt ?? 0) >= max - 500);
  if (max > 10000 && p.indexOf(top!) > 0) add('Cruise', top);
  const lastTop = [...p].reverse().find(x => (x.alt ?? 0) >= max - 500);
  const after = p.slice(p.indexOf(lastTop!));
  if (max > 10000) add('Descent', after.find(x => (x.alt ?? 0) < max - 2000));
  const landed = after.find(x => x.ground);
  add(landed ? 'Landed' : 'Last contact', landed ?? p.at(-1));
  return out;
}

export default function Replay({ id }: { id: string }) {
  const prefs = useStore();
  const [, kind, hex, time] = id.match(/^(rec|os)-([0-9a-f]{6})(?:-(\d+))?$/) ?? [];
  const remote = usePoll<Journey>(kind === 'os' ? id : null, s => api(`/api/track/${hex}?time=${time}`, s), 0);
  const sim = useMemo(() => id === 'sim' ? simJourney() : null, [id]);
  const rec = kind === 'rec' ? recordingJourney(hex, prefs) : null;
  const journey = sim ?? remote.data ?? rec;
  const holder = useRef<HTMLDivElement>(null);
  const globe = useRef<Globe | null>(null);
  const [f, setF] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [rate, setRate] = useState(1);
  const p = journey?.points;
  const t0 = p?.[0].t ?? 0, span = p ? p.at(-1)!.t - t0 : 1;
  const now = p ? sample(p, t0 + f * span) : null;

  useEffect(() => {
    try { globe.current = new Globe(holder.current!); } catch { return; }
    globe.current.setOffset(innerWidth < 768 ? .17 : 0);
    return () => { globe.current?.destroy(); globe.current = null; };
  }, []);
  const count = p?.length;
  useEffect(() => {
    if (p) globe.current?.setRoute(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journey?.id, count]);
  useEffect(() => {
    if (!now || !journey || !globe.current) return;
    globe.current.motion = prefs.motion;
    globe.current.setFleet([{ hex: journey.hex, callsign: journey.callsign, lat: now.lat, lon: now.lon, alt: now.alt, gs: null, track: now.track, vr: 0, ground: now.ground, seen: Date.now() }]);
    globe.current.select(journey.hex);
    globe.current.flyTo(now, 1.9);
  }, [now?.lat, now?.lon, journey?.id, prefs.motion]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing || !p) return;
    let raf = 0, last = performance.now();
    const step = (t: number) => {
      const dt = t - last; last = t;
      setF(v => Math.min(1, v + (dt / 45000) * rate)); // whole journey in 45 s at 1×
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, rate, !!p]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (f >= 1) setPlaying(false); }, [f]);

  const chart = useMemo(() => {
    if (!p) return null;
    const line = (key: 'alt' | 'gs') => {
      const max = Math.max(1, ...p.map(x => x[key] ?? 0));
      return p.map((x, i) => `${i ? 'L' : 'M'}${(((x.t - t0) / span) * 1000).toFixed(1)},${(78 - ((x[key] ?? 0) / max) * 70).toFixed(1)}`).join('');
    };
    return { alt: line('alt'), gs: line('gs') };
  }, [p, t0, span]);
  const km = useMemo(() => p?.reduce((s, x, i) => s + (i ? distanceKm(p[i - 1], x) : 0), 0) ?? 0, [p]);
  const marks = useMemo(() => p ? phases(p) : [], [p]);
  const current = [...marks].reverse().find(m => m.t <= t0 + f * span + 1);

  return (
    <main className="fixed inset-0 overflow-hidden">
      <div ref={holder} className="absolute inset-0" />
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-gradient-to-b from-ink/85 to-transparent p-3 pt-[max(.75rem,env(safe-area-inset-top))]">
        <Link href="/replay" className="btn glass pointer-events-auto">← Journeys</Link>
        <div className="text-right"><p className="eyebrow">Journey replay</p><h1 className="display text-3xl">{journey ? journey.callsign || journey.hex.toUpperCase() : '—'}</h1>{journey && <p className="text-xs text-mist">{journey.from ?? '····'} → {journey.to ?? '····'}</p>}</div>
      </header>

      {!journey && (
        <div className="absolute inset-x-4 top-1/3 mx-auto max-w-md">
          {remote.error ? <Unavailable message={remote.error} retry={remote.retry} demo={false} />
            : kind === 'os' ? <div className="shimmer h-24" aria-busy="true" />
              : <div className="glass rounded-3xl p-6"><p className="display text-3xl">Nothing recorded</p><p className="mt-2 text-sm text-mist">This journey is not on this device.</p></div>}
        </div>
      )}

      {journey && now && chart && (
        <section aria-label="Playback" className="glass enter absolute inset-x-2 bottom-2 mx-auto max-w-4xl rounded-[30px] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-end justify-between gap-3">
            <div><p className="eyebrow !text-amber">{current?.name}</p><p className="display text-5xl">{duration(f * span)}</p><p className="text-xs text-mist">of {duration(span)} · {distance(km, prefs.units)}</p></div>
            <dl className="flex gap-5 text-right">
              <div><dt className="eyebrow">Altitude</dt><dd className="display text-2xl">{altitude(now.alt, prefs.units).join(' ')}</dd></div>
              <div><dt className="eyebrow !text-sky">Speed</dt><dd className="display text-2xl">{speed(now.gs, prefs.units).join(' ')}</dd></div>
            </dl>
          </div>
          <div className="relative mt-3 h-20">
            <svg viewBox="0 0 1000 80" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
              <path d={`${chart.alt}L1000,80L0,80Z`} fill="rgb(255 183 101 / .14)" />
              <path d={chart.alt} fill="none" stroke="#ffb765" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
              <path d={chart.gs} fill="none" stroke="#7dbbff" strokeWidth="1.4" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
              <line x1={f * 1000} x2={f * 1000} y1="0" y2="80" stroke="#eef1f8" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </svg>
            <input type="range" aria-label="Scrub through the journey" min={0} max={1000} value={Math.round(f * 1000)} onChange={e => { setPlaying(false); setF(+e.target.value / 1000); }} className="absolute inset-0 size-full cursor-ew-resize opacity-0 focus-visible:opacity-40" />
          </div>
          <div className="mt-3 flex items-center gap-2 overflow-x-auto [scrollbar-width:none]">
            <button className="btn btn-amber shrink-0" onClick={() => { if (f >= 1) setF(0); setPlaying(v => !v); }}>{playing ? 'Pause' : f >= 1 ? 'Replay' : 'Play'}</button>
            <button className="btn shrink-0" aria-label="Playback speed" onClick={() => setRate(r => r >= 4 ? .5 : r * 2)}>{rate}×</button>
            {marks.map(m => <button key={m.name} className={`btn shrink-0 ${current?.name === m.name ? 'text-amber' : ''}`} onClick={() => setF((m.t - t0) / span)}>{m.name}</button>)}
          </div>
          <div className="mt-3"><SourceBadge demo={id === 'sim'} source={journey.source} /></div>
        </section>
      )}
    </main>
  );
}
