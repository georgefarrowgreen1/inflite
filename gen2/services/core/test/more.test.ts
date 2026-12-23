// weather.more as it's asked for: by whom, in what, from whose allowance, and with parts of it missing.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor } from '@inflite/contract'; import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { addDays, dayAt, startOf } from '../src/views/when.ts'; import { MOST } from '../src/weather/budget.ts';
import { finer } from '../src/weather/forecast.ts';
import { ada, add, envWith, home, maya, meteo, online } from './scene.ts';
const ZONE = 'Europe/London', today = () => dayAt(ZONE, Date.now()), sky = () => { const j = meteo(ZONE, addDays(today(), -1), 6, { temp: () => 13 }); return j; };
/** The finer hours: dry, clear air, and high cloud. */
const fine = () => { const t0 = startOf(ZONE, today()) / 1000, n = 168, all = (v: number) => Array(n).fill(v) as number[]; return { timezone: ZONE, hourly: { time: Array.from({ length: n }, (_, i) => t0 + i * 3600), vapour_pressure_deficit: all(1), cloud_cover: all(60), cloud_cover_low: all(0), cloud_cover_mid: all(20), cloud_cover_high: all(55), visibility: all(3e4), sunshine_duration: all(3000) } }; };
const finely = (u: URL) => u.searchParams.get('hourly')?.startsWith('vapour'), outside = (u: URL) => u.pathname === '/v1/forecast' ? finely(u) ? fine() : sky() : undefined;
const stage = () => { const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env); return { env, core, likes: (data: object) => env.DB.prepare("INSERT INTO weather_choices (account, data, updated) VALUES ('acc_ada', ?1, 1) ON CONFLICT (account) DO UPDATE SET data = ?1").bind(JSON.stringify(data)).run(), more: (who: Actor | null, query: object = {}) => core.ok(who, 'weather.more', { query: { lat: home.lat, lon: home.lon, ...query } }) }; };
const outings = (a: { best: { outing: string }[]; none: string[] }) => [...a.best.map((b) => b.outing), ...a.none].sort();

test('a run, a walk and a ride until someone says; then what they like, and only theirs', async () => {
  const s = stage(); await online(outside, async (asked) => {
    for (const who of [null, ada]) { const a = await s.more(who); assert.deepEqual(outings(a), ['ride', 'run', 'walk']); assert.deepEqual(a.also, []); assert.ok(a.best.every((b) => b.from < b.to && /°, .+\.$/.test(b.say))); } assert.equal(asked.filter((u) => finely(new URL(u))).length, 0, 'nobody asked about the washing');
    await s.likes({ rain: ['home'], warn: [] }); assert.deepEqual(outings(await s.more(ada)), ['ride', 'run', 'walk'], 'they’ve only said where they’d like to be told of rain');
    await s.likes({ outings: ['hike', 'garden'], also: ['washing', 'stars', 'sunset'] }); const a = await s.more(ada); assert.deepEqual(outings(a), ['garden', 'hike']); assert.deepEqual(a.also.map((x) => x.what), ['washing', 'sunset'], 'not the stars, with this much cloud'); assert.deepEqual(outings(await s.more(maya)), ['ride', 'run', 'walk']);
    await s.likes({ outings: [], also: [] }); const none = await s.more(ada); assert.deepEqual([none.best, none.none, none.also], [[], [], []]); assert.ok(!none.missing.includes('best'), 'they turned it off');
  }); await s.core.settled();
});
test('in someone’s own units, unless it’s asked for in others', async () => {
  const s = stage(), us = { ...ada, units: { temp: 'f', speed: 'mph', rain: 'in', distance: 'mi', pressure: 'inhg' } as const }; await online(outside, async () => { assert.match((await s.more(us)).best[0]!.say, /^55°/); assert.match((await s.more(us, { temp: 'c' })).best[0]!.say, /^13°/); assert.match((await s.more(null, { temp: 'f' })).best[0]!.say, /^55°/); }); await s.core.settled();
});
test('without the finer hours, good times still stand; without a forecast there’s nothing to say', async () => {
  const s = stage(); await s.likes({ outings: ['run'], also: ['washing'] }); await online((u) => finely(u) ? undefined : outside(u), async () => { const a = await s.more(ada); assert.equal(a.best.length, 1); assert.deepEqual(a.also, []); }); await online(() => undefined, async () => { await assert.rejects(stage().more(ada), /source_down/); }); await s.core.settled();
  await online((u) => u.pathname === '/v1/forecast' ? meteo(ZONE, addDays(today(), -4), 2) : undefined, async () => { const a = await stage().more(null); assert.deepEqual([a.best, a.none, a.missing], [[], [], ['best', 'changed', 'normal']]); });
});
test('a swim goes by the sea that’s near, and the sun by the hour it shone in', async () => {
  const s = stage(), t0 = startOf(ZONE, today()) / 1000, n = 96, row = (v: number) => Array(n).fill(v) as number[], sea = { latitude: 50.79, longitude: 0, hourly: { time: Array.from({ length: n }, (_, i) => t0 + i * 3600), wave_height: row(.3), sea_surface_temperature: row(17.6), sea_level_height_msl: row(0) } }; await s.likes({ outings: ['swim'] }); const warm = (u: URL) => u.pathname === '/v1/forecast' ? meteo(ZONE, addDays(today(), -1), 6, { temp: () => 22 }) : undefined;
  await online((u) => u.pathname === '/v1/marine' ? sea : warm(u), async () => { assert.match((await s.more(ada)).best[0]!.say, /, the sea 18°\.$/); assert.match((await s.more(maya)).best[0]!.say, /^22°, dry, a breeze\.$/); }); await s.core.settled();
  await online(() => { const j = fine(); j.hourly.sunshine_duration = j.hourly.sunshine_duration.map((_, i) => i); return j; }, async () => { const x = await finer(envWith(), home, Date.now(), 'held'); assert.deepEqual([x.sun[8], x.sun[167], x.cloud[8]], [9, null, 60], 'what’s given for nine o’clock is what it shone from eight'); });
});
test('home and saved places have what’s held back, and nobody else’s place does', async () => {
  const s = stage(); await add(s.env, ada, { type: 'place', title: 'Allotment', data: { lat: 54.4949, lon: -.6051, saved: true } }); await add(s.env, ada, { type: 'place', title: 'Passed through', data: { lat: 56, lon: -3, saved: false } });
  await s.env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3)').bind(`asked:${new Date().toISOString().slice(0, 10)}:in`, String(MOST.in), Date.now() + 864e5).run(); const spare = { lat: 54.49, lon: -.61 };
  await online(outside, async (asked) => { await assert.rejects(s.more(maya, spare), /source_down/); await assert.rejects(s.more(ada, { lat: 56, lon: -3 }), /source_down/); assert.deepEqual(asked, []); assert.ok((await s.more(ada)).best.length); assert.ok((await s.more(ada, spare)).best.length); assert.ok((await s.more(ada, { lat: 50.8712345, lon: .0123456 })).best.length, 'given more exactly than it should be'); });
  await s.core.settled();
});
test('what’s asked outside says roughly where, and nothing of who', async () => { const s = stage(); await s.likes({ outings: ['swim'], also: ['stars'] }); await online(outside, async (asked) => { await s.more(ada, { lat: 50.8712345, lon: .0123456 }); await s.core.settled(); assert.equal(asked.length, 4); assert.ok(asked.every((u) => !/acc_|Ada|50\.87|0123/.test(u)), asked.join('\n')); }); });
