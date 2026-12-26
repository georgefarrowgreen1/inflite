// Training's and riding's parts, by finger, mouse and key, and photographed in every state. The gallery draws them (packages/ui/gallery), so
// nothing has to be running. SHOTS=<folder> keeps the photographs, and PART=ride/screen photographs only that.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import { build } from 'esbuild'; import type { Browser, Locator, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs'; import { styles } from '../../tools/styles.mjs';

const root = resolve(import.meta.dirname, '../..'), dir = mkdtempSync(join(tmpdir(), 'ride-parts-')), out = process.env.SHOTS ?? join(dir, 'shots'), WHOLE = ['screen', 'free', 'plain', 'late', 'nothing', 'paused', 'pages', 'dim', 'next', 'noted', 'wrong', 'locked', 'before', 'after'];
let b: Browser, names: string[]; const errs: string[] = [];
/** A page showing one of them, as a phone held in the hand unless it's told otherwise. */
async function open(at: string, { width = 390, height = 844, touch = false, ...more }: { width?: number; height?: number; touch?: boolean; reducedMotion?: 'reduce'; forcedColors?: 'active' } = {}): Promise<Page> {
  const p = await (await b.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, locale: 'en-GB', timezoneId: 'Europe/London', ...more })).newPage(); p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(`${at}: ${e.message}`));
  await p.goto(`file://${dir}/index.html#${at}`); await still(p); return p;
}
before(async () => {
  mkdirSync(out, { recursive: true }); const tokens = readFileSync(`${root}/packages/ui/src/tokens.css`, 'utf8');
  // (the effort ramp is 2.1's to add to the tokens. Until it's there, its colours from look.md stand in for it, here and nowhere else)
  const ramp = tokens.includes('--effort-1') ? '' : `:root{${[['#eb9b8c', '#77463f'], ['#e87a67', '#9f4a41'], ['#de5a46', '#c54e43'], ['#cc3f2c', '#e25c50'], ['#ad301f', '#ec7c6f'], ['#8d2618', '#f19f94'], ['#6b1f15', '#f6beb6']].map(([l, d], i) => `--effort-${i + 1}:light-dark(${l},${d});`).join('')}}`;
  const contents = `import { render, h } from 'preact'; import { Frame, Stack, Title } from './packages/ui/src/index.ts'; import { views as training } from './packages/ui/gallery/training.tsx'; import { views as ride } from './packages/ui/gallery/ride.tsx';
    const all = { training, ride }, [of, name] = location.hash.slice(1).split('/'), View = all[of]?.[name], whole = of === 'ride' && ${JSON.stringify(WHOLE)}.includes(name); window.names = Object.entries(all).flatMap(([k, v]) => Object.keys(v).map((n) => k + '/' + n));
    if (View) render(whole ? <Frame whole><View /></Frame> : <Frame place="library"><Stack><Title title={of === 'ride' ? 'Riding' : 'Training'} /><View /></Stack></Frame>, document.getElementById('app'));`;
  const [js, css] = await Promise.all([build({ stdin: { contents, resolveDir: root, loader: 'tsx' }, bundle: true, format: 'iife', jsx: 'automatic', jsxImportSource: 'preact', write: false }), build({ stdin: styles() as never, bundle: true, write: false })]);
  writeFileSync(join(dir, 'door.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice"><rect width="800" height="500" fill="#f7e7c4"/><circle cx="600" cy="150" r="60" fill="#fff"/><path d="M0 260L180 170L330 270L520 150L800 300V500H0Z" fill="#8fb8c9"/><path d="M0 380Q260 280 480 360T800 330V500H0Z" fill="#fffdf4"/></svg>');
  writeFileSync(join(dir, 'index.html'), `<!DOCTYPE html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Parts</title><style>${ramp}${css.outputFiles[0]!.text}</style><div id="app"></div><script>${js.outputFiles[0]!.text.replaceAll('</script', '<\\/script')}</script></html>`);
  b = await launch(); const p = await b.newPage(); await p.goto(`file://${dir}/index.html`); names = await p.evaluate(() => (window as never as { names: string[] }).names); await p.close();
}, { timeout: 120_000 });
after(async () => { await b?.close(); rmSync(dir, { recursive: true, force: true }); });

const shown = async (p: Page, words: string | RegExp) => { await p.getByText(words).first().waitFor(); }, box = async (l: Locator) => { await l.scrollIntoViewIfNeeded(); return (await l.boundingBox())!; }, focused = (p: Page) => p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '');
const status = (p: Page) => p.locator('main [role=status]').allTextContents().then((all) => all.join(' ').trim()), end = (p: Page) => p.context().close();
/** What a page comes to say, once it has been drawn. */
async function is(f: () => Promise<string | null>, want: string | RegExp, why?: string) { let x = await f(); for (let i = 0; i < 40 && !(typeof want === 'string' ? x === want : want.test(x ?? '')); i++) { await new Promise((r) => setTimeout(r, 25)); x = await f(); } if (typeof want === 'string') assert.equal(x, want, why); else assert.match(x ?? '', want, why); }
/** Something dragged by a mouse, or by a finger that browsers believe in, through every point given. */
async function drag(p: Page, points: [number, number][], finger = false): Promise<void> {
  const path = points.flatMap(([x, y], i) => { const [a, c] = points[i - 1] ?? [x, y]; return i ? [.2, .4, .6, .8, 1].map((f) => [a + (x - a) * f, c + (y - c) * f] as const) : [[x, y] as const]; });
  if (!finger) { await p.mouse.move(...path[0]! as [number, number]); await p.mouse.down(); for (const [x, y] of path.slice(1)) await p.mouse.move(x, y); await p.waitForTimeout(40); await p.mouse.up(); return; }
  const cdp = await p.context().newCDPSession(p), send = (type: string, at: readonly number[] | null) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] } as never);
  await send('touchStart', path[0]!); for (const at of path.slice(1)) { await send('touchMove', at); await p.waitForTimeout(16); } await send('touchEnd', null);
}

