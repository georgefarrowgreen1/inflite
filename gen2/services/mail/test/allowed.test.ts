// Who can use Mail: the owner, and whoever they turn it on for. What that means for every route and every job, and that
// nothing anybody has is lost by its being turned off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import { join } from 'node:path';
import { routes, type Actor, type RouteName } from '@inflite/contract';
import { FREE } from '../src/allowed.ts';
import { DAY, HOUR, type Env, type Job } from '../src/env.ts';
import { handlers } from '../src/handlers.ts';
import { tick } from '../src/timer.ts';
import { eml, world, type World } from './fakes.ts';

const HOME = 'marsh.example', NOBODY = 'This address doesn’t exist.', soon = () => Date.now() + 31_000;
const run = (w: World, sql: string, ...v: unknown[]) => w.env.DB.prepare(sql).bind(...v).run(), rows = async (w: World, sql: string, ...v: unknown[]) => (await w.env.DB.prepare(sql).bind(...v).all<Record<string, unknown>>()).results;
/** Ada runs this InFlite and has marsh.example. Tom and Maya are members, and nobody's turned anything on. */
async function here(o: Partial<Env> = {}) {
  const w = world(o), ada: Actor = { ...w.ada, role: 'owner' }, maya: Actor = { ...w.tom, account: 'acc_maya', name: 'Maya Lane' }; await run(w, 'DELETE FROM allowed'); await run(w, "INSERT INTO domains VALUES (?1, 'acc_ada', 'keep', 1)", HOME); await run(w, `INSERT INTO home_addresses VALUES ('hello@${HOME}', ?1, 'acc_ada', 1)`, HOME);
  const give = (id: string, mail: boolean, name?: string | null) => w.t.call(ada, 'mail.give', { params: { id }, body: { mail, ...(name === undefined ? {} : { name }) } }), gives = async (...a: Parameters<typeof give>) => { const r = await give(...a); assert.ok(r.ok, r.ok ? '' : r.error.message); return r; };
  const no = async (...a: Parameters<typeof give>) => { const r = await give(...a); assert.ok(!r.ok, `${a.join(' ')} was let through`); return r.error; };
  return { w, ada, maya, tom: w.tom, gives, no, on: async (a: Actor) => (await w.t.ok(a, 'mail.access')).on };
}
const compose = (more: object = {}) => ({ to: ['nan@lane.example'], subject: 'Sunday', text: 'Shall we?', ...more });
const told = (r: { tell?: { title: string; body?: string; kind?: string; url?: string; account: string }[] }) => r.tell ?? [];
const quiet = async <T>(f: () => Promise<T>) => { const was = console.error; console.error = () => {}; try { return await f(); } finally { console.error = was; } };

