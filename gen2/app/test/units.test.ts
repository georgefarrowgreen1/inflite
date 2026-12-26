// The units someone reads: every figure follows all five, in Weather, Day, Fitness and an item's own page; whose choice they are,
// and when a device gives its own to the account; and that nothing in an address says more exactly than a kilometre where someone is.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { signal } from '@preact/signals';
import type { Item } from '@inflite/contract'; import type { Me } from '@inflite/client';
import { followUnits, fromOlder, keepHere } from '../src/parts/chosen-units.ts';
import { strip } from '../src/parts/days.ts'; import { factsOf } from '../src/parts/facts.ts';
import { found, pressure, really, spotFrom, spotHref, toKm, waves, wet } from '../src/parts/sky.ts';
import { METRIC, degrees, distance, height, speed, units, unitsFrom, type Units } from '../src/parts/words.ts';
import { answer } from '../src/screens/ask/answers.ts'; import { understand } from '../src/screens/ask/read.ts'; import { clock, records } from './ask-world.ts';
import { longest, metresFrom } from '../src/screens/fitness/route.ts'; import { MEASURES, outThen, paceOf } from '../src/screens/fitness/week.ts';

const US: Units = { temp: 'f', speed: 'mph', rain: 'in', distance: 'mi', pressure: 'inhg' }, SEA: Units = { temp: 'c', speed: 'kn', rain: 'mm', distance: 'km', pressure: 'mmhg' };
const kept = new Map<string, string>(), KEY = 'weather-units'; Object.assign(globalThis, { localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
beforeEach(() => { kept.clear(); units.value = METRIC; });

test('every figure follows the units, wherever it is', () => {
  const all = () => [degrees(-3), speed(100), distance(48_000), distance(1609.344), distance(900), height(610), wet(5, units.value), pressure(1013, units.value), waves(1.2, units.value)];
  assert.deepEqual(all(), ['−3°', '100 km/h', '48 km', '1.6 km', '0.9 km', '610 m', '5 mm', '1,013 hPa', '1.2 m']);
  units.value = US; assert.deepEqual(all(), ['27°', '62 mph', '30 miles', '1 mile', '0.6 miles', '2,001 ft', '0.20 in', '29.91 inHg', '3.9 ft']);
  units.value = SEA; assert.deepEqual(all(), ['−3°', '54 knots', '48 km', '1.6 km', '0.9 km', '610 m', '5 mm', '760 mmHg', '1.2 m']); units.value = { ...METRIC, speed: 'ms' }; assert.equal(speed(36), '10 m/s');
  // (and what's told which is in those, whatever they read)
  assert.deepEqual([degrees(10, US), speed(100, US), distance(48_000, US), height(610, US), degrees(10)], ['50°', '62 mph', '30 miles', '2,001 ft', '10°']);
});
test('Day’s strip is as warm as they read it', () => {
  const hours = [6, 7, 8, 9, 10, 11].map((h) => ({ time: `${String(h).padStart(2, '0')}:00`, at: `2026-12-21T${String(h).padStart(2, '0')}:00:00.000Z`, temp: 10, rain: false, label: 'Clear' })) as unknown as Parameters<typeof strip>[0];
  const warm = () => [...new Set(strip(hours, 0, false).map((h) => h.temp))]; assert.deepEqual(warm(), [10]); units.value = US; assert.deepEqual(warm(), [50]);
});
test('Fitness: how far, how high, how fast, and what it will be like out', () => {
  const ride = { data: { sport: 'ride', distance: 40_000, minutes: 100 } } as unknown as Parameters<typeof paceOf>[0], run = { data: { sport: 'run', distance: 10_000, minutes: 50 } } as unknown as Parameters<typeof paceOf>[0], pace = () => [paceOf(ride), paceOf(run)].map((x) => x?.[1]);
  assert.deepEqual(pace(), ['24.0 km/h', '5:00 a km']); assert.deepEqual([metresFrom('30'), metresFrom('300'), metresFrom('301'), longest()], [30_000, 300_000, null, 300]);
  const axis = (k: 'distance' | 'climb', metres: number) => { const m = MEASURES.find((x) => x.value === k)!; return [m.name(metres), m.axis(metres / m.per)]; }; assert.deepEqual([axis('distance', 48_000), axis('climb', 610)], [['48 km', '48 km'], ['610 m', '610 m']]);
  units.value = US; assert.deepEqual(pace(), ['14.9 mph', '8:03 a mile']); assert.deepEqual([metresFrom('30'), metresFrom('30 km'), metresFrom('186'), metresFrom('187'), metresFrom('0.5'), longest()], [48_280, 30_000, 299_338, null, null, 186]);
  assert.deepEqual([axis('distance', 48_280.32), axis('climb', 609.6)], [['30 miles', '30 mi'], ['2,000 ft', '2,000 ft']]);
});
test('Ask: how warm, how windy, how far and how high', async () => {
  const asks = (q: string) => { const i = understand(q, clock); assert.equal(i.kind, 'ask', q); return answer(i as Extract<typeof i, { kind: 'ask' }>, records(), { typed: q, facts: [] }).then((a) => a.say); }, all = async () => [await asks('how windy will it be tomorrow'), await asks('how much did i climb last week')];
  assert.deepEqual(await all(), ['Tomorrow: wind up to 12 km/h.', '850 m of climbing last week, over 3 sessions.']); units.value = US; assert.deepEqual(await all(), ['Tomorrow: wind up to 7 mph.', '2,789 ft of climbing last week, over 3 sessions.']);
});
test('an item’s own page: how far a letter came is in miles until they’ve chosen', () => {
  const letter = { id: 'itm_1', type: 'message', title: 'A pigeon', space: 's', links: [], data: { kind: 'pigeon', thread: 't', from: 'Tom', miles: 212.4 } } as unknown as Item, far = () => JSON.stringify(factsOf(letter, { zone: 'Europe/London', now: Date.parse('2026-12-21T09:00:00Z') } as Parameters<typeof factsOf>[1])).match(/"text":"([\d.]+ (?:km|miles?))"/)?.[1];
  assert.equal(far(), '212 miles'); units.value = { ...METRIC, temp: 'f' }; assert.equal(far(), '342 km'); units.value = US; assert.equal(far(), '212 miles');
});

/* ---- whose they are ---- */
const who = (u: Units | null, account = 'acc_maya') => ({ account, units: u }) as unknown as Me;
/** An account elsewhere, and this device's page over it. */
function page(o: { here?: Me | null; there?: Units | null; online?: boolean; fails?: boolean } = {}) {
  const at = { me: signal<Me | null>(o.here ?? null), online: signal(o.online ?? true), there: o.there ?? null, fails: o.fails ?? false, asked: 0, put: [] as Units[], again: 0 }, no = () => { if (at.fails) throw new Error('down'); };
  const stop = followUnits({ me: at.me, online: at.online, ask: async () => { at.asked++; no(); return who(at.there); }, put: async (u) => { no(); at.put.push(u); at.there = u; return who(u); }, keep: async (m) => { at.me.value = m; }, again: () => { at.again++; } }); return Object.assign(at, { stop });
}
const settled = () => new Promise((r) => setTimeout(r, 5));
test('they’re the account’s when it has chosen, this device’s own signed out, and otherwise the usual', async () => {
  const p = page(); assert.equal(units.value, METRIC); keepHere(US); assert.deepEqual([units.value, unitsFrom(kept.get(KEY)!)], [US, US]); p.stop(); units.value = METRIC;
  const again = page(); assert.deepEqual(units.value, US, 'there the next time it’s opened'); again.me.value = who(SEA); assert.deepEqual(units.value, SEA); await settled(); assert.equal(kept.has(KEY), false, 'the account had its own, so the device’s are done with'); assert.deepEqual([again.asked, again.put], [0, []]);
  again.me.value = null; assert.equal(units.value, METRIC); again.me.value = who(null, 'acc_tom'); assert.equal(units.value, METRIC); again.stop();
});
test('a device’s own are given to an account that has none, once', async () => {
  kept.set(KEY, '{"temp":"f","speed":"mph","rain":"mm"}'); const mine: Units = { ...METRIC, temp: 'f', speed: 'mph', distance: 'mi' }, p = page({ here: who(null) }); assert.deepEqual(units.value, mine, 'and never flicker to the usual on the way'); await settled();
  assert.deepEqual([p.put, p.asked, kept.has(KEY), units.value], [[mine], 1, false, mine]); p.me.value = who(null); await settled(); assert.equal(p.put.length, 1); p.stop();
});
test('chosen on another device by then, that’s what stands; and only the usual ones kept here say nothing', async () => {
  kept.set(KEY, JSON.stringify(US)); const p = page({ here: who(null), there: SEA }); await settled(); assert.deepEqual([p.put, units.value, kept.has(KEY)], [[], SEA, false]); p.stop();
  kept.set(KEY, JSON.stringify(METRIC)); const q = page({ here: who(null) }); await settled(); assert.deepEqual([q.asked, q.put, kept.has(KEY)], [0, [], false]); assert.equal(units.value, METRIC); q.stop();
});
test('with no connection, or when it can’t be given, it’s shown here all the same and given later', async () => {
  kept.set(KEY, JSON.stringify(US)); const p = page({ here: who(null), online: false }); await settled(); assert.deepEqual([units.value, p.asked, kept.has(KEY)], [US, 0, true]);
  p.fails = true; p.online.value = true; await settled(); assert.deepEqual([p.asked, p.put, kept.has(KEY)], [1, [], true]); p.fails = false; p.online.value = false; p.online.value = true; await settled(); assert.deepEqual([p.put, kept.has(KEY)], [[US], false]); p.stop();
});
test('someone else signing in before it’s answered isn’t given them', async () => {
  kept.set(KEY, JSON.stringify(US)); const p = page({ here: who(null) }); p.me.value = who(SEA, 'acc_tom'); await settled(); assert.deepEqual([p.me.value.account, units.value], ['acc_tom', SEA]); p.stop();
});
test('what InFlite wrote is asked for again when the same person’s change, and not when someone signs in', async () => {
  const p = page({ here: who(null) }); assert.equal(p.again, 0); p.me.value = who(null); assert.equal(p.again, 0); p.me.value = who(US); assert.equal(p.again, 1); p.me.value = null; p.me.value = who(SEA, 'acc_tom'); assert.equal(p.again, 1); p.stop();
});
test('a browser that keeps nothing still shows what’s chosen', () => {
  const was = globalThis.localStorage; Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('storage is off'); } });
  try { const p = page(); keepHere(US); assert.deepEqual(units.value, US); p.stop(); } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: was }); }
});

