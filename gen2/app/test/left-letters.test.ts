// A message that waited in the older Mail, and is a draft here: it goes once, whichever of them sends it. The older Mail here is its own code (email/public/roof).
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict'; import { join } from 'node:path';
import type { AnswerOf } from '@inflite/contract'; import { CallFailed } from '@inflite/client';
import { SENT, TWIN, back, leaving, look, queued, type Ask } from '../src/left/letters.ts'; import { looks } from '../src/left/find.ts'; import { countOf } from '../src/left/read.ts'; import { names, run, standsIn, type Ways } from '../src/left/send.ts'; import { notesIn, sentThere, type How, type Notes, type Outcome } from '../src/left/state.ts';
import { MAYA, WHO, device, letter, posted, type World } from './left-world.ts';

const ROOF = join(import.meta.dirname, '../../../email/public/roof'), KEY = 'ifl-mq1abc-k2m4p6q8', Q = 'mail:outbox:v1';
interface Its { pending(): { key: string }[]; destroy(): void }
let w: World, notes: Notes, last: How | null, there: string[] | null, here: Map<string, 'draft' | 'going' | 'sent'>, down: string | null, drafts: number; beforeEach(() => { w = device(); notes = notesIn(); last = null; there = []; here = new Map(); down = null; drafts = 0; sentThere.value = {}; });
/** The older Mail's page opened on this device, with a connection, and what it sent. */
async function opens(/** its answers are lost once it's saved a draft */ lost?: (id: string) => void): Promise<string[]> {
  const { createOutbox } = await import(join(ROOF, 'outbox.js')) as { createOutbox(c: object): Its }, { createStore } = await import(join(ROOF, 'store.js')) as { createStore(o: object): object }, sent: string[] = [];
  const o = createOutbox({ store: createStore({ access: 'ok' }), api: { sent: async () => ({ sent: there ?? [] }), saveDraft: async (b: { id: string }) => { if (lost) { lost(b.id); throw new Error('no answer'); } return { id: b.id, revision: 'r1' }; }, sendDraft: async (_: string, key: string) => { sent.push(key); there = [...there ?? [], key]; } }, fw: { session: { user: { id: MAYA } }, toast: () => null } });
  await new Promise((r) => setTimeout(r, 60)); if (!lost) assert.deepEqual(o.pending(), []); o.destroy(); return sent;
}
const ask: Ask = async ({ ids, keys }): Promise<AnswerOf<'mail.left'>> => { if (down) throw new CallFailed(down as 'offline'); return { here: ids.flatMap((id) => here.has(id) ? [{ id, state: here.get(id)! }] : []), there: there && keys.filter((k) => there!.includes(k)) }; };
const no = async () => { throw new Error('not asked for'); }, ways: Ways = { look: async () => ({ account: MAYA, on: true }), send: no, seen: async () => {}, find: async () => null, make: no, file: no, attach: no, draft: async (id) => { drafts++; here.set(id, 'draft'); }, chat: null, fitness: null, goal: null };
const comes = async (all = true) => { await run({ ways, notes, left: (await looks())!, who: WHO, now: () => 1e12, tell: (h) => { last = h; }, all }); return last!; };
const queue = (more: object = {}) => { w.small.setItem('mail:owner', JSON.stringify(MAYA)); w.small.setItem(Q, JSON.stringify({ v: 1, owner: MAYA, value: [{ key: KEY, at: 5, draft: { to: [{ email: 'tom@reyes.example' }], subject: 'Lunch', text: 'On Friday?', ...more } }] })); };
/** Queued there, then opened here: it's a draft. */
const begun = async () => { queue(); await comes(); assert.equal(last!.things![0]!.is, 'draft'); return [...here.keys()][0]!; }, stands = async () => (await notes.get<Outcome>(names(MAYA).of(`message ${KEY}`)))?.is;

