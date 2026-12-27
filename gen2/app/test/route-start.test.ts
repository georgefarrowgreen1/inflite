// When to set off along a route: what each start would be like, which are best, and the words for it.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { AnswerOf } from '@inflite/contract'; import type { Line } from '@inflite/fit/route/line.ts'; import { spots } from '@inflite/fit/route/sample.ts';
import { instantOn, METRIC } from '../src/parts/words.ts';
import { bestOf, bestSaid, clashOf, comesInto, lookAt, partsOf, quarters, saidOf, windSaid, type Riding } from '../src/screens/fitness/routes/start.ts';

type Along = AnswerOf<'routes.along'>; type Hour = Along['spots'][number]['hours'][number];
const DAY = '2026-12-26', ZONE = 'Europe/London', at = (t: string) => Date.parse(instantOn(ZONE, DAY, t)), km = 1 / 111.195, out: Line = [[52, -1], [52 + 20 * km, -1]], loop: Line = [...out, [52, -1]];
const hours = (f: (h: number) => Partial<Hour> = () => ({})): Hour[] => Array.from({ length: 24 }, (_, h) => ({ time: `${String(h).padStart(2, '0')}:00`, at: instantOn(ZONE, DAY, `${String(h).padStart(2, '0')}:00`), temp: 6, rain: false, mm: 0, wind: 20, dir: 0, sky: 'cloud', label: 'Cloudy', ...f(h) }));
const riding = (line = loop, f?: (h: number) => Partial<Hour>, more: Partial<Riding> & { warnings?: Along['warnings'] } = {}): Riding => { const { warnings = [], ...rest } = more, all = spots(line); return { line, distance: line === out ? 20_000 : 40_000, minutes: 120, asked: all, busy: [], along: { day: DAY, zone: ZONE, until: '2027-01-01', updated: null, credit: '', spots: all.map(() => ({ rise: instantOn(ZONE, DAY, '08:06'), set: instantOn(ZONE, DAY, '15:56'), hours: hours(f) })), warnings }, ...rest }; };
const said = (r: Riding, t: string) => saidOf(r, lookAt(r, at(t)), METRIC);

