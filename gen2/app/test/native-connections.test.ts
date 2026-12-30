// What's connected, as the app has it (../src/native/connections-paper.ts). Made-up accounts.
import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts';
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Connection, Way } from '../src/parts/getting-in.ts'; import { start } from '../src/parts/reach-said.ts'; import { connectionsPaper, getsIn, type ConnectionsIn } from '../src/native/connections-paper.ts'; import type { Part } from '../src/native/paper.ts'; import type { TuneRow } from '../src/native/parts-tune.ts';
import { indirect, scopes, type Scope } from '@inflite/contract';
const USUAL = indirect(Object.keys(scopes) as Scope[]), now = Date.parse('2026-12-30T09:41:00Z'), c = (id: string, name: string, kind: Connection['kind'], gives: string, o: Partial<Connection> = {}): Connection => ({ id, name, kind, gives, reads: [], writes: [], signIn: 'oauth', state: 'off', read: 0, changed: 0, ...o }) as Connection, live = { state: 'on', connected: '2026-11-02T09:00:00Z', lastSync: '2026-12-30T09:20:00Z', nextSync: '2026-12-30T10:20:00Z', read: 40 } as const;
const all = [c('garmin', 'Garmin', 'rides', 'Rides, runs and swims from your Garmin', live), c('apple-health', 'Apple Health', 'health', 'Sleep, heart rate and workouts, sent by a Shortcut', live), c('google-drive', 'Google Drive', 'files', 'Keeps your files in your own Drive', live), c('wahoo', 'Wahoo', 'rides', 'Rides from your Wahoo, and workouts and routes to it'), c('strava', 'Strava', 'rides', 'Rides, runs and swims you’ve recorded'), c('calendar-link', 'Calendar link', 'calendar', 'Any calendar with a link, to read'), c('gmail', 'Gmail', 'mail', 'Your Gmail, to read and to send from', { state: 'soon', note: 'Coming once Google has reviewed how InFlite handles mail.' })];
const app = (o: Partial<Way> = {}): Way => ({ id: 'app_1', kind: 'app', name: 'Helper', created: '2026-12-01T09:00:00Z', here: false, reach: start(USUAL, true, now), ...o }) as Way, phone = { id: 'ses_1', kind: 'device', name: 'iPhone', created: '2026-12-01T09:00:00Z', here: true } as Way;
const made = (o: Partial<ConnectionsIn> = {}) => connectionsPaper({ all, ways: [app(), phone], shared: [], host: 'inflite.example', now, zone: 'Europe/London', back: null, notes: [], ...o }), of = (p: { parts: Part[] }, id: string): TuneRow[] => p.parts.flatMap((x) => x.id === id && x.k === 'set' ? x.rows : []);

test('what’s on is first, then what could be, each with its letter, how it stands and where it goes', () => {
  const p = made(); fixture('connections', { at: '/settings/connections', ...p }); assert.deepEqual(of(p, 'on').map((r) => [r.title, r.tile?.text, r.state?.text, r.href]), [['Garmin', 'G', 'On', '/settings/connections/garmin'], ['Apple Health', 'A', 'On', '/settings/connections/apple-health'], ['Google Drive', 'D', 'On', '/settings/storage']]);
  assert.deepEqual(of(p, 'off').map((r) => [r.title, r.act?.label, r.act?.href]), [['Wahoo', 'Add', '/settings/connections/wahoo'], ['Strava', 'Add', '/settings/connections/strava'], ['Calendar link', 'Add', '/settings/connections/calendar-link']]);
  const [soon] = of(p, 'soon'); assert.ok(soon && !soon.href && !soon.act); assert.match(soon.detail!, /Google has reviewed/); assert.equal(of(p, 'once')[0]!.press, 'file');
});
test('one that needs something says what', () => {
  const p = made({ all: [c('garmin', 'Garmin', 'rides', 'Rides', { ...live, state: 'signed-out' }), c('strava', 'Strava', 'rides', 'Rides', { ...live, state: 'failing' }), c('wahoo', 'Wahoo', 'rides', 'Rides', { ...live, state: 'paused' })] }); isPaper({ at: '/settings/connections', ...p }); const [a, b, d] = of(p, 'on');
  assert.equal(a!.act?.label, 'Sign in'); assert.ok(!a!.state); assert.equal(b!.state?.tone, 'late'); assert.ok(b!.detail); assert.equal(d!.state?.text, 'Paused');
});
test('with nothing connected it says so, and coming back from signing in says how that went', () => {
  const none = made({ all: all.slice(3) }); isPaper({ at: '/settings/connections', ...none }); assert.ok(none.parts.some((x) => x.id === 'none')); assert.ok(none.parts.some((x) => x.k === 'set' && x.title === 'Choose one'));
  const not = made({ back: { ok: false, id: 'strava', say: 'Strava wasn’t connected.' } }).parts.find((x) => x.id === 'back'); assert.ok(not?.k === 'note' && not.bad && not.acts?.[0]?.href === '/settings/connections/strava'); const on = made({ back: { ok: true, id: 'strava', say: 'Strava is connected.' } }).parts.find((x) => x.id === 'back'); assert.ok(on?.k === 'note' && !on.bad && !on.acts);
});
test('what can get in says what one assistant sees and never its name, and nothing until it’s known', () => {
  const o = { shared: [], host: 'inflite.example', now, zone: 'Europe/London' }, one = getsIn([app(), phone], o); assert.equal(one.title, 'One assistant'); assert.match(one.detail!, /^Sees day and tasks/); assert.ok(!JSON.stringify(one).includes('Helper')); assert.equal(getsIn([app({ paused: { at: '2026-12-29T09:00:00Z', why: 'you' } })], o).detail, 'Paused');
  assert.equal(getsIn([app(), app({ id: 'app_2' })], o).title, '2 assistants'); assert.equal(getsIn([phone], o).detail, 'Signed in on 1 device'); assert.deepEqual(of(made({ ways: undefined }), 'in'), []);
});
