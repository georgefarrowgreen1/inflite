// What's said of Money's sums (packages/purse), in every state there is: the figure and its words, a sort's, a cost that's being tried, the year's, what's ahead, and
// the one thing there is to offer or to ask. Pure, and the one place these are written, so that two pages can't say one thing two ways.
import type { Ahead, Due, Income, Offer, Purse, Sort, Tried } from '@inflite/purse';
import { cap, dateName, dayShort, daysFrom, listOf, money, monthName, unitsOf, weekdayName } from '../../parts/words.ts';

/** "the 31st", for a day that's near enough for its month to go without saying. */
export const nth = (day: string) => { const n = Number(day.slice(8)); return `the ${n}${n > 10 && n < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`; };
/** So much a day, as it's said: to the nearest pound, or to the penny under ten of them. */
export const aDay = (minor: number, currency: string) => { const one = unitsOf(currency); return money(Math.abs(minor) < 10 * one ? Math.round(minor) : Math.round(minor / one) * one, currency); };
const SMALL = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'], manyOf = (n: number) => SMALL[n] ?? String(n), low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** What's so of the last day there's anything for, where that isn't today. */
const shown = (p: Purse) => p.days.at(-1)?.on ?? p.seen, sumOf = (l: { amount: number }[]) => l.reduce((n, x) => n + x.amount, 0);
/** Until when: "tomorrow", "Thursday", "the 31st". */
const till = (day: string, today: string) => { const n = daysFrom(today, day); return n < 2 ? dayShort(day, today) : n < 7 ? weekdayName(day) : nth(day); };

/* ---- the figure ---- */
export interface Said { value: string; says: string }
/** What's left, and what it means: "£412", "about £40 a day after bills". */
export function headSaid(p: Purse, today: string): Said {
  const of = (n: number) => money(n, p.currency), value = of(p.left), day = shown(p), past = p.behind > 3 || !!p.span.waits, next = p.payday?.next;
  if (p.left < 0) return { value, says: past ? `more out than in by ${dateName(day, today)}` : `more out than in since ${nth(p.span.from)}` };
  if (past) return { value, says: `left on ${dateName(day, today)}` }; if (p.span.is === 'month' || !next) return { value, says: 'left this month' };
  if (p.have?.under) return { value, says: `left, but ${p.have.under.account} is ${of(p.have.under.amount)} overdrawn` };
  const round = p.due.filter((d) => d.is === 'regular'), bills = p.due.length > round.length || !!p.by || p.ahead.length > 0 || Object.keys(p.up).length > 0 || !!p.sorts?.some((s) => s.id === 'bills'), by = p.have && p.have.amount < p.left ? ', going by your balance' : '';
  // (everything that's been taken off it, or it would be read as all there is to spend)
  const less = [bills && 'bills', p.aside > 0 && `${of(p.aside)} put by`, round.length > 0 && `${of(sumOf(round))} that usually goes${round.length === 1 ? ` on ${nth(round[0]!.on)}` : ''}`].filter((x) => x !== false), after = less.length ? ` after ${listOf(less)}` : '';
  if (!p.rate) { const all = sumOf(p.due); return { value, says: all > 0 ? `left, with ${of(all)} of bills before ${nth(next)}` : `left until ${till(next, today)}` }; }
  if (p.rate.days <= 3) return { value, says: less.length ? `${of(p.rate.free)}${after}, until ${till(next, today)}${by}` : `left until ${till(next, today)}${by}` };
  return { value, says: `about ${aDay(p.rate.day, p.currency)} a day${after}${by}` };
}
/** What matters before payday and isn't in the sums: "€400 is due on the 28th, and £700 usually comes on the 12th." */
export const alsoSaid = (p: Purse): string => p.also.length ? `${p.also.map((x) => `${money(x.amount, x.currency)} ${x.is === 'currency' ? 'is due' : 'usually comes'} on ${nth(x.on)}`).join(', and ')}.` : '';
/** Why a payment that's still to leave is there, and when it goes. */
export function dueSaid(d: Due, today: string): string {
  const on = dayShort(d.on, today); return d.is === 'ticked' ? 'Marked paid, and not on a statement yet' : d.is === 'taken' ? `Taken ${d.on < today ? dateName(d.on, today) : on}, and not on a statement yet` : d.is === 'regular' ? `Usually goes on ${nth(d.on)}` : d.is === 'late' ? `Was due ${on}` : `Due ${on}`;
}

