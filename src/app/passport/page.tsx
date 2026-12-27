'use client';
import { useEffect, useRef, useState } from 'react';
import Shell from '@/components/Shell';
import { api } from '@/lib/client/hooks';
import { addTrip, stop, update, useStore, type Trip } from '@/lib/client/store';
import { Globe } from '@/lib/client/globe';
import { distanceKm } from '@/lib/geo';
import { distance } from '@/lib/format';
import type { Airport } from '@/lib/types';
import Link from 'next/link';

function RouteGlobe({ trips }: { trips: Trip[] }) {
  const holder = useRef<HTMLDivElement>(null);
  const globe = useRef<Globe | null>(null);
  useEffect(() => {
    try { globe.current = new Globe(holder.current!); } catch { return; }
    return () => { globe.current?.destroy(); globe.current = null; };
  }, []);
  useEffect(() => {
    globe.current?.setArcs(trips.map(t => [t.from, t.to]));
    if (trips[0]) globe.current?.flyTo(trips[0].from, 3);
  }, [trips]);
  return <div ref={holder} className="h-80 w-full md:h-[28rem]" />;
}

export default function Page() {
  const { trips, units } = useStore();
  const empty = { date: '', from: '', to: '', flight: '', aircraft: '', seat: '' };
  const [form, setForm] = useState(empty);
  const [message, setMessage] = useState('');
  const km = trips.reduce((s, t) => s + distanceKm(t.from, t.to), 0);
  const places = new Set(trips.flatMap(t => [t.from.iata, t.to.iata]));
  const countries = new Set(trips.flatMap(t => [t.from.country, t.to.country]));
  const stats = [['Flights', String(trips.length)], ['Distance', distance(km, units)], ['Est. in the air', `${Math.round(km / 800 + trips.length * .4)}h`], ['Airports', String(places.size)], ['Countries', String(countries.size)]];

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const codes = [form.from, form.to].map(c => c.trim().toUpperCase());
    try {
      const found = await api<Airport[]>(`/api/airports?codes=${codes.map(encodeURIComponent).join(',')}`);
      const [from, to] = codes.map(c => found.find(a => a.iata === c || a.icao === c));
      if (!from || !to || from.iata === to.iata) return setMessage('Enter two different airport codes, such as KUL and LHR.');
      addTrip({ date: form.date, from: stop(from), to: stop(to), flight: form.flight.trim().toUpperCase(), aircraft: form.aircraft.trim(), seat: form.seat.trim().toUpperCase() });
      setForm(empty); setMessage(`Added ${from.city} to ${to.city}.`);
    } catch (err) { setMessage((err as Error).message); }
  };
  const backup = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(trips)], { type: 'application/json' }));
    a.download = 'velora-passport.json'; a.click(); URL.revokeObjectURL(a.href);
  };
  const restore = async (file?: File) => {
    try {
      const rows = JSON.parse(await file!.text()) as Trip[];
      const good = rows.filter(t => t.date && Number.isFinite(t.from?.lat) && Number.isFinite(t.to?.lat));
      good.forEach(t => addTrip(t));
      setMessage(`Restored from backup.`);
    } catch { setMessage('That file is not a VÉLORA backup.'); }
  };
  const field = (key: keyof typeof empty, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="text-xs text-mist">{label}
      <input className="field glass mt-1 !min-h-12 min-w-0" value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} {...props} />
    </label>
  );

  return (
    <Shell eyebrow="Your journeys" title="Passport">
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map(([k, v], i) => <div key={k} className={`glass rounded-3xl p-4 ${i === 0 ? 'col-span-2 sm:col-span-1' : ''}`}><dt className="eyebrow">{k}</dt><dd className="display mt-1 text-3xl">{v}</dd></div>)}
      </dl>
      <RouteGlobe trips={trips} />

      <form onSubmit={save} className="glass mt-6 rounded-[30px] p-5">
        <h2 className="display mb-3 text-2xl">Add a flight</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {field('from', 'From', { placeholder: 'KUL', required: true, maxLength: 4, autoCapitalize: 'characters' })}
          {field('to', 'To', { placeholder: 'LHR', required: true, maxLength: 4, autoCapitalize: 'characters' })}
          <div className="col-span-2 grid md:col-span-1">{field('date', 'Date', { type: 'date', required: true })}</div>
          {field('flight', 'Flight number', { placeholder: 'MH4' })}
          {field('aircraft', 'Aircraft', { placeholder: 'A350' })}
          {field('seat', 'Seat', { placeholder: '32A' })}
        </div>
        <button className="btn btn-amber mt-4 w-full">Add to Passport</button>
        <p role="status" className="mt-2 text-xs text-mist">{message}</p>
      </form>

      <div className="mt-6">
        {trips.map(t => (
          <div key={t.id} className="row justify-between">
            <div>
              <p className="display text-3xl">{t.from.iata} <span className="text-amber">→</span> {t.to.iata}</p>
              <p className="text-xs text-mist">{[new Date(`${t.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), t.flight, t.aircraft, t.seat && `Seat ${t.seat}`, distance(distanceKm(t.from, t.to), units)].filter(Boolean).join(' · ')}</p>
              {t.hex && <Link href={`/flight/${t.hex}`} className="text-xs text-sky underline">Track this aircraft and its journeys</Link>}
            </div>
            <button aria-label={`Remove ${t.from.iata} to ${t.to.iata}`} className="btn !min-h-9 !px-3" onClick={() => confirm('Remove this flight?') && update(s => ({ trips: s.trips.filter(x => x.id !== t.id) }))}>✕</button>
          </div>
        ))}
        {!trips.length && <p className="text-mist">No flights yet. Add one above, or tap “I’m on this flight” while tracking it.</p>}
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <button className="btn" onClick={backup} disabled={!trips.length}>Save a backup</button>
        <label className="btn cursor-pointer">Restore backup<input type="file" accept="application/json,.json" className="sr-only" onChange={e => restore(e.target.files?.[0])} /></label>
      </div>
      <p className="mt-3 text-xs text-mist">Your Passport is stored only on this device.</p>
    </Shell>
  );
}
