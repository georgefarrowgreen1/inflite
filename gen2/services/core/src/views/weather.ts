// The forecast, for a place or for home. Open-Meteo's, asked by the server and kept for half an hour for each place (to
// a few kilometres), so that a day, an item, a rule and the weather screen all tell one story. The first generation has no
// forecast route of its own; what it does have, and is asked for, is the official warnings and a person's saved places.
import { Refused, type Actor, type AnswerOf, type ItemData } from '@inflite/contract';
import { gen1Json, iso, notYet, type Context } from '@inflite/server';
import type { Env } from '../env.ts';
import { visible } from '../spaces.ts';
import { cap, deg } from './say.ts';
import { DAY, HOUR, MIN, dayAt, isZone, timeAt } from './when.ts';

type Fcast = AnswerOf<'weather.get'>;
export type Hour = Fcast['hours'][number]; export type Sky = Hour['sky'];
export interface Spot { lat: number; lon: number; label: string }
/** Where forecasts and place names come from, for tests and for staging. */
type WeatherEnv = Env & { FORECAST_URL?: string; PLACES_URL?: string; AIR_URL?: string; SEA_URL?: string };
export const CREDIT = 'Weather by Open-Meteo.com';

/* ---- keeping ---- */
/** Kept for `fresh` ms. After that it's asked for again, but what was kept will still do, for `stale` ms, while the source is down. */
async function kept<T>(db: D1Database, key: string, now: number, fresh: number, stale: number, get: () => Promise<T>): Promise<T> {
  const had = await db.prepare('SELECT value, until FROM cache WHERE key = ?1 AND until > ?2').bind(key, now).first<{ value: string; until: number }>();
  if (had && had.until - stale > now) return JSON.parse(had.value) as T;
  let v: T; try { v = await get(); } catch (e) { if (had) return JSON.parse(had.value) as T; throw e; }
  await db.batch([db.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2, until = ?3').bind(key, JSON.stringify(v), now + fresh + stale), db.prepare('DELETE FROM cache WHERE until < ?1').bind(now)]);
  return v;
}
/** `none`: a 400 is its way of saying that it has nothing for that spot. */
async function ask(url: string, none = false): Promise<Record<string, unknown>> {
  try { const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) }); if (none && r.status === 400) return {}; if (r.ok) { const j = await r.json(); if (j && typeof j === 'object') return j as Record<string, unknown>; } } catch { /* said below */ }
  throw new Refused('source_down', 'The forecast isn’t answering. Try again in a few minutes.');
}

/* ---- the weather in words ---- */
const CODES: Record<number, [Sky, string]> = { 0: ['sun', 'Clear'], 1: ['sun', 'Mostly clear'], 2: ['part', 'Partly cloudy'], 3: ['cloud', 'Overcast'], 45: ['fog', 'Fog'], 48: ['fog', 'Freezing fog'], 51: ['rain', 'Light drizzle'], 53: ['rain', 'Drizzle'], 55: ['rain', 'Heavy drizzle'], 56: ['rain', 'Freezing drizzle'], 57: ['rain', 'Freezing drizzle'],
  61: ['rain', 'Light rain'], 63: ['rain', 'Rain'], 65: ['rain', 'Heavy rain'], 66: ['rain', 'Freezing rain'], 67: ['rain', 'Freezing rain'], 71: ['snow', 'Light snow'], 73: ['snow', 'Snow'], 75: ['snow', 'Heavy snow'], 77: ['snow', 'Snow grains'], 80: ['rain', 'Light showers'], 81: ['rain', 'Showers'], 82: ['rain', 'Heavy showers'], 85: ['snow', 'Snow showers'], 86: ['snow', 'Heavy snow showers'], 95: ['storm', 'Thunderstorms'], 96: ['storm', 'Thunderstorms with hail'], 99: ['storm', 'Thunderstorms with hail'] };
