// Accounts and sign-ins: what every handler here is made of.
import { DayShows, Refused, Tip, UnitsKept, type Access, type Actor, type AnswerOf, type Me, type Role, type Sealed, type Wrap } from '@inflite/contract';
import { hashText, iso, isoOr, newId, reveal, secret, together } from '@inflite/server';
import type { z } from 'zod';
import { DAY, HOUR, homeOf, MIN, type Any, type Env } from './env.ts';
import { ALLOWS, allowsOf, barred } from './holds.ts';
import { oldLeft } from './older.ts';
import { hasReadMail, isOver, reachOf } from './reach.ts';
export type MeOut = z.infer<typeof Me>; export type WrapOut = z.infer<typeof Wrap>; export type SealedOut = z.infer<typeof Sealed>; export type Way = z.infer<typeof Access>;
/** An email for the front door to send once the answer has gone. */
export type Post = NonNullable<AnswerOf<'me.delete'>['post']>;

export interface Account {
  id: string; name: string; known: string; role: Role; email: string | null; zone: string; home: string | null; theme: 'auto' | 'light' | 'dark'; morning: string | null; pinned: string;
  epoch: number; box: string | null; sign: string | null; password: number; gen1: string | null; gen1_made: number; gen1_wanted: number; gen1_kept: string | null; gen1_checked: number; gen1_shut: number; /** the owner made them a guest, so only the owner's own invitation makes them a member */ lowered: number; gen1_since: number; used: number; renew: number; created: number; gone_seen: number | null; gone: number | null;
  gen1_gone: number | null; gen1_told: number | null; leaves: number | null; leaves_told: number | null; leaves_by: string | null; waiting: number | null; email_own: number; setup_shut: number | null; invited_told: number | null; ride: MeOut['ride']; quiet: string | null; off: string | null; units: string | null;
}
export interface Session { id: string; account: string; created: number; seen: number; proved: number; lone: number; passkey: string | null; device: string; place: string | null }
export interface PasskeyRow { id: string; account: string; key: string; alg: -7 | -257; count: number; rp: string; label: string | null; carried: number; created: number; used: number | null }
export interface WrapRow { id: string; kind: WrapOut['kind']; whose: string; alg: string; salt: string | null; iv: string | null; box: string; epoch: number; created: number; left?: number }

export const FRESH = 10 * MIN, IDLE = 180 * DAY, LONGEST = 365 * DAY, COOKIE = '__Host-inflite';
const line = (value: string, age: number) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
export const giveCookie = (token: string) => line(token, IDLE / 1000), dropCookie = line('', 0);

/** In a batch: this must be so when the batch runs, or none of it happens. */
export const must = (db: D1Database, sql: string, ...v: unknown[]) => db.prepare(`INSERT INTO guard (ok) SELECT EXISTS (${sql})`).bind(...v);
/** A batch with `must` in it. False: something it relied on had changed. */
export const sure = async (db: D1Database, all: (D1PreparedStatement | null | undefined | false)[]): Promise<boolean> => !!await surely(db, all);
/** The same, with what each statement answered. Null: something it relied on had changed. */
export async function surely<T = unknown>(db: D1Database, all: (D1PreparedStatement | null | undefined | false)[]): Promise<D1Result<T>[] | null> {
  try { return await together(db, [...all, db.prepare('DELETE FROM guard')]) as D1Result<T>[]; } catch (e) { if (/\bstale\b/.test(String(e))) return null; throw e; }
}
export const taken = (e: unknown, what: string) => /UNIQUE constraint failed/.test(String(e)) && String(e).includes(what);
export const parsed = <T>(s: string | null): T | null => { if (s === null) return null; try { return JSON.parse(s) as T; } catch { return null; } };
/** Words someone typed, for a list or a notification: one line of plain text. */
export const plain = (s: string, most = 80) => s.normalize('NFC').replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most);
/** A name as it's matched, never as it's shown: capitals, accents, apostrophes and dashes make no difference, since people type them each
 *  their own way. An address is only made lower case. */
