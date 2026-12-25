// Asking for an account to be deleted: fourteen days to think better of it, being told, being removed, and what happens to the date when an
// older version has been running meanwhile.
import assert from 'node:assert/strict'; import { mock, test, type TestContext } from 'node:test';
import type { Actor, Reply } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { sweep } from '../src/sweep.ts'; import { carryOn, cookieOf, did, invited, join, joining, refused, resolved, signIn, who, world, type Person, type World } from './support/people.ts';
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, START = Date.parse('2026-12-22T09:00:00Z'), SURE = { sure: 'delete my account' as const }, KEEP = 'You asked for it to be deleted. If you’ve changed your mind, open InFlite and keep it.';
const system = (account = 'acc_inflite') => testActor({ account, via: 'system', access: '', fresh: false }), toldBy = (r: Reply) => { assert.ok(r.ok); return (r.tell ?? []).map((t) => [t.account, t.title, t.url, t.tag, t.kind]); };
/** The clock everything here goes by, until the test's over. */
function clock(t: TestContext, at = START) { mock.timers.enable({ apis: ['Date'], now: at }); t.after(() => mock.timers.reset()); return { to: (x: number) => mock.timers.setTime(x), on: (ms: number) => mock.timers.setTime(Date.now() + ms) }; }
const rowOf = async (w: World, id: string) => (await w.row<{ leaves: number | null; leaves_told: number | null; gone: number | null }>('SELECT leaves, leaves_told, gone FROM accounts WHERE id = ?', id))!;
const asks = async (w: World, p: Person) => { const { leaves } = await w.t.ok({ ...await who(w, p), fresh: true }, 'me.delete', { body: SURE }); return Date.parse(leaves!); };
const goes = async (w: World) => (await w.t.ok(system(), 'identity.gone')).accounts, due = (w: World) => w.t.call(system(), 'identity.due');
const own = (w: World, id: string, email = 'maya@home.example') => w.db.prepare('UPDATE accounts SET email = ?, email_own = 1 WHERE id = ?').bind(email, id).run();
/** Every ten minutes, and each night, as it is when all's well: from now until then. */
async function nights(w: World, until: number, tick: { to(x: number): void }) { const gone: string[] = [], told: unknown[] = []; for (let at = Date.now(); at < until; at = Math.min(until, at + 6 * HOUR)) { tick.to(at); told.push(...toldBy(await due(w))); await sweep(w.env, at); gone.push(...await goes(w)); } tick.to(until); return { gone, told }; }