/** Enough in an hour to get you wet, and in a quarter of one, which is as little as the app says rain for (app/src/parts/sky.ts). */
const WET = .2, FALLS = .05, QUARTER = 15 * MIN; type Soon = Fcast['soon'];
const FALLING = new Set<Sky>(['rain', 'snow', 'storm']);
/** One sky for an hour: what falls in it decides, so that an hour marked dry never says rain. */
function skyOf(code: number, wet: boolean, day: boolean, cloud?: number, temp = 5): [Sky, string] {
  let [sky, label] = CODES[code] ?? ['cloud', 'Cloudy']; const falls = sky === 'rain' || sky === 'snow' || sky === 'storm';
  if (wet && !falls) [sky, label] = temp < .5 ? ['snow', 'Light snow'] : ['rain', 'Light rain']; else if (!wet && falls && sky !== 'storm') [sky, label] = (cloud ?? 100) < 70 ? ['part', 'Partly cloudy'] : ['cloud', 'Overcast'];
  return sky === 'sun' && !day ? ['moon', label] : [sky, label];
}
const what = (hours: Hour[]) => hours.some((h) => h.sky === 'snow') ? 'snow' : 'rain';
/** When it falls in a wet hour. Where that's known by the quarter (`soon`, from the one it is now) it's only the wet ones, and what's before or after those known goes with the nearest. */
function falling(h: Hour, soon: Soon): { from: number; to: number; exact: boolean }[] {
  const t = Date.parse(h.at), its = soon.map((s) => ({ at: Date.parse(s.at), wet: s.mm >= FALLS })).filter((s) => s.at >= t && s.at < t + HOUR), last = its[its.length - 1]; if (!last) return [{ from: t, to: t + HOUR, exact: false }];
  const out = its.filter((s) => s.wet).map((s) => ({ from: s === its[0] ? t : s.at, to: s === last ? t + HOUR : s.at + QUARTER, exact: true })), known = last.at + QUARTER;
  return out.length ? out : [{ from: known < t + HOUR ? known : t, to: t + HOUR, exact: false }];
}
/** Runs of wet hours. A dry hour between two showers doesn't end them; nor, where it's known by the quarter, does a dry quarter. */
export function spells(hours: Hour[], soon: Soon = []): { from: number; to: number; hours: Hour[] }[] {
  const out: { from: number; to: number; exact: boolean; hours: Hour[] }[] = [];
  for (const h of hours) if (h.rain) for (const x of falling(h, soon)) { const last = out[out.length - 1]; if (last && x.from - last.to <= (x.exact && last.exact ? QUARTER : HOUR)) { last.to = x.to; last.exact = x.exact; if (!last.hours.includes(h)) last.hours.push(h); } else out.push({ ...x, hours: [h] }); }
  return out;
}
/** What the clocks there say at any moment of these hours: the hour it's in, and the minutes since. */
function timeOf(hours: Hour[], at: number): string { const h = hours.findLast((x) => Date.parse(x.at) <= at) ?? hours[0]!, [a, b] = h.time.split(':').map(Number) as [number, number], m = a * 60 + b + Math.round((at - Date.parse(h.at)) / 60e3); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
/** "Dry until 17:00, then rain." `rest` is what's being talked about: "all day", "tonight". */
function sayRain(hours: Hour[], rest: string, soon: Soon = []): string {
  const wet = spells(hours, soon), a = wet[0], end = Date.parse(hours[hours.length - 1]!.at) + HOUR; if (!a) return `Dry ${rest}.`;
  const w = what(a.hours), from = timeOf(hours, a.from), until = a.to < end ? timeOf(hours, a.to) : undefined, now = a.from <= Date.parse(hours[0]!.at);
  if (wet.length > 2 || (wet.length === 2 && now)) return `${cap(w)} on and off${now ? '' : ` from ${from}`}.`;
  if (now) return until ? `${cap(w)} until ${until}.` : `${cap(w)} ${rest}.`;
  return until ? `${cap(w)} from ${from} to ${until}.` : `Dry until ${from}, then ${w}.`;
}
/** What the sentences are said in. Every number stays in °C and km/h. */
export interface Said { temp: 'c' | 'f'; speed: 'kmh' | 'mph' | 'ms' | 'kn' }
const METRIC: Said = { temp: 'c', speed: 'kmh' }, SPEEDS: Record<Said['speed'], [number, string]> = { kmh: [1, 'km/h'], mph: [.621371, 'mph'], ms: [1 / 3.6, 'm/s'], kn: [.539957, 'knots'] };
/** "Dry until 17:00, then rain. High 12°." `whole`: this is all of a day, not what's left of one. */
export function sayHours(hours: Hour[], whole: boolean, o: Said = METRIC, soon: Soon = []): string {
  if (!hours.length) return ''; const late = !whole && Number(hours[0]!.time.slice(0, 2)) >= 17, temps = hours.map((h) => o.temp === 'f' ? h.temp * 1.8 + 32 : h.temp), gust = Math.max(...hours.map((h) => h.gust ?? 0)), [by, unit] = SPEEDS[o.speed];
  return `${sayRain(hours, whole ? 'all day' : late ? 'tonight' : 'for the rest of the day', soon)} ${late ? `Down to ${deg(Math.min(...temps))}` : `High ${deg(Math.max(...temps))}`}.${gust >= 60 ? ` Gusts of ${Math.round(gust * by)} ${unit}.` : ''}`;
}
/** What the weather means for something outdoors: "Rain from 17:00", "Dry until 14:00", or nothing when it isn't known. */
export function outdoors(hours: Hour[], starts: number, ends: number): { say: string; rain: boolean } | null {
  const over = (h: Hour) => { const t = Date.parse(h.at); return t < ends && t + HOUR > starts; }, mine = hours.filter(over); if (!mine.length || Date.parse(mine[0]!.at) > starts) return null;
  const wet = mine.find((h) => h.rain);
  if (wet) { const w = what(mine), t = Date.parse(wet.at); return { rain: true, say: t <= starts ? `Expect ${w}` : `${cap(w)} from ${wet.time}` }; }
  const next = hours.find((h) => h.rain && Date.parse(h.at) >= ends);
  return { rain: false, say: next ? `Dry until ${next.time}` : `Dry, ${deg(mine.reduce((n, h) => n + h.temp, 0) / mine.length)}${Math.max(...mine.map((h) => h.gust ?? 0)) >= 45 ? ' and windy' : ''}` };
}

/* ---- the forecast ---- */
export interface Forecast { zone: string; updated: number; now: Fcast['now']; hours: Hour[]; soon: Fcast['soon']; days: Fcast['days']; signs: { pressure: number | null; wind: number | null; later: number | null; cape: number } }
const FIELDS = { current: 'temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,wind_direction_10m,relative_humidity_2m,dew_point_2m,pressure_msl,visibility,uv_index,weather_code,is_day,precipitation,cloud_cover', soon: 'precipitation,weather_code', hourly: 'temperature_2m,apparent_temperature,uv_index,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day,cloud_cover,pressure_msl,cape', daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,uv_index_max,sunshine_duration' };
type Column = Record<string, unknown> | undefined;
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null, at = (c: Column, k: string, i: number) => { const v = c?.[k]; return Array.isArray(v) ? num(v[i]) : null; }, tenth = (n: number) => Math.round(n * 10) / 10;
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
    return [{ time: timeAt(zone, t * 1000), at: iso(t * 1000), temp: tenth(temp), rain, mm: tenth(mm), ...(chance === null ? {} : { chance }), wind: Math.round(at(h, 'wind_speed_10m', i) ?? 0), ...opt('gust', gust), ...opt('dir', at(h, 'wind_direction_10m', i)), ...opt('feels', at(h, 'apparent_temperature', i), tenth), ...opt('uv', at(h, 'uv_index', i), tenth), sky, label }];
  });
  if (!hours.length) throw new Refused('source_down', 'The forecast isn’t answering. Try again in a few minutes.');
  const days = (Array.isArray(d?.time) ? d.time as unknown[] : []).flatMap((s, i): Fcast['days'] => {
    const t = num(s), high = at(d, 'temperature_2m_max', i), low = at(d, 'temperature_2m_min', i); if (t === null || high === null || low === null) return [];
    // (midday, so that a clock change can't put it on the day before)
    const date = dayAt(zone, t * 1000 + DAY / 2), mm = tenth(at(d, 'precipitation_sum', i) ?? 0), chance = at(d, 'precipitation_probability_max', i), up = at(d, 'sunrise', i), down = at(d, 'sunset', i);
    const waking = wakingOf(hours, zone, date), wet = waking.filter((x) => x.rain), [of] = skyOf(at(d, 'weather_code', i) ?? 3, waking.length > 8 ? wet.length > 0 : mm >= 1, true), sky = wet.length && waking.length > 8 && of !== 'storm' ? what(wet) : of;
    return [{ date, high: tenth(high), low: tenth(low), mm, ...(chance === null ? {} : { chance }), wind: Math.round(at(d, 'wind_speed_10m_max', i) ?? 0), sky, ...(up ? { sunrise: iso(up * 1000) } : {}), ...(down ? { sunset: iso(down * 1000) } : {}), say: waking.length > 8 ? sayRain(waking, 'all day') : mm >= 1 ? `Some ${sky === 'snow' ? 'snow' : 'rain'}.` : 'Mostly dry.',
      ...opt('gust', at(d, 'wind_gusts_10m_max', i)), ...opt('dir', at(d, 'wind_direction_10m_dominant', i)), ...opt('uv', at(d, 'uv_index_max', i), tenth), ...opt('sun', at(d, 'sunshine_duration', i), (s) => Math.round(s / 60)) }];
  });
  // (as with an hour's: what's given for 17:15 fell from 17:00)
  const quarters = Array.isArray(m?.time) ? m.time as unknown[] : [], soon = quarters.flatMap((s, i): Fcast['soon'] => { const t = num(s), mm = at(m, 'precipitation', i + 1), code = at(m, 'weather_code', i + 1) ?? 0; return t === null || mm === null ? [] : [{ at: iso(t * 1000), time: timeAt(zone, t * 1000), mm: Math.round(mm * 100) / 100, ...(CODES[code]?.[0] === 'snow' ? { snow: true } : {}) }]; });
  const i = Math.max(0, hours.findIndex((x) => Date.parse(x.at) + HOUR > now)), base = hours[i]!, temp = at({ v: [c?.temperature_2m] }, 'v', 0), mm = num(c?.precipitation) ?? 0, [sky, label] = skyOf(num(c?.weather_code) ?? 3, mm > 0, num(c?.is_day) !== 0, num(c?.cloud_cover) ?? undefined);
  const raw = times.findIndex((s) => (num(s) ?? 0) * 1000 + HOUR > now), p0 = at(h, 'pressure_msl', raw), p1 = at(h, 'pressure_msl', raw + 12), was = at(h, 'pressure_msl', raw - 3);
  const more = { ...opt('gust', num(c?.wind_gusts_10m) ?? base.gust ?? null), ...opt('dir', num(c?.wind_direction_10m) ?? base.dir ?? null), ...opt('humidity', num(c?.relative_humidity_2m)), ...opt('dew', num(c?.dew_point_2m), tenth), ...opt('pressure', num(c?.pressure_msl) ?? p0), ...opt('trend', p0 === null || was === null ? null : p0 - was, tenth), ...opt('visibility', num(c?.visibility)), ...opt('uv', num(c?.uv_index) ?? base.uv ?? null, tenth) };
  return { zone, updated: now, hours, soon, days, now: temp === null ? { temp: base.temp, feels: base.feels ?? base.temp, wind: base.wind, sky: base.sky, label: base.label, ...more } : { temp: tenth(temp), feels: tenth(num(c?.apparent_temperature) ?? temp), wind: Math.round(num(c?.wind_speed_10m) ?? 0), sky, label, ...more },
    signs: { pressure: p0 === null || p1 === null ? null : Math.round(p1 - p0), wind: at(h, 'wind_direction_10m', raw), later: at(h, 'wind_direction_10m', raw + 12), cape: Math.max(0, ...Array.from({ length: 12 }, (_, k) => at(h, 'cape', raw + k) ?? 0)) } };
}
/** Where something is, to a few kilometres: all that's ever said outside. */
const cellOf = (spot: { lat: number; lon: number }) => { const cell = (v: number) => (Math.round(v / .05) * .05).toFixed(2); return { lat: cell(spot.lat), lon: cell(spot.lon) }; };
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
/** Everything known about a spot's weather: yesterday, today and the next fifteen days. */
export async function forecast(env: Env, spot: { lat: number; lon: number }, now = Date.now()): Promise<Forecast> {
  const { lat, lon } = cellOf(spot);
  return byQuarter(await kept(env.DB, `wx2:${lat},${lon}`, now, 30 * MIN, 6 * HOUR, async () => shape(await ask(`${(env as WeatherEnv).FORECAST_URL ?? 'https://api.open-meteo.com'}/v1/forecast?latitude=${lat}&longitude=${lon}&current=${FIELDS.current}&hourly=${FIELDS.hourly}&daily=${FIELDS.daily}&minutely_15=${FIELDS.soon}&forecast_minutely_15=20&past_days=1&forecast_days=16&timezone=auto&timeformat=unixtime&wind_speed_unit=kmh`), now)), now);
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
/** The weather for an item's own time and place: at its place if it has one, at home if it hasn't. Null when it's not known. */
export async function weatherFor(env: Env, actor: Actor, when: number, spot?: { lat: number; lon: number } | null): Promise<Hour | null> {
  if (Math.abs(when - Date.now()) > 16 * DAY) return null;
  try { const where = spot ?? await homeOf(env, actor); return where ? hourAt(await forecast(env, where), when) : null; } catch { return null; }
}

/* ---- what's beside the forecast: each from its own source, and none worth waiting long for ---- */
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
const models = (env: Env, spot: Spot, now: number) => { const { lat, lon } = cellOf(spot); return kept(env.DB, `agree:${lat},${lon}`, now, 3 * HOUR, 9 * HOUR, async () => agree(await ask(`${(env as WeatherEnv).FORECAST_URL ?? 'https://api.open-meteo.com'}/v1/forecast?latitude=${lat}&longitude=${lon}&models=${MODELS.join(',')}&daily=temperature_2m_max,precipitation_sum&forecast_days=10&timezone=auto&timeformat=unixtime`))); };

/** Grains in a cubic metre from which each kind of pollen is moderate, high and very high. */
const POLLEN: Record<string, [string, number, number, number]> = { grass_pollen: ['Grass', 30, 80, 200], birch_pollen: ['Birch', 20, 100, 400], alder_pollen: ['Alder', 20, 100, 400], olive_pollen: ['Olive', 20, 100, 400], ragweed_pollen: ['Ragweed', 10, 50, 200], mugwort_pollen: ['Mugwort', 10, 50, 200] };
/** The air now, and the worst pollen of the next twelve hours. Pollen is only known in Europe, and in season. */
export function airOf(j: Record<string, unknown>, now: number): Fcast['air'] {
  const c = j.current as Column, h = j.hourly as Column, index = num(c?.european_aqi); if (index === null) return null; const times = Array.isArray(h?.time) ? h.time as unknown[] : [], next = times.flatMap((s, i) => { const t = (num(s) ?? 0) * 1000; return t + HOUR > now && t < now + 12 * HOUR ? [i] : []; });
  const all = Object.entries(POLLEN).flatMap(([k, [kind, ...from]]) => { const most = next.map((i) => at(h, k, i)).filter((v) => v !== null); if (!most.length) return []; const v = Math.max(...most); return [{ kind, n: from.filter((x) => v >= x).length, v }]; }).sort((a, b) => b.n - a.n || b.v - a.v), worst = all[0];
  return { index: Math.round(index), ...opt('fine', num(c?.pm2_5)), pollen: worst ? { kind: worst.kind, level: (['low', 'moderate', 'high', 'very high'] as const)[worst.n]! } : null };
}
const air = (env: Env, spot: Spot, now: number) => { const { lat, lon } = cellOf(spot); return kept(env.DB, `air:${lat},${lon}`, now, HOUR, 6 * HOUR, async () => airOf(await ask(`${(env as WeatherEnv).AIR_URL ?? 'https://air-quality-api.open-meteo.com'}/v1/air-quality?latitude=${lat}&longitude=${lon}&current=european_aqi,pm2_5&hourly=${Object.keys(POLLEN).join(',')}&forecast_days=2&timezone=auto&timeformat=unixtime`), now)); };

const apart = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => { const r = Math.PI / 180; return 12742 * Math.asin(Math.sqrt(Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2)); };
/** The nearest sea, when it's within 30 km: how warm, how high, and its next high and low waters, found from the hours either side. */
export function seaOf(j: Record<string, unknown>, spot: { lat: number; lon: number }, now: number): Fcast['sea'] {
  const h = j.hourly as Column, lat = num(j.latitude), lon = num(j.longitude), times = Array.isArray(h?.time) ? (h.time as unknown[]).map((s) => (num(s) ?? 0) * 1000) : []; if (lat === null || lon === null || !times.length) return null; const km = apart(spot, { lat, lon }); if (km > 30) return null;
  const i = Math.max(0, times.findIndex((t) => t + HOUR > now)), temp = at(h, 'sea_surface_temperature', i), wave = at(h, 'wave_height', i); if (temp === null && wave === null) return null;
  const tides = times.flatMap((t, k) => { const a = at(h, 'sea_level_height_msl', k - 1), b = at(h, 'sea_level_height_msl', k), c = at(h, 'sea_level_height_msl', k + 1); if (a === null || b === null || c === null) return []; const high = b > a && b >= c; if (!high && !(b < a && b <= c)) return [];
    // (the top or the foot of the curve through the three, to the quarter hour it's good for)
    const bend = a - 2 * b + c, off = bend ? Math.max(-.5, Math.min(.5, (a - c) / (2 * bend))) : 0; return [{ at: iso(t + Math.round(off * 4) * 15 * MIN), high }]; });
  return { km: Math.round(km), ...opt('temp', temp, tenth), ...opt('wave', wave, tenth), tides };
}
const sea = async (env: Env, spot: Spot, now: number): Promise<Fcast['sea']> => {
  const { lat, lon } = cellOf(spot), s = await kept(env.DB, `sea:${lat},${lon}`, now, 3 * HOUR, 9 * HOUR, async () => seaOf(await ask(`${(env as WeatherEnv).SEA_URL ?? 'https://marine-api.open-meteo.com'}/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,sea_surface_temperature,sea_level_height_msl&forecast_days=4&timezone=auto&timeformat=unixtime&cell_selection=sea`, true), spot, now));
  return s && { ...s, tides: s.tides.filter((x) => Date.parse(x.at) > now).slice(0, 4) };
};
/** Something beside the forecast, if it comes in time. Late, it's kept for whoever asks next; `undefined` says it isn't known. */
function beside<T>(c: Pick<Context<'weather.get', Env>, 'later'>, p: Promise<T>, ms = 2500): Promise<T | undefined> {
  const mine = p.catch(() => undefined); c.later(mine); let t: ReturnType<typeof setTimeout>;
  return Promise.race([mine, new Promise<undefined>((ok) => { t = setTimeout(ok, ms, undefined); })]).finally(() => clearTimeout(t));
}

/** The places someone saved in the first generation's Weather, home first. */
async function firsts(env: Env, actor: Actor, now: number): Promise<Spot[]> {
  if (!actor.gen1) return [];
  return kept(env.DB, `places1:${actor.account}`, now, HOUR, 0, async () => {
    const me = await gen1Json<{ data?: { places?: { name?: unknown; lat?: unknown; lon?: unknown }[] } }>(env, actor, 'weather', '/api/weather/me');
    return (Array.isArray(me.data?.places) ? me.data.places : []).slice(0, 50).flatMap((p) => { const lat = num(p?.lat), lon = num(p?.lon); return lat === null || lon === null ? [] : [{ label: String(p.name ?? 'Home').slice(0, 100), lat, lon }]; });
  });
}
/** Where someone's home is: as they set it, else the first place saved in the first generation's Weather. */
export async function homeOf(env: Env, actor: Actor | null, now = Date.now()): Promise<Spot | null> {
  if (!actor) return null; if (actor.home) return actor.home;
  try { return (await firsts(env, actor, now))[0] ?? null; } catch { return null; }
}

/** Why, from what the forecast itself has: the pressure, the wind and how unsettled the air is. */
export function why(f: Forecast): string | undefined {
  const { pressure, wind, later, cape } = f.signs, from = (d: number) => ['northerly', 'north-easterly', 'easterly', 'south-easterly', 'southerly', 'south-westerly', 'westerly', 'north-westerly'][Math.round(d / 45) % 8]!, out: string[] = [];
  if (pressure !== null) out.push(pressure <= -4 ? `Pressure is falling (${Math.abs(pressure)} hPa over the next twelve hours), which brings unsettled weather in.` : pressure >= 4 ? `Pressure is rising (${pressure} hPa over the next twelve hours), which settles things down.` : 'Pressure is steady, so expect little change.');
  if (wind !== null && later !== null) { const turn = Math.abs((later - wind + 540) % 360 - 180); out.push(turn >= 60 ? `The wind turns from ${from(wind)} to ${from(later)}.` : `The wind stays ${from(wind)}.`); }
  if (cape >= 800) out.push('The air is unstable enough for thunder.');
  return out.length ? out.join(' ') : undefined;
}
/** Official warnings, through the first generation, which reads the weather services. */
type Warnings = Pick<Fcast, 'warnings' | 'checked' | 'covered'>;
async function warnings(env: Env, spot: { lat: number; lon: number }, now: number): Promise<Warnings> {
  type Raw = { warnings?: Record<string, unknown>[]; missing?: unknown[]; uncovered?: boolean };
  const lat = spot.lat.toFixed(1), lon = spot.lon.toFixed(1), time = (v: unknown) => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isNaN(t) ? null : t; }, word = (v: unknown, most: number) => typeof v === 'string' && v.trim() ? v.trim().slice(0, most) : undefined;
  try {
    const all = await kept(env.DB, `warn2:${lat},${lon}`, now, 10 * MIN, 0, async (): Promise<Warnings> => {
      const r = await gen1Json<Raw>(env, null, 'weather', `/api/weather/warnings?lat=${spot.lat.toFixed(2)}&lon=${spot.lon.toFixed(2)}`);
      return { checked: !r.uncovered && !r.missing?.length, covered: !r.uncovered, warnings: (Array.isArray(r.warnings) ? r.warnings : []).slice(0, 12).flatMap((w) => {
        // (a flood warning has no end: it's in force for as long as it's listed)
        const from = time(w.onset) ?? now, to = time(w.expires) ?? (w.open ? null : from + DAY), level = ({ 2: 'yellow', 3: 'amber', 4: 'red' } as const)[Number(w.level) as 2 | 3 | 4], url = word(w.url, 500); if (!level) return [];
        const title = (word(w.event, 200) ?? word(w.headline, 200) ?? 'Weather warning').replace(/^(yellow|amber|orange|red)\s+(?=\S)/i, ''), advice = word(w.instruction, 2000), issuer = word(w.issuer, 100), area = word(w.area, 200);
        return [{ title: cap(title), level, from: iso(from), ...(to === null ? {} : { to: iso(to) }), text: word(w.text, 2000) ?? word(w.headline, 2000) ?? '', ...(issuer ? { issuer } : {}), ...(area ? { area } : {}), ...(advice ? { advice } : {}), ...(url && /^https:\/\/[^\s]+$/.test(url) && URL.canParse(url) ? { url } : {}) }];
      }) };
    });
    return { ...all, warnings: all.warnings.filter((w) => !w.to || Date.parse(w.to) > now) };
  } catch { return { warnings: [], checked: false, covered: true }; }
}
async function find(env: Env, q: string, now: number): Promise<AnswerOf<'weather.find'>['places']> {
  const word = q.trim().toLowerCase().slice(0, 100);
  return kept(env.DB, `place:${word}`, now, DAY, 6 * DAY, async () => {
    const j = await ask(`${(env as WeatherEnv).PLACES_URL ?? 'https://geocoding-api.open-meteo.com'}/v1/search?${new URLSearchParams({ name: word, count: '10', language: 'en', format: 'json' })}`);
    return (Array.isArray(j.results) ? j.results as Record<string, unknown>[] : []).flatMap((p) => { const lat = num(p.latitude), lon = num(p.longitude); return typeof p.name !== 'string' || lat === null || lon === null ? [] : [{ label: p.name, detail: [...new Set([p.admin2, p.admin1, p.country].filter((x): x is string => typeof x === 'string' && x !== p.name))].slice(-2).join(', ') || undefined, lat, lon }]; });
  });
}

