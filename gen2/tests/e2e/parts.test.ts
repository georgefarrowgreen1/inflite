// The parts every screen shares (app/src/parts), in a real browser against the six real Workers and the household in scene.ts:
// adding and changing each kind of thing, doing what a line offers, the way back, who may, what's sealed, and no connection. Then every view of every
// part in packages/ui/gallery is photographed, a file at a time: PART=view/film photographs only that, and SHOTS=<folder> keeps the photographs.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, readdirSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import type { Browser, Page } from 'playwright'; import type { Item } from '@inflite/contract'; import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs';
import { addDays, instantOn } from '../../app/src/parts/words.ts'; import { SATURDAY, ZONE, outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type { View } from './bench.tsx';

let s: Stack, b: Browser, c: Scene, p: Page; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'parts-'));
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/bench.tsx', outside }), launch()]); c = await scene(s, b, { open: ['maya', 'ada'] }); p = c.maya.device.page; for (const x of [c.maya, c.ada]) x.device.context.setDefaultTimeout(8000); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const open = async (page: Page, view: View, props: object = {}) => { await page.evaluate(([v, x]) => bench(v, x), [view, props] as const); await still(page); };
const get = async (id: string) => (await c.maya.ok('items.get', `/v2/items/${id}`)).item, all = async (type: string) => (await c.maya.ok('items.list', `/v2/items?type=${type}&limit=100`)).items, named = async (type: string, title: string) => (await all(type)).filter((i) => i.title === title);
async function until<T>(f: () => Promise<T>, good: (x: T) => boolean): Promise<T> { let x = await f(); for (let i = 0; i < 80 && !good(x); i++) { await new Promise((r) => setTimeout(r, 50)); x = await f(); } assert.ok(good(x), `it stayed as ${JSON.stringify(x)?.slice(0, 300)}`); return x; }
const sheet = () => p.getByRole('dialog'), field = (label: string) => sheet().getByLabel(label, { exact: true }), press = (name: string) => sheet().getByRole('button', { name, exact: true }).click(), gone = () => sheet().waitFor({ state: 'detached' });

