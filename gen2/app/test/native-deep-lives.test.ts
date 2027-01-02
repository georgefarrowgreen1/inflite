// The rebuilt pages for lives that aren't like the one they were drawn with: somebody back after months off, by heart rate alone, with a great many rides, out twice in a day, or who reads miles. Each of these was once told something that wasn't so, or was harder on them than it need be. Nobody in them is real.
import assert from 'node:assert/strict'; import { afterEach, test } from 'node:test';
import type { FitActivity, FitBrief, Review, Session, YearReview } from '@inflite/contract';
import { activity, answers, year as base, yesterday } from './fit-answers.ts'; import { isPaper } from './native-good.ts'; import { isDeep } from './native-deep-good.ts';
import { activityPaper } from '../src/native/activity-paper.ts'; import { timeAbout } from '../src/native/deep-bits.ts'; import { effortsPaper } from '../src/native/deep-efforts.ts'; import { explorePaper } from '../src/native/deep-explore.ts'; import { heartDayPaper, type HeartDay } from '../src/native/deep-heart.ts'; import { powerPaper, recordsPaper, type Kept } from '../src/native/deep-power.ts'; import { trainingPaper, type Trained } from '../src/native/deep-training.ts'; import { yearPaper, type Yeared } from '../src/native/deep-year.ts';
import type { Paper, Row } from '../src/native/paper.ts'; import type { Deep, DeepFacts, DeepSay } from '../src/native/parts-deep.ts'; import { METRIC, units } from '../src/parts/words.ts'; import { usualWeek, type Week } from '../src/screens/fitness/says.ts';

const TODAY = '2026-12-24', MON = '2026-12-21', day = (from: string, n: number) => new Date(Date.parse(from) + n * 864e5).toISOString().slice(0, 10), good = (p: object): Paper => { const x = { at: '/fitness/progress', ...p } as Paper; isPaper(x); isDeep(x); return x; }, part = <T,>(p: Paper, id: string) => p.parts.find((x) => x.id === id) as unknown as T, rows = (p: Paper, id: string): Row[] => { const x = p.parts.find((y) => y.id === id); return x?.k === 'list' ? x.rows : []; };
afterEach(() => { units.value = METRIC; });

/* ---- training ---- */
const week = (n: number, minutes: number, o: Partial<Week> = {}): Week => ({ from: day(MON, n * 7), minutes, distance: minutes * 420, climb: 0, load: minutes, count: minutes ? 3 : 0, ...o }), trained = (weeks: Week[], o: Partial<Trained> = {}) => good(trainingPaper({ got: { ...answers['fitness.progress'], weeks }, row: 0, plan: [], today: TODAY, notes: [], ...o })), none = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => week(from + i, 0));
test('somebody back after months off isn’t told it’s their first week', () => {
  // (the weeks begin at the first they ever did, so ones with nothing in them at the start mean there was something before)
  const back = part<Deep>(trained([...none(-51, -1), week(0, 45)]), 'training'); assert.equal(back.title, 'Your first week back'); assert.equal(back.stops.length, 1); assert.equal(part<Deep>(trained([week(0, 45)]), 'training').title, 'This is your first week');
});
test('what’s usual since they began again says since when', () => {
  const d = part<Deep>(trained([...none(-51, -9), ...Array.from({ length: 8 }, (_, i) => week(i - 8, 180)), week(0, 60)]), 'training'); assert.equal(d.stops.length, 9); assert.equal(d.title, 'About 3 hours a week'); assert.match(d.text!, /^Since you started again in October\./);
  const few = part<Deep>(trained([...none(-51, -3), week(-2, 90), week(-1, 120), week(0, 0)]), 'training'); assert.match(few.text!, /^Since you started again in December\./);
});
test('a week or two off at the start of the half year changes neither the picture nor the web’s figure', () => {
  const weeks = [week(-30, 300), ...none(-29, -24), ...Array.from({ length: 23 }, (_, i) => week(i - 23, 60 + i * 20)), week(0, 60)], last = weeks.slice(-26), d = part<Deep>(trained(weeks), 'training'), n = usualWeek(last, TODAY)!; assert.ok(last[0]!.count === 0 && last[1]!.count === 0); assert.equal(d.stops.length, 26); assert.equal(d.title, `About ${timeAbout(n)} a week`); assert.doesNotMatch(d.text ?? '', /started again/);
});
test('how hard it’s been never asks for more that’s hard, by power or by heart', () => {
  const easy = { heart: [3000, 7000, 0, 0, 0] as never, power: undefined }, mid = { power: [0, 4000, 5000, 1000, 0, 0, 0] as never }; for (const o of [easy, mid]) { const d = part<Deep>(trained(Array.from({ length: 27 }, (_, i) => week(i - 26, 170, o))), 'training'); assert.ok(d.text); assert.doesNotMatch(d.text, /harder|bring your fitness on/); } assert.equal(part<Deep>(trained(Array.from({ length: 27 }, (_, i) => week(i - 26, 170, easy))), 'training').text, 'Nearly all of it’s easy.');
});
test('sessions they chose to leave aren’t “missed”, and no weeks in a row isn’t a big nought', () => {
  const all = Array.from({ length: 10 }, (_, i) => ({ ...yesterday, id: `s${i}`, day: day(TODAY, -12 + i), state: i === 2 ? 'skipped' : i === 5 ? 'missed' : 'done' }) as Session), p = trained(Array.from({ length: 27 }, (_, i) => week(i - 26, i < 24 ? 170 : 0)), { plan: all }), its = part<DeepFacts>(p, 'row').items; assert.equal(its.find((x) => x.id === 'plan')!.text, '2 not done'); assert.ok(its.every((x) => x.value !== '0')); assert.equal(part<DeepSay>(p, 'run').text, 'Two or more in a week starts a run of weeks.');
});

