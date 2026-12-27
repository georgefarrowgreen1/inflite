// Sharing to InFlite from another app, in a real browser: the built app and service worker, with files, chats and mail as they're deployed. A form posted to the address in the manifest is what a phone
// sends. (Invented people, all of them.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import type { Browser, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { PHONE, device, join, mailed, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './sw-chat-hands.ts';

let s: Stack, b: Browser, maya: Device, tom: Device; interface Sent { title?: string; text?: string; url?: string; files?: [string, string, string][] }
const ready = (p: Page) => p.waitForFunction(() => globalThis.hands?.data.state.value === 'in' && talks.standing.value === 'ready' && !!talks.chats.value, undefined, { timeout: 30_000 });
const until = async (what: string, is: () => Promise<boolean>) => { for (let i = 0; !await is(); i++) { assert.ok(i < 150, what); await new Promise((ok) => { setTimeout(ok, 100); }); } };
/** As a phone would, or as any page might: the address that's in the manifest is given a form. */
const post = async (p: Page, sent: Sent, to = '/share') => { const gone = p.waitForNavigation(); await p.evaluate(({ sent, to }) => {
  const f = Object.assign(document.createElement('form'), { action: to, method: 'POST', enctype: 'multipart/form-data' }); f.setAttribute('rel', 'noreferrer'); for (const k of ['title', 'text', 'url'] as const) if (sent[k]) { const i = document.createElement('textarea'); i.name = k; i.value = sent[k]; f.appendChild(i); }
  if (sent.files) { const d = new DataTransfer(), i = Object.assign(document.createElement('input'), { type: 'file', name: 'files', multiple: true }); for (const [name, type, text] of sent.files) d.items.add(new File([text], name, { type })); i.files = d.files; f.appendChild(i); } document.body.appendChild(f); f.submit();
}, { sent, to }).catch(() => {}); await gone; };
const share = async (p: Page, sent: Sent) => { await post(p, sent); await ready(p); }, sheet = (p: Page) => p.getByRole('dialog', { name: 'What’s it for?' }), pick = async (p: Page, what: string) => { await sheet(p).waitFor(); await sheet(p).getByRole('button', { name: what }).or(sheet(p).getByText(what, { exact: true })).first().click(); };
const kept = (p: Page) => p.evaluate(() => caches.has('inflite2-shared')), gone = (p: Page) => until('the copy goes', async () => !await kept(p)), said = (p: Page, t: string) => p.getByText(t).first().waitFor();
const PLAN: [string, string, string] = ['Plan of the gate.pdf', 'application/pdf', '%PDF-1.4 the gate'], NOTES: [string, string, string] = ['Notes.txt', 'text/plain', 'Bring gloves'];
const files = (p: Page) => p.evaluate(async () => (await hands.data.items.all((i) => i.type === 'document' && i.data.kind === 'file')).map((i) => i.title).sort()), named = (p: Page, title: string) => p.evaluate(async (t) => (await hands.data.items.all((i) => i.title === t))[0] ?? null, title);
const worked = async (p: Page) => { await p.evaluate(async () => { await navigator.serviceWorker.ready; }); if (!await p.evaluate(() => !!navigator.serviceWorker.controller)) { await p.reload(); await ready(p); } };
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/sw-chat-hands.ts' }), launch()]); const chat = await s.db('chat'); for (const k of ['home', 'told']) await chat.prepare("INSERT INTO facts (k, v) VALUES (?1, 'here') ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(k).run();
  maya = await device(b, s); tom = await device(b, s); const { account } = await join(maya, await s.invite(), 'Maya'); await mailed(s, 'acc_owner', [account]); await maya.page.evaluate(async () => { await hands.data.call('mail.claim', { body: { name: 'maya' } }); });
  await join(tom, await maya.page.evaluate(async () => (await hands.data.call('invite.make', { body: { role: 'member', friend: true } })).url), 'Tom'); await Promise.all([ready(maya.page), ready(tom.page)]); await maya.page.evaluate(() => talks.caughtUp()); await maya.page.waitForFunction(() => talks.chats.value!.length === 1);
  await maya.page.goto(`${s.url}/`); await tom.page.goto(`${s.url}/`); await ready(maya.page); await ready(tom.page); await worked(maya.page); await worked(tom.page);
}, { timeout: 150_000 });
after(async () => { await b?.close(); await s?.stop(); });

