// What needn't be asked for again, and every way that could go wrong: when there's any doubt it's asked for. One InFlite that counts what changes and says so
// down a stream, as services/live does; and the real core behind it, for what a change comes to.
import test from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, Item, LiveNote, Marked, Marks, RouteName, Touched } from '@inflite/contract';
import { handlers } from '../../../services/core/src/handlers.ts'; import { envWith } from '../../../services/core/test/scene.ts'; import { tester } from '@inflite/server/testing.ts';
import { CallFailed, type Call } from '../src/call.ts'; import { memoryDb, type Db } from '../src/db.ts'; import { asOf, onGone, type Kept, type StoreDeps, type TabNote } from '../src/store.ts'; import { goodFor, newest, whole } from '../src/trust.ts';
import { ada, day, maya, shared } from './both.ts'; import { browser, person, rest, until } from './core.ts';

const NONE = { core: 0, mail: 0, connections: 0, account: 0, photos: 0, fitness: 0, astra: 0, gone: 0 }, MIN = 60e3, HOUR = 60 * MIN;
type Any = Record<string, unknown>; type Tab = ReturnType<ReturnType<typeof browser>['tab']>;
/** One InFlite. `says`: what answers for a route by itself, instead of core. */
function inflite(o: { says?: (name: string, a: Any, who: string) => unknown; marks?: boolean } = {}) {
  const env = envWith(), core = tester('core', handlers, env as never), marks = new Map<string, Marks>(), streams = new Set<{ who: string; hear(n: LiveNote): void }>();
  const it = {
    env, /** false: one that says no counts */ marks: o.marks !== false, clock: 0, /** a note that's to be lost */ lose: null as null | ((n: LiveNote) => boolean), /** what's to be waited for before this one's answer comes back */ slow: (() => undefined) as (name: string) => Promise<void> | undefined,
    of: (who: string) => { let m = marks.get(who); if (!m) marks.set(who, m = { born: `brn_${who}`, ...NONE }); return m; }, born: (who: string) => { marks.set(who, { born: `brn_${Math.random()}`, ...NONE }); },
    async say(touched: Touched[]) {
      for (const t of touched) {
        const all = t.space.startsWith('spc_') ? (await env.DB.prepare('SELECT account FROM members WHERE space = ?1').bind(t.space).all<{ account: string }>()).results.map((r) => r.account) : [t.space === 'me' ? ada.account : t.space], kind = t.kind ?? 'items';
        for (const a of all) { const k = kind === 'items' ? t.seq === undefined ? 'core' : null : kind === 'chat' ? null : kind, mark = k ? ++it.of(a)[k as Marked] : undefined, n: LiveNote = { t: 'changed', kind, space: t.space.startsWith('spc_') ? t.space : 'me', ...t.seq !== undefined && { seq: t.seq }, ...it.marks && mark !== undefined && { mark } }; if (!it.lose?.(n)) for (const s of streams) if (s.who === a) s.hear(n); }
      }
    },
    async call(who: Actor, name: string, a: Any = {}) {
      const own = o.says?.(name, a, who.account); if (own !== undefined) return structuredClone(own);
      const r = await core.call(who, name as never, a as never) as { ok: true; body: unknown; touched?: Touched[] } | { ok: false; error: { code: never; message: string } }; if (!r.ok) throw new CallFailed(r.error.code, r.error.message, r.error as never);
      if (r.touched?.length) void it.say(r.touched); await it.slow(name); return JSON.parse(JSON.stringify(r.body)) as unknown;
    },
    /** One browser of somebody's: its tabs, each with a stream of its own. */
    device(who: Actor = ada, db: Db = memoryDb()) {
      const b = browser({ call: (() => {}) as unknown as Call }, db); let nth = 0;
      return { db, b, tab(more: Partial<StoreDeps> = {}) {
        const asked: string[] = [], net = { up: true, in: true, refuse: null as null | ((name: string) => CallFailed | undefined | Promise<undefined>), /** it answers what it's asked, but the stream says nothing and no answer to a ping comes */ silent: false, on: 0, hidden: false };
        const call = (async (name: string, a: Any = {}) => { asked.push(name); if (!net.up) throw new CallFailed('offline'); if (!net.in) throw new CallFailed('signed_out'); const no = await net.refuse?.(name); if (no) throw no; if (name === 'me.get') return structuredClone(o.says?.(name, a, who.account) ?? person(who.account, who.name)); return it.call(who, name, a); }) as unknown as Call;
        const s = b.tab({ call, now: () => Date.now() + it.clock, alive: () => net.silent ? 0 : net.on, seen: () => !net.hidden, reachable: () => net.up, later: (go, ms) => { const x = setTimeout(go, ms / 10); if (ms > 2000) x.unref(); }, ...more });
        const me = { who: who.account, hear: (n: LiveNote) => { if (!net.silent) queueMicrotask(() => s.heard(n)); } };
        return Object.assign(s, { asked, net, /** what's been asked since, without who they are and the sync unless it's said */ took: (all = false) => asked.splice(0).filter((n) => all || !/^(me\.get|sync\.pull)$/.test(n)),
          /** the stream opens, and says how things stand. `late`: the hello doesn't come yet */ connect(late = false) { net.on = ++nth * 7; streams.add(me); const back = s.back(); if (!late) s.heard({ t: 'hello', at: 'x', ...it.marks && { marks: { ...it.of(who.account) } } }); return back; }, /** and is lost */ drop() { net.on = 0; streams.delete(me); },
          /** as the page opens: what's here, then who this is and the stream at once */ async open() { const had = await s.start(), who = s.check(); if (!had) await who; await Promise.all([who, this.connect()]); await rest(30); } });
      } };
    },
  }; return it;
}
/** Looks at a page, and leaves it again: what it asked. (`fresh`: without it, one looked at three seconds ago isn't thought about at all) */
const press = async (t: Tab & { took(all?: boolean): string[] }, name: RouteName, ask: object = {}, all = false) => { t.took(true); const off = t.route(name, ask as never, { fresh: 0 }).use(); await rest(60); off(); return t.took(all); };
const week = { query: { from: day(0), to: day(7) } }, task = (title: string) => ({ type: 'task' as const, title, data: { due: day(0) } });
const PAGES: [RouteName, object][] = [['day.get', week], ['people.list', {}], ['library.get', { query: { kind: 'all' } }], ['spaces.list', {}], ['photo.list', {}], ['items.list', { query: { type: 'task' } }]];
/** Everything they look at, seen once and kept. (Nobody's home, so that no forecast's wanted) */
const nan: Actor = { ...ada, home: undefined };
async function settledIn(o: Parameters<typeof inflite>[0] = {}, who = nan, says?: (w: ReturnType<typeof inflite>) => Promise<unknown>) { const w = inflite(o); await says?.(w); const d = w.device(who), t = d.tab(); await t.open(); for (const [n, a] of PAGES) await press(t, n, a); await rest(60); t.took(true); return { w, d, t }; }