/* ---- the year ---- */
const KM = [465, 495, 630, 645, 765, 780, 840, 720, 645, 525, 390, 330], review = (year: number, km: number[]): YearReview => ({ ...base, year, count: 20, dist: 1e6, ascent: 1e4, secs: km.reduce((n, k) => n + k * 158, 0), months: km.map((k) => k * 158) }), yeared = (o: Partial<Yeared>) => good(yearPaper({ year: 2026, of: { year: null, lastYear: null, sofar: true }, figures: 'lost', by: 'time', years: [2026, 2025], zone: 'Europe/London', today: '2026-06-10', notes: [], ...o }));
test('the year before is only known as far as the same day, where all of its activities couldn’t be had', () => {
  const upto = KM.map((k, i) => i < 5 ? k : i === 5 ? 200 : 0), d = part<Deep>(yeared({ of: { year: review(2026, upto), lastYear: review(2025, upto), sofar: true } }), 'year'), june = d.stops[5]!, aug = d.stops[7]!; assert.match(june.text!, /by this day last June\.$/); assert.doesNotMatch(june.text!, /in all of/);
  assert.equal(aug.text, 'Still to come.'); assert.equal(aug.values[1], null); assert.equal(aug.figs[1], ''); assert.doesNotMatch(aug.said, /nothing/); assert.match(d.stops[0]!.said, /the year before/);
  // (with nothing by this day there may have been something after it)
  assert.match(part<Deep>(yeared({ of: { year: review(2026, upto), lastYear: review(2025, upto.map((k, i) => i < 5 ? k : 0)), sofar: true } }), 'year').stops[5]!.text!, /^There was nothing by this day last June\.$/);
  // (a year that's over is known whole)
  assert.match(part<Deep>(yeared({ today: '2027-03-01', of: { year: review(2026, KM), lastYear: review(2025, KM), sofar: false } }), 'year').stops[7]!.said, /and .* the year before/);
});

/* ---- records, power and explore ---- */
const kept = (o: Partial<Kept>) => part<DeepSay>(good(recordsPaper({ sport: 'run', sports: ['ride'], since: 'year', records: { ...answers['fitness.records'], bests: [], longest: null, highest: null, hardest: null }, today: TODAY, notes: [], ...o })), 'none').text!;
test('somebody who’s never run isn’t told that all time has the rest', () => { assert.equal(kept({}), 'They’re kept from your first run that’s recorded.'); assert.match(kept({ sports: ['ride', 'run'] }), /All time has the rest/); });
test('a mile and a marathon are said as they’d be in a sentence', () => {
  const at = (n: number, value: number) => ({ at: n, value, id: 'itm_run', day: '2026-12-01' }), run = (curve: ReturnType<typeof at>[], before: ReturnType<typeof at>[]) => good(powerPaper({ sport: 'run', sports: ['run'], over: '12m', got: { ...answers['fitness.progress'], curve, before, model: null, was: null } as never, records: { ...answers['fitness.records'], bests: curve.map((b) => ({ ...b, kind: 'fast' as const, name: '' })) } as never, names: new Map(), today: TODAY, notes: [] }));
  for (const [far, as] of [[1609, 'a mile'], [21_097, 'a half marathon'], [42_195, 'a marathon']] as const) { const p = run([at(far, far / 3)], [at(far, far / 2.9)]); assert.ok(part<Deep>(p, 'power').title.endsWith(` over ${as}`)); assert.equal(part<DeepSay>(p, 'better').title, `Better than before over ${as}`); assert.equal(rows(p, 'more')[0]!.title, `Best ever over ${as}`); }
  assert.match(part<Deep>(run([at(42_195, 14_000)], []), 'power').title, /^A marathon in /);
});
const line = (i: number) => ({ id: `itm_${i}`, day: day(TODAY, i * 3 - 120), title: 'River loop', minutes: 60 + i, load: 50 + i, distance: 30_000 + i * 900, climb: 300 + i * 10, work: 600 + i, power: 180 + i, share: .7, heart: 140 + i % 9, cadence: 88 });
test('what’s read out of a picture is in the units they read, and not the name of the figure', () => {
  const unit = (show: string) => { const d = part<Deep>(good(explorePaper({ all: Array.from({ length: 40 }, (_, i) => line(i)), sport: 'ride', sports: ['ride'], query: { show }, today: TODAY, known: TODAY, notes: [] }).paper), ID); return d.scale.unit; }; assert.deepEqual(['distance', 'climb', 'time', 'work', 'power', 'share', 'heart', 'cadence'].map(unit), ['kilometres', 'metres', 'hours', 'kilojoules', 'watts', 'percent', 'beats a minute', 'turns a minute']);
  units.value = { ...METRIC, distance: 'mi' }; assert.deepEqual(['distance', 'climb'].map(unit), ['miles', 'feet']); const of = { year: review(2026, KM), lastYear: null, sofar: false }, figures = { now: KM.map((k, i) => ({ day: `2026-${String(i + 1).padStart(2, '0')}-02`, minutes: 60, distance: k * 1000, climb: 1000 })), last: [] }, by = (b: 'distance' | 'climb') => part<Deep>(yeared({ today: '2027-02-01', of, figures, by: b }), 'year').scale;
  assert.deepEqual(by('distance'), { low: 0, high: 522, unit: 'miles' }); assert.deepEqual(by('climb'), { low: 0, high: 3280.8, unit: 'feet' });
});
const ID = (good(explorePaper({ all: Array.from({ length: 40 }, (_, i) => line(i)), sport: 'ride', sports: ['ride'], query: {}, today: TODAY, known: TODAY, notes: [] }).paper).parts.find((x) => (x as { k: string }).k === 'deep') as { id: string }).id;

