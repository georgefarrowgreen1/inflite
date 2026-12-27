// How close the forecast's been, against the nearest airport's own reports; and the forecast put right by it.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor } from '@inflite/contract'; import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { addDays, dayAt, startOf } from '../src/views/when.ts'; import { changedSince } from '../src/weather/changed.ts';
import { cellOf, corrected, forecast, shape, type Forecast } from '../src/weather/forecast.ts'; import { judged, stationsIn, type Report } from '../src/weather/record.ts';
import { ada, envWith, home, meteo, online } from './scene.ts';
const ZONE = 'Europe/London', HOUR = 36e5, NOW = Date.parse('2026-12-16T09:30:00Z'), KT = 1.852, wave = (h: number) => 8 + 4 * Math.sin((h - 9) / 24 * 2 * Math.PI);
/** What was said a day ahead, for a fortnight to `now`. */
const said = (now = NOW, o: { temp?: (h: number, day: number) => number; wind?: number; zone?: string } = {}) => { const zone = o.zone ?? ZONE, t0 = startOf(zone, addDays(dayAt(zone, now), -14)) / 1000, n = 15 * 24, all = Array.from({ length: n }, (_, i) => i); return { timezone: zone, hourly: { time: all.map((i) => t0 + i * 3600), temperature_2m_previous_day1: all.map((i) => (o.temp ?? wave)(i % 24, Math.floor(i / 24))), wind_speed_10m_previous_day1: all.map(() => o.wind ?? 20) } }; };
/** What was: `days` of reports up to now, one ten minutes before each hour. */
const was = (now = NOW, days = 9, o: { temp?: (h: number) => number; wind?: number; each?: (h: number) => boolean } = {}): Report[] => { const t0 = startOf(ZONE, dayAt(ZONE, now)); return Array.from({ length: days * 24 }, (_, i) => i).flatMap((i) => { const t = t0 - (i + 1) * HOUR, h = 23 - i % 24; return (o.each ?? (() => true))(h) ? [{ obsTime: (t - 6e5) / 1000, temp: (o.temp ?? wave)(h), wspd: (o.wind ?? 20) / KT }] : []; }); };

