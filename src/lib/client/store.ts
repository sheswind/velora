'use client';
import { useSyncExternalStore } from 'react';
import type { Journey, TrackPoint } from '../types';

export type Followed = { hex: string; callsign: string; reg?: string; added: number };
export type Stop = { iata: string; city: string; country: string; lat: number; lon: number };
export type Trip = { id: string; date: string; from: Stop; to: Stop; flight: string; aircraft: string; seat: string; hex?: string };
export type Me = { name?: string; avatar?: string };
export type State = {
  me: Me;
  trips: Trip[];
  following: Followed[]; airports: string[];
  units: 'aviation' | 'metric'; motion: boolean; borders: boolean; demo: boolean; realSun: boolean;
  recordings: Record<string, { callsign: string; from?: string; to?: string; points: TrackPoint[] }>;
};
const initial: State = { me: {}, trips: [], following: [], airports: ['KUL', 'LHR', 'DXB', 'HND', 'JFK'], units: 'aviation', motion: true, borders: true, demo: false, realSun: false, recordings: {} };
const KEY = 'velora:v1';
let state = initial, loaded = false;
const listeners = new Set<() => void>();
function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try { state = { ...initial, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* storage blocked */ }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) state = { ...state, motion: false };
}
export function update(fn: (s: State) => Partial<State>) {
  load();
  state = { ...state, ...fn(state) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota or blocked */ }
  listeners.forEach(l => l());
}
export const useStore = () => useSyncExternalStore(
  l => { listeners.add(l); return () => listeners.delete(l); },
  () => { load(); return state; },
  () => initial,
);
export const stop = ({ iata, city, country, lat, lon }: Stop): Stop => ({ iata, city, country, lat, lon });
/** Adds a flight to the passport, ignoring an exact repeat (same day, route and flight number). */
export const addTrip = (t: Omit<Trip, 'id'>) => update(s => s.trips.some(x => x.date === t.date && x.from.iata === t.from.iata && x.to.iata === t.to.iata && x.flight === t.flight)
  ? {} : { trips: [{ ...t, id: `${Date.now()}-${Math.round(Math.random() * 1e6)}` }, ...s.trips].sort((a, b) => b.date.localeCompare(a.date)) });
export const toggleFollow = (hex: string, callsign: string, reg?: string) => update(s => ({
  following: s.following.some(f => f.hex === hex) ? s.following.filter(f => f.hex !== hex) : [{ hex, callsign, reg, added: Date.now() }, ...s.following],
}));
/** Keeps what this device has actually seen, so it can be replayed later. */
export function record(hex: string, callsign: string, p: TrackPoint, from?: string, to?: string) {
  update(s => {
    const old = s.recordings[hex];
    const fresh = !old || old.callsign !== callsign || p.t - (old.points.at(-1)?.t ?? 0) > 45 * 60_000;
    const prev = fresh ? [] : old.points;
    if (prev.length && p.t - prev.at(-1)!.t < 20_000) return {};
    const rest = Object.entries(s.recordings).filter(([k]) => k !== hex).slice(0, 7);
    return { recordings: Object.fromEntries([[hex, { callsign, from, to, points: [...prev, p].slice(-1500) }], ...rest]) };
  });
}
export const recordingJourney = (hex: string, s: State): Journey | null => {
  const r = s.recordings[hex];
  return r && r.points.length > 1 ? { id: `rec-${hex}`, hex, callsign: r.callsign, from: r.from, to: r.to, points: r.points, source: 'Recorded on this device while you were watching' } : null;
};
export const getState = () => { load(); return state; };
export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
