// Money: what's due, what renews, what's gone in and out, and what's held. (Statements are read in import.ts.)
import type { Actor, AnswerOf, ItemData, ItemOf } from '@inflite/contract';
import { gen1Json, iso, type Handlers } from '@inflite/server';
import { broke, type Ctx, type Env } from '../env.ts';
import { keptHere, partsHere } from '../homes.ts';
import { pricesFor, type History, type Kept, type Quote, type Rates } from '../prices/index.ts';
import { RATES_CREDIT } from '../prices/rates.ts';
import { sessionOf } from '../prices/session.ts';
import { within } from '../spaces.ts';
import { toItem, visible, type Row } from '../store.ts';
import { current, payAction, payable } from './day.ts';
import { importViews } from './import.ts';
import { paidTo } from './income.ts';
import { isaOf } from './isa.ts';
import { planOf } from './plan.ts';
import { holds, olders } from './watch.ts';
import { addDays, dayAt, monthOf, nextDay, shortOf, zoneOr } from './when.ts';
import { asSaid, minorOf, moved, pence, sold, symbolOf, thingOf, valued, type Known, type Line, type Thing } from './worth.ts';
export { alike, freshOf, settles } from './import.ts';

type Money = AnswerOf<'money.get'>; type Cash = ItemOf<'money'>; type Holding = NonNullable<Money['investments']>['holdings'][number];
/** When what's written on one was true: the day it was given for, or when it was last written. */
const asOf = (i: Cash, zone: string) => iso(thingOf(i, zone).said);

/* ---- what's held ---- */
/** Whose prices the first InFlite's are. */
const CREDIT = 'Prices from Yahoo Finance, which may be delayed.';
/** How long an answer waits for prices. What's late is in the next one. */
const WAIT = 2500;
/** What's held and followed as the first InFlite's Markets has it, at its own prices: until someone's investments have moved, that's where they are. */
interface Older { held: Thing[]; watching: Thing[]; quotes: Map<string, Kept<Quote>>; rates: Record<string, number> }
interface Markets { signedIn?: boolean; at?: number; holdings?: { symbol?: unknown; name?: unknown; qty?: unknown; cost?: unknown; since?: unknown; buys?: unknown }[]; rates?: Record<string, unknown>;
  quotes?: Record<string, { name?: string; price?: unknown; prev?: unknown; chg?: unknown; cur?: string; time?: unknown; tz?: string; kind?: string; ex?: string; stale?: boolean; open?: { start?: unknown; end?: unknown } | null } | undefined> }
