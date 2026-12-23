// What 2.3's mail stands on in live, before the rest is built: a mailbox kept in step both ways, one of the first
// generation's apps read no more and then read again, a mailbox's move from here, and jobs nobody can do yet.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Refused, SignedOut, TryLater, connector, fields, type AnswerOf, type Mark } from '@inflite/contract';
import { movers, type Hands, type MoveRow } from '../src/moving.ts'; import { inside } from '../src/types.ts'; import { world, type Answers } from './stand.ts';
const HOUR = 36e5, DAY = 24 * HOUR, quiet = async <T>(f: () => Promise<T>) => { const was = console.error; console.error = () => {}; try { return await f(); } finally { console.error = was; } };
type World = Awaited<ReturnType<typeof world>>; type Told = { done: { uid: string; n: number; now?: string }[]; failed?: string };
const rows = async (w: World, sql: string) => (await w.env.DB.prepare(sql).all<Record<string, unknown>>()).results;
const clock = (w: World) => w.object('acc_ada').me as unknown as { due(n: string): number | undefined };

/** A mailbox that can be told things, and mail's list of what to tell it. */
async function mirrored(o: { mirror?: boolean; mail?: Answers } = {}) {
  const wants: (Mark & { n: number })[] = [], told: Told[] = [], calls: Mark[][] = [], at = { mirror: o.mirror ?? true };
  const w = await world({ mail: { 'mail.marks': (c) => ({ mirror: at.mirror, marks: wants.slice(0, (c.query as unknown as { limit: number }).limit) }), 'mail.marked': (c) => { const b = c.body as unknown as Told; told.push(b); for (const d of b.done) { const i = wants.findIndex((x) => x.uid === d.uid && x.n === d.n); if (i >= 0) wants.splice(i, 1); } return { ok: true }; }, 'mail.seen': () => ({ ok: true }), ...o.mail } });
  const does: { mark: (c: Mark[]) => Promise<{ uid: string; now?: string }[]> } = { mark: async (c) => c.map((x) => ({ uid: x.uid })) };
  w.deps.connectors.push(connector({ id: 'step', name: 'Post', kind: 'mail', gives: 'Mail', hosts: [], reads: ['message'], signIn: fields({ id: 'email', label: 'Address', type: 'email' }), who: async (x) => x.api.fields.email!, pull: (x) => w.does.pull(x), mark: async ({ changes }) => { calls.push(changes); return { done: await does.mark(changes) }; } }));
  await w.t.ok(w.ada, 'connections.start', { params: { id: 'step' }, body: { fields: { email: 'ada@post.example' } } }); await w.pass(1000);
  return { w, wants, told, calls, at, does, go: () => w.env.JOBS.send({ do: 'mark', account: 'acc_ada', mailbox: 'step' }) };
}

