// A connected mailbox in step with this one: what's done here waits to be done there, what's done there is done here, and
// when they differ it's what was done here that counts.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { AnswerOf, BodyOf, Mark } from '@inflite/contract';
import { together } from '@inflite/server';
import { unboxed } from '../src/account.ts'; import { unsaid, wished, wishes } from '../src/marks.ts'; import type { Env, Job } from '../src/env.ts';
import { eml, world } from './fakes.ts';
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, BOX = 'con_1', params = { id: BOX };
type Row = { uid: string; seen: number | null; box: string | null; n: number; tries: number; at: number };
/** Ada, with a mailbox kept in step and some mail from it: one conversation for each name, known there by it. */
async function start(...uids: string[]) {
  const late: (number | undefined)[] = [], jobs: Job[] = [], mood = { queue: true }, FOUND = { async send(j: Job, o?: { delaySeconds?: number }) { if (!mood.queue) throw new Error('the queue is down'); jobs.push(j); late.push(o?.delaySeconds); } } as unknown as Env['FOUND'];
  const w = world({ FOUND }), db = w.env.DB, inside = { ...w.ada, via: 'system' as const }; const box = (id: string, who = w.ada, marks = true) => w.t.ok({ ...who, via: 'system' }, 'mail.box', { params: { id }, body: { address: `${id}@post.example`, state: 'on', ...(marks ? { marks } : {}) } }); await box(BOX);
  const x = {
    ...w, db, box, late, jobs, mood, inside, id: {} as Record<string, string>,
    add: async (uid: string, o: Parameters<typeof eml>[0] = {}, mailbox = BOX, seen = false) => x.id[uid] = (await w.ingest(w.ada, eml({ Subject: uid, 'Message-ID': `<${uid}@lane.example>`, ...o }), mailbox, uid, seen)).body.id,
    act: async (uid: string, body: BodyOf<'mail.change'>) => { const r = await w.t.ok(w.ada, 'mail.change', { params: { id: x.id[uid]! }, body }); await w.t.settled(); return r; },
    list: async (limit?: number): Promise<AnswerOf<'mail.marks'>> => w.t.ok(inside, 'mail.marks', { params, query: limit ? { limit } : {} }), told: (done: { uid: string; n: number; now?: string }[], failed?: string) => w.t.ok(inside, 'mail.marked', { params, body: { done, ...(failed ? { failed } : {}) } }),
    /** the list, without the numbers */
    waiting: async () => (await x.list()).marks.map(({ n: _, ...m }) => m), seen: (...changes: Mark[]) => w.t.ok(inside, 'mail.seen', { params, body: { changes } }), finish: async () => x.told((await x.list()).marks.map(({ uid, n }) => ({ uid, n }))),
    rows: async () => (await db.prepare('SELECT uid, seen, box, n, tries, at FROM marks ORDER BY uid').all<Row>()).results,
    how: async (uid: string) => { const t = (await db.prepare('SELECT box, unread FROM threads WHERE id = ?1').bind(x.id[uid]!).first<{ box: string; unread: number }>())!; return `${t.box} ${t.unread}`; },
  };
  for (const u of uids) await x.add(u); return x;
}

