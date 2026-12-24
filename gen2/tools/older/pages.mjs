// The first InFlite's pages, as far as giving its addresses to InFlite 2 needs them practised with: one that updates itself with its own code, over a worker
// that answers as its own did; the pages that stay with it; and a page at each older app's address. Each fills the browser it's open in with what people's
// have in them, kept by the first InFlite's own code (gather.mjs, first). None of it looks like it: what's practised is what happens to it.
import { HOMES, PRACTICE } from '../doors.mjs';
import { build, own, updates } from './dist/first.mjs';
import { json } from './index.mjs';

const HOME = HOMES.next, OF = Object.fromEntries(Object.entries(PRACTICE).filter(([k]) => k !== 'home').map(([k, d]) => [d.wide[0][0].split('/')[0], k])), NAMES = { weather: 'Weather', mail: 'Mail', chat: 'Chat', fitness: 'Fitness' };
// (sent again since, it has a number of its own, as it would)
const now = (state) => build.replace(/\d+$/, (n) => Number(n) + (state.get('sent') ?? 0));

/* ---- what runs in the page ---- */
const SAY = `const $ = (id) => document.getElementById(id), say = (...l) => { $('out').textContent = l.join('\\n'); }, doing = (id, f) => { const b = $(id); if (b) b.onclick = async () => { b.disabled = true; say('…'); try { await f(); } catch (e) { say(e.message); } b.disabled = false; }; };
const base = (name, make, f) => new Promise((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => make(r.result); r.onerror = () => no(r.error); r.onsuccess = () => { const d = r.result, t = d.transaction([...d.objectStoreNames], 'readwrite'), q = f(t); t.oncomplete = () => { d.close(); ok(q?.result); }; t.onabort = () => { d.close(); no(t.error); }; }; });
const kept = (f) => (name, store, o) => base(name, (d) => { const s = d.createObjectStore(store, o); if (o) s.createIndex('owner', 'owner'); }, (t) => f(t.objectStore(store)));
// (with no connection, whoever it last was, as the first InFlite's own had it)
const me = async () => { try { const r = await fetch('/api/session', { cache: 'no-store' }), is = r.ok ? await r.json() : { signedIn: false }; localStorage.setItem('practice:me', JSON.stringify(is)); return is; } catch { return JSON.parse(localStorage.getItem('practice:me') ?? 'null') ?? { signedIn: false }; } }, called = (m) => m.signedIn ? 'Signed in as ' + m.name + '.' : m.two ? 'This browser is signed in to the real InFlite as well, and with two sign-ins neither is taken. Sign out there first, or use another browser.' : 'Nobody is signed in here.', bytes = (n) => crypto.getRandomValues(new Uint8Array(n)), hex = () => [...bytes(16)].map((x) => x.toString(16).padStart(2, '0')).join('');
const letter = (owner, files) => ({ id: hex(), at: Date.now(), edit: false, owner, c: { mode: 'new', from: owner, to: [{ name: 'Priya Shah', email: 'priya@home.example' }], cc: [], bcc: [], subject: 'The drawings', text: 'Here they are. Never sent.', quote: null, composeId: hex(), attachments: files } });
const FILLS = {
  weather: () => { localStorage.setItem('wx:places', JSON.stringify([['London', 51.51, -0.13], ['Edinburgh', 55.95, -3.2], ['Girona', 41.98, 2.82]].map(([name, lat, lon]) => ({ name, region: '', lat, lon })))); return 'three Weather places'; },
  mail: async (id) => { const x = letter(id, [{ filename: 'plan.txt', type: 'text/plain', size: 12, bytes: new TextEncoder().encode('North wall 3').buffer }]); await kept((s) => s.put(x))('mail-outbox', 'outbox', { keyPath: ['owner', 'id'] }); return 'a message with a file, that never went'; },
  chat: async () => { await kept((s) => s.put([{ id: crypto.randomUUID(), t: 'On my way' }], 'outbox:' + hex()))('inflight', 'kv'); return 'a chat message still to go'; },
  fitness: async (id) => { await kept((s) => s.put({ v: 1, paused: true, at: Date.now() - 36e5, name: 'Lunch ride', secs: 1800 }, ['ride-in-progress', id]))('fitness', 'files'); return 'a paused ride'; },
};
`;
const PAGE = (version) => `import { localHistory, openOfflineStore } from '/own.js';
const BUILD = ${JSON.stringify(version)}, NAME = { today: 'InFlite' }; let open = null; const close = () => {}, note = (_, title, sub) => { $('news').textContent = title + '. ' + sub; };
${SAY}
${updates}
updates({ app: 'today', build: BUILD, prepare: prepareShell, url: '/version', field: 'build', busy: () => $('busy').checked, save: () => ({ y: Math.round(scrollY), typed: $('typing').value }), files: ['/', '/app.js', '/own.js'] });
{ const at = here('today'); if (at) { $('typing').value = at.typed ?? ''; scrollTo(0, at.y); $('news').textContent = 'It has just updated itself, and is where it was.'; } }
navigator.serviceWorker?.register('/sw.js', { scope: '/' }).catch(() => {}); localStorage.setItem('ifl-build:today', BUILD); $('version').textContent = BUILD;
const mine = await me(); $('who').textContent = called(mine);
const count = async () => {
  const all = []; for (const d of await indexedDB.databases()) if (d.name.startsWith('ifl:offline:v1:')) { const s = await openOfflineStore(d.name.slice(15)); for (const r of await s.list()) all.push((d.name.endsWith(mine.id) ? '' : 'someone else’s: ') + r.kind + (r.deleted ? ', deleted' : '') + ': ' + (r.value?.title ?? r.body?.title ?? r.name ?? r.text ?? '')); s.close(); }
  const names = (await indexedDB.databases()).map((d) => d.name).filter((n) => !n.startsWith('ifl:offline')), old = await caches.keys(); return [all.length + ' kept to send:', ...all.sort().map((x) => '  ' + x), 'Also: ' + ([...names, ...Object.keys(localStorage).filter((k) => /^(wx|markets):/.test(k)), ...old].join(', ') || 'nothing')];
};
// (two notes and an event that are there already, so that one can be changed in InFlite 2 as well. Without the diary filled there are none, and they're new)
const some = async (kind) => { try { const r = await fetch('/api/account/today/organise/list', { method: 'POST', headers: { 'content-type': 'application/json', 'x-inflite': '1', 'x-inflite-owner': mine.id }, body: JSON.stringify({ kind }) }); return r.ok ? (await r.json()).records ?? [] : []; } catch { return []; } };
const change = (kind, had, value, deleted = false) => ({ id: had?.id ?? hex(), kind: 'organise-' + kind, version: had?.version ?? 0, value, deleted, revision: 1, updatedAt: Date.now(), state: 'queued', error: '', journalStamp: hex(), operation: null });
doing('fill', async () => {
  if (!mine.signedIn) return say('Sign in first, as someone: what’s kept here is kept by whose it is.'); const [notes, events] = [await some('notes'), await some('calendar')], id = hex(), form = hex(), upload = hex(), tomorrow = Date.now() + 864e5;
  const mineToo = await openOfflineStore(mine.id), rows = [0, 1].map((i) => change('notes', notes[i], { ...(notes[i]?.value ?? { title: ['Kitchen', 'Books to read'][i], checklist: [], links: [] }), text: 'Changed on this device, ' + new Date().toLocaleTimeString('en-GB') }));
  rows.push(change('calendar', events[0], events[0]?.value ?? { title: 'Choir', description: '', allDay: false, start: tomorrow, end: tomorrow + 36e5, timezone: 'Europe/London', links: [] }, true));
  rows.push({ id, kind: 'action', type: 'create', body: { title: 'Renew passport', notes: '', dueAt: tomorrow, notify: true }, operationId: id, actionId: null, version: null, createdAt: Date.now(), state: 'queued', error: '' });
  rows.push({ id: 'form:' + form, recordId: form, kind: 'organise-form-people', value: { title: 'Lena Fox', email: '', phone: '+44 117 496 0456', organisation: '', details: 'Half written', links: [] }, version: 0, updatedAt: Date.now() });
  rows.push({ id: 'quick-capture', kind: 'capture', mode: 'note', text: 'Ask about the worktop', recordId: hex(), updatedAt: Date.now() });
  const big = new Uint8Array(3 << 20); for (let i = 0; i < big.length; i += 65536) crypto.getRandomValues(big.subarray(i, i + 65536)); rows.push({ id: upload, kind: 'upload', name: 'Drawings.bin', mime: 'application/octet-stream', file: new File([big], 'Drawings.bin'), folderId: null, operationId: upload, replacement: null });
  for (const r of rows) await mineToo.put(r); mineToo.close(); const theirs = await openOfflineStore('00000000-0000-4000-8000-000000000000'); await theirs.put(change('notes', null, { title: 'Somebody else’s', text: 'Only they should see this', checklist: [], links: [] })); theirs.close();
  for (const f of Object.values(FILLS)) await f(mine.id); localStorage.setItem('markets:plan', JSON.stringify({ goal: 250, add: 100, reinvest: true })); await localHistory(mine.id, () => true).save({ id: crypto.randomUUID(), created: Date.now(), turns: [{ prompt: 'What should I ask the builder?', answer: 'When the worktop comes.', at: Date.now() }] });
  for (const c of ['today-app-3', 'roof-weather-1', 'inflite-shell-set-7.0.0']) await (await caches.open(c)).put('/old.txt', new Response('An old copy')); say('Filled, as ' + mine.name + '.', ...await count());
});
doing('count', async () => say(...await count())); doing('ask', async () => say('Notifications: ' + await Notification.requestPermission() + '.')); doing('look', async () => { await check(true); say(U.ready ? 'There’s another version, ' + U.ready.build + '. It goes in by itself, once nothing’s being typed.' : 'This is the version there is.'); });
$('ready').hidden = false;
`;
const DOOR = (app) => `${SAY}
const APP = ${JSON.stringify(app)}, STORE = { mail: ['mail-outbox', 'outbox', { keyPath: ['owner', 'id'] }], chat: ['inflight', 'kv'], fitness: ['fitness', 'files'] }[APP], mine = await me(); $('who').textContent = called(mine); navigator.serviceWorker?.register('/sw.js').catch(() => {});
const count = async () => APP === 'weather' ? JSON.parse(localStorage.getItem('wx:places') ?? '[]').length : kept((s) => s.count())(...STORE);
doing('fill', async () => say('Kept here: ' + await FILLS[APP](mine.id ?? 'nobody') + '.')); doing('count', async () => say(await count() + ' kept here.'));
// (as the older app does by itself once it's open and online)
doing('send', async () => { const n = await count(); if (APP === 'weather') localStorage.removeItem('wx:places'); else await kept((s) => s.clear())(...STORE); say(n + ' sent, and nothing’s kept here now.'); });
// (as the older Weather's page did with each new version, by itself: it waited ten seconds for the new worker to have taken over, asked it for its files, and opened again)
if (APP === 'weather') doing('look', async () => {
  const sw = navigator.serviceWorker, reg = await sw.ready, was = reg.active, now = await (await fetch('/version', { cache: 'no-store' })).json(); if (now.build === ${JSON.stringify(build)}) return say('This is the newest version.');
  const over = new Promise((ok) => { sw.addEventListener('controllerchange', () => ok(true), { once: true }); setTimeout(ok, 10000); }); await reg.update().catch(() => {}); if (reg.installing || reg.waiting) { await over; if (reg.active === was) return say('The update isn’t ready yet.'); }
  await new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = ok; setTimeout(ok, 8000); sw.controller.postMessage({ ifl: 'renew' }, [c.port2]); }); location.reload();
});
$('ready').hidden = false;
`;
const AUTH = `const code = location.hash.slice(1), out = document.getElementById('out'); history.replaceState(null, '', location.pathname);
if (!code) out.textContent = 'To be someone here, ask for a way in: node tools/practice.mjs pages --env next';
for (const b of document.querySelectorAll('[data-as]')) { b.disabled = !code; b.onclick = async () => { const r = await fetch('/auth/as', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, who: b.dataset.as }) }); if (r.ok) location.href = '/'; else out.textContent = (await r.json()).error; }; }
document.getElementById('leave').onclick = async () => { await fetch('/auth/as', { method: 'DELETE' }); location.href = '/'; };
`;
/** A worker as the first InFlite's was, in what matters here: each keeps one whole version, the last one goes on until it's told, and it opens from the device. */
const WORKER = (version) => `const RELEASE = ${JSON.stringify(version)}, SET = 'inflite-shell-set-' + RELEASE, FILES = ['/', '/app.js', '/own.js'];
self.addEventListener('install', (e) => e.waitUntil((async () => { const c = await caches.open(SET); await c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache', credentials: 'omit', redirect: 'error' }))); if (!(await (await c.match('/app.js')).text()).includes('BUILD = "' + RELEASE + '"')) { await caches.delete(SET); throw Error('The shell release changed during installation.'); } })()));
self.addEventListener('message', (e) => {
  if (e.data?.ifl === 'activate-shell' && e.data.build === RELEASE) e.waitUntil((async () => { const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), alone = all.every((c) => c.id === e.source.id || c.frameType === 'nested'); e.ports[0]?.postMessage(alone ? { activating: true } : { activating: false, reason: 'other-windows' }); if (alone) await self.skipWaiting(); })());
  else if (e.data?.ifl === 'renew') e.ports[0]?.postMessage({ ifl: 'renewed', ...(e.data.build ? { build: RELEASE } : {}) });
});
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (/^inflite-shell-set-/.test(k) && k !== SET) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), at = u.pathname === '/index.html' ? '/' : u.pathname; if (e.request.method !== 'GET' || u.origin !== self.location.origin || at.startsWith('/api/') || !FILES.includes(at) || u.search) return;
  e.respondWith((async () => await (await caches.open(SET)).match(at) || fetch(e.request))());
});
`;
/** Each older app had one of its own, for its own files. */
const DOORWORKER = "self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));\nself.addEventListener('fetch', (e) => { if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(async (r) => { if (r.ok) await (await caches.open('older-1')).put('/', r.clone()); return r; }, async () => await caches.match('/') || Response.error())); });\n";

