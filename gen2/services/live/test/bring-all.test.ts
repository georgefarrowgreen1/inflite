// Everything brought by one press: stopped anywhere, pressed twice, and with the older one gone for a day, each thing is here
// once and all of it; whatever doesn't agree stops alone and asks; and it's only ever offered to somebody with something to bring.
import { after, test } from 'node:test'; import assert from 'node:assert/strict';
import { MoveId, Refused, type Actor, type AnswerOf, type BodyOf } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { older } from '../../../tools/older/index.mjs'; import * as files_ from '../../../tools/older/files.mjs'; import * as training from '../../../tools/older/fitness.mjs'; import * as places_ from '../../../tools/older/weather.mjs';
import { goingOn } from '../src/going-on.ts'; import { movers, rowsIn, wasOf } from '../src/moving.ts'; import { chatWith } from '../src/moves/chat.ts'; import { fitnessWith } from '../src/moves/fitness.ts';
import { DAY, HOUR, MIN, moving } from './older.ts'; import { browser, stub, world } from './stand.ts';

type Told = AnswerOf<'carry.run'>; type Asked = BodyOf<'carry.run'>; type Area = Asked['area']; type Id = MoveId;
const EVERY = ['diary', 'files', 'photo', 'weather', 'fitness'] as const, ASK = EVERY.map((a) => `${a}:ask`).join(), HOLDS = 'This starts once your training has come.', APART = 'Some of it comes out differently here. Look, then use it here.';
const PARTS: Record<string, [string, number][]> = { files: [['files', 5], ['folders', 2], ['versions', 1]], photo: [['photo', 1]], weather: [['places', 3]], fitness: [['activities', 6], ['files', 6], ['plan', 4]] };
const real = { ...movers }; after(() => { Object.assign(movers, real); });

/** Everything somebody has there. Core copies a few at a time, uses an area here once it's asked to, and says how often it did. */
async function stage(o: Parameters<typeof moving>[0] = {}) {
  movers.fitness = fitnessWith({ quiet: async () => true, wake: async () => true }); const x = await moving({ moves: ASK, ...o }), { w } = x, state = new Map<string, { copied: number; on: boolean; used: number; back: number; fails: number }>(), asks: Asked[] = [];
  const of = (a: string) => { let s = state.get(a); if (!s) state.set(a, s = { copied: 0, on: false, used: 0, back: 0, fails: 0 }); return s; }, all = (a: string) => PARTS[a]!.reduce((n, [, m]) => n + m, 0);
  /** `down`: the older one, for all of it or for some (it's left alone for longer each time, as core has it). `says`: what core answers instead, once an area's been copied */
  const core = { down: new Set<string>(), says: {} as Partial<Record<Area, (b: Asked) => Partial<Told> | undefined>>, slow: {} as Partial<Record<Area, boolean>> };
  const parts = (a: string, here: number): Told['parts'] => { let left = here; return PARTS[a]!.map(([id, there]) => { const n = Math.min(there, left); left -= n; return { id, name: id, there, here: n }; }); };
  Object.assign(w.core, { 'carry.run': (c: { body: unknown }) => x.tick(() => {
    const b = c.body as Asked, s = of(b.area); asks.push(b); const say = (st: Told['state'], more: Partial<Told> = {}): Told => ({ state: st, parts: parts(b.area, s.copied), stuck: 0, left: [], next: st === 'back' ? null : st === 'on' ? 3600 : 1, ...st === 'checked' ? { differs: [], next: 3600 } : {}, ...more });
    if (core.down.has(b.area) || core.down.has('all')) throw new Refused('source_down', undefined, { retry: Math.min(6 * 3600, 60 * 2 ** s.fails++) }); s.fails = 0; if (b.to === 'back') { Object.assign(s, { copied: 0, on: false }); s.back++; return say('back'); } if (s.on) return say('on');
    if (core.slow[b.area]) return say('copying', { next: 60 }); s.copied = Math.min(all(b.area), s.copied + 6); if (s.copied < all(b.area)) return say('copying');
    const own = core.says[b.area]?.(b); if (own) { const t = say('checked', own); if (b.to === 'copy' || b.area !== 'fitness' || t.stuck || b.agreed && (t.differs?.length || t.parts.some((p) => p.there !== p.here))) return t; }
    if (b.to === 'copy') return say('checked'); s.on = true; s.used++; return say('on');
  }) });
  const list = async (a: Actor = x.ada()) => w.t.ok(a, 'moves.list'), begin = async (areas: readonly Id[] = EVERY, a: Actor = x.ada()) => (await w.t.ok(a, 'moves.begin', { body: { areas: [...areas] } })).moves, rows = async (area?: string, account = 'acc_ada') => rowsIn(w.env, account, area);
  const states = async () => Object.fromEntries((await list()).moves.map((m) => [m.id, m.state])), one = async (id: Id) => (await list()).moves.find((m) => m.id === id)!;
  return { ...x, core, asks, of, all, list, begin, rows, states, one, later: (areas: Id[], a: Actor = x.ada()) => w.t.ok(a, 'moves.later', { body: { areas } }), press: (id: Id, body: object = {}) => w.t.ok(x.ada(), 'moves.start', { params: { id }, body }), goBack: (id: Id) => w.t.ok(x.ada(), 'moves.back', { params: { id } }) };
}
type Stage = Awaited<ReturnType<typeof stage>>;
const HERE = Object.fromEntries(EVERY.map((a) => [a, 'moved']));
const seen = (x: Stage) => x.live().map((i) => `${i.type} ${i.title}${i.alert ? ' rings' : ''} ${i.source}`).sort();
/** All of it's here, and once. */
async function whole(x: Stage, want: string[], why: string) {
  assert.deepEqual(await x.states(), HERE, why); assert.deepEqual(seen(x), want, why); for (const a of EVERY.slice(1)) assert.deepEqual([x.of(a).copied, x.of(a).used, x.of(a).back], [x.all(a), 1, 0], `${why}: ${a}`);
  for (const m of (await x.list()).moves) for (const p of m.parts) assert.equal(p.here, p.there, `${why}: ${m.id} ${p.id}`);
}

