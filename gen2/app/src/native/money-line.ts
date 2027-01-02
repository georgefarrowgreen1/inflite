// One bill, subscription, payment or account on a sheet of its own, for the app to draw: what it comes to, large; who shares it, with a line between two that a finger pulls; and then only what there is to say of it. The facts are those
// of the web's own sheet for it (../screens/money/sheets.tsx), and who pays what is its sums (../screens/money/shares.ts). Pure.
import { cap, count, dayName, dayShort, money, repeatName, within } from '../parts/words.ts';
import { offSaid, splitName } from '../screens/money/before.ts';
import { sharesOf, type Share } from '../screens/money/shares.ts';
import { costOf, signed, type Cash } from '../screens/money/sums.ts';
import { list, quietly } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Act, Face, Part, Row } from './paper.ts';
import { HANDS, type PurseBill, type PurseSplit, type PurseStop } from './parts-purse.ts';

type Data = Cash['data']; const three = (n: number) => Math.round(n * 1000) / 1000;
/** In the small units there are: the steps a line can go by, which are sums people say. */
const STEPS = [1, 5, 10, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000];
const stepFor = (total: number): number => { for (let by = 1; ; by *= 10000) { const s = STEPS.find((n) => total / (n * by) <= HANDS - 4); if (s) return s * by; } };
/** Every place the line between two can be let go: round sums for the first of them, what it is now, and even. None where there's nothing to share between two. */
export function handOf(d: Data, pair: [string, string], names: [string, string]): PurseSplit['hand'] {
  const total = Math.abs(d.amount), now = sharesOf(d.amount, d.split ?? [], d.shares), its = now.find((s) => s.who === pair[0])?.amount; if (total < 2 || its === undefined || d.split?.length !== 2) return undefined;
  const even = sharesOf(d.amount, d.split).find((s) => s.who === pair[0])!.amount, by = stepFor(total), far = (n: number, x: number) => Math.abs(n - x) > by / 3, all = [its, ...(far(its, even) ? [even] : [])]; for (let n = by; n < total; n += by) if (far(n, its) && far(n, even)) all.push(n);
  // (a round sum that's nearly what it is now, or nearly even, gives way to that)
  const says = (n: number) => money(n, d.currency), verb = d.amount > 0 ? 'get' : 'pay', stops = all.sort((a, b) => a - b).map((n): PurseStop => ({ id: String(n), part: Math.round(n / total * 1e5) / 1e5, values: [says(n), says(total - n)], said: `${names[0]} ${verb} ${says(n)}, ${names[1]} ${verb}s ${says(total - n)}`, ...(n === even ? { even: true } : {}) }));
  return stops.length < 2 ? undefined : { press: 'split', rest: String(its), stops };
}
/** What's kept for the place it was let go at. Even needs nothing kept, as on the web. Null: it isn't one of them. */
export function letGo(d: Data, pair: [string, string], at: string | undefined): { shares: Share[] | null } | null {
  const total = Math.abs(d.amount), n = Number(at); if (at === undefined || !/^\d+$/.test(at) || d.split?.length !== 2 || !pair.every((w) => d.split!.includes(w)) || n < 0 || n > total) return null;
  return { shares: n === sharesOf(d.amount, d.split).find((s) => s.who === pair[0])!.amount ? null : [{ id: pair[0], amount: n }, { id: pair[1], amount: total - n }] };
}
/** Whoever's looking first, so that theirs is the gold one. */
export const pairOf = (split: readonly string[], mine: string): [string, string] => { const [a = '', b = ''] = split; return b === mine ? [b, a] : [a, b]; };

