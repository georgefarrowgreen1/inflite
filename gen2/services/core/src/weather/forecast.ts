// The forecast for a place, and what's beside it: how far the models agree, the air and the sea. Open-Meteo's, asked by the
// server and kept for half an hour for each place (to a few kilometres), so that a day, an item, a rule and the weather
// screen all tell one story. After that it's still what someone sees at once, and it's renewed behind them; and where people
// live and what they've saved is renewed before they ask (`renewAhead`).
import { Refused, type AnswerOf, type UnitsKept } from '@inflite/contract';
import { iso, type Context } from '@inflite/server';
import { broke, type Env } from '../env.ts';
import { DAY, HOUR, MIN, dayAt, isZone, timeAt } from '../views/when.ts';
import { AHEAD, BESIDE, count, kindOf, take, turnedAway, type Purse } from './budget.ts';
import { FALLS, QUARTER, sayRain, what } from './say.ts';
import { pressed } from './units.ts';

type Fcast = AnswerOf<'weather.get'>;
export type Hour = Fcast['hours'][number]; export type Sky = Hour['sky'];
export interface Spot { lat: number; lon: number; label: string }
/** Where forecasts and place names come from, for tests and for staging. */
export type WeatherEnv = Env & { FORECAST_URL?: string; PLACES_URL?: string; AIR_URL?: string; SEA_URL?: string; ARCHIVE_URL?: string; EARLIER_URL?: string; AIRPORT_URL?: string };
export const CREDIT = 'Weather by Open-Meteo.com';

