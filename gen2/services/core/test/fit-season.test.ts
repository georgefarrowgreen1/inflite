// The year: where they are, where it's going, what a change would do, and what happens when they're away, ill or hurt.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import type { Season, Stretch } from '@inflite/contract';
import { addDays } from '../src/views/when.ts'; import { MON, RHYTHM, done, planned } from './fit-stage.ts'; import { tom } from './scene.ts';
type S = Awaited<ReturnType<typeof planned>>;
const race = (s: S, id: string, name: string, n: number, more: object = {}) => s.call('races.set', { params: { id }, body: { revision: 0, name, kind: 'sportive', day: addDays(MON, n), ...more } }), season = async (s: S) => (await s.call<{ season: Season }>('season.get')).season, tryIt = (s: S, body: object): Promise<{ season: Season; says: string[]; days?: number[] }> => s.call('season.try', { body });
/** Three rides a week for as long as anyone would need. */
const going = async (weeks = 20) => { const s = await planned(); await done(s, Array.from({ length: weeks }, (_, w) => [[-6, 60, 45], [-4, 60, 50], [-2, 120, 95], [-1, 90, 65]].map(([n, m, load]) => ({ day: addDays(MON, n! - w * 7), secs: m! * 60, load: load! }))).flat()); await s.set(RHYTHM); return s; };