/* ---- losing or doubling ---- */
test('stopped after any write or ask, from the press to the last part, it goes on by its own clock, and each thing’s here once and all of it', async () => {
  const first = await stage(); await first.begin(); await first.pass(30 * MIN); const want = seen(first), most = first.count(); await whole(first, want, 'never stopped'); assert.ok(most > 80 && most < 600, String(most));
  for (let n = 1; n <= most; n++) {
    const x = await stage(); x.stopAt(n); await x.begin().catch(() => {}); await x.pass(1000); x.w.object('acc_ada').wake();
    // (the press is one write, so it's all of them or none)
    if (n === 1) assert.deepEqual([...new Set((await x.rows()).map((r) => r.area))].sort(), [...EVERY].sort());
    await x.pass(2 * HOUR); await whole(x, want, `stopped at ${n}`); assert.deepEqual(x.journal.filter((j) => !j.startsWith('carried')), []);
  }
});
test('a press that couldn’t be written down has begun none of it', async () => {
  const x = await stage(), db = x.w.env.DB; x.w.env.DB = new Proxy(db, { get: (t, k) => k === 'batch' ? async (all: D1PreparedStatement[]) => { if (all.length > 10) await t.batch([...all, t.prepare('INSERT INTO nowhere VALUES (1)')]); return t.batch(all); } : (t as unknown as Record<string | symbol, unknown>)[k] });
  await x.pass(0); const was = console.error; console.error = () => {}; try { await assert.rejects(x.begin()); } finally { console.error = was; } x.w.env.DB = db; assert.deepEqual(await x.rows(), []); await x.pass(HOUR); assert.deepEqual([await x.rows(), x.asks], [[], []]);
});
test('pressed twice at once, on two devices, and again when it’s all here: one move, and the same answer', async () => {
  const x = await stage(), [a, b] = await Promise.all([x.begin(), x.begin()]); assert.deepEqual(a.map((m) => [m.id, m.state]), b.map((m) => [m.id, m.state])); assert.ok(a.every((m) => m.state === 'moving')); assert.equal((await x.rows()).length, 4 + 3 + 1 + 1 + 5); await x.pass(3000); await x.begin(); await x.pass(30 * MIN);
  const n = x.asks.length, at = (await x.rows()).map((r) => [r.part, r.done, r.started]); await whole(x, seen(x), 'twice'); assert.ok((await x.begin()).every((m) => m.state === 'moved')); await x.pass(1000); assert.deepEqual([x.asks.length, (await x.rows()).map((r) => [r.part, r.done, r.started])], [n, at], 'and nothing’s begun again');
});
test('what’s on its way already, or waiting for them, is left as it was by a press for everything', async () => {
  const x = await stage({ device: false }); await x.press('diary', { quiet: true }); await x.press('fitness', { step: 'copy' }); await x.pass(10 * MIN); assert.deepEqual([(await x.one('diary')).state, (await x.one('fitness')).parts[0]!.needs], ['moved', 'switch']); await x.begin(); await x.pass(10 * MIN);
  assert.deepEqual([(await x.one('fitness')).state, x.of('fitness').used], ['waiting', 0], 'they’d said to be asked'); assert.deepEqual(wasOf((await x.rows('fitness'))[0]!).asked, { step: 'copy' }); assert.equal((await x.one('files')).state, 'moved');
});
test('the older one going away for an hour, or a day, part way through: nothing says it’s here, and it goes on by itself', async () => {
  for (const gone of [HOUR, DAY]) for (const at of [500, 1500, 4000]) {
    const x = await stage(); await x.begin(); await x.pass(at); const was = await x.states(); x.core.down.add('all'); x.old.before = () => { throw new Refused('source_down'); }; await x.pass(gone); const now = await x.states();
    for (const a of EVERY) if (was[a] !== 'moved') { assert.notEqual(now[a], 'moved', `${a} at ${at}`); assert.notEqual(now[a], 'stuck', `${a} at ${at}`); } x.core.down.clear(); x.old.before = undefined; await x.pass(gone === DAY ? 7 * HOUR : 3 * HOUR); const all = await stage(); await all.begin(); await all.pass(HOUR); await whole(x, seen(all), `gone at ${at} for ${gone / HOUR}`);
  }
});
test('one that the older one can’t give holds none of the others up', async () => {
  for (const a of ['files', 'photo', 'weather', 'fitness'] as const) { const x = await stage(); x.core.down.add(a); await x.begin(); await x.pass(3 * HOUR); assert.deepEqual(await x.states(), { ...HERE, [a]: 'waiting' }, a); assert.equal((await x.one(a)).parts[0]!.note, 'The older InFlite isn’t answering. This carries on when it does.'); }
});