/** Weather's was the odd one: it opened from the device whatever the network said, and each new one took over as soon as it was there, which is what its page waited for. */
const WEATHERWORKER = `const SET = 'wx-3.2.1';
self.addEventListener('install', (e) => e.waitUntil((async () => { const c = await caches.open(SET); await Promise.all(['/', '/app.js'].map(async (f) => { const r = await fetch(new Request(f, { cache: 'no-cache', credentials: 'omit', redirect: 'error' })); if (r.status !== 200 || f === '/' && !(await r.clone().text()).includes('The older Weather')) throw new Error(f + ' isn’t its own'); await c.put(f, r); })); await self.skipWaiting(); })()));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('wx-') && k !== SET) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', (e) => { if (e.data?.ifl === 'renew') e.ports[0]?.postMessage({ ifl: 'renewed' }); });
self.addEventListener('fetch', (e) => { const u = new URL(e.request.url), page = e.request.mode === 'navigate'; if (e.request.method !== 'GET' || u.origin !== self.location.origin || (page ? u.pathname !== '/' : u.pathname !== '/app.js')) return; e.respondWith((async () => await (await caches.open(SET)).match(page ? '/' : '/app.js') || fetch(e.request))()); });
`;

/* ---- what it answers ---- */
const STYLE = 'body{font:16px/1.5 system-ui,sans-serif;max-width:38rem;margin:2rem auto;padding:0 1rem;color-scheme:light dark}button{font:inherit;min-height:2.75rem;padding:0 1rem;margin:0 .5rem .5rem 0}textarea{font:inherit;width:100%;box-sizing:border-box}pre{white-space:pre-wrap;overflow-wrap:anywhere}';
const html = (title, body, script, status = 200) => new Response(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><link rel="manifest" href="/manifest.webmanifest"><style>${STYLE}</style><main><h1>${title}</h1>${body}</main>${script ? `<script type="module" src="${script}"></script>` : ''}</html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
const file = (text, type = 'text/javascript') => new Response(text, { headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-cache' } }), OUT = '<pre id="out" role="status"></pre>', WHO = '<p id="who">…</p>', GONE = () => html('Not here', '<p>There’s nothing at this address.</p><p><a href="/">To the start</a></p>', null, 404);
// (one cookie for the home and the older apps, as the first InFlite's was. It's staging's, and good for the three invented people)
const cookie = (value, age) => `__Secure-account=${value}; Domain=2-next.inflite.ai; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;
async function auth(r, state) {
  if (r.headers.get('origin') !== `https://${HOME}`) return json({ error: 'Not from here.' }, 403); if (r.method === 'DELETE') { const out = json({ ok: true }); out.headers.append('set-cookie', cookie('', 0)); return out; }
  const { code, who } = r.method === 'POST' ? await r.json().catch(() => ({})) : {}, open = state.get('code'); if (!open || code !== open.code || state.now() > open.until) return json({ error: 'That way in is over. For a new one: node tools/practice.mjs pages --env next' }, 403);
  if (!['maya', 'tom', 'ada'].includes(who)) return json({ error: 'Say who: Maya, Tom or Ada.' }, 400); const out = json({ ok: true }); out.headers.append('set-cookie', cookie(state.sign(who), 90 * 86_400)); return out;
}
function home(r, path, state) {
  if (path === '/auth/as') return auth(r, state); if (r.method !== 'GET' && r.method !== 'HEAD') return path.startsWith('/api/') ? null : GONE(); const v = now(state);
  if (path === '/' || path === '/index.html' || /^\/(chats|weather|markets|fitness|mail|notes|calendar|people|hive)\/$/.test(path)) return html('The older InFlite, for practice', `${WHO}<p>This is version <b id="version"></b>. <a href="/auth/">Sign in as someone else</a></p><p id="news" role="status"></p><div id="ready" hidden><button id="fill">Fill this browser</button><button id="count">Count what’s here</button><button id="look">Look for a new version</button><button id="ask">Turn on notifications</button></div><p><label>Something being typed, which holds an update back<textarea id="typing" rows="3"></textarea></label></p><p><label><input type="checkbox" id="busy"> Busy, as if sending</label></p>${OUT}`, '/app.js');
  switch (path) {
    case '/app.js': return file(PAGE(v)); case '/own.js': return file(own); case '/sw.js': return file(WORKER(v)); case '/version': return json({ app: 'today', v, build: v });
    case '/manifest.webmanifest': return file(JSON.stringify({ name: 'InFlite', short_name: 'InFlite', start_url: '/', scope: '/', display: 'standalone' }), 'application/manifest+json');
    case '/auth/': case '/account/': return html(path === '/auth/' ? 'The older sign-in, for practice' : 'The older account page, for practice', `<p>Who are you?</p><button data-as="maya">Maya</button><button data-as="tom">Tom</button><button data-as="ada">Ada</button><button id="leave">Sign out</button>${OUT}`, '/auth/page.js');
    case '/auth/page.js': return file(AUTH); case '/identity-recovery.js': return file("document.querySelector('button')?.addEventListener('click', () => location.reload());\n"); case '/identity-recovery.css': return file('main{max-width:30rem;margin:auto}\n', 'text/css'); default: return path.startsWith('/api/') ? null : GONE();
  }
}
function door(r, path, app) {
  // (what the switch asks of an address before it's given, and while it is: the older one goes on answering there)
  if (path === '/api/version' && r.method === 'GET') return json({ app, build }); if (path.startsWith('/api/')) return null; if (r.method !== 'GET' && r.method !== 'HEAD') return GONE();
  switch (path) { case '/sw.js': return file(app === 'weather' ? WEATHERWORKER : DOORWORKER); case '/app.js': return file(DOOR(app)); case '/version': return json({ app, build }); case '/manifest.webmanifest': return file(JSON.stringify({ name: NAMES[app], start_url: '/', display: 'standalone' }), 'application/manifest+json'); }
  return html(`The older ${NAMES[app]}, for practice`, `${WHO}<div id="ready" hidden><button id="fill">Leave something here</button><button id="count">Count what’s here</button><button id="send">Send what’s waiting</button>${app === 'weather' ? '<button id="look">Look for a new version</button>' : ''}</div>${OUT}`, '/app.js');
}
/** (the services bound to it ask at the first InFlite's real addresses, so what they want is never here) */
export function answers(r, state) {
  const { hostname, pathname: path } = new URL(r.url), app = Object.hasOwn(OF, hostname) ? OF[hostname] : null; if (hostname !== HOME && !app) return null;
  // (the real one's is sent to every name under inflite.ai, and InFlite 2 believes neither of two: services/web/src/guard.ts, cookieOf)
  if (path === '/api/session' && r.method === 'GET') { if ((r.headers.get('cookie') ?? '').split(/;\s*/).filter((c) => c.startsWith('__Secure-account=')).length > 1) return json({ signedIn: false, two: true }); const p = state.who(r); return json(p ? { signedIn: true, id: p.id, name: p.name, handle: p.handle } : { signedIn: false }); } return app ? door(r, path, app) : home(r, path, state);
}
/** A new way in each time, good for a day. */
export function seed(state) { const code = [...crypto.getRandomValues(new Uint8Array(20))].map((x) => x.toString(16).padStart(2, '0')).join(''); state.put('code', { code, until: state.now() + 864e5 }); state.put('sent', 0); return `a way in for a day, as Maya, Tom or Ada. Open it in each browser: https://${HOME}/auth/#${code}`; }
/** As if the first InFlite had been sent again. */
export function later(state) { state.put('sent', (state.get('sent') ?? 0) + 1); return `it’s ${now(state)} now, as if the older InFlite had been sent again`; }
export const holds = (state) => ({ 'The version it is': now(state) });
