// The status page goes out by itself: an ordinary release never touches it, and what's asked of it is what says whether it's working, read with no script.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { routes, statusRoutes } from '@inflite/contract';
import { shown } from '../../services/status/src/list.ts'; import { ALONE, SERVICES, siteOf, type Run } from '../cloud.mjs';
import { asked, goBack, goBackAlone, NONE, NUMBER, release, releaseAlone, steps, stored, watchAlone, wrongAlone } from '../release.mjs';

const site = siteOf('next'), MIN = 60e3, NOW = Date.parse('2027-03-14T14:05:20Z'), now = () => NOW, ok = { ok: true, out: '', err: '' }, no = { ok: false, out: '', err: 'It broke.' };
/** A Cloudflare that notes what it's asked to change. `fails`: the start of what goes wrong. `first`: it's never been sent. */
const cloud = (fails = '', first = false) => { const did: string[] = [], run: Run = async (_s, service, args) => {
  if (args[0] === 'deployments') return first ? { ...no, err: 'This Worker does not exist on your account. [code: 10007]' } : { ...ok, out: JSON.stringify({ versions: [{ version_id: `was-${service}`, percentage: 100 }] }) };
  const line = `${service} ${args[0] === 'd1' ? args.slice(0, 3).join(' ') : args[0] === 'rollback' ? `back ${args[1]}` : args.includes('--dry-run') ? 'build' : args[0]}`; did.push(line); return fails && line.startsWith(fails) ? no : ok;
}; return { did, run }; };
const go = async (c: ReturnType<typeof cloud>, o: Parameters<typeof releaseAlone>[1] = {}) => { const lines: string[] = [], out = await releaseAlone(site, { run: c.run, say: (l) => lines.push(l), ready: async () => [], check: async () => null, now, ...o }); return { out, said: lines.join('\n') }; };
const WHOLE = ['status build', 'status d1 migrations apply', 'status deploy'];

