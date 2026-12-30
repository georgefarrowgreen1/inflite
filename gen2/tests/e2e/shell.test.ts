// What's under every screen, in a real browser against the six real Workers: getting in and back in, the account key, changes made
// with and without a connection, two tabs, signing out, moving about, and opening with no connection at all.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { PHONE, device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';
import type {} from './hands.ts';

let s: Stack, b: Browser, maya: Device, account = '';
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
const titles = (p: Page) => p.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'task' } })).items.map((i) => i.title).sort());
/** What this page's own screens would show for an item, once it's that. */
async function shown(p: Page, id: string, title: string) {
  const seen = (id: string) => hands.data.call('items.get', { params: { id } }).then((x) => x.item.title, () => null); let now: string | null = null;
  for (let i = 0; i < 100; i++) { now = await p.evaluate(seen, id); if (now === title) return; await p.waitForTimeout(50); } assert.equal(now, title);
}
const ready = (p: Page) => p.evaluate(async () => { await navigator.serviceWorker.ready; });
const settled = (p: Page) => p.waitForFunction(() => hands.data.waiting.value === 0);

test('someone who isn’t in is asked in, and nothing else is shown', { timeout: 60_000 }, async () => {
  maya = await device(b, s); assert.equal(await maya.page.evaluate(() => hands.data.state.value), 'out'); assert.equal(await maya.page.locator('nav').count(), 0); assert.deepEqual(maya.errors, []);
});
test('joining by a link makes a passkey, opens the account key, and says nothing the server shouldn’t know', { timeout: 60_000 }, async () => {
  const sent: string[] = []; maya.page.on('request', (r) => { if (r.url().includes('/v2/')) sent.push(r.postData() ?? ''); });
  const link = await s.invite({ role: 'member' }); ({ account } = await join(maya, link, 'Maya')); await maya.page.getByRole('link', { name: 'Library' }).first().waitFor();
  assert.ok(sent.some((x) => x.includes('attestationObject'))); assert.ok(!sent.some((x) => /"prf"/.test(x)), 'what opens the key never leaves');
  await maya.page.reload(); await maya.page.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); assert.equal(await maya.page.evaluate(() => hands.session.lookForKey()), 'open', 'still open after a reload, with nothing asked');
  await assert.rejects(maya.page.evaluate((i) => hands.data.call('invite.look', { params: { code: i } }), link.split('#')[1]!), /has been used/);
});
test('a change is on the server and in another tab at once, and can be undone', { timeout: 60_000 }, async () => {
  const other = await maya.tab(), id = await maya.page.evaluate(async () => { const c = hands.data.items.make({ type: 'task', title: 'Post the parcel', data: {} }); await c.saved; return c.id; });
  await shown(other, id, 'Post the parcel'); const change = await other.evaluate(async (id) => { const c = hands.data.items.change(id, { title: 'Post both parcels' }); await c.saved; return c.id; }, id); assert.equal(change, id); await shown(maya.page, id, 'Post both parcels');
  await maya.page.evaluate(async (id) => { const c = hands.data.items.remove(id); await c.saved; await hands.data.items.undo(c); }, id); await shown(other, id, 'Post both parcels'); await other.close();
});
test('with no connection it opens, changes are kept through a reload, and each is sent once', { timeout: 90_000 }, async () => {
  await ready(maya.page); await maya.page.reload(); await maya.page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await maya.context.setOffline(true); await maya.page.waitForFunction(() => !hands.data.online.value); await maya.page.getByText('You’re offline.').waitFor();
  // (the page goes in the same moment as the second change is made: nothing is waited for)
  const cdp = await maya.context.newCDPSession(maya.page); if (process.env.SLOWER) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOWER) });
  const id = await maya.page.evaluate(() => { const c = hands.data.items.make({ type: 'task', title: 'Water the tomatoes', data: {} }); hands.data.items.change(c.id, { title: 'Water the tomatoes and beans' }); location.href = '/library'; return c.id; });
  await maya.page.waitForURL('**/library'); await maya.page.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await maya.page.getByRole('heading', { name: 'Library' }).waitFor();
  assert.ok(await maya.page.evaluate(() => hands.data.waiting.value) > 0, 'still to be sent'); assert.ok(await maya.page.evaluate(() => hands.session.openSealed !== undefined));
  await maya.context.setOffline(false); await settled(maya.page); await shown(maya.page, id, 'Water the tomatoes and beans'); assert.deepEqual(await titles(maya.page), ['Post both parcels', 'Water the tomatoes and beans']); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await cdp.detach();
});
test('two devices that change different things both win', { timeout: 90_000 }, async () => {
  const id = await maya.page.evaluate(async () => { const c = hands.data.items.make({ type: 'task', title: 'Book the hall', data: {} }); await c.saved; return c.id; }), other = await maya.tab('/library'); await shown(other, id, 'Book the hall');
  // (the other device, as far as InFlite can tell: a change this one hasn't heard of)
  await maya.context.setOffline(true); await maya.page.waitForFunction(() => !hands.data.online.value); await maya.page.evaluate((id) => { hands.data.items.change(id, { data: { done: new Date().toISOString() } }); }, id);
  await (await s.db('core')).prepare('UPDATE items SET title = ?, version = version + 1 WHERE id = ?').bind('Book the big hall', id).run(); await maya.context.setOffline(false); await settled(maya.page);
  const { item: now } = await maya.page.evaluate((id) => hands.data.call('items.get', { params: { id } }), id); assert.equal(now.title, 'Book the big hall'); assert.ok((now.data as { done?: string }).done); assert.equal(await maya.page.evaluate(() => hands.data.problems.value.length), 0); await other.close();
});
test('what can’t be saved says what letting it go would lose, before that’s pressed', { timeout: 60_000 }, async () => {
  const p = maya.page, no = { status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 'cannot', message: 'It’s too long.' } }) }, sheet = p.getByRole('dialog'), id = await p.evaluate(async () => { const c = hands.data.items.make({ type: 'document', title: 'Packing', data: { kind: 'note', body: '<p>Socks</p>' } }); await c.saved; return c.id; });
  await p.route('**/v2/items**', (r) => /POST|PATCH/.test(r.request().method()) ? r.fulfill(no) : r.fallback());
  await p.evaluate(() => { hands.data.items.make({ type: 'document', title: 'A long letter', data: { kind: 'note', body: '<p>Dear Tom</p>' } }).saved.catch(() => {}); }); await p.locator('#main').getByRole('button', { name: 'Look', exact: true }).click(); await sheet.getByText('“A long letter” couldn’t be saved. It’s too long.').waitFor(); await sheet.getByText('If you let it go, it’s lost for good. It doesn’t go in the Bin.').waitFor(); await sheet.getByRole('button', { name: 'Let it go' }).click(); await sheet.getByText('Everything’s saved.').waitFor(); await p.keyboard.press('Escape');
  await p.evaluate((id) => { hands.data.items.change(id, { data: { body: '<p>Socks and a hat</p>' } }).saved.catch(() => {}); }, id); await p.locator('#main').getByRole('button', { name: 'Look', exact: true }).click(); await sheet.getByText('If you let it go, what you changed here is lost for good.').waitFor(); await sheet.getByRole('button', { name: 'Let it go' }).click(); await sheet.getByText('Everything’s saved.').waitFor(); await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' }); await p.unroute('**/v2/items**'); await shown(p, id, 'Packing');
});
test('a sealed note is only words to the devices that can open it', { timeout: 60_000 }, async () => {
  const id = await maya.page.evaluate(async () => { const id = hands.data.newId('document'), sealed = await hands.session.sealNote({ id, title: 'Presents', body: 'A red kite for Tom' }); await hands.data.items.make({ id, type: 'document', title: 'Sealed note', sealed: true, data: { kind: 'note', sealed } }).saved; return id; });
  const row = JSON.stringify(await (await s.db('core')).prepare('SELECT * FROM items WHERE id = ?').bind(id).first()); assert.ok(!/kite|Presents/.test(row), 'the server can’t read it');
  assert.deepEqual(await maya.page.evaluate(async (id) => { const n = await hands.session.openSealed((await hands.data.call('items.get', { params: { id } })).item); return [n.title, n.body]; }, id), ['Presents', 'A red kite for Tom']);
  // (a copy has an id of its own, and opens with it)
  assert.equal(await maya.page.evaluate(async (id) => { const { item } = await hands.data.call('items.get', { params: { id } }), to = hands.data.newId('document'), sealed = await hands.session.reseal((item.data as { sealed: string }).sealed, id, to); return (await hands.session.openSealed({ ...item, id: to, data: { kind: 'note', sealed } } as typeof item)).body; }, id), 'A red kite for Tom');
});
test('a computer signs in with a phone, and can open what’s sealed', { timeout: 90_000 }, async () => {
  const desk = await device(b, s, { prf: false }), at = await desk.page.evaluate(async () => { const q = await hands.session.askPhone(); (globalThis as unknown as { q: typeof q }).q = q; return { url: q.url }; }), u = new URL(at.url);
  const typed = await maya.page.evaluate(async ({ id, key }) => { await hands.session.lookQr(id, key); return hands.session.answerQr(id, key); }, { id: u.pathname.split('/').pop()!, key: u.hash.slice(1) });
  assert.equal(await desk.page.evaluate(async (n) => { const { q } = globalThis as unknown as { q: { type(code: string): Promise<void>; done: Promise<{ key: string }> } }; await q.type(n); return (await q.done).key; }, typed), 'open'); await desk.page.getByRole('link', { name: 'Library' }).first().waitFor();
  assert.ok((await titles(desk.page)).includes('Book the big hall')); assert.deepEqual(desk.errors, []); await desk.close();
});
test('someone who’s lost every device gets back in with the recovery key', { timeout: 90_000 }, async () => {
  const code = await maya.page.evaluate(async () => { const r = await hands.session.newRecovery(); await r.save(); return r.code; }), fresh = await device(b, s, { path: '/recover' });
  await assert.rejects(fresh.page.evaluate((c) => hands.session.recoverWith(c), code.replace(/^./, (x) => x === 'B' ? 'C' : 'B')));
  assert.equal(await fresh.page.evaluate(async (c) => (await hands.session.recoverWith(c)).key, code), 'open'); assert.ok((await titles(fresh.page)).length >= 3); assert.deepEqual(fresh.errors, []); await fresh.close();
});
test('someone who’s lost everything is let back in by a person they trust, who hears the same two words, and can say no', { timeout: 90_000 }, async () => {
  const ada = await device(b, s), { account: hers } = await join(ada, await s.invite(), 'Ada'); await maya.page.evaluate(async (a) => hands.session.trust(a, await hands.session.keyOf(a)), hers); const known = async () => await maya.page.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'task' } })).items.length);
  for (const yes of [false, true]) {
    const fresh = await device(b, s, { path: '/signin' }); await fresh.page.evaluate(async () => { const a = await hands.session.askForHelp('Maya'), g = globalThis as unknown as { back: Promise<string>; ask: typeof a }; g.ask = a; g.back = a.done.then(() => a.enter()).then((x) => x.key, (e: Error) => `refused: ${e.message}`); }); assert.equal(await fresh.page.evaluate(() => (globalThis as unknown as { ask: { words: { value: string | null } } }).ask.words.value), null, 'no words until someone’s there');
    if (!yes) await ada.page.evaluate(async () => { const [a, ...more] = (await hands.data.call('recover.asks')).asks; if (!a || more.length) throw new Error('there should be one'); await hands.session.turnAway(a); });
    else {
      await ada.page.evaluate(async () => { await hands.session.answerThem((await hands.data.call('recover.asks')).asks[0]!.account); }); const words = await (await fresh.page.waitForFunction(() => (globalThis as unknown as { ask: { words: { value: string | null } } }).ask.words.value)).jsonValue(); assert.match(words!, /^[a-z]+ [a-z]+$/);
      // (as if nobody had been signed in as Maya for a week: otherwise it waits a day)
      const db = await s.db('identity'); await db.prepare("UPDATE sessions SET seen = seen - ?1 WHERE account = (SELECT id FROM accounts WHERE name = 'Maya')").bind(8 * 864e5).run();
      const said = await ada.page.evaluate(async (w) => { const to = (await hands.data.call('recover.asks')).asks[0]!.account, no = await hands.session.helpThem(to, 'apple pear').then(() => 'let in', (e: Error) => e.message); return [no, await hands.session.helpThem(to, ` ${w.toUpperCase().replace(' ', ' and ')} `)]; }, words!); assert.match(said[0]!, /aren’t the two words/); assert.equal(said[1], null, 'at once');
    }
    const back = await fresh.page.evaluate(() => (globalThis as unknown as { back: Promise<string> }).back); if (yes) { assert.equal(back, 'open'); assert.equal((await titles(fresh.page)).length, await known()); } else { assert.match(back, /^refused: Someone said no/); assert.equal(await fresh.page.evaluate(() => hands.data.state.value), 'out'); }
    assert.deepEqual(fresh.errors, []); await fresh.close();
  }
  assert.deepEqual(ada.errors, []); await ada.close();
});
test('signing out empties this device, in every tab', { timeout: 90_000 }, async () => {
  const tom = await device(b, s); await join(tom, await s.invite(), 'Tom'); const next = new Date(Date.now() + 864e5).toISOString().slice(0, 10); await tom.page.evaluate(async (due) => { const c = hands.data.items.make({ type: 'task', title: 'Oil the chain', data: { due } }); await c.saved; }, next); const two = await tom.tab('/people');
  assert.deepEqual(await titles(tom.page), ['Oil the chain'], 'and never sees Maya’s'); await tom.page.setViewportSize({ width: 1366, height: 860 }); await tom.page.evaluate((to) => hands.router.go(to), `/day/${next}`); await tom.page.waitForFunction(() => hands.router.besideNow()); await tom.page.evaluate(() => hands.session.signOut(true)); assert.equal(await tom.page.evaluate(() => hands.router.beside.value.href), undefined, 'what was beside it is forgotten');
  for (const p of [tom.page, two]) { await p.waitForFunction(() => hands.data.state.value === 'out'); assert.equal(await p.locator('nav').count(), 0); } await tom.page.waitForTimeout(500);
  const left = await tom.page.evaluate(async () => { const out: string[] = []; for (const d of await indexedDB.databases()) { const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(d.name!); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error!); }); for (const n of db.objectStoreNames) out.push(...await new Promise<string[]>((ok) => { const r = db.transaction(n).objectStore(n).getAll(); r.onsuccess = () => ok(r.result.map((x) => `${d.name} ${n} ${JSON.stringify(x)}`)); })); db.close(); } return out; });
  // (only that the browser's nobody's)
  assert.deepEqual(left, ['inflite2 meta ""']); assert.equal((await tom.page.evaluate(() => fetch('/v2/me').then((r) => r.status))), 401);
  // and back in with the passkey, which opens the key again
  assert.equal(await tom.page.evaluate(async () => (await hands.session.signIn()).key), 'open'); await two.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); assert.deepEqual(await titles(two), ['Oil the chain']); assert.deepEqual(tom.errors, []); await tom.close();
});
test('a device that’s been signed out from elsewhere is told nothing more, and what’s still to be sent is counted before an account goes', { timeout: 60_000 }, async () => {
  const uma = await device(b, s), p = uma.page; await join(uma, await s.invite(), 'Uma'); await p.goto('/settings/delete'); await ready(p); await p.evaluate(async () => { await hands.data.kept.set('mail.post', [{ key: 'key_1', do: 'change', ids: ['msg_1'], body: { unread: false }, at: Date.now() + 9e6 }]); }); await uma.context.setOffline(true); await p.waitForFunction(() => !hands.data.online.value);
  await p.evaluate(async () => { await hands.data.items.make({ type: 'task', title: 'Not yet sent', data: {} }).kept; }); await p.getByText('2 things from this device haven’t been sent. They wait here, and are sent only if you keep your account.').waitFor();
  await p.evaluate(async () => { PushManager.prototype.getSubscription = () => Promise.resolve({ unsubscribe: async () => { (globalThis as unknown as { quiet: boolean }).quiet = true; return true; } } as unknown as PushSubscription); await hands.data.signedOut(); }); await p.waitForFunction(() => (globalThis as unknown as { quiet?: boolean }).quiet); await uma.close();
});
test('the tab’s called what’s open, whatever its list is called meanwhile, and after its list once that’s shut', { timeout: 60_000 }, async () => {
  const p = await maya.tab('/library'), named = (t: string) => p.waitForFunction((t) => document.title === `${t} · InFlite`, t, { timeout: 5000 }).catch(async () => assert.fail(`the tab’s called ${await p.title()}, not ${t}`));
  const [folder, note] = await p.evaluate(async () => { const { items } = hands.data, f = items.make({ type: 'document', title: 'Boats', data: { kind: 'folder' } }); await f.saved; const n = items.make({ type: 'document', title: 'Varnish', data: { kind: 'note', body: '<p>Two coats</p>', folder: f.id } }); await n.saved; return [f.id, n.id]; });
  await p.evaluate((id) => hands.router.go(`/library/folder/${id}`), folder); await named('Boats'); await p.evaluate((id) => hands.router.go(`/note/${id}`), note); await named('Varnish');
  await p.evaluate(() => { const all = [document.title]; Object.assign(globalThis, { called: all }); new MutationObserver(() => { if (all.at(-1) !== document.title) all.push(document.title); }).observe(document.head, { subtree: true, childList: true, characterData: true }); });
  await p.evaluate(async (id) => { await hands.data.items.change(id, { title: 'Big boats' }).saved; }, folder); await p.locator('#main').getByRole('heading', { name: 'Big boats' }).waitFor(); await p.evaluate(() => hands.router.closePane()); await p.locator('#pane').getByText('Two coats').waitFor({ state: 'detached' }); await named('Big boats');
  assert.deepEqual(await p.evaluate(() => (globalThis as unknown as { called: string[] }).called), ['Varnish · InFlite', 'Big boats · InFlite'], 'only once it’s shut'); await p.close();
});
test('on a phone, an item covers its list, and Back is always the way back to it', { timeout: 60_000 }, async () => {
  const phone = await device(b, s, { ...PHONE }); await join(phone, await s.invite(), 'Ada'); const p = phone.page, where = () => p.evaluate(() => location.pathname + location.search), opened = () => p.waitForFunction(() => document.activeElement?.id === 'pane'), covers = async () => (await p.locator('#pane').boundingBox())?.x === 0;
  await p.getByRole('link', { name: 'Library' }).first().click(); await p.getByRole('heading', { name: 'Library' }).waitFor(); assert.equal(await where(), '/library'); assert.equal(await p.title(), 'Library · InFlite');
  await p.evaluate(() => hands.router.go('/item/itm_nothing')); await opened(); assert.ok(await covers()); assert.ok(await p.evaluate(() => document.querySelector('#main')!.closest('[inert]')), 'what’s covered can’t be reached');
  await p.goBack(); await p.waitForFunction(() => !document.querySelector('#pane') && document.activeElement?.id === 'main'); assert.equal(await where(), '/library'); await p.getByRole('heading', { name: 'Library' }).waitFor();
  await p.evaluate(() => { hands.router.go('/item/itm_1'); hands.router.go('/item/itm_2'); }); await opened(); await p.keyboard.press('Escape'); await p.waitForFunction(() => location.pathname === '/library'); await p.goForward(); await p.waitForFunction(() => location.pathname === '/item/itm_1');
  // opened from outside, it's beside where it belongs, and closing it goes there rather than out of the app
  await p.goto(`${s.url}/settings/access`); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await p.locator('#pane').waitFor(); await p.keyboard.press('Escape'); await p.waitForFunction(() => location.pathname === '/settings');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(phone.errors, []); await phone.close();
});
test('nothing here that a screen reader or a keyboard would trip over', { timeout: 60_000 }, async () => {
  const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  for (const at of ['/', '/library', '/item/itm_1', '/settings', '/privacy', '/no/such/place']) for (const colorScheme of ['light', 'dark'] as const) {
    await maya.page.emulateMedia({ colorScheme }); await maya.page.goto(s.url + at); await maya.page.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await maya.page.locator('h1').first().waitFor(); await maya.page.evaluate(axe);
    const wrong = await maya.page.evaluate(async () => (await (globalThis as unknown as { axe: { run(): Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe.run()).violations.map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 120)}`)); assert.deepEqual(wrong, [], `${at} ${colorScheme}`);
  }
  assert.deepEqual(maya.errors, []); assert.match(account, /^acc_/);
});
