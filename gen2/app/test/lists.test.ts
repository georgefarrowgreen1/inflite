// Lists and words, apart from how they look: what a day's to-dos and buttons come to, what's said once over a list of connections
// or rules, and what removing something says.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as d from '../src/parts/days.ts'; import * as g from '../src/parts/getting-in.ts'; import { goesSaid, removedSaid } from '../src/parts/removed.ts'; import type { Moment } from '../src/parts/kinds.ts';

const L = 'Europe/London', today = '2026-12-21', now = Date.parse('2026-12-21T13:05:00Z'), done = { kind: 'done', label: 'Done', route: 'items.change' }, pay = { kind: 'pay', label: 'Mark paid', route: 'items.change' }, undo = { kind: 'undo', label: 'Undo', route: 'journal.undo' };
const line = (title: string, at?: string, x: object = {}) => ({ id: title, item: title, type: at ? 'event' : 'task', slot: at ? 'timed' : 'to-do', ...(at ? { at: `${today}T${at}:00Z` } : {}), title, source: 'inflite', space: 'me', actions: at ? [undo] : [done], past: false, ...x }) as unknown as Moment;
const names = (all: (Moment | Moment[])[]) => all.map((x) => Array.isArray(x) ? x.map((m) => m.title) : x.title);

test('what’s to do with no time of its own is one list, after everything that has one, and the rest of the day keeps its order', () => {
  assert.deepEqual(names(d.gathered([line('Ride', '12:30'), line('Call Nan'), line('Dinner', '19:00'), line('Water bill', undefined, { type: 'money', actions: [pay] })])), ['Ride', 'Dinner', ['Water bill', 'Call Nan']]);
  assert.deepEqual(names(d.gathered([line('Dinner', '18:00'), line('Call Nan'), line('Milk'), line('Film', '19:00')])), ['Dinner', 'Film', ['Call Nan', 'Milk']], 'never among its hours, as if it were for one of them');
  assert.deepEqual(names(d.gathered([line('Ride', '12:30')])), ['Ride']); assert.deepEqual(d.gathered([]), []);
  assert.deepEqual(names(d.gathered([line('Call Nan'), line('Milk', undefined, { detail: 'Due today' }), line('Oil the gate'), line('Passport', undefined, { detail: 'Was due yesterday' }), line('Vote: Sunday ride', undefined, { type: 'event' }), line('Water bill', undefined, { type: 'money', detail: 'Due tomorrow' })])), [['Passport', 'Milk', 'Vote: Sunday ride', 'Water bill', 'Call Nan', 'Oil the gate']], 'what’s late, then what has a day, so that neither’s left out');
  // (a to-do with a time is a line of the day at that time, and one that's done is a line like anything else that's over)
  assert.deepEqual(names(d.gathered([line('Ring the plumber', '14:00', { type: 'task' }), line('Old bill', undefined, { type: 'money', past: true })])), ['Ring the plumber', 'Old bill']);
});
test('only what’s next has buttons, and a to-do with a time keeps Done', () => {
  const ride = line('Ride', '12:30'), ring = line('Ring the plumber', '09:00', { type: 'task', actions: [undo, done] });
  assert.deepEqual(d.buttonsOf(ride, 'Ride').map((a) => a.label), ['Undo']); assert.deepEqual(d.buttonsOf(ride, 'Dinner'), []); assert.deepEqual(d.buttonsOf(ride), []);
  assert.deepEqual(d.buttonsOf(ring).map((a) => a.label), ['Done']); assert.deepEqual(d.buttonsOf(ring, 'Ring the plumber').map((a) => a.label), ['Undo', 'Done']); assert.deepEqual(d.buttonsOf(line('Read only', '09:00', { type: 'task', actions: [] })), []);
});
test('a to-do is ticked, a bill is ticked when it’s paid, and what’s only somewhere to go isn’t', () => {
  assert.equal(d.tickOf(line('Call Nan'))?.kind, 'done'); assert.equal(d.tickOf(line('Water bill', undefined, { actions: [undo, pay] }))?.kind, 'pay');
  for (const actions of [[], [undo], [{ kind: 'approve', label: 'Add to today', route: 'plans.approve' }, { kind: 'dismiss', label: 'Not now', route: 'plans.dismiss' }]]) assert.equal(d.tickOf(line('Vote: Sunday ride', undefined, { actions })), undefined);
});
test('what this device has ticked stays ticked for as long as its line’s still there', () => {
  const at = '2026-12-21T13:05:00.000Z', tick = { ...done, body: { version: 3, data: { done: at } } }, paid = { ...pay, body: { version: 3, data: { paid: at } } }, moved = { ...pay, body: { version: 3, data: { due: '2027-01-21', paid: null } } }, has = (a: object, data?: object) => d.tickedHere(a as Moment['actions'][number], data && { data } as never);
  assert.deepEqual([has(tick, { done: at, repeat: {} }), has(tick, { due: today }), has(tick), has(done, { done: at })], [true, false, false, false]);
  assert.deepEqual([has(paid, { paid: at }), has(paid, { paid: '2026-11-20T09:00:00.000Z' }), has(paid, {}), has(moved, { due: '2027-01-21' }), has(moved, { due: today })], [true, false, false, true, false], 'last month’s payment isn’t this one');
});
test('five show and the rest are a press away, but one more is only shown', () => { assert.deepEqual([0, 1, 5, 6, 7, 9].map((n) => d.fewOf(n)), [0, 1, 5, 6, 5, 5]); });

