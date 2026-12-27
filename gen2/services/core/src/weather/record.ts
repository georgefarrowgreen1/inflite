// How close the forecast's been: what it said a day ahead, against what the nearest airport reported. Then the forecast is put right by what it usually
// gets wrong there. The reports are the Aviation Weather Center's, which covers the world and needs no key. Each is asked for by the server, for a square
// about the place, and kept.
import { Refused, type AnswerOf } from '@inflite/contract';
import type { Context, Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { DAY, HOUR, MIN, dayAt, isZone, timeAt } from '../views/when.ts';
import { count, purseFor, type Purse } from './budget.ts';
import { RECORD, apart, ask, at, canWait, cellOf, clamp, forecast, kept, needed, num, recordKey, tenth, type By, type WeatherEnv } from './forecast.ts';

export type Record15 = NonNullable<AnswerOf<'weather.record'>['record']> & { by: By };
/** A report as it's sent. Wind is in knots. */
export interface Report { obsTime: number; temp: number | null; wspd: number | null }
/** `height`: in metres. */
interface Station { id: string; name: string; lat: number; lon: number; km: number }
const KT = 1.852, LEAST = 5, WHOLE = 18, NEAR = 40, LEVEL = 250, WILD = 15, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, hundredth = (n: number) => Math.round(n * 100) / 100 || 0;
const middle = (a: number[]) => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i]! : (s[i - 1]! + s[i]!) / 2; };
/** The same reading for eighteen hours, while it should have changed by two degrees or more: the thermometer had stopped. */
const stuck = (d: { said: number; was: number }[]) => d.some((_, i) => { const run = d.slice(i, i + WHOLE), said = run.map((x) => x.said); return run.length === WHOLE && run.every((x) => x.was === run[0]!.was) && Math.max(...said) - Math.min(...said) >= 2; });
/** A few days count for less than many. */
const ease = (v: number, days: number) => v * days / (days + 3);

