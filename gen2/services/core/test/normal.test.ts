// This time of year: thirty made-up years, and what's said of a day beside them.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync } from 'node:fs';
import type { Actor } from '@inflite/contract'; import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { addDays, wallOf } from '../src/views/when.ts';
import { compared, lastYear, spanOf, squeeze, usualOn } from '../src/weather/normal.ts'; import { PLAIN } from '../src/weather/units.ts';
import { ada, envWith, home, maya, meteo, online } from './scene.ts';
const ZONE = 'Europe/London', HOUR = 36e5, DAY = 864e5;
/** What the archive sends for whole years: warm in July and cold in January, rain one day in three, and a little different each year. */
function archive(start: string, end: string, over: Record<string, { high?: number | null; low?: number | null; rain?: number | null }> = {}, without: string[] = []) {
  const time: string[] = [], high: (number | null)[] = [], low: (number | null)[] = [], rain: (number | null)[] = [];
  for (let t = wallOf(start), i = 0; t <= wallOf(end); t += DAY, i++) { const d = new Date(t).toISOString().slice(0, 10); if (without.includes(d)) continue; const o = over[d] ?? {}, y = Number(d.slice(0, 4)), warm = 14 - 8 * Math.cos((t - Date.UTC(y, 0, 20)) / DAY / 365.25 * 2 * Math.PI) + (y * 7 % 11 - 5) / 2; time.push(d); high.push(o.high === undefined ? Math.round(warm * 10) / 10 : o.high); low.push(o.low === undefined ? Math.round(warm * 10 - 70) / 10 : o.low); rain.push(o.rain === undefined ? i % 3 ? 0 : 4 : o.rain); }
  return { daily: { time, temperature_2m_max: high, temperature_2m_min: low, precipitation_sum: rain } };
}
const S = spanOf(2025), record = (...a: [Parameters<typeof archive>[2]?, string[]?]) => squeeze(archive(S.start, S.end, ...a), S.start, S.end)!;
const day = (date: string, high: number, low = 4) => ({ date, high, low, mm: 0, wind: 8, sky: 'part' as const, say: '' });
const say = (high: number, o: { low?: number; at?: string; r?: ReturnType<typeof record>; units?: typeof PLAIN } = {}) => { const now = Date.parse(o.at ?? '2026-12-23T09:00:00Z'); return compared(o.r ?? record(), { zone: ZONE, days: [day('2026-12-23', high, o.low), day('2026-12-24', high, o.low)] }, now, o.units ?? PLAIN); };