/* ---- keeping ---- */
type Later = (p: Promise<unknown>) => void;
const keep = (db: D1Database, key: string, v: unknown, now: number, lasts: number) => db.batch([db.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2, until = ?3').bind(key, JSON.stringify(v), now + lasts), db.prepare('DELETE FROM cache WHERE until < ?1').bind(now)]);
/** Kept for `fresh` ms. After that it's asked for again, but what was kept will still do, for `stale` ms, while the source is down. `behind`: somebody's waiting, so what's kept is
 *  given at once while it's no older than `young`, and renewed after they've been answered, by one of them at a time; older than that, the new one has PATIENCE to come in first. */
export async function kept<T>(db: D1Database, key: string, now: number, fresh: number, stale: number, get: () => Promise<T>, behind?: { young: number; later: Later }): Promise<T> {
  const had = await db.prepare('SELECT value, until FROM cache WHERE key = ?1 AND until > ?2').bind(key, now).first<{ value: string; until: number }>();
  if (had && had.until - stale > now) return JSON.parse(had.value) as T;
  const renew = async () => { const v = await get(); await keep(db, key, v, now, fresh + stale); return v; };
  if (had && behind) {
    const old = JSON.parse(had.value) as T; if (now - (had.until - fresh - stale) > behind.young) return await beside(behind, renew(), PATIENCE) ?? old;
    behind.later((async () => { if (await count(db, `renewing:${key}:${Math.floor(now / MIN)}`, 1, 1, now + 2 * MIN) !== null) await renew(); })().catch(() => { /* the next to look asks again */ })); return old;
  }
  try { return await renew(); } catch (e) { if (had) return JSON.parse(had.value) as T; throw e; }
}
/** How long someone waits for a newer forecast than one that's kept, and how long the source has to answer before it's asked once more, in ms. */
const PATIENCE = 3500, AGAIN = 3000;
const wait = (ms: number) => new Promise<undefined>((ok) => { setTimeout(ok, ms, undefined); });
/** Asks, and spends from `purse` for it. `cost` is what it counts as there: one for each ten figures and each fortnight, the two multiplied, rounded up.
 *  `none`: a 400 is its way of saying that it has nothing for that spot. `most`: it can wait, and stops once this much of the day's has gone. `again`: with no answer by then, in ms, or a bad one,
 *  it's asked once more, which costs as much again, and whichever comes first will do. `wait`: how long there is for all of it, in ms. */
export async function ask(db: D1Database, url: string, purse: Purse, { cost = 1, none = false, most = Infinity, again = 0, wait: whole = 8000 } = {}): Promise<Record<string, unknown>> {
  if (!await take(db, purse, cost, { most })) throw new Refused('source_down', 'The forecast isn’t answering just now. Try again later.');
  // (null: nothing came, which another try may mend. 'no': it won't be any different the next time)
  type Said = Record<string, unknown> | null | 'no'; const over = new AbortController(), signal = AbortSignal.any([over.signal, AbortSignal.timeout(whole)]);
  const once = async (): Promise<Said> => { try { const r = await fetch(url, { headers: { accept: 'application/json' }, signal }); if (r.status === 429) await turnedAway(db); if (none && r.status === 400) return {}; if (!r.ok) return r.status < 500 ? 'no' : null; const j: unknown = await r.json(); return j && typeof j === 'object' ? j as Record<string, unknown> : null; } catch { return null; } };
  const first = once(); let said: Said | undefined = again ? await Promise.race([first, wait(again)]) : await first;
  if (again && !said) { if (said === null) await wait(200); const both = [first, ...await take(db, purse, cost, { most }) ? [once()] : []]; let left = both.length; said = await new Promise<Said>((ok) => { for (const p of both) void p.then((x) => { if (x || !--left) ok(x); }); }); }
  over.abort(); if (said && said !== 'no') return said;
  throw new Refused('source_down', 'The forecast isn’t answering. Try again in a few minutes.');
}

/* ---- the sky, from its codes ---- */
const CODES: Record<number, [Sky, string]> = { 0: ['sun', 'Clear'], 1: ['sun', 'Mostly clear'], 2: ['part', 'Partly cloudy'], 3: ['cloud', 'Overcast'], 45: ['fog', 'Fog'], 48: ['fog', 'Freezing fog'], 51: ['rain', 'Light drizzle'], 53: ['rain', 'Drizzle'], 55: ['rain', 'Heavy drizzle'], 56: ['rain', 'Freezing drizzle'], 57: ['rain', 'Freezing drizzle'],
  61: ['rain', 'Light rain'], 63: ['rain', 'Rain'], 65: ['rain', 'Heavy rain'], 66: ['rain', 'Freezing rain'], 67: ['rain', 'Freezing rain'], 71: ['snow', 'Light snow'], 73: ['snow', 'Snow'], 75: ['snow', 'Heavy snow'], 77: ['snow', 'Snow grains'], 80: ['rain', 'Light showers'], 81: ['rain', 'Showers'], 82: ['rain', 'Heavy showers'], 85: ['snow', 'Snow showers'], 86: ['snow', 'Heavy snow showers'], 95: ['storm', 'Thunderstorms'], 96: ['storm', 'Thunderstorms with hail'], 99: ['storm', 'Thunderstorms with hail'] };
/** Enough in an hour to get you wet. */
const WET = .2;
const FALLING = new Set<Sky>(['rain', 'snow', 'storm']);
/** One sky for an hour: what falls in it decides, so that an hour marked dry never says rain. */
function skyOf(code: number, wet: boolean, day: boolean, cloud?: number, temp = 5): [Sky, string] {
  let [sky, label] = CODES[code] ?? ['cloud', 'Cloudy']; const falls = sky === 'rain' || sky === 'snow' || sky === 'storm';
  if (wet && !falls) [sky, label] = temp < .5 ? ['snow', 'Light snow'] : ['rain', 'Light rain']; else if (!wet && falls && sky !== 'storm') [sky, label] = (cloud ?? 100) < 70 ? ['part', 'Partly cloudy'] : ['cloud', 'Overcast'];
  return sky === 'sun' && !day ? ['moon', label] : [sky, label];
}

/* ---- the forecast ---- */
export interface Forecast { zone: string; updated: number; now: Fcast['now']; hours: Hour[]; soon: Fcast['soon']; days: Fcast['days']; signs: { pressure: number | null; wind: number | null; later: number | null; cape: number }; /** how high the ground is there, in metres */ height?: number; /** it's been put right by what's usually wrong here (record.ts), and this was each day's high before */ corrected?: true; plain?: Record<string, number> }
/** What's usually wrong here a day ahead: °C too warm in each three hours of the day, and how strong the wind really is beside what's said. */
export interface By { temp: number[]; wind: number }
// (forty-one of them for seventeen days, which counts as five. One more would make it six)
const FIELDS = { current: 'temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,wind_direction_10m,relative_humidity_2m,dew_point_2m,pressure_msl,visibility,uv_index,weather_code,is_day,precipitation,cloud_cover', soon: 'precipitation,weather_code', hourly: 'temperature_2m,apparent_temperature,uv_index,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day,cloud_cover,visibility,pressure_msl,cape', daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunshine_duration' };
type Column = Record<string, unknown> | undefined;
export const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null, at = (c: Column, k: string, i: number) => { const v = c?.[k]; return Array.isArray(v) ? num(v[i]) : null; }, tenth = (n: number) => Math.round(n * 10) / 10;
/** A field that's left out when it isn't known. */
const opt = <K extends string>(k: K, v: number | null, how: (n: number) => number = Math.round) => (v === null ? {} : { [k]: how(v) }) as Partial<Record<K, number>>;
/** The hours of a day that its glyph and its sentence are about, so that one never says rain and the other dry. */
const wakingOf = (hours: Hour[], zone: string, date: string) => hours.filter((x) => x.time >= '06:00' && x.time < '22:00' && dayAt(zone, Date.parse(x.at)) === date);
/** Open-Meteo's answer, made ours. Its rain at 17:00 is what fell since 16:00; ours belongs to the hour it falls in. */
export function shape(j: Record<string, unknown>, now: number): Forecast {
  const h = j.hourly as Column, d = j.daily as Column, c = j.current as Column, m = j.minutely_15 as Column, times = Array.isArray(h?.time) ? h.time as unknown[] : [];
  const zone = typeof j.timezone === 'string' && isZone(j.timezone) ? j.timezone : 'UTC';
  const hours: Hour[] = times.flatMap((s, i) => {
    const t = num(s), temp = at(h, 'temperature_2m', i); if (t === null || temp === null) return [];
    const n = i + 1 < times.length ? i + 1 : i, mm = at(h, 'precipitation', n) ?? 0, rain = mm >= WET, chance = at(h, 'precipitation_probability', n), gust = at(h, 'wind_gusts_10m', i);
    // (the sky at the end of a wet hour, where the one at its start is still dry, says better what falls)
    const code = at(h, 'weather_code', i) ?? 3, next = at(h, 'weather_code', n) ?? code, [sky, label] = skyOf(rain && code < 51 ? next : code, rain, at(h, 'is_day', i) !== 0, at(h, 'cloud_cover', i) ?? undefined, temp);
    return [{ time: timeAt(zone, t * 1000), at: iso(t * 1000), temp: tenth(temp), rain, mm: tenth(mm), ...(chance === null ? {} : { chance }), wind: Math.round(at(h, 'wind_speed_10m', i) ?? 0), ...opt('gust', gust), ...opt('dir', at(h, 'wind_direction_10m', i)), ...opt('feels', at(h, 'apparent_temperature', i), tenth), ...opt('uv', at(h, 'uv_index', i), tenth), ...opt('cloud', at(h, 'cloud_cover', i)), ...opt('see', at(h, 'visibility', i), (m) => m < 10_000 ? tenth(m / 1000) : Math.round(m / 1000)), sky, label }];
  });
  if (!hours.length) throw new Refused('source_down', 'The forecast isn’t answering. Try again in a few minutes.');
  // (its most in a day is the most of that day's hours, so it isn't asked for as well)
  const strongest = (date: string) => { const all = hours.flatMap((x) => x.uv !== undefined && dayAt(zone, Date.parse(x.at)) === date ? [x.uv] : []); return all.length ? Math.max(...all) : null; };
  const days = (Array.isArray(d?.time) ? d.time as unknown[] : []).flatMap((s, i): Fcast['days'] => {
    const t = num(s), high = at(d, 'temperature_2m_max', i), low = at(d, 'temperature_2m_min', i); if (t === null || high === null || low === null) return [];
    // (midday, so that a clock change can't put it on the day before)
    const date = dayAt(zone, t * 1000 + DAY / 2), mm = tenth(at(d, 'precipitation_sum', i) ?? 0), chance = at(d, 'precipitation_probability_max', i), up = at(d, 'sunrise', i), down = at(d, 'sunset', i);
    const waking = wakingOf(hours, zone, date), wet = waking.filter((x) => x.rain), [of] = skyOf(at(d, 'weather_code', i) ?? 3, waking.length > 8 ? wet.length > 0 : mm >= 1, true), sky = wet.length && waking.length > 8 && of !== 'storm' ? what(wet) : of;
    return [{ date, high: tenth(high), low: tenth(low), mm, ...(chance === null ? {} : { chance }), wind: Math.round(at(d, 'wind_speed_10m_max', i) ?? 0), sky, ...(up ? { sunrise: iso(up * 1000) } : {}), ...(down ? { sunset: iso(down * 1000) } : {}), say: waking.length > 8 ? sayRain(waking, 'all day') : mm >= 1 ? `Some ${sky === 'snow' ? 'snow' : 'rain'}.` : 'Mostly dry.',
      ...opt('gust', at(d, 'wind_gusts_10m_max', i)), ...opt('dir', at(d, 'wind_direction_10m_dominant', i)), ...opt('uv', strongest(date), tenth), ...opt('sun', at(d, 'sunshine_duration', i), (s) => Math.round(s / 60)) }];
  });
  // (as with an hour's: what's given for 17:15 fell from 17:00)
  const quarters = Array.isArray(m?.time) ? m.time as unknown[] : [], soon = quarters.flatMap((s, i): Fcast['soon'] => { const t = num(s), mm = at(m, 'precipitation', i + 1), code = at(m, 'weather_code', i + 1) ?? 0; return t === null || mm === null ? [] : [{ at: iso(t * 1000), time: timeAt(zone, t * 1000), mm: Math.round(mm * 100) / 100, ...(CODES[code]?.[0] === 'snow' ? { snow: true } : {}) }]; });
  const i = Math.max(0, hours.findIndex((x) => Date.parse(x.at) + HOUR > now)), base = hours[i]!, temp = at({ v: [c?.temperature_2m] }, 'v', 0), mm = num(c?.precipitation) ?? 0, [sky, label] = skyOf(num(c?.weather_code) ?? 3, mm > 0, num(c?.is_day) !== 0, num(c?.cloud_cover) ?? undefined);
  const raw = times.findIndex((s) => (num(s) ?? 0) * 1000 + HOUR > now), p0 = at(h, 'pressure_msl', raw), p1 = at(h, 'pressure_msl', raw + 12), was = at(h, 'pressure_msl', raw - 3);
  const more = { ...opt('gust', num(c?.wind_gusts_10m) ?? base.gust ?? null), ...opt('dir', num(c?.wind_direction_10m) ?? base.dir ?? null), ...opt('humidity', num(c?.relative_humidity_2m)), ...opt('dew', num(c?.dew_point_2m), tenth), ...opt('pressure', num(c?.pressure_msl) ?? p0), ...opt('trend', p0 === null || was === null ? null : p0 - was, tenth), ...opt('visibility', num(c?.visibility)), ...opt('uv', num(c?.uv_index) ?? base.uv ?? null, tenth) };
  return { zone, updated: now, ...opt('height', num(j.elevation)), hours, soon, days, now: temp === null ? { temp: base.temp, feels: base.feels ?? base.temp, wind: base.wind, sky: base.sky, label: base.label, ...more } : { temp: tenth(temp), feels: tenth(num(c?.apparent_temperature) ?? temp), wind: Math.round(num(c?.wind_speed_10m) ?? 0), sky, label, ...more },
    signs: { pressure: p0 === null || p1 === null ? null : Math.round(p1 - p0), wind: at(h, 'wind_direction_10m', raw), later: at(h, 'wind_direction_10m', raw + 12), cape: Math.max(0, ...Array.from({ length: 12 }, (_, k) => at(h, 'cape', raw + k) ?? 0)) } };
}
/** Where something is, to a few kilometres: all that's ever said outside. */
export const cellOf = (spot: { lat: number; lon: number }) => { const cell = (v: number) => (Math.round(v / .05) * .05).toFixed(2); return { lat: cell(spot.lat), lon: cell(spot.lon) }; };
/** The hours known by the quarter, from now on: one with a wet quarter still in it is wet, and one with none isn't. What's said of now and
 *  of the day follows them, so that nothing says rain while the next few hours, which are told by the quarter, say none, or the other way round. */
function byQuarter(f: Forecast, now: number): Forecast {
  const left = f.soon.filter((s) => Date.parse(s.at) + QUARTER > now); if (!left.length) return f; const told = new Set(left.map((s) => dayAt(f.zone, Date.parse(s.at))));
  const dry = (sky: Sky, label: string): [Sky, string] => sky === 'rain' || sky === 'snow' ? ['cloud', 'Overcast'] : [sky, label];
  const hours = f.hours.map((h): Hour => {
    const t = Date.parse(h.at), its = left.filter((s) => { const q = Date.parse(s.at); return q >= t && q < t + HOUR; }), falls = its.filter((s) => s.mm >= FALLS), rain = falls.length > 0 || (h.rain && its.length < Math.ceil((t + HOUR - Math.max(t, now)) / QUARTER)); if (!its.length || rain === h.rain) return h;
    const [sky, label]: [Sky, string] = !rain ? dry(h.sky, h.label) : FALLING.has(h.sky) ? [h.sky, h.label] : falls[0]!.snow ? ['snow', 'Light snow'] : ['rain', 'Light rain']; return { ...h, rain, sky, label, mm: rain ? Math.max(h.mm, tenth(its.reduce((n, s) => n + s.mm, 0))) : h.mm };
  });
  const here = left.find((s) => Date.parse(s.at) <= now), [sky, label] = here && here.mm < FALLS ? dry(f.now.sky, f.now.label) : [f.now.sky, f.now.label];
  return { ...f, hours, soon: left, now: { ...f.now, sky, label }, days: f.days.map((d) => { const waking = told.has(d.date) ? wakingOf(hours, f.zone, d.date) : [], wet = waking.filter((h) => h.rain); return waking.length > 8 ? { ...d, say: sayRain(waking, 'all day', left), sky: d.sky === 'storm' ? d.sky : wet.length ? what(wet) : dry(d.sky, '')[0] } : d; }) };
}
/* ---- putting it right, by how it's been (record.ts) ---- */
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), recordKey = (spot: { lat: number; lon: number }) => { const { lat, lon } = cellOf(spot); return `record:${lat},${lon}`; };
/** Whether any of it would show. */
export const needed = (by: By) => Math.abs(by.wind - 1) >= .01 || by.temp.some((x) => Math.abs(x) >= .05);
/** How long the record there stands before it's worked out afresh, and how long after that it still does, if nobody has looked. */
export const RECORD = { fresh: 12 * HOUR, stale: 7 * DAY };
/** What it usually gets wrong here, from what's kept: a forecast never waits for it to be worked out. */
async function usuallyWrong(db: D1Database, spot: { lat: number; lon: number }, now: number): Promise<By | null> {
  try { const v = await db.prepare('SELECT value FROM cache WHERE key = ?1 AND until > ?2').bind(recordKey(spot), now).first<string>('value'); return v ? (JSON.parse(v) as { by?: By } | null)?.by ?? null : null; } catch (e) { broke('weather:record', e); return null; }
}
/** Now, every hour of today and after, by what's usually wrong at that time of day; and the days as their warmest and coldest hours went. What the source gives for now is its forecast's too, so it's
 *  as wrong. Gusts are left as they're forecast, as nothing's known of how wrong those are, but never under the wind. Pure. */
export function corrected(f: Forecast, by: By, now: number): Forecast {
  if (!needed(by)) return f; const today = dayAt(f.zone, now), less = (time: string) => by.temp[Math.floor(Number(time.slice(0, 2)) / 3)]!, gusty = (x: { wind: number; gust?: number }) => { const wind = Math.round(x.wind * by.wind); return { wind, ...x.gust === undefined ? {} : { gust: Math.max(x.gust, wind) } }; };
  const hours = f.hours.map((h) => { if (dayAt(f.zone, Date.parse(h.at)) < today) return h; const off = less(h.time); return { ...h, temp: tenth(h.temp - off), ...gusty(h), ...h.feels === undefined ? {} : { feels: tenth(h.feels - off) } }; });
  const days = new Map<string, [was: number[], is: number[]]>(); f.hours.forEach((h, i) => { const d = dayAt(f.zone, Date.parse(h.at)), x = days.get(d) ?? [[], []]; x[0].push(h.temp); x[1].push(hours[i]!.temp); days.set(d, x); });
  const off = less(timeAt(f.zone, now)), temp = tenth(f.now.temp - off), its = { ...f.now, temp, feels: tenth(f.now.feels - off), ...gusty(f.now), ...f.now.dew === undefined ? {} : { dew: Math.min(f.now.dew, temp) } };
  return { ...f, corrected: true, plain: Object.fromEntries(f.days.map((d) => [d.date, d.high])), now: its, hours, days: f.days.map((d) => { const x = days.get(d.date); if (!x || d.date < today) return d; const [was, is] = x; return { ...d, high: tenth(d.high + Math.max(...is) - Math.max(...was)), low: tenth(d.low + Math.min(...is) - Math.min(...was)), ...gusty(d) }; }) };
}
/** What the models say of each day, put right by as much as its high was. */
export const sureOf = (f: Forecast, d: Fcast['days'][number], sure?: Record<string, Sure>): Fcast['days'][number] => { const s = sure?.[d.date], by = d.high - (f.plain?.[d.date] ?? d.high); return s ? { ...d, sure: { ...s, high: s.high.map((x) => tenth(x + by)) as Sure['high'] } } : d; };
/** What a day looked like when a forecast was fetched, for saying what's changed since. */
export interface Then { at: number; days: Pick<Forecast['days'][number], 'date' | 'high' | 'mm' | 'chance'>[] }
/** The first forecast of each half day is kept as it was, for three days. Past a week off it changes every time, so that much isn't. */
const halfDay = (cell: { lat: string; lon: string }, at: number) => `was:${cell.lat},${cell.lon}:${new Date(at).toISOString().slice(0, 10)}:${Math.floor(at % DAY / (12 * HOUR))}`;
async function keepAsWas(db: D1Database, cell: { lat: string; lon: string }, f: Forecast): Promise<void> {
  const today = dayAt(f.zone, f.updated), then: Then = { at: f.updated, days: f.days.filter((d) => d.date >= today).slice(0, 9).map(({ date, high, mm, chance }) => ({ date, high, mm, chance })) };
  await db.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO NOTHING').bind(halfDay(cell, f.updated), JSON.stringify(then), f.updated + 3 * DAY).run();
}
/** The forecast there as it was nearest a day ago: twelve hours ago at the least, and a day and a half at the most. */
export async function asItWas(db: D1Database, spot: { lat: number; lon: number }, now: number): Promise<Then | null> {
  const cell = cellOf(spot), keys = [12, 24, 36].map((h) => halfDay(cell, now - h * HOUR)), { results } = await db.prepare('SELECT value FROM cache WHERE key IN (SELECT value FROM json_each(?1)) AND until > ?2').bind(JSON.stringify(keys), now).all<{ value: string }>();
  const off = (t: Then) => Math.abs(now - t.at - DAY); return results.map((r) => JSON.parse(r.value) as Then).filter((t) => off(t) <= 12 * HOUR).sort((a, b) => off(a) - off(b))[0] ?? null;
}
/** Fresh for half an hour, and what's kept will do for a day while the source is down. Up to three hours old it's shown at once; past that it's old, and whoever shows it says so. */
const FRESH = 30 * MIN, STALE = DAY; export const OLD = 3 * HOUR;
type Cell = ReturnType<typeof cellOf>; const keptAt = ({ lat, lon }: Cell) => `wx3:${lat},${lon}`;
async function fetched(env: Env, cell: Cell, now: number, purse: Purse, o: { again?: number; most?: number }): Promise<Forecast> {
  const f = shape(await ask(env.DB, `${(env as WeatherEnv).FORECAST_URL ?? 'https://api.open-meteo.com'}/v1/forecast?latitude=${cell.lat}&longitude=${cell.lon}&current=${FIELDS.current}&hourly=${FIELDS.hourly}&daily=${FIELDS.daily}&minutely_15=${FIELDS.soon}&forecast_minutely_15=20&past_days=1&forecast_days=16&timezone=auto&timeformat=unixtime&wind_speed_unit=kmh`, purse, { cost: 5, ...o }), now); await keepAsWas(env.DB, cell, f); return f;
}
/** Everything known about a spot's weather: yesterday, today and the next fifteen days. `purse`: whose allowance it's asked from. `like`: where what's usually wrong is taken from, when it isn't there.
 *  `later`: somebody's waiting for it, so what's kept is given at once and renewed after them. Without it, it's InFlite deciding something by itself, which waits for a fresh one. */
export async function forecast(env: Env, spot: { lat: number; lon: number }, now: number, purse: Purse, { like = spot, later }: { like?: { lat: number; lon: number }; later?: Later | undefined } = {}): Promise<Forecast> {
  const cell = cellOf(spot); if (later && kindOf(purse) === 'held') later(lookedAt(env.DB, cell, now));
  const [f, wrong] = await Promise.all([kept(env.DB, keptAt(cell), now, FRESH, STALE, () => fetched(env, cell, now, purse, { again: AGAIN }), later && { young: OLD, later }), usuallyWrong(env.DB, like, now)]);
  return byQuarter(wrong ? corrected(f, wrong, now) : f, now);
}
/** When it was worked out, if that's long enough ago to say so. */
export const oldSince = (f: Forecast, now: number) => now - f.updated > OLD ? iso(f.updated) : undefined;
/** Somebody's home, or a place they've saved, was looked at: it's renewed ahead for two days after. Which place it is, to a few kilometres, and never whose. */
const lookedAt = (db: D1Database, { lat, lon }: Cell, now: number): Promise<unknown> => db.prepare('INSERT INTO cache (key, value, until) VALUES (?1, 1, ?2) ON CONFLICT (key) DO UPDATE SET until = ?2 WHERE until < ?3').bind(`looked:${lat},${lon}`, now + 2 * DAY, now + 2 * DAY - 6 * HOUR).run().catch((e: unknown) => broke('weather:looked', e));
/** Every ten minutes: renews what's about to be out of date where people have been looking, so that nobody waits for it. Not in the night there, nor past its share of the day's allowance, and it stops at the first that can't be had. */
export async function renewAhead(env: Env, now: number): Promise<{ renewed: number; left: number }> {
  const { results } = await env.DB.prepare("SELECT substr(l.key, 8) AS cell, w.until AS until, w.value ->> 'zone' AS zone FROM cache l LEFT JOIN cache w ON w.key = 'wx3:' || substr(l.key, 8) WHERE l.key >= 'looked:' AND l.key < 'looked;' AND l.until > ?1 ORDER BY w.until LIMIT 100").bind(now).all<{ cell: string; until: number | null; zone: string | null }>();
  const due = results.filter((r) => { const hour = r.zone && Number(timeAt(r.zone, now).slice(0, 2)); return (r.until ?? 0) - STALE - 2 * MIN <= now && !(typeof hour === 'number' && (hour < 5 || hour > 22)); }); let renewed = 0;
  const one = async ({ cell }: { cell: string }) => { const [lat, lon] = cell.split(',') as [string, string], at = { lat, lon }; try { await keep(env.DB, keptAt(at), await fetched(env, at, now, 'in', { most: AHEAD }), now, FRESH + STALE); renewed++; return true; } catch (e) { if (!(e instanceof Refused)) broke('weather:ahead', e); return false; } };
  // (the first goes alone, so that a source that's down is asked once and not of everywhere)
  for (let i = 0, n = 1; i < due.length; i += n, n = 4) if (!(await Promise.all(due.slice(i, i + n).map(one))).every(Boolean)) break; return { renewed, left: due.length - renewed };
}
/** The forecast as it is at this moment, with one story for now and for the hour it's in. What was measured stands until the
 *  clock is in a later hour, and then it's what that hour says. Rain that's still to come this hour is said to be coming. */
export function atNow(f: Forecast, now: number): Forecast {
  const h = hourAt(f, now); if (!h) return f; const quarter = f.soon.find((s) => { const t = Date.parse(s.at); return t <= now && now < t + QUARTER; }), label = h.rain && quarter && quarter.mm < FALLS ? `${h.label} soon` : h.label;
  if (Date.parse(h.at) > f.updated) return { ...f, now: { temp: h.temp, feels: h.feels ?? h.temp, wind: h.wind, sky: h.sky, label, ...(h.gust === undefined ? {} : { gust: h.gust }), ...(h.dir === undefined ? {} : { dir: h.dir }) } };
  const falls = FALLING.has(f.now.sky), top = h.rain && !falls ? { ...f.now, sky: h.sky, label } : f.now;
  return { ...f, now: top, hours: f.hours.map((x) => x !== h ? x : { ...h, temp: top.temp, sky: top.sky, label: top.label, rain: h.rain || falls }) };
}
export const hourAt = (f: Forecast, when: number): Hour | null => f.hours.find((h) => { const t = Date.parse(h.at); return t <= when && when < t + HOUR; }) ?? null;

/** Why, from what the forecast itself has: the pressure, the wind and how unsettled the air is. */
export function why(f: Forecast, o?: UnitsKept): string | undefined {
  const { pressure, wind, later, cape } = f.signs, from = (d: number) => ['northerly', 'north-easterly', 'easterly', 'south-easterly', 'southerly', 'south-westerly', 'westerly', 'north-westerly'][Math.round(d / 45) % 8]!, out: string[] = [];
  if (pressure !== null) out.push(pressure <= -4 ? `Pressure is falling (${pressed(-pressure, o)} over the next twelve hours), which brings unsettled weather in.` : pressure >= 4 ? `Pressure is rising (${pressed(pressure, o)} over the next twelve hours), which settles things down.` : 'Pressure is steady, so expect little change.');
  if (wind !== null && later !== null) { const turn = Math.abs((later - wind + 540) % 360 - 180); out.push(turn >= 60 ? `The wind turns from ${from(wind)} to ${from(later)}.` : `The wind stays ${from(wind)}.`); }
  if (cape >= 800) out.push('The air is unstable enough for thunder.');
  return out.length ? out.join(' ') : undefined;
}

/* ---- what's beside the forecast: each from its own source, and none worth waiting long for ---- */
/** Signed out, these are the first to go: the forecast itself carries on for as long as there's any left. */
export const canWait = (purse: Purse) => purse === 'out' ? { most: BESIDE } : {};
/** The big models, asked separately, to see whether they agree. */
const MODELS = ['ecmwf_ifs', 'ukmo_seamless', 'gfs_seamless', 'icon_seamless', 'meteofrance_seamless', 'gem_seamless', 'ecmwf_aifs025_single'];
type Sure = NonNullable<Fcast['days'][number]['sure']>;
/** How far the models agree on each day: on how warm it gets, and on whether it rains. The further off, the less that's worth. */
export function agree(j: Record<string, unknown>): Record<string, Sure> {
  const d = j.daily as Column, zone = typeof j.timezone === 'string' && isZone(j.timezone) ? j.timezone : 'UTC', out: Record<string, Sure> = {};
  (Array.isArray(d?.time) ? d.time as unknown[] : []).forEach((s, i) => {
    const t = num(s), said = MODELS.flatMap((m) => { const high = at(d, `temperature_2m_max_${m}`, i), mm = at(d, `precipitation_sum_${m}`, i); return high === null || mm === null ? [] : [{ high, wet: mm >= 1 }]; }); if (t === null || said.length < 3) return;
    const highs = said.map((x) => x.high), low = Math.min(...highs), top = Math.max(...highs), wet = said.filter((x) => x.wet).length, score = 100 - Math.max(0, top - low - 1.5) * 8 - (1 - Math.abs(2 * wet / said.length - 1)) * 30 - i * 2;
    out[dayAt(zone, t * 1000 + DAY / 2)] = { level: score >= 70 ? 'high' : score >= 45 ? 'medium' : 'low', models: said.length, wet, high: [tenth(low), tenth(top)] };
  }); return out;
}
const models = (env: Env, spot: Spot, now: number, purse: Purse) => { const { lat, lon } = cellOf(spot); return kept(env.DB, `agree:${lat},${lon}`, now, 3 * HOUR, 9 * HOUR, async () => agree(await ask(env.DB, `${(env as WeatherEnv).FORECAST_URL ?? 'https://api.open-meteo.com'}/v1/forecast?latitude=${lat}&longitude=${lon}&models=${MODELS.join(',')}&daily=temperature_2m_max,precipitation_sum&forecast_days=10&timezone=auto&timeformat=unixtime`, purse, { cost: 2, ...canWait(purse) }))); };

/** Grains in a cubic metre from which each kind of pollen is moderate, high and very high. */
const POLLEN: Record<string, [string, number, number, number]> = { grass_pollen: ['Grass', 30, 80, 200], birch_pollen: ['Birch', 20, 100, 400], alder_pollen: ['Alder', 20, 100, 400], olive_pollen: ['Olive', 20, 100, 400], ragweed_pollen: ['Ragweed', 10, 50, 200], mugwort_pollen: ['Mugwort', 10, 50, 200] };
/** The air now, and the worst pollen of the next twelve hours. Pollen is only known in Europe, and in season. */
export function airOf(j: Record<string, unknown>, now: number): Fcast['air'] {
  const c = j.current as Column, h = j.hourly as Column, index = num(c?.european_aqi); if (index === null) return null; const times = Array.isArray(h?.time) ? h.time as unknown[] : [], next = times.flatMap((s, i) => { const t = (num(s) ?? 0) * 1000; return t + HOUR > now && t < now + 12 * HOUR ? [i] : []; });
  const all = Object.entries(POLLEN).flatMap(([k, [kind, ...from]]) => { const most = next.map((i) => at(h, k, i)).filter((v) => v !== null); if (!most.length) return []; const v = Math.max(...most); return [{ kind, n: from.filter((x) => v >= x).length, v }]; }).sort((a, b) => b.n - a.n || b.v - a.v), worst = all[0];
  return { index: Math.round(index), ...opt('fine', num(c?.pm2_5)), pollen: worst ? { kind: worst.kind, level: (['low', 'moderate', 'high', 'very high'] as const)[worst.n]! } : null };
}
const air = (env: Env, spot: Spot, now: number, purse: Purse) => { const { lat, lon } = cellOf(spot); return kept(env.DB, `air:${lat},${lon}`, now, HOUR, 6 * HOUR, async () => airOf(await ask(env.DB, `${(env as WeatherEnv).AIR_URL ?? 'https://air-quality-api.open-meteo.com'}/v1/air-quality?latitude=${lat}&longitude=${lon}&current=european_aqi,pm2_5&hourly=${Object.keys(POLLEN).join(',')}&forecast_days=2&timezone=auto&timeformat=unixtime`, purse, canWait(purse)), now)); };

/** Km from one to the other. */
export const apart = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => { const r = Math.PI / 180; return 12742 * Math.asin(Math.sqrt(Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2)); };
/** The nearest sea, when it's within 30 km: how warm, how high, and its next high and low waters, found from the hours either side. */
export function seaOf(j: Record<string, unknown>, spot: { lat: number; lon: number }, now: number): Fcast['sea'] {
  const h = j.hourly as Column, lat = num(j.latitude), lon = num(j.longitude), times = Array.isArray(h?.time) ? (h.time as unknown[]).map((s) => (num(s) ?? 0) * 1000) : []; if (lat === null || lon === null || !times.length) return null; const km = apart(spot, { lat, lon }); if (km > 30) return null;
  const i = Math.max(0, times.findIndex((t) => t + HOUR > now)), temp = at(h, 'sea_surface_temperature', i), wave = at(h, 'wave_height', i); if (temp === null && wave === null) return null;
  const tides = times.flatMap((t, k) => { const a = at(h, 'sea_level_height_msl', k - 1), b = at(h, 'sea_level_height_msl', k), c = at(h, 'sea_level_height_msl', k + 1); if (a === null || b === null || c === null) return []; const high = b > a && b >= c; if (!high && !(b < a && b <= c)) return [];
    // (the top or the foot of the curve through the three, to the quarter hour it's good for)
    const bend = a - 2 * b + c, off = bend ? Math.max(-.5, Math.min(.5, (a - c) / (2 * bend))) : 0; return [{ at: iso(t + Math.round(off * 4) * 15 * MIN), high }]; });
  return { km: Math.round(km), ...opt('temp', temp, tenth), ...opt('wave', wave, tenth), tides };
}
/** How warm the sea is and how high, by the hour: ms, °C and m. For a swim or a sail, which aren't always now. */
export type Water = [at: number, temp: number | null, wave: number | null][];
const watered = (j: Record<string, unknown>): Water => { const h = j.hourly as Column; return (Array.isArray(h?.time) ? h.time as unknown[] : []).flatMap((s, i): Water => { const t = num(s), temp = at(h, 'sea_surface_temperature', i), wave = at(h, 'wave_height', i); return t === null || (temp === null && wave === null) ? [] : [[t * 1000, temp, wave]]; }); };
/** The sea near a spot, now and by the hour; null inland. */
export async function shore(env: Env, spot: { lat: number; lon: number }, now: number, purse: Purse): Promise<{ sea: NonNullable<Fcast['sea']>; hours: Water } | null> {
  const { lat, lon } = cellOf(spot), s = await kept(env.DB, `sea2:${lat},${lon}`, now, 3 * HOUR, 9 * HOUR, async () => { const j = await ask(env.DB, `${(env as WeatherEnv).SEA_URL ?? 'https://marine-api.open-meteo.com'}/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,sea_surface_temperature,sea_level_height_msl&forecast_days=4&timezone=auto&timeformat=unixtime&cell_selection=sea`, purse, { none: true, ...canWait(purse) }), near = seaOf(j, spot, now); return near && { sea: near, hours: watered(j) }; });
  return s && { ...s, sea: { ...s.sea, tides: s.sea.tides.filter((x) => Date.parse(x.at) > now).slice(0, 4) } };
}
/** What drying the washing, the stars and a sunset need to know, by the hour from `from`: how thirsty the air is (kPa), the cloud at each height (%), how far you can see (m) and the sun in it (s). */
export interface Finer { from: number; thirst: (number | null)[]; cloud: (number | null)[]; low: (number | null)[]; mid: (number | null)[]; high: (number | null)[]; seen: (number | null)[]; sun: (number | null)[] }
export async function finer(env: Env, spot: { lat: number; lon: number }, now: number, purse: Purse): Promise<Finer> {
  const { lat, lon } = cellOf(spot);
  return kept(env.DB, `wx-more:${lat},${lon}`, now, 3 * HOUR, 6 * HOUR, async () => {
    const h = (await ask(env.DB, `${(env as WeatherEnv).FORECAST_URL ?? 'https://api.open-meteo.com'}/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=vapour_pressure_deficit,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,sunshine_duration&forecast_days=7&timezone=auto&timeformat=unixtime`, purse)).hourly as Column;
    const times = Array.isArray(h?.time) ? h.time as unknown[] : [], from = num(times[0]), all = (k: string, on = 0) => times.map((_, i) => at(h, k, i + on)); if (from === null) throw new Refused('source_down', 'The forecast isn’t answering. Try again in a few minutes.');
    // (the sun, like rain, is given for the hour before)
    return { from: from * 1000, thirst: all('vapour_pressure_deficit'), cloud: all('cloud_cover'), low: all('cloud_cover_low'), mid: all('cloud_cover_mid'), high: all('cloud_cover_high'), seen: all('visibility'), sun: all('sunshine_duration', 1) };
  });
}
/** Something beside the forecast, if it comes in time. Late, it's kept for whoever asks next; `undefined` says it isn't known. */
export function beside<T>(c: Pick<Context<'weather.get', Env>, 'later'>, p: Promise<T>, ms = 2500): Promise<T | undefined> {
  const mine = p.catch(() => undefined); c.later(mine); let t: ReturnType<typeof setTimeout>;
  return Promise.race([mine, new Promise<undefined>((ok) => { t = setTimeout(ok, ms, undefined); })]).finally(() => clearTimeout(t));
}
/** All that's beside the forecast, and the names of what couldn't be had. */
export async function around(c: Pick<Context<'weather.get', Env>, 'env' | 'later'>, spot: Spot, now: number, purse: Purse): Promise<{ sure?: Record<string, Sure> } & Pick<Fcast, 'air' | 'sea' | 'missing'>> {
  const [sure, breathe, water] = await Promise.all([beside(c, models(c.env, spot, now, purse)), beside(c, air(c.env, spot, now, purse)), beside(c, shore(c.env, spot, now, purse))]);
  return { ...(sure ? { sure } : {}), air: breathe ?? null, sea: water?.sea ?? null, missing: ([['models', sure], ['air', breathe], ['sea', water]] as const).flatMap(([k, v]) => v === undefined ? [k] : []) };
}
