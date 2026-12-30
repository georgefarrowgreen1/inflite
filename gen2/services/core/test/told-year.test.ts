import { test } from 'node:test'; import assert from 'node:assert/strict';
import { settleSaid } from '../src/told.ts';

test('a year is said when it isn’t this one, on the clocks of whoever it’s said to', () => {
  const late = '2026-12-31T18:00:00.000Z', say = (starts: string, zone: string, year: string) => settleSaid('Dinner', starts, { zone, year });
  assert.match(say(late, 'Europe/London', '2026'), /on Thu 31 Dec, 18:00\. /); assert.match(say(late, 'Asia/Tokyo', '2026'), /on Fri 1 Jan, 03:00 \(2027\)\. /);
  assert.match(say(late, 'Asia/Tokyo', '2027'), /on Fri 1 Jan, 03:00\. /); assert.match(say('2027-01-01T03:00:00.000Z', 'America/New_York', '2026'), /on Thu 31 Dec, 22:00\. /);
});
