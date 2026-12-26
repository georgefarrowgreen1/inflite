// You: what screens know about you, changing it, taking it with you and leaving. And who's asking, for the front door.
import { may, Refused } from '@inflite/contract';
import { iso } from '@inflite/server';
import { aboutBack, COMING, LETTER, stopFor } from './back.ts';
import { asideOf } from './earlier.ts';
import { DAY, type C, type Env } from './env.ts';
import { leftHere } from './first.ts';
import { checkGen1, due, owe, payOwed } from './gen1.ts';
import { askedOf, hasReadMail, reachOf, type Kept } from './reach.ts';
import { GOING_ON } from './recover.ts';
import { nameFor, zoned } from './signin.ts';
import { ALLOWS, allowsOf, heldOf } from './holds.ts';
import { GOES, MISSED, TOLD } from './sweep.ts';
import { accountOf, actorFrom, bySession, byToken, dayIn, dropCookie, endAsked, endSessions, GOING, goingOf, isoDay, knownAs, lockedOf, meOf, must, noted, parsed, plain, provedOf, sure, TIPS, unitsOf, dayOf, type Account, type MeOut, type Post } from './store.ts';

const bad = (message: string, field: string) => new Refused('bad_request', message, { field });
type Rows = Record<string, unknown>[];
/** How many names someone may have had in the last month. */
const NAMES = 20;
/** How long an earlier one is kept, from the day it's changed: so the last to be kept also says since when they've had the one they have. */
const KEPT = 30 * DAY;
/** Everything held here about an account, but what would let someone in as them. */
async function heldFor(env: Env, id: string) {
  const db = env.DB, a = await accountOf(db, id), allows = allowsOf(await db.prepare(ALLOWS).first<string>('v')), all = async (sql: string) => (await db.prepare(sql).bind(id).all()).results as Rows, when = (rows: Rows) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? iso(v) : v]))), may = async (sql: string, kind: 'app' | 'token') => (await all(sql)).map(({ scopes, reach, asked, mailed, held, pause, ...x }) => { const r = reachOf({ scopes, reach, known: x.known } as unknown as Kept, Date.now(), kind); return { ...when([x])[0], scopes: r.scopes, ...(kind === 'app' ? { reach: r, asked: askedOf({ scopes, reach, asked } as unknown as Parameters<typeof askedOf>[0]), known: !!x.known, mailed: hasReadMail({ scopes, reach, mailed } as unknown as Parameters<typeof hasReadMail>[0]), ...heldOf({ held, pause, known: x.known } as Parameters<typeof heldOf>[0], allows) } : {}) }; });
  return {
    account: { id: a.id, name: a.name, role: a.role, email: a.email, zone: a.zone, home: parsed(a.home), theme: a.theme, morning: a.morning, pinned: parsed(a.pinned), units: unitsOf(a), day: dayOf(a), quiet: a.quiet, off: parsed(a.off) ?? [], ride: a.ride, leaves: a.leaves ? iso(a.leaves) : null, created: iso(a.created), publicKeys: a.box && a.sign ? { box: a.box, sign: a.sign } : null },
    names: when(await all('SELECT name, until FROM names WHERE account = ? ORDER BY until')), passkeys: when(await all('SELECT id, label, created, used FROM passkeys WHERE account = ? ORDER BY created')), devices: when(await all('SELECT id, device, place, created, seen FROM sessions WHERE account = ? ORDER BY created')),
    tokens: await may('SELECT id, name, scopes, reach, created, expires, used FROM tokens WHERE account = ? ORDER BY created', 'token'), apps: await may('SELECT id, name, scopes, reach, asked, known, mailed, held, pause, created, used FROM apps WHERE account = ? ORDER BY created', 'app'), readMail: (await all('SELECT name FROM read_mail WHERE account = ? ORDER BY name')).map((r) => r.name),
    invitations: when(await all('SELECT id, name, email, role, space, created, expires, used FROM invites WHERE by = ? ORDER BY created')), history: when(await all('SELECT at, say, place FROM events WHERE account = ? ORDER BY at')),
    reports: when(await all('SELECT code, kind, words, page, version, device, detail, state, answer, at FROM reports WHERE by = ? ORDER BY at')), addresses: when(await all('SELECT email, at, expires FROM email_undos WHERE account = ? ORDER BY at')), wanted: when(await all('SELECT email, expires FROM email_changes WHERE account = ? AND email IS NOT NULL')),
    locked: await lockedOf(db, id), ...await asideOf(env, id),
  };
}
/** How long someone who's asked to go can still change their mind. */
const STAYS = 14 * DAY;
/** The end of an account here. What it had in other services has gone already. */
async function remove(c: C<'me.delete'> | C<'identity.remove'>) {
  const db = c.env.DB, id = c.actor.account, a = await db.prepare('SELECT * FROM accounts WHERE id = ?').bind(id).first<Account>(); if (!a) return { ok: true as const };
  const { results } = await db.prepare("SELECT account FROM wraps WHERE kind = 'trusted' AND whose = ?").bind(id).all<{ account: string }>();
  await db.batch([
    ...(a.gen1 && !a.gen1_made ? [leftHere(db, a, c.now.getTime())] : []),
    ...(a.gen1 ? [owe(db, a.gen1, a.gen1_made ? 'remove' : 'end')] : []), db.prepare("DELETE FROM wraps WHERE kind = 'trusted' AND whose = ?").bind(id),
    db.prepare('UPDATE invites SET used_by = NULL WHERE used_by = ?').bind(id), db.prepare('DELETE FROM ceremonies WHERE account = ?').bind(id), db.prepare('DELETE FROM once WHERE account = ?').bind(id), db.prepare(`DELETE FROM settings WHERE k = ${TIPS}`).bind(id),
    // (what the owner did about them stays in the owner's list, without their name. One they had before isn't known here, so a line with that in it says nothing at all)
    db.prepare("UPDATE owner_log SET say = CASE WHEN instr(say, ' ' || ?2) THEN replace(say, ' ' || ?2, ' somebody who’s left') ELSE 'Something about somebody who’s left' END, about = NULL WHERE about = ?1").bind(id, a.name), db.prepare('DELETE FROM accounts WHERE id = ?').bind(id),
  ]);
  for (const x of results) { c.tell({ account: x.account, title: `${a.name} can’t help you back in any more`, body: 'They’ve left InFlite. Choose someone else you trust.', url: '/settings/access', tag: 'trusted', kind: 'account' }); c.touch(x.account, 'account'); }
  if (a.gen1) c.later(payOwed(c.env, a.gen1)); return { ok: true as const };
}
export const me = {
  /** An app or a token was let see their day: it hears who they are and how to show it. Their address, how their account's kept and what they've chosen for themselves aren't its to know, and home is for one that may see their places. */
  async 'me.get'(c: C<'me.get'>): Promise<MeOut> {
    const a = await accountOf(c.env.DB, c.actor.account), all = await meOf(c.env, a, c.actor.fresh); if (c.actor.via !== 'token' && c.actor.via !== 'app') return all;
    const { account, name, role, zone, theme, created, units, day } = all; return { account, name, role, email: null, zone, home: may(c.actor, 'weather:read') ? all.home : null, theme, morning: null, pinned: [], has: { password: false, passkeys: 0, recovery: false, trusted: 0, gen1: false }, fresh: false, created, units, quiet: null, off: [], ride: null, day, setup: { shut: false }, emailProved: false };
  },
  async 'me.change'(c: C<'me.change'>) {
    const b = c.body, db = c.env.DB, a = await accountOf(db, c.actor.account), set: Record<string, string | number | null> = {};
    if (b.name !== undefined) { const n = nameFor(b.name); set.name = n; set.known = knownAs(n); }
    if (b.zone !== undefined) set.zone = zoned(b.zone);
    if (b.home !== undefined) { const h = b.home; if (h && (Math.abs(h.lat) > 90 || Math.abs(h.lon) > 180 || !plain(h.label))) throw bad('That place isn’t on the map.', 'home'); set.home = h && JSON.stringify({ label: plain(h.label), lat: h.lat, lon: h.lon }); }
    if (b.theme !== undefined) set.theme = b.theme;
    if (b.morning !== undefined) { if (b.morning !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.morning)) throw bad('Give the time as hours and minutes, like 07:30.', 'morning'); set.morning = b.morning; }
    if (b.pinned !== undefined) { if (b.pinned.some((p) => !/^[\w:./-]{1,80}$/.test(p))) throw bad('One of those can’t be pinned.', 'pinned'); set.pinned = JSON.stringify([...new Set(b.pinned)]); }
    // (what Day shows is kept with them, so each is written without the other's being lost, whoever else is changing it)
    if (b.units !== undefined || b.day) set.units = JSON.stringify({ ...b.units, ...(b.day ? { day: b.day } : {}) });
    const to = (n: string) => n !== 'units' || (b.units !== undefined && b.day) ? '?' : b.day ? "json_patch(COALESCE(units, '{}'), ?)" : "json_patch(?, json_object('day', json_extract(units, '$.day')))";
    if (b.quiet !== undefined) set.quiet = b.quiet; if (b.off !== undefined) set.off = JSON.stringify([...new Set(b.off)]); if (b.ride !== undefined) set.ride = b.ride;
    if (b.setup !== undefined) set.setup_shut = b.setup.shut ? c.now.getTime() : null;
    // (the day a place was first opened is kept, so its tip goes with that day. Put away, it's gone from every device)
    if (b.tip) { const { of, is } = b.tip, at = `$.${of}`; await (is === 'away' ? db.prepare(`UPDATE settings SET v = json_remove(v, ?2) WHERE k = ${TIPS}`).bind(a.id, at) : db.prepare(`UPDATE settings SET v = json_set(v, ?2, ?3) WHERE k = ${TIPS} AND json_extract(v, ?2) = ''`).bind(a.id, at, isoDay(a.zone, c.now.getTime()))).run(); if (is === 'away') c.touch(a.id, 'account'); }
    const names = Object.keys(set), now = c.now.getTime(), other = set.name !== undefined && set.name !== a.name, renamed = other && !!a.gen1, had = other && set.known !== a.known;
    // (whoever's locked out may only know the name it had, and none of those is pushed out by another. Any of them can always be gone back to)
    if (had && !await db.prepare('SELECT 1 FROM names WHERE account = ? AND known = ? AND until > ?').bind(a.id, set.known, now).first() && (await db.prepare('SELECT COUNT(*) AS n FROM names WHERE account = ? AND until > ?').bind(a.id, now).first<number>('n'))! >= NAMES) throw new Refused('cannot', 'You’ve changed your name a lot lately. Try again in a few weeks.', { field: 'name' });
    if (names.length) await db.batch([db.prepare(`UPDATE accounts SET ${names.map((n) => `${n} = ${to(n)}`).join(', ')} WHERE id = ?`).bind(...names.map((n) => set[n]), a.id), ...(other ? [noted(db, a.id, `Changed your name from ${a.name} to ${set.name}`, c.place, now, 'name')] : []),
      ...(had ? [db.prepare('INSERT INTO names (account, known, name, until, held) SELECT ?1, ?2, ?3, ?4 + ?5, ?4 - COALESCE(MAX(until) - ?5, ?6) FROM names WHERE account = ?1 ON CONFLICT (account, known) DO UPDATE SET name = excluded.name, until = excluded.until, held = MAX(held, excluded.held)').bind(a.id, a.known, a.name, now, KEPT, a.created)] : []), ...(renamed ? [owe(db, a.gen1!, 'rename', set.name as string)] : [])]);
    // (one still to be made there is made with its new name)
    if (renamed && !a.gen1_wanted) c.later(payOwed(c.env, a.gen1!));
    if (names.length) c.touch(a.id, 'account'); return meOf(c.env, await accountOf(db, a.id), c.actor.fresh);
  },
  /** Twice is once, and so is keeping one nobody asked to delete. */
  async 'me.keep'(c: C<'me.keep'>) {
    const db = c.env.DB, id = c.actor.account, [, kept] = await db.batch([
      db.prepare("INSERT INTO events (account, at, say, place) SELECT id, ?2, 'Kept your account', ?3 FROM accounts WHERE id = ?1 AND leaves IS NOT NULL AND gone IS NULL AND leaves_by IS NULL").bind(id, c.now.getTime(), c.place),
      db.prepare('UPDATE accounts SET leaves = NULL, leaves_told = NULL WHERE id = ? AND gone IS NULL AND leaves_by IS NULL').bind(id), db.prepare("DELETE FROM notices WHERE account = ? AND tag = 'leaving' AND account IN (SELECT id FROM accounts WHERE leaves IS NULL)").bind(id),
    ]);
    // (whoever runs InFlite removed it, so it's theirs to keep. Otherwise part of what they had may have gone already)
    const still = kept!.meta.changes ? null : await db.prepare('SELECT gone, leaves_by FROM accounts WHERE id = ?').bind(id).first<{ gone: number | null; leaves_by: string | null }>();
    if (still && !still.gone && still.leaves_by) throw new Refused('not_allowed', 'Whoever runs InFlite removed this account, so only they can keep it.', { field: 'leaving' });
    if (still) throw new Refused('cannot', 'This account is already being deleted.', { field: 'leaving' });
    c.touch(id, 'account'); return meOf(c.env, await accountOf(db, id), c.actor.fresh);
  },
  'me.export': async (c: C<'me.export'>) => Response.json(await heldFor(c.env, c.actor.account)),
  'identity.export': async (c: C<'identity.export'>): Promise<unknown> => heldFor(c.env, c.actor.account),
  /** In fourteen days, unless they say `now`. Until then it can be kept, from here or by signing in again; nothing else that was in still is. */
  async 'me.delete'(c: C<'me.delete'>) {
    const db = c.env.DB, now = c.now.getTime(), a = await accountOf(db, c.actor.account), to = provedOf(a), post = (kind: 'leaving' | 'left', values = {}): { post?: Post } => to ? { post: { to, kind, values } } : {};
    if (c.body.now) { const r = await remove(c); c.cookie(dropCookie); return { ...r, leaves: null, ...post('left') }; }
    // (asked twice, it's still the first date. And it's they who ask: the version before 2.5 keeps an account the owner had removed, and leaves it said that it was)
    if (!await sure(db, [
      must(db, 'SELECT 1 FROM accounts WHERE id = ?1 AND gone IS NULL', a.id), must(db, 'SELECT 1 FROM sessions WHERE id = ?1 AND account = ?2', c.actor.access, a.id),
      a.leaves === null && noted(db, a.id, 'Asked for your account to be deleted', c.place, now), db.prepare('UPDATE accounts SET leaves = ?2, leaves_told = NULL, leaves_by = NULL WHERE id = ?1 AND leaves IS NULL').bind(a.id, now + STAYS),
      ...endSessions(db, a.id, 'id <> ?2', c.actor.access), endAsked(db, a.id), db.prepare('DELETE FROM tokens WHERE account = ?').bind(a.id), db.prepare('DELETE FROM apps WHERE account = ?').bind(a.id),
    ])) throw new Refused('signed_out');
    const leaves = (await accountOf(db, a.id)).leaves ?? now + STAYS; c.touch(a.id, 'account'); if (a.leaves !== null) return { ok: true as const, leaves: iso(leaves) };
    // (whoever asked may not be them, so an address of theirs hears of it. Without one, whatever still gets their notifications does)
    if (!to) c.tell({ account: a.id, title: `Your account will be deleted on ${dayIn(a.zone, leaves)}`, body: GOING, url: '/', tag: 'leaving', kind: 'account' });
    return { ok: true as const, leaves: iso(leaves), ...post('leaving', { leaves: iso(leaves), zone: a.zone }) };
  },
  'identity.remove': (c: C<'identity.remove'>) => remove(c),
  /** Those with a recovery in them only count while it's still going on. */
  async 'identity.due'(c: C<'identity.due'>) {
    const now = c.now.getTime(), { results } = await c.env.DB.prepare('DELETE FROM notices WHERE rowid IN (SELECT rowid FROM notices WHERE at <= ? ORDER BY at LIMIT 200) RETURNING *').bind(now).all<{ account: string; at: number; title: string; body: string; tag: string; recovery: string | null }>(); let told = 0;
    const letters: Post[] = [];
    for (const n of results) {
      // (of a way back in, or a new key that's been asked for, only while it's still to come)
      const back = aboutBack(n.tag); if (back && n.tag.startsWith(LETTER)) {
        const a = await c.env.DB.prepare('SELECT email, zone FROM accounts WHERE id = ? AND gone IS NULL').bind(n.account).first<{ email: string | null; zone: string }>(), s = a?.email ? await stopFor(c.env.DB, back, now) : null;
        if (s) letters.push({ to: a!.email!, kind: 'back-made', values: { key: 'yes', stop: s.stop, ready: iso(s.ready), zone: a!.zone, held: 'yes' } }); continue;
      }
      if (back && !await c.env.DB.prepare(`SELECT 1 FROM backs b WHERE b.id = ?1 AND ${COMING('b', '?2')}`).bind(back, now).first()) continue;
      if (n.recovery && !await c.env.DB.prepare(`SELECT 1 FROM recoveries r WHERE r.id = ? AND ${GOING_ON}`).bind(n.recovery).first()) continue; c.tell({ account: n.account, title: n.title, body: n.body, url: n.tag === 'running' ? '/settings/running' : n.tag === 'leaving' ? '/' : '/settings/access', tag: n.tag, kind: 'account' }); c.touch(n.account, 'account'); told++;
    }
    // (worked out from the date and not kept as a notice, so that one that's moved leaves none behind. Nobody goes until 48 hours after it. The front
    //  door passes on 200 at once, and the rest wait for the next time)
    const { results: going } = await c.env.DB.prepare('UPDATE accounts SET leaves_told = ?1 WHERE id IN (SELECT id FROM accounts WHERE leaves <= ?1 + ?2 AND leaves_told IS NULL AND gone IS NULL ORDER BY leaves LIMIT ?3) RETURNING id, leaves, leaves_by, zone').bind(now, TOLD, 200 - results.length).all<{ id: string; leaves: number; leaves_by: string | null; zone: string }>();
    for (const a of going) { c.tell({ account: a.id, title: `Your account will be deleted on ${dayIn(a.zone, Math.max(a.leaves, now + TOLD))}`, body: goingOf(a.leaves_by), url: '/', tag: 'leaving', kind: 'account' }); c.touch(a.id, 'account'); told++; }
    return { told, ...(letters.length ? { letters } : {}) };
  },
  /** Only those who asked to go, whose time is up, and who were told so two days ago or more; and only while this version's own sweep has run each
   *  night, since one that doesn't know of the date lets them go on as if they'd never asked. They're marked before anything's removed, so nobody can
   *  keep an account that's half gone, and named each day until they have. (One marked by the version before 2.1, for an older account that had
   *  gone, isn't named, and the next sweep lets them back in) */
  async 'identity.gone'(c: C<'identity.gone'>) {
    const now = c.now.getTime(), [, r] = await c.env.DB.batch<{ id: string; never: number }>([
      c.env.DB.prepare("UPDATE accounts SET gone = ?1 WHERE leaves <= ?1 AND leaves_told <= ?1 - ?2 AND gone IS NULL AND EXISTS (SELECT 1 FROM ran WHERE what = 'sweep' AND at >= ?1 - ?3)").bind(now, TOLD, MISSED),
      c.env.DB.prepare(`SELECT id, waiting IS NOT NULL AS never FROM accounts WHERE gone IS NOT NULL AND ${GOES} ORDER BY gone LIMIT 500`),
    ]);
    // (said of each every night until they've gone, so that however far removing them had come, it's finished the way it began)
    return { accounts: r!.results.map((a) => a.id), never: r!.results.filter((a) => a.never).map((a) => a.id) };
  },
};
export const actors = {
  async 'identity.people'(c: C<'identity.people'>) {
    const { results } = await c.env.DB.prepare('SELECT id, name, role, leaves FROM accounts WHERE gone IS NULL ORDER BY lower(name), id').all<Pick<Account, 'id' | 'name' | 'role' | 'leaves'>>(); return { people: results.map((a) => ({ account: a.id, name: a.name, role: a.role, leaving: a.leaves !== null })) };
  },
  async 'actor.resolve'(c: C<'actor.resolve'>) {
    const now = c.now.getTime(), { cookie, token } = c.body, found = token ? await byToken(c.env, token, now) : cookie ? await bySession(c.env, cookie, now) : null;
    if (!found) return { actor: null, ...(cookie && !token ? { cookie: [dropCookie] } : {}) };
    if (due(c.env, found.account, now)) c.later(checkGen1(c.env, found.account.id));
    return { actor: found.actor, ...('cookie' in found && found.cookie ? { cookie: [found.cookie as string] } : {}) };
  },
  /** Nobody, for someone who's leaving: nothing's done in their name until they've said that they're staying. */
  async 'actor.of'(c: C<'actor.of'>) {
    const of = () => c.env.DB.prepare('SELECT * FROM accounts WHERE id = ? AND gone IS NULL AND leaves IS NULL').bind(c.params.account).first<Account>(); let a = await of(); if (!a) return { actor: null };
    if (due(c.env, a, c.now.getTime())) { const p = checkGen1(c.env, a.id); if (a.gen1_kept) c.later(p); else { await p; a = await of(); if (!a) return { actor: null }; } }
    return { actor: await actorFrom(c.env, a, { via: 'system', access: '', scopes: '*', fresh: false }) };
  },
};
