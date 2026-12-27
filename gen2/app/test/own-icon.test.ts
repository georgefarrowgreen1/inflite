// The icon chosen for this device: what the page puts on its tab, and gives a phone, as it opens and when the theme or the choice changes.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';

const at = (f: string) => new URL(`../public/${f}`, import.meta.url);
/** The page once theme.js has run in it, with what this device keeps. */
function page(o: { icon?: string; theme?: string; night?: boolean; off?: boolean; alone?: boolean } = {}) {
  const links: Record<string, { href?: string }> = { icon: {}, 'apple-touch-icon': {}, manifest: {} }, root = { dataset: {} as Record<string, string> }, sun = { matches: !!o.night, onchange: () => {} }; let seen = () => {};
  runInNewContext(readFileSync(at('theme.js'), 'utf8'), {
    localStorage: { getItem: (k: string) => { if (o.off) throw new Error('storage is off'); return (k === 'icon' ? o.icon : k === 'theme' ? o.theme : null) ?? null; } }, CSS: { supports: () => true }, matchMedia: () => sun,
    MutationObserver: class { constructor(then: () => void) { seen = then; } observe() {} }, document: { documentElement: root, querySelector: (q: string) => q === '[data-home]' ? o.alone ? {} : null : links[/^\[rel=(.+)\]$/.exec(q)![1]!] },
  });
  return { its: root.dataset, sun, changed: () => { seen(); }, has: () => [links.icon!.href, links['apple-touch-icon']!.href, links.manifest!.href] };
}
const of = (icon: string, theme: string) => [`/icons/${icon}/${theme}.svg`, `/icons/${icon}/180.png`, `/icons/${icon}/manifest.webmanifest`];

test('it’s Porcelain until another’s chosen, and anything else that’s kept is no choice', () => { for (const o of [{}, { icon: 'porcelain' }, { icon: '../../elsewhere' }, { off: true }]) assert.deepEqual(page(o).has(), of('porcelain', 'light')); });
test('the one that’s chosen is there as InFlite opens, for the theme that’s showing', () => {
  assert.deepEqual(page({ icon: 'petal', night: true }).has(), of('petal', 'dark')); assert.deepEqual(page({ icon: 'daybreak', theme: 'light', night: true }).has(), of('daybreak', 'light')); assert.deepEqual(page({ icon: 'daybreak', theme: 'dark' }).has(), of('daybreak', 'dark'));
});
test('it changes with the choice, the theme and the device', () => {
  const p = page(); p.its.icon = 'petal'; p.changed(); assert.deepEqual(p.has(), of('petal', 'light')); p.sun.matches = true; p.sun.onchange(); assert.deepEqual(p.has(), of('petal', 'dark')); p.its.theme = 'light'; p.changed(); assert.deepEqual(p.has(), of('petal', 'light'));
});
test('an app that’s by itself keeps its own', () => { assert.deepEqual(page({ icon: 'petal', alone: true }).has(), [undefined, undefined, undefined]); });
test('every picture’s there', () => { for (const i of ['porcelain', 'daybreak', 'petal']) for (const f of ['light.svg', 'dark.svg', '180.png', '192.png', '512.png', 'maskable-512.png']) assert.ok(existsSync(at(`icons/${i}/${f}`)), `${i}/${f}`); });
