// Money: what's due, what renews, what's gone in and out, and what's held. And reading a bank's statement: each payment
// is kept once however often it's sent, and one that settles a bill marks it paid.
import { Refused, type Actor, type AnswerOf, type ItemData, type ItemOf } from '@inflite/contract';
import { gen1Json, iso, newId, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { said, type Together } from '../journal.ts';
import { Stale, change, commit, explain, journalled, settled, toItem, visible, type Row, type Write } from '../store.ts';
import { current, paidPatch, payAction, payable } from './day.ts';
import { clip, count, dayName, listOf, money } from './say.ts';
import { payeeKey, readStatement, type Payment } from './statement.ts';
import { addDays, dayAt, daysFrom, instantOn, monthOf, nextDay, shortOf, zoneOr } from './when.ts';

type Money = AnswerOf<'money.get'>; type Cash = ItemOf<'money'>;
/* ---- what's held ---- */
const CREDIT = 'Prices from Yahoo Finance, which may be delayed.';
interface Markets { signedIn?: boolean; at?: number; holdings?: { symbol?: unknown; name?: unknown; qty?: unknown }[]; quotes?: Record<string, { name?: string; price?: number; chg?: number; chgPct?: number; cur?: string; time?: number } | undefined>; rates?: Record<string, number | undefined> }
type Held = NonNullable<Money['investments']>;
async function markets(env: Env, actor: Actor): Promise<Held | null> {
  if (!actor.gen1) return null; let m: Markets; try { m = await gen1Json<Markets>(env, actor, 'markets', '/api/markets/me'); } catch { return null; } if (!m.signedIn || !Array.isArray(m.holdings)) return null;
  let value = 0, change = 0, time = 0; const out: Held['holdings'] = [];
  for (const h of m.holdings) {
    const units = Number(h.qty), symbol = String(h.symbol ?? ''); if (!(units > 0) || !symbol) continue; const q = m.quotes?.[symbol], rate = m.rates?.[q?.cur ?? 'GBP'], worth = q?.price !== undefined && rate !== undefined ? Math.round(units * q.price * rate * 100) : NaN;
    // (one with no price just now is listed without a value, and left out of the total, never counted as nothing)
    if (!Number.isSafeInteger(worth)) { out.push({ name: String(h.name || symbol), symbol, units, value: null, change: null }); continue; }
    value += worth; change += Math.round(units * (q!.chg ?? 0) * rate! * 100); time = Math.max(time, q!.time ?? 0); out.push({ name: String(h.name || q!.name || symbol), symbol, units, value: worth, change: typeof q!.chgPct === 'number' ? Math.round(q!.chgPct * 100) / 100 : null });
  }
  return out.length ? { value, currency: 'GBP', change, holdings: out.sort((a, b) => (b.value ?? -1) - (a.value ?? -1)), priced: time ? iso(time * 1000) : null, credit: CREDIT } : null;
}
/** When what's written on one was true: the day it was given for, or when it was last written. */
const asOf = (i: Cash, zone: string) => i.allDay ? iso(instantOn(zone, i.allDay, '12:00')) : i.updated;
/** Something held that was all sold: what's kept of it is what was bought and sold, and there's nothing to count. */
const none = (i: Cash) => !i.data.units && !!i.data.trades?.length;
/** What connectors have said is held, or someone wrote down, for someone Markets doesn't know or while it isn't answering. */
function held(items: Cash[], zone: string): Held | null {
  if (!items.length) return null; const live = items.some((i) => i.source !== 'inflite'), mineToo = items.some((i) => i.source === 'inflite'), by = new Map<string, number>(); for (const i of items) by.set(i.data.currency, (by.get(i.data.currency) ?? 0) + Math.abs(i.data.amount)); const currency = [...by].sort((a, b) => b[1] - a[1])[0]![0], mine = items.filter((i) => i.data.currency === currency);
  return { value: mine.reduce((n, i) => n + i.data.amount, 0), currency, change: 0, holdings: items.map((i) => ({ name: i.title, symbol: i.data.symbol ?? '', units: i.data.units ?? 0, value: i.data.currency === currency && !(i.data.symbol && !i.data.amount) ? i.data.amount : null, change: null, id: i.id })), priced: items.map((i) => asOf(i, zone)).sort()[0]!, credit: live ? mineToo ? 'As your connections last gave it, and as you wrote it down.' : 'As your connections last gave it.' : 'As you last wrote it down.' };
}

/* ---- statements ---- */
const words = (s: string) => new Set(s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !NOISE.has(w)));
const NOISE = new Set(['the', 'and', 'ltd', 'plc', 'limited', 'bill', 'payment', 'direct', 'debit', 'card', 'com', 'www', 'services', 'service', 'group']);
/** Whether two names are likely the same payee: one runs on from the other, or they share a telling word. */
export function alike(a: string, b: string): boolean { const [x, y] = [payeeKey(a), payeeKey(b)]; if (x && y && Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x))) return true; const w = words(b); return [...words(a)].some((v) => w.has(v)); }
/** The part of a payment's ref that says which account it's in. */
const accountKey = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60);
const refOf = (account: string, p: Payment, nth: number) => `${account}|${p.date}|${p.amount}|${p.currency}|${payeeKey(p.payee).slice(0, 80)}|${nth}`;
interface Known { at: string; payee: string; nth: number; used: boolean }
/** Which payments aren't here yet. Three identical ones on a statement are three payments; the same three sent again are none. */
export function freshOf(rows: Payment[], refs: string[], account: string): { p: Payment; ref: string }[] {
  // (by day and amount, so that a long statement isn't compared with all of itself)
  const known = refs.map((r): Known => { const [, date, amount, currency, payee, nth] = r.split('|'); return { at: `${date}|${amount}|${currency}`, payee: payee!, nth: Number(nth), used: false }; }), by = new Map<string, Known[]>(); for (const k of known) { const had = by.get(k.at); if (had) had.push(k); else by.set(k.at, [k]); }
  const take = (all: Payment[], ok: (a: string, b: string) => boolean) => all.filter((p) => { const had = by.get(`${p.date}|${p.amount}|${p.currency}`)?.find((k) => !k.used && ok(payeeKey(p.payee).slice(0, 80), k.payee)); if (had) had.used = true; return !had; });
  // (another kind of file from the same bank can cut the name short)
  const fresh = take(take(rows, (a, b) => a === b), (a, b) => a.startsWith(b) || b.startsWith(a));
  const top = new Map<string, number>(); for (const k of known) { const at = `${k.at}|${k.payee}`; top.set(at, Math.max(top.get(at) ?? -1, k.nth)); }
  return fresh.map((p) => { const at = `${p.date}|${p.amount}|${p.currency}|${payeeKey(p.payee).slice(0, 80)}`, nth = (top.get(at) ?? -1) + 1; top.set(at, nth); return { p, ref: refOf(account, p, nth) }; });
}
export interface Settles { row: Row; due: string; p: Payment; /** the days before it that nothing was found for */ missed: string[] }
/** Unpaid bills these payments settle, in the order they're paid: the same money going the same way, near the day, to a payee that sounds like it; or to
 *  anyone, on the day itself, if it's the only one. A bill that comes round is there once for each day of it that's been paid. */
