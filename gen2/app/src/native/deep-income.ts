// Dividends, for the app to draw from 14 on (../screens/money/income.tsx): what's coming, what's been paid and the tax year, each a bar a month that a finger goes along. What hasn't been paid is pale, and “about”. All of it is
// worked out from what was held, in the web page's own sums (../screens/money/earn.ts), and none of it is advice. Pure.
import { dateName, monthName } from '../parts/words.ts';
import { allowanceSaid, comingMonths, dueSaid, monthAt, monthSaid, own, paidMonths, paidSaid, payerSaid, pounds, roughly, sharesSaid, taxMonths, taxYear, taxYearOf, taxYears, taxed, undatedOf, unsaidSaid, yearly, type Dividends, type Month } from '../screens/money/earn.ts';
import type { Answer } from '../screens/money/sums.ts';
import { list, quietly } from './bits.ts';
import { INK, shareOf, tell } from './deep-bits.ts';
import { along, inPounds, moreOf, parted, piece } from './held-bits.ts';
import { INVESTED, faced, topOf } from './money-alike.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { Deep } from './parts-deep.ts';

export type Side = 'coming' | 'paid' | 'tax';
export const SIDES: { id: Side; label: string }[] = [{ id: 'coming', label: 'Coming' }, { id: 'paid', label: 'Paid' }, { id: 'tax', label: 'Tax year' }];
/** Where each is. This tax year's has no year in its address, as on the web. */
export const sideAt = (side: Side, year?: number): string => `/money/income${side === 'coming' ? '' : `/${side}`}${year ? `/${year}` : ''}`;
/** How many are shown of what's expected, until they ask for the rest. */
const FEW = 6;
export interface Income {
  side: Side; /** a tax year, by the year it starts in */ year?: number | undefined; m: Answer; r: Dividends; /** some prices haven't come, so what isn't there may only not be known */ unsure: boolean; me: string; /** in London, as the tax year is */ today: string; upTo: number; /** all that's expected is shown */ every: boolean;
  /** a past year's allowance. Undefined: on its way; null: there's none that's known; `lost` and `away`: it can't be asked */ allowance?: number | null | 'lost' | 'away' | undefined; /** what isn't in it, and whose prices they are */ foot: string[]; notes: Part[];
}
const pageOf = (item: string): string => `/money/held/${encodeURIComponent(item)}`;
/** A bar for each month: what was paid, and over it what may be. */
function bars(all: Month[], o: { name: string; nothing: string; rest: number; title: string; text?: string; today: string }): Deep {
  const most = Math.max(...all.map((x) => x.paid + x.due), 1), two = all.some((x) => x.paid) && all.some((x) => x.due), was = all.some((x) => x.paid), many = (n: number, about: boolean) => about && n ? `About ${roughly(n)}` : pounds(n), rest = all[Math.max(0, o.rest)]!;
  return { mark: 'bars', name: o.name, inks: [INK.easy, null], rest: rest.on, tall: 250, axis: all.flatMap((x, i) => i % 3 ? [] : [{ at: along(i, all.length), label: monthName(x.on).slice(0, 3) }]), title: o.title, ...(o.text ? { text: o.text } : {}), scale: inPounds(0, most),
    figs: two ? [{ id: 'paid', label: 'Paid', ink: INK.easy, part: 0 }, { id: 'due', label: 'Expected', part: 1 }] : [],
    stops: all.map((x, i) => { const at = monthAt(x, o.today), says = monthSaid(x, o.nothing), sum = x.paid + x.due; return { id: x.on, at: along(i, all.length), values: [shareOf(x.paid, most), shareOf(x.due, most)], ...(two ? {} : { top: sum ? many(sum, !was) : 'None' }), foot: monthName(x.on).slice(0, 3), figs: two ? [pounds(x.paid), x.due ? many(x.due, true) : 'None'] : [], ...(x === rest ? {} : { title: at, text: says }), said: `${at}. ${says}` }; }) };
}

