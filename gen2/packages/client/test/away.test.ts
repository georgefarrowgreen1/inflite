// What's kept on a device is shown for 30 days with no word from InFlite that it's still them, and then not until there is one. What hasn't been sent waits, and goes.
import test from 'node:test'; import assert from 'node:assert/strict';
import { CallFailed } from '../src/call.ts'; import { goneBy, LONG } from '../src/away.ts'; import { memoryDb, type Db } from '../src/db.ts'; import { browser, core, person, rest, until } from './core.ts';
const DAY = 864e5, FROM = Date.parse('2026-12-01T09:00:00Z');
const dinner = { type: 'event' as const, title: 'Dinner', starts: '2026-12-21T19:00:00Z', ends: '2026-12-21T21:00:00Z', data: {} };
/** Ada, who has a dinner kept and a lunch that hasn't been sent, and then no connection. `at` is what her device's clock says. */
async function left() {
  const server = core(), db = memoryDb(), clock = { at: FROM }, now = () => clock.at, dep = { now, reachable: () => server.net !== 'down' }, b = browser(server, db), t = b.tab(dep); await t.signedIn(person()); const kept = await t.items.make(dinner).saved, l = t.route('items.list'); l.use(); await until(() => l.data.value); await t.kept.set('draft:doc_1', 'Half a line'); await rest();
  server.net = 'down'; const lunch = t.items.make({ ...dinner, title: 'Lunch' }); await lunch.kept; await rest(); server.log.length = 0;
  /** Opened again, with whatever connection there is. */
  const opened = async (o: { days?: number; db?: Db } = {}) => { if (o.days !== undefined) clock.at = FROM + o.days * DAY; const x = browser(server, o.db ?? db).tab(dep); const who = await x.start(); return Object.assign(x, { who }); };
  return { server, db, clock, dep, b, t, kept: kept.id, lunch: lunch.id, opened };
}
type Tab = Awaited<ReturnType<Awaited<ReturnType<typeof left>>['opened']>>;
/** Nothing that's kept can be had from it, however it's asked. */
async function hidden(x: Tab, id: string, why = '') {
  assert.equal(x.who, null, why); assert.equal(x.me.value, null, why); assert.equal(x.shut(), 'acc_ada', why); assert.equal(x.waiting.value, 0); assert.equal(await x.kept.get('draft:doc_1'), undefined); assert.deepEqual(await x.items.all(), [], why);
  const l = x.route('items.list'), off = l.use(), i = x.item(id).item; i.value; await rest(); assert.equal(l.data.value, undefined, why); assert.ok(!i.value, why); off();
}
const shown = async (x: Tab, id: string, why = '') => { assert.equal(x.who?.name, 'Ada', why); assert.equal(x.shut(), '', why); const l = x.route('items.list'), off = l.use(); await until(() => l.data.value?.items.some((i) => i.id === id)); off(); assert.equal(x.waiting.value, 1, why); };

const shownOnly = async (x: Tab, why: string) => { assert.equal(x.who?.name, 'Ada', why); assert.equal(x.shut(), '', why); };