test('what’s read here is read there: each wish once, by its number, with its new id', async () => {
  const m = await mirrored(); assert.equal((m.w.asked('mail.box')[0]!.body as unknown as { marks?: boolean }).marks, true, 'mail hears that it can be kept in step');
  for (let i = 0; i < 130; i++) m.wants.push({ uid: `u${i}`, seen: true, n: i + 1 }); m.does.mark = async (c) => c.map((x) => ({ uid: x.uid, ...(x.uid === 'u3' ? { now: 'z3' } : {}) })); await m.go(); await m.w.pass(1000);
  assert.deepEqual([m.calls.map((c) => c.length), m.wants.length], [[100, 30], 0]); assert.deepEqual(m.calls[0]![0], { uid: 'u0', seen: true }, 'nothing but what to do'); assert.deepEqual(m.told[0]!.done[3], { uid: 'u3', n: 4, now: 'z3' });
});
test('one it didn’t do is asked again, and what it won’t do is said, not asked for ever', async () => {
  const m = await mirrored(); m.wants.push({ uid: 'a', seen: true, n: 1 }, { uid: 'b', box: 'archive', n: 1 }); let shy = true; m.does.mark = async (c) => c.filter((x) => !(shy && x.uid === 'b')).map((x) => ({ uid: x.uid }));
  await m.go(); await m.w.pass(1000); assert.deepEqual(m.wants.map((x) => x.uid), ['b']); shy = false; await m.w.pass(HOUR); assert.equal(m.wants.length, 0);
  m.wants.push({ uid: 'c', box: 'archive', n: 1 }); m.does.mark = async () => { throw new Refused('cannot', 'Post has no Archive folder, so only reading is kept in step.'); }; m.calls.length = 0; await m.go(); await m.w.pass(DAY); assert.deepEqual([m.calls.length, m.told.at(-1)], [1, { done: [], failed: 'Post has no Archive folder, so only reading is kept in step.' }]);
});
test('a mailbox that isn’t answering is tried for a while, then mail is told, and the wish stays', async () => {
  const m = await mirrored(); m.wants.push({ uid: 'a', seen: true, n: 1 }); m.does.mark = async () => { throw new TryLater(60); }; await m.go(); await m.w.pass(DAY); assert.deepEqual([m.told.length, m.told[0]!.failed, m.wants.length, m.w.queue.length], [1, 'Post isn’t answering.', 1, 0]); assert.equal(m.calls.length, 8);
});
test('nothing is told to one that’s paused, signed out, gone, or that they never asked to be kept in step', async () => {
  const m = await mirrored(); m.wants.push({ uid: 'a', seen: true, n: 1 }); m.at.mirror = false; await m.go(); await m.w.pass(1000); assert.equal(m.calls.length, 0); m.at.mirror = true;
  await m.w.t.ok(m.w.ada, 'connections.set', { params: { id: 'step' }, body: { paused: true } }); await m.go(); await m.w.pass(1000); assert.equal(m.calls.length, 0); await m.w.t.ok(m.w.ada, 'connections.set', { params: { id: 'step' }, body: { paused: false } });
  m.does.mark = async () => { throw new SignedOut(); }; await m.go(); await m.w.pass(1000); assert.equal((await m.w.state('step')).state, 'signed-out'); await m.go(); await m.w.pass(1000); assert.equal(m.calls.length, 1); await m.w.env.JOBS.send({ do: 'mark', account: 'acc_ada', mailbox: 'nowhere' }); await m.w.pass(1000);
});
test('what’s read there is read here, in lots mail will take, and only when it’s wanted', async () => {
  const m = await mirrored(), all = Array.from({ length: 600 }, (_, i): Mark => ({ uid: `u${i}`, seen: true })), saw: boolean[] = []; m.w.does.pull = async ({ api, since }) => { saw.push(api.mirror); await api.seen(all); return { items: [], cursor: since }; };
  await m.w.pass(HOUR); assert.ok(saw.length && saw.every(Boolean)); assert.deepEqual(m.w.asked('mail.seen').slice(0, 2).map((c) => (c.body as unknown as { changes: Mark[] }).changes.length), [500, 100]);
  m.at.mirror = false; const n = m.w.asked('mail.seen').length; saw.length = 0; await m.w.pass(HOUR); assert.deepEqual([saw.every((x) => !x), m.w.asked('mail.seen').length], [true, n]);
});
test('one connected before there was any of this is said to be able to, once, and mail being down never loses its place', async () => {
  const m = await mirrored({ mirror: false }), memo = m.w.object('acc_ada').me as unknown as { forget(k: string): void }; memo.forget('marks:step'); const n = m.w.asked('mail.box').length; await m.w.pass(3 * HOUR); assert.deepEqual(m.w.asked('mail.box').slice(n).map((c) => c.body), [{ address: 'ada@post.example', state: 'on', marks: true }]);
  let pulls = 0; m.w.does.pull = async () => { pulls++; return { items: [], cursor: '1' }; }; m.w.mail['mail.marks'] = () => { throw new Error('down'); }; await quiet(() => m.w.pass(HOUR)); assert.equal(pulls, 0);
  m.w.mail['mail.marks'] = () => { throw new Refused('cannot'); }; await m.w.pass(DAY); assert.ok(pulls > 0, 'a mail that can’t yet is only one that isn’t kept in step');
});

