// What can be trusted: a device that stops says so, a note that reached nobody is kept, a safety note finds its way, what
// was given up on can be tried again, and whoever runs InFlite hears of what goes wrong. And that someone leaving, who may
// change their mind, finds things as they were.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Refused, TryLater, type Actor, type AnswerOf, type NoticeKind } from '@inflite/contract'; import { hashText } from '@inflite/server';
import { work } from '../src/jobs.ts'; import { tell } from '../src/notices.ts'; import { buried, gaveUp, trouble } from '../src/running.ts'; import type { Env, Job } from '../src/types.ts'; import { HOUR, MIN, DAY, moving } from './older.ts'; import { browser, event, world } from './stand.ts';

const sys = (a: Actor) => ({ ...a, via: 'system' as const }), hush = async <T>(f: () => Promise<T>): Promise<T> => { const real = console.error; console.error = () => {}; try { return await f(); } finally { console.error = real; } };
type Reach = AnswerOf<'identity.reach'>; type World = Awaited<ReturnType<typeof world>>;
const rows = async (w: World, sql: string) => (await w.env.DB.prepare(sql).all<Record<string, unknown>>()).results;
/** Ada, with a phone and a laptop, each answering as the test says; and Tom, whose InFlite this is. */
async function ready(o: { devices?: string[]; reach?: Partial<Reach> } = {}) {
  const from: string[] = [], letters: { to: string; kind: string; values: Record<string, string> }[] = [], how = { post: null as Refused | null, reach: { name: 'Ada', email: 'ada@mail.example', owner: 'acc_tom', zone: 'Europe/London', quiet: '', off: [], ride: null, ...o.reach } as Reach };
  const w = await world({ identity: { 'identity.reach': () => how.reach }, mail: { 'mail.notice': (c) => { if (how.post) throw how.post; letters.push(c.body as never); from.push(c.origin); return { ok: true }; } } }), says: Record<string, number> = {}, heard: { on: string; title: string; at: number; ttl: number }[] = [], subs: Record<string, Awaited<ReturnType<typeof browser>>> = {};
  w.web.answer = async (u, i) => { const on = new URL(u).pathname.split('/').pop()!, status = says[on] ?? 201; if (status === 0) throw new Error('nobody there'); if (status < 300) heard.push({ on, title: (await subs[on]!.read(i.body as Uint8Array<ArrayBuffer>)).title, at: w.now(), ttl: Number(new Headers(i.headers).get('ttl')) }); return new Response('', { status }); };
  const add = async (name: string, a: Actor = w.ada, access = name) => { subs[name] = await browser(`https://fcm.googleapis.com/fcm/send/${name}`); await w.t.ok({ ...a, access: `ses_${access}` }, 'push.on', { body: { ...subs[name]!.sub, device: name } }); };
  for (const n of o.devices ?? ['phone', 'laptop']) await add(n); await w.env.DB.prepare('UPDATE devices SET since = 0').run(); /* (theirs for a long time) */ await w.pass(1000);
  return { w, how, from, letters, says, heard, add, subs, list: () => w.t.ok({ ...w.ada, access: 'ses_phone' }, 'push.list'), seen: async () => w.t.ok(w.ada, 'push.seen', { body: { ids: (await w.t.ok(w.ada, 'push.list')).missed.map((m) => m.id) } }), say: (title: string, kind: NoticeKind = 'reminder', tag?: string, until?: string) => tell(w.env, w.deps, 'acc_ada', { title, url: '/x', ...tag ? { tag } : {} }, { kind, ...until ? { until } : {} }) };
}

