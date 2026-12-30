// The ways in: an invitation, a passkey, the first generation's own sign-in, and a phone that's already in.
import { Refused } from '@inflite/contract';
import { b64u, faultOf, hashText, iso, newId, same, secret } from '@inflite/server';
import { begin, checkBox, checkKeys, checkKem, checkSealed, checkWrap, pubOf, saveSealed, saveWrap, take } from './ceremonies.ts';
import { DAY, MIN, homeOf, type Any, type C } from './env.ts';
import { adoptable, carry, checkGen1, connected, owe, ownWay, payOwed, type Adopted } from './gen1.ts';
import { firstIsNext, toRenew } from './keys.ts';
import { FRESH, accountOf, dropCookie, endAsked, endSessions, knownAs, lockedOf, meOf, must, newSession, newTips, noted, parsed, plain, PROVED, sure, taken, warn, whereabouts, type Account, type NewSession, type PasskeyRow, type Post, type SealedOut, type WrapOut } from './store.ts';
import { checkMade, checkUsed, idOf, toMake, toUse } from './webauthn.ts';

const AGAIN = 'Someone else got there first. Try again.';
export const LEGACY_RP = 'georgefarrowgreen.com';
const said = (id: string) => b64u(new TextEncoder().encode(id));
/** Signs someone in here, along with whatever else has to be true or done for it. */
export async function enter(c: Any & { actor: C<'signin.finish'>['actor'] }, a: Account, s: Omit<NewSession, 'account'>, also: (D1PreparedStatement | false)[]) {
  const made = await newSession(c, { ...s, account: a.id }), db = c.env.DB;
  if (!await sure(db, [...also, ...made.statements])) throw new Refused('cannot', AGAIN);
  c.cookie(made.cookie); warn(c, a.id, 'New sign-in', `${whereabouts(plain(s.device) || 'A device', c.place)}. If it wasn’t you, open this and choose This wasn’t me.`);
  return { me: await meOf(c.env, await accountOf(db, a.id), made.fresh), ...await lockedOf(db, a.id) };
}
/** Whether a sign-in there isn't enough to come in with: they've a passkey for this address, and haven't shown who they are there in the last few minutes. Whoever has the phone in their hand
 *  would be in otherwise, past a passkey they couldn't give. (Not here yet, it's the ones they have there that say) */
async function onlyByPasskey(c: Any, from: Pick<Adopted, 'id' | 'authAt' | 'passkeys'>): Promise<false | string> {
  const here = await c.env.DB.prepare(`SELECT EXISTS (SELECT 1 FROM passkeys p WHERE p.account = a.id AND p.rp = ?2) AS has, a.gen1_since AS since, ${ownWay('a.id', '?2')} AND EXISTS (SELECT 1 FROM removed r WHERE r.account = a.id AND r.swapped = 0 AND r.id IN (SELECT value FROM json_each(?3))) AS off FROM accounts a WHERE a.gen1 = ?1 AND a.gone IS NULL`)
    .bind(from.id, c.env.RP_ID, JSON.stringify(from.passkeys.map((p) => p.id))).first<{ has: number; since: number; off: number }>();
  // (one taken off here still works there, and what comes from there doesn't say which was used: so none of it does, however lately, while they've a way in of their own)
  if (here?.off) return 'A passkey was removed from this account, so the older InFlite can’t let anybody in to it any more. Sign in with a passkey you still have, or your recovery key.';
  // (nor is one from before they signed out here, however lately that was)
  if (c.now.getTime() - from.authAt < FRESH && !(here && here.since > 0 && here.since >= from.authAt)) return false;
  return (here ? !!here.has : from.passkeys.some((p) => p.rp === c.env.RP_ID)) && 'You have a passkey for InFlite, so sign in with that. If you can’t, sign in to the older InFlite again, then come back.';
}
/** The first-generation sign-in services will need, ready before the first screen asks for anything. One we have is looked at after. */
async function readyGen1(c: Any, a: Account, o: { proved?: boolean; now?: boolean }) {
  if (!connected(c.env) || !a.gen1) return; const p = checkGen1(c.env, a.id, { proved: o.proved, now: true, entering: true });
  if (o.now || !a.gen1_kept) await p; else c.later(p);
}

