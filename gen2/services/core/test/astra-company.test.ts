// Who rides with whom, asked everywhere it matters: someone who has left, stopped being a friend or been blocked is gone from all of it, both ways.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { Actor } from '@inflite/contract';
import { ada, maya, soon, stage, tom, zed } from './astra-scene.ts';

type S = Awaited<ReturnType<typeof stage>>;
/** Whether each of the two is in the other's company, on the other's board, there to ride against, may be asked along, and is named in a race they're both in. */
async function between(s: S, a: Actor, b: Actor, race: string) {
  const one = async (x: Actor, y: Actor) => { const row = (await s.see(x, race)).rows.filter((r) => !r.me); return [(await s.company(x)).with.includes(y.account), (await s.core.ok(x, 'astra.board', { params: { course: 'lake' } })).times.some((t) => t.account === y.account), await s.say(x, 'astra.ghost', { params: { course: 'lake', account: y.account } }) === 'ok', await s.say(x, 'astra.event.make', { body: { title: 'x', kind: 'race', course: 'lake', starts: soon(), people: [y.account] } }) === 'ok', row.some((r) => r.name === y.name || r.account === y.account), (await s.company(x, race)).race!.entries.some((r) => r.name === y.name)]; };
  const [x, y] = [await one(a, b), await one(b, a)]; assert.deepEqual(x, y, 'the same from both sides'); assert.equal(new Set(x).size, 1, JSON.stringify(x)); return x[0]!;
}
async function pair(how: (s: S) => Promise<unknown>) { const s = await stage(); await how(s); for (const [who, secs] of [[ada, 1800], [tom, 1700]] as const) await s.time(who, 'lake', secs, 'friends'); const race = await s.make(ada, { people: ['acc_tom'] }); assert.equal((await s.enter(tom, race)).ok, true); return { s, race, are: () => between(s, ada, tom, race) }; }

test('those who share a space or are friends in Chat, and nobody else', async () => {
  const s = await stage(); assert.deepEqual((await s.company(ada)).with, []); await s.club([[ada, 'owner'], [tom, 'view']]); await s.tie(ada, maya, 'met'); assert.deepEqual((await s.company(ada)).with.sort(), ['acc_maya', 'acc_tom']); assert.deepEqual((await s.company(tom)).with, ['acc_ada']); assert.equal((await s.company(ada)).name, 'Ada'); assert.deepEqual((await s.company(zed)).with, []);
  await s.here(tom, 'checked'); assert.deepEqual((await s.company(ada)).with, ['acc_maya'], 'his isn’t here yet'); assert.equal(await s.say(ada, 'astra.event.make', { body: { title: 'x', kind: 'race', course: 'lake', starts: soon(), people: ['acc_tom'] } }), 'cannot');
});
test('someone who leaves the space is gone, both ways', async () => { const { s, are } = await pair((x) => x.club()); assert.equal(await are(), true); await s.core.ok(tom, 'spaces.leave', { params: { id: 'spc_club', account: 'acc_tom' } }); assert.equal(await are(), false); });
test('and Astra hears of it there and then, though nothing was arranged there: from whoever leaves, is taken out, or was in a space that closes', async () => {
  const s = await stage(), heard = async (who: Actor, n: 'spaces.leave' | 'spaces.remove', params: object) => { const r = await s.core.call(who, n, { params } as never); assert.ok(r.ok); return r.touched!.filter((t) => t.kind === 'astra').map((t) => t.space).sort(); }; await s.club([[ada, 'owner'], [tom, 'edit'], [maya, 'view'], [zed, 'view']]);
  assert.deepEqual(await heard(tom, 'spaces.leave', { id: 'spc_club', account: 'acc_tom' }), ['acc_tom']); assert.deepEqual(await heard(ada, 'spaces.leave', { id: 'spc_club', account: 'acc_maya' }), ['acc_maya']); assert.deepEqual(await heard(ada, 'spaces.remove', { id: 'spc_club' }), ['acc_ada', 'acc_zed']);
});
test('so is someone who stops being a friend', async () => { const { s, are } = await pair((x) => x.tie(ada, tom, 'met')); assert.equal(await are(), true); await s.tie(tom, ada, 'parted'); assert.equal(await are(), false); await s.tie(ada, tom, 'met'); assert.equal(await are(), true); });
for (const [by, of] of [[ada, tom], [tom, ada]] as const) test(`so is someone who’s blocked, by ${by.name}, whatever they share, and lifting it brings back only what’s still so`, async () => {
  const { s, are } = await pair(async (x) => { await x.club(); await x.club([[tom, 'owner'], [ada, 'edit']], 'spc_other'); await x.tie(ada, tom, 'met'); }); await s.tie(by, of, 'blocked'); assert.equal(await are(), false); await s.tie(by, of, 'parted'); assert.equal(await are(), true, 'they share a space still'); await s.run('DELETE FROM members'); assert.equal(await are(), false, 'and they aren’t friends again until they are'); await s.tie(ada, tom, 'met'); assert.equal(await are(), true);
});
test('a block made before Astra came counts from the first day', async () => { const s = await stage(); await s.run("DELETE FROM crossings"); await s.tie(ada, tom, 'blocked'); await s.club(); for (const a of [ada, tom]) await s.here(a); assert.deepEqual([(await s.company(ada)).with, (await s.company(tom)).with], [[], []]); });
test('a tie only one side has heard of yet isn’t one', async () => { const s = await stage(); await s.run("INSERT INTO ties (account, other, friends, blocked, at) VALUES ('acc_ada', 'acc_tom', 1, 0, 1)"); assert.deepEqual([(await s.company(ada)).with, (await s.company(tom)).with], [[], []]); });
test('a race: its riders as live needs them, whoever’s only watching, and nothing for someone outside it or once it’s over', async () => {
  const s = await stage(); await s.club([[ada, 'owner'], [tom, 'edit'], [maya, 'view']]); const id = await s.make(ada, { space: 'spc_club', kind: 'relay' }); await s.enter(tom, id, 2); /* (what's said from before he joined isn't taken, so it's never a fixed day) */ const stamp = soon(0); await s.progress(id, [{ account: 'acc_tom', metres: 400, stamp }]); const { race } = await s.company(tom, id);
  assert.deepEqual([race!.id, race!.kind, race!.course, race!.team, 'series' in race!], [id, 'relay', 'lake', 2, false]); assert.deepEqual(race!.entries.map((e) => [e.account, e.name, e.team, e.metres, e.stamp, e.finish]), [['acc_ada', 'Ada', 1, 0, null, null], ['acc_tom', 'Tom', 2, 400, stamp, null]]);
  assert.equal((await s.company(maya, id)).race!.team, 0); await assert.rejects(s.company(zed, id), /not_found/); await assert.rejects(s.company(ada, 'ast_none'), /not_found/); await s.run('UPDATE astra_events SET starts = ?1', Date.now() - 13 * 36e5); await assert.rejects(s.company(ada, id), /not_found/);
  // (blocked, they're still in the race as live scores it, and neither is told who the other is)
  await s.run('UPDATE astra_events SET starts = ?1', Date.now()); await s.tie(ada, tom, 'blocked'); const mine = await s.company(tom, id); assert.deepEqual(mine.with, ['acc_maya']); assert.deepEqual(mine.race!.entries.map((e) => e.name), ['Another rider', 'Tom']);
});
