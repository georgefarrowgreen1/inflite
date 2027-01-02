// Who pays them, as far as there's any telling: whose money has come in lately, to choose a payday from, and when the next of it would be. Pure.
import type { Income } from '@inflite/purse';
import { addDays, dayAt, daysFrom } from '../../parts/words.ts';
import { keyOf } from '@inflite/purse/sorts.ts'; import { formOf } from './forms.ts'; import type { Cash } from './sums.ts';

/** `item`: the newest payment from them, which is where what's said of their pay is kept. */
export interface Payer { key: string; title: string; amount: number; currency: string; last: string; item: string; /** how many there are here */ times: number; /** when it comes, where InFlite knows */ of?: Income }
/* (the same one however the bank writes them, as the sums have it) */
export const paidOn = (i: Cash, zone: string) => i.allDay ?? dayAt(zone, i.data.paid ?? i.starts ?? i.updated);

/** Money that's come into their own space from each in the last two months, those who've paid more than once first and then the most. `known`: what InFlite has found, or been told. */
export function payersOf(all: Cash[], today: string, zone: string, known: Income[] = []): Payer[] {
  const by = new Map<string, Payer & { ids: string[] }>();
  for (const i of all) {
    if (i.space !== 'me' || formOf(i) !== 'payment' || i.data.amount <= 0 || i.data.sort?.as === 'moved') continue; const last = paidOn(i, zone), key = `${keyOf(i.data.payee || i.title)} ${i.data.currency}`, had = by.get(key), newer = !had || last > had.last;
    by.set(key, { ...(newer ? { key, title: i.title, amount: i.data.amount, currency: i.data.currency, last, item: i.id } : had), times: (had?.times ?? 0) + 1, ids: [...(had?.ids ?? []), i.id] });
  }
  return [...by.values()].map(({ ids, ...p }): Payer => { const of = known.find((k) => ids.includes(k.item)); return of ? { ...p, of } : p; }).filter((p) => p.of || daysFrom(p.last, today) <= 62)
    .sort((a, b) => Number(!!b.of) - Number(!!a.of) || Number(b.times > 1) - Number(a.times > 1) || b.amount - a.amount).slice(0, 6);
}
/** When it would come next: four weeks on, or the same day of the month after, and the last day where it was the last. Never a day that's gone by. */
export function nextPay(last: string, four: boolean, today: string): string {
  const ends = (ym: string) => Number(new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0)).toISOString().slice(8, 10)), day = Number(last.slice(8)), atEnd = day === ends(last.slice(0, 7)); let at = last;
  do { if (four) at = addDays(at, 28); else { const ym = addDays(`${at.slice(0, 7)}-28`, 4).slice(0, 7), n = ends(ym); at = `${ym}-${String(atEnd ? n : Math.min(day, n)).padStart(2, '0')}`; } } while (at < today); return at;
}
/** What's wrong with a day they've said they're paid next; nothing when it's one that could be. */
export const wrongDay = (day: string, today: string) => !/^\d{4}-\d\d-\d\d$/.test(day) ? 'Choose a day.' : day < today ? 'That day’s gone by.' : daysFrom(today, day) > 62 ? 'Choose a day in the next two months.' : '';
