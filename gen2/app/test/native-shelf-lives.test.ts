// What the app's Money is told of hundreds of made-up lives: each part of it is one that the app can read and draw (./native-shelf-good.ts), and no two of its rows are taken for each other.
import './native-good.ts'; import { test } from 'node:test'; import assert from 'node:assert/strict';
import { purseOf } from '@inflite/purse'; import { life } from '../../packages/purse/test/some-life.ts'; import { bill, pays, steady, sum } from '../../packages/purse/test/life.ts'; import type { Cash } from '../../packages/purse/src/types.ts';
import { withPurse } from '../src/native/purse-paper.ts'; import type { MoneyIn } from '../src/native/shelf-paper.ts'; import { isPurse, PURSE_MOST } from './native-shelf-good.ts';
const NONE: MoneyIn = { bills: [], month: null } as never, named = (all: Cash[]) => all.filter((i) => i.data.kind === 'bill' || i.data.kind === 'subscription').map((i) => ({ id: i.id, title: i.title, data: i.data }));
/** As the app has it: what's sent, and read again. */
const told = (m: unknown): MoneyIn => JSON.parse(JSON.stringify(m)) as MoneyIn;

test('a bill that’s due twice before payday is two rows, each its own, on its own day', () => {
  const clean = bill('Window cleaner', '2026-12-23', -1500, { data: { repeat: { every: 'week', interval: 1 } } }), all = [...pays('2026-08-28', '2026-11-30'), ...steady('2026-08-28', '2026-12-22', 1000), clean], p = sum('2026-12-22', all), m = withPurse(NONE, { purse: p, today: '2026-12-22', bills: named(all), guest: false, online: true })!;
  assert.deepEqual(p.due.map((d) => d.on), ['2026-12-23', '2026-12-30']); assert.equal(m.bills.length, 2); assert.equal(m.bills[0]!.id, `bill:${clean.id}`, 'the first is the one that’s paid from here'); assert.notEqual(m.bills[1]!.id, m.bills[0]!.id); assert.deepEqual(m.bills.map((b) => b.when), ['Tomorrow', '30 December']);
});
test('five hundred lives: all of it’s what the app can read', () => {
  let went = 0; for (let seed = 1; seed <= 500; seed++) try {
    const o = life(seed), p = purseOf(o), m = told(withPurse(NONE, { purse: p, today: o.today, bills: named(o.items), guest: seed % 11 === 0, online: !o.cantRead })); assert.ok(m.more); const size = JSON.stringify(m).length, got = m as never as Parameters<typeof isPurse>[0]; assert.ok(size < PURSE_MOST / 2, `${size}`); assert.ok(m.bills.length <= 6); assert.equal(new Set(m.bills.map((b) => b.id)).size, m.bills.length, 'two rows that are one');
    if (!got.value) { isPurse({ ...got, days: [] }, `life ${seed}`); continue; } went++; isPurse(got, `life ${seed}`); assert.ok(got.long <= 50 && got.days.length <= got.long); for (const n of [...got.days.map((d) => d.part), ...m.bills.flatMap((b) => b.at ?? []), got.last ?? 0, got.zero ?? 0]) assert.ok(n >= 0 && n <= 1, `${n}`);
  } catch (e) { (e as Error).message = `life ${seed}: ${(e as Error).message}`; throw e; } assert.ok(went > 250, `${went}`);
});
