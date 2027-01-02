// Files on the device: what's in them, which are here already, and handing each over once. The worker is the real one, run in this thread
// over a channel of its own; what's pretended is InFlite, the queue, and the training package's unpacking of samples, which isn't made yet.
import { after, test } from 'node:test'; import assert from 'node:assert/strict'; import { gzipSync } from 'node:zlib';
import { signal } from '@preact/signals'; import { CallFailed } from '@inflite/client'; import { metresBetween, readFit, writeFit, zip, type Finished, type LonLat, type Streams } from '@inflite/fit';
import { bringer, endSaid, listSaid, type BringDeps, type Row } from '../src/parts/fit/list.ts'; import { overflow, type About, type TraceStore } from '../src/parts/fit/kept.ts'; import { IDLE, reader, type FoundIn, type ReadDeps } from '../src/parts/fit/read.ts';
import { away, fitted, wrapped } from '../src/parts/fit/picture.ts'; import { START, course, file, fit, gpx, ridden, tcx, quit, text, way, works, workout } from './fit-made.ts';

after(quit); const DAY = 864e5, all = async <T>(of: AsyncIterable<T>) => { const out: T[] = []; for await (const x of of) out.push(x); return out; }, until = async (ok: () => boolean, what = 'it') => { for (let i = 0; i < 400; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail(`${what} never happened`); };
/** What InFlite sends: the samples as they are, which `sums` below reads back. */
const packed = (a: Finished) => new Uint8Array(gzipSync(JSON.stringify({ start: a.start, s: a.s }))).buffer, sums = { fromStreams: (s: Streams) => ({ ...(s as unknown as { start: number; s: Finished['s'] }), temp: null }) };
function reading(o: Partial<ReadDeps> = {}) {
  const work = works(sums), timers: { go(): void; ms: number }[] = [], had = new Map<string, { mark: string; bytes: ArrayBuffer }>(), asked: string[] = [];
  const kept: TraceStore = { get: async (id) => had.get(id) ?? null, put: async ({ id, mark, bytes }) => { had.set(id, { mark, bytes }); }, drop: async (id) => { had.delete(id); } };
  const r = reader({ make: work.make, later: (go, ms) => { const t = { go, ms }; timers.push(t); return () => { timers.splice(timers.indexOf(t) >>> 0, 1); }; }, kept, account: () => 'acc_maya', waiting: async () => null, fetch: async (id) => { asked.push(id); return packed(ridden()); }, ...o });
  return { ...r, work, timers, had, asked };
}
const said = (f: FoundIn) => f.is === 'activity' ? `${f.name}: ${f.all.map((a) => `${a.name}, ${a.sport}, ${Math.round(a.secs / 60)} min, ${Math.round((a.metres ?? 0) / 1000)} km`).join(' + ')}` : f.is === 'workout' ? `${f.name}: workout ${f.workout.name}` : f.is === 'route' ? `${f.name}: route` : `${f.name}: ${f.say}`;

/** Somebody with a sheet open: what they've done before, and a queue that keeps what it's given until `lands` or `stops`. */
function adding(o: Partial<BringDeps> & { hearsAll?: boolean } = {}) {
  const r = reading(), me = signal<{ account: string } | null>({ account: 'acc_maya' }), sent: Parameters<BringDeps['send']>[0][] = [], says: string[] = [], held: Promise<unknown>[] = [];
  const b = bringer({ read: r.readFiles, take: r.takeFiles, me, hold: (p) => held.push(p), say: (t) => { says.push(t); }, bytesOf: async () => { throw new CallFailed('offline'); }, send: async (f) => { sent.push(f); }, known: async () => [], recorded: async () => [], waiting: async () => [], ...o });
  return { ...b, r, me, sent, says, held, rows: () => b.bringing.value, row: (name: string) => b.bringing.value.find((x) => x.file === name)!, lands: (i: number, already = false) => sent[i]!.told({ added: already ? [] : [`itm_${i}`], already: already ? [`itm_${i}`] : [], unread: [], say: null }), stops: (i: number, say: string) => sent[i]!.told({ added: [], already: [], unread: [], say }) };
}
const words = (r: Row) => [r.file, r.on, r.here, r.say], sumOf = async (b: Uint8Array<ArrayBuffer>) => Buffer.from(await crypto.subtle.digest('SHA-256', b)).toString('hex');
/** Forty files, a day apart: 7 and 21 can't be read. */
const forty = () => Array.from({ length: 40 }, (_, i) => { const a = ridden(START + i * DAY, { minutes: 10, name: `Ride ${i + 1}` }); return i === 7 ? { name: '08.fit', data: fit(a).slice(0, 9) } : i === 21 ? { name: '22.gpx', data: text('<gpx><trk></trk></gpx>') } : i % 3 ? { name: `${String(i + 1).padStart(2, '0')}.fit`, data: fit(a) } : { name: `${String(i + 1).padStart(2, '0')}.gpx`, data: gpx(a) }; });
const done = (...days: number[]) => days.map((i) => ({ id: `itm_was${i}`, sport: 'ride', start: START + i * DAY + 20e3, secs: 590, from: [] }));

test('a zip of forty, two unreadable and three here already', { timeout: 60_000 }, async () => {
  const s = adding({ known: async () => done(0, 1, 30) }), close = s.watch(); await s.bring([file('Rides.zip', zip(forty()))]);
  assert.equal(s.rows().length, 40); assert.deepEqual(s.rows().map((r) => r.file), forty().map((f) => f.name), 'in the zip’s own order'); assert.equal(listSaid(s.rows()), '35 to add, 3 already here, 2 couldn’t be read');
  assert.deepEqual(words(s.row('01.gpx')), ['01.gpx', false, 'inflite', 'You have this already']); assert.deepEqual(s.row('01.gpx').items, ['itm_was0']); assert.deepEqual([s.row('08.fit').is, s.row('08.fit').say], ['no', 'That file is too short to be a FIT file.']); assert.equal(s.row('22.gpx').say, 'That GPX file has no track in it.');
  const two = s.row('04.gpx'); assert.deepEqual([two.title, two.sport, two.inside, two.all[0]!.start, two.all[0]!.secs, two.all[0]!.metres], ['Ride 4', 'ride', 'Rides.zip', START + 3 * DAY, 600, two.all[0]!.metres]); assert.match(two.all[0]!.shape!, /^M[\d.]+ [\d.]+L/);
  await s.add(); assert.equal(s.sent.length, 35, 'each by itself, so that each has its own answer'); assert.deepEqual([...new Uint8Array(s.sent[0]!.file)], [...forty()[2]!.data], 'the file just as it was'); assert.equal(s.sent[0]!.title, undefined, 'and its own name is left for InFlite to read');
  assert.equal(s.doing.value.adding, null); assert.equal(endSaid(s.rows()), '35 on their way, 3 already here, 2 couldn’t be read.'); s.sent.forEach((_, i) => { if (i < 33) s.lands(i, i === 4); }); assert.equal(endSaid(s.rows()), '32 added, 2 on their way, 4 already here, 2 couldn’t be read.');
  s.lands(33); s.stops(34, 'It can’t be kept.'); assert.equal(endSaid(s.rows()), '33 added, 4 already here, 2 couldn’t be read, 1 couldn’t be added.'); assert.equal(s.row('40.gpx').say, 'It can’t be kept.');
  close(); assert.deepEqual([s.rows().length, s.says], [0, []], 'the sheet has said it'); assert.equal(s.r.work.all.length, 1); assert.equal(s.r.work.on, 1);
});

test('a GPX without times is a route', async () => {
  const s = adding(); await s.bring([file('Over the hill.gpx', way()), file('Planned.gpx', way('rtept')), file('hill.fit', course()), file('one.gpx', way('trkpt', 1)), file('Morning.gpx', gpx())]);
  assert.deepEqual(s.rows().map((r) => [r.file, r.is, r.on]), [['Over the hill.gpx', 'route', false], ['Planned.gpx', 'route', false], ['hill.fit', 'route', false], ['one.gpx', 'no', false], ['Morning.gpx', 'activity', true]]);
  s.change(s.rows()[0]!.id, { on: true }); assert.equal(s.rows()[0]!.on, false, 'it can’t be added as something that was done'); assert.equal(listSaid(s.rows()), '1 to add, 3 routes, 1 couldn’t be read');
  const f = await s.fileOf(s.rows()[0]!.id); assert.deepEqual([f!.name, new Uint8Array(await f!.arrayBuffer())], ['Over the hill.gpx', way()]); await s.add(); assert.equal(s.sent.length, 1);
});

test('closing the page carries on where it was', { timeout: 60_000 }, async () => {
  const z = zip(forty()), first = adding({ known: async () => done(0, 1, 30) }); await first.bring([file('Rides.zip', z)]);
  // the page goes while the thirteenth is being kept
  let gone = false; const went: string[] = [], page = adding({ known: async () => done(0, 1, 30), send: (f) => { if (went.length === 12) { gone = true; return new Promise(() => {}); } return sumOf(new Uint8Array(f.file)).then((x) => { went.push(x); }); } });
  await page.bring([file('Rides.zip', z)]); void page.add(); await until(() => gone); assert.equal(page.held.length, 1, 'and it was asked not to');
  // opened again: the first four have landed since, and the rest of the twelve are still waiting on this device
  const again = adding({ known: async () => done(0, 1, 2, 3, 4, 5, 30), waiting: async () => went.slice(4) }); await again.bring([file('Rides.zip', z)]);
  assert.equal(listSaid(again.rows()), '23 to add, 15 already here, 2 couldn’t be read'); assert.equal(again.rows().filter((r) => r.here === 'waiting').length, 8); assert.equal(again.rows().find((r) => r.here === 'waiting')!.say, 'On its way to InFlite already');
  await again.add(); const now = await Promise.all(again.sent.map((f) => sumOf(new Uint8Array(f.file)))); assert.equal(new Set([...went, ...now]).size, 35, 'every one of them, once'); assert.equal(went.length + now.length, 35);
});

test('a file from the Library goes the same way as one from the device', async () => {
  const item = (title: string) => ({ id: `itm_${title}`, type: 'document', title, data: { file: 'x', mime: 'application/octet-stream' } }) as never, asked: string[] = [], bytesOf = async (i: { title: string }) => { asked.push(i.title); if (i.title === 'Away.fit') throw new CallFailed('offline'); return new File([i.title === 'Ferry loop' ? gpx(ridden(START + 9 * DAY)) : zip(forty().slice(0, 3))], i.title); };
  const here = adding(), there = adding({ bytesOf: bytesOf as never }); await here.bring([file('Rides.zip', zip(forty().slice(0, 3)))]); await there.bring([item('Rides.zip')]);
  const same = (s: typeof here) => s.rows().map(({ id: _, ...r }) => r); assert.deepEqual(same(there), same(here)); await Promise.all([here.add(), there.add()]); assert.deepEqual(there.sent.map((f) => [f.name, new Uint8Array(f.file)]), here.sent.map((f) => [f.name, new Uint8Array(f.file)]));
  await there.bring([item('Away.fit'), item('Ferry loop')]); assert.deepEqual([there.row('Away.fit').is, there.row('Away.fit').say], ['no', new CallFailed('offline').message], 'one that isn’t here needs a connection, and says so'); assert.equal(there.row('Ferry loop').is, 'activity');
  await there.add(); assert.equal(there.sent.at(-1)!.name, 'Ferry loop.gpx', 'called what it is, whatever its name in the Library'); assert.deepEqual(asked, ['Rides.zip', 'Away.fit', 'Ferry loop']);
});

test('each kind of file, packed or not, and what’s said of those it can’t take', { timeout: 60_000 }, async () => {
  const r = reading(), big = new Uint8Array(25 * 1024 ** 2 + 1), gz = (b: Uint8Array) => new Uint8Array(gzipSync(b)), of = async (...f: File[]) => (await all(r.readFiles(f.map((x) => ({ file: x, name: x.name }))))).map(said);
  assert.deepEqual(await of(file('a.fit', fit()), file('a.tcx', tcx()), file('a.gpx.gz', gz(gpx())), file('b', gpx(ridden(START, { name: 'Lunch run', sport: 'run' })))), ['a.fit: Morning ride, ride, 60 min, 27 km', 'a.tcx: Morning ride, ride, 60 min, 27 km', 'a.gpx: Ferry loop, ride, 60 min, 21 km', 'b: Lunch run, run, 60 min, 21 km']);
  const body = (i: number) => new TextDecoder().decode(tcx(ridden(START + i * DAY))), two = text(body(0).replace('</Activities>', `${/<Activity\b[\s\S]*<\/Activity>/.exec(body(1))![0]}</Activities>`)); assert.deepEqual((await all(r.readFiles([{ file: file('two.tcx', two), name: 'two.tcx' }]))).map((f) => f.is === 'activity' && f.all.map((a) => a.start)), [[START, START + DAY]], 'each activity in a TCX');
  const legs = (['swim', 'ride', 'run'] as const).map((sport, i) => readFit(fit(ridden(START + i * 9e5, { sport, minutes: 10 }))).messages), tri = writeFit([['fileId', legs[0]!.fileId![0]!], ...(['record', 'session'] as const).flatMap((k) => legs.flatMap((m) => m[k]!.map((r) => [k, r] as const)))] as never), three = adding(); await three.bring([file('tri.fit', tri)]); assert.deepEqual(three.rows().map((x) => [x.title, x.all.length]), [['Swim, ride and run', 3]], 'and each sport of a race');
  const [w] = await of(file('w.fit', workout())); assert.match(w!, /^w\.fit: workout Sweet spot 3 × 12$/);
  const ids = async () => (await all(r.readFiles([{ file: file('w.zip', zip(Array.from({ length: 20 }, (_, i) => ({ name: `${i}.zwo`, data: text(`<workout_file><name>Try ${i}</name><workout><SteadyState Duration="600" Power=".8"/></workout></workout_file>`) })))), name: 'w.zip' }]))).map((f) => f.is === 'workout' && f.workout.id), once = await ids(); assert.equal(new Set(once).size, 20, 'so that keeping one doesn’t put it over another'); assert.deepEqual(await ids(), once);
  assert.deepEqual(await of(file('big.fit', big), file('none.fit', new Uint8Array()), file('photo.jpg', text('not one of ours')), file('torn.zip', zip([{ name: 'a.fit', data: fit() }]).slice(0, 200))), ['big.fit: Too big: 25 MB is the most, packed or not.', 'none.fit: There’s nothing in this file.', 'photo.jpg: InFlite can’t read this kind of file. It takes FIT, GPX, TCX, ZWO, ERG and MRC files.', 'torn.zip: This is damaged, or part of it is missing.']);
  assert.deepEqual(await of(file('o.zip', zip([{ name: 'inner.zip', data: zip([{ name: 'a.fit', data: fit() }]) }, { name: 'huge.fit', data: big }, { name: 'a.fit.gz', data: gz(fit()) }]))), ['inner.zip: There’s a zip inside this zip. Unzip it first, then add them.', 'huge.fit: Too big: 25 MB is the most, packed or not.', 'a.fit: Morning ride, ride, 60 min, 27 km']);
  const s = adding(); await s.bring([file('Export.zip', zip([{ name: 'me.jpg', data: text('a picture') }, { name: 'activities.csv', data: text('a,b') }, { name: 'a.fit', data: fit() }]))]); assert.deepEqual([s.rows().map((x) => x.file), s.doing.value.others], [['a.fit'], 2], 'photographs in a zip aren’t files that couldn’t be read');
  assert.deepEqual(await of(file('p.zip', zip([{ name: 'me.jpg', data: text('a picture') }]))).then((x) => x.at(-1)), 'p.zip: There’s nothing in this zip that InFlite can read. It takes FIT, GPX, TCX, ZWO, ERG and MRC files.');
});

test('names, sports, which ones, and which bike', async () => {
  const s = adding(); await s.bring([file('a.fit', fit()), file('b.fit', fit(ridden(START + DAY, { name: 'To town' }))), file('c.fit', fit(ridden(START + 2 * DAY)))]); const [a, b, c] = s.rows();
  s.change(a!.id, { title: ' With Tom ', sport: 'walk' }); s.change(b!.id, { on: false }); s.leave(c!.id); await s.add({ gear: 'gear_1' }); assert.equal(s.sent.length, 1); const { told: _, file: __, ...f } = s.sent[0]!; assert.deepEqual(f, { name: 'a.fit', title: 'With Tom', sport: 'walk', gear: 'gear_1' });
  s.change(a!.id, { title: 'Too late' }); assert.equal(s.row('a.fit').title, ' With Tom ', 'it’s gone as it was'); s.leave(a!.id); assert.equal(s.rows().length, 2); s.change(b!.id, { on: true }); await s.add(); assert.equal(s.sent.length, 2);
  s.stops(0, 'InFlite couldn’t read it.'); assert.deepEqual([s.row('a.fit').went, s.row('a.fit').say, s.row('a.fit').on], ['no', 'InFlite couldn’t read it.', false]); s.change(a!.id, { on: true }); await s.add(); assert.equal(s.sent.length, 3, 'another go'); s.lands(2); assert.equal(s.row('a.fit').went, 'added');
});

test('the same one twice, and one they have only the figures of', async () => {
  const s = adding({ known: async () => done(3, 4), recorded: async (from, to) => { assert.deepEqual([from, to], [START + 3 * DAY + 20e3, START + 4 * DAY + 20e3]); return [{ id: 'itm_was3', recorded: false }, { id: 'itm_was4', recorded: true }]; } }), short = (i: number) => ridden(START + i * DAY, { minutes: 10 });
  await s.bring([file('a.fit', fit()), file('a.gpx', gpx()), file('copy.fit', fit()), file('3.fit', fit(short(3))), file('4.fit', fit(short(4)))]);
  assert.deepEqual(s.rows().map(words), [['a.fit', true, null, null], ['a.gpx', false, 'twice', 'The same as a.fit, above'], ['copy.fit', false, 'twice', 'It’s in this list already'], ['3.fit', true, null, 'You have this, but without its recording. Adding it puts that right.'], ['4.fit', false, 'inflite', 'You have this already']]);
  s.change(s.rows()[4]!.id, { on: true }); assert.equal(listSaid(s.rows()), '3 to add, 2 already here', 'they may still say otherwise');
});
test('a list that’s cleared lets go of what it was asking, so the next one isn’t kept waiting', { timeout: 5000 }, async () => {
  const asked: (AbortSignal | undefined)[] = [], s = adding({ known: async () => done(3), recorded: (_from, _to, signal?: AbortSignal) => asked.push(signal) > 1 ? Promise.resolve([]) : new Promise((_, no) => { signal?.addEventListener('abort', () => { no(new Error('let go')); }); }) }), one = () => [file('a.fit', fit(ridden(START + 3 * DAY, { minutes: 10 })))];
  const first = s.bring(one()); await until(() => asked.length === 1, 'asking'); s.clear(); await s.bring(one()); await first; assert.deepEqual([s.rows().map((r) => r.here), asked.length, s.doing.value.reading], [['inflite'], 2, null]);
});

test('closing the sheet doesn’t stop it, and how it ended is said once', async () => {
  let more = () => {}; const kept: string[] = [], s = adding({ send: (f) => { s.sent.push(f); return new Promise<void>((ok) => { more = () => { kept.push(f.name); ok(); }; }); } }), close = s.watch(), three = [0, 1, 2].map((i) => file(`${i}.fit`, fit(ridden(START + i * DAY, { minutes: 10 }))));
  await s.bring([...three, file('x.fit', text('no'))]); const going = s.add(); await until(() => s.sent.length === 1); close(); assert.equal(s.rows().length, 4); more(); await until(() => s.sent.length === 2); s.lands(0); more(); await until(() => s.sent.length === 3); more(); await going; assert.deepEqual(kept, ['0.fit', '1.fit', '2.fit']);
  assert.deepEqual(s.says, []); s.lands(1); s.lands(2, true); assert.deepEqual([s.says, s.rows()], [['2 added, 1 already here, 1 couldn’t be read.'], []]); s.lands(2); assert.equal(s.says.length, 1);
  // (more were being looked at when it was closed: it's said once those have been, and they're let go of)
  let look = () => {}; const late = adding({ known: () => new Promise((ok) => { look = () => ok([]); }) }), shuts = late.watch(), first = late.bring([three[0]!]); await until(() => { look(); return late.rows().length === 1; }); await first; await late.add(); look = () => {}; const second = late.bring([three[1]!]); await until(() => late.doing.value.reading !== null); shuts(); late.lands(0); assert.deepEqual(late.says, []); await until(() => { look(); return late.says.length > 0; }, 'saying how it ended'); await second; assert.deepEqual([late.says, late.rows()], [['1 added.'], []]);
  const other = adding(), shut = other.watch(); await other.bring(three); shut(); assert.deepEqual([other.rows(), other.says], [[], []], 'nothing was being added, so there’s nothing to say');
});

test('one taken off the list while the rest are being added doesn’t stop them', async () => {
  let more = () => {}; const s = adding({ send: (f) => { s.sent.push(f); return new Promise<void>((ok) => { more = ok; }); } }); s.watch(); await s.bring([0, 1, 2].map((i) => file(`${i}.fit`, fit(ridden(START + i * DAY, { minutes: 10 }))))); const going = s.add(); await until(() => s.sent.length === 1);
  s.leave(s.row('1.fit').id); more(); await until(() => s.sent.length === 2, 'the next one'); more(); await going; assert.deepEqual([s.sent.map((f) => f.name), s.rows().map((r) => r.went), s.doing.value.adding], [['0.fit', '2.fit'], ['going', 'going'], null]);
});

test('one that couldn’t be added can be chosen again, and takes its own place', async () => {
  let bytes: Uint8Array<ArrayBuffer> | null = fit(); const r = reading(), s = adding({ take: (f, w) => { if (!bytes) throw new CallFailed('cannot', 'This couldn’t be opened. Choose it again.'); return r.takeFiles(f, w); } }), again = [file('a.fit', fit())]; s.watch(); await s.bring(again); bytes = null; await s.add(); assert.equal(s.row('a.fit').went, 'no');
  bytes = fit(); await s.bring(again); assert.deepEqual(s.rows().map((x) => [x.file, x.on, x.here, x.went]), [['a.fit', true, null, null]]); await s.add(); assert.equal(s.sent.length, 1);
  // (nor is it in the way of the same ride in another file)
  s.stops(0, 'InFlite couldn’t read it.'); await s.bring([file('a.gpx', gpx())]); assert.deepEqual([s.row('a.gpx').on, s.row('a.gpx').here], [true, null]);
});

test('each is counted once, and only those that went are said to have', async () => {
  const s = adding(); await s.bring([file('a.gpx', way()), file('b.gpx', way()), file('w.fit', workout())]); assert.equal(listSaid(s.rows()), '1 already here, 1 route, 1 workout');
  const r = reading(), t = adding({ take: async function* (f, w) { for await (const x of r.takeFiles(f, w)) yield x.at === 0 ? { ...x, bytes: null } : x; }, send: async () => { if (t.sent.push(null as never) === 2) throw new CallFailed('cannot', 'There’s no room left on this device.'); } }); const close = t.watch();
  await t.bring([file('few.zip', zip([0, 1, 2].map((i) => ({ name: `${i}.fit`, data: fit(ridden(START + i * DAY, { minutes: 10 })) }))))]); const going = t.add(); close(); await going; assert.deepEqual(t.says, ['There’s no room left on this device. 1 of 3 went.']);
});

test('no room, signed out, and a file that’s been changed since', async () => {
  let room = 1; const s = adding({ send: async (f) => { if (!room--) throw new CallFailed('cannot', 'There’s no room left on this device.'); s.sent.push(f); } }), few = [0, 1, 2].map((i) => ({ name: `${i}.fit`, data: fit(ridden(START + i * DAY, { minutes: 10 })) })); s.watch(); await s.bring([file('few.zip', zip(few))]); await s.add();
  assert.equal(s.doing.value.stopped, 'There’s no room left on this device.'); assert.deepEqual(s.rows().map((r) => [r.went, r.on]), [['going', false], [null, true], [null, true]], 'the rest are still there to add'); room = 5; await s.add(); assert.deepEqual([s.sent.map((f) => f.name), s.doing.value.stopped], [['0.fit', '1.fit', '2.fit'], null]);
  s.me.value = { account: 'acc_tom' }; assert.deepEqual([s.rows(), s.doing.value.others], [[], 0], 'nobody sees another’s'); s.lands(0); assert.deepEqual(s.says, []);
  let bytes = fit(); const r = reading(), t = adding({ read: (f, o) => r.readFiles(f.map((x) => ({ ...x, file: new Blob([bytes]) })), o), take: (f, w) => r.takeFiles({ ...f, file: new Blob([bytes]) }, w) });
  t.watch(); await t.bring([file('a.fit', bytes)]); bytes = fit(ridden(START + DAY)); await t.add(); assert.deepEqual([t.sent.length, t.rows()[0]!.went, t.rows()[0]!.say], [0, 'no', 'This has been moved or changed since it was chosen. Choose it again.']);
});

test('one worker, let go of after a minute, and a new one when it breaks', async () => {
  const r = reading(); assert.equal(r.work.all.length, 0, 'none until there’s something to read'); await all(r.readFiles([{ file: file('a.fit', fit()), name: 'a.fit' }])); assert.equal(r.timers.at(-1)!.ms, IDLE); await r.traces(MINE); assert.equal(r.work.all.length, 1); assert.equal(r.timers.length, 1);
  r.timers[0]!.go(); assert.equal(r.work.on, 0); await r.traces(MINE); assert.equal(r.work.all.length, 2);
  const going = all(r.readFiles([{ file: file('a.fit', fit()), name: 'a.fit' }, { file: file('b.fit', fit()), name: 'b.fit' }])); r.work.all[1]!.break(); assert.deepEqual((await going).map(said), ['a.fit: This device couldn’t finish reading that. Try again.', 'b.fit: Morning ride, ride, 60 min, 27 km']); assert.equal(r.work.on, 1);
  // stopped part way through a zip, it goes no further
  const c = new AbortController(), some: string[] = []; for await (const f of r.readFiles([{ file: file('r.zip', zip(forty())), name: 'r.zip' }], { signal: c.signal })) { some.push(f.name); if (some.length === 3) c.abort(); } assert.equal(some.length, 3); await until(() => 'stop' in (r.work.all.at(-1)!.heard.at(-1) as object));
});

test('a device that runs out of memory says so, and doesn’t call the file damaged', async () => {
  const full = works({ fromStreams: () => { throw new RangeError('Array buffer allocation failed'); } }), r = reading({ make: full.make }); await assert.rejects(r.traces(MINE), { code: 'cannot', message: /enough memory/ });
  const torn = works({ fromStreams: () => { throw new RangeError('Offset is outside the bounds of the DataView'); } }); await assert.rejects(reading({ make: torn.make }).traces(MINE), { message: 'This is damaged, or part of it is missing.' });
});

const MINE = { id: 'itm_a', sport: 'ride' as const, indoor: false, recorded: true };
test('an activity’s samples: from this device, or from InFlite and then kept', async () => {
  const r = reading(), a = await r.traces(MINE); assert.deepEqual([a!.start, a!.s.t.length, a!.s.pwr![3], a!.old], [START, 361, 183, false]); assert.equal(a!.each.pwr!.length, 3601); assert.equal(a!.each.hr![0], 130);
  await r.traces(MINE); assert.deepEqual(r.asked, ['itm_a'], 'once'); const used = (ref: string) => ({ ...MINE, sources: [{ source: 'strava', ref, said: 'Strava', used: true }] }); await r.traces(used('1')); await r.traces(used('1')); assert.equal(r.asked.length, 2); await r.traces(used('2')); assert.equal(r.asked.length, 3, 'a better recording of it has come');
  r.had.set('itm_a', { mark: 'strava:2', bytes: text('spoilt').buffer }); assert.equal((await r.traces(used('2')))!.s.t.length, 361); assert.equal(r.asked.length, 4, 'a copy that’s gone bad is asked for again');
  assert.equal(await r.traces({ ...MINE, id: 'itm_b', recorded: false }), null); assert.equal(r.asked.length, 4);
  const away = reading({ fetch: async () => { throw new CallFailed('offline'); } }); await assert.rejects(away.traces(MINE), { code: 'offline' }); away.had.set('itm_a', { mark: 'strava:1', bytes: packed(ridden()) }); assert.equal((await away.traces(used('2')))!.old, true, 'the one from before, and it says so');
  const gone = reading({ fetch: async () => { throw new CallFailed('not_found'); } }); gone.had.set('itm_a', { mark: 'strava:1', bytes: packed(ridden()) }); assert.equal(await gone.traces(used('2')), null); assert.equal(gone.had.size, 0);
  const mine = reading({ waiting: async (id, who) => id === 'itm_a' && who === 'acc_maya' ? fit(ridden(START, { sport: 'ride' })).buffer : null }), w = await mine.traces({ ...MINE, recorded: false }); assert.equal(w!.s.t.length, 361, 'a ride that hasn’t gone up yet'); assert.equal(mine.asked.length, 0); await assert.rejects(reading({ account: () => null }).traces(MINE), { code: 'signed_out' });
});

test('only the newest answer is given, for each place', async () => {
  const goes = new Map<string, () => void>(), r = reading({ fetch: (id) => new Promise((ok) => { goes.set(id, () => ok(packed(ridden(START, { minutes: id === 'itm_b' ? 20 : 10 })))); }) }), of = (id: string) => ({ ...MINE, id });
  const a = r.traces(of('itm_a')); await until(() => goes.size === 1); const b = r.traces(of('itm_b')), c = r.traces(of('itm_c'), { in: 'beside' }); await until(() => goes.size === 3); goes.get('itm_b')!(); assert.equal((await b)!.s.t.length, 121); goes.get('itm_a')!(); goes.get('itm_c')!(); assert.equal(await a, undefined); assert.equal((await c)!.s.t.length, 61, 'two can be looked at side by side');
});

test('one that’s on its way is fetched once, however many places wait for it, and goes on while any of them does', async () => {
  const goes: { ok(): void; no(e: unknown): void; signal: AbortSignal }[] = [], r = reading({ fetch: (_, signal) => new Promise((ok, no) => { goes.push({ ok: () => ok(packed(ridden())), no, signal }); }) });
  const web = r.traces(MINE), app = r.traces(MINE, { in: 'app' }); await until(() => goes.length > 0); await new Promise((ok) => setTimeout(ok, 30)); assert.equal(goes.length, 1, 'the same file twice');
  // (one of them has gone on to another, and the other still has its own)
  const next = r.traces({ ...MINE, id: 'itm_b' }, { in: 'app' }); assert.equal(await app, undefined); assert.equal(goes[0]!.signal.aborted, false); goes[0]!.ok(); assert.equal((await web)!.s.t.length, 361); await until(() => goes.length === 2); goes[1]!.ok(); await next;
  const only = r.traces({ ...MINE, id: 'itm_c' }); await until(() => goes.length === 3); void r.traces({ ...MINE, id: 'itm_b' }); assert.equal(await only, undefined); assert.ok(goes[2]!.signal.aborted, 'and nobody waits for it now');
  // (what didn't come is asked for afresh)
  const both = [r.traces({ ...MINE, id: 'itm_d' }), r.traces({ ...MINE, id: 'itm_d' }, { in: 'app' })]; await until(() => goes.length === 4); goes[3]!.no(new CallFailed('offline')); for (const x of both) await assert.rejects(x, { code: 'offline' }); const again = r.traces({ ...MINE, id: 'itm_d' }); await until(() => goes.length === 5); goes[4]!.ok(); assert.ok(await again);
});
test('pacing is worked out in the worker, and a ride is looked at beside its plan', { timeout: 60_000 }, async () => {
  const coords = Array.from({ length: 60 }, (_, i) => [-.1 + i / 1000, 50.9 + i / 2000, 60 + 20 * Math.sin(i / 9)] as [number, number, number]), options = { ftpWatts: 250, riderKg: 70 }, r = reading(); const [old, plan] = await Promise.all([r.pace.plan({ coords, options }), r.pace.plan({ coords, options })]); assert.equal(old, undefined); assert.ok(plan!.timeS > 60 && plan!.segments.length);
  // (the course they rode, and the ride of it)
  const { s: rode } = ridden(), course = rode.lat!.map((lat, i) => [rode.lon![i], lat, rode.ele![i]] as [number, number, number]), planned = await r.pace.plan({ coords: course, options }, { in: 'race' }), was = await r.pace.beside(MINE, { coords: course, options, segments: planned!.segments }); assert.ok(Math.abs(was!.actual - 3600) < 60 && was!.activityStart === START, JSON.stringify([was!.actual, was!.activityStart])); assert.equal(was!.splits.length, planned!.segments.length); assert.ok(was!.splits.every((x) => x.replay! > 0) && was!.replayS! > 0); r.asked.length = 0; r.had.clear();
  const goal = await r.pace.goal({ coords, options: { riderKg: 70 }, secs: plan!.timeS }); assert.ok(Math.abs(goal!.ftpWatts - 250) < 5, String(goal!.ftpWatts)); assert.ok((await r.pace.flats({ options }))!.length > 1);
  await assert.rejects(r.pace.beside(MINE, { coords, options, segments: plan!.segments }), (e: CallFailed) => e.code === 'cannot' && /[a-z]\.?$/.test(e.message)); assert.equal(r.asked.length, 1); assert.equal(await r.pace.beside({ ...MINE, id: 'itm_x', recorded: false }, { coords, options, segments: plan!.segments }), null);
  r.had.set('itm_a', { mark: '', bytes: text('spoilt').buffer }); assert.ok((await r.pace.beside(MINE, { coords: course, options, segments: planned!.segments }))!.actual > 3000, 'a copy that’s gone bad is asked for again here too'); assert.equal(r.asked.length, 2);
});

test('what’s kept is the last fifty, and no more than there’s room for', () => {
  const a = (i: number, size = 1, account = 'acc_maya'): About => ({ id: `itm_${i}`, account, mark: '', size, used: i }), many = Array.from({ length: 53 }, (_, i) => a(i));
  assert.deepEqual(overflow(many, 'acc_maya').sort(), ['itm_0', 'itm_1', 'itm_2']); assert.deepEqual(overflow([a(1, 60), a(2, 50), a(3, 30)], 'acc_maya', 50, 100), ['itm_1']); assert.deepEqual(overflow([a(1), a(2, 1, 'acc_tom')], 'acc_maya'), ['itm_2']);
});

test('a picture says nothing of where they live', () => {
  const at = (east: number, north: number): LonLat => [-.1 + east / 70_000, 50.9 + north / 111_195], home = at(0, 0), out = Array.from({ length: 61 }, (_, i) => at(i * 100, 0)), back = Array.from({ length: 61 }, (_, i) => at(6000 - i * 100, 900)), shown = away([...out, ...back, home]);
  assert.ok(shown.flat().length > 90); assert.ok(shown.flat().every((p) => metresBetween(p, home) >= 500)); assert.deepEqual(away(out.slice(0, 15)), [], 'nothing at all of a short one'); assert.equal(away(out, 0)[0]!.length, 61, 'whole, when they’ve said so');
  // (a loop that passes home half way is in two pieces, and isn't joined up across it)
  const twice = away([...out, ...out.slice().reverse(), ...Array.from({ length: 61 }, (_, i) => at(-i * 100, 0))]); assert.equal(twice.length, 2); assert.deepEqual(away([null, [NaN, 50], home]), []);
  // (InFlite's own line has a point only where the road turns, so one straight past home has none near it)
  const thin = away([home, at(6000, 0), at(-6000, 200), home]); assert.equal(thin.length, 2); for (const piece of thin) for (const [i, p] of piece.entries()) { const q = piece[i + 1] ?? p; for (let k = 0; k <= 50; k++) assert.ok(metresBetween([p[0] + (q[0] - p[0]) * k / 50, p[1] + (q[1] - p[1]) * k / 50], home) >= 500); } assert.ok(metresBetween(thin[0]![0]!, home) < 520, 'and what’s further off is all there');
});
test('a route is drawn as large as fits, and a long name in two lines', () => {
  const box = { x: 100, y: 200, w: 400, h: 300 }, [line] = fitted([[[-.1, 50], [.1, 50], [.1, 50.05]]], box); assert.deepEqual(line!.map(([x, y]) => [Math.round(x), Math.round(y)]), [[100, 428], [500, 428], [500, 272]]); assert.deepEqual(fitted([[[1, 1], [1, 1]]], box), []);
  const wide = (s: string) => s.length; assert.deepEqual(wrapped('Over the hill and back', wide, 13), ['Over the hill', 'and back']); assert.deepEqual(wrapped('Over the hill and all the way back again', wide, 13), ['Over the hill', 'and all the…']); assert.deepEqual(wrapped('Over the hill and, by the windmill, home', wide, 20), ['Over the hill and,', 'by the windmill…'], 'not in the middle of a word'); assert.deepEqual(wrapped('Llanfairpwllgwyngyllgogerych', wide, 13), ['Llanfairpwllg', 'wyngyllgoger…'], 'but for one that’s longer than the line'); assert.deepEqual(wrapped('Llanfairpwllgwyngyll', wide, 13), ['Llanfairpwllg', 'wyngyll']); assert.deepEqual(wrapped('  ', wide, 13), []);
});
