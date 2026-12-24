// What Fitness says to someone's devices, in its own words. When it may come is live's to say, never this file's; and a
// heart rate, a weight, a night or a place is never in one: a lock screen isn't private.
import type { Session } from '@inflite/contract';
import type { Ctx } from '../env.ts';
import { cap, clip, count, distanceOf, lengthOf, listOf, sentence } from '../views/say.ts';
import { DAY, HOUR, dayAt, instantOn, startOf, addDays, zoneOr } from '../views/when.ts';
import { bestName } from './activities.ts';
import { unbinned } from './alone.ts';
import type { Told } from './plan.ts';
import { bestTime } from './sessions.ts';

/** Says it's been said, before it is: two at once say it once between them. False when it had been. */
async function claimed<K extends 'in' | 'remind' | 'changed'>(c: Ctx, k: K, next: (had: Told[K]) => Told[K] | null): Promise<boolean> {
  const db = c.env.DB, me = c.actor.account; await db.prepare("INSERT INTO fit_people (account, data, version, updated) VALUES (?1, '{}', 0, ?2) ON CONFLICT (account) DO NOTHING").bind(me, +c.now).run();
  for (let turn = 0; turn < 5; turn++) {
    const text = await db.prepare(`SELECT json_extract(told, '$.${k}') AS v FROM fit_people WHERE account = ?1`).bind(me).first<string>('v') ?? null, to = next(text === null ? undefined : JSON.parse(text) as Told[K]); if (to === null) return false;
    if (await db.prepare(`UPDATE fit_people SET told = json_set(told, '$.${k}', json(?2)) WHERE account = ?1 AND json_extract(told, '$.${k}') IS ?3 RETURNING account`).bind(me, JSON.stringify(to), text).first()) return true;
  }
  return false;
}

/* ---- something's in ---- */
interface Came { id: string; title: string; start: number; seconds: number; metres: number | null; effort: number | null; sport: string; day: string }
/** Bests worth saying, most first. */
const WORTH = "CASE WHEN b.kind = 'power' THEN CASE b.at WHEN 1200 THEN 0 WHEN 3600 THEN 1 WHEN 300 THEN 2 WHEN 600 THEN 3 WHEN 60 THEN 4 WHEN 1800 THEN 5 ELSE 9 END ELSE CASE b.at WHEN 42195 THEN 0 WHEN 21097 THEN 1 WHEN 10000 THEN 2 WHEN 5000 THEN 3 WHEN 1609 THEN 4 ELSE 9 END END", SOME = 5;
/** "Your best 20 minutes this year", when there are enough others this year for it to mean something. */
async function bestOf(db: D1Database, me: string, a: Came): Promise<string | null> {
  const r = await db.prepare(`SELECT b.kind, b.at, ${WORTH} AS worth FROM fit_bests b WHERE b.item = ?1 AND b.kind IN ('power', 'distance') AND ${WORTH} < 9 AND (SELECT count(*) FROM fit_bests o WHERE o.account = ?2 AND o.sport = b.sport AND o.kind = b.kind AND o.at = b.at AND o.day >= ?3 AND o.item <> b.item AND ${unbinned('o.item')}) >= ?4
    AND NOT EXISTS (SELECT 1 FROM fit_bests o WHERE o.account = ?2 AND o.sport = b.sport AND o.kind = b.kind AND o.at = b.at AND o.day >= ?3 AND o.item <> b.item AND (b.kind = 'power' AND o.value >= b.value OR b.kind = 'distance' AND o.value <= b.value) AND ${unbinned('o.item')}) ORDER BY worth LIMIT 1`).bind(a.id, me, `${a.day.slice(0, 4)}-01-01`, SOME).first<{ kind: string; at: number }>(), name = r && bestName(r.kind, r.at);
  return name ? `Your ${r.kind === 'power' ? 'best' : 'fastest'} ${name.replace(/^1 min$/, 'minute').replace(/ min$/, ' minutes').replace(/^1 h$/, 'hour')} this year` : null;
}
/** Something they did has come in and been worked out. Said once, for what ended in the last day, and not to someone who has just put it in themselves. */
export async function tellArrived(c: Ctx, items: string[]): Promise<void> {
  if (c.actor.via === 'session' || !items.length) return; const db = c.env.DB, me = c.actor.account, now = +c.now;
  const { results } = await db.prepare('SELECT a.item AS id, i.title, a.start, a.seconds, a.metres, a.effort, a.sport, a.day FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.item IN (SELECT value FROM json_each(?2)) AND i.deleted IS NULL AND a.start + a.seconds * 1000 BETWEEN ?3 AND ?4 ORDER BY a.start').bind(me, JSON.stringify(items), now - DAY, now + HOUR).all<Came>(); let fresh = results;
  if (!fresh.length || !await claimed(c, 'in', (had = []) => { fresh = results.filter((r) => !had.includes(r.id)); return fresh.length ? [...had, ...fresh.map((r) => r.id)].slice(-60) : null; })) return;
  if (fresh.length > 1) { c.tell({ account: me, title: `${count(fresh.length, 'activity', 'activities')} are in`, body: sentence(clip(listOf(fresh.slice(0, 4).map((r) => r.title)), 140)), url: '/fitness/activities', tag: 'rides', kind: 'fitness' }); return; }
  const a = fresh[0]!, best = await bestOf(db, me, a), far = a.metres && a.metres >= 100 ? `${distanceOf(a.metres, c.actor.units)} in ` : '', long = lengthOf(Math.max(1, Math.round(a.seconds / 60)));
  c.tell({ account: me, title: `${clip(a.title, 60)} is in`, body: [`${far}${long}.`, best && `${best}.`, a.effort === null && 'How did it feel?'].filter(Boolean).join(' '), url: `/fitness/activities/${a.id}`, tag: `ride:${a.id}`, kind: 'fitness' });
}

