// Good times to be outside, from forecasts made up to show each case. London in a mild June unless it says otherwise.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync } from 'node:fs';
import { dayAt, startOf, timeAt } from '../src/views/when.ts';
import type { Finer, Forecast, Hour, Water } from '../src/weather/forecast.ts';
import { light, moonAt, sunAt } from '../src/weather/sun.ts';
import { OUTINGS, alsoGood, bestFor, glow, goodTimes, scoreOf, type Outing } from '../src/weather/times.ts';
import { PLAIN } from '../src/weather/units.ts';
const LONDON = { lat: 51.5, lon: -.12 }, ZONE = 'Europe/London', HOUR = 36e5, D = '2026-06-10', T0 = startOf(ZONE, D);
/** `n` hours from midnight on `day`, each as `how` says; without a word it's dry, calm and 14°. */
const hoursOf = (how: (i: number, clock: number) => Partial<Hour> = () => ({}), n = 72, day = D, zone = ZONE): Hour[] => Array.from({ length: n }, (_, i) => { const t = startOf(zone, day) + i * HOUR, time = timeAt(zone, t); return { time, at: new Date(t).toISOString(), temp: 14, feels: 14, rain: false, mm: 0, chance: 5, wind: 8, gust: 15, uv: 1, sky: 'part', label: 'Partly cloudy', ...how(i, Number(time.slice(0, 2))) } as Hour; });
const at = (h: number) => T0 + h * HOUR, clocks = (s: { from: number; to: number } | null) => s && [timeAt(ZONE, s.from), timeAt(ZONE, s.to), dayAt(ZONE, s.from) === D ? 'today' : 'later'], rain = { rain: true, mm: 2, chance: 90, sky: 'rain', label: 'Rain' } as const;

