// Library as seven pages side by side in the iPhone app, from the web page’s side: a pretend app at 13 that’s told what’s on them, by the real web page, for a real household (as native-rooms.test.ts, which is
// what an app at 10 to 12 goes on being told), and pressing things on them does what the pages they come from do.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page, Route } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts';
import { SHELF_MOST, isShelf, shelfPage } from '../../app/test/native-shelf-good.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import { Response as Said } from 'miniflare'; import { market } from '../../tools/older/prices.mjs'; import type {} from './hands.ts';

interface Says { do: string; path?: string; paper?: Paper; text?: string; act?: { id: string; label: string } }
interface Given { heard: Says[]; papers: Record<string, Paper | null>; path: string; says(d: object): void }
declare global { var given: Given }
const standIn = (native: number) => {
  const hello = { v: 1, app: { version: '3.1.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native, ...(localStorage.getItem('made.purse') ? { purse: true } : {}) }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  const given: Given = globalThis.given = { heard: [], papers: {}, path: '', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: Says & { on?: boolean; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; given.heard.push(m);
    if (m.do === 'native.at') given.path = m.path!; if (m.do === 'native.paper') given.papers[m.paper!.at] = m.paper!; if (m.do === 'native.none') given.papers[m.path!] = null;
    if (m.do === 'native.use') hello.native = m.on ? 'on' : 'off'; if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'native.use' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
const OUT = process.env.SHOTS ?? '/tmp/inflite2-native-shelf', at = '/library';
let s: Stack, b: Browser, c: Scene, p: Page, g: Page; const m = market({ open: true });
before(async () => {
  mkdirSync(OUT, { recursive: true }); s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => { const said = m.answer(u.href); return said ? new Said(said.text, { status: said.status, headers: { 'content-type': said.type } }) : outside(u); }, vars: { live: { MOVES: '' }, /* (long enough to take one back in) */ mail: { HOLD: '20' } } }); b = await launch(); c = await scene(s, b, { open: ['maya', 'ada'], context: { ...PHONE } }); p = c.maya.device.page; g = c.ada.device.page;
  await c.maya.device.context.addInitScript(standIn, 13); await c.ada.device.context.addInitScript(standIn, 13);
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });

const go = async (to: string, q = p) => { await q.goto(to); await q.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); };
/** The page, once it says this: and it's what one of them may be. */
async function once(good: (x: Paper) => boolean, name = '', q = p): Promise<Paper> {
  let x: Paper | null = null; for (let i = 0; i < 75; i++) { x = await q.evaluate((at) => given.papers[at] ?? null, at); if (x && good(x)) { if (name) writeFileSync(`${OUT}/${name}.json`, JSON.stringify(x, null, 1)); isShelf(x); assert.ok(JSON.stringify(x).length < SHELF_MOST); assert.doesNotMatch(JSON.stringify(x), /undefined|\[object|NaN|Invalid Date/); return x; } await q.waitForTimeout(200); } assert.fail(`it stayed as ${JSON.stringify(x)?.slice(0, 1200)}`);
}
const press = (id: string, value?: string) => p.evaluate(([at, id, value]) => given.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const), clean = () => assert.deepEqual(c.maya.device.errors.splice(0), []);
const KS = ['shelfAll', 'shelfMail', 'shelfMoney', 'shelfFiles', 'shelfNotes', 'shelfLists', 'shelfTrips'], kinds = (x: Paper) => x.parts.map((q) => q.k).filter((k) => k.startsWith('shelf')), got = <K extends 'shelfAll' | 'shelfMail' | 'shelfMoney' | 'shelfFiles' | 'shelfNotes' | 'shelfLists' | 'shelfTrips'>(x: Paper, k: K) => shelfPage(x, k)?.got as NonNullable<ReturnType<typeof shelfPage<K>>['got']> | undefined, whole = (x: Paper) => !x.waiting && x.parts.every((q) => !('waits' in q && q.waits));
const settled = (x: Paper) => whole(x) && !!got(x, 'shelfLists')?.lists.some((l) => l.items.length) && !!got(x, 'shelfTrips')?.value && !!got(x, 'shelfNotes')?.items.length;
/** What it says is on the page of its own is what's kept there. */
const letter = async (from: string, name: string, subject: string, words: string) => { const domain = from.split('@')[1]!; await c.maya.ok('mail.sender', '/v2/mail/senders', { method: 'PUT', body: { address: from, known: true } }); await s.deliver(from, c.address, `Authentication-Results: mx.cloudflare.net; dkim=pass header.d=${domain}; dmarc=pass header.from=${domain} policy.dmarc=reject; spf=pass\nFrom: ${name} <${from}>\nTo: ${c.address}\nSubject: ${subject}\nMessage-ID: <${subject.replace(/\W/g, '')}@${domain}>\nDate: ${new Date(Date.now() - 6e4).toUTCString()}\nContent-Type: text/plain; charset=utf-8\n\n${words}\n`); };

test('Library is seven pages, each with what its own has', { timeout: 60_000 }, async () => {
  await go(at); const x = await once((y) => settled(y) && !!got(y, 'shelfTrips')?.pack && got(y, 'shelfFiles')!.items.some((f) => f.pic && f.is), 'whole'); assert.deepEqual(kinds(x), KS); assert.equal(x.title, 'Library'); assert.ok(!x.parts.some((q) => q.k === 'jump' || q.k === 'post'));
  const all = got(x, 'shelfAll')!, money = await c.maya.ok('money.get', '/v2/money'), files = got(x, 'shelfFiles')!; assert.ok(all.title); assert.equal(all.files!.end.startsWith(files.items[0]!.title), true); assert.ok(files.items.some((f) => f.title.startsWith('View from Box Hill') && f.sort === 'picture')); assert.ok(files.items.some((f) => f.title === 'Boiler warranty' && f.sort === 'paper') || shelfPage(x, 'shelfFiles').got!.ends.length);
  // the month's a day at a time, by what InFlite says of all of it: and what went is all of what went
  assert.ok(money.month.by, 'the server didn’t say'); const of = money.month.by.days.filter((d) => d.currency === money.month.currency); assert.equal(of.reduce((n, d) => n + d.out, 0), money.month.out); const cash = got(x, 'shelfMoney')!; assert.ok(cash.value); if (money.month.in || money.month.out) assert.ok(cash.days.length > 0, 'there’s no line');
  const trip = got(x, 'shelfTrips')!; assert.equal(trip.name, 'Lisbon trip'); assert.equal(trip.pack!.says, '8 of 14 packed'); assert.ok(trip.stops.length >= 5); assert.ok(got(x, 'shelfNotes')!.items.some((n) => n.title === 'Boiler engineer' && n.words)); clean();
});
test('something’s ticked off a list there, and it stays where it was', { timeout: 60_000 }, async () => {
  const x = await once(settled), was = got(x, 'shelfLists')!, list = was.lists.find((l) => l.items.some((i) => !i.on && !i.off))!, one = list.items.find((i) => !i.on)!, its = (y: Paper) => got(y, 'shelfLists')!.lists.find((l) => l.id === list.id)!; await press(one.id, 'on');
  const y = await once((z) => its(z).items.find((i) => i.id === one.id)?.on === true); assert.equal(its(y).of - its(y).done, list.of - list.done - 1); assert.deepEqual(got(y, 'shelfLists')!.lists.map((l) => l.id), was.lists.map((l) => l.id), 'the lists moved'); assert.deepEqual(its(y).items.map((i) => i.id), list.items.map((i) => i.id));
  await p.waitForTimeout(1500); const later = await once((z) => its(z).items.find((i) => i.id === one.id)?.on === true); assert.equal(its(later).left, its(y).left, 'it’s counted another way once InFlite has it'); await press(one.id, 'off'); await once((z) => its(z).left === list.left && its(z).items.find((i) => i.id === one.id)?.on === false); clean();
});
test('the page that’s open has the rest of its own', { timeout: 60_000 }, async () => {
  let asked = 0; const hears = (r: { url(): string }) => { if (/\/v2\/library\?.*folder=/.test(r.url())) asked++; }; p.on('request', hears); await go(at); await once(settled); await p.waitForTimeout(1500); assert.equal(asked, 0, 'it was asked for before Files was opened'); await press('page', 'files'); const x = await once((y) => !!got(y, 'shelfFiles')?.folders.some((f) => f.two), 'files'); assert.ok(got(x, 'shelfFiles')!.folders.length); assert.ok(asked > 0); p.off('request', hears); assert.equal(await p.evaluate(() => given.path), at, 'it went somewhere'); await press('page', 'all'); clean();
});
test('a letter that asks is answered from there, and it’s back once that’s taken back', { timeout: 110_000 }, async () => {
  const day = new Date(Date.now() + 5 * 864e5).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }); await letter('tom@reyes.example', 'Tom Reyes', 'That day', `Hi Maya,\n\nAre you free on ${day}?\n\nTom`); await go(at);
  const asks = (y: Paper) => !!got(y, 'shelfMail')?.faces[0]?.asks, x = await once((y) => asks(y) && settled(y), 'asks'), face = got(x, 'shelfMail')!.faces[0]!, all = got(x, 'shelfAll')!; assert.equal(face.title, 'Tom needs an answer'); assert.ok(face.says.includes(`Are you free on ${day}?`), face.says); assert.deepEqual(face.acts.map((a) => a.label), ['I’m in', 'Can’t make it']); assert.equal(all.title, 'Tom needs an answer'); assert.deepEqual(all.acts, face.acts); assert.ok(!got(x, 'shelfMail')!.rows.some((r) => r.href === face.href)); const unread = got(x, 'shelfMail')!.unread;
  await press(all.acts![0]!.id); const y = await once((z) => whole(z) && !asks(z) && got(z, 'shelfMail')!.unread < unread); assert.notEqual(got(y, 'shelfAll')!.title, all.title); await p.waitForFunction(() => given.heard.some((h) => h.do === 'native.said' && h.text === 'Sent' && h.act), undefined, { timeout: 15_000 });
  await p.waitForTimeout(1500); assert.ok(!asks(await once(whole)), 'it came back by itself'); await press('said:undo'); await p.waitForFunction(() => location.pathname.startsWith('/mail/'), undefined, { timeout: 10_000 }).catch(async () => assert.fail(JSON.stringify(await p.evaluate(() => given.heard.filter((h) => h.do === 'native.said'))))); await p.evaluate(() => hands.router.go('/library')); await once((z) => asks(z), 'back'); clean();
});
test('none of a sealed note’s words are there until it’s open here', { timeout: 60_000 }, async () => {
  const x = await once(settled), n = got(x, 'shelfNotes')!.items.find((i) => i.sealed)!; assert.ok(n, 'the sealed note isn’t there'); // (it was made on this device, so its key's here)
  assert.equal(n.title, 'Present ideas'); const kept = await c.maya.ok('library.get', '/v2/library?kind=note'); assert.ok(!JSON.stringify(kept).includes('blue lamp')); clean();
});
test('Money that’s hidden is hidden there too, whoever wrote of it', { timeout: 60_000 }, async () => {
  // (InFlite sends a letter's first 240, and this one's figure is there and most of its “pounds” isn't)
  const long = `${'The boiler again. '.repeat(13).slice(0, 227)} 1,200 pounds in all.\n\nBen`; await letter('ben@nolan.example', 'Ben Nolan', 'The boiler', long.replace('The boiler again.', 'The old boiler again.')); await letter('tom@reyes.example', 'Tom Reyes', 'I owe you £40', 'The tickets came to £80, so £40 each.\n\nTom'); await c.maya.ok('me.change', '/v2/me', { method: 'PATCH', body: { day: { off: ['money'], order: [] } } }); await go(at); const x = await once((y) => settled(y) && !!shelfPage(y, 'shelfMoney').none && !!got(y, 'shelfMail')?.unread && JSON.stringify(y).includes('The tickets came to'), 'hidden');
  assert.equal(shelfPage(x, 'shelfMoney').none!.title, 'Money’s hidden'); assert.equal(got(x, 'shelfAll')!.money!.value, 'Hidden'); assert.ok(JSON.stringify(x).includes('The tickets came to •••, so ••• each.')); assert.ok(JSON.stringify(x).includes('The old boiler again.'), 'the other letter isn’t there'); assert.ok(!JSON.stringify(x).includes('1,200')); assert.doesNotMatch(JSON.stringify(x, (k, v: unknown) => ['id', 'href', 'k', 'pic', 'glyph'].includes(k) ? undefined : v), /[£$€]/); await c.maya.ok('me.change', '/v2/me', { method: 'PATCH', body: { day: { off: [], order: [] } } }); clean();
});
/** What this browser kept of answers goes, so that what isn't answered isn't known. */
const forget = () => p.evaluate(() => hands.data.disk.write([], ['answers']));
test('a server that doesn’t say the month a day at a time yet, and one of them that couldn’t be read: the rest are as they were, and it’s asked again', { timeout: 90_000 }, async () => {
  const own = (u: URL) => u.pathname === '/v2/money', old = (r: Route) => r.fetch().then(async (got) => { const x = await got.json() as { month: { by?: unknown } }, { 'content-encoding': _, 'content-length': __, ...headers } = got.headers(); delete x.month.by; await r.fulfill({ status: got.status(), headers, body: JSON.stringify(x) }); }), trips = (u: URL) => u.pathname === '/v2/library' && u.searchParams.get('kind') === 'trip', bad = (r: Route) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"broken","message":"No"}}' });
  await go(at); const was = await once((y) => settled(y) && !!got(y, 'shelfMoney')); await go('/about'); await c.maya.device.context.route(own, old); await c.maya.device.context.route(trips, bad); await forget(); await go(at); const x = await once((y) => !!shelfPage(y, 'shelfTrips')?.none && !!got(y, 'shelfMoney') && !!got(y, 'shelfLists') && !!got(y, 'shelfMail'), 'older'); assert.equal(shelfPage(x, 'shelfTrips').none!.title, 'Your trips couldn’t be read'); const a = got(x, 'shelfMoney')!, b = got(was, 'shelfMoney')!; assert.equal(a.value, b.value); assert.deepEqual(a.days, b.days, 'a month with few payments is the same either way'); assert.deepEqual(a.spent, b.spent); assert.ok(got(x, 'shelfAll')!.title);
  await c.maya.device.context.unroute(trips); await c.maya.device.context.unroute(own); await press('again'); await once((y) => got(y, 'shelfTrips')?.name === 'Lisbon trip'); c.maya.device.errors.splice(0);
});
test('with no connection: what’s kept is there, and an answer that’s waiting can be taken back', { timeout: 110_000 }, async () => {
  const off = async (is: boolean) => { await c.maya.device.context.setOffline(is); await p.waitForFunction((x) => hands.data.online.value === !x, is, { timeout: 40_000 }); }, day = new Date(Date.now() + 4 * 864e5).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }); await letter('ben@nolan.example', 'Ben Nolan', 'Another day', `Hi Maya,\n\nAre you free on ${day}?\n\nBen`); await go(at);
  const asks = (y: Paper) => got(y, 'shelfMail')?.faces[0]?.title === 'Ben needs an answer', x = await once((y) => asks(y) && settled(y)), yes = got(x, 'shelfMail')!.faces[0]!.acts[0]!.id; await off(true); const y = await once((z) => z.parts.length > 7 && asks(z), 'offline'); assert.ok(whole(y)); assert.deepEqual(got(y, 'shelfTrips')!.stops, got(x, 'shelfTrips')!.stops); assert.equal(got(y, 'shelfMoney')!.value, got(x, 'shelfMoney')!.value);
  await press(yes); await once((z) => !asks(z)); await p.waitForFunction(() => given.heard.some((h) => h.do === 'native.said' && /back online/.test(h.text ?? '')), undefined, { timeout: 15_000 }); await p.waitForTimeout(6000); assert.ok(!asks(await once(whole)), 'it came back by itself'); await press('said:undo'); await p.waitForFunction(() => location.pathname.startsWith('/mail/'), undefined, { timeout: 10_000 }); await p.evaluate(() => hands.router.go('/library')); await once(asks, 'offline-back'); await off(false); c.maya.device.errors.splice(0);
});
test('the next trip is the next one, however many old ones are shared and were written down since', { timeout: 100_000 }, async () => {
  const { space } = await c.maya.ok('items.get', `/v2/items/${await p.evaluate(async () => (await hands.data.call('library.get', { query: { kind: 'trip' } })).items.find((x) => x.title === 'Lisbon trip')!.id)}`).then((x) => 'item' in x ? x.item as { space: string } : x as { space: string });
  for (let n = 0; n < 8; n++) await c.maya.make({ type: 'trip', title: `Old trip ${n}`, space, allDay: `2024-06-0${n + 1}`, allDayUntil: `2024-06-0${n + 1}`, data: { parts: [] } } as Parameters<typeof c.maya.make>[0]);
  await go('/about'); await p.evaluate(() => hands.data.disk.write([], ['answers', 'items'])); await go(at); const said: string[] = [], x = await once((y) => { const its = got(y, 'shelfTrips'); if (its) said.push(its.name); return settled(y); }, 'old-trips'); assert.deepEqual([...new Set(said)], ['Lisbon trip'], 'it said another first'); assert.ok(!JSON.stringify(got(x, 'shelfAll')).includes('Old trip')); clean();
});
test('an app that can go into Money is told what files take up, and what runs out by its day', { timeout: 90_000 }, async () => {
  const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/London' }); const { items } = await c.maya.ok('library.get', '/v2/library?kind=file'), of = items.find((i) => i.space === 'me') ?? items[0]!; const { item } = await c.maya.ok('items.get', `/v2/items/${of.id}`); await c.maya.ok('items.change', `/v2/items/${of.id}`, { method: 'PATCH', body: { version: item.version, data: { expires: day(1) } } });
  await p.evaluate(() => { localStorage.setItem('made.purse', '1'); }); await go(at); await once(settled); await press('page', 'files'); const x = await once((y) => !!got(y, 'shelfFiles')?.space && got(y, 'shelfFiles')!.ends.some((e) => e.id === of.id && e.says.startsWith('Runs out tomorrow')), 'space'), files = got(x, 'shelfFiles')!, room = await c.maya.ok('files.room', '/v2/room');
  assert.match(files.space!.value, new RegExp(`^${room.count.toLocaleString('en-GB')} files?$`)); assert.match(files.space!.says, /^\d[\d.]* \w+ of your \d/); assert.ok(files.ends.every((e) => /^R(?:uns|an) out /.test(e.says)), 'by what was said of each, and not by a line in a list');
  // (one that can't draw it isn't told, and has the days all the same)
  await p.evaluate(() => { localStorage.removeItem('made.purse'); }); await go('/about'); await go(at); await once(settled); await press('page', 'files'); const y = await once((z) => !!got(z, 'shelfFiles')?.ends.some((e) => e.says.startsWith('Runs out tomorrow')), 'no-space'); assert.equal(got(y, 'shelfFiles')!.space, undefined); assert.equal(got(y, 'shelfMoney')?.more, undefined); await press('page', 'all'); clean();
});
test('somebody without Mail has six', { timeout: 60_000 }, async () => {
  await go(at, g); const x = await once(whole, 'guest', g); assert.deepEqual(kinds(x), KS.filter((k) => k !== 'shelfMail')); assert.ok(!JSON.stringify(x).includes('/settings/storage')); assert.ok(!JSON.stringify(x).includes('"/mail')); assert.deepEqual(c.ada.device.errors.splice(0), []);
});
test('each sort of thing, and everything, is still its own page with a way back', { timeout: 60_000 }, async () => {
  await go('/library?kind=note'); await p.waitForFunction((at) => !!given.papers[at]?.up, at); const n = await p.evaluate((at) => given.papers[at]!, at); assert.deepEqual(n.up, { href: '/library', label: 'Library' }); assert.ok(!n.parts.some((q) => q.k.startsWith('shelf'))); clean();
});
test('an app at 12 is told what it always was', { timeout: 60_000 }, async () => {
  const d = await c.maya.device.context.newPage(); await d.addInitScript(standIn, 12); await go(at, d); await d.waitForFunction((at) => !!given.papers[at]?.parts.some((q) => q.k === 'jump'), at); assert.ok(!(await d.evaluate((at) => given.papers[at]!, at)).parts.some((q) => q.k.startsWith('shelf'))); await d.close();
});