/* ---- devices ---- */
test('gone, refused and out of reach: each says so, and what one of them had isn’t said to be missed', async () => {
  const x = await ready({ devices: ['phone', 'laptop', 'tablet', 'watch'] }); Object.assign(x.says, { laptop: 410, tablet: 403, watch: 0 }); await x.say('Tablets'); await hush(() => x.w.pass(3 * HOUR)); const { devices, missed } = await x.list();
  assert.deepEqual(devices.map((v) => [v.name, v.state, v.here, !!v.sent]).sort(), [['laptop', 'lost', false, false], ['phone', 'ok', true, true], ['tablet', 'failing', false, false], ['watch', 'failing', false, false]]); assert.deepEqual(missed, []); assert.equal(devices.find((v) => v.here)!.id, await hashText(x.subs.phone!.sub.endpoint));
  assert.deepEqual((await rows(x.w, 'SELECT name, why FROM devices WHERE failing IS NOT NULL ORDER BY name')), [{ name: 'tablet', why: 'refused' }, { name: 'watch', why: 'unreachable' }]); assert.equal(x.w.out.filter((o) => o.url.endsWith('watch')).length, 5, 'five times, and no more');
  // (it answers again, and the laptop is turned back on, under a new address)
  delete x.says.watch; delete x.says.tablet; await x.say('Bins'); await x.w.pass(1000); await x.w.t.ok(x.w.ada, 'push.on', { body: { ...(await browser('https://fcm.googleapis.com/fcm/send/new')).sub, device: 'laptop' } }); assert.deepEqual((await x.list()).devices.map((v) => `${v.name} ${v.state}`).sort(), ['laptop ok', 'phone ok', 'tablet ok', 'watch ok']);
});
test('a device that’s failing since a day goes on saying since when, however often its app opens', async () => {
  const x = await ready({ devices: ['phone'] }); x.says.phone = 403; await x.say('One'); await hush(() => x.w.pass(1000)); const [a] = await rows(x.w, 'SELECT failing FROM devices'); await x.w.pass(DAY); await x.w.t.ok(x.w.ada, 'push.on', { body: x.subs.phone!.sub }); await x.say('Two'); await hush(() => x.w.pass(1000)); assert.deepEqual((await rows(x.w, 'SELECT failing FROM devices')), [a]);
  await x.w.t.ok(x.w.tom, 'push.on', { body: x.subs.phone!.sub }); assert.deepEqual(await rows(x.w, 'SELECT account, failing, why, sent FROM devices'), [{ account: 'acc_tom', failing: null, why: null, sent: null }], 'someone else’s now: it begins again');
});
test('an email live sends by itself leads to where the front door last said InFlite is, as mail holds it to', async () => {
  const at = async (say: string | null, old = 0) => { const x = await ready({ devices: ['phone'] }); x.w.env.ORIGINS = 'https://2.inflite.ai,https://inflite.ai'; x.w.env.ORIGIN = 'https://2.inflite.ai'; if (say) await x.w.t.ok({ ...sys(x.w.ada), account: 'acc_inflite' }, 'older.keep', { body: { parts: [{ part: 'home', n: 0, say }] } }); await x.w.pass(old); x.says.phone = 410; await x.say('Signed in on a laptop', 'account', 'access'); await hush(() => x.w.pass(1000)); assert.equal(x.letters.length, 1, 'it was sent'); return x.from[0]; };
  assert.equal(await at('https://inflite.ai'), 'https://inflite.ai'); assert.equal(await at('https://2.inflite.ai'), 'https://2.inflite.ai'); assert.equal(await at(null), '', 'mail has one of its own for that'); assert.equal(await at('https://inflite.ai', 2 * HOUR), '', 'nor on an old word');
});
test('a reminder that reached nobody is kept and shown, until it’s cleared', async () => {
  const x = await ready(); Object.assign(x.says, { phone: 410, laptop: 0 }); await x.say('Tablets'); await hush(() => x.w.pass(1000)); assert.deepEqual((await x.list()).missed, [], 'one of them may still get it'); await hush(() => x.w.pass(3 * HOUR));
  assert.deepEqual((await x.list()).missed.map(({ id: _, at: __, ...m }) => m), [{ title: 'Tablets', url: '/x', why: 'lost' }]); assert.doesNotMatch(JSON.stringify(await rows(x.w, 'SELECT * FROM missed')), /Tablets/); await x.seen(); assert.deepEqual((await x.list()).missed, []);
});
test('only what was shown is cleared: one that’s lost since is still to be seen', async () => {
  const x = await ready({ devices: ['phone'] }); x.says.phone = 410; await x.say('Later, and lost'); await x.say('One'); await hush(() => x.w.pass(1000)); const [one, other] = (await x.list()).missed; assert.ok(one && other && one.id !== other.id);
  await x.w.t.ok(x.w.tom, 'push.seen', { body: { ids: [one.id, other.id] } }); assert.equal((await x.list()).missed.length, 2, 'nor is anyone else’s'); await x.w.t.ok(x.w.ada, 'push.seen', { body: { ids: [one.id, 'x'] } }); assert.deepEqual((await x.list()).missed, [other]);
});
test('it’s kept once, whichever of them gives up last, and not at all if the last one takes it', async () => {
  const x = await ready(); Object.assign(x.says, { phone: 0, laptop: 0 }); await x.say('One'); await hush(() => x.w.pass(3 * HOUR)); assert.equal((await x.list()).missed.length, 1); await x.seen();
  // (both have been failing, so neither counts as one that may yet: but one does)
  await x.say('Two'); await hush(() => x.w.pass(1000)); delete x.says.laptop; await x.w.pass(3 * HOUR); assert.deepEqual([(await x.list()).missed, x.heard.map((h) => h.title)], [[], ['Two']]);
});
test('one that a device had isn’t said to be missed because its app was opened since', async () => {
  const x = await ready(); x.says.laptop = 0; await x.say('Tablets'); await hush(() => x.w.pass(1000)); assert.deepEqual(x.heard.map((h) => h.on), ['phone']); await x.w.t.ok({ ...x.w.ada, access: 'ses_phone' }, 'push.on', { body: { ...x.subs.phone!.sub, device: 'phone' } });
  await hush(() => x.w.pass(3 * HOUR)); assert.deepEqual([(await x.list()).missed, (await x.list()).devices.map((v) => `${v.name} ${v.state}`).sort()], [[], ['laptop failing', 'phone ok']]);
});
test('with every device gone, reminders are still looked for and kept, for a month', async () => {
  let next: string | null = new Date(Date.parse('2026-12-21T10:00:00Z')).toISOString(); const x = await ready({ devices: ['phone'] }); x.w.core['day.alerts'] = (c) => { const { to } = c.query as unknown as { to: string }, due = next && next <= to; const r = { alerts: due ? [{ id: 'itm_1', title: 'Tablets', url: '/items/itm_1', at: next! }] : [], next: due ? null : next }; if (due) next = null; return r; };
  x.says.phone = 410; await x.say('Hello'); await x.w.pass(1000); assert.deepEqual((await x.list()).devices.map((v) => v.state), ['lost']); await x.w.pass(7 * HOUR); assert.deepEqual((await x.list()).missed.map((m) => m.title), ['Tablets', 'Hello']);
});
test('someone who turned them off is left alone', async () => {
  const x = await ready({ devices: ['phone', 'laptop'] }); x.says.laptop = 410; await x.say('One'); await x.w.pass(1000); assert.equal((await x.list()).devices.length, 2);
  await x.w.t.ok(x.w.ada, 'push.off', { body: { endpoint: x.subs.phone!.sub.endpoint } }); assert.deepEqual((await x.list()).devices, [], 'the last one: nothing’s missing now'); await x.say('Two'); await x.w.pass(1000); assert.deepEqual((await x.list()).missed, []);
});
test('one that stopped can be taken off the list by itself, and so can another device', async () => {
  const x = await ready({ devices: ['phone', 'laptop', 'tablet'] }); x.says.laptop = 410; await x.say('One'); await x.w.pass(1000); const by = Object.fromEntries((await x.list()).devices.map((v) => [v.name, v.id])); await x.w.t.ok(x.w.ada, 'push.off', { body: { endpoint: by.laptop! } }); assert.deepEqual((await x.list()).devices.map((v) => v.name), ['phone', 'tablet']);
  await x.w.t.ok(x.w.tom, 'push.off', { body: { endpoint: by.tablet! } }); assert.equal((await x.list()).devices.length, 2, 'nobody else can'); await x.w.t.ok(x.w.ada, 'push.off', { body: { endpoint: by.tablet! } }); assert.deepEqual((await x.list()).devices.map((v) => v.name), ['phone']);
});
test('what’s missed is the last twenty, for a week', async () => {
  const x = await ready({ devices: ['phone'] }); x.says.phone = 410; for (let i = 1; i <= 23; i++) { await x.say(`Note ${i}`); await x.w.pass(MIN); } const { missed } = await x.list(); assert.equal(missed.length, 20); assert.equal(missed[0]!.title, 'Note 23'); await x.w.t.ok(sys(x.w.ada), 'live.sync'); await x.w.pass(9 * DAY); assert.deepEqual([(await x.list()).missed, await rows(x.w, 'SELECT id FROM missed')], [[], []]);
});
test('a test goes to each device now, says how it went with each, and isn’t kept', async () => {
  const x = await ready({ devices: ['phone', 'laptop', 'tablet', 'watch'] }); Object.assign(x.says, { laptop: 410, tablet: 403, watch: 503 }); const { devices } = await hush(() => x.w.t.ok(x.w.ada, 'push.test'));
  assert.deepEqual(Object.fromEntries(devices.map((v) => [v.name, v.went])), { phone: 'sent', laptop: 'gone', tablet: 'refused', watch: 'later' }); assert.deepEqual(x.heard.map((h) => h.title), ['It works']); assert.deepEqual((await x.list()).missed, []); assert.equal(x.w.queue.filter((q) => q.job.do === 'push').length, 0);
  assert.deepEqual((await x.w.t.ok(x.w.tom, 'push.test')).devices, [], 'and with none, there’s none');
});
test('no service holds one for longer than it’s worth: a day, or until it isn’t so', async () => { const x = await ready({ devices: ['phone'] }); await x.say('One'); await x.say('Rain', 'weather', 'rain', new Date(x.w.now() + 20 * MIN).toISOString()); await x.w.pass(100); assert.deepEqual(x.heard.map((h) => h.ttl), [86400, 1200]); });

