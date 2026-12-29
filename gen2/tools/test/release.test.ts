import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs'; import { dirname, resolve } from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { openapi } from '../../services/web/src/openapi.ts';
import { SERVICES, siteOf, type Run } from '../cloud.mjs'; import { below, exact, FIRST, FLOORS, order, ROOMS, roomsFloor, unset, type Floor } from '../floor.mjs'; import { migrations } from '../ready.mjs'; import { asked, back, byNumber, goBack, noted, noteSaid, NUMBER, numbers, release, running, settled, steps, wrong, type Kept } from '../release.mjs'; import { routesOf } from '../doors.mjs'; import { tooFar } from '../zone.mjs';

const site = siteOf('next'), ok = { ok: true, out: '', err: '' }, no = { ok: false, out: '', err: 'It broke.' };
/** A Cloudflare that notes what it's asked to change. `fails`: the start of what goes wrong. `tags`: which release each service is. `asked`: what a question of a database comes to, or null if it can't be asked. */
const cloud = (fails = '', first = false, { tags = {}, asked = 0 }: { tags?: Record<string, string>; asked?: number | null } = {}) => {
  const did: string[] = [], notes: string[] = [], run: Run = async (_s, service, args) => {
    const line = `${service} ${args.join(' ')}`; if (args[0] === 'deployments') return first ? { ok: false, out: '', err: 'This Worker does not exist on your account. [code: 10007]' } : { ok: true, out: JSON.stringify({ versions: [{ version_id: `new-${service}`, percentage: 10 }, { version_id: `was-${service}`, percentage: 90 }] }), err: '' };
    if (args[0] === 'versions') { assert.equal(args[2], `was-${service}`); return tags[service] ? { ...ok, out: JSON.stringify({ id: args[2], annotations: { 'workers/tag': tags[service], 'workers/message': 'By hand' } }) } : { ...ok, out: '{ "id": "x" }' }; }
    if (args[1] === 'execute') { const sql = args.at(-1)!; if (sql.startsWith('SELECT')) return asked === null ? no : { ...ok, out: JSON.stringify([{ results: [{ n: asked }] }]) }; notes.push(sql); return fails === 'note' ? no : ok; }
    if (!args.includes('--dry-run')) did.push(`${service} ${args[0] === 'd1' ? 'migrate' : args[0] === 'rollback' ? `back ${args[1]}` : args[0]}`); return fails && line.startsWith(fails) ? no : ok;
  }; return { did, notes, run };
};
/** A site that says which release it is, or doesn't answer. */
const called = (release: string | null) => (async (u: string) => { assert.match(u, /\/v2\/openapi\.json$/); return release ? Response.json({ info: { version: release } }) : new Response('', { status: 502 }); }) as unknown as typeof fetch;
const go = async (c: ReturnType<typeof cloud>, o: Parameters<typeof release>[1] = {}) => { const lines: string[] = [], out = await release(site, { run: c.run, say: (l) => lines.push(l), ready: async () => [], check: async () => null, version: () => 'abc', fetch: called('2.1.1'), number: '2.1.2', floors: [], laid: async () => [], ...o }); return { out, said: lines.join('\n') }; };
const DATA = ['identity migrate', 'core migrate', 'mail migrate', 'chat migrate', 'live migrate', 'doors migrate'], SENT = SERVICES.map((s) => `${s} deploy`);

