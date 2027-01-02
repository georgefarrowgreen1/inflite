// What Investments says of what's held: the order it's in, what it's made of, what's worth knowing, and its lines as something to read. Pure.
// Figures only: nothing here says what to do with any of it.
import type { AnswerOf, MARKETS } from '@inflite/contract';
import { cap, coins, count, dateName, dayAt, dayShort, listOf, LOCALE, money, monthName, timeAt, weekdayName } from '../../parts/words.ts';
import { many, pooled, priceSaid, type Trade } from './trades.ts';
import type { Answer, Cash, Holding } from './sums.ts';

/** What can be set beside theirs, as the contract has them. */
export const AGAINST: typeof MARKETS = { 'ISF.L': 'FTSE 100', 'VWRL.L': 'All the world', SPY: 'S&P 500' };
export type Kind = AnswerOf<'money.company'>['kind']; export type Span = 'week' | 'month' | 'year' | 'five'; export type Over = 'day' | Span;
export const HELD = { isa: 'ISA', sipp: 'Pension', gia: 'General account' } as const;
/** What it's in, and who looks after it: "ISA, Broker". */
export function accountOf(d: Cash['data'] | undefined): string | undefined { const kind = d?.held && HELD[d.held], name = d?.account; return kind && name && !name.toLowerCase().includes(kind.toLowerCase()) ? `${kind}, ${name}` : name || kind; }
/** "120 shares", "0.5 BTC", "310 units" when it has no price of its own. */
export function manySaid(n: number, symbol: string): string { const coin = /^([A-Z0-9]+)-(?:USD|GBP|EUR)$/.exec(symbol)?.[1]; return coin ? `${many(n)} ${coin}` : `${many(n)} ${symbol ? n === 1 ? 'share' : 'shares' : n === 1 ? 'unit' : 'units'}`; }
/** "0.2%", "48%": which way is said beside it. */
export function percent(n: number): string { const v = Math.abs(n); return `${v.toLocaleString(LOCALE, { maximumFractionDigits: v >= 10 ? 0 : v >= .1 || !v ? 1 : 2 })}%`; }
const way = (n: number) => n > 0 ? 'up' : 'down';

/* ---- when a price was ---- */
/** "14:20", "yesterday at 16:35", "18 December at 16:35" */
export function whenSaid(at: string, now: number, zone: string): string { const day = dayAt(zone, at), today = dayAt(zone, now); return day === today ? timeAt(zone, at) : `${dayShort(day, today)} at ${timeAt(zone, at)}`; }
/** "Priced at 14:20", and when they've stopped coming, the last there were. */
export function pricedSaid(at: string | null, stale: boolean, now: number, zone: string, one = false): string {
  if (!at) return 'No price yet'; const when = whenSaid(at, now, zone), today = /^\d\d:/.test(when);
  return stale ? `${one ? 'Its price is' : 'Prices'} from ${when}. ${one ? 'Prices' : 'They'} aren’t answering just now.` : `Priced ${today ? 'at ' : /^\d/.test(when) ? 'on ' : ''}${when}`;
}
/** The day a price is from, in a line: "today", "on 18 December". */
const dayOf = (at: string | null, now: number, zone: string) => { const today = dayAt(zone, now), on = dayShort(at ? dayAt(zone, at) : today, today); return /^\d/.test(on) ? `on ${on}` : on; };
/** What today did to a price: "Up 11p today, 1.2%". A market that's shut did it on its last day. */
export function moveSaid(change: number, percents: number | null, quoted: string, at: string | null, now: number, zone: string): string {
  const when = dayOf(at, now, zone); return !change ? `No change ${when}` : `${cap(way(change))} ${priceSaid(change, quoted)} ${when}${percents === null ? '' : `, ${percent(percents)}`}`;
}

