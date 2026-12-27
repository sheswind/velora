'use client';
import Link from 'next/link';
import Shell from '@/components/Shell';
import { useStore } from '@/lib/client/store';
export default function Page() {
  const list = Object.entries(useStore().recordings).filter(([, r]) => r.points.length > 1);
  return (
    <Shell eyebrow="Journey replay" title="Fly it again">
      {list.map(([hex, r]) => (
        <Link key={hex} href={`/replay/rec-${hex}`} className="row justify-between">
          <span><span className="display text-3xl">{r.callsign || hex.toUpperCase()}</span><span className="block text-xs text-mist">{r.from ?? '····'} → {r.to ?? '····'} · recorded on this device</span></span>
          <span className="text-mist">{new Date(r.points[0].t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} →</span>
        </Link>
      ))}
      {!list.length && <p className="text-mist">Open any live flight and VÉLORA records what it sees. With OpenSky credentials, a flight page also lists that aircraft&apos;s completed flights.</p>}
      <Link href="/replay/sim" className="btn mt-6">Watch a simulated demo journey</Link>
    </Shell>
  );
}
