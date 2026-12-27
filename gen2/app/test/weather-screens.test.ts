// The words on Weather's own screens: good times, what's changed, the time of year, and being told of rain and warnings.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { ALSO, OUTINGS, againstSays, aroundUsual, changedOf, covers, eventOf, goodOf, looksFor, noneSays, normalOf, recordSays, usualSays, whenOf, type More } from '../src/screens/weather/outings.ts';
import { LEFT, headed, olderComes, olderSays, olderToo, quietSays, sunToo, turned, whatOf, whereOn, type Chosen } from '../src/screens/weather/telling.ts';
import { METRIC, type Units } from '../src/parts/sky.ts';
import { OUTINGS as CORE } from '../../services/core/src/weather/times.ts';
const Z = 'Europe/London', at = (s: string) => Date.parse(`2026-12-${s}:00Z`), iso = (s: string) => new Date(at(s)).toISOString(), US: Units = { temp: 'f', speed: 'mph', rain: 'in', distance: 'mi', pressure: 'inhg' }, NOW = at('21T10:05');
const more = (x: Partial<More> = {}): More => ({ best: [{ outing: 'run', from: iso('22T07:00'), to: iso('22T08:00'), how: 'great', say: '11°, dry, a light wind.' }], none: [], also: [], changed: null, normal: null, solar: null, missing: [], ...x });

