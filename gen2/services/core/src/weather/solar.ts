// The sun on someone's solar panels, today and tomorrow: Open-Meteo's sunlight on a surface that faces their way at their
// slope (global tilted irradiance, in W/m²). A sunny spell is an hour or more with at least half the day's best on a roof,
// and enough of it to be worth having. The first InFlite's sums (weather/solar.js there), and its switch for being told.
import { Refused, type Actor, type AnswerOf } from '@inflite/contract';
import { gen1Json, iso } from '@inflite/server';
import type { Env } from '../env.ts';
import { clip } from '../views/say.ts';
import { DAY, HOUR, MIN, addDays, dayAt, isZone, startOf, timeAt } from '../views/when.ts';
import type { Purse } from './budget.ts';
import { apart, ask, at, cellOf, kept, num, type Spot, type WeatherEnv } from './forecast.ts';
import type { Theirs } from './older.ts';
import { cameHere } from './places.ts';
import { light } from './sun.ts';

export type Roof = AnswerOf<'weather.choices'>['choices']['roofs'][number];
export type SunDay = NonNullable<AnswerOf<'weather.more'>['solar']>['days'][number]; type Spell = SunDay['sunny'][number];
/** How far from due south each way is, in degrees, with west ahead of it: how Open-Meteo asks. */
const SOUTH: Record<Roof['faces'], number> = { s: 0, sw: 45, w: 90, nw: 135, n: 180, ne: -135, e: -90, se: -45 };
/** What panels are rated in, in W/m²; the least that's worth saying, a fifth of that; what share of the best hour is as good as the best; and what's left of it after the wires, the heat and the dust. */
const FULL = 1000, ENOUGH = 200, AS_GOOD = .85, LEFT = .8;
export const MOST_ROOFS = 6, NEAR = 2;

/* ---- the sums ---- */
/** The light on one roof by the hour, from the one that starts at `from`. */
export interface Lit { zone: string; from: number; by: (number | null)[] }
/** Hours next to each other, put together. */
function spellsOf(hours: number[]): Spell[] {
  const out: { from: number; to: number }[] = []; for (const t of hours) { const last = out[out.length - 1]; if (last?.to === t) last.to = t + HOUR; else out.push({ from: t, to: t + HOUR }); } return out.map((s) => ({ from: iso(s.from), to: iso(s.to) }));
}
/** One day of it, for all of them together and for each. Null when it isn't known. A roof whose size isn't known counts as the usual one of theirs does. */
export function sunDay(all: { roof: Roof; lit: Lit }[], zone: string, date: string): SunDay | null {
  const hours: number[] = []; for (let t = startOf(zone, date); t < startOf(zone, addDays(date, 1)); t += HOUR) hours.push(t); const on = (l: Lit, t: number) => l.by[Math.round((t - l.from) / HOUR)] ?? null;
  if (!all.length || all.some(({ lit }) => hours.every((t) => on(lit, t) === null))) return null;
  const sizes = all.flatMap(({ roof }) => roof.kw ?? []), usual = sizes.length ? sizes.reduce((a, b) => a + b, 0) / sizes.length : 1, size = all.map(({ roof }) => roof.kw ?? usual), whole = size.reduce((a, b) => a + b, 0);
  const each = all.map(({ roof, lit }) => { const best = Math.max(0, ...hours.map((t) => on(lit, t) ?? 0)), least = Math.max(ENOUGH, best / 2); return { roof, sunny: hours.filter((t) => (on(lit, t) ?? 0) >= least) }; });
  const power = hours.map((t) => all.reduce((n, { lit }, i) => n + (on(lit, t) ?? 0) * size[i]!, 0) / whole / FULL), any = hours.filter((t) => each.some((e) => e.sunny.includes(t))), top = power.indexOf(Math.max(...power)); let a = top, z = top;
  while (a > 0 && power[a - 1]! >= power[top]! * AS_GOOD) a--; while (z < hours.length - 1 && power[z + 1]! >= power[top]! * AS_GOOD) z++;
  // (what's too little to round to anything is the dark)
  const lit = power.map((p) => p >= .005), first = lit.indexOf(true), last = lit.lastIndexOf(true), kwh = power.reduce((n, p) => n + p, 0) * whole * LEFT;
  return { date, sunny: spellsOf(any), best: any.length ? { from: iso(hours[a]!), to: iso(hours[z]! + HOUR) } : null, ...(sizes.length === all.length ? { kwh: kwh < 10 ? Math.round(kwh * 10) / 10 : Math.round(kwh) } : {}),
    hours: first < 0 ? [] : hours.slice(first, last + 1).map((t, i) => ({ at: iso(t), power: Math.min(1, Math.round(power[first + i]! * 100) / 100) })), each: each.map(({ roof, sunny }) => ({ roof: roof.id, name: roof.name, sunny: spellsOf(sunny) })) };
}

