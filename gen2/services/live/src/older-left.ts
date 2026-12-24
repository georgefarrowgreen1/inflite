// What live still needs the first generation for, that isn't a part of anyone's: things on their way, connections to it, devices
// with something still to send. And what the front door last found of everyone's parts, kept where the tools can read it.
import { MoveId, type Rest } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import { allows, moverOf } from './moving.ts';
import type { Deps, Env } from './types.ts';

/** A device that hasn't been heard from for this long may never be: wiped, sold, or its store let go of by the browser. It's said, and stops nothing. */
const ASLEEP = 60;
const DAY = 864e5, on = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' }), people = (n: number) => n === 1 ? '1 person’s things' : `${n} people’s things`;
/** `moves.late` says how many things came late and never when, so the time it last went up is noted beside what else a move remembers. (Going back and moving again starts the count afresh, and nothing came then.) */
const noted = (now: number, db: D1Database) => db.prepare(`UPDATE moves SET was = json_set(was, '$.lateSeen', json_object('n', late, 'at', CASE WHEN late > coalesce(json_extract(was, '$.lateSeen.n'), 0) THEN ?1 ELSE json_extract(was, '$.lateSeen.at') END)) WHERE late <> coalesce(json_extract(was, '$.lateSeen.n'), 0)`).bind(now);
/** Connections to the first one that things still come by. Not one whose part has moved, as that's only looking for what comes late (but a calendar someone subscribes to there goes on coming by it until it's read from its own address, which is the calendar's last step); nor one that was read and never gave anything, as its Today's is for anyone but the owner. */
const LEANING = `SELECT count(DISTINCT c.account) AS n FROM connections c WHERE c.id LIKE 'gen1-%' AND c.state <> 'off' AND (c.state = 'ending' OR c.last IS NULL OR c.read > 0 OR c.changed > 0 OR c.fails > 0)
  AND NOT EXISTS (SELECT 1 FROM moves m WHERE m.account = c.account AND m.state = 'moved' AND (m.part = c.id OR 'gen1-' || m.area = c.id) AND (m.part <> 'gen1-calendar' OR m.step = 'done'))`;

export const olderViews = (d: Deps): Pick<Handlers<'live', Env>, 'live.older' | 'older.keep'> => ({
  'live.older': async (c) => {
    const db = c.env.DB, [, moving, joined, devices, late] = await db.batch<{ n: number; at: number | null; asleep: number }>([noted(d.now(), db), db.prepare("SELECT count(DISTINCT account) AS n FROM moves WHERE state IN ('moving', 'returning')"), db.prepare(LEANING),
      db.prepare('SELECT count(*) FILTER (WHERE at > ?1) AS n, max(at) AS at, count(*) FILTER (WHERE at <= ?1) AS asleep FROM left_devices WHERE waiting > 0').bind(d.now() - ASLEEP * DAY), db.prepare("SELECT max(json_extract(was, '$.lateSeen.at')) AS at FROM moves")]), one = (r: typeof moving) => r!.results[0]!;
    const rest: Rest[] = [], going = one(moving).n, still = one(joined).n, { n, at, asleep } = one(devices), last = one(late).at;
    if (going) rest.push({ what: 'moves', n: going, stops: 'both', say: `${people(going)} are on their way.` });
    if (still) rest.push({ what: 'connections', n: still, stops: 'shut', say: `${people(still)} still come from the older InFlite.` });
    if (n) rest.push({ what: 'devices', n, stops: 'shut', say: n === 1 ? `A device was still sending things there on ${on(at!)}.` : `${n} devices were still sending things there, the last on ${on(at!)}.` });
    return { rest, asleep, quiet: last === null ? null : iso(last + 30 * DAY), moves: MoveId.options.some((area) => !!moverOf(d, area) && ['ask', 'all'].includes(allows(c.env, area) ?? '')) };
  },
  // (all of it every time, so that a part nobody says anything of any more is missing, and never an old answer beside new ones)
  'older.keep': async (c) => {
    const db = c.env.DB, now = d.now(); await db.batch([noted(now, db), db.prepare('DELETE FROM older_seen'),
      db.prepare("INSERT OR REPLACE INTO older_seen (part, n, chose, say, at) SELECT p.value ->> 'part', p.value ->> 'n', p.value ->> 'chose', p.value ->> 'say', ?2 FROM json_each(?1) p").bind(JSON.stringify(c.body.parts), now)]);
    return { ok: true };
  },
});
