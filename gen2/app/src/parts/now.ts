// The time, the day and the person's own clocks, for every screen that shows any of them. A screen left open follows them:
// a minute passing, midnight, and the person changing where they are.
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { me } from '../data.ts';
import { dayAt, zoneOr } from './words.ts';

const minute = signal(Date.now()); let watching = 0, timer: ReturnType<typeof setTimeout> | undefined;
const tick = () => { minute.value = Date.now(); clearTimeout(timer); timer = setTimeout(tick, 60e3 - Date.now() % 60e3 + 50); };
// (a phone stops the clock while the page is put away)
const seen = () => { if (document.visibilityState === 'visible') tick(); };
const watch = () => { if (!watching++) { tick(); document.addEventListener('visibilitychange', seen); } return () => { if (!--watching) { clearTimeout(timer); document.removeEventListener('visibilitychange', seen); } }; };
/** `now` in ms, to the minute; the person's `zone`; and what day it is there. */
export function useNow(): { now: number; zone: string; today: string } { useEffect(watch, []); const now = minute.value, zone = zoneOr(me.value?.zone); return { now, zone, today: dayAt(zone, now) }; }
/** The same, once, for something that's happening now rather than being shown. */
export const nowHere = () => { const now = Date.now(), zone = zoneOr(me.peek()?.zone); return { now, zone, today: dayAt(zone, now) }; };