test('an ordinary release never sends status', async () => {
  assert.deepEqual(ALONE, ['status']); assert.ok(!SERVICES.includes('status')); const c = cloud(), all = steps(site); for (const [what, s] of [...all.build, ...all.add, ...all.send]) assert.notEqual(s, 'status', what);
  assert.ok(await release(site, { run: c.run, say: () => {}, ready: async () => [], check: async () => null, version: () => 'abc', fetch: (async () => Response.json({ info: { version: '2.1.1' } })) as unknown as typeof fetch, floors: [] })); assert.ok(c.did.length > 20); assert.ok(!c.did.some((d) => d.startsWith('status')));
});
test('sent by itself, it’s built, its own database first, and then nothing but itself', async () => {
  const c = cloud(), kept: unknown[] = [], checks: unknown[] = [], r = await go(c, { keep: (k) => kept.push(k), check: async (_s, o) => { checks.push(o); return null; } }); assert.ok(r.out); assert.deepEqual(c.did, WHOLE); assert.deepEqual(kept, [{ release: null, services: { status: 'was-status' } }]);
  assert.deepEqual(checks, [{ least: true }, { since: NOW }], 'and it has to have looked again since'); assert.match(r.said, /out on staging: https:\/\/status\.2-next\.inflite\.ai$/); assert.deepEqual(stored(site, ALONE), ['status']);
  const [, , args] = steps(site, 'Why', NUMBER, ALONE).send[0]!; assert.deepEqual(args, ['deploy', '--message', 'Why', '--tag', NUMBER], 'its number is how it’s known to have been sent');
});
test('it changes nothing with something missing, or that can’t be built, or whose database can’t be given what’s new', async () => {
  const a = cloud(), x = await go(a, { ready: async () => [{ kind: 'release', what: 'OWNER_EMAIL isn’t set for status.', how: 'Set it.' }, { kind: 'open', what: 'Nobody’s told first.' }] }); assert.ok(!x.out); assert.deepEqual(a.did, []); assert.match(x.said, /OWNER_EMAIL.*\n    Set it\.\nNothing was changed/); assert.doesNotMatch(x.said, /told first/);
  const b = cloud('status build'), y = await go(b); assert.ok(!y.out); assert.deepEqual(b.did, WHOLE.slice(0, 1)); assert.match(y.said, /It broke\.\nNothing was changed/); const d = cloud('status d1'); assert.ok(!(await go(d)).out); assert.deepEqual(d.did, WHOLE.slice(0, 2));
  assert.ok((await go(cloud(), { ready: async () => [{ kind: 'open', what: 'Nobody’s told first.' }] })).out, 'what it’s only relied on for can wait');
});
test('one that can’t be sent, or never looks, is put back; the first of all has nothing to go back to', async () => {
  const a = cloud('status deploy'), x = await go(a); assert.ok(!x.out); assert.deepEqual(a.did, [...WHOLE, 'status back was-status']); assert.match(x.said, /The one before is running again/);
  const b = cloud(), y = await go(b, { check: async (_s, o) => o.least ? null : 'It hasn’t looked.' }); assert.ok(!y.out); assert.equal(b.did.at(-1), 'status back was-status'); assert.match(y.said, /It hasn’t looked\.\nPutting status back/);
  const c = cloud('', true), z = await go(c, { check: async () => 'There’s nothing.' }); assert.ok(!z.out); assert.deepEqual(c.did, WHOLE); assert.match(z.said, /nothing to go back to/); assert.match((await go(cloud('', true), { check: async (_s, o) => o.least ? null : 'No.' })).said, /nothing to go back to/, 'nor when what answers there isn’t it'); assert.match((await go(cloud('status back'), { check: async (_s, o) => o.least ? null : 'No.' })).said, /Do it by hand in services\/status/);
});
test('it goes back by its own file, which nothing of InFlite’s is touched by; and InFlite’s doesn’t touch it', async () => {
  const back = async (c: ReturnType<typeof cloud>, services: Record<string, string | null>, w: string | null = null) => { const lines: string[] = [], out = await goBackAlone(site, { release: null, services }, { run: c.run, say: (l) => lines.push(l), check: async (_s, o) => { assert.equal(o.since, NOW); return w; }, now }); return { out, said: lines.join('\n') }; };
  const a = cloud(); assert.ok((await back(a, { status: 'v1' })).out); assert.deepEqual(a.did, ['status back v1']); const b = cloud(); assert.match((await back(b, { web: 'v1' })).said, /names no status page/); assert.deepEqual(b.did, []); assert.match((await back(cloud(), { status: 'v1' }, 'Still not.')).said, /still not right\. Still not\./);
  const c = cloud(); assert.ok(!await goBack(site, { release: null, services: { status: 'v1' } }, { run: c.run, say: () => {} })); assert.deepEqual(c.did, []);
});
test('it’s asked for from the command line by name, and nothing else can be', () => {
  assert.deepEqual(asked(['next', '--only', 'status', '--go']), { name: 'next', what: 'go', anyway: false, only: 'status' }); for (const a of [['--only'], ['--only', 'web'], ['--only', '--go']]) assert.throws(() => asked(['next', ...a]), /Only the status page/);
});

