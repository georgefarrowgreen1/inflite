// An account key somebody started again without. It's moved aside and never thrown away, for thirty days: what opened it still
// does, so it can be brought back beside the new one, or in its place.
//
// Whoever starts again couldn't open the one there was, so their word ends nothing. Any other device that's been used lately has a day to
// say no first, nobody is signed out by it, and nothing done with the new key alone can cut off what opens the earlier one.
import { Refused, type BodyOf } from '@inflite/contract';
import { checkOpened, joinText } from '@inflite/crypto';
import { iso, reveal, secret, type Handlers } from '@inflite/server';
import { GOING, letterOf, makeBack, soonOf, tagOf, whenFor, type Back } from './back.ts';
import { fits, LATE, saveSealed } from './ceremonies.ts';
import { DAY, HOUR, type C, type Env } from './env.ts';
import { accountOf, dayIn, endAsked, must, noted, notice, parsed, sure, warn, wrapOut, type Account, type Post, type SealedOut, type WrapRow } from './store.ts';

const ok = { ok: true as const }, KEPT = 30 * DAY, HOLD = DAY, GONE = 'Your earlier key isn’t here any more.';

/* ---- put aside ---- */
/** All there was of one: its public halves, and everything locked with it or to open it. */
export interface Aside { epoch: number; until: number; box: string; sign: string; wraps: (WrapRow & { proof: string | null })[]; sealed: (SealedOut & { pub: string | null })[] }
const opened = (r: { epoch: number; until: number; body: string }): Aside => ({ ...parsed<Omit<Aside, 'epoch' | 'until'>>(r.body)!, epoch: r.epoch, until: r.until });
/** One of them, while it's kept. */
export async function asideAt(db: D1Database, account: string, epoch: number, now: number): Promise<Aside | null> {
  const r = await db.prepare('SELECT epoch, body, until FROM old_keys WHERE account = ? AND epoch = ? AND until > ?').bind(account, epoch, now).first<{ epoch: number; body: string; until: number }>(); return r && opened(r);
}
/** In a batch, before anything's changed: the present key as it stands, put aside. `over`: an earlier one's taking its place back, so its
 *  recovery key gets nobody in. */
export const putAside = (db: D1Database, account: string, now: number, over = false) => db.prepare(`INSERT INTO old_keys (account, epoch, body, until) SELECT a.id, a.epoch, json_object('box', a.box, 'sign', a.sign,
  'wraps', json((SELECT json_group_array(json_object('id', id, 'kind', kind, 'whose', whose, 'alg', alg, 'salt', salt, 'iv', iv, 'box', box, 'epoch', epoch, 'proof', CASE WHEN ?3 = 0 THEN proof END, 'pub', pub, 'created', created)) FROM wraps WHERE account = ?1)),
  'sealed', json((SELECT json_group_array(json_object('name', name, 'iv', iv, 'box', box, 'epoch', epoch, 'pub', pub)) FROM sealed WHERE account = ?1))), ?2 FROM accounts a WHERE a.id = ?1`).bind(account, now + KEPT, Number(over));
