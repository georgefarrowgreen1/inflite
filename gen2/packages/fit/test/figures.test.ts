// A recording worked out whole: whoever made it, however it's cut, and the same again from the streams that are kept.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process';
import * as fit from '../src/index.ts'; import { madeUp, work, type RideFile, type Worked } from '../src/figures.ts'; import { fileOf, numbersOf, rideOf } from './golden/made.ts'; import { spent } from './spent.ts';

const START = Date.UTC(2026, 5, 17, 8), S0 = START / 1000, ALL = { ftp: 250, heart: 168, max: 190, run: 300, swim: 105 }, all = () => ALL, none = () => ({}), DAMAGED = /This is damaged, or part of it is missing\./;
const cols = { lat: null, lon: null, ele: null, hr: null, cad: null, pwr: null, spd: null, dist: null }, secs = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);
const ride = (n: number, over: Partial<fit.Samples> = {}, of: Partial<fit.Finished> = {}): fit.Finished => { const t = secs(n); return { sport: 'ride', indoor: false, start: START, name: 'Round the lanes', device: 'InFlite', laps: [], s: { t, lat: t.map((i) => 51 + i * 6e-5), lon: t.map((i) => -1 + Math.sin(i / 300) * .01), ele: t.map((i) => 80 + 40 * Math.sin(i / 400)), hr: t.map((i) => 130 + i % 20), cad: t.map(() => 88), pwr: t.map((i) => 180 + i % 60), spd: t.map(() => 8.5), dist: t.map((i) => i * 8.5), ...over }, ...of }; };
const fitFile = (a: fit.Finished): RideFile => ({ kind: 'fit', bytes: fit.fitFromActivity(a) }), one = (file: RideFile, sport: fit.Sport | null = null, n: (start: number) => fit.Used = all): Worked => { const [w, ...rest] = work(file, sport, n); assert.equal(rest.length, 0); return w!; };
/** Nothing in it is null, NaN or below nothing, which is what the contract and a page want of it. */
const clean = (x: unknown, at = ''): void => { if (typeof x === 'number') assert.ok(Number.isFinite(x), at); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { assert.ok(v !== undefined, `${at}.${k}`); if (/sums|laps|bests/.test(at + k)) assert.ok(v !== null, `${at}.${k}`); clean(v, `${at}.${k}`); } };

