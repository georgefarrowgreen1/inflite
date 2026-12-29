// The first generation’s own test of these sums, with only its imports changed.
// Fitness's ride figures (fitness/load.js): a ride of days counted whole, its nights left out of its power and stress
import { test } from "node:test";
import assert from "node:assert/strict";
import { summarise, perSecond, movingOf } from "../src/load.js";

const H = 3600, FTP = 250;
// A ride of days, a second a sample: eight hours a day of 180 to 239 W at 8 m/s, and between them a night, the
// device stopped (no samples) or left recording where it stood (still samples, no speed or power)
function ride(days, { kept = false, cafe = 0 } = {}) {
  const t = [], pwr = [], hr = [], spd = [], dist = [];
  let x = 0, d = 0;
  const at = (p, v) => { t.push(x++); pwr.push(p); hr.push(p ? 140 : 60); spd.push(v); d += v; dist.push(d); };
  for (let day = 0; day < days; day++) {
    for (let i = 0; i < 8 * H; i++) { if (cafe && i === 4 * H) for (let j = 0; j < cafe; j++) at(0, 0); at(180 + (i % 60), 8); }
    if (day < days - 1) { if (kept) for (let i = 0; i < 16 * H; i++) at(0, 0); else x += 16 * H; }
  }
  return { sport: "ride", s: { t, pwr, hr, spd, dist, cad: null, ele: null } };
}

test("a three-day ride: moving time, distance, power and stress over all of it, the nights left out", () => {
  const one = summarise(ride(1), { ftp: FTP });
  for (const kept of [false, true]) {
    const s = summarise(ride(3, { kept }), { ftp: FTP });
    assert.ok(Math.abs(s.moving - 3 * 8 * H) <= 2, `every day's riding, past the second day: ${s.moving}`);
    assert.equal(s.dist, 3 * 8 * H * 8 - 8, "as far as it went");
    assert.ok(Math.abs(s.np - one.np) <= 1, `Normalized Power as a day's: ${s.np} against ${one.np}`);
    assert.ok(Math.abs(s.avgPwr - one.avgPwr) <= 1, "average power over the riding, not the nights");
    assert.ok(Math.abs(s.tss - 3 * one.tss) <= 3, `stress three days' worth: ${s.tss} against ${one.tss} a day`);
    assert.ok(s.hrZones.reduce((a, b) => a + b, 0) < 3 * 8 * H + 60, "no night in the heart rate zones");
    assert.ok(Math.abs(s.avgSpd - 8) < 0.01);
  }
});

test("a stop of any length is no part of the ride: its power, its stress and its zones are the riding's", () => {
  const one = summarise(ride(1), { ftp: FTP });
  for (const cafe of [20, 5 * 60, 40 * 60, 2 * H]) {
    const s = summarise(ride(1, { cafe }), { ftp: FTP });
    for (const k of ["moving", "avgPwr", "np", "iF", "tss", "kj", "avgHr"]) assert.equal(s[k], one[k], `${k}, with ${cafe} seconds stopped`);
    assert.deepEqual(s.hrZones, one.hrZones); assert.deepEqual(s.zones, one.zones);
    assert.equal(s.secs, one.secs + cafe, "how long it took still has it");
  }
});

test("rolling on without pedalling is riding, and counts", () => {
  const a = ride(1), one = summarise(a, { ftp: FTP }); a.s.pwr = a.s.pwr.map((v, i) => i % 600 < 60 ? 0 : v);
  const s = summarise(a, { ftp: FTP }); assert.equal(s.moving, one.moving); assert.ok(s.avgPwr < one.avgPwr * .92);
});

test("a recording's last reading, which only says when it ended, isn't a stop", () => {
  const t = Array.from({ length: 21 }, (_, i) => i), a = { sport: "ride", raw: { type: "recording" }, s: { t, pwr: t.map((i) => (i < 20 ? 200 : 410)), spd: t.map(() => 8) } }, ours = summarise(a, { ftp: 250 }), first = summarise({ ...a, stops: true }, { ftp: 250 });
  assert.equal(ours.avgPwr, 210); for (const k of ["avgPwr", "np", "tss", "moving", "kj"]) assert.equal(ours[k], first[k], k);
  const stood = summarise({ ...a, s: { ...a.s, pwr: t.map((i) => (i < 10 ? 200 : 0)), spd: t.map((i) => (i < 10 ? 8 : 0)) } }, { ftp: 250 }); assert.equal(stood.avgPwr, 200, "after a stop it's part of it");
});
test("asked its own way, a stop of under an hour still counts, as the first generation has it", () => {
  const s = summarise({ ...ride(1, { cafe: 40 * 60 }), stops: true }, { ftp: FTP }), one = summarise(ride(1), { ftp: FTP });
  assert.equal(s.moving, one.moving);
  assert.ok(s.np < one.np && s.tss > one.tss, "its 40 minutes as nothing, in the rolling power and the time");
});

test("the seconds held are capped by memory, not by days; moving time counted past them", () => {
  const t = [], pwr = [];
  for (let i = 0; i < 1000; i++) { t.push(i); pwr.push(200); }
  t.push(30 * 86400); pwr.push(200);   // (a last sample dated a month on, a device's fault)
  const a = { sport: "ride", s: { t, pwr, hr: t.map(() => 140), spd: t.map(() => 8), cad: t.map(() => 85), ele: t.map(() => 10), dist: t.map((v, i) => i * 8) } };
  assert.ok(perSecond(a).pwr.length <= 3e6 / 6 + 1, "about 24 MB at most");
  assert.equal(movingOf(a), 1000, "the month's gap not moving");
  assert.equal(perSecond(ride(4)).moving.length, 3 * 24 * H + 8 * H, "four days held whole");
});

test("a ride past the seconds held: the rest taken as more of the same, for its stress and its work", () => {
  // (ten days on four sensors: past the 750,000 seconds held, so the tenth day's riding isn't among them)
  const a = ride(10), one = summarise(ride(1), { ftp: FTP }), s = summarise(a, { ftp: FTP });
  assert.ok(perSecond(a).moving.length < a.s.t[a.s.t.length - 1], "not all of it held");
  assert.ok(Math.abs(s.moving - 10 * 8 * H) <= 9, `every day's riding: ${s.moving}`);
  assert.ok(Math.abs(s.tss - 10 * one.tss) <= 10, `stress ten days' worth: ${s.tss} against ${one.tss} a day`);
  assert.ok(Math.abs(s.kj - 10 * one.kj) <= 10, `work ten days' worth: ${s.kj} against ${one.kj} a day`);
});