test('left alone here, the older Mail sends it when it has its address back; and then its draft here says so, and won’t send it again', async () => {
  const id = await begun(); assert.equal(await look(MAYA, notes, ask), false); assert.deepEqual(sentThere.value, {}); assert.deepEqual(await opens(), [KEY]); assert.equal(w.small.getItem(Q), null);
  assert.equal(await look(MAYA, notes, ask), false); assert.deepEqual(sentThere.value, { [id]: 'sent' }); await assert.rejects(leaving(id, WHO, notes, ask), { code: 'cannot', message: SENT });
  // (and it's known from then on, with no connection too)
  down = 'offline'; sentThere.value = {}; await look(MAYA, notes, ask); assert.deepEqual(sentThere.value, { [id]: 'sent' });
});
test('sent from here, the older Mail lets go of it before it sends anything, and sends what else waited', async () => {
  const id = await begun(), q = JSON.parse(w.small.getItem(Q)!) as { value: object[] }; q.value.push({ key: 'ifl-mq1abc-another1', at: 6, draft: { to: [{ email: 'ada@byron.example' }], subject: 'Tea', text: 'Now?' } }); w.small.setItem(Q, JSON.stringify(q));
  const off = await leaving(id, WHO, notes, ask); assert.ok(off); assert.equal(await queued(MAYA, KEY), 'marked'); here.set(id, 'sent'); assert.equal(await look(MAYA, notes, ask), true); assert.equal(await stands(), 'sent'); assert.deepEqual(await opens(), ['ifl-mq1abc-another1']); assert.deepEqual(await opens(), []);
});
test('sent from here as the older Mail, which keeps it itself: it’s gone from here, and it was sent, not thrown away', async () => {
  const id = await begun(); await leaving(id, WHO, notes, ask); here.delete(id); assert.equal(await look(MAYA, notes, ask), true); assert.equal(await stands(), 'sent');
});
test('the older Mail had saved a draft of it too: whichever of the two is sent, the other isn’t, nor is the one in its queue', async () => {
  const twin = 'g1_d1234567'; queue({ draftId: 'd1234567' }); await comes(); const [id] = [...here.keys()]; await leaving(twin, WHO, notes, ask); assert.equal(await look(MAYA, notes, ask), false, 'the one here is still a draft'); assert.equal(await stands(), 'draft');
  await assert.rejects(leaving(id!, WHO, notes, ask), { code: 'cannot', message: TWIN }); assert.ok(await leaving(twin, WHO, notes, ask), 'asked for again, it’s the same one'); assert.deepEqual(await opens(), []);
  queue({ draftId: 'd1234567' }); await back(twin, WHO, notes); assert.ok(await leaving(id!, WHO, notes, ask)); await assert.rejects(leaving(twin, WHO, notes, ask), { message: TWIN });
});
test('the older Mail had saved one and never heard so: it’s known by the queue’s own name, and only one of the two is sent', async () => {
  let saved = ''; queue(); await opens((id) => { saved = id; }); assert.equal(saved, KEY); assert.doesNotMatch(w.small.getItem(Q)!, /draftId/); await comes(); const [id] = [...here.keys()];
  assert.ok(await leaving(`g1_${saved}`, WHO, notes, ask)); await assert.rejects(leaving(id!, WHO, notes, ask), { code: 'cannot', message: TWIN }); assert.deepEqual(await opens(), []);
});
test('one that didn’t go after all, or was taken back, waits there as it did', async () => {
  const id = await begun(), was = JSON.parse(w.small.getItem(Q)!) as object; await (await leaving(id, WHO, notes, ask))!(); assert.deepEqual(JSON.parse(w.small.getItem(Q)!), was); await leaving(id, WHO, notes, ask); await back(id, WHO, notes); assert.deepEqual(JSON.parse(w.small.getItem(Q)!), was); assert.deepEqual(await opens(), [KEY]);
});
test('sent, or thrown away, from another device: it’s marked on this one the next time it’s looked at', async () => {
  for (const state of ['sent', 'gone', 'going'] as const) { w = device(); notes = notesIn(); there = []; here = new Map(); const id = await begun(); if (state === 'gone') here.delete(id); else here.set(id, state); assert.equal(await look(MAYA, notes, ask), state !== 'going'); assert.equal(await stands(), state === 'going' ? 'draft' : state === 'gone' ? 'left' : 'sent'); assert.deepEqual(await opens(), [], state); }
});
test('marked, it isn’t counted as waiting or made a draft again, whatever else is forgotten', async () => {
  const id = await begun(); await leaving(id, WHO, notes, ask); const left = (await looks())!; assert.equal(await countOf(left, standsIn(notesIn('none')), null), 0); await notes.drop(MAYA); await notes.drop('done'); assert.equal(drafts, 1); const h = await comes(); assert.equal(drafts, 1); assert.deepEqual([h.found, h.sent, h.things![0]!.is, h.things![0]!.title], [1, 1, 'sent', 'Lunch']);
});
test('when nobody can say whether it went there: it may have, and with no connection it waits', async () => {
  const id = await begun(); w.small.removeItem(Q); there = null; await look(MAYA, notes, ask); assert.deepEqual(sentThere.value, { [id]: 'maybe' }); assert.ok(await leaving(id, WHO, notes, ask), 'they’ve been told, and pressed Send');
  for (const code of ['offline', 'source_down']) { down = code; await assert.rejects(leaving(id, WHO, notes, ask), { code }); }
  // (still in its queue, it hasn't gone from there)
  queue(); down = 'source_down'; assert.ok(await leaving(id, WHO, notes, ask)); assert.equal(await queued(MAYA, KEY), 'marked');
});
test('a message that was never the older Mail’s is nobody’s business but this one’s, nor is one that was only half written there', async () => {
  assert.equal(await leaving('msg_other', WHO, notes, no), null); await begun(); assert.equal(await leaving('msg_other', WHO, notes, no), null);
  w.small.setItem(Q, 'null'); w.small.setItem('mail:unsent:v1', JSON.stringify({ v: 1, owner: MAYA, value: { subject: 'Half', to: [], text: 'x', at: 8 } })); await comes(); assert.equal(drafts, 2); assert.equal(await leaving([...here.keys()][1]!, WHO, notes, no), null);
});
test('the Mail that had an address of its own drops one that’s marked as too old to send, and it’s all there if the mark comes off', async () => {
  await posted(w, letter('a1b2c3d4', MAYA)); const at = (await comes()).things![0]!.at, [id] = [...here.keys()], row = () => [...w.idb.bases.get('mail-outbox')!.stores.get('outbox')!.rows.values()][0]!.value as { at: number; went?: number }, was = structuredClone(row());
  await leaving(id!, WHO, notes, ask); assert.equal(row().at, 0); assert.ok(Date.now() - row().at > 14 * 864e5); await notes.set(names(MAYA).done, undefined); assert.equal((await comes()).things![0]!.at, at); await back(id!, WHO, notes); assert.deepEqual(row(), was);
});
