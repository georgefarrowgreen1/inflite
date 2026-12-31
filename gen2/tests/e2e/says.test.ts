// SAID: every change says so. A device goes on trusting an answer until it hears that something it's made from has changed (packages/client/src/trust.ts), so a change
// that's written and not said is shown as it was for hours. On the real services in the household of scene.ts, everything that writes is tried, one after another
// (says-ways.ts); the answers a device may trust are read before and after, for the one who did it and for everybody else; and any that's different must have been spoken
// for, to that person, by a note about something it's made from. What InFlite does by itself, with nothing to do, must say nothing.
//
// A new route that writes fails the first test here until somebody has decided: a way of trying it, or why it can't matter. When a change isn't said, touch what it's
// about where it's written, or add the kind to the table. The pieces are in six files, each with a household of its own: this one, -files, -training, -people, -connected and -mail.
// heard.test.ts is what a page makes of what's said.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { routes } from '@inflite/contract';
import { BY_ITSELF, WAYS } from './says-ways.ts'; import { decided, tries } from './says-try.ts';

test('everything that writes is tried, or somebody has said why it can’t matter', () => {
  const writes = Object.entries(routes).flatMap(([n, r]) => r.method === 'GET' ? [] : [n]); assert.deepEqual(writes.filter((n) => !(n in WAYS)), [], 'say in says-ways.ts how each of these is tried, or why it can’t matter');
  assert.deepEqual(Object.keys(WAYS).filter((n) => !writes.includes(n.split(':')[0]!)), [], 'these aren’t routes that write any more'); assert.deepEqual(decided(), [], 'said to come of something that isn’t tried'); assert.deepEqual(BY_ITSELF.filter((n) => !(n in WAYS)), []);
  assert.deepEqual(Object.entries(WAYS).filter(([, w]) => 'no' in w && w.no.length < 12).map(([n]) => n), [], 'and why?');
});
tries('THINGS');
