// The forecast, for a place or for home. Open-Meteo's, asked by the server and kept for half an hour for each place (to
// a few kilometres), so that a day, an item, a rule and the weather screen all tell one story. The first generation has no
// forecast route of its own; what it does have, and is asked for, is the official warnings and a person's saved places.
import { Refused, type Actor, type AnswerOf, type ItemData } from '@inflite/contract';
import { gen1Json, iso, type Context } from '@inflite/server';
import type { Env } from '../env.ts';
import { visible } from '../spaces.ts';
import { cap, deg } from './say.ts';
import { DAY, HOUR, MIN, dayAt, isZone, timeAt } from './when.ts';

type Fcast = AnswerOf<'weather.get'>;
export type Hour = Fcast['hours'][number]; export type Sky = Hour['sky'];
export interface Spot { lat: number; lon: number; label: string }
/** Where forecasts and place names come from, for tests and for staging. */
type WeatherEnv = Env & { FORECAST_URL?: string; PLACES_URL?: string };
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
async function ask(url: string): Promise<Record<string, unknown>> {
  try { const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) }); if (r.ok) { const j = await r.json(); if (j && typeof j === 'object') return j as Record<string, unknown>; } } catch { /* said below */ }
  throw new Refused('source_down', 'The forecast isn’t answering. Try again in a few minutes.');
}

/* ---- the weather in words ---- */
const CODES: Record<number, [Sky, string]> = { 0: ['sun', 'Clear'], 1: ['sun', 'Mostly clear'], 2: ['part', 'Partly cloudy'], 3: ['cloud', 'Overcast'], 45: ['fog', 'Fog'], 48: ['fog', 'Freezing fog'], 51: ['rain', 'Light drizzle'], 53: ['rain', 'Drizzle'], 55: ['rain', 'Heavy drizzle'], 56: ['rain', 'Freezing drizzle'], 57: ['rain', 'Freezing drizzle'],
  61: ['rain', 'Light rain'], 63: ['rain', 'Rain'], 65: ['rain', 'Heavy rain'], 66: ['rain', 'Freezing rain'], 67: ['rain', 'Freezing rain'], 71: ['snow', 'Light snow'], 73: ['snow', 'Snow'], 75: ['snow', 'Heavy snow'], 77: ['snow', 'Snow grains'], 80: ['rain', 'Light showers'], 81: ['rain', 'Showers'], 82: ['rain', 'Heavy showers'], 85: ['snow', 'Snow showers'], 86: ['snow', 'Heavy snow showers'], 95: ['storm', 'Thunderstorms'], 96: ['storm', 'Thunderstorms with hail'], 99: ['storm', 'Thunderstorms with hail'] };