test('nothing has changed: opened again it asks only who they are and for a sync, and a page looked at again asks for nothing', async () => {
  const { w, d, t } = await settledIn(); for (const [n, a] of PAGES) assert.deepEqual(await press(t, n, a, true), [], n);
  t.drop(); const u = d.tab(); const looks = PAGES.map(([n, a]) => u.route(n, a as never, { fresh: 0 })); await u.start(); const who = u.check(); for (const r of looks) r.use(); await Promise.all([who, u.connect()]); await rest(200);
  assert.deepEqual(u.took(true).sort(), ['me.get', 'sync.pull']); for (const r of looks) { assert.ok(r.data.value); assert.equal(r.stale.value, false, 'it’s as good as a new one'); } void w;
});
test('what somebody else changes is heard, and only what it’s in is asked for', async () => {
  const { w, t } = await settledIn(); const on = t.route('day.get', week), off = on.use(), people = t.route('people.list'), off2 = people.use(), photos = t.route('photo.list'), off3 = photos.use(); await rest(60); assert.deepEqual(t.took(true), []);
  await w.call(nan, 'items.make', { body: { id: undefined, ...task('Post the parcel') } }); await until(() => on.data.value!.days[0]!.moments.some((m) => m.title === 'Post the parcel')); await rest(60);
  assert.deepEqual(t.took(true).sort(), ['day.get', 'people.list', 'sync.pull']); off(); off2(); off3(); assert.deepEqual(await press(t, 'items.list', { query: { type: 'task' } }), ['items.list']); assert.deepEqual(await press(t, 'library.get', { query: { kind: 'all' } }), ['library.get']); assert.deepEqual(await press(t, 'spaces.list'), []);
});
test('something ticked here asks for the sync and the day, once', async () => {
  const { t } = await settledIn(); const on = t.route('day.get', week), off = on.use(), { id } = await t.items.make(task('Ring the vet')).saved; await rest(100); t.took(true);
  await t.items.change(id, { data: { done: new Date().toISOString() } }).saved; await rest(150); assert.deepEqual(t.took(true), ['items.change', 'sync.pull', 'day.get']); off();
});

/* ---- each answer, and each thing it's made from ---- */
const things = ['event', 'task', 'activity', 'document', 'person', 'place', 'trip'], fit = [[], ['fitness', 'core', 'account', 'activity', 'event', 'document']] as const;
/** Written out here by itself, so that a change to the table is one somebody has to mean: what moves each, and what doesn't; how long it's good for; whether it goes by the day. */
const TABLE: [name: string, ask: object, from: string[], minutes: number, day: boolean][] = [
  ['day.get', week, ['core', 'account', ...things], 10, true], ['mail.list', {}, ['mail', 'account'], 10, true], ['mail.thread', { params: { id: 'thr_1' } }, ['mail', 'account'], 10, true], ['mail.addresses', {}, ['mail', 'account'], 10, true],
  ['people.get', { params: { id: 'per_1' } }, ['core', 'account', 'photos', 'mail', ...things], 30, true], ['items.get', { params: { id: 'itm_1' } }, ['core', 'account', ...things], 30, false], ['bin.list', {}, ['core', 'account', ...things], 30, false], ['journal.list', {}, ['core', 'account', 'fitness', ...things], 30, false],
  ['files.room', {}, ['core', 'document'], 30, false], ...(['fitness.get', 'fitness.week', 'fitness.activities', 'plan.get', 'workouts.list', 'session.get', 'season.get'] as const).map((n): [string, object, string[], number, boolean] => [n, n === 'session.get' ? { params: { id: 'itm_1' } } : {}, [...fit[1]], 30, true]),
  ['astra.home', {}, ['astra', 'fitness', 'account', 'core', 'person'], 30, false], ['connections.list', {}, ['connections', 'account'], 30, false], ['people.list', {}, ['core', 'account', 'photos', ...things.filter((x) => x !== 'place')], 30, true], ['library.get', {}, ['core', 'document', 'trip', 'task'], 360, true],
  ['items.list', {}, ['core', ...things], 360, false], ['items.list', { query: { type: 'trip' } }, ['core', 'trip'], 360, false], ['spaces.list', {}, ['core', 'account'], 360, false], ['photo.list', {}, ['photos', 'core'], 360, false], ['rules.list', {}, ['account'], 360, false], ['weather.choices', {}, ['account', 'core', 'place'], 360, false],
];
/** An InFlite that has an answer to anything, and things that come one after another. */
function anything() {
  let seq = 1; const items: (Item & { seq: number })[] = [], gone: { id: string; seq: number }[] = [], who = person(); const w = inflite({ says: (name, a) => name === 'me.get' ? who : name === 'sync.pull' ? (() => { const from = Number(/me:(\d+)/.exec((a.query as { since: string }).since)?.[1] ?? 0); return { spaces: seq > from ? [{ space: 'me', seq, items: items.filter((i) => i.seq > from), gone: gone.filter((g) => g.seq > from).map((g) => g.id), reset: false }] : [], more: false }; })() : { is: name, days: [], people: [], items: [], threads: [], sessions: [] } });
  let n = 0; const add = async (type: string, id = `itm_${String(++n).padStart(20, '0')}`) => { const i = { id, type, title: 'Something', data: {}, space: 'me', owner: 'acc_ada', links: [], sealed: false, source: 'inflite', version: 1, created: 'x', updated: 'x', seq: ++seq } as unknown as Item & { seq: number }; items.push(i); await w.say([{ space: 'me', seq }]); return i; };
  return Object.assign(w, { who, add, /** it changes, and nothing says so */ quietly: (type: string) => { const lose = w.lose; w.lose = () => true; void add(type); w.lose = lose; }, async drop(id: string) { items.splice(items.findIndex((i) => i.id === id), 1); gone.push({ id, seq: ++seq }); await w.say([{ space: 'me', seq }]); } });
}
for (const [name, ask, from, minutes, byDay] of TABLE) test(`${name}${'query' in ask && name !== 'day.get' ? ' of one type' : ''} is asked for again when anything it’s made from has moved, and not for the rest`, async () => {
  const w = anything(), d = w.device(), t = d.tab(); await t.open(); const go = (all?: boolean) => press(t, name as RouteName, ask, all); assert.deepEqual(await go(), [name]); assert.deepEqual(await go(), [], 'good as it is');
  const heard = async (go: () => Promise<unknown>) => { await go(); await rest(40); };
  for (const k of ['core', 'mail', 'connections', 'account', 'photos', 'fitness', 'astra'] as const) { await heard(() => w.say([{ space: 'me', ...k === 'core' ? {} : { kind: k } }])); assert.deepEqual(await go(), from.includes(k) ? [name] : [], k); assert.deepEqual(await go(), [], `${k}, once`); }
  for (const type of things) { await heard(() => w.add(type)); assert.deepEqual(await go(), from.includes(type) ? [name] : [], type); }
  await heard(() => w.say([{ space: 'me', kind: 'chat' }])); assert.deepEqual(await go(), [], 'a chat');
  // (its time, a little under and over; and the day, whatever the hour is now)
  const g = goodFor(name as RouteName, ask)!; assert.deepEqual([g.mins, !!g.day], [minutes, byDay]);
});
test('its time runs out, on the minute, and the day changes where they live', async () => {
  const w = anything(), t = w.device().tab(), noon = new Date(); noon.setHours(12, 0, 0, 0); w.clock = +noon - Date.now(); await t.open(); const at = (ms: number) => { w.clock = +noon - Date.now() + ms; };
  for (const [name, ask, minutes] of [['day.get', week, 10], ['fitness.get', {}, 30], ['people.list', {}, 30], ['library.get', {}, 360]] as const) { at(0); await press(t, name, ask); await rest(70); t.took(true); at(0); await t.refresh((n) => n === name); at(0); const r = t.route(name, ask as never); await r.refresh(); at((minutes - 1) * MIN); assert.deepEqual(await press(t, name, ask), [], `${name}, just under`); at((minutes + 1) * MIN); assert.deepEqual(await press(t, name, ask), [name], `${name}, just over`); }
  // (eleven at night where they are, whatever it is here: five minutes to midnight, and five past)
  const late = new Date(Date.UTC(2027, 0, 5, 23, 55)); w.clock = +late - Date.now(); await press(t, 'people.list'); await press(t, 'spaces.list'); w.clock += 10 * MIN; assert.deepEqual(await press(t, 'people.list'), ['people.list'], 'it says whose birthday it is today'); assert.deepEqual(await press(t, 'spaces.list'), []);
  const u = anything(); (u.who as { zone: string }).zone = 'Pacific/Auckland'; const v = u.device().tab(); u.clock = Date.UTC(2027, 0, 5, 10, 55) - Date.now(); await v.open(); await press(v, 'people.list'); u.clock += 10 * MIN; assert.deepEqual(await press(v, 'people.list'), ['people.list'], 'midnight there is morning here');
});
test('always asked for: what isn’t in the table, what’s typed, and what the older InFlite has', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); for (const [n, a] of [['money.get', {}], ['weather.get', {}], ['plans.list', {}], ['people.list', { query: { q: 'jo' } }], ['mail.list', { query: { q: 'invoice' } }], ['people.list', { query: { friends: 'new' } }]] as [RouteName, object][]) { await press(t, n, a); await rest(5); const on = t.route(n, a as never, { fresh: 0 }); t.took(); on.use()(); const off = on.use(); await rest(60); off(); assert.ok(t.took().includes(n), n); }
  assert.equal(goodFor('mail.list', {}, true), undefined); assert.equal(goodFor('people.list', {}, true)?.mins, 10); assert.equal(goodFor('day.get', week, true)?.mins, 10);
  for (const n of ['access.list', 'keys.get', 'signin.qr.look', 'recover.asks', 'chat.reports', 'push.list', 'moves.list', 'money.get', 'weather.get', 'search'] as RouteName[]) assert.equal(goodFor(n, {}), undefined, n);
});
test('the numbers: every type is every type, and a place is no reason to ask for People again', () => {
  const m = { core: 3, 'item:place': 9, 'item:task': 5 }; assert.equal(newest(m, ['any but place']), 5); assert.equal(newest(m, ['any']), 9); assert.equal(newest(m, ['item:trip']), 0); assert.equal(newest({ 'item:*': 4 }, ['item:trip']), 4); assert.equal(newest({ 'item:*': 4 }, ['any but place']), 4); assert.equal(newest({ 'item:*': 4 }, ['core']), 0);
  assert.equal(whole({ days: [{ weather: null }] }), true); assert.equal(whole({ days: [{ weather: { old: 'x' } }] }), false); assert.equal(whole({ missing: [{ source: 'x' }] }), false); assert.equal(whole(null), true);
});

