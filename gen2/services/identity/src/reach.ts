// What a connection may reach: read from what's kept on every request, and what a change to it comes to. What's kept may be from another release, so
// nothing in it's taken on trust: what isn't known here is left out, and what can't be read is nothing at all, and over.
import { Instant, ScopeName, indirect, type Reach, type Scope } from '@inflite/contract';
import { iso } from '@inflite/server';
import { HOUR } from './env.ts';
import { parsed } from './store.ts';

/** `known`: an app InFlite knows for what it is */
export interface Kept { scopes: string; reach: string | null; known?: number | null }
type Kind = 'app' | 'token';
/** From the least to the most. Anything else that's kept, from a release that knows more, is the least. */
const ACTS: readonly Reach['acts'][] = ['ask', 'chat', 'own'];
const list = (v: unknown): unknown[] => Array.isArray(v) ? [...new Set(v)] : [], less = <T>(all: readonly T[], those: readonly T[] | undefined): T[] => those ? all.filter((x) => !those.includes(x)) : [...all];
const scopesIn = (v: unknown, kind: Kind): Scope[] => { const all = list(v).flatMap((s) => ScopeName.safeParse(s).data ?? []); return kind === 'app' ? indirect(all) : all; };
const spacesIn = (v: unknown) => list(v).filter((s): s is string => typeof s === 'string' && /^spc_[\w-]{1,80}$/.test(s)).slice(0, 100);
const OVER = iso(0), untilIn = (v: unknown) => v === null ? null : Instant.safeParse(v).data ?? OVER;
export const isOver = (until: string | null, now: number) => until !== null && Date.parse(until) <= now;

/** One from before any of this: what it was let do, with notes, which were in `items:read` then, in every space. An app's changes all wait, so it's not let make any itself. */
const before = (scopes: string, kind: Kind): Reach => { const had = scopesIn(parsed(scopes), kind); return { scopes: had.includes('items:read') ? [...new Set<Scope>([...had, 'notes:read'])] : had, spaces: 'all', acts: 'ask', until: null }; };
/** Put in order. `more` is only what isn't there anyway, and only while it lasts. One that can read Mail always asks, whatever's said: an email could be written to steer it. */
function tidy(r: Partial<Record<keyof Reach, unknown>>, now: number, kind: Kind): Reach {
  const scopes = scopesIn(r.scopes, kind), spaces = r.spaces === 'all' ? 'all' as const : spacesIn(r.spaces), m = (r.more ?? {}) as Partial<Record<'scopes' | 'spaces' | 'until', unknown>>, until = untilIn(m.until) ?? OVER;
  const more = isOver(until, now) ? null : { scopes: less(scopesIn(m.scopes, kind), scopes), spaces: spaces === 'all' ? [] : less(spacesIn(m.spaces), spaces), until }, on = !!more && more.scopes.length + more.spaces.length > 0;
  return { scopes, spaces, acts: readsMail(scopes) || on && readsMail(more.scopes) ? 'ask' : ACTS.find((x) => x === r.acts) ?? 'ask', until: untilIn(r.until), ...(on ? { more } : {}), ...(r.busy === true ? { busy: true } : {}) };
}
export const readsMail = (scopes: readonly Scope[]) => scopes.includes('mail:read');
/** Whether an app has ever been able to read Mail, now or not. One from before that was written down goes by the words of what's kept, so that an hour of it that's over counts too. */
export const hasReadMail = (row: Kept & { mailed: number | null }) => !!row.mailed || [row.scopes, row.reach].some((x) => !!x?.includes('"mail:read"'));
/** Its name is kept as well, and before it's given any, so that however it ends it's known for one that read Mail if it's ever connected again. */
export const readBy = (db: D1Database, account: string, name: string) => db.prepare('INSERT OR IGNORE INTO read_mail (account, name) VALUES (?, ?)').bind(account, name);
/** As it's kept: what's only for an hour is apart, in `more`. */
export function keptOf(row: Kept, now: number, kind: Kind): Reach {
  if (row.reach === null) return before(row.scopes, kind);
  const raw = parsed<object>(row.reach), r = tidy(raw && typeof raw === 'object' ? raw : {}, now, kind);
  // (a yes in the chat is only the app's word for it, so it's for one that's known, for as long as it is)
  return r.acts === 'chat' && !row.known ? { ...r, acts: 'ask' } : r;
}
/** As it is now: what it may reach for the hour is in with the rest, and named in `more` for as long as it lasts. */
export function reachOf(row: Kept, now: number, kind: Kind): Reach {
  const r = keptOf(row, now, kind); return r.more ? { ...r, scopes: [...r.scopes, ...r.more.scopes], spaces: r.spaces === 'all' ? 'all' : [...r.spaces, ...r.more.spaces].slice(0, 100) } : r;
}
/** The most an app can ever be given: what it asked for, or for one from before, what it was let do. */
export const askedOf = (row: Kept & { asked: string | null }): Scope[] => row.asked === null ? row.reach === null ? before(row.scopes, 'app').scopes : [] : scopesIn(parsed(row.asked), 'app');

