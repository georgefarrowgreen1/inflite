// InFlite as someone would use it, from start to finish, in a real browser on a phone and on a wide screen: each of these goes
// through several places, and is done by touching what's on the screen. What's behind it is only looked at to be sure.
//
//   SHOTS=<folder> node --no-warnings --test tests/e2e/journeys.test.ts     leaves the photographs there
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as path } from 'node:path';
import type { Browser, Page } from 'playwright'; import type { Actor, Item, NewItem, ServiceBinding } from '@inflite/contract'; import { launch } from '../../tools/browser.mjs'; import { SIZES, lookAt, still } from '../../tools/shots.mjs';
import { addDays, dayAt, instantOn } from '../../app/src/parts/words.ts'; import { device, PHONE, type Device } from './people.ts'; import { HOME, SATURDAY, ZONE, outside, scene, type Scene, type Someone } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

type Size = 'phone' | 'wide'; const BOTH = [['a phone', 'phone'], ['a wide screen', 'wide']] as const;
let s: Stack, b: Browser, c: Scene; const out = process.env.SHOTS ?? mkdtempSync(path(tmpdir(), 'journeys-')), opened: Device[] = [];
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside }), launch()]); c = await scene(s, b); for (const x of [c.maya, c.tom, c.ada]) x.device.context.setDefaultTimeout(10_000); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

/* ---- hands ---- */
const go = async (p: Page, to: string) => { await p.goto(to); await still(p); }, size = (p: Page, to: Size) => p.setViewportSize(SIZES[to]), button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }), press = (p: Page, name: string | RegExp) => button(p, name).last().click();
const sheet = (p: Page) => p.getByRole('dialog'), pane = (p: Page) => p.locator('#pane'), title = (p: Page, name: string | RegExp) => p.getByRole('heading', { level: 1, name }).waitFor(), line = (p: Page, day: string, name: string) => p.locator(`[data-day="${day}"] .i-moment`, { hasText: name });
/** A day that's still to come, by itself, with all of it showing. */
const unfold = async (p: Page, day: string) => { await go(p, `/day/${day}`); await p.locator(`[data-day="${day}"]`).waitFor(); const x = p.locator(`[data-day="${day}"] .i-day-fold-h button[aria-expanded="false"]`); if (await x.count()) await x.first().click(); };
/** Photographed in both themes, with nothing wrong with it, and with no more than a sixth of a phone's height spent on getting about. */
async function fine(p: Page, at: Size, name: string) { const { wrong, note } = await lookAt(p, at, name, out) as { wrong: string[]; note: { navigation?: number } }; assert.deepEqual(wrong, [], name); assert.ok((note.navigation ?? 0) <= 16, `${name}: navigation is ${note.navigation}% of a phone`); }
async function until<T>(f: () => Promise<T>, good: (x: T) => boolean): Promise<T> { let x = await f(); for (let i = 0; i < 160 && !good(x); i++) { await new Promise((r) => setTimeout(r, 50)); x = await f(); } assert.ok(good(x), `it stayed as ${JSON.stringify(x)?.slice(0, 300)}`); return x; }
const get = async (id: string, who: Someone = c.maya) => (await who.ok('items.get', `/v2/items/${id}`)).item, all = async (who: Someone, type: string) => (await who.ok('items.list', `/v2/items?type=${type}&limit=100`)).items, remove = async (who: Someone, id: string) => { await who.ok('items.remove', `/v2/items/${id}?version=${(await get(id, who)).version}`, { method: 'DELETE' }); };
/** A browser nobody's signed in on. */
async function fresh(at: Size, to = '/'): Promise<Device> { const d = await device(b, s, { ...(at === 'phone' ? PHONE : { viewport: SIZES.wide }), path: to }); d.context.setDefaultTimeout(10_000); opened.push(d); return d; }
const inside = (p: Page) => p.waitForFunction(() => location.pathname === '/' && !!document.querySelector('nav'));
/** What the core does by the clock, now: the rules, for one person. */
const rules = async (who: Someone) => { const actor: Actor = { account: who.account, name: who.name, role: 'owner', via: 'system', access: 'clock', scopes: '*', fresh: false, zone: ZONE, home: HOME }, r = await (await s.mf.getWorker('core') as unknown as ServiceBinding).call({ route: 'rules.run', actor, params: {}, query: {}, body: undefined, request: 'req_clock', origin: '' } as unknown as Parameters<ServiceBinding['call']>[0]); assert.ok(r.ok); };
const today = () => dayAt(ZONE, Date.now());

