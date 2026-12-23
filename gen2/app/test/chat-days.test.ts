// Everything said goes 30 days after it was, on a device as on InFlite: never shown past that, however long it's been since there was a connection, and cleared at the next opening.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { effect, signal } from '@preact/signals'; import { chatDays } from '@inflite/client'; import type { Said } from '@inflite/contract';
import { tick } from '../../services/chat/src/timer.ts'; import { KEEPS as THERE } from '../../services/chat/src/env.ts';
import { KEEPS, isPast, isStale, isWhole, within } from '../src/chat/days.ts'; import { memoryChats, type Out } from '../src/chat/store.ts'; import { EMPTY, GONE } from '../src/chat/words.ts'; import type { Line } from '../src/chat/index.ts'; import { clears, type Told } from '../src/chat/notice.ts'; import { backOf } from '../src/chat/wire.ts';
import { ADA, MAYA, NAN, TOM, nap, phone, until, world, type Phone, type World } from './chat-world.ts';

const DAY = 864e5, HOUR = 36e5, START = Date.parse('2026-11-02T09:00:00Z');
/** With a clock that goes only when it's told to, and everyone's devices put away after. */
async function run(people: string[], go: (w: World, on: (account: string, o?: Parameters<typeof phone>[2]) => Promise<Phone>, pass: (ms: number) => void) => Promise<void>) {
  let now = START; mock.timers.enable({ apis: ['Date'], now }); const all: Phone[] = []; try { const w = await world(people); await go(w, async (a, o) => { const d = await phone(w, a, o); all.push(d); return d; }, (ms) => { now += ms; mock.timers.setTime(now); }); } finally { for (const d of all) d.stop(); await nap(20); mock.timers.reset(); }
}
/** A chat, as it's looked at. */
async function open(d: Phone, chat: string, at?: string) { const t = d.h.shown.talk(chat, at), stop = effect(() => { void t.talk.value; }), leave = t.use(); await until(() => t.talk.value.chat !== undefined, 'the chat'); await until(() => t.talk.value.lines.every((l) => l.not !== 'opening'), 'its words'); return { get now() { return t.talk.value; }, words: () => t.talk.value.lines.map((l: Line) => l.happened ? `(${l.happened.is})` : l.body?.t ?? `(${l.not})`), leave() { stop(); leave(); } }; }
const row = (d: Phone, c: string) => d.h.shown.chats.value!.find((x) => x.id === c)!, jpeg = (t: string) => new File([t], 'boat.pdf', { type: 'application/pdf' });

test('the same number of days here as on InFlite, from the one place', () => { assert.equal(KEEPS, chatDays * DAY); assert.equal(KEEPS, THERE); assert.equal(chatDays, 30); });
test('when each goes: from when it was said, or for one from the older Chat from when it landed there', () => {
  const t = START, at = new Date(t).toISOString(), was = { id: 'x', from: 'y', type: 'msg', sentAt: t - 5 * DAY }; assert.equal(isPast({ at }, t + KEEPS - 1), false); assert.equal(isPast({ at }, t + KEEPS), true);
  assert.equal(isPast({ at, was }, t + 25 * DAY), true, 'its place in the chat may be later'); assert.equal(isPast({ at, was: { ...was, landed: t - DAY } }, t + 28 * DAY), false); assert.equal(isPast({ at, was: { ...was, landed: t - DAY } }, t + 29 * DAY), true);
  assert.equal(isWhole(undefined, t), false); assert.equal(isWhole(at, t + DAY), false); assert.equal(isWhole(at, t + KEEPS), true); assert.equal(isWhole(true, t), true); assert.equal(isStale({ do: 'read', at: 0 } as Out, t), false);
});
test('a page of what’s left is as long as was asked for, whatever’s past among it', async () => {
  const db = memoryChats(), one = (n: number, old: boolean): Said => ({ id: `msg_${n}`, chat: 'cht_1', by: TOM, at: new Date(START + n * 1000).toISOString(), form: 1, n: 0, body: 'x', files: [], was: { id: `${n}`, from: 'y', type: 'msg', sentAt: old ? START - 40 * DAY : START } });
  await db.write(Array.from({ length: 40 }, (_, n) => ({ in: 'said' as const, put: one(n, n % 3 !== 0) }))); const d = within(db, () => START + HOUR), ids = (a: Said[]) => a.map((s) => Number(s.id.slice(4)));
  assert.deepEqual(ids(await d.page('cht_1', { most: 4 })), [30, 33, 36, 39]); assert.deepEqual(ids(await d.page('cht_1', { before: one(30, true).at, most: 3 })), [21, 24, 27]); assert.deepEqual(ids(await d.page('cht_1', { after: one(3, true).at, most: 3 })), [6, 9, 12]); assert.equal((await d.page('cht_1', { most: Infinity })).length, 14); assert.equal((await d.page('cht_1', { most: 50 })).length, 14);
  assert.equal((await d.all('said')).length, 14); assert.equal(await d.said('msg_1'), undefined); assert.ok(await d.said('msg_3')); assert.equal(await d.get('said', ['cht_1', one(1, true).at]), undefined);
});

