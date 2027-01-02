// The weather along a route for every time there is to leave (../src/native/near-way.ts): the web's own sums and words for each. All of it's made up. WRITE=1 writes the app's own examples.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { lengthOf, type Line } from '@inflite/fit/route/line.ts'; import { spots } from '@inflite/fit/route/sample.ts';
import { lookAt, windSaid, type Riding } from '../src/screens/fitness/routes/start.ts'; import { instantOn } from '../src/parts/words.ts';
import { risesOf, timesOf, wayPart, type WayIn } from '../src/native/near-way.ts'; import { nearOver, keepOwn, first, overDoes } from '../src/native/near-over.ts'; import { goodNear, kept } from './native-near-good.ts';
const DAY = '2026-12-28', zone = 'Europe/London', at = (t: string) => instantOn(zone, DAY, t), line: Line = [[54.5, -3.1], [54.5, -3.0], [54.56, -3.0], [54.56, -3.1], [54.5, -3.1]], asked = spots(line);
const hour = (h: number, o: object = {}) => ({ at: at(`${String(h).padStart(2, '0')}:00`), temp: 4 + (h - 8) * .6, feels: 2, sky: 'cloud', rain: false, mm: 0, chance: 10, wind: 24, gust: 38, dir: 270, humid: 80, ...o });
const along = (o: (h: number) => object = () => ({})) => ({ day: DAY, zone, until: '2027-01-05', updated: null, credit: 'Open-Meteo', warnings: [], spots: asked.map(() => ({ rise: at('08:25'), set: at('15:52'), hours: Array.from({ length: 24 }, (_, h) => hour(h, o(h))) })) }) as unknown as Riding['along'];
const riding = (o: Partial<Riding> = {}): Riding => ({ line, distance: lengthOf(line), minutes: 112, asked, along: along(), busy: [], ...o }), rises = Array.from({ length: 200 }, (_, i) => 90 + 130 * Math.sin(i / 200 * Math.PI) ** 2 + 20 * Math.sin(i / 7));
const part = (o: Partial<WayIn> = {}) => wayPart({ riding: riding(), range: { first: '08:00', last: '15:45' }, at: '10:30', mine: false, goes: true, heights: rises, instant: (t) => Date.parse(at(t)), ...o });
const sheet = (x: ReturnType<typeof part>, title = 'The weather along it') => goodNear({ at: '/~over', title, look: 'plain', shape: 'f', parts: [{ id: 'way', k: 'nearWay', ...x }, { id: 'pick:Day', k: 'pick', label: 'Day', on: DAY, items: [{ id: DAY, label: 'Monday' }, { id: '2026-12-29', label: 'Tuesday' }] }, { id: 'say', k: 'say', text: 'Open-Meteo', quiet: true }] });
test('every quarter of an hour there is, and the ride’s own time', () => { assert.equal(timesOf({ first: '08:00', last: '15:45' }).length, 32); assert.deepEqual(timesOf({ first: '09:00', last: '09:30' }, '09:10'), ['09:00', '09:10', '09:15', '09:30']); });
test('each says what the web says of it', () => {
  const p = part(), its = p.starts[p.rest]!, l = lookAt(riding(), Date.parse(at('10:30'))); assert.equal(its.time, '10:30'); assert.ok(windSaid(l.parts).startsWith(its.title)); assert.equal(its.spans.length, l.parts.length); assert.equal(its.spans.at(-1)!.to, 1);
  assert.equal(its.to, 90); assert.equal(its.stops.length, 13); assert.match(its.stops[0]!.says, /^10:30, 0/); assert.equal(its.sums.length, 3); assert.ok(its.stops.every((s) => /^Wind (against|across|behind) you$/.test(s.under)));
  kept('near-way', sheet(p));
});
test('a ride that’s planned is moved, and what it runs into is said', () => { const p = part({ riding: riding({ busy: [{ at: Date.parse(at('11:00')), until: Date.parse(at('12:00')), title: 'Lunch with Ada Lind' }], along: along((h) => h >= 11 ? { rain: true, sky: 'rain', mm: 1.2, chance: 90 } : {}) }), mine: true, own: '10:30' }); assert.equal(p.word, 'Move the ride to'); assert.equal(p.own, p.rest); assert.match(p.starts[p.rest]!.bad!, /Ada Lind/); assert.match(p.starts[p.rest]!.stops.at(-1)!.under, /and rain$/); kept('near-way-rain', sheet(p)); });
test('no wind, no heights and no forecast for some of it', () => {
  const calm = part({ riding: riding({ along: along(() => ({ wind: 2, gust: 4 })) }), heights: [] }); assert.deepEqual(calm.heights, []); assert.equal(calm.starts[calm.rest]!.title, 'Little wind');
  const none = part({ riding: riding({ along: { ...along(), spots: asked.map(() => ({ hours: [] })) } as Riding['along'] }), goes: false }); assert.equal(none.press, undefined); assert.ok(none.starts.every((s) => !s.stops.length && s.title === 'No forecast for all of it')); kept('near-way-none', sheet(none));
});
test('a route that’s nearly flat isn’t drawn as hills', () => { assert.ok(Math.max(...risesOf([10, 12, 11, 14])) < .1); assert.equal(Math.max(...risesOf(rises)), 1); assert.deepEqual(risesOf(undefined), []); });
test('longest day, still small enough to send', () => assert.ok(JSON.stringify(part({ range: { first: '04:00', last: '21:45' } })).length < 160_000));
test('a sheet’s own part is there while it’s open and gone after', () => {
  const over = { querySelector: () => ({ getAttribute: () => 'way' }) } as unknown as Element, p = { title: 'x', look: 'plain' as const, parts: [] }; assert.equal(nearOver(p, over), p);
  const gone = keepOwn('way', { set: first({ id: 'way', k: 'nearWay', ...part() }), does: { 'way:go': () => 1 } }); assert.equal(nearOver(p, over).parts[0]!.id, 'way'); assert.ok(overDoes(over)['way:go']); gone(); assert.equal(nearOver(p, over), p); assert.deepEqual(overDoes(over), {});
});
test('one time, one that’s gone, a flat route, no length, and hundreds of things on: each is still sound', () => {
  const tries: [string, Partial<WayIn>][] = [['one time', { range: { first: '10:30', last: '10:30' } }], ['a time that isn’t among them', { at: '23:45' }], ['its own, out of them all', { own: '05:10', mine: true }], ['flat', { heights: Array.from({ length: 50 }, () => 12) }], ['below the sea', { heights: [-20, -400, 30] }], ['no length', { riding: riding({ distance: 0 }) }], ['no time', { riding: riding({ minutes: 0 }) }],
    ['a day long', { riding: riding({ minutes: 1500, distance: 900000 }) }], ['hundreds of things on', { riding: riding({ busy: Array.from({ length: 400 }, (_, i) => ({ at: Date.parse(at('09:00')) + i * 6e4, until: Date.parse(at('09:00')) + i * 6e4 + 6e5, title: 'Ada Lind '.repeat(50) })) }) }], ['no forecast', { riding: riding({ along: { ...along(), spots: asked.map(() => ({ hours: [] })) } as unknown as Riding['along'] }) }], ['all night', { range: { first: '00:00', last: '23:45' } }]];
  for (const [name, o] of tries) try { sheet(part(o)); } catch (e) { assert.fail(`${name}: ${(e as Error).message.slice(0, 300)}`); }
});
