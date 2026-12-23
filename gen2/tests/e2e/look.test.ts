// How it looks where someone would notice: what's beside a list with nothing open, what stays put when a page scrolls, and
// the small things that would give it away. In a real browser against the six real Workers and the household in scene.ts.
//
//   SHOTS=<folder> node --no-warnings --test tests/e2e/look.test.ts     leaves the photographs there
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as path } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { SIZES, look, still } from '../../tools/shots.mjs'; import { instantOn } from '../../app/src/parts/words.ts'; import { ZONE, outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';
let s: Stack, b: Browser, c: Scene, p: Page; const out = process.env.SHOTS ?? mkdtempSync(path(tmpdir(), 'look-'));
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch()]); c = await scene(s, b, { open: ['maya'] }); p = c.maya.device.page; c.maya.device.context.setDefaultTimeout(8000); await p.setViewportSize(SIZES.wide); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });
const open = async (to: string) => { await p.goto(to); await still(p); }, side = () => p.locator('#beside'), box = async (at: string) => (await p.locator(at).boundingBox())!, where = () => p.evaluate(() => location.pathname);
const thread = async (box = 'inbox') => (await c.maya.ok('mail.list', `/v2/mail/threads?box=${box}`)).threads;

test('on a wide screen a list with nothing open shows what’s worth seeing, and nothing else has changed', { timeout: 90_000 }, async () => {
  const newest = (await thread())[0]!, kept = (await c.maya.ok('library.get', '/v2/library')).items.filter((x) => x.kind !== 'folder')[0]!;
  for (const [to, title] of [['/', /./], ['/people', /./], ['/library', new RegExp(kept.sealed ? 'Present ideas' : kept.title)], [`/library/folder/${c.ids.folder}`, /Ground floor plan/], [`/space/${c.ids.home}`, /./], ['/mail', new RegExp(newest.subject)], ['/settings', /^You$/], ['/ask', /Waiting for you/]] as const) {
    await open(to); const name = to.replace(/_?[\w-]{12,}$/, ''); await side().locator('h1, h2, textarea').first().waitFor(); assert.match(await side().locator('h1, h2, textarea').first().evaluate((e) => (e as HTMLTextAreaElement).value ?? e.textContent), title, name);
    const list = await box('.i-list'), pane = await box('#beside'); assert.ok(Math.abs(list.x + list.width - pane.x) <= 1 && Math.abs(pane.x + pane.width - 1366) <= 1 && pane.height === 860, `${name}: it fills the rest`);
    assert.equal(await where(), to); assert.equal(await p.locator('#pane').count(), 0); assert.ok(await p.evaluate(() => !document.activeElement?.closest('#beside')), `${name}: the cursor hasn’t moved`); assert.match(await p.title(), / · InFlite$/); if (to !== '/ask') assert.equal(await p.locator('#main [data-on]').count(), 1, `${name}: its line is marked`);
  }
  assert.equal((await thread())[0]!.unread, true, 'and it’s still new'); await open('/mail'); assert.equal(await p.title(), 'Mail · InFlite');
});
test('doing something with what’s beside a list opens it, where it is', { timeout: 60_000 }, async () => {
  await open('/mail'); const id = (await thread())[0]!.id, was = await box('#beside'); await side().getByRole('button', { name: 'Reply', exact: true }).click(); await p.waitForURL(`**/mail/${id}`); await p.locator('#pane').getByRole('button', { name: 'Send' }).waitFor(); assert.deepEqual(await box('#pane'), was); await p.waitForFunction(async () => !(await (await fetch('/v2/mail/threads?box=inbox')).json() as { threads: { unread: boolean }[] }).threads[0]!.unread);
  await p.goBack(); await p.waitForURL('**/mail'); await side().getByRole('button', { name: 'Reply', exact: true }).waitFor(); assert.equal(await side().getByRole('button', { name: 'Send' }).count(), 0, 'shut, it’s only shown again');
  // (something of her own that's on now, so it's what comes first whatever the time is)
  const own = await c.maya.make({ type: 'event', title: 'Sorting the loft', starts: instantOn(ZONE, c.today, '00:00'), ends: new Date(Date.now() + 36e5).toISOString(), data: {} }); await open('/'); const dentist = await side().locator('h2').innerText(); assert.equal(dentist, 'Sorting the loft'); assert.equal(await p.locator('#main [data-on]').count(), 1, 'and its line is on the day, though what began since is over'); await side().getByRole('button', { name: 'Change', exact: true }).focus(); await p.keyboard.press('Enter'); await p.getByRole('dialog').waitFor(); assert.match(await where(), /^\/item\//, dentist); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForURL((u) => u.pathname === '/'); await c.maya.ok('items.remove', `/v2/items/${own.id}?version=${own.version}`, { method: 'DELETE' });
});
const send = (id: string, subject: string, type = 'text/plain', body = 'Hello') => s.deliver('tom@lane.example', 'maya@me.inflite.ai', `From: Tom Reed <tom@lane.example>\nTo: maya@me.inflite.ai\nSubject: ${subject}\nMessage-ID: <${id}@lane.example>\nContent-Type: ${type}\n\n${body}\n`), shown = (title: string) => side().locator('h1, h2').filter({ hasText: title }).first().waitFor();
test('coming back to a list, it’s the newest that’s shown, and what’s being looked at isn’t taken away', { timeout: 90_000 }, async () => {
  await open('/mail'); await side().locator('h2').first().waitFor(); const was = await side().locator('h2').first().innerText(); await p.goto('about:blank'); await send('back-1', 'Back by six'); await open('/mail'); await shown('Back by six');
  await send('back-2', 'Nearly there'); await p.locator('#main .i-li', { hasText: 'Nearly there' }).waitFor(); await p.waitForTimeout(500); assert.equal(await side().locator('h2').first().innerText(), 'Back by six', `not ${was}, nor what came while it was there`);
  await p.evaluate(() => hands.router.go('/library')); await side().locator('h2, textarea').first().waitFor();
  // (until InFlite has heard of it here, the list it has is as new as it knows, and what's beside that rightly stays)
  const heard = p.evaluate(() => new Promise<void>((ok) => { const stop = hands.data.onLive((n) => { if (n.t === 'changed' && n.kind === 'mail') { stop(); setTimeout(ok, 300); } }); })); await send('back-3', 'At the gate'); await heard; await p.evaluate(() => hands.router.go('/mail')); await shown('At the gate');
});
test('what’s beside a day or a space follows the clock until someone’s looking through it, and then it stays where it is', { timeout: 90_000 }, async () => {
  // (each began before the one made before it, just after midnight, so it comes first whatever the time is and whatever else is on)
  const midnight = Date.parse(instantOn(ZONE, c.today, '00:00')), made: string[] = [], make = async (title: string, minute: number) => { made.push((await c.maya.make({ type: 'event', title, space: c.ids.home, starts: new Date(midnight + minute * 60e3).toISOString(), ends: new Date(Date.now() + 36e5).toISOString(), data: { notes: 'What we agreed.\n'.repeat(120) } })).id); }, top = () => side().evaluate((e) => Math.round(e.scrollTop));
  for (const [n, to] of ['/', `/space/${c.ids.home}`].entries()) {
    const name = ['Day', 'Space'][n]!, minute = 9 - n * 3; await make(`${name} one`, minute); await open(to); await shown(`${name} one`); await make(`${name} two`, minute - 1); await shown(`${name} two`);
    const view = await box('#beside'); await p.mouse.move(view.x + view.width / 2, view.y + 300); await p.mouse.wheel(0, 500); await p.waitForFunction(() => (document.querySelector('#beside')?.scrollTop ?? 0) > 300); await p.waitForTimeout(300); const place = await top();
    const read = p.waitForResponse(async (r) => r.url().includes('/v2/day') && (await r.text()).includes(`${name} three`)); await make(`${name} three`, minute - 2); await read; await p.waitForTimeout(700); assert.deepEqual([await side().locator('h2').first().innerText(), await top()], [`${name} two`, place], 'the same thing, at the same place'); await p.goto('about:blank');
  }
  for (const id of made) await c.maya.ok('items.remove', `/v2/items/${id}?version=1`, { method: 'DELETE' });
});
test('what’s beside a day stays for someone going through it by key, and an hour after they’ve stopped it’s what’s on now again', { timeout: 60_000 }, async () => {
  const midnight = Date.parse(instantOn(ZONE, c.today, '00:00')), made: string[] = [], make = async (title: string, minute: number) => { made.push((await c.maya.make({ type: 'event', title, starts: new Date(midnight + minute * 60e3).toISOString(), ends: new Date(Date.now() + 5 * 36e5).toISOString(), data: { location: 'The Oak' } })).id); };
  const q = await c.maya.device.context.newPage(), head = () => q.locator('#beside h2').first().innerText(), inside = () => q.evaluate(() => !!document.activeElement?.closest('#beside') && document.activeElement !== document.querySelector('#beside')); await q.setViewportSize(SIZES.wide); await make('Key one', 5); await q.clock.install({ time: new Date() }); await q.goto('/'); await q.locator('#beside h2', { hasText: 'Key one' }).waitFor();
  await q.locator('#beside').evaluate((e) => (e as HTMLElement).focus()); await q.keyboard.press('Tab'); assert.ok(await inside()); const read = q.waitForResponse(async (r) => r.url().includes('/v2/day') && (await r.text()).includes('Key two')); await make('Key two', 4); await read; await q.clock.runFor(2000); await q.waitForTimeout(500); assert.deepEqual([await head(), await inside()], ['Key one', true]);
  await q.clock.fastForward(62 * 60e3); await q.clock.runFor(61e3); await q.locator('#beside h2', { hasText: 'Key two' }).waitFor(); await q.close(); for (const id of made) await c.maya.ok('items.remove', `/v2/items/${id}?version=1`, { method: 'DELETE' });
});
test('a finger that scrolls what’s only shown doesn’t open it, and a tap does', { timeout: 60_000 }, async () => {
  const hand = await c.maya.device.context.newCDPSession(p); await hand.send('Emulation.setTouchEmulationEnabled', { enabled: true }); await p.setViewportSize({ width: 1366, height: 500 }); await open('/settings'); const pane = await box('#beside'), x = pane.x + 200, move = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number, at = x) => hand.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: at, y }] });
  await move('touchStart', 450); for (let y = 430; y >= 150; y -= 20) await move('touchMove', y); await move('touchEnd'); await p.waitForTimeout(300); assert.equal(await where(), '/settings'); assert.ok(await side().evaluate((e) => e.scrollTop) > 0, 'it did scroll');
  await side().evaluate((e) => { e.scrollTop = 0; }); const on = (await side().locator('input').first().boundingBox())!; await move('touchStart', on.y + on.height / 2, on.x + 20); await move('touchEnd'); await p.waitForURL('**/settings/you'); await hand.send('Emulation.setTouchEmulationEnabled', { enabled: false }); await hand.detach(); await p.setViewportSize(SIZES.wide);
});
test('pressing inside a letter with a look of its own opens it', { timeout: 60_000 }, async () => {
  await send('letter-1', 'The club’s letter', 'text/html', '<div style="background:#0b3d5c;color:#fff;padding:40px"><h1>Spring rides</h1><p>Every Sunday</p></div>'); await open('/mail'); await shown('The club’s letter'); await side().locator('iframe').contentFrame().locator('h1').click(); await p.waitForURL(/\/mail\/./); await p.locator('#pane').waitFor();
});
test('where nothing’s worth it, or there’s no room, the list is by itself in the middle', { timeout: 60_000 }, async () => {
  for (const to of ['/search', '/mail/box/spam', '/ask/earlier']) { await open(to); assert.equal(await side().count(), 0, to); const m = await box('#main'); assert.ok(Math.abs(m.x - 200 - (1366 - m.x - m.width)) <= 2, `${to}: ${JSON.stringify(m)}`); }
  await p.setViewportSize(SIZES.middle); for (const to of ['/', '/people', '/settings']) { await open(to); assert.equal(await side().count(), 0, to); } await p.setViewportSize(SIZES.wide);
});
test('the places stay where they are however far a page scrolls, and nothing shows over the bar at its top', { timeout: 60_000 }, async () => {
  for (const [w, h] of [[1366, 700], [820, 700]] as const) for (const to of ['/', '/people', '/weather', '/settings']) {
    await p.setViewportSize({ width: w, height: h }); await open(to); await p.mouse.move(w === 1366 ? 400 : 500, 400); await p.mouse.wheel(0, 700); await p.waitForTimeout(400); const nav = await box('.i-side'); assert.ok(Math.abs(nav.y) < 1 && nav.height === h, `${to} at ${w}: ${JSON.stringify(nav)}`); if (w === 1366) assert.equal(await p.evaluate(() => scrollY), 0, `${to}: the page itself is no longer than the screen`);
    const bar = p.locator('.i-slim > div').first(), r = (await bar.boundingBox())!, list = await box('.i-list'); assert.equal(await p.locator('.i-slim').first().getAttribute('data-on'), 'true', to); assert.equal(Math.round(r.y), 0, `${to} at ${w}: the bar is at the very top`); assert.ok(r.height >= 34 && Math.abs(r.x - list.x) <= 1 && Math.abs(r.width - list.width) <= 1, `${to} at ${w}: ${JSON.stringify([r, list])}`);
  }
  await p.setViewportSize(SIZES.phone); await open('/people'); await p.mouse.wheel(0, 700); await p.waitForTimeout(400); const words = await p.locator('.i-slim > div').first().evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().top; }); assert.ok(words >= 4, `its words begin at ${words}`); await p.setViewportSize(SIZES.wide);
});
test('an app with something open beside it has none of itself underneath', { timeout: 30_000 }, async () => {
  await p.setViewportSize(SIZES.wide); for (const to of [`/weather/day/${c.today}`, '/fitness']) { await open(to); if (to === '/fitness') await p.evaluate((id) => hands.router.go(`/item/${id}`), c.ids.ride); await p.locator('#pane h2').first().waitFor(); await still(p); assert.equal(await p.locator('#pane').evaluate((e) => getComputedStyle(e).boxShadow), 'none', 'it’s beside it, not over it'); const pane = await box('#pane'), over = await p.evaluate((x) => [...document.querySelectorAll('#main *')].filter((e) => !e.closest('.i-sr, svg, .i-wx, .i-slim') && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > x + 1).length, pane.x); assert.equal(over, 0, to); }
});
test('Settings is marked as where you are, by itself', { timeout: 30_000 }, async () => {
  for (const to of ['/settings', '/settings/rules']) { await open(to); assert.deepEqual(await p.locator('.i-side [aria-current]').allInnerTexts(), ['Settings']); } await open('/people'); assert.deepEqual(await p.locator('.i-side [aria-current]').allInnerTexts(), ['People']);
});
test('a time is always one line, and a ring is whole', { timeout: 60_000 }, async () => {
  await open(`/space/${c.ids.home}`); const all = p.locator('.i-moment > span', { hasText: 'All day' }).first(); assert.ok(await all.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getClientRects().length === 1 && r.getBoundingClientRect().right <= e.nextElementSibling!.getBoundingClientRect().left; }));
  await open('/people'); for (const n of [0, 1]) {
    const row = p.locator('.i-li .i-open').nth(n); await p.locator('.i-title-end .i-open').focus(); await row.focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
    const { clipped, off } = await row.evaluate((e) => { const how = getComputedStyle(e, '::after'), reach = parseFloat(how.outlineWidth) + parseFloat(how.outlineOffset), r = e.closest('.i-li')!.getBoundingClientRect(); let clipped = false; for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).overflowX !== 'visible') { const b = x.getBoundingClientRect(); if (r.left - reach < b.left || r.right + reach > b.right) clipped = true; } return { clipped, off: how.outlineStyle }; }); assert.equal(off, 'solid'); assert.equal(clipped, false);
  }
});
test('what’s said is over the column it’s about', { timeout: 60_000 }, async () => {
  const over = async () => { const t = await box('.i-toast'), list = await box('.i-list'), pane = await box('#pane, #beside'); return t.x >= list.x && t.x + t.width <= list.x + list.width ? 'list' : t.x >= pane.x && t.x + t.width <= 1366 ? 'pane' : 'both'; };
  await open(`/item/${c.ids.passport}`); await p.locator('#pane').getByRole('button', { name: /^Done/ }).first().click(); await p.locator('.i-toast').waitFor(); assert.equal(await over(), 'pane'); await p.locator('.i-toast').getByRole('button', { name: 'Undo' }).click(); await p.locator('.i-toast').waitFor({ state: 'detached' });
  await p.locator('#main .i-moment', { hasText: 'Renew the passport' }).getByRole('button', { name: /^Done/ }).click(); await p.locator('.i-toast').waitFor(); assert.equal(await over(), 'list'); await p.locator('.i-toast').getByRole('button', { name: 'Undo' }).click();
});
test('what’s sealed has a lock on it in every list', { timeout: 60_000 }, async () => {
  await open('/library'); await p.getByRole('link', { name: 'Present ideas' }).waitFor(); const locks = () => p.locator('#main .i-li').filter({ has: p.getByRole('img', { name: 'Sealed' }) }).allInnerTexts(); assert.equal((await locks()).length, 1); assert.match((await locks())[0]!, /Present ideas/);
  await open('/search'); await p.getByRole('searchbox').fill('lamp'); await p.getByText('Sealed, found on this device').waitFor(); assert.ok((await locks()).some((t) => t.includes('Present ideas')));
});
test('an address breaks where it’s joined, and plain mail is in this theme’s colours', { timeout: 60_000 }, async () => {
  // (found by a word that's only in it: a date nine days off may say January too)
  const [council, tom, club] = (await Promise.all(['council tax', 'Dinner', 'quiz'].map(async (q) => (await c.maya.ok('mail.list', `/v2/mail/threads?box=inbox&q=${encodeURIComponent(q)}`)).threads[0]!.id))) as [string, string, string]; await p.setViewportSize({ width: 320, height: 700 });
  await open(`/mail/${council}`); const lines = await p.locator('#pane .i-mail-head p').first().evaluate((e) => { const out: string[] = []; let y = -1; for (const n of e.childNodes) for (const c of n.nodeType === 3 ? [n] : []) for (let i = 0; i < c.nodeValue!.length; i++) { const r = document.createRange(); r.setStart(c, i); r.setEnd(c, i + 1); const t = r.getBoundingClientRect().top; if (Math.abs(t - y) > 4) { out.push(''); y = t; } out[out.length - 1] += c.nodeValue!.charAt(i); } return out; });
  assert.equal(lines.join(''), 'counciltax@exampleton.gov.uk'); for (const l of lines.slice(1)) assert.match(l, /^(exampleton|\.)/, lines.join(' / ')); await p.setViewportSize(SIZES.wide); await p.emulateMedia({ colorScheme: 'dark' });
  const colours = () => p.locator('#pane').evaluate((e) => { const said = [...e.querySelectorAll('.i-day-said')][0]; return { frames: e.querySelectorAll('iframe').length, words: said ? getComputedStyle(said).color : '', ink: getComputedStyle(e).color }; });
  for (const id of [tom, council]) { await open(`/mail/${id}`); await p.locator('#pane .i-day-said').first().waitFor(); const x = await colours(); assert.equal(x.frames, 0); assert.equal(x.words, x.ink); } await open(`/mail/${club}`); await p.locator('#pane iframe').first().waitFor(); assert.equal((await colours()).frames, 1, 'a letter with a look of its own keeps it'); await p.emulateMedia({ colorScheme: null });
});
test('About says which version this is, and leads to the rest', { timeout: 30_000 }, async () => {
  await open('/about'); await p.getByText(/^InFlite \d+\.\d+\.\d+$/).waitFor(); for (const x of ['Privacy', 'Terms', 'Status']) assert.equal(await p.getByRole('link', { name: x }).getAttribute('href'), `/${x.toLowerCase()}`); await p.getByRole('link', { name: 'Terms' }).click(); await p.getByRole('heading', { name: 'Terms' }).waitFor(); assert.deepEqual(await look(p, 'about', out), []); await p.setViewportSize(SIZES.wide);
});
test('with letters twice the size on the narrowest phone, the places under them don’t touch', { timeout: 30_000 }, async () => {
  await p.setViewportSize({ width: 320, height: 640 }); await open('/'); await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await p.waitForTimeout(200);
  const at = await p.evaluate(() => [...document.querySelectorAll('.i-dock a')].map((a) => { const r = document.createRange(); r.selectNodeContents(a.lastChild!); const w = r.getBoundingClientRect(), b = a.getBoundingClientRect(); return [w.left, w.right, b.left, b.right, r.getClientRects().length]; })); for (const [i, [l, r, bl, br, n]] of (at as [number, number, number, number, number][]).entries()) { assert.ok(l >= bl && r <= br, `its own place holds ${i}: ${at[i]}`); assert.equal(n, 1); if (i) assert.ok(l - (at[i - 1]![1] ?? 0) >= 6, `${i} is ${l - (at[i - 1]![1] ?? 0)}px from the one before`); }
  await p.evaluate(() => { document.documentElement.style.fontSize = ''; }); await p.setViewportSize(SIZES.wide);
});
test('nothing’s wrong with any of them, at the middle width too', { timeout: 120_000 }, async () => {
  const wrong: string[] = []; for (const [name, to] of [['day', '/'], ['people', '/people'], ['library', '/library'], ['mail', '/mail'], ['space', `/space/${c.ids.home}`], ['settings', '/settings'], ['ask', '/ask']] as const) { await p.setViewportSize(SIZES.wide); await open(to); wrong.push(...(await look(p, name, out)).map((x) => `${name} ${x}`)); } assert.deepEqual(wrong, []); assert.deepEqual(c.maya.device.errors, []);
});