/* ---- safety, by email ---- */
test('a safety note that no device took is emailed, to an address that’s theirs, ten a day at most', async () => {
  const x = await ready({ devices: ['phone'] }); await x.say('Signed in on a phone', 'account', 'access'); await x.w.pass(1000); assert.equal(x.letters.length, 0, 'not if one did'); x.says.phone = 410; await x.say('Signed in on a laptop', 'account', 'access'); await x.say('Tom chose you', 'account', 'trusted'); await x.say('Dinner is moved', 'space', 'item-1'); await x.w.pass(1000);
  assert.deepEqual(x.letters.map((l) => [l.to, l.kind, l.values]), [['ada@mail.example', 'security', { title: 'Signed in on a laptop', body: '', url: '/x' }], ['ada@mail.example', 'security', { title: 'Tom chose you', body: '', url: '/x' }]]); for (let i = 0; i < 20; i++) await x.say(`Again ${i}`, 'account', 'access'); await x.w.pass(1000); assert.equal(x.letters.length, 10); await x.say('Your account will be deleted on 4 January', 'account', 'leaving'); await x.w.pass(1000); assert.equal(x.letters.pop()?.kind, 'leaving', 'which is never one too many');
  await x.w.pass(DAY + MIN); await x.say('Tomorrow', 'account', 'access'); await x.w.pass(1000); assert.equal(x.letters.length, 11); x.how.reach = { ...x.how.reach, email: null }; await x.say('No address', 'account', 'access'); await x.w.pass(HOUR); assert.equal(x.letters.length, 11);
});
test('leaving always goes by email too, once; and to someone who has no devices at all', async () => {
  const x = await ready({ devices: ['phone'] }); await x.say('Your account will be deleted on 4 January', 'account', 'leaving'); await x.w.pass(HOUR); assert.deepEqual([x.heard.length, x.letters.map((l) => [l.kind, l.values])], [1, [['leaving', { title: 'Your account will be deleted on 4 January', body: '' }]]]);
  const y = await ready({ devices: [] }); await y.say('Your account will be deleted on 4 January', 'account', 'leaving'); await y.say('Signed in on a laptop', 'account', 'access'); await y.w.pass(HOUR); assert.deepEqual(y.letters.map((l) => l.kind).sort(), ['leaving', 'security']); assert.deepEqual((await y.list()).missed, []);
});
test('an email that couldn’t go is tried again, without telling the device again; one that never can isn’t', async () => {
  const x = await ready({ devices: ['phone'] }); x.how.post = new Refused('source_down'); await x.say('Your account goes', 'account', 'leaving'); await x.w.pass(1000); x.how.post = null; await x.w.pass(HOUR); assert.deepEqual([x.heard.length, x.letters.length], [1, 1]); x.how.post = new Refused('cannot'); await x.say('And another', 'account', 'leaving'); await x.w.pass(1000); x.how.post = null; await x.w.pass(HOUR); assert.equal(x.letters.length, 1);
});

