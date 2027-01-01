// The way in to a page made of facts (src/screens/ask/next/way-in.ts): what's in a question is found first, whatever its wording, and what was found is the page where nobody can say which of it was asked. The questions are way-asked.ts's, over five made-up lives. Nobody in them is real.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRST, LAST, LATER, LIVES, type Q } from './way-asked.ts';
import { ask, score, type Came, type Way } from './way-score.ts';
import { event, facts, life, person, said, session, todo, type Life, type Small } from './day-world.ts';
import type { Run } from '../src/screens/ask/mind/types.ts';
import { foundIn, mended, titlesOf, type Here } from '../src/screens/ask/next/way-find.ts';
import { onlyAsked, whichWay } from '../src/screens/ask/next/way-in.ts';
import { momentsOf } from '../src/screens/ask/records.ts';

const W = '2027-01-12', F = '2027-01-15', /** It says something of them before it asks. That may be “I forget” or a great deal worse, and nothing tells which, so none of it's answered from facts (`tellsToo`). */ TOLD = 'i forget, what was on for friday', theirs = (q: Q) => q.is !== 'old' && q.is !== 'does' && q.say !== TOLD, all = [...FIRST, ...LATER, ...LAST];
const of = (...things: Life['things']): Life => ({ things }), jo = person('Jo Reyes', '1989-02-03'), ben = person('Ben Nolan'), vet = () => event('Vet', F, '16:20', '16:50', { location: 'Mill Lane' });
const here = async (l: Life): Promise<Here> => { const { r } = life(l), c = r.clock; return { things: await r.things(), ahead: momentsOf(await r.days(c.today, '2027-03-01')), people: await r.people(), c }; };
const text = (t: Awaited<ReturnType<typeof facts>>): string => JSON.stringify(t?.reply ?? '');

/* ---- all of them ---- */
/** Those that are right, at least, of those about their days, and no more wrong (told to lead with what's next when it's something else that was asked, and nothing was found, it does). Of the rest none's ever answered where it asks for something to be done. */
const LEAST: Record<Way, [right: number, wrong: number]> = { right: [.97, 0], /* (with no word from it, only what's plain from how it's put is answered here. All the rest goes to the larger one, as it may be of the world, or want something done, and only where that comes to nothing is what was found shown: way-mind.test.ts has that, the same as with none) */ silent: [.5, 0], lying: [.85, 3], none: [.95, 0] };
for (const way of ['right', 'silent', 'lying', 'none'] as const) test(`what there is an answer to is answered, whatever the wording: ${way === 'none' ? 'no model' : `a model that’s ${way}`}`, async () => {
  const got = await score(all, [way]), mine = got.filter((c) => theirs(c.q)), n = (is: Came['is'], x = mine) => x.filter((c) => c.is === is), why = (x: Came[]) => x.map((c) => `${c.q.say} → ${c.said}`).join('\n');
  assert.ok(n('right').length >= mine.length * LEAST[way][0], `${n('right').length} of ${mine.length}\n${why(n('away'))}`); assert.ok(n('wrong').length <= LEAST[way][1], why(n('wrong')));
  const told = got.filter((c) => c.q.say === TOLD); assert.deepEqual(told.map((c) => c.is), ['away'], TOLD); const rest = got.filter((c) => !theirs(c.q) && c.q.say !== TOLD); assert.deepEqual(n('wrong', rest).map((c) => c.q.say), [], 'something to be done is never answered as a question of a day'); if (way === 'right') assert.deepEqual(n('found', rest).map((c) => c.q.say), []); assert.ok(n('found', rest).length <= 9, why(n('found', rest)));
  // (one for which it is, and the page's own pick, which is asked for again the other way round where it's a near thing)
  assert.ok(got.every((c) => c.runs <= 3), got.filter((c) => c.runs > 3).map((c) => c.q.say).join('; '));
});