test('what it gets wrong by the time of day, eased for how few days there are; and how far out highs and lows were', () => {
  const r = judged(said(), was(NOW, 9, { temp: (h) => wave(h) - (h >= 12 && h < 15 ? 2 : 0) }), NOW)!; assert.equal(r.days, 9); assert.deepEqual(r.by.temp.map((x) => Math.round(x * 100) / 100), [0, 0, 0, 0, 1.5, 0, 0, 0]); assert.equal(r.by.wind, 1); assert.equal(r.low, 0); assert.equal(r.high, 0, 'the warmest hour was right'); assert.equal(judged(said(), was(NOW, 9, { temp: (h) => wave(h) - 1.5 }), NOW)!.high, 1.5);
  const far = judged(said(NOW, { wind: 40 }), was(NOW, 14, { temp: (h) => wave(h) + 9, wind: 10 }), NOW)!; assert.deepEqual(far.by.temp, Array(8).fill(-3), 'never by more than three degrees'); assert.equal(far.by.wind, .75); assert.equal(judged(said(NOW, { wind: 10 }), was(NOW, 14, { wind: 40 }), NOW)!.by.wind, 1.35); assert.equal(judged(said(NOW, { wind: 4 }), was(NOW, 14, { wind: 40 }), NOW)!.by.wind, 1, 'a calm forecast says little of the wind');
});
test('fewer than five days, or an airport that shuts at night, is nothing to go by; and today isn’t over', () => {
  assert.equal(judged(said(), was(NOW, 4), NOW), null); assert.equal(judged(said(), was(NOW, 5), NOW)!.days, 5); assert.equal(judged(said(), was(NOW, 14, { each: (h) => h >= 7 && h < 24 }), NOW), null, 'seventeen hours'); assert.ok(judged(said(), was(NOW, 14, { each: (h) => h >= 6 }), NOW));
  for (const bad of [null, {}, [], { hourly: {} }, { hourly: { time: ['x'] } }]) assert.equal(judged(bad as never, was(), NOW), null); assert.equal(judged(said(), [{ obsTime: null, temp: 'M' }, null, 4] as never, NOW), null);
});
test('put right by the whole of it: now, today’s hours that have gone and every one to come, each by its time of day; and yesterday stays', () => {
  const f: Forecast = shape(meteo(ZONE, '2026-12-15', 4, { temp: wave }), NOW), by = { temp: [0, 0, 0, 2, 2, 2, 2, 0], wind: 1.2 }, g = corrected(f, by, NOW), at = (x: Forecast, iso: string) => x.hours.find((h) => h.at.startsWith(iso))!, off = (iso: string) => Math.round((at(g, iso).temp - at(f, iso).temp) * 10) / 10;
  assert.deepEqual([off('2026-12-15T13'), off('2026-12-16T08'), off('2026-12-16T09'), off('2026-12-16T10'), off('2026-12-16T13'), off('2026-12-17T13'), off('2026-12-17T21')], [0, 0, -2, -2, -2, -2, 0]); assert.deepEqual([g.now.temp, g.now.feels, g.now.wind].map((x, i) => Math.round((x - [f.now.temp, f.now.feels, f.now.wind][i]!) * 10) / 10), [-2, -2, 2]);
  const d = (x: Forecast, date: string) => x.days.find((y) => y.date === date)!, high = (date: string) => Math.round((d(g, date).high - d(f, date).high) * 10) / 10; assert.deepEqual([high('2026-12-16'), high('2026-12-17')], [-2, -2], 'the same for today as for tomorrow'); assert.equal(d(g, '2026-12-17').low, d(f, '2026-12-17').low); assert.deepEqual(d(g, '2026-12-15'), d(f, '2026-12-15')); assert.equal(d(g, '2026-12-17').wind, 24); assert.ok(g.corrected);
  const late = corrected(f, by, Date.parse('2026-12-16T22:30:00Z')); assert.equal(d(late, '2026-12-16').high, d(g, '2026-12-16').high, 'and a day’s high is the same whenever it’s read');
  for (const none of [{ temp: Array(8).fill(0) as number[], wind: 1 }, { temp: Array(8).fill(.04) as number[], wind: 1.004 }]) assert.equal(corrected(f, none, NOW), f, 'nothing to put right, or too little to see');
});
test('gusts are never brought down, and the wind is never over them', () => {
  const f: Forecast = shape(meteo(ZONE, '2026-12-15', 4, { temp: wave, gust: 13 }), NOW); f.now.gust = 13; for (const d of f.days) d.gust = 21; const its = (wind: number) => { const g = corrected(f, { temp: Array(8).fill(0) as number[], wind }, NOW), h = g.hours.at(-1)!, d = g.days.at(-1)!; return [[g.now.wind, g.now.gust], [h.wind, h.gust], [d.wind, d.gust]]; };
  assert.deepEqual(its(.75), [[9, 13], [9, 13], [15, 21]]); assert.deepEqual(its(1.35), [[16, 16], [16, 16], [27, 27]]);
});
test('one bad day, one wild report and a thermometer that’s stuck change nothing', () => {
  const good = was(NOW, 9, { temp: (h) => wave(h) - 2 }), its = (r: Report[]) => judged(said(), r, NOW)!, right = its(good), t0 = startOf(ZONE, dayAt(ZONE, NOW)) / 1000, on = (day: number, to: (r: Report, h: number) => Report) => good.map((r) => { const h = Math.round((r.obsTime - t0) / 3600) + day * 24; return h >= 0 && h < 24 ? to(r, h) : r; });
  assert.deepEqual(right.by, { temp: Array(8).fill(1.5), wind: 1 }); assert.deepEqual(its(on(2, (r) => ({ ...r, temp: r.temp! - 11, wspd: r.wspd! * 4 }))).by, right.by, 'a bad day is one of nine');
  for (const temp of [-99.9, 999, 40]) assert.deepEqual(its(on(3, (r, h) => h === 14 || h === 4 ? { ...r, temp } : r)), right, `${temp}`); for (const wspd of [-1, 999]) assert.deepEqual(its(on(3, (r, h) => h === 14 ? { ...r, wspd } : r)), right, `${wspd} kn`);
  const stuck = its(on(3, (r) => ({ ...r, temp: 6 }))); assert.equal(stuck.days, 8, 'a day it was stuck isn’t counted'); assert.equal(judged(said(), was(NOW, 9, { temp: () => 6 }), NOW), null); assert.equal(judged(said(NOW, { temp: () => 6 }), was(NOW, 9, { temp: () => 6 }), NOW)!.days, 9, 'a still day that was said to be one is');
});
test('a correction isn’t news: what’s changed since yesterday is what the forecast changed', () => {
  const f = shape(meteo(ZONE, '2026-12-15', 4, { temp: wave }), NOW), then = { at: NOW - 24 * HOUR, days: f.days.map(({ date, high, mm, chance }) => ({ date, high, mm, chance })) }, g = corrected(f, { temp: Array(8).fill(3) as number[], wind: 1 }, NOW), o = { temp: 'c', rain: 'mm' } as const;
  assert.equal(changedSince(then, g, NOW, o as never), null); const d = g.days.find((x) => x.date === '2026-12-17')!; d.high += 4; g.plain!['2026-12-17']! += 4; assert.match(changedSince(then, g, NOW, o as never)!.days[0]!.say, /^Warmer/);
});
test('the airports near a place: only ones that report, within 40 km and at about its height, the nearest first', () => {
  const s = (icaoId: string, lat: number, lon: number, siteType = ['METAR', 'TAF'], site = 'Shoreham Arpt', elev: unknown = 20) => ({ icaoId, lat, lon, siteType, site, elev }); assert.deepEqual(stationsIn([s('EGKK', 51.15, -.18), s('EGKA', 50.835, -.297), s('FAR', 51.27, .6), s('TAF', 50.87, .01, ['TAF']), null, { icaoId: 'X' }, s('../x?', 50.87, .01), s('HIGH', 50.87, .01, ['METAR'], 'Hill', 400), s('NONE', 50.87, .01, ['METAR'], 'Hill', null)], { ...home, height: 90 }).map((x) => [x.id, x.name, Math.round(x.km)]), [['EGKA', 'Shoreham Airport', 22], ['EGKK', 'Shoreham Airport', 34]]);
});