test('databases first, then every service in order, then a check of the build just made', async () => {
  const c = cloud(), checked: unknown[] = []; let kept: Kept | undefined; const r = await go(c, { check: async (_s, o) => { checked.push(o.version ?? null, o.release ?? null); return null; }, keep: (was) => { kept = was; } });
  assert.ok(r.out); assert.deepEqual(c.did, [...DATA, ...SENT]); assert.deepEqual(checked, [null, null, 'abc', '2.1.2']); assert.deepEqual(kept, { release: '2.1.1', services: Object.fromEntries(SERVICES.map((s) => [s, `was-${s}`])) });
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

test('won’t go back past the version that knows inflite.ai while it’s there', async () => {
  const live = siteOf('live'), was = Object.fromEntries(SERVICES.map((s) => [s, s === 'doors' ? null : 'v'])), at = (...steps: string[]) => async () => steps.flatMap((s) => routesOf('live', s)), none = async () => [{ pattern: 'www.inflite.ai/*', script: 'someone-elses' }];
  const no = await tooFar(live, was, at('home', 'weather')); assert.match(no!, /nobody at weather\.inflite\.ai and inflite\.ai/); assert.match(no!, /switch\.mjs live home --back --all/); assert.match((await tooFar(live, was, async () => routesOf('live', 'home').slice(0, 1)))!, /inflite\.ai/, 'nor while /v2 is there, where a page may still have something to send');
  assert.equal(await tooFar(live, was, none), null); assert.equal(await tooFar(live, { ...was, doors: 'v' }, at('home')), null, 'one that knows them'); assert.match((await tooFar(live, { release: '2.5.9', services: was }, at('home', 'weather')))!, /nobody at weather\.inflite\.ai\. Give it back first:\n.*live weather --back --all$/, 'Weather by itself came later'); assert.equal(await tooFar(live, { release: '2.8.2', services: was }, at('home', 'weather')), null); assert.equal(await tooFar(live, { release: '2.8.1', services: was }, at('home', 'weather')), 'InFlite 2.8.1 answers at weather.inflite.ai, but can lose a place kept only on a device. Give it back first:\n  node tools/switch.mjs live weather --back --all'); assert.equal(await tooFar(live, { release: '2.8.1', services: was }, at('home')), null); assert.match((await tooFar(live, { release: '2.8.1', services: was }, async () => { throw new Error('Cloudflare couldn’t be reached.'); }, { fetch: (async () => { throw new Error('no'); }) as unknown as typeof fetch }))!, /^InFlite 2\.8\.1 answers at weather\.inflite\.ai, but can lose a place[^]*couldn’t be read, so it counts as being/); assert.match((await tooFar(live, was, async () => { throw new Error('Cloudflare couldn’t be reached.'); }))!, /counts as being/);
  // (a note with its release's number in it says so better)
  assert.equal(await tooFar(live, { release: '2.5.1', services: was }, at('home')), null); assert.ok(await tooFar(live, { release: '2.4.9', services: { ...was, doors: 'v' } }, at('home')));
});
test('with the routes unreadable, going back past Weather alone is let through only where its address answers as the older one’s, whole', async () => {
  const live = siteOf('live'), was = Object.fromEntries(SERVICES.map((s) => [s, 'v'])), blind = async () => { throw new Error('Cloudflare couldn’t be reached.'); }, kept = (release: string) => ({ release, services: was });
  const at = (page: unknown, v2: number | null, h = 'weather.inflite.ai') => async (u: string) => { const { host, pathname } = new URL(u); assert.equal(host, h); if (pathname === '/version') { if (page instanceof Error) throw page; return Response.json(page as object); } assert.equal(pathname, '/v2/health'); if (v2 === null) throw new Error('no answer'); return v2 === 200 ? Response.json({ version: '2.8.2' }) : new Response('Not found', { status: v2 }); };
  const go = async (release: string, get: unknown) => { const said: string[] = []; return { no: await tooFar(live, kept(release), blind, { fetch: get as typeof fetch, say: (m: string) => said.push(m) }), said: said.join(' ') }; }, older = { app: 'weather', build: '3.2.1' };
  const ok = await go('2.7.1', at(older, 404)); assert.equal(ok.no, null); assert.match(ok.said, /couldn’t be read.*weather\.inflite\.ai answers as the older InFlite’s/);
  for (const [why, get] of [['given', at({ app: '2.8.2', build: '2.8.2' }, 200)], ['its pages have gone back, and /v2 there hasn’t', at(older, 200)], ['/v2 didn’t answer', at(older, null)], ['/v2 is broken', at(older, 503)], ['nothing answered', at(new Error('no answer'), 404)], ['something else is there', at({}, 404)]] as const) { const r = await go('2.7.1', get); assert.match(r.no ?? '', /counts as being/, why); assert.equal(r.said, '', why); }
  assert.match((await go('2.4.9', at(older, 404))).no!, /counts as being/, 'from before inflite.ai was known, which this says nothing of'); assert.equal((await go('2.8.2', blind)).no, null, 'one that knows them all asks nothing');
});
test('says when routes changed under it', async () => {
  const home = routesOf('live', 'home'); let n = 0; const seen = (...each: (typeof home | null)[]) => { n = 0; return async () => each[n++]!; }; assert.match((await go(cloud(), { laid: seen(home, home.slice(0, 4)) })).said, /inflite\.ai\/\* went.*Look into it now/); assert.match((await go(cloud(), { laid: seen([], home.slice(0, 1)) })).said, /inflite\.ai\/v2\/\* came/);
  assert.doesNotMatch((await go(cloud(), { laid: seen(home, [...home].reverse()) })).said, /changed while/); const theirs = [{ pattern: 'weather.inflite.ai/*', script: 'inflite-apps', part: 'wide' as const }], ours = [{ ...theirs[0]!, script: 'inflite2-web' }];
  assert.doesNotMatch((await go(cloud(), { laid: seen(theirs, theirs) })).said, /changed while|couldn’t be read/, 'the older one’s own there changes nothing'); assert.match((await go(cloud(), { laid: seen(theirs, ours) })).said, /never does: weather\.inflite\.ai\/\* is inflite2-web’s now, and was inflite-apps’s\./); assert.match((await go(cloud(), { laid: seen(null, null) })).said, /couldn’t be read/); const bad = await go(cloud('mail deploy --message'), { laid: seen(home, []) }); assert.ok(!bad.out); assert.match(bad.said, /changed while this was done/, 'and when it didn’t go out');
});
test('what to go back with is said whole, as the file goes with the machine it’s made on', () => {
  const was = kept('2.4.2'), said = noteSaid('live', '/x/live-1.json', was), line = said.split('\n').at(-1)!; assert.match(said, /node tools\/release\.mjs live --back 2\.4\.2, or --back \/x\/live-1\.json/); assert.deepEqual(JSON.parse(line), was);
});
/** What Cloudflare has had out of a service, the first first: each as [the version, its release or null], and those that never went out. */
const had = (over: Record<string, [string, string | null][] | null> = {}, broken = ''): Run => async (_s, service, args) => {
  const all = service in over ? over[service]! : [[`a-${service}`, '2.9.0'], [`b-${service}`, '3.0.0']] as [string, string | null][]; if (!all) return { ok: false, out: '', err: 'This Worker does not exist on your account. [code: 10007]' }; if (`${service} ${args[0]}` === broken) return no; assert.deepEqual(args.slice(1), ['list', '--json']);
  // (given in no order that's promised)
  if (args[0] === 'deployments') return { ...ok, out: JSON.stringify(all.map(([v], i) => ({ created_on: new Date(1e12 + i * 6e4).toISOString(), versions: [{ version_id: v, percentage: 100 }] })).reverse()) };
  return { ...ok, out: JSON.stringify([...new Map(all)].map(([id, tag]) => ({ id, annotations: tag ? { 'workers/tag': tag } : {} }))) };
};
test('a release can be gone back to by its number alone, as a build’s command hasn’t room for all its versions', async () => {
  const every = (is: (s: string) => string) => Object.fromEntries(SERVICES.map((s) => [s, is(s)])); assert.deepEqual(await byNumber(site, '2.9.0', had()), { release: '2.9.0', services: every((s) => `a-${s}`) });
  // (a secret set since goes with it; one that went out, failed and was put back doesn't count; and what was sent again is the later one)
  const some = await byNumber(site, '2.9.0', had({ core: [['old', '2.8.6'], ['x', '2.9.0'], ['secret', null], ['n', '3.0.0'], ['m', null]], mail: [['good', '2.9.0'], ['bad', '2.9.0'], ['good', '2.9.0'], ['n', '3.0.0']], web: [['one', '2.9.0'], ['n', '3.0.0'], ['two', '2.9.0'], ['n2', '3.0.0']], doors: null })); assert.deepEqual([some.services.core, some.services.mail, some.services.web, some.services.doors], ['secret', 'good', 'two', null]);
  await assert.rejects(byNumber(site, '2.9.0', had({ chat: [['b', '3.0.0']], live: [['c', '2.8.6']] })), /releases of chat and live have no 2\.9\.0[^]*Nothing was changed/); await assert.rejects(byNumber(site, '1.0.0', had()), /have no 1\.0\.0/);
  for (const w of ['web deployments', 'web versions']) await assert.rejects(byNumber(site, '2.9.0', had({}, w)), /versions of web there have been couldn’t be read\. Nothing was changed/, w);
  assert.deepEqual(asked(['live', '--back', '2.9.0']), { name: 'live', what: 'back', anyway: false, file: '2.9.0' });
  const c = cloud(); assert.ok((await undo(c, await byNumber(site, '2.9.0', had()))).out); assert.deepEqual(c.did, [...SERVICES].reverse().map((s) => `${s} back a-${s}`));
});
test('when what’s laid can’t be read, it says before anything’s done that going back by hand may be refused', async () => {
  const said = (await go(cloud(), { laid: async () => null })).said, first = said.split('\n')[0]!; assert.match(first, /--back may refuse to go to anything from before 2\.8\.2/); assert.match(first, /Zone: Read/); assert.doesNotMatch((await go(cloud())).said, /--back may refuse/);
});
test('won’t go back by itself past what inflite.ai needs, unless the owner says so', async () => {
  const laid = async () => routesOf(site, 'home'), c = cloud(), r = await undo(c, kept('2.2.4'), { laid }); assert.ok(!r.out); assert.deepEqual(c.did, []); assert.match(r.said, /nobody at .*inflite\.ai[^]*Nothing was changed/); const d = cloud(), e = await undo(d, kept('2.2.4'), { laid, anyway: true }); assert.ok(e.out); assert.deepEqual(d.did, BACK); assert.match(e.said, /as you asked\. That release is from before/);
});
/* ---- how far back ---- */
const ONCE: Floor = { version: '2.2.4', why: 'Older versions would lose buys and sales.', once: '2.3.1' }, WHEN: Floor = { version: '2.1.1', why: 'Someone’s notes live here.', when: { db: 'core', sql: 'SELECT count(*) AS n FROM homes' } }, both = [WHEN, ONCE];
const kept = (release: string | null): Kept => ({ release, services: Object.fromEntries(SERVICES.map((s) => [s, `was-${s}`])) }), BACK = [...SERVICES].reverse().map((s) => `${s} back was-${s}`);
const undo = async (c: ReturnType<typeof cloud>, file: Parameters<typeof goBack>[1], o: Parameters<typeof goBack>[2] = {}) => { const lines: string[] = [], out = await goBack(site, file, { run: c.run, say: (l) => lines.push(l), check: async () => null, fetch: called('2.3.1'), floors: both, number: '2.3.1', laid: async () => [], ...o }); return { out, said: lines.join('\n') }; };

test('it won’t go back past a floor, says why, and changes nothing', async () => {
  const c = cloud('', false, { asked: 3 }), r = await undo(c, kept('2.1.0')); assert.ok(!r.out); assert.deepEqual([c.did, c.notes], [[], []]); assert.match(r.said, /can’t go back to 2\.1\.0\. The oldest it can go back to is 2\.2\.4:\n  - Older versions would lose buys and sales\.\n  - Someone’s notes live here\.\nNothing was changed/, 'every reason, and the highest counts');
  const d = cloud('', false, { asked: 3 }), e = await undo(d, kept('2.2.4')); assert.ok(e.out, e.said); assert.deepEqual(d.did, BACK, 'to the floor itself it may');
});
test('the owner may all the same, and is told what goes wrong', async () => { const c = cloud(), r = await undo(c, kept('2.2.1'), { anyway: true }); assert.ok(r.out); assert.deepEqual(c.did, BACK); assert.match(r.said, /as you asked.*\n  - Older versions would lose buys and sales/); });
test('a floor lifts when nobody’s things are here any more', async () => { for (const [asked, may] of [[1, false], [0, true]] as const) { const c = cloud('', false, { asked }), r = await undo(c, kept('2.0'), { floors: [WHEN] }); assert.equal(r.out, may); assert.equal(c.did.length, may ? SERVICES.length : 0); } });
test('a question that can’t be asked counts as a floor', async () => {
  const c = cloud('', false, { asked: null }), r = await undo(c, kept('2.0.0'), { floors: [WHEN] }); assert.ok(!r.out); assert.deepEqual(c.did, []); assert.match(r.said, /This couldn’t be checked, so it counts: Someone’s notes/);
  const d = cloud(), e = await undo(d, kept('2.2.1'), { floors: [ONCE], fetch: called(null) }); assert.ok(!e.out, 'nobody can say which release is there'); assert.match(e.said, /couldn’t be checked/);
  const f = await below(site, '2.0.0', { run: cloud().run, floors: [{ ...WHEN, when: { db: 'nothere', sql: 'SELECT 1' } }] }); assert.deepEqual(f.map((x) => x.unasked), [true]);
});
test('a file from before 2.1 counts as 2.0', async () => {
  const c = cloud(), r = await undo(c, kept(null).services, { floors: [{ ...ONCE, version: '2.1.1', once: '2.1.2' }] }); assert.ok(!r.out); assert.match(r.said, /can’t go back to 2\.0\.0/); assert.deepEqual(c.did, []);
  const d = cloud(); assert.ok((await undo(d, kept(null).services, { floors: [] })).out); assert.deepEqual(d.did, BACK); assert.ok(!(await undo(cloud(), {})).out, 'nor is a file with nothing in it taken for one');
});
test('a site that doesn’t answer, or stopped halfway, is known by what each part was sent as', async () => {
  const half = cloud('', false, { tags: { routes: '2.3.1', identity: '2.3.1', core: '2.2.9' } }), was = kept(null).services; assert.deepEqual(await numbers(site, was, { run: half.run, fetch: called('2.2.9') }), { seen: ['2.2.9', '2.3.1'], unsure: false });
  const r = await undo(half, kept('2.2.1'), { fetch: called('2.2.9'), floors: [ONCE] }); assert.ok(!r.out, 'the front door is still the older one, and what’s behind it isn’t'); assert.deepEqual(half.did, []);
  const quiet = cloud('', false, { tags: { core: '2.2.9' } }), e = await undo(quiet, kept('2.2.1'), { fetch: called(null), floors: [ONCE] }); assert.ok(e.out, 'and going back from a site that’s down needn’t be guessed at');
  let file: Kept | undefined; await go(half, { fetch: called('2.2.9'), number: '2.3.1', keep: (k) => { file = k; } }); assert.equal(file!.release, '2.2.9', 'the oldest there is what’s gone back to');
});
test('a release that fails below the floor isn’t undone by itself', async () => {
  const c = cloud('mail deploy --message', false, { asked: 2 }), r = await go(c, { fetch: called('2'), number: '2.1.2', floors: [WHEN] }); assert.ok(!r.out); assert.ok(!c.did.some((d) => d.includes('back'))); assert.match(r.said, /It wasn’t put back to 2\.0\.0: the oldest it can go back to is 2\.1\.1\./); assert.match(r.said, /So routes, identity, core and mail stay as sent, and the rest as they were\./);
  assert.ok(r.said.indexOf('it won’t go back to 2.0.0 by itself') < r.said.indexOf('Build routes'), 'and that’s said before anything’s done'); assert.match(c.notes[0]!, /'release', 0, '2\.1\.2', 'mail couldn’t be sent\. It wasn’t put back/);
  const d = cloud('web deploy --message'), e = await go(d, { fetch: called('2.2.1'), number: '2.3.1', floors: [ONCE] }); assert.ok(!d.did.some((x) => x.includes('back')), 'what’s being sent counts, though the site never said it'); assert.match(e.said, /buys and sales/);
  let moved = false; const f = cloud('web deploy --message'), late: Run = (s, service, args) => args.at(-1)!.startsWith('SELECT') ? Promise.resolve({ ...ok, out: JSON.stringify([{ results: [{ n: moved ? 1 : 0 }] }]) }) : (moved ||= args[0] === 'deploy' && !args.includes('--dry-run'), f.run(s, service, args)); assert.ok(!(await go({ ...f, run: late }, { fetch: called('2'), number: '2.1.1', floors: [WHEN] })).out); assert.ok(!f.did.some((x) => x.includes('back')), 'someone moved while it ran');
});
test('an older release isn’t sent where it couldn’t be gone back to', async () => {
  const c = cloud(), r = await go(c, { fetch: called('2.3.1'), number: '2.2.1', floors: both }); assert.ok(!r.out); assert.deepEqual(c.did, []); assert.match(r.said, /2\.2\.1 can’t be sent here\. The oldest that can is 2\.3\.1:\n  - 2\.3\.1 is there.*\n  - Older versions would lose/, 'and to this copy, nothing older than what’s there is known to be safe');
  const d = cloud(), e = await go(d, { fetch: called('2.3.1'), number: '2.2.1', floors: both, anyway: true }); assert.ok(e.out); assert.match(e.said, /all the same, as you asked/);
});
test('a part that can’t be asked which release it is isn’t taken for the one the site says', async () => {
  for (const which of ['deployments', 'versions']) { const c = cloud(), shy: Run = async (s, service, args, o) => args[0] === which && service === 'core' ? no : c.run(s, service, args, o), r = await undo({ ...c, run: shy }, kept('2.2.1'), { fetch: called('2.2.9'), floors: [ONCE] }); assert.ok(!r.out, which); assert.deepEqual(c.did, []); assert.match(r.said, /This couldn’t be checked, so it counts: Older versions/); }
});
test('a copy older than the site can’t know how far back it may go, so it neither goes back nor is sent', async () => {
  const c = cloud(), r = await undo(c, kept('2.1.1'), { floors: [], number: '2.2.1' }); assert.ok(!r.out); assert.deepEqual(c.did, []); assert.match(r.said, /2\.3\.1 is there, and this copy of InFlite is only 2\.2\.1/);
  const d = cloud(), e = await go(d, { fetch: called('2.3.1'), number: '2.2.1' }); assert.ok(!e.out); assert.deepEqual(d.did, []); assert.match(e.said, /2\.2\.1 can’t be sent here/);
  const f = cloud(), g = await undo(f, kept('2.1.1'), { floors: [], number: '2.2.1', anyway: true }); assert.ok(g.out); assert.deepEqual(f.did, BACK);
});
test('having gone back is looked at, not taken as read', async () => {
  const seen: unknown[] = [], check = async (_s: unknown, o: { release?: string | null }) => { seen.push(o.release ?? null); return null; }; await undo(cloud(), kept('2.2.4'), { check }); await undo(cloud(), kept(null).services, { check, floors: [] }); assert.deepEqual(seen, ['2.2.4', null], 'one from before 2.1 didn’t note its number');
});
test('numbers are put in order as numbers', () => { assert.deepEqual(['2.10.1', '2.2.9', '2.2.10', '2.0.0'].sort(order), ['2.0.0', '2.2.9', '2.2.10', '2.10.1']); assert.deepEqual(['2', '2.1', '2.1.3', '', null, 'v2', '2.1.3-next'].map(exact), ['2.0.0', '2.1.0', '2.1.3', null, null, null, null]); });
test('the floors are asked of the real tables, and a site from before them has none', async () => {
  const at = (upto: string) => { const db = new DatabaseSync(':memory:'); for (const f of migrations('core').filter((f) => f < upto)) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/core/migrations', f), 'utf8')); const run: Run = async (_s, service, args) => { assert.equal(service, 'core'); try { return { ...ok, out: JSON.stringify([{ results: db.prepare(args.at(-1)!).all() }]) }; } catch (e) { return { ok: false, out: JSON.stringify({ error: { text: String(e) } }), err: '' }; } }; return { db, run }; };
  const first = at('0002'), now = at('9'), homes = FLOORS.filter((f) => f.when?.db === 'core' && f.version === '2.1.1'), ask = (x: typeof now) => below(site, '2.0.0', { run: x.run, floors: homes, seen: ['2.1.1'] }).then((f) => f.map((s) => s.unasked)); assert.equal(homes.length, 1);
  assert.deepEqual(await ask(first), []); assert.deepEqual(await ask(now), []); now.db.exec("INSERT INTO homes (account, part, at) VALUES ('maya', 'gen1-notes', 1)"); assert.deepEqual(await ask(now), [false]); now.db.exec('UPDATE homes SET back = 2'); assert.deepEqual(await ask(now), []);
});
test('while an earlier key is put aside nothing older than 2.5.1 can be there, and once the last one’s over it can', async () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false }), keys = FLOORS.filter((f) => f.version === '2.5.1'), run: Run = async (_s, service, args) => { assert.equal(service, 'identity'); return { ...ok, out: JSON.stringify([{ results: db.prepare(args.at(-1)!).all() }]) }; }; assert.equal(keys.length, 1); for (const f of migrations('identity')) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/identity/migrations', f), 'utf8'));
  const under = async (to: string) => (await below(site, to, { run, floors: keys, seen: ['2.5.1'] })).map((f) => f.version); assert.deepEqual(await under('2.4.9'), []); db.exec("INSERT INTO old_keys (account, epoch, body, until) VALUES ('maya', 1, '{}', 9)"); assert.deepEqual(await under('2.4.9'), ['2.5.1']); assert.deepEqual(await under('2.5.1'), []); db.exec('DELETE FROM old_keys'); assert.deepEqual(await under('2.4.9'), []);
  // (and what somebody locked to it before counts for as long as it's there: an older version would take it for a way back in)
  db.exec("INSERT INTO wraps (id, account, kind, whose, alg, box, epoch, created, shut) VALUES ('w', 'tom', 'trusted', 'maya', 'x', 'b', 1, 1, 1)"); assert.deepEqual(await under('2.4.9'), ['2.5.1']); db.exec('UPDATE wraps SET shut = NULL'); assert.deepEqual(await under('2.4.9'), []);
});
test('while a device is told only of the weather nothing older than 2.8.1 can be there, and once none is it can', async () => {
  const wx = FLOORS.filter((f) => f.version === '2.8.1'), of = (upto: string) => { const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false }); for (const f of migrations('live').filter((f) => f < upto)) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/live/migrations', f), 'utf8')); const run: Run = async (_s, service, args) => { assert.equal(service, 'live'); try { return { ...ok, out: JSON.stringify([{ results: db.prepare(args.at(-1)!).all() }]) }; } catch (e) { return { ok: false, out: '', err: (e as Error).message }; } }; return { db, under: async (to: string) => (await below(site, to, { run, floors: wx, seen: ['2.8.1'] })).map((f) => [f.version, f.unasked]) }; };
  assert.equal(wx.length, 1); assert.deepEqual(await of('0005').under('2.7.1'), [], 'from before a device could be'); const { db, under } = of('9'), need = (db.prepare("SELECT name, type FROM pragma_table_info('devices') WHERE \"notnull\" AND dflt_value IS NULL AND name <> 'hash'").all() as { name: string; type: string }[]), put = (hash: string, only: string | null) => db.prepare(`INSERT INTO devices (hash, only${need.map((c) => `, ${c.name}`).join('')}) VALUES (?, ?${', ?'.repeat(need.length)})`).run(hash, only, ...need.map((c) => c.type === 'INTEGER' ? 1 : 'x'));
  put('a', null); assert.deepEqual(await under('2.7.1'), []); put('b', 'weather'); assert.deepEqual(await under('2.7.1'), [['2.8.1', false]]); assert.deepEqual(await under('2.8.1'), []); db.exec("DELETE FROM devices WHERE hash = 'b'"); assert.deepEqual(await under('2.7.1'), []);
});
test('nothing older than 2.2.1 can be there once Money has what came with 2.3', async () => {
  const db = new DatabaseSync(':memory:'), money = FLOORS.filter((f) => f.version === '2.2.1' && f.when?.db === 'core'), run: Run = async (_s, _service, args) => ({ ...ok, out: JSON.stringify([{ results: db.prepare(args.at(-1)!).all() }]) }), ask = async (to = '2.1.9') => (await below(site, to, { run, floors: money, seen: ['2.3.1'] })).length; assert.equal(money.length, 1);
  for (const f of migrations('core')) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/core/migrations', f), 'utf8')); const cols = (db.prepare("SELECT name, type FROM pragma_table_info('items') WHERE \"notnull\" AND dflt_value IS NULL").all() as { name: string; type: string }[]).filter((c) => !['id', 'type', 'data'].includes(c.name));
  const put = (id: string, data: object) => db.prepare(`INSERT OR REPLACE INTO items (id, type, data${cols.map((c) => `, ${c.name}`).join('')}) VALUES (?, 'money', ?${', ?'.repeat(cols.length)})`).run(id, JSON.stringify(data), ...cols.map((c) => c.type === 'INTEGER' ? 1 : 'x')), base = { amount: 100, currency: 'GBP' };
  put('a', { ...base, kind: 'bill', split: ['x'] }); put('b', { ...base, kind: 'holding', units: 2, symbol: 'AAA', cost: 1 }); assert.equal(await ask(), 0, 'what was there before');
  for (const more of [{ kind: 'watch' }, { kind: 'isa' }, { kind: 'holding', trades: [] }, { kind: 'account', interest: { rate: 4 } }, { kind: 'bill', shares: [] }]) { put('c', { ...base, ...more }); assert.equal(await ask(), 1, JSON.stringify(more)); assert.equal(await ask('2.2.1'), 0, 'it knows them, and loses none'); put('c', { ...base, kind: 'bill' }); assert.equal(await ask(), 0); }
});
test('nothing older than 2.3.1 can be there while someone’s investments live here', async () => {
  const db = new DatabaseSync(':memory:'), run: Run = async (_s, _service, args) => ({ ...ok, out: JSON.stringify([{ results: db.prepare(args.at(-1)!).all() }]) }), floors = FLOORS.filter((f) => f.version === '2.3.1' && f.when?.db === 'core'), ask = async () => (await below(site, '2.2.9', { run, floors, seen: ['2.3.1'] })).length; assert.equal(floors.length, 1);
  for (const f of migrations('core')) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/core/migrations', f), 'utf8')); assert.equal(await ask(), 0); db.exec("INSERT INTO homes (account, part, at) VALUES ('maya', 'gen1-markets', 1)"); assert.equal(await ask(), 1); db.exec('UPDATE homes SET back = 2'); assert.equal(await ask(), 0);
});
test('nothing older than 2.3.1 can be there while the first InFlite’s mail lives here, or its domain is still answered for', async () => {
  const mail = FLOORS.filter((f) => f.when?.db === 'mail'), of = (upto: string) => { const db = new DatabaseSync(':memory:'); for (const f of migrations('mail').filter((f) => f < upto)) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/mail/migrations', f), 'utf8')); const asked: string[] = [], run: Run = async (_s, service, args) => { assert.equal(service, 'mail'); asked.push(args[2]!); try { return { ...ok, out: JSON.stringify([{ results: db.prepare(args.at(-1)!).all() }]) }; } catch (e) { return { ok: false, out: '', err: String(e) }; } }; return { db, asked, may: async (to = '2.2.9') => !(await below(site, to, { run, floors: mail, seen: ['2.3.1'] })).length }; };
  assert.deepEqual(mail.map((f) => f.version), ['2.3.1']); assert.equal(await of('0002').may(), true, 'the table isn’t there'); const x = of('9'), at = async (state: string) => { x.db.prepare("INSERT INTO crossings (account, area, state, started) VALUES ('ada', 'mail', ?, 1) ON CONFLICT DO UPDATE SET state = excluded.state").run(state); return x.may(); };
  assert.equal(await x.may(), true, 'nobody has begun'); assert.ok(x.asked.every((n) => /mail/.test(n) && !/old|email/.test(n)), x.asked.join()); x.db.exec("INSERT INTO domains (domain, account, at) VALUES ('ada.example', 'ada', 1)"); for (const [state, may] of [['copying', true], ['copied', true], ['switching', false], ['on', false], ['going back', false], ['back', false]] as const) assert.equal(await at(state), may, state);
  assert.equal(await x.may('2.3.1'), true); x.db.exec('DELETE FROM domains'); assert.equal(await at('back'), true, 'called off before the switch');
});
test('while chats live here nothing older than 2.2.1 can be there, sent or put back by itself; and it can once everyone’s gone back', async () => {
  const db = new DatabaseSync(':memory:'), chats = FLOORS.filter((f) => f.when?.db === 'chat'), real = (c: ReturnType<typeof cloud>): Run => async (s, service, args, o) => args[1] === 'execute' && args.at(-1)!.startsWith('SELECT') ? (assert.equal(service, 'chat'), { ...ok, out: JSON.stringify([{ results: db.prepare(args.at(-1)!).all() }]) }) : c.run(s, service, args, o);
  for (const f of migrations('chat')) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/chat/migrations', f), 'utf8')); assert.deepEqual(chats.map((f) => f.version), ['2.2.1']);
  for (const [home, may] of [['gen1', true], ['here', false], ['gen1', true]] as const) {
    db.prepare("UPDATE facts SET v = ?1 WHERE k = 'home'").run(home); const by = cloud(), to = { floors: chats, fetch: called('2.2.2'), number: '2.2.2' }, r = await undo({ ...by, run: real(by) }, kept('2.1.4'), to); assert.equal(r.out, may, home); assert.equal(by.did.length > 0, may);
    if (!may) assert.match(r.said, /Chats live here, and an older version would send people to the old Chat\. Go back to it first, in Settings\./); const same = cloud(); assert.ok((await undo({ ...same, run: real(same) }, kept('2.2.1'), to)).out, '2.2.1 itself knows better');
    const half = cloud('web deploy --message'), e = await go({ ...half, run: real(half) }, { fetch: called('2.1.4'), number: '2.2.2', floors: chats }); assert.ok(!e.out); assert.equal(half.did.some((d) => d.includes('back')), may, `a failed release, with home ${home}`);
  }
});
test('once someone’s training lives here nothing older than 2.4.1 can be, until they’ve all gone back; or while it’s part of the way; and what else has moved is no reason', async () => {
  const db = new DatabaseSync(':memory:'), rides = FLOORS.filter((f) => f.version === '2.4.1' && f.why.startsWith('Someone’s training')), real = (c: ReturnType<typeof cloud>): Run => async (s, service, args, o) => args[1] === 'execute' && args.at(-1)!.startsWith('SELECT') ? (assert.equal(service, 'core'), { ...ok, out: JSON.stringify([{ results: db.prepare(args.at(-1)!).all() }]) }) : c.run(s, service, args, o); assert.equal(rides.length, 2);
  for (const f of migrations('core')) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/core/migrations', f), 'utf8')); const to = { floors: rides, fetch: called('2.4.2'), number: '2.4.2' };
  for (const [sql, may] of [["INSERT INTO homes (account, part, at) VALUES ('maya', 'gen1-notes', 1), ('maya', 'gen1-astra', 1)", true], ["INSERT INTO homes (account, part, at) VALUES ('maya', 'gen1-fitness', 1), ('tom', 'gen1-fitness', 1)", false], ["UPDATE homes SET back = 2 WHERE account = 'maya'", false], ['UPDATE homes SET back = 2', true],
    ["INSERT INTO crossings (account, area, state, started) VALUES ('ada', 'fitness', 'copying', 1), ('ada', 'files', 'copying', 1)", true], [`UPDATE crossings SET kept = '{"step":"others"}' WHERE area = 'files'`, true], [`UPDATE crossings SET kept = '{"step":"others"}'`, false], [`UPDATE crossings SET state = 'on', kept = '{"step":"days"}'`, false], ["UPDATE crossings SET state = 'back'", true]] as const) {
    db.exec(sql); const by = cloud(), r = await undo({ ...by, run: real(by) }, kept('2.3.1'), to); assert.equal(r.out, may, sql); assert.equal(by.did.length > 0, may); if (!may) assert.match(r.said, sql.includes('crossings') ? /Someone’s training is part of the way here/ : /Someone’s training lives here now/); const same = cloud(); assert.ok((await undo({ ...same, run: real(same) }, kept('2.4.1'), to)).out, '2.4.1 itself knows better');
  }
});
test('from the release that makes Astra’s rooms nothing older can be there, by hand or by itself, and nobody’s moving lifts it', async () => {
  const rooms = [roomsFloor('2.9.2')], to = { floors: rooms, fetch: called('2.9.2'), number: '2.9.2' }, why = /Astra’s rooms, .* can’t be taken away again: Cloudflare won’t put back a version of live from before it had them/;
  const c = cloud('', false, { asked: 0 }), r = await undo(c, kept('2.9.1'), to); assert.ok(!r.out); assert.deepEqual([c.did, c.notes], [[], []]); assert.match(r.said, /can’t go back to 2\.9\.1\. The oldest it can go back to is 2\.9\.2:/); assert.match(r.said, why);
  const d = cloud(); assert.ok((await undo(d, kept('2.9.2'), { ...to, fetch: called('2.9.3'), number: '2.9.3' })).out, 'and what comes after may go back to it'); assert.deepEqual(d.did, BACK); assert.deepEqual(await below(site, '2.9.1', { floors: rooms, seen: ['2.9.1'], run: cloud().run }), [], 'nor is it in anyone’s way before it’s sent');
  // (the release itself, stopped before live, at it and after it: it stays as sent, and that was said before it began)
  for (const [at, sent] of [['core', 3], ['live', 6], ['web', 7], ['doors', 8]] as const) { const half = cloud(`${at} deploy --message`), e = await go(half, { ...to, fetch: called('2.9.1') }); assert.ok(!e.out); assert.deepEqual(half.did, [...DATA, ...SENT.slice(0, sent)], at); const said = e.said.indexOf('it won’t go back to 2.9.1 by itself'); assert.ok(said >= 0 && said < e.said.indexOf('Build routes'), e.said); assert.match(e.said, /It wasn’t put back to 2\.9\.1/); }
  const old = cloud(), o = await go(old, { ...to, number: '2.9.1' }); assert.ok(!o.out); assert.deepEqual(old.did, []); assert.match(o.said, why);
  // (whoever goes back all the same is told that live won’t, and it doesn’t)
  const all = cloud('live rollback'), a = await undo(all, kept('2.9.1'), { ...to, anyway: true }); assert.ok(!a.out); assert.match(a.said, /Couldn’t put back live\./); assert.ok(a.said.search(why) < a.said.indexOf('Putting web back'));
});
test('a new kind of object has a release that’s never gone back past, on both sites, and none is ever given up', () => {
  // (each `tag` with the release that brought it. A new one gets its line here, and its own in FLOORS, `once`. The rooms' own is null until it's released, and nothing's sent till then: ready.test.ts)
  interface Kinds { migrations?: { tag: string; new_sqlite_classes?: string[] }[]; durable_objects?: { bindings: { class_name: string }[] } } const kinds = (name: string) => siteOf(name).services as unknown as Record<string, Kinds>;
  const since: Record<string, string | null> = { v1: FIRST, v2: ROOMS }, live = kinds('live');
  for (const name of ['live', 'next']) for (const [s, c] of Object.entries(kinds(name))) {
    // (an environment has the file's own, unless it says others)
    const made = c.migrations ?? live[s]!.migrations ?? [], classes = made.flatMap((m) => m.new_sqlite_classes ?? []); for (const m of made) assert.deepEqual(Object.keys(m).sort(), ['new_sqlite_classes', 'tag'], `${name} ${s}: to delete or rename one loses what’s in it, or who can find it`);
    for (const b of c.durable_objects?.bindings ?? []) assert.ok(classes.includes(b.class_name), `${name} ${s}: ${b.class_name} is never made`); assert.deepEqual(made.map((m) => m.tag), s === 'live' ? Object.keys(since) : [], `${name} ${s}`);
  }
  for (const v of Object.values(since)) if (v && v !== FIRST) { assert.ok(FLOORS.some((f) => f.once === v && f.version === v), `${v} needs its line in tools/floor.mjs`); assert.ok(order(NUMBER, v) >= 0, `this release has it, so it’s ${v} or later: sent as anything older, nobody would know it can’t go back`); }
  // (2.5's code is under the rooms and goes out before them, up to 2.5.2, as 2.4.2 does: none of those has them, so none can be where they began)
  if (ROOMS) assert.ok(order(ROOMS, '2.5.2') > 0, `${ROOMS} is out without the rooms, or will be`); else assert.ok(unset(NUMBER));
});
test('2.1.1 can be gone back from freely until someone moves, and what comes after it only to there', async () => {
  const none = cloud().run; assert.deepEqual(await below(site, '2.0.0', { seen: ['2.1.1'], run: none }), []); assert.deepEqual((await below(site, '2.0.0', { seen: ['2.1.2'], run: none })).map((f) => f.version), ['2.1.1']); assert.deepEqual(await below(site, '2.1.1', { seen: ['2.1.2'], run: cloud('', false, { asked: 9 }).run, floors: FLOORS.filter((f) => f.version.startsWith('2.1.')) }), []);
});
test('while anyone’s Astra is here, moved or begun here, an older version can’t be put back, and 2.4.1 can', async () => {
  const db = new DatabaseSync(':memory:'), floors = FLOORS.filter((f) => f.version === '2.4.1' && f.why.startsWith('Someone’s Astra')), run: Run = async (_s, service, args) => { assert.equal(service, 'core'); return { ...ok, out: JSON.stringify([{ results: db.prepare(args.at(-1)!).all() }]) }; }, ask = async (to = '2.3.9') => (await below(site, to, { run, floors, seen: ['2.5.2'] })).length; assert.equal(floors.length, 1); for (const f of migrations('core')) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/core/migrations', f), 'utf8'));
  for (const [sql, n] of [["INSERT INTO crossings (account, area, state, started) VALUES ('maya', 'files', 'on', 1), ('tom', 'astra', 'copying', 1)", 0], ["INSERT INTO crossings (account, area, state, kept, started) VALUES ('ada', 'astra', 'on', '{\"none\":true}', 1)", 1], ["UPDATE crossings SET state = 'on' WHERE account = 'tom'", 1], ["UPDATE crossings SET state = 'back' WHERE area = 'astra'", 0]] as const) { db.exec(sql); assert.equal(await ask(), n, sql); assert.equal(await ask('2.4.1'), 0); }
});
test('every floor says what it rests on, and why in whole sentences', () => { for (const f of FLOORS) { assert.equal(exact(f.version), f.version); assert.equal(Number(!!f.once) + Number(!!f.when), 1, f.why); if (f.once) assert.ok(exact(f.once) === f.once && order(f.once, f.version) >= 0, f.why); else { assert.ok(SERVICES.includes(f.when!.db)); assert.match(f.when!.sql, /^SELECT count\(\*\) AS n [^;]+$/); } assert.match(f.why, /^[A-Z].*\.$/); } });

/* ---- what's noted ---- */
test('what came of it is noted for the owner’s page, in a table that has room for it', async () => {
  const c = cloud(); await go(c); assert.equal(c.notes.length, 1); const d = cloud('mail deploy --message'); await go(d); const e = cloud(); await undo(e, kept('2.2.4'), { check: async () => 'It’s an owner\'s "test".' });
  const db = new DatabaseSync(':memory:'); for (const f of migrations('live')) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/live/migrations', f), 'utf8')); for (const sql of [...c.notes, ...d.notes, ...e.notes]) db.exec(sql);
  const rows = db.prepare('SELECT at, by, ok, version, say FROM checks ORDER BY id').all() as { at: number; by: string; ok: number; version: string; say: string | null }[]; assert.ok(rows.every((r) => Math.abs(r.at - Date.now()) < 60_000 && r.by === 'release'));
  assert.deepEqual(rows.map((r) => [r.ok, r.version, r.say]), [[1, '2.1.2', null], [0, '2.1.2', 'mail couldn’t be sent. What was running before is running again.'], [0, '2.2.4', 'Went back from 2.3.1. It’s an owner\'s "test".']]);
});
test('a note that can’t be left changes nothing else', async () => { const r = await go(cloud('note')); assert.ok(r.out); assert.match(r.said, /couldn’t be noted/); });
test('each version carries its release’s number, and the site says the same one', () => {
  for (const [, , args] of steps(site).send) assert.equal(args[args.indexOf('--tag') + 1], NUMBER); assert.match(noted(site, true, NUMBER)[2].at(-1)!, new RegExp(`'${NUMBER.replaceAll('.', '\\.')}'`));
});
test('the site says which release it is', () => assert.equal((openapi('https://2.example') as { info: { version: string } }).info.version, NUMBER, 'RELEASE in services/web/src/openapi.ts is package.json’s version, and changes with it: then npm run docs'));

/* ---- whether it answers ---- */
/** A site with everything in place. Each address answers only as `wrong` ought to ask it, so that asking another way isn't taken for working. `over`: what's different. */
const web = (over: Record<string, Response | Response[]> = {}, at = site.origin) => {
  const has = (o: RequestInit | undefined, k: string) => new Headers(o?.headers).get(k) ?? '', usual: Record<string, (o?: RequestInit) => Response> = {
    '/': () => new Response('<script type="module" src="/assets/app.js"></script>', { headers: { 'content-security-policy': "default-src 'none'; script-src 'self'" } }), '/sw.js': () => new Response('const VERSION = "abc123", FILES = [];'),
    '/manifest.webmanifest': () => Response.json({ icons: [{ src: '/icon-192.png' }] }), '/icon-192.png': () => new Response('…', { headers: { 'content-type': 'image/png' } }), '/v2/openapi.json': () => Response.json({ info: { version: '2.1.1' } }),
    '/v2/signin/start': (o) => new Response('{}', { status: o?.method === 'POST' && has(o, 'origin') === at ? 200 : 403 }), '/v2/in/watch': (o) => new Response('{}', { status: o?.method === 'POST' && /^Bearer ifk_[\w-]{20,100}$/.test(has(o, 'authorization')) ? 401 : 200 }), '/v2/weather/places': () => Response.json({ places: [] }),
  };
  return (async (u: string, o?: RequestInit) => { assert.ok(u.startsWith(at + '/'), u); const p = new URL(u).pathname, x = over[p]; return (Array.isArray(x) ? x.shift() : x)?.clone() ?? usual[p]!(o); }) as unknown as typeof fetch;
};
const status = (n: number, code?: string) => Response.json({ error: { code } }, { status: n }), look = (over: Parameters<typeof web>[0], o: Parameters<typeof wrong>[1] = {}) => wrong(site, { fetch: web(over), ...o });

test('the site answers when it sends the app, this build, and lets people begin to sign in', async () => {
  assert.equal(await look({}, { version: 'abc123', release: '2.1.1' }), null); assert.match((await look({}, { version: 'def456' }))!, /older build/); assert.match((await look({ '/': status(502) }))!, /doesn’t send the app/); assert.match((await look({ '/v2/signin/start': status(500) }))!, /Nobody can sign in/);
  assert.match((await wrong(site, { fetch: (async () => { throw new Error('offline'); }) as unknown as typeof fetch }))!, /doesn’t send the app/);
});
test('it’s this release by its own word, and nobody asks which when only looking', async () => {
  assert.match((await look({}, { release: '2.1.2' }))!, /says it’s 2\.1\.1, and not 2\.1\.2/); assert.match((await look({ '/v2/openapi.json': status(503) }, { release: '2.1.2' }))!, /says it’s no release at all/); assert.equal(await look({ '/v2/openapi.json': status(503) }), null);
});
test('a page with no word on what it may run isn’t the app, and one that can’t be put on a Home Screen isn’t whole', async () => {
  assert.match((await look({ '/': new Response('<script type="module" src="/assets/app.js"></script>') }))!, /without saying what it may load/); assert.match((await look({ '/manifest.webmanifest': status(404) }))!, /Home Screen.*404/); assert.match((await look({ '/manifest.webmanifest': new Response('<html>') }))!, /Home Screen/);
  assert.match((await look({ '/icon-192.png': status(404) }))!, /icon: it answered 404/); assert.match((await look({ '/icon-192.png': new Response('<html>', { headers: { 'content-type': 'text/html' } }) }))!, /icon/);
});
test('a site whose live service is down isn’t out, nor one whose core is', async () => {
  assert.match((await look({ '/v2/in/watch': status(503, 'busy') }))!, /^Reminders, notifications .*live answered 503/); assert.match((await look({ '/v2/weather/places': status(503, 'busy') }))!, /core answered 503/); assert.match((await look({ '/v2/weather/places': status(500, 'broken') }))!, /core answered 500/);
  assert.equal(await look({ '/v2/weather/places': status(502, 'source_down') }), null, 'whoever it asks about places may be down, and that isn’t InFlite');
});
test('a site with one part broken is still one to go back to', async () => {
  const live = { '/v2/in/watch': status(503) }; assert.match((await look(live))!, /live/); assert.equal(await look(live, { least: true }), null); assert.match((await look({ '/v2/signin/start': status(500) }, { least: true }))!, /Nobody can sign in/);
  const asked: (boolean | undefined)[] = [], c = cloud('doors deploy --message'), r = await go(c, { check: async (_s, o) => { asked.push(o.least); return null; } }); assert.deepEqual(asked, [true]); assert.ok(!r.out); assert.deepEqual(c.did.slice(DATA.length + SERVICES.length), BACK);
});
test('a site that stops halfway through an answer is one that doesn’t answer, and is put back', async () => {
  const cut = (type = 'text/html') => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('<script')); }, pull(c) { c.error(new Error('cut off')); } }), { headers: { 'content-type': type } }); // (each is read once, so it's not cloned)
  for (const p of ['/', '/sw.js', '/manifest.webmanifest']) { const usual = web(), get = (async (u: string, o?: RequestInit) => new URL(u).pathname === p ? cut() : usual(u, o)) as unknown as typeof fetch; assert.match((await wrong(site, { fetch: get }))!, /doesn’t send|Home Screen/, p); }
});
/** The live site once it calls itself inflite.ai, with that address given back: the first InFlite answers there as it does. */
const moved = { ...siteOf('live'), origin: 'https://inflite.ai', services: { ...siteOf('live').services, web: { ...siteOf('live').services.web!, routes: [{ pattern: '2.inflite.ai', custom_domain: true }] } } }, given = (back: boolean, at = moved.origin) => { const hosts: string[] = [], get = (async (u: string, o?: RequestInit) => { const { host, pathname } = new URL(u); hosts.push(`${host}${pathname}`); if (`https://${host}` === at && back) return pathname === '/version' ? Response.json({ build: 'f00d', min: null }) : pathname === '/sw.js' ? new Response('self.x = 1;') : new Response('<script type="module" src="/app.js"></script>'); return pathname === '/version' ? Response.json({ app: '2.5.1', build: '2.5.1', min: null }) : web({}, `https://${host}`)(u, o); }) as unknown as typeof fetch; return { hosts, get }; };
test('while inflite.ai is the older InFlite’s again, a release is looked at where it can be', async () => {
  const back = given(true), here = given(false); assert.equal(await wrong(moved, { fetch: back.get }), null); assert.ok(back.hosts.includes('2.inflite.ai/v2/signin/start')); assert.equal(await wrong(moved, { fetch: here.get }), null); assert.ok(here.hosts.every((h) => h.startsWith('inflite.ai/')), 'and only then');
  const c = cloud(), lines: string[] = [], o = { run: c.run, say: (l: string) => { lines.push(l); }, fetch: given(true).get, floors: [], laid: async () => [], check: async (s: typeof site) => s.origin === 'https://2.inflite.ai' ? null : `${s.origin} doesn’t send its service worker.` }; assert.ok(await release(moved, { ...o, ready: async () => [], version: () => 'abc', number: '2.5.2' }), lines.join('\n')); assert.match(lines.join('\n'), /inflite\.ai is the older InFlite’s just now, so this is checked at 2\.inflite\.ai\.[^]*release it with ORIGIN at https:\/\/2\.inflite\.ai/);
  lines.length = 0; assert.ok(await goBack(moved, { release: '2.5.1', services: Object.fromEntries(SERVICES.map((s) => [s, 'v'])) }, { ...o, number: '2.5.2' }), lines.join('\n')); assert.match(lines.at(-1)!, /^https:\/\/2\.inflite\.ai answers, and is 2\.5\.1 again/);
  // (an address that doesn't answer at all is this one's to put right)
  assert.match((await wrong(moved, { fetch: (async (u: string) => { if (u.startsWith('https://inflite.ai/')) throw new Error('reset'); return Response.json({}); }) as unknown as typeof fetch }))!, /^https:\/\/inflite\.ai doesn’t send the app/);
});
test('a check that fails once is tried again', async () => {
  assert.equal(await settled(site, { fetch: web({ '/': [status(502)] }) }, { every: 1 }), null); let n = 0; const never = (async () => { n++; return status(502); }) as unknown as typeof fetch; assert.match((await settled(site, { fetch: never }, { tries: 3, every: 1 }))!, /doesn’t send the app/); assert.equal(n, 3);
});
test('the watch from outside needs nothing installed, and is given nothing', () => {
  // (it runs every half hour with only these files there: what release.mjs reaches is Node's own, or beside it)
  const seen = new Set<string>(), visit = (f: string) => { if (seen.has(f)) return; seen.add(f); assert.ok(existsSync(f), f); for (const [, what] of readFileSync(f, 'utf8').matchAll(/(?:^|;\s*)import\s[^'"]*?from '([^']+)'/gm)) if (!what!.startsWith('node:')) { assert.match(what!, /^\.\/\w+\.mjs$/, `${f}: ${what}`); visit(resolve(dirname(f), what!)); } };
  visit(resolve(import.meta.dirname, '../release.mjs')); assert.ok(seen.size >= 5, [...seen].join('\n'));
  const file = readFileSync(resolve(import.meta.dirname, '../../../.github/workflows/gen2-watch.yml'), 'utf8'); assert.doesNotMatch(file, /secrets\.|environment:|: write/); assert.match(file, /^permissions:\n  contents: read$/m); assert.equal(file.match(/node tools\/release\.mjs live --check/g)!.length, 2);
});
test('every migration only adds, so the version that’s running keeps working', () => {
  for (const s of SERVICES) for (const f of migrations(s)) {
    // (a trigger takes nothing away when it's made: what it does later is its own table's business)
    const sql = readFileSync(resolve(import.meta.dirname, `../../services/${s}/migrations/${f}`), 'utf8').replace(/--[^\n]*/g, '').replace(/CREATE TRIGGER[\s\S]*?\bEND;/g, ''); assert.doesNotMatch(sql, /\bDROP\b|\bRENAME\s+(TO|COLUMN)\b|\bDELETE\s+FROM\b/i, `${s}/${f}`);
    for (const [, column] of sql.matchAll(/ADD COLUMN ([^;]+);/gi)) assert.ok(!/NOT NULL/i.test(column!) || /DEFAULT/i.test(column!), `${s}/${f}: a column that must be filled in needs a default`);
  }
});

/* ---- what's asked for ---- */
test('what’s asked for is told from the command line, and never guessed', () => {
  assert.deepEqual(asked(['next']), { name: 'next', what: 'say', anyway: false }); assert.deepEqual(asked(['live', '--go', '--note', 'abc, run 1']), { name: 'live', what: 'go', anyway: false, note: 'abc, run 1' }); assert.deepEqual(asked(['live', '--check']), { name: 'live', what: 'check', anyway: false });
  assert.deepEqual(asked(['live', '--back', 'a.json', '--anyway']), { name: 'live', what: 'back', anyway: true, file: 'a.json' }); for (const a of [['--back'], ['--back', '--anyway']]) assert.throws(() => asked(['live', ...a]), /Say which release, or which file/);
  assert.throws(() => asked(['live', '--back', 'a.json', '--go']), /Only one of/, 'or it would release instead of going back'); assert.throws(() => asked(['live', '--go', '--anway']), /--anway isn’t something/);
});
test('the road map’s got before anything’s built, and without it nothing goes out', async () => {
  const c = cloud(), order: string[] = [], run: typeof c.run = async (...a) => { order.push(a[2].join(' ').split(' --message')[0]!); return c.run(...a); }, lines: string[] = []; const o = { run, say: (l: string) => { lines.push(l); }, ready: async () => [], check: async () => null, version: () => 'abc', fetch: called('2.1.1'), number: '2.1.2', floors: [], laid: async () => [] };
  assert.ok(await release(site, { ...o, roads: async () => { order.push('roads'); return ''; } })); assert.ok(order.indexOf('roads') >= 0 && order.indexOf('roads') < order.indexOf('deploy --dry-run')); order.length = 0; assert.equal(await release(site, { ...o, roads: async () => { throw new Error('Couldn’t get the road map: it broke'); } }), false); assert.ok(!order.some((x) => x.startsWith('deploy '))); assert.match(lines.join('\n'), /Couldn’t get the road map: it broke\nNothing was changed\./);
});
