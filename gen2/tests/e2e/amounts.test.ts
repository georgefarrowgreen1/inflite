// Amounts typed as people write them, and numbers a step at a time (packages/ui/src/more/money.tsx): by finger, mouse and key, and photographed in
// every state. The gallery draws them, so nothing has to be running. SHOTS=<folder> keeps the photographs.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import { build } from 'esbuild'; import type { Browser, Locator, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs'; import { styles } from '../../tools/styles.mjs';

const root = resolve(import.meta.dirname, '../..'), dir = mkdtempSync(join(tmpdir(), 'amounts-')), out = process.env.SHOTS ?? join(dir, 'shots');
let b: Browser, names: string[]; const errs: string[] = [];
async function open(at: string, { width = 390, height = 844, touch = false, size }: { width?: number; height?: number; touch?: boolean; /** the reader's own text size */ size?: string } = {}): Promise<Page> {
  const p = await (await b.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, locale: 'en-GB', timezoneId: 'Europe/London' })).newPage(); p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(`${at}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') errs.push(`${at}: ${m.text()}`); });
  await p.goto(`file://${dir}/index.html#${encodeURIComponent(at)}`); if (size) await p.evaluate((s) => { document.documentElement.style.fontSize = s; }, size); await still(p); return p;
}
before(async () => {
  mkdirSync(out, { recursive: true });
  const contents = `import { render } from 'preact'; import { Frame, Stack, Title } from './packages/ui/src/index.ts'; import { views } from './packages/ui/gallery/money.tsx';
    const View = views[decodeURIComponent(location.hash.slice(1))]; window.names = Object.keys(views); if (View) render(<Frame place="library"><Stack><Title title="Money" /><View /></Stack></Frame>, document.getElementById('app'));`;
  const [js, css] = await Promise.all([build({ stdin: { contents, resolveDir: root, loader: 'tsx' }, bundle: true, format: 'iife', jsx: 'automatic', jsxImportSource: 'preact', write: false }), build({ stdin: styles() as never, bundle: true, write: false })]);
  writeFileSync(join(dir, 'index.html'), `<!DOCTYPE html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Amounts</title><style>${css.outputFiles[0]!.text}</style><div id="app"></div><script>${js.outputFiles[0]!.text.replaceAll('</script', '<\\/script')}</script></html>`);
  b = await launch(); const p = await b.newPage(); await p.goto(`file://${dir}/index.html`); names = await p.evaluate(() => (window as never as { names: string[] }).names); await p.close();
}, { timeout: 120_000 });
after(async () => { await b?.close(); rmSync(dir, { recursive: true, force: true }); });

