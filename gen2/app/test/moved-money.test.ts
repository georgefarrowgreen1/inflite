// The words for investments moving here, and the question that's theirs to answer.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { MONEY, buysAsked, keptFor, leavesSaid } from '../src/parts/moved-money.ts';

const part = { id: 'gen1-markets', state: 'moved' as const, needs: 'answer' as const, held: 0, note: 'Rolls-Royce: 1,130.5 in the older InFlite, and the buys you wrote here come to 160.' };
test('two numbers that can’t both be right are asked about by what they are', () => {
  const a = buysAsked(part)!; assert.deepEqual([a.note, a.keep, a.remove, a.said.remove], [part.note, 'Use my buys', 'Keep 1,130.5', 'Kept 1,130.5']); assert.match(a.under, /^Nothing else waits for this\. If you keep 1,130\.5, /);
  assert.equal(buysAsked({ ...part, held: 3, note: 'The older InFlite says 3 investments have gone. They’ve been kept here.' }), null, 'what has gone there is asked as it is of anything'); assert.equal(buysAsked({ ...part, needs: undefined }), null); assert.equal(buysAsked({ ...part, id: 'gen1-notes' }), null); assert.equal(buysAsked({ ...part, note: undefined }), null);
});
test('what’s kept while they’re away is told, with nothing to put right; and going back says what it leaves', () => {
  assert.ok(keptFor('2 buys you wrote here are kept, and go back if you move again.')); assert.ok(keptFor('What you changed here is kept, and goes back if you move again.')); assert.equal(keptFor('Paused. Carry on with Investments first.'), false); assert.equal(keptFor(undefined), false);
  const note = '4 buys were added here. They won’t be in the older InFlite, and are kept for if you move again.'; assert.deepEqual(leavesSaid({ ...part, needs: undefined, note }), [note]); assert.deepEqual(leavesSaid(part), [], 'a question isn’t what it leaves'); assert.deepEqual(leavesSaid({ ...part, needs: undefined, note: undefined }), []); assert.deepEqual(leavesSaid({ ...part, needs: undefined, state: 'moving', note }), []);
});
test('its words are plain, and each says one thing', () => { for (const s of [MONEY.title, MONEY.here, ...MONEY.says, ...MONEY.happens, ...MONEY.stays, ...MONEY.kept, ...MONEY.back]) { assert.ok(s.length < 180, s); assert.doesNotMatch(s, /[—!]| utili[sz]e| sync/i); } });
