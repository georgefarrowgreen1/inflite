// The parts every screen stands on, by finger, mouse and key, at every width, and photographed in every state. The gallery draws them
// (packages/ui/gallery/ground.tsx), so nothing has to be running. SHOTS=<folder> keeps the photographs, and PART=<name> photographs only that.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import { build } from 'esbuild'; import type { Browser, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs'; import { styles } from '../../tools/styles.mjs';

const root = resolve(import.meta.dirname, '../..'), dir = mkdtempSync(join(tmpdir(), 'look-parts-')), out = process.env.SHOTS ?? join(dir, 'shots'), WIDE = { width: 1366, height: 860 }, MIDDLE = { width: 820, height: 1180 }, PHONE = { width: 390, height: 844 }, LARGE = { width: 1920, height: 1080 };
let b: Browser, names: string[]; const errs: string[] = [];
async function open(at: string, size: { width: number; height: number } = WIDE, more: { hasTouch?: boolean; isMobile?: boolean; forcedColors?: 'active' } = {}): Promise<Page> {
  const p = await (await b.newContext({ viewport: size, locale: 'en-GB', timezoneId: 'Europe/London', ...more })).newPage(); p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(`${at}: ${e.message}`)); await p.goto(`file://${dir}/index.html#${at}`); await still(p); return p;
}
before(async () => {
  mkdirSync(out, { recursive: true });
  const contents = `import { render } from 'preact'; import { Frame, Stack, Title } from './packages/ui/src/index.ts'; import { views } from './packages/ui/gallery/ground.tsx';
    window.names = Object.keys(views); const name = location.hash.slice(1), View = views[name], own = ['parts', 'asides', 'alone'].includes(name);
    if (View) render(name.startsWith('screen') ? <View /> : <Frame place="library">{own ? <View /> : <Stack><Title title="Parts" /><View /></Stack>}</Frame>, document.getElementById('app'));`;
  const [js, css] = await Promise.all([build({ stdin: { contents, resolveDir: root, loader: 'tsx' }, bundle: true, format: 'iife', jsx: 'automatic', jsxImportSource: 'preact', write: false }), build({ stdin: styles() as never, bundle: true, write: false })]);
  writeFileSync(join(dir, 'index.html'), `<!DOCTYPE html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Parts</title><style>${css.outputFiles[0]!.text}</style><div id="app"></div><script>${js.outputFiles[0]!.text.replaceAll('</script', '<\\/script')}</script></html>`);
  b = await launch(); const p = await b.newPage(); await p.goto(`file://${dir}/index.html`); names = await p.evaluate(() => (window as never as { names: string[] }).names); await p.close();
}, { timeout: 120_000 });
after(async () => { await b?.close(); rmSync(dir, { recursive: true, force: true }); });

const box = async (p: Page, at: string) => (await p.locator(at).first().boundingBox())!, end = (p: Page) => p.context().close(), focused = (p: Page) => p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '');
const css = (p: Page, at: string, what: string) => p.locator(at).first().evaluate((e, w) => getComputedStyle(e).getPropertyValue(w), what), within = (p: Page) => p.evaluate(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('main *, #pane *')].filter((e) => !e.closest('.i-sr, svg, .i-slim') && e.getBoundingClientRect().width > 0 && (e.getBoundingClientRect().right > w + 1 || e.getBoundingClientRect().left < -1)).map((e) => `${e.className || e.tagName}: ${(e.textContent ?? '').slice(0, 30)}`).slice(0, 4); });

