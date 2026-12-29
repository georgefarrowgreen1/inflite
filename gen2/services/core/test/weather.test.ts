import { mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts';
import { atNow, hourAt, oldSince, outdoors, sayHours, shape, strip, weatherFor, weatherViews } from '../src/views/weather.ts';
import { dayViews } from '../src/views/day.ts'; import { addDays, dayAt } from '../src/views/when.ts'; import { renewAhead } from '../src/weather/forecast.ts';
import { alert, box, feeds } from './feeds.ts';
import { forecast } from './purse.ts';
import { ada, add, at, envWith, gen1, home, maya, meteo, online } from './scene.ts';
const D = '2026-12-17', now = Date.parse('2026-12-17T08:10:00Z');
const made = (wet: number[], o = {}) => shape(meteo('Europe/London', D, 3, { wet, ...o }), now);
const core = (env: Env) => tester('core', weatherViews as unknown as Handlers<'core', Env>, env);
const today = () => dayAt('Europe/London', Date.now());
const sky = (zone = 'Europe/London', o = {}) => (u: URL) => u.pathname === '/v1/forecast' ? meteo(zone, addDays(today(), -1), 17, o) : undefined;

test('rain belongs to the hour it falls in, not the one after', () => {
  const f = made([17]); assert.deepEqual(f.hours.filter((h) => h.rain).map((h) => [h.time, h.mm, h.chance, h.sky, h.label]), [['17:00', 1.2, 90, 'rain', 'Rain']]);
  assert.equal(f.hours[0]!.sky, 'part'); assert.equal(made([], { code: 0 }).hours[2]!.sky, 'moon'); assert.equal(made([], { code: 0 }).hours[12]!.sky, 'sun');
});
test('how much cloud there is and how far you can see, an hour at a time, and a day’s sun is its strongest hour’s', () => {
  const j = meteo('Europe/London', D, 2), n = j.hourly.time.length, h = { ...j.hourly, visibility: Array.from({ length: n }, (_, i) => i < 24 ? 640 : 24_140), uv_index: Array.from({ length: n }, (_, i) => i % 24 === 12 ? .85 : 0) }, f = shape({ ...j, hourly: h }, now);
  assert.deepEqual([f.hours[3]!.cloud, f.hours[3]!.see, f.hours[30]!.see], [50, .6, 24]); assert.equal(f.days[0]!.uv, .9); assert.equal('see' in made([]).hours[0]!, false, 'left out when it isn’t given');
});
test('an hour that says dry never shows rain, and a wet one always does', () => {
  const j = meteo('Europe/London', D, 1, { wet: [9] }); j.hourly.weather_code = j.hourly.weather_code.map((_, i) => i === 9 ? 3 : 61);
  const f = shape(j, now); for (const h of f.hours) assert.equal(h.sky === 'rain', h.rain, h.time);
});
test('a day’s glyph and its sentence name the same thing, and what falls when it’s freezing is snow', () => {
  const day = (hourly: number, daily: number, temp = 6) => { const j = meteo('Europe/London', D, 1, { wet: [13, 14, 15], temp: () => temp }); j.hourly.weather_code = j.hourly.weather_code.map(() => hourly); j.daily.weather_code = [daily]; const d = shape(j, now).days[0]!; return [d.sky, d.say]; };
  assert.deepEqual(day(73, 73, 0), ['snow', 'Snow from 13:00 to 16:00.']); assert.deepEqual(day(61, 73), ['rain', 'Rain from 13:00 to 16:00.'], 'the snow was in the night'); assert.deepEqual(day(73, 61, 0), ['snow', 'Snow from 13:00 to 16:00.']); assert.deepEqual(day(3, 3, -2), ['snow', 'Snow from 13:00 to 16:00.']); assert.deepEqual(day(95, 95), ['storm', 'Rain from 13:00 to 16:00.']);
});
test('a day in a sentence', () => {
  const say = (wet: number[], from = 8, whole = false) => sayHours(made(wet, { temp: (h: number) => h === 14 ? 12 : 6 }).hours.slice(from, 24), whole);
  assert.equal(say([]), 'Dry for the rest of the day. High 12°.'); assert.equal(say([17, 18, 19, 20, 21, 22, 23]), 'Dry until 17:00, then rain. High 12°.'); assert.equal(say([8, 9, 10]), 'Rain until 11:00. High 12°.');
  assert.equal(say([13, 14]), 'Rain from 13:00 to 15:00. High 12°.'); assert.equal(say([9, 12, 16]), 'Rain on and off from 09:00. High 12°.'); assert.equal(say([8, 12, 16]), 'Rain on and off. High 12°.');
  assert.equal(say([], 18), 'Dry tonight. Down to 6°.'); assert.equal(say([], 6, true), 'Dry all day. High 12°.');
  assert.match(sayHours(made([], { gust: 72 }).hours.slice(8, 20), true), /Gusts of 72 km\/h\.$/); assert.equal(sayHours([], true), '');
});
test('what the weather means for a ride', () => {
  const t = (s: string) => Date.parse(at(D, s)), h = made([17, 18]).hours;
  assert.equal(outdoors(h, t('17:30'), t('18:45'))?.say, 'Expect rain'); assert.equal(outdoors(h, t('16:30'), t('18:00'))?.say, 'Rain from 17:00'); assert.equal(outdoors(h, t('12:30'), t('13:45'))?.say, 'Dry until 17:00');
  assert.equal(outdoors(h, t('19:00'), t('20:00'))?.say, 'Dry, 9°'); assert.equal(outdoors(made([], { gust: 50 }).hours, t('10:00'), t('11:00'))?.say, 'Dry, 9° and windy');
  const next = made([17]).hours; assert.ok(next.some((x) => Date.parse(x.at) >= t('00:00') + 864e5 && !x.rain)); const wet = next.map((x) => ({ ...x, rain: Date.parse(x.at) === t('05:00') + 864e5 }));
  assert.equal(outdoors(wet, t('07:00'), t('08:00'))?.say, 'Dry, 9°', 'rain that only comes the day after isn’t “until 05:00”'); assert.equal(outdoors(wet, t('22:00'), t('02:00') + 864e5)?.say, 'Dry until 05:00', 'unless it goes on into that day');
  assert.equal(outdoors(h, t('10:00') + 30 * 864e5, t('11:00') + 30 * 864e5), null, 'past the end of the forecast nothing is claimed');
});
test('hours follow the clocks when they change', () => {
  const f = shape(meteo('Europe/London', '2026-10-25', 1), Date.parse('2026-10-25T00:00:00Z')); assert.equal(f.hours.length, 25); assert.deepEqual(f.hours.slice(0, 4).map((h) => h.time), ['00:00', '01:00', '01:00', '02:00']); assert.equal(f.days[0]!.date, '2026-10-25');
  assert.equal(shape(meteo('Australia/Lord_Howe', '2026-10-04', 1), 0).days[0]!.date, '2026-10-04');
});
test('a day’s strip: what’s left of today, and all of tomorrow', () => {
  const f = made([]), t = (day: string) => Date.parse(at(day, '00:00')); assert.equal(strip(f, t(D), t('2026-12-18'), now)!.hours[0]!.time, '08:00'); assert.equal(strip(f, t(D), t('2026-12-18'), Date.parse(at(D, '22:15')))!.hours.length, 12);
  assert.equal(strip(f, t('2026-12-18'), t('2026-12-19'), now)!.hours.length, 24); assert.equal(strip(f, t('2026-12-28'), t('2026-12-29'), now), null);
});
test('kept for half an hour, and what was kept still does for a day while the source is down', async () => {
  const env = envWith(); let up = true;
  await online((u) => up ? sky()(u) : undefined, async (asked) => {
    const t = Date.now(); await forecast(env, home, t); await forecast(env, { lat: 50.874, lon: .012 }, t + 20 * 60e3); assert.equal(asked.length, 1, 'a spot a few hundred metres away is the same forecast');
    assert.doesNotMatch(asked[0]!, /Ada|acc_|50\.874/); up = false; assert.ok((await forecast(env, home, t + 45 * 60e3)).hours.length); assert.equal(asked.length, 3, 'and asked once more'); assert.ok((await forecast(env, home, t + 20 * 36e5)).hours.length); await assert.rejects(forecast(env, home, t + 25 * 36e5), /isn’t answering/);
  });
  await online(() => ({ hourly: { time: ['<script>', null] } }), async () => { await assert.rejects(forecast(envWith(), home), /isn’t answering/); });
});
/** A forecast that's `age` ms old by now, and the answers people get from then on. */
async function aged(age: number, env = envWith()) { await online(sky(), async () => { await forecast(env, home, Date.now() - age); }); return env; }
const MIN = 60e3, H = 36e5, slowly = (ms: number, a: unknown) => new Promise<Response>((ok) => { setTimeout(() => ok(Response.json(a)), ms); });
/** As `online`, with answers that take their time, and what stops being waited for. */
async function slow<T>(answer: (n: number) => Promise<Response>, run: (asked: string[]) => Promise<T>): Promise<T> {
  const real = globalThis.fetch, asked: string[] = []; globalThis.fetch = ((u: string | URL | Request, o?: RequestInit) => { const url = new URL(u instanceof Request ? u.url : String(u)); if (url.pathname !== '/v1/forecast' || url.searchParams.has('models')) return Promise.resolve(new Response('no', { status: 503 })); asked.push(url.href); return Promise.race([answer(asked.length), new Promise<Response>((_, no) => o?.signal?.addEventListener('abort', () => no(new Error('aborted'))))]); }) as typeof fetch;
  try { return await run(asked); } finally { globalThis.fetch = real; }
}
const whole = () => meteo('Europe/London', addDays(today(), -1), 17), main = (asked: string[]) => asked.filter((u) => u.includes('minutely_15'));
test('somebody looking has what’s kept at once, and it’s renewed behind them, once however many look', async () => {
  const env = await aged(50 * MIN), w = core(env); await slow(() => slowly(400, whole()), async (asked) => {
    const t = Date.now(), a = await w.ok(ada, 'weather.get'); assert.ok(Date.now() - t < 350, 'nobody waits for it'); assert.ok(Date.now() - Date.parse(a.updated) > 49 * MIN); await w.ok(ada, 'weather.get'); await w.settled(); assert.equal(asked.length, 1);
    assert.ok(Date.now() - Date.parse((await w.ok(ada, 'weather.get')).updated) < MIN, 'and the next has the new one'); await w.settled(); assert.equal(asked.length, 1);
  });
});
test('one that’s hours old waits a moment for a new one, and still does if none comes; InFlite itself doesn’t go by it', async () => {
  const env = await aged(5 * H), w = core(env); await slow(() => slowly(50, whole()), async () => { assert.ok(Date.now() - Date.parse((await w.ok(ada, 'weather.get')).updated) < MIN); });
  const down = await aged(20 * H), a = await online(() => undefined, () => core(down).ok(ada, 'weather.get')); assert.ok(a.hours.length > 24); assert.ok(oldSince({ updated: Date.parse(a.updated) } as never, Date.now())); assert.equal(oldSince({ updated: Date.now() - 2 * H } as never, Date.now()), undefined);
  await online(() => undefined, async () => { const { days } = await tester('core', dayViews as unknown as Handlers<'core', Env>, down).ok(ada, 'day.get', { query: { from: today() } }); assert.equal(days[0]!.weather!.old, a.updated, 'and the day says how old it is'); });
});
test('no answer in three seconds is asked for once more, and the first to come will do; a refusal isn’t asked again', async () => {
  await slow((n) => n === 1 ? new Promise(() => {}) : slowly(20, whole()), async (asked) => { const t = Date.now(); assert.ok((await forecast(envWith(), home)).hours.length); const took = Date.now() - t; assert.ok(took > 2900 && took < 4500, String(took)); assert.equal(asked.length, 2); });
  await slow((n) => n === 1 ? Promise.resolve(new Response('no', { status: 502 })) : slowly(20, whole()), async (asked) => { assert.ok((await forecast(envWith(), home)).hours.length); assert.equal(asked.length, 2); });
  await slow(() => Promise.resolve(new Response('no', { status: 400 })), async (asked) => { await assert.rejects(forecast(envWith(), home), /isn’t answering/); assert.equal(asked.length, 1); });
});
test('where people look is renewed before they ask, by day there and within its share, and a source that’s down is asked once', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-17T13:40:00Z') });
  try {
    const env = envWith(), w = core(env), ahead = () => renewAhead(env, Date.now()), on = (m: number) => mock.timers.setTime(Date.now() + m * MIN), j = meteo('Europe/London', '2026-12-16', 17);
    await online((u) => u.pathname === '/v1/forecast' && !u.searchParams.has('models') ? j : undefined, async (asked) => {
      await core(env).ok(null, 'weather.get', { query: { lat: 40, lon: -74 } }); await w.ok(ada, 'weather.get'); await w.settled(); const n = () => main(asked).length; assert.equal(n(), 2);
      assert.deepEqual(await ahead(), { renewed: 0, left: 0 }, 'it’s fresh'); on(29); assert.deepEqual(await ahead(), { renewed: 1, left: 0 }, 'where a stranger looked isn’t kept up'); assert.equal(n(), 3); on(10); await w.ok(ada, 'weather.get'); await w.settled(); assert.equal(n(), 3, 'nobody asks for it but InFlite');
      const { results } = await env.DB.prepare("SELECT key FROM cache WHERE key LIKE 'looked:%'").all<{ key: string }>(); assert.deepEqual(results.map((r) => r.key), ['looked:50.85,0.00'], 'to a few kilometres, and never whose');
      await env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2').bind('asked:2026-12-17:in', '4000', Date.now() + 864e5).run(); on(30); assert.deepEqual(await ahead(), { renewed: 0, left: 1 }, 'the rest is for people'); assert.equal(n(), 3);
      mock.timers.setTime(Date.parse('2026-12-18T02:00:00Z')); assert.deepEqual(await ahead(), { renewed: 0, left: 0 }, 'in the night'); mock.timers.setTime(Date.parse('2026-12-18T06:00:00Z')); assert.deepEqual(await ahead(), { renewed: 1, left: 0 });
      mock.timers.setTime(Date.parse('2026-12-20T12:00:00Z')); assert.deepEqual(await ahead(), { renewed: 0, left: 0 }, 'nor once nobody’s looked for two days');
    });
    for (const lat of [10, 20, 30]) await env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, 1, ?2)').bind(`looked:${lat}.00,5.00`, Date.now() + 864e5).run();
    await online(() => undefined, async (asked) => { assert.deepEqual(await ahead(), { renewed: 0, left: 3 }); assert.equal(asked.length, 1); });
  } finally { mock.timers.reset(); }
});
test('now and the hour it’s in say one thing, whenever it’s looked at', async () => {
  const env = envWith(), get = () => core(env).ok(ada, 'weather.get');
  const j = meteo('Europe/London', '2026-12-16', 8, { wet: [38, 39, 40], temp: (h) => h }), one = (a: { now: { temp: number; label: string }; hours: { temp: number; label: string }[] }, say: string) => { assert.equal(a.now.temp, a.hours[0]!.temp, say); assert.equal(a.now.label, a.hours[0]!.label, say); };
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-17T13:40:00Z') });
  try {
    await online((u) => u.pathname === '/v1/forecast' ? j : undefined, async () => {
      const a = await get(); one(a, 'as it’s asked for'); assert.equal(a.now.label, 'Partly cloudy'); mock.timers.setTime(Date.parse('2026-12-17T14:05:00Z')); const b = await get(); one(b, 'after the hour, from what was kept'); assert.deepEqual([b.now.label, b.hours[0]!.time], ['Rain', '14:00']); assert.match(b.say, /^Rain/);
      const { places } = await tester('core', weatherViews as unknown as Handlers<'core', Env>, env).ok(ada, 'weather.places'); assert.equal(places[0]!.now!.label, 'Rain');
    });
  } finally { mock.timers.reset(); }
  // (asked for in an hour with rain in it, when none had fallen yet, or some had that wasn't forecast)
  const t = Date.parse('2026-12-17T14:20:00Z'), dry = atNow(shape(j, t), t), hour = hourAt(dry, t)!; assert.deepEqual([dry.now.label, hour.label, dry.now.sky], ['Rain', 'Rain', 'rain']);
  const soon = atNow(shape({ ...j, minutely_15: { time: [t / 1000 - 300, t / 1000 + 600, t / 1000 + 1500], precipitation: [0, 0, .6], weather_code: [3, 3, 61] } }, t), t); assert.deepEqual([soon.now.label, hourAt(soon, t)!.label, soon.now.sky], ['Rain soon', 'Rain soon', 'rain']);
  const s = Date.parse('2026-12-17T10:20:00Z'), wet = atNow(shape({ ...j, current: { ...j.current, weather_code: 61, precipitation: .4 } }, s), s); assert.equal(hourAt(wet, s)!.rain, true); assert.equal(wet.now.label, hourAt(wet, s)!.label);
});
test('for the hours it’s known by the quarter, what’s said of now, of the hour, of the day and of the next few hours all come from the quarters', async () => {
  const t = Date.parse('2026-12-17T09:20:00Z'), from = t / 1000 - 1200, codes = (code: number, falls: number) => ({ weather_code: code, precipitation: falls });
  /** What fell in each quarter from 09:00, which is what's given for the end of it. */
  const got = async (quarters: number[], current: object, wet: number[] = []) => { const j = meteo('Europe/London', '2026-12-16', 8, { wet, code: 3 }), fell = (i: number) => quarters[i] ?? 0; const hourly: { precipitation: number[] } = j.hourly; hourly.precipitation = hourly.precipitation.map((mm, i) => { const k = (j.hourly.time[i]! - 3600 - from) / 900; return k < 0 || k > 16 ? mm : [0, 1, 2, 3].reduce((n, q) => n + fell(k + q), 0); });
    const said = { ...j, current: { ...j.current, ...current }, minutely_15: { time: Array.from({ length: 20 }, (_, i) => from + 900 + i * 900), precipitation: Array.from({ length: 20 }, (_, i) => fell(i)), weather_code: Array.from({ length: 20 }, () => 61) } }; mock.timers.enable({ apis: ['Date'], now: t });
    try { let w!: Awaited<ReturnType<ReturnType<typeof core>['ok']>> & { say: string; now: { label: string }; hours: { rain: boolean; label: string; mm: number; time: string }[]; soon: { mm: number }[]; days: { date: string; say: string; sky: string }[] }; await online((u) => u.pathname === '/v1/forecast' ? said : undefined, async () => { w = await core(envWith()).ok(ada, 'weather.get') as typeof w; });
      const day = w.days.find((d) => d.date === '2026-12-17')!; return { now: w.now.label, wet: w.hours.slice(0, 4).filter((h) => h.rain).map((h) => h.time), say: w.say.split('.')[0], today: day.say, sky: day.sky, mm: w.hours.find((h) => h.rain)?.mm }; } finally { mock.timers.reset(); } };
  const over = await got([.3], codes(80, .3)); assert.deepEqual([over.now, over.wet, over.say, over.sky], ['Overcast', [], 'Dry for the rest of the day', 'cloud'], 'it has just gone over'); assert.deepEqual(await got([], codes(51, .1)).then((x) => [x.now, x.wet, x.say]), ['Overcast', [], 'Dry for the rest of the day']);
  const light = await got([0, 0, 0, 0, 0, 0, 0, 0, .05, .05, .06], codes(3, 0)); assert.deepEqual([light.now, light.wet, light.say, light.today, light.sky], ['Overcast', ['11:00'], 'Rain from 11:00 to 11:45', 'Rain from 11:00 to 11:45.', 'rain'], 'a little is still rain'); assert.ok(light.mm! > 0);
  const on = await got([.05, .05, .05, .03], codes(51, .05)); assert.deepEqual([on.now, on.wet, on.say], ['Light drizzle', ['09:00'], 'Rain until 09:45']); const later = await got([0, 0, .4, .4], codes(3, 0)); assert.deepEqual([later.now, later.wet, later.say], ['Light rain soon', ['09:00'], 'Rain from 09:30 to 10:00']);
  const say = async (...quarters: number[]) => (await got(quarters, codes(3, 0))).say; assert.equal(await say(0, 0, .3, 0, .2), 'Rain from 09:30 to 10:15', 'a dry quarter doesn’t end it'); assert.equal(await say(0, .3, 0, 0, .2), 'Rain on and off');
});
test('rain has a time wherever in the hour it starts or stops, and whenever it’s looked at', async () => {
  const D0 = Date.parse('2026-12-17T09:00:00Z') / 1000, clock = (q: number) => `${String(9 + Math.floor(q / 4)).padStart(2, '0')}:${String(q % 4 * 15).padStart(2, '0')}`;
  for (let look = 0; look < 4; look++) for (const long of [1, 3]) for (let start = look; start < 24; start++) {
    const from = D0 + look * 900, wet = (at: number) => at >= D0 + start * 900 && at < D0 + (start + long) * 900 ? .4 : 0, j = meteo('Europe/London', '2026-12-16', 8, { code: 3 }), hourly: { precipitation: number[] } = j.hourly; hourly.precipitation = j.hourly.time.map((t) => [4, 3, 2, 1].reduce((n, q) => n + wet(t - q * 900), 0));
    const said = { ...j, minutely_15: { time: Array.from({ length: 20 }, (_, i) => from + i * 900), precipitation: Array.from({ length: 20 }, (_, i) => wet(from + (i - 1) * 900)), weather_code: Array.from({ length: 20 }, () => 61) } }, why = `at ${clock(look)}, from ${clock(start)}`; mock.timers.enable({ apis: ['Date'], now: (from + 300) * 1000 });
    try { await online((u) => u.pathname === '/v1/forecast' ? said : undefined, async () => { const w = await core(envWith()).ok(ada, 'weather.get'), all = [w.say, ...w.days.map((d) => d.say)].join(' '); assert.doesNotMatch(all, /undefined|NaN/, why); if (start > look && start - look + long < 18) assert.ok(w.say.startsWith(`Rain from ${clock(start)} to ${clock(start + long)}.`), `${why}: ${w.say}`); }); } finally { mock.timers.reset(); }
  }
});
test('weather.get: at home, somewhere given, a saved place, and for someone not signed in', async () => {
  const t = Date.now(), polygon = box(50.7, -.3, 51, .3), uk = { warnings: [alert('a', t, { event: 'Wind', level: '3; orange', onset: t - 36e5, expires: t + 36e5, description: '<b>Gusts</b>', polygon }), alert('b', t, { event: 'Old', level: '4; red', onset: t - 9 * 36e5, expires: t - 36e5, polygon }), alert('c', t, { event: 'Minor', level: '1; green', polygon })] }, official = feeds(t, { uk });
  const env = envWith({ GEN1: gen1({ '/api/weather/me': { data: { places: [{ name: 'Whitby', lat: 54.49, lon: -.61 }] } } }) }), c = core(env);
  await online((u) => u.pathname === '/v1/search' ? { results: [{ name: 'York', admin1: 'England', country: 'United Kingdom', latitude: 53.96, longitude: -1.08 }, { name: 7 }] } : sky()(u) ?? official(u), async () => {
    const a = await c.ok(ada, 'weather.get'); assert.equal(a.place, 'Lewes'); assert.equal(a.credit, 'Weather by Open-Meteo.com'); assert.equal(a.hours.length, 48); assert.equal(a.days[0]!.date, today()); assert.equal(a.days.length, 16);
    assert.deepEqual(a.warnings.map((w) => [w.id, w.title, w.level, w.text]), [['a', 'Wind', 'amber', '<b>Gusts</b>']]); assert.equal(a.checked, true); assert.match(a.why!, /Pressure is falling/); assert.ok(Date.parse(a.hours[0]!.at) > Date.now() - 36e5);
    assert.equal((await c.ok(null, 'weather.get', { query: { lat: 1, lon: 2, label: 'There' } })).place, 'There'); assert.equal((await c.ok({ ...maya, gen1: { id: 'x', cookie: 'y' } }, 'weather.get')).place, 'Whitby'); assert.equal((await c.ok(null, 'weather.get', { place: 'York, GB' })).place, 'York');
    const spot = await add(env, ada, { type: 'place', title: 'Allotment', data: { lat: 50.9, lon: .1 } }); assert.equal((await c.ok(ada, 'weather.get', { query: { place: spot.id } })).place, 'Allotment');
    await assert.rejects(c.ok(maya, 'weather.get', { query: { place: spot.id } }), /not_found/); await assert.rejects(c.ok(null, 'weather.get', { query: { place: spot.id } }), /not_found/); await assert.rejects(c.ok(maya, 'weather.get'), /cannot: Choose a place/); await assert.rejects(c.ok(ada, 'weather.get', { query: { lat: 1 } }), /bad_request/);
    assert.deepEqual(await c.ok(null, 'weather.find', { query: { q: 'York' } }), { places: [{ label: 'York', detail: 'England, United Kingdom', lat: 53.96, lon: -1.08 }] });
    const h = await weatherFor(env, ada, Date.now() + 36e5); assert.ok(h && Date.parse(h.at) <= Date.now() + 36e5); assert.equal(await weatherFor(env, maya, Date.now()), null);
  });
});
test('warnings that can’t be read are said to be unread, never none', async () => {
  await online(sky(), async () => { const a = await core(envWith()).ok(ada, 'weather.get'); assert.deepEqual(a.warnings, []); assert.equal(a.checked, false); });
  const get = (zone: string, floods: unknown = { items: [] }) => online((u) => sky(zone)(u) ?? feeds(Date.now(), { floods })(u), async () => { const { warnings, checked, covered } = await core(envWith()).ok(ada, 'weather.get'); return { warnings: warnings.length, checked, covered }; });
  assert.deepEqual(await get('Europe/London'), { warnings: 0, checked: true, covered: true }); assert.deepEqual(await get('Europe/London', new Response('', { status: 503 })), { warnings: 0, checked: false, covered: true }); assert.deepEqual(await get('Europe/Dublin'), { warnings: 0, checked: false, covered: false }, 'the box round the UK has Ireland in it, which isn’t the Met Office’s to warn');
  await online(() => undefined, async () => { await assert.rejects(core(envWith()).ok(ada, 'weather.get'), /source_down: The forecast isn’t answering/); });
  assert.equal(hourAt(made([]), now)!.time, '08:00');
});
