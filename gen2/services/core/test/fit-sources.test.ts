// What each place has given of someone's training: counted, with what's still to come and what couldn't be read, and that asked for again.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { background } from '@inflite/server';
import { DAY, T0, asFit, iso, says, stage } from './fit-rides.ts'; import { ada, tom } from './scene.ts';

const bad = new TextEncoder().encode('not a ride at all'), of = async (s: Awaited<ReturnType<typeof stage>>, who = ada) => (await s.core.ok(who, 'fitness.sources', {})).sources, short = (all: Awaited<ReturnType<typeof of>>) => all.map((x) => [x.source, x.count, x.waiting, x.missed, x.unread.map((u) => u.title)]);
const wanted = async (s: Awaited<ReturnType<typeof stage>>, connector: string) => (await s.core.ok(background(ada, 'connector'), 'fitness.wanted', { body: { connector } })).fetch.map((f) => f.ref);

test('each is counted, with the last one, what’s to come and what couldn’t be read; and nobody else’s', async () => {
  const s = await stage(); assert.deepEqual(await of(s), []); await s.list('garmin', [says('a', T0), says('b', T0 - DAY, { title: 'Over the hill' }), says('c', T0 - 2 * DAY, { title: 'To the sea' })]); assert.deepEqual(short(await of(s)), [['garmin', 3, 3, 0, []]]); assert.equal((await of(s))[0]!.last, iso(T0));
  await s.ingest('garmin', 'a', asFit({ start: T0, watts: 200 })); await assert.rejects(s.ingest('garmin', 'b', bad)); assert.deepEqual(short(await of(s)), [['garmin', 3, 1, 1, ['Over the hill']]]); assert.deepEqual(await of(s, tom), []);
});
test('one whose recording came from somewhere else, or may yet, isn’t missed', async () => {
  const s = await stage(); await s.list('garmin', [says('g', T0)]); await s.list('strava', [says('v', T0)]); await assert.rejects(s.ingest('garmin', 'g', bad)); assert.deepEqual(short(await of(s)), [['garmin', 1, 0, 0, []], ['strava', 1, 1, 0, []]], 'Strava’s is on its way'); await s.send(ada, asFit({ start: T0, watts: 200 })); assert.ok((await of(s)).every((x) => !x.missed));
});
test('those are asked for again, and only those', async () => {
  const s = await stage(); await s.list('garmin', [says('a', T0), says('b', T0 - DAY), says('c', T0 - 2 * DAY)]); for (const ref of ['a', 'b']) await assert.rejects(s.ingest('garmin', ref, bad)); await s.run("UPDATE items SET deleted = 1 WHERE id = (SELECT item FROM fit_sources WHERE ref = 'b')");
  assert.deepEqual(await wanted(s, 'garmin'), ['c']); assert.deepEqual(await s.core.ok(ada, 'fitness.sources.again', { params: { source: 'garmin' } }), { asked: 1 }); assert.deepEqual(await wanted(s, 'garmin'), ['a', 'c'], 'and not the one she took out'); assert.deepEqual(await s.core.ok(ada, 'fitness.sources.again', { params: { source: 'garmin' } }), { asked: 0 }); assert.deepEqual(await s.core.ok(tom, 'fitness.sources.again', { params: { source: 'garmin' } }), { asked: 0 });
});
test('fifty are named, and all are counted', async () => { const s = await stage(); await s.list('garmin', Array.from({ length: 60 }, (_, i) => says(`r${i}`, T0 - i * DAY))); await s.run("UPDATE fit_sources SET file = 'passed'"); const [g] = await of(s); assert.deepEqual([g!.missed, g!.unread.length], [60, 50]); });
