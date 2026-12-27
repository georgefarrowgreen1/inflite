// Replacing the account key as a device does it, against the real identity and core services: stopped after every step and begun
// again, two devices at once, a device that was ended, and everything that was sealed before.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { mineOf, lockNote, newRecoveryKey, noteEpoch, openKeys, openNote, openPasskey, openRecovery, openTo, openWas, wrapTo, wrapPasskey } from '@inflite/crypto'; import type { Actor } from '@inflite/contract'; import { newId } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers as coreHandlers } from '../../services/core/src/handlers.ts'; import { envWith } from '../../services/core/test/scene.ts'; import { join, signIn, trust, who, world, type Person, type World } from '../../services/identity/test/support/people.ts';
import { openWithKey, renewNotes, renewal, type Key, type Notes } from '../src/parts/renew.ts';

/** Something locked to who they were before, with the keys the new one kept. */
const openAs = async (x: Parameters<typeof openTo>[0], k: Key) => { const was = await openWas(k.ak, k.sealed), pair = was.box[0]!; return openTo(x, pair.privateKey, { key: (await mineOf(pair)).key, kems: was.kem }); };
type Core = ReturnType<typeof tester<'core', object>>;
const place = async () => { const w = world(), core = tester('core', coreHandlers as never, envWith() as never) as unknown as Core, p = await join(w), a = await who(w, p); return { w, core, p, a, key: { ak: p.ak, epoch: 1, sealed: p.keys.sealed } as Key }; };
/** Writes a sealed note with a key, whoever's it is. */
async function note(core: Core, a: Actor, k: Pick<Key, 'ak' | 'epoch'>, body: string) { const id = newId('itm'); await core.ok(a, 'items.make', { body: { id, type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: await lockNote(k.ak, k.epoch, { id, title: body, body }) } } as never }); return id; }
const all = async (core: Core, a: Actor) => (await core.ok(a, 'items.list', { query: { type: 'document' } })).items.map((i) => ({ id: i.id, version: i.version, sealed: (i.data as { sealed: string }).sealed }));
class Stopped extends Error {}
/** A device: its own copy of the notes, and somewhere it stops. */
function device(core: Core, a: Actor, stop = Infinity): Notes & { changed: number } {
  let have: Awaited<ReturnType<typeof all>> = [], n = 0; const step = () => { if (++n > stop) throw new Stopped(); };
  const d = { changed: 0, on: () => true, pause: async () => { step(); }, async fetch() { step(); have = await all(core, a); }, async all() { step(); return have; },
    async change(id: string, version: number, sealed: string) { step(); const r = await core.call(a, 'items.change', { params: { id }, body: { version, data: { sealed } } as never }); step(); if (!r.ok) { if (r.error.code === 'changed_elsewhere') return 'moved' as const; throw new Error(r.error.message); } d.changed++; return 'done' as const; } }; return d;
}
const passkeyOf = async (p: Person) => ({ id: p.passkey, prf: await p.on.prf(p.passkey) });
/** A device that has only its passkey, after whatever happened. */
async function comesBack(w: World, a: Actor, p: Person): Promise<Key> { const { wraps, sealed } = await w.t.ok(a, 'keys.get'), m = wraps.find((x) => x.kind === 'passkey' && x.for === p.passkey)!, ak = await openPasskey(m, await p.on.prf(p.passkey)); await openKeys(ak, sealed); return { ak, epoch: m.epoch, sealed }; }
const reads = async (core: Core, a: Actor, k: Key, want: string[]) => { const got = []; for (const n of await all(core, a)) got.push((await openWithKey(k, n.sealed, n.id)).body); assert.deepEqual(got.sort(), [...want].sort()); };

