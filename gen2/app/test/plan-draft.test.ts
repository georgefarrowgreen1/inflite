// Making a plan, apart from how it looks: which questions there are, what each comes to, what's said of it, and what's asked of InFlite at the end.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import type { AnswerOf, FitSettings, Fitness, Race } from '@inflite/contract';
import * as p from '../src/screens/fitness/plan-draft.ts'; import { METRIC, addDays, units, type Units } from '../src/parts/words.ts';
import { TODAY, fitness, fresh, race, session, tomorrow } from './fit-answers.ts';

type Preview = AnswerOf<'plan.preview'>; const NOW = Date.parse(`${TODAY}T10:00:00Z`), L = 'Europe/London', MONDAY = '2026-12-21';
const none: FitSettings = { ...fitness.settings, plan: { is: 'none' } }, busy: Fitness = { ...fitness, settings: none, race: null }, begin = (f: Fitness = busy, races: Race[] = [], id = 'rac_new') => p.newDraft(f, races, { today: TODAY, now: NOW, id });
const preview = (weeks: Partial<Preview['weeks'][number]>[] = [], sessions: Preview['sessions'] = []): Preview => ({ sessions, weeks: weeks.map((w, i) => ({ from: addDays(MONDAY, i * 7), minutes: 300, load: 250, phase: 'build', ...w })), say: 'Up to 7 h a week.' });
beforeEach(() => { units.value = METRIC; });

/* ---- which questions ---- */
test('five questions at most, and only those that need an answer', () => {
  assert.deepEqual(p.stepsOf(begin()), ['for', 'when', 'lean', 'see'], 'with training to go by and both numbers there, two aren’t asked');
  const bare = begin(fresh); assert.deepEqual(p.stepsOf(bare), ['for', 'when', 'now', 'numbers', 'lean', 'see']); assert.deepEqual(bare.asks, ['ftp', 'heart']);
  assert.deepEqual(begin({ ...busy, numbers: { ftp: fitness.numbers.ftp } }).asks, ['heart']);
  // (one that's to be followed has its own days and lengths, so nothing's asked that would make no difference)
  assert.deepEqual(p.stepsOf({ ...bare, is: 'follow' }), ['for', 'numbers', 'see']); assert.deepEqual(p.stepsOf({ ...begin(), is: 'follow' }), ['for', 'see']);
  assert.equal(p.stepSaid(bare, 'for'), 'Step 1 of 6'); assert.equal(p.stepSaid(begin(), 'when'), 'Step 2 of 4'); assert.equal(p.stepSaid(begin(), 'see'), 'Step 4 of 4');
  assert.equal(p.after(begin(), 'when'), 'lean'); assert.equal(p.after(begin(), 'see'), null); assert.equal(p.before(begin(), 'for'), null); assert.equal(p.before(bare, 'lean'), 'numbers');
});
test('where they are now is asked of someone with under a month to go by', () => {
  const at = (first: string | null, of = 20) => p.littleToGoBy({ ...busy, first, form: { ...fitness.form!, of } }, TODAY);
  assert.deepEqual([at(null), at(addDays(TODAY, -27)), at(addDays(TODAY, -28)), at('2024-03-09'), at('2024-03-09', 5), at('2024-03-09', 6)], [true, true, false, false, true, false], 'and of someone who’s hardly been out lately');
  assert.equal(p.littleToGoBy({ ...busy, form: null }, TODAY), true);
});

