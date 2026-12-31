// The way back. Before the switch nothing had been shown, so what was copied is let go of. After it, the aim is that every ride
// is there once: on the day, a week later, and after coming here again. What had been made of each is made again, whole, and
// every other name a ride has is written down as not to be listened to.
import { Refused, type AnswerOf } from '@inflite/contract';
import { chunks, together } from '@inflite/server';
import { fitnessGone } from '../fitness/leave.ts';
import { letGo } from '../fitness/bytes.ts';
import { FITNESS } from '../fitness/home.ts';
import { steadily, type Src } from '../fitness/work.ts';
import { unmade, type Came } from '../homes.ts';
import { said as line } from '../journal.ts';
import { commit, emptied, findAll, journalled, linksOf, type Row, type Write } from '../store.ts';
import { count, listOf } from '../views/say.ts';
import { nameOf, uncopy, type Go } from './fit-copy.ts';
import { hands } from './hands.ts';
import { AREA, HIDDEN, MIN, blank, drop, hidden, keep, mark, moreOf, rawOf, rowsOf, sure, type ActMore, type TwinMore } from './fit-rows.ts';
import { CONNECTED, putCame, usualBack } from './fit-switch.ts';
import { meThere, type Act } from './fit-there.ts';
import type { OutingMore } from './outings.ts';
import type { Carried } from './run.ts';

type Answer = AnswerOf<'carry.run'>; type Twin = TwinMore & { both?: string[]; data?: string[]; gave?: string[] };
const j = JSON.stringify, busy = () => new Refused('busy', undefined, { retry: 5 }), LOT = 200, SERVICES = ['garmin', 'wahoo', 'strava', 'apple-health'], key = (a: string, b: string) => `${a}\n${b}`;
/** Everything the older one would call it: Strava's and Garmin's own numbers with a letter before them, and one recorded here by when it began. */
export const oldNames = (s: Pick<Src, 'source' | 'ref'>): string[] => s.source === 'strava' ? [`s${s.ref}`] : s.source === 'garmin' ? [`g${s.ref}`] : s.source === 'older' || s.source === 'inflite' ? [s.ref] : [];
const touch = (g: Go, writes: Write[]) => { for (const w of writes) g.c.touch(w.now.space, 'items', w.now.seq); };

