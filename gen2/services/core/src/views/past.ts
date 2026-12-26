// A bill's earlier payments, and payments that come round without being written down. What's found is only ever offered:
// `money.past.keep` is someone saying yes, all of it one change with one way back.
import { Refused, type ItemOf } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { said, type Together } from '../journal.ts';
import { inReach, within } from '../spaces.ts';
import { Stale, byOf, canEdit, dataOf, find, findAll, journalled, mayWrite, toItem, visible, type Row } from '../store.ts';
import { COUNTS, paying, putDown } from '../pays.ts';
import { daysOf, paceOf, pastOf, regular, rhythmOf, type Paid, type Round } from './rhythm.ts';
import { clip, count } from './say.ts';
import { addDays, dayAt, shortOf, zoneOr } from './when.ts';

type Cash = ItemOf<'money'>; type Look = Paid & { row: Row };
const roundOf = (row: Row, zone: string): Round => { const d = dataOf<'money'>(row); return { title: row.title, data: d, ...(d.paid ? { paidOn: dayAt(zone, Date.parse(d.paid)) } : {}), how: shortOf(row) }; };
/** It's down for a bill only while that bill's here: once it's removed, its payments can be for another. */
const TIED = "EXISTS (SELECT 1 FROM items b WHERE b.id = json_extract(i.data, '$.pays.bill') AND b.deleted IS NULL)";
/** The payments in these spaces and days, the latest first, and what each is down for. */
async function paymentsOf(c: Ctx, from: string, to: string, spaces: string[], currency?: string): Promise<Look[]> {
  const { results } = await c.env.DB.prepare(`SELECT i.*, ${TIED} AS tied FROM items i WHERE i.deleted IS NULL AND i.type = 'money' AND i.space IN (SELECT value FROM json_each(?1)) AND json_extract(i.data, '$.kind') IN ('payment', 'income') AND i.all_day >= ?2 AND i.all_day <= ?3 AND (?4 IS NULL OR json_extract(i.data, '$.currency') = ?4) ORDER BY i.all_day DESC, i.id LIMIT 8000`).bind(JSON.stringify(spaces), from, to, currency ?? null).all<Row & { tied: number }>();
  return results.map(({ tied, ...row }) => { const d = dataOf<'money'>(row); return { id: row.id, on: row.all_day!, payee: d.payee ?? row.title, amount: d.amount, currency: d.currency, ...(tied ? { pays: d.pays! } : {}), row }; });
}
const editable = async (c: Ctx) => (await c.env.DB.prepare(`SELECT space FROM members WHERE account = ?1 AND role IN ('owner', 'edit')${within(c.actor, 'space')}`).bind(c.actor.account).all<{ space: string }>()).results.map((r) => r.space).concat(c.actor.account);
/** A bill or a subscription that comes round, that this person can see. */
async function billOf(c: Ctx, id: string): Promise<Row> { const row = await find(c.env.DB, c.actor, id), d = row.type === 'money' ? dataOf<'money'>(row) : null; if (!d || (d.kind !== 'bill' && d.kind !== 'subscription')) throw new Refused('cannot', 'That isn’t a bill.'); return row; }
/** Payments that are down for a bill. */
const DOWN = `deleted IS NULL AND type = 'money' AND json_extract(data, '$.pays.bill') IS NOT NULL AND json_extract(data, '$.pays.bill') = ?1 AND ${COUNTS}`;
/** What's down for it already, the latest first: only what they can see, though a day someone else has a payment for is taken. `told`: it's only being looked at, and one from a space an app wasn't given is no payment to it. */
async function keptOf(c: Ctx, id: string, told = false): Promise<{ row: Row; on: string }[]> {
  const { results } = await c.env.DB.prepare(`SELECT * FROM items WHERE ${DOWN}${told ? inReach(c.actor, 'space') : ''}`).bind(id).all<Row>(); return results.map((row) => ({ row, on: dataOf<'money'>(row).pays!.on })).sort((a, b) => a.on < b.on ? 1 : a.on > b.on ? -1 : 0);
}
const middle = (all: number[]) => all.length ? all.toSorted((a, b) => a - b)[Math.floor((all.length - 1) / 2)]! : null;

