// What a file field asks a device for (src/more/parts.tsx).
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { ui } from './draw.ts'; const { askedFor } = ui;

test('a phone is asked for no kind it may not know, or it would hide them', () => {
  for (const x of ['.fit,.gpx,.tcx,.zip,.zwo,.erg,.mrc', '.gpx,.fit,.tcx,application/gpx+xml', '.csv,.ofx,.qfx,.qif,.txt,text/csv', 'text/calendar, .ics']) { assert.equal(askedFor(x, true), undefined, x); assert.equal(askedFor(x, false), x); }
  for (const x of ['image/*', 'image/*,video/*', 'image/png,image/jpeg', undefined]) { assert.equal(askedFor(x, true), x); assert.equal(askedFor(x, false), x); }
});
