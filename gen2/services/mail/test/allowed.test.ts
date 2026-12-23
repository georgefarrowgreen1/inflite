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

const HOME = 'inflite.ai', NOBODY = 'This address doesn’t exist.', soon = () => Date.now() + 31_000;
const run = (w: World, sql: string, ...v: unknown[]) => w.env.DB.prepare(sql).bind(...v).run(), rows = async (w: World, sql: string, ...v: unknown[]) => (await w.env.DB.prepare(sql).bind(...v).all<Record<string, unknown>>()).results;
/** Ada runs this InFlite, inflite.ai is hers, and its mail comes straight here. Tom and Maya are members, and nobody's turned anything on. */
async function here(o: Partial<Env> = {}) {
  const w = world({ HOME_DOMAIN: HOME, ...o }), ada: Actor = { ...w.ada, role: 'owner' }, maya: Actor = { ...w.tom, account: 'acc_maya', name: 'Maya Lane' }; await run(w, 'DELETE FROM allowed'); await run(w, "INSERT INTO domains VALUES (?1, 'acc_ada', 'keep', 1)", HOME); await run(w, `INSERT INTO home_addresses VALUES ('ada@${HOME}', ?1, 'acc_ada', 1)`, HOME);
  await run(w, "INSERT INTO crossings (account, area, state, started, switched, direct) VALUES ('acc_ada', 'mail', 'on', 1, 2, 3)");
  const give = (id: string, mail: boolean) => w.t.call(ada, 'mail.give', { params: { id }, body: { mail } }), gives = async (...a: Parameters<typeof give>) => { const r = await give(...a); assert.ok(r.ok, r.ok ? '' : r.error.message); return r; };
  const no = async (...a: Parameters<typeof give>) => { const r = await give(...a); assert.ok(!r.ok, `${a.join(' ')} was let through`); return r.error; };
  const claims = (a: Actor, name: string) => w.t.call(a, 'mail.claim', { body: { name } }), chooses = async (a: Actor, name: string) => { const r = await claims(a, name); assert.ok(r.ok, r.ok ? '' : r.error.message); return r; }, refused = async (a: Actor, name: string) => { const r = await claims(a, name); assert.ok(!r.ok, `${name} was let through`); return r.error; };
  /** Turned on, and an address chosen. */
  const has = async (a: Actor, name: string) => { await gives(a.account, true); return chooses(a, name); }, names = (a: Actor, name?: string) => w.t.ok(a, 'mail.name', { query: name === undefined ? {} : { name } });
  return { w, ada, maya, tom: w.tom, gives, no, claims, chooses, refused, has, names, on: async (a: Actor) => (await w.t.ok(a, 'mail.access')).on };
}
const compose = (more: object = {}) => ({ to: ['nan@lane.example'], subject: 'Sunday', text: 'Shall we?', ...more });
const told = (r: { tell?: { title: string; body?: string; kind?: string; url?: string; account: string }[] }) => r.tell ?? [];
/** What's done after answering. (A message waiting to be taken back is that too, and takes longer) */
const done = (w: World) => Promise.race([w.t.settled(), new Promise((f) => setTimeout(f, 500))]);
const quiet = async <T>(f: () => Promise<T>) => { const was = console.error; console.error = () => {}; try { return await f(); } finally { console.error = was; } };