/* ---- judging it ---- */
/** What it said a day ahead against what was, on days with reports enough to have caught the warmest and the coldest of them. Null where there's too little to go by. Pure. */
export function judged(j: Record<string, unknown>, reports: Report[], now: number): Pick<Record15, 'days' | 'high' | 'low' | 'by'> | null {
  const h = j?.hourly as Record<string, unknown> | undefined, zone = typeof j?.timezone === 'string' && isZone(j.timezone) ? j.timezone : 'UTC', t0 = Array.isArray(h?.time) ? num(h.time[0]) : null; if (t0 === null || !Array.isArray(reports)) return null;
  // (each report belongs to the hour it's nearest: most come ten minutes before one. What can't be so, or is wildly far from what was said, is a fault in the thermometer or the report)
  const by = new Map<number, { said: number; t: number[]; w: number[] }>(); for (const r of reports) { const t = num(r?.obsTime), temp = num(r?.temp), w = num(r?.wspd); if (t === null || temp === null) continue; const i = Math.round((t - t0) / 3600), said = at(h, 'temperature_2m_previous_day1', i); if (said === null || temp < -90 || temp > 60 || Math.abs(temp - said) > WILD) continue; const x = by.get(i) ?? { said, t: [], w: [] }; x.t.push(temp); if (w !== null && w >= 0 && w <= 200) x.w.push(w * KT); by.set(i, x); }
  const days = new Map<string, { block: number; said: number; was: number; wind: [number, number] | null }[]>(), today = dayAt(zone, now);
  for (const [i, x] of [...by].sort(([a], [b]) => a - b)) { const wind = at(h, 'wind_speed_10m_previous_day1', i), t = (t0 + i * 3600) * 1000, day = dayAt(zone, t); if (day >= today) continue; days.set(day, [...days.get(day) ?? [], { block: Math.floor(Number(timeAt(zone, t).slice(0, 2)) / 3), said: x.said, was: mean(x.t), wind: wind !== null && wind >= 5 && x.w.length ? [wind, mean(x.w)] : null }]); }
  const whole = [...days.values()].filter((d) => d.length >= WHOLE && !stuck(d)), n = whole.length; if (n < LEAST) return null; const out = (of: (...v: number[]) => number) => tenth(mean(whole.map((d) => Math.abs(of(...d.map((x) => x.said)) - of(...d.map((x) => x.was))))));
  // (the middle one of the days, so that one bad day says no more than any other)
  const usual = (each: (d: typeof whole[number]) => number | null) => { const all = whole.flatMap((d) => each(d) ?? []); return all.length < LEAST ? null : ease(middle(all), all.length); };
  const temp = Array.from({ length: 8 }, (_, b) => hundredth(clamp(usual((d) => { const its = d.filter((x) => x.block === b); return its.length ? mean(its.map((x) => x.said - x.was)) : null; }) ?? 0, -3, 3)));
  const wind = usual((d) => { const its = d.flatMap((x) => x.wind ? [x.wind] : []); return its.length ? mean(its.map((w) => w[1])) / mean(its.map((w) => w[0])) - 1 : null; });
  return { days: n, high: out(Math.max), low: out(Math.min), by: { temp, wind: hundredth(clamp(1 + (wind ?? 0), .75, 1.35)) } };
}
const tidy = (s: unknown) => String(s ?? '').replace(/\//g, ' ').replace(/\bArpt\b/g, 'Airport').replace(/\bIntl\b/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
/** Those near enough to say what it's like here, the nearest first; and, where it's known how high here is, at about that height. */
export const stationsIn = (list: unknown, spot: { lat: number; lon: number; height?: number }): Station[] => (Array.isArray(list) ? list as Record<string, unknown>[] : []).flatMap((s): Station[] => {
  const lat = num(s?.lat), lon = num(s?.lon), id = s?.icaoId; if (lat === null || lon === null || typeof id !== 'string' || !/^[A-Z0-9]{3,5}$/.test(id) || !Array.isArray(s.siteType) || !s.siteType.includes('METAR')) return []; const high = num(s.elev), km = apart(spot, { lat, lon }); if (spot.height !== undefined && (high === null || Math.abs(high - spot.height) > LEVEL)) return []; return km <= NEAR ? [{ id, name: tidy(s.site) || id, lat, lon, km }] : [];
}).sort((a, b) => a.km - b.km).slice(0, 3);

/* ---- asking ---- */
const DOWN = 'How close it’s been can’t be worked out just now.';
/** They'll take a hundred a minute from us. This is well inside it. */
async function reports(env: WeatherEnv, path: string, now: number): Promise<unknown> {
  if (await count(env.DB, `airport-pace:${Math.floor(now / MIN)}`, 1, 30, now + MIN) === null) throw new Refused('source_down', DOWN);
  try { const r = await fetch(`${env.AIRPORT_URL ?? 'https://aviationweather.gov'}/api/data/${path}&format=json`, { headers: { accept: 'application/json', 'user-agent': 'weather/1.0' }, signal: AbortSignal.timeout(8000) }); if (r.status === 204) return []; const j: unknown = r.ok && await r.json(); if (Array.isArray(j)) return j; } catch { /* said below */ } throw new Refused('source_down', DOWN);
}
/** The record near a place, worked out twice a day at the most. */
export async function recordAt(env: WeatherEnv, spot: { lat: number; lon: number }, now: number, purse: Purse): Promise<Record15 | null> {
  const db = env.DB, { lat, lon } = cellOf(spot), here = { lat: Number(lat), lon: Number(lon) };
  return kept(db, recordKey(spot), now, RECORD.fresh, RECORD.stale, async () => {
    // (a square of a tenth of a degree, so that many places near each other ask the same)
    const [a, o] = [here.lat, here.lon].map((n) => Math.round(n * 10) / 10) as [number, number], box = [a - .4, o - .6, a + .4, o + .6].map((n) => n.toFixed(1)).join(','), list = await kept(db, `airports:${box}`, now, 7 * DAY, 30 * DAY, () => reports(env, `stationinfo?bbox=${box}`, now)); if (!stationsIn(list, here).length) return null;
    const { height } = await forecast(env, spot, now, purse); if (height === undefined) throw new Refused('source_down', DOWN);
    // (what's shut at night can't say how cold it got, so the next is tried)
    for (const s of stationsIn(list, { ...here, height })) {
      const r = await kept(db, `airport:${s.id}`, now, 12 * HOUR, 36 * HOUR, async () => { const was = await reports(env, `metar?ids=${s.id}&hours=360`, now); return judged(await ask(db, `${env.EARLIER_URL ?? 'https://previous-runs-api.open-meteo.com'}/v1/forecast?latitude=${s.lat.toFixed(2)}&longitude=${s.lon.toFixed(2)}&hourly=temperature_2m_previous_day1,wind_speed_10m_previous_day1&past_days=14&forecast_days=1&timezone=auto&timeformat=unixtime&wind_speed_unit=kmh`, purse, { cost: 2, ...canWait(purse) }), was as Report[], now); });
      // (the further off it is, the less it says of here)
      if (r) { const share = 1 - s.km / NEAR, by = { temp: r.by.temp.map((x) => hundredth(x * share)), wind: hundredth(1 + (r.by.wind - 1) * share) }; return { station: s.name, km: Math.round(s.km), ...r, by, corrected: needed(by) }; }
    }
    return null;
  });
}
/** The same, for whoever's looking at the forecast there: after they've been answered, for the next time, if it's due. Once in half an hour at the most, so that a source that's down isn't asked by everyone who looks. */
export async function recordFor(env: WeatherEnv, spot: { lat: number; lon: number }, now: number, purse: Purse): Promise<void> {
  try {
    if (await env.DB.prepare('SELECT 1 FROM cache WHERE key = ?1 AND until > ?2').bind(recordKey(spot), now + RECORD.stale).first() || await count(env.DB, `${recordKey(spot)}:tried:${Math.floor(now / (30 * MIN))}`, 1, 1, now + HOUR) === null) return; await recordAt(env, spot, now, purse);
  } catch { /* another time */ }
}

export const recordView: Pick<Handlers<'core', Env>, 'weather.record'> = {
  'weather.record': async (c: Context<'weather.record', Env>) => { const r = await recordAt(c.env, c.query, +c.now, purseFor(c.actor)); return { record: r && { station: r.station, km: r.km, days: r.days, high: r.high, low: r.low, corrected: r.corrected } }; },
};
