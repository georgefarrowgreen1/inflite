// Getting back in when every device is lost: with the recovery key, or with someone you trust. Either way what comes back
// is a locked copy of the account key, and only a device that has opened it may make a new passkey.
//
// With someone you trust, each side sends its part of the two words before it learns the other's (docs/keys.md, "The two words"):
// start: a hash of the asking device's key and nonce → answer: the helper's part → wait: the key and nonce → help: the words, as they were said.
// While the account is still being used it then waits a day, and any of its own devices can stop it.
import { Refused, type BodyOf } from '@inflite/contract';
import { askWords, checkOpened, keptTo } from '@inflite/crypto';
import { hashText, iso, newId, same, secret } from '@inflite/server';
import { stopMine } from './back.ts';
import { begin, checkBox, checkKem, checkWrap, saveWrap, take } from './ceremonies.ts';
import { asideAt, type Aside } from './earlier.ts';
import { DAY, HOUR, MIN, type Any, type C } from './env.ts';
import { enter } from './signin.ts';
import { accountOf, knownAs, lockedOf, must, noted, notice, parsed, plain, PROVED as theirs, provedOf, sure, taken, usedSince, warn, wrapOut, type Account, type WrapOut } from './store.ts';
import { checkMade, toMake } from './webauthn.ts';

interface Recovery {
  id: string; secret: string; by: 'recovery' | 'trusted'; who: string | null; account: string | null; no: string; place: string | null; hash: string | null; part: string | null; key: string | null; nonce: string | null; kem: string | null; helper: string | null; wrap: string | null; via: string | null;
  helping: string | null; state: 'waiting' | 'answered' | 'ready' | 'refused' | 'done'; opened: number; helped: number | null; ready: number; created: number; seen: number; expires: number;
}
const LONG = 15 * MIN, HOLD = DAY, IN_USE = 7 * DAY, MOST = 50, ok = { ok: true as const }, OVER = 'That’s run out. Start again.', NOT_ASKING = 'They aren’t asking any more.';
/** The recovery key it was started with opens one that's put aside, `o`. */
const ASIDE = "old_keys o, json_each(o.body, '$.wraps') j WHERE o.account = r.account AND o.until > unixepoch() * 1000 AND j.value ->> 'id' = r.via AND j.value ->> 'proof' IS NOT NULL";
/** The locked key it rests on is still there: the recovery key it was started with, or the trust of whoever helped. */
export const VIA = `(EXISTS (SELECT 1 FROM wraps v WHERE v.account = r.account AND v.id = r.via) OR EXISTS (SELECT 1 FROM ${ASIDE}))`;
export const GOING_ON = `r.state = 'ready' AND r.expires > unixepoch() * 1000 AND ${VIA}`;
type Alike = (known: string, who: string) => string;
const exactly: Alike = (known, who) => `${known} = ${who}`;
/** For a helper a first name will do, whichever of the two it's missing from: it's how they'd say it. */
const byFirst: Alike = (known, who) => `(${known} = ${who} OR substr(${known}, 1, length(${who}) + 1) = ${who} || ' ' OR substr(${who}, 1, length(${known}) + 1) = ${known} || ' ')`;
/** A name `a` had until lately still finds it, or changing it on a lost device would hide whoever's locked out. One it had for
 *  less than a week only does while nobody else goes by it. */