test('what’s usual, from a week either side of the date in thirty years', () => {
  const u = usualOn(record(), '2026-12-23')!; assert.deepEqual([u.from, u.to], [1996, 2025]); assert.ok(u.usual.low < u.usual.mid && u.usual.mid < u.usual.high); assert.ok(u.usual.mid > 5 && u.usual.mid < 9, String(u.usual.mid)); assert.ok(Math.abs(u.wet - 1 / 3) < .02);
  const r = usualOn(record({ '2015-12-23': { high: 15.4 }, '2015-12-24': { high: 19 }, '2010-12-23': { low: -6.2 } }), '2026-12-23')!.record!; assert.deepEqual(r, { high: { temp: 15.4, year: 2015 }, low: { temp: -6.2, year: 2010 } }, 'of the date itself');
  assert.ok(JSON.stringify(record()).length < 200_000, 'small enough to keep');
});
test('how a day compares, in words', () => {
  const mid = usualOn(record(), '2026-12-23')!.usual.mid, by = (n: number) => say(mid + n)!.say; assert.equal(by(0), 'About normal for late December.'); assert.equal(by(1.4), 'About normal for late December.'); assert.equal(say(12.6, { r: record({ '2003-12-23': { high: 16 } }) })!.say, `Warmer than usual: 13° against ${Math.round(mid)}° for this time of year.`);
  assert.equal(say(3.4, { low: 0, r: record({ '2003-12-23': { low: -9 } }) })!.say, `Colder than usual: 3° against ${Math.round(mid)}° for this time of year.`); assert.equal(say(12.6, { r: record({ '2003-12-23': { high: 16 } }), units: { temp: 'f', rain: 'in' } })!.say, `Warmer than usual: 55° against ${Math.round(mid * 1.8 + 32)}° for this time of year.`);
  const r = record({ '2015-12-23': { high: 15.4 }, '2010-12-23': { low: -6.2 } }); const all: [number, number, string][] = [
    [14.9, 4, '15° would match the warmest 23 December since 1996, in 2015.'], [15.48, 4, '15° would match the warmest 23 December since 1996, in 2015.'], [16.2, 4, 'It could be the warmest 23 December since 1996: 16°, against 15° in 2015.'], [1, -5.9, 'A low of −6° would match the coldest 23 December since 1996, in 2010.'], [1, -8, 'It could be the coldest 23 December since 1996: down to −8°, against −6° in 2010.'],
    [16.2, -8, 'It could be the warmest 23 December since 1996: 16°, against 15° in 2015.']]; for (const [high, low, words] of all) assert.equal(say(high, { r, low })!.say, words);
  const near = record({ '2015-12-23': { high: 15.6 }, '2010-12-23': { low: -6.6 }, '2015-12-24': { high: 15.6 }, '2010-12-24': { low: -6.6 } }), late = '2026-12-23T18:00:00Z'; assert.equal(say(15.2, { r: near })!.say, '15° is close to a record: the warmest 23 December since 1996 was 16°, in 2015.'); assert.equal(say(1, { r: near, low: -6.4 })!.say, 'A low of −6° is close to a record: the coldest 23 December since 1996 was −7°, in 2010.');
  assert.equal(say(15.2, { r: near, at: late })!.say, 'Tomorrow’s 15° is close to a record: the warmest 24 December since 1996 was 16°, in 2015.'); assert.equal(say(1, { r: near, low: -6.4, at: late })!.say, 'Tomorrow’s low of −6° is close to a record: the coldest 24 December since 1996 was −7°, in 2010.'); assert.equal(say(18, { r: near, at: late })!.say, 'Tomorrow could be the warmest 24 December since 1996: 18°, against 16° in 2015.');
});
test('from five in the afternoon it’s about tomorrow', () => {
  const r = record({ '2003-12-24': { high: 16 } }), late = say(12.6, { r, at: '2026-12-23T17:00:00Z' })!; assert.equal(late.date, '2026-12-24'); assert.match(late.say, /^Tomorrow’s warmer than usual: 13° against \d+° for this time of year\.$/); assert.equal(say(12.6, { r, at: '2026-12-23T16:59:00Z' })!.date, '2026-12-23'); assert.match(say(usualOn(r, '2026-12-24')!.usual.mid, { r, at: '2026-12-23T18:00:00Z' })!.say, /^Tomorrow’s about normal for late December\.$/);
});
test('29 February', () => {
  const r = record({ '2012-02-29': { high: 17 }, '2013-03-01': { high: 25 } }), u = usualOn(r, '2028-02-29')!; assert.deepEqual(u.record!.high, { temp: 17, year: 2012 }, 'a record only from years that had one'); assert.ok(Math.abs(u.usual.mid - usualOn(r, '2027-03-01')!.usual.mid) < .5); assert.ok(u.usual.mid > 5);
});
test('a gap in the record', () => {
  const missing = Array.from({ length: 400 }, (_, i) => addDays('2004-06-01', i)), a = usualOn(record(), '2026-12-23')!, b = usualOn(record({}, missing), '2026-12-23')!; assert.ok(Math.abs(a.usual.mid - b.usual.mid) < .4, 'days that aren’t there don’t move the rest'); assert.deepEqual(usualOn(record({}, missing), '2026-09-20')!.record, usualOn(record(Object.fromEntries(missing.map((d) => [d, { high: null, low: null, rain: null }]))), '2026-09-20')!.record);
  assert.equal(squeeze(archive('1996-01-01', '2010-12-31'), S.start, S.end), null, 'half of it isn’t thirty years'); for (const j of [{}, { daily: {} }, { daily: { time: 'x' } }, { daily: { time: [null, 3, 'x'], temperature_2m_max: [1, 2, 3] } }]) assert.equal(squeeze(j, S.start, S.end), null);
});
test('a new year uses the new thirty', () => { assert.equal(lastYear(Date.parse('2026-12-31T23:00:00Z')), 2025); assert.equal(lastYear(Date.parse('2027-01-05T09:00:00Z')), 2025, 'December isn’t all in yet'); assert.equal(lastYear(Date.parse('2027-01-12T09:00:00Z')), 2026); assert.deepEqual(spanOf(2026), { start: '1997-01-01', end: '2026-12-31' }); });

