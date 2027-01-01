// How much InFlite asks for, on the real services, with streams that count what changes: never more than these. In one household nothing happens while it's shut.
// In the other life goes on: a letter comes, a calendar's read and so is a Drive, and none of that is any reason for Today or Fitness to ask again.
// What's shown being right is heard.test.ts's and trust.test.ts's; this is only that it isn't asked for without a reason. ASKS=file.json writes down every one by its name.
import { after, afterEach, before, test, type TestContext } from 'node:test'; import assert from 'node:assert/strict'; import { writeFileSync } from 'node:fs';
import { Response as Said } from 'miniflare'; import type { Browser, BrowserContext, Page } from 'playwright';
import { pretendDrive } from '../../connectors/test/pretend-drive.ts'; import { addDays, instantOn, weekday } from '../../app/src/parts/words.ts'; import { launch } from '../../tools/browser.mjs';
import { counting, hidden, phone, pictures, tally, things, wait, type Asked } from './counting.ts'; import type {} from './hands.ts'; import { outside, scene, ZONE, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';

/** The most each may ask for, pictures apart. Before any of this it was, in the same household: 10 and 11 to open and to come back, 5 and 12 for a tick, 4 to 9 for somebody else's, 10 for the second time round, 23 and 46 in the iPhone app. */
const MOST = { soon: 7, later: 12, morning: 16, back: 6, tick: 3, ticks: 5, again: 3, phoneFirst: 10, phoneAll: 16 };
/** Somebody else's change, on each page: the sync, and what's on that page and has it. The shopping's a document, as a route is, and Fitness is made from those. */
const THEIRS = { '/': 6, '/people': 3, '/fitness': 6, '/library': 5, '/week': 3, '/month': 3, '/mail': 3 };
let s: Stack, b: Browser, c: Scene, ctx: BrowserContext, asks: ReturnType<typeof counting>; const drive = pretendDrive({ who: 'maya@example.com' }), wrote: Record<string, unknown> = {};
before(async () => {
  const google = async (u: URL, r: { method: string; headers: unknown; arrayBuffer(): Promise<ArrayBuffer> }) => { const h = Object.fromEntries(r.headers as Iterable<[string, string]>), form = /urlencoded|json/.test(h['content-type'] ?? ''), raw = ['GET', 'HEAD'].includes(r.method) ? undefined : await r.arrayBuffer(), a = await drive.answer(u.href, { method: r.method, headers: h, body: raw && (form ? new TextDecoder().decode(raw) : raw) }); return new Said(a.status === 308 || a.status === 204 ? null : await a.arrayBuffer(), { status: a.status, headers: Object.fromEntries(a.headers) }); };
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', vars: { live: { MARKS: 'on', GOOGLE_ID: 'id', GOOGLE_SECRET: 'hush' } }, outside: (u, r) => /googleapis\.com$/.test(u.host) ? google(u, r) : outside(u) }), launch()]);
  c = await scene(s, b, { open: ['maya'] }); ctx = c.maya.device.context; ctx.setDefaultTimeout(15_000); const p = c.maya.device.page;
  // (as if Chat had always lived here)
  const chat = await s.db('chat'); for (const k of ['home', 'told']) await chat.prepare("UPDATE facts SET v = 'here' WHERE k = ?1").bind(k).run();
  // her Drive's connected, as she'd do it
  await ctx.route('https://accounts.google.com/**', async (r) => { const u = new URL(r.request().url()), back = new URL(u.searchParams.get('redirect_uri')!); back.searchParams.set('state', u.searchParams.get('state')!); back.searchParams.set('code', 'c0de'); await r.fulfill({ status: 302, headers: { location: back.href } }); });
  await p.goto(`${s.url}/settings/storage`); for (const name of ['Connect Google Drive', 'Continue to Google']) await p.getByRole('button', { name }).last().click(); await p.locator('dialog[open]').getByText('Your Drive’s connected').waitFor(); await p.close();
  asks = counting(ctx);
}, { timeout: 118_000 });
after(async () => { if (process.env.ASKS) writeFileSync(process.env.ASKS, JSON.stringify(wrote, null, 1)); await b?.close(); await s?.stop(); });

afterEach(async () => { for (const p of ctx?.pages() ?? []) await p.close(); });

/* ---- what the tests are made of ---- */
/** Hours by her own clock, from ten this morning: the page's is put to it, whatever the time is here. */
const at = (hours: number) => Date.parse(instantOn(ZONE, c.today, '10:00')) + hours * 3600e3, clock = (hours: number) => ctx.clock.setSystemTime(at(hours));
const open = async (path = '/') => { const p = await ctx.newPage(); await p.goto(path); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); return p; };
const to = async (p: Page, path: string, ms = 2500) => { await p.evaluate((x) => hands.router.go(x), path); await wait(ms); };
const PLACES = ['/people', '/fitness', '/library', '/'];
/** Every place looked at, and all it asked for kept. */
const round = async (p: Page) => { for (const x of [...PAGES, '/']) await to(p, x); }; const PAGES = ['/people', '/fitness', '/library', '/week', '/month', '/mail'];
/** Each as it came, with what the stream said between them. */
const order = (all: Asked[]) => { const from = all[0]?.at ?? 0, to = all.at(-1)?.at ?? 0; return [...all.map((x) => ({ at: x.at, is: `${x.name} ${x.path}` })), ...asks.heard.filter((x) => x.at > from - 2000 && x.at < to + 100).map((x) => ({ at: x.at, is: `heard ${x.said}` }))].sort((x, y) => x.at - y.at).map((x) => `${x.at - from} ms ${x.is}`); };
const say = (t: TestContext, what: string, all: Asked[], most: number) => { const some = things(all); wrote[what] = { asked: some.length, most, pictures: pictures(all).length, by: tally(all), order: order(all) }; t.diagnostic(`${what}: ${some.length} of ${most} ${JSON.stringify(tally(all))}`); };
const within = (t: TestContext, what: string, all: Asked[], most: number) => { say(t, what, all, most); assert.ok(things(all).length <= most, `${what}: ${things(all).length}, and ${most} is the most\n${order(all).join('\n')}`); };
const none = (all: Asked[], ...names: RegExp[]) => { for (const n of names) assert.deepEqual(all.filter((x) => n.test(x.name)).map((x) => x.path), [], `${n}`); };
/** Somebody else's: Tom changes the shopping, which is in the space at home. */
const theirs = async () => { const { item } = await c.tom.ok('items.get', `/v2/items/${c.ids.shopping}`); await c.tom.ok('items.change', `/v2/items/${item.id}`, { method: 'PATCH', body: { version: item.version, title: `Shopping ${Date.now() % 1e6}` } }); };
const task = (title: string) => c.maya.make({ type: 'task', title, data: { due: c.today } }), tick = (p: Page, id: string) => p.evaluate((x) => { hands.data.items.change(x, { data: { done: new Date().toISOString() } }); }, id);

