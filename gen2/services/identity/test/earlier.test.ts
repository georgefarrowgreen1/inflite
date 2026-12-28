// Starting again with a new account key when nothing opens the one there is, and the earlier one: kept, brought back beside the new one, or put in its place.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { carried, joinText, joinWas, lockNote, lockSecret, newAccountKey, newKeys, newRecoveryKey, openKeys, openNote, openPasskey, openRecovery, openSecret, openTo, openWas, proveOpened, recoveryHint, recoveryProof, renewKeys, renewalText, wrapPasskey, wrapRecovery, wrapTo, type Held, type Renewal, type Sealed } from '@inflite/crypto'; import type { Actor, Reply } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { sweep } from '../src/sweep.ts'; import { Authenticator } from './support/authenticator.ts'; import { ago, DAY, help, nowOn, owner, parts, says, told, use } from './support/owner.ts';
import { asking, confirm, cookieOf, did, join, refused, signIn, trust, who, world, type Person, type World, twoOf } from './support/people.ts';

const run = (w: World, sql: string, ...v: unknown[]) => w.db.prepare(sql).bind(...v).run(), got = (w: World, a: Actor) => w.t.ok(a, 'keys.get'), codeOf = (r: Reply) => r.ok ? 'fine' : r.error.code;
const system = testActor({ account: 'acc_inflite', via: 'system', access: '', fresh: false }), due = async (w: World) => { const r = await w.t.call(system, 'identity.due'); if (!r.ok) throw new Error(r.error.code); return { tell: r.tell ?? [], letters: (r.body as { letters?: { to: string; kind: string; values: Record<string, string> }[] }).letters ?? [] }; };
const everything = async (w: World) => JSON.stringify(await Promise.all(['accounts', 'wraps', 'sealed', 'old_keys', 'recoveries', 'qr', 'events', 'sessions', 'backs'].map(async (t) => (await w.db.prepare(`SELECT * FROM ${t}`).all()).results)));
const ask = (n: number) => new Uint8Array(32).fill(n), sealAsk = async (w: World, a: Actor, k: Held, n: number) => { const { name: _, ...body } = await lockSecret(k.ak, k.epoch, 'ask', ask(n)); await w.t.ok(a, 'keys.seal', { params: { name: 'ask' }, body }); };
/** Maya with a key, something in Ask's memory, and nobody here for `last`; and Ada, who runs it. */
async function place(last = 40 * DAY) {
  const w = world(), ada = await owner(w), p = await join(w), a = await who(w, p), key: Held = { ak: p.ak, epoch: 1, sealed: [] }; await sealAsk(w, a, key, 5); key.sealed = (await got(w, a)).sealed;
  await run(w, 'UPDATE sessions SET seen = ?1, created = ?1 WHERE account = ?2', ago(last), p.id); return { w, ada, p, a, key };
}
/** In again with a link, a passkey made since, and confirmed with it. */
async function back(w: World, ada: { sys: Actor }, p: Person) {
  const h = await help(w, ada.sys, p.id), [id, code] = parts(h.url!); await nowOn(w, id); const r = await use(w, id, code); await did(Promise.resolve(r)); const cookie = cookieOf(r), on = new Authenticator(), a = await who(w, { cookie }), s = await w.t.ok(a, 'passkey.start', { body: {} }), c = await on.make(s.options), passkey = c.id as string;
  await w.t.ok(a, 'passkey.finish', { body: { ceremony: s.ceremony, credential: c } }); await confirm(w, { cookie, on }); return { cookie, on, passkey, a: await who(w, { cookie }) };
}
type Here = Awaited<ReturnType<typeof back>>;
/** A new key, at the number after the one there is. */
async function anew(w: World, h: Here) {
  const epoch = (await got(w, h.a)).epoch + 1, ak = newAccountKey(), k = await newKeys(ak, epoch), { code } = await newRecoveryKey(), key: Held = { ak, epoch, sealed: k.sealed };
  return { key, keys: k, code, body: { again: true as const, keys: k.keys, wraps: [await wrapPasskey(ak, epoch, h.passkey, await h.on.prf(h.passkey)), await wrapRecovery(ak, epoch, code)], sealed: k.sealed } };
}
const start = (w: World, a: Actor, body: object) => w.t.call(a, 'keys.start', { body: body as never });
/** The device that has both open. */
async function joining(now: Held, then: Held, o: { now?: CryptoKeyPair; then?: CryptoKeyPair } = {}) {
  const was = await joinWas(now, then), [a, b] = await Promise.all([openKeys(now.ak, now.sealed), openKeys(then.ak, then.sealed)]), kem = await carried(b), text = await joinText(then.epoch, now.epoch, was, now.sealed.find((s) => s.name === 'was') ?? null, kem.kem);
  return { epoch: then.epoch, was, ...kem, proofs: { now: await proveOpened(o.now ?? a.sign, text), then: await proveOpened(o.then ?? b.sign, text) } };
}
const bring = (w: World, a: Actor, body: object) => w.t.call(a, 'keys.join', { body: body as never });
/** Made from the earlier key, to go over the present one. */
async function taking(then: Held, present: number, p: Pick<Here, 'passkey' | 'on'>, sign?: CryptoKeyPair) {
  const n = await renewKeys(then.ak, then.epoch, then.sealed, present + 1), { code } = await newRecoveryKey(), all: Renewal = { from: then.epoch, others: false, keys: n.keys, chat: n.chat, ...(n.kem ? { kem: n.kem } : {}), sealed: n.sealed, wraps: [await wrapPasskey(n.ak, n.epoch, p.passkey, await p.on.prf(p.passkey)), await wrapRecovery(n.ak, n.epoch, code)] };
  return { n, code, body: { ...all, over: true as const, proof: await proveOpened(sign ?? (await openKeys(then.ak, then.sealed)).sign, await renewalText(all)) } };
}
const over = (w: World, a: Actor, body: object) => w.t.call(a, 'keys.replace', { body: body as never }), byCode = async (w: World, code: string) => w.t.call(null, 'recover.start', { body: { account: await recoveryHint(code), by: 'recovery', proof: await recoveryProof(code) } });
const note = (k: Held, id: string, body: string) => lockNote(k.ak, k.epoch, { id, title: '', body });

