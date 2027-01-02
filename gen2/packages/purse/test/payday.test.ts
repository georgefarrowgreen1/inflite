// When they're paid: found, told, asked and never guessed.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { add, bill, monthly, paid, steady, sum, type More } from './life.ts'; import type { Cash } from '../src/types.ts';

const spent = (from: string, to: string) => steady(from, to, 1000), on = (days: string[], amount = 148000, o: More = {}, who = 'Alder Dental') => days.map((d) => paid(d, who, amount, o)), say = (x: Cash, is: 'month' | 'four' | 'varies' | 'no', next?: string, at = '2026-12-01T09:00:00Z'): Cash => ({ ...x, data: { ...x.data, payday: { is, at, ...(next ? { next } : {}) } } });
const pay = (today: string, all: Cash[], until = today) => { const p = sum(today, [...all, ...spent('2026-06-01', until)]); return { p, next: p.payday?.next, then: p.payday?.then, rule: p.payday?.rule, is: p.span.is, from: p.span.from, to: p.span.to, name: p.span.name, offer: p.offer }; };
test('each month’s last working day, with the last of August a holiday', () => {
  const x = pay('2026-12-22', on(['2026-08-28', '2026-09-30', '2026-10-30', '2026-11-30'])); assert.deepEqual([x.next, x.then, x.rule, x.p.payday!.by, x.is, x.from, x.to, x.name], ['2026-12-31', '2027-01-29', 'last', 'found', 'pay', '2026-11-30', '2026-12-30', 'December']);
  const y = pay('2027-02-03', on(['2026-10-30', '2026-11-30', '2026-12-31', '2027-01-29'])); assert.deepEqual([y.next, y.from, y.name], ['2027-02-26', '2027-01-29', 'February']);
});
test('a day of the month, or the working day before it', () => {
  // the 25th of October is a Sunday, and of December's a holiday
  const x = pay('2026-12-10', on(['2026-08-25', '2026-09-25', '2026-10-23', '2026-11-25'])); assert.deepEqual([x.rule, x.next, x.then, x.name, x.from], [25, '2026-12-24', '2027-01-25', 'December', '2026-11-25']);
  // the 1st of August is a Saturday: paid on the last of July, it's August's all the same
  const y = pay('2026-08-20', on(['2026-05-01', '2026-06-01', '2026-07-01', '2026-07-31'])); assert.deepEqual([y.rule, y.from, y.next, y.name], [1, '2026-07-31', '2026-09-01', 'August']);
});
test('every four weeks: its dates are its name, and the year goes by the calendar', () => {
  const x = pay('2026-12-10', on(['2026-08-14', '2026-09-11', '2026-10-09', '2026-11-06', '2026-12-04'])); assert.deepEqual([x.rule, x.next, x.then, x.name, x.p.year!.months.at(-1)!.name], ['four', '2027-01-01', '2027-01-29', '4 December to 31 December', 'December']); assert.equal(x.p.year!.months.at(-2)!.id, '2026-11');
});
test('paid before Christmas is December’s pay, found or told', () => {
  const days = ['2026-09-30', '2026-10-30', '2026-11-30', '2026-12-21'], x = pay('2026-12-22', on(days)); assert.deepEqual([x.from, x.next, x.to, x.name], ['2026-12-21', '2027-01-29', '2027-01-28', 'January']);
  const told = on(days); told[2] = say(told[2]!, 'month', '2026-12-31'); const y = pay('2026-12-22', told); assert.deepEqual([y.from, y.next, y.p.payday!.by], ['2026-12-21', '2027-01-29', 'told']);
  // and after the next
  const z = pay('2027-02-02', on([...days, '2027-01-29'])); assert.deepEqual([z.from, z.next, z.rule], ['2027-01-29', '2027-02-26', 'last']);
  // another on the 31st all the same: it starts again there
  const w = pay('2027-01-02', on([...days, '2026-12-31'])); assert.deepEqual([w.from, w.next], ['2026-12-31', '2027-01-29']);
  // something small a week after they're paid isn't the next pay, and nor is a bonus
  const b = pay('2026-12-12', [...on(days.slice(0, 3)), ...on(['2026-12-04'], 90000)]); assert.deepEqual([b.from, b.next], ['2026-11-30', '2026-12-31']);
});
test('payday’s come and the pay isn’t here: it stays as it was, then counts down, and is forgotten after 45 days', () => {
  const all = on(['2026-08-28', '2026-09-30', '2026-10-30', '2026-11-30']), a = pay('2026-12-31', all, '2026-12-29'), b = pay('2027-01-01', all, '2026-12-28'), c = pay('2027-01-06', all), d = pay('2027-01-15', all);
  assert.deepEqual([a.p.span.waits, a.to, a.p.rate, a.p.days.at(-1)!.on, a.offer!.is], [true, '2026-12-30', null, '2026-12-30', 'statement']); assert.deepEqual([b.p.span.waits, b.p.behind, b.p.days.at(-1)!.on, b.p.seen], [true, 4, '2026-12-26', '2026-12-26']);
  // seen for five days past it, with no pay there
  assert.deepEqual([c.p.span.waits, c.p.days.at(-1)!.on, c.p.rate, c.from], [true, '2027-01-06', null, '2026-11-30']); assert.equal(c.p.left, 148000 - c.p.out); assert.deepEqual([d.is, d.from, d.name, d.p.payday], ['month', '2027-01-01', 'January', null]);
  // and it's here
  const e = pay('2026-12-31', [...all, ...on(['2026-12-31'])]); assert.deepEqual([e.p.span.waits, e.from, e.p.left > 140000, e.next], [undefined, '2026-12-31', true, '2027-01-29']);
});
test('two jobs, or somebody else’s pay in the same account: it’s asked, and not used', () => {
  const all = [...on(['2026-09-30', '2026-10-30', '2026-11-30']), ...on(['2026-09-15', '2026-10-15', '2026-11-16'], 62000, {}, 'Hollin Hall')], x = pay('2026-12-10', all); assert.deepEqual([x.is, x.p.payday, x.offer?.is], ['month', null, 'payday']); assert.deepEqual(x.offer?.is === 'payday' && x.offer.found.map((i) => [i.title, i.amount]), [['Alder Dental', 148000], ['Hollin Hall', 62000]]);
  // said of both: from either to whichever's next, by its dates, and the year by the calendar
  const both = all.map((p) => p.allDay! > '2026-11-01' ? say(p, 'month') : p), y = pay('2026-12-10', both); assert.deepEqual([y.is, y.from, y.to, y.name, y.next, y.then], ['pay', '2026-11-30', '2026-12-14', '30 November to 14 December', '2026-12-15', '2026-12-31']); assert.equal(y.p.year?.months.at(-1)!.id, '2026-12');
  // said of one
  const one = all.map((p) => p.allDay === '2026-11-30' ? say(p, 'month') : p), z = pay('2026-12-10', one); assert.deepEqual([z.from, z.next, z.p.payday!.title], ['2026-11-30', '2026-12-31', 'Alder Dental']);
});
test('a lodger with a bill doesn’t stop a salary being found, and isn’t pay', () => {
  const all = [...on(['2026-09-30', '2026-10-30', '2026-11-30']), ...on(['2026-09-12', '2026-10-12', '2026-11-12', '2026-12-12'], 70000, {}, 'Jo Reyes'), bill('Jo Reyes', '2027-01-12', 70000, { data: monthly })], x = pay('2026-12-20', all); assert.deepEqual([x.p.payday?.title, x.next], ['Alder Dental', '2026-12-31']);
  const only = pay('2026-12-20', all.slice(3)); assert.equal(only.p.payday, null); assert.ok(only.offer?.is !== 'payday' || !only.offer.found.length);
});
test('money that comes from savings each month isn’t pay', () => {
  for (const all of [on(['2026-09-30', '2026-10-30', '2026-11-30'], 148000, { cat: 'Savings' }), on(['2026-09-30', '2026-10-30', '2026-11-30'], 148000, {}, 'Joint Saver')]) assert.equal(pay('2026-12-10', all).p.payday, null);
  const from = ['2026-09-30', '2026-10-30', '2026-11-30']; assert.equal(pay('2026-12-10', [...on(from, 148000, {}, 'Transfer'), ...from.map((d) => paid(d, 'To Joint', -148000, { in: 'Nest egg' }))]).p.payday, null);
});
test('what they’ve said: “it varies” is never asked again, “no” isn’t pay, and the newest is what counts', () => {
  const all = on(['2026-09-30', '2026-10-30', '2026-11-30']), x = pay('2026-12-10', [...all.slice(0, 2), say(all[2]!, 'varies')]); assert.deepEqual([x.p.payday, x.is, x.offer], [null, 'month', null]);
  const no = pay('2026-12-10', [...all.slice(0, 2), say(all[2]!, 'no')]); assert.deepEqual([no.p.payday, no.offer], [null, null]);
  const back = pay('2026-12-10', [say(all[0]!, 'varies', undefined, '2026-10-01T00:00:00Z'), all[1]!, say(all[2]!, 'month')]); assert.equal(back.next, '2026-12-31'); const then = pay('2026-12-10', [say(all[0]!, 'month', undefined, '2026-10-01T00:00:00Z'), all[1]!, say(all[2]!, 'varies')]); assert.equal(then.p.payday, null);
});
test('told after one pay, and told a day that’s next', () => {
  const x = pay('2026-12-10', [say(on(['2026-11-30'])[0]!, 'month', '2026-12-31')]); assert.deepEqual([x.next, x.then, x.rule, x.from], ['2026-12-31', '2027-01-29', 'last', '2026-11-30']); const y = pay('2026-12-10', [say(on(['2026-11-27'])[0]!, 'four', '2026-12-25')]); assert.deepEqual([y.next, y.then, y.rule], ['2026-12-25', '2027-01-22', 'four']);
  // told of one that was a good while ago: it's for reminders, and the page is the month's
  const z = pay('2026-12-10', [say(on(['2026-09-30'])[0]!, 'month')]); assert.deepEqual([z.is, z.next], ['month', '2026-12-31']);
});
test('each week, or unevenly: nothing’s found, and it isn’t asked', () => {
  const week = on(Array.from({ length: 16 }, (_, i) => add('2026-08-21', i * 7)), 37000), x = pay('2026-12-10', week); assert.deepEqual([x.p.payday, x.is, x.offer], [null, 'month', null]); const odd = pay('2026-12-10', on(['2026-09-04', '2026-09-23', '2026-10-27', '2026-11-08', '2026-12-02'], 90000)); assert.deepEqual([odd.p.payday, odd.offer], [null, null]);
  // but one that's only come twice may be: it's asked
  const two = pay('2026-12-10', on(['2026-10-30', '2026-11-30'])); assert.deepEqual([two.p.payday, two.offer?.is], [null, 'payday']);
});
test('pay that’s less than half of what comes in, or has halved, isn’t taken for it', () => {
  const all = [...on(['2026-09-30', '2026-10-30', '2026-11-30'], 30000), paid('2026-10-14', 'House sale', 900000)]; assert.equal(pay('2026-12-10', all).p.payday, null); const x = pay('2026-12-10', [...on(['2026-08-28', '2026-09-30', '2026-10-30']), ...on(['2026-11-30'], 30000)]); assert.deepEqual([x.p.payday, x.is], [null, 'month']);
  const told = pay('2026-12-10', [...on(['2026-08-28', '2026-09-30']), say(on(['2026-10-30'])[0]!, 'month'), ...on(['2026-11-04', '2026-11-30'], 30000)]); assert.deepEqual([told.from, told.next, told.p.payday!.amount], ['2026-11-30', '2026-12-31', 30000]);
});
test('payday in a shared space is somebody else’s, and never theirs', () => { const x = pay('2026-12-10', on(['2026-09-30', '2026-10-30', '2026-11-30'], 148000, { space: 'spc_home', owner: 'acc_ben' })); assert.equal(x.p.payday, null); });
test('the least of the last three is what the next is taken to be', () => { const x = pay('2026-12-10', [...on(['2026-09-30']), ...on(['2026-10-30'], 139000), ...on(['2026-11-30'], 151000)]); assert.equal(x.p.payday!.amount, 139000); });
