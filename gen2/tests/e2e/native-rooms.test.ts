// What Library begins with in the iPhone app, from the web page’s side: a pretend app that’s told what’s on it, by the real web page, for a real household (as native-pages.test.ts), and
// pressing things on it does what the pages they come from do.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from 'playwright'; import type { Paper, Part, Row } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';
import { Response as Said } from 'miniflare'; import { market } from '../../tools/older/prices.mjs'; import type {} from './hands.ts';

interface Says { do: string; path?: string; paper?: Paper; text?: string; act?: { id: string; label: string } }
interface Given { heard: Says[]; papers: Record<string, Paper | null>; path: string; says(d: object): void }
declare global { var given: Given }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.1.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 10 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 } as Record<string, unknown>;
  const given: Given = globalThis.given = { heard: [], papers: {}, path: '', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: Says & { on?: boolean; id?: string; account?: string; expires?: string }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; given.heard.push(m);
    if (m.do === 'native.at') given.path = m.path!; if (m.do === 'native.paper') given.papers[m.paper!.at] = m.paper!; if (m.do === 'native.none') given.papers[m.path!] = null;
    if (m.do === 'native.use') hello.native = m.on ? 'on' : 'off'; if (m.do === 'token.set') hello.pass = { account: m.account, id: m.id, expires: m.expires };
    return m.do === 'hello' || m.do === 'native.use' || m.do === 'token.set' ? JSON.parse(JSON.stringify(hello)) as unknown : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
declare global { var drew: number }
const OUT = process.env.SHOTS ?? '/tmp/inflite2-native-rooms';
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

const at = '/library', of = <K extends Part['k']>(x: Paper, id: string, _k: K) => x.parts.find((q) => q.id === id) as Extract<Part, { k: K }> | undefined;
const letter = async (from: string, name: string, subject: string, words: string) => { const domain = from.split('@')[1]!; await c.maya.ok('mail.sender', '/v2/mail/senders', { method: 'PUT', body: { address: from, known: true } }); await s.deliver(from, c.address, `Authentication-Results: mx.cloudflare.net; dkim=pass header.d=${domain}; dmarc=pass header.from=${domain} policy.dmarc=reject; spf=pass\nFrom: ${name} <${from}>\nTo: ${c.address}\nSubject: ${subject}\nMessage-ID: <${subject.replace(/\W/g, '')}@${domain}>\nDate: ${new Date(Date.now() - 6e4).toUTCString()}\nContent-Type: text/plain; charset=utf-8\n\n${words}\n`); };

test('Library begins with what’s in each sort of thing, and its bar goes the way the page does', { timeout: 60_000 }, async () => {
  await go(at); const x = await once(at, (y) => !y.waiting && !!of(y, 'mail', 'post') && !!of(y, 'money', 'purse') && !!of(y, 'lists', 'lists')?.lists.some((l) => l.items.length)); sound(x, at);
  const jump = of(x, 'jump', 'jump')!.items, on = x.parts.map((q) => q.id).filter((id) => jump.some((j) => j.id === id)); assert.deepEqual(jump.slice(0, on.length).map((j) => j.id), on); assert.deepEqual(jump.map((j) => j.id).sort(), ['files', 'lists', 'mail', 'money', 'notes', 'trips']);
  const rooms = x.parts.filter((q) => jump.some((j) => j.id === q.id)) as { title: string; href: string }[]; assert.ok(rooms.every((r) => r.title && r.href)); assert.equal(of(x, 'notes', 'jots')!.items.every((n) => n.href.startsWith('/')), true); assert.ok(of(x, 'files', 'sheets')!.items.every((f) => f.glyph)); clean();
});
test('something’s ticked off a list there, and it stays where it was until they’ve gone', { timeout: 60_000 }, async () => {
  const x = await once(at, (y) => !!of(y, 'lists', 'lists')?.lists.some((l) => l.items.some((i) => !i.on && !i.off))), list = of(x, 'lists', 'lists')!.lists.find((l) => l.items.some((i) => !i.on && !i.off))!, one = list.items.find((i) => !i.on)!; await press(at, one.id, 'on');
  const y = await once(at, (z) => !!of(z, 'lists', 'lists')!.lists.find((l) => l.id === list.id)!.items.find((i) => i.id === one.id)?.on); assert.notEqual(of(y, 'lists', 'lists')!.lists.find((l) => l.id === list.id)!.left, list.left); await press(at, one.id, 'off'); await once(at, (z) => of(z, 'lists', 'lists')!.lists.find((l) => l.id === list.id)!.items.find((i) => i.id === one.id)?.on === false); clean();
});
test('a letter that asks is what’s said first, and it’s answered from there', { timeout: 90_000 }, async () => {
  const day = new Date(Date.now() + 5 * 864e5).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }); await letter('tom@reyes.example', 'Tom Reyes', 'That day', `Hi Maya,\n\nAre you free on ${day}?\n\nTom`); await go(at);
  const x = await once(at, (y) => !!of(y, 'mail', 'post')?.ask); sound(x, at); const ask = of(x, 'mail', 'post')!.ask!; assert.equal(x.title, 'Tom needs an answer'); assert.equal(ask.says, `Are you free on ${day}?`); assert.ok(ask.then); assert.deepEqual(ask.acts.map((a) => a.label), ['I’m in', 'Can’t make it']); assert.ok(!of(x, 'mail', 'post')!.rows.some((r) => r.href === ask.href), 'it’s there twice'); assert.equal(of(x, 'jump', 'jump')!.items[0]!.fresh, true);
  await press(at, ask.acts[0]!.id); const y = await once(at, (z) => !of(z, 'mail', 'post')?.ask); assert.notEqual(y.title, x.title); await p.waitForFunction(() => given.heard.some((h) => h.do === 'native.said' && /Sent|online/.test(h.text ?? '')), undefined, { timeout: 10_000 }); clean();
});
test('each sort of thing, and everything, has a way back to it', { timeout: 60_000 }, async () => {
  await go('/library?kind=note'); const n = await once(at, (y) => !!y.up && rows(y).length > 0); sound(n, at); assert.deepEqual(n.up, { href: '/library', label: 'Library' }); assert.ok(!n.parts.some((q) => q.k === 'jump'));
  await go('/library?kind=all'); const e = await once(at, (y) => y.title === 'Everything' && rows(y).length > 3); sound(e, at); assert.ok(e.up); assert.ok(!words(e).includes('app:money')); clean();
});
