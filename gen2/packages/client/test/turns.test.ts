// One browser, two people, one after the other: what the first hadn't sent is there when they're back, and is nobody else's meanwhile.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { Db } from '../src/db.ts'; import { memoryDb } from '../src/db.ts'; import { browser, core, person, rest, until } from './core.ts';
const post = { type: 'task' as const, title: 'Post the parcel', data: {} }, tom = () => person('acc_tom', 'Tom'), letter = [{ key: 'k', at: 1, do: 'send', draft: { text: 'All of my words' } }], half = { was: {}, now: { body: 'An hour of writing' } };
const theirs = async (db: Db, who: string) => [...(await db.all<{ by?: string }>('queue')).filter(([, o]) => o.by === who).map(([k]) => k), ...(await db.all('keys')).filter(([k]) => k.startsWith(`${who} `)).map(([k]) => k.slice(who.length + 1))];
/** Ada's been here, and something of each kind of hers hasn't been sent. */
async function left() {
  const server = core(), db = memoryDb(), b = browser(server, db), t = b.tab(); await t.signedIn(person()); await t.items.make({ ...post, title: 'Buy string' }).saved; server.net = 'down'; await t.items.make(post).kept; await t.kept.set('mail.post', letter); await t.kept.set('draft:doc_x', half); await t.kept.set('device', { secret: 1 }); await rest(); server.net = 'up'; return { server, db, b, t };
}
async function isTom(w: Awaited<ReturnType<typeof left>>, u = w.b.tab()) {
  const his = core(); his.who = tom(); const x = w.b.tab({ call: his.call }); void u; await x.signedIn(tom()); await x.flush(); await rest(); return { his, x };
}
const asSheLeft = async (w: Awaited<ReturnType<typeof left>>) => {
  w.server.who = person(); const back = w.b.tab(); await back.signedIn(person()); await until(() => w.server.items.size === 2); assert.deepEqual([...w.server.items.values()].map((i) => i.title), ['Buy string', 'Post the parcel']); assert.deepEqual([await back.kept.get('mail.post'), await back.kept.get('draft:doc_x'), await back.kept.get('device')], [letter, half, undefined]);
};
test('somebody else signs in where someone was still signed in: what they hadn’t sent waits, and nobody’s shown it', async () => {
  const w = await left(); w.server.net = 'down'; const { his, x } = await isTom(w); w.server.net = 'up'; assert.equal(his.items.size, 0); assert.deepEqual([x.waiting.value, x.problems.value.length, await x.unsent(), await x.half(), await x.kept.get('mail.post'), (await x.items.all()).length], [0, 0, 0, [], undefined, 0]);
  assert.deepEqual([(await w.db.all('items')).length, (await theirs(w.db, 'acc_ada')).slice(1)], [0, ['draft:doc_x', 'mail.post']], 'and nothing else of hers is there'); await asSheLeft(w);
});
test('and so it does when their sign-in had ended first', async () => { const w = await left(); w.server.net = 'down'; await w.t.ended(); w.server.net = 'up'; const { x } = await isTom(w); assert.equal(await x.unsent(), 0); await asSheLeft(w); });
test('someone signing out takes what’s theirs, and only that', async () => {
  const w = await left(); w.server.net = 'down'; const { his, x } = await isTom(w); his.net = 'down'; await x.items.make({ ...post, title: 'His' }).kept; await x.kept.set('draft:doc_y', half); await x.signedOut(); assert.deepEqual([(await theirs(w.db, 'acc_tom')).length, (await theirs(w.db, 'acc_ada')).length, await w.db.get('meta', 'account')], [0, 3, '']); w.server.net = 'up'; await asSheLeft(w);
  await w.b.tab().signedIn(person()); const again = w.b.tab(); await again.signedIn(person()); await again.signedOut(); assert.deepEqual(await theirs(w.db, 'acc_ada'), [], 'she meant to go, so all of it does');
});
for (const how of ['signedOut', 'ended', 'next'] as const) test(`what a page asks for as ${how === 'next' ? 'somebody else signs in' : how === 'ended' ? 'a sign-in ends' : 'they sign out'} isn’t answered with what was kept here for them`, async () => {
  const server = core(), t = browser(server, memoryDb()).tab(); await t.signedIn(person()); const { id } = await t.items.make(post).saved, off = t.route('items.list').use(); await until(() => t.route('items.list').data.value); await rest(); off(); server.net = 'down';
  // (as a page that's anybody's to see does, in the moment it's drawn again)
  const going = how === 'next' ? t.signedIn(tom()) : t[how](), again = t.route('items.list'), leave = again.use(), i = t.item(id).item; await going; await rest(); assert.equal(again.data.value, undefined); assert.equal(i.value ?? null, null); leave();
});
