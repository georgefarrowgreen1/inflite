// Everyone's chats: each person's copy goes on by itself, everyone's change over at once and back, and the older Chat goes quiet only
// for someone who'd be told here. (Chat, and the first generation's notices, are small enough here to see through.)
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { readdirSync, readFileSync } from 'node:fs';
import { Refused, type Actor, type AnswerOf, type Call } from '@inflite/contract'; import { iso } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts';
import { lay, movers, rowsIn, wasOf } from '../src/moving.ts'; import { ASKS, chatWith } from '../src/moves/chat.ts'; import { canTell } from '../src/moves/diary.ts';
import { browser, stub, world } from './stand.ts';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, none = { friends: 0, asks: 0, blocked: 0, groups: 0, people: 0, messages: 0, marks: 0, files: 0, unread: 0 };
const old = { id: 'g', cookie: 'c', bearer: 'b' }, ada = testActor({ account: 'acc_ada', gen1: old }), tom = testActor({ account: 'acc_tom', name: 'Tom', access: 'ses_tom', gen1: old }), maya = testActor({ account: 'acc_maya', name: 'Maya', access: 'ses_maya', role: 'owner', gen1: old });
type Copy = { state: AnswerOf<'chat.moving'>['state']; /** messages there and here */ there: number; here: number; /** how many it brings at a time */ by: number; /** friends there */ friends?: number; trouble?: string; /** when to ask again, in ms, or not at all */ wait?: number | null; apart?: AnswerOf<'chat.moving'>['apart'] };
const quietly = async (f: () => Promise<unknown>) => { const was = console.error, said: string[] = []; console.error = (x: string) => { said.push(x); }; try { await f(); } finally { console.error = was; } return said; };