const real = (x: unknown): number | null => typeof x === 'number' && Number.isFinite(x) ? x : null;
/** What it says, while their investments are still there. Null when they've moved, when they've disconnected it and kept what it gave, or when it isn't answering: then what's here is priced here. */
async function markets(env: Env, actor: Actor): Promise<Markets | null> { if (!actor.gen1) return null; const [here, kept] = await Promise.all([partsHere(env.DB, actor.account), keptHere(env.DB, actor.account, 'gen1-markets')]); if (kept || here.has('gen1-markets')) return null; try { return await gen1Json<Markets>(env, actor, 'markets', '/api/markets/me'); } catch { return null; } }
function older(m: Markets | null, kept: readonly Cash[], now: number): Older | null {
  if (!m?.signedIn || !Array.isArray(m.holdings)) return null;
  const quotes: Older['quotes'] = new Map(), rates = Object.fromEntries(Object.entries(m.rates ?? {}).flatMap(([c, n]) => real(n) !== null && real(n)! > 0 ? [[c, real(n)!]] : [])), held: Thing[] = [], watching: Thing[] = [];
  for (const [s, q] of Object.entries(m.quotes ?? {})) {
    const symbol = symbolOf({ symbol: s }), price = real(q?.price); if (!symbol || !q || price === null) continue; const chg = real(q.chg), time = real(q.time), from = real(q.open?.start), to = real(q.open?.end);
    quotes.set(symbol, { at: m.at ?? now, stale: !!q.stale, value: { symbol, name: q.name ?? s, kind: KINDS.find((k) => k === q.kind) ?? 'share', currency: q.cur || 'GBP', where: q.ex ?? '', zone: q.tz || 'Europe/London', price, before: real(q.prev) ?? (chg === null ? null : price - chg), time: time === null ? null : time * 1000, day: null, year: null, hours: from !== null && to !== null ? { from: from * 1000, to: to * 1000 } : null } });
  }
  for (const h of m.holdings) {
    const symbol = symbolOf({ symbol: String(h.symbol ?? '') }), units = real(Number(h.qty)); if (!symbol || units === null) continue; const q = quotes.get(symbol)?.value, title = String(h.name || q?.name || symbol), mine = kept.find((i) => symbolOf(i.data) === symbol);
    // (its buys and sales are on what the connector brought, and are only right while they come to as many)
    if (units > 0) held.push({ title, said: now, data: mine?.data.trades?.length && Math.abs((mine.data.units ?? 0) - units) < 1e-6 ? mine.data : { kind: 'holding', amount: 0, currency: 'GBP', symbol, units, ...(real(h.cost) !== null ? { each: real(h.cost)!, ...(q ? { quoted: q.currency } : {}) } : {}), ...(real(h.since) ? { since: dayAt('Europe/London', real(h.since)!) } : {}) } });
    else if (!h.buys && !mine) watching.push({ title, said: now, data: { kind: 'watch', amount: 0, currency: 'GBP', symbol } });
  }
  return { held, watching, quotes, rates };
}
const KINDS = ['share', 'trust', 'fund', 'index', 'crypto', 'currency'] as const;
/** Everything they hold and follow, at prices from here, and from the first InFlite for what's still there. */
async function investments(c: Ctx, pricesOf: typeof pricesFor, items: Cash[], there: Markets | null, zone: string): Promise<Pick<Money, 'investments' | 'watching'>> {
  const by = +c.now, until = Date.now() + WAIT, left = () => Math.max(0, until - Date.now()), day = dayAt('Europe/London', by), own = (a: Cash, b: Cash) => Number(b.space === 'me') - Number(a.space === 'me');
  // (what somebody else has shared from theirs isn't in this one's. Nor is one added here until it's been told of it: that's counted here, unless it has one of those itself)
  const brought = (i: Cash) => i.source === 'gen1-markets' && i.owner === c.actor.account, from = older(there, items.filter(brought), by), its = new Set(from?.held.map((t) => t.data.symbol)), here = items.filter((i) => !(from && i.data.kind === 'holding' && brought(i) && (i.ref || its.has(symbolOf(i.data) ?? undefined)))).sort(own), things = [...from?.held ?? [], ...here.filter((i) => i.data.kind === 'holding').map((i) => thingOf(i, zone))], kept = here.filter((i) => i.data.kind === 'watch' && symbolOf(i.data)).map((i) => thingOf(i, zone)), following = [...kept, ...from?.watching.filter((t) => !kept.some((k) => symbolOf(k.data) === t.data.symbol)) ?? []];
  const held = things.filter((t) => !sold(t.data)), priced = [...held.filter((t) => !asSaid(t)), ...following], want = [...new Set(priced.map((t) => symbolOf(t.data)!))].filter((s) => !from?.quotes.has(s)), abroad = (all: (string | undefined)[]) => [...new Set(all.flatMap((x) => x && x !== 'GBP' && !from?.rates[x] ? [x] : []))];
  let quotes: Known<Quote> = new Map(), rates: Kept<Rates> = { value: { on: '', per: {} }, at: by, stale: false }, paid: Known<History> = new Map(), ours = '', known: string[] = [], lines = new Map<string, number[]>();
  // (Money still opens, with its bills, whatever goes wrong with prices)
  try {
    const since = [...new Set(held.filter((t) => !asSaid(t) && (t.data.trades?.length || t.data.since)).map((t) => symbolOf(t.data)!))], said = abroad(held.flatMap((t) => [t.data.currency, t.data.quoted]));
    if (want.length || said.length || since.length) {
      const prices = pricesOf(c); ours = prices.credit;
      if (want.length || said.length) [quotes, rates] = await Promise.all([want.length ? prices.quotes(want, 'held', left()) : quotes, prices.rates(said, left())]);
      // (something may be sold in money that nothing here mentions)
      known = abroad([...said, ...[...quotes.values()].map((q) => q?.value.currency)]); if (known.some((x) => !rates.value.per[x])) rates = await prices.rates(known, left());
      // (what they've been paid is asked last, so that a price never waits for it)
      if (since.length) paid = await prices.histories(since, 'held', left());
    }
  } catch (e) { broke('prices', e); }
  if (from) { quotes = new Map([...quotes, ...from.quotes]); rates = { ...rates, value: { on: rates.value.on || day, per: { ...rates.value.per, ...from.rates } } }; }
  if (held.length) try { lines = await pricesOf(c).lately([...new Set(held.filter((t) => !asSaid(t)).map((t) => symbolOf(t.data)!))]); } catch (e) { broke('prices', e); }
  const w = valued(things, quotes, rates, by);
  const row = (l: Pick<Line, 'thing' | 'value' | 'change' | 'quote' | 'stale' | 'written'>): Holding => {
    const { thing: t, quote: q } = l, on = !l.written && q?.price != null ? q : null, s = symbolOf(t.data), history = s ? paid.get(s)?.value : undefined, got = on && history ? paidTo(t.data, history, day) : null, r = on ? w.rate(on.currency) : null, line = on && s ? lines.get(s) : undefined;
    return { name: t.title, symbol: s ?? t.data.symbol ?? '', units: t.data.units ?? 0, value: l.value, change: l.change, ...(t.id ? { id: t.id } : {}), price: on?.price ?? null, quoted: on?.currency.length === 3 && on.currency !== 'XXX' ? on.currency : null, at: on ? on.time === null ? null : iso(on.time) : l.written ? iso(t.said) : null, session: on ? sessionOf(on, by, l.stale) : null, stale: !!on && l.stale, back: got && r !== null ? pence(got.reduce((n, x) => n + x.amount, 0) * r, minorOf(w.currency)) : null, ...(line ? { line } : {}) };
  };
  const watching = following.map((thing) => { const k = quotes.get(symbolOf(thing.data)!), q = k?.value ?? null; return row({ thing, value: null, change: q && moved(q, by), quote: q, stale: k?.stale ?? false, written: false }); });
  if (!w.lines.length) return { investments: null, watching };
  // (one that wasn't there in time isn't in the answer. One there's no such thing as is, as nothing, and won't be there next time either)
  const late = want.some((s) => !quotes.has(s)) || (rates.stale && known.some((x) => !rates.value.per[x]));
  const times = w.lines.flatMap((l) => !l.written && l.value !== null && l.quote?.time ? [l.quote.time] : []), written = w.lines.filter((l) => l.written && l.value !== null), given = written.some((l) => l.thing.given || l.thing.lately), typed = written.some((l) => !l.thing.given && !l.thing.lately);
  // (whoever gave what's in the total is said, and nobody who didn't)
  const credits = new Set([...w.lines.filter((l) => !l.written && l.value !== null).map((l) => from?.quotes.has(symbolOf(l.thing.data)!) ? CREDIT : ours), ...known.some((x) => rates.value.per[x]) && w.rates ? [RATES_CREDIT] : []]);
  const how = given ? typed ? 'as your connections last gave it, and as you wrote it down' : 'as your connections last gave it' : 'as you last wrote it down', credit = [...credits, written.length ? credits.size ? `The rest is ${how}.` : `${how[0]!.toUpperCase()}${how.slice(1)}.` : ''].filter(Boolean).join(' ');
  return { watching, investments: { value: w.value, currency: w.currency, change: w.change, holdings: w.lines.map(row).sort((a, b) => (b.value ?? -1) - (a.value ?? -1)), priced: times.length ? iso(Math.max(...times)) : written.length ? iso(Math.min(...written.map((l) => l.thing.said))) : null, credit, stale: w.stale || late, rates: w.rates, left: w.left, cost: w.cost } };
}

