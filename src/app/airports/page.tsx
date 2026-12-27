'use client';
import Link from 'next/link';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { api, useNow, usePoll } from '@/lib/client/hooks';
import { useStore } from '@/lib/client/store';
import type { Airport } from '@/lib/types';
import { clock } from '@/lib/format';

export default function Page() {
  const [q, setQ] = useState('');
  const { airports } = useStore();
  const now = useNow(20000);
  const found = usePoll<Airport[]>(q.length > 1 ? `q=${encodeURIComponent(q)}` : `codes=${airports.join(',')}`, s => api(`/api/airports?${q.length > 1 ? `q=${encodeURIComponent(q)}` : `codes=${airports.join(',')}`}`, s), 0);
  return (
    <Shell eyebrow="Terminals of the world" title="Airports">
      <label className="sr-only" htmlFor="a">Search airports</label>
      <input id="a" type="search" className="field glass mb-6" placeholder="City, name, IATA or ICAO" value={q} onChange={e => setQ(e.target.value)} />
      {found.data?.map(a => (
        <Link key={a.icao} href={`/airports/${a.iata}`} className="row">
          <span className="display w-24 shrink-0 text-5xl text-amber">{a.iata}</span>
          <span className="flex-1"><b className="text-sm">{a.city || a.name}</b><span className="block text-xs text-mist">{a.name}</span></span>
          <span className="display text-3xl">{now ? clock(now, a.tz) : ''}</span>
        </Link>
      ))}
      {found.data && !found.data.length && <p className="text-mist">No airport matched.</p>}
    </Shell>
  );
}
