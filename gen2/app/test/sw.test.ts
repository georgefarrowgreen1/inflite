// public/sw.js as it runs, with a pretend network, pretend caches and pretend pages: what it answers for Astra's files and for a kept map's engine, and how
// it takes over from the first generation's at inflite.ai and lets go again.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path'; import { createContext, runInContext } from 'node:vm';
import { caches, had } from './caches.ts';

const filled = (app: string, first: string, chat: string) => readFileSync(join(import.meta.dirname, '../public/sw.js'), 'utf8').replace("'__VERSION__'", '"two"').replace("'__APP__'", JSON.stringify(app)).replace("'__FIRST__'", first).replace("'__CHAT__'", JSON.stringify(chat)).replace('__FILES__', '["/","/assets/app-ABCDEFGH.js"]'), WX = 'https://weather.inflite.ai'
const src = filled('InFlite', '/^(inflite-shell-set-|today-app-|roof-)/', '/chat.js'), itself = filled('Weather', '/^wx-/', ''), A = '/assets/astra';
interface Win { id: string; frameType?: string; focused?: boolean; visibilityState?: string }
/** `again`: with what the last one kept, as when a browser has stopped it and starts it again. `at`: the address it's at. `wins`: the pages open there; one leaves the list as it's closed. */
function worker(net: (path: string) => Response | Promise<Response>, at = 'https://2.inflite.ai', wins: Win[] = [], again = false) {
  if (!again) had.clear(); const hear: Record<string, (e: object) => void> = {}, asked: string[] = [], fetch = async (r: string | { url: string }, o?: { body?: string }) => { const p = new URL(typeof r === 'string' ? r : r.url, at).pathname; asked.push(p); if (o?.body) sent.push([p, JSON.parse(o.body)]); return net(p); }, sent: [string, unknown][] = []; let skipped = 0, badge = 3;
  const heard: [string, unknown][] = [], shown: { title: string; body?: string; tag?: string; silent?: boolean; data: { url: string } }[] = [], opened: string[] = [], reg = { active: {} as object | null, waiting: null as object | null, on: true, unregister: async () => { reg.on = false; return true; }, showNotification: async (title: string, o: object) => { shown.push({ title, ...o } as never); } };
  const page = (w: Win) => ({ frameType: 'top-level', focused: false, visibilityState: 'visible', ...w, postMessage: (d: unknown) => { heard.push([w.id, structuredClone(d)]); }, focus: async () => {} });
  const self: Record<string, unknown> = { addEventListener: (t: string, f: (e: object) => void) => { hear[t] = f; }, skipWaiting: async () => { skipped++; }, registration: reg, clients: { claim: async () => {}, matchAll: async () => wins.map(page), openWindow: async (u: string) => { opened.push(u); } }, navigator: { onLine: true, clearAppBadge: async () => { badge = 0; } } };
  // (what reads a chat's notice has its own test, sw-chat.test.ts: here it's shown as it came)
  runInContext(at === WX ? itself : src, createContext({ self, importScripts: () => { self.chatNotice = async (m: unknown) => m; }, caches, fetch, URL, Set, Error, Array, Promise, Date, Object, String, Response, location: new URL(at), crypto, btoa, setTimeout: (f: () => void) => setTimeout(f, 0) }));
  // (what counts them has its own test as well, icon.test.ts)
  const counted: boolean[] = [], count = () => { self.iconNow = async (message: boolean) => { counted.push(message); }; Object.assign(self.navigator as object, { setAppBadge: async () => {} }); };
  const tell = async (t: string, e: object = {}) => { const all: Promise<unknown>[] = []; hear[t]!({ waitUntil: (p: Promise<unknown>) => { all.push(p); }, ...e }); for (const p of all) await p; };
  const ask = async (path: string, mode: string, isReloadNavigation = false) => {
    let a: Promise<Response> | null = null; const all: Promise<unknown>[] = []; hear.fetch!({ request: { method: 'GET', mode, url: at + path, isReloadNavigation }, resultingClientId: `new ${path}`, respondWith: (p: Promise<Response>) => { a = p; }, waitUntil: (p: Promise<unknown>) => { all.push(p); } });
    // (what's done after it's answered is only known once it is)
    // (sent on to the same address, a page is the network's once this has let go of it)
    let r = await (a as Promise<Response> | null); if (r?.status === 302) { assert.equal(r.headers.get('location'), at + path); assert.equal(reg.on, false); r = await net(path); } const said = r && await r.text(); for (const p of all) await p; return said;
  };
  /** Something shared from another app, or a form some page posted. `takes`: what the part that takes it in would say. */
  const share = async (path: string, { takes, mode = 'navigate' }: { takes?: () => Promise<string>; mode?: string } = {}) => { if (takes) self.takeShare = takes; let a: Promise<Response> | null = null; hear.fetch!({ request: { method: 'POST', mode, url: at + path }, respondWith: (p: Promise<Response>) => { a = p; }, waitUntil() {} }); const r = await (a as Promise<Response> | null); return r && [r.status, r.headers.get('location')?.replace(at, '')]; };
  return { share, self, counted, count, asked, sent, tell, heard, shown, opened, reg, wins, badge: () => badge, skipped: () => skipped, say: (data: unknown) => tell('message', { data }), get: (path: string) => ask(path, 'cors'), open: (path: string, again = false) => ask(path, 'navigate', again),
    /** Something said to it by one of the pages, and what it said back. */
    async from(id: string, data: object) { const said: unknown[] = []; await tell('message', { data, source: { id }, ports: [{ postMessage: (d: unknown) => { said.push(structuredClone(d)); } }] }); return said; },
    push: (m: unknown) => tell('push', { data: { json: () => { if (typeof m === 'string') throw new SyntaxError('no'); return m; } } }), async tap(n: { data?: unknown; title?: string; tag?: string }, action = '') { let shut = false; await tell('notificationclick', { action, notification: { ...n, close: () => { shut = true; } } }); assert.ok(shut); } };
}
const kept = () => [...had.get('inflite2-astra')?.keys() ?? []].map((u) => new URL(u).pathname).sort();

