type U = 'aviation' | 'metric';
const n = (v: number) => Math.round(v).toLocaleString('en-US');
export const altitude = (ft: number | null | undefined, u: U) => ft == null ? ['—', ''] : u === 'metric' ? [n(ft * 0.3048), 'm'] : [n(ft), 'ft'];
export const speed = (kt: number | null | undefined, u: U) => kt == null ? ['—', ''] : u === 'metric' ? [n(kt * 1.852), 'km/h'] : [n(kt), 'kt'];
export const climb = (fpm: number | null | undefined, u: U) => fpm == null ? ['—', ''] : u === 'metric' ? [(fpm > 0 ? '+' : '') + (fpm * 0.00508).toFixed(1), 'm/s'] : [(fpm > 0 ? '+' : '') + n(fpm), 'ft/min'];
export const distance = (km: number, u: U) => u === 'metric' ? `${n(km)} km` : `${n(km / 1.852)} nm`;
export const duration = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`; };
export const clock = (t: number, tz?: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(t);