const stage = () => { const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env); return { env, core, record: (who: Actor | null = null, q = { lat: home.lat, lon: home.lon }) => core.ok(who, 'weather.record', { query: q }), get: (who: Actor | null = null) => core.ok(who, 'weather.get', { query: { lat: home.lat, lon: home.lon } }) }; };
const STATIONS = [{ icaoId: 'EGKA', lat: 50.835, lon: -.297, siteType: ['METAR'], site: 'Shoreham', elev: 2 }, { icaoId: 'EGKK', lat: 51.15, lon: -.18, siteType: ['METAR'], site: 'London/Gatwick Intl', elev: 62 }];
const world = (o: { shut?: boolean; down?: string } = {}) => (u: URL) => { const now = Date.now(); if (o.down && u.href.includes(o.down)) return undefined; if (u.pathname.endsWith('/stationinfo')) return STATIONS; if (u.pathname.endsWith('/metar')) return was(now, 9, { temp: (h) => wave(h) - 2, each: (h) => u.searchParams.get('ids') !== 'EGKA' || !o.shut || h > 8 }); if (u.hostname.startsWith('previous-runs')) return said(now); return u.hostname === 'api.open-meteo.com' && !u.searchParams.has('models') ? meteo(ZONE, addDays(dayAt(ZONE, now), -1), 4, { temp: wave }) : undefined; };

