// What the iPhone app's told while the engine's drawing a ride's world, or something over it, and where a key's shown once: by the app that's out (13) and the next one (14). The engine itself isn't here, only its windows by their names.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser, Page } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './rideworld.ts';

interface Told { path: string; papers: Record<string, Paper>; without: Record<string, true>; over: Paper | null; overs: string[] }
declare global { var heardAt: Told }
const standIn = () => {
  const t: Told = globalThis.heardAt = { path: '', papers: {}, without: {}, over: null, overs: [] }, hello = () => ({ v: 1, app: { version: '3.90.0', build: '40.1' }, ios: '27.0', can: { health: false, model: 'cannot', native: Number(sessionStorage.getItem('as') ?? 13) }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 });
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path?: string; paper?: Paper }) => {
    m = JSON.parse(JSON.stringify(m)) as typeof m; if (m.do === 'native.at') t.path = m.path!; if (m.do === 'native.none') { if (m.path === '/~over') t.over = null; else { t.without[m.path!] = true; delete t.papers[m.path!]; } }
    if (m.do === 'native.paper') { const x = m.paper!; if (x.at === '/~over') { t.over = x; t.overs.push(x.title); } else { delete t.without[x.at]; t.papers[x.at] = x; } } return ['hello', 'token.set', 'native.use'].includes(m.do) ? hello() : m.do === 'shares.take' ? { shares: [] } : null;
  } } } } });
};
let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => { s = await stack({ entry: 'tests/e2e/rideworld.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page; await c.maya.device.context.addInitScript(standIn); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
let visits = 0;
const open = async (as: 13 | 14, to = '/library') => { await c.maya.device.context.setExtraHTTPHeaders({ 'cf-connecting-ip': `203.0.113.${++visits}` }); await p.evaluate((as) => { sessionStorage.setItem('as', String(as)); }, as); await p.goto(to); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in' && !!heardAt.papers[heardAt.path] && !heardAt.papers[heardAt.path]!.waiting); await p.evaluate(() => { heardAt.overs.splice(0); }); };
/** One of the engine's windows, with what it has of its own in it. */
const opens = (cls: string, inside: string) => p.evaluate(([cls, inside]) => { const d = document.createElement('dialog'); d.className = cls!; d.innerHTML = inside!; document.body.appendChild(d); d.showModal(); }, [cls, inside]), shuts = () => p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => (d as HTMLDialogElement).remove()); }), isWorld = () => p.evaluate(() => !!heardAt.without[heardAt.path]);
const WINDOWS: [cls: string, inside: string][] = [['rr', '<div class="al-hud"><button type="button">Pause</button><p>24 km/h</p></div>'], ['aj-scout', '<h2>The road ahead</h2><button type="button">Close</button>'], ['al-theatre', '<h2>Ben Nolan’s ride</h2><button type="button">Leave</button>'], ['as-friend-countdown', '<h3>Join Ben Nolan</h3><b class="as-join-number">5</b><button type="button">Not now</button>']];

for (const as of [13, 14] as const) test(`a ride’s world, and what’s over it, is what’s seen, and no sheet of the app’s is put over it (${as})`, { timeout: 90_000 }, async () => {
  await open(as); for (const [cls, inside] of WINDOWS) {
    await opens(cls, inside); await p.waitForFunction(() => !!heardAt.without[heardAt.path], undefined, { timeout: 5000 }); await p.waitForTimeout(900); assert.deepEqual(await p.evaluate(() => heardAt.overs.splice(0)), [], cls); assert.equal(await isWorld(), true, cls);
    await shuts(); await p.waitForFunction(() => !!heardAt.papers[heardAt.path], undefined, { timeout: 5000 });
  }
});
test('five seconds beside a friend, and a wait for somebody to ride, are the app’s own page where it has one, and a ride that’s being watched is the world', { timeout: 60_000 }, async () => {
  await open(14); await p.evaluate(() => { rideworld.taken.value = true; }); await opens(...WINDOWS[3]!); await p.waitForTimeout(600); assert.equal(await isWorld(), false); await shuts();
  await opens('al-theatre', '<div class="as-lobby"><h2>Waiting for Ben Nolan…</h2><p>It starts as he does.</p></div>'); await p.waitForTimeout(600); assert.equal(await isWorld(), false); assert.deepEqual(await p.evaluate(() => heardAt.overs.splice(0)), []);
  await p.evaluate(() => { (document.querySelector('.as-lobby') as HTMLElement).hidden = true; }); await p.waitForFunction(() => !!heardAt.without[heardAt.path], undefined, { timeout: 5000 }); await shuts(); await p.evaluate(() => { rideworld.taken.value = false; });
});
const KEY = '<header><h2>Your recovery key</h2></header><div><div data-secret><span>Recovery key</span><code>AAAA-BBBB-CCCC</code><button type="button">Copy</button></div><footer><button type="button" data-kind="go">I’ve kept it</button></footer></div>';
test('a key that the next app shows can be said to be kept there, and the app that’s out is never given it', { timeout: 60_000 }, async () => {
  await open(14); await opens('i-sheet', KEY); await p.waitForFunction(() => heardAt.over?.parts.some((x) => x.k === 'secret'), undefined, { timeout: 5000 }); let x = JSON.stringify(await p.evaluate(() => heardAt.over)); assert.match(x, /I’ve kept it/); await shuts();
  await open(13); await opens('i-sheet', KEY); await p.waitForFunction(() => !!heardAt.over, undefined, { timeout: 5000 }); await p.waitForTimeout(300); x = JSON.stringify(await p.evaluate(() => heardAt.over)); assert.doesNotMatch(x, /AAAA-BBBB/); assert.match(x, /It isn’t shown here/); assert.doesNotMatch(x, /I’ve kept it/, 'and nobody says they’ve kept what they haven’t copied'); await shuts();
});
