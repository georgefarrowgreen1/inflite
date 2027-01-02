// What a real browser keeps when the page goes: at once, on a slow phone, while another tab has the queue, in the middle of
// sending a message, and from one version's way of keeping things to the next. Only the browser: InFlite is played here.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { build } from 'esbuild'; import { resolve } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { untilIn } from './until.ts';
import { person as someone, type person } from '../../packages/client/test/core.ts';

type Data = typeof import('../../app/src/data.ts'); type Post = typeof import('../../app/src/parts/post.ts'); type Client = typeof import('@inflite/client');
declare global { var it: { data: Data; post: Post; session: typeof import('../../app/src/session.ts'); client: Client; person: typeof person; ui: typeof import('@inflite/ui'); keys: typeof import('@inflite/crypto'); search: typeof import('../../app/src/screens/library/lately.ts'); toasts(): void } }
const AT = 'http://localhost:9/', SOURCE = `import * as data from './app/src/data.ts'; import * as post from './app/src/parts/post.ts'; import * as session from './app/src/session.ts'; import * as client from '@inflite/client'; import { person } from './packages/client/test/core.ts'; import * as ui from '@inflite/ui'; import * as keys from '@inflite/crypto'; import * as search from './app/src/screens/library/lately.ts'; import { h, render } from 'preact'; globalThis.it = { data, post, session, client, person, ui, keys, search, toasts: () => render(h(ui.Toasts, {}), document.body) };`;
const ADA = someone(); let b: Browser, js = '';
before(async () => { [b, js] = await Promise.all([launch(), build({ stdin: { contents: SOURCE, resolveDir: resolve(import.meta.dirname, '../..'), loader: 'ts' }, bundle: true, format: 'esm', write: false, target: 'es2024', jsx: 'automatic', jsxImportSource: 'preact', logLevel: 'error' }).then((r) => r.outputFiles[0]!.text)]); }, { timeout: 60_000 });
after(async () => { await b?.close(); });
/** A browser whose InFlite answers `says` for a path, or nothing at all when it gives null. */
async function open(says: (path: string, body: string | null, key: string) => object | null | 'gone') {
  const c = await b.newContext(); await c.route(`${AT}**`, (r) => {
    const q = r.request(), { pathname } = new URL(q.url()); if (!pathname.startsWith('/v2/')) return r.fulfill({ contentType: 'text/html', body: `<!doctype html><script type="module">${js.replaceAll('</script', '<\\/script')}</script>` });
    const a = says(`${q.method()} ${pathname}`, q.postData(), q.headers()['idempotency-key'] ?? ''); return a === null ? undefined : a === 'gone' ? r.abort('connectionrefused') : r.fulfill({ status: 'error' in a ? 400 : 200, json: a });
  }); return c;
}
const page = async (c: BrowserContext, path = '') => { const p = await c.newPage(); await p.goto(AT + path); await ready(p); return p; }, ready = (p: Page) => p.waitForFunction(() => !!globalThis.it);
const kept = (p: Page) => p.evaluate(async () => (await (await it.client.openDb()).all<{ id: string; did: string; from?: { title: string }; patch?: { title?: string } }>('queue')).map(([, o]) => o));
const signIn = (p: Page) => p.evaluate(() => it.data.signedIn(it.person()));