/** What was paid on one day, in one currency, of one sort: `least` is the most that went out in one go, and `title` who that was to. */
interface Bit { day: string; currency: string; sort: string; n: number; got: number; went: number; least: number; title: string }
/** The month those come to: in whichever currency there are most payments in (or, of two with as many, the first by its letters), and a day and a sort at a time in each. */
function monthBy(month: string, bits: Bit[]): { main?: { currency: string; n: number; got: number; went: number }; by: NonNullable<Money['month']['by']> } {
  const all = new Map<string, { currency: string; n: number; got: number; went: number }>(), days = new Map<string, NonNullable<Money['month']['by']>['days'][number]>(), sorts = new Map<string, { name: string; currency: string; out: number }>();
  for (const b of bits) {
    const m = all.get(b.currency) ?? { currency: b.currency, n: 0, got: 0, went: 0 }; m.n += b.n; m.got += b.got; m.went += b.went; all.set(b.currency, m);
    const d = days.get(`${b.day} ${b.currency}`) ?? { on: b.day, currency: b.currency, in: 0, out: 0 }; d.in += b.got; d.out += b.went; if (b.least < 0 && -b.least > (d.most?.amount ?? 0)) d.most = { title: b.title, amount: -b.least }; days.set(`${b.day} ${b.currency}`, d);
    if (b.sort && b.went) { const s = sorts.get(`${b.sort} ${b.currency}`) ?? { name: b.sort, currency: b.currency, out: 0 }; s.out += b.went; sorts.set(`${b.sort} ${b.currency}`, s); }
  }
  return { main: [...all.values()].sort((a, b) => b.n - a.n || (a.currency < b.currency ? -1 : 1))[0], by: { month, days: [...days.values()], sorts: [...sorts.values()].sort((a, b) => b.out - a.out || (a.name < b.name ? -1 : 1)) } };
}

