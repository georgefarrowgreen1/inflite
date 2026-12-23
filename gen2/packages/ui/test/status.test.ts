// How something stands, as text: always a word as well as a shape, and the same word wherever it's said.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { every, h, heard, text, ui } from './draw.ts';
const shape = (html: string) => every(html, /<svg[^>]*>(.*?)<\/svg>/).join('');

test('how a part stands is a word as well as a shape, and no two are alike', () => {
  const all = (['fine', 'slow', 'down', 'unknown'] as const).map((state) => text(h(ui.StateMark, { state }))); assert.deepEqual(all.map(heard), ['Working', 'Slow', 'Not working', 'Couldn’t tell']); assert.equal(new Set(all.map(shape)).size, 4); assert.ok(all.every((x) => /<svg[^>]*aria-hidden/.test(x)));
  assert.equal(heard(text(h(ui.StateMark, { state: 'slow', detail: '2.1 s' }))), 'Slow, 2.1 s');
});
test('a verdict is a heading with what stands behind it, whichever of the two asks', () => {
  for (const state of ['fine', 'trouble', 'some', 'down', 'works', 'unknown'] as const) { const x = text(h(ui.Verdict, { state, title: '2 things need you', detail: 'Everything else is fine.' })); assert.deepEqual(every(x, /<h2[^>]*>(.*?)<\/h2>/), ['2 things need you']); assert.equal(heard(x), '2 things need you Everything else is fine.'); assert.ok(shape(x)); }
  assert.ok(!text(h(ui.Verdict, { state: 'fine', title: 'Everything’s working' })).includes('<p>')); const look = (state: 'trouble' | 'down' | 'fine') => shape(text(h(ui.Verdict, { state, title: 'x' }))); assert.equal(look('trouble'), look('down')); assert.notEqual(look('fine'), look('down'));
});
test('a strip of days is one picture that’s heard in words, and one nobody looked at isn’t a good one', () => {
  const x = text(h(ui.DayStrip, { days: [{ state: 'fine' }, { state: 'slow' }, { state: 'down' }, { state: null }], label: 'Chat, last 4 days: 98%.' })); assert.match(x, /^<span class="i-days" role="img" aria-label="Chat, last 4 days: 98%\."/); assert.deepEqual(every(x, /<i data-state="(\w+)"/), ['fine', 'slow', 'down', 'none']); assert.ok(!/<a|tabindex/i.test(x)); assert.match(text(h(ui.DaysEnds, { from: '90 days ago', fewer: '30 days ago', to: 'Today' })), /data-more[^>]*>90 days ago<.*data-fewer[^>]*>30 days ago</);
});
test('the same days as squares open, each saying its date and what it was; and one nobody looked at doesn’t', () => {
  const x = text(h(ui.DaySquares, { label: 'Each day', hrefOf: (d: string) => `/chat/${d}`, weeks: [[null, { day: '2027-02-28', state: null }, { day: '2027-03-01', state: 'fine' }, { day: '2027-03-02', state: 'slow' }, { day: '2027-03-03', state: 'down' }]] }));
  assert.deepEqual(every(x, /<a href="([^"]+)"/), ['/chat/2027-03-01', '/chat/2027-03-02', '/chat/2027-03-03']); assert.deepEqual(every(x, /<a [^>]*><span class="i-sr">(.*?)<\/span>/), ['Monday 1 March: nothing wrong', 'Tuesday 2 March: slow or brief trouble', 'Wednesday 3 March: not working for some of it']); assert.equal(every(x, /<svg/).length, 2, 'a bad one has a shape too'); assert.match(x, />Feb<.*>Mar</s);
});
test('what’s been said comes newest first, and with only the latest shown the rest are a press away with no script', () => {
  const all = ['c', 'b', 'a'].map((words) => ({ stage: 'Update', at: '14:02', dateTime: '2027-03-14T14:02Z', words })); assert.deepEqual(every(text(h(ui.Updates, { all })), /<p>(\w)<\/p>/), ['c', 'b', 'a']); const x = text(h(ui.Updates, { all, latest: true })); assert.match(x, /<p>c<\/p>.*<details[^>]*><summary>.*The 2 updates before<\/summary>.*<p>b<\/p>/s); assert.ok(!text(h(ui.Updates, { all: all.slice(0, 1), latest: true })).includes('<details')); assert.equal(text(h(ui.Updates, { all: [] })), '');
});
test('a page of its own has one name, one main part and a way back, and none of the app’s places', () => {
  const page = (home?: string) => text(h(ui.StandPage, { name: 'Status', mark: '/icon.svg', home, children: 'x' })); assert.match(page(), /<h1><img[^>]* alt(?:="")? [^>]*>Status<\/h1>/); assert.match(page('/'), /<a href="\/"><img[^>]*>Status<\/a>/); assert.ok(!page('/').includes('<h1')); assert.equal(every(page(), /<main/).length, 1); assert.ok(!page().includes('<nav'));
});
