// How often a page may open itself again when part of InFlite doesn't come: a few times in ten minutes, and never in a loop. What's in
// the page itself (opening.ts) and the app (load.ts) count together. With storage off it can't be counted, so it's never done.
const KEY = 'inflite:again', LONG = 10 * 60e3;
export const MOST = 3;
/** How many times this tab has, lately. */
export function opened(): number { try { const [n, at] = JSON.parse(sessionStorage.getItem(KEY) ?? '[0,0]') as [number, number]; return Date.now() - at < LONG ? n : 0; } catch { return MOST; } }
/** Counts one more. False when there's been enough. */
export function openAgain(): boolean { const n = opened(); if (n >= MOST) return false; try { sessionStorage.setItem(KEY, JSON.stringify([n + 1, Date.now()])); return true; } catch { return false; } }
/** Someone's pressed for it, so it may begin again. */
export function forget(): void { try { sessionStorage.removeItem(KEY); } catch { /* storage is off */ } }