/* ---- one source giving what another gave ---- */
const gen1 = { id: 'g1', cookie: 'c' };
async function notes() { const w = await world(); w.actors.acc_ada = { ...w.ada, gen1 }; w.does.pull = async () => ({ items: [{ type: 'document' as const, ref: 'a', title: 'Paint colours', data: { kind: 'note', body: 'Blue' } }], cursor: '7' }); const look = () => w.t.ok({ ...w.actors.acc_ada!, via: 'system' }, 'live.sync'); await look(); await w.pass(1000); return { w, look, op: (op: 'quiet' | 'wake', id = 'gen1-notes') => inside(w.env, 'acc_ada', op, id) }; }
test('one of the first generation’s apps is read no more, with everything it gave left alone, and coming back doesn’t start it', async () => {
  const { w, look, op } = await notes(); assert.equal((await w.state('gen1-notes')).state, 'on'); await op('quiet'); await op('quiet'); await look(); await w.pass(DAY);
  assert.equal((await rows(w, "SELECT state FROM connections WHERE id = 'gen1-notes'"))[0]!.state, 'off'); assert.deepEqual([w.asked('source.end').length, w.kept.size, clock(w).due('sync:gen1-notes')], [0, 1, undefined]);
  await op('wake'); await op('wake'); await w.pass(1000); assert.deepEqual(await rows(w, "SELECT state, paused, cursor FROM connections WHERE id = 'gen1-notes'"), [{ state: 'on', paused: 0, cursor: '7' }], 'and read again from the start');
});
test('only what was stopped is started again: one they’d disconnected stays so, and one they’d paused comes back paused', async () => {
  const a = await notes(); await a.w.t.ok(a.w.actors.acc_ada!, 'connections.end', { params: { id: 'gen1-notes' }, query: {} }); await a.op('quiet'); await a.op('wake'); assert.equal((await rows(a.w, "SELECT state FROM connections WHERE id = 'gen1-notes'"))[0]!.state, 'off');
  const b = await notes(); await b.w.t.ok(b.w.actors.acc_ada!, 'connections.set', { params: { id: 'gen1-notes' }, body: { paused: true } }); await b.op('quiet'); await b.op('wake'); await b.w.pass(HOUR); assert.deepEqual(await rows(b.w, "SELECT state, paused FROM connections WHERE id = 'gen1-notes'"), [{ state: 'on', paused: 1 }]); assert.equal(clock(b.w).due('sync:gen1-notes'), undefined);
  const d = await notes(), at = { params: { id: 'gen1-notes' } }; await d.op('quiet'); await d.w.t.ok(d.w.actors.acc_ada!, 'connections.start', { ...at, body: { fields: {} } }); await d.w.t.ok(d.w.actors.acc_ada!, 'connections.end', { ...at, query: {} }); await d.op('wake'); assert.equal((await rows(d.w, "SELECT state FROM connections WHERE id = 'gen1-notes'"))[0]!.state, 'off', 'connected again by hand, and then disconnected');
  const c = await world(); await assert.rejects(inside(c.env, 'acc_ada', 'quiet', 'cloud'), (e: Refused) => e.code === 'cannot'); await inside(c.env, 'acc_ada', 'quiet', 'gen1-notes'); assert.equal((await rows(c, 'SELECT state FROM connections'))[0]!.state, 'off', 'never read at all: it isn’t started later');
});
test('one that hadn’t been read yet when it was stopped is read once they’ve gone back', async () => {
  const w = await world(); w.actors.acc_ada = { ...w.ada, gen1 }; const op = (o: 'quiet' | 'wake') => inside(w.env, 'acc_ada', o, 'gen1-notes'), look = async () => { await w.t.ok({ ...w.actors.acc_ada!, via: 'system' }, 'live.sync'); await w.pass(HOUR); return (await rows(w, "SELECT state FROM connections WHERE id = 'gen1-notes'"))[0]?.state; };
  await op('quiet'); await op('quiet'); assert.equal(await look(), 'off'); await op('wake'); await op('wake'); assert.equal(await look(), 'on');
});

