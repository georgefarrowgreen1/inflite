// Someone's buys and sales of one thing: what they come to, and how two lists of them, kept here and in the older InFlite,
// are put together without counting any of them twice. Pure: nothing here reads or writes. From 1.0's functions/_markets.js
// (pooled, oversold, brokenSale). The app will need the same sums before they're saved, when it can write
// them: its copy is to be tested with tools/test/cases/money.json too.
import type { ItemData } from '@inflite/contract';
import { count, dateName } from './say.ts';

type Money = ItemData['money'];
export type Trade = NonNullable<Money['trades']>[number];
/** Nothing's left when it's less than this: with a great many, adding up is a little out by itself. */
const speck = (n: number) => Math.max(5e-9, Math.abs(n) * 1e-14), EPS = speck(0), to8 = (n: number) => +n.toFixed(8);
/** In the order they count: by day, and on one day what there was already, then a split, then buys, then sales. */
const rank = (t: Trade) => t.id === 'start' ? 0 : t.times !== undefined ? 1 : (t.units ?? 0) >= 0 ? 2 : 3;
export const ordered = (all: readonly Trade[]) => all.toSorted((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : rank(a) - rank(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** How many there are, what each cost on average and what selling has made, in the currency they're sold in. Null is not
 *  known, which is never nought: a buy with no price leaves the average unknown, and a sale with none only what it made. */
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
/** Every sale of more than there was that day, and how many were missing in all. */
function oversold(trades: readonly Trade[]): { all: { sale: Trade; had: number }[]; missing: number } {
  let had = 0, missing = 0; const all: { sale: Trade; had: number }[] = [];
  for (const t of ordered(trades)) { if (t.times !== undefined) had *= t.times; const n = t.units ?? 0; if (n < 0 && -n > had + speck(n)) { all.push({ sale: t, had: to8(had) }); missing += -n - had; } had = Math.max(0, had + n); }
  return { all, missing };
}
/** The first sale that takes more than there was, and how many there were. With `before`, the list as it was, only one that
 *  the change has left short, or shorter: a shortfall from before is no reason to refuse something that's fine. */
export function short(trades: readonly Trade[], before?: readonly Trade[]): { sale: Trade; had: number } | null {
  const now = oversold(trades); if (!before) return now.all[0] ?? null; const was = oversold(before); if (now.missing <= was.missing + EPS) return null;
  return now.all.find((s) => { const o = was.all.find((x) => x.sale.id === s.sale.id); return !o || s.had < o.had - EPS || s.sale.units !== o.sale.units; }) ?? now.all[0] ?? null;
}
/** How many there were at the end of a day, counted as today's shares, as the source's old prices and dividends are. Only the splits someone
 *  has said happened are counted: one nobody's answered yet leaves how many they had as it is now, as the total does, so the line never falls
 *  by what a split did to the price, and what's been paid on them is by the same number. Null when nothing says when they were bought. (With
 *  no buys, how many is what they say it is now.) */
export function unitsOn(d: Pick<Money, 'units' | 'trades' | 'since'>, day: string): number | null {
  if (!d.trades?.length) return d.since ? d.since <= day ? d.units ?? 0 : 0 : null;
  return to8(d.trades.reduce((n, t) => t.times !== undefined && t.on > day ? n * t.times : n, pooled(d.trades.filter((t) => t.on <= day)).units));
}
/** What a holding with buys and sales has to say beside them, whoever wrote it: they're in order, each is there once, and how many
 *  there are and what they cost come from them alone. Without any, nothing: how many is as it was typed. An empty list is none. */
export function tidied(d: Pick<Money, 'trades'>): Partial<Pick<Money, 'trades' | 'units' | 'each'>> {
  if (!d.trades) return {}; if (!d.trades.length) return { trades: undefined };
  const trades = ordered([...new Map(d.trades.toReversed().map((t) => [t.id, t])).values()]), p = pooled(trades); return { trades, units: p.units, each: p.each ?? undefined };
}

/* ---- kept in two places ---- */
/** What's put together three ways between here and the older InFlite: what it had, what's here, and what it has now. */
export type Five = Pick<Money, 'trades' | 'interest' | 'held' | 'since' | 'alerts'>;
/** What it says now. Left out: not read this time. Null, or an empty list: it has none. */
export type Said = { [K in keyof Five]?: Five[K] | null };
const FIELDS = ['interest', 'held', 'since'] as const, ALL = ['trades', ...FIELDS, 'alerts'] as const;
const flat = (v: unknown): unknown => Array.isArray(v) ? v.map(flat) : v && typeof v === 'object' ? Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => [k, flat(x)]) : v ?? null;
const same = (a: unknown, b: unknown) => JSON.stringify(flat(a)) === JSON.stringify(flat(b)), by = <T extends { id: string }>(all: readonly T[] | null | undefined) => new Map((all ?? []).map((x) => [x.id, x]));
/** Only what there is: nothing empty, and nothing that isn't one of the five. */
const kept = (f: Said): Five => Object.fromEntries(ALL.flatMap((k) => { const v = f[k]; return v === undefined || v === null || (Array.isArray(v) && !v.length) ? [] : [[k, v]]; }));
/** Lines with an id. What's new there is added. What was taken off or changed here stays so, whatever they have. What nobody has touched here follows theirs. */
function lines<T extends { id: string }>(there: readonly T[] | undefined, ours: readonly T[] | undefined, theirs: readonly T[] | null | undefined): T[] {
  if (theirs === undefined) return [...ours ?? []]; const was = by(there), now = by(theirs), mine = by(ours);
  return [...(ours ?? []).flatMap((o) => { const w = was.get(o.id), t = now.get(o.id); return w && same(o, w) ? t ? [t] : [] : [o]; }), ...(theirs ?? []).filter((t) => !was.has(t.id) && !mine.has(t.id))];
}
/** What a holding or an account comes to when the older InFlite has been read again after it moved here. `now` is all five as they're to be
 *  (one that isn't there is none); `there` is what to remember it had, which moves on with every read, or what's taken off here would come back. */
export function joined(there: Five, ours: Five, theirs: Said): { now: Five; there: Five; say: string[] } {
  const say: string[] = [], start = (ours.trades ?? []).find((t) => t.id === 'start'); let read = theirs.trades;
  // (each place makes its own entry for what there was before the first buy: it's one, and if theirs don't fit it none of them is taken)
  if (start && !there.trades?.length && read?.length) {
    const its = read.find((t) => t.times === undefined && Math.abs((t.units ?? 0) - (start.units ?? 0)) < 1e-6);
    if (its) read = read.filter((t) => t !== its); else { const n = read.length, sales = read.some((t) => (t.units ?? 0) < 0); say.push(`The older InFlite has ${sales ? count(n, 'buy or sale', 'buys and sales') : count(n, 'buy')} for this that ${n === 1 ? 'doesn’t' : 'don’t'} fit the ones here`); read = undefined; }
  }
  const now: Said = { trades: ordered(lines(there.trades, ours.trades, read)), alerts: lines(there.alerts, ours.alerts, theirs.alerts) };
  for (const k of FIELDS) Object.assign(now, { [k]: theirs[k] !== undefined && same(ours[k], there[k]) ? theirs[k] : ours[k] });
  return { now: kept(now), there: kept({ ...there, ...Object.fromEntries(ALL.flatMap((k) => theirs[k] === undefined ? [] : [[k, theirs[k]]])) }), say };
}

/** What was written here and the older InFlite can't be told, kept for if they come again. In `fields`, null is one that was taken off here. */
export interface Aside { trades: { added: Trade[]; changed: Trade[]; removed: string[] }; fields: Said; there: Five; /** what it was called and is priced in, for once the thing itself has gone */ title?: string; quoted?: string }
/** What going back would lose, or null for nothing. `ours` has only its owner's alert in it: other people's stay where they are. */
export function aside(there: Five, ours: Five): Aside | null {
  const had = by(there.trades), mine = by(ours.trades), all = ours.trades ?? [], added = all.filter((t) => !had.has(t.id)), changed = all.filter((t) => had.has(t.id) && !same(t, had.get(t.id))), removed = [...had.keys()].filter((id) => !mine.has(id));
  const a = kept(there), b = kept(ours), fields: Said = Object.fromEntries(([...FIELDS, 'alerts'] as const).flatMap((k) => same(a[k], b[k]) ? [] : [[k, b[k] ?? null]]));
  return added.length || changed.length || removed.length || Object.keys(fields).length ? { trades: { added, changed, removed }, fields, there: a } : null;
}
/** Set aside a second time: with what was already, each once and as it was last. */
export function gathered(had: Aside | null, more: Aside | null): Aside | null {
  if (!had || !more) return more ?? had; const join = (a: Trade[], b: Trade[]) => ordered([...new Map([...a, ...b].map((t) => [t.id, t])).values()]), { title = had.title, quoted = had.quoted } = more;
  // (what there was before the first buy: the first one is theirs. One made since only counts what the older one has, which isn't what they said was right)
  const start = had.trades.added.find((t) => t.id === 'start'), added = join(had.trades.added, more.trades.added.filter((t) => !start || t.id !== 'start'));
  return { ...title === undefined ? {} : { title }, ...quoted === undefined ? {} : { quoted }, trades: { added, changed: join(had.trades.changed, more.trades.changed), removed: [...new Set([...had.trades.removed, ...more.trades.removed])] }, fields: { ...had.fields, ...more.fields }, there: more.there };
}
/** It as the older InFlite last had it. Where that had no buys, how many and what they cost stay as they came to: it can hold those. */
export function asThere<T extends Five>(there: Five, ours: T): T { const n = { ...ours }; for (const k of ALL) delete n[k]; Object.assign(n, kept(there)); return Object.assign(n, tidied(n)); }
const HELD = { isa: 'an ISA', sipp: 'a pension', gia: 'an ordinary account' };
/** (An alert is its owner's own, so its figure is never said.) */
const KEPT: Record<Exclude<keyof Five, 'trades'>, (v: Said) => [string, string | false]> = {
  interest: ({ interest: i }) => ['the older InFlite’s interest rate', i ? `${i.rate}%` : 'none'], held: ({ held: h }) => ['where the older InFlite says it’s held', h ? HELD[h] : 'not said'],
  since: ({ since: s }) => ['the day the older InFlite says it was bought', s ? dateName(s, '') : 'not said'], alerts: () => ['the older InFlite’s price alert', false],
};
/** Coming again: `now` is it as it has just been read, and what was set aside goes back over that wherever they haven't changed it since. `left` is
 *  what's still to be put back, and `put` how many buys and sales were. `ask`: the older InFlite never had buys for this, and it now gives a number
 *  they don't come to, so someone has to say which is right. `use` is what they said: these buys ('here'), or that number ('there'). */
export function rejoined<T extends Five & Pick<Money, 'units'>>(x: Aside, now: T, use?: 'here' | 'there'): { now: T; left: Aside | null; put: number; say: string[]; ask: { there: number; here: number } | null } {
  const n = { ...now }, say: string[] = [], { added, changed, removed } = x.trades, was = by(x.there.trades), mine = by(now.trades); let put = 0, ask: { there: number; here: number } | null = null;
  for (const k of [...FIELDS, 'alerts'] as const) {
    if (!(k in x.fields) || same(now[k] ?? null, x.fields[k])) continue;
    if (same(now[k], x.there[k])) { if (x.fields[k] === null) delete n[k]; else Object.assign(n, { [k]: x.fields[k] }); } else { const [what, ours] = KEPT[k](x.fields); say.push(`Kept ${what}${ours === false ? '' : `. Here it was ${ours}`}`); }
  }
  // (written here while the question waited: that's neither side's of it, and is counted whichever is right)
  const its = by(added), since = was.size ? [] : (now.trades ?? []).filter((t) => t.id !== 'start' && !t.id.startsWith('g1-') && !its.has(t.id)), own = [...added, ...since], said = since.length ? pooled((now.trades ?? []).filter((t) => !since.includes(t))).units : now.units ?? 0;
  const fresh = added.filter((t) => !mine.has(t.id)), all = [...now.trades ?? [], ...fresh], here = pooled(own).units;
  if (!was.size && fresh.length && use !== 'here' && (now.trades?.length || Math.abs(here - (now.units ?? 0)) > 1e-6)) { if (!use) ask = { there: said, here }; }
  else {
    const over = by(changed.filter((t) => same(mine.get(t.id), was.get(t.id)) && mine.has(t.id))), off = new Set(removed.filter((id) => mine.has(id))), base = !was.size && use === 'here' ? own : all;
    // (one they've changed or taken off as well stays as they have it, and that's said: it was written here, and isn't kept after this)
    const lost = changed.filter((t) => !over.has(t.id) && !same(mine.get(t.id), t)).length; if (lost) say.push(`Kept the older InFlite’s side of ${count(lost, 'buy or sale', 'buys and sales')} changed in both`);
    put = fresh.length + over.size + off.size; if (put) Object.assign(n, { trades: ordered(base.filter((t) => !off.has(t.id)).map((t) => over.get(t.id) ?? t)) });
  }
  return { now: Object.assign(n, tidied(n)), left: ask ? { ...x, fields: {} } : null, put, say, ask };
}