/* ---- invitations ---- */
interface InviteRow { id: string; by: string | null; name: string | null; email: string | null; role: 'member' | 'guest'; space: string | null; space_name: string | null; space_kind: string | null; space_role: 'edit' | 'view' | null; friend: number; expires: number; used: number | null }
const NO_INVITE = 'That invitation has been used, taken back or run out. Ask for a new one.', OPEN = 'used IS NULL AND expires > ?2';
/** Nor one from somebody who's leaving, or has left, or is a guest now, who may ask nobody in. (It works again if they stay, or are a member again) */
const HERE = "NOT EXISTS (SELECT 1 FROM accounts f WHERE f.id = invites.by AND (f.leaves IS NOT NULL OR f.gone IS NOT NULL OR f.role = 'guest'))";
async function openInvite(c: Any, code: string) {
  const i = await c.env.DB.prepare(`SELECT *, (SELECT name FROM accounts a WHERE a.id = invites.by) AS from_name FROM invites WHERE hash = ?1 AND ${OPEN} AND ${HERE}`).bind(await hashText(code), c.now.getTime()).first<InviteRow & { from_name: string | null }>();
  if (!i) throw new Refused('not_found', NO_INVITE); return i;
}
const spaceIn = (i: InviteRow) => i.space ? { name: i.space_name ?? 'A shared space', kind: i.space_kind ?? 'group' } : null;
/** For the front door to let them in to the space it's for, and make them friends with whoever asked. */
const entering = (i: InviteRow) => ({ ...(i.space && i.by ? { enter: { space: i.space, role: i.space_role ?? 'edit' as const, by: i.by } } : {}), ...(i.friend && i.by ? { pal: i.by } : {}) });
export const invites = {
  /** An invitation, used by someone who has an account: they're let in to its space, and a guest can become a member. Nobody's lowered by one, and
   *  one with nothing in it for them is left for whoever it was meant for. */
  async 'invite.accept'(c: C<'invite.accept'>) {
    const db = c.env.DB, now = c.now.getTime(), hash = await hashText(c.body.code), me = await accountOf(db, c.actor.account);
    // (the same person again: they're in already. The front door may have stopped just before it let them in, so for a few minutes it's asked to again. Any later, and somebody taken out of a space could put themselves back)
    const again = async () => { const i = await db.prepare('SELECT * FROM invites WHERE hash = ? AND used_by = ?').bind(hash, me.id).first<InviteRow>(); return i && { space: spaceIn(i), already: true, ...(i.used! > now - 10 * MIN ? entering(i) : {}) }; };
    let i: Awaited<ReturnType<typeof openInvite>>; try { i = await openInvite(c, c.body.code); } catch (e) { const mine = await again(); if (mine) return mine; throw e; }
    if (i.by === me.id) throw new Refused('cannot', 'This is an invitation you sent. Give the link to the person it’s for.', { field: 'yours' });
    const raised = me.role === 'guest' && i.role === 'member' && (!me.lowered || !!(i.by && await db.prepare("SELECT 1 FROM accounts WHERE id = ? AND role = 'owner'").bind(i.by).first())); if (!i.space && !raised && !(i.friend && i.by)) return { space: null, already: true };
    if (!await sure(db, [
      must(db, `SELECT 1 FROM invites WHERE id = ?1 AND ${OPEN} AND ${HERE}`, i.id, now), must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND gone IS NULL', me.id), db.prepare('UPDATE invites SET used = ?1, used_by = ?2 WHERE id = ?3').bind(now, me.id, i.id),
      raised && db.prepare("UPDATE accounts SET role = 'member' WHERE id = ? AND role = 'guest'").bind(me.id), noted(db, me.id, `Accepted an invitation${i.from_name ? ` from ${i.from_name}` : ''}`, c.place, now),
    ])) { const mine = await again(); if (mine) return mine; throw new Refused('not_found', NO_INVITE); }
    if (i.by) { c.tell({ account: i.by, title: `${me.name} accepted your invitation`, body: i.space ? `They’ve joined ${i.space_name ?? 'a space you share'}.` : raised ? 'They have all of InFlite now.' : 'You can chat now.', url: '/people', tag: 'joined', kind: 'space' }); c.touch(i.by, 'account'); }
    c.touch(me.id, 'account'); return { space: spaceIn(i), already: false, ...entering(i) };
  },
  /** Only for the front door, which asks core whether the two have blocked each other before it's used. */
  async 'invite.whose'(c: C<'invite.whose'>) { return { by: await openInvite(c, c.body.code).then((i) => i.by, (e: unknown) => { if (e instanceof Refused) return null; throw e; }) }; },
  async 'invite.look'(c: C<'invite.look'>) {
    const i = await openInvite(c, c.params.code);
    return { from: i.from_name ?? 'InFlite', space: spaceIn(i), role: i.role, expires: iso(i.expires) };
  },
  async 'invite.make'(c: C<'invite.make'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), id = newId('inv'), code = secret(24), expires = now + 14 * DAY;
    if (b.space === 'me') throw new Refused('bad_request', 'Your own space is only yours. Choose one you share.', { field: 'space' });
    const r = await db.prepare(`INSERT INTO invites (id, hash, by, name, email, role, space, space_name, space_kind, space_role, created, expires, friend)
      SELECT ?1, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?2, ?12, ?13 WHERE (SELECT COUNT(*) FROM invites WHERE by = ?4 AND ${OPEN}) < 20`)
      .bind(id, now, await hashText(code), c.actor.account, b.name ? plain(b.name) || null : null, b.email ?? null, b.role, b.space ?? null, b.space && b.spaceName ? plain(b.spaceName) : null, b.space ? b.spaceKind ?? null : null, b.space ? b.spaceRole : null, expires, Number(!!b.friend)).run();
    if (!r.meta.changes) throw new Refused('cannot', 'You have 20 invitations waiting. Take one back first.');
    c.touch(c.actor.account, 'account'); return { id, code, url: `${homeOf(c.env, c.origin)}/join#${code}`, expires: iso(expires) };
  },
  async 'invite.list'(c: C<'invite.list'>) {
    const now = c.now.getTime(), { results } = await c.env.DB.prepare('SELECT id, name, email, role, used, expires FROM invites WHERE by = ?1 AND expires > ?2 ORDER BY created DESC LIMIT 100').bind(c.actor.account, now - 30 * DAY).all<InviteRow>();
    return { invites: results.map((i) => ({ id: i.id, name: i.name ?? i.email, role: i.role, state: i.used ? 'used' as const : i.expires > now ? 'open' as const : 'expired' as const, expires: iso(i.expires) })) };
  },
  async 'invite.cancel'(c: C<'invite.cancel'>) {
    const r = await c.env.DB.prepare('DELETE FROM invites WHERE id = ? AND by = ? AND used IS NULL').bind(c.params.id, c.actor.account).run();
    if (!r.meta.changes) throw new Refused('not_found', 'That invitation has already been used or taken back.'); c.touch(c.actor.account, 'account'); return { ok: true as const };
  },
};