/* ---- whether it's working ---- */
const names = shown.map((p) => p.name), KEY = 'B'.repeat(87), says = (more = {}) => ({ at: new Date(NOW - 20e3).toISOString(), state: 'fine', say: 'Everything’s working', parts: shown.map((p) => ({ id: p.id, name: p.name, state: 'fine', group: p.group })), ...more });
const anyone = { 'access-control-allow-origin': '*' }, FILES = '<link rel="stylesheet" href="/status-A.css"><script type="module" src="/page-A.js"></script>', html = (body: string, policy = "default-src 'none'") => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', ...(policy ? { 'content-security-policy': policy } : {}) } });
/** A page with everything in place. `over`: what's different, by address. */
const web = (over: Record<string, Response> = {}) => { const seen: string[] = []; return Object.assign(async (u: string, o?: RequestInit) => {
  assert.ok(u.startsWith(`${site.status}/`), u); const at = new URL(u).pathname; seen.push(`${o?.method ?? 'GET'} ${at}`); if (at === '/internal/owners') assert.equal(o?.body, undefined, 'nothing that could change anything');
  return over[at]?.clone() ?? ({ '/': () => html(`${FILES}<h1>Everything’s working</h1>${names.join('<br>')}`), '/status-A.css': () => new Response(''), '/page-A.js': () => new Response(''), '/sw.js': () => new Response(''), '/now.json': () => Response.json(says(), { headers: anyone }), '/key': () => Response.json({ key: KEY }) } as Record<string, () => Response>)[at]?.() ?? new Response('', { status: 404 });
}, { seen }) as unknown as typeof fetch & { seen: string[] }; };
const wrong = (over: Record<string, Response> = {}, o: Parameters<typeof wrongAlone>[1] = {}) => wrongAlone(site, { fetch: web(over), now, ...o }), status = (n: number) => new Response('', { status: n }), nowhere = (code: string) => (async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code } }); }) as unknown as typeof fetch;
const said = (more: object, headers: Record<string, string> = anyone) => ({ '/now.json': Response.json(says(more), { headers }) });

