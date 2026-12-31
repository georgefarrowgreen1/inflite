// What a session's held to, however it comes to be there: made longer by a word or two, moved, called something harder, put in as an event, swapped, or part of a trip. And one thing
// that's wrong doesn't take the place of another. The life's made up (./mind-coach-world.ts).
import assert from 'node:assert/strict'; import test from 'node:test';
import type { Stretch } from '@inflite/contract';
import { offNow } from '../../services/core/src/fitness/breaks.ts';
import { swapOf, type Two } from '../src/screens/ask/mind/coach-swap.ts';
import { COACH } from '../src/screens/ask/mind/looks-coach.ts';
import { CHANGES, amended } from '../src/screens/ask/mind/looks-change.ts';
import { wordsIn } from '../src/screens/ask/mind/change.ts';
import type { Args, Change, Found } from '../src/screens/ask/mind/types.ts';
import { at, brief, clock, event, fit, item, keep, on, run, seasonOf, session, world, ZONE, type World } from './mind-coach-world.ts';

const look = (n: string) => [...COACH, ...CHANGES].find((l) => l.name === n)!, off = (o: Partial<Stretch>): Stretch => ({ id: 'brk_1', revision: 1, kind: 'ill', from: on(-1), ...o });
const runs = { activities: [4, 9, 15].map((d) => brief(on(-d), 'Easy run', 30, 30, { sport: 'run', distance: 5000 })), next: null, count: 3 }, rides = { activities: [3, 6, 10, 13, 17].map((d) => brief(on(-d), 'Easy spin', 60, 40)), next: null, count: 5 };
const ill = { 'fitness.get': fit({}, { off: off({ worse: true }) }), 'fitness.activities': rides }, tired = { 'fitness.get': fit({}, { why: [{ what: 'sleep', now: 280, low: 400, high: 480, ok: false }, { what: 'hrv', now: 20, low: 40, high: 60, ok: false }] as never }), 'fitness.activities': rides };
const planned = (title: string, day: string, time: string, minutes: number, sport = 'ride') => item('activity', title, { sport, planned: true, minutes, zone: ZONE }, { starts: at(day, time), ends: new Date(Date.parse(at(day, time)) + minutes * 6e4).toISOString() });
const lent = (o: Parameters<typeof world>[0]): World => { const w = world(o), r = w.c.r as unknown as Record<string, unknown>; r['people'] ??= async () => []; r['items'] ??= async () => []; return w; };
const go = (name: string, a: Args, o: Parameters<typeof world>[0]): Promise<Found> => run(look(name), a, lent(o)), said = async (change: Change, words: string, reads: object) => (await amended(change, words, lent({ asked: words, change, reads }).c))!;
const minutes = (c: Change) => (c.steps[0]!.item!.data as { minutes: number }).minutes, says = (f: Found) => (f.change?.notes ?? []).join(' ');

