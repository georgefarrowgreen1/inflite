// An invitation from a friend, and what the front door gives Chat about someone: their key, their name, and the one they go by there.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { lockChat } from '@inflite/crypto'; import { testActor } from '@inflite/server/testing.ts';
import { carryOn, chatProof, cookieOf, did, invited, join, joining, refused, who, world, type World } from './support/people.ts';

const web = (account: string) => testActor({ account, via: 'system', access: '', fresh: false }), chat = (w: World, account: string) => w.t.ok(web(account), 'keys.chat', { params: { account } });
type Joined = { me: { account: string; role: string }; enter?: unknown; pal?: string };
const uses = async (w: World, code: string, name = 'Tom') => { const { body } = await joining(w, name, { code }), r = await w.t.call(null, 'join.finish', { body }); return { ...await did<Joined>(Promise.resolve(r)), cookie: cookieOf(r) }; };
const older = async () => await crypto.subtle.exportKey('jwk', ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair).privateKey) as JsonWebKey;

test('invited as a friend: the front door’s told whose, whatever they join as and wherever else it lets them in', async () => {
  const w = world(), p = await join(w), a = await who(w, p), make = async (o: object) => (await w.t.ok(a, 'invite.make', { body: { friend: true, ...o } })).code;
  const tom = await uses(w, await make({})); assert.equal(tom.pal, p.id); assert.equal(tom.enter, undefined);
  const ada = await uses(w, await make({ role: 'guest', space: 'spc_home1', spaceName: 'Home', spaceKind: 'household' }), 'Ada'); assert.equal(ada.me.role, 'guest'); assert.equal(ada.pal, p.id); assert.deepEqual(ada.enter, { space: 'spc_home1', role: 'edit', by: p.id });
});
test('invited without it, or by nobody here, there’s no friend to make', async () => {
  const w = world(), a = await who(w, await join(w)); for (const body of [{}, { friend: false }]) assert.equal('pal' in await uses(w, (await w.t.ok(a, 'invite.make', { body })).code), false);
  const first = await invited(w); await w.db.prepare('UPDATE invites SET friend = 1 WHERE used IS NULL').run(); assert.equal('pal' in await uses(w, first), false, 'the first of all is from nobody');
});
test('whoever opens an invitation isn’t told it’s a friend’s, nor whose account it’s from', async () => {
  const w = world(), p = await join(w), a = await who(w, p), i = await w.t.ok(a, 'invite.make', { body: { friend: true } }), look = await w.t.ok(null, 'invite.look', { params: { code: i.code } }); assert.deepEqual(Object.keys(look).sort(), ['expires', 'from', 'role', 'space']); assert.ok(!JSON.stringify(look).includes(p.id));
});

test('someone’s Chat key is the one conversations use: an older one once it’s been brought, and otherwise the account’s own', async () => {
  const w = world(), p = await join(w), a = await who(w, p), had = await chat(w, p.id); assert.deepEqual(had, { key: p.keys.keys.box, kem: p.keys.keys.kem, name: 'Maya', handle: 'x', gen1: a.gen1!.id });
  const l = await lockChat(p.ak, 1, await older()), { sealed: { name: _, ...rest }, pub } = l; await w.t.ok(a, 'keys.seal', { params: { name: 'chat' }, body: { ...rest, pub, proof: await chatProof(p.ak, p.keys.sealed, l) } }); assert.notEqual(pub, had.key); assert.equal((await chat(w, p.id)).key, pub);
  await w.t.ok(a, 'me.change', { body: { name: 'Maya Okafor' } }); assert.equal((await chat(w, p.id)).name, 'Maya Okafor');
});
test('someone from the older InFlite who hasn’t a key here yet has none to give, and is still told apart', async () => {
  const w = world(), theirs = w.gen1.add({ name: 'Ada', authAt: Date.now() }); await w.gen1.passkey(theirs, (await joining(w, 'Ada')).on); const { cookie } = await carryOn(w, theirs), a = await who(w, { cookie }); assert.deepEqual(await chat(w, a.account), { key: null, name: 'Ada', handle: 'maya', gen1: theirs.id });
});
test('the older InFlite not answering, or taking its time, keeps nobody out of Chat', async () => {
  const w = world(), p = await join(w); w.gen1.down = true; const down = await chat(w, p.id); assert.equal(down.key, p.keys.keys.box); assert.equal('handle' in down, false);
  let free = () => {}; const slow = world(), q = await join(slow), answers = slow.gen1.fetch; slow.gen1.fetch = async (...x) => { await new Promise<void>((ok) => { free = ok; }); return answers(...x); }; const t = Date.now(), r = await chat(slow, q.id); free(); assert.equal('handle' in r, false); assert.ok(Date.now() - t < 4000);
  const none = world({ gen1: false }), n = await join(none); assert.deepEqual(await chat(none, n.id), { key: n.keys.keys.box, kem: n.keys.keys.kem, name: 'Maya' });
});
test('only the front door can ask, and nobody who’s gone is given', async () => {
  const w = world(), p = await join(w), a = await who(w, p), ask = (actor: typeof a, account: string) => refused(w.t.call(actor, 'keys.chat', { params: { account } })); assert.equal(await ask(a, p.id), 'not_found', 'not even for oneself'); assert.equal(await ask(web('acc_nobody'), 'acc_nobody'), 'not_found');
  await w.db.prepare('UPDATE accounts SET gone = 1 WHERE id = ?').bind(p.id).run(); assert.equal(await ask(web(p.id), p.id), 'not_found');
});
test('a key brought while the older InFlite is still being asked is the one that’s given, and so is a new name', async () => {
  const w = world(), p = await join(w), a = await who(w, p), answers = w.gen1.fetch; let free = () => {}; const asked = new Promise<void>((is) => { w.gen1.fetch = async (...x) => { is(); await new Promise<void>((ok) => { free = ok; }); return answers(...x); }; }), r = chat(w, p.id); await asked;
  const { sealed: { name: _, ...rest }, pub } = await lockChat(p.ak, 1, await older()); await w.db.prepare("INSERT INTO sealed (account, name, iv, box, epoch, pub) VALUES (?, 'chat', ?, ?, 1, ?)").bind(p.id, rest.iv, rest.box, pub).run(); await w.db.prepare("UPDATE accounts SET name = 'Maya Okafor' WHERE id = ?").bind(p.id).run(); free(); const { key, name } = await r; assert.deepEqual([key, name], [pub, 'Maya Okafor']);
});
