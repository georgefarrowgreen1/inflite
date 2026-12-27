// The same story told by different publishers, told apart from different stories (1.0's own cases, and more), and what's fit to show.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Story } from '../src/prices/index.ts'; import { sameStory, shown, storiesOf, wordsOf } from '../src/views/stories.ts';

const st = (title: string, about: string[] = []) => ({ title, about }), NOW = Date.parse('2026-12-01T12:00:00Z');
const okta = [st('Okta Stock Can Find More Buyers as It Joins the S&P 500', ['OKTA']), st('Okta jumps after-hours following tapped inclusion in the S&P 500', ['OKTA']), st('Okta Set to Join S&P 500; Others to Join S&P MidCap 400 and S&P SmallCap 600', ['OKTA', '^GSPC'])] as const;
const told = (o: Partial<Story> = {}): Story => ({ title: 'Acme opens a second works', url: 'https://news.example/acme', by: 'The Example', at: NOW - 3600e3, about: ['ACME.L'], ...o });
const show = (all: Story[], theirs = ['ACME.L']) => shown(all, new Set(theirs), NOW);

test('one story, three publishers', () => {
  assert.ok(sameStory(okta[0], okta[1]) && sameStory(okta[0], okta[2]) && sameStory(okta[1], okta[2]));
  const g = storiesOf(okta); assert.equal(g.length, 1); assert.equal(g[0]!.lead, okta[0]); assert.equal(g[0]!.more.length, 2);
});
test('different stories stay apart, even written alike', () => {
  assert.equal(sameStory(st('Was There Any Sign ADT Stock Would Run?', ['ADT']), st('Did The Market Read AppLovin Stock Right?', ['APP'])), false, 'one word in common');
  assert.equal(sameStory(st('Rolls-Royce shares move after the morning’s update', ['RR.L']), st('Tesco shares move after the morning’s update', ['TSCO.L'])), false, 'the same words, about different companies');
  assert.equal(sameStory(st('S&P 500 falls as tech slides'), st('S&P 500 rises on hopes for a rate cut')), false, 'the index alone isn’t a story');
  assert.equal(sameStory(st('Apple beats on earnings', ['AAPL']), st('Apple faces a lawsuit over the App Store', ['AAPL'])), false, 'one company, two stories');
  assert.ok(sameStory(st('Apple unveils its new iPhone at September event', ['AAPL']), st('Apple shares slip after iPhone event disappoints', ['AAPL'])), 'one company, one event');
});
test('a name of several words is one thing in common, however many it has', () => {
  for (const [a, b] of [['Lloyds Banking Group sets aside more for car loans', 'Lloyds Banking Group names a new finance chief'], ['Rolls-Royce shares climb after an upgrade', 'Rolls-Royce shares: is it too late to buy?'], ['British American Tobacco lifts its payout', 'British American Tobacco faces a vaping inquiry'], ['Lloyds Banking Group Sets Aside More for Car Loans', 'Lloyds Banking Group Names a New Finance Chief']]) assert.equal(sameStory(st(a!), st(b!)), false, a);
  assert.ok(sameStory(st('Lloyds Banking Group sets aside £450m for car loans'), st('Car loans cost Lloyds Banking Group £450m')), 'and what they did still counts'); assert.ok(sameStory(st('Rolls-Royce Wins Heathrow Engine Contract'), st('Heathrow Engine Contract Goes to Rolls-Royce')));
});
test('one market, different stories: its index and where it is aren’t a story in common', () => {
  assert.equal(sameStory(st('FTSE 100 closes higher as housebuilders gain'), st('FTSE 100 closes lower as banks drag')), false, 'the index, and a word');
  assert.equal(sameStory(st('S&P 500 hits record high on tech rally'), st('Nasdaq slips as S&P 500 retreats from record')), false, 'the index, and record');
  assert.equal(sameStory(st('FTSE 100 live: London stocks rise after Bank of England rate decision'), st('FTSE 100 live: London stocks fall after US jobs data')), false, 'five in common, three of them the market');
  assert.equal(sameStory(st('Dow Jones today: stocks rise as tech rallies'), st('Dow Jones today: stocks fall on inflation fears')), false);
  assert.equal(sameStory(st('FTSE 100 rises as miners rally on China hopes'), st('FTSE 100 falls as miners slump on China worries')), false, 'the same things in it, gone opposite ways');
  assert.ok(sameStory(st('S&P 500 falls as chipmakers slide on a weaker outlook', ['^GSPC']), st('Chipmakers slide, dragging the S&P 500 lower', ['^GSPC'])), 'one market’s story, told twice');
  assert.ok(sameStory(st('Rolls-Royce raises profit guidance as engine flying hours recover'), st('Rolls-Royce lifts profit guidance on recovering engine flying hours')), 'one company, one story');
});
test('stories are gathered under their lead, never one story to the next', () => {
  const a = st('Tesco profit jumps as grocery sales climb', ['TSCO.L']), b = st('Tesco profit jumps on strong Christmas sales', ['TSCO.L']), c = st('Strong Christmas sales lift Sainsbury and Tesco shares', ['SBRY.L', 'TSCO.L']);
  assert.ok(sameStory(a, b) && sameStory(b, c) && !sameStory(a, c));
  const g = storiesOf([a, b, c]); assert.equal(g.length, 2); assert.deepEqual(g[0]!.more, [b]); assert.equal(g[1]!.lead, c); assert.deepEqual(storiesOf([]), []);
});
test('a headline’s words: what it’s about, endings off, the small words out, in any alphabet', () => {
  assert.deepEqual([...wordsOf('Okta Joins the S&P 500 as Shares Jump')], ['okta', 'join', 's&p', '500', 'share', 'jump']);
  assert.deepEqual([...wordsOf('Nestlé’s sales rise')], ['nestlé', 'sale', 'rise']);
  assert.ok(sameStory(st('Électricité results delight Paris investors'), st('Investors delight in Électricité results')), 'a name that begins with an accent is a name');
});

