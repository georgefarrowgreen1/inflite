// Chats changing over, in a real browser with everything InFlite answers pretended: from the older InFlite's client to the one here and back,
// while a page is open and nothing reloads, and what each side sees. Both sides' own workings are pretended too: the older one's Worker says a
// little of what it would, and the new screens only say that they're there. What's tried is what stands between them: app/src/chat.ts, chat/home.ts,
// the shell, and the addresses.
import { createECDH } from 'node:crypto'; import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import { build, type Plugin } from 'esbuild'; import { filled } from './filled.ts'; import type { Browser, Page, WebSocketRoute } from 'playwright';
import { facts } from '../../tools/build.mjs'; import { launch } from '../../tools/browser.mjs'; import { lookAt } from '../../tools/shots.mjs'; import { styles } from '../../tools/styles.mjs';

interface Door { go(to: string): void; path: string; home: string | null; who(): string | undefined; signedOut(): Promise<void>; seed(): Promise<void>; homeIs(h: 'gen1' | 'here'): void; standing: string; rows: string[] | null; asked(): Promise<string>; known(account: string): Promise<boolean>; same?: boolean }
declare global { var door: Door }
const root = resolve(import.meta.dirname, '../..'), src = join(root, 'app/src'), HOME = 'https://in.example', TOMS = createECDH('prime256v1').generateKeys('base64url');
/** What each file to come gives, once `made` names it. */
const PRETEND: Record<string, string> = {
  'screens/chat.tsx': `import { Title } from '@inflite/ui'; export default globalThis.made?.includes('chat') ? ({ params, query }) => <><Title title="The new one" /><p>{params.id} {params.about ? 'about' : 'open'} {query.at}</p><a href={location.pathname + '/about'}>Details</a></> : null;`,
  'screens/ask-link.tsx': `import { Title } from '@inflite/ui'; export default globalThis.made?.includes('ask') ? () => <><Title title="Tom would like to chat" /><p>{'code ' + location.hash.slice(1)}</p></> : null;`,
  'screens/settings/chats.tsx': `import { Text } from '@inflite/ui'; export const Chats = globalThis.made?.includes('settings') ? () => <Text>Read receipts</Text> : null, useChats = (on) => on && globalThis.made?.includes('settings') ? 'They see when you’ve read things' : null;`,
  'screens/chat/report.tsx': `export const Block = null;`,
  // (the app's own pages are the iPhone's alone, and ask more of chats than is pretended here)
  'native/chat.tsx': `export default () => null;`,
  'chat/index.ts': `import { signal } from '@preact/signals'; const s = signal, none = async () => {}, tom = { account: 'acc_tom', name: 'Tom Reyes', avatar: null, online: true, lastSeen: null, came: true, keyChanged: false, checked: false };
    export const standing = s('ready'), live = s(true), unread = s(1), mine = s({ id: 'acc_maya', name: 'Maya Lind', handle: 'maya', avatar: null, pigeons: false }), outgoing = s([]), keywarn = s({ mine: false, friends: [] }), friends = s([{ ...tom, id: 'cht_1', handle: 'tom', verified: false, blocked: false }]), asks = s([{ id: 'ask_1', handle: 'ada', name: 'Ada Bell', at: 1, dir: 'in', account: 'acc_ada', avatar: null }]);
    export const chats = s([{ id: 'cht_1', kind: 'friend', name: 'Tom Reyes', avatar: null, unread: 1, flying: 0, pinned: false, at: Date.now(), keyChanged: false, line: 'See you at the quay', people: [tom], typing: [], draft: false, again: false, who: 'right' }, { id: 'cht_2', kind: 'group', name: 'Sunday riders', avatar: null, unread: 0, flying: 0, pinned: false, at: Date.now() - 6e5, keyChanged: false, line: 'Ada: Eight', people: [tom], typing: [], draft: false, again: false, who: 'right' }, { id: 'cht_3', kind: 'group', name: 'Old crew', avatar: null, unread: 0, flying: 0, pinned: false, at: Date.now() - 9e6, keyChanged: false, line: 'Ada left', people: [tom], typing: [], draft: false, again: false, who: 'right', over: 'left' }]);
    export const caughtUp = none, again = none, ask = async (w) => ({ state: w.account === 'acc_ada' ? 'friends' : 'asked' }), answer = async (id, yes) => { if (yes) asks.value = asks.value.filter((a) => a.id !== id); }, block = none, end = none, leave = none, allOf = () => [], drawnOnce = () => false, fileOf = none, openOnce = none, usePhoto = () => null, blocked = async () => [{ account: 'acc_sam', name: 'Sam Hill' }], isTheirs = async (account, key) => account === 'acc_tom' && key === '${TOMS}', search = async (q) => [{ token: 't', chatId: 'cht_1', title: 'Tom Reyes', sub: q, at: 1, msg: 'msg_1', marks: [] }];`,
};
const pretend: Plugin = { name: 'pretend', setup(b) { b.onLoad({ filter: /app[\\/]src[\\/].*\.tsx?$/ }, ({ path }) => { const contents = PRETEND[path.slice(src.length + 1).replaceAll('\\', '/')]; return contents ? { loader: path.endsWith('x') ? 'tsx' : 'ts', resolveDir: join(path, '..'), contents: filled(path, contents) } : null; }); } };
/** The older InFlite's client, as much of it as this needs. It tells the page's server what it's asked to keep. */
const CORE = `const say = (topic, data) => postMessage({ t: 'patch', topic, data }), tom = { id: 'f1', handle: 'tom', name: 'Tom Reyes', avatar: null, online: true, lastSeen: null, keyChanged: false, verified: false, blocked: false };
  onmessage = ({ data: { id, m, a } }) => { let v = { ok: true };
    if (m === 'sendText' || m === 'sendBlob') return void setTimeout(async () => { const no = a[1] === 'No'; await fetch('/kept?' + encodeURIComponent(no ? 'refused' : 'sent ' + (a[2] === 'voice' ? 'a recording' : a[1]))); postMessage(no ? { id, ok: false, said: 'Not just now.' } : { id, ok: true, v: { id: 'm9' } }); }, 2500);
    if (m === 'hello') v = { protocol: 1 }; else if (m === 'start') { say('me', { id: 'g1', name: 'Maya Lind', handle: 'maya', avatar: null, pigeons: false }); say('friends', [tom]); say('groups', []); say('rows', [{ id: 'f1', kind: 'friend', name: 'Tom Reyes', avatar: null, unread: 0, flying: 0, pinned: false, at: 1e12, keyChanged: false, line: 'Did you find the lamp oil?' }]); say('state', { state: 'ready' }); }
    else if (m === 'open') { v = { id: a[0], kind: 'friend', msgs: [{ id: 'm1', from: 'f1', at: 1e12, kind: 'text', text: 'Did you find the lamp oil?', reactions: {}, read: false, delivered: true, recalled: false }], older: false }; say('chat:' + a[0], v); } else if (m === 'draft') void fetch('/kept?' + encodeURIComponent(a[1]));
    postMessage({ id, ok: true, v }); };`;
