// Where things fall on a map, and what a line is drawn as: sums, with no page.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { finder, fit, moved, nearest, path, perMetre, placer, type Camera } from '../src/map/camera.ts';
import { stretches, wideAt } from '../src/map/layers.ts'; import { FAR, WORDS, land } from '../src/map/style.ts'; import type { At, MapLine } from '../src/map/map.tsx';

const box = { w: 390, h: 300 }, none = { top: 0, right: 0, bottom: 0, left: 0 }, near = (a: number, b: number, by: number, why?: string) => assert.ok(Math.abs(a - b) <= by, `${why ?? ''} ${a} isn’t within ${by} of ${b}`), LOOP: At[] = [[54.36, -.98], [54.44, -.96], [54.45, -.82], [54.37, -.8]];
test('everything is in view, with the room that was asked for, and as near as that lets it be', () => {
  const room = { top: 60, right: 64, bottom: 34, left: 28 }, c = fit(LOOP, box, room)!, all = LOOP.map(placer(c, box)), xs = all.map((s) => s[0]), ys = all.map((s) => s[1]);
  assert.ok(Math.min(...xs) >= 27.9 && Math.max(...xs) <= 390 - 63.9 && Math.min(...ys) >= 59.9 && Math.max(...ys) <= 300 - 33.9, JSON.stringify(all)); assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 298) < .1 || Math.abs(Math.max(...ys) - Math.min(...ys) - 206) < .1, 'it touches both sides one way');
  near((Math.min(...ys) + Math.max(...ys)) / 2, (60 + 300 - 34) / 2, .1, 'in the middle of what’s left');
});
test('one place alone, nothing at all, and places that aren’t any', () => {
  assert.equal(fit([[54.4, -.9]], box, none)!.zoom, 14); assert.equal(fit([], box, none), null); assert.equal(fit([[NaN, 1], [91, 0]], box, none), null); assert.equal(fit([[54.4, -.9], [54.40001, -.9]], box, none)!.zoom, 16, 'never nearer than that');
  const c = fit(LOOP, { w: 390, h: 120 }, { top: 60, right: 64, bottom: 100, left: 28 })!; assert.ok(Number.isFinite(c.zoom) && c.zoom > 6, 'a panel over nearly all of it leaves something');
});
test('it never asks to look past the edge of the world, where there’s nothing to draw and the engine wouldn’t go', () => {
  for (const [all, b] of [[[[51.5, -.12], [-36.85, 174.76]], box], [[[-17.7, 178], [51.5, -.1]], { w: 700, h: 300 }], [[[70, 0], [-60, 1]], box], [[[84.9, 10]], box], [[[0, 0], [0, 179]], { w: 1300, h: 300 }]] as [At[], typeof box][]) { const c = fit(all, b, { top: 28, right: 28, bottom: 46, left: 28 })!, where = placer(c, b), [l, t] = where([85.0511, -180]), [r, d] = where([-85.0511, 180]); assert.ok(l <= .5 && t <= 8 && r >= b.w - .5 && d >= b.h - 8, JSON.stringify([all, c, l, t, r, d])); }
});
test('a spot on the screen and its place are each other’s, whichever way is up', () => {
  for (const turn of [0, 90, 213]) { const c: Camera = { at: [54.4, -.9], zoom: 13.4, turn }; for (const a of LOOP) { const back = finder(c, box)(placer(c, box)(a)); near(back[0], a[0], 2e-6); near(back[1], a[1], 2e-6); } }
  const east = placer({ at: [54.4, -.9], zoom: 13, turn: 90 }, box)([54.4, -.89]); near(east[0], 195, .01); assert.ok(east[1] < 150, 'heading east, east is up'); near(perMetre({ at: [0, 0], zoom: 0 }), 512 / 40_075_017, 1e-12);
  const c: Camera = { at: [54.4, -.9], zoom: 15 }, [x, y] = placer(c, box)(moved([54.4, -.9], 100, 0)); near(x, 195, .01); near(150 - y, 100 * perMetre(c), .3, '100 metres north');
});
test('the nearest point of a line is on the line, not only at its points', () => {
  const c: Camera = { at: [54.4, -.9], zoom: 12 }, where = placer(c, box), line: At[] = [[54.4, -.95], [54.4, -.85], [54.43, -.85]], [ax, ay] = where(line[0]!), [bx] = where(line[1]!);
  assert.deepEqual(nearest(line, [ax + 5, ay + 3], where, 20)!.index, 0); assert.equal(nearest(line, [(ax + bx) / 2 + 9, ay - 6], where, 20)!.index, 1); near(nearest(line, [(ax + bx) / 2, ay - 6], where, 20)!.off, 6, .01); assert.equal(nearest(line, [(ax + bx) / 2, ay - 60], where, 20), null); assert.equal(nearest([], [0, 0], where, 20), null); assert.equal(nearest([line[0]!], [ax, ay], where, 20)?.index, 0);
});
test('a line’s path leaves out what can’t be seen, and never its end', () => {
  const where = placer({ at: [54.4, -.9], zoom: 9 }, box), long: At[] = Array.from({ length: 5000 }, (_, i) => [54.4 + Math.sin(i / 800) * .02, -.95 + i * 2e-5]), d = path(long, where); assert.ok(d.length < 4000, String(d.length)); const [x, y] = where(long.at(-1)!); assert.ok(d.endsWith(`L${x.toFixed(1)} ${y.toFixed(1)}`)); assert.equal(path([], where), '');
});
test('pieces cover a line whole: what none of them says is as the line is, and a main road lies under', () => {
  const line: At[] = Array.from({ length: 11 }, (_, i) => [54, i / 100]), l: MapLine = { id: 'w', line, tone: 'way', pieces: [{ from: 6, to: 8, tone: 'gravel' }, { from: 2, to: 4, tone: 'rough' }, { from: 3, to: 7, tone: 'busy' }] }, all = stretches([l]), span = (i: number) => [Math.round(all[i]!.line[0]![1] * 100), Math.round(all[i]!.line.at(-1)![1] * 100), all[i]!.look.dash];
  assert.equal(all[0]!.look.busy, true); assert.deepEqual([1, 2, 3, 4, 5].map(span), [[0, 2, 'solid'], [2, 4, 'dots'], [4, 6, 'solid'], [6, 8, 'long'], [8, 10, 'solid']]); assert.equal(all.length, 6);
  // (pieces that overlap, run over the end or are empty)
  const odd = stretches([{ ...l, pieces: [{ from: 0, to: 6, tone: 'paved' }, { from: 4, to: 99, tone: 'gravel' }, { from: 5, to: 5, tone: 'rough' }] }]); assert.deepEqual(odd.map((s) => [s.line.length, s.look.dash]), [[7, 'solid'], [5, 'long']]); assert.deepEqual(stretches([{ id: 'x', line: [[54, 0]] }]), []);
  assert.deepEqual(stretches([l, { id: 'o', line, tone: 'other' }])[0]!.id, 'o', 'others are under yours'); assert.equal(stretches([{ id: 'd', line, dotted: true }])[0]!.look.dash, 'dots');
});
test('a line widens as it’s come nearer to, and stops', () => { assert.equal(wideAt(4), 3); assert.equal(wideAt(13), 4.6); near(wideAt(10.5), 3.8, 1e-9); assert.equal(wideAt(18), 8); });
test('day and night are the same layers in the same order, so one can be changed into the other', () => {
  const from = { tiles: 'land://at/{z}/{x}/{y}', letters: 'land://at/{fontstack}/{range}' }, day = land(false, from), night = land(true, from, 13), bones = (s: typeof day) => s.layers.map((l) => [l.id, l.type, Object.keys(l.paint ?? {})]); assert.deepEqual(bones(day), bones(night)); assert.deepEqual((night.sources.land as { maxzoom: number }).maxzoom, 13);
  assert.equal(new Set(day.layers.map((l) => l.id)).size, day.layers.length); assert.ok(day.layers.some((l) => l.id === WORDS)); assert.equal(day.layers.findIndex((l) => l.type === 'symbol'), day.layers.findIndex((l) => l.id === WORDS), 'nothing with words comes before what’s drawn on it'); for (const f of FAR) assert.ok(day.layers.some((l) => l.id === f && l.source === 'far')); assert.doesNotMatch(JSON.stringify(day), /https?:/, 'it knows no address');
});
