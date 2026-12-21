// What can reach an account, and ending any of it.
import { Refused, type Scope } from '@inflite/contract';
import { hashText, iso, newId, secret } from '@inflite/server';
import { DAY, type C } from './env.ts';
import { checkGen1, connected, owe, payOwed } from './gen1.ts';
import { drop, keys, passkeys } from './keys.ts';
import { endSessions, LEGACY_RP } from './signin.ts';
import { accountOf, dropCookie, must, noted, parsed, plain, sure, usedAt, warn, whereabouts, type PasskeyRow, type Session, type Way } from './store.ts';

const ok = { ok: true as const };
interface Kept { id: string; name: string; scopes: string; created: number; used: number | null; expires?: number }
interface Lock { id: string; kind: 'recovery' | 'trusted' | 'passkey'; whose: string; created: number; name: string | null }
export const access = {
  async 'access.list'(c: C<'access.list'>) {
    const db = c.env.DB, a = c.actor.account, now = c.now.getTime(), q = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(a, ...v);
    const [devices, apps, tokens, own, locks, events] = (await db.batch([
      q('SELECT * FROM sessions WHERE account = ? AND seen > ? AND created > ? ORDER BY seen DESC', now - 180 * DAY, now - 365 * DAY), q('SELECT * FROM apps WHERE account = ? ORDER BY created DESC'), q('SELECT * FROM tokens WHERE account = ? AND expires > ? ORDER BY created DESC', now), q('SELECT * FROM passkeys WHERE account = ? ORDER BY created'),
      q("SELECT w.id, w.kind, w.whose, w.created, a.name FROM wraps w LEFT JOIN accounts a ON a.id = w.whose AND w.kind = 'trusted' WHERE w.account = ? AND w.kind IN ('recovery', 'trusted') ORDER BY w.created"), q('SELECT at, say, place FROM events WHERE account = ? AND at > ? ORDER BY at DESC, rowid DESC LIMIT 50', now - 90 * DAY),
    ])).map((r) => r.results) as unknown as [Session[], Kept[], Kept[], PasskeyRow[], Lock[], { at: number; say: string; place: string | null }[]];
    const all: Way[] = [
      ...devices.map((s) => ({ id: s.id, kind: 'device' as const, name: s.device, ...(s.place ? { detail: `Near ${s.place}` } : {}), created: iso(s.created), used: iso(s.seen), here: s.id === c.actor.access })),
      ...apps.map((s) => ({ id: s.id, kind: 'app' as const, name: s.name, scopes: parsed<Scope[]>(s.scopes) ?? [], created: iso(s.created), ...usedAt(s.used), here: s.id === c.actor.access })),
      ...tokens.map((s) => ({ id: s.id, kind: 'token' as const, name: s.name, detail: `Runs out on ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: c.actor.zone }).format(s.expires)}`, scopes: parsed<Scope[]>(s.scopes) ?? [], created: iso(s.created), ...usedAt(s.used), here: s.id === c.actor.access })),
      ...own.map((p) => ({ id: p.id, kind: 'key' as const, name: p.label ?? 'Passkey', detail: p.rp === LEGACY_RP ? 'Passkey from InFlite’s old address. It can confirm it’s you, but not sign you in here' : 'Passkey', created: iso(p.created), ...usedAt(p.used), here: false })),
      ...locks.map((w) => ({ id: w.id, kind: 'key' as const, name: w.kind === 'recovery' ? 'Recovery key' : w.name ?? 'Someone who’s left', detail: w.kind === 'recovery' ? `Starts ${w.whose.slice(0, 4)}` : 'Can help you back in', created: iso(w.created), here: false })),
    ];
    return { access: all, recent: events.map((e) => ({ at: iso(e.at), say: e.say, where: e.place })) };
  },
  async 'access.end'(c: C<'access.end'>) {
    const db = c.env.DB, a = c.actor.account, id = c.params.id, r = await db.batch<{ id: string; name?: string }>([...endSessions(db, a, 'id = ?2', id), db.prepare('DELETE FROM apps WHERE account = ? AND id = ? RETURNING id, name').bind(a, id), db.prepare('DELETE FROM tokens WHERE account = ? AND id = ? RETURNING id, name').bind(a, id)]);
    if (r[1]!.results.length) { if (id === c.actor.access) c.cookie(dropCookie); c.touch(a, 'account'); return ok; }
    const gone = r[2]!.results[0] ?? r[3]!.results[0]; if (gone) { await noted(db, a, `Ended access for ${gone.name}`, c.place, c.now.getTime()).run(); c.touch(a, 'account'); return ok; }
    // (a key is a way back in, so taking one away is for someone who's just shown it's them)
    if (!c.actor.fresh) throw new Refused(c.actor.via === 'session' ? 'confirm' : 'not_found');
    return await db.prepare('SELECT 1 FROM passkeys WHERE account = ? AND id = ?').bind(a, id).first() ? passkeys['passkey.remove'](c) : keys['keys.unwrap'](c);
  },
  /** Everything but this device goes. Keys: just after confirming it's them, all but the passkey they confirmed with; if
   *  not, only what's been added since they signed in here, so that a borrowed screen can't lock someone out of their own account. */
  async 'access.notme'(c: C<'access.notme'>) {
    const db = c.env.DB, now = c.now.getTime(), a = await accountOf(db, c.actor.account), here = await db.prepare('SELECT * FROM sessions WHERE id = ? AND account = ?').bind(c.actor.access, a.id).first<Session>(); if (!here) throw new Refused('signed_out');
    const { results: own } = await db.prepare('SELECT * FROM passkeys WHERE account = ?').bind(a.id).all<PasskeyRow & { by: string | null }>(), { results: ways } = await db.prepare("SELECT id, kind, whose, created FROM wraps WHERE account = ? AND kind IN ('recovery', 'trusted', 'passkey') ORDER BY created").bind(a.id).all<Lock>();
    const since = (t: number) => t > here.created, all = c.actor.fresh && !!here.passkey && own.some((p) => p.id === here.passkey);
    const bad = own.filter((p) => p.id !== here.passkey && (all || (since(p.created) && p.by !== here.id))), left = own.filter((p) => !bad.includes(p));
    if (bad.length && !left.some((p) => p.rp === c.env.RP_ID) && (!a.gen1 || a.gen1_made)) throw new Refused('confirm');
    const lost = ways.filter((w) => w.kind === 'passkey' ? bad.some((p) => p.id === w.whose) : all || since(w.created));
    // (something has to be left that opens the account key, or what it locks is lost for good: the oldest, which is the likeliest to be theirs)
    if (lost.length === ways.length) { const keep = lost.find((w) => w.kind === 'recovery') ?? lost.find((w) => w.kind === 'trusted') ?? lost[0]; if (keep) lost.splice(lost.indexOf(keep), 1); }
    const r = await db.batch([
      ...endSessions(db, a.id, 'id <> ?2', here.id), db.prepare('DELETE FROM tokens WHERE account = ? RETURNING id').bind(a.id), db.prepare('DELETE FROM apps WHERE account = ? RETURNING id').bind(a.id),
      db.prepare('DELETE FROM invites WHERE by = ? AND used IS NULL').bind(a.id), db.prepare('DELETE FROM ceremonies WHERE account = ?').bind(a.id), db.prepare("DELETE FROM qr WHERE account = ? AND state <> 'done'").bind(a.id), db.prepare('DELETE FROM recoveries WHERE account = ?').bind(a.id),
      db.prepare("UPDATE recoveries SET no = json_insert(no, '$[#]', ?1) WHERE state = 'waiting' AND who IN (?1, ?2, lower(?3))").bind(a.id, a.known, a.email ?? a.known),
      ...lost.map((w) => db.prepare('DELETE FROM wraps WHERE account = ? AND id = ?').bind(a.id, w.id)), ...bad.flatMap((p) => drop(db, a.id, p.id, false)),
      noted(db, a.id, `Ended everything but ${here.device}`, c.place, now), ...(lost.some((w) => w.kind === 'recovery') ? [noted(db, a.id, 'Your recovery key was cancelled. Make a new one', null, now)] : []),
      ...(a.gen1 ? [owe(db, a.gen1, 'end-all'), db.prepare('UPDATE accounts SET gen1_kept = NULL, gen1_checked = 0 WHERE id = ?').bind(a.id)] : []),
    ]);
    // (the first generation is told before it's asked for a new sign-in, or the new one would go too)
    if (a.gen1 && connected(c.env)) { await payOwed(c.env, a.gen1); await checkGen1(c.env, a.id, { now: true, entering: true }); }
    warn(c, a.id, 'You ended everything else', `Only ${whereabouts(here.device, here.place)} is signed in now.${lost.some((w) => w.kind === 'recovery') ? ' Make a new recovery key next.' : ''}`);
    return { ended: r[1]!.results.length + r[2]!.results.length + r[3]!.results.length + bad.length + lost.filter((w) => w.kind !== 'passkey').length };
  },
  async 'token.make'(c: C<'token.make'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), id = newId('tok'), token = `if2_${secret()}`, expires = now + b.days * DAY, name = plain(b.name); if (!name) throw new Refused('bad_request', 'Give it a name.', { field: 'name' });
    if (!await sure(db, [
      must(db, 'SELECT 1 WHERE (SELECT COUNT(*) FROM tokens WHERE account = ?1 AND expires > ?2) < 50', c.actor.account, now),
      db.prepare('INSERT INTO tokens (id, hash, account, name, scopes, created, expires) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, await hashText(token), c.actor.account, name, JSON.stringify([...new Set(b.scopes)]), now, expires), noted(db, c.actor.account, `Made a token called ${name}`, c.place, now),
    ])) throw new Refused('cannot', 'You have 50 tokens. End one first.');
    warn(c, c.actor.account, 'A token was made', `It’s called ${name}. If that wasn’t you, open this and choose This wasn’t me.`); return { id, token, expires: iso(expires) };
  },
  async 'app.grant'(c: C<'app.grant'>) {
    const b = c.body, db = c.env.DB, a = await accountOf(db, c.actor.account), id = newId('app'), name = plain(b.name) || 'An app', now = c.now.getTime(); if (b.grant.length < 32) throw new Refused('bad_request');
    await db.batch([db.prepare('INSERT INTO apps (id, hash, account, name, scopes, created) VALUES (?, ?, ?, ?, ?, ?)').bind(id, await hashText(b.grant), a.id, name, JSON.stringify([...new Set(b.scopes)]), now), noted(db, a.id, `Let ${name} in`, c.place, now)]);
    warn(c, a.id, 'An app was let in', `${name} can now reach your account. If that wasn’t you, open this and choose This wasn’t me.`); return { access: id };
  },
};
