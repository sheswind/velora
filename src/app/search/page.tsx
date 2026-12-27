'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';
import { api, usePoll } from '@/lib/client/hooks';
import { useStore } from '@/lib/client/store';
import { simFleet } from '@/lib/client/sim';
import type { Aircraft, Airport } from '@/lib/types';
import type { Airline } from '@/lib/airlines';
import { altitude } from '@/lib/format';

type Result = { airports: Airport[]; airlines: Airline[]; flights: (Aircraft & { match: string })[]; degraded: boolean };
export default function Page() {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const { demo, units } = useStore();
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t); }, [text]);
  const res = usePoll<Result>(q.length >= 2 ? `${demo}:${q}` : null, async s => {
    if (demo) return { airports: await api<Airport[]>(`/api/airports?q=${encodeURIComponent(q)}`, s), airlines: [], degraded: false, flights: simFleet().filter(a => a.callsign.includes(q.toUpperCase())).slice(0, 30).map(a => ({ ...a, match: 'Simulated' })) };
    return api(`/api/search?q=${encodeURIComponent(q)}`, s);
  }, 0);
  const d = res.data;
  return (
    <Shell eyebrow="Flight intelligence" title="Find anything">
      <label className="sr-only" htmlFor="q">Search flights, airlines, registrations, aircraft types or airports</label>
      <input id="q" type="search" autoComplete="off" className="field glass" placeholder="BA11 · 9M-MAB · A388 · Kuala Lumpur" value={text} onChange={e => setText(e.target.value)} />
      {q.length < 2 && (
        <div className="mt-6 flex flex-wrap gap-2">{['A388', 'B789', 'Emirates', 'MH1', 'London'].map(s => <button key={s} className="btn" onClick={() => setText(s)}>{s}</button>)}</div>
      )}
      <div aria-live="polite">
        {res.loading && q.length >= 2 && <div className="mt-6 space-y-3">{[0, 1, 2].map(i => <div key={i} className="shimmer h-14" />)}</div>}
        {res.error && <p className="mt-6 text-amber">{res.error}</p>}
        {d?.degraded && <p className="mt-4 text-xs text-amber">Some live sources did not answer, so results may be incomplete.</p>}
        {d && !d.flights.length && !d.airports.length && !d.airlines.length && <p className="mt-8 text-mist">Nothing matched. Live search only finds aircraft that are broadcasting right now.</p>}
        <div className="mt-6 grid gap-10 lg:grid-cols-2">
          {!!d?.flights.length && (
            <section className="enter"><h2 className="eyebrow">In the air now · {d.flights.length}</h2>
              {d.flights.map(a => (
                <Link key={a.hex} href={`/flight/${a.hex}`} className="row justify-between">
                  <span><span className="display text-2xl">{a.callsign || a.reg || a.hex}</span><span className="block text-xs text-mist">{[a.reg, a.desc || a.type].filter(Boolean).join(' · ')}</span></span>
                  <span className="text-right text-xs text-mist">{a.ground ? 'On ground' : altitude(a.alt, units).join(' ')}<span className="block text-sky">{a.match}</span></span>
                </Link>
              ))}
            </section>
          )}
          <div className="space-y-8">
            {!!d?.airports.length && (
              <section className="enter"><h2 className="eyebrow">Airports</h2>
                {d.airports.map(a => <Link key={a.icao} href={`/airports/${a.iata}`} className="row"><span className="display w-16 text-3xl text-amber">{a.iata}</span><span className="text-sm">{a.name}<span className="block text-xs text-mist">{a.city}, {a.country}</span></span></Link>)}
              </section>
            )}
            {!!d?.airlines.length && (
              <section className="enter"><h2 className="eyebrow">Airlines</h2>
                {d.airlines.map(a => <button key={a.icao} className="row w-full text-left" onClick={() => setText(a.icao)}><span className="display w-16 text-2xl text-sky">{a.icao}</span><span className="text-sm">{a.name}<span className="block text-xs text-mist">Show flights in the air</span></span></button>)}
              </section>
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}
