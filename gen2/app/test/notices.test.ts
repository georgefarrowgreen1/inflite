// Notifications on this device: staying on, being ended by the browser, and never being moved to someone who hasn't asked; what
// the service worker does when there's no page; and what the page and Day's card say.
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module'; import { readFileSync } from 'node:fs'; import vm from 'node:vm'; import { signal } from '@preact/signals';
import type { Missed, NoticeDevice, Notices } from '../src/parts/notified.ts';

/* ---- a browser, its push service, and InFlite's list ---- */
const HERE = import.meta.url; registerHooks({ resolve: (s, c, next) => /\/app\/src\/notices\.ts(\?|$)/.test(c.parentURL ?? '') && /^\.\/(data|native)\.ts$/.test(s) ? { url: `${HERE}?${s.slice(2, -3)}`, shortCircuit: true } : next(s, c), load: (u, c, next) => u === `${HERE}?data` ? { format: 'module', shortCircuit: true, source: 'export const { CallFailed, answer, call, kept, load, me, online, refresh } = globalThis.pretend;' } : u === `${HERE}?native` ? { format: 'module', shortCircuit: true, source: 'export const { latest, ask, plainly } = globalThis.pretend;' } : next(u, c) });
interface Sub { endpoint: string; options: { applicationServerKey: ArrayBuffer }; getKey(): ArrayBuffer; unsubscribe(): Promise<boolean>; toJSON(): object }
interface Row extends NoticeDevice { account: string; access: string; endpoint: string }
const KEY = 'BAAA', bytes = (s: string) => Uint8Array.from(Buffer.from(s, 'base64url')).buffer;
class CallFailed extends Error { code: string; constructor(code: string, message = code) { super(message); this.code = code; } }
const at = { sub: null as Sub | null, permission: 'default' as NotificationPermission, says: 'granted' as NotificationPermission, asked: 0, refuse: false, away: false, down: '', access: 'one', rows: [] as Row[], called: [] as string[], store: new Map<string, string>(), kept: new Map<string, unknown>(), n: 0, slow: 0, app: null as { notices: string; endpoint: string } | null, /** the push company, the app or InFlite hasn't answered yet */ held: null as Promise<void> | null };
const me = signal<{ account: string } | null>({ account: 'acc_maya' }), idOf = (endpoint: string) => `id of ${endpoint}`;
const soon = (ms = at.slow) => new Promise<void>((r) => { if (ms) setTimeout(r, ms); else r(); });
// (ending one ends whichever this site has now, as it does in Chrome, however old the one it's asked by)
const make = (endpoint = `https://push.example/${++at.n}`): Sub => { const s: Sub = { endpoint, options: { applicationServerKey: bytes(KEY) }, getKey: () => bytes('AAAA'), unsubscribe: async () => { await soon(); at.sub = null; return true; }, toJSON: () => ({ endpoint, keys: { p256dh: 'AAAA', auth: 'AAAA' } }) }; return s; };
async function call(name: string, a: { body?: Record<string, never> } = {}): Promise<unknown> {
  at.called.push(name); if (at.away) throw new CallFailed('offline'); if (at.down === name) throw new CallFailed('broken'); const who = me.peek()!.account, b = a.body as unknown as { endpoint: string; device: string } | undefined;
  if (name === 'push.key') return { key: KEY, apple: true }; if (name === 'push.list') return { devices: at.rows.filter((r) => r.account === who).map((r) => ({ ...r, here: r.access === at.access })), missed: [] };
  if (name === 'push.on') { at.rows = [...at.rows.filter((r) => r.endpoint !== b!.endpoint && !(r.state === 'lost' && r.name === b!.device)), { id: idOf(b!.endpoint), endpoint: b!.endpoint, name: b!.device, account: who, access: at.access, here: true, made: '2026-12-22T09:00:00Z', state: 'ok' }]; return { ok: true, id: idOf(b!.endpoint) }; }
  if (name === 'push.off') { at.rows = at.rows.filter((r) => !(r.account === who && (r.endpoint === b!.endpoint || r.id === b!.endpoint))); return { ok: true }; } throw new Error(name);
}
const plain = <T,>(go: () => Promise<T>) => go(), manager = { getSubscription: async () => { await soon(); return at.sub; }, subscribe: async () => { await at.held; if (at.refuse) throw new Error('NotAllowedError'); return at.sub ??= make(); } };
Object.assign(globalThis, {
  pretend: { CallFailed, call, me, online: { peek: () => !at.away }, latest: async () => at.app, ask: async (what: string) => { if (what === 'notices.off') { at.app!.notices = 'off'; return { endpoint: at.app!.endpoint }; } await at.held; at.app!.notices = 'on'; return { endpoint: at.app!.endpoint, keys: { p256dh: 'AAAA', auth: 'AAAA' } }; }, plainly: (p: Promise<unknown>) => p, kept: { get: async (k: string) => at.kept.get(k), set: async (k: string, v: unknown) => { at.kept.set(k, v); } }, load: Object.assign(plain, { quietly: plain }), refresh: async () => {}, answer: async (name: string) => { try { return { data: await call(name), old: false }; } catch (e) { if (at.away) return { data: { devices: [], missed: [] }, old: true }; throw e; } } },
  PushManager: class {}, Notification: { get permission() { return at.permission; }, requestPermission: async () => { at.asked++; if (at.permission === 'default') at.permission = at.says; return at.permission; } }, matchMedia: () => ({ matches: false }),
  localStorage: { getItem: (k: string) => at.store.get(k) ?? null, setItem: (k: string, v: string) => { at.store.set(k, v); }, removeItem: (k: string) => { at.store.delete(k); } },
});
let last: Promise<unknown> = Promise.resolve();
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: (_: string, go: () => Promise<unknown>) => { const mine = last.then(go, go); last = mine.catch(() => {}); return mine; } }, userAgent: 'Macintosh Chrome/143', maxTouchPoints: 0, serviceWorker: { getRegistration: async () => ({ active: {}, pushManager: manager }) } } });
const { keepNotified, letGoHere, notifying, notify, stayOn, stopNotifying } = await import('../src/notices.ts'), tab = '../src/notices.ts?another', { stayOn: inAnother } = await import(tab) as typeof import('../src/notices.ts');
beforeEach(() => { Object.assign(at, { sub: null, permission: 'default', says: 'granted', asked: 0, refuse: false, away: false, down: '', access: 'one', rows: [], called: [], slow: 0, app: null, held: null }); at.store.clear(); at.kept.clear(); Object.assign(globalThis, { webkit: undefined }); me.value = { account: 'acc_maya' }; });
const mine = () => at.rows.map((r) => [r.account, r.access, r.endpoint === at.sub?.endpoint, r.state]), pushes = () => at.called.filter((c) => c === 'push.on').length;