/** Enough in an hour to get you wet. */
const WET = .2;
/** One sky for an hour: what falls in it decides, so that an hour marked dry never says rain. */
function skyOf(code: number, wet: boolean, day: boolean, cloud?: number): [Sky, string] {
  let [sky, label] = CODES[code] ?? ['cloud', 'Cloudy']; const falls = sky === 'rain' || sky === 'snow' || sky === 'storm';
  if (wet && !falls) [sky, label] = ['rain', 'Light rain']; else if (!wet && falls && sky !== 'storm') [sky, label] = (cloud ?? 100) < 70 ? ['part', 'Partly cloudy'] : ['cloud', 'Overcast'];
  return sky === 'sun' && !day ? ['moon', label] : [sky, label];
}
const what = (hours: Hour[]) => hours.some((h) => h.sky === 'snow') ? 'snow' : 'rain';
/** Runs of wet hours. A dry hour between two showers doesn't end them. */
export function spells(hours: Hour[]): { from: number; to: number; hours: Hour[] }[] {
  const out: { from: number; to: number; hours: Hour[] }[] = [];
  for (const h of hours) if (h.rain) { const t = Date.parse(h.at), last = out[out.length - 1]; if (last && t - last.to <= HOUR) { last.to = t + HOUR; last.hours.push(h); } else out.push({ from: t, to: t + HOUR, hours: [h] }); }
  return out;
}
const timeOf = (hours: Hour[], at: number) => hours.find((h) => Date.parse(h.at) === at)?.time;
/** "Dry until 17:00, then rain." `rest` is what's being talked about: "all day", "tonight". */
function sayRain(hours: Hour[], rest: string): string {
  const wet = spells(hours), a = wet[0], end = Date.parse(hours[hours.length - 1]!.at) + HOUR; if (!a) return `Dry ${rest}.`;
  const w = what(a.hours), from = timeOf(hours, a.from), until = a.to < end ? timeOf(hours, a.to) : undefined, now = a.from <= Date.parse(hours[0]!.at);
  if (wet.length > 2 || (wet.length === 2 && now)) return `${cap(w)} on and off${now ? '' : ` from ${from}`}.`;
  if (now) return until ? `${cap(w)} until ${until}.` : `${cap(w)} ${rest}.`;
  return until ? `${cap(w)} from ${from} to ${until}.` : `Dry until ${from}, then ${w}.`;
}
/** "Dry until 17:00, then rain. High 12°." `whole`: this is all of a day, not what's left of one. */
export function sayHours(hours: Hour[], whole: boolean): string {
  if (!hours.length) return ''; const late = !whole && Number(hours[0]!.time.slice(0, 2)) >= 17, temps = hours.map((h) => h.temp), gust = Math.max(...hours.map((h) => h.gust ?? 0));
  return `${sayRain(hours, whole ? 'all day' : late ? 'tonight' : 'for the rest of the day')} ${late ? `Down to ${deg(Math.min(...temps))}` : `High ${deg(Math.max(...temps))}`}.${gust >= 60 ? ` Gusts of ${Math.round(gust)} km/h.` : ''}`;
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
export interface Forecast { zone: string; updated: number; now: Fcast['now']; hours: Hour[]; days: Fcast['days']; signs: { pressure: number | null; wind: number | null; later: number | null; cape: number } }
const FIELDS = { current: 'temperature_2m,apparent_temperature,wind_speed_10m,weather_code,is_day,precipitation,cloud_cover', hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day,cloud_cover,pressure_msl,cape', daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,wind_speed_10m_max' };
type Column = Record<string, unknown> | undefined;
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null, at = (c: Column, k: string, i: number) => { const v = c?.[k]; return Array.isArray(v) ? num(v[i]) : null; }, tenth = (n: number) => Math.round(n * 10) / 10;
/** Open-Meteo's answer, made ours. Its rain at 17:00 is what fell since 16:00; ours belongs to the hour it falls in. */
export function shape(j: Record<string, unknown>, now: number): Forecast {
  const h = j.hourly as Column, d = j.daily as Column, c = j.current as Column, times = Array.isArray(h?.time) ? h.time as unknown[] : [];
  const zone = typeof j.timezone === 'string' && isZone(j.timezone) ? j.timezone : 'UTC';
  const hours: Hour[] = times.flatMap((s, i) => {
    const t = num(s), temp = at(h, 'temperature_2m', i); if (t === null || temp === null) return [];
    const n = i + 1 < times.length ? i + 1 : i, mm = at(h, 'precipitation', n) ?? 0, rain = mm >= WET, chance = at(h, 'precipitation_probability', n), gust = at(h, 'wind_gusts_10m', i);
    // (the sky at the end of a wet hour, where the one at its start is still dry, says better what falls)
    const code = at(h, 'weather_code', i) ?? 3, next = at(h, 'weather_code', n) ?? code, [sky, label] = skyOf(rain && code < 51 ? next : code, rain, at(h, 'is_day', i) !== 0, at(h, 'cloud_cover', i) ?? undefined);
    return [{ time: timeAt(zone, t * 1000), at: iso(t * 1000), temp: tenth(temp), rain, mm: tenth(mm), ...(chance === null ? {} : { chance }), wind: Math.round(at(h, 'wind_speed_10m', i) ?? 0), ...(gust === null ? {} : { gust: Math.round(gust) }), sky, label }];
  });
  if (!hours.length) throw new Refused('source_down', 'The forecast isn’t answering. Try again in a few minutes.');
  const days = (Array.isArray(d?.time) ? d.time as unknown[] : []).flatMap((s, i): Fcast['days'] => {
    const t = num(s), high = at(d, 'temperature_2m_max', i), low = at(d, 'temperature_2m_min', i); if (t === null || high === null || low === null) return [];
    // (midday, so that a clock change can't put it on the day before)
    const date = dayAt(zone, t * 1000 + DAY / 2), mm = tenth(at(d, 'precipitation_sum', i) ?? 0), chance = at(d, 'precipitation_probability_max', i), up = at(d, 'sunrise', i), down = at(d, 'sunset', i), mine = hours.filter((x) => dayAt(zone, Date.parse(x.at)) === date);
    const waking = mine.filter((x) => x.time >= '06:00' && x.time < '22:00'), [sky] = skyOf(at(d, 'weather_code', i) ?? 3, mm >= 1 || waking.some((x) => x.rain), true);
    return [{ date, high: tenth(high), low: tenth(low), mm, ...(chance === null ? {} : { chance }), wind: Math.round(at(d, 'wind_speed_10m_max', i) ?? 0), sky, ...(up ? { sunrise: iso(up * 1000) } : {}), ...(down ? { sunset: iso(down * 1000) } : {}), say: waking.length > 8 ? sayRain(waking, 'all day') : mm >= 1 ? `Some ${sky === 'snow' ? 'snow' : 'rain'}.` : 'Mostly dry.' }];
  });
  const i = Math.max(0, hours.findIndex((x) => Date.parse(x.at) + HOUR > now)), base = hours[i]!, temp = at({ v: [c?.temperature_2m] }, 'v', 0), mm = num(c?.precipitation) ?? 0, [sky, label] = skyOf(num(c?.weather_code) ?? 3, mm > 0, num(c?.is_day) !== 0, num(c?.cloud_cover) ?? undefined);
  const raw = times.findIndex((s) => (num(s) ?? 0) * 1000 + HOUR > now), p0 = at(h, 'pressure_msl', raw), p1 = at(h, 'pressure_msl', raw + 12);
  return { zone, updated: now, hours, days, now: temp === null ? { temp: base.temp, feels: base.temp, wind: base.wind, sky: base.sky, label: base.label } : { temp: tenth(temp), feels: tenth(num(c?.apparent_temperature) ?? temp), wind: Math.round(num(c?.wind_speed_10m) ?? 0), sky, label },
    signs: { pressure: p0 === null || p1 === null ? null : Math.round(p1 - p0), wind: at(h, 'wind_direction_10m', raw), later: at(h, 'wind_direction_10m', raw + 12), cape: Math.max(0, ...Array.from({ length: 12 }, (_, k) => at(h, 'cape', raw + k) ?? 0)) } };
}
/** Everything known about a spot's weather: yesterday, today and the next fifteen days. */
export function forecast(env: Env, spot: { lat: number; lon: number }, now = Date.now()): Promise<Forecast> {
  const cell = (v: number) => (Math.round(v / .05) * .05).toFixed(2), lat = cell(spot.lat), lon = cell(spot.lon);
  return kept(env.DB, `wx:${lat},${lon}`, now, 30 * MIN, 6 * HOUR, async () => shape(await ask(`${(env as WeatherEnv).FORECAST_URL ?? 'https://api.open-meteo.com'}/v1/forecast?latitude=${lat}&longitude=${lon}&current=${FIELDS.current}&hourly=${FIELDS.hourly}&daily=${FIELDS.daily}&past_days=1&forecast_days=16&timezone=auto&timeformat=unixtime&wind_speed_unit=kmh`), now));
}
export const hourAt = (f: Forecast, when: number): Hour | null => f.hours.find((h) => { const t = Date.parse(h.at); return t <= when && when < t + HOUR; }) ?? null;
/** The weather for an item's own time and place: at its place if it has one, at home if it hasn't. Null when it's not known. */
export async function weatherFor(env: Env, actor: Actor, when: number, spot?: { lat: number; lon: number } | null): Promise<Hour | null> {
  if (Math.abs(when - Date.now()) > 16 * DAY) return null;
  try { const where = spot ?? await homeOf(env, actor); return where ? hourAt(await forecast(env, where), when) : null; } catch { return null; }
}

/** Where someone's home is: as they set it, else the first place saved in the first generation's Weather. */
export async function homeOf(env: Env, actor: Actor | null, now = Date.now()): Promise<Spot | null> {
  if (!actor) return null; if (actor.home) return actor.home;
  if (!actor.gen1) return null;
  try {
    return await kept(env.DB, `home:${actor.account}`, now, HOUR, 0, async () => {
      const me = await gen1Json<{ data?: { places?: { name?: unknown; lat?: unknown; lon?: unknown }[] } }>(env, actor, 'weather', '/api/weather/me'), p = me.data?.places?.[0], lat = num(p?.lat), lon = num(p?.lon);
      return p && lat !== null && lon !== null ? { label: String(p.name ?? 'Home').slice(0, 100), lat, lon } : null;
    });
  } catch { return null; }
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
async function warnings(env: Env, spot: { lat: number; lon: number }, now: number): Promise<{ all: Fcast['warnings']; checked: boolean }> {
  type Raw = { warnings?: { event?: unknown; headline?: unknown; level?: unknown; onset?: unknown; expires?: unknown; text?: unknown; issuer?: unknown }[]; missing?: unknown[]; uncovered?: boolean };
  const lat = spot.lat.toFixed(1), lon = spot.lon.toFixed(1);
  try {
    const r = await kept(env.DB, `warn:${lat},${lon}`, now, 10 * MIN, 0, () => gen1Json<Raw>(env, null, 'weather', `/api/weather/warnings?lat=${spot.lat.toFixed(2)}&lon=${spot.lon.toFixed(2)}`));
    const time = (v: unknown) => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isNaN(t) ? null : t; };
    return { checked: !r.uncovered && !r.missing?.length, all: (Array.isArray(r.warnings) ? r.warnings : []).slice(0, 12).flatMap((w) => {
      const from = time(w.onset) ?? now, to = time(w.expires) ?? from + DAY, level = ({ 2: 'yellow', 3: 'amber', 4: 'red' } as const)[Number(w.level) as 2 | 3 | 4]; if (!level || to <= now) return [];
      return [{ title: String(w.event || w.headline || 'Weather warning').slice(0, 200), level, from: iso(from), to: iso(to), text: String(w.text || w.headline || '').slice(0, 2000) }];
    }) };
  } catch { return { all: [], checked: false }; }
}
async function find(env: Env, q: string, now: number): Promise<AnswerOf<'weather.find'>['places']> {
  const word = q.trim().toLowerCase().slice(0, 100);
  return kept(env.DB, `place:${word}`, now, DAY, 6 * DAY, async () => {
    const j = await ask(`${(env as WeatherEnv).PLACES_URL ?? 'https://geocoding-api.open-meteo.com'}/v1/search?${new URLSearchParams({ name: word, count: '10', language: 'en', format: 'json' })}`);
    return (Array.isArray(j.results) ? j.results as Record<string, unknown>[] : []).flatMap((p) => { const lat = num(p.latitude), lon = num(p.longitude); return typeof p.name !== 'string' || lat === null || lon === null ? [] : [{ label: p.name, detail: [...new Set([p.admin2, p.admin1, p.country].filter((x): x is string => typeof x === 'string' && x !== p.name))].slice(-2).join(', ') || undefined, lat, lon }]; });
  });
}

export const weatherViews = {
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
    const [f, w] = await Promise.all([forecast(c.env, spot, now), warnings(c.env, spot, now)]);
    const today = dayAt(f.zone, now), ahead = f.hours.filter((h) => Date.parse(h.at) + HOUR > now), rest = ahead.filter((h, i) => dayAt(f.zone, Date.parse(h.at)) === today || i < 6);
    return { place: spot.label, lat: spot.lat, lon: spot.lon, zone: f.zone, say: sayHours(rest, false), why: why(f), now: f.now, hours: ahead.slice(0, 48), days: f.days.filter((d) => d.date >= today), warnings: w.all, checked: w.checked, updated: iso(f.updated), credit: CREDIT };
  },
  'weather.find': async (c: Context<'weather.find', Env>) => ({ places: await find(c.env, c.query.q, +c.now) }),
};
/** A day's own strip: what's left of today, and at least the next twelve hours; all of any other day. */
export function strip(f: Forecast, from: number, to: number, now: number): { hours: Hour[]; say: string } | null {
  const inside = f.hours.filter((h) => { const t = Date.parse(h.at); return t < to && t + HOUR > from; }); if (!inside.length) return null;
  if (now < from || now >= to) return { hours: inside, say: sayHours(inside.filter((h) => h.time >= '06:00' && h.time < '22:00'), true) };
  const left = inside.filter((h) => Date.parse(h.at) + HOUR > now), more = f.hours.filter((h) => Date.parse(h.at) + HOUR > now).slice(0, 12);
  return { hours: more.length > left.length ? more : left, say: sayHours(left.length >= 3 ? left : more.slice(0, 6), false) };
}