/** With whatever gives the prices: the one there is, or one a test makes up. */
export const moneyWith = (from: typeof pricesFor): Pick<Handlers<'core', Env>, 'money.get' | 'money.import'> => ({
  ...importViews,
  async 'money.get'(c) {
    const db = c.env.DB, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), month = monthOf(today), year = monthOf(addDays(month.from, -335)).from, spaces = JSON.stringify(await visible(db, c.actor));
    const ask = async (where: string, ...v: (string | number)[]) => (await db.prepare(`SELECT * FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND ${where}`).bind(spaces, ...v).all<Row>()).results.map((r) => ({ r, i: toItem(r, c.actor) as Cash }));
    const [bills, paid, sums, rest, plan, months, may, there, here] = await Promise.all([ask("json_extract(data, '$.kind') IN ('bill', 'subscription')"), ask("json_extract(data, '$.kind') IN ('payment', 'income') ORDER BY coalesce(all_day, date(coalesce(starts, created) / 1000, 'unixepoch')) DESC, created DESC, id LIMIT 60"),
      // (this month, by day, currency and sort: its own sums are these added up, so that they can't disagree. A name that isn't in a sum is that of the row its one min() is from)
      db.prepare("SELECT all_day AS day, json_extract(data, '$.currency') AS currency, trim(coalesce(json_extract(data, '$.category'), '')) AS sort, count(*) AS n, total(max(json_extract(data, '$.amount'), 0)) AS got, total(max(-json_extract(data, '$.amount'), 0)) AS went, min(json_extract(data, '$.amount')) AS least, title FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') IN ('payment', 'income') AND all_day >= ?2 AND all_day < ?3 GROUP BY 1, 2, 3 ORDER BY 1, 2, 3").bind(spaces, month.from, month.to).all<Bit>(),
      ask("json_extract(data, '$.kind') IN ('holding', 'account', 'watch', 'isa') ORDER BY title, id"), planOf(db, c.actor.account),
      db.prepare("SELECT substr(all_day, 1, 7) AS month, json_extract(data, '$.currency') AS currency, total(max(json_extract(data, '$.amount'), 0)) AS got, total(max(-json_extract(data, '$.amount'), 0)) AS went FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') IN ('payment', 'income') AND all_day >= ?2 AND all_day < ?3 GROUP BY 1, 2 ORDER BY 1, 2").bind(spaces, year, month.to).all<{ month: string; currency: string; got: number; went: number }>(),
      db.prepare(`SELECT space FROM members WHERE account = ?1 AND role IN ('owner', 'edit')${within(c.actor, 'space')}`).bind(c.actor.account).all<{ space: string }>(), markets(c.env, c.actor), partsHere(db, c.actor.account)]);
    const next = (r: Row, d: ItemData['money']) => d.due ? current(d.due, d.repeat, d.paid ? dayAt(zone, Date.parse(d.paid)) : undefined, shortOf(r)) : d.paid ? null : '9999';
    const edit = new Set([c.actor.account, ...may.results.map((x) => x.space)]), pay: Money['pay'] = {};
    for (const { r, i } of bills) { const on = i.data.kind === 'bill' && payable(r, i) && edit.has(r.space) ? next(r, i.data) : null; if (on) pay[i.id] = payAction(i, on === '9999' ? today : on, +c.now, shortOf(r), { who: c.actor.account, on: today }); }
    const line = (kind: string) => bills.filter((x) => x.i.data.kind === kind).flatMap(({ r, i }) => { let on = next(r, i.data); if (kind === 'subscription' && on && i.data.repeat && i.data.due && on < today) on = nextDay(i.data.repeat, i.data.due, addDays(today, -1), shortOf(r)); return on ? [{ on, i: on === '9999' ? i : { ...i, data: { ...i.data, due: on } } }] : []; }).sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : a.i.title < b.i.title ? -1 : 1).map((x) => x.i);
    const { main, by } = monthBy(month.from.slice(0, 7), sums.results), kept = rest.map((x) => x.i), told = await investments(c, from, kept, there, zone);
    return {
      due: line('bill'), subscriptions: line('subscription'), payments: paid.map((x) => x.i),
      accounts: rest.filter((x) => x.i.data.kind === 'account').map(({ i }) => ({ name: i.data.account && i.data.account !== i.title ? `${i.title}, ${i.data.account}` : i.title, balance: i.data.amount, currency: i.data.currency, asOf: asOf(i, zone) })),
      ...told, month: { in: main?.got ?? 0, out: main?.went ?? 0, currency: main?.currency ?? 'GBP', by },
      kept, owing: bills.filter((x) => x.i.data.owed?.length).map((x) => x.i), pay, months: months.results.map((m) => ({ month: m.month, currency: m.currency, in: m.got, out: m.went })),
      plan, ...(kept.filter(holds).some(olders(c.actor.account, here)) ? { older: true } : {}), isa: isaOf(kept, c.actor.account, dayAt('Europe/London', +c.now)),
    };
  },
});
export const moneyViews = moneyWith(pricesFor);