test('Astra is kept once it’s been opened, and then opens with no connection', async () => {
  let up = true; const w = worker((p) => { if (!up) throw new TypeError('no connection'); return new Response(`of ${p}`); }); assert.equal(await w.get(`${A}/index-AAAAAAAA.js`), `of ${A}/index-AAAAAAAA.js`); assert.deepEqual([...had.keys()], [], 'nothing’s kept, or made, by asking for one');
  await w.say({ t: 'astra', files: [`${A}/index-AAAAAAAA.js`, `${A}/scene-AAAAAAAA.js`] }); up = false; assert.equal(await w.get(`${A}/scene-AAAAAAAA.js`), `of ${A}/scene-AAAAAAAA.js`); await assert.rejects(w.get(`${A}/other-AAAAAAAA.js`));
});
test('a new version of it takes the old one’s place only when all of it is here', async () => {
  let broken = false; const w = worker((p) => broken && p.includes('scene') ? new Response('', { status: 503 }) : new Response(p)); await w.say({ t: 'astra', files: [`${A}/index-AAAAAAAA.js`, `${A}/coast-AAAAAAAA.webp`] });
  broken = true; const next = [`${A}/index-BBBBBBBB.js`, `${A}/scene-BBBBBBBB.js`, `${A}/coast-AAAAAAAA.webp`]; await w.say({ t: 'astra', files: next }); assert.ok(kept().includes(`${A}/index-AAAAAAAA.js`), 'the old one still opens');
  broken = false; w.asked.length = 0; await w.say({ t: 'astra', files: next }); assert.deepEqual(kept(), next.slice().sort()); assert.deepEqual(w.asked, [`${A}/scene-BBBBBBBB.js`], 'only what was missing is fetched');
});
test('it’s only ever Astra’s files that a page can have kept', async () => { const w = worker((p) => new Response(p)); for (const files of [['/v2/me', '/', `${A}/../../v2/me`, 'https://elsewhere.example/x.js', 7], [], 'x', undefined]) await w.say({ t: 'astra', files }); assert.deepEqual([...had.keys()], []); assert.deepEqual(w.asked, []); await w.say(null); assert.equal(w.skipped(), 0); await w.say({ t: 'now' }); assert.equal(w.skipped(), 1); });
test('a new version of InFlite leaves Astra and kept maps where they are', async () => {
  const w = worker((p) => new Response(p)); for (const n of ['inflite2-app-0', 'inflite2-app-1', 'inflite2-astra', 'inflite-maps', 'inflite2-hive']) await caches.open(n); await w.tell('install'); await w.tell('activate'); assert.deepEqual([...had.keys()].sort(), ['inflite-maps', 'inflite2-app-1', 'inflite2-app-two', 'inflite2-astra', 'inflite2-hive']);
  assert.ok(!w.asked.some((p) => p.startsWith(A)), 'nor does it fetch any of it');
});
test('the page that lets an app in is never one that was kept, unless there’s no connection', async () => {
  let up = true; const w = await settled((p) => { if (!up) throw new TypeError('no connection'); return html(`net ${p}`); }); assert.equal(await w.open('/settings'), OURS); assert.equal(await w.open('/apps/allow?client_id=x'), 'net /apps/allow'); up = false; assert.equal(await w.open('/apps/allow?client_id=x'), OURS);
});
test('what draws a map comes from the maps that were kept, then from InFlite', async () => {
  const w = worker((p) => new Response(`net ${p}`)), f = '/assets/radar-abcd1234/vendor/maplibre-gl.mjs'; assert.equal(await w.get(f), `net ${f}`); assert.deepEqual([...had.keys()], []); await (await caches.open('inflite-maps')).put(f, new Response('kept')); assert.equal(await w.get(f), 'kept'); assert.equal(await w.get('/assets/radar-ffff0000/worker.mjs'), 'net /assets/radar-ffff0000/worker.mjs');
  assert.equal(await w.get('/assets/other/x.js'), null, 'anything else is the browser’s to fetch'); assert.equal(await w.get('/v2/files/x'), null);
});