test('with nothing at all there’s still a year, from the level they gave, and it says to add a race', async () => {
  const s = await planned(), y = await season(s); assert.equal(y.guessed, true); assert.deepEqual([y.title, y.say, y.races, y.past, y.breaks], ['Your year', 'Add a race, and your plan builds to it.', [], [], []]); assert.ok(y.weeks.length > 30); assert.ok(y.from < MON && y.to > addDays(MON, 270)); assert.equal(y.fitness, 25);
});
test('what’s been and what’s to come, joined up, with the races on it', async () => {
  const s = await going(); await s.set({ days: [60, 60, 0, 90, 0, 180, 120] }); await race(s, 'rac_main', 'Summit 160', 90); await race(s, 'rac_some', 'Spring 10K', 40, { kind: 'run', matters: 'some' }); const y = await season(s);
  assert.equal(y.title, '90 days to Summit 160', 'the one it’s all for, and not the one on the way'); assert.match(y.say, /^You’re on time/); assert.equal(y.guessed, false); assert.ok(y.past.length > 5 && y.past.every((w, i) => !i || w.from === addDays(y.past[i - 1]!.from, 7))); assert.equal(y.past.at(-1)!.load, 255); assert.equal(y.weeks[0]!.from, MON); assert.ok(Math.abs(y.weeks[0]!.fitness - y.past.at(-1)!.fitness) < 6, `${y.weeks[0]!.fitness} after ${y.past.at(-1)!.fitness}`);
  const [some, main] = y.races; assert.deepEqual([some!.id, main!.id, main!.days, main!.matters], ['rac_some', 'rac_main', 90, 'main']); assert.ok(main!.fitness > y.fitness && main!.low <= main!.fitness && main!.high >= main!.fitness && main!.taper >= 8); assert.ok(some!.taper < main!.taper);
  // (nobody else's)
  assert.deepEqual((await s.call<{ season: Season }>('season.get', {}, tom)).season.races, []);
});
test('this week has what’s been done in it once', async () => {
  const s = await going(); s.to(addDays(MON, 2), '20:00'); await done(s, [{ day: addDays(MON, 1), secs: 3600, load: 50 }, { day: addDays(MON, 2), secs: 3600, load: 40 }]); const y = await season(s); assert.ok(y.weeks[0]!.load >= 90 && y.weeks[0]!.load < 420, `${y.weeks[0]!.load}`); assert.ok(y.weeks[0]!.minutes >= 120 && y.weeks[0]!.minutes <= 480, `${y.weeks[0]!.minutes}`);
});
test('trying a thing says what it would do, and changes nothing', async () => {
  const s = await going(); await race(s, 'rac_main', 'Summit 160', 100); const before = await s.whole();
  const r = await tryIt(s, { do: 'race', name: 'Harbour Half', kind: 'run', day: addDays(MON, 200), matters: 'main' }); assert.equal(r.season.title, 'Yes, there’s room for it'); assert.match(r.season.say, /^Harbour Half on 21 May.*, fourteen weeks after Summit 160\.$|^Harbour Half on 21 May.*14 weeks after Summit 160\.$/); assert.ok(r.season.races.some((x) => x.id === 'new')); assert.ok(r.says.length);
  assert.equal((await tryIt(s, { do: 'race', name: 'Too near', kind: 'sportive', day: addDays(MON, 107), matters: 'main' })).season.title, 'You could, but not for both'); assert.equal((await tryIt(s, { do: 'race', name: 'Soon', kind: 'sportive', day: addDays(MON, 10), matters: 'main' })).season.title, 'You could, but it’s soon');
  const w = await tryIt(s, { do: 'break', kind: 'away', from: addDays(MON, 28), to: addDays(MON, 34), name: 'Lisbon' }); assert.equal(w.season.title, 'You’d still make it'); assert.match(w.season.say, /^Nothing at all from 30 November to 6 December\.$/); assert.ok(w.season.races[0]!.fitness <= (await season(s)).races[0]!.fitness); assert.ok(w.season.breaks.some((b) => b.name === 'Lisbon'));
  assert.equal((await tryIt(s, { do: 'break', kind: 'away', from: addDays(MON, 95), to: addDays(MON, 105) })).season.title, 'You’d miss Summit 160');
  const d = await tryIt(s, { do: 'day' }); assert.equal(d.days!.filter((m) => m > 0).length, 5); assert.ok(d.season.hours > (await season(s)).hours); assert.match(d.says[0]!, /^Two rest days a week, not three$/); assert.equal(await s.whole(), before); await assert.rejects(tryIt(s, { do: 'race', name: 'x', kind: 'run', day: addDays(MON, -3), matters: 'main' }), /still to come/);
});
test('ill, and the days empty: better again, and they come back in steps', async () => {
  const s = await going(); await s.call('plan.again', {}).catch(() => {}); const hard = async () => (await s.get()).sessions.filter((x) => x.state === 'planned'); await s.tick(); const had = await hard(); assert.ok(had.length > 5);
  const put = (body: object, id = 'brk_cold'): Promise<{ stretch: Stretch; changed: string | null }> => s.call('breaks.set', { params: { id }, body }), { stretch } = await put({ revision: 0, kind: 'ill', from: MON, worse: true }); assert.equal(stretch.revision, 1); const ill = (await hard()).filter((x) => x.day < addDays(MON, 3)); assert.deepEqual(ill, []);
  assert.equal((await s.call<{ today: { off: Stretch } }>('fitness.get')).today.off.kind, 'ill'); assert.equal((await season(s)).say, 'Get better first. The plan waits for you.');
  // sent twice it's as it was; from an old look it's refused
  assert.equal((await put({ revision: 0, kind: 'ill', from: MON, worse: true })).changed, null); await assert.rejects(put({ revision: 0, kind: 'ill', from: addDays(MON, -1) }), /edited on another device/);
  s.to(addDays(MON, 3)); await put({ revision: 1, kind: 'ill', worse: true, from: MON, to: addDays(MON, 2) }); assert.equal((await s.call<{ today: { off: Stretch | null } }>('fitness.get')).today.off, null); const back = await hard(); assert.ok(back.length, 'there are days again'); const first = back[0]!; assert.ok(first.is.load < 60, `the first is easy: ${first.is.load}`);
  await s.call('breaks.remove', { params: { id: 'brk_cold' } }); assert.equal((await season(s)).breaks.length, 0);
});
test('what can’t be is said, and nobody touches another’s', async () => {
  const s = await planned(), put = (body: object, who?: typeof tom) => s.call('breaks.set', { params: { id: 'brk_a' }, body: { revision: 0, ...body } }, who); await assert.rejects(put({ kind: 'away', from: MON }), /which day it’s until/); await assert.rejects(put({ kind: 'away', from: MON, to: addDays(MON, -1) }), /ends before it begins/); await assert.rejects(put({ kind: 'ill', from: addDays(MON, 4) }), /hasn’t come yet/); await assert.rejects(put({ kind: 'busy', from: MON, to: addDays(MON, 900) }), /year and a half/);
  await put({ kind: 'away', from: MON, to: addDays(MON, 6), name: 'Lisbon' }); await assert.rejects(put({ kind: 'away', from: MON, to: addDays(MON, 6) }, tom), /taken/); await assert.rejects(s.call('breaks.remove', { params: { id: 'brk_a' } }, tom), /isn’t here/); assert.equal((await season(s)).breaks[0]!.name, 'Lisbon');
});
test('after one: what it gave, and what it was the best of', async () => {
  const s = await going(8), ids = await done(s, [{ day: MON, time: '06:00', secs: 5400, load: 90 }]), put = (item: string, day: string, value: number) => s.run("INSERT INTO fit_bests (item, account, sport, day, kind, at, value) VALUES (?1, 'acc_ada', 'ride', ?2, 'power', 300, ?3)", item, day, value), all = await s.rows<{ item: string; day: string }>("SELECT item, day FROM fit_activities WHERE account = 'acc_ada' AND day < ?1", MON);
  for (const [i, a] of all.entries()) await put(a.item, a.day, 220 + i % 20); await put(ids[0]!, MON, 298); const a = await s.call<{ gained: number; best: { say: string; value: number } | null; race: null }>('fitness.after', { params: { id: ids[0]! } }); assert.ok(a.gained > .5 && a.gained < 3, `${a.gained}`); assert.deepEqual([a.best!.say, a.best!.value, a.race], ['Your strongest five minutes yet', 298, null]); await assert.rejects(s.call('fitness.after', { params: { id: ids[0]! } }, tom));
});
test('nothing measured it, but they said how hard it was: that’s its load, until they take it back', async () => {
  const s = await going(4), [id] = await done(s, [{ day: MON, time: '06:00', secs: 3600, load: 45, how: 'time' }]), change = (body: object) => s.call('fitness.change', { params: { id: id! }, body: { version: 0, ...body } }), at = async () => (await s.rows<{ load: number; how: string }>('SELECT load, how FROM fit_activities WHERE item = ?1', id!))[0]!, version = async () => (await s.item(id!))!.version;
  await s.run("UPDATE fit_activities SET wrote = '{\"load\":45}' WHERE item = ?1", id!); await change({ version: await version(), effort: 9 }); const hard = await at(); assert.equal(hard.how, 'given'); assert.ok(hard.load > 60, `hard ${hard.load}`); assert.equal((await s.item(id!))!.d.load, hard.load, 'and the diary says the same'); await change({ version: await version(), effort: 3 }); const easy = await at(); assert.ok(easy.load < 50 && easy.load > 10, `${easy.load}`);
  // (one that was measured keeps what was measured, whatever they say)
  const [sure] = await done(s, [{ day: MON, time: '12:00', secs: 3600, load: 70, how: 'power' }]); await s.run("UPDATE fit_activities SET wrote = '{\"load\":70}' WHERE item = ?1", sure!); await s.call('fitness.change', { params: { id: sure! }, body: { version: (await s.item(sure!))!.version, effort: 10 } }); assert.deepEqual({ ...(await s.rows('SELECT load, how FROM fit_activities WHERE item = ?1', sure!))[0] }, { load: 70, how: 'power' });
});
test('a 10K on the way gets its easy days, and the plan still builds to the one that matters', async () => {
  const s = await going(8); await race(s, 'rac_main', 'Summit 160', 60); await s.tick(); const hard = async () => (await s.get()).sessions.filter((x) => x.day >= addDays(MON, 3) && x.day < addDays(MON, 6)).reduce((n, x) => n + x.is.load, 0), was = await hard(); await race(s, 'rac_10k', 'Spring 10K', 6, { kind: 'run', matters: 'some' }); const all = (await s.get()).sessions; assert.ok(await hard() < was, `${await hard()} and not ${was}`); assert.ok(all.some((x) => x.why?.includes('before Spring 10K')), JSON.stringify(all.map((x) => x.why)));
});