/* ---- the heart, and what they did ---- */
test('a heart that hasn’t settled after the last of two sessions isn’t said to have', () => {
  const beats = Array.from({ length: 72 }, (_, i) => { const mid = i < 28 ? 53 : i >= 32 && i < 36 ? 140 : i === 36 ? 88 : i >= 64 ? 138 : 63 + i % 3; return [i, 8, mid - 5, mid, mid + 5] as [number, number, number, number, number]; }), d: HeartDay['d'] = { ...answers['fitness.heart'], day: TODAY, beats, hrv: [], first: '2026-12-04', last: TODAY }, ride = (id: string, starts: string) => ({ id, title: 'River loop', starts, day: TODAY, minutes: 60 }) as FitBrief, of = (did: FitBrief[]) => part<Deep>(good({ at: '/fitness/heart', ...heartDayPaper({ d, day: TODAY, today: TODAY, zone: 'Europe/London', did, fit: undefined as never, lately: null, last: null, online: true, notes: [] }) }), 'heart').title;
  const morning = ride('itm_a', '2026-12-24T08:00:00Z'); assert.equal(of([morning]), 'Settled after your session'); assert.notEqual(of([morning, ride('itm_b', '2026-12-24T16:00:00Z')]), 'Settled after your session');
});
test('some over and some under is said as that, and not as none held', () => {
  const work = (n: number, actual: number, status: string) => ({ index: n, name: null, kind: 'work', rep: [n + 1, 4], plannedSeconds: 300, plannedMetres: null, start: n * 300, end: (n + 1) * 300, recordedSeconds: 300, actual, measuredSeconds: 300, target: { average: 240 }, status }), title = (...of: [number, string][]) => part<Deep>(good(effortsPaper({ a: { ...answers['fitness.activity'], session: { ...(answers['fitness.activity'] as FitActivity).session!, review: { metric: 'power', alignment: 'elapsed', plannedSeconds: 1200, recordedSeconds: 1200, reason: null, intervals: of.map(([w, s], n) => work(n, w, s)) } as unknown as Review } } as FitActivity, each: null, effort: null, move: null, today: TODAY, online: true, busy: false, notes: [] })), 'efforts').title;
  const over: [number, string] = [270, 'above-target'], under: [number, string] = [210, 'below-target'], on: [number, string] = [241, 'on-target']; assert.equal(title(over, under, over, under), 'Some over what was asked, and some under'); assert.equal(title(over, under), 'One over what was asked, and one under'); assert.equal(title(over, on, on, under), 'Two of four held');
});
test('every lap of a long ride is there, now that there’s no other page with them on', () => {
  const laps = Array.from({ length: 130 }, (_, i) => ({ ...activity.laps[0]!, n: i + 1 })), a = { ...activity, laps } as FitActivity, of = (more?: object) => rows(good({ at: '/fitness/activities/itm_loop', ...activityPaper({ a, lanes: null, way: null, lane: '', zones: 'power', after: undefined, kept: false, has: true, fixed: null, twin: false, strava: false, online: true, busy: false, today: TODAY, zone: 'UTC', notes: [], at: '/fitness/activities/itm_loop', ...(more ? { more } : {}) } as never).paper }), 'laps').length;
  assert.equal(of({ got: true, kit: null, route: null, ftp: null, before: [] }), 130); assert.equal(of(), 60, 'an older app gets what it did');
});

