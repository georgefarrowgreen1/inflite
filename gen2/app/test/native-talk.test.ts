// The made-up pages of a talk with Ask (native-talk-made.ts), which the app's own tests and pictures are drawn from: that they're as the owner approved them, that each is a page the app could be given, and that there's always a way to say more.
// `node --test` with WRITE=1 writes them (ios/Fixtures/papers/paper-talk-*.json).
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isNative, type Act, type Paper } from '../src/native/paper.ts'; import type { MindParts } from '../src/native/parts-mind.ts'; import { TALK } from './native-talk-made.ts'; import { isPaper } from './native-good.ts';

const PAPERS = new URL('../../ios/Fixtures/papers/', import.meta.url), mind = (p: Paper) => p.parts[0] as Extract<Paper['parts'][number], { k: 'mind' }>, of = (n: number) => mind(TALK[n]!), all = Object.entries(TALK), slot = (m: MindParts) => { const s = m.pill.slot; return !s ? '' : s.s === 'gold' ? s.label : s.s === 'quiet' ? s.items.map((x: Act) => x.label).join(', ') : s.words; };

test('they’re what this says, and a page the app could be given', () => {
  for (const [n, paper] of all) { isPaper(paper); assert.ok(isNative(paper.at)); const text = `${JSON.stringify(paper, null, 1)}\n`, at = new URL(`paper-talk-${n}.json`, PAPERS); assert.doesNotMatch(text, /[—'!]|undefined|NaN/, n); if (process.env.WRITE) writeFileSync(at, text); assert.equal(readFileSync(at, 'utf8'), text, `talk-${n}: run this with WRITE=1`); }
  assert.deepEqual(readdirSync(PAPERS).filter((f) => f.startsWith('paper-talk-')).sort(), all.map(([n]) => `paper-talk-${n}.json`).sort(), 'one’s there that nothing makes');
});
test('there’s a line on every one, one row over it at the most, and never more than one gold thing', () => {
  for (const [n, paper] of all) {
    const m = mind(paper), { line, slot: s, field, keep, next } = m.pill; assert.ok(line?.words.trim(), `${n} has nowhere to say more`); assert.equal(field, 'say', n); assert.ok(paper.up, `${n} has no way back`); for (const x of line!.less ?? []) assert.ok(x.length < line!.words.length, `${n}: ${x}`);
    assert.ok(s, n); if (s!.s === 'quiet') { assert.ok(s!.items.length === 1 || s!.items.length === 2, n); assert.equal(keep, undefined, `${n}: gold beside quiet`); assert.ok(s!.items.every((x) => x.kind !== 'go')); } if (s!.s === 'gold') { assert.notEqual(s!.label, 'Keep it'); if (!s!.going) assert.deepEqual(keep, { id: s!.id, label: s!.label }, 'an older app’s asked the same thing'); } assert.ok((next?.length ?? 0) <= 2, n);
    if (m.said) { const at = m.said.rows.filter((r) => r.on); assert.equal(at.length, 1, `${n}: which are they at?`); assert.ok(m.said.rows.length > 1); assert.equal(m.said.fresh.label, 'Start something new'); assert.equal(new Set(m.said.rows.map((r) => r.id)).size, m.said.rows.length); }
    // (a tick is only ever for what's been done)
    if (m.said?.rows.some((r) => r.on && r.mark === 'kept')) assert.equal(m.state, 'done', n);
  }
});
test('they’re as the owner approved them, word for word', () => {
  const key = (n: number) => { const m = of(n); return [m.asked, m.title, m.says, slot(m), m.pill.line!.words, TALK[n]!.up!.label, m.said?.title]; }, rows = (n: number) => of(n).blocks.flatMap((b) => b.b === 'rows' ? b.items.map((r) => [r.time, r.title, r.detail]) : []), SAT = 'Say more about Saturday', drive = ['11:10', 'Leave for the station', '20 minutes by car'], ada = ['11:32', 'Ada arrives', 'From Leeds'];
  assert.deepEqual(key(1), ['Can I still get my long ride in?', 'Yes, if you’re out by 7:20', 'You’d meet Ada’s train, and miss the rain.', 'Put the ride in my week', SAT, 'Week', undefined]); assert.deepEqual(rows(1), [['7:20', 'Long ride', '80 km in 3 hours, home by 10:20'], drive, ada]); for (const n of [2, 3]) assert.deepEqual(TALK[n], TALK[1]);
  assert.deepEqual(key(4), ['That’s early. A shorter one?', 'Eight works', '62 km instead of 80.', 'Put it in at eight', SAT, 'Week', 'Saturday']); assert.deepEqual(rows(4), [['8:00', 'Long ride', '62 km in 2 h 20, home by 10:20'], drive, ada]); assert.deepEqual(key(5), ['Put it in at eight', 'It’s in your week', 'Saturday, eight until 10:20.', 'Put it back, Write to Ada', SAT, 'Week', 'Saturday']); assert.deepEqual(rows(5), rows(4)); assert.equal(of(5).state, 'done');
  assert.deepEqual(key(6), ['Write to Ada', 'A note to Ada', undefined, 'Send to Ada', 'Say more about the note', 'Week', 'Saturday']); assert.deepEqual(of(6).said!.rows.map((r) => [r.asked, r.title, r.mark, r.on]), [['Can I still get my long ride in?', 'Yes, if you’re out by 7:20', undefined, undefined], ['That’s early. A shorter one?', 'Eight works', 'kept', undefined], ['Write to Ada', 'I’ll be there for the 11:32', 'unsent', true]]);
  assert.deepEqual(key(7), ['And keep Friday free', 'Friday’s yours again', '23 hours in all, none on Friday.', 'Do these, and email Ben', 'Say more about the week', 'Week', 'The week']); assert.deepEqual(rows(7), [['Mon', 'Say yes to Ben Nolan', '“Monday’s fine, thank you”'], ['Wed', 'Tax papers', '2 hours, moved from Friday'], ['Thu', 'Water bill reminder', '£37, due Friday'], ['Sun', 'Long ride', '3 hours, dry all day']]);
  assert.deepEqual(key(8), ['Got a cold. What about Thursday’s hills?', 'Rest, or go gently', 'The hills can wait until you’re better.', 'Rest on Thursday, Make it easy', 'Say more about Thursday', 'Fitness', undefined]); assert.deepEqual(key(9), ['What’s the door code for Jo’s cottage?', 'I can’t find it', 'I looked in Mail, your notes and your diary.', 'Ask Jo, I’ve got a photo', 'Or say what you remember', 'Mail', undefined]);
  assert.deepEqual([10, 11, 12, 13].map((n) => [slot(of(n)), of(n).pill.line!.words]), [['Sending to Ben', 'Say more about the week'], ['Keeping', SAT], ['Carry on with Saturday', 'Ask anything'], ['Looking at Saturday', SAT]]);
  // (what's said is what changes while it looks: the page it was said on stays where it is)
  assert.equal(of(13).asked, of(4).asked); for (const k of ['title', 'says', 'picture', 'blocks'] as const) assert.deepEqual(of(13)[k], of(1)[k], k);
});