test('a run that was cut down isn’t made long again by asking twice', async () => {
  const f = await go('add_thing', { kind: 'session', title: 'Long run', sport: 'run', minutes: 180, when: 'tomorrow 09:00' }, { asked: 'Add a three hour run tomorrow at nine', reads: { 'fitness.activities': runs } }), most = minutes(f.change!); assert.ok(most < 60); assert.match(says(f), /not 3 hours/);
  for (const w of ['make it three hours', 'make it 3 hours long', 'make it two hours longer']) { const g = await said(f.change!, w, { 'fitness.activities': runs }); assert.equal(minutes(g.change!), most, w); assert.equal(says(g).match(/your longest run lately/g)?.length, 1, says(g)); }
  const short = await said(f.change!, 'make it twenty minutes', { 'fitness.activities': runs }); assert.equal(minutes(short.change!), 20); assert.doesNotMatch(says(short), /not 3 hours/, 'what was said of its old length went with it'); const later = await said(f.change!, 'make it ten', { 'fitness.activities': runs }); assert.match(says(later), /not 3 hours/, 'and stays while it’s as long');
});
test('something in the diary is held to it when it’s moved, made longer or called something harder', async () => {
  const things = [planned('Hill sprints', on(3), '09:00', 60), planned('Easy run', on(1), '09:00', 20, 'run'), event('Watch the race', on(3), '12:00', '13:00')];
  const sooner = await go('move_thing', { what: 'Hill sprints', to: 'tomorrow 11:00' }, { asked: 'Move my hill sprints to tomorrow at 11', things, reads: ill }); assert.equal(sooner.change, undefined); assert.match(sooner.no!, /ill/);
  assert.ok((await go('move_thing', { what: 'Hill sprints', to: `${on(6)} 09:00` }, { asked: 'Move hill sprints to Thursday', things, reads: ill })).change, 'putting it off is no trouble'); assert.ok((await go('remove_thing', { what: 'Hill sprints' }, { asked: 'Take hill sprints off', things, reads: ill })).change); assert.ok((await go('move_thing', { what: 'Watch the race', to: 'tomorrow 11:00' }, { asked: 'x', things, reads: ill })).change); assert.ok((await go('change_thing', { what: 'Hill sprints', minutes: 30 }, { asked: 'x', things, reads: ill })).change);
  const long = await go('change_thing', { what: 'Easy run', minutes: 240 }, { asked: 'Make my run four hours', things, reads: { 'fitness.activities': runs } }), how = (long.change?.steps[0]?.patch?.data as { minutes?: number } | undefined)?.minutes; assert.ok(how && how < 60, `${how}`); assert.match(says(long), /not 4 hours/); const same = await go('change_thing', { what: 'Easy run', minutes: 240 }, { asked: 'x', things: [planned('Easy run', on(1), '09:00', 45, 'run')], reads: { 'fitness.activities': runs } }); assert.equal(same.change, undefined); assert.match(same.no!, /It’s 45 min, not 4 hours/); assert.equal((await go('rearrange_day', { day: 'tomorrow', moves: [{ what: 'Easy run', minutes: 240, to: '09:00' }] }, { asked: 'x', things, reads: ill })).change, undefined);
  assert.match(says(await go('move_thing', { what: 'Hill sprints', to: 'today 11:00' }, { asked: 'Move my hill sprints to today at 11', things, reads: tired })), /easy one would do you more good/); assert.equal((await go('change_thing', { what: 'Easy run', title: 'Hill repeats' }, { asked: 'x', things, reads: ill })).change, undefined);
  // (it isn't beside itself, where the plan still has it on the day it's leaving)
  const own = await go('move_thing', { what: 'Hill sprints', to: `${on(4)} 09:00` }, { asked: 'x', things, reads: { 'fitness.activities': rides, 'plan.get': { sessions: [session(on(3), 'Hill sprints', 60, true, { id: things[0]!.id })], weeks: [], changed: [] } } }); assert.doesNotMatch(says(own), /hard one/);
});
test('training put in as an event is still training', async () => {
  const f = await go('add_thing', { kind: 'event', title: 'Hill sprints on the bike', when: 'tomorrow 08:00', minutes: 60 }, { asked: 'Put hill sprints in tomorrow at eight', reads: ill }); assert.equal(f.change, undefined); assert.match(f.no!, /ill/);
  for (const title of ['Watch the race', 'School run', 'Club ride', 'Fast train to Leeds']) assert.equal((await go('add_thing', { kind: 'event', title, when: 'tomorrow 08:00', minutes: 60 }, { asked: title, reads: ill })).change?.steps[0]?.item?.type, 'event', title);
});
test('a twinge somewhere new leaves the knee as it was, and a runny nose doesn’t mend a fever', async () => {
  const knee = off({ kind: 'hurt', name: 'Knee', worse: true }), fever = off({ id: 'brk_2', worse: true }), way = async (had: Stretch, ways: Args[], asked: string) => { const w = lent({ asked, reads: { 'season.get': { season: seasonOf(0, [had]) } } }), f = await run(look('life_in_the_way'), { ways }, w); await keep(f); return { f, body: w.did.find((d) => d.name === 'breaks.set')!.ask }; };
  const shoulder = await way(knee, [{ kind: 'hurt', what: 'slight twinge in my shoulder' }], 'I’ve got a slight twinge in my shoulder too'); assert.notEqual(shoulder.body.params!['id'], 'brk_1'); assert.equal(shoulder.body.body!['revision'], 0);
  const less = await way(knee, [{ kind: 'hurt', what: 'my knee’s only niggling now' }], 'My knee’s only niggling now'); assert.equal(less.body.params!['id'], 'brk_1'); assert.ok(less.body.body!['asks']);
  const nose = await way(fever, [{ kind: 'ill', what: 'a runny nose' }], 'I’ve got a runny nose now as well'); assert.equal(nose.body.params!['id'], 'brk_2'); assert.equal(nose.body.body!['worse'], true); assert.equal(nose.body.body!['asks'], undefined); assert.match(nose.f.text, /No training until it’s gone/);
  const gone = await way(fever, [{ kind: 'ill', what: 'just a cold, the fever’s gone' }], 'The fever’s gone, it’s just a cold now'); assert.equal(gone.body.body!['worse'], undefined);
  assert.equal(offNow([off({ id: 'a', kind: 'hurt', name: 'Shoulder' }), knee], on(0))!.id, 'brk_1', 'and of the two, it’s the knee that holds the plan');
});
test('a swap looks at both sides of wherever the hard one goes', () => {
  const two = (a: number, b: number, plan: ReturnType<typeof session>[], more: Partial<Two> = {}): Two => ({ a: on(a), b: on(b), on: plan.find((s) => s.day === on(a)) ?? null, next: plan.find((s) => s.day === on(b)) ?? null, fit: fit(), plan: { sessions: plan, weeks: [], changed: [] }, done: [], days: [], sky: [null, null], zone: ZONE, now: clock.now, ...more }), hard = (n: number) => session(on(n), 'Hill repeats', 60, true), easy = (n: number) => session(on(n), 'Easy spin', 45, false), no = /two together|stays easy/;
  assert.match(swapOf(two(3, 6, [hard(3), hard(5), easy(6)])).not!, no); assert.match(swapOf(two(3, 6, [easy(3), hard(4), hard(6)])).not!, no); assert.match(swapOf(two(3, 6, [easy(3), hard(2), hard(6)])).not!, no);
  assert.match(swapOf(two(0, 1, [easy(0), hard(1)], { fit: tired['fitness.get'] })).not!, /today stays easy/); assert.ok(swapOf(two(0, 1, [hard(0), easy(1)], { fit: tired['fitness.get'] })).why.length, 'today’s hard one can still go to tomorrow'); assert.doesNotMatch(swapOf(two(3, 4, [easy(3), hard(4)])).not!, no); assert.doesNotMatch(swapOf(two(3, 6, [hard(3), hard(5), hard(6)])).not!, no);
});
test('a message that waits goes with what it’s about, whichever way that’s changed', async () => {
  const w = lent({ asked: 'x' }), f = await go('add_thing', { kind: 'event', title: 'Film night', when: 'tomorrow 19:00', minutes: 60 }, { asked: 'film night tomorrow at seven' }), word = { is: 'word', id: 'w1', to: [{ id: 'per_ada', name: 'Ada Lind', mail: 'ada@lind.example' }], text: 'Ada, film night is at 19:00.', subject: 'Film night', via: 'mail', say: 'Film night is at 19:00' }, of = f.change!.steps[0]!.item!.id, x: Change = { ...f.change!, parts: [...f.change!.parts ?? [], word, { ...word, id: 'w2', text: 'Would you like to come?', of }] }; void w;
  const moved = await go('move_thing', { what: 'Film night', to: 'tomorrow 20:00' }, { asked: 'make it eight', change: x }); assert.equal(wordsIn(moved.change!)[0]!.text, 'Ada, film night is at 20:00.'); const off_ = await go('remove_thing', { what: 'Film night' }, { asked: 'take film night off', change: x }); assert.deepEqual(wordsIn(off_.change!).map((y) => y.id), ['w1'], 'nobody’s asked to what isn’t there');
  const last = await go('remove_thing', { what: 'Film night' }, { asked: 'take film night off', change: { ...x, parts: x.parts!.filter((p) => (p as { id?: string }).id !== 'w1') } }); assert.equal(last.change, undefined); assert.match(last.no!, /nothing left/);
});