const had = (a: string, who: string, as = exactly) => `f.account = ${a}.id AND ${as('f.known', who)} AND f.until > unixepoch() * 1000 AND (f.held >= ${7 * DAY} OR NOT EXISTS (SELECT 1 FROM accounts n WHERE n.id <> ${a}.id AND n.gone IS NULL AND ${as('n.known', who)}))`;
/** Whether `who` is a way of saying account `a`: its own id or its email address; or its name, when that isn't anyone's id or address. */
const called = (a: string, who: string, as = exactly) => `(${a}.id = ${who} OR ${theirs(a)} = ${who} OR ((${as(`${a}.known`, who)} OR EXISTS (SELECT 1 FROM names f WHERE ${had(a, who, as)})) AND NOT EXISTS (SELECT 1 FROM accounts o WHERE (o.id = ${who} OR ${theirs('o')} = ${who}) AND o.gone IS NULL)))`;
/** Whoever answered in the place of the one who was meant isn't asked again for that account (`instead`). They may be the right one for another. */
const NOT_BY = 'by:', notBy = (account: string, helper: string) => `${NOT_BY}${account}:${helper}`;
/** `a` could be the one asking in `r`, and `h` the one they say they're asking. `still`: and nobody of `a`'s has said no to it. */
const couldBe = (r = 'r', h = 'h', still = true) => `${called('a', `${r}.who`)} AND a.gone IS NULL AND NOT EXISTS (SELECT 1 FROM json_each(${r}.no) n WHERE n.value IN (${still ? 'a.id, ' : ''}'${NOT_BY}' || a.id || ':' || ${h}.id)) AND (${r}.helping IS NULL OR ${called(h, `${r}.helping`, byFirst)})`, COULD_BE = couldBe();
/** What `a` was called when it was asked for by that. */
const WAS = `(SELECT f.name FROM names f WHERE ${had('a', 'r.who')} AND a.known <> r.who)`;
async function mine(c: Any, id: string, given: string): Promise<Recovery | null> {
  const r = await c.env.DB.prepare('SELECT * FROM recoveries WHERE id = ? AND expires > ?').bind(id, c.now.getTime()).first<Recovery>(); return r && same(r.secret, await hashText(given)) && r.state !== 'done' ? r : null;
}
const rests = async (c: Any, r: Recovery) => !!await c.env.DB.prepare(`SELECT 1 FROM recoveries r WHERE r.id = ? AND ${VIA}`).bind(r.id).first();
async function ready(c: Any, id: string, given: string): Promise<Recovery & { account: string }> { const r = await mine(c, id, given); if (r?.state !== 'ready' || !r.account || r.ready > c.now.getTime() || !await rests(c, r)) throw new Refused('not_found', OVER); return r as Recovery & { account: string }; }
/** The earlier key it rests on, when it isn't the present one. */
async function earlierOf(c: Any, r: { id: string; account: string }): Promise<Aside | null> { const epoch = await c.env.DB.prepare(`SELECT o.epoch FROM recoveries r, ${ASIDE} AND r.id = ?`).bind(r.id).first<number>('epoch'); return epoch === null ? null : asideAt(c.env.DB, r.account, epoch, c.now.getTime()); }
type Ask = Pick<Recovery, 'id' | 'hash' | 'key' | 'nonce' | 'kem' | 'part' | 'expires' | 'place' | 'state'> & { mine: number };
interface Chose { account: string; name: string; was: string | null; email: string | null; epoch: number; w_id: string; since: number }
/** How many of the last hour's, this one too, are for them, whatever came of each. Counted no further than matters. */
const TOLD = 3, reached = (which: string) => `(SELECT COUNT(*) FROM (SELECT 1 FROM recoveries x WHERE x.by = 'trusted' AND x.created > ?2 - ${HOUR} AND ${which} LIMIT ${TOLD + 1}))`;
const ASKED = `r.by = 'trusted' AND r.state IN ('waiting', 'answered') AND r.expires > ?3 AND ${COULD_BE}`;
/** Everyone who chose this helper and could be the one asking. */
const choseMe = async (c: Any, helper: string, account: string | null = null) => (await c.env.DB.prepare(`SELECT a.id AS account, a.name, ${theirs('a')} AS email, a.epoch, w.id AS w_id, w.created AS since, (SELECT ${WAS} FROM recoveries r WHERE ${ASKED} ORDER BY r.created DESC LIMIT 1) AS was FROM wraps w JOIN accounts a ON a.id = w.account JOIN accounts h ON h.id = w.whose WHERE w.kind = 'trusted' AND w.shut IS NULL AND w.whose = ?1 AND a.gone IS NULL AND (?2 IS NULL OR a.id = ?2)
  AND EXISTS (SELECT 1 FROM recoveries r WHERE ${ASKED}) ORDER BY w.created, a.id LIMIT 50`).bind(helper, account, c.now.getTime()).all<Chose>()).results;
