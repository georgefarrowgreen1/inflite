// Passkeys, and the locked copies of the account key. Nothing here can open one.
import { Refused } from '@inflite/contract';
import { begin, checkBox, checkKeys, checkSealed, checkWrap, fits, LATE, saveSealed, saveWrap, take } from './ceremonies.ts';
import type { C } from './env.ts';
import { handleOf, oldKeys } from './gen1.ts';
import { accountOf, lockedOf, must, noted, plain, sure, taken, warn, type Account } from './store.ts';
import { checkMade, toMake } from './webauthn.ts';

const ok = { ok: true as const }, fresh = (c: { actor: { fresh: boolean } }) => { if (!c.actor.fresh) throw new Refused('confirm'); };
const none = () => new Refused('cannot', 'Set up your account key first.', { field: 'epoch' });
const GONE = 'That isn’t one of yours any more.';
/** Ways into the account key that don't rest on a device being signed in already. */
const WAYS = "SELECT 1 FROM wraps WHERE account = ?1 AND kind IN ('passkey', 'recovery', 'trusted')";

export const passkeys = {
  async 'passkey.start'(c: C<'passkey.start'>) {
    fresh(c); const a = await accountOf(c.env.DB, c.actor.account), rp = c.env.RP_ID, { results } = await c.env.DB.prepare('SELECT id FROM passkeys WHERE account = ? AND rp = ?').bind(a.id, rp).all<{ id: string }>();
    if (results.length >= 20) throw new Refused('cannot', 'You have 20 passkeys. Remove one first.');
    const { id, challenge } = await begin(c, 'passkey', { rp }, { account: a.id, session: c.actor.access });
    return { ceremony: id, options: toMake({ challenge, rp, user: a.id, name: a.name, not: results.map((p) => p.id) }) };
  },
  async 'passkey.finish'(c: C<'passkey.finish'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), a = await accountOf(db, c.actor.account), { expected } = await take(c, b.ceremony, ['passkey'], { account: a.id, session: c.actor.access }), p = await checkMade(b.credential, expected);
    if (b.wrap) { if (!a.epoch) throw none(); checkWrap(b.wrap, a.epoch, ['passkey']); if (b.wrap.for !== p.id) throw new Refused('bad_request', 'That locked key is for another passkey.', { field: 'wrap' }); }
    if (b.replaces === p.id) throw new Refused('bad_request', 'A passkey can’t take its own place.', { field: 'replaces' });
    const old = b.replaces ? await db.prepare('SELECT id FROM passkeys WHERE id = ? AND account = ?').bind(b.replaces, a.id).first<{ id: string }>() : null; if (b.replaces && !old) throw new Refused('not_found', 'The passkey this replaces isn’t yours any more.', { field: 'replaces' });
    // (without its own copy of the key the new one can't open what the old one could, so the old one stays)
    if (old && !b.wrap && await db.prepare("SELECT 1 FROM wraps WHERE account = ? AND kind = 'passkey' AND whose = ?").bind(a.id, old.id).first()) throw new Refused('cannot', 'The new passkey needs its own copy of your account key before it can replace that one.', { field: 'wrap' });
    try {
      if (!await sure(db, [
        must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a.id, a.epoch), old && must(db, 'SELECT 1 FROM passkeys WHERE id = ?1 AND account = ?2', old.id, a.id),
        db.prepare('INSERT INTO passkeys (id, account, key, alg, count, rp, label, by, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(p.id, a.id, p.key, p.alg, p.count, p.rp, plain(c.agent ? device(c.agent) : '') || null, c.actor.access, now),
        ...(b.wrap ? await saveWrap(db, a.id, b.wrap, now) : []), ...(old ? drop(db, a.id, old.id) : []),
        noted(db, a.id, old ? 'Replaced a passkey' : 'Added a passkey', c.place, now),
      ])) throw new Refused('changed_elsewhere', LATE);
    } catch (e) { if (taken(e, 'passkeys.id')) throw new Refused('already_done', 'That passkey is already here.', { field: 'passkey' }); if (taken(e, 'wraps.')) throw new Refused('already_done'); throw e; }
    warn(c, a.id, old ? 'A passkey was replaced' : 'A passkey was added', 'If that wasn’t you, open this and choose This wasn’t me.'); return { id: p.id };
  },
  async 'passkey.remove'(c: C<'passkey.remove'> | C<'access.end'>) {
    const db = c.env.DB, a = c.actor.account, id = c.params.id;
    if (!await db.prepare('SELECT 1 FROM passkeys WHERE id = ? AND account = ?').bind(id, a).first()) throw new Refused('not_found', GONE);
    // (one that works here has to be left, and so does a way to open the account key if this one was)
    if (!await sure(db, [
      must(db, "SELECT 1 FROM passkeys WHERE account = ?1 AND id <> ?2 AND rp = ?3 UNION SELECT 1 FROM passkeys WHERE account = ?1 AND id = ?2 AND rp <> ?3", a, id, c.env.RP_ID),
      must(db, `SELECT 1 WHERE EXISTS (${WAYS} AND NOT (kind = 'passkey' AND whose = ?2)) OR NOT EXISTS (SELECT 1 FROM wraps WHERE account = ?1 AND kind = 'passkey' AND whose = ?2)`, a, id),
      ...drop(db, a, id), noted(db, a, 'Removed a passkey', c.place, c.now.getTime()),
    ])) throw new Refused('cannot', 'That’s the only passkey that can sign you in here, or open your account key. Add another one first.');
    warn(c, a, 'A passkey was removed', 'If that wasn’t you, open this and choose This wasn’t me.'); return ok;
  },
};
/** What a browser says it is, near enough to tell one passkey from another in a list. */
function device(agent: string) {
  const on = /iPhone/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad' : /Android/.test(agent) ? 'Android' : /Mac OS X|Macintosh/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : /CrOS/.test(agent) ? 'Chromebook' : /Linux/.test(agent) ? 'Linux' : '';
  return on && `Made on ${on}`;
}
/** Off the account for good: one that came from the first generation isn't brought back by the next sign-in. */
export const drop = (db: D1Database, account: string, id: string, wrap = true) => [
  db.prepare('INSERT OR IGNORE INTO removed (id, account) SELECT id, account FROM passkeys WHERE id = ? AND account = ? AND carried = 1').bind(id, account),
  ...(wrap ? [db.prepare("DELETE FROM wraps WHERE account = ? AND kind = 'passkey' AND whose = ?").bind(account, id)] : []), db.prepare('DELETE FROM passkeys WHERE id = ? AND account = ?').bind(id, account),
];

