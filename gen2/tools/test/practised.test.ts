import { test } from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join, resolve } from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { before } from '../across.mjs'; import { SERVICES, siteOf, type Run, type Site } from '../cloud.mjs'; import { asked, seen } from '../practice.mjs'; import { forget, held, here, noteOf, sentAs, type From } from '../practised.mjs'; import { migrations } from '../ready.mjs'; import { steps } from '../release.mjs';

const live = siteOf('live'), next = siteOf('next'), DAY = 864e5, NOW = Date.UTC(2027, 0, 5, 12), A: From = { commit: 'a'.repeat(40), mark: '1'.repeat(16) }, LATER: From = { commit: 'b'.repeat(40), mark: A.mark }, OTHER: From = { commit: 'c'.repeat(40), mark: '2'.repeat(16) };
type Out = Record<string, { from: From | null; version?: string; by?: string }[] | null>; const every = (from: From | null, version = '3.0.0'): Out => Object.fromEntries(SERVICES.map((s) => [s, [{ from, version }]]));
/** Both sites' identity databases, as they're made, and what's out on each. `cut`: a site whose databases can't be asked. */
function cloud(o: { next?: Out; live?: Out } = {}) {
  const made = () => { const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false }); for (const f of migrations('identity')) db.exec(readFileSync(resolve(import.meta.dirname, '../../services/identity/migrations', f), 'utf8')); return db; }, dbs: Record<string, DatabaseSync> = { 'inflite2-next-identity': made(), 'inflite2-identity': made() };
  const out: Record<string, Out> = { next: o.next ?? every(A), live: o.live ?? every(A) }, cut = new Set<string>(), sql: string[] = [], yes = (x: unknown) => ({ ok: true, out: JSON.stringify(x), err: '' }), no = { ok: false, out: '', err: 'timed out' };
  const run: Run = async (site, service, args) => {
    if (args[0] === 'deployments') { const v = out[site.name]![service]; return v ? yes([{ created_on: '2026-01-01T00:00:00Z', versions: [{ version_id: 'older', percentage: 100 }] }, { created_on: '2027-01-01T00:00:00Z', versions: v.map((_, i) => ({ version_id: String(i), percentage: 100 / v.length })) }]) : no; }
    if (args[0] === 'versions') { const v = out[site.name]![service]![Number(args[2])]!; return yes({ id: args[2], annotations: { ...(v.version ? { 'workers/tag': v.version } : {}), ...(v.from ? { 'workers/message': noteOf('By hand', v.from) } : {}), ...(v.by ? { 'workers/triggered_by': v.by } : {}) } }); }
    const db = args[2]!, q = args.at(-1)!; sql.push(`${db}: ${q}`); if (cut.has(db) || !dbs[db]) return no; return yes([{ results: /^SELECT/.test(q) ? dbs[db].prepare(q).all() : (dbs[db].exec(q), []) }]);
  };
  const rows = (site: Site) => dbs[site.services.identity!.d1_databases![0]!.database_name]!.prepare('SELECT k, v, at FROM settings ORDER BY k').all() as { k: string; v: string; at: number }[];
  return { run, dbs, out, cut, sql, rows, moved: () => { dbs['inflite2-next-identity']!.exec(`INSERT INTO settings VALUES ('moved_at', '${NOW}', ${NOW})`); } };
}
const wait = async () => {}, folder = () => mkdtempSync(join(tmpdir(), 'practised-'));
/** Practised on staging: given, held, and said to be done. */
const practised = async (c: ReturnType<typeof cloud>, state: string, at = NOW, from = A) => { assert.ok(await held(next, { version: '3.0.0', ...from }, at, { run: c.run, wait })); c.moved(); assert.ok(await seen({ run: c.run, state, now: at + 3 * 36e5, look: async () => [], say: () => {}, wait })); };
const home = async (c: ReturnType<typeof cloud>, state: string, now = NOW + DAY) => { const all = await before(live, 'home', { run: c.run, fetch: (async () => new Response('', { status: 500 })) as unknown as typeof fetch, now, state, status: null }), one = all.filter((f) => /practi[sc]/i.test(f.what)); assert.equal(one.length, 1, one.map((f) => f.what).join('\n')); return one[0]!; };
const within = async (f: (state: string) => Promise<void>) => { const at = folder(); try { await f(at); } finally { rmSync(at, { recursive: true }); } };