/** What's been asked in one person's name, those looked at most lately first: whoever's really there is looking. */
const asksFor = async (c: Any, helper: string, account: string, waiting = false) => (await c.env.DB.prepare(`SELECT r.id, r.hash, r.key, r.nonce, r.kem, r.part, r.expires, r.place, r.state, r.state = 'waiting' OR (r.helper = ?1 AND r.account = ?2) AS mine FROM recoveries r JOIN accounts a ON a.id = ?2 JOIN accounts h ON h.id = ?1
  WHERE ${ASKED} AND (r.state = 'waiting' OR (?4 = 0 AND r.account = ?2)) ORDER BY mine DESC, r.state = 'answered' DESC, r.seen DESC LIMIT ${MOST}`).bind(helper, account, c.now.getTime(), Number(waiting)).all<Ask>()).results;

/** A key somebody started again without, by the recovery key that opens it. */
async function putAsideWith(db: D1Database, hint: string, proof: string, now: number) {
  const { results } = await db.prepare("SELECT o.account, o.epoch, j.value ->> 'id' AS id, j.value ->> 'proof' AS proof FROM old_keys o JOIN accounts a ON a.id = o.account, json_each(o.body, '$.wraps') j WHERE o.until > ? AND a.gone IS NULL AND j.value ->> 'kind' = 'recovery' AND j.value ->> 'whose' = ?").bind(now, hint).all<{ account: string; epoch: number; id: string; proof: string | null }>();
  const at = results.find((x) => same(x.proof ?? '', proof)), aside = at && await asideAt(db, at.account, at.epoch, now), wrap = aside?.wraps.find((w) => w.id === at!.id); return aside && wrap ? { aside, wrap: { ...wrap, account: at!.account } } : null;
}
const sealedIn = (o: Aside) => o.sealed.map(({ name, iv, box, epoch }) => ({ name, iv, box, epoch }));
/** A new passkey's copy, as `wraps` would have it. */
const rowOf = (w: BodyOf<'recover.finish'>['wrap'], created: number): Aside['wraps'][number] => ({ id: w.id, kind: w.kind, whose: w.for, alg: w.alg, salt: w.salt ?? null, iv: w.iv ?? null, box: w.box, epoch: w.epoch, proof: null, pub: null, created } as Aside['wraps'][number]);
/** As much of a name as whoever's asking gave of it, or its first word. */
const asGiven = (name: string, given: string | null) => { const all = name.split(' '); return all.map((_, i) => all.slice(0, i + 1).join(' ')).find((n) => knownAs(n) === given) ?? all[0]!; };

