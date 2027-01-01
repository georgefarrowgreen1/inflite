// An earlier account key as a device has it: its own copy, kept for as long as there's one to bring back, and what it does with it, against the real identity service.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { mineOf, lockNote, newAccountKey, newKeys, newRecoveryKey, oneTimePair, openTo, openWas, wrapPasskey, wrapRecovery, wrapTo } from '@inflite/crypto'; import type { Actor } from '@inflite/contract';
import { confirm, join, trust, who, world, type Person, type World } from '../../services/identity/test/support/people.ts';
import { earlierCopy, joined, letGo, openCopy, putBy, tidy, type Copies, type Here } from '../src/parts/earlier.ts'; import { openWithKey, renewNotes, renewal, type Key } from '../src/parts/renew.ts';

/** Something locked to who they were before, with the keys the new one kept. */
const openAs = async (x: Parameters<typeof openTo>[0], k: Key) => { const was = await openWas(k.ak, k.sealed), pair = was.box[0]!; return openTo(x, pair.privateKey, { key: (await mineOf(pair)).key, kems: was.kem }); };
/** What the browser keeps, for whoever's signed in. */
function store(): Copies & { has(k: string): boolean } { const all = new Map<string, unknown>(); return { get: async <T>(k: string) => all.get(k) as T | undefined, set: async (k, v) => { if (v === undefined) all.delete(k); else all.set(k, v); }, drop: async (k, only) => { if (only(all.get(k))) all.delete(k); }, has: (k) => all.has(k) }; }
const copy = async (k: Key): Promise<Here> => { const { key, privateKey } = await oneTimePair(); return { wrap: await wrapTo(k.ak, k.epoch, 'device', `key_${k.epoch}_${key.slice(0, 6)}`, key), privateKey, sealed: k.sealed }; };
const made = async (epoch: number): Promise<Key> => { const ak = newAccountKey(); return { ak, epoch, sealed: (await newKeys(ak, epoch)).sealed }; };

test('a device keeps its copy while there’s an earlier key, and drops it after', async () => {
  const c = store(), one = await made(1), two = await made(2), mine = await copy(one); await c.set('device', mine); await tidy(c, { epoch: 1, has: {} }); assert.equal((await c.get<Here>('device'))!.wrap.id, mine.wrap.id, 'it’s the one in use');
  await tidy(c, { epoch: 2, has: { earlier: true } }); assert.equal(c.has('device'), false, 'it isn’t in use'); const kept = await openCopy((await earlierCopy(c, 1))!); assert.deepEqual([kept!.epoch, new Uint8Array(kept!.ak)], [1, new Uint8Array(one.ak)]);
  // (looked at again and again, and with the new one open here too)
  const now = await copy(two); await c.set('device', now); for (let i = 0; i < 3; i++) await tidy(c, { epoch: 2, has: { earlier: true } }); assert.ok(await earlierCopy(c, 1)); assert.equal((await c.get<Here>('device'))!.wrap.id, now.wrap.id);
  await tidy(c, { epoch: 2, has: {} }); assert.equal(c.has('earlier'), false); assert.equal((await c.get<Here>('device'))!.wrap.id, now.wrap.id);
});
test('replaced with none to bring back, the copy’s forgotten at once, as ever', async () => { const c = store(); await c.set('device', await copy(await made(1))); await tidy(c, { epoch: 2, has: {} }); assert.deepEqual([c.has('device'), c.has('earlier')], [false, false]); });
test('started again twice, and each is kept by its number; what was known before it happened drops nothing', async () => {
  const c = store(); for (const n of [1, 2]) await putBy(c, await copy(await made(n))); await putBy(c, await copy(await made(2))); assert.equal((await c.get<Here[]>('earlier'))!.length, 2); await tidy(c, { epoch: 1, has: {} }); assert.equal((await c.get<Here[]>('earlier'))!.length, 2, 'an old answer, from before');
  await letGo(c, 2); assert.equal(await earlierCopy(c, 2), undefined); assert.ok(await earlierCopy(c, 1)); await letGo(c, 1); assert.equal(c.has('earlier'), false);
});
test('another tab has the new one already: that’s left alone', async () => {
  const c = store(), next = await copy(await made(2)); await c.set('device', await copy(await made(1))); const set = c.set; c.set = async (k, v) => { await set(k, v); if (k === 'earlier' && v) await set('device', next); }; await tidy(c, { epoch: 2, has: { earlier: true } }); assert.equal((await c.get<Here>('device'))!.wrap.id, next.wrap.id); assert.ok(await earlierCopy(c, 1));
});
test('a copy that won’t open is no key at all', async () => { const h = await copy(await made(1)), other = await made(1); assert.equal(await openCopy({ ...h, sealed: other.sealed }), null); assert.equal(await openCopy({ ...h, privateKey: (await oneTimePair()).privateKey }), null); });

