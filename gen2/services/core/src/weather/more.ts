// Good times to be outside, what's changed since yesterday, how a day compares with other years, and the sun on their panels. It's beside the
// forecast and never holds it up: each part comes by itself, and one that can't be had is named.
import type { AnswerOf } from '@inflite/contract';
import type { Context, Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { visible } from '../spaces.ts';
import { DAY, MIN } from '../views/when.ts';
import { ARCHIVE, count, purseFor, take } from './budget.ts';
import { changedSince } from './changed.ts';
import { asItWas, ask, beside, finer, forecast, shore, type WeatherEnv } from './forecast.ts';
import { compared, lastYear, spanOf, squeeze, type Record30 } from './normal.ts';
import { homeOf } from './places.ts';
import { roofsAt, sunOn, type Roof } from './solar.ts';
import { OUTINGS, USUAL, alsoGood, goodTimes, type Also, type Outing } from './times.ts';
import { PLAIN, type Reads } from './units.ts';

type C = Context<'weather.more', Env>; type Spot = { lat: number; lon: number };
const two = (n: number) => Math.round(n * 100) / 100, same = (a: Spot, b: Spot) => two(a.lat) === b.lat && two(a.lon) === b.lon;
/** Whether it's about their home, or a place they've saved. */
async function theirs({ env, actor, now }: C, spot: Spot): Promise<boolean> {
  if (!actor) return false; const home = await homeOf(env, actor, +now); if (home && same(home, spot)) return true;
  // (as near as rounding can put it, which is all that's sent)
  return !!await env.DB.prepare("SELECT 1 FROM items WHERE type = 'place' AND deleted IS NULL AND json_extract(data, '$.saved') = 1 AND abs(json_extract(data, '$.lat') - ?2) < .0051 AND abs(json_extract(data, '$.lon') - ?3) < .0051 AND space IN (SELECT value FROM json_each(?1)) LIMIT 1").bind(JSON.stringify(await visible(env.DB, actor)), spot.lat, spot.lon).first();
}
/** What they like to be outside for, and their solar panels. Until they've said, and signed out, a run, a walk and a ride, and no panels. */
async function wanted({ env, actor }: C): Promise<{ outings: Outing[]; also: Also[]; roofs: Roof[] }> {
  const row = actor && await env.DB.prepare('SELECT data FROM weather_choices WHERE account = ?1').bind(actor.account).first<{ data: string }>(), had = row ? JSON.parse(row.data) as { outings?: Outing[]; also?: Also[]; roofs?: Roof[] } : {};
  return { outings: (had.outings ?? USUAL).filter((x) => Object.hasOwn(OUTINGS, x)), also: had.also ?? [], roofs: had.roofs ?? [] };
}

/* ---- the thirty years ---- */
/** About no one in particular, so a tenth of a degree, which is some ten kilometres. */
const cellOf = (s: Spot) => { const tenth = (n: number) => (Math.round(n * 10) / 10 + 0).toFixed(1); return { lat: tenth(s.lat), lon: tenth(s.lon) }; };
/** What thirty years of three figures count as, how many new places an account may have asked for in a day, and how many may be asked for in a minute by everyone here (they stop us at 600 a minute as well). */
const COST = 235, NEW = 2, PACE = 2;
/** Asks the archive for a place, once a year. It's a great deal to ask, so not twice at once, and not for the third new place in a day. One that isn't asked for isn't one of the two. */
async function askArchive({ env, actor, now: at }: C & { actor: NonNullable<C['actor']> }, { lat, lon }: { lat: string; lon: string }, upto: number): Promise<Record30 | null> {
  const db = env.DB, now = +at, cell = `${lat},${lon}`, day = new Date(now).toISOString().slice(0, 10), span = spanOf(upto), mine = (n: number, most: number) => count(db, `climate:${actor.account}:${day}`, n, most, Date.parse(day) + DAY);
  if (!await take(db, 'in', 0, { most: ARCHIVE - COST }) || await mine(0, NEW - 1) === null) return null;
  if (!await db.prepare("INSERT INTO cache (key, value, until) VALUES (?1, '1', ?2) ON CONFLICT (key) DO UPDATE SET until = ?2 WHERE until <= ?3 RETURNING key").bind(`climate-asked:${cell}`, now + MIN, now).first()) return null;
  if (await count(db, `climate-pace:${Math.floor(now / MIN)}`, 1, PACE, now + MIN) === null || await mine(1, NEW) === null) return null;
  const j = await ask(db, `${(env as WeatherEnv).ARCHIVE_URL ?? 'https://archive-api.open-meteo.com'}/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${span.start}&end_date=${span.end}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&models=era5_seamless&timezone=auto`, 'in', { cost: COST, most: ARCHIVE, wait: 25_000 });
  const r = squeeze(j, span.start, span.end); if (r) await db.prepare('INSERT INTO climate (cell, upto, data, made) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (cell) DO UPDATE SET upto = ?2, data = ?3, made = ?4').bind(cell, upto, JSON.stringify(r), now).run();
  return r;
}
/** The thirty years there, or null. Signed out it's never asked for, nor given when it's kept: that would tell a stranger that somebody here has looked at the place. */
async function yearsAt(c: C, spot: Spot): Promise<Record30 | null> {
  const { actor } = c; if (!actor) return null; const cell = cellOf(spot), upto = lastYear(+c.now), had = await c.env.DB.prepare('SELECT upto, data FROM climate WHERE cell = ?1').bind(`${cell.lat},${cell.lon}`).first<{ upto: number; data: string }>();
  if (had && had.upto >= upto) return JSON.parse(had.data) as Record30; const asked = askArchive({ ...c, actor }, cell, upto);
  // (last year's will do while the new year's is on its way)
  if (had) { c.later(asked.catch(() => null)); return JSON.parse(had.data) as Record30; } return await beside(c, asked, 6000) ?? null;
}

export const moreViews: Pick<Handlers<'core', Env>, 'weather.more'> = {
  'weather.more': async (c): Promise<AnswerOf<'weather.more'>> => {
    const now = +c.now, q = c.query, u = c.actor?.units, o: Reads = { ...u, temp: q.temp ?? u?.temp ?? PLAIN.temp, rain: q.rain ?? u?.rain ?? PLAIN.rain };
    const spot = { lat: two(q.lat), lon: two(q.lon) }, [mine, { outings, also, roofs }] = await Promise.all([theirs(c, spot), wanted(c)]), purse = purseFor(c.actor, mine), wet = outings.some((x) => x === 'swim' || x === 'sail'), panels = roofsAt(roofs, spot);
    const [f, then, years, fine, water, sun] = await Promise.all([forecast(c.env, spot, now, purse, { later: c.later }), asItWas(c.env.DB, spot, now), yearsAt(c, spot), also.length ? beside(c, finer(c.env, spot, now, purse)) : undefined, wet ? beside(c, shore(c.env, spot, now, purse)) : undefined,
      // (their own roof is theirs, whether or not where it is has been saved)
      panels.length ? beside(c, sunOn(c.env, panels, now, purseFor(c.actor, true)), 4000) : undefined]);
    const ahead = f.hours.some((h) => Date.parse(h.at) > now), normal = years && compared(years, f, now, o);
    return {
      ...(ahead ? goodTimes(f, spot, now, outings, o, water?.hours) : { best: [], none: [] }), also: fine ? alsoGood(f, fine, spot, now, also) : [], changed: then && changedSince(then, f, now, o), normal, solar: sun ? { days: sun.days } : null,
      missing: ([['best', ahead], ['changed', then], ['normal', normal], ['solar', sun || !panels.length]] as const).flatMap(([k, there]) => there ? [] : [k]),
    };
  },
};