test('an event is added in a few keys: what’s wrong is said where it is, and there’s a way back', { timeout: 60_000 }, async () => {
  await open(p, 'day'); await p.getByRole('button', { name: 'Add', exact: true }).click(); await sheet().getByText('Event', { exact: true }).click(); await press('Add');
  await p.waitForFunction(() => document.activeElement!.getAttribute('aria-invalid') === 'true'); // the first thing to put right has the cursor
  await p.keyboard.type('Choir'); await field('Starts').fill('18:00'); assert.equal(await field('Ends').inputValue(), '19:00', 'the end follows');
  await press('More'); await field('Where').fill('The hall'); await field('Repeats').selectOption('week'); await field('Reminder').selectOption('60'); await field('Who’s in it').fill('na'); await sheet().getByText('Nan', { exact: true }).click(); await press('Add'); await gone();
  await p.getByText('“Choir” is added').waitFor(); await p.getByRole('link', { name: 'Choir' }).waitFor(); const [it] = await until(() => named('event', 'Choir'), (x) => x.length === 1); assert.ok(it?.type === 'event'); assert.equal(it.starts, instantOn(ZONE, c.today, '18:00')); assert.deepEqual([it.data.location, it.data.repeat?.every, it.data.alerts, it.data.people], ['The hall', 'week', [60], [c.ids.nan]]);
  await p.getByRole('button', { name: 'Undo', exact: true }).last().click(); await until(() => named('event', 'Choir'), (x) => !x.length); await p.getByRole('link', { name: 'Choir' }).waitFor({ state: 'detached' });
});
test('what isn’t saved is asked about before it’s lost', { timeout: 30_000 }, async () => {
  await open(p, 'add', { kind: 'todo' }); await field('What is there to do?').fill('Oil the gate'); await p.keyboard.press('Escape'); await sheet().getByText('You haven’t added this yet.').waitFor(); await press('Keep going'); assert.equal(await field('What is there to do?').inputValue(), 'Oil the gate');
  await p.keyboard.press('Escape'); await press('Throw it away'); await gone(); assert.equal((await named('task', 'Oil the gate')).length, 0); await p.getByRole('button', { name: 'Open it' }).click(); await sheet().waitFor(); await p.keyboard.press('Escape'); await gone();
  // (a browser lets a page refuse one Escape, not two in a row: the second mustn't leave a sheet that's shut but thinks it's open)
  await p.getByRole('button', { name: 'Open it' }).click(); await field('What is there to do?').fill('Oil the gate'); for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector('dialog')!.close()); if (!i) await sheet().getByText('You haven’t added this yet.').waitFor(); } await gone(); await p.getByRole('button', { name: 'Open it' }).click(); await field('What is there to do?').waitFor(); await p.keyboard.press('Escape'); await gone();
});
test('what’s said while a sheet’s open is said in it, over nothing, and what was said before waits', { timeout: 30_000 }, async () => {
  await open(p, 'day'); await p.evaluate(() => say('Before', () => {})); await p.getByText('Before', { exact: true }).waitFor(); await open(p, 'add', { kind: 'event' }); await p.evaluate(() => { say('Kept', () => { document.title = 'undone'; }); }); await sheet().getByText('Kept', { exact: true }).waitFor(); assert.equal(await p.locator('.i-toast').count(), 1); assert.deepEqual(await look(p, 'said-in-sheet', out), []); await p.setViewportSize({ width: 1280, height: 800 }); await sheet().getByRole('button', { name: 'Undo', exact: true }).click(); assert.equal(await p.title(), 'undone');
  await p.evaluate(() => say('After')); await p.keyboard.press('Escape'); await gone(); await p.getByText('After', { exact: true }).waitFor(); assert.equal(await p.locator('.i-toast').count(), 1);
});
test('one of each other kind', { timeout: 90_000 }, async () => {
  await open(p, 'add', { kind: 'todo', space: c.ids.home }); await field('What is there to do?').fill('Sweep the yard'); await field('Day, if it has one').fill(addDays(c.today, 3)); await p.keyboard.press('Tab'); await press('Add'); await gone();
  await open(p, 'add', { kind: 'bill' }); await field('Who’s it to?').fill('Window cleaner'); await field('How much (GBP)').fill('twelve'); await field('Due').fill(addDays(c.today, 4)); await press('Add'); assert.equal(await sheet().locator('[aria-invalid=true]').count(), 1); await field('How much (GBP)').fill('12.50'); await press('Add'); await gone();
  await open(p, 'add', { kind: 'person' }); await field('Name').fill('Uma Lind'); await field('Email').fill('uma@lind.example'); await press('More'); await field('Birthday month').selectOption('2'); await field('Day').fill('29'); await press('Add'); await gone();
  await open(p, 'add', { kind: 'place' }); await field('Find it').fill('Dork'); await sheet().getByText('Dorking').click(); assert.equal(await field('What do you call it?').inputValue(), 'Dorking'); await press('Add'); await gone();
  await open(p, 'add', { kind: 'trip', space: c.ids.home }); await field('Where to?').fill('Weekend in Bath'); await field('First day').fill('2027-03-05'); await field('Last day').fill('2027-03-07'); await press('Add'); await gone();
  await open(p, 'add', { kind: 'list' }); await field('What’s it called?').fill('Pantry'); await field('What’s on it').fill('Rice\n\n<b>Oats</b>\n'); await press('Add'); await gone();
  const [task] = await until(() => named('task', 'Sweep the yard'), (x) => x.length === 1), [bill] = await until(() => named('money', 'Window cleaner'), (x) => x.length === 1), [uma] = await until(() => named('person', 'Uma Lind'), (x) => x.length === 1), [spot] = await until(() => named('place', 'Dorking'), (x) => x.length === 1), [trip] = await until(() => named('trip', 'Weekend in Bath'), (x) => x.length === 1), [list] = await until(() => named('document', 'Pantry'), (x) => x.length === 1);
  assert.deepEqual([task!.space, (task!.data as { due?: string }).due], [c.ids.home, addDays(c.today, 3)]); assert.equal((bill!.data as { amount: number }).amount, -1250); assert.equal((uma!.data as { birthday?: string }).birthday, '--02-29'); assert.equal((spot!.data as { lat: number }).lat, 51.23); assert.deepEqual([trip!.allDay, trip!.allDayUntil], ['2027-03-05', '2027-03-07']); assert.deepEqual((list as Item & { type: 'document' }).data.checks?.map((x) => x.text), ['Rice', '<b>Oats</b>']);
});
test('people in a space are asked to vote on a time', { timeout: 30_000 }, async () => {
  await open(p, 'add', { kind: 'event' }); await field('What is it?').fill('Supper club'); assert.equal(await sheet().getByRole('radio', { name: 'Vote on it' }).count(), 0, 'there’s nobody to ask'); await field('Who can see it').selectOption(c.ids.club); await sheet().getByRole('radio', { name: 'Vote on it' }).click();
  await field('Day 1').fill(SATURDAY); await field('Time 1').fill('18:00'); await field('Day 2').fill(SATURDAY); await field('Time 2').fill('20:00'); await press('Add'); await gone();
  const [it] = await until(() => named('event', 'Supper club'), (x) => x.length === 1); assert.ok(it?.type === 'event'); assert.deepEqual(it.data.poll?.options.map((o) => o.starts), [instantOn(ZONE, SATURDAY, '18:00'), instantOn(ZONE, SATURDAY, '20:00')]);
});
test('a note is sealed unless its writer says otherwise, and InFlite never sees its words', { timeout: 30_000 }, async () => {
  const sent: string[] = [], hear = (r: import('playwright').Request) => { if (r.url().includes('/v2/')) sent.push(r.postData() ?? ''); }; p.on('request', hear);
  await open(p, 'add', { kind: 'note' }); await sheet().getByRole('switch', { name: 'Sealed' }).waitFor(); assert.ok(await sheet().getByRole('switch', { name: 'Sealed' }).isChecked()); await field('Title').fill('Hidden thing'); await field('What do you want to keep?').fill('Behind the clock'); await press('Add'); await gone();
  const it = (await until(async () => (await all('document')).filter((i) => i.sealed && i.id !== c.ids.sealed), (x) => x.length === 1))[0]!; p.off('request', hear); assert.ok(!sent.some((x) => /Hidden thing|clock/.test(x))); assert.equal(it.title, 'Sealed note'); assert.deepEqual(await p.evaluate(async (id) => { const n = await hands.session.openSealed((await hands.data.call('items.get', { params: { id } })).item); return [n.title, n.body.replace(/<[^>]+>/g, '')]; }, it.id), ['Hidden thing', 'Behind the clock']);
});
test('only one of a repeat is changed, or every one', { timeout: 60_000 }, async () => {
  const yoga = (await named('event', 'Yoga'))[0]!, on = c.today; // (made a week ago today, at 18:00)
  await open(p, 'item', { id: yoga.id, on }); await p.getByRole('button', { name: 'Change', exact: true }).click(); assert.ok(await sheet().getByRole('radio', { name: 'Only today', exact: false }).isChecked()); await field('What is it?').fill('Yoga outside'); await field('Starts').fill('17:00'); await press('Save'); await gone();
  const [one] = await until(() => named('event', 'Yoga outside'), (x) => x.length === 1); assert.equal(one!.starts, instantOn(ZONE, on, '17:00')); assert.ok((one as Item & { type: 'event' }).data.repeat === undefined); await until(() => get(yoga.id), (x) => x.type === 'event' && !!x.data.except?.includes(instantOn(ZONE, on, '18:00')));
  await p.getByRole('button', { name: 'Undo', exact: true }).last().click(); await until(() => named('event', 'Yoga outside'), (x) => !x.length); await until(() => get(yoga.id), (x) => x.type === 'event' && !x.data.except?.length);
  await open(p, 'item', { id: yoga.id, on }); await p.getByRole('button', { name: 'Change', exact: true }).click(); await sheet().getByRole('radio', { name: 'Every one' }).click(); await field('What is it?').fill('Yoga, slowly'); await press('Save'); await gone(); await until(() => get(yoga.id), (x) => x.title === 'Yoga, slowly' && x.type === 'event' && !!x.data.repeat);
});
test('a line’s own button does it, says so, and can be undone; the cursor isn’t lost', { timeout: 40_000 }, async () => {
  await open(p, 'day'); await p.getByRole('button', { name: 'Done: Renew the passport', exact: true }).focus(); await p.keyboard.press('Enter'); await p.getByText('“Renew the passport” is done').waitFor(); await until(() => get(c.ids.passport), (x) => x.type === 'task' && !!x.data.done);
  await p.getByRole('button', { name: 'Done: Renew the passport', exact: true }).waitFor({ state: 'detached' }); await p.waitForFunction(() => document.activeElement!.id === 'main'); await p.getByRole('button', { name: 'Undo', exact: true }).last().click(); await until(() => get(c.ids.passport), (x) => x.type === 'task' && !x.data.done);
  assert.equal(await p.evaluate((id) => act({ kind: 'done', label: 'Done', route: 'items.vote', params: { id }, body: { option: 'none', yes: true } } as never, 'Nothing'), c.ids.vote), false, 'and what’s refused says why'); await p.locator('.i-toast').last().waitFor();
});
test('why something moved, and moving it back', { timeout: 40_000 }, async () => {
  await open(p, 'item', { id: c.ids.longRide }); await p.getByText('Sunday is windy all day. Ask did this once you approved it', { exact: false }).waitFor(); await p.getByText(/^Ask, approved by Maya Okafor/).waitFor(); await p.locator('#pane .i-changed').getByRole('button', { name: 'Undo', exact: true }).click(); await until(() => get(c.ids.longRide), (x) => x.type === 'activity' && x.starts === instantOn(ZONE, addDays(SATURDAY, 1), '09:00')); await p.getByText('Put back').waitFor();
});
test('someone who can only look has no controls, and is told why', { timeout: 30_000 }, async () => {
  const a = c.ada.device.page; await open(a, 'item', { id: c.ids.vote }); await a.getByRole('heading', { name: 'Sunday ride' }).waitFor(); assert.equal(await a.locator('#pane').getByRole('button', { name: /Change|Who can|Undo/ }).count(), 0); await a.locator('#pane').getByText(/only look|can look/i).first().waitFor(); await open(a, 'item', { id: c.ids.dinner }); await a.getByText('This item isn’t here').waitFor(); assert.deepEqual(await look(a, 'gone', out), []);
  await open(a, 'add', { kind: 'event' }); assert.equal(await a.getByRole('dialog').getByLabel('Who can see it').count(), 0, 'she has nowhere to share it'); await a.keyboard.press('Escape');
});
test('sharing says who’ll see it', { timeout: 30_000 }, async () => {
  await open(p, 'item', { id: c.ids.table }); await p.getByRole('button', { name: 'Who can see it' }).click(); await field('Kept in').selectOption(c.ids.home); await sheet().getByText('You and Tom can see it.').waitFor(); await press('Share it'); await gone(); await until(() => get(c.ids.table), (x) => x.space === c.ids.home); assert.equal((await c.tom.ok('items.get', `/v2/items/${c.ids.table}`)).item.title, 'Book a table for two');
});
test('what someone else added stays where it is, and a copy goes instead', { timeout: 30_000 }, async () => {
  const bins = await c.tom.make({ type: 'task', title: 'Green bins', space: c.ids.home, data: { due: c.today } }); await open(p, 'item', { id: bins.id }); await p.getByRole('button', { name: 'Who can see it' }).click(); await field('Kept in').selectOption('me'); await sheet().getByText('Tom added this, so only they can take it out of Home. You can make a copy that’s only yours instead.').waitFor();
  assert.equal(await sheet().getByRole('button', { name: 'Keep it to yourself' }).count(), 0); assert.deepEqual(await look(p, 'stays', out), []); await press('Make a copy'); await gone(); const both = await until(() => named('task', 'Green bins'), (x) => x.length === 2); assert.deepEqual(both.map((x) => [x.space, x.owner]).sort(), [['me', c.maya.account], [c.ids.home, c.tom.account]].sort()); await p.getByRole('button', { name: 'Undo', exact: true }).last().click(); await until(() => named('task', 'Green bins'), (x) => x.length === 1);
});
test('choosing people, a place and a file, and putting one in the Library', { timeout: 60_000 }, async () => {
  await open(p, 'pick'); await p.getByLabel('Who’s in it').fill('tom'); await p.keyboard.press('Enter'); await p.getByRole('button', { name: 'Take out Tom Reyes' }).waitFor(); await p.getByLabel('Find it', { exact: true }).fill('Lis'); await p.getByText('Lisbon', { exact: true }).click(); await p.getByText('Chosen: Lisbon').waitFor(); await p.getByRole('checkbox', { name: 'Passports' }).check();
  await p.getByRole('button', { name: 'Choose a file' }).click(); await sheet().getByText('Boiler warranty').waitFor(); await sheet().locator('input[type=file]').setInputFiles({ name: 'Fence quote.txt', mimeType: 'text/plain', buffer: Buffer.from('Six panels') }); await gone(); await p.getByText('Fence quote.txt').waitFor(); await until(() => all('document'), (x) => x.some((i) => i.title.startsWith('Fence quote')));
});
test('with no connection, adding still works, and it’s sent once', { timeout: 60_000 }, async () => {
  await open(p, 'day'); await c.maya.device.context.setOffline(true); await p.waitForFunction(() => !hands.data.online.value); await open(p, 'add', { kind: 'todo' }); await field('What is there to do?').fill('Feed the cat'); await press('Add'); await gone(); await p.getByText('“Feed the cat” is added').waitFor();
  await open(p, 'add', { kind: 'place' }); await sheet().getByText('Finding a place needs a connection.').waitFor(); await c.maya.device.context.setOffline(false); await p.waitForFunction(() => hands.data.waiting.value === 0 && hands.data.online.value); await until(() => named('task', 'Feed the cat'), (x) => x.length === 1);
});
for (const [name, view, props] of [['day', 'day'], ['library', 'library'], ['item', 'item', () => ({ id: c.ids.dental })], ['add', 'add'], ['add-event', 'add', () => ({ kind: 'event' })], ['add-note', 'add', () => ({ kind: 'note' })], ['add-bill', 'add', () => ({ kind: 'bill' })], ['add-person', 'add', () => ({ kind: 'person' })], ['pick', 'pick'], ['states', 'states']] as [string, View, (() => object)?][])
  test(`${name} is right to look at, touch and hear, at every size and in both themes`, { timeout: 60_000 }, async () => { await open(p, view, props?.()); const more = p.getByRole('dialog').getByRole('button', { name: 'More', exact: true }); if (await more.count()) await more.click(); assert.deepEqual(await look(p, name, out), []); });

