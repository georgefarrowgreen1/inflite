// Ctrl+K, and Cmd+K on a Mac: finding or doing anything from the keyboard, in a real browser against the six real Workers and the household in scene.ts. What's
// offered to whom, and how what's typed is read, are in app/test/palette.test.ts.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { offers } from '../../app/src/parts/palette-list.ts';
import { WIDE, device, join } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';
import { untilIn } from './until.ts';

let s: Stack, b: Browser, c: Scene; const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch()]); c = await scene(s, b, { open: ['maya'] }); c.maya.device.context.setDefaultTimeout(15_000); }, { timeout: 180_000 });
after(async () => { await b?.close(); await s?.stop(); });

/** A page of Maya's, on a computer, that's had time to listen. */
async function at(path = '/', o: { size?: { width: number; height: number }; mac?: boolean } = {}): Promise<Page> {
  const p = await c.maya.device.context.newPage(); await p.setViewportSize(o.size ?? WIDE.viewport); if (o.mac) await p.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' }); });
  await p.goto(path); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.locator('h1').first().waitFor(); await p.waitForFunction(() => performance.getEntriesByType('resource').some((x) => /\/assets\/finding-/.test(x.name) && (x as PerformanceResourceTiming).responseEnd > 0)); await p.waitForTimeout(250); return p;
}
const box = (p: Page) => p.getByRole('combobox', { name: 'Find or do anything' }), sheet = (p: Page) => p.getByRole('dialog', { name: 'Find or do anything' }), on = (p: Page) => p.locator('[role=option][aria-selected=true]'), open = async (p: Page, key = 'Control+k') => { await p.keyboard.press(key); await box(p).waitFor(); await p.waitForFunction(() => document.activeElement?.getAttribute('role') === 'combobox'); };
const chosen = (p: Page, name: string) => p.waitForFunction((name) => { const x = document.querySelector('[role=option][aria-selected=true]'); return x?.querySelector('b')?.textContent === name && document.activeElement?.getAttribute('aria-activedescendant') === x.id; }, name), path = (p: Page) => p.evaluate(() => location.pathname + location.search);

