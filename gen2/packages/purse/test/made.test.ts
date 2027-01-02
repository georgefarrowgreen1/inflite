// The made-up sums the pages are built with say what the plan says, and add up.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { SORTS } from '../src/index.ts'; import type { Purse } from '../src/index.ts';
import * as made from './made.ts';

const sum = (l: number[]) => l.reduce((n, x) => n + x, 0), all = Object.entries(made.MADE) as [string, Purse][];
test('the example is the plan’s, to the penny', () => {
  const p = made.EXAMPLE; assert.deepEqual([p.in, p.out, p.left, p.days.length, p.behind, p.span.long], [148000, 106800, 41200, 23, 1, 31]); assert.deepEqual(p.sorts!.map((s) => [s.id, s.out]), [['bills', 51200], ['food', 28600], ['bikes', 19000], ['home', 8000]]); assert.deepEqual(p.rate, { day: 4022, days: 9, free: 36200, sure: true });
  const food = p.sorts![1]!; assert.equal(food.count, 14); assert.deepEqual(food.pays[0], { id: food.pays[0]!.id, on: '2026-12-21', title: 'Market', amount: -3700, by: 'you' }); assert.equal(food.beside!.by, food.days.at(-1)! - food.was!.days[food.days.length - 1]!);
  for (const t of made.TRIED) assert.equal(t.day, Math.max(0, Math.round((p.rate!.free - t.cost) / p.rate!.days)), String(t.cost)); assert.deepEqual([made.COSTS.length, made.COSTS.at(-1)], [23, 50000]);
});
test('and each state is as its words say it', () => {
  const { PUTTING: by, LAST: last, OVER: over, BEHIND: behind, WAITS: waits, OUT: out, JANUARY: jan, BALANCE: bal } = made; assert.deepEqual([by.left, by.rate!.day, by.rate!.days, by.span.long], [91800, 2769, 29, 29]); assert.deepEqual([last.left, last.rate!.free, last.rate!.days], [25000, 20000, 1]); assert.equal(sum(over.due.map((d) => d.amount)), 62000);
  assert.deepEqual([behind.left, behind.behind, behind.days.at(-1)!.on, behind.rate], [65200, 8, '2026-12-14', null]); assert.deepEqual([waits.left, waits.days.length, waits.rate], [41200, 31, null]); assert.equal(out.left, -12000); assert.equal(bal.rate!.day, 1200); assert.equal(made.STATEMENT.behind, 14); assert.equal(made.PLAIN.left, 41200); assert.equal(jan.year!.months.length, 12);
});
test('they add up', () => {
  for (const [name, p] of all) {
    assert.equal(p.left, p.in - p.out, name); assert.equal(p.span.long, Math.round((Date.parse(p.span.to) - Date.parse(p.span.from)) / 864e5) + 1, name); if (p.days.length) assert.equal(p.days.at(-1)!.left, p.left, name);
    if (p.rate) { assert.equal(p.rate.free, Math.min(p.left, p.have?.amount ?? Infinity) - sum(p.due.map((d) => d.amount)) - p.aside, name); assert.equal(p.rate.day, Math.round(p.rate.free / p.rate.days), name); }
    if (p.year) assert.equal(p.year.kept, sum(p.year.months.filter((m) => m.id >= p.year!.from && !m.going && !m.partly).map((m) => m.kept ?? 0)), name);
    if (p.year) assert.equal(p.year.months.find((m) => m.going)!.kept, p.left, name);
    if (!p.sorts) continue; assert.equal(sum(p.sorts.map((s) => s.out)), p.out, name); for (const s of p.sorts) { assert.equal(s.out, -sum(s.pays.map((x) => x.amount)), `${name}: ${s.id}`); assert.equal(s.days.at(-1), s.out, `${name}: ${s.id}`); assert.equal(s.ink === null, s.id === 'other'); if (s.was) assert.equal(s.was.days.length, 31); }
    assert.deepEqual(p.loose, p.sorts.find((s) => s.id === 'other')?.pays ?? [], name);
  }
});
test('no two of the first six sorts are within .12, and each of the rest has one of theirs', () => {
  const six = SORTS.slice(0, 6).map((s) => s.ink), near = [...six].sort((a, b) => a - b); for (let i = 1; i < 6; i++) assert.ok(near[i]! - near[i - 1]! >= .12 - 1e-9, String(near[i])); assert.ok(SORTS.every((s) => six.includes(s.ink))); assert.equal(new Set(SORTS.map((s) => s.id)).size, SORTS.length);
});
