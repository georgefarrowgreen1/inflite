// Back in with no passkey, no recovery key and nobody to ask: a code to an address that was proved, or a link from whoever
// runs InFlite. They're told when one's made, not when it's used, and what they're sent can stop it.
//
// Nothing the owner is shown ever works at once, so whoever's account it is has a day, or three when they haven't been
// here lately, to hear of it and stop it. (All but one kind: someone brought across who has never come, with nothing here yet to be seen.)
import { Refused, type OutputOf } from '@inflite/contract';
import { hashText, iso, newId, same, secret, type Handlers } from '@inflite/server';
import { DAY, HOUR, homeOf, MIN, type Any, type C, type Env } from './env.ts';
import { checkGen1, connected } from './gen1.ts';
import { acted, NOT_NOW, other } from './people.ts';
import { zoned } from './signin.ts';
import { accountOf, endSessions, lockedOf, meOf, must, newSession, noted, notice, OPENS, plain, PROVED, provedOf, sure, usedSince, warn, whereabouts, type Account } from './store.ts';

export interface Back { id: string; account: string; by: 'self' | 'owner' | 'key'; hash: string; stop: string | null; session: string | null; tries: number; ready: number; created: number; expires: number; used: number | null; stopped: number | null; again: string | null }
type Waiting = Account & { waiting: number | null };
const ok = { ok: true as const }, CODE = 15 * MIN, AGAIN = 10 * MIN, TRIES = 5, A_DAY = 5, LATELY = 7 * DAY;
const OVER = 'That’s been used or has run out. Ask for another.', WRONG = 'That code isn’t right, or it’s run out. Check it, or ask for another.';

/** One that can still get someone in, or will, or can still start the account again. (With no hash, a newer one has taken its place: it's kept for what can stop it, which is in an email) */
export const GOING = (b: string, now: string) => `${b}.hash <> '' AND ${b}.used IS NULL AND ${b}.stopped IS NULL AND ${b}.expires > ${now}`;
/** The same, for whoever's told of it: a new key can only be started by the sign-in that asked, so it's over once that is. */
export const COMING = (b: string, now: string) => `${GOING(b, now)} AND (${b}.by <> 'key' OR EXISTS (SELECT 1 FROM sessions s WHERE s.id = ${b}.session))`;
/** Account `a` has no way in of its own at this address, ?1: no passkey that works here, no recovery key, nobody trusted. */
const NO_OTHER = (a: string, rp: string) => `NOT EXISTS (SELECT 1 FROM passkeys p WHERE p.account = ${a}.id AND p.rp = ${rp}) AND NOT EXISTS (SELECT 1 FROM wraps w WHERE w.account = ${a}.id AND w.kind IN ('recovery', 'trusted') AND ${OPENS})`;
/** Account ?1 has stopped one the owner made, since ?2. */
const STOPPED = "SELECT 1 FROM backs b WHERE b.account = ?1 AND b.by = 'owner' AND b.stopped > ?2";
/** One, ?1, that was used since ?2, where nothing's come of it: the sign-in it made hasn't been used, but by whoever's asking (?3), and has made no passkey. */
const UNSEEN = `SELECT b.* FROM backs b JOIN sessions s ON s.id = b.session WHERE b.id = ?1 AND b.by IN ('self', 'owner') AND b.used > ?2 AND b.stopped IS NULL AND b.again IS NOT NULL AND (s.seen = s.created OR s.id = ?3) AND NOT EXISTS (SELECT 1 FROM passkeys p WHERE p.by = s.id)`;
/** What's waiting to let someone in to account ?1 at ?2, for the list of what can: beside whoever's being helped by someone they trust. */
export const HELD_BACKS = `SELECT b.id, CASE b.by WHEN 'self' THEN 'code' ELSE b.by END AS how, NULL AS place, b.created AS at, b.ready, CASE b.by WHEN 'owner' THEN COALESCE((SELECT name FROM accounts WHERE role = 'owner' AND gone IS NULL ORDER BY created LIMIT 1), 'Whoever runs InFlite') WHEN 'self' THEN 'A code sent to your email' ELSE COALESCE((SELECT device FROM sessions WHERE id = b.session), 'Another device') END AS name FROM backs b WHERE b.account = ?1 AND ${COMING('b', '?2')} ORDER BY b.created`;
/** `soon`: said again an hour before. It has a tag of its own, or it'd take the place of the one that can stop it by itself. `letter`: for their address, which `identity.due` writes to. */
export const tagOf = (id: string) => `held-${id}`, soonOf = (id: string) => `soon-${id}`, LETTER = 'letter-', letterOf = (id: string) => LETTER + id;
/** Which of them something still to be said is about, if any. */
export const aboutBack = (tag: string) => /^(?:held|soon|letter)-(bk_.+)$/.exec(tag)?.[1];
/** What can stop it, made afresh for a letter that's about to go, as only its hash is kept. Null: it's over. */
export async function stopFor(db: D1Database, id: string, now: number): Promise<{ stop: string; ready: number } | null> {
  const stop = secret(24), r = await db.prepare(`UPDATE backs AS b SET stop = ?2 WHERE b.id = ?1 AND ${COMING('b', '?3')} RETURNING ready`).bind(id, await hashText(stop), now).first<{ ready: number }>(); return r && { stop: `${id}.${stop}`, ready: r.ready };
}
/** What's still to be said about account ?1's, those in `ids`. */
const unsaid = (ids: string) => `DELETE FROM notices WHERE account = ?1 AND tag IN (SELECT t.value || b.id FROM backs b, json_each('["held-","soon-","${LETTER}"]') t WHERE b.account = ?1 AND b.id IN (${ids}))`;
/** All of them over, by whoever has just said that only this device is theirs. */
export const endBacks = (db: D1Database, account: string, now: number) => [
  db.prepare(unsaid('SELECT id FROM backs WHERE account = ?1')).bind(account), db.prepare(`UPDATE backs AS b SET stopped = ?2 WHERE account = ?1 AND ${GOING('b', '?2')}`).bind(account, now),
];
/** Those made for account ?1 since `since` let nobody in: they were sent to an address that wasn't theirs. (Not said to be stopped, or whoever runs InFlite couldn't send another) */
export const missent = (db: D1Database, account: string, since: number) => [
  db.prepare(unsaid("SELECT id FROM backs WHERE account = ?1 AND by <> 'key' AND created >= ?2")).bind(account, since), db.prepare("UPDATE backs SET hash = '' WHERE account = ?1 AND by <> 'key' AND created >= ?2 AND used IS NULL").bind(account, since),
];
/** A time as it's said to someone: “Friday at 14:02”, where they are. */
export function whenFor(at: number, zone: string): string { const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: zone }).format(at); return `${f({ weekday: 'long' })} at ${f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`; }