const end = (p: Page) => p.context().close(), box = async (l: Locator) => (await l.boundingBox())!, spin = (p: Page, name: string) => p.getByRole('spinbutton', { name, exact: true }), press = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
/** What it comes to be, once it's been drawn. */
async function is(f: () => Promise<unknown>, want: string | RegExp, why?: string) { let x = ''; for (let i = 0; i < 60; i++) { x = String(await f() ?? '').trim(); if (typeof want === 'string' ? x === want : want.test(x)) return; await new Promise((r) => setTimeout(r, 25)); } if (typeof want === 'string') assert.equal(x, want, why); else assert.match(x, want, why); }
/** What's said with a field, in the order it's said. */
const said = (l: Locator) => l.evaluate((e) => (e.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim()), kept = (p: Page) => p.getByText(/^Kept as/).first().textContent(), aloud = (l: Locator) => l.locator('[aria-live]:not([role])').last().textContent();

test('an amount is taken as it’s written, and what was understood is under it', { timeout: 60_000 }, async () => {
  const p = await open('amount'), f = p.getByLabel('How much was it?'); assert.equal(await said(f), ''); await is(() => kept(p), 'Kept as null');
  for (const [typed, under, keeps] of [['£1,200', '£1,200', 120000], ['52p', '52p', 52], ['3.4k', '£3,400', 340000], ['3,50', '£3.50', 350], ['', '', null]] as const) { await f.fill(typed); await is(() => said(f), under, typed); await is(() => kept(p), `Kept as ${keeps}`); assert.equal(await f.inputValue(), typed, 'what’s typed is left as it is'); await f.blur(); assert.equal(await f.inputValue(), typed); }
  assert.equal(await f.getAttribute('inputmode'), 'decimal'); await end(p);
});
test('it’s said aloud once they stop, and not at every figure', { timeout: 40_000 }, async () => {
  const p = await open('amount'), live = p.locator('.i-amount'); await p.evaluate(() => { const w = window as never as { all: string[] }; w.all = []; const e = document.querySelector('.i-amount > [aria-live]')!; new MutationObserver(() => { if (e.textContent) w.all.push(e.textContent); }).observe(e, { childList: true, characterData: true, subtree: true }); });
  await p.getByLabel('How much was it?').pressSequentially('3.4k', { delay: 60 }); await is(() => aloud(live), '£3,400'); assert.deepEqual(await p.evaluate(() => (window as never as { all: string[] }).all), ['£3,400']); await end(p);
});
test('nothing under the field moves as it’s written, or when it’s left', { timeout: 40_000 }, async () => {
  for (const view of ['amount', 'amount with a hint']) { const p = await open(view), f = p.getByLabel('How much was it?'), next = p.getByText(/^Kept as/).first(), y = (await box(next)).y; for (const t of ['4', '42.10', 'lots', '']) { await f.fill(t); assert.equal((await box(next)).y, y, `${view}: “${t}”`); } await end(p); }
});
test('what isn’t an amount is told why, once they’ve left it, and can’t be saved', { timeout: 60_000 }, async () => {
  const p = await open('amount unclear'), f = p.getByLabel('How much was it?'), add = press(p, 'Add'), alert = p.getByRole('alert'); assert.equal(await add.isDisabled(), true);
  await f.fill('$50'); await p.waitForTimeout(100); assert.equal(await alert.count(), 0, 'not while it’s being written'); assert.equal(await add.isDisabled(), true); await f.blur(); await is(() => alert.textContent(), 'This is in £, not $.'); assert.equal(await f.getAttribute('aria-invalid'), 'true'); await is(() => said(f), 'This is in £, not $.');
  await f.focus(); await f.fill('$5'); assert.equal(await alert.count(), 1, 'it stays until it’s put right'); await f.fill('5'); await is(() => alert.count(), '0'); assert.equal(await add.isDisabled(), false); await f.fill('5x'); await p.waitForTimeout(100); assert.equal(await alert.count(), 0, 'and being written again it’s left alone again'); assert.equal(await add.isDisabled(), true); await end(p);
});
test('Enter is for an amount, and one that isn’t is told why instead', { timeout: 40_000 }, async () => {
  const p = await open('amount unclear'), f = p.getByLabel('How much was it?'), added = p.getByRole('heading', { name: 'Added' }); await f.fill('$50'); await f.press('Enter'); await is(() => p.getByRole('alert').textContent(), 'This is in £, not $.'); assert.equal(await added.count(), 0, 'and nothing’s added'); await f.fill('50'); await f.press('Enter'); await added.waitFor(); await end(p);
});
test('a screen can put an amount there, and one that keeps what’s unclear as nothing doesn’t lose what’s being typed', { timeout: 60_000 }, async () => {
  const p = await open('amount in the way of nothing kept'), f = p.getByLabel('How much was it?'); await press(p, 'Use £42.10').click(); await is(() => f.inputValue(), '42.10'); await is(() => said(f), '£42.10');
  await f.focus(); await f.press('End'); await f.pressSequentially('x'); await p.waitForTimeout(100); assert.equal(await f.inputValue(), '42.10x'); await f.press('Backspace'); await is(() => said(f), '£42.10'); await press(p, 'Clear it').click(); await is(() => f.inputValue(), ''); await end(p);
});
test('another currency reads the same words again, and the screen is told', { timeout: 60_000 }, async () => {
  const p = await open('amount in another currency'), f = p.getByLabel('How much was it?'), c = p.getByLabel('Currency'); await f.fill('1200'); await is(() => kept(p), 'Kept as 120000'); await c.selectOption('JPY'); await is(() => said(f), '¥1,200'); await is(() => kept(p), 'Kept as 1200');
  await c.selectOption('GBP'); await f.fill('10.50'); await c.selectOption('JPY'); await is(() => said(f), 'Write it as a whole number, like 1,200.'); await is(() => kept(p), 'Kept as unclear'); await c.selectOption('USD'); await is(() => said(f), '$10.50'); await is(() => kept(p), 'Kept as 1050'); await end(p);
});
test('a price is in pounds, and may have parts of a penny', { timeout: 40_000 }, async () => {
  const p = await open('price'), f = p.getByLabel('Price each'); await f.fill('914.25p'); await is(() => said(f), '£9.1425'); await is(() => kept(p), 'Kept as 9.1425'); await press(p, 'Use 52.4p').click(); await is(() => f.inputValue(), '0.524'); await is(() => said(f), '52.4p'); await press(p, 'Use £9.14').click(); await is(() => kept(p), 'Kept as 9.14'); await end(p);
});

test('a number goes a step at a time by its buttons, by finger and by mouse, and says where it is', { timeout: 60_000 }, async () => {
  for (const touch of [false, true]) {
    const p = await open('split', { touch }), maya = spin(p, 'Maya’s parts'), up = press(p, 'Maya’s parts, up'), go = (l: Locator, force = false) => touch ? l.tap({ force }) : l.click({ force }); assert.equal(await maya.getAttribute('aria-valuetext'), '2 parts'); const at = await box(up), down = await box(press(p, 'Maya’s parts, down'));
    await go(up); await is(() => maya.inputValue(), '3'); await is(() => aloud(p.locator('.i-step').first()), '3 parts'); await p.getByText('£72.00').waitFor(); for (let i = 0; i < 8; i++) await go(up); await is(() => maya.inputValue(), '11'); assert.deepEqual([await box(up), await box(press(p, 'Maya’s parts, down'))], [at, down], 'the buttons stay under the finger');
    await go(press(p, 'Tom’s parts, down')); await is(() => spin(p, 'Tom’s parts').getAttribute('aria-valuetext'), '0 parts'); const none = press(p, 'Tom’s parts, down'); assert.equal(await none.getAttribute('aria-disabled'), 'true'); await go(none, true); assert.equal(await spin(p, 'Tom’s parts').inputValue(), '0'); await end(p);
  }
});
test('held down it goes on, and letting go or sliding off stops it', { timeout: 40_000 }, async () => {
  const p = await open('steps with no end'), n = async () => Number((await spin(p, 'Above or below').inputValue()).replace('−', '-')), at = await box(press(p, 'Above or below, up')); await p.mouse.move(at.x + 22, at.y + 22); await p.mouse.down(); await p.waitForFunction(() => Number(document.querySelector<HTMLInputElement>('[role=spinbutton]')!.value.replace('−', '-')) >= 1); await p.mouse.up();
  const was = await n(); await p.waitForTimeout(300); assert.equal(await n(), was, 'letting go isn’t one more'); await p.mouse.down(); await p.waitForFunction((x) => Number(document.querySelector<HTMLInputElement>('[role=spinbutton]')!.value) > x, was); await p.mouse.move(5, 5); const then = await n(); await p.waitForTimeout(300); assert.ok(await n() - then <= .5); await p.mouse.up();
  const last = await n(); await press(p, 'Above or below, up').click(); await is(n, String(last + .5), 'and the next press is one step');
  // (a screen reader's press has no pointer in it. One that comes after a hold that slid off still counts)
  await p.mouse.move(at.x + 22, at.y + 22); await p.mouse.down(); await p.waitForFunction((x) => Number(document.querySelector<HTMLInputElement>('[role=spinbutton]')!.value) > x, last + .5); await p.mouse.move(5, 5); await p.mouse.up(); const slid = await n(); await press(p, 'Above or below, up').evaluate((e) => (e as HTMLElement).click()); await is(n, String(slid + .5));
  // (with Control held it's a Mac's right button: a menu opens, and the letting go never comes)
  await p.mouse.move(at.x + 22, at.y + 22); await p.keyboard.down('Control'); await p.mouse.down(); await p.waitForTimeout(700); assert.equal(await n(), slid + .5); await p.mouse.up(); await p.keyboard.up('Control'); await end(p);
});
test('by key it’s one stop for Tab, and the arrows move it', { timeout: 60_000 }, async () => {
  const p = await open('steps', { width: 1366 }), g = spin(p, 'Growth a year'), text = () => g.getAttribute('aria-valuetext'); await g.focus(); assert.deepEqual([await text(), await g.getAttribute('aria-valuemin'), await g.getAttribute('aria-valuemax'), await g.getAttribute('aria-valuenow')], ['3.1%', '-5', '10', '3.1']);
  for (const [key, to] of [['ArrowUp', '3.5%'], ['ArrowDown', '3%'], ['PageUp', '8%'], ['PageUp', '10%'], ['PageDown', '5%'], ['PageDown', '0%'], ['ArrowDown', '−0.5%'], ['PageDown', '−5%'], ['ArrowDown', '−5%']] as const) { await g.press(key); await is(text, to, key); } assert.equal(await g.inputValue(), '−5');
  await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => document.activeElement!.getAttribute('aria-label')), 'For how long'); await end(p);
});
test('a step is from what’s written there, taken yet or not', { timeout: 40_000 }, async () => {
  const p = await open('steps', { width: 1366 }), g = spin(p, 'Growth a year'), y = spin(p, 'For how long'); await g.fill('15'); await g.press('ArrowDown'); await is(() => g.getAttribute('aria-valuetext'), '9.5%', 'the most it can be, less a step'); await is(() => said(g), '');
  await y.focus(); await y.fill('0'); await y.press('ArrowUp'); await is(() => y.getAttribute('aria-valuetext'), '2 years'); await y.fill('30'); await y.fill('3'); await y.fill(''); await y.press('ArrowUp'); await is(() => y.getAttribute('aria-valuetext'), '3 years', 'rubbed out, it’s from what it was'); await end(p);
});
test('it can be typed: finer than a step, never past an end, and rubbed out it’s as it was', { timeout: 60_000 }, async () => {
  const p = await open('steps', { width: 1366 }), g = spin(p, 'Growth a year'), text = () => g.getAttribute('aria-valuetext'), note = () => said(g); await g.click(); await p.keyboard.type('2.75'); await is(text, '2.75%', 'a press takes all of it, so typing starts again'); await g.blur(); assert.equal(await g.inputValue(), '2.75');
  await g.fill('15'); await is(note, '10% at most'); assert.equal(await g.getAttribute('aria-invalid'), 'true'); await is(text, '2.75%', 'and isn’t taken'); await g.press('Tab'); await is(text, '10%'); await is(note, '10% at most', 'it says why it isn’t 15'); assert.equal(await g.getAttribute('aria-invalid'), null); await g.fill('-9'); await is(note, '−5% at least'); await g.press('Enter'); await is(text, '−5%');
  await g.press('ArrowUp'); await is(note, ''); await is(text, '−4.5%'); const y = spin(p, 'For how long'), note2 = () => said(y); await y.focus(); await y.press('End'); await y.press('Backspace'); await is(() => y.getAttribute('aria-valuetext'), '2 years'); await y.press('Backspace'); await y.blur(); await is(() => y.getAttribute('aria-valuetext'), '20 years', 'what it was when they came to it'); assert.equal(await y.inputValue(), '20'); await y.fill('0'); await p.waitForTimeout(100); assert.equal(await note2(), '', 'it may yet be 05, so nothing’s said while it’s written'); await y.blur(); await is(note2, '1 year at least'); await is(() => y.getAttribute('aria-valuetext'), '1 year'); await y.fill('20'); await is(note2, ''); await y.blur(); await y.fill('two'); await y.blur(); assert.equal(await y.inputValue(), '20'); await y.fill('1'); await is(() => y.getAttribute('aria-valuetext'), '1 year'); await end(p);
});
test('a bill is split by what’s typed, and what’s left is shown to the others', { timeout: 60_000 }, async () => {
  const p = await open('split'); await p.getByRole('radio', { name: 'By amount' }).click(); assert.equal(await p.getByLabel('Tom').getAttribute('placeholder'), '£40.00, what’s left'); await p.getByLabel('Tom').fill('£50'); await is(() => p.getByLabel('Ada').getAttribute('placeholder'), '£30.00, what’s left'); await p.getByLabel('Ada').fill('28'); await p.getByText('£2.00 still to place').waitFor(); await p.getByLabel('Ada').fill('thirty'); await p.getByText('One of these can’t be read').waitFor();
  // (the words go with the field, so one that comes back empty has nothing in it that can't be read)
  await p.getByRole('radio', { name: 'By parts' }).click(); await p.getByRole('radio', { name: 'By amount' }).click(); await is(() => p.getByLabel('Tom').inputValue(), '50'); assert.equal(await p.getByLabel('Ada').inputValue(), ''); await is(() => p.getByLabel('Ada').getAttribute('placeholder'), '£30.00, what’s left'); await p.getByText('It comes to £120.00').waitFor(); await end(p);
});

