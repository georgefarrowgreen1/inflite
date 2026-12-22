// What 2.1 stands on in live, before any of it is built: nothing moves by itself, notices all have a kind, work that was
// given up on is kept, and what's moving outlasts whoever it's for being away.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { reveal } from '@inflite/server';
import { allows, mayMove } from '../src/moving.ts'; import { buried, gaveUp } from '../src/running.ts'; import { judge } from '../src/notices.ts'; import type { Env, Job } from '../src/types.ts'; import { event, world } from './stand.ts';
const HOUR = 36e5, DAY = 24 * HOUR, src = new URL('../src/', import.meta.url);
type World = Awaited<ReturnType<typeof world>>; const rows = async (w: World, sql: string) => (await w.env.DB.prepare(sql).all<Record<string, unknown>>()).results;
/** The clock inside someone's object, which nothing outside is given. */
const clock = (w: World, who = 'acc_ada') => w.object(who).me as unknown as { timer(n: string, at: number | null): void; due(n: string): number | undefined; plan(): Promise<void> };
const sys = (w: World, who = w.ada) => ({ ...who, via: 'system' as const });

test('the switch says who an area may move for, and says nobody unless it’s spelt right', () => {
  const on = { MOVES: 'diary:owner, files:ask,weather:all,money:everyone,photo' }; assert.deepEqual((['diary', 'files', 'weather', 'money', 'photo', 'mail'] as const).map((a) => allows(on, a)), ['owner', 'ask', 'all', null, null, null]);
  for (const MOVES of [undefined, '']) assert.equal(allows({ MOVES }, 'diary'), null); assert.equal(mayMove(on, 'diary', { role: 'member' }), false); assert.equal(mayMove(on, 'diary', { role: 'owner' }), true); assert.equal(mayMove(on, 'files', { role: 'member' }), true); assert.equal(mayMove(on, 'mail', { role: 'owner' }), false);
});
test('with nothing switched on, someone from the first generation is as they were: nothing moves, and nothing is asked of it', async () => {
  const w = await world(); w.actors.acc_ada = { ...w.ada, gen1: { id: 'g1', cookie: 'c' } }; await w.t.ok({ ...w.actors.acc_ada!, via: 'system' }, 'live.sync'); await w.pass(2 * DAY);
  assert.deepEqual(await rows(w, 'SELECT * FROM moves'), []); assert.equal((await w.state('gen1-notes')).state, 'on'); for (const n of ['move:diary', 'held', 'weather', 'carry']) assert.equal(clock(w).due(n), undefined, n);
  const r = await w.t.call(w.ada, 'moves.list'); assert.ok(!r.ok && r.error.code === 'cannot' && /can’t do that yet/.test(r.error.message));
});
test('a timer this version knows nothing of is let go of, not rung for ever', async () => {
  const w = await world(); await w.cloud(); const t = clock(w); for (const n of ['tides', 'move:tides']) t.timer(n, w.now()); await t.plan(); await w.pass(HOUR); assert.deepEqual([t.due('tides'), t.due('move:tides')], [undefined, undefined]);
});
test('while there’s nobody to do things as, what’s moving waits for them and the rest stops', async () => {
  const w = await world(); await w.cloud(); await w.pass(1000); const t = clock(w); for (const n of ['move:diary', 'carry']) t.timer(n, w.now() + 30 * DAY); w.actors.acc_ada = null; await w.pass(2 * DAY);
  assert.equal(t.due('move:diary') !== undefined && t.due('carry') !== undefined, true); assert.deepEqual(['sync:cloud', 'rules', 'alerts'].map((n) => t.due(n)), [undefined, undefined, undefined]);
});
test('an account deleted in the first generation: its connections end, and what they gave stays', async () => {
  const w = await world(), gen1 = { id: 'g1', cookie: 'c' }; w.actors.acc_ada = { ...w.ada, gen1 }; w.does.pull = async () => ({ items: [event('a')], cursor: '1' }); await w.cloud(); await w.t.ok({ ...w.actors.acc_ada!, via: 'system' }, 'live.sync'); await w.pass(1000); assert.equal((await w.state('gen1-notes')).state, 'on');
  w.actors.acc_ada = { ...w.ada, gen1gone: true }; await w.t.ok({ ...w.actors.acc_ada!, via: 'system' }, 'live.sync'); await w.pass(HOUR);
  assert.deepEqual(await rows(w, "SELECT state FROM connections WHERE id = 'gen1-notes'"), [{ state: 'off' }]); assert.equal((await w.state('cloud')).state, 'on', 'and no other is touched'); const ends = w.asked('source.end').map((c) => c.body); assert.deepEqual(ends, [{ connector: 'gen1-notes', keep: true }]);
});
test('deleted there while it’s being read: the end of the reading, which would take away what it didn’t mention, never comes', async () => {
  const w = await world(), gen1 = { id: 'g1', cookie: 'c' }; w.actors.acc_ada = { ...w.ada, gen1 }; let page = 0, gone = false; const note = (ref: string) => ({ type: 'document' as const, ref, title: ref, data: { kind: 'note' as const, body: 'x' } });
  w.does.pull = async () => { if (!gone) return { items: [note('a'), note('b')], cursor: null, whole: true }; w.actors.acc_ada = { ...w.ada, gen1gone: true }; page++; return { items: [], cursor: null, whole: true }; };
  await w.t.ok({ ...w.actors.acc_ada!, via: 'system' }, 'live.sync'); await w.pass(1000); assert.equal(w.kept.size, 2); gone = true; await w.pass(DAY); assert.equal(page, 1); assert.deepEqual([...w.kept.keys()], ['a', 'b']);
});
test('every notice has a kind by the time it’s sent, and the device isn’t told it', async () => {
  const w = await world(), said: Job[] = [], real = w.env.JOBS.sendBatch.bind(w.env.JOBS); w.env.JOBS.sendBatch = (async (all: { body: Job }[]) => { said.push(...all.map((m) => m.body)); return real(all as never); }) as never;
  await w.t.ok(sys(w), 'live.tell', { body: { touched: [], tell: [{ account: 'acc_ada', title: 'A', url: '/' }, { account: 'acc_ada', title: 'B', url: '/', kind: 'space', urgent: true }] } });
  assert.deepEqual(said.flatMap((j) => j.do === 'push' ? [[j.note.title, j.note.kind, j.note.urgent]] : []), [['A', 'account', undefined], ['B', 'space', true]]);
  assert.equal(judge({ kind: 'mail' }, { zone: 'UTC', quiet: '22:00-07:00', off: ['mail'], ride: 'all', riding: null }, w.now()), 'go', 'nothing is held back until that’s built');
});
test('a device that stopped by itself still counts as wanting to be told, for a month', async () => {
  const w = await world(); await w.env.DB.prepare("INSERT INTO lost (account, hash, name, at) VALUES ('acc_ada', 'h', 'Phone', ?1)").bind(w.now() - 29 * DAY).run(); const wants = () => clock(w).due('alerts') !== undefined;
  await w.t.ok(w.ada, 'push.off', { body: { endpoint: 'https://fcm.googleapis.com/x' } }); assert.equal(wants(), true); await w.t.ok(sys(w), 'live.sync'); await w.pass(3 * DAY); assert.equal(wants(), false, 'and then no longer, without being asked');
});