export const recover = {
  async 'recover.start'(c: C<'recover.start'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), id = newId('rec'), s = secret(), hash = await hashText(s);
    const add = (o: { who?: string; account?: string; via?: string; hash?: string; helping?: string; no?: string[]; expires: number }) => db.prepare('INSERT INTO recoveries (id, secret, by, who, account, via, hash, place, state, created, seen, expires, helping, no) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10, ?11, ?12, ?13)')
      .bind(id, hash, b.by, o.who ?? null, o.account ?? null, o.via ?? null, o.hash ?? null, c.place, o.account ? 'ready' : 'waiting', now, o.expires, o.helping ?? null, JSON.stringify(o.no ?? []));
    if (b.by === 'recovery') {
      const { results } = await db.prepare("SELECT w.*, a.gone AS a_gone FROM wraps w JOIN accounts a ON a.id = w.account WHERE w.kind = 'recovery' AND w.whose = ? AND w.epoch = a.epoch AND a.gone IS NULL").bind(b.account.trim().toUpperCase()).all<Parameters<typeof wrapOut>[0] & { account: string; proof: string }>();
      const proof = await hashText(b.proof ?? ''), found = results.find((x) => same(x.proof ?? '', proof)), old = found ? null : await putAsideWith(db, b.account.trim().toUpperCase(), proof, now), w = found ?? old?.wrap;
      // (the same whichever part is wrong, so it can't be used to learn whether a key exists)
      if (!w) throw new Refused('cannot', 'That recovery key isn’t right, or isn’t in use any more. Check each part of it.', { field: 'proof' });
      const expires = now + LONG; await db.batch([add({ account: w.account, via: w.id, expires }), noted(db, w.account, old ? 'Your earlier recovery key was used' : 'Your recovery key was used', c.place, now)]);
      warn(c, w.account, old ? 'Your earlier recovery key was used' : 'Your recovery key was used', `${c.place ? `Near ${c.place}. ` : ''}If it wasn’t you, open this and choose This wasn’t me.`);
      return { id, secret: s, wrap: wrapOut(w), sealed: old ? sealedIn(old.aside) : (await lockedOf(db, w.account)).sealed, expires: iso(expires) };
    }
    if (!b.commit || !/^[\w-]{43}$/.test(b.commit)) throw new Refused('bad_request', 'This device’s part is missing.', { field: 'commit' });
    const who = knownAs(b.account), expires = now + HOUR; if (!who) throw new Refused('bad_request', 'Say what you’re called on InFlite.', { field: 'account' });
    // (it takes the place of their last one, which is over however far it had got. If that was answered by someone they didn't mean, as
    //  whoever's asking says themselves, that helper isn't asked for that account again, however often it's started again)
    const had = b.instead && await mine(c, b.instead.id, b.instead.secret), was = had?.by === 'trusted' && had.state !== 'refused' ? had : null, wrong = was?.account && was.helper && b.instead!.wrong ? { account: was.account, helper: was.helper } : null;
    const no = [...new Set([...(parsed<string[]>(was?.no ?? null) ?? []).filter((x) => x.startsWith(NOT_BY)), ...(wrong ? [notBy(wrong.account, wrong.helper)] : [])])];
    await db.batch([...(was ? [db.prepare("UPDATE recoveries SET state = 'refused', wrap = NULL WHERE id = ? AND state IN ('waiting', 'answered', 'ready')").bind(was.id)] : []),
      // (someone else's key was opened for them, so it's as when its owner stops it)
      ...(wrong && was!.state === 'ready' ? [noted(db, wrong.account, 'Someone being let in as you said it isn’t their account', was!.place, now), db.prepare('UPDATE accounts SET renew = 1 WHERE id = ? AND epoch > 0').bind(wrong.account)] : []), add({ who, hash: b.commit, helping: (b.helper && knownAs(b.helper)) || undefined, no, expires })]);
    if (wrong) c.touch(wrong.account, 'account');
    // (and whoever had answered hears that it's over, or their screen goes on asking them for two words that nobody's reading out)
    if (was?.helper) c.touch(was.helper, 'account');
    // (what's said back is the same whoever that is, and if it's nobody. Each of them is told a few times at most, however often it's
    //  asked, and only what could be for them counts towards that)
    const { results } = await db.prepare(`SELECT a.id, COALESCE(${WAS}, a.name) AS name, w.whose, ${reached(couldBe('x', 'h', false))} AS asked, ${reached(`EXISTS (SELECT 1 FROM wraps v JOIN accounts k ON k.id = v.whose WHERE v.account = a.id AND v.kind = 'trusted' AND v.shut IS NULL AND ${couldBe('x', 'k', false)})`)} AS many FROM recoveries r JOIN accounts a JOIN wraps w ON w.account = a.id AND w.kind = 'trusted' AND w.shut IS NULL JOIN accounts h ON h.id = w.whose AND ${COULD_BE} WHERE r.id = ?1 LIMIT 50`).bind(id, now).all<{ id: string; name: string; whose: string; asked: number; many: number }>();
    for (const h of results) if (h.asked <= TOLD) c.tell({ account: h.whose, title: `Someone says they’re ${h.name}, and is locked out`, body: 'Call them before you help. They’ll have two words to read to you.', url: '/settings/access', tag: `help-${id}`, kind: 'account' });
    for (const [a, h] of new Map(results.map((h) => [h.id, h]))) if (h.many <= TOLD) c.tell({ account: a, title: 'Someone’s asking to get back into your account', body: 'They’ve asked the people you trust. If it isn’t you, tell those people not to help.', url: '/settings/access', tag: `help-${id}`, kind: 'account' });
    return { id, secret: s, expires: iso(expires) };
  },
  async 'recover.wait'(c: C<'recover.wait'>): Promise<{ state: 'waiting' | 'answered' | 'held' | 'ready' | 'refused' | 'expired'; part?: string; by?: string; from?: string; expires?: string; whose?: { account: string; name: string; email: string | null; joined: string }; wrap?: WrapOut; sealed?: Awaited<ReturnType<typeof lockedOf>>['sealed'] }> {
    const db = c.env.DB, now = c.now.getTime(), b = c.body, r = await mine(c, c.params.id, b.secret); if (!r || r.state === 'done') return { state: 'expired' };
    if (now - r.seen > 10e3) await db.prepare('UPDATE recoveries SET seen = ? WHERE id = ?').bind(now, r.id).run(); const expires = iso(r.expires);
    if (r.state === 'answered') {
      if (b.key && b.nonce && !r.key) {
        if (!await keptTo(r.hash!, b.key, b.nonce)) throw new Refused('bad_request', 'That isn’t what this device started with.', { field: 'key' }); await checkBox(b.key); if (b.kem) await checkKem(b.kem);
        await db.prepare("UPDATE recoveries SET key = ?2, nonce = ?3, kem = ?4 WHERE id = ?1 AND state = 'answered' AND key IS NULL").bind(r.id, b.key, b.nonce, b.kem ?? null).run(); c.touch(r.helper!, 'account');
      }
      // (anyone can ask in a name. Until the words are said they're told no more of whoever's helping than they gave)
      const h = await accountOf(db, r.helper!); return { state: 'answered', part: r.part!, by: asGiven(h.name, r.helping), expires };
    }
    if (r.state !== 'ready') return { state: r.state, expires };
    if (!await rests(c, r)) return { state: 'refused' }; const by = r.helper ? { by: (await accountOf(db, r.helper)).name } : {}; if (r.ready > now) return { state: 'held', ...by, from: iso(r.ready), expires };
    // (whoever's asking sees whose account it is before they make a passkey for it: two people may go by one name)
    const a = r.helper ? await accountOf(db, r.account!) : null; return { state: 'ready', ...by, expires, ...(a ? { whose: { account: a.id, name: a.name, email: provedOf(a), joined: iso(a.created) } } : {}), ...(r.wrap ? { wrap: parsed<WrapOut>(r.wrap)! } : {}), sealed: (await lockedOf(db, r.account!)).sealed };
  },
  async 'recover.asks'(c: C<'recover.asks'>) {
    return { asks: await Promise.all((await choseMe(c, c.actor.account)).map(async (a) => {
      const all = await asksFor(c, c.actor.account, a.account, !!c.query.waiting), own = all.filter((r) => r.mine);
      return { account: a.account, name: a.name, ...(a.was ? { was: a.was } : {}), email: a.email, since: iso(a.since), taken: !own.length, requests: own.map((r) => ({ id: r.id, commit: r.hash!, expires: iso(r.expires), ...(r.key && r.nonce ? { key: r.key, nonce: r.nonce, ...(r.kem ? { kem: r.kem } : {}) } : {}) })) };
    })) };
  },
  /** The helper's part, for what their device already had the hashes of. Each request takes one, and only one, so any they answered before are over. */
  async 'recover.answer'(c: C<'recover.answer'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), [a] = await choseMe(c, c.actor.account, b.account); if (!a) throw new Refused('not_found', NOT_ASKING);
    const { results } = await db.prepare(`UPDATE recoveries AS r SET state = 'answered', part = ?3, helper = ?2, account = ?1, via = ?4 WHERE r.id IN (SELECT value FROM json_each(?5)) AND r.by = 'trusted' AND r.state = 'waiting' AND r.expires > ?6
      AND EXISTS (SELECT 1 FROM accounts a JOIN accounts h ON h.id = ?2 WHERE a.id = ?1 AND ${COULD_BE}) AND EXISTS (SELECT 1 FROM wraps w WHERE w.account = ?1 AND w.id = ?4) RETURNING id`).bind(a.account, c.actor.account, b.part, a.w_id, JSON.stringify(b.ids), now).all<{ id: string }>();
    if (!results.length) throw new Refused('not_found', 'They’re talking to someone else, or they’ve stopped. Ask them to start again.');
    await db.prepare("UPDATE recoveries SET state = 'refused' WHERE state = 'answered' AND account = ?1 AND helper = ?2 AND id NOT IN (SELECT value FROM json_each(?3))").bind(a.account, c.actor.account, JSON.stringify(results.map((r) => r.id))).run();
    const w = await db.prepare('SELECT * FROM wraps WHERE account = ? AND id = ?').bind(a.account, a.w_id).first<Parameters<typeof wrapOut>[0]>(); if (!w) throw new Refused('not_found', NOT_ASKING); return { ids: results.map((r) => r.id), wrap: wrapOut(w) };
  },
  async 'recover.help'(c: C<'recover.help'>): Promise<{ from: string | null }> {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), me = c.actor.account, [a] = await choseMe(c, me, b.account), all = a ? (await asksFor(c, me, a.account)).filter((r) => r.mine) : [], r = all.find((x) => x.id === c.params.id); if (!a || !r) throw new Refused('not_found', NOT_ASKING);
    if (!b.yes) {
      // (it isn't them, as far as anyone this helper was chosen by goes. Someone else of that name may still be asking someone else)
      const ids = JSON.stringify(all.map((x) => x.id)); await db.batch([
        db.prepare("UPDATE recoveries SET no = json_insert(no, '$[#]', ?2), state = CASE state WHEN 'answered' THEN 'refused' ELSE state END WHERE id IN (SELECT value FROM json_each(?1)) AND state IN ('waiting', 'answered')").bind(ids, a.account), noted(db, a.account, 'Someone asking to get back in was turned away', r.place, now),
        db.prepare(`UPDATE recoveries AS r SET state = 'refused' WHERE r.id IN (SELECT value FROM json_each(?)) AND r.state = 'waiting' AND NOT EXISTS (SELECT 1 FROM accounts a JOIN wraps w ON w.account = a.id AND w.kind = 'trusted' JOIN accounts h ON h.id = w.whose WHERE ${COULD_BE})`).bind(ids),
      ]); return { from: null };
    }
    if (r.state !== 'answered' || !r.key || !r.nonce) throw new Refused('cannot', 'Their device hasn’t shown them the words yet. Give it a moment.', { field: 'code' });
    if (!b.code || !same(plain(b.code).toLowerCase(), await askWords(r.key, r.nonce, r.part!))) throw new Refused('cannot', 'Those aren’t the two words on their screen. Ask them to read them again.', { field: 'code' });
    if (!b.wrap) throw new Refused('bad_request', 'Their key hasn’t been locked for them yet.', { field: 'wrap' });
    const wrap: WrapOut = { ...checkWrap(b.wrap, a.epoch, ['device']), created: iso(now) }, helper = await accountOf(db, me), them = await accountOf(db, a.account);
    // (someone who's still signed in and using it may not be the one asking, so they have a day to say so)
    const from = await usedSince(db, them, now - IN_USE) ? now + HOLD : now, when = new Intl.DateTimeFormat('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: them.zone }).format(from), stop = 'If you aren’t locked out, open this and stop it.';
    if (!await sure(db, [
      must(db, "SELECT 1 FROM recoveries WHERE id = ?1 AND state = 'answered' AND helper = ?2", r.id, me), must(db, "SELECT 1 FROM wraps WHERE account = ?1 AND id = ?2 AND kind = 'trusted'", a.account, a.w_id), must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a.account, a.epoch),
      db.prepare("UPDATE recoveries SET state = 'ready', wrap = ?2, helped = ?3, ready = ?4, expires = ?5 WHERE id = ?1").bind(r.id, JSON.stringify(wrap), now, from, from > now ? from + DAY : Math.max(r.expires, now + LONG)), noted(db, a.account, `${helper.name} helped someone back in as you`, r.place, now),
      db.prepare("UPDATE recoveries SET state = 'refused' WHERE account = ? AND helper = ? AND state = 'answered' AND id <> ?").bind(a.account, me, r.id),
      from > now && notice(db, a.account, 'In an hour, someone can get into your account', `${helper.name} is letting them in as you. ${stop}`, { at: from - HOUR, tag: `held-${r.id}`, recovery: r.id }),
    ])) throw new Refused('not_found', NOT_ASKING);
    if (from > now) { c.tell({ account: a.account, title: `${helper.name} is letting someone in as you`, body: `They can get into your account from ${when}. ${stop}`, url: '/settings/access', tag: `held-${r.id}`, kind: 'account' }); c.touch(a.account, 'account'); }
    else warn(c, a.account, `${helper.name} is letting you back in`, 'If you aren’t locked out, open this now and choose This wasn’t me.');
    return { from: from > now ? iso(from) : null };
  },
  /** Said by the account's own: whoever it is, they don't get in. */
  async 'recover.refuse'(c: C<'recover.refuse'>) {
    // (a code or a link that would let someone in is stopped from the same list. Whoever those are for may have nothing to confirm with, and what they were sent about it stops it without)
    if (await stopMine(c, c.params.id)) return ok; if (!c.actor.fresh) throw new Refused(c.actor.via === 'session' ? 'confirm' : 'not_found');
    const db = c.env.DB, a = c.actor.account, r = await db.prepare("UPDATE recoveries SET state = 'refused', wrap = NULL WHERE id = ? AND account = ? AND by = 'trusted' AND state IN ('answered', 'ready') RETURNING helper").bind(c.params.id, a).first<{ helper: string | null }>(); if (!r) throw new Refused('not_found', 'That’s already stopped, or they’re already in.');
    // (whoever helped has had the key open)
    await db.batch([noted(db, a, 'You stopped someone being let in as you', c.place, c.now.getTime()), db.prepare('UPDATE accounts SET renew = 1 WHERE id = ? AND epoch > 0').bind(a)]); warn(c, a, 'Someone was stopped from getting in', 'You, or one of your devices, stopped them.'); if (r.helper) c.touch(r.helper, 'account'); return ok;
  },
  async 'recover.passkey'(c: C<'recover.passkey'>) {
    const r = await ready(c, c.params.id, c.body.secret), a = await accountOf(c.env.DB, r.account), sign = (await earlierOf(c, r) ?? a).sign;
    if (!sign || !await checkOpened(sign, r.id, c.body.proof)) throw new Refused('not_allowed', 'Your account key hasn’t been opened on this device.', { field: 'proof' });
    await c.env.DB.prepare('UPDATE recoveries SET opened = 1 WHERE id = ?').bind(r.id).run();
    const { id, challenge } = await begin(c, 'recover', { rp: c.env.RP_ID }, { account: a.id, session: r.id }); return { ceremony: id, options: toMake({ challenge, rp: c.env.RP_ID, user: a.id, name: a.name, not: [] }) };
  },
  async 'recover.finish'(c: C<'recover.finish'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), r = await ready(c, c.params.id, b.secret), { expected } = await take(c, b.ceremony, ['recover'], { account: r.account, session: r.id }), p = await checkMade(b.credential, expected), a: Account = await accountOf(db, r.account), old = await earlierOf(c, r);
    checkWrap(b.wrap, (old ?? a).epoch, ['passkey']); if (b.wrap.for !== p.id) throw new Refused('bad_request', 'That locked key is for another passkey.', { field: 'wrap' });
    try {
      const { me } = await enter(c, a, { device: b.device, proved: true, passkey: p.id, say: old ? 'Got back in with your earlier recovery key' : r.by === 'recovery' ? 'Got back in with your recovery key' : 'Got back in with someone’s help' }, [
        must(db, `SELECT 1 FROM recoveries r WHERE r.id = ?1 AND r.state = 'ready' AND r.opened = 1 AND ${VIA}`, r.id), !old && must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND epoch = ?2', a.id, b.wrap.epoch),
        db.prepare('INSERT INTO passkeys (id, account, key, alg, count, rp, label, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(p.id, a.id, p.key, p.alg, p.count, p.rp, plain(b.device) || null, now),
        // (what it opened stays where it is, and so does the present one: whoever's back is asked which of the two it was, and this passkey opens the earlier until then)
        ...(old ? [db.prepare("UPDATE old_keys SET body = json_insert(body, '$.wraps[#]', json(?3)) WHERE account = ?1 AND epoch = ?2").bind(a.id, old.epoch, JSON.stringify(rowOf(b.wrap, now)))] : await saveWrap(db, a.id, b.wrap, now)), db.prepare("UPDATE recoveries SET state = 'done', wrap = NULL WHERE id = ?").bind(r.id),
      ]);
      return { me };
    } catch (e) { if (taken(e, 'passkeys.id') || taken(e, 'wraps.')) throw new Refused('already_done', 'That passkey is already here. Sign in with it instead.', { field: 'passkey' }); throw e; }
  },
};
