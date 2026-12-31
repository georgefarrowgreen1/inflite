// HEARD: what a real page goes on showing, and for how long. On the real services in the household of scene.ts, with streams that count, somebody else changes
// things while Maya looks about: as it always is; with what's said of a change thrown away on its way; with her sync refused; and with two said at once, one that
// says where to look and one that only says something's changed. After each she comes to every page that may be trusted, and it's held against what InFlite says.
// says.test.ts proves that each change is said. This is about what's made of it. Run one with --test-name-pattern.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Page, WebSocketRoute } from 'playwright'; import type { LiveNote, RouteName } from '@inflite/contract'; import { goodFor } from '../../packages/client/src/trust.ts';
import type {} from './heard-hands.ts'; import { household } from './says-home.ts'; import { differs, plain, wait, type Asked } from './says.ts'; import type { World } from './says-ways.ts'; import { addDays } from '../../app/src/parts/words.ts';

let x: World, stop: () => Promise<void>, p: Page, pages: Asked[];
/** What's between her page and the stream. `lose`: thrown away. `hold`: kept back, to be let go together. */
const way = { lose: null as null | ((n: LiveNote) => boolean), hold: null as null | string[], lost: 0, socks: new Set<{ page: WebSocketRoute; far: WebSocketRoute }>(), sync: true, asked: [] as string[] };
before(async () => {
  ({ x, stop } = await household({ page: true, entry: 'tests/e2e/heard-hands.ts', vars: { live: { MARKS: 'on' } } })); const c = x.maya.device.context; p = x.maya.device.page;
  await c.routeWebSocket(/\/v2\/live/, (page) => {
    const far = page.connectToServer(), one = { page, far }; way.socks.add(one); far.onMessage((m) => { const n = String(m)[0] === '{' ? JSON.parse(String(m)) as LiveNote : null; if (n?.t === 'changed') { if (way.lose?.(n)) { way.lost++; return; } if (way.hold) { way.hold.push(String(m)); return; } } page.send(m); });
    const gone = () => { way.socks.delete(one); }; far.onClose((code) => { gone(); void page.close({ code: code === 1000 ? 1000 : 3000 }); }); page.onClose(() => { gone(); void far.close(); });
  });
  await c.route('**/v2/sync?*', (r) => way.sync ? r.fallback() : r.fulfill({ status: 503, json: { error: { code: 'busy', message: 'Not just now.', request: 'r' } } })); p.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/v2/')) way.asked.push(u.pathname + u.search); });
  const { today, ids } = x, q = (o: object) => `?${new URLSearchParams(o as Record<string, string>)}`;
  pages = [['day.get', `/v2/day${q({ from: today })}`], ['people.list', '/v2/people'], ['people.get', `/v2/people/${ids.nan}`], ['library.get', '/v2/library'], ['items.list', `/v2/items${q({ type: 'task' })}`], ['items.get', `/v2/items/${ids.dinner}`], ['spaces.list', '/v2/spaces'], ['photo.list', '/v2/photos'], ['rules.list', '/v2/rules'], ['weather.choices', '/v2/weather/choices'], ['mail.list', '/v2/mail/threads'], ['mail.addresses', '/v2/mail/addresses'], ['connections.list', '/v2/connections'], ['fitness.get', '/v2/fitness'], ['plan.get', `/v2/fitness/plan${q({ from: today, to: addDays(today, 7) })}`], ['season.get', '/v2/fitness/season'], ['astra.home', '/v2/astra'], ['bin.list', '/v2/bin'], ['journal.list', '/v2/journal']];
  await p.clock.install(); await p.goto('/about').catch(() => {}); await p.reload(); await p.waitForFunction(() => !!globalThis.looks && hands.data.state.value === 'in'); await wait(3000); await look();
}, { timeout: 118_000 });
after(async () => { await stop?.(); });