/* ---- asking for it ---- */
const DOWN = 'The forecast isn’t answering. Try again in a few minutes.';
/** The light on a roof like it, anywhere within a few kilometres: whose it is isn't asked, or kept. */
function litOn(env: Env, roof: Roof, now: number, purse: Purse): Promise<Lit> {
  const { lat, lon } = cellOf(roof);
  return kept(env.DB, `panels:${lat},${lon}:${roof.faces}:${roof.pitch}`, now, HOUR, 6 * HOUR, async () => {
    const j = await ask(env.DB, `${(env as WeatherEnv).FORECAST_URL ?? 'https://api.open-meteo.com'}/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=global_tilted_irradiance&tilt=${roof.pitch}&azimuth=${SOUTH[roof.faces]}&forecast_days=3&timezone=auto&timeformat=unixtime`, purse), h = j.hourly as Record<string, unknown> | undefined;
    const times = Array.isArray(h?.time) ? h.time as unknown[] : [], from = num(times[0]), by = times.map((_, i) => { const w = at(h, 'global_tilted_irradiance', i + 1); return w === null ? null : Math.max(0, Math.round(w)); }); if (from === null || by.every((w) => w === null)) throw new Refused('source_down', DOWN);
    // (the light, like rain, is given for the hour before)
    return { zone: typeof j.timezone === 'string' && isZone(j.timezone) ? j.timezone : 'UTC', from: from * 1000, by };
  });
}
/** Today and tomorrow for these, which are all in one place. One roof that can't be had would make the rest of them wrong, so then it's none. */
export async function sunOn(env: Env, roofs: Roof[], now: number, purse: Purse): Promise<{ zone: string; days: SunDay[] }> {
  const all = await Promise.all(roofs.map(async (roof) => ({ roof, lit: await litOn(env, roof, now, purse) }))), zone = all[0]!.lit.zone, today = dayAt(zone, now), days = [today, addDays(today, 1)].flatMap((d) => sunDay(all, zone, d) ?? []);
  if (days[0]?.date !== today) throw new Refused('source_down', DOWN); return { zone, days };
}
/** Those at a place, as near as its forecast is. */
export const roofsAt = (roofs: Roof[], spot: { lat: number; lon: number }) => roofs.filter((r) => apart(r, spot) <= NEAR);
/** Those that are together, together. */
export function byPlace(roofs: Roof[]): Roof[][] { const out: Roof[][] = []; for (const r of roofs) { const near = out.find((g) => apart(g[0]!, r) <= NEAR); if (near) near.push(r); else out.push([r]); } return out; }

/* ---- being told ---- */
/** How long before a spell it's told of, how long after it began it's still news, and how often to look by day. */
const AHEAD = 90 * MIN, LATE = 30 * MIN, LOOKS = 30 * MIN;
/** The spell that's worth a notice now: one that's about to start, or just has. */
export function sunSoon(day: SunDay | undefined, now: number): { from: number; to: number } | null { const s = day?.sunny.find((x) => Date.parse(x.to) > now), from = s ? Date.parse(s.from) : 0; return s && from - now <= AHEAD && now - from <= LATE ? { from, to: Date.parse(s.to) } : null; }
/** How long that notice is any use. */
export const sunUntil = (s: { from: number }) => s.from + LATE;
/** "Sun on your panels from about 11:00", and "Lewes: until about 15:00, at its best 12:00 to 14:00. A good time for the washing machine." */
export function saySun(s: { from: number; to: number }, best: Spell | null, label: string, zone: string, now: number): { title: string; body: string } {
  const good = best && Date.parse(best.from) > now && Date.parse(best.from) < s.to ? `, at its best ${timeAt(zone, Date.parse(best.from))} to ${timeAt(zone, Date.parse(best.to))}` : '';
  return { title: s.from <= now ? 'Sun on your panels now' : `Sun on your panels from about ${timeAt(zone, s.from)}`, body: `${clip(label, 60)}: until about ${timeAt(zone, s.to)}${good}. A good time for the washing machine.` };
}
/** When to look again: every half hour while it's light, and otherwise once it's nearly light. */
export function nextLook(now: number, p: Pick<Spot, 'lat' | 'lon'>): number {
  if (light(now, p)) return now + LOOKS; for (let t = now + LOOKS; t < now + DAY; t += LOOKS) if (light(t + AHEAD, p)) return t; return now + DAY / 2;
}

