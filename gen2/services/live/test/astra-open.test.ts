// Astra's own door, and whom `MOVES` opens it for: nobody until its owner says so, then the owner alone, then everyone new. What's
// in the older one is core's to look at (services/core/test/astra-new.test.ts), and here it only says what it found.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { Refused, type Actor, type AnswerOf, type Call } from '@inflite/contract';
import { world } from './stand.ts';

type Is = AnswerOf<'astra.new'>;
async function door(MOVES: string | undefined, is: Is | (() => Is) = { astra: 'here', fitness: 'here' }) {
  const w = await world({ core: { 'astra.new': () => ({ ok: true, body: typeof is === 'function' ? is() : is, touched: [{ space: 'acc_ada', kind: 'astra' }] }) } }); w.env.MOVES = MOVES; const made: Partial<Actor> = { gen1: { id: 'g3', cookie: 'c' }, gen1made: true };
  const as = (o: Partial<Actor> = {}): Actor => ({ ...w.actors.acc_ada!, ...made, ...o }); return { ...w, as, open: async (o?: Partial<Actor>) => (await w.t.ok(as(o), 'astra.open')).home, asks: () => w.asked('astra.new').map((c: Call) => c.body as unknown as { open: boolean }) };
}

test('until its owner has opened it, it’s the older one for everybody, and nothing is asked or begun', async () => {
  for (const M of [undefined, '', 'fitness:all', 'diary:all,files:all,photo:all,weather:all,fitness:ask', 'astra', 'astra:none']) for (const role of ['owner', 'member', 'guest'] as const) { const w = await door(M); assert.equal(await w.open({ role }), 'older', `${M} ${role}`); assert.deepEqual(w.asks(), []); }
});
test('while it’s the owner’s to try, it’s theirs alone', async () => { const w = await door('astra:owner'); assert.equal(await w.open(), 'older'); assert.equal(await w.open({ role: 'guest' }), 'older'); assert.deepEqual(w.asks(), []); assert.equal(await w.open({ role: 'owner' }), 'here'); assert.deepEqual(w.asks(), [{ open: true }]); });
test('from ask on it’s everyone’s, a guest too, as core finds them, with what it knows of the account they had', async () => {
  for (const M of ['fitness:ask,astra:ask', 'astra:all']) for (const role of ['member', 'guest'] as const) { const w = await door(M); assert.equal(await w.open({ role }), 'here'); const a = w.asked('astra.new')[0]!.actor!; assert.deepEqual([a.via, a.account, a.gen1made, a.gen1?.id], ['system', 'acc_ada', true, 'g3']); }
  const w = await door('astra:ask', { astra: 'older', fitness: 'older' }); assert.equal(await w.open(), 'older'); const r = await (await door('astra:ask')).t.call((await door('astra:ask')).as(), 'astra.open', {}); assert.ok(r.ok && r.touched?.some((t) => t.kind === 'astra'), 'and their other devices are told');
});
test('it’s only opened from InFlite’s own screens: no app or key of theirs can', async () => { const w = await door('astra:ask'); for (const via of ['token', 'app'] as const) assert.equal((await w.t.call(w.as({ via, scopes: ['rides:read', 'rides:write'] }), 'astra.open', {})).ok, false); assert.deepEqual(w.asks(), []); });
test('core not answering is said as that, and not as an answer', async () => { const w = await door('astra:ask', () => { throw new Refused('busy'); }), r = await w.t.call(w.as(), 'astra.open', {}); assert.ok(!r.ok); });
test('what began here isn’t offered as something to move, and what’s still there is, with nothing in its way once Fitness is here', async () => {
  const FIRST = /move that here first/, looked = async (w: Awaited<ReturnType<typeof door>>) => { w.core['carry.holds'] = () => ({ holds: true }); w.actors.acc_ada = w.as(); await w.t.ok({ ...w.as(), via: 'system' }, 'live.sync'); await w.pass(60e3); return w; }, offered = async (is: Is) => { const w = await looked(await door('astra:ask', is)); return (await w.t.ok(w.as(), 'moves.list')).moves.find((m) => m.id === 'astra'); };
  assert.equal(await offered({ astra: 'here', fitness: 'here' }), undefined); const still = (await offered({ astra: 'older', fitness: 'here' }))!; assert.deepEqual([still.state, still.parts[0]!.note], ['offered', undefined]); assert.match((await offered({ astra: 'older', fitness: 'older' }))!.parts[0]!.note!, FIRST);
  const w = await looked(await door('astra:ask', () => { throw new Refused('busy'); })), m = (await w.t.ok(w.as(), 'moves.list')).moves.find((x) => x.id === 'astra')!; assert.equal(m.parts[0]!.note, undefined, 'and nothing’s said that isn’t known'); assert.ok(w.asks().every((a) => !a.open), 'looking at the list opens nothing');
});
