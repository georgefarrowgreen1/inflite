// What the first InFlite hadn't sent from a device: sent on to it once however often it's asked, in order, as whoever is asking
// and nobody else. How that went on each device. And which address someone comes back to after signing in to another service.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs';
import type { Actor, LeftThing } from '@inflite/contract'; import { testDb } from '@inflite/server/testing.ts';
import { tokens, world } from './stand.ts';

const env = { ORIGIN: 'https://2.inflite.ai', ORIGINS: 'https://2.inflite.ai, https://inflite.ai' }, hex = (n: number) => n.toString(16).padStart(32, '0'), MIN = 60e3, HOUR = 60 * MIN;
type Record = Extract<LeftThing, { as: 'record' }>; type Act = Extract<LeftThing, { as: 'action' }>;
const note = (n: number, more: Partial<Record> = {}): Record => ({ as: 'record', key: hex(n + 1000), kind: 'notes', id: hex(n), version: 0, value: { title: `Note ${n}`, text: '', checklist: [], links: [] }, deleted: false, ...more });
const act = (n: number, more: Partial<Act> = {}): Act => ({ as: 'action', key: hex(n + 1000), make: true, action: null, version: null, body: { title: 'Bins', notes: '', dueAt: null, notify: false }, ...more });
interface Asked { path: string; query: URLSearchParams; method: string; body: { [k: string]: unknown }; text: string; cookie: string; owner: string }
/** The first InFlite: `answer` says what comes back, and otherwise it takes whatever it's given, as of now. */
async function stage(answer: (a: Asked, n: number) => Response | object | undefined = () => undefined) {
  const w = await world(), asked: Asked[] = [], as = (a: Actor, id: string): Actor => ({ ...a, gen1: { id, cookie: `c-${id}` } }), ada = w.actors.acc_ada = as(w.ada, 'u-ada'), tom = w.actors.acc_tom = as(w.tom, 'u-tom');
  w.env.GEN1 = { async fetch(url, init) {
    const h = new Headers(init!.headers), at = new URL(String(url)), a: Asked = { path: at.pathname, query: at.searchParams, method: init!.method ?? 'GET', text: String(init!.body ?? ''), body: JSON.parse(String(init!.body ?? '{}')), cookie: h.get('cookie')!, owner: h.get('x-inflite-owner')! }; asked.push(a);
    const r = answer(a, asked.length) ?? { [a.path.endsWith('record') ? 'record' : 'action']: { id: a.body.id, version: 1, updatedAt: w.deps.now() } }; return r instanceof Response ? r : Response.json(r);
  } };
  const said = async (things: LeftThing[], who = ada) => (await w.t.ok(who, 'left.send', { body: { things } })).done, send = async (things: LeftThing[], who = ada) => (await said(things, who)).map((d) => d.state);
  return { w, asked, ada, tom, said, send, does: (f: typeof answer) => { answer = f; } };
}
const no = (status: number, error: string) => Response.json({ error }, { status });

