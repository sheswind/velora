'use client';
import Link from 'next/link';
import Shell from '@/components/Shell';
import { FollowButton, Progress } from '@/components/ui';
import { api, usePoll } from '@/lib/client/hooks';
import { useStore, type Followed } from '@/lib/client/store';
import { simFlight } from '@/lib/client/sim';
import type { FlightInfo } from '@/lib/types';
import { phase, progress } from '@/lib/geo';
import { altitude, duration } from '@/lib/format';

function Card({ f }: { f: Followed }) {
  const { units } = useStore();
  const { data, error } = usePoll<FlightInfo>(f.hex, async s => f.hex.startsWith('sim') ? simFlight(f.hex) : api(`/api/flight/${f.hex}`, s), 20000);
  const a = data?.aircraft, r = data?.route, p = a && r ? progress(a, r) : null;
  return (
    <article className="glass enter rounded-[28px] p-5">
      <Link href={`/flight/${f.hex}`} className="block">
        <p className="eyebrow">{f.hex.startsWith('sim') ? 'Simulated' : r?.airline ?? f.reg ?? 'Aircraft'}</p>
        <p className="display text-4xl">{r?.flightNumber ?? (f.callsign || f.hex.toUpperCase())}</p>
        {r && <p className="display mt-2 text-2xl">{r.origin.city} <span className="text-amber">→</span> {r.destination.city}</p>}
        <p className="mb-2 mt-1 text-sm text-mist">{error && !data ? 'Status unavailable' : !data ? 'Checking…' : !a ? 'Not broadcasting' : `${phase(a, r)} · ${altitude(a.alt, units).join(' ')}${p?.etaMs ? ` · ${duration(p.etaMs - Date.now())} to go` : ''}`}</p>
        {p && <Progress fraction={p.fraction} from={r!.origin.iata} to={r!.destination.iata} />}
      </Link>
      <FollowButton hex={f.hex} callsign={f.callsign} reg={f.reg} className="mt-3" />
    </article>
  );
}
export default function Page() {
  const { following } = useStore();
  return (
    <Shell eyebrow="Your sky" title="Following">
      {following.length ? <div className="grid gap-4 lg:grid-cols-2">{following.map(f => <Card key={f.hex} f={f} />)}</div>
        : <div><p className="max-w-md text-mist">Follow a flight and it stays here with live status. Aircraft are followed by their airframe, so you keep them across legs.</p><Link href="/search" className="btn btn-amber mt-5">Find a flight</Link></div>}
      <Link href="/passport" className="row mt-10 justify-between"><span className="display text-3xl">My Passport</span><span className="text-amber">→</span></Link>
      <Link href="/replay" className="row justify-between"><span className="display text-3xl">Journey Replay</span><span className="text-amber">→</span></Link>
    </Shell>
  );
}