test('the owner has Mail without being given it; nobody else has, until it’s turned on; and a guest never does', async () => {
  const { w, ada, tom, maya, gives, on } = await here(); assert.deepEqual([await on(ada), await on(tom), await on(maya)], [true, false, false]);
  await gives(tom.account, true); assert.deepEqual([await on(tom), await on(maya), await on({ ...tom, role: 'guest' })], [true, false, false]); assert.equal((await w.t.ok(tom, 'mail.claim', { body: { name: 'tom.reed' } })).address, 'tom.reed@me.inflite.ai');
  await gives(tom.account, false); assert.equal(await on(tom), false);
});
test('every one of Mail’s routes is refused to someone who hasn’t got it, whoever asks for them, unless it’s one of those named', async () => {
  const { w, tom } = await here(), mine = (Object.keys(routes) as RouteName[]).filter((n) => routes[n].service === 'mail'); assert.deepEqual(Object.keys(handlers).sort(), [...mine].sort()); for (const n of FREE) assert.ok(mine.includes(n as RouteName), n);
  for (const n of mine.filter((x) => !FREE.has(x))) for (const via of ['session', 'app', 'token', 'ask', 'rule', 'connector', 'system'] as const) {
    let stopped = false; const raw = new ReadableStream({ cancel() { stopped = true; } }), c = { env: w.env, actor: { ...tom, via }, mine: tom.account, now: new Date(), params: { id: 'x' }, query: {}, body: {}, raw, headers: {}, touch() {}, tell() {}, later() {} };
    await assert.rejects(async () => (handlers[n as keyof typeof handlers] as (c: unknown) => unknown)(c), (e: { code?: string; message: string }) => e.code === 'not_allowed' && /owner of this InFlite can turn it on/.test(e.message), `${n} by ${via}`); assert.ok(stopped, `${n}: what was sent is let go of`);
  }
  assert.deepEqual(await rows(w, "SELECT 1 FROM accounts WHERE account = 'acc_tom'"), [], 'and none of them wrote anything down');
});
test('only the owner gives it, having just said that it’s them, and never to themselves', async () => {
  const { w, ada, tom, no } = await here(), ask = { params: { id: 'acc_maya' }, body: { mail: true } };
  for (const [a, code] of [[{ ...ada, fresh: false }, 'confirm'], [tom, 'not_allowed'], [{ ...ada, via: 'app' as const, scopes: ['mail:read' as const] }, 'not_allowed'], [{ ...ada, role: 'guest' as const }, 'not_allowed']] as const) { const r = await w.t.call(a as Actor, 'mail.give', ask); assert.ok(!r.ok && r.error.code === code, `${code}: ${JSON.stringify(r)}`); }
  assert.equal((await no(ada.account, false)).code, 'cannot'); assert.deepEqual((await rows(w, "SELECT account FROM allowed WHERE account <> 'acc_ada'")), []);
});

