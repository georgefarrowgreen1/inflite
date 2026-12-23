import { test } from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { jsonIn, notThere, siteOf, SERVICES, type Run, type Site } from '../cloud.mjs'; import { send } from '../practice.mjs'; import { counts, look, migrations, table, words, type Found } from '../ready.mjs'; const TOOL = join(import.meta.dirname, '../ready.mjs');

const said = (out = '', ok = true) => ({ ok, out: ok ? out : '', err: ok ? '' : out }), json = (v: unknown) => said(`Some words first\n${JSON.stringify(v)}\n`), gone = said('A request to the Cloudflare API failed. This Worker does not exist on your account. [code: 10007]', false);
const STAND = 'The stand-in for InFlite 1.0', APP = 'ABCDE12345.ai.example.app', OLDER = 'https://georgefarrowgreen.com/.well-known/webauthn';
/** A Cloudflare with everything in place, and the first generation answering. `over`: what's different, by the start of the command. */
const cloud = (site: Site, over: Record<string, ReturnType<typeof said>> = {}) => {
  const asked: string[] = [], run: Run = async (_site, service, args) => {
    const line = args.join(' '); asked.push(line); for (const [k, v] of Object.entries(over)) if (`${service} ${line}`.startsWith(k) || line.startsWith(k)) return v;
    if (line === 'whoami --json') return json({ loggedIn: true });
    if (line.startsWith('queues info')) return said('Queue Name: it');
    if (line === 'd1 list --json') return json(SERVICES.flatMap((s) => (site.services[s]!.d1_databases ?? []).map((d) => ({ name: d.database_name }))));
    if (line.startsWith('d1 execute')) return json([{ results: migrations(service).map((name) => ({ name })) }]);
    if (line.startsWith('secret list')) return json([...site.services[service]!.secrets?.required ?? [], ...['GOOGLE', 'MICROSOFT', 'STRAVA', 'WAHOO'].flatMap((k) => [`${k}_ID`, `${k}_SECRET`]), 'APNS_KEY_ID', 'APNS_KEY'].map((name) => ({ name, type: 'secret_text' })));
    if (line === 'versions list --json' && service === '../tools/older') return json([{ id: 'a', annotations: { 'workers/message': STAND } }, { id: 'b', annotations: {} }]);
    if (line.startsWith('email routing')) return said(`Rule: 1\n  Name:     (none)\n  Enabled:  true\n  Matchers: to:maya@${site.services.mail!.vars.MAIL_DOMAIN}\n  Actions:  worker:${site.services.mail!.name}\n  Priority: 0\n\nCatch-all rule: enabled, action: worker:inflite-email`);
    if (line.startsWith('email sending')) return said([site.services.mail!.vars.MAIL_DOMAIN, site.services.mail!.vars.HOME_DOMAIN].map((d) => `│ ${d} │ enabled │`).join('\n'));
    throw new Error(`Nothing should ask for: ${line}`);
  }; return { run, asked };
};
const outside = (over: Record<string, Response> = {}) => (async (url: string) => over[url] ?? (url.includes('/gen2/') ? new Response('', { status: 401 }) : url === OLDER ? Response.json({ origins: ['https://chat.inflite.ai', 'https://2.inflite.ai'] }) : new Response(`{"webcredentials":{"apps":["${APP}"]}}`))) as unknown as typeof fetch;
const named = (name = 'live', app = APP) => { const s = siteOf(name); for (const k of ['web', 'live']) s.services[k]!.vars.APPLE_APP = app; for (const d of Object.values(s.services).flatMap((x) => x!.d1_databases ?? [])) if (!d.migrations_dir) d.database_id = 'an-id'; return s; };
const mx = async () => [{ exchange: 'amir.mx.cloudflare.net', priority: 1 }], gf = `${import.meta.dirname}/nowhere`;
const seen = async (site: Site, o: { over?: Parameters<typeof cloud>[1]; web?: Record<string, Response>; repo?: string } = {}) => { const c = cloud(site, o.over); return { ...c, found: await look(site, { run: c.run, fetch: outside(o.web), mx, repo: o.repo ?? gf, chat: true }) }; };
const of = (found: Found[], kind: Found['kind']) => found.filter((f) => f.kind === kind).map((f) => f.what);

