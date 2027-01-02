// Reading a bank's statement: each payment is kept once however often it's sent, and one that settles a bill marks it paid.
import { Refused, type ItemData, type ItemOf } from '@inflite/contract';
import { newId, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { said, type Together } from '../journal.ts';
import { within } from '../spaces.ts';
import { Stale, change, commit, dataOf, explain, journalled, settled, toItem, type Row, type Write } from '../store.ts';
import { COUNTS, paying, putDown, type Pay } from '../pays.ts';
import { current, paidPatch } from './day.ts';
import { alike, daysBefore, pastOf, reach, type Round } from './rhythm.ts';
import { clip, count, dayName, listOf, money } from './say.ts';
import { payeeKey, readStatement, type Payment } from './statement.ts';
import { addDays, dayAt, daysFrom, instantOn, nextDay, repeatDays, shortOf, zoneOr } from './when.ts';

type Cash = ItemOf<'money'>;
export { alike } from './rhythm.ts';
/** The part of a payment's ref that says which account it's in. */
const accountKey = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60);
const refOf = (account: string, p: Payment, nth: number) => `${account}|${p.date}|${p.amount}|${p.currency}|${payeeKey(p.payee).slice(0, 80)}|${nth}`;
interface Known { at: string; payee: string; nth: number; used: boolean }
/** Which payments aren't here yet. Three identical ones on a statement are three payments; the same three sent again are none. */
export function freshOf(rows: Payment[], refs: string[], account: string): { p: Payment; ref: string }[] {
  // (by day and amount, so that a long statement isn't compared with all of itself)
  const known = refs.map((r): Known => { const [, date, amount, currency, payee, nth] = r.split('|'); return { at: `${date}|${amount}|${currency}`, payee: payee!, nth: Number(nth), used: false }; }), by = new Map<string, Known[]>(); for (const k of known) { const had = by.get(k.at); if (had) had.push(k); else by.set(k.at, [k]); }
  const keys = new Map<string, string>(), keyed = (s: string) => { let k = keys.get(s); if (k === undefined) keys.set(s, k = payeeKey(s).slice(0, 80)); return k; };
  const take = (all: Payment[], ok: (a: string, b: string) => boolean) => all.filter((p) => { const at = by.get(`${p.date}|${p.amount}|${p.currency}`), is = at && keyed(p.payee), had = at?.find((k) => !k.used && ok(is!, k.payee)); if (had) had.used = true; return !had; });
  // (another kind of file from the same bank can cut the name short)
  const fresh = take(take(rows, (a, b) => a === b), (a, b) => a.startsWith(b) || b.startsWith(a));
  const top = new Map<string, number>(); for (const k of known) { const at = `${k.at}|${k.payee}`; top.set(at, Math.max(top.get(at) ?? -1, k.nth)); }
  return fresh.map((p) => { const at = `${p.date}|${p.amount}|${p.currency}|${payeeKey(p.payee).slice(0, 80)}`, nth = (top.get(at) ?? -1) + 1; top.set(at, nth); return { p, ref: refOf(account, p, nth) }; });
}
/** A payment that's here and says which day of which bill it was for. If the bill's still waiting for that day, reading it stopped between the two, and goes on from there. */
const downAs = (bill: string, on: string, p: Pick<Payment, 'date' | 'amount' | 'currency'>) => `${bill} ${on} ${p.date} ${p.amount} ${p.currency}`;
export interface Settles { row: Row; due: string; p: Payment; /** the days before it that nothing was found for */ missed: string[] }
type Open = { row: Row; item: Cash };
/** What's here already that says more of a bill whose amount has changed. */
export interface Here { /** payments read before, and down for nothing */ old: ReadonlySet<Payment>; /** days of bills that have their payment: `id day` */ taken: ReadonlySet<string>; /** subscriptions, which a payment may be for just as well */ others: Open[] }
const NEAR = 7, close = (a: number, b: number) => a > 0 === b > 0 && Math.abs(a - b) * 4 <= Math.abs(b);
/** Unpaid bills these payments settle, in the order they're paid: the same money going the same way, near the day, to a payee that sounds like it; or to
 *  anyone, on the day itself, if it's the only one; or, for one that comes round, at another amount that's within a quarter of it, if it's the only one near the day and could be for nothing else. A bill that comes round is there once for each day of it that's been paid. */