export interface LineIn {
  item: Cash; form: 'payment' | 'holding' | 'account' | null; today: string; mine: string; /** why it can't be changed here, or null */ fixed: string | null; face: Face;
  /** everybody it could be shared with, whoever's looking among them */ people: { id: string; name: string; pic?: string }[]; names: (id: string) => string;
  /** the day it was paid on, where they are */ paidOn?: string; /** an account: how old its balance is */ from?: string; /** and what it earns and is held in */ saves: [string, string][]; /** what a payment was for; undefined while that's found out */ sort?: string | null;
  /** it's theirs to say that it's paid */ pay?: string; /** what somebody else is said to have done: “Ben paid it”, by who */ others: { id: string; label: string }[]; /** it can go in a space that somebody else is in */ share: boolean;
  /** it came to something else last time */ last?: string; /** putting by for it */ by?: { text: string; on: boolean }; /** what it's been before, newest first, all of that in a line, and how many more there look to be */ past: { id: string; title: string; detail: string; amount: string }[]; pastSaid: string; maybe: number;
  why?: { text: string; undo: boolean }; /** who can see it */ seen: string; /** what's said before it goes */ goes: string;
}
/** The line under its name: when it's due, was paid or is taken. */
function whenOf({ item: { data: d, allDay }, form, today, paidOn, from }: LineIn): { text: string; late?: true } {
  const into = d.amount > 0, on = (day: string) => within(dayName(day, today));
  if (form === 'account') return { text: from ?? 'Account' }; if (form === 'payment') return { text: allDay ? cap(on(allDay)) : into ? 'Money in' : 'Money out' }; if (paidOn) return { text: `${into ? 'Came' : 'Paid'} ${on(paidOn)}` };
  return !d.due ? { text: 'No day on it' } : d.kind === 'subscription' ? { text: `Next taken ${on(d.due)}` } : d.due < today ? { text: `${into ? 'Was to come' : 'Was due'} ${on(d.due)}`, late: true } : { text: `${into ? 'Comes' : 'Due'} ${on(d.due)}` };
}
export function linePaper(o: LineIn): Page {
  const { item, form, today, mine, fixed } = o, d = item.data, bill = d.kind === 'bill' || d.kind === 'subscription', may = fixed === null, into = d.amount > 0, says = (n: number) => money(n, d.currency), cost = costOf(item), split = d.split ?? [], when = whenOf(o), sub = d.kind === 'subscription';
  const pair = split.length === 2 ? pairOf(split, mine) : null, its = sharesOf(d.amount, split, d.shares), order = pair ?? [...split].sort((a, b) => Number(b === mine) - Number(a === mine)), total = Math.abs(d.amount), bad = split.length ? offSaid(d) : '', face = (id: string) => o.people.find((p) => p.id === id);
  const hand = may && pair && !bad ? handOf(d, pair, [o.names(pair[0]), o.names(pair[1])]) : undefined, change: Act = { id: 'who', label: 'Who shares it' };
  const shared: PurseSplit | undefined = split.length > 1 && total ? { name: splitName(d), ...(bad ? { bad } : {}), ...(hand ? { hand } : {}), ...(may ? { change } : {}), people: order.map((id) => { const n = its.find((s) => s.who === id)?.amount ?? 0, pic = face(id)?.pic; return { id, name: o.names(id), ...(pic ? { pic } : {}), value: says(n), part: three(n / total) }; }) } : undefined;
  const head: PurseBill = { face: o.face, text: when.text, ...(when.late ? { late: true } : {}), value: form === 'account' ? signed(d.amount, d.currency) : says(d.amount), ...(into && form !== 'account' ? { unit: 'in' } : {}), ...(shared ? { split: shared } : {}) };
  const row = (id: string, title: string, end: string | undefined, press?: string): Row => ({ id: `fact:${id}`, title, ...(end ? { end } : {}), ...(press && may ? { press } : {}) }), long = (id: string, title: string, detail: string, press?: string): Row => ({ id: `fact:${id}`, title, detail, ...(press && may ? { press } : {}) });
  const facts: Row[] = [
    ...(bill ? [row('repeats', 'Repeats', d.repeat && d.due ? repeatName(d.repeat, d.due, today) : 'Never', 'change')] : []), ...(d.account ? [row('account', bill ? 'Paid from' : 'Account', d.account, 'change')] : []), ...(sub ? [row('how', 'Paid how', 'Taken by itself')] : []),
    ...(cost && d.repeat!.every !== 'year' ? [row('year', 'Over a year', `${cost.about ? 'About ' : ''}${says(cost.year)}`)] : []), ...(form === 'payment' ? o.sort === undefined ? [] : [row('kind', 'What it was for', o.sort ?? 'Not sorted', 'sort')] : d.category ? [row('kind', 'Kind', d.category)] : []), ...(d.payee && d.payee !== item.title ? [long('payee', into ? 'Comes from' : 'To', d.payee)] : []),
    ...o.saves.map(([title, text], i) => text.length > 24 ? long(`saves:${i}`, title, text, 'change') : row(`saves:${i}`, title, text, 'change')), ...(bill && may && !split.length && o.people.length > 1 && item.space !== 'me' ? [row('split', 'Split it between you', undefined, 'split:who')] : bill && may && item.space === 'me' && o.share ? [row('split', 'Share it, to split it', undefined, 'share')] : [])];
  const asks: Row[] = [...(o.last && may ? [{ id: 'last', title: `It was ${o.last} last time`, acts: [{ id: 'last:use', label: `Use ${o.last} from now on` }] }] : []), ...(o.by && may ? [{ id: 'by', title: o.by.text, acts: [o.by.on ? { id: 'by:stop', label: 'Stop' } : { id: 'by:do', label: 'Do that' }] }] : []), ...(o.maybe && may ? [{ id: 'maybe', title: `${count(o.maybe, 'earlier payment')} ${o.maybe === 1 ? 'looks' : 'look'} like this ${d.kind}`, acts: [{ id: 'past', label: 'See them' }] }] : []), ...(o.why ? [{ id: 'why', title: o.why.text, ...(o.why.undo ? { acts: [{ id: 'why:undo', label: 'Undo' }] } : {}) }] : [])];
  const owed = (d.owed ?? []).map((x, i): Row => ({ id: `owed:${i}`, title: `${x.who === mine ? 'You owe' : `${o.names(x.who)} owes`} ${x.to === mine ? 'you' : o.names(x.to)}`, detail: `Since ${dayShort(x.on, today)}`, end: says(x.amount) })), href = `/item/${encodeURIComponent(item.id)}`;
  const more: Act[] = [...(may ? [{ id: 'change', label: 'Change', glyph: 'edit' }] : []), ...o.others.map((x) => ({ id: `by:${x.id}`, label: x.label, glyph: 'check' })), ...(may && split.length > 1 ? [{ id: 'who', label: 'Who shares it', glyph: 'people' }] : []), { id: 'history', label: 'Its history and links', glyph: 'clock', href }, ...(may ? [{ id: 'remove', label: 'Remove', glyph: 'bin', kind: 'danger' as const, sure: { title: `Remove “${item.title}”?`, detail: o.goes, label: 'Remove it' } }] : [])];
  const main: Act | null = o.pay ? { id: 'pay', label: o.pay, kind: 'go' } : may ? { id: 'change', label: form === 'account' ? 'Change the balance' : 'Change', kind: 'go' } : null, menu: Act = { id: 'more', label: 'More', glyph: 'more', acts: main?.id === 'change' ? more.filter((a) => a.id !== 'change') : more };
  return { title: item.title, look: 'plain', shape: 'f', parts: [{ id: 'bill', k: 'purseBill', ...head } satisfies Part, ...list('asks', asks), ...list('facts', facts), ...list('owed', owed, { title: 'Still owed' }), ...list('past', o.past.map((p) => ({ id: `past:${p.id}`, title: p.title, detail: p.detail, end: p.amount, href: `/item/${encodeURIComponent(p.id)}` })), { title: 'Earlier payments', fold: o.pastSaid }),
    ...quietly('fixed', fixed), ...quietly('seen', o.seen), { id: 'foot', k: 'acts', acts: [menu, ...(main ? [main] : [])] }] };
}
