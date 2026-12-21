// Hive 9.4: Search in every app suggests questions for Hive. Each must be one Hive answers from the person's
// own app data on this device (not general chat, and not just opening an app), and Search must refuse text
// it would not hand on.
import test from "node:test";
import assert from "node:assert/strict";
import { ASK, askable } from "../today/public/roof/search.js";
import { directRead, localDataRequest } from "../today/public/hive/roof/local-data.js";
import { intelligenceRequest } from "../today/public/hive/roof/local-intelligence.js";
import { localActionRequest } from "../today/public/hive/roof/local-actions.js";

const route = q => directRead(q) || intelligenceRequest(q, null, localActionRequest) || localActionRequest(q) || localDataRequest(q);

test("every suggested question is answered from app data", () => {
  const all = Object.values(ASK).flat();
  assert.ok(all.length >= 12);
  assert.equal(new Set(all).size, all.length);
  for (const q of all) {
    assert.ok(askable(q), q);
    const r = route(q);
    assert.ok(r, "Hive has no route for: " + q);
    assert.notEqual(r.action, "open", q);
    assert.notEqual(r.action, "command", q);
    assert.notEqual(r.manual, true, q);
  }
});

test("each app's questions read that app", () => {
  for (const app of ["weather", "markets", "fitness", "mail", "calendar"]) {
    for (const q of ASK[app]) {
      const r = route(q);
      const reads = [r.app, ...(r.apps || []), r.app === "day" && r.training ? "fitness" : null, r.app === "day" ? "calendar" : null];
      assert.ok(reads.includes(app), q + " → " + JSON.stringify(r));
    }
  }
});

test("only plain, short text is handed to Hive", () => {
  assert.equal(askable("What’s on tomorrow?"), true);
  assert.equal(askable("x"), false);
  assert.equal(askable("a".repeat(301)), false);
  assert.equal(askable("hi\nthere"), false);
  assert.equal(askable("safe\u202etext"), false);
  assert.equal(askable(null), false);
});