export function knownAs(s: string): string {
  const low = plain(s, 320).toLocaleLowerCase('en'); if (low.includes('@')) return low;
  return low.replace(/['’‘‛ʼʹʻ`´′＇]/g, '').replace(/[\p{Pd}−]/gu, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[ßæœøłđðþı]/g, (c) => PLAINLY[c]!).replace(/\s+/g, ' ').trim() || low;
}
const PLAINLY: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };
export const whereabouts = (device: string, place: string | null) => place ? `${device}, near ${place}` : device;

/** An address that's been shown to be theirs: here, or by the first generation. One that was only written on an invitation could be anybody's. */
export const provedOf = (a: Account) => a.email && (a.email_own || a.gen1 && !a.gen1_made) ? a.email : null;
/** The same, of account `a`, in SQL: lower case, or null. */
export const PROVED = (a: string) => `CASE WHEN ${a}.email_own = 1 OR (${a}.gen1 IS NOT NULL AND ${a}.gen1_made = 0) THEN lower(${a}.email) END`;
/** What someone who's asked to go is told each time, under the day. */
export const GOING = 'You asked for it to be deleted. If you’ve changed your mind, open InFlite and keep it.';
/** The same, by who asked for it: when the owner removed them, it isn't theirs to keep. */
export const goingOf = (by: string | null) => by ? 'Whoever runs InFlite removed it. Until then you can open it and take a copy.' : GOING;
/** The day it is then, where they are: '5 January'. */
export const dayIn = (zone: string, at: number) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'long' }).format(at);

export async function accountOf(db: D1Database, id: string): Promise<Account> {
  const a = await db.prepare('SELECT * FROM accounts WHERE id = ? AND gone IS NULL').bind(id).first<Account>(); if (!a) throw new Refused('not_found', 'That account isn’t here any more.'); return a;
}
/** `kind`: for a line someone signed in can add as often as they like. Only the last few of each are listed. */
export const noted = (db: D1Database, account: string, say: string, place: string | null, at = Date.now(), kind: 'name' | 'ended' | 'reach' | null = null) => db.prepare('INSERT INTO events (account, at, say, place, kind) SELECT id, ?2, ?3, ?4, ?5 FROM accounts WHERE id = ?1').bind(account, at, say, place, kind);
/** Something that opens or closes a way in: kept in the list of what's happened, and said to their devices. */
export function warn(c: Any, account: string, title: string, body: string) { c.tell({ account, title, body, url: '/settings/access', tag: 'access', kind: 'account' }); c.touch(account, 'account'); }

/** The same, from work that has no answer to put it in, or for later: the front door asks every few minutes (`identity.due`). */
export const notice = (db: D1Database, account: string, title: string, body: string, o: { at?: number; tag?: string; recovery?: string } = {}) => db.prepare('INSERT INTO notices (account, at, title, body, tag, recovery) SELECT id, ?2, ?3, ?4, ?5, ?6 FROM accounts WHERE id = ?1').bind(account, o.at ?? Date.now(), title, body, o.tag ?? 'access', o.recovery ?? null);

/** Whoever's been signed in here has come, and hears of it if they're going. A new sign-in says so itself (`newSession`), but not one made while the site was a version from before 2.5, which doesn't know of `waiting`. */
export const haveCome = (db: D1Database) => db.prepare('UPDATE accounts SET waiting = NULL, leaves_told = NULL WHERE waiting IS NOT NULL AND gone IS NULL AND (used > 0 OR EXISTS (SELECT 1 FROM sessions s WHERE s.account = accounts.id))');

/* ---- sign-ins ---- */
export interface NewSession { account: string; device: string; proved?: boolean; at?: number; lone?: boolean; passkey?: string; say: string }
/** A sign-in is always a new one, with a token nobody had before. Any this browser already had is ended with it. */
export async function newSession(c: Any & { actor: Actor | null }, s: NewSession) {
  const db = c.env.DB, token = secret(), id = newId('ses'), now = c.now.getTime(), device = plain(s.device) || 'A device';
  // (somebody else's: their screens and notifications here end with it, which live sees to when it's told)
  if (c.actor?.via === 'session' && c.actor.account !== s.account) c.touch(c.actor.account, 'account');
  return {
    id, cookie: giveCookie(token), fresh: now - (s.proved ? now : s.at ?? 0) < FRESH,
    statements: [
      ...(c.actor?.via === 'session' ? endSessions(db, c.actor.account, 'id = ?2', c.actor.access) : []),
      db.prepare('INSERT INTO sessions (id, hash, account, created, seen, proved, lone, passkey, device, place, site) VALUES (?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?8, ?9, ?10)').bind(id, await hashText(token), s.account, now, s.proved ? now : Math.min(s.at ?? 0, now), Number(!!s.lone), s.passkey ?? null, device, c.place, homeOf(c.env, c.origin)),
      // (brought here before they came: now they have. If they're going they're to hear of it, which they weren't until now)
      db.prepare('UPDATE accounts SET waiting = NULL, leaves_told = NULL WHERE id = ? AND waiting IS NOT NULL').bind(s.account),
      noted(db, s.account, `${s.say} on ${device}`, c.place, now),
    ],
  };
}