export function settles(rows: { row: Row; item: Cash }[], all: Payment[], fresh: Set<Payment>, zone: string, today: string): Settles[] {
  const span = all.map((p) => p.date).sort(), first = span[0] ?? '', last = span.at(-1) ?? '';
  const sums = new Map<string, Payment[]>(), used = new Set<Payment>(), out: Settles[] = [], left = new Map<Row, Cash>(); for (const p of all) { const sum = `${p.amount} ${p.currency}`, had = sums.get(sum); if (had) had.push(p); else sums.set(sum, [p]); }
  /** How many days before and after the day it's due a payment can be for it. */
  const either = (row: Row, { data: d }: Cash, due: string) => { const gap = d.repeat ? daysFrom(due, nextDay(d.repeat, d.due!, due, shortOf(row)) ?? addDays(due, 60)) : 60; return { early: Math.min(10, Math.floor(gap / 2)), late: Math.min(21, Math.ceil(gap / 2)) }; };
  const pays = (row: Row, i: Cash, due: string, named: boolean, its: (p: Payment) => boolean = () => true): Payment | undefined => {
    const d = i.data, { early, late } = either(row, i, due);
    // (a bill that comes again has moved on once it's paid, so only a payment that's new here can settle it)
    const near = (sums.get(`${d.amount} ${d.currency}`) ?? []).filter((p) => !used.has(p) && its(p) && (!d.repeat || fresh.has(p)) && daysFrom(due, p.date) >= -early && daysFrom(due, p.date) <= late);
    const name = [i.title, d.payee ?? ''].join(' '), away = (p: Payment) => Math.abs(daysFrom(due, p.date)), sure = near.filter((p) => alike(p.payee, name) || (d.payee && alike(p.payee, d.payee))).sort((a, b) => away(a) - away(b))[0], only = near.filter((p) => away(p) <= 2);
    return named ? sure : only.length === 1 && near.length === 1 ? only[0] : undefined;
  };
  const known = rows.filter((x) => x.item.data.amount).map(({ row, item }) => ({ row, item, paidOn: item.data.paid ? dayAt(zone, Date.parse(item.data.paid)) : undefined })).toSorted((a, b) => (a.item.data.due ?? a.paidOn ?? '') < (b.item.data.due ?? b.paidOn ?? '') ? -1 : 1);
  /** Whether a payment is likely the one a bill that's paid already has had: on the day it was paid, or else nearer that bill than any that isn't paid. */
  const had = (due: string, paidOn: string, d: Cash['data']) => (p: Payment) => p.date === paidOn || !known.some(({ item: { data: o } }) => o.due && (o.repeat || !o.paid) && o.amount === d.amount && o.currency === d.currency && Math.abs(daysFrom(o.due, p.date)) < Math.abs(daysFrom(due, p.date)));
  // (that one doesn't pay another; and a name that fits counts before a day that does)
  for (const named of [true, false]) {
    const before = new Set(out.map((x) => x.row));
    for (const { row, item, paidOn } of known) { const due = item.data.due ?? paidOn, p = paidOn && due && !item.data.repeat && pays(row, item, due, named, had(due, paidOn, item.data)); if (p) used.add(p); }
    // (each bill has one, then those that come round and have moved on have another, until there's nothing more. A day that's gone by with nothing for it
    //  is passed over last of all, and only for a payment that has the name)
    for (let more = true, over = false; more || (named && !over);) {
      over = !more; more = false; for (const { row, item: was, paidOn } of known) {
        if (before.has(row)) continue; const had = left.get(row), item = had ?? was, due = item.data.due && !(had && had.data.paid) && current(item.data.due, item.data.repeat, had ? undefined : paidOn, shortOf(row)), missed: string[] = []; if (!due) continue;
        // (the day after one that's paid here has to have come, or it's paid all but on the day: the same money sooner than that is for something else)
        const paying = (on: string) => pays(row, item, on, named, had || missed.length ? (p) => on <= today || Math.abs(daysFrom(on, p.date)) <= 2 : undefined); let on: string | null = due, p = paying(due);
        // (only a day this statement would have it for: from before it could have been paid to after. And never for a shared one, which someone else may have paid)
        const covered = (on: string) => { const { early, late } = either(row, item, on), to = addDays(on, late); return addDays(on, -early) >= first && to <= last && to < today; };
        if (over && item.data.repeat && !item.data.split?.length) while (!p && on && missed.length < 400 && covered(on)) { missed.push(on); on = nextDay(item.data.repeat, item.data.due!, on, shortOf(row)); if (on) p = paying(on); } if (!p || !on) continue;
        used.add(p); out.push({ row, due: on, p, missed }); if (item.data.repeat) { left.set(row, after(item, on, p, shortOf(row), zone, '')); more = true; } else before.add(row);
      }
    }
  }
  return out;
}
/** A bill once a payment has settled the day it was due. */
const after = (i: Cash, due: string, p: Payment, how: ReturnType<typeof shortOf>, zone: string, who: string): Cash => ({ ...i, data: Object.fromEntries(Object.entries({ ...i.data, ...paidPatch(i, due, instantOn(zone, p.date, '12:00'), how, { who, on: p.date }) }).filter(([, v]) => v !== null)) as Cash['data'] });
/** Payments in one file, and in one write. */
const MOST = 20_000, LOT = 300;
const blank = (c: Ctx): Omit<Row, 'id' | 'title' | 'ref' | 'data' | 'all_day'> => ({ type: 'money', space: c.actor.account, owner: c.actor.account, source: 'statement', sealed: 0, readonly: 0, starts: null, ends: null, all_day_until: null, repeats: 0, links: '[]', because: null, mark: null, chip: null, version: 1, seq: 0, created: +c.now, updated: +c.now, deleted: null, gone: null });

