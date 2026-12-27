// The owner's side: it's them and nobody else, with nothing of InFlite's asked; what they say is kept, told once, and can be put right.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import type { StatusPart } from '@inflite/contract'; import { hashText } from '@inflite/server'; import { testActor, testDb, tester } from '@inflite/server/testing.ts'; import { toMake } from '@inflite/server/webauthn.ts';
import { Authenticator, b64, type Lie } from '../../identity/test/support/authenticator.ts'; import { jsonc } from '../../../tools/source.mjs';
import { daysOf } from '../src/days.ts'; import { DAY, HOUR, MIN, type Env } from '../src/env.ts'; import { inside, owner, signedIn, span } from '../src/owner.ts'; import { incidentOf, incidentsSince, works } from '../src/save.ts'; import type { Note } from '../src/tell.ts';

const HOME = 'https://status2.inflite.ai', NOW = Date.parse('2027-03-14T14:10:00Z');
globalThis.fetch = (async (u: string) => { throw new Error(`nothing of InFlite's may be asked: ${u}`); }) as unknown as typeof fetch;
interface Said { status: number; body: { ok?: true; id?: string; options?: { challenge: string }; error?: { code: string; message: string; field?: string; retry?: number } }; cookie: string | null }
const put = (db: D1Database, table: string, r: object) => db.prepare(`INSERT INTO ${table} (${Object.keys(r).join(', ')}) VALUES (${Object.keys(r).map((_, i) => `?${i + 1}`).join(', ')})`).bind(...Object.values(r)).run();
const n = async (db: D1Database, table: string) => (await db.prepare(`SELECT count(*) AS n FROM ${table}`).first<number>('n'))!;