export function settles(rows: { row: Row; item: Cash }[], all: Payment[], fresh: Set<Payment>, zone: string, today: string, /** what's down for a day of one of them already: `downAs` */ down: ReadonlySet<string> = new Set(), here: Here = { old: new Set(), taken: new Set(), others: [] }): Settles[] {
  const span = all.map((p) => p.date).sort(), first = span[0] ?? '', last = span.at(-1) ?? '';
  const sums = new Map<string, Payment[]>(), used = new Set<Payment>(), out: Settles[] = [], left = new Map<Row, Cash>(); for (const p of all) { const sum = `${p.amount} ${p.currency}`, had = sums.get(sum); if (had) had.push(p); else sums.set(sum, [p]); }
  /** How many days before and after the day it's due a payment can be for it. */
  const either = (row: Row, { data: d }: Cash, due: string) => reach(due, d.repeat ? nextDay(d.repeat, d.due!, due, shortOf(row)) : null);
  const pays = (row: Row, i: Cash, due: string, named: boolean, its: (p: Payment) => boolean = () => true): Payment | undefined => {
    const d = i.data, { early, late } = either(row, i, due), from = addDays(due, -early), to = addDays(due, late);
    // (a bill that comes again has moved on once it's paid, so only a payment that's new here can settle it, or one that's down for this very day)
    const near = (sums.get(`${d.amount} ${d.currency}`) ?? []).filter((p) => !used.has(p) && p.date >= from && p.date <= to && (!d.repeat || fresh.has(p) || down.has(downAs(row.id, due, p))) && its(p));
    const name = [i.title, d.payee ?? ''].join(' '), away = (p: Payment) => Math.abs(daysFrom(due, p.date)), sure = near.filter((p) => alike(p.payee, name) || (d.payee && alike(p.payee, d.payee))).sort((a, b) => away(a) - away(b))[0], only = near.filter((p) => away(p) <= 2);
    return named ? sure : only.length === 1 && near.length === 1 ? only[0] : undefined;
  };
  const known = rows.filter((x) => x.item.data.amount).map(({ row, item }) => ({ row, item, paidOn: item.data.paid ? dayAt(zone, Date.parse(item.data.paid)) : undefined })).toSorted((a, b) => (a.item.data.due ?? a.paidOn ?? '') < (b.item.data.due ?? b.paidOn ?? '') ? -1 : 1);
  const waiting = new Map<string, typeof known>(); for (const x of known) { const o = x.item.data, k = `${o.amount} ${o.currency}`; if (o.due && (o.repeat || !o.paid)) waiting.set(k, [...waiting.get(k) ?? [], x]); }
  /** Whether a payment is likely the one a bill that's paid already has had: on the day it was paid, or else nearer that bill than any that isn't paid. */
  const had = (due: string, paidOn: string, d: Cash['data']) => (p: Payment) => p.date === paidOn || !(waiting.get(`${d.amount} ${d.currency}`) ?? []).some(({ item: { data: o } }) => Math.abs(daysFrom(o.due!, p.date)) < Math.abs(daysFrom(due, p.date)));
  /* ---- at another amount ---- */
  const days = new Map<string, Payment[]>(); for (const p of new Set([...all, ...here.old])) { const at = days.get(p.date); if (at) at.push(p); else days.set(p.date, [p]); }
  const sounds = (p: Payment, { title, data: d }: Cash) => p.currency === d.currency && close(p.amount, d.amount) && (alike(p.payee, `${title} ${d.payee ?? ''}`) || (!!d.payee && alike(p.payee, d.payee)));
  /** Whether it could be for a day of this one that has nothing down for it. */
  const fits = (p: Payment, { row, item, paidOn }: { row: Row; item: Cash; paidOn?: string }) => {
    const d = item.data, due = d.due ?? paidOn, has = (on: string) => Math.abs(daysFrom(on, p.date)) <= NEAR && !here.taken.has(`${row.id} ${on}`) && !out.some((x) => x.row === row && x.due === on); if (!due || !d.amount || !sounds(p, item)) return false; if (has(due)) return true; if (!d.repeat) return false;
    const from = addDays(p.date, -NEAR), to = addDays(p.date, NEAR); for (const on of repeatDays(d.repeat, due, from > due ? from : due, shortOf(row))) { if (on > to) break; if (has(on)) return true; } for (const on of daysBefore(d.repeat, due, shortOf(row))) { if (on < from) break; if (has(on)) return true; } return false;
  };
  /** One read before that's in this file too, and has paid another bill from there. */
  const twice = (p: Payment) => [...used].some((u) => !fresh.has(u) && u !== p && u.date === p.date && u.amount === p.amount && u.currency === p.currency && alike(u.payee, p.payee));
  const changed = (row: Row, i: Cash, due: string, its: (p: Payment) => boolean = () => true): Payment | undefined => {
    const { early, late } = either(row, i, due), near: Payment[] = []; for (let n = -Math.min(NEAR, early); n <= Math.min(NEAR, late); n++) for (const p of days.get(addDays(due, n)) ?? []) if (!used.has(p) && (fresh.has(p) || (here.old.has(p) && !twice(p)) || down.has(downAs(row.id, due, p))) && its(p) && sounds(p, i)) near.push(p);
    // (the same money to the same payee twice over is that bill paid twice, or taken again after it was given back: whichever of them it is, it's paid, and by this much)
    const one = near.toSorted((a, b) => Math.abs(daysFrom(due, a.date)) - Math.abs(daysFrom(due, b.date)))[0]; return one && near.every((p) => p.amount === one.amount && payeeKey(p.payee) === payeeKey(one.payee)) && ![...known, ...here.others].some((x) => x.row !== row && fits(one, x)) ? one : undefined;
  };
  // (that one doesn't pay another; and a name that fits counts before a day that does, and both before an amount that's changed)
  for (const turn of ['name', 'day', 'changed'] as const) {
    const named = turn === 'name', up = turn === 'changed', before = new Set(up ? [] : out.map((x) => x.row));
    if (!up) for (const { row, item, paidOn } of known) { const due = item.data.due ?? paidOn, p = paidOn && due && !item.data.repeat && pays(row, item, due, named, had(due, paidOn, item.data)); if (p) used.add(p); }
    // (each bill has one, then those that come round and have moved on have another, until there's nothing more. A day that's gone by with nothing for it
    //  is passed over last of all, and only for a payment that has the name)
    for (let more = true, over = false; more || (turn !== 'day' && !over);) {
      over = !more; more = false; for (const { row, item: was, paidOn } of known) {
        if (before.has(row) || (up && !was.data.repeat)) continue; const had = left.get(row), item = had ?? was, due = item.data.due && !(had && had.data.paid) && current(item.data.due, item.data.repeat, had ? undefined : paidOn, shortOf(row)), missed: string[] = []; if (!due) continue;
        // (the day after one that's paid here has to have come, or it's paid all but on the day: the same money sooner than that is for something else)
        const sooner = (on: string) => (p: Payment) => !(had || missed.length) || on <= today || Math.abs(daysFrom(on, p.date)) <= 2, paying = (on: string) => up ? changed(row, item, on, sooner(on)) : pays(row, item, on, named, sooner(on)); let on: string | null = due, p = paying(due);
        // (only a day this statement would have it for: from before it could have been paid to after. And never for a shared one, which someone else may have paid)
        const covered = (on: string) => { const { early, late } = either(row, item, on), to = addDays(on, late); return addDays(on, -early) >= first && to <= last && to < today; };
        if (over && item.data.repeat && !item.data.split?.length) while (!p && on && missed.length < 400 && covered(on)) { missed.push(on); on = nextDay(item.data.repeat, item.data.due!, on, shortOf(row)); if (on) p = paying(on); } if (!p || !on) continue;
        used.add(p); out.push({ row, due: on, p, missed }); if (item.data.repeat) { left.set(row, after(item, on, p, shortOf(row), zone, '')); more = true; } else before.add(row);
      }
    }
  }
  return out;
}
/** What paying it with this changes. (What the others owe for a shared one is their part of what was paid, and not of what it's down as) */
const patchOf = (i: Cash, due: string, p: Payment, how: ReturnType<typeof shortOf>, zone: string, who: string) => paidPatch({ ...i, data: { ...i.data, amount: p.amount } }, due, instantOn(zone, p.date, '12:00'), how, { who, on: p.date });
/** A bill once a payment has settled the day it was due. */
const after = (i: Cash, due: string, p: Payment, how: ReturnType<typeof shortOf>, zone: string, who: string): Cash => ({ ...i, data: Object.fromEntries(Object.entries({ ...i.data, ...patchOf(i, due, p, how, zone, who) }).filter(([, v]) => v !== null)) as Cash['data'] });
/** Payments in one file, and in one write. */
const MOST = 20_000, LOT = 300;
const blank = (c: Ctx): Omit<Row, 'id' | 'title' | 'ref' | 'data' | 'all_day'> => ({ type: 'money', space: c.actor.account, owner: c.actor.account, source: 'statement', sealed: 0, readonly: 0, starts: null, ends: null, all_day_until: null, repeats: 0, links: '[]', because: null, mark: null, chip: null, version: 1, seq: 0, created: +c.now, updated: +c.now, deleted: null, gone: null });