/* ---- the move, as the machine sees it ---- */
type Crossing = AnswerOf<'mail.crossing'>;
const crossing = (o: Partial<Crossing> = {}): Crossing => ({ state: 'none', counts: [{ what: 'Conversations', there: 9, here: 9 }], same: true, stuck: [], problem: null, waiting: 0, switched: null, direct: null, old: null, told: false, loud: 0, looked: null, left: [], ...o } as Crossing);
const row = (state: MoveRow['state'], step: string, asked?: object): MoveRow => ({ account: 'acc_ada', area: 'mail', part: 'mail', state, step, there: null, here: null, late: 0, held: 0, left: 0, note: null, was: JSON.stringify(asked ? { asked } : {}), started: 0, done: null });
test('a mailbox’s move asks mail for one step at a time, and only says it may when the switch does', async () => {
  let now = crossing({ state: 'copying', waiting: 40 }); const w = await world({ mail: { 'mail.cross': () => now } }), mail = movers.mail!, owner = { ...w.ada, role: 'owner' as const }, asked = () => w.asked('mail.cross').map((c) => { const b = c.body as unknown as { do: string; may: boolean }; return `${b.do}${b.may ? '' : ' (not now)'}`; });
  const go = (r: MoveRow, MOVES = 'mail:owner', who = owner) => mail.go({ env: { ...w.env, MOVES }, d: w.deps, account: 'acc_ada' } as Hands, who, r), back = (step: string) => mail.back({ env: { ...w.env, MOVES: '' }, d: w.deps, account: 'acc_ada' } as Hands, owner, row('returning', step));
  assert.deepEqual(await go(row('moving', 'send', {})), { state: 'moving', step: 'carry', there: 9, here: 9, left: 40, note: null, needs: null, again: 60 });
  await go(row('moving', 'carry')); await go(row('moving', 'carry'), ''); await go(row('moving', 'carry'), 'mail:owner', w.ada as never); assert.deepEqual(asked(), ['copy', 'carry', 'carry (not now)', 'carry (not now)']);
  const saw = async (o: Partial<Crossing>) => { now = crossing(o); const r = await go(row('moving', 'switching')); return [r.state, r.step, r.again, r.needs]; };
  assert.deepEqual(await saw({}), ['waiting', 'send', null, null]); assert.deepEqual(await saw({ state: 'copied' }), ['waiting', 'ready', null, 'switch']); assert.deepEqual(await saw({ state: 'switching' }), ['moving', 'switching', 60, null]);
  assert.deepEqual(await saw({ state: 'copied', same: false, waiting: 1 }), ['moving', 'carry', 600, null], 'there’s more to try, so it’s tried'); assert.deepEqual(await saw({ state: 'copied', same: false }), ['stuck', 'carry', null, null]);
  assert.deepEqual(await saw({ state: 'on' }), ['moved', 'rule', 3600, 'rule']); const direct = '2026-12-21T09:00:00.000Z'; assert.deepEqual(await saw({ state: 'on', direct, loud: 1 }), ['moved', 'quiet', 3600, 'quiet']); assert.deepEqual(await saw({ state: 'on', direct }), ['moved', 'telling', 3600, null]); assert.deepEqual(await saw({ state: 'on', direct, told: true }), ['moved', 'hush', null, 'notify'], 'the older one’s notices go on until something here can tell them'); assert.deepEqual((({ state, step, again, needs }) => [state, step, again, needs])(await go({ ...row('moved', 'hush'), was: JSON.stringify({ hushed: true }) })), ['moved', 'done', null, null], 'nothing more is asked');
  now = crossing({ state: 'copied', same: false, stuck: [{ what: 'A photo', why: 'its copy isn’t the same' }] }); assert.equal((await go(row('moving', 'carry'))).note, 'A photo: its copy isn’t the same'); now = crossing({ state: 'copied', problem: 'One message is still being sent.' }); assert.equal((await go(row('moving', 'carry'))).note, 'One message is still being sent.');
  now = crossing({ state: 'going back', waiting: 3 }); assert.deepEqual([(await back('back')).state, (await back('returning')).again, asked().slice(-2)], ['returning', 60, ['back (not now)', 'look (not now)']]); now = crossing({ state: 'back' }); assert.deepEqual([(await back('returning')).state, (await back('returning')).step], ['back', 'back']);
});
test('what they press reaches mail once, wherever it had got to', async () => {
  // (as 2.1's machine writes it: beginning again leaves the step of one that was waiting, and starts any other at `send`; what was pressed is in `was`. One that has moved is only given the step)
  const w = await world({ mail: { 'mail.cross': () => crossing({ state: 'copying' }) } }), h = { env: { ...w.env, MOVES: 'mail:owner' }, d: w.deps, account: 'acc_ada' } as Hands, one = async (r: MoveRow) => { const n = w.asked('mail.cross').length, went = await movers.mail!.go(h, { ...w.ada, role: 'owner' }, r); return [...w.asked('mail.cross').slice(n).map((c) => (c.body as unknown as { do: string }).do), went.was]; }, forgot = { asked: { step: null } };
  assert.deepEqual(await one(row('moving', 'send', { step: 'copy' })), ['copy', forgot]); assert.deepEqual(await one(row('moving', 'ready', { step: 'switch' })), ['switch', forgot]); assert.deepEqual(await one(row('moving', 'send', { step: 'again' })), ['again', forgot]); assert.deepEqual(await one(row('moving', 'ready', {})), ['look', undefined], 'waiting for them to press Switch');
  for (const step of ['again', 'spare']) assert.deepEqual(await one(row('moved', step)), [step, undefined]); for (const step of ['rule', 'quiet', 'telling', 'after']) assert.deepEqual(await one(row('moved', step, { step: 'switch' })), ['look', forgot], 'never switched twice');
});
test('a job nobody can do yet is kept to be tried, and never quietly let go of', async () => {
  const w = await world(); await quiet(async () => { await w.env.JOBS.send({ do: 'cross', account: 'acc_ada', way: 'on', at: '2026-12-21T09:00:00.000Z' }); await w.pass(1000); assert.equal(w.queue.length, 1); });
});
test('what the first generation gave is only ever kept: nothing that follows a move asks for it to be emptied', () => {
  for (const f of ['cross.ts', 'moves/mail.ts', 'mail-out.ts']) assert.doesNotMatch(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /keep:\s*(false|0)/, f);
});