test('the ten outings keep 1.0’s limits', () => {
  const table = Object.fromEntries(Object.entries(OUTINGS).map(([k, o]) => [k, [...o.feels, ...o.wind, o.gust, o.rain, o.hours, o.from, o.to, o.late ?? false].join(' ')]));
  assert.deepEqual(table, { run: '6 16 0 25 45 dry 1 6 21 false', walk: '10 22 0 30 50 dry 2 7 20 false', ride: '9 22 0 20 45 dry 2 6 20 false', golf: '10 24 0 25 40 dry 4 7 19 false', sail: '12 26 12 35 45 light 3 8 19 false', garden: '8 25 0 30 50 dry 2 8 19 false', tennis: '10 28 0 20 35 dry 1 7 21 false', hike: '5 20 0 35 55 light 4 7 19 false', bbq: '15 30 0 25 40 dry 3 16 22 true', swim: '18 32 0 25 40 light 1 7 20 false' });
});
test('an hour of rain in the middle spoils a stretch', () => {
  assert.deepEqual(clocks(bestFor('golf', hoursOf(), at(9), LONDON)), ['09:00', '13:00', 'today']);
  assert.deepEqual(clocks(bestFor('golf', hoursOf((i) => i === 11 ? rain : {}), at(9), LONDON)), ['13:00', '17:00', 'today'], 'and the hour after it is still damp');
  const drizzle = hoursOf((i) => i === 10 ? { ...rain, mm: .4, chance: 60 } : i > 13 ? rain : {}); assert.equal(bestFor('golf', drizzle, at(9), LONDON), null); assert.deepEqual(clocks(bestFor('hike', hoursOf((i) => i > 13 || i < 9 ? rain : i === 10 ? { ...rain, mm: .4 } : {}), at(9), LONDON)), ['09:00', '13:00', 'today'], 'a shower doesn’t spoil a hike');
  assert.equal(bestFor('run', hoursOf(() => ({ sky: 'storm', label: 'Thunderstorms', chance: 50 })), at(9), LONDON), null, 'nor is it dry under thunder');
  const storm = (from: number, to: number) => hoursOf((i) => i >= from && i < to ? { sky: 'storm', label: 'Thunderstorms', rain: true, mm: .5, chance: 60 } : i > 13 || i < 9 ? rain : {}); assert.deepEqual(clocks(bestFor('hike', storm(0, 9), at(9), LONDON)), ['09:00', '13:00', 'today']); assert.ok((bestFor('hike', storm(11, 12), at(9), LONDON)?.from ?? 0) >= at(12), 'nobody’s sent up a hill in thunder');
  const say = (mm: number) => goodTimes({ hours: hoursOf((i) => i === 10 ? { ...rain, mm, chance: 60 } : i > 12 || i < 9 ? { ...rain, mm: 9, wind: 60 } : {}) }, LONDON, at(9), ['hike'], PLAIN).best[0]?.say; assert.equal(say(.4), '14°, light rain, a light wind.'); assert.equal(say(1.2), '14°, some rain, a light wind.', 'what falls is said as it is');
  const snow = goodTimes({ hours: hoursOf((i) => ({ temp: 1.4, feels: 5, wind: 14, ...(i === 10 ? { ...rain, sky: 'snow', mm: .4, chance: 60 } : i > 12 || i < 9 ? { ...rain, mm: 9, wind: 60 } : {}) })) }, LONDON, at(9), ['hike'], PLAIN).best[0]; assert.equal(snow?.say, '1°, light snow, a breeze.', 'and snow isn’t rain');
});
test('the more likely rain is at any time in it, the less good a stretch is', () => {
  const s = (chance: number, what: Outing = 'walk') => bestFor(what, hoursOf((i) => ({ chance: i % 2 ? chance : 0 })), at(9), LONDON)!.score; assert.ok(Math.abs(s(40) - .6) < 1e-9); assert.ok(Math.abs(s(0) - 1) < 1e-9); assert.ok(s(40, 'hike') > .9);
  const say = (chance: number) => goodTimes({ hours: hoursOf(() => ({ chance })) }, LONDON, at(9), ['walk'], PLAIN).best[0]; assert.deepEqual([say(5)?.how, say(5)?.say], ['great', '14°, dry, a light wind.']); assert.deepEqual([say(30)?.how, say(30)?.say], ['good', '14°, a 30% chance of rain, a light wind.']); assert.equal(say(50)?.how, 'fair'); assert.equal(say(80), undefined);
});
test('tomorrow must be clearly better than today', () => {
  const day2 = (today: number, tomorrow: number) => clocks(bestFor('run', hoursOf((i) => ({ feels: i < 24 ? today : tomorrow })), at(9), LONDON))![2];
  assert.equal(day2(16.3, 14), 'today', 'a little better isn’t worth the wait'); assert.equal(day2(20, 14), 'later'); assert.equal(day2(17, 14), 'later', 'a tenth better is worth a day');
  const s = bestFor('walk', hoursOf((i) => ({ chance: 0, feels: i % 2 ? 5 : 14 })), at(9), LONDON)!; assert.ok(Math.abs(s.score - (.7 * .775 + .3 * .55)) < 1e-9, 'and its worst hour holds a stretch back');
});
test('nothing good is said to be nothing, and the best comes first', () => {
  const f = { hours: hoursOf((i, c) => ({ feels: 20, temp: 20, wind: i < 24 ? 26 : 8, uv: c > 10 && c < 15 ? 8 : 2 })) }, r = goodTimes(f, LONDON, at(9), ['run', 'sail', 'walk', 'swim'], PLAIN);
  assert.deepEqual(r.best.map((b) => [b.outing, b.how]), [['sail', 'great'], ['walk', 'great'], ['swim', 'great'], ['run', 'fair']]); assert.deepEqual(r.none, []); assert.ok(r.best.every((b) => b.from < b.to));
  const gale = goodTimes({ hours: hoursOf(() => ({ wind: 70, gust: 110 })) }, LONDON, at(9), ['run', 'sail'], PLAIN); assert.deepEqual([gale.best, gale.none], [[], ['run', 'sail']]); assert.deepEqual(goodTimes({ hours: hoursOf() }, LONDON, at(9), [], PLAIN), { best: [], none: [] });
  assert.equal(bestFor('run', [], at(9), LONDON), null); assert.equal(bestFor('run', hoursOf(), at(300), LONDON), null, 'a forecast that’s all in the past');
});
test('only when it’s light, in its own hours, and never one that’s mostly over', () => {
  const winter = (what: Outing, now: number) => { const t0 = startOf(ZONE, '2026-12-17'); return bestFor(what, hoursOf(() => ({ temp: 18, feels: 18 }), 72, '2026-12-17'), t0 + now * HOUR, LONDON); };
  assert.equal(timeAt(ZONE, winter('walk', 0)!.from), '08:00', 'the sun is up at four minutes past'); assert.equal(timeAt(ZONE, winter('walk', 14.6)!.from), '08:00', 'tomorrow: it’s dark before two hours are out'); assert.equal(timeAt(ZONE, winter('bbq', 14)!.from), '16:00', 'which needn’t be light');
  assert.deepEqual(clocks(bestFor('run', hoursOf(), at(9.4), LONDON))![0], '09:00'); assert.deepEqual(clocks(bestFor('run', hoursOf(), at(9.6), LONDON))![0], '10:00'); assert.deepEqual(clocks(bestFor('run', hoursOf(), at(22), LONDON)), ['06:00', '07:00', 'later']);
});
test('a night when the clocks change', () => {
  for (const [day, n] of [['2026-10-24', 73], ['2026-03-28', 71]] as const) {
    const t0 = startOf(ZONE, day), hours = hoursOf((_, c) => ({ temp: 18, feels: 18, wind: 14, chance: c === 9 || c === 13 ? 0 : 20 }), n, day);
    for (const what of Object.keys(OUTINGS) as Outing[]) for (let k = 0; k < 40; k++) { const s = bestFor(what, hours, t0 + k * HOUR, LONDON); if (!s) continue; const o = OUTINGS[what], from = Number(timeAt(ZONE, s.from).slice(0, 2)), to = Number(timeAt(ZONE, s.to).slice(0, 2)); assert.equal(s.to - s.from, o.hours * HOUR); assert.equal(to - from, o.hours, `${what}: as long on the clock as it is`); assert.ok(from >= o.from && to <= o.to); }
    const clear = finerOf(hours); for (let k = 0; k < 40; k++) for (const x of alsoGood({ hours, days: [], zone: ZONE }, clear, LONDON, t0 + k * HOUR, ['stars', 'washing'])) if (x.what === 'stars') assert.equal(Date.parse(x.to!) - Date.parse(x.from), 2 * HOUR);
  }
});
test('by the sea, the water and the waves count', () => {
  const warm = hoursOf(() => ({ temp: 22, feels: 22, wind: 20 })), sea = (temp: number, wave: (i: number) => number): Water => warm.map((h, i) => [Date.parse(h.at), temp, wave(i)]), best = (what: Outing, w: Water | null) => goodTimes({ hours: warm }, LONDON, at(9), [what], PLAIN, w).best[0];
  assert.deepEqual([best('swim', null)?.how, best('swim', sea(18, () => .4))?.say], ['great', '22°, dry, a breeze, the sea 18°.']); assert.equal(best('swim', sea(12, () => .4))?.how, 'fair'); assert.equal(best('swim', sea(9, () => .4)), undefined);
  const s = best('sail', sea(14, (i) => i < 24 ? 3.2 : 1.24))!; assert.equal(dayAt(ZONE, Date.parse(s.from)), '2026-06-11', 'after the swell has gone down'); assert.equal(s.say, '22°, dry, a breeze, waves of 1.2 m.');
});
test('in the units someone reads', () => { assert.equal(goodTimes({ hours: hoursOf(() => ({ chance: 18 })) }, LONDON, at(9), ['walk'], { temp: 'f', rain: 'in' }).best[0]!.say, '57°, an 18% chance of rain, a light wind.'); });