/* ---- staying on ---- */
test('turned on, it’s known here and there; turned off, it’s forgotten in both', async () => {
  assert.equal(await notifying(), 'off'); assert.equal(await notify(), 'on'); assert.equal(await notifying(), 'on'); assert.deepEqual(mine(), [['acc_maya', 'one', true, 'ok']]); await stopNotifying(); assert.deepEqual([at.sub, at.rows, at.store.size, await notifying()], [null, [], 0, 'off']);
});
test('opening InFlite again tells it nothing it knows, and asks nobody anything', async () => {
  await notify(); at.called = []; for (let i = 0; i < 3; i++) await stayOn(); assert.deepEqual(at.called, ['push.list', 'push.list', 'push.list']); assert.equal(at.asked, 1);
});
test('someone who never asked is never subscribed, and nothing’s even looked up', async () => { at.permission = 'granted'; await stayOn(); assert.deepEqual([at.called, at.sub, await notifying()], [[], null, 'off']); });
test('signing in again on this browser, notifications carry on under the new sign-in, though the last one took them with it', async () => {
  await notify(); at.access = 'two'; await stayOn(); assert.deepEqual(mine(), [['acc_maya', 'two', true, 'ok']], 'still subscribed: moved');
  // (as it is when a sign-in runs out: the browser's is ended, and the row goes with the sign-in)
  await at.sub!.unsubscribe(); at.rows = []; at.access = 'three'; await stayOn(); assert.deepEqual(mine(), [['acc_maya', 'three', true, 'ok']]); assert.equal(at.asked, 1, 'and nobody was asked');
});
test('one that was on before this was remembered counts as asked for', async () => { at.permission = 'granted'; at.sub = make(); await stayOn(); assert.deepEqual(mine(), [['acc_maya', 'one', true, 'ok']]); at.called = []; await stayOn(); assert.equal(pushes(), 0); });
test('when the browser has given it a new address the old one is dropped, so it’s never said to have stopped', async () => {
  await notify(); const was = at.sub!.endpoint; at.sub = make(); await stayOn(); assert.deepEqual(at.rows.map((r) => r.endpoint), [at.sub.endpoint]); assert.notEqual(at.sub.endpoint, was);
});
test('an address its own service says is gone isn’t used again', async () => { await notify(); const was = at.sub!.endpoint; at.rows[0]!.state = 'lost'; at.rows[0]!.here = false; await stayOn(); assert.notEqual(at.sub!.endpoint, was); assert.deepEqual(mine(), [['acc_maya', 'one', true, 'ok']]); });
test('ended by the browser: it says so, never fails, and a tap puts it right', async () => {
  await notify(); at.sub = null; at.refuse = true; assert.equal(await notifying(), 'lost'); await stayOn().catch(() => {}); assert.equal(await notifying(), 'lost'); at.refuse = false; assert.equal(await notify(), 'on');
  // (some browsers take the permission away from a site that hasn't been opened for a while)
  at.sub = null; at.permission = 'default'; assert.equal(await notifying(), 'lost'); assert.equal(at.asked, 2, 'looking asks nothing'); at.says = 'denied'; assert.equal(await notify(), 'blocked'); assert.equal(await notifying(), 'blocked');
});
test('looking just after signing in waits for it to be put right, and doesn’t say it’s off', async () => { await notify(); at.sub = null; at.rows = []; at.access = 'two'; at.slow = 5; const [a, b] = await Promise.all([notifying(), stayOn()]); assert.deepEqual([a, b, at.rows.length], ['on', undefined, 1]); });
test('someone else signing in here isn’t told anything, nor is whoever was here before', async () => {
  await notify(); me.value = { account: 'acc_tom' }; assert.equal(await stayOn().then(notifying), 'off'); assert.deepEqual([at.sub, at.store.size, pushes()], [null, 0, 1]);
});
test('with no connection nothing changes, and turning it off isn’t said to have worked', async () => {
  await notify(); at.away = true; const was = at.sub; await stayOn(); assert.equal(at.sub, was); await assert.rejects(stopNotifying()); assert.equal(at.sub, was); assert.equal(await notifying(), 'on'); at.away = false; await stayOn(); assert.deepEqual(mine(), [['acc_maya', 'one', true, 'ok']]);
});
test('begun again when it’s on and nothing comes: a new address, and the one that failed is gone', async () => { await notify(); at.rows[0]!.state = 'failing'; const was = at.sub!.endpoint; assert.equal(await notify(true), 'on'); assert.notEqual(at.sub!.endpoint, was); assert.deepEqual(mine(), [['acc_maya', 'one', true, 'ok']]); });
test('turned off while it’s being put right, it’s off', async () => { await notify(); at.access = 'two'; at.slow = 5; await Promise.all([stayOn(), stopNotifying()]); assert.deepEqual([at.sub, at.rows, at.store.size], [null, [], 0]); });
test('it isn’t said to be on when InFlite couldn’t be told', async () => {
  at.down = 'push.on'; await assert.rejects(notify()); assert.equal(await notifying(), 'off'); at.down = ''; assert.equal(await notifying(), 'on'); assert.deepEqual(mine(), [['acc_maya', 'one', true, 'ok']], 'it was asked for, so it’s put right by itself');
});
test('someone else looking here before anything has been put right isn’t told it’s on', async () => { await notify(); me.value = { account: 'acc_tom' }; assert.equal(await notifying(), 'off'); assert.deepEqual([at.sub, at.store.size], [null, 0]); });
test('with no connection it’s on as it was, even the first time this looks', async () => { at.permission = 'granted'; at.sub = make(); at.away = true; assert.equal(await notifying(), 'on'); });
test('turned off after the browser changed the address, neither is left to be said to have stopped', async () => { await notify(); at.sub = make(); await stopNotifying(); assert.deepEqual([at.sub, at.rows, at.store.size], [null, [], 0]); });
test('two tabs opening at once don’t end each other’s', async () => { await notify(); at.rows[0]!.state = 'lost'; at.slow = 9; await Promise.all([stayOn(), soon(4).then(inAnother)]); assert.deepEqual(mine(), [['acc_maya', 'one', true, 'ok']]); });
test('in the iPhone app, InFlite is told again when a new sign-in has lost it, and of a new address in place of the old one', async () => {
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async () => {} } } } }); at.app = { notices: 'off', endpoint: 'https://push.example/phone' }; const rows = () => at.rows.map((r) => [r.access, r.endpoint]); await stayOn(); assert.deepEqual(rows(), [], 'never asked for');
  at.app.notices = 'on'; await keepNotified(); assert.deepEqual(rows(), [['one', 'https://push.example/phone']]); await stayOn(); assert.equal(pushes(), 1); at.rows = []; at.access = 'two'; await stayOn(); assert.deepEqual(rows(), [['two', 'https://push.example/phone']]); at.app.endpoint = 'https://push.example/changed'; await stayOn(); assert.deepEqual(rows(), [['two', 'https://push.example/changed']]);
});

