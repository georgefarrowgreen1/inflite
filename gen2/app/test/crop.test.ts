// The sums that cut someone's photo: what's kept is the square they chose, whichever way they turned it. What a browser makes of them, and of the eight
// ways a phone says a photo was held, is in tests/e2e/photo.test.ts.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { SIDE, squareOf, type Kept, type Square } from '../src/parts/crop.ts';

type Spot = [x: number, y: number];
/** Where a place in the picture as it was taken goes in the photo, and where one in the photo came from. */
const to = ({ by: [a, b, c, d, e, f] }: Square, [x, y]: Spot): Spot => [a * x + c * y + e, b * x + d * y + f];
const from = ({ by: [a, b, c, d, e, f] }: Square, [x, y]: Spot): Spot => { const det = a * d - b * c; return [(d * (x - e) - c * (y - f)) / det, (a * (y - f) - b * (x - e)) / det]; };
const near = (a: Spot, b: Spot, why?: string) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6, `${why ?? ''} ${a} isn’t ${b}`), corners = (n: number): Spot[] => [[0, 0], [n, 0], [n, n], [0, n]], TURNS = [0, 1, 2, 3] as const;

test('never shows past the edge, at any zoom or turn', () => {
  for (const [w, h] of [[4032, 3024], [3024, 4032], [500, 500], [1, 900], [6000, 517], [333, 334]] as const) for (const turn of TURNS) for (const size of [1, 1 / 1.05, .5, 1 / 3, .25]) {
    const s = size * Math.min(w, h), [wide, tall] = turn % 2 ? [h, w] : [w, h];
    // (each end, the middle, and as far past an end as a sum can be out)
    for (const [i, j] of [[0, 0], [1, 1], [0, 1], [1, 0], [.5, .5], [1 + 1e-9, 1 + 1e-9], [-1e-9, .3]] as Spot[]) {
      const kept: Kept = { x: i * (1 - s / wide), y: j * (1 - s / tall), size, turn }, sq = squareOf(w, h, kept); assert.ok(Number.isInteger(sq.side) && sq.side >= 1 && sq.side <= SIDE, `${sq.side}`);
      for (const c of corners(sq.side)) { const [x, y] = from(sq, c); assert.ok(x >= -1e-6 && x <= w + 1e-6 && y >= -1e-6 && y <= h + 1e-6, `${w} by ${h}, turned ${turn}, at ${size}: ${x}, ${y}`); }
    }
  }
});
test('it’s the square that was chosen, the way up it was turned', () => {
  // (a picture 400 by 200, all of its height, from 50 along)
  const plain = squareOf(400, 200, { x: 50 / 400, y: 0, size: 1, turn: 0 }); assert.equal(plain.side, 200); corners(200).forEach((c, i) => near(from(plain, c), ([[50, 0], [250, 0], [250, 200], [50, 200]] as Spot[])[i]!));
  // (each turn to the right takes the top left corner of the picture one corner on)
  for (const turn of TURNS) { const sq = squareOf(300, 300, { x: 0, y: 0, size: 1, turn }); near(to(sq, [0, 0]), corners(300)[turn]!, `turned ${turn}`); near(to(sq, [150, 150]), [150, 150]); }
  // (turned, its places are those of the picture as it now stands: 200 across and 400 down, from 100 down)
  const right = squareOf(400, 200, { x: 0, y: .25, size: 1, turn: 1 }); near(from(right, [0, 0]), [100, 200]); near(from(right, [200, 200]), [300, 0]);
  const left = squareOf(400, 200, { x: 0, y: .25, size: 1, turn: 3 }); near(from(left, [0, 0]), [300, 0]); near(from(left, [200, 200]), [100, 200]);
});
test('a large one is made 512 across, and a small one no larger than it is', () => {
  assert.equal(squareOf(4032, 3024, { x: 0, y: 0, size: 1, turn: 0 }).side, 512); const close = squareOf(4032, 3024, { x: .5, y: .5, size: .25, turn: 0 }); assert.equal(close.side, 512); near(from(close, [512, 0]), [4032 * .5 + 756, 1512]);
  assert.equal(squareOf(300, 200, { x: 0, y: 0, size: 1, turn: 0 }).side, 200); assert.equal(squareOf(300, 200, { x: 0, y: 0, size: .25, turn: 2 }).side, 50); assert.equal(squareOf(1, 1, { x: 0, y: 0, size: .25, turn: 0 }).side, 1);
});
