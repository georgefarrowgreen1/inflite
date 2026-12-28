// Everyone here, for whoever runs InFlite: who they are, how they'd get back in, and nothing of what they have. What's done to
// someone from here is always in their own "Lately" as well as in the owner's list of what they've done.
import { Refused, type PersonRow } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import { DAY, type C, type Env } from './env.ts';
import { connected, payOwed } from './gen1.ts';
import { toRenew } from './keys.ts';
import { ENDED, endOlder } from './signin.ts';
import { accountOf, dayIn, endAsked, endSessions, haveCome, must, noted, OPENS, PROVED, provedOf, sure, type Account } from './store.ts';
import { TOLD } from './sweep.ts';

const ok = { ok: true as const }, LEAVING = 14 * DAY;
const OWNER = () => new Refused('not_allowed', 'That can’t be done to whoever runs InFlite.');
/** Someone the owner may do something to: anyone but whoever runs InFlite. */
export async function other(db: D1Database, id: string): Promise<Account> {
  const a = await accountOf(db, id); if (a.role === 'owner') throw OWNER(); return a;
}
/** Kept in both lists, in the batch that does it. `log`: what the owner did. `say`: the same, to whoever it was done to. */
export const acted = (db: D1Database, now: number, a: Pick<Account, 'id'>, log: string, say: string) => [db.prepare('INSERT INTO owner_log (at, say, about) VALUES (?, ?, ?)').bind(now, log, a.id), noted(db, a.id, say, null, now)];
export const NOT_NOW = () => new Refused('changed_elsewhere', 'Something about them changed at the same moment. Look again, then try once more.');
/** Each change is for an owner who's just shown it's them. */
const about = async (c: { env: Env; actor: { fresh: boolean }; params: { id: string } }) => { if (!c.actor.fresh) throw new Refused('confirm'); await haveCome(c.env.DB).run(); return other(c.env.DB, c.params.id); };
/** The middle of the day `at` was on, where whoever's looking is, and never later than now: a day is all that's said of when anybody was last here. */
export function onDay(at: number, zone: string, now: number): number {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(at), n = (type: string) => Number(p.find((x) => x.type === type)!.value);
  return Math.min(now, Math.floor(at / 1000) * 1000 + ((12 - n('hour')) * 3600 - n('minute') * 60 - n('second')) * 1000);
}

