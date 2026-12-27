'use client';
import { toggleFollow, update, useStore } from '@/lib/client/store';

export const Plane = ({ className = '' }: { className?: string }) => (
  <svg viewBox="-1.1 -1.1 2.2 2.2" className={className} fill="currentColor" aria-hidden>
    <path d="M0-1L.12-.7V-.22L1 .2V.38L.12.18L.1.66L.42.88V1L0 .9L-.42 1V.88L-.1.66L-.12.18L-1 .38V.2L-.12-.22V-.7Z" />
  </svg>
);
export function SourceBadge({ demo, source, error, note }: { demo?: boolean; source?: string; error?: string; note?: string }) {
  const [dot, text] = demo ? ['bg-amber', 'Simulated data'] : error ? ['bg-red-400', source ? 'Signal lost · showing last data' : 'No live signal'] : source ? ['bg-emerald-400', `Live · ${source}`] : ['bg-mist animate-pulse', 'Acquiring signal'];
  return (
    <span role="status" className={`glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold ${demo ? 'text-amber' : 'text-mist'}`}>
      <i className={`size-1.5 rounded-full ${dot}`} />{text}{note ? ` · ${note}` : ''}
    </span>
  );
}
export function Unavailable({ message, retry, demo = true }: { message: string; retry?: () => void; demo?: boolean }) {
  return (
    <div className="glass enter rounded-3xl p-6" role="alert">
      <p className="display text-3xl">No signal</p>
      <p className="mt-2 text-sm text-mist">{message} VÉLORA never fills the gap with invented positions.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {retry && <button className="btn btn-amber" onClick={retry}>Try again</button>}
        {demo && <button className="btn" onClick={() => update(() => ({ demo: true }))}>View labelled simulation</button>}
      </div>
    </div>
  );
}
export function FollowButton({ hex, callsign, reg, className = '' }: { hex: string; callsign: string; reg?: string; className?: string }) {
  const on = useStore().following.some(f => f.hex === hex);
  return <button className={`btn ${on ? 'text-amber' : ''} ${className}`} aria-pressed={on} onClick={() => toggleFollow(hex, callsign, reg)}>{on ? '★ Following' : '☆ Follow'}</button>;
}
export function Progress({ fraction, from, to }: { fraction: number; from?: string; to?: string }) {
  const pct = Math.round(fraction * 1000) / 10;
  return (
    <div>
      <div role="progressbar" aria-label="Route progress" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className="relative h-7">
        <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/15" />
        <span className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-amber shadow-[0_0_12px_#ffb765] transition-[width] duration-1000" style={{ width: `${pct}%` }} />
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-1000" style={{ left: `${pct}%` }}><Plane className="size-6 rotate-90 text-amber drop-shadow-[0_0_8px_#ffb765]" /></span>
      </div>
      {from && <div className="flex justify-between text-[11px] text-mist"><span>{from}</span><span>{Math.round(pct)}%</span><span>{to}</span></div>}
    </div>
  );
}
