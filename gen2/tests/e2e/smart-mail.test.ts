// Asking someone to something by email, on the real thing: what's typed is read on the page, a press puts it in their day and in the letter, the person who
// gets it answers from the link with nothing to sign in to, and whoever asked hears.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look, lookAt, still } from '../../tools/shots.mjs';
import { addDays, dayAt, instantOn, weekdayName } from '../../app/src/parts/words.ts'; import { PHONE, device, join as joins, mailed, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device, p: Page, account = ''; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'smart-')), ZONE = 'Europe/London', MAYA = 'maya@inflite.ai', ADA = 'ada@lind.example';
// (three days on: named by its weekday alone, and never today)
const today = dayAt(ZONE, Date.now()), DAY = addDays(today, 3), ON = weekdayName(DAY);
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', vars: { mail: { HOLD: '0' } } }), launch()]); maya = await device(b, s); ({ account } = await joins(maya, await s.invite(), 'Maya Okafor')); await mailed(s, 'acc_owner', [account]); p = maya.page; p.context().setDefaultTimeout(8000);
  await p.evaluate(() => hands.data.call('mail.claim', { body: { name: 'maya' } })); await p.evaluate(() => hands.data.refresh((n) => n.startsWith('mail.')));
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const go = async (path: string) => { await p.evaluate((to) => hands.router.go(to), path); await still(p); }, pane = () => p.locator('#pane'), button = (name: string, on: { getByRole: Page['getByRole'] } = p) => on.getByRole('button', { name, exact: true });
async function until<T>(what: string, f: () => Promise<T>, good: (x: T) => unknown): Promise<T> { let x = await f(); for (let i = 0; i < 150 && !good(x); i++) { await new Promise((r) => setTimeout(r, 60)); x = await f(); } assert.ok(good(x), `${what}: it stayed as ${JSON.stringify(x)?.slice(0, 400)}`); return x; }
/** Nothing on it is wrong: with SHOTS set, at every width and in the dark too. */
const shot = async (page: Page, name: string) => { const was = page.viewportSize()!, wrong = process.env.SHOTS ? await look(page, name, out) : (await lookAt(page, 'phone', name, out)).wrong; const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp.detach(); await page.setViewportSize(was); await still(page); assert.deepEqual(wrong, [], name); };
const write = async (words: string, to = ADA, subject = 'Hello') => { await go('/mail'); await go(`/mail/new?to=${encodeURIComponent(to)}&subject=${encodeURIComponent(subject)}`); await p.getByRole('textbox', { name: 'Message' }).click(); await p.keyboard.type(words); };
/** Sent, and what went. */
const send = async () => { const n = (await s.sent()).length; await button('Send', pane()).click(); await pane().waitFor({ state: 'detached' }); return until('it went', async () => { await s.tick('mail'); return (await s.sent()).slice(n); }, (x) => x.length > 0); };
const links = (html: string) => [...html.matchAll(/href="([^"]*\/coming#[^"]+)"/g)].map((m) => m[1]!.replace(/^https?:\/\/[^/]+/, '')), day = () => p.evaluate(async (d) => (await hands.data.call('day.get', { query: { from: d } })).days[0]!.moments, DAY);
const asks = (item: string) => p.evaluate(async (item) => (await hands.data.call('mail.asked', { query: { item } })).asks, item);
/** Somebody with a phone, who's never been here. */
const stranger = async (path: string) => { const c = await b.newContext({ ...PHONE, baseURL: s.url, locale: 'en-GB', timezoneId: ZONE }), page = await c.newPage(); c.setDefaultTimeout(8000); await page.goto(path); return page; };

test('a plan is read as it’s written, goes in their day and the letter, and is answered from the link', { timeout: 100_000 }, async () => {
  await write(`Fancy a ride on ${ON} at half nine? We could stop for cake.`, ADA, 'The hills'); const slip = pane().getByRole('complementary', { name: `Ride, ${ON} at 09:30` }); await slip.waitFor(); await slip.getByText('You’re free', { exact: false }).waitFor(); await shot(p, 'offered');
  assert.equal((await day()).filter((m) => m.title === 'Ride').length, 0, 'nothing’s done by offering'); await button('Add', slip).click(); const card = pane().getByRole('region', { name: 'Ride at 09:30' }); await card.waitFor(); assert.ok(await pane().getByRole('switch', { name: 'Ask them if they’re coming' }).isChecked()); await pane().getByText('In your day', { exact: true }).waitFor(); await shot(p, 'added');
  const it = (await until('it’s in their day', day, (x) => x.some((m) => m.title === 'Ride'))).find((m) => m.title === 'Ride')!; assert.equal(it.at, instantOn(ZONE, DAY, '09:30'));
  const [m] = await send(), ways = links(m!.html!); assert.equal(ways.length, 2); assert.match(ways[0]!, /\.yes$/); assert.match(ways[1]!, /\.no$/); assert.doesNotMatch(m!.html!, /<img|sent (?:from|with)/i);
  // opening it, as whatever checks an email's links does, answers nothing
  const a = await stranger(ways[0]!); await a.getByRole('heading', { name: 'Ride at 09:30' }).waitFor(); await a.getByText('Maya is asking you').waitFor(); assert.ok(await a.getByRole('radio', { name: 'I’m coming' }).isChecked()); await shot(a, 'asked'); const item = it.item ?? it.id; assert.equal((await asks(item))[0]!.guests[0]!.answer, null);
  await a.getByLabel('Add a note to Maya').fill('I’ll bring the cake'); await button('Tell Maya', a).click(); await a.getByText('Maya has been told.').waitFor(); await a.getByText('You’re coming').waitFor(); await shot(a, 'told');
  await go(`/item/${item}`); await pane().getByText('Who’s coming').waitFor(); await pane().getByText('Coming', { exact: true }).waitFor(); await pane().getByText('“I’ll bring the cake”').waitFor(); await shot(p, 'who');
  // and they change their mind, from the other button
  await a.goto(ways[1]!); await a.reload(); await a.getByRole('radio', { name: 'I can’t make it' }).waitFor(); assert.ok(await a.getByRole('radio', { name: 'I can’t make it' }).isChecked()); await button('Tell Maya', a).click(); await a.getByText('You can’t make it').waitFor(); assert.equal((await asks(item))[0]!.guests[0]!.answer, 'no');
  // moved: they're told (a couple of minutes after the last change, which are let go by here), and the link says so
  const n = (await s.sent()).length; await p.evaluate(async ({ item, starts }) => { hands.data.items.change(item, { starts, ends: null }); }, { item, starts: instantOn(ZONE, DAY, '11:00') }); const core = await s.db('core'); await until('it’s noticed', () => core.prepare('SELECT count(*) AS n FROM asked').first<number>('n'), Boolean); await core.prepare('UPDATE asked SET due = 1').run(); await until('they’re told it’s moved', async () => { await s.tick('mail'); return (await s.sent()).slice(n); }, (x) => x.some((m) => /11:00/.test(m.html ?? '')));
  await a.reload(); await a.getByRole('heading', { name: 'Ride at 11:00' }).waitFor(); await a.goto('/coming#gst_nothing0000.aaaaaaaaaaaaaaaaaaaaaa'); await a.reload(); await a.getByRole('heading', { name: 'This link doesn’t work' }).waitFor(); await a.context().close();
});
test('one taken out of the letter comes out of their day, and saying no thanks is the end of it', { timeout: 60_000 }, async () => {
  await write(`Shall we do lunch on ${ON} at 13:00?`); await button('Add', pane()).click(); await until('it’s in their day', day, (x) => x.some((m) => m.title === 'Lunch')); await button('Take out Lunch at 13:00', pane()).click(); await until('it’s out again', day, (x) => !x.some((m) => m.title === 'Lunch')); assert.equal(await button('Add', pane()).count(), 0);
  await go('/mail'); await write(`Dinner on ${ON} at 7pm?`); await button('No thanks', pane()).click(); await p.keyboard.type(' x'); await p.waitForTimeout(1000); assert.equal(await button('Add', pane()).count(), 0); await go('/mail');
});
test('what it put in their day and what’s written stay the same thing: moved there, it’s moved here, and a letter that’s thrown away takes it out', { timeout: 60_000 }, async () => {
  await write(`Fancy a walk on ${ON} at 11:00?`, ADA, 'A walk'); await button('Add', pane()).click(); const at = await until('it’s in their day', day, (x) => x.some((m) => m.title === 'Walk')), id = at.find((m) => m.title === 'Walk')!.item!;
  await p.evaluate(([id, starts, ends]) => { hands.data.items.change(id!, { starts, ends }); }, [id, instantOn(ZONE, DAY, '15:30'), instantOn(ZONE, DAY, '16:30')]); await pane().getByText('Walk at 15:30').waitFor();
  await button('More', pane()).click(); await p.getByRole('menuitem', { name: 'Delete' }).click(); await p.getByRole('dialog').getByRole('button', { name: /^Delete/ }).click(); await until('it’s out of their day', day, (x) => !x.some((m) => m.title === 'Walk')); await p.getByText('Draft deleted, and “Walk” is out of your day').waitFor(); await go('/mail');
});
test('times they’re free are offered, and the one that’s picked goes in their day', { timeout: 90_000 }, async () => {
  await write('Shall we have a coffee sometime next week?', ADA, 'Coffee'); await button('Offer', pane()).click(); const card = pane().getByRole('region', { name: 'Coffee' }); await card.waitFor(); assert.equal(await card.getByRole('listitem').count(), 3); await shot(p, 'times'); const [m] = await send(), ways = links(m!.html!); assert.ok(ways.length >= 3, ways.join());
  const a = await stranger(ways[1]!); await a.getByRole('heading', { name: 'Coffee' }).waitFor(); const second = a.getByRole('radio').nth(1); await until('the second’s picked', () => second.isChecked(), Boolean); await shot(a, 'pick'); await button('Tell Maya', a).click(); await a.getByText('Maya has been told.').waitFor(); await a.context().close();
  await until('it’s in their day', () => p.evaluate(async ([from, to]) => (await hands.data.call('day.get', { query: { from: from!, to: to! } })).days.flatMap((d) => d.moments).filter((m) => m.title === 'Coffee').length, [today, addDays(today, 15)]), (x) => x === 1);
});
test('what they say they’ll do is offered as a to-do', { timeout: 60_000 }, async () => {
  await write('I’ll send the photos tomorrow.'); await pane().getByText('as a to-do for you', { exact: false }).waitFor(); await button('Add', pane()).click(); await p.getByText('On your list').waitFor(); await until('it’s there', () => p.evaluate(async (d) => (await hands.data.call('day.get', { query: { from: d } })).days[0]!.moments.filter((m) => m.slot === 'to-do').map((m) => m.title), addDays(today, 1)), (x) => x.some((t) => /send the photos/i.test(t))); await go('/mail');
});
test('a time is put in by hand, with nothing written about one', { timeout: 60_000 }, async () => {
  await write('See you there.'); await button('Add a time', pane()).click(); const sheet = p.getByRole('dialog'); await sheet.getByLabel('What is it?').fill('Film'); await sheet.getByLabel('Day').fill(DAY); await sheet.getByLabel('Starts').fill('19:30'); await shot(p, 'by-hand'); await button('Add', sheet).click(); await pane().getByRole('region', { name: 'Film at 19:30' }).waitFor(); await button('Change it', pane()).click(); await sheet.getByLabel('Starts').fill('20:00'); await button('Save', sheet).click(); await pane().getByRole('region', { name: 'Film at 20:00' }).waitFor();
  const mine = await until('it’s in their day once', day, (x) => x.some((m) => m.title === 'Film' && m.at === instantOn(ZONE, DAY, '20:00'))); assert.equal(mine.filter((m) => m.title === 'Film').length, 1); await go('/mail');
});
test('“Are you free?” is answered from what their day says', { timeout: 60_000 }, async () => {
  const letter = (subject: string, words: string) => s.deliver(ADA, MAYA, `Authentication-Results: mx.cloudflare.net; dkim=pass header.d=lind.example; dmarc=pass header.from=lind.example policy.dmarc=reject; spf=pass\nFrom: Ada Lind <${ADA}>\nTo: ${MAYA}\nSubject: ${subject}\nMessage-ID: <${subject.replace(/\W/g, '')}@lind.example>\nDate: ${new Date(Date.now() - 6e4).toUTCString()}\nContent-Type: text/plain; charset=utf-8\n\n${words}`);
  const open = async (subject: string) => { const id = (await until('it’s here', () => p.evaluate(async () => (await hands.data.call('mail.list', { query: { box: 'inbox' } })).threads.map((t) => ({ id: t.id, subject: t.subject }))), (x) => x.some((t) => t.subject === subject))).find((t) => t.subject === subject)!.id; await go(`/mail/${id}`); };
  // (a day with nothing on it: the coffee above may have gone in any of next week's)
  const next = (await p.evaluate(async ([from, to]) => (await hands.data.call('day.get', { query: { from: from!, to: to! } })).days.filter((d) => !d.moments.length).map((d) => d.date), [addDays(today, 4), addDays(today, 6)]))[0]!; await letter('That day', `Hi Maya, are you free on ${weekdayName(next)}?`); await open('That day'); await pane().getByText(`You’ve nothing on ${weekdayName(next)}.`).waitFor(); await shot(p, 'free'); await button('Say you’re free', pane()).click(); await p.getByRole('textbox', { name: 'Message' }).getByText(`Yes, I’m free on ${weekdayName(next)}.`).waitFor(); await shot(p, 'answering'); await go('/mail');
  await letter('Catching up', 'When are you free for a coffee next week?'); await open('Catching up'); await button('Offer times you’re free', pane()).click(); await pane().getByRole('region', { name: 'Coffee' }).getByRole('listitem').nth(2).waitFor(); await go('/mail');
  assert.deepEqual(maya.errors.filter((e) => !/404|409/.test(e)), []);
});
