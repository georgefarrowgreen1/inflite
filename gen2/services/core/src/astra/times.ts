// The best on each course: their own, and of those they ride with who've said yes.
import { astraCourses } from '@inflite/astra/rules/courses.js';
import { Refused, type BodyOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { addDays, dayAt, startOf, weekday, zoneOr } from '../views/when.ts';
import { circle, riding } from './together.ts';

type Scope = 'me' | 'friends'; type Trace = BodyOf<'astra.time'>['trace'];
export const known = (course: string) => Object.hasOwn(astraCourses, course);
const on = (course: string) => { if (!known(course)) throw new Refused('not_found', 'There’s no course by that name.'); return course; };
const NONE = 'You have no time on that course.';
/** A day of riding, in tenths of a second, and the fastest anyone goes: four metres in each, and a stride over. */
const LONGEST = 864000; export const whole = (trace: Trace, metres: number) => trace[0]![0] === 0 && trace[0]![1] === 0 && Math.abs(trace.at(-1)![1] - metres) <= 2 && trace.at(-1)![0] <= LONGEST
  && trace.every(([t, d], i) => { if (!i) return true; const [t0, d0] = trace[i - 1]!; return t > t0 && d >= d0 && d - d0 <= (t - t0) * 4 + 6; });

export const timeViews: Pick<Handlers<'core', Env>, 'astra.board' | 'astra.ghost' | 'astra.time' | 'astra.time.share' | 'astra.time.drop'> = {
  async 'astra.board'(c) {
    const db = c.env.DB, me = c.actor.account, course = on(c.params.course), near = await circle(db, c.actor), zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), since = c.query.week ? startOf(zone, addDays(today, 1 - weekday(today))) : 0;
    const { results } = await db.prepare("SELECT account, seconds, made, scope FROM astra_times WHERE course = ?1 AND made >= ?4 AND (account = ?2 OR (scope = 'friends' AND account IN (SELECT value FROM json_each(?3)))) ORDER BY seconds, made, account LIMIT 50").bind(course, me, JSON.stringify(riding(near)), since).all<{ account: string; seconds: number; made: number; scope: Scope }>();
    return { times: results.map((r) => ({ account: r.account, name: r.account === me ? c.actor.name : near.get(r.account)!.name, me: r.account === me, seconds: r.seconds, made: iso(r.made), scope: r.scope })) };
  },
  async 'astra.ghost'(c) {
    const db = c.env.DB, me = c.actor.account, { account } = c.params, course = on(c.params.course), mine = account === me, who = mine ? { name: c.actor.name, here: true } : (await circle(db, c.actor)).get(account);
    // (one that's only theirs, one from someone they don't ride with, and one that never was all read the same)
    const r = who?.here ? await db.prepare('SELECT seconds, trace, scope FROM astra_times WHERE account = ?1 AND course = ?2').bind(account, course).first<{ seconds: number; trace: string; scope: Scope }>() : null;
    if (!r || !mine && r.scope !== 'friends') throw new Refused('not_found', 'There’s no time there to ride against.'); return { name: who!.name, seconds: r.seconds, trace: JSON.parse(r.trace) as Trace };
  },
  async 'astra.time'(c) {
    const db = c.env.DB, me = c.actor.account, course = on(c.params.course), { trace, scope } = c.body, seconds = trace.at(-1)![0] / 10;
    if (!whole(trace, astraCourses[course]!) || Math.abs(c.body.seconds - seconds) > 1) throw new Refused('bad_request', 'That isn’t a whole run of the course, so its time wasn’t kept.', { field: 'trace' });
    // (who may see it stays as it was, unless they say)
    const text = JSON.stringify(trace), did = await db.prepare("INSERT INTO astra_times (account, course, seconds, trace, scope, made) VALUES (?1, ?2, ?3, ?4, coalesce(?5, 'me'), ?6) ON CONFLICT (account, course) DO UPDATE SET seconds = excluded.seconds, trace = excluded.trace, scope = coalesce(?5, astra_times.scope), made = excluded.made WHERE excluded.seconds < astra_times.seconds RETURNING seconds").bind(me, course, seconds, text, scope ?? null, +c.now).first();
    if (did) { c.touch(me, 'astra'); return { best: true, seconds }; }
    // (the same run sent twice is still the one that's kept)
    const r = await db.prepare('SELECT seconds, trace FROM astra_times WHERE account = ?1 AND course = ?2').bind(me, course).first<{ seconds: number; trace: string }>(); return { best: r?.trace === text, seconds: r?.seconds ?? seconds };
  },
  async 'astra.time.share'(c) {
    const did = await c.env.DB.prepare('UPDATE astra_times SET scope = ?3 WHERE account = ?1 AND course = ?2 RETURNING course').bind(c.actor.account, on(c.params.course), c.body.scope).first();
    if (!did) throw new Refused('not_found', NONE); c.touch(c.actor.account, 'astra'); return { ok: true };
  },
  async 'astra.time.drop'(c) { if (await c.env.DB.prepare('DELETE FROM astra_times WHERE account = ?1 AND course = ?2 RETURNING course').bind(c.actor.account, on(c.params.course)).first()) c.touch(c.actor.account, 'astra'); return { ok: true }; },
};
