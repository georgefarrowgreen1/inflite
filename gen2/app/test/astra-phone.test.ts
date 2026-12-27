// The phone beside a ride, without a browser: its line to the ride, how old what it knows is, and the words it's all said in. (tests/e2e/astra-phone.test.ts has the screen)
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Frame, FromPhone, ToPhone } from '@inflite/astra/rules/pair.js';
import { howIs, phoneLine } from '../src/screens/astra/pair-phone.ts'; import { READ, ahead, cells, clock, laps, near, nextSaid, pack, step, wayDetail, type Way } from '../src/screens/astra/phone-say.ts'; import { METRIC, units } from '../src/parts/words.ts';

const F = (more: Partial<Frame> = {}): Frame => ({ edge: 3, dir: 1, pick: 0, seconds: 754, metres: 6120, speed: 8.4, climb: 84, remaining: 200, grade: 2.04, turns: true, social: false, sim: false, ahead: [], ...more });
class Sock { static all: Sock[] = []; onopen: (() => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null; onclose: (() => void) | null = null; onerror: (() => void) | null = null; bufferedAmount = 0; said: FromPhone[] = []; shut = false; constructor() { Sock.all.push(this); } send(s: string) { this.said.push(JSON.parse(s) as FromPhone); } close() { this.shut = true; } hear(m: ToPhone) { this.onmessage?.({ data: JSON.stringify(m) }); } }
function stage() {
  Sock.all = []; let now = 1e12, timers: { at: number; f: () => void }[] = []; const line = phoneLine({ open: () => new Sock() as unknown as WebSocket, now: () => now, later: (f, ms) => { const t = { at: now + ms, f }; timers.push(t); return () => { timers = timers.filter((x) => x !== t); }; }, chance: () => 1 });
  const s = { line, get now() { return now; }, get sock() { return Sock.all.at(-1)!; }, get how() { return howIs(line.seen.value, now); }, pass(ms: number) { const end = now + ms; for (;;) { const t = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; timers = timers.filter((x) => x !== t); now = Math.max(now, t.at); t.f(); } now = end; }, up() { line.look(); s.sock.onopen!(); s.sock.hear({ t: 'ride', on: true }); }, frame: (more?: Partial<Frame>, age = 0) => s.sock.hear({ t: 'f', age, data: F(more) }) }; return s;
}
beforeEach(() => { units.value = METRIC; });

test('it says how the ride is by how long ago it was heard from', () => {
  const s = stage(); s.line.look(); assert.equal(s.how, 'waiting'); s.sock.onopen!(); s.sock.hear({ t: 'ride', on: false }); assert.equal(s.how, 'waiting'); s.frame({}, 1500); assert.equal(s.how, 'live'); s.pass(1400); assert.equal(s.how, 'live'); s.pass(200); assert.equal(s.how, 'behind'); s.pass(9000); assert.equal(s.how, 'gone');
  s.frame({ seconds: 760 }); assert.equal(s.how, 'live'); s.sock.hear({ t: 'ride', on: false }); assert.equal(s.how, 'gone');
});
test('a ride whose clock has stopped is paused, whoever paused it, and goes on by itself', async () => {
  const s = stage(); s.up(); s.frame(); const p = s.line.ask({ kind: 'pause' }); s.sock.hear({ t: 'did', n: 1 }); assert.equal(await p, null); assert.equal(s.how, 'paused'); s.pass(60_000); assert.equal(s.how, 'paused'); s.frame({ seconds: 755 }); assert.equal(s.how, 'live');
  for (let i = 0; i < 10; i++) { s.pass(500); s.frame({ seconds: 755 }); } assert.equal(s.how, 'paused'); s.frame({ seconds: 756 }); assert.equal(s.how, 'live'); s.sock.hear({ t: 'ride', on: false }); assert.equal(s.how, 'gone', 'and one that’s ended is over, paused or not');
});
test('a pause that finishes the second it was in is still a pause, and is remembered once the ride’s screen lets go', async () => {
  const s = stage(); s.up(); s.frame(); const p = s.line.ask({ kind: 'pause' }); s.sock.hear({ t: 'did', n: 1 }); await p; s.frame({ seconds: 755 }); assert.equal(s.how, 'paused'); s.pass(250); s.frame({ seconds: 755 }); assert.equal(s.how, 'paused');
  s.pass(300); s.sock.hear({ t: 'ride', on: false }); assert.deepEqual([s.how, s.line.seen.value.paused], ['gone', true]); s.pass(60_000); s.sock.hear({ t: 'ride', on: true }); s.frame({ seconds: 755 }); assert.equal(s.how, 'paused'); s.pass(250); s.frame({ seconds: 756 }); assert.deepEqual([s.how, s.line.seen.value.nth], ['live', 1]);
});
test('taken out again, it’s catching up until it’s heard, and only then says the ride has gone', () => {
  const s = stage(); s.up(); s.frame(); s.line.away(false); s.pass(60_000); s.line.look(); assert.equal(s.how, 'behind'); s.pass(200); s.sock.onopen!(); assert.equal(s.how, 'behind'); s.sock.hear({ t: 'ride', on: true }); assert.equal(s.how, 'behind'); s.frame({ seconds: 814 }); assert.equal(s.how, 'live');
  s.line.away(false); s.pass(60_000); s.line.look(); s.sock.onopen!(); s.sock.hear({ t: 'ride', on: false }); assert.equal(s.how, 'gone', 'as soon as that’s known'); const t = stage(); t.up(); t.frame(); t.line.away(false); t.pass(60_000); t.line.look(); t.pass(3500); assert.equal(t.how, 'gone', 'and it isn’t waited for long');
});
test('one thing is asked at a time, but stopping never waits, and nothing’s asked twice', async () => {
  const s = stage(); assert.match((await s.line.ask({ kind: 'lap' }))!, /connection/); s.up(); s.frame(); const lap = s.line.ask({ kind: 'lap' }); assert.match((await s.line.ask({ kind: 'turn', edge: 3, dir: 1, pick: 1 }))!, /One thing/); const stop = s.line.ask({ kind: 'pause' }); assert.deepEqual(s.sock.said.filter((x) => x.t === 'do').map((x) => x.kind), ['lap', 'pause']);
  s.sock.hear({ t: 'no', n: 1, message: 'Your ride couldn’t do that.' }); assert.equal(await lap, 'Your ride couldn’t do that.'); const was = s.sock; was.onclose!(); assert.match((await stop)!, /lost its connection/); s.pass(600); assert.notEqual(s.sock, was); s.sock.onopen!(); assert.deepEqual(s.sock.said, []);
  s.frame({ seconds: 757 }); const quiet = s.line.ask({ kind: 'lap' }); s.pass(7000); assert.match((await quiet)!, /didn’t answer/); assert.match((await s.line.ask({ kind: 'turn', edge: 9, dir: 1, pick: 1 }))!, /isn’t answering|passed/);
});
test('a line that’s lost is tried again, later each time; one that was told to go isn’t', () => {
  const s = stage(); s.line.look(); const waits: number[] = []; for (let i = 0; i < 7; i++) { const n = Sock.all.length, at = s.now; s.sock.onclose!(); assert.equal(s.line.seen.value.link, 'lost'); while (Sock.all.length === n) s.pass(100); waits.push(s.now - at); } assert.deepEqual(waits, [500, 1000, 2000, 4000, 8000, 15000, 15000]);
  s.sock.onopen!(); s.sock.hear({ t: 'bye', why: 'again' }); s.sock.onopen!(); assert.equal(s.line.seen.value.link, 'open'); const n = Sock.all.length; s.sock.hear({ t: 'bye', why: 'many' }); s.pass(120_000); assert.equal(Sock.all.length, n); assert.equal(s.line.seen.value.link, 'many'); s.line.look(); assert.equal(Sock.all.length, n + 1);
});
test('put away, it lets go, or goes on listening for what they asked to be told', () => {
  const s = stage(); s.up(); const one = s.sock; s.line.away(false); assert.equal(one.shut, true); s.pass(60_000); assert.equal(Sock.all.length, 1); s.line.look(); s.sock.onopen!(); assert.equal(Sock.all.length, 2); const two = s.sock; s.line.away(true); assert.deepEqual(two.said.at(-1), { t: 'away', on: true }); assert.equal(two.shut, false);
  s.pass(2000); s.line.look(); assert.equal(s.sock, two); assert.deepEqual(two.said.at(-1), { t: 'away', on: false }); s.line.away(true); s.pass(20_000); s.line.look(); assert.notEqual(s.sock, two, 'one that slept for long isn’t trusted'); assert.equal(two.shut, true);
  // (put away while its line was down, it opens one to say so)
  s.sock.onopen!(); s.sock.onclose!(); const n = Sock.all.length; s.line.away(true); assert.equal(Sock.all.length, n + 1); s.sock.onopen!(); assert.deepEqual(s.sock.said, [{ t: 'away', on: true }]); s.sock.hear({ t: 'bye', why: 'many' }); s.line.away(true); assert.equal(Sock.all.length, n + 1, 'but not one that was told to go');
});
test('a line that goes quiet while there’s a ride is asked afresh', () => { const s = stage(); s.up(); s.frame(); s.pass(25_000); assert.equal(Sock.all.length, 1); s.pass(20_000); assert.equal(Sock.all.length, 2); });

test('readings, in words and in the units they read', () => {
  assert.deepEqual([clock(5), clock(754), clock(3725)], ['0:05', '12:34', '1:02:05']); assert.deepEqual(READ.power(F()), { value: '–', unit: 'watts', said: 'No power' }); assert.equal(READ.power(F({ pwr: 211, sim: true })).said, '211 watts, worked out'); assert.deepEqual([READ.speed(F()).said, READ.far(F()).said, READ.up(F()).said, READ.slope(F({ grade: -4.2 })).said], ['30.2 kilometres an hour', '6.1 kilometres', '84 metres climbed', '4.2% down']);
  units.value = { ...METRIC, speed: 'mph', distance: 'mi' }; assert.deepEqual([READ.speed(F()).said, READ.far(F()).said, READ.up(F()).unit, near(200), near(3000)], ['18.8 miles an hour', '3.8 miles', 'ft climbed', '220 yards', '1.9 miles']);
});
test('who’s near, without saying who', () => {
  assert.equal(pack(F()), null); const p = pack(F({ pack: { mode: 'race', count: 5, place: 2, left: 8400, wheels: [{ gap: 90, speed: 9 }, { gap: 14, speed: 9 }, { gap: -32, speed: 8 }] } }))!; assert.deepEqual(p.map((x) => x.said), ['2nd of 6', 'Someone 14 m ahead', 'Someone 32 m behind', '8.4 km to go']); assert.equal(cells(F({ pack: { mode: 'solo', count: 1, wheels: [] } })).length, 3);
  const said = (more: Partial<Frame>) => cells(F(more)).map((page) => page.map((x) => x.said)); assert.ok(said({ pack: { mode: 'race', count: 5, place: 2, left: 8400, wheels: [] } }).flat().includes('8.4 km to go'), 'how far there is to go is on the screen'); assert.deepEqual([said({ pack: { mode: 'tt', count: 0, left: 8400, wheels: [] } }).length, said({ pack: { mode: 'tt', count: 0, left: 8400, wheels: [] } })[1]!.at(-1)], [2, '8.4 km to go'], 'and nobody’s nobody to talk about');
});
test('the interval counts down between one moment and the next', () => {
  const cue: Frame['cue'] = { kind: 'work', secs: 480, target: 235, left: 252, step: 4, total: 9, unit: 'W', scale: 100, cad: [85, 95], next: { kind: 'rest', secs: 120, target: 130 } }; assert.equal(step(F(), 0), undefined); assert.deepEqual(step(F({ cue }), 2100), { said: 'Hold 235 W', detail: 'Step 4 of 9, work, 85 to 95 rpm', left: '4:10 left', next: 'Then 2 min easy, 130 W' });
  assert.deepEqual([step(F({ cue: { ...cue, end: 250, unit: '%', scale: 95 } }), 0)!.said, step(F({ cue: { ...cue, kind: 'free', next: undefined } }), 0)!.next], ['From 235 to 250% of your threshold', 'Then you’re done']);
});
test('junctions and the road ahead', () => {
  const w: Way = { pick: 1, name: 'Monte Fiamma', angle: -1, hint: 'Left', metres: 14_381, climb: 199, steepest: 5 }; assert.deepEqual(wayDetail(w), { detail: '14 km, 199 m up', before: 'Left onto' }); assert.deepEqual(wayDetail({ ...w, climb: 0, home: { minutes: 71, spare: -26 } }), { detail: '14 km, flat', note: 'Home in 71 min', tight: true, after: 'later than you said', before: 'Left onto' });
  assert.equal(nextSaid({ kind: 'turn', key: 'a', distance: 143, pick: 1, open: true, ways: [w] }), 'Left onto Monte Fiamma, in 140 m'); const up = Array.from({ length: 41 }, (_, i) => ({ at: i * 25, height: i * 2 })), a = ahead(F({ pacing: { remaining: 640, gap: -4 } }), up); assert.deepEqual([a.climb, a.length, a.points[20]!.level], ['80 m up', '640 m to the top, 4 s up on your best', 5]); assert.equal(ahead(F(), up.map((p) => ({ ...p, height: 3 }))).climb, 'Nearly flat');
});
test('a lap is what’s gone by since the last', () => {
  const l = laps(); l.hear(F({ pwr: 200 }), 1); for (let i = 1; i <= 60; i++) l.hear(F({ seconds: 754 + i, metres: 6120 + i * 8, pwr: 200 }), 1); assert.equal(l.done(), 'Lap 1: 1:00, 0.5 km, 200 W'); assert.match(l.done(), /^Lap 2: 0:00/); l.hear(F({ seconds: 3 }), 2); assert.match(l.done(), /^Lap 1:/);
});