// (twenty-four pages opened, half of them six times slower: about a minute of work in itself)
test('two changes made as the page goes are both kept, on a phone six times slower too', { timeout: 180_000 }, async () => {
  const c = await open(() => 'gone'), p = await page(c); await signIn(p); const cdp = await c.newCDPSession(p);
  for (const rate of [1, 6]) for (const wait of [0, 1, 6]) for (let i = 0; i < 4; i++) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate }); await p.evaluate(() => it.data.open());
    const to = `gone${rate}-${wait}-${i}`, id = await p.evaluate(({ wait, to }) => { const c = it.data.items.make({ type: 'task', title: 'one', data: {} }); it.data.items.change(c.id, { title: 'two' }); if (wait) setTimeout(() => { location.href = to; }, wait); else location.href = to; return c.id; }, { wait, to });
    await p.waitForURL(`**/${to}`); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await ready(p); const mine = (await kept(p)).filter((o) => o.id === id); assert.ok(mine.some((o) => (o.patch ?? o.from)?.title === 'two') && mine.some((o) => o.did === 'make'), `${rate} times slower, leaving after ${wait} ms: ${JSON.stringify(mine.map((o) => o.did))}`);
  }
  await c.close();
});
test('what’s kept as the page goes is there when it’s opened again, on a phone six times slower too', { timeout: 60_000 }, async () => {
  const c = await open(() => 'gone'), p = await page(c); await signIn(p); const cdp = await c.newCDPSession(p);
  for (const rate of [1, 6]) for (let i = 0; i < 4; i++) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate }); await p.evaluate(() => it.data.open()); const to = `left${rate}-${i}`; await p.evaluate((to) => { void it.data.kept.set('draft:one', to); location.href = to; }, to);
    await p.waitForURL(`**/${to}`); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await ready(p); await p.evaluate(() => it.data.open()); assert.equal(await p.evaluate(() => it.data.kept.get('draft:one')), to);
  }
  await c.close();
});
test('a tab that finds out by asking that somebody else is here has nothing of the last person’s up: what they looked for, what they were told, or its Undo', { timeout: 60_000 }, async () => {
  let who = 'acc_ada'; const c = await open((path) => path === 'GET /v2/me' ? { ...ADA, account: who, name: who } : { ok: true, spaces: [], items: [] }), p = await page(c), q = await page(c); await signIn(p);
  await p.evaluate(() => { it.toasts(); it.search.last.value = 'blood test'; it.search.putLately(['blood test']); it.ui.say('Mail from Clinic is spam', () => {}); }); await p.getByRole('button', { name: 'Undo' }).waitFor(); assert.equal(await p.evaluate(() => it.data.state.value), 'in');
  // (he signs in where nothing can be heard of it from there)
  await q.evaluate(async () => { BroadcastChannel.prototype.postMessage = () => {}; await it.data.signedIn({ ...it.person(), account: 'acc_tom', name: 'acc_tom' }); }); who = 'acc_tom'; await p.evaluate(() => it.data.check());
  assert.deepEqual(await p.evaluate(async () => [it.data.me.value?.account, it.data.state.value, it.search.last.value, await it.search.latelyKept()]), ['acc_tom', 'in', '', []]); await p.waitForTimeout(50); assert.equal(await p.locator('.i-toast').count(), 0); await c.close();
});
for (const net of ['answers', 'can’t be reached']) test(`a tab that never heard they’ve signed out writes nothing of theirs back, and goes out as it tries, when InFlite ${net}`, { timeout: 60_000 }, async () => {
  let out = false; const c = await open((path) => out ? net === 'answers' ? { error: { code: 'signed_out', message: 'Sign in.' } } : 'gone' : path === 'GET /v2/me' ? ADA : { ok: true, spaces: [], items: [] }), p = await page(c), q = await page(c), r = await page(c); await signIn(p);
  for (const x of [q, r]) { await x.waitForFunction(() => it.data.me.value?.account === 'acc_ada'); await x.evaluate(async () => { it.data.state.value = 'in'; await it.data.written(); }); } await p.waitForTimeout(100);
  await p.evaluate(() => { BroadcastChannel.prototype.postMessage = () => {}; }); out = true; await p.evaluate(() => it.data.signedOut()); assert.equal(await q.evaluate(() => it.data.me.value?.account), 'acc_ada');
  await q.evaluate(() => { BroadcastChannel.prototype.postMessage = () => {}; void it.data.kept.set('draft:one', 'Ada’s').catch(() => {}); }); await r.evaluate(() => { it.data.items.make({ type: 'task', title: 'Ada’s', data: {} }).saved.catch(() => {}); });
  for (const x of [q, r]) await x.waitForFunction(() => !it.data.me.value && it.data.state.value === 'out'); assert.deepEqual(await p.evaluate(async () => { const db = await it.client.openDb(); return Promise.all((['items', 'answers', 'queue', 'meta', 'keys'] as const).map((t) => db.all(t))); }), [[], [], [], [['account', '']], []]); await c.close();
});
test('signed out here, what was said is taken down, and the notices that are up are too', { timeout: 60_000 }, async () => {
  const c = await open(() => ({ ok: true, spaces: [], devices: [], missed: [] })); await c.addInitScript(() => { const told: unknown[] = []; Object.assign(globalThis, { told }); Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => ({ active: { postMessage: (m: unknown) => { told.push(m); } }, pushManager: { getSubscription: async () => null } }), addEventListener() {} } }); });
  const p = await page(c); await signIn(p); await p.evaluate(() => { it.toasts(); it.ui.say('“Biopsy, 10:00” is off your day', () => {}); }); await p.locator('.i-toast').waitFor(); await p.evaluate(() => it.data.signedOut()); assert.equal(await p.locator('.i-toast').count(), 0); await p.waitForFunction(() => (globalThis as unknown as { told: { t: string }[] }).told.some((m) => m.t === 'out')); await c.close();
});
test('a browser that clears what it keeps under an open page: what’s written there next is kept, and is there when it’s opened again', { timeout: 60_000 }, async () => {
  const c = await open(() => 'gone'), p = await page(c); await signIn(p); const id = await p.evaluate(async () => {
    await new Promise<void>((ok, no) => { const r = indexedDB.deleteDatabase('inflite2'); r.onsuccess = () => ok(); r.onerror = () => no(r.error); }); await it.data.kept.set('draft:one', 'An hour of writing'); const made = it.data.items.make({ type: 'task', title: 'Written after', data: {} }); await made.kept; await it.data.written(); return made.id;
  });
  await untilIn(p, async () => (await (await it.client.openDb()).all<{ loose?: boolean }>('queue')).every(([, o]) => !o.loose)); assert.deepEqual((await kept(p)).map((o) => o.id), [id]);
  // (InFlite says who it is once there's a connection, and it's still theirs)
  await p.evaluate(() => it.data.signedIn(it.person())); assert.deepEqual((await kept(p)).map((o) => o.id), [id]); await p.goto(`${AT}again`); await ready(p); await p.evaluate(() => it.data.open()); assert.deepEqual(await p.evaluate(async () => [it.data.me.value?.account, it.data.waiting.value, await it.data.kept.get('draft:one')]), ['acc_ada', 1, 'An hour of writing']); await c.close();
});
test('and a letter written there by itself goes, or is there to go when it’s opened again', { timeout: 60_000 }, async () => {
  let up = true; const sent: string[] = [], c = await open((path) => { if (!up) return 'gone'; if (path === 'POST /v2/mail/send') sent.push(path); return path === 'GET /v2/me' ? ADA : { ok: true, id: letter.id }; }), p = await page(c); await signIn(p); await p.evaluate(() => it.data.written());
  const cleared = () => p.evaluate(async () => { for (const t of ['items', 'answers', 'queue', 'meta', 'keys'] as const) await (await it.client.openDb()).write([], [t]); });
  await cleared(); await p.evaluate((d) => it.post.send(d as never), letter); await untilIn(p, async () => !(await it.data.kept.get<object[]>('mail.post'))?.length); assert.equal(sent.length, 1); await p.evaluate(() => it.data.written());
  up = false; await cleared(); await p.evaluate((d) => it.post.send(d as never), letter); await p.goto(`${AT}again`); await ready(p); await p.evaluate(() => it.data.signedIn(it.person())); assert.deepEqual(await waiting(p), ['send']); await c.close();
});
test('something written for one person is written only while the browser’s theirs, all of it or none', { timeout: 30_000 }, async () => {
  const c = await open(() => 'gone'), p = await page(c); await signIn(p); const got = await p.evaluate(async () => {
    const db = await it.client.openDb(), who = await db.get<string>('meta', 'account'), put = (key: string) => [{ in: 'items' as const, key, put: { id: key } }, { in: 'answers' as const, key, put: key }], has = async (k: string) => [!!await db.get('items', k), !!await db.get('answers', k)];
    await db.write(put('itm_one'), [], who); await db.write(put('itm_two'), ['answers'], 'acc_other'); return [await has('itm_one'), await has('itm_two')];
  }); assert.deepEqual(got, [[true, true], [false, false]]); await c.close();
});
test('with the queue in another tab’s hands a change is written all the same, and nobody’s asked to stay for nothing', { timeout: 30_000 }, async () => {
  const c = await open(() => 'gone'), p = await page(c), other = await page(c); await signIn(p); await p.mouse.click(5, 5); let asked = 0; p.on('dialog', (d) => { asked++; void d.accept(); });
  await other.evaluate(() => { void navigator.locks.request('inflite:queue', () => new Promise(() => {})); }); await p.waitForTimeout(100);
  await p.evaluate(() => { void it.data.items.make({ type: 'task', title: 'one', data: {} }).kept.then(() => { document.title = 'kept'; }); }); await p.waitForFunction(() => document.title === 'kept'); await p.goto(`${AT}away`); await ready(p); assert.equal(asked, 0); assert.deepEqual((await kept(p)).map((o) => o.from?.title), ['one']);
  // while something really isn't written yet, it asks
  await p.mouse.click(5, 5); await p.evaluate(() => { void it.data.writing(new Promise(() => {})); }); await p.goto(`${AT}away2`).catch(() => {}); assert.equal(asked, 1); await c.close();
});
test('what the last version kept is carried over whole, and a page still open in that version can’t write over it', { timeout: 30_000 }, async () => {
  const c = await open(() => 'gone'), p = await page(c); await p.evaluate(async () => {
    indexedDB.deleteDatabase('inflite2'); const { person: who } = it, db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('inflite2', 1); r.onupgradeneeded = () => { for (const t of ['items', 'answers', 'queue', 'meta', 'keys']) r.result.createObjectStore(t); }; r.onsuccess = () => ok(r.result); });
    db.onversionchange = () => db.close(); const tx = db.transaction(['queue', 'meta', 'keys'], 'readwrite'), op = { n: '000001797000000.abcdef', id: 'tsk_00000000000000000001', did: 'make', at: 1, merged: 1, tries: 0, state: 'waiting', from: { id: 'tsk_00000000000000000001', type: 'task', title: 'Water the beans', space: 'me', data: {}, links: [], owner: 'acc_ada', version: 1 } };
    tx.objectStore('queue').put(op, op.n); tx.objectStore('meta').put('acc_ada', 'account'); tx.objectStore('meta').put(who(), 'me'); tx.objectStore('keys').put([{ key: 'k', at: 1, do: 'draft', draft: { id: 'msg_1', text: 'Half a letter', to: [], cc: [], bcc: [], files: [], subject: '' } }], 'mail.post');
    const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']); db.transaction('keys', 'readwrite').objectStore('keys').put({ privateKey }, 'device'); (globalThis as unknown as { was: IDBDatabase }).was = db;
  });
  const next = await page(c); await next.evaluate(() => it.data.open()); assert.deepEqual(await next.evaluate(async () => [it.data.me.value?.name, it.data.waiting.value, (await it.data.kept.get<{ draft: { text: string } }[]>('mail.post'))![0]!.draft.text, (await it.data.kept.get<{ privateKey: CryptoKey }>('device'))!.privateKey.extractable]), ['Ada', 1, 'Half a letter', false]);
  assert.match(await p.evaluate(() => { try { (globalThis as unknown as { was: IDBDatabase }).was.transaction('queue'); return ''; } catch (e) { return (e as Error).name; } }), /InvalidState/);
  // a version newer than this one: it's left as it is
  await next.evaluate(async () => { const { SHAPE } = it.client; await new Promise((ok) => { const r = indexedDB.open('inflite2', SHAPE + 1); r.onsuccess = () => { r.result.close(); ok(null); }; }); }); const old = await page(c); assert.equal(await old.evaluate(() => it.data.lasting), false);
  assert.equal(await old.evaluate(() => new Promise<number>((ok) => { const r = indexedDB.open('inflite2'); r.onsuccess = () => { const q = r.result.transaction('queue').objectStore('queue').count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; })), 1); await c.close();
});

