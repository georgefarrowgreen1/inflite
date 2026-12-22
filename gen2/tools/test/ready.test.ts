import { test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { jsonIn, notThere, siteOf, SERVICES, type Run, type Site } from '../cloud.mjs'; import { look, migrations, words, type Found } from '../ready.mjs';

const said = (out = '', ok = true) => ({ ok, out: ok ? out : '', err: ok ? '' : out }), json = (v: unknown) => said(`Some words first\n${JSON.stringify(v)}\n`), gone = said('A request to the Cloudflare API failed. This Worker does not exist on your account. [code: 10007]', false);
const APP = 'ABCDE12345.ai.example.app', OLDER = 'https://georgefarrowgreen.com/.well-known/webauthn';
/** A Cloudflare with everything in place, and the first generation answering. `over`: what's different, by the start of the command. */
const cloud = (site: Site, over: Record<string, ReturnType<typeof said>> = {}) => {
  const asked: string[] = [], run: Run = async (_site, service, args) => {
    const line = args.join(' '); asked.push(line); for (const [k, v] of Object.entries(over)) if (`${service} ${line}`.startsWith(k) || line.startsWith(k)) return v;
    if (line === 'whoami --json') return json({ loggedIn: true });
    if (line.startsWith('queues info')) return said('Queue Name: it');
    if (line === 'd1 list --json') return json(SERVICES.flatMap((s) => (site.services[s]!.d1_databases ?? []).map((d) => ({ name: d.database_name }))));
    if (line.startsWith('d1 execute')) return json([{ results: migrations(service).map((name) => ({ name })) }]);
    if (line.startsWith('secret list')) return json([...site.services[service]!.secrets?.required ?? [], ...['GOOGLE', 'MICROSOFT', 'STRAVA', 'WAHOO'].flatMap((k) => [`${k}_ID`, `${k}_SECRET`]), 'APNS_KEY_ID', 'APNS_KEY'].map((name) => ({ name, type: 'secret_text' })));
    if (line.startsWith('email routing')) return said(`Rule: 1\n  Name:     (none)\n  Enabled:  true\n  Matchers: to:maya@${site.services.mail!.vars.MAIL_DOMAIN}\n  Actions:  worker:${site.services.mail!.name}\n  Priority: 0\n\nCatch-all rule: enabled, action: worker:inflite-email`);
    if (line.startsWith('email sending')) return said(`│ ${site.services.mail!.vars.MAIL_DOMAIN} │ enabled │`);
    throw new Error(`Nothing should ask for: ${line}`);
  }; return { run, asked };
};
const outside = (over: Record<string, Response> = {}) => (async (url: string) => over[url] ?? (url.includes('/gen2/') ? new Response('', { status: 401 }) : url === OLDER ? Response.json({ origins: ['https://chat.inflite.ai', 'https://2.inflite.ai'] }) : new Response(`{"webcredentials":{"apps":["${APP}"]}}`))) as unknown as typeof fetch;
const named = (name = 'live', app = APP) => { const s = siteOf(name); for (const k of ['web', 'live']) s.services[k]!.vars.APPLE_APP = app; return s; };
const mx = async () => [{ exchange: 'amir.mx.cloudflare.net', priority: 1 }], gf = `${import.meta.dirname}/nowhere`;
const seen = async (site: Site, o: { over?: Parameters<typeof cloud>[1]; web?: Record<string, Response>; repo?: string } = {}) => { const c = cloud(site, o.over); return { ...c, found: await look(site, { run: c.run, fetch: outside(o.web), mx, repo: o.repo ?? gf, chat: true }) }; };
const of = (found: Found[], kind: Found['kind']) => found.filter((f) => f.kind === kind).map((f) => f.what);

test('with everything in place, nothing is missing', async () => {
  for (const name of ['live', 'next']) { const site = named(name), { found } = await seen(site); assert.deepEqual([...of(found, 'release'), ...of(found, 'open'), ...of(found, 'later')], [], name); assert.match(words(site, found), /Nothing’s missing/); }
});
test('it only ever reads', async () => {
  const { asked } = await seen(named()); for (const a of asked) assert.match(a, /^(whoami|queues info|d1 list|secret list|email routing rules list|email sending list|d1 execute \S+ --remote --json --command SELECT )/, a);
});
test('a first look says what to make, and how, before a release can go out', async () => {
  const site = siteOf('next'), { found } = await seen(site, { over: { 'queues info': said('Queue "x" does not exist.', false), 'd1 list': json([]), 'secret list': gone } }), stops = found.filter((f) => f.kind === 'release');
  assert.deepEqual(stops.filter((f) => /queue/.test(f.what)).map((f) => f.how), ['npx wrangler queues create inflite2-next-jobs', 'npx wrangler queues create inflite2-next-jobs-dead']);
  assert.equal(stops.filter((f) => /database/.test(f.what)).length, 4); assert.deepEqual(stops.filter((f) => /KEEP_KEY/.test(f.what)).map((f) => f.how), ['identity', 'mail', 'live'].map((s) => `In services/${s}: npx wrangler secret put KEEP_KEY --env next`));
  assert.deepEqual(stops.filter((f) => /GEN2_KEY/.test(f.what)).map((f) => /for (\w+)\./.exec(f.what)![1]).sort(), ['core', 'identity', 'live', 'web']); assert.ok(stops.filter((f) => /GEN2_KEY/.test(f.what)).every((f) => /practice\.mjs send/.test(f.how!)), 'shared with the stand-in, so never one for a service by itself');
  assert.match(words(site, found), /13 things to do before a release can go out\.$/);
});
test('one secret missing is named, with where it goes', async () => {
  const { found } = await seen(named(), { over: { 'web secret list': json([]) } }); assert.deepEqual(found.filter((f) => f.kind === 'release'), [{ kind: 'release', what: 'GEN2_KEY isn’t set for web.', how: 'In services/web: npx wrangler secret put GEN2_KEY --env=""' }]);
});
test('what only some people need can wait, and half of a pair is said', async () => {
  const { found } = await seen(named('next', ''), { over: { 'live secret list': json([{ name: 'GEN2_KEY' }, { name: 'KEEP_KEY' }, { name: 'STRAVA_ID' }]) } }), later = of(found, 'later');
  assert.deepEqual(of(found, 'release'), []); assert.ok(later.includes('Connecting to Strava is only half set up: STRAVA_SECRET isn’t set.')); assert.ok(later.includes('Connecting to Google isn’t set up.')); assert.ok(later.some((w) => w.startsWith('The iPhone app isn’t named')));
});
test('a new migration is said, and one it can’t ask about isn’t guessed', async () => {
  const some = await seen(named(), { over: { 'identity d1 execute': json([{ results: [{ name: '0001_identity.sql' }] }]), 'core d1 execute': said('no such table: d1_migrations: SQLITE_ERROR', false), 'mail d1 execute': said('timed out', false) } });
  assert.ok(of(some.found, 'done').some((w) => /inflite2-identity .*0002_names\.sql.* and /.test(w))); assert.ok(of(some.found, 'done').some((w) => /inflite2-core .*0001_core\.sql/.test(w))); assert.ok(of(some.found, 'unsure').some((w) => w.includes('inflite2-mail')));
});
test('the first generation’s Mail must keep its own mail', async () => {
  const { found } = await seen(named(), { over: { 'email routing': said('No custom routing rules found.\n\nCatch-all rule: enabled, action: worker:inflite2-mail') } }), open = of(found, 'open');
  assert.ok(open.some((w) => w.startsWith('No address at me.inflite.ai'))); assert.ok(open.some((w) => w.includes('the first generation’s Mail gets nothing')));
});
test('whether the first generation answers is told apart from not being able to ask', async () => {
  const at = 'https://account.inflite.ai/api/account/gen2/adopt', off = await seen(named(), { web: { [at]: new Response('', { status: 404 }) } }), odd = await seen(named(), { web: { [at]: new Response('', { status: 503 }) } });
  assert.ok(of(off.found, 'open').some((w) => w.startsWith('The first generation doesn’t answer'))); assert.ok(of(odd.found, 'unsure').includes('Whether the first generation answers InFlite 2.')); assert.ok(!of(odd.found, 'open').length);
});
test('the older passkeys work here once their own site says so, and both its Workers’ settings do', async () => {
  const at = mkdtempSync(join(tmpdir(), 'ready-')), has = '{ "vars": { "HUB_ORIGINS": "https://inflite.ai, https://2.inflite.ai" } }', not = '{ // a word\n "vars": { "HUB_ORIGINS": "https://inflite.ai" } }', asked = async (worker: string, gfg: string, live?: Response) => {
    writeFileSync(join(at, 'wrangler.worker.jsonc'), worker); writeFileSync(join(at, 'wrangler.gfg.jsonc'), gfg); const { found } = await seen(named(), { repo: at, web: live ? { [OLDER]: live } : {} }); return found.filter((f) => /passkeys made at georgefarrowgreen\.com/i.test(f.what));
  }, away = () => new Response('', { status: 503 }), old = () => Response.json({ origins: ['https://inflite.ai'] });
  try {
    const [one] = await asked(has, not, away()); assert.equal(one!.kind, 'open'); assert.match(one!.how!, /wrangler\.gfg\.jsonc/); assert.doesNotMatch(one!.how!, /worker/);
    const [other] = await asked(not, has); assert.equal(other!.kind, 'open'); assert.match(other!.how!, /wrangler\.worker\.jsonc/); assert.doesNotMatch(other!.how!, /gfg/);
    assert.equal((await asked(has, has, away()))[0]!.kind, 'done'); assert.equal((await asked(has, has))[0]!.kind, 'done'); assert.equal((await asked(has, has, old()))[0]!.kind, 'open', 'changed there, and not live yet');
    assert.equal((await seen(named(), { web: { [OLDER]: away() } })).found.find((f) => /passkeys made at georgefarrowgreen\.com/i.test(f.what))!.kind, 'unsure');
  } finally { rmSync(at, { recursive: true }); }
});
test('signed out, it says so, and asks Cloudflare nothing more', async () => {
  const { found, asked } = await seen(named(), { over: { whoami: said('{"loggedIn":false}', false) } }); assert.deepEqual(asked, ['whoami --json']); assert.deepEqual(of(found, 'release'), ['You aren’t signed in to Cloudflare here.']);
});
test('the app’s name is the same in both places, and looks like one', async () => {
  const odd = named(); odd.services.live!.vars.APPLE_APP = ''; assert.ok(of((await seen(odd)).found, 'release').some((w) => /isn’t the same/.test(w))); assert.ok(of((await seen(named('live', 'ai.example.app'))).found, 'release').some((w) => /isn’t a team id/.test(w)));
});
test('what wrangler says is read past its first words, and missing is told from broken', () => {
  assert.deepEqual(jsonIn('▲ [WARNING] careful\n[{"a":1}]\n'), [{ a: 1 }]); assert.equal(jsonIn('nothing'), null); assert.ok(notThere(gone)); assert.ok(!notThere(said('fetch failed', false))); assert.throws(() => siteOf('production'), /live, or next/);
});
