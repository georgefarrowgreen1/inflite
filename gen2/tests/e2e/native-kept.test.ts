// Finding anything, a file, a space and the bin as the iPhone app has them, from the web page’s side: a pretend app that’s told what’s on each, by the real web page, for a
// real household (as native-pages.test.ts), and pressing things on them does what the page’s own buttons do.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from 'playwright'; import type { Paper, Row } from '../../app/src/native/paper.ts'; import type { FitsParts } from '../../app/src/native/parts-fits.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE, carried, device, join, type Device } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import { fit, ridden } from '../../app/test/fit-made.ts'; import { Response as Said } from 'miniflare'; import { market } from '../../tools/older/prices.mjs'; import type {} from './hands.ts';

interface Says { do: string; path?: string; paper?: Paper; text?: string; act?: { id: string; label: string } }
interface Given { heard: Says[]; papers: Record<string, Paper | null>; path: string; says(d: object): void }
declare global { var given: Given }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.1.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 8 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  const given: Given = globalThis.given = { heard: [], papers: {}, path: '', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: Says & { on?: boolean; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; given.heard.push(m);
    if (m.do === 'native.at') given.path = m.path!; if (m.do === 'native.paper') given.papers[m.paper!.at] = m.paper!; if (m.do === 'native.none') given.papers[m.path!] = null;
    if (m.do === 'native.use') hello.native = m.on ? 'on' : 'off'; if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'native.use' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
declare global { var drew: number }
const OUT = process.env.SHOTS ?? '/tmp/inflite2-native-kept';
let s: Stack, b: Browser, c: Scene, p: Page; const m = market({ open: true });
before(async () => {
  mkdirSync(OUT, { recursive: true }); s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => { const said = m.answer(u.href); return said ? new Said(said.text, { status: said.status, headers: { 'content-type': said.type } }) : outside(u); }, vars: { live: { MOVES: '', MARKS: process.env.MARKS ?? 'off' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page;
  await c.maya.device.context.addInitScript(standIn);
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

const go = async (to: string) => { await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); };
/** What the page says there, once it's stopped changing. */
async function paper(path: string): Promise<Paper> {
  await p.waitForFunction((at) => !!given.papers[at], path, { timeout: 12_000 }); let was = ''; for (let i = 0; i < 40; i++) { const now = await p.evaluate((at) => JSON.stringify(given.papers[at]), path); if (now === was && i > 2) break; was = now; await p.waitForTimeout(250); }
  const it = JSON.parse(was) as Paper; writeFileSync(`${OUT}/${path.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'today'}.json`, JSON.stringify(it, null, 1)); return it;
}
const rows = (x: Paper): Row[] => x.parts.flatMap((q) => q.k === 'list' ? q.rows : []), words = (x: Paper) => JSON.stringify(x);
/** What must hold of every one: what's pressed is there to press, nothing's said twice by the same id, and there's one main thing to do at most. */
function sound(x: Paper, at: string): void {
  assert.equal(x.at, at); assert.ok(x.title.trim(), 'no title'); assert.ok(x.parts.length || x.says, 'nothing on it');
  const all = rows(x).map((r) => r.id); assert.deepEqual(all.filter((id, i) => all.indexOf(id) !== i), [], 'the same id twice'); assert.doesNotMatch(words(x), /undefined|\[object|NaN|Invalid Date/);
  assert.ok((words(x).match(/"kind":"go"/g) ?? []).length <= 1, 'more than one main button');
}
const press = (at: string, id: string, value?: string) => p.evaluate(([at, id, value]) => given.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const);

type Of<K extends string> = Extract<Paper['parts'][number], { k: K }>; const part = <K extends string>(x: Paper, k: K) => x.parts.find((q) => q.k === k) as Of<K> | undefined;
/** The page, once it says this. */
async function once(path: string, good: (x: Paper) => boolean): Promise<Paper> { let x: Paper | null = null; for (let i = 0; i < 60; i++) { x = await p.evaluate((at) => given.papers[at] ?? null, path); if (x && good(x)) return x; await p.waitForTimeout(200); } assert.fail(`it stayed as ${JSON.stringify(x)?.slice(0, 900)}`); }
const clean = () => assert.deepEqual(c.maya.device.errors.splice(0), []);

test('what’s typed is said back at once, what’s found has its words picked out, and it’s kept for next time', { timeout: 60_000 }, async () => {
  const it = await c.maya.make({ type: 'document', title: 'Paint for the shed', data: { kind: 'note', body: '<p>Two tins of heron grey</p>' } } as never); await go('/search'); sound(await paper('/search'), '/search'); await press('/search', 'q', 'hero'); assert.equal(part(await once('/search', (x) => part(x, 'find')?.value === 'hero'), 'find')!.value, 'hero'); await press('/search', 'q', 'heron');
  const x = await once('/search', (y) => words(y).includes(it.id)), row = x.parts.flatMap((q) => q.k === 'found' ? q.rows : []).find((r) => r.id === `found:${it.id}`); assert.ok(row); assert.ok(row.words?.some((w) => w.on && w.t.toLowerCase() === 'heron'), JSON.stringify(row)); assert.equal(row.href, `/note/${it.id}`);
  await press('/search', 'q:enter'); await press('/search', 'q', 'shed'); assert.equal(part(await once('/search', (y) => !!part(y, 'best')), 'best')!.name, 'Paint for the shed'); await press('/search', 'q', ''); await once('/search', (y) => rows(y).some((r) => r.title === 'heron')); await press('/search', 'again:0'); await once('/search', (y) => part(y, 'find')?.value === 'heron'); clean();
});
test('a file has its words in it, its folder and what goes with it, and is changed and removed from its corner', { timeout: 60_000 }, async () => {
  const long = Array.from({ length: 90 }, (_, i) => `Day ${i + 1}, ${1000 + i}`).join('\n'), it = await c.maya.file('Meter readings.txt', 'text/plain', Buffer.from(long)), at = `/file/${it.id}`; await go(at); const x = await once(at, (y) => !!part(y, 'leaf')?.words); sound(x, at); assert.ok(part(x, 'leaf')!.words!.includes('Day 3, 1002') && !part(x, 'leaf')!.words!.includes('Day 90')); assert.equal(part(x, 'leaf')!.more?.label, 'Show the rest');
  await press(at, 'words'); await once(at, (y) => !!part(y, 'leaf')?.words?.includes('Day 90')); const menu = x.acts!.at(-1)!.acts!, id = (label: string) => menu.find((m) => m.label === label)?.id; assert.ok(id('Replace it') && id('Link something'), JSON.stringify(menu)); const got = p.waitForEvent('download'); await press(at, 'open'); assert.match((await got).suggestedFilename(), /^Meter readings/);
  await press(at, id('Remove')!); await p.waitForFunction((x) => location.pathname !== x, at); await go('/bin'); const bin = await once('/bin', (y) => words(y).includes('Meter readings')); sound(bin, '/bin'); const gone = bin.parts.flatMap((q) => q.k === 'gone' ? q.rows : []).find((r) => r.title.startsWith('Meter readings'))!; assert.equal(gone.left, 30);
  await press('/bin', gone.back.id); await once('/bin', (y) => !words(y).includes('Meter readings')); let is = false; for (let i = 0; i < 30 && !is; i++) { is = await c.maya.ok('items.get', `/v2/items/${it.id}`).then(() => true, () => false); if (!is) await p.waitForTimeout(200); } assert.ok(is, 'it wasn’t put back'); clean();
});
test('several in the bin are chosen, and emptying it is asked first', { timeout: 60_000 }, async () => {
  const it = await c.maya.make({ type: 'document', title: 'Old list', data: { kind: 'note', body: '<p>x</p>' } } as never) as { id: string; version: number }; await c.maya.ok('items.remove', `/v2/items/${it.id}?version=${it.version}`, { method: 'DELETE' }); await go('/bin'); const x = await once('/bin', (y) => words(y).includes('Old list')), choose = x.acts!.find((a) => a.id === 'more')?.acts?.find((a) => a.id === 'choose'); assert.ok(choose);
  await press('/bin', 'choose'); const y = await once('/bin', (z) => z.parts.some((q) => q.id === 'chosen')), row = y.parts.flatMap((q) => q.k === 'gone' ? q.rows : []).find((r) => r.title === 'Old list')!; assert.equal(row.chosen, false); await press('/bin', row.id); await once('/bin', (z) => z.says === '1 chosen'); await press('/bin', 'back'); await once('/bin', (z) => !words(z).includes('Old list')); clean();
});
test('a space says who’s in it, what the others did and what’s kept there', { timeout: 60_000 }, async () => {
  const { spaces } = await c.maya.ok('spaces.list', '/v2/spaces'), home = spaces.find((x) => x.kind === 'household')!, at = `/space/${home.id}`, it = await c.tom.make({ type: 'document', title: 'Boiler codes', space: home.id, data: { kind: 'note', body: '<p>x</p>' } } as never); await go(at); const x = await once(at, (y) => words(y).includes(it.id) && y.parts.some((q) => q.id === 'news') && !!part(y, 'within')?.items.some((i) => i.name === 'Boiler codes')); sound(x, at); assert.equal(x.title, home.name); assert.ok(x.hero); assert.ok(part(x, 'within')!.items.some((i) => i.name === 'Boiler codes')); assert.ok(x.parts.some((q) => q.id === 'who' && q.k === 'list' && q.rows.length === home.members.length)); clean();
  await p.evaluate((to) => { hands.router.go(to); }, `${at}?show=people`); await p.waitForFunction((to) => given.papers[to] !== undefined || Object.keys(given.papers).some((k) => k.includes('show=people')), at); clean();
});
test('keeping an eye on a company follows it, once, and it’s there until they stop', { timeout: 60_000 }, async () => {
  const kept = async () => (await c.maya.ok('items.list', '/v2/items?type=money&limit=100')).items.filter((i) => i.type === 'money' && i.data.symbol === 'MPLW'), at = '/money/company?symbol=MPLW'; await go(at); const key = await p.evaluate(() => location.pathname);
  const x = await once(key, (y) => words(y).includes('Keep an eye on it')); assert.equal((await kept()).length, 0); await press(x.at, 'follow'); await press(x.at, 'follow');
  await p.waitForFunction(() => location.pathname.startsWith('/money/held/')); const its = await p.evaluate(() => location.pathname), y = await once(its, (q) => !!part(q, 'stock')?.line); assert.ok(!words(y).includes('Keep an eye on it')); sound(y, its);
  let all = await kept(); for (let i = 0; i < 40 && !all.length; i++) { await p.waitForTimeout(200); all = await kept(); } await p.waitForTimeout(600); all = await kept(); assert.deepEqual(all.map((i) => [i.type === 'money' && i.data.kind, `/money/held/${i.id}`]), [['watch', its]]);
  await press(its, 'remove'); for (let i = 0; i < 40 && all.length; i++) { await p.waitForTimeout(200); all = await kept(); } assert.equal(all.length, 0); clean();
});

/* ---- what the app keeps to open on (app/src/native/keep.ts) ---- */
// A phone of their own, that keeps pages as ios/Native/Frame/KeptPages.swift does: one that's over by the time it's got to is turned away, one that's over by the next opening is thrown
// away then, and all of them go when nobody's signed in. What's on it outlives the page, as a phone's files do.
interface Held { /** what it opened on, before the web page had said a thing */ on: Record<string, string>; /** all that's written on it, good or not */ files(): Record<string, { json: string; till: number }>; /** every page of Fitness it's been given since, in turn */ given: Paper[] }
declare global { var held: Held }
const keeper = () => {
  const files = () => JSON.parse(localStorage.getItem('pretend.kept') ?? '{}') as ReturnType<Held['files']>, write = (x: object) => localStorage.setItem('pretend.kept', JSON.stringify(x)), good = Object.entries(files()).filter(([, x]) => x.till > Date.now());
  if (top !== self || !/^http/.test(location.protocol)) return; write(Object.fromEntries(good)); globalThis.held = { on: Object.fromEntries(good.map(([at, x]) => [at, x.json])), files, given: [] };
  const hello = { v: 1, app: { version: '3.79.1', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: Number(localStorage.getItem('pretend.native') ?? 11), keeps: true }, native: 'on', pass: JSON.parse(localStorage.getItem('pretend.pass') ?? 'null') as unknown, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; paper?: Paper; till?: string; id?: string; account?: string | null; expires?: string }) => {
    if (m.do === 'native.paper' && m.paper!.at === '/fitness') globalThis.held.given.push(JSON.parse(JSON.stringify(m.paper)) as Paper); if (m.do === 'native.keep' && Date.parse(m.till!) > Date.now()) write({ ...files(), [m.paper!.at]: { json: JSON.stringify(m.paper), till: Date.parse(m.till!) } }); if (m.do === 'out' || m.do === 'hello' && m.account === null) write({});
    if (m.do === 'token.set') { hello.pass = { account: m.account, id: m.id, expires: m.expires }; localStorage.setItem('pretend.pass', JSON.stringify(hello.pass)); } return ['hello', 'native.use', 'token.set'].includes(m.do) ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
const inside = (q: Page) => q.waitForFunction(() => globalThis.hands?.data.state.value === 'in'), ALL = ['/week', '/month', '/people', '/fitness', '/library'];
/** Everything that's kept there, once each of these has something on it and it says `names`. */
async function keptOn(q: Page, names: string[], paths = ALL): Promise<string> {
  let text = '', not: string[] = []; for (let i = 0; i < 160; i++) { const all = await q.evaluate(() => held.files()); text = Object.values(all).map((x) => x.json).join('\n'); not = [...paths.filter((at) => !(JSON.parse(all[at]?.json ?? '{"parts":[]}') as Paper).parts.length), ...names.filter((x) => !text.includes(x))]; if (!not.length) return text; await q.waitForTimeout(250); }
  assert.fail(`it never kept ${not.join(', ')}: ${text.slice(0, 1500)}`);
}
// Somebody with a phone, and another device they do things on. They're in a space of Maya's, with a plan of hers in it that's in their week.
let d: Device, o: Page, q: Page, ben: string, space: string, account: string;
const nowhere = (text: string, name: string) => assert.ok(!text.includes(name), `${name}: ${text.slice(Math.max(0, text.indexOf(name) - 300), text.indexOf(name) + 100)}`), written = (q: Page) => q.evaluate(() => JSON.stringify(held.files()));
/** Within a second of what's kept having nothing of `name` on it, the app's closed, and it's opened again with no connection: the name isn't in what it opens on, on the page itself, nor in anything it keeps from that. */
async function closed(name: string, path: string): Promise<void> {
  await q.waitForFunction((name) => !JSON.stringify(held.files()).includes(name), name, { timeout: 12_000, polling: 20 }); await q.waitForTimeout(400); await q.close(); await d.context.setOffline(true); q = await d.context.newPage(); await q.goto(path); nowhere(JSON.stringify(await q.evaluate(() => held.on)), name);
  await inside(q); await q.waitForTimeout(5000); nowhere(await q.locator('body').innerText(), name); nowhere(await written(q), name);
}
/** There's a connection again, and it's opened afresh. */
async function opened(path: string): Promise<void> { await d.context.setOffline(false); await q.goto(path); await inside(q); await q.waitForFunction(() => hands.data.online.value); }

test('the week, the month, People, Fitness and Library are all there to open on with no connection, and say nothing they weren’t to', { timeout: 110_000 }, async () => {
  space = (await c.maya.ok('spaces.make', '/v2/spaces', { method: 'POST', body: { name: 'Keswick lot', kind: 'group' } })).space.id; const { url } = await c.maya.ok('invite.make', '/v2/invites', { method: 'POST', body: { name: 'Ada', space, role: 'member' } }); await c.maya.make({ type: 'event', title: 'Boat from Keswick', space, allDay: c.today, allDayUntil: c.today, data: {} } as never);
  d = await device(b, s, { ...PHONE }); q = d.page; d.context.setDefaultTimeout(15_000); await d.context.addInitScript(keeper); ({ account } = await join(d, url, 'Ada Lind')); const other = await device(b, s); o = other.page; other.context.setDefaultTimeout(15_000); await carried(d, q, other, o, 100); await o.evaluate(() => hands.session.signIn()); await inside(o);
  ben = await o.evaluate(async (at) => { const { data } = hands, make = async (type: 'person' | 'activity', title: string, more: object = {}, starts?: string) => { const id = data.newId(type); await data.items.make({ id, type, title, ...(starts ? { starts } : {}), data: more } as never).saved; return id; };
    for (const n of [2, 4, 6]) await make('activity', 'Round Whitby', { sport: 'ride', planned: false, minutes: 60, distance: 24000, climb: 200, load: 50 }, new Date(at - n * 864e5).toISOString()); await make('person', 'Jo Reyes'); return await make('person', 'Ben Nolan', { emails: ['ben@nolan.example'], phones: ['07700 900123'], address: '12 Harbour Row, Whitby', notes: 'Owes me a map.' }); }, Date.now());
  await opened('/week'); await q.evaluate(() => navigator.serviceWorker.ready.then(() => undefined)); const text = await keptOn(q, ['Ben Nolan', 'Jo Reyes', 'Boat from Keswick']); for (const no of ['ben@nolan', '900123', 'Harbour Row', 'Owes me']) nowhere(text, no);
  await q.close(); await d.context.setOffline(true); q = await d.context.newPage(); await q.goto('/people'); const on = await q.evaluate(() => held.on); assert.deepEqual(Object.keys(on).toSorted(), ALL.toSorted()); assert.match(on['/people']!, /Ben Nolan/); assert.match(on['/week']!, /Boat from Keswick/); assert.deepEqual(d.errors, []);
});
test('somebody’s removed on another device, and then their name’s nowhere on this one, and the rest is kept again', { timeout: 110_000 }, async () => {
  await opened('/people'); await keptOn(q, ['Ben Nolan']); await o.evaluate((id) => hands.data.items.remove(id).saved, ben); await closed('Ben Nolan', '/people'); await q.getByText('Jo Reyes').first().waitFor();
  await opened('/people'); nowhere(await keptOn(q, ['Jo Reyes', 'Boat from Keswick']), 'Ben Nolan'); assert.deepEqual(d.errors, []);
});
test('it’s all kept again while the page stays open, too, without what’s gone', { timeout: 110_000 }, async () => {
  const id = await o.evaluate(async () => { const id = hands.data.newId('person'); await hands.data.items.make({ id, type: 'person', title: 'Nan Quill', data: {} }).saved; return id; }); /* (People is looked at, as one that's only made ready is drawn from what's here already) */ await opened('/people'); await keptOn(q, ['Nan Quill']); await opened('/week'); await o.evaluate((id) => hands.data.items.remove(id).saved, id);
  await q.waitForFunction(() => !JSON.stringify(held.files()).includes('Nan Quill')); nowhere(await keptOn(q, ['Jo Reyes', 'Boat from Keswick']), 'Nan Quill'); await q.waitForTimeout(3500); nowhere(await written(q), 'Nan Quill');
});
test('what no list of changes says has gone: somebody taken out of a space, an event taken back out of it, and what their watch read. It’s nowhere on this one either', { timeout: 110_000 }, async () => {
  const back = await c.maya.make({ type: 'event', title: 'Surprise for Ada', space, allDay: c.today, allDayUntil: c.today, data: {} } as never) as unknown as { id: string; version: number }, member = `/v2/spaces/${space}/members/${c.tom.account}`; await c.maya.ok('spaces.member', member, { method: 'PUT', body: { role: 'edit' } });
  await opened('/people'); await keptOn(q, ['Tom Reyes', 'Surprise for Ada']); await q.evaluate(() => { hands.router.go('/'); }); await q.waitForTimeout(3500);
  await c.maya.ok('spaces.leave', member, { method: 'DELETE' }); await closed('Tom Reyes', '/people'); await opened('/week'); await keptOn(q, ['Surprise for Ada'], ['/week']); await q.evaluate(() => { hands.router.go('/'); }); await q.waitForTimeout(3500);
  await c.maya.ok('items.change', `/v2/items/${back.id}`, { method: 'PATCH', body: { version: back.version, space: 'me' } }); await closed('Surprise for Ada', '/week'); await opened('/fitness'); await keptOn(q, [], ['/fitness']);
  const bare = q.waitForFunction(() => JSON.parse(held.files()['/fitness']!.json).parts.length === 0, undefined, { timeout: 12_000, polling: 20 }); await o.evaluate(() => hands.data.call('fitness.heart.forget')); await bare; await keptOn(q, ['Jo Reyes', 'Boat from Keswick']); assert.deepEqual(d.errors, []);
});
test('a space is left on another device, and then nothing that’s in it is on this one', { timeout: 110_000 }, async () => {
  await opened('/week'); await keptOn(q, ['Boat from Keswick']); await o.evaluate(([id, account]) => hands.data.call('spaces.leave', { params: { id: id!, account: account! } }), [space, account]); await closed('Boat from Keswick', '/week'); await opened('/week'); nowhere(await keptOn(q, ['Jo Reyes']), 'Boat from Keswick'); assert.deepEqual(d.errors, []);
});
test('this device’s sign-in is ended on another, and then nothing at all is kept', { timeout: 110_000 }, async () => {
  await opened('/people'); await keptOn(q, ['Jo Reyes'], ['/people']); const here = await q.evaluate(async () => (await hands.data.call('access.list')).access.find((w) => w.here)!.id); await o.evaluate((id) => hands.data.confirmThen(() => hands.data.call('access.end', { params: { id } })), here);
  await q.waitForFunction(() => !Object.keys(held.files()).length, undefined, { timeout: 12_000, polling: 20 }); await q.close(); await d.context.setOffline(true); q = await d.context.newPage(); await q.goto('/people'); assert.deepEqual(await q.evaluate(() => held.on), {}); await q.waitForTimeout(3000); nowhere(await q.locator('body').innerText(), 'Jo Reyes'); await d.close(); await o.context().close();
});
test('signing out here lets go of all of it', { timeout: 60_000 }, async () => {
  const d = await device(b, s, { ...PHONE }), q = d.page; await d.context.addInitScript(keeper); await join(d, await s.invite(), 'Jo Reyes'); await q.evaluate(async () => { const id = hands.data.newId('person'); await hands.data.items.make({ id, type: 'person', title: 'Ben Nolan', data: {} }).saved; }); await q.goto('/people'); await inside(q); await keptOn(q, ['Ben Nolan'], ['/people']);
  await q.evaluate(() => hands.session.signOut(true)); await q.waitForFunction(() => hands.data.state.value === 'out' && !Object.keys(held.files()).length); await q.waitForTimeout(4000); assert.deepEqual(await q.evaluate(() => held.files()), {}); await d.close();
});
/** Nothing that was there as Fitness opened on what was kept has gone grey since, in any page it's been given. */
async function forward(q: Page, n = 3): Promise<void> {
  await q.waitForFunction((n) => held.given.length >= n, n); await q.waitForTimeout(1500); const { on, given } = await q.evaluate(() => ({ on: held.on['/fitness']!, given: held.given })), full = (JSON.parse(on) as Paper).parts as FitsParts[]; assert.equal(full.length, 7);
  for (const [i, p] of given.entries()) { const now = p.parts.filter((x) => x.k.startsWith('fits')) as FitsParts[]; for (const x of full) if (!x.waits) assert.ok(!now.find((y) => y.id === x.id)!.waits, `${x.id} went grey in the ${i + 1}th of ${given.length}`); const [was, is] = [full, now].map((all) => all.flatMap((x) => x.k === 'fitsAll' ? Object.keys(x.got ?? {}) : x.k === 'fitsShape' ? x.got?.spans.map((s) => s.id) ?? [] : [])); for (const k of ['week', 'shape', '8w', '6m', '1y']) if (was!.includes(k)) assert.ok(is!.includes(k), `${k} went from the ${i + 1}th of ${given.length}`); }
}
test('an app with the seven pages opens on all seven with no connection, as full as they were left however little was opened since, and lets go of them as anything’s taken back', { timeout: 110_000 }, async () => {
  // (their own: half a year of riding, all of it out on the road, so none of where it went is kept)
  const d = await device(b, s, { ...PHONE }); let q = d.page; d.context.setDefaultTimeout(15_000); await d.context.addInitScript(() => { localStorage.setItem('pretend.native', '12'); }); await d.context.addInitScript(keeper); await join(d, await s.invite(), 'Ada Quill');
  for (const n of [1, 3, 5, 7, 9, 12, 16, 20, 40, 90, 150]) { const file = Buffer.from(fit(ridden(Date.now() - n * 864e5, { name: 'Moor loop', minutes: 60 }))).toString('base64'); await q.evaluate(async ([file, n]) => { await hands.data.call('fitness.add', { query: { name: `ride${n}.fit` }, body: Uint8Array.from(atob(file as string), (x) => x.charCodeAt(0)) } as never); }, [file, n] as const); }
  const its = () => q.evaluate(() => held.files()['/fitness']?.json ?? ''), of = (json: string, k: string) => (JSON.parse(json) as Paper).parts.find((x) => x.k === k) as unknown as { got?: { spans?: unknown[]; days?: unknown[] }; waits?: boolean; says: string }, until = async (good: (json: string) => boolean): Promise<string> => { let was = ''; for (let i = 0; i < 100; i++) { was = await its(); if (was && good(was)) return was; await q.waitForTimeout(250); } assert.fail(`it stayed as ${was.slice(0, 9000)}`); };
  await q.goto('/fitness'); await inside(q); await q.evaluate(() => navigator.serviceWorker.ready.then(() => undefined)); const full = await until((x) => (JSON.parse(x) as Paper).parts.length === 7 && (of(x, 'fitsShape').got?.spans?.length ?? 0) > 1 && !!of(x, 'fitsWeek').got);
  assert.deepEqual((JSON.parse(full) as Paper).parts.map((x) => x.id), ['all', 'ready', 'week', 'shape', 'power', 'race', 'ride']); assert.doesNotMatch(full, /"(press|sure|off|felt|way|stops|detail)"/); nowhere(full, '/fitness/friends');
  // (opened again somewhere else, Fitness is only made ready: nothing more is asked for, and what's kept of it is still all there)
  const asked: string[] = []; q.on('request', (r) => { asked.push(new URL(r.url()).pathname); }); await q.evaluate(() => { const all = held.files(); delete all['/fitness']; localStorage.setItem('pretend.kept', JSON.stringify(all)); }); await q.goto('/week'); await inside(q); const again = await until((x) => x.includes('fitsShape')); assert.equal(JSON.stringify(of(again, 'fitsShape')), JSON.stringify(of(full, 'fitsShape'))); assert.equal(JSON.stringify(of(again, 'fitsWeek')), JSON.stringify(of(full, 'fitsWeek'))); assert.deepEqual(asked.filter((x) => /fitness\/(progress|nights|records|season)/.test(x)), []);
  await q.close(); await d.context.setOffline(true); q = await d.context.newPage(); await q.goto('/fitness'); assert.equal(await q.evaluate(() => held.on['/fitness']), again); await inside(q); await forward(q, 1); await q.waitForTimeout(3000); assert.equal(JSON.stringify(of(await its(), 'fitsShape')), JSON.stringify(of(full, 'fitsShape')), 'and no emptier for having no connection');
  await d.context.setOffline(false); await q.goto('/'); await inside(q); await q.waitForFunction(() => hands.data.online.value); await forward(q, 1); await q.goto('/fitness'); await inside(q); await forward(q, 1); await until((x) => x.includes('fitsAll')); const bare = q.waitForFunction(() => JSON.parse(held.files()['/fitness']!.json).parts.length === 0, undefined, { timeout: 12_000, polling: 20 }); await q.evaluate(() => hands.data.call('fitness.heart.forget')); await bare; await until((x) => x.includes('fitsAll')); assert.deepEqual(d.errors, []); await d.close();
});
test('a race that’s been moved on another device since isn’t kept as it was, nor shown as it was for a moment; and nothing that’s kept is made of another day’s', { timeout: 110_000 }, async () => {
  const d = await device(b, s, { ...PHONE }), q = d.page, day = (n: number) => new Date(Date.parse(c.today) + n * 864e5).toISOString().slice(0, 10), at = '/v2/fitness/races/rac_0123456789abcd'; d.context.setDefaultTimeout(15_000); await d.context.addInitScript(() => { localStorage.setItem('pretend.native', '12'); }); await d.context.addInitScript(keeper); await carried(c.maya.device, p, d, q, 100); await q.evaluate(() => hands.session.signIn()); await inside(q);
  for (const n of [1, 3, 5, 9, 16, 40]) await c.maya.ok('fitness.add', `/v2/fitness/files?name=ride${n}.fit`, { method: 'POST', body: fit(ridden(Date.now() - n * 864e5, { name: 'Moor loop', minutes: 60 })) } as never); const set = (revision: number, n: number) => c.maya.ok('races.set', at, { method: 'PUT', body: { revision, name: 'Fell day', kind: 'sportive', day: day(n), matters: 'main' } } as never), { race } = await set(0, 12);
  const raceIn = (x: Pick<Paper, 'parts'>) => (x.parts.find((y) => y.k === 'fitsRace') as Extract<FitsParts, { k: 'fitsRace' }>).got, its = async (good: (x: Paper) => boolean): Promise<Paper> => { let was = ''; for (let i = 0; i < 100; i++) { was = await q.evaluate(() => held.files()['/fitness']?.json ?? ''); if (was && (JSON.parse(was) as Paper).parts.length === 7 && good(JSON.parse(was) as Paper)) return JSON.parse(was) as Paper; await q.waitForTimeout(200); } assert.fail(`it stayed as ${was.slice(0, 3000)}`); };
  await q.goto('/fitness'); await inside(q); await its((x) => raceIn(x)?.days?.value === '12' && raceIn(x)!.weeks.length > 0); await q.goto('about:blank'); await set(race.revision, 40);
  // (one of Fitness's other pages asks how they are today, and not for the season: what's here of that is from before)
  const forget = () => q.evaluate(() => { const all = held.files(); delete all['/fitness']; localStorage.setItem('pretend.kept', JSON.stringify(all)); }); await q.goto('/fitness/workouts'); await inside(q); await forget(); assert.equal(raceIn(await its((x) => !!raceIn(x)))!.days!.value, '40'); await q.goto('/fitness'); await inside(q); await its((x) => raceIn(x)?.days?.value === '40' && raceIn(x)!.weeks.length > 0); for (const x of await q.evaluate(() => held.given)) assert.equal(raceIn(x)!.days!.value, '40');
  // (and everything here but how they are today was asked for yesterday)
  const older = await q.evaluate(async () => { const all = (await hands.data.disk.all<{ name: string; at: number }>('answers')).filter(([, x]) => /^(fitness|season|races|workouts)\./.test(x.name) && x.name !== 'fitness.get'); await hands.data.disk.write(all.map(([key, x]) => ({ in: 'answers', key, put: { ...x, at: x.at - 864e5 } }))); return all.map(([, x]) => x.name); }); assert.ok(['fitness.week', 'season.get', 'fitness.activities', 'fitness.progress'].every((x) => older.includes(x)), `${older}`);
  await q.goto('/people'); await inside(q); await forget(); const x = await its(() => true), of = (id: string) => (x.parts as FitsParts[]).find((y) => y.id === id)!; assert.deepEqual([of('week').waits, of('shape').waits, of('power').waits, of('ride').waits, raceIn(x)!.days!.value, raceIn(x)!.weeks], [true, true, true, true, '40', []]); assert.ok(of('all').got); await d.close();
});
