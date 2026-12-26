// Whether measured.ts sees what it's there to see: a page with one thing wrong with it at a time, and one with nothing wrong. Without this, a test that
// finds no fault might only have stopped looking.
import { after, before, describe, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { looking } from './measured.ts';

let b: Browser; before(async () => { b = await launch(); }, { timeout: 60_000 }); after(() => b?.close());
const BIG = 'min-width: 48px; min-height: 48px;', PAD = '<p>Some words, to be read.</p>';
/** What's wrong with a page that has this in it, by hand unless it says otherwise. */
async function faults(inside: string, { hand = true, css = '' } = {}): Promise<string[]> {
  const c = await b.newContext({ hasTouch: hand, reducedMotion: 'reduce' }), p = await c.newPage(); try {
    await p.setContent(`<!DOCTYPE html><html lang="en-GB"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lamps</title><style>:root { color-scheme: light dark; } body { margin: 16px; font: 1rem/1.5 sans-serif; background: Canvas; color: CanvasText; } h1 { font-size: 1.5rem; } button { font: inherit; } ${css}</style></head><body><main><h1>Lamps</h1>${inside}</main></body></html>`);
    const look = await looking(p); await look('it', p.getByRole('heading')); return look.faults();
  } finally { await c.close(); }
}
const wrong: [what: string, html: string, says: RegExp, o?: { hand?: boolean; css?: string }][] = [
  ['words cut off at the side', '<p style="width: 4rem; overflow: hidden; white-space: nowrap">Everything we need</p>', /^cut off at the side: “Everything we need”/],
  ['words shortened until nothing’s left of them', '<p style="width: 2rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis">Everything we need</p>', /^shortened to almost nothing/],
  ['a line cut through', `<p style="height: .6rem; overflow: hidden">Half of this</p>${PAD}`, /^cut off above or below: “Half of this”/],
  ['a page that can be pushed sideways', '<div style="width: 2000px">Wide</div>', /^the page can be pushed sideways/],
  ['words with something over them', '<div style="position: relative"><p>Under it</p><div style="position: absolute; inset: 0; background: Canvas"></div></div>', /^covered: “Under it”/],
  ['two lots of words in one place', '<div style="position: relative; height: 3rem"><span style="position: absolute; inset: 0 auto auto 0">One of them</span><span style="position: absolute; inset: 2px auto auto 4px">The other one</span></div>', /^one over the other: /],
  ['words too faint', '<p style="color: #c8c8c8; background: #fff">Hardly there</p>', /^color-contrast: /],
  ['words too faint in the dark alone', '<p class="faint">Hardly there</p>', /^color-contrast: .*\[it, 390 dark; it, 320 dark; it, 820 dark\]$/, { css: '@media (prefers-color-scheme: dark) { .faint { color: #444; } }' }],
  ['a picture too faint, on a button that’s nothing else', `<button class="i-round" aria-label="Add a lamp" style="${BIG} background: #fff; border: 0"><svg width="24" height="24" style="stroke: #ddd; fill: none"><path d="M4 12h16"/></svg></button>`, /^too faint: the picture in “Add a lamp”/],
  ['a button with no name', `<button style="${BIG}"></button>`, /^button-name: /],
  ['a button too small for a thumb', '<button style="width: 36px; height: 36px; padding: 0">On</button>', /^under 44px: “On”, 36 by 36/],
  ['a button too small for a mouse', '<button style="width: 18px; height: 18px; padding: 0; font-size: 8px">On</button>', /^under 24px: “On”, 18 by 18/, { hand: false }],
  ['a button with something over it', `<div style="position: relative"><button style="${BIG}">Light it</button><div style="position: absolute; inset: 0; background: Canvas"></div></div>`, /^can’t be pressed: “Light it”/],
  ['a hint that doesn’t fit', '<input aria-label="Where" placeholder="Anywhere at all that has a roof" style="width: 5rem; min-height: 48px; font: inherit">', /^its hint doesn’t fit: “Anywhere at all that has a roof”/],
  ['two buttons that are each the one to press', `<button data-kind="go" style="${BIG}">Light it</button> <button data-kind="go" style="${BIG}">Fill it</button>`, /^more than one lime button: “Light it”, “Fill it” \[/],
  ['what’s only too wide at 320', '<div style="width: 340px">Wide</div>', /^the page can be pushed sideways.*\[it, 320.*\]$/],
  ['what’s only cut off with the words twice the size', '<p style="height: 26px; overflow: hidden">Light it</p>', /^cut off above or below: “Light it”.*\[it, 390 twice the size; it, 320 twice the size; it, 820 twice the size\]$/],
];

describe('what’s measured', { concurrency: 4 }, () => {
  test('a page with nothing wrong has nothing said of it', { timeout: 60_000 }, async () => { for (const hand of [true, false]) assert.deepEqual(await faults(`${PAD}<button data-kind="go" style="${BIG}">Light it</button>`, { hand }), []); });
  for (const [what, html, says, o] of wrong) test(what, { timeout: 60_000 }, async () => { const all = await faults(html, o); assert.ok(all.some((x) => says.test(x)), `it said: ${all.join('\n') || 'nothing'}`); });
});
