// The mailbox's move as the one machine runs it, by what they press: `moves.start` and `moves.back`, with mail played here.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, AnswerOf } from '@inflite/contract';
import { DAY, HOUR, MIN } from './older.ts';
import { browser, world } from './stand.ts';

type Crossing = AnswerOf<'mail.crossing'>; type Step = 'copy' | 'switch' | 'again' | 'spare';
/** A mail that goes from one place to the next as it's asked, and says all it was asked for except to be looked at. */
async function crossing(o: Partial<Crossing> = {}, device = true) {
  let slices = 2; const now = { state: 'none', counts: [{ what: 'Conversations', there: 9, here: 9 }], same: true, stuck: [], problem: null, waiting: 0, switched: null, direct: null, old: null, told: false, loud: 0, left: [], ...o } as Crossing, did: string[] = [];
  const next: Record<string, () => void> = { copy: () => { now.state = 'copying'; }, again: () => { if (now.state === 'copied') { now.stuck = []; now.same = true; } }, carry: () => { if (!--slices) now.state = 'copied'; }, switch: () => { now.state = 'on'; }, spare: () => {}, back: () => { now.state = 'going back'; } };
  const w = await world({ mail: { 'mail.cross': (c) => { const { do: what } = c.body as unknown as { do: string }; if (what !== 'look') did.push(what); else if (now.state === 'going back') now.state = 'back'; next[what]?.(); return now; }, 'mail.crossed': (c) => { const b = c.body as unknown as { part: string; way: string }; did.push(`${b.part} ${b.way}`); return { next: null }; } } }); w.env.MOVES = 'mail:owner'; w.actors.acc_ada = { ...w.ada, role: 'owner', gen1: { id: 'g1', cookie: 'c' } } as Actor; const ada = () => w.actors.acc_ada!, older = { inflite: true };
  w.env.GEN1 = { fetch: async (_r: Request | string, i?: RequestInit) => { if (i?.method === 'PATCH') Object.assign(older, (JSON.parse(String(i.body)) as { mail: object }).mail); return Response.json({ mail: { ...older } }); } } as never; const tell = async () => { await w.t.ok(ada(), 'push.on', { body: (await browser()).sub }); }; if (device) await tell();
  const move = async () => { const m = (await w.t.ok(ada(), 'moves.list')).moves.find((x) => x.id === 'mail')!; return [m.state, m.parts[0]!.needs ?? null]; };
  return { w, now, did, older, tell, move, press: async (step?: Step) => { await w.t.ok(ada(), 'moves.start', { params: { id: 'mail' }, body: step ? { step } : {} }); await w.pass(5000); return move(); }, back: async () => { await w.t.ok(ada(), 'moves.back', { params: { id: 'mail' } }); await w.pass(5000); return move(); } };
}
test('a mailbox is copied, switched when they say, and finished with once nothing is told of it the old way', async () => {
  const x = await crossing(); assert.deepEqual(await x.move(), ['offered', null]); assert.deepEqual(await x.press('copy'), ['moving', null]); assert.deepEqual(x.did, ['copy']); await x.w.pass(HOUR); assert.deepEqual([await x.move(), x.did], [['waiting', 'switch'], ['copy', 'carry', 'carry']]);
  await x.w.pass(3 * DAY); assert.deepEqual(await x.move(), ['waiting', 'switch'], 'it’s never switched by itself'); assert.deepEqual(await x.press('switch'), ['moved', 'rule']); await x.w.pass(HOUR); x.now.direct = '2026-12-21T09:00:00.000Z'; x.now.loud = 1; await x.w.pass(2 * HOUR); assert.deepEqual(await x.move(), ['moved', 'quiet']); x.now.loud = 0; x.now.told = true; await x.w.pass(2 * HOUR); assert.deepEqual(await x.move(), ['moved', null]);
  const n = x.w.asked('mail.cross').length; await x.w.pass(3 * DAY); assert.equal(x.w.asked('mail.cross').length, n, 'and nothing more is asked'); assert.deepEqual(x.did, ['copy', 'carry', 'carry', 'switch', 'quiet on']); assert.equal(x.older.inflite, false);
  assert.deepEqual(await x.press('spare'), ['moved', null]); assert.equal(x.did.at(-1), 'spare'); await x.w.pass(DAY); assert.equal(x.did.filter((d) => d === 'spare').length, 1);
});
test('the rule’s been moved: what asks for it goes as soon as they open InFlite, and not with the next hourly look', async () => {
  const x = await crossing(); await x.press('copy'); await x.w.pass(HOUR); assert.deepEqual(await x.press('switch'), ['moved', 'rule']); const open = async () => { await x.w.t.ok({ ...x.w.actors.acc_ada!, via: 'system' }, 'live.sync'); await x.w.pass(MIN); };
  await open(); assert.deepEqual(await x.move(), ['moved', 'rule'], 'it hasn’t been yet'); x.now.direct = '2026-12-21T09:00:00.000Z'; x.now.told = true; await open(); assert.deepEqual(await x.move(), ['moved', null]);
  const n = x.w.asked('mail.cross').length; await open(); assert.equal(x.w.asked('mail.cross').length, n, 'and then opening it asks nothing more');
});
test('and it goes back from wherever it had got to, and may be brought again', async () => {
  for (const presses of [['copy'], ['copy', 'switch']] as Step[][]) { const x = await crossing(); for (const p of presses) { await x.press(p); await x.w.pass(HOUR); } assert.deepEqual(await x.back(), ['returning', null]); assert.equal(x.did.at(-1), 'back'); await x.w.pass(HOUR); assert.deepEqual(await x.move(), ['offered', null]); assert.equal(x.did.filter((d) => d === 'back').length, 1); await x.press('copy'); assert.equal(x.did.at(-1), 'copy'); }
});
test('one that won’t match is stuck, and Try again reaches mail', async () => {
  const x = await crossing({ same: false, stuck: [{ what: 'A photo', why: 'its copy isn’t the same' }] }); await x.press('copy'); await x.w.pass(HOUR); assert.deepEqual(await x.move(), ['stuck', null]); await x.press('again'); await x.w.pass(HOUR); assert.ok(x.did.includes('again')); assert.deepEqual(await x.move(), ['waiting', 'switch']);
});
test('switched before anything here could tell them: the older one goes on telling them, and is made quiet as soon as they have a device', async () => {
  const x = await crossing({}, false); await x.press('copy'); await x.w.pass(HOUR); await x.press('switch'); x.now.direct = '2026-12-21T09:00:00.000Z'; x.now.told = true; await x.w.pass(2 * HOUR); assert.deepEqual([await x.move(), x.older.inflite], [['moved', 'notify'], true]); const n = x.did.length; await x.w.pass(3 * DAY); assert.deepEqual([x.did.length, x.older.inflite], [n, true]);
  await x.tell(); await x.w.pass(5000); assert.deepEqual([await x.move(), x.older.inflite, x.did.slice(n)], [['moved', null], false, ['quiet on']]); await x.w.pass(3 * DAY); assert.equal(x.did.length, n + 1, 'once');
});