test('one that never went is a trouble whoever runs it hears of, and one of their own about that isn’t another', async () => {
  const x = await ready({ devices: ['phone'] }); x.how.post = new Refused('source_down'); await x.say('Your account goes', 'account', 'leaving'); await x.w.pass(1000); assert.deepEqual(await rows(x.w, 'SELECT code FROM troubles'), [], 'not while it may still go'); await x.w.pass(DAY); assert.deepEqual(await rows(x.w, 'SELECT code, service, times FROM troubles'), [{ code: 'mail.letter', service: 'mail', times: 1 }]);
  await tell(x.w.env, x.w.deps, 'acc_tom', { title: 'Something is going wrong', url: '/x', tag: 'running' }, { kind: 'account' }); await x.w.pass(DAY); assert.deepEqual(await rows(x.w, 'SELECT times FROM troubles'), [{ times: 1 }]);
  // (an address that can't take any is theirs to put right, and nobody else's)
  x.how.post = new Refused('cannot'); await x.say('And another', 'account', 'leaving'); await x.w.pass(DAY); assert.deepEqual(await rows(x.w, 'SELECT times FROM troubles'), [{ times: 1 }]);
});

/* ---- given up on ---- */
const found = (title: string): Job => ({ do: 'found', account: 'acc_ada', items: [event('a', title)] });
test('work that fails every time is written down, locked, and can be tried again', async () => {
  const x = await ready(), { w } = x, apply = w.core['item.apply']!, tom = { ...w.tom, role: 'owner' as const }; w.core['item.apply'] = () => { throw new Refused('source_down'); }; await w.env.JOBS.send(found('Dinner with Maya')); await hush(() => w.pass(DAY)); const [r, ...more] = await rows(w, 'SELECT * FROM given_up'); assert.equal(more.length, 0); assert.doesNotMatch(JSON.stringify(r), /Dinner|Maya/);
  const { gave, troubles } = await w.t.ok(sys(w.tom), 'live.health'); assert.deepEqual(gave.map(({ what, why }) => [what, why]), [['Adding what was found in a message', 'What it needed wasn’t answering, each time it was tried.']]); assert.deepEqual(troubles.map((t) => [t.code, t.service, t.times]), [['live.found', 'live', 1]]); assert.doesNotMatch(JSON.stringify([gave, troubles]), /ada|dinner/i, 'and never whose');
  assert.equal((await w.t.call(w.ada, 'owner.retry', { params: { id: r!.id as string } })).ok, false, 'only the owner'); w.core['item.apply'] = apply; await w.t.ok(tom, 'owner.retry', { params: { id: r!.id as string } }); await w.pass(1000); assert.deepEqual([w.kept.size, await rows(w, 'SELECT id FROM given_up')], [1, []]); const again = await w.t.call(tom, 'owner.retry', { params: { id: r!.id as string } }); assert.ok(!again.ok && again.error.code === 'not_found');
  await gaveUp(w.env, w.deps, 'j2', found('x'), 'y'); await w.t.ok(tom, 'owner.drop', { params: { id: 'j2' } }); assert.deepEqual(await rows(w, 'SELECT id FROM given_up'), []);
});
test('one that can’t be written down goes on to the dead queue, where it’s found', async () => {
  const w = await world(), did: string[] = [], letter = { id: 'm1', body: found('x'), attempts: 8, ack: () => { did.push('kept'); }, retry: () => { did.push('again'); } }; w.core['item.apply'] = () => { throw new Refused('source_down'); };
  const down = { ...w.env, DB: { prepare: () => { throw new Error('D1_ERROR'); } } } as unknown as Env; await hush(() => work({ messages: [letter] }, down, w.deps)); assert.deepEqual(did, ['again']); await hush(() => buried({ messages: [letter] }, w.env, w.deps)); assert.deepEqual(did, ['again', 'kept']); assert.deepEqual((await rows(w, 'SELECT id FROM given_up')).map((r) => r.id), ['m1']); await hush(() => buried({ messages: [letter] }, w.env, w.deps)); assert.equal((await rows(w, 'SELECT id FROM given_up')).length, 1);
});

