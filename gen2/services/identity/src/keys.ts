// Passkeys, and the locked copies of the account key. Nothing here can open one.
import { Refused } from '@inflite/contract';
import { checkOpened, renewalText, secondText } from '@inflite/crypto';
import { begin, checkBox, checkKem, checkKeys, checkSealed, checkWrap, fits, LATE, pubOf, saveSealed, saveWrap, take } from './ceremonies.ts';
import { asideAt, cleared, helpedBy, openFor, putAside, shutFor, startAgain, tellOpen } from './earlier.ts';
import type { C, Env } from './env.ts';
import { handleOf, oldKeys, ownWay } from './gen1.ts';
import { chatPub, secondPub } from './older.ts';
import { accountOf, CAME_BACK, lockedOf, must, noted, OPENS, plain, provedOf, sure, taken, warn, type Account, type PasskeyRow } from './store.ts';
import { checkMade, toMake } from './webauthn.ts';

const ok = { ok: true as const }, fresh = (c: { actor: { fresh: boolean } }) => { if (!c.actor.fresh) throw new Refused('confirm'); };
const none = () => new Refused('cannot', 'Set up your account key first.', { field: 'epoch' });
const GONE = 'That isn’t one of yours any more.';
/** Ways into the account key that don't rest on a device being signed in already. */
const WAYS = `SELECT 1 FROM wraps w WHERE account = ?1 AND ${OPENS}`;
/** Sign-in ?2 was let in by another device and has never shown it's them itself, and the key opens only for a passkey that's off the
 *  account. So nothing on this device can confirm, and showing that the account key's open here stands in its place, for adding a passkey that holds it. */
const LET_IN = `SELECT 1 FROM sessions s WHERE s.id = ?2 AND s.account = ?1 AND s.proved = 0 AND EXISTS (SELECT 1 FROM wraps w WHERE w.account = ?1 AND w.kind = 'passkey') AND NOT EXISTS (${WAYS} AND w.kind = 'passkey')`;
/** The first-generation account behind ?1 has gone, and they've no way in of their own: at most a passkey from the old address, which many
 *  browsers won't use here. Sign-in ?2 is from before it went, so it may add their first passkey here without confirming, and only that one. */
const FIRST = `SELECT 1 FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.id = ?2 AND a.id = ?1 AND s.created < a.gen1_gone AND NOT ${ownWay('?1', '?3')} UNION ALL ${CAME_BACK}`;
/** Whether this sign-in may do that, for `signin.start` to say so in place of asking for a passkey they don't have. */
export const firstIsNext = async (c: Pick<C<'passkey.start'>, 'env'> & { actor: Pick<C<'passkey.start'>['actor'], 'account' | 'access' | 'via'> }) => c.actor.via === 'session' && !!await c.env.DB.prepare(FIRST).bind(c.actor.account, c.actor.access, c.env.RP_ID).first();

