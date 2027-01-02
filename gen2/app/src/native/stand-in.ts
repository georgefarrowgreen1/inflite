// What the iPhone app shows where a page can't be: a small page with that place's name, and why. It's made from the address alone, so there's never anybody's name or a letter's on it. The
// web's own page is never what's seen in its place (run.tsx), so each of these has a way to try again and a way back, and each time one's had to be shown is counted. Pure.
import { look, ways } from '../router.ts';
import type { Act, Paper, Part } from './paper.ts';

type Page = Omit<Paper, 'at'>;
/** It's on its way, or has been for a while; its own code wouldn't come or went wrong; or there's something on it that the app can't be given. */
export type Why = 'waits' | 'late' | 'lost' | 'cannot';
/** What's pressed on one of them, and on a page that's too big to be given whole (less.ts). None of it is the page's own to do. */
export const AGAIN = 'stand:again', REST = 'stand:rest', BEFORE = 'stand:before';
const SAYS = { late: 'Still on its way. The connection’s slow.', lost: 'This couldn’t be opened. Check your connection and try again.', cannot: 'This couldn’t be shown here.' } as const;
/** These draw no ring of their own while there's nothing on them, so it's said. */
const RINGLESS = ['/mail', '/library', '/money', '/money/held/:id', '/money/company', '/trip/:id'];
/** Where the table's own word is for another one of them: a day that isn't today. */
const NAMES: Record<string, string> = { '/day/:date': 'Day', '/day': 'Today' };

const partsOf = (path: string) => path.split(/[?#]/)[0]!.split('/').filter(Boolean);
const fits = (way: string, p: string[]): boolean => { const w = partsOf(way); for (let i = 0; i < w.length; i++) { if (p[i] === undefined) return false; if (w[i]![0] === '*') return true; if (w[i]![0] !== ':' && w[i] !== p[i]) return false; } return w.length === p.length; };
/** Which sort of address it is, with nothing of what's in it: `/mail/:thread`, and never which. */
export const patternOf = (path: string): string => ways.find((w) => fits(w.at, partsOf(path)))?.at ?? 'nowhere';
/** What's there, by its address alone. */
export const nameOf = (path: string): string => { const w = look(path); return NAMES[patternOf(path)] ?? (w.pane ?? w.list).title; };
/** The way back: the list it's one of, or the place it's in. None from one of the places themselves, which have the menu. */
function backTo(path: string): Act | undefined {
  const w = look(path), bits = partsOf(path), first = `/${bits[0] ?? ''}`, place = w.place && w.place !== 'day' ? `/${w.place}` : '/', up = w.pane ? w.under : bits.length > 1 && look(first).list.screen !== 'not-found' ? first : place;
  return up === path ? undefined : { id: 'stand:back', label: `Go to ${nameOf(up)}`, href: up };
}
/** `title`: what it's called, where that's been said already. */
export function standIn(path: string, why: Why, title = ''): Page {
  const name = title || nameOf(path), back = backTo(path), again: Act = { id: AGAIN, label: 'Try again', kind: 'go' };
  const parts: Part[] = why === 'waits' ? RINGLESS.includes(patternOf(path)) ? [{ id: 'stand', k: 'say', text: 'On its way.', quiet: true }] : [] : [{ id: 'stand', k: 'say', text: SAYS[why] }, { id: 'stand:acts', k: 'acts', acts: back ? [back, again] : [again] }];
  return { title: name, look: 'plain', ...(why === 'waits' || why === 'late' ? { waiting: true } : {}), parts };
}
/** A sheet that can't be: the app's own button shuts it. `secret`: what's on it is shown once and is never given to the app (a recovery key), so they're told that it hasn't been put to use, and where one can be made: nobody should say they've kept what they haven't seen. */
export const standSheet = (title = '', secret = false): Page => ({ title: title.trim().slice(0, 120) || 'This', look: 'plain', parts: [{ id: 'stand', k: 'say', text: secret ? 'This is only ever shown in a browser, so nothing’s changed. To make one, open inflite.ai in a browser.' : 'This can’t be shown here yet.' }, { id: 'stand:acts', k: 'acts', acts: [{ id: 'close', label: 'Close' }] }] });
/** Whether it's one of these, and not a page. */
export const stands = (p: Page): boolean => p.parts.some((x) => x.id === 'stand') || !!p.waiting && !p.parts.length;

/* ---- how often ---- */
/** Why: it went wrong; its code didn't come; something on it can't be read; the app wouldn't have it; it's too big; it was a long time coming; or nobody said anything of it. */
export type Reason = 'threw' | 'file' | 'unread' | 'refused' | 'big' | 'late' | 'silent';
const times = new Map<string, number>();
/** Counts one: a page or a sheet that couldn't be shown, or the sort of thing on one that couldn't be (unread.ts). Only what sort of address it was and why, and never what was on it: nothing else is known here, and it goes nowhere. */
export const count = (path: string, what: string, over = false): void => { const key = `${over ? 'sheet on ' : ''}${patternOf(path)} ${what}`; times.set(key, (times.get(key) ?? 0) + 1); };
export const miss: (path: string, why: Reason, over?: boolean) => void = count;
/** How many times each has been, since this page opened. Settings copies it with how fast it is here, for whoever's putting it right. */
export const missed = (): Record<string, number> => Object.fromEntries(times);

/* ---- an address as the app can take it ---- */
const real = new Map<string, string>();
/** The app draws pages at most addresses, and not at one with an apostrophe in it, say, or that goes on for ever: one it wouldn't take, it would show the web's page for. So it's told of it by another name. */
/** (the app calls the way in by the address where somebody's finishing signing in, and what was said of that would be taken for it) */
const SIGNIN = '/signin';
export function named(path: string): string {
  if (path === SIGNIN) { real.set(`${SIGNIN}/`, path); return `${SIGNIN}/`; }
  if (path.length <= 512 && /^\/(?!\/)[\w.:~%@+/-]*$/.test(path)) return path;
  let as = path.replace(/[^\w.:~%@+/-]/gu, (c) => { try { const x = encodeURIComponent(c); return x === c ? `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}` : x; } catch { return '_'; } }).replace(/^\/+/, '/'); if (as.length > 512) { let n = 5381; for (let i = 0; i < path.length; i++) n = Math.imul(n, 33) ^ path.charCodeAt(i); as = `${as.slice(0, 480).replace(/%\w?$/, '')}~${(n >>> 0).toString(36)}`; }
  real.set(as, path); return as;
}
/** And which that was. */
export const unnamed = (path: string): string => real.get(path) ?? path;
