// What's shown of how they are (../src/native/mind-paper.ts, ../src/native/mind-line.ts): one line while it's so, two buttons that are equal, one question, and not a word of it where somebody else might read it. Nobody in it is real.
// `node --test` with WRITE=1 writes the made-up ones the app's own tests draw (ios/Fixtures/papers/paper-how-*.json).
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
import { LIMITS, NOW, howLine, mindPaper, offerPart, offeredOf, type Page } from '../src/native/mind-paper.ts'; import type { MindParts } from '../src/native/parts-mind.ts'; import { goldOf } from '../src/native/mind-gold.ts'; import type { Block } from '../src/native/parts-mind.ts'; import { careBlock } from '../src/screens/ask/mind/coach-care.ts'; import type { Minded } from '../src/screens/ask/mind/types.ts';
import { howSaid, restSaid } from '../src/screens/ask/next/how-words.ts'; import { HOW } from '../src/screens/ask/next/on.ts';
import { HOWS, ILL, MON, QUOTE, REST, THU, asSeen, away, hills, ill, knee, line, offer, rested, zone } from './native-how-made.ts'; import { change, minded, reply } from './native-mind-made.ts'; import { isMind, isPaper } from './native-good.ts';

type Seen = Page & { m: MindParts };
const drawn = (...a: Parameters<typeof asSeen>): Seen => { const x = mindPaper(asSeen(...a)); isPaper({ at: '/ask', ...x.paper }); return { ...x, m: x.paper.parts[0] as MindParts }; }, quiet = (...labels: string[]) => ({ s: 'quiet', items: labels.map((label, i) => ({ id: `next:${i}`, label })) }), NOTWELL = { says: 'Not well, since today', heard: 'How you are: not well, since today' };
const todayOf = (name: string): string => name === 'open' ? THU : MON;