test('with everything in place, nothing is missing', async () => {
  for (const name of ['live', 'next']) { const site = named(name), { found } = await seen(site); assert.deepEqual([...of(found, 'release'), ...of(found, 'open'), ...of(found, 'later')], [], name); assert.match(words(site, found), /Nothing’s missing/); }
});
test('it only ever reads', async () => {
  for (const name of ['live', 'next']) for (const a of (await seen(named(name))).asked) assert.match(a, /^(whoami|versions list --json|queues info|d1 list|secret list|email routing rules list|email sending list|d1 execute \S+ --remote --json --command SELECT )/, a);
});
test('a first look says what to make, and how, before a release can go out', async () => {
  const site = siteOf('next'), { found } = await seen(site, { over: { 'queues info': said('Queue "x" does not exist.', false), 'd1 list': json([]), 'secret list': gone } }), stops = found.filter((f) => f.kind === 'release');
  assert.deepEqual(stops.filter((f) => /queue/.test(f.what)).map((f) => f.how), ['npx wrangler queues create inflite2-next-jobs', 'npx wrangler queues create inflite2-next-jobs-dead']);
  assert.equal(stops.filter((f) => /database/.test(f.what)).length, 7); assert.deepEqual(stops.filter((f) => /KEEP_KEY/.test(f.what)).map((f) => f.how), ['identity', 'mail', 'live'].map((s) => `In services/${s}: npx wrangler secret put KEEP_KEY --env next`));
  assert.deepEqual(stops.filter((f) => /GEN2_KEY/.test(f.what)).map((f) => /for (\w+)\./.exec(f.what)![1]).sort(), ['core', 'identity', 'live', 'web']); assert.ok(stops.filter((f) => /GEN2_KEY/.test(f.what)).every((f) => /practice\.mjs send/.test(f.how!)), 'shared with the stand-in, so never one for a service by itself');
  assert.match(words(site, found), /16 things to do before a release can go out\.$/);
});
test('staging says when what stands in for the first generation isn’t there, and the live site never asks', async () => {
  const at = '../tools/older versions list', none = await seen(named('next'), { over: { [at]: gone } }), odd = await seen(named('next'), { over: { [at]: said('fetch failed', false) } });
  assert.deepEqual(none.found.filter((f) => f.kind === 'release').map((f) => [/stand-in .* isn’t on staging/.test(f.what), f.how]), [[true, 'node tools/practice.mjs send --env next says how to put it there.']]); assert.deepEqual(of(odd.found, 'unsure'), ['Whether the stand-in for the first generation is on staging.']);
  const key = await seen(named('next'), { over: { [at]: json([{ id: 'b', annotations: { 'workers/triggered_by': 'secret' } }]) } }); assert.equal(of(key.found, 'release').length, 1, 'its key makes an empty Worker of that name, and comes first');
  let how = ''; await send(siteOf('next'), { say: (l) => { how += l; } }); assert.ok(how.includes(`deploy --message "${STAND}"`), 'and that’s what it’s sent as');
  const live = await seen(named()); assert.ok(!live.asked.some((a) => a.startsWith('versions'))); assert.ok(!live.found.some((f) => /stand-in/.test(f.what)));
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
test('mail at inflite.ai may come here or go to the first InFlite, but not nowhere, and only practice must leave it alone', async () => {
  const rule = async (all: string, site = named(), more = {}) => (await seen(site, { over: { 'email routing': said(`No custom routing rules found.\n\nCatch-all rule: ${all}`), ...more } })).found, here = 'enabled, action: worker:inflite2-mail', there = 'enabled, action: worker:inflite-email';
  const crossed = 'mail d1 execute inflite2-mail --remote --json --command SELECT state', straight = await rule(here, named(), { [crossed]: json([{ results: [{ state: 'on' }] }]) }); assert.ok(of(straight, 'open').some((w) => w.startsWith('No address at me.inflite.ai'))); assert.ok(of(straight, 'done').includes('Mail at inflite.ai comes straight here.')); assert.ok(of(await rule(there), 'done').includes('Mail at inflite.ai goes to the first InFlite, and is fetched across.'));
  for (const yet of [[], [{ state: 'copying' }], [{ state: 'off' }]]) { const f = await rule(here, named(), { [crossed]: json([{ results: yet }]) }); assert.ok(of(f, 'open').includes('Mail at inflite.ai is sent here, and nothing here takes it yet, so it’s turned away.')); assert.ok(!of(f, 'done').some((w) => w.startsWith('Mail at inflite.ai'))); }
  const dark = await rule(here, named(), { [crossed]: said('Not now.', false) }); assert.ok(of(dark, 'unsure').some((w) => w.startsWith('Whether mail at inflite.ai'))); assert.ok(!of(dark, 'done').some((w) => w.startsWith('Mail at inflite.ai')));
  for (const no of ['disabled, action: worker:inflite2-mail', 'disabled, action: drop', 'enabled, action: worker:something-else']) { const f = await rule(no); assert.ok(of(f, 'open').includes('Mail at inflite.ai goes nowhere.'), no); assert.ok(!of(f, 'release').length, 'and it never stops a release'); }
  assert.ok(of(await rule('enabled, action: worker:inflite2-next-mail', named('next')), 'open').some((w) => w.includes('only for practice'))); assert.ok(!of(await rule('disabled, action: drop', named('next')), 'open').some((w) => w.includes('Mail at inflite.ai')));
});
test('once the mailbox has moved, moving the rule is left to the owner, and holds nothing up', async () => {
  const site = named(), { found } = await seen(site, { over: { 'mail d1 execute inflite2-mail --remote --json --command SELECT state': json([{ results: [{ state: 'on' }] }]) } }); assert.deepEqual(found.filter((f) => f.kind === 'owner').map((f) => [f.what, /inflite2-mail/.test(f.how!)]), [['The catch-all has still to move.', true]]); assert.deepEqual([of(found, 'release'), of(found, 'open')], [[], []]); assert.match(words(site, found), /Yours to do, when you’re ready:\n  - The catch-all has still to move\./);
});
test('the first generation’s own database is named by its id, and never compared with ours', async () => {
  const bare = siteOf('live'), { found } = await seen(bare), { asked } = await seen(named()); assert.deepEqual(found.filter((f) => f.kind === 'release' && /OLD_DB/.test(f.what)).map((f) => f.what), ['OLD_DB has no id, so an empty one could be made.']); assert.ok(!asked.some((a) => a.startsWith('d1 execute inflite-email-db')));
  assert.deepEqual(of((await seen(named('next'), { over: { 'd1 list': json([]) } })).found, 'release').filter((w) => w.includes('old-mail')), ['The database inflite2-next-old-mail isn’t there.']);
});
test('an id that’s another database’s is said, and nobody’s ever told to make the first generation’s', async () => {
  const site = named(), list = (uuid: string, has = true) => ({ 'd1 list': json(SERVICES.flatMap((s) => site.services[s]!.d1_databases ?? []).filter((d) => has || d.migrations_dir).map((d) => ({ name: d.database_name, uuid: d.migrations_dir ? 'ours' : uuid }))) }), stops = async (o: Record<string, ReturnType<typeof said>>) => (await seen(site, { over: o })).found.filter((f) => f.kind === 'release');
  assert.deepEqual(await stops(list('an-id')), []); assert.deepEqual((await stops(list('other'))).map((f) => f.what), ['The id OLD_DB has isn’t inflite-email-db’s.']);
  const [none, ...more] = await stops(list('an-id', false)); assert.deepEqual([none!.what, more], ['The database inflite-email-db isn’t there.', []]); assert.doesNotMatch(none!.how!, /create/);
});
test('the first generation’s Mail is said to be needed until nothing has come by the old way for 30 days', async () => {
  const DAY = 864e5, then = async (row: object, all = 'inflite2-mail') => (await seen(named(), { over: { 'email routing': said(`Rule: 1\n  Enabled:  true\n  Matchers: to:maya@me.inflite.ai\n  Actions:  worker:inflite2-mail\n\nCatch-all rule: enabled, action: worker:${all}`), 'mail d1 execute inflite2-mail --remote --json --command SELECT state': json([{ results: [row] }]) } })).found, on = { state: 'on', direct: Date.now() - 60 * DAY, old: null };
  assert.ok(of(await then(on), 'done').some((w) => w.startsWith('Nothing has come by the first InFlite’s Mail for 30 days'))); for (const row of [{ ...on, old: Date.now() - 5 * DAY }, { ...on, direct: Date.now() - DAY }]) assert.ok(of(await then(row), 'later').some((w) => w.startsWith('The first InFlite’s Mail is still needed until ')));
  assert.ok(of(await then({ ...on, direct: null }), 'later').some((w) => w === 'The first InFlite’s Mail is still needed: none has come straight here yet.')); assert.ok(of(await then(on, 'inflite-email'), 'owner').length); assert.ok(!(await then({ state: 'copied', direct: null, old: null })).some((f) => /still needed/.test(f.what)));
});
test('sending is looked at for both domains, and one isn’t taken for the other', async () => {
  const { found } = await seen(named(), { over: { 'email sending': said('│ me.inflite.ai │ enabled │') } }); assert.deepEqual(of(found, 'open'), ['Mail can’t be sent from inflite.ai yet.']); assert.ok(of(found, 'done').includes('Mail can be sent from me.inflite.ai.'));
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

/** The real tables, as each release of 2 left them, asked as Cloudflare would be. */
const kept = (upto: string) => {
  const dbs = Object.fromEntries(['identity', 'live'].map((s) => { const db = new DatabaseSync(':memory:'); for (const f of migrations(s).filter((f) => f < upto)) db.exec(readFileSync(join(import.meta.dirname, `../../services/${s}/migrations`, f), 'utf8')); return [s, db]; })), asked: string[] = [];
  const run: Run = async (_site, service, args) => { asked.push(args.at(-1)!); try { return json([{ results: dbs[service]!.prepare(args.at(-1)!).all() }]); } catch (e) { return said(JSON.stringify({ error: { text: String(e) } }), false); } };
  return { run, asked, db: (s: string) => dbs[s]! };
};
const person = (db: DatabaseSync, id: string, more: Record<string, string | number> = {}) => { const v = { id, name: id, known: id, role: 'member', zone: 'Europe/London', created: 1, ...more }; db.prepare(`INSERT INTO accounts (${Object.keys(v).join(', ')}) VALUES (${Object.keys(v).map(() => '?').join(', ')})`).run(...Object.values(v)); };
test('the counts are right on both sides of 2.1, and only ever read', async () => {
  const site = siteOf('live'), before = kept('0006'), after = kept('9'), n = async (k: typeof before) => (await counts(site, { run: k.run })).map((c) => c.n);
  person(before.db('identity'), 'maya', { gen1: 'm' }); person(before.db('identity'), 'tom', { gen1: 't', gone: 5 }); before.db('live').exec("INSERT INTO devices (hash, account, access, name, sub, made) VALUES ('h', 'maya', 'a', 'Phone', '{}', 1)");
  assert.deepEqual(await n(before), [2, 2, 0, 1, 1, 1], 'where nobody could ask to go and wait');
  person(after.db('identity'), 'maya', { gen1: 'm' }); person(after.db('identity'), 'tom', { leaves: 9 }); person(after.db('identity'), 'ada', { leaves: 3, gone: 5 }); assert.deepEqual(await n(after), [3, 1, 2, 1, 0, 0]);
  person(after.db('identity'), 'nobody', { gone: 5 }); const all = await counts(site, { run: after.run }); assert.match(table(all), /without having asked +1 +After 2\.1’s first night, this has to be 0/); for (const q of [...before.asked, ...after.asked]) assert.match(q, /^SELECT [^;]+$/);
});
test('what couldn’t be counted isn’t called none', async () => { const all = await counts(siteOf('live'), { run: async () => said('timed out', false) }); assert.ok(all.every((c) => c.n === null)); assert.match(table(all), /Accounts +\? /); });
test('what stops an address changing is said by itself, and asked for from here', () => {
  const said = words(siteOf('live'), [{ kind: 'switch', what: 'There’s no backup.', how: 'node tools/backup.mjs live --to FOLDER' }, { kind: 'done', what: 'Everyone’s here.' }]); assert.match(said, /1 thing to do before that address can change\./); assert.match(said, /Before that address can change[^]*There’s no backup\.[^]*tools\/backup\.mjs/); assert.doesNotMatch(said, /release can go out/);
  const cli = (...a: string[]) => spawnSync(process.execPath, [TOOL, ...a], { encoding: 'utf8', timeout: 60_000 }); const no = cli('live', '--switch', 'nowhere'); assert.equal(no.status, 2); assert.match(no.stderr, /no step called nowhere/); assert.match(cli('next', '--older').stderr, /Only the live site/);
});
