// Who's offered a move at all. Somebody who joined InFlite 2 has an account in the older one that was only made for them: they're
// offered nothing while it holds nothing, and everything once it holds anything. It only ever counts as nothing when it says so.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { MoveId, Refused, SignedOut, TryLater, connector, type Actor, type Api, type AnswerOf, type BodyOf } from '@inflite/contract';
import { movers, rowsIn, wasOf } from '../src/moving.ts'; import { fitnessWith } from '../src/moves/fitness.ts';
import { DAY, HOUR, MIN, moving } from './older.ts';

type Id = MoveId; type Asked = BodyOf<'carry.run'>;
const EVERY = ['diary', 'files', 'photo', 'weather', 'fitness'] as const, ALL = [...EVERY, 'money', 'chat'] as const, as = (who: string, areas: readonly string[] = EVERY) => areas.map((a) => `${a}:${who}`).join(), ASK = as('ask'), KINDS = ['gen1-people', 'gen1-calendar', 'gen1-notes', 'gen1-reminders'] as const;
const real = { ...movers }; before(() => { movers.fitness = fitnessWith({ quiet: async () => true, wake: async () => true }); }); after(() => { Object.assign(movers, real); });
const NOBODY = { me: { id: 'g1' }, friends: [], groups: [], incoming: [], outgoing: [], blocked: [] };

/** Ada, who joined by a link and has nothing in the older one. `came`: she came from there. `holds`: what core finds there; `down`: what doesn't answer, and with what. */
async function stage({ came = false, ...o }: Parameters<typeof moving>[0] & { came?: boolean } = {}) {
  const x = await moving({ moves: ASK, empty: true, ...o }), { w } = x, holds = new Set<string>(), down = new Map<string, () => Error>(), asks: string[] = [], runs: Asked[] = [], here = new Set<string>(), chats: Record<string, unknown> = { ...NOBODY }, refs: string[] = [], gone = (what: string) => { const e = down.get(what) ?? down.get('all'); if (e) throw e(); };
  if (!came) w.actors.acc_ada = { ...x.ada(), gen1made: true };
  Object.assign(w.core, {
    'carry.holds': (c: { query: unknown }) => { const { area } = c.query as { area: string }; asks.push(area); gone(area); return { holds: holds.has(area) }; },
    'carry.run': (c: { body: unknown }): AnswerOf<'carry.run'> => { const b = c.body as Asked, n = holds.has(b.area) ? 3 : 0; runs.push(b); gone(b.area); if (b.to === 'here') here.add(b.area); if (b.to === 'back') here.delete(b.area); return { state: b.to === 'back' ? 'back' : b.to === 'here' ? 'on' : 'checked', parts: movers[b.area as Id]!.parts.map((p, i) => ({ id: p.id, name: p.name, there: i ? 0 : n, here: i ? 0 : n })), stuck: 0, left: [], next: b.to === 'back' ? null : 3600, ...b.to === 'copy' ? { differs: [] } : {} } as AnswerOf<'carry.run'>; },
  });
  x.old.before = (what, ref) => { if (what === 'few') { asks.push(ref!); gone(ref!); } if (what === 'there' || what === 'list') gone('diary'); };
  const fetch = w.env.GEN1!.fetch; w.env.GEN1 = { fetch: async (r, i) => { const u = new URL(typeof r === 'string' ? r : r.url); if (!u.pathname.endsWith('/pigeon/sync')) return fetch(r, i); asks.push('chat'); assert.equal(u.searchParams.get('quiet'), '1', 'it isn’t them, looking'); gone('chat'); return Response.json(chats); } };
  w.deps.connectors.push(connector({ id: 'gen1-markets', name: 'InFlite Money', kind: 'inflite', gives: 'Money', hosts: [], reads: ['money'], signIn: { how: 'none' }, pull: async () => ({ items: [], cursor: null }), tally: (async (_: { api: Api }) => { asks.push('money'); gone('money'); return { refs: [...refs] }; }) as never }));
  const list = () => w.t.ok(x.ada(), 'moves.list'), offered = async () => { const { moves, offer } = await list(); return { areas: moves.map((m) => m.id), ...offer ? { offer: offer.areas, show: offer.show } : {} }; };
  return { ...x, holds, down, asks, runs, here, chats, refs, list, offered, rows: async (account = 'acc_ada') => rowsIn(w.env, account), real: async () => (await rowsIn(w.env, 'acc_ada')).filter((r) => r.area !== 'offer'),
    /** they open InFlite, and a moment goes by */ open: async (ms = MIN) => { await x.visit(); await x.pass(ms); }, begin: (areas: readonly Id[]) => w.t.ok(x.ada(), 'moves.begin', { body: { areas: [...areas] } }), later: (areas: Id[]) => w.t.ok(x.ada(), 'moves.later', { body: { areas } }) };
}
type Stage = Awaited<ReturnType<typeof stage>>;
const NONE = { areas: [] as string[] }, WHOLE = { areas: [...EVERY], offer: [...EVERY], show: true }, ONCE = [...KINDS, 'files', 'photo', 'weather', 'fitness'];

