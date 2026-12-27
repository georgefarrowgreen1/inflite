// What an assistant has done, a visit at a time, and putting a whole visit back.
import test from 'node:test'; import assert from 'node:assert/strict';
import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../../services/core/src/handlers.ts'; import { envWith, maya } from '../../services/core/test/scene.ts';
import { undoVisit, visits } from '../src/parts/visits.ts';

const at = (time: string, day = '2027-01-04') => ({ at: `${day}T${time}:00.000Z` }), times = (all: { at: string }[][]) => all.map((v) => v.map((x) => x.at.slice(11, 16)));
test('a visit goes on until there’s been nothing for fifteen minutes, or it’s another day', () => {
  assert.deepEqual(times(visits([at('14:37'), at('14:21'), at('14:06'), at('14:02')])), [['14:37'], ['14:21', '14:06', '14:02']]); assert.deepEqual(times(visits([at('14:02'), at('14:37'), at('14:06'), at('14:21')])), [['14:37'], ['14:21', '14:06', '14:02']], 'however they come');
  assert.deepEqual(visits([]), []); assert.deepEqual(visits([at('00:05', '2027-01-05'), at('23:55')]).length, 2, 'midnight is another day'); const summer = [at('23:05', '2027-07-01'), at('22:55', '2027-07-01')]; assert.equal(visits(summer).length, 1); assert.equal(visits(summer, 'Europe/London').length, 2, 'by the clock where they are');
});
test('undoing all three where one has changed since undoes two, the last first, and names the third', async () => {
  const core = tester('core', handlers, envWith()), claude = { ...maya, via: 'app', access: 'app_claude', app: 'Claude', scopes: ['items:read', 'plans:write'], fresh: false } as typeof maya, did: { at: string; titles: string[]; undo?: string }[] = [], ids: string[] = [];
  for (const [i, title] of ['Milk', 'Tea', 'Bread'].entries()) { const { plan } = await core.ok(claude, 'plans.make', { body: { title: 'x', steps: [{ id: '1', do: 'create', say: 'x', item: { type: 'task', title, data: {} } }] } }), done = await core.ok(maya, 'plans.approve', { params: { id: plan.id }, body: {} }); did.unshift({ at: `2027-01-04T14:0${i}:00.000Z`, titles: [plan.title], undo: plan.id }, { at: `2027-01-04T14:0${i}:00.000Z`, titles: ['Something it read'] }); ids.push(done.plan.results[0]!.item!); }
  await core.ok(maya, 'items.change', { params: { id: ids[1]! }, body: { version: 1, title: 'Green tea' } }); const asked: string[] = [], r = await undoVisit(visits(did)[0]!, async (id) => { asked.push(id); return (await core.ok(maya, 'plans.undo', { params: { id } })).plan; });
  assert.deepEqual(asked, did.flatMap((d) => d.undo ?? []), 'the last first'); assert.equal(r.done, 2); assert.equal(r.not.length, 1); assert.match(r.not[0]!, /“Tea”/); assert.deepEqual((await core.ok(maya, 'items.list', {})).items.map((i) => i.title), ['Green tea']);
});
test('one that’s there twice is put back once', async () => {
  const asked: string[] = []; assert.deepEqual(await undoVisit([{ titles: ['Add “Tea”'], undo: 'pln_1' }, { titles: ['Add “Tea”'], undo: 'pln_1' }], async (id) => { asked.push(id); if (asked.length > 1) throw new Error('already'); return { state: 'undone' }; }), { done: 1, not: [] }); assert.deepEqual(asked, ['pln_1']);
});
test('a change that’s put back only in part is named too', async () => {
  const r = await undoVisit([{ titles: ['Add “Milk” and 1 other thing'], undo: 'pln_1' }, { titles: ['Add “Tea”'], undo: 'pln_2' }], async (id) => ({ state: id === 'pln_1' ? 'part-done' as const : 'undone' as const })); assert.deepEqual(r, { done: 1, not: ['Add “Milk” and 1 other thing'] });
});
