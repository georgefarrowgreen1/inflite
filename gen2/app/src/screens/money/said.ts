// What's said of Money's sums (packages/purse), in every state there is: the figure and its words, a sort's, a cost that's being tried, the year's, what's ahead, and
// the one thing there is to offer or to ask. Pure, and the one place these are written, so that two pages can't say one thing two ways.
import type { Ahead, Due, Income, Offer, Purse, Sort, Tried } from '@inflite/purse';
import { addDays, cap, dateName, dayShort, daysFrom, listOf, money, monthName, unitsOf, weekdayName } from '../../parts/words.ts';

/** "the 31st", for a day that's near enough for its month to go without saying. */
export const nth = (day: string) => { const n = Number(day.slice(8)); return `the ${n}${n > 10 && n < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`; };
/** So much a day, as it's said: to the nearest pound, or to the penny under ten of them. */
export const aDay = (minor: number, currency: string) => { const one = unitsOf(currency); return money(Math.abs(minor) < 10 * one ? Math.round(minor) : Math.round(minor / one) * one, currency); };
const SMALL = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'], manyOf = (n: number) => SMALL[n] ?? String(n), low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** "the 31st", where it's near enough for that to be only one; "24 January" after that. */
export const theDay = (day: string, today: string): string => Math.abs(daysFrom(today, day)) < 28 ? nth(day) : dateName(day, today);
/** "tomorrow", "Thursday", "the 31st"; and with "on" before it, where that's wanted. */
export const dayNear = (day: string, today: string): string => { const n = daysFrom(today, day); return n < 7 && n > -2 ? dayShort(day, today) : theDay(day, today); };
export const onDay = (day: string, today: string): string => { const s = dayNear(day, today); return /^(?:today|tomorrow|yesterday)$/.test(s) ? s : `on ${s}`; };
/** An account's name, where it's a long one. */
const brief = (s: string) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > 40 ? `${t.slice(0, 39).replace(/[\ud800-\udbff]$/, '').trimEnd()}…` : t; };
const sumOf = (l: { amount: number }[]) => l.reduce((n, x) => n + x.amount, 0);

/* ---- the figure ---- */
export interface Said { value: string; says: string }
/** When payday is, or the first day after this time. */
export const nextOf = (p: Purse): string => p.payday?.next ?? addDays(p.span.to, 1);
/** Payments stop short of today, or payday's come and the pay isn't here: it's all as it was at the end of this day. */
export const asAt = (p: Purse): string | undefined => p.behind > 3 || p.span.waits ? [p.seen, p.span.to].sort()[0]! : undefined;
/** What's left, and what was put by before for a bill that's in it. */
const had = (p: Purse) => p.left - Math.min(0, p.aside), byBalance = (p: Purse) => !!p.have && !p.have.under && p.have.amount < had(p);
/** What's left once all that's known to be still to leave has: the least that either the payments or the accounts say. */
export const endOf = (p: Purse): number => (byBalance(p) ? p.have!.amount : had(p)) - sumOf(p.due) - Math.max(0, p.aside);
/** What's left, and what it means: "£412", "about £40 a day after bills". `also`: what else is said in the same breath, where there's one line for all of it. */
export function headSaid(p: Purse, today: string, also = ''): Said {
  const of = (n: number) => money(n, p.currency), value = of(p.left), at = asAt(p), until = dayNear(nextOf(p), today), pays = p.span.is === 'pay', says = (s: string): Said => ({ value, says: s }), and = also ? `, and ${also}` : '', by = byBalance(p);
  if (p.left < 0) return says(at ? `more out than in by ${dateName(at, today)}` : pays ? `more out than in since ${theDay(p.span.from, today)}` : 'more out than in this month'); if (at) return says(`left on ${dateName(at, today)}`); if (!pays) return says('left this month');
  if (p.have?.under) return says(`left, but ${brief(p.have.under.account) || 'an account'} is ${of(p.have.under.amount)} overdrawn`);
  if (!p.rate) return says(endOf(p) < 0 ? `left, with ${listOf([...(p.due.length ? [`${of(sumOf(p.due))} of bills`] : []), ...(p.aside > 0 ? [`${of(p.aside)} to put by`] : [])])} before ${until}${by ? `, and ${of(p.have!.amount)} in your accounts` : ''}` : `left until ${until}${and}`);
  // (everything that's been taken off it, or it would be read as all there is to spend)
  const round = p.due.filter((d) => d.is === 'regular'), less = listOf([...(p.bills || p.due.length > round.length ? ['bills'] : []), ...(p.aside > 0 ? [`${of(p.aside)} put by`] : [])]), one = round.length === 1 && round[0]!.on, usually = round.length ? `${of(sumOf(round))} that usually goes${one ? one < today ? ` on ${nth(one)}` : ` ${onDay(one, today)}` : ''}` : '', after = [less, usually].filter(Boolean).join(', and '), off = after ? ` after ${after}` : '', going = by ? ', going by your balance' : p.aside < 0 ? `, with ${of(p.aside)} already put by` : '';
  if (p.rate.days <= 3) return says(`${after || by ? `${of(p.rate.free)}${off}, until ${until}` : `left until ${until}`}${going}${and}`);
  return says(`about ${aDay(p.rate.day, p.currency)} a day${off}${going}${and}`);
}
/** What matters before payday and isn't in the sums: "€400 is due on the 28th, and £700 usually comes on the 12th." */
export const alsoSaid = (p: Purse, today: string): string => p.also.length ? `${p.also.map((x) => `${money(x.amount, x.currency)} ${x.is === 'currency' ? 'is due' : 'usually comes'} ${onDay(x.on, today)}`).join(', and ')}.` : '';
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
export function sortSaid(p: Purse, s: Sort, today: string): Said { const b = besideSaid(p, s), at = asAt(p); return { value: money(s.out, p.currency), says: `${onIt(s)}${at ? ` by ${dateName(at, today)}` : ''}${b && `, ${b}`}` }; }

