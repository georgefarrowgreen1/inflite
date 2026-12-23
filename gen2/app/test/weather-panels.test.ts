// The words for the sun on someone's solar panels, and for the panels themselves.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { bestSays, daysLeft, eachSays, faces, firstDay, nameFor, roofSays, roofsOf, sizeFrom, slopes, sunChart, sunSays, withRoof, type Roof, type SunDay } from '../src/screens/weather/panels.ts';
import type { Chosen } from '../src/screens/weather/telling.ts';
const Z = 'Europe/London', at = (s: string) => Date.parse(`2026-12-${s}:00Z`), iso = (s: string) => new Date(at(s)).toISOString(), NOW = at('21T09:05');
const spell = (d: number, from: string, to: string) => ({ from: iso(`${d}T${from}`), to: iso(`${d}T${to}`) });
const day = (d: number, sunny: [string, string][] = [], x: Partial<SunDay> = {}): SunDay => ({ date: `2026-12-${d}`, sunny: sunny.map(([a, b]) => spell(d, a, b)), best: null, hours: [], each: [], ...x });
const roof = (x: Partial<Roof> = {}): Roof => ({ id: 'a', name: 'Roof', lat: 50.87, lon: .01, place: 'Lewes', faces: 's', pitch: 35, kw: 3.6, ...x });

