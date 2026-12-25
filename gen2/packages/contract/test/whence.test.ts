// Where something's from, in words, and which letter it was found in.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { callIt, callThere, letterOf, placeOf, whyFixed } from '../src/whence.ts';

test('what can’t be changed here says where it’s from, and what to do', () => {
  assert.equal(whyFixed({ source: 'mail', type: 'money' }), 'This comes from your mail, so what it says can’t be changed here. If it isn’t right, say so on the letter.');
  assert.equal(whyFixed({ source: 'mail', type: 'event', mine: false }), 'This comes from someone else’s mail, so what it says can’t be changed here.', 'nobody’s sent to a letter that isn’t theirs');
  assert.equal(whyFixed({ source: 'calendar-link~1a2b', type: 'event' }), 'This comes from a calendar you follow by its link, so what it says can’t be changed here. Change it in that calendar.');
  assert.equal(whyFixed({ source: 'google~x', type: 'event' }), 'This comes from Google Calendar, so what it says can’t be changed here. Change it there.'); assert.equal(whyFixed({ source: 'outlook', type: 'event' }), 'This comes from Outlook, so what it says can’t be changed here. Change it there.');
  assert.deepEqual((['person', 'document'] as const).map((type) => placeOf({ source: 'google', type })), ['Google Contacts', 'Google']); assert.equal(placeOf({ source: 'gen1-calendar', mine: false }), 'a calendar someone else follows in the older InFlite'); assert.equal(placeOf({ source: 'gen1-day' }), 'your mail, in the older InFlite'); assert.equal(placeOf({ source: '' }), 'somewhere else');
});
test('the letter something was found in, whichever part of it this is', () => {
  const of = (ref: string | undefined, type: 'event' | 'trip' | 'task' = 'event', data: unknown = {}, source = 'mail') => letterOf({ source, ref, type, data });
  assert.equal(of('booking:b1~2026-12-26'), 'booking:b1'); assert.equal(of('return:p1', 'task'), 'parcel:p1'); assert.equal(of('trip:t', 'trip', { parts: [{ id: 'b7' }] }), 'booking:b7'); assert.equal(of('trip:t', 'trip', { parts: [] }), null); assert.equal(of(undefined), null, 'it’s somebody else’s'); assert.equal(of('bill:1', 'event', {}, 'google'), null);
});
test('a connection that’s named for what it is reads as part of a sentence', () => {
  assert.deepEqual(['Another mailbox', 'Calendar link', 'Google', 'School terms'].map((n) => callIt(n)), ['this mailbox', 'this calendar', 'Google', 'School terms']); assert.deepEqual(['Another mailbox', 'Calendar link', 'iCloud'].map((n) => callIt(n, true)), ['This mailbox', 'This calendar', 'iCloud']);
  assert.deepEqual([callThere({ name: 'Another mailbox', account: 'maya@home.example' }), callThere({ name: 'Another mailbox' }), callThere({ name: 'Calendar link' }), callThere({ name: 'Garmin' })], ['maya@home.example', 'A mailbox you connected', 'A calendar you follow', 'Garmin']);
});