/** Maya runs InFlite; Ada and Tom have chats with her. All three have the older Chat. */
async function stage(moves: string | null = 'chat:all') {
  const w = await world(), chat = { home: 'gen1' as 'gen1' | 'here', since: 0, down: false, copies: new Map<string, Copy>(), missing: ['Tom'] as string[], tell: [] as object[], anyway: [] as unknown[], calls: [] as Call[] }; if (moves !== null) w.env.MOVES = moves; for (const a of [ada, tom, maya]) w.actors[a.account] = { ...a };
  const copy = (a: string) => { let c = chat.copies.get(a); if (!c) chat.copies.set(a, c = { state: 'new', there: 30, here: 0, by: 10 }); return c; }, up = () => { if (chat.down) throw new Refused('source_down', 'Chat is down'); };
  w.env.CHAT = stub({
    'chat.bring': (c) => { up(); const x = copy(c.actor!.account); assert.ok(c.actor!.gen1, 'asked as the person, with their way into the older Chat'); if (chat.home === 'here' && w.now() - chat.since > 35 * DAY) return { home: chat.home, state: x.state, next: null };
      if (x.state !== 'failed') { x.here = Math.min(x.there, x.here + x.by); x.state = x.here < x.there ? 'copying' : 'checked'; } const tell = chat.home === 'here' ? chat.tell.splice(0) : [];
      return { ok: true, body: { home: chat.home, state: x.state, next: x.wait === null ? null : iso(w.now() + (x.wait ?? (x.state === 'copying' ? 0 : 10 * MIN))) }, touched: [{ space: c.actor!.account, kind: 'chat' }], tell }; },
    'chat.moving': (c) => { up(); const x = copy(c.actor!.account); return { home: chat.home, ...(chat.home === 'here' ? { since: iso(chat.since) } : {}), state: x.state, there: x.state === 'new' ? null : { ...none, messages: x.there, friends: x.friends ?? 0 }, here: x.state === 'new' ? null : { ...none, messages: x.here }, apart: x.apart ?? [], ...(x.trouble ? { trouble: x.trouble } : {}), ...(c.actor!.role === 'owner' ? { everyone: { ready: 3 - chat.missing.length, missing: chat.missing } } : {}) }; },
    'chat.home': (c) => { up(); const b = c.body as unknown as { home: 'gen1' | 'here'; may: string; anyway?: true }; assert.equal(c.actor!.role, 'owner'); if (b.home === 'here') { chat.anyway.push(b.anyway); if (b.may !== 'all') throw new Refused('cannot', 'Only your own chats can be brought across so far.'); if (chat.missing.length && !b.anyway) throw new Refused('cannot', `${chat.missing.join(' and ')} hasn’t opened the new InFlite yet. What’s sent to them would wait 30 days, and no longer.`); }
      if (chat.home === b.home) return { home: chat.home, accounts: [] }; chat.home = b.home; if (b.home === 'here') chat.since = w.now(); const accounts = [...chat.copies.keys(), 'acc_new']; return { ok: true, body: { home: chat.home, accounts }, touched: accounts.map((space) => ({ space, kind: 'chat' })) }; },
  }, chat.calls);
  /** the first generation's notices: who has them on there. `no`: it isn't answering */
  const older = { on: new Set([ada, tom, maya].map((a) => a.account)), no: false, asks: [] as string[] };
  movers.chat = chatWith({
    async quiet(env, _d, a) { older.asks.push(`quiet ${a.account}`); const r = (await rowsIn(env, a.account, 'chat'))[0]!; if (wasOf(r).hushed) return true; if (older.no || !await canTell(env, a.account)) return false; older.on.delete(a.account); await lay(env, r, { older: { messages: true }, hushed: true }).run(); return true; },
    async wake(env, _d, a) { older.asks.push(`wake ${a.account}`); if (older.no) return false; older.on.add(a.account); await lay(env, (await rowsIn(env, a.account, 'chat'))[0]!, { older: null, hushed: null }).run(); return true; },
  });
  const visit = (a: Actor) => w.t.ok({ ...a, via: 'system' }, 'live.sync'), list = async (a: Actor) => (await w.t.ok(a, 'moves.list')).moves.find((m) => m.id === 'chat'), asked = (a?: Actor, r: string = 'chat.bring') => chat.calls.filter((c) => c.route === r && (!a || c.actor!.account === a.account)).length;
  return { w, chat, copy, older, visit, list, asked, part: async (a: Actor) => (await list(a))!.parts[0]!, row: async (a: Actor) => (await rowsIn(w.env, a.account, 'chat'))[0], device: async (a: Actor, at = a.account) => { const b = await browser(`https://fcm.googleapis.com/fcm/send/${at}`); await w.t.ok(a, 'push.on', { body: b.sub }); return b; },
    /** everyone's copied, and nobody's missing */ async all() { for (const a of [ada, tom, maya]) await visit(a); await w.pass(MIN); chat.missing = []; }, start: async (a: Actor, body: object = {}) => { const r = await w.t.call(a, 'moves.start', { params: { id: 'chat' }, body }); await w.t.settled(); return r; }, back: async (a: Actor) => { const r = await w.t.call(a, 'moves.back', { params: { id: 'chat' } }); await w.t.settled(); return r; } };
}
type Stage = Awaited<ReturnType<typeof stage>>;
const switched = async (x: Stage) => { await x.all(); const r = await x.start(maya, { step: 'switch' }); assert.ok(r.ok, JSON.stringify(r)); await x.w.pass(MIN); }, /** (asked four times a day, so that a month of it is soon over) */ days = async (x: Stage, n: number) => { for (const c of x.chat.copies.values()) c.wait = 6 * HOUR; for (let i = 0; i < n; i++) await x.w.pass(DAY); }, said = (r: { ok: boolean }) => (r as { error?: { code: string; message: string } }).error;

/** The same, for whoever these are. `ready`: once they're copied, and before they've moved. */
const switchedFrom = async (x: Stage, ready: () => Promise<void>, who: Actor[]) => { for (const a of who) await x.visit(a); await x.w.pass(MIN); x.chat.missing = []; await ready(); const r = await x.start(maya, { step: 'switch' }); assert.ok(r.ok, JSON.stringify(r)); await x.w.pass(MIN); };