/* ---- arriving ---- */
for (const [where, at] of BOTH) test(`an invitation becomes a useful Day in four steps, on ${where}`, { timeout: 90_000 }, async () => {
  const { url } = await c.maya.ok('invite.make', '/v2/invites', { method: 'POST', body: { name: 'Uma', space: c.ids.home, spaceRole: 'edit', role: 'member' } }), d = await fresh(at, '/welcome'), p = d.page; await p.goto(url);
  await title(p, 'Maya Okafor invited you to InFlite'); await fine(p, at, 'join-1'); await press(p, /^I’m new here/);
  await title(p, 'What should people call you?'); await p.getByLabel('Your name').fill(`Uma ${where}`); await press(p, 'Create account');
  await title(p, 'Choose a way back in'); await fine(p, at, 'join-3'); await press(p, 'Do this later');
  await title(p, 'Start your day'); await press(p, 'Say where home is'); await sheet(p).getByLabel('Find it').fill('Read'); await sheet(p).getByRole('button', { name: /^Reading/ }).click(); await button(p, /^Home: Reading/).waitFor();
  await press(p, 'Connect a calendar'); await sheet(p).getByText('Calendar link').click(); await sheet(p).getByRole('textbox').first().fill('https://club.example/fixtures.ics'); await press(p, 'Connect this calendar'); await button(p, /^Calendar: Club fixtures/).waitFor(); await fine(p, at, 'join-4'); await press(p, 'Open Today'); await inside(p);
  // (useful: the weather where they live, what the household has on, and their own calendar)
  await p.getByRole('region', { name: 'Now', exact: true }).getByRole('link', { name: /^Weather, / }).waitFor(); await fine(p, at, 'join-day'); await unfold(p, addDays(today(), 1)); await line(p, addDays(today(), 1), 'Tom away').waitFor(); await unfold(p, addDays(today(), 3)); await line(p, addDays(today(), 3), 'Quiz night').waitFor(); assert.deepEqual(d.errors, []);
  // (so that who's in the household is as it was for what comes next)
  await c.maya.ok('spaces.leave', `/v2/spaces/${c.ids.home}/members/${await p.evaluate(() => hands.data.me.value!.account)}`, { method: 'DELETE' });
});
/** What the code on a screen says, as a camera would read it. */
const hearCodes = (d: Device) => d.context.addInitScript(() => { const real = TextEncoder.prototype.encode; TextEncoder.prototype.encode = function (t?: string) { if (t?.includes('/qr/')) (globalThis as { code?: string }).code = t; return real.call(this, t); }; });
for (const [where, at, other] of [['a phone', 'phone', 'wide'], ['a wide screen', 'wide', 'phone']] as const) test(`a second device is signed in from the first, on ${where}`, { timeout: 60_000 }, async () => {
  const first = c.maya.device.page, d = await fresh(at, '/welcome'), p = d.page; await size(first, other); await hearCodes(d); await p.goto('/signin'); await press(p, 'Use another device'); const code = await (await p.waitForFunction(() => (globalThis as { code?: string }).code)).jsonValue() as string, n = (await p.locator('b').filter({ hasText: /^\d\d$/ }).textContent())!; await fine(p, at, 'second-code');
  await first.goto(code); await fine(first, other, 'second-allow'); await press(first, n); await title(first, /is signed in/); await inside(p); await unfold(p, addDays(today(), 1)); await line(p, addDays(today(), 1), 'Tom away').waitFor(); await fine(p, at, 'second-day');
  await go(p, `/note/${c.ids.sealed}`); await pane(p).getByText('the blue lamp from the market', { exact: false }).waitFor(); assert.deepEqual(d.errors, [], 'and its key came with it');
});
for (const [where, at] of BOTH) test(`the phone’s lost: the recovery key brings back even a sealed note, on ${where}`, { timeout: 60_000 }, async () => {
  const p = c.maya.device.page; await size(p, at); await go(p, '/settings/recovery'); await button(p, /^Make (one|a new one)$/).last().click(); await button(p, /^Make a (new|recovery) key$/).click(); const code = (await sheet(p).locator('code').textContent())!.trim(); await p.getByLabel('I’ve kept it somewhere safe').check(); await fine(p, at, 'lost-key'); await press(p, 'Use this key');
  const d = await fresh(at, '/signin'), q = d.page; await q.getByRole('link', { name: 'I can’t get in' }).click(); await press(q, /^A recovery key/); await q.getByLabel('Recovery key').fill(code); await press(q, 'Get back in'); await title(q, 'You’re back in'); await fine(q, at, 'lost-back');
  await q.getByRole('link', { name: 'Open Today' }).click(); await inside(q); await go(q, `/note/${c.ids.sealed}`); await pane(q).getByText('the blue lamp from the market', { exact: false }).waitFor(); await fine(q, at, 'lost-sealed'); assert.deepEqual(d.errors, []);
});

