// Where someone's weather is for: home, the places they've saved, and anywhere that can be found by its name.
import type { Actor, AnswerOf, ItemData } from '@inflite/contract';
import { gen1Json, type Context } from '@inflite/server';
import type { Env } from '../env.ts';
import { visible } from '../spaces.ts';
import { DAY, HOUR, dayAt } from '../views/when.ts';
import { purseFor, type Purse } from './budget.ts';
import { apart, ask, atNow, beside, forecast, hourAt, kept, num, type Hour, type Spot, type WeatherEnv } from './forecast.ts';

/** What an answer of the first generation's calls a place, and where that is. Null for one that isn't anywhere. */
export const spotOf = (p: { name?: unknown; lat?: unknown; lon?: unknown } | null | undefined): Spot | null => { const lat = num(p?.lat), lon = num(p?.lon); return lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180 ? null : { label: String(p!.name ?? 'Home').slice(0, 100), lat, lon }; };
/** Whether their places have come across (../carry/weather.ts), so that nothing more is read there to show here. */
export const cameHere = async (db: D1Database, account: string) => !!await db.prepare("SELECT 1 FROM crossings WHERE account = ?1 AND area = 'weather' AND state = 'on'").bind(account).first();
/** The places someone saved in the first generation's Weather, home first, until they've come across. */
async function firsts(env: Env, actor: Actor, now: number): Promise<Spot[]> {
  if (!actor.gen1 || await cameHere(env.DB, actor.account)) return [];
  return kept(env.DB, `places1:${actor.account}`, now, HOUR, 0, async () => {
    const me = await gen1Json<{ data?: { places?: { name?: unknown; lat?: unknown; lon?: unknown }[] } }>(env, actor, 'weather', '/api/weather/me');
    return (Array.isArray(me.data?.places) ? me.data.places : []).slice(0, 50).flatMap((p) => spotOf(p) ?? []);
  });
}
interface Saved { id: string; label: string; lat: number; lon: number }
/** What's saved here, by them or in a space they share. */
async function savedHere(db: D1Database, actor: Actor, most = 100): Promise<Saved[]> {
  const { results } = await db.prepare("SELECT id, title, data FROM items WHERE type = 'place' AND deleted IS NULL AND json_extract(data, '$.saved') = 1 AND space IN (SELECT value FROM json_each(?1)) ORDER BY title COLLATE NOCASE, id LIMIT ?2").bind(JSON.stringify(await visible(db, actor)), most).all<{ id: string; title: string; data: string }>();
  return results.map((r) => { const { lat, lon } = JSON.parse(r.data) as ItemData['place']; return { id: r.id, label: r.title, lat, lon }; });
}
/** A place of theirs here, and what a choice calls it: 'home', or its item. */
export interface Here extends Spot { key: string }
/** Home, then what's saved here: all that someone can choose to be told of. */
export const keysHere = async (env: Env, actor: Actor): Promise<Here[]> => [...actor.home ? [{ key: 'home', label: actor.home.label, lat: actor.home.lat, lon: actor.home.lon }] : [], ...(await savedHere(env.DB, actor, 500)).map(({ id, ...at }) => ({ key: id, ...at }))];
/** Which of those is the same place, near enough: one that's called the same, or home, or the nearest. (What the first generation tells of is only known to within half a mile, which may be nearer to another of theirs) */
export const keyAt = (all: Here[], at: { name?: string; lat: number; lon: number }): Here | undefined => { const by = all.filter((p) => apart(p, at) <= 2), name = at.name?.trim().toLowerCase(); return by.find((p) => p.label.trim().toLowerCase() === name) ?? by.find((p) => p.key === 'home') ?? by.sort((a, b) => apart(a, at) - apart(b, at))[0]; };
/** Where someone's home is: as they set it, else the first place saved in the first generation's Weather. */
export async function homeOf(env: Env, actor: Actor | null, now = Date.now()): Promise<Spot | null> {
  if (!actor) return null; if (actor.home) return actor.home;
  try { return (await firsts(env, actor, now))[0] ?? null; } catch { return null; }
}
/** The weather for an item's own time and place: at its place if it has one, at home if it hasn't. Null when it's not known. */
export async function weatherFor(env: Env, actor: Actor, when: number, spot?: { lat: number; lon: number } | null): Promise<Hour | null> {
  if (Math.abs(when - Date.now()) > 16 * DAY) return null;
  try {
    // (home is often what it's given, by whoever worked out where something is)
    const where = spot ?? await homeOf(env, actor), theirs = !spot || (spot.lat === actor.home?.lat && spot.lon === actor.home.lon);
    return where ? hourAt(await forecast(env, where, Date.now(), purseFor(actor, theirs)), when) : null;
  } catch { return null; }
}
/** Places by that name, anywhere. */
export async function find(env: Env, q: string, now: number, purse: Purse): Promise<AnswerOf<'weather.find'>['places']> {
  const word = q.trim().toLowerCase().slice(0, 100);
  return kept(env.DB, `place:${word}`, now, DAY, 6 * DAY, async () => {
    const j = await ask(env.DB, `${(env as WeatherEnv).PLACES_URL ?? 'https://geocoding-api.open-meteo.com'}/v1/search?${new URLSearchParams({ name: word, count: '10', language: 'en', format: 'json' })}`, purse, { again: 3000 });
    return (Array.isArray(j.results) ? j.results as Record<string, unknown>[] : []).flatMap((p) => { const lat = num(p.latitude), lon = num(p.longitude); return typeof p.name !== 'string' || lat === null || lon === null ? [] : [{ label: p.name, detail: [...new Set([p.admin2, p.admin1, p.country].filter((x): x is string => typeof x === 'string' && x !== p.name))].slice(-2).join(', ') || undefined, ...(typeof p.admin2 === 'string' && p.admin2 ? { area: p.admin2 } : {}), lat, lon }]; });
  });
}
/** Home, then what's saved here, then what's saved only in the first generation, and how it is at each. */
export async function placesOf(c: Context<'weather.places', Env>): Promise<AnswerOf<'weather.places'>> {
  const now = +c.now, home = await homeOf(c.env, c.actor, now);
  const all: (Spot & { id?: string; home?: boolean })[] = home ? [{ label: home.label, lat: home.lat, lon: home.lon, home: true }] : [], same = (s: Spot) => all.some((x) => !x.id && Math.abs(x.lat - s.lat) < .02 && Math.abs(x.lon - s.lon) < .02);
  all.push(...await savedHere(c.env.DB, c.actor));
  for (const s of await firsts(c.env, c.actor, now).catch(() => [])) if (!same(s) && !all.some((x) => x.id && apart(x, s) < 2)) all.push(s);
  // (more than a screenful are named, but not each asked about)
  const how = async (s: Spot, i: number) => { if (i >= 12) return null; const f = await beside(c, forecast(c.env, s, now, purseFor(c.actor, true), { later: c.later }), 4000); if (!f) return null; const d = f.days.find((x) => x.date === dayAt(f.zone, now)), at = atNow(f, now).now; return d ? { temp: at.temp, sky: at.sky, label: at.label, high: d.high, low: d.low } : null; };
  return { places: await Promise.all(all.map(async (s, i) => ({ ...s, now: await how(s, i) }))) };
}