test('it works when it reads whole with no script, says how InFlite is to anyone, and has looked lately', async () => {
  const w = web(); assert.equal(await wrongAlone(site, { fetch: w, now }), null); assert.deepEqual(w.seen, ['GET /', 'GET /now.json', 'GET /status-A.css', 'GET /page-A.js', 'GET /sw.js', 'GET /key', 'PUT /internal/owners']); assert.equal(routes['status.owners'].path, '/internal/owners'); assert.deepEqual([statusRoutes.now.path, statusRoutes.key.path], ['/now.json', '/key']);
  assert.match((await wrong({ '/': status(500) }))!, /doesn’t send the status page: it answered 500/); assert.match((await wrong({ '/': new Response('Hello') }))!, /doesn’t send the status page/); assert.match((await wrong({ '/': html('<script src="/page.js"></script>') }))!, /can’t be read until its script runs: “Opening InFlite”/); assert.match((await wrong({ '/': html(names.join(), '') }))!, /without saying what it may load/);
  assert.match((await wrong({ '/now.json': status(500) }))!, /doesn’t say how InFlite is: it answered 500/); assert.match((await wrong(said({ parts: [] })))!, /doesn’t say how InFlite is/); assert.match((await wrong(said({}, {})))!, /so the app can’t/); assert.match((await wrong({ '/key': status(500) }))!, /Nobody can ask/); assert.match((await wrong({ '/internal/owners': status(400) }))!, /only InFlite’s front door may ask: it answered 400/);
});
test('it isn’t working without what goes round it, or when it can’t read what it keeps, though both still read whole', async () => {
  for (const [at, what] of [['/status-A.css', 'stylesheet'], ['/page-A.js', 'script'], ['/sw.js', 'service worker']] as const) assert.match((await wrong({ [at]: status(404) }))!, new RegExp(`doesn’t send its ${what}: it answered 404`)); assert.match((await wrong({ '/': html(names.join()) }))!, /doesn’t send its stylesheet: it answered nothing/, 'it’s sent without them if they weren’t made');
  // (it looks for itself then, there and then, so what it last looked at is always new)
  assert.match((await wrong({ '/': html(`${FILES}${names.join()}The last ninety days can’t be shown just now.`) }, { since: NOW - MIN }))!, /can’t read what it keeps/);
});
test('one that’s stopped looking isn’t working, however well it reads', async () => {
  const ago = (min: number) => said({ at: new Date(NOW - min * MIN).toISOString() }); assert.equal(await wrong(ago(5.5)), null); assert.match((await wrong(ago(7)))!, /hasn’t looked at InFlite since 13:58 UTC on 2027-03-14/); assert.match((await wrong(said({ at: null })))!, /hasn’t looked at InFlite yet/);
  assert.equal(await wrong({}, { since: NOW - MIN }), null); assert.match((await wrong({}, { since: NOW }))!, /since it was sent\. It last did at 14:05 UTC/); assert.equal(await wrong(said({ at: null }), { least: true }), null, 'but it’s one to go back to'); assert.match((await wrong({ '/': status(500) }, { least: true }))!, /500/);
});
test('the watch waits longer before it’s believed, and lets pass only a page that’s never been there', async () => {
  const at = (min: number) => watchAlone(site, { fetch: web(said({ at: new Date(NOW - min * MIN).toISOString() })), now }); assert.deepEqual([(await at(19)).wrong, (await at(21)).wrong, (await at(21)).yet], [false, true, false]);
  const missing = (release: string | null) => watchAlone(site, { now, fetch: (async (u: string) => u.startsWith(site.origin) ? release ? Response.json({ info: { version: release } }) : status(502) : nowhere('ENOTFOUND')(u)) as unknown as typeof fetch }); for (const [release, yet] of [['2.1.4', true], [null, true], ['2.2.1', false], ['2.5.1', false]] as const) { const w = await missing(release); assert.ok(w.wrong && w.say.startsWith(NONE), w.say); assert.equal(w.yet, yet, `${release}`); }
  for (const code of ['ECONNREFUSED', 'EAI_AGAIN']) assert.equal((await watchAlone(site, { now, fetch: nowhere(code) })).yet, false, `${code}: it’s there, or that can’t be told`);
});
test('the watch looks at both, each by itself, and at the status page as an address that may not be there yet', () => {
  const file = readFileSync(join(import.meta.dirname, '../../../.github/workflows/gen2-watch.yml'), 'utf8'), jobs = file.slice(file.indexOf('\njobs:')).split(/^ {2}(?=\w+:$)/m).slice(1); assert.equal(jobs.length, 2); assert.equal(jobs[1]!.match(/node tools\/release\.mjs live --only status --check/g)!.length, 2); assert.match(jobs[1]!, /= 3 /); assert.doesNotMatch(jobs[1]!, /needs:/, 'or it wouldn’t look when InFlite’s down');
});
test('the deploy workflow can say what astra needs to be given, and says it of nothing else', () => {
  const file = readFileSync(join(import.meta.dirname, '../../../.github/workflows/gen2-deploy.yml'), 'utf8'); assert.match(file, /\n {6}mac:\n[^]*?type: boolean\n {8}default: false/); assert.match(file, /MAC: \$\{\{ inputs\.mac && inputs\.step == 'astra' && '--mac-done' \|\| '' \}\}/); assert.match(file, /node tools\/switch\.mjs "\$SITE" "\$STEP" --go \$MAC\n/); assert.match(file, /node tools\/switch\.mjs "\$SITE" "\$STEP" --back\n/);
});
test('the deploy workflow never gives live’s Weather or inflite.ai, whose counts of people would be in a public log, and can give them back', () => {
  const file = readFileSync(join(import.meta.dirname, '../../../.github/workflows/gen2-deploy.yml'), 'utf8'), no = file.indexOf('case "$SITE $WHAT $STEP" in "live switch weather" | "live switch home")'); assert.ok(no > 0 && no < file.indexOf('echo "there=yes"')); assert.match(file.slice(no), /^[^\n]*exit 1 ;; esac\n/); assert.doesNotMatch(file, /--without/);
});
test('the deploy workflow can send it, and only it', () => {
  const file = readFileSync(join(import.meta.dirname, '../../../.github/workflows/gen2-deploy.yml'), 'utf8'); assert.match(file, /options: \[.*release the status page.*\]/); assert.match(file, /ONLY: \$\{\{ inputs\.what == 'release the status page' && '--only status' \|\| '' \}\}/); assert.match(file, /node tools\/release\.mjs "\$SITE" \$ONLY --go/); assert.match(file, /node tools\/ready\.mjs "\$SITE" \$ONLY/);
});
