// What's money's own about moving here from the older InFlite, and back. Most of it is homes.ts's and late.ts's, as for any
// other part. But investments are added up, so a buy that's lost or here twice is a wrong number and not only an odd one:
// buys and sales, interest, what it's held in, since when, and their own alert are put together line by line
// (views/pool.ts), against what the older one last had, which `came.there` keeps. What it can't be told when they go back
// is set aside in `homes.was`, by item, and put back over what it has if they come again.
import { prefixOf, type AnswerOf, type Found, type ItemData } from '@inflite/contract';
import { newId } from '@inflite/server';
import { merged } from './apply.ts';
import type { Ctx } from './env.ts';
import type { Came } from './homes.ts';
import { said } from './journal.ts';
import type { Arriving } from './late.ts';
import { ALERT_SAID, Stale, commit, contentOf, dataOf, detachQuietly, emptied, explain, findAll, journalled, onlyAlerts, sameAlerts, settled, toItem, type Entry, type Row, type Write } from './store.ts';
import { aside, asThere, gathered, joined, pooled, rejoined, type Aside, type Five, type Said, type Trade } from './views/pool.ts';
import { clip, count, dateName, listOf, money as pounds } from './views/say.ts';
import { minorOf, symbolOf } from './views/worth.ts';
import { quoted, sayChanged, sayMade } from './words.ts';

export const MARKETS = 'gen1-markets';
type Money = ItemData['money'];
/** What else it said of one, so that what's changed there can be told from what's changed here. */
type Is = { title?: string } & Partial<Pick<Money, 'kind' | 'units' | 'each' | 'cost' | 'account' | 'amount'>>;
type There = Five & { is?: Is };
const KEYS = ['trades', 'interest', 'held', 'since', 'alerts'] as const, COUNT = ['kind', 'units', 'each', 'cost'] as const;
const bare = <T extends object>(o: T): T => JSON.parse(JSON.stringify(o)) as T, same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);
/** The five, with only their own alert. */
const fiveOf = (d: Money, me: string): Five => bare({ trades: d.trades, interest: d.interest, held: d.held, since: d.since, alerts: d.alerts?.filter((a) => a.id === me) });
const parsed = (k: Pick<Came, 'there'>): There => k.there ? JSON.parse(k.there) as There : {};
/** Those five put on it, and everyone else's alerts as they were. */
function withFive(d: Money, f: Five, me: string): Money {
  const n: Money = { ...d }, others = (d.alerts ?? []).filter((a) => a.id !== me), alerts = [...others, ...(f.alerts ?? []).filter((a) => a.id === me)]; for (const k of KEYS) delete n[k];
  return Object.assign(n, f, alerts.length ? { alerts } : { alerts: undefined });
}
/** (What it's worth isn't said of something with a price: that moves all day, and nobody has changed anything) */
const isOf = (title: string, d: Money): Is => bare({ title, kind: d.kind, units: d.units, each: d.each, cost: d.cost, account: d.account, amount: d.symbol ? undefined : d.amount });

/** As it moves: what each has just now is what the older one last had. After `remember`, in the same batch. */
export const rememberThere = (db: D1Database, me: string) => db.prepare(`UPDATE came SET there = (SELECT json_patch('{}', json_object(${['trades', 'interest', 'held', 'since'].map((k) => `'${k}', json_extract(i.data, '$.${k}')`).join(', ')},
  'alerts', json((SELECT json_group_array(json(a.value)) FROM json_each(i.data, '$.alerts') a WHERE json_extract(a.value, '$.id') = ?1)),
  'is', json_object('title', i.title, ${['kind', 'units', 'each', 'cost', 'account'].map((k) => `'${k}', json_extract(i.data, '$.${k}')`).join(', ')}, 'amount', CASE WHEN json_extract(i.data, '$.symbol') IS NULL THEN json_extract(i.data, '$.amount') END))) FROM items i WHERE i.id = came.item) WHERE account = ?1 AND source = '${MARKETS}'`).bind(me);