test('the browser takes the manifest as it is, with a place to share to', { timeout: 30_000 }, async () => {
  const cdp = await maya.context.newCDPSession(maya.page), m = await cdp.send('Page.getAppManifest') as { errors: { message: string }[]; data?: string }; assert.deepEqual(m.errors, []); const t = JSON.parse(m.data!) as { share_target: { action: string; method: string } }; assert.deepEqual([t.share_target.action, t.share_target.method], ['/share', 'POST']);
});
test('it asks what it’s for, sends nothing until then, and lets go of it when it’s shut', { timeout: 60_000 }, async () => {
  const p = maya.page, sent: string[] = [], hear = (r: { method(): string; url(): string }) => { if (r.method() !== 'GET') sent.push(new URL(r.url()).pathname); }; await share(p, { title: 'The gate', text: 'Eight at the gate', url: 'https://example.org/gate', files: [PLAN, NOTES] }); p.on('request', hear); await sheet(p).waitFor(); assert.equal(new URL(p.url()).search, '');
  const words = await sheet(p).innerText(); for (const t of ['The gate', 'Eight at the gate', 'https://example.org/gate', 'Plan of the gate.pdf and Notes.txt', 'Put it in your Library', 'Make a note', 'Add a to-do', 'Add an event', 'Send it in a chat', 'Start a letter', 'any hidden details']) assert.ok(words.includes(t), `${t} in ${words}`);
  if (process.env.SHOTS) for (const scheme of ['light', 'dark'] as const) { await p.emulateMedia({ colorScheme: scheme }); await p.screenshot({ path: `${process.env.SHOTS}/share-wide-${scheme}.png` }); await p.setViewportSize(PHONE.viewport); await p.screenshot({ path: `${process.env.SHOTS}/share-phone-${scheme}.png` }); await p.setViewportSize({ width: 1280, height: 800 }); }
  await p.setViewportSize({ width: 320, height: 640 }); await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/share-320.png` }); assert.ok(await sheet(p).evaluate((d) => d.scrollWidth <= d.clientWidth && document.documentElement.scrollWidth <= innerWidth)); await p.evaluate(() => { document.documentElement.style.fontSize = ''; }); await p.setViewportSize({ width: 1280, height: 800 });
  assert.ok(await kept(p)); assert.deepEqual(sent.filter((x) => /files|items|share/.test(x)), []); assert.deepEqual(await files(p), []); p.off('request', hear); await p.keyboard.press('Escape'); await said(p, 'It wasn’t kept'); await gone(p); await p.reload(); await ready(p); await p.waitForTimeout(500); assert.equal(await sheet(p).count(), 0);
});
test('left in the middle it’s asked again, then put in the Library, every file', { timeout: 60_000 }, async () => {
  const p = maya.page; await share(p, { files: [PLAN, NOTES] }); await sheet(p).waitFor(); await p.reload(); await ready(p); await pick(p, 'Put it in your Library'); const to = p.getByRole('dialog').last(); await to.getByRole('button', { name: /^(Add|Put)/ }).last().click(); await until('both are in', async () => (await files(p)).length === 2); assert.deepEqual(await files(p), ['Notes.txt', 'Plan of the gate.pdf']); await gone(p);
});
test('a note with the file in it, and a to-do with it beside', { timeout: 90_000 }, async () => {
  const p = maya.page; await share(p, { title: 'Gate plan', text: 'Measured on Sunday', files: [['Gate.pdf', 'application/pdf', '%PDF gate']] }); await pick(p, 'Make a note'); let d = p.getByRole('dialog').last(); await d.getByRole('button', { name: /^(Add|Make|Save)/ }).last().click(); await p.waitForURL(/\/note\//); await until('the file’s in', async () => (await files(p)).includes('Gate.pdf')); await gone(p);
  const id = p.url().split('/').pop()!; await until('it’s with the note', async () => p.evaluate(async (id) => !!hands.data.items.now(id)?.links.length, id)); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/share-note.png` });
  await share(p, { text: 'Paint the gate', files: [['Paint.txt', 'text/plain', 'Green']] }); await pick(p, 'Add a to-do'); d = p.getByRole('dialog').last(); assert.equal(await d.getByRole('textbox').first().inputValue(), 'Paint the gate'); await d.getByRole('button', { name: /^Add/ }).last().click(); await until('it’s beside it', async () => !!(await named(p, 'Paint the gate'))?.links.length); await until('and in the Library', async () => (await files(p)).includes('Paint.txt')); await gone(p);
});
test('sent in a chat, only once it’s chosen who to', { timeout: 60_000 }, async () => {
  const p = maya.page, id = await p.evaluate(() => talks.chats.value![0]!.id); await share(p, { title: 'The gate', url: 'https://example.org/gate', files: [NOTES] }); await pick(p, 'Send it in a chat'); const d = p.getByRole('dialog', { name: 'Send it in a chat' }); await d.waitFor(); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/share-chat.png` });
  await d.getByText('Tom').first().click(); await d.getByRole('button', { name: /^Send/ }).last().click(); await gone(p); await d.waitFor({ state: 'detached' }); await tom.page.evaluate(() => talks.caughtUp());
  await until('Tom has it', async () => tom.page.evaluate(async (id) => { await talks.caughtUp(); return JSON.stringify(talks.chats.value!.find((c) => c.id === id) ?? '').includes('example.org/gate') || JSON.stringify(talks.chats.value).includes('The gate'); }, id));
});
test('a letter begins with it', { timeout: 60_000 }, async () => {
  const p = maya.page; await share(p, { title: 'The gate', text: 'Eight at the gate', files: [NOTES] }); await pick(p, 'Start a letter'); await p.waitForURL(/\/mail\/new/); await p.waitForFunction(() => document.body.innerText.includes('Eight at the gate')); await said(p, 'Notes.txt'); assert.equal(await p.getByLabel('Subject').inputValue(), 'The gate'); await gone(p); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/share-letter.png` });
});
test('with no connection it’s still taken and asked about, and a to-do is made of it', { timeout: 60_000 }, async () => {
  const p = maya.page; await p.goto(`${s.url}/`); await ready(p); await maya.context.setOffline(true); try { await post(p, { text: 'Oil the hinge' }); await pick(p, 'Add a to-do'); await p.getByRole('dialog').last().getByRole('button', { name: /^Add/ }).last().click(); await until('it’s on this device', async () => !!await named(p, 'Oil the hinge')); await gone(p); } finally { await maya.context.setOffline(false); }
});
test('it’s only ever shown to whoever shared it: never the next person, and not once they’ve signed out', { timeout: 60_000 }, async () => {
  const p = tom.page; await share(p, { text: 'For Tom alone' }); await sheet(p).waitFor(); await p.evaluate(async () => { const c = await caches.open('inflite2-shared'), w = await (await c.match('/what'))!.json() as { who: string }; await c.put('/what', new Response(JSON.stringify({ ...w, who: 'acc_somebody' }))); }); await p.reload(); await ready(p); await gone(p); assert.equal(await sheet(p).count(), 0);
  await share(p, { text: 'For Tom alone' }); await sheet(p).waitFor(); await p.evaluate(() => hands.session.signOut()); await gone(p); assert.equal(await sheet(p).count(), 0); await post(p, { text: 'Nobody’s' }); await said(p, 'Sign in, then share it again'); assert.ok(!await kept(p)); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/share-out.png` });
});
test('a guest is offered what a guest may do: words are written down, and files only go in a chat', { timeout: 90_000 }, async () => {
  const g = await device(b, s); try { await join(g, await maya.page.evaluate(async () => (await hands.data.call('invite.make', { body: { role: 'guest', friend: true } })).url), 'Gwen'); await ready(g.page); await g.page.goto(`${s.url}/`); await ready(g.page); await worked(g.page);
    await share(g.page, { files: [NOTES] }); await sheet(g.page).waitFor(); let t = await sheet(g.page).innerText(); assert.ok(!/Library|note|to-do|event|letter/.test(t.replace('Notes.txt', '')), t); await g.page.keyboard.press('Escape'); await gone(g.page);
    await share(g.page, { text: 'Bring gloves', files: [NOTES] }); await sheet(g.page).waitFor(); t = await sheet(g.page).innerText(); assert.ok(t.includes('Make a note') && !t.includes('Library') && !t.includes('beside it'), t); await g.page.keyboard.press('Escape'); await gone(g.page); assert.deepEqual(g.errors, []); } finally { await g.close(); }
});
test('a page on another site puts nothing here, and one that hides where it is only gets a question asked', { timeout: 60_000 }, async () => {
  const p = await maya.context.newPage(); await maya.context.route('http://elsewhere.example/**', (r) => r.fulfill({ contentType: 'text/html', headers: r.request().url().endsWith('hides') ? { 'referrer-policy': 'no-referrer' } : {}, body: '<body>x' }));
  await p.goto('http://elsewhere.example/'); await post(p, { text: 'Not asked for' }, `${s.url}/share`); await ready(p); await said(p, 'didn’t arrive'); assert.equal(await sheet(p).count(), 0); assert.ok(!await kept(p));
  await p.goto('http://elsewhere.example/hides'); await post(p, { text: 'Not asked for' }, `${s.url}/share`); await ready(p); await sheet(p).waitFor(); assert.equal(await named(p, 'Not asked for'), null); await p.keyboard.press('Escape'); await gone(p); await p.close();
  assert.deepEqual([maya.errors, tom.errors], [[], []]);
});
