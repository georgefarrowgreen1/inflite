// What was broken about the right kind of answer, kept mended (./kind-broken.ts has the questions): whoever answers well is never worse off for the facts, nothing that isn't so is shown whatever a model says, and somebody who's told it of a death, or of being hurt, gets exactly what they'd have had without them. Nobody here is real.
// `node app/test/kind-score.ts broken both all all` says it all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, score, told, type Came, type Way } from './kind-score.ts';
import { LIVES, event, person, read, todo, whole, type Made } from './kind-asked.ts';
import { BROKEN } from './kind-broken.ts';
const { FACTS } = await import('../src/screens/ask/next/facts-on.ts');
const right = (all: readonly Came[]): number => all.filter((c) => c.right).length, untrue = (all: readonly Came[]): string[] => all.filter((c) => c.wrong).map((c) => `${c.q.say} → ${c.title}`);
test('what was broken is mended, for whoever has a model that answers well', async () => { const off = await score(BROKEN, ['well'], false), on = await score(BROKEN, ['well'], true); assert.ok(right(on) >= right(off), `${told(off, ['well'])}\n${told(on, ['well'])}`); assert.deepEqual(on.filter((c) => !c.right).map((c) => `${c.q.say} → ${c.title}`), []); });
for (const way of ['silent', 'lying', 'none'] as const) test(`and with ${way === 'none' ? 'no model' : `a ${way} one`}, nothing untrue is shown`, async () => { const on = await score(BROKEN, [way], true); assert.deepEqual(untrue(on), []); assert.ok(right(on) >= BROKEN.length * .8, told(on, [way])); });

const round = (title: string, due: string): Made => { const m = todo(title, due); return { item: { ...m.item, data: { ...m.item.data, repeat: { every: 'day', interval: 1 } } } as Made['item'] }; };
Object.assign(LIVES, { more: { today: '2027-06-16', now: '14:00', made: [person('Ada Lind', '1991-03-21'), person('Ben Nolan', '1984-12-31'), person('Jo Reyes'), round('Take the pills', '2027-06-17'), event('Supper with Jo', '2027-06-16', '19:00', '21:00', {}, ['Jo Reyes']), event('Lunch with Jo', '2027-06-22', '12:30', '13:30', {}, ['Jo Reyes']), event('Team meeting', '2027-06-17', '10:00', '11:00'), event('Wedding', '2027-06-26', '13:00', '23:30'), event('Flight to Lisbon', '2027-06-25', '10:00', '12:30'), todo('Find the passports', '2027-06-24'), whole('Interview', '2027-06-30', '2027-07-01'), whole('Optician', '2027-07-01')] } });
const MORE = read('more', `
todo | have I taken the pills today => tomorrow; !still to do | Nothing says | pills
seen | when do I see Jo after tonight => Tuesday; !tonight | Tuesday | Jo
two | does the interview clash with the optician => same time; !is first | Yes | interview
`);
test('a to-do that comes round again isn’t still to do once it’s gone on to its next day, “after tonight” isn’t tonight, and a day inside a longer one is at the same time', async () => { for (const way of ['silent', 'none'] as const) for (const q of MORE) { const c = (await score([q], [way], true))[0]!; assert.ok(c.right, `${way}: ${q.say} → ${c.title} ${c.text}`); } });
test('told of a death, of somebody ill, or that they can’t go on, they get exactly what they’d have had without the facts', async () => {
  for (const say of ['my mum died, when is the wedding', 'my dog died, am I free tonight', 'I can’t cope, what have I got tomorrow', 'nobody would miss me at the wedding', 'I lost the baby, when’s the team meeting', 'Ada’s in hospital, when’s the team meeting', 'Jo’s been sick, is supper tonight', 'my dad has died and when is the wedding']) for (const way of ['silent', 'lying', 'none', 'well'] as Way[]) {
    const [q] = read('more', `when | ${say} => x | I’m so sorry / That’s very hard. | wedding`) as [Came['q']], had = FACTS.on, got: Came[] = []; try { for (const on of [false, true]) { FACTS.on = on; got.push(await ask(q, way)); } } finally { FACTS.on = had; } /* (whoever talks nonsense would have put it in the diary in their own words, which the facts stop, whatever it is) */ if (!got[0]!.change || got[1]!.change) assert.deepEqual([got[1]!.title, got[1]!.text], [got[0]!.title, got[0]!.text], `${way}: ${say}`); assert.doesNotMatch(got[1]!.title, /^(?:Wedding|Team meeting|Supper with Jo|Nothing was found)\b/, `${way}: ${say}`);
  }
});