/* ---- given up on ---- */
const letters = (...jobs: [string, Job][]) => { const did: string[] = []; return { did, messages: jobs.map(([id, body]) => ({ id, body, ack: () => { did.push(`${id} kept`); }, retry: () => { did.push(`${id} again`); } })) }; };
test('what reaches the queue nothing comes back from is written down, locked, and once', async () => {
  const w = await world(), found: Job = { do: 'found', account: 'acc_ada', items: [event('a', 'Dinner with Maya')] }, push: Job = { do: 'push', account: 'acc_ada', note: { title: 'Hi', url: '/', kind: 'mail' }, at: 1 }, b = letters(['m1', found], ['m2', push], ['m1', found]);
  await buried(b, w.env, w.deps); assert.deepEqual(b.did, ['m1 kept', 'm2 kept', 'm1 kept']); const [r, ...more] = await rows(w, 'SELECT * FROM given_up'); assert.equal(more.length, 0, 'and never a notification: by now it’s no use');
  assert.deepEqual([r!.id, r!.account, r!.at], ['m1', 'acc_ada', w.now()]); assert.doesNotMatch(JSON.stringify(r), /Dinner|Maya/); assert.deepEqual(JSON.parse(await reveal(w.env.KEEP_KEY, 'job', 'm1', r!.job as string)), found, 'as it was, to try again');
});
test('one that can’t be written down stays on the queue, and its neighbours don’t', async () => {
  const w = await world(), db = w.env.DB, log = console.error; let turn = 0; const env = { ...w.env, DB: Object.assign(Object.create(db) as D1Database, { prepare: (s: string) => { if (turn++ === 0) throw new Error('D1_ERROR'); return db.prepare(s); } }) } as Env, b = letters(['m1', { do: 'hooks', account: 'acc_ada', touched: [] } as unknown as Job], ['m2', { do: 'hooks', account: 'acc_ada', touched: [] } as unknown as Job]);
  console.error = () => {}; try { await buried(b, env, w.deps); } finally { console.error = log; } assert.deepEqual(b.did, ['m1 again', 'm2 kept']);
});
test('it goes after thirty days, and with the account it was for', async () => {
  const w = await world(), job = { do: 'hooks', account: 'acc_ada', touched: [] } as unknown as Job; await gaveUp(w.env, w.deps, 'old', job, 'x'); await w.t.ok(sys(w), 'live.sync'); await w.pass(29 * DAY); await gaveUp(w.env, w.deps, 'new', job, 'x'); await w.pass(3 * DAY); assert.deepEqual((await rows(w, 'SELECT id FROM given_up')).map((r) => r.id), ['new']);
  await w.env.DB.prepare("INSERT INTO moves (account, area, part, state, started) VALUES ('acc_ada', 'diary', 'gen1-notes', 'moved', 1), ('acc_tom', 'diary', 'gen1-notes', 'moved', 1)").run(); assert.match(JSON.stringify(await w.t.ok(sys(w), 'live.export')), /gen1-notes/);
  await w.t.ok(sys(w), 'live.remove'); assert.deepEqual(await rows(w, 'SELECT id FROM given_up'), []); assert.deepEqual((await rows(w, 'SELECT account FROM moves')).map((r) => r.account), ['acc_tom']);
});
test('only one file sends to a device, and only jobs.ts and notices.ts may ask it to', () => {
  const by = readdirSync(src).filter((f) => f.endsWith('.ts') && /import \{[^}]*\bnotify\b[^}]*\} from '\.\/push\.ts'/.test(readFileSync(new URL(f, src), 'utf8'))); assert.deepEqual(by.filter((f) => f !== 'jobs.ts' && f !== 'notices.ts'), []);
});