/** How many buys and sales are about to come across. */
export const tradesThere = async (db: D1Database, me: string) => (await db.prepare(`SELECT coalesce(sum(json_array_length(data, '$.trades')), 0) AS n FROM items WHERE owner = ?1 AND source = '${MARKETS}' AND deleted IS NULL`).bind(me).first<number>('n'))!;

/* ---- in words ---- */
const named = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 6 });
const priced = (n: number, cur = 'GBP') => { try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 4 }).format(n); } catch { return `${named(n)} ${cur}`; } };
const lineOf = (t: Trade, d: Money) => `${t.times !== undefined ? `One became ${named(t.times)}` : `${t.id === 'start' ? 'Had' : t.units! < 0 ? 'Sold' : 'Bought'} ${named(Math.abs(t.units ?? 0))}${t.price === undefined ? '' : ` at ${priced(t.price, d.quoted)}`}`} on ${dateName(t.on, '')}`;
/** Each of them, as far as there's room. */
function listed(all: readonly Trade[], d: Money): string { const out: string[] = []; let n = 0; for (const t of all) { const s = lineOf(t, d); if (n + s.length > 440) break; out.push(s); n += s.length + 2; } return `${out.join('; ')}${out.length < all.length ? `; and ${all.length - out.length} more` : ''}.`; }
/** (what there was before the first one isn't a buy anyone wrote) */
const wrote = (all: readonly Trade[]) => all.filter((t) => t.id !== 'start'), buys = (all: readonly Trade[]) => { const of = wrote(all); return of.every((t) => t.times === undefined && (t.units ?? 0) > 0) ? count(of.length, 'buy') : count(of.length, 'buy or sale', 'buys and sales'); };
/** How much is set aside, or would be. */
export interface Written { added: number; /** sales are among those */ sales: boolean; changed: number; removed: number; /** rates, days and alerts */ fields: number; /** whole investments they've removed here, which the older one keeps, as it still has what was bought and sold of them */ gone: number }
const written = (all: readonly Aside[]): Written => ({ added: all.reduce((n, a) => n + wrote(a.trades.added).length, 0), sales: all.some((a) => a.trades.added.some((t) => !((t.units ?? 0) > 0))), changed: all.reduce((n, a) => n + wrote(a.trades.changed).length, 0), removed: all.reduce((n, a) => n + a.trades.removed.length, 0), fields: all.reduce((n, a) => n + Object.keys(a.fields).filter((k) => k !== 'since' || !a.trades.added.some((t) => t.id === 'start')).length, 0), gone: 0 });

