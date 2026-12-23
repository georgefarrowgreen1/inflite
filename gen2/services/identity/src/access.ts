// What can reach an account, and ending any of it.
import { Refused, type Scope } from '@inflite/contract';
import { hashText, iso, newId, notYet, secret } from '@inflite/server';
import { DAY, type C } from './env.ts';
import { drop, keys, passkeys, toRenew } from './keys.ts';
import { VIA } from './recover.ts';
import { afterEnding, ENDED, endOlder, LEGACY_RP } from './signin.ts';
import { accountOf, dropCookie, endSessions, must, noted, OPENS, parsed, plain, sure, surely, usedAt, warn, whereabouts, type PasskeyRow, type Session, type Way } from './store.ts';

const ok = { ok: true as const };
interface Kept { id: string; name: string; scopes: string; created: number; used: number | null; expires?: number }
interface Lock { id: string; kind: 'recovery' | 'trusted' | 'passkey'; whose: string; created: number; name: string | null; changed?: number; left?: number }
/** The way in from the first generation, in the list. */
const OLDER = 'gen1';
/** How many lines of one kind are listed. */
const FEW = 5;
export const access = {
  async 'access.list'(c: C<'access.list'>) {
    const db = c.env.DB, a = c.actor.account, now = c.now.getTime(), q = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(a, ...v);
    const me = await accountOf(db, a), [devices, apps, tokens, own, locks, events, held] = (await db.batch([
      q('SELECT * FROM sessions WHERE account = ? AND seen > ? AND created > ? ORDER BY seen DESC', now - 180 * DAY, now - 365 * DAY), q('SELECT * FROM apps WHERE account = ? ORDER BY created DESC'), q('SELECT * FROM tokens WHERE account = ? AND expires > ? ORDER BY created DESC', now), q('SELECT * FROM passkeys WHERE account = ? ORDER BY created'),
      q(`SELECT w.id, w.kind, w.whose, w.created, a.name, w.pub <> a.box AS changed FROM wraps w LEFT JOIN accounts a ON a.id = w.whose AND w.kind = 'trusted' WHERE w.account = ? AND w.kind IN ('recovery', 'trusted') AND ${OPENS} ORDER BY w.created`), // (what can be done over and over never pushes out the rest)
      q(`SELECT at, say, place FROM (SELECT rowid AS n, at, say, place, kind, ROW_NUMBER() OVER (PARTITION BY kind ORDER BY at DESC, rowid DESC) AS nth FROM events WHERE account = ? AND at > ?) WHERE kind IS NULL OR nth <= ${FEW} ORDER BY at DESC, n DESC LIMIT 50`, now - 90 * DAY),
      q(`SELECT r.id, r.place, r.helped AS at, r.ready, h.name FROM recoveries r JOIN accounts h ON h.id = r.helper WHERE r.account = ? AND r.state = 'ready' AND r.expires > ? AND ${VIA}`, now),
    ])).map((r) => r.results) as unknown as [Session[], Kept[], Kept[], PasskeyRow[], Lock[], { at: number; say: string; place: string | null }[], { id: string; place: string | null; ready: number; at: number; name: string }[]];
    const all: Way[] = [
      ...devices.map((s) => ({ id: s.id, kind: 'device' as const, name: s.device, ...(s.place ? { detail: `Near ${s.place}` } : {}), created: iso(s.created), used: iso(s.seen), here: s.id === c.actor.access })),
      ...apps.map((s) => ({ id: s.id, kind: 'app' as const, name: s.name, scopes: parsed<Scope[]>(s.scopes) ?? [], created: iso(s.created), ...usedAt(s.used), here: s.id === c.actor.access })),
      ...tokens.map((s) => ({ id: s.id, kind: 'token' as const, name: s.name, detail: `Runs out on ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: c.actor.zone }).format(s.expires)}`, scopes: parsed<Scope[]>(s.scopes) ?? [], created: iso(s.created), ...usedAt(s.used), here: s.id === c.actor.access })),
      ...own.map((p) => ({ id: p.id, kind: 'key' as const, name: p.label ?? 'Passkey', detail: p.rp === LEGACY_RP ? 'Passkey from InFlite’s old address. It can confirm it’s you, but not sign you in here' : 'Passkey', created: iso(p.created), ...usedAt(p.used), here: false })),
      ...locks.map((w) => ({ id: w.id, kind: 'key' as const, name: w.kind === 'recovery' ? 'Recovery key' : w.name ?? 'Someone who’s left', detail: w.kind === 'recovery' ? `Starts ${w.whose.slice(0, 4)}` : w.changed ? 'Has a new key. Choose them again' : 'Can help you back in', created: iso(w.created), ...(w.kind === 'trusted' ? { account: w.whose } : {}), here: false })),
      ...(me.gen1 && !me.gen1_made && !me.gen1_gone ? [{ id: OLDER, kind: 'key' as const, name: 'The older InFlite', detail: me.gen1_shut ? 'Shut. Signing in there doesn’t let anyone in here' : 'Whoever signs in there can get in here', created: iso(me.created), here: false, off: !!me.gen1_shut }] : []),
    ];
    return { access: all, recent: events.map((e) => ({ at: iso(e.at), say: e.say, where: e.place })), held: held.map((r) => ({ id: r.id, by: r.name, where: r.place, at: iso(r.at), from: iso(r.ready) })) };
  },
  async 'access.end'(c: C<'access.end'>) {
    const db = c.env.DB, a = c.actor.account, id = c.params.id; if (id === OLDER) return shutOlder(c, true);
    const r = await db.batch<{ id: string; name?: string }>([...endSessions(db, a, 'id = ?2', id), db.prepare('DELETE FROM apps WHERE account = ? AND id = ? RETURNING id, name').bind(a, id), db.prepare('DELETE FROM tokens WHERE account = ? AND id = ? RETURNING id, name').bind(a, id)]);
    // (nor can it carry on from the older InFlite, until someone signs in there again)
    if (r[ENDED]!.results.length) { if (id === c.actor.access) c.cookie(dropCookie); else await db.batch([toRenew(db, a), db.prepare('UPDATE accounts SET gen1_since = ? WHERE id = ?').bind(c.now.getTime(), a)]); c.touch(a, 'account'); return ok; }
    const gone = r[ENDED + 1]!.results[0] ?? r[ENDED + 2]!.results[0]; if (gone) { await noted(db, a, `Ended access for ${gone.name}`, c.place, c.now.getTime()).run(); c.touch(a, 'account'); return ok; }
    // (a key is a way back in, so taking one away is for someone who's just shown it's them)
    if (!c.actor.fresh) throw new Refused(c.actor.via === 'session' ? 'confirm' : 'not_found');
    return await db.prepare('SELECT 1 FROM passkeys WHERE account = ? AND id = ?').bind(a, id).first() ? passkeys['passkey.remove'](c) : keys['keys.unwrap'](c);
  },
  /** Whether signing in to the first generation lets someone in here. Shut, only a passkey of this account's or a way back in does. */
  async 'access.older'(c: C<'access.older'>) { return shutOlder(c, !c.body.open); },
  /** Everything but this device goes. Keys go only just after confirming it's them, all but the passkey they confirmed with. If
   *  they haven't, nobody's way back in is touched, begun or not. */
  async 'access.notme'(c: C<'access.notme'>) {
    for (let tries = 0; tries < 4; tries++) { const done = await onlyThis(c); if (done) return done; } throw new Refused('changed_elsewhere', 'Something was changed on another device at the same moment. Try again.');
  },
  async 'token.make'(c: C<'token.make'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), id = newId('tok'), token = `if2_${secret()}`, expires = now + b.days * DAY, name = plain(b.name); if (!name) throw new Refused('bad_request', 'Give it a name.', { field: 'name' });
    // (one that ends with this device belongs to its sign-in, which has to be there still)
    const session = b.here ? c.actor.access : null, signed = () => db.prepare('SELECT 1 FROM sessions WHERE id = ? AND account = ?').bind(session, c.actor.account).first();
    if (!await sure(db, [
      ...(session ? [must(db, 'SELECT 1 FROM sessions WHERE id = ?1 AND account = ?2', session, c.actor.account)] : []), must(db, 'SELECT 1 WHERE (SELECT COUNT(*) FROM tokens WHERE account = ?1 AND expires > ?2) < 50', c.actor.account, now),
      db.prepare('INSERT INTO tokens (id, hash, account, name, scopes, created, expires, session) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, await hashText(token), c.actor.account, name, JSON.stringify([...new Set(b.scopes)]), now, expires, session), noted(db, c.actor.account, `Made a token called ${name}`, c.place, now),
    ])) throw session && !await signed() ? new Refused('signed_out') : new Refused('cannot', 'You have 50 tokens. End one first.');
    // (one that ends with this device can do nothing its own sign-in couldn't, so it's only listed)
    if (session) c.touch(c.actor.account, 'account'); else warn(c, c.actor.account, 'A token was made', `It’s called ${name}. If that wasn’t you, open this and choose This wasn’t me.`); return { id, token, expires: iso(expires) };
  },
  async 'app.grant'(c: C<'app.grant'>) {
    const b = c.body, db = c.env.DB, a = await accountOf(db, c.actor.account), id = newId('app'), name = plain(b.name) || 'An app', now = c.now.getTime(); if (b.grant.length < 32) throw new Refused('bad_request');
    await db.batch([db.prepare('INSERT INTO apps (id, hash, account, name, scopes, created) VALUES (?, ?, ?, ?, ?, ?)').bind(id, await hashText(b.grant), a.id, name, JSON.stringify([...new Set(b.scopes)]), now), noted(db, a.id, `Let ${name} in`, c.place, now)]);
    warn(c, a.id, 'An app was let in', `${name} can now reach your account. If that wasn’t you, open this and choose This wasn’t me.`); return { access: id };
  },
  'access.used': notYet,
};
/** Only once there's a passkey that signs in here by itself, or they'd be shutting themselves out. */
async function shutOlder(c: C<'access.older'> | C<'access.end'>, shut: boolean) {
  if (!c.actor.fresh) throw new Refused(c.actor.via === 'session' ? 'confirm' : 'not_found'); const db = c.env.DB, a = await accountOf(db, c.actor.account), now = c.now.getTime(); if (!a.gen1 || a.gen1_made || a.gen1_gone) throw new Refused('not_found', 'This account isn’t joined to the older InFlite.');
  if (shut && !await sure(db, [
    must(db, 'SELECT 1 FROM passkeys WHERE account = ?1 AND rp = ?2', a.id, c.env.RP_ID), db.prepare('UPDATE accounts SET gen1_shut = 1 WHERE id = ?').bind(a.id), db.prepare('UPDATE passkeys SET carried = 0 WHERE account = ? AND rp = ?').bind(a.id, c.env.RP_ID),
    noted(db, a.id, 'Shut the way in from the older InFlite', c.place, now),
  ])) throw new Refused('cannot', 'Add a passkey here first. Without one, the older InFlite is your only way in.');
  if (!shut) await db.batch([db.prepare('UPDATE accounts SET gen1_shut = 0, gone_seen = NULL WHERE id = ?').bind(a.id), noted(db, a.id, 'Opened the way in from the older InFlite', c.place, now)]);
  warn(c, a.id, shut ? 'The way in from the older InFlite was shut' : 'The way in from the older InFlite was opened', 'If that wasn’t you, open this and choose This wasn’t me.'); return ok;
}
/** Ends everything else, by what's here now. Null: something changed meanwhile, so nothing was done. */
async function onlyThis(c: C<'access.notme'>) {
  const db = c.env.DB, now = c.now.getTime(), a = await accountOf(db, c.actor.account), here = await db.prepare('SELECT * FROM sessions WHERE id = ? AND account = ?').bind(c.actor.access, a.id).first<Session>(); if (!here) throw new Refused('signed_out');
  const { results: own } = await db.prepare('SELECT * FROM passkeys WHERE account = ?').bind(a.id).all<PasskeyRow>(), { results: ways } = await db.prepare(`SELECT w.id, w.kind, w.whose, w.created, a.name, NOT ${OPENS} AS left FROM wraps w LEFT JOIN accounts a ON a.id = w.whose AND w.kind = 'trusted' AND a.gone IS NULL WHERE w.account = ? AND w.kind <> 'device' ORDER BY w.created`).bind(a.id).all<Lock>();
  const used = c.actor.fresh ? own.find((p) => p.id === here.passkey) : undefined, sure = !!used, linked = !!a.gen1 && !a.gen1_made && !a.gen1_gone, shut = linked && used?.rp === c.env.RP_ID;
  const bad = sure ? own.filter((p) => p !== used) : []; if (bad.length && used!.rp !== c.env.RP_ID && !linked) throw new Refused('confirm');
  // (a copy for a passkey that's gone is only here because nothing else could open the key, so it stays. But nobody may have that
  //  passkey any more, so it never counts as something that opens it)
  const lost = sure ? ways.filter((w) => w.kind !== 'passkey' || bad.some((p) => p.id === w.whose)) : [];
  // (something has to be left that opens the account key, or what it locks is lost for good: the recovery key's copy, which by itself lets
  //  nobody in, and whoever they've trusted longest, who's asked for nothing they may have lost. A passkey's own copy is kept then too, but never instead)
  const last = ways.every((w) => lost.includes(w) || (w.kind === 'passkey' && !own.some((p) => p.id === w.whose))), copy = last && lost.some((w) => w.kind === 'recovery'), trusted = lost.filter((w) => w.kind === 'trusted'), still = last ? trusted.find((w) => w.name) ?? trusted[0] : undefined;
  const off = lost.filter((w) => !last || (w.kind === 'trusted' && w !== still)), cancelled = lost.some((w) => w.kind === 'recovery' && !w.left);
  // (all of that as it was read, this sign-in too: another device may be doing the same)
  const same = (what: string, ids: string[]) => must(db, `SELECT 1 WHERE (SELECT COUNT(*) FROM ${what}) = json_array_length(?2) AND NOT EXISTS (SELECT 1 FROM ${what} AND id NOT IN (SELECT value FROM json_each(?2)))`, a.id, JSON.stringify(ids));
  const as = [must(db, 'SELECT 1 FROM sessions WHERE id = ?1 AND account = ?2 AND passkey IS ?3', here.id, a.id, here.passkey), same('passkeys WHERE account = ?1', own.map((p) => p.id)), same("wraps WHERE account = ?1 AND kind <> 'device'", ways.map((w) => w.id))], r = await surely<{ id: string }>(db, [...as,
    ...endSessions(db, a.id, 'id <> ?2', here.id), db.prepare('DELETE FROM tokens WHERE account = ? RETURNING id').bind(a.id), db.prepare('DELETE FROM apps WHERE account = ? RETURNING id').bind(a.id),
    db.prepare('DELETE FROM invites WHERE by = ? AND used IS NULL').bind(a.id), db.prepare("DELETE FROM ceremonies WHERE account = ? AND kind <> 'recover'").bind(a.id), db.prepare("DELETE FROM qr WHERE account = ? AND state <> 'done'").bind(a.id),
    ...(sure ? [db.prepare('DELETE FROM recoveries WHERE account = ?').bind(a.id), db.prepare("UPDATE recoveries SET no = json_insert(no, '$[#]', ?1) WHERE state = 'waiting' AND (who IN (?1, ?2, lower(?3)) OR who IN (SELECT known FROM names WHERE account = ?1))").bind(a.id, a.known, a.email ?? a.known)] : []),
    ...(copy ? [db.prepare("UPDATE wraps SET proof = NULL WHERE account = ? AND kind = 'recovery'").bind(a.id)] : []), ...off.map((w) => db.prepare('DELETE FROM wraps WHERE account = ? AND id = ?').bind(a.id, w.id)), ...bad.flatMap((p) => drop(db, a.id, p.id, false)), toRenew(db, a.id),
    noted(db, a.id, `Ended everything but ${here.device}`, c.place, now, 'ended'), ...(cancelled ? [noted(db, a.id, copy ? 'Your recovery key can’t let anyone in now. Keep it until you replace your account key' : 'Your recovery key was cancelled. Make a new one', null, now)] : []),
    // (signing in there lets nobody in here from now on. The passkey they've just used is this account's own, whatever's done to it there)
    ...(shut ? [db.prepare('UPDATE accounts SET gen1_shut = 1 WHERE id = ?').bind(a.id), db.prepare('UPDATE passkeys SET carried = 0 WHERE id = ? AND account = ?').bind(used!.id, a.id)] : []),
    ...endOlder(db, a, now),
  ]); if (!r) return null;
  await afterEnding(c, a);
  warn(c, a.id, 'You ended everything else', `Only ${whereabouts(here.device, here.place)} is signed in now.${copy ? ' Keep your written recovery key until you replace your account key: it still opens your notes.' : cancelled ? ' Make a new recovery key next.' : ''}`);
  return { ended: [0, 1, 2].reduce((n, i) => n + r[as.length + ENDED + i]!.results.length, 0) + bad.length + lost.filter((w) => w.kind !== 'passkey' && w !== still && !w.left).length, keys: sure ? 'gone' as const : 'kept' as const, ...(still?.name ? { trusted: still.name } : {}), ...(copy ? { recovery: true as const } : {}), ...(last && !copy && !still?.name && ways.some((w) => w.kind === 'passkey') ? { passkey: true as const } : {}), ...(linked ? { older: shut || a.gen1_shut ? 'shut' as const : 'open' as const } : {}) };
}