/* ---- signing out ---- */
/** Holds up whatever's asked next, until it's let go. */
const hold = () => { let go = () => {}; at.held = new Promise<void>((ok) => { go = () => { at.held = null; ok(); }; }); return go; }, later = () => new Promise<void>((r) => { setTimeout(r, 5); });
test('signed out while this browser’s still being given an address: it’s ended, and InFlite’s never told of it, whoever is there by then', async () => {
  for (const next of [null, { account: 'acc_tom' }, { account: 'acc_maya' }]) {
    await notify(); at.sub = null; at.rows = []; at.called = []; me.value = { account: 'acc_maya' }; const go = hold(), was = stayOn().catch(() => {}); await later(); const gone = letGoHere(); me.value = null; me.value = next; go(); await was; await gone;
    assert.deepEqual([at.sub, at.rows, at.store.size, pushes()], [null, [], 0, 0], next?.account); if (next) assert.equal(await stayOn().then(notifying), 'off', 'and it isn’t taken as asked for'); me.value = { account: 'acc_maya' };
  }
});
test('signed out while a tap on the switch is waiting: whoever’s there next hasn’t asked', async () => { const go = hold(), was = notify(); was.catch(() => {}); await later(); const gone = letGoHere(); me.value = { account: 'acc_tom' }; go(); await assert.rejects(was); await gone; assert.deepEqual([at.sub, at.rows, at.store.size], [null, [], 0]); });
test('a page that went before it could let go of the address: the next one does, and it can be turned on again', async () => {
  for (const who of ['acc_maya', 'acc_tom']) { at.permission = 'granted'; at.sub = make(); at.store.set('inflite:notices', '{"who":""}'); me.value = { account: who }; await stayOn(); assert.deepEqual([at.sub, at.rows, at.store.size], [null, [], 0], who); }
  at.sub = make(); const was = at.sub; at.store.set('inflite:notices', '{"who":""}'); assert.equal(await notify(), 'on'); assert.notEqual(at.sub, was, 'never the last person’s own'); assert.deepEqual(mine(), [['acc_tom', 'one', true, 'ok']]);
});
test('somebody else’s there and the last one’s address wouldn’t go yet: it’s still known for theirs, and the next page ends it', async () => {
  await notify(); const sub = at.sub!, end = sub.unsubscribe; sub.unsubscribe = async () => { throw new Error('AbortError'); }; me.value = { account: 'acc_tom' }; await stayOn().catch(() => {}); sub.unsubscribe = end; assert.equal(at.sub, sub);
  assert.equal(await stayOn().then(notifying), 'off'); assert.deepEqual([at.sub, at.store.size, at.rows.filter((r) => r.account === 'acc_tom')], [null, 0, []]);
});
test('InFlite’s key is asked for once while the page is open, again when it didn’t come, and afresh when they turn notifications on', async () => {
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async () => {} } } } }); at.app = { notices: 'off', endpoint: 'https://push.example/phone' }; const keys = () => at.called.filter((c) => c === 'push.key').length;
  assert.equal(await notify(), 'on'); assert.equal(keys(), 1); for (let i = 0; i < 23; i++) assert.equal(await notifying(), 'on'); await Promise.all([notifying(), stayOn(), notifying()]); assert.equal(keys(), 1, '23 pages, and staying on');
  at.app.notices = 'off'; assert.equal(await notifying(), 'off', 'turned off in the phone’s own settings, it’s known the next time it’s looked at'); assert.equal(await notify(), 'on'); assert.equal(keys(), 2);
  at.down = 'push.key'; await assert.rejects(notify()); assert.equal(await notifying(), 'on'); at.down = ''; await Promise.all([notifying(), notifying()]); assert.equal(keys(), 5, 'one that failed is asked for again, once for both'); await notifying(); assert.equal(keys(), 5);
});
test('signed out in the iPhone app while iOS is still finding its address: the app’s are off, and whoever’s next is told nothing they didn’t ask for', async () => {
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async () => {} } } } });
  for (const next of [null, { account: 'acc_tom' }]) { at.app = { notices: 'on', endpoint: 'https://push.example/phone' }; me.value = { account: 'acc_maya' }; const go = hold(), was = keepNotified().catch(() => {}); await later(); const gone = letGoHere(); me.value = next; go(); await was; await gone; assert.deepEqual([at.app.notices, at.rows, at.store.size, pushes()], ['off', [], 0, 0]); }
  // (and by the switch, which waits for iOS too)
  me.value = { account: 'acc_maya' }; const go = hold(), was = notify(); was.catch(() => {}); await later(); me.value = { account: 'acc_tom' }; go(); await assert.rejects(was); assert.deepEqual([at.app!.notices, at.rows], ['off', []]);
});