/* ---- the ways it could go wrong ---- */
test('a sync that’s refused at the hello: nothing is taken to be good, and it’s tried again until it’s reached the end', async () => {
  const { w, d, t } = await settledIn(); t.drop(); await w.call(maya, 'day.get', week); const u = d.tab(); let no = true; u.net.refuse = (n) => no && n === 'sync.pull' ? new CallFailed('busy') : undefined;
  await u.open(); assert.deepEqual(await press(u, 'day.get', week), ['day.get']); assert.deepEqual(await press(u, 'spaces.list'), ['spaces.list']); await rest(40); no = false; await rest(1000); u.took(true); assert.deepEqual(await press(u, 'spaces.list', {}, true), [], 'and once it has, it is'); assert.deepEqual(await press(u, 'day.get', week, true), []);
});
test('a sync that’s refused after a note: what’s on the screen is asked for, everything is as it’s looked at, and then it’s put right', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); await press(t, 'library.get'); await press(t, 'spaces.list'); const r = t.route('day.get', week as never), off = r.use(); await rest(60); t.took(true); let no = true; t.net.refuse = (n) => no && n === 'sync.pull' ? new CallFailed('offline') : undefined;
  await w.add('document'); await rest(60); const first = t.took(true); assert.equal(first.filter((n) => n === 'day.get').length, 1); assert.ok(first.includes('sync.pull')); assert.deepEqual(await press(t, 'spaces.list'), ['spaces.list'], 'nobody can say'); assert.deepEqual(await press(t, 'library.get'), ['library.get']);
  no = false; await rest(1000); t.took(true); assert.deepEqual(await press(t, 'spaces.list'), []); assert.deepEqual(await press(t, 'library.get'), ['library.get'], 'it was asked for before the sync said what had moved'); assert.deepEqual(await press(t, 'library.get'), []); off();
});
test('a count that couldn’t be written down isn’t lost: nothing’s good until it has been', async () => {
  const w = anything(), db = memoryDb(), write = db.write; let full = false; db.write = async (all, ...more) => { if (full && all.some((x) => x.key === 'moved')) throw new Error('no room'); return write(all, ...more); }; const t = w.device(ada, db).tab(); await t.open(); await press(t, 'mail.list'); await press(t, 'spaces.list'); assert.deepEqual(await press(t, 'mail.list'), []);
  full = true; await w.say([{ space: 'me', kind: 'mail' }]); await rest(60); assert.deepEqual(await press(t, 'mail.list'), ['mail.list']); assert.deepEqual(await press(t, 'spaces.list'), ['spaces.list']); full = false; await rest(1000); assert.deepEqual(await press(t, 'mail.list'), ['mail.list']); assert.deepEqual(await press(t, 'mail.list'), []);
});
test('a stream that stays open and never answers proves nothing: it’s all asked for, and is again when there’s a new one', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); await press(t, 'spaces.list'); await press(t, 'mail.list'); t.net.silent = true; assert.deepEqual(await press(t, 'spaces.list'), ['spaces.list']);
  // (it hears nothing of this)
  await w.say([{ space: 'me', kind: 'mail' }]); const on = t.route('mail.list', {} as never), off = on.use(); await rest(30); t.took(true); void t.back(); await rest(30); assert.deepEqual(t.took(true), [], 'it’s given a moment'); await rest(300); assert.ok(t.took().includes('mail.list'));
  t.drop(); t.net.silent = false; await t.connect(); await rest(50); t.took(true); assert.deepEqual(await press(t, 'mail.list'), []); assert.deepEqual(await press(t, 'spaces.list'), []); off();
});
test('back at the page with the stream proved: nothing’s asked for, unless its time has gone meanwhile', async () => {
  const w = anything(), t = w.device().tab(); w.clock = Date.UTC(2027, 0, 5, 12) - Date.now(); await t.open(); const on = t.route('day.get', week as never), off = on.use(); await rest(60); t.took(true); await t.back(); assert.deepEqual(t.took(true), []); w.clock += 11 * MIN; await t.back(); assert.deepEqual(t.took(true), ['day.get']); off();
});
test('removed from elsewhere, and the note that says so is lost: it’s out within a minute of use', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); await press(t, 'spaces.list'); t.net.in = false; assert.deepEqual(await press(t, 'spaces.list', {}, true), []); assert.equal(t.outs(), 0); w.clock += MIN + 1000; const off = t.route('spaces.list', {}, { fresh: 0 }).use(); await until(() => t.outs() === 1); assert.equal(t.me.value, null); off(); assert.deepEqual(await t.kept.get('x').catch(() => null) ?? null, null);
});
test('who’s here is asked once in a minute of looking about, beside the page and holding nothing up', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); for (const n of ['spaces.list', 'people.list', 'library.get'] as const) await press(t, n); w.clock += MIN + 1000; const all: string[] = []; for (const n of ['spaces.list', 'people.list', 'library.get'] as const) all.push(...await press(t, n, {}, true)); assert.deepEqual(all, ['me.get']);
});
test('the clock is put on, or back: an answer from later than now isn’t good, and nor is one that’s old by it', async () => {
  const w = anything(), t = w.device().tab(); w.clock = Date.UTC(2027, 0, 5, 12) - Date.now(); await t.open(); await press(t, 'spaces.list'); w.clock -= HOUR; assert.deepEqual(await press(t, 'spaces.list'), ['spaces.list']); assert.deepEqual(await press(t, 'spaces.list'), []); w.clock += 7 * HOUR; assert.deepEqual(await press(t, 'spaces.list'), ['spaces.list']);
  // (and the turn doesn't go by it: a change after the clock went back is still a later one)
  w.clock -= 5 * HOUR; await w.say([{ space: 'me', kind: 'account' }]); await rest(40); assert.deepEqual(await press(t, 'rules.list'), ['rules.list']); await w.say([{ space: 'me', kind: 'account' }]); await rest(40); assert.deepEqual(await press(t, 'rules.list'), ['rules.list']); assert.deepEqual(await press(t, 'rules.list'), []);
});
test('two tabs, one of them away: what the other heard is known to both when it’s back', async () => {
  const w = anything(), d = w.device(), one = d.tab(), two = d.tab(); await one.open(); await two.open(); for (const t of [one, two]) { await press(t, 'mail.list'); await press(t, 'library.get'); await press(t, 'spaces.list'); }
  // (away: its stream is let go of, and nothing the other says is heard, as a frozen tab hears nothing)
  two.drop(); d.b.quiet = true; await w.say([{ space: 'me', kind: 'mail' }]); await w.add('trip'); await rest(60); assert.deepEqual(await press(one, 'mail.list'), ['mail.list']); assert.deepEqual(await press(one, 'library.get'), ['library.get']);
  d.b.quiet = false; await two.connect(); await rest(40); assert.deepEqual(await press(two, 'mail.list'), ['mail.list'], 'the first tab had written the count down, and two’s own copy is from before'); assert.deepEqual(await press(two, 'library.get'), ['library.get']); assert.deepEqual(await press(two, 'spaces.list'), []);
});
test('two tabs: somebody ticks something in one, and each asks for its day once', async () => {
  const w = anything(), d = w.device(), one = d.tab(), two = d.tab(); await one.open(); await two.open(); const offs = [one, two].map((t) => t.route('day.get', week as never).use()); await rest(100); one.took(true); two.took(true); await w.add('task'); await rest(150);
  assert.deepEqual([one, two].map((t) => t.took(true).filter((n) => n === 'day.get').length), [1, 1]); for (const off of offs) off();
});
test('a change that lands between asking and the hello is found', async () => {
  const w = anything(), d = w.device(), was = d.tab(); await was.open(); was.drop(); const t = d.tab(); await t.start(); void t.check(); const on = [t.route('mail.list', {} as never), t.route('library.get', {} as never), t.route('rules.list', {} as never)], offs = on.map((r) => r.use()); await until(() => on.every((r) => r.data.value)); assert.equal(t.took().length, 3, 'there was nothing here, so it’s asked for at once');
  // (nobody's listening yet)
  await w.say([{ space: 'me', kind: 'mail' }]); await w.add('document'); await t.connect(); await rest(60); assert.deepEqual(t.took().sort(), ['library.get', 'mail.list']); for (const off of offs) off();
});
test('a change that comes while an answer’s on its way has it asked for again', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); let free = () => {}; const held = new Promise<undefined>((ok) => { free = () => ok(undefined); }); let n = 0; t.net.refuse = (x) => x === 'mail.list' && !n++ ? held : undefined; const off = t.route('mail.list', {} as never).use(); await until(() => n === 1); await w.say([{ space: 'me', kind: 'mail' }]); await rest(40); free(); await until(() => n === 2); await rest(20); off(); assert.deepEqual(await press(t, 'mail.list'), []);
});
test('an answer with a part missing, or a forecast from before, is asked for until it’s whole', async () => {
  let answer: object = { days: [], missing: [{ source: 'weather', label: 'Weather', message: 'x' }] }; const w = inflite({ says: (n) => n === 'day.get' ? answer : n === 'sync.pull' ? { spaces: [], more: false } : undefined }), t = w.device().tab(); await t.open(); for (let i = 0; i < 2; i++) assert.deepEqual(await press(t, 'day.get', week), ['day.get']);
  answer = { days: [{ weather: { old: '2027-01-05T09:00:00Z' } }], missing: [] }; await press(t, 'day.get', week); assert.deepEqual(await press(t, 'day.get', week), ['day.get']); answer = { days: [{ weather: {} }], missing: [] }; assert.deepEqual(await press(t, 'day.get', week), ['day.get']); assert.deepEqual(await press(t, 'day.get', week), []);
});
test('what an earlier version kept is shown, and asked for', async () => {
  const w = anything(), d = w.device(), t = d.tab(); await t.open(); await press(t, 'spaces.list'); await press(t, 'people.list'); t.drop(); for (const [key, k] of await d.db.all<Kept>('answers')) if (k.name === 'spaces.list') await d.db.write([{ in: 'answers', key, put: { ...k, by: '3.1.1' } }]); else if (k.name === 'people.list') { const { by: _, turn: __, ...was } = k; await d.db.write([{ in: 'answers', key, put: was }]); }
  const u = d.tab(); await u.open(); for (const n of ['spaces.list', 'people.list'] as const) { const r = u.route(n), off = r.use(); await until(() => r.data.value); await rest(60); off(); assert.ok(u.took().includes(n), n); assert.deepEqual(await press(u, n), []); }
});
test('somebody else signs in here: nothing that was good for the last person is for them', async () => {
  const w = anything(), d = w.device(), t = d.tab(); await t.open(); await press(t, 'spaces.list'); assert.deepEqual(await press(t, 'spaces.list'), []); await t.signedOut(); for (const x of ['answers', 'items'] as const) assert.deepEqual(await d.db.all(x), []); assert.deepEqual(await d.db.all('meta'), [['account', '']]);
  const his = d.tab({ call: (async (n: string) => { his.asked.push(n); return n === 'me.get' ? person('acc_tom', 'Tom') : n === 'sync.pull' ? { spaces: [], more: false } : { theirs: n }; }) as unknown as Call }); await his.signedIn(person('acc_tom', 'Tom')); his.net.on = 99; void his.back(); his.heard({ t: 'hello', at: 'x', marks: { ...w.of('acc_ada') } }); await rest(60); const r = his.route('spaces.list'), off = r.use(); await until(() => r.data.value); assert.deepEqual(r.data.value, { theirs: 'spaces.list' }); off();
});
test('somebody signs in while the last person’s page is still waiting to hear: what’s theirs is asked for, and that wait comes to nothing', async () => {
  const w = anything(), t = w.device().tab(); await t.start(); await t.check(); t.net.on = 99; void t.back(); await rest(5); await t.signedOut(); await t.signedIn(person(ada.account, ada.name)); t.took(true); void t.back(); t.heard({ t: 'hello', at: 'x' }); await until(() => t.asked.includes('me.get')); await rest(30); assert.equal(t.asked.filter((n) => n === 'me.get').length, 1);
});
test('an InFlite that keeps no counts is asked at once by a page that’s come back: there’s nothing to wait for', async () => {
  const w = anything(), t = w.device().tab(); await t.start(); await t.check(); t.net.on = 99; t.heard({ t: 'hello', at: 'x' }); await rest(60); const on = t.route('spaces.list'), off = on.use(); await rest(30); t.took(true); void t.back(); await rest(30); assert.ok(t.took().includes('spaces.list')); off();
});
test('a screen that broke on what was good: that’s asked for once more, and nothing else is', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); await press(t, 'spaces.list'); await press(t, 'people.list'); w.clock += 5000; t.route('people.list'); t.took(true); t.doubt(); await rest(30); assert.deepEqual(t.took(true), ['people.list']); assert.deepEqual(await press(t, 'people.list'), []);
});
test('signed out while a hello is being looked into: nothing’s written after, and nothing’s good', async () => {
  const w = anything(), d = w.device(), t = d.tab(); await t.start(); await t.check(); let free = () => {}; const held = new Promise<undefined>((ok) => { free = () => ok(undefined); }); t.net.refuse = (n) => n === 'sync.pull' ? held : undefined; void t.connect(); await rest(20); await t.signedOut(); free(); await rest(60); assert.deepEqual(await d.db.all('meta'), [['account', '']]);
});
test('counted from the beginning again, everything has moved', async () => {
  const { w, d, t } = await settledIn(); t.drop(); w.born(ada.account); const u = d.tab(); await u.open(); for (const [n, a] of PAGES) { assert.deepEqual(await press(u, n, a), [n], n); assert.deepEqual(await press(u, n, a), [], n); }
});
test('an older InFlite, or one with its counts turned off: it all goes as it did', async () => {
  const w = inflite({ marks: false }), t = w.device(nan).tab(); await t.open(); const on = t.route('day.get', week as never), off = on.use(); await rest(60); t.took(true); assert.deepEqual(await press(t, 'spaces.list'), ['spaces.list']); assert.deepEqual(await press(t, 'spaces.list'), ['spaces.list']); const soon = t.route('spaces.list'); t.took(); soon.use()(); assert.deepEqual(t.took(), [], 'three seconds, as before');
  await w.call(nan, 'items.make', { body: task('Post the parcel') }); await until(() => (on.data.value as { days: { moments: unknown[] }[] }).days[0]!.moments.length); t.drop(); const back = t.connect(); await back; assert.ok(t.took(true).filter((n) => /day\.get|sync\.pull|me\.get/.test(n)).length >= 3); off();
});
test('and where no counts have ever been said, nobody waits to hear them: what’s kept is shown, and asked for at once', async () => {
  for (const was of [false, true]) {
    const w = inflite({ marks: was }), d = w.device(nan), t = d.tab(); await t.open(); await press(t, 'spaces.list'); t.drop(); if (was) { w.marks = false; const x = d.tab(); await x.open(); x.drop(); }
    // (the stream's a while in opening)
    const u = d.tab(); await u.start(); void u.check(); const off = u.route('spaces.list', {}, { fresh: 0 }).use(); await rest(20); assert.deepEqual(u.took(), ['spaces.list'], was ? 'they were, and aren’t now' : 'never'); off();
  }
});
test('the counts are turned off while it’s open: every stream opens again, and it asks', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); await press(t, 'spaces.list'); assert.deepEqual(await press(t, 'spaces.list'), []); w.marks = false; t.drop(); await t.connect(); assert.deepEqual(await press(t, 'spaces.list'), ['spaces.list']);
  // (and on again: what moved meanwhile was counted)
  await w.say([{ space: 'me', kind: 'account' }]); await rest(30); w.marks = true; t.drop(); await t.connect(); await rest(40); assert.deepEqual(await press(t, 'spaces.list'), ['spaces.list']); assert.deepEqual(await press(t, 'spaces.list'), []);
});
test('no connection: what’s kept is shown, and it’s asked for once there is one', async () => {
  const w = anything(), d = w.device(), t = d.tab(); await t.open(); await press(t, 'spaces.list'); t.drop(); const u = d.tab(); u.net.up = false; await u.start(); const r = u.route('spaces.list'), off = r.use(); await until(() => r.error.value?.code === 'offline'); assert.ok(r.data.value); assert.equal(r.stale.value, true); u.net.up = true; await u.connect(); await until(() => !r.error.value && !r.stale.value); off();
});
test('the browser clears what’s kept under an open page: nothing in it is good', async () => {
  const w = anything(), d = w.device(), t = d.tab(); await t.open(); await press(t, 'mail.list'); await press(t, 'mail.list'); await d.db.write([], ['items', 'answers', 'meta']); assert.deepEqual(await press(t, 'mail.list'), ['mail.list']); t.drop(); await t.connect(); await rest(40); assert.deepEqual(await press(t, 'mail.list'), ['mail.list']); assert.deepEqual(await press(t, 'mail.list'), []);
});
test('something heard while the hello’s still being seen to: what it’s about is asked for once, and nothing else is', async () => {
  const w = anything(), d = w.device(), t = d.tab(); await t.open(); for (const n of ['spaces.list', 'library.get', 'rules.list', 'photo.list', 'plans.list'] as const) await press(t, n, {}); t.drop(); const u = d.tab(); let free = () => {}; const held = new Promise<undefined>((ok) => { free = () => ok(undefined); }); u.net.refuse = (n) => n === 'sync.pull' ? held : undefined;
  await u.start(); const who = u.check(), offs = (['spaces.list', 'library.get', 'rules.list', 'photo.list', 'plans.list'] as const).map((n) => u.route(n, {} as never, { fresh: 0 }).use()), back = u.connect(); await rest(20); await w.say([{ space: 'me', kind: 'account' }]); await rest(30); free(); await Promise.all([who, back]); await rest(200);
  assert.deepEqual(u.took().sort(), ['plans.list', 'rules.list', 'spaces.list']); for (const off of offs) off();
});
test('the stream says it before the answer to it has come: the sync and the day are still asked for once', async () => {
  const w = inflite(); let free = () => {}; const t = w.device(nan).tab(); await t.open(); const { id } = await t.items.make(task('Ring the vet')).saved, on = t.route('day.get', week as never), off = on.use(); await rest(120); t.took(true);
  // (the answer's held up on its way back)
  const held = new Promise<void>((ok) => { free = ok; }); w.slow = (n) => n === 'items.change' ? held : undefined; const done = t.items.change(id, { data: { done: new Date().toISOString() } }).saved; await rest(80); free(); await done; await rest(200);
  assert.deepEqual(t.took(true), ['items.change', 'sync.pull', 'day.get']); assert.deepEqual(await press(t, 'day.get', week), []); off();
});

