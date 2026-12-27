// What identity has to say at a time of its own: to people's devices with the answer, and to their addresses after it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Call } from '@inflite/contract'; import { stage } from './fake.ts';
const job = (await import('../src/index.ts')).default;
test('a letter that came with the ten minutes’ notices is sent, and one that can’t be stops nothing', async () => {
  const letters = ['maya@home.example', 'tom@home.example'].map((to) => ({ to, kind: 'back-made', values: { key: 'yes', stop: 'bk_abcd1234.stopstop', ready: '2026-06-12T13:02:00.000Z', zone: 'Europe/London', held: 'yes' } })), s = stage(); s.answers['identity.due'] = () => ({ told: 0, letters });
  s.answers['mail.notice'] = (c: Call) => { if ((c.body as unknown as { to: string }).to.startsWith('maya')) throw new Error('down'); return { ok: true }; }; const waits: Promise<unknown>[] = [], was = console.error; console.error = () => {};
  try { await job.scheduled!({ cron: '*/10 * * * *', scheduledTime: 0, noRetry() {} } as ScheduledController, s.env, { waitUntil(p: Promise<unknown>) { waits.push(p); }, passThroughOnException() {}, props: {} } as unknown as ExecutionContext); await Promise.all(waits); } finally { console.error = was; }
  assert.deepEqual(s.asked.filter((a) => a.name === 'mail.notice').map((a) => a.call.body), letters);
});