/* ---- what it's for ---- */
test('a race: when it is, how close that is, and what’s said of it', () => {
  const d = begin(), on = (day: string, more: Partial<p.PlanDraft['race']> = {}) => ({ ...d, is: 'event' as const, race: { ...d.race, day, name: 'Spring sportive', ...more } }), wrong = (x: p.PlanDraft) => p.wrongIn(x, 'for', TODAY), said = (x: p.PlanDraft) => p.raceSaid(x, TODAY);
  assert.deepEqual(wrong(on('')), { day: 'Choose the day it’s on.' }); assert.deepEqual(wrong(on(addDays(TODAY, -1))), { day: 'That day has passed. Choose one to come.' }); assert.deepEqual(wrong(on('2027-02-30')), { day: 'Choose the day it’s on.' });
  assert.deepEqual(wrong(on(addDays(TODAY, 366))), { day: 'Come back nearer the time, or choose Get fitter.' }); for (const n of [0, 1, 13, 14, 365]) assert.deepEqual(wrong(on(addDays(TODAY, n))), {}, `${n} days`);
  assert.equal(said(on(addDays(TODAY, 13))), 'Too close to build for. InFlite will keep you fresh for it.'); assert.equal(said(on(TODAY)), 'Too close to build for. InFlite will keep you fresh for it.'); assert.equal(said(on(addDays(TODAY, 14))), 'Two weeks to get ready.'); assert.equal(said(on(addDays(TODAY, 20))), 'Two weeks to get ready.'); assert.equal(said(on('2027-05-16'))!, '20 weeks to get ready.'); assert.equal(said(on('')), null);
  assert.match(said(on('2027-05-16', { kind: 'run' }))!, /First 10k/); assert.match(said(on('2027-05-16', { kind: 'tri' }))!, /Sprint triathlon/); assert.match(said(on('2027-05-16', { kind: 'other' }))!, /puts the day in your diary/);
  assert.deepEqual(wrong({ ...on(''), is: 'fitter' }), {}, 'what’s hidden isn’t asked for');
  // (one that isn't given a name goes by what it is)
  assert.equal(p.raceName(on('2027-05-16', { name: '  ' }).race), 'Sportive'); assert.equal(p.raceName(on('2027-05-16', { name: '', kind: 'run' }).race), 'Run'); assert.equal(p.raceName(on('2027-05-16').race), 'Spring sportive');
});
test('one to follow begins on a Monday, and says when it ends', () => {
  assert.deepEqual(p.startsFor(TODAY).slice(0, 3), [{ value: MONDAY, label: 'This week, what’s left of it' }, { value: '2026-12-28', label: 'Next Monday, 28 December' }, { value: '2027-01-04', label: 'Monday 4 January' }]); assert.deepEqual(p.startsFor(MONDAY)[0], { value: MONDAY, label: 'Today' });
  assert.equal(begin().follow.from, '2026-12-28'); assert.equal(p.endOf({ id: '10k', from: '2026-12-28' }), '2027-02-21'); assert.equal(p.followSaid({ id: 'ftp', from: '2026-12-28' }, TODAY), 'It ends on Sunday 7 February.');
  assert.deepEqual(p.FOLLOW.map((x) => x.id), ['sportive', 'ftp', 'base', '10k', 'tri']); for (const x of p.FOLLOW) assert.doesNotMatch(x.about, /'/);
  assert.equal(p.startsFor(TODAY).some((x) => x.value === p.newDraft({ ...busy, settings: { ...none, plan: { is: 'programme', id: 'ftp', from: '2026-11-30' } } }, [], { today: TODAY, now: NOW, id: 'x' }).follow.from), false, 'one that’s going keeps the day it began');
});

/* ---- the days ---- */
test('a week in words: none, one, many, every day', () => {
  const s = (...days: number[]) => p.daysSaid(days);
  assert.equal(s(0, 0, 0, 0, 0, 0, 0), 'No time on any day yet.'); assert.equal(s(0, 0, 0, 0, 0, 60, 0), '1 hour a week, all on Saturday.'); assert.equal(s(0, 60, 0, 60, 0, 120, 90), '5 h 30 min a week over four days. Rest on Monday, Wednesday and Friday.');
  assert.equal(s(45, 45, 45, 45, 45, 45, 0), '4 h 30 min a week over six days. Rest on Sunday.'); assert.equal(s(60, 60, 60, 60, 60, 60, 60), '7 hours a week, with something every day. InFlite still gives you a rest when you need one.'); assert.equal(s(0, 0, 0, 0, 0, 15, 15), '30 min a week over two days. Rest on the other five.');
  assert.deepEqual(p.wrongIn({ ...begin(), days: [0, 0, 0, 0, 0, 0, 0] }, 'when', TODAY), { days: 'Say how long you have on at least one day.' }); assert.deepEqual(p.wrongIn(begin(), 'when', TODAY), {});
  assert.deepEqual(p.STARTS.map((x) => [x.label, x.days.length, x.days.every((n) => n % 15 === 0 && n <= 360)]), [['Evenings and weekends', 7, true], ['Weekends only', 7, true], ['Most days', 7, true]]); assert.deepEqual(p.STARTS[1]!.days.slice(0, 5), [0, 0, 0, 0, 0]);
});

/* ---- numbers ---- */
test('numbers may be left empty, and one that can’t be right says so', () => {
  const d = begin(fresh), wrong = (ftp: string, heart = '') => p.wrongIn({ ...d, numbers: { ftp, heart } }, 'numbers', TODAY); assert.deepEqual(wrong(''), {}); assert.deepEqual(wrong(' 250 ', '168'), {}); assert.deepEqual(wrong('25'), { ftp: 'That’s usually between 50 and 600 watts.' }); assert.deepEqual(wrong('two hundred'), { ftp: 'That’s usually between 50 and 600 watts.' }); assert.deepEqual(wrong('', '300'), { heart: 'That’s usually between 80 and 230.' });
  assert.deepEqual(p.numbersOf({ ...d, numbers: { ftp: '248.6', heart: '' } }), [{ what: 'ftp', value: 249 }]); assert.deepEqual(p.numbersOf({ ...begin(), numbers: { ftp: '200', heart: '150' } }), [], 'what wasn’t asked isn’t set');
});

/* ---- what's asked of InFlite ---- */
test('what each kind of plan sets, and nothing else', () => {
  const d = begin(); assert.deepEqual(p.settingsOf({ ...d, is: 'fitter', aim: 'endurance', run: false }, TODAY), { days: d.days, aim: 'endurance', mode: 'build', run: false, swim: false, plan: { is: 'rhythm', since: TODAY } });
  assert.equal(p.settingsOf({ ...d, is: 'hold' }, TODAY).mode, 'hold'); assert.equal(p.settingsOf({ ...d, is: 'event' }, TODAY).mode, 'build'); assert.equal(p.settingsOf({ ...begin(fresh), level: 'lots' }, TODAY).level, 'lots'); assert.equal('level' in p.settingsOf(d, TODAY), false, 'what wasn’t asked stays as it was');
  assert.deepEqual(p.settingsOf({ ...d, is: 'follow', follow: { id: 'base', from: '2026-12-28' } }, TODAY), { plan: { is: 'programme', id: 'base', from: '2026-12-28' } });
  // (one that's going carries on from the day it began, so its weeks don't begin again)
  assert.deepEqual(p.settingsOf(begin(fitness), TODAY).plan, { is: 'rhythm', since: '2026-11-02' });
});
test('the race: a new one, one that’s there already, and all that was set for its day', () => {
  const d = begin(), mine = { ...d, is: 'event' as const, race: { ...d.race, kind: 'tt' as const, day: '2027-03-07', name: ' Ten miles ' } };
  assert.deepEqual(p.raceBody(mine, [], L), { id: 'rac_new', body: { revision: 0, name: 'Ten miles', kind: 'tt', day: '2027-03-07' } }); assert.equal(p.raceBody({ ...mine, is: 'fitter' }, [], L), null);
  const had = begin({ ...busy, settings: fitness.settings, race: fitness.race }, [race]); assert.deepEqual([had.is, had.race], ['event', { id: race.id, kind: 'sportive', day: race.day, name: race.name }]); assert.equal(p.raceBody(had, [race], L), null, 'nothing of it’s changed');
  assert.deepEqual(p.raceBody({ ...had, race: { ...had.race, day: '2027-05-23' } }, [{ ...race, starts: '2027-05-16T07:30:00.000Z' }], L), { id: race.id, body: { revision: 2, name: race.name, kind: 'sportive', day: '2027-05-23', starts: '2027-05-23T07:30:00.000Z', target: 21600, bike: 'ger_blue' } }, 'its start goes with it, and so does the rest');
  // (one that has been taken out since is put in again as another, which its old id can't be)
  assert.equal(p.raceBody(had, [], L)!.body.revision, 0);
});

/* ---- changing one ---- */
test('changing a plan opens with what it is now, at the end', () => {
  const d = begin(fitness, [race]); assert.equal(d.on, 'see'); assert.equal(d.is, 'event'); assert.deepEqual(d.days, fitness.settings.days); assert.equal(begin().on, 'for'); assert.equal(begin().is, 'fitter');
  assert.equal(begin({ ...fitness, race: null }).is, 'fitter'); assert.equal(begin({ ...fitness, race: null, settings: { ...fitness.settings, mode: 'hold' } }).is, 'hold'); const f = begin({ ...fitness, settings: { ...fitness.settings, plan: { is: 'programme', id: 'tri', from: '2026-12-07' } } }, [race]); assert.deepEqual([f.is, f.follow], ['follow', { id: 'tri', from: '2026-12-07' }]);
  assert.deepEqual(p.changing(fitness.settings, TODAY), true); assert.equal(p.changing(none, TODAY), false);
  // (keeping as fit as they are isn't lost for having a race too, and a race that's been, or is too far off to plan for, isn't what it's for)
  assert.equal(begin({ ...fitness, settings: { ...fitness.settings, mode: 'hold' } }, [race]).is, 'hold'); assert.deepEqual([addDays(TODAY, -1), addDays(TODAY, 400)].map((day) => { const x = begin(fitness, [{ ...race, day }]); return [x.is, x.race.id]; }), [['fitter', 'rac_new'], ['fitter', 'rac_new']]);
  assert.equal(begin(fitness, [{ ...race, id: 'rac_run', kind: 'run', day: addDays(TODAY, 5) }, race]).race.id, race.id, 'what the plan eases off for comes before a run it works round');
});
test('one to follow that’s over is begun afresh, and another begins at its beginning', () => {
  const going = (from: string, id: 'base' | 'ftp' = 'ftp') => begin({ ...fitness, settings: { ...fitness.settings, plan: { is: 'programme', id, from } } }), over = going('2026-11-02'); assert.deepEqual([over.on, over.been, over.is, over.follow.from, p.changing({ ...fitness.settings, plan: { is: 'programme', id: 'ftp', from: '2026-11-02' } }, TODAY)], ['for', false, 'fitter', '2026-12-28', false]);
  const d = going('2026-11-09', 'base'); assert.equal(d.on, 'see'); const other = p.following(d, 'ftp', TODAY); assert.deepEqual(other, { id: 'ftp', from: '2026-12-28' }); assert.deepEqual(p.following({ ...d, follow: other }, 'base', TODAY), d.follow, 'and back to the one that’s going'); assert.deepEqual(p.following({ ...d, follow: { id: 'ftp', from: '2027-01-11' } }, 'tri', TODAY), { id: 'tri', from: '2027-01-11' });
  assert.deepEqual(p.wrongIn({ ...d, follow: { id: 'ftp', from: '2026-11-02' } }, 'for', TODAY), { from: 'It would be over by now. Choose a later day.' });
});
test('there’s nothing to see until every answer will do', () => {
  const d = { ...begin(fitness, [race]) }; assert.equal(p.lacking(d, TODAY), null); assert.equal(p.lacking({ ...d, days: [0, 0, 0, 0, 0, 0, 0] }, TODAY), 'when'); assert.equal(p.lacking({ ...d, race: { ...d.race, day: '' } }, TODAY), 'for'); assert.equal(p.lacking(d, addDays(race.day, 1)), 'for', 'its day has gone by since'); assert.equal(p.lacking({ ...d, asks: ['ftp'], numbers: { ftp: '9', heart: '' } }, TODAY), 'numbers'); assert.equal(p.lacking({ ...d, is: 'follow', days: [0, 0, 0, 0, 0, 0, 0] }, TODAY), null, 'what isn’t asked isn’t in the way');
});
test('a plan that was changed on another device is noticed, and a change to anything else isn’t', () => {
  const d = begin(fitness, [race]), s = fitness.settings; assert.equal(p.elsewhere(d, s), false); assert.equal(p.elsewhere(d, { ...s, maps: 'now', strava: true, remind: null }), false); assert.equal(p.elsewhere(d, { ...s, days: [0, 0, 0, 0, 0, 60, 60] }), true); assert.equal(p.elsewhere(d, { ...s, plan: { is: 'none' } }), true); assert.equal(p.elsewhere({ ...d, base: p.baseOf({ ...s, plan: { is: 'none' } }) }, { ...s, plan: { is: 'none' } }), false);
});
test('what’s begun is kept a week, and one this can’t read isn’t used', () => {
  const d = begin(); assert.deepEqual(p.keptDraft(d, NOW + 7 * 864e5 - 1), d); assert.equal(p.keptDraft(d, NOW + 7 * 864e5), null); assert.equal(p.keptDraft(undefined, NOW), null); assert.equal(p.keptDraft({ v: 0, at: NOW }, NOW), null); assert.equal(p.keptDraft('no', NOW), null);
  // (a day that has gone by since isn't one a plan can begin on)
  assert.equal(p.keptDraft({ ...d, follow: { id: 'ftp', from: '2026-12-14' } }, NOW, TODAY)!.follow.from, '2026-12-28');
});

/* ---- seeing it ---- */
test('every week to the race: those that are chosen, then roughly how the rest go', () => {
  const d = { ...begin(), is: 'event' as const, days: [0, 60, 0, 60, 0, 120, 60], race: { ...begin().race, day: '2027-03-07', name: 'Spring sportive' } }, all = p.weeksOf(d, preview([{ minutes: 240 }, { minutes: 280 }, { minutes: 60 }]), TODAY);
  assert.equal(all.length, 11); assert.equal(all.at(-1)!.from, '2027-03-01'); assert.deepEqual(all.map((w) => w.chosen), [true, true, ...Array<boolean>(9).fill(false)], 'the third’s only partly there, so it isn’t shown as if it were short');
  assert.deepEqual(all.map((w) => w.phase), ['build', 'build', 'base', 'easier', 'build', 'build', 'build', 'easier', 'build', 'taper', 'race']); assert.ok(all[3]!.minutes < all[2]!.minutes && all[9]!.minutes < all[8]!.minutes && all[10]!.minutes < all[9]!.minutes); assert.ok(all.every((w) => w.minutes <= 300 && w.minutes % 5 === 0));
  assert.equal(p.weekSaid(all[0]!, d), '4 hours, harder work'); assert.equal(p.weekSaid(all[3]!, d), 'About 2 h 50 min, a lighter week'); assert.equal(p.weekSaid(all[10]!, d), 'About 2 h 20 min, the week of Spring sportive'); assert.equal(p.weekSaid({ ...all[0]!, minutes: 0 }, d), 'Nothing planned');
  assert.equal(p.weeksSummary(all, d, TODAY), 'Eleven weeks to Spring sportive on 7 March, the longest 4 h 40 min.');
});
test('with no race there are eight weeks, and one to follow has all of its own', () => {
  const d = begin(), all = p.weeksOf(d, preview([{ minutes: 120, phase: 'base' }, { phase: 'base' }]), TODAY); assert.equal(all.length, 8); assert.equal(all[3]!.phase, 'easier'); assert.equal(all[7]!.phase, 'easier'); assert.equal(p.weeksSummary(all, d, TODAY), 'The next eight weeks, the longest 5 hours, with a lighter one every fourth.');
  const six = preview([{ phase: 'build' }, { phase: 'build' }, { phase: 'easier' }, { phase: 'build' }, { phase: 'build' }, { phase: 'taper', minutes: 90 }]), f = { ...d, is: 'follow' as const, follow: { id: 'ftp' as const, from: MONDAY } }, w = p.weeksOf(f, six, TODAY); assert.equal(w.length, 6); assert.ok(w.every((x) => x.chosen)); assert.equal(p.weeksSummary(w, f, TODAY), 'All six weeks of FTP builder, the longest 5 hours.');
  assert.deepEqual(p.weeksOf(d, preview(), TODAY).map((x) => x.minutes).slice(0, 2), [420, 420], 'with nothing to go by, it’s what they said they have');
  assert.equal(p.weeksSummary(p.weeksOf(f, preview([{}]), TODAY), f, TODAY), 'The one week that’s left of FTP builder, 5 hours.');
});
test('a race close by is only eased off for once it’s in, and that’s said', () => {
  const on = (n: number, more: object = {}) => p.closeSaid({ ...begin(), is: 'event', race: { ...begin().race, day: addDays(TODAY, n), name: 'Ten miles', ...more } }, [], TODAY);
  assert.equal(on(9), 'These days are from before Ten miles is in your plan. The ones nearest to it get easier once it is.'); assert.equal(on(40), null); assert.equal(on(9, { kind: 'run' }), null); assert.equal(p.closeSaid({ ...begin(), race: { ...begin().race, day: addDays(TODAY, 9) } }, [], TODAY), null);
  const there = { ...race, day: addDays(TODAY, 9) }; assert.equal(p.closeSaid(begin({ ...fitness, race: { ...fitness.race!, day: there.day, days: 9 } }, [there]), [there], TODAY), null, 'one that’s in already is in what InFlite answers');
});
test('another race that’s there already is eased off for, whatever else the plan is for', () => {
  const near = { ...race, id: 'rac_near', name: 'Ten miles', kind: 'tt' as const, day: '2027-02-07' }, d = begin(), said = (x: Partial<p.PlanDraft>, all: Race[]) => p.alsoSaid({ ...d, ...x }, all, TODAY); assert.equal(said({ is: 'hold' }, [race, near]), 'Ten miles on 7 February is in your races, so the plan eases off for it.'); assert.equal(said({ is: 'follow' }, [near]), 'Ten miles on 7 February is in your races, so the days beside it are easier.');
  assert.equal(said({ is: 'event', race: { ...d.race, day: '2027-05-16' } }, [near]), 'Ten miles on 7 February is in your races, so the plan eases off for it first.'); assert.equal(said({ is: 'event', race: { ...d.race, day: '2027-01-16' } }, [near]), null); assert.equal(said({ is: 'fitter' }, [{ ...near, kind: 'run' }, { ...near, day: '2026-12-01' }]), null); assert.equal(p.alsoSaid({ ...begin({ ...fitness, race: { ...fitness.race!, id: near.id } }, [near]), is: 'fitter' }, [near], TODAY), 'Ten miles on 7 February is in your races, so the plan eases off for it.', 'and so is the one it was for');
  assert.deepEqual(p.weeksOf({ ...d, is: 'hold' }, preview(), TODAY, [near]).map((w) => w.phase), ['base', 'base', 'base', 'easier', 'build', 'taper', 'race', 'easier']); assert.equal(p.weeksOf({ ...begin(fitness, [near]), is: 'hold' }, preview(), TODAY, [near])[6]!.phase, 'race', 'and the one it was for, now that it isn’t');
});
test('the first seven days, whatever’s on them', () => {
  const d = { ...begin(), is: 'event' as const, race: { ...begin().race, day: addDays(TODAY, 3), name: 'Ten miles' } }, days = p.firstDays(d, preview([], [session, tomorrow, { ...tomorrow, id: 'ses_run', sport: 'run' }, { ...tomorrow, id: 'far', day: addDays(TODAY, 7) }]), TODAY);
  assert.equal(days.length, 7); assert.deepEqual(days.map((x) => x.sessions.length), [1, 2, 0, 0, 0, 0, 0]); assert.deepEqual(days.map((x) => x.race), [null, null, null, 'Ten miles', null, null, null]); assert.equal(p.firstDays({ ...d, is: 'hold' }, preview(), TODAY)[3]!.race, null);
});
test('each answer as a line to change', () => {
  const rows = (d: p.PlanDraft) => p.answersOf(d, TODAY).map((a) => [a.step, a.title, a.detail]);
  assert.deepEqual(rows({ ...begin(fitness, [race]), run: true, swim: false }), [['for', 'Hills of the south', 'A sportive, Sunday 16 May'], ['when', '7 hours a week', 'Tuesday, Wednesday, Thursday, Saturday and Sunday'], ['lean', 'All-round', 'And a run']]);
  assert.deepEqual(rows({ ...begin(fresh), is: 'hold', days: [0, 0, 0, 0, 0, 0, 90], numbers: { ftp: '240', heart: '' }, level: 'none', aim: 'topend', run: true, swim: true }), [['for', 'Stay where you are', 'As fit as you are now'], ['when', '90 min a week', 'Sunday'], ['now', 'Hardly at all', 'How much you train now'], ['numbers', '240 watts', 'What you can hold for an hour'], ['lean', 'Short and hard', 'And a run and a swim']]);
  assert.deepEqual(rows({ ...begin(fresh), is: 'follow', follow: { id: '10k', from: '2026-12-28' } }), [['for', 'First 10k', 'From Monday 28 December to Sunday 21 February'], ['numbers', 'No numbers yet', 'InFlite works them out as you go']]); assert.equal(p.answersOf({ ...begin(), run: false, swim: false }, TODAY).at(-1)!.detail, 'A bit of everything'); assert.equal(p.answersOf({ ...begin(), days: [60, 60, 60, 60, 60, 60, 60] }, TODAY)[1]!.detail, 'Every day');
});
test('nothing here is counted in anything they choose, so it’s the same in all five', () => {
  const all = () => { const d = { ...begin(fresh), is: 'event' as const, race: { ...begin().race, day: '2027-03-07', name: 'Ten miles' } }, w = p.weeksOf(d, preview([{}, {}]), TODAY); return [p.raceSaid(d, TODAY), p.daysSaid(d.days), w.map((x) => p.weekSaid(x, d)), p.weeksSummary(w, d, TODAY), p.answersOf(d, TODAY), p.FOLLOW]; }, was = all();
  for (const u of [{ temp: 'f' }, { speed: 'mph' }, { rain: 'in' }, { distance: 'mi' }, { pressure: 'inhg' }] as Partial<Units>[]) { units.value = { ...METRIC, ...u }; assert.deepEqual(all(), was, JSON.stringify(u)); }
});
