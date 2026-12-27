// Rides and races arranged with others. Each is in the diary of whoever has joined it.
import { cafeRoads } from '@inflite/astra/rules/courses.js';
import { championship, championshipTable, classify, eligibleCourse, plans } from '@inflite/astra/rules/race-rules.js';
import { Refused, type Actor, type AstraEntry, type AstraEvent, type AstraKind, type AstraStanding } from '@inflite/contract';
import { iso, newId, together, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { anywhere, roleIn, within } from '../spaces.ts';
import { Stale, commit } from '../store.ts';
import { instantAt, wallAt, zoneOr } from '../views/when.ts';
import { daysOf, inDay, outOfDays } from './diary.ts';
import { known } from './times.ts';
import { ANOTHER, circle, riding, type Near } from './together.ts';

const MIN = 60e3, HOUR = 36e5, DAY = 24 * HOUR;
/** How long after it starts a ride's still being ridden, and may be joined. */
export const OVER = 12 * HOUR;
/** Riders in one, those of each team in a relay, those in a list, and how many one person may have arranged that are still to come. */
const RIDERS = 100, LEGS = 2, LIST = 80, ARRANGED = 50;
const NONE = 'There’s no event here. It may have been cancelled.';
type C = Pick<Ctx, 'env' | 'actor' | 'now'>;

/* ---- who sees one ---- */
interface Ev { id: string; host: string; space: string | null; title: string; kind: AstraKind; course: string; starts: number; series: string | null; round: number | null; riders: number; /** this person's own */ team: 1 | 2 | null; finish: number | null }
const THEIRS = 'SELECT e.id, e.host, e.space, e.title, e.kind, e.course, e.starts, e.series, e.round, (SELECT count(*) FROM astra_entries x WHERE x.event = e.id) AS riders, m.team, m.finish FROM astra_events e LEFT JOIN astra_entries m ON m.event = e.id AND m.account = ?1';
/** One for a space an app wasn't given is nothing to that app, though its person arranged it or has joined it. */
const itsOwn = (a: Actor) => { const given = within(a, 'e.space'); return given && ` AND (e.space IS NULL OR 1${given})`; };
/** Whoever arranged it, and those in its space and those it was offered to, for as long as they and its host (one of ?2) may see each other. They may join. */
const open = (a: Actor) => `(e.host = ?1 OR (e.host IN (SELECT value FROM json_each(?2)) AND (e.space IN (SELECT s.space FROM members s WHERE s.account = ?1${within(a, 's.space')}) OR EXISTS (SELECT 1 FROM astra_asked a WHERE a.event = e.id AND a.account = ?1))))${itsOwn(a)}`;
/** And whoever has joined, whatever has become of them since: what they've ridden is still theirs to see. */
const theirs = (a: Actor) => `(m.account IS NOT NULL OR ${open(a)})${itsOwn(a)}`, those = (near: Map<string, Near>) => JSON.stringify([...near.keys()]);
export interface Seen { e: Ev; near: Map<string, Near> }
/** One this person may see. One they may not, one that's been cancelled and one that never was all read the same. */
export async function seen(c: C, id: string): Promise<Seen> {
  const near = await circle(c.env.DB, c.actor), e = await c.env.DB.prepare(`${THEIRS} WHERE e.id = ?3 AND ${theirs(c.actor)}`).bind(c.actor.account, those(near), id).first<Ev>();
  if (!e) throw new Refused('not_found', NONE); return { e, near };
}
/** All of a championship's rounds, or the one there is. */
const roundsOf = async (c: C, e: Ev): Promise<Ev[]> => e.series ? (await c.env.DB.prepare(`${THEIRS} WHERE e.series = ?2 ORDER BY e.round`).bind(c.actor.account, e.series).all<Ev>()).results : [e];
/** Only those they're near are named: anyone else is a rider, and the id that's given is no account's. */
export function named(c: C, near: Map<string, Near>, accounts: string[]) {
  const strangers = [...new Set(accounts)].filter((a) => a !== c.actor.account && !near.has(a));
  return (account: string) => account === c.actor.account ? { account, name: c.actor.name } : near.has(account) ? { account, name: near.get(account)!.name } : { account: `rider_${strangers.indexOf(account) + 1}`, name: ANOTHER };
}
const shown = (c: C, near: Map<string, Near>, e: Ev, who = named(c, near, [e.host])): AstraEvent => ({ id: e.id, title: e.title, kind: e.kind, course: e.course, starts: iso(e.starts), space: e.space, host: who(e.host), mine: e.host === c.actor.account, entered: e.team, riders: e.riders, ...(e.series === null ? {} : { series: e.series, round: e.round ?? 0 }) });
/** Everyone whose screen may be showing these. */
async function watching(db: D1Database, ids: string[]): Promise<string[]> {
  const { results } = await db.prepare('WITH these AS (SELECT * FROM astra_events WHERE id IN (SELECT value FROM json_each(?1))) SELECT host AS a FROM these UNION SELECT space FROM these WHERE space IS NOT NULL UNION SELECT n.account FROM astra_entries n JOIN these ON these.id = n.event UNION SELECT s.account FROM astra_asked s JOIN these ON these.id = s.event').bind(JSON.stringify(ids)).all<{ a: string }>(); return results.map((r) => r.a);
}
export const tellAll = async (c: Pick<Ctx, 'env' | 'touch'>, ids: string[]) => { for (const a of await watching(c.env.DB, ids)) c.touch(a, 'astra'); };
/** The next few that are any use to them: joined and not finished, or still to start. */
export async function nextFew(c: C): Promise<AstraEvent[]> {
  const near = await circle(c.env.DB, c.actor), now = +c.now, { results } = await c.env.DB.prepare(`${THEIRS} WHERE e.starts > ?3 AND m.finish IS NULL AND (m.account IS NOT NULL OR e.starts > ?4) AND ${theirs(c.actor)} ORDER BY e.starts, e.id LIMIT 5`).bind(c.actor.account, those(near), now - OVER, now).all<Ev>(); return results.map((e) => shown(c, near, e));
}

/* ---- how it stands ---- */
interface Entry { event: string; round: number | null; account: string; name: string; team: 1 | 2; joined: number; metres: number; finish: number | null; sensor: number | null; ruling: string | null }
/** Those who've finished and count, those whose finish doesn't, and then the rest, by how far they've got. */
function placed(rows: Entry[]): Entry[] {
  const first = classify(rows), counts = new Set(first.map((r) => r.account)), rest = rows.filter((r) => !counts.has(r.account));
  return [...first, ...rest.sort((a, b) => (a.finish ?? Infinity) - (b.finish ?? Infinity) || b.metres - a.metres || a.joined - b.joined)];
}
const standing = (s: ReturnType<typeof championshipTable>['ranking'][number], who: { account: string; name: string }, me: boolean): AstraStanding => ({ ...who, me, team: s.team, rank: s.rank, points: s.points, wins: s.wins, starts: s.starts, division: s.division, change: s.change, ...(s.qualifying === undefined ? {} : { qualifying: s.qualifying }) });

/** Its riders, in any round. */
const IN = 'FROM astra_entries n JOIN astra_events e ON e.id = n.event WHERE e.series = ?1';
/** Refuses anyone but its host, who may do more with it than join. */
async function hosted(c: C, id: string, say: string): Promise<Seen> { const s = await seen(c, id); if (s.e.host !== c.actor.account) throw new Refused('not_allowed', say); return s; }
/** What goes with a captain: the plans of the team they led. `which` picks the captaincies, as `k`. */
export const uncaptained = (db: D1Database, which: string, ...binds: unknown[]): D1PreparedStatement[] => [db.prepare(`DELETE FROM astra_plans WHERE (event, team) IN (SELECT e.id, k.team FROM astra_captains k JOIN astra_events e ON e.series = k.series WHERE ${which})`).bind(...binds), db.prepare(`DELETE FROM astra_captains AS k WHERE ${which}`).bind(...binds)];

export const eventViews: Pick<Handlers<'core', Env>, 'astra.events' | 'astra.event' | 'astra.event.make' | 'astra.event.enter' | 'astra.event.leave' | 'astra.event.cancel' | 'astra.event.rule' | 'astra.event.captain' | 'astra.event.plan' | 'astra.base'> = {
  async 'astra.events'(c) {
    const db = c.env.DB, me = c.actor.account, near = await circle(db, c.actor), past = !!c.query.past, [all, bases] = await together(db, [
      db.prepare(`${THEIRS} WHERE e.starts ${past ? '<=' : '>'} ?3 AND ${theirs(c.actor)} ORDER BY e.starts ${past ? 'DESC' : ''}, e.id LIMIT ${LIST}`).bind(me, those(near), +c.now - OVER),
      db.prepare(`SELECT s.id AS space, s.name, b.cafe, m.role = 'owner' AS mine FROM members m JOIN spaces s ON s.id = m.space LEFT JOIN astra_bases b ON b.space = s.id WHERE m.account = ?1 AND (b.cafe IS NOT NULL OR m.role = 'owner')${within(c.actor, 'm.space')} ORDER BY s.name, s.id`).bind(me)]) as unknown as [D1Result<Ev>, D1Result<{ space: string; name: string; cafe: number | null; mine: number }>];
    return { events: all.results.map((e) => shown(c, near, e)), bases: bases.results.map((b) => ({ ...b, mine: !!b.mine })) };
  },
  async 'astra.event'(c) {
    const db = c.env.DB, me = c.actor.account, { e, near } = await seen(c, c.params.id), [every, rounds, captains, plan] = await Promise.all([
      db.prepare('SELECT n.event, e.round, n.account, n.name, n.team, n.joined, n.metres, n.finish, n.sensor, n.ruling FROM astra_entries n JOIN astra_events e ON e.id = n.event WHERE e.id = ?1 OR e.series = ?2 ORDER BY e.round, n.joined, n.account').bind(e.id, e.series).all<Entry>().then((r) => r.results), roundsOf(c, e),
      db.prepare('SELECT account FROM astra_captains WHERE series = ?1').bind(e.series).all<{ account: string }>().then((r) => new Set(r.results.map((x) => x.account))), db.prepare('SELECT plan FROM astra_plans WHERE event = ?1 AND team = ?2').bind(e.id, e.team).first<string>('plan')]);
    const who = named(c, near, [...every.map((r) => r.account), e.host]), here = every.filter((r) => r.event === e.id), first = new Map(every.flatMap((r) => r.round === 0 && r.finish !== null && r.sensor === 1 && !r.ruling ? [[r.account, r.finish] as const] : []));
    // (qualifying sets who starts where, and whoever hasn't a time starts behind, in the order they joined)
    const grid = e.series ? new Map([...here].sort((a, b) => { const x = first.get(a.account) ?? Infinity, y = first.get(b.account) ?? Infinity; return x === y ? a.joined - b.joined : x - y; }).map((r, i) => [r.account, i + 1])) : null;
    const rows = placed(here).map((r): AstraEntry => ({ ...who(r.account), me: r.account === me, team: r.team, metres: r.metres, finish: r.finish, sensor: r.sensor === null ? null : !!r.sensor, ruling: r.ruling, captain: captains.has(r.account), ...(grid ? { grid: grid.get(r.account)! } : {}) }));
    // (a relay's second rider is told where they stand by everyone who joined before them, whoever that is)
    const mine = here.find((r) => r.account === me), before = mine ? here.filter((r) => r.team === mine.team && r.joined < mine.joined) : [], slot = mine && e.kind === 'relay' ? before.length === 0 ? 'first' as const : before.length > 1 ? 'full' as const : before[0]!.finish === null ? 'waiting' as const : 'second' as const : undefined;
    const table = e.series ? championshipTable(every.filter((r) => r.finish !== null).map((r) => ({ ...r, id: r.account, round: r.round ?? 0 }))).ranking.map((s) => standing(s, who(s.id), s.id === me)) : undefined;
    return { event: shown(c, near, e, who), rows, plan, captain: captains.has(me), ...(slot ? { slot } : {}), ...(table ? { rounds: rounds.map((r) => shown(c, near, r, who)), table } : {}) };
  },
  async 'astra.event.make'(c) {
    const db = c.env.DB, me = c.actor.account, now = +c.now, { title, kind, course } = c.body, starts = Date.parse(c.body.starts), space = c.body.space && c.body.space !== 'me' ? c.body.space : null, people = [...new Set(c.body.people)].filter((a) => a !== me);
    if (!known(course)) throw new Refused('bad_request', 'Choose one of Astra’s courses.', { field: 'course' }); if (!eligibleCourse(kind, course)) throw new Refused('bad_request', 'That course doesn’t suit this kind of ride. Choose another.', { field: 'course' });
    if (starts < now - 2 * MIN) throw new Refused('bad_request', 'That time has passed. Choose a later one.', { field: 'starts' }); if (starts > now + 60 * DAY) throw new Refused('bad_request', 'Choose a time in the next 60 days.', { field: 'starts' });
    if (space) { const role = await roleIn(db, c.actor, space); if (!role) throw new Refused('not_found', 'That space isn’t here any more.', { field: 'space' }); if (role === 'view') throw new Refused('not_allowed', 'You can look at this space, but not change it.', { field: 'space' }); }
    if (people.length) { const may = new Set(riding(await circle(db, c.actor))); if (people.some((a) => !may.has(a))) throw new Refused('cannot', 'You can ask anyone who shares a space with you or is your friend in Chat, once their Astra is here too.', { field: 'people' }); }
    if ((await db.prepare('SELECT count(*) AS n FROM astra_events WHERE host = ?1 AND starts > ?2 AND coalesce(round, 0) = 0').bind(me, now).first<number>('n'))! >= ARRANGED) throw new Refused('cannot', `You’ve arranged ${ARRANGED} already. Cancel one first.`);
    // (a day apart as their clocks have it, which is an hour more or less where those change)
    const zone = zoneOr(c.actor.zone), id = newId('ast'), rounds = (kind === 'series' ? championship : [{ kind, course }]).map((r, i) => ({ id: i ? newId('ast') : id, kind: r.kind, course: r.course, starts: i ? instantAt(zone, wallAt(zone, starts) + i * DAY) : starts, title, ...(kind === 'series' ? { series: id, round: i } : {}) })), list = JSON.stringify(rounds);
    try {
      const seqs = await commit(db, await inDay(c, rounds), [
        db.prepare('INSERT INTO guard (ok) SELECT ?1 IS NULL OR EXISTS (SELECT 1 FROM members WHERE space = ?1 AND account = ?2)').bind(space, me),
        db.prepare("INSERT INTO astra_events (id, host, space, title, kind, course, starts, series, round, made) SELECT json_extract(r.value, '$.id'), ?2, ?3, json_extract(r.value, '$.title'), json_extract(r.value, '$.kind'), json_extract(r.value, '$.course'), json_extract(r.value, '$.starts'), json_extract(r.value, '$.series'), json_extract(r.value, '$.round'), ?4 FROM json_each(?1) r").bind(list, me, space, now),
        db.prepare("INSERT INTO astra_asked (event, account) SELECT json_extract(r.value, '$.id'), p.value FROM json_each(?1) r, json_each(?2) p").bind(list, JSON.stringify(people)),
        db.prepare("INSERT INTO astra_entries (event, account, name, team, joined) SELECT json_extract(r.value, '$.id'), ?2, ?3, 1, ?4 FROM json_each(?1) r").bind(list, me, c.actor.name, now)]);
      c.touch(me, 'items', seqs.get(me));
    } catch (e) { if (e instanceof Stale) throw new Refused('not_found', 'That space isn’t here any more.', { field: 'space' }); throw e; }
    for (const a of [me, ...(space ? [space] : []), ...people]) c.touch(a, 'astra'); c.status(201); return { id };
  },
  /** One place, in a championship, is a place in all four rounds. */
  async 'astra.event.enter'(c) {
    const db = c.env.DB, me = c.actor.account, now = +c.now, { team } = c.body;
    for (let turn = 0; ; turn++) {
      const { e, near } = await seen(c, c.params.id), rounds = await roundsOf(c, e), first = rounds[0], was = rounds.find((r) => r.team)?.team ?? null, moves = was !== null && was !== team; if (!first) throw new Refused('not_found', NONE); if (rounds.every((r) => r.team === team)) return { ok: true };
      if (rounds.at(-1)!.starts <= now - OVER) throw new Refused('cannot', 'That’s over.'); if (moves && first.starts <= now) throw new Refused('cannot', 'It has started, so you’re in the team you began in.');
      // (asked now, and again as it's written: they may have been let go of a moment ago, and a round they've ridden is no way back in)
      const fresh = rounds.some((r) => !r.team), mayJoin = `EXISTS (SELECT 1 FROM astra_events e WHERE e.id = ?3 AND ${open(c.actor)})`, may = [me, those(near), first.id]; if (fresh && !await db.prepare(`SELECT 1 WHERE ${mayJoin}`).bind(...may).first()) throw new Refused('cannot', 'You can’t join this any more.');
      const ids = JSON.stringify(rounds.map((r) => r.id)), legs = e.kind === 'relay' ? LEGS : RIDERS, inTeam = (await db.prepare('SELECT count(*) AS n FROM astra_entries WHERE event = ?1 AND team = ?2 AND account <> ?3').bind(first.id, team, me).first<number>('n'))!;
      if (!first.team && first.riders >= RIDERS) throw new Refused('cannot', 'This event is full.'); if (inTeam >= legs) throw new Refused('cannot', 'Both places in that team are taken.', { field: 'team' });
      // (someone who left the space with a round ridden, and has come back, keeps it. What was true a moment ago has to be true as it's written, or it's all looked at again: two can want the last place at once. And whoever's written later has joined later, as a relay goes by that)
      const still = db.prepare('INSERT INTO guard (ok) SELECT (SELECT count(*) FROM astra_events WHERE id IN (SELECT value FROM json_each(?1))) = json_array_length(?1) AND (SELECT count(*) FROM astra_entries WHERE event = ?2 AND account <> ?3) < ?4 AND (SELECT count(*) FROM astra_entries WHERE event = ?2 AND account <> ?3 AND team = ?5) < ?6 AND coalesce((SELECT max(team) FROM astra_entries WHERE account = ?3 AND event IN (SELECT value FROM json_each(?1))), 0) = ?7').bind(ids, first.id, me, RIDERS, team, legs, was ?? 0);
      const next = '(SELECT max(?4, coalesce(max(x.joined) + 1, 0)) FROM astra_entries x WHERE x.event = ?5)', put = moves
        ? [...uncaptained(db, 'k.account = ?1 AND k.series = ?2', me, e.series), db.prepare(`UPDATE astra_entries SET team = ?3, joined = ${next} WHERE account = ?2 AND event IN (SELECT value FROM json_each(?1))`).bind(ids, me, team, now, first.id)]
        : [db.prepare(`INSERT INTO astra_entries (event, account, name, team, joined) SELECT r.value, ?2, ?6, ?3, ${next} FROM json_each(?1) r WHERE true ON CONFLICT (event, account) DO NOTHING`).bind(ids, me, team, now, first.id, c.actor.name)];
      try { const seqs = await commit(db, moves ? [] : await inDay(c, rounds.filter((r) => r.starts > now - OVER)), [still, ...(fresh ? [db.prepare(`INSERT INTO guard (ok) SELECT ${mayJoin}`).bind(...may)] : []), ...put]); if (seqs.has(me)) c.touch(me, 'items', seqs.get(me)); } catch (x) { if (!(x instanceof Stale)) throw x; if (turn < 4) continue; throw new Refused('busy', 'Others are joining just now. Try again in a moment.', { retry: 2 }); }
      await tellAll(c, rounds.map((r) => r.id)); return { ok: true };
    }
  },
  /** Always works, and always says the same, whether or not they were in it or it was ever there. */
  async 'astra.event.leave'(c) {
    const db = c.env.DB, me = c.actor.account, { results } = await db.prepare(`SELECT n.event FROM astra_entries n JOIN astra_events e ON e.id = n.event WHERE n.account = ?1 AND (e.id = ?2 OR e.series = (SELECT series FROM astra_events WHERE id = ?2))${itsOwn(c.actor)}`).bind(me, c.params.id).all<{ event: string }>(), ids = results.map((r) => r.event); if (!ids.length) return { ok: true };
    await tellAll(c, ids); const list = JSON.stringify(ids); for (const s of await daysOf(db, 'n.account = ?1 AND n.event IN (SELECT value FROM json_each(?2))', me, list)) c.touch(s);
    await together(db, [...outOfDays(db, 'n.account = ?1 AND n.event IN (SELECT value FROM json_each(?2))', [me, list], +c.now), ...uncaptained(db, 'k.account = ?1 AND k.series IN (SELECT value FROM json_each(?2))', me, list), db.prepare('DELETE FROM astra_entries WHERE account = ?1 AND event IN (SELECT value FROM json_each(?2))').bind(me, list)]);
    return { ok: true };
  },
  async 'astra.event.cancel'(c) {
    const db = c.env.DB, me = c.actor.account, { e } = await hosted(c, c.params.id, 'Only whoever arranged it can cancel it.'), ids = (await roundsOf(c, e)).map((r) => r.id);
    await calledOff(c, 'e.id IN (SELECT value FROM json_each(?1))', JSON.stringify(ids)); const list = JSON.stringify(ids);
    await together(db, [...outOfDays(db, 'n.event IN (SELECT value FROM json_each(?1))', [list], +c.now), db.prepare('DELETE FROM astra_events WHERE host = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(me, list)]); return { ok: true };
  },
  async 'astra.event.rule'(c) {
    const { e } = await hosted(c, c.params.id, 'Only whoever arranged it can review a finish.'), { reason } = c.body; if (e.kind === 'group') throw new Refused('cannot', 'A group ride has no finish to review.');
    const did = await c.env.DB.prepare('UPDATE astra_entries SET ruling = ?3, ruled = ?4 WHERE event = ?1 AND account = ?2 AND finish IS NOT NULL RETURNING account').bind(e.id, c.params.account, reason, reason && +c.now).first();
    if (!did) throw new Refused('not_found', 'They haven’t finished this one.'); await tellAll(c, [e.id]); return { ok: true };
  },
  async 'astra.event.captain'(c) {
    const db = c.env.DB, { e } = await hosted(c, c.params.id, 'Only whoever arranged it can choose a captain.'), { team } = c.params, { account } = c.body; if (!e.series) throw new Refused('cannot', 'Only a championship’s teams have captains.');
    const now = await db.prepare('SELECT account FROM astra_captains WHERE series = ?1 AND team = ?2').bind(e.series, team).first<string>('account'); if (now === account) return { ok: true };
    if (account && !await db.prepare(`SELECT 1 ${IN} AND n.account = ?2 AND n.team = ?3`).bind(e.series, account, team).first()) throw new Refused('not_found', 'They aren’t in that team.', { field: 'account' });
    // (a plan was the last captain's, so it goes with them)
    await together(db, [...uncaptained(db, 'k.series = ?1 AND k.team = ?2', e.series, team), account !== null && db.prepare(`INSERT INTO astra_captains (series, account, team) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 ${IN} AND n.account = ?2 AND n.team = ?3)`).bind(e.series, account, team)]); await tellAll(c, [e.series]); return { ok: true };
  },
  async 'astra.event.plan'(c) {
    const db = c.env.DB, me = c.actor.account, { e } = await seen(c, c.params.id), { plan } = c.body; if (!e.series) throw new Refused('cannot', 'Only a championship’s teams have plans.'); if (plan !== null && !Object.hasOwn(plans, plan)) throw new Refused('bad_request', 'Choose one of the plans.', { field: 'plan' });
    if (e.starts <= +c.now - OVER) throw new Refused('cannot', 'That round’s over.'); if (!await db.prepare('SELECT 1 FROM astra_captains WHERE series = ?1 AND team = ?2 AND account = ?3').bind(e.series, e.team, me).first()) throw new Refused('not_allowed', 'Only your team’s captain can choose its plan.');
    await (plan === null ? db.prepare('DELETE FROM astra_plans WHERE event = ?1 AND team = ?2').bind(e.id, e.team) : db.prepare('INSERT INTO astra_plans (event, team, plan) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM astra_captains WHERE series = ?4 AND team = ?2 AND account = ?5) ON CONFLICT (event, team) DO UPDATE SET plan = excluded.plan').bind(e.id, e.team, plan, e.series, me)).run();
    await tellAll(c, [e.id]); return { ok: true };
  },
  async 'astra.base'(c) {
    const db = c.env.DB, { space } = c.params, { cafe } = c.body, role = space === 'me' ? null : await roleIn(db, c.actor, space); if (!role) throw new Refused('not_found', 'That space isn’t here any more.'); if (role !== 'owner') throw new Refused('not_allowed', 'Only whoever runs this space can choose where it meets.');
    if (cafe !== null && !cafeRoads.includes(cafe)) throw new Refused('bad_request', 'Choose one of Astra’s cafés.', { field: 'cafe' });
    await (cafe === null ? db.prepare('DELETE FROM astra_bases WHERE space = ?1').bind(space) : db.prepare('INSERT INTO astra_bases (space, cafe) VALUES (?1, ?2) ON CONFLICT (space) DO UPDATE SET cafe = excluded.cafe').bind(space, cafe)).run(); c.touch(space, 'astra'); return { ok: true };
  },
};

/** Before events go (`which` picks them, as `e`): every screen that has one hears of it, and whoever was still to ride in one is told, once. Its host is named, if it's them who did, to those who may know who they are. */
export async function calledOff(c: Ctx, which: string, bind: string): Promise<void> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, { results: off } = await db.prepare(`SELECT e.id, e.host, e.title, e.starts, coalesce(e.series, e.id) AS one, n.account FROM astra_events e LEFT JOIN astra_entries n ON n.event = e.id AND n.finish IS NULL AND n.account <> ?2 WHERE ${which} ORDER BY e.starts`).bind(bind, me).all<{ id: string; host: string; title: string; starts: number; one: string; account: string | null }>(); if (!off.length) return;
  const ids = [...new Set(off.map((r) => r.id))]; await tellAll(c, ids); for (const s of await daysOf(db, 'n.event IN (SELECT value FROM json_each(?1))', JSON.stringify(ids))) c.touch(s);
  const near = await circle(db, anywhere(c).actor), said = new Set<string>();
  for (const r of off) { if (!r.account || r.starts <= now - OVER || said.has(`${r.one} ${r.account}`)) continue; said.add(`${r.one} ${r.account}`); c.tell({ account: r.account, title: r.host === me && c.actor.via !== 'system' && near.has(r.account) ? `${c.actor.name} cancelled ${r.title}` : `${r.title} was cancelled`, url: '/astra/events', tag: `astra-${r.one}`, kind: 'fitness', until: iso(Math.max(r.starts, now + HOUR)) }); }
}
