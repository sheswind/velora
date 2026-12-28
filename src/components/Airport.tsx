'use client';
import Link from 'next/link';
import { useState } from 'react';
import Shell from './Shell';
import { SourceBadge, Unavailable } from './ui';
import { api, useNow, usePoll } from '@/lib/client/hooks';
import { update, useStore } from '@/lib/client/store';
import type { AirportBoard, BoardRow } from '@/lib/types';
import { bearing, distanceKm, rad } from '@/lib/geo';
import { altitude, clock } from '@/lib/format';

function Board({ rows, tz, arrivals, scheduled }: { rows: BoardRow[]; tz: string; arrivals: boolean; scheduled: boolean }) {
  if (!rows.length) return <p className="py-8 text-sm text-mist">{scheduled ? 'No movements in this window.' : `No aircraft with a known route ${arrivals ? 'inbound' : 'outbound'} within 150 nm right now.`}</p>;
  return (
    <ul>
      {rows.map((r, i) => {
        const body = <>
          <span className="display w-16 shrink-0 text-2xl text-amber">{r.time ? <span className="flap" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>{clock(r.revised ?? r.time, tz)}</span> : '—'}</span>
          <span className="min-w-0 flex-1"><span className="display block truncate text-2xl">{r.place}</span><span className="block truncate text-[11px] text-mist">{[r.flight, r.airline, r.aircraft, r.terminal && `T${r.terminal}`, r.gate && `Gate ${r.gate}`].filter(Boolean).join(' · ')}</span></span>
          <span className={`shrink-0 text-right text-[11px] font-bold uppercase tracking-wider ${/approach|boarding/i.test(r.status) ? 'text-amber' : /cancel|delay|divert/i.test(r.status) ? 'text-red-300' : 'text-emerald-300'}`}>{r.status}</span>
        </>;
        return <li key={r.flight + i}>{r.hex ? <Link href={`/flight/${r.hex}`} className="row">{body}</Link> : <div className="row">{body}</div>}</li>;
      })}
    </ul>
  );
}

export default function AirportPage({ code }: { code: string }) {
  const prefs = useStore();
  const now = useNow(10000);
  const [tab, setTab] = useState<'arrivals' | 'departures' | 'movements'>('arrivals');
  const board = usePoll<AirportBoard>(code, s => api(`/api/airports/${code}`, s), 30000);
  const d = board.data;
  if (!d) return <Shell eyebrow="Airport" title={code.toUpperCase()}>{board.error ? <Unavailable message={board.error} retry={board.retry} demo={false} /> : <div className="space-y-3" aria-busy="true">{[0, 1, 2, 3].map(i => <div key={i} className="shimmer h-14" />)}</div>}</Shell>;
  const a = d.airport, m = d.metar, saved = prefs.airports.includes(a.iata);
  return (
    <Shell eyebrow={`${a.iata} · ${a.icao} · ${a.city}, ${a.country}`} title={a.name}>
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="glass rounded-2xl p-5"><p className="eyebrow">Local time</p><p className="display text-5xl">{now ? clock(now, a.tz) : '—'}</p><p className="text-xs text-mist">{a.tz.replace('_', ' ')}</p></div>
        <div className="glass rounded-2xl p-5 sm:col-span-2">
          <p className="eyebrow">Weather · METAR {m?.category && <span className="text-amber">· {m.category}</span>}</p>
          {m ? <><p className="display text-4xl">{m.tempC != null ? `${Math.round(m.tempC)}°C` : '—'} <span className="text-2xl text-mist">wind {typeof m.windDir === 'number' ? `${m.windDir}°` : m.windDir ?? '—'} at {m.windKt ?? '—'} kt · vis {m.visibility ?? '—'} sm</span></p><p className="mt-1 break-words font-mono text-[11px] text-mist">{m.raw}</p></>
            : <p className="mt-2 text-sm text-mist">No report available for this station right now.</p>}
        </div>
      </div>
      <p className="mb-4 text-xs text-mist">{a.lat.toFixed(4)}°, {a.lon.toFixed(4)}° · elevation {altitude(a.elevation, prefs.units).join(' ')}</p>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(['arrivals', 'departures', 'movements'] as const).map(t => <button key={t} aria-pressed={tab === t} className={`btn capitalize ${tab === t ? 'btn-amber' : ''}`} onClick={() => setTab(t)}>{t}</button>)}
        <button className="btn" aria-pressed={saved} onClick={() => update(s => ({ airports: saved ? s.airports.filter(x => x !== a.iata) : [a.iata, ...s.airports] }))}>{saved ? '★ Saved' : '☆ Save'}</button>
      </div>
      <SourceBadge source={d.source} error={board.error} />
      {tab !== 'movements' && d.mode === 'observed' && <p className="mt-3 text-xs text-mist">This is not a timetable. It lists aircraft actually seen nearby whose filed route uses this airport; arrival times are estimates. Add an AeroDataBox key for schedules, gates and delays.</p>}
      {tab !== 'movements' ? <Board key={tab} rows={d[tab]} tz={a.tz} arrivals={tab === 'arrivals'} scheduled={d.mode === 'scheduled'} /> : (
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          <svg viewBox="-110 -110 220 220" className="glass w-full rounded-full" role="img" aria-label={`${d.movements.length} aircraft within 60 nautical miles`}>
            {[35, 70, 105].map(r => <circle key={r} r={r} fill="none" stroke="rgb(125 187 255 / .16)" />)}
            <path d="M0-105V105M-105 0H105" stroke="rgb(125 187 255 / .1)" />
            <text y="-96" textAnchor="middle" fill="#9aa8c7" fontSize="8">N</text>
            <circle r="3" fill="#ffb765" />
            {d.movements.map(x => {
              const r = (distanceKm(a, x) / 111) * 105, b = rad(bearing(a, x));
              return <path key={x.hex} d="M0-4L2.6 3L0 1.4L-2.6 3Z" fill={x.ground ? '#5c6b8c' : '#cfe4ff'} transform={`translate(${Math.sin(b) * r} ${-Math.cos(b) * r}) rotate(${x.track ?? 0})`} />;
            })}
          </svg>
          <div>{d.movements.slice(0, 14).map(x => <Link key={x.hex} href={`/flight/${x.hex}`} className="row justify-between text-sm"><b>{x.callsign || x.reg || x.hex}</b><span className="text-mist">{x.ground ? 'On ground' : altitude(x.alt, prefs.units).join(' ')}</span></Link>)}
            {!d.movements.length && <p className="text-sm text-mist">No aircraft reported nearby.</p>}</div>
        </div>
      )}
    </Shell>
  );
}