/* ---- asked for once, and kept ---- */
const stage = () => { const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env); let up = true; const answer = (u: URL) => u.pathname === '/v1/archive' ? up ? archive(u.searchParams.get('start_date')!, u.searchParams.get('end_date')!) : undefined : u.pathname === '/v1/forecast' ? meteo(ZONE, addDays(new Date().toISOString().slice(0, 10), -1), 5) : undefined; return { env, core, answer, down: () => { up = false; }, more: (who: Actor | null, lat = home.lat, lon = home.lon) => core.ok(who, 'weather.more', { query: { lat, lon } }) }; };
const archived = (asked: string[]) => asked.filter((u) => u.includes('/v1/archive'));
test('thirty years are asked for once for a tenth of a degree, and what’s sent says no more of where', async () => {
  const s = stage(); await online(s.answer, async (asked) => {
    const a = await s.more(ada); assert.ok(a.normal!.say); assert.deepEqual([a.normal!.from, a.normal!.to], [lastYear(Date.now()) - 29, lastYear(Date.now())]); assert.ok(!a.missing.includes('normal')); await s.more(maya, 50.91, -.04); await s.more(ada, 50.88, .03); assert.equal(archived(asked).length, 1);
    const u = new URL(archived(asked)[0]!); assert.deepEqual([u.searchParams.get('latitude'), u.searchParams.get('longitude'), u.searchParams.get('models')], ['50.9', '0.0', 'era5_seamless']); assert.doesNotMatch(u.href, /acc_|Ada|50\.8/);
  }); const { results } = await s.env.DB.prepare('SELECT * FROM climate').all<object>(); assert.equal(results.length, 1); assert.doesNotMatch(JSON.stringify(results), /acc_/);
});
test('signed out, the archive is never asked, nor what’s kept of it given', async () => {
  const s = stage(); await online(s.answer, async (asked) => { const a = await s.more(null); assert.deepEqual([a.normal, a.missing.includes('normal')], [null, true]); assert.equal(archived(asked).length, 0); await s.more(ada); assert.equal(archived(asked).length, 1); assert.deepEqual(await s.more(null), a, 'and it’s the same whether it’s kept or not'); });
});
test('a third new place in a day for one account waits, and another account’s first doesn’t', async () => {
  const s = stage(), t = Date.parse('2026-12-23T09:00:00Z'); mock.timers.enable({ apis: ['Date'], now: t });
  try {
    await online(s.answer, async (asked) => {
      assert.ok((await s.more(ada, 51)).normal); assert.ok((await s.more(ada, 52)).normal); const c = await s.more(ada, 53); assert.equal(c.normal, null); assert.ok(c.missing.includes('normal')); assert.ok(c.best.length + c.none.length); assert.equal(archived(asked).length, 2); assert.ok((await s.more(ada, 51)).normal, 'one that’s kept costs nothing');
      mock.timers.setTime(t + 2 * 60e3); assert.ok((await s.more(maya, 53)).normal); assert.ok((await s.more(ada, 53)).normal, 'and is then everyone’s with an account'); mock.timers.setTime(t + 24 * HOUR); assert.ok((await s.more(ada, 54)).normal);
      assert.deepEqual((await s.env.DB.prepare("SELECT key FROM cache WHERE key LIKE 'climate:%' ORDER BY key").all<{ key: string }>()).results.map((r) => r.key), ['climate:acc_ada:2026-12-24'], 'yesterday’s count has gone');
    }); await s.core.settled();
  } finally { mock.timers.reset(); }
});
test('a place that isn’t asked about, as there’s nothing left to ask with, isn’t one of someone’s two', async () => {
  const s = stage(), t = Date.parse('2026-12-23T09:00:00Z'), spend = (n: number) => s.env.DB.prepare("INSERT INTO cache (key, value, until) VALUES ('asked:2026-12-23:in', ?1, ?2) ON CONFLICT (key) DO UPDATE SET value = ?1").bind(String(n), t + 2 * DAY).run(); mock.timers.enable({ apis: ['Date'], now: t });
  try {
    await online(s.answer, async (asked) => {
      await spend(3900); for (const lat of [51, 52, 53]) assert.equal((await s.more(ada, lat)).normal, null); assert.equal(archived(asked).length, 0); await spend(100); assert.ok((await s.more(ada, 51)).normal, 'and it can be asked for at once'); assert.ok((await s.more(ada, 52)).normal);
      mock.timers.setTime(t + 61e3); await s.more(ada, 55); assert.ok((await s.more(maya, 55)).normal, 'someone who’s had their two doesn’t keep anybody waiting');
    }); await s.core.settled();
  } finally { mock.timers.reset(); }
});
test('Open-Meteo counts by the minute too: two places in one, for everyone here, and the rest have their turn', async () => {
  const s = stage(), t = Date.parse('2026-12-23T09:00:00Z'), tom = { ...maya, account: 'acc_tom' }, all = () => Promise.all([s.more(ada, 51), s.more(maya, 52), s.more(ada, 53), s.more(maya, 54), s.more(tom, 55)]); mock.timers.enable({ apis: ['Date'], now: t });
  try { await online(s.answer, async (asked) => { for (const [i, n] of [2, 4, 5].entries()) { mock.timers.setTime(t + i * 61e3); const a = await all(); await s.core.settled(); assert.equal(archived(asked).length, n); assert.equal(a.filter((x) => x.normal).length, n, 'nobody’s two are spent on waiting'); } }); } finally { mock.timers.reset(); }
});
test('two at once ask for it once', async () => { const s = stage(); await online(s.answer, async (asked) => { await Promise.all([s.more(ada), s.more(ada), s.more(maya)]); await s.core.settled(); assert.equal(archived(asked).length, 1); assert.ok((await s.more(maya)).normal); }); });
test('in a new year last year’s will do while the new one’s is asked for', async () => {
  const s = stage(); mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T09:00:00Z') });
  try { await online(s.answer, async (asked) => { assert.equal((await s.more(ada)).normal!.to, 2025); mock.timers.setTime(Date.parse('2027-01-15T09:00:00Z')); assert.equal((await s.more(ada)).normal!.to, 2025); await s.core.settled(); assert.equal((await s.more(ada)).normal!.to, 2026); assert.equal(archived(asked).length, 2); assert.equal((await s.env.DB.prepare('SELECT count(*) n FROM climate').first<{ n: number }>())!.n, 1); s.down(); mock.timers.setTime(Date.parse('2028-01-15T09:00:00Z')); assert.equal((await s.more(ada)).normal!.to, 2026); await s.core.settled(); }); } finally { mock.timers.reset(); }
});
test('an archive that’s down is named, and the rest still stands', async () => { const s = stage(); s.down(); await online(s.answer, async (asked) => { const a = await s.more(ada); assert.equal(a.normal, null); assert.deepEqual(a.missing, ['changed', 'normal']); await s.more(ada); assert.equal(archived(asked).length, 1, 'and it isn’t asked again straight away'); await s.core.settled(); }); });

