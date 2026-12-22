// Joining, signing in, connecting and what can get in: the words and workings, apart from how they look.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import * as g from '../src/parts/getting-in.ts'; import { qr } from '../../packages/ui/src/more/qr.ts';

const L = 'Europe/London', now = Date.parse('2026-12-21T13:05:00Z'), iso = (min: number) => new Date(now + min * 60e3).toISOString();
const way = (x: object) => ({ id: 'dev_1', kind: 'device', name: 'A phone', detail: null, scopes: null, created: iso(-3 * 1440), used: null, here: false, ...x }) as unknown as g.Way;
const link = (x: object) => ({ id: 'google', name: 'Google Calendar', kind: 'calendar', signIn: 'oauth', gives: 'Your calendars', reads: ['event'], writes: [], state: 'off', note: null, account: null, lastSync: null, nextSync: null, connected: null, read: 0, changed: 0, ...x }) as unknown as g.Connection;

test('an invitation’s code is found in the link, or on its own, and nothing else is taken for one', () => {
  assert.equal(g.inviteCode(' https://inflite.example/join#AbC_def-12345 '), 'AbC_def-12345'); assert.equal(g.inviteCode('AbC_def-12345'), 'AbC_def-12345');
  for (const s of ['', '   ', 'https://inflite.example/join', 'https://inflite.example/join#', 'short', 'maya@me.example', 'two words here', '#<script>alert(1)</script>']) assert.equal(g.inviteCode(s), null, s);
});
test('someone’s told what they’ll share before they join', () => {
  assert.equal(g.inviteSaid({ space: { id: 'spc_1', name: 'Home', kind: 'household' }, role: 'member' } as never), 'You’ll join Home, a household space. You can leave at any time.');
  assert.match(g.inviteSaid({ space: { id: 'spc_1', name: 'Ride club', kind: 'group' }, role: 'guest' } as never), /Ride club, a group.*You’ll be a guest/); assert.match(g.inviteSaid({ space: null, role: 'member' } as never), /Nothing’s shared until you share it/);
  assert.deepEqual([0, 1, 59, 60, 47 * 60, 48 * 60, 7 * 1440].map((m) => g.left(iso(m), now)), ['1 minute', '1 minute', '59 minutes', '1 hour', '47 hours', '2 days', '7 days']);
});
test('what can get in is told apart, and put in groups that are only there when they’ve something in them', () => {
  const all = [way({}), way({ id: 'app_1', kind: 'app', name: 'A helper' }), way({ id: 'tok_1', kind: 'token' }), way({ id: 'connection:google', kind: 'connection' }), way({ id: 'connection:apple-health', kind: 'key' }), way({ id: 'hook:1', kind: 'token' }), way({ id: 'a', kind: 'key', detail: 'Passkey' }), way({ id: 'b', kind: 'key', detail: 'Passkey from InFlite’s old address. It can’t sign you in here' }), way({ id: 'c', kind: 'key', name: 'Recovery key', detail: 'Starts ABCD' }), way({ id: 'd', kind: 'key', name: 'Tom', detail: 'Can help you back in' })];
  assert.deepEqual(all.map(g.kindOfWay), ['device', 'app', 'token', 'connection', 'send-key', 'hook', 'passkey', 'old-passkey', 'recovery', 'trusted']);
  assert.deepEqual(g.groupsOf(all).map((x) => [x.label, x.ways.length]), [['Devices', 1], ['Apps', 1], ['Tokens', 1], ['Connections', 3], ['Keys', 4]]); assert.deepEqual(g.groupsOf([way({})]).map((x) => x.label), ['Devices']); assert.deepEqual(g.groupsOf([]), []);
  for (const w of all) { const e = g.ENDS[g.kindOfWay(w)]; assert.ok(e.act && e.means(w.name).endsWith('.')); }
  assert.deepEqual([{ here: true }, { used: iso(-5) }, { used: iso(-240) }, { used: iso(-1500) }, { used: iso(-14 * 1440) }, {}].map((x) => g.usedSaid(way(x), now, L)), ['This device', 'Used 5 min ago', 'Used at 09:05', 'Used yesterday', 'Used on 7 December', 'Added on 18 December']);
});
test('a connection says what it may do and how it is', () => {
  assert.deepEqual(g.mayDo(link({})), ['Reads events.', 'Never changes anything in Google Calendar.']); assert.deepEqual(g.mayDo(link({ reads: ['event', 'task'], writes: ['event'] })), ['Reads events and to-dos.', 'Changes events there when you change them here.']); assert.equal(g.mayDo(link({ signIn: 'key', reads: ['activity'] }))[0], 'Sends rides and training.');
  const said = (x: object) => g.connectionSaid(link(x), now, L);
  assert.deepEqual([said({}), said({ state: 'on', lastSync: iso(-5) }), said({ state: 'on' }), said({ state: 'on', signIn: 'key' }), said({ state: 'paused' }), said({ state: 'signed-out' }), said({ state: 'soon', note: 'Once they’ve agreed.' })], ['Your calendars', 'Read 5 min ago', 'Reading for the first time', 'Waiting for the first one to be sent', 'Paused', 'Needs you to sign in again', 'Once they’ve agreed.']);
  assert.deepEqual(['off', 'soon', 'on', 'paused', 'signed-out', 'failing'].map((state) => g.connected({ state } as never)), [false, false, true, true, true, true]);
});
test('coming back from a service says what happened there', () => {
  const all = [{ id: 'google', name: 'Google Calendar' }]; assert.equal(g.returned({}, all), null); assert.deepEqual([g.returned({ on: 'google' }, all)!.ok, g.returned({ not: 'google', why: 'no' }, all)!.ok], [true, false]);
  const why = ['no', 'late', 'down', 'whatever'].map((w) => g.returned({ not: 'google', why: w }, all)!.say); assert.equal(new Set(why).size, 4); assert.ok(why.every((s) => s.includes('Google Calendar'))); assert.match(g.returned({ not: '<b>', why: '<i>' }, all)!.say, /^That service/);
});
test('a rule says what each way of setting it does, and that its twin is off', () => {
  for (const id of ['ride-weather', 'bookings', 'bills', 'leave', 'birthdays']) assert.equal(new Set(g.MODES.map((m) => g.modeSaid({ id, mode: m.value } as never))).size, 3, id);
  assert.equal(g.twinSaid({ id: 'ride-weather', mode: 'do' } as never, false), null); assert.equal(g.twinSaid({ id: 'bills', mode: 'do' } as never, true), null); assert.match(g.twinSaid({ id: 'ride-weather', mode: 'do' } as never, true)!, /has been turned off/); assert.match(g.twinSaid({ id: 'ride-weather', mode: 'quiet' } as never, true)!, /If you turn this one on/);
});
test('a code for a camera', () => {
  // (every length was read back by a reader of someone else's making when this was written: these are what it read)
  const print = (s: string) => { const m = qr(s)!; assert.ok(m.every((r) => r.length === m.length)); return [m.length, createHash('sha256').update(m.map((r) => r.map(Number).join('')).join('\n')).digest('hex').slice(0, 16)]; };
  assert.deepEqual(print('https://inflite.ai/qr/qrs_0123456789abcdef#AbCdEf-_0123456789'), [33, 'fdff94551b74650a']); assert.deepEqual(print('café “£”'), [21, '288f25632a7eeedd']); assert.ok(qr('a'.repeat(213))); assert.equal(qr('a'.repeat(214)), null, 'more than it holds is none at all, not a wrong one');
});
