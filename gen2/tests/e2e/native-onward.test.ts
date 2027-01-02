// What used to be left to the web’s own page (`?whole=1`) in an app that has every page of its own: each is done on the app’s page, or in a sheet over it, and an address with something after it
// that means nothing here is the same page. The app’s never told that there’s no page. Nobody in it is real.
import { after, before, beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import type { NewItem } from '@inflite/contract'; import type { Browser, Page } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts';
import { isPaper } from '../../app/test/native-good.ts'; import { launch } from '../../tools/browser.mjs'; import { addDays } from '../../app/src/parts/words.ts'; import { Pretend } from './mail-pretend.ts'; import { PHONE } from './people.ts'; import { standIn } from './pretend.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

const OVER = '/~over'; let s: Stack, b: Browser, c: Scene, p: Page; const mail = new Pretend();
before(async () => {
  s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page;
  mail.add('thr_fair', 'news@seedlings.example', 'Spring fair'); mail.add('thr_seeds', 'news@seedlings.example', 'Seeds to swap'); mail.addresses.addresses.push({ ...mail.addresses.addresses[0]!, address: 'maya@other.example', main: false, kind: 'connected', state: 'on', mirror: 'off' } as never); await mail.on(c.maya.device.context);
  await c.maya.device.context.addInitScript(() => { sessionStorage.setItem('pretend.native', '13'); }); await c.maya.device.context.addInitScript(standIn);
  // (from the very first thing it's told, before anything here could be listening)
  await c.maya.device.context.addInitScript(() => { const app = webkit.messageHandlers.inflite, was = app.postMessage; Object.assign(globalThis, { cold: [] }); app.postMessage = (m) => { if (m.do === 'native.none') (globalThis as unknown as { cold: unknown[] }).cold.push((m as { path?: string }).path); return was(m); }; });
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
let visits = 0; beforeEach(async () => { await c.maya.device.context.setExtraHTTPHeaders({ 'cf-connecting-ip': `203.0.113.${++visits}` }); });

const go = async (to: string) => { await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.evaluate(() => { const app = webkit.messageHandlers.inflite, was = app.postMessage; Object.assign(globalThis, { bare: [] }); app.postMessage = (m) => { if (m.do === 'native.none') (globalThis as unknown as { bare: unknown[] }).bare.push((m as { path?: string }).path); return was(m); }; }); };
const bare = () => p.evaluate(() => (globalThis as unknown as { bare: string[] }).bare.filter((x) => x !== '/~over' && x !== '/signin'));
async function paper(path: string, is: (x: Paper) => boolean = () => true): Promise<Paper> { let was = ''; for (let i = 0; i < 90; i++) { const now = await p.evaluate((at) => JSON.stringify(pretend.papers[at] ?? null), path), x = JSON.parse(now) as Paper | null; if (x && !x.waiting && now === was && is(x)) { isPaper(x, true); return x; } was = now; await p.waitForTimeout(150); } throw new Error(`Nothing like that at ${path}: ${was.slice(0, 1800)}`); }
const press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => pretend.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const), says = (x: Paper, t: string) => JSON.stringify(x).includes(t);
const shut = async () => { await press(OVER, 'close'); await p.waitForFunction(() => pretend.papers['/~over'] === null && !document.querySelector('dialog[open]')); };
/** The address of anything at all on it that’s the web’s own page. */
const wholes = (x: Paper) => JSON.stringify(x).match(/[^"]*whole=1[^"]*/g) ?? [];

test('something after an address that means nothing here is the same page', { timeout: 110_000 }, async () => {
  for (const at of ['/', '/people', '/mail', '/money', '/weather', '/month', `/trip/${c.ids.lisbon}`, `/people/${c.ids.tomPerson}`, '/settings', '/bin', '/search', `/item/${c.ids.dinner}`]) { await go(at); const plain = await paper(at); assert.deepEqual(wholes(plain), [], at); await go(`${at}?utm_source=letter&whole=1`); const x = await paper(at); assert.equal(x.look, plain.look, at); if (at !== '/') assert.equal(x.title, plain.title, at); /* (today’s is how the day stands, which is known a moment later) */ assert.deepEqual(x.acts?.map((a) => a.id), plain.acts?.map((a) => a.id), at); if (['/settings', '/bin', '/search', `/item/${c.ids.dinner}`].includes(at)) assert.deepEqual(x.parts.map((q) => [q.k, q.id]), plain.parts.map((q) => [q.k, q.id]), `${at}: it’s made, and not read off the web’s`); assert.deepEqual(await bare(), [], at); }
});
test('what couldn’t be sent is settled in a sheet, over whatever page they’re at', { timeout: 40_000 }, async () => {
  const it = await c.maya.make({ type: 'task', title: 'Milk', data: {} } as NewItem); await c.maya.ok('items.remove', `/v2/items/${it.id}?version=${it.version}`, { method: 'DELETE' }); await go('/mail'); await paper('/mail'); await p.evaluate((from) => { hands.data.items.change(from.id, { title: 'Oat milk' } as never, from as never); }, it);
  const x = await paper('/mail', (y) => says(y, 'Look at it')); assert.ok(says(x, '/mail?settle=1')); await p.evaluate(() => pretend.says({ t: 'go', url: '/mail?settle=1' })); await paper(OVER, (y) => says(y, 'ilk')); await p.waitForFunction(() => !location.search); await shut(); assert.deepEqual(await bare(), []);
});
test('mail is looked through on the app’s page, and another mailbox is kept in step or not from there', { timeout: 60_000 }, async () => {
  await go('/mail'); let x = await paper('/mail', (y) => says(y, 'Spring fair')); assert.ok(says(x, 'Keep maya@other.example in step')); await press('/mail', 'search'); x = await paper('/mail', (y) => y.title === 'Search mail'); assert.equal(x.focus, 'find'); await press('/mail', 'find', 'seeds');
  x = await paper('/mail', (y) => says(y, 'letter:thr_seeds')); assert.ok(!says(x, 'letter:thr_fair')); await press('/mail', 'find', 'zebra'); await paper('/mail', (y) => says(y, 'Nothing says “zebra”.')); await press('/mail', 'search:shut'); await paper('/mail', (y) => y.title !== 'Search mail' && says(y, 'Spring fair'));
  await press('/mail', 'step:yes'); await paper('/mail', (y) => !says(y, 'in step with')); assert.ok(mail.told(/addresses/).length); await go('/mail?q=fair'); await paper('/mail', (y) => y.title === 'Search mail' && says(y, 'letter:thr_fair')); assert.deepEqual(await bare(), []);
});
test('payments that come round are in a sheet, each with what can be done about it', { timeout: 60_000 }, async () => {
  const club = { payee: 'FILM CLUB', amount: -899, currency: 'GBP', repeat: { every: 'week', interval: 4 }, next: addDays(c.today, 27), payments: [] }; await c.maya.device.context.route('**/v2/money/regular', (r) => r.fulfill({ json: { found: [club] } }));
  await go('/money'); await paper('/money', (y) => says(y, '1 payment comes round')); await press('/money', 'round'); const x = await paper(OVER, (y) => says(y, 'Film club')); assert.ok(says(x, 'Add as a subscription')); await shut(); assert.deepEqual(await bare(), []);
});
test('where a trip goes is in a sheet, each place with a way to it', { timeout: 60_000 }, async () => {
  await c.maya.make({ type: 'place', title: 'The tile museum', links: [c.ids.lisbon], data: { lat: 38.72, lon: -9.11, saved: true } } as NewItem); const at = `/trip/${c.ids.lisbon}`; await go(at); await paper(at, (y) => says(y, 'On the map')); await press(at, 'map'); const x = await paper(OVER, (y) => says(y, 'The tile museum')); assert.match(x.title, /Lisbon trip/); await shut(); assert.deepEqual(await bare(), []);
});
test('an official warning is all there in a sheet, whether or not it has a name of its own', { timeout: 60_000 }, async () => {
  const from = new Date(Date.now() - 36e5).toISOString(), until = new Date(Date.now() + 36e6).toISOString(), one = { title: 'Yellow wind warning', level: 'yellow', from, until, text: 'Gusts of 55 mph on high ground.', advice: 'Tie things down.' };
  await c.maya.device.context.route((u) => u.pathname === '/v2/weather', async (r) => { const a = await r.fetch(), x = await a.json() as object; await r.fulfill({ response: a, json: { ...x, covered: true, checked: true, warnings: [one, { ...one, id: 'wrn_rain', title: 'Amber rain warning', level: 'amber', text: 'Roads may flood.' }] } }); });
  await go('/weather'); const x = await paper('/weather', (y) => says(y, 'Yellow wind warning')); assert.deepEqual(wholes(x), []); const id = x.parts.flatMap((q) => q.k === 'acts' ? q.acts : 'acts' in q ? q.acts ?? [] : []).concat(x.acts ?? []).find((a) => a.label.startsWith('Yellow wind'))?.id ?? JSON.stringify(x).match(/warn(?:ing|ed):0/)![0]; await press('/weather', id); await paper(OVER, (y) => says(y, 'Gusts of 55 mph')); await shut(); assert.deepEqual(await bare(), []);
  // (and by its address, as a notice opens it)
  await p.evaluate(() => pretend.says({ t: 'go', url: '/weather?warning=wrn_rain' })); await paper(OVER, (y) => says(y, 'Roads may flood')); await shut(); await paper('/weather', (y) => says(y, 'Amber rain warning')); assert.deepEqual(await bare(), []);
  // (and where InFlite wasn’t open: the sheet’s there before anything that reads it is)
  for (const at of ['/weather?warning=wrn_rain', '/mail?settle=1']) { await p.goto('about:blank'); await p.goto(at); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); if (at.startsWith('/weather')) await paper(OVER, (y) => says(y, 'Roads may flood')); await paper(at.split('?')[0]!); assert.deepEqual(await p.evaluate(() => (globalThis as unknown as { cold: string[] }).cold.filter((x) => x !== '/~over' && x !== '/signin')), [], at); }
  await c.maya.device.context.unroute((u) => u.pathname === '/v2/weather').catch(() => {});
});
test('the rain map offers only what the app can draw', { timeout: 60_000 }, async () => { await go('/weather/map?whole=1'); const x = await paper('/weather/map', (y) => y.parts.some((q) => q.k === 'rain')); assert.ok(!x.acts!.some((a) => a.id === 'layers')); assert.deepEqual(await bare(), []); });
test('sealed notes that this device can’t open yet are opened from a sheet', { timeout: 60_000 }, async () => {
  const at = '/library'; await go(at); await p.evaluate(async () => { await hands.data.kept.set('device', undefined); }); await go(`${at}?kind=note`); await paper(at, (y) => says(y, 'Open your sealed notes here')); await press(at, 'sealed'); await paper(OVER, (y) => y.parts.length > 0 && /notes|key/i.test(JSON.stringify(y))); await p.waitForFunction(() => pretend.papers['/library'] && !document.querySelector('dialog[open]') || /Open them/.test(JSON.stringify(pretend.papers['/~over'] ?? ''))); /* (the phone’s own question, whether it’s them, needs the page itself under it: run.tsx. It’s covered again once that’s been answered) */ await paper(at); assert.ok((await bare()).length <= 1);
});