test('Ctrl+K opens it over whatever’s there, and Escape, or the same again, shuts it with the cursor where it was', { timeout: 60_000 }, async () => {
  const p = await at('/library'); await p.waitForLoadState('networkidle'); await p.getByRole('link', { name: 'Boiler engineer' }).focus(); await open(p); assert.equal(await on(p).count(), 1); await chosen(p, 'Add an event'); assert.deepEqual(await sheet(p).getByRole('group').evaluateAll((all) => all.map((g) => document.getElementById(g.getAttribute('aria-labelledby')!)!.textContent).filter((x) => x !== 'Looked for lately')), ['Do', 'Go to']);
  for (const shut of ['Escape', 'Control+k']) { await p.keyboard.press(shut); await sheet(p).waitFor({ state: 'detached' }); assert.equal(await p.evaluate(() => document.activeElement?.textContent), 'Boiler engineer'); assert.equal(await path(p), '/library'); await open(p); }
  // (and the key again, however soon after: it's never taken for one that shuts what's already gone)
  for (let i = 0; i < 5; i++) { await p.keyboard.press('Escape'); await sheet(p).waitFor({ state: 'detached' }); await open(p); }
  // (the arrows go round, and what's chosen is always in sight)
  await p.keyboard.press('ArrowUp'); await chosen(p, 'Settings'); assert.ok(await on(p).evaluate((x) => { const a = x.getBoundingClientRect(), l = x.closest('[role=listbox]')!.getBoundingClientRect(); return a.top >= l.top - 1 && a.bottom <= l.bottom + 1; })); await p.keyboard.press('Enter'); await p.waitForFunction(() => location.pathname === '/settings'); await p.locator('#main').getByRole('heading', { name: 'Settings' }).waitFor(); await sheet(p).waitFor({ state: 'detached' }); await p.close();
});
test('on a Mac it’s Command, and Ctrl+K is left to what’s being written', { timeout: 60_000 }, async () => {
  const p = await at('/', { mac: true }); await p.keyboard.press('Control+k'); await p.waitForTimeout(200); assert.equal(await sheet(p).count(), 0); await open(p, 'Meta+k'); await p.keyboard.press('Escape'); await p.goto('/settings/shortcuts'); await p.locator('#pane').getByText('Find or do anything').waitFor(); assert.deepEqual(await p.locator('#pane .i-li', { hasText: 'Find or do anything' }).locator('kbd').allTextContents(), ['⌘', 'and K']); await p.close();
  const q = await at('/'); for (const no of ['Meta+k', 'Control+Shift+k', 'Control+Alt+k', 'k']) await q.keyboard.press(no); await q.waitForTimeout(200); assert.equal(await sheet(q).count(), 0); await q.close();
});
test('a thing, someone, a sealed note and a letter are all found from one box, and Enter opens what’s likeliest', { timeout: 90_000 }, async () => {
  const p = await at('/'); await open(p); await p.keyboard.type('boiler eng'); await p.keyboard.press('Enter'); // (before it can have been found: it's opened as soon as it is)
  await p.waitForFunction(() => location.pathname.startsWith('/note/')); await sheet(p).waitFor({ state: 'detached' }); await p.locator('#pane').getByText('Boiler engineer').first().waitFor(); await p.waitForFunction(() => document.activeElement?.id === 'pane');
  await open(p); await p.getByRole('option', { name: 'boiler eng', exact: true }).click(); assert.equal(await box(p).inputValue(), 'boiler eng', 'what was looked for lately is looked for again'); await chosen(p, 'Boiler engineer');
  await box(p).fill('Tom'); await p.getByRole('option', { name: /^Tom Reyes.*Person$/ }).waitFor(); await box(p).fill('Present'); await p.getByRole('option', { name: /^Present ideas.*Sealed$/ }).waitFor(); await box(p).fill('Alder'); await sheet(p).getByRole('group', { name: 'Mail' }).getByRole('option').first().waitFor();
  assert.ok(!(await path(p)).includes('lder'), 'what’s looked for is never in the address'); await p.getByRole('option', { name: /^See everything/ }).click(); await p.waitForFunction(() => location.pathname === '/search'); assert.equal(await p.getByRole('searchbox').inputValue(), 'Alder');
  // (and with Search there already)
  await open(p); await p.keyboard.type('Tom'); await p.getByRole('option', { name: /^See everything/ }).click(); await sheet(p).waitFor({ state: 'detached' }); await p.waitForFunction(() => document.querySelector<HTMLInputElement>('input[type=search]')?.value === 'Tom'); await p.close();
});
test('something’s added where they are, with its name filled in, and asked in Ask', { timeout: 60_000 }, async () => {
  const p = await at('/people'); await open(p); await p.keyboard.type('add a to-do oil the gate'); await chosen(p, 'Add a to-do: “oil the gate”'); await p.keyboard.press('Enter'); const adds = p.getByRole('dialog', { name: 'New to-do' }); await adds.waitFor(); assert.equal(await adds.getByLabel('What is there to do?').inputValue(), 'oil the gate');
  // (one sheet at a time: the key does nothing over this one, which has something in it)
  await p.keyboard.press('Control+k'); await p.waitForTimeout(150); assert.equal(await p.getByRole('dialog').count(), 1); await adds.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByText('“oil the gate” is added').waitFor(); assert.equal(await path(p), '/people');
  await untilIn(p, async () => (await hands.data.items.all((i) => i.title === 'oil the gate')).length === 1); await open(p); await p.keyboard.type('what’s on tomorrow?'); await chosen(p, 'Ask “what’s on tomorrow?”'); await p.keyboard.press('Enter'); await p.waitForFunction(() => location.pathname === '/ask'); await p.locator('#main').getByText('what’s on tomorrow?').first().waitFor({ timeout: 20_000 }); await p.locator('#main').getByRole('group', { name: 'Answer' }).waitFor({ timeout: 20_000 }); await p.close();
});
test('what’s typed before it’s come is kept for it, and isn’t taken for one of the page’s own keys', { timeout: 60_000 }, async () => {
  const p = await at('/mail'); await p.locator('#main a[href^="/mail/"]').first().waitFor(); await p.route(/\/assets\/palette-/, async (r) => { await new Promise((ok) => setTimeout(ok, 600)); await r.continue(); }); await c.maya.device.context.route(/\/assets\/palette-/, async (r) => { await new Promise((ok) => setTimeout(ok, 600)); await r.continue(); });
  const was = await path(p); await p.keyboard.press('Control+k'); await p.keyboard.type('ce/wex'); await p.keyboard.press('Backspace'); await box(p).waitFor(); await p.waitForFunction(() => document.querySelector<HTMLInputElement>('[role=combobox]')?.value === 'ce/we'); assert.equal(await path(p), was); await box(p).fill('week'); await chosen(p, 'Week'); await p.keyboard.press('Enter'); await p.waitForFunction(() => location.pathname === '/week'); await c.maya.device.context.unroute(/\/assets\/palette-/); await p.close();
});
test('a link in a letter that’s being written, an open sheet, and a page with nothing round it keep the key', { timeout: 60_000 }, async () => {
  const p = await at('/mail/new'); const words = p.getByRole('textbox', { name: /message|letter/i }).last(); await words.waitFor(); await words.click(); await p.keyboard.type('here'); await p.keyboard.press('Control+k'); await p.getByRole('dialog').waitFor(); assert.equal(await sheet(p).count(), 0); await p.close();
  const q = await at('/library'); await q.getByRole('button', { name: 'Add', exact: true }).click(); await q.getByRole('menuitem', { name: 'A note' }).click(); await q.getByRole('dialog').waitFor(); await q.keyboard.press('Control+k'); await q.waitForTimeout(200); assert.equal(await sheet(q).count(), 0); await q.evaluate(() => location.assign('/fitness/record')); await q.waitForFunction(() => globalThis.hands?.data.state.value === 'in' && !document.querySelector('.i-frame')); await q.waitForTimeout(500); await q.keyboard.press('Control+k'); await q.waitForTimeout(300); assert.equal(await sheet(q).count(), 0); await q.close();
});
test('every place and page it offers is there, under the name it’s offered by', { timeout: 110_000 }, async () => {
  const p = await at('/'), all = offers({ mail: true, guest: false, owner: true, apps: [], spaces: [] }).filter((o) => o.href); for (const o of all) {
    await p.evaluate((to) => hands.router.go(to), o.href!); await p.waitForFunction(([to, set]) => location.pathname + location.search === to && !!document.querySelector(set ? '#pane :is(h1, h2)' : '#main :is(h1, h2)'), [o.href!, o.group === 'Settings'] as const).catch(async () => { throw new Error(`${o.href} came to ${await path(p)}: ${(await p.locator('body').innerText()).slice(0, 400)}`); }); assert.equal(await p.getByText(/isn’t here|Nothing here/).count(), 0, o.href);
    if (o.group === 'Settings' && o.key !== 'set people') await p.locator('#pane').getByRole('heading', { name: o.title, exact: true }).first().waitFor();
  } await p.close();
});
test('it’s right for a screen reader, light and dark, at 320 wide and with the text twice the size', { timeout: 90_000 }, async () => {
  for (const [size, colorScheme, large] of [[WIDE.viewport, 'light', false], [WIDE.viewport, 'dark', false], [{ width: 320, height: 640 }, 'light', false], [{ width: 390, height: 844 }, 'dark', true]] as const) {
    const p = await at('/', { size }); await p.emulateMedia({ colorScheme }); if (large) { const cdp = await p.context().newCDPSession(p); await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } }); } await open(p); for (const words of ['', 'alder', 'a name so long that it can’t be on one line, whatever it’s put in']) {
      await box(p).fill(words); await p.waitForTimeout(700); const fits = await sheet(p).evaluate((d) => { const l = d.querySelector('[role=listbox]')!; return { wide: d.scrollWidth <= d.clientWidth && l.scrollWidth <= l.clientWidth, tall: d.getBoundingClientRect().bottom <= innerHeight + 1 && l.clientHeight > 100 }; }); assert.deepEqual(fits, { wide: true, tall: true }, `${words} at ${size.width}${large ? ' large' : ''}`);
      await p.evaluate(axe); assert.deepEqual(await p.evaluate(async () => (await (globalThis as unknown as { axe: { run(at: string): Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe.run('dialog')).violations.map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 160)}`)), []); }
    await p.close();
  }
});
test('it’s said, quietly, where someone with a keyboard would see it, and not on a phone', { timeout: 60_000 }, async () => {
  const p = await at('/ask'); await p.getByText('finds or does anything, wherever you are.').waitFor(); await p.close(); const d = await device(b, s, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await join(d, await s.invite({ role: 'guest' }), 'Gil'); const q = d.page; await q.goto('/ask'); await q.getByText('Nothing changes until you approve it').waitFor(); assert.equal(await q.getByText('finds or does anything').count(), 0);
  // (a guest with a keyboard isn't offered what's for members)
  await q.waitForTimeout(500); await open(q); assert.equal(await q.getByRole('option', { name: 'Write a mail' }).count(), 0); assert.equal(await q.getByRole('option', { name: 'Mail', exact: true }).count(), 0); await box(q).fill('invit'); await q.waitForTimeout(500); assert.equal(await q.getByRole('option', { name: 'Invitations' }).count(), 0); assert.deepEqual(d.errors, []); await d.context.close(); assert.deepEqual(c.maya.device.errors, []);
});