/* ---- trying a cost ---- */
export interface TriedSaid extends Said { /** how that is */ title: string; /** what waiting would do */ then?: string; /** what it goes by, where there's no balance to check it with */ note?: string; /** whether there's anything to be reminded of */ remind: boolean }
/** What to do about one that isn't easy now: wait, where that would make it so; and when payday is, where it wouldn't. */
export const waitSaid = (next: string, today: string): string => `Wait until payday ${onDay(next, today)} and it’s easy.`, orSaid = (next: string, today: string): string => `Payday’s ${dayNear(next, today)}.`;
export function triedSaid(p: Purse, t: Tried, today: string): TriedSaid {
  const of = (n: number) => money(n, p.currency), r = p.rate!, { next } = p.payday!, over = t.cost - r.free, near = r.days <= 3, /* (whole pounds are what's compared, so they're what's said) */ usual = p.usual === null ? '' : ` ${aDay(Math.round(p.usual / 100) * 100, p.currency)} a day is usual.`, also = t.is === 'plain' ? alsoSaid(p, today) : '';
  const value = over > 0 ? of(0) : near ? of(r.free - t.cost) : aDay(t.day, p.currency);
  return {
    value, says: near ? `left, if you spend ${of(t.cost)}` : `a day, if you spend ${of(t.cost)}`, remind: t.is !== 'easy', note: p.have ? undefined : `This goes by what’s come in and gone out since ${theDay(p.span.from, today)}. There’s no up-to-date balance to check it with.`,
    title: over > 0 ? `That’s ${of(over)} more than there is${p.bills || p.due.length ? ' after bills' : ''}.` : t.is === 'easy' ? `Comfortable.${usual}` : t.is === 'just' ? `Just about.${usual}` : t.is === 'tight' ? `That’s tight.${usual}` : near ? `That leaves ${value} until payday ${onDay(next, today)}.` : `That leaves ${value} a day until ${dayNear(next, today)}.`,
    then: [also, t.is === 'easy' || t.is === 'plain' ? '' : t.wait ? waitSaid(next, today) : orSaid(next, today)].filter(Boolean).join(' ') || undefined,
  };
}

