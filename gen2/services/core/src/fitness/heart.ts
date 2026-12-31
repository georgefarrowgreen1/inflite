// A day of someone's heart: how fast it beat in each quarter of an hour, and its variability whenever the watch took it. It's sent again and again, each time
// with some of what's been sent before, so putting it in twice is the same as once. What it says of a night goes with their nights (./nights.ts), which is what the plan is judged by.
import type { HeartDay, Night } from '@inflite/contract';
import { together, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { addDays, dayAt, zoneOr } from '../views/when.ts';
import { keepNights, nightsOf } from './nights.ts';

type Beat = HeartDay['beats'][number]; type Took = HeartDay['hrv'][number];
interface Row { day: string; source: string; beats: string; hrv: string }
/** The quarters of an hour from midnight to six, and how many of them it takes to say how a night was. Variability is taken now and then, so up to nine. */
const SIX = 24, SOME = 8, NINE = 540, mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
/** Two readings of the same day as one. A quarter that was only part of the way through was sent with fewer in it, so the one with most stands. */
export function joined(a: Pick<HeartDay, 'beats' | 'hrv'>, b: Pick<HeartDay, 'beats' | 'hrv'>): Pick<HeartDay, 'beats' | 'hrv'> {
  const beats = new Map<number, Beat>(a.beats.map((x) => [x[0], x])), hrv = new Map<number, Took>(a.hrv.map((x) => [x[0], x])); for (const x of b.beats) if (x[1] >= (beats.get(x[0])?.[1] ?? 0)) beats.set(x[0], x); for (const x of b.hrv) hrv.set(x[0], x);
  return { beats: [...beats.values()].sort((x, y) => x[0] - y[0]), hrv: [...hrv.values()].sort((x, y) => x[0] - y[0]) };
}
/** What a day's readings say of the night that ended in it. Nothing until it's over: half a night would look like a bad one. */
export function nightIn(d: HeartDay, over: boolean): Omit<Night, 'source'> | null {
  if (!over) return null; const slow = d.beats.filter((b) => b[0] < SIX).map((b) => b[3]).sort((a, b) => a - b), taken = d.hrv.filter((h) => h[0] < NINE).map((h) => h[1]), asleep = slow.length >= SOME ? Math.round(slow[slow.length >> 1]!) : undefined, hrv = taken.length > 1 ? Math.round(mean(taken) * 10) / 10 : undefined;
  return asleep === undefined && hrv === undefined ? null : { day: d.day, ...(asleep === undefined ? {} : { asleep }), ...(hrv === undefined ? {} : { hrv }) };
}
const read = (r: Row): HeartDay => ({ day: r.day, beats: JSON.parse(r.beats) as Beat[], hrv: JSON.parse(r.hrv) as Took[] });

export const heartViews: Pick<Handlers<'core', Env>, 'fitness.heart' | 'fitness.heart.forget' | 'fitness.heart.apply'> = {
  async 'fitness.heart'(c) {
    const db = c.env.DB, me = c.actor.account, { day } = c.params, [nights, { results }, ends] = await Promise.all([nightsOf(c, day, day), db.prepare('SELECT day, source, beats, hrv FROM fit_heart WHERE account = ?1 AND day = ?2').bind(me, day).all<Row>(), db.prepare('SELECT MIN(day) AS first, MAX(day) AS last FROM fit_heart WHERE account = ?1').bind(me).first<{ first: string | null; last: string | null }>()]);
    // (from the one their nights are from, if it's there: two watches don't read alike)
    const it = results.find((r) => r.source === nights.source) ?? results[0], d = it && read(it); return { day, beats: d?.beats ?? [], hrv: d?.hrv ?? [], night: nights.on(day), why: nights.facts(day), usual: nights.usual(day), first: ends?.first ?? null, last: ends?.last ?? null };
  },
  /** All of what came through the day. Their nights stay, as each is a night's and not this. */
  async 'fitness.heart.forget'(c) { await c.env.DB.prepare('DELETE FROM fit_heart WHERE account = ?1').bind(c.actor.account).run(); c.touch(c.actor.account, 'fitness'); c.touch(c.actor.account, 'gone'); return { ok: true as const }; },
  async 'fitness.heart.apply'(c) { return keepHeart(c, c.body.connector, c.body.days); },
};
export async function keepHeart(c: Ctx, connector: string, days: HeartDay[]): Promise<{ changed: number }> {
  const db = c.env.DB, me = c.actor.account, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), came = new Map<string, HeartDay>(); for (const d of days) if (d.day <= addDays(today, 1)) came.set(d.day, { day: d.day, ...joined(came.get(d.day) ?? { beats: [], hrv: [] }, d) }); if (!came.size) return { changed: 0 };
  const { results } = await db.prepare('SELECT day, source, beats, hrv FROM fit_heart WHERE account = ?1 AND source = ?2 AND day IN (SELECT value FROM json_each(?3))').bind(me, connector, JSON.stringify([...came.keys()])).all<Row>(), had = new Map(results.map((r) => [r.day, r])), news: HeartDay[] = [];
  for (const [day, d] of came) { const was = had.get(day), now = { day, ...joined(was ? read(was) : { beats: [], hrv: [] }, d) }; if (!was || was.beats !== JSON.stringify(now.beats) || was.hrv !== JSON.stringify(now.hrv)) news.push(now); }
  if (!news.length) return { changed: 0 };
  await together(db, news.map((d) => db.prepare('INSERT INTO fit_heart (account, day, source, beats, hrv, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (account, day, source) DO UPDATE SET beats = excluded.beats, hrv = excluded.hrv, at = excluded.at').bind(me, d.day, connector, JSON.stringify(d.beats), JSON.stringify(d.hrv), +c.now))); c.touch(me, 'fitness');
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(+c.now)), nights = news.flatMap((d) => { const n = nightIn(d, d.day < today || d.day === today && hour >= 6); return n ? [{ ...n, source: connector }] : []; });
  await keepNights(c, connector, nights); return { changed: news.length };
}
