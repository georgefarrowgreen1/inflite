// What Weather keeps on this device for someone who isn't signed in: their places, home, how the page is arranged and when they travel. It's never sent
// anywhere but as the place a forecast's asked for. Once they sign in it's offered to the account, and goes from here as the account has it (brought.tsx).
import { signal } from '@preact/signals';
import { near } from '../sky.ts';
import { spotsIn, type Spot } from '../../left/spots.ts';
import { MAIN, SIDE, type Page, type PartId } from './page.ts';
import type { Commute } from './tips.ts';

const KEY = 'inflite:weather', /** what can be saved here by hand, and what there can be with the older Weather's */ MOST = 20, ALL = 100;
export interface Here { places: Spot[]; home: Spot | null; page: Page | null; commute: Commute | null }
const NONE: Here = { places: [], home: null, page: null, commute: null }, IDS = new Set<unknown>([...MAIN, ...SIDE]);
const pageIn = (v: unknown): Page | null => { if (!v || typeof v !== 'object') return null; const { order, off } = v as Record<string, unknown>, ids = (x: unknown) => Array.isArray(x) ? x.filter((y): y is PartId => IDS.has(y)) : []; return { order: ids(order), off: ids(off) }; };
const commuteIn = (v: unknown): Commute | null => { const { on, am, pm } = (v ?? {}) as Record<string, unknown>, clock = (x: unknown): x is string => typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x); return typeof on === 'boolean' && clock(am) && clock(pm) ? { on, am, pm } : null; };
/** Only what makes sense of what's there, so that nothing in a browser's store can stop the page. */
export function readIn(text: string | null): Here {
  try { const x = JSON.parse(text ?? 'null') as Record<string, unknown> | null; return x?.v !== 1 ? NONE : { places: spotsIn(x.places, ALL), home: spotsIn([x.home])[0] ?? null, page: pageIn(x.page), commute: commuteIn(x.commute) }; } catch { return NONE; }
}
const read = () => { try { return readIn(localStorage.getItem(KEY)); } catch { return NONE; } };
export const here = signal<Here>(read());
addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) here.value = read(); });
let stuck = false;
/** Whether what's here will still be here tomorrow: false once a browser wouldn't keep it, as its store is off or full. */
export const isKept = () => !stuck;
function put(x: Here): void {
  here.value = x; stuck = true; try { if (x.places.length || x.home || x.page || x.commute) localStorage.setItem(KEY, JSON.stringify({ v: 1, ...x })); else localStorage.removeItem(KEY); stuck = false; } catch { /* storage is off or full: it lasts until it's closed */ }
}
/** False: there are as many as it keeps. One that's there already stays as it was. */
export function keepPlace(s: Spot): boolean { const { places } = here.peek(); if (places.some((p) => near(p, s))) return true; if (places.length >= MOST) return false; put({ ...here.peek(), places: spotsIn([...places, s]) }); return true; }
/** The older Weather's, all of them, however many there are here. */
export const takeIn = (all: Spot[]) => put({ ...here.peek(), places: spotsIn([...here.peek().places, ...all], ALL) });
export const dropPlace = (s: Pick<Spot, 'lat' | 'lon'>) => put({ ...here.peek(), places: here.peek().places.filter((p) => !near(p, s)) });
export const makeHome = (s: Spot | null) => put({ ...here.peek(), home: s && spotsIn([s])[0]! });
export const setHere = (x: Partial<Here>) => put({ ...here.peek(), ...x });
/** The account has these places now. One kept here since stays. */
export const letGoOf = (all: Spot[]) => { const has = (s: Spot) => all.some((x) => near(x, s)), { places, home } = here.peek(); put({ ...here.peek(), places: places.filter((s) => !has(s)), home: home && has(home) ? null : home }); };
/** And these parts. */
export const letGo = (...parts: (keyof Here)[]) => put({ ...here.peek(), ...Object.fromEntries(parts.map((k) => [k, NONE[k]])) });
