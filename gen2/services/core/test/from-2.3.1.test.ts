// What 2.3.1 left in a diary, taken in by the switch: every kind of thing each service's connector there wrote, as it wrote it
// (from-2.3.1.json), so that no field of it is one these tests have never seen.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { beforeEach, test } from 'node:test'; import type { Actor } from '@inflite/contract';
import { newHere } from '../src/carry/fit-new.ts'; import { ctx } from './scene.ts'; import { at, pretend, stage, type Stage } from './carry-fit.ts';

beforeEach(() => pretend());
type Thing = { ref: string; title: string; starts?: string; allDay?: string; data: { sport: string; planned: boolean; done?: boolean; notes?: string } };
const left = JSON.parse(readFileSync(new URL('./from-2.3.1.json', import.meta.url), 'utf8')) as Record<'strava' | 'garmin' | 'wahoo' | 'gen1-fitness' | 'apple-health', Thing[]>, SERVICES = ['strava', 'garmin', 'wahoo', 'apple-health'] as const, slept = left['apple-health'].filter((x) => x.ref.startsWith('night:'));
const all = async (s: Stage, me: Actor) => (await s.core.ok(me, 'fitness.activities', { query: { limit: 100 } })).activities.map((a) => `${a.day.slice(8)} ${a.sport}`).sort();
const nights = async (s: Stage) => (await s.rows<{ day: string; rest: number | null; hrv: number | null; minutes: number | null }>("SELECT day, rest, hrv, minutes FROM fit_nights WHERE source = 'apple-health' ORDER BY day")).map((r) => [r.day.slice(8), r.minutes, r.rest, r.hrv]);
const inDiary = async (s: Stage) => (await s.alive()).filter((r) => r.all_day && !(JSON.parse(r.data) as { planned: boolean }).planned).map((r) => `${r.all_day!} ${r.title}`);
/** The 12th was sent as 46 minutes and nothing else, the 13th and 14th as one figure each. */
const NIGHTS = [['12', 46, null, null], ['13', null, null, 61], ['14', null, 50, null], ['15', 432, 53, 52]], DONE = ['05 walk', '06 other', '08 ride', '09 swim', '10 other', '11 strength', '12 other', '13 ride', '14 ride'];
const newcomer = async () => { const s = await stage('ada'), me = { ...s.me, gen1: undefined } as Actor; return { s, me, open: () => newHere(ctx(s.env, me, Date.now())) }; };

test('somebody new: each outing once, however many services said it, and each night a night', async () => {
  const { s, me, open } = await newcomer(); for (const c of SERVICES) await s.apply(c, left[c]); assert.equal((await inDiary(s)).length, 4);
  assert.equal(await open(), true); assert.deepEqual(await all(s, me), DONE); assert.deepEqual(await nights(s), NIGHTS); assert.deepEqual(await inDiary(s), []); assert.ok((await s.alive()).every((r) => r.source === 'inflite'));
  // (and all of it said again changes nothing, but for a night that's changed)
  for (const c of SERVICES) await s.apply(c, left[c]); assert.deepEqual(await all(s, me), DONE); assert.deepEqual(await nights(s), NIGHTS);
  await s.apply('apple-health', [s.night('2026-12-15', 'Slept 8 h 0 min', 'Resting heart rate 50')]); assert.deepEqual((await nights(s)).at(-1), ['15', 480, 50, 52]); assert.deepEqual(await all(s, me), DONE); assert.deepEqual(await inDiary(s), []);
});
test('somebody with the older one: the same, with the week it had planned', async () => {
  const s = await stage(); await s.ride('s9001', at(-2, 8), { secs: 3600 }); await s.ride('s9003', at(-4, 7), { secs: 2400, sport: 'other' as never }); await s.ride('g7006', at(-7, 7), { secs: 1800, sport: 'swim' as never }); await s.ride('lone-1', at(-9, 8), { secs: 5400 });
  for (const c of ['gen1-fitness', ...SERVICES] as const) await s.apply(c, left[c]); await s.until('here', 'on'); assert.deepEqual(await all(s, s.me), ['07 ride', ...DONE].sort()); assert.deepEqual(await inDiary(s), []); assert.deepEqual(await nights(s), NIGHTS);
  const titles = (await s.alive()).map((r) => r.title); for (const x of ['Sweet spot 3 × 12', 'Endurance 1 h 30', 'Easy run 40', 'Hill climb', 'Coast loop with Tom']) assert.equal(titles.filter((t) => t === x).length, 1, x);
});
test('while it’s still in the older one a night stays in the diary: 2.3.1’s own is known again, and one that’s sent again changes it; then it moves, once', async () => {
  const s = await stage(); await s.ride('i-1', at(-3, 8)); await s.apply('apple-health', slept); const was = await s.items("ref = 'night:2026-12-15'"); await s.apply('apple-health', slept); assert.deepEqual(await s.items("ref = 'night:2026-12-15'"), was);
  const fuller = { ...slept[0]!, title: 'Slept 7 h 30 min' }; await s.until('copy', 'checked'); await s.apply('apple-health', [fuller]); await s.apply('apple-health', [fuller, s.night('2026-12-16', 'Slept 6 h 5 min', '')]);
  assert.deepEqual((await inDiary(s)).sort(), ['2026-12-12 Slept 0 h 46 min', '2026-12-13 Last night', '2026-12-14 Last night', '2026-12-15 Slept 7 h 30 min', '2026-12-16 Slept 6 h 5 min']); assert.equal((await s.items("ref = 'night:2026-12-15'"))[0]!.id, was[0]!.id); assert.equal(await s.one('SELECT count(*) FROM fit_nights'), 0);
  await s.until('here', 'on'); assert.deepEqual(await nights(s), [...NIGHTS.slice(0, 3), ['15', 450, 53, 52], ['16', 365, null, null]]); assert.deepEqual(await inDiary(s), []); assert.deepEqual(await all(s, s.me), ['13 ride']);
});
test('one that’s sent in the very moment somebody new opens Fitness is a night there, whichever comes first', async () => {
  // (written to the diary after the last look for them, and before Fitness is said to be here)
  const a = await newcomer(), batch = a.s.db.batch.bind(a.s.db); let sent = false; const held = a.s.db.prepare.bind(a.s.db); let home = false; a.s.db.prepare = ((sql: string) => { if (/INSERT INTO homes/.test(sql)) home = true; return held(sql); }) as typeof held;
  a.s.db.batch = (async (x: D1PreparedStatement[]) => { if (home && !sent) { sent = true; await a.s.apply('apple-health', slept); } return batch(x); }) as typeof batch; assert.equal(await a.open(), true); assert.equal(sent, true); assert.deepEqual(await nights(a.s), NIGHTS); assert.deepEqual(await inDiary(a.s), []); assert.deepEqual(await all(a.s, a.me), []);
  // (and on its way to the diary when Fitness came)
  const b = await newcomer(), write = b.s.db.batch.bind(b.s.db); let opened = false; b.s.db.batch = (async (x: D1PreparedStatement[]) => { if (!opened) { opened = true; assert.equal(await b.open(), true); } return write(x); }) as typeof write;
  await b.s.apply('apple-health', slept); assert.equal(opened, true); assert.deepEqual(await nights(b.s), NIGHTS); assert.deepEqual(await inDiary(b.s), []); assert.deepEqual(await all(b.s, b.me), []);
});