test('a device that’s been away for longer than that shows none of it, and clears it as it opens, with no connection', () => run([MAYA, TOM], async (w, on, pass) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await t.h.say(c, { t: 'Boat at noon https://boat.example/', files: [{ id: 'f', file: jpeg('tide times'), kind: 'file', name: 'boat.pdf' }] }); await t.gone(); await until(async () => (await m.words(c)).length === 1, 'the words'); const id = await m.said(c, 'Boat at noon https://boat.example/');
  await m.h.send.mark(id, { r: '👍' }); await m.gone(); const [f] = (await m.db.said(id))!.files; await m.h.fileOf(id, f!.id); assert.ok(await m.db.get('files', f!.id)); assert.equal(row(m, c).unread, 1); assert.equal((await m.h.search('noon')).length, 1); assert.equal((await m.h.shown.allOf(c, 'links')).length, 1); assert.equal((await m.h.shown.allOf(c, 'files')).length, 1); m.stop();
  // Still there the moment before.
  pass(29 * DAY); const near = await on(MAYA, { disk: m.disk, off: true }); await until(() => near.h.shown.chats.value?.length, 'the chats'); assert.deepEqual((await open(near, c)).words(), ['Boat at noon https://boat.example/']); near.stop();
  const told: Told[] = [], notices = clears(m.db, signal(false), (x) => { told.push(x); }); await notices.ready; pass(2 * DAY); const drawn: unknown[] = [], late = await on(MAYA, { disk: m.disk, off: true }), stop = effect(() => { for (const x of late.h.shown.chats.value ?? []) drawn.push(x.line, x.unread); }); await until(() => late.h.shown.chats.value?.length, 'the chats'); const o = await open(late, c);
  assert.deepEqual(o.words(), []); assert.equal(row(late, c).line, EMPTY); assert.equal(row(late, c).fresh, undefined, 'it isn’t a new chat'); assert.equal(row(late, c).name, 'Tom'); assert.equal(late.h.shown.unread.value, 0); assert.ok(drawn.every((x) => x === undefined || x === 0 || x === EMPTY), JSON.stringify(drawn));
  assert.deepEqual(await late.h.search('noon'), []); for (const what of ['photos', 'files', 'links'] as const) assert.deepEqual(await late.h.shown.allOf(c, what), []); assert.equal(await late.h.shown.line(id), null); assert.equal((await late.h.onDevice()).messages, 0);
  await until(async () => !(await late.db.all('said')).length, 'it to be cleared'); assert.deepEqual([await late.db.all('marks'), await late.db.filesHere()], [[], []]); assert.equal((await late.db.get('chats', c))!.mine.unread, 0); assert.deepEqual(told, [{ t: 'read', chats: [c] }], 'and any notice of it goes'); notices.stop(); stop(); o.leave();
}));
test('while it’s open it goes at its time, and what’s newer stays, with how many there are to read put right', () => run([MAYA, TOM], async (w, on, pass) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await t.h.say(c, { t: 'First' }); await t.gone(); pass(10 * DAY); await t.h.say(c, { t: 'Second' }); await t.gone(); await until(async () => (await m.words(c)).length === 2, 'both'); await until(() => row(m, c).unread === 2, 'both to read'); const o = await open(m, c); assert.deepEqual(o.words(), ['First', 'Second']);
  m.online.value = false; pass(20 * DAY + HOUR); await until(() => o.words().length === 1, 'the first to go'); assert.deepEqual(o.words(), ['Second']); assert.equal(row(m, c).unread, 1); assert.equal(row(m, c).line, 'Second'); m.seen.value = false; m.seen.value = true; await until(async () => (await m.db.all('said')).length === 1, 'it to be cleared as it’s looked at again'); assert.equal((await m.db.get('chats', c))!.mine.unread, 1); o.leave();
}));
test('a chat that was all here, and then has more said in it than its line looks at, still counts all there is to read', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await until(() => row(m, c)?.fresh, 'an empty one'); for (let i = 1; i <= 30; i++) await t.h.send.say(c, { t: `Line ${i}` });
  await until(async () => (await m.h.db.get('chats', c))?.mine.unread === 30, 'them all to come'); assert.equal(row(m, c).unread, 30);
}));
test('looked for by a notice or a link with no connection, one that’s past is known to be gone, and not only out of reach', () => run([MAYA, TOM], async (w, on, pass) => {
  const c = await w.pair(MAYA, TOM), t = await on(TOM); for (let i = 1; i <= 60; i++) await t.h.send.say(c, { t: `Line ${i}` }); await t.gone(); const id = await t.said(c, 'Line 1'), m = await on(MAYA); assert.equal(typeof await backOf(m.db, c), 'string', 'it hasn’t all of it'); pass(31 * DAY); await t.h.say(c, { t: 'Still there?' }); await t.gone(); await until(async () => (await m.words(c)).includes('Still there?')); m.stop();
  const off = await on(MAYA, { disk: m.disk, off: true }), talk = off.h.shown.talk(c, id), older: unknown[] = [], stop = effect(() => { older.push(talk.talk.value.older); }), leave = talk.use(); await until(() => talk.talk.value.lines.some((l) => l.body), 'the newest'); assert.ok(older.every((x) => !x), 'there’s nothing to go back for'); stop(); leave();
}));
test('an answer to something that’s gone says so, and not what it said', () => run([MAYA, TOM], async (w, on, pass) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await t.h.say(c, { t: 'Lunch at the mill?' }); await t.gone(); await until(async () => (await m.words(c)).length === 1); const id = await m.said(c, 'Lunch at the mill?'); pass(20 * DAY); await m.h.say(c, { t: 'Yes, let’s', re: id }); await m.gone();
  const o = await open(m, c), quote = () => o.now.lines.find((l) => l.body?.t === 'Yes, let’s')?.body?.re?.t; assert.equal(quote(), 'Lunch at the mill?'); pass(11 * DAY); await until(() => quote() === GONE, 'the quote to go'); o.leave(); m.stop(); t.stop();
  const again = await on(MAYA, { disk: m.disk, off: true }), p = await open(again, c); assert.deepEqual(p.now.lines.map((l) => [l.body?.t, l.body?.re?.t]), [['Yes, let’s', GONE]]); p.leave();
}));
test('what was written longer ago than that and never went isn’t sent as if it were new', () => run([MAYA, TOM], async (w, on, pass) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); m.online.value = false; await m.h.say(c, { t: 'See you tonight', files: [{ id: 'f', file: jpeg('map'), kind: 'file', name: 'map.pdf' }] }); pass(20 * DAY); await m.h.say(c, { t: 'Still no signal' }); const o = await open(m, c); assert.deepEqual(o.words(), ['See you tonight', 'Still no signal']);
  pass(11 * DAY); await until(() => o.words().length === 1, 'it to go'); o.leave(); m.stop(); const again = await on(MAYA, { disk: m.disk, off: true }); assert.deepEqual((await again.db.all('out')).filter((x) => x.do === 'say').length, 1, 'cleared as it opens'); assert.equal((await again.db.filesHere()).length, 0); again.online.value = true; await again.gone(); await until(async () => (await t.words(c)).length > 0, 'the other'); assert.deepEqual(await t.words(c), ['Still no signal']);
}));
test('a group goes on long after everything that was said in it has gone: who’s in it is still known, and none of it’s drawn', () => run([MAYA, TOM, ADA, NAN], async (w, on, pass) => {
  await w.pair(MAYA, TOM); await w.pair(MAYA, ADA); await w.pair(MAYA, NAN); const m = await on(MAYA), t = await on(TOM), c = await m.h.group('Sunday riders', [TOM, ADA]); await t.look(); await t.h.say(c, { t: 'Eight?' }); await t.gone(); await until(async () => (await m.words(c)).includes('Eight?')); m.stop();
  pass(31 * DAY); await tick(w.env, Date.now()); await tick(w.env, Date.now()); const n = await on(MAYA, { disk: m.disk }), o = await open(n, c); assert.deepEqual(o.words(), []); assert.equal(row(n, c).line, EMPTY); assert.equal(row(n, c).name, 'Sunday riders'); assert.equal(o.now.older, undefined); await until(() => n.h.groups.who(c).state === 'right', 'who’s there');
  await n.h.say(c, { t: 'Anyone still riding?' }); await n.gone(); await t.look(); await until(async () => (await t.words(c)).includes('Anyone still riding?'), 'the words'); await n.h.add(c, [NAN]); const p = await on(NAN); await until(() => p.h.groups.who(c).state === 'right', 'Nan to know who’s there'); await until(() => o.words().includes('Anyone still riding?')); assert.ok(!o.words().includes('Eight?')); o.leave();
  // Ada's never been here: it's all new to her.
  const a = await on(ADA); await until(() => a.h.groups.who(c).state === 'right', 'Ada to know who’s there'); const q = await open(a, c); await until(() => q.words().includes('Anyone still riding?'), 'the words'); assert.ok(!q.words().includes('Eight?')); q.leave();
}));
test('a device whose clock was ahead has back what it cleared too soon', () => run([MAYA, TOM], async (w, on, pass) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await t.h.say(c, { t: 'Here still' }); await t.gone(); await until(async () => (await m.words(c)).length === 1); m.stop();
  const ahead = await on(MAYA, { disk: m.disk, now: () => Date.now() + 60 * DAY }); await until(async () => !(await ahead.db.all('said')).length, 'it to go'); ahead.stop(); pass(HOUR); const right = await on(MAYA, { disk: m.disk }); assert.deepEqual(await right.words(c), ['Here still']);
}));
test('one ticked for a report while it was still there goes with it, opened, until InFlite has let go of it too; then it’s said which', () => run([MAYA, TOM], async (w, on, pass) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await t.h.say(c, { t: 'Something unkind' }); await t.gone(); await until(async () => (await m.words(c)).length === 1, 'the words'); const one = { id: await m.said(c, 'Something unkind'), at: START, by: TOM, t: 'Something unkind' }; pass(KEEPS + 1000);
  await m.h.report(TOM, { why: 'threats' }, [one]); const [r] = (await w.DB.prepare('SELECT said FROM reports').all<{ said: string }>()).results; assert.deepEqual((JSON.parse(r!.said) as { t: string; checked: boolean }[]).map((x) => [x.t, x.checked]), [['Something unkind', true]]);
  await tick(w.env, Date.now()); await assert.rejects(m.h.report(TOM, { why: 'spam' }, [one]), /“Something unkind” has gone from InFlite, so it can’t be sent\. Untick it, then send again\./);
}));
test('nothing that’s past comes back from InFlite before its clock’s been round', () => run([MAYA, TOM], async (w, on, pass) => {
  const c = await w.pair(MAYA, TOM), t = await on(TOM); await t.h.say(c, { t: 'Long gone' }); await t.gone(); pass(KEEPS + 1000); const m = await on(MAYA); assert.deepEqual((await m.db.all('said')).filter((s) => !s.note), []); assert.equal(m.h.shown.unread.value, 0); assert.equal(row(m, c).line, EMPTY);
}));