/** Maya, who's started again on a phone that had nothing: `one` is what she had, and `two` what she has. */
async function again(): Promise<{ w: World; p: Person; a: Actor; one: Key; two: Key; relied: Person; wrap: Awaited<ReturnType<typeof trust>> }> {
  const w = world(), p = await join(w), relied = await join(w, 'Tom'), wrap = await trust(w, relied, p), a = await who(w, p), one: Key = { ak: p.ak, epoch: 1, sealed: p.keys.sealed }, ak = newAccountKey(), k = await newKeys(ak, 2), prf = await p.on.prf(p.passkey);
  await confirm(w, p); const run = (sql: string, ...v: unknown[]) => w.db.prepare(sql).bind(...v).run(), now = Date.now();
  await run('UPDATE passkeys SET by = ? WHERE id = ?', a.access, p.passkey); await run("INSERT INTO backs (id, account, by, hash, session, ready, created, expires, used) VALUES ('bk_1', ?, 'self', 'h', ?, ?, ?, ?, ?)", p.id, a.access, now, now, now, now);
  await w.t.ok({ ...a, fresh: true }, 'keys.start', { body: { again: true, keys: k.keys, wraps: [await wrapPasskey(ak, 2, p.passkey, prf), await wrapRecovery(ak, 2, (await newRecoveryKey()).code)], sealed: k.sealed } }); return { w, p, a: { ...a, fresh: true }, one, two: { ak, epoch: 2, sealed: k.sealed }, relied, wrap };
}
test('it was me: notes from before and since all open and are sealed again, and who relied on them can be helped', async () => {
  const { w, a, one, two, relied, wrap } = await again(), sealed = async (k: Key, id: string) => ({ id, version: 1, sealed: await lockNote(k.ak, k.epoch, { id, title: id, body: `said ${id}` }) }), notes = [await sealed(one, 'itm_1'), await sealed(two, 'itm_2'), await sealed(one, 'itm_3')]; await assert.rejects(openWithKey(two, notes[0]!.sealed, 'itm_1'));
  const { next, body } = await joined(two, one); await w.t.ok(a, 'keys.join', { body }); const now = await w.t.ok(a, 'keys.get'); assert.equal(now.sealed.find((s) => s.name === 'was')!.box, next.sealed.find((s) => s.name === 'was')!.box);
  const r = await renewNotes(next, { on: () => true, pause: async () => {}, fetch: async () => {}, all: async () => notes, change: async (id, _, s) => { notes.find((n) => n.id === id)!.sealed = s; return 'done'; } }); assert.deepEqual([r.done, r.shut, r.left], [['itm_1', 'itm_3'], 0, 0]); for (const n of notes) assert.equal((await openWithKey({ ...two, sealed: next.sealed }, n.sealed, n.id)).body, `said ${n.id}`);
  assert.deepEqual(new Uint8Array(await openAs(wrap, next)), new Uint8Array(relied.ak));
  // (sent again after the answer was lost, it's gone: whoever's asking looks at what's there)
  assert.equal((await w.t.call(a, 'keys.join', { body })).ok, false);
});
test('made while another device put something else there: it’s refused, and made again from what’s there now it’s taken', async () => {
  const { w, a, one, two } = await again(), first = await joined(two, one), other = await joined(two, one); await w.db.prepare("INSERT INTO sealed (account, name, iv, box, epoch) VALUES (?, 'was', ?, ?, 2)").bind(a.account, other.body.was.iv, other.body.was.box).run(); const r = await w.t.call(a, 'keys.join', { body: first.body }); assert.ok(!r.ok && r.error.code === 'not_allowed' && r.error.field === 'proofs');
  const now = await w.t.ok(a, 'keys.get'); await w.t.ok(a, 'keys.join', { body: (await joined({ ...two, sealed: now.sealed }, one)).body });
});
test('it wasn’t me: made from the earlier one, over the present one, and every note of hers still opens', async () => {
  const { w, p, a, one } = await again(), prf = await p.on.prf(p.passkey), { code } = await newRecoveryKey(), note = await lockNote(one.ak, 1, { id: 'itm_1', title: '', body: 'mine' }), { next, body } = await renewal(one, { id: p.passkey, prf }, code, false, 2); assert.deepEqual([next.epoch, body.from, body.over], [3, 1, true]); await w.t.ok(a, 'keys.replace', { body });
  const now = await w.t.ok(a, 'keys.get'); assert.equal(now.epoch, 3); assert.equal((await openWithKey({ ...next, sealed: now.sealed }, note, 'itm_1')).body, 'mine'); assert.equal((await renewal(one, null, code, false)).body.over, undefined);
});
test('made from a copy from before the second key was put beside it, it’s refused, since what’s locked to that would never open again; made from what InFlite has, it opens', async () => {
  const { w, a, p, one, two, relied } = await again(), bare = { ...one, sealed: one.sealed.filter((s) => s.name !== 'kem') }, kem = p.keys.keys.kem, theirs = await wrapTo(newAccountKey(), 1, 'trusted', p.id, p.keys.keys.box, kem); assert.ok(relied);
  const old = (await joined(two, bare)).body, r = await w.t.call(a, 'keys.join', { body: old }); assert.ok(!r.ok && r.error.code === 'cannot'); const over = await renewal(bare, { id: p.passkey, prf: await p.on.prf(p.passkey) }, (await newRecoveryKey()).code, false, 2), q = await w.t.call(a, 'keys.replace', { body: over.body }); assert.ok(!q.ok && q.error.code === 'cannot');
  const { next, body } = await joined(two, one); await w.t.ok(a, 'keys.join', { body }); const was = await openWas(next.ak, next.sealed); await openTo(theirs, was.box[0]!.privateKey, { key: p.keys.keys.box, kems: was.kem });
});
test('a new copy that’s put there just as the old one’s being let go of is never what goes', async () => {
  const c = store(), next = await copy(await made(2)); await c.set('device', await copy(await made(1))); const { drop } = c; c.drop = async (k, only) => { await c.set('device', next); await drop(k, only); };
  await tidy(c, { epoch: 2, has: {} }); assert.equal((await c.get<Here>('device'))!.wrap.id, next.wrap.id);
});