/* ---- where someone is ---- */
test('no address, and nothing asked with, has a place more exactly than two decimals; a place that’s kept is where it really is', () => {
  const s = { lat: 51.456789, lon: -.976543, label: 'The lock' }; assert.deepEqual(toKm(s), { lat: 51.46, lon: -.98, label: 'The lock' }); assert.deepEqual(toKm({ lat: -.001, lon: 180 }), { lat: 0, lon: 180 });
  for (const h of [spotHref(s), spotHref(s, '2026-12-24'), spotHref(s, 'map')]) { assert.doesNotMatch(h, /\d\.\d{3}/); assert.match(h, /lat=51\.46&lon=-0\.98/); } assert.equal(spotHref({ place: 'plc_1' }), '/weather?place=plc_1');
  const there = spotFrom({ lat: '51.46', lon: '-0.98', label: 'The lock' })!; assert.deepEqual(really({ lat: there.lat!, lon: there.lon! }), { lat: 51.46, lon: -.98 }, 'from someone’s link it’s as near as the link says');
  assert.deepEqual(found(s), toKm(s)); assert.deepEqual(really({ lat: there.lat!, lon: there.lon! }), { lat: 51.456789, lon: -.976543 });
});
test('the older Weather’s, on a device where nobody’s signed in, are this one’s: once, and what it kept stays as it was', () => {
  const theirs = JSON.stringify({ temp: 'f', wind: 'mph', precip: 'in', pressure: 'inhg', clock: '12' }); kept.set('wx:settings', theirs); fromOlder(); assert.deepEqual(unitsFrom(kept.get(KEY)!), US); assert.equal(kept.get('wx:settings'), theirs);
  kept.set(KEY, JSON.stringify(SEA)); fromOlder(); assert.deepEqual(unitsFrom(kept.get(KEY)!), SEA, 'chosen here since'); kept.delete(KEY); fromOlder(); assert.equal(kept.has(KEY), false, 'given to an account since');
  for (const bad of ['{', 'null', '7', '[]', '{"temp":"k"}']) { kept.clear(); kept.set('wx:settings', bad); fromOlder(); assert.ok(!kept.has(KEY) || JSON.stringify(unitsFrom(kept.get(KEY)!)) === JSON.stringify(METRIC), bad); } kept.clear(); fromOlder(); assert.equal(kept.size, 0);
});