const first = new URL('../../../../../georgefarrowgreen/weather/climate.js', import.meta.url);
test('what’s usual is what the first generation makes of the same years', { skip: existsSync(first) ? false : 'the first generation isn’t beside this one' }, async () => {
  type Old = { tmax: { p10: number; p50: number; p90: number }; wet: number; recordHigh: { v: number; year: number }; recordLow: { v: number; year: number } }; const one = await import(first.href) as { compactClimate: (j: object) => object; climateOn: (c: object, w: number) => Old }, j = archive(S.start, S.end), c = one.compactClimate(j), r = squeeze(j, S.start, S.end)!;
  for (let i = 0; i < 365; i += 3) { const d = addDays('2026-01-01', i), a = usualOn(r, d)!, b = one.climateOn(c, wallOf(d)), close = (x: number, y: number, by = .3) => assert.ok(Math.abs(x - y) <= by, `${d}: ${x}, and ${y} there`); close(a.usual.low, b.tmax.p10); close(a.usual.mid, b.tmax.p50); close(a.usual.high, b.tmax.p90); close(a.wet, b.wet, .02); assert.deepEqual(a.record, { high: { temp: b.recordHigh.v, year: b.recordHigh.year }, low: { temp: b.recordLow.v, year: b.recordLow.year } }); }
});
