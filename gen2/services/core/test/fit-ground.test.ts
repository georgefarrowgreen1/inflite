// What 2.4 stands on in core, before any of it is built: it answers where someone's training lives and nothing else until
// it's here; what services say of a ride goes by one door from then on; and all of it goes when it should.
import test from 'node:test'; import assert from 'node:assert/strict'; import { FitSettings, routes, type Actor, type Reply, type RouteName } from '@inflite/contract'; import { background, notYet } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { FITNESS, OLDER, fitnessHome, onceHere } from '../src/fitness/home.ts'; import { FRESH } from '../src/fitness/settings.ts'; import { handlers } from '../src/handlers.ts'; import { bringRoute, checkRoute, laterRoute, readRoute } from '../src/carry/route.ts'; import type { Row } from '../src/store.ts'; import { busy } from '../src/views/busy.ts'; import { tidy } from '../src/leave.ts';
import { ada as someone, add, envWith, tom } from './scene.ts';

const NOW = Date.now(), ada: Actor = { ...someone, gen1: { id: 'g1', cookie: 'c' } }, sys: Actor = { ...ada, via: 'system' }, live = background(ada, 'connector'), ago = (h: number) => new Date(NOW - h * 36e5).toISOString();
const code = (r: Reply) => r.ok ? 'ok' : `${r.error.code}: ${r.error.message}`;
function stage(o: Parameters<typeof envWith>[0] = {}) {
  const gone: string[] = [], env = envWith({ FILES: { delete: async (k: string | string[]) => { gone.push(...[k].flat()); }, list: async ({ prefix }: { prefix: string }) => ({ objects: [{ key: `${prefix}road/3`, uploaded: new Date(NOW) }], truncated: false }) } as unknown as R2Bucket, ...o }), core = tester('core', handlers, env), db = env.DB;
  const run = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v).run(), rows = async <T = Record<string, unknown>>(sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<T>()).results;
  return { env, core, db, gone, run, rows, here: (back: number | null = null, who = 'acc_ada') => run('INSERT INTO homes (account, part, at, back) VALUES (?1, ?2, 1, ?3) ON CONFLICT (account, part) DO UPDATE SET back = ?3', who, FITNESS, back), crossing: (area: string, state: string) => run("INSERT INTO crossings (account, area, state, started, switched, looked) VALUES ('acc_ada', ?1, ?2, 1, 86400000, 99) ON CONFLICT (account, area) DO UPDATE SET state = ?2, looked = 99", area, state),
    rode: (title = 'Ditchling loop') => add(env, ada, { type: 'activity', title, starts: ago(5), ends: ago(4), data: { sport: 'ride', planned: false } }) };
}
const theirs = (Object.entries(routes) as [RouteName, { service: string; access: string; path: string }][]).filter(([, r]) => r.service === 'core' && /^\/v2\/(fitness|astra|spaces\/\{id\}\/(outings|board))/.test(r.path)).map(([n]) => n);

