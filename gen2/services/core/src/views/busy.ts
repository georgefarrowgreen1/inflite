// When someone already has something on: what a rule moving a ride goes round, and what it moves one clear of.
import { dataOf, type Row } from '../store.ts';
import { MIN, addDays, dayAt, happens, shortOf, zoneOr } from './when.ts';

/** One time something of theirs is on. */
export interface On { from: number; to: number; r: Row }
/** Every event in reach, repeats and all, and every other session planned, with what each is. All-day ones aren't there: they don't stop a ride. `except`: the one that's to be moved. */
export function whatsOn(a: { rows: Row[]; zone: string }, except: string | null, from: number, to: number): On[] {
  return a.rows.flatMap((r) => {
    if (r.id === except || r.starts === null || (r.type !== 'event' && !(r.type === 'activity' && dataOf<'activity'>(r).planned))) return [];
    const d = r.type === 'event' ? dataOf<'event'>(r) : null, length = r.type === 'activity' && r.ends === null ? (dataOf<'activity'>(r).minutes ?? 60) * MIN : null;
    return happens({ starts: r.starts, ends: r.ends ?? (length === null ? undefined : r.starts + length) }, zoneOr(d?.zone, a.zone), { from, to, fromDay: dayAt(a.zone, from), toDay: addDays(dayAt(a.zone, to), 1) }, { repeat: d?.repeat, except: d?.except, short: shortOf(r) }).map((o): On => ({ from: o.starts!, to: o.ends ?? o.starts! + 30 * MIN, r }));
  });
}
/** Only when. */
export const busy = (a: { rows: Row[]; zone: string }, except: string | null, from: number, to: number): [number, number][] => whatsOn(a, except, from, to).map((o) => [o.from, o.to]);
