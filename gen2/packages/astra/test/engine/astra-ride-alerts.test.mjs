// Lock-screen alerts for climbs and junctions: what the ride finds ahead (fitness/astra-club.js climbAhead, rideAlerts),
// how often it may say it (alertGate), what goes in the Companion frame, and the server's turn
// (functions/_astra-companion.js: only while the phone's away, rate-limited, words only) to push it (functions/_fitpush.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { climbAhead, rideAlerts, alertGate, rideScreen } from "../../engine/astra-club.js";
import { spawn } from "../../engine/alpine-course.js";

// heights every 50 m: 500 m flat, then 1.5 km at 6%, then flat again
const road = Array.from({ length: 61 }, (_, i) => i <= 10 ? 100 : i <= 40 ? 100 + (i - 10) * 3 : 190);
const choices = [
  { pick: 3, name: "Monte Fiamma", hint: "Left", grade: .05, climb: 199 },
  { pick: 0, name: "Alba Marina", hint: "Straight", grade: 0, climb: 0 },
];

test("a climb ahead: where it starts, how long, how steep; none on the flat, nor a bump", () => {
  const c = climbAhead(road);
  assert.deepEqual({ ...c, grade: +c.grade.toFixed(3) }, { start: 500, length: 1500, gain: 90, grade: .06, open: false });
  assert.equal(climbAhead(Array(61).fill(50)), null);
  assert.equal(climbAhead(Array.from({ length: 61 }, (_, i) => i >= 10 && i <= 13 ? 100 + (i - 10) * 4 : i > 13 ? 112 : 100)), null, "150 m of ramp is no climb");
  assert.equal(climbAhead([1, 2]), null);
  assert.equal(climbAhead(Array.from({ length: 61 }, (_, i) => i * 2)).open, true, "one that runs on past the view says so");
});

test("alerts: a climb in about 500 m and a junction in about 250 m, the plan's road suggested, words only", () => {
  const st = { ...spawn("free"), metres: 4000, pick: 0, turns: true };
  const climb = climbAhead(road);
  const fit = { pick: 3, reason: "Fits your 90 min endurance ride" };
  const list = rideAlerts(st, { climb, choices, fit, remaining: 250 });
  assert.deepEqual(list.map(a => a.kind), ["junction", "climb"]);
  const [junction, up] = list;
  assert.equal(junction.title, "Junction in 250 m");
  assert.equal(junction.body, "Left Monte Fiamma ↑199 m · Straight Alba Marina\nSuggested: Monte Fiamma · Fits your 90 min endurance ride");
  assert.equal(junction.id, "junction:85");
  assert.equal(up.title, "Climb in 500 m");
  assert.equal(up.body, "1500 m at 6.0% average · ↑90 m");
  assert.equal(up.id, "climb:45");
  // (no plan: the road chosen now)
  assert.match(rideAlerts(st, { choices, remaining: 250 })[0].body, /\nSelected: Alba Marina$/);
  // too far, too near, turns locked, or a climb too far off or too gentle: nothing
  assert.deepEqual(rideAlerts(st, { choices, remaining: 600 }), []);
  assert.deepEqual(rideAlerts(st, { choices, remaining: 40 }), []);
  assert.deepEqual(rideAlerts({ ...st, turns: false }, { choices, remaining: 250 }), []);
  assert.deepEqual(rideAlerts(st, { climb: { ...climb, start: 1200 } }), []);
  assert.deepEqual(rideAlerts(st, { climb: { ...climb, grade: .02 } }), []);
  // the same place keeps its id as the rider comes nearer
  assert.equal(rideAlerts({ ...st, metres: 4100 }, { choices, remaining: 150 })[0].id, junction.id);
  for (const a of list) assert.deepEqual(Object.keys(a).sort(), ["body", "id", "kind", "title"]);
});

test("never more than one every 45 s nor twenty an hour, each once, a junction before a climb", () => {
  const gate = alertGate();
  const a = (id, kind = "climb") => ({ id, kind, title: id, body: "" });
  assert.equal(gate.take([a("climb:1"), a("junction:1", "junction")], 0).id, "junction:1");
  assert.equal(gate.take([a("climb:1")], 30e3), null, "too soon");
  assert.equal(gate.take([a("climb:1")], 46e3).id, "climb:1");
  assert.equal(gate.take([a("climb:1")], 100e3), null, "said already");
  let said = 2;
  for (let t = 150e3; t < 3600e3; t += 46e3) if (gate.take([a("climb:" + t)], t)) said++;
  assert.equal(said, 20, "twenty in the hour");
  assert(gate.take([a("climb:late")], 3700e3), "and more the next hour");
});

test("the Companion frame carries an alert's words, and nothing of the rider's position", () => {
  const st = { ...spawn("free"), speed: 8, seconds: 23, metres: 200 };
  const alert = { id: "junction:85", kind: "junction", title: "Junction in 250 m", body: "Left Monte Fiamma", extra: { x: 1 } };
  const frame = rideScreen(st, { pwr: 200 }, { mode: "solo", turns: true, alert });
  assert.deepEqual(frame.alert, { id: "junction:85", kind: "junction", title: "Junction in 250 m", body: "Left Monte Fiamma" });
  assert.equal(rideScreen(st, { pwr: 200 }, { mode: "solo" }).alert, undefined);
});