test('the owner has Mail without being given it; nobody else has, until it’s turned on; and a guest never does', async () => {
  const { w, ada, tom, maya, gives, on } = await here(); assert.deepEqual([await on(ada), await on(tom), await on(maya)], [true, false, false]);
  await gives(tom.account, true); assert.deepEqual([await on(tom), await on(maya), await on({ ...tom, role: 'guest' })], [true, false, false]); assert.equal((await w.t.ok(tom, 'mail.claim', { body: { name: 'tom.reed' } })).address, 'tom.reed@inflite.ai');
  assert.equal((await w.t.ok(ada, 'mail.addresses')).choose, false); await gives(tom.account, false); assert.equal(await on(tom), false);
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

test('off, new mail is turned away at the door, all that’s there stays, and on again it’s as it was, with the address they had', async () => {
  const { w, tom, maya, gives, has, refused, on } = await here(); await has(tom, 'tom.reed'); await w.t.ok({ ...tom, via: 'connector' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'tom@post.example', state: 'on' } });
  assert.equal(await w.deliver(eml({ To: `tom.reed@${HOME}` }), `tom.reed@${HOME}`), null); await w.ingest(tom, eml({ Subject: 'From there' }), 'con_1', '1');
  const before = await w.t.ok(tom, 'mail.addresses'), list = await w.t.ok(tom, 'mail.list', { query: {} }); assert.equal(list.threads.length, 2); assert.deepEqual(before.addresses.map((a) => [a.address, a.home]), [[`tom.reed@${HOME}`, false], ['tom@post.example', false]]); assert.deepEqual([before.home, before.choose], [null, false]);
  const r = await gives(tom.account, false); assert.deepEqual(r.body, { account: 'acc_tom', mail: false, address: `tom.reed@${HOME}`, boxes: 1 }); assert.deepEqual(told(r).map((t) => [t.account, t.kind, t.url, t.title]), [['acc_tom', 'account', '/', 'Mail is off for you now']]);
  for (const to of [`tom.reed@${HOME}`, `Tom-Reed+x@${HOME}`, `tomreed@${HOME}`]) assert.equal(await w.deliver(eml({ To: to }), to), NOBODY, to); assert.equal(await on(tom), false);
  assert.deepEqual(await rows(w, "SELECT 1 FROM messages WHERE account = 'acc_ada'"), [], 'nor does the owner get it instead'); await gives(maya.account, true); assert.equal((await refused(maya, 'tomreed')).message, 'That one’s taken. Try another.');
  const late = await quiet(() => w.ingest(tom, eml({ Subject: 'Later' }), 'con_1', '2')); assert.notEqual(late.status, 200, 'what’s there waits there'); assert.equal((await rows(w, "SELECT 1 FROM messages WHERE account = 'acc_tom'")).length, 2);
  const back = await gives(tom.account, true); assert.equal(told(back)[0]!.title, 'You can use Mail again'); assert.deepEqual(await w.t.ok(tom, 'mail.addresses'), before); assert.deepEqual(await w.t.ok(tom, 'mail.list', { query: {} }), list);
  assert.equal(await w.deliver(eml({ To: `tom.reed@${HOME}`, Subject: 'Again' }), `tom.reed@${HOME}`), null); assert.equal((await w.ingest(tom, eml({ Subject: 'Later' }), 'con_1', '2')).body.fresh, true);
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
  const { w, tom, has } = await here(); await has(tom, 'tom'); const send = async () => (await w.t.ok(tom, 'mail.send', { body: compose({ from: `tom@${HOME}` }) })).id, state = async (id: string) => (await rows(w, 'SELECT state, problem FROM messages WHERE id = ?1', id))[0]!;
  const a = await send(); await run(w, "UPDATE allowed SET mail = 0, off = 1 WHERE account = 'acc_tom'"); await tick(w.env, soon()); assert.equal(w.sent.length, 0); assert.match(String((await state(a)).problem), /turned off/); const said = w.jobs.flatMap((j) => 'tell' in j ? j.tell ?? [] : []); assert.deepEqual(said.map((t) => [t.kind, t.url]), [['account', '/']]);
  await run(w, "UPDATE allowed SET mail = 1, off = NULL WHERE account = 'acc_tom'"); const b = await send(); await run(w, "UPDATE addresses SET address = 'tom@me.inflite.ai'"); await tick(w.env, soon()); assert.equal(w.sent.length, 0); assert.match(String((await state(b)).problem), /isn’t yours to send from any more/);
  const c = await w.t.call(tom, 'mail.send', { body: compose({ from: `tom@${HOME}` }) }); assert.ok(!c.ok && c.error.field === 'from');
});
test('the clock leaves them alone while it’s off, and nothing runs out in the meantime', async () => {
  const { w, tom, gives } = await here(); await gives(tom.account, true); await w.t.ok(tom, 'mail.claim', { body: { name: 'tom.reed' } }); for (const Subject of ['Bin', 'Later', 'Waits']) await w.deliver(eml({ To: 'tom.reed@inflite.ai', Subject }), 'tom.reed@inflite.ai');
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

test('one domain, two kinds of holder: what someone chose is theirs alone, then the owner’s own, then what the owner wants done with the rest', async () => {
  const { w, ada, tom, has } = await here(), got = async () => (await rows(w, 'SELECT account, subject, came FROM messages ORDER BY subject')).map((r) => [r.account, r.came]); await has(tom, 'tom.reed');
  for (const [Subject, to] of [['1', `tom.reed+x@${HOME}`], ['2', `TomReed@${HOME}`], ['3', `ada@${HOME}`], ['4', `ada+shop@${HOME}`], ['5', `any@${HOME}`]] as const) assert.equal(await w.deliver(eml({ To: to, Subject }), to), null, to);
  const all = [['acc_tom', `tom.reed@${HOME}`], ['acc_tom', `tom.reed@${HOME}`], ['acc_ada', `ada@${HOME}`], ['acc_ada', `ada@${HOME}`], ['acc_ada', `any@${HOME}`]]; assert.deepEqual(await got(), all);
  await w.t.ok(ada, 'mail.settings', { body: { others: 'away' } }); assert.equal(await w.deliver(eml(), `other@${HOME}`), NOBODY); for (const to of [`ada@${HOME}`, `tom.reed@${HOME}`]) assert.equal(await w.deliver(eml({ To: to, Subject: '9' }), to), null, to);
  await w.t.ok(tom, 'mail.send', { body: compose() }); await tick(w.env, soon()); assert.deepEqual(w.sent.map((s) => (s.from as { email: string }).email), [`tom.reed@${HOME}`]);
  for (const name of ['tom.reed', 'tomreed', 'to.mreed']) { const make = await w.t.call(ada, 'mail.address.make', { body: { name } }); assert.ok(!make.ok && /somebody else’s/.test(make.error.message), name); } const f = await w.t.call(ada, 'mail.send', { body: compose({ from: `tom.reed@${HOME}` }) }); assert.ok(!f.ok && f.error.field === 'from');
  for (const [n, body] of [['mail.address.make', { name: 'more' }], ['mail.address.remove', { address: `tom.reed@${HOME}` }], ['mail.settings', { others: 'away' }]] as const) { const x = await w.t.call(tom, n, { body }); assert.ok(!x.ok && x.error.code === 'cannot', n); }
  const own = await w.t.call(ada, 'mail.claim', { body: { name: 'another' } }); assert.ok(!own.ok && /Add one in Settings/.test(own.error.message));
});
test('a name that can’t be had gets the same words whatever the reason, as it’s typed and as it’s chosen, and one that can is theirs', async () => {
  const { w, ada, tom, maya, has, gives, refused, names, chooses } = await here(); await w.deliver(eml({ To: `shop@${HOME}` }), `shop@${HOME}`); await w.deliver(eml({ To: `ada@me.example, club@${HOME}, x+y@${HOME}`, Cc: `list-one@${HOME}` }), `ada@${HOME}`); await has(tom, 'tom.reed');
  await w.t.ok(ada, 'mail.address.make', { body: { name: 'was.mine' } }); await w.t.ok(ada, 'mail.address.remove', { body: { address: `was.mine@${HOME}` } }); await w.deliver(eml({ To: `erased@${HOME}`, Subject: 'Gone' }), `erased@${HOME}`); await run(w, "DELETE FROM messages WHERE subject = 'Gone'");
  await run(w, "INSERT INTO addresses VALUES ('early@me.inflite.ai', 'early', 'acc_nan', 1)"); await gives(maya.account, true);
  for (const name of ['ada', 'a.da', 'tom.reed', 'tom-reed', 'tomreed', 'postmaster', 'abuse', 'info', 'inflite.team', 'support1', 'shop', 's.hop', 'club', 'listone', 'wasmine', 'erased', 'early']) { const e = await refused(maya, name), n = await names(maya, name); assert.deepEqual([e.code, e.message, e.field], ['cannot', 'That one’s taken. Try another.', 'name'], name); assert.deepEqual(n, { free: false, why: 'That one’s taken. Try another.', ideas: [] }, name); }
  for (const [name, why] of [['a..b', /dots/], ['a-b', /three letters or numbers/]] as const) assert.match((await refused(maya, name)).message, why); for (const name of ['ab', 'Maya', '.maya', 'ma ya', 'm_l', 'x'.repeat(31), 'maya@x']) { const n = await names(maya, name); assert.ok(!n.free && /three to thirty/.test(n.why!), name); }
  assert.deepEqual(await names(maya, 'maya'), { free: true, why: null, ideas: [] }); const r = await chooses(maya, 'maya'); assert.deepEqual(told(r).map((t) => [t.account, t.title, t.body, t.url]), [['acc_ada', 'Maya Lane has chosen an address', `It’s maya@${HOME}.`, '/settings/mail?person=acc_maya']]);
  assert.equal((await w.t.ok(maya, 'mail.claim', { body: { name: 'maya' } })).address, `maya@${HOME}`, 'pressed twice'); assert.match((await refused(maya, 'maya.lane')).message, /already have maya@.*can’t be changed/);
});
test('two or three are suggested from their name, none of them taken; two who choose one at once don’t both get it; and names can’t be gone through', async () => {
  const { w, tom, maya, gives, has, names, claims } = await here(), eve: Actor = { ...tom, account: 'acc_eve', name: 'Zoë O’Hill' }; await gives(tom.account, true); await gives(maya.account, true); await gives(eve.account, true);
  assert.deepEqual(await names(tom), { free: null, why: null, ideas: ['tom', 'tom.reed', 't.reed'] }); assert.deepEqual((await names(eve)).ideas, ['zoe', 'zoe.ohill', 'z.ohill']); assert.deepEqual((await names({ ...eve, name: '李' })).ideas, []); await has({ ...eve, account: 'acc_other' }, 'tom'); assert.deepEqual((await names(tom)).ideas, ['tom.reed', 't.reed', 'tom.r']);
  const both = await Promise.all([claims(tom, 'reed'), claims(maya, 're-ed')]); assert.deepEqual(both.map((r) => r.ok).sort(), [false, true]); assert.equal((await rows(w, "SELECT 1 FROM addresses WHERE plain = 'reed'")).length, 1);
  await run(w, "UPDATE allowed SET asked = 150 WHERE account = 'acc_eve'"); for (const n of ['mail.name', 'mail.claim'] as const) { const r = n === 'mail.name' ? await w.t.call(eve, n, { query: { name: 'quiet' } }) : await claims(eve, 'quiet'); assert.ok(!r.ok && /Try again tomorrow/.test(r.error.message), n); }
  await run(w, "UPDATE allowed SET day = '2020-01-01' WHERE account = 'acc_eve'"); assert.equal((await names(eve, 'quiet')).free, true);
});
test('someone who chose at the name used before isn’t shown it, chooses again, and keeps the name in it from everyone else', async () => {
  const { w, tom, maya, on, gives, names, chooses, refused, claims } = await here(), OLD = 'tom.reed@me.inflite.ai'; await run(w, "INSERT INTO addresses VALUES (?1, 'tomreed', 'acc_tom', 1)", OLD); assert.equal(await on(tom), false, 'nothing ever came to it'); const early = await claims(tom, 'tom.reed'); assert.ok(!early.ok && early.error.code === 'not_allowed');
  assert.equal(await w.deliver(eml({ To: `tom.reed@${HOME}` }), `any@${HOME}`), null); await run(w, 'DELETE FROM messages'); await gives(tom.account, true); await gives(maya.account, true); const a = await w.t.ok(tom, 'mail.addresses'); assert.deepEqual([a.addresses, a.choose, a.domain], [[], true, HOME]);
  const s = await w.t.call(tom, 'mail.send', { body: compose({ from: OLD }) }); assert.ok(!s.ok); assert.equal((await names(tom)).ideas[0], 'tom.reed'); await refused(maya, 'tomreed'); await chooses(tom, 'tom'); assert.deepEqual((await w.t.ok(tom, 'mail.addresses')).addresses.map((x) => x.address), [`tom@${HOME}`]);
  assert.deepEqual((await rows(w, 'SELECT address, account FROM former')), [{ address: OLD, account: 'acc_tom' }]); await refused(maya, 'tomreed'); const out = JSON.parse(await (await w.t.raw({ ...tom, via: 'system' }, 'mail.export', { query: {} })).text()); assert.deepEqual([out.addresses[0].address, out.former[0].address], [`tom@${HOME}`, OLD]);
});
test('nobody has the address of someone who’s left, and it’s in what they take with them', async () => {
  const { w, ada, tom, maya, gives, has, refused } = await here(); await has(tom, 'tom'); await w.deliver(eml({ To: `tom@${HOME}` }), `tom@${HOME}`); const sys = { ...tom, via: 'system' as const }, out = JSON.parse(await (await w.t.raw(sys, 'mail.export', { query: {} })).text()); assert.deepEqual([out.allowed[0].mail, out.addresses[0].address], [1, `tom@${HOME}`]);
  await run(w, "INSERT INTO former VALUES ('reed', 'reed@me.inflite.ai', 'acc_tom', 1)"); await w.t.ok(sys, 'mail.remove', {}); for (const t of ['allowed', 'addresses', 'former', 'messages']) assert.deepEqual(await rows(w, `SELECT 1 FROM ${t} WHERE account = 'acc_tom'`), [], t); for (const to of [`tom@${HOME}`, `t.om+a@${HOME}`]) assert.equal(await w.deliver(eml({ To: to }), to), NOBODY);
  await gives(maya.account, true); for (const n of ['tom', 'reed']) assert.equal((await refused(maya, n)).message, 'That one’s taken. Try another.', n); const r = await w.t.call(ada, 'mail.address.make', { body: { name: 'tom' } }); assert.ok(!r.ok && /has left/.test(r.error.message)); assert.equal(await w.deliver(eml({ To: `reed@${HOME}` }), `reed@${HOME}`), null, 'one that never worked is still the owner’s to be written to at');
});
test('until mail to the domain comes straight here nobody can choose an address, and it says why; then whoever’s waiting is told', async () => {
  const { w, ada, tom, maya, no, gives, claims, chooses, has } = await here(), sys = { ...ada, via: 'system' as const }, why = async () => (await w.t.ok(sys, 'mail.given')).wait; assert.equal(await why(), null); await has(maya, 'maya'); await gives(maya.account, false); await run(w, "UPDATE crossings SET state = 'copied', direct = NULL");
  assert.equal(await why(), `Nobody can choose an address yet. Mail to ${HOME} still goes to the older InFlite, until you’ve moved your own mail here. That’s in Settings, From the older InFlite.`); await run(w, "DELETE FROM crossings"); assert.equal(await why(), `Nobody can choose an address yet. Mail to ${HOME} still goes to the older InFlite.`, 'and before a move may begin, nobody’s sent looking for one'); await run(w, "INSERT INTO crossings (account, area, state, started) VALUES ('acc_ada', 'mail', 'copied', 1)"); const r = await gives(tom.account, true); assert.deepEqual(told(r).map((t) => [t.title, t.body]), [['You can use Mail now', 'Connect a mailbox you have. You can choose an InFlite address a little later.']]);
  for (const f of [() => claims(tom, 'tom'), () => w.t.call(tom, 'mail.name', { query: {} })]) { const x = await f(); assert.ok(!x.ok && /can’t be chosen yet\. You can connect a mailbox/.test(x.error.message)); } const a = await w.t.ok(tom, 'mail.addresses'); assert.equal(a.choose, false); assert.match(a.wait!, /can’t be chosen yet/);
  assert.match((await no(maya.account, true)).message, new RegExp(`maya@${HOME} can’t work just now`)); await run(w, "UPDATE crossings SET state = 'on'"); assert.match((await why())!, /has to come straight here/); w.jobs.length = 0;
  assert.equal(await w.deliver(eml({ To: `ada@${HOME}` }), `ada@${HOME}`), null); assert.equal(await why(), null); assert.deepEqual(w.jobs.flatMap((j) => 'tell' in j ? j.tell ?? [] : []).filter((t) => t.tag === 'mail-access').map((t) => [t.account, t.title]), [['acc_tom', 'You can choose your address now']]);
  w.jobs.length = 0; await w.deliver(eml({ To: `ada@${HOME}` }), `ada@${HOME}`); assert.equal(w.jobs.flatMap((j) => 'tell' in j ? j.tell ?? [] : []).filter((t) => t.tag === 'mail-access').length, 0, 'once'); await chooses(tom, 'tom'); await gives(maya.account, true);
  assert.equal(told(await gives('acc_eve', true))[0]!.body, 'Choose your address.');
});
test('the owner’s page says what each has, or that they haven’t chosen yet, and nothing of what’s in it', async () => {
  const { w, ada, tom, maya, gives, has } = await here(); await has(tom, 'tom'); await gives(maya.account, true); await w.deliver(eml({ To: `tom@${HOME}`, Subject: 'Private' }), `tom@${HOME}`);
  const r = await w.t.ok({ ...ada, via: 'system' }, 'mail.given'); assert.deepEqual(r.people.filter((p) => p.account !== 'acc_ada').sort((a, b) => a.account < b.account ? -1 : 1), [{ account: 'acc_maya', mail: true, address: null, boxes: 0 }, { account: 'acc_tom', mail: true, address: `tom@${HOME}`, boxes: 0 }]); assert.deepEqual([r.domain, r.wait], [HOME, null]); assert.doesNotMatch(JSON.stringify(r), /Private/);
});
test('whoever has mail when this arrives keeps it, and so does anyone who began with the version before in the meantime', async () => {
  const dir = join(import.meta.dirname, '../migrations'), all = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(), db = new DatabaseSync(':memory:'), at = all.indexOf('0003_allowed.sql'); for (const f of all.slice(0, at)) db.exec(readFileSync(join(dir, f), 'utf8'));
  db.exec("INSERT INTO addresses VALUES ('tom@me.inflite.ai', 'tom', 'acc_tom', 1); INSERT INTO mailboxes (account, id, address, state, at) VALUES ('acc_maya', 'con_1', 'maya@post.example', 'on', 1); INSERT INTO domains VALUES ('marsh.example', 'acc_ada', 'keep', 1); INSERT INTO accounts (account, name, zone) VALUES ('acc_nan', 'Nan', 'UTC')"); db.exec(readFileSync(join(dir, all[at]!), 'utf8'));
  assert.deepEqual(db.prepare('SELECT account, mail FROM allowed ORDER BY account').all().map((r) => ({ ...r })), ['acc_ada', 'acc_maya'].map((account) => ({ account, mail: 1 })));
  const { w, tom, on, gives } = await here(); await run(w, "INSERT INTO mailboxes (account, id, address, state, at) VALUES ('acc_tom', 'con_1', 'tom@post.example', 'on', 1)"); assert.equal(await on(tom), true); await gives(tom.account, false); assert.equal(await on(tom), false);
});
test('a name the owner has had mail at stays theirs once that mail’s been removed for good, wherever it had come from', async () => {
  const { w, ada, maya, gives, refused, claims } = await here(), away = async (Subject: string, box = 'inbox') => { const { id } = (await w.t.ok(ada, 'mail.list', { query: { box: box as 'inbox' } })).threads.find((t) => t.subject === Subject)!; await w.t.ok(ada, 'mail.change', { params: { id }, body: { box: 'bin' } }); await w.t.ok(ada, 'mail.erase', { params: { id } }); await done(w); };
  await w.deliver(eml({ To: `Old.Shop@${HOME}`, Subject: 'One' }), `Old.Shop@${HOME}`); await w.deliver(eml({ To: `ada@${HOME}`, Subject: 'Two' }), `ada@${HOME}`); await run(w, 'DELETE FROM met'); await run(w, `UPDATE messages SET also = '["the-club@${HOME}","ada@post.example"]' WHERE subject = 'Two'`);
  // (what they sent from a name they had there, brought across from the older one)
  await w.t.ok(ada, 'mail.send', { body: compose({ subject: 'Three' }) }); await tick(w.env, soon()); await run(w, `UPDATE messages SET from_address = 'was_ada@${HOME}' WHERE subject = 'Three'`); await gives(maya.account, true);
  for (const [s, box] of [['One'], ['Two'], ['Three', 'sent']] as const) await away(s, box); assert.deepEqual(await rows(w, 'SELECT 1 FROM messages'), []); for (const n of ['oldshop', 'theclub', 'wasada', 'ada']) assert.equal((await refused(maya, n)).message, 'That one’s taken. Try another.', n); assert.ok((await claims(maya, 'post')).ok);
  await w.t.ok({ ...ada, via: 'system' }, 'mail.remove', {}); assert.deepEqual(await rows(w, 'SELECT 1 FROM met'), [], 'and they go with the owner');
});
test('a mailbox disconnected while Mail’s off takes what was found in it out of their Day', async () => {
  const { w, tom, gives } = await here(), sys = { ...tom, via: 'system' as const }, at = (h: number) => new Date(Date.now() + 9 * DAY + h * HOUR).toISOString().replace(/[-:]|\.\d+/g, ''), found = () => { const now = new Set<string>(); for (const j of w.jobs) if (j.do === 'found') { for (const i of j.items) now.add(i.ref); for (const g of j.gone ?? []) now.delete(g); } return now.size; };
  await gives(tom.account, true); await w.t.ok(sys, 'mail.box', { params: { id: 'con_1' }, body: { address: 'tom@post.example', state: 'on' } });
  await w.ingest(tom, eml({ 'Content-Type': 'text/calendar; charset=utf-8; method=REQUEST', body: `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//x//y\nMETHOD:REQUEST\nBEGIN:VEVENT\nUID:one@lane.example\nDTSTAMP:20260101T000000Z\nSUMMARY:Lunch\nDTSTART:${at(0)}\nDTEND:${at(1)}\nEND:VEVENT\nEND:VCALENDAR` }), 'con_1', '1'); await done(w); assert.equal(found(), 1);
  await gives(tom.account, false); await done(w); assert.equal(found(), 1, 'being off takes nothing away'); await w.t.ok(sys, 'mail.remove', { body: { mailbox: 'con_1' } }); await done(w); assert.equal(found(), 0);
});
test('the first thing the owner ever does in Mail can be connecting a mailbox', async () => {
  const { w, ada } = await here(); for (const t of ['allowed', 'domains', 'home_addresses', 'crossings']) await run(w, `DELETE FROM ${t}`); await w.t.ok({ ...ada, via: 'system' }, 'mail.box', { params: { id: 'con_1' }, body: { address: 'ada@post.example', state: 'on' } }); assert.equal((await w.ingest(ada, eml(), 'con_1', '1')).status, 200);
});
test('one who can’t be told that addresses can be chosen doesn’t keep it from the rest', async () => {
  const { w, tom, maya, gives } = await here(); await run(w, 'UPDATE crossings SET direct = NULL'); for (const a of [tom, maya]) await gives(a.account, true); const { send } = w.env.FOUND; w.jobs.length = 0; (w.env as { FOUND: unknown }).FOUND = { send: async (j: Job) => { if ('account' in j && j.account === 'acc_maya') throw new Error('not now'); return send(j as never); } };
  await quiet(() => w.deliver(eml({ To: `ada@${HOME}` }), `ada@${HOME}`)); assert.deepEqual(w.jobs.flatMap((j) => 'tell' in j ? j.tell ?? [] : []).filter((t) => t.tag === 'mail-access').map((t) => t.account), ['acc_tom']);
});