/* ---- the copy ---- */
test('someone’s chats are copied as they open InFlite, counted, and go on being kept in step with nobody there', async () => {
  const x = await stage(); await x.visit(ada); assert.equal((await x.list(ada))!.state, 'moving'); await x.w.pass(MIN); const m = (await x.list(ada))!; assert.deepEqual([m.state, m.canGoBack, m.parts[0]!.there, m.parts[0]!.here, m.parts[0]!.note, m.parts[0]!.needs], ['waiting', false, 30, 30, 'Your chats are here and ready. Everyone’s move at the same moment, when whoever runs InFlite says so.', undefined]);
  const n = x.asked(ada); await x.w.pass(HOUR); assert.equal(x.asked(ada) - n, 6, 'every ten minutes'); assert.equal(x.asked(tom), 0, 'and nobody’s who hasn’t come'); assert.deepEqual(x.older.asks, [], 'the older Chat tells them, still');
});
test('what it brings is on their screens straight away, and what’s to be told goes to their devices', async () => {
  const x = await stage(), b = await x.device(ada); await switched(x); const s = x.w.socket('acc_ada', 'ses_1'); x.w.out.length = 0; x.chat.tell.push({ account: 'acc_ada', title: 'Tom', body: 'Sent you a message', url: '/people/chat/cht_1', tag: 'cht_1', kind: 'chat', chat: 'cht_1' }); await x.w.pass(11 * MIN);
  assert.ok(s.said.some((n) => n.t === 'changed' && n.kind === 'chat')); assert.equal(x.w.out.length, 1); assert.deepEqual(await b.read(x.w.out[0]!.init.body as Uint8Array<ArrayBuffer>), { title: 'Tom', body: 'Sent you a message', url: '/people/chat/cht_1', tag: 'cht_1', chat: 'cht_1', k: 'chat' });
});
test('it’s on their screens and their devices even when Chat can’t say, just after, how far it’s got', async () => {
  const x = await stage(), b = await x.device(ada); await switched(x); const s = x.w.socket('acc_ada', 'ses_1'), chat = x.w.env.CHAT!; x.w.out.length = 0; x.chat.tell.push({ account: 'acc_ada', title: 'Tom', body: 'Sent you a message', url: '/people/chat/cht_1', tag: 'cht_1', kind: 'chat', chat: 'cht_1' });
  x.w.env.CHAT = { ...chat, call: async (c) => { if (c.route === 'chat.moving') throw new Refused('source_down'); return chat.call(c); } }; await x.w.pass(11 * MIN); assert.ok(s.said.some((n) => n.t === 'changed' && n.kind === 'chat')); assert.equal(x.w.out.length, 1); assert.equal((await b.read(x.w.out[0]!.init.body as Uint8Array<ArrayBuffer>) as { title: string }).title, 'Tom');
});
test('somebody new with nobody there hears nothing of it, before everyone’s move or after; with a friend there and nothing said yet, or when it stops, they do', async () => {
  const x = await stage(), ready = 'Your chats are here and ready. Everyone’s move at the same moment, when whoever runs InFlite says so.', made: Actor = { ...ada, gen1made: true }, he: Actor = { ...tom, gen1made: true }; x.w.actors.acc_ada = made; x.w.actors.acc_tom = he; for (const a of ['acc_ada', 'acc_tom']) x.copy(a).there = 0; x.copy('acc_tom').friends = 1;
  await switchedFrom(x, async () => { assert.equal(await x.list(made), undefined); assert.equal((await x.part(he)).note, ready); }, [made, he, maya]); assert.equal(await x.list(made), undefined); assert.equal((await x.part(he)).needs, 'notify');
  const y = await stage(); y.w.actors.acc_ada = made; y.chat.down = true; await y.visit(made); await y.w.pass(MIN); assert.equal((await y.part(made)).note, 'Chat isn’t answering. Nothing’s lost, and this carries on when it does.');
});
test('it slows down for someone who’s been away, and opening InFlite brings it forward', async () => {
  const x = await stage(); await x.visit(ada); await x.w.pass(DAY); let n = x.asked(ada); assert.ok(n > 140); await x.w.pass(7 * DAY); n = x.asked(ada); await x.w.pass(4 * DAY); assert.ok(Math.abs(x.asked(ada) - n - 16) <= 1, 'four times a day after a week'); await x.w.pass(50 * DAY); n = x.asked(ada); await x.w.pass(10 * DAY); assert.ok(Math.abs(x.asked(ada) - n - 10) <= 1, 'and daily after two months');
  n = x.asked(ada); await x.visit(ada); await x.w.pass(1000); assert.equal(x.asked(ada), n + 1); await x.w.pass(HOUR); assert.equal(x.asked(ada), n + 7);
});
test('it stops when Chat says so, and is looked at once more each time they come', async () => {
  const x = await stage(); await x.device(ada); await switched(x); await days(x, 36); assert.equal((await x.row(ada))!.step, 'done'); x.copy('acc_ada').wait = 10 * MIN; const n = x.asked(ada); await x.w.pass(10 * DAY); assert.equal(x.asked(ada), n); await x.visit(ada); await x.w.pass(HOUR); assert.equal(x.asked(ada), n + 1); assert.equal((await x.list(ada))!.state, 'moved');
});
test('a reminder never waits on it, however much there is to bring', async () => {
  const x = await stage(); await x.device(ada); x.copy('acc_ada').there = 1e6; const at = x.w.now() + 5 * MIN; x.w.core['day.alerts'] = (c) => { const q = c.query as unknown as { from: string; to: string }; return { alerts: Date.parse(q.to) >= at && Date.parse(q.from) <= at ? [{ id: 'itm_1', title: 'Take the bread out', body: '', at: iso(at), url: '/' }] : [], next: at > Date.parse(q.to) ? iso(at) : null }; };
  // (each turn takes ten seconds, and it's always asked for another at once)
  let took = 0, rang = 0; const chat = x.w.env.CHAT!, clock = x.w.deps.now, one = x.w.object('acc_ada').me, ring = one.alarm.bind(one); x.w.deps.now = () => clock() + took; one.alarm = async () => { await ring(); took = 0; }; x.w.web.answer = () => { rang ||= clock(); return new Response('', { status: 201 }); };
  x.w.env.CHAT = { ...chat, call: async (c) => { if (c.route === 'chat.bring') took += 10e3; return chat.call(c); } }; await x.visit(ada); await x.w.pass(8 * MIN); assert.ok(x.asked(ada) > 20); assert.equal(x.w.out.length, 1); assert.equal((await x.row(ada))!.state, 'moving'); assert.ok(rang >= at && rang - at < 45e3, `${rang - at} ms late`);
});
test('stopped anywhere, it goes on; and Chat not answering loses nothing and says so', async () => {
  const x = await stage(); x.copy('acc_ada').there = 100; await x.visit(ada); x.chat.down = true; await x.w.pass(MIN); assert.deepEqual([(await x.row(ada))!.state, (await x.part(ada)).note], ['waiting', 'Chat isn’t answering. Nothing’s lost, and this carries on when it does.']); x.w.object('acc_ada').wake(); x.chat.down = false; await x.w.pass(10 * MIN); assert.deepEqual([(await x.part(ada)).here, (await x.row(ada))!.state], [100, 'waiting']);
  const said = await quietly(async () => { x.w.env.CHAT = undefined; await x.w.pass(20 * MIN); assert.equal((await x.list(ada))!.state, 'waiting', 'the page is drawn without it'); }); assert.deepEqual(said, []);
});
test('what’s wrong is said in Chat’s own words: tried again by itself, or stopped until they press', async () => {
  const x = await stage(), c = x.copy('acc_ada'); Object.assign(c, { state: 'failed', trouble: 'The older Chat isn’t answering. Nothing’s lost: it carries on from here by itself.', wait: 5 * MIN }); await x.visit(ada); await x.w.pass(1000); let p = await x.part(ada); assert.deepEqual([p.state, p.note], ['waiting', c.trouble]);
  Object.assign(c, { trouble: 'It’s stopped, and both are kept.', wait: null }); await x.w.pass(HOUR); p = await x.part(ada); assert.deepEqual([p.state, p.note], ['stuck', c.trouble]); const n = x.asked(ada); await x.w.pass(2 * DAY); assert.equal(x.asked(ada), n); await x.visit(ada); await x.w.pass(HOUR); assert.equal(x.asked(ada), n, 'nor does coming back begin it');
  Object.assign(c, { state: 'copying', trouble: undefined, wait: undefined }); const r = await x.start(ada); assert.ok(r.ok); await x.w.pass(MIN); assert.equal((await x.list(ada))!.state, 'waiting'); assert.equal((await x.part(ada)).here, 30);
});
test('why the two sides differ is said, each with its number', async () => {
  const x = await stage(); x.copy('acc_ada').apart = [{ why: 'air', n: 1 }, { why: 'gone', n: 2 }, { why: 'once', n: 1 }, { why: 'faded', n: 3 }, { why: 'held', n: 40 }, { why: 'outside', n: 0 }]; await x.visit(ada); await x.w.pass(MIN);
  assert.deepEqual((await x.list(ada))!.left, ['1 message is still in the air in the older Chat, and comes here on landing.', '2 photos or files had already gone from the older Chat.', '1 photo to see once stays in the older Chat. Open it there.', '3 messages here have faded in the older Chat.', '40 messages here are further back than the older Chat shows.']);
});