export const weatherViews = {
  'weather.warnings': notYet,
  'weather.get': async (c: Context<'weather.get', Env>) => {
    const now = +c.now, q = c.query; let spot: Spot | null = null;
    if ((q.lat === undefined) !== (q.lon === undefined)) throw new Refused('bad_request', 'A place needs both a latitude and a longitude.', { field: 'lat' });
    if (q.lat !== undefined && q.lon !== undefined) spot = { lat: q.lat, lon: q.lon, label: q.label ?? 'Here' };
    else if (q.place) {
      const spaces = c.actor ? await visible(c.env.DB, c.actor) : [], row = spaces.length ? await c.env.DB.prepare("SELECT title, space, data FROM items WHERE id = ?1 AND type = 'place' AND deleted IS NULL").bind(q.place).first<{ title: string; space: string; data: string }>() : null;
      if (!row || !spaces.includes(row.space)) throw new Refused('not_found', 'That place isn’t here any more.');
      const d = JSON.parse(row.data) as ItemData['place']; spot = { lat: d.lat, lon: d.lon, label: q.label ?? row.title };
    } else spot = await homeOf(c.env, c.actor, now);
    // (nobody signed in, or no home yet: roughly where they're asking from, as the front door has it)
    if (!spot && c.place) { const near = (await find(c.env, c.place.split(',')[0]!, now).catch(() => []))[0]; if (near) spot = { lat: near.lat, lon: near.lon, label: near.label }; }
    if (!spot) throw new Refused('cannot', 'Choose a place to see its weather.', { field: 'place' });
    const [f, w, sure, breathe, shore] = await Promise.all([forecast(c.env, spot, now).then((x) => atNow(x, now)), warnings(c.env, spot, now), beside(c, models(c.env, spot, now)), beside(c, air(c.env, spot, now)), beside(c, sea(c.env, spot, now))]);
    const today = dayAt(f.zone, now), ahead = f.hours.filter((h) => Date.parse(h.at) + HOUR > now), rest = ahead.filter((h, i) => dayAt(f.zone, Date.parse(h.at)) === today || i < 6);
    return { place: spot.label, lat: spot.lat, lon: spot.lon, zone: f.zone, say: sayHours(rest, false, { temp: q.temp ?? c.actor?.units?.temp ?? METRIC.temp, speed: q.speed ?? c.actor?.units?.speed ?? METRIC.speed }, f.soon), why: why(f), now: f.now, hours: q.day ? f.hours.filter((h) => dayAt(f.zone, Date.parse(h.at)) === q.day) : ahead.slice(0, 48), soon: f.soon.filter((x) => Date.parse(x.at) + QUARTER > now).slice(0, 16),
      days: f.days.filter((d) => d.date >= today).map((d) => sure?.[d.date] ? { ...d, sure: sure[d.date] } : d), air: breathe ?? null, sea: shore ?? null, missing: ([['models', sure], ['air', breathe], ['sea', shore]] as const).flatMap(([k, v]) => v === undefined ? [k] : []), ...w, updated: iso(f.updated), credit: CREDIT };
  },
  'weather.places': async (c: Context<'weather.places', Env>) => {
    const db = c.env.DB, now = +c.now, home = await homeOf(c.env, c.actor, now), { results } = await db.prepare("SELECT id, title, data FROM items WHERE type = 'place' AND deleted IS NULL AND json_extract(data, '$.saved') = 1 AND space IN (SELECT value FROM json_each(?1)) ORDER BY title COLLATE NOCASE LIMIT 40").bind(JSON.stringify(await visible(db, c.actor))).all<{ id: string; title: string; data: string }>();
    const all: (Spot & { id?: string; home?: boolean })[] = home ? [{ label: home.label, lat: home.lat, lon: home.lon, home: true }] : [], same = (s: Spot) => all.some((x) => !x.id && Math.abs(x.lat - s.lat) < .02 && Math.abs(x.lon - s.lon) < .02);
    for (const r of results) { const d = JSON.parse(r.data) as ItemData['place']; all.push({ id: r.id, label: r.title, lat: d.lat, lon: d.lon }); }
    for (const s of await firsts(c.env, c.actor, now).catch(() => [])) if (!same(s) && !all.some((x) => x.id && apart(x, s) < 2)) all.push(s);
    // (more than a screenful are named, but not each asked about)
    const how = async (s: Spot, i: number) => { if (i >= 12) return null; const f = await beside(c, forecast(c.env, s, now), 4000); if (!f) return null; const d = f.days.find((x) => x.date === dayAt(f.zone, now)), at = atNow(f, now).now; return d ? { temp: at.temp, sky: at.sky, label: at.label, high: d.high, low: d.low } : null; };
    return { places: await Promise.all(all.map(async (s, i) => ({ ...s, now: await how(s, i) }))) };
  },
  'weather.find': async (c: Context<'weather.find', Env>) => ({ places: await find(c.env, c.query.q, +c.now) }),
};
/** A day's own strip: what's left of today, and at least the next twelve hours; all of any other day. */
export function strip(f: Forecast, from: number, to: number, now: number): { hours: Hour[]; say: string } | null {
  const inside = f.hours.filter((h) => { const t = Date.parse(h.at); return t < to && t + HOUR > from; }); if (!inside.length) return null;
  if (now < from || now >= to) return { hours: inside, say: sayHours(inside.filter((h) => h.time >= '06:00' && h.time < '22:00'), true, METRIC, f.soon) };
  const left = inside.filter((h) => Date.parse(h.at) + HOUR > now), more = f.hours.filter((h) => Date.parse(h.at) + HOUR > now).slice(0, 12);
  return { hours: more.length > left.length ? more : left, say: sayHours(left.length >= 3 ? left : more.slice(0, 6), false, METRIC, f.soon) };
}
