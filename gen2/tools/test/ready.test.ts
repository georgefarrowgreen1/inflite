import { test } from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { ALONE, jsonIn, notThere, siteOf, SERVICES, type Run, type Site } from '../cloud.mjs'; import { send } from '../practice.mjs'; import { counts, look, lookAlone, migrations, table, words, type Found } from '../ready.mjs'; const TOOL = join(import.meta.dirname, '../ready.mjs');

const said = (out = '', ok = true) => ({ ok, out: ok ? out : '', err: ok ? '' : out }), json = (v: unknown) => said(`Some words first\n${JSON.stringify(v)}\n`), gone = said('A request to the Cloudflare API failed. This Worker does not exist on your account. [code: 10007]', false);
const STAND = 'The stand-in for InFlite 1.0', ROUTER = 'The practice router', APP = 'ABCDE12345.ai.example.app', OLDER = 'https://georgefarrowgreen.com/.well-known/webauthn';
const rule = (site: Site, to = `maya@${site.services.mail!.vars.MAIL_DOMAIN}`, on = true) => `Rule: 1\n  Name:     (none)\n  Enabled:  ${on}\n  Matchers: to:${to}\n  Actions:  worker:${site.services.mail!.name}\n  Priority: 0\n`, sending = (...all: [string, 'yes' | 'no'][]) => `┌─┬─┬─┐\n│ name │ enabled │ tag │\n├─┼─┼─┤\n${all.map(([name, on]) => `│ ${name} │ ${on} │ 0a1b │`).join('\n')}\n└─┴─┴─┘`;
/** A Cloudflare with everything in place, and the first generation answering. `over`: what's different, by the start of the command. */
const cloud = (site: Site, over: Record<string, ReturnType<typeof said>> = {}) => {
  const asked: string[] = [], run: Run = async (_site, service, args) => {
    const line = args.join(' '); asked.push(args[0] === 'versions' ? `${line}, of ${service}` : line); for (const [k, v] of Object.entries(over)) if (`${service} ${line}`.startsWith(k) || line.startsWith(k)) return v;
    if (line === 'whoami --json') return json({ loggedIn: true });
    if (line.startsWith('queues info')) return said('Queue Name: it');
    if (line === 'd1 list --json') return json([...SERVICES, ...ALONE].flatMap((s) => (site.services[s]!.d1_databases ?? []).map((d) => ({ name: d.database_name }))));
    if (line === 'versions list --json' && service === 'status') return json([{ id: 'c', annotations: { 'workers/tag': '2.2.1' } }]);
    if (/SELECT count\(\*\) AS n/.test(line)) return json([{ results: [{ n: /FROM addresses/.test(line) ? 0 : 1 }] }]);
    if (line.startsWith('d1 execute')) return json([{ results: migrations(service).map((name) => ({ name })) }]);
    if (line.startsWith('secret list')) return json([...site.services[service]!.secrets?.required ?? [], ...['GOOGLE', 'MICROSOFT', 'STRAVA', 'WAHOO'].flatMap((k) => [`${k}_ID`, `${k}_SECRET`]), 'APNS_KEY_ID', 'APNS_KEY'].map((name) => ({ name, type: 'secret_text' })));
    if (line === 'versions list --json --config wrangler-router.jsonc' && service === '../tools/older') return json([{ id: 'a', annotations: { 'workers/message': ROUTER } }]);
    if (line === 'versions list --json' && service === '../tools/older') return json([{ id: 'a', annotations: { 'workers/message': STAND } }, { id: 'b', annotations: {} }]);
    if (/^deployments status --name \S+ --json$/.test(line)) return json({ versions: [{ version_id: 'v', percentage: 100 }] });
    if (line.startsWith('email routing')) return said(`${site.services.mail!.vars.MAIL_DOMAIN !== 'inflite.ai' ? rule(site) : 'No custom routing rules found.\n'}\nCatch-all rule: enabled, action: worker:inflite-email`);
    if (line.startsWith('email sending')) return said(sending(...[...new Set([site.services.mail!.vars.MAIL_DOMAIN!, site.services.mail!.vars.HOME_DOMAIN!])].map((d): [string, 'yes'] => [d, 'yes'])));
    throw new Error(`Nothing should ask for: ${line}`);
  }; return { run, asked };
};
const outside = (over: Record<string, Response> = {}) => (async (url: string) => over[url] ?? (url.includes('/gen2/') ? new Response('', { status: 401 }) : url === OLDER ? Response.json({ origins: ['https://chat.inflite.ai', 'https://inflite.ai', 'https://weather.inflite.ai'] }) : new Response(`{"webcredentials":{"apps":["${APP}"]}}`))) as unknown as typeof fetch;
/** A site as it's kept here, with the iPhone app named and each id in its place. */
const asKept = (name = 'live', app = APP) => { const s = siteOf(name); for (const k of ['web', 'live']) s.services[k]!.vars.APPLE_APP = app; for (const d of Object.values(s.services).flatMap((x) => x!.d1_databases ?? [])) if (!d.migrations_dir) d.database_id = 'an-id'; return s; };
/** The live site as it's joined to the first generation's own mail, whose database is known by this id, or by none. */
const joinedMail = (id?: string, app = APP) => { const s = asKept('live', app), old = s.services.mail!.d1_databases!.find((d) => d.binding === 'OLD_DB')!; if (id) old.database_id = id; else delete old.database_id; return s; };
/** And as it was before that. */
const apart = () => { const s = asKept(), m = s.services.mail!; m.d1_databases = m.d1_databases!.filter((d) => d.binding !== 'OLD_DB'); m.r2_buckets = m.r2_buckets!.filter((b) => b.binding !== 'OLD_MAIL'); return s; };
/** With everything in place: `MOVES` has mail in it, so the live site is joined to that as well. */
const named = (name = 'live', app = APP) => name === 'live' ? joinedMail('an-id', app) : asKept(name, app);
const mx = async () => [{ exchange: 'amir.mx.cloudflare.net', priority: 1 }], gf = `${import.meta.dirname}/nowhere`;
const seen = async (site: Site, o: { over?: Parameters<typeof cloud>[1]; web?: Record<string, Response>; repo?: string; mx?: typeof mx; number?: string; rooms?: string | null } = {}) => { const c = cloud(site, o.over); return { ...c, found: await look(site, { run: c.run, fetch: outside(o.web), mx: o.mx ?? mx, repo: o.repo ?? gf, chat: true, number: o.number ?? '2.9.2', rooms: o.rooms === undefined ? '2.9.1' : o.rooms }) }; };
const of = (found: Found[], kind: Found['kind']) => found.filter((f) => f.kind === kind).map((f) => f.what);
test('nothing with Astra’s rooms in it can be sent, to staging either, until their release has its number', async () => {
  for (const name of ['live', 'next']) for (const [number, rooms, stops] of [['2.9.1', null, /hasn’t been given its number/], ['2.9.1', '2.9.2', /this is 2\.9\.1, but they’re said to begin with 2\.9\.2/], ['2.9.1', 'soon', /begin with soon/], ['2.9.2', '2.9.2', null], ['2.9.3', '2.9.2', null]] as const) {
    const found = of((await seen(named(name), { number, rooms })).found, 'release').filter((f) => /rooms/.test(f)); assert.equal(found.length, stops ? 1 : 0, `${name} ${number} ${rooms}`); if (stops) assert.match(found[0]!, stops);
  }
});