/* ---- things that go, and copies that are taken back ---- */
test('somebody removed, a thing of a shared space taken away, and a space left: whoever keeps a copy hears at once, and of nothing else', async () => {
  const w = inflite(); await shared(w.env, 'spc_home', 'Home', [[nan, 'owner'], [maya, 'edit']]); const make = async (body: object) => ((await w.call(maya, 'items.make', { body: { space: 'spc_home', ...body } })) as { item: Item }).item, them = await make({ type: 'person', title: 'Jo Reyes', data: {} }), list = await make({ type: 'document', title: 'Shopping', data: { kind: 'note', body: '<p>Milk</p>' } });
  const t = w.device(nan).tab(); let gone = 0; const stop = onGone(() => { gone++; }); await t.open(); await press(t, 'people.list'); await press(t, 'spaces.list'); assert.equal(gone, 0);
  const { version } = list; await w.call(maya, 'items.change', { params: { id: list.id }, body: { version, title: 'Shopping for Saturday' } }); await rest(60); assert.equal(gone, 0); await w.call(maya, 'items.remove', { params: { id: list.id }, query: { version: version + 1 } }); await until(() => gone === 1);
  await w.call(maya, 'items.remove', { params: { id: them.id }, query: { version: them.version } }); await until(() => gone === 2); assert.deepEqual(await press(t, 'people.list'), ['people.list']);
  // (one of their own that they take away themselves is no news, here or on another device; nor is one they take out of a space here)
  const own = await t.items.make(task('Ring the vet')).saved; await t.items.remove(own.id).saved; const far = (await w.call(nan, 'items.make', { body: task('Post the parcel') }) as { item: Item }).item; await rest(60); await w.call(nan, 'items.remove', { params: { id: far.id }, query: { version: far.version } }); const mine = await make(task('Buy a kite')); await rest(60); t.item(mine.id); await rest(10); await t.items.remove(mine.id).saved; await rest(100); assert.equal(gone, 2);
  // (one that's moved back to somebody's own things has gone from here as well)
  const kept = await make({ type: 'event', title: 'A surprise', allDay: day(1), allDayUntil: day(1), data: {} }); await rest(60); await w.call(maya, 'items.change', { params: { id: kept.id }, body: { version: kept.version, space: 'me' } }); await until(() => gone === 3);
  // (left, or taken out of it: the next sync says so)
  await w.env.DB.prepare("DELETE FROM members WHERE account = 'acc_ada' AND space = 'spc_home'").run(); await t.pull(); assert.equal(gone, 4); assert.deepEqual(await press(t, 'spaces.list'), ['spaces.list'], 'and it’s seen in the spaces themselves'); stop(); stop();
});
test('somebody removed on this device: whoever keeps a copy hears at once, with no word from the stream', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); let gone = 0; const stop = onGone(() => { gone++; }); const p = await w.add('person', 'per_00000000000000000001'); await rest(60); t.item(p.id); await rest(10); await w.drop(p.id); await until(() => gone === 1); stop();
});
test('what’s changed here has moved, though the word of it never comes', async () => {
  const { w, t } = await settledIn(); w.lose = () => true; await t.items.make(task('Post the parcel')).saved; await rest(60); t.took(true); assert.deepEqual(await press(t, 'day.get', week), ['day.get']); assert.deepEqual(await press(t, 'spaces.list'), []);
});

