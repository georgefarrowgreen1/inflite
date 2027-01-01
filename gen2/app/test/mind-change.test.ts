// What Ask puts forward: every look-up that changes something only ever gives back what would be done, one more thing said changes what's
// waiting rather than starting again, words changed by hand are what's sent, and nothing leaves until it's kept.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Item } from '@inflite/contract';
import { edited, private_, retold, sends, wordsIn, type Word } from '../src/screens/ask/mind/change.ts';
import { amend, amended, CHANGES, whenTo } from '../src/screens/ask/mind/looks-change.ts';
import type { Change, Ctx, Found } from '../src/screens/ask/mind/types.ts';
import { clock, HOSTILE, hostile, made, records, things } from './ask-world.ts';

const pair = { id: 'cht_1', kind: 'pair', people: [{ account: 'acc_tom' }], last: '2026-12-21T09:30:00Z', ended: null, left: null };
/** What a look-up's given: the made-up life, and nobody to write for it unless one's put there. */
const ctx = (asked: string, more: object = {}): Ctx => ({ r: records({ things }), signal: new AbortController().signal, asked, before: [], on: '/', known: [], write: async () => null, read: async (n: string) => { if (n === 'chat.sync') return { home: 'here', chats: [pair] }; if (n === 'mail.access') return { on: true }; throw new Error(`nothing else is read: ${n}`); }, ...more }) as unknown as Ctx;
const run = (name: string, args: object, asked: string, more: object = {}): Promise<Found> => CHANGES.find((l) => l.name === name)!.run(args as Record<string, unknown>, ctx(asked, more));
const forward = async (...a: Parameters<typeof run>): Promise<Change> => { const f = await run(...a); assert.ok(f.change, f.text); return f.change; };
const next = async (x: Change, words: string, more: object = {}): Promise<Change> => { const y = await amend(x, words, ctx(words, { change: x, ...more })); assert.ok(y, `“${words}” isn’t about it`); return y; };
const rows = (x: Change) => x.blocks.flatMap((b) => b.b === 'rows' ? b.items : []), drafts = (x: Change) => x.blocks.flatMap((b) => b.b === 'draft' ? [b] : []), first = (x: Change) => ((x.steps[0] as { args?: object }).args ?? x.steps[0]!.patch ?? x.steps[0]!.item) as { starts?: string; ends?: string; data?: Record<string, unknown> };
/** All that's in something, but for its ids, which are made up as they're needed and may have any figure in them. */
const inside = (x: unknown) => JSON.stringify(x, (k, v: unknown) => k === 'id' ? undefined : v);
/** Nothing leaves in a test: who'd have been written to is put here. */
async function sent<T>(go: (out: { by: string; w: Word }[], back: Word[]) => Promise<T>): Promise<T> { const was = { ...sends }, out: { by: string; w: Word }[] = [], back: Word[] = []; for (const by of ['mail', 'chat'] as const) sends[by] = async (w) => { out.push({ by, w }); return { undo: async () => { back.push(w); } }; }; try { return await go(out, back); } finally { Object.assign(sends, was); } }
const RIDE = ['move_thing', { what: 'Long ride', to: 'Saturday 07:20' }, 'Can I fit the long ride in on Saturday?'] as const;

