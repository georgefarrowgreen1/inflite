import test from 'node:test'; import assert from 'node:assert/strict';
import { added, cleaned, escaped, fromText, gistOf, joined, linesFrom, movedCaret, movedTo, nothing, patchFor, picturesIn, plainOf, retold, steps, ticked, tidy, tooBig, typedLink, wordsOf, type Doc, type Words } from '../src/parts/note.ts';
import { safeHtml, textOf } from '../../services/core/src/html.ts';
const w = (body: string, x: Partial<Words> = {}): Words => ({ title: 'Bags', body, checks: [], ...x }), c = (id: string, done = false, text = id) => ({ id, text, done });

test('what’s kept is only what a note has, however it was written', () => {
  const same = '<h2>To take</h2><p>Hi <strong>you</strong> and <em>them</em><br>and so on</p><ul><li>Milk<ul><li>Oat</li></ul></li></ul><ol><li>One</li></ol><blockquote>So</blockquote><p><br></p><p><a href="https://example.com/?a=1&amp;b=2">here</a> 1 &lt; 2 &amp; it’s</p><hr><p><img src="/v2/files/itm_1" alt="A &quot;hill&quot;"></p>';
  assert.equal(tidy(same), same); assert.equal(safeHtml(same), same, 'and core takes it as it is');
  for (const [from, to] of [
    ['loose <b>words</b><div>then</div>', '<p>loose <strong>words</strong></p><p>then</p>'], ['<div>a<div>b</div>c</div>', '<p>a</p><p>b</p><p>c</p>'], ['<h1>Big</h1><h5>Small</h5>', '<h2>Big</h2><h3>Small</h3>'], ['<p>a</p><p></p><p><br></p>', '<p>a</p>'], ['', ''], ['<br>', ''],
    ['<b style="font-weight:normal" id="docs"><p><span style="font-weight:700">Bold</span> <span style="font-style:italic">slant</span></p></b>', '<p><strong>Bold</strong> <em>slant</em></p>'], ['<strong><p>a</p><p>b</p></strong>', '<p><strong>a</strong></p><p><strong>b</strong></p>'], ['<ul><li>a</li><ul><li>b</li></ul></ul>', '<ul><li>a<ul><li>b</li></ul></li></ul>'], ['<ul><li><p>a</p><p>b</p></li></ul>', '<ul><li>a<br>b</li></ul>'],
    ['<table><tr><td>a</td><td>b</td></tr></table>', '<p>a b</p>'], ['<p>one&nbsp;two</p><p>x&nbsp;</p>', '<p>one two</p><p>x&nbsp;</p>'], ['<blockquote><p>a</p><p>b</p></blockquote>', '<blockquote>a</blockquote><blockquote>b</blockquote>'], ['<b><b>a</b></b><i></i>', '<p><strong>a</strong></p>'], ['<ul><li>a</li></ul><ul><li>b</li></ul>', '<ul><li>a</li><li>b</li></ul>'],
  ] as const) { assert.equal(tidy(from), to, from); assert.equal(tidy(to), to); assert.equal(safeHtml(to), to); }
});
test('nothing pasted can do anything', () => {
  assert.equal(tidy('<p onclick="x()">a<script>alert(1)</script><style>p{}</style><!-- <b>no</b> --></p><iframe src="https://x.example"></iframe><svg><a href="https://x">y</a></svg>'), '<p>a</p>');
  assert.equal(tidy('<a href="javascript:alert(1)">a</a> <a href=" JaVaScript:alert(1)">b</a> <a href="data:text/html,x">c</a> <a href="/settings">d</a>'), '<p>a b c d</p>'); assert.equal(tidy('<img src="https://x.example/open.gif"><img src="/v2/files/../me"><img src=x onerror=alert(1)>a'), '<p>a</p>');
  assert.equal(tidy('&lt;script&gt;alert(1)&lt;/script&gt;'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'); assert.equal(tidy('<p title="a>b"><b title=\'<i>\'>x</b></p>'), '<p><strong>x</strong></p>'); assert.equal(tidy('<img src="data:image/svg+xml;base64,AA"><img src="data:image/png;base64,AAAA" alt="">'), '<p><img src="data:image/png;base64,AAAA" alt=""></p>');
  assert.equal(typedLink('example.com/a?b'), 'https://example.com/a?b'); assert.equal(typedLink('maya@example.com'), 'mailto:maya@example.com'); assert.equal(typedLink('javascript:alert(1)'), null); assert.equal(typedLink('two words'), null); assert.equal(typedLink('https://a.example/"x'), null);
  assert.equal(fromText('a <b>\nb\n\nc'), '<p>a &lt;b&gt;<br>b</p><p>c</p>'); assert.equal(plainOf('<h2>A</h2><p>b &amp; c<br>d</p>'), 'A\nb & c\nd'); assert.equal(escaped('"<'), '&quot;&lt;'); assert.deepEqual(picturesIn('<p><img src="/v2/files/itm_1" alt=""><img src="/v2/files/itm_2" alt=""></p>'), ['itm_1', 'itm_2']);
});
test('two devices’ words go together, or it’s for the person to say', () => {
  const was = w('<p>a</p><p>b</p>', { checks: [c('1'), c('2')] }); const j = joined(was, w('<p>a!</p><p>b</p>', { checks: [c('1', true), c('2')] }), w('<p>a</p><p>b</p><p>d</p>', { title: 'Cases', checks: [c('1'), c('2'), c('3')] }));
  assert.deepEqual(j, { clash: false, words: { title: 'Cases', body: '<p>a!</p><p>b</p><p>d</p>', checks: [c('1', true), c('2'), c('3')] } }); const k = joined(was, w('<p>mine</p><p>b</p>'), w('<p>theirs</p><p>b</p>')); assert.ok(k.clash); assert.equal(k.words.body, '<p>mine</p><p>b</p>');
});
test('only what’s different is sent', () => {
  const was = w('<p>a</p>', { checks: [c('1')] }); assert.equal(patchFor(was, { ...was }), null); assert.deepEqual(patchFor(was, { ...was, title: 'New' }), { title: 'New' }); assert.deepEqual(patchFor(was, { ...was, body: '', checks: [] }), { data: { body: null, checks: [] } });
  assert.deepEqual(wordsOf({ title: 'T', data: { kind: 'note', body: '<div>x</div>' } } as unknown as Doc), { title: 'T', body: '<p>x</p>', checks: [] }); assert.deepEqual(cleaned({ title: '' }), nothing); assert.equal(tooBig(was, false), null); assert.match(tooBig(w('x'.repeat(440_001)), true)!, /sealed note/); assert.match(tooBig({ ...was, checks: Array.from({ length: 501 }, (_, i) => c(String(i))) }, false)!, /500/);
  assert.equal(gistOf(was), 'a'); assert.equal(gistOf(w('', { checks: [c('1', true), c('2')] })), '1 of 2 done');
});
test('a cursor stays in its line when others write round it', () => {
  assert.deepEqual(movedCaret('<p>a</p><p>b</p>', '<p>new</p><p>a</p><p>b</p>', { line: 1, at: 1 }), { line: 2, at: 1 }); assert.deepEqual(movedCaret('<p>a</p><p>b</p><p>c</p>', '<p>a</p><p>b!</p><p>c</p>', { line: 1, at: 1 }), { line: 1, at: 1 }); assert.deepEqual(movedCaret('<p>a</p>', '', { line: 0, at: 3 }), { line: 0, at: 3 });
});
test('going back a step: typing is one, someone else’s words stay, and forward again', () => {
  const s = steps(w('<p>a</p><p>z</p>')); s.took(w('<p>ab</p><p>z</p>'), null, 'type', 1000); s.took(w('<p>abc</p><p>z</p>'), null, 'type', 1300); s.took(w('<p>abc d</p><p>z</p>'), null, 'type', 9000);
  s.under(w('<p>abc d</p><p>z</p><p>theirs</p>')); assert.equal(s.back()!.words.body, '<p>abc</p><p>z</p><p>theirs</p>'); assert.equal(s.back()!.words.body, '<p>a</p><p>z</p><p>theirs</p>'); assert.equal(s.back(), null); assert.equal(s.on()!.words.body, '<p>abc</p><p>z</p><p>theirs</p>'); assert.ok(s.canOn()); s.took(w('<p>q</p>'), null, 'type', 9999); assert.ok(!s.canOn());
});
test('a list: ticking, adding, pasting and putting in order', () => {
  const all = [c('milk'), c('oil', true), c('eggs'), c('jam')]; assert.deepEqual(movedTo(all, 'jam', 0).map((x) => x.id), ['jam', 'oil', 'milk', 'eggs']); assert.deepEqual(movedTo(all, 'milk', 9).map((x) => x.id), ['eggs', 'oil', 'jam', 'milk']); assert.equal(movedTo(all, 'oil', 0), all);
  let n = 0; const id = () => `n${++n}`; assert.deepEqual(added(all, 'milk', ['a', 'b'], id).checks.map((x) => x.id), ['milk', 'n1', 'n2', 'oil', 'eggs', 'jam']); assert.equal(added(all, null, ['z'], id).last, 'n3'); assert.equal(ticked(all, 'milk', true)[0]!.done, true); assert.equal(retold(all, 'milk', 'Oat\nmilk')[0]!.text, 'Oat milk');
  assert.deepEqual(linesFrom('- Milk\n\n* [x] Eggs\n2. Jam\n  Bread  '), ['Milk', 'Eggs', 'Jam', 'Bread']); assert.equal(added(Array.from({ length: 499 }, (_, i) => c(String(i))), null, ['a', 'b', 'c'], id).checks.length, 500);
});

