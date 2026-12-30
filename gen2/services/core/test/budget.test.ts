// The day's allowance: one stranger can't spend everyone's day, and what's counted is what Open-Meteo counts.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { forecast } from '../src/views/weather.ts'; import { addDays } from '../src/views/when.ts';
import { EACH, MOST, RAIN_LEAVES, take, type Purse } from '../src/weather/budget.ts'; import { ask } from '../src/weather/forecast.ts';
import { ada, add, envWith, home, maya, meteo, online } from './scene.ts';
const today = () => new Date().toISOString().slice(0, 10), spent = async (env: Env, day = today()) => { const { results } = await env.DB.prepare('SELECT key, value FROM cache WHERE key LIKE ?1').bind(`asked:${day}:%`).all<{ key: string; value: string }>(); return Object.fromEntries(results.map((r) => [r.key.split(':')[2], Number(r.value)])); };
const fill = (env: Env, purse: keyof typeof MOST, n: number) => env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2').bind(`asked:${today()}:${purse}`, String(n), Date.now() + 864e5).run();
const sky = meteo('Europe/London', addDays(today(), -1), 5), open = (u: URL) => u.pathname === '/v1/forecast' && !u.searchParams.has('models') ? sky : undefined;
/** Of what's been asked outside, what's asked of Open-Meteo. (Warnings come from elsewhere) */
const theirs = (asked: string[]) => asked.filter((u) => new URL(u).hostname.endsWith('open-meteo.com'));
const refused = (p: Promise<unknown>) => assert.rejects(p, /The forecast isn’t answering just now\. Try again later\./);