/* ---- where it lives ---- */
test('Fitness says where it lives: the older InFlite, on its way, here, and there again', async () => {
  const s = stage(), home = async () => (await s.core.ok(ada, 'fitness.get')).home; assert.equal(await home(), 'older'); await s.crossing('fitness', 'copying'); assert.equal(await home(), 'moving'); await s.crossing('fitness', 'checked'); assert.equal(await home(), 'moving');
  await s.here(); await s.crossing('fitness', 'on'); assert.equal(await home(), 'here'); assert.equal(await fitnessHome(s.db, 'acc_tom'), 'older', 'hers says nothing of his'); await s.here(5); await s.crossing('fitness', 'back'); assert.equal(await home(), 'older');
});
test('Astra says so too, and since when', async () => {
  const s = stage(), home = async () => { const h = await s.core.ok(ada, 'astra.home'); return [h.home, h.since]; }; assert.deepEqual(await home(), ['older', null]); await s.crossing('astra', 'checked'); assert.deepEqual(await home(), ['moving', null]); await s.crossing('astra', 'on'); assert.deepEqual(await home(), ['here', '1970-01-02T00:00:00.000Z']); await s.crossing('astra', 'back'); assert.deepEqual(await home(), ['older', null]);
});
test('what someone who has said nothing starts with is a whole answer, and plans nothing', () => { assert.ok(FitSettings.safeParse(FRESH).success); assert.equal(FRESH.plan.is, 'none'); assert.equal(FRESH.strava, false); assert.equal(FRESH.remind, null); });
test('nothing of theirs is answered, or changed, until it’s here: each says why', async () => {
  const s = stage(), said: string[] = [], one = onceHere({ 'fitness.get': (async () => { said.push('asked'); return 'yes'; }) as never }, notYet)['fitness.get'] as unknown as (c: unknown) => Promise<unknown>, c = { env: s.env, actor: ada };
  await assert.rejects(one(c), (e: Error) => e.message === OLDER); assert.deepEqual(said, []); await s.here(); assert.equal(await one(c), 'yes'); await s.here(5); await assert.rejects(one(c)); assert.equal(onceHere({ 'fitness.get': notYet } as never, notYet)['fitness.get' as never], notYet, 'one nobody has built says that instead');
});
test('every route of Fitness and Astra is there to be built, and three lean on nothing', () => {
  assert.ok(theirs.length > 60, String(theirs.length)); for (const n of theirs) assert.equal(typeof handlers[n as never], 'function', n);
  assert.deepEqual(theirs.filter((n) => routes[n as 'fitness.get'].access === 'member' && !('scope' in routes[n]) && (routes[n] as { tool?: string }).tool), [], 'no tool that only a session could call');
});
test('the week and moving a session go on as they were, wherever Fitness lives', async () => {
  const s = stage(), day = ago(5).slice(0, 10), i = await s.rode(), w = await s.core.ok(ada, 'fitness.week', { query: { from: day } }); assert.deepEqual(w.days[0]!.done.map((x) => x.id), [i.id]); assert.deepEqual(w.days[0]!.sessions, []); await s.here(); assert.equal((await s.core.ok(ada, 'fitness.week', { query: { from: day } })).days[0]!.done.length, 1);
});

/* ---- arriving ---- */
const from = (connector: string, items: object[], gone: string[] = []) => ({ body: { connector, items: items as Record<string, unknown>[], gone } });
const said = { type: 'activity', ref: '7', title: 'Morning Ride', starts: ago(3), ends: ago(2), updated: 'a', data: { sport: 'ride', planned: false }, detail: { np: 201, trusted: true } }, slept = { type: 'event', ref: 'n', title: 'Slept 7 h 12 min', allDay: ago(3).slice(0, 10), data: {} };
test('what a service says of a ride is kept as it always was, until Fitness is here', async () => {
  const s = stage(); for (const c of ['strava', 'garmin', 'gen1-fitness']) assert.equal((await s.core.ok(live, 'item.apply', from(c, [said]))).added, 1, c); assert.equal((await s.rows('SELECT id FROM items')).length, 3); assert.deepEqual((await s.rows<{ data: string }>('SELECT data FROM items')).map((r) => 'detail' in JSON.parse(r.data)), [false, false, false]);
});
test('from then on a ride goes in by Fitness’s own door, and by no other', async () => {
  const s = stage(); await s.here(); for (const [i, c] of ['strava', 'garmin', 'wahoo', 'apple-health'].entries()) assert.deepEqual(await s.core.ok(live, 'item.apply', from(c, [said])), { added: i ? 0 : 1, changed: i ? 1 : 0, removed: 0, held: 0, late: [] }, `${c}: one ride, however many say so`);
  assert.deepEqual((await s.rows('SELECT source, ref FROM items')).map((r) => ({ ...r })), [{ source: 'inflite', ref: null }], 'and it’s InFlite’s own, whoever said it'); assert.equal((await s.rows('SELECT ref FROM fit_sources')).length, 4); for (const [c, n] of [['strava', 0], ['garmin', 0], ['wahoo', 0], ['apple-health', 1]] as const) assert.equal((await s.core.ok(live, 'item.apply', from(c, [], ['7']))).removed, n, `${c}: it goes when nobody says it any more`); await s.run('DELETE FROM items');
  assert.equal((await s.core.ok(live, 'item.apply', from('apple-health', [slept]))).added, 1, 'what isn’t a ride is stored as ever'); assert.equal((await s.core.ok(live, 'item.apply', from('google', [slept]))).added, 1);
});
test('the older Fitness writes nothing more once it’s here: it’s only a reason to look there now', async () => {
  const s = stage(); await s.core.ok(live, 'item.apply', from('gen1-fitness', [said])); await s.here(); await s.crossing('fitness', 'on'); const looked = async () => (await s.rows<{ looked: number }>('SELECT looked FROM crossings'))[0]!.looked;
  assert.deepEqual(await s.core.ok(live, 'item.apply', from('gen1-fitness', [])), { added: 0, changed: 0, removed: 0, held: 0, late: [] }); assert.equal(await looked(), 99, 'an empty read is no reason'); const r = await s.core.ok(live, 'item.apply', from('gen1-fitness', [{ ...said, ref: '8' }], ['7'])); assert.deepEqual([r.added, r.changed, r.removed], [0, 0, 0]); assert.equal(await looked(), 0); assert.deepEqual((await s.rows('SELECT ref, deleted FROM items')).map((x) => ({ ...x })), [{ ref: '7', deleted: null }]);
  await s.here(5); assert.equal((await s.core.ok(live, 'item.apply', from('gen1-fitness', [{ ...said, ref: '8' }]))).added, 1, 'and when they go back it writes again');
});
test('one that was joined to another isn’t put back by an old Undo, and any other still is', async () => {
  const s = stage(), one = await s.rode(), two = await s.rode('Lewes Cycling'), r = await s.core.ok(ada, 'items.remove', { params: { id: two.id }, query: { version: 1 } }), undo = () => s.core.call(ada, 'journal.undo', { params: { id: r.journal } });
  await s.run("INSERT INTO carried (account, area, ref, item, kind, state, at) VALUES ('acc_ada', 'fitness', ?1, ?2, 'twin', 'here', 1)", two.id, one.id); assert.equal(code(await undo()), 'cannot: It’s the same ride as Ditchling loop.'); assert.equal((await s.rows('SELECT id FROM items WHERE deleted IS NULL')).length, 1);
  await s.run('DELETE FROM carried'); assert.equal(code(await undo()), 'ok'); assert.equal((await s.rows('SELECT id FROM items WHERE deleted IS NULL')).length, 2);
});

