// Telling a mailbox what's been done here, when it goes wrong in a way nobody meant, there's more than one go can take, or
// it's asked for several times at once.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { SignedOut, TryLater, connector, fields, type Api, type Mark } from '@inflite/contract';
import { tellMailbox } from '../src/mail-out.ts'; import { world } from './stand.ts';
async function telling(marks: () => (Mark & { n: number })[], mark: (c: Mark[]) => Promise<{ done: { uid: string }[] }>) {
  const told: { done: unknown[]; failed?: string }[] = [], w = await world({ mail: { 'mail.marks': () => ({ mirror: true, marks: marks() }), 'mail.marked': (c) => { told.push(c.body as never); return { ok: true }; } } });
  const c = connector({ id: 'step', name: 'Post', kind: 'mail', gives: 'Mail', hosts: [], reads: ['message'], signIn: fields({ id: 'email', label: 'Address', type: 'email' }), who: async () => 'ada@post.example', pull: async () => ({ items: [], cursor: null }), mark: ({ changes }) => mark(changes) });
  return { told, go: (last: boolean) => tellMailbox(w.env, 'acc_ada', c, {} as Api, last) };
}
test('a fault in what the mailbox sent is still a fault, but at the last mail is told, so that it’s asked less often', async () => {
  const one = () => [{ uid: 'a', seen: true, n: 1 }], x = await telling(one, async () => { throw new TypeError('odd'); }); await assert.rejects(x.go(false), TypeError); assert.deepEqual(x.told, []); await assert.rejects(x.go(true), TypeError); assert.deepEqual(x.told, [{ done: [], failed: 'Post sent something InFlite couldn’t read.' }]);
  const out = await telling(one, async () => { throw new SignedOut(); }); await assert.rejects(out.go(true), SignedOut); assert.deepEqual(out.told, [], 'signed out, it only waits');
});
test('more than one go can take: the rest is asked for soon, not in an hour', async () => {
  let n = 0; const x = await telling(() => [{ uid: `u${n}`, seen: true, n: ++n }], async (c) => ({ done: c })); await assert.rejects(x.go(false), (e: unknown) => e instanceof TryLater); assert.equal(x.told.length, 20);
});
test('several put away one after another ask at once: it’s told by one at a time, and once more for all that came meanwhile', async () => {
  const wants = new Map([['a', 1]]); let at = 0, most = 0, runs = 0; const x = await telling(() => [...wants].map(([uid, n]) => ({ uid, box: 'archive', n })), async (c) => { runs++; most = Math.max(most, ++at); await new Promise((f) => setTimeout(f, 5)); at--; if (runs === 1) { wants.set('b', 2); throw new TryLater(60); } wants.clear(); return { done: c }; });
  const all = await Promise.allSettled([x.go(false), x.go(false), x.go(false)]); assert.deepEqual([most, runs, all.map((r) => r.status)], [1, 2, ['rejected', 'fulfilled', 'fulfilled']]); assert.deepEqual(x.told.map((t) => t.done.length), [2]);
  wants.set('c', 3); await x.go(false); assert.equal(runs, 3, 'and it can be asked again');
});
