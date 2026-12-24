// Who's offered a move at all. Somebody who joined InFlite 2 has an account in the older one that was only made for them: they're
// offered nothing while it holds nothing, and everything once it holds anything. It only ever counts as nothing when it says so.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { MoveId, Refused, SignedOut, TryLater, connector, type Actor, type Api, type AnswerOf, type BodyOf } from '@inflite/contract';
import { movers, rowsIn, wasOf, writeRow } from '../src/moving.ts'; import { fitnessWith } from '../src/moves/fitness.ts';
import { DAY, HOUR, MIN, moving } from './older.ts';

type Id = MoveId; type Asked = BodyOf<'carry.run'>;
const EVERY = ['diary', 'files', 'photo', 'weather', 'fitness'] as const, ALL = [...EVERY, 'money', 'chat'] as const, as = (who: string, areas: readonly string[] = EVERY) => areas.map((a) => `${a}:${who}`).join(), ASK = as('ask'), KINDS = ['gen1-people', 'gen1-calendar', 'gen1-notes', 'gen1-reminders'] as const;
const real = { ...movers }; /** Whether the older one's own notices can be made quiet. */
let hushes = true; before(() => { movers.fitness = fitnessWith({ quiet: async () => hushes, wake: async () => true }); }); after(() => { Object.assign(movers, real); });
const NOBODY = { me: { id: 'g1' }, friends: [], groups: [], incoming: [], outgoing: [], blocked: [] };

