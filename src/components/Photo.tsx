'use client';
import { useEffect, useState } from 'react';

type Shot = { src: string; link: string; by: string };
const seen = new Map<string, Promise<Shot | null>>(); // memory only, for this visit

// Planespotters.net terms: the browser asks them directly, URLs are used unchanged,
// images are never proxied or stored, and each photo is credited and links back.
function load(hex: string) {
  let p = seen.get(hex);
  if (!p) {
    p = fetch(`https://api.planespotters.net/pub/photos/hex/${encodeURIComponent(hex)}`)
      .then(r => { if (!r.ok) throw new Error('unavailable'); return r.json(); })
      .then(j => {
        const x = j.photos?.[0];
        const src = x?.thumbnail_large?.src ?? x?.thumbnail?.src;
        return src && x.link ? { src, link: x.link, by: x.photographer ?? '' } : null;
      })
      .catch(() => { seen.delete(hex); return null; });
    seen.set(hex, p);
  }
  return p;
}

export default function Photo({ hex }: { hex: string }) {
  const [state, set] = useState<{ hex: string; shot: Shot | null }>();
  useEffect(() => { let on = true; load(hex).then(shot => on && set({ hex, shot })); return () => { on = false; }; }, [hex]);
  const shot = state?.hex === hex ? state.shot : undefined;
  if (shot === undefined) return <div className="shimmer mb-4 aspect-[3/2] w-full" aria-busy="true" />;
  if (!shot) return <p className="mb-4 text-xs text-mist">No photo of this aircraft is available.</p>;
  return (
    <figure className="mb-4">
      <a href={shot.link} target="_blank" rel="noopener">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shot.src} alt="Photo of this aircraft" className="w-full rounded-lg" />
      </a>
      <figcaption className="mt-1 text-[11px] text-mist">© {shot.by || 'the photographer'} · <a className="underline" href={shot.link} target="_blank" rel="noopener">Planespotters.net</a></figcaption>
    </figure>
  );
}