test('newest first, each story once, and only who else told it under it', () => {
  const out = show([told({ title: 'Acme profit falls on weak engine orders', url: 'https://one.example/a', by: 'One', at: NOW - 5000e3 }), told({ title: 'Acme profit drops as engine orders weaken', url: 'https://two.example/b', by: 'Two', at: NOW - 1000e3 }), told({ title: 'Acme profit slips with engine orders', url: 'https://two.example/c', by: 'Two', at: NOW - 9000e3 }), told({ title: 'A new chair for Acme', url: 'https://one.example/d', by: 'One', at: NOW - 3000e3 })]);
  assert.deepEqual(out.map((s) => [s.title, s.by, s.at]), [['Acme profit drops as engine orders weaken', 'Two', new Date(NOW - 1000e3).toISOString()], ['A new chair for Acme', 'One', new Date(NOW - 3000e3).toISOString()]]);
  assert.deepEqual(out[0]!.also, [{ by: 'One', url: 'https://one.example/a' }], 'its own publisher telling it again adds nothing'); assert.deepEqual(out[1]!.also, []);
});
test('nothing is given that isn’t an https page to open', () => {
  const bad = ['http://news.example/a', 'javascript:alert(1)', 'data:text/html,x', '//news.example/a', '', 'https://', 'https://user:word@news.example/a', 'https://localhost/a', `https://news.example/${'a'.repeat(2000)}`];
  assert.deepEqual(show(bad.map((url) => told({ url }))), []);
  assert.equal(show([told(), told({ url: 'http://two.example/a', by: 'Two' })])[0]!.also.length, 0, 'nor under another');
  assert.deepEqual(show([told({ title: ' \u200b ' }), told({ at: NaN }), told({ at: 0 })]), [], 'nor one with no title or no time');
});
test('the same page reached two ways is one story, and two pages told apart only by a number are two', () => {
  const twice = show([told({ url: 'https://www.news.example/acme/?utm_source=x&.tsrc=rss#top', about: ['ACME.L'] }), told({ url: 'https://news.example/acme', about: ['OTHER.L'] })], ['ACME.L', 'OTHER.L']); assert.equal(twice.length, 1); assert.deepEqual(twice[0]!.about, ['ACME.L', 'OTHER.L'], 'about both that it was found under');
  assert.equal(show([told({ url: 'https://news.example/story?id=1' }), told({ url: 'https://news.example/story?id=2', title: 'Bakers strike in Leeds' })]).length, 2);
});
test('words from outside are one plain line, never longer than there’s room for, and a clock that’s ahead isn’t believed', () => {
  const [a] = show([told({ title: `Acme\u0000\n  opens \u202e${'🙂'.repeat(400)}`, by: '  ', at: NOW + 86400e3 })]); assert.ok(a!.title.startsWith('Acme opens 🙂') && a!.title.length <= 300 && a!.title.endsWith('…'), a!.title); assert.equal(a!.by, 'news.example'); assert.equal(a!.at, new Date(NOW).toISOString());
});
test('a story says which of theirs it’s about, and nothing of what else it’s filed under', () => {
  assert.deepEqual(show([told({ about: ['ACME.L', 'RIVAL', '^FTSE'] })])[0]!.about, ['ACME.L']);
});
test('forty at most, and a long list is sorted out quickly', () => {
  const all = Array.from({ length: 400 }, (_, i) => told({ title: `Word${i} thing${i} other${i} matter${i}`, url: `https://news.example/${i}`, at: NOW - i * 1000 })), t = performance.now(), out = show(all);
  assert.equal(out.length, 40); assert.equal(out[0]!.url, 'https://news.example/0'); assert.ok(performance.now() - t < 1500);
});
