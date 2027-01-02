import test from 'node:test'; import assert from 'node:assert/strict';
import type { ItemOf } from '@inflite/contract';
import { CallFailed } from '../src/call.ts'; import { memoryDb } from '../src/db.ts'; import type { Op } from '../src/queue.ts'; import { browser, core, person, rest, until } from './core.ts';
const dinner = { type: 'event' as const, title: 'Dinner', starts: '2026-12-21T19:00:00Z', ends: '2026-12-21T21:00:00Z', data: {} };
const note = (body: string) => ({ type: 'document' as const, title: 'Packing', data: { kind: 'note' as const, body } });
async function signed(server = core(), db = memoryDb(), o: { reachable?: () => boolean } = {}) { const b = browser(server, db), t = b.tab(o); await t.signedIn(person()); return { server, b, t, db }; }

test('something made here shows at once, and is sent once', async () => {
  const { server, t } = await signed(), made = t.items.make(dinner);
  assert.equal(t.item(made.id).item.value?.title, 'Dinner'); assert.equal(t.waiting.value, 1);
  const done = await made.saved; assert.equal(done.item?.title, 'Dinner'); assert.equal(t.waiting.value, 0); assert.equal(server.log.length, 1); assert.equal(server.items.get(made.id)?.version, 1);
});
test('offline changes survive closing, and go in the order they were made', async () => {
  const server = core(), db = memoryDb(), { t } = await signed(server, db); const kept = await t.items.make(note('<p>One</p>')).saved;
  server.net = 'down'; const a = t.items.make(dinner), b = t.items.make({ ...dinner, title: 'Lunch', links: [a.id] }); t.items.change(kept.id, { title: 'Bags' }); t.items.remove(b.id); const c = t.items.make({ ...dinner, title: 'Tea' }); t.items.change(c.id, { starts: '2026-12-22T15:00:00Z' });
  await until(async () => (await db.all('queue')).length === 3); assert.equal(t.item(c.id).item.value?.ends, '2026-12-22T17:00:00.000Z', 'moving the start keeps the length');
  // closed and opened again, still offline: it's all there
  const again = browser(server, db).tab(); await again.start(); assert.equal(again.me.value?.name, 'Ada'); assert.equal(again.waiting.value, 3); await until(() => again.item(kept.id).item.value?.title === 'Bags'); assert.equal(again.item(a.id).item.value?.title, 'Dinner');
  server.net = 'up'; server.log.length = 0; await again.flush(); assert.equal(again.waiting.value, 0);
  assert.deepEqual(server.log.map((l) => l.name), ['items.make', 'items.change', 'items.make']); assert.deepEqual(server.log.map((l) => (l.body as { title?: string }).title), ['Dinner', 'Bags', 'Tea']); assert.equal(server.items.size, 3); assert.equal(server.items.get(c.id)?.starts, '2026-12-22T15:00:00Z');
});
test('an answer that never came back doesn’t do it twice, even once the key has been forgotten', async () => {
  const { server, t } = await signed(), i = (await t.items.make(note('<p>One</p>')).saved).id; server.log.length = 0;
  server.net = 'lost'; const ch = t.items.change(i, { title: 'Bags' }); await until(() => server.log.length === 1); server.net = 'up'; await ch.saved;
  assert.equal(server.log.length, 1); assert.equal(server.items.get(i)?.version, 2);
  // a week later: the key means nothing any more, and the version has moved on because of our own change
  server.net = 'lost'; const more = t.items.change(i, { data: { body: '<p>Two</p>' } }); await until(() => server.log.length === 2); await rest(); server.net = 'down'; const ops = await until(async () => (await t.changes.value.size) && 1); assert.ok(ops);
  server.refuse = (n, a) => { if (n === 'items.change' && a.key) { server.refuse = null; return new CallFailed('changed_elsewhere', undefined, { current: 3 }); } return undefined; }; server.net = 'up'; await t.flush(); await more.saved; assert.equal(server.items.get(i)?.version, 3); assert.equal(server.log.length, 2);
});
test('two devices change different fields: both are kept', async () => {
  const { server, t } = await signed(), i = (await t.items.make(dinner).saved).id; server.net = 'down'; t.items.change(i, { title: 'Dinner at Maya’s' }); await rest();
  server.there(i, { data: { location: '12 Elm Road' } }); server.net = 'up'; await t.flush();
  const now = server.items.get(i) as unknown as ItemOf<'event'>; assert.equal(now.title, 'Dinner at Maya’s'); assert.equal(now.data.location, '12 Elm Road'); assert.equal(t.problems.value.length, 0); assert.equal(now.version, 3);
});
test('both ticked and added to one list: every tick and every line stands', async () => {
  const { server, t } = await signed(), line = (id: string, done = false) => ({ id, text: id, done }), i = (await t.items.make({ type: 'document', title: 'Shopping', data: { kind: 'list', checks: [line('milk'), line('oil'), line('stamps')] } }).saved).id;
  server.net = 'down'; t.items.change(i, { data: { checks: [line('milk', true), line('oil'), line('stamps'), line('bread')] } }); await rest();
  server.there(i, { data: { checks: [line('milk'), line('oil', true), line('tea')] } }); server.net = 'up'; await t.flush();
  assert.deepEqual((server.items.get(i) as unknown as ItemOf<'document'>).data.checks, [line('milk', true), line('oil', true), line('tea'), line('bread')]);
});
test('both changed the time: this device’s is kept, and it says so', async () => {
  const { server, t } = await signed(), i = (await t.items.make(dinner).saved).id; server.net = 'down'; t.items.change(i, { starts: '2026-12-21T20:00:00Z' }); await rest(); server.there(i, { starts: '2026-12-22T18:00:00Z' }); server.net = 'up'; await t.flush();
  assert.equal(server.items.get(i)?.starts, '2026-12-21T20:00:00Z'); assert.equal(server.items.get(i)?.ends, '2026-12-21T22:00:00.000Z'); assert.match(t.said.join(), /changed on another device too. The time from this one was kept/);
});
for (const how of ['mine', 'theirs', 'both'] as const) test(`both wrote in one note: it asks, and “${how}” does what it says`, async () => {
  const { server, t } = await signed(), i = (await t.items.make(note('<p>One</p>')).saved).id; server.net = 'down'; t.items.change(i, { title: 'Bags', data: { body: '<p>Mine</p>' } }); await rest(); server.there(i, { data: { body: '<p>Theirs</p>' } }); server.net = 'up'; await t.flush();
  const p = t.problems.value[0]!; assert.equal(p.kind, 'both-edited'); assert.deepEqual(p.clashes, [{ field: 'body', mine: '<p>Mine</p>', theirs: '<p>Theirs</p>' }]); assert.equal((server.items.get(i) as unknown as ItemOf<'document'>).data.body, '<p>Theirs</p>', 'nothing is written over while it asks');
  // typing on while it asks isn't lost either
  if (how === 'mine') t.items.change(i, { data: { body: '<p>Mine, and more</p>' } }); await rest();
  await p.answer(how); await until(() => !t.waiting.value && !t.problems.value.length); await t.flush(); const now = server.items.get(i) as unknown as ItemOf<'document'>;
  assert.equal(now.title, 'Bags'); assert.equal(now.data.body, how === 'mine' ? '<p>Mine, and more</p>' : '<p>Theirs</p>'); assert.equal(server.items.size, how === 'both' ? 2 : 1);
  if (how === 'both') { const copy = [...server.items.values()].find((x) => x.id !== i) as unknown as ItemOf<'document'>; assert.equal(copy.data.body, '<p>Mine</p>'); assert.equal(copy.title, 'Bags (from this device)'); }
});
test('core tidying up a note isn’t taken for someone else’s edit', async () => {
  const { server, t } = await signed(); server.tidy = (x) => x.type === 'document' && x.data.body ? { ...x, data: { ...x.data, body: x.data.body.replace(/<p>\s*/g, '<p>').replace(/ style="[^"]*"/g, '') } } : x;
  const m = t.items.make(note('<p>  One</p>')); let free = () => {}; server.hold = new Promise((r) => { free = r; }); await rest(); const c = t.items.change(m.id, { data: { body: '<p>  One two</p>' } }); await rest(); server.hold = null; free();
  await c.saved; assert.equal(t.problems.value.length, 0); assert.equal((server.items.get(m.id) as unknown as ItemOf<'document'>).data.body, '<p>One two</p>');
});
test('someone typing in a chat reaches whoever listens, and nothing’s asked for because of it', async () => {
  const { server, t } = await signed(), l = t.route('items.list'), heard: unknown[] = [], stop = t.onLive((n) => { heard.push(n); }); l.use(); await until(() => l.data.value); await rest(); let asked = 0; server.refuse = () => { asked++; return undefined; }; const n = { t: 'typing', chat: 'cht_1', who: 'acc_tom', on: true } as const; t.heard(n); await rest(200); assert.deepEqual([heard, asked], [[n], 0]); stop(); t.heard(n); assert.equal(heard.length, 1);
});
test('typing makes one change, not one for every letter', async () => {
  const { server, t } = await signed(), i = (await t.items.make(note('')).saved).id; server.net = 'down'; for (const x of ['H', 'He', 'Hel', 'Hell', 'Hello']) t.items.change(i, { data: { body: x } }); await rest(); assert.equal(t.waiting.value, 1); server.log.length = 0; server.net = 'up'; await t.flush(); assert.equal(server.log.length, 1);
});
test('changed here, removed there: it asks, and can be kept as a new one', async () => {
  const { server, t } = await signed(), i = (await t.items.make(dinner).saved).id; server.net = 'down'; t.items.change(i, { title: 'Dinner, seven o’clock' }); await rest(); server.thereGone(i); server.net = 'up'; await t.catchUp(); await until(() => t.problems.value[0]?.kind === 'gone'); assert.equal(t.problems.value[0]!.loses, 'change');
  await t.problems.value[0]!.answer('again'); await until(() => server.items.size === 1 && !t.waiting.value); const now = [...server.items.values()][0]!; assert.equal(now.title, 'Dinner, seven o’clock'); assert.notEqual(now.id, i); assert.equal(t.problems.value.length, 0);
});
test('a change that’s refused goes back, says why, and doesn’t hold up the rest', async () => {
  const { server, t } = await signed(), i = (await t.items.make(dinner).saved).id; server.refuse = (n) => n === 'items.change' ? new CallFailed('cannot', 'It comes from somewhere that doesn’t take changes.') : undefined;
  const ch = t.items.change(i, { title: 'Supper' }); await assert.rejects(ch.saved, /doesn’t take changes/); assert.equal(t.item(i).item.value?.title, 'Dinner'); assert.match(t.problems.value[0]!.message, /“Supper” couldn’t be saved. It comes from/); assert.equal(t.problems.value[0]!.loses, 'change');
  await t.items.make({ ...dinner, title: 'Tea' }).saved; server.refuse = null; await t.problems.value[0]!.answer('again'); await until(() => server.items.get(i)?.title === 'Supper'); assert.equal(t.problems.value.length, 0);
});
test('undo: before it’s sent, after it’s sent, and while there’s no connection', async () => {
  const { server, t } = await signed(), i = (await t.items.make(dinner).saved).id; server.log.length = 0;
  server.net = 'down'; const a = t.items.change(i, { title: 'Supper' }); await rest(); await a.undo(); await rest(); assert.equal(t.waiting.value, 2, 'it may have gone, so it’s taken back properly'); assert.equal(t.item(i).item.value?.title, 'Dinner'); server.net = 'up'; await t.flush(); assert.equal(server.items.get(i)?.title, 'Dinner');
  const b = t.items.change(i, { starts: '2026-12-22T19:00:00Z' }); await b.saved; assert.equal(server.items.get(i)?.starts, '2026-12-22T19:00:00Z'); await b.undo(); await until(() => server.items.get(i)?.starts === '2026-12-21T19:00:00Z');
  const c = t.items.remove(i); await c.saved; assert.equal(t.item(i).item.value, null); server.net = 'down'; await c.undo(); assert.equal(t.item(i).item.value?.title, 'Dinner'); server.net = 'up'; await t.flush(); assert.equal(server.items.get(i)?.title, 'Dinner');
});
test('undoing one that never left this device sends nothing at all', async () => {
  let up = true; const { server, t } = await signed(core(), memoryDb(), { reachable: () => up }), i = (await t.items.make(dinner).saved).id; server.log.length = 0; up = false;
  const a = t.items.change(i, { title: 'Supper' }), m = t.items.make({ ...dinner, title: 'Tea' }); await rest(); assert.equal(t.waiting.value, 2); await a.undo(); await m.undo(); assert.equal(t.waiting.value, 0); assert.equal(t.item(i).item.value?.title, 'Dinner'); assert.equal(t.item(m.id).item.value, null); up = true; await t.flush(); assert.equal(server.log.length, 0);
});
test('lists and days show this device’s changes until core’s answer has them', async () => {
  const { server, t } = await signed(), i = (await t.items.make(dinner).saved).id, day = t.route('day.get', { query: { from: '2026-12-21' } }), off = day.use(); await until(() => day.data.value); const titles = () => day.data.value!.days[0]!.moments.map((m) => m.title); assert.deepEqual(titles(), ['Dinner']);
  const seen: string[] = []; const stop = (await import('@preact/signals')).effect(() => { seen.push(titles().join()); });
  await t.items.change(i, { title: 'Supper' }).saved; await t.items.make({ ...dinner, title: 'Lunch', starts: '2026-12-21T12:00:00Z', ends: undefined }).saved; await day.refresh(); assert.deepEqual(titles(), ['Lunch', 'Supper']);
  assert.deepEqual([...new Set(seen)], ['Dinner', 'Supper', 'Lunch,Supper'], 'and never flicker back'); t.items.change(i, { starts: '2026-12-24T19:00:00Z' }); assert.deepEqual(titles(), ['Lunch']); stop(); off();
});
test('an answer is kept for when there’s no connection, and says it’s from before', async () => {
  const server = core(), db = memoryDb(), { t } = await signed(server, db); await t.items.make(dinner).saved; const l = t.route('items.list'); l.use(); await until(() => l.data.value && !l.stale.value); await rest();
  server.net = 'down'; const again = browser(server, db).tab(); await again.start(); const m = again.route('items.list'); m.use(); assert.equal(m.waiting.value, true); await until(() => m.data.value); assert.equal(m.data.value!.items[0]!.title, 'Dinner'); await until(() => m.error.value?.code === 'offline'); assert.equal(m.stale.value, true);
  server.net = 'up'; await m.refresh(); assert.equal(m.stale.value, false); assert.equal(m.error.value, null);
});
test('two tabs: one queue, sent once, and each shows what the other did', async () => {
  const server = core(), b = browser(server), one = b.tab(), two = b.tab(); await one.signedIn(person()); await until(() => two.me.value?.name === 'Ada');
  server.net = 'down'; const m = one.items.make(dinner); await until(() => two.item(m.id).item.value?.title === 'Dinner'); two.items.change(m.id, { title: 'Supper' }); await until(() => one.item(m.id).item.value?.title === 'Supper');
  server.net = 'up'; server.log.length = 0; await Promise.all([one.flush(), two.flush()]); await until(() => !one.waiting.value && !two.waiting.value); assert.equal(server.items.get(m.id)?.title, 'Supper'); assert.equal(server.log.filter((l) => l.name === 'items.make').length, 1); assert.equal((await m.saved).item?.id, m.id, 'the tab that made it hears, whoever sent it');
  await two.items.change(m.id, { title: 'Tea' }).saved; await until(() => one.item(m.id).item.value?.title === 'Tea');
});
/** What's left once someone's signed out: that the browser's nobody's. */
const NOBODYS = [['account', '']];
test('signing out empties this device, in every tab, and nothing on its way is written after', async () => {
  const server = core(), b = browser(server), one = b.tab(), two = b.tab(); await one.signedIn(person()); await one.items.make(dinner).saved; await one.kept.set('device', { secret: 1 }); const l = two.route('items.list'); l.use(); await until(() => l.data.value);
  let free = () => {}; server.hold = new Promise((r) => { free = r; }); const late = l.refresh(), pull = one.pull(); await rest(); await one.signedOut(); server.hold = null; free(); await Promise.allSettled([late, pull]); await rest(40);
  for (const t of ['items', 'answers', 'queue', 'meta', 'keys'] as const) assert.deepEqual(await b.db.all(t), t === 'meta' ? NOBODYS : [], t); assert.equal(two.me.value, null); assert.equal(l.data.value, undefined); assert.equal(two.outs(), 1); assert.equal(one.outs(), 1);
});
test('asked who they are as they change something: an answer from before the change doesn’t put it back', async () => {
  const server = core(), was = person(), now = { ...was, off: ['mail', 'fitness'] } as typeof was; let free = () => {}, asks = 0; const held = new Promise<void>((ok) => { free = ok; });
  const call = (async (name: string, a: never) => { const r = await server.call(name as 'me.get', a); if (name === 'me.get' && !asks++) await held; return r; }) as typeof server.call, t = browser(server).tab({ call }); await t.signedIn(was);
  const asked = t.check(); await until(() => asks === 1); server.who = now; await t.signedIn(now); free(); assert.deepEqual((await asked)?.off, ['mail', 'fitness']); assert.deepEqual(t.me.value?.off, ['mail', 'fitness']); assert.equal(asks, 2);
});
test('signed out in one tab as another hears who it is: nothing of theirs is written after', async () => {
  const server = core(), db = memoryDb(), b = browser(server, db), one = b.tab(); await one.signedIn(person()); await one.items.make(dinner).saved; let slow = false; const two = b.tab({ db: { ...db, get: async <T>(t: Parameters<typeof db.get>[0], k: string) => { const v = await db.get<T>(t, k); if (slow && k === 'account') await rest(8); return v; } } });
  await two.start(); await two.check(); slow = true; const asked = two.check(); await rest(1); server.who = null; await Promise.all([asked, one.signedOut()]); await rest(400); for (const t of ['items', 'answers', 'queue', 'meta', 'keys'] as const) assert.deepEqual(await db.all(t), t === 'meta' ? NOBODYS : [], t); assert.deepEqual([one.me.value, two.me.value], [null, null]);
});
test('signed out while a tab is asking who this is and no answer comes: emptied all the same, and what’s kept by whoever signs in next stays', async () => {
  const server = core(), b = browser(server), one = b.tab(), two = b.tab(); await one.signedIn(person()); await one.items.make(dinner).saved; await until(() => two.me.value); let free = () => {}, asks = 0; const held = new Promise<void>((r) => { free = r; }), ada = server.who!, call = (async (name: string, a: never) => { if (name !== 'me.get') return server.call(name as 'me.get', a); asks++; await held; return ada; }) as typeof server.call;
  // (one has its turn, and another's waiting for its own)
  const three = b.tab({ call }), four = b.tab({ call }); await three.start(); await four.start(); const asked = [three.check(), four.check()]; await until(() => asks === 1);
  const out = one.signedOut(); assert.equal(await Promise.race([out.then(() => 'out'), rest(2500).then(() => 'still going')]), 'out'); for (const t of ['items', 'answers', 'queue', 'meta', 'keys'] as const) assert.deepEqual(await b.db.all(t), t === 'meta' ? NOBODYS : [], t); assert.deepEqual([one, two, three, four].map((t) => t.outs()), [1, 1, 1, 1]);
  server.who = { ...person(), account: 'acc_tom', name: 'Tom' }; await one.signedIn(server.who); free(); await Promise.all(asked); await rest(400); assert.equal(asks, 1); assert.equal(await b.db.get('meta', 'account'), 'acc_tom'); assert.equal(one.me.value?.name, 'Tom');
});
test('a sign-in ended elsewhere: nothing left to read, and what wasn’t sent waits for the same person only', async () => {
  const server = core(), db = memoryDb(), { t } = await signed(server, db); await t.items.make(dinner).saved; server.net = 'down'; t.items.make({ ...dinner, title: 'Tea' }); await rest();
  server.net = 'up'; const who = server.who; server.who = null; t.heard({ t: 'signed-out' }); await until(() => t.outs() === 1); assert.equal(t.me.value, null); assert.deepEqual(await db.all('items'), []); assert.deepEqual(await db.all('answers'), []); assert.equal((await db.all<Op>('queue')).length, 1);
  server.who = who; const back = browser(server, db).tab(); await back.signedIn(person()); await back.flush(); assert.deepEqual([...server.items.values()].map((i) => i.title), ['Dinner', 'Tea']);
  // and never for anyone else
  server.net = 'down'; back.items.make({ ...dinner, title: 'Private' }); await rest(); server.net = 'up'; const other = browser(server, db).tab(); await other.signedIn(person('acc_tom', 'Tom')); await other.flush(); assert.equal(server.items.size, 2); assert.equal(other.waiting.value, 0);
});
test('someone else’s change arrives, on the item and in the list', async () => {
  const { server, t } = await signed(), i = (await t.items.make(dinner).saved).id, l = t.route('items.list'); l.use(); await until(() => l.data.value); server.there(i, { title: 'Dinner at eight' }); t.heard({ t: 'changed', kind: 'items', space: 'me' }); await until(() => t.item(i).item.value?.title === 'Dinner at eight' && l.data.value!.items[0]!.title === 'Dinner at eight');
  server.thereGone(i); t.heard({ t: 'changed', kind: 'items', space: 'me' }); await until(() => t.item(i).item.value === null && !l.data.value!.items.length);
});
test('a line in an answer can be acted on at once, offline too, though its item was never opened here', async () => {
  const { server, t, db } = await signed(), i = (await t.items.make(dinner).saved).id, again = browser(server, db).tab(); await again.start(); const l = again.route('items.list'); l.use(); await until(() => l.data.value); await rest(); server.net = 'down';
  again.items.change(i, { title: 'Supper' }); assert.equal(l.data.value!.items[0]!.title, 'Supper');
  // (and one that's only in the answer: this device's own copy hasn't come yet)
  const bare = memoryDb(), other = browser(server, bare).tab(); server.net = 'up'; await other.signedIn(person()); const m = other.route('items.list'); m.use(); await until(() => m.data.value); server.net = 'down'; await bare.write([{ in: 'items', key: i }]); other.items.change(i, { title: 'Tea' }); assert.equal(m.data.value!.items[0]!.title, 'Tea'); assert.throws(() => other.items.change('itm_00000000000000000000', { title: 'x' })); server.net = 'up'; await again.flush(); await other.flush(); assert.equal(t.waiting.value, 0);
});
test('asking again is never lost: not while the last answer’s being put away, nor when the one on its way fails', async () => {
  const db = memoryDb(), write = db.write; let putting = 0, slow: Promise<void> | null = null, free = () => {}; const held = () => new Promise<void>((r) => { free = r; });
  db.write = async (w, clear) => { if (slow && w.some((x) => x.in === 'answers')) { putting++; await slow; } return write(w, clear); };
  const { server, t } = await signed(core(), db), i = (await t.items.make(dinner).saved).id, l = t.route('items.list'), says = () => l.data.value?.items[0]?.title; l.use(); await until(says); await rest();
  slow = held(); void l.refresh(); await until(() => putting === 1); server.there(i, { title: 'Supper' }); const first = l.refresh(); slow = null; free(); await first; assert.equal(says(), 'Supper');
  // (the connection comes back as the one that was waiting for it gives up)
  let asked = 0; server.refuse = (n) => n === 'items.list' && !asked++ ? new CallFailed('offline') : undefined; server.hold = held(); void l.refresh(); await rest(); server.there(i, { title: 'Tea' }); const next = l.refresh(); server.hold = null; free(); await next; assert.equal(says(), 'Tea'); assert.equal(l.error.value, null);
});
test('what wasn’t there when its own screen asked is asked for again once it’s been sent', async () => {
  const server = core(), db = memoryDb(), open = { yes: true }, { t } = await signed(server, db, { reachable: () => open.yes }); open.yes = false; server.net = 'down'; const { id } = t.items.make(dinner); await until(async () => (await db.all('queue')).length === 1); await t.flush();
  // (the page is loaded again: its screen asks before the change has gone)
  const again = browser(server, db).tab(); await again.start(); server.net = 'up'; const r = again.route('items.get', { params: { id } }), stop = r.use(); await until(() => r.error.value?.code === 'not_found');
  await again.flush(); await until(() => !r.error.value && r.data.value?.item.title === 'Dinner'); stop();
});
for (const what of ['changed', 'removed'] as const) test(`its answer was lost, and it’s been ${what} since: asked again, that old answer isn’t taken for how things are`, async () => {
  const server = core(), db = memoryDb(), ask = server.call as unknown as (n: string, a: never) => Promise<unknown>; let closed = false;
  const t = browser(server, db).tab({ call: ((n: string, a: never) => closed ? new Promise(() => {}) : ask(n, a)) as never }); await t.signedIn(person()); const i = (await t.items.make(note('<p>One</p>')).saved).id; await t.pull(); server.log.length = 0;
  server.net = 'lost'; void t.items.change(i, { title: 'Bags' }); await until(async () => server.log.length === 1 && (await db.all<Op>('queue')).some(([, o]) => o.sent)); closed = true; await rest(); server.net = 'up';
  // (opened again: it's sent again before word of the newer change has come, and answered after it has)
  let answer = () => {}, asked = false; const slow = new Promise<void>((ok) => { answer = ok; }), again = browser(server, db).tab({ call: (async (n: string, a: never) => { const r = await ask(n, a); if (n === 'items.change') { asked = true; await slow; } return r; }) as never });
  await again.start(); const sent = again.flush(); await until(() => asked); if (what === 'changed') server.there(i, { title: 'Coats' }); else server.thereGone(i); await again.pull(); answer(); await sent; await until(() => !again.waiting.value);
  assert.equal(server.log.length, 1, 'done once'); const now = await db.get<{ title: string }>('items', i); assert.equal(now?.title, what === 'changed' ? 'Coats' : undefined); assert.equal(again.item(i).item.value?.title, now?.title);
});
/* ---- the part that comes after the first screen (later.ts) ---- */
const parted = (quietly: <T>(from: () => Promise<T>) => Promise<T>) => Object.assign(<T>(from: () => Promise<T>) => from(), { later: <T>(from: () => Promise<T>) => from(), quietly });
test('what’s asked for before the rest of the store has come waits for it, and isn’t lost', async () => {
  const server = core(), id = (await (await signed(server)).t.items.make(dinner).saved).id, asked: string[] = [], call = (async (n: string, a: object) => { asked.push(n); return server.call(n as never, a as never); }) as unknown as typeof server.call;
  let come = () => {}, loads = 0; const here = new Promise<void>((r) => { come = r; }), db = memoryDb(), t = browser({ call }, db).tab({ part: parted(async (from) => { loads++; await here; return from(); }) });
  await t.signedIn(person()); const l = t.route('items.list'); l.use(); await until(() => l.data.value); let done = false; const pulled = t.pull().then(() => { done = true; }); t.heard({ t: 'changed', kind: 'items', space: 'me' }); await rest(); assert.deepEqual([done, asked.includes('sync.pull'), loads], [false, false, 1], 'it’s fetched once, for them all');
  const before = asked.filter((n) => n === 'items.list').length; come(); await pulled; assert.equal((await db.get<{ title: string }>('items', id))?.title, 'Dinner'); await until(() => asked.filter((n) => n === 'items.list').length > before);
});
test('when the rest of the store doesn’t come, what’s changed is sent, the screen is asked for again, and it’s tried again', async () => {
  const server = core(), db = memoryDb(), said: string[] = []; let no = true, loads = 0; const t = browser(server, db).tab({ say: (x) => { said.push(x); }, part: parted(async (from) => { loads++; if (no) throw new CallFailed('broken'); return from(); }) });
  await t.signedIn(person()); const { id } = await t.items.make(dinner).saved, l = t.route('items.list'); l.use(); await until(() => l.data.value); server.there(id, { title: 'Supper' }); t.heard({ t: 'changed', kind: 'items', space: 'me' });
  await until(() => l.data.value!.items[0]!.title === 'Supper'); server.there(id, { title: 'Lunch' }); await t.catchUp(); assert.equal(l.data.value!.items[0]!.title, 'Lunch'); assert.equal((await db.get<{ title: string }>('items', id))?.title, 'Dinner', 'what’s kept stays as it was');
  await until(() => loads > 2); no = false; await until(async () => (await db.get<{ title: string }>('items', id))?.title === 'Lunch'); assert.deepEqual(said, [], 'nobody’s told: nothing’s been lost'); await until(() => t.item(id).item.value?.title === 'Lunch');
});
test('the ways out need nothing more to be loaded', async () => {
  for (const how of ['signedOut', 'ended'] as const) {
    const server = core(), db = memoryDb(), b = browser(server, db), part = parted(async () => { throw new CallFailed('offline'); }), t = b.tab({ part }), two = b.tab({ part }); await t.signedIn(person()); await two.start(); await t.items.make(dinner).saved; const l = t.route('items.list'); await l.refresh();
    server.who = null; await t[how](); assert.equal(t.me.value, null); await until(() => two.outs() === 1 && t.outs() === 1); for (const x of ['items', 'answers', 'queue', 'keys'] as const) assert.deepEqual(await db.all(x), [], `${how}: ${x}`); await rest(40); assert.equal((await db.all('items')).length, 0);
  }
});
test('signed out while the rest of the store was on its way: nothing’s asked for them, or kept', async () => {
  const server = core(), db = memoryDb(), asked: string[] = [], call = (async (n: string, a: object) => { asked.push(n); return server.call(n as never, a as never); }) as unknown as typeof server.call; let come = () => {}; const here = new Promise<void>((r) => { come = r; });
  await (await signed(server)).t.items.make(dinner).saved; const t = browser({ call }, db).tab({ part: parted(async (from) => { await here; return from(); }) }); await t.signedIn(person()); const pulled = t.pull(); await t.signedOut(); come(); await pulled; await rest(); assert.ok(!asked.includes('sync.pull')); assert.deepEqual(await db.all('items'), []);
});
test('what couldn’t be had stays said while it’s quietly tried again, and it says it’s on its way for whoever asks', async () => {
  const { server, t } = await signed(), r = t.route('items.list'); server.refuse = (n) => n === 'items.list' ? new CallFailed('busy') : undefined;
  const said: boolean[] = [], stop = r.waiting.subscribe((w) => { if (said.at(-1) !== w) said.push(w); }), leave = r.use(); await until(() => r.error.value && !r.waiting.value); assert.deepEqual(said, [true, false]);
  const had = server.log.length; await t.refresh((n) => n === 'items.list'); assert.ok(server.log.length >= had); assert.deepEqual(said, [true, false], 'tried again by itself: nothing flickers');
  await r.refresh(); assert.deepEqual(said, [true, false, true, false], 'pressed: it says it’s trying');
  leave(); const back = r.use(); await until(() => said.length >= 6); assert.deepEqual(said.slice(4, 6), [true, false], 'somebody’s just come to it, so it’s not what was said before');
  server.refuse = null; await t.refresh((n) => n === 'items.list'); assert.ok(r.data.value); assert.equal(r.error.value, null); assert.equal(said.length, 6); back(); stop();
});