/* ---- a day ---- */
for (const [where, at] of BOTH) test(`an event is made, moved, and put back, on ${where}`, { timeout: 60_000 }, async () => {
  const p = c.maya.device.page, day = addDays(today(), 2), name = `Choir on ${where}`; await size(p, at); await go(p, '/'); await press(p, 'Add'); await sheet(p).getByText('Event', { exact: true }).click(); await sheet(p).getByLabel('What is it?').fill(name); await sheet(p).getByLabel('Day', { exact: true }).fill(day); await sheet(p).getByLabel('Starts').fill('18:00'); await fine(p, at, 'event-add'); await sheet(p).getByRole('button', { name: 'Add', exact: true }).click();
  await p.getByText(`“${name}” is added`).waitFor(); const [it] = await until(async () => (await all(c.maya, 'event')).filter((i) => i.title === name), (x) => x.length === 1); assert.equal(it!.starts, instantOn(ZONE, day, '18:00'));
  await unfold(p, day); await line(p, day, name).getByRole('link').first().click(); await pane(p).getByRole('heading', { name }).waitFor(); await pane(p).getByRole('button', { name: 'Change', exact: true }).click(); await sheet(p).getByLabel('Starts').fill('20:15'); await sheet(p).getByRole('button', { name: 'Save', exact: true }).click(); await until(() => get(it!.id), (x) => x.starts === instantOn(ZONE, day, '20:15')); await pane(p).getByText('20:15', { exact: false }).first().waitFor(); await fine(p, at, 'event-moved');
  await p.locator('.i-toast').getByRole('button', { name: 'Undo' }).or(pane(p).getByRole('button', { name: 'Undo', exact: true })).first().click(); await until(() => get(it!.id), (x) => x.starts === instantOn(ZONE, day, '18:00')); await pane(p).getByText('18:00', { exact: false }).first().waitFor(); await remove(c.maya, it!.id);
});
for (const [where, at] of BOTH) test(`a rule moves a ride out of the rain, Day says why, and Undo puts it back, on ${where}`, { timeout: 60_000 }, async () => {
  // (half an hour, so that there's room for it on her busy Saturday too, when that's tomorrow)
  const p = c.maya.device.page, day = addDays(today(), 1), starts = instantOn(ZONE, day, '17:00'), ride = await c.maya.make({ type: 'activity', title: `Gravel ride on ${where}`, starts, data: { sport: 'ride', planned: true, minutes: 30 } } as NewItem); await rules(c.maya); const moved = await get(ride.id); assert.notEqual(moved.starts, starts);
  await size(p, at); await unfold(p, day); const on = line(p, day, ride.title); await on.getByText('Moved from 17:00.', { exact: false }).waitFor(); assert.match(await on.innerText(), /Rain/); await on.scrollIntoViewIfNeeded(); await fine(p, at, 'rule-day'); await on.getByRole('link').first().click(); await pane(p).locator('.i-changed').getByRole('button', { name: 'Undo', exact: true }).click();
  await until(() => get(ride.id), (x) => x.starts === starts); await rules(c.maya); assert.equal((await get(ride.id)).starts, starts, 'and it isn’t moved again'); await remove(c.maya, ride.id);
});
test('a list two people share keeps up in under a second, one on a phone and one on a wide screen', { timeout: 60_000 }, async () => {
  const [m, t] = [c.maya.device.page, c.tom.device.page]; await size(m, 'wide'); await size(t, 'phone'); await Promise.all([go(m, `/list/${c.ids.shopping}`), go(t, `/list/${c.ids.shopping}`)]); const box = (p: Page, name: string) => pane(p).getByRole('checkbox', { name, exact: true }); await Promise.all([box(m, 'Milk').waitFor(), box(t, 'Milk').waitFor()]); await m.waitForTimeout(500);
  const times: number[] = [], seen = async (f: () => Promise<unknown>, there: Page, name: string, on: boolean) => { const saw = there.waitForFunction(([name, on]) => [...document.querySelectorAll('#pane [role=checkbox], #pane input[type=checkbox]')].some((e) => (e.getAttribute('aria-label') === name || (e as HTMLInputElement).labels?.[0]?.textContent?.trim() === name) && (e.getAttribute('aria-checked') === 'true' || (e as HTMLInputElement).checked) === on), [name, on] as const, { polling: 10 }), t0 = Date.now(); await f(); await saw; times.push(Date.now() - t0); };
  await seen(() => box(m, 'Milk').check(), t, 'Milk', true); await seen(() => box(t, 'Milk').uncheck(), m, 'Milk', false); await seen(() => box(t, 'Stamps').check(), m, 'Stamps', true); await seen(() => box(m, 'Stamps').uncheck(), t, 'Stamps', false);
  assert.ok(Math.max(...times) < 1000, `it took ${times.join(', ')} ms`); await fine(m, 'wide', 'shared-list'); await fine(t, 'phone', 'shared-list');
});
for (const [where, at] of BOTH) test(`a bill is paid from Day, on ${where}`, { timeout: 60_000 }, async () => {
  const p = c.maya.device.page; await size(p, at); await go(p, '/'); await p.getByRole('checkbox', { name: /^Water bill/ }).first().click(); await p.getByText(/^“Water bill.*” is paid$/).waitFor(); await fine(p, at, 'bill-paid'); await until(() => get(c.ids.water), (x) => x.type === 'money' && !!x.data.paid);
  await go(p, '/money'); await p.getByText('Subscriptions', { exact: true }).first().waitFor(); assert.equal(await button(p, /^Mark paid: Water bill/).count(), 0); await fine(p, at, 'bill-money'); await c.maya.ok('items.change', `/v2/items/${c.ids.water}`, { method: 'PATCH', body: { version: (await get(c.ids.water)).version, data: { paid: null } } });
});