/* ---- what doesn't agree ---- */
test('one that doesn’t come out the same stops alone, and says so; the others are here', async () => {
  for (const a of ['files', 'photo', 'weather'] as const) { const x = await stage(); x.core.says[a] = () => ({ state: 'copying', stuck: 2, next: null, left: ['Two didn’t arrive whole.'] }); await x.begin(); await x.pass(3 * HOUR); assert.deepEqual(await x.states(), { ...HERE, [a]: 'stuck' }, a); assert.deepEqual([x.of(a).used, (await x.one(a)).left], [0, ['Two didn’t arrive whole.']]); }
  const x = await stage(); x.old.count['gen1-notes'] = 9; await x.begin(); await x.pass(3 * HOUR); const { diary, ...rest } = await x.states(); assert.equal(diary, 'stuck'); assert.ok(Object.values(rest).every((s) => s === 'moved')); assert.equal(x.homes.get('gen1-notes') ?? false, false, 'and it isn’t used here');
});
test('training’s used here with no second press only if nothing’s different; anything else waits for them, and nothing has changed', async () => {
  const short = (id: string): Partial<Told> => ({ differs: [], parts: PARTS.fitness!.map(([p, n]) => ({ id: p, name: p, there: n, here: p === id ? n - 1 : n })) }), off = '2 activities come out a little differently when they’re worked out again: Loop and Hill. The older InFlite’s figures are the ones shown.';
  for (const [why, say, note] of [['one differs', { differs: ['Your form today comes out at 3 here and 9 in the older InFlite.'], left: ['Your form today comes out at 3 here and 9 in the older InFlite.'] }, APART], ['a core that can’t say', { differs: undefined }, 'All 6 are here, and match.'], ['an activity short', short('activities'), APART], ['a file short', short('files'), APART], ['a number short', short('plan'), APART]] as [string, Partial<Told>, string][]) {
    const x = await stage(); x.core.says.fitness = () => say; await x.begin(); await x.pass(5 * HOUR); const m = await x.one('fitness'); assert.deepEqual([m.state, m.parts[0]!.needs, m.parts[0]!.note, x.of('fitness').used], ['waiting', 'switch', note, 0], why); assert.ok(x.asks.filter((b) => b.area === 'fitness').every((b) => b.to === 'copy'), why); assert.deepEqual({ ...await x.states(), fitness: 'moved' }, HERE, why);
    // (they've looked, and say so. That's the only way it comes)
    x.core.says.fitness = undefined; await x.press('fitness', { step: 'switch' }); await x.pass(MIN); assert.deepEqual([(await x.one('fitness')).state, x.of('fitness').used], ['moved', 1], why);
  }
  const s = await stage(); s.core.says.fitness = () => ({ stuck: 1, left: ['1 file came across differently each time.'] }); await s.begin(); await s.pass(5 * HOUR); assert.deepEqual([(await s.one('fitness')).state, s.of('fitness').used], ['stuck', 0]);
  const y = await stage(); y.core.says.fitness = () => ({ differs: [], left: [off] }); await y.begin(); await y.pass(2000); assert.deepEqual((await y.rows('fitness')).map((r) => r.step).includes('switch') || (await y.one('fitness')).state === 'moved', true); await y.pass(MIN); assert.equal((await y.one('fitness')).state, 'moved', 'figures that stay as they were aren’t a difference');
});
test('something that’s come to differ between the count and the switch is asked about, and nothing’s switched', async () => {
  const x = await stage(), say = 'What was asked of you on 2026-12-20 can’t be read, so it stays in the older InFlite.'; x.core.says.fitness = (b) => b.to === 'copy' && !x.asks.some((a) => a.to === 'here' && a.area === 'fitness') ? { differs: [] } : { differs: [say], left: [say] }; await x.begin(); await x.pass(3 * HOUR);
  const m = await x.one('fitness'); assert.ok(x.asks.some((b) => b.area === 'fitness' && b.to === 'here')); assert.ok(x.asks.filter((b) => b.area === 'fitness' && b.to === 'here').every((b) => b.agreed), 'core’s told it was said before anybody had looked'); assert.deepEqual([m.state, m.parts[0]!.needs, m.parts[0]!.note, m.left, x.of('fitness').used], ['waiting', 'switch', APART, [say], 0]);
  // (and once nothing differs after all, what they'd agreed to still stands)
  x.core.says.fitness = undefined; await x.pass(2 * HOUR); assert.deepEqual([(await x.one('fitness')).state, x.of('fitness').used, wasOf((await x.rows('fitness'))[0]!).asked], ['moved', 1, undefined]);
});
test('where everyone’s moves by itself, one press still means only what agrees', async () => { const x = await stage({ moves: 'fitness:all' }); x.core.says.fitness = () => ({ differs: ['No.'], left: ['No.'] }); await x.begin(['fitness']); await x.pass(3 * HOUR); assert.deepEqual([(await x.one('fitness')).parts[0]!.needs, x.of('fitness').used], ['switch', 0]); });

