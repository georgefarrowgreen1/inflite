// Everyone whose things may still be in the first one, and what identity itself still needs it for.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { testActor } from '@inflite/server/testing.ts'; import type { AnswerOf } from '@inflite/contract'; import { world as people } from './support/people.ts';

const DAY = 864e5, US = testActor({ account: 'acc_inflite', via: 'system', access: '', fresh: false }), day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' });
/** Somebody is given only what a test says of them; `older` and a passkey of theirs too, unless it says not. */
interface Of { gen1?: string | null; made?: number; gone?: number; role?: string; email?: string; own?: number; older?: false; passkey?: string | false }
function world() {
  const w = people(), now = Date.now(), run = (sql: string, ...v: unknown[]) => w.db.prepare(sql).bind(...v).run(); let n = 0;
  return { ...w, now, run, asked: async () => await w.t.ok(US, 'identity.older') as Required<AnswerOf<'identity.older'>>,
    says: (k: string, at: number, v = '') => run('INSERT INTO settings (k, v, at) VALUES (?1, ?2, ?3) ON CONFLICT (k) DO UPDATE SET v = ?2, at = ?3', k, v, at), found: (gen1: string, o: { done?: number; why?: string } = {}) => run('INSERT INTO found (gen1, at, done, why) VALUES (?, 1, ?, ?)', gen1, o.done ?? null, o.why ?? null),
    async person(name: string, o: Of = {}) {
      const id = `acc_${name.toLowerCase().slice(0, 20)}`, gen1 = o.gen1 === undefined ? `g1-${name}` : o.gen1; await run('INSERT INTO accounts (id, name, known, role, email, email_own, zone, gen1, gen1_made, gen1_gone, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, name, name.toLowerCase(), o.role ?? 'member', o.email ?? null, o.own ?? 0, 'Europe/London', gen1, o.made ?? 0, o.gone ?? null, ++n);
      if (o.older !== false && gen1 && !o.made) await run("INSERT INTO older (account, kept, at) VALUES (?, 'k', 1)", id); if (o.passkey !== false) await run("INSERT INTO passkeys (id, account, key, alg, rp, created) VALUES (?1, ?2, 'k', -7, ?3, 1)", `pk-${id}`, id, o.passkey ?? 'inflite.ai'); return id;
    },
    session: (account: string, lone = 1, seen = now, created = now) => run("INSERT INTO sessions (id, hash, account, created, seen, lone, device) VALUES (?1, ?1, ?2, ?3, ?4, ?5, 'A browser')", `ses_${++n}`, account, created, seen, lone),
    wrap: (account: string, kind: string, whose: string, proof: string | null = null) => run("INSERT INTO wraps (id, account, kind, whose, alg, box, epoch, proof, created) VALUES (?1, ?2, ?3, ?4, 'a', 'b', 1, ?5, 1)", `wr_${++n}`, account, kind, whose, proof) };
}
/** What's left but for having been looked for, which every test that isn't about that has just been. */
const left = async (w: ReturnType<typeof world>) => { await w.says('found_at', w.now); return (await w.asked()).rest; };

test('everyone who has an account there is asked about, made there or from here; not one who never had, or whose has been deleted there', async () => {
  const w = world(); const maya = await w.person('Maya', { role: 'owner' }), tom = await w.person('Tom', { made: 1, email: 'tom@home.example', own: 1 }); await w.person('Ada', { gen1: null }); await w.person('Lena', { gone: 5, older: false, passkey: false });
  const r = await w.asked(); assert.deepEqual(r.accounts, [maya, tom]); assert.equal(r.owner, maya); assert.deepEqual(await left(w), []);
});
test('a guest whose account there was made from here is said to have only chats, until they’re a member; one brought from there may have anything', async () => {
  const w = world(), maya = await w.person('Maya', { role: 'owner' }), tom = await w.person('Tom', { role: 'guest', made: 1 }), ada = await w.person('Ada', { role: 'guest' }), of = async () => { const r = await w.asked(); return [r.accounts, r.guests]; };
  assert.deepEqual(await of(), [[maya, tom, ada], [tom]]); await w.run("UPDATE accounts SET role = 'member' WHERE id = ?", tom); assert.deepEqual(await of(), [[maya, tom, ada], []]);
});
test('someone whose account there is still to be made has nothing there, and holds nothing up', async () => {
  const w = world(), maya = await w.person('Maya'), tom = await w.person('Tom', { made: 1, passkey: false }); await w.run('UPDATE accounts SET gen1_wanted = 1 WHERE id = ?', tom); assert.deepEqual((await w.asked()).accounts, [maya]); assert.deepEqual(await left(w), []);
  await w.run('UPDATE accounts SET gen1_wanted = 0 WHERE id = ?', tom); assert.deepEqual((await w.asked()).accounts, [maya, tom], 'and once it’s made they’re asked about like anyone');
});
test('someone who’s being removed here holds nothing up and isn’t named, and whoever ran this before them isn’t whose it is', async () => {
  const w = world(), maya = await w.person('Maya', { role: 'owner' }), tom = await w.person('Tom', { role: 'owner', older: false, passkey: false }); await w.session(tom); await w.run('UPDATE accounts SET gone = 5 WHERE id = ?', tom);
  const r = await w.asked(); assert.deepEqual([r.accounts, r.owner], [[maya], maya]); assert.deepEqual(await left(w), []);
});
test('whose InFlite it is, is only said when that’s one person', async () => { const w = world(); assert.equal((await w.asked()).owner, null); const maya = await w.person('Maya', { role: 'owner', gen1: null }); assert.equal((await w.asked()).owner, maya); await w.person('Tom', { role: 'owner' }); assert.equal((await w.asked()).owner, null); });
test('people have to have been looked for in the last day', async () => {
  const w = world(), looked = async () => (await w.asked()).rest; assert.deepEqual(await looked(), [{ what: 'looked', n: 1, stops: 'both', say: 'Nobody has looked yet for people who are only in the older InFlite.' }]);
  await w.says('found_at', w.now - 2 * DAY); assert.deepEqual((await looked()).map((r) => r.say), [`Nobody has looked for people who are only in the older InFlite since ${day(w.now - 2 * DAY)}.`]); await w.says('found_at', w.now - DAY / 2); assert.deepEqual(await looked(), []);
  await w.says('found_at', w.now - 9 * DAY); await w.says('first', w.now - 3 * DAY, 'shut'); assert.deepEqual(await looked(), [], 'once it’s been stopped, nobody can');
});
test('anyone found there who isn’t here yet stops both; one who came by themselves meanwhile is here', async () => {
  const w = world(); await w.person('Maya'); await w.found('g1-Maya'); await w.person('Tom', { gen1: 'g2' }); await w.found('g2', { done: 5 }); await w.person('Una', { gen1: 'g3', made: 1 }); await w.found('g3', { done: 5, why: 'made' }); for (const why of ['gone', 'left']) await w.found(`g-${why}`, { done: 5, why }); assert.deepEqual(await left(w), []);
  await w.found('g4', { why: 'going' }); assert.deepEqual(await left(w), [{ what: 'to-bring', n: 1, stops: 'both', say: '1 person hasn’t been brought across.' }]); await w.found('g5'); await w.found('g6', { why: 'going' });
  const r = await w.asked(); assert.equal(r.rest[0]!.say, '3 people haven’t been brought across.'); assert.deepEqual([r.first.found, r.first.brought, r.first.stuck], [3, 3, [{ why: 'going', n: 2 }]], 'whoever has gone from there, or left here, wasn’t brought');
});
test('what’s only there of someone who came from it stops both, and one made from here has nothing there to keep', async () => {
  const w = world(); await w.person('Maya', { older: false }); await w.person('Tom', { made: 1 }); assert.deepEqual(await left(w), [{ what: 'older', n: 1, stops: 'both', say: '1 person’s name and old Chat key are only in the older InFlite.' }]);
  await w.person('Ada', { older: false }); assert.equal((await left(w))[0]!.say, '2 people’s names and old Chat keys are only in the older InFlite.');
});
test('what’s still owed to it stops only stopping it', async () => { const w = world(), owe = (what: string) => w.run('INSERT INTO owed (gen1, what, at) VALUES (?, ?, 1)', 'g1', what); await owe('end'); assert.deepEqual(await left(w), [{ what: 'owed', n: 1, stops: 'shut', say: '1 change hasn’t reached the older InFlite yet.' }]); await owe('rename'); assert.equal((await left(w))[0]!.say, '2 changes haven’t reached the older InFlite yet.'); });
test('someone with no way back in but the first one is said by name', async () => {
  const w = world(), ada = await w.person('Ada', { passkey: false }), ways = async () => (await left(w)).map((r) => [r.what, r.n, r.stops, r.say]); assert.deepEqual(await ways(), [['ways', 1, 'shut', 'Ada has no way back in but the older InFlite.']]);
  await w.session(ada); assert.equal((await ways()).length, 1, 'signed in through it or not, it’s said once'); await w.person('Tom', { passkey: 'older.example' }); assert.equal((await ways())[0]![3], 'Ada and Tom have no way back in but the older InFlite.', 'a passkey for another address is no use here');
  for (const n of ['Una', 'Vic']) await w.person(n, { passkey: false }); assert.equal((await ways())[0]![3], 'Ada, Tom and 2 others have no way back in but the older InFlite.');
});
test('a passkey here, a proved address, a recovery key that works or someone trusted is a way back in', async () => {
  const w = world(), none = async () => (await left(w)).filter((r) => r.what === 'ways').length; await w.person('Maya'); await w.person('Tom', { passkey: false, email: 'tom@home.example' }); await w.person('Una', { passkey: false, made: 1, email: 'una@home.example', own: 1 }); assert.equal(await none(), 0);
  const ada = await w.person('Ada', { passkey: false, made: 1, email: 'ada@home.example' }); assert.equal(await none(), 1, 'an address made for them there was never proved'); await w.wrap(ada, 'device', 'd'); await w.wrap(ada, 'passkey', 'gone'); await w.wrap(ada, 'recovery', 'r1'); assert.equal(await none(), 1, 'nor are these ways in');
  await w.run("UPDATE wraps SET proof = 'p' WHERE kind = 'recovery'"); assert.equal(await none(), 0); await w.run("DELETE FROM wraps WHERE kind = 'recovery'"); assert.equal(await none(), 1); await w.wrap(ada, 'trusted', 'acc_maya'); assert.equal(await none(), 0);
});
test('so is somebody whose sign-in rests on it alone, while they’ve no passkey here to come back with', async () => {
  const w = world(), tom = await w.person('Tom', { passkey: false, email: 'tom@home.example' }), maya = await w.person('Maya'); await w.session(maya); await w.session(tom, 0); await w.session(tom, 1, w.now - 200 * DAY, w.now - 201 * DAY); await w.session(tom, 1, w.now, w.now - 400 * DAY); assert.deepEqual(await left(w), []);
  await w.session(tom); await w.session(tom); assert.deepEqual(await left(w), [{ what: 'signed-in', n: 1, stops: 'shut', say: 'Tom is only signed in through the older InFlite, with no passkey here yet.' }]);
});
test('how it stands is said beside it, by when it was last changed and not by what was written', async () => {
  const w = world(); assert.deepEqual((await w.asked()).first, { join: 'on', since: null, moved: null, found: 0, brought: 0, stuck: [] }); await w.says('moved_at', DAY, 'whenever'); await w.says('first', 2 * DAY, 'shut');
  const { first } = await w.asked(); assert.deepEqual([first.join, first.since, first.moved], ['shut', '1970-01-03T00:00:00.000Z', '1970-01-02T00:00:00.000Z']); await w.says('first', 3 * DAY, 'on'); assert.equal((await w.asked()).first.join, 'on');
});
test('names, however long, are never too long to say', async () => { const w = world(); for (const c of ['a', 'b']) await w.person(c.repeat(200), { passkey: false }); const r = (await left(w))[0]!; assert.ok(r.say.length < 300 && r.n === 2); });