/** The status page saying how things are. */
const PAGE = { live: 'https://status.inflite.ai/now.json', next: 'https://status.2-next.inflite.ai/now.json' } as const, saying = (more = {}) => Response.json({ at: null, state: 'fine', parts: [{ id: 'open' }], ...more });
const alone = async (name: 'live' | 'next', over: Parameters<typeof cloud>[1] = {}, page: Response | null = saying()) => { const site = siteOf(name), c = cloud(site, over), found = await lookAlone(site, { run: c.run, fetch: (async (u: string) => { assert.equal(u, PAGE[name]); if (!page) throw new Error('no such address'); return page; }) as unknown as typeof fetch }); return { ...c, site, found, says: words(site, found, 'status') }; };
/** The front door joined to it, as it is from 2.2.1. */
const joinedTo = (site: Site) => { site.services.web!.services = [{ binding: 'STATUS', service: site.services.status!.name }]; return site; };

test('with everything in place, nothing is missing', async () => {
  for (const name of ['live', 'next']) { const site = named(name), { found } = await seen(site); assert.deepEqual([...of(found, 'release'), ...of(found, 'open'), ...of(found, 'later')], [], name); assert.match(words(site, found), /Nothing’s missing/); }
});
test('it only ever reads', async () => {
  for (const name of ['live', 'next']) for (const a of (await seen(named(name))).asked) assert.match(a, /^(whoami|versions list --json|deployments status --name \S+ --json$|queues info|d1 list|secret list|email routing rules list|email sending list|d1 execute \S+ --remote --json --command SELECT )/, a);
});
test('a first look says what to make, and how, before a release can go out', async () => {
  const site = siteOf('next'), { found } = await seen(site, { over: { 'queues info': said('Queue "x" does not exist.', false), 'd1 list': json([]), 'secret list': gone } }), stops = found.filter((f) => f.kind === 'release');
  assert.deepEqual(stops.filter((f) => /queue/.test(f.what)).map((f) => f.how), ['npx wrangler queues create inflite2-next-jobs', 'npx wrangler queues create inflite2-next-jobs-dead']);
  assert.equal(stops.filter((f) => /database/.test(f.what)).length, 7); assert.deepEqual(stops.filter((f) => /KEEP_KEY/.test(f.what)).map((f) => f.how), ['identity', 'mail', 'live'].map((s) => `In services/${s}: npx wrangler secret put KEEP_KEY --env next`));
  assert.deepEqual(stops.filter((f) => /GEN2_KEY/.test(f.what)).map((f) => /for (\w+)\./.exec(f.what)![1]).sort(), ['core', 'identity', 'live', 'web']); assert.ok(stops.filter((f) => /GEN2_KEY/.test(f.what)).every((f) => /practice\.mjs send/.test(f.how!)), 'shared with the stand-in, so never one for a service by itself');
  assert.match(words(site, found), /16 things to do before a release can go out\.$/);
});
test('staging says when what stands in for the first generation isn’t there, and the live site never asks', async () => {
  const at = '../tools/older versions list --json', both = 'node tools/practice.mjs send --env next says how to put it there.', none = await seen(named('next'), { over: { [at]: gone } }), odd = await seen(named('next'), { over: { [at]: said('fetch failed', false) } });
  assert.deepEqual(none.found.filter((f) => f.kind === 'release').map((f) => [f.what, f.how]), [['The stand-in for the first generation isn’t on staging, and InFlite 2 there is joined to it.', both], ['The practice router isn’t on staging, and the route planner there is joined to it.', both]]); assert.deepEqual(of(odd.found, 'unsure'), ['Whether the stand-in for the first generation is on staging.', 'Whether the practice router is on staging.']);
  const key = await seen(named('next'), { over: { [at]: json([{ id: 'b', annotations: { 'workers/triggered_by': 'secret' } }]) } }); assert.equal(of(key.found, 'release').length, 2, 'its key makes an empty Worker of that name, and comes first');
  let how = ''; await send(siteOf('next'), { say: (l) => { how += l; } }); assert.ok(how.includes(`deploy --message "${STAND}"`), 'and that’s what it’s sent as');
  const alone = await seen(named('next'), { over: { [`${at} --config`]: gone } }); assert.deepEqual(of(alone.found, 'release'), ['The practice router isn’t on staging, and the route planner there is joined to it.']); assert.ok(how.includes(`--message "${ROUTER}"`));
  const live = await seen(named()); assert.ok(!live.asked.some((a) => a.includes('tools/older'))); assert.ok(!live.found.some((f) => /stand-in/.test(f.what)));
});
test('a Worker of the first generation’s that something here is joined to, and that isn’t there, stops a release before anything’s changed', async () => {
  const at = 'web deployments status --name inflite-next --json', { found, asked } = await seen(named(), { over: { [at]: gone } }), stops = found.filter((f) => f.kind === 'release'); assert.deepEqual(stops.map((f) => f.what), ['The Worker inflite-next isn’t there, and doors is joined to it.']); assert.match(stops[0]!.how!, /don’t make one/);
  assert.deepEqual(asked.filter((a) => a.startsWith('deployments')).map((a) => a.split(' ')[3]).sort(), ['inflite', 'inflite-apps', 'inflite-email', 'inflite-next', 'inflite-routing'], 'each once, and none of InFlite 2’s own: those are what’s being sent');
  assert.deepEqual(of((await seen(named(), { over: { [at]: said('fetch failed', false) } })).found, 'unsure'), ['Whether the Worker inflite-next is there.']); assert.ok(!(await seen(named('next'))).asked.some((a) => a.startsWith('deployments')), 'staging’s stand-in is looked for by itself');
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
  const crossed = 'mail d1 execute inflite2-mail --remote --json --command SELECT state', straight = await rule(here, named(), { [crossed]: json([{ results: [{ state: 'on' }] }]) }); assert.ok(!of(straight, 'open').some((w) => w.startsWith('No address at'))); assert.ok(of(await rule(there, named('next')), 'open').includes('No address at home-next.inflite.ai has mail sent to InFlite yet.'), 'each needs its own there'); assert.ok(of(straight, 'done').includes('Mail at inflite.ai comes straight here.')); assert.ok(of(await rule(there), 'done').includes('Mail at inflite.ai goes to the first InFlite, and is fetched across.'));
  for (const yet of [[], [{ state: 'copying' }], [{ state: 'off' }]]) { const f = await rule(here, named(), { [crossed]: json([{ results: yet }]) }); assert.ok(of(f, 'open').includes('Mail at inflite.ai is sent here before the mailbox has moved, so the first InFlite’s Mail never gets it.')); assert.ok(!of(f, 'done').some((w) => w.startsWith('Mail at inflite.ai'))); }
  const dark = await rule(here, named(), { [crossed]: said('Not now.', false) }); assert.ok(of(dark, 'unsure').some((w) => w.startsWith('Whether mail at inflite.ai'))); assert.ok(!of(dark, 'done').some((w) => w.startsWith('Mail at inflite.ai')));
  for (const no of ['disabled, action: worker:inflite2-mail', 'disabled, action: drop', 'enabled, action: worker:something-else']) { const f = await rule(no); assert.ok(of(f, 'open').includes('Mail at inflite.ai goes nowhere.'), no); assert.ok(!of(f, 'release').length, 'and it never stops a release'); }
  assert.ok(of(await rule('enabled, action: worker:inflite2-next-mail', named('next')), 'open').some((w) => w.includes('only for practice'))); assert.ok(!of(await rule('disabled, action: drop', named('next')), 'open').some((w) => w.includes('Mail at inflite.ai')));
});
test('once the mailbox has moved, moving the rule is left to the owner, and holds nothing up', async () => {
  const site = named(), { found } = await seen(site, { over: { 'mail d1 execute inflite2-mail --remote --json --command SELECT state': json([{ results: [{ state: 'on' }] }]) } }); assert.deepEqual(found.filter((f) => f.kind === 'owner').map((f) => [f.what, /inflite2-mail/.test(f.how!)]), [['The catch-all has still to move.', true]]); assert.deepEqual([of(found, 'release'), of(found, 'open')], [[], []]); assert.match(words(site, found), /Yours to do, when you’re ready:\n  - The catch-all has still to move\./);
});
test('the first generation’s own database is named by its id, and never compared with ours', async () => {
  const { found } = await seen(joinedMail()), { asked } = await seen(joinedMail('an-id')); assert.deepEqual(found.filter((f) => f.kind === 'release' && /OLD_DB/.test(f.what)).map((f) => f.what), ['OLD_DB has no id, so an empty one could be made.']); assert.ok(!asked.some((a) => a.startsWith('d1 execute inflite-email-db')));
  assert.deepEqual(of((await seen(named('next'), { over: { 'd1 list': json([]) } })).found, 'release').filter((w) => w.includes('old-mail')), ['The database inflite2-next-old-mail isn’t there.']);
});
test('the live site is joined to the first generation’s own mail by its id, and couldn’t have mail in MOVES if it weren’t', async () => {
  const mail = siteOf('live').services.mail!, old = mail.d1_databases!.find((d) => d.binding === 'OLD_DB')!; assert.deepEqual([mail.d1_databases!.map((d) => d.binding), mail.r2_buckets!.map((b) => [b.binding, b.bucket_name])], [['DB', 'OLD_DB'], [['MAIL', 'inflite2-mail'], ['OLD_MAIL', 'inflite-email-mail']]]);
  assert.equal(old.database_name, 'inflite-email-db'); assert.match(old.database_id ?? '', /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/); assert.equal(old.migrations_dir, undefined, 'and nothing here ever changes how it’s laid out');
  const says = async (site: Site, moves: string) => { site.services.live!.vars.MOVES = moves; return of((await seen(site)).found, 'release'); }, not = 'Mail is in MOVES, and the older Mail isn’t joined to it.';
  assert.deepEqual(await says(apart(), ''), []); assert.deepEqual(await says(apart(), 'diary:owner'), []); for (const m of ['mail:owner', 'diary:all, mail:all', siteOf('live').services.live!.vars.MOVES!]) { assert.deepEqual(await says(apart(), m), [not], m); assert.deepEqual(await says(joinedMail('an-id'), m), [], m); }
  const half = apart(); half.services.mail!.d1_databases!.push({ ...old, database_id: 'an-id' }); assert.deepEqual(await says(half, 'mail:must'), [not], 'its database alone isn’t enough');
});
test('an id that’s another database’s is said, and nobody’s ever told to make the first generation’s', async () => {
  const site = joinedMail('an-id'), list = (uuid: string, has = true) => ({ 'd1 list': json(SERVICES.flatMap((s) => site.services[s]!.d1_databases ?? []).filter((d) => has || d.migrations_dir).map((d) => ({ name: d.database_name, uuid: d.migrations_dir ? 'ours' : uuid }))) }), stops = async (o: Record<string, ReturnType<typeof said>>) => (await seen(site, { over: o })).found.filter((f) => f.kind === 'release');
  assert.deepEqual(await stops(list('an-id')), []); assert.deepEqual((await stops(list('other'))).map((f) => f.what), ['The id OLD_DB has isn’t inflite-email-db’s.']);
  const [none, ...more] = await stops(list('an-id', false)); assert.deepEqual([none!.what, more], ['The database inflite-email-db isn’t there.', []]); assert.doesNotMatch(none!.how!, /create/);
});
test('the first generation’s Mail is said to be needed until nothing has come by the old way for 30 days', async () => {
  const DAY = 864e5, then = async (row: object, all = 'inflite2-mail') => (await seen(named(), { over: { 'email routing': said(`Rule: 1\n  Enabled:  true\n  Matchers: to:maya@inflite.ai\n  Actions:  worker:inflite2-mail\n\nCatch-all rule: enabled, action: worker:${all}`), 'mail d1 execute inflite2-mail --remote --json --command SELECT state': json([{ results: [row] }]) } })).found, on = { state: 'on', direct: Date.now() - 60 * DAY, old: null };
  assert.ok(of(await then(on), 'done').some((w) => w.startsWith('Nothing has come by the first InFlite’s Mail for 30 days'))); for (const row of [{ ...on, old: Date.now() - 5 * DAY }, { ...on, direct: Date.now() - DAY }]) assert.ok(of(await then(row), 'later').some((w) => w.startsWith('The first InFlite’s Mail is still needed until ')));
  assert.ok(of(await then({ ...on, direct: null }), 'later').some((w) => w === 'The first InFlite’s Mail is still needed: none has come straight here yet.')); assert.ok(of(await then(on, 'inflite-email'), 'owner').length); assert.ok(!(await then({ state: 'copied', direct: null, old: null })).some((f) => /still needed/.test(f.what)));
});
test('sending is looked at for both domains, and one isn’t taken for the other', async () => {
  const apart = named(), only = { over: { 'email sending': said(sending(['inflite.ai', 'yes'])) } }, once = of((await seen(named(), only)).found, 'done').filter((w) => w.startsWith('Mail can be sent')); assert.deepEqual(once, ['Mail can be sent from inflite.ai.'], 'one domain is said once');
  apart.services.mail!.vars.MAIL_DOMAIN = 'post.inflite.ai'; const { found } = await seen(apart, only); assert.deepEqual(of(found, 'open').filter((w) => /sent from/.test(w)), ['Mail can’t be sent from post.inflite.ai yet.']); assert.ok(of(found, 'done').includes('Mail can be sent from inflite.ai.'));
});
test('one address sent here before the mailbox has moved is said, and after it is nothing to put right', async () => {
  const site = named(), at = async (r: string, state: object[] = []) => of((await seen(site, { over: { 'email routing': said(`${r}\nCatch-all rule: enabled, action: worker:inflite-email`), 'mail d1 execute inflite2-mail --remote --json --command SELECT state': json([{ results: state }]) } })).found, 'open');
  assert.deepEqual(await at(rule(site)), ['Mail for one address is sent here before the mailbox has moved, so the first InFlite’s Mail never gets it.']); assert.deepEqual(await at(rule(site, undefined, false)), []); assert.deepEqual(await at(rule(site), [{ state: 'on', direct: null, old: null }]), []);
});
test('staging’s own name being sent mail can wait, and the live one can’t', async () => {
  const at = (site: Site, kind: Found['kind']) => seen(site, { mx: async () => [] }).then((s) => of(s.found, kind).filter((w) => /sent mail/.test(w)));
  assert.deepEqual([(await at(named('next'), 'later')).length, (await at(named('next'), 'open')).length, (await at(named(), 'open')).length], [1, 0, 1]);
});
test('sending is asked of the very name it sends from, and turned on', async () => {
  const says = async (name: string, ...all: [string, 'yes' | 'no'][]) => of((await seen(named(name), { over: { 'email sending': said(sending(...all)) } })).found, 'open');
  assert.deepEqual(await says('live', ['inflite.ai', 'yes']), []); assert.deepEqual(await says('next', ['inflite.ai', 'yes'], ['home-next.inflite.ai', 'yes']), []);
  for (const x of [['home-next.inflite.ai', 'yes'], ['inflite.ai', 'no']] as const) assert.deepEqual(await says('live', [...x]), ['Mail can’t be sent from inflite.ai yet.']); assert.deepEqual(await says('next', ['inflite.ai', 'yes']), ['Mail can’t be sent from home-next.inflite.ai yet.']);
});
test('whether the first generation answers is told apart from not being able to ask', async () => {
  const at = 'https://account.inflite.ai/api/account/gen2/adopt', off = await seen(named(), { web: { [at]: new Response('', { status: 404 }) } }), odd = await seen(named(), { web: { [at]: new Response('', { status: 503 }) } });
  assert.ok(of(off.found, 'open').some((w) => w.startsWith('The first generation doesn’t answer'))); assert.ok(of(odd.found, 'unsure').includes('Whether the first generation answers InFlite 2.')); assert.ok(!of(odd.found, 'open').length);
});
test('the older passkeys work here once their own site says so, and both its Workers’ settings do', async () => {
  const at = mkdtempSync(join(tmpdir(), 'ready-')), has = '{ "vars": { "HUB_ORIGINS": "https://os.inflite.ai, https://inflite.ai" } }', weather = '{ "vars": { "HUB_ORIGINS": "https://inflite.ai,https://weather.inflite.ai" } }', not = '{ // a word\n "vars": { "HUB_ORIGINS": "https://os.inflite.ai" } }', asked = async (worker: string, gfg: string, live?: Response) => {
    writeFileSync(join(at, 'wrangler.worker.jsonc'), worker); writeFileSync(join(at, 'wrangler.gfg.jsonc'), gfg); const { found } = await seen(named(), { repo: at, web: live ? { [OLDER]: live } : {} }); return found.filter((f) => /passkeys made at georgefarrowgreen\.com/i.test(f.what));
  }, away = () => new Response('', { status: 503 }), old = () => Response.json({ origins: ['https://os.inflite.ai'] });
  try {
    const [one] = await asked(has, not, away()); assert.equal(one!.kind, 'open'); assert.match(one!.how!, /wrangler\.gfg\.jsonc/); assert.doesNotMatch(one!.how!, /worker/);
    const [other] = await asked(not, has); assert.equal(other!.kind, 'open'); assert.match(other!.how!, /wrangler\.worker\.jsonc/); assert.doesNotMatch(other!.how!, /gfg/);
    // (Weather by itself has an address of its own, and it's said of each)
    assert.deepEqual((await asked(has, has, away())).map((f) => f.kind), ['done', 'open']); assert.match((await asked(has, has, away()))[1]!.how!, /add https:\/\/weather\.inflite\.ai to HUB_ORIGINS/); assert.deepEqual((await asked(weather, weather, away())).map((f) => f.kind), ['done', 'done']);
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
test('a company’s news is on, on the live site and on staging', () => { for (const name of ['live', 'next'] as const) assert.equal(siteOf(name).services.core!.vars.PRICES_NEWS, 'yes', name); });
test('what stops an address changing is said by itself, and asked for from here', () => {
  const said = words(siteOf('live'), [{ kind: 'switch', what: 'There’s no backup.', how: 'node tools/backup.mjs live --to FOLDER' }, { kind: 'done', what: 'Everyone’s here.' }]); assert.match(said, /1 thing to do before that address can change\./); assert.match(said, /Before that address can change[^]*There’s no backup\.[^]*tools\/backup\.mjs/); assert.doesNotMatch(said, /release can go out/);
  const cli = (...a: string[]) => spawnSync(process.execPath, [TOOL, ...a], { encoding: 'utf8', timeout: 60_000 }); const no = cli('live', '--switch', 'nowhere'); assert.equal(no.status, 2); assert.match(no.stderr, /no step called nowhere/); assert.match(cli('next', '--older').stderr, /Only the live site/);
});

/* ---- the status page, which goes out by itself ---- */
test('an ordinary look says only whether the status page is there, and that stops a release once the front door is joined to it', async () => {
  for (const name of ['live', 'next'] as const) {
    const away = { over: { 'status versions list': gone } }, first = await seen(named(name), away), then = await seen(joinedTo(named(name)), away), had = (f: Found[]) => f.filter((x) => /status page/.test(x.what)).map((x) => x.kind), apart = named(name); apart.services.web!.services = [];
    assert.deepEqual(had((await seen(apart, away)).found), ['later'], 'it stands by itself, and nothing waits for it'); assert.equal(had(first.found).length, 1); assert.deepEqual(had(then.found), ['release'], 'Cloudflare won’t take a Worker that’s bound to one that isn’t there');
    const stop = then.found.find((f) => f.kind === 'release')!; assert.ok(stop.how!.includes(`node tools/release.mjs ${name} --only status --go`)); assert.deepEqual(had((await seen(joinedTo(named(name)))).found), ['done']);
    // (its secrets make an empty Worker of that name, which has nothing in it to be joined to)
    assert.deepEqual(had((await seen(joinedTo(named(name)), { over: { 'status versions list': json([{ id: 'a', annotations: { 'workers/triggered_by': 'secret' } }]) } })).found), ['release']); assert.deepEqual(had((await seen(joinedTo(named(name)), { over: { 'status versions list': said('fetch failed', false) } })).found), ['unsure']); assert.deepEqual(had((await seen(joinedTo(named(name)), { over: { 'status versions list': said('Something else') } })).found), ['unsure']);
  }
});
test('a release that gives a database something new says that work can be planned, unless it is, or there’s no page to plan it on', async () => {
  const over = { 'core d1 execute': json([{ results: [{ name: '0001_core.sql' }] }]) }, plan = async (web: Response | undefined, more = {}) => (await seen(named(), { over: { ...over, ...more }, web: web ? { [PAGE.live]: web } : {} })).found.filter((f) => f.plan);
  const [one, ...rest] = await plan(saying()); assert.deepEqual(rest, []); assert.equal(one!.kind, 'later', 'it stops nothing'); assert.match(one!.what, /gives core something new, and no work’s planned/); assert.match(one!.how!, /https:\/\/status\.inflite\.ai .*Plan some work/);
  assert.deepEqual(await plan(saying({ works: { title: 'Moving house' } })), []); assert.deepEqual(await plan(saying(), { 'status versions list': gone }), []); assert.equal((await plan(new Response('', { status: 500 }))).length, 1); assert.deepEqual((await seen(named())).found.filter((f) => f.plan), []);
  assert.deepEqual(await plan(saying(), { 'core d1 execute': json([{ results: [] }]) }), [], 'a database’s first release stops nobody');
});
test('with everything in place, the status page can go out, and InFlite needn’t answer', async () => {
  for (const name of ['live', 'next'] as const) { const { found, asked, says } = await alone(name); assert.ok(found.length > 7 && found.every((f) => f.kind === 'done'), says); assert.match(says, /^The status page, .*: https:\/\/status.*\n[\s\S]*Nothing’s missing\.$/); for (const a of asked) assert.match(a, /^(whoami --json|versions list --json, of status|d1 list --json|secret list --format json|email sending list inflite\.ai|d1 execute \S+ --remote --json --command SELECT [^;]+)$/, a); }
});
test('the first time, it says what to make for the status page, and how', async () => {
  const { found, says } = await alone('next', { 'd1 list': json([]), 'secret list': gone, 'versions list': gone }, null); assert.deepEqual(found.filter((f) => f.kind === 'release').map((f) => f.how), ['npx wrangler d1 create inflite2-next-status', 'In services/status: openssl rand -base64 48 | npx wrangler secret put KEEP_KEY --env next', 'In services/status: npx wrangler secret put OWNER_EMAIL --env next, and give it the address that’s told when something breaks']);
  assert.deepEqual(of(found, 'open'), ['https://status.2-next.inflite.ai doesn’t answer yet.']); assert.match(says, /Before it can be sent:[\s\S]*Before it can be relied on:[\s\S]*3 things to do before it can be sent\.$/); assert.ok(!found.some((f) => /told|knows/.test(f.what)), 'there’s nothing to ask of a page that isn’t there');
  const other = await alone('live', { 'versions list': gone }, new Response('Hello')); assert.ok(of(other.found, 'open').includes('Something else answers at status.inflite.ai.'));
});
test('the page has one owner, who can sign in to it, be reached, and has said where', async () => {
  const none = json([{ results: [{ n: 0 }] }]), two = json([{ results: [{ n: 2 }] }]), odd = said('timed out', false), open = async (over: Record<string, ReturnType<typeof said>>) => of((await alone('live', over)).found, 'open'), at = (db: string, sql: string) => `d1 execute inflite2-${db} --remote --json --command SELECT count(*) AS n FROM ${sql}`;
  assert.match((await open({ [at('identity', 'accounts')]: none })).join(), /has no owner/); assert.match((await open({ [at('identity', 'accounts')]: two })).join(), /more than one owner/); assert.match((await open({ [at('identity', 'passkeys')]: none })).join(), /no passkey made for inflite\.ai/);
  assert.match((await open({ [at('status', 'owners')]: none })).join(), /hasn’t been told who the owner is/); assert.match((await open({ [at('status', 'subs')]: none })).join(), /None of the owner’s browsers/); for (const x of [['home-next.inflite.ai', 'yes'], ['inflite.ai', 'no']] as const) assert.match((await open({ 'email sending': said(sending([...x])) })).join(), /can’t send email from inflite\.ai/);
  const taken = await alone('live', { [at('mail', 'addresses')]: json([{ results: [{ n: 1 }] }]) }); assert.deepEqual(of(taken.found, 'release'), ['Someone has the address status@inflite.ai, which its emails come from.']);
  const quiet = await alone('live', { 'd1 execute': odd }); assert.deepEqual([...of(quiet.found, 'release'), ...of(quiet.found, 'open')], [], 'what can’t be asked is never said to be missing'); assert.ok(of(quiet.found, 'unsure').includes('Whether InFlite has one owner.'));
});
test('what’s counted for the status page is asked of the real tables, and names nobody', async () => {
  const site = siteOf('live'), dbs = Object.fromEntries(['identity', 'mail', 'status'].map((s) => { const db = new DatabaseSync(':memory:'); for (const f of migrations(s)) db.exec(readFileSync(join(import.meta.dirname, `../../services/${s}/migrations`, f), 'utf8')); return [s, db]; })), c = cloud(site);
  const run: Run = async (s, service, args, o) => { const sql = args.at(-1)!; if (!/count\(\*\) AS n/.test(sql)) return c.run(s, service, args, o); const rows = dbs[service]!.prepare(sql).all(); assert.deepEqual(Object.keys(rows[0]!), ['n']); return json([{ results: rows }]); }, look = async () => (await lookAlone(site, { run, fetch: (async () => saying()) as unknown as typeof fetch }));
  assert.match(of(await look(), 'open').join(), /has no owner/); person(dbs.identity!, 'maya', { role: 'owner' }); person(dbs.identity!, 'tom'); const key = (id: string, account: string, rp: string) => dbs.identity!.prepare("INSERT INTO passkeys (id, account, key, alg, rp, created) VALUES (?, ?, 'k', -7, ?, 1)").run(id, account, rp);
  key('a', 'maya', 'georgefarrowgreen.com'); key('b', 'tom', 'inflite.ai'); assert.match(of(await look(), 'open').join(), /no passkey made for/, 'one from the older address can’t be used there, nor can someone else’s'); key('c', 'maya', 'inflite.ai');
  dbs.status!.exec("INSERT INTO owners (id, key, alg) VALUES ('c', 'k', -7); INSERT INTO subs (hash, sub, own, made) VALUES ('h', 's', 1, 1)"); assert.deepEqual((await look()).filter((f) => f.kind !== 'done'), []); dbs.mail!.exec("INSERT INTO addresses (address, plain, account, at) VALUES ('status@inflite.ai', 'status', 'tom', 1)"); assert.equal(of(await look(), 'release').length, 1);
});
