// What the app's own pages (can.native 14) say while something's only being asked, and that it's asked once: this page is open under each of them, and has the same to ask.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser } from 'playwright'; import type { Paper } from '../../app/src/native/paper.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE, device, join } from './people.ts'; import { stack, type Stack } from './stack.ts'; import { standIn } from './pretend.ts'; import type {} from './hands.ts';

let s: Stack, b: Browser; declare global { var all: string[] }
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', vars: { live: { MOVES: 'astra:all' } } }), launch()]); }, { timeout: 120_000 }); after(async () => { await b?.close(); await s?.stop(); });
/** Somebody new, in the app, and every paper it's told. */
async function anew(name: string) {
  const d = await device(b, s, { ...PHONE }), p = d.page; await join(d, await s.invite(), name); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); assert.equal(await p.evaluate(() => hands.data.me.value!.has.gen1), false);
  await d.context.addInitScript(() => { sessionStorage.setItem('pretend.native', '14'); }); await d.context.addInitScript(standIn); await d.context.addInitScript(() => { const app = (globalThis as unknown as { webkit: { messageHandlers: { inflite: { postMessage(m: object): Promise<unknown> } } } }).webkit.messageHandlers.inflite, was = app.postMessage; globalThis.all = []; app.postMessage = (m) => { if ((m as { do: string }).do === 'native.paper') all.push(JSON.stringify((m as { paper: Paper }).paper)); return was(m); }; });
  const posts: string[] = []; p.on('request', (r) => { if (r.method() === 'POST') posts.push(new URL(r.url()).pathname); });
  return { d, p, asked: (path: string) => posts.filter((x) => x === path).length, papers: async (at: string) => (await p.evaluate(() => all)).map((x) => JSON.parse(x) as Paper).filter((x) => x.at === at), until: (at: string, has: string) => p.waitForFunction(([at, has]) => { const x = pretend.papers[at!]; return !!x && !x.waiting && JSON.stringify(x).includes(has!); }, [at, has], { timeout: 20_000 }) };
}
const OPEN = '/v2/astra/open';
test('somebody new isn’t told their Astra is in the older InFlite while it’s only being opened', { timeout: 90_000 }, async () => {
  const { d, p, asked, papers, until } = await anew('Ada'); await d.context.route(`**${OPEN}`, async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
  await p.goto('/astra'); await until('/astra', '"world"'); assert.doesNotMatch(JSON.stringify(await papers('/astra')), /older InFlite|brought here|See what comes/); assert.equal(asked(OPEN), 1, 'the page under it has the same to ask'); assert.deepEqual(d.errors, []); await d.close();
});
test('and where it couldn’t be, that’s what’s said, with a way to try again', { timeout: 90_000 }, async () => {
  const { d, p, asked, papers, until } = await anew('Bea'); await d.context.route(`**${OPEN}`, (r) => r.fulfill({ status: 503, json: { error: { code: 'busy', message: 'InFlite is busy just now.' } } }));
  await p.goto('/astra'); await until('/astra', 'Try again'); const told = JSON.stringify(await papers('/astra')); assert.match(told, /Astra couldn’t be opened/); assert.doesNotMatch(told, /older InFlite|brought here|See what comes/); const before = asked(OPEN); await d.context.unroute(`**${OPEN}`);
  await p.evaluate(() => { const x = pretend.papers['/astra']!; let id = ''; JSON.stringify(x, (_, v: { id?: string; label?: string } | null) => { if (v && typeof v === 'object' && v.label === 'Try again') id = v.id!; return v as unknown; }); pretend.says({ t: 'press', at: '/astra', id }); }); await until('/astra', '"world"'); assert.equal(asked(OPEN), before + 1); await d.close();
});
test('what’s worked out for a page is asked for once', { timeout: 90_000 }, async () => {
  const { d, p, asked, until } = await anew('Cal'); await p.goto('/fitness/season/what-if'); await until('/fitness/season/what-if', 'with your plan'); await p.waitForTimeout(1500); assert.equal(asked('/v2/fitness/season/try'), 1);
  // (one that's changed: all that's asked is there already, so it opens on what it comes to)
  await p.evaluate(async () => { const { data } = hands, f = await data.call('fitness.get', {}); await data.call('fitness.set', { body: { version: f.version, settings: { days: [0, 75, 60, 60, 0, 180, 90], level: 'regular', plan: { is: 'rhythm', since: new Date().toISOString().slice(0, 10) } } } }); });
  await p.goto('/fitness/plan/new'); await until('/fitness/plan/new', '"save"'); await p.waitForTimeout(1500); assert.equal(asked('/v2/fitness/plan/preview'), 1); assert.deepEqual(d.errors, []); await d.close();
});