export const passkeys = {
  async 'passkey.start'(c: C<'passkey.start'>) {
    const a = await accountOf(c.env.DB, c.actor.account), rp = c.env.RP_ID, proof = c.actor.via === 'session' && !c.actor.fresh ? c.body.proof : undefined;
    const opened = !!proof && !!a.sign && !!await c.env.DB.prepare(LET_IN).bind(a.id, c.actor.access).first() && await checkOpened(a.sign, `passkey:${c.actor.access}`, proof), first = !opened && !c.actor.fresh && await firstIsNext(c); if (!opened && !first) fresh(c);
    const { results } = await c.env.DB.prepare('SELECT id FROM passkeys WHERE account = ? AND rp = ?').bind(a.id, rp).all<{ id: string }>();
    if (results.length >= 20) throw new Refused('cannot', 'You have 20 passkeys. Remove one first.');
    const { id, challenge } = await begin(c, 'passkey', { rp, opened, first }, { account: a.id, session: c.actor.access });
    return { ceremony: id, options: toMake({ challenge, rp, user: a.id, name: a.name, not: results.map((p) => p.id) }) };
  },
  async 'passkey.finish'(c: C<'passkey.finish'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), a = await accountOf(db, c.actor.account), { expected, data: { opened, first } } = await take<{ rp: string; opened?: boolean; first?: boolean }>(c, b.ceremony, ['passkey'], { account: a.id, session: c.actor.access }), p = await checkMade(b.credential, expected);
    if (b.wrap) { if (!a.epoch) throw none(); checkWrap(b.wrap, a.epoch, ['passkey']); if (b.wrap.for !== p.id) throw new Refused('bad_request', 'That locked key is for another passkey.', { field: 'wrap' }); }
    // (added without confirming, it's there to open the key, and nothing goes to make room for it)
    if (opened && !b.wrap) throw new Refused('cannot', 'That passkey can’t hold your account key, so it wasn’t added. Do this on a phone or computer whose passkeys can, such as one with a fingerprint or face.', { field: 'wrap' });
    if (opened && b.replaces) throw new Refused('cannot', 'Add the passkey first, then remove the other one.', { field: 'replaces' });
    if (b.replaces === p.id) throw new Refused('bad_request', 'A passkey can’t take its own place.', { field: 'replaces' });
    // (nor when it's their first: one from the old address stays beside it, to be taken off once they can confirm)
    const old = b.replaces && !first ? await db.prepare('SELECT id FROM passkeys WHERE id = ? AND account = ?').bind(b.replaces, a.id).first<{ id: string }>() : null; if (b.replaces && !first && !old) throw new Refused('not_found', 'The passkey this replaces isn’t yours any more.', { field: 'replaces' });
    // (without its own copy of the key the new one can't open what the old one could, so the old one stays)
    if (old && !b.wrap && await db.prepare("SELECT 1 FROM wraps WHERE account = ? AND kind = 'passkey' AND whose = ?").bind(a.id, old.id).first()) throw new Refused('cannot', 'The new passkey needs its own copy of your account key before it can replace that one.', { field: 'wrap' });
    try {
      if (!await sure(db, [
        must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a.id, a.epoch), must(db, 'SELECT 1 FROM sessions WHERE id = ?1 AND account = ?2', c.actor.access, a.id), opened && must(db, LET_IN, a.id, c.actor.access), first && must(db, FIRST, a.id, c.actor.access, c.env.RP_ID), old && must(db, 'SELECT 1 FROM passkeys WHERE id = ?1 AND account = ?2', old.id, a.id),
        db.prepare('INSERT INTO passkeys (id, account, key, alg, count, rp, label, by, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(p.id, a.id, p.key, p.alg, p.count, p.rp, plain(c.agent ? device(c.agent) : '') || null, c.actor.access, now),
        ...(b.wrap ? await saveWrap(db, a.id, b.wrap, now) : []), ...(old ? drop(db, a.id, old.id, true, true) : []),
        noted(db, a.id, old ? 'Replaced a passkey' : 'Added a passkey', c.place, now),
      ])) throw new Refused('changed_elsewhere', LATE);
    } catch (e) { if (taken(e, 'passkeys.id')) throw new Refused('already_done', 'That passkey is already here.', { field: 'passkey' }); if (taken(e, 'wraps.')) throw new Refused('already_done'); throw e; }
    const to = first && provedOf(a), title = old ? 'A passkey was replaced' : 'A passkey was added', body = 'If that wasn’t you, open this and choose This wasn’t me.'; warn(c, a.id, title, body);
    // (nobody confirmed that one, so an address that's been shown to be theirs is written to as well)
    return { id: p.id, ...(to ? { post: { to, kind: 'security' as const, values: { title, body, url: '/settings/access' } } } : {}) };
  },
  /** For the status page, where only one that works here can be used. Nothing else of the owner's is told. */
  async 'identity.owners'(c: C<'identity.owners'>) { return { keys: (await c.env.DB.prepare("SELECT p.id, p.key, p.alg, p.count FROM passkeys p JOIN accounts a ON a.id = p.account WHERE a.role = 'owner' AND a.gone IS NULL AND p.rp = ? ORDER BY p.created LIMIT 50").bind(c.env.RP_ID).all<Pick<PasskeyRow, 'id' | 'key' | 'alg' | 'count'>>()).results }; },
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
/** Off the account for good: one that came from the first generation isn't brought back by the next sign-in. `swapped`: a new one took its place, so nobody's said it isn't to be trusted. */
export const drop = (db: D1Database, account: string, id: string, wrap = true, swapped = false) => [
  db.prepare('INSERT OR IGNORE INTO removed (id, account, swapped) SELECT id, account, ?3 FROM passkeys WHERE id = ?1 AND account = ?2 AND (carried = 1 OR EXISTS (SELECT 1 FROM accounts a WHERE a.id = ?2 AND a.gen1 IS NOT NULL))').bind(id, account, swapped ? 1 : 0),
  ...(wrap ? [db.prepare("DELETE FROM wraps WHERE account = ? AND kind = 'passkey' AND whose = ?").bind(account, id)] : []), db.prepare('DELETE FROM passkeys WHERE id = ? AND account = ?').bind(id, account),
];

