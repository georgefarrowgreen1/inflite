// What has to come (`must`, in MOVES): it begins as they come in, goes by itself to the end, loses nothing on the way and says what stays; nobody
// has a way to say no; they're told of it once, on whichever device; and somebody with nothing there never hears of it.
import { after, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, AnswerOf, MoveId } from '@inflite/contract';
import { movers } from '../src/moving.ts'; import { chatWith } from '../src/moves/chat.ts';
import { ASK, EVERY, stage, type Stage } from './all-there.ts'; import { DAY, HOUR, MIN } from './older.ts'; import { browser, stub, world } from './stand.ts';

const real = { ...movers }; after(() => { Object.assign(movers, real); });
const MUST = EVERY.map((a) => `${a}:must`).join(), HERE = Object.fromEntries(EVERY.map((a) => [a, 'moved'])), go = async (x: Pick<Stage, 'w' | 'ada'>, areas: readonly MoveId[] = EVERY, a: Actor = x.ada()) => x.w.t.ok(a, 'moves.go', { body: { areas: [...areas] } });
const no = async (x: Pick<Stage, 'w' | 'ada'>, id: MoveId, a: Actor = x.ada()) => { const r = await x.w.t.call(a, 'moves.back', { params: { id } }); return r.ok ? 'done' : r.error.message; };

/* ---- going by itself ---- */
test('it begins as they come in, and goes to the end with nothing pressed; and nobody can send it back', async () => {
  const x = await stage({ moves: MUST }); assert.deepEqual((await x.list()).must, { areas: [...EVERY], show: true }); await x.visit(); await x.pass(30 * MIN); assert.deepEqual(await x.states(), HERE);
  const l = await x.list(); assert.ok(l.moves.every((m) => !m.canGoBack)); assert.deepEqual([l.offer?.areas ?? [], l.offer?.show ?? false], [[], false]); assert.match(await no(x, 'files'), /kept here now/); await x.pass(HOUR); assert.deepEqual(await x.states(), HERE);
});
test('they’re told once, whichever device it’s on; and again only of something that’s come to it since', async () => {
  const x = await stage({ moves: 'photo:must,weather:must' }); await x.visit(); assert.equal((await x.list()).must!.show, true); await go(x, ['photo', 'weather']); assert.deepEqual((await x.list()).must, { areas: ['photo', 'weather'], show: false }); await x.pass(HOUR); assert.equal((await x.list()).must!.show, false);
  x.w.env.MOVES = 'photo:must,weather:must,files:must'; assert.deepEqual((await x.list()).must, { areas: ['files', 'photo', 'weather'], show: true }); await go(x, ['files']); assert.equal((await x.list()).must!.show, false);
});
test('going on begins what hadn’t, and once; it needs no passkey; and what’s asked for is only what has to come', async () => {
  const x = await stage({ moves: 'photo:must,weather:ask' }); const a = { ...x.ada(), fresh: false }; const { moves } = await go(x, ['photo', 'weather'], a); await go(x, ['photo', 'weather'], a); assert.equal(moves.find((m) => m.id === 'photo')!.state, 'moving'); await x.pass(MIN); assert.deepEqual(await x.states(), { photo: 'moved', weather: 'offered' }); assert.equal(x.of('photo').used, 1);
});
test('today’s three are as they were: asked, it’s only offered; and nothing is said to have to come', async () => {
  const x = await stage(); await x.visit(); await x.pass(MIN); const l = await x.list(); assert.equal(l.must, undefined); assert.ok(l.moves.every((m) => m.state === 'offered')); const y = await stage({ moves: 'photo:all' }); await y.visit(); await y.pass(MIN); assert.deepEqual([(await y.list()).must, (await y.one('photo')).state, (await y.one('photo')).canGoBack], [undefined, 'moved', true]);
});

test('Astra can be made to come: they’re told of it with the rest, and it goes once their Fitness is here', async () => {
  const x = await stage({ moves: 'fitness:must,astra:must' }); x.w.core['astra.new'] = () => ({ astra: 'older', fitness: 'older' }); assert.deepEqual((await x.list()).must, { areas: ['fitness', 'astra'], show: true }); await x.visit(); await x.pass(HOUR); assert.deepEqual(await x.states(), { fitness: 'moved', astra: 'moved' }); assert.match(await no(x, 'fitness'), /kept here now/); assert.match(await no(x, 'astra'), /kept here now/);
});
test('a version that can’t move Astra tells nobody that it’s on its way', async () => {
  const { astra } = movers; delete movers.astra; const x = await stage({ moves: 'photo:must,astra:must' }); assert.deepEqual((await x.list()).must, { areas: ['photo'], show: true }); await x.visit(); await x.pass(HOUR); assert.deepEqual((await x.list()).moves.map((m) => m.id), ['photo']); assert.equal((await x.one('photo')).state, 'moved'); movers.astra = astra;
});