type Crossing = AnswerOf<'mail.crossing'>;
async function mailbox(o: Partial<Crossing> = {}, no?: boolean) {
  let slices = 2; const now = { state: 'none', counts: [{ what: 'Conversations', there: 9, here: 9 }], same: true, stuck: [], problem: null, waiting: 0, switched: null, direct: null, old: null, told: false, loud: 0, left: [], ...o } as Crossing, did: string[] = [];
  const w = await world({ mail: { 'mail.cross': (c) => { const { do: what } = c.body as unknown as { do: string }; if (what !== 'look') did.push(what); if (what === 'copy') now.state = 'copying'; if (what === 'carry' && !--slices) now.state = 'copied'; if (what === 'switch') { if (no) now.problem = 'One message is still being sent by the older InFlite. Try again in a minute.'; else now.state = 'on'; } return now; } } });
  w.env.MOVES = 'mail:owner'; w.actors.acc_ada = { ...w.ada, role: 'owner', gen1: { id: 'g1', cookie: 'c' } }; const a = w.actors.acc_ada, mail = async () => { const m = (await w.t.ok(a, 'moves.list')).moves.find((x) => x.id === 'mail')!; return [m.state, m.parts[0]!.needs]; }; await w.t.ok(a, 'moves.begin', { body: { areas: ['mail'] } }); return { w, now, did, mail, a, row: async () => (await rowsIn(w.env, 'acc_ada', 'mail'))[0]! };
}
test('mail that’s all here and the same is used here without another press; one short, or one still to come, and it isn’t', async () => {
  const x = await mailbox(); await x.w.pass(HOUR); assert.deepEqual([await x.mail(), x.did], [['moved', 'rule'], ['copy', 'carry', 'carry', 'switch']]); assert.equal(wasOf(await x.row()).asked, undefined, 'and that’s the end of what they’d agreed to');
  for (const [why, o, want] of [['one short', { same: false, counts: [{ what: 'Conversations', there: 9, here: 8 }] }, ['stuck', undefined]], ['one stuck', { stuck: [{ what: 'A photo', why: 'its copy isn’t the same' }] }, ['waiting', 'switch']], ['one still to come', { waiting: 1 }, ['waiting', 'switch']]] as [string, Partial<Crossing>, unknown[]][]) { const y = await mailbox(o); await y.w.pass(2 * DAY); assert.deepEqual([await y.mail(), y.did.includes('switch')], [want, false], why); }
});
test('and mail’s own last word holds: it’s asked once, and then it’s theirs to press', async () => { const x = await mailbox({}, true); await x.w.pass(2 * DAY); assert.deepEqual([await x.mail(), x.did.filter((d) => d === 'switch').length], [['waiting', 'switch'], 1]); });

test('chats are copied and wait for everyone’s, whoever pressed: nothing says where chats live but the owner’s own button', async () => {
  for (const role of ['owner', 'member', 'guest'] as const) {
    const w = await world(), asked: string[] = [], none = { friends: 0, asks: 0, blocked: 0, groups: 0, people: 0, messages: 4, marks: 0, files: 0, unread: 0 }; w.env.MOVES = 'chat:all'; w.actors.acc_ada = { ...w.ada, role, gen1: { id: 'g1', cookie: 'c' } }; movers.chat = chatWith({ quiet: async () => true, wake: async () => true });
    w.env.CHAT = stub({ 'chat.bring': () => { asked.push('bring'); return { home: 'gen1', state: 'checked', next: null }; }, 'chat.moving': () => ({ home: 'gen1', state: 'checked', there: none, here: none, apart: [], ...role === 'owner' ? { everyone: { ready: 3, missing: [] } } : {} }), 'chat.home': () => { asked.push('home'); return { home: 'here', accounts: [] }; } });
    const a = w.actors.acc_ada, { offer } = await w.t.ok(a, 'moves.list'); assert.deepEqual(offer!.areas, ['chat'], role); const { moves } = await w.t.ok(a, 'moves.begin', { body: { areas: ['chat', 'diary'] } }); assert.deepEqual(moves.map((m) => m.id), ['chat']); await w.pass(2 * DAY); const [m] = (await w.t.ok(a, 'moves.list')).moves; assert.deepEqual([m!.state, asked.includes('home'), asked.includes('bring')], ['waiting', false, true], role); movers.chat = real.chat;
  }
});

/* ---- back, and again ---- */
test('gone back, it’s done with what they’d agreed to, and isn’t put in front of them again; brought again, nothing’s twice', async () => {
  const x = await stage(); await x.begin(); await x.pass(30 * MIN); const want = seen(x); for (const a of EVERY) await x.goBack(a); assert.ok((await x.rows()).every((r) => wasOf(r).asked === undefined)); await x.pass(HOUR); const { moves, offer } = await x.list(); assert.ok(moves.every((m) => m.state === 'offered')); assert.deepEqual([offer!.areas, offer!.show], [[...EVERY], false]); assert.equal(x.live().length, want.length); assert.ok(x.live().every((i) => i.source !== 'inflite'));
  await x.begin(); await x.pass(HOUR); assert.deepEqual(await x.states(), HERE); assert.deepEqual(seen(x), want); for (const a of EVERY.slice(1)) assert.deepEqual([x.of(a).copied, x.of(a).used, x.of(a).back], [x.all(a), 2, 1], a);
});
test('Try again on one that stopped keeps what they’d agreed to, and is only that one; a button in Settings is only for what it says', async () => {
  const x = await stage(); x.core.says.fitness = () => ({ stuck: 1, left: ['No.'] }); await x.begin(['fitness', 'photo']); await x.pass(MIN); assert.equal((await x.one('fitness')).state, 'stuck'); x.core.says.fitness = undefined; await x.begin(['fitness']); await x.pass(MIN); assert.deepEqual([(await x.one('fitness')).state, (await x.one('weather')).state, x.asks.some((b) => b.without)], ['moved', 'offered', false]);
  const y = await stage(); y.core.says.fitness = () => ({ stuck: 1, left: ['No.'] }); await y.begin(['fitness']); await y.pass(MIN); y.core.says.fitness = undefined; await y.press('fitness', { step: 'copy' }); await y.pass(HOUR); assert.deepEqual([(await y.one('fitness')).parts[0]!.needs, y.of('fitness').used], ['switch', 0]);
});

