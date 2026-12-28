// Changing the address someone signs in and is written to by: a code goes to the new one, and the old one is told, with a
// way back for seven days. And how anyone here may be reached.
import { Refused } from '@inflite/contract';
import { hashText, iso, secret } from '@inflite/server';
import { missent } from './back.ts';
import { DAY, MIN, type C } from './env.ts';
import { toRenew } from './keys.ts';
import { afterEnding, endOlder } from './signin.ts';
import { accountOf, endAsked, endSessions, meOf, must, noted, OPENS, parsed, PROVED, provedOf, sure, warn, type Account, type MeOut, type Post } from './store.ts';

const TRIES = 5, SENT = 5, LASTS = 30 * MIN, BACK = 7 * DAY;
const OVER = 'That code can’t be used any more. Send another.', no = (message: string) => new Refused('cannot', message, { field: 'code' });
const hashOf = (account: string, code: string) => hashText(`${account}:${code}`);
/** Six digits, each as likely as the next. */
function sixDigits() { for (;;) { const x = crypto.getRandomValues(new Uint32Array(1))[0]!; if (x < 4294e6) return String(x % 1e6).padStart(6, '0'); } }
/** ?1 is the address of an account here that isn't ?2, and that one has proved it. (One somebody only wrote down keeps nobody from their own) */
const ELSEWHERE = `SELECT 1 FROM accounts o WHERE lower(o.email) = lower(?1) AND ${PROVED('o')} IS NOT NULL AND o.id <> ?2 AND o.gone IS NULL`;
const elsewhere = async (db: D1Database, email: string, account: string) => !!await db.prepare(ELSEWHERE).bind(email, account).first();
const CLEAR = 'UPDATE email_changes SET email = NULL, code = NULL, tries = 0, expires = 0 WHERE account = ?';
/** A way in that account ?1 had before ?3: a passkey for this address, ?2, a recovery key, or the older InFlite. */
const BEFORE = `SELECT 1 FROM accounts a WHERE a.id = ?1 AND ((a.gen1 IS NOT NULL AND a.gen1_made = 0 AND a.gen1_shut = 0 AND a.gen1_gone IS NULL)
  OR EXISTS (SELECT 1 FROM passkeys p WHERE p.account = a.id AND p.rp = ?2 AND p.created < ?3) OR EXISTS (SELECT 1 FROM wraps w WHERE w.account = a.id AND w.kind = 'recovery' AND w.proof IS NOT NULL AND w.created < ?3))`;
/** Something ?1 had before ?2 opens the account key. */
const OPENED = `EXISTS (SELECT 1 FROM wraps w WHERE w.account = ?1 AND w.created < ?2 AND ${OPENS})`;