/* ---- at inflite.ai, where the first generation was ---- */
const HOME = 'https://inflite.ai', html = (t: string) => new Response(t, { headers: { 'content-type': 'text/html; charset=utf-8' } }), js = (t: string) => new Response(t, { headers: { 'content-type': 'text/javascript' } });
const OURS = '<!DOCTYPE html><html><head><meta name="inflite" content="2"></head><body>1</body></html>', THEIRS = '<!doctype html><html><title>The first one</title></html>';
/** InFlite 2 as it's kept on a device, and what's at the address now. */
async function settled(now: (path: string) => Response, at = HOME, wins: Win[] = []) { let net = (p: string) => p === '/' ? html(OURS) : js('inflite2-app-'); const w = worker((p) => net(p), at, wins); await w.tell('install'); await w.tell('activate'); w.asked.length = 0; net = now; return w; }
const files = () => [...had.keys()].filter((k) => k.startsWith('inflite2-app-'));

test('speaks 1.0’s two words', async () => {
  const w = worker((p) => new Response(p), HOME, [{ id: 'theirs' }]); await w.tell('install'); assert.equal(w.skipped(), 0, 'it never takes the place of the first generation’s by itself');
  assert.deepEqual(await w.from('theirs', { ifl: 'activate-shell', build: '2.5.1' }), [{ activating: true }]); assert.equal(w.skipped(), 1);
  assert.deepEqual(await w.from('theirs', { ifl: 'renew', build: '2.5.1' }), [{ ifl: 'renewed', build: '2.5.1' }], 'the number it asked for, or it wouldn’t open the new page');
  await w.say({ ifl: 'activate-shell' }).catch(() => {}); await w.say({ ifl: 'renew' }); await w.say({ ifl: 'sync' }); assert.deepEqual(await w.from('theirs', { ifl: 'something else' }), []);
});
test('other windows open: says so, and waits', async () => {
  const w = worker((p) => new Response(p), HOME, [{ id: 'one' }, { id: 'two' }]); assert.deepEqual(await w.from('one', { ifl: 'activate-shell', build: '2.5.1' }), [{ activating: false, reason: 'other-windows' }]); assert.equal(w.skipped(), 0);
  w.wins.pop(); w.wins.push({ id: 'framed', frameType: 'nested' }); assert.deepEqual(await w.from('one', { ifl: 'activate-shell', build: '2.5.1' }), [{ activating: true }], 'a page inside the page isn’t another window'); assert.equal(w.skipped(), 1);
});
test('what the first one kept to open from goes, with the number it put on the icon, and nothing anyone made does', async () => {
  const w = worker((p) => new Response(p), HOME); for (const n of ['inflite-shell-set-7.0.0', 'today-app-4', 'roof-weather-1', 'wx-3', 'inflite-maps', 'someone-elses']) await caches.open(n); await w.tell('install'); await w.tell('activate'); assert.deepEqual([...had.keys()].sort(), ['inflite-maps', 'inflite2-app-two', 'someone-elses', 'wx-3']); assert.equal(w.badge(), 0);
  const again = worker((p) => new Response(p), HOME); await again.tell('install'); await again.tell('activate'); assert.equal(again.badge(), 3, 'where it never was, the icon’s left alone');
});
test('/auth and /account come from the network', async () => {
  const w = await settled(() => html(THEIRS)); for (const p of ['/auth/', '/auth', '/auth/#reset=x', '/account/', '/account/security', '/api/session', '/hive/roof.html']) assert.equal(await w.open(p), null, p);
  for (const p of ['/', '/weather/', '/authors', '/accounts', '/hive/', '/hive']) assert.equal(await (await settled(() => html(OURS))).open(p), OURS, p);
});
const back = (p: string) => p === '/sw.js' ? js('self.first = 1') : html(THEIRS);
test('another page at `/`: clears itself and says so', async () => {
  const w = await settled(back, HOME, [{ id: 'a' }]); await caches.open('inflite-maps'); await caches.open('inflite2-hive'); assert.equal(files().length, 1);
  assert.equal(await w.open('/people'), OURS, 'what was opened opens'); assert.ok(w.heard.length); assert.ok(w.heard.every(([id, d]) => id === 'a' && (d as { t: string }).t === 'elsewhere'));
  // it may be in the middle of something, and want a file it hasn't opened yet
  assert.equal(await w.get('/assets/app-ABCDEFGH.js'), 'inflite2-app-'); assert.equal(w.reg.on, true);
  assert.equal(await w.open('/people'), THEIRS); assert.equal(w.reg.on, false); assert.equal(await w.open('/people'), THEIRS, 'nor is it sent round and round'); assert.deepEqual([...had.keys()].sort(), ['inflite-maps', 'inflite2-hive'], 'what someone chose to keep isn’t touched');
});
test('with two open, the first to go leaves the other its files', async () => {
  const w = await settled(back, HOME, [{ id: 'a' }, { id: 'riding' }]); await w.open('/'); assert.deepEqual([...new Set(w.heard.map(([id]) => id))], ['a', 'riding']); assert.equal(await w.open('/'), THEIRS); w.wins[0] = { id: 'new /' }; assert.equal(w.reg.on, true); assert.equal(files().length, 1);
  assert.equal(await w.open('/'), THEIRS); assert.equal(w.reg.on, false); assert.deepEqual(files(), []);
});
test('nor does a new tab take them from one that’s behind it, where someone may be in the middle of something', async () => {
  const w = await settled(back, HOME, [{ id: 'writing', visibilityState: 'hidden' }]); await w.open('/'); assert.equal(await w.open('/day'), THEIRS); assert.equal(w.reg.on, true); assert.equal(await w.get('/assets/app-ABCDEFGH.js'), 'inflite2-app-');
  assert.equal(await w.open('/', true), THEIRS, 'and it goes when that one opens again by itself'); assert.equal(w.reg.on, false); assert.deepEqual(files(), []);
});
test('once the last has gone nobody’s told again, or a page on its way would start over', async () => {
  const w = await settled(back, HOME, [{ id: 'a' }]), first = w.open('/'); while (!w.heard.length) await new Promise((ok) => setImmediate(ok)); assert.equal(await w.open('/'), THEIRS); const n = w.heard.length; await first; assert.ok(w.heard.length <= n + 1, `told ${w.heard.length - n} times more`);
});
test('given back and then this InFlite’s again before the last page went: it opens from here as it did', async () => {
  await (await settled(back, HOME, [{ id: 'a' }])).open('/'); let up = true; const w = worker((p) => { if (!up) throw new TypeError('no connection'); return p === '/sw.js' ? js('inflite2-app-') : html(OURS); }, HOME, [{ id: 'a' }], true);
  assert.equal(await w.open('/'), OURS); assert.equal(w.reg.on, true); up = false; assert.equal(await w.open('/day'), OURS, 'with no connection too'); assert.deepEqual(w.heard, []);
});
test('stopped half way, it goes on where it was; and a page the browser cleared isn’t a reason to go', async () => {
  await (await settled(back, HOME, [{ id: 'a' }])).open('/'); let w = worker(back, HOME, [{ id: 'a' }], true); assert.equal(await w.open('/day'), THEIRS); assert.equal(w.reg.on, false); assert.deepEqual(files(), []);
  await settled(back); await (await caches.open(files()[0]!)).delete('/'); w = worker((p) => p === '/sw.js' ? js('inflite2-app-') : html(OURS), HOME, [], true); assert.equal(await w.open('/day'), OURS); assert.equal(w.reg.on, true); assert.equal(files().length, 1);
  w = worker(() => { throw new TypeError('no connection'); }, HOME, [], true); await assert.rejects(w.open('/day')); assert.equal(w.reg.on, true); assert.equal(files().length, 1);
});
test('an app that’s only been put away and come back finds out as well', async () => {
  const w = await settled(back, HOME, [{ id: 'a' }]); await w.get('/v2/me'); assert.deepEqual(w.asked, [], 'nothing’s looked at while no other worker’s waiting'); assert.equal(w.reg.on, true);
  w.reg.waiting = {}; assert.equal(await w.get('/v2/me'), null); assert.deepEqual(w.heard[0], ['a', { t: 'elsewhere' }]); assert.equal(await w.open('/'), THEIRS); assert.equal(w.reg.on, false);
});
test('a new version of InFlite 2 waiting is no reason to go, and is only asked about now and then', async () => {
  const w = await settled((p) => p === '/' ? html(OURS.replace('1', '2')) : js('inflite2-app-')); w.reg.waiting = {}; for (let i = 0; i < 5; i++) await w.get('/v2/me'); assert.deepEqual(w.asked, ['/']); assert.equal(w.reg.on, true); assert.equal(await w.open('/'), OURS);
});
test('a 503 or no network at `/`: keeps going', async () => {
  const no: [string, (p: string) => Response][] = [['being updated', () => new Response('InFlite is being updated.', { status: 503 })], ['no connection', () => { throw new TypeError('no connection'); }], ['not all of a page', (p) => p === '/' ? html('<!doctype html><html><p>Half') : js('')], ['nothing', () => html('')], ['not a page', () => js('</html>')], ['a 404', () => new Response(THEIRS, { status: 404, headers: { 'content-type': 'text/html' } })],
    ['something in the way, that says the same of everything', () => html('<html><p>This network wants you to sign in.</p></html>')], ['their page, but our worker still there', (p) => p === '/' ? html(THEIRS) : js('inflite2-app-')], ['their page, and no worker', (p) => p === '/' ? html(THEIRS) : new Response('', { status: 503 })]];
  for (const [what, net] of no) { const w = await settled(net, HOME, [{ id: 'a' }]); for (let i = 0; i < 2; i++) assert.equal(await w.open('/'), OURS, what); assert.equal(w.reg.on, true, what); assert.deepEqual(w.heard, [], what); assert.equal(files().length, 1, what); }
});
test('at an address that was always this InFlite’s it never goes, or going back a release would turn everyone’s notifications off', async () => { for (const at of ['https://2.inflite.ai', 'https://2-next.inflite.ai']) { const w = await settled(back, at); await w.open('/'); assert.equal(w.reg.on, true); assert.equal(files().length, 1); } });

