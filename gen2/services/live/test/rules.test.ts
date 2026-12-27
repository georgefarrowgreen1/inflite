// The older InFlite's rule that moves rides, off since theirs came here: on again for someone who's leaving, and off if they stay.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { Refused } from '@inflite/contract';
import { DAY, HOUR, MIN, moving } from './older.ts';

/** A diary that lives here, for someone with nothing else that went quiet there: no device, so its reminders still ring. */
const settledIn = async () => {
  const x = await moving({ device: false }); await x.start({ quiet: true }); await x.pass(2000); const them = x.w.actors.acc_ada!, sys = { ...them, via: 'system' as const }; assert.deepEqual(x.rules, ['here']); assert.equal(x.old.asked('hush').length, 0);
  return { ...x, sys, async leaves() { x.w.actors.acc_ada = null; await x.w.t.ok(sys, 'live.end', { body: { keep: them.access } }); }, async stays() { x.w.actors.acc_ada = them; await x.visit(); } };
};
test('someone who asks to leave has their rides moved by the older InFlite again; and if they stay, by this one', async () => {
  const x = await settledIn(); await x.leaves(); await x.pass(1000); assert.deepEqual(x.rules, ['here', 'back']); await x.pass(DAY); assert.equal(x.rules.length, 2); await x.stays(); await x.pass(MIN); assert.deepEqual(x.rules, ['here', 'back', 'here']); await x.visit(); assert.equal(x.rules.length, 3); assert.deepEqual(x.said, []);
});
test('not answered, it’s asked again, whichever way it was going', async () => {
  const x = await settledIn(), real = x.w.core['rules.move']!; let no = 2; x.w.core['rules.move'] = (c) => { if (no-- > 0) throw new Refused('source_down'); return real(c); };
  await x.leaves(); await x.pass(1000); assert.deepEqual(x.rules, ['here']); await x.pass(10 * MIN); assert.deepEqual(x.rules, ['here', 'back']); no = 1; await x.stays(); assert.equal(x.rules.length, 2); await x.pass(HOUR); await x.visit(); assert.deepEqual(x.rules, ['here', 'back', 'here']);
  for (let n = 1; n <= 6; n++) { const y = await settledIn(); y.stopAt(n); await y.leaves().catch(() => y.leaves()); await y.pass(1000); y.w.object('acc_ada').wake(); await y.pass(10 * MIN); assert.equal(y.rules.at(-1), 'back', `stopped at ${n}`); }
});
test('deleted at once: it’s given back first; and it was already, for someone who had gone back', async () => {
  const x = await settledIn(); await x.w.t.ok(x.sys, 'live.remove'); assert.deepEqual(x.rules, ['here', 'back']); const y = await settledIn(); await y.back(); await y.pass(1000); assert.deepEqual(y.rules, ['here', 'back']); await y.w.t.ok(y.sys, 'live.remove'); assert.equal(y.rules.length, 2);
});