const ENTRY = `import { at, go } from './app/src/router.ts'; import { home, homeIs } from './app/src/chat/home.ts'; import { kept, me, signedOut, state } from './app/src/data.ts'; let chat;
  globalThis.door = { go, homeIs, get path() { return at.value.path; }, get home() { return home.value; }, who: () => state.value === 'opening' ? undefined : me.value?.name ?? 'nobody', signedOut, get standing() { return chat?.standing.value; }, get rows() { return chat?.rows.value?.map((r) => r.name) ?? null; },
    async asked() { chat ??= await import('./app/src/chat.ts'); return JSON.stringify([await chat.befriendAccount('acc_tom'), await chat.befriendAccount('acc_ada'), (await chat.blockedNow())[0], (await chat.searchChats('quay')).length, await chat.ask('sync').catch((e) => e.message), chat.groups.value]); },
    async known(account) { return (await (await import('./app/src/session.ts')).keyOf(account)).known; },
    async seed() { await kept.set('chat', { id: 'g1' }); await new Promise((ok, no) => { const r = indexedDB.open('inflight', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = no; r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); t.objectStore('kv').put({ token: 't', me: { id: 'g1' }, priv: {}, pub: {} }, 'session'); t.oncomplete = () => { r.result.close(); ok(); }; }; }); } };
  await import('./app/src/main.tsx'); chat = await import('./app/src/chat.ts');`;

