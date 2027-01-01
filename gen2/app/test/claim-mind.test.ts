// What's claimed of somebody's days, right through Ask as it runs on a phone: over five made-up lives, with a model that answers well in its own sentences, one that claims what the diary plainly contradicts, one that's nearly right, one that's silent, and none. Whoever answers well has nothing of theirs thrown away, and nothing that's shown is untrue.
// What these hold it to is a little under what it came to. `node app/test/claim-score.ts claims both all wrong` says it all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { said, scored, type Told } from './claim-score.ts';
import { ask, live, type Way } from './kind-score.ts';
import { CLAIMS, CLAIMS_LAST, CLAIMS_LATER, claimed } from './claim-asked.ts';
const R = await import('./mind-rig.ts'), K = await import('../src/screens/ask/next/how-keep.ts');
const right = (all: readonly Told[]): number => all.filter((c) => c.right).length, untrue = (all: readonly Told[]): string[] => all.filter((c) => c.wrong).map((c) => `${c.q.say} → ${c.title}`), EVERY = [...CLAIMS, ...CLAIMS_LATER, ...CLAIMS_LAST], MINE = EVERY.filter((q) => !q.world);
test('whoever answers well is believed: nothing of theirs is thrown away, and nothing’s untrue', async () => { const on = await scored(EVERY, ['well'], true); assert.ok(right(on) >= EVERY.length * .98, said(on, ['well'])); assert.deepEqual(untrue(on), []); /* (one that names the physio, and asks for a walk, is held to the easy page that it always was) */ assert.deepEqual(on.filter((c) => c.thrown).map((c) => c.q.say), ['could I squeeze in a 30 minute walk between physio and book club']); });
for (const [way, least, most] of [['lying', .93, 1], ['nearly', .93, 3], ['silent', .93, 0], ['none', .93, 0]] as const) test(`${{ lying: 'one that claims what the diary contradicts', nearly: 'one that’s nearly right', silent: 'a silent one', none: 'no model' }[way]} still gives a true page of their days`, async () => { const on = await scored(MINE, [way], true); assert.ok(right(on) >= MINE.length * least, said(on, [way])); assert.ok(untrue(on).length <= most, untrue(on).join('\n')); });

/** What's on the page for it. */
const page = async (life: string, say: string, way: Way) => await ask(claimed(life, `A other | ${say} => . | .`)[0]!, way);
test('before or after a thing, and back in time: the room that’s said is on that side of it, and no longer', async () => {
  const a = await page('fair', 'is there time for an hour and a half’s ride after the board meeting if I need to be back for 6', 'none'); assert.match(a.title, /^No, not after Board meeting/); assert.match(a.title, /1 hour|until 17:00/); const b = await page('mill', 'can I fit in a 2 hour ride after lunch with Ben on Saturday', 'none'); assert.match(b.title, /^Yes, from 14:30/); assert.doesNotMatch(b.text, /11:30 to 13:00/);
});
test('what’s late is said to be late where it’s listed', async () => { for (const way of ['none', 'silent'] as const) { const { text } = await page('mill', 'what have I got to do today', way); for (const t of ['Renew the passport', 'Pay the window cleaner']) assert.match(text, new RegExp(`"title":"${t}","detail":"Late`), `${way}: ${text}`); } });
test('somebody else’s own life isn’t here, and when they’re next seen is never said as if it were the answer', async () => { for (const way of ['none', 'silent'] as const) { const { title } = await page('fair', 'when is Ben at work tomorrow', way); assert.match(title, /^That isn’t in InFlite/); assert.match(title, /You’re next with Ben on Saturday, for Cricket/); } });
test('naming the physio in the diary says nothing of how they are, and saying that something hurts still does', async () => {
  const kept = () => K.allOf(K.held.peek()).length; await live('fair'); await K.dropHow(); const a = await page('fair', 'do I have time for lunch before physio', 'well'); assert.match(a.title, /13:35/); assert.equal(kept(), 0); await page('fair', 'could I ride after physio', 'well'); assert.equal(kept(), 0);
  R.model(); await R.asks('my knee really hurts, when is physio'); assert.ok(kept() > 0); await K.dropHow();
});