/* ---- with no page open ---- */
type Heard = (e: object) => void; const ORIGIN = 'https://2.inflite.ai';
/** The service worker, in a browser of its own. `answer`: how InFlite answers each time it's asked. */
function worker(answer: (path: string, method: string) => { status: number; body?: object } = () => ({ status: 200, body: { key: KEY } }), sub: Sub | null = null) {
  const on: Record<string, Heard> = {}, asked: { path: string; method: string; body?: { endpoint: string; device?: string } }[] = [], shown: { title: string; o: { tag?: string; renotify?: boolean; data: { url: string } } }[] = [], posted: object[] = [], subscribed: unknown[] = []; let named: string | undefined, now = sub;
  const pushManager = { getSubscription: async () => now, subscribe: async (o: { applicationServerKey: unknown }) => { subscribed.push(o.applicationServerKey); now = make(); return { ...now, toJSON: now.toJSON, unsubscribe: async () => { now = null; } }; } }, page = { focused: true, postMessage: (m: object) => { posted.push(m); }, focus: async () => {} };
  const self = { addEventListener: (t: string, f: Heard) => { on[t] = f; }, registration: { active: {}, pushManager, showNotification: async (title: string, o: never) => { shown.push({ title, o }); } }, clients: { matchAll: async () => [page], openWindow: async () => {} }, navigator: { onLine: true } };
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', HERE), 'utf8').replace("'__APP__'", '"InFlite"').replace('__FILES__', '[]'), { self, location: new URL(ORIGIN), URL, Set, crypto, setTimeout, caches: { match: async (k: string, o?: { cacheName: string }) => k === '/device' && o?.cacheName === 'inflite2-device' && named ? new Response(named) : undefined }, fetch: async (path: string, o: { method?: string; body?: string } = {}) => { const method = o.method ?? 'GET', r = answer(path, method); asked.push({ path, method, ...o.body ? { body: JSON.parse(o.body) as never } : {} }); return new Response(JSON.stringify(r.body ?? { ok: true }), { status: r.status }); } });
  const fire = async (t: string, e: object = {}) => { const all: Promise<unknown>[] = []; on[t]!({ ...e, waitUntil: (p: Promise<unknown>) => { all.push(p); } }); await Promise.all(all); };
  return { fire, asked, shown, posted, subscribed, call: (n: string) => { named = n; }, get sub() { return now; }, push: (m: object) => fire('push', { data: { json: () => m } }) };
}
test('a browser that changes the address and says neither is asked for a new one, by the name it had', async () => {
  const w = worker(); w.call('Mac, Chrome'); await w.fire('pushsubscriptionchange'); assert.deepEqual(w.asked.map((a) => [a.method, a.path]), [['GET', '/v2/push/key'], ['PUT', '/v2/push']]); assert.deepEqual([w.subscribed, w.asked[1]!.body!.device, w.asked[1]!.body!.endpoint === w.sub!.endpoint], [[KEY], 'Mac, Chrome', true]);
});
test('one that says both has the old one dropped, once the new one’s in', async () => {
  const was = make(), now = make(), w = worker(); await w.fire('pushsubscriptionchange', { oldSubscription: was, newSubscription: now }); assert.deepEqual(w.asked.map((a) => [a.method, a.body!.endpoint]), [['PUT', now.endpoint], ['DELETE', was.endpoint]]);
  const no = worker(() => ({ status: 503 })); await no.fire('pushsubscriptionchange', { oldSubscription: was, newSubscription: now }); assert.deepEqual(no.asked.map((a) => a.method), ['PUT'], 'not in, so nothing’s dropped');
});
test('with nobody signed in here, nothing’s left subscribed', async () => { const w = worker((_, m) => m === 'PUT' ? { status: 401 } : { status: 200, body: { key: KEY } }); await w.fire('pushsubscriptionchange'); assert.equal(w.sub, null); const out = worker(() => ({ status: 401 })); await out.fire('pushsubscriptionchange'); assert.deepEqual([out.subscribed, out.sub], [[], null]); });
test('what comes is shown, and heard again when it takes another’s place; only a test is said to the page', async () => {
  const w = worker(); await w.push({ title: 'Bins', body: 'Out tonight', url: '/item/itm_1', tag: 'a' }); await w.push({ title: 'No tag', url: 'https://elsewhere.example/x' }); await w.fire('push', { data: { json: () => { throw new Error('not ours'); } } });
  assert.deepEqual(w.shown.map(({ title, o }) => [title, o.tag, o.renotify, o.data.url]), [['Bins', 'a', true, '/item/itm_1'], ['No tag', undefined, undefined, '/'], ['InFlite', undefined, undefined, '/']]); assert.deepEqual(w.posted, []); await w.push({ title: 'It works', tag: 'test', url: '/settings/notifications' }); assert.deepEqual(JSON.parse(JSON.stringify(w.posted)), [{ t: 'came' }]);
});

