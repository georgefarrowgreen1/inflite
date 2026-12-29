// What Today has on it for the app to draw (../src/native/today-paper.ts): what the web's page says, in its order, and what each press does. Everyone and everything in it is made up.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Moment } from '../src/parts/kinds.ts'; import type { Hour } from '../src/parts/sky.ts'; import { addDays, instantOn } from '../src/parts/words.ts';
import { todayPaper, type Asked, type Press, type Shown } from '../src/native/today-paper.ts'; import type { Part, Row } from '../src/native/paper.ts';
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'iPhone' }, configurable: true });
const ZONE = 'Europe/London', D = '2026-10-15', at = (t: string, d = D) => instantOn(ZONE, d, t);
const m = (id: string, o: Partial<Moment> = {}): Moment => ({ id, item: id, type: 'event', slot: 'timed', title: id, source: 'inflite', space: 'me', actions: [], past: false, ...o }) as Moment;
const task = (id: string, o: Partial<Moment> = {}) => m(id, { type: 'task', slot: 'to-do', actions: [{ kind: 'done', label: 'Done', route: 'items.change', params: { id }, body: { version: 1, data: { done: 'x' } } }], ...o });
const hours: Hour[] = Array.from({ length: 24 }, (_, i) => ({ time: `${String(i).padStart(2, '0')}:00`, at: at(`${String(i).padStart(2, '0')}:00`), temp: 11.4, rain: i >= 17, mm: i >= 17 ? 1.2 : 0, chance: i >= 17 ? 80 : 5, wind: 12, sky: i >= 17 ? 'rain' : 'part', label: i >= 17 ? 'Rain' : 'Partly cloudy' }));
const day = (moments: Moment[], date = D): Shown => ({ date, zone: ZONE, moments, weather: date === D ? { place: 'Home', hours, say: 'Dry until 17:00, then rain. High 12°.', day: { sky: 'rain', high: 12, low: 6, sunrise: at('07:24'), sunset: at('18:03') } } : null });
const paper = (moments: Moment[], time = '10:10', o: Partial<Asked> = {}) => todayPaper({ days: [day(moments), day([m('Swim', { at: at('07:30', addDays(D, 1)) })], addDays(D, 1)), day([], addDays(D, 2))], now: Date.parse(at(time)), today: D, zone: ZONE, known: true, shows: { off: [], order: [] }, astra: false, connects: false, missing: [], write: (id) => `/people/${id}`, isOn: () => false, every: false, face: (id, name) => ({ id, name }), notes: [], needs: [], ...o })!;
const part = (p: { parts: Part[] }, id: string) => p.parts.find((x) => x.id === id), rows = (p: { parts: Part[] }, id: string): Row[] => { const x = part(p, id); return x?.k === 'list' ? x.rows : []; }, buttons = (p: { parts: Part[] }) => { const x = part(p, 'now'); return x?.k === 'acts' ? x.acts : []; };
const plan = m('Plan the garden', { at: at('10:00'), until: at('10:45'), yours: 4 }), lunch = m('Lunch', { at: at('13:00'), until: at('14:00'), where: 'The Heron, Mill Lane', with: [{ id: 'per_sam', name: 'Sam' }] });

