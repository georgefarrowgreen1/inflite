// The browsers that asked to be told. Nobody says who they are: a browser is a hash of where its notifications go, and the rest of it
// is locked. Anyone may ask, so whether one's taken is decided here and nowhere else.
import type { StatusBrowser, StatusPart } from '@inflite/contract';
import { hashText, keep, notYet, reveal } from '@inflite/server';
import { vapid, type Sub } from '@inflite/server/webpush.ts';
import type { Env } from './env.ts';
import type { Note } from './tell.ts';

export type Browser = ReturnType<typeof StatusBrowser['parse']>;
/** The key a browser needs before it can ask. */
export const keyOf = async (env: Env) => (await vapid(env, 'status')).pub;
/** As `subs` keeps one, and back. (Locked to its own hash, so that a row copied over another won't open) */
export async function lockSub(env: Env, { endpoint, keys }: Browser): Promise<{ hash: string; sub: string }> { const hash = await hashText(endpoint); return { hash, sub: await keep(env.KEEP_KEY, 'sub', hash, JSON.stringify({ endpoint, ...keys } satisfies Sub)) }; }
export const openSub = async (env: Env, row: { hash: string; sub: string }) => JSON.parse(await reveal(env.KEEP_KEY, 'sub', row.hash, row.sub)) as Sub;

/** Who a note is for, but for the owner's own, which are told of everything. ?1: its parts, as JSON. ?2: 1 if it's planned work. Who's counted before something's said, and who's then sent it, are both this. */
export const FOR = "own = 0 AND (?2 = 0 OR works = 1) AND (parts = '[]' OR ?1 = '[]' OR EXISTS (SELECT 1 FROM json_each(subs.parts) a JOIN json_each(?1) b ON b.value = a.value))";
export const forNote = (n: Pick<Note, 'parts' | 'works'>) => [JSON.stringify(n.parts), Number(!!n.works)] as const;
/** How many browsers would be told: said to the owner before they say it. */
export const howMany = async (db: D1Database, n: Pick<Note, 'parts' | 'works'>) => (await db.prepare(`SELECT count(*) AS n FROM subs WHERE own = 1 OR (${FOR})`).bind(...forNote(n)).first<number>('n')) ?? 0;

/** Takes one that asked, once it's been sent a first note and hasn't turned it away. `from`: the address it asked from, which is only ever kept as a hash of the day's. Refuses with what to say. */
export async function take(_env: Env, _b: Browser, _wants: { parts: StatusPart[]; works: boolean }, _from: string, _now: number): Promise<void> { await notYet(); }
/** Lets one go, the owner's or anyone's. Whoever knows where its notifications go may ask, and hears nothing of whether it was there. */
export async function stop(env: Env, endpoint: string): Promise<void> { await env.DB.prepare('DELETE FROM subs WHERE hash = ?1').bind(await hashText(endpoint)).run(); }
/** This browser's the owner's, taken as `take` does. Only for whoever's signed in as the owner. */
export async function first(_env: Env, _b: Browser, _now: number): Promise<void> { await notYet(); }
/** It isn't the owner's any more. It goes on being told as anyone's is. */
export async function unfirst(env: Env, endpoint: string): Promise<void> { await env.DB.prepare('UPDATE subs SET own = 0 WHERE hash = ?1').bind(await hashText(endpoint)).run(); }