/* ---- files, after training ---- */
test('files wait while training’s coming, and are let go whatever becomes of it', async () => {
  const held = async (x: Stage) => { const m = await x.one('files'); return [m.state, m.parts[0]!.note, x.asks.some((b) => b.area === 'files')]; };
  for (const [why, then] of [['here', (x) => { x.core.slow.fitness = false; }], ['stuck', (x) => { x.core.slow.fitness = false; x.core.says.fitness = () => ({ stuck: 1, left: ['No.'] }); }], ['waiting for them', (x) => { x.core.slow.fitness = false; x.core.says.fitness = () => ({ differs: ['No.'], left: ['No.'] }); }], ['away', (x) => { x.core.down.add('fitness'); }], ['gone back', async (x) => { await x.goBack('fitness'); }]] as [string, (x: Stage) => unknown][]) {
    const x = await stage(); x.core.slow.fitness = true; await x.begin(); await x.pass(20 * MIN); assert.deepEqual(await held(x), ['waiting', HOLDS, false], why); assert.deepEqual({ ...await x.states(), files: 'moved', fitness: 'moved' }, HERE, why); await then(x); await x.pass(20 * MIN); const m = await x.one('files'); assert.deepEqual([m.state, m.parts[0]!.note, x.of('files').used], ['moved', undefined, 1], why);
  }
  const x = await stage(); x.core.slow.fitness = true; await x.begin(); await x.pass(MIN); assert.deepEqual(await held(x), ['waiting', HOLDS, false]); await x.press('files'); await x.pass(5000); assert.equal((await x.one('files')).state, 'moved', 'asked for by itself, it’s begun at once'); assert.equal((await x.one('fitness')).state, 'moving');
  const y = await stage(); y.core.slow.fitness = true; await y.press('fitness', { step: 'copy' }); await y.press('files'); await y.pass(5000); assert.equal((await y.one('files')).state, 'moved', 'and only one press for everything has it wait at all');
});

test('files don’t wait for ever: not for training that’s trying again, nor past three hours', async () => {
  const x = await stage(), note = 'Something there couldn’t be read. It’s tried again by itself, and nothing changes here until all of it has come.'; x.core.slow.fitness = true; await x.begin(); await x.pass(MIN); assert.equal((await x.one('files')).parts[0]!.note, HOLDS); x.core.slow.fitness = false; x.core.says.fitness = () => ({ state: 'copying', next: 600, differs: undefined }); await x.pass(10 * MIN);
  assert.deepEqual([(await x.one('fitness')).state, (await x.one('fitness')).parts[0]!.note, (await x.one('files')).state, x.of('files').used], ['moving', note, 'moved', 1]);
  const y = await stage(); y.core.slow.fitness = true; await y.begin(); await y.pass(3 * HOUR - 5 * MIN); assert.deepEqual([(await y.one('files')).parts[0]!.note, y.of('files').used], [HOLDS, 0]); await y.pass(10 * MIN); assert.deepEqual([(await y.one('files')).state, y.of('files').used, (await y.one('fitness')).state], ['moved', 1, 'moving']);
});

/* ---- what's offered ---- */
test('what’s offered, and to whom', async () => {
  const at = async (moves: string, role: Actor['role'] = 'member', gen1 = true) => { const x = await stage({ moves, role }); if (!gen1) x.w.actors.acc_ada = { ...x.ada(), gen1: undefined }; return (await x.list()).offer; }, all = MoveId.options.filter((a) => a !== 'mail');
  assert.equal(await at(''), undefined, 'nothing may move, so there’s none'); assert.equal(await at('diary:owner'), undefined); assert.equal(await at('astra:all'), undefined, 'nor for what this version can’t move'); assert.equal(await at(ASK, 'member', false), undefined, 'nor for somebody who isn’t signed in there'); assert.equal(await at(ASK, 'guest'), undefined);
  assert.deepEqual(await at('diary:owner', 'owner'), { areas: ['diary'], show: true, notYet: MoveId.options.filter((a) => a !== 'diary') }); assert.deepEqual(await at('diary:ask,mail:owner'), { areas: ['diary'], show: true, notYet: all.filter((a) => a !== 'diary') }, 'nobody but the owner has mail there'); assert.deepEqual(await at(`${ASK},chat:ask`, 'guest'), { areas: ['chat'], show: true, notYet: [] });
  assert.deepEqual(await at(ASK), { areas: [...EVERY], show: true, notYet: ['money', 'astra', 'chat'] });
});
test('what’s on its way or here isn’t offered, nor said to stay behind; nor is one that nothing would come of yet', async () => {
  const x = await stage(); await x.begin(['photo']); assert.ok(!(await x.list()).offer!.areas.includes('photo')); await x.pass(MIN); x.w.env.MOVES = 'weather:ask'; assert.deepEqual((await x.list()).offer, { areas: ['weather'], show: true, notYet: ['diary', 'files', 'money', 'fitness', 'astra', 'chat'] }); x.w.env.MOVES = ASK; await x.begin(); await x.pass(HOUR); assert.deepEqual((await x.list()).offer, { areas: [], show: false, notYet: ['money', 'astra', 'chat'] });
  const y = await stage({ moves: 'diary:ask,money:ask' }), off = (id: string) => y.w.env.DB.prepare("INSERT INTO connections (account, id, state, made) VALUES ('acc_ada', ?1, 'off', 1)").bind(id).run(); for (const id of ['gen1-people', 'gen1-calendar', 'gen1-notes']) await off(id); assert.deepEqual((await y.list()).offer!.areas, ['diary', 'money']); await off('gen1-reminders'); const { offer } = await y.list(); assert.deepEqual([offer!.areas, offer!.notYet.includes('diary')], [['money'], false]);
  // (what was set aside when their investments went back is only said: it holds nothing up)
  await y.w.env.DB.prepare(`INSERT INTO moves (account, area, part, state, step, was, started) VALUES ('acc_ada', 'money', 'gen1-markets', 'back', 'send', '{"written":{"added":1,"sales":false,"changed":0,"removed":0,"fields":0,"gone":0}}', 1)`).run(); const m = await y.list(); assert.deepEqual([m.offer!.areas, m.offer!.show], [['money'], false]); assert.match(m.moves.find((z) => z.id === 'money')!.parts[0]!.note!, /kept/); assert.ok(!('fine' in m.moves.find((z) => z.id === 'money')!.parts[0]!));
});
test('Not now is so on every device, for good, and only for what they were shown', async () => {
  const x = await stage({ moves: 'diary:ask,photo:ask' }), hear = async (areas: Id[]) => { const r = await x.w.t.call(x.ada(), 'moves.later', { body: { areas } }); return r.ok && r.touched?.map((t) => `${t.space} ${t.kind}`); }; assert.deepEqual(await hear(['diary']), ['acc_ada connections'], 'and their other screens hear'); assert.equal((await x.list()).offer!.show, true, 'one they hadn’t been shown'); await Promise.all([x.later(['photo']), x.later(['diary', 'photo'])]); assert.deepEqual((await x.list()).offer, { areas: ['diary', 'photo'], show: false, notYet: ['files', 'weather', 'money', 'fitness', 'astra', 'chat'] });
  x.w.env.MOVES = ASK; assert.deepEqual([(await x.list()).offer!.show, (await x.list()).offer!.areas], [true, [...EVERY]]); await x.later(['files', 'weather', 'fitness']); assert.equal((await x.list()).offer!.show, false); assert.ok((await x.list()).moves.every((m) => m.state === 'offered')); await x.begin(); await x.pass(30 * MIN); assert.deepEqual(await x.states(), HERE, 'and it can still be brought');
});
test('only what’s on the page is begun, and what may not move is passed over', async () => {
  const x = await stage(); await x.begin(['photo', 'money', 'astra', 'chat']); await x.pass(MIN); assert.deepEqual([...new Set((await x.rows()).map((r) => r.area))], ['photo']); assert.deepEqual(await x.states(), { ...Object.fromEntries(EVERY.map((a) => [a, 'offered'])), photo: 'moved' });
  await assert.rejects(x.begin(['money', 'astra']), /That can’t be moved here yet/); x.w.actors.acc_ada = { ...x.ada(), gen1: undefined }; await assert.rejects(x.begin(['weather']), /Sign in to the older InFlite first/); x.w.actors.acc_ada = { ...x.ada(), gen1gone: true } as Actor; await assert.rejects(x.begin(['weather']), /has gone, so there’s nothing there to move/); assert.deepEqual([...new Set((await x.rows()).map((r) => r.area))], ['photo']);
});
test('it’s only for somebody signed in who has just shown it’s them, and never for an app or a key', async () => {
  const x = await stage(), body = { areas: ['photo'] as Id[] }, no = async (a: Actor) => { const r = await x.w.t.call(a, 'moves.begin', { body }); return r.ok ? 'ok' : r.error.code; }; assert.equal(await no({ ...x.ada(), fresh: false }), 'confirm'); for (const via of ['token', 'app'] as const) for (const fresh of [true, false]) { assert.notEqual(await no({ ...x.ada(), via, fresh, scopes: ['read', 'write'] } as unknown as Actor), 'ok', via); for (const r of [await x.w.t.call({ ...x.ada(), via, scopes: ['read', 'write'] } as unknown as Actor, 'moves.later', { body }), await x.w.t.call({ ...x.ada(), via, scopes: ['read', 'write'] } as unknown as Actor, 'moves.look', { params: { id: 'photo' } })]) assert.ok(!r.ok, via); } assert.deepEqual(await x.rows(), []);
});

