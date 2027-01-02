// Made-up sums: what `purseOf` is to come to for the plan's example, and for each of the states a page has words for. The pages are built and tested with these, and nobody in them is anybody.
// Tuesday 22 December 2026. Alder Dental paid on 30 November and pays on each month's last working day. What was paid is written down once, and each line of days and each sort is added up from it here.
import type { Ahead, Due, Income, Offer, Pay, Purse, Sort, Tried } from '../src/types.ts';

const day = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10), days = (from: string, to: string) => { const all: string[] = []; for (let d = from; d <= to; d = day(d, 1)) all.push(d); return all; }, sum = (l: number[]) => l.reduce((n, x) => n + x, 0);
type Paid = [on: string, title: string, out: number, sort: string, by?: Pay['by']];
const INK: Record<string, [label: string, ink: number | null]> = { bills: ['Bills', .04], food: ['Food', .33], bikes: ['Bikes', .18], home: ['Home', .46], shopping: ['Shopping', .58], other: ['Other', null] };
const PAID: Paid[] = [
  ['2026-12-01', 'Hollin Lettings', 38000, 'bills', 'bill'], ['2026-12-04', 'Water', 2300, 'bills', 'bank'], ['2026-12-05', 'Broadband', 2900, 'bills', 'bill'], ['2026-12-20', 'Electricity', 8000, 'bills', 'name'],
  ['2026-12-02', 'Market', 2150, 'food', 'bank'], ['2026-12-03', 'Bakery', 640, 'food', 'name'], ['2026-12-05', 'Market', 3120, 'food', 'bank'], ['2026-12-06', 'Greengrocer', 980, 'food', 'name'], ['2026-12-08', 'Market', 2470, 'food', 'bank'], ['2026-12-09', 'Bakery', 520, 'food', 'name'], ['2026-12-11', 'Greengrocer', 1240, 'food', 'name'],
  ['2026-12-12', 'Market', 3350, 'food', 'bank'], ['2026-12-14', 'Bakery', 710, 'food', 'name'], ['2026-12-15', 'Market', 2860, 'food', 'bank'], ['2026-12-17', 'Greengrocer', 1190, 'food', 'name'], ['2026-12-18', 'Market', 5100, 'food', 'bank'], ['2026-12-20', 'Bakery', 570, 'food', 'name'], ['2026-12-21', 'Market', 3700, 'food', 'you'],
  ['2026-12-06', 'Northside Cycles', 19000, 'bikes', 'you'], ['2026-12-10', 'Hardware shop', 5420, 'home', 'bank'], ['2026-12-19', 'Hardware shop', 2580, 'home', 'bank'],
];
/** The time before, by the end of each of its days: evenly, as nobody looks closer than that. `by`: what it had come to on this same day, and then at its end. */
const before = (long: number, at: number, by: number, all: number) => Array.from({ length: long }, (_, i) => i < at ? Math.round(by * (i + 1) / at) : Math.round(by + (all - by) * (i + 1 - at) / (long - at)));
const WAS: Record<string, [by: number, all: number]> = { bills: [50100, 54600], food: [31000, 42300], bikes: [3000, 3000], home: [6400, 9100], other: [7000, 8000] }, BESIDE: Record<string, Sort['beside']> = { food: { by: -2400, than: 'usual' }, bills: { by: 300, than: 'usual' } };

