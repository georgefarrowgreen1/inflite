// What several screens say, said once: which things are news, where a thing opens from its name alone, and an answer's words.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Item } from '@inflite/contract'; import { hrefOf, kindName, kindOf } from '../src/parts/kinds.ts'; import { worthSaying } from '../src/parts/said.ts'; import { linked } from '../../packages/ui/src/more/linked.ts';

type Because = NonNullable<Item['because']>; const because = (by: Because['by'], title: string): Because => ({ by, title, at: '2026-12-21T09:00:00Z' }) as Because;
test('a card says why only when it’s news', () => {
  assert.equal(worthSaying(undefined), false); assert.equal(worthSaying(because('you', 'You changed this')), false, 'what someone did isn’t news to them');
  assert.equal(worthSaying(because('member', 'Tom added this')), false); assert.equal(worthSaying(because('token', 'My script added this')), false, 'and its chip says where it’s from');
  assert.equal(worthSaying(because('member', 'Tom changed this')), true); assert.equal(worthSaying(because('rule', 'Moved from 17:30')), true); assert.equal(worthSaying(because('ask', 'Moved from Sunday')), true);
});
test('something known only by its name opens where it belongs', () => {
  const brief = (type: Item['type'], kind?: string) => ({ id: 'itm_1', type, title: 'It', ...(kind ? { kind } : {}) }) as Parameters<typeof hrefOf>[0];
  for (const [type, kind, to] of [['document', 'note', '/note/itm_1'], ['document', 'list', '/list/itm_1'], ['document', 'file', '/file/itm_1'], ['document', 'folder', '/library/folder/itm_1'], ['document', 'route', '/item/itm_1'], ['person', 'business', '/people/itm_1'], ['trip', undefined, '/trip/itm_1'], ['event', undefined, '/item/itm_1']] as const) assert.equal(hrefOf(brief(type, kind)), to, `${type} ${kind ?? ''}`);
  assert.equal(kindName(brief('document', 'list')), 'List'); assert.equal(kindOf(brief('document', 'route')), 'route');
});
test('addresses in someone’s words are found, and nothing else about them means anything', () => {
  assert.deepEqual(linked('See https://club.example/a_(b)). Or not.'), [{ text: 'See ' }, { text: 'https://club.example/a_(b)', href: 'https://club.example/a_(b)' }, { text: '). Or not.' }]);
  assert.deepEqual(linked('javascript:alert(1) <b>hello</b>'), [{ text: 'javascript:alert(1) <b>hello</b>' }]); assert.deepEqual(linked('ada@lind.example').length, 1); assert.equal(linked('Ask ada@lind.example.', (a) => `/mail/new?to=${encodeURIComponent(a)}`)[1]!.href, '/mail/new?to=ada%40lind.example');
});
test('finding the addresses in someone else’s words takes no longer than reading them, however they’re written', () => {
  const N = 2e6, shapes: Record<string, string> = {
    'closing brackets': 'https://a.example/' + ')'.repeat(N), 'brackets and full stops': 'https://a.example/' + ').'.repeat(N / 2), 'full stops': 'https://a.example/' + '.'.repeat(N) + 'x', 'full stops at the end': 'https://a.example/' + '.'.repeat(N), 'open brackets': 'https://a.example/' + '('.repeat(N / 2) + ')'.repeat(N / 2),
    'letters': 'a'.repeat(N), 'underscores': '_'.repeat(N), 'full stops and letters': 'a.'.repeat(N / 2), 'hyphens after an @': 'a@' + '-'.repeat(N), 'names after an @': 'a@' + 'b.'.repeat(N / 2), 'one @ after another': 'a@'.repeat(N / 2), 'one web address in another': 'https://'.repeat(N / 8), 'nothing but spaces': ' '.repeat(N), 'nothing but email addresses': 'a@b.example '.repeat(N / 12),
  };
  for (const [what, text] of Object.entries(shapes)) {
    const from = performance.now(), bits = linked(text, (a) => `/mail?to=${a}`), took = performance.now() - from;
    assert.equal(bits.map((b) => b.text).join('') === text, true, `every word of ${what} is kept`); assert.ok(took < 1500, `${what} took ${Math.round(took)} ms`); assert.ok(bits.length <= 2001, `${what} makes a page of ${bits.length} parts`);
  }
});
test('an address is taken whole, without what’s only around it', () => {
  const only = (t: string) => linked(t, (a) => `to:${a}`).filter((b) => b.href).map((b) => b.href);
  assert.deepEqual(only('(see https://club.example/a?b=(c)&d=[e]), or “https://two.example/x”. Ask ann.o+club@mail.club.example, or (tom@club.example).'), ['https://club.example/a?b=(c)&d=[e]', 'https://two.example/x', 'to:ann.o+club@mail.club.example', 'to:tom@club.example']);
  assert.equal(only(`https://club.example/${'a'.repeat(1900)}`).length, 1); assert.deepEqual(only(`https://club.example/${'a'.repeat(3000)} then https://club.example/b`), ['https://club.example/b'], 'one too long to be an address stays as words'); assert.deepEqual(only('https:// and @club.example and a@b'), []);
});
