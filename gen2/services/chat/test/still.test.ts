// Whether what someone was to be told, and wasn't yet, is still so: asked as it's about to be told.
import { afterEach, mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, as, MAYA, TOM } from './fakes.ts';
import { iso, newId } from '@inflite/server'; import { routes, type Telling } from '@inflite/contract';
import { talking, type Talking } from './talk.ts'; import { HOUR, MIN } from '../src/env.ts';

afterEach(() => mock.timers.reset());
const SYS = (a: string) => ({ ...as(a), via: 'system' as const });
/** What's still to be told of these, an hour or so after they were sent, by what each says. */
const left = async (w: Talking, me: string, tell: Telling[] | undefined, at = w.now()) => {
  const told = (tell ?? []).filter((n) => n.account === me).map((n) => ({ tag: n.tag!, at: iso(at), ...(n.chat ? { chat: n.chat } : {}) })); assert.ok(told.length, 'there was one'); w.pass(HOUR);
  return { over: async () => { const r = await w.chat.ok(SYS(me), 'chat.still', { body: { told } }); assert.ok(r.over.every((t) => told.some((x) => x.tag === t))); return r.over.length > 0; } };
};
const change = (w: Talking, a: string, c: string, body: object) => w.ok(a, 'chat.mine', { params: { id: c }, body });

test('what was said is told while it’s unread, and not once it’s read, or in a chat that’s quiet, left, ended or blocked by then', async () => {
  const ways: [string, (w: Talking, c: string, msg: string) => Promise<unknown>][] = [['read', (w, c) => w.read(MAYA, c, w.now())], ['quiet', (w, c) => change(w, MAYA, c, { quiet: 'always' })], ['never', (w, c) => change(w, MAYA, c, { only: 'none' })], ['taken back', (w, c, msg) => w.ok(TOM, 'chat.back', { params: { id: c, msg } })], ['hidden', (w, c, msg) => w.ok(MAYA, 'chat.hide', { params: { id: c, msg } })], ['blocked', (w) => w.ok(MAYA, 'chat.block', { params: { account: TOM } })], ['ended', (w, c) => w.ok(MAYA, 'chat.end', { params: { id: c } })]];
  for (const [what, go] of ways) { const w = await talking(), c = await w.pair(MAYA, TOM), m = await w.say(TOM, c), is = await left(w, MAYA, m.tell); assert.equal(await is.over(), false, `${what}: not yet`); await go(w, c, m.id); assert.equal(await is.over(), true, what); }
  const w = await talking(), c = await w.group([TOM, MAYA, ADA]), m = await w.say(TOM, c), is = await left(w, MAYA, m.tell), hers = await left(w, ADA, m.tell); await w.DB.prepare('UPDATE members SET left = ?2 WHERE account = ?1').bind(MAYA, w.now()).run(); assert.deepEqual([await is.over(), await hers.over()], [true, false], 'out of a group; and nobody else’s');
  await change(w, ADA, c, { only: 'named' }); assert.equal(await hers.over(), true, 'only when she’s named, and she wasn’t'); await change(w, ADA, c, { only: null, quiet: iso(w.now() + MIN) }); assert.equal(await hers.over(), true); w.pass(2 * MIN); assert.equal(await hers.over(), false, 'quiet for a while, and that’s up');
});
test('one that’s read, and something said there since, is told', async () => { const w = await talking(), c = await w.pair(MAYA, TOM), m = await w.say(TOM, c), is = await left(w, MAYA, m.tell); await w.read(MAYA, c, w.now()); assert.equal(await is.over(), true); await w.say(TOM, c); assert.equal(await is.over(), false); });
test('someone who asked to chat: until it’s answered, taken back or blocked. That they can: though there’s nothing to read in it yet', async () => {
  for (const go of [(w: Talking, id: string) => w.ok(MAYA, 'chat.answer', { params: { id }, body: { yes: false } }), (w: Talking, id: string) => w.ok(TOM, 'chat.unask', { params: { id } }), (w: Talking) => w.ok(MAYA, 'chat.block', { params: { account: TOM } })]) {
    const w = await talking(), r = await w.ok(TOM, 'chat.ask', { body: { account: MAYA } }), id = (await w.ok(MAYA, 'chat.sync')).body.asks[0]!.id, is = await left(w, MAYA, r.tell); assert.equal(await is.over(), false); await go(w, id); assert.equal(await is.over(), true);
  }
  const w = await talking(); await w.ok(TOM, 'chat.ask', { body: { account: MAYA } }); const id = (await w.ok(MAYA, 'chat.sync')).body.asks[0]!.id, r = await w.ok(MAYA, 'chat.answer', { params: { id }, body: { yes: true } }), is = await left(w, TOM, r.tell); assert.equal(await is.over(), false); await w.ok(TOM, 'chat.here', { params: { id: r.body.chat!.id }, body: { open: true } }); assert.equal(await is.over(), true, 'he’s looking at it');
  await w.ok(TOM, 'chat.here', { params: { id: r.body.chat!.id }, body: { open: false } }); assert.equal(await is.over(), false); await w.ok(MAYA, 'chat.block', { params: { account: TOM } }); assert.equal(await is.over(), true);
});
test('an answer to what they said: until it’s taken off, or they’ve read on, or what it’s on has gone', async () => {
  for (const [what, go] of [['taken off', (w: Talking, c: string, m: string) => w.mark(TOM, c, m, null)], ['taken back', (w: Talking, c: string, m: string) => w.ok(MAYA, 'chat.back', { params: { id: c, msg: m } })], ['read on', async (w: Talking, c: string) => { await w.say(TOM, c); await w.read(MAYA, c, w.now()); }], ['quiet', (w: Talking, c: string) => change(w, MAYA, c, { quiet: 'always' })], ['blocked', (w: Talking) => w.ok(MAYA, 'chat.block', { params: { account: TOM } })]] as const) {
    const w = await talking(), c = await w.pair(MAYA, TOM), m = await w.say(MAYA, c), r = await w.mark(TOM, c, m.id, 'yes', { answer: true }), is = await left(w, MAYA, r.tell); assert.equal(await is.over(), false, `${what}: not yet`); await go(w, c, m.id); assert.equal(await is.over(), true, what);
  }
});
test('what isn’t known here isn’t said to be over, and it changes nothing', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), other = await w.group([TOM, ADA]), m = await w.say(TOM, other); await w.say(TOM, c); const was = await w.DB.prepare('SELECT * FROM members').all();
  assert.deepEqual(await w.chat.ok(SYS(MAYA), 'chat.still', { body: { told: ['later', `later ${c}`, newId('msg'), 'cht_nothing', 'something new', other, m.id].map((tag) => ({ tag, at: iso(w.now()) })) } }), { over: [] }); assert.deepEqual(await w.chat.ok(SYS(MAYA), 'chat.still', { body: { told: [] } }), { over: [] });
  assert.deepEqual((await w.DB.prepare('SELECT * FROM members').all()).results, was.results); assert.equal(routes['chat.still'].access, 'internal');
});