test('each is asked just as its own page would have, as the person asking', async () => {
  const s = await stage(), value = { title: 'Shed', links: [], text: 'x', checklist: [] };
  const done = await s.said([note(1, { value, version: 3 }), act(2), act(3, { make: false, action: 'r'.repeat(32), version: 4, body: { status: 'done' } }), note(4, { kind: 'people', deleted: true, version: 2 })]);
  assert.deepEqual(done, [hex(1001), hex(1002), hex(1003), hex(1004)].map((key) => ({ key, state: 'sent' }))); const at = '/api/account/today/';
  assert.deepEqual(s.asked.map((a) => [a.method, a.path]), [['PUT', `${at}organise/record`], ['POST', `${at}system/actions`], ['PATCH', `${at}system/action`], ['PUT', `${at}organise/record`]]);
  assert.equal(s.asked[0]!.text, JSON.stringify({ kind: 'notes', id: hex(1), version: 3, operationId: hex(1001), value, deleted: false }), 'field for field, in order: it knows a save it has had by what it said');
  assert.deepEqual(s.asked[1]!.body, { ...act(2).body, operationId: hex(1002) }); assert.deepEqual(s.asked[2]!.body, { id: 'r'.repeat(32), version: 4, operationId: hex(1003), status: 'done' });
  assert.ok(s.asked.every((a) => a.owner === 'u-ada' && a.cookie === '__Secure-account=c-u-ada'));
});
test('never as anyone but the asker, whatever’s in what they send', async () => {
  const s = await stage(), more = { owner: 'u-ada', user_id: 'u-ada', account: 'acc_ada', operationId: hex(9), id: 'z' };
  await s.send([act(1, { body: more }), act(2, { make: false, action: 'mine', version: 1, body: more }), { ...note(3), account: 'acc_ada', owner: 'u-ada' } as never], s.tom);
  assert.ok(s.asked.every((a) => a.owner === 'u-tom' && a.cookie.endsWith('c-u-tom'))); assert.deepEqual([s.asked[0]!.body.operationId, s.asked[1]!.body.operationId, s.asked[1]!.body.id], [hex(1001), hex(1002), 'mine'], 'nor under another name'); assert.ok(!s.asked[2]!.text.includes('ada'));
  await s.w.pass(MIN); assert.ok(s.w.asked('item.apply').every((c) => c.actor!.account === 'acc_tom'));
});
test('the same thing twice is had', async () => {
  const s = await stage(), first = s.w.now(), kept = new Map<unknown, number>(); s.does((a) => { const was = kept.get(a.body.operationId); if (!was) kept.set(a.body.operationId, s.w.now()); return { record: { id: a.body.id, version: 1, updatedAt: was ?? s.w.now() } }; });
  assert.deepEqual(await s.send([note(1), note(2)]), ['sent', 'sent']); await s.w.pass(MIN); assert.ok(s.w.now() > first); assert.deepEqual(await s.send([note(1), note(2), note(3)]), ['had', 'had', 'sent']); assert.equal(kept.size, 3);
  // (two computers' clocks are never quite the same)
  s.does((a) => ({ record: { id: a.body.id, version: 1, updatedAt: s.w.now() - 400 } })); assert.deepEqual(await s.send([note(4)]), ['sent']);
});
test('one bad among 25 doesn’t stop the rest, a clash is a clash, and each says why in its own words', async () => {
  const s = await stage((a) => a.body.id === hex(5) ? no(400, 'Check the note.') : a.body.id === hex(7) ? no(409, 'This item changed on another device. Review it before saving.') : a.body.id === hex(9) ? no(410, 'This item was deleted. Save your work as a new copy.') : a.body.id === hex(11) ? no(404, `${'That linked item is no longer available. '.repeat(20)}`) : undefined);
  const done = await s.said(Array.from({ length: 25 }, (_, i) => note(i))); assert.equal(s.asked.filter((a) => a.method === 'PUT').length, 25);
  assert.deepEqual(done.filter((d) => d.state !== 'sent').map((d) => [d.key, d.state, d.say?.slice(0, 40)]), [[hex(1005), 'refused', 'Check the note.'], [hex(1007), 'clash', 'This item changed on another device. Rev'], [hex(1009), 'refused', 'This item was deleted. Save your work as'], [hex(1011), 'refused', 'That linked item is no longer available.']]);
  assert.equal(done[11]!.say!.length, 300);
});
test('changed there to the very same words, it’s had: only what’s different is a clash', async () => {
  const value = { title: 'Shed ', text: 'Paint', checklist: [{ id: hex(50), text: 'Brush', done: false }], links: [{ app: 'people', id: hex(1) }] }, there: { [id: string]: object | Response } = {
    [hex(1)]: { record: { id: hex(1), kind: 'notes', version: 2, links: [{ id: hex(1), app: 'people' }], checklist: [{ done: false, id: hex(50), text: 'Brush' }], text: 'Paint', title: 'Shed', linkedLabels: [] } }, [hex(2)]: { record: { ...value, title: 'Shed', text: 'Paint, two coats' } }, [hex(3)]: { record: { title: 'Shed' } },
    [hex(4)]: no(404, 'This item is no longer available.'), [hex(5)]: no(404, 'This item is no longer available.'), [hex(6)]: { record: { ...value, title: 'Shed' } }, [hex(7)]: new Response('<h1>Back soon</h1>', { status: 503 }) };
  const s = await stage((a) => a.method === 'GET' ? there[a.query.get('id')!] : no(409, 'This item changed on another device. Review it before saving.'));
  const done = await s.said([1, 2, 3, 4].map((n) => note(n, { value })).concat([5, 6].map((n) => note(n, { value, deleted: true, version: 1 })), note(7, { value }))); assert.deepEqual(done.map((d) => d.state), ['had', 'clash', 'clash', 'clash', 'had', 'clash', 'later']); assert.ok(done.every((d) => !!d.say === (d.state === 'clash')));
  const read = s.asked.filter((a) => a.method === 'GET'); assert.equal(read.length, 7); assert.ok(read.every((a) => a.path === '/api/account/today/organise/record' && a.query.get('kind') === 'notes' && a.owner === 'u-ada'));
});
test('busy, signed out, switched off or an outage page is later, never refused, and nothing more is asked of it', async () => {
  const html = (status: number) => new Response('<h1>Back soon</h1>', { status, headers: { 'content-type': 'text/html' } });
  for (const [why, r] of Object.entries({ slow: () => no(429, 'Too many tries. Try again in a minute.'), late: () => no(408, 'Too slow.'), out: () => no(401, 'Not signed in.'), stranger: () => no(403, 'That request did not come from InFlite.'), down: () => html(503), gone: () => html(404), words: () => html(200), bad: () => no(502, 'Bad gateway'), empty: () => ({}), away: () => { throw new Error('no route'); } })) {
    const s = await stage((_, n) => n === 2 ? r() : undefined); assert.deepEqual(await s.said([note(1), note(2), note(3)]), [{ key: hex(1001), state: 'sent' }, { key: hex(1002), state: 'later' }, { key: hex(1003), state: 'later' }], why); assert.equal(s.asked.length, 2, why);
  }
  const s = await stage((a) => { if (a.body.id === hex(1)) throw Object.assign(new Error('late'), { name: 'TimeoutError' }); return undefined; }); assert.deepEqual(await s.send([note(1), note(2)]), ['later', 'later']);
});
test('one it breaks on waits by itself, and so does whatever changes it or links to it', async () => {
  const s = await stage((a) => a.body.id === hex(1) ? no(500, 'Something went wrong.') : undefined), to = (n: number) => ({ title: 'x', links: [{ app: 'notes', id: hex(n) }] });
  assert.deepEqual(await s.send([note(1), note(2), note(3, { value: to(1) }), note(4, { value: to(3) }), note(5, { key: hex(77), id: hex(1), version: 1 }), act(6, { body: { title: 'x', source: { app: 'notes', id: hex(1) } } }), note(7)]), ['later', 'sent', 'later', 'later', 'later', 'later', 'sent']); assert.deepEqual(s.asked.map((a) => a.body.id), [hex(1), hex(2), hex(7)]);
});
test('it doesn’t go on for longer than a device waits', async () => {
  const s = await stage(); let slow = 0; const now = s.w.deps.now; s.w.deps.now = () => now() + slow; s.does(() => { slow += 6000; return undefined; });
  assert.deepEqual(await s.send(Array.from({ length: 6 }, (_, i) => note(i))), ['sent', 'sent', 'sent', 'later', 'later', 'later']);
});
test('with the join shut, it’s all later and nothing is asked', async () => {
  const s = await stage(); assert.deepEqual(await s.send([note(1), act(2)], { ...s.ada, gen1: undefined } as Actor), ['later', 'later']); assert.equal(s.asked.length, 0); const w = await world(); assert.deepEqual((await w.t.ok({ ...w.ada, gen1: { id: 'u', cookie: 'c' } } as Actor, 'left.send', { body: { things: [note(1)] } })).done, [{ key: hex(1001), state: 'later' }], 'nor where there isn’t one');
});

