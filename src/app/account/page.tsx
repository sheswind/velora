'use client';
import Link from 'next/link';
import { useState } from 'react';
import Shell from '@/components/Shell';
import { deleteAccount, signOut, supabase, useAccount } from '@/lib/client/account';

export default function Page() {
  const { ready, user, sync } = useAccount();
  const [mode, setMode] = useState<'up' | 'in'>('up');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email')).trim(), password = String(f.get('password'));
    setBusy(true); setError('');
    const res = mode === 'up' ? await supabase!.auth.signUp({ email, password }) : await supabase!.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (res.error) setError(res.error.message);
    else if (!res.data.session) setError('Check your email for a confirmation link, then sign in.');
  }

  return (
    <Shell eyebrow="" title="Account">
      <div className="max-w-md">
        {!supabase ? <p className="text-mist">Accounts are not set up on this site yet. Your Passport stays on this device.</p>
          : !ready ? <div className="shimmer h-40" aria-busy="true" />
          : user ? (
            <>
              <p className="text-mist">Signed in as</p>
              <p className="display break-all text-2xl">{user.email}</p>
              <p className="mt-2 text-sm text-mist" role="status">{sync === 'saving' ? 'Saving…' : sync === 'error' ? 'Could not reach your account. Changes are kept on this device for now.' : 'Your Passport, followed flights and airports are saved to your account.'}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/passport" className="btn btn-amber">Open Passport</Link>
                <button className="btn" onClick={signOut}>Sign out</button>
              </div>
              <div className="hairline my-8" />
              <button className="btn" onClick={async () => { if (confirm('Permanently delete your account and everything saved in it? This cannot be undone.')) setError(await deleteAccount() ?? ''); }}>Delete account</button>
            </>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <p className="text-mist">{mode === 'up' ? 'Create an account to keep your Passport on every device.' : 'Welcome back.'}</p>
              <label className="block text-sm">Email<input name="email" type="email" required autoComplete="email" className="field glass mt-1" /></label>
              <label className="block text-sm">Password{mode === 'up' ? ' (8 characters or more)' : ''}<input name="password" type="password" required minLength={mode === 'up' ? 8 : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} className="field glass mt-1" /></label>
              {mode === 'up' && <label className="flex gap-3 text-sm"><input type="checkbox" required className="mt-1 size-4 shrink-0 accent-amber" /><span>I am 13 or older and agree to the <Link className="underline" href="/terms">Terms</Link> and <Link className="underline" href="/privacy">Privacy Policy</Link>.</span></label>}
              <button className="btn btn-amber w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'up' ? 'Create account' : 'Sign in'}</button>
              <button type="button" className="btn w-full" onClick={() => { setMode(mode === 'up' ? 'in' : 'up'); setError(''); }}>{mode === 'up' ? 'I already have an account' : 'Create a new account'}</button>
            </form>
          )}
        {error && <p role="alert" className="mt-4 text-sm text-amber">{error}</p>}
      </div>
    </Shell>
  );
}