/* ---- keeping ---- */
import { keeper, type Draft, type KeepDeps } from '../src/parts/keeping.ts'; import { patched, type Patch } from '../../packages/client/src/apply.ts';
import { finder, grouped, lineOf, recentWith, recentsBack, saidBy, snippetOf } from '../src/parts/find.ts'; import type { Item } from '@inflite/contract';
const rest = (ms = 15) => new Promise((r) => setTimeout(r, ms)), QUICK = { pause: 20, most: 60, draft: 2 };
const note = (words: Words, sealed = false): Doc => ({ id: 'itm_1', type: 'document', title: sealed ? 'Sealed note' : words.title, version: 1, space: 'me', sealed, links: [], updated: '2026-12-21T09:00:00.000Z', data: sealed ? { kind: 'note', sealed: JSON.stringify(words) } : { kind: 'note', body: words.body, checks: words.checks } }) as unknown as Doc;
function desk(first: Words, sealed = false, kept: Draft | null = null) {
  const s = { item: note(first, sealed) as Doc | null, sent: [] as { patch: Patch; from: Item }[], draft: kept, copies: [] as Words[], shown: [] as Words[], busy: false, fails: false };
  const d: KeepDeps = { item: () => s.item, change(patch, from) { if (s.fails) return { kept: Promise.reject(new Error('Full')), saved: Promise.reject(new Error('Full')) }; s.sent.push({ patch, from }); s.item = patched(s.item!, patch) as Doc; return { kept: Promise.resolve(), saved: Promise.resolve() }; }, seal: async (x) => { await rest(1); return JSON.stringify(x); }, open: async (i) => JSON.parse(i.data.sealed!) as Words, keep: async (x) => { s.draft = x; }, kept: async () => s.draft, copy: async (x) => { s.copies.push(x); }, show: (x) => { s.shown.push(x); }, busy: () => s.busy };
  return { s, k: keeper(s.item!, first, d, QUICK) };
}
test('typing is a draft at once, one change when it pauses, and nothing’s left over', async (t) => {
  // (on a clock of its own: on a busy machine what was meant for a keystroke's gap can last as long as a pause, and then it's rightly sent)
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.UTC(2026, 11, 21) }); const rest = async (ms: number) => { for (let i = 0; i < ms; i++) { t.mock.timers.tick(1); await new Promise((r) => setImmediate(r)); } };
  const { s, k } = desk(w('<p>a</p>')); for (const x of ['b', 'bc', 'bcd']) { k.write(w(`<p>${x}</p>`), { run: 'type' }); await rest(15); } assert.equal(s.draft!.now.body, '<p>bcd</p>'); assert.equal(s.sent.length, 0); assert.equal(k.saved.value, 'typed');
  await rest(40); assert.deepEqual(s.sent.map((x) => x.patch), [{ data: { body: '<p>bcd</p>' } }]); assert.equal(s.draft, null); assert.equal(k.saved.value, 'saved'); k.back(); assert.equal(k.words.value.body, '<p>a</p>'); assert.equal(s.shown.at(-1)!.body, '<p>a</p>');
  const long = desk(w('')); for (let i = 0; i < 20; i++) { long.k.write(w(`<p>${'x'.repeat(i + 1)}</p>`), { run: 'type' }); await rest(8); } assert.ok(long.s.sent.length >= 1, 'writing that never pauses is still sent'); assert.ok(long.s.sent.length < 8);
});
test('closing it sends what’s there straight away', async () => { const { s, k } = desk(w('<p>a</p>')); k.write(w('<p>b</p>')); const done = k.close(); assert.equal(s.sent.length, 1, 'before anything’s waited for'); await done; assert.equal(s.draft, null); });
test('someone else’s words come in under what’s being typed', async () => {
  const { s, k } = desk(w('<p>a</p><p>b</p>')); k.write(w('<p>a mine</p><p>b</p>'), { run: 'type' }); s.item = note(w('<p>a</p><p>b theirs</p>')); await k.heard(); assert.equal(k.words.value.body, '<p>a mine</p><p>b theirs</p>'); assert.equal(s.shown.length, 1); await rest(50); assert.deepEqual(s.sent[0]!.patch, { data: { body: '<p>a mine</p><p>b theirs</p>' } }); assert.equal((s.sent[0]!.from as Doc).data.body, '<p>a</p><p>b theirs</p>');
  k.back(); assert.equal(k.words.value.body, '<p>a</p><p>b theirs</p>', 'going back takes away only this person’s');
  const c = desk(w('<p>a</p>')); c.k.write(w('<p>mine</p>')); c.s.item = note(w('<p>theirs</p>')); await c.k.heard(); await rest(); assert.deepEqual([c.s.sent[0]!.patch, (c.s.sent[0]!.from as Doc).data.body], [{ data: { body: '<p>mine</p>' } }, '<p>a</p>'], 'the same line goes to the queue with what it was, which asks');
  const b = desk(w('<p>a</p>')); b.s.busy = true; b.s.item = note(w('<p>theirs</p>')); await b.k.heard(); assert.equal(b.s.shown.length, 0, 'not part way through a character'); b.s.busy = false; await rest(270); assert.equal(b.s.shown.length, 1);
});
test('after a crash: carried on with, or kept beside what it can’t go with', async () => {
  const a = desk(w('<p>a</p>'), false, { was: w('<p>a</p>'), now: w('<p>a and more</p>') }); assert.ok(await a.k.recover()); assert.equal(a.k.words.value.body, '<p>a and more</p>'); await rest(40); assert.equal(a.s.sent.length, 1); assert.equal(a.s.draft, null);
  const b = desk(w('<p>theirs</p>'), false, { was: w('<p>a</p>'), now: w('<p>mine</p>') }); assert.ok(await b.k.recover()); assert.equal(b.s.copies[0]!.body, '<p>mine</p>'); assert.equal(b.k.words.value.body, '<p>theirs</p>'); assert.equal(b.s.draft, null);
  const c = desk(w('<p>a</p>'), false, { was: w('<p>0</p>'), now: w('<p>a</p>') }); assert.equal(await c.k.recover(), false); assert.equal(c.s.draft, null);
});
test('a sealed note’s changes only ever hold its ciphertext', async () => {
  const { s, k } = desk(w('<p>a</p>'), true); k.write(w('<p>secret</p>', { title: 'Presents' })); await rest(60); assert.deepEqual(Object.keys(s.sent[0]!.patch), ['data']); assert.deepEqual(Object.keys(s.sent[0]!.patch.data!), ['sealed']); assert.equal(s.item!.title, 'Sealed note'); s.item = note(w('<p>secret</p><p>theirs</p>', { title: 'Presents' }), true); await k.heard(); assert.equal(k.words.value.body, '<p>secret</p><p>theirs</p>');
});
test('when it can’t be kept it says so, and still has it; while two versions wait, nothing changes', async () => {
  const { s, k } = desk(w('<p>a</p>')); s.fails = true; k.write(w('<p>b</p>')); await rest(40); assert.equal(k.saved.value, 'stuck'); assert.equal(s.draft!.now.body, '<p>b</p>'); s.fails = false; k.write(w('<p>bc</p>')); await rest(40); assert.equal(s.sent.length, 1); assert.equal(k.saved.value, 'saved');
  await k.freeze(true); k.write(w('<p>no</p>')); assert.equal(k.words.value.body, '<p>bc</p>'); s.item = note(w('<p>chosen</p>')); await k.freeze(false); assert.equal(k.words.value.body, '<p>chosen</p>'); assert.equal(s.shown.at(-1)!.body, '<p>chosen</p>');
});
test('finding things on this device', () => {
  assert.ok(finder('blu lam')('The BLUE lamp')); assert.ok(!finder('lue')('blue')); assert.ok(finder('cafe')('Café')); assert.ok(!finder('  ')('a')); assert.equal(snippetOf('Title\nThe blue lamp', 'lam'), 'The blue lamp'); assert.match(snippetOf(`${'word '.repeat(60)}lamp ${'word '.repeat(60)}`, 'lamp'), /^….*lamp.*…$/); assert.equal(snippetOf('a (b', 'zz'), '');
  assert.equal(saidBy(note(w('<p>x</p>'), true)), ''); assert.match(saidBy(note(w('<p>x <b>y</b></p>', { checks: [c('Milk')] }))), /Milk[\s\S]*x/); const b = (id: string, type: string, detail = '') => ({ id, type, title: id, detail, space: 'me', source: 'inflite', updated: '' }) as never; assert.deepEqual(grouped([b('1', 'trip'), b('2', 'document'), b('3', 'trip')]).map(([g, all]) => [g, all.length]), [['Trips', 2], ['Notes and lists', 1]]);
  const ride = (id: string, end: string) => lineOf({ id, type: 'activity', title: 'Morning ride', detail: '48 km', end, space: 'me', source: 'strava', updated: '' } as never); assert.deepEqual([ride('1', 'Saturday'), ride('2', '14 December')], ['Saturday · 48 km', '14 December · 48 km'], 'two of one name are told apart'); assert.equal(lineOf(b('1', 'trip', 'In March')), 'In March');
  assert.deepEqual(recentWith(['lam', 'boiler'], 'lamp'), ['lamp', 'boiler']); assert.deepEqual(recentWith(['boiler', 'lamp'], 'Lamp'), ['Lamp', 'boiler']); assert.deepEqual(recentWith(['a1'], 'x'), ['a1']);
  assert.deepEqual(recentsBack(['Boil', 'lamp'], ['boil', 'zebra']), ['boil', 'zebra', 'lamp']); assert.equal(recentsBack(['a1', 'b1', 'c1', 'd1', 'e1', 'f1', 'g1', 'h1'], ['zebra']).length, 8);
});
test('the longest note there can be is made safe, and read, in no time, however its tags are written', () => {
  for (const s of ['<', '<a ', '<p', '</p ', '<script', '<img src=', '<a href="', '<!--', '<svg></', '<title></title ']) { const note = s.repeat(Math.ceil(4e5 / s.length)).slice(0, 4e5), t = performance.now(); safeHtml(note); textOf(note); const took = performance.now() - t; assert.ok(took < 1500, `${s} took ${Math.round(took)} ms`); }
  assert.equal(safeHtml('<p>a</p><!-- b'), '<p>a</p>'); assert.equal(safeHtml('a <script>b'), 'a '); assert.equal(safeHtml('a<STYLE x="1">b</style >c <b'), 'ac &lt;b'); assert.equal(textOf('<p>a</p><p>b <!-- c --> 1 < 2'), 'a\nb 1 < 2');
});