export const pastViews: Pick<Handlers<'core', Env>, 'money.past' | 'money.past.keep' | 'money.regular'> = {
  async 'money.past'(c) {
    const zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), row = await billOf(c, c.params.id), bill = roundOf(row, zone), { now, days } = daysOf(bill, today), all = await keptOf(c, row.id, true), spaces = await visible(c.env.DB, c.actor);
    // (what paid the day it's waiting for, before that was taken back, isn't one of its earlier ones)
    const kept = all.filter((x) => spaces.includes(x.row.space) && (!now || x.on < now)), may = days.length > 0 && mayWrite(c.actor, 'money') && await canEdit(c.env.DB, c.actor, row.space);
    const maybe = may ? pastOf(bill, await paymentsOf(c, addDays(days.at(-1)!, -10), today, await editable(c), bill.data.currency), today, new Set(all.map((x) => x.on))) : [], shown = kept.length ? kept.map((x) => dataOf<'money'>(x.row).amount) : maybe.map((m) => m.payment.amount);
    const on = [...new Set([...kept.map((x) => x.row.all_day), ...maybe.map((m) => m.payment.on)])].filter((d) => d !== null).sort(), pace = paceOf(on);
    return { kept: kept.map((x) => ({ payment: toItem(x.row, c.actor) as Cash, on: x.on })), maybe: maybe.map((m) => ({ payment: toItem(m.payment.row, c.actor) as Cash, on: m.on, why: m.why })), usual: middle(shown.slice(0, 12)), every: pace && (rhythmOf(on.slice(-pace.n), pace.pace, today)?.repeat ?? null) };
  },
  async 'money.past.keep'(c) {
    const db = c.env.DB, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), row = await billOf(c, c.params.id), asked = c.body.payments; if (!mayWrite(c.actor, 'money')) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
    if (!await canEdit(db, c.actor, row.space)) throw new Refused('not_allowed', 'You can look at this bill, but not change it.');
    const bill = roundOf(row, zone), days = new Set(daysOf(bill, today).days), spaces = new Set(await editable(c)), seen = new Set(await visible(db, c.actor)), rows = await findAll(db, asked.map((p) => p.id)), held = new Map((await keptOf(c, row.id)).map((x) => [x.on, x.row.id]));
    if (new Set(asked.map((p) => p.id)).size < asked.length || new Set(asked.map((p) => p.on)).size < asked.length) throw new Refused('bad_request', 'Each payment is for one day, and each day has one payment.', { field: 'payments' });
    const others = await findAll(db, [...rows.values()].flatMap((r) => { const p = r.type === 'money' && dataOf<'money'>(r).pays; return p ? [p.bill] : []; })), left = asked.filter(({ id, on }) => {
      const r = rows.get(id), d = r?.type === 'money' ? dataOf<'money'>(r) : null; if (!r || !d || r.deleted !== null || !seen.has(r.space)) throw new Refused('not_found', 'One of those payments isn’t here any more.');
      if (!spaces.has(r.space)) throw new Refused('not_allowed', 'You can look at one of those payments, but not change it.');
      if ((d.kind !== 'payment' && d.kind !== 'income') || d.currency !== bill.data.currency || d.amount > 0 !== bill.data.amount > 0) throw new Refused('cannot', `“${clip(r.title, 80)}” isn’t a payment of this bill.`);
      // (asked for twice, as when the first answer never came, it's done already)
      if (d.pays?.bill === row.id && d.pays.on === on) return false;
      if (d.pays && others.get(d.pays.bill)?.deleted === null) throw new Refused('changed_elsewhere', `“${clip(r.title, 80)}” is down as paying ${d.pays.bill === row.id ? 'another day of this bill' : 'another bill'} already.`);
      if (held.has(on)) throw new Refused('changed_elsewhere', 'One of those days has a payment already. Look at them again.'); if (!days.has(on)) throw new Refused('cannot', 'One of those isn’t a day this bill has had.'); return true;
    });
    // (it's answered with the change that put these down, whatever's been put down since, as that's what Undo will take back)
    if (!left.length) { const last = await db.prepare("SELECT id FROM journal WHERE item = ?1 AND account = ?2 AND did = 'said' AND undone IS NULL AND EXISTS (SELECT 1 FROM json_each(after, '$.pays') p WHERE json_extract(p.value, '$.id') = ?3) ORDER BY at DESC, rowid DESC LIMIT 1").bind(row.id, c.actor.account, asked[0]!.id).first<string>('id'); if (!last) throw new Refused('already_done'); return { kept: asked.length, journal: last }; }
    // It's told where all of it is, and otherwise only to whoever did it: how many payments of their own someone has put to a shared bill is theirs to know.
    const writes = left.map(({ id, on }) => paying(c, rows.get(id)!, { bill: row.id, on })), space = writes.every((w) => w.now.space === row.space) ? row.space : c.actor.account;
    const entry = { ...said(c, space, `Marked ${count(left.length, 'earlier payment')} of “${clip(row.title, 80)}” as paid`, byOf(c.actor), c.actor.name), item: row.id, after: JSON.stringify({ type: 'money', pays: left.map(({ id, on }) => ({ id, bill: row.id, on })) } satisfies Together) };
    // (and if another payment has been put down for one of those days in this same moment, none of it is)
    const alone = db.prepare(`INSERT INTO guard (ok) SELECT NOT EXISTS (SELECT 1 FROM items WHERE ${DOWN} AND json_extract(data, '$.pays.on') IN (SELECT value FROM json_each(?2)) AND id NOT IN (SELECT value FROM json_each(?3)))`).bind(row.id, JSON.stringify(left.map((p) => p.on)), JSON.stringify(left.map((p) => p.id)));
    try { await putDown(c, writes, [alone, ...journalled(db, [entry])]); } catch (e) { if (e instanceof Stale) throw new Refused('changed_elsewhere', 'One of those payments has just been changed. Look at them again.'); throw e; } return { kept: left.length, journal: entry.id };
  },
  async 'money.regular'(c) {
    const db = c.env.DB, today = dayAt(zoneOr(c.actor.zone), +c.now), spaces = await visible(db, c.actor), all = await paymentsOf(c, addDays(today, -800), today, spaces);
    const { results } = await db.prepare("SELECT title, data FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') IN ('bill', 'subscription')").bind(JSON.stringify(spaces)).all<Pick<Row, 'title' | 'data'>>();
    return { found: regular(all, results.map((r) => ({ title: r.title, data: dataOf<'money'>(r) })), today) };
  },
};