/* ---- joining ---- */
/** A name, and never one that could be taken for someone's email address: that's how people are found when they're locked out. */
export function nameFor(given: string): string {
  const name = plain(given); if (!name) throw new Refused('bad_request', 'Say what you’d like to be called.', { field: 'name' }); if (name.includes('@')) throw new Refused('bad_request', 'A name can’t have @ in it.', { field: 'name' }); return name;
}
interface Joining { rp: string; account: string; name: string; invite: string; [k: string]: unknown }
export const join = {
  async 'join.start'(c: C<'join.start'>) {
    const i = await openInvite(c, c.body.invite), account = newId('acc'), name = nameFor(c.body.name);
    // (nothing here may say whether the address on an invitation has an account, since any member can write any address on one: the answer's the same, and
    //  as long in coming, as something's written either way. Whoever has that address hears of it there, once a week at most, and only if it's been shown to be theirs)
    const [told] = await c.env.DB.batch<{ email: string }>([
      c.env.DB.prepare(`UPDATE accounts SET invited_told = ?2 WHERE id = (SELECT a.id FROM accounts a WHERE lower(a.email) = lower(?1) AND ${PROVED('a')} IS NOT NULL AND a.gone IS NULL ORDER BY a.created LIMIT 1) AND (invited_told IS NULL OR invited_told <= ?2 - ${7 * DAY}) RETURNING email`).bind(i.email, c.now.getTime()), c.env.DB.prepare('UPDATE invites SET expires = expires WHERE id = ?').bind(i.id),
    ]), to = told!.results[0]?.email;
    const { id, challenge } = await begin(c, 'join', { rp: c.env.RP_ID, account, name, invite: i.id } satisfies Joining);
    return { ceremony: id, options: toMake({ challenge, rp: c.env.RP_ID, user: account, name, not: [] }), ...(to ? { post: { to, kind: 'invited', values: {} } satisfies Post } : {}) };
  },
  async 'join.finish'(c: C<'join.finish'>) {
    const b = c.body, db = c.env.DB, { data: d, expected } = await take<Joining>(c, b.ceremony, ['join']), p = await checkMade(b.credential, expected), now = c.now.getTime();
    await checkKeys(b.keys, b.sealed); checkSealed(b.sealed, 1); for (const w of b.wraps) checkWrap(w, 1, ['passkey', 'recovery', 'device']);
    if (b.wraps.some((w) => w.kind === 'passkey' && w.for !== p.id) || !b.wraps.some((w) => w.kind !== 'device')) throw new Refused('bad_request', 'Your account key has to be locked with your passkey or a recovery key.', { field: 'wraps' });
    const i = await db.prepare(`SELECT * FROM invites WHERE id = ?1 AND ${OPEN} AND ${HERE}`).bind(d.invite, now).first<InviteRow>(); if (!i) throw new Refused('not_found', NO_INVITE);
    const zone = zoned(b.zone), gen1 = connected(c.env) ? crypto.randomUUID() : null, a = d.account;
    const made = await newSession(c, { account: a, device: b.device, proved: true, passkey: p.id, say: 'Joined' });
    try {
      const done = await sure(db, [
        must(db, `SELECT 1 FROM invites WHERE id = ?1 AND ${OPEN} AND ${HERE}`, i.id, now),
        db.prepare('INSERT INTO accounts (id, name, known, role, email, zone, epoch, box, sign, gen1, gen1_made, gen1_wanted, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7, ?8, ?9, ?10, ?10, ?11)').bind(a, d.name, knownAs(d.name), i.role, i.email, zone, b.keys.box, b.keys.sign, gen1, Number(!!gen1), now),
        db.prepare('INSERT INTO passkeys (id, account, key, alg, count, rp, label, created, used) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)').bind(p.id, a, p.key, p.alg, p.count, p.rp, plain(b.device) || null, now),
        ...(await Promise.all(b.wraps.map((w) => saveWrap(db, a, w, now)))).flat(), ...b.sealed.map((s) => saveSealed(db, a, s, pubOf(s.name, b.keys))),
        db.prepare('UPDATE invites SET used = ?1, used_by = ?2 WHERE id = ?3').bind(now, a, i.id), newTips(db, a, now), ...made.statements,
      ]);
      if (!done) throw new Refused('not_found', NO_INVITE);
    } catch (e) {
      if (taken(e, 'passkeys.id')) throw new Refused('already_done', 'That passkey is already for an account here. Sign in with it instead.', { field: 'passkey' });
      if (taken(e, 'wraps.')) throw new Refused('bad_request', 'Two of those locked keys are the same.', { field: 'wraps' }); throw e;
    }
    c.cookie(made.cookie);
    // (Chat between the generations needs an account there too. If it can't be made now it's made later, and joining doesn't wait on it)
    if (gen1) await checkGen1(c.env, a, { now: true, proved: true });
    if (i.by) { c.tell({ account: i.by, title: `${d.name} joined InFlite`, body: 'They used your invitation.', url: '/people', tag: 'joined', kind: 'space' }); c.touch(i.by, 'account'); }
    return { me: await meOf(c.env, await accountOf(db, a), true), ...entering(i) };
  },
};
export function zoned(z: string) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: z }).resolvedOptions().timeZone; } catch { throw new Refused('bad_request', 'That time zone isn’t one InFlite knows.', { field: 'zone' }); } }

