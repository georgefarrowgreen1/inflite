// Bringing people across from the first generation, and the one switch that stops InFlite using it: what each leaves, and
// that stopping half-way, or trying twice, costs nobody anything.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import type { Actor } from '@inflite/contract'; import { gen1 as old } from '@inflite/crypto'; import { reveal } from '@inflite/server'; import { testActor, tester } from '@inflite/server/testing.ts';
import { DAY, HOUR, MIN } from '../src/env.ts'; import { joined, rejoined } from '../src/first.ts'; import { handlers } from '../src/handlers.ts'; import { chatKeyOf } from '../src/older.ts'; import { sweep, unsure } from '../src/sweep.ts'; import type { Account } from '../src/store.ts';
import { Authenticator } from './support/authenticator.ts'; import type { Theirs } from './support/gen1.ts'; import { carryOn, confirm, join, refused, resolved, signIn, who, world as empty } from './support/people.ts';

type World = Awaited<ReturnType<typeof world>>;
/** An InFlite with somebody running it, who came from the first one themselves, and nobody else yet. */
async function world() {
  const stand = empty(), on = new Authenticator(), g = stand.gen1.add({ name: 'Maya', handle: 'maya', authAt: Date.now() }); stand.env.OWNER_GEN1 = g.id; await stand.gen1.passkey(g, on); const { cookie } = await carryOn(stand, g), run = (sql: string, ...v: unknown[]) => stand.db.prepare(sql).bind(...v).run();
  const w = { ...stand, run, on, cookie, g, boss: async (): Promise<Actor> => ({ ...await who(w, { cookie }), fresh: true }),
    /** somebody there, found by whoever looks for them */
    async there(name: string, o: Partial<Theirs> = {}) { const on = new Authenticator(), g = w.gen1.add({ name, handle: name.toLowerCase(), email: `${name.toLowerCase()}@home.example`, authAt: Date.now(), ...o }), passkey = await w.gen1.passkey(g, on); await run('INSERT INTO found (gen1, at) VALUES (?, 1)', g.id); return { g, on, passkey, cookie: [...g.cookies][0]! }; },
    bring: async () => { const r = await w.t.ok(await w.boss(), 'first.bring', {}); await w.t.settled(); return r; }, of: (g: Theirs) => w.row<Account>('SELECT * FROM accounts WHERE gen1 = ?', g.id), why: async (g: Theirs) => { const f = await w.row<{ done: number | null; why: string | null }>('SELECT done, why FROM found WHERE gen1 = ?', g.id); return f && [!!f.done, f.why]; },
    looked: () => run("INSERT INTO settings (k, v, at) VALUES ('found_at', '', ?1) ON CONFLICT (k) DO UPDATE SET at = ?1", Date.now()), log: async () => (await w.db.prepare('SELECT say FROM owner_log ORDER BY id').all<{ say: string }>()).results.map((r) => r.say),
    /** what the front door asks, for whoever runs InFlite; and everything here from then on is asked as it is after it */
    async to(to: 'shut' | 'on') { const r = await w.now().t.call(testActor({ account: (await w.of(g))!.id, via: 'system', access: '', fresh: false }), 'identity.join', { body: { to } }); await w.t.settled(); return r; }, now: () => w, first: async () => (await w.row<{ v: string }>("SELECT v FROM settings WHERE k = 'first'"))?.v ?? null };
  return w;
}
/** The same InFlite as a call finds it: with the first generation left out, once it's been stopped. */
async function after(w: World) { rejoined(w.env); const env = await joined(w.env); return { ...w, env, t: tester('identity', handlers, env) }; }
const shut = async (w: World) => { await w.bring(); await w.looked(); const r = await w.to('shut'); assert.ok(r.ok, JSON.stringify(r)); return after(w); };
const nobodyAsked = (w: World) => { w.gen1.asked = []; w.gen1.fetch = async (at) => { throw new Error(`asked for ${String(at)}`); }; };
const count = async (w: World, from: string) => (await w.row<{ n: number }>(`SELECT COUNT(*) AS n FROM ${from}`))!.n;