/* ---- what it went on ---- */
/** A sort in the middle of a sentence. One of their own keeps its capitals where it's all capitals. */
const onIt = (s: Pick<Sort, 'id' | 'label'>) => s.id === 'other' ? 'on everything else' : s.id === 'cash' ? 'in cash' : s.id === 'home' ? 'on the home' : `on ${/^.[A-Z]/.test(s.label) ? s.label : low(s.label)}`;
/** The time before this one, where it's for comparing with: by its month's name if it has one, as four weeks told by their days are a mouthful. */
export const inBefore = (name?: string) => name && !/\d/.test(name) ? `in ${name}` : 'the time before';
/** How much less or more than usual, by the same day. Within £5 or a twentieth it's the same. */
export function besideSaid(p: Purse, s: Sort): string {
  const b = s.beside; if (!b) return ''; const then = p.behind > 3 ? ' by then' : '', than = b.than === 'usual' ? `usual${then}` : `by now ${inBefore(s.was?.name)}`;
  return Math.abs(b.by) <= Math.max(5 * unitsOf(p.currency), (s.out - b.by) / 20) ? `about the same as ${than}` : `${aDay(Math.abs(b.by), p.currency)} ${b.by < 0 ? 'less' : 'more'} than ${than}`;
}
export function sortSaid(p: Purse, s: Sort, today: string): Said { const b = besideSaid(p, s); return { value: money(s.out, p.currency), says: `${onIt(s)}${p.behind > 3 || p.span.waits ? ` by ${dateName(shown(p), today)}` : ''}${b && `, ${b}`}` }; }

/* ---- trying a cost ---- */
export interface TriedSaid extends Said { /** how that is */ title: string; /** what waiting would do */ then?: string; /** what it goes by, where there's no balance to check it with */ note?: string; /** whether there's anything to be reminded of */ remind: boolean }
export function triedSaid(p: Purse, t: Tried, today: string): TriedSaid {
  const of = (n: number) => money(n, p.currency), r = p.rate!, next = p.payday!.next, over = t.cost - r.free, near = r.days <= 3, usual = p.usual === null ? '' : ` ${aDay(p.usual, p.currency)} a day is usual.`, also = t.is === 'plain' ? alsoSaid(p) : '';
  const value = over > 0 ? of(0) : near ? of(r.free - t.cost) : aDay(t.day, p.currency), until = near ? `payday ${till(next, today)}` : nth(next);
  return {
    value, says: near ? `left, if you spend ${of(t.cost)}` : `a day, if you spend ${of(t.cost)}`, remind: t.is !== 'easy', note: p.have ? undefined : `This goes by what’s come in and gone out since ${nth(p.span.from)}. There’s no balance to check it with.`,
    title: over > 0 ? `That’s ${of(over)} more than there is after bills.` : t.is === 'easy' ? `Comfortable.${usual}` : t.is === 'just' ? `Just about.${usual}` : t.is === 'tight' ? `That’s tight.${usual}` : `That leaves ${value}${near ? '' : ' a day'} until ${until}.`,
    then: [also, t.is === 'easy' || t.is === 'plain' ? '' : t.wait ? `Wait until payday on ${nth(next)} and it’s easy.` : `Payday’s ${nth(next)}.`].filter(Boolean).join(' ') || undefined,
  };
}

/* ---- the year ---- */
type Year = NonNullable<Purse['year']>; type Month = Year['months'][number];
/** "£1,750", "kept this year so far". "Kept" is only said where nothing in it may have been moved and not spent. */
export function yearSaid(p: Purse, y: Year): Said {
  const first = y.months.find((m) => m.id === y.from)?.name ?? monthName(`${y.from.slice(0, 7)}-01`), since = y.from.slice(0, 7) === `${y.months.at(-1)!.id.slice(0, 4)}-01` ? 'this year so far' : `since ${first}`;
  return { value: money(y.kept, p.currency), says: `${y.kept < 0 ? 'more out than in' : y.sure ? 'kept' : 'more in than out'} ${since}` };
}
/** One bar of it. */
export function monthKept(p: Purse, y: Year, m: Month): string {
  const k = m.kept, n = money(k ?? 0, p.currency); if (k === null) return 'No payments'; if (m.going) return `Not over yet. ${n} ${k < 0 ? 'more out than in' : 'left'} so far`;
  return `${!k ? 'As much in as out' : `${n} ${k < 0 ? 'more out than in' : y.sure ? 'kept' : 'more in than out'}`}${m.partly ? '. Only part of it is here' : ''}`;
}