/* ---- signing in ---- */
/** The first generation's cookie, as the front door hands it over. */
const HANDED = /^[\w-]{20,100}$/;
// (what's wrong is said the same whether it was never here or isn't any more)
const unknown = () => new Refused('not_found', 'InFlite doesn’t know that passkey. Try another one, or get back in with your recovery key.', { field: 'passkey' });
/** Whose passkey this is there, when it's one we've never seen. Nothing it says counts until the passkey's been checked. */
async function fromGen1(c: Any, id: string): Promise<{ from: Adopted; key: PasskeyRow }> {
  let from: Adopted | null; try { from = await adoptable(c.env, { passkey: id }); } catch (e) { if (e instanceof Refused) throw new Refused('busy', 'That passkey couldn’t be checked just now. Try again in a moment.', { retry: 30, field: 'passkey' }); throw e; }
  const k = from?.passkeys.find((p) => p.id === id); if (!from || !k || from.made || (k.alg !== -7 && k.alg !== -257)) throw unknown();
  return { from, key: { id, account: '', key: k.publicKey, alg: k.alg, count: k.count, rp: k.rp, label: k.label, carried: 1, created: k.createdAt, used: null } };
}
export const signin = {
  async 'signin.start'(c: C<'signin.start'>) {
    let rp = c.env.RP_ID; const a = c.actor;
    if (c.body.purpose === 'signin') { const { id, challenge } = await begin(c, 'signin', { rp }); return { ceremony: id, options: toUse({ challenge, rp }) }; }
    if (a?.via !== 'session') throw new Refused('signed_out');
    // (their older account has gone, and they've no passkey here: there's nothing to confirm with, and passkey.start lets them add one)
    if (await firstIsNext({ env: c.env, actor: a })) throw new Refused('cannot', 'Add a passkey to this device first.', { field: 'first' });
    const { results } = await c.env.DB.prepare('SELECT id, rp FROM passkeys WHERE account = ? ORDER BY created').bind(a.account).all<PasskeyRow>();
    // (one made at the first generation's old address still shows it's them, though it can't sign in here)
    if (!results.some((p) => p.rp === rp)) rp = LEGACY_RP; const only = results.filter((p) => p.rp === rp).map((p) => p.id);
    if (!only.length) throw new Refused('cannot', 'You don’t have a passkey here yet.', { field: 'gen1' });
    const { id, challenge } = await begin(c, 'confirm', { rp }, { account: a.account, session: a.access }); return { ceremony: id, options: toUse({ challenge, rp, only }) };
  },
  async 'signin.finish'(c: C<'signin.finish'>) {
    const db = c.env.DB, now = c.now.getTime(), { kind, account: whose, expected } = await take(c, c.body.ceremony, ['signin', 'confirm'], { account: c.actor?.account, session: c.actor?.via === 'session' ? c.actor.access : undefined });
    const id = idOf(c.body.credential), zone = c.body.zone ? zoned(c.body.zone) : null; let key = await db.prepare('SELECT * FROM passkeys WHERE id = ?').bind(id).first<PasskeyRow>(), from: Adopted | null = null, made = false;
    if (kind === 'confirm' && key?.account !== whose) throw new Refused('cannot', 'That passkey isn’t one of yours. Use one from this account.', { field: 'passkey' });
    if (!key) ({ from, key } = await fromGen1(c, id));
    if (kind === 'signin' && key.rp !== expected.rp) throw unknown();
    const { count, user } = await checkUsed(key, c.body.credential, expected);
    if (from) { if (user && user !== said(from.id)) throw unknown(); const { id: account, first } = await carry(c.env, from, zone ?? 'Europe/London', c.place); made = first; key = await db.prepare('SELECT * FROM passkeys WHERE id = ? AND account = ?').bind(id, account).first<PasskeyRow>(); if (!key) throw unknown(); }
    const a = await accountOf(db, key.account); if (user && user !== said(a.id) && (!a.gen1 || user !== said(a.gen1))) throw unknown();
    // (still theirs, and its count not moved on by another use of it since)
    const used = [must(db, 'SELECT 1 FROM passkeys WHERE id = ?1 AND account = ?2 AND count = ?3', key.id, a.id, key.count), db.prepare('UPDATE passkeys SET count = ?, used = ? WHERE id = ?').bind(count, now, key.id)];
    if (kind === 'confirm') {
      if (!await sure(db, [...used, must(db, 'SELECT 1 FROM sessions WHERE id = ?1 AND account = ?2', c.actor!.access, a.id), db.prepare('UPDATE sessions SET proved = ?, lone = 0, passkey = ? WHERE id = ?').bind(now, key.id, c.actor!.access)])) throw new Refused('cannot', AGAIN);
      if (connected(c.env) && a.gen1) c.later(checkGen1(c.env, a.id, { proved: true, now: true }));
      return { me: await meOf(c.env, a, true), ...await lockedOf(db, a.id) };
    }
    await readyGen1(c, a, { proved: true }); const first = made || !!a.waiting; // (read before `enter`, which is what says they've come)
    return { ...await enter(c, a, { device: c.body.device, proved: true, passkey: key.id, say: 'Signed in with a passkey' }, [...used, zone !== null && db.prepare('UPDATE accounts SET zone = ?2 WHERE id = ?1 AND waiting IS NOT NULL').bind(a.id, zone)]), ...first ? { first } : {} };
  },
  /** Whose that cookie is, for a page to say before anything's done with it. It signs nobody in, writes nothing, and never fails: nobody is an answer. */
  async 'signin.gen1.look'(c: C<'signin.gen1.look'>) {
    if (!connected(c.env)) return { name: null, known: false, same: false, at: null, shut: true };
    const cookie = c.headers.gen1 ?? '', from = HANDED.test(cookie) ? await adoptable(c.env, { cookie }).catch((e: unknown) => { if (!(e instanceof Refused)) console.error(JSON.stringify({ where: 'identity:look', ...faultOf(e) })); return null; }) : null;
    // (one that was made for them from here is no sign-in of their own)
    if (!from || from.made) return { name: null, known: false, same: false, at: null };
    const here = await c.env.DB.prepare('SELECT id FROM accounts WHERE gen1 = ? AND gone IS NULL').bind(from.id).first<string>('id'), passkey = !!await onlyByPasskey(c, from);
    return { name: plain(from.name) || null, known: !!here, same: !!here && here === c.actor?.account, at: from.authAt ? iso(from.authAt) : null, ...passkey ? { passkey } : {} };
  },
  /** The front door reads the first generation's cookie and hands it over as `gen1`: it's used once, here, and not kept. */
  async 'signin.gen1'(c: C<'signin.gen1'>) {
    const cookie = c.headers.gen1 ?? '', not = () => new Refused('signed_out', 'You’re not signed in to InFlite on this device.'); if (!connected(c.env)) throw new Refused('source_down', 'Your InFlite account can’t be reached from here yet.');
    const from = HANDED.test(cookie) ? await adoptable(c.env, { cookie }) : null; if (!from) throw not();
    // (a sign-in handed on there from one of the two sites to the other is a new one, but says it was them no later than the first did)
    if (await c.env.DB.prepare('SELECT 1 FROM accounts WHERE gen1 = ? AND gen1_since > 0 AND gen1_since >= ?').bind(from.id, from.authAt).first()) throw new Refused('signed_out', 'A device was signed out since you last signed in to the older InFlite here. Sign in there again, then come back.');
    const why = await onlyByPasskey(c, from); if (why) throw new Refused('signed_out', why);
    const { id, first } = await carry(c.env, from, zoned(c.body.zone), c.place), a = await accountOf(c.env.DB, id); await readyGen1(c, a, { now: true });
    return { ...await enter(c, a, { device: c.body.device, at: from.authAt, lone: true, say: 'Carried on from InFlite' }, [must(c.env.DB, 'SELECT 1 FROM accounts WHERE id = ?1 AND gone IS NULL AND gen1_shut = 0 AND (gen1_since = 0 OR gen1_since < ?2)', id, from.authAt)]), first: first || !!a.waiting };
  },
  // (nor can this browser walk back in by what it still has of the older InFlite, until someone signs in there again)
  async 'signout'(c: C<'signout'>) { await c.env.DB.batch([...endSessions(c.env.DB, c.actor.account, 'id = ?2', c.actor.access), c.env.DB.prepare('UPDATE accounts SET gen1_since = ?2 WHERE id = ?1 AND gen1 IS NOT NULL').bind(c.actor.account, c.now.getTime())]); c.cookie(dropCookie); c.touch(c.actor.account, 'account'); return { ok: true as const }; },
  /** The older InFlite's own sign-ins go too, since each is a way in here. */
  async 'signout.others'(c: C<'signout.others'>) {
    const db = c.env.DB, a = await accountOf(db, c.actor.account), r = await db.batch<{ id: string }>([...endSessions(db, a.id, 'id <> ?2', c.actor.access), endAsked(db, a.id), ...(a.gen1_made ? [] : endOlder(db, a, c.now.getTime()))]);
    const ended = r[ENDED]!.results.length;
    // (any of them may be the one that's lost, so it's as when one's ended by itself)
    if (ended) await db.batch([toRenew(db, a.id), noted(db, a.id, `Signed out your other ${ended === 1 ? 'device' : 'devices'}`, c.place, c.now.getTime())]);
    await afterEnding(c, a); c.touch(a.id, 'account'); return { ended };
  },
};
/** Ends every sign-in this account has with the first generation. */
export const endOlder = (db: D1Database, a: Account, now: number) => a.gen1 ? [owe(db, a.gen1, 'end-all'), db.prepare('UPDATE accounts SET gen1_kept = NULL, gen1_checked = 0, gen1_since = ? WHERE id = ?').bind(now, a.id)] : [];
/** The first generation is told before it's asked for a new sign-in, or the new one would go too. */
export async function afterEnding(c: Any, a: Account) { if (a.gen1 && connected(c.env)) { await payOwed(c.env, a.gen1); await checkGen1(c.env, a.id, { now: true, entering: true }); } }
/** Which of `endSessions` answers with what was ended. */
export const ENDED = 2;