test('brought: account, passkeys, handle and locked keys', async () => {
  const w = await world(), tom = await w.there('Tom'); assert.deepEqual(await w.bring(), { brought: 1, left: 0, stuck: 0 }); const a = (await w.of(tom.g))!, o = (await w.row<{ handle: string; pub: string | null; kept: string }>('SELECT * FROM older WHERE account = ?', a.id))!;
  assert.deepEqual([a.name, a.email, a.role, !!a.waiting, a.epoch, a.zone, !!a.gen1_kept], ['Tom', 'tom@home.example', 'member', true, 0, 'Europe/London', true]); assert.equal(o.handle, 'tom'); assert.ok(o.kept.startsWith('k1.') && !o.kept.includes('the-vault'), 'locked again here');
  assert.deepEqual(JSON.parse(await reveal(w.env.KEEP_KEY, 'older', a.id, o.kept)), { salt: 'a2:salt', vault: 'the-vault', keys: [{ id: tom.passkey, vault: `vault-of-${tom.passkey}` }] }); await assert.rejects(reveal(w.env.KEEP_KEY, 'older', 'acc_other', o.kept));
  assert.deepEqual(await w.why(tom.g), [true, null]); assert.deepEqual(await w.log(), ['Brought 1 person across from the older InFlite']); assert.equal(tom.g.cookies.size, 1, 'nothing there has changed for them'); assert.equal(await count(w, 'notices'), 0, 'nor are they told');
  // (services have a sign-in of theirs to read it with, before they ever come)
  assert.equal((await w.t.ok(testActor({ account: a.id, via: 'system', access: '', fresh: false }), 'actor.of', { params: { account: a.id } })).actor?.gen1?.id, tom.g.id);
});
test('twice is once, and whoever runs InFlite has their own old key kept too', async () => {
  const w = await world(), tom = await w.there('Tom'); await w.bring(); const a = await w.of(tom.g), was = w.gen1.asks('session').length; assert.equal(await count(w, 'older'), 2); await w.run('UPDATE found SET done = NULL'); assert.deepEqual(await w.bring(), { brought: 0, left: 0, stuck: 0 });
  assert.deepEqual(await count(w, 'accounts'), 2); assert.equal((await w.of(tom.g))!.id, a!.id); assert.ok(await resolved(w, { cookie: w.cookie }), 'and the sign-in they had there wasn’t taken for one they’d ended'); assert.ok(w.gen1.asks('session').slice(was).every((x) => x.body.had), 'no second one was made'); assert.equal((await w.log()).length, 1);
});
test('ten at a time, until there’s nobody left', async () => {
  const w = await world(); for (let i = 0; i < 12; i++) await w.there(`Friend ${String.fromCharCode(65 + i)}`); const one = await w.bring(); assert.deepEqual([one.brought, one.left, one.stuck], [10, 3, 0], 'two of them, and the owner’s own old key'); assert.deepEqual(await w.bring(), { brought: 2, left: 0, stuck: 0 }); assert.equal(await count(w, 'accounts WHERE waiting IS NOT NULL'), 12);
});
test('one made here isn’t brought', async () => {
  const w = await world(), ada = await join(w, 'Ada'), g = w.gen1.all.get((await w.row<{ gen1: string }>('SELECT gen1 FROM accounts WHERE id = ?', ada.id))!.gen1)!; await w.run('INSERT INTO found (gen1, at) VALUES (?, 1)', g.id); const lost = await w.there('Someone', { made: true });
  assert.deepEqual(await w.bring(), { brought: 0, left: 0, stuck: 0 }); assert.deepEqual([await w.why(g), await w.why(lost.g)], [[true, 'made'], [true, 'made']]); assert.equal(await w.of(lost.g), null); assert.equal(await w.row('SELECT 1 FROM older WHERE account = ?', ada.id), null);
});
test('one deleting there isn’t, unless they think again; and one that’s gone is nobody to wait for, once the night has looked too', async () => {
  const w = await world(), tom = await w.there('Tom', { deleting: true }), ada = await w.there('Ada', { deleting: true }), sam = await w.there('Sam'); w.gen1.all.delete(sam.g.id); assert.deepEqual(await w.bring(), { brought: 0, left: 0, stuck: 3 }); assert.equal(await w.of(tom.g), null); assert.deepEqual([await w.why(tom.g), await w.why(sam.g)], [[false, 'going'], [false, 'gone']]);
  tom.g.deleting = false; w.gen1.all.delete(ada.g.id); assert.deepEqual(await w.bring(), { brought: 1, left: 0, stuck: 2 }); assert.deepEqual([await w.why(tom.g), await w.why(ada.g)], [[true, null], [false, 'gone']]); await sweep(w.env, Date.now() + 2 * HOUR); assert.deepEqual([await w.why(ada.g), await w.why(sam.g)], [[true, 'gone'], [true, 'gone']]);
  // (one that was going needn't be missed twice)
  const zoe = await w.there('Zoe', { deleting: true }); await w.bring(); w.gen1.all.delete(zoe.g.id); await sweep(w.env); assert.deepEqual(await w.why(zoe.g), [true, 'gone']);
});
test('one wrong answer from there loses nobody who was still to be brought, by day or by night', async () => {
  const w = await world(), tom = await w.there('Tom'), all = new Map(w.gen1.all), lose = (...g: Theirs[]) => { for (const x of g) w.gen1.all.delete(x.id); }, back = () => { for (const [id, g] of all) w.gen1.all.set(id, g); };
  lose(tom.g); assert.deepEqual(await w.bring(), { brought: 0, left: 0, stuck: 1 }); await w.looked(); const r = await w.to('shut'); assert.ok(!r.ok); assert.match(r.error.message, /^1 person hasn’t been brought/); await sweep(w.env); assert.deepEqual(await w.why(tom.g), [false, 'gone'], 'an hour hasn’t gone by'); back(); assert.deepEqual(await w.bring(), { brought: 1, left: 0, stuck: 0 });
  // (nor when it's lost too many at once to be believed)
  const ada = await w.there('Ada'); all.set(ada.g.id, ada.g); lose(ada.g, tom.g, w.g); await w.bring(); assert.equal((await sweep(w.env, Date.now() + DAY)).held, true); assert.deepEqual(await w.why(ada.g), [false, 'gone']); back(); assert.equal((await w.bring()).brought, 1);
});
test('whoever couldn’t be brought waits behind the rest, and is tried when it’s pressed again', async () => {
  const w = await world(), tom = await w.there('Tom'), ada = await w.there('Ada'), fetch = w.gen1.fetch; let broken = true;
  w.gen1.fetch = async (at, init) => { const r = new Request(at, init), body = await r.clone().text(); return broken && r.url.endsWith('/session') && body.includes(tom.g.id) ? new Response('', { status: 500 }) : fetch(r); };
  assert.deepEqual(await w.bring(), { brought: 1, left: 0, stuck: 1 }); assert.deepEqual([await w.why(tom.g), await w.why(ada.g)], [[false, 'busy'], [true, null]]); broken = false; assert.deepEqual(await w.bring(), { brought: 1, left: 0, stuck: 0 });
});
test('an id that was never one is put aside, and stops nobody else', async () => {
  const w = await world(), tom = await w.there('Tom'), fetch = w.gen1.fetch; for (const id of ['', 'x'.repeat(65)]) await w.run('INSERT INTO found (gen1, at) VALUES (?, 1)', id);
  w.gen1.fetch = async (at, init) => { const r = new Request(at, init), { ids } = await r.clone().json().catch(() => ({})) as { ids?: string[] }; return ids?.some((x) => !x || x.length > 64) ? Response.json({ error: 'That isn’t right.' }, { status: 400 }) : fetch(r); };
  assert.deepEqual(await w.bring(), { brought: 1, left: 0, stuck: 2 }); assert.deepEqual(await w.why(tom.g), [true, null]); assert.deepEqual((await w.db.prepare('SELECT DISTINCT done, why FROM found WHERE length(gen1) NOT BETWEEN 1 AND 64').all()).results, [{ done: null, why: 'refused' }]); await sweep(w.env, Date.now() + 2 * HOUR); assert.equal((await w.bring()).stuck, 2);
});
test('not answering, it brings nobody and marks nobody', async () => {
  const w = await world(), tom = await w.there('Tom'); w.gen1.down = true; assert.equal(await refused(w.t.call(await w.boss(), 'first.bring', {})), 'source_down'); assert.deepEqual(await w.why(tom.g), [false, null]); w.gen1.down = false; assert.equal((await w.bring()).brought, 1);
});
test('only just after confirming it’s them, and not once it’s been stopped', async () => {
  const w = await world(), a = await w.boss(); assert.equal(await refused(w.t.call({ ...a, fresh: false }, 'first.bring', {})), 'confirm'); assert.equal(await refused((await shut(w)).t.call(a, 'first.bring', {})), 'cannot');
});
test('somebody here already keeps the way in they shut, their name, and their sign-in', async () => {
  const w = await world(), tom = await w.there('Tom'), { cookie } = await carryOn(w, tom.g), id = (await who(w, { cookie })).account; await w.run("UPDATE accounts SET gen1_shut = 1, name = 'Tommy', known = 'tommy' WHERE id = ?", id); tom.g.passkeys.push({ ...tom.g.passkeys[0]!, id: 'another-passkey' }); assert.equal((await w.bring()).brought, 0);
  const a = (await w.of(tom.g))!; assert.deepEqual([a.name, a.gen1_shut, a.waiting], ['Tommy', 1, null]); assert.equal(await w.row("SELECT 1 FROM passkeys WHERE id = 'another-passkey'"), null, 'nothing comes through a way in that’s shut'); assert.ok(await w.row('SELECT 1 FROM older WHERE account = ?', id)); assert.ok(await resolved(w, { cookie }));
});
test('somebody here whose account there has gone, with nothing kept of it, doesn’t have it asked for for ever', async () => {
  const w = await world(), tom = await w.there('Tom'); await carryOn(w, tom.g); w.gen1.all.delete(tom.g.id); assert.deepEqual(await w.bring(), { brought: 0, left: 0, stuck: 0 }, 'they’re here, so nobody’s waited for'); await sweep(w.env, Date.now() + 2 * HOUR); assert.deepEqual(await w.why(tom.g), [true, 'gone']); assert.deepEqual(await w.bring(), { brought: 0, left: 0, stuck: 0 }); assert.ok(await w.of(tom.g), 'and what’s here stays');
});
test('somebody who comes just as they’re brought keeps the sign-in there that was made for them last', async () => {
  const w = await world(), tom = await w.there('Tom'), batch = w.db.batch.bind(w.db); let here = ''; w.db.batch = (async (all: D1PreparedStatement[]) => { const r = await batch(all); if (!here && await w.of(tom.g)) { here = '-'; here = (await carryOn(w, tom.g)).cookie; } return r; }) as D1Database['batch'];
  await w.bring(); w.db.batch = batch; assert.ok(here.length > 1); const a = (await w.of(tom.g))!; assert.equal((JSON.parse(await reveal(w.env.KEEP_KEY, 'gen1', a.id, a.gen1_kept!)) as { bearer: string }).bearer, tom.g.bearer);
  await w.run('UPDATE accounts SET gen1_checked = 0'); await resolved(w, { cookie: here }); assert.ok(await resolved(w, { cookie: here }), 'so they aren’t signed out for having ended the other');
});
test('someone who left here isn’t brought back', async () => {
  const w = await world(), tom = await w.there('Tom'), a = await who(w, await carryOn(w, tom.g)); await w.t.ok(testActor({ account: a.account, via: 'system', access: '', fresh: false }), 'identity.remove'); await w.t.settled(); assert.deepEqual(await w.bring(), { brought: 0, left: 0, stuck: 0 }); assert.equal(await w.of(tom.g), null); assert.deepEqual(await w.why(tom.g), [true, 'left']);
});

