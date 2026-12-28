'use client';
import type { User } from '@supabase/supabase-js';
import Link from 'next/link';
import { useState } from 'react';
import { update, useStore } from '@/lib/client/store';
import Avatar from './Avatar';

/** Crops to a centred square and shrinks it, so only a small picture is ever saved. */
async function shrink(file: File) {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height), c = document.createElement('canvas');
  c.width = c.height = 256;
  c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
  img.close();
  return c.toDataURL('image/jpeg', .85);
}

export default function MyAccount({ user, sync }: { user: User; sync: string }) {
  const { me, trips, following, airports } = useStore();
  const [error, setError] = useState('');
  const countries = new Set(trips.flatMap(t => [t.from.country, t.to.country])).size;
  const since = new Date(user.created_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { const avatar = await shrink(file); setError(''); update(s => ({ me: { ...s.me, avatar } })); }
    catch { setError('That picture could not be opened. Try a JPG or PNG.'); }
  }

  return (
    <>
      <div className="glass flex flex-col items-center rounded-3xl p-6 text-center">
        <Avatar src={me.avatar} name={me.name || user.email} className="size-28 text-5xl" />
        <label className="btn mt-4 cursor-pointer text-sm focus-within:ring-2 focus-within:ring-amber">
          {me.avatar ? 'Change photo' : 'Add photo'}
          <input type="file" accept="image/*" className="sr-only" onChange={choose} />
        </label>
        {me.avatar && <button className="mt-2 text-xs text-mist underline" onClick={() => update(s => ({ me: { ...s.me, avatar: undefined } }))}>Remove photo</button>}
        {error && <p role="alert" className="mt-2 text-sm text-amber">{error}</p>}
        <p className="display mt-4 max-w-full break-words text-3xl">{me.name || 'Traveller'}</p>
        <p className="max-w-full break-all text-sm text-mist">{user.email}</p>
        <p className="mt-1 text-xs text-mist">Member since {since}</p>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        {([['Flights', trips.length, '/passport'], ['Countries', countries, '/passport'], ['Following', following.length, '/following']] as const).map(([label, n, href]) => (
          <Link key={label} href={href} className="glass rounded-2xl p-3"><b className="display block text-3xl">{n}</b><span className="text-xs text-mist">{label}</span></Link>
        ))}
      </div>

      <label className="mt-6 block text-sm">Display name
        <input className="field glass mt-1" maxLength={40} autoComplete="name" placeholder="Your name" value={me.name ?? ''} onChange={e => update(s => ({ me: { ...s.me, name: e.target.value } }))} />
      </label>
      <Link href="/passport" className="row mt-4 justify-between text-sm"><b>My Passport</b><span className="text-mist">{trips.length} {trips.length === 1 ? 'flight' : 'flights'} →</span></Link>
      <Link href="/airports" className="row justify-between text-sm"><b>My airports</b><span className="text-mist">{airports.length} saved →</span></Link>
      <p className="mt-3 text-xs text-mist" role="status">{sync === 'saving' ? 'Saving…' : sync === 'error' ? 'Could not reach your account. Changes are kept on this device for now.' : 'Saved to your account.'}</p>
    </>
  );
}