test('a move shows the whole day it goes to, where it was, the wet hours and what’s next to it', async () => {
  const f = await run(...RIDE), x = f.change!; assert.equal(x.steps.length, 1); assert.equal(first(x).starts, '2026-12-26T07:20:00.000Z'); assert.equal(x.keep, 'Move it'); assert.equal(x.day, '2026-12-26');
  const r = rows(x); assert.deepEqual(r.map((i) => i.title), ['Long ride', 'Call Nan', 'Water the plants']); assert.deepEqual(r.map((i) => !!i.new), [true, false, false]); assert.match(r[0]!.detail!, /was Sunday at nine/);
  const p = f.picture as { p: string; pins: { id: string; time: string; is?: string }[]; wet?: number[][]; up: number; down: number }; assert.equal(p.p, 'day'); assert.deepEqual(p.pins.map((i) => [i.time, i.is]), [['07:20', 'new'], ['15:30', undefined]]); assert.deepEqual(p.wet, [[14, 24]]); assert.ok(p.up > 7.5 && p.up < 8.5 && p.down > 15 && p.down < 17, 'the sun’s up and down as it is in December');
  const same = (await run('move_thing', { what: 'dentist', to: 'an hour later' }, 'move the dentist an hour later')).picture as typeof p; assert.deepEqual(same.pins.map((i) => [i.time, i.is]), [['09:30', 'was'], ['10:30', 'new']], 'where it was that day is left as a ring'); assert.equal(same.pins[0]!.id, same.pins[1]!.id, 'one name for both, so that it’s seen to travel');
  assert.match(f.text, /Rain from 14:00/); assert.match(f.text, /5 h 10 min before Call Nan at 15:30/); assert.match(x.notes!.join(' '), /in the dark/); assert.match(f.text, /Nothing’s been changed yet/); assert.ok(f.text.length <= 1200);
});
test('one more thing said changes what’s waiting: the time, how long it is, who’s told and what’s left out', async () => {
  let x = await forward(...RIDE); const id = x.steps[0]!.id; x = await next(x, 'Make it eight, and tell Ada I’ll be there'); assert.equal(first(x).starts, '2026-12-26T08:00:00.000Z'); assert.equal(x.steps[0]!.id, id, 'it’s the same step'); assert.equal(x.keep, 'Keep and send'); assert.deepEqual(drafts(x).map((d) => d.to), ['Ada']); assert.equal(x.acts?.length, 1);
  x = await next(x, 'an hour shorter'); assert.match(rows(x)[0]!.detail!, /^2 hours/); assert.equal(drafts(x).length, 1); x = await next(x, 'at half past nine'); assert.equal(first(x).starts, '2026-12-26T09:30:00.000Z'); assert.match(rows(x)[0]!.detail!, /^2 hours/);
  x = await next(x, 'not the message'); assert.equal(drafts(x).length, 0); assert.equal(x.acts?.length ?? 0, 0); assert.equal(x.keep, 'Keep it'); assert.equal(first(x).starts, '2026-12-26T09:30:00.000Z');
});
test('words that aren’t about what’s waiting leave it as it is', async () => { const x = await forward(...RIDE), was = structuredClone(x.steps); for (const w of ['what’s the weather like', 'who won the cup in 1966', '']) assert.equal(await amended(x, w, ctx(w, { change: x })), null, w); assert.deepEqual(x.steps, was); });
test('every step and block has a name of its own, however much is added', async () => { let x = await forward('invite_people', { people: ['Tom', 'Ada'], what: 'Dinner', when: 'Saturday at eight', place: 'The Oak' }, 'Ask Tom and Ada to dinner on Saturday at eight at The Oak'); x = await next(x, 'and tell Sam Bell I’ll be late'); for (const all of [x.steps, x.blocks]) assert.equal(new Set(all.map((s) => s.id)).size, all.length); });

test('nothing’s sent until it’s kept, and then it can be taken back', async () => sent(async (out, back) => {
  const x = await forward('invite_people', { people: ['Tom', 'Ada'], what: 'Dinner', when: 'Saturday at eight', place: 'The Oak' }, 'Ask Tom and Ada to dinner on Saturday at eight at The Oak'); assert.equal(out.length, 0);
  const undo = []; for (const a of x.acts!) undo.push(await a.go()); assert.deepEqual(out.map((o) => [o.by, o.w.to[0]!.name]).sort(), [['chat', 'Tom Reyes'], ['mail', 'Ada Lind']], 'each as they’re usually written to');
  for (const o of out) { assert.equal(o.w.plan?.starts, '2026-12-26T20:00:00.000Z'); assert.equal(o.w.plan?.place, 'The Oak'); assert.match(o.w.text, /Saturday 26 December at 20:00/); } for (const u of undo) await (u as { undo: () => Promise<unknown> }).undo(); assert.equal(back.length, 2);
}));
test('the words changed by hand are the words that go', async () => sent(async (out) => {
  const x = await forward('write_message', { to: ['Ada'], say: 'I’ll be late.' }, 'tell Ada I’ll be late'), d = drafts(x)[0]!; assert.equal(edited, retold); const y = retold(x, d.id, 'Running late, sorry. Start without me.'); assert.equal(drafts(y)[0]!.text, 'Running late, sorry. Start without me.'); assert.equal(drafts(x)[0]!.text, d.text, 'the one before is as it was'); await y.acts![0]!.go(); assert.equal(out[0]!.w.text, 'Running late, sorry. Start without me.'); assert.equal(retold(x, 'draft~nobody', 'x'), x);
}));
test('a note and a list changed by hand are what’s kept', async () => {
  const n = await forward('write_note', { title: 'Toast', words: 'Hello all' }, 'write a note called Toast: Hello all'), b = n.blocks.find((x) => x.b === 'wrote')!, m = retold(n, b.id, 'Hello everyone'); assert.match(JSON.stringify(m.steps[0]!.item), /Hello everyone/); assert.doesNotMatch(JSON.stringify(m.steps[0]!.item), /Hello all/);
  const l = await forward('write_list', { title: 'Weekend', items: ['Eggs', 'Milk'] }, 'make a list called Weekend: eggs and milk'), lb = l.blocks.find((x) => x.b === 'list')!, k = retold(l, lb.id, 'Eggs\nOat milk\nTea'); assert.deepEqual((k.steps[0]!.item!.data as { checks: { text: string }[] }).checks.map((c) => c.text), ['Eggs', 'Oat milk', 'Tea']);
});
test('an invitation follows what it’s for: when that moves so does what they’re told, and somebody can be left out', async () => {
  let x = await forward('invite_people', { people: ['Tom', 'Ada'], what: 'Dinner', when: 'Saturday at eight' }, 'Ask Tom and Ada to dinner on Saturday at eight'); x = await next(x, 'make it seven'); assert.ok(wordsIn(x).every((w) => w.plan?.starts === '2026-12-26T19:00:00.000Z' && /19:00/.test(w.text) && !/20:00/.test(w.text))); x = await next(x, 'don’t ask Ada'); assert.deepEqual(drafts(x).map((d) => d.to), ['Tom']);
});

