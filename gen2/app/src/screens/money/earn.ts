// What money earns: the interest an account pays, what investments have paid and may, the tax year both fall in, and where it could
// get to. Pure, in whole pence. The first four parts are core's sums again (services/core/src/views/{income,savings}.ts), for before
// anything's saved and with no connection: both are tested with tools/test/cases/income.json.
import type { AnswerOf, ItemData } from '@inflite/contract';
import { addDays, cap, coins, dateName, dayShort, daysFrom, listOf, LOCALE, money, monthName } from '../../parts/words.ts';
import { isCash, totals, under, type Answer, type Cash, type Sum } from './sums.ts';

export type Dividends = AnswerOf<'money.income'>; export type Payout = Dividends['got'][number]; export type Payer = Dividends['payers'][number]; export type Plan = Answer['plan'];
type Saving = Pick<ItemData['money'], 'amount' | 'interest'>; export type Interest = NonNullable<ItemData['money']['interest']>;
/** In pounds, as every dividend is said here. */
export const pounds = (pence: number) => coins(pence, 'GBP');
/** An estimate, which is never said to the penny once it's £10. */
export const roughly = (minor: number, currency = 'GBP') => coins(Math.abs(minor) >= 1000 ? Math.round(minor / 100) * 100 : minor, currency);
const sum = (all: readonly { amount: number }[]) => all.reduce((n, x) => n + x.amount, 0);

/* ---- the tax year ---- */
/** The UK's tax year a day is in: 6 April to 5 April, both in it. `start` is its first year. (Hand it London's day.) */
export const taxYearOf = (day: string) => taxYear(Number(day.slice(0, 4)) - (day.slice(5) >= '04-06' ? 0 : 1));
export const taxYear = (start: number) => ({ start, name: `${start}–${String((start + 1) % 100).padStart(2, '0')}`, from: `${start}-04-06`, to: `${start + 1}-04-05` });

/* ---- interest ---- */
/** A year's interest at today's balance, in whole pence, rounded once; with a limit, only what's over it has the second rate. Null when
 *  no rate has been said, which isn't nothing. */
