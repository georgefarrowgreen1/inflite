// Races, and how they went. One that's still to come is also a planned activity in the diary, written in the same breath, and
// there its name, day and time can be changed like anything else's: where the two say different things, the diary is right.
import { Refused, type Actor, type ItemPatch, type Matters, type Race, type Training } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { said } from '../journal.ts';
import { visible } from '../spaces.ts';
import { Stale, byOf, bytes, commit, contentOf, dataOf, explain, findAll, laid, journalled, patched, settled, sorted, toItem, type Entry, type Row, type Write } from '../store.ts';
import { clip } from '../views/say.ts';
import { DAY, dayAt, daysFrom, zoneOr } from '../views/when.ts';
import { sayChanged, sayMade, sayRemoved } from '../words.ts';
import { outside, reached, unsaid } from './alone.ts';
import { shaOf } from './bytes.ts';
import { again, planDue, type Asking } from './form.ts';

type Data = Pick<Race, 'matters' | 'starts' | 'target' | 'route' | 'bike' | 'result' | 'plan'>; type Kept = { id: string; account: string; item: string | null; name: string; kind: Race['kind']; day: string; data: string; revision: number; updated: number; gone: number | null };
type Joined = Kept & { version: number | null; deleted: number | null; title: string | null; begins: number | null; all_day: string | null; its_bike: string | null; its_activity: string | null; away: number };
const MOST = 500, PLAN = 256 * 1024, KEPT = 30, GONE = 'That race isn’t here any more.', EFFORT = 'Race', SPORT: Record<Race['kind'], 'ride' | 'run' | 'other'> = { sportive: 'ride', race: 'ride', tt: 'ride', run: 'run', tri: 'other', other: 'other' };
/** One as it is now, with what the diary says of it, or last said if it's been taken out of there since. `whole`: with its pacing, which is for one at a time. */
function raceOf(r: Joined, zone: string, whole: boolean): Race {
  const { plan, result, bike, starts, ...d } = JSON.parse(r.data) as Data, here = r.version !== null && r.deleted === null, its = here || r.version !== null && r.deleted! > r.updated, at = its ? r.begins === null ? undefined : iso(r.begins) : starts, day = its ? r.begins !== null ? dayAt(zone, r.begins) : r.all_day ?? r.day : r.day;
  // (its revision moves on with either of the two, so that neither can be written over unseen)
  return { id: r.id, revision: r.revision + (r.version ?? 0), item: here ? r.item : null, name: its && r.title ? clip(r.title, 80) : r.name, kind: r.kind, day, ...(at ? { starts: at } : {}), ...d, ...(bike && r.its_bike ? { bike } : {}), ...(whole && plan !== undefined ? { plan } : {}), ...(result ? { result: { seconds: result.seconds, ...(r.its_activity ? { activity: r.its_activity } : {}) } } : {}) };
}
/** True of one that was removed, or whose adding was undone. It's `gone` for as long as its day in the diary has been: put back there, by Undo or from the Bin, it's a race again, and taken out of there after that it's still one. (One changed here since it was added was there before what's undone; but one a plan added goes with that plan, whatever was done to it since: its id has the plan's in it.) */
const AWAY = "(r.gone IS NOT NULL AND (i.id IS NULL OR i.deleted IS r.gone) OR i.deleted IS NOT NULL AND EXISTS (SELECT 1 FROM journal j JOIN journal m ON m.id = j.undoes WHERE j.item = i.id AND j.version = i.version AND m.did = 'made' AND (r.revision = 1 OR m.plan IS NOT NULL AND instr(r.id, 'rac_' || m.plan || '-') = 1)))";
/** (one whose day in the diary is in a space whoever's asking wasn't given isn't a race to them, nor a name to know) */
const hid = (a: Actor) => { const seen = reached(a, 'i.id'); return seen && ` AND (i.id IS NULL OR 1${seen})`; };
async function rowsOf(c: Asking, id: string | null, all: boolean): Promise<Joined[]> {
  return (await c.env.DB.prepare(`SELECT r.id, r.account, r.item, r.name, r.kind, r.day, ${id ? 'r.data' : "json_remove(r.data, '$.plan') AS data"}, r.revision, r.updated, r.gone, ${AWAY} AS away, i.version, i.deleted, i.title, i.starts AS begins, i.all_day,
    (SELECT g.id FROM fit_gear g WHERE g.id = json_extract(r.data, '$.bike') AND g.account = r.account) AS its_bike, (SELECT x.id FROM items x JOIN fit_activities a ON a.item = x.id WHERE x.id = json_extract(r.data, '$.result.activity') AND a.account = r.account AND x.deleted IS NULL${unsaid(c.actor, 'x.id')}) AS its_activity
    FROM fit_races r LEFT JOIN items i ON i.id = r.item WHERE ${id ? 'r.id = ?1' : 'r.account = ?1'}${hid(c.actor)}${all ? '' : ` AND NOT ${AWAY}`}`).bind(id ?? c.actor.account).all<Joined>()).results;
}
/** All of theirs: what's to come first, soonest first, and then what's been, latest first. `from`: only from a day on. */
export async function racesOf(c: Asking, o: { from?: string } = {}): Promise<Race[]> {
  const zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), all = (await rowsOf(c, null, false)).map((r) => raceOf(r, zone, false)).filter((r) => !o.from || r.day >= o.from).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.starts ?? '') < (b.starts ?? '') ? -1 : 1); return [...all.filter((r) => r.day >= today), ...all.filter((r) => r.day < today).reverse()];
}
/** The races the engines train for. */
export const KINDS: ReadonlySet<string> = new Set(['sportive', 'race', 'tt']);
/** How much each matters. For one that was never said, as it was before anybody was asked: the next ride is what the plan's built to, and anything else has its own day and no more (so a run every Saturday doesn't make every week an easy one). A ride well after it is what's next. */
export function weighed(all: Race[], today: string): (Race & { matters: Matters })[] {
  let last = ''; return [...all].sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0).map((r) => { const from = last < today && r.day >= today ? '' : last, matters = r.matters ?? (KINDS.has(r.kind) && (!from || daysFrom(from, r.day) >= 28) ? 'main' : 'fun'); if (matters === 'main') last = r.day; return { ...r, matters }; });
}
async function one(c: Asking, id: string): Promise<{ row: Joined; race: Race } | null> { const row = (await rowsOf(c, id, false)).find((r) => r.account === c.actor.account); return row ? { row, race: raceOf(row, zoneOr(c.actor.zone), true) } : null; }
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b)), no = (field: string, say: string) => new Refused('bad_request', say, { field });

