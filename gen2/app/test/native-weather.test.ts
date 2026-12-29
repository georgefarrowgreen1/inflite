// The weather as the app has it (../src/native/weather-paper.ts): warnings first, then now, and the rest in the order they've put it in. A made-up place and forecast.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { METRIC, type Fcast, type Hour } from '../src/parts/sky.ts'; import { addDays, dayAt, timeAt } from '../src/parts/words.ts';
import { viewOf, weatherPaper, type Asked } from '../src/native/weather-paper.ts'; import type { Part, Row } from '../src/native/paper.ts';
const ZONE = 'Europe/London', NOW = Date.parse('2026-01-19T09:20:00Z'), D = '2026-01-19', iso = (h: number) => new Date(Date.parse('2026-01-19T09:00:00Z') + h * 36e5).toISOString();
const hours: Hour[] = Array.from({ length: 40 }, (_, i) => ({ time: timeAt(ZONE, iso(i)), at: iso(i), temp: 4 + i % 5, feels: 2, rain: i > 5 && i < 9, mm: i > 5 && i < 9 ? .6 : 0, chance: i > 5 && i < 9 ? 70 : 5, wind: 14, sky: i > 5 && i < 9 ? 'rain' : 'part', label: i > 5 && i < 9 ? 'Rain' : 'Partly cloudy' }));
const f = (o: Partial<Fcast> = {}): Fcast => ({ place: 'Larkmere', lat: 54.1, lon: -2.9, zone: ZONE, updated: iso(0), say: 'Dry until 15:00, then rain.', credit: 'Open-Meteo', covered: true, checked: true, warnings: [], soon: [], missing: [], hours, now: { temp: 4.2, feels: 1.1, wind: 14, sky: 'part', label: 'Partly cloudy', humidity: 80 }, days: Array.from({ length: 15 }, (_, i) => ({ date: addDays(D, i), sky: i === 1 ? 'rain' : 'part', high: 8, low: 2, mm: 0, say: i === 1 ? 'Rain from 06:00.' : 'Dry all day.', sunrise: iso(-1), sunset: iso(7) })), ...o }) as unknown as Fcast;
const paper = (o: Partial<Asked> = {}, over: Partial<Fcast> = {}) => weatherPaper({ f: f(over), now: NOW, u: METRIC, seen: null, what: 'temp', far: false, every: false, page: null, commute: null, more: { at: NOW, error: false }, none: true, record: null, place: 'Larkmere', zone: ZONE, online: true, places: [], lost: false, notes: [], stale: false, ...o });
const part = (p: { parts: Part[] }, id: string) => p.parts.find((x) => x.id === id), rows = (p: { parts: Part[] }, id: string): Row[] => { const x = part(p, id); return x?.k === 'list' ? x.rows : []; };

test('how warm it is, what it’s like, and the hours straight after', () => {
  const { paper: p, does } = paper(); assert.deepEqual([p.title, p.says], ['4°', 'Partly cloudy']); const h = p.parts[0]!; assert.equal(h.k, 'hours'); if (h.k === 'hours') { assert.equal(h.items.length, 24); assert.deepEqual(h.items[0], { at: 9, time: '09:00', glyph: h.items[0]!.glyph, says: 'Partly cloudy', temp: '4°' }); assert.equal(h.items[15]!.at, 24, 'and on into tomorrow'); assert.equal(h.items[6]!.rain, '70%'); }
  assert.equal((part(p, 'now') as { text: string }).text, 'Dry until 15:00, then rain.'); const days = part(p, 'days') as Extract<Part, { k: 'days' }>; assert.equal(days.items.length, 10); assert.deepEqual([days.items[0]!.name, days.items[1]!.name, days.items[1]!.href], ['Today', 'Tomorrow', `/weather/day/${addDays(D, 1)}`]); assert.equal(does.far, 'far'); assert.equal((paper({ far: true }).paper.parts.find((x) => x.id === 'days') as typeof days).items.length, 15);
});
test('an official warning is over everything, and all of it’s a press away', () => {
  const { paper: p } = paper({}, { warnings: [{ id: 'w1', level: 'amber', title: 'Snow', from: iso(-2), to: iso(9) }] as Fcast['warnings'], checked: false }); assert.deepEqual(p.parts.slice(0, 2).map((x) => x.k), ['say', 'hours']); assert.equal((p.parts[0] as { text: string }).text, 'Amber warning: Snow. Until 18:00.'); assert.equal(rows(p, 'warnings')[0]!.href, '/weather?warning=w1'); assert.match(rows(p, 'unchecked')[0]!.title, /couldn’t be checked just now/);
});
test('the page is in the order they’ve put it in, without what they’ve turned off', () => {
  const ids = (p: Part[]) => p.map((x) => x.id), had = ids(paper().paper.parts); assert.ok(had.indexOf('map') < had.indexOf('days') && had.indexOf('days') < had.indexOf('detail'));
  const now = ids(paper({ page: { order: ['days', 'map'], off: ['detail', 'hours', 'strip'] } }).paper.parts); assert.ok(now.indexOf('days') < now.indexOf('map')); for (const x of ['detail', 'what', 'next', 'hours']) assert.ok(!now.includes(x), x);
});
test('the hours are read by one thing at a time, in the units they read', () => {
  const at = paper({ what: 'wind', u: { ...METRIC, speed: 'mph' } }).paper, c = part(at, 'next') as Extract<Part, { k: 'line' }>; assert.equal((part(at, 'what') as { on: string }).on, 'wind'); assert.match(c.says, /mph/); assert.equal(c.points.length, 40); assert.equal(paper({ u: { ...METRIC, temp: 'f' } }).paper.title, '40°');
});
test('what’s beside the forecast says when it couldn’t be worked out, and is tried again at a press', () => {
  const { paper: p, does } = paper({ none: false, more: { at: NOW, error: true } }); assert.equal(rows(p, 'good')[0]!.title, 'Good times couldn’t be worked out just now.'); assert.equal(does[rows(p, 'good')[0]!.acts![0]!.id], 'more'); assert.equal(rows(paper({ none: false, online: false, more: { at: NOW, error: true } }).paper, 'good')[0]!.acts, undefined);
});
test('their places, an old forecast, and one that’s run out', () => {
  const places = [{ id: 'h', label: 'Larkmere', home: true, href: '/weather', now: { temp: 4, label: 'Partly cloudy', high: 8, low: 2 } }, { id: 'itm_1', label: 'Tern Bay', href: '/weather?place=itm_1', mine: true }], { paper: p, does } = paper({ places }); assert.deepEqual(rows(p, 'places').map((r) => [r.title, r.detail, r.end]), [['Larkmere', 'Home. Partly cloudy, 2° to 8°.', '4°'], ['Tern Bay', undefined, undefined]]); assert.deepEqual(does[rows(p, 'places')[1]!.left!.id], { forget: 'itm_1' });
  assert.match(rows(paper({}, { updated: iso(-5) }).paper, 'aged')[0]!.title, /^This forecast is from 04:00\./); const out = paper({ online: false }, { hours: [] }).paper; assert.equal(out.title, 'This forecast has run out'); assert.equal(out.look, 'plain');
});
test('dry ground is looked at from the bank, and very wet from the reeds', () => { assert.deepEqual([undefined, -.7, 0, .8].map(viewOf), ['shore', 'bank', 'shore', 'reeds']); assert.equal(dayAt(ZONE, NOW), D); });