/* ---- what's allowed ---- */
test('with chats not in MOVES nothing’s asked of Chat, and nothing’s offered', async () => {
  for (const moves of [null, '', 'photo:all', 'chat', 'chat:nobody']) { const x = await stage(moves); await x.device(maya); for (const a of [ada, maya]) { await x.visit(a); assert.equal(await x.list(a), undefined); } await x.w.pass(3 * DAY); for (const body of [{}, { step: 'switch' }]) assert.equal(said(await x.start(maya, body))!.code, 'cannot'); assert.equal(said(await x.back(maya))!.code, 'cannot'); assert.deepEqual(x.chat.calls, [], String(moves)); assert.deepEqual(x.older.asks, []); }
});
test('for the owner only: hers are copied and counted, nobody else’s begin, and nothing can change over', async () => {
  const x = await stage('chat:owner'); for (const a of [ada, maya]) await x.visit(a); assert.equal(await x.list(ada), undefined); assert.ok((await x.start(maya)).ok); await x.w.pass(MIN); assert.equal(x.asked(ada), 0); const p = await x.part(maya); assert.deepEqual([p.state, p.here, p.needs], ['waiting', 30, undefined]); assert.equal(p.note, 'Your chats are here and ready. Everyone’s move at the same moment, when you say so.');
  assert.match(said(await x.start(maya, { step: 'switch' }))!.message, /Only your own chats/); assert.equal(x.chat.home, 'gen1');
});
test('a guest’s chats are brought like anyone’s', async () => { const x = await stage(), guest: Actor = { ...tom, role: 'guest' }; x.w.actors.acc_tom = guest; await x.visit(guest); await x.w.pass(MIN); assert.equal((await x.part(guest)).here, 30); });
test('stopped where nobody can tell it began, once they may no longer move, and begun again when they may', async () => {
  const x = await stage(); await x.visit(ada); await x.w.pass(MIN); x.w.env.MOVES = ''; const n = x.asked(ada); await x.w.pass(HOUR); assert.equal((await x.row(ada))!.state, 'back'); assert.ok(x.asked(ada) <= n + 1); assert.equal(await x.list(ada), undefined); assert.deepEqual(x.older.asks, []); x.w.env.MOVES = 'chat:all'; await x.visit(ada); await x.w.pass(MIN); assert.equal((await x.list(ada))!.state, 'waiting');
});
test('live asks Chat for the move, from one file, and whether what waited is still so, from another, and nothing else', () => {
  const dir = new URL('../src/', import.meta.url), files = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.ts')); assert.deepEqual([...ASKS].sort(), ['chat.bring', 'chat.home', 'chat.moving']);
  for (const f of files) { const text = readFileSync(new URL(f.replaceAll('\\', '/'), dir), 'utf8'); if (f === 'still.ts') assert.deepEqual([...text.matchAll(/'(chat\.\w+)'/g)].map((m) => m[1]), ['chat.still']); else if (!f.endsWith('chat.ts')) assert.doesNotMatch(text, /env\.CHAT|'chat\.\w/, f); else assert.deepEqual([...new Set([...text.matchAll(/'(chat\.\w+)'/g)].map((m) => m[1]!))].sort(), [...ASKS].sort()); }
});
test('live starts whichever of its files is read first', () => { for (const f of ['handlers', 'account', 'jobs']) execFileSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(new URL(`../src/${f}.ts`, import.meta.url).href)})`], { stdio: 'pipe' }); });

/* ---- everyone at once ---- */
test('the owner sees who’s ready, is told who isn’t, and moves everyone all the same if she says so', async () => {
  const x = await stage(); await x.all(); x.chat.missing = ['Tom']; let p = await x.part(maya); assert.deepEqual([p.needs, p.note], ['switch', '2 of 3 are ready. Still to come: Tom.']); assert.deepEqual([(await x.part(ada)).needs, /Tom/.test((await x.part(ada)).note!)], [undefined, false], 'nobody else hears who');
  const no = await x.start(maya, { step: 'switch' }); assert.deepEqual([said(no)!.code, said(no)!.message], ['cannot', 'Tom hasn’t opened the new InFlite yet. What’s sent to them would wait 30 days, and no longer.']); assert.equal(x.chat.home, 'gen1'); const yes = await x.start(maya, { step: 'switch', anyway: true }); assert.ok(yes.ok); assert.deepEqual(x.chat.anyway, [undefined, true]);
  const { move } = yes.body as AnswerOf<'moves.start'>; assert.deepEqual([move.state, move.canGoBack, move.parts[0]!.needs, move.parts[0]!.note], ['moved', true, undefined, undefined], 'said at once, before any clock has rung'); assert.deepEqual(yes.touched!.map((t) => `${t.kind} ${t.space}`).sort(), ['chat acc_ada', 'chat acc_maya', 'chat acc_new', 'chat acc_tom']);
  x.chat.missing = []; await x.w.pass(1000); for (const a of [ada, tom, maya]) assert.equal((await x.row(a))!.state, 'moved', 'and everyone’s next step isn’t ten minutes off'); assert.equal(await x.row({ ...ada, account: 'acc_new' }), undefined, 'someone new to it all has nothing to move'); p = await x.part(ada); assert.equal(p.state, 'moved'); assert.ok(p.at); assert.deepEqual([(await x.list(ada))!.canGoBack, (await x.list(maya))!.canGoBack], [false, true]);
});
test('nobody but the owner moves everyone, or takes them back', async () => {
  const x = await stage(); await x.all(); for (const a of [ada, tom]) assert.equal(said(await x.start(a, { step: 'switch', anyway: true }))!.message, 'Everyone’s chats move together. Ask whoever runs InFlite.'); assert.equal(x.asked(undefined, 'chat.home'), 0); assert.ok((await x.start(maya, { step: 'switch' })).ok); assert.equal(said(await x.back(ada))!.message, 'Everyone’s chats move together. Ask whoever runs InFlite.'); assert.equal(x.chat.home, 'here');
});
test('someone whose copy isn’t whole when everyone’s moved goes on being brought, stopped or not', async () => {
  const x = await stage(); x.copy('acc_tom').there = 1e5; Object.assign(x.copy('acc_ada'), { state: 'failed', trouble: 'Stopped.', wait: null }); await x.all(); assert.equal((await x.row(ada))!.state, 'stuck'); await x.start(maya, { step: 'switch', anyway: true }); Object.assign(x.copy('acc_ada'), { state: 'copying', trouble: undefined, wait: undefined }); await x.w.pass(MIN); assert.equal((await x.row(ada))!.state, 'moved'); x.copy('acc_tom').there = 30; await x.w.pass(HOUR); assert.equal((await x.row(tom))!.state, 'moved');
});

/* ---- the older Chat's own notices ---- */
test('the older Chat goes quiet at the switch, and only for someone with a device here that’s working', async () => {
  const x = await stage(); await x.device(ada); await x.device(tom); await x.w.env.DB.prepare("UPDATE devices SET failing = 1 WHERE account = 'acc_tom'").run(); await x.all(); assert.deepEqual([...x.older.on].sort(), ['acc_ada', 'acc_maya', 'acc_tom']); assert.deepEqual(x.older.asks, [], 'and not a moment before'); await x.start(maya, { step: 'switch' }); await x.w.pass(1000);
  assert.deepEqual([...x.older.on].sort(), ['acc_maya', 'acc_tom']); assert.deepEqual([(await x.row(ada))!.step, (await x.row(maya))!.step], ['keep', 'hush']); assert.equal((await x.list(maya))!.state, 'moved', 'chats live here for her all the same');
  // (she's told so, and what to do about it; nobody else is)
  const note = 'Nothing here can tell you about new messages yet, so the older Chat goes on as it was. Turn on notifications, and InFlite tells you instead.', says = async (a: Actor) => { const p = await x.part(a); return [p.needs, p.note]; }; for (const a of [tom, maya]) assert.deepEqual(await says(a), ['notify', note]); assert.deepEqual(await says(ada), [undefined, undefined]); x.chat.down = true; await quietly(async () => { assert.deepEqual(await says(maya), ['notify', note]); }); x.chat.down = false;
  // (as soon as she turns them on here, and not at the next ten minutes)
  await x.device(maya); await x.w.pass(1000); assert.deepEqual([...x.older.on], ['acc_tom']); assert.equal((await x.row(maya))!.step, 'keep'); assert.deepEqual(await says(maya), [undefined, undefined]);
  // (nor once everyone's gone back, where it's as it should be)
  assert.ok((await x.back(maya)).ok); await x.w.pass(1000); for (const a of [tom, ada]) { assert.equal((await says(a))[0], undefined); assert.match((await says(a))[1]!, /are here and ready/); assert.equal(wasOf((await x.row(a))!).needs, undefined); }
});
test('one that can’t be made quiet yet is asked again, and holds nothing up', async () => {
  const x = await stage(); await x.device(ada); await x.all(); x.older.no = true; await x.start(maya, { step: 'switch' }); await x.w.pass(1000); assert.deepEqual([(await x.row(ada))!.state, (await x.row(ada))!.step, (await x.part(ada)).needs], ['moved', 'hush', undefined]); x.older.no = false; await x.w.pass(11 * MIN); assert.ok(!x.older.on.has('acc_ada'));
  movers.chat = chatWith({ quiet: async () => { throw new Error('it broke'); }, wake: async () => true }); const y = await stage(); movers.chat = chatWith({ quiet: async () => { throw new Error('it broke'); }, wake: async () => true }); await y.device(ada); await y.all(); const lines = await quietly(async () => { await y.start(maya, { step: 'switch' }); await y.w.pass(1000); }); assert.equal((await y.row(ada))!.step, 'hush'); assert.ok(lines.length && lines.every((l) => /"where":"hush"/.test(l) && !/it broke/.test(l)));
});
test('everyone goes back: what was on there is on again before anything else, and they can all be moved another time', async () => {
  const x = await stage(); await x.device(ada); await switched(x); assert.ok(!x.older.on.has('acc_ada')); x.older.no = true; const r = await x.back(maya); assert.ok(r.ok); const { move } = r.body as AnswerOf<'moves.back'>; assert.deepEqual([move.state, move.canGoBack, move.parts[0]!.needs], ['waiting', false, 'switch']); assert.equal(x.chat.home, 'gen1'); await x.w.pass(1000);
  assert.deepEqual([(await x.row(ada))!.state, (await x.part(ada)).state], ['moved', 'waiting'], 'not done with until the older Chat tells her again'); x.older.no = false; await x.w.pass(10 * MIN); assert.ok(x.older.on.has('acc_ada')); assert.equal((await x.row(ada))!.state, 'waiting'); const n = x.asked(ada); await x.w.pass(HOUR); assert.equal(x.asked(ada) - n, 6, 'and it’s kept in step again');
  assert.ok((await x.start(maya, { step: 'switch' })).ok); await x.w.pass(1000); assert.ok(!x.older.on.has('acc_ada')); assert.equal((await x.row(ada))!.state, 'moved'); assert.ok((await x.back(maya)).ok); assert.ok((await x.back(maya)).ok, 'twice is once');
});
test('going back works long after the clock has stopped, and once chats may no longer move', async () => {
  const x = await stage(); await x.device(ada); await switched(x); await days(x, 40); assert.equal((await x.row(ada))!.step, 'done'); x.w.env.MOVES = ''; assert.equal((await x.list(maya))!.canGoBack, true); assert.ok((await x.back(maya)).ok); await x.w.pass(HOUR); assert.ok(x.older.on.has('acc_ada')); assert.deepEqual([(await x.row(ada))!.state, await x.list(ada)], ['back', undefined]); const n = x.chat.calls.length; await x.w.pass(DAY); assert.equal(x.chat.calls.length, n);
});
test('told of a change of home that was made with nobody hearing of it, everyone’s clock still goes on', async () => {
  // (the answer was lost, or it was done by hand: Chat says it’s so already, and names nobody. The older Chat has to tell them again all the same)
  const x = await stage(); await x.device(ada); await switched(x); await days(x, 40); assert.equal((await x.row(ada))!.step, 'done'); x.chat.home = 'gen1'; assert.ok((await x.back(maya)).ok); await x.w.pass(1000); assert.ok(x.older.on.has('acc_ada')); assert.equal((await x.row(ada))!.state, 'waiting');
});
test('when they moved is when they last did', async () => {
  const x = await stage(); await switched(x); const first = (await x.list(ada))!.at!; await x.w.pass(DAY); assert.equal((await x.list(ada))!.at, first); assert.ok((await x.back(maya)).ok); await x.w.pass(HOUR); assert.equal((await x.list(ada))!.at, undefined); assert.ok((await x.start(maya, { step: 'switch' })).ok); await x.w.pass(1000); assert.ok(Date.parse((await x.list(ada))!.at!) >= Date.parse(first) + DAY);
});
test('for someone whose own came across later, it’s still when everyone’s did: that’s what the older Chat is read from', async () => {
  const x = await stage(); await x.visit(maya); await x.w.pass(MIN); await x.start(maya, { step: 'switch', anyway: true }); const at = iso(x.chat.since); await x.w.pass(5 * DAY); await x.visit(ada); await x.w.pass(HOUR);
  const m = (await x.list(ada))!; assert.deepEqual([m.state, m.at, m.parts[0]!.at], ['moved', at, at]); assert.equal((await x.list(maya))!.at, at);
});
test('begun for people who haven’t come, theirs stays loud until they do', async () => {
  const x = await stage(); await x.device(ada); await x.w.t.ok({ ...ada, via: 'system' }, 'moves.run', { body: { account: 'acc_ada' } }); await x.w.pass(MIN); assert.equal((await x.part(ada)).here, 30); x.chat.missing = []; await x.start(maya, { step: 'switch' }); await x.w.pass(HOUR); assert.equal((await x.row(ada))!.state, 'moved'); assert.ok(x.older.on.has('acc_ada')); assert.deepEqual(x.older.asks.filter((a) => a.includes('ada')), []); await x.visit(ada); await x.w.pass(1000); assert.ok(!x.older.on.has('acc_ada'));
});
test('a timer for an area this version doesn’t know is dropped, not woken for', async () => {
  const x = await stage(); await x.visit(ada); await x.w.pass(MIN); const was = movers.chat; delete movers.chat; try { const n = x.asked(ada); await x.w.pass(2 * DAY); assert.equal(x.asked(ada), n); const a = x.w.object('acc_ada').alarm; assert.ok(a === null || a > x.w.now()); assert.equal(await x.list(ada), undefined); } finally { movers.chat = was; } await x.visit(ada); await x.w.pass(MIN); assert.equal((await x.list(ada))!.state, 'waiting', 'and one that does takes it up again');
});