type Pays = NonNullable<ItemData['money']['pays']>;
/** New payments that were surely for a day a bill has already moved on from: the same amount, to who it's to. Any that aren't so sure are asked about on the bill itself. */
async function earlier(c: Ctx, bills: { row: Row; item: Cash }[], fresh: Payment[], zone: string, today: string): Promise<Map<Payment, Pays>> {
  const out = new Map<Payment, Pays>(), round = bills.filter(({ item: { data: d } }) => d.repeat && d.due && d.amount).slice(0, 300); if (!round.length || !fresh.length) return out;
  const { results } = await c.env.DB.prepare(`SELECT data FROM items WHERE deleted IS NULL AND type = 'money' AND json_extract(data, '$.pays.bill') IN (SELECT value FROM json_each(?1)) AND ${COUNTS}`).bind(JSON.stringify(round.map((x) => x.row.id))).all<Pick<Row, 'data'>>(), taken = new Map<string, Set<string>>(), sums = new Map<string, Payment[]>();
  for (const { bill, on } of results.map((r) => dataOf<'money'>(r).pays!)) { const had = taken.get(bill); if (had) had.add(on); else taken.set(bill, new Set([on])); } for (const p of fresh) { const sum = `${p.amount} ${p.currency}`, had = sums.get(sum); if (had) had.push(p); else sums.set(sum, [p]); }
  for (const { row, item: { title, data } } of round) for (const { payment, on } of pastOf({ title, data, ...(data.paid ? { paidOn: dayAt(zone, Date.parse(data.paid)) } : {}), how: shortOf(row) } satisfies Round, (sums.get(`${data.amount} ${data.currency}`) ?? []).filter((p) => !out.has(p)).map((p) => ({ p, id: '', on: p.date, payee: p.payee, amount: p.amount, currency: p.currency })), today, taken.get(row.id))) out.set(payment.p, { bill: row.id, on });
  return out;
}
/** Their own payments from statements read before this one, from a little before the oldest day a bill that comes round is still waiting for: with what's changed since, one of them may be what paid it. */
async function before(c: Ctx, bills: Open[], zone: string, today: string): Promise<{ old: Map<Payment, Row>; taken: Set<string> }> {
  const old = new Map<Payment, Row>(), taken = new Set<string>(), waits = bills.flatMap(({ row, item: { data: d } }) => (d.repeat && d.due && d.amount && current(d.due, d.repeat, d.paid ? dayAt(zone, Date.parse(d.paid)) : undefined, shortOf(row))) || []).sort()[0], from = waits && addDays(waits, -10); if (!from || from > today) return { old, taken };
  const { results } = await c.env.DB.prepare("SELECT * FROM items WHERE space = ?1 AND all_day >= ?2 AND all_day <= ?3 AND owner = ?1 AND deleted IS NULL AND type = 'money' AND source = 'statement' AND json_extract(data, '$.kind') IN ('payment', 'income') ORDER BY all_day DESC LIMIT 2000").bind(c.actor.account, from, today).all<Row>();
  for (const r of results) { const d = dataOf<'money'>(r); if (d.pays) taken.add(`${d.pays.bill} ${d.pays.on}`); else old.set({ date: r.all_day!, amount: d.amount, currency: d.currency, payee: d.payee ?? r.title }, r); } return { old, taken };
}
/** A payment that was here before the bill it settles was: that one's put down as what paid it, too. */
async function already(c: Ctx, paid: Settles[], fresh: Set<Payment>, account: string, here: ReadonlyMap<Payment, Row>): Promise<Pay[]> {
  const old = paid.filter((x) => !fresh.has(x.p)); if (!old.length) return []; const used = new Set<string>(), its: Pay[] = [];
  const { results } = await c.env.DB.prepare("SELECT * FROM items WHERE owner = ?1 AND deleted IS NULL AND source = 'statement' AND ref >= ?2 AND ref < ?3 AND json_extract(data, '$.pays') IS NULL AND all_day IN (SELECT value FROM json_each(?4))").bind(c.actor.account, `${account}|`, `${account}|~`, JSON.stringify([...new Set(old.map((x) => x.p.date))])).all<Row>();
  const writes = old.flatMap((x) => { const row = here.get(x.p) ?? results.find((r) => { const d = dataOf<'money'>(r); return !used.has(r.id) && r.all_day === x.p.date && d.amount === x.p.amount && d.currency === x.p.currency && alike(r.title, x.p.payee); }); if (!row) return []; used.add(row.id); its.push({ id: row.id, bill: x.row.id, on: x.due }); return [paying(c, row, { bill: x.row.id, on: x.due })]; });
  // (someone's changing one of them this moment: the bill's marked paid either way)
  try { if (writes.length) await putDown(c, writes); return its; } catch (e) { if (e instanceof Stale) return []; throw e; }
}