test('stopped after any step at all, and begun again on another device: every note opens throughout, and ends sealed with the new key', async () => {
  const bodies = ['one', 'two', 'three'];
  for (let stop = 0; ; stop++) {
    const { w, core, p, a, key } = await place(); for (const b of bodies) await note(core, a, key, b); let done = false;
    // (before it's sent, and once it's done but the answer's lost: those are the first two places to stop)
    const { code } = await newRecoveryKey(), { next, body } = await renewal(key, await passkeyOf(p), code, false); if (stop === 0) { assert.deepEqual((await comesBack(w, a, p)).epoch, 1); await reads(core, a, key, bodies); continue; }
    await w.t.ok(a, 'keys.replace', { body }); if (stop > 1) try { await renewNotes(next, device(core, a, stop - 2)); done = true; } catch (e) { if (!(e instanceof Stopped)) throw e; }
    const back = await comesBack(w, a, p); assert.deepEqual([back.epoch, back.ak], [2, next.ak]); await reads(core, a, back, bodies); const r = await renewNotes(back, device(core, a)); assert.deepEqual([r.left, r.shut], [0, 0]); await reads(core, a, back, bodies); for (const n of await all(core, a)) { assert.equal(noteEpoch(n.sealed), 2); await assert.rejects(openNote(key.ak, n.sealed, n.id)); }
    if (done) { assert.equal(r.done.length, 0); assert.ok(stop >= 15, 'it was stopped in every place on the way'); break; }
  }
});
test('two devices sealing them again at once: each note’s done once, and nothing written meanwhile is lost', async () => {
  const { w, core, p, a, key } = await place(), ids: string[] = []; for (let i = 0; i < 6; i++) ids.push(await note(core, a, key, `note ${i}`)); const { next, body } = await renewal(key, await passkeyOf(p), (await newRecoveryKey()).code, false); await w.t.ok(a, 'keys.replace', { body });
  const one = device(core, a), two = device(core, a), slow = one.pause; let wrote = false; one.pause = async () => { await slow(); if (!wrote) { wrote = true; const n = (await all(core, a)).find((x) => x.id === ids[5])!; await core.ok(a, 'items.change', { params: { id: n.id }, body: { version: n.version, data: { sealed: await lockNote(next.ak, 2, { id: n.id, title: 'mine', body: 'written meanwhile' }) } } as never }); } };
  await Promise.all([renewNotes(next, one), renewNotes(next, two)]); assert.ok(one.changed + two.changed <= 6); await reads(core, a, next, ['note 0', 'note 1', 'note 2', 'note 3', 'note 4', 'written meanwhile']); assert.ok((await all(core, a)).every((n) => noteEpoch(n.sealed) === 2));
});
test('a device that was ended, with the old key and all it had opened, opens nothing sealed since and can put nothing back', async () => {
  const { w, core, p, a, key } = await place(), id = await note(core, a, key, 'before'), was = (await all(core, a))[0]!, code = (await newRecoveryKey()).code, { next, body } = await renewal(key, await passkeyOf(p), code, true); await w.t.ok(a, 'keys.replace', { body }); const mid = await note(core, a, next, 'after'); await renewNotes(next, device(core, a));
  const { sealed, wraps } = await w.t.ok(a, 'keys.get'), old = await openKeys(key.ak, key.sealed); for (const n of await all(core, a)) await assert.rejects(openWithKey(key, n.sealed, n.id), n.id === mid ? 'the new one' : 'the old one, sealed again'); for (const s of sealed) await assert.rejects(openKeys(key.ak, [s])); for (const x of wraps) for (const pair of [old.box, old.chat]) await assert.rejects(openTo({ ...x, kind: 'device' }, pair.privateKey)); await assert.rejects(openRecovery(wraps.find((x) => x.kind === 'recovery')!, p.recovery));
  const now = (await all(core, a)).find((n) => n.id === id)!; assert.equal((await core.call(a, 'items.change', { params: { id }, body: { version: now.version, data: { sealed: was.sealed } } as never })).ok, false); assert.ok(!JSON.stringify(await core.ok(a, 'journal.list', { query: {} })).includes(was.sealed));
});
test('a note that comes late from a device that was away still opens, is sealed again, and is told apart', async () => {
  const { w, core, p, a, key } = await place(); await note(core, a, key, 'early'); const { next, body } = await renewal(key, await passkeyOf(p), (await newRecoveryKey()).code, false); await w.t.ok(a, 'keys.replace', { body }); assert.equal((await renewNotes(next, device(core, a))).done.length, 1); const id = await note(core, a, key, 'written on a train'), r = await renewNotes(next, device(core, a)); assert.deepEqual(r.done, [id]); await reads(core, a, next, ['early', 'written on a train']);
});
test('what won’t open is left as it is, and stops nothing else', async () => {
  const { w, core, p, a, key } = await place(); await note(core, a, key, 'fine'); const bad = await note(core, a, { ak: new Uint8Array(32).fill(9), epoch: 1 }, 'someone else’s'), { next, body } = await renewal(key, await passkeyOf(p), (await newRecoveryKey()).code, false); await w.t.ok(a, 'keys.replace', { body }); const r = await renewNotes(next, device(core, a)); assert.deepEqual([r.done.length, r.shut, r.left], [1, 1, 0]); assert.equal(noteEpoch((await all(core, a)).find((n) => n.id === bad)!.sealed), 1);
});
test('conversations, those who chose this person, and the passkeys on other devices, afterwards', async () => {
  const { w, p, a, key } = await place(), tom = await join(w, 'Tom'), x = await trust(w, tom, p), { code } = await newRecoveryKey(), other = await who(w, { cookie: (await signIn(w, p.on)).cookieValue }), { next, body } = await renewal(key, await passkeyOf(p), code, false); await w.t.ok(a, 'keys.replace', { body });
  const now = await openKeys(next.ak, next.sealed); assert.deepEqual(now.chatJwk, (await openKeys(key.ak, key.sealed)).chatJwk, 'the same Chat key'); assert.deepEqual(await openAs(x, next), tom.ak, 'he can still be helped');
  // (another device, still signed in: its passkey does if it's the same one; if not, the recovery key does once, and then its own passkey has a copy)
  assert.equal((await w.t.ok(other, 'me.get')).epoch, 2); const { wraps } = await w.t.ok(other, 'keys.get'), ak = await openRecovery(wraps.find((y) => y.kind === 'recovery')!, code); assert.deepEqual(ak, next.ak); const start = await w.t.ok(other, 'passkey.start'), c = await tom.on.make(start.options), id = c.id as string, wrap = await wrapPasskey(ak, 2, id, await tom.on.prf(id)); await w.t.ok(other, 'passkey.finish', { body: { ceremony: start.ceremony, credential: c, wrap } }); assert.equal((await w.t.ok(other, 'keys.get')).wraps.length, 3);
  const again = await wrapTo(next.ak, 2, 'trusted', tom.id, tom.keys.keys.box); await w.t.ok(a, 'keys.wrap', { params: { id: again.id }, body: again }); assert.equal((await w.t.ok(a, 'me.get')).has.trusted, 1);
});
test('no passkey here that can hold a key: the new recovery key is the way in, and that’s enough', async () => { const { w, p, a, key } = await place(), { code } = await newRecoveryKey(), { next, body } = await renewal(key, null, code, false); await w.t.ok(a, 'keys.replace', { body }); const { wraps } = await w.t.ok(a, 'keys.get'); assert.deepEqual(wraps.map((x) => x.kind), ['recovery']); assert.deepEqual(await openRecovery(wraps[0]!, code), next.ak); assert.ok((await signIn(w, p.on)).ok); });