/** Each thing the switch took over is what it was: its place, its mark, and whether it could be changed. A twin or a night comes back whole, with what pointed at it. */
async function restore(g: Go, whole = true): Promise<boolean> {
  // (what isn't only to be read there can't be its again while Fitness lives here: `commit` refuses it. So the days of its plan go last, once it doesn't)
  const { db, me } = g, now = +g.c.now, some = whole ? '' : `AND (source <> '${FITNESS}' OR readonly = 1)`; return steadily(async () => {
    const { results: came } = await db.prepare(`SELECT * FROM came WHERE account = ?1 AND settled = 0 AND source IN (SELECT value FROM json_each(?2)) ${some} ORDER BY item, source, ref LIMIT ${LOT}`).bind(me, j(CONNECTED)).all<Came>(); if (!came.length) return true;
    // (all of one item's together, or the second lot wouldn't know that it had been given back already)
    const last = came.at(-1)!.item; for (const k of (await db.prepare(`SELECT * FROM came WHERE account = ?1 AND settled = 0 AND item = ?2 AND source IN (SELECT value FROM json_each(?3)) ${some}`).bind(me, last, j(CONNECTED)).all<Came>()).results) if (!came.some((x) => x.source === k.source && x.ref === k.ref)) came.push(k);
    const aside = (await rowsOf(db, me, ['twin', 'night'])).filter((r) => r.kind === 'night' || (moreOf<Partial<Twin>>(r)).came).map((r) => ({ r, was: rawOf<Row>(r), more: moreOf<Partial<Twin>>(r) })), lost = new Map(aside.map((a) => [key(a.was.source, a.was.ref!), a])), away = new Set((await rowsOf(db, me, ['activity'], "AND json_extract(more, '$.away') = 1")).map((r) => r.ref));
    const { results: known } = await db.prepare("SELECT source, ref, item FROM fit_sources WHERE account = ?1").bind(me).all<Pick<Src, 'source' | 'ref' | 'item'>>(), where = new Map(known.map((s) => [key(s.source, s.ref), s.item])), at = (k: Came) => { const [s, r] = k.source === FITNESS ? nameOf(k.ref) : [k.source, k.ref]; return where.get(key(s, r)) ?? k.item; };
    const rows = await findAll(db, [...came.flatMap((k) => [k.item, at(k)]), ...aside.flatMap((a) => [a.r.ref, ...a.more.links ?? []])]), W = new Map<string, Write>(), over: Came[] = [], done: Carried[] = [], freshly = (r: Row) => { let w = W.get(r.id); if (!w) W.set(r.id, w = { was: r, now: { ...r, version: r.version + 1, updated: now } }); return w.now; }, given = new Set<string>();
    const rank = (k: Came) => [FITNESS, 'garmin', 'wahoo', 'strava', 'apple-health'].indexOf(k.source);
    for (const k of came.sort((a, b) => rank(a) - rank(b))) {
      const t = lost.get(key(k.source, k.ref)); if (t) {
        const r = rows.get(t.r.ref), stays = rows.get(k.item); if (!r || r.owner !== me) continue; const n = freshly(r); Object.assign(n, t.was, { version: r.version + 1, updated: now, ...(t.r.kind === 'twin' && stays && stays.deleted !== null ? { deleted: stays.deleted, gone: stays.gone } : {}) }); done.push(t.r); given.add(r.id);
        for (const id of t.more.links ?? []) { const x = rows.get(id); if (!x || x.deleted !== null) continue; const m = freshly(x), has = linksOf(m); if (has.includes(k.item)) m.links = j([...new Set(t.more.both?.includes(id) ? [...has, r.id] : has.map((l) => l === k.item ? r.id : l))].slice(0, 200)); if (t.more.data?.includes(id)) m.data = m.data.replaceAll(j(k.item), j(r.id)); }
        if (stays && t.more.gave?.length) { const m = freshly(stays); m.links = j(linksOf(m).filter((l) => !t.more.gave!.includes(l))); } continue;
      }
      // (gone from there since, it stays here, and is theirs. So does the second of two that they've joined since: it can only be one of them)
      const r = rows.get(at(k)); if (!r || r.owner !== me) continue; if (k.source === FITNESS && away.has(k.ref) || given.has(r.id)) { over.push({ ...k, item: r.id, settled: 1 }); continue; }
      // (a planned day that's been changed since is read afresh, as the plan here may have made something else of it)
      given.add(r.id); Object.assign(freshly(r), { source: k.source, ref: k.ref, mark: /^(plan|offer):/.test(k.ref) && r.version !== k.version ? null : k.mark, chip: k.chip, readonly: k.readonly });
    }
    const writes = [...W.values()]; await commit(db, writes, [db.prepare("DELETE FROM came WHERE account = ?1 AND (source, ref) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?2))").bind(me, j(came.map((k) => [k.source, k.ref]))), ...putCame(db, over), ...unmade(db, writes), ...done.length ? drop(db, done) : []]); touch(g, writes); return false;
  }, busy);
}