/* ---- somebody part of the way ---- */
test('whatever somebody had done before, they’re taken through what’s left: “Not now”, some of it moved, some sent back, one waiting for them and one stopped', async () => {
  const x = await stage({ device: false }); await x.later([...EVERY]); await x.begin(['photo']); await x.pass(MIN); await x.goBack('photo'); await x.pass(MIN); await x.begin(['weather']); await x.pass(MIN); assert.equal((await x.one('weather')).state, 'moved');
  x.core.says.fitness = () => ({ differs: ['No.'], left: ['No.'] }); await x.begin(['fitness']); await x.pass(MIN); assert.equal((await x.one('fitness')).parts[0]!.needs, 'switch'); x.core.says.files = () => ({ stuck: 1, left: ['One.'], next: null }); await x.begin(['files']); await x.pass(MIN); assert.equal((await x.one('files')).state, 'stuck');
  x.core.says.files = (b) => b.without ? undefined : { stuck: 1, left: ['One.'], next: null }; x.w.env.MOVES = MUST; assert.deepEqual((await x.list()).must, { areas: [...EVERY], show: true }); await x.visit(); await x.pass(30 * MIN); assert.deepEqual({ ...await x.states(), diary: 'moved' }, HERE);
  assert.deepEqual([x.of('photo').used, x.of('weather').used, x.of('fitness').used, x.of('files').used], [2, 1, 1, 1]); assert.deepEqual((await x.one('diary')).parts.filter((p) => p.state !== 'moved').map((p) => [p.name, p.needs]), [['Reminders', 'notify']]);
  // (and on it goes once they've a device that can be told)
  await x.w.t.ok(x.w.ada, 'push.on', { body: (await browser()).sub }); await x.pass(MIN); assert.equal((await x.one('diary')).state, 'moved');
});
test('or they say to move their reminders without', async () => {
  const x = await stage({ moves: 'diary:must', device: false }); await x.visit(); await x.pass(MIN); assert.equal((await x.one('diary')).state, 'waiting'); await x.press('diary', { quiet: true }); await x.pass(MIN); assert.equal((await x.one('diary')).state, 'moved');
});
test('and that’s remembered: going on, once something has stopped, doesn’t ask them again', async () => {
  const x = await stage({ moves: 'diary:must', device: false }); await x.visit(); await x.pass(MIN); await x.press('diary', { quiet: true }); await x.w.env.DB.prepare("UPDATE moves SET state = 'stuck', step = 'read' WHERE area = 'diary' AND part = 'gen1-reminders'").run(); await go(x, ['diary']); await x.pass(MIN); const p = (await x.one('diary')).parts.find((y) => y.id === 'gen1-reminders')!; assert.deepEqual([p.state, p.needs], ['moved', undefined]);
});
test('one they’d paused goes on, and one they’d disconnected stays there and says so', async () => {
  const x = await stage({ moves: '' }); await x.visit(); await x.pass(MIN); await x.w.t.ok(x.ada(), 'connections.set', { params: { id: 'gen1-notes' }, body: { paused: true } }); await x.w.t.ok(x.ada(), 'connections.end', { params: { id: 'gen1-people' }, query: { keep: '1' } }); await x.pass(MIN);
  x.w.env.MOVES = 'diary:must'; await x.visit(); await x.pass(HOUR); const m = await x.one('diary'); assert.equal(m.state, 'moved'); assert.deepEqual(m.left, ['Your people: you disconnected them here, so they stay in the older InFlite.']); assert.equal(x.here('document').length, 2);
});