/** …and then what was there goes, with whatever was begun with it. */
export const cleared = (db: D1Database, account: string) => [...['wraps', 'sealed', 'recoveries', 'ceremonies'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?`).bind(account)), endAsked(db, account)];
/** Everyone whose own copy this account can open, or could with one of its earlier keys. */
export const helpedBy = async (db: D1Database, account: string) => (await db.prepare("SELECT account, shut FROM wraps WHERE kind = 'trusted' AND whose = ?").bind(account).all<{ account: string; shut: number | null }>()).results;
const HELPS = "kind = 'trusted' AND whose = ?1";
/** What others have locked to key `epoch` can't be opened without it, and isn't a way back in for them meanwhile; and is again once it's back. */
export const shutFor = (db: D1Database, account: string, epoch: number) => db.prepare(`UPDATE wraps SET shut = ?2 WHERE ${HELPS} AND shut IS NULL`).bind(account, epoch);
export const openFor = (db: D1Database, account: string, epoch: number) => db.prepare(`UPDATE wraps SET shut = NULL WHERE ${HELPS} AND shut = ?2`).bind(account, epoch);
/** Those whose copies `openFor` opened are told that they've their way back again. */
export function tellOpen(c: C<'keys.join'> | C<'keys.replace'>, name: string, accounts: string[]) {
  for (const account of accounts) { c.tell({ account, title: `${name} can help you back in again`, body: 'They have their earlier key back, so there’s nothing you need to do.', url: '/settings/recovery', tag: 'trusted', kind: 'account' }); c.touch(account, 'account'); }
}

/* ---- starting again ---- */
/** Sign-in ?2 was made by a code or a link, and has confirmed with a passkey that it's made since. */
const LET_BACK = `SELECT 1 FROM backs b JOIN sessions s ON s.id = b.session AND s.account = b.account JOIN passkeys p ON p.id = s.passkey AND p.account = s.account AND p.by = s.id WHERE b.account = ?1 AND s.id = ?2 AND b.by IN ('self', 'owner') AND b.used IS NOT NULL`;
/** Somebody's used account ?1 since ?3, on any sign-in but ?2: one that's still here, or one that's ended since, however it was. */
const ABOUT = 'SELECT 1 FROM sessions WHERE account = ?1 AND id <> ?2 AND seen > ?3 UNION ALL SELECT 1 FROM accounts WHERE id = ?1 AND used > ?3';
/** What sign-in ?2 has asked for already, while it's still to come. */
const ASKED = () => `SELECT * FROM backs b WHERE b.account = ?1 AND b.session = ?2 AND b.by = 'key' AND ${GOING('b', '?3')} ORDER BY b.created LIMIT 1`;
/** Whether they may start again now. If not it says so, and when they can: with anybody else about, everyone on the account hears of it first, and any of them
 *  can stop it. Gives what has to hold when it's done. (A refusal can carry nothing for anyone else, so what they're told is kept, and goes out within ten minutes) */
async function mayStart(c: C<'keys.start'>, a: Account): Promise<D1PreparedStatement[]> {
  const db = c.env.DB, now = c.now.getTime(), here = c.actor.access, since = now - KEPT, asked = () => db.prepare(ASKED()).bind(a.id, here, now).first<Back>();
  if (c.actor.via !== 'session' || !await db.prepare(LET_BACK).bind(a.id, here).first()) throw new Refused('not_allowed', 'Only someone who’s just been let back in can start with a new key. Open the one you have with a passkey, your recovery key, or someone you trust.', { field: 'again' });
  let w = await asked();
  if (!w && await db.prepare(ABOUT).bind(a.id, here, since).first()) {
    const ready = now + HOLD, m = await makeBack(db, { account: a.id, by: 'key', code: secret(), now, ready, expires: ready + 7 * DAY, session: here }), title = 'Someone wants to start your account with a new key', body = `They can from ${whenFor(ready, a.zone)}. If it isn’t you, open this and stop it.`;
    await sure(db, [must(db, `SELECT 1 WHERE NOT EXISTS (${ASKED()})`, a.id, here, now), must(db, 'SELECT 1 FROM sessions WHERE id = ?1 AND account = ?2', here, a.id), m.row, noted(db, a.id, 'Someone asked to start your account with a new key', c.place, now),
      notice(db, a.id, title, body, { at: now, tag: tagOf(m.id) }), notice(db, a.id, title, body, { at: now, tag: letterOf(m.id) }), notice(db, a.id, 'In an hour, someone can start your account with a new key', 'If it isn’t you, open this and stop it.', { at: ready - HOUR, tag: soonOf(m.id) })]);
    w = await asked(); if (!w) throw new Refused('changed_elsewhere', LATE);
  }
  if (w && w.ready > now) throw new Refused('busy', `This account was used on another device in the last month, so there’s a day’s wait. You can start with a new key from ${whenFor(w.ready, a.zone)}.`, { field: 'ready', retry: Math.ceil((w.ready - now) / 1000) });
  return [must(db, LET_BACK, a.id, here), w ? must(db, ASKED(), a.id, here, now) : must(db, `SELECT 1 WHERE NOT EXISTS (${ABOUT})`, a.id, here, since), ...(w ? [db.prepare('UPDATE backs SET used = ?2 WHERE id = ?1').bind(w.id, now)] : [])];
}
/** Back in with nothing that opens their key: `first` moves it aside, in the batch that puts the new one in its place, and `after` tells everyone. */
export async function startAgain(c: C<'keys.start'>, a: Account): Promise<{ first: D1PreparedStatement[]; after(): { post?: Post } }> {
  const db = c.env.DB, now = c.now.getTime(), may = await mayStart(c, a), theirs = (await helpedBy(db, a.id)).filter((x) => x.shut === null);
  return {
    first: [...may, putAside(db, a.id, now), ...cleared(db, a.id), shutFor(db, a.id, a.epoch), ...theirs.map((x) => noted(db, x.account, `${a.name} has a new key, and can’t help you back in just now`, null, now))],
    after() {
      const title = 'Your account was started with a new key', body = `If that wasn’t you, open this. Your earlier key is kept until ${dayIn(a.zone, now + KEPT)}, and can take its place back.`;
      c.tell({ account: a.id, title, body, url: '/settings/recovery', tag: 'access', kind: 'account' });
      for (const x of theirs) { c.tell({ account: x.account, title: `${a.name} has a new key`, body: `${a.name} can’t help you back in just now. Choose them again in Settings.`, url: '/settings/recovery', tag: 'trusted', kind: 'account' }); c.touch(x.account, 'account'); }
      return a.email ? { post: { to: a.email, kind: 'security', values: { title, body, url: '/settings/recovery' } } } : {};
    },
  };
}

/* ---- and bringing it back ---- */
export const earlier: Pick<Handlers<'identity', Env>, 'keys.earlier' | 'keys.join'> = {
  /** Where there's more than one: first what the passkey used here opens, then what anything still does, and of those whichever runs out first. */
  async 'keys.earlier'(c: C<'keys.earlier'>) {
    const db = c.env.DB, id = c.actor.account, { results } = await db.prepare('SELECT epoch, body, until FROM old_keys WHERE account = ? AND until > ? ORDER BY epoch').bind(id, c.now.getTime()).all<{ epoch: number; body: string; until: number }>();
    const { results: keys } = await db.prepare('SELECT p.id, p.id = s.passkey AS here FROM passkeys p LEFT JOIN sessions s ON s.id = ?2 WHERE p.account = ?1').bind(id, c.actor.access).all<{ id: string; here: number | null }>(), own = new Set(keys.map((p) => p.id)), here = keys.find((p) => p.here)?.id;
    const all = results.map((r) => {
      // (`left`, as for the present one: what no longer gets anybody in)
      const o = opened(r), wraps = o.wraps.map((w) => ({ ...w, left: Number((w.kind === 'recovery' && !w.proof) || (w.kind === 'passkey' && !own.has(w.whose))) })), ways = wraps.filter((w) => !w.left && (w.kind === 'passkey' || w.kind === 'recovery'));
      return { first: ways.some((w) => w.whose === here) ? 0 : ways.length ? 1 : 2, out: { epoch: o.epoch, until: iso(o.until), keys: { box: o.box, sign: o.sign }, wraps: wraps.map(wrapOut), sealed: o.sealed.map(({ name, iv, box, epoch }) => ({ name, iv, box, epoch })) } };
    }).sort((x, y) => x.first - y.first).map((x) => x.out), [earlier, ...others] = all; return { earlier: earlier ?? null, ...(others.length ? { others } : {}) };
  },
  /** It was them: what the earlier one opened, the present one opens too. Whether it's really in there is for the device to know; that both were open there, and
   *  that it's made from what's here now, is in what they've signed. */
  async 'keys.join'(c: C<'keys.join'>) {
    const b: BodyOf<'keys.join'> = c.body, db = c.env.DB, now = c.now.getTime(), a = await accountOf(db, c.actor.account), o = await asideAt(db, a.id, b.epoch, now); if (!o) throw new Refused('not_found', GONE, { field: 'epoch' });
    if (b.was.name !== 'was') throw new Refused('bad_request', 'That locked key isn’t right.', { field: 'was' }); fits(b.was, a.epoch, 64000);
    const from = await db.prepare("SELECT iv, box FROM sealed WHERE account = ? AND name = 'was'").bind(a.id).first<{ iv: string; box: string }>(), text = await joinText(o.epoch, a.epoch, b.was, from, b.kem);
    // (made from an older copy of the earlier one, or by a page from before there were second keys, it would leave that behind, and what's locked to it)
    if ((o.sealed.find((s) => s.name === 'kem')?.pub ?? undefined) !== b.kem) throw new Refused('cannot', 'Some of what your earlier key opens would be left behind, so nothing’s changed. Close InFlite, open it again, and then try.', { field: 'kem' });
    if (!await checkOpened(a.sign!, text, b.proofs.now) || !await checkOpened(o.sign, text, b.proofs.then)) throw new Refused('not_allowed', 'Both of your keys have to be open on this device, just as they are now. Try again.', { field: 'proofs' });
    const again = (await helpedBy(db, a.id)).filter((x) => x.shut === o.epoch).map((x) => x.account);
    if (!await sure(db, [
      must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a.id, a.epoch), must(db, 'SELECT 1 FROM old_keys WHERE account = ?1 AND epoch = ?2 AND until > ?3', a.id, o.epoch, now),
      from ? must(db, "SELECT 1 FROM sealed WHERE account = ?1 AND name = 'was' AND iv = ?2 AND box = ?3", a.id, from.iv, from.box) : must(db, "SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM sealed WHERE account = ?1 AND name = 'was')", a.id),
      saveSealed(db, a.id, b.was), db.prepare('DELETE FROM old_keys WHERE account = ? AND epoch = ?').bind(a.id, o.epoch), openFor(db, a.id, o.epoch),
      ...again.map((x) => noted(db, x, `${a.name} can help you back in again`, null, now)), noted(db, a.id, 'Brought your earlier key back', c.place, now),
    ])) throw new Refused('changed_elsewhere', LATE);
    warn(c, a.id, 'Your earlier key was brought back', 'If that wasn’t you, open this and choose This wasn’t me.'); tellOpen(c, a.name, again); return ok;
  },
};

/** (without a recovery key's `proof`, which is how one gets somebody in: it isn't given with the present keys either) */
const read = (s: string): unknown => { try { return JSON.parse(s, (k, v: unknown) => k === 'proof' ? undefined : v); } catch { return null; } };
/** What's kept to one side for someone, for their copy of everything: the locked keys as they are, what apps used, and when a way back was made. Never its code. */
export async function asideOf(env: Env, id: string) {
  const all = async <T>(sql: string) => (await env.DB.prepare(sql).bind(id).all<T>()).results, [olds, uses, backs, was, did] = await Promise.all([
    all<{ epoch: number; body: string; until: number }>('SELECT epoch, body, until FROM old_keys WHERE account = ? ORDER BY epoch'), all('SELECT day, access, route, n FROM uses WHERE account = ? ORDER BY day, access, route'),
    all<{ by: string; created: number; used: number | null; stopped: number | null }>('SELECT by, created, used, stopped FROM backs WHERE account = ? ORDER BY created'), env.DB.prepare('SELECT handle, pub, kept, at FROM older WHERE account = ?').bind(id).first<{ handle: string | null; pub: string | null; kept: string; at: number }>(),
    all<{ at: number; access: string; route: string; about: string }>('SELECT at, access, route, about FROM did WHERE account = ? ORDER BY at, id')]);
  return {
    earlierKeys: olds.map((o) => ({ epoch: o.epoch, until: iso(o.until), ...(read(o.body) as object | null) })), uses, did: did.map((d) => ({ at: iso(d.at), access: d.access, route: d.route, about: read(d.about) })),
    waysBack: backs.map((b) => ({ by: b.by, made: iso(b.created), ...(b.used ? { used: iso(b.used) } : {}), ...(b.stopped ? { stopped: iso(b.stopped) } : {}) })),
    older: was ? { name: was.handle, publicKey: was.pub, brought: iso(was.at), locked: read(await reveal(env.KEEP_KEY, 'older', id, was.kept).catch(() => 'null')) } : null,
  };
}