/* ---- what the older one says once it lives here ---- */
/** Theirs of the same thing, by its symbol, for what's new there: it may be here already. Where there's more than one, it's what they hold. One that's only followed, and that others can see, is never it: what they hold would be put on that for everyone. */
export async function twins(db: D1Database, me: string, found: Found[]): Promise<Map<string, Row>> {
  const symbols = found.flatMap((f) => f.type === 'money' && symbolOf(f.data) ? [symbolOf(f.data)!] : []); if (!symbols.length) return new Map();
  const HOLDS = "(json_extract(data, '$.kind') = 'holding' AND (coalesce(json_extract(data, '$.units'), 0) > 0 OR json_extract(data, '$.trades[0]') IS NOT NULL))";
  const { results } = await db.prepare(`SELECT * FROM items WHERE owner = ?1 AND type = 'money' AND source = 'inflite' AND deleted IS NULL AND json_extract(data, '$.kind') IN ('holding', 'watch') AND (space = ?1 OR ${HOLDS}) AND upper(trim(json_extract(data, '$.symbol'))) IN (SELECT value FROM json_each(?2)) ORDER BY ${HOLDS}, created DESC`).bind(me, JSON.stringify(symbols)).all<Row>();
  return new Map(results.map((r) => [symbolOf(dataOf<'money'>(r))!, r]));
}
/** One of theirs from there, that late.ts was about to put away. False: it's to go on, as it would with anything else. */
export function lateMoney(a: Arriving, k: Came | null, r: Row, f: Extract<Found, { type: 'money' }>, mark: string): boolean {
  const { c } = a, me = c.actor.account, now = +c.now, is = isOf(f.title.trim(), f.data);
  const says: Said = Object.fromEntries(KEYS.flatMap((key): [string, unknown][] => f.data[key] !== undefined ? [[key, key === 'alerts' ? f.data.alerts!.filter((x) => x.id === me) : f.data[key]]] : f.clear?.includes(key) ? [[key, null]] : []));
  const holds = (d: Money) => d.kind !== 'watch' && !!(d.units || d.trades?.length), symbol = symbolOf(f.data), mine = symbol ? a.twins?.get(symbol) : undefined, stands = (m: Row) => { if (f.data.kind === 'holding' && f.data.units) a.entries.push({ ...said(c, me, `The older InFlite has ${named(f.data.units)} of ${quoted(toItem(m, c.actor))} now. Yours here is as it was`, 'connector', a.who), item: m.id, version: m.version }); return true; };
  if (!k) {
    // (new there, and here already: what's only followed here becomes that one. What they hold here as well is never added to, or it would count twice)
    if (!mine) { a.there.push([f.ref, JSON.stringify({ ...fiveOf(f.data, me), is })]); return false; }
    const d = dataOf<'money'>(mine), only = !holds(d), had: Came = { account: me, source: a.connector, ref: f.ref, item: mine.id, version: mine.version, mark: null, chip: null, readonly: 0, settled: 0, gone: 0, missing: null, at: now, there: JSON.stringify({ ...fiveOf(d, me), is: { ...isOf(mine.title, d), title: is.title } }) };
    a.also.push(c.env.DB.prepare('INSERT INTO came (account, source, ref, item, version, mark, chip, settled, at, there) VALUES (?1, ?2, ?3, ?4, ?5, NULL, NULL, ?6, ?7, ?8)').bind(me, a.connector, f.ref, mine.id, mine.version, only ? 0 : 1, now, had.there));
    if (only) return lateMoney(a, had, mine, f, mark);
    return stands(mine);
  }
  const o = dataOf<'money'>(r), was = parsed(k).is ?? isOf(r.title, o), theirs = says.trades;
  // (only followed here, and others can see it: what they hold there is theirs alone, in a thing of its own, which it's known as from now on)
  if (r.space !== me && !holds(o) && holds(f.data) && (r.deleted !== null ? !k.gone && r.gone !== null : mark !== k.mark && (COUNT.some((x) => !same(is[x], was[x])) || JSON.stringify(parsed(k).trades ?? []) !== JSON.stringify(theirs ?? parsed(k).trades ?? [])))) {
    if (mine && holds(dataOf<'money'>(mine))) { a.seen.push([k.ref, k.mark, mark]); return stands(mine); }
    const known = (i: Row, there: string) => { a.also.push(c.env.DB.prepare('UPDATE came SET item = ?4, version = ?5, there = ?6 WHERE account = ?1 AND source = ?2 AND ref = ?3').bind(me, k.source, k.ref, i.id, i.version, there)); };
    if (mine && mine.id !== r.id) { const d = dataOf<'money'>(mine), there = JSON.stringify({ ...fiveOf(d, me), is: { ...isOf(mine.title, d), title: is.title } }); known(mine, there); return lateMoney(a, { ...k, item: mine.id, version: mine.version, there }, mine, f, mark); }
    const n = merged({ ...r, ...emptied('money'), id: newId(prefixOf('money')), space: me, readonly: 0, mark: null, chip: null, because: null, version: 1, seq: 0, created: now, updated: now, deleted: null, gone: null }, f, [], c.actor.zone); detachQuietly(n);
    known(n, JSON.stringify({ ...fiveOf(f.data, me), is })); a.seen.push([k.ref, k.mark, mark]); a.sum.added++; a.sum.late.push([f.ref, n.id]);
    const w: Write = { was: null, now: n, entry: { ...explain(c, 'made', null, n, sayMade(toItem(n, c.actor)), { by: 'connector', who: a.who, title: 'Came late from the older InFlite', text: 'It was added in the older InFlite.' }), before: null } }; a.writes.push(w); a.fresh.push(w); return true;
  }
  // (a number they've typed here, with no buys behind it, stands as it is: buys that come to another would only be written over it)
  if (theirs?.length && o.units && !o.trades?.length && Math.abs(o.units - (was.units ?? 0)) > 1e-6 && Math.abs(o.units - pooled(theirs).units) > 1e-6) delete says.trades;
  const j = joined(parsed(k), fiveOf(o, me), says), next = JSON.stringify({ ...j.there, ...theirs?.length ? { trades: theirs } : {}, is });
  // (taken away there and back again: all of it as it is there. Unless they've written it here themselves meanwhile, which stands)
  if (r.deleted !== null) { a.there.push([f.ref, next]); if (k.gone || r.gone === null || !mine || !holds(dataOf<'money'>(mine))) return false; if (mark === k.mark) return true; a.seen.push([k.ref, k.mark, mark]); return stands(mine); }
  if (mark === k.mark) { if (k.missing !== null) a.seen.push([k.ref, k.mark, mark]); return true; }
  let d = withFive(o, j.now, me); const n: Row = { ...r }, had: string[] = [], news = (...of: (keyof Is)[]) => of.some((x) => !same(is[x], was[x])), free = (...of: Exclude<keyof Is, 'title'>[]) => of.every((x) => same(d[x], was[x])), take = (...of: Exclude<keyof Is, 'title'>[]) => { for (const x of of) if (is[x] === undefined) delete d[x]; else Object.assign(d, { [x]: is[x] }); };
  if (news('title')) { if (same(r.title, was.title)) n.title = f.title.trim(); else if (r.title !== is.title) had.push(`the name “${clip(is.title!, 80)}”`); }
  // (how many there are and what they cost come from what was bought and sold, wherever that was written)
  if (j.now.trades?.length) { if (d.kind === 'watch') d.kind = 'holding'; if (news(...COUNT)) delete d.cost; }
  else if (news(...COUNT)) { if (free(...COUNT)) take(...COUNT); else if (!COUNT.every((x) => same(d[x], is[x]))) had.push(is.kind === 'watch' || !is.units ? 'none of them' : `${named(is.units)} of them${is.each === undefined ? '' : `, at ${priced(is.each, f.data.quoted)} each`}`); }
  if (news('account')) { if (free('account')) take('account'); }
  if (news('amount') && is.amount !== undefined) { if (free('amount')) take('amount'); else if (d.amount !== is.amount) had.push(`${pounds(is.amount, f.data.currency)}`); }
  if (f.data.quoted) d.quoted ??= f.data.quoted; d = bare(d); const row = settled({ ...n, data: JSON.stringify(d) }); a.seen.push([k.ref, k.mark, mark]); a.there.push([k.ref, next]);
  const tell = (say: string, why?: string) => { a.entries.push({ ...said(c, r.owner, say, 'connector', a.who), item: r.id, version: r.version, ...why ? { why: why.slice(0, 500) } : {} }); };
  for (const s of j.say) tell(`${s}: ${quoted(toItem(r, c.actor))}`);
  if (had.length) tell(`Kept ${quoted(toItem(r, c.actor))} as you have it, though it was changed in the older InFlite too`, `There, it has ${listOf(had)}.`);
  if (contentOf(row) === contentOf(r) && sameAlerts(row, r)) return true;
  const to: Row = { ...row, version: r.version + 1, updated: now }, only = onlyAlerts(r, to), w: Write = { was: r, now: to, entry: explain(c, 'changed', r, to, only ? ALERT_SAID : sayChanged(toItem(r, c.actor), toItem(to, c.actor), c.actor.zone, null), { by: 'connector', who: a.who }) }; to.because = r.because;
  a.writes.push(w); if (r.version === k.version) a.untold.push(w); a.sum.changed++; a.sum.late.push([f.ref, r.id]); return true;
}

