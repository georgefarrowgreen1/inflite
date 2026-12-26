// What someone's investments and savings come to here, to set beside what the first generation says they are.
import type { Tally } from '@inflite/contract';
import { Refused } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { MARKETS, twice } from '../money-moves.ts';
import { dataOf, type Row } from '../store.ts';
import { taxYearOf } from './income.ts';
import { pooled, type Trade } from './pool.ts';
import { pence, symbolOf } from './worth.ts';
import { dayAt } from './when.ts';

/** What one cost as the older one adds it up: one day's buys and sales in the order they were written there. (Here a day's buys come before its sales, which is no
 *  difference in what came across: sold and bought again on one day, it would never move) */
const eachThere = (all: Trade[]) => pooled(all.map((t) => [t, +t.id.replace(/^g1-/, '')] as const).sort(([a, n], [b, m]) => a.on < b.on ? -1 : a.on > b.on ? 1 : n - m).map(([t], i) => ({ ...t, on: String(i).padStart(6, '0') }))).each ?? undefined;
/** Only what's still kept there: what's theirs alone already isn't part of what moves. `quotes` has everything it holds or follows, a nought where
 *  it has no price. If it has refs too ('cash:…'), only those are counted: they've said to keep the rest, which has gone from there. */
export const tallyViews: Pick<Handlers<'core', Env>, 'money.tally'> = {
  async 'money.tally'(c) {
    const { quotes, rates } = c.body, db = c.env.DB, me = c.actor.account, t: Tally = { owned: 0, watching: 0, sold: 0, trades: 0, units: {}, each: {}, cash: { n: 0, pence: 0 }, alerts: 0, isa: null, worth: 0 };
    const two = await twice(db, me, Object.keys(quotes)); if (two) throw new Refused('cannot', `You have ${two.title} here twice. Which is right? To keep the one here, remove it from the older InFlite.${two.both ? ` To keep the older InFlite’s, remove “${two.title}” here.` : ''}`);
    const { results } = await db.prepare(`SELECT ref, data FROM items WHERE owner = ?1 AND source = '${MARKETS}' AND type = 'money' AND deleted IS NULL`).bind(me).all<Pick<Row, 'ref' | 'data'>>(), { start } = taxYearOf(dayAt('Europe/London', +c.now)), year = `${start}/${String((start + 1) % 100).padStart(2, '0')}`;
    const only = new Set(Object.keys(quotes).filter((k) => k.includes(':')));
    for (const r of results) {
      if (only.size && !only.has(r.ref!)) continue; const d = dataOf<'money'>(r); if (d.alerts?.some((a) => a.id === me)) t.alerts++;
      if (d.kind === 'account') { t.cash.n++; t.cash.pence += d.amount; } else if (d.kind === 'isa' && r.ref === `isa:${year}`) t.isa = { year, pence: d.amount };
      if (d.kind !== 'holding' && d.kind !== 'watch') continue; const symbol = symbolOf(d) ?? d.symbol ?? r.ref!, units = +(d.units ?? 0).toFixed(6), q = quotes[symbol]; t.trades += d.trades?.length ?? 0;
      if (!(d.units! > 0)) { if (d.trades?.length) t.sold++; else t.watching++; continue; }
      t.owned++; t.units[symbol] = units; const each = d.trades?.length ? eachThere(d.trades) : d.each; if (each !== undefined) t.each[symbol] = each; t.worth += pence(units * (q?.price ?? 0) * (rates[q?.currency ?? ''] ?? 0)) ?? 0;
    }
    t.worth += t.cash.pence; return t;
  },
};