const askOf = ([name, path]: Asked): object => { const u = new URL(path, 'http://x'), query = Object.fromEntries(u.searchParams), id = /^(people|items)\.get$/.test(name) ? u.pathname.split('/').at(-1) : undefined; return { ...(Object.keys(query).length ? { query } : {}), ...(id ? { params: { id } } : {}) }; };
interface Shown { name: RouteName; path: string; /** where it isn't what InFlite says now */ old: string | null; asked: boolean }
/** Comes to every one of them, one after another, waits until what's there is thought to be good, and leaves again: which weren't what InFlite says, and which had to be asked for since the last time (what's on every page, as whose photo is whose, is asked for as soon as it's heard of). */
let seen = 0;
async function look(some = pages): Promise<Shown[]> {
  // (an answer three seconds old isn't thought about at all)
  await p.clock.runFor(3100); const keys = some.map(([n, path]) => ({ name: n, key: path, ask: askOf([n, path]) }));
  await p.evaluate((all) => { for (const a of all) looks.open(a.key, a.name, a.ask); }, keys); await p.waitForFunction((all) => all.every((k) => looks.sure(k)), keys.map((k) => k.key), { timeout: 20_000, polling: 50 }); await wait(400);
  const [shown, truth] = await Promise.all([p.evaluate((all) => all.map((k) => looks.at(k)), keys.map((k) => k.key)), Promise.all(some.map(([n, path]) => x.maya.ok(n, path)))]), asked = new Set(way.asked.slice(seen)); seen = way.asked.length; await p.evaluate((all) => { for (const k of all) looks.close(k); }, keys.map((k) => k.key));
  return some.map(([name, path], i) => ({ name, path, old: differs(plain(shown[i]), plain(truth[i])), asked: asked.has(path) }));
}
const old = (all: Shown[]) => all.filter((s) => s.old).map((s) => s.name), had = (all: Shown[]) => all.filter((s) => s.asked).map((s) => s.name);
const post = (path: string, body: unknown = {}, method = 'POST', who = x.maya) => who.ok('health', path, { method, body });
let n = 0; /** One of each kind, by Tom or on another device of hers. What each is about, and which pages have it. */
const CHANGES: [say: string, go: () => Promise<unknown>, has: RouteName][] = [
  ['a to-do for everyone at home, by Tom', () => x.tom.make({ type: 'task', title: `Fetch the milk ${++n}`, space: x.ids.home, data: { due: x.today } } as never), 'day.get'],
  ['the space’s own name', async () => { const { spaces } = await x.maya.ok('spaces.list', '/v2/spaces'), s = spaces.find((y) => y.id === x.ids.home)!; await post(`/v2/spaces/${s.id}`, { version: s.version, name: `Home ${++n}` }, 'PATCH', x.tom); }, 'spaces.list'],
  ['a letter', async () => { await x.s.deliver('ada@lind.example', (await x.maya.ok('mail.addresses', '/v2/mail/addresses')).addresses[0]!.address, `From: Ada Lind <ada@lind.example>\r\nTo: maya@inflite.ai\r\nSubject: Keswick ${++n}\r\nDate: ${new Date().toUTCString()}\r\nMessage-ID: <k${n}@says.example>\r\nContent-Type: text/plain\r\n\r\nShall we?\r\n`); await wait(2500); }, 'mail.list'],
  ['a rule of hers, on another device', () => post('/v2/rules/birthdays', { mode: ++n % 2 ? 'suggest' : 'quiet' }, 'PUT'), 'rules.list'],
  ['her training, on another device', async () => { const { version } = await x.maya.ok('fitness.get', '/v2/fitness'); await post('/v2/fitness', { version, settings: { days: [45, 60, 0, 60, 0, 150, 60 + ++n], level: 'regular' } }, 'PATCH'); await wait(1500); }, 'fitness.get'],
  ['Tom’s photo', () => x.tom.ok('photo.put', '/v2/photos/me', { method: 'PUT', body: Buffer.concat([x.jpeg, Buffer.from([++n])]) as never }), 'photo.list'],
  ['a calendar of hers that’s paused', async () => { const { connections } = await x.maya.ok('connections.list', '/v2/connections'), c = connections.find((y) => y.id.startsWith('calendar-link~'))!; await post(`/v2/connections/${encodeURIComponent(c.id)}`, { paused: ++n % 2 === 1 }, 'PATCH'); }, 'connections.list'],
];
const change = async (...some: typeof CHANGES) => { for (const [, go] of some) await go(); await wait(1200); };