test('asking for it to go gives fourteen days, and asking twice keeps the first date', async (t) => {
  const c = clock(t), w = world(), p = await join(w), a = await who(w, p), r = await w.t.call(a, 'me.delete', { body: SURE }), leaves = START + 14 * DAY; assert.ok(r.ok); assert.deepEqual(r.body, { ok: true, leaves: new Date(leaves).toISOString() }, 'with no address that’s theirs, there’s nowhere to write'); assert.deepEqual(r.cookie, []);
  assert.deepEqual(toldBy(r), [[p.id, 'Your account will be deleted on 5 January', '/', 'leaving', 'account']], 'so what gets their notifications hears of it'); assert.deepEqual(await rowOf(w, p.id), { leaves, leaves_told: null, gone: null }); assert.equal((await w.t.ok(a, 'me.get')).leaves, new Date(leaves).toISOString()); assert.equal((await who(w, p)).leaving, true);
  c.on(3 * DAY); const again = await w.t.call(a, 'me.delete', { body: SURE }); assert.deepEqual([(await did<{ leaves: string }>(Promise.resolve(again))).leaves, toldBy(again)], [new Date(leaves).toISOString(), []]); assert.equal((await rowOf(w, p.id)).leaves, leaves); assert.equal((await w.row<{ n: number }>("SELECT COUNT(*) n FROM events WHERE say = 'Asked for your account to be deleted'"))!.n, 1);
  assert.equal(await refused(w.t.call({ ...a, fresh: false }, 'me.delete', { body: SURE })), 'confirm');
});
test('an address that’s theirs is written to, once, and one that was only written down never is', async (t) => {
  clock(t); const w = world(), p = await join(w), q = await join(w, 'Tom'), a = await who(w, p), b = await who(w, q); await own(w, p.id); await w.db.prepare("UPDATE accounts SET email = 'tom@home.example' WHERE id = ?").bind(q.id).run();
  const r = await w.t.call(a, 'me.delete', { body: SURE }); assert.deepEqual((await did<{ post: unknown }>(Promise.resolve(r))).post, { to: 'maya@home.example', kind: 'leaving', values: { leaves: '2027-01-05T09:00:00.000Z', zone: 'Europe/London' } }); assert.deepEqual(toldBy(r), [], 'or they’d have it twice'); assert.equal((await w.t.ok(a, 'me.delete', { body: SURE })).post, undefined);
  assert.equal((await w.t.ok(b, 'me.delete', { body: SURE })).post, undefined); assert.deepEqual((await w.t.ok(a, 'me.delete', { body: { ...SURE, now: true } })).post, { to: 'maya@home.example', kind: 'left', values: {} }); assert.equal((await w.t.ok(b, 'me.delete', { body: { ...SURE, now: true } })).post, undefined);
});
test('a token, an app and another device stop at once, and this one goes on', async (t) => {
  clock(t); const w = world(), p = await join(w), a = await who(w, p), other = await signIn(w, p.on), token = await w.t.ok(a, 'token.make', { body: { name: 'x', scopes: ['day:read'] } }), grant = 'g'.repeat(40); await w.t.ok(system(p.id), 'app.grant', { body: { name: 'An app', scopes: ['day:read'], grant } }); assert.ok(await resolved(w, { token: token.token }) && await resolved(w, { token: grant }) && await resolved(w, { cookie: other.cookieValue }));
  await asks(w, p); for (const x of [{ token: token.token }, { token: grant }, { cookie: other.cookieValue }]) assert.equal(await resolved(w, x), null); assert.ok(await resolved(w, p));
  // (they can still sign in on another, which is how they'd keep it)
  const back = await signIn(w, p.on), b = await who(w, { cookie: back.cookieValue }); assert.equal(b.leaving, true); await w.t.ok(b, 'me.keep'); assert.equal((await who(w, p)).leaving, undefined);
});
test('nothing’s done in the name of someone who’s leaving, and it is again once they stay', async (t) => {
  clock(t); const w = world(), p = await join(w), of = async () => (await w.t.ok(system(p.id), 'actor.of', { params: { account: p.id } })).actor; assert.ok(await of()); await asks(w, p); assert.equal(await of(), null); assert.equal((await w.t.ok(system(p.id), 'identity.reach')).name, 'Maya', 'though they can be told things'); await w.t.ok(await who(w, p), 'me.keep'); assert.ok(await of());
});
test('an invitation from someone who’s leaving opens nothing, and does again if they stay', async (t) => {
  clock(t); const w = world(), p = await join(w), q = await join(w, 'Tom'), code = await invited(w, { by: p.id, space: 'spc_home' }), begun = await joining(w, 'Ada', { code }), look = () => w.t.call(null, 'invite.look', { params: { code } }); await asks(w, p); assert.equal(await refused(look()), 'not_found');
  assert.equal(await refused(w.t.call(null, 'join.start', { body: { invite: code, name: 'Ada' } })), 'not_found'); assert.equal(await refused(w.t.call(null, 'join.finish', { body: begun.body })), 'not_found', 'nor for someone half way through'); assert.equal(await refused(w.t.call(await who(w, q), 'invite.accept', { body: { code } })), 'not_found'); await w.t.ok(await who(w, p), 'me.keep'); assert.ok((await look()).ok);
});
test('keeping it: twice is once, it’s written down, and what was waiting to be said about it isn’t', async (t) => {
  const c = clock(t), w = world(), p = await join(w), a = await who(w, p); await asks(w, p); await w.db.prepare("INSERT INTO notices (account, at, title, body, tag) VALUES (?, 1, 'x', 'y', 'leaving')").bind(p.id).run(); c.on(DAY);
  const me = await w.t.call(a, 'me.keep'); assert.ok(me.ok && me.touched!.some((x) => x.space === p.id)); assert.equal((me.body as { leaves?: string }).leaves, undefined); assert.deepEqual(await rowOf(w, p.id), { leaves: null, leaves_told: null, gone: null }); assert.ok((await w.t.ok(a, 'me.keep')).name); assert.deepEqual(toldBy(await due(w)), []);
  assert.deepEqual((await w.db.prepare("SELECT say FROM events WHERE say LIKE '%your account%' ORDER BY at").all()).results, [{ say: 'Asked for your account to be deleted' }, { say: 'Kept your account' }]);
  // (asked again, it's fourteen days again)
  assert.equal(await asks(w, p), START + 15 * DAY);
});

