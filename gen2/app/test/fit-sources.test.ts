// Where training comes from, in words (screens/fitness/sources-said.ts): each service as it stands, how years of it are coming in, and what's
// said of its recordings on its own page.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as s from '../src/screens/fitness/sources-said.ts'; import { TODAY, on } from './fit-answers.ts';

const L = 'Europe/London', now = Date.parse(`${TODAY}T19:00:00Z`), c = (id: string, over: object = {}) => ({ id, name: { garmin: 'Garmin', strava: 'Strava', 'apple-health': 'Apple Health', wahoo: 'Wahoo' }[id] ?? id, kind: 'rides', gives: 'Rides and runs', reads: ['activity'], writes: [], signIn: 'oauth', state: 'on', read: 4, changed: 0, lastSync: `${TODAY}T14:20:00.000Z`, ...over }) as unknown as s.Connection;
const told = (over: Partial<s.Told> = {}): s.Told => ({ source: 'garmin', count: 1204, last: `${TODAY}T08:10:00.000Z`, waiting: 0, unread: [], missed: 0, ...over }), say = (x: s.Connection, t?: s.Told) => s.placeSaid(x, t, now, L);

test('each is in its place, and only those that bring training in', () => {
  const p = s.placesOf([c('wahoo', { state: 'soon' }), c('google', { reads: ['event'] }), c('strava', { state: 'off' }), c('other'), c('garmin'), c('apple-health', { state: 'signed-out' }), c('gen1-fitness', { state: 'off' })]); assert.deepEqual([p.on, p.off, p.soon].map((x) => x.map((y) => y.id)), [['garmin', 'apple-health', 'other'], ['strava'], ['wahoo']]);
});
test('one says how it is, what it has given and what it gives', () => {
  assert.equal(say(c('garmin'), told()), 'Read at 14:20. 1,204 activities, the last one today. Rides and runs.'); assert.equal(say(c('garmin')), 'Read at 14:20. Rides and runs.', 'without a word of its own from InFlite'); assert.equal(say(c('garmin'), told({ count: 1, last: `${on(-1)}T08:10:00Z` })), 'Read at 14:20. 1 activity, the last one yesterday. Rides and runs.'); assert.equal(say(c('garmin'), told({ last: '2026-12-01T08:10:00Z' })), 'Read at 14:20. 1,204 activities, the last one on 1 December. Rides and runs.');
  assert.equal(say(c('garmin'), told({ count: 0, last: null })), 'Read at 14:20. No activities there yet. Rides and runs.'); assert.equal(say(c('garmin', { lastSync: undefined }), told({ count: 0, last: null })), 'Connected. Its first read is on its way. Rides and runs.'); assert.equal(say(c('garmin', { state: 'paused' })), 'Paused. Rides and runs.');
  assert.equal(say(c('apple-health', { signIn: 'key' })), 'Last sent at 14:20. Rides and runs.'); assert.equal(say(c('apple-health', { signIn: 'key', lastSync: undefined })), 'Connected. Nothing’s been sent yet. Rides and runs.');
});
test('one that has stopped says what to do, and what still works', () => {
  assert.deepEqual(s.wrongSaid(c('strava', { state: 'signed-out', note: 'Sign in to Strava again to carry on.' })), { say: 'Strava needs you to sign in again. Everything it gave is here.', todo: 'Sign in again' }); assert.equal(s.wrongSaid(c('garmin', { state: 'failing' }))!.say, 'Garmin isn’t answering. InFlite keeps trying. Everything it gave is here.'); assert.equal(s.wrongSaid(c('garmin', { state: 'failing', note: 'Garmin is busy' }))!.say, 'Garmin is busy. Everything it gave is here.'); assert.equal(s.wrongSaid(c('garmin')), null); assert.match(say(c('strava', { state: 'signed-out' })), /^Signed out\. /);
});
test('years of it coming in are counted, and this morning’s ride isn’t', () => {
  const g = c('garmin'), fresh = c('garmin', { lastSync: undefined }); assert.deepEqual(s.historyOf([g], { count: 1204, waiting: 392 }), { label: 'Activities', value: 812 / 1204, said: '812 of 1,204' }); assert.equal(s.historyOf([g], { count: 1204, waiting: 1 }), null); assert.equal(s.historyOf([g], { count: 0, waiting: 0 }), null); assert.deepEqual(s.historyOf([fresh], { count: 0, waiting: 0 }), { label: 'Finding what’s there' }); assert.deepEqual(s.historyOf([fresh], { count: 7, waiting: 7 }), { label: '7 activities so far' });
  assert.equal(s.historyOf([c('garmin', { state: 'signed-out' })], { count: 1204, waiting: 392 }), null, 'nothing’s being read'); assert.equal(s.historyOf([c('apple-health', { signIn: 'key', lastSync: undefined })], { count: 0, waiting: 0 }), null, 'it sends when it likes'); assert.equal(s.historyOf([g], { count: 12, waiting: 40 })!.value, 0);
});
test('a connection’s own page says how many recordings are to come, only when that’s known to be its own', () => {
  const g = c('garmin'), st = c('strava'), a = c('apple-health', { signIn: 'key' }); assert.equal(s.stillOf(g, undefined, [g, a], 38), 38); assert.equal(s.stillOf(g, undefined, [g, st], 38), null, 'either’s'); assert.equal(s.stillOf(g, undefined, [g, st], 0), 0); assert.equal(s.stillOf(st, told({ waiting: 3 }), [g, st], 38), 3); assert.equal(s.stillOf(a, undefined, [g, a], 38), null, 'it sends no recordings');
  assert.equal(s.stillSaid(1038, g), '1,038 still to fetch, the newest first'); assert.equal(s.stillSaid(38, c('garmin', { state: 'paused' })), '38 still to fetch, once it’s going again'); assert.equal(s.stillSaid(0, g), 'None left to fetch'); assert.equal(s.stillOf(c('garmin', { lastSync: undefined }), undefined, [g], 0), null, 'it hasn’t been read yet, so nobody knows'); assert.equal(s.stillOf(c('garmin', { lastSync: undefined }), told({ waiting: 4 }), [g], 4), 4); assert.equal(s.missedSaid(2), '2 recordings');
});