/* ---- somebody new ---- */
test('somebody new, with nothing there: nothing’s offered or listed, before it’s known or after, and nothing of theirs is begun', async () => {
  const x = await stage(); assert.deepEqual(await x.offered(), NONE, 'before anybody’s asked'); await x.open(); assert.deepEqual(await x.offered(), NONE); assert.deepEqual(x.asks, ONCE, 'each asked once'); assert.deepEqual([await x.real(), x.runs], [[], []]);
  for (const role of ['owner', 'member'] as const) { const y = await stage({ role, moves: as('owner') }); await y.open(); assert.deepEqual(await y.offered(), NONE, role); assert.equal(y.asks.length, role === 'owner' ? ONCE.length : 0, 'and it’s only asked about what may move for them'); }
});
test('it’s asked once a day at most, when they open InFlite, and never while they don’t', async () => {
  const x = await stage(); await x.open(); for (let i = 0; i < 20; i++) await x.open(HOUR); assert.deepEqual(x.asks, ONCE); await x.pass(9 * DAY); assert.deepEqual(x.asks, ONCE, 'they haven’t been'); await x.open(); assert.deepEqual(x.asks, [...ONCE, ...ONCE]); assert.deepEqual(await x.offered(), NONE); await x.open(); assert.equal(x.asks.length, 2 * ONCE.length);
  // (and opening it doesn't wait for the older one)
  const y = await stage(); await y.visit(); assert.deepEqual(y.asks, []); y.w.object('acc_ada').wake(); await y.pass(MIN); assert.deepEqual(y.asks, ONCE, 'put away meanwhile, it’s asked all the same');
});
const kept: [what: string, (x: Stage) => void][] = [
  ...KINDS.map((k): [string, (x: Stage) => void] => [k, (x) => { x.old.put(k, 'one'); }]), ...EVERY.slice(1).map((a): [string, (x: Stage) => void] => [a, (x) => { x.holds.add(a); }]), ['more of one than one ask can say', (x) => { x.old.count['gen1-notes'] = 480; }], ['money', (x) => { x.refs.push('holding:RR.L'); }],
  ...(['friends', 'groups', 'incoming', 'outgoing', 'blocked'] as const).map((k): [string, (x: Stage) => void] => [`chat: ${k}`, (x) => { x.chats[k] = [{ id: 'g9' }]; }]),
];
test('somebody new, with one thing of any kind there: they’re offered all of it, as anybody is, once it’s been found', async () => {
  for (const [what, put] of kept) {
    const x = await stage({ moves: as('ask', ALL) }), s = x.w.socket('acc_ada', 'ses_1'); put(x); assert.deepEqual(await x.offered(), NONE, `${what}: nobody knows yet`); await x.open();
    const all = MoveId.options.filter((a) => (ALL as readonly string[]).includes(a)); assert.deepEqual(await x.offered(), { areas: all, offer: all, show: true }, what); assert.ok(s.said.some((n) => n.t === 'changed' && n.kind === 'connections'), `${what}: and their screens hear`);
    const n = x.asks.length; for (let i = 0; i < 3; i++) await x.open(DAY); assert.equal(x.asks.length, n, `${what}: it’s known, so it isn’t asked again each day`);
  }
});
test('nothing now, and something later: it’s offered the next day they’re here, and gone from there again, it isn’t', async () => {
  const x = await stage(); await x.open(); assert.deepEqual(await x.offered(), NONE); x.old.put('gen1-calendar', 'dentist'); await x.open(HOUR); assert.deepEqual(await x.offered(), NONE); await x.pass(DAY); await x.open(); assert.deepEqual(await x.offered(), WHOLE);
  x.old.drop('gen1-calendar', 'dentist'); await x.pass(8 * DAY); await x.open(); assert.deepEqual(await x.offered(), NONE);
});
test('an area that may move later is asked about then, whatever’s known of the others', async () => {
  const x = await stage({ moves: 'diary:ask' }); await x.open(); assert.deepEqual([await x.offered(), x.asks], [NONE, [...KINDS]]); x.w.env.MOVES = 'diary:ask,files:ask'; x.holds.add('files'); assert.deepEqual(await x.offered(), NONE); await x.open(); assert.deepEqual(await x.offered(), { areas: ['diary', 'files'], offer: ['diary', 'files'], show: true });
});