/* ---- from the older InFlite ---- */
const NOTIFY = '/api/account/today/notify', cached = (account: string) => `older-sun:${account}`;
interface Told { weather?: { on?: number; solar?: { alert?: boolean } | null } }
const tells = (t: Told) => !!t.weather?.on && !!t.weather.solar?.alert;
/** Its panels, as it keeps them, made ours. Turned off there they aren't wanted. (Before it had several it had one, with no name) */
export function roofsFrom(settings: Record<string, unknown> | null): Roof[] {
  const s = settings?.solar as Record<string, unknown> | null | undefined; if (!s || typeof s !== 'object' || !s.on) return []; const ids = new Set<string>(), word = (v: unknown, most: number) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, most).trim() : '';
  return (Array.isArray(s.zones) ? s.zones as unknown[] : [{ ...s, place: s.name, name: '' }]).flatMap((v, i): Roof[] => {
    const z = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, lat = num(z.lat), lon = num(z.lon), pitch = num(z.pitch), kw = num(z.kw), faces = String(z.faces).toLowerCase(); if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return [];
    let id = word(z.id, 24) || `z${i + 1}`; while (ids.has(id)) id = `${id}b`; ids.add(id);
    return [{ id, name: word(z.name, 24) || 'Roof', ...toKm({ lat, lon }), place: word(z.place, 100) || 'Home', faces: Object.hasOwn(SOUTH, faces) ? faces as Roof['faces'] : 's', pitch: pitch !== null && pitch >= 0 && pitch <= 90 ? Math.round(pitch) : 35, kw: kw !== null && kw >= .1 && kw <= 50 ? kw : null }];
  }).slice(0, MOST_ROOFS);
}
/** To about a kilometre, which is more than a forecast knows. */
export const toKm = <T extends { lat: number; lon: number }>(r: T): T => ({ ...r, lat: Math.round(r.lat * 100) / 100 + 0, lon: Math.round(r.lon * 100) / 100 + 0 });
/** Whether it still tells them, and whether that can be stopped: only once what's theirs has come across. Null: it doesn't. */
export async function olderSun(env: Env, actor: Actor, now: number): Promise<{ ready: boolean } | null> {
  if (!actor.gen1) return null; const [told, ready] = await Promise.all([kept(env.DB, cached(actor.account), now, 10 * MIN, DAY, async () => tells(await gen1Json<Told>(env, actor, 'account', NOTIFY))), cameHere(env.DB, actor.account)]); return told ? { ready } : null;
}
/** Whether that reaches them, by all that Weather keeps for them there. */
export const sunOf = ({ devices, data: { settings: s } }: Theirs) => devices > 0 && roofsFrom(s).length > 0 && (s!.solar as { alert?: unknown }).alert !== false;
/** Turns it on or off there, and only that. Refused if it can't be, or if it didn't take. (Until it's known to be off, that it was on is still what's said) */
export async function sunThere(env: Env, actor: Actor, on: boolean): Promise<void> {
  const forget = env.DB.prepare('DELETE FROM cache WHERE key = ?1').bind(cached(actor.account)); if (on) await forget.run();
  const t = await gen1Json<Told>(env, actor, 'account', NOTIFY, { method: 'PATCH', body: JSON.stringify({ weather: { solar: on } }) }); await forget.run();
  // (with no panels there any more, there's nothing to turn on)
  if (!!t.weather?.solar?.alert !== on && !(on && t.weather && !t.weather.solar)) throw new Refused('source_down');
}
/** Stops it there, once they're told from here. That it was on is written down first, for going back. */
export async function stopOlder(env: Env, actor: Actor, now: number): Promise<void> {
  if (!(await olderSun(env, actor, now))?.ready) return;
  await env.DB.prepare("UPDATE crossings SET kept = json_set(kept, '$.sun', json('true')) WHERE account = ?1 AND area = 'weather'").bind(actor.account).run(); await sunThere(env, actor, false);
}
/** Going back: it tells them again, and then this doesn't. Nothing here changes unless it does. */
export async function sunBack(env: Env, actor: Actor, now: number): Promise<void> {
  const db = env.DB, me = actor.account; if (!await db.prepare("SELECT 1 FROM crossings WHERE account = ?1 AND area = 'weather' AND json_extract(kept, '$.sun') = 1").bind(me).first()) return; await sunThere(env, actor, true);
  await db.batch([db.prepare("UPDATE weather_choices SET data = json_set(data, '$.sun', json('false')), updated = ?2 WHERE account = ?1").bind(me, now), db.prepare("UPDATE crossings SET kept = json_remove(kept, '$.sun', '$.sunDue') WHERE account = ?1 AND area = 'weather'").bind(me)]);
}
