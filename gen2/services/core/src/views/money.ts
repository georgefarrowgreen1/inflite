// Money: what's due, what renews, what's gone in and out, and what's held. (Statements are read in import.ts.)
import type { Actor, AnswerOf, ItemData, ItemOf } from '@inflite/contract';
import { gen1Json, iso, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { toItem, visible, type Row } from '../store.ts';
import { current, payAction, payable } from './day.ts';
import { importViews } from './import.ts';
import { addDays, dayAt, instantOn, monthOf, nextDay, shortOf, zoneOr } from './when.ts';
export { alike, freshOf, settles } from './import.ts';

type Money = AnswerOf<'money.get'>; type Cash = ItemOf<'money'>;
/* ---- what's held ---- */
const CREDIT = 'Prices from Yahoo Finance, which may be delayed.';
interface Markets { signedIn?: boolean; at?: number; holdings?: { symbol?: unknown; name?: unknown; qty?: unknown }[]; quotes?: Record<string, { name?: string; price?: number; chg?: number; chgPct?: number; cur?: string; time?: number } | undefined>; rates?: Record<string, number | undefined> }
type Held = NonNullable<Money['investments']>;
/** What isn't known of one that's as someone, or something, last wrote it down. */
const UNPRICED = { price: null, quoted: null, at: null, session: null, stale: false, back: null }, UNSAID = { stale: false, rates: null, left: [], cost: null };
async function markets(env: Env, actor: Actor): Promise<Held | null> {
  if (!actor.gen1) return null; let m: Markets; try { m = await gen1Json<Markets>(env, actor, 'markets', '/api/markets/me'); } catch { return null; } if (!m.signedIn || !Array.isArray(m.holdings)) return null;
  let value = 0, change = 0, time = 0; const out: Held['holdings'] = [];
  for (const h of m.holdings) {
    const units = Number(h.qty), symbol = String(h.symbol ?? ''); if (!(units > 0) || !symbol) continue; const q = m.quotes?.[symbol], rate = m.rates?.[q?.cur ?? 'GBP'], worth = q?.price !== undefined && rate !== undefined ? Math.round(units * q.price * rate * 100) : NaN;
    // (one with no price just now is listed without a value, and left out of the total, never counted as nothing)
    if (!Number.isSafeInteger(worth)) { out.push({ name: String(h.name || symbol), symbol, units, value: null, change: null, ...UNPRICED }); continue; }
    value += worth; change += Math.round(units * (q!.chg ?? 0) * rate! * 100); time = Math.max(time, q!.time ?? 0); out.push({ name: String(h.name || q!.name || symbol), symbol, units, value: worth, change: typeof q!.chgPct === 'number' ? Math.round(q!.chgPct * 100) / 100 : null, ...UNPRICED });
  }
  return out.length ? { value, currency: 'GBP', change, holdings: out.sort((a, b) => (b.value ?? -1) - (a.value ?? -1)), priced: time ? iso(time * 1000) : null, credit: CREDIT, ...UNSAID } : null;
}
/** When what's written on one was true: the day it was given for, or when it was last written. */
const asOf = (i: Cash, zone: string) => i.allDay ? iso(instantOn(zone, i.allDay, '12:00')) : i.updated;
/** What connectors have said is held, or someone wrote down, for someone Markets doesn't know or while it isn't answering. */
function held(items: Cash[], zone: string): Held | null {
  if (!items.length) return null; const live = items.some((i) => i.source !== 'inflite'), mineToo = items.some((i) => i.source === 'inflite'), by = new Map<string, number>(); for (const i of items) by.set(i.data.currency, (by.get(i.data.currency) ?? 0) + Math.abs(i.data.amount)); const currency = [...by].sort((a, b) => b[1] - a[1])[0]![0], mine = items.filter((i) => i.data.currency === currency);
  return { value: mine.reduce((n, i) => n + i.data.amount, 0), currency, change: 0, holdings: items.map((i) => ({ name: i.title, symbol: i.data.symbol ?? '', units: i.data.units ?? 0, value: i.data.currency === currency ? i.data.amount : null, change: null, id: i.id, ...UNPRICED })), priced: items.map((i) => asOf(i, zone)).sort()[0]!, credit: live ? mineToo ? 'As your connections last gave it, and as you wrote it down.' : 'As your connections last gave it.' : 'As you last wrote it down.', ...UNSAID };
}

export const moneyViews: Pick<Handlers<'core', Env>, 'money.get' | 'money.import'> = {
  ...importViews,
  async 'money.get'(c) {
    const db = c.env.DB, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), month = monthOf(today), year = monthOf(addDays(month.from, -335)).from, spaces = JSON.stringify(await visible(db, c.actor));
    const ask = async (where: string, ...v: (string | number)[]) => (await db.prepare(`SELECT * FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND ${where}`).bind(spaces, ...v).all<Row>()).results.map((r) => ({ r, i: toItem(r, c.actor) as Cash }));
    const [bills, paid, sums, rest, live, months, may] = await Promise.all([ask("json_extract(data, '$.kind') IN ('bill', 'subscription')"), ask("json_extract(data, '$.kind') IN ('payment', 'income') ORDER BY coalesce(all_day, date(coalesce(starts, created) / 1000, 'unixepoch')) DESC, created DESC, id LIMIT 60"),
      db.prepare("SELECT json_extract(data, '$.currency') AS currency, count(*) AS n, sum(CASE WHEN json_extract(data, '$.amount') > 0 THEN json_extract(data, '$.amount') ELSE 0 END) AS got, sum(CASE WHEN json_extract(data, '$.amount') < 0 THEN -json_extract(data, '$.amount') ELSE 0 END) AS went FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') IN ('payment', 'income') AND all_day >= ?2 AND all_day < ?3 GROUP BY 1 ORDER BY n DESC").bind(spaces, month.from, month.to).all<{ currency: string; n: number; got: number; went: number }>(),
      ask("json_extract(data, '$.kind') IN ('holding', 'account') ORDER BY title, id"), markets(c.env, c.actor),
      db.prepare("SELECT substr(all_day, 1, 7) AS month, json_extract(data, '$.currency') AS currency, sum(max(json_extract(data, '$.amount'), 0)) AS got, sum(max(-json_extract(data, '$.amount'), 0)) AS went FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') IN ('payment', 'income') AND all_day >= ?2 AND all_day < ?3 GROUP BY 1, 2 ORDER BY 1, 2").bind(spaces, year, month.to).all<{ month: string; currency: string; got: number; went: number }>(),
      db.prepare("SELECT space FROM members WHERE account = ?1 AND role IN ('owner', 'edit')").bind(c.actor.account).all<{ space: string }>()]);
    const next = (r: Row, d: ItemData['money']) => d.due ? current(d.due, d.repeat, d.paid ? dayAt(zone, Date.parse(d.paid)) : undefined, shortOf(r)) : d.paid ? null : '9999';
    const edit = new Set([c.actor.account, ...may.results.map((x) => x.space)]), pay: Money['pay'] = {};
    for (const { r, i } of bills) { const on = i.data.kind === 'bill' && payable(r, i) && edit.has(r.space) ? next(r, i.data) : null; if (on) pay[i.id] = payAction(i, on === '9999' ? today : on, +c.now, shortOf(r), { who: c.actor.account, on: today }); }
    const line = (kind: string) => bills.filter((x) => x.i.data.kind === kind).flatMap(({ r, i }) => { let on = next(r, i.data); if (kind === 'subscription' && on && i.data.repeat && i.data.due && on < today) on = nextDay(i.data.repeat, i.data.due, addDays(today, -1), shortOf(r)); return on ? [{ on, i: on === '9999' ? i : { ...i, data: { ...i.data, due: on } } }] : []; }).sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : a.i.title < b.i.title ? -1 : 1).map((x) => x.i);
    const main = sums.results[0], others = rest.filter(({ r, i }) => i.data.kind === 'holding' && !(live && r.source === 'gen1-markets')).map((x) => x.i), more = held(live ? others.filter((i) => i.data.currency === 'GBP') : others, zone);
    return {
      due: line('bill'), subscriptions: line('subscription'), payments: paid.map((x) => x.i),
      accounts: rest.filter((x) => x.i.data.kind === 'account').map(({ i }) => ({ name: i.data.account && i.data.account !== i.title ? `${i.title}, ${i.data.account}` : i.title, balance: i.data.amount, currency: i.data.currency, asOf: asOf(i, zone) })),
      investments: live && more ? { ...live, value: live.value + more.value, holdings: [...live.holdings, ...more.holdings] } : live ?? more, month: { in: main?.got ?? 0, out: main?.went ?? 0, currency: main?.currency ?? 'GBP' },
      kept: rest.map((x) => x.i), owing: bills.filter((x) => x.i.data.owed?.length).map((x) => x.i), pay, months: months.results.map((m) => ({ month: m.month, currency: m.currency, in: m.got, out: m.went })),
      watching: [], plan: { goal: null, adding: 0, reinvest: true, growth: null, evening: false }, isa: null,
    };
  },
};