test('off, new mail is turned away at the door, all that’s there stays, and on again it’s as it was', async () => {
  const { w, tom, gives, on } = await here(); await gives(tom.account, true, 'tom'); await w.t.ok(tom, 'mail.claim', { body: { name: 'tom.reed' } }); await w.t.ok({ ...tom, via: 'connector' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'tom@post.example', state: 'on' } });
  for (const to of ['tom.reed@me.inflite.ai', `tom@${HOME}`]) assert.equal(await w.deliver(eml({ To: to, Subject: to }), to), null); await w.ingest(tom, eml({ Subject: 'From there' }), 'con_1', '1');
  const before = await w.t.ok(tom, 'mail.addresses'), list = await w.t.ok(tom, 'mail.list', { query: {} }); assert.equal(list.threads.length, 3); assert.deepEqual(before.addresses.map((a) => [a.address, a.home]), [[`tom@${HOME}`, false], ['tom.reed@me.inflite.ai', false], ['tom@post.example', false]]); assert.equal(before.home, null);
  const r = await gives(tom.account, false); assert.deepEqual(r.body, { account: 'acc_tom', mail: false, address: 'tom.reed@me.inflite.ai', home: `tom@${HOME}`, boxes: 1 }); assert.deepEqual(told(r).map((t) => [t.account, t.kind, t.url, t.title]), [['acc_tom', 'account', '/', 'Mail is off for you now']]);
  for (const to of ['tom.reed@me.inflite.ai', 'Tom-Reed+x@me.inflite.ai', `tom@${HOME}`, `tom+shop@${HOME}`]) assert.equal(await w.deliver(eml({ To: to }), to), NOBODY, to); assert.equal(await on(tom), false);
  assert.deepEqual(await rows(w, "SELECT 1 FROM messages WHERE account = 'acc_ada'"), [], 'nor does the owner get it instead');
  const late = await quiet(() => w.ingest(tom, eml({ Subject: 'Later' }), 'con_1', '2')); assert.equal(late.status, 429 === late.status ? 429 : 503, 'what’s there waits there'); assert.equal((await rows(w, "SELECT 1 FROM messages WHERE account = 'acc_tom'")).length, 3);
  const back = await gives(tom.account, true); assert.equal(told(back)[0]!.title, 'You have Mail'); assert.deepEqual(await w.t.ok(tom, 'mail.addresses'), before); assert.deepEqual(await w.t.ok(tom, 'mail.list', { query: {} }), list);
  assert.equal(await w.deliver(eml({ To: `tom@${HOME}`, Subject: 'Again' }), `tom@${HOME}`), null); assert.equal((await w.ingest(tom, eml({ Subject: 'Later' }), 'con_1', '2')).body.fresh, true);
});
test('what was waiting to go doesn’t, now or when it’s on again, and they’re told how much that was', async () => {
  const { w, tom, gives } = await here({ HOLD: '30' }); await gives(tom.account, true); await w.t.ok(tom, 'mail.claim', { body: { name: 'tom.reed' } }); await w.t.ok({ ...tom, via: 'connector' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'tom@post.example', state: 'on' } });
  const ids = [(await w.t.ok(tom, 'mail.send', { body: compose() })).id, (await w.t.ok(tom, 'mail.send', { body: compose({ from: 'tom@post.example', subject: 'By the other' }) })).id]; await run(w, 'UPDATE messages SET claimed = 1 WHERE id = ?1', ids[1]);
  const r = await gives(tom.account, false); assert.match(told(r)[0]!.body!, /2 messages that were waiting to go weren’t sent\./); await tick(w.env, soon()); assert.equal(w.sent.length, 0);
  const out = await quiet(() => w.t.raw({ ...tom, via: 'system' }, 'mail.out', { params: { id: ids[1]! } })); assert.equal(out.status, 404); await gives(tom.account, true); await tick(w.env, soon()); assert.equal(w.sent.length, 0);
  assert.deepEqual((await rows(w, 'SELECT state, problem FROM messages ORDER BY id')).map((m) => [m.state, /turned off/.test(String(m.problem))]), [['failed', true], ['failed', true]]);
  await w.t.ok(tom, 'mail.unsend', { params: { id: ids[0]! } }); await w.t.ok(tom, 'mail.send', { body: compose({ id: ids[0] }) }); await tick(w.env, soon()); assert.equal(w.sent.length, 1, 'and it can be sent after all');
});
test('one that slips past is stopped as it leaves: Mail and the address have to be theirs still', async () => {
  const { w, tom, gives } = await here(); await gives(tom.account, true, 'tom'); const send = async () => (await w.t.ok(tom, 'mail.send', { body: compose({ from: `tom@${HOME}` }) })).id, state = async (id: string) => (await rows(w, 'SELECT state, problem FROM messages WHERE id = ?1', id))[0]!;
  const a = await send(); await run(w, "UPDATE allowed SET mail = 0, off = 1 WHERE account = 'acc_tom'"); await tick(w.env, soon()); assert.equal(w.sent.length, 0); assert.match(String((await state(a)).problem), /turned off/); const said = w.jobs.flatMap((j) => 'tell' in j ? j.tell ?? [] : []); assert.deepEqual(said.map((t) => [t.kind, t.url]), [['account', '/']]);
  await run(w, "UPDATE allowed SET mail = 1, off = NULL WHERE account = 'acc_tom'"); const b = await send(); await gives(tom.account, true, null); await tick(w.env, soon()); assert.equal(w.sent.length, 0); assert.match(String((await state(b)).problem), /isn’t yours to send from any more/);
  const c = await w.t.call(tom, 'mail.send', { body: compose({ from: `tom@${HOME}` }) }); assert.ok(!c.ok && c.error.field === 'from');
});
test('the clock leaves them alone while it’s off, and nothing runs out in the meantime', async () => {
  const { w, tom, gives } = await here(); await gives(tom.account, true); await w.t.ok(tom, 'mail.claim', { body: { name: 'tom.reed' } }); for (const Subject of ['Bin', 'Later', 'Waits']) await w.deliver(eml({ To: 'tom.reed@me.inflite.ai', Subject }), 'tom.reed@me.inflite.ai');
  const id = async (s: string) => (await rows(w, 'SELECT thread FROM messages WHERE subject = ?1', s))[0]!.thread as string, now = Date.now(), at = async () => rows(w, 'SELECT id, box, later, chase, binned FROM threads ORDER BY id');
  await run(w, "UPDATE threads SET box = 'bin', binned = ?2 WHERE id = ?1", await id('Bin'), now - 20 * DAY); await run(w, 'UPDATE threads SET later = ?2 WHERE id = ?1', await id('Later'), now + HOUR); await run(w, 'UPDATE threads SET chase = ?2 WHERE id = ?1', await id('Waits'), now + HOUR);
  await gives(tom.account, false); const was = await at(); w.jobs.length = 0; const far = Math.ceil((now + 40 * DAY) / 6e5) * 6e5; await tick(w.env, far); assert.deepEqual(await at(), was); assert.deepEqual(w.jobs.filter((j: Job) => 'account' in j && j.account === 'acc_tom'), []);
  await run(w, "UPDATE allowed SET off = off - ?1 WHERE account = 'acc_tom'", 40 * DAY); await gives(tom.account, true); const binned = (await at()).find((t) => t.box === 'bin')!.binned as number; assert.ok(Math.abs(binned - (now + 20 * DAY)) < 60e3, 'its thirty days are counted without those');
  await tick(w.env, Math.ceil((now + 2 * HOUR) / 6e5) * 6e5); assert.equal((await at()).filter((t) => t.later === null && t.chase === null).length, 3, 'and what was put off comes back then');
});
test('a mailbox they’d connected can be signed out or disconnected while it’s off, and no other can begin', async () => {
  const { w, tom, maya, gives } = await here(), sys = { ...tom, via: 'system' as const }, box = (id: string, state: 'on' | 'signed-out') => w.t.call(sys, 'mail.box', { params: { id }, body: { address: 'tom@post.example', state } });
  await gives(tom.account, true); assert.ok((await box('con_1', 'on')).ok); await run(w, 'UPDATE mailboxes SET marks = 1, mirror = 1'); assert.equal((await w.t.ok(sys, 'mail.marks', { params: { id: 'con_1' }, query: { limit: 1 } })).mirror, true); await gives(tom.account, false);
  assert.equal((await w.t.ok(sys, 'mail.marks', { params: { id: 'con_1' }, query: { limit: 1 } })).mirror, false); assert.ok((await box('con_1', 'signed-out')).ok); const r = await box('con_2', 'on'); assert.ok(!r.ok && r.error.code === 'not_allowed'); assert.ok(!(await w.t.call({ ...maya, via: 'system' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'm@post.example', state: 'on' } })).ok);
  await w.t.ok(sys, 'mail.remove', { body: { mailbox: 'con_1' } }); assert.deepEqual(await rows(w, 'SELECT 1 FROM mailboxes'), []);
});

