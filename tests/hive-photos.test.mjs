import test from 'node:test';
import assert from 'node:assert/strict';
import { writtenDates, localActionRequest } from '../today/public/hive/roof/local-actions.js';
import { packs, photos, projector, fullSize, photoText, photoSampling, photoPrompt, maxPhoto, isVision, usesWasm } from '../today/public/hive/roof/local-model.js';

const now = new Date('2026-12-21T10:00:00'); // a Monday
const when = text => { const r = localActionRequest(text, null, now); return r && [r.title, r.day, r.dueAt && new Date(r.dueAt).toISOString().slice(0, 16)]; };
const local = (y, m, d, h, min) => new Date(y, m - 1, d, h, min).toISOString().slice(0, 16);

test('Hive 9.3 reads a written date as that date, not as today', () => {
  // Before 9.3 "on 9 January at 7:30pm" was booked for today at 19:30, with the date left in the title.
  assert.deepEqual(when('add event Winter social on 9 January at 7:30pm'), ['Winter social', '9 january 2027', local(2027, 1, 9, 19, 30)]);
  assert.deepEqual(when('add event Winter social on Friday 9 January at 7:30pm'), ['Winter social', '9 january 2027', local(2027, 1, 9, 19, 30)], 'the date decides');
  assert.deepEqual(when('add event Dentist on March 3rd 2027 at 10am'), ['Dentist', '3 march 2027', local(2027, 3, 3, 10, 0)]);
  assert.deepEqual(when('add event Dinner on 2027-01-09 at 19:30'), ['Dinner', '9 january 2027', local(2027, 1, 9, 19, 30)]);
  assert.deepEqual(when('add event Dinner on 9/1 at 19:30'), ['Dinner', '9 january 2027', local(2027, 1, 9, 19, 30)], 'day first');
  assert.deepEqual(when('add event Party on 25 december at 8pm'), ['Party', '25 december 2026', local(2026, 12, 25, 20, 0)], 'later this year');
  assert.deepEqual(when('remind me to pay the deposit on 2 Dec'), ['pay the deposit', '2 december 2027', undefined], 'a date already past is next year');
  assert.deepEqual(when('add event Lunch on 22nd of Dec'), ['Lunch', '22 december 2026', undefined]);
  assert.equal(when('remind me to renew on 31 February')[1], undefined, 'not a date');
  assert.deepEqual(when('remind me to call mum tomorrow at 6pm'), ['call mum', 'tomorrow', local(2026, 12, 22, 18, 0)], 'days still work');
  assert.equal(writtenDates('the score was 9/1', now), 'the score was 9/1', 'a slash needs "on"');
  assert.equal(writtenDates('May I come', now), 'May I come', 'a month name alone is not a date');
  assert.equal(writtenDates('on 2 Jan and on 9 January', now), 'on 2 january 2027 and on 9 january 2027', 'every date');
});

test('Hive 9.3 Photos is one pinned pack with its projector', () => {
  assert.equal(packs.photos, photos);
  assert.equal(photos.projector, projector);
  assert.equal(packs['photos-projector'], projector);
  assert.ok(isVision(photos) && usesWasm(photos));
  assert.equal(fullSize(photos), 332128736);
  assert.equal(fullSize(packs.writing), packs.writing.bytes);
  for (const file of [photos, projector]) {
    assert.match(file.url, /^https:\/\/huggingface\.co\/LiquidAI\/LFM2\.5-VL-450M-GGUF\/resolve\/[0-9a-f]{40}\//, 'pinned to a revision');
    assert.match(file.sha256, /^[0-9a-f]{64}$/);
  }
  assert.ok(maxPhoto <= 4 * 1024 * 1024);
  assert.equal(photoSampling.temperature, 0);
  assert.ok(photoSampling.dry_multiplier > 0, 'measured: dot leaders repeat without it');
  assert.match(photoPrompt, /exactly as written/);
});

test('Hive 9.3 tidies the text read from a photo', () => {
  assert.equal(photoText('THE CAFE\n\nFlat white ...................... 3.40\nCroissant ....... 2.80\n\n\n\nTOTAL £6.20', 'stop'), 'THE CAFE\n\nFlat white … 3.40\nCroissant … 2.80\n\nTOTAL £6.20');
  assert.equal(photoText('Line one\nLine two\nLine thr', 'length'), 'Line one\nLine two', 'a cut-off answer ends at its last whole line');
  assert.equal(photoText('No text.', 'stop'), '');
  assert.equal(photoText('  spaced   out  ', 'stop'), 'spaced out');
  assert.equal(photoText(null, 'stop'), '');
  assert.equal(photoText('x'.repeat(5000), 'stop').length, 4000);
});