/* ---- nothing lost, and nothing in the way ---- */
test('stopped anywhere, coming in again is enough: each thing’s here once and all of it, somebody’s who had it all waiting or stopped as well', async () => {
  const seen = (x: Stage) => x.live().map((i) => `${i.type} ${i.title}${i.alert ? ' rings' : ''} ${i.source}`).sort(), before = async (x: Stage) => { x.core.says.fitness = () => ({ differs: ['No.'], left: ['No.'] }); x.core.says.files = (b) => b.without ? undefined : { stuck: 1, left: ['One.'], next: null }; await x.begin(['fitness', 'files']); await x.pass(MIN); x.w.env.MOVES = MUST; };
  for (const [begun, step] of [[false, 9], [true, 7]] as const) {
    const first = await stage({ moves: begun ? ASK : MUST }); if (begun) await before(first); const from = first.count(); await first.visit(); await first.pass(30 * MIN); const want = seen(first), most = first.count() - from; assert.deepEqual(await first.states(), HERE); assert.ok(most > 60, String(most));
    for (let n = 1; n <= most; n += step) {
      const x = await stage({ moves: begun ? ASK : MUST }); if (begun) await before(x); x.stopAt(n); await x.visit().catch(() => {}); await x.pass(1000); x.w.object('acc_ada').wake(); await x.visit(); await x.pass(30 * MIN); assert.deepEqual([await x.states(), seen(x)], [HERE, want], `${begun}, stopped at ${n}`); for (const a of EVERY.slice(1)) assert.deepEqual([x.of(a).copied, x.of(a).used, x.of(a).back], [x.all(a), 1, 0], `${n}: ${a}`);
    }
  }
});
test('what comes out differently is used here all the same, and is said; what can’t be read is left there, and is said', async () => {
  const off = 'Your form today comes out at 3 here and 9 in the older one.', x = await stage({ moves: MUST }); x.core.says.fitness = () => ({ differs: [off], left: [off] }); x.core.says.files = (b) => ({ stuck: 1, left: ['“Old.mov” couldn’t be read there.'], next: null, ...b.without ? { state: 'on' } : {} }); await x.visit(); await x.pass(30 * MIN);
  assert.deepEqual(await x.states(), HERE); assert.deepEqual([(await x.one('fitness')).left, (await x.one('files')).left], [[`As it came across: ${off}`], ['“Old.mov” couldn’t be read there.']]); const f = x.asks.filter((b) => b.area === 'files').map((b) => !!b.without); assert.equal(f.indexOf(true) > 0, true, 'only once it’s known that some of it won’t come'); assert.ok(x.asks.every((b) => !b.agreed));
});
test('training whose counts don’t agree isn’t used here: it says so, and is tried again by itself until they do', async () => {
  const x = await stage({ moves: 'fitness:must' }); x.core.says.fitness = () => ({ parts: [{ id: 'activities', name: 'activities', there: 6, here: 5 }] }); await x.visit(); await x.pass(DAY); const m = await x.one('fitness'); assert.deepEqual([m.state, m.parts[0]!.note, x.of('fitness').used], ['stuck', 'The numbers here and in the older InFlite don’t agree yet, so your training is still kept there.', 0]); assert.ok(x.asks.length > 4);
  x.core.says.fitness = undefined; await x.pass(7 * HOUR); assert.deepEqual([(await x.one('fitness')).state, x.of('fitness').used], ['moved', 1]);
});
test('what the older one says has gone is kept, however much of it, and they’re told how many', async () => {
  const x = await stage({ moves: '' }); await x.visit(); await x.pass(MIN); for (const p of ['maya', 'tom']) x.old.drop('gen1-people', p); x.w.env.MOVES = 'diary:must'; await x.visit(); await x.pass(HOUR); const p = (await x.one('diary')).parts.find((y) => y.id === 'gen1-people')!; assert.deepEqual([p.state, p.needs, p.note, x.here('person')], ['moved', undefined, '2 people the older InFlite no longer has have been kept here.', ['maya', 'tom']]);
});
test('one that stops holds up none of the others, is tried again by itself, and is said to them once a day has gone', async () => {
  const x = await stage({ moves: MUST }); let bad = true; x.core.says.photo = () => bad ? { stuck: 1, left: ['Your photo changed as it was read.'], next: null } : undefined; await x.visit(); await x.pass(30 * MIN); assert.deepEqual(await x.states(), { ...HERE, photo: 'stuck' }); const n = x.asks.filter((b) => b.area === 'photo').length; await x.pass(26 * HOUR); assert.ok(x.asks.filter((b) => b.area === 'photo').length > n + 3); assert.equal((await x.one('photo')).state, 'stuck');
  bad = false; await x.pass(7 * HOUR); assert.deepEqual(await x.states(), HERE); assert.equal((await x.one('photo')).parts[0]!.note, undefined);
});
test('and only one notice is sent of it, however often it’s tried', async () => {
  const x = await stage({ moves: 'fitness:must' }); x.core.says.fitness = () => ({ stuck: 1, left: ['Your plan couldn’t be read there.'] }); await x.visit(); await x.pass(HOUR); assert.equal((await x.one('fitness')).state, 'stuck'); await x.pass(4 * DAY); assert.ok(x.asks.length > 12); assert.deepEqual(x.rung().filter((t) => /needs a look/.test(t)), ['Moving your training needs a look']);
});
test('while the older one is away it waits, and goes on when it’s back; signed out there, it says so, and goes on by itself once they’re in', async () => {
  const x = await stage({ moves: MUST }); x.core.down.add('all'); await x.visit(); await x.pass(HOUR); assert.equal((await x.one('files')).state, 'waiting'); x.core.down.clear(); await x.pass(8 * HOUR); assert.deepEqual(await x.states(), HERE);
  const y = await stage({ moves: 'photo:must' }), { gen1, ...out } = x.ada(); y.w.actors.acc_ada = out as Actor; await y.visit(); await y.pass(MIN); const l = await y.list(); assert.deepEqual([l.moves.length, l.must], [0, { areas: ['photo'], show: true, sign: true }]); await go(y, ['photo']); assert.deepEqual((await y.list()).must, { areas: ['photo'], show: false, sign: true });
  y.w.actors.acc_ada = { ...out, gen1 } as Actor; await y.visit(); await y.pass(MIN); assert.deepEqual(await y.states(), { photo: 'moved' }); assert.equal((await y.list()).must!.sign, undefined);
});
test('taken away again, what hadn’t moved goes back by itself, and what had stays', async () => {
  const x = await stage({ moves: MUST }); x.core.slow.fitness = true; await x.visit(); await x.pass(10 * MIN); x.w.env.MOVES = ''; await x.visit(); await x.pass(HOUR); const s = await x.states(); assert.deepEqual([s.diary, s.weather, s.fitness ?? 'offered', s.files ?? 'offered'], ['moved', 'moved', 'offered', 'offered']); assert.equal((await x.list()).must, undefined);
});