test('what was sent is read from there straight away, however lately it was, and again if it was being read just then', async () => {
  const s = await stage(), reads: number[] = []; let hold: Promise<void> | null = null; s.w.does.pull = async () => { reads.push(s.w.now()); await hold; return { items: [], cursor: '1' }; };
  await s.w.t.ok({ ...s.ada, via: 'system' } as Actor, 'live.sync'); await s.w.pass(1000); const before = reads.length; assert.ok(before);
  await s.send([note(1)]); await s.w.pass(6000); assert.equal(reads.length, before + 1); await s.send([act(2)]); await s.w.pass(6000); assert.equal(reads.length, before + 1, 'its reminders are another’s, which isn’t connected here');
  s.does(() => no(400, 'No.')); await s.send([note(3)]); await s.w.pass(6000); assert.equal(reads.length, before + 1, 'nothing went, so there’s nothing to read'); s.does(() => undefined);
  let go = () => {}; hold = new Promise((r) => { go = r; }); await s.send([note(4)]); const passing = s.w.pass(6000); while (reads.length < before + 2) await new Promise((r) => setTimeout(r, 1)); await s.send([note(5)]); hold = null; go(); await passing; await s.w.pass(12e3); assert.equal(reads.length, before + 3);
});
test('one whose reading was cut off isn’t begun again any sooner for it', async () => {
  const s = await stage(), reads: number[] = []; let go = () => {}; s.w.does.pull = () => { reads.push(s.w.now()); return new Promise((r) => { go = () => r({ items: [], cursor: '1' }); }); };
  await s.w.t.ok({ ...s.ada, via: 'system' } as Actor, 'live.sync'); const ada = s.w.object('acc_ada'); ada.alarm = null; const cut = ada.me.alarm(); while (!reads.length) await new Promise((r) => setTimeout(r, 1));
  // (what an eviction leaves: it was begun, and never said how it went)
  ada.wake(); s.w.does.pull = async () => { reads.push(s.w.now()); return { items: [], cursor: '1' }; }; await s.send([note(1)]); await s.w.pass(MIN); assert.equal(reads.length, 1); await s.w.pass(HOUR); assert.ok(reads[1]! - reads[0]! > 5 * MIN, 'and it is read'); go(); await cut;
});
test('that it couldn’t be read again just now loses nothing of the answer', async () => {
  const s = await stage(), real = s.w.env.ACCOUNT.get, log = console.error, said: string[] = []; console.error = (x: string) => { said.push(x); }; s.w.env.ACCOUNT.get = () => { throw new Error('away'); };
  try { assert.deepEqual(await s.send([note(1)]), ['sent']); } finally { console.error = log; s.w.env.ACCOUNT.get = real; } assert.equal(said.length, 1); assert.ok(!said[0]!.includes('Note'));
});