/** What's in the diary for it. What someone has written there since stays: only what the race says is changed. `had`: null for one that goes back in, which may have been emptied since. */
function itemFor(c: Ctx, id: string, was: Row | null, r: Omit<Race, 'id' | 'revision' | 'item'>, had: Race | null, route: { distance?: number; climb?: number } | null, today: string): Row {
  const when = r.starts ? { starts: r.starts, ends: r.target ? iso(Date.parse(r.starts) + Math.max(60, r.target) * 1000) : null } : { allDay: r.day }, done = !!r.result;
  const data = { sport: SPORT[r.kind], planned: true, effort: EFFORT, ...(r.target ? { minutes: Math.min(2880, Math.max(1, Math.round(r.target / 60))) } : {}), ...(r.route ? { route: r.route, ...route } : {}), ...(done ? { done } : {}) };
  if (!was) return laid(c, { type: 'activity', title: r.name, ...(r.starts ? { starts: r.starts, ...(when.ends ? { ends: when.ends } : {}) } : { allDay: r.day }), data }, id, c.actor.account);
  const p: Omit<ItemPatch, 'version'> = { ...(r.name !== had?.name ? { title: r.name } : {}), ...(r.day !== had?.day || r.starts !== had?.starts || r.target !== had?.target ? r.starts ? when : { allDay: r.day, starts: null, ends: null } : {}), data: { ...(r.kind !== had?.kind ? { sport: data.sport } : {}), ...(r.target !== had?.target ? { minutes: data.minutes ?? null } : {}), ...(r.route !== had?.route ? { route: r.route ?? null, distance: route?.distance ?? null, climb: route?.climb ?? null } : {}), ...(done !== !!had?.result && (done || r.day >= today) ? { done: done || null } : {}), ...(had ? {} : { planned: true, effort: EFFORT }) } };
  return settled(patched(was, p, c));
}
export const raceViews: Pick<Handlers<'core', Env>, 'races.list' | 'races.get' | 'races.set' | 'races.remove'> = {
  async 'races.list'(c) { return { races: await racesOf(c) }; },
  // (its pacing has the course in it, point by point: that's no outside app's or key's, as no recording is)
  async 'races.get'(c) { const r = await one(c, c.params.id); if (!r) throw new Refused('not_found', GONE); const { plan, ...bare } = r.race; return { race: outside(c.actor) || plan === undefined ? bare : { ...bare, plan } }; },
  /** The whole of it, but for its pacing, which the list doesn't have: left out, that stays as it is, and null takes it away. */
  async 'races.set'(c) {
    const db = c.env.DB, me = c.actor.account, { id } = c.params, { revision, plan, ...b } = c.body, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now); if (plan != null && bytes(JSON.stringify(plan)) > PLAN) throw new Refused('too_big', 'That pacing is too long to keep.');
    for (let turn = 0; ; turn++) {
      const any = (await rowsOf(c, id, true))[0]; if (any && any.account !== me) throw no('id', 'That id is taken.'); if (any?.away || !any && revision) throw new Refused('not_found', GONE);
      const had = any ? raceOf(any, zone, true) : null, day = b.starts ? dayAt(zone, Date.parse(b.starts)) : b.day, next: Omit<Race, 'id' | 'revision' | 'item'> = { ...b, ...(b.starts ? { starts: iso(Date.parse(b.starts)) } : {}), day, ...(plan === undefined ? had?.plan === undefined ? {} : { plan: had.plan } : plan === null ? {} : { plan }) };
      // (sent twice, or nothing changed: there it is)
      if (had) { const { id: _, revision: at, item: __, ...was } = had; if (same(was, next)) return { race: had }; if (at !== revision) throw new Refused('changed_elsewhere', undefined, { current: at }); }
      else if ((await db.prepare('SELECT count(*) AS n FROM fit_races WHERE account = ?1 AND gone IS NULL').bind(me).first<number>('n'))! >= MOST) throw new Refused('cannot', `That’s ${MOST} races already. Remove one you don’t need first.`);
      const itemId = any?.item ?? `itm_race-${(await shaOf(new TextEncoder().encode(`${me}\n${id}`))).slice(0, 24)}`, rows = await findAll(db, [itemId, ...(next.route ? [next.route] : [])]), item = rows.get(itemId) ?? null, road = next.route ? rows.get(next.route) : undefined;
      let route: { distance?: number; climb?: number } | null = null; if (road && road.deleted === null && road.type === 'document' && (await visible(db, c.actor)).includes(road.space)) { const d = dataOf<'document'>(road); if (d.kind === 'route') route = { ...(d.distance === undefined ? {} : { distance: d.distance }), ...(d.climb === undefined ? {} : { climb: d.climb }) }; }
      if (next.route && next.route !== had?.route && !route) throw no('route', 'That route isn’t here any more. Choose another.');
      if (next.bike && next.bike !== had?.bike && !await db.prepare("SELECT 1 FROM fit_gear WHERE id = ?1 AND account = ?2 AND kind = 'bike'").bind(next.bike, me).first()) throw no('bike', 'That bike isn’t here any more. Choose another.');
      if (next.result?.activity && next.result.activity !== had?.result?.activity && !await db.prepare('SELECT 1 FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.item = ?1 AND a.account = ?2 AND i.deleted IS NULL').bind(next.result.activity, me).first()) throw no('result.activity', 'That activity isn’t here any more. Choose another.');
      if (next.result && day > today) throw no('result', 'It hasn’t been yet. Say how it went once it has.');
      // one that's been has no need of a day in the diary unless it had one; and one they took out of it stays out until it's on another day
      const writes: Write[] = [], live = item && item.deleted === null, back = item && !live && day !== had?.day && day >= today; let entry: Entry | undefined;
      if (live || back || !item && day >= today) {
        const from = back ? { ...item, deleted: null, gone: null } : item, now = itemFor(c, itemId, from, next, back ? null : had, route, today);
        if (!item || back || contentOf(now) !== contentOf(item)) {
          if (item) Object.assign(now, { version: item.version + 1, updated: +c.now }); const made = !item || !!back; entry = explain(c, item ? 'changed' : 'made', item, now, made ? sayMade(toItem(now, c.actor)) : sayChanged(toItem(item!, c.actor), toItem(now, c.actor), c.actor.zone, null)); writes.push({ was: item, now, entry });
        }
      }
      const { name, kind, day: _d, ...data } = next, holds = writes.length || item ? itemId : null;
      try {
        await commit(db, writes, [
          db.prepare('INSERT INTO guard (ok) SELECT coalesce((SELECT revision FROM fit_races WHERE id = ?1), -1) = ?2').bind(id, any?.revision ?? -1), db.prepare('INSERT INTO guard (ok) SELECT coalesce((SELECT version FROM items WHERE id = ?1), 0) = ?2').bind(itemId, writes.length ? writes[0]!.now.version : item?.version ?? 0),
          db.prepare('INSERT INTO fit_races (id, account, item, name, kind, day, data, revision, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8) ON CONFLICT (id) DO UPDATE SET item = excluded.item, name = excluded.name, kind = excluded.kind, day = excluded.day, data = excluded.data, revision = revision + 1, updated = excluded.updated, gone = NULL').bind(id, me, holds, name, kind, day, JSON.stringify(data), +c.now), planDue(db, me, +c.now)]);
      } catch (e) { if (!(e instanceof Stale) || turn > 3) throw e instanceof Stale ? new Refused('busy') : e; continue; }
      for (const w of writes) c.touch(w.now.space, 'items', w.now.seq); c.touch(me, 'fitness'); await again(c, today); return { race: (await one(c, id))!.race, ...(entry ? { journal: entry.id } : {}) };
    }
  },
  async 'races.remove'(c) {
    const db = c.env.DB, me = c.actor.account;
    for (let turn = 0; ; turn++) {
      const r = await one(c, c.params.id); if (!r) throw new Refused('not_found', GONE); const was = r.race.item ? (await findAll(db, [r.race.item])).get(r.race.item)! : null, writes: Write[] = []; let entry: Entry | undefined;
      if (was) { const now: Row = { ...was, version: was.version + 1, updated: +c.now, deleted: +c.now, gone: null }; entry = explain(c, 'removed', was, now, sayRemoved(toItem(was, c.actor))); now.because = null; writes.push({ was, now, entry }); }
      try {
        // (kept as long as the Bin keeps its day, and then let go of)
        await commit(db, writes, [db.prepare('INSERT INTO guard (ok) SELECT coalesce((SELECT revision FROM fit_races WHERE id = ?1), -1) = ?2').bind(r.row.id, r.row.revision), db.prepare('UPDATE fit_races SET gone = coalesce((SELECT i.deleted FROM items i WHERE i.id = fit_races.item), ?2), revision = revision + 1, updated = ?2 WHERE id = ?1').bind(r.row.id, +c.now),
          db.prepare('DELETE FROM fit_races WHERE account = ?1 AND gone < ?2 AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = fit_races.item AND i.deleted IS NOT fit_races.gone)').bind(me, +c.now - KEPT * DAY), planDue(db, me, +c.now)]);
      } catch (e) { if (!(e instanceof Stale) || turn > 3) throw e instanceof Stale ? new Refused('busy') : e; continue; }
      for (const w of writes) c.touch(w.now.space, 'items', w.now.seq); c.touch(me, 'fitness'); await again(c, dayAt(zoneOr(c.actor.zone), +c.now)); return entry ? { journal: entry.id } : {};
    }
  },
};