test('started again, then brought back: every sealed note, old message and memory opens, and so does what was made between', async () => {
  const { w, ada, p, key } = await place(), old = await note(key, 'itm_1', 'from before'), before = await wrapTo(ask(1), 1, 'device', 'a message', p.keys.keys.box), h = await back(w, ada, p), x = await anew(w, h), r = await start(w, h.a, x.body); assert.equal(codeOf(r), 'fine');
  assert.ok(told(r, p.id).some((t) => t.title === 'Your account was started with a new key' && t.url === '/settings/recovery')); const now = await got(w, h.a), me = await w.t.ok(h.a, 'me.get'); assert.deepEqual([now.epoch, now.keys, me.has.earlier, me.has.recovery, now.wraps.length, now.sealed.map((s) => s.name)], [2, twoOf(x.keys.keys), true, true, 2, ['box', 'kem', 'sign']]);
  await sealAsk(w, h.a, x.key, 6); x.key.sealed = (await got(w, h.a)).sealed; const mid = await note(x.key, 'itm_2', 'between'), between = await wrapTo(ask(2), 1, 'device', 'another', x.keys.keys.box); await assert.rejects(openNote(x.key.ak, old, 'itm_1'));
  // (all of the earlier one's there to be opened, and never how its recovery key gets somebody in)
  const { earlier } = await w.t.ok(h.a, 'keys.earlier'); assert.ok(earlier); assert.deepEqual([earlier.epoch, earlier.keys, earlier.wraps.map((y) => y.kind).sort()], [1, twoOf(p.keys.keys), ['passkey', 'recovery']]); assert.ok(!JSON.stringify(earlier).includes('proof')); assert.ok(Math.abs(Date.parse(earlier.until) - Date.now() - 30 * DAY) < 60e3);
  assert.deepEqual(await openPasskey(earlier.wraps.find((y) => y.kind === 'passkey')!, await p.on.prf(p.passkey)), p.ak); const then: Held = { ak: await openRecovery(earlier.wraps.find((y) => y.kind === 'recovery')!, p.recovery), epoch: 1, sealed: earlier.sealed as Sealed[] };
  assert.equal(codeOf(await bring(w, h.a, await joining(x.key, then))), 'fine'); const all = await got(w, h.a), was = await openWas(x.key.ak, all.sealed as Sealed[]); assert.deepEqual([all.epoch, all.keys, all.wraps.length, (await w.t.ok(h.a, 'keys.earlier')).earlier, (await w.t.ok(h.a, 'me.get')).has.earlier], [2, twoOf(x.keys.keys), 2, null, undefined]);
  assert.equal((await openNote(was.ak(1)!, old, 'itm_1')).body, 'from before'); assert.equal((await openNote(x.key.ak, mid, 'itm_2')).body, 'between'); const kept = await openKeys(x.key.ak, all.sealed as Sealed[]);
  assert.deepEqual(await openTo(before, was.box[0]!.privateKey), ask(1)); assert.deepEqual(await openTo(between, kept.box.privateKey), ask(2)); assert.deepEqual([...await openSecret(x.key.ak, all.sealed.find((s) => s.name === 'ask') as Sealed)], [...ask(6)]); assert.deepEqual(was.ask.map((b) => [...b]), [[...ask(5)]]);
  assert.equal((await says(w, p.id))[0], 'Brought your earlier key back'); assert.equal(codeOf(await byCode(w, p.recovery)), 'cannot', 'its recovery key goes with it'); assert.equal(codeOf(await byCode(w, x.code)), 'fine');
  // (and it all goes on into the next one)
  const next = await renewKeys(x.key.ak, 2, all.sealed as Sealed[]), on = await openWas(next.ak, next.sealed); assert.deepEqual(on.ak(1), new Uint8Array(p.ak)); assert.equal(on.ask.length, 1); assert.equal(on.box.length, 2);
});
test('it wasn’t me: the earlier key’s back at a new number, everyone else is out, and theirs is put aside in turn', async () => {
  const { w, ada, p, a, key } = await place(), h = await back(w, ada, p), x = await anew(w, h); await did(start(w, h.a, x.body)); await sealAsk(w, h.a, x.key, 9);
  // (Maya's own device, signed in all along: it never forgot the key it had)
  await confirm(w, p); const mine = await who(w, p); assert.equal((await w.t.ok(mine, 'me.get')).has.earlier, true); assert.ok(await w.t.ok(mine, 'access.notme')); assert.equal((await w.t.ok(null, 'actor.resolve', { body: { cookie: h.cookie } })).actor, null);
  const t = await taking(key, 2, p); assert.equal(codeOf(await over(w, mine, t.body)), 'fine'); const now = await got(w, mine), ak = await openPasskey(now.wraps.find((y) => y.kind === 'passkey')!, await p.on.prf(p.passkey)); assert.deepEqual([now.epoch, now.keys, ak, now.wraps.map((y) => y.kind).sort()], [3, twoOf(t.n.keys), t.n.ak, ['passkey', 'recovery']]);
  const o = await openKeys(ak, now.sealed as Sealed[]); assert.deepEqual(o.chatJwk, (await openKeys(p.ak, p.keys.sealed)).chatJwk, 'the same conversations'); assert.deepEqual([...await openSecret(ak, now.sealed.find((s) => s.name === 'ask') as Sealed)], [...ask(5)]); assert.deepEqual((await openWas(ak, now.sealed as Sealed[])).ak(1), new Uint8Array(p.ak));
  const { earlier } = await w.t.ok(mine, 'keys.earlier'); assert.deepEqual([earlier?.epoch, earlier?.keys, earlier?.wraps.every((y) => y.left)], [2, twoOf(x.keys.keys), true]); assert.equal(codeOf(await byCode(w, x.code)), 'cannot', 'whoever it was can’t come back with the key they wrote down'); assert.equal(codeOf(await signIn(w, h.on)), 'not_found');
  assert.equal(codeOf(await byCode(w, t.code)), 'fine'); assert.equal(codeOf(await byCode(w, p.recovery)), 'cannot'); assert.equal(codeOf(await over(w, mine, t.body)), 'not_found', 'once'); assert.equal((await w.t.ok(a, 'me.get')).has.renew, false);
});
test('with another device used this month it waits a day, tells all of them, and any can stop it', async () => {
  const { w, ada, p, a } = await place(3 * DAY); await run(w, "UPDATE accounts SET email = 'maya@home.example' WHERE id = ?", p.id); const h = await back(w, ada, p); await due(w); const x = await anew(w, h), was = await everything(w).then((s) => JSON.parse(s).slice(0, 4)), r = await start(w, h.a, x.body);
  assert.ok(!r.ok); assert.deepEqual([r.error.code, r.error.field], ['busy', 'ready']); assert.match(r.error.message, /^This account was used on another device in the last month, so there’s a day’s wait\. You can start with a new key from \w+ at \d\d:\d\d\.$/); assert.ok(Math.abs(r.error.retry! - 86400) < 60); assert.deepEqual(JSON.parse(await everything(w)).slice(0, 4), was, 'nothing’s changed');
  const said = await due(w), [tell] = said.tell.filter((t) => t.account === p.id); assert.match(`${tell!.title}. ${tell!.body}`, /^Someone wants to start your account with a new key\. They can from \w+ at \d\d:\d\d\. If it isn’t you, open this and stop it\.$/); assert.equal(tell!.url, '/settings/access'); assert.deepEqual(said.letters.map((l) => [l.to, l.kind, l.values.key]), [['maya@home.example', 'back-made', 'yes']]);
  // (asked again it's the same day, and nobody's told twice)
  const again = await start(w, h.a, (await anew(w, h)).body); assert.ok(!again.ok && again.error.code === 'busy' && again.error.retry! <= r.error.retry!); assert.deepEqual(await due(w), { tell: [], letters: [] }); const { held } = await w.t.ok(a, 'access.list'); assert.deepEqual(held!.map((y) => [y.how, y.by]), [['key', 'A new phone']]);
  // (an hour before it's said once more, and when it's time it's done)
  await run(w, 'UPDATE notices SET at = 1 WHERE tag = ?', `soon-${held![0]!.id}`); assert.deepEqual((await due(w)).tell.map((t) => t.title), ['In an hour, someone can start your account with a new key']); await nowOn(w, held![0]!.id); assert.equal(codeOf(await start(w, h.a, x.body)), 'fine'); assert.equal((await got(w, a)).epoch, 2); assert.deepEqual((await w.t.ok(a, 'access.list')).held, []); assert.ok(await who(w, p), 'nobody’s signed out by it');
  // (stopped, by a device that's only signed in)
  const q = await place(3 * DAY), g = await back(q.w, q.ada, q.p); await due(q.w); const y = await anew(q.w, g); assert.equal(await refused(start(q.w, g.a, y.body)), 'busy'); const id = (await q.w.t.ok(q.a, 'access.list')).held![0]!.id; await q.w.t.ok(q.a, 'recover.refuse', { params: { id } }); assert.deepEqual(await due(q.w), { tell: [], letters: [] }, 'nor is it said once it’s over'); assert.equal((await got(q.w, q.a)).epoch, 1);
});
test('ending the other sign-ins first doesn’t save the wait, and nor does being the only one left', async () => {
  const { w, ada, p } = await place(3 * DAY), h = await back(w, ada, p); await w.t.ok(h.a, 'access.notme'); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) AS n FROM sessions WHERE account = ?', p.id))!.n, 1); const a = { ...h.a, fresh: true }; assert.equal(await refused(start(w, a, (await anew(w, h)).body)), 'busy');
});
test('stopping it ends the sign-in that asked', async () => {
  const { w, ada, p, a } = await place(3 * DAY), h = await back(w, ada, p); assert.equal(await refused(start(w, h.a, (await anew(w, h)).body)), 'busy'); const id = (await w.t.ok(a, 'access.list')).held![0]!.id; await w.t.ok(a, 'recover.refuse', { params: { id } });
  assert.equal((await w.t.ok(null, 'actor.resolve', { body: { cookie: h.cookie } })).actor, null); assert.deepEqual((await w.t.ok(a, 'access.list')).held, []); await nowOn(w, id); const { body } = await anew(w, { ...h, a }); assert.equal(await refused(start(w, h.a, { ...body, wraps: body.wraps.filter((x) => x.kind === 'recovery') })), 'not_allowed'); assert.equal((await got(w, a)).epoch, 1);
  // (whoever asked can change their own mind, and stays in)
  const h2 = await back(w, ada, p); assert.equal(await refused(start(w, h2.a, (await anew(w, h2)).body)), 'busy'); await w.t.ok(h2.a, 'recover.refuse', { params: { id: (await w.t.ok(h2.a, 'access.list')).held![0]!.id } }); assert.ok(await who(w, h2)); assert.equal(codeOf(await signIn(w, h2.on)), 'fine');
});
test('stopped, whoever asked can’t come straight back with the passkey they made; whatever it says it holds', async () => {
  const { w, ada, p, a } = await place(3 * DAY), h = await back(w, ada, p); assert.equal(await refused(start(w, h.a, (await anew(w, h)).body)), 'busy'); const more = await signIn(w, h.on); assert.equal(codeOf(more), 'fine'); const stop = async () => w.t.ok(a, 'recover.refuse', { params: { id: (await w.t.ok(a, 'access.list')).held![0]!.id } }); await stop();
  assert.equal((await w.t.ok(null, 'actor.resolve', { body: { cookie: cookieOf(more) } })).actor, null, 'wherever else it had signed in'); assert.equal(codeOf(await signIn(w, h.on)), 'not_found'); assert.ok(await who(w, p)); assert.ok(await w.row('SELECT 1 FROM passkeys WHERE id = ?', p.passkey), 'and only that one');
  const g = await back(w, ada, p); assert.equal(await refused(start(w, g.a, (await anew(w, g)).body)), 'busy'); const own = await wrapPasskey(p.ak, 1, g.passkey, await g.on.prf(g.passkey)); await w.t.ok(g.a, 'keys.wrap', { params: { id: own.id }, body: own }); const kept = await w.t.ok(a, 'token.make', { body: { name: 'From before', scopes: ['day:read'] } }); await run(w, 'UPDATE tokens SET created = 1 WHERE id = ?', kept.id); await w.t.ok(g.a, 'token.make', { body: { name: 'Theirs', scopes: ['day:read'] } });
  await stop(); assert.equal(codeOf(await signIn(w, g.on)), 'not_found', 'a copy it says is of the key proves nothing: anybody can put one there'); assert.equal(await w.row('SELECT 1 FROM wraps WHERE whose = ?', g.passkey), null); assert.ok(await who(w, p));
  assert.deepEqual((await w.db.prepare('SELECT name FROM tokens WHERE account = ?').bind(p.id).all<{ name: string }>()).results.map((t) => t.name), ['From before'], 'and a key it made to come back with is gone');
});
test('whoever asks may have signed everyone else out first: the letter stops it by itself, and once', async () => {
  const { w, ada, p } = await place(3 * DAY); await run(w, "UPDATE accounts SET email = 'maya@home.example' WHERE id = ?", p.id); const h = await back(w, ada, p); await w.t.ok(h.a, 'access.notme'); assert.equal(await refused(start(w, h.a, (await anew(w, h)).body)), 'busy'); const { letters: [l] } = await due(w), [id, stop] = parts(`#${l!.values.stop}`); assert.ok(Date.parse(l!.values.ready!) > Date.now() + DAY - 60e3); assert.equal(l!.values.zone, 'Europe/London');
  await w.t.ok(null, 'signin.stop', { params: { id }, body: { stop: `${stop}x` } }); assert.ok(await who(w, h)); await w.t.ok(null, 'signin.stop', { params: { id }, body: { stop } }); assert.equal((await w.t.ok(null, 'actor.resolve', { body: { cookie: h.cookie } })).actor, null); assert.equal(codeOf(await signIn(w, h.on)), 'not_found'); assert.ok((await says(w, p.id))[0]!.startsWith('Someone being let in as you was stopped'));
});
test('the sign-in that asked has ended by itself: nobody’s told that it’s still to come', async () => {
  const { w, ada, p, a } = await place(3 * DAY); await run(w, "UPDATE accounts SET email = 'maya@home.example' WHERE id = ?", p.id); const h = await back(w, ada, p); await due(w); assert.equal(await refused(start(w, h.a, (await anew(w, h)).body)), 'busy'); await w.t.ok(a, 'access.end', { params: { id: h.a.access } });
  await run(w, "UPDATE notices SET at = 1 WHERE tag LIKE 'soon-%'"); const said = await due(w); assert.deepEqual([said.tell.filter((t) => t.account === p.id && /new key/.test(t.title)), said.letters], [[], []]); assert.deepEqual((await w.t.ok(a, 'access.list')).held, []);
});
test('started again twice: both are kept and given, the one that can be used and runs out first ahead of the rest', async () => {
  const { w, ada, p, key } = await place(), h = await back(w, ada, p), x = await anew(w, h); await did(start(w, h.a, x.body)); const y = await anew(w, h); await did(start(w, h.a, y.body)); await run(w, 'UPDATE sessions SET passkey = NULL WHERE id = ?', h.a.access); const list = async () => { const r = await w.t.ok(h.a, 'keys.earlier'); return [r.earlier?.epoch, r.others?.map((e) => e.epoch)]; };
  assert.deepEqual(await list(), [1, [2]]); await run(w, 'UPDATE sessions SET passkey = ? WHERE id = ?', h.passkey, h.a.access); assert.deepEqual(await list(), [2, [1]], 'what the passkey used here opens comes first');
  // (one that nobody can use any more hides nothing)
  await run(w, "UPDATE old_keys SET body = json_set(body, '$.wraps', json('[]')) WHERE epoch = 1"); await run(w, 'UPDATE sessions SET passkey = NULL WHERE id = ?', h.a.access); assert.deepEqual(await list(), [2, [1]]);
  assert.equal(codeOf(await bring(w, h.a, await joining(y.key, key))), 'fine'); assert.deepEqual(await list(), [2, undefined]);
});
test('only a sign-in made by a way back may ask', async () => {
  const { w, ada, p } = await place(); await confirm(w, p); const mine = { ...await who(w, p), fresh: true }, h0 = { cookie: p.cookie, on: p.on, passkey: p.passkey, a: mine }; const body = (await anew(w, h0)).body, was = await everything(w); assert.equal(await refused(start(w, mine, body)), 'not_allowed'); assert.equal(await refused(start(w, mine, { ...body, again: undefined })), 'changed_elsewhere', 'nor by not saying it’s again'); assert.equal(await everything(w), was);
  // (let back in, but nothing's been confirmed since; or with a passkey it didn't make)
  const h = await back(w, ada, p), b = (await anew(w, h)).body; assert.equal(await refused(start(w, { ...h.a, fresh: false }, b)), 'confirm'); await run(w, 'UPDATE sessions SET passkey = NULL WHERE id = ?', h.a.access); assert.equal(await refused(start(w, h.a, b)), 'not_allowed'); await run(w, 'UPDATE sessions SET passkey = ? WHERE id = ?', p.passkey, h.a.access); assert.equal(await refused(start(w, h.a, b)), 'not_allowed'); assert.equal((await got(w, h.a)).epoch, 1);
});
test('signed by the wrong earlier key: nothing changes', async () => {
  const { w, ada, p, key } = await place(), h = await back(w, ada, p), x = await anew(w, h); await did(start(w, h.a, x.body)); const tom = await join(w, 'Tom'), was = await everything(w), good = await joining(x.key, key), mine = (await openKeys(x.key.ak, x.key.sealed)).sign;
  for (const [what, body] of [['someone else’s', await joining(x.key, key, { then: tom.keys.sign })], ['the present one twice', await joining(x.key, key, { then: mine })], ['the earlier one twice', await joining(x.key, key, { now: p.keys.sign })], ['another `was`', { ...good, was: await joinWas(x.key, key) }]] as const) assert.equal(codeOf(await bring(w, h.a, body)), 'not_allowed', what);
  for (const [body, code] of [[{ ...good, epoch: 2 }, 'not_found'], [{ ...good, was: { ...good.was, name: 'ask' } }, 'bad_request'], [{ ...good, was: { ...good.was, epoch: 1 } }, 'changed_elsewhere']] as const) assert.equal(codeOf(await bring(w, h.a, body)), code); assert.equal(codeOf(await bring(w, { ...h.a, fresh: false }, good)), 'confirm');
  const t = await taking(key, 2, h); for (const [what, body, code] of [['the present key', (await taking(key, 2, h, mine)).body, 'not_allowed'], ['someone else’s', (await taking(key, 2, h, tom.keys.sign)).body, 'not_allowed'], ['not said to be the earlier one', { ...t.body, over: undefined }, 'changed_elsewhere'], ['a number that’s been used', (await taking(key, 1, h)).body, 'changed_elsewhere']] as const) assert.equal(codeOf(await over(w, h.a, body)), code, what);
  assert.equal(await everything(w), was);
  // (made from a `was` that's been changed since, it would take the change back)
  const next = await joinWas(x.key, { ...key, epoch: 1 }); await run(w, "INSERT INTO sealed (account, name, iv, box, epoch) VALUES (?, 'was', ?, ?, 2)", p.id, next.iv, next.box); assert.equal(codeOf(await bring(w, h.a, good)), 'not_allowed'); x.key.sealed = (await got(w, h.a)).sealed as Sealed[]; assert.equal(codeOf(await bring(w, h.a, await joining(x.key, key))), 'fine');
});
test('the batch fails half-way: the old rows are as they were', async () => {
  const { w, ada, p, key } = await place(), tom = await join(w, 'Tom'); await trust(w, tom, p); const h = await back(w, ada, p), x = await anew(w, h), stop = (say: string) => w.db.exec(`CREATE TRIGGER full BEFORE INSERT ON events WHEN NEW.say = '${say}' BEGIN SELECT RAISE(ABORT, 'full'); END`);
  const holds = async (say: string, go: () => Promise<Reply>) => { const was = await everything(w); await stop(say); assert.notEqual(codeOf(await go()), 'fine', say); assert.equal(await everything(w), was, say); await w.db.exec('DROP TRIGGER full'); assert.equal(codeOf(await go()), 'fine', say); };
  await holds('Started again with a new account key', () => start(w, h.a, x.body)); const t = await taking(key, 2, h); await holds('Put a new key in place of one that wasn’t yours', () => over(w, h.a, t.body));
  const now: Held = { ak: t.n.ak, epoch: 3, sealed: (await got(w, h.a)).sealed as Sealed[] }, j = await joining(now, x.key); await holds('Brought your earlier key back', () => bring(w, h.a, j)); assert.deepEqual((await openWas(now.ak, (await got(w, h.a)).sealed as Sealed[])).ak(2), new Uint8Array(x.key.ak));
});
test('two at once: one starts again, and only once', async () => {
  const { w, ada, p } = await place(), h = await back(w, ada, p), both = [await anew(w, h), await anew(w, h)], r = await Promise.all(both.map((x) => start(w, h.a, x.body))); assert.deepEqual(r.map(codeOf).sort(), ['changed_elsewhere', 'fine']); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) AS n FROM old_keys'))!.n, 1);
});
test('signed out, with only the printed key: in, and asked which it was', async () => {
  const { w, ada, p, key } = await place(), h = await back(w, ada, p), x = await anew(w, h); await did(start(w, h.a, x.body)); const r = await byCode(w, p.recovery), s = await did<{ id: string; secret: string; wrap: Parameters<typeof openRecovery>[0]; sealed: Sealed[] }>(Promise.resolve(r)); assert.ok(told(r, p.id).some((t) => t.title === 'Your earlier recovery key was used')); assert.equal(s.wrap.epoch, 1); assert.deepEqual(await openRecovery(s.wrap, p.recovery), p.ak);
  const on = new Authenticator(), params = { id: s.id }, sign = (await openKeys(p.ak, s.sealed)).sign; assert.equal(await refused(w.t.call(null, 'recover.passkey', { params, body: { secret: s.secret, proof: await proveOpened(x.keys.sign, s.id) } })), 'not_allowed', 'the present key isn’t the one that was opened');
  const m = await w.t.ok(null, 'recover.passkey', { params, body: { secret: s.secret, proof: await proveOpened(sign, s.id) } }), c = await on.make(m.options), passkey = c.id as string, f = await w.t.call(null, 'recover.finish', { params, body: { secret: s.secret, ceremony: m.ceremony, credential: c, wrap: await wrapPasskey(p.ak, 1, passkey, await on.prf(passkey)), device: 'A borrowed laptop' } }), { me } = await did<{ me: { epoch: number; fresh: boolean; has: { earlier?: true } } }>(Promise.resolve(f)); assert.deepEqual([me.epoch, me.fresh, me.has.earlier], [2, true, true]);
  // (the present one is as it was, and the passkey they've just made opens the earlier until they've said)
  const mine = await who(w, { cookie: cookieOf(f) }), now = await got(w, mine); assert.deepEqual([now.epoch, now.wraps.some((y) => y.for === passkey)], [2, false]); const { earlier } = await w.t.ok(mine, 'keys.earlier'), y = earlier!.wraps.find((z) => z.for === passkey)!; assert.deepEqual(await openPasskey(y, await on.prf(passkey)), p.ak); assert.equal(y.left, undefined);
  assert.equal(codeOf(await over(w, mine, (await taking(key, 2, { passkey, on })).body)), 'fine'); assert.equal((await got(w, mine)).epoch, 3); assert.equal((await says(w, p.id)).filter((z) => z === 'Got back in with your earlier recovery key on A borrowed laptop').length, 1);
  assert.equal(codeOf(await byCode(w, (await newRecoveryKey()).code)), 'cannot');
});
test('someone who relied on them is told, isn’t counted as covered, and is again once it’s back', async () => {
  const { w, ada, p, key } = await place(), tom = await join(w, 'Tom'), t = await who(w, tom), wrap = await trust(w, tom, p), covered = async () => (await w.t.ok(t, 'me.get')).has.trusted, listed = async () => (await w.t.ok(t, 'access.list')).access.find((y) => y.id === wrap.id)?.detail; assert.equal(await covered(), 1);
  const h = await back(w, ada, p), x = await anew(w, h), r = await start(w, h.a, x.body); assert.deepEqual(told(r, tom.id).map((y) => [y.title, y.body, y.url]), [['Maya has a new key', 'Maya can’t help you back in just now. Choose them again in Settings.', '/settings/recovery']]); assert.equal(await covered(), 0); assert.equal(await listed(), 'Has a new key, and can’t help just now. Choose them again');
  // (nor is she asked, since she couldn't, and nothing Tom adds throws hers away)
  await asking(w, 'Tom'); assert.deepEqual((await w.t.ok(h.a, 'recover.asks')).asks, []); const rec = await newRecoveryKey(), rw = await wrapRecovery(tom.ak, 1, rec.code); await confirm(w, tom); await w.t.ok(await who(w, tom), 'keys.wrap', { params: { id: rw.id }, body: rw }); assert.ok(await listed());
  const b = await bring(w, h.a, await joining(x.key, key)); assert.equal(codeOf(b), 'fine'); assert.deepEqual(told(b, tom.id).map((y) => y.title), ['Maya can help you back in again']); assert.equal(await covered(), 1); const was = await openWas(x.key.ak, (await got(w, h.a)).sealed as Sealed[]); assert.deepEqual(await openTo(wrap, was.box[0]!.privateKey, { key: p.keys.keys.box, kems: was.kem }), tom.ak);
  assert.equal((await w.t.ok(h.a, 'recover.asks')).asks.length, 1);
});
test('it wasn’t me: whoever chose this person since is told someone else had what they locked, and those from before are covered again', async () => {
  const { w, ada, p, key } = await place(), tom = await join(w, 'Tom'), zoe = await join(w, 'Zoe'); await trust(w, tom, p); const h = await back(w, ada, p), x = await anew(w, h); await did(start(w, h.a, x.body)); const z = await wrapTo(zoe.ak, 1, 'trusted', p.id, x.keys.keys.box); await w.t.ok(await who(w, zoe), 'keys.wrap', { params: { id: z.id }, body: z });
  const r = await over(w, h.a, (await taking(key, 2, h)).body); assert.equal(codeOf(r), 'fine'); assert.deepEqual([tom, zoe].map((y) => told(r, y.id).map((t) => t.title)), [['Maya can help you back in again'], ['Someone else may have had Maya’s key']]); const has = async (y: Person) => { const m = await w.t.ok(await who(w, y), 'me.get'); return [m.has.trusted, m.has.renew]; }; assert.deepEqual([await has(tom), await has(zoe)], [[1, false], [0, true]]);
});
test('“this wasn’t me” keeps a helper who can’t open it only when there’s nobody else, and doesn’t say they can', async () => {
  const { w, ada, p } = await place(), tom = await join(w, 'Tom'); await trust(w, tom, p); const h = await back(w, ada, p); await did(start(w, h.a, (await anew(w, h)).body)); await run(w, "DELETE FROM wraps WHERE account = ? AND kind <> 'trusted'", tom.id); await confirm(w, tom); const r = await w.t.ok(await who(w, tom), 'access.notme'); assert.equal(r.trusted, undefined); assert.equal((await got(w, await who(w, tom))).wraps.length, 1);
});
test('after 30 days it’s gone, and nothing else is', async () => {
  const { w, ada, p, key } = await place(), h = await back(w, ada, p), x = await anew(w, h); await did(start(w, h.a, x.body)); const was = await got(w, h.a); await run(w, 'UPDATE old_keys SET until = ?', Date.now() - 1); assert.equal((await w.t.ok(h.a, 'keys.earlier')).earlier, null); assert.equal((await w.t.ok(h.a, 'me.get')).has.earlier, undefined);
  assert.equal(codeOf(await bring(w, h.a, await joining(x.key, key))), 'not_found'); assert.equal(codeOf(await over(w, h.a, (await taking(key, 2, h)).body)), 'not_found'); assert.equal(codeOf(await byCode(w, p.recovery)), 'cannot'); await sweep(w.env, Date.now()); assert.equal(await w.row('SELECT * FROM old_keys'), null); assert.deepEqual(await got(w, h.a), was);
});
test('once it’s gone, so is what someone relied on them for: nothing could open it, and an older version would take it for a way in', async () => {
  const { w, ada, p } = await place(), tom = await join(w, 'Tom'), zoe = await join(w, 'Zoe'), t = await who(w, tom), wrap = await trust(w, tom, p), other = await trust(w, tom, zoe); const h = await back(w, ada, p), x = await anew(w, h); await did(start(w, h.a, x.body)); const has = async () => (await w.db.prepare("SELECT id FROM wraps WHERE account = ? AND kind = 'trusted' ORDER BY created, id").bind(tom.id).all<{ id: string }>()).results.map((y) => y.id).sort();
  await sweep(w.env, Date.now()); assert.deepEqual(await has(), [wrap.id, other.id].sort(), 'kept as long as it may open again'); await run(w, 'UPDATE old_keys SET until = ?', Date.now() - 1); for (let i = 0; i < 2; i++) await sweep(w.env, Date.now()); assert.deepEqual(await has(), [other.id]);
  assert.ok(!(await w.t.ok(t, 'access.list')).access.some((y) => y.id === wrap.id)); assert.equal((await w.db.prepare("SELECT count(*) AS n FROM events WHERE account = ? AND say = 'Maya can’t help you back in any more'").bind(tom.id).first<number>('n')), 1);
});
test('their copy of everything has the earlier key too, and never how it gets somebody in', async () => {
  const { w, ada, p } = await place(), h = await back(w, ada, p); await did(start(w, h.a, (await anew(w, h)).body)); const all = await w.t.ok(testActor({ account: p.id, via: 'system', access: '', fresh: false }), 'identity.export') as { earlierKeys: { epoch: number; wraps: object[] }[] }; assert.deepEqual([all.earlierKeys.length, all.earlierKeys[0]!.wraps.length], [1, 2]); assert.ok(!/proof/.test(JSON.stringify(all.earlierKeys)));
});
