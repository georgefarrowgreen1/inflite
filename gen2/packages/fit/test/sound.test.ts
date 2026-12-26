// A recording from anyone, looked over before 1.0's readers have it: what would keep them for ever or fill the memory is refused in one look, and an honest one, whole or cut short, isn't.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process';
import * as fit from '../src/index.ts'; import { soundFit, soundText } from '../src/sound.ts';

const MB = 1024 * 1024, START = Date.UTC(2026, 5, 17, 8), DAMAGED = /This is damaged, or part of it is missing\.$/, LONG = /This is too long to read: .* Split it first, then add the parts\.$/;
/** A FIT file of whatever's given, true or not. A shape is a message's number and its fields: number, size, type. */
const fitOf = (...parts: (Uint8Array | number[])[]) => { const body = Buffer.concat(parts.map((p) => Buffer.from(p))), head = Buffer.alloc(14); head[0] = 14; head.writeUInt32LE(body.length, 4); head.write('.FIT', 8, 'latin1'); return new Uint8Array(Buffer.concat([head, body, Buffer.alloc(2)])); };
const shape = (slot: number, num: number, fields: [number, number, number][] = []) => [0x40 | slot, 0, 0, num & 255, num >> 8, fields.length, ...fields.flat()], times = (n: number, message: number[]) => { const b = Buffer.alloc(n * message.length); b.fill(Buffer.from(message)); return b; };
const u32 = (n: number) => [n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24], FILE_ID = [...shape(0, 0, [[0, 1, 0]]), 0, 4], AT = START / 1000 - fit.FIT_EPOCH;
/** Sessions as a watch writes them, each [starts, lasts] in seconds from the start, with a record a second for `secs`. */
const sessions = (secs: number, each: [number, number][], type = 0x86) => fitOf(FILE_ID, shape(1, 20, [[253, 4, 0x86], [3, 1, 2]]), ...Array.from({ length: secs }, (_, i) => [1, ...u32(AT + i), 140]), shape(2, 18, [[2, 4, type], [7, 4, 0x86], [5, 1, 0]]), ...each.map(([at, lasts]) => [2, ...u32(AT + at), ...u32(lasts * 1000), 1]));
const outing = (n: number): fit.Finished => { const t = Array.from({ length: n }, (_, i) => i); return { sport: 'ride', indoor: false, start: START, name: 'Round the lanes', device: 'InFlite', laps: [{ start: 0, secs: n / 2, dist: null }, { start: n / 2, secs: n / 2, dist: null }],
  s: { t, lat: t.map((i) => 51 + i * 1e-5), lon: t.map((i) => -1 + i * 1e-5), ele: t.map((i) => 80 + i % 90 / 10), hr: t.map((i) => 130 + i % 20), cad: t.map(() => 88), pwr: t.map((i) => 180 + i % 60), spd: t.map(() => 8.5), dist: t.map((i) => i * 8.5) } }; };
/** (by the work it was, not the clock on the wall, which a busy machine has run on) */
const quick = (what: string, f: () => void, why: RegExp) => { const at = process.cpuUsage(); assert.throws(f, (e) => e instanceof Error && why.test(e.message), what); const { user, system } = process.cpuUsage(at), ms = (user + system) / 1000; assert.ok(ms < 1500, `${what}: ${Math.round(ms)} ms`); };

