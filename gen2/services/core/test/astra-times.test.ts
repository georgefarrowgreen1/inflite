// Best times: only a whole run that's faster is kept, and nobody sees one that's only for whoever rode it.
import test from 'node:test'; import assert from 'node:assert/strict';
import { ada, maya, ran, stage, tom, zed } from './astra-scene.ts';

const lake = { params: { course: 'lake' } }, ghost = (account: string) => ({ params: { course: 'lake', account } });
test('only a faster one replaces it, and who may see it stays as it was', async () => {
  const s = await stage(); assert.deepEqual(await s.time(ada, 'lake', 1800), { best: true, seconds: 1800 }); assert.deepEqual(await s.time(ada, 'lake', 1900), { best: false, seconds: 1800 }); assert.deepEqual(await s.time(ada, 'lake', 1800), { best: true, seconds: 1800 }, 'sent twice, it’s still the one'); await s.core.ok(ada, 'astra.time.share', { ...lake, body: { scope: 'friends' } });
  assert.deepEqual(await s.time(ada, 'lake', 1700), { best: true, seconds: 1700 }); const [t] = (await s.core.ok(ada, 'astra.home')).times; assert.deepEqual([t!.course, t!.seconds, t!.scope], ['lake', 1700, 'friends']); assert.deepEqual((await s.core.ok(ada, 'astra.ghost', ghost('acc_ada'))).trace, ran('lake', 1700).trace);
});
test('a run that’s too fast, goes backwards, stops short or didn’t start is refused', async () => {
  const s = await stage(), { trace } = ran('lake', 1800), put = (t: [number, number][], seconds = t.at(-1)![0] / 10) => s.say(ada, 'astra.time', { ...lake, body: { seconds, trace: t } }), but = (i: number, v: [number, number]) => trace.map((x, k) => k === i ? v : x);
  for (const [t, why] of [[ran('lake', 300).trace, 'too fast'], [but(5, [trace[5]![0], trace[4]![1] - 1]), 'backwards'], [but(5, [trace[4]![0], trace[5]![1]]), 'no time passing'], [trace.slice(0, -1), 'short'], [but(40, [18000, trace[40]![1] + 3]), 'long'], [but(0, [1, 0]), 'begun late'], [but(0, [0, 5]), 'begun further on']] as const) assert.equal(await put(t as [number, number][]), 'bad_request', why);
  assert.equal(await put(trace, 1700), 'bad_request', 'a time that isn’t the run’s'); assert.equal(await put(but(40, [18000, trace[40]![1] - 2])), 'ok'); assert.equal(await s.say(ada, 'astra.time', { params: { course: 'toString' }, body: ran('lake', 1800) }), 'not_found'); assert.equal((await s.rows('SELECT * FROM astra_times')).length, 1);
});
test('a time marked “me” is never on anyone’s board, nor its ghost by its address', async () => {
  const s = await stage(); await s.club(); await s.time(ada); await s.time(tom, 'lake', 1750, 'friends'); const board = async (who = tom) => (await s.core.ok(who, 'astra.board', lake)).times.map((t) => [t.name, t.me, t.seconds, t.scope]);
  assert.deepEqual(await board(), [['Tom', true, 1750, 'friends']]); assert.deepEqual(await board(ada), [['Tom', false, 1750, 'friends'], ['Ada', true, 1800, 'me']]); assert.equal(await s.say(tom, 'astra.ghost', ghost('acc_ada')), 'not_found'); assert.deepEqual([(await s.core.ok(ada, 'astra.ghost', ghost('acc_tom'))).name, (await s.core.ok(ada, 'astra.ghost', ghost('acc_tom'))).seconds], ['Tom', 1750]);
  await s.core.ok(ada, 'astra.time.share', { ...lake, body: { scope: 'friends' } }); assert.equal((await board()).length, 2); assert.equal(await s.say(tom, 'astra.ghost', ghost('acc_ada')), 'ok'); await s.core.ok(ada, 'astra.time.share', { ...lake, body: { scope: 'me' } }); assert.equal((await board()).length, 1); assert.equal(await s.say(tom, 'astra.ghost', ghost('acc_ada')), 'not_found');
  assert.deepEqual(await board(zed), [], 'and a stranger sees nobody’s'); assert.equal(await s.say(zed, 'astra.ghost', ghost('acc_tom')), 'not_found');
});
test('this week’s are those since Monday, where they are', async () => {
  const s = await stage(); await s.club(); await s.time(ada); await s.time(tom, 'lake', 1700, 'friends'); await s.run("UPDATE astra_times SET made = ?1 WHERE account = 'acc_tom'", Date.now() - 8 * 864e5); const n = async (week?: '1') => (await s.core.ok(ada, 'astra.board', { ...lake, query: week ? { week } : {} })).times.map((t) => t.name); assert.deepEqual(await n(), ['Tom', 'Ada']); assert.deepEqual(await n('1'), ['Ada']);
});
test('one that’s removed is gone, and asking again says the same', async () => {
  const s = await stage(); await s.time(ada); for (let i = 0; i < 2; i++) assert.deepEqual(await s.core.ok(ada, 'astra.time.drop', lake), { ok: true }); assert.deepEqual((await s.core.ok(ada, 'astra.home')).times, []); assert.equal(await s.say(ada, 'astra.time.share', { ...lake, body: { scope: 'me' } }), 'not_found');
});
test('someone whose Astra isn’t here any more is on no board', async () => { const s = await stage(); await s.club([[ada, 'owner'], [maya, 'edit']]); await s.time(maya, 'lake', 1700, 'friends'); assert.equal((await s.core.ok(ada, 'astra.board', lake)).times.length, 1); await s.here(maya, 'back'); assert.deepEqual((await s.core.ok(ada, 'astra.board', lake)).times, []); assert.equal(await s.say(ada, 'astra.ghost', ghost('acc_maya')), 'not_found'); });
