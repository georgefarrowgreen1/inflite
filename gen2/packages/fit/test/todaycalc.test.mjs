// The first generation’s own test of these sums, with only its imports changed. What came apart later is at the end.
// Fitness's Today: readiness, and each day's ring in the week
import { test } from "node:test";
import assert from "node:assert/strict";
import { readinessOf, partsOf, dayKindOf, toneOfIF, weekAvailableSeconds } from "../src/todaycalc.js";

test("weekly availability preserves long days and distinguishes unknown time from rest", () => {
  assert.equal(weekAvailableSeconds([270, 0, 0, 0, 0, 60, 270]), 36000);
  assert.equal(weekAvailableSeconds([0, 0, 0, 0, 0, 0, 0]), 0);
  for (const days of [null, [], [60], [60, 0, 0, 0, 0, 0, -1], [60, 0, 0, 0, 0, 0, NaN]]) assert.equal(weekAvailableSeconds(days), null);
});

test("readiness: form alone, then the check-in moving it", () => {
  assert.deepEqual(readinessOf(9), { v: 74, tone: "steady", word: "Steady" });
  assert.equal(readinessOf(9, { sleep: 2, legs: 2, mood: 2 }).word, "Ready");
  assert.equal(readinessOf(9, { sleep: 0, legs: 0, mood: 1 }).word, "Go easy");
  // (a check-in half done counts for nothing yet)
  assert.equal(readinessOf(9, { sleep: 0 }).v, 74);
  // (and it stays between 15 and 97)
  assert.equal(readinessOf(-80, { sleep: 0, legs: 0, mood: 0 }).v, 15);
  assert.equal(readinessOf(60, { sleep: 2, legs: 2, mood: 2 }).v, 97);
});
test("a day's ring: ridden, missed, to come or rest; nothing missed before the plan began", () => {
  const today = 10, base = { today, id: "vo2-5x4" };
  assert.equal(dayKindOf({ ...base, day: 8, did: 1 }), "did");
  assert.equal(dayKindOf({ ...base, day: 8 }), "missed");
  assert.equal(dayKindOf({ ...base, day: 10 }), "plan");
  assert.equal(dayKindOf({ ...base, day: 12 }), "plan");
  assert.equal(dayKindOf({ ...base, day: 8, began: 9 }), "rest");
  assert.equal(dayKindOf({ today, day: 8, id: null }), "rest");
  assert.equal(dayKindOf({ today, day: 8, id: null, did: 2 }), "did");
});
test("a session's colour by how hard it is", () => {
  assert.deepEqual([0.6, 0.8, 0.88, 1.02].map(toneOfIF), ["z2", "z3", "z4", "z6"]);
});
/* ---- the same, come apart ---- */
// Every mix of how they said they were, of the night, and of form from very tired to very fresh. Each part is found another way: by asking for
// the whole again with only that part's reasons taken out, at a form where nothing's held.
const CHECKS = [null, ...[0, 1, 2].flatMap((sleep) => [0, 1, 2].flatMap((legs) => [0, 1, 2].map((mood) => ({ sleep, legs, mood }))))], FLAGS = ["hrvLow", "rhrUp", "trendLow", "short", "debt", "green"];
const NIGHTS = [null, ...Array.from({ length: 64 }, (_, i) => Object.fromEntries(FLAGS.map((k, j) => [k, !!(i >> j & 1)])))], SHARE = { sleep: 18, body: 19, legs: 27 };
const without = (night, ...flags) => night && { ...night, ...Object.fromEntries(flags.map((k) => [k, false])) };
/** What each is worth, by what the score loses without it: at a form of 0, and in the order body then sleep, so that neither end is reached. */
function worth(feel, night) {
  const none = { sleep: 1, legs: 1, mood: 1 }, bare = readinessOf(0, none, null).v, only = (f, n) => readinessOf(0, f && { ...none, ...f }, n).v - bare;
  const sleep = only(feel && { sleep: feel.sleep }, without(night, "hrvLow", "rhrUp", "trendLow")), legs = only(feel && { legs: feel.legs }, null);
  // (a heart that's all wrong is as far down as the score goes, so its three are taken one at a time)
  const body = only(feel && { mood: feel.mood }, null) + ["hrvLow", "rhrUp", "trendLow"].reduce((n, k) => n + (night?.[k] ? only(null, { [k]: true }) : 0), 0);
  return { sleep: SHARE.sleep + sleep, body: SHARE.body + body, legs: SHARE.legs + legs };
}
test("the score comes apart into three that add up to it, each just its own, and not at all where one's past its end", () => {
  let came = 0, not = 0;
  for (const feel of CHECKS) for (const night of NIGHTS) { const is = worth(feel, night);
    for (let tsb = -80; tsb <= 60; tsb++) {
      const { v } = readinessOf(tsb, feel, night), parts = partsOf(tsb, feel, night), legs = is.legs + tsb * 1.1, all = is.sleep + is.body + legs, what = `${JSON.stringify({ feel, night, tsb })}`;
      const ends = is.sleep < 0 || is.sleep > 30 || is.body < 0 || is.body > 26 || legs < 0 || legs > 44 || all < 15 || all > 97; assert.equal(parts === null, ends, what); if (!parts) { not++; continue; } came++;
      const [s, b, l] = parts; assert.deepEqual([s.what, b.what, l.what, s.of, b.of, l.of], ["sleep", "body", "legs", 30, 26, 44]); assert.equal(s.got + b.got + l.got, v, what); assert.equal(s.got, is.sleep, what); assert.equal(b.got, is.body, what); assert.ok(Math.abs(l.got - legs) <= .5 + 1e-9, what);
      for (const p of parts) assert.ok(Number.isInteger(p.got) && p.got >= 0 && p.got <= p.of, what);
      // a good night's never cut for the legs' sake, and a short one's never over its share unless they said they slept well
      if (night?.green && !night.short && !night.debt && feel?.sleep !== 0) assert.ok(s.got > 18, what); if ((night?.short || night?.debt) && !night.green && feel?.sleep !== 2) assert.ok(s.got < 18, what);
    }
  }
  assert.ok(came > 5e4 && not > 1e4, `${came} and ${not}`);
});
test("the one in the pictures: fitness 44, tired 45, a good night and all of it well but the legs, which are fine", () => {
  const tsb = (44 - 45) * 50 / 44, night = { ...NIGHTS[1], hrvLow: false, green: true }, feel = { sleep: 2, legs: 1, mood: 2 };
  assert.equal(readinessOf(tsb, feel, night).v, 82); assert.deepEqual(partsOf(tsb, feel, night).map((p) => p.got), [30, 26, 26]);
  // (with a good night and nothing said it holds from 24 under to 15 over, by whole numbers)
  assert.deepEqual([-25, -24, 0, 12, 15, 16].map((n) => !!partsOf(n, null, night)), [false, true, true, true, true, false]); assert.equal(partsOf(-24, null, night)[2].got, 1);
  // (a check that's half done counts for nothing here too)
  assert.deepEqual(partsOf(0, { sleep: 0 }, null).map((p) => p.got), [18, 19, 27]);
});