/* ---- the washing, the stars and a sunset ---- */
function finerOf(hours: Hour[], how: (i: number) => Partial<Record<keyof Finer, number | null>> = () => ({})): Finer { const col = (k: Exclude<keyof Finer, 'from'>, d: number) => hours.map((_, i) => { const v = how(i)[k]; return v === undefined ? d : v; }); return { from: Date.parse(hours[0]!.at), thirst: col('thirst', 1), cloud: col('cloud', 5), low: col('low', 0), mid: col('mid', 0), high: col('high', 5), seen: col('seen', 3e4), sun: col('sun', 3000) }; }
const dayOf = (day: string): Forecast['days'][number] => ({ date: day, high: 15, low: 8, mm: 0, wind: 8, sky: 'sun', say: '', sunset: new Date(startOf(ZONE, day) + 21.3 * HOUR).toISOString() }), days = [dayOf(D), dayOf('2026-06-11')];
const one = (what: 'washing' | 'stars' | 'sunset', hours: Hour[], x: Finer, now: number, spot = LONDON) => alsoGood({ hours, days, zone: ZONE }, x, spot, now, [what])[0];
test('the washing goes out when it’s dry for long enough, and not for two hours', () => {
  const hours = hoursOf((i) => i < 15 || i > 40 ? rain : { wind: 15 }), w = one('washing', hours, finerOf(hours), at(9))!; assert.deepEqual([w.from, w.to, w.say], [new Date(at(32)).toISOString(), new Date(at(41)).toISOString(), '9 dry hours, with dry air, a breeze and sunshine.'], 'nine hours tomorrow before four today');
  const both = hoursOf((i) => i < 13 ? rain : { wind: 15 }); assert.equal(one('washing', both, finerOf(both), at(9))!.from, new Date(at(13)).toISOString(), 'six is enough, so today'); const damp = one('washing', hours, finerOf(hours, () => ({ thirst: .5, sun: 0 })), at(9))!; assert.equal(damp.say, '9 dry hours, with a breeze, but the air’s damp.');
  const brief = hoursOf((i) => i % 3 ? {} : rain); assert.equal(one('washing', brief, finerOf(brief), at(9)), undefined); const fog = hoursOf(() => ({ wind: 2 })); assert.equal(one('washing', fog, finerOf(fog, () => ({ thirst: .05, sun: 0 })), at(9)), undefined, 'dry isn’t drying'); const maybe = hoursOf(() => ({ wind: 15, chance: 40 })); assert.equal(one('washing', maybe, finerOf(maybe), at(9)), undefined, 'nor is it left out where it may well rain');
});
test('the stars need a dark, clear night, and the moon out of the way', () => {
  const t0 = startOf(ZONE, '2026-12-08'), hours = hoursOf(() => ({}), 72, '2026-12-08'), s = (x: Finer, now = t0 + 14 * HOUR, spot = LONDON) => alsoGood({ hours, days: [], zone: ZONE }, x, spot, now, ['stars'])[0], clock = (x: { from: string } | undefined) => x && timeAt(ZONE, Date.parse(x.from));
  const clear = s(finerOf(hours))!; assert.equal(clear.say, 'Clear skies, and no moon.'); assert.equal(clock(clear), '18:00', 'as soon as it’s properly dark'); assert.equal(clock(s(finerOf(hours, (i) => ({ cloud: i < 22 ? 90 : 20 })))), '22:00'); assert.equal(s(finerOf(hours, () => ({ cloud: 70 }))), undefined); assert.equal(s(finerOf(hours, () => ({ cloud: null }))), undefined, 'not known isn’t clear'); assert.ok(s(finerOf(hours, () => ({ cloud: 20 })))); assert.equal(s(finerOf(hours, () => ({ cloud: 20, seen: 5000 }))), undefined, 'nor is haze');
  assert.equal(clock(s(finerOf(hours, (i) => ({ cloud: i === 25 || i === 26 ? 0 : 95 })), t0 + 24.5 * HOUR)), '01:00', 'after midnight it’s still tonight'); assert.equal(s(finerOf(hours, (i) => ({ cloud: i >= 27 && i < 31 ? 0 : 95 }))), undefined, 'nobody’s up at four');
  const full = hoursOf(() => ({}), 48, '2026-12-23'), m = alsoGood({ hours: full, days: [], zone: ZONE }, finerOf(full), LONDON, startOf(ZONE, '2026-12-23') + 17 * HOUR, ['stars']); assert.deepEqual(m, [], 'a full moon, up all night');
  const june = hoursOf(() => ({}), 72, '2026-06-20'), up = alsoGood({ hours: june, days: [], zone: ZONE }, finerOf(june), { lat: 60.2, lon: -1.2 }, startOf(ZONE, '2026-06-20') + 12 * HOUR, ['stars']); assert.deepEqual(up, [], 'it doesn’t get dark there');
});
test('a sunset is worth it with high cloud, and not behind low cloud, rain or a plain sky', () => {
  const hours = hoursOf(), at20 = (o: Partial<Record<keyof Finer, number>>) => one('sunset', hours, finerOf(hours, (i) => i === 20 ? o : {}), at(12)); assert.deepEqual(at20({ high: 50, mid: 30 }), { what: 'sunset', from: days[0]!.sunset, say: 'High cloud to catch the light.' }); assert.equal(at20({ high: 50, low: 90 }), undefined); assert.equal(at20({}), undefined);
  assert.equal(one('sunset', hours, finerOf(hours, (i) => i === 44 ? { high: 60 } : {}), at(12))!.from, days[1]!.sunset, 'tomorrow’s, when it’s the better'); assert.equal(one('sunset', hours, finerOf(hours, () => ({ high: 60 })), at(22))!.from, days[1]!.sunset, 'tonight’s has gone'); assert.equal(one('sunset', hours, finerOf(hours, (i) => i === 44 ? { high: 60 } : {}), at(8)), undefined, 'more than a day and a half off is too far to say'); assert.equal(glow({ thirst: null, cloud: null, low: 0, mid: 50, high: 50, seen: null, sun: null }, true), .05);
});

