// A picture looked at closely, and the part of one that's kept: by finger, mouse and key. The gallery draws them (packages/ui/gallery/view.tsx, status.tsx),
// so nothing has to be running.
import { rmSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Page } from 'playwright';
import { FINGER, PHONE, WIDE, gallery, type Gallery } from './gallery.ts';

let g: Gallery; before(async () => { g = await gallery(); }, { timeout: 120_000 }); after(async () => { await g?.stop(); });
type Spot = [x: number, y: number];
const end = (p: Page) => p.context().close(), dialog = (p: Page) => p.getByRole('dialog'), focused = (p: Page) => p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? ''), calm = (p: Page) => p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))).then(() => {}));
const isOpen = (p: Page, name: string) => p.waitForFunction((n) => document.querySelector('dialog[open] h2')?.textContent === n, name), said = (p: Page) => p.locator('dialog [aria-live]').first().innerText();
/** Where the picture is, once it's still. */
const pic = async (p: Page) => { await p.waitForTimeout(60); await calm(p); const b = (await p.locator('.i-view-one[data-on] img').boundingBox())!; return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; };
/** Fingers put down, moved through each of these places and lifted, some milliseconds apart. */
async function fingers(p: Page, places: Spot[][], ms = 16): Promise<void> {
  const cdp = await p.context().newCDPSession(p), at = (all: Spot[]) => all.map(([x, y], id) => ({ x, y, id })); let down = 0;
  for (const x of places) { await cdp.send('Input.dispatchTouchEvent', { type: x.length > down ? 'touchStart' : 'touchMove', touchPoints: at(x) }); down = x.length; await p.waitForTimeout(ms); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach();
}
const drag = (from: Spot, to: Spot, steps = 6): Spot[][] => Array.from({ length: steps + 1 }, (_, i) => [[from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps]]);
const near = (a: number, b: number, by = 2) => assert.ok(Math.abs(a - b) <= by, `${a} isn’t ${b}`);

test('a picture opens, zooms, moves on and gives the focus back', { timeout: 60_000 }, async () => {
  const p = await g.open('view/pictures'); await p.getByRole('button', { name: 'Close' }).click(); await dialog(p).waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Open Harbour.jpg' }).focus(); await p.keyboard.press('Enter'); await isOpen(p, 'Harbour.jpg'); assert.equal(await dialog(p).getAttribute('aria-labelledby'), await p.locator('dialog h2').getAttribute('id')); assert.equal(await focused(p), 'Close'); await dialog(p).getByText('2 of 4, 3.1 MB').waitFor(); assert.equal(await said(p), '', 'its name has been read already');
  const fit = await pic(p); await p.keyboard.press('+'); const larger = await pic(p); near(larger.width, fit.width * 1.5); near(larger.cx, fit.cx); await p.keyboard.press('ArrowRight'); assert.ok((await pic(p)).cx < larger.cx, 'the arrow shows what’s to the right of it'); await isOpen(p, 'Harbour.jpg'); await p.keyboard.press('0'); near((await pic(p)).width, fit.width);
  await p.keyboard.press('-'); near((await pic(p)).width, fit.width, 1); await p.getByRole('button', { name: 'Larger' }).click(); near((await pic(p)).width, fit.width * 1.5); await p.getByRole('button', { name: 'Fit' }).click(); near((await pic(p)).width, fit.width); assert.equal(await p.getByRole('button', { name: 'Smaller' }).getAttribute('aria-disabled'), 'true');
  await p.mouse.dblclick(fit.cx + 100, fit.cy); const twice = await pic(p); near(twice.width, fit.width * 2.5); near((fit.cx + 100 - twice.cx) / twice.width, 100 / fit.width, .01); // what was under it still is
  await p.keyboard.press('0'); await p.keyboard.press('ArrowRight'); await isOpen(p, 'Tall tree.jpg'); assert.equal(await said(p), 'Tall tree.jpg, 3 of 4'); const tall = await pic(p); assert.ok(tall.height > tall.width && tall.y > 0 && tall.y + tall.height <= WIDE.height, 'all of it fits');
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await isOpen(p, 'The garden in June.jpg'); await p.keyboard.press('ArrowLeft'); await isOpen(p, 'The garden in June.jpg'); const back = p.getByRole('button', { name: 'The one before' }); assert.equal(await back.getAttribute('aria-disabled'), 'true');
  await p.getByRole('button', { name: 'The one after' }).click(); await isOpen(p, 'Harbour.jpg'); await p.keyboard.press('Escape'); await dialog(p).waitFor({ state: 'detached' }); assert.equal(await focused(p), 'Open Harbour.jpg'); await end(p);
});
test('by finger: pinched, moved about, swiped on, and swiped down to close', { timeout: 60_000 }, async () => {
  const p = await g.open('view/pictures', FINGER); await isOpen(p, 'The garden in June.jpg'); const fit = await pic(p), { cx, cy } = fit; assert.ok(fit.width >= PHONE.width - 2, 'it has the width of the phone');
  await fingers(p, [40, 60, 80, 100, 120].map((d): Spot[] => [[cx - d, cy], [cx + d, cy]])); const large = await pic(p); near(large.width / fit.width, 3, .1); near(large.cx, cx, 4);
  await fingers(p, drag([cx + 60, cy], [cx - 60, cy])); const moved = await pic(p); near(moved.cx, large.cx - 120, 14); await isOpen(p, 'The garden in June.jpg');
  await fingers(p, drag([370, cy], [10, cy])); await fingers(p, drag([370, cy], [10, cy])); await fingers(p, drag([370, cy], [10, cy])); const edge = await pic(p); near(edge.x + edge.width, PHONE.width, 1); // never past its own edge
  await fingers(p, [120, 90, 60, 30, 20].map((d): Spot[] => [[cx - d, cy], [cx + d, cy]])); near((await pic(p)).width, fit.width); near((await pic(p)).cx, cx);
  await fingers(p, [[[cx, cy]]]); await fingers(p, [[[cx, cy]]]); near((await pic(p)).width, fit.width * 2.5); await fingers(p, [[[cx, cy]]]); await fingers(p, [[[cx, cy]]]); near((await pic(p)).width, fit.width);
  await fingers(p, drag([cx, cy], [cx - 25, cy]), 60); near((await pic(p)).cx, cx); await isOpen(p, 'The garden in June.jpg'); // not far enough
  await fingers(p, drag([cx + 80, cy], [cx - 80, cy + 20])); await isOpen(p, 'Harbour.jpg'); near((await pic(p)).cx, cx); await fingers(p, drag([cx - 80, cy], [cx + 80, cy])); await isOpen(p, 'The garden in June.jpg'); await fingers(p, drag([cx - 80, cy], [cx + 100, cy])); await isOpen(p, 'The garden in June.jpg'); near((await pic(p)).cx, cx); // there's none before it
  await fingers(p, drag([cx, cy], [cx, cy - 200])); await isOpen(p, 'The garden in June.jpg'); await fingers(p, drag([cx, cy], [cx + 10, cy + 40], 12), 40); near((await pic(p)).cy, cy); await isOpen(p, 'The garden in June.jpg');
  // (a second finger put down part way through a slide makes it a pinch, and a tap that slips a little is a tap)
  await fingers(p, [...drag([cx + 60, cy], [cx - 80, cy], 4), ...[60, 80, 100].map((d): Spot[] => [[cx - d, cy], [cx + d, cy]])]); assert.ok((await pic(p)).width > fit.width * 1.3); await isOpen(p, 'The garden in June.jpg'); await fingers(p, [[[cx, cy]]]); await fingers(p, [[[cx, cy]]]); near((await pic(p)).width, fit.width);
  for (const to of [[cx, cy + 14], [cx - 14, cy]] as Spot[]) { await fingers(p, drag([cx, cy], to, 3), 4); near((await pic(p)).cx, cx); await isOpen(p, 'The garden in June.jpg'); } await fingers(p, drag([cx, cy], [cx - 70, cy], 3), 8); await isOpen(p, 'Harbour.jpg'); await fingers(p, drag([cx, cy], [cx + 70, cy], 3), 8); await isOpen(p, 'The garden in June.jpg'); // a flick is enough
  for (const name of ['The one before', 'Smaller', 'Fit', 'Larger', 'The one after']) assert.ok((await p.getByRole('button', { name }).boundingBox())!.height >= 44, `${name} is there for a finger too`);
  await fingers(p, drag([cx, cy], [cx, cy + 220])); await dialog(p).waitFor({ state: 'detached' }); await end(p);
});
test('a button pressed straight after a slide hears it', { timeout: 60_000 }, async () => {
  // (a browser that takes the lift for a flick of its own spends the next press on stopping that)
  const p = await g.open('view/pictures', FINGER), cy = (await pic(p)).cy, before = (await p.getByRole('button', { name: 'The one before' }).boundingBox())!; for (let i = 0; i < 6; i++) { await fingers(p, drag([300, cy], [80, cy], 5), 12); await isOpen(p, 'Harbour.jpg'); await p.waitForTimeout(i * 40); await p.touchscreen.tap(before.x + 22, before.y + 22); await isOpen(p, 'The garden in June.jpg'); } await end(p);
  const q = await g.open('view/crop', FINGER), w = (await q.locator('.i-crop').boundingBox())!, turn = (await q.getByRole('button', { name: 'Turn it' }).boundingBox())!, y = w.y + w.height / 2; await q.waitForFunction(() => document.body.dataset.kept);
  for (let i = 0; i < 6; i++) { await fingers(q, drag([w.x + 20, y], [w.x + w.width - 20, y], 5), 12); await q.waitForTimeout(i * 40); await q.touchscreen.tap(turn.x + 20, turn.y + 22); await q.waitForFunction((t) => JSON.parse(document.body.dataset.kept!).turn === t, (i + 1) % 4); } await end(q);
});
test('by a trackpad’s pinch and a mouse’s wheel, and the page under it stays where it was', { timeout: 30_000 }, async () => {
  const p = await g.open('view/pictures'); await isOpen(p, 'The garden in June.jpg'); const fit = await pic(p), held = () => p.locator('.i-view-stage').getAttribute('data-held'), rested = () => p.waitForFunction(() => !document.querySelector('.i-view-stage')!.hasAttribute('data-held'));
  await p.mouse.move(fit.cx, fit.cy); await p.keyboard.down('Control'); await p.mouse.wheel(0, -50); await p.waitForFunction(() => document.querySelector('.i-view-stage[data-held]')); await p.keyboard.up('Control'); await rested(); const large = await pic(p); near(large.width / fit.width, Math.exp(.5), .02);
  await p.mouse.wheel(0, 60); await p.waitForFunction((y) => document.querySelector('.i-view-one[data-on] img')!.getBoundingClientRect().y < y - 40, large.y); await rested(); near((await pic(p)).cy, large.cy - 60); assert.equal(await held(), null, 'and it isn’t still held once it’s still');
  // (Safari on a Mac says a pinch in its own way)
  await p.keyboard.press('0'); await pic(p); await p.evaluate(([x, y]) => { for (const [type, scale] of [['gesturestart', 1], ['gesturechange', 1.5], ['gesturechange', 2]] as const) document.querySelector('.i-view-stage')!.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { scale, clientX: x, clientY: y })); }, [fit.cx, fit.cy]); await rested(); near((await pic(p)).width / fit.width, 2, .02);
  await p.evaluate(() => { document.body.style.minHeight = '3000px'; scrollTo(0, 100); }); for (const y of [20, fit.cy, WIDE.height - 20]) { await p.mouse.move(400, y); await p.mouse.wheel(0, 200); } await p.waitForTimeout(300); assert.equal(await p.evaluate(() => scrollY), 100); await p.keyboard.press('Escape'); await dialog(p).waitFor({ state: 'detached' }); await p.mouse.wheel(0, 200); await p.waitForFunction(() => scrollY > 100); await end(p);
});
test('Escape closes the picture and not what’s under it', { timeout: 60_000 }, async () => {
  const p = await g.open('view/screen-over'); await isOpen(p, 'Harbour.jpg'); await p.keyboard.press('Escape'); await dialog(p).waitFor({ state: 'detached' }); const pane = p.locator('#pane'); await pane.getByText('House').waitFor(); await p.waitForTimeout(100); assert.equal(await pane.count(), 1);
  // (with nothing holding the focus the frame would hear it first. And a menu that's open is shut before the picture is)
  await p.getByRole('button', { name: 'Open it' }).click(); await isOpen(p, 'Harbour.jpg'); await p.evaluate(() => (document.activeElement as HTMLElement).blur()); await p.keyboard.press('Escape'); await dialog(p).waitFor({ state: 'detached' }); assert.equal(await pane.count(), 1); assert.equal(await focused(p), 'Open it');
  await p.keyboard.press('Enter'); await isOpen(p, 'Harbour.jpg'); await p.getByRole('button', { name: 'More for Harbour.jpg' }).click(); await p.getByRole('menuitem', { name: 'Download' }).waitFor(); await p.waitForFunction(() => document.activeElement?.textContent === 'Download'); await p.keyboard.press('Escape'); await p.getByRole('menu').waitFor({ state: 'detached' }); await p.waitForTimeout(100); await isOpen(p, 'Harbour.jpg'); assert.equal(await focused(p), 'More for Harbour.jpg');
  await p.keyboard.press('Escape'); await dialog(p).waitFor({ state: 'detached' }); assert.equal(await pane.count(), 1); await p.keyboard.press('Escape'); await pane.waitFor({ state: 'detached' }); await end(p);
});
test('a browser that shuts it by itself, as Back does on some phones, closes it as the button would', { timeout: 30_000 }, async () => {
  const p = await g.open('view/pictures'); await isOpen(p, 'The garden in June.jpg'); await p.evaluate(() => document.querySelector('dialog')!.close()); await dialog(p).waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'Open Harbour.jpg' }).click(); await isOpen(p, 'Harbour.jpg'); await end(p);
});
test('a picture that can’t be opened says so', { timeout: 60_000 }, async () => {
  const p = await g.open('view/lost'); await p.getByText('This couldn’t be opened').waitFor(); assert.equal(await p.locator('.i-view-one[data-on] img').count(), 0, 'and there’s no broken one'); await p.getByRole('button', { name: 'Try again' }).click(); await p.getByText('Asked for 2 again').waitFor(); await p.getByText('This couldn’t be opened').waitFor();
  await p.keyboard.press('ArrowRight'); await isOpen(p, 'Tall tree.jpg'); await p.locator('.i-view-one[data-on] img').waitFor(); await p.keyboard.press('Escape'); await dialog(p).waitFor({ state: 'detached' }); await end(p);
});
test('what’s still coming has a block of its shape, and those beside it are asked for', { timeout: 60_000 }, async () => {
  const p = await g.open('view/coming'); const block = p.getByRole('img', { name: 'Harbour.jpg, on its way' }); await block.waitFor(); const b = (await block.boundingBox())!; near(b.width / b.height, 1.5, .02); assert.equal(await p.evaluate(() => document.body.dataset.asked), '1 2 0', 'the one looked at first');
  await p.evaluate(() => dispatchEvent(new Event('arrive'))); await p.locator('.i-view-one[data-on] img').waitFor(); await block.waitFor({ state: 'detached' }); await end(p);
  const q = await g.open('view/away'); await q.getByText('This needs a connection').waitFor(); assert.equal(await q.getByRole('button', { name: 'Try again' }).count(), 0); const again = (event: string) => q.evaluate(async (x) => { delete document.body.dataset.asked; dispatchEvent(new Event(x)); await new Promise((r) => { setTimeout(r, 100); }); return document.body.dataset.asked; }, event); assert.equal(await again('online'), '0'); assert.equal(await again('reached'), '0', 'and when whoever shows it finds the connection’s back'); await end(q);
});
test('a picture whose address answers nothing is tried again when there’s a connection', { timeout: 30_000 }, async () => {
  const p = await g.open('view/address'); await p.getByText('This couldn’t be opened').waitFor(); writeFileSync(join(g.dir, 'not-there.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><path d="M0 0h80v60H0z"/></svg>');
  await p.getByRole('button', { name: 'Try again' }).click(); await p.locator('.i-view-one[data-on] img').waitFor(); await p.getByText('This couldn’t be opened').waitFor({ state: 'detached' }); await end(p);
});
test('one that needed a connection is there when it’s come to, if the connection came back meanwhile', { timeout: 30_000 }, async () => {
  rmSync(join(g.dir, 'not-there.svg'), { force: true }); const p = await g.open('view/address'); await p.getByText('This couldn’t be opened').waitFor(); await p.context().setOffline(true); await p.getByRole('button', { name: 'Try again' }).click(); await p.getByText('This needs a connection').waitFor();
  await p.keyboard.press('ArrowLeft'); await isOpen(p, 'The garden in June.jpg'); await pic(p); await p.locator('.i-view-one[data-on] img').evaluate((e) => { e.id = 'same'; }); writeFileSync(join(g.dir, 'not-there.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><path d="M0 0h80v60H0z"/></svg>');
  await p.context().setOffline(false); await p.waitForFunction(() => document.querySelector('.i-view-one:not([data-on]) img[data-is="here"]')); assert.equal(await p.locator('.i-view-one[data-on] img').getAttribute('id'), 'same', 'the one being looked at isn’t fetched again'); await p.keyboard.press('ArrowRight'); await isOpen(p, 'Harbour.jpg'); await p.locator('.i-view-one[data-on] img').waitFor(); await end(p);
});
test('what’s said while it’s open is in the middle of it, over an open item too', { timeout: 30_000 }, async () => {
  for (const viewport of [WIDE, { width: 820, height: 1180 }, PHONE]) { const p = await g.open('view/screen-over', { viewport }); await isOpen(p, 'Harbour.jpg'); await p.getByRole('button', { name: 'More for Harbour.jpg' }).click(); await p.getByRole('menuitem', { name: 'Download' }).click(); await dialog(p).getByText('Downloading').waitFor(); const t = (await p.locator('dialog .i-toast').boundingBox())!; near(t.x + t.width / 2, viewport.width / 2); await end(p); }
});
test('its own actions, and words written under it, keep their keys', { timeout: 60_000 }, async () => {
  const p = await g.open('view/reply', FINGER); await isOpen(p, 'Harbour.jpg'); const box = p.getByRole('textbox', { name: 'Reply to Tom' }); await box.tap(); await p.keyboard.type('0 - lovely'); await p.keyboard.press('ArrowLeft'); await isOpen(p, 'Harbour.jpg'); assert.equal(await box.inputValue(), '0 - lovely'); assert.equal(await p.getByRole('button', { name: 'Larger' }).isVisible(), false, 'the keyboard has their room');
  await p.getByRole('button', { name: 'Send' }).click(); await dialog(p).getByText('Sent').waitFor(); await p.getByRole('button', { name: 'Save it' }).click(); const toast = dialog(p).getByText('Saved', { exact: true }); await toast.waitFor(); const t = (await toast.boundingBox())!; assert.ok(await p.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('.i-toast') != null, [t.x + 4, t.y + 4]), 'and it can be seen'); assert.equal(await p.getByRole('button', { name: /^More for/ }).count(), 0, 'two are buttons'); await end(p);
});
test('a film plays, stops when it’s left, and has no sizes', { timeout: 60_000 }, async () => {
  const p = await g.open('view/film'); await isOpen(p, 'Ducks.webm'); await p.waitForFunction(() => document.querySelector('video')!.readyState > 1); assert.equal(await p.getByRole('button', { name: 'Larger' }).isVisible(), false); await p.evaluate(() => { const v = document.querySelector('video')!; v.muted = v.loop = true; return v.play(); });
  await p.getByRole('button', { name: 'The one after' }).click(); await isOpen(p, 'Harbour.jpg'); assert.equal(await p.evaluate(() => document.querySelector('video')?.paused ?? true), true); const fit = await pic(p); await p.getByRole('button', { name: 'Larger' }).click(); near((await pic(p)).width, fit.width * 1.5); await end(p);
});
test('a film is there to be played where nothing’s fetched until it is, as when saving data', { timeout: 30_000 }, async () => {
  // (a file it has made itself is always fetched, so this one is given an address)
  const p = await g.open('view/film'); writeFileSync(join(g.dir, 'ducks.webm'), new Uint8Array(await p.evaluate(async () => [...new Uint8Array(await (await fetch(document.querySelector('video')!.src)).arrayBuffer())])));
  await p.context().addInitScript(() => { URL.createObjectURL = () => 'ducks.webm'; Object.defineProperty(HTMLMediaElement.prototype, 'preload', { set(this: HTMLMediaElement) { this.setAttribute('preload', 'none'); } }); }); await p.goto(`file://${g.dir}/index.html?1#view/film`); await isOpen(p, 'Ducks.webm');
  const film = p.locator('.i-view-one[data-on] video'); await p.waitForFunction(() => { const v = document.querySelector('video'); return v && getComputedStyle(v).opacity === '1'; }); assert.equal(await film.evaluate((v: HTMLVideoElement) => v.readyState), 0); await film.evaluate((v: HTMLVideoElement) => { v.muted = true; return v.play(); }); await p.waitForFunction(() => document.querySelector('video')!.videoWidth > 0); await end(p);
});
test('with less motion asked for, it’s there at once', { timeout: 30_000 }, async () => {
  const p = await g.open('view/pictures', { reducedMotion: 'reduce' }); await p.keyboard.press('ArrowRight'); await isOpen(p, 'Harbour.jpg'); assert.equal(await p.evaluate(() => document.getAnimations().length), 0); const b = (await p.locator('.i-view-one[data-on]').boundingBox())!; near(b.x, 0); await end(p);
});

const kept = (p: Page) => p.evaluate(() => JSON.parse(document.body.dataset.kept ?? 'null') as { x: number; y: number; size: number; turn: number } | null);
test('the part of a picture that’s kept is chosen by finger, slider and key, and never runs past its edge', { timeout: 60_000 }, async () => {
  const p = await g.open('view/crop', FINGER); await p.waitForFunction(() => document.body.dataset.kept); const first = (await kept(p))!; near(first.x, (1 - 1 / 1.5) / 2, .01); assert.deepEqual([first.y, first.size, first.turn], [0, 1, 0], 'the middle of it, as large as can be');
  const w = (await p.locator('.i-crop').boundingBox())!, cx = w.x + w.width / 2, cy = w.y + w.height / 2; await fingers(p, drag([cx - 100, cy], [cx + 100, cy])); assert.equal((await kept(p))!.x, 0); await fingers(p, drag([cx + 100, cy], [cx - 120, cy])); near((await kept(p))!.x, 1 - 1 / 1.5, .01); assert.equal((await kept(p))!.y, 0);
  await fingers(p, [40, 60, 80].map((d): Spot[] => [[cx - d, cy], [cx + d, cy]])); near((await kept(p))!.size, .5, .06); const slider = p.getByRole('slider', { name: 'Zoom' }); assert.match((await slider.getAttribute('aria-valuetext'))!, /^[12](\.\d)? times$/); await slider.fill('4'); near((await kept(p))!.size, .25, .001); await slider.fill('1'); assert.equal((await kept(p))!.size, 1);
  await p.getByRole('button', { name: 'Turn it' }).click(); const on = (await kept(p))!; assert.equal(on.turn, 1); assert.equal(on.x, 0); near(on.y, 1 - 1 / 1.5, .01); // what was in the round still is: the right of it is now the foot
  const frame = p.getByRole('application', { name: /^Your photo\. Arrow keys move it/ }); await frame.focus(); await p.keyboard.press('ArrowDown'); assert.ok((await kept(p))!.y > .2); await p.keyboard.press('+'); near((await kept(p))!.size, 1 / 1.25, .001); await p.keyboard.press('-'); near((await kept(p))!.size, 1, .001); for (const turn of [2, 3, 0]) { await p.keyboard.press('r'); await p.waitForFunction((t) => JSON.parse(document.body.dataset.kept!).turn === t, turn); }
  assert.ok(await p.evaluate(() => { const at = (e: Element) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }; return [...document.querySelectorAll('.i-crop, .i-crop-small')].every((box) => { const b = at(box), i = at(box.querySelector('img')!); return i[0]! <= b[0]! + 1 && i[1]! <= b[1]! + 1 && i[2]! >= b[2]! - 1 && i[3]! >= b[3]! - 1; }); }), 'there’s picture everywhere, in the small ones too'); await end(p);
});
test('a picture that can’t be read to crop says so, and gives nothing to save', { timeout: 30_000 }, async () => { const p = await g.open('view/crop-lost'); await p.getByText('That picture couldn’t be read here. Try a JPEG or a PNG.').waitFor(); assert.equal(await kept(p), null); assert.equal(await p.getByRole('slider').count(), 0); await end(p); });
test('a verdict’s words are never broken in the middle, however large they are', { timeout: 30_000 }, async () => {
  const p = await g.open('status/verdicts', { viewport: { width: 320, height: 640 } }), first = p.locator('.i-verdict').first(), one = async () => { const m = (await first.locator('> span').boundingBox())!, h = (await first.locator('h2').boundingBox())!; return { beside: h.x >= m.x + m.width, lines: await first.locator('h2').evaluate((e) => { const r = document.createRange(), t = e.firstChild!; r.setStart(t, 0); r.setEnd(t, 'Everything’s'.length); return r.getClientRects().length; }) }; };
  assert.deepEqual(await one(), { beside: true, lines: 1 }); await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await calm(p); assert.deepEqual(await one(), { beside: false, lines: 1 }, 'its mark is above them instead'); await end(p);
});
test('nothing went wrong on any of those pages', () => { assert.deepEqual(g.errors, []); });
