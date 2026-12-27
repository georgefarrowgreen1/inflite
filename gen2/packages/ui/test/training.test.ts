// The parts for training and riding, drawn to text: what each says, and what it never draws as something it isn't. And the sums behind
// steps someone writes: where one goes when it's moved, and how long "1:30" is.
import { before, test } from 'node:test'; import assert from 'node:assert/strict'; import { resolve } from 'node:path';
import { build } from 'esbuild'; import type * as Ui from '../src/index.ts'; import type { h as H } from 'preact';
import { ZONES, called, find, dayOf, lengthOf, lengthSaid, minutesSaid, nudge, place, put, spareId, without, zoneOf, type EditPart } from '../src/more/written.ts';

let ui: typeof Ui, h: typeof H, text: (of: unknown) => string;
before(async () => {
  // (Node can't read a .tsx by itself, so they're bundled as a browser would have them, with what draws them to text)
  const made = await build({ stdin: { contents: `export * as ui from './index.ts'; export { h } from 'preact'; export { renderToString as text } from 'preact-render-to-string';`, resolveDir: resolve(import.meta.dirname, '../src'), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', jsxImportSource: 'preact' });
  ({ ui, h, text } = await import(`data:text/javascript;base64,${Buffer.from(made.outputFiles[0]!.contents).toString('base64')}`) as { ui: typeof Ui; h: typeof H; text: (of: unknown) => string });
});
/** What a screen reader has of it, and what's seen, apart. */
const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), count = (html: string, of: RegExp) => [...html.matchAll(of)].length;

/* ---- steps someone writes ---- */
const s = (id: string, more = {}): EditPart => ({ id, kind: 'work', secs: 60, from: 1, ...more }), r = (id: string, ...steps: string[]): EditPart => ({ id, repeat: 3, steps: steps.map((x) => s(x) as never) });
const drawn = (all: EditPart[]) => all.map((p) => 'repeat' in p ? `${p.id}(${p.steps.map((x) => x.id).join('')})` : p.id).join('');

test('a step moved down goes into a repeat, through it and out again, and up is the way back', () => {
  let all: EditPart[] = [s('a'), r('R', 'b', 'c'), s('d')]; const seen: string[] = [];
  for (let i = 0; i < 6; i++) seen.push(drawn(all = nudge(all, 'a', 1))); assert.deepEqual(seen, ['R(abc)d', 'R(bac)d', 'R(bca)d', 'R(bc)ad', 'R(bc)da', 'R(bc)da']);
  for (const want of ['R(bc)ad', 'R(bca)d', 'R(bac)d', 'R(abc)d', 'aR(bc)d', 'aR(bc)d']) assert.equal(drawn(all = nudge(all, 'a', -1)), want);
});
test('a repeat moves past whole things, never into another', () => {
  const all = [s('a'), r('R', 'b'), r('S', 'c')]; assert.equal(drawn(nudge(all, 'R', 1)), 'aS(c)R(b)'); assert.equal(drawn(nudge(all, 'S', -1)), 'aS(c)R(b)'); assert.equal(drawn(place(all, 'S', { in: 'R', at: 0 })), 'aR(b)S(c)');
});
test('a repeat with nothing left in it goes, and what was taken out can be put back where it was', () => {
  const all = [s('a'), r('R', 'b'), s('d')]; assert.equal(drawn(nudge(all, 'b', 1)), 'abd'); assert.equal(drawn(without(all, 'b')), 'ad'); assert.equal(drawn(all), 'aR(b)d', 'and what it was given is as it was');
  const two = [s('a'), r('R', 'b', 'c')], at = find(two, 'b')!; assert.equal(drawn(put(without(two, 'b'), at.part, at.spot)), drawn(two));
  assert.equal(drawn(put([s('a')], s('b'), { in: 'gone', at: 4 })), 'ab', 'at the end, when the repeat it was in has gone');
});
test('a new step never has the name of one that’s there', () => { assert.equal(spareId([s('n1'), r('n2', 'n7')]), 'n8'); assert.equal(spareId([]), 'n1'); });
test('how long is read as someone would write it', () => {
  for (const [said, want] of [['10', { secs: 600 }], ['7.5', { secs: 450 }], ['1:30', { secs: 90 }], ['1:05:00', { secs: 3900 }], ['90 s', { secs: 90 }], ['30 seconds', { secs: 30 }], ['10 min', { secs: 600 }], ['1 h 15', { secs: 4500 }], ['1h15m', { secs: 4500 }], ['2 hours', { secs: 7200 }], ['1 min 30 s', { secs: 90 }], ['400 m', { metres: 400 }], ['400m', { metres: 400 }], ['5 km', { metres: 5000 }], ['1,5 km', { metres: 1500 }], ['1,500 m', { metres: 1500 }], ['0,500 km', { metres: 500 }], ['2 miles', { metres: 3219 }], ['5 m', { secs: 300 }]] as const) assert.deepEqual(lengthOf(said), want, said);
  for (const bad of ['', 'soon', '0', '-4', '1:75', '30 h', '12 potatoes', '5 km 3']) assert.equal(lengthOf(bad), null, bad);
  for (const long of [{ secs: 30 }, { secs: 90 }, { secs: 600 }, { secs: 4500 }, { secs: 3600 }, { secs: 3630 }, { metres: 20 }, { metres: 400 }, { metres: 1500 }, { metres: 5000 }]) assert.deepEqual(lengthOf(lengthSaid(long)), long, lengthSaid(long));
  assert.equal(lengthSaid({}), ''); assert.deepEqual([0, 45, 60, 75].map((n) => minutesSaid(n)), ['nothing', '45 min', '1 h', '1 h 15 min']);
});
test('a day’s time is read as hours and minutes, where a step’s is minutes and seconds', () => {
  for (const [said, want] of [['1:30', 90], ['1:05', 65], ['90', 90], ['1 h 5', 65], ['2 hours', 120], ['Rest', 0], ['none', 0], ['', 0], ['0', 0], ['0:00', 0]] as const) assert.equal(dayOf(said), want, said); for (const bad of ['soon', '5 km', '1:75', '30 h']) assert.equal(dayOf(bad), null, bad);
});
test('a share of threshold is in the zone InFlite 1.0 puts it in', () => {
  assert.deepEqual([0, .54, .55, .74, .75, .9, 1.04, 1.05, 1.2, 1.5, 5].map((x) => zoneOf(x)), [1, 1, 2, 2, 3, 4, 4, 5, 6, 7, 7]); ZONES.forEach((z, i) => assert.equal(zoneOf(z.at), i + 1, z.name));
  assert.equal(called({ id: 'a', kind: 'rest', secs: 300, from: .5 }), 'Easy, 5 min'); assert.equal(called({ id: 'a', kind: 'work', from: 1, name: 'Over' }), 'Over');
});

/* ---- training ---- */
const day = (over = {}) => ({ name: 'Mon', date: '2026-12-21', href: '/d', said: 'Monday 21 December', ...over });
test('a week’s cell says all of it to a screen reader, and shows a time or “Rest”', () => {
  const html = text(h(ui.WeekStrip, { days: [day({ planned: 65, done: 75, said: 'Monday, easy spin, 1 h 15 min, done' }), day({ date: '2026-12-22', planned: 65, said: 'Tuesday, not done' }), day({ date: '2026-12-23', planned: 45, said: 'Wednesday, today' }), day({ date: '2026-12-24', said: 'Thursday, rest' })], today: '2026-12-23' }));
  assert.equal(count(html, /<a /g), 4); assert.match(html, /<a [^>]*><span class="i-sr">Monday, easy spin, 1 h 15 min, done<\/span><b aria-hidden="true">/, 'it’s said once, and what’s drawn isn’t read as well'); assert.equal(count(html, /aria-current="date"/g), 1);
  assert.deepEqual([...html.matchAll(/data-is="(\w+)"/g)].map((m) => m[1]), ['done', 'missed', 'ahead', 'rest']); assert.match(words(html), /1 h 15.*1 h 5.*45 min.*Rest/);
});
test('a week that’s been has nothing ahead in it, and one that hasn’t come has missed nothing', () => {
  const of = (today: string) => [...text(h(ui.WeekStrip, { days: [day({ planned: 65 }), day({ date: '2026-12-22', planned: 65, mark: true })], today })).matchAll(/data-is="(\w+)"|aria-current|data-mark/g)].map((m) => m[1] ?? m[0]);
  assert.deepEqual(of('2026-12-30'), ['missed', 'data-mark', 'missed']); assert.deepEqual(of('2026-12-14'), ['ahead', 'data-mark', 'ahead']);
});
test('what’s ahead in a month isn’t drawn as if it had happened, and each week has its total and phase', () => {
  const cell = (n: number, over = {}) => ({ date: `2026-12-${n}`, number: n, href: `/${n}`, said: `December ${n}`, ...over }), weeks = [{ days: [cell(1, { load: 80, glyph: 'fitness' as const }), cell(2, { load: 40, ahead: true }), cell(3)], total: '5 h', phase: 'Build' }];
  const html = text(h(ui.MonthLoad, { label: 'December', heads: ['Monday', 'Tuesday', 'Wednesday'], weeks })); assert.match(html, /<caption[^>]*>December</); assert.equal(count(html, /data-ahead/g), 1); assert.match(html, /--v:\s*100%/); assert.match(html, /--v:\s*50%/); assert.equal(count(html, /i-train-load"/g), 2, 'and none where there’s nothing'); assert.match(words(html), /Build.*5 h/);
});
test('every day in one picture is one control that says each', () => {
  const html = text(h(ui.HeatDays, { label: 'Every day for two weeks', weeks: [[{ level: 0, said: 'Monday, rest' }, { level: 4, said: 'Tuesday, load 80' }], [{ level: 7, said: 'Monday, load 200' }]] })); assert.equal(count(html, /type="range"/g), 1); assert.match(html, /aria-valuetext="Monday, load 200"/, 'it opens on the last'); assert.match(html, /max="2"/); assert.equal(text(h(ui.HeatDays, { label: 'None', weeks: [] })), '');
});
test('minutes for a week are seven real sliders, and none goes past the most there may be', () => {
  const html = text(h(ui.DayBars, { label: 'When can you train?', days: ['Mon', 'Tue'].map((name, i) => ({ name, minutes: i ? 999 : 75 })), step: 15, most: 360, onChange() {} })); assert.equal(count(html, /type="range"/g), 2); assert.match(html, /aria-valuetext="1 h 15 min"/); assert.match(html, /aria-valuetext="6 h"/); assert.match(html, /--v:\s*100%/); assert.match(html, /15 min less/);
});
test('a repeat is said once, with what’s in it under it', () => {
  const html = text(h(ui.StepList, { steps: [{ said: 'Warm up', detail: '10 min' }, { said: '10 min hard, 5 min easy', times: 3, steps: [{ said: '10 min', detail: 'Zone 4', level: 4, end: '238 W' }, { said: '5 min', detail: 'Zone 1', level: 1 }] }] })); assert.equal(count(html, /<ol/g), 2); assert.equal(count(html, /<li/g), 4); assert.match(words(html), /3 times.*238 W/); assert.equal(count(html, /data-level="4"/g), 1);
});
test('written steps: each says what it is, how hard by name, and what’s wrong with it beside it', () => {
  const html = text(h(ui.StepEditor, { steps: [s('a', { secs: 600, from: .95, to: 1.05 }), s('b', { secs: undefined }), r('R', 'c')], onChange() {}, wrong: { b: 'Give this step a length.' } })), row = (id: string) => html.slice(html.indexOf(`data-id="${id}"`), html.indexOf(`data-id="${id === 'a' ? 'b' : 'R'}"`)); assert.match(words(row('a')), /Hard, 10 min.*Zone 4 to zone 5, 95% to 105%/, 'one that goes through zones isn’t said to be in the middle one'); assert.match(words(text(h(ui.StepEditor, { steps: [s('a', { from: .92, to: .98 })], onChange() {} }))), /Zone 4, Threshold, 92% to 98%/); assert.match(words(row('b')), /Give this step a length\./); assert.doesNotMatch(words(row('a')), /Give this/); assert.match(html, /aria-label="Move Hard, 10 min"/); assert.match(html, /Times to repeat/);
  assert.match(words(text(h(ui.StepEditor, { steps: [], onChange() {} }))), /No steps yet.*Add a step/);
});
test('how it felt is ten choices with one that Tab lands on, and its word', () => {
  const none = text(h(ui.Scale, { label: 'How did it feel?', value: null, onChange() {}, ends: ['Easy', 'Everything'] })), seven = text(h(ui.Scale, { label: 'How did it feel?', value: 7, onChange() {}, ends: ['Easy', 'Everything'] })); for (const html of [none, seven]) { assert.equal(count(html, /role="radio"/g), 10); assert.equal(count(html, /tabindex="0"/gi), 1); } assert.equal(count(none, /aria-checked="true"/g), 0); assert.match(seven, /aria-label="7, Hard"[^>]*aria-checked="true"|aria-checked="true"[^>]*aria-label="7, Hard"/);
});

/* ---- riding ---- */
const read = { value: '238', unit: 'watts', said: '238 watts' };
test('a reading is said in words, and its figures aren’t read out as well', () => {
  const html = text(h(ui.Reading, { value: '–', unit: 'heart rate', said: 'No heart rate', size: 'cell' })); assert.match(html, /data-none/, 'nor drawn as strongly as a number'); assert.doesNotMatch(text(h(ui.Reading, { ...read, size: 'cell' })), /data-none/); assert.equal(words(html.replace(/<(\w+)[^>]*aria-hidden="true"[^>]*>.*?<\/\1>/g, '')), 'No heart rate'); assert.doesNotMatch(html, /aria-live|role="status"/, 'nothing says itself');
});
test('the ride’s screen: with a step, without, quiet when nothing’s come, and dark', () => {
  const all = { label: 'Recording', top: 'TOP', main: read, cells: [{ value: '88', unit: 'cadence', said: 'Cadence 88' }], foot: 'FOOT', side: 'MAP' }, html = text(h(ui.RideScreen, { ...all, step: { said: 'Hold 230 to 245 W', detail: 'Step 4 of 7', left: '6:12 left', next: 'Then 5 minutes easy', shape: 'SHAPE' } })); assert.match(words(html), /Recording.*TOP.*Step 4 of 7.*Hold 230.*238 watts.*SHAPE.*6:12 left.*Then 5 minutes easy.*Cadence 88.*MAP.*FOOT/); assert.equal(count(html, /<h1/g), 1);
  assert.match(text(h(ui.RideScreen, { ...all, late: true })), /data-late/); const dim = text(h(ui.RideScreen, { ...all, dim: true, onWake() {} })); assert.match(words(dim), /238 watts.*Cadence 88/); assert.doesNotMatch(words(dim), /TOP|MAP|FOOT/); assert.match(dim, /aria-label="Show everything again"/);
  assert.match(words(text(h(ui.RideScreen, { ...all, cells: [all.cells, all.cells] }))), /Page 1 of 2/);
});
test('standings have one of you, and say your place only when it changes', () => {
  const rows = [{ id: 'a', place: 1, name: 'Ada', gap: 'Leader', colour: 'blue' as const }, { id: 'm', place: 2, name: 'Maya', gap: '+0:04' }, { id: 't', place: null, name: 'Tom', gap: '–', note: 'Sensor not seen' }], html = text(h(ui.Standings, { rows, you: 'm' })); assert.equal(count(html, /<li/g), 3); assert.equal(count(html, /data-on/g), 1); assert.match(words(html), /Sensor not seen/); assert.match(html, /role="status"[^>]*><\/p>/);
  assert.equal(ui.placed(1), '1st'); assert.deepEqual([2, 3, 4, 11, 12, 13, 21, 102, 111].map(ui.placed), ['2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '102nd', '111th']);
});
test('the climb ahead is one picture in words, and a flat road or none doesn’t break it', () => {
  const html = text(h(ui.ClimbAhead, { points: [{ at: 0, height: 10 }, { at: 500, height: 40, level: 4 }, { at: 1000, height: 60 }], length: '1 km', climb: '50 m up', said: 'A climb of 1 km, 50 m up, starting now' })); assert.match(html, /role="img" aria-label="A climb of 1 km/); assert.match(words(html), /50 m up.*1 km/); assert.doesNotMatch(html, /NaN|Infinity/);
  const line = (of: { at: number; height: number }[]) => { const ys = [...text(h(ui.ClimbAhead, { points: of, length: '', climb: '', said: '' })).match(/data-part="line" d="([^"]+)"/)![1]!.matchAll(/ ([\d.]+)/g)].map((m) => Number(m[1])); return Math.max(...ys) - Math.min(...ys); };
  assert.ok(line([{ at: 0, height: 0 }, { at: 1000, height: 63 }]) > 83, 'a real climb fills its picture'); assert.ok(line([{ at: 0, height: 0 }, { at: 1000, height: 5 }]) < 10, 'and a road that’s nearly flat looks it');
  const flat = { length: '1 km', climb: 'Flat', said: 'Flat for 1 km' }; assert.doesNotMatch(text(h(ui.ClimbAhead, { points: [{ at: 0, height: 5 }, { at: 9, height: 5 }], ...flat })), /NaN|Infinity/); assert.match(words(text(h(ui.ClimbAhead, { points: [], ...flat }))), /Flat/);
});
test('a door always has its words, and a picture that says nothing', () => { const html = text(h(ui.Door, { src: '/coast.webp', title: 'Ready to ride', detail: 'Coastlands', actions: 'GO' })); assert.match(html, /<img[^>]* alt(=""|[ \/>])/); assert.match(html, /<h2[^>]*>Ready to ride/); assert.doesNotMatch(text(h(ui.Door, { title: 'Ready to ride', detail: 'x', actions: 'GO' })), /<img/); });
test('a route small enough for a row is only a picture: the row says it', () => { const at = { d: 'M0 0L9 9', w: 600, h: 300, from: [0, 0] as [number, number], to: [9, 9] as [number, number] }; const mark = text(h(ui.RouteLine, { ...at, size: 'mark' })); assert.match(mark, /aria-hidden="true"/); assert.doesNotMatch(mark, /<circle|role="img"/); assert.match(text(h(ui.RouteLine, { ...at, label: 'A loop' })), /role="img" aria-label="A loop"/); });