/* ---- changed by a plan they said yes to. One that's added or removed has its day's own line in the history; a change to one has a line of its own, as most of it isn't in the diary ---- */
type Whole = Omit<Race, 'id' | 'revision' | 'item'>; type Said = Omit<Extract<Training, { what: 'race' }>, 'what'>;
interface Moved { id: string; was: Whole; now: Whole }
const wholeOf = ({ id: _, revision: _r, item: _i, ...r }: Race): Whole => r, setting = (c: Ctx, id: string, revision: number, r: Whole) => raceViews['races.set']({ ...c, params: { id }, body: { ...r, revision, plan: r.plan ?? null } } as unknown as Parameters<typeof raceViews['races.set']>[0]);
/** The part of a race that's put forward. */
export const saidOfRace = (r: Whole | Said): Said => { const time = 'time' in r ? r.time : (r as Whole).target; return { name: r.name, kind: r.kind, day: r.day, ...(r.matters ? { matters: r.matters } : {}), ...(r.starts ? { starts: iso(Date.parse(r.starts)) } : {}), ...(time ? { time } : {}) }; };
/** One as it is now, to whoever's asking. */
export const raceNow = async (c: Ctx, id: string): Promise<Race | null> => (await one(c, id))?.race ?? null;
export const raceIn = (e: Pick<Entry, 'did' | 'before'>): Moved | null => e.did === 'said' && e.before ? (JSON.parse(e.before) as { race?: Moved }).race ?? null : null;
/** Adds one, or changes what was said of it and leaves its route, its bike and its pacing alone. Answers with the line that puts it back, and its day in the diary. */
export async function changeRace(c: Ctx, id: string, to: Said): Promise<{ journal?: string; item?: string }> {
  const was = await raceNow(c, id), { time, ...rest } = to, next: Whole = { ...rest, ...(time ? { target: time } : {}) }; if (!was) { const r = await setting(c, id, 0, next); return { ...(r.journal ? { journal: r.journal } : {}), ...(r.race.item ? { item: r.race.item } : {}) }; }
  const { race } = await setting(c, id, was.revision, { ...(was.route ? { route: was.route } : {}), ...(was.bike ? { bike: was.bike } : {}), ...(was.plan === undefined ? {} : { plan: was.plan }), ...(was.result ? { result: was.result } : {}), ...next });
  const line: Entry = { ...said(c, c.actor.account, `Changed the race “${clip(race.name, 80)}”`, byOf(c.actor), c.actor.name), before: JSON.stringify({ type: 'activity', race: { id, was: wholeOf(was), now: wholeOf(race) } satisfies Moved }) }; await c.env.DB.batch(journalled(c.env.DB, [line])); return { journal: line.id };
}
export const dropRace = (c: Ctx, id: string): Promise<{ journal?: string }> => raceViews['races.remove']({ ...c, params: { id } } as unknown as Parameters<typeof raceViews['races.remove']>[0]);
/** Puts one back as it was, when nobody has changed it since. It marks that line undone and writes its own. */
export async function raceBack(c: Ctx, e: Pick<Entry, 'id' | 'account' | 'did' | 'before'>): Promise<void> {
  const m = raceIn(e), db = c.env.DB; if (!m || e.account !== c.actor.account) throw new Refused('cannot', 'There’s nothing to put back.'); if (outside(c.actor)) throw new Refused('not_allowed', 'That key isn’t allowed to do this.'); const now = await raceNow(c, m.id); if (!now) throw new Refused('cannot', GONE); if (!same(wholeOf(now), m.now)) throw new Refused('cannot', 'It’s been changed since.');
  await setting(c, m.id, now.revision, m.was); await db.batch([db.prepare('UPDATE journal SET undone = ?2 WHERE id = ?1').bind(e.id, +c.now), ...journalled(db, [{ ...said(c, e.account, `Put the race “${clip(m.was.name, 80)}” back as it was`, byOf(c.actor), c.actor.name), undoes: e.id }])]);
}