test('something of theirs that no sync finds has gone: it’s said by itself, or found as the page opens, and copies are taken back once what they’re made from is known to be from before', async () => {
  const w = anything(), d = w.device(), t = d.tab(); await t.open(); const on = t.route('fitness.get'), off = on.use(), people = t.route('people.list'); await press(t, 'people.list'); await rest(40); let gone = 0, were: boolean[] = []; const stop = onGone(() => { gone++; were = [on.stale.value, people.stale.value]; }), kept = async (n: string) => (await d.db.all('answers')).some(([k]) => k.startsWith(n));
  await w.say([{ space: 'me', kind: 'fitness' }]); await rest(60); assert.equal(gone, 0, 'a new ride takes nothing away');
  await w.say([{ space: 'me', kind: 'fitness' }, { space: 'me', kind: 'gone' }]); await until(() => gone === 1); assert.deepEqual(were, [true, false], 'the one it may be in isn’t to be copied from, on the screen or not'); await until(() => !on.stale.value); await w.say([{ space: 'me' }, { space: 'me', kind: 'gone' }]); await until(() => gone === 2); assert.deepEqual(were, [true, true]); off(); await rest(40);
  // (nor is it in what's written down, to be opened on with no connection; what it has nothing to do with stays)
  assert.ok(!(await kept('people.list')) && await kept('fitness.get'));
  // (while the app was shut. One that's opened with nothing kept has nothing to take back)
  t.drop(); await w.say([{ space: 'me', kind: 'fitness' }, { space: 'me', kind: 'gone' }]); await d.tab().open(); await until(() => gone === 3); await d.tab().open(); await rest(60); assert.equal(gone, 3, 'once'); await w.device().tab().open(); await rest(60); assert.equal(gone, 3); stop();
  // (an InFlite that says no counts says this all the same)
  const old = anything(); old.marks = false; const u = old.device().tab(); await u.open(); const r = u.route('fitness.get'), o = r.use(); await rest(60); let heard = 0, stale = false; const end = onGone(() => { heard++; stale = r.stale.value; }); await old.say([{ space: 'me', kind: 'fitness' }, { space: 'me', kind: 'gone' }]); await until(() => heard === 1); assert.equal(stale, true); o(); end();
});

