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
/** The evening's, with amounts, waiting for quiet hours to end with a price alert; then what core says once they've changed their mind; and what comes, and what's kept to show. */
async function waited(then: object) {
  const w = await world({ at: '2026-12-21T17:00:00Z', identity: { 'identity.reach': () => ({ ...REACH, quiet: '16:00-20:00' }) } }), b = await browser(), came: string[] = [], price = { ...note('2026-12-22T00:00:00Z'), id: 'price:RR.L:pct:5:2026-12-21' }, sum = { id: 'evening:2026-12-21', title: 'Your investments are up £39 today', body: 'Rolls-Royce did most of it.', url: '/money/held', until: '2026-12-22T00:00:00Z' };
  let says: object = { notes: [price, sum] }; w.core['money.watch'] = () => ({ next: '2026-12-22T16:35:00.000Z', ...says }); w.web.answer = async (_u, i) => { const n = await b.read(i.body as Uint8Array<ArrayBuffer>); came.push(`${n.title} ${n.body}`); return new Response('', { status: 201 }); };
  await w.t.ok(w.ada, 'push.on', { body: b.sub }); await w.pass(MIN); assert.deepEqual(came, []); says = then; await w.t.ok({ ...w.ada, via: 'system' as const }, 'live.tell', { body: { touched: [{ space: 'acc_ada', kind: 'items' }] } }); await w.pass(4 * HOUR);
  return { came, kept: (await w.t.ok(w.ada, 'push.list')).missed.map((m) => `${m.title} ${m.body}`).sort() };
}
const ROLLS = 'Rolls-Royce is up 5.2% £9.14 at 20:55. You asked to hear about 5% or more.', PLAIN = { title: 'Your investments today are ready to see', body: 'Open Money for how the day went.' };
test('one that’s waiting when they turn amounts off says none when it comes, though there’s no price just then to make another of', async () => assert.deepEqual(await waited({ notes: [], evening: PLAIN }), { came: ['2 notifications while it was quiet 2 about money'], kept: [ROLLS, `${PLAIN.title} ${PLAIN.body}`] }));
test('one that’s waiting when they ask not to be told of an evening doesn’t come', async () => assert.deepEqual(await waited({ notes: [], evening: null }), { came: [ROLLS], kept: [ROLLS] }));
test('and with nothing changed it says what it did', async () => assert.deepEqual((await waited({ notes: [] })).kept, [ROLLS, 'Your investments are up £39 today Rolls-Royce did most of it.']));
