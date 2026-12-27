// Where the sun and the moon are, for a spot and a moment: whether it's light, how dark a night gets, and whether the moon
// is in the way of the stars. Plain sums, good to about a third of a degree, which is a minute or two of daylight.
const RAD = Math.PI / 180, sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD), turn = (d: number) => (d % 360 + 360) % 360;
export interface Point { lat: number; lon: number }
/** Days since noon on 1 January 2000, which these sums are counted from. */
const since = (at: number) => at / 864e5 - 10957.5;
/** How high something is above the horizon there, in degrees, from where it is against the stars. */
function height(long: number, wide: number, d: number, { lat, lon }: Point): number {
  const tilt = 23.439 - 4e-7 * d, up = Math.asin(sin(wide) * cos(tilt) + cos(wide) * sin(tilt) * sin(long)) / RAD, along = Math.atan2(sin(long) * cos(tilt) - Math.tan(wide * RAD) * sin(tilt), cos(long)) / RAD;
  return Math.asin(sin(lat) * sin(up) + cos(lat) * cos(up) * cos(280.4606 + 360.9856474 * d + lon - along)) / RAD;
}
const sunLong = (d: number) => { const g = 357.529 + .98560028 * d; return 280.459 + .98564736 * d + 1.915 * sin(g) + .02 * sin(2 * g); };
export const sunAt = (at: number, p: Point) => height(sunLong(since(at)), 0, since(at), p);
/** Its top edge is over the horizon, as the air bends it. */
export const light = (at: number, p: Point) => sunAt(at, p) > -.833;
/** How high the moon is, and how much of it is lit, from 0 to 1. */
export function moonAt(at: number, p: Point): { high: number; lit: number } {
  const d = since(at), t = d / 36525, long = 218.32 + 481267.881 * t + 6.29 * sin(135 + 477198.87 * t) - 1.27 * sin(259.3 - 413335.36 * t) + .66 * sin(235.7 + 890534.22 * t) + .21 * sin(269.9 + 954397.74 * t) - .19 * sin(357.5 + 35999.05 * t) - .11 * sin(186.5 + 966404.03 * t);
  const wide = 5.13 * sin(93.3 + 483202.02 * t) + .28 * sin(228.2 + 960400.89 * t) - .28 * sin(318.3 + 6003.15 * t) - .17 * sin(217.6 - 407332.21 * t), high = height(long, wide, d, p);
  // (it's near enough that standing on the ground, not at the middle of the Earth, puts it lower)
  return { high: high - .95 * cos(high), lit: (1 - cos(turn(long - sunLong(d)))) / 2 };
}
