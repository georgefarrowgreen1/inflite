// How wet the ground is somewhere: the last three months' rain beside what's usual there at that time of year, from -1 (very dry) to 1 (very wet), for drawing how full a
// pool is and how green the grass. It's worked out once a week at the most for a place, to some ten kilometres, and only for somebody's home or a place they've saved. A
// forecast never waits for it nor fails by it: it has what's kept, or nothing, and anything newer is worked out once they've been answered.
import { count, kindOf, take, ARCHIVE, type Purse } from './budget.ts';
import { broke, type Env } from '../env.ts';
import { DAY, HOUR, addDays, wallOf } from '../views/when.ts';
import { ask, clamp, num, type WeatherEnv } from './forecast.ts';
import { lastYear, type Record30 } from './normal.ts';

type Spot = { lat: number; lon: number }; type Later = (p: Promise<unknown>) => void; type Rain = (number | null)[];
/** Fresh for a week, and still told for two more if a newer one can't be had. What's usual there is kept for a year. */
const WEEK = 7 * DAY, STALE = 14 * DAY, YEAR = 365 * DAY;
/** How many days' rain, and how few of them are enough to go by. */
const SPAN = 90, ENOUGH = 81;
/** What ten years of one figure count as (each fortnight a tenth), and the years they are. The three months are one. */
const COST = 27, YEARS = 10;
const cellOf = (s: Spot) => { const tenth = (n: number) => (Math.round(n * 10) / 10 + 0).toFixed(1); return `${tenth(s.lat)},${tenth(s.lon)}`; };

/** For the first of each month: how much falls in the three months before it, in mm, and how far that strays from one year to another. */
export type Usual = [mean: number, spread: number][];
/** The rain of the `SPAN` days before the `end`th, or null when too few of them are known. Those that aren't are taken to be like the rest. */
const fell = (rain: Rain, end: number): number | null => { if (end < SPAN || end > rain.length) return null; const known = rain.slice(end - SPAN, end).filter((x) => x !== null); return known.length < ENOUGH ? null : known.reduce((n, x) => n + x, 0) * SPAN / known.length; };
/** What's usual, from years of days' rain (mm). Null with fewer than five years to go by. */
export function usualOf(rain: Rain, start: string): Usual | null {
  const from = wallOf(start), first = Number(start.slice(0, 4)), last = first + Math.ceil(rain.length / 365), out: Usual = [];
  for (let m = 0; m < 12; m++) {
    const sums: number[] = []; for (let y = first; y <= last; y++) { const n = fell(rain, Math.round((Date.UTC(y, m, 1) - from) / DAY)); if (n !== null) sums.push(n); }
    if (sums.length < 5) return null; const mean = sums.reduce((a, b) => a + b, 0) / sums.length; out.push([Math.round(mean), Math.round(Math.sqrt(sums.reduce((a, b) => a + (b - mean) ** 2, 0) / sums.length))]);
  }
  return out;
}
/** Three months' rain (mm) up to a date beside what's usual then. Twice as far off as it usually strays is as wet, or as dry, as it goes; and where it hardly rains, or hardly varies, a shower or two makes no difference. */
export function wetness(mm: number, usual: Usual, date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number], k = (d - 1) / new Date(Date.UTC(y, m, 0)).getUTCDate(), a = usual[m - 1]!, b = usual[m % 12]!, mean = a[0] + (b[0] - a[0]) * k, spread = a[1] + (b[1] - a[1]) * k;
  return Math.round(clamp((mm - mean) / Math.max(spread, mean * .2, 15) / 2, -1, 1) * 100) / 100 + 0;
}
const daysOf = (j: Record<string, unknown>) => { const d = j.daily as Record<string, unknown> | undefined, time = Array.isArray(d?.time) ? d.time.filter((x) => typeof x === 'string') : [], v = Array.isArray(d?.precipitation_sum) ? d.precipitation_sum as unknown[] : []; return { time, rain: time.map((_, i) => num(v[i])) }; };
const put = (db: D1Database, key: string, v: unknown, until: number) => db.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2, until = ?3').bind(key, JSON.stringify(v), until).run();

/** What's usual there: kept, or from the thirty years if somebody has had those, or asked for. */
async function usualAt(env: WeatherEnv, cell: string, now: number, purse: Purse): Promise<Usual | null> {
  const db = env.DB, key = `rain-usual:${cell}`, had = await db.prepare('SELECT value FROM cache WHERE key = ?1 AND until > ?2').bind(key, now).first<string>('value'); if (had) return JSON.parse(had) as Usual;
  const row = await db.prepare('SELECT data FROM climate WHERE cell = ?1').bind(cell).first<string>('data'), years = row ? JSON.parse(row) as Record30 : null; let usual = years && usualOf(years.rain.map((x) => x === null ? null : x / 10), years.start);
  if (!usual) {
    const upto = lastYear(now), start = `${upto - YEARS}-10-01`, [lat, lon] = cell.split(','), { time, rain } = daysOf(await ask(db, `${env.ARCHIVE_URL ?? 'https://archive-api.open-meteo.com'}/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${start}&end_date=${upto}-12-31&daily=precipitation_sum&models=era5_seamless&timezone=auto`, purse, { cost: COST, most: ARCHIVE, wait: 20_000 }));
    usual = time[0] ? usualOf(rain, time[0]) : null;
  }
  if (usual) await put(db, key, usual, now + YEAR); return usual;
}
/** Works it out, if nobody has tried in the last day. It can always wait, so like the archive it stops well before the day's allowance does, and never has any of what's held back. */
async function workOut(env: WeatherEnv, cell: string, now: number, purse: Purse): Promise<void> {
  // (the first is only a look at whether there's room for it: asking and being told no isn't a try)
  if (!await take(env.DB, purse, 0, { most: ARCHIVE - COST }) || await count(env.DB, `ground-tried:${cell}:${Math.floor(now / DAY)}`, 1, 1, now + DAY + HOUR) === null) return;
  const usual = await usualAt(env, cell, now, purse), [lat, lon] = cell.split(','); if (!usual) return;
  const { time, rain } = daysOf(await ask(env.DB, `${env.FORECAST_URL ?? 'https://api.open-meteo.com'}/v1/forecast?latitude=${lat}&longitude=${lon}&daily=precipitation_sum&past_days=92&forecast_days=1&timezone=auto`, purse, { most: ARCHIVE }));
  // (up to the end of yesterday: today's is still a forecast)
  const mm = fell(rain, rain.length - 1), today = time.at(-1); if (mm !== null && today && addDays(time[0]!, time.length - 1) === today) await put(env.DB, `ground:${cell}`, wetness(mm, usual, today), now + WEEK + STALE);
}
/** What's known of it, to be spread into an answer. Signed out there's none, as with the thirty years: it would say that somebody here has looked at the place. */
export async function groundAt(env: Env, spot: Spot, now: number, purse: Purse, later?: Later): Promise<{ ground?: number }> {
  if (purse === 'out') return {}; const cell = cellOf(spot);
  try {
    const had = await env.DB.prepare('SELECT value, until FROM cache WHERE key = ?1 AND until > ?2').bind(`ground:${cell}`, now).first<{ value: string; until: number }>(), n = had && Number(had.value);
    if (kindOf(purse) === 'held' && later && !(had && had.until - STALE > now)) later(workOut(env, cell, now, `in${purse.slice(4)}` as Purse).catch(() => { /* another day */ }));
    return n !== null && Number.isFinite(n) ? { ground: n } : {};
  } catch (e) { broke('weather:ground', e); return {}; }
}
