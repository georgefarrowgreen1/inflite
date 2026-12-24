import { test } from 'node:test'; import assert from 'node:assert/strict';
import { clean, laidOut, outside } from '../src/clean.ts';
const DOT = 'data:image/png;base64,iVBORw0KGgo=';
const look = (images = false) => ({ images, picture: (id: string) => id === 'logo@shop.example' ? DOT : null });
const safe = (h: string, images = false) => clean(h, look(images)).html;
/** What must hold of anything it writes: only known tags, every value quoted, nothing that runs or reaches. */
function sound(out: string, images = false) {
  const rest = out.replace(/<style>[^<]*<\/style>/g, (s) => { assert.doesNotMatch(s, /@import|@font|expression|javascript|\\/i); if (!images) assert.doesNotMatch(s, /url\((?!"data:)/i); return ''; })
    .replace(/<\/[a-z][a-z0-9]*>/g, '').replace(/<([a-z][a-z0-9]*)((?: [a-z-]+="[^"<>]*")*)>/g, (_, name: string, attrs: string) => {
      assert.doesNotMatch(name, /^(script|iframe|object|embed|form|input|meta|link|base|svg|math|template|video|audio|textarea|select|button|title)$/);
      for (const m of attrs.matchAll(/ ([a-z-]+)="([^"]*)"/g)) { assert.doesNotMatch(m[1]!, /^(on|srcset$|action$|formaction$|ping$|srcdoc$|background$|poster$|data$)/); if (m[1] === 'href') assert.match(m[2]!, /^(https?:|mailto:|tel:|#)/); if (m[1] === 'src') assert.match(m[2]!, images ? /^(https:|data:image\/)/ : /^data:image\//); if (m[1] === 'style' && !images) assert.doesNotMatch(m[2]!, /url\((?!&quot;data:)/i); if (m[1] === 'style') assert.doesNotMatch(m[2]!, /position|expression|behavior|javascript/i); }
      return '';
    });
  assert.doesNotMatch(rest, /[<>]/, rest.slice(0, 200)); return out;
}
const HOSTILE = [
  '<script>alert(1)</script><b>there</b>', '<scr<script>ipt>alert(1)</scr</script>ipt>', '<img src=x onerror=alert(1)>', '<img src="x"onerror="alert(1)">', '<a href="java\tscript:alert(1)">x</a>', '<a href="&#106;avascript&colon;alert(1)">x</a>', '<a href=" &#x01;javascript:alert(1)">x</a>',
  '<a href="data:text/html,<script>1</script>">x</a>', '<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>', '<svg onload=alert(1)>', '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">', '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
  '<iframe src="https://evil.example"></iframe>', '<form action="https://evil.example"><input name=password><button>Go</button></form>', '<meta http-equiv="refresh" content="0;url=https://evil.example"><base href="https://evil.example/"><link rel=stylesheet href="https://evil.example/x.css">',
  '<div style="background:url(https://evil.example/t.gif)">x</div>', '<div style="background:u\\72l(https://evil.example/t.gif)">x</div>', '<div style="background:url(&quot;https://evil.example/t.gif&quot;);position:fixed;top:0">x</div>', '<div style="width:expression(alert(1))">x</div>', '<div style="behavior:url(x.htc)">x</div>', '<div style="color:red;/**/background-image:/**/url(//evil.example/a)">x</div>',
  '<style>@import "https://evil.example/x.css"; body{background:url(https://evil.example/t.gif);color:red} @font-face{font-family:x;src:url(https://evil.example/f.woff)}</style>', '<style>a{color:red}</style><style>x{}</sty</style><script>alert(1)</script>', '<style>a::before{content:"</style><img src=x onerror=alert(1)>"}</style>', '<style>input[value^="a"]{background:url(https://evil.example/a)}</style>',
  '<img src="cid:logo@shop.example" srcset="https://evil.example/a.png 2x">', '<table background="https://evil.example/t.gif"><tr><td>x', '<video poster="https://evil.example/p.png" src="https://evil.example/v.mp4"></video>', '<a href="https://user:pass@evil.example/">x</a>', '<img src="http://192.168.1.1/reboot">', '<a href="http://localhost:8080/x">x</a>',
  '<!--><script>alert(1)</script>-->', '<!--><img src=x onerror=alert(1)>', '<!--[if mso]><script>1</script><![endif]--><p>hello</p>', '<p title="a>b" onclick=\'x\'>t</p>', '<a title=\'"><img src=x onerror=alert(1)>\'>x</a>', '<x:script>1</x:script>', '<img src=`x`onerror=alert(1)>', '</script><b>t', '<b <script>alert(1)</script>', '<img\u0000 src=x onerror=1>', '<plaintext><b>x', '<div style="width:calc(1px;color:red">x</div><div style="font-family:\'a;color:red">y</div>', '<style>a{color:rgb(1,2}b{x:y}</style><b>k</b>', '<textarea><img src=x onerror=1></textarea>', '<template><img src=x onerror=1></template>',
];
test('nothing that runs, posts, loads or reaches gets through, pictures on or off', () => { for (const h of HOSTILE) for (const on of [false, true]) { sound(safe(h, on), on); sound(safe(safe(h, on), on), on); } });
test('cut anywhere, or shuffled, it’s still sound', () => {
  let seed = 7; const roll = (n: number) => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return seed % n; };
  for (let i = 0; i < 4000; i++) { let h = ''; for (let k = 0; k < 4; k++) { const x = HOSTILE[roll(HOSTILE.length)]!, a = roll(x.length); h += x.slice(a, a + roll(x.length - a + 1)); } sound(safe(h, i % 2 === 0), i % 2 === 0); }
});
test('ordinary mail keeps its look and its words', () => {
  assert.equal(safe('<p>Hi <b>Maya</b>, see <a href="https://shop.example/a?b=1&amp;c=2">this</a> &amp; that</p>'), '<p>Hi <b>Maya</b>, see <a href="https://shop.example/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer nofollow">this</a> &amp; that</p>');
  assert.equal(safe('<html><head><title>T</title><style>.a{color:#fff;padding:4px 2px}@media (max-width:600px){.a{width:100%!important}}</style></head><body bgcolor="FFEEDD" text="#111111"><td class="a">x</body></html>'), '<style>.a{color:#fff;padding:4px 2px;}@media (max-width:600px){.a{width:100%!important;}}</style><div style="background-color:#FFEEDD;color:#111111;"><td class="a">x</div>');
  assert.equal(safe('5 < 6 and 7 > 2'), '5 &lt; 6 and 7 &gt; 2'); assert.equal(safe('<o:p>word</o:p>'), 'word'); assert.equal(safe('<noscript>plain</noscript>'), 'plain');
  assert.match(safe('<div style="font-family:\'Segoe UI\',Arial;font-size:14px;mso-line-height-rule:exactly">x</div>'), /^<div style="font-family:'Segoe UI',Arial;font-size:14px;">x<\/div>$/);
});
test('pointing at a link never shows something its writer says of it', () => {
  assert.equal(safe('<a href="https://post.lane.example/x" title="https://bank.example"><b title="bank.example">bank.example</b></a><abbr title="Also">a</abbr>'), '<a href="https://post.lane.example/x" target="_blank" rel="noopener noreferrer nofollow"><b>bank.example</b></a><abbr title="Also">a</abbr>');
});
test('tags are balanced, and an end can’t climb out of its cell', () => {
  assert.equal(safe('</div></div><b><i>x</b>y'), '<b><i>x</i></b>y'); assert.equal(safe('<div><table><tr><td></div><b>x</td></tr></table></div>'), '<div><table><tr><td><b>x</b></td></tr></table></div>');
  const many = safe('<p>a'.repeat(1000) + '<b>end</b>'); assert.equal(many.match(/<p>/g)!.length, 1000); assert.match(many, /<b>end<\/b>$/);
  assert.ok(safe('<div>'.repeat(100000) + 'deep').includes('deep'));
});
test('pictures: its own are put in, the web’s wait to be asked, a dot never loads', () => {
  const own = clean('<img src="cid:logo@shop.example" alt="Shop"><img src=cid:gone@x>', look()); assert.equal(own.html, `<img src="${DOT}" alt="Shop"><img alt="">`); assert.equal(own.images, 'none'); assert.deepEqual([...own.used], ['logo@shop.example']);
  const web = '<img src="http://shop.example/a.jpg" width=200 alt="A &quot;hat&quot;"><img src="https://t.example/o.gif" width="1" height="1"><img src="https://t.example/p.gif" style="width:0px">';
  assert.deepEqual({ ...clean(web, look()), used: 0 }, { html: '<img alt="A &quot;hat&quot;" width="200">', images: 'blocked', used: 0 });
  assert.deepEqual({ ...clean(web, look(true)), used: 0 }, { html: '<img src="https://shop.example/a.jpg" alt="A &quot;hat&quot;" width="200">', images: 'shown', used: 0 });
  assert.equal(clean('<img src="https://t.example/o.gif" width="1" height="1"><p>x', look()).images, 'none', 'nothing worth asking for');
  assert.match(clean('<td background="https://shop.example/b.png">x', look(true)).html, /background-image:url\(&quot;https:\/\/shop\.example\/b\.png&quot;\)/);
  assert.equal(safe('<div style="background:#fff url(https://shop.example/b.png) no-repeat">x</div>'), '<div style="background:#fff  no-repeat;">x</div>');
});
test('addresses inside this network aren’t outside', () => { for (const h of ['localhost', 'router', '10.0.0.1', '[::1]', 'nas.local', 'a.internal', 'x.home.arpa', '127.0.0.1.']) assert.equal(outside(h), false, h); assert.ok(outside('shop.example') && outside('a.b.co.uk')); assert.equal(clean('<img src="http://2130706433/x">', look(true)).images, 'none'); });
test('a page made to be slow isn’t', () => {
  for (const h of ['<', '<!--', '<a ', '<style>', '<svg>', '<b x="', '<style>a{', '</', '<style>@media(', '&#', '<p style="a:url(', '<title>', '<p style="color:var ', '<style>a,'].map((x) => x.repeat(200000))) { const t = performance.now(); sound(safe(h)); assert.ok(performance.now() - t < 1500, `${h.slice(0, 12)} took ${Math.round(performance.now() - t)} ms`); }
});
test('styles full of brackets take no longer than their length', () => {
  const n = 60_000; for (const v of ['url('.repeat(n), `${')'.repeat(n)}${'url('.repeat(n)}`, 'url( '.repeat(n), `url("${'url('.repeat(n)}`, `${'url(\''.repeat(n)}`, `url(${' '.repeat(n)}x`]) for (const h of [`<p style="background:${v}">hi</p>`, `<style>p{background:${v}}</style><p>hi`, `<style>p{background:${v}`]) { const t = performance.now(); sound(safe(h)); assert.ok(performance.now() - t < 800, `${h.slice(0, 40)} took ${Math.round(performance.now() - t)} ms`); }
  assert.equal(safe('<p style="background:url(https://shop.example/a.png) no-repeat, url(\'https://shop.example/b(1).png\')">x</p>', true), '<p style="background:url(&quot;https://shop.example/a.png&quot;) no-repeat, url(&quot;https://shop.example/b(1).png&quot;);">x</p>');
});
test('one of its own pictures shown again and again stops somewhere, and so does the page', () => {
  const big = `data:image/png;base64,${'A'.repeat(1_000_000)}`, r = clean('<img src="cid:a">'.repeat(5000), { images: false, picture: () => big }); assert.ok(r.html.length < 10_000_000, `${r.html.length}`); assert.equal(r.html.match(/src="data/g)!.length, 7); assert.ok(r.used.has('a'));
  assert.ok(safe(`<p title='${'"'.repeat(100)}'>`.repeat(30_000)).length < 15_000_000);
});
test('plain words: a link ends where its writer ended it, whatever stands straight after', () => {
  const link = (href: string) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${href}</a>`;
  assert.equal(laidOut('Go <https://lane.example/a?b=1&c=2> now'), `Go &lt;${link('https://lane.example/a?b=1&amp;c=2')}&gt; now`); assert.equal(laidOut('"https://lane.example/a"\r\n& <b>'), `&quot;${link('https://lane.example/a')}&quot;<br>&amp; &lt;b&gt;`);
  assert.equal(laidOut('Maya <maya@lane.example>'), 'Maya &lt;<a href="mailto:maya@lane.example">maya@lane.example</a>&gt;');
});
