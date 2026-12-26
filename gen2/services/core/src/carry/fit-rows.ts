// What's written down of someone's Fitness as it comes across: one row in `crossings` for how far it's got, and one in `carried`
// for each thing there. Nothing here decides anything.
import { chunks } from '@inflite/server';
import type { Fit } from '../fitness/work.ts';
import type { Row } from '../store.ts';
import type { C, OldReview } from './fit-there.ts';
import type { Carried } from './run.ts';

export const AREA = 'fitness', MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
export interface Crossing { account: string; area: string; state: 'copying' | 'checked' | 'on' | 'back'; counted: string | null; kept: string; revision: number | null; error: string | null; tries: number; started: number; looked: number; switched: number | null }
/** What's to do once it's here, each until it's done. */
export interface Todo { /** rides written in by hand have their figures found */ follow?: true; /** the first plan here */ plan?: true; /** the usual ride changes over */ usual?: true }
export interface Kept {
  /** whose it is there */ id: string; /** Fitness lived here before this began, as it does for someone who had none there: what they've chosen here stands */ began?: true; /** when it last answered, by its own clock */ at?: number; /** the last one of the list that's been read; null once it's all been */ page: { start: number; id: string } | null | undefined;
  /** how far the switch has got (./fit-switch.ts), or going back (./fit-back.ts) */ step?: string; /** the plan's days have been put in the diary */ planned?: true; todo?: Todo;
  /** the plan there has changed since it came */ plan?: { ver: number; at: number; is: string }; /** outings that were called off there since */ off?: string[]; /** when its list was last begun again, for one it has that was on no page of it */ whole?: number;
}
export interface Counted { parts: { id: string; name: string; there: number; here: number }[]; /** by sport and year: how many, and how many of them agree */ by: Record<string, [there: number, here: number]>; bytes: [there: number, here: number]; at: number }
/** What a row of `carried` keeps beside what was there, for an activity and for a twin. */
export interface ActMore { /** what it's known as here: its service's own number for it */ src?: [source: string, ref: string]; review?: OldReview | null; /** its file couldn't be read there either: more than can be, or damaged */ unread?: 'big' | 'cant'; /** figures that came out differently here */ off?: string[]; /** they'd removed it here */ removed?: true; /** when it was first missing from the list there */ missing?: number; /** gone from the list there, and kept here all the same */ kept?: true }
export interface TwinMore { links: string[]; sources: [string, string][]; fit: Pick<Fit, 'effort' | 'gear' | 'wrote' | 'device' | 'was'>; /** made by the switch, and not by anybody joining two */ came: true }
export const moreOf = <T = ActMore>(r: Pick<Carried, 'more'>) => JSON.parse(r.more) as T, rawOf = <T>(r: Pick<Carried, 'raw'>) => JSON.parse(r.raw) as T;

