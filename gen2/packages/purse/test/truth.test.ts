// Lives that were thought of by somebody trying to make it say what isn't so.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { LOOK } from '../src/index.ts'; import { add, balance, bill, monthly, paid, pays, steady, sum, yearly, type More } from './life.ts'; import { firstOf, lastOf, lastWorking, monthAt, num, str, works } from '../src/working.ts'; import type { Cash, PurseIn } from '../src/types.ts';

const ZONE = 'Europe/London', at = '2026-12-22', food = (from = '2026-09-01', to = '2026-12-21') => steady(from, to, 1000), base = () => [...pays('2026-08-28', '2026-12-01'), ...food()], on = (days: string[], who: string, amount: number, o: More = {}) => days.map((d) => paid(d, who, amount, o));
const say = (x: Cash, is: 'month' | 'four', next?: string, when = '2026-12-01T09:00:00Z'): Cash => ({ ...x, data: { ...x.data, payday: { is, at: when, ...(next ? { next } : {}) } } });
const each = (from: string, n: number) => { const all: string[] = []; for (let d = from; d < '2027-05-01'; d = add(d, n)) all.push(d); return all; }, MONTHS = Array.from({ length: 26 }, (_, i) => monthAt(num('2025-02-01')) + i);
const before = (n: number) => { while (!works(n, ZONE)) n--; return str(n); }, after = (n: number) => { while (!works(n, ZONE)) n++; return str(n); }, weekday = (n: number) => ((n + 3) % 7 + 7) % 7 + 1, last = (m: number, w: number) => { let n = lastOf(m); while (weekday(n) !== w) n--; return before(n); }, second = (m: number, w: number) => { let n = firstOf(m); while (weekday(n) !== w) n++; return before(n + 7); };
/** When they're really paid next beside what's said, looked at every third day of a year. */
function told(days: string[]): { said: number; right: number; near: number; wrong: string[] } {
  const spent = food('2025-08-01', '2027-03-01'), out = { said: 0, right: 0, near: 0, wrong: [] as string[] }; for (let t = '2026-02-01'; t < '2027-02-20'; t = add(t, 3)) { const since = add(t, -150), is = sum(t, [...on(days.filter((d) => d >= since && d <= t), 'Alder Dental', 148000), ...spent.filter((x) => x.allDay! >= since && x.allDay! <= t)]).payday?.next; if (!is) continue; const real = days.find((d) => d > t)!, off = Math.abs(num(is) - num(real)); out.said++; if (!off) out.right++; else if (off < 2) out.near++; else out.wrong.push(`${t}: ${is}, and not ${real}`); } return out;
}
test('paid each week, each fortnight, every ten days or twice a month: no payday’s found, as the next is never the one after next', () => {
  for (const days of [each('2025-01-03', 7), each('2025-01-03', 14), each('2025-01-03', 10), each('2025-01-03', 21), MONTHS.flatMap((m) => [before(firstOf(m) + 14), str(lastWorking(m, ZONE))]), MONTHS.flatMap((m) => [before(firstOf(m)), before(firstOf(m) + 14)]).sort(), MONTHS.flatMap((m) => [before(firstOf(m) + 4), before(firstOf(m) + 19)])]) assert.deepEqual(told(days).said, 0, JSON.stringify(told(days)));
  // and the next of it's said, where it's at all even
  const p = sum(at, [...on(each('2026-08-21', 14).filter((d) => d <= at), 'Alder Dental', 74000), ...food()]); assert.deepEqual([p.span.is, p.also.map((a) => [a.on, a.amount]), p.offer], ['month', [['2026-12-25', 74000]], null]);
});
test('each month’s payday is the day it is: before a weekend, after one, on its last Friday or its second Wednesday', () => {
  for (const [name, days] of Object.entries({ last: MONTHS.map((m) => str(lastWorking(m, ZONE))), before: MONTHS.map((m) => before(firstOf(m) + 24)), after: MONTHS.map((m) => after(firstOf(m) + 24)), 'the 1st, or after': MONTHS.map((m) => after(firstOf(m))), 'the 30th': MONTHS.map((m) => before(Math.min(firstOf(m) + 29, lastOf(m)))), 'last Friday': MONTHS.map((m) => last(m, 5)), 'last Thursday': MONTHS.map((m) => last(m, 4)), 'second Wednesday': MONTHS.map((m) => second(m, 3)), four: each('2025-01-03', 28) })) { const x = told(days); assert.ok(x.said > 120 && x.wrong.length < 3 && x.near < 11, `${name}: ${JSON.stringify(x)}`); }
  const rule = (days: string[]) => sum(at, [...on(days, 'Alder Dental', 148000), ...food()]).payday!; assert.deepEqual([rule(['2026-08-28', '2026-09-25', '2026-10-30', '2026-11-27']).rule, rule(['2026-09-09', '2026-10-14', '2026-11-11', '2026-12-09']).rule, rule(['2026-08-25', '2026-09-25', '2026-10-26', '2026-11-25']).next], ['last 5', '2 3', '2026-12-29']);
});
test('the day they’ve said is next is the next, though it’s like none of those before', () => {
  const all = pays('2026-08-28', '2026-12-01'), next = (day: string, today = '2026-12-10') => sum(today, [...all.map((x) => x.allDay === '2026-11-30' ? say(x, 'month', day) : x), ...food('2026-09-01', add(today, -1))]);
  const x = next('2026-12-18'); assert.deepEqual([x.payday?.next, x.payday?.then, x.rate?.days, x.span.to], ['2026-12-18', '2027-01-29', 8, '2026-12-17']); assert.deepEqual([next('2027-01-04').payday?.next, next('2026-12-31').payday?.next], ['2027-01-04', '2026-12-31']);
  // gone by with no pay: it's waited for
  const gone = next('2026-12-18', '2026-12-20'); assert.deepEqual([gone.span.waits, gone.days.at(-1)!.on, gone.rate], [true, '2026-12-17', null]);
  // and so far off that it can't be drawn, it's the month's until it's nearer
  const far = next('2027-02-01'); assert.deepEqual([far.span.is, far.payday?.next], ['month', '2027-02-01']);
});
test('what’s put into savings isn’t left to spend, whether or not the savings account’s been read too', () => {
  const to = on(['2026-10-01', '2026-11-02', '2026-12-01'], 'To Rainy day saver', -50000, { cat: 'Savings' }), there = [...on(['2026-10-01', '2026-11-02', '2026-12-01'], 'From Joint', 50000, { in: 'Rainy day saver' }), ...on(['2026-11-20', '2026-12-20'], 'Interest', 90, { in: 'Rainy day saver' })], one = sum(at, [...base(), ...to]), two = sum(at, [...base(), ...to, ...there]);
  assert.deepEqual([two.left, two.out, two.moved, two.days.at(-1)!.left, two.rate?.free], [one.left, one.out, one.moved, one.left, one.rate?.free]); assert.equal(one.left, 148000 - 50000 - 8000);
  // what comes back from it to be spent is there to spend, and a card that's been paid off isn't savings
  const back = sum(at, [...base(), ...to, ...there, paid('2026-12-15', 'From Rainy day saver', 20000), paid('2026-12-15', 'To Joint', -20000, { in: 'Rainy day saver' })]); assert.equal(back.left, one.left + 20000);
});
test('one that’s only been written down for a day that’s a good way off hasn’t been marked paid', () => {
  const gym = (o: More) => bill('Gym', '2027-03-15', -3000, { created: '2026-10-01T09:00:00Z', updated: '2026-10-01T09:00:00Z', data: monthly, ...o }), today = '2027-02-20', due = (x: Cash) => sum(today, [...pays('2026-08-28', today), ...food('2026-09-01', '2027-02-19'), x]).due.map((d) => [d.on, d.is]);
  assert.deepEqual(due(gym({})), []); assert.deepEqual(due(gym({ updated: '2026-12-01T09:00:00Z' })), [], 'changed since, and never paid'); assert.deepEqual(due(gym({ updated: '2027-02-01T09:00:00Z', data: { repeat: { every: 'month', interval: 1, day: 15 } } })), [['2027-02-15', 'ticked']]);
});
test('nothing read for months, and nothing written down: it’s as it was then, and not a month with nothing in it', () => {
  const old = [...pays('2026-05-01', '2026-09-10'), ...steady('2026-05-02', '2026-09-10', 1000)], p = sum(at, old); assert.deepEqual([p.seen, p.span.name, p.left, p.offer?.is, p.rate], ['2026-09-08', 'September', 144000, 'statement', null]);
  // they've written it down themselves since, so that's what there is
  const hand = sum(at, [...old, paid('2026-12-03', 'Market', -700, { hand: true })]); assert.deepEqual([hand.seen, hand.span.name, hand.out], [at, 'December', 700]);
});
test('the year’s counted from the first of it that’s here, and never from a January that isn’t', () => { const p = sum(at, base()); assert.deepEqual([p.year?.from, p.year?.months[0]!.id, p.year?.kept], ['2026-09', '2026-09', 138000 * 3]); });
test('the spending isn’t here, so there’s no usual day and nothing’s comfortable', () => { const usd = { data: { currency: 'USD' } }, all = pays('2026-08-28', '2026-12-01', 148000, usd).map((x) => x.allDay === '2026-11-30' ? say(x, 'month') : x), p = sum(at, [...all, ...food()]); assert.deepEqual([p.currency, p.usual, p.rate?.sure], ['USD', null, false]); });
const look = (id: string, day: string, links: string[], done = false): PurseIn['tasks'][number] => ({ id, title: LOOK, links, due: day, done });
test('what was put by for a bill is given back to this pay, and never to what’s in the accounts, which has it already', () => {
  const ins = bill('Bike insurance', '2027-03-14', -34000, { data: yearly }), tasks = ['2026-12-31', '2027-01-29', '2027-02-26'].map((d, i) => look(`tsk_${i}`, d, [ins.id], true)), life = [...pays('2026-08-28', '2027-03-02'), ...food('2026-09-01', '2027-03-01'), ins], p = sum('2027-03-02', [...life, balance('2027-03-01', 40000)], { tasks });
  assert.deepEqual([p.aside, p.rate?.free], [-23000, 6000], '£400 there, less a bill of £340'); assert.equal(sum('2027-03-02', life, { tasks }).rate?.free, 147000 - 34000 + 23000);
});
test('a payday that’s for two bills says both, and how often something goes is how often it does', () => {
  const a = bill('Bike insurance', '2027-03-14', -34000, { data: yearly }), b = bill('Boiler cover', '2027-04-10', -12000, { data: yearly }), tasks = ['2026-12-31', '2027-01-29', '2027-02-26'].map((d, i) => look(`tsk_${i}`, d, [a.id, b.id])), p = sum('2027-01-05', [...pays('2026-08-28', '2027-01-05'), ...food('2026-09-01', '2027-01-04'), a, b], { tasks });
  assert.deepEqual([p.aside, p.offer?.is === 'today' && [p.offer.by, p.offer.more]], [15500, [{ title: 'Bike insurance', each: 11500 }, [{ title: 'Boiler cover', each: 4000 }]]]);
  const often = (days: string[], amount: number) => { const o = sum(at, [...pays('2026-01-30', '2026-12-01'), ...food('2026-01-02'), ...on(days, 'A Lind', -amount)]).offer; return o?.is === 'moved' && [o.every, o.interval]; }; assert.deepEqual([often(each('2026-10-02', 7).filter((d) => d <= at), 6000), often(['2026-02-03', '2026-05-05', '2026-08-04', '2026-11-03'], 60000), often(['2026-09-20', '2026-10-20', '2026-11-20', '2026-12-20'], 30000)], [['week', undefined], ['month', 3], ['month', undefined]]);
});
test('a month with three weeks that nobody read isn’t counted in the year, however little there is to go by', () => {
  for (const [from, n] of [['2026-09-01', 4], ['2026-08-01', 5]] as const) { const p = sum(at, [...pays(add(from, -4), '2026-12-01'), ...steady(from, '2026-10-31', 1000), ...steady('2026-11-25', '2026-12-21', 1000)]), nov = p.year?.months.find((m) => m.id === '2026-11'); if (n > 4) assert.equal(nov?.partly, true); else assert.equal(p.year, null, 'two whole months aren’t enough to say'); }
});
test('two things sent back and paid for in one go: nothing went on them', () => {
  const bikes = { cat: 'Bikes' }, all = [paid('2026-12-04', 'Bike Shed', -20000, bikes), paid('2026-12-05', 'Bike Shed', -25000, bikes)], spent = (back: number) => sum(at, [...base(), ...steady('2026-09-02', '2026-12-21', 300, { title: 'Bus', cat: 'Transport' } as More), ...all, paid('2026-12-15', 'Bike Shed', back)]).sorts!.find((s) => s.label === 'Bikes')?.out ?? 0; assert.deepEqual([spent(45000), spent(30000), spent(50000)], [0, 15000, 45000], 'and more than was paid isn’t money back');
});