/* ---- the usual ride ---- */
test('adding a usual ride isn’t offered until it could do anything, and the older one’s is left on till then', async () => {
  const asked: string[] = [], s = stage({ GEN1: { fetch: async (u: Request | string, init?: RequestInit) => { asked.push(`${init?.method} ${String(init?.body)}`); void u; return Response.json({}); } } as never }), rule = async () => (await s.core.ok(ada, 'rules.list')).rules.find((r) => r.id === 'usual-ride')?.mode, set = (mode: 'do' | 'quiet') => s.core.call(ada, 'rules.set', { params: { id: 'usual-ride' }, body: { mode } });
  assert.equal(await rule(), undefined); assert.equal(code(await set('do')), `cannot: ${OLDER}`); assert.deepEqual(asked, [], 'or both would be off');
  await s.here(); assert.equal(await rule(), 'quiet', 'here, but nobody has turned the older one’s off yet: two would go in'); assert.equal(code(await set('do')), 'ok'); assert.equal(await rule(), 'do'); assert.deepEqual(asked, ['PUT {"rule":"addRide","level":"quiet"}']); assert.deepEqual(await s.core.ok(sys, 'rules.run'), { did: 0, suggested: 0 }); assert.equal(code(await set('quiet')), 'ok'); assert.equal(await rule(), 'quiet'); await s.here(5); assert.equal(await rule(), undefined);
  await s.here(null, 'acc_tom'); assert.equal((await s.core.ok(tom, 'rules.list')).rules.find((r) => r.id === 'usual-ride')?.mode, 'do', 'there’s no older one to turn off');
});
test('what’s in the way of a ride: events with every repeat, other sessions, and never itself or a whole day', () => {
  const T = Date.parse('2026-12-22T00:00:00Z'), H = 36e5, row = (o: Partial<Row>) => ({ id: 'itm_a', type: 'event', starts: T + 9 * H, ends: T + 10 * H, all_day: null, data: '{}', links: '[]', ...o }) as Row, all = [row({}), row({ id: 'itm_r', starts: T - 24 * H * 7 + 12 * H, ends: T - 24 * H * 7 + 13 * H, repeats: 1, data: '{"repeat":{"every":"week","interval":1}}' }), row({ id: 'itm_p', type: 'activity', starts: T + 17 * H, ends: null, data: '{"sport":"ride","planned":true,"minutes":90}' }), row({ id: 'itm_d', type: 'activity', data: '{"sport":"ride","planned":false}' }), row({ id: 'itm_w', starts: null, ends: null, all_day: '2026-12-22' })];
  const when = (except: string | null) => busy({ rows: all, zone: 'Europe/London' }, except, T, T + 24 * H).map(([a, b]) => [(a - T) / H, (b - T) / H]).sort((a, b) => a[0]! - b[0]!); assert.deepEqual(when(null), [[9, 10], [12, 13], [17, 18.5]]); assert.deepEqual(when('itm_p'), [[9, 10], [12, 13]]);
});

