// The way in, as the iPhone app draws it (../src/native/way-in.ts): what's on it, and the lake behind it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
import { WAY_IN, sceneIn, wayInPaper, type WayInSays } from '../src/native/way-in.ts'; import { isNative } from '../src/native/paper.ts'; import { isPaper } from './native-good.ts';

const at = Date.parse('2026-10-14T15:10:00Z'), SAYS: WayInSays = {
  hello: ['Good evening', 'Lovely light out there', 'Shall we go in?'], lead: 'Your face, your fingerprint or your device’s PIN signs you in.', notes: [], scene: sceneIn(at, 'Europe/London'),
  acts: [{ id: 'in', label: 'Sign in with a passkey', glyph: 'key', kind: 'go' }, { id: 'phone', label: 'Use another device', glyph: 'computer' }, { id: 'older', label: 'Carry on from the older InFlite', glyph: 'clock' }],
  links: [{ id: 'stuck', label: 'I can’t get in', href: '/recover' }, { id: 'join', label: 'I have an invitation', href: '/join' }] };
test('it’s a page like any other, except that it isn’t at an address', () => {
  const p = wayInPaper({ ...SAYS, notes: [false, 'Signing in needs a connection.', undefined], busy: true }); isPaper(p); assert.equal(p.at, WAY_IN); assert.equal(isNative(WAY_IN), false); assert.equal(p.waiting, true);
  assert.deepEqual(p.parts.map((x) => x.k), ['say', 'acts']); assert.equal(wayInPaper(SAYS).waiting, undefined);
});
test('the lake’s at their hour, and light when it is there', () => {
  const s = sceneIn(at, 'Europe/London'); assert.equal(s.now.at, Math.round((16 + 1 / 6) * 100) / 100); assert.ok(s.up! < s.now.at && s.now.at < s.down!); assert.equal(s.now.rain + s.now.snow, 0); assert.equal(s.month, 9.42); assert.ok(s.moon >= 0 && s.moon < 1);
  assert.ok(sceneIn(Date.parse('2026-12-29T23:59:00Z'), 'Europe/London').now.at < 24);
});
test('the app’s own example is what this makes', () => {
  const file = (n: string) => new URL(`../../ios/Fixtures/papers/paper-${n}.json`, import.meta.url), all = { 'sign-in': wayInPaper(SAYS), 'sign-in-again': wayInPaper({ ...SAYS, scene: sceneIn(Date.parse('2026-12-29T22:10:00Z'), 'Europe/London'), notes: ['The passkey wasn’t used. Try again, or use another device.'] }) };
  for (const [n, p] of Object.entries(all)) { const text = `${JSON.stringify(p, null, 1)}\n`; if (process.env.WRITE) writeFileSync(file(n), text); assert.equal(readFileSync(file(n), 'utf8'), text, n); }
});