/* ---- one request, and post ---- */
for (const [where, at] of BOTH) test(`one request in Ask becomes a plan across three apps, and one tap undoes it, on ${where}`, { timeout: 90_000 }, async () => {
  const p = c.tom.device.page; if (at === 'phone') { await remove(c.tom, c.ids.supper); await c.tom.make({ type: 'person', title: 'Maya Okafor', data: { account: c.maya.account, emails: ['maya@okafor.example'] } }); }
  const count = async () => [(await all(c.tom, 'activity')).length, (await all(c.tom, 'task')).length, (await c.tom.ok('mail.list', '/v2/mail/threads?box=drafts')).threads.length], was = await count(); await size(p, at); await go(p, '/ask');
  await p.getByRole('textbox').last().fill('Plan Saturday around a long ride and dinner at seven'); await p.keyboard.press('Enter'); await p.getByText('Nothing happens until you approve.').last().waitFor(); assert.deepEqual(await count(), was); await fine(p, at, 'ask-plan'); await press(p, 'Approve all 3'); await p.getByText('Done. Three things changed.').last().waitFor(); await until(count, (x) => x.join() === was.map((n) => n + 1).join()); await fine(p, at, 'ask-done');
  await p.evaluate((to) => hands.router.go(to), `/day/${SATURDAY}`); await line(p, SATURDAY, 'Long ride').waitFor(); await p.goBack(); await press(p, 'Undo all'); await p.getByText('Everything it did has been put back.').last().waitFor(); await until(count, (x) => x.join() === was.join()); await go(p, `/day/${SATURDAY}`); await until(() => line(p, SATURDAY, 'Long ride').count(), (n) => !n);
});
for (const [where, at] of BOTH) test(`mail arrives, is answered, and the booking in it is in Day, on ${where}`, { timeout: 90_000 }, async () => {
  const p = c.maya.device.page, n = at === 'phone' ? 1 : 2, day = addDays(today(), 3), time = `1${n}:20`, ref = `QX77${n}`, starts = instantOn(ZONE, day, time), subject = `Your table, ${ref}`; await size(p, at); await go(p, '/mail');
  const booking = { '@context': 'http://schema.org', '@type': 'FoodEstablishmentReservation', reservationNumber: ref, reservationStatus: 'http://schema.org/ReservationConfirmed', underName: { '@type': 'Person', name: 'Maya' }, reservationFor: { '@type': 'FoodEstablishment', name: `The Mill ${n}`, address: '2 Mill Lane, Reading' }, startTime: starts, partySize: '2' };
  await s.deliver('table@mill.example', c.address, `Authentication-Results: mx.cloudflare.net; dkim=pass header.d=mill.example; dmarc=pass header.from=mill.example policy.dmarc=reject; spf=pass\nFrom: The Mill <table@mill.example>\nTo: Maya <${c.address}>\nSubject: ${subject}\nDate: ${new Date().toUTCString()}\nMessage-ID: <${ref}@mill.example>\nMIME-Version: 1.0\nContent-Type: text/html; charset=utf-8\n\n<script type="application/ld+json">${JSON.stringify(booking)}</script><p>Your table for two is booked. Will you want the garden?</p>\n`);
  const row = p.locator('#main .i-li', { hasText: subject }); await row.waitFor(); await fine(p, at, 'mail-arrived'); await row.getByRole('link').click(); await p.locator('#pane .i-mail-letter').getByText('Will you want the garden?').waitFor(); await fine(p, at, 'mail-read');
  const before = (await s.sent()).length; await pane(p).getByRole('button', { name: 'Reply', exact: true }).click(); await p.getByRole('textbox', { name: 'Message' }).click(); await p.keyboard.type('Yes, the garden.'); await fine(p, at, 'mail-reply'); await pane(p).getByRole('button', { name: 'Send', exact: true }).click(); await p.getByText('Sent', { exact: true }).waitFor(); const [sent] = await until(async () => { await s.tick('mail'); return (await s.sent()).slice(before); }, (x) => x.length > 0); assert.match(sent!.text ?? sent!.html!, /Yes, the garden\./); assert.equal(sent!.subject, `Re: ${subject}`);
  await go(p, `/day/${day}`); const on = line(p, day, `The Mill ${n}`); await on.waitFor(); assert.match(await on.innerText(), new RegExp(time)); await on.getByText('Mail', { exact: false }).first().waitFor(); await fine(p, at, 'mail-day');
});

