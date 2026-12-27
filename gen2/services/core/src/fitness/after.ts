// What one of them did for you: how far your fitness moved, the best part of it, and what the plan did about it.
import type { AnswerOf } from '@inflite/contract';
import { wallOf } from '@inflite/fit';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { DAY, addDays, dayAt, daysFrom, zoneOr } from '../views/when.ts';
import { SAID, bestName, mine } from './activities.ts';
import { unbinned } from './alone.ts';
import { daysOf, seriesOf, type Asking } from './form.ts';
import { racesOf, weighed } from './races.ts';

type After = AnswerOf<'fitness.after'>;
/** "five minutes", as it's said in a sentence. */
const lasting = (s: number): string => { const m = s / 60, h = s / 3600, of = (n: number, one: string) => `${['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || n} ${one}s`; return s < 60 ? of(s, 'second') : m === 1 ? 'minute' : m < 60 ? of(m, 'minute') : h === 1 ? 'hour' : Number.isInteger(h) ? of(h, 'hour') : `${Math.floor(h)} h ${m % 60} min`; };
/** How many others there have to be of its length before being best of them says anything, and how long back "lately" is. */
const FEW = 5, SINCE = [['yet', 0], ['in a year', 365], ['in three months', 91]] as const, /** the lengths that say most, first */ TELLING = [1200, 300, 3600, 600, 60, 120, 1800, 5400, 7200, 30, 15, 5, 5000, 10000, 1609, 21097, 42195, 1000, 3000, 400, 1500, 800, 100];
async function bestOf(c: Asking, item: string, day: string): Promise<After['best']> {
  const db = c.env.DB, me = c.actor.account, { results } = await db.prepare(`SELECT b.kind, b.at, b.value, ${SINCE.map(([, n], i) => `(SELECT count(*) || ' ' || coalesce(sum(CASE b.kind WHEN 'power' THEN o.value >= b.value ELSE o.value <= b.value END), 0) FROM fit_bests o WHERE o.account = ?2 AND o.sport = b.sport AND o.kind = b.kind AND o.at = b.at AND o.item <> b.item AND o.day <= ?3${n ? ` AND o.day > ?${3 + i}` : ''} AND ${unbinned('o.item')}) AS s${i}`).join(', ')} FROM fit_bests b WHERE b.item = ?1 AND b.account = ?2 AND b.kind IN ('power', 'distance') AND (b.kind = 'distance' OR b.at IN (SELECT value FROM json_each(?6)))`)
    .bind(item, me, day, addDays(day, -365), addDays(day, -91), SAID).all<{ kind: 'power' | 'distance'; at: number; value: number } & { [k: `s${number}`]: string }>();
  const order = (at: number) => { const i = TELLING.indexOf(at); return i < 0 ? 99 : i; }, all = results.sort((a, b) => order(a.at) - order(b.at));
  for (const [i, [words]] of SINCE.entries()) for (const b of all) { const [n, beat] = (b[`s${i}`] as string).split(' ').map(Number) as [number, number], name = bestName(b.kind, b.at); if (n >= FEW && !beat && name) return { kind: b.kind, at: b.at, value: Math.round(b.value), say: `Your ${b.kind === 'power' ? 'strongest' : 'fastest'} ${b.kind === 'power' ? lasting(b.at) : /^\d/.test(name) ? name : name.toLowerCase()} ${words}` }; }
  return null;
}
export const afterViews: Pick<Handlers<'core', Env>, 'fitness.after'> = {
  async 'fitness.after'(c) {
    const db = c.env.DB, me = c.actor.account, { fit, row } = await mine(c, c.params.id), today = dayAt(zoneOr(c.actor.zone), +c.now), series = seriesOf(await daysOf(c), today), at = series.findIndex((d) => d.day === wallOf(fit.day)), was = series[at - 1]?.ctl ?? series[at]?.ctl ?? 0, now = series[at]?.ctl ?? 0;
    const [best, races, did] = await Promise.all([bestOf(c, row.id, fit.day), racesOf(c, { from: today }),
      // (what the plan did in the hours after it came. One that's years old changed nothing)
      daysFrom(fit.day, today) > 2 ? null : db.prepare("SELECT id, item, say, did FROM journal WHERE space = ?1 AND account = ?1 AND by = 'rule' AND who = 'Your plan' AND at >= ?2 AND at < ?3 AND undoes IS NULL AND undone IS NULL ORDER BY at DESC, rowid DESC LIMIT 1").bind(me, row.created, row.created + DAY).first<{ id: string; item: string | null; say: string; did: string }>()]);
    const race = weighed(races, today).find((r) => !r.result && r.matters === 'main');
    return { gained: Math.round((now - was) * 10) / 10, fitness: Math.round(now), best, race: race ? { name: race.name, days: daysFrom(today, race.day) } : null, changed: did ? { say: did.say, journal: did.did === 'said' ? null : did.id, session: did.item } : null };
  },
};