/* ---- what it has come to ---- */
type Invested = NonNullable<Answer['investments']>;
/** Whether prices have stopped, so that these are only the last there were, or some just weren't there in time. */
export function standing(inv: Invested, all: Holding[], now: number): { old: boolean; late: boolean } {
  const priced = all.filter((h) => h.price !== null), old = inv.stale && !!inv.priced && now - Date.parse(inv.priced) > 9e5 && priced.length > 0 && priced.every((h) => h.stale); return { old, late: inv.stale && !old && all.some((h) => h.stale || h.value === null) };
}
/** "Up £42.10 today, 0.2%", or on the day it was. (Nothing is what a day comes to when no market has opened yet: it says nothing of the last one.) */
export function todaySaid(change: number, value: number, currency: string, at: string | null, now: number, zone: string): string { const was = value - change, when = dayOf(at, now, zone); return !change ? 'No change today' : `${cap(way(change))} ${money(change, currency)} ${when}${was > 0 ? `, ${percent(change / was * 100)}` : ''}`; }
/** "Since you bought: up £2,140, with £310 of dividends". Null when what some of it cost isn't known. */
export function sinceSaid(inv: Invested): string | null {
  if (inv.cost === null || !inv.value) return null; const n = inv.value - inv.cost, held = inv.holdings.filter((h) => h.value !== null), got = held.reduce((t, h) => t + (h.back ?? 0), 0);
  return `Since you bought: ${n ? `${way(n)} ${money(n, inv.currency)}` : 'worth what you paid'}${got > 0 ? `, with ${held.some((h) => h.back === null && h.price !== null) ? 'at least ' : ''}${money(got, inv.currency)} of dividends` : ''}`;
}
/** Since they bought one: by what it cost each, in what it's sold in, and `also` in pounds; or by what they paid for all of it. */
export function gainOf(h: Pick<Holding, 'units' | 'price' | 'quoted' | 'value' | 'cost' | 'currency'>, each: number | null): { by: number; said: string; also?: string } | null {
  const said = (by: number, of: number, amount: string): { by: number; said: string; also?: string } => ({ by, said: by ? `${cap(way(by))} ${amount}${of > 0 ? `, ${percent(by / of * 100)}` : ''}` : 'Worth what you paid' });
  if (each !== null && h.price !== null && h.quoted) { const by = (h.price - each) * h.units, it = said(Math.abs(by) < .005 ? 0 : by, each * h.units, money(Math.round(by * minor(h.quoted)), h.quoted)); return it.by && h.value && h.quoted !== h.currency ? { ...it, also: `That’s ${coins(Math.round(by * h.value / (h.price * h.units)), h.currency)} at today’s rate` } : it; }
  if (h.cost === undefined || h.value === null) return null; return said(h.value - h.cost, h.cost, money(h.value - h.cost, h.currency));
}
const minor = (currency: string) => 10 ** (new Intl.NumberFormat(LOCALE, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2);
/** "Not in this: Acme plc, which has no price just now." */
export const leftSaid = (names: string[]): string | null => !names.length ? null : `Not in this: ${names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${count(names.length - 2, 'other')}` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}, which ${names.length > 1 ? 'have' : 'has'} no price just now.`;

/** Core gives each its own reason: the same, of several. */
const MANY = [['it was', 'they were'], ['it’s', 'they’re'], ['they’re been', 'they’ve been'], [/\bfor it\b/, 'for them'], [/^Its/, 'Their'], [/^It comes/, 'They come']] as const;
/** What can't be drawn back, those with the same reason together. */
export function undrawn(left: AnswerOf<'money.worth'>['left']): string[] {
  const by = new Map<string, string[]>(); for (const x of left) by.set(x.why, [...by.get(x.why) ?? [], x.name]);
  return [...by].map(([why, names]) => { const some = names.length > 4 ? [...names.slice(0, 3), count(names.length - 3, 'other')] : names; return `Not in this line: ${listOf(some)}. ${(names.length > 1 ? MANY.reduce((s, [one, more]) => s.replace(one, more), why) : why).replace(/\.$/, '')}.`; });
}

/** What the line can't have in it until someone says when it was bought, which whoever `may` change it can. (What the older InFlite keeps is changed there until it has moved) */
export const undatedIn = (all: Holding[], left: AnswerOf<'money.worth'>['left'], may: (i: Cash) => boolean): Holding[] => all.filter((h) => h.item && h.symbol && h.item.source !== 'gen1-markets' && !h.item.data.trades?.length && !h.item.data.since && may(h.item) && left.some((x) => x.name === h.name));
/** One that's been sold: when, what it paid them while it was theirs (`got`, in pounds), and what it made, which null says isn't known. */
export function soldSaid(i: Cash, got: number, today: string): { detail: string; made: number | null; said: string } {
  const made = pooled(i.data.trades ?? []).made, last = i.data.trades?.filter((t) => (t.units ?? 0) < 0).map((t) => t.on).sort().at(-1); return { detail: [last && `Sold ${dateName(last, today)}`, got > 0 && `Paid you ${money(got, 'GBP')} while you had it`].filter(Boolean).join('. ') || 'You have none now', made, said: made === null ? '' : made ? `${cap(way(made))} ${priceSaid(made, i.data.quoted ?? i.data.currency)}` : 'Even' };
}

/* ---- the order they're in ---- */
export const ORDERS = { worth: 'Worth', today: 'Today', name: 'Name', own: 'Your order' } as const; export type Order = keyof typeof ORDERS;
const named = (a: Holding, b: Holding) => a.name.localeCompare(b.name, LOCALE, { sensitivity: 'base' }) || (a.key < b.key ? -1 : 1), least = -Infinity;
/** What has nothing to be put in order by goes last. */
export function inOrder(all: Holding[], by: Order): Holding[] {
  const key = (h: Holding) => by === 'today' ? h.day ?? least : h.value ?? least;
  return [...all].sort((a, b) => by === 'name' ? named(a, b) : by === 'own' ? (a.item?.data.order ?? Infinity) - (b.item?.data.order ?? Infinity) || (b.value ?? least) - (a.value ?? least) || named(a, b) : key(b) - key(a) || named(a, b));
}
/** Moves one to another place in their order: which items change, and to what. The rest keep the place they had, and one that's only looked at can't be given one. */
export function placed(all: Holding[], key: string, to: number, may: (i: Cash) => boolean): { id: string; order: number }[] {
  const from = all.findIndex((h) => h.key === key), list = [...all]; if (from < 0 || to < 0 || to >= all.length || to === from) return []; list.splice(to, 0, ...list.splice(from, 1));
  return list.flatMap((h, order) => h.item && h.item.data.order !== order && may(h.item) ? [{ id: h.item.id, order }] : []);
}

/* ---- what it's made of ---- */
export interface Part { name: string; share: number; said: string }
const KINDS: Record<Kind, string> = { share: 'Shares', trust: 'Investment trusts', fund: 'Funds', index: 'Indexes', crypto: 'Crypto', currency: 'Currencies' };
/** Shares of what has a price, the largest first, and what's past the fifth together. In one currency: what isn't in it is left out, as it is of the total. */
export function mixOf(all: Holding[], by: 'holding' | 'kind' | 'account', kinds: Record<string, Kind | undefined> = {}): { rows: Part[]; rest?: string } {
  const main = all.find((h) => h.value)?.currency, sums = new Map<string, number>(); let total = 0;
  for (const h of all) { if (!h.value || h.currency !== main) continue; const kind = kinds[h.symbol], name = by === 'holding' ? h.name : by === 'account' ? accountOf(h.item?.data) ?? 'Not said' : !h.symbol ? 'Without a price of their own' : kind ? KINDS[kind] : 'Not known'; sums.set(name, (sums.get(name) ?? 0) + h.value); total += h.value; }
  const rows = [...sums].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, share: n / total, said: shareSaid(n / total) })); return rows.length > 6 ? { rows: rows.slice(0, 5), rest: count(rows.length - 5, 'other') } : { rows };
}
/** What a line that's drawn is of, when it isn't all they hold, and what it leaves out: the total above it counts them. */
export const drawnOf = (all: Holding[], left: AnswerOf<'money.worth'>['left']): string => { const n = all.filter((h) => h.value !== null && !left.some((x) => x.name === h.name)).length; return !left.length ? 'What it’s worth' : n === 1 ? 'What this one is worth' : `What these ${n} are worth`; };
export const lineLeaves = (left: AnswerOf<'money.worth'>['left']): string => `This line leaves out ${listOf(left.length > 4 ? [...left.slice(0, 3).map((x) => x.name), count(left.length - 3, 'other')] : left.map((x) => x.name))}.`;
export const shareSaid = (n: number) => n > 0 && n < .005 ? 'Under 1%' : `${Math.round(n * 100)}%`;
/** How much of all they hold one is: "12%", "Under 1%". Nothing when it's all there is. */
export const partOf = (h: Holding | undefined, all: Holding[]): string => { const total = all.filter((x) => x.currency === h?.currency).reduce((n, x) => n + (x.value ?? 0), 0); return h?.value && total > h.value ? shareSaid(h.value / total) : ''; };
/** Buys and sales that are there already stay in the money they were written in. */
export const boughtIn = (d: Cash['data'], quoted: string): string => d.trades?.length && d.quoted ? d.quoted : quoted;
/** At most three things someone may not have seen for themselves. Each is a figure, and none of them says what to do. */
export function knowing(all: Holding[], isa: Answer['isa'], today: string, kinds: Record<string, Kind | undefined> = {}): string[] {
  const out: string[] = [], main = all.find((h) => h.value)?.currency, held = all.filter((h) => h.value && h.currency === main), total = held.reduce((n, h) => n + h.value!, 0), top = [...held].sort((a, b) => b.value! - a.value!)[0], abroad = new Map<string, number>();
  if (top && held.length > 1 && top.value! / total >= .2) out.push(`${Math.round(top.value! / total * 100)}% of this is in ${kinds[top.symbol] === 'share' ? `one company, ${top.name}` : top.name}.`);
  if (isa?.allowance) { const left = isa.allowance - isa.paid, until = dateName(isa.to, today); out.push(left > 0 ? `${money(left, 'GBP')} of your ISA allowance is left until ${until}.` : `All of your ISA allowance is used until ${until}.`); }
  for (const h of held) if (h.quoted && h.quoted !== main) abroad.set(h.quoted, (abroad.get(h.quoted) ?? 0) + h.value!);
  const [money_, n] = [...abroad].sort((a, b) => b[1] - a[1])[0] ?? []; if (n && n / total >= .1) out.push(`${Math.round(n / total * 100)}% of this is priced in ${currencyName(money_!)}, so what the pound does moves it too.`); return out.slice(0, 3);
}
const currencyName = (c: string) => ({ USD: 'dollars', EUR: 'euros' } as Record<string, string>)[c] ?? c;

/* ---- lines to read ---- */
/** What's written under a few of them: the first of each that differs, near each third. */
function ticked<T>(all: T[], name: (x: T, i: number) => string): (string | undefined)[] {
  const n = all.length, at = new Set(n < 4 ? all.map((_, i) => i) : [0, 1, 2, 3].map((k) => Math.round(k * (n - 1) / 3))), out: (string | undefined)[] = []; let last = '';
  for (const [i, x] of all.entries()) { const said = at.has(i) ? name(x, i) : ''; out.push(said && said !== last ? said : undefined); if (said) last = said; } return out;
}
const dayTick = (day: string, over: Over) => over === 'week' ? weekdayName(day).slice(0, 3) : over === 'month' ? `${Number(day.slice(8))} ${monthName(day).slice(0, 3)}` : over === 'year' ? monthName(day).slice(0, 3) : day.slice(0, 4);
export interface Drawn { points: { at: string; value: number; second?: number | null; said: string; tick?: string }[]; summary: string }
/** What it's all been worth, with what was put in beside it when that's known all the way along. */
export function worthLine(points: AnswerOf<'money.worth'>['points'], currency: string, over: Span, today: string): Drawn & { cost: boolean } {
  const cost = points.length > 0 && points.every((p) => p.cost !== null), ticks = ticked(points, (p) => dayTick(p.on, over)), a = points[0], b = points.at(-1);
  return { cost, points: points.map((p, i) => ({ at: dateName(p.on, today), value: p.value, ...(cost ? { second: p.cost } : {}), said: `${money(p.value, currency)}${cost ? `, ${money(p.cost!, currency)} put in` : ''}`, tick: ticks[i] })), summary: a && b ? `${money(a.value, currency)} on ${dateName(a.on, today)}, and ${money(b.value, currency)} on ${dateName(b.on, today)}.` : '' };
}
const moved = (n: number) => Math.abs(n) < .05 ? 'level' : `${way(n)} ${percent(n)}`;
/** The same days as per cent since the first of them, beside a market's. */
export function againstLine(points: AnswerOf<'money.worth'>['points'], a: NonNullable<AnswerOf<'money.worth'>['against']>, over: Span, today: string): Drawn {
  const all = points.slice(0, Math.min(points.length, a.yours.length, a.theirs.length)), ticks = ticked(all, (p) => dayTick(p.on, over)), said = (i: number) => `Yours ${moved(a.yours[i]!)}, ${a.name} ${moved(a.theirs[i]!)}`;
  return { points: all.map((p, i) => ({ at: dateName(p.on, today), value: a.yours[i]!, second: a.theirs[i]!, said: said(i), tick: ticks[i] })), summary: all.length ? `${said(all.length - 1)}, since ${dateName(all[0]!.on, today)}.` : '' };
}
/** One price over a day, a week or longer. A day begins at yesterday's close, which is beside it all the way along. */
export function priceLine(c: Pick<AnswerOf<'money.chart'>, 'points' | 'before' | 'quoted'>, over: Over, now: number, zone: string, trades: readonly Trade[] = []): Drawn & { marks: { at: number; label: string }[] } {
  const today = dayAt(zone, now), days = c.points.map((p) => dayAt(zone, p.at)), close = over === 'day' ? c.before : null, ticks = ticked(c.points, (p, i) => over === 'day' ? timeAt(zone, p.at) : dayTick(days[i]!, over)), a = c.points[0], b = c.points.at(-1);
  const at = (at: string, i: number) => over === 'day' ? timeAt(zone, at) : over === 'week' ? `${weekdayName(days[i]!)} ${timeAt(zone, at)}` : dateName(days[i]!, today), marks = over === 'day' || !days.length ? [] : trades.flatMap((t) => { const i = days.findIndex((d) => d >= t.on); return t.id === 'start' || !t.units || i < 0 || t.on < days[0]! ? [] : [{ at: i, label: t.units > 0 ? 'You bought' : 'You sold' }]; });
  return { marks, points: c.points.map((p, i) => ({ at: at(p.at, i), value: p.price, ...(close === null ? {} : { second: close }), said: priceSaid(p.price, c.quoted), tick: ticks[i] })), summary: a && b ? `${priceSaid(close ?? a.price, c.quoted)} ${close === null ? 'at the start' : 'at the last close'}, and ${priceSaid(b.price, c.quoted)} at the end.` : '' };
}
/** How a price is written up the side of a chart: short. */
export function sidePrice(currency: string): (n: number) => string { return (n) => Math.abs(n) < 100 && n !== 0 && !(currency === 'GBP' && Math.abs(n) < 1) ? `${n < 0 ? '−' : ''}${priceSaid(+n.toFixed(4), currency).replace(/^\D*\d+$/, '$&.00')}` : currency === 'GBP' && n !== 0 && Math.abs(n) < 1 ? `${+(n * 100).toFixed(1)}p` : `${n < 0 ? '−' : ''}${n === 0 ? money(0, currency) : priceSaid(n, currency)}`; }

/** Two sentences for whoever hasn't met one. */
export const EXPLAINED: Partial<Record<Kind, [title: string, text: string]>> = {
  fund: ['What’s a fund?', 'A fund holds many shares or bonds at once, and one share in it is a small part of them all. Its price follows what they’re worth, less what it charges.'],
  trust: ['What’s an investment trust?', 'An investment trust is a company whose business is owning shares in others. Its own price is what people will pay for it, so it can be more or less than what it owns is worth.'],
  index: ['What’s an index?', 'An index is a sum that says how a whole market has done, like the hundred largest companies in London. Nobody can own one, though a fund can follow it.'],
  crypto: ['What’s a cryptocurrency?', 'It’s a digital token that no bank or government stands behind. Its price is only what the next person will pay, and it can change a great deal in a day.'],
};
/** "Share, London. RR.L" */
export const whatSaid = (of: { kind: Kind; where: string; symbol: string }) => `${KIND_NAME[of.kind]}${of.where && of.kind !== 'crypto' && of.kind !== 'currency' ? `, ${of.where}` : ''}. ${of.symbol}`;
export const KIND_NAME: Record<Kind, string> = { share: 'Share', trust: 'Investment trust', fund: 'Fund', index: 'Index', crypto: 'Cryptocurrency', currency: 'Currency' };