test('signed out at 5,000 different places, a member’s rain look, saved places and forecast still work', async () => {
  const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env); await add(env, ada, { type: 'place', title: 'Allotment', data: { lat: 54.5, lon: -.6, saved: true } });
  await online(open, async (asked) => {
    let had = 0; for (let i = 0; i < 5000; i++) await forecast(env, { lat: i % 100 * .3 - 15, lon: Math.floor(i / 100) * .3 }, Date.now(), 'out').then(() => { had++; }, () => {});
    assert.equal(had, 300); assert.equal(asked.length, 300); assert.deepEqual(await spent(env), { out: 1500 }); await refused(core.ok(null, 'weather.get', { query: { lat: 40, lon: -74 } })); await refused(core.ok(null, 'weather.more', { query: { lat: 40, lon: -74 } }));
    assert.ok((await core.ok(ada, 'weather.get')).hours.length); assert.ok((await core.ok(ada, 'weather.places')).places.every((p) => p.now)); assert.ok((await core.ok(maya, 'weather.get', { query: { lat: 40, lon: -74 } })).hours.length); assert.ok(await take(env.DB, 'rain', 1)); await core.settled();
  });
});
test('two at once can’t both have the last of it', async () => {
  const env = envWith(); await fill(env, 'in', MOST.in - 7); assert.deepEqual((await Promise.all([take(env.DB, 'in', 5), take(env.DB, 'in', 5)])).sort(), [false, true]); assert.equal((await spent(env)).in, MOST.in - 2); assert.equal(await take(env.DB, 'in', 2), true); assert.equal(await take(env.DB, 'in', 1), false);
  assert.equal(await take(envWith().DB, 'out', MOST.out + 1), false, 'nor more than there is at once');
});
test('what’s held back is spent last, and a look for rain is the first to stop', async () => {
  const env = envWith(), t = (p: Purse, n = 1) => take(env.DB, p, n); await t('held', 5); await t('rain'); assert.deepEqual(await spent(env), { in: 6 }); await fill(env, 'in', MOST.in); assert.equal(await t('in'), false); assert.equal(await t('held', 5), true); assert.deepEqual(await spent(env), { in: MOST.in, held: 5 });
  await fill(env, 'held', MOST.held - RAIN_LEAVES - 1); assert.equal(await t('rain'), true); assert.equal(await t('rain'), false); assert.equal(await t('held', RAIN_LEAVES), true); assert.equal(await t('held'), false); assert.equal(await t('out'), true, 'each is its own');
});
test('an answer already kept costs nothing, and is still given when a purse is empty', async () => {
  const env = envWith(); await online(open, async (asked) => {
    const now = Date.now(), a = await forecast(env, home, now, 'out'); await forecast(env, home, now + 60e3, 'out'); assert.deepEqual(await spent(env), { out: 5 }); await fill(env, 'out', MOST.out);
    assert.equal((await forecast(env, home, now + 60 * 60e3, 'out')).updated, a.updated); assert.equal(asked.length, 1); await refused(forecast(env, { lat: 10, lon: 10 }, now, 'out')); assert.equal(asked.length, 1);
  });
});
test('signed out, what’s beside the forecast goes before the forecast does, and is named', async () => {
  const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env); await fill(env, 'out', 1200);
  await online(open, async (asked) => { const a = await core.ok(null, 'weather.get', { query: { lat: 40, lon: -74 } }); assert.ok(a.hours.length); assert.deepEqual(a.missing, ['models', 'air', 'sea']); assert.equal(theirs(asked).length, 1); await core.ok(ada, 'weather.get'); assert.equal(theirs(asked).filter((u) => !u.includes('/archive')).length, 5); });
});
test('one account has its share of the day, and no more, whichever places it looks at', async () => {
  const env = envWith(), t = (p: Purse, n: number) => take(env.DB, p, n); assert.equal(await t('in:acc_ada', EACH.in), true); assert.equal(await t('in:acc_ada', 1), false); assert.equal(await t('in:acc_maya', 5), true, 'nobody else goes without');
  assert.equal(await t('held:acc_ada', EACH.held - EACH.in), true, 'there’s still some for home'); assert.equal(await t('held:acc_ada', 1), false); assert.equal(await t('held', 5), true); assert.deepEqual(await spent(env), { in: EACH.held + 10 }); assert.ok(EACH.held < MOST.in / 2);
});
test('told it’s asking too much, only what’s held back goes on', async () => {
  const env = envWith(), said = console.log, lines: string[] = []; console.log = (s: string) => { lines.push(s); }; mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-17T10:00:00Z') });
  try {
    await online(() => new Response('{"error":true}', { status: 429 }), async () => { await assert.rejects(ask(env.DB, 'https://api.open-meteo.com/v1/forecast', 'in'), { code: 'source_down' }); });
    for (const [p, yes] of [['out', false], ['in', false], ['held', true], ['rain', true]] as const) assert.equal(await take(env.DB, p, 1), yes, p); mock.timers.setTime(Date.parse('2026-12-17T11:00:01Z')); assert.equal(await take(env.DB, 'in', 1), true, 'an hour later'); assert.equal(await take(env.DB, 'out', 1), true); assert.deepEqual(lines.map((l) => JSON.parse(l) as object), [{ service: 'core', where: 'weather allowance', turned: 'away' }]);
  } finally { console.log = said; mock.timers.reset(); }
});
test('at seven tenths it’s said in the log, once, with nothing of whose it was; and a new day starts again', async () => {
  const env = envWith(), said = console.log, lines: string[] = [], t = Date.parse('2026-12-17T23:59:00Z'), on = (now: number, n: number) => take(env.DB, 'out', n, { now }); console.log = (s: string) => { lines.push(s); };
  try { await on(t, 1000); assert.deepEqual(lines, []); await on(t, 100); await on(t, 100); assert.deepEqual(lines.map((l) => JSON.parse(l) as object), [{ service: 'core', where: 'weather allowance', purse: 'out', spent: 1100, of: 1500 }]); await on(t, 300); assert.equal(await on(t, 1), false); assert.equal(await on(t + 2 * 60e3, 1), true); assert.deepEqual([await spent(env, '2026-12-17'), await spent(env, '2026-12-18')], [{ out: 1500 }, { out: 1 }]); } finally { console.log = said; }
});
/** As they count it: one for each ten figures from each model, and that for each fortnight. */
function counted(u: URL): number { const q = u.searchParams, n = (k: string) => Number(q.get(k) ?? 0), figures = ['current', 'hourly', 'daily', 'minutely_15'].reduce((s, k) => s + (q.get(k)?.split(',').length ?? 0), 0) * (q.get('models')?.split(',').length ?? 1), days = q.has('start_date') ? (Date.parse(q.get('end_date')!) - Date.parse(q.get('start_date')!)) / 864e5 + 1 : n('forecast_days') + n('past_days'); return Math.max(1, figures / 10, figures / 10 * days / 14); }
test('each request counts for what it is, and never less', async () => {
  const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env); await env.DB.prepare("INSERT INTO weather_choices (account, data, updated) VALUES ('acc_ada', ?1, 1)").bind(JSON.stringify({ outings: ['swim'], also: ['stars'] })).run();
  await online((u) => u.pathname === '/v1/search' ? { results: [] } : open(u), async (asked) => { await core.ok(ada, 'weather.get'); await core.ok(ada, 'weather.more', { query: { lat: 50.87, lon: .01 } }); await core.ok(ada, 'weather.find', { query: { q: 'York' } }).catch(() => {}); await core.settled(); const all = theirs(asked); assert.equal(all.length, 9, all.join('\n')); assert.equal((await spent(env)).in, all.map((u) => counted(new URL(u))).reduce((n, c) => n + Math.ceil(c), 0)); });
});
