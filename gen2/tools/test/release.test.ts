import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { resolve } from 'node:path';
import { SERVICES, siteOf, type Run } from '../cloud.mjs'; import { migrations } from '../ready.mjs'; import { back, release, running, wrong } from '../release.mjs';

const site = siteOf('next'), ok = { ok: true, out: '', err: '' }, no = { ok: false, out: '', err: 'It broke.' };
/** A Cloudflare that notes what it's asked to change. `fails`: the start of what goes wrong. */
const cloud = (fails = '', first = false) => {
  const did: string[] = [], run: Run = async (_s, service, args) => {
    const line = `${service} ${args.join(' ')}`; if (args[0] === 'deployments') return first ? { ok: false, out: '', err: 'This Worker does not exist on your account. [code: 10007]' } : { ok: true, out: JSON.stringify({ versions: [{ version_id: `new-${service}`, percentage: 10 }, { version_id: `was-${service}`, percentage: 90 }] }), err: '' };
    if (!args.includes('--dry-run')) did.push(`${service} ${args[0] === 'd1' ? 'migrate' : args[0] === 'rollback' ? `back ${args[1]}` : args[0]}`); return fails && line.startsWith(fails) ? no : ok;
  }; return { did, run };
};
const go = async (c: ReturnType<typeof cloud>, o: Parameters<typeof release>[1] = {}) => { const lines: string[] = [], out = await release(site, { run: c.run, say: (l) => lines.push(l), ready: async () => [], check: async () => null, version: () => 'abc', ...o }); return { out, said: lines.join('\n') }; };
const DATA = ['identity migrate', 'core migrate', 'mail migrate', 'live migrate', 'doors migrate'], SENT = SERVICES.map((s) => `${s} deploy`);

test('databases first, then every service in order, then a check of the build just made', async () => {
  const c = cloud(), checked: unknown[] = []; let kept: unknown; const r = await go(c, { check: async (_s, o) => { checked.push(o.version ?? null); return null; }, keep: (was) => { kept = was; } });
  assert.ok(r.out); assert.deepEqual(c.did, [...DATA, ...SENT]); assert.deepEqual(checked, [null, 'abc']); assert.deepEqual(kept, Object.fromEntries(SERVICES.map((s) => [s, `was-${s}`])));
});
test('it changes nothing with something missing, or something that can’t be built', async () => {
  const a = cloud(), x = await go(a, { ready: async () => [{ kind: 'release', what: 'KEEP_KEY isn’t set for mail.' }, { kind: 'open', what: 'Something else.' }] }); assert.ok(!x.out); assert.deepEqual(a.did, []); assert.match(x.said, /KEEP_KEY/); assert.doesNotMatch(x.said, /Something else/);
  const b = cloud('web deploy --dry-run'), y = await go(b); assert.ok(!y.out); assert.deepEqual(b.did, []); assert.match(y.said, /It broke\.\nNothing was changed\./);
});
test('what only people coming in need doesn’t stop it', async () => assert.ok((await go(cloud(), { ready: async () => [{ kind: 'open', what: 'Mail isn’t sent here yet.' }] })).out));
test('a database that can’t be given what’s new stops it before anything’s sent', async () => { const c = cloud('mail d1'), r = await go(c); assert.ok(!r.out); assert.deepEqual(c.did, DATA.slice(0, 3)); });
test('one that can’t be sent puts back the ones before it, the last first', async () => {
  const c = cloud('mail deploy --message'), r = await go(c); assert.ok(!r.out); assert.deepEqual(c.did.slice(DATA.length + 4), ['mail', 'core', 'identity', 'routes'].map((s) => `${s} back was-${s}`)); assert.match(r.said, /running before is running again/);
});
test('a site that doesn’t answer afterwards is put back whole', async () => {
  let n = 0; const c = cloud(), r = await go(c, { check: async () => n++ ? 'It doesn’t send the app.' : null }); assert.ok(!r.out); assert.deepEqual(c.did.slice(DATA.length + SERVICES.length), [...SERVICES].reverse().map((s) => `${s} back was-${s}`));
});
test('a first release has nothing to go back to, and says so', async () => { const c = cloud('', true), r = await go(c, { check: async () => 'It doesn’t send the app.' }); assert.ok(!r.out); assert.ok(!c.did.some((d) => d.includes('back'))); assert.match(r.said, /nothing to go back to/); });
test('it won’t begin without knowing what to go back to', async () => await assert.rejects(running(site, async () => no), /Nothing was changed/));
test('going back says which it couldn’t', async () => { const c = cloud('core rollback'); assert.deepEqual(await back(site, Object.fromEntries(SERVICES.map((s) => [s, s === 'routes' ? null : 'v'])), { run: c.run, say: () => {} }), ['core']); assert.ok(!c.did.some((d) => d.startsWith('routes'))); });

test('the site answers when it sends the app, this build, and lets people begin to sign in', async () => {
  const web = (over: Record<string, Response> = {}) => (async (u: string) => over[new URL(u).pathname] ?? new Response(u.endsWith('/sw.js') ? 'const VERSION = "abc123", FILES = [];' : '<script type="module" src="/assets/app.js"></script>')) as unknown as typeof fetch;
  assert.equal(await wrong(site, { version: 'abc123', fetch: web() }), null); assert.match((await wrong(site, { version: 'def456', fetch: web() }))!, /older build/); assert.match((await wrong(site, { fetch: web({ '/': new Response('', { status: 502 }) }) }))!, /doesn’t send the app/);
  assert.match((await wrong(site, { fetch: web({ '/v2/signin/start': new Response('', { status: 500 }) }) }))!, /Nobody can sign in/); assert.match((await wrong(site, { fetch: (async () => { throw new Error('offline'); }) as unknown as typeof fetch }))!, /doesn’t send the app/);
});
test('every migration only adds, so the version that’s running keeps working', () => {
  for (const s of SERVICES) for (const f of migrations(s)) {
    const sql = readFileSync(resolve(import.meta.dirname, `../../services/${s}/migrations/${f}`), 'utf8').replace(/--[^\n]*/g, ''); assert.doesNotMatch(sql, /\bDROP\b|\bRENAME\s+(TO|COLUMN)\b|\bDELETE\s+FROM\b/i, `${s}/${f}`);
    for (const [, column] of sql.matchAll(/ADD COLUMN ([^;]+);/gi)) assert.ok(!/NOT NULL/i.test(column!) || /DEFAULT/i.test(column!), `${s}/${f}: a column that must be filled in needs a default`);
  }
});
