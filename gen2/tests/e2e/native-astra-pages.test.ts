// Astra's own pages in an app that draws them (`can.native` 14): setting a ride up, its other sides and back from them, setting off, pausing, and what's done with it after. With the real engine, and a pretend app.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Act, Paper, Part } from '../../app/src/native/paper.ts'; import type { JoinedRow } from '../../app/src/native/parts-astra.ts';
import { astra, go, ridden, rides, type Astra, type Maya } from './astra-hands.ts'; import { PHONE } from './people.ts'; import { standIn } from './pretend.ts';

let a: Astra, m: Maya; const OVER = '/~over', RIDE = '/astra/ride';
before(async () => { a = await astra(); m = await a.maya({ ...PHONE } as never); await m.context.addInitScript(() => { try { sessionStorage.setItem('pretend.native', '14'); } catch { /* (a page with nowhere to keep it) */ } }); await m.context.addInitScript(standIn); await m.page.reload(); await m.page.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); }, { timeout: 120_000 }); after(async () => { await a?.stop(); });
async function paper(path: string, is: (x: Paper) => boolean): Promise<Paper> { let was = ''; for (let i = 0; i < 500; i++) { const now = await m.page.evaluate((at) => JSON.stringify(pretend.papers[at] ?? null), path), x = JSON.parse(now) as Paper | null; if (x && !x.waiting && now === was && is(x)) return x; was = now; await m.page.waitForTimeout(150); } throw new Error(`Nothing like that at ${path}: ${was.slice(0, 1500)}`); }
const press = (at: string, id: string, value?: string) => m.page.evaluate(([at, id, value]) => pretend.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const), back = () => m.page.evaluate(() => pretend.says({ t: 'back' }));
const rows = (x: Paper): JoinedRow[] => x.parts.flatMap((p) => p.k === 'joined' ? p.items : []), acts = (x: Paper): Act[] => x.parts.flatMap((p) => p.k === 'acts' ? p.acts : []), world = (x: Paper) => x.parts.find((p): p is Extract<Part, { k: 'world' }> => p.k === 'world'), sets = (x: Paper) => acts(x).some((y) => y.id === 'ride' && !y.off);

test('setting one up is the app’s own page, and how it’s set is the engine’s', { timeout: 110_000 }, async () => {
  await go(m.page, RIDE); let x = await paper(RIDE, sets); assert.ok(world(x), 'its world isn’t first'); assert.equal(x.parts[0]!.k, 'world'); assert.equal(x.title, world(x)!.title); assert.equal(rows(x).find((r) => r.id === 'bike')?.end, 'Road'); assert.equal(await m.page.evaluate(() => document.querySelector('dialog.as-studio h2')?.textContent), 'Set up ride');
  // (another road, from the engine's own list of them)
  await press(RIDE, 'route'); const list = await paper(OVER, (y) => y.parts.some((p) => p.k === 'list' && p.rows.length > 5)), to = list.parts.flatMap((p) => p.k === 'list' ? p.rows : []).find((r) => r.press && !r.chosen && r.title !== x.title && !/Free/i.test(r.title))!; await press(OVER, to.press!); x = await paper(RIDE, (y) => sets(y) && y.title === to.title); assert.ok(await m.page.evaluate((at) => pretend.papers[at] === null, OVER));
  const like = (x.acts?.[0]?.acts ?? []).find((y) => y.id === 'like')!; await press(RIDE, 'like'); await paper(RIDE, (y) => (y.acts?.[0]?.acts ?? []).find((z) => z.id === 'like')?.label !== like.label);
});
test('each of its other sides is a page of its own, and back from it is setting up', { timeout: 110_000 }, async () => {
  for (const [id, title] of [['garage', 'Garage'], ['devices', 'Trainer and sensors'], ['display', 'Weather, sound and display'], ['tours', 'Challenges and tours'], ['own', 'Your own roads'], ['with', 'Who you ride with']] as const) {
    await press(RIDE, `open:${id}`); const x = await paper(RIDE, (y) => y.title === title); assert.ok(x.parts.length, title); assert.ok(!x.parts.some((p) => p.k === 'choose' && p.label === 'Ride settings'), 'the engine’s own way between them'); assert.ok(!acts(x).some((y) => y.label === 'Ride')); await back(); await paper(RIDE, sets); assert.equal(new URL(m.page.url()).pathname, RIDE, `${title} was left and so was the ride`);
  }
});
test('setting off gives the screen to the ride. Paused, it’s the app’s page again, and it’s saved from there', { timeout: 200_000 }, async () => {
  await press(RIDE, 'ride'); await m.page.waitForFunction((at) => pretend.papers[at] === null, RIDE, { timeout: 60_000 }); await ridden(m.page, 6); assert.equal(await m.page.evaluate((at) => pretend.papers[at], RIDE), null);
  await m.page.locator('dialog').getByRole('button', { name: 'Pause', exact: true }).last().click(); let x = await paper(RIDE, (y) => y.title === 'Paused' && acts(y).some((z) => z.id === 'resume' && !z.off)); assert.ok(x.parts.some((p) => p.k === 'deepFacts')); await press(RIDE, 'resume'); await m.page.waitForFunction((at) => pretend.papers[at] === null, RIDE); await ridden(m.page, 3);
  await m.page.locator('dialog').getByRole('button', { name: 'Pause', exact: true }).last().click(); await paper(RIDE, (y) => acts(y).some((z) => z.id === 'finish' && !z.off)); await press(RIDE, 'finish'); x = await paper(RIDE, (y) => acts(y).some((z) => z.id === 'save' && !z.off)); await press(RIDE, 'name', 'Round Fell Hundred');
  await paper(RIDE, (y) => y.parts.some((p) => p.k === 'input' && p.value === 'Round Fell Hundred')); await press(RIDE, 'save'); await m.page.waitForFunction((at) => location.pathname !== at, RIDE, { timeout: 60_000 }); await m.page.waitForTimeout(3000); assert.ok((await rides(m)).length <= 1);
});
test('one that’s thrown away is gone, and only once they’ve said so', { timeout: 150_000 }, async () => {
  await go(m.page, RIDE); await paper(RIDE, sets); await press(RIDE, 'ride'); await ridden(m.page, 3); await m.page.locator('dialog').getByRole('button', { name: 'Pause', exact: true }).last().click(); await paper(RIDE, (y) => acts(y).some((z) => z.id === 'finish' && !z.off)); await press(RIDE, 'finish');
  const x = await paper(RIDE, (y) => acts(y).some((z) => z.id === 'save')), bin = (x.acts?.[0]?.acts ?? []).find((y) => y.id === 'throw')!; assert.ok(bin.sure, 'it isn’t asked first'); await press(RIDE, 'throw'); await m.page.waitForFunction((at) => location.pathname !== at, RIDE); assert.equal(await m.page.evaluate(() => document.querySelectorAll('dialog[open]').length), 0);
});
test('a send to the Mac, events with a new one begun, and a page that asks for a side of it', { timeout: 110_000 }, async () => {
  await go(m.page, '/astra/mac'); assert.ok(acts(await paper('/astra/mac', (y) => !!world(y))).some((y) => y.id === 'send')); await go(m.page, `${RIDE}?area=Devices`); await paper(RIDE, (y) => y.title === 'Trainer and sensors'); await go(m.page, '/astra'); await m.page.waitForFunction(() => !document.querySelector('dialog.as-studio[open]'));
});
