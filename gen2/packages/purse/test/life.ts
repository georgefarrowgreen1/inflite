// Made-up lives to add up: nobody in them is anybody. Each payment's on Ada's Joint statement unless it says otherwise.
import type { Cash, PurseIn } from '../src/types.ts'; import { purseOf } from '../src/index.ts';
type Data = Cash['data']; export type More = Partial<Omit<Cash, 'data' | 'type'>> & { data?: Partial<Data>; hand?: true; /** which account */ in?: string; cat?: string };
let n = 0; export const ME = 'acc_ada', MADE_AT = '2025-01-01T09:00:00.000Z';
const item = (title: string, data: Partial<Data>, { data: more, hand, in: account, cat, ...o }: More): Cash => ({ id: `itm_${String(++n).padStart(6, '0')}`, type: 'money', title, space: 'me', owner: ME, source: 'inflite', sealed: false, links: [], version: 1, created: MADE_AT, updated: MADE_AT, ...o, data: { amount: 0, currency: 'GBP', kind: 'payment', ...data, ...more } as Data });
/** Money in or out on a day, in pence: below nothing is out. */
export const paid = (on: string, title: string, amount: number, o: More = {}): Cash => item(title, { kind: amount < 0 ? 'payment' : 'income', amount, payee: title, ...(o.hand ? {} : { account: o.in ?? 'Joint' }), ...(o.cat ? { category: o.cat } : {}) }, { source: o.hand ? 'inflite' : 'statement', allDay: on, ...o });
export const bill = (title: string, due: string, amount: number, o: More = {}): Cash => item(title, { kind: 'bill', amount, due }, o);
export const monthly = { repeat: { every: 'month', interval: 1 } } satisfies Partial<Data>, yearly = { repeat: { every: 'year', interval: 1 } } satisfies Partial<Data>;
export const balance = (on: string, amount: number, name = 'Joint', o: More = {}): Cash => item(name, { kind: 'account', amount }, { source: 'statement', allDay: on, ...o });
export const sum = (today: string, items: Cash[], o: Partial<PurseIn> = {}) => purseOf({ today, zone: 'Europe/London', me: ME, items, tasks: [], ...o });
export const add = (day: string, k: number) => new Date(Date.parse(`${day}T00:00:00Z`) + k * 864e5).toISOString().slice(0, 10);
/** Something bought every other day or so from one day to another, so that it's been seen all the way: `each` pence, sorted as the bank has it. */
export const steady = (from: string, to: string, each: number, o: More & { every?: number; title?: string } = {}): Cash[] => { const all: Cash[] = [], { every = 3, title = 'Market', ...more } = o; for (let d = from; d <= to; d = add(d, every)) all.push(paid(d, title, -each, { cat: 'Groceries', ...more })); return all; };
/** Alder Dental, on each month's last working day up to that one. */
export const PAYDAYS = ['2026-04-30', '2026-05-29', '2026-06-30', '2026-07-31', '2026-08-28', '2026-09-30', '2026-10-30', '2026-11-30', '2026-12-31', '2027-01-29', '2027-02-26'];
export const pays = (from: string, to: string, amount = 148000, o: More = {}) => PAYDAYS.filter((d) => d >= from && d <= to).map((d) => paid(d, 'Alder Dental', amount, o));