test('fourteen days, not a minute less: told two days before, then gone, and only by the front door', async (t) => {
  const c = clock(t), w = world(), p = await join(w), q = await join(w, 'Tom'), leaves = await asks(w, p); assert.deepEqual(await nights(w, leaves - 2 * DAY, c), { gone: [], told: [] }); c.to(leaves - 2 * DAY - MIN); assert.deepEqual(toldBy(await due(w)), []);
  c.to(leaves - 2 * DAY); const r = await due(w); assert.deepEqual(toldBy(r), [[p.id, 'Your account will be deleted on 5 January', '/', 'leaving', 'account']]); assert.equal(r.ok && r.tell![0]!.body, KEEP); assert.deepEqual(toldBy(await due(w)), [], 'once'); assert.equal((await rowOf(w, p.id)).leaves_told, leaves - 2 * DAY);
  await nights(w, leaves - MIN, c); await sweep(w.env, leaves - MIN); assert.deepEqual(await goes(w), []); assert.ok(await resolved(w, p)); c.to(leaves); assert.deepEqual(await goes(w), [p.id]); assert.equal((await rowOf(w, p.id)).gone, leaves);
  assert.equal(await resolved(w, p), null, 'they’re out from then on'); assert.equal((await signIn(w, p.on)).ok, false); assert.deepEqual(await goes(w), [p.id], 'and named until it’s done'); assert.equal((await w.t.ok(system(p.id), 'identity.reach')).name, 'Maya', 'an address can still be asked for'); await w.t.ok(system(p.id), 'identity.remove'); assert.deepEqual(await goes(w), []); assert.ok(await resolved(w, q));
});
test('nobody goes until 48 hours after being told', async (t) => {
  const c = clock(t), w = world(), p = await join(w), leaves = await asks(w, p), told = leaves + 5 * HOUR; for (let at = START; at <= told; at += DAY) await sweep(w.env, at); await sweep(w.env, told); c.to(told); assert.deepEqual(await goes(w), [], 'the time’s up, and nobody’s told them');
  assert.deepEqual(toldBy(await due(w)).map((x) => x[1]), ['Your account will be deleted on 7 January'], 'the day it really will be'); for (const at of [told + DAY, told + 2 * DAY - 1]) { await sweep(w.env, at); c.to(at); assert.deepEqual(await goes(w), []); } c.to(told + 2 * DAY); assert.deepEqual(await goes(w), [p.id]);
});
test('the day is the one it is where they are', async (t) => {
  clock(t, Date.parse('2026-12-22T22:30:00Z')); const w = world(), p = await join(w); await w.db.prepare("UPDATE accounts SET zone = 'Pacific/Auckland'").run(); assert.equal(toldBy(await w.t.call(await who(w, p), 'me.delete', { body: SURE }))[0]![1], 'Your account will be deleted on 6 January');
});
test('removed by whoever runs InFlite, then kept while the site was a version that didn’t know of that: their own asking is theirs to take back', async (t) => {
  clock(t); const w = world(), p = await join(w), a = await who(w, p); await w.db.prepare("UPDATE accounts SET leaves_by = 'owner' WHERE id = ?").bind(p.id).run(); await asks(w, p); assert.ok((await w.t.ok(a, 'me.keep')).name); assert.deepEqual(await rowOf(w, p.id), { leaves: null, leaves_told: null, gone: null });
  // (but not one who's removed now, who asks for it as well)
  await w.db.prepare("UPDATE accounts SET leaves = 9e12, leaves_by = 'owner' WHERE id = ?").bind(p.id).run(); await w.t.ok(a, 'me.delete', { body: SURE }); assert.equal(await refused(w.t.call(a, 'me.keep')), 'not_allowed');
});
test('kept on the last day', async (t) => {
  const c = clock(t), w = world(), p = await join(w), leaves = await asks(w, p); await nights(w, leaves - MIN, c); assert.ok((await rowOf(w, p.id)).leaves_told); await w.t.ok(await who(w, p), 'me.keep'); assert.deepEqual(await nights(w, leaves + 20 * DAY, c), { gone: [], told: [] }); assert.ok(await resolved(w, p));
});
test('it can’t be kept once it’s going, however close the two are', async (t) => {
  const c = clock(t), w = world(), p = await join(w), a = await who(w, p), leaves = await asks(w, p); await nights(w, leaves, c); await sweep(w.env, leaves); const [r, gone] = await Promise.all([w.t.call(a, 'me.keep'), goes(w)]); assert.ok(r.ok !== gone.includes(p.id), 'one or the other');
  if (r.ok) { await w.db.prepare('UPDATE accounts SET leaves = ?1, leaves_told = ?1 - ?2').bind(leaves, 2 * DAY).run(); await goes(w); } const no = await w.t.call(a, 'me.keep'); assert.ok(!no.ok && no.error.code === 'cannot'); assert.equal(no.error.message, 'This account is already being deleted.'); assert.equal((await rowOf(w, p.id)).gone, leaves);
});