test('asked for beside the forecast, kept, and then the forecast is put right wherever it’s read', async () => {
  const s = stage(); await online(world(), async (asked) => {
    const before = await s.get(); assert.equal(before.corrected, undefined); await s.core.settled(); const { record } = await s.record(); assert.deepEqual(record, { station: 'Shoreham', km: 21, days: 9, high: 2, low: 2, corrected: true });
    const n = asked.length; assert.deepEqual(await s.record(ada), { record }); assert.equal(asked.length, n, 'kept'); const after = await s.get(); assert.equal(after.corrected, true); const far = after.hours.at(-1)!, old = before.hours.find((h) => h.at === far.at)!; assert.equal(Math.round((old.temp - far.temp) * 10) / 10, .7, 'half of what’s wrong at the airport, as it’s half as far off as counts'); assert.equal((await forecast(s.env, home, Date.now(), 'held')).corrected, true);
    const air = asked.filter((u) => u.includes('aviationweather')); assert.deepEqual(air.map((u) => new URL(u).pathname), ['/api/data/stationinfo', '/api/data/metar']); assert.ok(!air.some((u) => u.includes('50.87,') || u.includes('0.01')), 'where they are isn’t said to it, only a square about it');
  }); await s.core.settled();
});
test('it’s worked out for the forecast itself, though nobody has it on their page, and goes on being', async () => {
  const s = stage(); await online(world(), async (asked) => {
    assert.equal((await s.get()).corrected, undefined, 'never waited for'); await s.core.settled(); assert.equal((await s.get()).corrected, true); await s.core.settled(); const its = () => asked.filter((u) => /aviationweather|previous-runs/.test(u)).length, n = its(); assert.equal(n, 3); await s.get(); await s.core.settled(); assert.equal(its(), n, 'and it’s kept');
    // half a day on it's worked out afresh, and until then what's known stands: for a week, if nobody looks
    const by = async (ms: number) => { await s.env.DB.prepare("DELETE FROM cache WHERE key LIKE '%:tried:%'").run(); await s.env.DB.prepare("UPDATE cache SET until = until - ?1 WHERE key LIKE 'record:%' OR key LIKE 'airport:%'").bind(ms).run(); }; await by(13 * HOUR); assert.equal((await s.get()).corrected, true); await s.core.settled(); assert.ok(its() > n, 'asked again'); await by(6 * 24 * HOUR); assert.equal((await s.get()).corrected, true); await s.core.settled();
  });
  const t = stage(); await online(world({ down: 'stationinfo' }), async (asked) => { for (let i = 0; i < 5; i++) { await t.get(); await t.core.settled(); } assert.equal(asked.filter((u) => u.includes('stationinfo')).length, 1, 'with nobody answering it isn’t asked each time'); });
});
test('what’s kept of it being nonsense never stops a forecast', async () => { const s = stage(); await online(world(), async () => { const { lat, lon } = cellOf(home); await s.env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3)').bind(`record:${lat},${lon}`, '{', Date.now() + 99 * HOUR).run(); assert.ok((await s.get()).hours.length); await s.core.settled(); }); });
test('one that shuts at night is passed over for the next; with none, there’s no record, and that’s kept too', async () => {
  const s = stage(); await online(world({ shut: true }), async () => { assert.equal((await s.record()).record!.station, 'London Gatwick'); }); const t = stage(); await online((u) => u.pathname.endsWith('/stationinfo') ? [] : undefined, async (asked) => { assert.deepEqual(await t.record(), { record: null }); await t.record(); assert.equal(asked.length, 1); });
});
test('with a source down it’s refused, nothing’s kept, and the forecast is as it was', async () => {
  for (const down of ['stationinfo', '/metar', 'previous-runs']) { const s = stage(); await online(world({ down }), async () => { await assert.rejects(s.record(), /source_down/, down); assert.equal((await s.get()).corrected, undefined); }); await online(world(), async () => { assert.ok((await s.record()).record); }); await s.core.settled(); }
});
test('anything else that the airports’ service says is no record, and none is kept', async () => {
  const odd: [string, (now: number) => unknown][] = [['a word', () => new Response('"no"')], ['nothing', () => new Response('')], ['a page', () => new Response('<html>')], ['an error with a 200', () => ({ status: 'error', error: 'busy' })], ['no value', () => new Response('null')]];
  for (const path of ['/stationinfo', '/metar']) for (const [what, said] of odd) { const s = stage(); await online((u) => u.pathname.endsWith(path) ? said(Date.now()) : world()(u), async () => { await assert.rejects(s.record(), /source_down/, `${path}: ${what}`); assert.equal((await s.get()).corrected, undefined); }); await online(world(), async () => assert.ok((await s.record()).record, what)); await s.core.settled(); }
  for (const list of [[null, 4, 'x', [], {}], [{ icaoId: 'EGKA', lat: '50.8', lon: {}, siteType: 'METAR' }]]) { const s = stage(); await online((u) => u.pathname.endsWith('/stationinfo') ? list : world()(u), async () => { assert.deepEqual(await s.record(), { record: null }); await s.core.settled(); }); }
});
test('a place far above or below its airport isn’t put right by it', async () => { const s = stage(); await online((u) => { const x = world()(u) as Record<string, unknown> | undefined; return x?.current ? { ...x, elevation: 420 } : x; }, async () => { assert.deepEqual(await s.record(), { record: null }); assert.equal((await s.get()).corrected, undefined); await s.core.settled(); }); });
test('what the models say of the high is put right by as much as the high is', async () => {
  const s = stage(), day = (i: number) => startOf(ZONE, addDays(dayAt(ZONE, Date.now()), i)) / 1000, M = ['ecmwf_ifs', 'ukmo_seamless', 'gfs_seamless', 'icon_seamless']; await online((u) => u.searchParams.has('models') ? { timezone: ZONE, daily: { time: [0, 1].map(day), ...Object.fromEntries(M.flatMap((m) => [[`temperature_2m_max_${m}`, [10, 11]], [`precipitation_sum_${m}`, [0, 0]]])) } } : world()(u), async () => {
    const was = (await s.get()).days[1]!; await s.core.settled(); const is = (await s.get()).days[1]!, by = Math.round((is.high - was.high) * 10) / 10; assert.ok(by < 0); assert.deepEqual(was.sure!.high, [11, 11]); assert.deepEqual(is.sure!.high, [11, 11].map((x) => Math.round((x + by) * 10) / 10)); await s.core.settled();
  });
});