test('a place’s parts are in a row where there’s room, and what it can do is never out of reach', { timeout: 60_000 }, async () => {
  for (const size of [MIDDLE, WIDE]) {
    const p = await open('asides', size), row = p.getByRole('navigation', { name: 'Inbox' }); assert.deepEqual(await row.getByRole('link').allInnerTexts(), ['Inbox', 'Sent', 'Archive']); assert.equal(await row.locator('[aria-current=page]').innerText(), 'Inbox');
    // (by key: past the menu, through the parts in order)
    await p.locator('.i-title button').first().focus(); assert.equal(await focused(p), 'More for Inbox'); await p.keyboard.press('Enter'); await p.getByRole('menu').waitFor(); assert.deepEqual(await p.getByRole('menuitem').allInnerTexts(), ['maya@me.example', 'Mark all as read']); assert.equal(await focused(p), 'maya@me.example'); await p.keyboard.press('ArrowDown'); assert.equal(await focused(p), 'Mark all as read'); await p.keyboard.press('Escape'); assert.equal(await focused(p), 'More for Inbox');
    // (and it's in the menu the moment there is one, so the next key's never lost. What watches for it is there before the key's pressed)
    await p.evaluate(() => { Object.assign(globalThis, { at: new Promise<string>((done) => new MutationObserver((_, o) => { if (!document.querySelector('[role=menu]')) return; o.disconnect(); done(document.activeElement?.textContent ?? ''); }).observe(document.body, { childList: true, subtree: true })) }); });
    await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => (globalThis as unknown as { at: Promise<string> }).at), 'maya@me.example'); await p.keyboard.press('Escape');
    await row.getByRole('link', { name: 'Inbox' }).focus(); await p.keyboard.press('Tab'); assert.equal(await focused(p), 'Sent'); await end(p);
  }
  const p = await open('asides', PHONE, { hasTouch: true, isMobile: true }); assert.equal(await p.getByRole('navigation', { name: 'Inbox' }).count(), 0); assert.equal(await p.getByRole('button', { name: 'More for Inbox' }).count(), 0); await p.getByRole('button', { name: 'Inbox' }).tap(); assert.equal(await p.getByRole('menuitem').count(), 5, 'all of it');
  // (turned on its side, it changes over by itself)
  await p.keyboard.press('Escape'); await p.setViewportSize({ width: 844, height: 390 }); await p.getByRole('navigation', { name: 'Inbox' }).waitFor(); assert.equal(await p.locator('h1').count(), 1); assert.ok((await box(p, '.i-parts a')).height >= 44, 'and a finger has room'); await end(p);
});
test('an open item at 1920 isn’t stretched, and neither is its list', { timeout: 60_000 }, async () => {
  const p = await open('screen-open', LARGE), list = await box(p, '.i-list'), pane = await box(p, '#pane'), read = await box(p, '#pane .i-detail'); assert.deepEqual([list.x, list.width, pane.x], [200, 640, 840]); assert.equal(read.width, 760); assert.ok(Math.abs((read.x - pane.x) - (1920 - read.x - read.width)) <= 2, 'in the middle of its room'); await end(p);
  const at = async (name: string, of: string) => { const q = await open(name, LARGE), r = await box(q, of); await end(q); return r; }; assert.equal((await at('screen-wide', '#main .i-card')).width, 1080); assert.equal((await at('screen-fill', '#main .i-card')).width, 1920 - 200 - 40, 'a week has all of it'); assert.ok((await at('screen-chat', '#pane .i-card')).width > 1000, 'and so has a chat');
  const q = await open('screen-open', WIDE), l = await box(q, '.i-list'), d = await box(q, '#pane'); assert.ok(Math.abs(l.width - (1366 - 200) / 2.1) < 1 && Math.abs(l.x + l.width - d.x) < 1); await end(q);
});
test('the list under an open item can still be pressed at the middle width, and is itself again while it’s used', { timeout: 60_000 }, async () => {
  const p = await open('screen-open', MIDDLE), veil = () => p.locator('.i-frame').evaluate((e) => { const c = getComputedStyle(e, '::after'); return c.content === 'none' ? null : Number(c.opacity); }); await p.mouse.move(700, 500); await p.waitForTimeout(300); assert.equal(await veil(), 1);
  const row = await box(p, '.i-list .i-li'); await p.mouse.move(row.x + 60, row.y + 20); await p.waitForTimeout(300); assert.equal(await veil(), 0); await p.mouse.click(row.x + 60, row.y + 20); assert.equal(await p.evaluate(() => location.hash), '#packing'); await p.mouse.move(700, 500);
  await p.locator('.i-list .i-parts a').first().focus(); await p.keyboard.press('Tab'); await p.waitForTimeout(300); assert.equal(await veil(), 0, 'the keyboard as well'); await end(p); for (const [name, size] of [['screen-open', WIDE], ['screen', MIDDLE]] as const) { const q = await open(name, size); assert.equal(await q.locator('.i-frame').evaluate((e) => getComputedStyle(e, '::after').content), 'none'); await end(q); }
});
test('row actions come with the keyboard as well as the pointer, and move nothing', { timeout: 60_000 }, async () => {
  const p = await open('rows'), row = p.locator('.i-li').first(), later = row.locator('.i-later'), seen = () => later.evaluate((e) => Number(getComputedStyle(e).opacity)), words = () => row.locator('.i-li-b').boundingBox(); await p.mouse.move(5, 5); assert.equal(await seen(), 0); const was = await words();
  await row.hover(); await p.waitForTimeout(300); assert.equal(await seen(), 1); assert.deepEqual(await words(), was); await row.getByRole('button', { name: /^Archive/ }).click(); await p.mouse.move(5, 5); await p.evaluate(() => (document.activeElement as HTMLElement).blur()); await p.waitForTimeout(300); assert.equal(await seen(), 0);
  await row.locator('.i-open').focus(); await p.keyboard.press('Tab'); await p.waitForTimeout(300); assert.match(await focused(p), /^Archive/); assert.equal(await seen(), 1); await end(p);
  for (const [size, more] of [[PHONE, { hasTouch: true, isMobile: true }], [MIDDLE, {}], [WIDE, { hasTouch: true, isMobile: true }]] as const) { const q = await open('rows', size, more); assert.equal(await css(q, '.i-later', 'display'), 'none'); await q.getByRole('button', { name: /^More for/ }).first().click(); await q.getByRole('menuitem', { name: 'Archive' }).waitFor(); await end(q); }
});
test('a row’s menu lies over the rows under it, buttons and all', { timeout: 30_000 }, async () => {
  for (const [name, size] of [['rows', PHONE], ['rows', WIDE], ['screen-open', WIDE]] as const) { const p = await open(name, size), more = p.getByRole('button', { name: 'More for Saturday’s ride: the long way round, if it’s dry' }); await p.locator('.i-li', { has: more }).hover(); await more.click(); await p.locator('.i-pop').waitFor();
    assert.deepEqual(await p.locator('.i-pop').evaluate((e) => { const r = e.getBoundingClientRect(), on = new Set<string>(); for (let y = r.top + 14; y < r.bottom - 8; y += 6) for (let x = r.left + 14; x < r.right - 8; x += 6) { const at = document.elementFromPoint(x, y); if (!e.contains(at)) on.add(at?.className.toString() ?? 'nothing'); } return [...on]; }), [], `${name} at ${size.width}`); await end(p); }
});
test('a sheet looks the same whatever it was opened from', { timeout: 30_000 }, async () => {
  const p = await open('asides', PHONE), at = (host: string) => p.evaluate((host) => {
    const d = document.createElement('dialog'), box = document.createElement('div'); d.className = 'i-sheet'; d.innerHTML = '<header><h2>New bill</h2><button class="i-round">x</button></header><div><p class="i-text">Words</p><div class="i-field"><label>Who</label><p class="i-err">Say who</p><p class="i-hint">Hint</p></div><b>Bold</b><div class="i-ls"><div class="i-li"><span class="i-tile"></span><b>Row</b><button class="i-btn">Do</button></div></div><div class="i-card"><button class="i-btn">Do</button></div></div><footer><button class="i-btn">Add</button></footer>';
    box.className = host; if (host === 'i-pane') box.dataset.open = ''; (host === 'i-title-end' ? document.querySelector<HTMLElement>('.i-title')! : document.body).appendChild(box); box.appendChild(d); d.showModal();
    const all = [d, ...d.querySelectorAll('*')].map((e) => { const c = getComputedStyle(e); return [e.tagName, e.className, c.color, c.fontSize, c.fontWeight, c.lineHeight, c.textAlign, c.whiteSpace, e === d ? '' : c.marginTop, c.marginLeft, c.backgroundColor, c.borderBottomColor].join(' '); }); box.remove(); return all;
  }, host); const alone = await at('');
  for (const host of ['i-title-end', 'i-empty', 'i-banner', 'i-pane']) assert.deepEqual(await at(host), alone, host); await end(p);
});
test('Remove isn’t beside the main button', { timeout: 30_000 }, async () => {
  const p = await open('screen-open'); assert.equal(await p.getByRole('button', { name: 'Remove' }).count(), 0); await p.getByRole('button', { name: 'More for Dentist' }).click(); assert.deepEqual(await p.getByRole('menuitem').allInnerTexts(), ['Change', 'Share', 'Remove']);
  const h = await box(p, '#pane h2'), more = await box(p, '#pane .i-detail-h .i-round'), menu = await box(p, '#pane .i-pop'), pane = await box(p, '#pane'); assert.ok(more.y < h.y + h.height && more.y + more.height > h.y, 'they’re on one line'); assert.ok(menu.x >= pane.x && menu.x + menu.width <= 1366); await end(p);
});
test('a picture that won’t load leaves what’s drawn without one', { timeout: 30_000 }, async () => {
  const p = await open('things'); await p.locator('.i-tile img').first().waitFor(); await p.waitForFunction(() => ![...document.images].some((i) => i.complete && !i.naturalWidth)); assert.equal(await p.locator('.i-li', { hasText: 'won’t load' }).first().locator('.i-tile svg').count(), 1); assert.equal(await p.locator('.i-li', { hasText: 'Tom Reyes' }).locator('.i-av').innerText(), 'T'); await end(p);
});
test('a to-do is ticked wherever its line’s pressed, unless pressing it opens it', { timeout: 30_000 }, async () => {
  const p = await open('lists', PHONE, { hasTouch: true, isMobile: true }), nan = p.getByRole('checkbox', { name: 'Call Nan' }); await p.getByText('Before six').tap(); assert.equal(await nan.isChecked(), true); assert.equal(await css(p, '.i-checks li:has([aria-label="Call Nan"]) b', 'text-decoration-line'), 'line-through');
  const bill = p.getByRole('checkbox', { name: 'Water bill, £42.10' }); await p.getByText('Due tomorrow').tap({ force: true }); assert.equal(await p.evaluate(() => location.hash), '#bill'); assert.equal(await bill.isChecked(), false); await p.evaluate(() => { location.hash = ''; }); const tail = await box(p, '.i-checks-end:has-text("Money")'); await p.touchscreen.tap(tail.x + tail.width / 2, tail.y + tail.height / 2); assert.equal(await p.evaluate(() => location.hash), '#bill', 'and so does what’s at the end of its line'); await bill.tap(); assert.equal(await bill.isChecked(), true);
  assert.equal(await p.getByRole('list', { name: 'Finish setting up, 4 things left' }).getByRole('listitem').count(), 5); assert.equal(await p.getByRole('heading', { name: 'To do, 8 things left' }).count(), 1); assert.equal(await p.locator('.i-card .i-card, .i-card .i-ls').count(), 0, 'a card in a card'); await end(p);
});
test('where it’s from goes under a to-do’s words on a phone, in line with them, so it never breaks them', { timeout: 30_000 }, async () => {
  for (const size of [PHONE, WIDE]) { const p = await open('lists', size), li = '.i-checks li:has-text("Water bill")', words = await box(p, `${li} .i-checks-b`), tail = await box(p, `${li} .i-checks-end`); if (size === PHONE) { assert.ok(tail.y >= words.y + words.height - 1, `${tail.y} isn’t under ${words.y + words.height}`); assert.ok(words.width > 270); assert.ok(Math.abs((await p.locator(`${li} .i-checks-end`).evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().left; })) - words.x) <= 1); } else assert.ok(tail.x >= words.x + words.width); await end(p); }
});
test('what’s past is one line, however long its name', { timeout: 30_000 }, async () => {
  const p = await open('day', PHONE); for (const m of await p.locator('[data-past=line]').all()) assert.ok((await m.boundingBox())!.height <= 45); await p.locator('[data-past=line]').first().click({ position: { x: 200, y: 22 } }); assert.equal(await p.evaluate(() => location.hash), '#dentist'); assert.equal(await p.locator('[data-past=line]').getByRole('button', { name: 'Undo' }).count(), 0); await end(p);
});
test('what folds opens by key with its arrow turned, and several buttons can each be on', { timeout: 30_000 }, async () => {
  const p = await open('folds'), more = p.getByRole('button', { name: 'More options' }), turned = () => more.locator('svg').evaluate((e) => getComputedStyle(e).rotate); assert.equal(await turned(), '-90deg'); await more.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300); assert.equal(await more.getAttribute('aria-expanded'), 'true'); assert.match(await turned(), /none|^0/); await end(p);
  const q = await open('pressed'), water = q.getByRole('button', { name: 'Water' }).last(); assert.equal(await water.evaluate((e) => getComputedStyle(e).backgroundColor), await q.evaluate(() => { const e = document.createElement('i'); e.style.color = 'var(--ink)'; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; }), 'on a card too'); await water.click(); assert.equal(await water.getAttribute('aria-pressed'), 'false'); await end(q);
  const f = await open('pressed', WIDE, { forcedColors: 'active' }), bg = (name: string) => f.getByRole('button', { name }).first().evaluate((e) => getComputedStyle(e).backgroundColor); assert.notEqual(await bg('Water'), await bg('Toilets'), 'and with someone’s own colours'); await end(f);
});
test('a box for words sends, makes a line, and takes what’s pasted or dropped', { timeout: 30_000 }, async () => {
  const p = await open('words'), told = p.locator('.i-text[aria-live]'), box = (name: string) => p.getByRole('textbox', { name, exact: true }); await box('Message').fill('Hello'); await p.keyboard.press('Shift+Enter'); assert.equal(await box('Message').inputValue(), 'Hello\n'); await box('Message').fill('Hello'); await p.keyboard.press('Enter'); await told.getByText('Sent: Hello', { exact: true }).waitFor();
  await box('A reply').fill('One'); await p.keyboard.press('Enter'); assert.equal(await box('A reply').inputValue(), 'One\n', 'there, Enter only makes a line'); await p.getByRole('button', { name: 'Send', exact: true }).nth(1).click(); await told.getByText(/^Sent: One/).waitFor();
  const files = (type: string) => box('Message').evaluate((e, t) => { const d = new DataTransfer(); d.items.add(new File(['x'], 'lake.jpg', { type: 'image/jpeg' })); return !e.dispatchEvent(t === 'paste' ? new ClipboardEvent(t, { clipboardData: d, bubbles: true, cancelable: true }) : new DragEvent(t, { dataTransfer: d, bubbles: true, cancelable: true })); }, type);
  assert.ok(await files('dragover')); assert.equal(await p.locator('.i-say[data-over]').count(), 1); assert.ok(await files('drop'), 'the browser doesn’t open it'); await told.getByText('Dropped: lake.jpg').waitFor(); assert.equal(await p.locator('.i-say[data-over]').count(), 0); assert.ok(await files('paste')); await told.getByText('Pasted: 1').waitFor();
  assert.equal(await p.locator('form', { has: p.getByRole('textbox', { name: 'While it goes' }) }).getByRole('button', { name: 'Send' }).isDisabled(), true); await p.locator('form', { has: p.getByRole('textbox', { name: 'With a photo' }) }).getByRole('button', { name: 'Send' }).click(); await told.getByText('Sent: a photo').waitFor(); await end(p);
});
test('nothing sticks out on the narrowest phone with letters twice the size, or at 1920', { timeout: 120_000 }, async () => {
  const wrong: string[] = []; for (const n of names) { const p = await open(n, { width: 320, height: 640 }); await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await p.waitForTimeout(150); if (process.env.SHOTS) await p.screenshot({ path: join(out, `${n}-320-twice.png`), fullPage: true }); wrong.push(...(await within(p)).map((x) => `${n} at 320: ${x}`)); await p.evaluate(() => { document.documentElement.style.fontSize = ''; }); await p.setViewportSize(LARGE); await still(p); if (process.env.SHOTS) await p.screenshot({ path: join(out, `${n}-large.png`) }); wrong.push(...(await within(p)).map((x) => `${n} at 1920: ${x}`)); await end(p); } assert.deepEqual(wrong, []);
});
test('every one of them is right in both themes at every width', { timeout: 400_000 }, async () => {
  const wrong: string[] = []; for (const n of names.filter((x) => !process.env.PART || x === process.env.PART)) { const p = await open(n); wrong.push(...(await look(p, n, out)).map((x) => `${n} ${x}`)); await end(p); } assert.deepEqual(wrong, []); assert.deepEqual(errs, []);
});