/* ---- without a connection, and without a place in it ---- */
for (const [where, at] of BOTH) test(`with no connection everything’s still readable, and a change is sent once, on ${where}`, { timeout: 90_000 }, async () => {
  const p = c.maya.device.page, net = c.maya.device.context; await size(p, at); await p.goto('/'); await p.waitForFunction(() => !!navigator.serviceWorker?.controller); await p.waitForTimeout(1500);
  const places: [string, string, RegExp][] = [['day', '/', /Renew the passport/], ['people', '/people', /Tom Reyes/], ['library', '/library', /Boiler engineer/], ['note', `/note/${c.ids.note}`, /expansion vessel/], ['sealed', `/note/${c.ids.sealed}`, /blue lamp/], ['list', `/list/${c.ids.shopping}`, /Lamp oil/], ['trip', `/trip/${c.ids.lisbon}`, /Casa do Alecrim/], ['item', `/item/${c.ids.dinner}`, /Dinner at Tom’s/], ['money', '/money', /Music/], ['mail', '/mail', /Shall I bring dessert/], ['ask', '/ask', /Ask/]];
  for (const [, to] of places.slice(8, 10)) await go(p, to);
  const sent: string[] = []; p.on('request', (r) => { if (r.method() !== 'GET' && /\/v2\//.test(r.url())) sent.push(`${r.method()} ${new URL(r.url()).pathname}`); }); await net.setOffline(true); let was = 0;
  try {
    for (const [name, to, has] of places) { await p.goto(to); await p.waitForFunction((rx) => new RegExp(rx).test(document.body.innerText) || [...document.querySelectorAll('textarea, input')].some((e) => new RegExp(rx).test((e as HTMLInputElement).value)), has.source); await p.getByText(/^You’re offline\./).first().waitFor({ state: 'attached' }); if (['day', 'note', 'mail'].includes(name)) await fine(p, at, `offline-${name}`); }
    was = (await get(c.ids.passport)).version; await p.goto('/'); await p.getByRole('checkbox', { name: 'Renew the passport' }).click(); await p.getByText('“Renew the passport” is done').waitFor(); await p.getByText('1 change will be sent when you’re back.', { exact: false }).waitFor(); assert.equal((await get(c.ids.passport)).version, was); sent.length = 0;
  } finally { await net.setOffline(false); }
  const x = await until(() => get(c.ids.passport), (i) => i.type === 'task' && !!i.data.done); await p.waitForFunction(() => hands.data.waiting.value === 0); await p.waitForTimeout(800); assert.equal((await get(c.ids.passport)).version, x.version); assert.equal(x.version, was + 1, 'once'); assert.equal(sent.filter((r) => /items|sync|changes/.test(r) && !/live/.test(r)).length, 1, sent.join()); p.removeAllListeners('request');
  await c.maya.ok('items.change', `/v2/items/${c.ids.passport}`, { method: 'PATCH', body: { version: x.version, data: { done: null } } });
});
for (const [where, at] of [['a phone', 'phone'], ['a wide screen', 'wide']] as const) test(`someone who’s taken out of a space sees nothing more of it, on ${where}`, { timeout: 60_000 }, async () => {
  // (Tom from Home, while he has its list open; then Ada from the Ride club, while she's looking at it)
  const [who, name, space, open, had] = at === 'phone' ? [c.tom, 'Tom Reyes', c.ids.home, `/list/${c.ids.shopping}`, 'Lamp oil'] as const : [c.ada, 'Ada Lind', c.ids.club, `/item/${c.ids.vote}`, 'Sunday ride'] as const, m = c.maya.device.page, q = who.device.page, id = open.split('/').pop()!; await size(q, at); await size(m, at === 'phone' ? 'wide' : 'phone'); await go(q, open); await pane(q).getByText(had).or(pane(q).getByRole('checkbox', { name: had })).first().waitFor();
  await go(m, `/space/${space}?show=people`); await m.locator('main').getByRole('button', { name, exact: true }).click(); await sheet(m).getByRole('button', { name: /^Take them out/ }).click(); await pane(q).getByText('isn’t here', { exact: false }).first().waitFor(); await fine(q, at, 'removed');
  const status = async (p: string) => (await fetch(s.url + p, { headers: { cookie: who.cookie } })).status; assert.deepEqual([await status(`/v2/items/${id}`), (await who.ok('spaces.list', '/v2/spaces')).spaces.some((x) => x.id === space)], [404, false]); assert.equal(await q.evaluate(async (space) => (await hands.data.items.all((i: Item) => i.space === space)).length, space), 0, 'nor is it kept on the device');
  for (const to of ['/', '/library', '/people']) { await go(q, to); assert.doesNotMatch(await q.locator('#main').innerText(), at === 'phone' ? /Lamp oil|Lisbon trip|Bins out/ : /Vote: Sunday ride/); }
});
test('nothing went wrong that nobody saw', () => { for (const d of [c.maya.device, c.tom.device, c.ada.device, ...opened]) assert.deepEqual(d.errors.filter((e) => !/Failed to load resource|ERR_INTERNET|net::/.test(e)), []); });
