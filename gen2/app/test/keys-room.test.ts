// A phone's keyboard, and how tall the page is meanwhile. An iPhone that's asked to make the page shorter can leave it short once the
// keyboard's gone, with the places halfway up the screen, so it's never asked; anything else is, before a thing is drawn.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';

const read = (f: string) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8'), HTML = read('index.html');
const written = HTML.match(/<meta name="viewport" content="([^"]*)"/)![1]!, SHORTER = /interactive-widget=resizes-content/;
/** What the page asks of a browser once theme.js has run in it. */
const asked = (iphone: boolean, theme: string | null = null) => {
  const view = { content: written }, root = { dataset: {} as Record<string, string> };
  runInNewContext(read('theme.js'), { localStorage: { getItem: () => { if (theme === 'off') throw new Error('storage is off'); return theme; } }, CSS: { supports: (k: string, v: string) => iphone && k === '-webkit-touch-callout' && v === 'none' }, document: { documentElement: root, querySelector: (q: string) => q === 'meta[name=viewport]' ? view : q.startsWith('[rel=') ? {} : null }, matchMedia: () => ({ matches: false }), MutationObserver: class { observe() {} } });
  return view.content;
};
test('an iPhone is never asked to make the page shorter for its keyboard', () => {
  assert.doesNotMatch(written, /interactive-widget/, 'nor by the page as it’s sent, which it reads before any script'); assert.equal(asked(true), written); assert.match(written, /viewport-fit=cover/);
});
test('any other phone is, whatever’s kept on it', () => { for (const t of [null, 'dark', 'off']) assert.match(asked(false, t), SHORTER); });