const pair = (a: Account) => a.box && a.sign ? { box: a.box, sign: a.sign } : null;
const WHO = { passkey: 'A passkey can open your account key', device: 'A device can open your account key', recovery: 'A new recovery key was made', trusted: 'You chose someone to help you back in' } as const;
export const keys = {
  async 'keys.get'(c: C<'keys.get'>) {
    const a = await accountOf(c.env.DB, c.actor.account), { wraps, sealed } = await lockedOf(c.env.DB, a.id);
    const old = c.actor.fresh && c.actor.via === 'session' && !sealed.some((s) => s.name === 'chat') ? await oldKeys(c.env, a).catch((e: unknown) => {
      // (with no key yet, one made without the old one would leave their conversations behind, so it has to be known. After that it can wait)
      if (a.epoch && e instanceof Refused) return null; throw e;
    }) : null;
    return { epoch: a.epoch, keys: pair(a), wraps, sealed, old };
  },
  async 'keys.start'(c: C<'keys.start'>) {
    const b = c.body, db = c.env.DB, a = c.actor.account, now = c.now.getTime(); await checkKeys(b.keys); checkSealed(b.sealed, 1);
    for (const w of b.wraps) checkWrap(w, 1, ['passkey', 'recovery', 'device']); if (!b.wraps.some((w) => w.kind !== 'device')) throw new Refused('bad_request', 'Your account key has to be locked with a passkey or a recovery key.', { field: 'wraps' });
    await owned(db, a, b.wraps.filter((w) => w.kind === 'passkey').map((w) => w.for));
    try {
      if (!await sure(db, [
        must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = 0', a), db.prepare('UPDATE accounts SET epoch = 1, box = ?, sign = ? WHERE id = ?').bind(b.keys.box, b.keys.sign, a),
        ...(await Promise.all(b.wraps.map((w) => saveWrap(db, a, w, now)))).flat(), ...b.sealed.map((s) => saveSealed(db, a, s, s.name === 'box' ? b.keys.box : s.name === 'sign' ? b.keys.sign : null)), noted(db, a, 'Set up your account key', c.place, now),
      ])) throw new Refused('already_done', 'Your account key was set up on another device. Open InFlite again to use it.');
    } catch (e) { if (taken(e, 'wraps.')) throw new Refused('bad_request', 'Two of those locked keys are the same.', { field: 'wraps' }); throw e; }
    c.touch(a, 'account'); return ok;
  },
  async 'keys.seal'(c: C<'keys.seal'>) {
    const b = c.body, db = c.env.DB, a = await accountOf(db, c.actor.account), name = c.params.name; if (!a.epoch) throw none(); fits(b, a.epoch);
    const had = await db.prepare('SELECT pub FROM sealed WHERE account = ? AND name = ?').bind(a.id, name).first<{ pub: string | null }>(); if (had) fresh(c);
    if (name === 'box' || name === 'sign') { if (b.pub !== a[name]) throw new Refused('cannot', 'That isn’t the key this account has.', { field: 'pub' }); }
    else if (name === 'chat') { if (!b.pub) throw new Refused('bad_request', 'Say which key that is.', { field: 'pub' }); await checkBox(b.pub, 'pub'); }
    // (the first is kept by whichever device gets here first; putting another in its place is for someone who's just shown it's them)
    if (!await sure(db, [must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a.id, b.epoch), !had && must(db, 'SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM sealed WHERE account = ?1 AND name = ?2)', a.id, name), saveSealed(db, a.id, { ...b, name }, b.pub ?? null)])) throw new Refused('changed_elsewhere', LATE);
    c.touch(a.id, 'account'); return ok;
  },
  async 'keys.wrap'(c: C<'keys.wrap'>) {
    const w = c.body, db = c.env.DB, a = await accountOf(db, c.actor.account), now = c.now.getTime(); if (!a.epoch) throw none();
    if (w.id !== c.params.id) throw new Refused('bad_request', 'That locked key has another name.', { field: 'id' }); checkWrap(w, a.epoch, ['passkey', 'device', 'recovery', 'trusted']);
    if (w.kind === 'passkey') await owned(db, a.id, [w.for]);
    let helper: Account | null = null;
    if (w.kind === 'trusted') {
      helper = w.for === a.id ? null : await db.prepare('SELECT * FROM accounts WHERE id = ? AND gone IS NULL AND epoch > 0').bind(w.for).first<Account>();
      if (!helper) throw new Refused('cannot', 'They need to open InFlite 2 once before they can help you back in.', { field: 'for' });
    }
    const most = { passkey: 20, device: 30, trusted: 5 }[w.kind as 'passkey'] ?? 1000, others = "SELECT 1 WHERE (SELECT COUNT(*) FROM wraps WHERE account = ?1 AND kind = ?2 AND whose <> ?3) < ?4", room = [a.id, w.kind, w.for, most];
    if (!await db.prepare(others).bind(...room).first()) throw new Refused('cannot', w.kind === 'trusted' ? 'You can choose five people. Remove one first.' : 'There are too many of those. Remove one first.');
    try {
      if (!await sure(db, [
        must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a.id, w.epoch), must(db, others, ...room), ...await saveWrap(db, a.id, w, now),
        noted(db, a.id, WHO[w.kind as keyof typeof WHO], c.place, now),
      ])) throw new Refused('changed_elsewhere', LATE);
    } catch (e) { if (taken(e, 'wraps.')) throw new Refused('already_done'); throw e; }
    if (w.kind === 'device') c.touch(a.id, 'account'); else warn(c, a.id, WHO[w.kind as keyof typeof WHO], 'If that wasn’t you, open this and choose This wasn’t me.');
    if (helper) { c.tell({ account: helper.id, title: `${a.name} chose you to help them back in`, body: 'If they lose their devices, you can let them in again. You can’t see anything of theirs.', url: '/settings/access', tag: 'trusted' }); c.touch(helper.id, 'account'); }
    return ok;
  },
  async 'keys.unwrap'(c: C<'keys.unwrap'> | C<'access.end'>) {
    const db = c.env.DB, a = c.actor.account, w = await db.prepare('SELECT kind FROM wraps WHERE account = ? AND id = ?').bind(a, c.params.id).first<{ kind: keyof typeof WHO }>(); if (!w) throw new Refused('not_found', GONE);
    if (!await sure(db, [must(db, `${WAYS} AND id <> ?2`, a, c.params.id), db.prepare('DELETE FROM wraps WHERE account = ? AND id = ?').bind(a, c.params.id), noted(db, a, { passkey: 'A passkey can’t open your account key any more', device: 'A device can’t open your account key any more', recovery: 'Your recovery key was cancelled', trusted: 'Someone can’t help you back in any more' }[w.kind], c.place, c.now.getTime())]))
      throw new Refused('cannot', 'That’s the only way to open your account key. Add another one first.');
    warn(c, a, 'A way back in was taken away', 'If that wasn’t you, open this and choose This wasn’t me.'); return ok;
  },
  async 'keys.of'(c: C<'keys.of'>) {
    const a = await c.env.DB.prepare('SELECT * FROM accounts WHERE id = ? AND gone IS NULL').bind(c.params.account).first<Account>(), k = a && pair(a);
    if (!k) throw new Refused('not_found', 'They haven’t set up InFlite 2 yet.');
    const chat = c.query.chat ? await handleOf(c.env, a) : null; return { account: a.id, name: a.name, keys: k, ...(chat ? { chat } : {}) };
  },
};
async function owned(db: D1Database, account: string, ids: string[]) {
  for (const id of ids) if (!await db.prepare('SELECT 1 FROM passkeys WHERE id = ? AND account = ?').bind(id, account).first()) throw new Refused('cannot', 'That passkey isn’t one of yours.', { field: 'wraps' });
}