test('29 days with no connection: all of it’s there', async () => { const a = await left(); await shown(await a.opened({ days: 29 }), a.kept); });
for (const days of [31, 400]) test(`${days} days: nothing that’s kept is shown, none of it’s gone, and once it’s them it’s all back and what wasn’t sent goes, once`, async () => {
  const a = await left(), had = { items: await a.db.all('items'), answers: await a.db.all('answers'), queue: await a.db.all('queue'), keys: await a.db.all('keys') }, x = await a.opened({ days }); await hidden(x, a.kept);
  // (asked, and not answered: it stays as it is, however often)
  for (let i = 0; i < 3; i++) assert.equal(await x.check(), null); await hidden(x, a.kept); assert.equal(x.outs(), 0); for (const t of ['items', 'answers', 'queue', 'keys'] as const) assert.deepEqual(await a.db.all(t), had[t], t); assert.equal(a.server.log.length, 0);
  a.server.net = 'up'; assert.equal((await x.check())?.name, 'Ada'); assert.equal(x.shut(), ''); assert.equal(x.me.value?.name, 'Ada'); assert.equal(await x.kept.get('draft:doc_1'), 'Half a line'); await until(() => !x.waiting.value); assert.deepEqual(a.server.log.map((l) => (l.body as { title: string }).title), ['Lunch']); await until(async () => (await x.items.all()).length === 2);
  // and it's 30 days from then
  a.server.net = 'down'; assert.equal((await a.opened({ days: days + 29 })).who?.name, 'Ada'); assert.equal((await a.opened({ days: days + 31 })).who, null);
});
test('being opened now and then with no connection doesn’t start it again', async () => {
  const a = await left(); for (const days of [3, 9, 9.5, 20, 29]) await shown(await a.opened({ days }), a.kept, String(days)); await hidden(await a.opened({ days: 30 }), a.kept);
});
test('the clock put back doesn’t show what was hidden, nor win any more time', async () => {
  const a = await left(); await hidden(await a.opened({ days: 31 }), a.kept); for (const days of [5, 0, -400, 2]) await hidden(await a.opened({ days }), a.kept, String(days));
  // (put back before it was up: what's gone by already still counts, and so does what goes by from there)
  const b = await left(); await shown(await b.opened({ days: 20 }), b.kept); await shown(await b.opened({ days: 0 }), b.kept); await shown(await b.opened({ days: 9 }), b.kept); await hidden(await b.opened({ days: 11 }), b.kept);
});
test('the clock wrongly forward and then right again: nothing’s lost, and InFlite’s word is all it takes', async () => {
  const a = await left(), had = await a.db.all('queue'); await hidden(await a.opened({ days: 4000 }), a.kept); const x = await a.opened({ days: 1 }); assert.deepEqual(await a.db.all('queue'), had); a.server.net = 'up'; await x.check(); await until(() => !x.waiting.value && a.server.items.has(a.lunch)); a.server.net = 'down'; assert.equal((await a.opened({ days: 29 })).who?.name, 'Ada');
  // (confirmed while it was years ahead: it doesn't then go on for years)
  const b = await left(); b.server.net = 'up'; b.clock.at = FROM + 4000 * DAY; await b.t.check(); b.server.net = 'down'; assert.equal((await b.opened({ days: 1 })).who?.name, 'Ada'); assert.equal((await b.opened({ days: 29 })).who?.name, 'Ada'); assert.equal((await b.opened({ days: 32 })).who, null);
});
test('a device from before this has no date: it counts from now, and nobody’s shut out', async () => {
  const a = await left(); await a.db.write([{ in: 'meta', key: 'sure' }, { in: 'meta', key: 'gone' }]); await shown(await a.opened({ days: 200 }), a.kept); await rest(); await shown(await a.opened({ days: 229 }), a.kept); await hidden(await a.opened({ days: 231 }), a.kept);
});
test('only InFlite’s own word that it’s them will do', async () => {
  const a = await left(), x = await a.opened({ days: 31 }); a.server.net = 'up';
  for (const code of ['busy', 'slow_down', 'broken', 'not_allowed'] as const) { a.server.refuse = () => new CallFailed(code); await x.check(); await hidden(x, a.kept, code); } a.server.refuse = null;
  // (what a network that wants signing in to gives in its place)
  const was = a.server.who; a.server.who = {} as never; await x.check(); a.server.net = 'down'; await hidden(x, a.kept); a.server.net = 'up'; assert.equal((await a.db.all('queue')).length, 1); a.server.who = was; await x.check(); assert.equal(x.me.value?.name, 'Ada');
});
test('InFlite says it’s them, and then the connection goes: it’s all there, and what’s waiting still waits', async () => {
  const a = await left(), x = await a.opened({ days: 31 }); a.server.net = 'up'; a.server.refuse = (n) => { if (n === 'me.get') a.server.net = 'down'; return undefined; }; await x.check(); assert.equal(x.me.value?.name, 'Ada'); await rest(); assert.equal(x.waiting.value, 1); a.server.refuse = null; await shown(await a.opened({ days: 32 }), a.kept);
});
test('InFlite says it’s them, and this device has no room to write that down: it’s all shown, and a page that stays open goes by what it heard', async (t) => {
  const a = await left(); let full = true; t.after(() => { full = false; }); const db: Db = { ...a.db, write: async (w, c, who) => { if (full) throw new Error('full'); return a.db.write(w, c, who); } }; a.server.net = 'up';
  // (online every day, and not once is there room)
  for (const days of [10, 20, 29, 31, 60]) { const x = await a.opened({ days, db }); await x.check(); assert.equal(x.me.value?.name, 'Ada', String(days)); assert.equal(x.shut(), '', String(days)); assert.equal(await x.kept.get('draft:doc_1'), 'Half a line'); assert.equal(await x.lapsed(), false, String(days)); }
  a.server.net = 'down'; const x = await a.opened({ days: 90, db }); await hidden(x, a.kept); a.server.net = 'up'; await x.check(); assert.equal(x.me.value?.name, 'Ada'); a.server.net = 'down'; a.clock.at += 29 * DAY; assert.equal(await x.lapsed(), false); a.clock.at += 2 * DAY; assert.equal(await x.lapsed(), true);
  // (and it's written down as soon as there's room)
  full = false; a.server.net = 'up'; await x.check(); assert.equal(x.shut(), ''); a.server.net = 'down'; assert.equal((await a.opened({ days: 90 + 31 + 29 })).who?.name, 'Ada');
});
test('another tab hears InFlite’s word with no room to write it down: both go by it', async (t) => {
  const a = await left(); let full = false; t.after(() => { full = false; }); const db: Db = { ...a.db, write: async (w, c, who) => { if (full) throw new Error('full'); return a.db.write(w, c, who); } }, b = browser(a.server, db), one = b.tab(a.dep), two = b.tab(a.dep); await one.start(); await two.start(); full = true; a.server.net = 'up'; a.clock.at += 29 * DAY; await one.check(); await rest(); a.clock.at += 9 * DAY; assert.equal(await one.lapsed(), false); assert.equal(await two.lapsed(), false); a.clock.at += 22 * DAY; assert.equal(await two.lapsed(), true);
});
test('they’re signed out: nothing’s left to read, and what they hadn’t sent waits for them', async () => {
  const a = await left(), x = await a.opened({ days: 31 }); a.server.net = 'up'; const ada = a.server.who; a.server.who = null; assert.equal(await x.check(), null); assert.equal(x.shut(), ''); assert.equal(x.outs(), 1); assert.deepEqual([await a.db.all('items'), await a.db.all('answers'), (await a.db.all('queue')).length, await a.db.get('meta', 'me')], [[], [], 1, undefined]); assert.equal(a.server.log.length, 0);
  a.server.who = ada; await x.signedIn(ada!); await until(() => !x.waiting.value && a.server.items.has(a.lunch));
});
test('it’s somebody else: they see nothing of it, and nothing’s sent as them', async () => {
  const a = await left(), x = await a.opened({ days: 31 }); a.server.net = 'up'; a.server.items.clear(); a.server.who = person('acc_tom', 'Tom'); await x.check(); assert.equal(x.me.value?.name, 'Tom'); await rest(); assert.equal(x.waiting.value, 0); assert.equal(a.server.log.length, 0); assert.deepEqual(await x.items.all(), []); assert.equal((await a.db.all('queue')).length, 1);
});
test('nobody’s signed in here: there’s nothing to be shut', async () => {
  const x = browser(core()).tab({ now: () => FROM }); assert.equal(await x.start(), null); assert.equal(x.shut(), ''); assert.equal(await x.lapsed(), false);
  const a = await left(); a.server.net = 'up'; await a.t.signedOut(); const y = await a.opened({ days: 400 }); assert.equal(y.who, null); assert.equal(y.shut(), '');
});
test('a page that’s stayed open is shut too, by whichever tab it’s seen, and InFlite’s word in one opens the other', async () => {
  const a = await left(), two = a.b.tab(a.dep); await two.start(); a.clock.at += 29 * DAY; assert.equal(await a.t.lapsed(), false); a.clock.at += 2 * DAY; assert.equal(await a.t.lapsed(), true); assert.equal(await two.lapsed(), true); assert.equal(a.t.shut(), 'acc_ada'); assert.deepEqual(await two.items.all(), []); assert.equal(await two.kept.get('draft:doc_1'), undefined);
  // (what's being typed as it's shut is still kept)
  await two.kept.set('draft:doc_1', 'A whole line'); const three = await a.opened(); assert.equal(three.who, null); a.server.net = 'up'; await a.t.check(); await until(() => !two.shut()); assert.equal(a.t.shut(), ''); assert.equal(await two.kept.get('draft:doc_1'), 'A whole line'); assert.equal(await two.lapsed(), false);
});
test('one that began shut opens as another tab hears who it is; and a tab that missed it goes by what’s written', async () => {
  const a = await left(); a.clock.at += 31 * DAY; const one = a.b.tab(a.dep), two = a.b.tab(a.dep); await Promise.all([one.start(), two.start()]); assert.deepEqual([one.shut(), two.shut()], ['acc_ada', 'acc_ada']); a.server.net = 'up'; await one.check(); await until(() => two.me.value?.name === 'Ada'); assert.equal(two.shut(), '');
  a.b.quiet = true; a.clock.at += 29 * DAY; await one.check(); a.clock.at += 2 * DAY; assert.equal(await two.lapsed(), false);
});
test('the clock wrongly back, and then right again: only what really went by counts', async () => {
  const a = await left(); for (const days of [1, -20_000, 2, -365, 2.01, 28.9]) await shown(await a.opened({ days }), a.kept, String(days)); await hidden(await a.opened({ days: 30 }), a.kept);
  // (a week behind and then right, each day)
  const b = await left(); for (let d = 1; d < 30; d++) for (const days of [d, d - 7, d + .001]) await shown(await b.opened({ days }), b.kept, String(days)); await hidden(await b.opened({ days: 30 }), b.kept);
});
test('the clock put back each time it’s opened: that many times is as many days', async () => {
  const a = await left(); let n = 0; for (; n < 60; n++) { if (!(await a.opened({ days: 1.05 })).who) break; await rest(1); if (!(await a.opened({ days: 1 })).who) break; await rest(1); } assert.ok(n >= 29 && n <= 31, `${n} days`);
});
test('confirmed while the clock was wrong, and then it’s put right: it goes by when that really was', async () => {
  // (InFlite's own answer says what the time is. `off`: how far out the device's clock is)
  for (const off of [60, -365]) { const a = await left(), real = () => FROM; a.server.net = 'up'; a.clock.at = FROM + off * DAY; const x = a.b.tab({ ...a.dep, real }); await x.start(); await x.check(); a.server.net = 'down'; await shownOnly(await a.opened({ days: off + 2 }), `${off}, still wrong`); await shownOnly(await a.opened({ days: 5 }), `${off}, right again`); await shownOnly(await a.opened({ days: 29 }), `${off}, 29 days`); await hidden(await a.opened({ days: 31 }), a.kept, String(off)); }
  const a = await left(); a.server.net = 'up'; a.clock.at = FROM + 60 * DAY; const x = a.b.tab({ ...a.dep, real: () => FROM }); await x.start(); await x.check(); a.server.net = 'down'; await hidden(await a.opened({ days: 45 }), a.kept);
});
test('it’s counted by what goes by, a look at a time', () => {
  assert.deepEqual(goneBy(100, undefined, 150), { of: 100, ms: 50, last: 150 }); assert.deepEqual(goneBy(100, { of: 100, ms: 50, last: 150 }, 120), { of: 100, ms: 50, last: 120, high: [150, 50] }); assert.deepEqual(goneBy(200, { of: 100, ms: 9e9, last: 150 }, 260), { of: 200, ms: 60, last: 260 }); assert.deepEqual(goneBy(undefined, undefined, 7), { of: 7, ms: 0, last: 7 }); assert.equal(LONG, 30 * DAY);
});