/* ---- today's session ---- */
/** Whatever says how they are stays in the app. */
const PRIVATE = /sle(?:e|p)|slept|heart|recover|tired|fatigue|night|legs|weigh|FTP|\d\s?W\b|\beasier, as\b/i;
/** What today's is, at the time they chose. */
export async function remindOf(c: Ctx, today: string, sessions: Session[]): Promise<void> {
  const zone = zoneOr(c.actor.zone), now = +c.now, due = sessions.filter((s) => s.day === today && s.state === 'planned' && (s.starts === null || Date.parse(s.starts) > now)); if (!due.length) return;
  if (!await claimed(c, 'remind', (had) => had?.day === today ? null : { day: today, ids: due.map((s) => s.id) })) return;
  const s = due[0]!, best = due.length === 1 && s.starts === null ? await bestTime(c, s) : null, why = s.eased || PRIVATE.test(s.why) || s.why.length > 120 ? '' : s.why, at = s.starts ? `At ${new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(new Date(s.starts))}` : '';
  const title = due.map((x) => /\bmin\b|\d ?h\b/.test(x.workout.name) || !x.is.minutes ? x.workout.name : `${x.workout.name}, ${lengthOf(x.is.minutes)}`).join(' and '), body = [at, cap(why), best?.say].filter((x): x is string => !!x).map(sentence).join(' ');
  c.tell({ account: c.actor.account, title: clip(title, 80), body: clip(body || 'It’s in your diary.', 180), url: `/fitness/session/${s.id}`, tag: `session:${today}`, kind: 'reminder', until: new Date(Math.min(startOf(zone, addDays(today, 1)), now + 6 * HOUR)).toISOString() });
}
/** The plan changed today's, after they'd been told what it was. */
export async function tellChanged(c: Ctx, today: string, o: { id: string | null; was: string | null; now: string | null; eased: string | null; say: string }): Promise<void> {
  if (c.actor.via === 'session' || dayAt(zoneOr(c.actor.zone), +c.now) !== today || +c.now >= instantOn(zoneOr(c.actor.zone), today, '22:00')) return; const said = await c.env.DB.prepare("SELECT json_extract(told, '$.remind.day') AS d FROM fit_people WHERE account = ?1").bind(c.actor.account).first<string>('d'); if (said !== today || !o.was && !o.now) return;
  const is = `${o.was ?? ''}\n${o.now ?? ''}`; if (!await claimed(c, 'changed', (had) => had?.day === today && had.is === is ? null : { day: today, is })) return;
  const easier = !!o.eased || !o.now, body = !o.now ? `Rest instead of ${o.was}.` : o.was ? `${o.now} instead of ${o.was}.` : `${o.now}, which wasn’t there before.`; c.tell({ account: c.actor.account, title: easier ? 'Today is easier now' : 'Today’s session has changed', body: clip(`${body}${easier ? ' You could do with it.' : ''}`, 180), url: o.id ? `/fitness/session/${o.id}` : '/fitness/plan', tag: `session:${today}`, kind: 'fitness' });
}
