// Days, as they add up look by look: what a bar comes to, and what taking an incident out leaves behind.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { PartState, StatusPart } from '@inflite/contract'; import { DAY, HOUR, MIN } from '../src/env.ts'; import { dayFrom, dayOf, dayState, daysOf, spanOf, uptime } from '../src/days.ts'; import { incidentsSince, save, seen } from '../src/save.ts'; import { NOW, world } from './clock.ts';

const one = (state: PartState, part: StatusPart = 'chat') => [{ part, state, ms: state === 'down' ? null : 80, why: null }];
/** A look at one part every five minutes. */
async function run(states: PartState[], from: number) { const { h, env, db } = world(); for (const [i, s] of states.entries()) assert.ok(await save(env, await seen(db), one(s), from + i * 5 * MIN, true)); return { h, env, db }; }
const row = (db: D1Database, day: string) => db.prepare("SELECT n, slow, down FROM days WHERE part = 'chat' AND day = ?1").bind(day).first<{ n: number; slow: number; down: number }>(), times = (n: number, s: PartState) => Array<PartState>(n).fill(s);

test('a day’s bar: with something real in it, down for half an hour or half its looks, or else slow; without, slow for half an hour of either, or fine', async () => {
  for (const [n, slow, down, is] of [[288, 0, 0, 'fine'], [288, 5, 0, 'fine'], [288, 6, 0, 'slow'], [288, 0, 1, 'fine'], [288, 0, 5, 'fine'], [288, 0, 6, 'slow'], [2, 0, 1, 'fine'], [1, 1, 0, 'fine'], [0, 0, 0, null]] as const) assert.equal(dayState({ n, slow, down }), is, `${n} ${slow} ${down}`);
  for (const [n, slow, down, is] of [[288, 0, 0, 'slow'], [288, 0, 1, 'slow'], [288, 0, 5, 'slow'], [288, 0, 6, 'down'], [2, 0, 1, 'down'], [3, 0, 1, 'slow'], [0, 0, 0, null]] as const) assert.equal(dayState({ n, slow, down }, true), is, `${n} ${slow} ${down}, touched`);
  const day = '2027-02-03', { db } = await run([...times(20, 'fine'), ...times(6, 'slow'), 'down', 'fine', ...times(3, 'unknown')], spanOf(day).from); assert.deepEqual(await row(db, day), { n: 28, slow: 6, down: 1 }, 'what it couldn’t tell isn’t counted');
});
test('the day the clocks go back has 300 checks and is one day; and the one they go forward, 276', async () => {
  for (const [day, n] of [['2027-10-31', 300], ['2027-03-28', 276]] as const) { const { from, to } = spanOf(day), { db } = await run(times((to - from) / (5 * MIN) + 1, 'fine'), from); assert.deepEqual(await row(db, day), { n, slow: 0, down: 0 }); assert.equal((await row(db, dayFrom(day, 1)))!.n, 1); }
});
test('a day with no checks is empty, not fine', async () => { const { db } = await run(['fine'], NOW), all = (await daysOf(db, [], NOW + DAY)).get('chat')!; assert.deepEqual(all.slice(-3).map((d) => d.state), [null, 'fine', null]); assert.equal(uptime(all), 100); });
test('a day with a real incident is never fine', async () => {
  const { h, db } = world(); await h.tick(); h.set(NOW + 11 * MIN); h.down.add('chat'); await h.db.prepare("INSERT INTO incidents (id, kind, title, parts, started, ended) VALUES ('inc_a', 'hand', 'Slow mornings', '[\"mail\"]', ?1, ?2)").bind(NOW, NOW + MIN).run();
  const all = await daysOf(db, await incidentsSince(db, NOW - DAY), h.now()), today = (p: StatusPart) => all.get(p)!.at(-1)!.state; assert.deepEqual([today('mail'), today('chat')], ['slow', 'fine']);
});
test('taking an incident out and putting it back leaves the figures as they were, with the look before it opened, and over midnight', async () => {
  const { h, db } = world(Date.parse('2027-03-14T23:30:00Z')); await h.tick(); const was = async () => { const all = await daysOf(db, await incidentsSince(db, NOW - DAY), h.now()); return { days: all.get('chat')!.slice(-2), mail: all.get('mail')!.slice(-2), up: uptime(all.get('chat')!) }; };
  await h.pass(10); h.down.add('chat'); await h.pass(25); h.down.clear(); await h.pass(20); const [x] = await h.incidents(); assert.ok(x && x.ended); assert.equal(x.started, Date.parse('2027-03-14T23:45:00Z')); const { results } = await db.prepare('SELECT part, day, down FROM counted ORDER BY day').all(); assert.deepEqual(results, [{ part: 'chat', day: '2027-03-14', down: 3 }, { part: 'chat', day: '2027-03-15', down: 2 }]);
  const bad = await was(); assert.deepEqual(bad.days.map((d) => d.down), [3, 2]); assert.ok(bad.days.every((d) => d.state !== 'fine')); assert.ok(bad.up! < 100); const real = (v: number) => db.prepare('UPDATE incidents SET real = ?1').bind(v).run();
  await real(0); const out = await was(); assert.deepEqual(out.days.map((d) => [d.down, d.state]), [[0, 'fine'], [0, 'fine']]); assert.equal(out.up, 100); assert.deepEqual(out.mail, bad.mail); await real(1); assert.deepEqual(await was(), bad);
});
test('one bad look that nothing came of counts, whatever else is taken out that day', async () => {
  const { h, db } = world(); await h.tick(); h.down.add('chat'); await h.pass(5); h.down.clear(); await h.pass(5); assert.equal((await h.incidents()).length, 0); h.down.add('chat'); await h.pass(12); h.down.clear(); await h.pass(4); assert.equal((await row(db, dayOf(NOW)))!.down, 3); await db.prepare('UPDATE incidents SET real = 0').run(); assert.equal((await daysOf(db, await h.incidents(), h.now())).get('chat')!.at(-1)!.down, 1);
});
test('a look that failed by itself leaves the day as it was, two in a row don’t, and every one is in the percentage', async () => {
  const { h, db } = world(), chat = async () => { const all = (await daysOf(db, await incidentsSince(db, NOW - DAY), h.now())).get('chat')!; return { state: all.at(-1)!.state, down: all.at(-1)!.down, up: uptime(all)! }; }; await h.tick();
  h.down.add('chat'); await h.pass(5); h.down.clear(); await h.pass(6); const one = await chat(); assert.deepEqual([one.state, one.down], ['fine', 1]); assert.ok(one.up < 100); assert.equal((await h.incidents()).length, 0);
  h.down.add('chat'); await h.pass(6); h.down.clear(); await h.pass(6); const two = await chat(); assert.equal(two.state, 'slow'); assert.ok(two.down > 1); assert.equal((await h.incidents()).length, 1); assert.ok(two.up < one.up);
});
test('looks are kept two days, days and incidents a hundred and twenty, and what’s still going on for as long as it does', async () => {
  const { h, db } = world(), put = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v).run(); for (const d of [1, 3]) await put("INSERT INTO checks (part, at, state, ms, counted) VALUES ('chat', ?1, 0, 1, 1)", NOW - d * DAY); for (const d of [119, 121]) { await put("INSERT INTO days (part, day, n) VALUES ('chat', ?1, 1)", dayFrom(dayOf(NOW), -d)); await put("INSERT INTO incidents (id, kind, title, parts, started, ended) VALUES (?1, 'auto', 'x', '[]', 1, ?2)", `inc_${d}`, NOW - d * DAY); await put('INSERT INTO versions (version, at) VALUES (?1, ?2)', `2.1.${d}`, NOW - d * DAY); }
  await put("INSERT INTO incidents (id, kind, title, parts, started) VALUES ('inc_on', 'hand', 'x', '[]', 1)"); await put("INSERT INTO works (id, title, parts, starts, ends) VALUES ('wrk_a', 'x', '[]', ?1, ?2)", NOW - 32 * DAY, NOW - 31 * DAY); await h.tick();
  const all = async (sql: string) => (await db.prepare(sql).all<{ v: string }>()).results.map((r) => r.v); assert.deepEqual(await all("SELECT at AS v FROM checks WHERE part = 'chat' ORDER BY at"), [NOW - DAY, NOW]); assert.deepEqual(await all("SELECT day AS v FROM days WHERE part = 'chat' ORDER BY day"), [dayFrom(dayOf(NOW), -119), dayOf(NOW)]); assert.deepEqual(await all('SELECT id AS v FROM incidents ORDER BY id'), ['inc_119', 'inc_on']); assert.deepEqual(await all('SELECT version AS v FROM versions ORDER BY at'), ['2.1.119', '2.2.1']); assert.equal(await h.count('works'), 0);
});
test('what went out is a line on its day: not what was there before it first looked, and each once', async () => {
  const { h, db } = world(), all = async () => (await db.prepare('SELECT version, at FROM versions ORDER BY at').all()).results; await h.tick(); assert.deepEqual(await all(), [{ version: '2.2.1', at: 0 }]); h.version = '2.2.2'; await h.pass(5); h.version = '2.2.1'; await h.pass(5); h.version = '2.2.2'; await h.pass(HOUR / MIN); assert.deepEqual(await all(), [{ version: '2.2.1', at: 0 }, { version: '2.2.2', at: NOW + 5 * MIN }]);
  h.version = 'tomorrow’s'; await h.pass(5); assert.equal((await all()).length, 2);
});
