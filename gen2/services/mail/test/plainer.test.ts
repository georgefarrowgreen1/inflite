// However a message is written, it's read in no time, and one that's written the ordinary way is read just as it was.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { htmlToText } from '../../../../email/src/quote.js'; import { jsonLd, microdata } from '../../../../email/src/spot.js';
import { eml, world } from './fakes.ts'; import { forBookings, inWords } from '../src/plainer.ts';

const MB = 1024 ** 2, fill = (s: string, n = MB) => s.repeat(Math.ceil(n / s.length)), within = (ms: number, what: string, f: () => unknown) => { const t = performance.now(); f(); const took = performance.now() - t; assert.ok(took < ms, `${what}: ${Math.round(took)} ms`); };
const booking = (more: string) => `<div itemscope itemtype="http://schema.org/Order">${more}</div>`;

test('a megabyte of anything is read in no time', () => {
  const names = (n: number, by = ' ') => Array.from({ length: n }, (_, i) => `n${i}`).join(by), odd: Record<string, string> = { 'one long name': `<${fill('a')}<b>hi</b>`, 'its end': `</${fill('a')}<b>`, 'long names': fill(`<${'a'.repeat(3000)}`), 'names of any sort': booking(`<${fill('1:a')}">`), 'one thing by many names': booking(`<b itemprop="${names(MB / 8)}">hi</b>`), 'by one name, over and over': booking(`<b itemprop='${fill('x ')}'>hi</b>`), 'many quotes': fill('<a "'), 'names left open': fill('<b itemprop="x '),
    'a title that’s never ended': `<title>${fill('</title ')}`, 'a script': `<script>${fill('</script/')}`, 'a style': `<style>${fill('</style ')}`, 'a head': `<head>${fill('</head ')}`, 'quotes in its names': `${fill('type=a="a="<p></')}"}`, 'and in the ends': fill(`[<script${'a="a a a">'}`), 'names after another word': booking(`<b x="itemprop=" itemprop="${fill('x ', MB / 5)}">hi</b>`), 'with their gaps in code': booking(`<b itemprop=${fill('x&#32;', MB / 5)}>hi</b>`), 'the same few names on every part': booking(fill(`<b itemprop="${'a '.repeat(20)}">`)), 'a long gap': `<p>application/ld+json</p><script type=${' '.repeat(MB / 5)}>x</script>` };
  for (const [what, html] of Object.entries(odd)) { within(1500, what, () => inWords(html)); within(1500, `${what}, for a booking`, () => { const s = forBookings(html); microdata(s); jsonLd(s); }); }
});
test('an ordinary page is read as it was', () => {
  const page = `<!doctype html><html><head><title>Hi</title></head><body class="a"><p>Hello &amp; welcome<br/>to <b title="a > b">Reading</b> &hellip; 1 < 2</p><!-- not this --><o:p></o:p><my-own-element-with-quite-a-long-name>yes</my-own-element-with-quite-a-long-name>${booking('<meta itemprop="orderNumber name" content="A1"><span itemprop=seller>Shop</span>')}</body></html>`; assert.equal(forBookings(page), page); assert.equal(inWords(page), htmlToText(page)); assert.match(inWords(page), /Hello & welcome\nto Reading … 1 < 2/);
  assert.equal(inWords('<title>Hi</title <p>Hello'), 'Hello', 'an end that’s cut short is still one'); const many = booking(`<b itemprop="${Array.from({ length: 100 }, (_, i) => `name${i}`).join(' ')}">hi</b>`); assert.deepEqual(microdata(forBookings(many)), [], 'a part with a hundred names is no booking’s'); assert.equal(inWords(many), 'hi');
});
test('one that’s all one tag comes in, is listed and is shown, and nobody waits for it', async () => {
  const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); const t = performance.now(); assert.equal(await w.deliver(eml({ Subject: 'Long', 'Content-Type': 'text/html', body: `<${'a'.repeat(150_000)}<b>hi</b>` }), 'ada@me.inflite.ai'), null);
  const l = await w.t.ok(w.ada, 'mail.list', { query: {} }), m = await w.t.ok(w.ada, 'mail.thread', { params: { id: l.threads[0]!.id } }); assert.equal(m.messages[0]!.text, 'hi'); assert.ok(performance.now() - t < 3000);
});
test('opening one whose title is never ended takes no longer than any other', async () => {
  const w = world(); await w.t.ok(w.ada, 'mail.claim', { body: { name: 'ada' } }); await w.deliver(eml({ Subject: 'Hello', 'Content-Type': 'text/html', body: `<p>Hello</p><title>${fill('</title ', 400_000)}` }), 'ada@me.inflite.ai');
  const l = await w.t.ok(w.ada, 'mail.list', { query: {} }), t = performance.now(), m = await w.t.ok(w.ada, 'mail.thread', { params: { id: l.threads[0]!.id } }); assert.equal(m.messages[0]!.text, 'Hello'); assert.ok(performance.now() - t < 1500);
});