/* ---- what goes wrong, and who's told ---- */
async function run() { const x = await ready({ devices: ['phone'] }); await x.add('toms', x.w.tom, 'tom'); x.heard.length = 0; const wrong = (code = 'core.failing', now = false) => trouble(x.w.env, x.w.deps, 'Core isn’t answering.', 'core', code, now), state = async () => Object.fromEntries((await rows(x.w, 'SELECT code, state FROM troubles')).map((r) => [r.code, r.state])); return { ...x, wrong, state }; }
test('three in ten minutes is told once, to whoever runs it; and once more when it’s over', async () => {
  const x = await run(), { w } = x; await x.wrong(); await x.w.pass(6 * MIN); await x.wrong(); await w.pass(6 * MIN); await x.wrong(); await w.pass(1000); assert.deepEqual([await x.state(), x.heard], [{ 'core.failing': 'watching' }, []], 'one now and then is nothing'); await x.wrong(); await x.wrong(); await x.wrong(); await w.pass(1000);
  assert.deepEqual(x.heard.map((h) => [h.on, h.title]), [['toms', 'Something is going wrong']]); for (let i = 0; i < 5; i++) { await w.pass(30 * MIN); await x.wrong(); } await w.pass(1000); assert.equal(x.heard.length, 1); await w.pass(HOUR); const { troubles } = await w.t.ok(sys(w.tom), 'live.health'); await w.pass(1000); assert.equal(troubles[0]!.state, 'over'); assert.deepEqual(x.heard.map((h) => h.title), ['Something is going wrong', 'That has stopped going wrong']);
  await w.t.ok(sys(w.tom), 'live.health'); await w.pass(HOUR); assert.equal(x.heard.length, 2); await x.wrong('core.failing', true); await w.pass(1000); assert.equal(x.heard.length, 3, 'and if it starts again, that’s told');
});
test('more than five in an hour are one notice', async () => { const x = await run(); for (let i = 0; i < 9; i++) { await x.wrong(`c${i}`, true); await x.w.pass(1000); } assert.deepEqual(x.heard.map((h) => h.title), [...Array<string>(5).fill('Something is going wrong'), 'Several things are failing']); });
test('with no device of the owner’s that works, it’s emailed', async () => { const x = await run(); x.says.toms = 410; await x.wrong('a', true); await x.w.pass(1000); assert.deepEqual(x.letters.map((l) => [l.kind, l.values.body]), [['running', 'Core isn’t answering.']]); });
test('a check that failed says so, and never makes the next one fail', async () => {
  const x = await run(), { w } = x, check = (body: { ok: boolean; say?: string; version?: string }) => w.t.ok(sys(w.tom), 'check.note', { body }), health = () => w.t.ok(sys(w.tom), 'live.health'); await check({ ok: true, version: '2.1.1' }); await w.pass(1000); assert.equal(x.heard.length, 0); await check({ ok: false, say: 'The page didn’t open.' }); await w.pass(1000);
  assert.deepEqual(x.heard.map((h) => h.title), ['Something is going wrong']); const h = await health(); assert.equal(h.ok, true); assert.deepEqual(h.checks.map(({ at: _, ...c }) => c), [{ by: 'itself', ok: false, say: 'The page didn’t open.' }, { by: 'itself', ok: true, version: '2.1.1' }]); assert.deepEqual(h.troubles.map((t) => [t.code, t.what, t.state]), [['check.failed', 'The page didn’t open.', 'open']]); assert.ok(h.numbers.some((n) => n.label === 'Devices that are notified' && n.n === 2));
  await w.t.ok(sys(w.tom), 'trouble.note', { body: { what: 'x', service: 'mail', code: 'mail.failing' } }); assert.equal((await health()).troubles.length, 2); assert.equal((await w.t.call(w.tom, 'live.health')).ok, false, 'and it’s for InFlite itself to ask');
});
test('how many are still told by the older one of what lives here', async () => {
  const x = await ready(), put = (area: string, account: string, was: object, state = 'moved', step = 'done') => x.w.env.DB.prepare('INSERT INTO moves (account, area, part, state, step, was, started) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)').bind(account, area, `${area}1`, state, step, JSON.stringify(was)).run(), telling = async () => (await x.w.t.ok(sys(x.w.tom), 'live.health')).telling;
  await put('files', 'acc_ada', {}); await put('money', 'acc_ada', { hushed: true }); await put('chat', 'acc_ada', {}, 'moving'); assert.equal(await telling(), 0); await put('money', 'acc_tom', {}); await put('diary', 'acc_tom', {}, 'moved', 'hush'); assert.equal(await telling(), 2);
  // (of somebody with none of it there it has nothing to tell, so they never keep it going)
  await put('money', 'acc_leo', { bare: true }, 'moved', 'hush'); await put('chat', 'acc_leo', { bare: true }, 'moved', 'hush'); await put('fitness', 'acc_leo', { bare: true }); assert.equal(await telling(), 2); await put('fitness', 'acc_ada', { bare: false }); assert.equal(await telling(), 3);
});