const later = (a: string | null, b: string | null) => b !== null && (a === null || Date.parse(a) > Date.parse(b));
/** Whether that's anything more than it was, in what it sees, whose, what it may do or for how long. What it had for an hour doesn't count as had for good. (`was` may be either of the two above; `now` is what's to be kept) */
export function wider(was: Reach, now: Reach): boolean {
  const had = { scopes: less(was.scopes, was.more?.scopes), spaces: was.spaces === 'all' ? null : less(was.spaces, was.more?.spaces) };
  const beyond = (r: { scopes: Scope[]; spaces: Reach['spaces'] }) => less(r.scopes, had.scopes).length > 0 || !!had.spaces && (r.spaces === 'all' || less(r.spaces, had.spaces).length > 0);
  if (beyond(now) || ACTS.indexOf(now.acts) > ACTS.indexOf(was.acts) || later(now.until, was.until) || !!now.busy && !was.busy) return true;
  if (!now.more || !beyond(now.more)) return false;
  return !was.more || later(now.more.until, was.more.until) || less(less(now.more.scopes, had.scopes), was.more.scopes).length > 0 || !!had.spaces && less(less(now.more.spaces, had.spaces), was.more.spaces).length > 0;
}
type Some = Pick<Reach, 'scopes'> & { spaces: string[] };
/** All that's ever been for an hour, kept beside the rest (`once`) for as long as the app's here: a page can be left open past the hour, with what was on for it still in its list. */
export function onceOf(row: Kept): Some { const r = (row.reach === null ? null : parsed<Record<string, unknown>>(row.reach)) ?? {}, all = [r.once, r.more].map((x) => (x ?? {}) as Record<string, unknown>); return { scopes: [...new Set(all.flatMap((x) => scopesIn(x.scopes, 'app')))], spaces: [...new Set(all.flatMap((x) => spacesIn(x.spaces)))] }; }
/** What's written down for it. */
export const written = (to: Reach, row: Kept): string => { const { scopes, spaces } = onceOf(row); return JSON.stringify({ ...to, ...(scopes.length + spaces.length ? { once: { scopes, spaces } } : {}) }); };
/** What it comes to with that changed, from what's kept. The page has what's on for the hour in its list, so what's sent back of that stays for the hour, and what isn't goes with the
 *  rest. It says which those were (`hour`), and if it doesn't, anything that was ever for one (`once`) is taken to be: none of it's kept past its hour, though that's over by now. What
 *  lasts already goes on lasting. To make it last, `more` is sent as well, without it. */
export function changed(was: Reach, to: Partial<Reach> & { hour?: Some }, now: number, once?: Some): Reach {
  const hour = to.more ? { ...to.more, until: iso(Math.min(Date.parse(to.more.until), now + HOUR)) } : was.more, said = to.hour ?? once;
  const held = to.more ? undefined : { scopes: less([...was.more?.scopes ?? [], ...said?.scopes ?? []], was.scopes), spaces: was.spaces === 'all' ? [] : less([...was.more?.spaces ?? [], ...said?.spaces ?? []], was.spaces) }, still = <T>(all: T[], those: 'all' | T[] | undefined) => those === undefined || those === 'all' || to.more ? all : all.filter((x) => those.includes(x));
  return tidy({
    scopes: to.scopes ? less(to.scopes, held?.scopes) : was.scopes, spaces: to.spaces === undefined || to.spaces === 'all' ? to.spaces ?? was.spaces : less(to.spaces, held?.spaces),
    acts: to.acts ?? was.acts, until: to.until === undefined ? was.until : to.until, more: hour && { scopes: still(hour.scopes, to.scopes), spaces: still(hour.spaces, to.spaces), until: hour.until }, busy: to.busy ?? was.busy,
  }, now, 'app');
}