/** What the older one has, by its id there and by when it began. */
async function there(g: Go) { const rows = (await rowsOf(g.db, g.me, ['activity'])).filter((r) => !moreOf<ActMore & { away?: 1 }>(r).away).map((r) => ({ id: r.ref, sport: rawOf<Act>(r).sport, start: r.there })), ids = new Set(rows.map((r) => r.id)); rows.sort((a, b) => a.start - b.start); return { ids, near: (sport: string, start: number) => { let lo = 0, hi = rows.length; while (lo < hi) { const m = (lo + hi) >> 1; if (rows[m]!.start < start - MIN) lo = m + 1; else hi = m; } const out: string[] = []; for (let i = lo; i < rows.length && rows[i]!.start <= start + MIN; i++) if (rows[i]!.sport === sport) out.push(rows[i]!.id); return out; } }; }
interface Mine { item: string; start: number; sport: string; source: string; ref: string | null; deleted: number | null; version: number }
const mineOf = async (g: Go, where = '') => (await g.db.prepare(`SELECT a.item, a.start, a.sport, i.source, i.ref, i.deleted, i.version FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 ${where} ORDER BY a.start, a.item`).bind(g.me).all<Mine>()).results;
/** Every name each ride has: where it came from, and where it was sent, since what it's called there is said back. */
type Named = Pick<Src, 'item' | 'source' | 'ref' | 'mark' | 'gone'>;
const sourcesBy = async (g: Go) => { const { results } = await g.db.prepare("SELECT item, source, ref, mark, gone FROM fit_sources WHERE account = ?1 UNION ALL SELECT f.item, f.dest, f.ref, NULL, NULL FROM fit_sends f WHERE f.account = ?1 AND f.ref IS NOT NULL AND NOT EXISTS (SELECT 1 FROM fit_sources s WHERE s.account = ?1 AND s.source = f.dest AND s.ref = f.ref)").bind(g.me).all<Named>(), by = new Map<string, Named[]>(); for (const s of results) by.set(s.item, [...by.get(s.item) ?? [], s]); return by; };
/** What came since: the older one's if it has it, and else the service's that gave it, by the name each will say it by. One recorded or added here has nobody else to be. */
async function since(g: Go): Promise<void> {
  const { db, me } = g, now = +g.c.now, old = await there(g), by = await sourcesBy(g); for (const lot of chunks(await mineOf(g, "AND i.source = 'inflite' AND i.deleted IS NULL"), LOT)) await steadily(async () => {
    const rows = await findAll(db, lot.map((m) => m.item)), names = lot.flatMap((m) => [...(by.get(m.item) ?? []).flatMap(oldNames), ...old.near(m.sport, m.start)]).map((r) => [FITNESS, r]).concat(lot.flatMap((m) => (by.get(m.item) ?? []).map((s) => [s.source, s.ref]))), taken = new Set((await db.prepare("SELECT source, ref FROM items WHERE owner = ?1 AND (source, ref) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?2))").bind(me, j(names)).all<{ source: string; ref: string }>()).results.map((r) => key(r.source, r.ref))), writes: Write[] = [];
    const settled = new Set((await db.prepare('SELECT source, ref FROM came WHERE account = ?1 AND settled = 1').bind(me).all<{ source: string; ref: string }>()).results.map((r) => key(r.source, r.ref)));
    for (const m of lot) {
      const r = rows.get(m.item); if (!r || r.deleted !== null || r.source !== 'inflite' || r.space !== r.owner && r.owner !== me) continue; const all = by.get(m.item) ?? [], free = (s: string, x: string) => !taken.has(key(s, x)) && !settled.has(key(s, x)); if (!all.length) continue;
      const id = [...all.flatMap(oldNames).filter((x) => old.ids.has(x)), ...old.near(m.sport, m.start)].find((x) => free(FITNESS, x)), s = id || all.some((x) => x.source === 'inflite' || x.source === 'older') ? undefined : SERVICES.flatMap((n) => all.filter((x) => x.source === n && x.gone === null)).find((x) => free(x.source, x.ref)); if (!id && !s) continue;
      const to = id ? { source: FITNESS, ref: id, mark: null } : { source: s!.source, ref: s!.ref, mark: s!.mark }; taken.add(key(to.source, to.ref)); writes.push({ was: r, now: { ...r, ...to, readonly: 1, version: r.version + 1, updated: now } });
    }
    await commit(db, writes, unmade(db, writes)); touch(g, writes);
  }, busy);
}
/** Every other name of every ride, so that no place that says it again makes a second one. */
async function names(g: Go): Promise<void> {
  const { db, me } = g, now = +g.c.now, old = await there(g), by = await sourcesBy(g), rows: Came[] = [], add = (m: Mine, source: string, ref: string) => { if (!(m.source === source && m.ref === ref)) rows.push({ account: me, source, ref, item: m.item, version: m.version, mark: null, chip: null, readonly: 0, settled: 1, gone: 0, missing: null, at: now }); };
  for (const m of await mineOf(g)) { const all = by.get(m.item) ?? []; for (const s of all) if (CONNECTED.includes(s.source)) add(m, s.source, s.ref); for (const x of new Set([...all.flatMap(oldNames), ...(m.deleted === null ? old.near(m.sport, m.start) : [])])) add(m, FITNESS, x); }
  // (but a name that something here goes by is that one's)
  const uniq = [...new Map(rows.map((r) => [key(r.source, r.ref), r])).values()]; await together(db, putCame(db, uniq)); await db.prepare('DELETE FROM came WHERE account = ?1 AND settled = 1 AND EXISTS (SELECT 1 FROM items i WHERE i.owner = came.account AND i.source = came.source AND i.ref = came.ref)').bind(me).run();
}
/** Sessions made here go, the ride of a planned route is its file's to do, and outings, races they've made their own and what they've put in the diary themselves stay. */
async function sessions(g: Go): Promise<void> {
  const { c, db, me } = g, now = +c.now, routes = await rowsOf(db, me, ['route']), rides = routes.flatMap((r) => moreOf<{ ride?: string }>(r).ride ?? []); for (const r of routes) if (r.state === 'here') await steadily(async () => { const b = await hands.route.backRoute(c, r); await commit(db, b.writes, [...unmade(db, b.writes), ...keep(db, me, [b.row])]); touch(g, b.writes); }, busy);
  await steadily(async () => {
    const { results } = await db.prepare("SELECT i.* FROM fit_sessions s JOIN items i ON i.id = s.id WHERE s.account = ?1 AND i.owner = ?1 AND i.source = 'inflite' AND i.deleted IS NULL AND (s.by IN ('plan', 'rule', 'older') OR i.id LIKE 'itm_fit-%') AND NOT EXISTS (SELECT 1 FROM fit_races r WHERE r.item = i.id) AND NOT EXISTS (SELECT 1 FROM came k WHERE k.account = ?1 AND k.item = i.id AND k.settled = 0) AND i.id NOT IN (SELECT value FROM json_each(?2))").bind(me, j(rides)).all<Row>(), writes = results.map((r): Write => ({ was: r, now: { ...r, ...emptied('activity'), starts: null, ends: null, all_day: null, all_day_until: null, because: null, version: r.version + 1, updated: now, deleted: now, gone: now } }));
    // (nothing of the plan here is kept for another time: it's made anew, and a row with no item would be a day off)
    await commit(db, writes, [...unmade(db, writes), db.prepare("DELETE FROM fit_sessions WHERE account = ?1 AND state IN ('planned', 'missed') AND activity IS NULL AND went IS NULL").bind(me)]); touch(g, writes);
  }, busy);
}
/** Rides that are only here, by name, for the page: before going back, which is when it matters, and after. */
export async function onlyHere(g: Go): Promise<string[]> {
  const old = await there(g), by = await sourcesBy(g), rows = await mineOf(g, "AND i.deleted IS NULL AND i.source = 'inflite' AND EXISTS (SELECT 1 FROM fit_sources s WHERE s.item = a.item AND s.source = 'inflite')"), only = rows.filter((m) => !by.get(m.item)!.flatMap(oldNames).some((x) => old.ids.has(x)) && !old.near(m.sport, m.start).length).reverse(); if (!only.length) return [];
  const n = only.length, items = await findAll(g.db, only.slice(0, 4).map((m) => m.item)), some = only.slice(0, 4).map((m) => items.get(m.item)!.title.slice(0, 40)); return [`${count(n, 'activity was', 'activities were')} recorded or added here and ${n === 1 ? 'isn’t' : 'aren’t'} in the older InFlite. ${n === 1 ? 'It stays in your diary, and you can download it' : 'They stay in your diary, and you can download them'}: ${n > 4 ? `${some.join(', ')} and ${n - 4} more` : listOf(some)}.`];
}