/* ---- found by going over it again ---- */
test('a page that takes an answer some minutes old doesn’t take one from before something changed, when the stream was away', async () => {
  const w = inflite(); await shared(w.env, 'spc_home', 'Home', [[nan, 'owner'], [maya, 'edit']]); const t = w.device(nan).tab(), ask = { query: { kind: 'all' } }; await t.open(); await press(t, 'spaces.list'); await press(t, 'fitness.get'); await rest(60); for (const [n, a] of [['library.get', ask], ['spaces.list', {}], ['fitness.get', {}]] as [RouteName, object][]) { const off = t.route(n, a as never, { fresh: HOUR }).use(); await rest(80); off(); }
  w.clock += 10_000; t.drop(); await w.call(maya, 'items.make', { body: { space: 'spc_home', type: 'document', title: 'Whitby packing', data: { kind: 'note', body: 'x' } } }); w.clock += 30_000; await t.connect(); await rest(100); t.took(true);
  const r = t.route('library.get', ask as never, { fresh: HOUR }), off = r.use(), off2 = t.route('spaces.list', {}, { fresh: HOUR }).use(); await rest(200); assert.deepEqual(t.took(), ['library.get'], 'and what hasn’t changed is still good'); assert.ok(JSON.stringify(r.data.value).includes('Whitby packing')); off(); off2();
  t.drop(); await w.say([{ space: nan.account, kind: 'fitness' }]); await t.connect(); await rest(100); t.took(true); t.route('fitness.get', {}, { fresh: HOUR }).use()(); const on = t.route('fitness.get', {}, { fresh: HOUR }).use(); await rest(100); assert.deepEqual(t.took(), ['fitness.get']); on();
});
/** What a tab from an earlier release does with a change: it gets it, writes it down, and says nothing of what's moved, which it knows nothing of. */
const older = async (w: ReturnType<typeof inflite>, db: Db) => {
  const seq = await db.get<Record<string, number>>('meta', 'seq') ?? {}, r = await w.call(nan, 'sync.pull', { query: { since: Object.entries(seq).map(([s, n]) => `${s}:${n}`).join(',') } }) as { spaces: { space: string; seq: number; items: Item[]; gone: string[] }[] };
  await db.write([...r.spaces.flatMap((s) => s.items.map((i) => ({ in: 'items' as const, key: i.id, put: i }))), { in: 'meta', key: 'seq', put: { ...seq, ...Object.fromEntries(r.spaces.map((s) => [s.space, s.seq])) } }]); return r.spaces.flatMap((s) => s.items.map((i) => i.id));
};
test('a tab from an earlier release gets a change first: this one sees it all the same, told by the stream, by that tab, or as it’s next opened', async () => {
  const w = inflite(), d = w.device(nan), hears: ((m: TabNote) => void)[] = [], t = d.tab({ tabs: { post() {}, hear: (f) => { hears.push(f); } } }); await t.open(); const made = async (title: string) => { const lose = w.lose; w.lose = () => true; await w.call(nan, 'items.make', { body: task(title) }); w.lose = lose; const ids = await older(w, d.db); return ids; }, r = t.route('day.get', week as never), off = r.use(), says = (x: string) => JSON.stringify(r.data.value).includes(x); await rest(60);
  await made('Post the parcel'); await w.say([{ space: nan.account, seq: 1 }]); await until(() => says('Post the parcel')); await rest(60); t.took(true);
  const ids = await made('Ring the vet'); for (const f of hears) f({ t: 'items', ids }); await until(() => says('Ring the vet')); off(); await rest(60);
  t.drop(); await made('Buy a kite'); const u = d.tab(); await u.open(); const again = u.route('day.get', week as never, { fresh: 0 }), off2 = again.use(); await rest(200); assert.ok(JSON.stringify(again.data.value).includes('Buy a kite')); off2(); assert.deepEqual(await press(u, 'day.get', week), [], 'and it’s good from then on');
});
test('a first request that was on its way as the stream opened, and fails, is tried once more; and not for ever', async () => {
  const { w, d, t: t0 } = await settledIn(); t0.drop(); for (const all of [false, true]) {
    const t = d.tab(); let n = 0, fail = () => {}; const held = new Promise<CallFailed>((ok) => { fail = () => ok(new CallFailed('source_down')); }); await t.start(); void t.check(); t.net.refuse = ((x: string) => x !== 'day.get' ? undefined : !n++ ? held : all ? new CallFailed('source_down') : undefined) as never;
    const r = t.route('day.get', { query: { from: day(all ? 30 : 20), to: day(35) } }), off = r.use(); await until(() => n === 1); void t.connect(); await rest(150); fail(); await rest(150); assert.equal(n, 2); assert.equal(r.error.value?.code, all ? 'source_down' : undefined); off(); t.drop();
  } void w;
});
test('People says who’s next with whom: once that’s over it’s asked for again before long', async (x) => {
  const at = (h: number, m = 0) => Date.UTC(2027, 0, 12, h, m); x.mock.timers.enable({ apis: ['Date'], now: at(8) }); const w = inflite(), t = w.device(nan).tab(); await t.open();
  const { item: ben } = await w.call(nan, 'items.make', { body: { type: 'person', title: 'Ben Nolan', data: { kind: 'person', emails: ['ben@example.com'], phones: [] } } }) as { item: Item }; await w.call(nan, 'items.make', { body: { type: 'event', title: 'Coffee', starts: new Date(at(9)).toISOString(), ends: new Date(at(10)).toISOString(), data: {}, links: [ben.id] } }); await rest(100);
  const r = t.route('people.list'), line = () => r.data.value!.people.find((p) => p.id === ben.id)?.detail; await press(t, 'people.list'); assert.match(line() ?? '', /Coffee/); x.mock.timers.setTime(at(10, 5)); await t.back(); assert.deepEqual(await press(t, 'people.list'), ['people.list']); assert.doesNotMatch(line() ?? '', /Coffee/);
});
for (const back of [false, true]) test(`a button brings everything up to date${back ? ', with the clock put back an hour' : ''}: its own word lost, or about something else, or just after somebody else’s change`, async () => {
  const w = inflite(), t = w.device(nan).tab(); await t.open(); await w.call(nan, 'items.make', { body: task('Ring the vet') }); await rest(100); const offs = ([['spaces.list', {}], ['plans.list', {}], ['day.get', week]] as [RouteName, object][]).map(([n, a]) => t.route(n, a as never).use()), shift = () => { w.clock += back ? -HOUR : 5000; }; await rest(100); t.took(true);
  shift(); w.lose = () => true; await t.echoed(); await rest(100); assert.deepEqual([...new Set(t.took())].sort(), ['day.get', 'plans.list', 'spaces.list']); w.lose = null;
  shift(); const go = t.echoed(); await rest(5); await w.say([{ space: 'me', kind: 'account' }]); await go; await rest(100); assert.ok(t.took().includes('plans.list'));
  await w.call(nan, 'items.make', { body: task('Post the parcel') }); await rest(100); t.took(true); w.clock += 1900; const then = t.echoed(); await rest(5); await w.say([{ space: 'me', kind: 'account' }]); await then; await rest(100); assert.ok(t.took().includes('plans.list')); for (const off of offs) off();
});
test('the counts begin again on a stream that’s open, so a note has none: it’s moved', async () => {
  const w = anything(), t = w.device().tab(); for (let i = 0; i < 9; i++) w.of('acc_ada').account++; await t.open(); await press(t, 'rules.list'); assert.deepEqual(await press(t, 'rules.list'), []); w.marks = false; await w.say([{ space: 'me', kind: 'account' }]); await rest(60); assert.deepEqual(await press(t, 'rules.list'), ['rules.list']); assert.deepEqual(await press(t, 'rules.list'), []);
});

