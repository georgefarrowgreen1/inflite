// What's said of what the older Fitness left on this device. Pure.
import { dayName, dayShort, distance, listOf } from '../../parts/words.ts';

interface Changes { parts: string[]; /** the last of them */ day: string }
interface Ride { day: string; metres: number }
/** "on 3 March", or "yesterday" */
const on = (day: string, today: string) => { const s = dayShort(day, today); return /^\d/.test(s) ? `on ${s}` : s; };
export const changesSaid = (c: Changes, today: string): string => `This device has changes the older Fitness never sent, from ${dayShort(c.day, today)}: ${listOf(c.parts)}.`;
/** How far it went, where it went any way at all. */
const farOf = (r: Ride) => r.metres >= 100 ? distance(r.metres) : '';
export const rideSaid = (r: Ride, today: string): string => farOf(r) ? `A ride in the older Fitness wasn’t saved: ${farOf(r)} ${on(r.day, today)}.` : `A ride in the older Fitness ${on(r.day, today)} wasn’t saved.`;
export const throwSaid = (r: Ride, today: string): string => `${farOf(r) ? `${farOf(r)}, ` : ''}${dayName(r.day, today)}. It’s only on this device, so it can’t be got back.`;