/** The status page, whose owner has a passkey that InFlite has told it of. */
async function place(o: { counts?: boolean; origins?: string } = {}) {
  const env = { DB: testDb(join(import.meta.dirname, '../migrations')), OWN: HOME, WATCHES: 'https://2.inflite.ai', ORIGINS: o.origins ?? HOME, RP_ID: 'inflite.ai', KEEP_KEY: 'k'.repeat(40) } as unknown as Env, t = tester('status', inside, env), door = testActor({ via: 'system' });
  const phone = new Authenticator({ origin: HOME, counts: o.counts }), key = async (on: Authenticator) => { const c = await on.make(toMake({ challenge: 'AAAA', rp: 'inflite.ai', user: 'acc_maya', name: 'Maya', not: [] })); return { id: c.id as string, key: await on.spki(c.id as string), alg: -7, count: on.counts ? 1 : 0 }; };
  const mine = await key(phone), tells = (keys: (typeof mine)[]) => t.ok(door, 'status.owners', { body: { keys } }); await tells([mine]);
  const p = { env, db: env.DB, phone, mine, key, tells, leaves: () => t.ok(door, 'status.out'), now: NOW, cookie: '',
    async ask(method: string, path: string, body?: unknown, h: Record<string, string | null> = {}): Promise<Said> {
      const headers = new Headers({ origin: HOME, ...(p.cookie ? { cookie: p.cookie } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }); for (const [k, v] of Object.entries(h)) if (v === null) headers.delete(k); else headers.set(k, v);
      const r = await owner(new Request(HOME + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, undefined, p.now); assert.ok(r, `${method} ${path} is one of its own`); return { status: r.status, body: await r.json() as Said['body'], cookie: r.headers.get('set-cookie') };
    },
    async options() { const r = await p.ask('POST', '/owner/start'); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.options as unknown as Record<string, unknown>; },
    async enter(on = phone, lie: Lie = {}) { const r = await p.ask('POST', '/owner', { credential: await on.use(await p.options(), lie) }); if (r.cookie) p.cookie = r.cookie.split(';')[0]!; return r; },
    async in() { const r = await p.enter(); assert.equal(r.status, 200, JSON.stringify(r.body)); return p; },
    async ok(method: string, path: string, body?: unknown) { const r = await p.ask(method, path, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; },
    async no(method: string, path: string, body?: unknown) { const r = await p.ask(method, path, body); assert.ok(r.body.error, 'it was to be refused'); return r.body.error; },
    /** what's still to be told, and how */
    async told() { return (await env.DB.prepare('SELECT id, way, note FROM tell ORDER BY next, id, way').all<{ id: string; way: string; note: string }>()).results.map((r) => ({ ...r, note: JSON.parse(r.note) as Note })); },
  }; return p;
}
const wrong = { title: 'Chat is slow', words: 'Messages are taking a minute or two.', parts: ['chat'] as StatusPart[] };

/* ---- whose it is ---- */
test('a passkey of the owner’s signs in with InFlite off, for twelve hours', async () => {
  const p = await place(), o = await p.options(); assert.equal(o.rpId, 'inflite.ai'); assert.deepEqual(o.allowCredentials, [], 'anyone may ask, so it doesn’t say which are theirs'); assert.equal('extensions' in o, false); assert.equal(o.userVerification, 'required');
  const r = await p.enter(); assert.equal(r.status, 200); assert.match(r.cookie!, /^__Host-status=[\w-]{40,}; Path=\/; Max-Age=43200; HttpOnly; Secure; SameSite=Strict$/); assert.doesNotMatch(r.cookie!, /domain/i);
  const seat = p.cookie.split('=')[1]!; assert.equal(await p.db.prepare('SELECT hash FROM seats').first('hash'), await hashText(seat), 'only its hash is kept'); await p.ok('POST', '/owner/incidents', wrong);
  p.now += 12 * HOUR; assert.equal((await p.no('POST', '/owner/incidents', wrong)).code, 'signed_out'); await p.in(); assert.equal(await n(p.db, 'seats'), 1, 'and what’s run out goes');
});
test('signing out of InFlite ends it, on every device, and the passkey still works', async () => {
  const p = await place(); await p.in(); await p.in(); assert.equal(await n(p.db, 'seats'), 2); await p.leaves(); assert.equal(await n(p.db, 'seats'), 0); assert.equal((await p.no('POST', '/owner/incidents', wrong)).code, 'signed_out'); await p.in(); await p.ok('POST', '/owner/incidents', wrong);
});
test('someone else’s doesn’t', async () => {
  const p = await place(), tom = new Authenticator({ origin: HOME }); await p.key(tom); const r = await p.enter(tom); assert.equal(r.status, 403); assert.match(r.body.error!.message, /isn’t the owner’s/); assert.equal(r.cookie, null);
  // (signed by theirs, and passed off as the owner's)
  assert.equal((await p.enter(tom, { id: p.mine.id })).status, 400); assert.equal(await n(p.db, 'seats'), 0); for (const lie of [{ verified: false }, { rp: 'evil.example' }, { origin: 'https://2.inflite.ai' }, { origin: 'https://evil.example' }] as Lie[]) assert.notEqual((await p.enter(p.phone, lie)).status, 200, JSON.stringify(lie)); assert.equal(await n(p.db, 'seats'), 0);
});
test('nor does theirs from another address of this page’s: that may be another site’s, as the older one was at status.inflite.ai until it was given', async () => {
  const LATER = 'https://status.inflite.ai', p = await place({ origins: `${HOME},${LATER}` });
  const r = await p.enter(p.phone, { origin: LATER }); assert.equal(r.status, 400); assert.equal(r.cookie, null); assert.equal(await n(p.db, 'seats'), 0);
  // (and at that one, once it's this page's, it's the other way about)
  const there = async (origin: string) => (await owner(new Request(`${LATER}/owner`, { method: 'POST', headers: { origin: LATER, 'content-type': 'application/json' }, body: JSON.stringify({ credential: await p.phone.use(await p.options(), { origin }) }) }), p.env, undefined, NOW))!.status; assert.equal(await there(HOME), 400); assert.equal(await there(LATER), 200);
});
test('a challenge works once, for five minutes, and one made up elsewhere never', async () => {
  const p = await place(), o = await p.options(), c = await p.phone.use(o); assert.equal((await p.ask('POST', '/owner', { credential: c })).status, 200); const again = await p.ask('POST', '/owner', { credential: c }); assert.equal(again.status, 400); assert.match(again.body.error!.message, /too long/); assert.equal(again.cookie, null);
  const late = await p.phone.use(await p.options()); p.now += 5 * MIN; assert.equal((await p.ask('POST', '/owner', { credential: late })).status, 400); assert.equal((await p.enter(p.phone, { challenge: b64(new Uint8Array(32)) })).status, 400);
  // (one that's failed is used up as well)
  const o2 = await p.options(); await p.ask('POST', '/owner', { credential: await p.phone.use(o2, { verified: false }) }); assert.equal((await p.ask('POST', '/owner', { credential: await p.phone.use(o2) })).status, 400);
  for (const credential of [{}, { id: 'x', rawId: 'x', type: 'public-key', response: null }, { id: p.mine.id, rawId: p.mine.id, type: 'public-key', response: { clientDataJSON: '***' } }]) assert.equal((await p.ask('POST', '/owner', { credential })).status, 400);
  await p.options(); p.now += HOUR; await p.options(); assert.equal(await n(p.db, 'asked'), 1, 'those nobody finished go');
});
test('a count that’s gone back is refused, and InFlite’s own is never touched', async () => {
  const p = await place({ counts: true }), count = () => p.db.prepare('SELECT count FROM owners').first<number>('count'); assert.equal((await p.enter(p.phone, { count: 40 })).status, 200); assert.equal(await count(), 40);
  assert.equal((await p.enter(p.phone, { count: 40 })).status, 422); assert.equal((await p.enter(p.phone, { count: 7 })).status, 422); assert.equal(await count(), 40);
  // (InFlite's own is behind, as it's been used here more: being told again doesn't put this one back)
  await p.tells([{ ...p.mine, count: 9 }]); assert.equal(await count(), 40); assert.equal((await p.enter(p.phone, { count: 41 })).status, 200); const two = await p.key(p.phone); await p.tells([p.mine, { ...two, count: 5 }]); assert.equal(await p.db.prepare('SELECT count FROM owners WHERE id = ?').bind(two.id).first('count'), 5);
});
test('two at once with one count can’t both be the next', async () => {
  const p = await place({ counts: true }), [a, b] = [await p.phone.use(await p.options(), { count: 9 }), await p.phone.use(await p.options(), { count: 9 })]; const r = await Promise.all([a, b].map((credential) => p.ask('POST', '/owner', { credential }))); assert.deepEqual(r.map((x) => x.status === 200).sort(), [false, true]); assert.equal(await n(p.db, 'seats'), 1);
});
test('before InFlite has said who the owner is, it says how to put that right', async () => { const p = await place(); await p.tells([]); const e = await p.no('POST', '/owner/start'); assert.equal(e.code, 'cannot'); assert.match(e.message, /Open InFlite once/); assert.equal(await n(p.db, 'asked'), 0); });
test('a passkey taken off InFlite is let go here, and ends every sign-in', async () => {
  const p = await place(), other = await p.key(p.phone); await p.tells([p.mine, other]); await p.in(); await p.tells([other, p.mine]); await p.ok('POST', '/owner/incidents', wrong); assert.equal(await n(p.db, 'owners'), 2);
  await p.tells([other]); assert.equal((await p.no('POST', '/owner/incidents', wrong)).code, 'signed_out'); assert.equal((await p.ask('POST', '/owner', { credential: await p.phone.use(await p.options(), {}, p.mine.id) })).status, 403); assert.equal((await p.ask('POST', '/owner', { credential: await p.phone.use(await p.options(), {}, other.id) })).status, 200);
});
test('signing out ends it here, and only that one', async () => {
  const p = await (await place()).in(), first = p.cookie; await p.in(); assert.notEqual(p.cookie, first); const r = await p.ask('DELETE', '/owner'); assert.equal(r.status, 200); assert.match(r.cookie!, /^__Host-status=; .*Max-Age=0/); assert.equal((await p.no('POST', '/owner/incidents', wrong)).code, 'signed_out'); p.cookie = first; await p.ok('POST', '/owner/incidents', wrong); p.cookie = ''; assert.equal((await p.ask('DELETE', '/owner')).status, 200, 'signed out already is signed out');
});
test('a post from another site is refused, a sibling’s too, and one that doesn’t say', async () => {
  const p = await (await place({ origins: `${HOME}, https://status.inflite.ai` })).in(); for (const origin of ['https://evil.example', 'https://2.inflite.ai', 'https://status.inflite.ai', 'null', null]) for (const [method, path, body] of [['POST', '/owner/incidents', wrong], ['POST', '/owner/start'], ['DELETE', '/owner'], ['POST', '/owner/test']] as const) assert.equal((await p.ask(method, path, body, { origin })).body.error?.code, 'not_allowed', `${origin} ${path}`);
  assert.equal(await n(p.db, 'incidents'), 0); assert.equal(await n(p.db, 'seats'), 1);
  // (given a second address, it's its own page there)
  const at = (origin: string) => owner(new Request('https://status.inflite.ai/owner/start', { method: 'POST', headers: { origin } }), p.env, undefined, NOW).then((r) => r!.status); assert.equal(await at('https://status.inflite.ai'), 200); assert.equal(await at(HOME), 403); const x = await owner(new Request('https://evil.example/owner/start', { method: 'POST', headers: { origin: 'https://evil.example' } }), p.env, undefined, NOW); assert.equal(x!.status, 403);
});
test('nothing of the owner’s is done for anyone else', async () => {
  const p = await place(); for (const cookie of ['', '__Host-status=', '__Host-status=nothing', 'status=x']) { p.cookie = cookie; for (const [method, path, body] of [['POST', '/owner/incidents', wrong], ['POST', '/owner/incidents/inc_1', { kind: 'over', words: 'x' }], ['PUT', '/owner/incidents/inc_1/real', { real: false }], ['POST', '/owner/works', {}], ['DELETE', '/owner/works/wrk_1'], ['PUT', '/owner/first', {}], ['DELETE', '/owner/first', {}], ['POST', '/owner/test']] as const) assert.equal((await p.ask(method, path, body)).status, 401, `${cookie} ${path}`); }
  await p.in(); const good = p.cookie; p.cookie = `${good}; ${good}`; assert.equal((await p.ask('POST', '/owner/test')).status, 401, 'two of one name are nobody’s'); const r = (cookie: string) => new Request(`${HOME}/`, { headers: { cookie } });
  // (`signedIn` goes by the real time, and this seat's in the future)
  assert.equal(await signedIn(r(`other=1; ${good}`), p.env), true); assert.equal(await signedIn(r(''), p.env), false);
  const was = console.error; console.error = () => {}; try { assert.equal(await signedIn(r(good), { ...p.env, DB: { prepare() { throw new Error('down'); } } as unknown as D1Database }), false, 'its records can’t be read, and the page still comes'); } finally { console.error = was; }
});
test('it isn’t the owner’s address, so it’s left to the page', async () => { const p = await place(); for (const [method, path] of [['GET', '/owner'], ['GET', '/'], ['PUT', '/owner'], ['POST', '/owner/'], ['POST', '/owner/incidents/a/b'], ['POST', '/owner/incidents/%2e%2e'], ['PUT', '/internal/owners'], ['PUT', '/sub']]) assert.equal(await owner(new Request(HOME + path, { method, headers: { origin: HOME } }), p.env, undefined, NOW), null, `${method} ${path}`); });
test('too many tries wait, each address by itself, and not being able to count stops nobody', async () => {
  const p = await place(), had = new Map<string, number>(), ask = async (ip: string) => (await p.ask('POST', '/owner/start', undefined, { 'cf-connecting-ip': ip })).status; p.env.RATE = { async limit({ key }) { const n = (had.get(key) ?? 0) + 1; had.set(key, n); return { success: n <= 60 }; } };
  for (let i = 0; i < 10; i++) assert.equal(await ask('2001:db8:1:2::a'), 200); const r = await p.ask('POST', '/owner/start', undefined, { 'cf-connecting-ip': '2001:db8:1:2:ffff::b' }); assert.equal(r.status, 429); assert.equal(r.body.error!.retry, 60); assert.equal(await ask('2001:db8:1:3::a'), 200); assert.equal(await ask('2001:db8::1'), 200); assert.equal(await ask('192.0.2.1'), 200); assert.deepEqual([...had.keys()], ['2001:db8:1:2', '2001:db8:1:3', '2001:db8:0:0', '192.0.2.1'].map((x) => `owner.start:${x}`));
  p.env.RATE = { async limit() { throw new Error('gone'); } }; assert.equal(await ask('2001:db8:1:2::a'), 200);
});
test('what isn’t right is refused, and which part of it is said', async () => {
  const p = await (await place()).in(), raw = (body: string, type = 'application/json') => owner(new Request(`${HOME}/owner/incidents`, { method: 'POST', body, headers: { origin: HOME, cookie: p.cookie, 'content-type': type } }), p.env, undefined, NOW).then((r) => r!.status);
  assert.equal(await raw('{'), 400); assert.equal(await raw(JSON.stringify(wrong), 'text/plain'), 400); assert.equal(await raw('x'.repeat(70_000)), 413); assert.equal((await p.no('POST', '/owner/incidents', { ...wrong, title: '  ' })).field, 'title'); /* (left out, it'd be of everything) */ for (const at of ['/owner/incidents', '/owner/works']) { const e = await p.no('POST', at, at.endsWith('works') ? { title: 'Moving', parts: ['chat', 'x-nothing'], from: new Date(Date.now() + 36e5).toISOString(), to: new Date(Date.now() + 72e5).toISOString() } : { ...wrong, parts: ['chat', 'x-nothing'] }); assert.deepEqual([e.code, e.field], ['bad_request', 'parts'], at); } assert.equal((await p.no('POST', '/owner/incidents', { ...wrong, parts: ['x-nothing'] })).field, 'parts'); assert.equal((await p.no('POST', '/owner/incidents/inc_none', { kind: 'spotted', words: 'x' })).field, 'kind', 'that’s the clock’s own word'); assert.equal(await n(p.db, 'incidents'), 0);
  const was = console.error; let said = ''; console.error = (x: string) => { said += x; }; try { const r = await owner(new Request(`${HOME}/owner/start`, { method: 'POST', headers: { origin: HOME } }), { ...p.env, DB: { prepare() { throw new Error('no such table'); } } as unknown as D1Database }, undefined, NOW), t = await r!.text(); assert.equal(r!.status, 503); assert.match(t, /Try again in a minute/); assert.doesNotMatch(t, /table/); assert.match(said, /owner/); } finally { console.error = was; }
});

/* ---- what they say ---- */
test('something’s wrong: it’s there, those who chose that part are told, and pressed twice it’s one', async () => {
  const p = await (await place()).in(), { id } = await p.ok('POST', '/owner/incidents', { ...wrong, parts: ['mail', 'chat', 'mail'] }) as { id: string }, x = (await incidentOf(p.db, id))!; assert.deepEqual([x.kind, x.title, x.parts, x.started, x.ended, x.real], ['hand', 'Chat is slow', ['chat', 'mail'], NOW, null, true]); assert.deepEqual(x.updates, [{ at: NOW, kind: 'looking', words: wrong.words, own: true }]);
  const told = await p.told(); assert.deepEqual(told.map((t) => t.way).sort(), ['own', 'subs'], 'not an email to whoever’s just written it'); assert.deepEqual(told[0]!.note, { title: 'Chat is slow', body: wrong.words, at: `/i/${id}`, tag: id, parts: ['chat', 'mail'] });
  p.now += MIN; assert.equal((await p.ok('POST', '/owner/incidents', { ...wrong, parts: ['chat', 'mail'] })).id, id); assert.equal((await p.told()).length, 2); p.now += 10 * MIN; assert.notEqual((await p.ok('POST', '/owner/incidents', { ...wrong, parts: ['chat', 'mail'] })).id, id, 'the same again much later is another');
  const two = await Promise.all([0, 1].map(() => p.ok('POST', '/owner/incidents', { title: 'Everything', words: 'It’s all down.', parts: [] }))); assert.equal(two[0]!.id, two[1]!.id); assert.equal(await n(p.db, 'incidents'), 3);
});
test('an update says its stage, over closes it, and each is said once', async () => {
  const p = await (await place()).in(), { id } = await p.ok('POST', '/owner/incidents', wrong) as { id: string }, at = `/owner/incidents/${id}`, notes = async () => (await p.told()).filter((t) => t.way === 'subs').map((t) => [t.note.title, t.note.body]);
  p.now += MIN; await p.ok('POST', at, { kind: 'found', words: 'A queue filled up.' }); assert.deepEqual(await notes(), [['Chat is slow', 'Found it. A queue filled up.']], 'what was still to go about it has been overtaken'); p.now += 1000; await p.ok('POST', at, { kind: 'found', words: 'A queue filled up.' }); assert.equal((await incidentOf(p.db, id))!.updates.length, 2);
  p.now += MIN; await p.ok('POST', at, { kind: 'over', words: 'It’s quick again.' }); assert.deepEqual(await notes(), [['Over: Chat is slow', 'It’s quick again.']]); const x = (await incidentOf(p.db, id))!; assert.equal(x.ended, p.now); assert.deepEqual(x.updates.map((u) => u.kind), ['over', 'found', 'looking']);
  await p.ok('POST', at, { kind: 'over', words: 'It’s quick again.' }); p.now += MIN; assert.equal((await p.no('POST', at, { kind: 'over', words: 'Really.' })).code, 'already_done'); assert.equal((await p.no('POST', at, { kind: 'looking', words: 'Back again.' })).field, 'kind');
  await p.ok('POST', at, { kind: 'update', words: 'It was a full disk.' }); assert.equal((await incidentOf(p.db, id))!.ended, x.ended, 'what went wrong can still be said, and it stays over'); assert.deepEqual(await notes(), [['Over: Chat is slow', 'It was a full disk.']], 'nor does it sound as if it’s back'); assert.equal((await p.no('POST', '/owner/incidents/inc_none', { kind: 'update', words: 'x' })).code, 'not_found');
});
test('one press sent twice is one, whatever was said between; and how far it’s got can go back to what it was', async () => {
  const p = await (await place()).in(), { id } = await p.ok('POST', '/owner/incidents', wrong) as { id: string }, at = `/owner/incidents/${id}`, all = async () => (await incidentOf(p.db, id))!.updates.map((u) => u.words).reverse();
  for (const [kind, words] of [['update', 'Two.'], ['update', 'One.'], ['update', 'Two.'], ['watching', 'Nearly.'], ['found', 'It’s back.'], ['watching', 'Nearly.'], ['watching', 'Nearly.']]) { p.now += MIN; await p.ok('POST', at, { kind, words }); }
  assert.deepEqual(await all(), [wrong.words, 'Two.', 'One.', 'Nearly.', 'It’s back.', 'Nearly.']); p.now += 10 * MIN; await p.ok('POST', at, { kind: 'update', words: 'Two.' }); assert.equal((await all()).at(-1), 'Two.', 'later on it’s said again');
});
test('two updates at once are both there, and one that meets the end of it says so', async () => {
  const p = await (await place()).in(), { id } = await p.ok('POST', '/owner/incidents', wrong) as { id: string }, at = `/owner/incidents/${id}`; p.now += MIN; await Promise.all([p.ok('POST', at, { kind: 'update', words: 'One.' }), p.ok('POST', at, { kind: 'update', words: 'Two.' }), p.ok('POST', at, { kind: 'update', words: 'Two.' })]); assert.deepEqual((await incidentOf(p.db, id))!.updates.map((u) => u.words).sort(), [wrong.words, 'One.', 'Two.'].sort());
  const r = await Promise.all([p.ask('POST', at, { kind: 'over', words: 'Done.' }), p.ask('POST', at, { kind: 'watching', words: 'Nearly.' })]); assert.ok(r[0]!.status === 200); assert.ok([200, 422].includes(r[1]!.status)); assert.equal((await incidentOf(p.db, id))!.updates[0]!.kind, 'over');
});
test('what the clock said of several at once still goes when one of them is written about', async () => {
  const p = await (await place()).in(), { id } = await p.ok('POST', '/owner/incidents', wrong) as { id: string }; await put(p.db, 'tell', { id: `${id}:1`, way: 'subs', note: JSON.stringify({ title: 'Several parts of InFlite aren’t working', of: [id, 'inc_other'] }), next: 0 }); p.now += MIN; await p.ok('POST', `/owner/incidents/${id}`, { kind: 'found', words: 'A queue filled up.' });
  assert.deepEqual((await p.told()).filter((t) => t.way === 'subs').map((t) => t.note.title), ['Several parts of InFlite aren’t working', 'Chat is slow']);
});
test('the clock’s own isn’t called over while its part still fails', async () => {
  const p = await (await place()).in(), at = '/owner/incidents/inc_auto'; await put(p.db, 'incidents', { id: 'inc_auto', kind: 'auto', title: 'Strava isn’t answering', parts: '["x-strava","mail"]', started: NOW - HOUR }); await put(p.db, 'updates', { incident: 'inc_auto', at: NOW - HOUR, kind: 'spotted', words: 'Strava isn’t answering.' }); await put(p.db, 'parts', { part: 'x-strava', state: 2, at: NOW, bad: 9 }); await put(p.db, 'parts', { part: 'chat', state: 2, at: NOW, bad: 3 });
  const e = await p.no('POST', at, { kind: 'over', words: 'Done.' }); assert.match(e.message, /still found something wrong: Strava\. It closes by itself/); assert.equal((await incidentOf(p.db, 'inc_auto'))!.ended, null); await p.ok('POST', at, { kind: 'watching', words: 'They say it’s nearly back.' }); await p.db.prepare("UPDATE parts SET bad = 0 WHERE part = 'x-strava'").run(); await p.ok('POST', at, { kind: 'over', words: 'Done.' });
});
test('but one about a part that can’t be told of any more is theirs to end, as nothing else would', async () => {
  const p = await (await place()).in(), at = '/owner/incidents/inc_auto'; await put(p.db, 'incidents', { id: 'inc_auto', kind: 'auto', title: 'Chat isn’t working', parts: '["chat"]', started: NOW - HOUR }); await put(p.db, 'updates', { incident: 'inc_auto', at: NOW - HOUR, kind: 'spotted', words: 'Chat isn’t working.' }); await put(p.db, 'parts', { part: 'chat', state: 3, at: NOW, bad: 9 });
  await p.ok('POST', at, { kind: 'over', words: 'Done.' }); assert.ok((await incidentOf(p.db, 'inc_auto'))!.ended);
});
test('it wasn’t a real problem: out of the days and of what’s told, and back exactly as it was', async () => {
  const p = await (await place()).in(), day = '2027-03-14', days = async () => (await daysOf(p.db, await incidentsSince(p.db, NOW - 90 * DAY), NOW, 1)).get('chat')![0]!; await put(p.db, 'days', { part: 'chat', day, n: 100, down: 7 }); await put(p.db, 'incidents', { id: 'inc_was', kind: 'auto', title: 'Chat isn’t working', parts: '["chat"]', started: NOW - 3 * HOUR, ended: NOW - 2 * HOUR }); await put(p.db, 'counted', { incident: 'inc_was', part: 'chat', day, down: 7 }); const was = await days(), at = '/owner/incidents/inc_was/real';
  assert.equal(was.state, 'down'); await p.ok('PUT', at, { real: false }); await p.ok('PUT', at, { real: false }); assert.deepEqual([(await days()).down, (await days()).state], [0, 'fine']); assert.deepEqual(await p.told(), [], 'it was over, so there’s nothing to tell'); await p.ok('PUT', at, { real: true }); assert.deepEqual(await days(), was); assert.equal((await p.no('PUT', '/owner/incidents/inc_none/real', { real: true })).code, 'not_found');
});
test('one that’s still going on, and isn’t real: those told of it hear so, and only the owner’s own ends', async () => {
  const p = await (await place()).in(), { id } = await p.ok('POST', '/owner/incidents', wrong) as { id: string }; p.now += MIN; await p.ok('PUT', `/owner/incidents/${id}/real`, { real: false }); const x = (await incidentOf(p.db, id))!; assert.deepEqual([x.real, x.ended, x.updates[0]!.kind, x.updates[0]!.words], [false, p.now, 'over', 'It wasn’t a real problem.']); assert.deepEqual((await p.told()).map((t) => [t.note.title, t.note.body]), [0, 1].map(() => ['Over: Chat is slow', 'It wasn’t a real problem.']));
  p.now += MIN; await p.ok('PUT', `/owner/incidents/${id}/real`, { real: true }); assert.equal((await incidentOf(p.db, id))!.ended, x.ended, 'put back, it’s still over');
  await p.db.prepare('DELETE FROM tell').run(); await put(p.db, 'incidents', { id: 'inc_auto', kind: 'auto', title: 'Mail isn’t working', parts: '["mail"]', started: p.now }); await put(p.db, 'tell', { id: 'inc_auto:open', way: 'email', note: '{}', next: 0 });
  await p.ok('PUT', '/owner/incidents/inc_auto/real', { real: false }); const a = (await incidentOf(p.db, 'inc_auto'))!; assert.deepEqual([a.real, a.ended], [false, null], 'the clock would open another'); assert.deepEqual((await p.told()).map((t) => t.way).sort(), ['own', 'subs'], 'and an email that hadn’t gone isn’t sent'); await p.db.prepare('DELETE FROM tell').run(); await p.ok('POST', '/owner/incidents/inc_auto', { kind: 'update', words: 'A slip of the checker’s.' }); assert.deepEqual(await p.told(), [], 'nobody’s told more of it');
  // (put back by a second thought, when they've heard it was over or are about to)
  await p.ok('PUT', '/owner/incidents/inc_auto/real', { real: false }); await p.ok('PUT', '/owner/incidents/inc_auto/real', { real: true }); assert.deepEqual((await p.told()).map((t) => [t.way, t.note.title, t.note.body]), ['own', 'subs'].map((way) => [way, 'Mail isn’t working', 'It’s still going on.'])); await p.db.prepare('DELETE FROM tell').run(); await p.ok('PUT', '/owner/incidents/inc_auto/real', { real: false }); assert.equal((await p.told()).length, 2); await p.ok('PUT', '/owner/incidents/inc_auto/real', { real: true }); assert.deepEqual((await p.told()).map((t) => t.note.body), Array(2).fill('It’s still going on.'), 'and that it was over isn’t still to go');
});
test('work is planned for a time that makes sense, told to those who want that, and pressed twice it’s one', async () => {
  const p = await (await place()).in(), iso = (t: number) => new Date(t).toISOString(), plan = { title: 'Moving to faster machines', words: 'Chat may stop for a minute.', parts: ['chat'], from: '2027-03-14T22:00:00Z', to: '2027-03-14T22:30:00Z' }, { id } = await p.ok('POST', '/owner/works', plan) as { id: string }, [w] = await works(p.db, NOW); assert.deepEqual(w, { id, title: plan.title, words: plan.words, parts: ['chat'], starts: Date.parse(plan.from), ends: Date.parse(plan.to) });
  const [t, ...more] = await p.told(); assert.equal(more.length, 1); assert.deepEqual(t!.note, { title: 'Planned: Moving to faster machines', body: 'Sun 14 March, 22:00 to 22:30. Chat may stop for a minute.', at: '/', tag: id, parts: ['chat'], works: true }); assert.equal((await p.ok('POST', '/owner/works', plan)).id, id); assert.equal((await p.told()).length, 2);
  assert.notEqual((await p.ok('POST', '/owner/works', { ...plan, words: 'Nothing should stop.' })).id, id, 'with other words it’s kept, and never dropped unsaid'); await p.db.prepare('DELETE FROM works WHERE id <> ?').bind(id).run();
  for (const [from, to, field, words] of [[NOW + HOUR, NOW + HOUR, 'to', /end after it starts/], [NOW + 2 * HOUR, NOW + HOUR, 'to', /end after/], [NOW - 2 * HOUR, NOW - HOUR, 'from', /has gone/], [NOW, NOW + 25 * HOUR, 'to', /longer than a day/]] as const) { const e = await p.no('POST', '/owner/works', { ...plan, from: iso(from), to: iso(to) }); assert.equal(e.field, field); assert.match(e.message, words); }
  await p.ok('POST', '/owner/works', { title: 'Now', parts: [], from: iso(NOW - MIN), to: iso(NOW + HOUR) }); assert.equal((await works(p.db, NOW)).length, 2);
});
test('work that won’t be is called off, and work that’s begun ends early', async () => {
  const p = await (await place()).in(), { id } = await p.ok('POST', '/owner/works', { title: 'New machines', parts: [], from: '2027-03-14T23:30:00Z', to: '2027-03-15T00:30:00Z' }) as { id: string }, said = async () => (await p.told()).filter((t) => t.way === 'own').map((t) => [t.note.title, t.note.body]);
  p.now += MIN; await p.ok('DELETE', `/owner/works/${id}`); assert.deepEqual(await works(p.db, p.now), []); assert.deepEqual(await said(), [['Called off: New machines', 'It was planned for Sun 14 March, 23:30 to 00:30 on Mon 15 March.']]); p.now += MIN; await p.ok('DELETE', `/owner/works/${id}`); assert.equal((await said()).length, 1); assert.equal((await p.no('DELETE', '/owner/works/wrk_none')).code, 'not_found');
  const b = await p.ok('POST', '/owner/works', { title: 'A restart', parts: ['chat'], from: '2027-03-14T14:00:00Z', to: '2027-03-14T15:00:00Z' }) as { id: string }; p.now += MIN; await p.ok('DELETE', `/owner/works/${b.id}`); const w = await p.db.prepare('SELECT ends, cancelled FROM works WHERE id = ?').bind(b.id).first(); assert.deepEqual(w, { ends: p.now, cancelled: null }, 'what it covered stays covered'); assert.deepEqual((await said()).at(-1), ['Over: A restart', 'The planned work ended early.']);
});
test('a time is London’s, whatever the season', () => { assert.equal(span(Date.parse('2027-07-01T21:00:00Z'), Date.parse('2027-07-01T21:30:00Z')), 'Thu 1 July, 22:00 to 22:30'); assert.equal(span(Date.parse('2027-01-01T21:00:00Z'), Date.parse('2027-01-01T21:30:00Z')), 'Fri 1 January, 21:00 to 21:30'); });
test('this page’s passkeys are the ones InFlite gives it: they belong to one name, on staging and live', () => {
  const of = (s: string) => jsonc(readFileSync(join(import.meta.dirname, `../../${s}/wrangler.jsonc`), 'utf8')) as { vars: Record<string, string>; env: { next: { vars: Record<string, string> } } }, [mine, identity, web] = [of('status'), of('identity'), of('web')];
  for (const at of [(c: ReturnType<typeof of>) => c.vars, (c: ReturnType<typeof of>) => c.env.next.vars]) { assert.equal(at(mine).RP_ID, at(identity).RP_ID); assert.ok(new URL(at(mine).OWN!).hostname.endsWith(`.${at(mine).RP_ID}`)); assert.equal(at(web).STATUS_ORIGIN, at(mine).OWN); assert.equal(at(web).ORIGIN, at(mine).WATCHES); }
  assert.equal(of('status').vars.ORIGINS, 'https://status.inflite.ai', 'and no other address (docs/status.md)');
});
