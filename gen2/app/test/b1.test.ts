// Joining, signing in, connecting and what can get in: the words and workings, apart from how they look.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import * as g from '../src/parts/getting-in.ts'; import { sameName } from '../src/parts/words.ts'; import { knownAs } from '../../services/identity/src/store.ts'; import { qr } from '../../packages/ui/src/more/qr.ts';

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
test('two people of one name are told apart wherever someone’s chosen by name, and nobody else is said more of', () => {
  const m = (account: string, name: string, joined: string) => ({ account, name, role: 'edit', joined }) as const, home = [m('acc_me', 'Ada Lind', '2026-01-01T09:00:00Z'), m('acc_a', 'Tom Reyes', '2026-12-03T14:05:00Z'), m('acc_b', 'tom  reyes', '2026-12-03T14:09:00Z'), m('acc_c', 'Maya Okafor', '2026-12-04T10:00:00Z')], spaces = [{ id: 'spc_h', name: 'Home', members: home }, { id: 'spc_c', name: 'Ride club', members: [m('acc_b', 'tom  reyes', '2026-02-01T08:30:00Z')] }] as never;
  const all = g.knownAccounts(spaces, [{ id: 'per_1', name: 'Maya', kind: 'person', account: 'acc_c' }, { id: 'per_2', name: 'Maya Okafor', kind: 'person', account: 'acc_d', detail: '07700 900123' }] as never, 'acc_me', L, '2026-12-21');
  assert.deepEqual(all.map((x) => [x.id, x.alike, x.detail]), [['acc_c', true, 'Maya, in your people. In Home. Joined on 4 December at 10:00'], ['acc_d', true, 'In your people. 07700 900123'], ['acc_b', true, 'In Home and Ride club. Joined Ride club on 1 February at 08:30'], ['acc_a', true, 'In Home. Joined on 3 December at 14:05']]);
  assert.deepEqual(g.knownAccounts(spaces, [], 'acc_a', L, '2026-12-21').map((x) => [x.name, x.alike, x.detail]), [['Ada Lind', false, 'In Home'], ['Maya Okafor', false, 'In Home'], ['tom  reyes', false, 'In Home and Ride club']]);
});
test('whose account it is, for someone who’s been let into one', () => {
  const w = { account: 'acc_a', name: 'Maya', email: null, joined: '2026-12-03T14:05:00Z' }, said = (o: object) => g.whoseSaid({ ...w, ...o }, L, Date.parse('2026-12-21T09:00:00Z')); assert.equal(said({ spaces: ['Home', 'Ride club'] }), 'This is Maya’s account. It’s in Home and Ride club, and joined InFlite on 3 December at 14:05.'); assert.equal(said({ email: 'maya@home.example', spaces: [] }), 'This is Maya’s account, maya@home.example. It isn’t in any shared space, and joined InFlite on 3 December at 14:05.'); assert.equal(said({}), 'This is Maya’s account. It joined InFlite on 3 December at 14:05.');
});
test('a name’s matched here just as the accounts are', () => {
  const at = (i: number) => ['O’', "O'", 'Zoë', 'ZOE\u0308', 'Łuk', 'Ann-Marie', 'Ann\u2011Marie', 'straße', ' ', '  ', 'रमा', 'राम', 'が', '`', '—', 'Й', 'x'][i % 17]!; for (let i = 0; i < 17 ** 3; i++) { const s = at(i) + at(Math.floor(i / 17)) + at(Math.floor(i / 289)); assert.equal(sameName(s), knownAs(s), JSON.stringify(s)); }
  assert.deepEqual(g.knownAccounts([{ id: 'spc_h', name: 'Home', members: [{ account: 'acc_1', name: 'Zoë O’Neil', role: 'edit', joined: '2026-12-03T14:05:00Z' }, { account: 'acc_2', name: "Zoe O'Neil", role: 'edit', joined: '2026-12-03T14:09:00Z' }] }] as never, [], 'me', L, '2026-12-21').map((x) => x.alike), [true, true]);
});
test('what can get in is told apart, and put in groups that are only there when they’ve something in them', () => {
  const all = [way({}), way({ id: 'app_1', kind: 'app', name: 'A helper' }), way({ id: 'tok_1', kind: 'token' }), way({ id: 'connection:google', kind: 'connection' }), way({ id: 'connection:apple-health', kind: 'key' }), way({ id: 'hook:1', kind: 'token' }), way({ id: 'a', kind: 'key', detail: 'Passkey' }), way({ id: 'b', kind: 'key', detail: 'Passkey from InFlite’s old address. It can’t sign you in here' }), way({ id: 'c', kind: 'key', name: 'Recovery key', detail: 'Starts ABCD' }), way({ id: 'd', kind: 'key', name: 'Tom', detail: 'Can help you back in' })];
  assert.deepEqual(all.map(g.kindOfWay), ['device', 'app', 'token', 'connection', 'send-key', 'hook', 'passkey', 'old-passkey', 'recovery', 'trusted']);
  assert.deepEqual(g.groupsOf(all).map((x) => [x.label, x.ways.length]), [['Devices', 1], ['Apps', 1], ['Tokens', 1], ['Connections', 3], ['Keys', 4]]); assert.deepEqual(g.groupsOf([way({})]).map((x) => x.label), ['Devices']); assert.deepEqual(g.groupsOf([]), []);
  for (const w of all) { const e = g.ENDS[g.kindOfWay(w)]; assert.ok(e.act && e.means(w.name).endsWith('.')); } for (const k of ['connection', 'send-key'] as const) assert.match(g.ENDS[k].means('Club fixtures'), /what it brought here is deleted for good, with anything you’ve added to it/); assert.match(g.ENDS.hook.means('club.example'), /secret goes for good/); assert.match(g.ENDS.device.means('', true), /If it’s signed in to the older InFlite too, sign it out there as well\.$/); assert.doesNotMatch(g.ENDS.device.means(''), /older/);
  assert.deepEqual([{ here: true }, { used: iso(-5) }, { used: iso(-240) }, { used: iso(-1500) }, { used: iso(-14 * 1440) }, {}].map((x) => g.usedSaid(way(x), now, L)), ['This device', 'Used 5 min ago', 'Used at 09:05', 'Used yesterday', 'Used on 7 December', 'Added on 18 December']);
});
test('a connection says what it may do and how it is', () => {
  assert.deepEqual(g.mayDo(link({})), ['Reads events.', 'Never changes anything in Google Calendar.']); assert.deepEqual(g.mayDo(link({ reads: ['event', 'task'], writes: ['event'] })), ['Reads events and to-dos.', 'Changes events there when you change them here.']); assert.equal(g.mayDo(link({ signIn: 'key', reads: ['activity'] }))[0], 'Sends rides and training.');
  assert.deepEqual(g.mayDo(link({ kind: 'mail', name: 'Gmail', reads: ['message'] })), ['Reads mail, and sends what you write from it.', 'While it’s kept in step, what you read and archive here is read and archived there, and the other way round.', 'Never deletes anything there. Later, Spam and the Bin stay in InFlite.']);
  const said = (x: object) => g.connectionSaid(link(x), now, L);
  assert.deepEqual([said({}), said({ state: 'on', lastSync: iso(-5) }), said({ state: 'on' }), said({ state: 'on', signIn: 'key' }), said({ state: 'paused' }), said({ state: 'signed-out' }), said({ state: 'soon', note: 'Once they’ve agreed.' })], ['Your calendars', 'Read 5 min ago', 'Reading for the first time', 'Waiting for the first one to be sent', 'Paused', 'Needs you to sign in again', 'Once they’ve agreed.']);
  assert.deepEqual(['off', 'soon', 'on', 'paused', 'signed-out', 'failing'].map((state) => g.connected({ state } as never)), [false, false, true, true, true, true]);
});
test('coming back from a service says what happened there', () => {
  const all = [{ id: 'google', name: 'Google Calendar' }]; assert.equal(g.returned({}, all), null); assert.deepEqual([g.returned({ on: 'google' }, all)!.ok, g.returned({ not: 'google', why: 'no' }, all)!.ok], [true, false]);
  const why = ['no', 'late', 'down', 'whatever'].map((w) => g.returned({ not: 'google', why: w }, all)!.say); assert.equal(new Set(why).size, 4); assert.ok(why.every((s) => s.includes('Google Calendar'))); assert.match(g.returned({ not: '<b>', why: '<i>' }, all)!.say, /^That service/);
});
test('a rule says that its twin is off', () => {
  assert.equal(g.twinSaid({ id: 'ride-weather', mode: 'do' } as never, false), null); assert.equal(g.twinSaid({ id: 'bills', mode: 'do' } as never, true), null); assert.match(g.twinSaid({ id: 'ride-weather', mode: 'do' } as never, true)!, /has been turned off/); assert.match(g.twinSaid({ id: 'ride-weather', mode: 'quiet' } as never, true)!, /If you turn this one on.*only moved once/);
  for (const [mode, says] of [['do', /has been turned off/], ['suggest', /has been turned off/], ['quiet', /If you turn this one on/]] as const) { const s = g.twinSaid({ id: 'usual-ride', mode } as never, true)!; assert.match(s, says); assert.match(s, /so that a ride’s only added once\.$/); }
});
test('a code for a camera', () => {
  // (every length was read back by a reader of someone else's making when this was written: these are what it read)
  const print = (s: string) => { const m = qr(s)!; assert.ok(m.every((r) => r.length === m.length)); return [m.length, createHash('sha256').update(m.map((r) => r.map(Number).join('')).join('\n')).digest('hex').slice(0, 16)]; };
  assert.deepEqual(print('https://inflite.ai/qr/qrs_0123456789abcdef#AbCdEf-_0123456789'), [33, 'fdff94551b74650a']); assert.deepEqual(print('café “£”'), [21, '288f25632a7eeedd']); assert.ok(qr('a'.repeat(213))); assert.equal(qr('a'.repeat(214)), null, 'more than it holds is none at all, not a wrong one');
});