/* ---- training ---- */
const list = (p: Page) => p.locator('.i-train-write [data-id]').evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.id).join('')), grip = (p: Page, id: string) => p.locator(`[data-id="${id}"] > .i-train-step-h > .i-train-grip`), middle = (r: { x: number; y: number; width: number; height: number }): [number, number] => [r.x + r.width / 2, r.y + r.height / 2];
test('a step is moved by its handle: by mouse, by finger and by key, and each says where it is', { timeout: 60_000 }, async () => {
  for (const touch of [false, true]) {
    const p = await open('training/write', { touch, height: 1400 }); assert.equal(await list(p), 'arbcdef');
    const from = middle(await box(grip(p, 'a'))), c = (await p.locator('[data-id="c"]').boundingBox())!; await drag(p, [from, [from[0], c.y + 2]], touch); assert.equal(await list(p), 'rbacdef', touch ? 'by finger' : 'by mouse'); await is(() => status(p), /Warm up, 10 min: 2 of 3, in a repeat/);
    // Escape leaves it where it was, and so does letting go where it started
    if (!touch) { const at = middle(await box(grip(p, 'd'))); await p.mouse.move(...at); await p.mouse.down(); await p.mouse.move(at[0], at[1] - 200, { steps: 4 }); await p.locator('.i-train-drop').waitFor(); await p.screenshot({ path: join(out, 'write-carried.png') }); await p.keyboard.press('Escape'); await p.mouse.up(); assert.equal(await list(p), 'rbacdef'); assert.equal(await p.locator('.i-train-drop').count(), 0); }
    await end(p);
  }
  const p = await open('training/write'); await grip(p, 'a').focus(); await p.keyboard.press('ArrowDown'); assert.equal(await list(p), 'rabcdef'); assert.equal(await focused(p), 'Move Warm up, 10 min', 'the handle still has the cursor');
  for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowDown'); assert.equal(await list(p), 'rbcadef'); await p.keyboard.press('ArrowUp'); assert.equal(await list(p), 'rbcadef', 'into the end of the repeat'); await is(() => status(p), /3 of 3, in a repeat/); await end(p);
});
test('a step’s length is read as it’s written, and what’s half written is left alone', { timeout: 90_000 }, async () => {
  const p = await open('training/write'), row = p.locator('[data-id="b"]'), name = row.locator('.i-train-name'), long = row.getByLabel('How long'); await name.click(); assert.equal(await name.getAttribute('aria-expanded'), 'true'); assert.deepEqual(await look(p, 'write-open', out, { long: true }), []); assert.equal(await long.inputValue(), '10 min');
  await long.fill('1:'); assert.equal(await long.inputValue(), '1:'); await long.fill('1:30'); assert.equal(await long.inputValue(), '1:30'); await shown(p, 'Hard, 1 min 30 s'); await long.blur(); assert.equal(await long.inputValue(), '1 min 30 s'); await long.fill('400 m'); await long.press('Enter'); await shown(p, 'Hard, 400 m');
  await row.getByLabel('How hard').selectOption('5'); await shown(p, /Zone 5, VO₂ max/); await row.getByLabel('% of threshold').fill('95'); await row.getByLabel('Ending at, if it changes').fill('105'); await shown(p, 'Zone 4 to zone 5, 95% to 105%'); await row.getByLabel('Ending at, if it changes').fill(''); await shown(p, /Threshold, 95%$/);
  // (rubbed out a figure at a time, it passes through 9% on the way to nothing, and leaving it there isn't asking for 9%)
  const hard = row.getByLabel('% of threshold'); await hard.focus(); await hard.press('End'); await hard.press('Backspace'); await hard.press('Backspace'); assert.equal(await hard.inputValue(), ''); await hard.blur(); assert.equal(await hard.inputValue(), '95', 'what it was when they came to it');
  await row.getByLabel('What').selectOption('free'); await shown(p, 'However you feel'); assert.equal(await row.getByLabel('How hard').count(), 0); await p.locator('[data-id="d"] .i-train-name').click(); assert.equal(await p.locator('.i-train-edit').count(), 1, 'one is open at a time'); await end(p);
});
test('a step is added, repeated, copied and taken out, and there’s a way back', { timeout: 60_000 }, async () => {
  const p = await open('training/write-none'), more = async (of: string | RegExp, pick: string) => { await p.getByRole('button', { name: of }).first().click(); await p.getByRole('menuitem', { name: pick, exact: true }).click(); }, add = p.getByRole('button', { name: 'Add a step', exact: true });
  await add.click(); await shown(p, 'Warm up, 10 min'); assert.equal(await p.evaluate(() => document.activeElement!.closest('label, .i-f, div')?.textContent?.includes('What')), true, 'a new one is ready to be said'); await add.click(); assert.equal(await p.locator('.i-train-step').count(), 2);
  await more('More for Warm up, 10 min', 'Repeat it with the next'); assert.equal(await p.locator('.i-train-rep .i-train-step').count(), 2); const times = p.getByLabel('Times to repeat'); assert.equal(await times.inputValue(), '3'); await times.fill('250'); await times.press('Tab'); assert.equal(await times.inputValue(), '100');
  await more('More for this repeat', 'Copy it'); assert.equal(await p.locator('.i-train-rep').count(), 2); const ids = await p.locator('[data-id]').evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.id)); assert.equal(new Set(ids).size, 6, 'each has a name of its own');
  await more('More for this repeat', 'Take it all out'); assert.equal(await p.locator('.i-train-rep').count(), 1); await p.getByRole('button', { name: 'Undo' }).click(); assert.equal(await p.locator('.i-train-rep').count(), 2);
  await more('More for this repeat', 'Don’t repeat'); assert.equal(await p.locator('.i-train-rep').count(), 1); assert.equal(await p.locator('.i-train-write > ol > .i-train-step').count(), 2); await end(p);
});
test('the way back gives back all of it, and never makes two of one name', { timeout: 60_000 }, async () => {
  const p = await open('training/write'), more = async (id: string, pick: string) => { await p.locator(`[data-id="${id}"] > .i-train-step-h`).getByRole('button', { name: /^More for/ }).click(); await p.getByRole('menuitem', { name: pick, exact: true }).click(); }, back = () => p.getByRole('button', { name: 'Undo' }).click();
  await more('b', 'Take it out'); await more('c', 'Take it out'); assert.equal(await list(p), 'adef', 'a repeat with nothing in it goes'); await back(); assert.equal(await list(p), 'arcdef', 'and comes back with what was in it'); assert.equal(await p.getByLabel('Times to repeat').inputValue(), '3');
  await more('f', 'Copy it'); assert.equal(await list(p), 'arcdefn1'); await more('n1', 'Take it out'); await p.getByRole('button', { name: 'Add a step', exact: true }).click(); await back(); const ids = await p.locator('.i-train-write [data-id]').evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.id)); assert.equal(ids.length, 8); assert.equal(new Set(ids).size, 8, ids.join()); await end(p);
});
test('minutes for a day are dragged by mouse or finger, pressed, set by key and said exactly', { timeout: 60_000 }, async () => {
  for (const touch of [false, true]) {
    const p = await open('training/day-bars', { touch }), group = p.getByRole('group', { name: 'When can you train?' }).first(), well = group.locator('.i-train-well').nth(3), value = () => group.getByLabel('Thu', { exact: true }).getAttribute('aria-valuetext'); await is(value, '1 h');
    const r = await box(well), x = r.x + r.width / 2, y = (min: number) => r.y + r.height * (1 - min / 360); await drag(p, [[x, y(60)], [x, y(180)]], touch); await is(value, '3 h', touch ? 'by finger' : 'by mouse');
    if (touch) { await p.touchscreen.tap(x, y(90)); await is(value, '1 h 30 min'); await p.waitForTimeout(100); /* (a finger elsewhere on it only scrolls) */ await drag(p, [[x, y(300)], [x, y(120)]], true); await is(value, '1 h 30 min'); } else { await drag(p, [[x, y(180)], [x, y(180) + 900]]); await is(value, 'Rest'); }
    await end(p);
  }
  const p = await open('training/day-bars'), group = p.getByRole('group', { name: 'When can you train?' }).first(), tue = group.getByLabel('Tue', { exact: true }), value = () => tue.getAttribute('aria-valuetext'); await tue.focus(); await p.keyboard.press('ArrowUp'); await is(value, '1 h 30 min'); const box2 = group.getByLabel('How long on Tue'); assert.equal(await box2.inputValue(), '1 h 30 min');
  await box2.fill('2:15 h'); await box2.fill('100'); await box2.press('Enter'); await is(value, '1 h 45 min', 'to the nearest quarter'); await group.getByRole('button', { name: '15 min less' }).click(); await is(value, '1 h 30 min'); await box2.fill('1:45'); await box2.press('Enter'); await is(value, '1 h 45 min', 'a day is hours and minutes'); await box2.fill('2'); await box2.press('Enter'); await is(value, '15 min', 'a little isn’t a day of rest'); await box2.fill('1 h 30'); await box2.press('Enter'); await box2.fill('soon'); await box2.blur(); assert.equal(await box2.inputValue(), '1 h 30 min', 'what can’t be read changes nothing'); await end(p);
});
test('half a year is read a day at a time, by key as it’s drawn, and by pointing', { timeout: 40_000 }, async () => {
  const p = await open('training/heat'), days = p.getByLabel('Every day for 26 weeks'), said = () => days.getAttribute('aria-valuetext'); await is(said, /^Tuesday, week 26/); await is(() => p.getByLabel('Every day, once it’s come').getAttribute('aria-valuetext'), /^Tuesday, week 3/, 'one that was drawn before there was anything in it'); await days.focus(); await p.keyboard.press('ArrowLeft'); await is(said, /^Tuesday, week 25/); await p.keyboard.press('ArrowDown'); await is(said, /^Wednesday, week 25/);
  await p.keyboard.press('ArrowRight'); await is(said, /^Tuesday, week 26/, 'a week that’s still going ends where it ends'); await p.keyboard.press('Home'); await is(said, /^Monday, week 1:/); const r = await box(p.locator('.i-train-heat-in').first()); await p.mouse.move(r.x + r.width * 9.5 / 26, r.y + r.height * 5.5 / 7); await is(said, /^Saturday, week 10/); await end(p);
});
test('how it felt is one stop for Tab, and the arrows choose', { timeout: 40_000 }, async () => {
  const p = await open('training/scale'), group = p.getByRole('radiogroup').first(); await group.getByRole('radio').first().focus(); await p.keyboard.press('ArrowRight'); assert.equal(await focused(p), '1, Very easy'); await p.keyboard.press('End'); assert.equal(await focused(p), '10, Everything you had'); await p.keyboard.press('ArrowRight'); assert.equal(await group.locator('[aria-checked=true]').getAttribute('aria-label'), '10, Everything you had');
  await p.keyboard.press('Tab'); assert.equal(await focused(p), '7, Hard', 'and on to the next one'); await group.getByRole('radio', { name: '4, Steady' }).click(); await shown(p, '4, Steady'); await end(p);
});
test('a session is carried to another day by hand or by key, and can be left where it was', { timeout: 40_000 }, async () => {
  const p = await open('training/week', { width: 1000, height: 1200 }), on = () => p.locator('.i-fitness-day:has(.i-card) h3').textContent(), hold = p.getByRole('button', { name: 'Move Threshold to another day' }); await is(on, /^Today/);
  const at = middle(await box(hold)), fri = (await p.locator('[data-date="2026-12-25"]').boundingBox())!; await drag(p, [at, [at[0], fri.y + fri.height / 2]]); await is(on, /^Friday/); await is(() => status(p), 'Threshold, to Friday 25 December'); await p.getByRole('button', { name: 'Undo' }).click(); await is(on, /^Today/);
  await hold.focus(); await p.keyboard.press('Space'); await is(() => status(p), /Threshold, on Today/); await p.keyboard.press('ArrowDown'); await is(() => status(p), /^Wednesday/); await p.screenshot({ path: join(out, 'week-carried.png') }); await p.keyboard.press('Escape'); await is(on, /^Today/); await is(() => status(p), /Left where it was/);
  await p.keyboard.press('Space'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Space'); await is(on, /^Thursday/); await is(() => status(p), 'Threshold, to Thursday 24 December'); assert.equal(await focused(p), 'Move Threshold to another day', 'the handle still has the cursor'); await p.keyboard.press('Space'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('Space'); await is(on, /^Wednesday/); await end(p);
});

/* ---- riding ---- */
test('finishing takes a hold. A touch does nothing, and a key or a second press asks', { timeout: 90_000 }, async () => {
  for (const reducedMotion of [undefined, 'reduce'] as const) {
    const p = await open('ride/held', reducedMotion ? { reducedMotion } : {}), hold = p.locator('.i-ride-hold'), at = middle(await box(hold)); await p.mouse.move(...at); await p.mouse.down(); await shown(p, 'Keep holding'); await p.waitForTimeout(400); await p.screenshot({ path: join(out, `held-${reducedMotion ?? 'moving'}.png`) }); await p.mouse.up(); await p.waitForTimeout(900); await shown(p, 'Still going'); assert.equal(await p.getByRole('dialog').count(), 0);
    await p.mouse.down(); await p.waitForTimeout(1200); await shown(p, 'Finished once'); await p.mouse.up(); await p.waitForTimeout(100); assert.equal(await p.getByRole('dialog').count(), 0, 'letting go asks nothing more'); await end(p);
  }
  const p = await open('ride/held'), hold = p.locator('.i-ride-hold'); await hold.focus(); await p.keyboard.press('Enter'); assert.deepEqual(await look(p, 'held-asks', out), []); await p.getByRole('dialog', { name: 'Finish the ride?' }).getByRole('button', { name: 'Not yet' }).click(); await shown(p, 'Still going'); await p.getByRole('dialog').waitFor({ state: 'detached' });
  // (held by a finger, a browser may send no press after it: the next one from a keyboard is still heard)
  const q = await open('ride/held', { touch: true }), it = q.locator('.i-ride-hold'), [x, y] = middle(await box(it)), cdp = await q.context().newCDPSession(q); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await shown(q, 'Finished once'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await it.focus(); await q.keyboard.press('Enter'); await q.getByRole('dialog', { name: 'Finish the ride?' }).waitFor(); await end(q);
  await hold.click(); await hold.click(); await p.getByRole('dialog').getByRole('button', { name: 'Finish', exact: true }).click(); await shown(p, 'Finished once'); await end(p);
});
test('pages of readings turn by swipe, dot and key, and only the open one is reached', { timeout: 40_000 }, async () => {
  const p = await open('ride/turned', { touch: true }), group = p.getByRole('group', { name: 'More readings, pages' }), r = await box(p.locator('.i-ride-pages > div').first()); await drag(p, [[r.x + r.width * .85, r.y + 30], [r.x + r.width * .1, r.y + 30]], true); await shown(p, 'Showing heart rate'); assert.equal(await p.locator('.i-ride-pages [inert]').count(), 2);
  await group.getByRole('button', { name: 'Page 3 of 3' }).click(); await shown(p, 'Showing cadence'); await p.keyboard.press('ArrowRight'); await shown(p, 'Showing cadence'); await p.keyboard.press('ArrowLeft'); await shown(p, 'Showing heart rate'); assert.equal(await focused(p), 'Page 2 of 3'); await p.waitForTimeout(700); await shown(p, 'Showing heart rate');
  // (an arrow key meant for something on a page, as a map or a chart has, is left to it)
  await p.locator('.i-ride-pages .i-ride-read').nth(1).dispatchEvent('keydown', { key: 'ArrowRight', bubbles: true }); await p.waitForTimeout(300); await shown(p, 'Showing heart rate');
  // turned on its side, the same page is open
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(300); const left = await p.locator('.i-ride-pages > div').first().evaluate((e) => e.scrollLeft / e.clientWidth); assert.ok(Math.abs(left - 1) < .02, `at ${left}`); await end(p);
});
test('dark, there’s nothing but readings on black, and any touch or key brings the rest back', { timeout: 40_000 }, async () => {
  for (const how of ['touch', 'key'] as const) {
    const p = await open('ride/dim'); assert.equal(await p.getByRole('button').count(), 1); const png = await p.screenshot({ clip: { x: 2, y: 2, width: 1, height: 1 } }), dot = await p.evaluate(async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas').getContext('2d')!; c.drawImage(i, 0, 0); return [...c.getImageData(0, 0, 1, 1).data]; }, png.toString('base64')); assert.deepEqual(dot, [0, 0, 0, 255], 'black, whole');
    if (how === 'touch') await p.mouse.click(200, 700); else await p.keyboard.press('Enter'); await p.getByRole('button', { name: 'Pause' }).waitFor(); assert.equal(await p.locator('[data-dim]').count(), 0); await end(p);
  }
});
test('dark, a finger that slides or stays wakes it too, and none of them presses what it was over', { timeout: 40_000 }, async () => {
  for (const how of ['tap', 'slide', 'stay'] as const) {
    const p = await open('ride/dim', { touch: true }); await p.evaluate(() => { const w = window as never as { hits: string[] }; w.hits = []; document.addEventListener('click', (e) => w.hits.push((e.target as Element).closest('button')?.ariaLabel ?? ''), true); });
    const x = 195, y = 780; if (how === 'tap') await p.touchscreen.tap(x, y); else if (how === 'slide') await drag(p, [[x, y - 200], [x, y]], true); else { const cdp = await p.context().newCDPSession(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForTimeout(900); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    await p.getByRole('button', { name: 'Pause' }).waitFor(); await p.waitForTimeout(400); assert.ok((await p.evaluate(() => (window as never as { hits: string[] }).hits)).every((h) => h === 'Show everything again'), how); await end(p);
  }
});
test('standings say your place when it changes, and nobody else’s', { timeout: 40_000 }, async () => {
  const p = await open('ride/standings'); assert.equal(await status(p), ''); await p.getByRole('button', { name: 'Swap second and third' }).click(); await p.waitForFunction(() => /You’re 2nd/.test(document.querySelector('main')!.textContent!)); assert.equal(await status(p), 'You’re 2nd'); await end(p);
});
const FITS = [['a phone', 390, 844], ['a small phone', 320, 568], ['a phone on its side', 844, 390], ['an upright tablet', 820, 1180], ['a tablet on its side', 1180, 820], ['a wide screen', 1920, 1080]] as const;
test('while riding, nothing that’s needed is off the screen or cut short, whatever it’s on', { timeout: 120_000 }, async () => {
  const wrong: string[] = []; await Promise.all(['screen', 'free', 'plain', 'nothing', 'pages', 'paused', 'next', 'late'].map(async (view) => { const p = await open(`ride/${view}`); for (const [name, width, height] of FITS) {
    await p.setViewportSize({ width, height }); await still(p); await p.screenshot({ path: join(out, `fit-${view}-${width}.png`) });
    wrong.push(...(await p.evaluate(() => { const bad: string[] = [], seen = (e: Element) => { const r = e.getBoundingClientRect(), hit = (y: number) => { const at = document.elementFromPoint(r.x + r.width / 2, y); return !!at && (e.contains(at) || at.contains(e)); }; return r.top >= -1 && r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && (!e.matches('button') || (hit(r.top + 3) && hit(r.bottom - 3))); /* (nor under something) */ }; if (document.documentElement.scrollHeight > innerHeight + 1) bad.push('the page scrolls'); for (const e of document.querySelectorAll(`.i-ride-foot button, .i-ride-top > *, [data-size=main]${innerHeight > 570 || innerWidth > 700 ? ', .i-ride-side button' : ''}`)) if (!seen(e)) bad.push(`${(e as HTMLElement).ariaLabel ?? e.textContent} is off the screen`); for (const e of document.querySelectorAll('.i-ride-foot button')) { const r = e.getBoundingClientRect(); if (r.height < 63.5) bad.push(`${(e as HTMLElement).ariaLabel ?? e.textContent} is ${r.height}px tall`); } for (const e of document.querySelectorAll('.i-ride-read b')) if (e.scrollWidth > e.parentElement!.parentElement!.clientWidth + 1) bad.push(`${e.textContent} doesn’t fit`); return bad; })).map((x) => `${view}, ${name}: ${x}`)); } await end(p); })); assert.deepEqual(wrong, []);
});

test('with nothing beside them the figures take the room, and what’s left of a step is read at a glance', { timeout: 60_000 }, async () => {
  const size = (p: Page, of: string) => p.locator(of).first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), p = await open('ride/plain'), q = await open('ride/screen');
  for (const [width, height] of [[390, 844], [820, 1180]] as const) {
    await p.setViewportSize({ width, height }); await q.setViewportSize({ width, height }); await still(p); await still(q); const cell = '[data-size=cell] b'; assert.ok(await size(p, cell) > await size(q, cell) * 1.3, `at ${width}: ${await size(p, cell)} beside ${await size(q, cell)}`);
    const [figs, li] = [(await p.locator('.i-ride-figs').boundingBox())!, (await p.locator('.i-ride-cells li').last().boundingBox())!]; assert.ok(Math.abs(figs.y + figs.height - li.y - li.height) < 2, 'down to the buttons'); assert.ok(li.width > figs.width - 2, 'and an odd one out is as wide as two');
  }
  assert.ok(await size(q, '.i-ride-left b') >= 21, 'how long is left'); await end(p); await end(q);
});
test('a race’s name isn’t broken inside a word, and a day’s well shows on a card however narrow it is', { timeout: 40_000 }, async () => {
  const p = await open('training/month', { width: 820, height: 1180 }); assert.deepEqual(await p.locator('a[data-mark] > span:not(.i-sr)').last().evaluate((e) => { const r = document.createRange(), t = e.firstChild!, tops = [...t.textContent!].map((_, i) => { r.setStart(t, i); r.setEnd(t, i + 1); return Math.round(r.getBoundingClientRect().top); }), words: string[] = []; [...t.textContent!].forEach((c, i) => { if (!i || tops[i] !== tops[i - 1] && c !== ' ') words.push(''); words[words.length - 1] += c; }); return words.map((w) => w.trim()); }), ['Spring', 'sportive']); await end(p);
  const q = await open('training/day-bars', { width: 260, height: 900 }), back = (of: string) => q.locator(of).first().evaluate((e) => getComputedStyle(e).backgroundColor); assert.notEqual(await back('.i-card .i-train-well'), await back('.i-card')); await q.screenshot({ path: join(out, 'day-bars-narrow.png'), fullPage: true }); await end(q);
});

/* ---- all of them, looked at ---- */
test('every part in every state: three sizes, light and dark, and at twice the size of words', { timeout: 540_000 }, async () => {
  const wrong: string[] = [], queue = names.filter((n) => !process.env.PART || n === process.env.PART); assert.ok(queue.length); await Promise.all([1, 2, 3].map(async () => { for (let n = queue.shift(); n; n = queue.shift()) {
    const p = await open(n), name = n.replace('/', '-'); wrong.push(...(await look(p, name, out, { long: true })).map((x) => `${n}: ${x}`));
    await p.setViewportSize({ width: 320, height: 640 }); await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await still(p); await p.screenshot({ path: join(out, `${name}-twice.png`), fullPage: true });
    wrong.push(...(await p.evaluate(() => { const bad: string[] = [], over = document.documentElement.scrollWidth - innerWidth; if (over > 0) bad.push(`the page is ${over}px too wide`); for (const e of document.querySelectorAll<HTMLElement>('main *')) { if (e.closest('.i-sr, svg, [inert], select') || !e.checkVisibility() || !e.childElementCount && !e.textContent) continue; const how = getComputedStyle(e); if (how.overflowX !== 'visible' && how.overflowX !== 'auto' && how.overflowX !== 'scroll' && e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.i-ride-pages')) { bad.push(`${e.className || e.tagName} “${e.textContent!.slice(0, 24)}” is cut short`); if (bad.length > 3) break; } } return bad; })).map((x) => `${n}: at twice the size, ${x}`));
    await end(p);
  } })); assert.deepEqual(wrong, []);
});
test('with a computer’s own colours, what’s drawn is still there', { timeout: 60_000 }, async () => {
  for (const n of ['training/week-strip', 'training/write', 'training/day-bars', 'ride/screen', 'ride/climb']) { const p = await open(n, { forcedColors: 'active' }); await p.screenshot({ path: join(out, `forced-${n.replace('/', '-')}.png`) }); await end(p); }
  const p = await open('training/day-bars', { forcedColors: 'active' }), inks = await p.locator('.i-train-well').nth(1).evaluate((e) => [getComputedStyle(e).borderTopStyle, getComputedStyle(e.querySelector('i')!).backgroundColor]); assert.equal(inks[0], 'solid'); assert.notEqual(inks[1], 'rgba(0, 0, 0, 0)'); await end(p);
});
test('nothing went wrong on the way', () => assert.deepEqual(errs, []));
