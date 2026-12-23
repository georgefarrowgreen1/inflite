// What's kept: each part as last seen, what's gone wrong and what's planned. The clock writes it, the owner does too, and the page
// reads it, so how a row becomes any of these is here once.
import { StatusPart, type PartState, type StatusSaying } from '@inflite/contract';
import { together } from '@inflite/server';
import type { Env } from './env.ts';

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
/** Saves a look at everything, or at what was wrong (`counted` false: it's in no day's figures), with whatever it opens, closes and says. False: another run was there first, and this one's dropped. */
export async function save(_env: Env, _was: readonly Seen[], _looks: readonly Look[], _now: number, _counted: boolean): Promise<boolean> { return false; /* 2.2's looking */ }