export const importViews: Pick<Handlers<'core', Env>, 'money.import'> = {
  async 'money.import'(c) {
    const db = c.env.DB, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), name = clip(c.body.account, 100), account = accountKey(name), s = readStatement(c.body.text, { currency: c.body.currency.toUpperCase(), today }); if (s.rows.length > MOST) throw new Refused('too_big', `That file has more than ${MOST.toLocaleString('en-GB')} payments. Export a shorter stretch of it.`);
    const days = s.rows.map((r) => r.date).sort(), first = days[0]!, last = days[days.length - 1]!;
    // (one that was removed here is still known, so sending the file again doesn't bring it back)
    const refs = (await db.prepare("SELECT ref FROM items WHERE owner = ?1 AND source = 'statement' AND ref >= ?2 AND ref < ?3").bind(c.actor.account, `${account}|${first}`, `${account}|${last}~`).all<{ ref: string }>()).results.map((r) => r.ref), fresh = freshOf(s.rows, refs, account);
    const { results: open } = await db.prepare(`SELECT i.* FROM items i LEFT JOIN members m ON m.space = i.space AND m.account = ?1${within(c.actor, 'm.space')} WHERE i.deleted IS NULL AND (i.readonly = 0 OR json_extract(i.data, '$.repeat') IS NULL) AND i.type = 'money' AND json_extract(i.data, '$.kind') IN ('bill', 'subscription') AND (i.space = ?1 OR m.role IN ('owner', 'edit'))`).bind(c.actor.account).all<Row>(), bills = open.map((row) => ({ row, item: toItem(row, c.actor) as Cash }));
    const { results: were } = await db.prepare("SELECT all_day, data FROM items WHERE owner = ?1 AND deleted IS NULL AND source = 'statement' AND ref >= ?2 AND ref < ?3 AND json_extract(data, '$.pays') IS NOT NULL").bind(c.actor.account, `${account}|${first}`, `${account}|${last}~`).all<Pick<Row, 'all_day' | 'data'>>(), down = new Set(were.map((r) => { const d = dataOf<'money'>(r); return downAs(d.pays!.bill, d.pays!.on, { date: r.all_day!, amount: d.amount, currency: d.currency }); }));
    const here = await before(c, bills.filter((x) => x.item.data.kind === 'bill'), zone, today), paid = settles(bills.filter((x) => x.item.data.kind === 'bill'), s.rows, new Set(fresh.map((x) => x.p)), zone, today, down, { old: new Set(here.old.keys()), taken: here.taken, others: bills.filter((x) => x.item.data.kind !== 'bill') });
    const pays = new Map<Payment, Pays>(paid.map((x) => [x.p, { bill: x.row.id, on: x.due }])), marked = await earlier(c, bills, fresh.map((x) => x.p).filter((p) => !pays.has(p)), zone, today); for (const [p, x] of marked) pays.set(p, x);
    const missedOf = (row: Row) => paid.flatMap((x) => x.row === row ? x.missed : []), rows = [...new Set(paid.map((x) => x.row))];
    /** The bill at what it came to last, where that isn't what it's down as. Its own amount stays: whether it's the new one for good is theirs to say. */
    const changedOf = (row: Row) => { const d = dataOf<'money'>(row), now = paid.findLast((x) => x.row === row)?.p.amount; return now !== undefined && now !== d.amount ? [{ title: row.title, was: d.amount, now, currency: d.currency }] : []; };
    const answer = { found: s.rows.length, fresh: fresh.length, first, last, sample: s.rows.toSorted((a, b) => a.date < b.date ? 1 : -1).slice(0, 8).map((r) => ({ date: r.date, payee: r.payee, amount: r.amount, currency: r.currency })), matched: rows.length, marked: marked.size, passed: rows.flatMap((row) => missedOf(row).length ? [{ title: row.title, days: missedOf(row) }] : []), skipped: s.skipped, changed: rows.flatMap(changedOf) }; if (!c.body.save) return answer; const entry = said(c, c.actor.account, `Read ${count(fresh.length, 'payment')} from your ${name} statement`, 'you', c.actor.name);
    const writes = fresh.map(({ p, ref }): Write => ({ was: null, now: settled({ ...blank(c), id: newId('itm'), title: p.payee || 'Payment', ref, all_day: p.date, data: JSON.stringify({ kind: p.amount < 0 ? 'payment' : 'income', amount: p.amount, currency: p.currency, account: name, ...(p.payee ? { payee: clip(p.payee, 200) } : {}), ...(p.category ? { category: clip(p.category, 60) } : {}), ...(pays.has(p) ? { pays: pays.get(p)! } : {}) } satisfies ItemData['money']) }) }));
    let balance: Together['balance']; if (s.balance) {
      const ref = `${account}|balance`, was = await db.prepare("SELECT * FROM items WHERE owner = ?1 AND source = 'statement' AND ref = ?2").bind(c.actor.account, ref).first<Row>(), data = JSON.stringify({ kind: 'account', amount: s.balance.amount, currency: s.balance.currency } satisfies ItemData['money']), day = s.balance.day <= today ? s.balance.day : today;
      if (!was) writes.push({ was: null, now: settled({ ...blank(c), id: newId('itm'), title: name, ref, all_day: day, data }) }); else if (was.deleted === null && (was.all_day ?? '') <= day && (was.data !== data || was.all_day !== day)) { const now = settled({ ...was, all_day: day, data, version: was.version + 1, updated: +c.now }), told = explain(c, 'changed', was, now, `Read the balance of “${clip(was.title, 80)}” from a statement`); writes.push({ was, now, entry: told }); balance = { id: told.id, title: clip(was.title, 80) }; }
    }
    const told = fresh.length ? journalled(db, [{ ...entry, after: JSON.stringify({ type: 'money' } satisfies Together) }]) : [];
    try { for (let i = 0; i < writes.length; i += LOT) { const lot = writes.slice(i, i + LOT); await commit(db, lot, i ? [] : told); c.touch(c.actor.account, 'items', lot[lot.length - 1]!.now.seq); } }
    catch (e) { if (e instanceof Stale) throw new Refused('busy', 'That statement is being read somewhere else too. Try again in a moment.'); throw e; }
    let again = false; const settledBy: NonNullable<Together['bills']> = [], found = await already(c, paid.filter((x) => !down.has(downAs(x.row.id, x.due, x.p))), new Set(fresh.map((x) => x.p)), account, here.old); try { for (const row of rows) {
      // (however many times it was paid, it's one change, and one to undo)
      const its = paid.filter((x) => x.row === row), p = its[0]!.p, from = here.old.get(p), missed = missedOf(row), data = its.reduce<{ i: Cash; patch: Record<string, unknown> }>(({ i, patch }, x) => ({ i: after(i, x.due, x.p, shortOf(row), zone, c.actor.account), patch: { ...patch, ...patchOf(i, x.due, x.p, shortOf(row), zone, c.actor.account) } }), { i: toItem(row, c.actor) as Cash, patch: {} }).patch;
      try { const { journal } = await change(c, row.id, { version: row.version, data }, { say: `Marked “${clip(row.title, 80)}” paid: ${new Set(its.map((x) => x.p.amount)).size > 1 ? listOf(its.map((x) => money(x.p.amount, x.p.currency))) : `${money(p.amount, p.currency)}${its.length > 1 ? `, ${its.length} times` : ''}`}${row.space === c.actor.account ? ` ${p.amount > 0 ? 'came into' : 'left'} your ${(from && dataOf<'money'>(from).account) ?? name} account` : ''}${missed.length ? `. Nothing was found for ${missed.length > 3 ? count(missed.length, 'other day') : listOf(missed.map((d) => dayName(d, '')))}` : ''}` }); settledBy.push({ id: journal, title: clip(row.title, 80) }); }
      // (which account it left is only theirs to know: a shared bill's history is read by everyone in the space)
      // (someone changed the bill in the meantime: their change stands, and the payment is here either way)
      catch (e) { if (!(e instanceof Refused) || !['changed_elsewhere', 'not_found', 'not_allowed', 'cannot'].includes(e.code)) throw e; answer.matched--; const gone = JSON.stringify(changedOf(row)[0]), at = answer.changed.findIndex((x) => JSON.stringify(x) === gone); if (at >= 0) answer.changed.splice(at, 1); answer.passed = answer.passed.filter((x) => x.title !== row.title || x.days.join() !== missed.join()); }
    } }
    // (so that taking the reading back takes this back too)
    finally {
      const after = JSON.stringify({ type: 'money', bills: settledBy, balance, ...(found.length ? { pays: found } : {}) } satisfies Together);
      if (fresh.length) { if (settledBy.length || balance || found.length) await db.prepare('UPDATE journal SET after = ?2 WHERE id = ?1').bind(entry.id, after).run(); }
      // (nothing new was in it, but it settled something: that's told, and is one thing to undo)
      else if (again = settledBy.length > 0 || found.length > 0) await db.batch(journalled(db, [{ ...entry, say: `Read your ${name} statement again${settledBy.length ? `, and marked ${count(settledBy.length, 'bill')} paid` : ''}`, after }]));
    }
    return fresh.length || again ? { ...answer, journal: entry.id } : answer;
  },
};