/* ---- leaving, and staying after all ---- */
test('while they’re leaving nothing is moved and nothing is forgotten; and if they stay, it’s finished', async () => {
  for (const stop of [4, 14, 30, 50, 70]) {
    const x = await moving(), { w } = x; x.stopAt(stop); await x.visit().catch(() => {}); await x.pass(1000); w.object('acc_ada').wake(); const them = w.actors.acc_ada!, was = await rows(w, 'SELECT area, part, state, step FROM moves ORDER BY part'); w.actors.acc_ada = null; w.identity['me.get'] = () => { throw new Refused('not_found'); };
    await hush(() => x.pass(3 * DAY)); assert.deepEqual(await rows(w, 'SELECT area, part, state, step FROM moves ORDER BY part'), was, `stopped at ${stop}`); w.actors.acc_ada = them; await x.visit(); await x.pass(HOUR); assert.ok(Object.values(await x.states()).every((s) => s === 'moved'), `stopped at ${stop}: ${JSON.stringify(await x.states())}`);
  }
});
test('whatever a part was at, it’s gone on with when they’re back, and what’s finished is left', async () => {
  const x = await moving(), clock = () => (x.w.object('acc_ada').me as unknown as { due(n: string): number | undefined }).due('move:diary'), at = async (state: string, step: string) => { await x.w.env.DB.prepare("DELETE FROM moves").run(); await x.w.env.DB.prepare("INSERT INTO moves (account, area, part, state, step, started) VALUES ('acc_ada', 'diary', 'gen1-notes', ?1, ?2, 1)").bind(state, step).run(); (x.w.object('acc_ada').me as unknown as { timer(n: string, at: null): void }).timer('move:diary', null); await x.visit(); return clock() !== undefined; };
  x.w.env.MOVES = 'diary:ask'; for (const [state, step, on] of [['moving', 'read', true], ['waiting', 'send', true], ['returning', 'back', true], ['moved', 'after', true], ['moved', 'done', false], ['back', 'done', false]] as const) assert.equal(await at(state, step), on, `${state} ${step}`);
});