/* ---- going back ---- */
export type Asides = Record<string, Aside>;
/** Whether the older one can have it again under the ref it had: a price, a followed company, a balance in pounds, or what's gone into an ISA. (One they share too: it's theirs, and came from there shared) */
export const fits = (r: Row) => { const d = dataOf<'money'>(r); return !r.sealed && (d.kind === 'holding' || d.kind === 'watch' ? !!d.symbol : d.kind === 'account' ? d.currency === 'GBP' && d.amount >= 0 : d.kind === 'isa'); };
/** One on its way back: as the older one last had it, and what it can't be told. `k` null: it was made here, so the older one can be given all but what was bought and sold, and an alert at a price. */
export function setAside(k: Pick<Came, 'there'> | null, r: Row, me: string): { data: string; aside: Aside | null } {
  const d = dataOf<'money'>(r), ours = fiveOf(d, me), { is: _, ...there } = k ? parsed(k) : { ...ours, trades: undefined, alerts: ours.alerts?.filter((x) => x.above === undefined && x.below === undefined) } as There, five = bare(there);
  // (with other people's alerts as they are)
  const kept = aside(five, ours); return { data: JSON.stringify(bare(withFive({ ...asThere(five, d), alerts: d.alerts }, five, me))), aside: kept && { ...kept, title: r.title, ...d.quoted ? { quoted: d.quoted } : {} } };
}
/** Said on the thing itself, so that each buy can be read for as long as it's away. */
export const asideSaid = (c: Ctx, r: Row, a: Aside): Entry[] => wrote([...a.trades.added, ...a.trades.changed]).length ? [{ ...said(c, r.owner, `Set aside ${buys([...a.trades.added, ...a.trades.changed])} of ${quoted(toItem(r, c.actor))} written here, for if you move again`, 'you', c.actor.name), item: r.id, version: r.version, why: listed([...a.trades.added, ...a.trades.changed], dataOf<'money'>(r)) }] : [];
export const keptSaid = (all: Asides): string => { const t = wrote(Object.values(all).flatMap((a) => a.trades.added)); return t.length ? ` ${buys(t)} written here ${t.length === 1 ? 'is' : 'are'} kept for if you move again.` : ''; };
export const gather = (had: Aside | undefined, more: Aside | null) => gathered(had ?? null, more);
/** What's away since they went back, thing by thing, for them to read and to keep a copy of. */
export async function asideOf(c: Ctx): Promise<AnswerOf<'moves.aside'>['items']> {
  const all = JSON.parse(await c.env.DB.prepare(`SELECT json_extract(was, '$.aside') AS aside FROM homes WHERE account = ?1 AND part = '${MARKETS}' AND back IS NOT NULL`).bind(c.actor.account).first<string>('aside') ?? '{}') as Asides, rows = await findAll(c.env.DB, Object.keys(all));
  return Object.entries(all).map(([id, { trades: t, fields, there, ...x }]) => {
    const r = rows.get(id), of = r && r.owner === c.actor.account && r.type === 'money' ? r : null, had = new Map((there.trades ?? []).map((x) => [x.id, x])), quoted = (of ? dataOf<'money'>(of).quoted : undefined) ?? x.quoted;
    return { id, title: of?.title || x.title || 'Something that’s gone', ...quoted ? { quoted } : {}, added: wrote(t.added), changed: wrote(t.changed), removed: wrote(t.removed.flatMap((x) => had.get(x) ?? [])), fields: ([...KEYS] as (typeof KEYS)[number][]).filter((k): k is 'interest' | 'held' | 'since' | 'alerts' => k in fields && (k !== 'since' || !t.added.some((x) => x.id === 'start'))) };
  }).filter((x) => x.added.length + x.changed.length + x.removed.length + x.fields.length).sort((a, b) => a.title.localeCompare(b.title));
}
/** The older one wouldn't have it after all, so it stays here: what was set aside of it as it went is put back on it, and leaves the list in the batch that's to follow. */
export async function stays(c: Ctx, r: Row): Promise<D1PreparedStatement[]> {
  const db = c.env.DB, me = c.actor.account, key = `$.aside."${r.id}"`, x = r.type !== 'money' ? null : await db.prepare(`SELECT json_extract(was, ?2) AS aside FROM homes WHERE account = ?1 AND part = '${MARKETS}'`).bind(me, key).first<string | null>('aside'); if (!x) return [];
  const d = dataOf<'money'>(r), { now } = rejoined(JSON.parse(x) as Aside, { ...d, alerts: fiveOf(d, me).alerts }, 'here'); r.data = JSON.stringify(bare(withFive({ ...now, alerts: d.alerts }, fiveOf(now, me), me)));
  return [db.prepare(`UPDATE homes SET was = json_remove(was, ?2) WHERE account = ?1 AND part = '${MARKETS}'`).bind(me, key)];
}
/** What would be set aside if they went back now, with whatever is already. */
export async function writtenHere(db: D1Database, me: string, had: Asides = {}, made: Row[] = []): Promise<Written> {
  const { results } = await db.prepare(`SELECT * FROM came WHERE account = ?1 AND source = '${MARKETS}' AND settled = 0`).bind(me).all<Came>(), rows = await findAll(db, results.map((k) => k.item)), all: Asides = { ...had }; let gone = 0;
  const add = (r: Row, x: Aside | null) => { const g = gather(all[r.id], x); if (g) all[r.id] = g; };
  for (const k of results) { const r = rows.get(k.item); if (r?.deleted && r.gone === null && !k.gone && parsed(k).trades?.length) gone++; if (r && r.owner === me && r.deleted === null && r.version !== k.version && fits(r)) add(r, setAside(k, r, me).aside); }
  for (const r of made) add(r, setAside(null, r, me).aside); return { ...written(Object.values(all)), gone };
}