const link = (x: object) => ({ id: 'a', name: 'Google Calendar', kind: 'calendar', gives: 'Your events', reads: ['event'], writes: [], signIn: 'oauth', state: 'on', read: 1, changed: 0, lastSync: new Date(now - 4 * 60e3).toISOString(), ...x }) as unknown as g.Connection;
const said = (...all: object[]) => { const { over, rows } = g.saidOnce(all.map(link), now, L); return [over, ...rows.map((r) => r.detail)]; };
test('what several connections would each say is said once over them, and a row says only what’s different', () => {
  assert.deepEqual(said({}, { lastSync: new Date(now - 40 * 60e3).toISOString() }), ['Read in the last hour.', 'Your events', 'Your events'], 'whichever minute it was');
  assert.deepEqual(said({ account: 'maya@okafor.example' }, {}, { state: 'paused' }, { state: 'signed-out', account: 'maya@lane.example' }), ['Read in the last hour.', 'maya@okafor.example', 'Your events', 'Paused', 'Needs you to sign in again'], 'whose it is, what it gives, or how it stands');
  assert.deepEqual(said({ name: 'Family', account: 'Family' }, {}).slice(1), ['Your events', 'Your events'], 'one that goes by whose it is doesn’t say it twice');
  assert.deepEqual(said({}), [undefined, 'Read 4 min ago'], 'one by itself says it itself'); assert.deepEqual(said({}, { state: 'paused' }), [undefined, 'Read 4 min ago', 'Paused']); assert.deepEqual(said(), [undefined]);
  assert.deepEqual(said({ lastSync: new Date(now - 3 * 36e5).toISOString() }, {}, {}), ['Read in the last hour.', 'Read at 10:05', 'Your events', 'Your events']);
  const soon = 'Coming once this service has approved InFlite.'; assert.deepEqual(said({ state: 'soon', note: soon }, { state: 'soon', note: 'It needs the app.' }, { state: 'soon', note: soon }), ['Coming once each service has approved InFlite.', 'Your events', 'It needs the app.', 'Your events']); assert.deepEqual(said({ state: 'soon', note: soon }), [undefined, soon]);
  const stuck = 'Isn’t answering. InFlite keeps trying.'; assert.deepEqual(said({ state: 'failing' }, { state: 'failing' }, {}), [undefined, stuck, stuck, 'Read 4 min ago'], 'what’s wrong is always said where it’s wrong');
  assert.deepEqual(said({ state: 'off', gives: 'Your events' }, { state: 'off', gives: 'Your rides' }), [undefined, 'Your events', 'Your rides'], 'what each gives is its own');
});
test('Settings says who’s needed only where someone is, and first', () => {
  const of = (name: string, state: string) => ({ name, state }) as never; assert.equal(g.hurtSaid([of('Oura', 'failing'), of('Google', 'signed-out'), of('Strava', 'on')]), 'Google needs you'); assert.equal(g.hurtSaid([of('Another mailbox', 'failing')]), 'A mailbox you connected isn’t answering'); assert.equal(g.hurtSaid([of('Strava', 'on'), of('Oura', 'failing')]), 'Oura isn’t answering'); assert.equal(g.hurtSaid([of('Strava', 'on'), of('Garmin', 'soon'), of('Wahoo', 'off')]), '');
});
test('who’s on their way in is said by how, and only somebody they trust is to be taken off those they trust', () => {
  const said = (how: g.Held['how'], by: string) => g.heldSaid({ how, by }), all = [said('trusted', 'Tom'), said('code', 'A code sent to your email'), said('owner', 'Ada'), said('key', 'Another device')]; assert.deepEqual(all.map((x) => x.title), ['Tom is letting someone in as you', 'Someone has asked for a code to get into your account', 'Ada made a way into your account', 'Someone wants to start your account with a new key']);
  assert.deepEqual(all.map((x) => /people you trust/.test(x.wrong)), [true, false, false, false]); assert.ok(!Object.values(all[1]!).join().includes('A code sent')); assert.ok(all.every((x) => /stop them now/.test(x.wrong)));
});
test('what a rule’s settings mean is said once, and a rule says only what it does differently', () => {
  for (const m of g.MODES) assert.ok(g.modesSaid.some(([name, does]) => name === m.label && does.length > 8), m.label); assert.equal(g.modesSaid.length, g.MODES.length);
  for (const id of ['ride-weather', 'bookings', 'bills']) for (const { value } of g.MODES) assert.equal(g.modeSaid({ id, mode: value } as never), undefined, id);
  for (const id of ['leave', 'birthdays']) assert.equal(new Set(g.MODES.map((m) => g.modeSaid({ id, mode: m.value } as never))).size, 3, id);
});

test('removing anything says where it is, and for how long', () => { assert.equal(removedSaid('“Milk”'), '“Milk” is in the Bin for 30 days.'); assert.equal(removedSaid('3 things', 3), '3 things are in the Bin for 30 days.'); assert.equal(removedSaid('“House” and 14 things', 15), '“House” and 14 things are in the Bin for 30 days.');
  assert.equal(goesSaid({ title: 'Ridge loop', space: 'me' }), '“Ridge loop” goes in the Bin for 30 days. You can put it back until then.'); assert.match(goesSaid({ title: 'Ridge loop', space: 'spc_home' }), /30 days, for everyone who shares it\. You can/);
});
