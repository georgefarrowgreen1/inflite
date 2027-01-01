// The right kind of answer, right through Ask as it runs on a phone: over four made-up lives, with a model that writes a whole answer of its own, one that's silent, one that talks nonsense and none. With the facts on, whoever answers well is never worse off for them, and everybody else is a great deal better off.
// What these hold it to is a little under what it came to. `node app/test/kind-score.ts first both all lost` says it all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score, told, type Came, type Way } from './kind-score.ts';
import { APART, FIRST, LATER, type Q } from './kind-asked.ts';
const right = (all: readonly Came[]): number => all.filter((c) => c.right).length, untrue = (all: readonly Came[]): string[] => all.filter((c) => c.wrong).map((c) => `${c.q.say} → ${c.title}`), some = async (q: readonly Q[], way: Way, on: boolean) => await score(q, [way], on);
for (const [name, all] of [['first', FIRST], ['apart', APART], ['later', LATER]] as const) test(`${name}: a model that answers well is at least as good with the facts as without them, and nothing that’s shown is untrue`, async () => {
  const off = await some(all, 'well', false), on = await some(all, 'well', true); assert.ok(right(on) >= right(off), `${told(off, ['well'])}\n${told(on, ['well'])}`); assert.ok(right(on) >= all.length * .97, told(on, ['well'])); assert.deepEqual(untrue(on), []);
});
for (const [name, all, least] of [['first', FIRST, { silent: .9, lying: .85, none: .9 }], ['later', LATER, { silent: .85, lying: .8, none: .85 }]] as const) for (const way of ['silent', 'lying', 'none'] as const) test(`${name}: ${way === 'none' ? 'no model' : `a ${way} one`} is still told what was found`, async () => { const on = await some(all, way, true); assert.ok(right(on) >= all.length * least[way], told(on, [way])); assert.ok(untrue(on).length <= 3, untrue(on).join('\n')); });