export const email = {
  /** Answered as though a code was sent, whoever has that address: only the email says that it's another account's. */
  async 'email.change'(c: C<'email.change'>) {
    const db = c.env.DB, now = c.now.getTime(), a = await accountOf(db, c.actor.account), to = c.body.email.trim(), expires = now + LASTS; if (provedOf(a)?.toLowerCase() === to.toLowerCase()) throw new Refused('cannot', 'That’s already your address.', { field: 'email' });
    // (then nothing opens it: what's kept is the hash of something nobody was sent)
    const code = sixDigits(), taken = await elsewhere(db, to, a.id), hash = await hashOf(a.id, taken ? secret() : code);
    const row = await db.prepare(`INSERT INTO email_changes (account, email, code, tries, expires, sent, day) VALUES (?1, ?2, ?3, 0, ?4, 1, ?5) ON CONFLICT (account) DO UPDATE SET email = ?2, code = ?3, tries = 0, expires = ?4, sent = CASE WHEN day <= ?5 - ${DAY} THEN 1 ELSE sent + 1 END, day = CASE WHEN day <= ?5 - ${DAY} THEN ?5 ELSE day END WHERE sent < ${SENT} OR day <= ?5 - ${DAY} RETURNING 1`).bind(a.id, to, hash, expires, now).first();
    if (!row) { const day = await db.prepare('SELECT day FROM email_changes WHERE account = ?').bind(a.id).first<number>('day') ?? now; throw new Refused('slow_down', 'That’s five codes in a day. Try again tomorrow.', { retry: Math.max(60, Math.ceil((day + DAY - now) / 1000)) }); }
    const post: Post = { to, kind: 'email-code', values: taken ? { taken: 'yes' } : { code } }; return { to, expires: iso(expires), post };
  },
  async 'email.confirm'(c: C<'email.confirm'>): Promise<MeOut & { post?: Post }> {
    const db = c.env.DB, now = c.now.getTime(), a = await accountOf(db, c.actor.account);
    // (a try is counted before it's looked at, so that many at once are still five)
    const w = await db.prepare(`UPDATE email_changes SET tries = tries + 1 WHERE account = ?1 AND code IS NOT NULL AND expires > ?2 AND tries < ${TRIES} RETURNING email, code, tries`).bind(a.id, now).first<{ email: string; code: string; tries: number }>(); if (!w) throw no(OVER);
    const left = TRIES - w.tries; if (w.code !== await hashOf(a.id, c.body.code)) throw no(left ? `That isn’t the code. ${left === 1 ? '1 try' : `${left} tries`} left.` : OVER);
    const old = provedOf(a);
    // (putting back one it was changed from gives the address in between, which may be an intruder's, no link that would bring it back)
    const back = old && !await db.prepare('SELECT 1 FROM email_undos WHERE account = ?1 AND expires > ?2 AND lower(email) = lower(?3)').bind(a.id, now, w.email).first() ? secret(24) : null;
    if (!await sure(db, [
      must(db, 'SELECT 1 FROM email_changes WHERE account = ?1 AND code = ?2', a.id, w.code), must(db, `SELECT 1 WHERE NOT EXISTS (${ELSEWHERE})`, w.email, a.id), must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND email IS ?2 AND gone IS NULL', a.id, a.email),
      db.prepare('UPDATE accounts SET email = ?2, email_own = 1 WHERE id = ?1').bind(a.id, w.email), db.prepare(CLEAR).bind(a.id), noted(db, a.id, old ? 'Changed your email address' : 'Added your email address', c.place, now),
      back !== null && db.prepare('INSERT INTO email_undos (hash, account, email, at, expires) VALUES (?, ?, ?, ?, ?)').bind(await hashText(back), a.id, old, now, now + BACK),
    ])) throw await elsewhere(db, w.email, a.id) ? new Refused('cannot', 'That address is on another InFlite account now. Use a different one.', { field: 'email' }) : no(OVER);
    warn(c, a.id, old ? 'Your email address was changed' : 'An email address was added', 'If that wasn’t you, open this and choose This wasn’t me.');
    return { ...await meOf(c.env, await accountOf(db, a.id), c.actor.fresh), ...(old && back ? { post: { to: old, kind: 'email-changed' as const, values: { code: back } } } : {}) };
  },
  /** The row stays, with nothing in it, so that a day's five codes are still five. */
  async 'email.cancel'(c: C<'email.cancel'>) { await c.env.DB.prepare(CLEAR).bind(c.actor.account).run(); return { ok: true as const }; },
  /** Whoever has the address that was changed, signed in or not: if they didn't change it, somebody else was in. So everything that's in, or on its way
   *  in, is ended, and what was added since then to get in with goes, unless it's all there is. */
  async 'email.undo'(c: C<'email.undo'>) {
    const db = c.env.DB, now = c.now.getTime(), hash = await hashText(c.body.code), u = await db.prepare('SELECT * FROM email_undos WHERE hash = ? AND expires > ?').bind(hash, now).first<{ account: string; email: string; at: number }>(); if (!u) return { email: null };
    const a = await db.prepare('SELECT * FROM accounts WHERE id = ? AND gone IS NULL').bind(u.account).first<Account>(); if (!a) return { email: null }; const kept = a.leaves !== null && !a.leaves_by;
    const before = !!await db.prepare(BEFORE).bind(a.id, c.env.RP_ID, u.at).first(), since = (sql: string) => db.prepare(sql).bind(a.id, u.at);
    const had = (await since(`SELECT COUNT(CASE WHEN kind = 'recovery' AND proof IS NOT NULL THEN 1 END) AS keys, COUNT(CASE WHEN kind = 'trusted' AND ${OPENED} THEN 1 END) AS people FROM wraps WHERE account = ?1 AND created >= ?2`).first<{ keys: number; people: number }>())!;
    if (!await sure(db, [
      must(db, 'SELECT 1 FROM email_undos WHERE hash = ?1', hash), must(db, `SELECT 1 WHERE NOT EXISTS (${ELSEWHERE})`, u.email, a.id), must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND gone IS NULL', a.id), before && must(db, BEFORE, a.id, c.env.RP_ID, u.at),
      // (nobody who's leaving can change their address, so if it's to be deleted that was asked for since, by whoever changed it. Not if whoever runs InFlite removed it: only they can keep it)
      db.prepare('UPDATE accounts SET email = ?2, email_own = 1 WHERE id = ?1').bind(a.id, u.email), db.prepare('UPDATE accounts SET leaves = NULL, leaves_told = NULL WHERE id = ? AND leaves_by IS NULL').bind(a.id), db.prepare("DELETE FROM notices WHERE account = ? AND tag = 'leaving' AND account IN (SELECT id FROM accounts WHERE leaves IS NULL)").bind(a.id), db.prepare(CLEAR).bind(a.id),
      // (and the way back from any change after this one, or whoever made it could undo this. One from before it is somebody else's to use)
      since('DELETE FROM email_undos WHERE account = ?1 AND at >= ?2'),
      // (nor does anyone they'd have let in to what's shared here come in)
      since('DELETE FROM invites WHERE by = ?1 AND used IS NULL AND created >= ?2'),
      ...endSessions(db, a.id, '1 = 1'), db.prepare('DELETE FROM tokens WHERE account = ?').bind(a.id), db.prepare('DELETE FROM apps WHERE account = ?').bind(a.id), endAsked(db, a.id), ...missent(db, a.id, u.at), ...(a.gen1_made ? [] : endOlder(db, a, now)), toRenew(db, a.id),
      ...(before ? [
        since("UPDATE recoveries SET state = 'refused', wrap = NULL WHERE account = ?1 AND state IN ('answered', 'ready') AND via IN (SELECT id FROM wraps WHERE account = ?1 AND kind IN ('recovery', 'trusted') AND created >= ?2)"),
        // (a copy goes too if something from before opens the account key. If not it stays, or what's sealed is lost for good. A recovery key's own still opens it, but lets nobody in)
        since(`DELETE FROM wraps WHERE account = ?1 AND (kind = 'trusted' AND created >= ?2 OR kind = 'passkey' AND whose IN (SELECT id FROM passkeys WHERE account = ?1 AND created >= ?2)) AND ${OPENED}`), since("UPDATE wraps SET proof = NULL WHERE account = ?1 AND kind = 'recovery' AND created >= ?2"),
        since('INSERT OR IGNORE INTO removed (id, account) SELECT id, account FROM passkeys WHERE account = ?1 AND created >= ?2 AND (carried = 1 OR EXISTS (SELECT 1 FROM accounts a WHERE a.id = ?1 AND a.gen1 IS NOT NULL))'), since('DELETE FROM passkeys WHERE account = ?1 AND created >= ?2'),
        had.keys > 0 && noted(db, a.id, 'Your recovery key was cancelled. Make a new one', null, now), had.people > 0 && noted(db, a.id, 'Whoever was chosen since then can’t help you back in', null, now),
      ] : []),
      kept && noted(db, a.id, 'Kept your account', c.place, now), noted(db, a.id, 'Put your old email address back, and signed out everywhere', c.place, now),
    ])) { if (await elsewhere(db, u.email, a.id)) throw new Refused('cannot', 'That address is on another InFlite account now, so it can’t be put back.', { field: 'code' }); return { email: null }; }
    await afterEnding(c, a); warn(c, a.id, 'Your old email address was put back', `Everything was signed out${kept ? ', and your account won’t be deleted' : ''}. Sign in, then look at what can get in.`);
    // (whose streams and apps the front door is to end, and since when what's been connected, as nobody need be signed in to do this. It isn't shown)
    return { email: u.email, ...{ signedOut: a.id, since: iso(u.at) } };
  },
  /** One that's leaving too, and one that's being removed, since that's when they're told that it's gone. (Whoever has never come doesn't know there's an account here, so no letter about it is theirs to have) */
  async 'identity.reach'(c: C<'identity.reach'>) {
    const db = c.env.DB, a = await db.prepare('SELECT * FROM accounts WHERE id = ?').bind(c.actor.account).first<Account>(); if (!a) throw new Refused('not_found', 'That account isn’t here any more.');
    return { name: a.name, email: a.waiting ? null : provedOf(a), owner: await db.prepare("SELECT id FROM accounts WHERE role = 'owner' AND gone IS NULL ORDER BY created LIMIT 1").first<string>('id'), zone: a.zone, quiet: a.quiet, off: parsed<MeOut['off']>(a.off) ?? [], ride: a.ride };
  },
};
