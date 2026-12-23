// Mail's own parts, with no browser: whose photo is by a letter, and when a row that's taken sideways does something.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { every, h, heard, text, ui } from './draw.ts';

const head = (x: object) => text(h(ui.LetterHead as never, { id: 'per_1', name: 'Tom Reyes', time: '14:20', dateTime: '2026-12-21T14:20:00Z', ...x }));
test('a letter has its writer’s photo when there is one, and their initial when there isn’t', () => {
  assert.deepEqual(every(head({ src: '/v2/photos/acc_t?v=1' }), /<img src="([^"]*)"/), ['/v2/photos/acc_t?v=1']); assert.equal(every(head({}), /<img/).length, 0); assert.match(head({}), /class="i-av"[^>]*>T/); assert.equal(heard(head({ src: '/x' })).includes('Tom Reyes'), true);
});
test('a row goes sideways only when a finger does, and only does something once it’s gone far enough', () => {
  assert.deepEqual([[4, 3], [30, 8], [-30, 8], [14, 13], [5, 40], [30, 90]].map(([x, y]) => ui.wayOf(x!, y!)), [null, 'along', 'along', 'down', 'down', 'down']);
  assert.deepEqual([[79, 200], [80, 200], [-80, 200], [120, 390], [130, 390], [-131, 390]].map(([by, w]) => ui.farEnough(by!, w!)), [false, true, true, false, true, true]);
});
test('a row at rest shows nothing of what taking it sideways would do, and hears only what’s in it', () => {
  const drawn = text(h(ui.Swipe, { right: { glyph: 'archive', label: 'Archive', onDo() {} } }, h(ui.Row, { title: 'Dinner' }))); assert.equal(heard(drawn), 'Dinner'); assert.doesNotMatch(drawn, /data-going|--by/);
});