/* ---- what the first one's machines still send, until this device has asked for InFlite 2's ---- */
test('a push in 1.0’s shape is shown and opens the right place', async () => {
  const w = worker((p) => new Response(p), HOME), to = async (m: object) => { w.shown.length = w.opened.length = 0; await w.push({ title: 'T', body: 'B', tag: 't', owner: 'o', epoch: 1, ...m }); const [n] = w.shown; assert.equal(n!.title, 'T'); assert.equal(n!.body, 'B'); assert.equal(n!.tag, 't'); await w.tap(n!); return w.opened[0]; };
  for (const [app, url, here] of [['chat', '/pigeon/#open=u1', '/pigeon/#open=u1'], ['chat', 'https://chat.inflite.ai/pigeon/#open=u1', '/chats/#open=u1'], ['chat', 'https://chat.inflite.ai/#requests', '/chats/#requests'], ['weather', './?lat=51.5&lon=-0.1&name=London', '/weather/?lat=51.5&lon=-0.1&name=London'], ['weather', 'https://weather.inflite.ai/#warnings', '/weather/#warnings'],
    ['markets', './#s=TSCO', '/markets/#s=TSCO'], ['finance', './', '/markets/'], ['fitness', './#companion', '/fitness/#companion'], ['fitness', 'https://fitness.inflite.ai/#act=9', '/fitness/#act=9'], ['mail', '/mail/#thread=a1', '/mail/#thread=a1'], ['mail', 'https://email.inflite.ai/#thread=a1', '/mail/#thread=a1'], ['hive', '/hive/#ride-watch', '/hive/#ride-watch'],
    ['today', '/#you=action-1', '/#you=action-1'], ['today', '/', '/'], [undefined, '/chats/#open=u1', '/chats/#open=u1'], ['mail', undefined, '/mail/'], ['account', 'https://account.inflite.ai/#admin=1', '/'], ['constructor', './x', '/x'], ['chat', 'https://elsewhere.example/#open=u1', '/'], ['chat', 'https://chat.inflite.ai.example/', '/'], ['chat', 'javascript:alert(1)', '/'], ['today', '/auth/#reset=x', '/'], ['today', '/api/x', '/'], ['weather', 7, '/weather/']] as const) assert.equal(await to({ app, url }), here, `${app} ${url}`);
  // (one of ours, and one that's nothing anyone knows)
  assert.equal(await to({ url: '/people/chat/cht_1' }), '/people/chat/cht_1'); await w.push('not json'); assert.equal(w.shown.at(-1)!.title, 'InFlite'); assert.equal(w.shown.at(-1)!.data.url, '/');
});
test('and one that was already there when the address changed hands', async () => {
  const w = worker((p) => new Response(p), HOME), n = { title: 'Lunch ride', body: 'A good one', tag: 'fit-1', data: { owner: 'o', epoch: 1, id: 'n1', app: 'fitness', url: './#act=9' } }; await w.tap(n); assert.deepEqual(w.opened, ['/fitness/#act=9']);
  w.wins.push({ id: 'a' }); await w.tap(n); assert.deepEqual(w.heard, [['a', { t: 'go', url: '/fitness/#act=9' }]]); w.heard.length = 0;
  // (the two buttons it had)
  await w.tap(n, 'seen'); assert.deepEqual([w.opened.length, w.heard.length, w.shown.length], [1, 0, 0]); await w.tap(n, 'later'); assert.deepEqual([w.opened.length, w.heard.length], [1, 0]); assert.equal(w.shown[0]!.title, 'Lunch ride'); assert.equal(w.shown[0]!.silent, true); await w.tap(w.shown[0]!); assert.deepEqual(w.heard, [['a', { t: 'go', url: '/fitness/#act=9' }]], 'put off, it’s still there to open');
});

