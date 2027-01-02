// The parts of the iPhone app's rebuilt pages (../src/native/parts-deep.ts), and Training, which is made from them (../src/native/deep-training.ts). `node --test` with WRITE=1 writes the made-up ones the app's own tests draw. Nobody in them is real.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Session } from '@inflite/contract';
import { answers, yesterday } from './fit-answers.ts'; import { fixture } from './native-fit-made.ts'; import { isPaper } from './native-good.ts'; import { isDeep } from './native-deep-good.ts';
import { lost } from '../src/native/page-bits.ts'; import { trainingPaper, type Trained } from '../src/native/deep-training.ts'; import { SINCE14, SINCE4, NATIVE, type Paper, type Part } from '../src/native/paper.ts';
import type { Deep, DeepFacts, DeepSay, DeepSplit } from '../src/native/parts-deep.ts'; import { mixOf, trainedSaid, type Week } from '../src/screens/fitness/says.ts';

const TODAY = '2026-12-24', MON = '2026-12-21', from = (weeks: number, days = 0) => new Date(Date.parse(MON) + (weeks * 7 + days) * 864e5).toISOString().slice(0, 10), AT = '/fitness/progress/training';
/* the same half a year the picture was drawn from, and the week that's just begun after it */
const ALL = [355, 380, 405, 260, 375, 390, 430, 280, 375, 405, 430, 260, 340, 375, 405, 265, 355, 375, 405, 280, 355, 390, 430, 265, 375, 400], MID = [30, 38, 42, 22, 35, 40, 46, 24, 36, 40, 45, 22, 32, 36, 42, 24, 34, 36, 40, 26, 36, 42, 48, 27, 40, 55], HARD = [34, 40, 46, 20, 40, 44, 52, 24, 42, 46, 54, 22, 36, 42, 48, 24, 40, 44, 48, 26, 42, 50, 58, 26, 46, 55];
const week = (n: number, minutes: number, mid = 0, hard = 0, o: Partial<Week> = {}): Week => ({ from: from(n), minutes, distance: minutes * 420, climb: minutes * 4, load: minutes, count: minutes ? 4 : 0, ...(mid || hard ? { power: [1200, (minutes - mid - hard) * 60 - 1200, mid * 60, hard * 45, hard * 15, 0, 0] } : {}), ...o });
const weeks = [...ALL.map((m, i) => week(i - 26, m, MID[i], HARD[i], i === 14 ? { count: 1 } : {})), week(0, 75, 8, 7, { count: 1 })];
const sessions: Session[] = Array.from({ length: 48 }, (_, i) => ({ ...yesterday, id: `s${i}`, day: from(-12, i * 84 / 48 | 0), state: [9, 22, 30].includes(i) ? 'missed' : [5, 14, 27, 37].includes(i) ? 'reduced' : 'done' } as Session)).filter((s) => s.day <= TODAY);
const made = (o: Partial<Trained> = {}): Paper => ({ at: AT, ...trainingPaper({ got: { ...answers['fitness.progress'], weeks }, row: 11, plan: sessions, today: TODAY, notes: [], ...o }) });
const part = <T,>(p: Paper, id: string) => p.parts.find((x) => x.id === id) as unknown as T, good = (p: Paper) => { isPaper(p); isDeep(p); return p; };

