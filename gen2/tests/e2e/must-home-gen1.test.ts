// Fitness at inflite.ai, for somebody whose training has to come from the older InFlite and hasn't yet: while it's on its way, and once it has stopped,
// it opens the pages they had, with what's theirs in them, and not an error. With the real older InFlite beside it, at its own addresses.
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/must-home-gen1.test.ts
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import { Response as Said } from 'miniflare'; import { addresses, firstAs, until, type Addresses } from './addresses.ts'; import { device } from './people.ts'; import { gen1Of, signInThere, stack, type Gen1Person, type Stack } from './stack.ts'; import type {} from './hands.ts';

const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) as ReturnType<typeof gen1Of> & { maya: Gen1Person } : null, FILE = /^\/api\/fitness\/acts\/([^/]+)$/; let s: Stack, a: Addresses;
/** What the older one says when it's InFlite 2 that asks, and not the page: that no ride's file can be had just now; and then that it's somebody else, so nothing that it says is brought. */
let says: 'busy' | 'somebody else' = 'busy';
before(async () => {
  if (!g) return; const first = firstAs(g), its = async (r: Request) => {
    const u = new URL(r.url), ours = !/Mozilla/.test(r.headers.get('user-agent') ?? ''); if (r.method === 'GET' && FILE.test(u.pathname) && says === 'busy') return new Response('{"error":"Back soon"}', { status: 503 });
    const a = await first(r); return ours && u.pathname === '/api/fitness/me' && says === 'somebody else' ? Response.json({ ...await a.json() as object, id: 'not-hers' }) : a;
  };
  s = await stack({ as: 'live', entry: 'tests/e2e/hands.ts', gen1: { key: g.keys.gen2, fetch: its }, outside: async (u) => { if (!a || u.origin !== a.home) return new Said('', { status: 404 }); const r = await a.cloudflare.ask(u.href); return new Said(await r.text(), { status: r.status, headers: { 'content-type': r.headers.get('content-type') ?? 'text/plain' } }); }, vars: { live: { MOVES: 'fitness:must' } } });
  a = await addresses(s, 'live', first);
}, { timeout: 180_000 });
after(async () => { await a?.stop(); await s?.stop(); });

test('training that’s still coming, and training that has stopped, opens in the pages it had', { skip, timeout: 300_000 }, async () => {
  a.lay('home'); const d = await device(a.browser, a.at(a.home), { ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 } }), p = d.page; try {
    await d.context.addCookies([{ name: '__Secure-account', value: await signInThere(g!, g!.maya), domain: '.inflite.ai', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
    await p.evaluate(() => hands.session.carryOn()); await p.waitForFunction(() => hands.data.me.value?.has.gen1); const account = await p.evaluate(() => hands.data.me.value!.account), live = await s.db('live');
    const rows = async () => (await live.prepare("SELECT part, state, note FROM moves WHERE account = ?1 AND area = 'fitness'").bind(account).all<{ part: string; state: string; note: string | null }>()).results;
    const o = await s.mf.getDurableObjectNamespace('ACCOUNT', 'live') as unknown as { idFromName(n: string): unknown; get(id: unknown): { run(a: string, op: string, args: unknown[]): Promise<unknown> } }, round = () => o.get(o.idFromName(account)).run(account, 'stir', ['fitness']);
    /** Her own pages, in the frame, with something in them, and nothing they asked for refused. */
    const opens = async (when: string) => {
      a.asked = []; await p.goto(`${a.home}/fitness/today`); const inside = p.frameLocator('iframe[title="Fitness"]'); await inside.locator('#stage > .view:not([hidden])').first().waitFor({ timeout: 60_000 }); await until(`it has what’s hers, ${when}`, async () => /\S/.test(await inside.locator('#stage').innerText()));
      const its = a.asked.filter((x) => x.path.startsWith('/api/fitness/')); assert.ok(its.some((x) => x.path.startsWith('/api/fitness/me')), when); assert.deepEqual(its.filter((x) => x.status >= 400 && !FILE.test(x.path)), [], when); assert.equal(new URL(p.url()).origin, a.home); assert.notEqual(await p.evaluate(async () => (await hands.data.call('fitness.get')).home), 'here', when);
    };
    // she's told, goes on, and none of it has come yet
    await p.goto(a.home); await p.getByRole('heading', { name: 'Your things are moving here' }).waitFor({ timeout: 40_000 }).catch(async () => { throw new Error(`She isn’t told. InFlite says: ${JSON.stringify(await p.evaluate(() => hands.data.call('moves.list')))} ${JSON.stringify(await p.evaluate(() => hands.data.me.value?.has))} And there’s: ${(await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 600)}`); }); await p.getByRole('button', { name: 'Go on', exact: true }).click(); await until('it has begun', async () => (await rows()).length > 0); assert.ok((await rows()).every((r) => r.state === 'moving' || r.state === 'waiting'), JSON.stringify(await rows())); await opens('while it’s coming');
    // and then it stops, and says so
    says = 'somebody else'; await until('it has stopped', async () => { await round(); await new Promise((ok) => setTimeout(ok, 1500)); return (await rows()).some((r) => r.state === 'stuck'); }, 150_000).catch(async (e: Error) => { throw new Error(`${e.message} ${JSON.stringify(await rows())}`); }); assert.match((await rows()).map((r) => r.note).join(' '), /answered as somebody else/); await opens('once it has stopped'); assert.deepEqual(d.errors, []);
  } finally { a.back('home'); await d.close(); }
});