const pair = (a: Account) => a.box && a.sign ? { box: a.box, sign: a.sign } : null;
const WHO = { passkey: 'A passkey can open your account key', device: 'A device can open your account key', recovery: 'A new recovery key was made', trusted: 'You chose someone to help you back in' } as const;
/** How long Chat waits to hear what someone goes by in the older one. They can open their chats without it, and it's asked again the next time. */
const HANDLE = 2000;
export const keys = {
  async 'keys.get'(c: C<'keys.get'>) {
    const a = await accountOf(c.env.DB, c.actor.account), { wraps, sealed } = await lockedOf(c.env.DB, a.id);
    const old = c.actor.fresh && c.actor.via === 'session' && (c.query.old || !sealed.some((s) => s.name === 'chat')) ? await oldKeys(c.env, a).catch((e: unknown) => {
      // (with no key yet, one made without the old one would leave their conversations behind, so it has to be known. After that it can wait)
      if (a.epoch && e instanceof Refused) return null; throw e;
    }) : null;
    return { epoch: a.epoch, keys: pair(a), wraps, sealed, old };
  },
  async 'keys.start'(c: C<'keys.start'>) {
    const b = c.body, db = c.env.DB, had = await accountOf(db, c.actor.account), a = had.id, now = c.now.getTime(), again = !!b.again && had.epoch > 0, to = again ? had.epoch + 1 : 1; await checkKeys(b.keys, b.sealed); checkSealed(b.sealed, to);
    for (const w of b.wraps) checkWrap(w, to, ['passkey', 'recovery', 'device']); if (!b.wraps.some((w) => w.kind !== 'device')) throw new Refused('bad_request', 'Your account key has to be locked with a passkey or a recovery key.', { field: 'wraps' });
    await owned(db, a, b.wraps.filter((w) => w.kind === 'passkey').map((w) => w.for)); const aside = again ? await startAgain(c, had) : null;
    try {
      if (!await sure(db, [
        must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a, to - 1), ...(aside?.first ?? []), db.prepare('UPDATE accounts SET epoch = ?, box = ?, sign = ?, renew = 0 WHERE id = ?').bind(to, b.keys.box, b.keys.sign, a),
        ...(await Promise.all(b.wraps.map((w) => saveWrap(db, a, w, now)))).flat(), ...b.sealed.map((s) => saveSealed(db, a, s, pubOf(s.name, b.keys))), noted(db, a, again ? 'Started again with a new account key' : 'Set up your account key', c.place, now),
      ])) throw again ? new Refused('changed_elsewhere', LATE) : new Refused('already_done', 'Your account key was set up on another device. Open InFlite again to use it.');
    } catch (e) { if (taken(e, 'wraps.')) throw new Refused('bad_request', 'Two of those locked keys are the same.', { field: 'wraps' }); throw e; }
    c.touch(a, 'account'); return { ...ok, ...aside?.after() };
  },
  async 'keys.seal'(c: C<'keys.seal'>) {
    const b = c.body, db = c.env.DB, a = await accountOf(db, c.actor.account), name = c.params.name; if (!a.epoch) throw none(); fits(b, a.epoch);
    const had = await db.prepare('SELECT pub FROM sealed WHERE account = ? AND name = ?').bind(a.id, name).first<{ pub: string | null }>(); if (had && name !== 'kem' || name === 'chat') fresh(c);
    if (name === 'box' || name === 'sign') { if (b.pub !== a[name]) throw new Refused('cannot', 'That isn’t the key this account has.', { field: 'pub' }); }
    else if (name === 'chat') { if (!b.pub) throw new Refused('bad_request', 'Say which key that is.', { field: 'pub' }); await checkBox(b.pub, 'pub'); if (!b.proof || !await checkOpened(a.sign!, `chat:${await secondText(b, b.pub)}`, b.proof)) throw new Refused('not_allowed', 'Your account key hasn’t been opened on this device.', { field: 'proof' }); }
    // (the first stays for as long as the account key does: what's locked to it couldn't be opened with another)
    else if (name === 'kem') { if (had) throw new Refused('changed_elsewhere', LATE); if (!b.pub) throw new Refused('bad_request', 'Say which key that is.', { field: 'pub' }); await checkKem(b.pub, 'pub'); if (!b.proof || !await checkOpened(a.sign!, await secondText(b, b.pub), b.proof)) throw new Refused('not_allowed', 'Your account key hasn’t been opened on this device.', { field: 'proof' }); }
    // (Ask's first is kept by whichever device gets here first; anything else is for someone who's just shown it's them)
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
      if (!w.pub) throw new Refused('bad_request', 'Say which key of theirs that’s locked to.', { field: 'pub' }); if (w.pub !== helper.box) throw new Refused('changed_elsewhere', `${helper.name} has a new key since you looked. Choose them again.`);
    }
    const most = { passkey: 20, device: 30, trusted: 5 }[w.kind as 'passkey'] ?? 1000, others = "SELECT 1 WHERE (SELECT COUNT(*) FROM wraps WHERE account = ?1 AND kind = ?2 AND whose <> ?3) < ?4", room = [a.id, w.kind, w.for, most];
    if (!await db.prepare(others).bind(...room).first()) throw new Refused('cannot', w.kind === 'trusted' ? 'You can choose five people. Remove one first.' : 'There are too many of those. Remove one first.');
    try {
      if (!await sure(db, [
        must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a.id, w.epoch), must(db, others, ...room), ...await saveWrap(db, a.id, w, now, helper?.box),
        helper && must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND box = ?2', helper.id, w.pub), noted(db, a.id, WHO[w.kind as keyof typeof WHO], c.place, now),
      ])) throw new Refused('changed_elsewhere', LATE);
    } catch (e) { if (taken(e, 'wraps.')) throw new Refused('already_done'); throw e; }
    if (w.kind === 'device') c.touch(a.id, 'account'); else warn(c, a.id, WHO[w.kind as keyof typeof WHO], 'If that wasn’t you, open this and choose This wasn’t me.');
    if (helper) { c.tell({ account: helper.id, title: `${a.name} chose you to help them back in`, body: 'If they lose their devices, you can let them in again. They’re told whenever you do.', url: '/settings/access', tag: 'trusted', kind: 'account' }); c.touch(helper.id, 'account'); }
    return ok;
  },
  async 'keys.unwrap'(c: C<'keys.unwrap'> | C<'access.end'>) {
    const db = c.env.DB, a = c.actor.account, w = await db.prepare('SELECT kind FROM wraps WHERE account = ? AND id = ?').bind(a, c.params.id).first<{ kind: keyof typeof WHO }>(); if (!w) throw new Refused('not_found', GONE);
    if (!await sure(db, [must(db, `${WAYS} AND id <> ?2`, a, c.params.id), db.prepare('DELETE FROM wraps WHERE account = ? AND id = ?').bind(a, c.params.id), w.kind === 'recovery' || w.kind === 'trusted' ? toRenew(db, a) : null, noted(db, a, { passkey: 'A passkey can’t open your account key any more', device: 'A device can’t open your account key any more', recovery: 'Your recovery key was cancelled', trusted: 'Someone can’t help you back in any more' }[w.kind], c.place, c.now.getTime())]))
      throw new Refused('cannot', 'That’s the only way to open your account key. Add another one first.');
    warn(c, a, 'A way back in was taken away', 'If that wasn’t you, open this and choose This wasn’t me.'); return ok;
  },
  /** They've blocked someone who could let them back in, and who would be asked to: that ends with it. Only `account` is told. If nothing else opens their key it's
   *  left, as they'd lose everything it locks, and they're asked for another way first. */
  async 'keys.parted'(c: C<'keys.parted'>) {
    const db = c.env.DB, { account: a, other } = c.body; if (c.actor.via !== 'system' || c.actor.account !== a) throw new Refused('not_allowed');
    const w = await db.prepare("SELECT w.id, h.name FROM wraps w LEFT JOIN accounts h ON h.id = w.whose WHERE w.account = ?1 AND w.kind = 'trusted' AND w.whose = ?2").bind(a, other).first<{ id: string; name: string | null }>(); if (!w) return ok; const who = w.name ?? 'Someone you blocked';
    const went = await sure(db, [must(db, `${WAYS} AND id <> ?2 UNION ALL SELECT 1 FROM wraps WHERE account = ?1 AND id = ?2 AND shut IS NOT NULL`, a, w.id), db.prepare('DELETE FROM wraps WHERE account = ? AND id = ?').bind(a, w.id), toRenew(db, a), noted(db, a, 'Someone you blocked can’t help you back in any more', null, c.now.getTime())]);
    if (went) c.tell({ account: a, title: `${who} can’t help you back in any more`, body: 'You blocked them. If you’d like someone else to be able to, choose them in Settings.', url: '/settings/recovery', tag: 'trusted', kind: 'account' });
    else c.tell({ account: a, title: `${who} can still help you back in`, body: 'You blocked them, but they’re the only way back in you have. Add another way in Settings, then remove them.', url: '/settings/recovery', tag: 'trusted', kind: 'account' });
    c.touch(a, 'account'); return ok;
  },
  /** Every part changes together or none does. What's here is locked, so whether the new key opens it is for the device to know. `over`: made from an earlier one
   *  that somebody else started again without. The present one's put aside in its turn, and the number still goes on: a sealed note says which it takes. */
  async 'keys.replace'(c: C<'keys.replace'>) {
    const b = c.body, db = c.env.DB, a = await accountOf(db, c.actor.account), now = c.now.getTime(), to = a.epoch + 1; if (!a.epoch) throw none(); const o = b.over ? await asideAt(db, a.id, b.from, now) : null;
    if (b.over && !o) throw new Refused('not_found', 'Your earlier key isn’t here any more.', { field: 'from' }); if (!o && a.epoch !== b.from) throw new Refused('changed_elsewhere', LATE, { current: a.epoch });
    if (!await checkOpened(o?.sign ?? a.sign!, await renewalText(b), b.proof)) throw new Refused('not_allowed', 'Your account key hasn’t been opened on this device.', { field: 'proof' });
    await checkKeys(b.keys, b.sealed); if ([a, o].some((k) => k && (b.keys.box === k.box || b.keys.sign === k.sign))) throw new Refused('bad_request', 'That’s the key you have.', { field: 'keys' }); checkSealed(b.sealed, to);
    for (const w of b.wraps) checkWrap(w, to, ['passkey', 'recovery']); await owned(db, a.id, b.wraps.filter((w) => w.kind === 'passkey').map((w) => w.for));
    const had = o?.sealed ?? (await db.prepare('SELECT name, pub FROM sealed WHERE account = ?').bind(a.id).all<{ name: string; pub: string | null }>()).results, chat = had.find((s) => s.name === 'chat')?.pub ?? (o ?? a).box, names = new Set<string>(b.sealed.map((s) => s.name)), kem = had.find((s) => s.name === 'kem');
    // (there's only ever one second key for an account key, so whoever has one open has this one. Which public half it was put there with is no matter: whoever else had the account key could have put a wrong one)
    // (nothing they have is lost on the way: not their conversations, not their second key, not what Ask remembers, not what older notes are locked with)
    if (b.chat !== chat || !!kem !== !!b.kem || !['chat', 'was', ...had.map((s) => s.name)].every((n) => names.has(n))) throw new Refused('cannot', 'Some of what your key opens would be left behind, so nothing’s changed.', { field: 'sealed' });
    // (what others locked to the key that's going aside was locked to whoever made it. What they had locked to the earlier one opens again)
    const all = await helpedBy(db, a.id), theirs = all.filter((x) => o ? x.shut === o.epoch : x.shut === null), wrong = o ? all.filter((x) => x.shut === null) : [], says = b.others ? `${a.name} replaced a key someone else may have had` : o ? `${a.name} can help you back in again` : `${a.name} has a new key`;
    const held = "kind = 'trusted' AND whose = ?1 AND shut IS NULL", other = `EXISTS (SELECT 1 FROM wraps w WHERE w.account = wraps.account AND NOT (w.kind = 'trusted' AND w.whose = ?1) AND ${OPENS})`;
    try {
      if (!await sure(db, [
        must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a.id, a.epoch), !o && !kem && must(db, "SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM sealed WHERE account = ?1 AND name = 'kem')", a.id), ...(o ? [must(db, 'SELECT 1 FROM old_keys WHERE account = ?1 AND epoch = ?2', a.id, o.epoch), putAside(db, a.id, now, true), db.prepare('DELETE FROM old_keys WHERE account = ? AND epoch = ?').bind(a.id, o.epoch)] : []), db.prepare('UPDATE accounts SET epoch = ?2, box = ?3, sign = ?4, renew = 0 WHERE id = ?1').bind(a.id, to, b.keys.box, b.keys.sign),
        ...cleared(db, a.id),
        ...(await Promise.all(b.wraps.map((w) => saveWrap(db, a.id, w, now)))).flat(), ...b.sealed.map((s) => saveSealed(db, a.id, s, pubOf(s.name, b.keys, b.chat))),
        ...(o ? [shutFor(db, a.id, a.epoch), db.prepare("UPDATE accounts SET renew = 1 WHERE epoch > 0 AND id IN (SELECT account FROM wraps WHERE kind = 'trusted' AND whose = ?1 AND shut = ?2)").bind(a.id, a.epoch), openFor(db, a.id, o.epoch)] : []),
        // (what others had locked to the old key goes with it, unless it's the only way they have, and they're asked to have a new key too)
        ...(b.others ? [db.prepare(`UPDATE accounts SET renew = 1 WHERE id IN (SELECT account FROM wraps WHERE ${held})`).bind(a.id), db.prepare(`DELETE FROM wraps WHERE ${held} AND ${other}`).bind(a.id)] : []),
        ...theirs.map((x) => noted(db, x.account, says, null, now)), ...wrong.map((x) => noted(db, x.account, `${a.name} replaced a key someone else may have had`, null, now)), noted(db, a.id, o ? 'Put a new key in place of one that wasn’t yours' : 'Replaced your account key', c.place, now),
      ])) throw new Refused('changed_elsewhere', LATE);
    } catch (e) { if (taken(e, 'wraps.')) throw new Refused('bad_request', 'Two of those locked keys are the same.', { field: 'wraps' }); throw e; }
    warn(c, a.id, o ? 'Your earlier key has taken its place back' : 'Your account key was replaced', 'If that wasn’t you, open this and choose This wasn’t me.'); if (o && !b.others) tellOpen(c, a.name, theirs.map((x) => x.account));
    for (const x of o && !b.others ? wrong : [...theirs, ...wrong]) {
      c.tell({ account: x.account, ...(b.others || o ? { title: `Someone else may have had ${a.name}’s key`, body: 'They could have opened yours with it. Replace your key in Settings, then choose them again.' } : { title: `${a.name} has a new key`, body: 'They can still help you back in. Choose them again when you have a moment, so that it’s their new key that does.' }), url: '/settings/recovery', tag: 'trusted', kind: 'account' }); c.touch(x.account, 'account');
    }
    return ok;
  },
  async 'keys.of'(c: C<'keys.of'>) {
    const a = await c.env.DB.prepare('SELECT * FROM accounts WHERE id = ? AND gone IS NULL').bind(c.params.account).first<Account>(), k = a && pair(a);
    if (!k) throw new Refused('not_found', 'They haven’t set up InFlite 2 yet.');
    const [chat, kem] = await Promise.all([c.query.chat ? handleOf(c.env, a) : null, secondPub(c.env, a.id)]); return { account: a.id, name: a.name, keys: { ...k, ...(kem ? { kem } : {}) }, ...(chat ? { chat } : {}) };
  },
  /** Who someone is, for the front door to give to Chat: so the key that's locked to there is the account's, and never one a page has named. */
  async 'keys.chat'(c: C<'keys.chat'>) {
    const db = c.env.DB, id = c.params.account; let late: ReturnType<typeof setTimeout> | undefined;
    const handle = await Promise.race([handleOf(c.env, await accountOf(db, id)).catch(() => null), new Promise<null>((ok) => { late = setTimeout(ok, HANDLE, null); })]).finally(() => clearTimeout(late));
    // (looked at last: a key brought or a name changed while the older one was asked has been given to Chat by now, and mustn't be put back)
    const [a, kem] = await Promise.all([accountOf(db, id), secondPub(c.env, id)]); return { key: await chatPub(c.env, a), ...(kem ? { kem } : {}), name: a.name, ...(handle ? { handle } : {}), ...(a.gen1 && !a.gen1_wanted ? { gen1: a.gen1 } : {}) };
  },
};
/** Someone else may have the account key: they're asked to replace it. */
export const toRenew = (db: D1Database, account: string) => db.prepare('UPDATE accounts SET renew = 1 WHERE id = ? AND epoch > 0').bind(account);
async function owned(db: D1Database, account: string, ids: string[]) {
  for (const id of ids) if (!await db.prepare('SELECT 1 FROM passkeys WHERE id = ? AND account = ?').bind(id, account).first()) throw new Refused('cannot', 'That passkey isn’t one of yours.', { field: 'wraps' });
}