/* ---- the year ---- */
type Year = NonNullable<Purse['year']>; type Month = Year['months'][number];
/** "£1,750", "kept this year so far". "Kept" is only said where nothing in it may have been moved and not spent. */
export function yearSaid(p: Purse, y: Year): Said {
  const first = y.months.find((m) => m.id === y.from)?.name ?? monthName(`${y.from.slice(0, 7)}-01`), since = y.from.slice(0, 7) === `${y.months.at(-1)!.id.slice(0, 4)}-01` ? 'this year so far' : `since ${first}`, /* (what isn't here, or isn't all here, isn't in it) */ gone = y.months.filter((m) => m.id > y.from && !m.going && (m.kept === null || m.partly)), but = !gone.length ? '' : `, but for ${gone.length === 1 ? gone[0]!.name : `${low(manyOf(gone.length))} months`}`;
  return { value: money(y.kept, p.currency), says: `${y.kept < 0 ? 'more out than in' : y.sure ? 'kept' : 'more in than out'} ${since}${but}` };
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
  return n === 1 && !left ? `${each} for ${b.title}. Done.` : `${each} from ${n === 1 ? 'the next payday' : 'each payday'} for ${b.title}.${n === 1 ? '' : ` ${!left ? `All ${low(manyOf(n))} done.` : `${manyOf(b.done) === 'No' ? 'None' : manyOf(b.done)} done, ${low(manyOf(left))} to go.`}`}`;
}
/** How often it comes: "the last working day", "the 25th", "every four weeks". */
export const ruleSaid = (i: Pick<Income, 'rule'>) => { const [k, day] = String(i.rule).split(' '); return day ? `the ${{ last: 'last', 1: 'first', 2: 'second', 3: 'third', 4: 'fourth' }[k!]} ${weekdayName(`2026-06-0${day}`)}` : i.rule === 'last' ? 'the last working day' : i.rule === 'four' ? 'every four weeks' : nth(`2026-01-${String(i.rule).padStart(2, '0')}`); };
export const paydaySaid = (i: Income, today: string) => `${cap(dayShort(i.next, today))}, from ${i.title}`;

/* ---- the one thing to offer, or to ask ---- */
/** How often something goes. */
const everySaid = ({ every, interval: n = 1 }: { every: string; interval?: number }) => n === 1 ? `each ${every}` : `every ${low(manyOf(n))} ${every}s`;
export interface OfferSaid { text: string; then?: string; /** what the gold button says, and the other */ yes: string; no?: string }
/** `amount`: what the payment it's about came to, where the offer doesn't say. */
export function offerSaid(p: Purse, o: Offer, today: string, amount?: number): OfferSaid | null {
  const of = (n: number) => money(n, p.currency);
  switch (o.is) {
    case 'today': { const { day = 0 } = o, cost = o.cost !== undefined ? `You thought about ${of(o.cost)}.${day > 0 ? ` It would leave about ${aDay(day, p.currency)} a day.` : ''}` : '', all = o.by ? [o.by, ...(o.more ?? [])] : [], by = all.length ? `Put ${of(all.reduce((n, x) => n + x.each, 0))} by today for ${listOf(all.map((x) => x.title))}.` : ''; return by || cost ? { text: by || cost, then: by && cost || undefined, yes: 'Done' } : null; }
    case 'statement': return { text: `Your ${o.account} statement goes up to ${dateName(o.to, today)}. A newer one would bring this up to date.`, yes: 'Read a statement', no: 'Not now' };
    case 'came': return { text: `Has your pay come from ${o.income.title}?`, yes: 'It came', no: 'Not now' };
    case 'payday': return { text: o.found.length > 1 ? 'Which of these is your pay?' : 'When are you paid?', then: o.found.length > 1 ? `${listOf(o.found.slice(0, 4).map((x) => x.title), 'and')} each come round.` : 'It’s how InFlite knows what’s left a day.', yes: 'Tell InFlite', no: 'Not now' };
    case 'by': return p.by && !putting(p.by) ? { text: bySaid(p.by, p.currency), yes: 'Do that', no: 'Not now' } : null;
    case 'moved': return { text: `${of(Math.abs(o.amount))} goes to ${o.payee} ${everySaid(o)}. Is that moved to your own savings, or spent?`, yes: 'Moved', no: 'Spent' };
    case 'yearly': return { text: `${o.title} was ${amount === undefined ? 'paid' : of(Math.abs(amount))} on ${dateName(o.on, today)}. Is that once a year?`, yes: 'Yes', no: 'No' };
  }
}

/* ---- a bill that came to something else ---- */
/** "Phone was £18 this time, not £15." What reading a statement says of those it settled for more. (An older core doesn't say) */
export const changedSaid = (f: object) => ((f as { changed?: { title: string; was: number; now: number; currency: string }[] }).changed ?? []).slice(0, 3).map((x) => `${x.title} was ${money(Math.abs(x.now), x.currency)} this time, not ${money(Math.abs(x.was), x.currency)}.`).join(' ');
/** What it came to last time, where that isn't what it's down as. `kept`: what it's been, newest first. Nothing for one that's different every time. */
export const lastTime = (amount: number, kept: number[]): number | null => { const [now, before] = kept; return now === undefined || now === amount || Math.sign(now) !== Math.sign(amount) || before !== undefined && before !== amount && before !== now ? null : now; };
