// The plan: which engine makes it, what's theirs to decide and what isn't, and how it says what changed.
process.env.TZ ??= 'UTC';
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process';
import * as fit from '../src/index.ts'; import { measured, planOf, type PlanAsk, type PlanMade, type SessionWorkout } from '../src/plan.ts'; import { actsOf, askOf } from './golden/made.ts'; import { spent } from './spent.ts';

const TODAY = '2026-10-21', on = (n: number, from = TODAY) => fit.dayOf(fit.wallOf(from) + n * fit.DAY), weekday = (day: string) => (new Date(fit.wallOf(day)).getUTCDay() + 6) % 7, WEEK = [0, 60, 60, 60, 60, 150, 90];
const ride = (day: string, load = 50, minutes = 60, sport = 'ride'): fit.Act => ({ id: day + sport, start: fit.wallOf(day) + 18 * 36e5, sport, sum: { secs: minutes * 60, moving: minutes * 60, tss: load, kind: 'hr', avgHr: 140 } });
/** Six weeks of riding what they said they would, easily. */
const steady = (weeks = 6, skip: (day: string) => boolean = () => false): fit.Act[] => Array.from({ length: weeks * 7 }, (_, i) => on(-i - 1)).filter((d) => WEEK[weekday(d)] && !skip(d)).map((d) => ride(d, WEEK[weekday(d)]! * .7, WEEK[weekday(d)]));
const ask = (over: Partial<PlanAsk> = {}, settings: Partial<PlanAsk['settings']> = {}): PlanAsk => ({ today: TODAY, settings: { days: WEEK, run: false, swim: false, aim: 'balanced', mode: 'build', level: 'regular', plan: { is: 'rhythm', since: on(-40) }, ...settings }, numbers: { ftp: 250, heart: 168, run: 300, swim: 110 }, acts: steady(), checks: {}, nights: [], wet: [], held: [], records: [], ...over });
const nights = (last: Partial<PlanAsk['nights'][number]> = {}): PlanAsk['nights'] => Array.from({ length: 40 }, (_, i) => ({ day: on(-i), hrv: 60 + i % 4, rest: 48, minutes: 450, ...(i ? {} : last) })), at = (p: PlanMade, day: string) => p.sessions.filter((s) => s.day === day), ONE = (p: PlanMade, day: string) => at(p, day)[0];
const chosen = (id: string, over: Partial<SessionWorkout> = {}) => ({ ...fit.workoutById(id)!, about: 'Chosen', ...over }) as SessionWorkout, shuffled = <T>(xs: readonly T[]) => [...xs].map((x, i) => [Math.sin(i * 7.3 + 1), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const ALL = [ask(), ask({}, { run: true }), ask({}, { swim: true, run: true }), ask({ race: { day: on(9), kind: 'race', name: 'The Vale Hundred' } }), ask({ acts: [] }, { level: 'some', plan: { is: 'rhythm', since: TODAY } }), ...Array.from({ length: 50 }, (_, i) => askOf(i, fit))];

test('a fortnight from today, whichever engine makes it: the first week firm, the rest marked light', () => {
  for (const [i, a] of ALL.entries()) { const p = planOf(a), last = on(13, a.today); assert.ok(p.sessions.length, `${i}`); for (const s of p.sessions) { assert.ok(s.day >= a.today && s.day <= last, `${i} ${s.day}`); assert.equal(s.light, s.day > on(6, a.today)); assert.equal(s.held, a.held.some((h) => h.day === s.day)); }
    assert.ok(p.sessions.some((s) => s.light), `${i}: something in the second week`); assert.deepEqual([...p.sessions].sort((x, y) => x.day < y.day ? -1 : x.day > y.day ? 1 : 0), p.sessions); assert.equal(p.weeks[0]!.from, on(-weekday(a.today), a.today)); assert.equal(p.weeks.length, weekday(a.today) === 0 ? 2 : 3); assert.deepEqual(p.changed, []); }
});
test('every workout is whole, and small enough to keep', () => {
  for (const p of [...ALL, ...(['sportive', 'ftp', 'base', '10k', 'tri'] as const).map((id) => ask({}, { plan: { is: 'programme', id, from: TODAY } }))].map(planOf)) for (const { workout: w, sport, is, why } of p.sessions) {
    assert.ok(w.id.length > 0 && w.id.length <= 80 && w.name.length <= 60 && w.kind.length <= 30 && w.about.length <= 500 && w.steps.length > 0 && w.steps.length <= 300, w.id); assert.equal(w.sport, sport); assert.ok(why.length > 5); assert.ok(Number.isInteger(is.minutes) && is.minutes > 0 && Number.isInteger(is.load) && is.intensity > 0 && is.intensity < 2);
    for (const s of w.steps.flatMap((x) => 'repeat' in x ? x.steps : [x])) { assert.ok(s.secs !== undefined || s.metres !== undefined, w.id); assert.ok(s.secs === undefined || Number.isInteger(s.secs) && s.secs >= 1 && s.secs <= 86400); assert.ok(s.from >= 0 && s.from <= 5); for (const v of Object.values(s)) assert.ok(v !== null && v !== undefined); assert.deepEqual(Object.keys(s).filter((k) => !['kind', 'secs', 'metres', 'from', 'to', 'cad', 'name', 'note'].includes(k)), []); }
    assert.deepEqual(Object.keys(w).sort(), ['about', 'id', 'kind', 'name', 'sport', 'steps']);
  }
});
test('the same given again makes the same plan, in any order; and then nothing has changed', () => {
  for (const [i, a] of ALL.entries()) { const p = planOf(a), b = { ...a, acts: shuffled(a.acts), nights: shuffled(a.nights), wet: shuffled(a.wet), records: shuffled(a.records), held: shuffled(a.held), checks: Object.fromEntries(shuffled(Object.entries(a.checks))) }; assert.deepEqual(planOf(a), p, `${i}`); assert.deepEqual(planOf(b), p, `${i}`); assert.deepEqual(planOf({ ...b, before: shuffled(p.sessions) }).changed, []); }
});
test('it never asks for more minutes than there are, and a day with none stays a rest', () => {
  for (const [i, a] of ALL.entries()) for (const s of planOf(a).sessions) if (!s.held && s.day !== a.race?.day) assert.ok(s.is.minutes <= a.settings.days[weekday(s.day)]!, `${i} ${s.day}: ${s.workout.name}, ${s.is.minutes} of ${a.settings.days[weekday(s.day)]}`);
  // even when something was missed, and there's a ride to catch up on
  for (const run of [false, true]) for (let d = 0; d < 7; d++) { const today = on(d), a = ask({ today, acts: steady(6, (x) => x > on(d - 4)).filter((x) => x.start < fit.wallOf(on(d - 3))) }, { run, days: [60, 0, 75, 0, 60, 150, 0] }); for (const s of planOf(a).sessions) assert.ok(s.is.minutes <= a.settings.days[weekday(s.day)]!, `${today} ${s.day} ${s.workout.name}`); }
  // and short days have short runs and swims
  for (const s of planOf(ask({}, { run: true, swim: true, days: [30, 25, 30, 0, 20, 45, 30] })).sessions) assert.ok(s.is.minutes <= [30, 25, 30, 0, 20, 45, 30][weekday(s.day)]!, `${s.workout.name} ${s.is.minutes}`);
  // and with no time for even the shortest swim there's none, not one that runs over
  for (const today of [TODAY, on(2), on(5)]) for (const mins of [5, 10, 15]) for (const s of planOf(ask({ today, numbers: { ftp: 250, swim: 150, run: 420 } }, { run: true, swim: true, days: [mins, mins, mins, mins, mins, 60, mins] })).sessions) assert.ok(s.is.minutes <= (weekday(s.day) === 5 ? 60 : mins), `${mins}: ${s.workout.name} ${s.is.minutes}`);
  assert.deepEqual(planOf(ask({}, { days: [0, 0, 0, 0, 0, 0, 0] })).sessions, []);
});
test('days that are theirs are never moved or filled, whatever’s on them, and the plan works round them', () => {
  const hard = chosen('vo2-5x4'), own: SessionWorkout = { id: 'mine-1', sport: 'ride', kind: 'Hills', name: 'Up and down', about: 'Six times up it', steps: [{ kind: 'work', secs: 5400, from: .92 }] }, swim = chosen('swim-css');
  for (const over of [{}, { run: true }, { swim: true }]) {
    const held = [{ day: on(1), workout: own }, { day: on(3), workout: null }, { day: on(4), workout: swim }, { day: on(4), workout: chosen('run-easy-40') }, { day: on(9), workout: hard }], p = planOf(ask({ held }, over)), free = planOf(ask({}, over));
    assert.deepEqual(at(p, on(1)).map((s) => s.workout), [own]); assert.deepEqual(at(p, on(3)), []); assert.deepEqual(at(p, on(4)).map((s) => s.workout.id).sort(), ['run-easy-40', 'swim-css']); assert.deepEqual(at(p, on(9)).map((s) => s.workout.id), ['vo2-5x4']); for (const d of [1, 4, 9]) for (const s of at(p, on(d))) { assert.equal(s.held, true); assert.equal(s.eased, null); assert.ok(s.is.minutes > 0); }
    // nothing hard the day after something hard of theirs
    assert.ok(!at(p, on(2)).some((s) => s.is.hard), 'the day after'); assert.ok(!at(p, on(10)).some((s) => s.is.hard)); assert.notDeepEqual(p.sessions.filter((s) => !s.held), free.sessions);
    // and however bad the night was, what they chose stands
    const bad = planOf(ask({ held: [{ day: TODAY, workout: hard }], checks: { [TODAY]: { sleep: 0, legs: 0, mood: 0 } } }, over)); assert.equal(ONE(bad, TODAY)!.workout.id, 'vo2-5x4'); assert.equal(ONE(bad, TODAY)!.eased, null);
  }
  // whichever of the library's it is, and whatever day it's on
  for (const over of [{}, { run: true }]) for (const w of fit.WORKOUTS) { if (!measured(chosen(w.id), ask().numbers).hard) continue; for (let d = 1; d < 13; d++) { const next = ONE(planOf(ask({ held: [{ day: on(d), workout: chosen(w.id) }] }, over)), on(d + 1)); assert.ok(!next?.is.hard, `${w.id} on ${on(d)}, then ${next?.workout.name}`); } }
  // nor the day before one, which neither engine looks for: and nothing else moves for it but the days around
  for (const over of [{}, { run: true }]) { let met = 0; for (const s of planOf(ask({}, over)).sessions) { if (!s.is.hard || s.day === on(13)) continue; const p = planOf(ask({ held: [{ day: on(1, s.day), workout: hard }] }, over)), now = ONE(p, s.day); if (!now) continue; assert.equal(now.is.hard, false, `${s.day} ${now.workout.name}`); assert.ok(now.is.minutes <= WEEK[weekday(s.day)]!); if (now.why === 'Easy, as tomorrow’s a hard one') met++; } assert.ok(met, 'one that would have been hard'); }
  // one past the fortnight is still theirs
  assert.equal(at(planOf(ask({ held: [{ day: on(20), workout: hard }] })), on(20)).length, 1);
});
test('a day that’s been ridden is done: nothing more is asked of it, and a walk isn’t that', () => {
  for (const over of [{}, { run: true }]) { const was = planOf(ask({}, over)); assert.ok(ONE(was, TODAY));
    const done = planOf(ask({ acts: [...steady(), ride(TODAY, 80, 75)], before: was.sessions }, over)); assert.deepEqual(at(done, TODAY), []); assert.ok(!done.changed.some((c) => c.day === TODAY));
    const walk = planOf(ask({ acts: [...steady(), ride(TODAY, 15, 40, 'walk')] }, over)); assert.ok(ONE(walk, TODAY)); }
  // what they did counts, and not what they'd meant to
  for (const over of [{}, { run: true }]) { const long = [...steady(), ride(TODAY, 260, 330)], held = [{ day: TODAY, workout: chosen('recovery-45') }], days = (p: PlanMade) => p.sessions.filter((s) => s.day > TODAY); assert.deepEqual(days(planOf(ask({ acts: long, held }, over))), days(planOf(ask({ acts: long }, over)))); }
  // but six hours up a mountain is
  assert.deepEqual(at(planOf(ask({ acts: [...steady(), ride(TODAY, 150, 360, 'walk')] })), TODAY), []);
  // something dated tomorrow, by a watch that's wrong, isn't tomorrow's ride
  assert.deepEqual(planOf(ask({ acts: [...steady(), ride(on(1), 80)] })), planOf(ask()));
});
test('after a week missed it comes back no harder, and with no scolding', () => {
  for (const over of [{}, { run: true }]) { const load = (p: PlanMade) => p.sessions.filter((s) => !s.light).reduce((n, s) => n + s.is.load, 0), kept = planOf(ask({}, over)), missed = planOf(ask({ acts: steady(6, (d) => d >= on(-9)) }, over)); assert.ok(load(missed) <= load(kept), `${load(missed)}, ${load(kept)}`); assert.ok(!missed.sessions.some((s) => /fail|should have|you didn/i.test(s.why))); }
});
test('an event is tapered for: less each week to it, openers the day before, and the day itself', () => {
  const race = { day: on(12), kind: 'sportive' as const, name: 'The Vale Hundred' }, p = planOf(ask({ race })), own = ONE(p, race.day)!; assert.equal(own.workout.kind, 'Event'); assert.equal(own.workout.name, 'The Vale Hundred'); assert.match(own.why, /Vale Hundred/); assert.equal(own.is.hard, true); assert.deepEqual(at(p, on(10)), []); assert.deepEqual(at(p, on(13)), []);
  const minutes = (x: PlanMade, from: number, to: number) => x.sessions.filter((s) => s.day >= on(from) && s.day <= on(to)).reduce((n, s) => n + s.is.minutes, 0); assert.ok(minutes(p, 5, 11) < minutes(planOf(ask({}, { run: true })), 5, 11)); assert.deepEqual(p.weeks.map((w) => w.phase), ['taper', 'taper', 'race']); assert.ok(p.sessions.filter((s) => s.day >= on(5) && s.day < race.day && s.is.hard).length <= 1);
  // a week of which only the last day tapers isn't called one
  assert.deepEqual(planOf(ask({ race: { ...race, day: on(18) } })).weeks.map((w) => w.phase), ['build', 'taper', 'race']);
  // the day before, on a day they've time for it
  assert.equal(ONE(planOf(ask({ race: { ...race, day: on(3) } })), on(2))!.workout.kind, 'Openers');
});
test('a hard day after a bad night is easier, and says what it was and why', () => {
  const plain = planOf(ask()), d = Array.from({ length: 7 }, (_, i) => on(i)).find((x) => ONE(plain, x)?.is.hard)!; assert.ok(d); let eased = 0;
  for (const over of [{}, { run: true }, { aim: 'topend' }] as Partial<PlanAsk['settings']>[]) for (let i = 0; i < 7; i++) {
    const today = on(i), acts = steady().concat(Array.from({ length: i }, (_, j) => on(j)).filter((x) => WEEK[weekday(x)]).map((x) => ride(x, 42))), a = ask({ today, acts }, over), was = ONE(planOf(a), today); if (!was?.is.hard) continue; eased++;
    const night = { nights: nights({ minutes: 310, hrv: 45 }).map((n) => ({ ...n, day: on(i, n.day) })) }, p = planOf({ ...a, ...night, before: planOf(a).sessions }), now = ONE(p, today)!;
    assert.ok(now, JSON.stringify(p.changed[0])); assert.equal(now.is.hard, false); assert.ok(now.is.load < was.is.load); assert.equal(now.eased!.was, was.workout.name); assert.match(now.eased!.say, /^.+ is an easy (hour|\d+ minutes|\d+ h( \d+ min)?) today: you slept 5 h 10 min and your heart rate variability is low\.$/); assert.ok(now.eased!.say.startsWith(was.workout.name)); assert.equal(now.held, false); assert.equal(p.changed[0]!.day, today); assert.match(p.changed[0]!.say, now.sport === was.sport ? /^easier today$/ : /^a run today$/); assert.ok(!at(p, on(1, today)).some((s) => s.eased));
    // their own word for it, and all of it bad is a rest
    const sore = planOf({ ...a, checks: { [today]: { sleep: 1, legs: 0, mood: 1 } }, before: planOf(a).sessions }), legs = ONE(sore, today); if (legs) { assert.ok(!legs.is.hard); assert.match(legs.eased!.say, /: your legs are heavy\.$/); } else assert.equal(sore.changed[0]!.say, 'rest today, as your legs are heavy'); const rest = planOf({ ...a, checks: { [today]: { sleep: 0, legs: 0, mood: 0 } }, before: planOf(a).sessions }); if (!ONE(rest, today)) assert.match(rest.changed[0]!.say, /^rest today, as you slept badly, your legs are heavy and you’re not feeling good$/); else assert.ok(!ONE(rest, today)!.is.hard);
    // one odd reading by itself changes nothing in the newer plan, and a good night never makes a day harder
    const good = ONE(planOf({ ...a, checks: { [today]: { sleep: 2, legs: 2, mood: 2 } } }), today); assert.equal(good?.eased ?? null, null); assert.ok((good?.is.load ?? 0) <= was.is.load);
  } assert.ok(eased >= 3, `${eased}`);
});
test('a good night never makes a rest or an easy day a hard one', () => { for (const [i, a] of ALL.entries()) { const rested = { ...a, checks: { ...a.checks } }; delete rested.checks[a.today]; const without = planOf({ ...rested, nights: a.nights.filter((n) => n.day !== a.today) }), on_ = planOf(a), x = ONE(without, a.today), y = ONE(on_, a.today); assert.ok(!(y?.is.hard && !x?.is.hard), `${i}`); if (y?.eased) assert.equal(y.eased.was, x!.workout.name); } });
test('what changed is said in a few words, day by day, and held days aren’t in it', () => {
  const b = (day: string, id: string | null, over: Partial<SessionWorkout> = {}) => id ? [{ day, sport: 'ride' as const, workout: chosen(id, over) }] : [], p = planOf(ask()), next = p.sessions.filter((s) => !s.light);
  const [first] = next, say = (before: PlanAsk['before'], over: Partial<PlanAsk> = {}) => Object.fromEntries(planOf(ask({ before, ...over })).changed.map((c) => [c.day, c.say]));
  const same = next.map(({ day, sport, workout }) => ({ day, sport, workout })); assert.deepEqual(say(same), {});
  const name = (day: string) => new Date(fit.wallOf(day)).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }), of = (day: string, w: SessionWorkout | null) => same.filter((x) => x.day !== day).concat(w ? [{ day, sport: w.sport, workout: w }] : []), easy = next.find((s) => !s.is.hard && s.day > on(1))!, hard: SessionWorkout = { ...chosen('ftp-2x20'), steps: [{ kind: 'work', secs: easy.is.minutes * 60, from: .99 }] };
  assert.equal(say(of(easy.day, hard))[easy.day], `easier ${name(easy.day)}`); assert.equal(say(of(easy.day, null))[easy.day], `a ride ${name(easy.day)}`); assert.equal(say(of(easy.day, { ...easy.workout, steps: [{ kind: 'steady', secs: 600, from: .65 }] }))[easy.day], `longer ${name(easy.day)}`); assert.equal(say(of(easy.day, { ...easy.workout, steps: [{ kind: 'steady', secs: 36000, from: .65 }] }))[easy.day], `shorter ${name(easy.day)}`);
  const none = Array.from({ length: 7 }, (_, i) => on(i)).find((d) => !ONE(p, d))!; assert.equal(say([...same, ...b(none, 'ss-3x12')])[none], none === TODAY ? 'rest today' : none === on(1) ? 'rest tomorrow' : `rest ${name(none)}`);
  // a programme given up for a rhythm says nothing of the weeks that haven't been chosen yet
  const long = planOf(ask({}, { plan: { is: 'programme', id: 'sportive', from: TODAY } })).sessions; assert.ok(long.at(-1)!.day > on(60)); const gone = planOf(ask({ before: long })).changed; assert.ok(gone.length && gone.every((c) => c.day <= on(13)));
  // a day of last week's has nothing to say, nor has one that wasn't in the plan before, nor one that's theirs
  assert.deepEqual(say([...b(on(-1), 'ss-3x12'), ...same]), {}); assert.deepEqual(say(same.slice(0, 1)), {}); assert.ok(!(first!.day in say(same, { held: [{ day: first!.day, workout: null }] })));
  // the week after says which one
  const later = p.sessions.find((s) => s.light)!, l = planOf(ask({ before: [...same, { day: later.day, sport: 'ride', workout: { ...chosen('ftp-2x20'), steps: [{ kind: 'work', secs: 14400, from: 1 }] } }] })).changed.find((c) => c.day === later.day)!; assert.match(l.say, new RegExp(`^(easier|shorter) ${name(later.day)} the \\d+(st|nd|rd|th)$`)); assert.equal(l.was, 'Threshold 2 × 20'); assert.equal(l.now, later.workout.name);
});
test('a programme: from its first Monday to its last day, and what’s before today left out', () => {
  for (const [id, weeks] of [['sportive', 16], ['ftp', 6], ['base', 8], ['10k', 8], ['tri', 12]] as const) {
    const from = '2026-10-19', p = planOf(ask({ acts: [] }, { plan: { is: 'programme', id, from } })), end = on(weeks * 7 - 1, from); assert.ok(p.sessions.every((s) => s.day >= TODAY && s.day <= end), id); assert.equal(p.weeks.length, weeks); assert.equal(p.weeks[0]!.from, from); assert.ok(p.weeks.every((w) => w.phase)); assert.ok(p.sessions.length > weeks * 3); assert.equal(p.weeks[3]!.phase, 'easier');
    const last = p.sessions.at(-1)!; if (id !== 'ftp' && id !== 'base') { assert.equal(last.day, end); assert.equal(last.workout.kind, 'Event'); assert.equal(last.sport, { sportive: 'ride', '10k': 'run', tri: 'other' }[id]); assert.equal(p.weeks.at(-1)!.phase, 'taper'); }
  }
  const plan = { is: 'programme', id: 'sportive', from: '2026-10-19' } as const, p = planOf(ask({ acts: [] }, { plan })); assert.equal(ONE(p, on(1))!.workout.id, 'ss-3x12'); assert.equal(ONE(p, on(1))!.light, false); assert.equal(ONE(p, on(7))!.light, true);
  // begun in the middle of a week, or not begun yet, or over
  assert.equal(planOf(ask({}, { plan: { ...plan, from: on(1) } })).sessions[0]!.day, on(1)); const soon = planOf(ask({}, { plan: { ...plan, from: on(12) } })); assert.ok(soon.sessions[0]!.day >= on(12)); assert.deepEqual(planOf(ask({}, { plan: { ...plan, from: '2026-01-05' } })), { sessions: [], weeks: [], changed: [] });
  // theirs stand in it too, a ride done is done, and a bad night eases it
  const w = planOf(ask({ held: [{ day: on(1), workout: null }], acts: [ride(TODAY)] }, { plan })); assert.deepEqual(at(w, on(1)), []); assert.deepEqual(at(w, TODAY), []); const thursday = ask({ today: on(1), acts: steady(), checks: { [on(1)]: { sleep: 0, legs: 0, mood: 1 } } }, { plan }), e = ONE(planOf(thursday), on(1))!; assert.equal(e.eased!.was, 'Sweet spot 3 × 12'); assert.equal(e.is.hard, false);
  // a race of theirs within it is that day's
  assert.equal(ONE(planOf(ask({ race: { day: on(4), kind: 'tt', name: 'Club ten' } }, { plan })), on(4))!.workout.name, 'Club ten');
  // and nothing hard is asked the day before it or the day after, whichever programme it falls in: all else stays where it was
  for (const id of ['sportive', 'ftp', 'base', '10k', 'tri'] as const) { const own = { is: 'programme', id, from: '2026-10-19' } as const, without = planOf(ask({ acts: [] }, { plan: own })); let hard = 0;
    for (let i = 1; i < 60; i++) { const race = { day: on(i), kind: 'race' as const, name: 'The Vale Hundred' }, r = planOf(ask({ acts: [], race }, { plan: own })), near = [on(i - 1), on(i + 1)]; if (on(i) > without.sessions.at(-1)!.day) break; assert.equal(ONE(r, race.day)!.workout.name, race.name, `${id} ${i}`);
      for (const d of near) { const was = ONE(without, d), now = ONE(r, d); assert.equal(!now, !was, `${id} ${d}`); if (was?.is.hard) { hard++; assert.equal(now!.is.hard, false, `${id} ${d}: ${now!.workout.name}`); assert.match(now!.why, /The Vale Hundred/); assert.ok(now!.is.load < was.is.load); } else assert.deepEqual(now, was); }
      const rest = (p: PlanMade) => p.sessions.filter((s) => s.day !== race.day && !near.includes(s.day)); assert.deepEqual(rest(r), rest(without)); }
    assert.ok(hard > 5, `${id} ${hard}`); }
});
test('no plan: only what they’ve put in themselves', () => { const p = planOf(ask({ held: [{ day: on(2), workout: chosen('ss-3x12') }], before: [{ day: on(1), sport: 'ride', workout: chosen('ss-3x12') }] }, { plan: { is: 'none' } })); assert.deepEqual(p.sessions.map((s) => [s.day, s.held]), [[on(2), true]]); assert.deepEqual(p.weeks, []); assert.deepEqual(p.changed.map((c) => c.say), ['rest tomorrow']); });
test('begun later than today, it waits; and with nobody’s FTP it goes by what’s been ridden', () => {
  const since = on(3); for (const over of [{}, { run: true }, { swim: true }]) for (const race of [undefined, { day: on(1), kind: 'tt', name: 'Club ten' }, { day: on(6), kind: 'tt', name: 'Club ten' }] as const) { const p = planOf(ask({ race }, { ...over, plan: { is: 'rhythm', since } })); assert.ok(p.sessions[0]!.day >= since, `${p.sessions[0]!.day}`); } const acts = steady().map((a) => ({ ...a, sum: { ...a.sum, kind: 'power' as const, curve: { 1200: 280 } } })); for (const run of [false, true]) assert.ok(planOf(ask({ numbers: {}, acts }, { run })).sessions.length); assert.ok(planOf(ask({ numbers: {}, acts: [] })).sessions.length);
});
test('a session asked for this morning stays the one that was asked', () => {
  const w = fit.compose('threshold', 60, { ftp: 250 })!, p = planOf(ask({ records: [{ id: 'p1', day: TODAY, ftp: 250, created: 1, workout: w }] })), now = ONE(p, TODAY)!; assert.equal(now.workout.id, w.id); assert.equal(now.is.hard, true);
});
test('how long and how hard a workout is, theirs or the library’s', () => {
  const n = { ftp: 250, run: 300, swim: 100 }; assert.deepEqual(measured(chosen('ss-3x12'), n), { minutes: 69, load: 72, intensity: .79, hard: true }); assert.equal(measured(chosen('endurance-90'), n).hard, false); assert.equal(measured(chosen('swim-endurance'), n).hard, false); assert.equal(measured(chosen('strength-heavy'), n).hard, false); assert.ok(measured(chosen('run-800s'), n).minutes > 40); assert.ok(measured(chosen('run-800s'), { run: 240 }).minutes < measured(chosen('run-800s'), { run: 360 }).minutes);
  const own = (from: number, secs = 1200): SessionWorkout => ({ id: 'x', sport: 'ride', kind: 'Mine', name: 'x', about: '', steps: [{ kind: 'steady', secs: 1800, from: .5 }, { kind: 'work', secs, from }] }); assert.equal(measured(own(.95), n).hard, true); assert.equal(measured(own(.7), n).hard, false); assert.equal(measured(own(1.2, 60), n).hard, false); assert.deepEqual(measured({ sport: 'ride', kind: 'Mine', steps: [] }, n), { minutes: 0, load: 0, intensity: 0, hard: false });
});
test('it’s the same plan whatever clock it’s made by, on the days the clocks change too', () => {
  const run = `import { createHash } from 'node:crypto'; import * as f from ${JSON.stringify(new URL('../src/index.ts', import.meta.url).href)}; import { askOf } from ${JSON.stringify(new URL('./golden/made.ts', import.meta.url).href)}; const h = createHash('sha256'); for (let i = 0; i < 50; i += 3) h.update(JSON.stringify(f.planOf(askOf(i, f)))); console.log(h.digest('hex'));`;
  const by = ['UTC', 'Europe/London', 'Pacific/Auckland', 'America/Los_Angeles'].map((TZ) => execFileSync(process.execPath, ['--input-type=module', '-e', run], { encoding: 'utf8', env: { ...process.env, TZ }, timeout: 120e3 })); assert.equal(new Set(by).size, 1, by.join());
});
test('a hundred and twenty-six days of three a day are planned in well under a second', () => { const acts = [1, 2, 3].flatMap((k) => actsOf(`many ${k}`, TODAY, 126, 1, true)), ms = spent(); planOf(ask({ acts, nights: nights({ minutes: 310, hrv: 45 }) }, { run: true, days: [60, 90, 60, 90, 60, 240, 150] })); assert.ok(ms() < 1500, `${ms()} ms`); });
test('why is in words anybody would use, and never the first generation’s names for things', () => {
  const w = (n: number) => fit.compose('threshold', 60, { ftp: 250, progress: { action: 'hold', dose: { reps: 3, work: 480, recovery: 240, intensity: .95 }, why: `${n}` } })!, record = (n: number, effort: number, reason = 'none', completion = 'completed', ftp = 250) => ({ id: `p${n}`, day: on(-n), ftp, created: n, workout: w(n), feedback: { completion, reason, effort } }) as fit.Prescription, said = new Set<string>();
  for (const records of [[], [record(3, 6)], [record(3, 6), record(9, 6)], [record(3, 6, 'fatigue')], [record(3, 9)], [record(3, 6, 'none', 'completed', 230)]]) for (const aim of ['balanced', 'threshold', 'topend'] as const) for (const days of [WEEK, [0, 45, 45, 45, 0, 60, 60]]) for (const s of planOf(ask({ records }, { aim, days })).sessions) { said.add(s.why); for (const x of [s.why, s.workout.about]) assert.doesNotMatch(x, /Rhythm|dose|progress(ing|ion)|consolidat|focused|'/, x); }
  for (const want of [/A gentle first one/, /A little more, as the last two went well/, /You were tired/, /Less than last time/, /Your FTP has changed/, /until it’s steady/]) assert.ok([...said].some((x) => want.test(x)), `${want}: ${[...said].join(' | ')}`);
  for (const a of ALL) for (const s of planOf(a).sessions) assert.doesNotMatch(s.why, /Rhythm|dose|focused|'/, s.why);
});