test('a screen that’s turned while it’s being drawn doesn’t leave its list out of reach', { timeout: 30_000 }, async () => {
  await p.setViewportSize({ width: 1280, height: 800 }); await p.evaluate(() => {
    // (narrow when it's first asked, and wide by the time anything listens for a change)
    const real = globalThis.matchMedia; let asked = 0; globalThis.matchMedia = (q) => { const m = real(q); return /max-width/.test(q) && !asked++ ? new Proxy(m, { get: (of, k) => k === 'matches' ? true : Reflect.get(of, k) }) : m; };
    gallery('talk/screen-group'); setTimeout(() => { globalThis.matchMedia = real; }, 1000);
  }); await p.locator('.i-list:not([inert]) h1').waitFor(); await p.waitForTimeout(1000);
});
// (whoever fills one of these files needs no test of their own to have it photographed. ground.tsx has one: look-parts.test.ts)
const files = readdirSync(resolve(import.meta.dirname, '../../packages/ui/gallery')).filter((f) => /^(?!index|show|ground)\w+\.tsx$/.test(f)).map((f) => f.slice(0, -4)), only = process.env.PART;
test('every file of parts is in the gallery', async () => { const all = await p.evaluate(() => gallery.views); assert.deepEqual(all.filter((x) => !['ground', ...files].includes(x.split('/')[0]!)), []); assert.ok(all.some((x) => x.startsWith('view/')) && all.some((x) => x.startsWith('status/'))); });
for (const file of files) test(`every view of ${file} is right to look at, touch and hear, at every size, in both themes and in words twice the size`, { timeout: 480_000 }, async () => {
  const wrong: string[] = []; for (const at of (await p.evaluate(() => gallery.views)).filter((x) => only ? x === only && x.startsWith(`${file}/`) : x.startsWith(`${file}/`))) { await p.evaluate((x) => gallery(x), at); wrong.push(...(await look(p, at.replace('/', '-'), out, { big: true })).map((x) => `${at} ${x}`)); }
  assert.deepEqual(wrong, []);
});
test('nothing went wrong on anybody’s page', () => { assert.deepEqual([...c.maya.device.errors, ...c.ada.device.errors], []); });
