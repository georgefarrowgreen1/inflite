// What's kept: each part as last seen, what's gone wrong and what's planned. The clock writes it, the owner does too, and the page
// reads it, so how a row becomes any of these is here once.
import { StatusPart, type PartState, type StatusSaying } from '@inflite/contract';
import { newId, together } from '@inflite/server';
import { dayFrom, dayOf } from './days.ts';
import { DAY, type Env } from './env.ts';
import { closing, inOrder, joining, meansOf, opening, overOf, reckon, titleOf } from './incidents.ts';
import { say } from './tell.ts';

/** As `state` is kept: 0, 1, 2 and 3. */
export const STATES = ['fine', 'slow', 'down', 'unknown'] as const satisfies readonly PartState[];
/** One look at one part. why: a word or two for the owner's log, and never on the page. */
export interface Look { part: StatusPart; state: PartState; ms: number | null; why: string | null }
/** bad, good: how many in a row. */
export interface Seen extends Look { at: number; bad: number; good: number }
/** kind: 'spotted' is the clock's own first word, and the rest are what the owner may say too. own: the owner wrote it. */
export interface Update { at: number; kind: 'spotted' | typeof StatusSaying.options[number]; words: string; own: boolean }
/** parts: none if the owner didn't say which. Everyone's told of it then, and it marks no part's days. real: false once the owner says it wasn't one, and then it's in neither the ninety days nor "Before". updates: newest first. */
export interface Incident { id: string; kind: 'auto' | 'hand'; title: string; parts: StatusPart[]; started: number; ended: number | null; real: boolean; updates: Update[] }
/** parts: none is all of them. */
export interface Work { id: string; title: string; words: string | null; parts: StatusPart[]; starts: number; ends: number }

/* ---- reading ---- */
/** (one that's no longer looked at is left out, so that nothing waits for it to be well) */
export const partsIn = (kept: string): StatusPart[] => (JSON.parse(kept) as unknown[]).flatMap((x) => StatusPart.safeParse(x).data ?? []);
export async function seen(db: D1Database): Promise<Seen[]> {
  const { results } = await db.prepare('SELECT part, state, ms, why, at, bad, good FROM parts').all<Omit<Seen, 'state' | 'part'> & { part: string; state: number }>();
  return results.flatMap((r) => { const part = StatusPart.safeParse(r.part).data; return part ? [{ ...r, part, state: STATES[r.state] ?? 'unknown' }] : []; });
}
type IncidentRow = Omit<Incident, 'parts' | 'real' | 'updates'> & { parts: string; real: number };
async function reading(db: D1Database, where: string, v: string | number): Promise<Incident[]> {
  const [all, said] = await db.batch([
    db.prepare(`SELECT i.id, i.kind, i.title, i.parts, i.started, i.ended, i.real FROM incidents i WHERE ${where} ORDER BY i.started DESC, i.id`).bind(v),
    db.prepare(`SELECT u.incident, u.at, u.kind, u.words, u.own FROM updates u JOIN incidents i ON i.id = u.incident WHERE ${where} ORDER BY u.at DESC, u.id DESC`).bind(v),
  ]) as [D1Result<IncidentRow>, D1Result<Omit<Update, 'own'> & { incident: string; own: number }>];
  const by = new Map<string, Update[]>(all.results.map((r) => [r.id, []])); for (const { incident, own, ...u } of said.results) by.get(incident)?.push({ ...u, own: !!own });
  return all.results.map((r) => ({ ...r, parts: partsIn(r.parts), real: !!r.real, updates: by.get(r.id)! }));
}
/** Those still open, and those that weren't over by then: newest first. */
export const incidentsSince = (db: D1Database, since: number) => reading(db, '(i.ended IS NULL OR i.ended >= ?1)', since);
export const incidentOf = async (db: D1Database, id: string): Promise<Incident | null> => (await reading(db, 'i.id = ?1', id))[0] ?? null;
/** Planned, or going on now: soonest first. (Work on nothing that's still looked at is left out: with none named it would cover everything) */
export async function works(db: D1Database, now: number): Promise<Work[]> {
  const { results } = await db.prepare('SELECT id, title, words, parts, starts, ends FROM works WHERE cancelled IS NULL AND ends > ?1 ORDER BY starts, id').bind(now).all<Omit<Work, 'parts'> & { parts: string }>(); return results.flatMap((r) => { const parts = partsIn(r.parts); return parts.length || r.parts === '[]' ? [{ ...r, parts }] : []; });
}
/** Whether work that's going on now covers this part, whose bad looks then open nothing and count nothing. */
export const covered = (all: readonly Work[], part: StatusPart, now: number) => all.some((w) => w.starts <= now && now < w.ends && (!w.parts.length || w.parts.includes(part)));
/** One part's looks, oldest first: from then, until then. They're kept for two days. */
export async function looksAt(db: D1Database, part: StatusPart, from: number, to: number): Promise<{ at: number; state: PartState; ms: number | null }[]> {
  const { results } = await db.prepare('SELECT at, state, ms FROM checks WHERE part = ?1 AND at >= ?2 AND at < ?3 ORDER BY at').bind(part, from, to).all<{ at: number; state: number; ms: number | null }>(); return results.map((r) => ({ ...r, state: STATES[r.state] ?? 'unknown' }));
}
/** What went out, and when: a line on that day. */
export const versionsIn = async (db: D1Database, from: number, to: number) => (await db.prepare('SELECT version, at FROM versions WHERE at >= ?1 AND at < ?2 ORDER BY at').bind(from, to).all<{ version: string; at: number }>()).results;