/* ---- what's ahead ---- */
export const aheadSaid = (a: Ahead, today: string) => `${cap(dateName(a.on, today))}${a.is === 'yearly' ? ', once a year' : ''}`;
/** "Up £3 since October" */
export const upSaid = (u: Purse['up'][string], currency: string) => `Up ${money(u.by, currency)} since ${monthName(u.since)}`;
type Putting = NonNullable<Purse['by']>;
/** Whether it's being done: there are reminders. Otherwise it's only offered. */
export const putting = (b: Putting) => b.tasks.length > 0;
export function bySaid(b: Putting, currency: string): string {
  const each = money(b.each, currency), n = b.on.length, left = n - b.done; if (!putting(b)) return `Put ${each} by from ${n === 1 ? 'the next payday' : `each of the next ${low(manyOf(n))} paydays`} and ${b.title} would be covered.`;
  return `${each} from ${n === 1 ? 'the next payday' : 'each payday'} for ${b.title}.${n === 1 ? '' : ` ${!left ? `All ${low(manyOf(n))} done.` : `${manyOf(b.done) === 'No' ? 'None' : manyOf(b.done)} done, ${low(manyOf(left))} to go.`}`}`;
}
/** How often it comes: "the last working day", "the 25th", "every four weeks". */
export const ruleSaid = (i: Pick<Income, 'rule'>) => i.rule === 'last' ? 'the last working day' : i.rule === 'four' ? 'every four weeks' : nth(`2026-01-${String(i.rule).padStart(2, '0')}`);
export const paydaySaid = (i: Income, today: string) => `${cap(dayShort(i.next, today))}, from ${i.title}`;

/* ---- the one thing to offer, or to ask ---- */
export interface OfferSaid { text: string; then?: string; /** what the gold button says, and the other */ yes: string; no?: string }
/** `amount`: what the payment it's about came to, where the offer doesn't say. */
export function offerSaid(p: Purse, o: Offer, today: string, /** what a day comes to after the cost they thought of */ after: number | null = null, amount?: number): OfferSaid | null {
  const of = (n: number) => money(n, p.currency);
  switch (o.is) {
    case 'today': { const day = o.day ?? after, cost = o.cost !== undefined ? `You thought about ${of(o.cost)}.${day !== null && day > 0 ? ` It would leave about ${aDay(day, p.currency)} a day.` : ''}` : '', by = o.by ? `Put ${of(o.by.each)} by today for ${o.by.title}.` : ''; return by || cost ? { text: by || cost, then: by && cost || undefined, yes: 'Done' } : null; }
    case 'statement': return { text: `Your ${o.account} statement goes up to ${dateName(o.to, today)}. A newer one would bring this up to date.`, yes: 'Read a statement', no: 'Not now' };
    case 'came': return { text: `Has your pay come from ${o.income.title}?`, yes: 'It came', no: 'Not now' };
    case 'payday': return { text: o.found.length > 1 ? 'Which of these is your pay?' : 'When are you paid?', then: o.found.length > 1 ? `${listOf(o.found.slice(0, 4).map((x) => x.title), 'and')} each come round.` : 'It’s how InFlite knows what’s left a day.', yes: 'Tell InFlite', no: 'Not now' };
    case 'by': return p.by && !putting(p.by) ? { text: bySaid(p.by, p.currency), yes: 'Do that', no: 'Not now' } : null;
    case 'moved': return { text: `${of(Math.abs(o.amount))} goes to ${o.payee} each month. Is that moved to your own savings, or spent?`, yes: 'Moved', no: 'Spent' };
    case 'yearly': return { text: `${o.title} was ${amount === undefined ? 'paid' : of(Math.abs(amount))} on ${dateName(o.on, today)}. Is that once a year?`, yes: 'Yes', no: 'No' };
  }
}

/* ---- a bill that came to something else ---- */
/** "Phone was £18 this time, not £15." What reading a statement says of those it settled for more. (An older core doesn't say) */
export const changedSaid = (f: object) => ((f as { changed?: { title: string; was: number; now: number; currency: string }[] }).changed ?? []).slice(0, 3).map((x) => `${x.title} was ${money(Math.abs(x.now), x.currency)} this time, not ${money(Math.abs(x.was), x.currency)}.`).join(' ');
/** What it came to last time, where that isn't what it's down as. `kept`: what it's been, newest first. Nothing for one that's different every time. */
export const lastTime = (amount: number, kept: number[]): number | null => { const [now, before] = kept; return now === undefined || now === amount || Math.sign(now) !== Math.sign(amount) || before !== undefined && before !== amount && before !== now ? null : now; };