/** What was copied and never shown, let go of: all of it for someone who has never had Fitness here, and for anyone else only what this time made. `begun`: some of the switch had been done. */
async function forget(g: Go, had: boolean, begun: boolean): Promise<void> {
  const { c, db, me } = g, now = +c.now;
  // (outings, a route and days the plan was given may have got as far as the diary, in the moments before it was stopped)
  if (begun) {
    // (each is written down with the version it went at, or the next time it would be taken for one they'd removed themselves)
    await steadily(async () => {
      const mine = (await rowsOf(db, me, ['outing'])).filter((r) => r.state === 'here').map((r) => ({ r, m: moreOf<OutingMore>(r) })), made = new Map(mine.flatMap(({ r, m }): [string, number][] => [...m.made ? [[r.item!, r.here!] as [string, number]] : [], ...m.route && m.routeHere !== undefined ? [[m.route, m.routeHere] as [string, number]] : []]));
      const writes = [...(await findAll(db, [...made.keys()])).values()].filter((r) => r.owner === me && r.deleted === null && r.version === made.get(r.id)).map((r): Write => ({ was: r, now: { ...r, ...emptied(r.type), starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, because: null, version: r.version + 1, updated: now, deleted: now, gone: now } })), out = new Map(writes.map((w) => [w.now.id, w.now.version]));
      await commit(db, writes, [...unmade(db, writes), ...keep(db, me, mine.map(({ r, m }) => ({ ...r, state: 'copied', out: out.get(r.item!) ?? null, more: j({ ...(m.route ? { route: m.route, ...(out.has(m.route) ? { routeOut: out.get(m.route) } : {}) } : {}) } satisfies OutingMore) })))]); touch(g, writes);
    }, busy); await sessions(g); await racesOff(g);
  }
  if (had) { const rows = (await rowsOf(db, me, ['activity'])).filter((r) => r.item?.startsWith(HIDDEN)), here = await findAll(db, rows.map((r) => r.item!)); await uncopy(g, rows.filter((r) => { const x = here.get(r.item!); return x && hidden(x); })); return; }
  const gone = await fitnessGone(c.env, me), of = `SELECT id FROM items WHERE owner = ?1 AND deleted IS NOT NULL AND gone IS NOT NULL AND id IN (SELECT item FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity')`;
  await together(db, [db.prepare(`DELETE FROM items WHERE id IN (${of}) AND substr(id, 1, ${HIDDEN.length}) = '${HIDDEN}'`).bind(me), ...gone.also, db.prepare(`DELETE FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind <> 'twin' AND (kind NOT IN ('route', 'outing') OR item IS NULL)`).bind(me)]); await letGo(c.env, gone.keys);
}
/** A race's day that the switch made for it, taken out again as long as it's just as it was made: the older one says it itself when it's a week away, and there'd be two. One they've changed, or that something of theirs points at, is their own and stays. */
async function racesOff(g: Go): Promise<void> { const { db, me } = g, now = +g.c.now; await steadily(async () => { const { results } = await db.prepare(`SELECT i.* FROM items i JOIN fit_races r ON r.item = i.id WHERE r.account = ?1 AND r.revision = 1 AND i.owner = ?1 AND i.space = ?1 AND i.deleted IS NULL AND i.source = 'inflite' AND i.id LIKE 'itm_rd1-%' AND i.title = r.name AND (i.all_day = r.day OR i.all_day IS NULL AND json_extract(r.data, '$.starts') IS NOT NULL AND abs(i.starts - unixepoch(json_extract(r.data, '$.starts')) * 1000) < 1000)
    AND i.links = '[]' AND json_extract(i.data, '$.effort') = 'Race' AND (SELECT count(*) FROM json_each(i.data)) = 3 AND NOT EXISTS (SELECT 1 FROM items x, json_each(x.links) l WHERE x.owner = ?1 AND x.deleted IS NULL AND l.value = i.id)`).bind(me).all<Row>(), writes = results.map((r): Write => ({ was: r, now: { ...r, ...emptied('activity'), starts: null, ends: null, all_day: null, all_day_until: null, because: null, version: r.version + 1, updated: now, deleted: now, gone: now } })); await commit(db, writes, unmade(db, writes)); touch(g, writes); }, busy); }