/* ---- when it can't be told ---- */
const FAULTS: [string, () => Error][] = [['down', () => new Refused('source_down')], ['busy', () => new TryLater(60)], ['signed out', () => new SignedOut()], ['signed out, as core says it', () => new Refused('source_signed_out')], ['broken', () => new Error('It broke')]];
test('the older one not answering, signed out, or answering about only some of it: that’s never nothing, and it’s asked again', async () => {
  for (const [why, e] of FAULTS) for (const what of ['all', 'gen1-notes', 'files', 'photo', 'weather', 'fitness', 'money', 'chat']) {
    const x = await stage({ moves: as('ask', ALL) }); x.down.set(what, e); await x.open(); assert.deepEqual(await x.offered(), NONE, `${what} ${why}: nothing’s said yet`); assert.equal(wasOf<{ there?: { of?: unknown[] } }>((await x.rows())[0]!).there?.of?.length ?? 0, 0, `${what} ${why}: and nothing’s decided`);
    x.down.clear(); x.old.put('gen1-notes', 'one'); await x.pass(HOUR * 7); await x.open(); assert.equal((await x.offered()).show, true, `${what} ${why}: once it answers`);
  }
});
test('one thing found is enough, whatever else didn’t answer', async () => { for (const [why, e] of FAULTS.slice(0, 2)) { const x = await stage(); x.down.set('gen1-people', e); x.holds.add('fitness'); await x.open(); assert.deepEqual(await x.offered(), WHOLE, why); } });
test('the older one away for a week isn’t asked at each opening, and what was known stays as it was', async () => {
  const x = await stage(); x.down.set('all', () => new Refused('source_down')); for (let i = 0; i < 7 * 24 * 4; i++) await x.open(15 * MIN); assert.ok(x.asks.length < 60 * ONCE.length, String(x.asks.length)); assert.deepEqual(await x.offered(), NONE);
  const y = await stage(); await y.open(); y.down.set('all', () => new Refused('source_down')); for (let i = 0; i < 5; i++) await y.open(DAY); assert.deepEqual(await y.offered(), NONE); const z = await stage(); z.old.put('gen1-notes', 'one'); await z.open(); z.down.set('all', () => new Refused('source_down')); await z.pass(8 * DAY); await z.open(); assert.deepEqual(await z.offered(), WHOLE);
});
test('a core from before this can’t say, so nothing’s decided', async () => { const x = await stage(); delete (x.w.core as Record<string, unknown>)['carry.holds']; await x.open(); assert.deepEqual(await x.offered(), NONE); const y = await stage({ came: true }); delete (y.w.core as Record<string, unknown>)['carry.holds']; await y.open(); assert.deepEqual(await y.offered(), WHOLE); });

/* ---- somebody who came from there ---- */
test('somebody who came from there is offered it as they are today, until it says there’s nothing left', async () => {
  const x = await stage({ came: true }); assert.deepEqual(await x.offered(), WHOLE, 'before it’s known'); x.down.set('photo', () => new Refused('source_down')); await x.open(); assert.deepEqual(await x.offered(), WHOLE, 'nor from half an answer'); x.down.clear(); await x.pass(DAY); await x.open(); assert.deepEqual(await x.offered(), NONE);
  x.old.put('gen1-people', 'tom'); await x.pass(DAY); await x.open(); assert.deepEqual(await x.offered(), WHOLE); const y = await stage({ came: true, empty: false }); await y.open(); assert.deepEqual(await y.offered(), WHOLE);
});