/* ---- at weather.inflite.ai, by itself ---- */
test('by itself, it’s Weather’s: what the older Weather kept goes, and nothing of a chat’s is wanted', async () => {
  const w = worker((p) => new Response(p), WX); for (const n of ['wx-3.2.1', 'wx-tiles', 'roof-weather-1', 'inflite-maps']) await caches.open(n); await w.tell('install'); await w.tell('activate'); assert.deepEqual([...had.keys()].sort(), ['inflite-maps', 'inflite2-app-two', 'roof-weather-1']); assert.ok(!w.asked.includes('/chat.js'));
  await w.push('not json'); assert.equal(w.shown[0]!.title, 'Weather');
});
test('by itself, the page kept there learns that InFlite is at another address now, with no new version', async () => {
  let home = 'https://2.inflite.ai', more = ''; const page = () => `<!doctype html><html><head><meta name="inflite" content="2"><meta name="inflite-alone" content="weather" data-home="${home}">${more}</head></html>`, w = worker((p) => new Response(p === '/' ? page() : 'x', { headers: { 'content-type': 'text/html' } }), WX), first = page();
  await w.tell('install'); await w.tell('activate'); assert.equal(await w.open('/'), first); home = 'https://inflite.ai'; assert.equal(await w.open('/'), first, 'this once'); assert.equal(await w.open('/'), page(), 'and it’s right from the next'); const known = page(); more = '<b>another version</b>'; await w.open('/'); assert.equal(await w.open('/'), known, 'a different page still waits for its own version');
});
test('with the older Weather open there it takes over by itself, as that page waits for: it never says when', async () => {
  const w = worker((p) => new Response(p), WX, [{ id: 'theirs' }]); w.reg.active = {}; await caches.open('wx-3.2.1'); await w.tell('install'); assert.equal(w.skipped(), 1); await w.tell('activate');
  // and from then on it's as InFlite is: a new version of its own waits to be asked, whatever's kept beside it
  const next = worker((p) => new Response(p), WX, [{ id: 'ours' }], true); next.reg.active = {}; await caches.delete('inflite2-app-two'); await caches.open('inflite2-app-one'); await caches.open('wx-tint'); await next.tell('install'); assert.equal(next.skipped(), 0);
  const home = worker((p) => new Response(p), HOME, [{ id: 'theirs' }]); home.reg.active = {}; await caches.open('inflite-shell-set-7.0.0'); await home.tell('install'); assert.equal(home.skipped(), 0, 'InFlite’s older one asks for it');
});
test('a notice opens the right place in it, from this InFlite or from the older Weather', async () => {
  const w = worker((p) => new Response(p), WX), to = async (m: object) => { w.shown.length = w.opened.length = 0; await w.push({ title: 'T', ...m }); await w.tap(w.shown[0]!); return w.opened[0]; };
  for (const [app, url, here] of [[undefined, '/weather/map?lat=51.5&lon=-0.1', '/weather/map?lat=51.5&lon=-0.1'], ['weather', './#warnings', '/weather/#warnings'], ['weather', `${WX}/#warnings`, '/#warnings'], ['weather', `${WX}/weather/day/2026-12-26`, '/weather/day/2026-12-26'], [undefined, undefined, '/']]) assert.equal(await to({ app, url }), here, url);
});
test('given back to the older Weather, it lets go of itself', async () => { const w = await settled(back, WX, [{ id: 'a' }]); await w.open('/'); assert.equal(await w.open('/'), THEIRS); assert.equal(w.reg.on, false); assert.deepEqual(files(), []); });
const bytes = (s: string) => Uint8Array.from(Buffer.from(s, 'base64url')).buffer, OWN = 'BAAA', OTHER = 'BBBB';
/** What this browser's told things by, made with that key. */
const told = (w: Awaited<ReturnType<typeof settled>>, key: string) => { const of = (endpoint: string, k: ArrayBuffer) => ({ endpoint, options: { applicationServerKey: k }, toJSON: () => ({ endpoint }), unsubscribe: async () => { is.sub = null; return true; } }), is = { sub: of('https://push.example/was', bytes(key)) as ReturnType<typeof of> | null }; Object.assign(w.reg, { pushManager: { getSubscription: async () => is.sub, subscribe: async (o: { applicationServerKey: ArrayBuffer }) => is.sub = of('https://push.example/now', o.applicationServerKey) } }); return is; };
test('given back, an address of InFlite’s for notices ends with it, as the older page would take it for its own; one of the older one’s stays', async () => {
  for (const [key, ends] of [[OWN, true], [OTHER, false]] as const) for (const page of [[{ id: 'a' }], []]) { const w = await settled(back, WX, page), is = told(w, key); await (await caches.open('inflite2-device')).put('/key', new Response(OWN)); await w.open('/'); if (!page.length) await w.open('/'); assert.equal(is.sub === null, ends, `${key} ${page.length}`); }
});
test('the browser changes the address the older Weather had: that one’s given the new one, and InFlite isn’t', async () => {
  const w = await settled((p) => p === '/v2/push/key' ? Response.json({ key: OWN }) : Response.json({ ok: true }), WX), is = told(w, OTHER), was = is.sub; is.sub = null; await w.tell('pushsubscriptionchange', { oldSubscription: was }); assert.deepEqual(w.sent, [['/api/weather/move', { was: 'https://push.example/was', sub: { endpoint: 'https://push.example/now' } }]]); assert.equal(Buffer.from(is.sub!.options.applicationServerKey).toString('base64url'), OTHER);
});

