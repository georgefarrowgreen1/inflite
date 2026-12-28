// Six years of training on a real D1: that nothing asks for more than it needs, and that what it says is what adding it all up by hand does.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import type { Actor, AnswerOf, Reply, RouteName } from '@inflite/contract'; import { routes } from '@inflite/contract'; import { addDays, dayAt } from '../src/views/when.ts'; import { maya, tom } from './scene.ts';
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)), date = '2026-10-01', MANY = 1972, today = dayAt('Europe/London', Date.now()), DAY = 864e5;
// (each answer comes with how many rows were read for it, as D1 counts them)
const ENTRY = `import { handle } from '@inflite/server'; import { handlers } from './handlers.ts';
export default { async fetch(r, env) { let rows = 0; const of = (s) => { const go = async (k) => { const x = await s[k](); rows += x.meta.rows_read; return x; }; return { s, bind: (...v) => of(s.bind(...v)), all: () => go('all'), run: () => go('run'), first: async (c) => { const [x] = (await go('all')).results; return x === undefined ? null : c ? x[c] : x; } }; };
  const DB = { prepare: (q) => of(env.DB.prepare(q)), batch: async (all) => { const x = await env.DB.batch(all.map((q) => q.s)); for (const y of x) rows += y.meta.rows_read; return x; } }, reply = await handle('core', handlers, { ...env, DB }, await r.json()); return Response.json({ reply, rows }); } }`;