/** (2.4's ground makes it: services/live/migrations/0004_left.sql) */
const TABLE = 'CREATE TABLE IF NOT EXISTS left_devices (account TEXT NOT NULL, device TEXT NOT NULL, found INTEGER NOT NULL, sent INTEGER NOT NULL, kept INTEGER NOT NULL, waiting INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, device)) WITHOUT ROWID';
test('each device’s numbers are the last it said, its own person’s, and what it doesn’t account for is still waiting', async () => {
  const s = await stage(), one = 'a'.repeat(26), two = 'b'.repeat(26); await s.w.env.DB.prepare(TABLE).run();
  const seen = (device: string, found: number, sent: number, kept: number, waiting: number, who = s.ada) => s.w.t.ok(who, 'left.seen', { params: { device }, body: { found, sent, kept, waiting } }), rows = async () => (await s.w.env.DB.prepare('SELECT account, device, found, sent, kept, waiting, at FROM left_devices ORDER BY account, device').all()).results;
  await seen(one, 5, 1, 0, 4); await s.w.pass(MIN); await seen(one, 5, 4, 1, 0); await seen(two, 6, 2, 1, 0); await seen(one, 1, 0, 0, 1, s.tom); const at = s.w.now();
  assert.deepEqual(await rows(), [{ account: 'acc_ada', device: one, found: 5, sent: 4, kept: 1, waiting: 0, at }, { account: 'acc_ada', device: two, found: 6, sent: 2, kept: 1, waiting: 3, at }, { account: 'acc_tom', device: one, found: 1, sent: 0, kept: 0, waiting: 1, at }]);
});

test('a service is told to send them back to the address they’re using, and is given the same one again for the sign-in', async () => {
  for (const [from, to] of [['https://inflite.ai', 'https://inflite.ai'], ['https://2.inflite.ai', 'https://2.inflite.ai'], ['https://evil.example', 'https://2.inflite.ai'], ['', 'https://2.inflite.ai']] as const) {
    const w = await world(); Object.assign(w.env, env); w.web.answer = tokens(); const back = `${to}/v2/connections/cloud/back`;
    const u = new URL((await w.t.ok(w.ada, 'connections.start', { params: { id: 'cloud' }, body: {}, origin: from })).url!); assert.equal(u.searchParams.get('redirect_uri'), back);
    // (it comes back by whichever address it was sent to; what's asked for the sign-in has to be what was asked first)
    await w.t.raw(w.ada, 'connections.back', { params: { id: 'cloud' }, query: { state: u.searchParams.get('state')!, code: 'c0de' }, origin: 'https://2.inflite.ai' });
    const asked = w.out.find((o) => o.url === 'https://token.cloud.example/token')!; assert.equal(new URLSearchParams(asked.init.body as string).get('redirect_uri'), back); assert.equal((await w.state('cloud')).state, 'on');
  }
});