interface O { from?: string; to?: string; name?: string; is?: 'pay' | 'month'; today?: string; seen?: string; came?: number; paid?: Paid[]; sorted?: boolean }
/** Everything that's only adding up. A payment's id is its place in its own list, so the same one has the same id wherever it is. */
function made(o: O, more: Partial<Purse> = {}): Purse {
  const from = o.from ?? '2026-11-30', to = o.to ?? '2026-12-30', today = o.today ?? '2026-12-22', seen = o.seen ?? '2026-12-21', came = o.came ?? 148000, behind = days(seen, today).length - 1, last = [behind > 3 ? seen : today, to].sort()[0]!, all = days(from, last), known = days(from, seen < last ? seen : last);
  const paid = (o.paid ?? PAID).map((p, i) => ({ p, pay: { id: `itm_paid${i}`, on: p[0], title: p[1], amount: -p[2], ...(p[4] ? { by: p[4] } : {}) } satisfies Pay })).filter((x) => x.p[0] >= from && x.p[0] <= last), newest = (l: typeof paid) => l.map((x) => x.pay).sort((a, b) => b.on.localeCompare(a.on)), out = sum(paid.map((x) => x.p[2]));
  const until = (d: string, l = paid) => sum(l.filter((x) => x.p[0] <= d).map((x) => x.p[2])), long = days(from, to).length, pay = (o.is ?? 'pay') === 'pay';
  const sorts = [...new Set(paid.map((x) => x.p[3]))].map((id): Sort => { const its = paid.filter((x) => x.p[3] === id), [label, ink] = INK[id]!, was = pay && from === '2026-11-30' ? WAS[id] : undefined; return { id, label, ink, out: until(last, its), count: its.length, days: known.map((d) => until(d, its)), ...(was ? { was: { name: 'November', days: before(31, known.length, ...was) } } : {}), ...(was && behind < 4 && BESIDE[id] ? { beside: BESIDE[id] } : {}), pays: newest(its) }; })
    .sort((a, b) => Number(a.id === 'other') - Number(b.id === 'other') || b.out - a.out);
  const p: Purse = {
    currency: 'GBP', seen, behind, span: { is: pay ? 'pay' : 'month', from, to, long, name: o.name ?? 'December' }, in: came, out, left: came - out,
    days: all.map((on) => { const most = paid.filter((x) => x.p[0] === on).sort((a, b) => b.p[2] - a.p[2])[0]; return { on, left: came - until(on), ...(most ? { most: { title: most.p[1], amount: most.p[2] } } : {}) }; }),
    have: { amount: 61200 }, due: DUE, aside: 0, also: [], up: { itm_gym: { by: 300, since: '2026-10-29', now: 3200 } }, bills: true, payday: PAYDAY, rate: null, ...(pay ? { next: { free: 91800, days: 29 } } : {}), usual: 2800, sorts: o.sorted === false ? null : sorts, loose: newest(paid.filter((x) => x.p[3] === 'other')), moved: 0,
    year: YEAR, ahead: AHEAD, by: BY, offer: null, ...more,
  };
  // (the year's last bar is the page's own figure)
  return p.year ? { ...p, year: { ...p.year, months: p.year.months.map((m) => m.going ? { ...m, kept: p.left } : m) } } : p;
}
const DUE: Due[] = [{ id: 'itm_visit', title: 'Hollin Plumbing', on: '2026-12-27', amount: 1800, is: 'due' }, { id: 'itm_gym', title: 'Gym', on: '2026-12-29', amount: 3200, is: 'due' }];
export const PAYDAY: Income = { key: 'alder dental', title: 'Alder Dental', amount: 148000, last: '2026-11-30', next: '2026-12-31', then: '2027-01-29', rule: 'last', by: 'found', item: 'itm_pay11' };
const AHEAD: Ahead[] = [{ id: 'itm_bikes', title: 'Bike insurance', amount: 34000, on: '2027-03-14', is: 'yearly' }, { id: 'itm_sweep', title: 'Chimney sweep', amount: 6500, on: '2027-05-04', is: 'once' }];
/** £340 over three paydays. Nobody's been asked to remind them yet, so it's an offer, under the year. */
const BY: NonNullable<Purse['by']> = { id: 'itm_bikes', title: 'Bike insurance', each: 11500, on: ['2026-12-31', '2027-01-29', '2027-02-26'], tasks: [], done: 0 };
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], KEPT = [20500, 18000, 5500, 24000, 31500, 12000, -10000, 4000, 26500, 19000, 24000];
const YEAR: NonNullable<Purse['year']> = { months: [...KEPT, 0].map((kept, i) => ({ id: `2026-${String(i + 1).padStart(2, '0')}`, name: NAMES[i]!, kept, ...(i === 11 ? { going: true as const } : {}) })), kept: 175000, from: '2026-01', sure: true };
const rate = (free: number, n: number, sure = true): Purse['rate'] => ({ day: Math.round(free / n), days: n, free, sure });