/* ---- what a release was sent from ---- */
test('a release says which commit it was sent from and what its services were made of, which stays the same until one of them changes', () => {
  const at = folder(), git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=Maya', '-c', 'user.email=maya@day.example', '-c', 'commit.gpgsign=false', ...a], { cwd: at, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(), put = (f: string, t: string) => { mkdirSync(dirname(join(at, f)), { recursive: true }); writeFileSync(join(at, f), t); }, commit = () => { git('add', '-A'); git('commit', '-qm', 'x'); return here(join(at, 'gen2')); };
  try {
    put('gen2/services/core/src/index.ts', 'one'); put('gen2/package.json', '{}'); assert.equal(here(join(at, 'gen2')), null, 'it isn’t a repository'); git('init', '-q'); put('.gitignore', 'public\n'); const one = commit()!; assert.equal(one.commit, git('rev-parse', 'HEAD')); assert.match(one.mark, /^[0-9a-f]{16}$/);
    put('gen2/docs/a.md', 'said'); put('gen2/tools/switch.mjs', 'x'); put('gen2/services/core/test/a.test.ts', 'x'); put('other/x', 'x'); const two = commit()!; assert.notEqual(two.commit, one.commit); assert.equal(two.mark, one.mark, 'what’s said of it, a tool that isn’t in it, and its tests');
    let last = one.mark; for (const f of ['gen2/services/core/src/index.ts', 'gen2/services/live/migrations/0099_x.sql', 'gen2/services/live/wrangler.jsonc', 'gen2/app/src/main.tsx', 'gen2/packages/ui/src/a.css', 'gen2/package-lock.json', 'gen2/tools/build.mjs']) { put(f, 'two'); assert.equal(here(join(at, 'gen2')), null, `${f} isn’t committed`); const now = commit()!; assert.notEqual(now.mark, last, f); last = now.mark; }
    put('gen2/services/web/public/app.js', 'built'); assert.equal(here(join(at, 'gen2'))!.mark, last, 'what’s built is ignored');
  } finally { rmSync(at, { recursive: true }); }
  for (const [, , args] of steps(next, 'Why', '3.0.0', undefined, A).send) assert.equal(args[args.indexOf('--message') + 1], `From ${A.commit} (${A.mark}). Why`); for (const [, , args] of steps(next, 'Why', '3.0.0', undefined, null).send) assert.equal(args[args.indexOf('--message') + 1], 'Why');
});
test('what’s out is read from every service, and isn’t known when they don’t all say the same', async () => {
  const of = (o: Out) => sentAs(live, cloud({ live: { ...every(A), ...o } }).run); assert.deepEqual(await of({}), { version: '3.0.0', ...A }); assert.deepEqual(await of({ mail: [{ from: null, by: 'secret' }] }), { version: '3.0.0', ...A }, 'setting a secret changes none of it');
  for (const [why, o] of Object.entries<Out>({ 'one’s from another': { core: [{ from: OTHER, version: '3.0.0' }] }, 'one’s another release': { core: [{ from: A, version: '3.0.1' }] }, 'one doesn’t say': { core: [{ from: null, version: '3.0.0' }] }, 'one couldn’t be asked': { core: null }, 'two are out at once': { core: [{ from: A, version: '3.0.0' }, { from: OTHER, version: '3.0.0' }] } })) assert.equal(await of(o), null, why);
  assert.equal(await sentAs(live, cloud({ live: every(null) }).run), null); assert.equal(await sentAs(live, cloud({ live: Object.fromEntries(SERVICES.map((s) => [s, [{ from: null, by: 'secret' }]])) }).run), null, 'none of them says');
});

