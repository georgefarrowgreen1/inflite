// What's on the pages inside Money, for the app to draw: bills, what's taken by itself, what's gone in and out, accounts, and where it goes. Every amount has been put into words by the web's own sums before it gets here
// (../screens/money/**), so nothing's added up twice. One large figure, one picture at most, and then rows. Pure.
import { list, quietly } from './bits.ts';
import { addsOf } from './money-paper.ts';
import type { Page } from './page-bits.ts';
import type { Act, Face, Part, Row } from './paper.ts';
import type { PurseMonths, PurseTop, PurseWent } from './parts-purse.ts';

export const UP = { href: '/money', label: 'Money' };
/** A line of Money's: what it's pressed for is its own sheet. */
export interface Lined { id: string; title: string; detail: string; amount: string; late?: boolean; face?: Face; /** says it's paid, or has come */ pay?: string }
export interface Around { guest: boolean; notes: Part[] }
const add = (o: Around): Pick<Page, 'acts'> => ({ acts: [{ id: 'add', label: 'Add', glyph: 'plus', acts: addsOf(o.guest) }] }), top = (x: PurseTop): Part => ({ id: 'top', k: 'purseTop', ...x });
/** Nothing of it yet: what there would be, and the one thing to do about it. */
const nothing = (title: string, text: string, acts: Act[]): Part => ({ id: 'none', k: 'deepSay', title, text, ...(acts.length ? { acts } : {}) }), go = (id: string, label: string): Act => ({ id, label, kind: 'go' });
/** (pulled to the right, it's paid: the same as its sheet's own button) */
const rowOf = (x: Lined): Row => ({ id: `line:${x.id}`, title: x.title, ...(x.detail ? { detail: x.detail } : {}), end: x.amount, ...(x.face ? { face: x.face } : {}), ...(x.late ? { tone: 'late' } : {}), press: `open:${x.id}`, ...(x.pay ? { right: { id: `pay:${x.id}`, label: x.pay, glyph: 'check' } } : {}) });
const page = (title: string, o: Around, parts: Part[]): Page => ({ title, look: 'plain', up: UP, ...add(o), parts: [...o.notes, ...parts] });

export interface Standing { id: string; title: string; detail: string; face?: Face }
export interface BillsIn extends Around { /** what's to pay before the month ends, and anything of it in another currency */ toPay: string; also?: string; due: Lined[]; /** what's been said to be paid since this was opened */ paid: Lined[]; between: Standing[]; mail: boolean }
export function billsPaper(o: BillsIn): Page {
  const none = !o.due.length; return page('Bills', o, [
    ...(none && !o.paid.length ? [nothing('Nothing’s due', `Bills you add${o.mail ? ', or that come in your mail,' : ''} are here until they’re paid.`, [go('add:bill', 'Add a bill')])] : [top({ value: o.toPay, unit: 'to pay', text: `${o.also ? `and ${o.also}, ` : ''}before the month ends` })]),
    ...list('due', o.due.map(rowOf)), ...list('paid', o.paid.map((x) => ({ id: `paid:${x.id}`, title: x.title, end: x.amount, glyph: 'check', tone: 'past', press: `open:${x.id}` })), { title: 'Paid' }),
    ...list('between', o.between.map((b) => ({ id: `between:${b.id}`, title: b.title, detail: b.detail, ...(b.face ? { face: b.face } : { glyph: 'people' }), press: `see:${b.id}` })), { title: 'Between you' })]);
}

export interface SubsIn extends Around { all: Lined[]; /** what they come to, where any says how often */ month: string; year: string; about: boolean; /** how many don't say how often */ unsaid: number }
export function subsPaper(o: SubsIn): Page {
  return page('Subscriptions', o, !o.all.length ? [nothing('No subscriptions yet', 'Add what’s taken by itself, and see what it all comes to over a year.', [go('add:subscription', 'Add a subscription')])] : [
    top(o.month ? { ...(o.about ? { before: 'About' } : {}), value: o.month, unit: 'a month', text: `${o.about ? 'About ' : ''}${o.year} a year` } : { value: String(o.all.length), unit: o.all.length === 1 ? 'subscription' : 'subscriptions' }), ...list('all', o.all.map(rowOf)),
    ...quietly('unsaid', o.unsaid > 0 && `${o.unsaid === 1 ? 'One doesn’t' : `${o.unsaid} don’t`} say how often${o.month ? `, so ${o.unsaid === 1 ? 'it isn’t' : 'they aren’t'} in that` : ''}.`)]);
}

