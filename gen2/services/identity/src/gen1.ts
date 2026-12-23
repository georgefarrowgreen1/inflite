// The first generation's side of an account, through its functions/_gen2.js. One sign-in there is kept for each account,
// locked, for services to use; the browser never sees it. If it isn't connected, or isn't answering, InFlite 2 still works.
import { Refused } from '@inflite/contract';
import { gen1Fetch, keep, newId, reveal, together } from '@inflite/server';
import { toJwk } from '@inflite/crypto/pairs.ts';
import { MIN, type Env } from './env.ts';
import { endSessions, knownAs, lastUsed, noted, OPENS, plain, type Account } from './store.ts';

export interface Adopted {
  signedIn: true; id: string; name: string; handle: string; email: string | null; authAt: number; pub?: { x?: string; y?: string }; made: boolean; password: boolean; salt: string | null; vault: string | null;
  passkeys: { id: string; publicKey: string; alg: number; count: number; rp: string; label: string | null; createdAt: number; vault: string | null }[];
}
interface Kept { cookie: string; bearer: string }
type Said = { same?: true; ended?: true; cookie?: string; bearer?: string; passkeys: string[] };
class NotThere extends Error { constructor(why: string) { super(why); this.name = 'NotThere'; } }

export const connected = (env: Env) => !!env.GEN1 && !!env.GEN2_KEY;
async function ask<T>(env: Env, path: string, body: unknown, cookie?: string, wait = 6000): Promise<T> {
  const r = await gen1Fetch(env, null, 'account', `/api/account/gen2/${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'x-gen2-key': env.GEN2_KEY!, ...(cookie ? { cookie: `__Secure-account=${cookie}` } : {}) } }, wait);
  const b = await r.json().catch(() => null) as (T & { field?: string }) | null;
  if (r.ok && b) return b;
  // (the account's gone, or going: not a fault. Anything else is, a missing route or a wrong key among them)
  if (b?.field === 'account' || b?.field === 'deleting') throw new NotThere(b.field);
  console.error(JSON.stringify({ where: 'identity:gen1', path, status: r.status })); throw new Refused('source_down');
}

/** Whose a first-generation cookie is, or which account there has this passkey. */
export async function adoptable(env: Env, by: { cookie: string } | { passkey: string }, vaults = false): Promise<Adopted | null> {
  if (!connected(env)) return null;
  const r = 'cookie' in by ? await ask<Adopted | { signedIn: false }>(env, 'adopt', { vaults }, by.cookie) : await ask<Adopted | { signedIn: false }>(env, 'adopt', { passkey: by.passkey });
  return r.signedIn ? r : null;
}
/** The account here for one there: made the first time, and its passkeys brought up to date every time, and its address too, unless they've proved one here. OWNER_GEN1 put right
 *  later still makes its account the owner's. */
export async function carry(env: Env, from: Adopted, zone: string, place: string | null): Promise<{ id: string; first: boolean }> {
  if (from.made) throw new Refused('cannot', 'Sign in with your passkey instead.');
  const db = env.DB, now = Date.now(), name = plain(from.name.replaceAll('@', ' ')) || 'You', id = newId('acc');
  if (await db.prepare('SELECT 1 FROM accounts WHERE gen1 = ? AND gen1_shut = 1').bind(from.id).first()) throw new Refused('cannot', 'The way in from the older InFlite is shut for this account. Sign in with your passkey, or get back in with your recovery key.', { field: 'passkey' });
  const [made] = await db.batch([
    db.prepare(`INSERT INTO accounts (id, name, known, role, email, zone, password, gen1, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) ON CONFLICT (gen1) DO UPDATE SET email = CASE WHEN email_own = 1 THEN email ELSE excluded.email END, password = excluded.password, role = CASE excluded.role WHEN 'owner' THEN 'owner' ELSE role END RETURNING id, gone`)
      .bind(id, name, knownAs(name), from.id === env.OWNER_GEN1 ? 'owner' : 'member', from.email, zone, Number(from.password), from.id, now),
    db.prepare(`INSERT INTO passkeys (id, account, key, alg, count, rp, label, carried, created) SELECT p.value ->> 'id', a.id, p.value ->> 'publicKey', p.value ->> 'alg', p.value ->> 'count', p.value ->> 'rp', p.value ->> 'label', 1, p.value ->> 'createdAt'
      FROM json_each(?1) p JOIN accounts a ON a.gen1 = ?2 AND a.gen1_shut = 0 WHERE NOT EXISTS (SELECT 1 FROM removed r WHERE r.account = a.id AND r.id = p.value ->> 'id') ON CONFLICT DO NOTHING`)
      .bind(JSON.stringify(from.passkeys.filter((p) => p.alg === -7 || p.alg === -257)), from.id),
    noted(db, id, 'Your InFlite account was brought here', place, now),
  ]);
  const row = made!.results[0] as { id: string; gone: number | null };
  if (row.gone) throw new Refused('cannot', 'This account is being deleted.');
  await dropPasskeys(db, row.id, from.passkeys.map((p) => p.id)); return { id: row.id, first: row.id === id };
}
/** A passkey taken off there stops signing in here, and its owner's told. (Only those that came from there.) Its locked copy of
 *  the account key goes too, unless nothing else could open it: then it's kept until something can (saveWrap). */
const dropPasskeys = (db: D1Database, account: string, left: string[]) => {
  const off = 'SELECT id FROM passkeys WHERE account = ?1 AND carried = 1 AND id NOT IN (SELECT value FROM json_each(?2))', list = JSON.stringify(left);
  const others = `SELECT 1 FROM wraps w WHERE w.account = ?1 AND ${OPENS} AND NOT (w.kind = 'passkey' AND w.whose IN (${off}))`, title = 'A passkey was removed in the older InFlite';
  return db.batch([
    db.prepare(`INSERT INTO events (account, at, say) SELECT ?1, ?3, ?4 WHERE EXISTS (${off})`).bind(account, list, Date.now(), title),
    db.prepare(`INSERT INTO notices (account, at, title, body, tag) SELECT ?1, ?3, ?4, CASE WHEN EXISTS (SELECT 1 FROM wraps w WHERE w.account = ?1 AND w.kind = 'passkey' AND w.whose IN (${off})) AND NOT EXISTS (${others}) THEN ?5 ELSE ?6 END, 'access' WHERE EXISTS (${off})`)
      .bind(account, list, Date.now(), title, 'It was the only one that opens your sealed notes and messages on a new device. Make a recovery key now.', 'It doesn’t work here any more either. If that wasn’t you, open this and choose This wasn’t me.'),
    db.prepare(`DELETE FROM wraps WHERE account = ?1 AND kind = 'passkey' AND whose IN (${off}) AND EXISTS (${others})`).bind(account, list), db.prepare(`DELETE FROM passkeys WHERE id IN (${off})`).bind(account, list),
  ]);
};
/** The public half of the Chat key: the one brought across, or kept when the account key was replaced, and `box` otherwise. */
export const chatPub = async (env: Env, a: Account) => await env.DB.prepare("SELECT pub FROM sealed WHERE account = ? AND name = 'chat'").bind(a.id).first<string>('pub') ?? a.box;

/** Whether an account has a way in that doesn't rest on the first generation: a passkey for this address, `rp`, or a recovery key that still works. */
export const ownWay = (account: string, rp: string) => `(EXISTS (SELECT 1 FROM passkeys o WHERE o.account = ${account} AND o.rp = ${rp}) OR EXISTS (SELECT 1 FROM wraps o WHERE o.account = ${account} AND o.kind = 'recovery' AND o.proof IS NOT NULL))`;

const EVERY = 10 * MIN, SOON = MIN;
export const due = (env: Env, a: Account, now = Date.now()) => connected(env) && !!a.gen1 && !a.gen1_gone && now - a.gen1_checked > EVERY;
/** Keeps this account's sign-in there alive, and does what was done to it there: ended from there, whoever is in here on
 *  the strength of it alone is signed out too, unless they've no other way in and the account there is gone. `proved`: they've just shown it's them with a passkey. `entering`: they're
 *  being signed in as soon as this is done, so it's made again though nobody's in. */
export async function checkGen1(env: Env, id: string, o: { proved?: boolean; now?: boolean; entering?: boolean } = {}): Promise<void> {
  const db = env.DB, now = Date.now(); if (!connected(env)) return;
  // (one at a time: a second check would end the sign-in the first has just made)
  const a = await db.prepare('UPDATE accounts SET gen1_checked = ?2 WHERE id = ?1 AND gen1 IS NOT NULL AND gen1_gone IS NULL AND gone IS NULL AND gen1_checked < ?3 RETURNING *').bind(id, now, now - (o.now ? 5000 : EVERY)).first<Account>();
  if (!a) return;
  try {
    if (a.gen1_wanted) { await ask(env, 'create', { id: a.gen1, name: a.name, pub: toJwk((await chatPub(env, a))!) }); await db.prepare('UPDATE accounts SET gen1_wanted = 0 WHERE id = ?').bind(id).run(); }
    const had = a.gen1_kept ? (JSON.parse(await reveal(env.KEEP_KEY, 'gen1', id, a.gen1_kept).catch(() => '{}')) as Partial<Kept>).bearer : undefined;
    let r = await ask<Said>(env, 'session', { id: a.gen1, had, proved: o.proved });
    if (r.ended) {
      await together(db, [lastUsed(db, id, 'lone = 1'), db.prepare('DELETE FROM sessions WHERE account = ? AND lone = 1').bind(id), db.prepare('UPDATE accounts SET gen1_kept = NULL WHERE id = ?').bind(id)]);
      if (!o.entering && !await db.prepare('SELECT 1 FROM sessions WHERE account = ?1 UNION SELECT 1 FROM tokens WHERE account = ?1 UNION SELECT 1 FROM apps WHERE account = ?1').bind(id).first()) return;
      r = await ask<Said>(env, 'session', { id: a.gen1, proved: o.proved });
    }
    if (r.cookie && r.bearer) await db.prepare('UPDATE accounts SET gen1_kept = ?2 WHERE id = ?1').bind(id, await keep(env.KEEP_KEY, 'gen1', id, JSON.stringify({ cookie: r.cookie, bearer: r.bearer } satisfies Kept))).run();
    if (!a.gen1_made && !a.gen1_shut) await dropPasskeys(db, id, r.passkeys);
  } catch (e) {
    // (deleted there, or being deleted: what rests on it ends if they have another way in. If they haven't, that would shut them out for good, so it stands by itself)
    if (e instanceof NotThere) { await together(db, [...endSessions(db, id, `lone = 1 AND ${ownWay('?1', '?2')}`, env.RP_ID), db.prepare('UPDATE sessions SET lone = 0 WHERE account = ? AND lone = 1').bind(id), db.prepare('UPDATE accounts SET gen1_kept = NULL WHERE id = ?').bind(id)]); return; }
    // (not answering: again in a minute, and what's kept may still be good)
    await db.prepare('UPDATE accounts SET gen1_checked = ?2 WHERE id = ?1').bind(id, now - EVERY + SOON).run();
    if (!(e instanceof Refused)) throw e;
  }
}
/** Its locked Chat key there, for a device to open and bring across. */
export async function oldKeys(env: Env, a: Account): Promise<{ vault: string | null; salt: string | null; passkeys: { id: string; vault: string | null }[] } | null> {
  if (!connected(env) || !a.gen1 || a.gen1_made || a.gen1_gone) return null;
  if (!a.gen1_kept) { await checkGen1(env, a.id, { now: true }); a = (await env.DB.prepare('SELECT * FROM accounts WHERE id = ?').bind(a.id).first<Account>())!; if (!a.gen1_kept) throw new Refused('source_down'); }
  const kept = JSON.parse(await reveal(env.KEEP_KEY, 'gen1', a.id, a.gen1_kept)) as Kept, r = await adoptable(env, { cookie: kept.cookie }, true);
  if (!r || r.id !== a.gen1) return null;
  // (brought already, as this account's own key)
  const pub = await chatPub(env, a); if (pub) { const mine = toJwk(pub); if (r.pub?.x === mine.x && r.pub.y === mine.y) return null; }
  return { vault: r.vault, salt: r.salt, passkeys: r.passkeys.map(({ id, vault }) => ({ id, vault })) };
}

/** The name someone goes by in Chat, which is how they're asked there. It isn't kept here: they can change it. */
export async function handleOf(env: Env, a: Account): Promise<string | null> {
  if (!connected(env) || !a.gen1 || a.gen1_gone) return null;
  // (asked again with the same id and key, an account made for them says who it is)
  if (a.gen1_made) return a.box ? ask<{ handle?: string }>(env, 'create', { id: a.gen1, name: a.name, pub: toJwk((await chatPub(env, a))!) }).then((r) => r.handle ?? null, (e) => { if (e instanceof NotThere) return null; throw e; }) : null;
  const { results } = await env.DB.prepare('SELECT id FROM passkeys WHERE account = ? ORDER BY carried DESC, created LIMIT 5').bind(a.id).all<{ id: string }>();
  // (one made here isn't known there; one that came from there may since have been taken off)
  for (const p of results) { const r = await adoptable(env, { passkey: p.id }); if (r?.id === a.gen1) return r.handle; } return null;
}

/* ---- what it's still to be told ---- */
export type Owed = 'rename' | 'end' | 'end-all' | 'remove';
export const owe = (db: D1Database, gen1: string, what: Owed, say: string | null = null) => db.prepare('INSERT INTO owed (gen1, what, say, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO UPDATE SET say = ?3, tries = 0, at = ?4').bind(gen1, what, say, Date.now());
/** Tells it, now or at the next sweep. Each can be told twice and no harm done. */
export async function payOwed(env: Env, only?: string): Promise<number> {
  if (!connected(env)) return 0;
  const { results } = await env.DB.prepare('SELECT * FROM owed WHERE ?1 IS NULL OR gen1 = ?1 ORDER BY at LIMIT 100').bind(only ?? null).all<{ gen1: string; what: Owed; say: string | null; at: number }>(); let left = 0;
  for (const o of results) {
    try { await ask(env, o.what === 'end-all' ? 'end' : o.what, { id: o.gen1, ...(o.what === 'end-all' ? { all: true } : o.what === 'rename' ? { name: o.say } : {}) }, undefined, o.what === 'remove' ? 25000 : 6000); }
    catch (e) { if (!(e instanceof NotThere)) { left++; await env.DB.prepare('UPDATE owed SET tries = tries + 1 WHERE gen1 = ? AND what = ?').bind(o.gen1, o.what).run(); continue; } }
    await env.DB.prepare('DELETE FROM owed WHERE gen1 = ? AND what = ? AND at = ?').bind(o.gen1, o.what, o.at).run();
  }
  return left;
}
export interface Alive { alive: string[]; deleting: string[]; gone: string[] }
export const aliveOf = (env: Env, ids: string[]) => ask<Alive>(env, 'alive', { ids }, undefined, 20000);