/** £412, about £40 a day after bills. */
export const EXAMPLE = made({}, { rate: rate(36200, 9) });
/** What each of these comes to in EXAMPLE, where £28 a day is usual. */
export const TRIED: Tried[] = [{ cost: 10000, day: 2911, is: 'easy', wait: false }, { cost: 12000, day: 2689, is: 'just', wait: true }, { cost: 20000, day: 1800, is: 'tight', wait: false }, { cost: 40000, day: 0, is: 'over', wait: false }];
/** And all that can be: £5 to £500. */
export const COSTS = [5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200, 250, 300, 350, 400, 500].map((n) => n * 100);

/** The accounts have less in them than what's left: £412, about £12 a day after bills, going by your balance. */
export const BALANCE = made({}, { have: { amount: 15800 }, rate: rate(10800, 9) });
/** There's no balance to check it with. */
export const UNCHECKED = made({}, { have: null, rate: rate(36200, 9) });
/** Payday, the next one, with the month's bills gone and £115 to put by: £918, about £28 a day after bills and £115 put by. Three reminders are there, and the first is for today. */
export const PUTTING = made({ from: '2026-12-31', to: '2027-01-28', name: 'January', today: '2026-12-31', seen: '2026-12-31', sorted: false, paid: [['2026-12-31', 'Hollin Lettings', 38000, 'bills', 'bill'], ['2026-12-31', 'Electricity', 8000, 'bills', 'name'], ['2026-12-31', 'Gym', 3200, 'bills', 'bill'], ['2026-12-31', 'Broadband', 2900, 'bills', 'bill'], ['2026-12-31', 'Water', 2300, 'bills', 'bank'], ['2026-12-31', 'Hollin Plumbing', 1800, 'bills', 'bill']] },
  { have: { amount: 145000 }, due: [], aside: 11500, payday: { ...PAYDAY, last: '2026-12-31', next: '2027-01-29', then: '2027-02-26', item: 'itm_pay12' }, rate: rate(80300, 29), by: { ...BY, tasks: ['itm_by1', 'itm_by2', 'itm_by3'] }, year: null,
    offer: { key: 'today:2026-12-31', is: 'today', by: { title: 'Bike insurance', each: 11500 }, cost: 12000, day: 2355, tasks: ['itm_by1'] } });
/** The day before payday: £250, £200 after bills, until tomorrow. */
export const LAST = made({ today: '2026-12-30', seen: '2026-12-29', paid: [...PAID, ['2026-12-23', 'Coat shop', 16200, 'shopping', 'bank']] }, { due: DUE.map((d) => ({ ...d, is: 'late' })), rate: rate(20000, 1, false) });
/** £412 left, but Joint is £388 overdrawn. */
export const OVERDRAWN = made({}, { have: { amount: -21300, under: { account: 'Joint', amount: 38800 } } });
/** £412 left, with £620 of bills before the 31st. One of them is marked paid, and isn't on a statement yet. */
export const OVER = made({}, { due: [{ id: 'itm_roof', title: 'Hollin Roofing', on: '2026-12-22', amount: 57000, is: 'ticked' }, ...DUE] });
/** Payments seen to the 14th and no further: £652 left on 14 December. */
export const BEHIND = made({ seen: '2026-12-14' }, { offer: null });
/** And 14 days of it, so a newer statement is asked for. */
export const STATEMENT = made({ seen: '2026-12-08' }, { offer: { key: 'statement:Joint', is: 'statement', account: 'Joint', to: '2026-12-08' } });
/** It's payday, and the pay isn't here: £412 left on 30 December. */
export const WAITS = made({ today: '2026-12-31', seen: '2026-12-30', paid: [...PAID.map((p): Paid => p[1] === 'Electricity' ? [p[0], p[1], 3000, p[3], p[4]] : p), ['2026-12-27', 'Hollin Plumbing', 1800, 'bills', 'bill'], ['2026-12-29', 'Gym', 3200, 'bills', 'bill']] },
  { span: { is: 'pay', from: '2026-11-30', to: '2026-12-30', long: 31, name: 'December', waits: true }, due: [], offer: { key: 'statement:Joint', is: 'statement', account: 'Joint', to: '2026-12-30' } });