/* ---- made, and told ---- */
interface Made { id: string; code: string; stop: string; row: D1PreparedStatement }
/** `code`: what gets them in, which only its hash is kept of. `stop`: what stops it, and does nothing else. */
export async function makeBack(db: D1Database, o: { account: string | null; by: Back['by']; code: string; now: number; ready: number; expires: number; session?: string }): Promise<Made> {
  const id = newId('bk'), stop = secret(24);
  // (five codes a day, counted as it's kept, so many at once are still only five. One past that is kept for nobody, as a stranger's is)
  const who = `CASE WHEN ?3 <> 'self' OR (SELECT COUNT(*) FROM backs WHERE account = ?2 AND by = 'self' AND created > ?8 - ${DAY}) < ${A_DAY} THEN ?2 END`;
  return { id, code: o.code, stop, row: db.prepare(`INSERT INTO backs (id, account, by, hash, stop, session, ready, created, expires) VALUES (?1, ${who}, ?3, ?4, ?5, ?6, ?7, ?8, ?9) RETURNING account`).bind(id, o.account, o.by, await hashText(`${id}.${o.code}`), await hashText(stop), o.session ?? null, o.ready, o.now, o.expires) };
}
/** Tells every device of theirs, with the way to stop it: someone with no passkey has nothing to confirm with, so it has to work by itself. */
export function tellOf(c: Any, a: Pick<Account, 'id'>, m: Pick<Made, 'id' | 'stop'>, title: string, body: string) {
  c.tell({ account: a.id, title, body, url: `/welcome/stop#${m.id}.${m.stop}`, tag: tagOf(m.id), kind: 'account' }); c.touch(a.id, 'account');
}
const devicesOf = async (db: D1Database, a: string, now: number) => (await db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE account = ? AND seen > ? AND created > ?').bind(a, now - 180 * DAY, now - 365 * DAY).first<number>('n')) ?? 0;

/* ---- stopped ---- */
/** The passkeys sign-in ?2 of account ?1 made. One that says it holds the account key as well: whoever had it open wouldn't be asking for a new one, and nothing here can tell a real copy from a made-up one. */
const MADE = 'SELECT p.id FROM passkeys p WHERE p.account = ?1 AND p.by = ?2';
/** Stops one for good, and tells whoever has to know. One the owner made takes any that took its place with it: whoever says no to
 *  the first hasn't said yes to the second. (One that's been used, stopped or run out stops nothing: an old email isn't a say in a link made long
 *  after it.) `mine`: the sign-in it's stopped from. False: it's over already. */
export async function stopBack(c: Any, b: Back, how: 'here' | 'email', mine?: string): Promise<boolean> {
  const db = c.env.DB, now = c.now.getTime(); if (b.used || b.stopped || b.expires <= now) return false;
  const at = b.by === 'owner' ? await db.prepare(`SELECT * FROM backs b WHERE b.account = ?1 AND b.by = 'owner' AND ${GOING('b', '?2')} ORDER BY b.created DESC LIMIT 1`).bind(b.account, now).first<Back>() : b; if (!at) return false;
  // (whoever asked for a new key is the one being stopped, and the passkey that sign-in made goes too, or they'd be straight back in with it. Changing their own mind,
  //  there or wherever else they use that passkey, signs nobody out)
  const asked = at.by === 'key' && at.session !== mine && !(mine && await db.prepare('SELECT 1 FROM sessions s JOIN passkeys p ON p.id = s.passkey WHERE s.id = ? AND p.by = ?').bind(mine, at.session).first()) ? at.session : null;
  const from = asked && await db.prepare('SELECT created FROM sessions WHERE id = ?').bind(asked).first<number>('created'), since = from ? ['tokens', 'apps'] : [];
  if (!await sure(db, [must(db, `SELECT 1 FROM backs b WHERE b.id = ?1 AND ${GOING('b', '?2')}`, at.id, now), db.prepare('UPDATE backs SET stopped = ?2 WHERE id = ?1').bind(at.id, now), db.prepare(unsaid('?2')).bind(at.account, at.id),
    noted(db, at.account, how === 'here' ? 'You stopped someone being let in as you' : 'Someone being let in as you was stopped, from the email about it', how === 'here' ? c.place : null, now),
    ...(asked ? [...endSessions(db, at.account, `(id = ?2 OR passkey IN (${MADE}))`, asked), db.prepare(`DELETE FROM wraps WHERE account = ?1 AND kind = 'passkey' AND whose IN (${MADE})`).bind(at.account, asked), db.prepare(`DELETE FROM passkeys WHERE id IN (${MADE})`).bind(at.account, asked),
      // (and what was let in since that sign-in began, which may be theirs too)
      ...since.map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?1 AND created >= ?2`).bind(at.account, from))] : [])])) return false;
  warn(c, at.account, 'Someone was stopped from getting in', how === 'here' ? 'You, or one of your devices, stopped them.' : 'They were stopped from the email that was sent about it.');
  if (at.by === 'owner') {
    const name = await db.prepare('SELECT name FROM accounts WHERE id = ?').bind(at.account).first<string>('name'), { results } = await db.prepare("SELECT id FROM accounts WHERE role = 'owner' AND gone IS NULL").all<{ id: string }>();
    for (const o of results) { c.tell({ account: o.id, title: `${name} stopped the way in you made`, body: 'It doesn’t work now. Ask them before you make another.', url: `/settings/people?person=${at.account}`, tag: `stopped-${at.id}`, kind: 'account' }); c.touch(o.id, 'account'); }
  }
  return true;
}
/** Stopped by one of the account's own devices. Null: there's none by that id, so it's something else's. */
export async function stopMine(c: Any & { actor: { account: string; access: string } }, id: string): Promise<boolean | null> {
  const b = await c.env.DB.prepare('SELECT * FROM backs WHERE id = ? AND account = ?').bind(id, c.actor.account).first<Back>(); return b && stopBack(c, b, 'here', c.actor.access);
}

/** Six digits, each as likely as any other. */
function digits() { for (;;) { const x = crypto.getRandomValues(new Uint32Array(1))[0]!; if (x < 4294e6) return String(x % 1e6).padStart(6, '0'); } }

/** In, with one that's right. Null: something about it changed meanwhile. */
async function letIn(c: C<'signin.back'>, b: Back, zone: string, again: string | null, seen: (string | number)[]): Promise<OutputOf<'signin.back'> | null> {
  const db = c.env.DB, now = c.now.getTime(), used = b.used !== null;
  const a = await accountOf(db, b.account); if (b.ready > now) throw new Refused('busy', `This starts working on ${whenFor(b.ready, a.zone)}.`, { field: 'ready', retry: Math.ceil((b.ready - now) / 1000) });
  // (what services need of the first generation, ready before the first screen asks for anything)
  if (a.gen1 && connected(c.env)) { const p = checkGen1(c.env, a.id, { now: true, entering: true }); if (a.gen1_kept) c.later(p); else await p; }
  const by = b.by === 'owner' ? await db.prepare("SELECT name FROM accounts WHERE role = 'owner' AND gone IS NULL ORDER BY created LIMIT 1").first<string>('name') : null, device = plain(c.body.device) || 'A device';
  const s = await newSession(c, { account: a.id, device, say: b.by === 'self' ? 'Got back in with a code sent to your email' : `Got back in with a link from ${by ?? 'whoever runs InFlite'}` });
  if (!await sure(db, [used ? must(db, `SELECT 1 FROM (${UNSEEN}) WHERE session = ?4`, ...seen, b.session) : must(db, `SELECT 1 FROM backs b WHERE b.id = ?1 AND ${GOING('b', '?2')}`, b.id, now), must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND gone IS NULL', a.id),
    // (a code is only for someone with no other way in, and they may have made one since it was sent)
    !used && b.by === 'self' && must(db, `SELECT 1 FROM accounts a WHERE a.id = ?1 AND ${PROVED('a')} IS NOT NULL AND ${NO_OTHER('a', '?2')}`, a.id, c.env.RP_ID),
    // (and one that worked at once, as there was nothing here to be seen, is only for someone who still hasn't come. Those alone last an hour)
    !used && b.by === 'owner' && b.expires - b.ready <= HOUR && must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND waiting IS NOT NULL', a.id),
    // (nobody has said where someone brought across is, until now. And if they're going they're to hear of it, which they weren't while they'd never come)
    db.prepare('UPDATE accounts SET waiting = NULL, zone = ?2, leaves_told = NULL WHERE id = ?1 AND waiting IS NOT NULL').bind(a.id, zone),
    // (the ten minutes are from when it was first used, however often it's asked)
    ...(used ? endSessions(db, a.id, 'id = ?2', b.session) : []), ...s.statements, db.prepare('UPDATE backs SET used = COALESCE(used, ?2), session = ?3, again = ?4 WHERE id = ?1').bind(b.id, now, s.id, again)])) return null;
  c.cookie(s.cookie); warn(c, a.id, 'New sign-in', `${whereabouts(device, c.place)}. If it wasn’t you, open this and choose This wasn’t me.`);
  return { me: await meOf(c.env, await accountOf(db, a.id), s.fresh), ...await lockedOf(db, a.id) };
}

export const back: Pick<Handlers<'identity', Env>, 'signin.code' | 'signin.back' | 'signin.stop' | 'identity.help'> = {
  /** The same is done and said whoever's address it is, or nobody's: only a letter to that address says any more, and the front door sends it after this has been answered. */
  async 'signin.code'(c: C<'signin.code'>) {
    const db = c.env.DB, now = c.now.getTime(), expires = now + CODE;
    const found = await db.prepare(`SELECT a.* FROM accounts a WHERE lower(a.email) = ?1 AND a.gone IS NULL AND ${PROVED('a')} IS NOT NULL AND ${NO_OTHER('a', '?2')} ORDER BY a.used DESC, a.created LIMIT 1`).bind(c.body.email.toLowerCase(), c.env.RP_ID).first<Account>();
    const m = await makeBack(db, { account: found?.id ?? null, by: 'self', code: digits(), now, ready: now, expires }), a = await m.row.first<string>('account') && found;
    if (a) tellOf(c, a, m, 'Someone’s asking to get into your account', 'A code was sent to your email address. If you didn’t ask for it, open this and stop it.');
    return { id: m.id, expires: iso(expires), ...(a ? { post: { to: a.email!, kind: 'back-code' as const, values: { code: m.code } } } : {}) };
  },
  async 'signin.back'(c: C<'signin.back'>) {
    const db = c.env.DB, now = c.now.getTime(), id = c.params.id, zone = zoned(c.body.zone);
    // (what only the page that's asking knows, if it says. Its answer may have been lost on the way: then the same asked again ends the sign-in that nobody has, and makes another)
    const again = c.key && await hashText(`${id}.${c.key}`), hash = await hashText(`${id}.${c.body.code.trim()}`), seen = [id, now - AGAIN, c.actor?.access ?? ''];
    const unseen = async () => { const b = again ? await db.prepare(UNSEEN).bind(...seen).first<Back>() : null; return b && same(b.again!, again as string) ? b : null; };
    // (a try is counted before it's looked at, so many at once are still only five. A link is far too long to guess, and whoever could only stop it can't use it up)
    const first = await db.prepare(`UPDATE backs AS b SET tries = tries + (b.by = 'self') WHERE b.id = ?1 AND b.by IN ('self', 'owner') AND (b.by = 'owner' OR b.tries < ${TRIES}) AND ${GOING('b', '?2')} RETURNING *`).bind(id, now).first<Back>();
    for (let b = first ?? await unseen(), tries = 0; ; b = await unseen(), tries++) {
      if (!b?.account || !same(b.hash, hash) || tries > 2) throw new Refused('not_found', /^\s*\d{6}\s*$/.test(c.body.code) ? WRONG : OVER, { field: 'code' });
      const done = await letIn(c, b, zone, again, seen); if (done) return done;
      // (it was used meanwhile. If that was the same page asking twice, the later is the one it'll hear)
    }
  },
  /** From the email, or a notification. It answers the same whatever came of it. */
  async 'signin.stop'(c: C<'signin.stop'>) {
    const b = await c.env.DB.prepare('SELECT * FROM backs WHERE id = ?').bind(c.params.id).first<Back>(); if (b?.account && b.stop && same(b.stop, await hashText(c.body.stop))) await stopBack(c, b, 'email'); return ok;
  },
  /** Asked for by the owner, who's just confirmed it's them. With an address that's proved it goes there, and they never see it. */
  async 'identity.help'(c: C<'identity.help'>) {
    const db = c.env.DB, now = c.now.getTime(), owner = await accountOf(db, c.actor.account); if (owner.role !== 'owner') throw new Refused('not_allowed'); const a = await other(db, c.body.account) as Waiting;
    const proved = provedOf(a), lately = await usedSince(db, a, now - LATELY), nothing = c.body.bare && !!a.waiting && !lately;
    const hold = proved ? lately ? DAY : 0 : nothing ? 0 : lately ? DAY : 3 * DAY, ready = now + hold, expires = ready + (proved || !nothing ? DAY : HOUR), when = whenFor(ready, a.zone), starts = hold ? `starts working on ${when}` : 'works now';
    const m = await makeBack(db, { account: a.id, by: 'owner', code: secret(), now, ready, expires });
    if (!await sure(db, [
      must(db, "SELECT 1 FROM accounts a WHERE a.id = ?1 AND a.role <> 'owner' AND a.gone IS NULL AND (?2 = 0 OR a.waiting IS NOT NULL)", a.id, Number(nothing)), must(db, `SELECT 1 WHERE NOT EXISTS (${STOPPED})`, a.id, now - DAY),
      // (a new one takes the place of the last, which goes on being something that can be stopped)
      db.prepare("DELETE FROM notices WHERE account = ?1 AND tag IN (SELECT 'soon-' || id FROM backs WHERE account = ?1 AND by = 'owner')").bind(a.id), db.prepare("UPDATE backs AS b SET hash = '', expires = MAX(expires, ?3) WHERE account = ?1 AND by = 'owner' AND used IS NULL AND stopped IS NULL AND expires > ?2").bind(a.id, now, expires),
      m.row, ...acted(db, now, a, proved ? `Emailed ${a.name} a way back in` : `Made a link for ${a.name} to get back in`, `${owner.name} made a way back in for you`),
      hold > 0 && notice(db, a.id, 'In an hour, someone can get into your account', `${owner.name} made a way in. If you didn’t ask for it, stop it here, or from the first notification about it.`, { at: ready - HOUR, tag: soonOf(m.id) }),
    ])) throw !await db.prepare(STOPPED).bind(a.id, now - DAY).first() ? NOT_NOW() : new Refused('cannot', `${a.name} stopped this. Ask them before you make another.`, { field: 'stopped' });
    const devices = await devicesOf(db, a.id, now); tellOf(c, a, m, `${owner.name} made a way into your account`, `It ${starts}. If you didn’t ask for it, open this and stop it.`); c.touch(owner.id, 'account');
    const link = `${m.id}.${m.code}`, values = { stop: `${m.id}.${m.stop}`, ready: iso(ready), expires: iso(expires), zone: a.zone, ...(hold ? { held: 'yes' } : {}) };
    return { sent: proved, ...(proved ? {} : { url: `${homeOf(c.env, c.origin)}/welcome/back#${link}` }), ready: iso(ready), expires: iso(expires), told: devices + Number(!!a.email), ...(a.email ? { post: { to: a.email, kind: proved ? 'back-link' as const : 'back-made' as const, values: { ...values, ...(proved ? { code: link } : {}) } } } : {}) };
  },
};