/* ---- who has begun, or has said ---- */
test('whoever has begun, said “Not now”, moved some of it or sent it back sees what they do now, and nothing’s asked for it', async () => {
  for (const came of [true, false]) {
    const x = await stage({ came }); await x.later(['diary']); const was = await x.list(); assert.deepEqual([was.offer!.areas, was.offer!.show, was.moves.length], [[...EVERY], true, 5]); await x.open(); assert.deepEqual([await x.list(), x.asks, (await x.rows()).length], [was, [], 1]);
    const y = await stage({ came }); await y.begin(['photo']); await y.open(HOUR); const now = await y.list(); assert.deepEqual([now.moves.map((m) => [m.id, m.state]), now.offer!.areas, now.offer!.show], [EVERY.map((a) => [a, a === 'photo' ? 'moved' : 'offered']), EVERY.filter((a) => a !== 'photo'), true]); assert.deepEqual(y.asks, []);
    await y.w.t.ok(y.ada(), 'moves.back', { params: { id: 'photo' } }); await y.open(HOUR); assert.deepEqual([(await y.offered()).areas, (await y.offered()).offer, y.asks], [[...EVERY], [...EVERY], []]);
  }
});
test('begun while it’s being asked about: that stands', async () => { const x = await stage(); await x.visit(); await x.begin(['files']); await x.pass(HOUR); assert.deepEqual([x.asks, (await x.list()).moves.find((m) => m.id === 'files')!.state], [[], 'moved']); });
test('not signed in there, or gone from there: it isn’t asked, and nothing’s offered', async () => { for (const o of [{ gen1: undefined }, { gen1: undefined, gen1gone: true }]) { const x = await stage(); x.w.actors.acc_ada = { ...x.ada(), ...o } as Actor; await x.open(); assert.deepEqual([await x.offered(), x.asks, await x.rows()], [NONE, [], []]); } });
test('removed while it’s being asked about, nothing’s written of them', async () => {
  const x = await stage(); let go = () => {}; const held = new Promise<void>((f) => { go = f; }), was = x.w.core['carry.holds']!; x.w.core['carry.holds'] = async (c) => { await held; return was(c); };
  await x.visit(); const on = x.pass(MIN); await new Promise((f) => setTimeout(f, 20)); const off = x.w.t.ok({ ...x.ada(), via: 'system' }, 'live.remove'); go(); await off; await on; await x.w.t.settled(); await x.pass(DAY); assert.deepEqual(await x.rows(), []);
});

/* ---- what moves by itself ---- */
test('with MOVES at “all” everything still moves by itself, and somebody new with nothing there never hears of it', async () => {
  const x = await stage({ moves: as('all') }); await x.open(HOUR); assert.deepEqual([...new Set((await x.real()).map((r) => `${r.area} ${r.state}`))].sort(), EVERY.map((a) => `${a} moved`).sort()); assert.deepEqual([[...x.here].sort(), KINDS.every((k) => x.homes.get(k))], [['files', 'fitness', 'photo', 'weather'], true], 'so all of it lives here'); assert.deepEqual(await x.offered(), NONE);
  const y = await stage({ moves: as('all') }); y.old.put('gen1-notes', 'one'); await y.open(HOUR); assert.ok((await y.list()).moves.some((m) => m.id === 'diary' && m.state === 'moved'), 'what did come is said');
  const z = await stage({ moves: as('all'), came: true }); await z.open(HOUR); assert.deepEqual((await z.offered()).areas, [...EVERY], 'and somebody who came from there sees that it’s here');
});
test('one that began by itself and has stopped is said, whoever it’s for', async () => { const x = await stage({ moves: 'files:all' }); x.w.core['carry.run'] = () => ({ state: 'copying', parts: [{ id: 'files', name: 'Files', there: 0, here: 0 }], stuck: 1, left: ['One didn’t arrive whole.'], next: null }); await x.open(HOUR); assert.deepEqual((await x.list()).moves.map((m) => [m.id, m.state]), [['files', 'stuck']]); });

/* ---- doing without the older one ---- */
test('somebody with nothing there is no bar to stopping it: brought across for them, all of it lives here, and it’s said to whoever pressed', async () => {
  const x = await stage(); await x.open(); assert.deepEqual([...x.homes.values(), ...x.here], [], 'they aren’t counted as moved only because there was nothing'); const { moves } = await x.w.t.ok({ ...x.ada(), via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } }); assert.deepEqual(moves.map((m) => m.id), [...EVERY]);
  await x.pass(HOUR); assert.deepEqual([KINDS.every((k) => x.homes.get(k)), [...x.here].sort()], [true, ['files', 'fitness', 'photo', 'weather']]); assert.deepEqual(await x.offered(), NONE, 'and they never hear of it'); await x.open(HOUR); assert.deepEqual(await x.offered(), NONE);
  // (and what one of them does have there comes with it)
  const y = await stage(); await y.open(); y.old.put('gen1-notes', 'one'); await y.w.t.ok({ ...y.ada(), via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } }); await y.pass(HOUR); assert.deepEqual(y.here && y.live().map((i) => i.title), ['one']); assert.ok((await y.list()).moves.some((m) => m.id === 'diary'));
  // (what they'd chosen in Fitness there is counted by nothing, and is still theirs to say yes to)
  const z = await stage(); await z.open(); z.holds.add('fitness'); const run = z.w.core['carry.run']!; z.w.core['carry.run'] = async (c) => { const a = await run(c) as AnswerOf<'carry.run'>; return { ...a, parts: a.parts.map((p) => ({ ...p, there: 0, here: 0 })) }; }; await z.w.t.ok({ ...z.ada(), via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } }); await z.pass(HOUR); assert.deepEqual([z.here.has('fitness'), (await z.list()).moves.find((m) => m.id === 'fitness')!.parts[0]!.needs], [false, 'switch']);
});