/** Ada, who joined by a link and has nothing in the older one. `came`: she came from there. `holds`: what core finds there; `down`: what doesn't answer, and with what. */
async function stage({ came = false, ...o }: Parameters<typeof moving>[0] & { came?: boolean } = {}) {
  const x = await moving({ moves: ASK, empty: true, ...o }), { w } = x, holds = new Set<string>(), down = new Map<string, () => Error>(), asks: string[] = [], runs: Asked[] = [], here = new Set<string>(), chats: Record<string, unknown> = { ...NOBODY }, refs: string[] = [], ours: Record<string, string[]> = {}, gone = (what: string) => { const e = down.get(what) ?? down.get('all'); if (e) throw e(); };
  if (!came) w.actors.acc_ada = { ...x.ada(), gen1made: true };
  Object.assign(w.core, {
    'carry.holds': (c: { query: unknown }) => { const { area } = c.query as { area: string }; asks.push(area); gone(area); return { holds: holds.has(area) }; },
    'source.made': (c: { query: unknown }) => { const { connector } = c.query as { connector: string }; gone('made'); return { refs: ours[connector] ?? [] }; },
    'carry.run': (c: { body: unknown }): AnswerOf<'carry.run'> => { const b = c.body as Asked, n = holds.has(b.area) ? 3 : 0; runs.push(b); gone(b.area); if (b.to === 'here') here.add(b.area); if (b.to === 'back') here.delete(b.area); return { state: b.to === 'back' ? 'back' : b.to === 'here' ? 'on' : 'checked', parts: movers[b.area as Id]!.parts.map((p, i) => { const k = i ? p.id === 'plan' ? 1 : 0 : n; return { id: p.id, name: p.name, there: k, here: k }; }), stuck: 0, left: [], next: b.to === 'back' ? null : 3600, ...b.to === 'copy' ? { differs: [] } : {} } as AnswerOf<'carry.run'>; },
  });
  // (and a plan with numbers is always one there, whether or not they've chosen any: services/core/src/carry/fit-rest.ts)
  x.old.before = (what, ref) => { if (what.endsWith('/organise/calendars')) { asks.push('calendars'); gone('calendars'); } if (what === 'few') { asks.push(ref!); gone(ref!); } if (what === 'there' || what === 'list') gone('diary'); };
  const fetch = w.env.GEN1!.fetch; w.env.GEN1 = { fetch: async (r, i) => { const u = new URL(typeof r === 'string' ? r : r.url); if (!u.pathname.endsWith('/pigeon/sync')) return fetch(r, i); asks.push('chat'); assert.equal(u.searchParams.get('quiet'), '1', 'it isn’t them, looking'); gone('chat'); return Response.json(chats); } };
  w.deps.connectors.push(connector({ id: 'gen1-markets', name: 'InFlite Money', kind: 'inflite', gives: 'Money', hosts: [], reads: ['money'], signIn: { how: 'none' }, pull: async () => ({ items: [], cursor: null }), tally: (async (_: { api: Api }) => { asks.push('money'); gone('money'); return { refs: [...refs] }; }) as never }));
  const list = () => w.t.ok(x.ada(), 'moves.list'), offered = async () => { const { moves, offer } = await list(); return { areas: moves.map((m) => m.id), ...offer ? { offer: offer.areas, show: offer.show } : {} }; };
  return { ...x, holds, down, asks, runs, here, chats, refs, /** what they made here, by its name in the older one, which was given it */ ours, list, offered, rows: async (account = 'acc_ada') => rowsIn(w.env, account), real: async () => (await rowsIn(w.env, 'acc_ada')).filter((r) => r.area !== 'offer'),
    /** they open InFlite, and a moment goes by */ open: async (ms = MIN) => { await x.visit(); await x.pass(ms); }, begin: (areas: readonly Id[]) => w.t.ok(x.ada(), 'moves.begin', { body: { areas: [...areas] } }), later: (areas: Id[]) => w.t.ok(x.ada(), 'moves.later', { body: { areas } }) };
}
type Stage = Awaited<ReturnType<typeof stage>>;
const NONE = { areas: [] as string[] }, WHOLE = { areas: [...EVERY], offer: [...EVERY], show: true }, ONCE = [...KINDS, 'calendars', 'files', 'photo', 'weather', 'fitness'];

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
  ['a calendar followed by its link', (x) => { x.old.cals.push({ id: 'c1', name: 'Family', url: 'https://cal.example/family.ics', events: [] }); }], ['a calendar from a file', (x) => { x.old.cals.push({ id: 'c2', name: 'Terms', events: [{ title: 'Half term', starts: '2027-02-15T00:00:00.000Z' }] }); }],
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
test('what somebody new makes here is given to the older one as well, and that’s nothing of theirs to bring', async () => {
  const MOVES = as('ask', ALL), all = MoveId.options.filter((a) => (ALL as readonly string[]).includes(a)), x = await stage({ moves: MOVES }); await x.open(); const make = (part: typeof KINDS[number], ref: string) => { x.old.put(part, ref); (x.ours[part] ??= []).push(ref); };
  for (const part of KINDS) make(part, `${part} made here`); x.refs.push('holding:RR.L'); x.ours['gen1-markets'] = ['holding:RR.L']; await x.pass(DAY); await x.open(); assert.deepEqual(await x.offered(), NONE); assert.deepEqual((await x.list()).unsaid, undefined, 'and that’s known');
  // (one of theirs there beside it is, however many of ours there are)
  x.old.put('gen1-notes', 'theirs'); await x.pass(DAY); await x.open(); assert.deepEqual(await x.offered(), { areas: all, offer: all, show: true });
  const m = await stage({ moves: MOVES }); m.refs.push('holding:RR.L', 'cash:1'); m.ours['gen1-markets'] = ['holding:RR.L']; await m.open(); assert.deepEqual((await m.offered()).areas, all);
  // (whoever came from there is offered it, whoever made it; and when it can't be told which is whose, nothing's decided)
  const y = await stage({ moves: MOVES, came: true }); y.old.put('gen1-notes', 'one'); y.ours['gen1-notes'] = ['one']; await y.open(); assert.deepEqual((await y.offered()).areas, all);
  const z = await stage({ moves: MOVES }); z.old.put('gen1-notes', 'one'); z.ours['gen1-notes'] = ['one']; z.down.set('made', () => new Refused('source_down')); await z.open(); assert.deepEqual([await z.offered().then((o) => o.areas), (await z.list()).unsaid], [[], true]);
});
test('an area that may move later is asked about then, whatever’s known of the others', async () => {
  const x = await stage({ moves: 'diary:ask' }); await x.open(); assert.deepEqual([await x.offered(), x.asks], [NONE, [...KINDS, 'calendars']]); x.w.env.MOVES = 'diary:ask,files:ask'; x.holds.add('files'); assert.deepEqual(await x.offered(), NONE); await x.open(); assert.deepEqual(await x.offered(), { areas: ['diary', 'files'], offer: ['diary', 'files'], show: true });
});