test('a FIT file of nothing, a byte at a time, is refused before anything’s made of it', () => {
  // each byte is a whole message with nothing in it, and an object in memory
  for (const num of [20, 19, 18, 21, 27, 31, 32]) quick(`${num}`, () => soundFit(fitOf(FILE_ID, shape(1, num), times(20 * MB, [1]))), LONG);
  // the same, their time told in the first byte
  quick('packed times', () => soundFit(fitOf(FILE_ID, shape(1, 20), times(20 * MB, [0x80 | 1 << 5 | 1]))), LONG);
  // fields of no size: a byte in the file, and 255 to walk through
  quick('fields of nothing', () => soundFit(fitOf(FILE_ID, shape(1, 999, Array.from({ length: 255 }, () => [1, 0, 0] as [number, number, number])), times(20 * MB, [1]))), DAMAGED);
  // a list where a number belongs is eight times as long in memory
  quick('lists', () => soundFit(fitOf(FILE_ID, shape(1, 20, Array.from({ length: 13 }, (_, i) => [i, 16, 13] as [number, number, number])), times(90_000, [1, ...new Array<number>(208).fill(7)]))), DAMAGED);
});
test('sessions over one another are refused, since each has a copy of what it covers, and one after another aren’t', () => {
  const legs = (n: number, secs: number) => Array.from({ length: n }, (_, i) => [i * secs, secs] as [number, number]);
  quick('all of it, forty times', () => soundFit(sessions(5000, Array.from({ length: 40 }, () => [0, 5000]))), DAMAGED); quick('one over all the rest', () => soundFit(sessions(600, [[0, 600], ...legs(10, 60)])), DAMAGED); quick('times that aren’t', () => soundFit(sessions(600, legs(3, 200), 0x88)), DAMAGED);
  // a swim and run between islands, there and back
  const file = sessions(6000, legs(50, 120)); soundFit(file); assert.equal(fit.activityFromFit(file).length, 50);
});
test('tags with no end to them are refused at once, whatever they are', () => {
  for (const one of ['<trkpt lat="1" lon="1">', '<gpx:TrkPt>', '<trkpt-x>', '<trk>', '<Activity>', '<Lap>', '<Trackpoint>', '<Creator>', '<HeartRateBpm>', '<trkpt>.</trkpt >']) quick(one, () => soundText(`<gpx>${one.repeat(20 * MB / one.length)}`), DAMAGED);
  // begun and never finished, one after another or with one end between a good many
  quick('no >', () => soundText('<trkpt '.repeat(3 * MB)), DAMAGED); quick('few >', () => soundText(`${'<time '.repeat(600)}>`.repeat(5000)), DAMAGED); quick('a long one', () => soundText(`<gpx><type ${' '.repeat(20 * MB)}>`), DAMAGED);
  // nor a few begun in one that does finish: each looks on from there to the end by itself
  for (const one of ['<trkpt ', '<trk ', '<type ', '<Lap ', '<Creator ']) quick(`${one}inside one that ends`, () => soundText(`<gpx>${one.repeat(20)}>${'</'.repeat(10 * MB)}`), DAMAGED);
  quick('an end between', () => soundText(`<gpx>${'<trkpt <b>'.repeat(9)}${'</'.repeat(10 * MB)}`), DAMAGED);
  quick('points of nothing', () => soundText('<gpx>' + '<trkpt/>'.repeat(2.5 * MB)), LONG); quick('laps of nothing', () => soundText('<Activity>' + '<Lap/>'.repeat(3 * MB)), LONG);
});
test('an honest recording is let through, whole or cut short anywhere, and reads', () => {
  const ride = outing(9000), bytes = fit.fitFromActivity(ride), gpx = fit.gpxFromActivity(ride)!, tcx = fit.tcxFromActivity(ride);
  soundFit(bytes); soundText(gpx); soundText(tcx); assert.equal(fit.activityFromFit(bytes)[0]!.s.t.length, 9000);
  for (let i = 1; i < 40; i++) { soundFit(bytes.subarray(0, Math.floor(bytes.length * i / 40) + i)); for (const text of [gpx, tcx]) { const cut = text.slice(0, Math.floor(text.length * i / 40) + i); soundText(cut); } }
  assert.ok(fit.activityFromGpx(gpx.slice(0, gpx.length >> 1)).s.t.length > 4000);
  // words that look like tags, in a note or the ride's own name
  soundText(gpx.replace('<trk>', `<!-- a <b and a <c --><desc><![CDATA[ 3 <4 and <trk ]]></desc><trk>`)); soundText('<trkpt lat="1" lon="1"/>'.repeat(5000));
  // and what isn't a FIT file at all is for the reader to say
  for (const b of [new Uint8Array(), new Uint8Array(30), new Uint8Array(12).fill(14)]) soundFit(b);
});
test('two days at a reading a second is read and worked out in a Worker’s room, and longer is said to be too long', () => {
  const most = outing(172_800), bytes = fit.fitFromActivity(most); soundFit(bytes); soundText(fit.gpxFromActivity(outing(60_000))!);
  assert.throws(() => soundFit(fit.fitFromActivity(outing(200_001))), LONG);
  const read = `import * as f from ${JSON.stringify(new URL('../src/index.ts', import.meta.url).href)}; const c = []; for await (const x of process.stdin) c.push(x); const b = new Uint8Array(Buffer.concat(c.splice(0))); f.soundFit(b); const [a] = f.activityFromFit(b); console.log(a.s.t.length, f.summarise(a).np > 0);`;
  assert.equal(execFileSync(process.execPath, ['--max-old-space-size=100', '--input-type=module', '-e', read], { input: bytes, encoding: 'utf8', timeout: 60e3 }).trim(), '172800 true');
});
test('`work` looks first, whichever kind it’s given', () => {
  const of = (file: fit.RideFile) => () => fit.work(file, null, () => { throw new Error('no numbers yet'); });
  assert.throws(of({ kind: 'fit', bytes: fitOf(FILE_ID, shape(1, 20), times(MB, [1])) }), LONG); for (const kind of ['gpx', 'tcx'] as const) assert.throws(of({ kind, text: '<trkpt>'.repeat(1000) }), DAMAGED);
});