export function interestOf({ amount, interest: i }: Saving): number | null {
  if (!i) return null; if (amount < 0) return 0; const first = i.above ? Math.min(amount, i.above.limit) : amount; return Math.round(+((first * i.rate + (i.above ? (amount - first) * i.above.rate : 0)) / 100).toPrecision(14));
}
const MONTHS = { month: 1, quarter: 3, year: 12, once: 0 }, lastOf = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
/** The nth time it's paid. A 31st is a short month's last day, and goes back to the 31st after. */
function nth(paid: NonNullable<Interest['paid']>, n: number): string { const all = Number(paid.on.slice(0, 4)) * 12 + Number(paid.on.slice(5, 7)) - 1 + n * MONTHS[paid.every], y = Math.floor(all / 12), m = all % 12, last = lastOf(y, m); return `${y}-${String(m + 1).padStart(2, '0')}-${String(paid.end ? last : Math.min(last, Number(paid.on.slice(8)))).padStart(2, '0')}`; }
/** The next day it's paid, today or after; null when nothing says, or it was once and has been. */
export function nextPaid(paid: Interest['paid'], today: string): string | null { return !paid ? null : nth(paid, 0) >= today ? nth(paid, 0) : paid.every === 'once' ? null : nth(paid, times(paid, today) + (nth(paid, times(paid, today)) < today ? 1 : 0)); }
/** The last day it was due, today or before; null when it never has been. */
export function lastPaid(paid: Interest['paid'], today: string): string | null { if (!paid || nth(paid, 0) > today) return null; const n = paid.every === 'once' ? 0 : times(paid, today); return nth(paid, n) > today ? nth(paid, n - 1) : nth(paid, n); }
/** How many times it comes round between its first month and this one. */
const times = (paid: NonNullable<Interest['paid']>, today: string) => Math.floor(((Number(today.slice(0, 4)) - Number(paid.on.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(paid.on.slice(5, 7))) / MONTHS[paid.every]);
export const rateSaid = (n: number) => `${n.toLocaleString(LOCALE, { maximumFractionDigits: 4 })}%`;
/** "About £41 a year at today's balance. Next on 31 January." Nothing, when no rate's been said. */
export function interestSaid(d: Saving & { currency: string }, today: string): string {
  const year = interestOf(d); if (year === null) return ''; const next = nextPaid(d.interest!.paid, today), once = d.interest!.paid?.every === 'once';
  return `${!year ? 'No interest at today’s balance.' : `About ${roughly(year, d.currency)} a year at today’s balance.`}${next ? ` ${once ? 'Paid once, on' : 'Next on'} ${dateName(next, today)}.` : ''}`;
}
/** How long after a day interest was due it's still asked about: after that a balance is only old, and says so. */
const ASKED = 21;
/** "It's 31 January. Has the interest come?", when a day it's paid has come since the balance was written down. */
export function hasItCome(i: Pick<Cash, 'data'>, balance: string, today: string): string {
  const d = i.data, last = d.kind === 'account' && interestOf(d) ? lastPaid(d.interest!.paid, today) : null; if (!last || last <= balance || daysFrom(last, today) > ASKED) return '';
  return last === today ? `It’s ${dateName(today, today)}. Has the interest come?` : `Interest was due on ${dateName(last, today)}. Has it come?`;
}
/** What all of them earn in a year, each currency by itself. */
export const earning = (all: readonly Cash[]): Sum[] => totals(all.flatMap((i) => { const n = interestOf(i.data); return n ? [{ currency: i.data.currency, amount: n }] : []; }));

/* ---- a year of dividends ---- */
/** Only what's theirs counts towards anything: what's shared with them is somebody else's income. */
export const own = <T extends { own: boolean }>(all: readonly T[]) => all.filter((x) => x.own);
/** What theirs would pay in a year. */
export const yearly = (payers: readonly Payer[]) => own(payers).reduce((n, p) => n + p.year, 0);
export interface Month { /** its first day */ on: string; paid: number; due: number; /** who, the most first */ who: string[] }
const monthsOn = (month: string, n: number) => { const all = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n; return `${Math.floor(all / 12)}-${String(all % 12 + 1).padStart(2, '0')}`; };
/** Months one after another from the one that starts on `first`: the 1st, or the 6th for a tax year's. */
function months(first: string, n: number, got: readonly Payout[], coming: readonly Payout[]): Month[] {
  const day = first.slice(7), starts = Array.from({ length: n }, (_, i) => `${monthsOn(first.slice(0, 7), i)}${day}`), end = `${monthsOn(first.slice(0, 7), n)}${day}`;
  return starts.map((on, i) => { const its = <T extends Payout>(all: readonly T[]) => own(all).filter((p) => p.on >= on && p.on < (starts[i + 1] ?? end)), paid = its(got), due = its(coming); return { on, paid: sum(paid), due: sum(due), who: [...new Set([...paid, ...due].toSorted((a, b) => b.amount - a.amount).map((p) => p.title))] }; });
}
/** From this month to the last anything's expected in: twelve at least, thirteen when a year from now is in the thirteenth. */
export const comingMonths = (r: Pick<Dividends, 'coming'>, today: string) => { const all = months(`${today.slice(0, 7)}-01`, 13, [], r.coming); return all[12]!.due ? all : all.slice(0, 12); };
/** The last twelve, with this one. */
export const paidMonths = (r: Pick<Dividends, 'got'>, today: string) => months(`${monthsOn(today.slice(0, 7), -11)}-01`, 12, r.got, []);
/** A tax year's twelve, each from the 6th. */
export const taxMonths = (r: Pick<Dividends, 'got' | 'coming'>, start: number) => months(taxYear(start).from, 12, r.got, r.coming);
/** "£20 paid, and about £12 expected. Rolls-Royce and Acme" */
export function monthSaid(m: Month, nothing: string): string {
  const is = [m.paid && `${pounds(m.paid)} paid`, m.due && `about ${roughly(m.due)} expected`].filter(Boolean).join(', and '); return !is ? nothing : `${cap(is)}: ${m.who.length > 3 ? `${m.who.slice(0, 2).join(', ')} and ${m.who.length - 2} more` : listOf(m.who)}`;
}
/** What held it, where that shelters it: a general account is what's left unsaid. */
export const heldSaid = (h: Payout['held']) => h && h !== 'gia' && HELD[h];
/** The first month whose dividends are mostly still to come: those from there on are drawn hollow. */
export const aheadFrom = (all: readonly Month[]) => { const i = all.findIndex((m) => m.due > m.paid); return i < 0 ? undefined : i; };
/** "March 2027"; a tax year's, "6 March to 5 April" */
export const monthAt = (m: Month, today: string) => m.on.endsWith('-01') ? `${monthName(m.on)} ${m.on.slice(0, 4)}` : `${dateName(m.on, today)} to ${dateName(addDays(`${monthsOn(m.on.slice(0, 7), 1)}-06`, -1), today)}`;

export const sharesSaid = (n: number) => `${n.toLocaleString(LOCALE, { maximumFractionDigits: 4 })} ${n === 1 ? 'share' : 'shares'}`;
export const HELD = { isa: 'ISA', sipp: 'Pension', gia: 'General account' } as const;
/** "Paid in 9 of the last 9 years. Raised it in 4 running. Paid less in 2020." */
export function healthSaid(h: Payer['health']): string {
  if (!h) return ''; const { paid, years, raised, cut } = h;
  return [years > 1 ? `Paid in ${paid} of the last ${years} years.` : years === 1 && paid ? 'Paid last year too.' : '', raised > 1 ? `Raised it in ${raised} running.` : raised === 1 ? 'Raised it last year.' : '', cut ? `Paid less in ${cut}.` : ''].filter(Boolean).join(' ');
}
/** "4.2% of what it's worth, 5.1% of what you paid" */
export const yieldSaid = (p: Pick<Payer, 'yield' | 'onCost'>): string => { const pc = (n: number) => `${n.toLocaleString(LOCALE, { maximumFractionDigits: 1 })}%`; return cap([p.yield && `${pc(p.yield)} of what it’s worth`, p.onCost && `${pc(p.onCost)} of what you paid`].filter(Boolean).join(', ')); };

/* ---- what each says under its name ---- */
const whose = (p: { own: boolean }) => !p.own && 'Shared with you, so it isn’t counted';
/** One that's been paid, one that's to come, and who pays over a year. */
export const paidSaid = (p: Payout, today: string): string => under(cap(dayShort(p.on, today)), sharesSaid(p.units), heldSaid(p.held), p.special && 'A one-off, so not expected again', whose(p));
export const dueSaid = (p: Payout, today: string): string => under(p.on <= today ? 'Any day now' : `About ${dateName(p.on, today)}`, sharesSaid(p.units), heldSaid(p.held), whose(p));
export const payerSaid = (p: Payer): string => under(yieldSaid(p), healthSaid(p.health).replace(/\.$/, ''), whose(p));

/* ---- a tax year's dividends ---- */
const sheltered = (p: Pick<Payout, 'held'>) => p.held === 'isa' || p.held === 'sipp';
/** Theirs in a tax year: paid inside an ISA or a pension and outside, what's still to come outside by its end, and what's counted as outside only because nothing says where it's held. */
export function taxed(r: Pick<Dividends, 'got' | 'coming'>, start: number) {
  const { from, to, name } = taxYear(start), within = <T extends Payout>(all: readonly T[]) => own(all).filter((p) => p.on >= from && p.on <= to), got = within(r.got), out = got.filter((p) => !sheltered(p)), due = within(r.coming).filter((p) => !sheltered(p));
  return { name, from, to, got, inside: sum(got.filter(sheltered)), outside: sum(out), due: sum(due), unsaid: [...new Set([...out, ...due].filter((p) => !p.held).map((p) => p.title))].sort() };
}
/** The tax years there's anything of, this one first. */
export const taxYears = (r: Pick<Dividends, 'years'>, now: number): number[] => [...new Set([now, ...r.years])].filter((y) => y <= now).sort((a, b) => b - a);
/** What's counted as outside only because nothing says where it's held. */
export const unsaidSaid = (of: string[]): string => `Nothing says what ${of.length > 3 ? `${of.length} of these are` : `${of.join(' or ')} ${of.length > 1 ? 'are' : 'is'}`} held in, so ${of.length > 1 ? 'they’re' : 'it’s'} counted as outside. You can say so on ${of.length > 1 ? 'each one’s' : 'its own'} page.`;
/** What outside dividends come to against the allowance, and what that means. Facts only: whether there's tax on it turns on everything else they earn. */
export function allowanceSaid(outside: number, allowance: number | null, name: string): { /** what the sum outside is of */ of: string; more: string } {
  if (allowance === null) return { of: `outside an ISA or a pension in ${name}`, more: name < '2016' ? 'There was no dividend allowance before April 2016.' : `The dividend allowance for ${name} isn’t known here yet.` };
  if (!allowance) return { of: `outside an ISA or a pension in ${name}`, more: `There was no dividend allowance in ${name}.` };
  const over = outside - allowance; return { of: `of the ${pounds(allowance)} dividend allowance for ${name}`, more: over > 0 ? `That’s ${pounds(over)} over it. There may be tax to pay on what’s over.` : over === 0 ? 'That’s all of it.' : '' };
}
/** What of theirs has paid something nobody can count, as nothing says when they bought it. (What's shared with them is for whoever's it is to say.) */
export const undatedOf = (m: Pick<Answer, 'kept'>, r: Pick<Dividends, 'undated'>, me: string): Cash[] => m.kept.filter(isCash).filter((i) => i.data.kind === 'holding' && i.owner === me && !i.data.trades?.length && !i.data.since && r.undated.includes(i.title));
/** A tax year's rows for a spreadsheet: only what's theirs. `quoted` says what each is sold in. */
export const rowsOf = (got: readonly Payout[], quoted: (item: string) => string | undefined): (string | number | null)[][] => [['Went ex-dividend', 'Investment', 'Shares', 'Dividend a share', 'Sold in', 'Amount in pounds, worked out', 'Held in'], ...got.toSorted((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : a.title.localeCompare(b.title)).map((p) => [p.on, p.title, p.units, p.each, quoted(p.item) ?? null, p.amount / 100, p.held ? HELD[p.held] : 'Not said'])];
/** Rows for a spreadsheet. Words one would take for a formula are made plain words; a number stays a number. */
export const csv = (rows: readonly (readonly (string | number | null)[])[]) => rows.map((r) => `${r.map((c) => { const s = c === null ? '' : typeof c === 'string' && /^[=+\-@\t\r]/.test(c) ? `'${c}` : String(c); return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; }).join(',')}\r\n`).join('');

/* ---- looking ahead ---- */
/** What a year's dividends could come to, for twenty years: from what it's all worth, what that yields, how prices and dividends grow
 *  together, what's added each month, and whether dividends are put back in. `reach` is how many years until a year's come to `goal`, within
 *  sixty; `taken`, what's paid out over the twenty when they aren't put back. Arithmetic, and not a forecast. */
export function project(o: { worth: number; yield: number; growth: number; adding?: number; reinvest?: boolean; goal?: number }): { income: number[]; reach: number | null; taken: number } {
  const { adding = 0, reinvest = true, goal = 0 } = o, income: number[] = []; let worth = o.worth, reach: number | null = null, taken = 0;
  for (let t = 0; t <= 60 && (t <= 20 || (goal > 0 && reach === null)); t++) {
    const year = worth * o.yield / 100; if (t <= 20) income.push(year); if (reach === null && goal > 0 && year >= goal) reach = t; if (!reinvest && t < 20) taken += year;
    worth = worth * (1 + o.growth / 100) + (reinvest ? year : 0) + adding * 12;
  }
  return { income, reach, taken };
}
/** Where someone starts from: what theirs is worth, and what that pays as a share of it. What's shared with them isn't theirs, what nobody could
 *  say pays isn't in any of this, and what has no price is counted at what its dividends say it's worth. Null when nothing of theirs pays anything. */
export function startOf(m: Pick<Answer, 'investments' | 'kept'>, r: Pick<Dividends, 'payers' | 'left'>, me: string): { worth: number; yield: number; year: number } | null {
  const year = yearly(r.payers); if (!year) return null; const others = new Set([...m.kept.filter((i) => i.owner !== me).map((i) => i.id), ...r.payers.filter((p) => !p.own).map((p) => p.item)]);
  const held = (m.investments?.currency === 'GBP' ? m.investments.holdings : []).filter((h) => !(h.id && others.has(h.id)) && !r.left.includes(h.name)), priced = held.filter((h) => h.value !== null), known = new Set(priced.map((h) => h.id));
  const worth = priced.reduce((n, h) => n + h.value!, 0) + own(r.payers).filter((p) => p.yield && !known.has(p.item) && (held.some((h) => h.id === p.item) || !priced.length)).reduce((n, p) => n + p.year / p.yield! * 100, 0);
  return worth > 0 ? { worth, yield: year / worth * 100, year } : null;
}
/** How fast it's taken to grow: as they've said, or as theirs have, or not at all. */
export const growing = (p: Pick<Plan, 'growth'>, theirs: number | null) => p.growth ?? theirs ?? 0;
export const percent = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n).toLocaleString(LOCALE, { maximumFractionDigits: 1 })}%`;
/** "On these sums, £100 a month comes in about 11 years." `goal` is a month's. */
export const reachSaid = (goal: number, reach: number | null): [figure: string, of: string] => reach === null ? ['Not reached', `${pounds(goal)} a month, on these sums`] : !reach ? ['Already there', `what you hold pays ${pounds(goal)} a month`] : [`About ${reach === 1 ? 'a year' : `${reach} years`}`, `until ${pounds(goal)} a month, on these sums`];

/* ---- ISAs ---- */
export interface IsaYear { start: number; name: string; from: string; to: string; paid: number; cash: number; shares: number; unsaid: number; all: Cash[] }
/** What they've said they've paid into ISAs, a tax year at a time, this one first and always there. Only theirs count: an allowance is one person's. */
export function isaYears(kept: readonly Cash[], me: string, today: string): IsaYear[] {
  const mine = kept.filter((i) => i.data.kind === 'isa' && i.owner === me && i.data.currency === 'GBP' && !!i.allDay), now = taxYearOf(today).start, of = (i: Cash) => taxYearOf(i.allDay!).start;
  return [...new Set([now, ...mine.map(of).filter((y) => y < now).sort((a, b) => b - a)])].map((start) => { const all = mine.filter((i) => of(i) === start).sort((a, b) => a.allDay! < b.allDay! ? 1 : a.allDay! > b.allDay! ? -1 : a.created < b.created ? 1 : -1), paid = (is: (c?: string) => boolean) => all.reduce((n, i) => n + (is(i.data.category) ? Math.max(0, i.data.amount) : 0), 0), cash = paid((c) => c === 'cash'), shares = paid((c) => c === 'shares'), whole = paid(() => true); return { ...taxYear(start), paid: whole, cash, shares, unsaid: whole - cash - shares, all }; });
}
/** "£6,400 left until 5 April." */
export function isaLeft(paid: number, allowance: number | null, to: string, today: string): { figure: string; of: string; more?: string } {
  if (allowance === null) return { figure: pounds(paid), of: 'paid in so far', more: 'This year’s allowance isn’t known here yet.' }; const left = allowance - paid;
  return left > 0 ? { figure: pounds(left), of: `left to pay in until ${dateName(to, today)}` } : left === 0 ? { figure: 'All of it', of: 'this tax year’s allowance is used', more: `The next starts on ${dateName(addDays(to, 1), today)}.` } : { figure: pounds(-left), of: 'more than the allowance', more: 'Check with your providers what to do.' };
}
export const ISA = { cash: 'Cash ISA', shares: 'Stocks and shares ISA' } as const;
export const isaKind = (i: Cash) => i.data.category === 'cash' || i.data.category === 'shares' ? ISA[i.data.category] : i.title;
