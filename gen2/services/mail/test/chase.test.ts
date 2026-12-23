// "Tell me if nobody answers": said once, at its time, to whoever asked for it, and never once somebody has.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eml, world, type World } from './fakes.ts';
import { DAY, HOUR, MIN, type Env } from '../src/env.ts';
import { tick } from '../src/timer.ts';

const T = Date.now(), at = (t: number) => new Date(t).toISOString(), OWN = 'ada@me.inflite.ai';
const start = async (o: Partial<Env> = {}) => { const w = world(o); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); return w; };
const rows = async (w: World, sql: string, ...v: unknown[]) => (await w.env.DB.prepare(sql).bind(...v).all<Record<string, unknown>>()).results, run = (w: World, sql: string, ...v: unknown[]) => w.env.DB.prepare(sql).bind(...v).run();
const post = (w: World, body: object = {}) => w.t.ok(w.ada, 'mail.send', { body: { to: ['priya@shah.example'], subject: 'Quote for the bathroom', text: 'How much?', chase: at(T + 2 * DAY), ...body } });
/** Sent, and gone. `out`: its id where it went, which an answer names. */
const sent = async (w: World, body: object = {}) => { const { id } = await post(w, body); await tick(w.env, Date.now() + 31_000); w.jobs.length = 0; return { id, out: `<out-${w.sent.length}@me.inflite.ai>`, thread: (await rows(w, 'SELECT thread FROM messages WHERE id = ?1', id))[0]!.thread as string }; };
const thread = async (w: World, id: string) => (await rows(w, 'SELECT box, chase, chasing, quiet, woke, later FROM threads WHERE id = ?1', id))[0]!, told = (w: World) => w.jobs.flatMap((j) => j.do === 'found' ? j.tell ?? [] : []);
const answer = (w: World, out: string, h: Record<string, string | null> = {}, now = Date.now()) => w.deliver(eml({ From: 'Priya Shah <priya@shah.example>', 'In-Reply-To': out, Subject: 'Re: Quote for the bathroom', ...h }), OWN, 'priya@shah.example', now);
const change = (w: World, id: string, body: object, a = w.ada) => w.t.call(a, 'mail.change', { params: { id }, body });

