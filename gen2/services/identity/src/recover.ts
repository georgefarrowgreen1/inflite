// Getting back in when every device is lost: with the recovery key, or with someone you trust. Either way what comes back
// is a locked copy of the account key, and only a device that has opened it may make a new passkey.
import { Refused } from '@inflite/contract';
import { askWords, checkOpened } from '@inflite/crypto';
import { hashText, iso, newId, same, secret } from '@inflite/server';
import { begin, checkBox, checkWrap, saveWrap, take } from './ceremonies.ts';
import { HOUR, MIN, type Any, type C } from './env.ts';
import { enter } from './signin.ts';
import { accountOf, knownAs, lockedOf, must, noted, parsed, plain, sure, taken, warn, wrapOut, type Account, type WrapOut } from './store.ts';
import { checkMade, toMake } from './webauthn.ts';

interface Recovery { id: string; secret: string; by: 'recovery' | 'trusted'; who: string | null; account: string | null; key: string | null; no: string; wrap: string | null; place: string | null; state: 'waiting' | 'ready' | 'refused' | 'done'; opened: number; created: number; expires: number }
const LONG = 15 * MIN, ok = { ok: true as const }, OVER = 'That’s run out. Start again.';
/** Who a name could be. An account's own id, its email address or its name all do. */
const COULD_BE = "(a.known = r.who OR lower(a.email) = r.who OR a.id = r.who) AND a.gone IS NULL AND NOT EXISTS (SELECT 1 FROM json_each(r.no) n WHERE n.value = a.id)";
async function mine(c: Any, id: string, given: string): Promise<Recovery | null> {
  const r = await c.env.DB.prepare('SELECT * FROM recoveries WHERE id = ? AND expires > ?').bind(id, c.now.getTime()).first<Recovery>(); return r && same(r.secret, await hashText(given)) && r.state !== 'done' ? r : null;
}
async function ready(c: Any, id: string, given: string): Promise<Recovery & { account: string }> { const r = await mine(c, id, given); if (r?.state !== 'ready' || !r.account) throw new Refused('not_found', OVER); return r as Recovery & { account: string }; }
type Ask = Pick<Recovery, 'id' | 'key' | 'expires' | 'place'> & { account: string; name: string; epoch: number; w_id: string };
/** What this helper's being asked, for people who chose them. */
const asksOf = async (c: Any, helper: string, id: string | null = null) => (await c.env.DB.prepare(`SELECT r.id, r.key, r.expires, r.place, a.id AS account, a.name, a.epoch, w.id AS w_id FROM wraps w JOIN accounts a ON a.id = w.account JOIN recoveries r ON r.by = 'trusted' AND r.state = 'waiting' AND r.expires > ?2 AND ${COULD_BE}
  WHERE w.kind = 'trusted' AND w.whose = ?1 AND (?3 IS NULL OR r.id = ?3) ORDER BY r.created DESC LIMIT 20`).bind(helper, c.now.getTime(), id).all<Ask>()).results;

