// What someone's investments are worth: now, on each day gone by, and beside a market over the same days. Pure: nothing here asks
// for a price, reads the time or touches a database. Everything's in pounds, at the rate of the day it's for. What has no price or no
// rate is never counted as nothing: it's left out, and named. Figures only, and never a word about what to do with any of it.
import type { ItemData, ItemOf } from '@inflite/contract';
import type { Chart, History, Kept, Quote, Range, Rates } from '../prices/index.ts';
import { pooled, unitsOn, type Trade } from './pool.ts';
import { DAY, addDays, dayAt, instantOn, wallOf, weekday, zoneOr } from './when.ts';

type Money = ItemData['money'];
/** Something held or followed, whoever keeps it. */
export interface Thing { /** its item, when there's one */ id?: string; title: string; /** a connection says itself what something's worth, and its symbol may be another exchange's */ given?: boolean; /** the first InFlite worked it out by its own prices, a short while ago, which will do when there are none here */ lately?: boolean; /** when what's written on it was true, in ms */ said: number; data: Money }
/** One that's kept here. */
export const thingOf = (i: ItemOf<'money'>, zone: string): Thing => ({ id: i.id, title: i.title, said: i.allDay ? instantOn(zone, i.allDay, '12:00') : Date.parse(i.updated), data: i.data, ...(i.source === 'inflite' ? {} : i.source === 'gen1-markets' ? { lately: true } : { given: true }) });
/** What prices answered: one that isn't in it isn't known just now, and null is one there's no such thing as. */
export type Known<T> = ReadonlyMap<string, Kept<T> | null>;

