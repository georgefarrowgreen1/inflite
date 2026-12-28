// Who's in a group, held by each device for itself. InFlite passes these on and could show somebody who was never put in it, or somebody's words after they've gone: the devices find that
// out. And they're never to say so of a group where nothing's wrong, however late, or in what order, anything comes. Chat's own service is behind all of it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, MAYA, NAN, TOM, device, locks, nap, newKey, until, world, type Device, type World } from './chat-world.ts';
import { befriend } from '../../services/chat/src/store.ts'; import { newId } from '@inflite/server'; import { memoryChats } from '../src/chat/store.ts'; import type { GroupList } from '../src/chat/trust.ts';

/** Everyone friends, and a group of them that the first made. */
async function grouped(w: World, all: string[]) { for (const a of all) for (const b of all) if (a < b) await befriend(w.DB, a, b, Date.now()); const id = newId('cht'), list = all.map((account) => ({ account, key: w.mine(account).key })); await w.ok(all[0]!, 'chat.group', { body: { id, name: 'Saturday walk', people: all.slice(1), join: await w.join(w.mine(all[0]!), id, 1, list, list, { add: all.slice(1) }) } }); return { id, list }; }
const state = (d: Device, chat: string) => d.groups.who(chat).state, held = (d: Device, chat: string) => d.kept.get<GroupList>(`list:${chat}`), who = async (d: Device, chat: string) => (await held(d, chat))?.all.map((p) => p.account).sort();
async function run(people: string[], f: (w: World) => Promise<void>) { const w = await world(people); try { await f(w); } finally { for (const p of [...w.pages]) p.hear = () => {}; } }