test('what the app says it looks for is what core looks for', () => {
  for (const [k, c] of Object.entries(CORE)) { const { feels, wind, rain, hours, from, to, late } = OUTINGS[k as keyof typeof OUTINGS]; assert.deepEqual({ feels, wind, rain, hours, from, to, late }, { feels: c.feels, wind: c.wind, rain: c.rain, hours: c.hours, from: c.from, to: c.to, late: c.late }, k); } assert.equal(Object.keys(OUTINGS).length, Object.keys(CORE).length);
  assert.equal(looksFor('run', METRIC), 'An hour that feels like 6° to 16°, dry, with wind under 25 km/h, from 06:00 to 21:00 in daylight'); assert.equal(looksFor('sail', US), '3 hours that feel like 54° to 79°, with a shower at most, and wind of 7 to 22 mph, from 08:00 to 19:00 in daylight'); assert.match(looksFor('bbq', METRIC), /from 16:00 to 22:00$/);
});
test('good times: when each is, one that’s on now, and none that’s over', () => {
  const says = (g: { from: string; to?: string }, now = NOW) => whenOf(g, Z, now), [run] = more().best;
  assert.equal(says(run!), 'Tomorrow, 07:00 to 08:00'); assert.equal(says(run!, at('22T07:20')), 'Now, until 08:00'); assert.equal(says({ from: iso('21T15:55') }), 'Today at 15:55'); assert.equal(says({ from: iso('23T22:00'), to: iso('24T00:00') }), 'Wednesday, 22:00 to 00:00');
  const m = more({ also: [{ what: 'sunset', from: iso('21T15:55'), say: 'High cloud.' }, { what: 'washing', from: iso('21T10:00'), to: iso('21T15:00'), say: '5 dry hours.' }] }); assert.deepEqual(goodOf(m, NOW, METRIC).map((g) => g.name), ['Run', ALSO.sunset.name, ALSO.washing.name]); assert.deepEqual(goodOf(m, at('21T16:00'), METRIC).map((g) => g.key), ['run']); assert.deepEqual(goodOf(m, at('22T08:00'), METRIC), []);
  assert.equal(noneSays(['golf']), 'Nothing good for golf in the next two days.'); assert.equal(noneSays(['run', 'walk', 'swim']), 'Nothing good for a run, a walk or a swim in the next two days.'); assert.equal(noneSays([]), ''); assert.deepEqual([covers(NOW, NOW + 36e5), covers(NOW, at('22T09:00'))], [true, false], 'the next two days aren’t yesterday’s');
});
test('what’s put in a day is the time it’s good for, and where if that isn’t home', () => {
  const [run, dusk] = goodOf(more({ also: [{ what: 'sunset', from: iso('21T15:55'), say: 'High cloud.' }] }), NOW, METRIC);
  assert.deepEqual(eventOf(run!), { type: 'event', title: 'Run', starts: iso('22T07:00'), ends: iso('22T08:00'), data: {} }); assert.deepEqual(eventOf(dusk!, 'Whitby'), { type: 'event', title: 'Sunset', starts: iso('21T15:25'), ends: iso('21T16:10'), data: { location: 'Whitby' } });
});
test('what’s changed, and the time of year, are only said on the day they’re about', () => {
  const m = more({ changed: { since: 'yesterday', say: 'Since yesterday: tomorrow looks drier.', days: [{ date: '2026-12-22', say: 'Drier: no rain, down from 6 mm.' }, { date: '2026-12-24', say: 'Colder: a high of 3°, down from 8°.' }] }, normal: { date: '2026-12-21', say: 'About normal for late December.', high: 8, low: 2, usual: { low: 5, mid: 8, high: 11 }, wet: .42, record: { high: { temp: 15.1, year: 2015 }, low: { temp: -6.2, year: 2010 } }, from: 1996, to: 2025 } });
  assert.equal(changedOf(m, NOW, Z, NOW + 36e5)!.days.length, 2); assert.equal(changedOf(m, NOW, Z, at('22T09:00')), null); assert.equal(changedOf(m, at('21T23:50'), Z, at('22T00:10')), null, 'tomorrow is today by then'); assert.equal(changedOf(more(), NOW, Z, NOW), null); assert.ok(normalOf(m, NOW, Z, NOW + 36e5)); assert.equal(normalOf(m, at('21T23:50'), Z, at('22T00:10')), null);
  assert.equal(usualSays(m.normal!, METRIC), 'The high’s usually 5° to 11°. It rains on about 4 days in 10. Warmest 15° in 2015, coldest −6° in 2010. From 30 years, 1996 to 2025.'); const dry = usualSays({ ...m.normal!, wet: .02, record: undefined }, US); assert.match(dry, /41° to 52°\. It hardly ever rains\. From/); assert.match(usualSays({ ...m.normal!, wet: .97 }, METRIC), /nearly every day/); assert.match(usualSays({ ...m.normal!, wet: .1 }, METRIC), /about 1 day in 10/);
  assert.deepEqual(aroundUsual(m.normal!), { from: -1, to: 17 }); assert.deepEqual(['yesterday', 'this morning', 'earlier today', 'Monday'].map((x) => /it said (.*)\.$/.exec(againstSays(x))![1]), ['yesterday', 'this morning', 'earlier today', 'on Monday']);
});
test('where Weather has to be here, what the older one still tells them of comes by itself: no button, and what it’s waiting for', () => {
  const o = { rain: ['Home'], warn: ['Home', 'Lewes'], emails: true, ready: true, left: false }, what = 'The older InFlite still tells you about the weather: rain at Home; warnings at Home and Lewes.', gone = ' Its emails stop then, as InFlite sends notifications only.';
  assert.equal(olderComes(o, false, 'off'), `${what} That comes from here by itself, once notifications are on here.${gone}`); assert.equal(olderComes({ ...o, emails: false }, true, 'on'), `${what} It tells you when the sun’s coming out on your solar panels too. All of that comes from here by itself soon.`);
  assert.equal(olderComes({ ...o, rain: [], warn: [] }, false, 'on'), 'The older InFlite still emails you official warnings. That comes from here by itself soon. Its emails stop then, as InFlite sends notifications only.');
});
test('where someone’s told of rain and warnings, in a line, and a place turned on and off', () => {
  const places: Chosen['places'] = [{ key: 'home', label: 'Reading' }, ...['Lewes', 'Whitby', 'Dorking'].map((label) => ({ key: `itm_${label}`, label }))], on = (rain: string[], warn: string[], sun = false) => whereOn({ places, choices: { rain, warn, outings: [], also: [], roofs: [], sun, commute: null, page: null } });
  assert.equal(on([], []), 'Nowhere yet'); assert.equal(on(['itm_gone'], []), 'Nowhere yet'); assert.equal(on(['home'], ['itm_Lewes', 'home']), 'Home and Lewes'); assert.equal(on(['home', 'itm_Lewes', 'itm_Whitby'], ['itm_Dorking']), 'Home, Lewes and 2 more'); assert.deepEqual([on([], [], true), on(['home'], [], true)], ['Only sun on your panels', 'Home. Sun on your panels too']); assert.deepEqual(places.slice(0, 2).map(headed), ['Home, in Reading', 'Lewes']);
  assert.deepEqual(turned(['itm_Lewes', 'itm_gone'], 'home', true, places), ['home', 'itm_Lewes'], 'what’s gone doesn’t count towards the most there can be'); assert.deepEqual(turned(['home', 'itm_Lewes'], 'home', false, places), ['itm_Lewes']);
  assert.deepEqual([quietSays('23:00-06:30'), quietSays(''), quietSays(null), quietSays(undefined)], ['23:00 to 06:30, for everything', 'None', '22:00 to 07:00, for rain and yellow warnings only', '22:00 to 07:00, for rain and yellow warnings only']);
});
test('what the older InFlite still does, with and without its emails', () => {
  const o = { rain: ['Home'], warn: ['Home', 'Lewes'], emails: false, ready: true, left: false }; assert.equal(olderSays(o), 'The older InFlite still tells you about the weather: rain at Home; warnings at Home and Lewes.'); assert.match(olderSays({ ...o, emails: true }), /The emails would stop\. InFlite sends notifications only\.$/); assert.match(olderSays({ rain: [], warn: [], emails: true, ready: true, left: false }), /^The older InFlite still emails you official warnings/);
  assert.match(olderSays(o, true), /warnings at Home and Lewes\. It tells you when the sun’s coming out on your solar panels too/); assert.equal(olderToo({ ...o, warn: [] }), 'The older InFlite tells you about these places too: rain at Home.');
  // (at Weather's own address it can't be seen whether that's this device, through InFlite's; nor, with its emails on and warnings alone, that it's a device at all)
  const twice = ' If the older InFlite’s notifications are on here too, you’d be told twice.', stop = ' To stop the older one on all your devices, open Weather in InFlite itself, and choose “Tell me about rain and warnings” there.'; assert.equal(olderToo({ ...o, warn: [] }, true, 'on'), `The older InFlite is still set to tell your devices: rain at Home.${twice}${stop}`); assert.equal(olderToo({ ...o, rain: [], emails: true }, true, 'on'), `The older InFlite is still set to tell you: warnings at Home and Lewes.${twice}${stop}`);
  // (until their places have come across InFlite can't stop it either, so nobody's sent there. And there may be no page of the older one's by now, so nobody's ever sent to that)
  assert.equal(olderToo({ ...o, warn: [], ready: false }, true, 'on'), `The older InFlite is still set to tell your devices: rain at Home.${twice}`);
  for (const by of ['on', 'older']) assert.equal(sunToo(by), `The older InFlite is still set to tell your devices as well.${twice}`);
  // (told nothing from here, nobody's told twice: turning the older one's off as well would leave this device told by neither)
  for (const none of ['off', 'lost', 'blocked', 'install', 'cannot', null]) { assert.equal(olderToo({ ...o, warn: [] }, true, none), 'The older InFlite is still set to tell your devices: rain at Home.', String(none)); assert.equal(sunToo(none), 'The older InFlite is still set to tell your devices as well.', String(none)); }
  assert.equal(LEFT, 'InFlite on this device leaves these to Weather.');
});
test('a warning someone was told of is only called over when that’s known', () => {
  const w = (id: string) => ({ id, title: 'Wind', level: 'yellow' as const, from: iso('21T09:00'), text: '' }), f = (checked = true, ...ids: string[]) => ({ warnings: ids.map(w), checked }), of = (x: ReturnType<typeof f>, stale = false, asking = true) => whatOf(x, 'a', { stale, asking });
  assert.deepEqual([of(f(true, 'b', 'a')), of(f(true, 'a'), true), of(f(true, 'b')), of(f(false)), of(f(), true), of(f(), true, false)], ['here', 'here', 'over', 'unsure', 'wait', 'unsure']);
});
test('how close the forecast’s been is said in their own units, as a difference and not a temperature', () => {
  const r = { station: 'Shoreham', km: 21, days: 9, high: 1.2, low: .8, corrected: true }; assert.deepEqual(recordSays(r, METRIC), { title: 'Close lately', text: 'Over 9 days, the day before’s forecast was out by 1.2° for the high and 0.8° for the low on average, going by the reports from Shoreham, 21 km away.' }); const f = recordSays({ ...r, low: 5 / 9 }, { ...METRIC, temp: 'f', distance: 'mi' }); assert.match(f.text, /2\.2° for the high and 1° for the low.+13 miles away/); assert.equal(recordSays({ ...r, high: 3 }, METRIC).title, 'Some way out lately');
});