test('what went back only because it might no longer move isn’t said to be here, is offered again by itself, and is brought alone', async () => {
  // (their reminders wait for notifications as everything else comes, and MOVES goes meanwhile: as going back a version has it)
  const x = await stage({ device: false }); await x.begin(); await x.pass(30 * MIN); const parts = async () => Object.fromEntries((await x.one('diary')).parts.map((p) => [p.id, p.state])), want = { 'gen1-people': 'moved', 'gen1-calendar': 'moved', 'gen1-notes': 'moved', 'gen1-reminders': 'offered' }, rest = ['money', 'astra', 'chat'], was = x.of('files').used;
  x.w.env.MOVES = ''; await x.visit(); await x.pass(10 * MIN); assert.deepEqual(await parts(), want); assert.deepEqual((await x.list()).offer, { areas: [], show: false, notYet: ['diary', ...rest] }, 'some of it’s still there, and nothing may come');
  x.w.env.MOVES = ASK; assert.deepEqual((await x.list()).offer, { areas: ['diary'], show: true, notYet: rest }); await x.w.t.ok(x.w.ada, 'push.on', { body: (await browser()).sub });
  await x.begin(['diary']); await x.pass(10 * MIN); assert.deepEqual(await x.states(), HERE); assert.deepEqual([(await x.list()).offer, x.of('files').used], [{ areas: [], show: false, notYet: rest }, was]); const all = await stage(); await all.begin(); await all.pass(HOUR); assert.deepEqual(x.live().map((i) => i.title).sort(), all.live().map((i) => i.title).sort(), 'once, and all of it');
  // (sent back by them, a part of it isn't put in front of them again)
  await x.goBack('diary'); await x.pass(HOUR); assert.deepEqual([(await x.list()).offer!.areas, (await x.list()).offer!.show], [['diary'], false]);
});
test('an area with some of it on its way back isn’t offered, and one whose rest is disconnected isn’t either', async () => {
  const x = await stage({ moves: 'diary:ask', device: false }), set = (part: string, state: string) => x.w.env.DB.prepare("UPDATE moves SET state = ?2, step = CASE ?2 WHEN 'moved' THEN 'done' ELSE 'send' END WHERE part = ?1").bind(part, state).run(); await x.begin(['diary']); await x.pass(10 * MIN);
  await set('gen1-reminders', 'back'); assert.deepEqual((await x.list()).offer!.areas, ['diary']); await set('gen1-notes', 'returning'); const { offer } = await x.list(); assert.deepEqual([offer!.areas, offer!.notYet.includes('diary')], [[], false]); await set('gen1-notes', 'moved');
  await x.w.env.DB.prepare("INSERT INTO connections (account, id, state, made) VALUES ('acc_ada', 'gen1-reminders', 'off', 1) ON CONFLICT DO UPDATE SET state = 'off'").run(); assert.deepEqual((await x.list()).offer!.areas, [], 'nothing would come of it');
});
test('with MOVES taken away as things are coming, what went back is still said to be there', async () => {
  const x = await stage(); x.core.down.add('files'); await x.begin(); await x.pass(3 * HOUR); assert.deepEqual(await x.states(), { ...HERE, files: 'waiting' }); x.core.down.clear(); x.w.env.MOVES = ''; await x.visit(); await x.pass(HOUR);
  const { moves, offer } = await x.list(); assert.ok(!moves.some((m) => m.id === 'files')); // (a photo that may no longer move goes back too, as it's kept the same in both)
  assert.deepEqual([offer, x.of('files').used], [{ areas: [], show: false, notYet: ['files', 'photo', 'money', 'astra', 'chat'] }, 0]); x.w.actors.acc_ada = { ...x.ada(), gen1: undefined }; assert.equal((await x.list()).offer, undefined, 'without a sign-in there, it can’t be told');
  const y = await stage(); await y.later(['photo']); y.w.env.MOVES = ''; assert.equal((await y.list()).offer, undefined, 'a “Not now” is nothing of theirs');
});