test('somebody waiting comes in with their passkey, or from there, and then they’re here', async () => {
  for (const way of ['passkey', 'older'] as const) {
    const w = await world(), tom = await w.there('Tom'), name = { name: 'Thomas' }; await w.bring(); Object.assign(tom.g, name); if (way === 'passkey') { const r = await signIn(w, tom.on, { zone: 'Europe/Paris' }); assert.ok(r.ok); assert.equal((r.body as { first?: true }).first, true, 'they’ve only been brought: this is the first time they’ve come'); assert.equal((await w.of(tom.g))!.zone, 'Europe/Paris', 'where they say they are'); const again = await signIn(w, tom.on, { zone: 'Asia/Tokyo' }); assert.ok(again.ok && !('first' in (again.body as object))); assert.equal((await w.of(tom.g))!.zone, 'Europe/Paris', 'and after that it’s theirs to change'); } else { const { r } = await carryOn(w, tom.g); assert.ok(r.ok); assert.equal((r.body as { first: boolean }).first, true, 'they’ve only been brought'); assert.equal(((await carryOn(w, tom.g)).r as unknown as { body: { first: boolean } }).body.first, false); }
    const a = (await w.of(tom.g))!; assert.equal(a.waiting, null, way); assert.equal(a.name, way === 'older' ? 'Thomas' : 'Tom', 'called what they were called there when they came'); const s = await w.row<{ site: string }>('SELECT site FROM sessions WHERE account = ?', a.id); assert.equal(s!.site, 'https://2.inflite.ai');
  }
});
test('somebody waiting is nobody’s to find, and is known in Chat by the key their friends have', async () => {
  const w = await world(), { chat, raw } = keys(), tom = await w.there('Tom', { pub: chat }); await w.bring(); const a = (await w.of(tom.g))!, boss = await w.boss(); assert.equal(await refused(w.t.call(boss, 'keys.of', { params: { account: a.id } })), 'not_found'); assert.equal(await chatKeyOf(w.env, a), raw); assert.equal(await chatKeyOf(w.env, { ...a, box: 'their own' }), 'their own');
  assert.equal(await chatKeyOf(w.env, { id: 'acc_nobody', box: null }), null);
});
test('somebody waiting hears nothing, though a passkey’s taken off there; once they’ve come they do', async () => {
  const w = await world(), tom = await w.there('Tom'), more = async (id: string) => { tom.g.passkeys.push({ ...tom.g.passkeys[0]!, id }); }; await more('second'); await more('third'); await w.bring(); const a = (await w.of(tom.g))!, off = async (id: string) => { tom.g.passkeys = tom.g.passkeys.filter((p) => p.id !== id); await w.run('UPDATE accounts SET gen1_checked = 0 WHERE id = ?', a.id); await w.t.ok(testActor({ account: a.id, via: 'system', access: '', fresh: false }), 'actor.of', { params: { account: a.id } }); await w.t.settled(); };
  await off('second'); assert.equal(await w.row("SELECT 1 FROM passkeys WHERE id = 'second'"), null, 'it’s gone from here as well'); assert.equal(await count(w, 'notices'), 0); await signIn(w, tom.on); await w.t.settled(); await off('third'); assert.equal(await count(w, 'notices'), 1);
});
test('coming from there says where they are, which nobody could until then', async () => {
  const w = await world(), tom = await w.there('Tom'); await w.bring(); assert.equal((await w.of(tom.g))!.zone, 'Europe/London'); await carryOn(w, tom.g); assert.equal((await w.of(tom.g))!.zone, 'Europe/Paris');
  await w.run("UPDATE accounts SET zone = 'Australia/Perth' WHERE gen1 = ?", tom.g.id); await carryOn(w, tom.g); assert.equal((await w.of(tom.g))!.zone, 'Australia/Perth', 'after that it’s theirs to change');
});
test('somebody who comes while what was brought for them is going hears that it is, and can keep it', async () => {
  const w = await world(), tom = await w.there('Tom'), now = Date.now(); for (const n of ['Ada', 'Sam', 'Zoe']) await w.there(n); await w.bring(); w.gen1.all.delete(tom.g.id); await sweep(w.env, now); await sweep(w.env, now + DAY); assert.ok((await w.of(tom.g))!.leaves_told, 'nobody to tell while they’d never come');
  assert.ok((await signIn(w, tom.on)).ok); const a = (await w.of(tom.g))!; assert.deepEqual([a.waiting, a.leaves, a.leaves_told, a.leaves_by], [null, now + 31 * DAY, null, null]);
});
test('bringing somebody can be undone, and done again; until it is, they’re still to be brought', async () => {
  const w = await world(), tom = await w.there('Tom'); await w.bring(); await w.looked(); const gone = async () => { const a = (await w.of(tom.g))!; await w.t.ok(await w.boss(), 'people.remove', { params: { id: a.id }, body: { sure: true, now: true } }); await w.t.ok(testActor({ account: a.id, via: 'system', access: '', fresh: false }), 'identity.remove'); await w.t.settled(); }; await gone();
  assert.equal(await w.of(tom.g), null); assert.deepEqual(await w.why(tom.g), [false, null]); const r = await w.to('shut'); assert.ok(!r.ok); assert.match(r.error.message, /^1 person hasn’t been brought/, 'they’ve nowhere to go but there'); assert.deepEqual(await w.bring(), { brought: 1, left: 0, stuck: 0 }); assert.ok((await w.of(tom.g))!.waiting);
  // (but one who’d deleted theirs there is nobody to bring)
  await w.run('UPDATE accounts SET gen1_gone = 1 WHERE gen1 = ?', tom.g.id); await gone(); assert.deepEqual(await w.why(tom.g), [true, 'left']);
});
test('waiting and deleted there: goes, and nobody else does', async () => {
  const w = await world(), tom = await w.there('Tom'), ada = await w.there('Ada'), sam = await w.there('Sam'), now = Date.now(); await w.there('Zoe'); await w.bring(); const { cookie } = await carryOn(w, ada.g); await w.t.settled(); await w.run('DELETE FROM notices'); w.gen1.all.delete(tom.g.id); await sweep(w.env, now); w.gen1.all.delete(ada.g.id); assert.equal((await w.of(tom.g))!.leaves, null, 'missed once isn’t gone');
  assert.equal((await sweep(w.env, now + DAY)).marked, 1); const a = (await w.of(tom.g))!; assert.deepEqual([a.leaves, a.leaves_told, a.leaves_by, !!a.gen1_gone], [now + 31 * DAY, now + DAY, null, true]); assert.equal(await count(w, 'accounts WHERE leaves IS NOT NULL'), 1);
  const said = async () => (await w.db.prepare('DELETE FROM notices RETURNING account, title').all<{ account: string; title: string }>()).results.map((n) => [n.account, n.title]), boss = (await w.of(w.g))!.id; assert.deepEqual(await said(), [[boss, 'Tom deleted their account in the older InFlite']]);
  // (one who has come keeps what they have, and it's them who's told)
  assert.equal((await sweep(w.env, now + 2 * DAY)).marked, 1); assert.equal((await w.of(ada.g))!.leaves, null); assert.deepEqual(await said(), [[(await w.of(ada.g))!.id, 'Your older InFlite account was deleted']]); assert.ok(await resolved(w, { cookie })); assert.equal((await w.of(sam.g))!.leaves, null); assert.equal((await w.of(tom.g))!.leaves, now + 31 * DAY, 'and it’s said once');
});
/** The site goes back to a version that doesn't know of `waiting`, and they sign in there: they've a sign-in, and nothing says that they've come. */
const cameBefore = async (w: World, g: Theirs, on: Authenticator) => { const was = (await w.of(g))!.waiting; assert.ok(was); const r = await signIn(w, on); assert.ok(r.ok); await w.run('UPDATE accounts SET waiting = ? WHERE gen1 = ?', was, g.id); return { cookie: r.cookieValue }; };
test('somebody who first came while the site was a version that didn’t know they were waited for has come: seen the next time they’re here', async () => {
  const w = await world(), tom = await w.there('Tom'); await w.bring(); const c = await cameBefore(w, tom.g, tom.on); assert.equal((await who(w, c)).account, (await w.of(tom.g))!.id); assert.equal((await w.of(tom.g))!.waiting, null);
});
test('and seen by the night: their older account goes, and theirs here stays, as anyone’s does who has come', async () => {
  const w = await world(), tom = await w.there('Tom'), now = Date.now(); for (const n of ['Ada', 'Sam', 'Zoe']) await w.there(n); await w.bring(); await cameBefore(w, tom.g, tom.on); w.gen1.all.delete(tom.g.id); await w.run('DELETE FROM notices'); await sweep(w.env, now); await sweep(w.env, now + DAY);
  const a = (await w.of(tom.g))!, titles = (await w.db.prepare('SELECT account, title FROM notices').all<{ account: string; title: string }>()).results; assert.deepEqual([a.waiting, a.leaves, a.leaves_told, !!a.gen1_gone], [null, null, null, true]); assert.deepEqual(titles.map((n) => [n.account, n.title]), [[a.id, 'Your older InFlite account was deleted']]);
  // (one who's had their sign-in ended since has still been here)
  const zoe = (await w.db.prepare("SELECT * FROM accounts WHERE name = 'Zoe'").first<Account>())!; assert.ok(zoe.waiting); await w.run('UPDATE accounts SET used = 5 WHERE id = ?', zoe.id); await sweep(w.env, now + DAY); assert.equal(await count(w, "accounts WHERE name = 'Zoe' AND waiting IS NULL"), 1); assert.equal(await count(w, 'accounts WHERE waiting IS NOT NULL'), 2, 'and nobody else has');
});
test('one who was taken for never having come, and is going for it, hears that it is and can keep it', async () => {
  const w = await world(), tom = await w.there('Tom'), now = Date.now(); await w.bring(); const c = await cameBefore(w, tom.g, tom.on); await w.run('UPDATE accounts SET leaves = ?1 + ?2, leaves_told = ?1 WHERE gen1 = ?3', now, 9 * DAY, tom.g.id); await sweep(w.env, now); const a = (await w.of(tom.g))!; assert.deepEqual([a.waiting, a.leaves_told], [null, null]); await w.t.ok(await who(w, c), 'me.keep'); assert.equal((await w.of(tom.g))!.leaves, null);
});
test('whoever runs InFlite can’t remove them at once, sees that they’re here, and bringing them again renames nobody', async () => {
  const w = await world(), tom = await w.there('Tom'); await w.bring(); await cameBefore(w, tom.g, tom.on); const id = (await w.of(tom.g))!.id, boss = await w.boss(); assert.equal((await w.t.ok(boss, 'people.all')).people.find((p) => p.account === id)!.state, 'here');
  assert.equal(await refused(w.t.call(boss, 'people.remove', { params: { id }, body: { sure: true, now: true } })), 'cannot'); assert.equal(await count(w, 'sessions WHERE account <> (SELECT id FROM accounts WHERE role = \'owner\')'), 1, 'and nobody’s signed out');
  await w.run('UPDATE accounts SET waiting = 1 WHERE id = ?', id); tom.g.name = 'Thomas'; await w.run('UPDATE older SET at = 0'); await w.bring(); const a = (await w.of(tom.g))!; assert.deepEqual([a.name, a.waiting], ['Tom', null]);
});
test('somebody waiting whose account there is being deleted hears nothing of it here', async () => { const w = await world(), tom = await w.there('Tom'); await w.bring(); tom.g.deleting = true; await sweep(w.env); assert.equal(await count(w, 'notices'), 0); assert.equal((await w.of(tom.g))!.leaves, null); });

