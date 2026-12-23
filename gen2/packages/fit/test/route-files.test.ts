// Routes in and out of files: what we write we read the same, what others write is read, and what's broken or made to do harm is refused in words.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { readFileSync } from 'node:fs';
import { NotARoute } from '../src/route/check.ts'; import { fileOf, routesIn, type Read } from '../src/route/files.ts'; import { writeGpx } from '../src/route/gpx.ts'; import { writeTcx } from '../src/route/tcx.ts'; import { apart, lengthOf, type Line } from '../src/route/line.ts'; import { routeOf, wayOf, type RouteWay } from '../src/route/route.ts'; import { climbs } from '../src/route/climb.ts';

const loop = JSON.parse(readFileSync(new URL('./loop.json', import.meta.url), 'utf8')) as { metres: number; ascent: number; coords: [number, number, number][] };
const WAY: RouteWay = wayOf(routeOf({ title: 'Maya & Tom’s <loop>', line: loop.coords.map(([lon, lat]) => [lat, lon]), heights: loop.coords.map((c) => c[2]), by: 'road', made: 'planned', through: [{ lat: 51.450117, lon: -.296178, label: 'Home "ish"', at: 0 }],
  turns: [[0, 'roundabout'], [2000, 'left'], [2100, 'right'], [4000, 'slight-left'], [6000, 'slight-right'], [8000, 'sharp-left'], [10_000, 'sharp-right'], [12_000, 'back']], stops: [{ lat: 51.4, lon: -.28, kind: 'cafe', label: 'The Old Mill Café and Bakery', at: 5000 }, { lat: 51.36, lon: -.33, kind: 'water', at: 14_000 }, { lat: 51.44, lon: -.34, kind: 'toilet', at: 28_000 }] }))!;
/** The stops where the line is, or a GPX, which only says where, couldn't say when. */
const ON: RouteWay = { ...WAY, stops: WAY.stops!.map((s, i) => { const [lat, lon] = WAY.line[[300, 600, 1100][i]!]!; return { ...s, lat, lon, at: Math.round(lengthOf(WAY.line.slice(0, [300, 600, 1100][i]! + 1))) }; }) };
const one = (r: Read[]) => { assert.equal(r.length, 1); return r[0]!; }, read = (s: string, name = 'x.gpx') => routesIn(name, new TextEncoder().encode(s)), text = (b: Uint8Array) => new TextDecoder().decode(b), same = (a: Line, b: Line, within = 1.2) => { assert.equal(a.length, b.length); for (const [i, p] of a.entries()) assert.ok(apart(p, b[i]!) <= within, `${i}`); };
const why = (f: () => unknown) => { try { f(); } catch (e) { assert.ok(e instanceof NotARoute, String(e)); return e.message; } return assert.fail('it was let through'); };
const gpx = (body: string, head = '') => `<?xml version="1.0"?>${head}<gpx version="1.1">${body}</gpx>`, pts = (n = 5, more = '', step = .001) => Array.from({ length: n }, (_, i) => `<trkpt lat="${(51 + i * step).toFixed(5)}" lon="-1">${more}</trkpt>`).join('');