/* ---- when it can't be told ---- */
const FAULTS: [string, () => Error][] = [['down', () => new Refused('source_down')], ['busy', () => new TryLater(60)], ['signed out', () => new SignedOut()], ['signed out, as core says it', () => new Refused('source_signed_out')], ['broken', () => new Error('It broke')]];
test('the older one not answering, signed out, or answering about only some of it: that’s never nothing, and it’s asked again', async () => {
  for (const [why, e] of FAULTS) for (const what of ['all', 'gen1-notes', 'calendars', 'files', 'photo', 'weather', 'fitness', 'money', 'chat']) {
    const x = await stage({ moves: as('ask', ALL) }); x.down.set(what, e); await x.open(); assert.deepEqual(await x.offered(), NONE, `${what} ${why}: nothing’s said yet`); assert.equal(wasOf<{ there?: { of?: unknown[] } }>((await x.rows())[0]!).there?.of?.length ?? 0, 0, `${what} ${why}: and nothing’s decided`);
    x.down.clear(); x.old.put('gen1-notes', 'one'); await x.pass(HOUR * 7); await x.open(); assert.equal((await x.offered()).show, true, `${what} ${why}: once it answers`);
  }
});
test('one thing found is enough, whatever else didn’t answer', async () => { for (const [why, e] of FAULTS.slice(0, 2)) { const x = await stage(); x.down.set('gen1-people', e); x.holds.add('fitness'); await x.open(); assert.deepEqual(await x.offered(), WHOLE, why); } });
test('the older one away for a week isn’t asked at each opening, and what was known stays as it was', async () => {
  const x = await stage(); x.down.set('all', () => new Refused('source_down')); for (let i = 0; i < 7 * 24 * 4; i++) await x.open(15 * MIN); assert.ok(x.asks.length < 60 * ONCE.length, String(x.asks.length)); assert.deepEqual(await x.offered(), NONE);
  const y = await stage(); await y.open(); y.down.set('all', () => new Refused('source_down')); for (let i = 0; i < 5; i++) await y.open(DAY); assert.deepEqual(await y.offered(), NONE); const z = await stage(); z.old.put('gen1-notes', 'one'); await z.open(); z.down.set('all', () => new Refused('source_down')); await z.pass(8 * DAY); await z.open(); assert.deepEqual(await z.offered(), WHOLE);
});
test('one part that can’t be asked hides nothing that another says', async () => {
  for (const what of ['gen1-people', 'gen1-calendar', 'calendars']) { const x = await stage({ moves: 'diary:ask' }); x.down.set(what, () => new Refused('source_down')); x.old.put('gen1-reminders', 'bins'); await x.open(); assert.deepEqual((await x.offered()).areas, ['diary'], what); }
  // (signed out, there's no use in asking the rest)
  const y = await stage(); y.down.set('gen1-people', () => new SignedOut()); await y.open(); assert.deepEqual([y.asks, await y.offered()], [['gen1-people'], NONE]);
});
/** Each thing asked of it takes this long. */
const slowly = (x: Stage, ms: number) => { const { before } = x.old, clock = x.w.deps.now, holds = x.w.core['carry.holds']!; let late = 0; x.w.deps.now = () => clock() + late; x.old.before = (what, ref) => { late += ms; before!(what, ref); }; x.w.core['carry.holds'] = (c) => { late += ms; return holds(c); }; };
test('a slow one is asked a few at a time, and each look goes on from the last, so what comes late in it is found; and nothing takes all of that being said', async () => {
  const x = await stage(); slowly(x, 6e3); x.holds.add('fitness'); await x.open(HOUR); assert.deepEqual(await x.offered(), WHOLE); assert.deepEqual(x.asks, ONCE, 'and nothing’s asked twice');
  const y = await stage(); slowly(y, 6e3); await y.visit(); await y.pass(5e3); assert.equal((await y.list()).unsaid, true, 'part of it isn’t all of it'); await y.pass(HOUR); assert.deepEqual([await y.list(), y.asks], [{ moves: [] }, ONCE]);
  // (one that never answers, and is slow about it, doesn't keep the rest from being reached)
  const z = await stage(); slowly(z, 21e3); z.down.set('files', () => new Refused('source_down')); z.holds.add('weather'); for (let i = 0; i < 4; i++) await z.open(HOUR); assert.deepEqual(await z.offered(), WHOLE);
  // (and what one said is no good by the time another answers)
  const o = await stage({ moves: 'diary:ask,files:ask' }); o.down.set('files', () => new Refused('source_down')); await o.open(); await o.pass(2 * HOUR); o.old.put('gen1-notes', 'one'); o.down.clear(); await o.open(); assert.deepEqual((await o.offered()).areas, ['diary', 'files']);
});
test('while it isn’t known, an empty list says so, and once it is it doesn’t', async () => {
  const x = await stage(); assert.deepEqual(await x.list(), { moves: [], unsaid: true }); await x.open(); assert.deepEqual(await x.list(), { moves: [] }); x.down.set('all', () => new Refused('source_down')); await x.pass(DAY); await x.open(); assert.equal((await x.list()).unsaid, true, 'it was so yesterday');
  const y = await stage({ moves: as('owner') }); await y.open(); assert.deepEqual(await y.list(), { moves: [], unsaid: true }, 'nothing may move for them, so nobody has asked'); const z = await stage({ came: true }); assert.equal('unsaid' in await z.list(), false);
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

test('everything there moving by itself later takes nothing away from somebody who has pressed for some of it, or said “Not now”', async () => {
  const x = await stage(); await x.begin(['photo']); await x.open(); x.w.env.MOVES = as('all'); await x.open(HOUR); assert.deepEqual((await x.offered()).areas, [...EVERY]);
  const y = await stage(); await y.later([...EVERY]); y.w.env.MOVES = as('all'); await y.open(HOUR); assert.deepEqual((await y.offered()).areas, [...EVERY]);
});
test('having the morning summary from here isn’t having begun: what’s there is still asked about, and offered', async () => {
  for (const some of [false, true]) { const x = await stage(); if (some) x.old.put('gen1-notes', 'one'); await writeRow(x.w.env, x.w.now(), { account: 'acc_ada', area: 'notices', part: 'morning', state: 'moved' }); await x.open(); assert.deepEqual(await x.offered(), some ? WHOLE : NONE); }
});

/* ---- what moves by itself ---- */
const partOf = async (x: Stage, area: Id, part: string) => (await x.list()).moves.find((m) => m.id === area)?.parts.find((p) => p.id === part);
test('one that began by itself and waits for something of theirs is said, whoever it’s for', async () => {
  const cal = await stage({ moves: 'diary:all' }); cal.old.cals.push({ id: 'c1', name: 'Family', url: 'https://cal.example/family.ics', events: [{ title: 'Tea', starts: '2026-12-24T16:00:00.000Z' }] }); cal.links['https://cal.example/family.ics'] = 'private'; await cal.open(HOUR); assert.deepEqual([(await partOf(cal, 'diary', 'gen1-calendar'))?.needs, (await partOf(cal, 'diary', 'gen1-calendar'))?.note], ['calendars', '“Family” couldn’t be read directly. It still arrives through the older InFlite.']);
  const bell = await stage({ moves: 'diary:all', device: false }); bell.old.put('gen1-reminders', 'bins', { due: bell.w.now() + DAY, on: true }); await bell.open(HOUR); assert.deepEqual([(await partOf(bell, 'diary', 'gen1-reminders'))?.state, (await partOf(bell, 'diary', 'gen1-reminders'))?.needs], ['waiting', 'notify']);
  for (const [e, note] of [[() => new Refused('source_signed_out'), 'Sign in to the older InFlite once to carry on.'], [() => new Refused('source_down', undefined, { retry: 300 }), 'The older InFlite isn’t answering. This carries on when it does.']] as const) for (const area of ['diary', 'files', 'fitness'] as const) {
    const x = await stage({ moves: `${area}:all` }); x.down.set('all', e); await x.open(2 * HOUR); assert.deepEqual((await x.list()).moves.flatMap((m) => m.parts.flatMap((p) => p.note ? [[p.state, p.note]] : []))[0], ['waiting', note], area); x.down.clear(); await x.pass(DAY); await x.open(DAY); assert.deepEqual(await x.offered(), NONE, `${area}: and once it answers, there was nothing`);
  }
});
test('a calendar that came by itself, by its link or from a file, is said to have come', async () => {
  for (const url of ['https://cal.example/family.ics', undefined]) { const x = await stage({ moves: as('all') }); x.old.cals.push({ id: 'c1', name: 'Family', ...url ? { url } : {}, events: [{ title: 'Tea', starts: '2026-12-24T16:00:00.000Z' }] }); if (url) x.links[url] = { name: 'Family', events: [{ title: 'Tea', starts: '2026-12-24T16:00:00.000Z' }] }; await x.open(HOUR); assert.deepEqual((await x.offered()).areas, [...EVERY], String(url)); }
});
test('with no device to be told on, somebody new with nothing there isn’t told that the older one goes on telling them', async (t) => {
  hushes = false; t.after(() => { hushes = true; }); const x = await stage({ moves: as('all'), device: false }); await x.open(HOUR); assert.deepEqual([await x.offered(), [...x.here].sort()], [NONE, ['files', 'fitness', 'photo', 'weather']]); await x.open(DAY); assert.deepEqual(await x.offered(), NONE);
  // (nor of those, when it's only their notes that came)
  const y = await stage({ moves: as('all'), device: false }); y.old.put('gen1-notes', 'one'); await y.open(HOUR); assert.deepEqual((await y.list()).moves.flatMap((m) => m.parts.flatMap((p) => p.needs ?? p.note ?? [])), []);
  // (and somebody who has something of it there is, as before)
  const z = await stage({ moves: 'fitness:all', device: false }); z.holds.add('fitness'); await z.open(HOUR); assert.equal((await partOf(z, 'fitness', 'activities'))?.needs, 'notify'); const c = await stage({ moves: 'fitness:all', device: false, came: true }); await c.open(HOUR); assert.equal((await partOf(c, 'fitness', 'activities'))?.needs, 'notify');
  // (it couldn't say whether there was anything: it moves all the same, and it's said once it's known)
  const u = await stage({ moves: 'fitness:all', device: false }); let no = true; const ask = u.w.core['carry.holds']!; u.w.core['carry.holds'] = (q) => { if (no) throw new Refused('source_down'); return ask(q); }; await u.open(HOUR); assert.deepEqual([u.here.has('fitness'), (await partOf(u, 'fitness', 'activities'))?.needs], [true, 'notify']); no = false; await u.open(2 * HOUR); assert.deepEqual(await u.offered(), NONE);
});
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