/** Before sign-ins are deleted: when they were last used is still known (`usedSince`). */
export const lastUsed = (db: D1Database, account: string, which: string, ...v: unknown[]) => db.prepare(`UPDATE accounts SET used = MAX(used, COALESCE((SELECT MAX(seen) FROM sessions WHERE account = ?1 AND ${which}), 0)) WHERE id = ?1`).bind(account, ...v);
/** A sign-in ended takes that device's own copy of the account key with it (a device's copy is filed under its sign-in). */
export const endSessions = (db: D1Database, account: string, which: string, ...v: unknown[]) => [
  lastUsed(db, account, which, ...v),
  db.prepare(`DELETE FROM wraps WHERE account = ?1 AND kind = 'device' AND whose IN (SELECT id FROM sessions WHERE account = ?1 AND ${which})`).bind(account, ...v),
  db.prepare(`DELETE FROM sessions WHERE account = ?1 AND ${which} RETURNING id`).bind(account, ...v),
];
/** A device a phone has said yes to, that hasn't come for its sign-in yet, isn't let in after the others have been ended. */
export const endAsked = (db: D1Database, account: string) => db.prepare("DELETE FROM qr WHERE account = ? AND state <> 'done'").bind(account);
/** Whether anyone's been signed in as them since then. */
export const usedSince = async (db: D1Database, a: Account, at: number) => a.used > at || !!await db.prepare('SELECT 1 FROM sessions WHERE account = ? AND seen > ?').bind(a.id, at).first();