/* ---- with a phone ---- */
interface Qr { id: string; secret: string; device: string; place: string | null; key: string; kem: string | null; /** a hash of the code the phone shows, once it's said yes */ number: string; tries: number; state: 'waiting' | 'seen' | 'approved' | 'refused' | 'done'; account: string | null; lone: number; wrap: string | null; expires: number }
const NOT_QR = 'That code has run out. Make a new one on the other device.';
const draw = (n: number) => { const all = 2 ** 32, most = all - all % n; for (;;) { const x = crypto.getRandomValues(new Uint32Array(1))[0]!; if (x < most) return x % n; } };
/** How many times a code can be typed wrong before it's no use. */
const TRIES = 3, codeHash = (id: string, code: string) => hashText(`${id}.${code}`);
/** Asked for by the phone. The first account to open the code is the only one that can answer it. */
async function asked(c: Any, id: string, account: string) {
  const q = await c.env.DB.prepare("UPDATE qr SET account = ?2, state = 'seen' WHERE id = ?1 AND expires > ?3 AND ((state = 'waiting' AND account IS NULL) OR (state = 'seen' AND account = ?2)) RETURNING *").bind(id, account, c.now.getTime()).first<Qr>();
  if (!q) throw new Refused('not_found', NOT_QR); return q;
}
export const phone = {
  async 'signin.qr.start'(c: C<'signin.qr.start'>) {
    await checkBox(c.body.key); if (c.body.kem) await checkKem(c.body.kem); const id = newId('qr'), s = secret(), expires = c.now.getTime() + 3 * MIN;
    await c.env.DB.prepare('INSERT INTO qr (id, secret, device, place, key, number, numbers, expires, kem) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, await hashText(s), plain(c.body.device) || 'A device', c.place, c.body.key, '', '[]', expires, c.body.kem ?? null).run();
    // (the key's in the part of the address no server sees, so the phone can tell if what it's told here is another)
    return { id, secret: s, url: `${homeOf(c.env, c.origin)}/qr/${id}#${c.body.key}`, expires: iso(expires) };
  },
  async 'signin.qr.look'(c: C<'signin.qr.look'>) { const q = await asked(c, c.params.id, c.actor.account); return { device: q.device, where: q.place, here: c.place, key: q.key, ...(q.kem ? { kem: q.kem } : {}), expires: iso(q.expires) }; },
  /** A yes is answered with a code, shown on the phone and nowhere else, to be typed on the device that's asking. Whoever started it isn't told it, so a link somebody was sent lets nobody in. */
  async 'signin.qr.answer'(c: C<'signin.qr.answer'>) {
    const db = c.env.DB, now = c.now.getTime();
    if (!c.body.yes) {
      // (and until the code's been typed, a yes can be taken back)
      const r = await db.prepare("UPDATE qr SET account = ?2, state = 'refused', wrap = NULL WHERE id = ?1 AND expires > ?3 AND (state = 'waiting' AND account IS NULL OR state IN ('seen', 'approved') AND account = ?2)").bind(c.params.id, c.actor.account, now).run();
      if (!r.meta.changes) throw new Refused('not_found', NOT_QR); return { ok: true as const };
    }
    const q = await asked(c, c.params.id, c.actor.account), a = await accountOf(db, c.actor.account), wrap = c.body.wrap ? { ...checkWrap(c.body.wrap, a.epoch, ['device']), proof: undefined, created: iso(now) } : null, code = String(draw(1e6)).padStart(6, '0');
    const r = await db.prepare("UPDATE qr SET state = 'approved', number = ?2, wrap = ?3, lone = COALESCE((SELECT lone FROM sessions WHERE id = ?4), 0), expires = ?5 WHERE id = ?1 AND state = 'seen'").bind(q.id, await codeHash(q.id, code), wrap && JSON.stringify(wrap), c.actor.access, now + 3 * MIN).run();
    if (!r.meta.changes) throw new Refused('not_found', NOT_QR); return { ok: true as const, code };
  },
  async 'signin.qr.wait'(c: C<'signin.qr.wait'>): Promise<{ state: 'waiting' | 'seen' | 'approved' | 'refused' | 'expired'; me?: Awaited<ReturnType<typeof meOf>>; wrap?: WrapOut; sealed?: SealedOut[] }> {
    const db = c.env.DB, q = await db.prepare('SELECT * FROM qr WHERE id = ? AND expires > ?').bind(c.params.id, c.now.getTime()).first<Qr>();
    if (!q || !same(q.secret, await hashText(c.body.secret)) || q.state === 'done') return { state: 'expired' };
    if (q.state !== 'approved') return { state: q.state };
    // (the phone's said yes: now the code on it, which only somebody looking at both can type)
    if (!c.body.code) return { state: 'approved' };
    const tried = await db.prepare("UPDATE qr SET tries = tries + 1 WHERE id = ?1 AND state = 'approved' AND tries < ?2 RETURNING tries").bind(q.id, TRIES).first<number>('tries');
    if (tried === null) return { state: 'refused' };
    if (!same(q.number, await codeHash(q.id, c.body.code))) {
      if (tried < TRIES) throw new Refused('cannot', 'That isn’t the code on your phone. Look again, and type it here.', { field: 'code' });
      await db.prepare("UPDATE qr SET state = 'refused', wrap = NULL WHERE id = ? AND state = 'approved'").bind(q.id).run(); return { state: 'refused' };
    }
    const a = await accountOf(db, q.account!); await readyGen1(c, a, {});
    const { me, sealed } = await enter(c, a, { device: q.device, lone: !!q.lone, say: 'Signed in with a phone' }, [must(db, "SELECT 1 FROM qr WHERE id = ?1 AND state = 'approved'", q.id), db.prepare("UPDATE qr SET state = 'done', wrap = NULL WHERE id = ?").bind(q.id)]);
    return { state: 'approved', me, sealed, ...(q.wrap ? { wrap: parsed<WrapOut>(q.wrap)! } : {}) };
  },
};
