'use client';
import Shell from '@/components/Shell';
import { api, usePoll } from '@/lib/client/hooks';
import { update, useStore } from '@/lib/client/store';

function Toggle({ label, hint, on, set }: { label: string; hint: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => set(!on)} className="row w-full justify-between text-left">
      <span><b className="text-sm">{label}</b><span className="block text-xs text-mist">{hint}</span></span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-amber' : 'bg-white/15'}`}><span className={`absolute top-1 size-5 rounded-full bg-ivory transition-all ${on ? 'left-6' : 'left-1'}`} /></span>
    </button>
  );
}
export default function Page() {
  const s = useStore();
  const h = usePoll<{ opensky: boolean; schedules: boolean }>('h', sig => api('/api/health', sig), 0);
  return (
    <Shell eyebrow="Preferences" title="Profile">
      <div className="max-w-2xl">
        <Toggle label="Metric units" hint="Metres, km/h and kilometres" on={s.units === 'metric'} set={v => update(() => ({ units: v ? 'metric' : 'aviation' }))} />
        <Toggle label="Cinematic motion" hint="Camera drift, sway and globe rotation" on={s.motion} set={v => update(() => ({ motion: v }))} />
        <Toggle label="Real sunlight on flight view" hint="Off keeps the cinematic dusk; on lights the Earth for the actual time" on={s.realSun} set={v => update(() => ({ realSun: v }))} />
        <Toggle label="Country borders" hint="Fine outlines on the globe" on={s.borders} set={v => update(() => ({ borders: v }))} />
        <Toggle label="Simulation mode" hint="Invented demo traffic, clearly labelled, never mixed with live data" on={s.demo} set={v => update(() => ({ demo: v }))} />
        <h2 className="eyebrow mt-10">Data connections</h2>
        {[['Community ADS-B (adsb.lol, airplanes.live)', 'No key needed'], ['OpenSky Network', h.data?.opensky ? 'Connected key' : 'No key set'], ['AeroDataBox schedules', h.data?.schedules ? 'Connected key' : 'No key set'], ['Routes and airframes (adsbdb)', 'No key needed'], ['Weather (aviationweather.gov)', 'No key needed']].map(([k, v]) => <div key={k} className="row justify-between text-sm"><span>{k}</span><span className="text-mist">{v}</span></div>)}
        <p className="mt-4 text-xs text-mist">Live data © adsb.lol contributors (ODbL), airplanes.live and OpenSky Network. Airports from OurAirports. Earth imagery from NASA. Provider terms for some sources allow non-commercial use only. Not for navigation or operational decisions.</p>
        <p className="mt-2 text-xs text-mist">A320, A350, A380, B737 and B787 models © 2026 <a className="underline" href="https://github.com/amvlab/aircraft-models">amvlab</a>, <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>; rescaled and refinished.</p>
        <button className="btn mt-8" onClick={() => confirm('Remove your Passport, followed flights, saved airports and recordings from this device?') && update(() => ({ following: [], airports: [], recordings: {}, trips: [] }))}>Clear my data</button>
      </div>
    </Shell>
  );
}