type Row = Account & { waiting: number | null; devices: number; seen: number | null; apps: number; keys: number; recovery: number; trusted: number; proved: number };
export const people: Pick<Handlers<'identity', Env>, 'people.all' | 'people.role' | 'people.end' | 'people.remove' | 'people.keep' | 'people.uninvite'> = {
  async 'people.all'(c: C<'people.all'>) {
    const db = c.env.DB, now = c.now.getTime(), way = (kind: string) => `SELECT COUNT(*) FROM wraps w WHERE w.account = a.id AND w.kind = '${kind}' AND ${OPENS}`;
    const [all, invites, log] = (await db.batch([
      db.prepare(`SELECT a.*, (SELECT COUNT(*) FROM sessions s WHERE s.account = a.id AND s.seen > ?2 AND s.created > ?3) AS devices, (SELECT MAX(seen) FROM sessions s WHERE s.account = a.id) AS seen, (SELECT COUNT(*) FROM apps x WHERE x.account = a.id) AS apps,
        (SELECT COUNT(*) FROM passkeys p WHERE p.account = a.id AND p.rp = ?1) AS keys, (${way('recovery')}) AS recovery, (${way('trusted')}) AS trusted, ${PROVED('a')} IS NOT NULL AS proved FROM accounts a WHERE a.gone IS NULL ORDER BY a.role = 'owner' DESC, a.known, a.id`).bind(c.env.RP_ID, now - 180 * DAY, now - 365 * DAY),
      // (the first of all was made by nobody here, before anyone was: it's the owner's to take back)
      db.prepare('SELECT i.id, i.name, i.role, i.created, i.expires, a.id AS account, a.name AS who FROM invites i LEFT JOIN accounts a ON a.id = i.by WHERE i.used IS NULL AND i.expires > ? AND a.gone IS NULL ORDER BY i.created DESC LIMIT 200').bind(now),
      db.prepare('SELECT at, say FROM owner_log WHERE at > ? ORDER BY at DESC, id DESC LIMIT 200').bind(now - 365 * DAY),
    ])).map((r) => r.results) as unknown as [Row[], { id: string; name: string | null; role: 'member' | 'guest'; created: number; expires: number; account: string | null; who: string | null }[], { at: number; say: string }[]];
    return {
      people: all.map((a): PersonRow => { const used = Math.max(a.used, a.seen ?? 0); return {
        account: a.id, name: a.name, role: a.role, email: a.email, state: a.leaves ? 'leaving' : a.waiting && !used ? 'waiting' : 'here', made: iso(a.created), used: used ? iso(onDay(used, c.actor.zone, now)) : null, devices: a.devices, apps: a.apps,
        back: { passkeys: a.keys, recovery: a.recovery > 0, trusted: a.trusted, email: !!a.proved }, ...(a.leaves ? { leaves: iso(a.leaves) } : {}),
      }; }),
      invites: invites.map((i) => ({ id: i.id, by: { account: i.account ?? c.actor.account, name: i.who ?? c.actor.name }, name: i.name, role: i.role, made: iso(i.created), expires: iso(i.expires) })), log: log.map((l) => ({ at: iso(l.at), say: l.say })),
    };
  },
  /** A guest may have no apps and no keys of their own, so those go. */
  async 'people.role'(c: C<'people.role'>) {
    const db = c.env.DB, a = await about(c), { role } = c.body, now = c.now.getTime(); if (a.role === role) return ok; const was = `a ${role}`;
    if (!await sure(db, [must(db, "SELECT 1 FROM accounts WHERE id = ?1 AND role = ?2 AND gone IS NULL", a.id, a.role), db.prepare('UPDATE accounts SET role = ?, lowered = ? WHERE id = ?').bind(role, Number(role === 'guest'), a.id),
      ...(role === 'guest' ? ['tokens', 'apps'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?`).bind(a.id)) : []), ...acted(db, now, a, `Made ${a.name} ${was}`, `${c.actor.name} made you ${was}`)])) throw NOT_NOW();
    c.touch(a.id, 'account'); c.touch(c.actor.account, 'account'); return ok;
  },
  /** Every device, app and token, and every sign-in with the first generation, since each of those is a way in here. For someone who's never come that's the only InFlite they use, so it's left alone. */
  async 'people.end'(c: C<'people.end'>) {
    const db = c.env.DB, a = await about(c) as Row, now = c.now.getTime(), r = await db.batch<{ id: string }>([...endSessions(db, a.id, '1 = 1'), endAsked(db, a.id), ...(a.gen1_made || a.waiting ? [] : endOlder(db, a, now)), ...['tokens', 'apps'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?`).bind(a.id)), ...acted(db, now, a, `Signed ${a.name} out everywhere`, `${c.actor.name} signed you out everywhere`)]);
    // (it's done for a phone that's lost, as they may do it themselves: they're asked to replace their account key)
    const ended = r[ENDED]!.results.length; if (ended) await toRenew(db, a.id).run();
    if (a.gen1 && connected(c.env)) c.later(payOwed(c.env, a.gen1)); c.touch(a.id, 'account'); c.touch(c.actor.account, 'account'); return { ended };
  },
  /** In fourteen days, as when they ask for it themselves: they can still sign in and take a copy, but only the owner can keep it. */
  async 'people.remove'(c: C<'people.remove'>) {
    const db = c.env.DB, a = await about(c) as Row & { leaves_by: string | null }, now = c.now.getTime(), done = (leaves: number | null) => { c.touch(a.id, 'account'); c.touch(c.actor.account, 'account'); return leaves === null ? null : iso(leaves); };
    if (c.body.now) {
      // (marked as going now, and as told in time, which they never needed: so nobody can sign in to it, and no sweep lets them back in. The front door takes it out of every service, and the nightly sweep does if that stops halfway)
      if (!a.waiting || !await sure(db, [must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND waiting IS NOT NULL AND gone IS NULL', a.id), db.prepare("UPDATE accounts SET gone = ?1, leaves = ?1, leaves_told = ?1 - ?3, leaves_by = 'owner' WHERE id = ?2").bind(now, a.id, TOLD), ...acted(db, now, a, `Removed ${a.name}, who had never come`, `${c.actor.name} removed this account`)])) throw new Refused('cannot', 'They’ve used InFlite, so their account goes in fourteen days. Remove them without “now”.', { field: 'now' });
      return { leaves: done(null) };
    }
    if (a.leaves && a.leaves_by === 'owner') return { leaves: iso(a.leaves) };
    // (going already, because they asked: it goes when they were told it would)
    const leaves = a.leaves ?? now + LEAVING, on = dayIn(a.zone, leaves);
    if (!await sure(db, [must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND gone IS NULL AND leaves IS ?2', a.id, a.leaves), db.prepare("UPDATE accounts SET leaves = ?1, leaves_told = CASE WHEN waiting IS NOT NULL THEN ?3 WHEN leaves IS NULL THEN NULL ELSE leaves_told END, leaves_by = 'owner' WHERE id = ?2").bind(leaves, a.id, now),
      ...['tokens', 'apps'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?`).bind(a.id)), ...acted(db, now, a, `Removed ${a.name}. Their account will be deleted on ${dayIn(c.actor.zone, leaves)}`, `${c.actor.name} removed your account. It will be deleted on ${on}`)])) throw NOT_NOW();
    // (someone who's never come hears nothing, now or two days before it goes, which is what `leaves_told` is for: they don't know there's an account here)
    if (a.waiting) return { leaves: done(leaves) };
    // (anything tagged `leaving` is emailed as well, as something they asked for and can change. They have the letter below instead)
    c.tell({ account: a.id, title: `Your account will be deleted on ${on}`, body: `${c.actor.name} runs this InFlite, and has removed it, with everything in it. Until then you can open it and take a copy.`, url: '/', tag: 'removed', kind: 'account' });
    const to = provedOf(a), at = to ? { to, kind: 'leaving' as const, values: { leaves: iso(leaves), zone: a.zone, by: 'owner' } } : undefined; return { leaves: done(leaves), ...(at ? { post: at } : {}) };
  },
  async 'people.keep'(c: C<'people.keep'>) {
    const db = c.env.DB; if (!c.actor.fresh) throw new Refused('confirm'); const a = await db.prepare('SELECT * FROM accounts WHERE id = ?').bind(c.params.id).first<Row>(), now = c.now.getTime(); if (!a) throw new Refused('not_found', 'That account isn’t here any more.'); if (a.role === 'owner') throw OWNER();
    const late = () => new Refused('cannot', 'Their account is already being deleted, so it can’t be kept.'); if (a.gone) throw late(); if (!a.leaves) return ok;
    if (!await sure(db, [must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND gone IS NULL', a.id), db.prepare('UPDATE accounts SET leaves = NULL, leaves_told = NULL, leaves_by = NULL WHERE id = ?').bind(a.id), db.prepare("DELETE FROM notices WHERE account = ? AND tag = 'leaving'").bind(a.id), ...acted(db, now, a, `Kept ${a.name}, who was leaving`, `${c.actor.name} kept your account`)])) throw late();
    if (!a.waiting) c.tell({ account: a.id, title: 'Your account is staying', body: `${c.actor.name} kept it. Nothing in it has been deleted.`, url: '/', tag: 'access', kind: 'account' }); c.touch(a.id, 'account'); c.touch(c.actor.account, 'account'); return ok;
  },
  async 'people.uninvite'(c: C<'people.uninvite'>) {
    const db = c.env.DB, now = c.now.getTime(); if (!c.actor.fresh) throw new Refused('confirm');
    const over = () => new Refused('not_found', 'That invitation has already been used or taken back.'), i = await db.prepare('SELECT by FROM invites WHERE id = ? AND used IS NULL').bind(c.params.id).first<{ by: string | null }>(); if (!i) throw over();
    const by = i.by && i.by !== c.actor.account ? await db.prepare('SELECT id, name FROM accounts WHERE id = ?').bind(i.by).first<{ id: string; name: string }>() : null;
    if (!await sure(db, [must(db, 'SELECT 1 FROM invites WHERE id = ?1 AND used IS NULL', c.params.id), db.prepare('DELETE FROM invites WHERE id = ? AND used IS NULL').bind(c.params.id), ...(by ? acted(db, now, by, `Took back an invitation from ${by.name}`, `${c.actor.name} took back an invitation you made`) : [db.prepare('INSERT INTO owner_log (at, say, about) VALUES (?, ?, NULL)').bind(now, 'Took back an invitation')])])) throw over();
    if (by) c.touch(by.id, 'account'); c.touch(c.actor.account, 'account'); return ok;
  },
};
