/** What the player can turn. Kept in localStorage when that is allowed. */
export interface Config { cursor: number; look: number; fov: number; sound: number; film: number; bright: number }
export const DEFAULTS: Config = { cursor: 0.5, look: 0.5, fov: 58, sound: 0.8, film: 0.15, bright: 1 };
const KEY = 'same-from-here';
export function load(): Config {
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Config>, c = { ...DEFAULTS }; for (const k of Object.keys(c) as (keyof Config)[]) if (typeof o[k] === 'number' && Number.isFinite(o[k])) c[k] = o[k]!; return c; } catch { return { ...DEFAULTS }; }
}
export function save(c: Config): void { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private window: then it is forgotten */ } }
/** where the game lives. What has been found can be taken there from any other copy of it */
export const home = (): string => (location.hostname.endsWith('.github.io') ? location.origin + location.pathname : 'https://kevingosse.github.io/backrooms/');
/** where they were when they left, and when that was */
export interface Left { t: number; id: string; rev: number; min: number; /** they were on the other side */ over?: boolean }
const LAST = 'same-from-here-last';
export function leave(l: Left): void { try { localStorage.setItem(LAST, JSON.stringify(l)); } catch { /* then every time is the first time */ } }
export function left(): Left | null { try { const o = JSON.parse(localStorage.getItem(LAST) ?? 'null') as Left | null; return o && typeof o.id === 'string' && Number.isFinite(o.t) && Number.isFinite(o.rev) && Number.isFinite(o.min) ? o : null; } catch { return null; } }
/** how long that is, in words */
export function since(ms: number): string { const m = ms / 6e4, n = (v: number, w: string): string => { const k = Math.max(1, Math.round(v)); return k === 1 ? `${/^h/.test(w) ? 'an' : 'a'} ${w}` : `${k} ${w}s`; }; return m < 2 ? 'a moment' : m < 60 ? n(m, 'minute') : m < 60 * 36 ? n(m / 60, 'hour') : m < 1440 * 13 ? n(m / 1440, 'day') : m < 1440 * 60 ? n(m / 10080, 'week') : n(m / 43200, 'month'); }
/** what a position of the big dial means */
export function meaning(c: number): string {
  return c < 0.12 ? 'You may never be sure.' : c < 0.35 ? 'Something was different. Probably.' : c < 0.62 ? 'You will catch it sometimes.' : c < 0.85 ? 'You will start to test the walls.' : 'You will see how it is done.';
}
