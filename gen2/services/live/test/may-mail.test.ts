// Someone whose Mail is off, or who never had it: no mailbox is connected or looked at, and nothing is said of what came.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Refused } from '@inflite/contract';
import { browser, event, world } from './stand.ts';

const HOUR = 36e5, BOX = { params: { id: 'box' }, body: { fields: { email: 'ada@post.example', password: 'pw' } } };
/** `may.on` is what mail says. Ada's mailbox is there, and has been read once. */
async function ready() {
  const may = { on: true as boolean | Error }, w = await world({ mail: { 'mail.access': () => { if (may.on instanceof Error) throw may.on; return { on: may.on }; } } }); let looks = 0; w.does.pull = async () => { looks++; return { items: [], cursor: null }; };
  return { w, may, looks: () => looks, connect: () => w.t.call(w.ada, 'connections.start', BOX), code: (r: { ok: boolean }) => (r as { error?: { code: string } }).error?.code };
}
test('a mailbox can’t be connected, or offered, without Mail; anything else can', async () => {
  const { w, may, connect, code } = await ready(), ids = async () => (await w.t.ok(w.ada, 'connections.list')).connections.map((c) => c.id); assert.ok((await ids()).includes('box')); may.on = false; const left = await ids(); assert.ok(!left.includes('box') && !left.includes('post') && left.includes('cloud'));
  assert.equal(code(await connect()), 'not_allowed'); assert.equal(code(await w.t.call(w.ada, 'connections.start', { params: { id: 'post' }, body: {} })), 'not_allowed'); await w.cloud(); assert.equal((await w.state('cloud')).state, 'on');
  assert.equal(code(await w.t.call({ ...w.ada, role: 'guest' }, 'connections.start', BOX)), 'not_allowed'); assert.ok((await w.t.call({ ...w.ada, role: 'owner' }, 'connections.start', BOX)).ok, 'the owner always can');
});
test('one that was begun before Mail was turned off isn’t finished after', async () => {
  const { w, may } = await ready(), { url } = await w.t.ok(w.ada, 'connections.start', { params: { id: 'post' }, body: {} }), state = new URL(url!).searchParams.get('state')!; may.on = false;
  await w.t.raw(w.ada, 'connections.back', { params: { id: 'post' }, query: { state, code: 'c0de' } }).catch(() => {}); may.on = true; assert.notEqual((await w.state('post')).state, 'on'); assert.equal(w.asked('mail.box').length, 0);
});
test('turned off, a connected mailbox is left alone and says why; it can be disconnected; and turned on again it’s read at once', async () => {
  const { w, may, looks, connect, code } = await ready(); assert.ok((await connect()).ok); await w.pass(1000); const first = looks(); assert.ok(first > 0); may.on = false; await w.pass(30 * HOUR); assert.equal(looks(), first); const s = await w.state('box'); assert.equal(s.state, 'paused'); assert.match(s.note!, /owner of this InFlite can turn it on/);
  for (const body of [{ sync: true }, { paused: false }]) assert.equal(code(await w.t.call(w.ada, 'connections.set', { params: { id: 'box' }, body: body as never })), 'not_allowed'); may.on = true; await w.t.ok({ ...w.ada, via: 'system' }, 'live.sync'); await w.pass(5000); assert.ok(looks() > first); assert.equal((await w.state('box')).state, 'on');
  may.on = false; assert.ok((await w.t.call(w.ada, 'connections.end', { params: { id: 'box' }, query: {} })).ok); assert.ok(!(await w.t.ok(w.ada, 'connections.list')).connections.some((c) => c.id === 'box'));
});
test('what was queued before it was turned off is dropped, but for word of their account or their chats; what was found in it stays', async () => {
  const { w, may } = await ready(), b = await browser(); w.web.names['fcm.googleapis.com'] = ['142.250.1.1']; await w.t.ok(w.ada, 'push.on', { body: b.sub }); await w.pass(1000); await w.t.ok(w.ada, 'hooks.make', { body: { url: 'https://hooks.example/in', events: ['mail.received'] } }); await w.pass(1000); w.out.length = 0;
  const say = (title: string, kind: 'mail' | 'account' | 'chat') => ({ account: 'acc_ada', title, url: '/', tag: title, kind }), send = () => w.env.JOBS.send({ do: 'found', account: 'acc_ada', items: [event('bill')], received: ['thr_1'], tell: [say('Maya', 'mail'), say('Mail is off for you now', 'account'), say('Tom Reyes', 'chat')] });
  may.on = false; await send(); await w.pass(60_000); const heard = async () => (await Promise.all(w.out.filter((o) => o.url.includes('fcm')).map((o) => b.read(o.init.body as Uint8Array<ArrayBuffer>)))).map((n) => (n as { title: string }).title); assert.deepEqual((await heard()).sort(), ['Mail is off for you now', 'Tom Reyes']); assert.ok(!w.out.some((o) => o.url.includes('hooks'))); assert.ok(w.kept.has('bill'));
  // (and one already on its way to a device)
  await w.env.JOBS.send({ do: 'push', account: 'acc_ada', note: { title: 'Tom', url: '/people/mail/thr_1', kind: 'mail' } as never, at: w.now() }); await w.pass(60_000); assert.equal((await heard()).length, 2); may.on = true; await send(); await w.pass(60_000); assert.ok((await heard()).includes('Maya')); assert.ok(w.out.some((o) => o.url.includes('hooks')));
});
test('a mail from before there was such a question lets everyone on as they were; one that’s down is asked again', async () => {
  const { w, may, connect, looks, code } = await ready(); may.on = new Refused('not_found'); assert.ok((await connect()).ok); await w.pass(1000); assert.ok(looks() > 0); const n = looks(); may.on = new Refused('source_down'); await w.pass(2 * HOUR); assert.equal(looks(), n); assert.notEqual(code(await w.t.call(w.ada, 'connections.start', { params: { id: 'post' }, body: {} })), undefined); assert.ok((await w.t.ok(w.ada, 'connections.list')).connections.some((c) => c.id === 'cloud')); may.on = true; await w.pass(8 * HOUR); assert.ok(looks() > n);
});
test('the owner’s own mailbox is connected as the owner’s, so that mail knows without having been asked before', async () => {
  const who: unknown[] = [], w = await world({ mail: { 'mail.box': (c) => { who.push(c.actor!.role); return { ok: true }; } } }); assert.ok((await w.t.call({ ...w.ada, role: 'owner' }, 'connections.start', BOX)).ok); assert.deepEqual(who, ['owner']);
});
test('mail not answering loses a webhook nothing: what changed and what came are both told when it does', async () => {
  const { w, may } = await ready(); let seq = 1; w.core['sync.pull'] = (c) => { const at = Number(/me:(\d+)/.exec((c.query as unknown as { since: string }).since)?.[1] ?? 0); return { spaces: at < seq ? [{ space: 'me', seq, items: [], gone: at ? ['itm_1'] : [] }] : [], more: false }; };
  await w.t.ok(w.ada, 'hooks.make', { body: { url: 'https://hooks.example/in', events: ['item.removed', 'mail.received'] } }); await w.pass(1000); seq = 2; may.on = new Refused('source_down'); await w.env.JOBS.send({ do: 'hooks', account: 'acc_ada', received: ['thr_1'] }); await w.pass(1000); may.on = true; await w.pass(HOUR);
  assert.deepEqual(w.out.flatMap((o) => (JSON.parse(o.init.body as string) as { events: { event: string }[] }).events.map((e) => e.event)).sort(), ['item.removed', 'mail.received']);
});
