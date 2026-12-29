// The valley behind the app's own pages (../src/native/scene.ts): always the weather that's been forecast, and none at all when that isn't known. The places are made up.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { View } from '../src/parts/days.ts'; import { moonOn, type Fcast, type Hour } from '../src/parts/sky.ts'; import { addDays, instantOn } from '../src/parts/words.ts';
import { ofDay, ofForecast, sceneOf, skyOf, weekOf, worstOf } from '../src/native/scene.ts';
const ZONE = 'Europe/London', D = '2026-10-15', at = (t: string, d = D) => instantOn(ZONE, d, t), now = Date.parse(at('14:42'));
const hour = (n: number, o: Partial<Hour> = {}, d = D): Hour => { const time = `${String(n).padStart(2, '0')}:00`; return { time, at: at(time, d), temp: 11, rain: false, mm: 0, wind: 14, cloud: 40, see: 24, sky: 'part', label: 'Partly cloudy', ...o }; };
const day = (o: Partial<NonNullable<View['weather']>> = {}, date = D, hours = Array.from({ length: 24 }, (_, i) => hour(i, {}, date))): View => ({ date, zone: ZONE, moments: [], weather: { place: 'Home', hours, say: 'Dry all day.', day: { sky: 'part', high: 12, low: 6, sunrise: at('07:24', date), sunset: at('18:03', date) }, ...o } });

test('the sky is the hour it is now, on the clocks there', () => {
  const s = sceneOf(ofDay(day({ ground: -.4 }), now), 'shore', now)!; assert.deepEqual(s.now, { at: 14.67, cloud: .4, rain: 0, snow: 0, see: 24, wind: 14, temp: 11 }); assert.deepEqual([s.view, s.up, s.down, s.ground, s.month], ['shore', 7.4, 18.05, -.4, 9.45]);
  assert.deepEqual(s.hours!.map((h) => h.at), [14, 15, 16, 17, 18, 19, 20, 21, 22, 23], 'what’s left of today'); assert.equal(sceneOf(ofDay(day(), now), 'shore', Date.parse(at('23:20')))!.hours, undefined);
  assert.equal('ground' in sceneOf(ofDay(day(), now), 'shore', now)!, false);
});
test('there’s none without a forecast, with the weather hidden, or once it’s too old', () => {
  assert.equal(sceneOf(null, 'shore', now), undefined); assert.equal(sceneOf(ofDay({ ...day(), weather: null }, now), 'shore', now), undefined); assert.equal(sceneOf(ofDay(undefined, now), 'shore', now), undefined); assert.equal(sceneOf(ofDay(day({ hours: [hour(18)] }), now), 'shore', now), undefined, 'no hour of it is now');
  assert.ok(sceneOf(ofDay(day({ old: at('09:00') }), now), 'shore', now)); assert.equal(sceneOf(ofDay(day({ old: at('01:00') }), now), 'shore', now), undefined); assert.equal(sceneOf(ofDay(day(), now - 13 * 36e5), 'shore', now), undefined, 'nor when this device was told too long ago');
});
test('the picture never says another thing than the words', () => {
  assert.equal(skyOf(hour(9, { sky: 'sun', cloud: 80 })).cloud, .3); assert.equal(skyOf(hour(9, { sky: 'cloud', cloud: 10 })).cloud, .75); assert.deepEqual([skyOf(hour(9, { sky: 'rain', rain: true, mm: 1.6 })).rain, skyOf(hour(9, { sky: 'snow', rain: true, mm: .8 })).snow, skyOf(hour(9, { sky: 'snow', rain: true, mm: .8 })).rain], [1.6, .8, 0]);
  assert.equal(skyOf(hour(9, { sky: 'cloud', mm: .1 })).rain, 0, 'too little to say'); assert.equal(skyOf(hour(9, { sky: 'fog', see: 6 })).see, 1);
  // (an answer from before these were given)
  const { cloud: _, see: __, ...older } = hour(9, { sky: 'cloud' }); assert.deepEqual([skyOf(older).cloud, skyOf(older).see], [.9, 30]);
});
test('south of the equator the year’s the other way round, and a day with no sunrise has none', () => {
  assert.equal(sceneOf(ofDay(day(), now, -41), 'shore', now)!.month, 3.45); const d = day({ day: { sky: 'part', high: 1, low: -4 } }), s = sceneOf(ofDay(d, now, 71), 'shore', now)!; assert.deepEqual([s.up, s.down], [null, null]);
});
test('the moon is where it is in its month', () => {
  for (const d of ['2026-10-26', '2026-10-10', '2026-10-18']) { const t = Date.parse(`${d}T21:00:00Z`), m = sceneOf(ofDay(day({}, d), t), 'shore', t)!.moon; assert.ok(Math.abs((1 - Math.cos(m * 2 * Math.PI)) * 50 - moonOn(d).lit) < 3, d); }
});
test('a week is each day’s worst hour of daylight, and a day that isn’t known is a plain one', () => {
  const wet = day({}, addDays(D, 1), Array.from({ length: 24 }, (_, i) => hour(i, i === 3 ? { sky: 'storm', rain: true, mm: 9 } : i === 11 ? { sky: 'rain', rain: true, mm: 2.2 } : i === 15 ? { sky: 'rain', rain: true, mm: .6 } : {}, addDays(D, 1))));
  assert.deepEqual([worstOf(wet)!.at, worstOf(wet)!.rain], [11, 2.2], 'the storm was in the night'); assert.equal(worstOf({ ...day(), weather: null }), null);
  const week = weekOf('2026-10-12', [{ ...day({}, '2026-10-12'), weather: null }, day(), wet])!; assert.equal(week.length, 7); assert.deepEqual(week.map((x) => x.rain), [0, 0, 0, 0, 2.2, 0, 0]); assert.equal(week[0]!.wind, 0); assert.equal(weekOf('2026-10-12', [{ ...day(), weather: null }]), undefined);
  const s = sceneOf(ofDay(day(), now), 'shore', now, { days: week })!; assert.equal(s.days!.length, 7); assert.equal(s.hours, undefined);
});
test('and from a forecast for somewhere else', () => {
  const f = { zone: ZONE, lat: 54, lon: -2, updated: at('14:20'), ground: .3, hours: [hour(14), hour(15)], days: [{ date: D, high: 12, low: 6, mm: 0, wind: 20, sky: 'part', say: '', sunrise: at('07:24'), sunset: at('18:03') }] } as unknown as Fcast, s = sceneOf(ofForecast(f, now), 'bank', now)!;
  assert.deepEqual([s.up, s.ground, s.hours!.length], [7.4, .3, 2]); assert.equal(sceneOf(ofForecast(f, now + 864e5), 'bank', now + 864e5), undefined);
  const late = Date.parse(at('15:30')); assert.equal(sceneOf(ofForecast(f, late), 'low', now, { when: late })!.now.at, 15.5, 'or as it will be'); assert.equal(sceneOf(ofForecast(f, late), 'low', now + 13 * 36e5, { when: late }), undefined);
});
