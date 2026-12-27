'use client';
import { useCallback, useEffect, useState } from 'react';

export async function api<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}
/** Polls while the tab is visible, keeps the last good data on failure. */
export function usePoll<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>, ms: number) {
  const [s, set] = useState<{ key: string | null; data?: T; error?: string }>({ key });
  const [nonce, setNonce] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, [key]);
  useEffect(() => {
    if (key == null) return;
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (!document.hidden) {
        try { const data = await run(ctl.signal); if (!ctl.signal.aborted) set({ key, data }); }
        catch (e) { if (!ctl.signal.aborted) set(p => ({ key, data: p.key === key ? p.data : undefined, error: (e as Error).message })); }
      }
      if (!ctl.signal.aborted && ms) timer = setTimeout(tick, ms);
    };
    tick();
    return () => { ctl.abort(); clearTimeout(timer); };
  }, [key, run, ms, nonce]);
  const current = s.key === key ? s : { key, data: undefined, error: undefined };
  return { data: current.data, error: current.error, loading: !current.data && !current.error, retry: () => setNonce(n => n + 1) };
}
export function useNow(ms = 1000) {
  const [now, set] = useState(0);
  useEffect(() => { set(Date.now()); const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}