test('what’s on now is the headline, with what can be done about it, and what’s next is under it', () => {
  const { paper: p, does } = paper([plan, lunch, m('Choir', { at: at('19:00') }), task('Post the parcel')]); assert.deepEqual([p.title, p.says], ['Plan the garden', '35 minutes left, then Lunch at 13:00.']);
  assert.deepEqual(buttons(p).map((b) => [b.label, b.kind, b.href]), [['Done', 'go', undefined], ['10 more minutes', undefined, undefined], ['Open it', undefined, '/item/Plan%20the%20garden']]); assert.equal(p.parts[0]!.id, 'next'); assert.equal(p.parts[1]!.id, 'now', 'the first screen has the next thing and its buttons');
  const done = does['now:finish'] as Extract<Press, { act: unknown; title: string }>; assert.equal(done.title, 'Plan the garden'); assert.deepEqual(done.act.body, { version: 4, ends: at('10:10') });
  assert.deepEqual(rows(p, 'next').map((r) => [r.title, r.end, r.face?.name]), [['Lunch', '13:00', 'Sam']]); assert.deepEqual(rows(p, 'later').map((r) => r.title), ['Choir']);
  assert.equal(p.parts.flatMap((x) => x.k === 'acts' ? x.acts : []).filter((x) => x.kind === 'go').length, 1);
});
test('time to go: the way there opens a map, and somebody can be told', () => {
  const { paper: p, does } = paper([{ ...lunch, leave: at('12:40') }], '12:35'); assert.equal(p.title, 'Lunch'); assert.deepEqual(buttons(p).map((b) => [b.label, b.href]), [['Directions', undefined], ['Message Sam', '/people/per_sam'], ['Open it', '/item/Lunch']]); assert.match((does['now:way'] as { out: string }).out, /^https:\/\/maps\.apple\.com\/\?daddr=The%20Heron/);
});
test('to-dos are ticked where they are, what’s late says so, and the rest are asked for', () => {
  const all = [task('Call the builder', { due: addDays(D, -2), detail: 'Was due Tuesday' }), ...['b', 'c', 'd', 'e', 'f', 'g'].map((x) => task(x))], { paper: p, does } = paper(all), few = part(p, 'to-do') as Extract<Part, { k: 'list' }>; assert.equal(few.title, '7 to do'); assert.equal(few.rows.length, 4); assert.equal(few.end!.label, 'See all'); assert.equal(does['to-do'], 'every');
  assert.deepEqual([few.rows[0]!.tone, few.rows[0]!.tick], ['late', { id: 'tick:Call the builder', on: false }]); assert.ok('tick' in (does['tick:Call the builder'] as object)); const every = paper(all, '10:10', { every: true, isOn: (x) => x.id === 'b' }).paper; assert.equal(rows(every, 'to-do').length, 7); assert.equal((part(every, 'to-do') as { title: string }).title, '6 to do'); assert.equal(rows(every, 'to-do').find((r) => r.id === 'b')!.tick!.on, true);
});
test('a suggestion waits for an answer, and its press is the web’s own', () => {
  const offer = m('pln_1', { item: undefined, type: 'activity', title: 'Move your ride', at: at('16:00'), slot: 'to-do', actions: [{ kind: 'approve', label: 'Yes', route: 'plans.approve', params: { id: 'pln_1' } }, { kind: 'dismiss', label: 'No thanks', route: 'plans.dismiss', params: { id: 'pln_1' } }] } as Partial<Moment>), { paper: p, does } = paper([offer]), row = p.parts.flatMap((x) => x.k === 'list' ? x.rows : []).find((r) => r.id === 'pln_1')!;
  assert.deepEqual(row.acts!.map((x) => x.label), ['Yes', 'No thanks']); assert.equal((does[row.acts![0]!.id] as { act: { route: string } }).act.route, 'plans.approve');
});
test('the weather’s there with its hours, unless it’s hidden', () => {
  const { paper: p } = paper([lunch]); assert.deepEqual(rows(p, 'sky').map((r) => [r.title, r.detail, r.href]), [['Rain from 17:00', 'High 12°.', '/weather']]); const h = part(p, 'hours') as Extract<Part, { k: 'hours' }>; assert.deepEqual([h.items[0]!.at, h.items[0]!.temp, h.items[7]!.rain], [10, '11°', '80%']);
  const off = paper([lunch], '10:10', { days: [{ ...day([lunch]), weather: null }], shows: { off: ['weather'], order: [] } }).paper; assert.equal(part(off, 'sky'), undefined); assert.equal(off.look, 'plain'); assert.equal(rows(off, 'hidden')[0]!.title, 'Weather is hidden'); assert.equal(rows(off, 'hidden')[0]!.acts![0]!.id, 'choose');
});
test('what’s over is folded away, and an evening with nothing left leads to tomorrow', () => {
  const { paper: p } = paper([{ ...plan, past: true }], '20:30'); assert.equal(p.title, 'That’s everything today'); assert.equal(p.says, 'Tomorrow starts at 07:30 with Swim.'); assert.equal((part(p, 'early') as { fold: string }).fold, '1 earlier today'); assert.equal(rows(p, 'early')[0]!.tone, 'past'); assert.deepEqual(buttons(p).map((b) => b.href), [`/day/${addDays(D, 1)}`]);
  assert.deepEqual(rows(p, 'coming').map((r) => [r.title, r.detail]), [['Tomorrow', 'Swim 07:30'], ['Saturday', 'Nothing planned']]);
});
test('somebody new is asked to begin, or told that their calendar’s on its way', () => {
  const none = [day([]), day([], addDays(D, 1))], { paper: p, does } = paper([], '10:10', { days: none, connects: true }); assert.equal(p.title, 'Your day starts here'); assert.deepEqual(buttons(p).map((b) => b.label), ['Add something', 'Connect a calendar']); assert.equal(does['now:add'], 'add'); assert.equal(part(p, 'coming'), undefined);
  assert.equal(paper([], '10:10', { days: none, onWay: { title: 'Your calendar’s on its way', says: 'It’ll be here soon.' } }).paper.title, 'Your calendar’s on its way');
});
test('every id on the page is its own, and everything with no address does something', () => {
  const { paper: p, does } = paper([plan, lunch, task('a'), task('b', { slot: 'timed', at: at('08:00') }), m('Holiday', { slot: 'all-day' }), m('Nan', { type: 'person', slot: 'all-day' })]), ids = p.parts.map((x) => x.id); assert.equal(new Set(ids).size, ids.length);
  for (const x of p.parts) for (const a of x.k === 'acts' ? x.acts : x.k === 'list' ? [...x.rows.flatMap((r) => [...r.acts ?? [], ...r.tick ? [r.tick] : []]), ...x.end ? [x.end] : []] : []) assert.ok('href' in a && a.href || does[a.id], a.id); for (const a of p.acts!) assert.ok(a.href || does[a.id], a.id);
});