/* ---- the number on the icon ---- */
const noted = async () => { await (await caches.open('inflite2-device')).put('/icon', new Response('{}')); await (await caches.open('inflite2-device')).put('/key', new Response('theirs')); };
test('the icon’s counted once what came has been shown, whatever it was, and only a message is said to be one', async () => {
  const w = worker(() => new Response('')); w.count(); await noted(); for (const url of ['/people/chat/cht_1', '/people/mail/thr_1', '/weather', 'https://elsewhere.example/people/chat/1']) await w.push({ title: 'A', url }); assert.deepEqual(w.counted, [true, true, false, false]); assert.equal(w.shown.length, 4);
  await w.tell('periodicsync', { tag: 'icon' }); await w.tell('periodicsync', { tag: 'another' }); assert.deepEqual(w.counted.slice(4), [false]);
});
test('not while a page is being looked at, which does it itself, and not where nobody’s asked for one', async () => {
  const w = worker(() => new Response(''), HOME, [{ id: 'a' }]); w.count(); await w.push({ title: 'A' }); assert.deepEqual(w.counted, [], 'there’s no note'); await noted(); await w.push({ title: 'A' }); assert.deepEqual(w.counted, []); w.wins[0] = { id: 'a', visibilityState: 'hidden' }; await w.push({ title: 'A' }); assert.deepEqual(w.counted, [false]);
  const no = worker(() => new Response('')); await noted(); await no.push({ title: 'A' }); assert.equal(no.shown.length, 1, 'a browser with no such thing'); const wx = worker(() => new Response(''), WX); wx.count(); await noted(); await wx.push({ title: 'Rain' }); assert.deepEqual(wx.counted, [], 'nor Weather by itself');
});
test('signed out, the number goes, with the note it was counted by', async () => {
  const w = worker(() => new Response('')); await noted(); w.reg.active = {}; Object.assign(w.reg, { getNotifications: async () => [] }); await w.say({ t: 'read', chats: ['a'] }); assert.equal(w.badge(), 3); await w.say({ t: 'out' }); assert.equal(w.badge(), 0); assert.deepEqual([...had.get('inflite2-device')!.keys()].map((u) => new URL(u).pathname), ['/key']);
  const none = worker(() => new Response('')); Object.assign(none.reg, { getNotifications: async () => [] }); await none.say({ t: 'out' }); assert.deepEqual([...had.keys()], [], 'and nothing’s made for it');
});
test('the address given back to the first InFlite, whose number is its own', async () => { const w = await settled(back, HOME, [{ id: 'a' }]); await w.open('/'); assert.equal(w.badge(), 0); });

