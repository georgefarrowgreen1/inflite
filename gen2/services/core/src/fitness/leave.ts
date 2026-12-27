// What Fitness holds that has to go: an activity that's been in the Bin its thirty days, what someone showed a space
// they've left, what a service gave once it's disconnected, or everything of someone who has gone. And all of it handed
// over, for anyone who asks.
import type { Env } from '../env.ts';

/** What to delete from the store, and what to do in the same batch as the rest. */
export interface Going { keys: string[]; also: D1PreparedStatement[] }
const MINE = ['fit_kudos', 'fit_words', 'fit_shares', 'fit_boards', 'fit_sends', 'fit_bests', 'fit_sources', 'fit_activities', 'fit_sessions', 'fit_workouts', 'fit_goals', 'fit_races', 'fit_breaks', 'fit_gear', 'fit_nights', 'fit_heart', 'fit_checks', 'fit_numbers', 'fit_people'];
/** Lets go of these activities for good. Where each came from is all that's kept, with nothing of what it said, so that no service brings back a ride thrown away here. `still`: which of them, in SQL, once the batch is done. */
export async function letGoOf(db: D1Database, items: string[], still?: { ids: string; of: string }): Promise<Going> {
  if (!items.length) return { keys: [], also: [] }; const ids = still?.ids ?? JSON.stringify(items), of = `IN ${still?.of ?? '(SELECT value FROM json_each(?1))'}`;
  const { results } = await db.prepare(`SELECT file AS key FROM fit_activities WHERE item ${of} AND file IS NOT NULL UNION SELECT streams FROM fit_activities WHERE item ${of} AND streams IS NOT NULL UNION SELECT key FROM fit_sources WHERE item ${of} AND key IS NOT NULL`).bind(ids).all<{ key: string }>();
  return { keys: results.map((r) => r.key), also: [
    db.prepare(`UPDATE fit_sources SET said = '{}', mark = NULL, file = 'passed', tries = 0, due = NULL, key = NULL, kind = NULL, size = 0, sha = NULL WHERE item ${of}`).bind(ids),
    ...['fit_shares', 'fit_sends', 'fit_bests', 'fit_activities'].map((t) => db.prepare(`DELETE FROM ${t} WHERE item ${of}`).bind(ids)),
    // (what each was before it was joined to another goes too. What it did for a session stays the session's: done is done)
    db.prepare(`DELETE FROM carried WHERE area = 'fitness' AND kind = 'twin' AND item ${of}`).bind(ids), db.prepare(`UPDATE fit_sessions SET activity = NULL WHERE activity ${of}`).bind(ids),
  ] };
}
/** Everything of someone's. Others' kudos and words on what they shared go with it. */
export async function fitnessGone(env: Env, me: string): Promise<Going> {
  const db = env.DB, { results } = await db.prepare('SELECT file AS key FROM fit_activities WHERE account = ?1 AND file IS NOT NULL UNION SELECT streams FROM fit_activities WHERE account = ?1 AND streams IS NOT NULL UNION SELECT key FROM fit_sources WHERE account = ?1 AND key IS NOT NULL').bind(me).all<{ key: string }>();
  return { keys: results.map((r) => r.key), also: MINE.map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?1`).bind(me)) };
}
/** True of an item that's someone's training: `who`'s, or anyone's. Its source is InFlite wherever it came from, so this and not the source says that it's theirs. */
export const training = (who?: string) => `(${[['fit_activities', 'item'], ['fit_sources', 'item'], ['fit_sessions', 'id']].map(([t, id]) => `EXISTS (SELECT 1 FROM ${t} f WHERE f.${id} = items.id${who ? ` AND f.account = ${who}` : ''})`).join(' OR ')})`;
/** What someone showed a space, with what was said of it, what they said there themselves, and their place on its board. */
export const fitnessLeft = (db: D1Database, space: string, who: string): D1PreparedStatement[] => ['fit_shares', 'fit_kudos', 'fit_words', 'fit_boards'].map((t) => db.prepare(`DELETE FROM ${t} WHERE space = ?1 AND account = ?2`).bind(space, who));
/** A service has been disconnected, and what it gave is to go. `items` are those only it knew of, to be removed with the rest of what's its own.
 *  One known some other way stays, less what this service said of it and its recording: its name and its figures are worked out again without them. What was written in by hand has been handed back already (same.ts). */
export async function serviceGone(env: Env, me: string, source: string): Promise<Going & { items: string[] }> {
  const db = env.DB, { results } = await db.prepare(`SELECT s.item, s.key, EXISTS (SELECT 1 FROM fit_sources o WHERE o.item = s.item AND o.source <> ?2) AS other,
    s.file = 'had' AND s.key IS NULL AND NOT EXISTS (SELECT 1 FROM fit_sources o WHERE o.item = s.item AND o.source <> ?2 AND o.file = 'had' AND o.key IS NULL) AS used, a.file, a.streams
    FROM fit_sources s LEFT JOIN fit_activities a ON a.item = s.item WHERE s.account = ?1 AND s.source = ?2`).bind(me, source).all<{ item: string; key: string | null; other: number; used: number; file: string | null; streams: string | null }>();
  const items = [...new Set(results.flatMap((r) => r.other ? [] : [r.item]))], stays = [...new Set(results.flatMap((r) => r.other ? [r.item] : []))], less = results.filter((r) => r.other && r.used && r.file), gone = await letGoOf(db, items);
  // (what a joined one was goes when all of it was this service's. Where it's all that says how something was written in by hand, that much of it is kept)
  const twins = (await db.prepare("SELECT ref, more FROM carried WHERE account = ?1 AND area = 'fitness' AND kind = 'twin' AND EXISTS (SELECT 1 FROM json_each(more, '$.sources') s WHERE json_extract(s.value, '$[0]') = ?2)").bind(me, source).all<{ ref: string; more: string }>()).results.map((t) => {
    const m = JSON.parse(t.more) as { sources: [string, string][]; into?: object }, left = m.sources.filter(([s]) => s !== source), of = "account = ?1 AND area = 'fitness' AND kind = 'twin' AND ref = ?2"; if (!left.length && !m.into) return db.prepare(`DELETE FROM carried WHERE ${of}`).bind(me, t.ref);
    return db.prepare(`UPDATE carried SET more = ?3${left.length ? '' : ", raw = '{}'"} WHERE ${of}`).bind(me, t.ref, JSON.stringify(left.length ? { ...m, sources: left } : { links: [], sources: [], into: m.into }));
  });
  return { items, keys: [...new Set([...gone.keys, ...results.flatMap((r) => r.key ?? []), ...less.flatMap((r) => [r.file, r.streams].flatMap((k) => k ?? []))])], also: [...gone.also,
    db.prepare("UPDATE fit_activities SET file = NULL, name = NULL, kind = NULL, size = 0, sha = NULL, streams = NULL, streams_size = 0, laps = NULL, line = NULL, shape = NULL, worked = 0, updated = updated + 1 WHERE item IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(less.map((r) => r.item))),
    db.prepare("UPDATE fit_activities SET worked = 0, updated = updated + 1 WHERE item IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(stays)), ...twins,
    db.prepare('DELETE FROM fit_sources WHERE account = ?1 AND source = ?2').bind(me, source), db.prepare('DELETE FROM fit_nights WHERE account = ?1 AND source = ?2').bind(me, source), db.prepare('DELETE FROM fit_heart WHERE account = ?1 AND source = ?2').bind(me, source), db.prepare('DELETE FROM fit_sends WHERE account = ?1 AND dest = ?2').bind(me, source)] };
}
type All = <T>(sql: string) => Promise<T[]>; type Out = Record<string, unknown>;
/** A row as someone would want to read it: its JSON opened, and nothing only InFlite has a use for. */
const opened = (rows: Out[], ...json: string[]) => rows.map(({ account: _, ...r }) => ({ ...r, ...Object.fromEntries(json.map((k) => [k, typeof r[k] === 'string' ? JSON.parse(r[k] as string) as unknown : null])) }));
export async function fitnessOut(all: All) {
  // (what they've thrown away isn't in it, as nothing else in the Bin is)
  const of = (sql: string, and = '') => all<Out>(`${sql} WHERE account = ?1${and}`), [people, numbers, activities, sources, nights, heart, checks, sessions, workouts, goals, races, breaks, gear, shares, words] = await Promise.all([of('SELECT account, data FROM fit_people'), of('SELECT what, day, value, how FROM fit_numbers'),
    of('SELECT item, start, day, sport, indoor, seconds, metres, climb, load, how, sums, laps, line, device, effort, gear, session, name, kind, size, sha, was FROM fit_activities', ' AND item IN (SELECT id FROM items WHERE deleted IS NULL)'), of('SELECT item, source, ref, said, gone, at FROM fit_sources'), of('SELECT day, source, hrv, hrv_low, hrv_high, rest, minutes, score, asleep FROM fit_nights'), of('SELECT day, source, beats, hrv FROM fit_heart'), of('SELECT day, sleep, legs, mood FROM fit_checks'),
    of('SELECT id, day, sport, workout, why, eased, by, held, state, given, activity, went FROM fit_sessions'), of('SELECT id, name, sport, workout, made, updated FROM fit_workouts', ' AND gone IS NULL'), of('SELECT id, kind, sport, value, per, by, made, reached FROM fit_goals'), of('SELECT id, item, name, kind, day, data FROM fit_races', ' AND (gone IS NULL OR EXISTS (SELECT 1 FROM items i WHERE i.id = fit_races.item AND i.deleted IS NOT fit_races.gone))'), of('SELECT id, kind, day, last, data FROM fit_breaks'), of('SELECT id, kind, name, data, since, retired FROM fit_gear'),
    of('SELECT item, space, words, shown, day, at FROM fit_shares'), of('SELECT item, space, text, at FROM fit_words')]);
  const from = new Map<unknown, Out[]>(); for (const s of opened(sources, 'said')) { const l = from.get(s.item); if (l) l.push(s); else from.set(s.item, [s]); }
  return { settings: people[0] ? JSON.parse(people[0].data as string) as unknown : null, numbers, activities: opened(activities, 'sums', 'laps', 'was').map((a) => ({ ...a, sources: from.get(a.item) ?? [] })), nights, heart: opened(heart, 'beats', 'hrv'), checks, sessions: opened(sessions, 'workout', 'eased', 'given', 'went'), workouts: opened(workouts, 'workout'), goals, races: opened(races, 'data'), breaks: opened(breaks, 'data'), gear: opened(gear, 'data'), shares: opened(shares, 'shown'), words };
}
