// What's still to be said, and to whom: the owner's own browsers, the owner's email, then everyone else who asked. It's written in the
// same batch as what it's about, so nothing can go wrong with nobody told; then it's sent, and tried again until it's gone.
import type { StatusPart } from '@inflite/contract';
import { together } from '@inflite/server';
import type { Sent } from '@inflite/server/webpush.ts';
import { broke, DAY, MIN, type Env } from './env.ts';
import { againOf, inOrder } from './incidents.ts';
import { post } from './mail.ts';
import { turns, world, type World } from './out.ts';
import { packed, pushTo } from './push.ts';
import { incidentsSince, type Incident } from './save.ts';
import { FOR, forNote, keyOf, openSub } from './subs.ts';

/** In the order they're told. */
export const WAYS = ['own', 'email', 'subs'] as const; export type Way = typeof WAYS[number];
/** How long after each try that failed. It's given up on after a day. */
export const AFTER = [1, 2, 5, 15, 60].map((m) => m * MIN);
/** at: where it opens, `/i/<id>`. tag: the incident's id, or the planned work's. parts: what it's about; none is all of them. works: it's about planned work, which not everyone asked for.
 *  The rest are the clock's own. begun, over: it's only that something's gone wrong, or is right again, so several can be said as one. but: those who chose one of these have heard already. of: the incidents it speaks for, when that's more than its own. */
export interface Note { title: string; body: string; at: string; tag: string; parts: StatusPart[]; works?: true; begun?: true; over?: true; but?: StatusPart[]; of?: string[] }
/** What a browser's sent, and its service worker shows. (The first generation's has the same four, so one can show the other's.) */
export interface Told { title: string; body: string; tag: string; url: string }
export const toShow = (env: Pick<Env, 'OWN'>, n: Note): Told => ({ title: n.title, body: n.body, tag: n.tag, url: env.OWN + n.at });
/** For the batch that makes it so. `id` is what's being said (an incident and its stage, say), so that saying it again while it's still to go changes nothing. */
export const say = (db: D1Database, id: string, n: Note, now: number, ways: readonly Way[] = WAYS): D1PreparedStatement[] => ways.map((way) => db.prepare('INSERT INTO tell (id, way, note, next) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING').bind(id, way, JSON.stringify(n), now));

/* ---- one notification for what happens together ---- */
/** Incidents that begin within this long of each other are one notification: what's said of the second takes the place of the first. */
const ONE = 10 * MIN;
/** How far it's got, in `after`. from: the last browser sent it, in the order they're gone through. again: those that didn't answer. only: it's those of the last time, and nobody else. */
interface Left { from?: [untried: number, made: number, hash: string]; again?: string[]; only?: string[] }
/** tries: before this one. */
interface Row { id: string; note: Note; tries: number; left: Left | null }
/** What's new, or still going round those that have taken one before, goes first; then those that didn't answer; then those that never have. So nothing said waits for a crowd that's no longer there. */
const rank = ({ left }: Row) => left?.from ? left.from[0] * 2 : Number(!!left?.only);
const first = (x: Incident) => x.updates.at(-1)?.at ?? x.started, titles = (all: readonly Pick<Incident, 'title'>[]) => `${all.slice(0, 3).map((x) => x.title).join('. ')}.${all.length > 3 ? ` And ${all.length - 3} more.` : ''}`, union = (all: readonly Note[]) => all.some((n) => !n.parts.length) ? [] : inOrder(all.flatMap((n) => n.parts));
/** What's to go now, as it's now to be said. What went wrong and was over before it could be told isn't told; the rest of what the clock has to say is put together, unless it's half said. Anything the owner wrote goes as it is. `drop`: rows there's nothing left to say of. */
export function fold(rows: readonly Row[], incidents: readonly Incident[]): { go: Row[]; drop: string[] } {
  const all = new Map(incidents.map((x) => [x.id, x])), on = incidents.filter((x) => x.real && x.ended === null).sort((a, b) => first(a) - first(b)), drop: string[] = [], out = new Map<string, Row>(rows.map((r) => [r.id, r]));
  const of = (r: Row) => r.note.of ?? [r.note.tag], leave = (r: Row) => { drop.push(r.id); out.delete(r.id); }, one = (them: Row[], note: Note) => { for (const r of them.slice(1)) leave(r); out.set(them[0]!.id, { ...them[0]!, note, tries: Math.min(...them.map((r) => r.tries)) }); };
  for (const r of rows) if (r.note.begun && of(r).some((id) => all.has(id)) && !of(r).some((id) => on.some((x) => x.id === id))) leave(r);
  const begun = [...out.values()].filter((r) => r.note.begun && !r.left && of(r).some((id) => all.has(id))), since = (r: Row) => { const x = all.get(r.note.tag); return x ? first(x) : 0; }, over = [...out.values()].filter((r) => r.note.over && !r.left).sort((a, b) => since(a) - since(b));
  if (begun.length) {
    const mine = on.filter((x) => begun.some((r) => of(r).includes(x.id))), newest = first(mine.at(-1)!), these = on.filter((x) => mine.includes(x) || x.parts.length > 0 && Math.abs(newest - first(x)) < ONE), notes = begun.map((r) => r.note), last = mine.at(-1)!;
    // (one the owner wrote about the same part isn't another)
    if (these.length > 1 && new Set(these.flatMap((x) => x.parts)).size > 1) one(begun, { title: 'Several parts of InFlite aren’t working', body: titles(these), at: '/', tag: last.id, parts: union(notes), begun: true, of: mine.map((x) => x.id) });
    // (it began, and more joined it before anyone heard)
    else if (begun.length > 1) { const parts = union(notes), heard = notes.every((n) => n.but) ? last.parts.filter((p) => !parts.includes(p)) : []; one(begun, { title: last.title, body: last.updates[0]!.words, at: `/i/${last.id}`, tag: last.id, parts, begun: true, ...(heard.length && { but: heard }) }); }
  }
  if (over.length > 1) { const notes = over.map((r) => r.note), parts = inOrder(notes.flatMap((n) => n.parts)); one(over, { title: againOf(parts), body: titles(notes), at: '/', tag: notes.at(-1)!.tag, parts: union(notes), over: true, of: over.flatMap(of) }); }
  return { drop, go: [...out.values()] };
}
/** And as it goes out: under the name of the first of those that began together, and with what isn't over yet said after what is. (Asked each time it's sent, which may be long after) */
export function dress(n: Note, incidents: readonly Incident[]): Note {
  const x = incidents.find((y) => y.id === n.tag), on = incidents.filter((y) => y.real && y.ended === null), near = x ? incidents.filter((y) => y.real && first(y) <= first(x) && first(x) - first(y) < ONE).sort((a, b) => first(a) - first(b) || (a.id < b.id ? -1 : 1))[0] : undefined;
  return { ...n, tag: near?.id ?? n.tag, ...(n.over && on.length ? { body: `${n.body} Still going on: ${titles(on)}` } : n.over && n.of ? { title: 'Everything’s working again' } : {}) };
}

