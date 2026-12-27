// Somebody with everything in the older Fitness, for the tests of going across and of coming back.
import type { Act } from '../../../tools/older/fitness.d.mts'; import { at, day, iso, stage, type Stage } from './carry-fit.ts';

export const five = async (s: Stage) => { const out: Act[] = []; for (const [i, id] of ['g101', 's102', 'i-103', 'g104', 'g105'].entries()) out.push(await s.ride(id, at(-2 - i * 3, 8), { name: `Ride ${i + 1}`, watts: 170 + i * 8, kind: (['fit', 'gpx', 'tcx'] as const)[i % 3] })); return out; };
/** Someone with everything: rides that 2.3 had already put in their diary, two services that had some of them too, a week planned, and all they'd set. */
export async function whole() {
  const s = await stage(), acts = await five(s); s.settle(); s.outings();
  await s.apply('gen1-fitness', acts.map(s.says1));
  // (Strava had the first by another number, and Garmin the second. The fourth is one nobody else has)
  await s.apply('strava', [s.says('9001', acts[0]!.start + 40e3, { title: 'Morning Ride' }), s.says('9002', at(-1, 18), { title: 'Commute home' })]); await s.apply('garmin', [s.says('8002', acts[1]!.start - 20e3, { title: 'Road Cycling' }), s.says('101', acts[0]!.start)]);
  await s.apply('apple-health', [s.night(day(-1), 'Slept 7 h 12 min', 'Resting heart rate 48\nHeart rate variability 62 ms'), s.night(day(-70), 'Slept 6 h', 'Resting heart rate 50')]);
  await s.apply('gen1-fitness', [s.plan(day(-1), 'Easy hour'), s.plan(day(0), 'Threshold'), s.plan(day(2), 'Up the steps', { data: { effort: 'Threshold' } }), s.plan(day(3), 'Endurance ride', { starts: at(3, 6, 30), ends: at(3, 7, 30) }), s.plan(day(5), 'Downland Hundred', { readonly: true, data: { effort: 'Event' } }),
    { type: 'activity', ref: 'offer:of1', title: 'Long loop with Tom', readonly: true, starts: iso(at(4, 8)), ends: iso(at(4, 10)), data: { sport: 'ride', planned: true } }, { type: 'activity', ref: 'offer:of2', title: 'Usual ride', readonly: true, starts: iso(at(6, 17, 30)), ends: iso(at(6, 18, 35)), data: { sport: 'ride', planned: true } }]);
  const by = async (source: string, ref: string) => (await s.items('source = ?1 AND ref = ?2', source, ref))[0]!;
  return { ...s, acts, by };
}