let b: Browser, files: Map<string, Uint8Array>, html = ''; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'door-'));
before(async () => {
  const [js, css] = await Promise.all([
    build({ absWorkingDir: root, stdin: { contents: ENTRY, resolveDir: root, loader: 'ts' }, bundle: true, splitting: true, format: 'esm', target: 'es2022', jsx: 'automatic', jsxImportSource: 'preact', define: { INFLITE_ALONE: '""', INFLITE_VERSION: '"0"' }, outdir: '/a', chunkNames: '[name]-[hash]', write: false, plugins: [facts, pretend], external: ['/hive/*', '/chats/*', '/gen1/*'], logLevel: 'error' }),
    build({ stdin: styles(), bundle: true, write: false, logLevel: 'error' })]);
  files = new Map(js.outputFiles.map((f) => [f.path, f.contents])); html = `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>InFlite</title><style>${css.outputFiles[0]!.text}</style></head><body><div id="app"></div><script type="module" src="/a/stdin.js"></script></body></html>`;
  b = await launch();
}, { timeout: 90_000 });
after(async () => { await b?.close(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const MAYA = { account: 'acc_maya', name: 'Maya Lind', role: 'member', email: null, zone: 'Europe/London', home: null, theme: 'auto', morning: null, pinned: [], has: { password: false, passkeys: 1, recovery: true, trusted: 0, gen1: true }, epoch: 1, fresh: false, created: '2026-12-01T09:00:00Z' };
/** What InFlite says while a page is open. `home`: null, it doesn't answer. */
interface Says { home: 'gen1' | 'here' | null; who: object | null; down: boolean; kept: string[]; urls: string[]; asked: number; stuck?: RegExp }
/** Someone at an address, with chats there or here. The older client's been used on this device before, so that it starts from what it kept. */
async function at(path: string, o: { made?: string[]; home?: Says['home']; who?: object | null; phone?: boolean; stuck?: RegExp } = {}) {
  const says: Says = { home: o.home === undefined ? 'gen1' : o.home, who: o.who === null ? null : { ...MAYA, ...o.who }, down: false, kept: [], urls: [], asked: 0, stuck: o.stuck }, errors: string[] = []; let ws: WebSocketRoute | undefined;
  const c = await b.newContext({ viewport: o.phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, locale: 'en-GB', timezoneId: 'Europe/London', serviceWorkers: 'block' });
  const no = (status: number, code: string, message: string) => ({ status, contentType: 'application/json', body: JSON.stringify({ error: { code, message, request: 'r' } }) }), json = (x: unknown) => ({ contentType: 'application/json', body: JSON.stringify(x) });
  await c.route('**/*', (r) => { const u = new URL(r.request().url()); says.urls.push(r.request().url()); if (u.origin !== HOME || says.stuck?.test(u.pathname)) return r.abort(); const f = files.get(u.pathname);
    if (f) return r.fulfill({ contentType: 'text/javascript', body: Buffer.from(f) }); if (u.pathname === '/chats/roof/core.js') return r.fulfill({ contentType: 'text/javascript', body: CORE }); if (u.pathname === '/kept') { says.kept.push(decodeURIComponent(u.search.slice(1))); return r.fulfill(json({})); }
    if (!u.pathname.startsWith('/v2/')) return r.fulfill({ contentType: 'text/html', body: html }); if (says.down) return r.abort();
    if (u.pathname === '/v2/me') return r.fulfill(says.who ? json(says.who) : no(401, 'signed_out', 'Sign in to go on.')); if (u.pathname === '/v2/chats/me') { says.asked++; return r.fulfill(says.home ? json({ home: says.home, me: {} }) : no(503, 'busy', 'Try again in a minute.')); }
    if (u.pathname.startsWith('/v2/keys/of/')) return r.fulfill(json({ account: u.pathname.slice(12), name: 'Tom Reyes', keys: { box: TOMS, sign: 'x' } })); const answers: Record<string, unknown> = { '/v2/spaces': { spaces: [] }, '/v2/connections': { connections: [] }, '/v2/people': { people: [], shared: [] }, '/v2/mail': { threads: [], next: null } }; const a = answers[u.pathname]; return r.fulfill(a ? json(a) : no(503, 'busy', 'Try again in a minute.')); });
  await c.routeWebSocket('**/*', (w) => { ws = w; }); await c.addInitScript((m) => { (globalThis as { made?: string[] }).made = m; }, o.made ?? []);
  const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(e.message)); const ready = () => p.waitForFunction(() => !!globalThis.door && door.who() !== undefined);
  if (says.who) { await p.goto(`${HOME}/settings`); await ready(); await p.evaluate(() => door.seed()); says.urls.length = says.asked = 0; } await p.goto(HOME + path); await ready();
  return Object.assign(p, { says, errors, tell: (kind = 'chat') => ws!.send(JSON.stringify({ t: 'changed', kind })), again: async () => { await p.reload(); await ready(); } });
}
const pane = (p: Page) => p.locator('#pane'), workers = async (p: Page, n: number) => { for (let i = 0; i < 60 && p.workers().length !== n; i++) await new Promise((r) => setTimeout(r, 100)); assert.equal(p.workers().length, n, 'the older client’s'); };

test('an open chat changes over where it is, and back, and only one of the two is ever at work', { timeout: 60_000 }, async () => {
  const p = await at('/people/chat/f1', { made: ['chat'] }); await pane(p).getByText('Did you find the lamp oil?').waitFor(); await workers(p, 1); await p.evaluate(() => { door.same = true; });
  // (told as they write: what's in the box isn't lost with it)
  await pane(p).getByLabel('Message Tom').fill('Not yet, but'); p.says.home = 'here'; p.tell(); await pane(p).getByText('f1 open').waitFor(); await workers(p, 0); assert.deepEqual(p.says.kept, ['Not yet, but']); assert.equal(await p.evaluate(() => door.same), true, 'nothing was loaded again');
  await p.waitForFunction(() => door.standing === 'ready' && door.rows?.join() === 'Tom Reyes,Sunday riders,Old crew'); const main = p.locator('#main'); await main.getByText('See you at the quay').waitFor(); await main.getByText('Ada: Eight').waitFor(); const yes = main.getByRole('button', { name: 'Chat with Ada Bell', exact: true }); await yes.click(); await yes.waitFor({ state: 'detached' }); assert.equal(await main.getByText('Did you find the lamp oil?').count(), 0);
  await p.evaluate(() => door.go('/people')); assert.deepEqual((await lookAt(p, 'wide', 'people-here', out)).wrong, []);
  assert.deepEqual(JSON.parse(await p.evaluate(() => door.asked())), ['Asked. You can chat once they say yes.', 'You can chat now.', { id: 'acc_sam', handle: '', name: 'Sam Hill' }, 1, 'That can’t be done from here now that chats have moved. Open the chat itself.', [{ id: 'cht_2', name: 'Sunday riders', members: [{ id: 'acc_tom', name: 'Tom Reyes' }], muted: false }]]);
  assert.deepEqual(await p.evaluate(async () => [await door.known('acc_tom'), await door.known('acc_ada')]), [true, false], 'whose key it is, Chat here says');
  // (gone back from: the client here hears it first)
  await p.evaluate(() => door.go('/people/chat/f1')); await pane(p).getByText('f1 open').waitFor(); await p.evaluate(() => door.homeIs('gen1')); await pane(p).getByText('Did you find the lamp oil?').waitFor(); await workers(p, 1); await p.waitForFunction(() => door.rows?.join() === 'Tom Reyes'); assert.deepEqual(p.errors, []);
});
test('what’s being sent as chats move still goes, and what’s refused is back in the box', { timeout: 60_000 }, async () => {
  const p = await at('/people/chat/f1', { made: ['chat'] }), box = pane(p).getByLabel('Message Tom'), sent = (t: string) => assert.ok(p.says.kept.includes(t), `${t}: ${p.says.kept.join()}`); await box.fill('Yes, two bottles'); await box.press('Enter'); await pane(p).getByText('Sending').waitFor();
  // (something else about them has changed, chats move, go back and move again: it's one client all along)
  p.says.who = { ...MAYA, name: 'Maya L' }; p.says.home = 'here'; p.tell('account'); await p.waitForFunction(() => door.who() === 'Maya L'); p.tell(); await p.waitForFunction(() => door.home === 'here'); assert.equal(await pane(p).getByText('f1 open').count(), 0, 'it’s still what’s open'); await p.evaluate(() => { door.homeIs('gen1'); }); await p.evaluate(() => { door.homeIs('here'); });
  await pane(p).getByText('f1 open').waitFor(); sent('sent Yes, two bottles'); await workers(p, 0);
  // (they've gone somewhere else by the time it moves, so there's no screen to wait for)
  await p.evaluate(() => { door.homeIs('gen1'); }); await box.fill('And the lamp'); await box.press('Enter'); await pane(p).getByText('Sending').waitFor(); await p.evaluate(() => { door.go('/library'); door.homeIs('here'); }); await workers(p, 0); sent('sent And the lamp');
  await p.evaluate(() => { door.homeIs('gen1'); door.go('/people/chat/f1'); }); await box.fill('No'); await box.press('Enter'); await pane(p).getByText('Sending').waitFor(); await p.evaluate(() => { door.homeIs('here'); }); await pane(p).getByText('f1 open').waitFor(); await workers(p, 0); assert.deepEqual(p.says.kept.slice(-2), ['refused', 'No'], 'what was written is kept, to be brought across'); assert.deepEqual(p.errors, []);
});
test('a recording that’s being made as chats move is finished, and sent', { timeout: 60_000 }, async () => {
  const p = await at('/people/chat/f1', { made: ['chat'] }); await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { const c = new AudioContext(), o = c.createOscillator(), to = c.createMediaStreamDestination(); o.connect(to); o.start(); await c.resume(); return to.stream; }; });
  await pane(p).getByRole('button', { name: 'Send something else' }).click(); await pane(p).getByRole('button', { name: 'Record' }).click(); await pane(p).getByText('Recording, 0:01').waitFor(); p.says.home = 'here'; p.tell(); await p.waitForFunction(() => door.home === 'here'); await pane(p).getByText('Recording, 0:04').waitFor(); await pane(p).getByRole('button', { name: 'Send it' }).click(); await pane(p).getByText('Sending your recording').waitFor();
  await pane(p).getByText('f1 open').waitFor(); assert.ok(p.says.kept.includes('sent a recording')); await workers(p, 0); assert.deepEqual(p.errors, []);
});
test('what this device was last told is what opens, with no connection, and the older client isn’t started', { timeout: 60_000 }, async () => {
  const p = await at('/people/chat/cht_1', { made: ['chat'], home: 'here' }); await pane(p).getByText('cht_1 open').waitFor(); p.says.down = true; await p.again(); await pane(p).getByText('cht_1 open').waitFor(); await p.waitForFunction(() => door.rows?.length === 3); assert.deepEqual([p.workers().length, await p.evaluate(() => door.home)], [0, 'here']);
  assert.ok(!p.says.urls.some((u) => /\/chats\/roof|\/api\/pigeon/.test(u)), 'nothing was asked of the older InFlite'); assert.deepEqual(p.errors, []);
});
test('when InFlite can’t say, chats are where they’ve always been', { timeout: 40_000 }, async () => {
  const p = await at('/people/chat/f1', { home: null }); await pane(p).getByText('Did you find the lamp oil?').waitFor(); assert.equal(p.says.asked, 1); assert.deepEqual(p.errors, []);
});
test('a chat’s screen is fetched before it’s wanted, and the new one as soon as chats move', { timeout: 40_000 }, async () => {
  const p = await at('/people', { made: ['chat'], stuck: /^\/chats\// }), its = [...files].find(([, f]) => Buffer.from(f).includes('"The new one"'))![0], old = [...files].find(([, f]) => Buffer.from(f).includes('More about this chat'))![0], had = async (f: string) => { for (let i = 0; i < 80; i++) { if (p.says.urls.some((u) => u.endsWith(f))) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  await p.evaluate(() => door.go('/library')); assert.ok(await had(old)); assert.ok(!p.says.urls.some((u) => u.endsWith(its)), 'only the one that’s theirs'); p.says.home = 'here'; p.tell(); assert.ok(await had(its)); assert.deepEqual(p.errors, []);
});
test('until its screens are made a chat here says there’s nothing at that address, and one that can’t be fetched can be tried again', { timeout: 60_000 }, async () => {
  const p = await at('/people/chat/cht_1', { home: 'here' }); await pane(p).getByText('There’s nothing at that address').waitFor(); assert.deepEqual(p.errors, []);
  const its = [...files].find(([, f]) => Buffer.from(f).includes('"The new one"'))![0], q = await at('/people', { made: ['chat'], home: 'here', stuck: new RegExp(its.replaceAll('.', '\\.')) }); await q.evaluate(() => door.go('/people/chat/cht_1')); await pane(q).getByRole('button', { name: 'Try again' }).waitFor(); q.says.stuck = undefined; await pane(q).getByRole('button', { name: 'Try again' }).click(); await pane(q).getByText('cht_1 open').waitFor(); assert.equal(await q.evaluate(() => door.path), '/people/chat/cht_1'); assert.deepEqual(q.errors, []);
});
for (const phone of [true, false]) test(`back from what’s about a chat is the chat, and then the list (${phone ? 'phone' : 'wide'})`, { timeout: 40_000 }, async () => {
  const p = await at('/people', { made: ['chat'], home: 'here', phone }), back = () => phone ? p.getByRole('button', { name: 'Back' }).click() : p.keyboard.press('Escape'), is = (path: string) => p.waitForFunction((x) => location.pathname === x, path);
  await p.locator('#main').getByRole('link', { name: 'Tom Reyes' }).click(); await pane(p).getByRole('link', { name: 'Details' }).click(); await pane(p).getByText('cht_1 about').waitFor(); if (!phone) assert.equal(await p.locator('#main .i-li[data-on]', { hasText: 'Tom Reyes' }).count(), 1, 'the chat’s still marked in the list'); await back(); await is('/people/chat/cht_1'); await pane(p).getByText('cht_1 open').waitFor(); await back(); await is('/people'); await pane(p).waitFor({ state: 'detached' });
  await p.goto(`${HOME}/people/group/cht_2/about`); await pane(p).getByText('cht_2 about').waitFor(); await back(); await pane(p).getByText('cht_2 open').waitFor(); await back(); await is('/people'); assert.deepEqual(p.errors, []);
});
test('the code in a link to chat is never in anything asked for, and is still there once they’ve been shown the way in', { timeout: 60_000 }, async () => {
  const p = await at('/people/ask#k3yk3yk3yk3yk3yk3yk3y', { home: 'here' }); await pane(p).getByText('There’s nothing at that address').waitFor();
  const q = await at('/people/ask#k3yk3yk3yk3yk3yk3yk3y', { made: ['ask'], home: 'here' }); await pane(q).getByText('code k3yk3yk3yk3yk3yk3yk3y').waitFor(); assert.equal(new URL(q.url()).hash, '#k3yk3yk3yk3yk3yk3yk3y');
  const out = await at('/people/ask#k3yk3yk3yk3yk3yk3yk3y', { made: ['ask'], home: 'here', who: null }); await out.getByRole('heading', { name: 'Sign in' }).or(out.getByRole('button', { name: /passkey/ })).first().waitFor(); assert.equal(new URL(out.url()).hash, '#k3yk3yk3yk3yk3yk3yk3y', 'kept in the address until they start'); assert.equal(out.says.asked, 0, 'nobody’s chats are asked about');
  for (const x of [p, q, out]) { assert.ok(!x.says.urls.some((u) => u.includes('k3y')), 'in no address that was asked for'); assert.ok(!(await x.title()).includes('k3y')); assert.deepEqual(x.errors, []); }
});
test('Chats is a part of Settings once it’s made, for a guest too', { timeout: 40_000 }, async () => {
  const rows = (p: Page) => p.locator('#main .i-li .i-open').allTextContents(), p = await at('/settings/chats'); await p.getByText('That setting isn’t here').waitFor(); assert.ok(!(await rows(p)).includes('Chats')); await p.evaluate(() => door.go('/settings/reports')); await p.waitForFunction(() => door.path === '/settings/reports'); await p.getByText('That setting isn’t here').waitFor(); // (what people report is with what’s running, for whoever runs it)
  const q = await at('/settings/chats', { made: ['settings'], who: { role: 'guest' }, home: 'here' }); await q.getByText('Read receipts').waitFor(); assert.ok((await rows(q)).includes('Chats')); assert.deepEqual((await lookAt(q, 'wide', 'settings-chats', out)).wrong, []); assert.deepEqual([...p.errors, ...q.errors], []);
});
test('signing out leaves neither side at work, nor anything of theirs on the screen', { timeout: 40_000 }, async () => {
  const p = await at('/people/chat/f1'); await pane(p).getByText('Did you find the lamp oil?').waitFor(); p.says.who = null; await p.evaluate(() => door.signedOut()); await workers(p, 0); await p.waitForFunction(() => door.home === null && door.rows === null && door.standing === 'opening'); assert.equal(await p.getByText('Did you find the lamp oil?').count(), 0); assert.deepEqual(p.errors, []);
});
