// What chat is given, and what everything here shares.
import { CHAT_DAYS, type FoundJob, type RouteName } from '@inflite/contract';
import { faultOf, type Context, type Gen1Env, type Handlers } from '@inflite/server';

export interface Env extends Gen1Env {
  DB: D1Database;
  /** sealed files as `<chat>/<file>`, and groups' pictures, which aren't sealed, as `picture/<chat>/<hash>` */
  FILES: R2Bucket;
  /** live's queue: the clock's work is told by putting `{ do: 'found', items: [], touched, tell }` on it, as Mail's is */
  JOBS: { send(j: FoundJob): Promise<unknown> };
  /** how much each person may keep, in MB */
  ROOM_WORDS?: string; ROOM_FILES?: string;
}
export type C<N extends RouteName> = Context<N, Env>;
/** Some of chat's routes, each answered: what every file of handlers here exports. */
export type Views<N extends keyof Handlers<'chat', Env>> = Pick<Handlers<'chat', Env>, N>;
export const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, MB = 1024 * 1024;
/** How long anything said is kept, and when something was (`s`, a row of `said`): as it's said here, or as it arrived in the older Chat, whenever it was brought from there. In the letters of the index
 *  that finds them (migrations/0002_days.sql). */
export const KEEPS = CHAT_DAYS * DAY, sentOn = (s = 's') => `coalesce(${s}.was->>'landed', ${s}.was->>'sentAt', ${s}."at")`;
export const keyOf = { file: (chat: string, file: string) => `${chat}/${file}`, picture: (chat: string, hash: string) => `picture/${chat}/${hash}` };
const mb = (s: string | undefined) => { const n = Number(s); return (Number.isFinite(n) && n > 0 ? n : 1024) * MB; };
/** The most each person may keep, in bytes. */
export const mostOf = (env: Pick<Env, 'ROOM_WORDS' | 'ROOM_FILES'>) => ({ words: mb(env.ROOM_WORDS), files: mb(env.ROOM_FILES) });
/** What broke, for the log: never what was said, by whom or to whom. */
export const broke = (where: string, e: unknown) => console.error(JSON.stringify({ service: 'chat', where, ...faultOf(e) }));