/* ---- who never sees it ---- */
test('somebody whose account there was only made for them never hears of it, though it holds what they’ve made here: it’s all kept here by itself, and nothing’s asked of them', async () => {
  const quiet = { moves: [] }, made = (x: Stage) => { x.w.actors.acc_ada = { ...x.ada(), gen1made: true }; return x; }, nobody = made(await stage({ moves: MUST, empty: true, device: false })); assert.deepEqual(await nobody.list(), quiet); await nobody.visit(); await nobody.pass(HOUR); assert.deepEqual(await nobody.list(), quiet);
  // (one of each kind is there, as whatever's made here before it has moved is given to it. No device of theirs can ring, here or there)
  const x = made(await stage({ moves: MUST, device: false })); assert.deepEqual(await x.list(), quiet);
  for (const ms of [0, MIN, HOUR, DAY, 7 * DAY]) { await x.visit(); await x.pass(ms); assert.deepEqual(await x.list(), quiet, `after ${ms}`); } assert.ok((await x.rows()).filter((r) => r.area !== 'offer').every((r) => r.state === 'moved'), JSON.stringify((await x.rows()).map((r) => [r.part, r.state, r.note]))); assert.ok(!x.rung().some((t) => /^Moving your/.test(t)));
  // (nor of what stops: it's tried again, and what they made is here whether or not it has moved)
  const y = made(await stage({ moves: MUST })); y.core.says.files = () => ({ stuck: 1, left: ['One.'], next: null }); y.core.down.add('photo'); await y.visit(); await y.pass(3 * DAY); assert.deepEqual(await y.list(), quiet); assert.ok(!y.rung().some((t) => /^Moving your/.test(t))); y.core.down.clear(); await y.pass(DAY); await y.visit(); await y.pass(HOUR); assert.equal(y.of('photo').used, 1);
});
test('nor somebody who came from there and never kept anything in it, once that’s known; until it is, they’re told', async () => {
  const x = await stage({ moves: 'diary:must', empty: true, device: false }); assert.equal((await x.list()).must!.show, true); await x.visit(); await x.pass(HOUR); assert.equal((await x.list()).must!.show, false);
  // (or it was known already, from when it was only offered)
  const y = await stage({ moves: 'diary:ask', empty: true }); await y.visit(); await y.pass(MIN); assert.deepEqual((await y.list()).moves, []); y.w.env.MOVES = 'diary:must'; assert.equal((await y.list()).must!.show, false);
});