test('each page of it, by the letter', () => {
  const WANT: Record<string, { title: string; how?: object; slot: object; foot: string; says?: string }> = {
    ill: { title: 'Rest, or go gently', says: '“Hill reps” can wait until you’re better.', how: NOTWELL, slot: quiet('Rest on Thursday', 'Make it easy'), foot: 'Say more about Thursday' },
    hurt: { title: 'Rest, or go gently', says: '“Hill reps” can wait until it’s better.', how: { says: 'Hurt knee, since today', heard: 'How you are: hurt knee, since today' }, slot: quiet('Rest on Thursday', 'Make it easy'), foot: 'Say more about Thursday' },
    worse: { title: 'Rest for now', how: NOTWELL, slot: quiet('Rest on Thursday'), foot: 'Or say how you are' },
    ask: { title: 'Still got a cold?', says: 'This is the easy one, unless you’re fine.', slot: quiet('Yes', 'I’m fine'), foot: 'Or say how you are' },
    easy: { title: 'An easy hour on Thursday', says: 'In place of “Hill reps”.', how: NOTWELL, slot: { s: 'gold', id: 'keep', label: 'Make Thursday easy' }, foot: 'Say more about Thursday' },
    rest: { title: 'Rest on Thursday', says: '“Hill reps” comes out of your plan.', how: NOTWELL, slot: { s: 'gold', id: 'keep', label: 'Rest on Thursday' }, foot: 'Say more about Thursday' },
    better: { title: 'Glad you’re better', slot: { s: 'gold', id: 'keep', label: 'Tell Fitness I’m better' }, foot: 'Say more about today' },
    open: { title: 'Still got a cold?', says: 'You said so on Monday.', slot: quiet('Yes', 'I’m fine'), foot: 'Or say how you are' },
  };
  assert.deepEqual(Object.keys(HOWS), Object.keys(WANT));
  for (const [name, w] of Object.entries(WANT)) {
    const { paper, m } = drawn(HOWS[name], { today: todayOf(name) }); assert.equal(m.title, w.title, name); if (w.says) assert.equal(m.says, w.says, name); assert.deepEqual(m.how, w.how, name); assert.deepEqual(m.pill.slot, w.slot, name); assert.equal(m.pill.line!.words, w.foot, name);
    const text = JSON.stringify(paper); assert.ok(!text.includes(QUOTE), `${name}: says back what they said`); assert.doesNotMatch(text, /[—'!]|undefined|NaN/, name);
    const at = new URL(`../../ios/Fixtures/papers/paper-how-${name}.json`, import.meta.url), json = `${JSON.stringify({ at: '/ask', ...paper }, null, 1)}\n`; if (process.env.WRITE) writeFileSync(at, json); assert.equal(readFileSync(at, 'utf8'), json, `how-${name}: run this with WRITE=1`);
  }
});
test('the two ways are equal: neither’s gold, both can be read, and each says what it does', () => {
  for (const name of ['ill', 'hurt', 'ask', 'open']) { const { m, does } = drawn(HOWS[name], { today: todayOf(name) }), slot = m.pill.slot!; assert.ok(slot.s === 'quiet' && slot.items.length === 2 && !m.pill.keep, name); assert.ok(slot.items.every((a) => [...a.label].length <= LIMITS.label), name); assert.deepEqual(slot.items.map((a) => does[a.id]), HOWS[name]!.reply!.next.slice(0, 2).map((say) => ({ say })), name); }
  // (a day that's named in full is said in full, and still fits beside the other)
  for (const day of ['2027-01-11', '2027-01-12', THU, '2027-01-23', '2027-09-22']) { const says = restSaid({ day }, MON), m = { ...HOWS.ill!, day, how: { ...HOWS.ill!.how, rest: { ...hills, day } }, reply: reply({ title: 'Rest, or go gently', next: [says, 'Make it easy'] }) }, x = drawn(m), slot = x.m.pill.slot!; assert.ok(slot.s === 'quiet' && slot.items.length === 2 && slot.items.every((a) => [...a.label].length <= LIMITS.label), `${says}: ${JSON.stringify(slot)}`); assert.deepEqual(x.does['next:0'], { say: says }); assert.match(slot.items[0]!.label, /^Rest (today|tomorrow|on (Thursday|Sat 23 January|Wed 22 September))$/); }
});
test('an earlier one’s buttons aren’t there: they’d answer something that’s gone by', () => {
  const later = minded({ id: 'z', asked: 'Is it wet on Sunday?', on: '/weather', at: HOWS.ill!.at + 1000, reply: reply({ title: 'Dry until one', next: ['What about Monday?'] }) });
  for (const name of ['ill', 'ask']) { for (const [more, back] of [[[HOWS[name]!, later], undefined], [[HOWS[name]!, HOWS.easy!], 'was:z']] as const) { const all = back ? more.map((m, i) => i ? { ...m, id: 'z', at: later.at } : m) : more, { m, does } = drawn(HOWS[name], { more: all }); assert.deepEqual(m.pill.slot?.s === 'quiet' ? m.pill.slot.items.map((a) => a.id) : [], back ? [back] : [], name); assert.ok(!(m.pill.next ?? []).some((a) => a.id.startsWith('next:')), name); assert.ok(!Object.values(does).some((x) => typeof x === 'object' && 'say' in x && (x.say === 'Yes' || x.say === 'I’m fine')), name); } }
});
test('one that has to wait says so, and only “I’m fine” is there to press: gone back to later, not even that', () => {
  const m = minded({ id: 'h', asked: 'Put me in the club run', day: THU, how: { ...line(ill), wants: 'Put me in the club run' }, reply: reply({ title: 'That can wait until you’re better', says: 'Nothing’s been added or changed.', next: ['I’m fine'] }) }); const x = drawn(m); assert.deepEqual(x.m.pill.slot, quiet('I’m fine')); assert.deepEqual(x.m.how, NOTWELL); assert.ok(!x.m.pill.keep);
  assert.equal(drawn(m, { more: [m, minded({ id: 'z', at: m.at + 1000, reply: reply({}) })] }).m.pill.slot, undefined);
});
test('as short as it’s worth: it’s still about that day, and not about how they are', () => { const { m } = drawn({ ...HOWS.easy!, change: undefined, how: { ...line(ill), rest: hills }, reply: reply({ title: 'That’s as short as it’s worth', says: 'Rest instead?', next: [REST] }) }); assert.deepEqual(m.pill.slot, quiet('Rest on Thursday')); assert.equal(m.pill.line!.words, 'Say more about Thursday'); });
test('the easy one that a question has put by isn’t there to be kept', () => { const { m, does } = drawn(HOWS.ask); assert.ok(!m.pill.keep && !Object.values(does).includes('keep' as never)); assert.ok(!drawn(HOWS.ask, { line: false }).m.pill.keep); });
test('the line’s only there while it’s so: once it’s cleared it’s gone from every page', () => {
  for (const name of ['ill', 'hurt', 'worse', 'easy', 'rest']) { assert.ok(drawn(HOWS[name]).m.how, name); assert.equal(drawn(HOWS[name], { still: false }).m.how, undefined, name); assert.ok(!drawn(HOWS[name], { still: false, line: false }).m.blocks.some((b) => b.id.endsWith('how')), name); }
  assert.deepEqual(drawn(rested()).m.how, NOTWELL); assert.equal(drawn(rested(), { still: false }).m.how, undefined);
});
test('it’s never beside who to ring, a question, or anything that goes to somebody', () => {
  const on = line(ill), care = minded({ how: on, reply: reply({ title: 'Get help with this now', blocks: [careBlock('Ring 999.')].flat() as Block[] }) }), note: Block = { id: 'draft~1', b: 'draft', to: 'Ada', text: 'Lunch is on me.', via: 'chat' };
  const write = minded({ asked: 'Write to Ada', how: on, change: change({ steps: [], acts: [{ id: 'act~1', say: 'Send it', go: async () => ({}) } as never], blocks: [note], keep: 'Send it' }), reply: reply({ title: 'A note to Ada', blocks: [note] }) }), only = minded({ how: on, reply: reply({ title: 'A note to Ada', blocks: [note] }) }), rsvp = minded({ how: on, change: change({ steps: [{ id: 's', do: 'rsvp', say: 'Say yes to Ben.', target: 'itm_1', going: 'yes' } as never] }) , reply: reply({}) });
  for (const [name, m] of Object.entries({ care, write, only, rsvp, ask: { ...HOWS.ask!, how: { ...HOWS.ask!.how, ...on } }, none: minded({ how: on, state: 'look' }), before: minded({ reply: reply({}) }) } as Record<string, Minded>)) assert.equal(howLine(m, true), undefined, name);
  for (const m of [care, write]) { const { paper } = drawn(m); assert.ok(!JSON.stringify(paper).includes('Not well'), m.reply!.title); assert.ok(!JSON.stringify(mindPaper(asSeen(m, { line: false })).paper).includes('Not well')); }
});
test('an app from before the line has it as words, and the two ways as its own', () => {
  const { m } = drawn(HOWS.ill, { line: false }); assert.equal(m.how, undefined); assert.equal(m.blocks[0]!.b === 'words' && m.blocks[0]!.text, NOTWELL.says); assert.ok(m.blocks[0]!.b === 'words' && m.blocks[0]!.quiet); const text = JSON.stringify(m); assert.ok(text.includes('Rest on Thursday') && text.includes('Make it easy'));
  for (const name of ['ask', 'open']) { const x = drawn(HOWS[name], { line: false, today: todayOf(name) }), all = JSON.stringify(x.paper); assert.ok(all.includes('I’m fine') && !all.includes('Not well'), name); assert.ok(!JSON.stringify(x.paper.acts).includes('I’m fine'), `${name}: an answer kept in the corner`); }
});
test('how it’s said, by what it is and how long ago', () => {
  for (const [is, today, says] of [[ill, '2027-01-12', 'Not well, since yesterday'], [ill, THU, 'Not well, since Monday'], [knee, '2027-02-11', 'Hurt knee, since 11 January'], [{ ...knee, part: undefined }, MON, 'Hurt, since today'], [{ ...ill, is: 'worn out' as const }, MON, 'Worn out, since today'], [{ ...ill, is: 'expecting' as const }, THU, 'Expecting']] as const) { const said = howSaid(is as typeof ill, today)!; assert.deepEqual(howLine({ ...HOWS.easy!, how: { line: said } }, true), { says, heard: `How you are: ${says[0]!.toLowerCase()}${says.slice(1)}` }); assert.ok([...says].length <= LIMITS.how); }
  // (something that isn't InFlite's own words isn't put there at all)
  for (const l of [{ says: 'x'.repeat(41), heard: 'How you are: x' }, { says: 'Not well', heard: 'Not well' }, { says: ' ', heard: 'How you are: ' }]) assert.equal(howLine({ ...HOWS.easy!, how: { line: l } }, true), undefined);
});
test('Today asks how they are now, and says nothing of why', () => {
  const part = offer(), text = JSON.stringify(part); isPaper({ at: '/', title: 'Today', look: 'plain', parts: [part] }); assert.equal(NOW, 'How are you now?'); assert.ok(text.includes(NOW) && text.includes('Not now')); assert.doesNotMatch(text, /cold|ill\b|well|hurt|Monday|worn|sore/i);
  assert.equal(offeredOf([HOWS.open!], [], THU, zone)?.id, 'h'); assert.equal(offeredOf([HOWS.open!], ['h'], THU, zone), undefined); assert.equal(offerPart(minded({ first: true, reply: reply({ title: 'Rain at six' }) })).k, 'list');
});
test('while it’s being changed, what’s there says how they are still', () => { const next = minded({ id: 'n', asked: 'Even shorter', of: 'h', at: HOWS.easy!.at + 1000, state: 'look', busy: 'Looking at Thursday' }); const { m } = drawn(next, { more: [HOWS.easy!] }); assert.equal(m.state, 'look'); assert.equal(m.title, 'An easy hour on Thursday'); assert.deepEqual(m.how, NOTWELL); isMind(m); });
test('gold says that it’s a rest, and never only that something’s taken out', () => { assert.equal(goldOf(away, REST, { today: MON, zone }), 'Rest on Thursday'); assert.equal(goldOf({ ...away, keep: 'Take it out' }, undefined, { today: MON, zone }), 'Take it out'); assert.equal(goldOf(HOWS.easy!.change!, 'Yes', { today: MON, zone }), 'Make Thursday easy'); });
test('with 1c off, none of it’s shown', () => {
  HOW.on = false; try { for (const name of ['ill', 'easy', 'rest', 'worse']) for (const has of [true, false]) { const text = JSON.stringify(mindPaper(asSeen(HOWS[name], { line: has })).paper); assert.ok(!text.includes('Not well, since') && !text.includes('how you are'), name); } } finally { HOW.on = true; } assert.ok(ILL);
});
