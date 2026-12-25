// What Weather says and draws, worked out from a forecast: units, what a figure means, the next hours, sureness and warnings.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Item } from '@inflite/contract';
import { METRIC, asOf, airWord, chartOf, far, modelsSay, moonOn, radarSays, rainSays, soonSays, spanOf, speed, spotFrom, spotHref, sureSays, trendWord, unitsFrom, uvWord, warmth, wayOf, wet, whereIs, whileOn, windSays, type Day, type Fcast, type Hour, type Units } from '../src/parts/sky.ts';
import { scaleOf } from '../../packages/ui/src/more/weather-scale.ts';
const Z = 'Europe/London', T = '2026-12-21', at = (s: string) => Date.parse(`${s}:00Z`), iso = (t: number) => new Date(t).toISOString(), US: Units = { temp: 'f', speed: 'mph', rain: 'in', distance: 'mi', pressure: 'inhg' };
const hour = (i: number, x: Partial<Hour> = {}): Hour => { const t = at(`${T}T10:00`) + i * 36e5; return { time: iso(t).slice(11, 16), at: iso(t), temp: 8 + i % 5, rain: false, mm: 0, chance: 10, wind: 14, gust: 26, dir: 225, feels: 6 + i % 5, sky: 'cloud', label: 'Overcast', ...x }; };
const day = (date: string, x: Partial<Day> = {}): Day => ({ date, high: 12, low: 4, mm: 0, wind: 20, sky: 'cloud', say: 'Dry all day. High 12°.', ...x });
const sure = (level: 'high' | 'medium' | 'low', wetN = 0): NonNullable<Day['sure']> => ({ level, models: 7, wet: wetN, high: [10, 12] });
const fcast = (x: Partial<Fcast> = {}): Fcast => ({ place: 'Reading', lat: 51.45, lon: -.97, zone: Z, say: 'Dry.', why: 'Steady.', now: { temp: 11, feels: 9, wind: 14, sky: 'cloud', label: 'Overcast', humidity: 80 }, hours: Array.from({ length: 48 }, (_, i) => hour(i)), soon: [], days: [0, 1, 2, 3, 4].map((n) => day(iso(at(`${T}T12:00`) + n * 864e5).slice(0, 10))), air: null, sea: null, missing: [], warnings: [], checked: true, covered: true, updated: iso(at(`${T}T10:00`)), credit: 'x', ...x });