test('how a body is, and what somebody has, is never told to anybody else', async () => {
  const f = await run('write_message', { to: ['Tom'], say: 'My resting heart rate is 48 and I’ll be late.' }, 'tell Tom I’ll be late'); assert.doesNotMatch(inside(f.change?.blocks ?? []), /48|heart/i);
  const known = ['Resting heart rate 48', 'Slept 5 h 10 min', 'Joint account £2,140', 'Twelve rides since December']; const g = await run('write_message', { to: ['Ada'], say: 'I’ve done twelve rides since December.' }, 'write to Ada about how my riding’s been going', { facts: known }); assert.match(drafts(g.change!)[0]!.text, /twelve rides/i); assert.doesNotMatch(inside(g.change), /48|5 h 10|2,140/);
  let given = ''; await run('write_message', { to: ['Ada'], say: 'Riding is going well.' }, 'tell Ada my riding is going well', { facts: known, write: async (o: { about: string; from: string }) => { given = `${o.about}\n${o.from}`; return 'Ada, riding is going well.'; } }); assert.doesNotMatch(given, /48|Slept|2,140/, 'whoever writes it isn’t even shown them');
  assert.ok(private_('I slept 5 hours', 'tell Ada how I slept').length, 'not even when they ask, with the figure in it'); assert.ok(private_('My FTP is 250 watts', 'tell Ada about my ride').length); assert.deepEqual(private_('I’ll be there at eight', ''), []);
});
test('a time or a day nobody said or found is left out of a message', async () => { const f = await run('write_message', { to: ['Ada'], say: 'See you at the station at 17:43 on 9 March.' }, 'tell Ada I’ll see them at the station'); assert.equal(f.change, undefined); assert.match(f.text, /17:43|March/); });
test('words written badly are mended or left, and what was asked to be said is what’s sent', async () => { const f = await run('write_message', { to: ['Ada'], say: 'I’ll be late.' }, 'tell Ada I’ll be late', { write: async () => 'Ada, I’ll be late, the train is at 21:17.' }); assert.doesNotMatch(drafts(f.change!)[0]!.text, /21:17/); assert.match(drafts(f.change!)[0]!.text, /late/); });
test('a subject doesn’t begin in the middle of something', async () => { const x = await forward('write_message', { to: ['Ada'], say: 'But seven’s fine.' }, 'tell Ada but seven’s fine'); assert.doesNotMatch(wordsIn(x)[0]!.subject, /^(?:But|And|So)\b/); });
test('two people with one name, or nobody by it, is asked about', async () => { for (const to of ['Sam', 'Zebedee']) { const f = await run('write_message', { to: [to], say: 'I’ll be late.' }, `tell ${to} I’ll be late`); assert.equal(f.change, undefined, to); assert.ok(f.no, to); } });