test('opened again with everything kept: ten minutes on, later that day, and the next morning', { timeout: 118_000 }, async (t) => {
  await ctx.clock.install({ time: at(0) }); let p = await open(); await round(p); await wait(3000); await p.close();
  for (const [what, hours, most] of [['soon', .1, MOST.soon], ['later', 7.5, MOST.later], ['morning', 22, MOST.morning]] as const) { await clock(hours); const all = await asks.during(async () => { p = await open(); }); await p.close(); within(t, what, all, most); assert.ok(all.some((x) => x.name === 'me.get') && all.some((x) => x.name === 'sync.pull'), 'and it did look'); if (what === 'soon') none(all, /^(people|library|fitness|spaces|mail)\./); }
});
test('come back to after twenty seconds, and to a page looked at a second time', { timeout: 118_000 }, async (t) => {
  await clock(23); const p = await open(); await round(p); await hidden(p, true); await wait(22_000); within(t, 'back', await asks.during(() => hidden(p, false)), MOST.back);
  await wait(500); const all = await asks.during(async () => { for (const x of PLACES) await to(p, x); }); within(t, 'again', all, MOST.again); await p.close();
});
test('something ticked on Today, in one tab and with two open', { timeout: 118_000 }, async (t) => {
  await clock(23.2); const [one, two] = await Promise.all([task('Post the parcel'), task('Ring the vet')]), p = await open(); await wait(5000); within(t, 'tick', await asks.during(() => tick(p, one.id)), MOST.tick);
  const q = await open(); await wait(5000); const all = await asks.during(() => tick(p, two.id)); within(t, 'ticks', all, MOST.ticks); for (const x of [p, q]) assert.equal(all.filter((y) => y.page === x && y.name === 'day.get').length, 1, 'each asks for its day'); await p.close(); await q.close();
});
test('something of somebody else’s changes, on each page', { timeout: 118_000 }, async (t) => {
  // (her run in three days' time is under Coming up, with its picture, which is in the answer for its own week: from a Friday on, that's one more)
  const p = await open(), over: string[] = [], most = { ...THEIRS, '/': THEIRS['/'] + (weekday(addDays(c.today, 3)) < weekday(c.today) ? 1 : 0) }; await round(p); for (const path of ['/', ...PAGES]) { await to(p, path, 3500); const all = await asks.during(theirs, { least: 3500, still: 2000 }); say(t, `theirs ${path}`, all, most[path as '/']); over.push(...things(all).length > most[path as '/'] ? [`${path}: ${things(all).length}\n${order(all).join('\n')}`] : []); assert.ok(all.some((x) => x.name === 'sync.pull'), 'and it was heard'); } assert.deepEqual(over, []);
});
test('while it was shut a letter came, and a calendar and her Drive were read: Today and Fitness are as they were', { timeout: 118_000 }, async (t) => {
  await clock(24); let p = await open(); await round(p); await wait(2000); await p.close(); const { connections } = await c.maya.ok('connections.list', '/v2/connections'), read = connections.filter((x) => /^(calendar-link~|google-drive$)/.test(x.id)); assert.equal(read.length, 2, connections.map((x) => x.id).join(' '));
  await s.deliver('ada@lind.example', c.address, `From: Ada Lind <ada@lind.example>\r\nTo: ${c.address}\r\nSubject: Saturday\r\nDate: ${new Date().toUTCString()}\r\nMessage-ID: <asks@lind.example>\r\nContent-Type: text/plain\r\n\r\nAre you about?\r\n`); for (const x of read) await c.maya.ok('connections.set', `/v2/connections/${encodeURIComponent(x.id)}`, { method: 'PATCH', body: { sync: true } }); await wait(4000);
  await clock(24.1); let all = await asks.during(async () => { p = await open(); }); within(t, 'busy', all, MOST.soon); none(all, /^(day|fitness)\./); all = await asks.during(() => to(p, '/fitness')); none(all, /^(day|fitness)\./); all = await asks.during(() => to(p, '/mail')); assert.ok(all.some((x) => x.name === 'mail.list'), 'and Mail asks'); await p.getByText('Saturday').first().waitFor(); await p.close();
});
test('the iPhone app, opened with everything kept: the first two seconds, and until every page is ready', { timeout: 118_000 }, async (t) => {
  await ctx.addInitScript(phone); await clock(24.2); let p = await open(); const ready = () => p.waitForFunction(() => ['/', '/week', '/people', '/fitness', '/library', '/month'].every((x) => papers[x]), undefined, { timeout: 60_000 }); await ready(); await wait(4000); await p.close();
  await clock(24.3); const all = await asks.during(async () => { p = await open(); await ready(); }, { most: 70_000 }), from = all[0]!.at; say(t, 'phoneAll', all, MOST.phoneAll); within(t, 'phoneFirst', all.filter((x) => x.at - from <= 2000), MOST.phoneFirst); within(t, 'phoneAll', all, MOST.phoneAll); await p.close();
});