/* ---- what they'd disconnected ---- */
const OFF = 'Your notes: you disconnected them here, so they stay in the older InFlite.', shut = (x: Stage, id: string) => x.w.env.DB.prepare("INSERT INTO connections (account, id, state, made) VALUES ('acc_ada', ?1, 'off', 1) ON CONFLICT DO UPDATE SET state = 'off'").bind(id).run();
test('a part they’d disconnected is said to have stayed, wherever it’s stopped; connected again after going back, it isn’t', async () => {
  const first = await stage({ moves: 'diary:ask' }); await shut(first, 'gen1-notes'); await first.begin(['diary']); await first.pass(30 * MIN); const most = first.count(); assert.deepEqual((await first.one('diary')).left, [OFF]);
  for (let n = 1; n <= most; n++) { const x = await stage({ moves: 'diary:ask' }); await shut(x, 'gen1-notes'); x.stopAt(n); await x.begin(['diary']).catch(() => {}); await x.pass(1000); x.w.object('acc_ada').wake(); await x.pass(HOUR); const m = await x.one('diary'), p = m.parts.find((q) => q.id === 'gen1-notes')!; assert.deepEqual([m.state, m.left, p.note, p.here], ['moved', [OFF], 'You disconnected this, so nothing was brought.', undefined], `stopped at ${n}`); assert.equal(x.homes.get('gen1-notes'), true); }
  await first.goBack('diary'); await first.pass(HOUR); assert.equal((await first.one('diary')).state, 'offered'); await first.w.env.DB.prepare("UPDATE connections SET state = 'on' WHERE id = 'gen1-notes'").run(); await first.begin(['diary']); assert.deepEqual((await first.one('diary')).left, []); await first.pass(HOUR); const m = await first.one('diary'); assert.deepEqual([m.state, m.left, m.parts.every((p) => p.here === p.there && p.here !== undefined)], ['moved', [], true]);
});
test('connected again before it could be settled, it comes as any other does', async () => {
  const x = await stage({ moves: 'diary:ask' }), move = x.w.core['source.move']!; await shut(x, 'gen1-notes'); (x.w.core as Record<string, unknown>)['source.move'] = (c: { body: unknown }) => { if ((c.body as { closed: boolean }).closed) throw new Refused('source_down'); return (move as (c: unknown) => unknown)(c); }; await x.begin(['diary']); await x.pass(MIN);
  (x.w.core as Record<string, unknown>)['source.move'] = move; await x.w.env.DB.prepare("UPDATE connections SET state = 'on' WHERE id = 'gen1-notes'").run(); await x.pass(3 * HOUR); const m = await x.one('diary'); assert.deepEqual([m.state, m.left, m.parts.find((p) => p.id === 'gen1-notes')!.here], ['moved', [], 2]);
});
test('each of the others is said by its own name, and nothing is where the account there has gone', async () => {
  const x = await stage({ moves: 'diary:ask' }); for (const id of ['gen1-people', 'gen1-calendar', 'gen1-reminders']) await shut(x, id); await x.begin(['diary']); await x.pass(30 * MIN); assert.deepEqual((await x.one('diary')).left.sort(), ['Your calendar: you disconnected it here, so it stays in the older InFlite.', 'Your people: you disconnected them here, so they stay in the older InFlite.', 'Your reminders: you disconnected them here, so they stay in the older InFlite.']);
  const y = await stage({ moves: 'diary:ask' }); await y.begin(['diary']); y.w.actors.acc_ada = { ...y.ada(), gen1: undefined, gen1gone: true } as Actor; await y.pass(HOUR); assert.deepEqual((await y.one('diary')).left, []);
});

