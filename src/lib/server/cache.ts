import 'server-only';

type Entry = { at: number; value: unknown; pending?: Promise<unknown> };
const store = new Map<string, Entry>();
const MAX = 800;

/** TTL cache with request coalescing. Serves the stale value if a refresh fails. */
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  let e = store.get(key);
  if (e && e.value !== undefined && Date.now() - e.at < ttlMs) return e.value as T;
  if (e?.pending) return e.pending as Promise<T>;
  if (!e) {
    if (store.size >= MAX) store.delete(store.keys().next().value!);
    store.set(key, (e = { at: 0, value: undefined }));
  }
  const entry = e;
  entry.pending = load()
    .then(v => { entry.value = v; entry.at = Date.now(); return v; })
    .catch(err => { if (entry.value !== undefined && Date.now() - entry.at < ttlMs * 10) return entry.value; throw err; })
    .finally(() => { entry.pending = undefined; });
  return entry.pending as Promise<T>;
}

/** Spaces calls to one upstream host so published limits are respected. */
const next = new Map<string, number>();
export async function throttle(host: string, gapMs: number) {
  const now = Date.now(), slot = Math.max(now, next.get(host) ?? 0);
  if (slot - now > 8000) throw new Error(`${host} is busy`);
  next.set(host, slot + gapMs);
  if (slot > now) await new Promise(r => setTimeout(r, slot - now));
}

const hits = new Map<string, { n: number; reset: number }>();
/** Per-client limit on our own API. In-memory: use a shared store if you run many instances. */
export function limited(req: Request, perMinute = 120): Response | null {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local';
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  let h = hits.get(ip);
  if (!h || h.reset < now) hits.set(ip, (h = { n: 0, reset: now + 60000 }));
  return ++h.n > perMinute ? Response.json({ error: 'Too many requests. Try again in a minute.' }, { status: 429 }) : null;
}
