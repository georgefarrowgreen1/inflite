// What Money tells of, through the one way every notice goes: quiet hours, a ride and the switch are asked there, and one that has waited past its time isn't told late.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { browser, world } from './stand.ts';
const MIN = 60e3, HOUR = 60 * MIN, REACH = { name: 'Ada', owner: null, zone: 'Europe/London', quiet: null as string | null, off: [] as string[], ride: 'all', email: null }, note = (until: string) => ({ id: 'price:RR.L:pct:5:2026-12-21', title: 'Rolls-Royce is up 5.2%', body: '£9.14 at 20:55. You asked to hear about 5% or more.', url: '/money/held/itm_1', until });
async function evening(reach: Partial<typeof REACH>, until: string, riding: string | null = null) {
  const w = await world({ at: '2026-12-21T21:00:00Z', identity: { 'identity.reach': () => ({ ...REACH, ...reach }) } }), b = await browser(), at: string[] = []; w.core['day.riding'] = () => ({ until: riding }); w.core['money.watch'] = () => ({ notes: w.now() < Date.parse(until) ? [note(until)] : [], next: new Date(w.now() + 10 * MIN).toISOString() });
  w.web.answer = () => { at.push(new Date(w.now()).toISOString().slice(0, 16)); return new Response('', { status: 201 }); }; await w.t.ok(w.ada, 'push.on', { body: b.sub }); await w.pass(12 * HOUR); return { w, at };
}
test('in quiet hours a price waits, and once it’s too late it’s dropped and not told in the morning', async () => {
  assert.deepEqual((await evening({ quiet: '20:00-07:00' }, '2026-12-22T03:00:00Z')).at, []); assert.deepEqual((await evening({ quiet: '20:00-23:00' }, '2026-12-22T03:00:00Z')).at, ['2026-12-21T23:00'], 'they end first, and it’s told once'); assert.deepEqual((await evening({}, '2026-12-22T03:00:00Z')).at, ['2026-12-21T21:00']);
});
test('it waits for a ride to end, and with money turned off nobody’s told', async () => {
  const { at } = await evening({}, '2026-12-22T03:00:00Z', '2026-12-21T21:40:00Z'); assert.equal(at.length, 1); assert.ok(at[0]! >= '2026-12-21T21:40' && at[0]! <= '2026-12-21T21:50', at[0]); const off = await evening({ off: ['money'] }, '2026-12-22T03:00:00Z'); assert.deepEqual(off.at, []); assert.equal((await off.w.env.DB.prepare('SELECT count(*) n FROM missed').first<{ n: number }>())!.n, 0, 'nor kept to show: they chose it');
});
test('one that’s waiting when they turn amounts off says none when it comes, and the phone never has them', async () => {
  const w = await world({ at: '2026-12-21T17:00:00Z', identity: { 'identity.reach': () => ({ ...REACH, quiet: '16:00-20:00' }) } }), b = await browser(), came: string[] = [], quiet = ['Your investments today are ready to see', 'Open Money for how the day went.']; let said = ['Your investments are up £39 today', 'Rolls-Royce did most of it.'];
  w.core['money.watch'] = () => ({ notes: [{ ...note('2026-12-22T00:00:00Z'), id: 'price:RR.L:pct:5:2026-12-21' }, { id: 'evening:2026-12-21', title: said[0]!, body: said[1]!, url: '/money/held', until: '2026-12-22T00:00:00Z' }], next: '2026-12-22T16:35:00.000Z' });
  w.web.answer = async (_u, i) => { const n = await b.read(i.body as Uint8Array<ArrayBuffer>); came.push(`${n.title} ${n.body}`); return new Response('', { status: 201 }); }; await w.t.ok(w.ada, 'push.on', { body: b.sub }); await w.pass(MIN); assert.deepEqual(came, []);
  said = quiet; await w.t.ok({ ...w.ada, via: 'system' as const }, 'live.tell', { body: { touched: [{ space: 'acc_ada', kind: 'items' }] } }); await w.pass(4 * HOUR); assert.deepEqual(came, ['2 notifications while it was quiet 2 about money']);
  assert.deepEqual((await w.t.ok(w.ada, 'push.list')).missed.map((m) => m.title).sort(), ['Rolls-Royce is up 5.2%', quiet[0]]); assert.doesNotMatch(JSON.stringify(await w.t.ok(w.ada, 'push.list')), /£39/);
});