/* ---- the switch ---- */
/** A key locked as the first generation locks one, by a password and by a passkey. */
function keys() { const v = JSON.parse(readFileSync(new URL('../../../packages/crypto/test/vectors.json', import.meta.url), 'utf8')) as { prf: string; gen1: Record<'argon2' | 'passkey', { vault: string; salt: string }> & { password: string }; ak: string }; const chat = PUB; return { v, chat, raw: old.fromJwk({ kty: 'EC', crv: 'P-256', ...chat }) }; }
const PUB = await (async () => { const p = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair, j = await crypto.subtle.exportKey('jwk', p.publicKey) as JsonWebKey; return { x: j.x!, y: j.y! }; })();

test('shut, nothing asks 1.0: the stand-in fails the test if it’s called', async () => {
  const w = await world(), tom = await w.there('Tom'), ada = await join(w, 'Ada'); await w.t.settled(); const s = await shut(w); assert.equal(await w.first(), 'shut'); assert.deepEqual((await w.log()).slice(-1), ['Stopped using the older InFlite']); assert.deepEqual([...w.gen1.all.values()].map((g) => g.bearer), [null, null, null], 'InFlite 2’s own sign-ins there have ended'); assert.ok([...w.gen1.all.values()].filter((g) => !g.made).every((g) => g.cookies.size === 1), 'and nobody’s own have');
  nobodyAsked(w); const a = { ...await who(s, { cookie: w.cookie }), fresh: true }; assert.equal(a.gen1, undefined); assert.ok((await signIn(s, tom.on)).ok); await confirm(s, { cookie: w.cookie, on: w.on }); await s.t.ok(a, 'me.change', { body: { name: 'Maya Jane' } }); await s.t.ok(a, 'keys.get', { query: { old: 'yes' } }); await s.t.ok(await who(s, ada), 'keys.of', { params: { account: ada.id }, query: { chat: 'yes' } });
  assert.ok(!(await s.t.ok(a, 'access.list')).access.some((x) => x.id === 'gen1')); assert.equal(await refused(s.t.call(a, 'access.older', { body: { open: false } })), 'not_found'); assert.equal(await refused(s.t.call(a, 'access.end', { params: { id: 'gen1' } })), 'not_found'); assert.equal((await s.t.ok(a, 'access.notme')).older, undefined); await join(s, 'Sam'); await sweep(s.env, Date.now() + DAY); await s.t.settled(); assert.deepEqual(w.gen1.asked, []);
  assert.equal((await s.row<{ gen1: string | null }>("SELECT gen1 FROM accounts WHERE name = 'Sam'"))!.gen1, null, 'someone joining now has no account there'); assert.equal((await w.to('shut')).ok, true, 'and stopping it again does nothing');
});
test('stopped twice at once, or opened twice, it’s done once, and both are told so', async () => {
  const w = await world(); await w.there('Tom'); await w.bring(); await w.looked(); const at = async () => (await w.row<{ v: string; at: number }>("SELECT v, at FROM settings WHERE k = 'first'"))!, said = async (what: string) => (await w.log()).filter((l) => l === what).length;
  // (the second is let in to all of it but the last step before the first has finished)
  const batch = w.db.batch.bind(w.db); let other: Promise<{ ok: boolean }> | undefined; w.db.batch = (async (all: D1PreparedStatement[]) => { if (all.length > 5 && !other) { const [r] = await Promise.all([batch(all), other = w.to('shut') as Promise<{ ok: boolean }>]); return r; } return batch(all); }) as D1Database['batch'];
  const r = await Promise.all([w.to('shut'), w.to('shut')]); w.db.batch = batch; assert.deepEqual([...r.map((x) => x.ok), (await other)?.ok], [true, true, true]); assert.equal(await said('Stopped using the older InFlite'), 1); assert.equal((await at()).v, 'shut');
  await w.run("UPDATE settings SET at = 7 WHERE k = 'first'"); assert.ok((await w.to('shut')).ok); assert.equal((await at()).at, 7); assert.deepEqual((await Promise.all([w.to('on'), w.to('on')])).map((x) => x.ok), [true, true]); assert.equal(await said('Started using the older InFlite again'), 1);
});
test('shut, a lone sign-in with a passkey stands', async () => {
  const w = await world(), tom = await w.there('Tom'), { cookie } = await carryOn(w, tom.g); assert.equal(await count(w, 'sessions WHERE lone = 1'), 2); const s = await shut(w); assert.equal(await count(w, 'sessions WHERE lone = 1'), 0); nobodyAsked(w); assert.ok(await resolved(s, { cookie })); assert.ok(await resolved(s, { cookie: w.cookie }));
});
test('a sign-in with nothing here but the older InFlite stops it, and so does anything else left', async () => {
  const w = await world(), g = w.gen1.add({ name: 'Tom' }), { cookie } = await carryOn(w, g); await w.bring(); const says = async () => { const r = await w.to('shut'); return r.ok ? '' : `${r.error.code}: ${r.error.message}`; }; assert.match(await says(), /^cannot: Nobody has looked/, 'ids from 1.0 not looked for today count as something left'); await w.looked(); assert.match(await says(), /^cannot: Tom is only signed in through the older InFlite/);
  assert.equal(await w.first(), null); assert.ok(await resolved(w, { cookie })); await w.run("UPDATE settings SET at = ? WHERE k = 'found_at'", Date.now() - 2 * DAY); assert.match(await says(), /^cannot: Nobody has looked/); await w.looked(); await w.run('DELETE FROM sessions WHERE lone = 1 AND account = (SELECT id FROM accounts WHERE gen1 = ?)', g.id); await w.there('Ada'); assert.match(await says(), /^cannot: 1 person hasn’t been brought/); await w.bring(); assert.equal(await says(), ''); assert.ok((await w.of(g))!.gen1);
});
test('1.0 stops answering half-way: still on', async () => {
  const w = await world(), all = []; for (const n of ['Tom', 'Ada', 'Sam']) { const p = await w.there(n); all.push({ ...p, here: (await carryOn(w, p.g)).cookie }); } await w.bring(); await w.looked(); const fetch = w.gen1.fetch; let ended = 0; w.gen1.fetch = async (at, init) => { if (String(at instanceof Request ? at.url : at).endsWith('/end') && ++ended > 2) throw new Error('unreachable'); return fetch(at, init); };
  const r = await w.to('shut'); assert.ok(!r.ok && r.error.code === 'source_down'); assert.equal(ended, 4); assert.equal(await w.first(), null); assert.deepEqual((await w.log()).filter((s) => s.startsWith('Stopped')), []); w.gen1.fetch = fetch;
  // (those it had ended aren't taken for people ending them, and everyone's given another)
  for (const p of all) { assert.ok(await resolved(w, { cookie: p.here })); await signIn(w, p.on); assert.equal((await resolved(w, { cookie: p.here }))?.gen1?.id, p.g.id); } assert.ok((await w.to('shut')).ok); assert.equal(await w.first(), 'shut');
});
test('what it hasn’t been told is told first, and not answering then it’s still on', async () => {
  const w = await world(); await w.bring(); await w.looked(); await w.run("INSERT INTO owed (gen1, what, say, at) VALUES (?, 'rename', 'Maya Jane', 1)", w.g.id); w.gen1.down = true; const r = await w.to('shut'); assert.ok(!r.ok && r.error.code === 'source_down'); assert.equal(await count(w, 'owed'), 1); assert.equal(await w.first(), null); w.gen1.down = false; assert.ok((await w.to('shut')).ok); assert.equal(w.g.name, 'Maya Jane'); assert.equal(await count(w, 'owed'), 0);
});
test('a password changed there since they were brought is the one that opens the copy', async () => {
  const w = await world(), tom = await w.there('Tom'); await w.bring(); tom.g.vault = 'a-new-vault'; await w.run('UPDATE older SET at = at - ?', 13 * HOUR); await w.looked(); assert.ok((await w.to('shut')).ok); const a = (await w.of(tom.g))!, o = (await w.row<{ kept: string }>('SELECT kept FROM older WHERE account = ?', a.id))!; assert.equal((JSON.parse(await reveal(w.env.KEEP_KEY, 'older', a.id, o.kept)) as { vault: string }).vault, 'a-new-vault');
});
test('an account that was still to be made there is given up', async () => {
  const w = await world(); w.gen1.down = true; const ada = await join(w, 'Ada'); w.gen1.down = false; assert.equal(await count(w, 'accounts WHERE gen1_wanted = 1'), 1); await shut(w); assert.deepEqual(await w.row('SELECT gen1, gen1_made, gen1_wanted FROM accounts WHERE id = ?', ada.id), { gen1: null, gen1_made: 0, gen1_wanted: 0 }); assert.ok(await resolved(await after(w), ada));
});
test('This wasn’t me still ends everything for someone whose passkeys are all from the old address', async () => {
  const w = await world(), on = new Authenticator(), g = w.gen1.add({ name: 'Tom' }), RP = 'georgefarrowgreen.com', first = await w.gen1.passkey(g, on, RP); await w.gen1.passkey(g, new Authenticator(), RP); const { cookie } = await carryOn(w, g); await w.run('UPDATE sessions SET lone = 0'); const s = await shut(w);
  await confirm(s, { cookie, on }); const a = await who(s, { cookie }); assert.ok(a.fresh); assert.equal((await s.t.ok(a, 'access.notme')).keys, 'gone'); assert.deepEqual((await w.db.prepare('SELECT id FROM passkeys WHERE account = ?').bind(a.account).all()).results, [{ id: first }]);
});
test('opened again, everyone has a sign-in there on their next visit, and gen1_shut is as it was', async () => {
  const w = await world(), tom = await w.there('Tom'), { cookie } = await carryOn(w, tom.g); await w.run('UPDATE accounts SET gen1_shut = 1 WHERE gen1 = ?', tom.g.id); const s = await shut(w); assert.equal((await who(s, { cookie })).gen1, undefined); assert.ok((await w.to('on')).ok); assert.equal(await w.first(), 'on'); assert.deepEqual((await w.log()).slice(-1), ['Started using the older InFlite again']); const o = await after(w); assert.ok(o.env.GEN1);
  for (const c of [cookie, w.cookie]) { await resolved(o, { cookie: c }); assert.ok((await who(o, { cookie: c })).gen1); } assert.equal((await w.of(tom.g))!.gen1_shut, 1); assert.equal((await w.of(w.g))!.gen1_shut, 0); assert.equal((await w.bring()).stuck, 0);
});
test('ended from here while it was stopped, their sign-ins there end when it’s opened, before another’s made', async () => {
  const w = await world(), tom = await w.there('Tom'), { cookie } = await carryOn(w, tom.g), s = await shut(w); await s.t.ok({ ...await who(s, { cookie }), fresh: true }, 'signout.others'); assert.equal(tom.g.cookies.size, 1); await w.to('on'); const o = await after(w); await resolved(o, { cookie }); assert.equal(tom.g.cookies.size, 0); assert.ok((await who(o, { cookie })).gen1, 'and the new one wasn’t ended with them'); assert.equal(await count(w, 'owed'), 0);
});
test('it’s only for whoever runs InFlite, though it’s the front door that asks', async () => { const w = await world(), tom = await w.there('Tom'); await w.bring(); assert.equal(await refused(w.t.call(testActor({ account: (await w.of(tom.g))!.id, via: 'system', access: '', fresh: false }), 'identity.join', { body: { to: 'on' } })), 'not_allowed'); });
test('someone who came to lean on it at the last moment keeps it on', async () => {
  const w = await world(); await w.bring(); await w.looked(); const g = w.gen1.add({ name: 'Tom', passkeys: [] }), fetch = w.gen1.fetch; let once = true; w.gen1.fetch = async (at, init) => { const r = await fetch(at, init); if (once && String(at instanceof Request ? at.url : at).endsWith('/end')) { once = false; await carryOn(w, g); } return r; };
  const r = await w.to('shut'); assert.ok(!r.ok && r.error.code === 'changed_elsewhere'); assert.equal(await w.first(), null);
});
test('someone who came at the last moment with a passkey has their old key kept before it’s stopped', async () => {
  const w = await world(); await w.bring(); await w.looked(); const on = new Authenticator(), g = w.gen1.add({ name: 'Tom' }), fetch = w.gen1.fetch; await w.gen1.passkey(g, on); let once = true; w.gen1.fetch = async (at, init) => { const r = await fetch(at, init); if (once && String(at instanceof Request ? at.url : at).endsWith('/end')) { once = false; await signIn(w, on); } return r; };
  const r = await w.to('shut'), kept = async () => count(w, `older WHERE account = '${(await w.of(g))!.id}'`); assert.ok(!r.ok && r.error.code === 'changed_elsewhere'); assert.equal(await w.first(), null); assert.equal(await kept(), 0); assert.ok((await w.to('shut')).ok); assert.equal(await kept(), 1);
});
test('someone being removed here, who leaned on it, doesn’t hold it up', async () => {
  const w = await world(), g = w.gen1.add({ name: 'Tom' }); await carryOn(w, g); await w.bring(); await w.looked(); assert.equal((await w.to('shut')).ok, false); await w.run('UPDATE accounts SET gone = 1, leaves = 1 WHERE gen1 = ?', g.id); assert.equal(await count(w, 'sessions WHERE lone = 1'), 2); const r = await w.to('shut'); assert.ok(r.ok, JSON.stringify(r));
});
test('stopped while too many couldn’t be found there, nobody’s asked to agree that they’ve gone', async () => {
  const w = await world(); for (const n of ['Tom', 'Ada', 'Sam']) { const p = await w.there(n); await carryOn(w, p.g); } await w.bring(); await w.run("UPDATE accounts SET gone_seen = 1 WHERE name IN ('Tom', 'Ada', 'Sam')"); assert.equal(await unsure(w.db), 3); await w.looked(); assert.ok((await w.to('shut')).ok); assert.equal(await unsure(w.db), 0); await w.to('on'); assert.equal(await unsure(w.db), 3);
});