const letter = { id: 'msg_abcdefgh1', from: '', to: [{ name: 'Tom', address: 'tom@reyes.example' }], cc: [], bcc: [], subject: 'Lunch', html: '<p>All of my words</p>', text: 'All of my words', files: [] };
const waiting = (p: Page) => p.evaluate(async () => (await it.data.kept.get<{ do: string }[]>('mail.post') ?? []).map((j) => j.do)), who = { account: 'acc_ada' };
test('a message is kept until InFlite has it: the page can go while it’s being sent, and it goes once', { timeout: 30_000 }, async () => {
  let holds = true; const sent: string[] = [], c = await open((path, body, key) => path === 'GET /v2/me' ? { ...who } : path.startsWith('POST /v2/mail') ? holds ? null : (sent.push(`${key} ${body}`), { id: letter.id, leaves: '2026-12-22T09:00:00.000Z' }) : { ok: true }), p = await page(c); await signIn(p);
  await p.evaluate((d) => it.post.keepDraft(d as never), letter); const goes = p.waitForRequest('**/v2/mail/**'); await p.evaluate((d) => { void it.post.send(d as never).catch(() => {}); }, letter); await goes; const [first] = await p.evaluate(async () => (await it.data.kept.get<{ do: string; key: string }[]>('mail.post'))!.map((j) => [j.do, j.key])); assert.equal(first![0], 'send');
  holds = false; await p.goto(`${AT}again`); await ready(p); await p.evaluate(() => { void it.data.open(); }); await p.waitForFunction(() => it.data.me.value && it.data.online.value); for (let i = 0; i < 200 && (await waiting(p)).length; i++) await p.waitForTimeout(50); await p.waitForTimeout(200);
  assert.equal(sent.length, 1); assert.ok(sent[0]!.startsWith(first![1]!), 'with the key it had the first time'); await c.close();
});
test('a message that’s refused is one draft again, and is said once, to whoever’s writing it', { timeout: 30_000 }, async () => {
  const saved: string[] = [], c = await open((path) => { if (/draft/.test(path)) saved.push(path); return path.startsWith('POST /v2/mail') && !/draft/.test(path) ? { error: { code: 'bad_request', message: 'Add someone to send it to.', field: 'to' } } : { ok: true }; }), p = await page(c); await signIn(p); await p.evaluate((d) => it.post.keepDraft(d as never), letter);
  const [why, field] = await p.evaluate((d) => it.post.send(d as never).then(() => ['sent'], (e) => [(e as Error).message, (e as { field: string }).field]), letter); assert.deepEqual([why, field], ['Add someone to send it to.', 'to']); const said = await p.evaluate(() => document.body.innerText); assert.doesNotMatch(said, /wasn’t sent/);
  await p.waitForFunction(() => !it.post.post.value.length); assert.equal(saved.length, 1, 'and InFlite has it as a draft'); await c.close();
});
test('with no connection it waits, can be taken back, and is written down all the while', { timeout: 30_000 }, async () => {
  const c = await open(() => 'gone'), p = await page(c); await signIn(p); await p.evaluate((d) => it.post.send(d as never), letter); await p.waitForFunction(() => it.post.post.value.length === 1 && !('now' in it.post.post.value[0]!)); assert.deepEqual(await waiting(p), ['send']); assert.deepEqual(await p.evaluate(() => it.post.post.value.map((j) => 'now' in j)), [false]);
  await p.evaluate((d) => it.post.hold(d as never), letter); assert.deepEqual(await waiting(p), ['draft']); assert.equal(await p.evaluate(() => it.data.unsent()), 1); await c.close();
});
test('signing out asks first about anything that would be lost: a change that was refused, and a message still to go', { timeout: 30_000 }, async () => {
  let there = true; const c = await open((path) => path === 'POST /v2/items' ? { error: { code: 'not_allowed', message: 'You can look at this space, but not change it.' } } : path.startsWith('POST /v2/mail') ? 'gone' : path === 'POST /v2/signout' ? (there = false, { ok: true }) : { ok: true, spaces: [] }), p = await page(c); await signIn(p);
  await p.evaluate(() => { it.data.items.make({ type: 'document', title: 'Two hours', space: 'spc_club', data: { kind: 'note', body: '<p>All mine</p>' } }); }); await p.waitForFunction(() => it.data.problems.value.length === 1); assert.equal(await p.evaluate(() => it.data.waiting.value), 0); assert.equal(await p.evaluate(() => it.session.signOut()), 1);
  await p.evaluate((d) => it.post.send(d as never), letter); assert.equal(await p.evaluate(() => it.session.signOut()), 2); assert.ok(there); assert.equal((await kept(p)).length, 1); assert.equal((await waiting(p)).length, 1);
  await p.evaluate(() => it.session.signOut(true)); assert.ok(!there); assert.deepEqual(await kept(p), []); await c.close();
});
test('signed out within a moment, whatever notifications are waiting for, and that’s let go of afterwards', { timeout: 90_000 }, async () => {
  // (each of the things turning them off waits for, never answering. The last is the iPhone app’s own end of it)
  for (const held of ['nothing', 'the lock', 'InFlite', 'the address', 'the push company', 'the app']) {
    const asked: string[] = [], c = await open((path) => { asked.push(path); return path === 'DELETE /v2/push' && held === 'InFlite' ? null : { ok: true, spaces: [], devices: [], missed: [] }; });
    await c.addInitScript((held) => {
      const never = new Promise<never>(() => {}), sub = { endpoint: 'https://push.example/1', options: {}, getKey: () => null, unsubscribe: () => held === 'the push company' ? never : (localStorage.removeItem('test:push'), Promise.resolve(true)) };
      Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => ({ active: {}, pushManager: { getSubscription: async () => held === 'the address' ? never : localStorage.getItem('test:push') ? sub : null } }), addEventListener() {} } });
      if (held === 'the app') Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: () => never } } } });
    }, held);
    const p = await page(c), other = await page(c); await signIn(p); await p.evaluate(() => { localStorage.setItem('test:push', 'yes'); localStorage.setItem('inflite:notices', JSON.stringify({ who: it.data.me.value!.account, at: 'https://push.example/1', id: 'one' })); });
    if (held === 'the lock') await other.evaluate(() => new Promise<void>((ok) => { void navigator.locks.request('inflite:notices', () => { ok(); return new Promise<void>((done) => { Object.assign(globalThis, { done }); }); }); }));
    // (with the app, five seconds are for what’s been shared and hasn’t got here, which is asked about first)
    const [took, left] = await p.evaluate(async (most) => { const from = performance.now(), done = it.session.signOut().then(() => true); const out = await Promise.race([done, new Promise<false>((ok) => { setTimeout(() => ok(false), most + 4000); })]); return [performance.now() - from, out ? [it.data.state.value, it.data.me.value] : 'still going']; }, held === 'the app' ? 5000 : 0);
    assert.deepEqual(left, ['out', null], `waiting for ${held}`); assert.ok(took < (held === 'the app' ? 8000 : 3000), `waiting for ${held}, it took ${Math.round(took)} ms`); assert.ok(asked.includes('POST /v2/signout')); assert.deepEqual(await kept(p), []);
    const stays = () => p.evaluate(() => [localStorage.getItem('test:push'), localStorage.getItem('inflite:notices')]);
    if (held === 'the lock') { assert.equal((await stays())[0], null, 'the address goes without waiting its turn'); await other.evaluate(() => { (globalThis as unknown as { done(): void }).done(); }); }
    if (['nothing', 'the lock', 'InFlite'].includes(held)) { await p.waitForFunction(() => !localStorage.getItem('inflite:notices')); assert.deepEqual(await stays(), [null, null]); } else assert.equal((await stays())[1], '{"who":""}', `${held}: whoever opens InFlite next lets go of it`);
    await c.close();
  }
});
test('signed out here already, asked who this is with no answer, or signed in again at once: signing out does just that', { timeout: 60_000 }, async () => {
  // (InFlite had ended it, and the answer was lost or it was ended elsewhere: they asked to be out, and are)
  let c = await open((path) => path === 'POST /v2/signout' || path === 'GET /v2/me' ? { error: { code: 'signed_out', message: 'Sign in again.' } } : { ok: true, spaces: [] }), p = await page(c); await signIn(p); assert.equal(await p.evaluate(() => it.session.signOut()), 0); assert.deepEqual(await p.evaluate(() => [it.data.state.value, it.data.me.value]), ['out', null]); await c.close();
  // (who this is, never answered)
  let asked = 0; c = await open((path) => path === 'GET /v2/me' ? (asked++, null) : { ok: true, spaces: [] }); p = await page(c); await signIn(p); await p.evaluate(() => { void it.data.open(); }); for (let i = 0; i < 100 && !asked; i++) await p.waitForTimeout(20); assert.ok(asked);
  assert.ok(await p.evaluate(async () => { const from = performance.now(); await Promise.race([it.session.signOut(), new Promise((ok) => { setTimeout(ok, 5000); })]); return it.data.state.value === 'out' && performance.now() - from < 3000; })); await c.close();
  // (their page can hear it’s out from its stream before the push company answers, and somebody else can be in by then)
  let out = false; c = await open((path) => { if (path === 'POST /v2/signout') out = true; return { ok: true, spaces: [], devices: [], missed: [] }; }); await c.addInitScript(() => { Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => ({ active: {}, pushManager: { getSubscription: () => new Promise(() => {}) } }), addEventListener() {} } }); });
  p = await page(c); await signIn(p); const done = p.evaluate(() => it.session.signOut()); for (let i = 0; i < 200 && !out; i++) await p.waitForTimeout(10); await p.waitForTimeout(150); await p.evaluate(() => it.data.signedIn({ ...it.person(), account: 'acc_tom', name: 'Tom' })); await done; await p.waitForTimeout(500);
  assert.deepEqual(await p.evaluate(async () => [it.data.me.value?.name, await (await it.client.openDb()).get('meta', 'account')]), ['Tom', 'acc_tom']); await c.close();
});
test('signing out that didn’t work leaves them told things here, however late InFlite forgets this browser', { timeout: 30_000 }, async () => {
  const asked: string[] = []; let known = true; const c = await open((path) => { asked.push(path); if (path === 'PUT /v2/push') known = true; return path === 'POST /v2/signout' ? { error: { code: 'busy', message: 'Try again in a moment.' } } : path === 'GET /v2/push/key' ? { key: 'BAAA' } : { ok: true, id: 'one', spaces: [], missed: [], devices: known ? [{ id: 'one', name: 'Here', here: true, made: '', state: 'ok' }] : [] }; });
  await c.addInitScript(() => {
    const sub = { endpoint: 'https://push.example/1', options: { applicationServerKey: new Uint8Array([4, 0, 0]).buffer }, getKey: () => new Uint8Array([4]).buffer, unsubscribe: async () => true }; Object.defineProperty(Notification, 'permission', { value: 'granted' });
    Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => ({ active: {}, pushManager: { getSubscription: async () => sub } }), addEventListener() {} } });
  });
  const p = await page(c); await p.route(`${AT}v2/push`, async (r) => { if (r.request().method() !== 'DELETE') return r.fallback(); await new Promise((ok) => { setTimeout(ok, 1500); }); known = false; asked.push('forgotten'); await r.fulfill({ json: { ok: true } }); });
  await signIn(p); await p.evaluate(() => { localStorage.setItem('inflite:notices', JSON.stringify({ who: it.data.me.value!.account, at: 'https://push.example/1', id: 'one' })); }); assert.equal(await p.evaluate(() => it.session.signOut().catch((e) => (e as { code: string }).code)), 'busy'); assert.equal(await p.evaluate(() => it.data.me.value?.name), 'Ada');
  for (let i = 0; i < 100 && !(asked.includes('forgotten') && known); i++) await p.waitForTimeout(50); assert.ok(asked.indexOf('PUT /v2/push') > asked.indexOf('forgotten') && known, asked.join(', ')); await c.close();
});

