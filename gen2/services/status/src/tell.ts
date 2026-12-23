// What's still to be said, and to whom: the owner's own browsers, the owner's email, then everyone else who asked. It's written in the
// same batch as what it's about, so nothing can go wrong with nobody told; then it's sent, and tried again until it's gone.
import type { StatusPart } from '@inflite/contract';
import { MIN, type Env } from './env.ts';

/** In the order they're told. */
export const WAYS = ['own', 'email', 'subs'] as const; export type Way = typeof WAYS[number];
/** How long after each try that failed. It's given up on after a day. */
export const AFTER = [1, 2, 5, 15, 60].map((m) => m * MIN);
/** at: where it opens, `/i/<id>`. parts: what it's about; none is all of them. works: it's about planned work, which not everyone asked for. */
export interface Note { title: string; body: string; at: string; tag: string; parts: StatusPart[]; works?: true }
/** What a browser's sent, and its service worker shows. (The first generation's has the same four, so one can show the other's.) */
export interface Told { title: string; body: string; tag: string; url: string }
export const toShow = (env: Pick<Env, 'OWN'>, n: Note): Told => ({ title: n.title, body: n.body, tag: n.tag, url: env.OWN + n.at });
/** For the batch that makes it so. `id` is what's being said (an incident and its stage, say), so that saying it again while it's still to go changes nothing. */
export const say = (db: D1Database, id: string, n: Note, now: number, ways: readonly Way[] = WAYS): D1PreparedStatement[] => ways.map((way) => db.prepare('INSERT INTO tell (id, way, note, next) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING').bind(id, way, JSON.stringify(n), now));
/** Sends what's due, the owner first, until there's nothing left or the time's up. What's left goes on from there next minute. */
export async function send(_env: Env, _now: number, _until: number): Promise<void> { /* 2.2's telling */ }
/** The owner's own test, sent there and then: how many of their browsers took it, and whether their email went. */
export async function test(_env: Env, _now: number): Promise<{ push: number; email: boolean }> { return { push: 0, email: false }; }