/* ---- who's asking ---- */
type Found = Account & { s_id: string; s_seen: number; s_created: number; s_proved: number };
async function gen1Of(env: Env, a: Account): Promise<Actor['gen1']> {
  // (deleted there: a sign-in to it that's still kept opens nothing, and would only have it connected again)
  if (!a.gen1 || !a.gen1_kept || a.gen1_gone || !env.GEN1) return undefined;
  try { const k = JSON.parse(await reveal(env.KEEP_KEY, 'gen1', a.id, a.gen1_kept)) as { cookie: string; bearer: string }; return { id: a.gen1, ...k }; }
  catch { console.error(JSON.stringify({ where: 'identity', what: 'a kept first-generation sign-in wouldn’t open' })); return undefined; }
}
/** The units they've chosen. (Any kept before one was added count as not chosen, rather than half an answer) */
/** What Day shows. (Kept in `units`, beside how things are measured, where the version before 3.3.1 neither minds it nor sees it: a column of its own would be one more to add) */
export const dayOf = (a: Pick<Account, 'units'>) => DayShows.safeParse(parsed<{ day?: unknown }>(a.units)?.day).data ?? { off: [], order: [] };
export const unitsOf = (a: Pick<Account, 'units'>) => UnitsKept.safeParse(parsed(a.units)).data ?? null;
export async function actorFrom(env: Env, a: Account, o: Pick<Actor, 'via' | 'access' | 'scopes' | 'fresh' | 'spaces' | 'app' | 'acts' | 'known' | 'held'>): Promise<Actor> {
  const home = parsed<NonNullable<Actor['home']>>(a.home), gen1 = await gen1Of(env, a), units = unitsOf(a);
  // (said whether or not they're signed in to it just now. One that's still to be made, or has gone, has nothing in it to ask about)
  const there = !!env.GEN1 && !!a.gen1 && !a.gen1_gone, made = there && !!a.gen1_made && !a.gen1_wanted, own = there && !a.gen1_made;
  return { account: a.id, name: a.name, role: a.role, ...o, zone: a.zone, ...(home ? { home } : {}), ...(gen1 ? { gen1 } : {}), ...(made ? { gen1made: true as const } : {}), ...(own ? { gen1own: true as const } : {}), ...(units ? { units } : {}), ...(a.leaves ? { leaving: true as const } : {}), ...(a.gen1_gone ? { gen1gone: true as const } : {}) };
}
export async function bySession(env: Env, token: string, now: number): Promise<{ actor: Actor; account: Account; cookie?: string } | null> {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const f = await env.DB.prepare(`SELECT a.*, s.id AS s_id, s.seen AS s_seen, s.created AS s_created, s.proved AS s_proved FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.hash = ?1 AND s.seen > ?2 AND s.created > ?3 AND a.gone IS NULL`)
    .bind(await hashText(token), now - IDLE, now - LONGEST).first<Found>();
  if (!f) return null; if (f.waiting) await haveCome(env.DB).run();
  // (written at most hourly; the browser's copy is renewed with it, so it lasts as long as it's used. And the first time, so that one nobody ever used can be told from the rest: back.ts)
  const renew = now - f.s_seen > HOUR; if (renew || f.s_seen === f.s_created) await env.DB.prepare('UPDATE sessions SET seen = ? WHERE id = ?').bind(Math.max(now, f.s_created + 1), f.s_id).run();
  return { actor: await actorFrom(env, f, { via: 'session', access: f.s_id, scopes: '*', fresh: now - f.s_proved < FRESH }), account: f, ...(renew ? { cookie: giveCookie(token) } : {}) };
}
/** A personal token (if2_…), or an outside app's grant as `app.grant` was given it. A token that belongs to a sign-in is refused once that's over, and an app once it's lasted as long as it was given. */
export async function byToken(env: Env, token: string, now: number): Promise<{ actor: Actor; account: Account } | null> {
  const own = token.startsWith('if2_'), table = own ? 'tokens' : 'apps'; if (token.length < 20) return null;
  const f = await env.DB.prepare(`SELECT a.*, t.id AS s_id, t.scopes AS s_scopes, t.reach AS s_reach, t.used AS s_used${own ? '' : `, t.name AS s_name, t.known AS s_known, t.held AS s_held, t.mailed AS s_mailed, (${ALLOWS}) AS s_allows`} FROM ${table} t JOIN accounts a ON a.id = t.account WHERE t.hash = ?1 AND a.gone IS NULL${own ? ' AND t.expires > ?2 AND (t.session IS NULL OR EXISTS (SELECT 1 FROM sessions s WHERE s.id = t.session AND s.account = t.account AND s.seen > ?3 AND s.created > ?4))' : ''}`)
    .bind(...own ? [await hashText(token), now, now - IDLE, now - LONGEST] : [await hashText(token)]).first<Account & { s_id: string; s_scopes: string; s_reach: string | null; s_used: number | null; s_name?: string; s_known?: number | null; s_held?: number | null; s_mailed?: number | null; s_allows?: string | null }>();
  if (!f) return null; const r = reachOf({ scopes: f.s_scopes, reach: f.s_reach, known: f.s_known }, now, own ? 'token' : 'app'); if (isOver(r.until, now)) return null;
  if (now - (f.s_used ?? 0) > HOUR) await env.DB.prepare(`UPDATE ${table} SET used = ? WHERE id = ?`).bind(now, f.s_id).run();
  // (one that's stopped has nothing, as well as saying so: a front door from before doesn't look)
  // (nobody's own token is ever stopped like this: only what others made)
  const no = own ? null : barred(allowsOf(f.s_allows), f.s_known), held = no === 'off' ? 'owner' as const : no ? 'unchecked' as const : !own && f.s_held ? 'person' as const : undefined, spaces = held ? [] : r.spaces;
  return { actor: await actorFrom(env, f, { via: own ? 'token' : 'app', access: f.s_id, scopes: held ? [] : r.scopes, fresh: false, ...(spaces === 'all' ? {} : { spaces }), ...(own ? {} : { app: f.s_name!, acts: r.acts, known: !!f.s_known, ...(hasReadMail({ scopes: f.s_scopes, reach: f.s_reach, mailed: f.s_mailed ?? null }) ? { mailed: true as const } : {}), ...(r.busy && !held ? { busy: true as const } : {}), ...(held ? { held } : {}) }) }), account: f };
}

/** A locked copy, `w`, that's a way back in: not one for a passkey that's gone, a recovery key that gets nobody in any more, or someone who
 *  started again with a new key, and can't open it unless their earlier one comes back (`shut`: which of theirs it takes). */
export const OPENS = "((w.kind = 'trusted' AND w.shut IS NULL) OR (w.kind = 'recovery' AND w.proof IS NOT NULL) OR (w.kind = 'passkey' AND EXISTS (SELECT 1 FROM passkeys p WHERE p.id = w.whose AND p.account = w.account)))";
/** Sign-in ?2 of account ?1 was made by a code or a link (`backs`), and there's been no passkey for this address, ?3, since. There's nothing to confirm with, so one can be
 *  added without: whoever the owner helped may still have the passkey of a phone they lost on the account, and can't show it's them with that. */
