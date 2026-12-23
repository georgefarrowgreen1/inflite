// You: what screens know about you, changing it, taking it with you and leaving. And who's asking, for the front door.
import { Refused } from '@inflite/contract';
import { iso, notYet } from '@inflite/server';
import { DAY, type C } from './env.ts';
import { checkGen1, due, owe, payOwed } from './gen1.ts';
import { GOING_ON } from './recover.ts';
import { nameFor, zoned } from './signin.ts';
import { accountOf, actorFrom, bySession, byToken, dropCookie, knownAs, lockedOf, meOf, noted, parsed, plain, unitsOf, type Account } from './store.ts';

const bad = (message: string, field: string) => new Refused('bad_request', message, { field });
type Rows = Record<string, unknown>[];
/** How many names someone may have had in the last month. */
const NAMES = 20;
/** How long an earlier one is kept, from the day it's changed: so the last to be kept also says since when they've had the one they have. */
const KEPT = 30 * DAY;
/** Everything held here about an account, but what would let someone in as them. */
async function heldFor(db: D1Database, id: string) {
  const a = await accountOf(db, id), all = async (sql: string) => (await db.prepare(sql).bind(id).all()).results as Rows, when = (rows: Rows) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? iso(v) : k === 'scopes' ? parsed(v as string) : v])));
  return {
    account: { id: a.id, name: a.name, role: a.role, email: a.email, zone: a.zone, home: parsed(a.home), theme: a.theme, morning: a.morning, pinned: parsed(a.pinned), units: unitsOf(a), quiet: a.quiet, off: parsed(a.off) ?? [], ride: a.ride, leaves: a.leaves ? iso(a.leaves) : null, created: iso(a.created), publicKeys: a.box && a.sign ? { box: a.box, sign: a.sign } : null },
    names: when(await all('SELECT name, until FROM names WHERE account = ? ORDER BY until')), passkeys: when(await all('SELECT id, label, created, used FROM passkeys WHERE account = ? ORDER BY created')), devices: when(await all('SELECT id, device, place, created, seen FROM sessions WHERE account = ? ORDER BY created')),
    tokens: when(await all('SELECT id, name, scopes, created, expires, used FROM tokens WHERE account = ? ORDER BY created')), apps: when(await all('SELECT id, name, scopes, created, used FROM apps WHERE account = ? ORDER BY created')),
    invitations: when(await all('SELECT id, name, email, role, space, created, expires, used FROM invites WHERE by = ? ORDER BY created')), history: when(await all('SELECT at, say, place FROM events WHERE account = ? ORDER BY at')),
    reports: when(await all('SELECT code, kind, words, page, version, device, detail, state, answer, at FROM reports WHERE by = ? ORDER BY at')), addresses: when(await all('SELECT email, at, expires FROM email_undos WHERE account = ? ORDER BY at')), wanted: when(await all('SELECT email, expires FROM email_changes WHERE account = ? AND email IS NOT NULL')),
    locked: await lockedOf(db, id),
  };
}
/** The end of an account here. What it had in other services has gone already. */
async function remove(c: C<'me.delete'> | C<'identity.remove'>) {
  const db = c.env.DB, id = c.actor.account, a = await db.prepare('SELECT * FROM accounts WHERE id = ?').bind(id).first<Account>(); if (!a) return { ok: true as const };
  const { results } = await db.prepare("SELECT account FROM wraps WHERE kind = 'trusted' AND whose = ?").bind(id).all<{ account: string }>();
  await db.batch([
    ...(a.gen1 ? [owe(db, a.gen1, a.gen1_made ? 'remove' : 'end')] : []), db.prepare("DELETE FROM wraps WHERE kind = 'trusted' AND whose = ?").bind(id),
    db.prepare('UPDATE invites SET used_by = NULL WHERE used_by = ?').bind(id), db.prepare('DELETE FROM ceremonies WHERE account = ?').bind(id), db.prepare('DELETE FROM once WHERE account = ?').bind(id), db.prepare('DELETE FROM accounts WHERE id = ?').bind(id),
  ]);
  for (const x of results) { c.tell({ account: x.account, title: `${a.name} can’t help you back in any more`, body: 'They’ve left InFlite. Choose someone else you trust.', url: '/settings/access', tag: 'trusted', kind: 'account' }); c.touch(x.account, 'account'); }
  if (a.gen1) c.later(payOwed(c.env, a.gen1)); return { ok: true as const };
}
export const me = {
  'me.get': async (c: C<'me.get'>) => meOf(c.env, await accountOf(c.env.DB, c.actor.account), c.actor.fresh),
  async 'me.change'(c: C<'me.change'>) {
    const b = c.body, db = c.env.DB, a = await accountOf(db, c.actor.account), set: Record<string, string | number | null> = {};
    if (b.name !== undefined) { const n = nameFor(b.name); set.name = n; set.known = knownAs(n); }
    if (b.zone !== undefined) set.zone = zoned(b.zone);
    if (b.home !== undefined) { const h = b.home; if (h && (Math.abs(h.lat) > 90 || Math.abs(h.lon) > 180 || !plain(h.label))) throw bad('That place isn’t on the map.', 'home'); set.home = h && JSON.stringify({ label: plain(h.label), lat: h.lat, lon: h.lon }); }
    if (b.theme !== undefined) set.theme = b.theme;
    if (b.morning !== undefined) { if (b.morning !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.morning)) throw bad('Give the time as hours and minutes, like 07:30.', 'morning'); set.morning = b.morning; }
    if (b.pinned !== undefined) { if (b.pinned.some((p) => !/^[\w:./-]{1,80}$/.test(p))) throw bad('One of those can’t be pinned.', 'pinned'); set.pinned = JSON.stringify([...new Set(b.pinned)]); }
    if (b.units !== undefined) set.units = b.units && JSON.stringify(b.units); if (b.quiet !== undefined) set.quiet = b.quiet; if (b.off !== undefined) set.off = JSON.stringify([...new Set(b.off)]); if (b.ride !== undefined) set.ride = b.ride;
    if (b.setup !== undefined) set.setup_shut = b.setup.shut ? c.now.getTime() : null;
    const names = Object.keys(set), now = c.now.getTime(), other = set.name !== undefined && set.name !== a.name, renamed = other && !!a.gen1, had = other && set.known !== a.known;
    // (whoever's locked out may only know the name it had, and none of those is pushed out by another. Any of them can always be gone back to)
    if (had && !await db.prepare('SELECT 1 FROM names WHERE account = ? AND known = ? AND until > ?').bind(a.id, set.known, now).first() && (await db.prepare('SELECT COUNT(*) AS n FROM names WHERE account = ? AND until > ?').bind(a.id, now).first<number>('n'))! >= NAMES) throw new Refused('cannot', 'You’ve changed your name a lot lately. Try again in a few weeks.', { field: 'name' });
    if (names.length) await db.batch([db.prepare(`UPDATE accounts SET ${names.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`).bind(...names.map((n) => set[n]), a.id), ...(other ? [noted(db, a.id, `Changed your name from ${a.name} to ${set.name}`, c.place, now, 'name')] : []),
      ...(had ? [db.prepare('INSERT INTO names (account, known, name, until, held) SELECT ?1, ?2, ?3, ?4 + ?5, ?4 - COALESCE(MAX(until) - ?5, ?6) FROM names WHERE account = ?1 ON CONFLICT (account, known) DO UPDATE SET name = excluded.name, until = excluded.until, held = MAX(held, excluded.held)').bind(a.id, a.known, a.name, now, KEPT, a.created)] : []), ...(renamed ? [owe(db, a.gen1!, 'rename', set.name as string)] : [])]);
    // (one still to be made there is made with its new name)
    if (renamed && !a.gen1_wanted) c.later(payOwed(c.env, a.gen1!));
    if (names.length) c.touch(a.id, 'account'); return meOf(c.env, await accountOf(db, a.id), c.actor.fresh);
  },
  'me.keep': notYet,
  'me.export': async (c: C<'me.export'>) => Response.json(await heldFor(c.env.DB, c.actor.account)),
  'identity.export': async (c: C<'identity.export'>): Promise<unknown> => heldFor(c.env.DB, c.actor.account),
  async 'me.delete'(c: C<'me.delete'>) { const r = await remove(c); c.cookie(dropCookie); return r; },
  'identity.remove': (c: C<'identity.remove'>) => remove(c),
  /** Those with a recovery in them only count while it's still going on. */
  async 'identity.due'(c: C<'identity.due'>) {
    const now = c.now.getTime(), { results } = await c.env.DB.prepare('DELETE FROM notices WHERE rowid IN (SELECT rowid FROM notices WHERE at <= ? ORDER BY at LIMIT 200) RETURNING *').bind(now).all<{ account: string; at: number; title: string; body: string; tag: string; recovery: string | null }>(); let told = 0;
    for (const n of results) { if (n.recovery && !await c.env.DB.prepare(`SELECT 1 FROM recoveries r WHERE r.id = ? AND ${GOING_ON}`).bind(n.recovery).first()) continue; c.tell({ account: n.account, title: n.title, body: n.body, url: '/settings/access', tag: n.tag, kind: 'account' }); c.touch(n.account, 'account'); told++; }
    return { told };
  },
  /** Only those who asked to go. (One marked by the version before 2.1 for an older account that had gone didn't, and the next sweep lets them back in) */
  async 'identity.gone'(c: C<'identity.gone'>) { return { accounts: (await c.env.DB.prepare('SELECT id FROM accounts WHERE gone IS NOT NULL AND leaves IS NOT NULL ORDER BY gone LIMIT 500').all<{ id: string }>()).results.map((a) => a.id) }; },
};
export const actors = {
  async 'actor.resolve'(c: C<'actor.resolve'>) {
    const now = c.now.getTime(), { cookie, token } = c.body, found = token ? await byToken(c.env, token, now) : cookie ? await bySession(c.env, cookie, now) : null;
    if (!found) return { actor: null, ...(cookie && !token ? { cookie: [dropCookie] } : {}) };
    if (due(c.env, found.account, now)) c.later(checkGen1(c.env, found.account.id));
    return { actor: found.actor, ...('cookie' in found && found.cookie ? { cookie: [found.cookie as string] } : {}) };
  },
  async 'actor.of'(c: C<'actor.of'>) {
    const of = () => c.env.DB.prepare('SELECT * FROM accounts WHERE id = ? AND gone IS NULL').bind(c.params.account).first<Account>(); let a = await of(); if (!a) return { actor: null };
    if (due(c.env, a, c.now.getTime())) { const p = checkGen1(c.env, a.id); if (a.gen1_kept) c.later(p); else { await p; a = await of(); if (!a) return { actor: null }; } }
    return { actor: await actorFrom(c.env, a, { via: 'system', access: '', scopes: '*', fresh: false }) };
  },
};
