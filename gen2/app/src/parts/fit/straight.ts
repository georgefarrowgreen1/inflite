// Sending straight to a bike computer, where they've connected the service that keeps it (Wahoo, so far). No file changes hands.
import type { AnswerOf, Workout } from '@inflite/contract';
import type { RouteWay } from '@inflite/fit/route/route.ts';
import { addDays, dayName, daysFrom } from '../words.ts';

type Links = AnswerOf<'connections.list'>['connections'];
/** Whether that service is connected and takes these. */
export const takes = (all: Links | undefined, id: string, what: 'workout' | 'route'): boolean => !!all?.some((c) => c.id === id && (c.state === 'on' || c.state === 'failing') && c.takes?.includes(what));
/** One could be, and isn't: worth a word, where they've chosen it. */
export const couldBe = (all: Links | undefined, id: string): boolean => !!all?.some((c) => c.id === id && c.state === 'off');
/** A Wahoo looks a week ahead: today, and the next six days. */
const AHEAD = 6;
export function whenThere(day: string | undefined, today: string): string { const on = day && day > addDays(today, AHEAD) ? addDays(day, -AHEAD) : null; return `It’s there ${on ? `from ${daysFrom(today, on) === 1 ? 'tomorrow' : dayName(on, today)}` : 'the next time your Wahoo is on Wi-Fi'}, under Planned workouts.`; }
/** Which can be followed there. */
export const follows = (sport: Workout['sport']): boolean => sport === 'ride' || sport === 'run';
/** A route, as it's handed over. (`bytes` is its FIT course) */
export function handed(id: string, way: RouteWay, bytes: Uint8Array) { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); const [lat, lon] = way.line[0]!; return { kind: 'route' as const, id, title: way.title.slice(0, 500), start: { lat, lon }, distance: way.distance, ...(way.climb === null ? {} : { climb: way.climb }), file: btoa(s) }; }
