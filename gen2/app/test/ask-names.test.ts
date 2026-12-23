// Ask, where two people are called just the same: it asks which, and what's picked is who's meant.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { join } from 'node:path';
import type { Item } from '@inflite/contract';
import { helpersOf } from '../src/screens/ask/hive.ts'; import { propose } from '../src/screens/ask/planner.ts'; import { understand, type Intent } from '../src/screens/ask/read.ts'; import type { Listed, Space } from '../src/screens/ask/records.ts';
import { clock, records } from './ask-world.ts';

const HIVE = join(import.meta.dirname, '../../../today/public/hive/roof'), hive = helpersOf(await import(join(HIVE, 'local-router.js')), await import(join(HIVE, 'local-capabilities.js')));
const member = (account: string, name: string, joined: string) => ({ account, name, role: 'edit' as const, joined }), all = [member('acc_maya', 'Maya Okafor', '2026-01-01T09:00:00.000Z'), member('acc_sam1', 'Sam Lee', '2026-03-04T09:00:00.000Z'), member('acc_sam2', 'Sam Lee', '2026-05-20T09:00:00.000Z')];
const home: Space = { id: 'spc_home', name: 'Home', kind: 'household', role: 'owner', members: all, version: 1, created: '2026-01-01T09:00:00.000Z' }, people: Listed[] = [{ id: 'itm_p1', name: 'Sam Lee', kind: 'person', account: 'acc_sam1' }, { id: 'itm_p2', name: 'Sam Lee', kind: 'person', account: 'acc_sam2' }];
const cards = people.map((p) => ({ id: p.id, type: 'person', title: p.name, space: 'me', owner: 'acc_maya', source: 'inflite', sealed: false, links: [], version: 1, created: '', updated: '', data: { kind: 'person', emails: [`${p.account!.slice(4)}@lee.example`], phones: [], account: p.account } }) as unknown as Item);
const go = (q: string, things: Item[] = cards) => propose(understand(q, clock, { hive }) as Extract<Intent, { kind: 'plan' }>, { ...records({ things }), people: async () => people, spaces: async () => [home] }, { typed: q, facts: [], id: () => 'itm_new1' });

test('two Sam Lees: it asks which by when they joined, and either answer is the one it says', async () => {
  for (const q of ['email Sam to say hello', 'email Sam Lee to say hello']) {
    const p = await go(q); assert.ok('no' in p, q); assert.deepEqual(p.no.choices!.map((c) => c.label), ['Sam Lee, who joined in March', 'Sam Lee, who joined in May']);
    for (const [i, c] of p.no.choices!.entries()) { const then = await go(c.as); assert.ok('plan' in then, `${c.as}: ${JSON.stringify(then)}`); assert.deepEqual(then.plan.steps[0]!.draft!.to, [`sam${i + 1}@lee.example`]); }
  }
  for (const q of ['dinner with Sam on Friday at 7', 'dinner with Sam Lee on Friday at 7']) { const p = await go(q); assert.ok('no' in p, q); for (const [i, c] of p.no.choices!.entries()) { const then = await go(c.as); assert.ok('plan' in then, `${c.as}: ${JSON.stringify(then)}`); const s = then.plan.steps[0]!, item = s.item as Extract<Item, { type: 'event' }>; assert.deepEqual(item.data.people, [`itm_p${i + 1}`]); assert.equal(item.starts, '2026-12-25T19:00:00.000Z'); assert.doesNotMatch(`${item.title} ${s.say}`, /first|second/, c.as); } }
});
test('the word that says which of them is never kept, and a word like it that someone wrote is', async () => {
  const p = await go('Sam Lee (second)’s birthday is 4 May', []); assert.ok('plan' in p); const s = p.plan.steps[0]!; assert.deepEqual([s.say, s.item!.title, (s.item as Extract<Item, { type: 'person' }>).data.account], ['Add Sam Lee to People, with a birthday on 4 May.', 'Sam Lee', 'acc_sam2']);
  const exam = await go('book the piano exam (second) with Sam Lee (first) on Friday at 7'); assert.ok('plan' in exam, JSON.stringify(exam)); assert.match(exam.plan.steps[0]!.item!.title!, /^(?:The )?piano exam \(second\) with Sam Lee$/i);
});
test('what each owes for a bill is said by names that tell them apart', async () => {
  const bill = { id: 'itm_1', type: 'money', title: 'Chimney sweep', space: 'spc_home', owner: 'acc_maya', source: 'inflite', sealed: false, links: [], version: 1, created: '', updated: '', data: { kind: 'bill', amount: -6000, currency: 'GBP', due: '2026-12-20', split: all.map((m) => m.account), shares: [{ id: 'acc_sam1', parts: 2 }] } } as unknown as Item, p = await go('I’ve paid the chimney sweep', [bill]);
  assert.ok('plan' in p); assert.equal(p.plan.steps[0]!.say, 'Chimney sweep, £60, marked as paid on Monday 21 December. Sam Lee, who joined in March, owes you £30 and Sam Lee, who joined in May, owes you £15 for it.');
});