/* ---- what lets the live address be given ---- */
test('practised on staging, from whichever computer, it lets the live address be given', () => within(async (state) => {
  const c = cloud(); await practised(c, state); await within(async (elsewhere) => { const f = await home(c, elsewhere); assert.equal(f.kind, 'done'); assert.match(f.what, /This very release was practised on staging yesterday/); });
  const row = c.rows(next).find((r) => r.k === 'practised')!; assert.equal(row.at, NOW); assert.deepEqual(JSON.parse(row.v), { version: '3.0.0', ...A, held: NOW, done: NOW + 3 * 36e5 }); assert.deepEqual(c.rows(live), []); assert.ok(!c.sql.some((q) => q.startsWith('inflite2-identity') && !/: SELECT /.test(q)), 'nothing’s written on live');
  c.out.live = every(LATER); await within(async (e) => { const f = await home(c, e); assert.equal(f.kind, 'done'); assert.match(f.what, /aaaaaaa.*the same/); });
}));
test('it’s refused while that’s missing, unfinished, old, unreadable, or of another release', () => within(async (state) => {
  const no = async (c: ReturnType<typeof cloud>, why: RegExp, now?: number) => { const f = await home(c, state, now); assert.equal(f.kind, 'switch', f.what); assert.match(f.what, why); assert.doesNotMatch(`${f.what} ${f.how}`, /settings|INSERT|\{|"/, 'and it doesn’t say how it’s kept'); };
  await no(cloud(), /hasn’t been practised on staging/); const c = cloud(); await held(next, { version: '3.0.0', ...A }, NOW, { run: c.run, wait }); await no(c, /wasn’t finished/); await within((e) => practised(c, e)); await no(c, /last practised on staging 14 days ago/, NOW + 14 * DAY); assert.equal((await home(c, state, NOW + 14 * DAY - 1)).kind, 'done'); await no(c, /couldn’t be read/, NOW - DAY);
  c.cut.add('inflite2-next-identity'); await no(c, /couldn’t be read/); c.cut.clear(); c.out.live = every(OTHER); await no(c, /3\.0\.0 as it was at aaaaaaa.*3\.0\.0 as it was at ccccccc/); c.out.live = every(LATER, '3.0.1'); await no(c, /3\.0\.1/); c.out.live = every(null); await no(c, /What the release that’s out was sent from couldn’t be read/); c.out.live = every(A);
  for (const v of ['', '{', 'null', '[]', JSON.stringify({ held: NOW, done: NOW }), JSON.stringify({ version: '3.0.0', ...A, done: NOW }), JSON.stringify({ version: '3.0.0', commit: 1, mark: [], held: NOW, done: NOW })]) { c.dbs['inflite2-next-identity']!.prepare("UPDATE settings SET v = ? WHERE k = 'practised'").run(v); await no(c, /couldn’t be read/); }
}));
test('this computer’s own note speaks only while staging’s database can’t, and by the same rule', () => within(async (state) => {
  const c = cloud(); await practised(c, state); c.cut.add('inflite2-next-identity'); assert.equal((await home(c, state)).kind, 'done'); c.out.live = every(OTHER); assert.equal((await home(c, state)).kind, 'switch'); c.out.live = every(A); assert.equal((await home(c, state, NOW + 14 * DAY)).kind, 'switch');
  c.cut.clear(); assert.ok(await forget(next, { run: c.run, wait })); assert.ok(existsSync(join(state, 'practice.json'))); assert.equal((await home(c, state)).kind, 'switch', 'it was given back since, from another'); c.cut.add('inflite2-next-identity'); writeFileSync(join(state, 'practice.json'), JSON.stringify({ home: NOW })); assert.equal((await home(c, state)).kind, 'switch', 'one that names no release');
}));
test('nothing can write it for the live site', async () => {
  const c = cloud(), odd = structuredClone(next); odd.services.identity!.d1_databases![0]!.database_name = 'inflite2-identity'; for (const s of [live, odd]) { await assert.rejects(held(s, { version: '3.0.0', ...A }, NOW, { run: c.run, wait }), /only ever staging’s/); await assert.rejects(forget(s, { run: c.run, wait }), /only ever staging’s/); } assert.deepEqual(c.sql, []);
  for (const l of ['home done --env live', 'home done --go --env next', 'home done --force --env next']) assert.throws(() => asked(l.split(' '), []));
});

/* ---- finishing it ---- */
test('it’s only done once it was given and held, lately, by what’s still out, and is all as it should be now', () => within(async (state) => {
  const c = cloud(), lines: string[] = [], look = { wrong: [] as string[] }, done = async (now = NOW + 36e5) => { lines.length = 0; return seen({ run: c.run, state, now, say: (l) => lines.push(l), look: async () => look.wrong, wait }); }, no = async (why: RegExp, now?: number) => { assert.equal(await done(now), false); assert.match(lines.join('\n'), why); assert.match(lines.join('\n'), /isn’t practised yet/); assert.ok(!existsSync(join(state, 'practice.json'))); assert.ok(!c.rows(next).some((r) => /done/.test(r.v))); };
  await no(/hasn’t been given on staging and held/); await held(next, { version: '3.0.0', ...A }, NOW, { run: c.run, wait }); await no(/isn’t this InFlite’s/); c.moved(); await no(/more than a fortnight ago/, NOW + 14 * DAY); c.out.next = every(OTHER); await no(/Another release has gone out/); c.out.next = every(null); await no(/couldn’t be read/); c.out.next = every(LATER);
  look.wrong = ['1.2-next.inflite.ai/version doesn’t say it’s 3.0.0.']; await no(/doesn’t say it’s 3\.0\.0/); look.wrong = []; c.cut.add('inflite2-next-identity'); await no(/couldn’t be read/); c.cut.clear(); assert.ok(await done()); assert.match(lines.join('\n'), /Written down on staging.*until 19 January/); assert.deepEqual(JSON.parse(readFileSync(join(state, 'practice.json'), 'utf8')), { version: '3.0.0', ...A, held: NOW, done: NOW + 36e5 });
}));