const BUT = { title: 'None of it is promised', text: 'Each is what it paid last year, a year on. The money comes a few weeks after the day.' };
function coming(o: Income): Part[] {
  const { r, today } = o, year = yearly(r.payers), all = comingMonths(r, today), first = all.findIndex((x) => x.due); if (!r.coming.length) return [o.unsure ? UNSURE : tell('none', 'Nothing’s expected', { text: 'Nothing you hold has paid a dividend in the last year, so there’s nothing to say of the next.' })];
  const shown = o.every ? r.coming : r.coming.slice(0, FEW), part = piece(shown, o.every ? o.upTo : FEW);
  return [...(year > 0 ? [topOf({ value: `About ${roughly(year)}`, text: 'a year, if they pay what they did last year' }), { id: 'coming', k: 'deep' as const, ...bars(all, { name: 'Dividends expected, by month', nothing: 'Nothing expected', rest: first, today, title: BUT.title, text: BUT.text }) }] : [tell('coming', BUT.title, { text: BUT.text })]),
    ...list('expected', part.shown.map((p, i): Row => ({ id: `due:${part.from + i}:${p.item}`, title: p.title, ...faced(p.item, p.title), detail: dueSaid(p, today), end: pounds(p.amount), href: pageOf(p.item) })), { title: 'Expected', ...(part.more ? moreOf('more', o.every) : {}), ...(r.coming.length > FEW && !(o.every && part.more) ? { end: { id: 'every', label: o.every ? 'Show fewer' : `All ${r.coming.length}` } } : {}) }),
    ...list('payers', r.payers.map((p): Row => ({ id: `payer:${p.item}`, title: p.title, ...faced(p.item, p.title), detail: payerSaid(p), end: roughly(p.year), href: pageOf(p.item) })), { title: 'Who pays, over a year' })];
}
const UNSURE = tell('unsure', 'Not known just now', { text: 'What these pay comes with their prices. It’s here again once they answer.' });
/** Theirs that nobody can count, as nothing says when they bought them. */
const undated = (o: Income): Part[] => list('undated', undatedOf(o.m, o.r, o.me).map((i): Row => ({ id: `undated:${i.id}`, title: i.title, ...faced(i.id, i.title), detail: `${sharesSaid(i.data.units ?? 0)}. Say when you bought it to count its dividends`, href: pageOf(i.id) })), { title: 'Not counted yet' });

function paid(o: Income): Part[] {
  const { r, today } = o, mine = own(r.got), first = mine.at(-1), all = paidMonths(r, today), year = all.reduce((n, x) => n + x.paid, 0), total = mine.reduce((n, p) => n + p.amount, 0), none = undated(o), part = piece(r.got, o.upTo);
  return [...(first ? [topOf({ value: pounds(total), text: `since ${monthName(first.on)} ${first.on.slice(0, 4)}, worked out from what you held` }), { id: 'paid', k: 'deep' as const, ...bars(all, { name: 'Dividends paid, by month', nothing: 'Nothing paid', rest: all.length - 1, today, title: `${pounds(year)} was paid over the last twelve months` }) }] : []), ...none,
    ...(r.got.length ? [...(part.from ? list('newer', [{ id: 'newer', title: 'Back to the latest', glyph: 'up', press: 'newer' }]) : []), ...list('got', part.shown.map((p, i): Row => ({ id: `got:${part.from + i}:${p.item}`, title: p.title, ...faced(p.item, p.title), detail: paidSaid(p, today), end: pounds(p.amount), href: pageOf(p.item) })), { title: 'Each dividend', ...moreOf('more', part.more) }), ...quietly('days', 'Each day is the one it went ex-dividend: whoever held it the day before is paid, a few weeks later. In pounds at today’s rate, before any tax taken abroad.')]
      : none.length ? [] : [tell('none', 'Nothing’s been paid yet', { text: 'Nothing has gone ex-dividend since you bought what you hold. What’s expected is under Coming.' })])];
}