test('every figure in the units someone reads', () => {
  assert.deepEqual([warmth(-.4, METRIC), warmth(-3, METRIC), warmth(0, US), speed(100, US), wet(1.44, METRIC), wet(25.4, US), wet(.04, METRIC), wet(.1, US), wet(0, METRIC), wet(14.6, METRIC), far(24140, METRIC), far(1609, US), far(24140, US)], ['0°', '−3°', '32°', '62 mph', '1.4 mm', '1 in', 'under 0.1 mm', 'under 0.01 in', '0 mm', '15 mm', '24 km', '1 mile', '15 miles']);
  assert.deepEqual(unitsFrom('{"temp":"f","speed":"furlongs"}'), { ...METRIC, temp: 'f' }); assert.deepEqual([unitsFrom('{"speed":"mph"}').distance, unitsFrom('{"speed":"mph","distance":"km"}').distance], ['mi', 'km'], 'what was kept before there was a choice of distance went with the wind'); for (const bad of [null, 'null', '{', '3']) assert.deepEqual(unitsFrom(bad), METRIC);
});
test('what a figure means', () => {
  assert.deepEqual([wayOf(0), wayOf(359), wayOf(225), wayOf(-90)], ['the north', 'the north', 'the south-west', 'the west']); assert.equal(windSays({ wind: 14, dir: 225, gust: 26 }, METRIC), '14 km/h from the south-west, gusts of 26 km/h'); assert.equal(windSays({ wind: 14, gust: 15 }, METRIC), '14 km/h'); assert.equal(windSays({ wind: .2, dir: 1 }, METRIC), 'Calm');
  assert.deepEqual([uvWord(2.4), uvWord(2.6), uvWord(11), airWord(20), airWord(21), airWord(101), trendWord(.4), trendWord(-2), trendWord(5)], ['low', 'moderate', 'extreme', 'good', 'fair', 'extremely poor', 'steady', 'falling', 'rising fast']);
  assert.equal(moonOn('2026-12-24').name, 'Full moon'); assert.ok(moonOn('2026-12-24').lit > 97); assert.equal(moonOn('2026-12-09').name, 'New moon');
});
test('the next few hours: when it starts, when it stops, and nothing when it isn’t known', () => {
  const now = at(`${T}T10:05`), soon = (...mm: number[]) => mm.map((x, i) => { const t = at(`${T}T10:00`) + i * 9e5; return { at: iso(t), time: iso(t).slice(11, 16), mm: x }; }), says = (...mm: number[]) => soonSays(soon(...mm), now)?.say;
  assert.equal(says(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0), 'No rain forecast for the next 4 hours.'); assert.equal(says(.3, .3, 0, 0, 0), 'Rain for about 25 min, until 10:30.'); assert.equal(says(0, 0, .3, 0, .2, 0, 0), 'Rain in about 25 min, at 10:30, until 11:15.', 'a dry quarter doesn’t end it');
  assert.equal(says(0, 0, .3, .3), 'Rain in about 25 min, at 10:30.', 'nothing’s said about after what’s known'); assert.equal(says(.3, .3, .3, .3, .3, .3, .3, .3), 'Rain for the next 2 hours at least.'); assert.equal(says(.04, .04, 0), 'No rain forecast for the next hour.'); assert.equal(soonSays([], now), null); assert.equal(soonSays(soon(1, 1), now + 864e5), null);
  assert.equal(soonSays(soon(0, 1, 0, 0).map((s) => ({ ...s, snow: true })), now)!.say, 'Snow in about 10 min, at 10:15, until 10:30.');
});
test('what’s falling now is the radar’s to say, both ways, for a quarter of an hour and only for there', () => {
  const now = at(`${T}T10:05`), says = (radar: string, mm: number, x: Partial<Fcast> = {}, y = {}) => radarSays(fcast({ soon: [{ at: iso(at(`${T}T10:00`)), time: '10:00', mm }], ...x }), { lat: 51.45, lon: -.97, at: now, says: radar, ...y }, now)?.say ?? null, wet = 'The radar shows drizzle here now, which the forecast missed.', dry = 'The radar shows nothing falling here just now, though rain was forecast.';
  assert.equal(says('Drizzle here now.', 0), wet); assert.equal(says('Heavy rain here now.', 0), 'The radar shows heavy rain here now, which the forecast missed.'); for (const x of ['No rain within about 90 km.', 'Drizzle about 5 km to the north, moving east at about 20 km/h.']) { assert.equal(says(x, .4), dry); assert.equal(says(x, 0), null); } assert.equal(says('Drizzle here now.', .4), null);
  const wetNow = { ...fcast().now, sky: 'rain' as const }; assert.equal(says('No rain within about 90 km.', 0, { soon: [], now: wetNow }), dry, 'where it’s only known by the hour'); assert.equal(says('Drizzle here now.', 0, {}, { at: now - 16 * 6e4 }), null); assert.equal(says('Drizzle here now.', 0, {}, { lat: 52 }), null); assert.equal(radarSays(fcast(), null, now), null);
  const as = (x: Partial<Fcast>, radar: string) => { const r = radarSays(fcast({ soon: [], ...x }), { lat: 51.45, lon: -.97, at: now, says: radar }, now); return r && [r.label, r.sky]; }; assert.deepEqual(as({ now: wetNow }, 'No rain within about 90 km.'), ['Dry just now', 'cloud'], 'the few words above it agree'); assert.deepEqual(as({}, 'Drizzle here now.'), ['Drizzle', 'rain']); assert.deepEqual(as({}, 'Light snow here now.'), ['Light snow', 'snow']);
});
test('how sure it is, how far, and on what the models differ', () => {
  const days = (...l: ('high' | 'medium' | 'low')[]) => l.map((x, i) => day(iso(at(`${T}T12:00`) + i * 864e5).slice(0, 10), { sure: sure(x, 3) }));
  assert.deepEqual(sureSays(days('high', 'high', 'medium'), T, METRIC), { say: 'Quite sure as far as tomorrow, less so after that.', why: 'Wednesday: 3 of the 7 models have rain, and they put the high between 10° and 12°.' }); assert.equal(sureSays(days('low'), T, METRIC)!.say, 'Not sure yet about today.'); assert.equal(sureSays(days('high', 'high'), T, METRIC)!.say, 'Quite sure as far as tomorrow.'); assert.equal(sureSays([day(T)], T, METRIC), null);
  assert.equal(modelsSay({ ...sure('high'), high: [10.1, 10.4] }, METRIC), 'None of the 7 models has rain, and they put the high at 10°.');
});
test('a chart is read exactly, in words', () => {
  const hours = fcast().hours.map((h, i) => i === 7 ? { ...h, mm: 1.4, rain: true, chance: 85, label: 'Light rain' } : h), t = chartOf('temp', hours, METRIC, T, Z), r = chartOf('rain', hours, METRIC, T, Z), w = chartOf('wind', hours, US, T, Z);
  assert.deepEqual([t.points[0]!.at, t.points[0]!.said, t.points.length], ['Today, 10:00', '8°, feels like 6°. Overcast.', 48]); assert.equal(t.summary, 'Highest 12°, today at 14:00. Lowest 8°, today at 10:00.'); assert.deepEqual(t.points.filter((p) => p.start).map((p) => p.start), ['Tomorrow', 'Wednesday']); assert.deepEqual(t.points.flatMap((p) => p.tick ?? []), ['12:00', '00:00', '12:00', '00:00']);
  assert.equal(r.points[7]!.said, '1.4 mm, 85% chance of rain. Light rain.'); assert.equal(r.summary, '1.4 mm in all, most of it today at about 17:00.'); assert.equal(chartOf('rain', fcast().hours, METRIC, T, Z).summary, 'Dry throughout.'); assert.equal(rainSays({ rain: false, mm: 0 }, METRIC), 'Dry');
  assert.ok(Math.abs(w.points[0]!.second! - 16.2) < .1); assert.deepEqual(w.names, ['Wind', 'Gusts']); assert.equal(w.points[0]!.said, '9 mph from the south-west, gusts of 16 mph.');
  assert.equal(chartOf('temp', hours.slice(0, 24), METRIC, T, Z).summary, 'Highest 12° at 14:00. Lowest 8° at 10:00.'); assert.equal(chartOf('temp', hours.slice(0, 24), METRIC, T, Z).points[0]!.at, '10:00');
  assert.deepEqual(scaleOf([8, 12], { least: 6 }), [8, 10, 12, 14]); assert.deepEqual(scaleOf([0, 0], { zero: true, least: 2 }), [0, 1, 2]); assert.deepEqual(scaleOf([-3, 4], {}), [-5, 0, 5]); for (const v of [[.01, .06], [33, 91], [-40, 55]]) { const s = scaleOf(v); assert.ok(s[0]! <= v[0]! && s.at(-1)! >= v[1]! && s.length > 1 && s.length < 7, String(s)); }
});
test('when a warning is in force', () => {
  const now = at(`${T}T10:00`), w = (from: string, to?: string) => spanOf({ from: `${from}:00Z`, ...(to ? { to: `${to}:00Z` } : {}) }, Z, now);
  assert.equal(w(`${T}T06:00`, `${T}T21:00`), 'Until 21:00'); assert.equal(w(`${T}T06:00`, '2026-12-22T09:00'), 'Until tomorrow, 09:00'); assert.equal(w('2026-12-22T06:00', '2026-12-22T18:00'), 'Tomorrow, 06:00 to 18:00'); assert.equal(w(`${T}T20:00`, '2026-12-23T18:00'), 'Today, 20:00 to Wednesday 23 December, 18:00'); assert.equal(w(`${T}T06:00`), 'In force until it’s lifted');
});
test('a forecast kept from before is only ever read as what it is now', () => {
  const f = fcast(), later = asOf(f, at(`${T}T15:20`)); assert.equal(asOf(f, at(`${T}T10:20`)).say, 'Dry.'); assert.deepEqual([later.hours[0]!.time, later.say, later.now.temp, later.now.humidity], ['15:00', '', 8, undefined]); assert.equal(asOf(f, at('2026-12-23T01:00')).days[0]!.date, '2026-12-23'); assert.equal(asOf(f, at('2027-01-20T01:00')).hours.length, 0);
  assert.equal(asOf(fcast({ warnings: [{ title: 'Wind', level: 'yellow', from: f.updated, to: iso(at(`${T}T12:00`)), text: '' }, { title: 'Flood', level: 'amber', from: f.updated, text: '' }] }), at(`${T}T13:00`)).warnings.length, 1);
});
test('a page left open over the hour shows the hour it is, at the top and in the hours', () => {
  const f = fcast(), h = f.hours[0]!, t = Date.parse(h.at) + 36e5 + 5 * 6e4, wet = { ...f, updated: iso(Date.parse(h.at) + 40 * 6e4), hours: f.hours.map((x, i) => i ? { ...x, temp: 14, rain: true, sky: 'rain' as const, label: 'Rain' } : x) }, now = asOf(wet, t);
  assert.deepEqual([now.now.label, now.now.temp, now.hours[0]!.label, now.say, now.why], ['Rain', 14, 'Rain', '', 'Steady.']); assert.equal(asOf(wet, Date.parse(h.at) + 50 * 6e4).now.label, 'Overcast', 'and until then what was measured stands');
  assert.equal(asOf({ ...wet, soon: [{ at: iso(t - 6e4), time: '', mm: 0 }, { at: iso(t + 14 * 6e4), time: '', mm: .5 }] }, t).now.label, 'Rain soon');
});
test('where it’s for, from an address or from what it’s wanted for', () => {
  assert.deepEqual(spotFrom({ lat: '51.2', lon: '-0.3', label: 'Dorking' }), { lat: 51.2, lon: -.3, label: 'Dorking' }); assert.deepEqual(spotFrom({ place: 'plc_1', lat: '1' }), { place: 'plc_1' }); for (const q of [{}, { lat: '1' }, { lat: 'x', lon: '1' }, { lat: '91', lon: '1' }]) assert.equal(spotFrom(q as Record<string, string>), null);
  assert.equal(spotHref({ lat: 51.2, lon: -.3, label: 'A & B' }, T), `/weather/day/${T}?lat=51.2&lon=-0.3&label=A+%26+B`); assert.equal(spotHref({}), '/weather');
  const event = { type: 'event', title: 'Dinner', data: { location: 'The Oak, Mill Lane' }, starts: `${T}T17:00:00.000Z`, ends: `${T}T19:00:00.000Z` } as unknown as Item, trip = { type: 'trip', title: 'Lisbon', data: { place: 'Lisbon, Portugal', parts: [] }, allDay: '2026-12-23', allDayUntil: '2026-12-25' } as unknown as Item;
  assert.deepEqual(whereIs(event, [{ id: 'plc_o', title: 'The Oak' }]), { place: 'plc_o' }); assert.equal(whereIs(event, []), null); assert.deepEqual(whereIs(trip, []), { q: 'Lisbon' });
  const hours = fcast().hours.map((h) => h.time === '18:00' ? { ...h, rain: true, sky: 'rain' as const } : h); assert.equal(whileOn(event, fcast({ hours }), METRIC, T), '10° to 11°, with rain from 18:00.');
  const days = fcast().days.map((d) => d.date === '2026-12-24' ? { ...d, mm: 4 } : d); assert.equal(whileOn(trip, fcast({ days }), METRIC, T), 'Highs of 12°. Rain on Thursday.');
  // (under a millimetre is still some, and a day's own words are only of 06:00 to 22:00)
  const some = (mm: number) => fcast({ days: fcast().days.map((d) => d.date === '2026-12-24' ? { ...d, mm } : d) }), one = { ...trip, allDay: '2026-12-24', allDayUntil: '2026-12-24' } as Item; assert.deepEqual([0, .1, .9].map((mm) => whileOn(trip, some(mm), METRIC, T)), ['Highs of 12°. It looks dry.', 'Highs of 12°. It looks mostly dry.', 'Highs of 12°. It looks mostly dry.']); assert.deepEqual([0, .4, 3].map((mm) => whileOn(one, some(mm), METRIC, T)), ['High 12°, low 4°. It looks dry.', 'High 12°, low 4°. It looks mostly dry.', 'High 12°, low 4°. Dry from 06:00 to 22:00. High 12°.']);
  assert.equal(whileOn({ ...trip, allDay: '2027-01-20', allDayUntil: '2027-01-22' } as Item, fcast(), METRIC, T), 'That’s further off than a forecast goes. Look again in 15 days.'); assert.equal(whileOn({ ...trip, allDay: '2026-12-01', allDayUntil: '2026-12-02' } as Item, fcast(), METRIC, T), 'It’s over.');
});