test('every state, at every size, in light and dark', { timeout: 400_000 }, async () => {
  const wrong: string[] = []; for (const n of names) { const p = await open(n), name = n.replace(/\W+/g, '-'); wrong.push(...(await look(p, name, out, { long: true })).map((x) => `${n}: ${x}`)); await end(p); }
  // (and as they are with something wrong with them)
  for (const [n, does] of [['amount unclear', async (p: Page) => { await p.getByLabel('How much was it?').fill('$50'); await p.getByLabel('How much was it?').blur(); }], ['steps', async (p: Page) => { await spin(p, 'Growth a year').fill('15'); }], ['split', async (p: Page) => { await p.getByRole('radio', { name: 'By amount' }).click(); await p.getByLabel('Tom').fill('3.4k'); }]] as const) { const p = await open(n); await does(p); wrong.push(...(await look(p, `${n.replace(/\W+/g, '-')}-said`, out)).map((x) => `${n}, said: ${x}`)); await end(p); } assert.deepEqual(wrong, []);
});
test('a number has its unit beside it, stays between its buttons, and what’s wrong with it is in red', { timeout: 60_000 }, async () => {
  // (from the last of the number's own words to the first of the unit's, in the letters' own width)
  const gap = (p: Page, name: string) => spin(p, name).evaluate((e) => { const as = e.previousElementSibling!, unit = e.parentElement!.nextElementSibling!, a = document.createRange(), b = document.createRange(); a.selectNodeContents(as); b.selectNodeContents(unit); return (b.getBoundingClientRect().left - a.getBoundingClientRect().right) / parseFloat(getComputedStyle(e).fontSize); });
  let p = await open('steps'); assert.ok(Math.abs(await gap(p, 'Growth a year')) < .05, 'a % is up against it'); const years = await gap(p, 'For how long'); assert.ok(years > .2 && years < .35, `a word is a space away: ${years}`);
  const own = spin(p, 'Copies').locator('xpath=ancestor::div[@class="i-step-in"]'); assert.ok((await box(own)).x < 60, 'on its own it starts where everything does');
  await spin(p, 'Growth a year').fill('15'); const note = p.getByText('10% at most'); await note.waitFor(); assert.equal(await note.evaluate((e) => getComputedStyle(e).color === (() => { const x = document.createElement('i'); x.style.color = 'var(--bad)'; document.documentElement.appendChild(x); const c = getComputedStyle(x).color; x.remove(); return c; })()), true); await end(p);
  p = await open('split'); const row = await box(p.getByText('Maya', { exact: true }).first()), up = await box(press(p, 'Maya’s parts, up')); assert.ok(up.y < row.y + row.height, 'a short name and its parts share a line on a phone'); await end(p);
  for (const n of names.filter((x) => /^(split|steps)/.test(x))) for (const size of ['100%', '200%']) { p = await open(n, { width: 320, height: 640, touch: true, size }); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.i-step-in')].flatMap((e) => { const [down, up] = [...e.querySelectorAll('button')].map((x) => x.getBoundingClientRect()), all = [...e.querySelectorAll('.i-step-now span')].map((x) => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect(); }); return all.some((r) => r.left < down!.right - 1 || r.right > up!.left + 1) ? [e.textContent] : []; })), [], `${n} at ${size}`); await end(p); }
});
test('with text twice the size on a small phone, nothing is cut off', { timeout: 120_000 }, async () => {
  for (const n of names) { const p = await open(n, { width: 320, height: 640, touch: true, size: '200%' }); const over = await p.evaluate(() => [...document.querySelectorAll('main *, dialog[open] *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.closest('.i-sr, svg') && (r.right > innerWidth + 1 || r.left < -1); }).map((e) => `${e.tagName}.${(e as HTMLElement).className} ${e.textContent!.slice(0, 30)}`)); assert.deepEqual(over, [], n); if (/^(split|steps)/.test(n)) await p.screenshot({ path: join(out, `${n.replace(/\W+/g, '-')}-large.png`), fullPage: true }); await end(p); }
});
test('nothing went wrong on the way', () => assert.deepEqual(errs, []));
