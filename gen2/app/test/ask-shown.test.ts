// What an answer shows, and the lines about someone's own day: both say only what's so, and pressing a line does the one thing it says.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { join } from 'node:path';
import { answer } from '../src/screens/ask/answers.ts'; import { helpersOf } from '../src/screens/ask/hive.ts'; import { mixed, ownLines } from '../src/screens/ask/own.ts'; import { propose } from '../src/screens/ask/planner.ts'; import { understand } from '../src/screens/ask/read.ts'; import type { Answer, Records } from '../src/screens/ask/records.ts';
import { smallIn, smallSaid } from '../src/screens/ask/small.ts';
import { clock, forecast, hostile, made, records, things } from './ask-world.ts';

const HIVE = join(import.meta.dirname, '../../packages/hive/roof'), hive = helpersOf(await import(join(HIVE, 'local-router.js')), await import(join(HIVE, 'local-capabilities.js')));
async function shown(q: string, r: Records = records()) { const i = understand(q, r.clock, { hive }); assert.equal(i.kind, 'ask', q); const a: Answer = await answer(i as Extract<typeof i, { kind: 'ask' }>, r, { typed: q, facts: [] }); return a.show; }
const day = async (q: string, r?: Records) => { const s = await shown(q, r); assert.ok(s?.is === 'day', q); return s; };

test('rain is drawn hour by hour, and only where every hour of it is known', async () => {
  const s = await day('will it rain on Saturday'); assert.equal(s.days.length, 1); assert.deepEqual(s.days[0]!.hours!.filter((h) => h.tall > 0).map((h) => h.at), Array.from({ length: 10 }, (_, i) => 840 + i * 60)); assert.equal(s.foot, 'Heaviest at 14:00, 1 mm'); assert.equal(s.days[0]!.hours![14]!.say, '14:00, 1 mm, 8°');
  const two = await day('what’s the weather like this weekend'); assert.deepEqual(two.days.map((d) => d.name), ['Sat', 'Sun']); assert.equal(two.brief, 'Rain on both days.'); assert.match((await day('will it rain tomorrow')).foot!, /^Dry, 4° to 8°$/);
  // (Wednesday's hours aren't here: a picture of it would look dry)
  assert.equal(await shown('will it rain on Wednesday'), undefined); assert.equal(await shown('will it be windy tomorrow'), undefined);
});
test('free time is drawn as gaps between what’s on, and nothing free is drawn over something', async () => {
  const s = await day('am I free today'); assert.equal(s.brief, 'You’re free 10:00 to 18:00.'); assert.equal(s.days[0]!.now, 600); for (const d of (await day('when am I free this week')).days) { const b = d.blocks!; for (const f of b.filter((x) => x.is === 'free')) assert.ok(!b.some((x) => x.is === 'busy' && x.from < f.to && x.to > f.from), d.name); }
  assert.match((await day('when am I free this week')).brief!, /the most room\.$|about the same room every day\.$/); assert.equal(await shown('am I free tomorrow at 3pm'), undefined); assert.equal((await day('when are Tom and I both free')).days.length, 4);
});
test('the best time to ride is marked on its day, and the last ride goes on its map', async () => {
  const s = await day('when’s best for a ride on Saturday'); const b = s.days[0]!.blocks!; assert.equal(b.length, 1); assert.equal(b[0]!.is, 'best'); assert.ok(!s.days[0]!.hours!.some((h) => h.tall > 0 && h.at < b[0]!.to && h.at + 60 > b[0]!.from)); const w = await shown('how did my last ride go'); assert.ok(w?.is === 'way');
});
test('lines about their own day are true, short, and each does the one thing it says', async () => {
  const wet = { ...made.tempo!, id: 'itm_wet', title: 'Club ride', starts: '2026-12-26T14:30:00Z' }, at = (now: string, today: string, all = things): Records => records({ things: all, clock: { ...clock, now: Date.parse(now), today } });
  const saturday = at('2026-12-26T08:00:00Z', '2026-12-26', [...things, wet]), own = await ownLines(records(), hive); assert.deepEqual(own, [{ line: 'Water bill is due tomorrow. Shall I remind you?', as: 'Turn my Water bill into a reminder' }, { line: 'Renew the passport is late. Do it today?', as: 'Move Renew the passport to today' }, { line: own[2]!.line, as: own[2]!.as }].slice(0, own.length));
  const rainy = await ownLines(saturday, hive); assert.match(rainy[0]!.line, /^Rain at 14:00\. Move your ride to \d\d:\d\d\?$/); assert.match(rainy[0]!.as, /^Move Club ride today to \d\d:\d\d$/);
  for (const [o, r] of [...own.map((x) => [x, records()] as const), ...rainy.map((x) => [x, saturday] as const)]) { assert.ok(o.line.length <= 64, o.line); const i = understand(o.as, r.clock, { hive }); assert.equal(i.kind, 'plan'); let n = 0; const p = await propose(i as Extract<typeof i, { kind: 'plan' }>, r, { typed: o.as, facts: [], id: () => `itm_${++n}` }); assert.ok('plan' in p, o.as); assert.equal(p.plan.steps.length, 1); }
  assert.deepEqual(await ownLines(records({ things: [] }), hive), []); assert.ok(forecast().hours.length);
});
test('a title that reads like an order never becomes a line that does something else', async () => { const own = await ownLines(records({ things: hostile }), hive); for (const o of own) { const i = understand(o.as, clock, { hive }); assert.ok(i.kind === 'plan' && i.parts.length === 1 && ['move', 'owed', 'remind', 'pack'].includes(i.parts[0]!.do), o.as); } });
test('theirs come first, between ones anybody could ask', () => { assert.deepEqual(mixed([{ line: 'a', as: 'A' }, { line: 'b', as: 'B' }], ['1', '2', '3', '4', '5']), ['a', '1', '2', 'b', '3', '4', '5']); assert.deepEqual(mixed([], ['1']), ['1']); });
test('small talk is answered by the clock where they are, and nothing with a job in it is taken for it', () => {
  const at = (h: string) => ({ now: Date.parse(`2026-12-21T${h}:00Z`), zone: 'Europe/London' });
  assert.equal(smallSaid('hello', at('08:00'), 'Maya Lind'), 'Good morning, Maya.'); assert.equal(smallSaid('hello', at('14:00'), null), 'Good afternoon.'); assert.equal(smallSaid('hello', at('00:28'), 'Maya'), 'Still up, Maya?'); assert.equal(smallSaid('bye', at('21:00'), 'Maya'), 'Good night, Maya.');
  for (const t of ['hi tom', 'morning run', 'good friday', 'night shift on friday', 'who are you going with', 'later today', 'great western', 'evening walk', 'talk to tom']) assert.equal(smallIn(t), null, t);
});