test('a ride with everything: its figures, load, laps, line, outline and bests', () => {
  const w = one(fitFile(ride(3600, {}, { laps: [{ start: 0, secs: 1800, dist: 15300 }, { start: 1800, secs: 1800, dist: 15300 }] }))); clean(w);
  assert.equal(w.start, START); assert.equal(w.sport, 'ride'); assert.equal(w.guessed, false); assert.equal(w.indoor, false); assert.equal(w.seconds, 3601); assert.equal(w.metres, 30600); assert.ok(w.climb! > 100); assert.equal(w.how, 'power');
  assert.equal(w.load, w.sums.tss); assert.equal(w.sums.kind, 'power'); assert.deepEqual(w.sums.by, ALL); assert.equal(w.sums.ftp, 250); assert.equal(w.sums.zones?.length, 7); assert.equal(w.sums.hrZones?.length, 5); assert.equal(w.sums.avgPwr, 209);
  assert.equal(w.laps.length, 2); assert.deepEqual({ at: w.laps[1]!.at, secs: w.laps[1]!.secs, metres: w.laps[1]!.metres }, { at: 1800, secs: 1800, metres: 15300 }); assert.ok(Math.abs(w.laps[0]!.avgPwr! - 210) <= 1 && w.laps[0]!.np! >= 209 && w.laps[0]!.avgHr! > 130 && w.laps[0]!.avgCad === 88 && w.laps[0]!.ascent! > 10);
  assert.equal(w.bests.find((b) => b.kind === 'power' && b.at === 1200)?.value, 210); assert.ok(!w.bests.some((b) => b.kind === 'distance')); assert.match(w.shape!, /^M\d+ \d+(L\d+ \d+)+$/); assert.equal(w.sums.route!.length, 96); assert.equal(w.streams.n, 3601);
});
test('worked out again from what’s kept, it’s the same; and again after that', () => {
  for (let i = 0; i < 100; i += 3) { const n = numbersOf(i), used = () => ({ ftp: n.ftp, heart: n.lthr, max: n.maxHr, run: n.runPace, swim: n.css }), w = one(fileOf(i, rideOf(i), fit), null, used), again = one({ kind: 'streams', streams: JSON.parse(JSON.stringify(w.streams)) as fit.Streams }, w.sport, used); clean(w);
    // (what the file alone says, its laps, its name and what it was made with, core has already)
    for (const k of ['start', 'sport', 'seconds', 'metres', 'climb', 'load', 'how', 'sums', 'line', 'shape', 'bests', 'streams'] as const) assert.deepEqual(again[k], w[k], `${i} ${k}`); assert.equal(again.guessed, false); }
});
test('the same figures as 1.0’s own from the file, but for what whole metres and centimetres a second lose', () => {
  for (let i = 0; i < 100; i += 4) { const file = fileOf(i, rideOf(i), fit), n = numbersOf(i), w = one(file, null, () => ({ ftp: n.ftp, heart: n.lthr, max: n.maxHr, run: n.runPace, swim: n.css })), a = file.kind === 'fit' ? fit.activityFromFit(file.bytes)[0]! : file.kind === 'gpx' ? fit.activityFromGpx(file.text) : fit.activityFromTcx(file.text), sum = fit.summarise(a, n);
    assert.equal(w.sport, a.sport); for (const k of ['avgPwr', 'maxPwr', 'np', 'iF', 'curve', 'maxHr'] as const) if (a.sport === 'ride' || a.sport === 'row' || k !== 'iF') assert.deepEqual(w.sums[k], sum[k] ?? undefined, `${i} ${k}`);
    assert.ok(Math.abs(w.sums.moving! - sum.moving) <= 3, `${i} moving`); assert.ok(Math.abs((w.sums.dist ?? 0) - sum.dist) <= 1, `${i} metres`); assert.ok(Math.abs((w.sums.ascent ?? 0) - sum.ascent) <= 2 + sum.ascent * .03, `${i} climb: ${w.sums.ascent}, ${sum.ascent}`); if (sum.kind === 'power' && (a.sport === 'ride' || a.sport === 'row') || sum.kind === 'hr') assert.ok(Math.abs(w.load - sum.tss!) <= 1, `${i} load`); }
});
test('a Garmin, a Wahoo and Zwift write it differently, and it reads alike', () => {
  const n = 1200, of = (manufacturer: number, product: string, session: fit.FitMessage, record: (i: number) => fit.FitMessage) => one({ kind: 'fit', bytes: fit.writeFit([['fileId', { type: 4, manufacturer, product: 1, serial: 7, created: S0, productName: product }], ...secs(n).map((i) => ['record', { timestamp: S0 + i, power: 200 + i % 30, heartRate: 140, cadence: 90, distance: i * 9, ...record(i) }] as const), ['session', { timestamp: S0 + n, startTime: S0, elapsed: n, timer: n, sport: 2, ...session }]]) });
  const garmin = of(1, 'Edge', { subSport: 0 }, (i) => ({ lat: 51 + i * 8e-5, lon: -1, enhancedAltitude: 100, enhancedSpeed: 9, temperature: 17 })), wahoo = of(32, 'ELEMNT', { subSport: 0 }, (i) => ({ lat: 51 + i * 8e-5, lon: -1, altitude: 100, speed: 9 })), zwift = of(260, '', { subSport: 58 }, () => ({ altitude: 100, speed: 9 }));
  for (const w of [garmin, wahoo, zwift]) { assert.equal(w.sport, 'ride'); assert.equal(w.seconds, 1201); assert.equal(w.metres, 10800); assert.equal(w.load, garmin.load); assert.deepEqual(w.sums.curve, garmin.sums.curve); assert.equal(w.name, null); }
  assert.equal(garmin.indoor, false); assert.equal(wahoo.indoor, false); assert.equal(zwift.indoor, true); assert.equal(zwift.line, null); assert.equal(zwift.shape, null); assert.match(garmin.device!, /^Garmin/); assert.match(wahoo.device!, /^Wahoo/); assert.equal(garmin.streams.temp![5], 170); assert.equal(wahoo.streams.temp, undefined);
});
test('a GPX and a TCX, with power and without', () => {
  const a = ride(1800), b = ride(1800, { pwr: null });
  for (const [x, how] of [[a, 'power'], [b, 'heart']] as const) for (const file of [{ kind: 'gpx', text: fit.gpxFromActivity(x)! }, { kind: 'tcx', text: fit.tcxFromActivity(x) }] as const) { const w = one(file); clean(w); assert.equal(w.how, how, file.kind); assert.equal(w.streams.n, 1801); assert.ok(w.line!.length > 20); assert.ok(Math.abs(w.metres! - (file.kind === 'tcx' ? 15300 : 12020)) < 400, `${w.metres}`); assert.equal(w.name, file.kind === 'gpx' ? 'Round the lanes' : null); }
});
test('a number nobody has said isn’t in any figure, so a guess at one is never taken for theirs', () => {
  const w = one(fitFile(ride(3600)), null, none); clean(w); for (const k of ['ftp', 'lthr', 'runPace', 'css', 'iF', 'tss', 'zones', 'hrZones', 'kind'] as const) assert.ok(!(k in w.sums), k); assert.deepEqual(w.sums.by, {}); assert.equal(w.how, 'time'); assert.equal(w.load, 42); assert.equal(w.sums.np! > 200, true); assert.ok(w.sums.curve![1200]);
  // with only a heart rate said, its power gives way to that
  const h = one(fitFile(ride(3600)), null, () => ({ heart: 160 })); assert.equal(h.how, 'heart'); assert.equal(h.sums.kind, 'hr'); assert.equal(h.sums.tss, h.load); assert.equal(h.sums.lthr, 160); assert.ok(h.load > 60 && h.load < 90); assert.ok(!('iF' in h.sums));
});
test('the numbers asked for are those of when it began', () => { const asked: number[] = []; one(fitFile(ride(600)), null, (s) => (asked.push(s), ALL)); assert.deepEqual(asked, [START]); });
test('a triathlon’s file is three, each with its own of everything', () => {
  const legs = [[5, 0, 900, 1.2], [2, 960, 3600, 9], [1, 4620, 1500, 3.4]] as const, records: (readonly [fit.FitName, fit.FitMessage])[] = []; let d = 0;
  for (const [, from, n, v] of legs) for (let i = 0; i <= n; i++) { records.push(['record', { timestamp: S0 + from + i, distance: d, heartRate: 150 }]); d += v; }
  const bytes = fit.writeFit([['fileId', { type: 4, manufacturer: 1, serial: 3, created: S0 }], ...records, ...legs.map(([, from, n]) => ['lap', { timestamp: S0 + from + n, startTime: S0 + from, elapsed: n, timer: n }] as const), ...legs.map(([sport, from, n]) => ['session', { timestamp: S0 + from + n, startTime: S0 + from, elapsed: n, timer: n, sport }] as const)]);
  const parts = work({ kind: 'fit', bytes }, 'other', all); assert.deepEqual(parts.map((p) => p.sport), ['swim', 'ride', 'run']); assert.deepEqual(parts.map((p) => p.start), [START, START + 960e3, START + 4620e3]); assert.deepEqual(parts.map((p) => p.laps.length), [1, 1, 1]);
  assert.ok(Math.abs(parts[0]!.metres! - 1080) <= 1 && Math.abs(parts[1]!.metres! - 32400) <= 1 && Math.abs(parts[2]!.metres! - 5100) <= 1); for (const p of parts) clean(p);
});
test('every activity in a TCX is read, and one with nothing in it doesn’t spoil the rest', () => {
  const tcx = (over: Partial<fit.Finished>) => /<Activity [\s\S]*<\/Activity>/.exec(fit.tcxFromActivity(ride(900, {}, over)))![0], a = tcx({}), b = tcx({ sport: 'run', start: START + 7200e3 }), empty = '<Activity Sport="Biking"><Id>2026-06-17T09:00:00Z</Id></Activity>', of = (...all: string[]) => work({ kind: 'tcx', text: `<TrainingCenterDatabase><Activities>${all.join('\n')}</Activities></TrainingCenterDatabase>` }, null, () => ALL);
  const both = of(a, empty, b); assert.deepEqual(both.map((w) => [w.sport, w.start]), [['ride', START], ['run', START + 7200e3]]); for (const [i, x] of [a, b].entries()) assert.deepEqual(both[i], of(x)[0]);
  assert.throws(() => of(empty), /no samples/); assert.throws(() => of(...new Array<string>(201).fill(empty)), /too many activities/);
});
test('a sport somebody has said is the one it is, and one nobody has is a guess', () => {
  const gpx = fit.gpxFromActivity(ride(900, { pwr: null, cad: null, spd: null }))!.replace(/<type>.*?<\/type>/, ''), w = one({ kind: 'gpx', text: gpx }); assert.equal(w.guessed, true); assert.equal(w.sport, 'ride'); const said = one({ kind: 'gpx', text: gpx }, 'row'); assert.equal(said.guessed, false); assert.equal(said.sport, 'row');
  assert.equal(one(fitFile(ride(900)), 'walk').sport, 'walk');
});
test('bests over a distance: a run’s and a swim’s, between readings, and never over a jump', () => {
  const t = secs(2400), run = (dist: number[]) => one(fitFile(ride(2400, { dist, spd: null, pwr: null, cad: null }, { sport: 'run' })));
  // 4 m/s, but for a kilometre at 5
  let d = 0; const w = run(t.map((i) => { const at = d; d += i >= 600 && i < 800 ? 5 : 4; return at; })), best = (m: number) => w.bests.find((b) => b.kind === 'distance' && b.at === m)?.value;
  assert.equal(best(1000), 200); assert.equal(best(5000), 1200); assert.equal(best(10000), undefined); assert.ok(Math.abs(best(1609)! - 352) <= 1); assert.equal(w.sums.fast![1000], 200);
  // a satellite's jump of 2 km in a second isn't a record
  const jumped = run(t.map((i) => i * 4 + (i > 700 ? 2000 : 0))); assert.equal(jumped.bests.find((b) => b.at === 1000)?.value, 250); assert.equal(jumped.bests.find((b) => b.at === 5000)?.value, 1250);
  // a pool's distance comes a length at a time, and a hundred isn't quicker for where the lengths fall
  const swim = one(fitFile(ride(1500, { dist: secs(1500).map((i) => Math.floor(i / 30) * 25), spd: null, pwr: null, cad: null, lat: null, lon: null }, { sport: 'swim', indoor: true }))); assert.equal(swim.sums.fast![100], 120); assert.equal(swim.sums.fast![400], 480); assert.equal(swim.how, 'heart');
});
test('a distance nobody could have gone in the time is left out, and the rest of it kept', () => {
  const far = (sport: fit.Sport, n: number, mps: number) => { const t = secs(n); return one({ kind: 'streams', streams: work(fitFile(ride(n, { spd: null, dist: t.map((s) => s * mps), pwr: null, hr: null }, { sport, laps: [{ start: 0, secs: n, dist: n * mps }] as fit.Finished['laps'] })), sport, all)[0]!.streams }, sport); };
  for (const [sport, mps] of [['run', 400], ['run', 8.5], ['ride', 26], ['swim', 4], ['other', 400]] as const) { const w = far(sport, 3600, mps); assert.deepEqual([w.metres, w.sums.dist, w.sums.avgSpd, w.how, w.laps[0]?.metres], [null, undefined, undefined, 'time', undefined], `${sport} at ${mps}`); assert.ok(w.load < 100 && w.seconds > 0); clean(w); }
  for (const [sport, n, mps] of [['run', 3600, 5.5], ['ride', 3600, 15], ['ride', 60, 28], ['run', 20, 10], ['other', 3600, 60]] as const) assert.ok(Math.abs(far(sport, n, mps).metres! - n * mps) < n * mps * .01 + 1, `${sport} at ${mps}`);
});
test('a file cut anywhere gives what can be read of it, or says it can’t, and never hangs', () => {
  const a = ride(1500), bytes = fit.fitFromActivity(a), gpx = fit.gpxFromActivity(a)!, tcx = fit.tcxFromActivity(a), ms = spent(); let read = 0;
  for (let i = 0; i <= 60; i++) for (const file of [{ kind: 'fit', bytes: bytes.subarray(0, Math.floor(bytes.length * i / 60)) }, { kind: 'gpx', text: gpx.slice(0, Math.floor(gpx.length * i / 60)) }, { kind: 'tcx', text: tcx.slice(0, Math.floor(tcx.length * i / 60)) }] as RideFile[]) try { const w = one(file); clean(w); read++; } catch (e) { assert.ok(e instanceof Error && e.constructor === Error && /^[A-Z].*[.)]$/.test(e.message), `${file.kind} ${i}: ${e as Error}`); }
  assert.ok(read > 120, `${read}`); assert.ok(ms() < 60e3, `${ms()} ms`);
});
test('a byte spoilt anywhere is the same: read, or said, with nothing past its end', () => {
  const bytes = fit.fitFromActivity(ride(200)); for (let i = 0; i < bytes.length; i += 29) for (const v of [0, 255, 0x40]) { const b = bytes.slice(); b[i] = v; try { for (const w of work({ kind: 'fit', bytes: b }, null, all)) clean(w); } catch (e) { assert.ok(e instanceof Error && e.constructor === Error, `${i} ${v}: ${e as Error}`); } }
});
test('what isn’t a ride is said in words: a workout, a route, nothing, and streams that aren’t', () => {
  assert.throws(() => work({ kind: 'fit', bytes: fit.fitFromWorkout(fit.workoutById('ss-3x12')!) }, null, all), (e) => e instanceof Error && 'workout' in e && /workout/.test(e.message)); assert.throws(() => work({ kind: 'gpx', text: '<gpx><rte></rte></gpx>' }, null, all), /route/); assert.throws(() => work({ kind: 'fit', bytes: new Uint8Array(40) }, null, all), Error); assert.throws(() => work({ kind: 'streams', streams: { v: 1, start: 'x', n: 0, t: [] } }, null, all), DAMAGED);
  assert.throws(() => work({ kind: 'streams', streams: { v: 1, start: '2026-06-17T08:00:00Z', n: 1, t: [0] } }, null, all), /too few/); const n = 200_001; assert.throws(() => work({ kind: 'streams', streams: { v: 1, start: '2026-06-17T08:00:00Z', n, t: new Array<number>(n).fill(1) } }, null, all), /too long to read/);
});
test('streams from a service are tidied as a file’s are', () => {
  const n = 900, line = Array.from({ length: n }, (_, i) => i ? 80 : 51e6), w = one({ kind: 'streams', streams: { v: 1, start: '2026-06-17T08:00:00Z', n, t: Array.from({ length: n }, (_, i) => i ? 1 : 0), lat: [0, 0, 51e6, ...line.slice(3)], lon: [0, 0, -1e6, ...new Array<number>(n - 3).fill(0)], power: new Array<number>(n).fill(0), heart: new Array<number>(n).fill(140) } }); clean(w);
  // no fix yet is no place, a sensor of noughts was never there, and how far and how fast come from where it went
  assert.equal(w.streams.lat![0], null); assert.equal(w.streams.power, undefined); assert.ok(Math.abs(w.metres! - 7975) < 20, `${w.metres}`); assert.ok(w.streams.speed!.filter((v) => v !== null).length > 890); assert.equal(w.guessed, true); assert.equal(w.sport, 'ride'); assert.equal(w.how, 'heart');
  // a last reading dated years on is left off, and how many were is said
  const t = Array.from({ length: n }, (_, i) => i === n - 2 ? 9e7 : i ? 1 : 0), cut = one({ kind: 'streams', streams: { v: 1, start: '2026-06-17T08:00:00Z', n, t, heart: new Array<number>(n).fill(140) } }); assert.equal(cut.cut, 2); assert.equal(cut.streams.n, n - 2); assert.equal(w.cut, undefined);
});
const decode = (line: string) => { const out: [number, number][] = []; let i = 0, lat = 0, lon = 0; const next = () => { let v = 0, at = 0, b; do { b = line.charCodeAt(i++) - 63; v |= (b & 31) << at; at += 5; } while (b >= 32); return v & 1 ? ~(v >> 1) : v >> 1; }; while (i < line.length) { lat += next(); lon += next(); out.push([lat / 1e5, lon / 1e5]); } return out; };
test('its line keeps within a few metres of where it went, there and back, in a fraction of the points', () => {
  for (const [name, at] of [['a loop', (i: number) => [51 + Math.sin(i / 500) * .02, -1 + Math.cos(i / 500) * .03]], ['out and back', (i: number) => [51 + (i < 1500 ? i : 3000 - i) * 5e-5, -1]], ['round a track', (i: number) => [51 + Math.sin(i / 15) * .0004, -1 + Math.cos(i / 15) * .0006]]] as const) {
    const t = secs(3000), places = t.map(at), w = one(fitFile(ride(3000, { lat: places.map((p) => p[0]!), lon: places.map((p) => p[1]!) }))), line = decode(w.line!), m = (a: readonly number[], b: readonly number[]) => fit.metresBetween([a[1]!, a[0]!], [b[1]!, b[0]!]); assert.ok(line.length < 2200, `${name}: ${line.length}`); assert.ok(m(line[0]!, places[0]!) < 2 && m(line.at(-1)!, places.at(-1)!) < 2, name);
    // each place is near a stretch of it
    let k = 0; const near = (p: readonly number[]) => { for (let j = k; j < Math.min(line.length - 1, k + 40); j++) { const [a, b] = [line[j]!, line[j + 1]!], x = .63, ax = (p[1]! - a[1]) * x, ay = p[0]! - a[0], bx = (b[1] - a[1]) * x, by = b[0] - a[0], f = Math.max(0, Math.min(1, (ax * bx + ay * by) / (bx * bx + by * by || 1))); if (Math.hypot(ax - bx * f, ay - by * f) * 111320 < 8) { k = j; return true; } } return false; }; for (let i = 0; i <= 3000; i += 10) assert.ok(near(places[i]!), `${name} ${i}`);
  }
  // one that never went anywhere has no line
  assert.equal(one(fitFile(ride(600, { lat: secs(600).map(() => 51), lon: secs(600).map(() => -1) }))).line, null);
});
test('a name a machine makes up is no name, and one somebody wrote is theirs', () => {
  for (const n of ['Morning Ride', 'Afternoon run', 'Lunch Walk', 'Evening Weight Training', 'Night Swim', 'Indoor ride', 'Lewes Cycling', 'East Sussex Road Cycling', 'Pool Swim', '2026-06-17 08:00', '20260617T080000', '17/06/2026', 'activity_1234567.fit', 'Track 003', 'Untitled', 'Ride', 'Run', '', '   ']) assert.equal(madeUp(n), true, n);
  for (const n of ['Round the lanes', 'Morning ride with Tom', 'Ditchling Beacon x 3', 'Parkrun 104', 'Sunday club run', 'Ada’s first 50 km', 'Commute']) assert.equal(madeUp(n), false, n);
});
test('two days at a reading a second are worked out in a Worker’s room', () => {
  const most = ride(172_799), bytes = fit.fitFromActivity(most), run = `import * as f from ${JSON.stringify(new URL('../src/index.ts', import.meta.url).href)}; const c = []; for await (const x of process.stdin) c.push(x); const file = { kind: 'fit', bytes: new Uint8Array(Buffer.concat(c.splice(0))) }; const { spent } = await import(${JSON.stringify(new URL('./spent.ts', import.meta.url).href)}), ms = spent(), [w] = f.work(file, null, () => ({ ftp: 250, heart: 168 })); console.log(w.streams.n, w.load > 0, w.line.length < 60000, ms() < 20000);`;
  assert.equal(execFileSync(process.execPath, ['--max-old-space-size=100', '--input-type=module', '-e', run], { input: bytes, encoding: 'utf8', timeout: 300e3 }).trim(), '172800 true true true');
});
test('a recording whose times can’t be read is damaged, and not a ride of no length', () => {
  // (each definition that says the time is a number says here that it’s words)
  const b = fit.fitFromActivity(ride(600)); let told = 0; for (let i = 14; i < b.length - 3; i++) if (b[i] === 253 && b[i + 1] === 4 && b[i + 2] === 0x86) { b[i + 2] = 7; told++; } assert.ok(told); let at = 0; for (const v of b.subarray(0, -2)) { at ^= v; for (let k = 0; k < 8; k++) at = at & 1 ? at >> 1 ^ 0xA001 : at >> 1; } b[b.length - 2] = at & 255; b[b.length - 1] = at >> 8;
  assert.throws(() => work({ kind: 'fit', bytes: b }, null, all), DAMAGED);
});