/* ---- its own code, where it's beside this ---- */
const beside = new URL('../../../../../georgefarrowgreen/', import.meta.url), skip = existsSync(new URL('functions/_organise400.js', beside)) ? false : 'the first generation isn’t beside this';
test('the first InFlite’s own code takes each once, knows one it has had, and says what it won’t have', { skip }, async () => {
  type Does = (env: unknown, owner: string, input: unknown) => Promise<object>; const { saveRecord, getRecord } = await import(new URL('functions/_organise400.js', beside).href) as { saveRecord: Does; getRecord: Does }, { createAction, updateAction } = await import(new URL('functions/_system350.js', beside).href) as { createAction: Does; updateAction: Does };
  const DB = testDb(); await DB.exec(readFileSync(new URL('migrations/0001_baseline.sql', beside), 'utf8')); const cols = (await DB.prepare("SELECT name, type, dflt_value FROM pragma_table_info('pg_users') WHERE name = 'id' OR \"notnull\" = 1 AND dflt_value IS NULL").all<{ name: string; type: string }>()).results;
  await DB.prepare(`INSERT INTO pg_users (${cols.map((c) => c.name).join()}) VALUES (${cols.map((_, i) => `?${i + 1}`).join()})`).bind(...cols.map((c) => c.name === 'id' ? 'u-ada' : c.type === 'INTEGER' ? 1 : `ada-${c.name}`)).run();
  const s = await stage(); s.w.deps.now = Date.now;
  s.w.env.GEN1 = { fetch: (url, init) => { const p = String(url), get = p.split('record?')[1]; if (get) return getRecord({ DB }, 'u-ada', Object.fromEntries(new URLSearchParams(get))).then((x) => Response.json(x), (e: { status?: number; message: string }) => Response.json({ error: e.message }, { status: e.status ?? 500 })); const input = JSON.parse(String(init!.body)), f = p.endsWith('record') ? saveRecord : p.endsWith('actions') ? createAction : updateAction, r = f({ DB }, 'u-ada', input).then((x) => Response.json(x), (e: { status?: number; message: string }) => Response.json({ error: e.message }, { status: e.status ?? 500 })); return r; } };
  const older = () => DB.batch(['UPDATE ifl_record_operations SET result = json_set(result, \'$.record.updatedAt\', 1, \'$.updatedAt\', 1)', 'UPDATE ifl_actions SET modified = 1'].map((q) => DB.prepare(q)));
  const person = note(1, { kind: 'people', value: { title: 'Tom', email: 'tom@home.example', phone: '', organisation: '', details: '', links: [] } }), shed = note(2, { value: { title: 'Shed', text: 'Paint', checklist: [{ id: hex(50), text: 'Brush', done: false }], links: [{ app: 'people', id: hex(1) }] } }), bins = act(3);
  assert.deepEqual(await s.said([person, shed, bins]), [person, shed, bins].map((t) => ({ key: t.key, state: 'sent' }))); await older(); assert.deepEqual(await s.send([person, shed, bins]), ['had', 'had', 'had']);
  const { id } = (await DB.prepare('SELECT id FROM ifl_actions').first<{ id: string }>())!, tick = act(4, { make: false, action: id, version: 1, body: { status: 'done' } }); assert.deepEqual(await s.send([tick]), ['sent']); await older(); assert.deepEqual(await s.send([tick]), ['had']);
  // (gone back to, its own page sent the same words again under a name of its own, and was told no; and then they came here once more)
  assert.deepEqual(await s.send([{ ...shed, key: hex(62), version: 0 }, { ...person, key: hex(63), version: 7 }]), ['had', 'had']);
  const late = await s.said([note(2, { key: hex(60), version: 0 }), note(6, { value: { title: '' } }), note(7, { value: { title: 'x', links: [{ app: 'notes', id: hex(99) }] } }), act(8, { make: false, action: id, version: 1, body: { status: 'open' } }), note(1, { kind: 'people', key: hex(61), version: 1, deleted: true })]);
  assert.deepEqual(late.map((d) => d.state), ['clash', 'refused', 'refused', 'clash', 'sent']); assert.ok(late.slice(0, 4).every((d) => d.say)); assert.deepEqual((await DB.prepare('SELECT count(*) AS n FROM ifl_records').first('n')), 2); assert.equal(await DB.prepare('SELECT count(*) AS n FROM ifl_actions').first('n'), 1);
});
