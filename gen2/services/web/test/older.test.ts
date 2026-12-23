// Every ten minutes the front door asks what's still only in the first generation, and live keeps the answer for the tools.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { RouteName } from '@inflite/contract';
import { OWN, stage } from './fake.ts'; import type { Older } from '../src/older.ts'; import type { World } from '../src/env.ts';
const { keepOlder } = await import('../src/older.ts'), { world } = await import('../src/router.ts'), job = (await import('../src/index.ts')).default;

/** Runs the job, and gives what was asked for and what was written down. */
async function ran(s: ReturnType<typeof stage>) {
  const wrote: string[] = [], was = console.error; console.error = (x: string) => { wrote.push(x); };
  try { await job.scheduled!({ cron: '*/10 * * * *', scheduledTime: 0, noRetry() {} } as ScheduledController, s.env, { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext); } finally { console.error = was; } return { asked: s.names(), wrote };
}
/** It asked: live was given an answer, or there wasn't one, which is said. */
const looked = (x: { asked: RouteName[]; wrote: string[] }) => x.asked.includes('older.keep') || x.wrote.some((l) => /"older"/.test(l));

test('live is given every part, as it was said', async () => {
  const s = stage(), parts: Older = [{ part: 'files', n: 2, chose: 1, say: 'Files: 2.' }, { part: 'mail', n: 0, chose: 0, say: 'Mail: 0.' }]; await keepOlder(world(s.env, { waitUntil() {} }, OWN, null) as World, async () => parts);
  assert.deepEqual(s.asked.map((a) => [a.service, a.name, a.call.body]), [['live', 'older.keep', { parts }]]);
});
test('an answer nobody had isn’t kept', async () => { const s = stage(); await assert.rejects(keepOlder(world(s.env, { waitUntil() {} }, OWN, null), async () => { throw new Error('no'); })); assert.deepEqual(s.names(), []); });
test('every ten minutes, both are done, and one that can’t be doesn’t stop the other', async () => {
  const x = await ran(stage()); assert.ok(x.asked.includes('identity.due')); assert.ok(looked(x));
  const s = stage(); s.answers['identity.due'] = () => { throw new Error('down'); }; const y = await ran(s); assert.ok(y.wrote.some((l) => /"due"/.test(l))); assert.ok(looked(y));
  const t = stage(); t.answers['older.keep'] = () => { throw new Error('down'); }; const z = await ran(t); assert.ok(z.asked.includes('identity.due')); assert.ok(looked(z));
});