/* ---- and coming again ---- */
const AT_ONCE = 20;
/** What's been put back so far, to be said once: buys and sales, and whether anything else was. */
interface Put { all: Trade[]; more: boolean }
/** Puts back what was set aside, one thing at a time, each in a batch with its leaving the list: stopped anywhere, what's left is what's still there.
 *  `use` is what they've said of those they were asked about, by item: their buys ('here'), or the older one's number ('there').
 *  Answers how many are still to be put back, and what's to be asked: the item, a space, and the question. */
export async function putBack(c: Ctx, use: ReadonlyMap<string, string | null>): Promise<{ waiting: number; differ: string[] }> {
  const db = c.env.DB, me = c.actor.account, asks = new Map<string, string>(), WHERE = `WHERE account = ?1 AND part = '${MARKETS}' AND back IS NULL`; let done = 0;
  for (let turn = 0; ;) {
    const home = await db.prepare(`SELECT was FROM homes ${WHERE}`).bind(me).first<{ was: string }>(), was = JSON.parse(home?.was ?? '{}') as { aside?: Asides; put?: Put | null }, left = Object.entries(was.aside ?? {}).filter(([id]) => !asks.has(id)), [id, x] = left[0] ?? [];
    if (!id || !x) {
      // (said once, when all of it that can be is back)
      if (was.put) { await db.batch([...was.put.all.length || was.put.more ? journalled(db, [said(c, me, `Put back ${wrote(was.put.all).length ? `${buys(was.put.all)} you’d written` : 'what you’d changed'} here before`, 'you', c.actor.name)]) : [], db.prepare(`UPDATE homes SET was = json_remove(was, '$.put') ${WHERE}`).bind(me)]); c.touch(me); }
      return { waiting: 0, differ: [...asks].slice(0, AT_ONCE).map(([i, q]) => `${i} ${q}`) };
    }
    if (done >= AT_ONCE) return { waiting: left.length, differ: [] };
    const r = (await findAll(db, [id])).get(id), entries: Entry[] = [], key = `$.aside."${id}"`, gone = () => db.prepare(`UPDATE homes SET was = json_remove(was, ?2) ${WHERE}`).bind(me, key), tell = (say: string, why?: string) => { entries.push({ ...said(c, me, say, 'you', c.actor.name), ...r ? { item: r.id, version: r.version } : {}, ...why ? { why } : {} }); };
    try {
      if (!r || r.deleted !== null || r.owner !== me || r.type !== 'money') { if (wrote(x.trades.added).length) tell(`Didn’t put back ${buys(x.trades.added)}, because what they were of has gone`, listed(x.trades.added, r?.type === 'money' ? dataOf<'money'>(r) : { kind: 'holding', amount: 0, currency: 'GBP' })); await commit(db, [], [gone(), ...journalled(db, entries)]); done++; turn = 0; continue; }
      const d = dataOf<'money'>(r), which = use.get(id), b = rejoined(x, { ...d, alerts: fiveOf(d, me).alerts }, which === 'here' || which === 'there' ? which : undefined), n = settled({ ...r, data: JSON.stringify(bare(withFive({ ...b.now, alerts: d.alerts }, fiveOf(b.now, me), me))) }), changed = contentOf(n) !== contentOf(r) || !sameAlerts(n, r);
      for (const s of b.say) tell(`${s}: ${quoted(toItem(r, c.actor))}`);
      if (which === 'there' && !b.put && wrote(x.trades.added).length) tell(`Kept ${named(d.units ?? 0)} of ${quoted(toItem(r, c.actor))}, and didn’t put back ${buys(x.trades.added)} written here`, listed(x.trades.added, d));
      const mine = new Set([...x.trades.added, ...x.trades.changed].map((t) => t.id)), had = new Set((d.trades ?? []).map((t) => JSON.stringify(t))), put: Put = { all: [...was.put?.all ?? [], ...(dataOf<'money'>(n).trades ?? []).filter((t) => mine.has(t.id) && !had.has(JSON.stringify(t)))], more: !!was.put?.more || changed };
      const more = [b.left ? db.prepare(`UPDATE homes SET was = json_set(was, ?2, json(?3)) ${WHERE}`).bind(me, key, JSON.stringify(b.left)) : gone(), db.prepare(`UPDATE homes SET was = json_set(was, '$.put', json(?2)) ${WHERE}`).bind(me, JSON.stringify(put))];
      if (b.ask) asks.set(id, `${r.title}: ${named(b.ask.there)} in the older InFlite, and the buys you wrote here come to ${named(b.ask.here)}.`);
      if (b.ask && !changed && !Object.keys(x.fields).length) continue;
      const to: Row = { ...n, version: r.version + 1, updated: +c.now }; await commit(db, changed ? [{ was: r, now: to }] : [], [...more, ...journalled(db, entries)]); if (changed) c.touch(to.space, 'items', to.seq); done++; turn = 0;
    } catch (e) { if (!(e instanceof Stale) || turn++ >= 4) throw e; }
  }
}
/** Something the older one has that's here and isn't from there: written here as well, or InFlite's own by now, as anything that was shared once became. Only they can say which is right. `both`: what came from there is here too. */
export async function twice(db: D1Database, me: string, symbols: string[]): Promise<{ title: string; both: boolean } | null> {
  const { results } = await db.prepare(`SELECT title, source, data FROM items WHERE owner = ?1 AND type = 'money' AND deleted IS NULL AND source IN ('inflite', '${MARKETS}') AND json_extract(data, '$.kind') = 'holding' AND json_extract(data, '$.symbol') IS NOT NULL ORDER BY created DESC`).bind(me).all<Pick<Row, 'title' | 'source' | 'data'>>(), by = (own: boolean) => new Map(results.filter((r) => (r.source !== MARKETS) === own).map((r) => [symbolOf(dataOf<'money'>(r)), r.title])), ours = by(true), its = by(false);
  for (const s of symbols.map((x) => x.toUpperCase())) { const title = ours.get(s); if (title !== undefined) return { title, both: its.has(s) }; } return null;
}