/* ---- the owner ---- */
test('the owner’s goes as anybody’s does, and there’s no going back for them either', async () => {
  const x = await stage({ moves: MUST, role: 'owner' }); await x.visit(); await go(x); await x.pass(30 * MIN); const l = await x.list(); assert.deepEqual(await x.states(), HERE); assert.ok(l.moves.every((m) => !m.canGoBack)); assert.match(await no(x, 'photo'), /kept here now/); await x.pass(HOUR); assert.deepEqual([await x.states(), l.must!.show], [HERE, false]);
});
type Crossing = AnswerOf<'mail.crossing'>;
async function mailbox(o: Partial<Crossing> = {}, role: Actor['role'] = 'owner') {
  let slices = 2; const now = { state: 'none', counts: [{ what: 'Conversations', there: 9, here: 9 }], same: true, stuck: [], problem: null, waiting: 0, switched: null, direct: null, old: null, told: false, loud: 0, left: [], ...o } as Crossing, did: string[] = []; let also = (_: string) => {};
  const w = await world({ mail: { 'mail.cross': (c) => { const { do: what } = c.body as unknown as { do: string }; if (what !== 'look') did.push(what); if (what === 'copy') now.state = 'copying'; if (what === 'carry' && now.state === 'copying' && !--slices) now.state = 'copied'; if (what === 'switch') now.state = 'on'; also(what); return now; } } }); w.env.MOVES = 'mail:must'; w.actors.acc_ada = { ...w.ada, role, gen1: { id: 'g1', cookie: 'c' } }; const a = w.actors.acc_ada;
  await w.t.ok({ ...a, via: 'system' }, 'live.sync'); return { w, now, did, a, does: (f: (what: string) => void) => { also = f; }, list: () => w.t.ok(a, 'moves.list') };
}
test('the mailbox is the owner’s alone: used here by itself once it’s all here and the same, but for the few that couldn’t come, and what’s left is the rule', async () => {
  const at = async (x: Awaited<ReturnType<typeof mailbox>>) => { const [m] = (await x.list()).moves; return [m!.state, m!.parts[0]!.needs]; }; const x = await mailbox(); await x.w.pass(HOUR); assert.deepEqual([await at(x), x.did], [['moved', 'rule'], ['copy', 'carry', 'carry', 'switch']]);
  const y = await mailbox({ stuck: [{ what: 'A photo', why: 'its copy isn’t the same' }] }); await y.w.pass(HOUR); assert.deepEqual([await at(y), y.did], [['moved', 'rule'], ['copy', 'carry', 'carry', 'switch']], 'one message doesn’t hold up the rest'); const z = await mailbox({}, 'member'); await z.w.pass(HOUR); assert.deepEqual([(await z.list()).moves, (await z.list()).must, z.did], [[], undefined, []]);
});
test('a switch that only met something passing is asked for again by itself, and nobody has to press it', async () => {
  const x = await mailbox(), away = 'A message is still being sent by the older InFlite.'; let refusals = 2; x.now.told = true; x.does((what) => { if (what === 'switch') { const no = refusals-- > 0; x.now.problem = no ? away : null; if (no) x.now.state = 'copied'; } });
  await x.w.pass(HOUR); await x.w.pass(2 * DAY); assert.deepEqual([(await x.list()).moves[0]!.state, x.did], ['moved', ['copy', 'carry', 'carry', 'switch', 'switch', 'switch']]);
});
test('and one that waited for a message that was still to come goes once it has', async () => {
  const x = await mailbox({ waiting: 1 }); await x.w.pass(2 * DAY); assert.equal((await x.list()).moves[0]!.state, 'waiting'); assert.ok(!x.did.includes('switch'));
  x.now.waiting = 0; await x.w.pass(DAY); assert.deepEqual([(await x.list()).moves[0]!.state, x.did.filter((d) => d === 'switch')], ['moved', ['switch']]);
});