export async function goBack(g: Go): Promise<Answer> {
  const { c, db, me, kept } = g, home = await db.prepare('SELECT back FROM homes WHERE account = ?1 AND part = ?2').bind(me, FITNESS).first<{ back: number | null }>(), to = async (step: string) => { kept.step = step; await mark(db, me, { kept }).run(); }, over = async (more: D1PreparedStatement[]) => together(db, [...more, mark(db, me, { state: 'back', counted: null, revision: null, error: null, tries: 0, switched: null, kept: { id: kept.id, page: undefined } })]);
  if (g.x.state !== 'on') {
    // (stopped part of the way through the switch: what it had done is undone first, and the rest is as if it had never begun. But where Fitness lives here all along, as it began here, what had come by then is theirs)
    const begun = !!kept.step && home?.back !== null; if (begun) { while (!await restore(g)); if (home) { await since(g); await names(g); } } await forget(g, !!home, begun); await over([db.prepare(`UPDATE carried SET state = 'copied', here = NULL WHERE account = ?1 AND area = '${AREA}' AND state IN ('copied', 'here') AND kind = 'activity'`).bind(me)]); c.touch(me); return { state: 'back', parts: [], stuck: 0, left: [], next: null };
  }
  if (!kept.step) {
    // everything's asked of it first: if it doesn't answer, nothing has changed
    const m = await meThere(c, kept.at! - MIN), ids = new Set(m.ids), had = await rowsOf(db, me, ['activity']), by = new Map(had.map((r) => [r.ref, r])), rows = m.acts.flatMap((a) => { const r = by.get(a.id); return r ? [] : [blank(c, 'activity', a.id, a, { there: a.start, state: 'found', more: j({ src: nameOf(a.id) } satisfies ActMore) })]; });
    kept.at = m.at; kept.step = 'given'; await together(db, [...keep(db, me, [...rows, ...had.filter((r) => ids.has(r.ref) === !!moreOf<{ away?: 1 }>(r).away).map((r) => { const { away: _, ...more } = moreOf<ActMore & { away?: 1 }>(r); return { ...r, more: j(ids.has(r.ref) ? more : { ...more, away: 1 }) }; })]), mark(db, me, { kept })]);
  }
  if (kept.step === 'given') { while (!await restore(g, false)); await to('since'); } if (kept.step === 'since') { await since(g); await to('names'); } if (kept.step === 'names') { await names(g); await to('sessions'); } if (kept.step === 'sessions') { await sessions(g); await racesOff(g); await to('usual'); }
  // (ours goes quiet and theirs is what it was, before anything here stops: a day with no answer to that would be a day with two of them)
  if (kept.step === 'usual') { await usualBack(c); await to('home'); }
  if (kept.step === 'home') { kept.step = 'days'; await together(db, [db.prepare('UPDATE homes SET back = ?3 WHERE account = ?1 AND part = ?2 AND back IS NULL').bind(me, FITNESS, +c.now), mark(db, me, { kept })]); }
  while (!await restore(g));
  const left = await onlyHere(g), n = (await mineOf(g, "AND i.deleted IS NULL")).length;
  await over([sure(db, 'NOT EXISTS (SELECT 1 FROM came WHERE account = ?1 AND settled = 0 AND source IN (SELECT value FROM json_each(?2)))', me, j(CONNECTED)), db.prepare(`UPDATE carried SET state = 'copied', here = NULL WHERE account = ?1 AND area = '${AREA}' AND state = 'here' AND kind = 'activity'`).bind(me), db.prepare(`DELETE FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind IN ('settings', 'times', 'prescriptions', 'social', 'trial')`).bind(me),
    ...journalled(db, [line(c, me, `Fitness is in the older InFlite again: ${count(n, 'activity', 'activities')}`, 'you', c.actor.name)]), db.prepare('DELETE FROM guard')]); c.touch(me, 'fitness'); c.touch(me); /* (and which rules are theirs to set) */ c.touch(me, 'account'); return { state: 'back', parts: [], stuck: 0, left, next: null };
}