/* ---- what's said ---- */
const { KINDS, deviceSaid, groupsOf, hasTwin, hoursOf, testSaid, unreached, wentSaid } = await import('../src/parts/notified.ts'), NOW = Date.parse('2026-12-22T12:00:00Z'), CLOCK = { now: NOW, zone: 'Europe/London', today: '2026-12-22' };
const dev = (x: Partial<NoticeDevice> = {}): NoticeDevice => ({ id: 'd', name: 'Mac, Chrome', here: false, made: '2026-12-14T09:00:00Z', state: 'ok', ...x }), miss = (id: number, x: Partial<Missed> = {}): Missed => ({ id: String(id), at: `2026-12-2${id}T09:00:00Z`, title: `Tablets ${id}`, url: '/', why: 'lost', ...x });
test('how each device is doing, in a line', () => {
  for (const [d, said] of [
    [{}, 'Nothing’s been sent to it yet'], [{ sent: '2026-12-22T07:15:00Z' }, 'The last one got through at 07:15'], [{ sent: '2026-12-21T07:15:00Z' }, 'The last one got through yesterday'], [{ sent: '2026-12-18T07:15:00Z', here: true }, 'This device. The last one got through on Friday'], [{ sent: '2026-12-01T07:15:00Z' }, 'The last one got through on 1 December'],
    [{ state: 'failing', sent: '2026-12-18T07:15:00Z' }, 'Nothing’s got through since Friday. Turn notifications off and on there.'], [{ state: 'failing', here: true }, 'This device. Nothing’s got through yet. Turn notifications off and on here.'], [{ state: 'lost' }, 'Stopped on 14 December'], [{ state: 'lost', made: '2026-12-21T09:00:00Z' }, 'Stopped yesterday'], [{ state: 'lost', made: '2026-12-22T09:00:00Z' }, 'Stopped at 09:00'],
    [{ sent: '2026-12-22T09:20:00Z', weather: 'left' }, 'The last one got through at 09:20. It leaves rain and warnings to Weather, on a device of the same name'], [{ here: true, sent: '2026-12-22T09:20:00Z', weather: 'also' }, 'This device. The last one got through at 09:20. Rain and warnings come here as well as to Weather'],
  ] as [Partial<NoticeDevice>, string][]) assert.equal(deviceSaid(dev(d), CLOCK), said);
  // (two of the same name are told apart by when each was turned on)
  const all = [dev({ id: 'a', sent: '2026-12-22T08:30:00Z' }), dev({ id: 'b', here: true, made: '2026-12-22T10:40:00Z' }), dev({ id: 'c', name: 'iPad, Safari' }), dev({ id: 'd', name: 'iPad, Safari', only: 'weather' })]; assert.deepEqual(all.map((d) => hasTwin(d, all)), [true, true, false, false]);
  assert.deepEqual(all.slice(0, 2).map((d) => deviceSaid(d, CLOCK, true)), ['On since 14 December. The last one got through at 08:30', 'This device. On since 10:40. Nothing’s been sent to it yet']);
});
test('how a test went, on each, and what to do about it', () => {
  assert.deepEqual((['sent', 'refused', 'gone', 'later'] as const).map((w) => wentSaid(w, false, true)), ['Sent', 'It refused it. Turn notifications off and on there.', 'It has stopped them. Turn notifications on again there.', 'It couldn’t be reached just now. Try again in a few minutes.']); assert.equal(wentSaid('sent', true, true), 'It arrived here');
  assert.match(testSaid([{ went: 'sent' }, { went: 'gone' }], false), /^Sent\. Nothing arrived\?/); assert.match(testSaid([{ went: 'sent' }], true), /silencing/); assert.equal(testSaid([{ went: 'gone' }], false), 'It didn’t go to any device.');
});
test('Day says so only when nothing reaches any device and something was missed because of it', () => {
  const list = (devices: Partial<NoticeDevice>[], missed: Missed[]): Notices => ({ devices: devices.map(dev), missed }), bad: Partial<NoticeDevice>[] = [{ state: 'failing' }, { state: 'lost' }];
  assert.equal(unreached(list(bad, [miss(1)]), null, NOW)!.said, '“Tablets 1” didn’t arrive.'); assert.equal(unreached(list(bad, [miss(2), miss(1), miss(0, { why: 'quiet' })]), null, NOW)!.said, '“Tablets 2” and 1 more didn’t arrive.'); assert.ok(unreached(list(bad, [miss(1, { title: 'x'.repeat(200) })]), null, NOW)!.said.length < 90);
  for (const [d, m] of [[[...bad, {}], [miss(1)]], [bad, []], [[], [miss(1)]], [bad, [miss(1, { why: 'quiet' }), miss(2, { why: 'ride' })]]] as [Partial<NoticeDevice>[], Missed[]][]) assert.equal(unreached(list(d, m), null, NOW), null);
});
test('“Not now” hides it for thirty days, or until something new is missed', () => {
  const list = (...missed: Missed[]): Notices => ({ devices: [dev({ state: 'lost' })], missed }), { shut } = unreached(list(miss(2), miss(1)), null, NOW)!; assert.equal(unreached(list(miss(2), miss(1)), shut, NOW + 29 * 864e5), null); assert.equal(unreached(list(miss(2)), shut, NOW), null, 'one has been cleared'); assert.ok(unreached(list(miss(2), miss(1)), shut, NOW + 30 * 864e5)); assert.ok(unreached(list(miss(3), miss(2)), shut, NOW)); assert.ok(unreached(list(miss(2, { at: '2026-12-22T11:00:00Z' })), shut, NOW), 'its number can be used again');
});
test('what was missed is told apart from what waited, and nothing’s left out', () => {
  assert.deepEqual(groupsOf([miss(3, { why: 'ride' }), miss(2), miss(1, { why: 'quiet' }), miss(0)]).map((g) => [g.title, g.all.map((m) => m.id)]), [['What you missed', ['2', '0']], ['While it was quiet', ['1']], ['While you were out', ['3']]]); assert.deepEqual(groupsOf([]), []);
});
test('quiet hours there and back, and the usual ones to begin with', () => {
  assert.deepEqual(hoursOf('23:00-06:30'), { on: true, from: '23:00', to: '06:30' }); for (const none of [null, undefined, '']) assert.deepEqual(hoursOf(none), { on: false, from: '22:00', to: '07:00' }); assert.deepEqual(KINDS.map((k) => k.kind), ['mail', 'weather', 'money', 'fitness', 'space'], 'none for what doesn’t exist yet');
});
