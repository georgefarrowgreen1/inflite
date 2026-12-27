// What someone else sees of a ride: never the door it began at.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { defaultName } from '../src/index.ts'; import { clearOf, outlineOf, plainName, shownOf, type ShownFrom } from '../src/shown.ts';

type At = [number, number]; const HOME: At = [50.8737, .0089], M = 1 / 111195, K = Math.cos(HOME[0] * Math.PI / 180);
/** So many metres north and east of the door. */
const from = (north: number, east: number, at = HOME): At => [at[0] + north * M, at[1] + east * M / K], apart = (a: At, b: At) => Math.hypot((a[0] - b[0]) / M, (a[1] - b[1]) / M * K);
/** (as anything else writes one) */
function written(all: At[]): string { let s = '', y = 0, x = 0; const put = (n: number) => { let v = n < 0 ? ~(n << 1) : n << 1; while (v >= 32) { s += String.fromCharCode((32 | v & 31) + 63); v >>= 5; } s += String.fromCharCode(v + 63); }; for (const [a, b] of all) { const p = Math.round(a * 1e5), q = Math.round(b * 1e5); put(p - y); put(q - x); y = p; x = q; } return s; }
/** Round a circle of this radius, from the door and back to it. */
const loop = (r: number, n = 200, at = HOME) => Array.from({ length: n + 1 }, (_, i) => from(r * Math.sin(i / n * 2 * Math.PI), r - r * Math.cos(i / n * 2 * Math.PI), at));
const points = (d: string) => [...d.matchAll(/[ML](\d+) (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
const nearest = (all: At[], to: At) => Math.min(...all.map((p) => apart(p, to)));

test('nothing within half a kilometre of either end is left, however it was ridden', () => {
  const there = from(9000, 4000), lines: Record<string, At[]> = {
    'a loop': loop(3000), 'a short loop': loop(700), 'one way': [HOME, from(3000, 500), from(6000, 4500), there], 'there and back': [HOME, from(4000, 200), from(8000, 1000), from(4000, 200), HOME],
    'past the door halfway': [...loop(2500), ...loop(-2500)], 'three laps past it': [...loop(1500), ...loop(1500), ...loop(1500)], 'two points a long way apart, with the door between them': [HOME, from(5000, 0), from(5000, 3000), from(-5000, -3000), from(-5000, 4000), from(-900, 900), HOME],
    'a door at the bottom of it all': [HOME, from(100, 2000), from(2000, 4000), from(4000, 0), from(2000, -4000), from(100, -2000), HOME] };
  for (const [name, all] of Object.entries(lines)) { const left = clearOf(written(all)); assert.ok(left.length > 2, `${name}: something’s left`); for (const end of [all[0]!, all.at(-1)!]) assert.ok(nearest(left, end) >= 499, `${name}: ${Math.round(nearest(left, end))} m`); }
});
test('and more goes from a longer one: an eighth at each end, and what comes back near them', () => {
  const all = Array.from({ length: 101 }, (_, i) => from(i * 1000, 0)), left = clearOf(written(all)); assert.ok(apart(left[0]!, HOME) >= 13_600, 'the box is a hundred kilometres across'); assert.ok(apart(left.at(-1)!, all[100]!) >= 13_600);
  for (const end of [clearOf(written(loop(3000)))[0]!, clearOf(written(loop(3000))).at(-1)!]) assert.ok(apart(end, HOME) >= 2290, 'an eighth of the way round, where the box is only 6 km across');
});
test('the ends aren’t always cut at the same distance, or a few rides would point at the door', () => {
  const cut = [2900, 2950, 3000, 3050, 3100, 3150].map((r) => apart(clearOf(written(loop(r)))[0]!, HOME) / r); assert.ok(Math.max(...cut) - Math.min(...cut) > .05, String(cut)); const round = Array.from({ length: 20 }, () => loop(100, 24)).flat(), far = [19_900, 19_950, 20_000, 20_050, 20_100].map((m) => apart(clearOf(written([...round, from(m, 0)]))[0]!, HOME) / m); assert.ok(Math.max(...far) - Math.min(...far) > .01, `nor after twenty times round the block: ${far}`); assert.equal(outlineOf(written(loop(3000))), outlineOf(written(loop(3000))), 'and one ride is always cut the same');
});
test('it’s one stretch of road, never two with a jump between them past the door', () => { for (const all of [[...loop(2500), ...loop(-2500)], loop(3000)]) { const left = clearOf(written(all)); for (let i = 1; i < left.length; i++) assert.ok(apart(left[i - 1]!, left[i]!) < 50, `a jump of ${Math.round(apart(left[i - 1]!, left[i]!))} m`); } });
test('its box is drawn round what’s left, so an empty side can’t say where the rest was', () => {
  for (const all of [loop(3000), [HOME, from(3000, 500), from(6000, 4500), from(9000, 4000)], [HOME, from(3000, 0), from(8000, 1000), from(8000, 2000), from(3000, 1000), HOME] as At[]]) {
    const p = points(outlineOf(written(all))!), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), wide = Math.max(...xs) - Math.min(...xs), tall = Math.max(...ys) - Math.min(...ys); assert.ok(p.length <= 48 && p.length > 2); assert.ok(Math.max(wide, tall) >= 87, `${wide} by ${tall}`); for (const v of [...xs, ...ys]) assert.ok(v >= 0 && v <= 100);
    assert.ok(Math.abs((Math.max(...xs) + Math.min(...xs)) / 2 - 50) <= 1 && Math.abs((Math.max(...ys) + Math.min(...ys)) / 2 - 50) <= 1, 'in the middle of it');
  }
});
test('north is up, and east is right', () => { const p = points(outlineOf(written([HOME, from(4000, 0), from(8000, 0), from(8000, 8000), from(8000, 12000)]))!); assert.ok(p.at(-1)![0] > p[0]![0]); assert.ok(p.at(-1)![1] < p[0]![1]); });
test('nothing at all when too little is left, or there’s nothing to read', () => {
  for (const [name, line] of [['round the block', written(loop(200))], ['to the station', written([HOME, from(900, 0)])], ['one place', written([HOME])], ['standing still', written([HOME, HOME, HOME])], ['empty', ''], ['cut short', written(loop(3000)).slice(0, 7)], ['not a line', 'no such line!!'], ['off the map', '~~~~~~~~~~~~~~~~~~~~~~~~']] as const) assert.equal(outlineOf(line), null, name);
  assert.equal(outlineOf(null), null); assert.equal(outlineOf(undefined), null);
});
test('across the line where the date changes, it’s still one ride', () => { const at: At = [-17, 179.99], p = loop(3000, 200, at).map(([a, b]): At => [a, b > 180 ? b - 360 : b]), here = points(outlineOf(written(p))!), xs = here.map((q) => q[0]); assert.ok(new Set(xs).size > 10, 'not two dots at either side'); });
test('a day’s ride at a reading a second is no trouble', () => { const n = 40_000, all = Array.from({ length: n }, (_, i) => from(60_000 * Math.sin(i / n * 2 * Math.PI) + 30 * Math.sin(i), 60_000 - 60_000 * Math.cos(i / n * 2 * Math.PI))), line = written(all), began = process.cpuUsage(); assert.ok(outlineOf(line)); /* (its own time, however busy the machine is) */ assert.ok(process.cpuUsage(began).user < 2e6); });

const done: ShownFrom = { title: 'Ditchling loop', sport: 'ride', day: '2026-12-21', minutes: 74, distance: 28400.4, climb: 412.2, indoor: false, line: written(loop(3000)) };
test('what others get is these and nothing else, whatever else is known', () => {
  const all = { ...done, starts: '2026-12-21T10:02:00Z', power: 188, heart: 141, load: 61, notes: 'Knee hurts', sums: { np: 188 }, device: 'Edge' }; assert.deepEqual(shownOf(all, false), { name: 'Ditchling loop', sport: 'ride', day: '2026-12-21', minutes: 74, distance: 28400, climb: 412, indoor: false });
  assert.deepEqual(Object.keys(shownOf(all, true)).sort(), ['climb', 'day', 'distance', 'indoor', 'minutes', 'name', 'shape', 'sport']); assert.equal(shownOf(all, true).shape, outlineOf(done.line)); assert.equal(shownOf({ ...done, line: null }, true).shape, null, 'asked for, and there isn’t one'); assert.ok(!('distance' in shownOf({ ...done, distance: undefined, climb: null }, false)));
});
test('a name a machine made from when or where it began loses that part; one a person wrote stays', () => {
  const said: [string, string][] = [['Morning Ride', 'Ride'], ['Afternoon Mountain Bike Ride', 'Mountain Bike Ride'], ['Lunch Run', 'Run'], ['Evening Weight Training', 'Weight Training'], ['Early Morning Ride', 'Ride'], ['Lunchtime Run', 'Run'], ['Morning ride', 'Ride'], ['evening gravel ride', 'Gravel ride'], ['Lewes Cycling', 'Cycling'], ['Lewes Road Cycling', 'Road Cycling'], ['Bury St Edmunds Trail Running', 'Trail Running'], ['Brighton and Hove Open Water Swimming', 'Open Water Swimming'], ['Lewes - Threshold', 'Lewes - Threshold'],
    ['2026-12-21-10-02-33', 'Ride'], ['20261221T100233', 'Ride'], ['Ride 2026-12-21 10:02', 'Ride'], ['Ride at 07:45', 'Ride'], ['activity_2026_12_21 10.02', 'Ride'], ['21/12/2026 07:45', 'Ride'], ['Dec 21, 2026, 7:45 AM', 'Ride'], ['Ride 7.45pm', 'Ride'],
    ['Cycling', 'Cycling'], ['Indoor Cycling', 'Indoor Cycling'], ['Ditchling loop', 'Ditchling loop'], ['Morning ride with Tom', 'Morning ride with Tom'], ['Morning', 'Morning'], ['Night ride to Whitby', 'Night ride to Whitby'], ['10.5 pmax efforts', '10.5 pmax efforts'], ['Good Friday Ride', 'Good Friday Ride'], ['Into the sea', 'Into the sea'], ['3 x 12:00 at tempo', '3 x 12:00 at tempo'], ['', 'Ride'], ['  ', 'Ride']];
  for (const [title, name] of said) assert.equal(plainName(title, 'ride'), name, title); assert.equal(plainName('2026-12-21 10:02', 'run'), 'Run'); assert.equal(plainName('', 'other'), 'Activity');
});
test('the name InFlite gives one that has none never says when it was, whatever it is and whenever', () => {
  for (const sport of ['ride', 'run', 'swim', 'walk', 'row', 'strength', 'other'] as const) for (const indoor of [false, true]) for (let h = 0; h < 24; h++) { const name = defaultName(sport, new Date(2026, 1, 1, h).getTime(), indoor), said = plainName(name, sport); assert.ok(!/morning|afternoon|evening|night|lunch/i.test(said), `${name}: ${said}`); assert.match(said, /^\p{Lu}/u); }
});