test('an address at the owner’s domain is that person’s alone: to be written to, and to write from', async () => {
  const { w, ada, tom, gives } = await here(); const r = await gives(tom.account, true, 'tom'); assert.equal(told(r)[0]!.body, `Your address is tom@${HOME}.`); assert.equal((r.body as { home: string }).home, `tom@${HOME}`);
  assert.equal(await w.deliver(eml({ To: `tom+x@${HOME}`, Subject: 'For Tom' }), `tom+x@${HOME}`), null); assert.equal(await w.deliver(eml({ To: `any@${HOME}`, Subject: 'For Ada' }), `any@${HOME}`), null); assert.deepEqual((await rows(w, 'SELECT account, subject, came FROM messages ORDER BY subject')), [{ account: 'acc_ada', subject: 'For Ada', came: `any@${HOME}` }, { account: 'acc_tom', subject: 'For Tom', came: `tom@${HOME}` }]);
  await w.t.ok(tom, 'mail.send', { body: compose() }); await tick(w.env, soon()); assert.deepEqual(w.sent.map((s) => (s.from as { email: string }).email), [`tom@${HOME}`]);
  const make = await w.t.call(ada, 'mail.address.make', { body: { name: 'tom' } }); assert.ok(!make.ok && /somebody else’s/.test(make.error.message)); const f = await w.t.call(ada, 'mail.send', { body: compose({ from: `tom@${HOME}` }) }); assert.ok(!f.ok && f.error.field === 'from');
  for (const [n, body] of [['mail.address.make', { name: 'more' }], ['mail.address.remove', { address: `tom@${HOME}` }], ['mail.settings', { others: 'away' }]] as const) { const x = await w.t.call(tom, n, { body }); assert.ok(!x.ok && x.error.code === 'cannot', n); }
});
test('one that’s somebody’s, or was, or is kept, or that the owner has had mail at, can’t be given', async () => {
  const { w, tom, maya, gives, no } = await here(); await w.deliver(eml({ To: `shop@${HOME}` }), `shop@${HOME}`); await w.deliver(eml({ To: `ada@me.example, club@${HOME}`, Cc: `list@${HOME}` }), `hello@${HOME}`); await gives(tom.account, true, 'tom.reed');
  await run(w, "INSERT INTO manners (account, address) VALUES ('acc_ada', ?1)", `old@${HOME}`);
  for (const [name, why] of [['hello', /one of your own/], ['old', /one of your own/], ['tom.reed', /somebody else’s/], ['tomreed', /too close/], ['hel-lo', /kept for InFlite/], ['postmaster', /kept/], ['abuse', /kept/], ['info', /kept/], ['inflite.team', /kept/], ['shop', /had mail at/], ['club', /had mail at/], ['list', /had mail at/], ['a..b', /dots/]] as const) { const e = await no(maya.account, true, name); assert.match(e.message, why, name); assert.equal(e.field, 'name', name); }
  assert.deepEqual(await rows(w, "SELECT 1 FROM allowed WHERE account = 'acc_maya'"), [], 'and nothing else of what was asked was done'); assert.equal((await no(maya.account, false, 'maya')).code, 'bad_request');
});
test('taken back, or changed for another, it’s kept for that person and turned away meanwhile; one given today and never used is let go of', async () => {
  const { w, tom, maya, gives, no } = await here(); await gives(tom.account, true, 'tom'); await w.deliver(eml({ To: `tom@${HOME}`, Subject: 'Kept' }), `tom@${HOME}`); await gives(tom.account, true, 'thomas');
  assert.equal(await w.deliver(eml({ To: `tom@${HOME}` }), `tom@${HOME}`), NOBODY); assert.deepEqual((await w.t.ok(tom, 'mail.addresses')).addresses.map((a) => a.address), [`thomas@${HOME}`]); assert.equal((await w.t.ok(tom, 'mail.list', { query: {} })).threads.length, 1); assert.match((await no(maya.account, true, 'tom')).message, /somebody else’s/);
  await gives(tom.account, true, 'tom'); assert.equal(await w.deliver(eml({ To: `tom@${HOME}` }), `tom@${HOME}`), null); assert.deepEqual((await rows(w, "SELECT address FROM home_addresses WHERE account = 'acc_tom'")).map((r) => r.address), [`tom@${HOME}`], 'the other was a slip'); await gives(maya.account, true, 'thomas');
  await run(w, 'UPDATE home_addresses SET at = 1'); await gives(maya.account, true, null); assert.equal(await w.deliver(eml({ To: `thomas@${HOME}` }), `thomas@${HOME}`), NOBODY, 'one that’s been somebody’s for longer isn’t the owner’s to read');
});
test('nobody has the address of someone who’s left, and it’s in what they take with them', async () => {
  const { w, ada, tom, maya, gives, no } = await here(); await gives(tom.account, true, 'tom'); await w.deliver(eml({ To: `tom@${HOME}` }), `tom@${HOME}`); const sys = { ...tom, via: 'system' as const }, out = JSON.parse(await (await w.t.raw(sys, 'mail.export', { query: {} })).text()); assert.deepEqual([out.allowed[0].mail, out.allowed[0].home], [1, `tom@${HOME}`]);
  await w.t.ok(sys, 'mail.remove', {}); for (const t of ['allowed', 'home_addresses', 'messages']) assert.deepEqual(await rows(w, `SELECT 1 FROM ${t} WHERE account = 'acc_tom'`), [], t); for (const to of [`tom@${HOME}`, `tom+a@${HOME}`]) assert.equal(await w.deliver(eml({ To: to }), to), NOBODY);
  assert.match((await no(maya.account, true, 'tom')).message, /has left/); const r = await w.t.call(ada, 'mail.address.make', { body: { name: 'tom' } }); assert.ok(!r.ok && /has left/.test(r.error.message)); assert.equal(await w.deliver(eml({ To: `any@${HOME}` }), `any@${HOME}`), null);
});
test('until the owner’s own mail comes straight here, there are no addresses to give, and it says why', async () => {
  const { w, ada, tom, no, gives } = await here(), sys = { ...ada, via: 'system' as const }, why = async () => (await w.t.ok(sys, 'mail.given')).home!.why; assert.equal(await why(), null); await run(w, "INSERT INTO crossings (account, area, state, started) VALUES ('acc_ada', 'mail', 'copied', 1)");
  assert.match((await why())!, /Bring it across first/); assert.match((await no(tom.account, true, 'tom')).message, /Bring it across first/); await run(w, "UPDATE crossings SET state = 'on'"); assert.match((await why())!, /goes to the older InFlite first/); await run(w, 'UPDATE crossings SET direct = 5'); await gives(tom.account, true, 'tom');
  await run(w, 'DELETE FROM domains'); await run(w, 'DELETE FROM crossings'); assert.equal((await w.t.ok(sys, 'mail.given')).home, null); assert.match((await no('acc_maya', true, 'maya')).message, /domain of your own/);
});
test('the owner’s page says what each has, and nothing of what’s in it', async () => {
  const { w, ada, tom, gives } = await here(); await gives(tom.account, true, 'tom'); await w.t.ok(tom, 'mail.claim', { body: { name: 'tom.reed' } }); await w.deliver(eml({ To: `tom@${HOME}`, Subject: 'Private' }), `tom@${HOME}`);
  const r = await w.t.ok({ ...ada, via: 'system' }, 'mail.given'); assert.deepEqual(r.people.find((p) => p.account === 'acc_tom'), { account: 'acc_tom', mail: true, address: 'tom.reed@me.inflite.ai', home: `tom@${HOME}`, boxes: 0 }); assert.deepEqual([r.domain, r.home], ['me.inflite.ai', { domain: HOME, why: null }]); assert.doesNotMatch(JSON.stringify(r), /Private/);
});
test('whoever has mail when this arrives keeps it, and so does anyone who began with the version before in the meantime', async () => {
  const dir = join(import.meta.dirname, '../migrations'), all = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(), db = new DatabaseSync(':memory:'), at = all.indexOf('0003_allowed.sql'); for (const f of all.slice(0, at)) db.exec(readFileSync(join(dir, f), 'utf8'));
  db.exec("INSERT INTO addresses VALUES ('tom@me.inflite.ai', 'tom', 'acc_tom', 1); INSERT INTO mailboxes (account, id, address, state, at) VALUES ('acc_maya', 'con_1', 'maya@post.example', 'on', 1); INSERT INTO domains VALUES ('marsh.example', 'acc_ada', 'keep', 1); INSERT INTO accounts (account, name, zone) VALUES ('acc_nan', 'Nan', 'UTC')"); db.exec(readFileSync(join(dir, all[at]!), 'utf8'));
  assert.deepEqual(db.prepare('SELECT account, mail FROM allowed ORDER BY account').all().map((r) => ({ ...r })), ['acc_ada', 'acc_maya', 'acc_tom'].map((account) => ({ account, mail: 1 })));
  const { w, tom, on, gives } = await here(); await run(w, "INSERT INTO addresses VALUES ('tom.reed@me.inflite.ai', 'tomreed', 'acc_tom', 1)"); assert.equal(await on(tom), true); assert.equal(await w.deliver(eml({ To: 'tom.reed@me.inflite.ai' }), 'tom.reed@me.inflite.ai'), null); await gives(tom.account, false); assert.equal(await on(tom), false);
});