test('it’s one of the app’s own only from 14, and before that it’s read as it always was', () => { assert.ok((SINCE14 as readonly string[]).includes(AT) && SINCE14.every((p) => SINCE4.includes(p) && (NATIVE as readonly string[]).includes(p))); assert.ok(SINCE4.includes(AT) && (NATIVE as readonly string[]).includes(AT)); });
test('a week each, in its parts, and every figure a finger could land on is there', () => {
  const p = good(made()), d = part<Deep>(p, 'training'); assert.equal(p.title, 'Training'); assert.equal(d.mark, 'bars'); assert.equal(d.stops.length, 26); assert.deepEqual(d.inks, [.03, .33, .84, null]);
  // (this week's only just begun, so it opens at the last that's whole)
  const at = d.stops.find((s) => s.id === d.rest)!; assert.equal(at.id, from(-1)); assert.deepEqual([at.top, at.foot, at.figs], ['6 h 40', '14 Dec', ['4 h 50', '55 min', '55 min']]); assert.equal(at.title, undefined);
  assert.equal(at.said, 'Week of 14 December. 6 hours 40 minutes: 4 hours 50 minutes easy, 55 minutes in the middle and 55 minutes hard'); assert.equal(d.stops.at(-1)!.title, 'This week so far'); assert.equal(d.stops.at(-3)!.title, 'Week of 7 December'); assert.equal(d.stops.at(-3)!.text, 'Four activities, 158 km');
  const tall = at.values.reduce<number>((n, v) => n + (v ?? 0), 0); assert.ok(Math.abs(tall - 400 / 430) < .001); assert.ok(d.axis.length <= 4 && d.axis.every((a) => /^[A-Z][a-z]+$/.test(a.label)));
});
test('what’s usual is by the web’s own sum, and the sentence under it only says what’s so', () => {
  const d = part<Deep>(made(), 'training'); assert.equal(trainedSaid(weeks.slice(-26), TODAY), '6 h 15 min in a usual week'); assert.equal(d.title, 'About 6 hours a week'); assert.equal(d.text, 'Mostly easy, which is how it should be.');
  const hard = part<Deep>(good(made({ got: { ...answers['fitness.progress'], weeks: weeks.map((w) => ({ ...w, power: [0, w.minutes * 30, 0, w.minutes * 30, 0, 0, 0] })) } })), 'training'); assert.doesNotMatch(hard.text!, /should be/); assert.match(hard.text!, /hard/);
});
test('a week that was only partly measured is read out whole', () => {
  const only = (w: Partial<Week>) => part<Deep>(good(made({ got: { ...answers['fitness.progress'], weeks: [...weeks.slice(0, -1), { ...weeks.at(-1)!, ...w }] } })), 'training').stops.at(-1)!.said;
  assert.equal(only({ minutes: 64, power: [0, 240, 120, 60, 0, 0, 0] }), 'This week. 1 hour 4 minutes: 4 minutes easy, 2 minutes in the middle, 1 minute hard and 57 minutes without power or heart rate');
  assert.match(only({ minutes: 64, power: [0, 240, 120, 60, 0, 0, 0], heart: [0, 60, 0, 0, 0] }), /and 57 minutes measured another way, or not at all$/); /* (a few minutes either way is a clock’s, as the web has it) */ assert.doesNotMatch(only({ minutes: 64, power: [0, 3000, 300, 300, 0, 0, 0] }), /without/);
});
test('the half year’s shares are the web’s, and what nobody measured is said and not guessed', () => {
  const s = part<DeepSplit>(made(), 'mix'), m = mixOf(weeks.slice(-26))!; assert.equal(s.title, 'The last half year'); assert.ok(Math.abs(s.items.reduce((n, x) => n + x.part, 0) - 1) < 1e-3); assert.equal(s.items[0]!.label, `${Math.round(m.easy * 100)}%`); assert.match(s.items[0]!.value, /^\d+ h easy$/); assert.match(s.text!, /^Easy is when you can still talk\./);
  const some = part<DeepSplit>(good(made({ got: { ...answers['fitness.progress'], weeks: weeks.map((w, i) => i % 2 ? w : { ...w, power: undefined }) } })), 'mix'); assert.match(some.text!, /had no power or heart rate/);
  const none = good(made({ got: { ...answers['fitness.progress'], weeks: weeks.map((w) => ({ ...w, power: undefined })) } })), d = part<Deep>(none, 'training'); assert.equal(part(none, 'mix'), undefined); assert.match(part<DeepSay>(none, 'strap').text!, /heart-rate strap/); assert.deepEqual(d.inks, [null]); assert.equal(d.figs.length, 1); assert.equal(d.text, undefined);
});
test('weeks in a row, and a square for each thing planned', () => {
  const [row, plan] = part<DeepFacts>(made(), 'row').items; assert.deepEqual([row!.value, row!.label], ['11', 'weeks in a row']); assert.match(row!.said!, /^Eleven|^11/); const n = sessions.length; assert.equal(plan!.marks!.length, n); assert.equal(plan!.value, `${Math.round((n - 3) / n * 100)}%`); assert.equal(plan!.text, '4 shorter or easier, 3 not done'); assert.match(plan!.said!, /sessions planned/);
  assert.equal(part<DeepFacts>(made({ row: 1 }), 'row').items[0]!.label, 'week in a row'); const nought = good(made({ row: 0 })); assert.match(part<DeepSay>(nought, 'run').text!, /starts a run/); assert.deepEqual(part<DeepFacts>(nought, 'row').items.map((x) => x.id), ['plan']);
  const bare = good(made({ plan: [] })); assert.equal(part<DeepFacts>(bare, 'row').items.length, 1); assert.deepEqual(part<DeepSay>(bare, 'plan').acts!.map((a) => a.href), ['/fitness/plan/new']);
  const begun = good(made({ plan: [{ ...yesterday, day: TODAY, state: 'planned' } as Session] })); assert.match(part<DeepSay>(begun, 'plan').text!, /only just begun/); assert.equal(part<DeepSay>(begun, 'plan').acts, undefined);
  assert.equal(part(made({ plan: undefined }), 'plan'), undefined); assert.match(part<DeepSay>(good(made({ plan: 'lost' })), 'plan').title, /couldn’t be opened/);
});
test('the first weeks there ever are, one alone, one with nothing in it, and none at all', () => {
  const of = (ws: Week[]) => good(made({ got: { ...answers['fitness.progress'], weeks: ws }, row: 0, plan: [] }));
  const two = part<Deep>(of([week(-1, 120, 20, 10), week(0, 30)]), 'training'); assert.equal(two.stops.length, 2); assert.equal(two.text, 'A few more weeks and this fills in.');
  const first = part<Deep>(of([week(0, 45)]), 'training'); assert.equal(first.stops.length, 1); assert.equal(first.rest, MON); assert.equal(first.title, 'This is your first week');
  const gap = part<Deep>(of([week(-3, 90, 9, 9), week(-2, 0), week(-1, 0), week(0, 0)]), 'training'); assert.equal(gap.stops.length, 4); const empty = gap.stops.at(-3)!; assert.equal(empty.top, 'None'); assert.equal(empty.text, 'Nothing recorded'); assert.ok(gap.stops.flatMap((s) => s.values).every((v) => v === null || v >= 0 && v <= 1)); assert.match(gap.title, /^You’ve trained in/);
  const none = of([week(0, 0)]); assert.equal(part(none, 'training'), undefined); assert.equal(part<DeepSay>(none, 'none').title, 'Nothing in the last half a year');
});
test('the made-up ones the app draws', () => {
  fixture('deep-training', good(made())); fixture('deep-training-none', good(made({ got: { ...answers['fitness.progress'], weeks: [] }, row: 0, plan: [] })));
  fixture('deep-training-first', good(made({ got: { ...answers['fitness.progress'], weeks: [week(-1, 120, 20, 10), week(0, 30)] }, row: 1, plan: [] })));
  fixture('deep-training-late', { at: AT, ...lost('Your training', { code: 'busy', message: 'InFlite took too long to answer.' }, true, { up: { href: '/fitness/progress', label: 'Progress' } }) });
  fixture('deep-training-long', good(made({ got: { ...answers['fitness.progress'], weeks: weeks.map((w, i) => ({ ...w, minutes: w.minutes * 3, count: 21 + i, distance: w.distance * 9, power: i % 2 ? w.power?.map((s) => s * 3) : undefined })) }, row: 104 })));
});
test('one of each way a page can be drawn, for whoever builds the next: each is whole, and says so itself', async () => { const { KIT } = await import('./native-deep-kit.ts'); for (const [name, p] of Object.entries(KIT)) fixture(name, good(p)); });