/* ---- one browser, two people ---- */
test('what someone hadn’t sent when somebody else signed in is locked here, seen by nobody, and goes once their key’s open here again', { timeout: 60_000 }, async () => {
  let there = false; const got: string[] = [], c = await open((path, body) => { if (!there || path === 'GET /v2/me') return 'gone'; if (path === 'POST /v2/items') { got.push(JSON.parse(body!).title); return { item: { ...JSON.parse(body!), links: [], sealed: false, space: 'me', owner: 'acc_ada', source: 'inflite', version: 1, created: '2026-12-21T09:00:00.000Z', updated: '2026-12-21T09:00:00.000Z' }, journal: 'jrn_1' }; } return path === 'PUT /v2/mail/drafts/msg_abcdefgh1' ? { id: 'msg_abcdefgh1' } : { ok: true, spaces: [], more: false }; }), p = await page(c);
  const disk = () => p.evaluate(async () => { const db = await it.client.openDb(); return JSON.stringify([await db.all('queue'), await db.all('keys')], (_, v) => v instanceof CryptoKey ? 'key' : v); });
  /** She's here, and her key's open: what a passkey does, without one. */
  const ada = () => p.evaluate(async () => {
    const w = window as unknown as { hers?: { ak: Uint8Array; k: Awaited<ReturnType<typeof it.keys.newKeys>> } }, ak = w.hers?.ak ?? it.keys.newAccountKey(); w.hers ??= { ak, k: await it.keys.newKeys(ak, 1) }; const pair = await it.keys.oneTimePair();
    await it.data.signedIn({ ...it.person(), epoch: 1 }); await it.data.kept.set('device', { wrap: await it.keys.wrapTo(ak, 1, 'device', 'key_1', pair.key), privateKey: pair.privateKey, sealed: w.hers.k.sealed }); return it.session.lookForKey();
  });
  assert.equal(await ada(), 'open'); await untilIn(p, async () => !!await it.data.kept.get('lock')); await p.evaluate(async (d) => { await it.data.items.make({ type: 'task', title: 'Post the parcel', data: {} }).kept; await it.post.keepDraft(d as never); await it.data.kept.set('draft:doc_x', { now: 'An hour of writing' }); }, letter);
  await p.evaluate(() => it.data.signedIn(it.person('acc_tom', 'Tom'))); await untilIn(p, async () => (await (await it.client.openDb()).all('queue')).length === 0); const now = await disk(); assert.doesNotMatch(now, /parcel|All of my words|An hour of writing/); assert.match(now, /acc_ada draft:locked/);
  assert.deepEqual(await p.evaluate(async () => [it.data.waiting.value, it.post.post.value.length, await it.data.unsent(), await it.data.items.all()]), [0, 0, 0, []]);
  // (his going takes nothing of hers with it)
  await p.evaluate(() => it.data.signedOut()); there = true; assert.equal(await ada(), 'open'); for (let i = 0; i < 300 && !got.length; i++) await p.waitForTimeout(20); assert.deepEqual(got, ['Post the parcel']); await untilIn(p, async () => JSON.stringify(await it.data.kept.get('draft:doc_x')) === '{"now":"An hour of writing"}' && it.post.post.value.length === 0 && !await it.data.kept.get('draft:locked')); await c.close();
});
