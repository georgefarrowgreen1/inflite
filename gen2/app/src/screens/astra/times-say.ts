// How a time in Astra is written, and where one's ridden against. Pure.
import { courseOf } from './courses.ts';

/** "41:52", or "1:02:03". */
export const clock = (s: number) => { const n = Math.round(s), two = (x: number) => String(x).padStart(2, '0'), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60; return h ? `${h}:${two(m)}:${two(n % 60)}` : `${m}:${two(n % 60)}`; };
export const nameOf = (id: string) => courseOf(id)?.name ?? 'A route in Astra';
/** The ride that's set off for somebody's time on a course: their own, or a friend's. */
export const against = (course: string, account: string) => `/astra/ride?${new URLSearchParams({ route: course, against: account })}`;
