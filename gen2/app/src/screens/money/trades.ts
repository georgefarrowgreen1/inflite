// What's been bought and sold of one thing, worked out before it's saved just as core will once it is: `ordered`, `pooled` and `short` are its own
// (services/core/src/views/pool.ts), and tried with the same lists (tools/test/cases/money.json). Then how each is said, and the questions
// a price or a split raises. Pure.
import { dateName, LOCALE, unitsOf } from '../../parts/words.ts';
import type { Cash } from './sums.ts';

export type Trade = NonNullable<Cash['data']['trades']>[number]; type Data = Cash['data'];
const speck = (n: number) => Math.max(5e-9, Math.abs(n) * 1e-14), EPS = speck(0), to8 = (n: number) => +n.toFixed(8);
const rank = (t: Trade) => t.id === 'start' ? 0 : t.times !== undefined ? 1 : (t.units ?? 0) >= 0 ? 2 : 3;
/** By day, and on one day what there was already, then a split, then buys, then sales. */
export const ordered = (all: readonly Trade[]): Trade[] => [...all].sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : rank(a) - rank(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
/** How many there are, what each cost on average and what selling has made. Null is not known, which is never nought. */
export function pooled(trades: readonly Trade[]): { units: number; each: number | null; made: number | null } {
  let units = 0, total = 0, known = true, sure = true, made = 0, sold = false;
  for (const t of ordered(trades)) {
    if (t.times !== undefined) units *= t.times; const n = t.units ?? 0;
    if (n > 0) { units += n; if (t.price === undefined) known = false; else total += n * t.price; }
    if (n >= 0) continue;
    const out = Math.min(units, -n), avg = units > EPS ? total / units : 0, none = speck(n); sold = true;
    if (known && t.price !== undefined && -n - out <= none) made += out * (t.price - avg); else sure = false;
    total -= out * avg; units -= out; if (units <= none) { units = 0; total = 0; known = true; }
  }
  return { units: to8(units), each: known && units > EPS ? +(total / units).toPrecision(10) : null, made: sold && sure ? +made.toFixed(2) : null };
}
function oversold(trades: readonly Trade[]): { all: { sale: Trade; had: number }[]; missing: number } {
  let had = 0, missing = 0; const all: { sale: Trade; had: number }[] = [];
  for (const t of ordered(trades)) { if (t.times !== undefined) had *= t.times; const n = t.units ?? 0; if (n < 0 && -n > had + speck(n)) { all.push({ sale: t, had: to8(had) }); missing += -n - had; } had = Math.max(0, had + n); }
  return { all, missing };
}
/** The first sale of more than there was, and how many there were. With `before`, only one that the change has left short, or shorter. */
export function short(trades: readonly Trade[], before?: readonly Trade[]): { sale: Trade; had: number } | null {
  const now = oversold(trades); if (!before) return now.all[0] ?? null; const was = oversold(before); if (now.missing <= was.missing + EPS) return null;
  return now.all.find((s) => { const o = was.all.find((x) => x.sale.id === s.sale.id); return !o || s.had < o.had - EPS || s.sale.units !== o.sale.units; }) ?? now.all[0] ?? null;
}

/* ---- writing one down ---- */
/** The currency it's sold in, as far as this device knows. */
export const quotedOf = (d: Data, price?: string | null) => d.quoted ?? price ?? d.currency;
/** What one cost, in what it's sold in: null when nobody's said, or it was said in other money. */
export const eachOf = (d: Data, quoted: string): number | null => d.each !== undefined && (d.quoted ?? quoted) === quoted ? d.each : !d.trades?.length && d.cost !== undefined && d.units && d.currency === quoted ? +(d.cost / unitsOf(quoted) / d.units).toPrecision(10) : null;
/** What there was before the first of them, for something that only said how many. `made` is the day it was written down. It's never later than what comes after it. */
export function startOf(d: Data, made: string, on: string, quoted: string): Trade | null {
  if (d.kind !== 'holding' || d.trades?.length || !d.units) return null; const was = d.since ?? made, each = eachOf(d, quoted); return { id: 'start', on: was < on ? was : on, units: d.units, ...(each === null ? {} : { price: each }) };
}
/** All of them with this one in, whether it's new or it's one that's changed. */
export function withTrade(d: Data, t: Trade, made: string, quoted: string): Trade[] { const start = startOf(d, made, t.on, quoted), had = d.trades ?? []; return ordered([...start ? [start] : [], ...had.filter((x) => x.id !== t.id), t]); }
/** What a list of them makes of a holding: how many and what each cost are theirs alone to say. With none left it's only followed. */
export function tradesPatch(d: Data, trades: Trade[], quoted: string): Record<string, unknown> {
  const since = d.since === undefined ? {} : { since: null }; if (!trades.length) return d.symbol ? { kind: 'watch', amount: 0, trades: null, units: null, each: null, cost: null, ...since } : { trades: null };
  const p = pooled(trades), same = quoted === d.currency; return { kind: 'holding', quoted, trades: ordered(trades), units: p.units, each: p.each, ...since, ...(d.cost === undefined && !same ? {} : { cost: same && p.each !== null ? Math.round(p.each * p.units * unitsOf(quoted)) : null }) };
}

/* ---- said ---- */
/** How many, as they'd type it. */
export const typedMany = (n: number) => n.toLocaleString('en-GB', { useGrouping: false, maximumFractionDigits: 8 });
export const many = (n: number) => Math.abs(n).toLocaleString(LOCALE, { maximumFractionDigits: 8 });
/** A price in the main unit: "£9.14", "£8", "52.4p", "$188.92". With no currency known, only the number. A penny's parts are only said where they're a good part of it. */
export function priceSaid(n: number, currency: string): string {
  const v = Math.abs(n); if (!currency) return v.toLocaleString(LOCALE, v > 0 && v < .01 ? { maximumSignificantDigits: 4 } : { maximumFractionDigits: 4 }); if (currency === 'GBP' && v > 0 && v < 1) return `${(v * 100).toLocaleString(LOCALE, v < .01 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 2 })}p`;
  try { return new Intl.NumberFormat(LOCALE, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', ...(v > 0 && v < .01 ? { maximumSignificantDigits: 4 } : { maximumFractionDigits: Math.max(Math.log10(unitsOf(currency)), v < 2 ? 4 : 0) }) }).format(v).replace(/\.00$/, ''); } catch { return `${v.toFixed(2)} ${currency.slice(0, 3)}`; }
}
/** "10 for 1", "3 for 2", "1 for 10" */
export function splitName(times: number): string { for (let d = 1; d <= 100; d++) { const n = times * d; if (n > .5 && Math.abs(n - Math.round(n)) < 1e-6 * d) return `${many(Math.round(n))} for ${d}`; } return `${many(times)} for 1`; }
export function tradeSaid(t: Trade, quoted: string): string {
  if (t.times !== undefined) return `Split ${splitName(t.times)}`; const n = t.units ?? 0, at = t.price === undefined ? '' : ` at ${priceSaid(t.price, quoted)}`; return `${t.id === 'start' ? 'Had' : n < 0 ? 'Sold' : 'Bought'} ${many(n)}${at}`;
}
/** What it came to, in small units: null when it didn't say. */
export const cameTo = (t: Trade, quoted: string) => t.price === undefined || !t.units ? null : Math.round(Math.abs(t.units) * t.price * unitsOf(quoted));
export const tooMany = (s: { sale: Trade; had: number }, today: string) => `You had ${s.had ? many(s.had) : 'none'} on ${dateName(s.sale.on, today)}, so ${many(s.sale.units ?? 0)} can’t have been sold then.`;
export const askew = (s: { sale: Trade; had: number }, today: string) => `These don’t add up: ${many(s.sale.units ?? 0)} sold on ${dateName(s.sale.on, today)}, and there ${s.had === 1 ? 'was 1' : s.had ? `were ${many(s.had)}` : 'were none'}. Two devices may have changed them. Check the list.`;

/* ---- questions ---- */
/** Typed in pence where pounds are asked for: what it would be in pounds, or null when it's near enough what it sells for. */
export const penceMeant = (price: number, now: number | null, quoted: string): number | null => quoted === 'GBP' && now && price >= now * 20 ? +(price / 100).toPrecision(12) : null;
/** "914p", as they'd have meant it. */
export const inPence = (pounds: number) => `${many(+(pounds * 100).toFixed(4))}p`;
export interface SplitAsk { on: string; times: number; was: number; now: number }
/** The first split nobody has answered for something they had then. `made` is the day it was written down: a number that was typed after a split is taken
 *  to be the number after it, and so is what there was before the first buy beside it. `no` is what they've said didn't happen to theirs. */
export function splitAsk(d: Data, made: string, splits: readonly { on: string; times: number }[], today: string, no: readonly string[] = []): SplitAsk | null {
  for (const { on, times } of [...splits].sort((a, b) => a.on < b.on ? -1 : 1)) {
    if (on > today || times === 1 || no.includes(on) || (made >= on && (!d.trades?.length || d.trades.some((t) => t.id === 'start'))) || d.trades?.some((t) => t.id === `split-${on}` || (t.times !== undefined && t.on === on))) continue;
    const was = d.trades?.length ? pooled(d.trades.filter((t) => t.on < on)).units : (d.since ?? made) < on ? d.units ?? 0 : 0; if (was > 0) return { on, times, was, now: to8(was * times) };
  }
  return null;
}
/** What saying yes to one changes: it goes in with the buys and sales, and what they asked to be told of follows the price. */
export function splitPatch(d: Data, ask: SplitAsk, made: string, quoted: string, me: string): Record<string, unknown> {
  const own = d.alerts?.find((a) => a.id === me), by = (n: number) => +(n / ask.times).toPrecision(6), patch = tradesPatch(d, withTrade(d, { id: `split-${ask.on}`, on: ask.on, times: ask.times }, made, quoted), quoted);
  return own && (own.above !== undefined || own.below !== undefined) ? { ...patch, alerts: [{ ...own, ...(own.above === undefined ? {} : { above: by(own.above) }), ...(own.below === undefined ? {} : { below: by(own.below) }) }] } : patch;
}