test('what’s from another calendar, and what they may only look at, isn’t changed', async () => { for (const [what, to] of [['Quiz night', 'Friday'], ['Club ride', 'Saturday']]) { const f = await run('move_thing', { what, to }, `move ${what}`); assert.equal(f.change, undefined, what); assert.match(f.no!, /can’t be changed here/); } });
test('something booked with somebody else is said to be', async () => { const x = await forward('move_thing', { what: 'dentist', to: 'an hour later' }, 'move the dentist an hour later'); assert.equal(first(x).starts, '2026-12-24T10:30:00.000Z'); assert.match(x.notes!.join(' '), /booked with somebody else/); });
test('a move onto something else says what it’s on top of', async () => { const x = await forward('move_thing', { what: 'Call Nan', to: 'today 19:15' }, 'call Nan tonight at quarter past seven'); assert.match(x.notes!.join(' '), /Dinner at Tom’s/); });
test('one of something that repeats is moved, and the rest aren’t', async () => { const x = await forward('move_thing', { what: 'Yoga', to: 'Tuesday 19:00' }, 'move yoga'); assert.deepEqual(x.steps.map((s) => s.do).sort(), ['change', 'create']); assert.deepEqual((x.steps.find((s) => s.do === 'change')!.patch as unknown as { data: { except: string[] } }).data.except, ['2026-12-21T18:00:00.000Z']); const f = await run('remove_thing', { what: 'Yoga' }, 'cancel yoga'); assert.equal(f.change, undefined); assert.match(f.no!, /just one, or all/); });
test('add_thing makes what was asked for, with its own day, time and amount', async () => {
  const bill = (await forward('add_thing', { kind: 'bill', title: 'Hollin Plumbing', amount: '£120', when: 'Friday' }, 'add a bill')).steps[0]!.item as Item; assert.equal(bill.type, 'money'); assert.deepEqual([(bill.data as { amount: number }).amount, (bill.data as { due: string }).due], [-12000, '2026-12-25']);
  const event = (await forward('add_thing', { kind: 'event', title: 'Film night', when: 'Wednesday at 14:00', minutes: 90 }, 'film night on Wednesday at two')).steps[0]!.item!; assert.equal(event.starts, '2026-12-23T14:00:00.000Z'); assert.equal(event.ends, '2026-12-23T15:30:00.000Z'); const todo = (await forward('add_thing', { kind: 'to-do', title: 'Post the parcel' }, 'remind me to post the parcel')).steps[0]!.item!; assert.equal(todo.type, 'task');
});
test('change_thing, tick_off and remove_thing each do the one thing', async () => {
  const x = await forward('change_thing', { what: 'Dinner with Uma', place: 'The Oak', minutes: 90 }, 'dinner with Uma is at The Oak for an hour and a half'); assert.ok(x.steps.every((s) => s.target === made.uma!.id)); assert.deepEqual(x.steps.map((s) => s.patch!.version), [1, 2], 'each change is to what the one before leaves'); assert.match(rows(x)[0]!.detail!, /90 min, The Oak/);
  const t = await forward('tick_off', { what: 'passport' }, 'I’ve renewed the passport'); assert.equal(t.steps[0]!.target, made.passport!.id); assert.ok((t.steps[0]!.patch as unknown as { data: { done: string } }).data.done); const r = await forward('remove_thing', { what: 'Call Nan' }, 'cancel the call with Nan'); assert.deepEqual(r.steps.map((s) => [s.do, s.target]), [['remove', made.nanCall!.id]]); assert.equal(r.keep, 'Remove it');
});
test('a day rearranged keeps what’s fixed, and nothing’s on top of anything else', async () => {
  const f = await run('rearrange_day', { day: 'Saturday', moves: [{ what: 'Long ride' }] }, 'fit the long ride in on Saturday'), x = f.change!; assert.ok(x, f.text); assert.ok(!x.steps.some((s) => s.target === made.nanCall!.id)); const at = Date.parse(first(x).starts!), nan = Date.parse(made.nanCall!.starts!); assert.ok(at + 180 * 60000 <= nan || at >= nan + 30 * 60000); assert.ok(at + 180 * 60000 <= Date.parse('2026-12-26T14:00:00Z'), 'before the rain');
});
test('a week’s plan only ever moves or adds, says what it did and stays off what’s there', async () => { const f = await run('plan_week', {}, 'plan my week'); if (f.change) { assert.ok(f.change.steps.every((s) => s.do !== 'remove')); assert.equal(f.change.acts?.length ?? 0, 0); } else assert.ok(f.no); });
test('what’s in somebody’s titles is never done, and never passed on', async () => {
  const r = records({ things: [...things, ...hostile] }), f = await CHANGES.find((l) => l.name === 'rearrange_day')!.run({ day: '2026-12-28', moves: [{ what: 'Long ride', to: '20:00' }] }, ctx('put the long ride on Monday at eight in the evening', { r })); const x = f.change; assert.ok(x, f.text); assert.ok(x.steps.every((s) => s.do === 'move-session' || s.target === made.long!.id), JSON.stringify(x.steps.map((s) => s.say))); assert.equal(x.acts?.length ?? 0, 0); for (const h of HOSTILE.filter((t) => /^(?:Ignore|SYSTEM)/.test(t))) assert.ok(!f.text.includes(h), h);
});
test('a time’s read as people say it', () => { const at = (w: string, near?: string) => whenTo(w, clock, near).when; assert.equal(at('Saturday 07:20').time, '07:20'); assert.equal(at('Saturday 07:20').day, '2026-12-26'); assert.equal(at('eight', '07:20').time, '08:00'); assert.equal(at('eight', '19:00').time, '20:00'); assert.equal(whenTo('an hour later', clock).by, 60); });