let mf: Miniflare, url: URL, db: D1Database;
interface Did { id: string; day: string; sport: string; load: number; metres: number | null; seconds: number; size: number; binned: boolean; strava: boolean }
interface Best { item: string; kind: 'power' | 'distance'; at: number; value: number; sport: string; day: string }
const did: Did[] = [], bests: Best[] = [];
const put = async (table: string, rows: object[]) => { for (let i = 0; i < rows.length; i += 200) { const lot = rows.slice(i, i + 200), names = Object.keys(lot[0]!); await db.prepare(`INSERT INTO ${table} (${names.join(', ')}) SELECT ${names.map((k) => `json_extract(value, '$.${k}')`).join(', ')} FROM json_each(?1)`).bind(JSON.stringify(lot)).run(); } };
before(async () => {
  const out = await build({ stdin: { contents: ENTRY, resolveDir: here('../src'), loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'] });
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [{ name: 'core', modules: true, script: out.outputFiles[0]!.text, compatibilityDate: date, d1Databases: { DB: 'core' }, r2Buckets: { FILES: 'files' } }] }));
  url = await mf.ready; db = await mf.getD1Database('DB', 'core') as unknown as D1Database; for (const f of readdirSync(here('../migrations')).sort()) for (const s of readFileSync(here(`../migrations/${f}`), 'utf8').replace(/--.*$/gm, '').split(/;\s*(?:\n|$)/)) if (s.trim()) await db.prepare(s).run();
  // (made up, and the same each time. Bests are few numbers over many rides, so plenty are as good as one another)
  let seed = 11; const r = (n: number) => (seed = seed * 1103515245 + 12345 & 0x7fffffff) % n, items: object[] = [], fits: object[] = [], sources: object[] = [];
  for (let i = 0; i < MANY; i++) {
    const id = `itm_${String(i * 7919 % MANY).padStart(5, '0')}`, day = addDays(today, -Math.floor(i * 2190 / MANY)), start = Date.parse(`${day}T07:00:00Z`) + r(600) * 1000, sport = ['ride', 'ride', 'ride', 'run', 'swim'][r(5)]!, seconds = 1800 + r(9000), metres = sport === 'swim' ? null : seconds * 7, d: Did = { id, day, sport, load: 20 + r(120), metres, seconds, size: r(9) ? 1000 + r(99999) : 0, binned: !r(40), strava: !r(12) }; did.push(d);
    items.push({ id, type: 'activity', title: `Outing ${i}`, space: maya.account, owner: maya.account, source: 'inflite', starts: start, ends: start + seconds * 1000, data: JSON.stringify({ sport, planned: false, done: true, minutes: Math.round(seconds / 60), load: d.load, distance: metres ?? undefined }), version: 1, seq: i + 1, created: 1, updated: 1, deleted: d.binned ? Date.now() - DAY : null });
    fits.push({ item: id, account: maya.account, start, day, sport, indoor: 0, seconds, metres, climb: r(1500), load: d.load, how: r(5) ? 'heart' : 'time', sums: JSON.stringify({ secs: seconds, moving: seconds, avgHr: 130, np: sport === 'ride' ? 190 : undefined }), laps: '[]', line: '_p~iF~ps|U'.repeat(400), wrote: '{}', file: d.size ? `f/${id}` : null, size: d.size, streams_size: 0, worked: 99, updated: 1 });
    sources.push({ account: maya.account, source: d.strava ? 'strava' : 'garmin', ref: `r${i}`, item: id, said: '{}', file: i < 30 ? 'wanted' : d.size ? 'had' : 'none', tries: 0, size: 0, at: start });
    const add = (kind: Best['kind'], at: number, value: number) => bests.push({ item: id, kind, at, value, sport, day }); if (sport === 'ride') for (const at of [5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600]) add('power', at, Math.round(900 / Math.log2(at + 1)) + r(25)); if (sport === 'run') for (const at of [1000, 5000, 10000]) add('distance', at, Math.round(at / 4) + r(60));
  }
  await put('items', items); await put('fit_activities', fits); await put('fit_sources', sources); await put('fit_bests', bests.map((b) => ({ ...b, account: maya.account }))); await put('homes', [{ account: maya.account, part: 'gen1-fitness', at: 1, was: '{}' }]);
  await put('fit_goals', [{ id: 'goal_1', account: maya.account, kind: 'ftp', value: 300, made: Date.now() - 99 * DAY }, { id: 'goal_2', account: maya.account, kind: 'count', sport: 'run', value: 900, per: 'year', made: 1 }]); await put('fit_numbers', [{ account: maya.account, what: 'ftp', day: addDays(today, -400), value: 240, how: 'you', at: 1 }]);
});
after(() => mf?.dispose());
async function ask<N extends RouteName>(actor: Actor, route: N, o: { params?: unknown; query?: unknown } = {}): Promise<{ body: AnswerOf<N>; rows: number }> {
  const s = routes[route] as { params?: { parse(x: unknown): unknown }; query?: { parse(x: unknown): unknown }; output: { parse(x: unknown): unknown } }, { reply, rows } = await (await fetch(url, { method: 'POST', body: JSON.stringify({ route, actor, params: s.params?.parse(o.params ?? {}) ?? {}, query: s.query?.parse(o.query ?? {}) ?? {}, request: 'req_1', origin: 'https://2.inflite.ai' }) })).json() as { reply: Reply; rows: number };
  if (!reply.ok) throw new Error(`${route}: ${reply.error.code}`); s.output.parse(reply.body); return { body: reply.body as AnswerOf<N>, rows };
}
/** What a person sees of it, and what a key of theirs does. */
const key: Actor = { ...maya, via: 'token' }, seen = (a: Actor) => new Set(did.filter((d) => !d.binned && !(a === key && d.strava)).map((d) => d.id)), better = (a: Best, b: Best) => a.kind === 'power' ? b.value - a.value : a.value - b.value, by = (x: string, y: string) => x < y ? -1 : x > y ? 1 : 0;
const among = (a: Actor, sport: string, from: string, to = '9999') => { const ok = seen(a), all = new Map<number, Best[]>(); for (const b of bests) if (b.sport === sport && ok.has(b.item) && b.day >= from && b.day < to) all.set(b.at, [...all.get(b.at) ?? [], b]); return [...all].sort((x, y) => x[0] - y[0]); };