/** The tax year it's about: the one in the address, where there is such a one, or this one. */
export const yearOf = (o: Pick<Income, 'r' | 'year' | 'today'>): { now: number; start: number; years: number[] } => { const now = taxYearOf(o.today).start, years = taxYears(o.r, now); return { now, years, start: o.year && years.includes(o.year) ? o.year : now }; };
function tax(o: Income): Part[] {
  const { r, today } = o, { now, start } = yearOf(o), past = start !== now, t = taxed(r, start), unknown = past && (o.allowance === undefined || o.allowance === 'lost' || o.allowance === 'away'), allowance = past ? typeof o.allowance === 'number' ? o.allowance : null : r.year.from === t.from ? r.year.allowance : null, is = allowanceSaid(t.outside, allowance, t.name), end = dateName(t.to, today), used = allowance ? t.outside / allowance : 0;
  const more = !unknown ? is.more : o.allowance === 'away' ? `The allowance for ${t.name} shows once you’re online.` : o.allowance === 'lost' ? `The allowance for ${t.name} can’t be looked up just now.` : '', all = taxMonths(r, start), here = all.findLastIndex((x) => x.on <= today), last = all.findLastIndex((x) => x.paid || x.due);
  const say = more ? parted(more) : { title: `${pounds(t.inside + t.outside)} was paid in ${t.name}` }, some = t.got.length > 0 || t.due > 0;
  return [topOf({ value: pounds(t.outside), text: some ? is.of : [is.of, more].filter(Boolean).join('. ') }), ...(some ? [{ id: 'tax', k: 'deep' as const, ...bars(all, { name: `Dividends in ${t.name}, by month`, nothing: past ? 'Nothing paid' : 'Nothing paid or expected', rest: past ? Math.max(0, last) : Math.max(0, here), today, ...say }) }] : []),
    ...(allowance ? [{ id: 'used', k: 'deepSplit' as const, title: 'Outside an ISA or a pension', end: pounds(allowance), items: [{ id: 'used', part: Math.min(1, used), ink: INK.easy, value: `${Math.round(used * 100)}%`, label: 'used' }] }] : []),
    { id: 'sums', k: 'deepFacts', across: 2, items: [{ id: 'inside', value: pounds(t.inside), label: 'in an ISA or a pension' }, ...(past ? [] : [{ id: 'due', value: t.due ? `About ${roughly(t.due)}` : 'Nothing', label: `more expected outside by ${end}` }])] },
    tell('worked', 'This is worked out, not from your broker', { small: true, text: 'Check it against their statement before a tax return.', ...(t.got.length ? { acts: [{ id: 'save', label: 'Save as a spreadsheet', glyph: 'file' }] } : {}) }),
    ...quietly('unsaid', t.unsaid.length > 0 && unsaidSaid(t.unsaid)), ...quietly('when', 'Each is in the year it went ex-dividend. The money comes a few weeks after, so one near 5 April may belong to the next year.'), ...quietly('nothing', !t.got.length && `Nothing was paid in ${t.name}${past ? '' : ' so far'}, so there’s nothing to save.`), ...undated(o)];
}

const PAGE = { title: 'Dividends', look: 'plain' as const, up: INVESTED }, HOME: Act = { id: 'home', label: 'Go to Investments', href: INVESTED.href };
export function incomePaper(o: Income): Page {
  const { r } = o, { start, years, now } = yearOf(o), foot = o.foot.flatMap((x, i) => quietly(`foot:${i}`, x));
  if (!r.got.length && !r.coming.length && !r.undated.length) return { ...PAGE, parts: [...o.notes, o.unsure ? UNSURE : tell('none', 'No dividends from what you hold', { text: r.left.length ? 'Nothing here is known to pay one. When something does, what’s coming and what you’ve been paid are here.' : 'None of it has paid one yet. If something starts to, what’s coming and what you’ve been paid are here.', acts: [HOME] }), ...foot] };
  const corner: Act[] = o.side === 'tax' && years.length > 1 ? [{ id: 'years', label: taxYear(start).name, acts: years.map((y) => ({ id: `year:${y}`, label: `${taxYear(y).name}${y === now ? ', this year' : ''}`, on: y === start })) }] : [], choose: Part = { id: 'side', k: 'choose', label: 'What to show', items: SIDES, on: o.side };
  return { ...PAGE, ...(corner.length ? { acts: corner } : {}), parts: [...o.notes, choose, ...(o.side === 'coming' ? coming(o) : o.side === 'paid' ? paid(o) : tax(o)), ...foot] };
}
/** They hold nothing that could pay one. */
export const holdsNone = (title: string, notes: Part[]): Page => ({ ...PAGE, title, parts: [...notes, tell('none', 'Nothing here to pay dividends yet', { text: 'Add what you hold, with its symbol. Then what it has paid you, and what it may, is worked out here.', acts: [HOME] })] });