/* ---- how much there is ---- */
test('how much there is, asked of the older one itself: nothing’s begun or written by it, and what can’t be told isn’t said', async () => {
  const x = await stage(), g = older({ files: files_, fitness: training, weather: places_ } as never, { key: 'a key for tests' }), before = JSON.stringify(await x.rows()), look = (id: Id) => x.w.t.ok(x.ada(), 'moves.look', { params: { id } }); assert.deepEqual(await look('diary'), { parts: [{ id: 'gen1-people', there: 2 }, { id: 'gen1-calendar', there: 4 }, { id: 'gen1-notes', there: 2 }, { id: 'gen1-reminders', there: 4 }] });
  x.old.count['gen1-calendar'] = 480; assert.deepEqual((await look('diary')).parts.map((p) => p.id), ['gen1-people', 'gen1-notes', 'gen1-reminders'], 'more than one ask would say'); await x.w.env.DB.prepare("INSERT INTO connections (account, id, state, made) VALUES ('acc_ada', 'gen1-notes', 'off', 1)").run(); assert.deepEqual((await look('diary')).parts.map((p) => p.id), ['gen1-people', 'gen1-reminders'], 'nor what they’ve disconnected, which won’t come');
  x.w.env.GEN1 = g; x.w.actors.acc_ada = { ...x.ada(), gen1: await g.as('maya') } as Actor; const s = g.state('fitness') as Parameters<typeof training.add>[0]; for (let i = 0; i < 3; i++) await training.add(s, 'maya', { id: `r${i}`, start: Date.now() - (i + 2) * DAY, sport: 'ride', secs: 600, watts: 180, beats: 140, name: `Ride ${i}`, every: 10 } as never);
  assert.deepEqual(await look('fitness'), { parts: [{ id: 'activities', there: 3 }] }); const f = await look('files'); assert.deepEqual(f.parts, []); assert.ok(Number.isSafeInteger(f.size)); const p = await look('weather'); assert.equal(p.parts[0]!.id, 'places'); for (const id of ['photo', 'money', 'mail', 'chat', 'astra'] as const) assert.deepEqual(await look(id), { parts: [] }, id);
  x.w.actors.acc_ada = { ...x.ada(), gen1: { ...x.ada().gen1!, id: 'somebody-else' } }; for (const id of ['fitness', 'weather'] as const) await assert.rejects(look(id), id);
  const many = { signedIn: true, id: x.ada().gen1!.id, acts: [{ id: 'a' }], more: true }; x.w.env.GEN1 = { fetch: async () => Response.json(many) }; assert.deepEqual(await look('fitness'), { parts: [] }, 'there are more than it said'); assert.deepEqual([JSON.stringify(await x.rows()), x.asks, await x.states()], [before, [], Object.fromEntries(EVERY.map((a) => [a, 'offered']))]);
});
test('the older one down, or answering with something that isn’t an answer: that’s a refusal, and never nought', async () => {
  const x = await stage(), no = async (id: Id) => { const r = await x.w.t.call(x.ada(), 'moves.look', { params: { id } }); return r.ok ? JSON.stringify(r.body) : r.error.code; };
  for (const answer of [() => { throw new Error('down'); }, () => new Response('<html>', { status: 200 }), () => Response.json({}, { status: 502 }), () => Response.json({ signedIn: true, id: 'g1' }), () => Response.json({ signedIn: true, id: 'g1', acts: null, data: { places: null }, usage: { used: 'lots' } })]) { x.w.env.GEN1 = { fetch: async () => answer() }; for (const id of ['files', 'weather', 'fitness'] as const) assert.equal(await no(id), 'source_down', id); }
  x.w.env.GEN1 = { fetch: async () => Response.json({ error: 'no' }, { status: 401 }) }; for (const id of ['files', 'weather', 'fitness'] as const) assert.equal(await no(id), 'source_signed_out', id); x.old.before = () => { throw new Refused('source_down'); }; assert.equal(await no('diary'), 'source_down'); x.w.env.MOVES = ''; x.old.before = undefined; assert.equal(await no('diary'), '{"parts":[]}', 'and nothing’s asked for what may not move'); assert.deepEqual(await x.rows(), []);
});

/* ---- what it leaves behind ---- */
test('its own row is in no list and no count, starts nothing, and goes with the account', async () => {
  const x = await stage(); await x.later(['diary', 'photo']); const [row] = await x.rows(); assert.deepEqual([row!.area, row!.part, row!.state], ['offer', 'all', 'back']); assert.ok((await x.list()).moves.every((m) => m.state === 'offered' && !m.canGoBack)); assert.deepEqual((await goingOn(x.w.env, 'acc_ada', x.ada())).filter((n) => n.startsWith('move:')), []); await x.visit(); await x.pass(DAY); assert.equal((await x.rows()).length, 1); assert.deepEqual(x.asks, []);
  assert.deepEqual((await x.w.t.ok(testActor({ account: 'acc_inflite', via: 'system' }), 'live.older')).rest.filter((r) => r.what === 'moves'), []); await x.w.t.ok({ ...x.ada(), via: 'system' }, 'live.remove'); await x.w.t.settled(); await x.pass(MIN); assert.deepEqual(await x.rows(), []);
});
test('a version from before this finds nothing it can’t go on with', async () => {
  // (2.5.2 knows a state and a step, and of what was asked only `quiet`, `without`, `step` and `anyway`)
  const x = await stage(); x.core.slow.fitness = true; await x.begin(); await x.pass(MIN); const STATES = ['waiting', 'moving', 'moved', 'returning', 'back', 'stuck']; for (const r of await x.rows()) { assert.ok(STATES.includes(r.state)); const { all: _, ...known } = wasOf(r).asked ?? {}; assert.deepEqual(known, {}, `${r.area}: nothing it would take for a press`); }
  const [held] = await x.rows('files'); assert.deepEqual([held!.state, held!.step], ['waiting', 'send'], 'held files are, to it, only waiting at the start');
  // (as it would find it: the press for everything isn't one it knows)
  await x.w.env.DB.prepare("UPDATE moves SET was = json_remove(was, '$.asked.all')").run(); x.core.slow.fitness = false; await x.pass(HOUR); assert.deepEqual([(await x.one('files')).state, (await x.one('fitness')).parts[0]!.needs, x.of('fitness').used], ['moved', 'switch', 0]);
});