export interface AccountsIn extends Around { total: string; /** what they earn in a year, worked out */ earns: string; asked: { id: string; title: string; ask: string }[]; all: Lined[]; isa: string | null }
export function accountsPaper(o: AccountsIn): Page {
  const isa = list('isa', o.isa === null ? [] : [{ id: 'isa', title: 'ISA', detail: o.isa, glyph: 'library', href: '/money/isa' }]);
  return page('Accounts', o, !o.all.length ? [nothing('No accounts yet', `Write down a balance${o.guest ? '' : ', or read a statement that has one'}.`, [...(o.guest ? [] : [{ id: 'statement', label: 'Read a statement' }]), go('add:account', 'Add an account')]), ...isa] : [
    top({ value: o.total, text: 'in your accounts', ...(o.earns ? { side: [{ id: 'earns', value: `About ${o.earns}`, label: 'interest a year' }] } : {}) }),
    ...list('asked', o.asked.map((a) => ({ id: `asked:${a.id}`, title: a.title, detail: a.ask, glyph: 'clock', acts: [{ id: `balance:${a.id}`, label: 'Change the balance' }] }))), ...list('all', o.all.map(rowOf)), ...isa]);
}

export interface PaymentsIn extends Around { /** which currency it's of, where there's more than one */ currencies: string[]; currency: string; months: PurseMonths | null; /** what it went on, once the sums are sure */ went: PurseWent | null; /** and what that page says, where there's no strip to show */ goes: string; toPay: string; round: string; /** the latest of them by month, newest first */ all: { id: string; name: string; rows: Lined[] }[]; /** there are older ones than are sent */ more: boolean }
export function paymentsPaper(o: PaymentsIn): Page {
  const some = o.all.length > 0, bare = !some && !o.months, read: Row[] = o.guest ? [] : [{ id: 'read', title: 'Read a statement', glyph: 'file', press: 'statement' }];
  return page('In and out', o, [
    ...(o.currencies.length > 1 ? [{ id: 'currency', k: 'choose', label: 'Currency', on: o.currency, items: o.currencies.map((c) => ({ id: c, label: c })) } satisfies Part] : []), ...(o.months ? [{ id: 'months', k: 'purseMonths', ...o.months } satisfies Part] : []), ...(o.went ? [{ id: 'went', k: 'purseWent', ...o.went } satisfies Part] : []),
    ...(bare ? [nothing('No payments yet', o.guest ? 'Payments you write down are here.' : 'A statement from your bank fills this in. Nothing’s added twice, however often you read one.', [o.guest ? go('add:payment', 'Add a payment') : go('statement', 'Read a statement')])] : []),
    ...list('ways', [...(o.toPay ? [{ id: 'bills', title: 'Bills', end: `${o.toPay} to pay`, href: '/money/bills' }] : []), ...(o.went || o.goes ? [{ id: 'goes', title: 'Where it goes', ...(o.went ? {} : { detail: o.goes }), href: '/money/spent' }] : []), ...(o.round ? [{ id: 'round', title: o.round, press: 'round' }] : []), ...(bare ? [] : read)]),
    ...o.all.flatMap((g) => list(`in:${g.id}`, g.rows.map((x) => rowOf(x)), { title: g.name })), ...quietly('older', o.more && 'These are the latest 60. Older ones are in Library: search for who they were to.')]);
}

/* ---- what comes round ---- */
export interface Rounds { key: string; title: string; detail: string }
/** The sheet of them: each with what can be done about it. */
export function roundPaper(all: Rounds[]): Page {
  return { title: 'Payments that come round', look: 'plain', shape: 'c', parts: all.length ? [...list('round', all.map((r) => ({ id: `round:${r.key}`, title: r.title, detail: r.detail, acts: [{ id: `auto:${r.key}`, label: 'Subscription' }, { id: `bill:${r.key}`, label: 'Bill' }, { id: `not:${r.key}`, label: 'Not this' }] }))), ...quietly('from', 'These are worked out from the payments you’ve read in from statements.')] : quietly('all', 'That’s all of them.') };
}

/* ---- where it goes ---- */
/** A page of its own for one colour: an address is only letters and figures, and a sort's name may be anything. */
export const sortHref = (id: string): string => /^[\w.:~-]+$/.test(id) && !['new', 'ask', 'mail'].includes(id) ? `/money/spent/${id}` : `/money/spent?of=${encodeURIComponent(id)}`;
export const goneRow = (x: Omit<Lined, 'face' | 'pay'>): Row => ({ id: `gone:${x.id}`, title: x.title, ...(x.detail ? { detail: x.detail } : {}), end: x.amount, press: `sort:${x.id}` });
