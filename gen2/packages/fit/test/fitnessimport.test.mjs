// The first generation’s own test of these sums, with only its imports changed, less what isn’t in this package: keeping it once, Garmin and Strava are the server’s. The file is written by this package’s own TCX, not the one made from Strava.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readAny, routeShape, tcxFromActivity } from "../src/formats.js";

// ---- a file read ----
const start = "2026-10-20T07:30:00Z";
const ride = (times) => tcxFromActivity({ start: Date.parse(start), sport: "ride", name: "x", laps: [], s: { t: times, pwr: times.map(() => 200), hr: times.map(() => 140) } });
const secs = (from, n) => Array.from({ length: n }, (_, i) => from + i);

test("a night's stop in a ride of a few days, recorded as one: all of it kept, nothing said to be cut", async () => {
  const { activities: [a] } = await readAny("trip.tcx", new TextEncoder().encode(ride([...secs(0, 300), ...secs(11 * 3600, 300)])));
  assert.equal(a.s.t.length, 600);
  assert.equal(a.s.t.at(-1), 11 * 3600 + 299);
  assert.equal(a.cut, undefined);
});
test("a file that jumps on years partway (a device's clock gone wrong): cut there, and how much said", async () => {
  const { activities: [a] } = await readAny("odd.tcx", new TextEncoder().encode(ride([...secs(0, 300), ...secs(3 * 365 * 86400, 20)])));
  assert.equal(a.s.t.length, 300);
  assert.equal(a.cut, 20);
});
test("a day's ride at a point a second (more points than a call can be handed): its route's shape still drawn", () => {
  const n = 90000, s = { lat: Array.from({ length: n }, (_, i) => 51 + i * 1e-5), lon: Array.from({ length: n }, (_, i) => -2 + Math.sin(i / 5000) * 0.1) };
  const r = routeShape(s);
  assert.equal(r.length, 96);
  assert.ok(r.every((v) => v >= 0 && v <= 100));
});