/* ---- the sky's own clock, and 1.0 ---- */
test('the sun and the moon are where they should be', () => {
  const t = (s: string) => Date.parse(s); assert.ok(light(t('2026-12-23T08:09:00Z'), LONDON) && !light(t('2026-12-23T08:01:00Z'), LONDON), 'London’s sunrise is at 08:05'); assert.ok(light(t('2026-06-21T20:18:00Z'), LONDON) && !light(t('2026-06-21T20:26:00Z'), LONDON), 'and its sunset at 21:22');
  assert.ok(Math.abs(sunAt(t('2026-06-21T12:02:00Z'), LONDON) - 61.9) < .3); assert.ok(moonAt(t('2026-12-24T01:28:00Z'), LONDON).lit > .998, 'full'); assert.ok(moonAt(t('2026-12-09T00:52:00Z'), LONDON).lit < .003, 'new'); assert.equal(light(t('2026-12-21T12:00:00Z'), { lat: 78, lon: 15 }), false);
});
const first = new URL('../../../../../georgefarrowgreen/weather/', import.meta.url), there = existsSync(new URL('insights.js', first));
test('an hour is as good for each as the first generation says it is', { skip: there ? false : 'the first generation isn’t beside this one' }, async () => {
  const one = await import(new URL('insights.js', first).href) as { ACTIVITIES: Record<string, object>; activityScore: (h: object, before: object | null, a: object, joint: boolean) => number }, sky = await import(new URL('sky.js', first).href) as { sunAt: typeof old; moonAt: typeof old }; const old = (_t: number, _lat: number, _lon: number) => ({ alt: 0 });
  let n = 1; const any = (from: number, to: number) => { n = n * 48271 % 2147483647; return from + n / 2147483647 * (to - from); };
  for (let i = 0; i < 400; i++) {
    const make = () => { const wet = any(0, 1) < .3; return { feels: any(-5, 36), wind: any(0, 60), gust: any(0, 80), uv: any(0, 9), mm: wet ? any(.3, 3) : 0, rain: wet }; }, a = make(), b = make(), sea = any(0, 1) < .5 ? { temp: any(5, 22), wave: any(0, 4) } : {}, theirs = (x: typeof a) => ({ ...x, precip: x.mm, pop: 0, code: x.rain ? 61 : 2, sst: sea.temp ?? null, wave: sea.wave ?? null }), ours = (x: typeof a) => ({ ...hoursOf()[0]!, ...x, sky: x.rain ? 'rain' : 'part' }) as Hour;
    for (const what of Object.keys(OUTINGS) as Outing[]) { const id = what === 'ride' ? 'cycle' : what, x = scoreOf(what, ours(a), ours(b), sea), y = one.activityScore(theirs(a), theirs(b), { id, ...one.ACTIVITIES[id] }, true); assert.ok(Math.abs(x - y) < 1e-9, `${what}: ${x}, and ${y} there, for ${JSON.stringify([a, b, sea])}`); }
    const t = Date.UTC(2026, 0, 1) + any(0, 3650) * 864e5, p = { lat: any(-70, 70), lon: any(-180, 180) }; assert.ok(Math.abs(sunAt(t, p) - sky.sunAt(t, p.lat, p.lon).alt) < .05); assert.ok(Math.abs(moonAt(t, p).high - sky.moonAt(t, p.lat, p.lon).alt) < .7);
  }
});