export const recover = {
  async 'recover.start'(c: C<'recover.start'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), id = newId('rec'), s = secret();
    const add = (o: { who?: string; account?: string; key?: string; expires: number }) => db.prepare('INSERT INTO recoveries (id, secret, by, who, account, key, place, state, created, expires) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, hash, b.by, o.who ?? null, o.account ?? null, o.key ?? null, c.place, o.account ? 'ready' : 'waiting', now, o.expires);
    const hash = await hashText(s);
    if (b.by === 'recovery') {
      const { results } = await db.prepare("SELECT w.*, a.gone AS a_gone FROM wraps w JOIN accounts a ON a.id = w.account WHERE w.kind = 'recovery' AND w.whose = ? AND w.epoch = a.epoch AND a.gone IS NULL").bind(b.account.trim().toUpperCase()).all<Parameters<typeof wrapOut>[0] & { account: string; proof: string }>();
      const proof = await hashText(b.proof ?? ''), w = results.find((x) => same(x.proof, proof));
      // (the same whichever part is wrong, so it can't be used to learn whether a key exists)
      if (!w) throw new Refused('cannot', 'That recovery key isn’t right, or isn’t in use any more. Check each part of it.', { field: 'proof' });
      const expires = now + LONG; await db.batch([add({ account: w.account, expires }), noted(db, w.account, 'Your recovery key was used', c.place, now)]);
      warn(c, w.account, 'Your recovery key was used', `${c.place ? `Near ${c.place}. ` : ''}If it wasn’t you, open this and choose This wasn’t me.`);
      return { id, secret: s, wrap: wrapOut(w), sealed: (await lockedOf(db, w.account)).sealed, expires: iso(expires) };
    }
    if (!b.key) throw new Refused('bad_request', 'This device’s key is missing.', { field: 'key' }); await checkBox(b.key);
    const who = knownAs(b.account), expires = now + HOUR; if (!who) throw new Refused('bad_request', 'Say what you’re called on InFlite.', { field: 'account' });
    await add({ who, key: b.key, expires }).run();
    // (what's said back is the same whoever that is, and if it's nobody. Told a few times at most, however often it's asked)
    const { results } = await db.prepare(`SELECT a.id, a.name, w.whose, (SELECT COUNT(*) FROM recoveries x WHERE x.who = r.who AND x.state = 'waiting' AND x.expires > ?2) AS many FROM recoveries r JOIN accounts a ON ${COULD_BE} JOIN wraps w ON w.account = a.id AND w.kind = 'trusted' WHERE r.id = ?1 LIMIT 50`).bind(id, now).all<{ id: string; name: string; whose: string; many: number }>();
    if (results.length && results[0]!.many <= 3) {
      for (const h of results) c.tell({ account: h.whose, title: `Someone says they’re ${h.name}, and is locked out`, body: 'Call them before you help. They have two words to read to you.', url: '/settings/access', tag: `help-${id}` });
      for (const a of new Map(results.map((h) => [h.id, h.name])).keys()) c.tell({ account: a, title: 'Someone’s asking to get back into your account', body: 'They’ve asked the people you trust. If it isn’t you, tell those people not to help.', url: '/settings/access', tag: `help-${id}` });
    }
    return { id, secret: s, code: await askWords(id, b.key), expires: iso(expires) };
  },
  async 'recover.wait'(c: C<'recover.wait'>): Promise<{ state: 'waiting' | 'ready' | 'refused' | 'expired'; wrap?: WrapOut; sealed?: Awaited<ReturnType<typeof lockedOf>>['sealed'] }> {
    const r = await mine(c, c.params.id, c.body.secret); if (!r || r.state === 'done') return { state: 'expired' };
    if (r.state !== 'ready') return { state: r.state };
    return { state: 'ready', ...(r.wrap ? { wrap: parsed<WrapOut>(r.wrap)! } : {}), sealed: (await lockedOf(c.env.DB, r.account!)).sealed };
  },
  async 'recover.asks'(c: C<'recover.asks'>) {
    const all = await asksOf(c, c.actor.account), { results } = await c.env.DB.prepare("SELECT * FROM wraps WHERE kind = 'trusted' AND whose = ?").bind(c.actor.account).all<Parameters<typeof wrapOut>[0]>();
    return { asks: await Promise.all(all.flatMap((r) => { const w = results.find((x) => x.id === r.w_id); return w ? [(async () => ({ id: r.id, name: r.name, code: await askWords(r.id, r.key!), key: r.key!, wrap: wrapOut(w), expires: iso(r.expires) }))()] : []; })) };
  },
  async 'recover.help'(c: C<'recover.help'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), all = await asksOf(c, c.actor.account, c.params.id), r = all[0]; if (!r) throw new Refused('not_found', 'They aren’t asking any more.');
    if (!b.yes) {
      // (it isn't them, as far as anyone this helper was chosen by goes. Someone else of that name may still be asking someone else)
      for (const x of all) await db.batch([db.prepare("UPDATE recoveries SET no = json_insert(no, '$[#]', ?2) WHERE id = ?1 AND state = 'waiting'").bind(r.id, x.account), noted(db, x.account, 'Someone asking to get back in was turned away', r.place, now)]);
      await db.prepare(`UPDATE recoveries AS r SET state = 'refused' WHERE r.id = ? AND r.state = 'waiting' AND NOT EXISTS (SELECT 1 FROM accounts a JOIN wraps w ON w.account = a.id AND w.kind = 'trusted' WHERE ${COULD_BE})`).bind(r.id).run(); return ok;
    }
    if (all.length > 1) throw new Refused('cannot', 'Two people who chose you have that name. Ask them to start again with their email address.', { field: 'account' });
    if (!b.code || !same(plain(b.code).toLowerCase(), await askWords(r.id, r.key!))) throw new Refused('cannot', 'Those aren’t the two words on their screen. Call them and check.', { field: 'code' });
    if (!b.wrap) throw new Refused('bad_request', 'Their key hasn’t been locked for them yet.', { field: 'wrap' });
    const wrap: WrapOut = { ...checkWrap(b.wrap, r.epoch, ['device']), created: iso(now) }, helper = await accountOf(db, c.actor.account);
    if (!await sure(db, [
      must(db, "SELECT 1 FROM recoveries WHERE id = ?1 AND state = 'waiting'", r.id), must(db, "SELECT 1 FROM wraps WHERE account = ?1 AND id = ?2 AND kind = 'trusted'", r.account, r.w_id), must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', r.account, r.epoch),
      db.prepare("UPDATE recoveries SET state = 'ready', account = ?2, wrap = ?3, expires = MAX(expires, ?4) WHERE id = ?1").bind(r.id, r.account, JSON.stringify(wrap), now + LONG), noted(db, r.account, `${helper.name} helped someone back in as you`, r.place, now),
    ])) throw new Refused('not_found', 'They aren’t asking any more.');
    warn(c, r.account, `${helper.name} is letting you back in`, 'If you aren’t locked out, open this now and choose This wasn’t me.'); return ok;
  },
  async 'recover.passkey'(c: C<'recover.passkey'>) {
    const r = await ready(c, c.params.id, c.body.secret), a = await accountOf(c.env.DB, r.account);
    if (!a.sign || !await checkOpened(a.sign, r.id, c.body.proof)) throw new Refused('not_allowed', 'Your account key hasn’t been opened on this device.', { field: 'proof' });
    await c.env.DB.prepare('UPDATE recoveries SET opened = 1 WHERE id = ?').bind(r.id).run();
    const { id, challenge } = await begin(c, 'recover', { rp: c.env.RP_ID }, { account: a.id, session: r.id }); return { ceremony: id, options: toMake({ challenge, rp: c.env.RP_ID, user: a.id, name: a.name, not: [] }) };
  },
  async 'recover.finish'(c: C<'recover.finish'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), r = await ready(c, c.params.id, b.secret), { expected } = await take(c, b.ceremony, ['recover'], { account: r.account, session: r.id }), p = await checkMade(b.credential, expected), a: Account = await accountOf(db, r.account);
    checkWrap(b.wrap, a.epoch, ['passkey']); if (b.wrap.for !== p.id) throw new Refused('bad_request', 'That locked key is for another passkey.', { field: 'wrap' });
    try {
      const { me } = await enter(c, a, { device: b.device, proved: true, passkey: p.id, say: r.by === 'recovery' ? 'Got back in with your recovery key' : 'Got back in with someone’s help' }, [
        must(db, "SELECT 1 FROM recoveries WHERE id = ?1 AND state = 'ready' AND opened = 1", r.id), must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a.id, b.wrap.epoch),
        db.prepare('INSERT INTO passkeys (id, account, key, alg, count, rp, label, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(p.id, a.id, p.key, p.alg, p.count, p.rp, plain(b.device) || null, now),
        ...await saveWrap(db, a.id, b.wrap, now), db.prepare("UPDATE recoveries SET state = 'done', wrap = NULL WHERE id = ?").bind(r.id),
      ]);
      return { me };
    } catch (e) { if (taken(e, 'passkeys.id') || taken(e, 'wraps.')) throw new Refused('already_done', 'That passkey is already here. Sign in with it instead.', { field: 'passkey' }); throw e; }
  },
};