test('each kind of file, out and in again', () => {
  for (const kind of ['fit', 'gpx', 'tcx'] as const) {
    const f = fileOf(ON, kind), r = one(routesIn('whatever.bin', f.bytes)); assert.match(f.name, new RegExp(`^Maya.*\\.${kind}$`)); assert.ok(!/[<>/\\]/.test(f.name)); assert.match(f.type, /^application\//);
    assert.equal(r.title, ON.title, kind); assert.equal(r.ridden, false); same(r.line, ON.line); assert.ok(Math.abs(r.distance - ON.distance) < 12); assert.ok(Math.abs(r.climb! - ON.climb!) <= 6, `${r.climb}`); assert.ok(r.heights!.every((h, i) => Math.abs(h - (loop.coords[i]![2])) < 8));
    assert.deepEqual(r.stops!.map((s) => [s.kind, kind === 'fit' ? undefined : s.label]), [['cafe', kind === 'fit' ? undefined : 'The Old Mill Café and Bakery'], ['water', undefined], [kind === 'gpx' ? 'toilet' : 'toilet', undefined]], kind); for (const [i, s] of r.stops!.entries()) { assert.ok(Math.abs(s.at - ON.stops![i]!.at) < 40, `${kind} ${s.at} ${ON.stops![i]!.at}`); assert.ok(apart([s.lat, s.lon], [ON.stops![i]!.lat, ON.stops![i]!.lon]) < 40); }
    // GPX has no way to say a turn, and climbs come from the heights: neither is a stop
    assert.deepEqual(r.turns?.map((t) => t[1]), kind === 'gpx' ? undefined : ON.turns!.map((t) => t[1]), kind); for (const [i, t] of (r.turns ?? []).entries()) assert.ok(Math.abs(t[0] - ON.turns![i]![0]) < 45, `${kind} ${t} ${ON.turns![i]}`);
    // and what was read can be kept
    const kept = wayOf(routeOf({ ...r, made: 'file' }))!; assert.equal(kept.line.length, ON.line.length);
  }
});
test('a file’s the same each time it’s made', () => { for (const kind of ['fit', 'gpx', 'tcx'] as const) assert.deepEqual(fileOf(WAY, kind).bytes, fileOf(structuredClone(WAY), kind).bytes); assert.notDeepEqual(fileOf(WAY, 'fit').bytes, fileOf({ ...WAY, title: 'Other' }, 'fit').bytes); });
test('a route with nothing but a line says nothing it doesn’t know', () => {
  const bare: RouteWay = { title: 'Bare', line: WAY.line.slice(0, 200), heights: null, climb: null, distance: Math.round(lengthOf(WAY.line.slice(0, 200))) }; assert.ok(!writeGpx(bare).includes('<ele>') && !writeTcx(bare).includes('AltitudeMeters'));
  for (const kind of ['fit', 'gpx', 'tcx'] as const) { const r = one(routesIn('', fileOf(bare, kind).bytes)); assert.deepEqual([r.heights, r.climb, r.turns, r.stops], [null, null, undefined, undefined], kind); }
});
test('GPX exports every point and height, escapes names, and invents no times', () => {
  const s = writeGpx(WAY); assert.match(s, /<gpx version="1\.1" creator="InFlite"/); assert.equal(s.match(/<trkpt /g)!.length, WAY.line.length); assert.equal(s.match(/<ele>/g)!.length, WAY.line.length); assert.match(s, /Maya &amp; Tom’s &lt;loop&gt;/); assert.match(s, /<name>Home &quot;ish&quot;<\/name><type>place<\/type>/); assert.ok(!s.includes('<time>')); assert.match(s, /OpenStreetMap contributors/); assert.match(writeGpx({ ...WAY, made: 'file' }), /haven’t been checked/); assert.ok(!writeGpx({ ...WAY, title: 'a\u0000\u0008b' }).includes('\u0000'));
});
test('TCX keeps to the sizes its own rules give', () => {
  const s = writeTcx({ ...WAY, title: 'A very long name indeed for a course é' }), all = (re: RegExp) => [...s.matchAll(re)].map((m) => m[1]!); assert.equal(all(/<Course><Name>([^<]*)/g)[0]!.length <= 15, true); for (const n of all(/<CoursePoint><Name>([^<]*)/g)) assert.ok([...n].length <= 10 && n, n); assert.ok(all(/<CoursePoint><Name>([^<]*)/g).includes('Sharp R')); assert.ok(all(/<PointType>([^<]*)/g).every((t) => ['Generic', 'Summit', 'Water', 'Food', 'Left', 'Right'].includes(t)));
  const times = all(/<Trackpoint><Time>([^<]*)/g).map(Date.parse); assert.ok(times.every((t, i) => !i || t > times[i - 1]!)); const set = new Set(times); assert.ok(all(/<\/Name><Time>([^<]*)/g).every((t) => set.has(Date.parse(t))), 'each at a moment the line has'); assert.equal(one(read(s)).title, 'A very long name indeed for a course é');
});

test('a GPX of several is several, and one that isn’t a route doesn’t spoil the rest', () => {
  const r = read(gpx(`<trk><name>One</name><trkseg>${pts()}</trkseg></trk><trk><name>Dot</name><trkseg>${pts(1)}</trkseg></trk><rte><name>Two</name>${pts(9).replaceAll('trkpt', 'rtept')}</rte>`)); assert.deepEqual(r.map((x) => [x.title, x.line.length]), [['One', 5], ['Two', 9]]);
});
test('a GPX as others write them', () => {
  assert.equal(one(read(gpx(`<trk><trkseg>${pts(3)}</trkseg><trkseg>${pts(6).replace(/^(<trkpt.*?<\/trkpt>){3}/, '')}</trkseg></trk>`))).line.length, 6, 'a stop on the way is one line still');
  const g = `<?xml version="1.0" encoding="utf-8" standalone="yes"?>\r\n<!-- <trkpt lat="1" lon="1"/> -->\n<gpx:gpx xmlns:gpx="x"><gpx:metadata><gpx:name><![CDATA[Up & over]]></gpx:name></gpx:metadata><gpx:trk><gpx:trkseg><gpx:trkpt lon='-1,5' lat='51,5'><gpx:ele>12,5</gpx:ele><gpx:extensions><x:hr>140</x:hr></gpx:extensions></gpx:trkpt><gpx:trkpt lat="51.51" lon="-1.5" note="a > b"><gpx:ele>30</gpx:ele></gpx:trkpt></gpx:trkseg></gpx:trk></gpx:gpx>`;
  const r = one(read(g)); assert.deepEqual([r.title, r.line, r.heights], ['Up & over', [[51.5, -1.5], [51.51, -1.5]], [12.5, 30]]);
  assert.equal(one(read(gpx(`<trk><trkseg>${pts()}</trkseg></trk>`), 'Sunday_long-ride.gpx')).title, 'Sunday long ride'); assert.equal(one(read(gpx(`<trk><trkseg>${pts()}</trkseg></trk>`), '')).title, 'Route'); assert.equal(one(read(gpx(`<trk><name> </name><trkseg>${pts()}</trkseg></trk>`), 'a.gpx')).title, 'a');
  assert.equal(one(read(gpx(`<trk><name>Tom &#38; Ada&#x2019;s&#0;</name><trkseg>${pts()}</trkseg></trk>`))).title, 'Tom & Ada’s'); assert.equal(one(read(gpx(`<trk><trkseg>${pts(5, '<time>2026-07-01T08:00:00Z</time>')}</trkseg></trk>`))).ridden, true);
  assert.equal(one(read(gpx(`<trk><trkseg><trkpt lat="0" lon="0"/>${pts()}</trkseg></trk>`))).line.length, 5, 'a point before the first fix');
  const wide = gpx(`<trk><name>Café</name><trkseg>${pts()}</trkseg></trk>`), utf16 = new Uint8Array([0xff, 0xfe, ...new Uint8Array(Uint16Array.from(wide, (c) => c.charCodeAt(0)).buffer)]); assert.equal(one(routesIn('x', utf16)).title, 'Café'); const latin = Uint8Array.from(wide.replace('version="1.0"', 'version="1.0" encoding="ISO-8859-1"'), (c) => c.charCodeAt(0)); assert.equal(one(routesIn('x', latin)).title, 'Café'); assert.equal(one(read(`\ufeff${wide}`)).title, 'Café');
});
test('places on the way in a GPX are stops, and ones miles off it aren’t', () => {
  const r = one(read(gpx(`<wpt lat="51.02" lon="-1.0005"><name>The Swan</name><type>pub</type></wpt><wpt lat="51.03" lon="-1"><name>Water</name></wpt><wpt lat="52" lon="-1"><name>Far</name></wpt><wpt lat="51.01" lon="-1"/><wpt lat="51.04" lon="-1"><name>Turn left</name></wpt><trk><trkseg>${pts(60)}</trkseg></trk>`))); assert.deepEqual(r.stops!.map((s) => [s.kind, s.label, Math.round(s.at / 10)]), [['pub', 'The Swan', 222], ['water', undefined, 334]]); assert.deepEqual(r.turns!.map((t) => t[1]), ['left']);
});
test('on a line that had to be thinned, a stop is still where it was on the way', () => {
  // seven hours of fixes that wander a little: the line's shorter once it's thinned, and the route is as long as it was
  let seed = 5, e = 0; const line = Array.from({ length: 40_000 }, (_, i) => [(51 + i * 4.5e-5).toFixed(6), (-1 + (e = e * .9 + ((seed = seed * 16807 % 2147483647) / 2147483647 - .5) * 4) / 70_000).toFixed(6)]), when = (i: number) => new Date(Date.parse('2026-07-01T06:00:00Z') + i * 1000).toISOString();
  const g = gpx(`<wpt lat="${line[36_000]![0]}" lon="-1"><name>The Mill</name></wpt><trk><trkseg>${line.map(([a, b]) => `<trkpt lat="${a}" lon="${b}"/>`).join('')}</trkseg></trk>`), some = line.filter((_, i) => i % 2 === 0).map(([a, b], i) => `<Trackpoint><Time>${when(i)}</Time><Position><LatitudeDegrees>${a}</LatitudeDegrees><LongitudeDegrees>${b}</LongitudeDegrees></Position></Trackpoint>`);
  const t = `<TrainingCenterDatabase><Courses><Course><Track>${some.join('')}</Track><CoursePoint><Name>Left</Name><Time>${when(18_000)}</Time><Position><LatitudeDegrees>${line[36_000]![0]}</LatitudeDegrees><LongitudeDegrees>-1</LongitudeDegrees></Position><PointType>Left</PointType></CoursePoint></Course></Courses></TrainingCenterDatabase>`;
  const r = one(read(g)); assert.ok(r.line.length < 12_000); assert.ok(Math.abs(r.stops![0]!.at / r.distance - .9) < .002, `${r.stops![0]!.at} of ${r.distance}`); const c = one(read(t)); assert.ok(Math.abs(c.turns![0]![0] / c.distance - .9) < .002, `${c.turns![0]![0]} of ${c.distance}`);
});
test('a place to stop is one whatever it’s called', () => {
  const way: RouteWay = { ...ON, turns: undefined, stops: [{ ...ON.stops![0]!, kind: 'pub', label: 'Summit' }, { ...ON.stops![1]!, label: 'Left' }] }; for (const kind of ['fit', 'gpx', 'tcx'] as const) { const r = one(routesIn('', fileOf(way, kind).bytes)); assert.deepEqual([r.turns, r.stops!.map((s) => s.label)], [undefined, ['Summit', 'Left']], kind); }
});
test('a TCX from another program, and one of a ride that was ridden', () => {
  const tp = (i: number, t = true) => `<Trackpoint>${t ? `<Time>2026-01-01T10:0${i}:00Z</Time>` : ''}<Position><LatitudeDegrees>${51 + i / 100}</LatitudeDegrees><LongitudeDegrees>-1</LongitudeDegrees></Position><AltitudeMeters>${i * 10}</AltitudeMeters></Trackpoint>`, file = (s: string) => `<TrainingCenterDatabase xmlns="x">${s}</TrainingCenterDatabase>`, track = `<Track>${[0, 1, 2, 3].map((i) => tp(i)).join('')}</Track>`;
  const r = one(read(file(`<Courses><Course><Name>Hill</Name><Lap><DistanceMeters>9</DistanceMeters><BeginPosition><LatitudeDegrees>1</LatitudeDegrees><LongitudeDegrees>1</LongitudeDegrees></BeginPosition></Lap>${track}<CoursePoint><Name>L</Name><Time>2026-01-01T10:01:00Z</Time><Position><LatitudeDegrees>51.01</LatitudeDegrees><LongitudeDegrees>-1</LongitudeDegrees></Position><PointType>Left</PointType></CoursePoint><CoursePoint><Name>Tap</Name><Time>2026-01-01T10:02:00Z</Time><Position><LatitudeDegrees>51.02</LatitudeDegrees><LongitudeDegrees>-1</LongitudeDegrees></Position><PointType>Water</PointType></CoursePoint></Course></Courses>`)));
  assert.deepEqual([r.title, r.line.length, r.ridden, r.climb], ['Hill', 4, false, 30]); assert.deepEqual(r.turns, [[1112, 'left']]); assert.deepEqual(r.stops!.map((s) => [s.kind, s.label, s.at]), [['water', 'Tap', 2224]]);
  const a = one(read(file(`<Activities><Activity Sport="Biking"><Id>2026</Id><Lap StartTime="x">${track}</Lap></Activity></Activities>`), 'Morning.tcx')); assert.deepEqual([a.title, a.ridden, a.line.length], ['Morning', true, 4]);
});

test('what can’t be read is refused, and says what to do', () => {
  const CANT = 'InFlite can’t read that file. Try GPX, FIT or TCX.'; for (const s of ['', 'hello', '<html><body>gpx</body></html>', '%PDF-1.7']) assert.equal(why(() => read(s)), CANT); assert.equal(why(() => routesIn('x.gpx', new Uint8Array([0, 1, 2]))), CANT);
  assert.equal(why(() => read(gpx(`<trk><trkseg>${pts()}`).replace('</gpx>', ''))), 'This is damaged, or part of it is missing.'); assert.equal(why(() => read('<gpx><trk></gpx></trk>')), 'This is damaged, or part of it is missing.'); assert.equal(why(() => read('<gpx><trkpt lat="1')), 'This is damaged, or part of it is missing.');
  assert.equal(why(() => read(gpx(''))), 'There’s no line to follow in this.'); assert.equal(why(() => read(gpx('<wpt lat="1" lon="1"/>'))), 'There’s no line to follow in this.'); assert.match(why(() => read(gpx(`<trk><trkseg>${pts(3)}<trkpt lat="52" lon="-1"/></trkseg></trk>`))), /^There’s a gap of 111 km/); assert.match(why(() => read(gpx('<trk><trkseg><trkpt lat="north" lon="1"/></trkseg></trk>'))), /isn’t anywhere on the map/); assert.match(why(() => read(gpx('<trk><trkseg><trkpt lat="99" lon="1"/><trkpt lat="99.001" lon="1"/></trkseg></trk>'))), /isn’t anywhere on the map/);
  assert.match(why(() => routesIn('x.gpx', new Uint8Array(5 * 1024 * 1024 + 1))), /over 5 MB/);
  // tags where no program puts them: a track in a track, and one with the file inside it
  assert.equal(one(read(gpx(`<trk><trk></trk><name>x</name></trk><trk><trkseg>${pts()}</trkseg></trk>`))).line.length, 5); assert.equal(why(() => read('<trk><name>x</name><gpx ></gpx></trk>')), CANT);
});
test('a file that would grow by itself is refused before it does', () => {
  const lol = '<!DOCTYPE gpx [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;">]>'; for (const head of [lol, '<!DOCTYPE gpx SYSTEM "https://bad.example/x.dtd">', '<!ENTITY a "b">']) assert.match(why(() => read(gpx(`<trk><name>&b;</name><trkseg>${pts()}</trkseg></trk>`, head))), /Save it as GPX, FIT or TCX/);
  assert.equal(one(read(gpx(`<trk><name>&b; &constructor;</name><trkseg>${pts()}</trkseg></trk>`))).title, '&b; &constructor;', 'and one nobody said is only words');
});
test('files made to be slow aren’t', () => {
  const slow = { nested: `<gpx>${'<a>'.repeat(1_000_000)}`, shut: `<gpx>${'<a>'.repeat(600_000)}${'</a>'.repeat(600_000)}</gpx>`, open: `<gpx>${'<'.repeat(4_000_000)}`, comments: `<gpx>${'<!--'.repeat(1_000_000)}`, attrs: `<gpx><trk><trkseg><trkpt ${'a = '.repeat(1_000_000)}/></trkseg></trk></gpx>`, spaces: `<gpx><trk><trkseg><trkpt ${' '.repeat(4_000_000)}/></trkseg></trk></gpx>`, amps: `<gpx><name>${'&'.repeat(4_000_000)}</name></gpx>`, words: `<gpx><name>${'a<b/>'.repeat(800_000)}</name></gpx>`, before: `${' '.repeat(4_900_000)}<gpx>`, places: `<gpx><trk><trkseg>${pts(12_000, '', .00005)}</trkseg></trk>${'<wpt lat="51.3" lon="-1"><name>x</name></wpt>'.repeat(80_000)}</gpx>`,
    several: gpx('<wpt lat="51.1" lon="-1"><name>x</name></wpt>'.repeat(2000) + Array.from({ length: 80 }, () => `<rte>${pts(1500, '', .0001).replaceAll('trkpt', 'rtept')}</rte>`).join('')) };
  for (const [what, s] of Object.entries(slow)) { const t = process.cpuUsage(); try { read(s); } catch (e) { assert.ok(e instanceof NotARoute, `${what}: ${e}`); } const took = process.cpuUsage(t).user / 1000; assert.ok(took < 6000, `${what}: ${took}`); }
});
test('a file of hundreds of routes is refused, and says to split it', () => {
  const two = (n: number) => `<rte><name>${n}</name><rtept lat="1" lon="1"/><rtept lat="1.002" lon="1"/></rte>`, many = (n: number) => gpx(Array.from({ length: n }, (_, i) => two(i)).join('')); assert.equal(read(many(100)).length, 100); assert.equal(why(() => read(many(101))), 'There are more than 100 routes in this. Split it first, then bring in the one you want.');
  assert.match(why(() => read(`<TrainingCenterDatabase>${'<Course><Trackpoint><Position><LatitudeDegrees>1</LatitudeDegrees><LongitudeDegrees>1</LongitudeDegrees></Position></Trackpoint></Course>'.repeat(101)}</TrainingCenterDatabase>`)), /more than 100 routes/); assert.equal(one(read(gpx(`${'<trk/>'.repeat(500)}<trk><trkseg>${pts()}</trkseg></trk>`))).line.length, 5, 'those with nothing in them don’t count');
});
test('a stranger’s file is read in a Worker’s room, or refused there', () => {
  const G = (s: string) => `<gpx>${s}</gpx>`, pt = '<trkpt lat="1" lon="1"/>', files: { [what: string]: string } = { nested: `<gpx>${'<a>'.repeat(1_600_000)}`, empty: G('<trk/>'.repeat(800_000)), points: G(`<trk><trkseg>${pt.repeat(200_000)}</trkseg></trk>`), dots: G(`<rte>${pt.replaceAll('trkpt', 'rtept')}</rte>`.repeat(130_000)), notes: G('<wpt lat="1" lon="1"/>'.repeat(200_000)), courses: `<TrainingCenterDatabase>${'<Course/>'.repeat(500_000)}</TrainingCenterDatabase>` };
  const run = `import { routesIn } from ${JSON.stringify(new URL('../src/route/files.ts', import.meta.url).href)}; const c = []; for await (const x of process.stdin) c.push(x); const b = new Uint8Array(Buffer.concat(c.splice(0))); try { routesIn('x', b); console.log('read'); } catch (e) { console.log(e.name); }`;
  for (const [what, s] of Object.entries(files)) assert.equal(execFileSync(process.execPath, ['--max-old-space-size=100', '--input-type=module', '-e', run], { input: s, encoding: 'utf8', timeout: 120e3 }).trim(), 'NotARoute', what);
});
test('a FIT of nothing is refused before anything’s made of it', () => {
  const head = [0x40, 0, 0, 0, 0, 1, 0, 1, 0, 0, 6], of = (shape: number[], n: number) => { const body = Buffer.concat([Buffer.from([...head, ...shape]), Buffer.alloc(n, 1)]), h = Buffer.alloc(14); h[0] = 14; h.writeUInt32LE(body.length, 4); h.write('.FIT', 8, 'latin1'); return new Uint8Array(Buffer.concat([h, body, Buffer.alloc(2)])); };
  for (const num of [20, 31, 32]) assert.match(why(() => routesIn('x.fit', of([0x41, 0, 0, num, 0, 0], 4.9e6))), /too long to read/, `${num}`); assert.equal(why(() => routesIn('x.fit', of([0x41, 0, 0, 200, 0, 255, ...Array.from({ length: 255 }, () => [1, 0, 0]).flat()], 4.9e6))), 'This is damaged, or part of it is missing.');
});
test('climbs are said in a file, and come back as heights and not as stops', () => { const [c] = climbs(WAY.heights!, WAY.distance), s = text(fileOf(WAY, 'tcx').bytes); assert.ok(c); assert.match(s, new RegExp(`<Notes>${((c.to - c.from) / 1000).toFixed(1)} km at ${Math.round(c.grade)}%</Notes>`)); assert.match(s, /<PointType>Summit<\/PointType>/); });
