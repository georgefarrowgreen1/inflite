// What Weather keeps on a device for someone with no account: places, home, how their page is arranged and when they travel.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
const box = new Map<string, string>(), heard: ((e: { key: string | null }) => void)[] = []; let full = false;
Object.assign(globalThis, { localStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('full'); box.set(k, v); }, removeItem: (k: string) => { box.delete(k); } }, addEventListener: (n: string, f: (e: { key: string | null }) => void) => { if (n === 'storage') heard.push(f); } });
const { dropPlace, here, isKept, keepPlace, letGo, makeHome, readIn, setHere } = await import('../src/parts/weather/device.ts'), KEY = 'inflite:weather', LEEDS = { name: 'Leeds', lat: 53.8, lon: -1.55 }, LISBON = { name: 'Lisbon', lat: 38.72, lon: -9.14 }, none = { places: [], home: null, page: null, commute: null };
const again = () => { for (const f of heard) f({ key: KEY }); }; beforeEach(() => { full = false; box.clear(); again(); });

test('a place kept twice is there once, by where it is, and it’s there after a reload', () => {
  keepPlace(LEEDS); keepPlace({ name: 'Leeds again', lat: 53.803, lon: -1.551 }); keepPlace(LISBON); assert.deepEqual(here.value.places, [LEEDS, LISBON]); again(); assert.deepEqual(here.value.places, [LEEDS, LISBON]);
  dropPlace(LEEDS); again(); assert.deepEqual(here.value.places, [LISBON]); assert.equal(JSON.parse(box.get(KEY)!).v, 1);
});
test('no more than twenty, and it says when there’s no room', () => { for (let i = 0; i < 20; i++) assert.equal(keepPlace({ name: `${i}`, lat: i, lon: i }), true); assert.equal(keepPlace(LEEDS), false); assert.equal(here.value.places.length, 20); });
test('home is one of them or not, and can be none', () => { makeHome(LEEDS); again(); assert.deepEqual(here.value.home, LEEDS); assert.deepEqual(here.value.places, []); makeHome(null); assert.equal(here.value.home, null); assert.equal(box.has(KEY), false, 'nothing is kept of nothing'); });
test('nonsense there is nothing, and what makes sense beside it stays', () => {
  for (const x of ['', 'null', '[]', '{', '7', '{"v":9}']) assert.deepEqual(readIn(x), none, x); assert.deepEqual(readIn(null), none);
  assert.deepEqual(readIn(JSON.stringify({ v: 1, places: [LEEDS, { name: 'x', lat: 200, lon: 0 }, 4], home: { lat: 1 }, page: { order: ['map', 'nonsense'], off: 'x' }, commute: { on: true, am: '25:00', pm: '17:30' } })), { places: [LEEDS], home: null, page: { order: ['map'], off: [] }, commute: null });
  assert.deepEqual(readIn(JSON.stringify({ v: 1, commute: { on: true, am: '08:00', pm: '17:30' } })).commute, { on: true, am: '08:00', pm: '17:30' });
});
test('a part that’s handed to an account goes, and the rest stays', () => { keepPlace(LEEDS); makeHome(LISBON); setHere({ commute: { on: true, am: '08:00', pm: '17:30' }, page: { order: [], off: ['map'] } }); letGo('places', 'home'); again(); assert.deepEqual(here.value, { places: [], home: null, page: { order: [], off: ['map'] }, commute: { on: true, am: '08:00', pm: '17:30' } }); letGo('page', 'commute'); assert.equal(box.has(KEY), false); });
test('with storage full or off it lasts until it’s closed, nothing breaks, and it’s known that it wasn’t kept', () => { assert.equal(isKept(), true); full = true; assert.equal(keepPlace(LEEDS), true); assert.deepEqual(here.value.places, [LEEDS]); assert.equal(isKept(), false); assert.equal(keepPlace(LEEDS), true); assert.equal(isKept(), false, 'nor is it by asking again'); full = false; keepPlace(LISBON); assert.equal(isKept(), true); });
test('another tab’s change is seen here, and somebody else’s key isn’t read', () => { box.set(KEY, JSON.stringify({ v: 1, places: [LISBON] })); for (const f of heard) f({ key: 'other' }); assert.deepEqual(here.value.places, []); again(); assert.deepEqual(here.value.places, [LISBON]); });
