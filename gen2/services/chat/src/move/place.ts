// How far bringing someone's chats across has got, kept so that a run that stops anywhere is gone on from by the next.
import type { AnswerOf } from '@inflite/contract';
import { parsed, type Home } from '../store.ts';

type Shown = AnswerOf<'chat.moving'>; export type State = Shown['state']; export type Counts = NonNullable<Shown['there']>; export type Why = Shown['apart'][number]['why'];
export type Apart = Partial<Record<Why, number>>; type Side = Pick<Counts, 'messages' | 'marks' | 'files' | 'unread'>;
/** One chat, as it was when it was last read whole. `mark`: what sync said of it then. `run`: in which run. `missing`: what should
 *  be here and isn't, which nothing explains. */
export interface Tally { mark: string; run: number; there: Side; here: Side; apart: Apart; missing: number }
/** `run`: which look at it all this is, and `open` while it isn't finished, which may take several calls. `whole`: every chat's to be read in that one or
 *  since, whether it's changed or not. `full`: when they last all had been. `chose`: what they'd chosen there has been taken. The rest is who there was at the last look, to tell who's gone from who was never there. */
export interface Place { run: number; open: boolean; whole: number; full: number; chose: boolean; friends: string[]; asks: string[]; blocked: string[]; chats: Record<string, Tally> }
export interface Moved { account: string; state: State; place: Place; there: Counts | null; here: Counts | null; tries: number; at: number; trouble: string | null }
/** `first`: when chats first came to live here. `since`: when they last did. What's said in the older Chat after that is news; what was before isn't. */
export interface Facts { home: Home; been: boolean; first: number | null; since: number | null }

export const NONE: Counts = { friends: 0, asks: 0, blocked: 0, groups: 0, people: 0, messages: 0, marks: 0, files: 0, unread: 0 };
export const empty = (): Place => ({ run: 0, open: false, whole: 0, full: 0, chose: false, friends: [], asks: [], blocked: [], chats: {} });
export const plus = (to: Apart, why: Why, n = 1) => { if (n) to[why] = (to[why] ?? 0) + n; };

export async function factsOf(db: D1Database): Promise<Facts> {
  const { results } = await db.prepare("SELECT k, v FROM facts WHERE k IN ('home', 'been', 'first', 'since')").all<{ k: string; v: string }>(), of = (k: string) => results.find((r) => r.k === k)?.v, home = of('home') === 'here' ? 'here' as const : 'gen1' as const;
  return { home, been: home === 'here' || of('been') === '1', first: Number(of('first')) || null, since: Number(of('since')) || null };
}
/** `place` has what each chat counted besides, under `apart`: the row's own columns are for looking at. */
export async function movedOf(db: D1Database, account: string): Promise<(Moved & { apart: Apart }) | null> {
  const r = await db.prepare('SELECT * FROM moved WHERE account = ?1').bind(account).first<{ account: string; state: State; place: string | null; there: string | null; here: string | null; tries: number; at: number; trouble: string | null }>(); if (!r) return null;
  const { apart = {}, ...place } = { ...empty(), ...parsed<Partial<Place> & { apart?: Apart }>(r.place, {}) };
  return { ...r, place, apart, there: parsed<Counts | null>(r.there, null), here: parsed<Counts | null>(r.here, null) };
}
export const keep = (db: D1Database, m: Moved & { apart: Apart }) => db.prepare(`INSERT INTO moved (account, state, place, there, here, tries, "at", trouble) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
  ON CONFLICT (account) DO UPDATE SET state = excluded.state, place = excluded.place, there = excluded.there, here = excluded.here, tries = excluded.tries, "at" = excluded."at", trouble = excluded.trouble`)
  .bind(m.account, m.state, JSON.stringify({ ...m.place, apart: m.apart }), m.there && JSON.stringify(m.there), m.here && JSON.stringify(m.here), m.tries, m.at, m.trouble).run();