/* ---- chats: everyone's, at the same moment ---- */
async function chats() {
  const w = await world(), none = { friends: 1, asks: 0, blocked: 0, groups: 0, people: 0, messages: 4, marks: 0, files: 0, unread: 0 }, chat = { home: 'gen1' as 'gen1' | 'here', missing: ['Tom'] as string[], homes: [] as unknown[], late: false }, old = { id: 'g', cookie: 'c', bearer: 'b' }; w.env.MOVES = 'chat:must'; movers.chat = chatWith({ quiet: async () => true, wake: async () => true });
  const maya = { ...w.ada, account: 'acc_maya', name: 'Maya', access: 'ses_maya', role: 'owner', gen1: old } as Actor, ada = { ...w.ada, gen1: old } as Actor, gus = { ...w.ada, account: 'acc_gus', name: 'Gus', access: 'ses_gus', role: 'guest', gen1: old } as Actor; for (const a of [maya, ada, gus]) w.actors[a.account] = a;
  w.env.CHAT = stub({ 'chat.bring': () => ({ home: chat.home, state: 'checked', next: null }), 'chat.moving': (c) => ({ home: chat.home, state: 'checked', there: none, here: none, apart: [], ...c.actor!.role === 'owner' ? { everyone: { ready: 3 - chat.missing.length, missing: chat.missing } } : {} }),
    'chat.home': (c) => { const b = c.body as unknown as { home: 'gen1' | 'here'; may: string; anyway?: true }; assert.equal(c.actor!.role, 'owner'); chat.homes.push(b); chat.home = b.home; return { home: b.home, accounts: ['acc_ada', 'acc_maya', 'acc_gus'] }; } });
  const list = async (a: Actor) => (await w.t.ok(a, 'moves.list')).moves.find((m) => m.id === 'chat')!, visit = (a: Actor) => w.t.ok({ ...a, via: 'system' }, 'live.sync'); return { w, chat, maya, ada, gus, list, visit };
}
test('chats are copied as each comes in, and everyone’s move by themselves once nobody’s missing, and not before', async () => {
  const x = await chats(); for (const a of [x.ada, x.gus, x.maya]) await x.visit(a); await x.w.pass(DAY); assert.deepEqual([x.chat.homes, (await x.list(x.ada)).state, (await x.list(x.maya)).parts[0]!.note], [[], 'waiting', '2 of 3 are ready. Still to come: Tom. Everyone’s move by themselves once nobody’s missing, or as soon as you say so.']); assert.match((await x.list(x.ada)).parts[0]!.note!, /once everyone’s are here/); assert.equal((await x.w.t.ok(x.gus, 'moves.list')).must!.show, true, 'a guest has chats too');
  x.chat.missing = []; await x.w.pass(DAY); assert.deepEqual(x.chat.homes, [{ home: 'here', may: 'all' }]); for (const a of [x.ada, x.gus, x.maya]) assert.equal((await x.list(a)).state, 'moved'); await x.w.pass(3 * DAY); assert.equal(x.chat.homes.length, 1); movers.chat = real.chat;
});
test('the owner may still move everyone’s without whoever’s missing, and nobody sends them back', async () => {
  const x = await chats(); for (const a of [x.maya, x.ada]) await x.visit(a); await x.w.pass(HOUR); const m = await x.list(x.maya); assert.deepEqual([x.chat.home, m.parts[0]!.needs], ['gen1', 'switch']); await x.w.t.ok(x.maya, 'moves.start', { params: { id: 'chat' }, body: { step: 'switch', anyway: true } }); await x.w.pass(HOUR); assert.equal(x.chat.home, 'here');
  assert.equal((await x.list(x.maya)).canGoBack, false); const r = await x.w.t.call(x.maya, 'moves.back', { params: { id: 'chat' } }); assert.match(r.ok ? '' : r.error.message, /kept here now/); assert.equal(x.chat.home, 'here'); movers.chat = real.chat;
});

/* ---- afterwards ---- */
test('training goes on being looked at each hour, for somebody who never opens either: what the older one gets from Garmin or Strava comes that way', async () => {
  const x = await stage({ moves: 'fitness:must' }); await x.visit(); await x.pass(MIN); assert.equal((await x.one('fitness')).state, 'moved'); const n = x.asks.length; await x.pass(DAY); assert.ok(x.asks.length - n >= 23, String(x.asks.length - n));
});