export const CAME_BACK = `SELECT 1 FROM backs b JOIN sessions s ON s.id = b.session AND s.account = b.account WHERE b.account = ?1 AND s.id = ?2 AND b.by IN ('self', 'owner') AND b.used IS NOT NULL AND NOT EXISTS (SELECT 1 FROM passkeys p WHERE p.account = ?1 AND p.rp = ?3 AND (b.by = 'self' OR p.created >= b.used))`;

/* ---- the one tip a place has for somebody who's new to it ---- */
/** Where account ?1's are, in `settings`: each place that still has one, with the day it was first opened. Only an account made here since there were any has them, as
 *  there's no telling what anyone else has used. */
export const TIPS = "'tips:' || ?1";
export const isoDay = (zone: string, at: number) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(at);
const tipsOf = (v: string | null, zone: string, now: number): NonNullable<MeOut['tips']> => Tip.options.filter((t) => { const day = parsed<Record<string, string>>(v)?.[t]; return day === '' || day === isoDay(zone, now); });
export const newTips = (db: D1Database, account: string, now: number) => db.prepare(`INSERT INTO settings (k, v, at) VALUES (${TIPS}, ?2, ?3)`).bind(account, JSON.stringify(Object.fromEntries(Tip.options.map((t) => [t, '']))), now);

/* ---- what screens are told ---- */
export async function meOf(env: Env, a: Account, fresh: boolean): Promise<MeOut> {
  const n = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM passkeys WHERE account = ?1 AND rp = ?2) AS passkeys, (SELECT COUNT(*) FROM wraps w WHERE account = ?1 AND kind = 'recovery' AND ${OPENS}) AS recovery, (SELECT COUNT(*) FROM wraps w WHERE account = ?1 AND kind = 'trusted' AND ${OPENS}) AS trusted,
    (SELECT COUNT(*) FROM older WHERE account = ?1) AS older, (SELECT COUNT(*) FROM old_keys WHERE account = ?1 AND until > ?3) AS earlier, (SELECT v FROM settings WHERE k = ${TIPS}) AS tips`).bind(a.id, env.RP_ID, Date.now()).first<{ passkeys: number; recovery: number; trusted: number; older: number; earlier: number; tips: string | null }>(), tips = tipsOf(n!.tips, a.zone, Date.now());
  return {
    account: a.id, name: a.name, role: a.role, email: a.email, zone: a.zone, home: parsed<MeOut['home']>(a.home), theme: a.theme, morning: a.morning, pinned: parsed<string[]>(a.pinned) ?? [],
    has: { password: !!a.password, passkeys: n!.passkeys, recovery: n!.recovery > 0, trusted: n!.trusted, gen1: !!env.GEN1 && !!a.gen1 && !a.gen1_wanted && !a.gen1_gone, ...(a.gen1_gone ? { older: 'gone' as const } : a.gen1 && !a.gen1_made ? { older: 'here' as const } : {}), renew: !!a.renew,
      ...(n!.older && await oldLeft(env, a) ? { oldKey: true } : {}), ...(n!.earlier ? { earlier: true } : {}) }, epoch: a.epoch, fresh, created: iso(a.created),
    units: unitsOf(a), quiet: a.quiet, off: parsed<MeOut['off']>(a.off) ?? [], ride: a.ride, ...(a.leaves ? { leaves: iso(a.leaves), ...(a.leaves_by ? { removed: true as const } : {}) } : {}), day: dayOf(a), setup: { shut: !!a.setup_shut }, ...(tips.length ? { tips } : {}),
    emailProved: !!provedOf(a),
  };
}
export const wrapOut = (w: WrapRow): WrapOut => ({ id: w.id, kind: w.kind, for: w.whose, alg: w.alg, ...(w.salt === null ? {} : { salt: w.salt }), ...(w.iv === null ? {} : { iv: w.iv }), box: w.box, epoch: w.epoch, created: iso(w.created), ...(w.left ? { left: true as const } : {}) });
export async function lockedOf(db: D1Database, account: string): Promise<{ wraps: WrapOut[]; sealed: SealedOut[] }> {
  const [w, s] = await db.batch<unknown>([db.prepare(`SELECT w.*, w.kind <> 'device' AND NOT ${OPENS} AS left FROM wraps w WHERE w.account = ? ORDER BY w.created, w.id`).bind(account), db.prepare('SELECT name, iv, box, epoch FROM sealed WHERE account = ? ORDER BY name').bind(account)]);
  return { wraps: (w!.results as WrapRow[]).map(wrapOut), sealed: s!.results as SealedOut[] };
}
export const usedAt = (t: number | null) => isoOr(t) ? { used: iso(t!) } : {};
