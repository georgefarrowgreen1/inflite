// How far a move has got: its one row in `crossings`, and how it's changed.
import type { AnswerOf } from '@inflite/contract';
import { iso } from '@inflite/server';
import { MIN, parsed, type Env } from '../env.ts';
import type { Older } from './read.ts';

export type State = 'copying' | 'copied' | 'switching' | 'on' | 'going back' | 'back';
/** A row of `crossings`. Times are as the clock has them; what each is for is with the table. */
export interface Crossed { account: string; area: string; state: State; counted: string | null; stamp: string | null; error: string | null; tries: number; started: number; looked: number; switched: number | null; direct: number | null; old: number | null; quiet: number | null; spare: number; asked: number | null; told: number }
export type Crossing = AnswerOf<'mail.crossing'>;
/** What's kept as JSON in `counted`. `full`: when all of it was last looked at, whatever its own mark said. `queued`: when Day was last asked to follow, and `asking`: which time of asking it to follow back that was. `left`: what didn't go back, in words. */
export interface Kept { counts: Crossing['counts']; full?: number; queued?: number; asking?: number; pending?: number; left?: string[] }
export const keptOf = (c: Pick<Crossed, 'counted'>): Kept => parsed<Kept>(c.counted, { counts: [] });
export const crossedOf = (db: D1Database, account: string) => db.prepare("SELECT * FROM crossings WHERE account = ?1 AND area = 'mail'").bind(account).first<Crossed>();
/** The first generation's Mail as it's kept. Null where there's none to read. */
export const olderOf = (env: Env): Older | null => env.OLD_DB && env.OLD_MAIL ? { db: env.OLD_DB, files: env.OLD_MAIL } : null;

type Set = Partial<Pick<Crossed, 'state' | 'stamp' | 'error' | 'looked' | 'switched' | 'direct' | 'old' | 'quiet' | 'spare' | 'asked' | 'told'>>;
/** Writes how far it's got, and answers it as it is now. `counted` is laid over what was there. `from`: only if it's still at one of these. */
export async function kept(env: Env, c: Crossed, set: Set & { counted?: Partial<Kept> }, from?: State[]): Promise<Crossed> {
  const { counted, ...rest } = set, cols = Object.entries(rest).filter(([, v]) => v !== undefined), v = [c.account, counted ? JSON.stringify(counted) : null, from ? JSON.stringify(from) : null, ...cols.map(([, x]) => x)];
  const r = await env.DB.prepare(`UPDATE crossings SET counted = CASE WHEN ?2 IS NULL THEN counted ELSE json_patch(coalesce(counted, '{"counts":[]}'), ?2) END${cols.map(([k], i) => `, ${k} = ?${i + 4}`).join('')} WHERE account = ?1 AND area = 'mail' AND (?3 IS NULL OR state IN (SELECT value FROM json_each(?3))) RETURNING *`).bind(...v).first<Crossed>();
  return r ?? (await crossedOf(env.DB, c.account)) ?? c;
}
/** How long one slice may hold it. One that was cut off is taken over after that. */
const HELD = 3 * MIN;
/** Takes it, so that a press and the clock never do the same slice at once. Null: someone else has it. */
export const taken = (env: Env, account: string, now: number) => env.DB.prepare("UPDATE crossings SET looked = ?2 WHERE account = ?1 AND area = 'mail' AND looked <= ?3 RETURNING *").bind(account, now + HELD, now).first<Crossed>();
/** Takes it, does something, and lets it go again whatever happens. */
export async function holding(env: Env, account: string, now: number, f: (c: Crossed) => Promise<unknown>): Promise<boolean> {
  const c = await taken(env, account, now); if (!c) return false; try { await f(c); } finally { await env.DB.prepare("UPDATE crossings SET looked = ?2 WHERE account = ?1 AND area = 'mail' AND looked = ?3").bind(account, now, now + HELD).run(); } return true;
}
/** Asks for Day to follow. `at` is the same however often it's asked, as what it does is told apart by that. */
export async function follow(env: Env, c: Crossed, way: 'on' | 'back', now: number): Promise<void> { const at = way === 'back' && keptOf(c).asking || c.switched || c.started; await env.FOUND.send({ do: 'cross', account: c.account, way, at: iso(at) }); await kept(env, c, { counted: { queued: now } }); }