test('the old Chat key opens from the copy, by password and by passkey, with has.gen1 false', async () => {
  const w = await world(), { v } = keys(), un = (s: string) => new Uint8Array(Buffer.from(s, 'base64url')), tom = await w.there('Tom', { salt: v.gen1.argon2.salt, vault: v.gen1.argon2.vault, pub: PUB }); tom.g.passkeys[0]!.vault = v.gen1.passkey.vault; const s = await shut(w); nobodyAsked(w);
  const r = await signIn(s, tom.on); assert.ok(r.ok); const a = await who(s, { cookie: r.cookieValue }), has = (await s.t.ok(a, 'me.get')).has; assert.deepEqual([has.gen1, has.oldKey, has.earlier], [false, true, undefined]); const got = (await s.t.ok({ ...a, fresh: true }, 'keys.get', { query: { old: 'yes' } })).old!;
  const mine = await old.openVault({ vault: got.vault!, salt: got.salt!, password: v.gen1.password }); assert.ok(mine.d); assert.deepEqual(await old.openVault({ vault: got.passkeys.find((p) => p.id === tom.passkey)!.vault!, prf: un(v.prf) }), mine); assert.equal((await s.t.ok({ ...a, fresh: false }, 'keys.get', { query: { old: 'yes' } })).old, null);
  // (brought, it isn't offered again)
  await w.run("INSERT INTO sealed (account, name, iv, box, epoch, pub) VALUES (?, 'chat', 'i', 'b', 1, ?)", a.account, old.fromJwk({ kty: 'EC', crv: 'P-256', ...PUB })); assert.equal((await s.t.ok(a, 'me.get')).has.oldKey, undefined);
  // (and a copy that won't open is only said to the log)
  await w.run('DELETE FROM sealed'); await w.run("UPDATE older SET kept = 'k1.bad.bad'"); assert.equal((await s.t.ok(a, 'me.get')).has.oldKey, undefined);
});
test('an earlier account key that’s still kept is said, and not after its time', async () => {
  const w = await world(), a = await w.boss(), add = (e: number, until: number) => w.run('INSERT INTO old_keys (account, epoch, body, until) VALUES (?, ?, ?, ?)', a.account, e, '{}', until); await add(1, Date.now() - 1); assert.equal((await w.t.ok(a, 'me.get')).has.earlier, undefined); await add(2, Date.now() + MIN); assert.equal((await w.t.ok(a, 'me.get')).has.earlier, true);
});