test('the words come first: when, dry or not, how warm, when they’re back, and the wind for each part of it', () => {
  assert.equal(said(riding(), '09:00'), 'Leave at 09:00: dry, 6°, back by 11:00. A headwind of 20 km/h for the first 20 km, then behind you.'); assert.equal(said(riding(out), '09:00'), 'Leave at 09:00: dry, 6°, there by 11:00. A headwind of 20 km/h all the way.');
  assert.equal(said(riding(loop, (h) => ({ temp: h, dir: 180 })), '09:00'), 'Leave at 09:00: dry, 9° to 10°, back by 11:00. The wind’s behind you for the first 20 km, then a headwind of 20 km/h.'); assert.match(said(riding(out, () => ({ dir: 180 })), '09:00'), /The wind’s behind you all the way, 20 km\/h\.$/); assert.match(said(riding(loop, () => ({ dir: 90 })), '09:00'), /A crosswind of 20 km\/h all the way\.$/); assert.match(said(riding(loop, () => ({ wind: 5 })), '09:00'), /Little wind\.$/);
  assert.equal(said(riding(loop, () => ({ dir: undefined })), '09:00'), 'Leave at 09:00: dry, 6°, back by 11:00.');
});
test('rain says when: all the way, from, until, between, on and off, and only a chance of it', () => {
  const rain = (from: number, to: number) => riding(loop, (h) => h >= from && h < to ? { rain: true, mm: 1, chance: 80, sky: 'rain' } : { chance: 10 }), words = (r: Riding) => /Leave at 09:00: (.*), 6°/.exec(said(r, '09:00'))![1];
  assert.equal(words(rain(8, 14)), 'rain all the way'); assert.equal(words(rain(10, 14)), 'rain from 10:00'); assert.equal(words(rain(7, 10)), 'rain until 10:00'); const long = { ...rain(10, 11), minutes: 240 }; assert.equal(words(long), 'rain from 10:00 to 11:00'); assert.equal(words({ ...riding(loop, (h) => h % 2 ? { rain: true, sky: 'rain' } : {}), minutes: 300 }), 'rain on and off'); assert.equal(words(riding(loop, () => ({ chance: 45 }))), 'a 45% chance of rain'); for (const [n, a] of [[40, 'a'], [79, 'a'], [80, 'an'], [85, 'an'], [89, 'an'], [90, 'a'], [100, 'a']] as const) assert.equal(words(riding(loop, () => ({ chance: n }))), `${a} ${n}% chance of rain`); assert.equal(words(riding(loop, () => ({ rain: true, sky: 'snow' }))), 'snow all the way');
});
test('the wind for each part: no more than six, by the way it blows on someone riding it', () => {
  const [a, b, ...more] = partsOf(riding(), at('09:00')); assert.equal(more.length, 0); assert.deepEqual({ ...a, turn: Math.round(a!.turn) % 360 }, { from: 0, to: 20_000, is: 'against', turn: 180, speed: 20 }); assert.deepEqual({ ...b, turn: Math.round(b!.turn) % 360 }, { from: 20_000, to: 40_000, is: 'behind', turn: 0, speed: 20 });
  // (from their right, it blows to their left: a quarter of a turn back)
  const across = partsOf(riding(out, () => ({ dir: 90 })), at('09:00')); assert.deepEqual([across.length, across[0]!.is, Math.round(across[0]!.turn)], [1, 'across', 270]);
  const bends: Line = Array.from({ length: 60 }, (_, i) => [52 + (i % 4 < 2 ? 0 : 2) * km, -1 + Math.floor(i / 2) * 3 * km]), wild = partsOf({ ...riding(bends), distance: 200_000 }, at('09:00')); assert.ok(wild.length <= 6 && wild.length > 0); assert.equal(wild[0]!.from, 0); assert.ok(Math.abs(wild.at(-1)!.to - 200_000) < 2); wild.forEach((p, i) => { if (i) { assert.equal(p.from, wild[i - 1]!.to); assert.notEqual(p.is, wild[i - 1]!.is); } });
  assert.equal(windSaid([{ from: 0, to: 18_000, is: 'against', turn: 180, speed: 22 }, { from: 18_000, to: 30_000, is: 'across', turn: 90, speed: 20 }, { from: 30_000, to: 39_000, is: 'behind', turn: 0, speed: 20 }], METRIC), 'A headwind of 22 km/h for the first 18 km, then across, and behind you for the last 9 km.');
  assert.equal(windSaid([{ from: 0, to: 9000, is: 'behind', turn: 0, speed: 22 }, { from: 9000, to: 18_000, is: 'against', turn: 180, speed: 24 }, { from: 18_000, to: 30_000, is: 'across', turn: 90, speed: 20 }, { from: 30_000, to: 39_000, is: 'behind', turn: 0, speed: 20 }], METRIC), 'A headwind of 24 km/h for 9 km, from 9 km in. Behind you for 18 km.');
});
test('the times there are to leave: from first light to dusk, only from now on for today, and the ride’s own whatever it is', () => {
  const r = riding(), day = quarters(r, DAY, at('00:00') - 864e5); assert.deepEqual([day!.first, day!.last], ['07:45', '15:45']); assert.deepEqual(quarters(r, DAY, at('10:07')), { first: '10:15', last: '15:45' }); assert.equal(quarters(r, DAY, at('15:50')), null, 'no daylight left'); assert.deepEqual(quarters(r, DAY, at('06:00'), '18:10'), { first: '07:45', last: '18:15' }); assert.deepEqual(quarters(r, DAY, at('06:00'), '06:50'), { first: '06:45', last: '15:45' }); assert.deepEqual(quarters(r, DAY, at('12:00'), '09:00'), { first: '12:00', last: '15:45' }, 'but not one that’s been');
  const none = riding(); for (const s of none.along.spots) { delete s.rise; delete s.set; } assert.deepEqual(quarters(none, DAY, at('00:00')), { first: '06:00', last: '21:00' });
});
test('the best starts: warnings, dark, rain, gusts, something in the diary, then the wind on the way home', () => {
  const best = (r: Riding, near?: string) => bestOf(r, quarters(r, DAY, at('00:00'))!, near).map((l) => l.time), warned = (from: string, to: string, level: 'yellow' | 'red' = 'yellow'): Along['warnings'] => [{ id: 'w', title: 'Wind', level, from: instantOn(ZONE, DAY, from), to: instantOn(ZONE, DAY, to), areas: [] }];
  assert.deepEqual(best(riding()), ['10:00', '09:00', '11:00']); assert.deepEqual(best(riding(), '13:10'), ['13:15', '12:15', '11:15'], 'with nothing between them, the nearest to when they meant to go'); assert.equal(best(riding(loop, (h) => h < 11 ? { rain: true, mm: 1, sky: 'rain' } : {}))[0], '11:00'); assert.equal(best(riding(loop, (h) => h < 12 ? { gust: 60 } : { gust: 25 }))[0], '12:00');
  assert.ok(best(riding(loop, undefined, { warnings: warned('06:00', '12:00') })).every((t) => t >= '12:00')); assert.deepEqual(best(riding(loop, undefined, { warnings: warned('00:00', '23:59', 'red') })), [], 'none is a good time'); assert.ok(best(riding(loop, undefined, { minutes: 240 })).every((t) => t >= '08:15' && t <= '11:45'));
  const lunch = { at: at('12:00'), until: at('13:00'), title: 'Lunch with Sam' }, r = riding(loop, undefined, { busy: [lunch] }); assert.equal(best(r)[0], '10:00'); assert.equal(clashOf(r, lookAt(r, at('10:15')))?.title, 'Lunch with Sam'); assert.equal(clashOf(r, lookAt(r, at('10:00'))), undefined); assert.equal(best(riding(loop, (h) => ({ dir: h < 12 ? 180 : 0 })))[0], '11:00');
  assert.equal(best(riding(loop, (h) => h < 10 ? { rain: true, sky: 'rain' } : { rain: true, sky: 'rain' }))[0], '10:00', 'wet all day still has a least bad');
});
test('a best start in a few words, and a day that isn’t forecast yet', () => {
  const r = riding(), words = (x: Riding, t: string) => bestSaid(x, lookAt(x, at(t)), METRIC); assert.equal(words(r, '09:15'), '09:15, dry and the wind behind you home'); assert.equal(words(riding(out, () => ({ dir: 180 })), '09:15'), '09:15, dry and the wind behind you'); assert.equal(words(riding(loop, () => ({ dir: 180 })), '09:15'), '09:15, dry, with a headwind home'); assert.equal(words(riding(loop, () => ({ wind: 5, dir: 180 })), '09:15'), '09:15, dry with little wind'); assert.equal(words(riding(loop, () => ({ dir: 90, gust: 52 })), '09:15'), '09:15, dry, with gusts of 52 km/h'); assert.equal(words(riding(loop, () => ({ dir: 90 })), '09:15'), '09:15, dry');
  assert.equal(comesInto('2027-01-06', '2026-12-26', '2027-01-04'), '2026-12-28');
});
test('a ride that goes on past the forecast says so, and the light is known if any place along it says', () => {
  const r = { ...riding(), minutes: 300 }; assert.match(said(r, '20:00'), /^Leave at 20:00: dry, 6°, back by 01:00\. .* There’s no forecast for all of it\.$/); assert.doesNotMatch(said(r, '18:00'), /no forecast/);
  const s = riding(); for (const x of [s.along.spots[0]!, s.along.spots.at(-1)!]) { delete x.rise; delete x.set; x.hours = []; } assert.deepEqual(quarters(s, DAY, at('00:00')), { first: '07:45', last: '15:45' }); assert.equal(lookAt(s, at('14:30')).dark?.is, 'after');
});
test('the light: back after sunset, off before sunrise, and neither', () => {
  const r = riding(); assert.equal(lookAt(r, at('09:00')).dark, null); assert.deepEqual(lookAt(r, at('14:30')).dark, { is: 'after', at: '15:56' }); assert.deepEqual(lookAt(r, at('07:45')).dark, { is: 'before', at: '08:06' });
});