/* ---- writing: one batch, that says what must still be so ---- */
type Statement = D1PreparedStatement; type Maybe = Statement | null | undefined | false;
/** In a batch: this must be so when the batch runs, or none of it happens. */
export const must = (db: D1Database, sql: string, ...v: unknown[]): Statement => db.prepare(`INSERT INTO guard (ok) SELECT EXISTS (${sql})`).bind(...v);
/** A batch with `must` in it. False: something it relied on had changed, and nothing was written. */
export async function sure(db: D1Database, all: Maybe[]): Promise<boolean> { try { await together(db, [...all, db.prepare('DELETE FROM guard')]); return true; } catch (e) { if (/\bstale\b/.test(String(e))) return false; throw e; } }
/** An incident begun, with the first thing said of it. Whoever writes one adds what's to be told to the same batch: see `say` in ./tell.ts. */
export const begin = (db: D1Database, x: Omit<Incident, 'ended' | 'real' | 'updates'>, first: Update): Statement[] => [db.prepare('INSERT INTO incidents (id, kind, title, parts, started) VALUES (?1, ?2, ?3, ?4, ?5)').bind(x.id, x.kind, x.title, JSON.stringify(x.parts), x.started), add(db, x.id, first)];
export const add = (db: D1Database, incident: string, u: Update): Statement => db.prepare('INSERT INTO updates (incident, at, kind, words, own) VALUES (?1, ?2, ?3, ?4, ?5)').bind(incident, u.at, u.kind, u.words, Number(u.own));
/** How long each is kept: every look for two days, and a day's figures and what happened (`KEPT`, in days) for longer than the page shows. */
const LOOKS = 2 * DAY, OVER = 30 * DAY;
export const KEPT = 120;
/** The bad looks in a row that led up to now, oldest first: not those before the last time it was all over, or during planned work. */
async function ledUp(db: D1Database, part: StatusPart, bad: number, now: number): Promise<{ at: number; counted: number }[]> {
  if (bad < 2) return []; const { results } = await db.prepare("SELECT at, counted FROM checks WHERE part = ?1 AND state = 2 AND at < ?2 AND at > coalesce((SELECT max(i.ended) FROM incidents i WHERE i.ended < ?2 AND EXISTS (SELECT 1 FROM json_each(i.parts) WHERE value = ?1)), 0) ORDER BY at DESC LIMIT ?3").bind(part, now, bad - 1).all<{ at: number; counted: number }>(); return results.reverse();
}
/** Saves a look at everything, or at what was wrong (`counted` false: it's in no day's figures), with whatever it opens, closes and says. False: another run was there first, and this one's dropped. */
export async function save({ DB: db }: Pick<Env, 'DB'>, was: readonly Seen[], looks: readonly Look[], now: number, counted: boolean, version?: string): Promise<boolean> {
  const last = Math.max(0, ...was.map((s) => s.at)); if (last >= now) return false;
  const [open, planned] = await Promise.all([incidentsSince(db, now), works(db, now)]), r = reckon(was, looks, open, planned, now), today = dayOf(now), statements: Maybe[] = [must(db, 'SELECT 1 WHERE (SELECT coalesce(max(at), 0) FROM parts WHERE part IN (SELECT value FROM json_each(?2))) = ?1', last, JSON.stringify(StatusPart.options))];
  // (the owner may have said something meanwhile: what's added to or ended has to be as it was)
  const still = (x: Incident) => must(db, 'SELECT 1 FROM incidents WHERE id = ?1 AND ended IS NULL AND real = ?2 AND (SELECT count(*) FROM updates WHERE incident = ?1) = ?3', x.id, Number(x.real), x.updates.length);
  const rows = JSON.stringify(r.looked.map(({ spared, ...s }) => ({ ...s, state: STATES.indexOf(s.state), counted: Number(counted && !spared && s.state !== 'unknown') })));
  statements.push(
    db.prepare("INSERT INTO parts (part, state, ms, why, at, bad, good) SELECT value ->> 'part', value ->> 'state', value ->> 'ms', value ->> 'why', ?2, value ->> 'bad', value ->> 'good' FROM json_each(?1) WHERE true ON CONFLICT (part) DO UPDATE SET state = excluded.state, ms = excluded.ms, why = excluded.why, at = excluded.at, bad = excluded.bad, good = excluded.good").bind(rows, now),
    db.prepare("INSERT INTO checks (part, at, state, ms, counted) SELECT value ->> 'part', ?2, value ->> 'state', value ->> 'ms', value ->> 'counted' FROM json_each(?1)").bind(rows, now),
    db.prepare("INSERT INTO days (part, day, n, slow, down) SELECT value ->> 'part', ?2, 1, value ->> 'state' = 1, value ->> 'state' = 2 FROM json_each(?1) WHERE value ->> 'counted' = 1 ON CONFLICT (part, day) DO UPDATE SET n = n + 1, slow = slow + excluded.slow, down = down + excluded.down").bind(rows, today),
  );
  // (what each has added to the days is kept beside it, so that it can be taken out again, and put back)
  const adds: { incident: string; part: StatusPart; day: string }[] = [], bad = new Set(counted ? r.looked.flatMap((s) => s.state === 'down' && !s.spared ? [s.part] : []) : []);
  for (const x of open) if (x.kind === 'auto') for (const part of x.parts) if (bad.has(part)) adds.push({ incident: x.id, part, day: today });
  if (r.wrong.length) {
    const before = await Promise.all(r.wrong.map((p) => ledUp(db, p, r.seen.find((s) => s.part === p)!.bad, now))), first = Math.min(now, ...before.flatMap((b) => b.map((c) => c.at))), wrong = inOrder(r.wrong), parts = inOrder([...r.to?.parts ?? [], ...wrong]);
    const x = { id: r.to?.id ?? newId('inc'), kind: 'auto' as const, title: titleOf(parts), parts, started: r.to?.started ?? first }, words = r.to ? `${titleOf(wrong)} either. ${meansOf(wrong)}` : meansOf(parts), u: Update = { at: now, kind: r.to ? 'update' : 'spotted', words, own: false };
    statements.push(...r.to ? [still(r.to), db.prepare('UPDATE incidents SET title = ?2, parts = ?3 WHERE id = ?1').bind(x.id, x.title, JSON.stringify(parts)), add(db, x.id, u), ...say(db, `${x.id}:${now}`, joining(x, wrong, words), now, ['own', 'subs'])] : [...begin(db, x, u), ...say(db, `${x.id}:${now}`, opening(x, words), now)]);
    r.wrong.forEach((part, i) => { for (const c of before[i]!) if (c.counted) adds.push({ incident: x.id, part, day: dayOf(c.at) }); if (bad.has(part)) adds.push({ incident: x.id, part, day: today }); });
  }
  // (one the owner has said wasn't real was over for everyone then. Of one that was, what they said of it and hasn't got there yet would only come after its end)
  for (const x of r.over) statements.push(still(x), db.prepare('UPDATE incidents SET ended = ?2 WHERE id = ?1').bind(x.id, now), add(db, x.id, { at: now, kind: 'over', words: overOf(x.parts, now - x.started), own: false }), ...(x.real ? [db.prepare("DELETE FROM tell WHERE way IN ('own', 'subs') AND substr(id, 1, ?2) = ?1 AND note ->> 'begun' IS NULL").bind(x.id, x.id.length), ...say(db, `${x.id}:${now}`, closing(x, now), now)] : []));
  statements.push(adds.length > 0 && db.prepare("INSERT INTO counted (incident, part, day, down) SELECT value ->> 'incident', value ->> 'part', value ->> 'day', count(*) FROM json_each(?1) GROUP BY 1, 2, 3 ON CONFLICT (incident, part, day) DO UPDATE SET down = down + excluded.down").bind(JSON.stringify(adds)),
    // (the first it ever hears of was out already, nobody knows since when: it's no day's)
    version !== undefined && db.prepare('INSERT INTO versions (version, at) SELECT ?1, CASE WHEN EXISTS (SELECT 1 FROM versions) THEN ?2 ELSE 0 END WHERE true ON CONFLICT DO NOTHING').bind(version, now),
    ...(counted ? tidy(db, now) : []));
  return sure(db, statements);
}
const tidy = (db: D1Database, now: number): Statement[] => [
  db.prepare('DELETE FROM checks WHERE at < ?1').bind(now - LOOKS), db.prepare('DELETE FROM days WHERE day < ?1').bind(dayFrom(dayOf(now), -KEPT)), db.prepare('DELETE FROM incidents WHERE ended < ?1').bind(now - KEPT * DAY),
  db.prepare('DELETE FROM works WHERE ends < ?1').bind(now - OVER), db.prepare('DELETE FROM versions WHERE at > 0 AND at < ?1 AND at < (SELECT max(at) FROM versions)').bind(now - KEPT * DAY),
  // (who asked to be told, as ./subs.ts counts them: gone with the day, whether or not anyone asks on the next)
  db.prepare('DELETE FROM turns WHERE hour < ?1').bind(Math.floor(now / DAY) * 24), db.prepare("DELETE FROM meta WHERE k = 'salt' AND v ->> 'day' < ?1").bind(Math.floor(now / DAY)),
];