/* ---- going ---- */
const ROWS: Record<string, string> = { fit_people: "(account, data, version, updated) VALUES (?1, '{\"run\":true}', 1, 1)", fit_numbers: "(account, what, day, value, how, at) VALUES (?1, 'ftp', '2026-01-01', 250, 'you', 1)", fit_activities: "(item, account, start, day, sport, how, sums, wrote, file, streams, updated) VALUES (?2, ?1, 1, '2026-12-01', 'ride', 'power', '{\"np\":200}', '{\"title\":\"Morning Ride\"}', 'fit/f-' || ?1, 'fit/s-' || ?1, 1)", fit_sources: "(account, source, ref, item, said, mark, file, key, at) VALUES (?1, 'strava', '7', ?2, '{\"title\":\"Morning Ride\"}', 'm', 'had', 'fit/k-' || ?1, 1)", fit_bests: "(item, kind, at, value, account, sport, day) VALUES (?2, 'power', 300, 280, ?1, 'ride', '2026-12-01')",
  fit_nights: "(account, day, source, minutes, at) VALUES (?1, '2026-12-01', 'garmin', 432, 1)", fit_checks: "(account, day, sleep, at) VALUES (?1, '2026-12-01', 2, 1)", fit_sessions: "(id, account, day, sport, workout, by, state, activity, made, updated) VALUES ('ses_' || ?1, ?1, '2026-12-01', 'ride', '{\"name\":\"Tempo\"}', 'plan', 'done', ?2, 1, 1)", fit_workouts: "(id, account, name, sport, workout, made, updated) VALUES ('wko_' || ?1, ?1, 'Mine', 'ride', '{}', 1, 1)", fit_goals: "(id, account, kind, value, made) VALUES ('gol_' || ?1, ?1, 'ftp', 280, 1)", fit_races: "(id, account, name, kind, day, revision, updated) VALUES ('rac_' || ?1, ?1, 'Etape', 'sportive', '2027-07-01', 1, 1)", fit_breaks: "(id, account, kind, day, revision, updated) VALUES ('brk_' || ?1, ?1, 'away', '2026-12-10', 1, 1)", fit_gear: "(id, account, kind, name, updated) VALUES ('ger_' || ?1, ?1, 'bike', 'Blue', 1)",
  fit_shares: "(item, space, account, shown, day, at) VALUES (?2, 'spc_club', ?1, '{\"name\":\"Loop\"}', '2026-12-01', 1)", fit_boards: "(space, account, at) VALUES ('spc_club', ?1, 1)", fit_sends: "(account, item, dest, state, due, at) VALUES (?1, ?2, 'strava', 'waiting', 1, 1)", astra_kept: "(account, what, version, body, at) VALUES (?1, 'garage', 1, '{\"bike\":1}', 1)", astra_roads: "(account, version, key, size, at) VALUES (?1, 3, 'astra/' || ?1 || '/road/3', 9, 1)", astra_times: "(account, course, seconds, trace, scope, made) VALUES (?1, 'coast', 900, '[[0,0],[9000,5000]]', 'me', 1)", astra_events: "(id, host, title, kind, course, starts, made) VALUES ('ast_' || substr(?1, 5), ?1, 'Sunday hill', 'hill', 'summit-1', 9, 1)" };