/* ---- currencies ---- */
const minors = new Map<string, number>();
/** How many of its smallest there are in one: 100 pence, 1 yen. */
export function minorOf(currency: string): number { let n = minors.get(currency); if (n === undefined) { try { n = 10 ** (new Intl.NumberFormat('en-GB', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2); } catch { n = 100; } minors.set(currency, n); } return n; }
/** More than anyone has, in minor units: ten billion pounds. Past this it's a slip of the finger, and it isn't let near the total. */
const MOST = 1e12, fits = (n: number) => Math.abs(n) <= MOST;
/** To the penny, once, at the end: half of one is rounded up, whichever side of it the sum came out inside. Null when it's more than anyone has. */
export const pence = (n: number, per = 100): number | null => { const x = +(n * per).toPrecision(15); return fits(x) ? Math.round(x) || 0 : null; };
const to2 = (n: number) => Math.round(n * 100) / 100 || 0;

/* ---- now ---- */
/** Whether its price is from today, by its own market's clock. */
export const tradedToday = (q: Pick<Quote, 'time' | 'zone'>, now: number) => { const zone = zoneOr(q.zone); return q.time !== null && dayAt(zone, q.time) === dayAt(zone, now); };
/** What its price is asked for by, however it was typed: null when that isn't something that could have one. */
export const symbolOf = (d: Pick<Money, 'symbol'>) => { const s = d.symbol?.trim().toUpperCase() ?? ''; return /^[A-Z0-9^][A-Z0-9.\-=^]{0,19}$/.test(s) ? s : null; };
/** Whether what's written on it is all there is to go by: nothing has a price by its symbol, or it doesn't say how many, or a connection says what it's worth. */
export const asSaid = (t: Pick<Thing, 'given' | 'data'>) => !symbolOf(t.data) || t.data.units === undefined || !!t.given;
/** All sold, and here for what it paid them while they had it. */
export const sold = (d: Money) => d.units === 0 && !!(d.trades?.length || d.symbol);

/** What today did to a price, as per cent: nought when it hasn't been sold today, and null when nobody knows what it was before. */
export const moved = (q: Quote, now: number): number | null => q.price === null || q.time === null || !q.before ? null : tradedToday(q, now) ? to2((q.price / q.before - 1) * 100) : 0;

/** What today did to one, in the currency it's sold in: what was held at the last close since then, and what was bought or sold today against
 *  what it went for. `on` is what that was made on. (What `start` stands for was held before, whatever day it was written down.) */
function today(d: Money, q: Quote, day: string): { made: number; on: number } {
  const price = q.price!, before = q.before ?? price, cost = d.trades?.length ? null : costOf(d, d.units, d.each, q.currency), same = (cost?.in ?? d.quoted ?? q.currency) === q.currency;
  const all: readonly Trade[] = d.trades?.length ? d.trades : d.since && d.since >= day && d.units ? [{ id: 'since', on: d.since, units: d.units, ...(cost ? { price: cost.n / d.units } : {}) }] : [];
  const fresh = all.filter((t) => t.on >= day && t.id !== 'start' && t.times === undefined), had = fresh.length ? pooled(all.filter((t) => !fresh.includes(t))).units : d.units ?? 0;
  // (one that doesn't say what it went for, or says it in other money, is taken to have gone for what it is now, so it adds nothing)
  const went = (t: Trade) => same && t.price !== undefined ? t.price : price; return { made: had * (price - before) + fresh.reduce((n, t) => n + (t.units ?? 0) * (price - went(t)), 0), on: had * before + fresh.reduce((n, t) => n + Math.max(0, t.units ?? 0) * went(t), 0) };
}

/** One of them, worked out. Amounts are in minor units of the total's currency. */
export interface Line { thing: Thing; value: number | null; /** what today did to it: nought when its market hasn't traded */ made: number; /** the same, as per cent; null when it can't be known */ change: number | null; cost: number | null; quote: Quote | null; stale: boolean; /** as it was last written, and not priced */ written: boolean }
export interface Worth { currency: string; value: number; change: number; /** null when it isn't known for something in the total */ cost: number | null; lines: Line[]; left: string[]; /** the day of the rates it took, if it took any */ rates: string | null; stale: boolean; /** what one of a currency is in the total's, or null when there's no rate */ rate: (currency: string) => number | null }
/** What they come to. Something all sold isn't one of them. */
export function valued(things: readonly Thing[], quotes: Known<Quote>, rates: Kept<Rates>, now: number): Worth {
  // (what's only written down, all in one currency, is added up in that. Anything with a price is told in pounds)
  const all = things.filter((t) => !sold(t.data)), said = new Set(all.map((t) => t.data.currency)), into = said.size === 1 && all.every(asSaid) ? [...said][0]! : 'GBP', per = minorOf(into); let turned = false;
  const rate = (from: string): number | null => { if (from === into) return 1; const a = from === 'GBP' ? 1 : rates.value.per[from], b = into === 'GBP' ? 1 : rates.value.per[into]; return a && b ? a / b : null; };
  const lines = all.map((thing): Line => {
    const d = thing.data, kept = asSaid(thing) ? undefined : quotes.get(symbolOf(d)!), quote = kept?.value ?? null, r = quote ? rate(quote.currency) : null, line: Line = { thing, value: null, made: 0, change: null, cost: null, quote, stale: kept?.stale ?? false, written: false };
    // (one that nobody has a price for is worth what they last said, if they did. One that isn't answering just now has no price)
    if (asSaid(thing) || (!quote?.price && d.amount > 0 && (kept === null || thing.lately))) {
      const x = rate(d.currency); line.written = true;
      // (nought beside a symbol is that nobody's ever had a price for it, and not that it's worth nothing)
      if (x !== null && (d.amount || !d.symbol || thing.given)) line.value = pence(d.amount / minorOf(d.currency) * x, per); if (d.currency !== into && line.value !== null) turned = true;
    }
    else if (quote && quote.price !== null && r !== null) {
      line.value = pence(d.units! * quote.price * r, per); if (quote.currency !== into && line.value !== null) turned = true;
      if (!tradedToday(quote, now)) line.change = quote.time === null ? null : 0;
      else { const t = today(d, quote, dayAt(zoneOr(quote.zone), now)), made = t.made * r * per; if (line.value !== null && fits(made)) { line.made = made; line.change = quote.before === null || !(t.on > 0) ? null : to2(t.made / t.on * 100); } }
    }
    const cost = costOf(d, d.units, d.each, quote?.currency); if (cost && line.value !== null) { const x = rate(cost.in); if (x !== null) { line.cost = pence(cost.n * x, per); if (cost.in !== into) turned = true; } } return line;
  });
  const told = lines.filter((l) => l.value !== null), costs = told.map((l) => l.cost);
  return { currency: into, value: told.reduce((n, l) => n + l.value!, 0), change: Math.round(told.reduce((n, l) => n + l.made, 0)) || 0, cost: told.length && costs.every((c) => c !== null) ? costs.reduce((n, c) => n + c, 0) : null,
    lines, left: lines.filter((l) => l.value === null).map((l) => l.thing.title), rates: turned ? rates.value.on || null : null, stale: told.some((l) => l.stale) || (turned && rates.stale), rate };
}
/** What so many cost, in main units of a currency, or null when nobody's said. With buys and sales it's theirs alone to say. */
function costOf(d: Money, units: number | undefined, each: number | null | undefined, sells: string | undefined): { n: number; in: string } | null {
  const currency = d.quoted ?? sells; if (typeof each === 'number' && units !== undefined && currency) return { n: units * each, in: currency };
  return d.cost !== undefined && !d.trades?.length ? { n: d.cost / minorOf(d.currency), in: d.currency } : null;
}

/* ---- days gone by ---- */
export type Span = 'week' | 'month' | 'year' | 'five';
/** The chart that says what a price was on each day of one. (A week's own is by the half hour, and a month's is by the day.) */
export const chartFor: Record<Span, Range> = { week: 'month', month: 'month', year: 'year', five: 'five' };
/** The days of a line, by London's calendar: every weekday, or for five years every Friday, and the last weekday there's been. */
export function daysOf(span: Span, day: string): string[] {
  let to = day; while (weekday(to) > 5) to = addDays(to, -1); const years = span === 'year' ? 1 : span === 'five' ? 5 : 0, back = new Date(wallOf(to)); if (years) back.setUTCFullYear(back.getUTCFullYear() - years); else if (span === 'month') { const m = back.getUTCMonth(); back.setUTCMonth(m - 1); if (back.getUTCMonth() === m) back.setUTCDate(0); } else back.setUTCDate(back.getUTCDate() - 7);
  const out: string[] = []; for (let d = back.toISOString().slice(0, 10); d < to; d = addDays(d, 1)) if (span === 'five' ? weekday(d) === 5 : weekday(d) <= 5) out.push(d); return [...out, to];
}
type On = (day: string) => number | null;
/** A price on any day: the last there'd been by then, for as long as a week. `last` is what it is now, which the chart may be older than. */
export function closes(c: Chart, last?: { at: number; price: number } | null): On {
  const zone = zoneOr(c.zone), by = new Map<string, number>(); for (const p of [...c.points, ...last ? [last] : []]) by.set(dayAt(zone, p.at), p.price); const all = [...by].sort(([a], [b]) => a < b ? -1 : 1);
  return (day) => { let lo = 0, hi = all.length; while (lo < hi) { const m = (lo + hi) >> 1; if (all[m]![0] <= day) lo = m + 1; else hi = m; } const at = all[lo - 1]; if (at) return near(at[0], day) ? at[1] : null; return all[0] && c.before !== null && near(day, all[0][0]) ? c.before : null; };
}
const near = (a: string, b: string) => wallOf(b) - wallOf(a) <= 7 * DAY;
/** The splits someone has said happened. Only these are counted back through: one nobody's answered yet leaves how many they had as it is
 *  now, as the total does, so the line never falls by what a split did to the price. */
const splitsSaid = (d: Money) => (d.trades ?? []).flatMap((t) => t.times === undefined ? [] : [{ on: t.on, times: t.times }]);
interface Had { units: number; /** all of them, in the currency they're sold in */ cost: { n: number; in: string } | null }
/** How many there were at the end of each day, as today's shares, and what they'd cost. (Worked out once for each stretch between buys and sales that's asked about.) */
function course(d: Money, sells: string): (day: string) => Had {
  const none: Had = { units: 0, cost: null }; if (!d.trades?.length) { const had = { units: d.units ?? 0, cost: costOf(d, d.units, d.each, sells) }; return (day) => d.since && d.since <= day ? had : none; }
  const splits = splitsSaid(d), steps = [...new Set(d.trades.map((t) => t.on))].sort(), had = new Map<string, Had>();
  return (day) => {
    const on = steps.findLast((s) => s <= day); if (!on) return none; let h = had.get(on);
    if (!h) { const p = pooled(d.trades!.filter((t) => t.on <= on)); had.set(on, h = { units: unitsOn(d, on, splits) ?? 0, cost: costOf(d, p.units, p.each, sells) }); } return h;
  };
}

/** What it takes to look back: charts of what's held, and of each currency in pounds; what each is now; and today's rates. */
export interface Past { charts: Known<Chart>; pairs: Known<Chart>; quotes: Known<Quote>; rates: Kept<Rates> }
interface Lane { thing: Thing; had: (day: string) => Had; /** pounds for one, that day */ price: On; /** pounds for one of what it's sold in, that day */ rate: On; at: string }
export interface Through { points: { on: string; value: number; cost: number | null }[]; left: { name: string; why: string }[]; stale: boolean; lanes: Lane[] }
/** What one is on any day, in pounds, or why that can't be said. */
function lane(thing: Thing, p: Past, day: string, had: Lane['had']): Lane | string {
  const d = thing.data, symbol = symbolOf(d)!, c = p.charts.get(symbol)?.value, q = p.quotes.get(symbol)?.value; if (!c?.points.length) return p.charts.get(symbol) === null ? 'InFlite has no prices for it' : 'There are no prices for it just now';
  const close = closes(c, q?.price != null && q.time !== null && q.currency === c.currency ? { at: q.time, price: q.price } : null), x = c.currency === 'GBP' ? null : p.pairs.get(c.currency)?.value, now = p.rates.value.per[c.currency], then = x ? closes(x) : null;
  const rate: On = c.currency === 'GBP' ? () => 1 : (on) => on >= day && now ? now : then?.(on) ?? null; return { thing, had, rate, at: c.currency, price: (on) => { const a = close(on), b = a === null ? null : rate(on); return a === null || b === null ? null : a * b; } };
}
/** What was held on each of these days, at that day's price and that day's rate, and what it had cost. It starts on the first day there was anything. */
export function through(things: readonly Thing[], p: Past, days: readonly string[]): Through {
  const left: Through['left'] = [], lanes: Lane[] = [], day = days[days.length - 1]!;
  for (const t of things) {
    const d = t.data, no = (why: string) => { left.push({ name: t.title, why }); }, bought = !!d.trades?.length || !!d.since; if (sold(d) && (!bought || asSaid(t))) continue;
    if (asSaid(t)) { no(t.given ? 'Your connection only says what it’s worth now' : 'There’s only what you last wrote down for it'); continue; } if (!bought) { no('Nothing says when it was bought'); continue; }
    const had = course(d, p.charts.get(symbolOf(d)!)?.value.currency ?? 'GBP'), held = days.filter((on) => had(on).units > 0); if (!held.length) continue;
    const l = lane(t, p, day, had); if (typeof l === 'string') { no(l); continue; }
    if (held.some((on) => l.price(on) === null)) { no(held.some((on) => l.rate(on) === null) ? 'There’s no exchange rate for some of those days' : 'Its prices don’t cover all the days it’s been held'); continue; }
    if (held.some((on) => pence(had(on).units * l.price(on)!) === null)) { no('It comes to more than InFlite can add up'); continue; } lanes.push(l);
  }
  const all = days.map((on) => ({ on, its: lanes.map((l) => ({ l, had: l.had(on) })).filter((x) => x.had.units > 0) })), first = all.findIndex((x) => x.its.length);
  const points = first < 0 ? [] : all.slice(first).map(({ on, its }) => {
    // (what it cost is told at today's rate all along, as it is beside the total, so a currency moving never looks like money put in)
    const cost = its.map(({ had }) => { const c = had.cost, r = !c ? null : c.in === 'GBP' ? 1 : p.rates.value.per[c.in]; return c && r ? c.n * r : null; });
    return { on, value: its.reduce((n, { l, had }) => n + pence(had.units * l.price(on)!)!, 0), cost: cost.every((c) => c !== null) ? pence(cost.reduce((n, c) => n + c, 0)) : null };
  });
  const used = lanes.map((l) => symbolOf(l.thing.data)!), abroad = [...new Set(lanes.map((l) => l.at))].filter((c) => c !== 'GBP');
  return { points, left, lanes, stale: used.some((s) => p.charts.get(s)?.stale || p.quotes.get(s)?.stale) || abroad.some((c) => p.pairs.get(c)?.stale) || (abroad.length > 0 && p.rates.stale) };
}

/* ---- beside a market ---- */
/** How each day left them, per cent since the first, with dividends counted. What was put in or taken out that day is set aside at that
 *  day's price, so that adding £1,000 isn't a rise. */
function grown(lanes: readonly Lane[], histories: Known<History>, days: readonly string[]): number[] {
  // (by how many more or fewer there were that day, and not by what a sale says, which may be more than there was)
  const moves = lanes.map((l) => { const d = l.thing.data; return { l, divs: histories.get(symbolOf(d)!)?.value.divs ?? [], flows: [...new Set(d.trades?.length ? d.trades.map((t) => t.on) : d.since ? [d.since] : [])].map((on) => ({ on, units: l.had(on).units - l.had(addDays(on, -1)).units })) }; });
  let all = 1; return days.map((on, i) => {
    if (!i) return 0; const was = days[i - 1]!; let from = 0, to = 0;
    for (const { l, divs, flows } of moves) {
      const now = l.price(on); if (now === null) continue; from += l.had(was).units * (l.price(was) ?? now); to += l.had(on).units * now;
      for (const f of flows) if (f.on > was && f.on <= on) { const n = f.units * (l.price(f.on) ?? now); if (n > 0) from += n; else to -= n; }
      for (const x of divs) if (x.on > was && x.on <= on) to += l.had(addDays(x.on, -1)).units * x.amount * (l.rate(x.on) ?? 0);
    }
    if (from > 0 && Number.isFinite(to / from)) all *= to / from; return to2((all - 1) * 100);
  });
}
/** Theirs beside one of something else, bought on the first day and kept: both start at nothing and count their dividends. Null when that can't be said. */
export function against(t: Through, other: { symbol: string; name: string }, p: Past, histories: Known<History>): { name: string; yours: number[]; theirs: number[] } | null {
  const days = t.points.map((x) => x.on), first = days[0]; if (!first) return null;
  // (without the dividends of one of them it would look as if it had done worse than it has)
  if ([...t.lanes.map((l) => symbolOf(l.thing.data)!), other.symbol].some((s) => !histories.has(s))) return null;
  const l = lane({ title: other.name, said: 0, data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: other.symbol } }, p, days[days.length - 1]!, () => ({ units: 1, cost: null })); if (typeof l === 'string' || days.some((on) => l.price(on) === null)) return null;
  return { name: other.name, yours: grown(t.lanes, histories, days), theirs: grown([l], histories, days) };
}