/* ---- buttons, timers, pages made ahead, and when it's from ---- */
test('after a button: the word of it is waited for, and only what it’s about is asked for; when none comes, all of core is', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); const offs = (['spaces.list', 'library.get', 'plans.list'] as const).map((n) => t.route(n, {} as never).use()); await rest(100); t.took(true);
  const go = t.echoed(); await rest(10); await w.add('document'); await go; await rest(60); assert.deepEqual(t.took().sort(), ['library.get', 'plans.list']); await rest(100);
  // (it was said before the button had its answer)
  w.clock += 5000; await w.add('document'); await rest(10); await t.echoed(); await rest(60);
  // (or somebody else's change was: that can't be told, so what isn't counted is asked for once more)
  assert.deepEqual(t.took().sort(), ['library.get', 'plans.list', 'plans.list']); w.clock += 5000;
  // (about something else: what isn't counted is asked for all the same)
  const other = t.echoed(); await w.say([{ space: 'me', kind: 'account' }]); await other; await rest(60); assert.deepEqual(t.took().sort(), ['plans.list', 'spaces.list']); w.clock += 5000;
  await t.echoed(); await rest(60); assert.deepEqual(t.took().sort(), ['library.get', 'plans.list', 'spaces.list']); t.net.silent = true; await t.echoed(); assert.deepEqual(t.took().sort(), ['library.get', 'plans.list', 'spaces.list'], 'not caught up: at once'); for (const off of offs) off();
});
test('what’s asked for by the clock isn’t while the page is hidden, and is once when it’s back', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); const r = t.route('weather.get', {} as never, { every: 300 }), off = r.use(); await rest(150); assert.ok(t.took().filter((n) => n === 'weather.get').length >= 3); t.net.hidden = true; await rest(60); t.took(); await rest(150); assert.deepEqual(t.took(), []); t.net.hidden = false; void t.back(); await rest(20); assert.deepEqual(t.took(), ['weather.get']); await rest(100); assert.ok(t.took().length, 'and it goes on'); off(); await rest(60); t.took(); await rest(100); assert.deepEqual(t.took(), []);
});
test('a page made ahead asks only for what there’s nothing of, and isn’t on the screen', async () => {
  const w = anything(), t = w.device().tab(); await t.open(); await press(t, 'people.list'); w.clock += 7 * HOUR; t.took(); const a = t.route('people.list'), b = t.route('fitness.get', {} as never); a.use(true); b.use(true); await until(() => b.data.value); assert.deepEqual(t.took(), ['fitness.get']); await w.say([{ space: 'me', kind: 'fitness' }]); await rest(60); assert.deepEqual(t.took(), []); assert.equal(asOf(), undefined);
});
test('when what’s on the screen is from: the oldest of it, by when it was last known to be good', async () => {
  const w = anything(), d = w.device(), t = d.tab(), noon = Date.UTC(2027, 0, 5, 12), set = (ms: number) => { w.clock = noon + ms - Date.now(); }, near = (ms: number) => assert.ok(Math.abs((asOf() ?? 0) - noon - ms) < 2000, `${asOf()}`); set(0); await t.open(); assert.equal(asOf(), undefined); const off = t.route('people.list', {}, { fresh: 0 }).use(); await rest(30); near(0);
  set(HOUR); const off2 = t.route('library.get').use(); await rest(30); near(0); off(); near(HOUR); set(2 * HOUR); const again = t.route('people.list').use(); await rest(30); off2(); near(2 * HOUR); again(); assert.equal(asOf(), undefined);
  // (opened with no connection: when it was answered)
  t.drop(); set(26 * HOUR); const u = d.tab(); u.net.up = false; await u.start(); const r = u.route('people.list'); r.use(); await until(() => r.error.value); near(2 * HOUR);
});