test('after a week of the version before, nobody waiting to go is deleted, and each has a fresh date and is told', async (t) => {
  const c = clock(t), w = world(), p = await join(w), q = await join(w, 'Tom'), r = await join(w, 'Ada'); await sweep(w.env, START); const leaves = await asks(w, p); await asks(w, q); await w.db.prepare('UPDATE accounts SET leaves = ?, leaves_told = ? WHERE id = ?').bind(START + DAY, START, q.id).run();
  // (seven nights of an older one, which knows of no dates and writes nothing down)
  const back = START + 8 * DAY; c.to(back); assert.deepEqual(await goes(w), [], 'not even if the front door asks first'); assert.equal((await sweep(w.env, back)).late, 2); assert.deepEqual(await goes(w), []);
  for (const x of [p, q]) assert.deepEqual(await rowOf(w, x.id), { leaves: back + 14 * DAY, leaves_told: null, gone: null }); assert.equal((await rowOf(w, r.id)).leaves, null); assert.ok(leaves < back + 14 * DAY);
  const told = await due(w); assert.deepEqual(toldBy(told).sort(), [p, q].map((x) => [x.id, 'Your account will now be deleted on 13 January', '/', 'leaving', 'account']).sort()); assert.ok(told.ok && told.tell!.every((x) => x.body === KEEP)); assert.equal((await sweep(w.env, back + DAY)).late, 0, 'once'); assert.deepEqual(toldBy(await due(w)), []);
  c.to(back + DAY); assert.deepEqual((await nights(w, back + 14 * DAY + HOUR, c)).gone.sort(), [p.id, q.id].sort(), 'and then they go');
});
test('without the first generation a missed night is seen all the same', async (t) => {
  clock(t); const w = world({ gen1: false }), p = await join(w); await sweep(w.env, START); await asks(w, p); assert.equal((await sweep(w.env, START + 5 * DAY)).late, 1); assert.equal((await rowOf(w, p.id)).leaves, START + 19 * DAY);
});
test('a sweep an hour late moves nobody, and one more than that late does', async (t) => {
  clock(t); const w = world(), p = await join(w), leaves = await asks(w, p); await sweep(w.env, START); for (const [after, moved] of [[25 * HOUR, 0], [30 * HOUR, 0], [30 * HOUR + 1, 1]] as const) { await w.db.prepare("UPDATE ran SET at = ? WHERE what = 'sweep'").bind(START).run(); assert.equal((await sweep(w.env, START + after)).late, moved); } assert.notEqual((await rowOf(w, p.id)).leaves, leaves);
});
test('the first night moves nobody, and until it has run nobody goes', async (t) => {
  const c = clock(t), w = world(), p = await join(w), leaves = await asks(w, p); await w.db.prepare('UPDATE accounts SET leaves_told = ? WHERE id = ?').bind(leaves - 3 * DAY, p.id).run(); c.to(leaves); assert.deepEqual(await goes(w), []); assert.equal((await sweep(w.env, leaves)).late, 0); assert.equal((await rowOf(w, p.id)).leaves, leaves); assert.deepEqual(await goes(w), [p.id]);
});
test('a night that wasn’t swept keeps everyone, since nobody can say what was running', async (t) => {
  const c = clock(t), w = world(), p = await join(w), leaves = await asks(w, p); await nights(w, leaves - HOUR, c); await w.db.prepare("UPDATE ran SET at = ? WHERE what = 'sweep'").bind(leaves - 31 * HOUR).run(); c.to(leaves); assert.deepEqual(await goes(w), []); await w.db.prepare("UPDATE ran SET at = ? WHERE what = 'sweep'").bind(leaves - 30 * HOUR).run(); assert.deepEqual(await goes(w), [p.id]);
});
test('someone the version before marked while they were waiting is let back in, and hears of their fresh date', async (t) => {
  const c = clock(t); for (const at of [START + 5 * DAY, START + 15 * DAY]) { c.to(START); const w = world(), p = await join(w); await sweep(w.env, START); await asks(w, p); await w.db.prepare('UPDATE accounts SET gone = ? WHERE id = ?').bind(at, p.id).run(); c.to(at + HOUR); assert.deepEqual(await goes(w), []); const r = await sweep(w.env, at + HOUR); assert.deepEqual([r.back, r.late], [1, 1]); assert.deepEqual(await rowOf(w, p.id), { leaves: at + HOUR + 14 * DAY, leaves_told: null, gone: null }); assert.ok((await signIn(w, p.on)).ok); }
});
test('now means now: everything’s gone, and this browser’s signed out', async (t) => {
  clock(t); const w = world(), p = await join(w), a = await who(w, p); await asks(w, p); const r = await w.t.call(a, 'me.delete', { body: { ...SURE, now: true } }); assert.deepEqual(r.ok && r.body, { ok: true, leaves: null }); assert.match(r.ok ? r.cookie![0]! : '', /Max-Age=0/); assert.equal(await w.row('SELECT 1 FROM accounts WHERE id = ?', p.id), null); assert.equal(await resolved(w, p), null); assert.equal(await refused(w.t.call(system(p.id), 'identity.reach')), 'not_found');
});
test('once somebody’s gone, the owner’s list of what was done says nothing of who they were', async () => {
  const w = world(), p = await join(w), tom = await join(w, 'Tom'), log = (say: string, about: string) => w.db.prepare('INSERT INTO owner_log (at, say, about) VALUES (?, ?, ?)').bind(Date.now(), say, about).run(), said = async () => (await w.db.prepare('SELECT say FROM owner_log ORDER BY id').all<{ say: string }>()).results.map((r) => r.say), { name } = (await w.row<{ name: string }>('SELECT name FROM accounts WHERE id = ?', p.id))!;
  await log(`Made ${name} a guest`, p.id); await log('Signed Margaret out everywhere', p.id); await log('Made Tom a guest', tom.id); await w.t.ok(system(p.id), 'identity.remove');
  assert.deepEqual(await said(), ['Made somebody who’s left a guest', 'Something about somebody who’s left', 'Made Tom a guest']);
});
test('someone from the first generation who’s asked to go can come back by it to stay', async (t) => {
  clock(t); const w = world(), g = w.gen1.add({ authAt: Date.now() }), { cookie } = await carryOn(w, g), a: Actor = { ...await who(w, { cookie }), fresh: true }; assert.equal((await w.t.ok(a, 'me.delete', { body: SURE })).post!.to, 'maya@home.example', 'the first generation proved that one'); const next = await carryOn(w, g); assert.ok(cookieOf(next.r)); await w.t.ok(await who(w, next), 'me.keep'); assert.equal((await who(w, { cookie })).leaving, undefined);
});
