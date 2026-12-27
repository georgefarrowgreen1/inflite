// Whether the older Fitness holds anything of somebody whose account there was only made for them. InFlite 2 showed them its pages
// until 2.4, so they may have kept a ride, a plan or a race there: it's asked, and only its own word that there's nothing will do.
import { Refused } from '@inflite/contract';
import { broke, type Ctx } from '../env.ts';
import { DAY, MIN } from './fit-rows.ts';
import { askedThere, joinedThere, meThere, socialThere, trialsThere, type C, type Me, type OldState } from './fit-there.ts';
import { hands } from './hands.ts';

/** How long opening Fitness waits for it, all told. */
const PATIENCE = 2500;
/** What it writes down for someone who's never said, as soon as it has anything of theirs to keep (START, in fitness/app.js there). */
const START: Record<string, number> = { ftp: 200, weight: 75, lthr: 160, maxHr: 182, restHr: 55, runPace: 330, css: 120 };
const any = (o: object | null | undefined) => !!o && Object.keys(o).length > 0;
/** Their numbers, plan and choices. A record they've only looked at, or emptied again, has what everyone's has. */
function chosen(ver: number, d: OldState | null): boolean {
  // (there's a record, and it couldn't be read: that isn't nothing)
  if (!d) return ver > 0; const { set, ftpLog, ...rest } = d.profile ?? {}, p = d.prefs ?? {};
  return !!(d.plan || d.rhythm || any(d.swaps) || any(d.feel) || d.workouts?.length || set?.length || ftpLog?.length || p.goal || p.units || p.nights || p.ask === false) || Object.entries(rest).some(([k, v]) => typeof v === 'number' && v !== START[k]);
}
/** (one that's connected may be about to bring something) */
const holds = (me: Me) => me.acts.length > 0 || !!me.more || chosen(me.ver, me.data) || [me.garmin, me.health, me.strava].some((x) => x?.on || (x as Me['garmin'])?.well?.length) || !!me.offers?.length || !!me.times?.length;
/** All of it that copying reads. One thing in any of it is enough, whatever else didn't answer; with nothing in the rest, it throws when any of it didn't. */
export async function holdsFitness(c: C): Promise<boolean> {
  const each = await Promise.allSettled([
    // (it says so when it read what's been offered them, and leaves it out when it couldn't. A set time for a ride that it couldn't read is the one thing it leaves out without a word)
    meThere(c).then((me) => { if (holds(me)) return true; if (!me.offersToday) throw new Refused('source_down'); return joinedThere(c); }),
    askedThere(c).then((all) => all.length > 0), trialsThere(c).then((all) => all.length > 0), socialThere(c).then((s) => !!s.me), hands.route.readRoute(c as unknown as Ctx).then((r) => !!r),
  ]);
  if (each.some((r) => r.status === 'fulfilled' && r.value)) return true; const wrong = each.find((r) => r.status === 'rejected'); if (wrong) throw wrong.reason; return false;
}
/** True only when it has said there's nothing. Once it's known to hold something it's left alone for a day, and for a minute when it couldn't say. */
export async function nothingThere(c: Ctx): Promise<boolean> {
  const db = c.env.DB, { GEN1 } = c.env, now = +c.now, key = `fit-there:${c.actor.account}`; if (!GEN1 || !c.actor.gen1) return false;
  if (await db.prepare('SELECT 1 AS x FROM cache WHERE key = ?1 AND until > ?2').bind(key, now).first()) return false;
  const over = AbortSignal.timeout(PATIENCE), quick = { ...c, env: { ...c.env, GEN1: { fetch: (r: Request | string, init?: RequestInit) => GEN1.fetch(r, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, over]) : over }) } } } as unknown as C;
  const holding = await holdsFitness(quick).catch((e: unknown) => { if (!(e instanceof Refused) && !over.aborted) broke('carry.fitness.empty', e); return null; }); if (holding === false) return true;
  await db.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = excluded.value, until = excluded.until').bind(key, holding ? 'holds' : 'unsaid', now + (holding ? DAY : MIN)).run(); return false;
}