/** Nobody knows when they're paid: £412 left this month. */
export const PLAIN = made({ from: '2026-12-01', to: '2026-12-31', is: 'month' }, { payday: null, by: null, year: null, offer: { key: 'payday', is: 'payday', found: [] } });
/** £120 more out than in since the 30th. */
export const OUT = made({ paid: [...PAID, ['2026-12-18', 'Hollin Heating', 53200, 'home', 'bill']] }, { have: { amount: 8000 } });
/** Hardly any of it is sorted, so there's no strip: only the bank's own Bills. */
export const LOOSE = made({ paid: PAID.map((p): Paid => p[3] === 'bills' && p[2] < 9000 ? p : [p[0], p[1], p[2], 'other']), sorted: false }, { usual: null, rate: rate(36200, 9, false) });
/** Something that nobody's sorted is in the strip too, last and grey. */
export const MIXED = made({ paid: PAID.map((p): Paid => p[3] === 'home' ? [p[0], p[1], p[2], 'other'] : p) }, { rate: rate(36200, 9) });
/** €400 is due before payday in another currency, and £700 usually comes: said, and never added in. So there's no verdict. */
export const ALSO = made({}, { rate: rate(36200, 9, false), also: [{ title: 'Gîte', on: '2026-12-28', amount: 40000, currency: 'EUR', is: 'currency' }, { title: 'Hollin Lodger', on: '2026-12-28', amount: 70000, currency: 'GBP', is: 'income' }] });
/** January: the year goes from the first whole month shown. August is a gap, only part of March was seen, and something may have been moved and not spent. */
export const JANUARY = made({ from: '2026-12-31', to: '2027-01-28', name: 'January', today: '2027-01-12', seen: '2027-01-12', paid: PAID.map((p): Paid => [day(p[0], 31), ...p.slice(1)] as unknown as Paid) },
  { due: [], payday: { ...PAYDAY, last: '2026-12-31', next: '2027-01-29', then: '2027-02-26', item: 'itm_pay12' }, year: { months: [...KEPT.slice(1), 36200, 0].map((kept, i) => ({ id: i === 11 ? '2027-01' : `2026-${String(i + 2).padStart(2, '0')}`, name: NAMES[(i + 1) % 12]!, kept: i === 6 ? null : kept, ...(i === 1 ? { partly: true as const } : {}), ...(i === 11 ? { going: true as const } : {}) })), kept: 181200, from: '2026-02', sure: false },
    offer: { key: 'moved:ada lind', is: 'moved', payee: 'Ada Lind', amount: 30000, payment: 'itm_lind1', every: 'month' } });
/** Nothing in Money yet. */
export const NOTHING = made({ from: '2026-12-01', to: '2026-12-31', is: 'month', seen: '2026-12-22', came: 0, paid: [], sorted: false }, { have: null, due: [], up: {}, payday: null, usual: null, year: null, ahead: [], by: null });

/** Each of them by name. Not among them: hidden, locked and not known yet, which have no sums at all. */
export const MADE = { EXAMPLE, BALANCE, UNCHECKED, PUTTING, LAST, OVERDRAWN, OVER, BEHIND, STATEMENT, WAITS, PLAIN, OUT, LOOSE, MIXED, ALSO, JANUARY, NOTHING } satisfies Record<string, Purse>;
/** One of everything there is to offer or ask, in the order the first that's so is taken. */
export const OFFERS: Offer[] = [
  PUTTING.offer!, STATEMENT.offer!, { key: 'came:2026-12-31', is: 'came', income: PAYDAY }, PLAIN.offer!, { key: 'payday', is: 'payday', found: [PAYDAY, { ...PAYDAY, key: 'hollin hall', title: 'Hollin Hall', amount: 62000, item: 'itm_hall1' }] }, { key: 'by:itm_bikes', is: 'by' }, JANUARY.offer!, { key: 'yearly:bike insurance', is: 'yearly', payment: 'itm_old1', title: 'Bike insurance', on: '2026-03-14' },
];
