// What Money's own sheet holds while someone writes down a payment, an account or an investment, what's wrong with it, and
// the item it becomes. Bills and subscriptions are the shared sheet's (parts/add.tsx). Pure.
import type { Item, ItemData, NewItem } from '@inflite/contract';
import { amountOf } from '../../parts/draft.ts';
import { dayAt, isDay, unitsOf } from '../../parts/words.ts';
import type { Cash } from './sums.ts';

export type Form = 'payment' | 'account' | 'holding';
type Interest = NonNullable<ItemData['money']['interest']>;
/** What an account may say it earns, and what it's held in. `rest` is the rate over `limit`; `every` and `from`, when it's paid and the first day. */
interface Saving { rate: string; over: boolean; limit: string; rest: string; every: '' | NonNullable<Interest['paid']>['every']; from: string; end: boolean; held: '' | NonNullable<ItemData['money']['held']> }
export type Draft = { kind: Form; name: string; amount: string; currency: string; /** money in; or an account that's overdrawn, or a card that's owed on */ other: boolean; day: string; account: string; units: string; cost: string; symbol: string } & Saving
export const formOf = (i: Cash): Form | null => i.data.kind === 'payment' || i.data.kind === 'income' ? 'payment' : i.data.kind === 'account' || i.data.kind === 'holding' ? i.data.kind : null;
export const blank = (kind: Form, today: string, currency = 'GBP'): Draft => ({ kind, name: '', amount: '', currency, other: false, day: today, account: '', units: '', cost: '', symbol: '', rate: '', over: false, limit: '', rest: '', every: '', from: today, end: false, held: '' });
const typed = (minor: number, currency: string) => { const u = unitsOf(currency), v = Math.abs(minor) / u; return v.toFixed(Number.isInteger(v) ? 0 : Math.log10(u)); };
export function draftOf(i: Cash, zone: string): Draft {
  const d = i.data, kind = formOf(i) ?? 'payment', n = d.interest;
  return { kind, name: i.title, amount: typed(d.amount, d.currency), currency: d.currency, other: kind === 'payment' ? d.amount > 0 : kind === 'account' && d.amount < 0, day: i.allDay ?? dayAt(zone, i.starts ?? i.updated), account: d.account ?? '', units: d.units === undefined ? '' : String(d.units), cost: d.cost === undefined ? '' : typed(d.cost, d.currency), symbol: d.symbol ?? '',
    rate: n ? String(n.rate) : '', over: !!n?.above, limit: n?.above ? typed(n.above.limit, d.currency) : '', rest: n?.above ? String(n.above.rate) : '', every: n?.paid?.every ?? '', from: n?.paid?.on ?? dayAt(zone, i.updated), end: !!n?.paid?.end, held: d.held ?? '' };
}
/** "52", "1,250.5"; null when it isn't a number of anything. */
export function unitsFrom(s: string): number | null { const t = s.trim(); if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d{1,10})?$/.test(t) || !/\d/.test(t)) return null; const n = Number(t.replaceAll(',', '')); return n > 0 && n < 1e12 ? n : null; }
/** "4.25", "4.25%"; null when it isn't a rate anything could have. */
export function rateFrom(s: string): number | null { const t = s.trim().replace(/\s*%$/, ''); if (!/^(?:\d+\.?\d*|\.\d+)$/.test(t)) return null; const n = Number(t); return n <= 100 ? n : null; }
/** Whether anything's been said of interest: its rate, or anything that means nothing without one. */
export const earns = (d: Draft) => d.kind === 'account' && !d.other && !!(d.rate.trim() || d.over || d.every);
/** What it earns, as far as it can be read: for a line that says what it comes to while it's typed. */
export function savingOf(d: Draft): Interest | undefined {
  const rate = rateFrom(d.rate); if (!earns(d) || rate === null) return undefined; const limit = amountOf(d.limit, d.currency), rest = rateFrom(d.rest);
  return { rate, ...(d.over && limit && rest !== null ? { above: { limit, rate: rest } } : {}), ...(d.every && isDay(d.from) ? { paid: { on: d.from, every: d.every, ...(d.end ? { end: true } : {}) } } : {}) };
}
export type Wrong = Partial<Record<keyof Draft, string>>;
/** Whether how many there are comes from what was bought and sold, so it isn't theirs to type. */
export const bought = (i?: Cash) => !!i?.data.trades?.length;
/** `live`: its worth comes from its price, so it isn't asked for. `of`: what's being changed. */
export function wrongWith(d: Draft, today: string, live = false, of?: Cash): Wrong {
  const w: Wrong = {}, n = amountOf(d.amount, d.currency), number = 'Write it as a number, like 42.10.';
  if (!d.name.trim()) w.name = d.kind === 'payment' ? 'Who was it to or from?' : 'Give it a name.';
  if (!live) { if (d.amount.trim() && n === null) w.amount = number; else if (n === null || d.kind === 'payment' && !n) w.amount = d.kind === 'payment' ? 'How much was it?' : d.kind === 'account' ? 'How much is in it?' : 'What’s it worth?'; if (!isDay(d.day)) w.day = 'Choose a day.'; else if (d.day > today) w.day = 'That day hasn’t come yet.'; }
  if (d.kind === 'holding') { if (!bought(of) && unitsFrom(d.units) === null) w.units = 'How many units? Write it as a number, like 52 or 10.5.'; const c = amountOf(d.cost, d.currency); if (c === null) w.cost = d.cost.trim() ? number : 'What did you pay for all of it? Write 0 if it was nothing.'; }
  if (earns(d)) { const like = 'Write it as a per cent, like 4.25.'; if (rateFrom(d.rate) === null) w.rate = d.rate.trim() ? like : 'What’s the rate? Write 0 if there’s none.'; if (d.over) { if (!amountOf(d.limit, d.currency)) w.limit = d.limit.trim() ? 'Write an amount more than nothing, like 1,000.' : 'Over how much?'; if (rateFrom(d.rest) === null) w.rest = like; } if (d.every && !isDay(d.from)) w.from = 'Choose a day.'; }
  return w;
}
function dataOf(d: Draft): Cash['data'] {
  const n = amountOf(d.amount, d.currency) ?? 0, account = d.account.trim() || undefined;
  return d.kind === 'payment' ? { kind: d.other ? 'income' : 'payment', amount: d.other ? n : -n, currency: d.currency, payee: d.name.trim(), account }
    : d.kind === 'account' ? { kind: 'account', amount: d.other ? -n : n, currency: d.currency, ...(earns(d) ? { interest: savingOf(d) } : {}), ...(d.held && !d.other ? { held: d.held } : {}) } : { kind: 'holding', amount: n, currency: d.currency, units: unitsFrom(d.units) ?? 0, cost: amountOf(d.cost, d.currency) ?? 0, symbol: d.symbol.trim().toUpperCase() || undefined, account };
}
export const itemFrom = (d: Draft): NewItem => ({ type: 'money', title: d.name.trim(), allDay: d.day, data: dataOf(d) });
/** Only what's different. A holding always goes with how many and what they cost together: neither means anything without the other. (With buys and sales, how many is theirs to say, and is never sent.) */
export function patchFrom(d: Draft, was: Item & Cash, zone: string, live = false): { title?: string; allDay?: string | null; starts?: null; data?: Record<string, unknown> } | null {
  const now = dataOf(d), had = draftOf(was, zone), data: Record<string, unknown> = {}, held = d.kind === 'holding', own = !bought(was), both = own ? { units: now.units, cost: now.cost } : { cost: now.cost }, counts = own && d.units !== had.units || d.cost !== had.cost;
  if (live) { if (counts) Object.assign(data, both); return Object.keys(data).length ? { data } : null; }
  for (const k of ['kind', 'amount', 'currency', 'payee', 'account', 'symbol'] as const) if (now[k] !== was.data[k] && !(k === 'payee' && d.name === had.name) && !(k === 'account' && d.kind === 'account')) data[k] = now[k] ?? null; if (d.kind === 'account' && !d.other) { if (JSON.stringify(now.interest) !== JSON.stringify(savingOf({ ...had, other: false }))) data.interest = now.interest ?? null; if (d.held !== had.held) data.held = d.held || null; } if (held && (counts || own && Object.keys(data).length)) Object.assign(data, both);
  const out = { ...(d.name.trim() !== was.title ? { title: d.name.trim() } : {}), ...(d.day !== had.day || (data.amount !== undefined && !was.allDay && d.kind !== 'payment') ? { allDay: d.day, ...(was.starts ? { starts: null } : {}) } : {}), ...(Object.keys(data).length ? { data } : {}) }; return Object.keys(out).length ? out : null;
}

/* ---- a statement, from its file ---- */
/** The text in a file from a bank: most are UTF-8, some are what Windows used to write. Null when it's too long to read in one go. */
export function textOf(bytes: Uint8Array): string | null {
  if (bytes.length > 6_000_000) return null; const enc = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : ''; let s: string;
  if (enc) s = new TextDecoder(enc).decode(bytes); else try { s = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { s = new TextDecoder('windows-1252').decode(bytes); }
  return s.length > 3_000_000 ? null : s;
}