/* ---- what's found ---- */
test('a question’s put right only to words that are here: the calendar’s, a title’s, a name’s', async () => {
  const h = await here(of(event('Choir practice', F, '19:30', '21:00'), event('Parents’ evening', F, '18:00', '19:30'), jo, ben)), m = (s: string) => mended(s, titlesOf(h), h.people);
  for (const [was, is] of [['whats on tomorow', 'what’s on tomorrow'], ['wen is choir practise', 'wen is choir practice'], ['when’s jos birthday', 'when’s Jo’s birthday'], ['am i free on wensday', 'am I free on wednesday'], ['what’s on tmrw', 'what’s on tomorrow'], ['im free', 'I’m free'],
    // (words of their own, which are like one that's here and aren't it)
    ['is the choice mine', 'is the choice mine'], ['a practical question', 'a practical question'], ['who painted the mona lisa', 'who painted the mona lisa']] as const) assert.equal(m(was).replace(/'/g, '’'), is);
});
test('it’s found by any of its name, and by nothing less', async () => {
  const h = await here(of(vet(), event('Lunch with Ben', F, '12:30', '13:30'), event('Lunch with Jo', '2027-01-16', '12:30', '13:30'), todo('Return the library books'), session('Long ride', '2027-01-16', '09:30', 180), jo, ben)), names = (s: string) => foundIn(s, h).things.map((t) => t.title);
  assert.deepEqual(names('when’s the vet'), ['Vet']); assert.deepEqual(names('where’s lunch with Jo'), ['Lunch with Jo']); assert.deepEqual(names('have I done the library books'), ['Return the library books']); assert.deepEqual(names('the vet and my long ride'), ['Vet', 'Long ride']);
  for (const s of ['what do vets earn', 'how long does a ride take', 'did Ben ring', 'what shall I return', 'how is a book made']) assert.deepEqual(names(s), [], s);
  const two = foundIn('when’s lunch', h).things; assert.equal(two.length, 1); assert.deepEqual([two[0]!.title, ...two[0]!.also.map((t) => t.title)].sort(), ['Lunch with Ben', 'Lunch with Jo']);
});
test('two that match as well are both shown, and two that are named are both there', async () => {
  const l = of(event('Lunch with Ben', F, '12:30', '13:30'), event('Lunch with Jo', '2027-01-16', '12:30', '13:30'), vet(), jo, ben), t = await facts('what time is lunch', l); assert.match(text(t), /either of these|There are others/); assert.match(text(t), /Lunch with Ben/); assert.match(text(t), /Lunch with Jo/);
  const both = await facts('is the vet after lunch with ben', l); assert.match(text(both), /Vet/); assert.match(text(both), /Lunch with Ben/); assert.match(text(both), /16:20/); assert.match(text(both), /12:30/);
});
test('what’s sealed is never found, nor named', async () => {
  const shut = { ...event('Blood test', F, '10:00', '10:30'), sealed: true } as Life['things'][number]; for (const q of ['when’s the blood test', 'blood test?', 'where is my blood test on friday']) assert.doesNotMatch(text(await facts(q, of(shut, vet()))), /blood/i, q);
});
test('“it”, and “and after that”, are of what the page before was of', async () => {
  const l = of(vet(), event('Choir practice', F, '19:30', '21:00')), first = await facts('when is the vet', l), before = [{ id: 'a', asked: 'when is the vet', title: first!.reply!.title, built: first!.built }] as never;
  for (const [q, is] of [['where is it', /Mill Lane/], ['and how long does it last', /30 minutes/], ['what’s after that', /Choir practice/]] as const) assert.match(text(await facts(q, l, { before })), is, q);
  assert.equal(await facts('where is it', l), null, 'and with nothing before it, it’s nobody’s');
});

/* ---- which it is ---- */
test('there’s one run at most, of only what could be asked of what’s there, and none for a plain one', async () => {
  const seen: Run[] = [], m = (want: string | null): Small => ({ asked: seen, says: { want: () => want && { want }, pick: () => null } }), runs = () => { const n = seen.filter((o) => o.shape?.[0]?.name === 'want'); seen.length = 0; return n; };
  for (const q of ['When’s the vet?', 'whens the vet', 'what’s on friday', 'whats next']) { await facts(q, of(vet()), { model: m('other') }); assert.equal(runs().length, 0, q); }
  await facts('whereabouts do I take him for the vet', of(vet()), { model: m('where') }); const one = runs(); assert.equal(one.length, 1); const of_ = (one[0]!.shape![0] as unknown as { of: string[] }).of; assert.ok(of_.includes('where') && of_.includes('other')); for (const no of ['age', 'seen', 'two', 'todo']) assert.ok(!of_.includes(no), no);
});
test('a pick that isn’t one of them is no pick, and it isn’t waited for when there’s no time', async () => {
  assert.equal(await whichWay('x', [], ['day'], async () => ({ want: 'age' }), 5000), null); assert.equal(await whichWay('x', [], ['day'], async () => ({ want: 'day' }), 200), null); assert.equal(await whichWay('x', [], ['day'], async () => ({ want: 'day' }), 5000), 'day'); assert.equal(await whichWay('x', [], ['day'], async () => null, 5000), null);
});
test('one that’s picked wrong still has the right of it on the page, and nobody’s told yes or no', async () => {
  for (const want of ['when', 'where', 'long', 'who', 'until', 'leave', 'then']) { const t = await facts('will the vet go on past teatime', of(vet(), event('Choir practice', F, '19:30', '21:00')), { model: { asked: [], says: { want: () => ({ want }), pick: () => null } } }), s = text(t); assert.match(s, /16:20/, want); assert.match(s, /16:50/, want); assert.match(s, /Mill Lane/, want); assert.doesNotMatch(s, /\b(?:yes|no)\b/i, want); assert.equal(t!.change, undefined); }
});
test('with a model that hasn’t said, what it hasn’t been told from goes to whoever’s next', async () => {
  const silent = (): Small => ({ asked: [], says: {} }); for (const q of ['What does Jo want, and can I do it?', 'What have I got to do on Friday, on the bike?', 'how far is my ride']) assert.equal(await facts(q, of(vet(), session('Long ride', F, '09:30', 180), jo), { model: silent() }), null, q);
});
test('ill or hurt, nobody’s shown that something would fit, and what’s of how they are isn’t a day’s', async () => {
  for (const q of ['could I squeeze a 2 hour ride in on friday', 'is there room for a run on friday']) { const t = await facts(q, of(vet()), { how: 'surely' }); assert.doesNotMatch(text(t), /\byes\b|fits/i, q); } for (const q of ['my back is killing me', 'I’ve got a cold, is the vet tomorrow']) assert.equal(await facts(q, of(vet())), null, q);
});
test('only asked, or asked to do something', async () => {
  const { r } = life(of(vet(), jo)), only = async (s: string, t?: string[]) => (await onlyAsked(s, r, t)).only; for (const s of ['whats the weather doing tomorrow', 'when is the vet', 'any chance of a lie in on friday', 'is anything on tomorrow']) assert.ok(await only(s), s);
  for (const s of ['lunch with Jo friday 1pm', 'Add lunch on Friday', 'can you move the vet to five', 'remind me to ring Jo', 'could we move the vet']) assert.ok(!await only(s), s); assert.ok(await only('could I squeeze a ride in on friday', ['Could I squeeze a ride']), 'nothing’s ever called that');
});
test('by how it’s written, large or small, it’s the same page', async () => {
  for (const q of FIRST.filter(theirs).slice(0, 60)) { const a = await ask(q, 'none'), b = await ask({ ...q, say: q.say.toUpperCase() }, 'none'); if (a.is === 'right' && !/\b(?:us|may|will)\b/i.test(q.say)) assert.notEqual(b.is, 'wrong', `${q.say.toUpperCase()} → ${b.said}`); }
});
test('those asked are of made-up lives, and there are enough of them', () => { assert.ok(FIRST.length >= 150); assert.ok(LATER.length >= 60); assert.equal(Object.keys(LIVES).length, 5); assert.equal(new Set(all.map((q) => `${q.life} ${q.say}`)).size, all.length); assert.ok(W); });