/* ---- shared from another app (what takes it in has its own test, share.test.ts) ---- */
test('what’s shared from another app is answered here, never sent on, and the address says what became of it', async () => {
  const w = worker(() => new Response('')); for (const is of ['here', 'out', 'full']) assert.deepEqual(await w.share('/share', { takes: async () => is }), [303, `/?share=${is}`]); assert.deepEqual(await w.share('/share?x=1', { takes: async () => { throw new Error('no'); } }), [303, '/?share=lost']); assert.deepEqual(w.asked, []);
  assert.equal(await w.share('/v2/files'), null, 'anything else that’s posted is the browser’s to send'); assert.equal(await w.share('/share', { mode: 'cors' }), null); assert.equal(await w.share('/share/x'), null);
  assert.equal(await worker(() => new Response(''), WX).share('/share', { takes: async () => 'here' }), null, 'Weather by itself has none of it');
});
test('the address given back to the first InFlite, what was shared goes too', async () => { const w = await settled(back, HOME, [{ id: 'a' }]); await caches.open('inflite2-shared'); await w.open('/'); assert.ok(!had.has('inflite2-shared')); });
test('what was shared stays through a new version, goes when they sign out, and is looked at whenever this wakes', async () => {
  const w = worker((p) => new Response(p)); let tidied = 0; w.self.tidyShare = async () => { tidied++; }; await w.push({ title: 'A' }); assert.equal(tidied, 0, 'there’s nothing'); await caches.open('inflite2-shared'); await w.push({ title: 'A' }); await w.tell('periodicsync', { tag: 'icon' }); assert.equal(tidied, 2);
  await w.tell('install'); await w.tell('activate'); assert.ok(had.has('inflite2-shared')); Object.assign(w.reg, { getNotifications: async () => [] }); await w.say({ t: 'out' }); assert.ok(!had.has('inflite2-shared'));
});
