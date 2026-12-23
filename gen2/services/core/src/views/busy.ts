// When someone already has something on: what a rule moving a ride, and the plan finding a time for one, both go round.
import { dataOf, type Row } from '../store.ts';
import { MIN, addDays, dayAt, happens, shortOf, zoneOr } from './when.ts';

/** When every event in reach is on, repeats and all, and every other session planned. All-day ones don't stop a ride. `except`: the one that's to be moved. */
export function busy(a: { rows: Row[]; zone: string }, except: string | null, from: number, to: number): [number, number][] {
  return a.rows.flatMap((r) => {
    if (r.id === except || r.starts === null || (r.type !== 'event' && !(r.type === 'activity' && dataOf<'activity'>(r).planned))) return [];
    const d = r.type === 'event' ? dataOf<'event'>(r) : null, length = r.type === 'activity' && r.ends === null ? (dataOf<'activity'>(r).minutes ?? 60) * MIN : null;
    return happens({ starts: r.starts, ends: r.ends ?? (length === null ? undefined : r.starts + length) }, zoneOr(d?.zone, a.zone), { from, to, fromDay: dayAt(a.zone, from), toDay: addDays(dayAt(a.zone, to), 1) }, { repeat: d?.repeat, except: d?.except, short: shortOf(r) }).map((o): [number, number] => [o.starts!, o.ends ?? o.starts! + 30 * MIN]);
  });
}