test('nothing has changed: she comes to every page again, and none is asked for', async () => {
  const again = await look(); assert.deepEqual([had(again), old(again)], [[], []]);
});
test('as it always is: each change is on the pages it’s about when she next comes to them, and the rest aren’t asked for', { timeout: 110_000 }, async (t) => {
  for (const c of CHANGES) { await change(c); const s = await look(); t.diagnostic(`${c[0]}: asked for ${had(s).join(', ') || 'nothing'}`); assert.deepEqual(old(s), [], c[0]); assert.ok(had(s).includes(c[2]), `${c[0]} is on ${c[2]}`); assert.ok(had(s).length < pages.length, `${c[0]} is on every page`); }
});
test('and it’s on the page she has open without her doing anything', async () => {
  const [name, path] = pages[0]!, key = 'open'; await p.evaluate(([k, n, a]) => looks.open(k, n, a), [key, name, askOf(pages[0]!)] as const); await change(CHANGES[0]!); const title = `Fetch the milk ${n}`;
  await p.waitForFunction(([k, t]) => JSON.stringify(looks.at(k!))?.includes(t!), [key, title], { timeout: 5000 }); assert.equal(differs(plain(await p.evaluate((k) => looks.at(k), key)), plain(await x.maya.ok(name, path))), null); await p.evaluate((k) => looks.close(k), key);
});
test('two at once, one that says where to look and one that doesn’t: both are found', async () => {
  way.hold = []; await change(CHANGES[0]!, CHANGES[1]!); const held = way.hold; way.hold = null; const notes = held.map((h) => JSON.parse(h) as Extract<LiveNote, { t: 'changed' }>); assert.ok(notes.some((y) => y.kind === 'items' && y.seq !== undefined) && notes.some((y) => y.kind === 'items' && y.seq === undefined), held.join(' '));
  for (const h of held) for (const s of way.socks) s.page.send(h); await wait(800); const s = await look(); assert.deepEqual(old(s), []); for (const y of ['day.get', 'spaces.list'] as const) assert.ok(had(s).includes(y), y);
});
test('her sync is refused: nothing’s trusted, so every page asks as it always did, and once it’s answered they’re trusted again', { timeout: 60_000 }, async () => {
  way.sync = false; let s: Shown[]; try { await change(CHANGES[0]!); s = await look(); } finally { way.sync = true; } assert.deepEqual(old(s), []); assert.deepEqual(had(s), pages.map(([y]) => y));
  for (let i = 0; i < 20; i++) { await p.clock.runFor(8000); await wait(300); await look(); if (!had(await look()).length) return; } assert.fail('They’re still asked for every time.');
});
test('what was said is lost, and the stream drops: as it opens again it says how things stand, and it’s all put right', { timeout: 60_000 }, async () => {
  way.lose = () => true; try { await change(...CHANGES); } finally { way.lose = null; } const before = await look(); assert.ok(old(before).length > 2, `only ${old(before).join(', ')} went on as it was`);
  for (const s of way.socks) { void s.far.close(); void s.page.close({ code: 3000 }); } for (let i = 0; i < 10; i++) { await p.clock.runFor(1500); await wait(400); } const s = await look(); assert.deepEqual(old(s), []);
});
test('what was said is lost, and nothing else happens: each goes on as it was for no longer than it’s good for', { timeout: 100_000 }, async (t) => {
  // (however many minutes the longest is good for, the page's clock goes on by them. A stream it has heard nothing on for a while proves itself first, as it would)
  way.lose = () => true; await change(...CHANGES); const first = await look(); t.diagnostic(`as they were: ${old(first).join(', ')}`); assert.ok(old(first).length > 2);
  const mins = (s: Shown) => goodFor(s.name, askOf([s.name, s.path]))!.mins; let gone = 0;
  for (const m of [...new Set(pages.map(([name, path]) => mins({ name, path, old: null, asked: false })))].sort((a, b) => a - b)) { for (; gone <= m; gone += 10) await p.clock.fastForward(10 * 60e3); await wait(1500); const s = await look(); t.diagnostic(`after ${m} minutes: ${old(s).join(', ') || 'none'}`); assert.deepEqual(s.filter((y) => y.old && mins(y) <= m).map((y) => `${y.name} ${y.old}`), [], `${m} minutes on`); }
  way.lose = null;
});