/* ---- leaving, with things that are told of here and not there any more ---- */
/** A diary that lives here, its reminders quiet there, and what the front door says as someone asks to go: this sign-in stays, and nobody can be asked for. */
const settledIn = async () => { const x = await moving(); await x.visit(); await x.pass(2000); const them = x.w.actors.acc_ada!, on = () => (['call', 'bins', 'past'] as const).map((r) => !!x.old.get('gen1-reminders', r)!.on); assert.deepEqual(on(), [false, false, false]); return { ...x, them, on, sys: { ...them, via: 'system' as const }, async leaves() { x.w.actors.acc_ada = null; await x.w.t.ok({ ...them, via: 'system' }, 'live.end', { body: { keep: them.access } }); }, async stays() { x.w.actors.acc_ada = them; await x.visit(); } }; };
test('someone who asks to leave is reminded by the older InFlite again; and if they stay, by this one alone', async () => {
  const x = await settledIn(); await x.leaves(); await x.pass(1000); assert.deepEqual(x.on(), [true, true, false], 'all but one that would ring there and then'); assert.deepEqual((await rows(x.w, 'SELECT DISTINCT state, step FROM moves')), [{ state: 'moved', step: 'done' }], 'and it all still lives here');
  await x.pass(2 * DAY - HOUR); assert.deepEqual(x.on(), [true, true, false]); await x.stays(); await x.pass(MIN); assert.deepEqual(x.on(), [false, false, false]); assert.deepEqual(x.said, []);
});
test('stopped anywhere, by whatever it is, they’re ringing in the end; and kept at any point, they’re quiet', async () => {
  for (let n = 1; n <= 12; n++) { const x = await settledIn(); x.stopAt(n); await x.leaves().catch(() => x.leaves()); await x.pass(1000); x.w.object('acc_ada').wake(); await x.pass(10 * MIN); assert.deepEqual(x.on(), [true, true, false], `stopped at ${n}`); }
  for (let n = 1; n <= 12; n++) { const x = await settledIn(); x.stopAt(n); await x.leaves().catch(() => {}); await x.pass(0); await x.stays(); await x.pass(20 * MIN); assert.deepEqual(x.on(), [false, false, false], `stayed at ${n}`); }
  const x = await settledIn(); let no = 3; x.old.before = (what) => { if (what === 'speak' && no-- > 0) throw new TryLater(60); }; await x.leaves(); await x.pass(1000); assert.notDeepEqual(x.on(), [true, true, false]); await x.pass(10 * MIN); assert.deepEqual(x.on(), [true, true, false], 'and when it asks for a minute');
});
test('someone said to be here just before they went, and heard of only then, isn’t back: nothing goes quiet again, whichever comes when', async () => {
  const x = await settledIn(); await x.leaves(); await x.w.t.ok(x.sys, 'live.sync'); await x.pass(1000); assert.deepEqual(x.on(), [true, true, false]); await x.w.t.ok(x.sys, 'live.sync'); await x.pass(DAY / 2); assert.deepEqual([x.on()[1], !!x.old.get('gen1-reminders', 'call')!.on], [true, true]);
  // (one there that has just been turned on, so the hourly reading is making it quiet as they go)
  const y = await settledIn(); y.old.edit('gen1-reminders', 'bins', { on: true }); await y.w.t.ok(y.sys, 'connections.list'); const reading = y.pass(HOUR + 10 * MIN); await new Promise((f) => setTimeout(f, 5)); await y.leaves(); await reading; await y.pass(10 * MIN); assert.deepEqual(y.on(), [true, true, false]);
  for (let n = 0; n < 3; n++) { const z = await settledIn(); let asked = 0, went: Promise<unknown> | undefined; z.old.before = () => { if (asked++ === n) went = z.visit(); }; await z.w.t.ok(z.sys, 'live.remove'); await went; assert.ok(asked > n); z.old.before = undefined; assert.deepEqual(z.on(), [true, true, false], `a visit as it’s being removed, at ${n}`); }
});
test('signing out their other devices isn’t leaving', async () => {
  const x = await settledIn(), n = x.old.asks.length; await x.w.t.ok(x.sys, 'live.end', { body: { keep: x.them.access } }); await x.pass(1000); assert.deepEqual(x.on(), [false, false, false]); assert.equal(x.old.asks.length, n);
});
test('deleted at once: what’s quiet there rings again first, and its not answering puts that off once', async () => {
  const x = await settledIn(); await x.w.t.ok(x.sys, 'live.remove'); assert.deepEqual(x.on(), [true, true, false]); assert.deepEqual(await rows(x.w, 'SELECT * FROM moves'), []);
  const y = await settledIn(); y.old.before = (what) => { if (what === 'speak' || what === 'there') throw new TryLater(300); }; const r = await y.w.t.call(y.sys, 'live.remove'); assert.ok(!r.ok && /Nothing has been deleted\. Try again/.test(r.error.message)); assert.equal((await rows(y.w, 'SELECT * FROM moves')).length, 4, 'and nothing has'); await y.visit();
  await hush(async () => { await y.w.t.ok(y.sys, 'live.remove'); }); assert.deepEqual(await rows(y.w, 'SELECT * FROM moves'), []);
});
test('someone with nothing quiet there leaves without it being asked', async () => {
  const w = await world({}); w.env.GEN1 = { fetch: async () => { throw new Error('asked'); } } as never; await w.t.ok({ ...sys(w.ada), gen1: { id: 'g1', cookie: 'c' } }, 'live.remove'); assert.deepEqual(await rows(w, 'SELECT * FROM moves'), []);
});
