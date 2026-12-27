// The ground a year or a ride is drawn as: it's always inside its picture, whatever it's told, and nothing's written over it that needn't be.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { facetsOf, heightsOf, hillsOf, landOf, placed, through, type Height, type LandOf } from '../src/more/land.ts';
const year: Height[] = [0, .15, .3, .4, .6, .8, 1].map((at, i) => ({ at, value: [36, 41, 47, 56, 52, 45, 42][i]! })), of = (points: Height[], over: Partial<LandOf> = {}): LandOf => ({ points, lo: Math.min(...points.map((p) => p.value)), hi: Math.max(...points.map((p) => p.value)), wide: 390, tall: 440, top: 180, foot: 400, ...over }) as LandOf;

test('it goes through every height it’s given, and never past the ones beside it', () => {
  const go = through(year); for (const p of year) assert.ok(Math.abs(go(p.at) - p.value) < 1e-6); for (let x = 0; x <= 1; x += .01) assert.ok(go(x) >= 36 - 1e-6 && go(x) <= 56 + 1e-6, `at ${x}`);
});
test('the ground’s inside its picture, for a year, a flat one, one week and nothing', () => {
  for (const points of [year, year.map((p) => ({ ...p, value: 40 })), [{ at: .5, value: 9 }], [{ at: 0, value: 0 }, { at: 1, value: 0 }]]) for (const wide of [280, 390, 1080]) { const l = landOf(of(points, { wide })); for (let x = 0; x <= wide; x += 7) { const y = l.y(x); assert.ok(Number.isFinite(y) && y >= 0 && y <= 440, `${points.length} points, ${wide} wide, ${y} at ${x}`); } for (const f of facetsOf(l)) assert.ok(!/NaN|Infinity/.test(f.d)); }
});
test('hills are as long as each part and as high as it’s hard', () => {
  const h = hillsOf([{ for: 10, hard: .5 }, { for: 20, hard: 1 }, { for: 10, hard: .5 }]), at = through(h); assert.ok(at(.5) > at(.1) && at(.5) > at(.9)); assert.ok(h.every((p, i) => p.at >= 0 && p.at <= 1 && (!i || p.at >= h[i - 1]!.at))); assert.ok(hillsOf([]).length > 0, 'a day with nothing in it is gentle ground');
});
test('a ride’s own heights are few, in order, and go over what wasn’t read', () => {
  const h = heightsOf(Array.from({ length: 5000 }, (_, i) => i % 7 === 0 || i > 3000 && i < 3400 ? null : 100 + 50 * Math.sin(i / 400))); assert.ok(h.length > 20 && h.length <= 91); assert.ok(h.every((p) => Number.isFinite(p.value) && p.value >= 49 && p.value <= 151)); assert.deepEqual(heightsOf([]).filter((p) => !Number.isFinite(p.value)), []);
});
test('names keep off each other and inside the picture', () => {
  const all = [{ x: 100, y: 200, name: 'Summit 160', detail: '16 May', main: true }, { x: 110, y: 205, name: 'Coast 100', detail: '25 May' }, { x: 386, y: 210, name: 'Hills of the south', detail: '1 October' }], out = placed(all, { wide: 390, top: 60, em: 13, ground: () => 220 } as Parameters<typeof placed>[1]); assert.ok(out[0], 'the big one is always named'); for (const p of out) if (p) assert.ok(p.x >= 0 && p.x <= 390 && p.y >= 0);
  const [a, b] = out; if (a && b) assert.ok(Math.abs(a.y - b.y) > 12 || a.side !== b.side, 'two names in one place');
});