test('nobody answers: it’s said once, at its time, and the conversation is back in the inbox', async () => {
  const w = await start(), { id, thread: t } = await sent(w); assert.deepEqual(await thread(w, t), { box: 'sent', chase: T + 2 * DAY, chasing: id, quiet: null, woke: null, later: null });
  await tick(w.env, T + 2 * DAY - MIN); assert.deepEqual(told(w), []); const now = T + 2 * DAY + 1000; await tick(w.env, now);
  assert.deepEqual(told(w), [{ account: 'acc_ada', title: 'No answer yet from priya@shah.example', body: 'Quote for the bathroom', url: `/people/mail/${t}`, tag: t, kind: 'reminder' }]); assert.ok(w.jobs.some((j) => j.do === 'found' && j.touched?.[0]?.kind === 'mail'));
  assert.deepEqual(await thread(w, t), { box: 'inbox', chase: null, chasing: id, quiet: now, woke: now, later: null }); assert.equal((await w.t.ok(w.ada, 'mail.list', { query: {} })).threads[0]!.id, t); await tick(w.env, now + MIN); await tick(w.env, now + DAY); assert.equal(told(w).length, 1);
});
test('it says who by the name they write under, and how many others there were', async () => {
  const w = await start(); await w.deliver(eml({ From: 'Priya Shah <priya@shah.example>', Subject: 'Hello' }), OWN); await sent(w, { cc: ['tom@reed.example'], bcc: ['kit@lane.example'] }); await tick(w.env, T + 3 * DAY); assert.equal(told(w)[0]!.title, 'No answer yet from Priya Shah and 2 others');
  const u = await start(); await u.deliver(eml({ From: 'Your bank <priya@shah.example>', 'Authentication-Results': 'mx.cloudflare.net; dmarc=fail header.from=shah.example policy.dmarc=none' }), OWN); await sent(u); await tick(u.env, T + 3 * DAY); assert.equal(told(u)[0]!.title, 'No answer yet from priya@shah.example', 'never a name that someone else gave them');
  const v = await start(); await sent(v, { cc: ['tom@reed.example'], subject: '' }); await tick(v.env, T + 3 * DAY); assert.deepEqual([told(v)[0]!.title, told(v)[0]!.body], ['No answer yet from priya@shah.example and 1 other', '(No subject)']);
});
test('an answer first: it’s never said', async () => { const w = await start(), s = await sent(w); await answer(w, s.out); const t = await thread(w, s.thread); assert.deepEqual([t.box, t.chase, t.chasing, t.quiet], ['inbox', null, null, null]); w.jobs.length = 0; await tick(w.env, T + 3 * DAY); assert.deepEqual(told(w), []); });
test('an answer after it’s been said takes that off', async () => { const w = await start(), s = await sent(w); await tick(w.env, T + 3 * DAY); assert.ok((await thread(w, s.thread)).quiet); await answer(w, s.out, {}, T + 3 * DAY + HOUR); const t = await thread(w, s.thread); assert.deepEqual([t.quiet, t.chasing], [null, null]); });
test('an out-of-office isn’t an answer, however it says it’s one', async () => {
  for (const h of [{ 'Auto-Submitted': 'auto-replied' }, { 'auto-submitted': 'Auto-Generated; x=1' }, { Precedence: 'auto_reply' }, { 'X-Autoreply': 'yes' }, { 'Content-Type': 'multipart/report; report-type=delivery-status; boundary=b' }] as Record<string, string>[]) { const w = await start(), s = await sent(w); await answer(w, s.out, { ...h, body: 'I’m away until the 4th.' }); assert.equal((await thread(w, s.thread)).chase, T + 2 * DAY, JSON.stringify(h)); w.jobs.length = 0; await tick(w.env, T + 3 * DAY); assert.equal(told(w).length, 1); }
  const w = await start(), s = await sent(w); await answer(w, s.out, { 'Auto-Submitted': 'no' }); assert.equal((await thread(w, s.thread)).chase, null, 'one that says a person wrote it is one');
});
test('your own second message doesn’t count as one either, and moves nothing', async () => {
  const w = await start(), s = await sent(w); await sent(w, { reply: s.id, chase: undefined, text: 'Any news?' }); assert.deepEqual([(await thread(w, s.thread)).chase, (await thread(w, s.thread)).chasing], [T + 2 * DAY, s.id]); await w.deliver(eml({ From: OWN, 'In-Reply-To': s.out, Subject: 'Re: Quote for the bathroom' }), OWN); assert.equal((await thread(w, s.thread)).chase, T + 2 * DAY, 'nor does a copy to yourself');
  const again = await sent(w, { reply: s.id, chase: at(T + 5 * DAY) }); assert.deepEqual([(await thread(w, s.thread)).chase, (await thread(w, s.thread)).chasing], [T + 5 * DAY, again.id], 'one that asks for itself does');
  await tick(w.env, T + 6 * DAY); assert.ok((await thread(w, s.thread)).quiet); const third = await sent(w, { reply: s.id, chase: at(T + 9 * DAY) }); assert.deepEqual([(await thread(w, s.thread)).quiet, (await thread(w, s.thread)).chasing], [null, third.id], 'and what was said of the last one is over');
});
test('something older, read in later from a connected mailbox, isn’t an answer; one that names it is, whatever its clock says', async () => {
  const w = await start(); await w.t.ok({ ...w.ada, via: 'connector' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@post.example', state: 'on' } }); const old = { From: 'Priya Shah <priya@shah.example>', Date: new Date(T - 2 * DAY).toUTCString() };
  const s = await sent(w); await run(w, "UPDATE messages SET refs = '<a@shah.example>' WHERE id = ?1", s.id); await run(w, "INSERT INTO messages (account, id, thread, mailbox, state, message_id, from_address, people, subject, at) VALUES ('acc_ada', 'msg_older001', ?1, 'con_1', 'received', 'a@shah.example', 'priya@shah.example', ' priya@shah.example ', 'Quote for the bathroom', ?2)", s.thread, T - 3 * DAY);
  await w.ingest(w.ada, eml({ ...old, Subject: 'Re: Quote for the bathroom', 'In-Reply-To': '<a@shah.example>' }), 'con_1', '1'); assert.equal((await rows(w, "SELECT 1 FROM messages WHERE thread = ?1 AND state = 'received'", s.thread)).length, 2); assert.equal((await thread(w, s.thread)).chase, T + 2 * DAY);
  await w.ingest(w.ada, eml({ ...old, Subject: 'Re: Quote for the bathroom', References: `<a@shah.example> ${s.out}` }), 'con_1', '2'); assert.equal((await thread(w, s.thread)).chase, null);
});
test('taken back before it leaves, nothing’s kept but what the draft says; put right and sent, it’s kept again', async () => {
  const w = await start(), { id } = await post(w), t = (await rows(w, 'SELECT thread FROM messages'))[0]!.thread as string; assert.equal((await thread(w, t)).chase, null, 'not while it can still be taken back'); await w.t.ok(w.ada, 'mail.unsend', { params: { id } }); assert.deepEqual(await rows(w, 'SELECT id FROM threads'), []); assert.equal((await rows(w, 'SELECT chase FROM messages'))[0]!.chase, T + 2 * DAY); await tick(w.env, T + 3 * DAY); assert.deepEqual(told(w), []);
  await post(w, { id }); await tick(w.env, Date.now() + 31_000); assert.equal((await thread(w, t)).chase, T + 2 * DAY);
});
test('one that couldn’t be sent waits for nobody', async () => { const w = await start(); w.mood.send = () => { throw Object.assign(new Error('no'), { code: 'E_DELIVERY_FAILED' }); }; const s = await sent(w); assert.equal((await thread(w, s.thread)).chase, null); await tick(w.env, T + 3 * DAY); assert.deepEqual(told(w), []); });
test('one that only leaves after its time has a day to be answered, and isn’t kept from going', async () => {
  const w = await start(), { id } = await post(w, { chase: at(T - HOUR) }), now = Date.now() + 31_000; await tick(w.env, now); assert.equal(w.sent.length, 1); assert.deepEqual([(await rows(w, 'SELECT chase, chasing FROM threads'))[0]], [{ chase: now + DAY, chasing: id }]);
});
test('it can be asked for afterwards, moved, and called off, with Undo', async () => {
  const w = await start(), s = await sent(w, { chase: undefined }), set = async (chase: string | null) => { const r = await change(w, s.thread, { chase }); assert.ok(r.ok, JSON.stringify(r)); return (r.body as { before: { chase: string | null } }).before.chase; }; assert.equal(await set(at(T + DAY)), null); assert.equal(await set(at(T + 2 * DAY)), at(T + DAY)); assert.deepEqual([(await thread(w, s.thread)).chase, (await thread(w, s.thread)).chasing], [T + 2 * DAY, s.id]);
  assert.equal(await set(null), at(T + 2 * DAY)); assert.deepEqual([(await thread(w, s.thread)).chase, (await thread(w, s.thread)).chasing], [null, null]); await tick(w.env, T + 3 * DAY); assert.deepEqual(told(w), []);
  await set(at(T + 4 * DAY)); await tick(w.env, T + 5 * DAY); assert.equal(told(w).length, 1); await set(at(T + 6 * DAY)); await set(null); assert.ok((await thread(w, s.thread)).quiet, 'nobody has answered, and it still says so'); assert.ok(!(await change(w, s.thread, { chase: at(T + DAY) }, w.tom)).ok);
});
test('asked for while it’s still on its way, it goes with it', async () => {
  const w = await start(), { id } = await post(w, { chase: undefined }), t = (await rows(w, 'SELECT thread FROM messages'))[0]!.thread as string; assert.ok((await change(w, t, { chase: at(T + DAY) })).ok); assert.equal((await thread(w, t)).chase, null); await tick(w.env, Date.now() + 31_000); assert.deepEqual([(await thread(w, t)).chase, (await thread(w, t)).chasing], [T + DAY, id]);
  const v = await start(); await post(v, {}); const u = (await rows(v, 'SELECT thread FROM messages'))[0]!.thread as string; assert.ok((await change(v, u, { chase: null })).ok); await tick(v.env, Date.now() + 31_000); assert.equal((await thread(v, u)).chase, null);
});
test('there’s nothing to wait for unless the last word is yours, and nothing else is done then', async () => {
  const w = await start(); await w.deliver(eml({ From: 'Priya Shah <priya@shah.example>', Subject: 'Hello' }), OWN); const { id } = (await w.t.ok(w.ada, 'mail.list', { query: {} })).threads[0]!, r = await change(w, id, { chase: at(T + DAY), box: 'archive' }); assert.ok(!r.ok && r.error.code === 'cannot'); assert.match(r.error.message, /no message of yours waiting/); assert.equal((await thread(w, id)).box, 'inbox');
  const s = await sent(w, { chase: undefined }); await answer(w, s.out); assert.ok(!(await change(w, s.thread, { chase: at(T + DAY) })).ok); assert.ok((await change(w, s.thread, { chase: null })).ok, 'calling it off always can be');
  const v = await start(), x = await sent(v, { chase: undefined }); await answer(v, x.out, { 'Auto-Submitted': 'auto-replied' }); assert.ok((await change(v, x.thread, { chase: at(T + DAY) })).ok, 'a machine’s word isn’t the last');
});
test('nothing’s said of one in the Bin or Spam, and it’s said if it’s taken out; one put off comes back sooner', async () => {
  const w = await start(), s = await sent(w); await change(w, s.thread, { box: 'bin' }); await tick(w.env, T + 3 * DAY); assert.deepEqual(told(w), []); await change(w, s.thread, { box: 'archive' }); await tick(w.env, T + 3 * DAY + MIN); assert.equal(told(w).length, 1);
  const v = await start(), x = await sent(v); await change(v, x.thread, { later: at(T + 9 * DAY) }); await tick(v.env, T + 3 * DAY); assert.equal((await v.t.ok(v.ada, 'mail.list', { query: {} })).threads.length, 1);
});
test('if saying so fails, it’s tried again rather than lost', async () => { const w = await start(), s = await sent(w), was = console.error; console.error = () => {}; w.mood.queue = false; try { await tick(w.env, T + 3 * DAY); } finally { console.error = was; w.mood.queue = true; } assert.deepEqual(told(w), []); await tick(w.env, T + 3 * DAY + MIN); assert.equal(told(w).length, 1); await tick(w.env, T + 3 * DAY + 2 * MIN); assert.equal(told(w).length, 1); assert.ok((await thread(w, s.thread)).quiet); });
test('sent by a connected mailbox, it’s kept once live says it’s gone; answered before it could say, there’s nothing to wait for', async () => {
  const w = await start(), sys = { ...w.ada, via: 'connector' as const }; await w.t.ok(sys, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@post.example', state: 'on' } });
  for (const early of [false, true]) { const { id } = await post(w, { from: 'ada@post.example', subject: `Quote ${early}` }); await tick(w.env, Date.now() + 31_000); await w.t.raw(sys, 'mail.out', { params: { id } }); const m = (await rows(w, 'SELECT thread, message_id FROM messages WHERE id = ?1', id))[0]!; assert.equal((await thread(w, m.thread as string)).chase, null); if (early) await w.ingest(w.ada, eml({ From: 'priya@shah.example', 'In-Reply-To': `<${m.message_id}>`, Subject: `Re: Quote ${early}`, Date: new Date(Date.now() + 1000).toUTCString() }), 'con_1', 'a1'); await w.t.ok(sys, 'mail.sent', { params: { id }, body: { ok: true } }); await w.t.ok(sys, 'mail.sent', { params: { id }, body: { ok: true } }); assert.equal((await thread(w, m.thread as string)).chase, early ? null : T + 2 * DAY, `${early}`); }
});
test('a draft keeps when to say it, and forgets it when it’s taken off', async () => { const w = await start(), id = 'msg_draft0001', kept = async (body: object) => { await w.t.ok(w.ada, 'mail.draft', { params: { id }, body }); return (await rows(w, 'SELECT chase, sign FROM messages WHERE id = ?1', id))[0]; }; assert.deepEqual(await kept({ text: 'Hi', chase: at(T - DAY), sign: false }), { chase: T - DAY, sign: 0 }, 'even one that’s passed: a draft is always kept'); assert.deepEqual(await kept({ text: 'Hi' }), { chase: null, sign: null }); });