test('today and tomorrow in one line, whatever the time', () => {
  const both = [day(21, [['11:00', '15:00']]), day(22, [['10:00', '14:00']])], says = (d: SunDay[], now = NOW) => sunSays(d, Z, now);
  assert.equal(says(both), 'Sun on your panels from 11:00 to 15:00 today, and from 10:00 to 14:00 tomorrow.');
  assert.equal(says(both, at('21T12:30')), 'Sun on your panels now, until 15:00, and from 10:00 to 14:00 tomorrow.');
  assert.equal(says(both, at('21T15:00')), 'No more sun on your panels today. Tomorrow, from 10:00 to 14:00.');
  assert.equal(says([day(21, [['09:00', '10:00'], ['12:00', '13:00']]), day(22)], at('21T09:30')), 'Sun on your panels now, until 10:00, then from 12:00 to 13:00. Not much tomorrow.');
  assert.equal(says([day(21, [['10:00', '11:00'], ['12:00', '13:00']])]), 'Sun on your panels from 10:00 to 11:00 and 12:00 to 13:00 today.');
  assert.equal(says([day(21), day(22, [['10:00', '14:00']])]), 'Not much sun on your panels today. Tomorrow, from 10:00 to 14:00.');
  assert.equal(says([day(21), day(22)]), 'Not much sun on your panels today or tomorrow.'); assert.equal(says([day(21, [['08:00', '09:00']]), day(22)]), 'No more sun on your panels today, and not much tomorrow.');
  assert.equal(says([day(21)]), 'Not much sun on your panels today.'); assert.equal(says([day(22)]), 'Not much sun on your panels tomorrow.'); assert.equal(says([]), '');
});
test('what was kept from yesterday only says what’s still to come', () => {
  const kept = [day(21, [['11:00', '15:00']]), day(22, [['10:00', '14:00']])], left = daysLeft(kept, Z, at('22T09:00')); assert.deepEqual(left.map((d) => d.date), ['2026-12-22']); assert.equal(sunSays(left, Z, at('22T09:00')), 'Sun on your panels from 10:00 to 14:00 today.');
  assert.deepEqual(daysLeft(kept, Z, at('24T09:00')), []); assert.deepEqual(daysLeft(undefined, Z, NOW), []); assert.equal(firstDay(kept, NOW), 0); assert.equal(firstDay(kept, at('21T15:00')), 1); assert.equal(firstDay([day(21), day(22)], NOW), 0); assert.equal(firstDay(left, NOW), 0);
});
test('when they’ll do best, and about how much there’d be, when their size is known', () => {
  const d = [day(21, [['11:00', '15:00']], { best: spell(21, '12:00', '14:00'), kwh: 9.24 }), day(22, [['10:00', '14:00']], { best: spell(22, '11:00', '13:00'), kwh: 4 })], says = (now: number, x = d) => bestSays(x, Z, now);
  assert.equal(says(NOW), 'They’ll do best today from 12:00 to 14:00, a good time for the washing machine. They could make about 9.2 kWh today and 4 kWh tomorrow.');
  assert.match(says(at('21T12:10')), /^They’re at their best now, until 14:00: a good time for the washing machine\./); assert.match(says(at('21T14:00')), /^They’ll do best tomorrow from 11:00 to 13:00/);
  assert.equal(says(NOW, [day(21), day(22)]), '');
});
test('the shape of the day is always against all they could do', () => {
  const hours = ['10', '11', '12', '13'].map((h, i) => ({ at: iso(`21T${h}:00`), power: [.05, .4, .62, .3][i]! })), each = [{ roof: 'a', name: 'Front', sunny: [spell(21, '11:00', '13:00')] }, { roof: 'b', name: 'Garage', sunny: [] }], c = sunChart(day(21, [], { hours, each }), Z, '2026-12-21');
  assert.equal(c.label, 'Sun on your panels today, by the hour'); assert.equal(c.summary, 'Strongest at about 12:00, at 62% of full power.'); assert.equal(c.zero, true); assert.equal(c.least, 50); assert.deepEqual(c.points.map((x) => Math.round(x.value!)), [5, 40, 62, 30]);
  assert.equal(c.points[1]!.at, '11:00 to 12:00'); assert.equal(c.points[1]!.said, '40% of full power. Sun on Front.'); assert.equal(c.points[3]!.said, '30% of full power.'); assert.deepEqual(c.points.map((x) => x.tick), [undefined, undefined, '12:00', undefined]);
  assert.deepEqual(eachSays(day(21, [], { each }), Z), [['Front', '11:00 to 13:00'], ['Garage', 'Not much sun']]); assert.deepEqual(eachSays(day(21, [], { each: each.slice(0, 1) }), Z), []); assert.equal(sunChart(day(21), Z, '2026-12-21').summary, '');
});
test('panels in plain words', () => {
  const a = roof(), b = roof({ id: 'b', place: 'Whitby', faces: 'nw', pitch: 10, kw: null });
  assert.equal(roofSays(a, [a]), 'Faces south at 35°. 3.6 kW.'); assert.equal(roofSays(b, [a, b]), 'Whitby. Faces north-west at 10°.'); assert.equal(roofSays(roof({ pitch: 0 }), []), 'Flat. 3.6 kW.'); assert.equal(roofSays(roof({ pitch: 90, kw: null }), []), 'Upright, facing south.');
  assert.equal(faces.length, 8); assert.equal(faces[0]!.label, 'South'); assert.ok(!slopes(35).some((s) => s.value === '37')); const odd = slopes(37).map((s) => s.value); assert.equal(odd[odd.indexOf('35') + 1], '37', 'theirs is there, in its place');
  assert.deepEqual(['', '3.6', '3,6 kW', '4kWp', ' 0.1 ', '50'].map(sizeFrom), [null, 3.6, 3.6, 4, .1, 50]); assert.deepEqual(['0', '0.04', '51', 'four', 'kW', '-3', '1e9'].map(sizeFrom), Array(7).fill(undefined));
  assert.equal(nameFor([]), 'Roof'); assert.equal(nameFor([{ name: 'roof' }]), 'Roof 2'); assert.equal(nameFor([{ name: 'Roof' }, { name: 'Roof 2' }]), 'Roof 3'); assert.deepEqual(roofsOf(undefined), []); assert.deepEqual(roofsOf({ choices: { rain: [], warn: [], outings: [], also: [] } } as unknown as Chosen), []);
});
test('one put in, changed or put back goes among those there are now, whatever another device did', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => roof({ id })) as [Roof, Roof, Roof], ids = (l: Roof[]) => l.map((r) => r.id).join(''); assert.equal(ids(withRoof([a, b], c)), 'abc'); assert.equal(ids(withRoof([a, c], b, 1)), 'abc', 'back where it was'); assert.equal(ids(withRoof([], c, 2)), 'c');
  const now = withRoof([a, b], roof({ id: 'a', kw: 9 })); assert.deepEqual([ids(now), now[0]!.kw], ['ab', 9]); assert.equal(ids(withRoof([a, b], b)), 'ab', 'asked twice, it’s there once');
});