export const moneyViews: Pick<Handlers<'core', Env>, 'money.get' | 'money.import'> = {
  async 'money.get'(c) {
    const db = c.env.DB, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), month = monthOf(today), year = monthOf(addDays(month.from, -335)).from, spaces = JSON.stringify(await visible(db, c.actor));
    const ask = async (where: string, ...v: (string | number)[]) => (await db.prepare(`SELECT * FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND ${where}`).bind(spaces, ...v).all<Row>()).results.map((r) => ({ r, i: toItem(r, c.actor) as Cash }));
    const [bills, paid, sums, rest, live, months, may] = await Promise.all([ask("json_extract(data, '$.kind') IN ('bill', 'subscription')"), ask("json_extract(data, '$.kind') IN ('payment', 'income') ORDER BY coalesce(all_day, date(coalesce(starts, created) / 1000, 'unixepoch')) DESC, created DESC, id LIMIT 60"),
      db.prepare("SELECT json_extract(data, '$.currency') AS currency, count(*) AS n, sum(CASE WHEN json_extract(data, '$.amount') > 0 THEN json_extract(data, '$.amount') ELSE 0 END) AS got, sum(CASE WHEN json_extract(data, '$.amount') < 0 THEN -json_extract(data, '$.amount') ELSE 0 END) AS went FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') IN ('payment', 'income') AND all_day >= ?2 AND all_day < ?3 GROUP BY 1 ORDER BY n DESC").bind(spaces, month.from, month.to).all<{ currency: string; n: number; got: number; went: number }>(),
      ask("json_extract(data, '$.kind') IN ('holding', 'account', 'watch', 'isa') ORDER BY title, id"), markets(c.env, c.actor),
      db.prepare("SELECT substr(all_day, 1, 7) AS month, json_extract(data, '$.currency') AS currency, sum(max(json_extract(data, '$.amount'), 0)) AS got, sum(max(-json_extract(data, '$.amount'), 0)) AS went FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') IN ('payment', 'income') AND all_day >= ?2 AND all_day < ?3 GROUP BY 1, 2 ORDER BY 1, 2").bind(spaces, year, month.to).all<{ month: string; currency: string; got: number; went: number }>(),
      db.prepare("SELECT space FROM members WHERE account = ?1 AND role IN ('owner', 'edit')").bind(c.actor.account).all<{ space: string }>()]);
    const next = (r: Row, d: ItemData['money']) => d.due ? current(d.due, d.repeat, d.paid ? dayAt(zone, Date.parse(d.paid)) : undefined, shortOf(r)) : d.paid ? null : '9999';
    const edit = new Set([c.actor.account, ...may.results.map((x) => x.space)]), pay: Money['pay'] = {};
    for (const { r, i } of bills) { const on = i.data.kind === 'bill' && payable(r, i) && edit.has(r.space) ? next(r, i.data) : null; if (on) pay[i.id] = payAction(i, on === '9999' ? today : on, +c.now, shortOf(r), { who: c.actor.account, on: today }); }
    const line = (kind: string) => bills.filter((x) => x.i.data.kind === kind).flatMap(({ r, i }) => { let on = next(r, i.data); if (kind === 'subscription' && on && i.data.repeat && i.data.due && on < today) on = nextDay(i.data.repeat, i.data.due, addDays(today, -1), shortOf(r)); return on ? [{ on, i: on === '9999' ? i : { ...i, data: { ...i.data, due: on } } }] : []; }).sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : a.i.title < b.i.title ? -1 : 1).map((x) => x.i);
    const main = sums.results[0], others = rest.filter(({ r, i }) => i.data.kind === 'holding' && !none(i) && !(live && r.source === 'gen1-markets')).map((x) => x.i), more = held(live ? others.filter((i) => i.data.currency === 'GBP') : others, zone);
    return {
      due: line('bill'), subscriptions: line('subscription'), payments: paid.map((x) => x.i),
      accounts: rest.filter((x) => x.i.data.kind === 'account').map(({ i }) => ({ name: i.data.account && i.data.account !== i.title ? `${i.title}, ${i.data.account}` : i.title, balance: i.data.amount, currency: i.data.currency, asOf: asOf(i, zone) })),
      investments: live && more ? { ...live, value: live.value + more.value, holdings: [...live.holdings, ...more.holdings] } : live ?? more, month: { in: main?.got ?? 0, out: main?.went ?? 0, currency: main?.currency ?? 'GBP' },
      kept: rest.map((x) => x.i), owing: bills.filter((x) => x.i.data.owed?.length).map((x) => x.i), pay, months: months.results.map((m) => ({ month: m.month, currency: m.currency, in: m.got, out: m.went })),
    };
  },
  async 'money.import'(c) {
    const db = c.env.DB, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), name = clip(c.body.account, 100), account = accountKey(name), s = readStatement(c.body.text, { currency: c.body.currency.toUpperCase(), today }); if (s.rows.length > MOST) throw new Refused('too_big', `That file has more than ${MOST.toLocaleString('en-GB')} payments. Export a shorter stretch of it.`);
    const days = s.rows.map((r) => r.date).sort(), first = days[0]!, last = days[days.length - 1]!;
    // (one that was removed here is still known, so sending the file again doesn't bring it back)
    const refs = (await db.prepare("SELECT ref FROM items WHERE owner = ?1 AND source = 'statement' AND ref >= ?2 AND ref < ?3").bind(c.actor.account, `${account}|${first}`, `${account}|${last}~`).all<{ ref: string }>()).results.map((r) => r.ref), fresh = freshOf(s.rows, refs, account);
    const { results: open } = await db.prepare("SELECT i.* FROM items i LEFT JOIN members m ON m.space = i.space AND m.account = ?1 WHERE i.deleted IS NULL AND (i.readonly = 0 OR json_extract(i.data, '$.repeat') IS NULL) AND i.type = 'money' AND json_extract(i.data, '$.kind') = 'bill' AND (i.space = ?1 OR m.role IN ('owner', 'edit'))").bind(c.actor.account).all<Row>();
    const paid = settles(open.map((row) => ({ row, item: toItem(row, c.actor) as Cash })), s.rows, new Set(fresh.map((x) => x.p)), zone, today);
    const missedOf = (row: Row) => paid.flatMap((x) => x.row === row ? x.missed : []), rows = [...new Set(paid.map((x) => x.row))];
    const answer = { found: s.rows.length, fresh: fresh.length, first, last, sample: s.rows.toSorted((a, b) => a.date < b.date ? 1 : -1).slice(0, 8).map((r) => ({ date: r.date, payee: r.payee, amount: r.amount, currency: r.currency })), matched: rows.length, passed: rows.flatMap((row) => missedOf(row).length ? [{ title: row.title, days: missedOf(row) }] : []), skipped: s.skipped }; if (!c.body.save) return answer; const entry = said(c, c.actor.account, `Read ${count(fresh.length, 'payment')} from your ${name} statement`, 'you', c.actor.name);
    const writes = fresh.map(({ p, ref }): Write => ({ was: null, now: settled({ ...blank(c), id: newId('itm'), title: p.payee || 'Payment', ref, all_day: p.date, data: JSON.stringify({ kind: p.amount < 0 ? 'payment' : 'income', amount: p.amount, currency: p.currency, account: name, ...(p.payee ? { payee: clip(p.payee, 200) } : {}), ...(p.category ? { category: clip(p.category, 60) } : {}) } satisfies ItemData['money']) }) }));
    let balance: Together['balance']; if (s.balance) {
      const ref = `${account}|balance`, was = await db.prepare("SELECT * FROM items WHERE owner = ?1 AND source = 'statement' AND ref = ?2").bind(c.actor.account, ref).first<Row>(), data = JSON.stringify({ kind: 'account', amount: s.balance.amount, currency: s.balance.currency } satisfies ItemData['money']), day = s.balance.day <= today ? s.balance.day : today;
      if (!was) writes.push({ was: null, now: settled({ ...blank(c), id: newId('itm'), title: name, ref, all_day: day, data }) }); else if (was.deleted === null && (was.all_day ?? '') <= day && was.data !== data) { const now = settled({ ...was, all_day: day, data, version: was.version + 1, updated: +c.now }), told = explain(c, 'changed', was, now, `Read the balance of “${clip(was.title, 80)}” from a statement`); writes.push({ was, now, entry: told }); balance = { id: told.id, title: clip(was.title, 80) }; }
    }
    const told = fresh.length ? journalled(db, [{ ...entry, after: JSON.stringify({ type: 'money' } satisfies Together) }]) : [];
    try { for (let i = 0; i < writes.length; i += LOT) { const lot = writes.slice(i, i + LOT); await commit(db, lot, i ? [] : told); c.touch(c.actor.account, 'items', lot[lot.length - 1]!.now.seq); } }
    catch (e) { if (e instanceof Stale) throw new Refused('busy', 'That statement is being read somewhere else too. Try again in a moment.'); throw e; }
    const bills: NonNullable<Together['bills']> = []; try { for (const row of rows) {
      // (however many times it was paid, it's one change, and one to undo)
      const its = paid.filter((x) => x.row === row), p = its[0]!.p, missed = missedOf(row), data = its.reduce<{ i: Cash; patch: Record<string, unknown> }>(({ i, patch }, x) => ({ i: after(i, x.due, x.p, shortOf(row), zone, c.actor.account), patch: { ...patch, ...paidPatch(i, x.due, instantOn(zone, x.p.date, '12:00'), shortOf(row), { who: c.actor.account, on: x.p.date }) } }), { i: toItem(row, c.actor) as Cash, patch: {} }).patch;
      try { const { journal } = await change(c, row.id, { version: row.version, data }, { say: `Marked “${clip(row.title, 80)}” paid: ${money(p.amount, p.currency)}${its.length > 1 ? `, ${its.length} times` : ''}${row.space === c.actor.account ? ` ${p.amount > 0 ? 'came into' : 'left'} your ${name} account` : ''}${missed.length ? `. Nothing was found for ${missed.length > 3 ? count(missed.length, 'other day') : listOf(missed.map((d) => dayName(d, '')))}` : ''}` }); bills.push({ id: journal, title: clip(row.title, 80) }); }
      // (which account it left is only theirs to know: a shared bill's history is read by everyone in the space)
      // (someone changed the bill in the meantime: their change stands, and the payment is here either way)
      catch (e) { if (!(e instanceof Refused) || !['changed_elsewhere', 'not_found', 'not_allowed', 'cannot'].includes(e.code)) throw e; answer.matched--; answer.passed = answer.passed.filter((x) => x.title !== row.title || x.days.join() !== missed.join()); }
    } }
    // (so that taking the reading back takes this back too)
    finally { if ((bills.length || balance) && fresh.length) await db.prepare('UPDATE journal SET after = ?2 WHERE id = ?1').bind(entry.id, JSON.stringify({ type: 'money', bills, balance } satisfies Together)).run(); }
    return fresh.length ? { ...answer, journal: entry.id } : answer;
  },
};