test('read here, then unread before it’s been told: one wish, the last; and it’s told a little later, once a mailbox', async () => {
  const x = await start('a', 'b'); await x.act('a', { unread: false }); const [first] = (await x.list()).marks; await x.act('a', { unread: true }); const now = await x.list(); assert.deepEqual(await x.waiting(), [{ uid: 'a', seen: false }]); assert.ok(now.marks[0]!.n > first!.n, 'and it’s a later one, even in the same moment');
  await x.act('a', { box: 'archive' }); await x.act('b', { box: 'archive', unread: false }); assert.deepEqual(await x.waiting(), [{ uid: 'a', seen: false, box: 'archive' }, { uid: 'b', seen: true, box: 'archive' }]); await x.act('a', { box: 'inbox' }); assert.deepEqual((await x.waiting()).find((m) => m.uid === 'a'), { uid: 'a', seen: false, box: 'inbox' });
  assert.deepEqual(x.jobs[0], { do: 'mark', account: 'acc_ada', mailbox: BOX }); assert.ok(x.late.every((s) => s === 20)); assert.equal((await x.list(1)).marks.length, 1);
});
test('told of one wish while another’s been made: the later one waits', async () => {
  const x = await start('a'); await x.act('a', { unread: false }); const was = (await x.list()).marks; await x.act('a', { unread: true }); await x.told(was.map(({ uid, n }) => ({ uid, n }))); assert.deepEqual(await x.waiting(), [{ uid: 'a', seen: false }]); await x.finish(); assert.deepEqual(await x.waiting(), []);
  // (one that's been done isn't asked for again along with the next)
  await x.act('a', { box: 'archive' }); assert.deepEqual(await x.waiting(), [{ uid: 'a', box: 'archive' }]);
});
test('every message of a conversation is told, but only its newest is ever unread', async () => {
  const x = await start('a'); await x.add('b', { 'In-Reply-To': '<a@lane.example>', References: '<a@lane.example>', Subject: 'Re: a', Date: new Date(Date.now() + 1000).toUTCString() }); assert.equal(x.id.a, x.id.b);
  await x.act('a', { unread: false }); assert.deepEqual(await x.waiting(), [{ uid: 'a', seen: true }, { uid: 'b', seen: true }]); await x.finish(); await x.act('a', { unread: true }); assert.deepEqual(await x.waiting(), [{ uid: 'b', seen: false }]); await x.act('a', { box: 'archive', unread: true }); assert.deepEqual(await x.waiting(), [{ uid: 'a', box: 'archive' }, { uid: 'b', seen: false, box: 'archive' }]);
});
test('the wishes are the same whether they’re written before the change or after it', async () => {
  for (const first of [true, false]) { const x = await start('a', 'b'), ids = [x.id.a!, x.id.b!], now = Date.now(), read = x.db.prepare('UPDATE messages SET unread = 0'), wish = wishes(x.db, 'acc_ada', ids, { unread: false }, now); await together(x.db, first ? [...wish, read] : [read, ...wish]); assert.deepEqual(await x.waiting(), [{ uid: 'a', seen: true }, { uid: 'b', seen: true }]); }
  const x = await start('a'); assert.deepEqual([wishes(x.db, 'acc_ada', [], { unread: false }, 1), wishes(x.db, 'acc_ada', ['t'], {}, 1)], [[], []]);
});
test('Later, Spam and the Bin say nothing there, nor does what’s done to one in them, until it’s put back', async () => {
  const x = await start('a', 'b', 'c'); await x.act('a', { later: new Date(Date.now() + DAY).toISOString() }); await x.act('b', { box: 'spam' }); await x.act('c', { box: 'bin' }); await x.act('b', { unread: false }); await x.act('c', { unread: false }); await x.act('c', { flag: true }); assert.deepEqual([await x.rows(), x.jobs.filter((j) => j.do === 'mark')], [[], []]);
  await x.act('b', { box: 'inbox' }); assert.deepEqual(await x.waiting(), [{ uid: 'b', box: 'inbox' }]);
});
test('a mailbox that isn’t kept in step is told nothing, and so is nobody else’s', async () => {
  const x = await start('a'); await x.box('con_2', x.ada, false); await x.add('z', {}, 'con_2'); await x.act('z', { unread: false }); assert.deepEqual(await x.rows(), []); assert.deepEqual(await x.t.ok(x.inside, 'mail.marks', { params: { id: 'con_2' }, query: {} }), { mirror: false, marks: [] }); assert.deepEqual(await x.t.ok(x.inside, 'mail.marks', { params: { id: 'nowhere' }, query: {} }), { mirror: false, marks: [] });
  await x.box(BOX, x.tom); await x.ingest(x.tom, eml(), BOX, 'a'); await x.act('a', { unread: false }); const tom = { ...x.tom, via: 'system' as const }; assert.deepEqual((await x.t.ok(tom, 'mail.marks', { params, query: {} })).marks, []); await x.t.ok(tom, 'mail.marked', { params, body: { done: (await x.list()).marks.map(({ uid, n }) => ({ uid, n, now: 'mine' })), failed: 'No.' } }); assert.deepEqual([(await x.waiting()).length, (await x.rows())[0]!.tries], [1, 0]);
  await x.db.prepare('UPDATE mailboxes SET mirror = 0').run(); await x.seen({ uid: 'a', box: 'archive' }); assert.equal(await x.how('a'), 'inbox 0', 'nor is anything taken from it'); assert.deepEqual(await x.list(), { mirror: false, marks: [] });
});
test('what’s read there is read here, and isn’t sent back', async () => {
  const x = await start('a', 'b'); await x.seen({ uid: 'a', seen: true }, { uid: 'unknown', seen: true, box: 'archive' }); assert.deepEqual([await x.how('a'), await x.how('b'), await x.rows(), x.jobs.filter((j) => j.do === 'mark')], ['inbox 0', 'inbox 1', [], []]); await x.seen({ uid: 'a', seen: false }, { uid: 'b', seen: true }, { uid: 'b', seen: false }); assert.deepEqual([await x.how('a'), await x.how('b')], ['inbox 1', 'inbox 1'], 'the last word counts');
  await x.seen({ uid: 'a', box: 'archive' }, { uid: 'a', seen: true }); assert.equal(await x.how('a'), 'archive 0'); await x.seen({ uid: 'a', box: 'inbox' }); assert.equal(await x.how('a'), 'inbox 0'); assert.deepEqual(await x.rows(), []); await x.seen();
});
test('those looking at it hear of it, and only when something’s changed', async () => {
  const x = await start('a'), ask = async (m: Mark) => { const r = await x.t.raw(x.inside, 'mail.seen', { params, body: { changes: [m] } }); assert.equal(r.status, 200); return decodeURIComponent(r.headers.get('x-inflite-after') ?? '').includes('acc_ada'); }; assert.equal(await ask({ uid: 'a', seen: true }), true); assert.equal(await ask({ uid: 'a', seen: true }), false); assert.equal(await ask({ uid: 'b', box: 'archive' }), false);
});
test('put away there, it’s put away here if it’s the newest; never from Later, Spam or the Bin', async () => {
  const x = await start('a', 'late', 'spam', 'bin'); await x.add('b', { 'In-Reply-To': '<a@lane.example>', References: '<a@lane.example>', Subject: 'Re: a', Date: new Date(Date.now() + 1000).toUTCString() }); await x.seen({ uid: 'a', box: 'archive' }); assert.equal(await x.how('a'), 'inbox 2', 'an older one gone isn’t the conversation'); await x.seen({ uid: 'b', seen: true, box: 'archive' }); assert.equal(await x.how('a'), 'archive 1'); await x.seen({ uid: 'a', box: 'inbox' }); assert.equal(await x.how('a'), 'inbox 1');
  await x.act('late', { later: new Date(Date.now() + DAY).toISOString() }); await x.act('spam', { box: 'spam' }); await x.act('bin', { box: 'bin' }); for (const box of ['archive', 'inbox'] as const) { await x.seen(...['late', 'spam', 'bin'].map((uid) => ({ uid, box }))); assert.deepEqual([await x.how('late'), await x.how('spam'), await x.how('bin')], ['inbox 1', 'spam 1', 'bin 1']); }
  assert.ok((await x.db.prepare('SELECT later FROM threads WHERE id = ?1').bind(x.id.late!).first<{ later: number | null }>())!.later);
});
test('done here while the mailbox is being read: here wins', async () => {
  const x = await start('a', 'b'); await x.act('a', { unread: false, box: 'archive' }); await x.seen({ uid: 'a', seen: false, box: 'inbox' }, { uid: 'b', seen: true }); assert.deepEqual([await x.how('a'), await x.how('b'), (await x.waiting()).length], ['archive 0', 'inbox 0', 1]);
  // (told of ours just now, what was seen before that is no news: it's looked at again. Whatever agrees with it is, and in a minute anything is)
  await x.finish(); await assert.rejects(x.seen({ uid: 'a', seen: false }), /busy/); await assert.rejects(x.seen({ uid: 'b', seen: false }, { uid: 'a', box: 'inbox' }), /busy/); assert.deepEqual([await x.how('a'), await x.how('b')], ['archive 0', 'inbox 0']); await x.seen({ uid: 'a', seen: true, box: 'archive' }, { uid: 'b', seen: false }); assert.equal(await x.how('b'), 'inbox 1');
  await x.db.prepare('UPDATE marks SET at = at - ?1').bind(2 * MIN).run(); await x.seen({ uid: 'a', seen: false, box: 'inbox' }); assert.equal(await x.how('a'), 'inbox 1');
});
test('read there while it waits to be put away there: neither is lost', async () => {
  const x = await start('a', 'b'); await x.act('a', { box: 'archive' }); await x.act('b', { unread: false }); await x.seen({ uid: 'a', seen: true, box: 'inbox' }, { uid: 'b', seen: false, box: 'archive' }); assert.deepEqual([await x.how('a'), await x.how('b')], ['archive 0', 'archive 0']); assert.equal((await x.waiting()).length, 2);
});
test('another person’s mailbox connected in its place: nothing done to the old one’s mail is done to the new one’s', async () => {
  const x = await start('7:1', '7:2'); await x.act('7:1', { unread: false }); await x.box(BOX); assert.equal((await x.waiting()).length, 1, 'the same one again is as it was'); const other = (address: string) => x.t.ok(x.inside, 'mail.box', { params, body: { address, state: 'on', marks: true } });
  await other(''); assert.equal((await x.waiting()).length, 1); await other('tom@other.example'); assert.deepEqual(await x.rows(), []); await x.act('7:2', { box: 'archive' }); assert.deepEqual(await x.rows(), []); await x.seen({ uid: '7:1', box: 'archive' }); assert.equal(await x.how('7:1'), 'inbox 0');
  assert.equal((await x.ingest(x.ada, eml({ Subject: 'Other' }), BOX, '7:1')).body.fresh, true, 'nor is its mail taken for the old one’s');
});
test('moved there, it’s known by its new id, and coming again by that it isn’t a new message', async () => {
  const x = await start('7:1', '7:2'); await x.act('7:1', { box: 'archive' }); const [m] = (await x.list()).marks; await x.act('7:1', { unread: false }); await x.told([{ uid: '7:1', n: m!.n, now: 'archive:11:40' }]); assert.deepEqual(await x.waiting(), [{ uid: 'archive:11:40', seen: true, box: 'archive' }], 'what’s been wished since is asked for by the new one');
  await x.act('7:1', { box: 'inbox' }); await x.told((await x.list()).marks.map(({ uid, n }) => ({ uid, n, now: '7:3' }))); await x.seen({ uid: '7:1', box: 'archive' }); assert.equal(await x.how('7:1'), 'inbox 0', 'gone by its old id is no news');
  const again = await x.ingest(x.ada, eml({ Subject: '7:1', 'Message-ID': '<7:1@lane.example>' }), BOX, '7:3'); assert.deepEqual(again.body, { id: x.id['7:1'], fresh: false }); assert.equal((await x.db.prepare('SELECT count(*) n FROM messages').first<{ n: number }>())!.n, 2);
});
test('put back in the inbox there, or numbered again, it’s the one that’s here, by the number it has now', async () => {
  const x = await start('7:1'); await x.act('7:1', { box: 'archive' }); await x.told((await x.list()).marks.map(({ uid, n }) => ({ uid, n, now: 'away:7:1' }))); const come = (uid: string, sent = false) => x.ingest(x.ada, eml({ Subject: '7:1', 'Message-ID': '<7:1@lane.example>' }), BOX, uid, false, sent), uid = async () => (await x.db.prepare('SELECT uid FROM messages').all<{ uid: string }>()).results.map((r) => r.uid);
  assert.equal((await come('7:4')).body.fresh, false); assert.deepEqual(await uid(), ['7:4']); await x.db.prepare('UPDATE marks SET at = 0').run(); await x.seen({ uid: '7:4', box: 'inbox' }); assert.equal(await x.how('7:1'), 'inbox 1');
  await x.act('7:1', { unread: false }); await come('8:1'); assert.deepEqual([await uid(), (await x.waiting()).at(-1)], [['8:1'], { uid: '8:1', seen: true }]); await come('sent:9:9', true); assert.deepEqual(await uid(), ['8:1'], 'its copy in Sent is another thing');
});
test('one that comes to nothing is asked for less and less often, and let go of in the end', async () => {
  const x = await start('a'), now = Date.now(); await x.act('a', { unread: false }); x.jobs.length = 0; const later = async (ms: number) => { x.jobs.length = 0; await unsaid(x.env, now + ms); return x.jobs.length; }; assert.equal(await later(30 * MIN), 0); assert.equal(await later(HOUR + MIN), 1); assert.equal(await later(HOUR + 10 * MIN), 0, 'asked for already');
  await x.db.prepare('UPDATE marks SET at = ?1').bind(now).run(); await x.told([], 'Post isn’t answering.'); await x.told([], 'Post isn’t answering.'); assert.equal((await x.rows())[0]!.tries, 2); assert.equal(await later(3 * HOUR), 0); assert.equal(await later(4 * HOUR + MIN), 1); await x.act('a', { unread: true }); assert.equal((await x.rows())[0]!.tries, 0, 'a new wish starts again');
  for (let i = 0; i < 8; i++) await x.told([], 'No.'); await unsaid(x.env, now); assert.deepEqual(await x.rows(), []); await x.act('a', { unread: false }); await unsaid(x.env, now + 31 * DAY); assert.deepEqual(await x.rows(), [], 'nor for ever');
});
test('signed out it waits; done, turned off or gone, it’s cleared', async () => {
  const x = await start('a', 'b'), now = Date.now(), set = (sql: string) => x.db.prepare(`UPDATE mailboxes SET ${sql}`).run(); await set("state = 'signed-out'"); await x.act('a', { unread: false }); assert.equal(x.jobs.filter((j) => j.do === 'mark').length, 0); await unsaid(x.env, now + DAY); assert.deepEqual([(await x.rows()).length, x.jobs.filter((j) => j.do === 'mark').length], [1, 0]); await set("state = 'on'"); await unsaid(x.env, now + DAY); assert.equal(x.jobs.filter((j) => j.do === 'mark').length, 1);
  await x.finish(); await unsaid(x.env, Date.now()); assert.equal((await x.rows()).length, 1, 'kept a moment'); await unsaid(x.env, Date.now() + 2 * MIN); assert.deepEqual(await x.rows(), []); await x.act('b', { unread: false }); await set('mirror = 0'); await unsaid(x.env, now); assert.deepEqual(await x.rows(), []);
});
test('disconnected, what was waiting for it goes', async () => { const x = await start('a'); await x.act('a', { unread: false }); await unboxed(x.env, 'acc_ada', BOX); assert.deepEqual(await x.rows(), []); await wished(x.env, 'acc_ada'); });
test('a queue that’s down loses nothing: the change is made, and it’s asked for again', async () => {
  const x = await start('a'), was = console.error; console.error = () => {}; try { x.mood.queue = false; await x.act('a', { unread: false }); assert.equal(await x.how('a'), 'inbox 0'); await unsaid(x.env, Date.now() + 2 * HOUR); } finally { console.error = was; } x.mood.queue = true; x.jobs.length = 0; await unsaid(x.env, Date.now() + 2 * HOUR); assert.equal(x.jobs.length, 1);
});