/** Known by these for as long as it's hidden: made for an activity that had no item here, which nobody sees until the switch. */
export const HIDDEN = 'itm_fit1-', hidden = (r: Pick<Row, 'id' | 'deleted' | 'gone'>) => r.deleted !== null && r.gone !== null;
const COLS = ['ref', 'part', 'item', 'kind', 'there', 'key', 'size', 'sha', 'raw', 'more', 'state', 'here', 'out', 'error', 'tries', 'at'] as const;
export const blank = (c: Pick<C, 'actor' | 'now'>, kind: string, ref: string, raw: unknown, o: Partial<Carried> = {}): Carried => ({ account: c.actor.account, area: AREA, ref, part: '', item: null, kind, there: 0, key: null, size: 0, sha: null, raw: typeof raw === 'string' ? raw : JSON.stringify(raw), more: '{}', state: 'copied', here: null, out: null, error: null, tries: 0, at: +c.now, ...o });
/** Rows as they're to be. (Not for someone who has gone meanwhile: with no crossing there's nobody to keep them for) */
export function keep(db: D1Database, me: string, rows: Carried[]): D1PreparedStatement[] {
  const lots: string[] = []; let lot: string[] = [], size = 0; for (const r of rows) { const j = JSON.stringify(Object.fromEntries(COLS.map((k) => [k, r[k]]))), n = new TextEncoder().encode(j).length; if (lot.length && size + n > 900_000) { lots.push(`[${lot.join()}]`); lot = []; size = 0; } lot.push(j); size += n; } if (lot.length) lots.push(`[${lot.join()}]`);
  return lots.map((l) => db.prepare(`INSERT INTO carried (account, area, ${COLS.join(', ')}) SELECT ?1, '${AREA}', ${COLS.map((k) => `json_extract(w.value, '$.${k}')`).join(', ')} FROM json_each(?2) w WHERE EXISTS (SELECT 1 FROM crossings WHERE account = ?1 AND area = '${AREA}') ON CONFLICT (account, area, ref, part) DO UPDATE SET ${COLS.slice(2).map((k) => `${k} = excluded.${k}`).join(', ')}`).bind(me, l));
}
export const drop = (db: D1Database, rows: Pick<Carried, 'account' | 'ref' | 'part'>[]) => [...chunks(rows, 2000)].map((l) => db.prepare(`DELETE FROM carried WHERE account = ?1 AND area = '${AREA}' AND (ref, part) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?2))`).bind(l[0]!.account, JSON.stringify(l.map((r) => [r.ref, r.part]))));
/** Those of these kinds, in the order they were done there. */
export const rowsOf = async (db: D1Database, me: string, kinds: string[], where = '', ...v: unknown[]) => (await db.prepare(`SELECT * FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind IN (SELECT value FROM json_each(?2)) ${where}`).bind(me, JSON.stringify(kinds), ...v).all<Carried>()).results;
export const crossing = (db: D1Database, me: string) => db.prepare(`SELECT * FROM crossings WHERE account = ?1 AND area = '${AREA}'`).bind(me).first<Crossing>();
/** What's changed of the crossing, for a batch or by itself. (`busy` is the lock's, and stays as it is) */
export function mark(db: D1Database, me: string, o: Partial<Omit<Crossing, 'account' | 'area' | 'kept'>> & { kept?: Kept }): D1PreparedStatement {
  const { kept, ...rest } = o, keys = Object.keys(rest), set = [...keys.map((k, i) => `${k} = ?${i + 2}`), ...kept ? [`kept = json_patch(?${keys.length + 2}, json_object('busy', json_extract(kept, '$.busy')))`] : []];
  return db.prepare(`UPDATE crossings SET ${set.join(', ')} WHERE account = ?1 AND area = '${AREA}'`).bind(me, ...Object.values(rest), ...kept ? [JSON.stringify(kept)] : []);
}
/** One call at a time does any of this, however many ask: a phone and a timer may both. False: another one is. It lets go by itself if the call that had it is cut off. What it gives is for `freed`. */
export async function held(db: D1Database, me: string, now = Date.now()): Promise<number> { return (await db.prepare(`UPDATE crossings SET kept = json_set(kept, '$.busy', ?2) WHERE account = ?1 AND area = '${AREA}' AND coalesce(json_extract(kept, '$.busy'), 0) < ?3`).bind(me, now + 3 * MIN, now).run()).meta.changes ? now + 3 * MIN : 0; }
/** (only its own: one that went on for longer than that may have been followed by another) */
export const freed = (db: D1Database, me: string, lock: number) => db.prepare(`UPDATE crossings SET kept = json_remove(kept, '$.busy') WHERE account = ?1 AND area = '${AREA}' AND json_extract(kept, '$.busy') = ?2`).bind(me, lock).run();
/** For the end of a batch that has to have been true. */
export const sure = (db: D1Database, sql: string, ...v: unknown[]) => db.prepare(`INSERT INTO guard (ok) SELECT ${sql}`).bind(...v);