async function full() {
  const s = stage(); await s.run("INSERT INTO spaces (id, name, kind, created) VALUES ('spc_club', 'Club', 'group', 1)"); await s.run("INSERT INTO members (space, account, name, role, joined) VALUES ('spc_club', 'acc_tom', 'Tom', 'owner', 1), ('spc_club', 'acc_ada', 'Ada', 'edit', 2)");
  const mine = await s.rode(), his = await add(s.env, tom, { type: 'activity', title: 'His', starts: ago(5), data: { sport: 'ride', planned: false } }), pair = [['acc_ada', mine.id], ['acc_tom', his.id]] as const; for (const [t, v] of Object.entries(ROWS)) for (const [who, item] of pair) v.includes('?2') ? await s.run(`INSERT INTO ${t} ${v}`, who, item) : await s.run(`INSERT INTO ${t} ${v}`, who);
  for (const [who, item] of [['acc_ada', his.id], ['acc_tom', mine.id]] as const) { await s.run("INSERT INTO fit_kudos (item, space, account, at) VALUES (?1, 'spc_club', ?2, 1)", item, who); await s.run("INSERT INTO fit_words (id, item, space, account, text, at) VALUES ('wrd_' || ?2, ?1, 'spc_club', ?2, 'Nice', 1)", item, who); }
  for (const [who, host] of [['acc_ada', 'acc_tom'], ['acc_tom', 'acc_ada'], ['acc_tom', 'acc_tom']]) { await s.run("INSERT INTO astra_entries (event, account, name, team, joined) VALUES ('ast_' || substr(?2, 5), ?1, 'x', 1, 1)", who, host); await s.run("INSERT INTO astra_asked (event, account) VALUES ('ast_' || substr(?2, 5), ?1)", who, host); await s.run("INSERT OR IGNORE INTO astra_captains (series, team, account) VALUES ('ast_' || substr(?2, 5), ?3, ?1)", who, host, who === host ? 1 : 2); }
  return { ...s, mine, his };
}
const tables = async (s: Awaited<ReturnType<typeof full>>) => (await s.rows<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND (name LIKE 'fit\\_%' ESCAPE '\\' OR name LIKE 'astra\\_%' ESCAPE '\\')")).map((r) => r.name);
test('all of it goes when they do, bytes and all, and none of anyone else’s', async () => {
  const s = await full(); await s.core.ok(sys, 'core.remove'); const left: string[] = []; for (const t of await tables(s)) for (const r of await s.rows(`SELECT * FROM ${t}`)) if (JSON.stringify(r).includes('acc_ada') || JSON.stringify(r).includes(s.mine.id)) left.push(`${t} ${JSON.stringify(r)}`); assert.deepEqual(left, []);
  assert.deepEqual(s.gone.sort(), ['astra/acc_ada/road/3', 'fit/f-acc_ada', 'fit/k-acc_ada', 'fit/s-acc_ada']); for (const t of Object.keys(ROWS)) assert.equal((await s.rows(`SELECT 1 FROM ${t}`)).length, 1, `${t}: Tom’s stands`); assert.equal((await s.rows('SELECT 1 FROM astra_entries')).length, 1);
});
test('all of it can be had first, in a shape someone could read', async () => {
  const s = await full(), all = await s.core.ok(sys, 'core.export') as { fitness: Record<string, unknown[]> & { settings: unknown; activities: { sums: unknown; sources: { said: unknown }[] }[] }; astra: { kept: { body: unknown }[]; road: { size: number }; times: { trace: unknown }[]; hosted: unknown[]; entries: { title: string }[] } }, f = all.fitness; assert.deepEqual(f.settings, { run: true }); assert.deepEqual(f.activities[0]!.sums, { np: 200 }); assert.deepEqual(f.activities[0]!.sources[0]!.said, { title: 'Morning Ride' });
  for (const k of ['numbers', 'activities', 'nights', 'checks', 'sessions', 'workouts', 'goals', 'races', 'gear', 'shares', 'words']) assert.equal(f[k]!.length, 1, k); assert.deepEqual([all.astra.kept[0]!.body, all.astra.road.size, all.astra.hosted.length, all.astra.entries.map((e) => e.title)], [{ bike: 1 }, 9, 1, ['Sunday hill']]); assert.deepEqual(all.astra.times[0]!.trace, [[0, 0], [9000, 5000]]);
  const text = JSON.stringify(all); assert.equal(/.{60}acc_tom.{30}/.exec(text)?.[0], undefined); assert.ok( !/fit\/[fks]-/.test(text), 'nobody else in it, and no name of ours for where bytes are');
});
test('an activity thirty days in the Bin is let go of, but not where it came from: that’s what stops it coming back', async () => {
  const s = await full(); await s.run("INSERT INTO carried (account, area, ref, item, kind, state, at) VALUES ('acc_ada', 'fitness', 'itm_twin', ?1, 'twin', 'here', 1)", s.mine.id); await s.run('UPDATE items SET deleted = ?1 WHERE id = ?2', NOW - 31 * 864e5, s.mine.id); await tidy(s.env, 'acc_ada', NOW);
  assert.deepEqual(s.gone.sort(), ['fit/f-acc_ada', 'fit/k-acc_ada', 'fit/s-acc_ada']); for (const t of ['fit_activities', 'fit_bests', 'fit_shares', 'fit_sends', 'fit_kudos', 'fit_words']) assert.deepEqual((await s.rows<{ item: string }>(`SELECT item FROM ${t}`)).map((r) => r.item), [s.his.id], t);
  assert.deepEqual((await s.rows('SELECT source, ref, item, said, mark, file, key FROM fit_sources WHERE account = \'acc_ada\'')).map((r) => ({ ...r })), [{ source: 'strava', ref: '7', item: s.mine.id, said: '{}', mark: null, file: 'passed', key: null }]); assert.deepEqual(await s.rows('SELECT 1 FROM carried'), []); assert.deepEqual((await s.rows("SELECT state, activity FROM fit_sessions WHERE account = 'acc_ada'")).map((r) => ({ ...r })), [{ state: 'done', activity: null }]);
});
/** A store that lists as R2 does, some at a time. */
const shelf = (kept: Map<string, number>, most = 2) => ({ delete: async (k: string | string[]) => { for (const x of [k].flat()) kept.delete(x); }, list: async ({ prefix = '', cursor }: { prefix?: string; cursor?: string }) => {
  const all = [...kept].filter(([k]) => k.startsWith(prefix) && k > (cursor ?? '')).sort(([a], [b]) => a < b ? -1 : 1), some = all.slice(0, most), truncated = all.length > most; return { objects: some.map(([key, h]) => ({ key, uploaded: new Date(NOW - h * 36e5) })), truncated, ...truncated && { cursor: some.at(-1)![0] } };
} }) as unknown as R2Bucket;
test('bytes of a road nobody names are tidied, but not one that’s only just come', async () => {
  const road = (n: number, who = 'acc_ada') => `astra/${who}/road/${n}`, kept = new Map([[road(1), 60], [road(2), 60], [road(3), 60], [road(4), 60], [road(5), 1], [road(1, 'acc_tom'), 60]]), s = stage({ FILES: shelf(kept) });
  await s.run("INSERT INTO astra_roads (account, version, key, at) VALUES ('acc_ada', 2, ?1, 1)", road(2)); await tidy(s.env, 'acc_ada', NOW); assert.deepEqual([...kept.keys()], [road(2), road(5), road(1, 'acc_tom')]);
});
test('nor is one kept for ever because it came in and was never written down', async () => { const kept = new Map([['astra/acc_ada/road/1', 60]]), s = stage({ FILES: shelf(kept) }); await tidy(s.env, 'acc_ada', NOW); assert.deepEqual([...kept.keys()], []); });
test('when someone goes, so does every road of theirs in the store, named or not', async () => {
  const kept = new Map([1, 2, 3, 4, 5].map((n) => [`astra/acc_ada/road/${n}`, 1])); kept.set('astra/acc_adam/road/1', 1); const s = stage({ FILES: shelf(kept) }); await s.run("INSERT INTO astra_roads (account, version, key, at) VALUES ('acc_ada', 2, 'astra/acc_ada/road/2', 1)"); await s.core.ok(sys, 'core.remove'); assert.deepEqual([...kept.keys()], ['astra/acc_adam/road/1']);
});
test('what they threw away isn’t handed over as though it were still theirs', async () => {
  const s = await full(); await s.run('UPDATE fit_workouts SET gone = 1'); await s.run('UPDATE fit_races SET gone = 1'); await s.run('UPDATE items SET deleted = ?1 WHERE id = ?2', NOW, s.mine.id); const f = (await s.core.ok(sys, 'core.export') as { fitness: Record<string, unknown[]> }).fitness; assert.deepEqual(['workouts', 'races', 'activities', 'goals'].map((k) => f[k]!.length), [0, 0, 0, 1]);
});

/* ---- leaving a space, closing one, and disconnecting ---- */
type Full = Awaited<ReturnType<typeof full>>;
// (put there while something besides Strava knew of it: what only Strava knows can't be)
const into = async (s: Full, who: Actor, id: string) => { const v = (await s.rows<{ version: number }>('SELECT version FROM items WHERE id = ?1', id))[0]!.version, as = (a: string, b: string) => s.run('UPDATE fit_sources SET source = ?3 WHERE item = ?1 AND source = ?2', id, a, b); await as('strava', 'older'); await s.core.ok(who, 'items.change', { params: { id }, body: { version: v, space: 'spc_club' } }); await as('older', 'strava'); }, bin = async (s: Full, who: Actor, id: string) => s.core.ok(who, 'items.remove', { params: { id }, query: { version: (await s.rows<{ version: number }>('SELECT version FROM items WHERE id = ?1', id))[0]!.version } });
const where = async (s: Full, id: string) => { const [r] = await s.rows<{ owner: string; space: string }>('SELECT owner, space FROM items WHERE id = ?1', id); return r && [r.owner, r.space]; };
test('whoever leaves a space, or is put out of it, takes away what they’d shown it, and nothing of anyone else’s goes', async () => {
  for (const by of [ada, tom]) {
    const s = await full(), of = (t: string, more = '') => s.rows<{ account: string }>(`SELECT account FROM ${t} WHERE space = 'spc_club'${more}`).then((r) => r.map((x) => x.account));
    await s.run("UPDATE astra_events SET space = 'spc_club'"); await s.run("INSERT INTO astra_entries (event, account, name, team, joined, finish) VALUES ('ast_ada', 'acc_ada', 'x', 2, 1, 900)");
    const r = await s.core.call(by, 'spaces.leave', { params: { id: 'spc_club', account: 'acc_ada' } }); assert.ok(r.ok);
    for (const t of ['fit_shares', 'fit_boards']) assert.deepEqual(await of(t), ['acc_tom'], t); assert.deepEqual([await of('fit_kudos'), await of('fit_words')], [[], []], 'what he said of hers went with it, and what she said of his was hers');
    assert.deepEqual((await s.rows('SELECT event, account, finish FROM astra_entries ORDER BY event, account')).map((x) => Object.values(x)), [['ast_ada', 'acc_ada', 900], ['ast_ada', 'acc_tom', null], ['ast_tom', 'acc_tom', null]], 'she’s out of what’s to come, and a finish stands'); for (const t of ['astra_asked', 'astra_captains']) assert.deepEqual([...new Set((await s.rows<{ account: string }>(`SELECT account FROM ${t}`)).map((x) => x.account))], ['acc_tom'], t);
    assert.deepEqual([...new Set((await s.rows<{ host: string }>('SELECT host FROM astra_events')).map((x) => x.host))], ['acc_tom'], 'what she arranged for them is run by whoever runs the space'); assert.deepEqual(r.touched!.filter((t) => t.space === 'spc_club').map((t) => t.kind).sort(), ['astra', 'fitness', 'items']);
  }
});
test('their rides go with them, whether they’re here or in the Bin, and still say whose they are', async () => {
  const s = await full(), other = await add(s.env, ada, { type: 'activity', title: 'Hove loop', starts: ago(30), data: { sport: 'ride', planned: false } }), picnic = await add(s.env, ada, { type: 'event', title: 'Picnic', starts: ago(-30), data: {} }); await s.run(`INSERT INTO fit_sources (account, source, ref, item, said, file, at) VALUES ('acc_ada', 'garmin', '9', ?1, '{}', 'passed', 1)`, other.id);
  for (const id of [s.mine.id, other.id, picnic.id]) await into(s, ada, id); await bin(s, ada, other.id); await s.core.ok(tom, 'spaces.leave', { params: { id: 'spc_club', account: 'acc_ada' } });
  assert.deepEqual(await where(s, s.mine.id), ['acc_ada', 'acc_ada']); assert.deepEqual(await where(s, other.id), ['acc_ada', 'acc_ada'], 'or he could empty it for good'); assert.deepEqual(await where(s, picnic.id), ['acc_tom', 'spc_club'], 'what was made for everyone stays'); assert.equal((await s.core.ok(ada, 'items.get', { params: { id: s.mine.id } })).item.title, 'Ditchling loop');
  const gone = (await s.core.ok(tom, 'sync.pull')).spaces.find((x) => x.space === 'spc_club')!; assert.ok(!gone.items.some((i) => i.id === s.mine.id));
});
test('a ride in the Bin of a space that closes is still theirs, figures and all, and goes for good in its own time', async () => {
  const s = await full(); await into(s, ada, s.mine.id); await s.run("UPDATE members SET role = 'owner'"); await bin(s, ada, s.mine.id); await s.run("UPDATE astra_events SET space = 'spc_club' WHERE host = 'acc_tom'"); await s.core.ok(tom, 'spaces.remove', { params: { id: 'spc_club' } });
  assert.deepEqual(await where(s, s.mine.id), ['acc_ada', 'acc_ada']); assert.deepEqual((await s.rows('SELECT ref FROM fit_sources WHERE item = ?1', s.mine.id)).map((x) => x.ref), ['7'], 'or Strava would bring it back'); assert.equal((await s.rows('SELECT 1 FROM fit_activities WHERE item = ?1', s.mine.id)).length, 1); assert.deepEqual(s.gone, []);
  assert.deepEqual((await s.rows('SELECT id FROM astra_events')).map((x) => x.id), ['ast_ada'], 'what was arranged for the space goes with it'); await tidy(s.env, 'acc_ada', NOW + 31 * 864e5); assert.deepEqual(s.gone.sort(), ['fit/f-acc_ada', 'fit/k-acc_ada', 'fit/s-acc_ada']);
});
test('disconnecting a service and deleting what it gave does that, for rides too, and what was known some other way stays', async () => {
  const s = await full(), end = (keep: boolean) => s.core.ok(live, 'source.end', { body: { connector: 'strava', keep } }), names = async () => (await s.rows<{ title: string }>("SELECT title FROM items WHERE owner = 'acc_ada' AND deleted IS NULL ORDER BY title")).map((r) => r.title);
  const both = await s.rode('Both of them'), mine = await s.rode('Recorded here'); await s.run("INSERT INTO fit_nights (account, day, source, minutes, at) VALUES ('acc_ada', '2026-12-02', 'strava', 400, 1)");
  for (const [id, had] of [[both.id, 'had'], [mine.id, 'none']] as const) { await s.run("INSERT INTO fit_activities (item, account, start, day, sport, how, file, streams, size, line, worked, updated) VALUES (?1, 'acc_ada', 1, '2026-12-01', 'ride', 'power', 'fit/f-' || ?2, 'fit/s-' || ?2, 9, 'x', 3, 1)", id, had); await s.run("INSERT INTO fit_sources (account, source, ref, item, said, file, at) VALUES ('acc_ada', 'strava', ?1, ?1, '{\"title\":\"Secret\"}', ?2, 1)", id, had); await s.run("INSERT INTO fit_sources (account, source, ref, item, said, file, at) VALUES ('acc_ada', ?2, ?1, ?1, '{}', ?3, 1)", id, had === 'had' ? 'garmin' : 'inflite', had === 'had' ? 'none' : 'had'); }
  await s.here(); assert.equal((await end(true)).removed, 0); assert.deepEqual(await names(), ['Both of them', 'Ditchling loop', 'Recorded here'], 'kept if they say so'); assert.deepEqual(s.gone, []);
  assert.equal((await end(false)).removed, 1); assert.deepEqual(await names(), ['Both of them', 'Recorded here']); assert.deepEqual(s.gone.sort(), ['fit/f-acc_ada', 'fit/f-had', 'fit/k-acc_ada', 'fit/s-acc_ada', 'fit/s-had'], 'its recordings, and not the one made here');
  assert.deepEqual((await s.rows("SELECT item, source FROM fit_sources WHERE account = 'acc_ada'")).map((r) => [r.item, r.source]).sort(), [[both.id, 'garmin'], [mine.id, 'inflite']].sort()); assert.deepEqual((await s.rows('SELECT file, streams, size, line, worked FROM fit_activities WHERE item = ?1', both.id)).map((r) => ({ ...r })), [{ file: null, streams: null, size: 0, line: null, worked: 0 }], 'to be worked out again from what Garmin says');
  assert.equal((await s.rows('SELECT 1 FROM fit_activities WHERE item = ?1 AND file IS NOT NULL', mine.id)).length, 1); assert.deepEqual((await s.rows("SELECT source FROM fit_nights WHERE account = 'acc_ada'")).map((r) => r.source), ['garmin']); assert.equal((await s.rows('SELECT 1 FROM fit_activities WHERE account = \'acc_tom\'')).length, 1, 'Tom’s Strava is his own'); assert.equal((await s.rows("SELECT 1 FROM fit_sends WHERE account = 'acc_ada'")).length, 0);
  for (const t of ['items', 'found', 'journal', 'fit_sources']) assert.doesNotMatch(JSON.stringify(await s.rows(`SELECT * FROM ${t}`)), /ditchling|secret/i, t);
});

/* ---- names others build on ---- */
test('a planned route’s four steps have their names, and none of them takes nothing for a route', async () => { for (const f of [readRoute, bringRoute, laterRoute] as ((...x: never[]) => Promise<unknown>)[]) await assert.rejects(f()); assert.ok('say' in checkRoute('{}')); });