/* ---- sending ---- */
/** How many go in a turn, and the most in one minute; how many of those that didn't answer are asked again; and how many times running a browser may turn us away. */
const PAGE = 40, MOST = 800, AGAIN = 400, FAILS = 5;
const TRIES = AFTER.length + Math.ceil((DAY - AFTER.reduce((a, b) => a + b)) / AFTER.at(-1)!);
/** Those that have ever worked first, and the newest that never has last: so a crowd that never answers holds up only itself. `but` and `only` as in a note and `Left`. */
const NEXT = `SELECT hash, sub, made, worked IS NULL AS untried FROM subs WHERE (?3 = 1 AND own = 1 OR ?3 = 0 AND ${FOR} AND NOT (?4 <> '[]' AND (parts = '[]' OR EXISTS (SELECT 1 FROM json_each(subs.parts) a JOIN json_each(?4) b ON b.value = a.value))))
  AND (?5 IS NULL OR hash IN (SELECT value FROM json_each(?5))) AND (?6 IS NULL OR (worked IS NULL, made, hash) > (?6, ?7, ?8)) ORDER BY worked IS NULL, made, hash LIMIT ${PAGE}`;
interface Went { sent: number; left: Left; /** everyone's been tried */ whole: boolean; /** the soonest one that didn't answer may be asked again */ wait: number }
/** Goes round the browsers it's for, from where it was. After each turn what came of it is kept, with `hold`, which says how far it's got. */
async function round(env: Env, n: Note, was: Left, own: boolean, now: number, time: { until: number; most: number }, w: World, hold?: (left: Left) => D1PreparedStatement): Promise<Went> {
  const db = env.DB, text = packed(toShow(env, n)), turn = turns(), again = [...was.again ?? []], left = (): Left => ({ ...(from && { from }), ...(again.length && { again: again.slice(0, AGAIN) }), ...(was.only && { only: was.only }) }); let { from } = was, sent = 0, wait = Infinity;
  // (without the key that says it's us there's nobody who can be told, and it's tried again whole)
  await keyOf(env); const list = (all: string[]) => JSON.stringify(all), them = 'hash IN (SELECT value FROM json_each(?1))';
  for (;;) {
    const late = () => !own && w.now() >= time.until; if (late() || time.most <= 0) return { sent, left: left(), whole: false, wait };
    const { results: page } = await db.prepare(NEXT).bind(...forNote(n), Number(own), JSON.stringify(n.but ?? []), was.only ? list(was.only) : null, ...from ?? [null, null, null]).all<{ hash: string; sub: string; made: number; untried: number }>();
    const came = await Promise.all(page.map((r) => turn(async (): Promise<Sent | null> => { if (late()) return null; try { return await pushTo(env, await openSub(env, r), text, n.tag, now, w); } catch (e) { broke('push', e); return 'refused'; } }))), cut = came.indexOf(null), did = cut < 0 ? page : page.slice(0, cut), by = (s: Sent) => did.flatMap((r, i) => came[i] === s ? [r.hash] : []);
    if (did.length) {
      const last = did.at(-1)!, ok = by('sent'), gone = by('gone'), no = by('refused'); from = [last.untried, last.made, last.hash]; time.most -= did.length; sent += ok.length; did.forEach((r, i) => { const s = came[i]; if (s && typeof s === 'object') { again.push(r.hash); wait = Math.min(wait, s.again * 1000); } });
      const kept = [ok.length > 0 && db.prepare(`UPDATE subs SET worked = ?2, fails = 0 WHERE ${them}`).bind(list(ok), now), gone.length > 0 && db.prepare(`DELETE FROM subs WHERE ${them}`).bind(list(gone)),
        // (only once somebody's taken this one: if nobody will, it's more likely us than all of them)
        ...(no.length && sent ? [db.prepare(`UPDATE subs SET fails = fails + 1 WHERE ${them}`).bind(list(no)), db.prepare('DELETE FROM subs WHERE fails >= ?1').bind(FAILS)] : []), hold?.(left())].filter((x) => !!x); if (kept.length) await together(db, kept);
    }
    if (cut < 0 && page.length < PAGE) return { sent, left: again.length ? { only: again.slice(0, AGAIN) } : {}, whole: true, wait };
  }
}
/** Sends what's due, the owner first, until there's nothing left or the time's up. What's left goes on from there next minute. */
export async function send(env: Env, now: number, until: number, w: World = world): Promise<void> {
  const db = env.DB, { results: due } = await db.prepare('SELECT DISTINCT way FROM tell WHERE next <= ?1').bind(now).all<{ way: Way }>(); if (!due.length) return;
  const incidents = await incidentsSince(db, now - DAY), time = { until, most: MOST };
  for (const way of WAYS) try {
    if (!due.some((r) => r.way === way)) continue;
    // (read and held at once, for a minute, so that a run that overlaps with this one leaves them; if this one's cut off, the next goes on from where it got to)
    const [had] = await db.batch<{ id: string; note: string; tries: number; after: string | null }>([db.prepare('SELECT id, note, tries, after FROM tell WHERE way = ?1 AND next <= ?2 ORDER BY next, id').bind(way, now), db.prepare('UPDATE tell SET next = ?3, tries = tries + 1 WHERE way = ?1 AND next <= ?2').bind(way, now, now + MIN)]);
    const { go, drop } = fold(had!.results.map((r) => ({ id: r.id, tries: r.tries, note: JSON.parse(r.note) as Note, left: r.after ? JSON.parse(r.after) as Left : null })), incidents);
    const end = (id: string) => db.prepare('DELETE FROM tell WHERE id = ?1 AND way = ?2').bind(id, way), keep = (id: string, next: number, tries: number, left: Left) => db.prepare('UPDATE tell SET next = ?3, tries = ?4, after = ?5 WHERE id = ?1 AND way = ?2').bind(id, way, next, tries, Object.keys(left).length ? JSON.stringify(left) : null);
    if (drop.length) await together(db, [...drop.map(end), ...go.map((r) => db.prepare('UPDATE tell SET note = ?3 WHERE id = ?1 AND way = ?2').bind(r.id, way, JSON.stringify(r.note)))]);
    for (const r of go.sort((a, b) => rank(a) - rank(b))) {
      const failed = (left: Left, wait = 0) => r.tries + 1 >= TRIES ? end(r.id) : keep(r.id, now + Math.max(AFTER[Math.min(r.tries, AFTER.length - 1)]!, Number.isFinite(wait) ? wait : 0), r.tries + 1, left);
      if (way === 'email') { await (await post(env, dress(r.note, incidents)) ? end(r.id) : failed({})).run(); continue; }
      const { left, whole, wait } = await round(env, dress(r.note, incidents), r.left ?? {}, way === 'own', now, time, w, (left) => keep(r.id, now + MIN, r.tries, left));
      await (!whole ? keep(r.id, now, r.tries, left) : left.only ? failed(left, wait) : end(r.id)).run();
    }
  } catch (e) { broke(`tell:${way}`, e); }
}
/** The owner's own test, sent there and then: how many of their browsers took it, and whether their email went. */
export async function test(env: Env, now: number, w: World = world): Promise<{ push: number; email: boolean }> {
  const n: Note = { title: 'This is a test', body: 'If something stops working, this is how you’ll hear.', at: '/', tag: 'test', parts: [] }, [went, email] = await Promise.all([round(env, n, {}, true, now, { until: Infinity, most: MOST }, w).catch((e: unknown) => { broke('test', e); return { sent: 0 }; }), post(env, n)]); return { push: went.sent, email };
}
