'use client';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { getState, subscribe, update, type State } from './store';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

type Saved = Pick<State, 'me' | 'trips' | 'following' | 'airports'>;
type Status = { ready: boolean; user: User | null; sync: 'idle' | 'saving' | 'saved' | 'error' };
let status: Status = { ready: !supabase, user: null, sync: 'idle' };
const server: Status = { ready: false, user: null, sync: 'idle' };
const watchers = new Set<() => void>();
const set = (p: Partial<Status>) => { status = { ...status, ...p }; watchers.forEach(w => w()); };
export const useAccount = () => useSyncExternalStore(w => { watchers.add(w); return () => { watchers.delete(w); }; }, () => status, () => server);

// Which account this device's copy belongs to, and whether it has changes not yet uploaded.
const META = 'velora:sync';
const meta = (): { uid?: string; dirty?: boolean } => { try { return JSON.parse(localStorage.getItem(META) ?? '{}'); } catch { return {}; } };
const setMeta = (m: { uid?: string; dirty?: boolean }) => { try { localStorage.setItem(META, JSON.stringify(m)); } catch { /* blocked */ } };

const pick = (): Saved => { const { me, trips, following, airports } = getState(); return { me, trips, following, airports }; };
const unique = <T,>(list: T[], by: (x: T) => string) => [...new Map(list.map(x => [by(x), x])).values()];
let last = '', timer: ReturnType<typeof setTimeout> | undefined, loadedFor = '';

async function push(): Promise<boolean> {
  clearTimeout(timer);
  const user = status.user;
  if (!supabase || !user || loadedFor !== user.id) return false;
  const data = pick(), sent = JSON.stringify(data);
  set({ sync: 'saving' });
  const { error } = await supabase.from('user_data').upsert({ user_id: user.id, data, updated_at: new Date().toISOString() });
  if (error) { set({ sync: 'error' }); return false; }
  last = sent; setMeta({ uid: user.id, dirty: sent !== JSON.stringify(pick()) }); set({ sync: 'saved' });
  return true;
}

async function pull(user: User) {
  if (!supabase) return;
  const { data: row, error } = await supabase.from('user_data').select('data').eq('user_id', user.id).maybeSingle();
  if (status.user?.id !== user.id) return;
  if (error) { set({ sync: 'error' }); return; } // never upload over data we could not read
  const remote = row?.data as Saved | undefined, local = pick(), m = meta();
  let next: Saved | null = null;
  if (m.uid === user.id && m.dirty) next = local;            // offline edits on this device win
  else if (m.uid) next = { me: {}, trips: [], following: [], airports: [], ...remote }; // the account is the truth
  else next = {                                               // first sign-in here: keep both
    me: { ...local.me, ...remote?.me },
    trips: unique([...(remote?.trips ?? []), ...local.trips], t => `${t.date}|${t.from.iata}|${t.to.iata}|${t.flight}`).sort((a, b) => b.date.localeCompare(a.date)),
    following: unique([...(remote?.following ?? []), ...local.following], f => f.hex),
    airports: [...new Set([...(remote?.airports ?? []), ...local.airports])],
  };
  last = JSON.stringify(remote ?? null);
  setMeta({ uid: user.id });
  loadedFor = user.id;
  update(() => next!);
  if (JSON.stringify(pick()) !== last) await push(); else set({ sync: 'saved' });
}

let started = false;
export function startSync() {
  if (started || !supabase) return;
  started = true;
  supabase.auth.onAuthStateChange((_e, session) => {
    const user = session?.user ?? null;
    set({ ready: true, user });
    if (!user) loadedFor = '';
    else if (loadedFor !== user.id) setTimeout(() => pull(user), 0); // outside the auth callback, as Supabase advises
  });
  subscribe(() => {
    if (!status.user || loadedFor !== status.user.id || JSON.stringify(pick()) === last) return;
    setMeta({ uid: status.user.id, dirty: true });
    clearTimeout(timer); timer = setTimeout(push, 1500);
  });
  window.addEventListener('online', () => { const u = status.user; if (!u) return; if (loadedFor !== u.id) pull(u); else if (meta().dirty) push(); });
}

function forget() {
  loadedFor = ''; clearTimeout(timer);
  try { localStorage.removeItem(META); } catch { /* blocked */ }
  update(() => ({ me: {}, trips: [], following: [], airports: [], recordings: {} }));
}
/** Uploads anything outstanding, then removes the account's data from this device. */
export async function signOut() {
  if (meta().dirty && !(await push()) && !confirm('Your latest changes have not been saved to your account. Sign out and lose them?')) return;
  await supabase?.auth.signOut({ scope: 'local' });
  forget();
}
export async function deleteAccount(): Promise<string | null> {
  if (!supabase) return 'Accounts are not set up.';
  clearTimeout(timer);
  const { error } = await supabase.rpc('delete_user');
  if (error) return 'The account could not be deleted. Please try again.';
  loadedFor = '';
  await supabase.auth.signOut({ scope: 'local' });
  forget();
  return null;
}