test('a newcomer starts from the list they were given, and everyone has the same', () => run([MAYA, TOM, ADA], async (w) => {
  const { id, list } = await grouped(w, [MAYA, TOM]), maya = await device(w, MAYA), tom = await device(w, TOM); for (const d of [maya, tom]) { assert.equal(state(d, id), 'right'); assert.deepEqual(await held(d, id), { n: 1, all: list }); }
  await w.pair(MAYA, ADA); await w.pair(TOM, ADA); await maya.look(); const next = [...list, { account: ADA, key: w.mine(ADA).key }]; await w.ok(MAYA, 'chat.add', { params: { id, account: ADA }, body: { join: await w.join(w.mine(MAYA), id, 2, next, next, { add: [ADA] }) } });
  const ada = await device(w, ADA); for (const d of [maya, tom, ada]) { await d.look(); assert.equal(state(d, id), 'right', d.account); assert.deepEqual(await held(d, id), { n: 2, all: next }); assert.ok('to' in await d.groups.toward(id)); d.stop(); }
}));
test('someone nobody added is found', () => run([MAYA, TOM, ADA, NAN], async (w) => {
  const { id } = await grouped(w, [MAYA, TOM, ADA]), maya = await device(w, MAYA); assert.equal(state(maya, id), 'right');
  // (InFlite says that they're there, and nobody's device ever did)
  await w.DB.prepare('INSERT INTO members (chat, account, joined, "read") VALUES (?1, ?2, 1, 1)').bind(id, NAN).run(); await w.DB.prepare("UPDATE people SET seq = seq + 1 WHERE account = ?1").bind(MAYA).run(); await w.DB.prepare("INSERT INTO feed (account, kind, id, chat, seq) SELECT account, 'chat', ?2, ?2, seq FROM people WHERE account = ?1 ON CONFLICT (account, kind, id) DO UPDATE SET seq = excluded.seq").bind(MAYA, id).run();
  await maya.look(); await until(() => state(maya, id) === 'wrong', 'it to be found'); assert.deepEqual(maya.groups.who(id).unknown, [NAN]); assert.deepEqual(await maya.groups.toward(id), { why: 'who' }); await maya.groups.again(id); assert.equal(state(maya, id), 'wrong', 'asking again changes nothing');
  await w.DB.prepare('DELETE FROM members WHERE account = ?1').bind(NAN).run(); await w.DB.prepare('UPDATE people SET seq = seq + 1 WHERE account = ?1').bind(MAYA).run(); await w.DB.prepare("UPDATE feed SET seq = (SELECT seq FROM people WHERE account = ?1) WHERE account = ?1 AND kind = 'chat' AND id = ?2").bind(MAYA, id).run(); await maya.groups.again(id); assert.equal(state(maya, id), 'right'); maya.stop();
}));
test('a join sealed by someone who isn’t in it counts for nothing, nor does one with another key', () => run([MAYA, TOM, ADA, NAN], async (w) => {
  const { id, list } = await grouped(w, [MAYA, TOM]), maya = await device(w, MAYA), had = await held(maya, id), nan = { account: NAN, key: w.mine(NAN).key }, next = [...list, nan], add = async (by: string, join: Awaited<ReturnType<World['join']>>) => { await w.pair(by, NAN).catch(() => {}); return w.call(by, 'chat.add', { params: { id, account: NAN }, body: { join } }); };
  // Nan seals herself in, and InFlite passes it off as Tom's
  assert.ok((await add(TOM, await w.join(w.mine(NAN), id, 2, next))).ok); await maya.look(); await until(() => state(maya, id) === 'wrong', 'it to be found'); assert.deepEqual(await held(maya, id), had); assert.deepEqual(maya.groups.who(id).unknown, [NAN]); maya.stop();
}));
test('nor does one from someone in it that has another key for somebody', () => run([MAYA, TOM, ADA], async (w) => {
  const { id, list } = await grouped(w, [MAYA, TOM]); await w.pair(MAYA, ADA); await w.pair(TOM, ADA); const maya = await device(w, MAYA), fake = await newKey(), next = [...list, { account: ADA, key: fake.key }];
  await w.ok(TOM, 'chat.add', { params: { id, account: ADA }, body: { join: await w.join(w.mine(TOM), id, 2, next) } }); await maya.look(); await until(() => state(maya, id) === 'wrong', 'it to be found'); assert.equal((await held(maya, id))!.n, 1); assert.deepEqual(maya.groups.who(id).unknown, [ADA]); maya.stop();
}));
test('someone who leaves is off it, and back on it only by a new one', () => run([MAYA, TOM, ADA], async (w) => {
  const { id, list } = await grouped(w, [MAYA, TOM, ADA]), maya = await device(w, MAYA), tom = await device(w, TOM), ada = await device(w, ADA); await w.ok(TOM, 'chat.out', { params: { id, account: TOM }, body: {} });
  for (const d of [maya, ada]) { await d.look(); assert.deepEqual([state(d, id), await who(d, id), (await held(d, id))!.n], ['right', [ADA, MAYA], 2]); } await tom.look(); const left = (await held(tom, id)) as { n: number; all: unknown[]; had?: { account: string }[] }; assert.deepEqual([left.n, left.all, left.had!.map((p) => p.account).sort()], [2, [], [ADA, MAYA, TOM].sort()], 'they keep the number, nobody in it, and who there was, as only one of them can put him back'); assert.ok('why' in await tom.groups.toward(id));
  await w.ok(MAYA, 'chat.add', { params: { id, account: TOM }, body: { join: await w.join(w.mine(MAYA), id, 3, list) } }); for (const d of [tom, maya, ada]) { await d.look(); assert.deepEqual([state(d, id), (await held(d, id))!.n, (await who(d, id))!.length], ['right', 3, 3], d.account); d.stop(); }
}));
test('a friend who comes across with the same key is the same person, with another isn’t', () => run([MAYA, ADA], async (w) => {
  // Tom's still in the older InFlite, and in a group from there
  const tom = await newKey(), old = 'old_tom9'; await w.DB.prepare('INSERT INTO people (account, name, "key", gen1, made) VALUES (?1, ?2, ?3, ?4, 1)').bind(old, 'Tom', tom.key, 'tom9').run(); await w.DB.prepare("UPDATE people SET gen1 = 'maya9' WHERE account = ?1").bind(MAYA).run(); const id = newId('cht');
  await w.pair(MAYA, old); await w.pair(MAYA, ADA); await w.DB.batch([w.DB.prepare("INSERT INTO chats (id, kind, name, runs, list, made, last, was) VALUES (?1, 'group', 'Cousins', ?2, 0, 1, 1, 'g9')").bind(id, MAYA), ...[MAYA, old, ADA].map((a) => w.DB.prepare('INSERT INTO members (chat, account, joined, "read") VALUES (?1, ?2, 1, 1)').bind(id, a))]);
  const maya = await device(w, MAYA); assert.equal(state(maya, id), 'right'); assert.deepEqual(await who(maya, id), [ADA, MAYA, old], 'one from there begins with whoever’s in it'); assert.equal((await maya.groups.toward(id) as { n: number }).n, 0);
  w.keys.set(TOM, [tom]); w.gen1.set(TOM, 'tom9'); await w.enter(TOM); await maya.look(); await maya.look(); assert.equal(state(maya, id), 'right'); assert.deepEqual(await who(maya, id), [ADA, MAYA, TOM]); assert.deepEqual(maya.groups.warned.value, []); assert.ok('to' in await maya.groups.toward(id));
  const them = await device(w, TOM); assert.equal(state(them, id), 'right'); assert.deepEqual(await who(them, id), [ADA, MAYA, TOM]); maya.stop(); them.stop();
}));
test('one who’s taken out again before they came is still that friend, and so they are if they come after all', () => run([MAYA, ADA], async (w) => {
  const tom = await newKey(), old = 'old_tom9'; w.keys.set(TOM, [tom]); w.gen1.set(TOM, 'tom9'); await w.enter(TOM); const id = newId('cht'); await w.pair(MAYA, TOM); await w.pair(MAYA, ADA); await w.DB.batch([w.DB.prepare("INSERT INTO chats (id, kind, name, runs, list, made, last, was) VALUES (?1, 'group', 'Cousins', ?2, 0, 1, 1, 'g9')").bind(id, MAYA), ...[MAYA, TOM, ADA].map((a) => w.DB.prepare('INSERT INTO members (chat, account, joined, "read") VALUES (?1, ?2, 1, 1)').bind(id, a))]);
  const maya = await device(w, MAYA), right = async (as: string) => { await maya.look(); await maya.look(); assert.equal(state(maya, id), 'right', as); assert.deepEqual(await who(maya, id), [ADA, MAYA, as].sort()); assert.deepEqual(maya.groups.warned.value, []); assert.ok('to' in await maya.groups.toward(id), as); }; await right(TOM);
  assert.ok((await w.t.call(w.system(TOM), 'chat.remove', { body: { never: true } })).ok); await right(old);
  w.keys.set('acc_tom2', [tom]); w.gen1.set('acc_tom2', 'tom9'); await w.enter('acc_tom2'); await right('acc_tom2'); maya.stop();
}));
test('with another key it’s asked about, and nothing’s sent until it’s been said yes to', () => run([MAYA], async (w) => {
  const tom = await newKey(), old = 'old_tom9'; await w.DB.prepare('INSERT INTO people (account, name, "key", gen1, made) VALUES (?1, ?2, ?3, ?4, 1)').bind(old, 'Tom', tom.key, 'tom9').run(); const pair = await w.pair(MAYA, old), maya = await device(w, MAYA); assert.ok('to' in await maya.groups.toward(pair)); w.gen1.set(TOM, 'tom9'); await w.enter(TOM, await newKey());
  await maya.look(); assert.deepEqual(maya.groups.warned.value, [TOM]); assert.deepEqual(await maya.groups.toward(pair), { why: 'key' }); await maya.groups.agree(TOM); assert.deepEqual(maya.groups.warned.value, []); assert.ok('to' in await maya.groups.toward(pair)); maya.stop();
}));
test('a key that’s changed is changed in the list too, once it’s been said yes to', () => run([MAYA, TOM, ADA], async (w) => {
  const { id } = await grouped(w, [MAYA, TOM, ADA]), maya = await device(w, MAYA), ada = await device(w, ADA), tom = await device(w, TOM); await w.enter(TOM, await newKey()); for (const d of [maya, ada]) { await d.look(); assert.deepEqual(await d.groups.toward(id), { why: 'key' }); assert.equal(state(d, id), 'right', 'that isn’t somebody nobody added'); assert.deepEqual(d.groups.warned.value, [TOM]); }
  await maya.groups.agree(TOM); await maya.groups.settled(); const l = (await held(maya, id))!; assert.equal(l.n, 2); assert.equal(l.all.find((p) => p.account === TOM)!.key, w.mine(TOM).key); assert.ok('to' in await maya.groups.toward(id)); await tom.look(); assert.deepEqual((await tom.groups.toward(id) as { list: unknown }).list, (await maya.groups.toward(id) as { list: unknown }).list, 'and Tom has the same');
  // another device of Maya's, that was looking the other way
  const other = await device(w, MAYA); assert.ok('to' in await other.groups.toward(id), 'what she said yes to on one is said on the other'); for (const d of [maya, ada, tom, other]) d.stop();
}));
test('a device that’s behind reads back before it says that anything’s wrong', () => run([MAYA, TOM, ADA, NAN], async (w) => {
  const { id, list } = await grouped(w, [MAYA, TOM]); await w.pair(MAYA, ADA); await w.pair(MAYA, NAN); await w.pair(TOM, ADA); let all = list; const maya = await device(w, MAYA), tom = await device(w, TOM);
  for (let n = 2; n < 6; n++) { const inIt = all.some((p) => p.account === ADA), next = inIt ? all.filter((p) => p.account !== ADA) : [...all, { account: ADA, key: w.mine(ADA).key }], join = await w.join(w.mine(MAYA), id, n, next); if (inIt) await w.ok(MAYA, 'chat.out', { params: { id, account: ADA }, body: { join } }); else await w.ok(MAYA, 'chat.add', { params: { id, account: ADA }, body: { join } }); all = next; await maya.look(); for (let i = 0; i < 60; i++) await maya.say(id, `${n} ${i}`); await maya.gone(); }
  // (the newest forty of each chat are all that comes at first, and what changed its list is further back)
  const states: string[] = [], fresh = await device(w, TOM, { deaf: true }); const off = fresh.groups.warned.subscribe(() => { states.push(state(fresh, id)); }); await until(() => state(fresh, id) === 'right', 'it to read back'); off(); assert.ok(!states.includes('wrong')); assert.equal((await held(fresh, id))!.n, 5); assert.deepEqual(await who(fresh, id), [MAYA, TOM]);
  for (const d of [maya, tom, fresh]) d.stop();
}));
test('what somebody says after they’ve gone isn’t shown, and what they said before is', () => run([MAYA, TOM, ADA], async (w) => {
  const { id } = await grouped(w, [MAYA, TOM, ADA]), maya = await device(w, MAYA), ada = await device(w, ADA); await ada.say(id, 'Shall we go at ten?'); await ada.gone(); await maya.look(); assert.deepEqual(await maya.words(id), ['Shall we go at ten?']); const l = (await held(maya, id))!, left = l.all.filter((p) => p.account !== ADA);
  await w.ok(MAYA, 'chat.out', { params: { id, account: ADA }, body: { join: await w.join(w.mine(MAYA), id, 2, left, left, { out: [ADA] }) } }); await maya.look(); const s = (await maya.db.page(id, { most: Infinity })).find((x) => !x.note)!, late = { ...s, id: newId('msg'), at: new Date(Date.now() + 5000).toISOString() };
  assert.deepEqual(await maya.words(id), ['Shall we go at ten?'], 'what was said while they were there'); assert.deepEqual(await maya.open.said(late), { not: 'stranger' }); maya.stop(); ada.stop();
}));
test('something said for another list than the one here is looked into, once', () => run([MAYA, TOM, ADA], async (w) => {
  const { id, list } = await grouped(w, [MAYA, TOM]), maya = await device(w, MAYA), { sealSaid } = await import('@inflite/crypto'), { hashOf } = await import('./chat-world.ts');
  const from = async (h: string, t: string) => { const msg = newId('msg'); await w.ok(TOM, 'chat.say', { params: { id, msg }, body: { ...await sealSaid(w.mine(TOM), { kind: 'said', chat: id, id: msg, n: 0 }, { v: 1, t, list: { n: 1, h } }, Object.fromEntries(list.map((p) => [p.account, p.key]))), list: 1, files: [] } }); await maya.look(); await maya.words(id); await maya.groups.settled(); };
  await from(await hashOf(id, 1, list), 'one'); assert.equal(state(maya, id), 'right'); await from(await hashOf(id, 1, [...list, { account: NAN, key: 'N' }]), 'two'); await until(() => state(maya, id) === 'wrong', 'it to be found'); assert.deepEqual(maya.groups.who(id), { state: 'wrong', unknown: [] }); assert.deepEqual(await maya.words(id), ['one', 'two'], 'it’s shown all the same');
  await from(await hashOf(id, 1, list), 'three'); await until(() => state(maya, id) === 'right', 'it to be right again');
  // (they're opened again each time the chat is, in any order: the one that was wrong, after the one that was right)
  const two = (await maya.db.page(id, { most: Infinity })).filter((s) => !s.note)[1]!; await maya.open.said(two); await maya.groups.settled(); assert.equal(state(maya, id), 'right', 'one from before says nothing any more'); maya.stop(); await nap();
}));
test('the note that a key’s changed may come before the key does, and the list’s right in the end', () => run([MAYA, TOM, ADA], async (w) => {
  const slow = memoryChats(), write = slow.write.bind(slow); let late = false; slow.write = async (all) => { if (!late || !all.some((x) => x.in === 'people')) return write(all); await write(all.filter((x) => x.in !== 'people')); await nap(20); return write(all.filter((x) => x.in === 'people')); };
  const { id } = await grouped(w, [MAYA, TOM, ADA]), maya = await device(w, MAYA, { disk: { db: slow, lock: locks() } }), ada = await device(w, ADA); late = true; await w.enter(TOM, await newKey()); await maya.look(); await until(() => maya.groups.changed(TOM), 'it to be asked about');
  await maya.groups.agree(TOM); await maya.groups.settled(); assert.equal((await held(maya, id))!.all.find((p) => p.account === TOM)!.key, w.mine(TOM).key); assert.ok('to' in await maya.groups.toward(id)); await ada.look(); await ada.groups.agree(TOM);
  await maya.say(id, 'All well'); await maya.gone(); await until(async () => (await ada.words(id)).includes('All well')); await ada.groups.settled(); assert.equal(state(ada, id), 'right'); for (const d of [maya, ada]) d.stop();
}));
test('a key that changes while the last one’s still being looked at is asked about too', () => run([MAYA, TOM, ADA], async (w) => {
  const chat = await w.pair(MAYA, TOM), maya = await device(w, MAYA, { deaf: true }), get = maya.kept.get; await w.pair(MAYA, ADA); let on = () => {}, held = false; const slow = new Promise<void>((ok) => { on = ok; });
  maya.kept.get = async <T>(name: string) => { const v = await get<T>(name); if (name === 'keys' && !held) { held = true; await slow; } return v; }; await maya.wire.look(); await until(() => held, 'hers to be looked at'); await w.enter(TOM, await newKey()); await maya.wire.look(); on(); await maya.groups.settled();
  assert.equal(maya.groups.changed(TOM), true); assert.deepEqual(await maya.groups.toward(chat), { why: 'key' }); assert.equal(maya.groups.changed(ADA), false); maya.stop();
}));
test('a chat of two stays with whoever it began with: nobody InFlite adds to it, or puts in their place, is sealed for or given a voice', () => run([MAYA, TOM, ADA], async (w) => {
  const id = await w.pair(MAYA, TOM), maya = await device(w, MAYA); assert.deepEqual(Object.keys((await maya.groups.toward(id) as { to: object }).to).sort(), [MAYA, TOM].sort()); assert.ok(await maya.groups.was(id, 'z', { account: TOM, key: '' })); assert.ok(!await maya.groups.was(id, 'z', { account: ADA, key: w.mine(ADA).key }));
  await w.pair(MAYA, ADA); await maya.look(); const row = (await maya.db.get('chats', id))!, ada = { ...row.people.find((p) => p.account === TOM)!, account: ADA };
  for (const people of [[...row.people, ada], row.people.map((p) => p.account === TOM ? ada : p)]) { await maya.db.write([{ in: 'chats', put: { ...row, people } }]); await maya.groups.settled(); assert.deepEqual(await maya.groups.toward(id), { why: 'who' }); }
  await maya.db.write([{ in: 'chats', put: row }]); await maya.groups.settled(); assert.ok('to' in await maya.groups.toward(id)); maya.stop();
}));
