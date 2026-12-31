// Finding anything, a file, a space and the bin as the iPhone app has them, from the web page’s side: a pretend app that’s told what’s on each, by the real web page, for a
// real household (as native-pages.test.ts), and pressing things on them does what the page’s own buttons do.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from 'playwright'; import type { Paper, Row } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import { Response as Said } from 'miniflare'; import { market } from '../../tools/older/prices.mjs'; import type {} from './hands.ts';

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
  mkdirSync(OUT, { recursive: true }); s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => { const said = m.answer(u.href); return said ? new Said(said.text, { status: said.status, headers: { 'content-type': said.type } }) : outside(u); }, vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page;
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