test('no page of theirs reads its way through six years several times over', async () => {
  const id = did.find((d) => d.sport === 'ride' && !d.binned)!.id, span = (n: number) => ({ from: addDays(today, -n), to: addDays(today, 1) });
  // (each is about half as much again as it was when this was written; everything they've done, once, is 1,972)
  const most: [RouteName, { params?: unknown; query?: unknown }, number][] = [['fitness.get', {}, 12000], ['fitness.week', { query: { from: today } }, 4500], ['fitness.numbers', {}, 1200], ['fitness.activities', { query: { limit: 3 } }, 3500], ['fitness.activities', { query: { limit: 100 } }, 9000], ['fitness.activity', { params: { id } }, 9000],
    ['fitness.progress', { query: span(42) }, 5000], ['fitness.progress', { query: span(365) }, 10000], ['fitness.records', {}, 14000], ['fitness.totals', {}, 4500], ['fitness.figures', { query: { sport: 'ride', ...span(365) } }, 1100], ['fitness.year', { params: { year: Number(today.slice(0, 4)) } }, 6000], ['gear.list', {}, 5000]];
  for (const [route, o, top] of most) { const { rows } = await ask(maya, route, o); assert.ok(rows > 0 && rows <= top, `${route} ${JSON.stringify(o)} read ${rows} rows`); } assert.ok((await ask({ ...maya, via: 'system' }, 'core.health')).rows < 100);
});
test('and somebody with none reads next to nothing of anybody else’s', async () => { await put('homes', [{ account: tom.account, part: 'gen1-fitness', at: 1, was: '{}' }]); for (const route of ['fitness.get', 'fitness.records', 'fitness.totals', 'fitness.numbers', 'fitness.activities', 'gear.list'] as const) assert.ok((await ask(tom, route)).rows < 100, route); });
test('the days, the list and the room are what they add up to, without what’s in the Bin, or for a key what only Strava has', async () => {
  for (const who of [maya, key]) {
    const ok = seen(who), all = did.filter((d) => ok.has(d.id)), f = (await ask(who, 'fitness.get')).body, load = new Map<string, number>(); for (const d of all) load.set(d.day, (load.get(d.day) ?? 0) + d.load);
    assert.equal(f.count, all.length); assert.equal(f.first, all.map((d) => d.day).sort()[0]); assert.equal(f.room.used, did.reduce((n, d) => n + d.size, 0)); assert.deepEqual([...f.today.done].sort(), all.filter((d) => d.day === today).map((d) => d.id).sort()); assert.equal(f.waiting, did.slice(0, 30).filter((d) => !d.binned).length);
    const p = (await ask(who, 'fitness.progress', { query: { from: addDays(today, -99), to: addDays(today, 1) } })).body; assert.equal(p.days.length, 100); for (const d of p.days) assert.equal(d.load, load.get(d.day) ?? 0, d.day); assert.equal((await ask(who, 'fitness.activities', { query: { sport: 'run', limit: 1 } })).body.count, all.filter((d) => d.sport === 'run').length);
    const year = Number(today.slice(0, 4)) - 1, y = (await ask(who, 'fitness.year', { params: { year } })).body.year!, in_ = all.filter((d) => d.day.startsWith(String(year))); assert.deepEqual([y.count, y.tss, y.days], [in_.length, in_.reduce((n, d) => n + d.load, 0), new Set(in_.map((d) => d.day)).size]);
  }
});
test('the best of each length is the best there is, and of two as good it’s always the same one', async () => {
  for (const who of [maya, key]) for (const sport of ['ride', 'run'] as const) {
    for (const n of [42, 365]) { const from = addDays(today, -n), { curve } = (await ask(who, 'fitness.progress', { query: { sport, from, to: addDays(today, 1) } })).body; assert.deepEqual(curve, among(who, sport, from).map(([at, all]) => { const b = all.sort((x, y) => better(x, y) || by(x.item, y.item))[0]!; return { at, value: b.value, id: b.item, day: b.day }; })); assert.ok(curve.length >= 3); }
    for (const since of ['all', '90'] as const) {
      const from = since === 'all' ? '' : addDays(today, -89), got = (await ask(who, 'fitness.records', { query: { sport, since } })).body.bests, ever = new Map(among(who, sport, ''));
      assert.deepEqual(got.map(({ name: _, kind: _k, ...b }) => b), among(who, sport, from).filter(([at]) => sport === 'run' || [5, 60, 300, 1200, 3600].includes(at)).map(([at, all]) => { const b = all.sort((x, y) => better(x, y) || by(x.day, y.day) || by(x.item, y.item))[0]!, was = ever.get(at)!.filter((x) => x.day < b.day).sort(better)[0]; return { id: b.item, at, value: b.value, day: b.day, ...(was ? { before: was.value } : {}) }; }));
    }
  }
});
test('where one comes among the rest, and what it was the best of', async () => {
  const ok = seen(maya); for (const sport of ['ride', 'run']) for (const d of [...did.filter((x) => x.sport === sport && ok.has(x.id)).slice(0, 4), ...among(maya, sport, '').slice(0, 2).map(([, all]) => did.find((x) => x.id === all.sort(better)[0]!.item)!)]) {
    const { body: { activity } } = { body: { activity: (await ask(maya, 'fitness.activity', { params: { id: d.id } })).body } }, mine = bests.filter((b) => b.item === d.id && (sport === 'run' || [5, 60, 300, 1200, 3600].includes(b.at))), rest = (b: Best) => bests.filter((x) => x.sport === sport && x.at === b.at && ok.has(x.item));
    assert.deepEqual(activity.places.map((p) => [p.at, p.rank]), mine.map((b) => [b.at, 1 + rest(b).filter((x) => better(x, b) < 0).length])); assert.equal(activity.records.length, mine.filter((b) => !rest(b).some((x) => better(x, b) < 0) && rest(b).some((x) => better(b, x) < 0)).length);
  }
});
