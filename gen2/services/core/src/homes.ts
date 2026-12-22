// Where each part of someone's life lives while two generations run: people, their calendar, notes and reminders. A part
// is named by the connector it came through ('gen1-notes'). It lives here while its row in `homes` has no `back`, and
// `came` remembers what each item was known as there. Nothing has moved until `source.move` says it has.
import { notYet, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import type { Row, Write } from './store.ts';

/** The parts of this person's that live here now. */
export async function partsHere(db: D1Database, account: string): Promise<Set<string>> { return new Set((await db.prepare('SELECT part FROM homes WHERE account = ?1 AND back IS NULL').bind(account).all<{ part: string }>()).results.map((r) => r.part)); }
/** For the guard in `commit`: true of a write (`w`) that would put something new at a source it has just moved from. `account` and `part` say where in it each is. */
export const crossed = (account: string, part: string) => `EXISTS (SELECT 1 FROM homes h WHERE h.account = json_extract(w.value, '${account}') AND h.part = json_extract(w.value, '${part}') AND h.back IS NULL)`;
/** Writes that moving made, and nobody did: `came` follows them, so that an item nobody has touched still counts as that. For `commit`'s `also`. */
export const unmade = (db: D1Database, writes: Pick<Write, 'was' | 'now'>[]): D1PreparedStatement[] => writes.flatMap(({ was, now }) => was ? [db.prepare('UPDATE came SET version = ?3 WHERE item = ?1 AND version = ?2').bind(now.id, was.version, now.version)] : []);
/** A note being sealed that came from somewhere which may still have it to read: what takes that copy away, and what to do in the same batch. */
export async function sealedAway(_c: Ctx, _was: Row): Promise<{ writes: Write[]; also: D1PreparedStatement[] }> { return { writes: [], also: [] }; }

export const homeViews: Pick<Handlers<'core', Env>, 'source.move' | 'source.back' | 'source.homes' | 'source.mark' | 'source.missing' | 'source.carry'> = { 'source.move': notYet, 'source.back': notYet, 'source.homes': notYet, 'source.mark': notYet, 'source.missing': notYet, 'source.carry': notYet };
