// What can reach an account, and ending any of it.
import { Refused, listed, routes, type Allows, type Reach, type RouteName, type RouteSpec } from '@inflite/contract';
import { hashText, iso, newId, secret } from '@inflite/server';
import { endBacks, HELD_BACKS } from './back.ts';
import { CHANGED, DAY, KEPT, type C } from './env.ts';
import { connected } from './gen1.ts';
import { ALLOWS, allowsOf, heldOf, mayConnect, paced, pacedOut } from './holds.ts';
import { drop, keys, passkeys, toRenew } from './keys.ts';
import { askedOf, changed, hasReadMail, isOver, keptOf, onceOf, readBy, readsMail, reachOf, wider, written } from './reach.ts';
import { VIA } from './recover.ts';
import { afterEnding, ENDED, endOlder, LEGACY_RP } from './signin.ts';
import { accountOf, dropCookie, endAsked, endSessions, must, noted, OPENS, plain, sure, surely, usedAt, warn, whereabouts, type PasskeyRow, type Session, type Way } from './store.ts';

const ok = { ok: true as const };
interface Kept { id: string; name: string; scopes: string; reach: string | null; created: number; used: number | null; expires?: number; site?: string | null }
interface App extends Kept { asked: string | null; known: number | null; mailed: number | null; held: number | null; pause: string | null }
/** Someone who's about to be let in, or can be already. */
interface Held { id: string; how: 'trusted' | 'code' | 'owner' | 'key'; place: string | null; ready: number; at: number; name: string }
interface Lock { id: string; kind: 'recovery' | 'trusted' | 'passkey'; whose: string; created: number; name: string | null; changed?: number; shut?: number | null; left?: number }
/** The way in from the first generation, in the list. */
const OLDER = 'gen1';
/** Said when someone would let one that can read Mail do things without asking. */
const ASKS = 'It can read Mail, so it always asks first. An email could hold words meant to steer it.';
/** And when they'd say yes in the chat of one that could be anybody's. */
export const UNKNOWN = 'InFlite can’t check who made it, so it can’t take its word for your yes. It asks you in InFlite.';
/** How many lines of one kind are listed. */
const FEW = 5;
/** What an app or a token has done, in a few words, by the name of the route or by what it takes. (null: a step of something that's counted by its end) */
const DID: Record<string, string | null> = {
  'day.get': 'Read your day', 'day.gaps': 'Looked for free time', 'plans.wish': 'Looked for free time', 'items.better': 'Looked for a better time', 'changes.list': 'Looked at what’s changed', 'me.get': 'Read who you are', search: 'Searched', 'file.get': 'Opened a file', 'file.version': 'Opened a file', 'file.start': null, 'file.part': null, 'file.finish': 'Added a file', 'journal.undo': 'Undid a change', 'access.want': 'Asked to see more', 'push.glance': null, 'push.glance.off': null, 'fitness.week': 'Read your training', 'routes.plan': 'Planned a route', 'mail.attach': null,
  'jobs.suggest': 'Suggested a job', 'jobs.start': 'Started a job', 'jobs.finish': 'Finished a job',
  'items:read': 'Read your things', 'notes:read': 'Read your notes and files', 'items:write': 'Changed your things', 'people:read': 'Read about your people', 'mail:read': 'Read your mail', 'mail:send': 'Sent mail as you', 'likes.get': 'Read how you like things', 'likes.suggest': 'Suggested something to remember', 'plans:write': 'Proposed a plan', 'rides:read': 'Read your rides', 'rides:write': 'Saved a ride', 'health:write': 'Added health readings', 'weather:read': 'Read your weather', 'money:read': 'Read your money',
};
const specOf = (route: string): RouteSpec | undefined => Object.hasOwn(routes, route) ? routes[route as RouteName] : undefined;
const didOf = (route: string) => { const by = DID[route]; return by !== undefined ? by : DID[listed(specOf(route)?.scope)[0] ?? ''] ?? 'Used InFlite'; };
interface Use { access: string; route: string; n: number }
const LATELY = 'SELECT access, route, SUM(n) AS n FROM uses WHERE account = ? AND day > ? GROUP BY access, route', lately = (now: number) => iso(now - 30 * DAY).slice(0, 10);
/** The most first. */
function latelyOf(uses: Use[], id: string): { lately?: { say: string; n: number }[] } {
  const all = new Map<string, number>(); for (const u of uses) { const say = u.access === id ? didOf(u.route) : null; if (say) all.set(say, (all.get(say) ?? 0) + u.n); }
  return all.size ? { lately: [...all].map(([say, n]) => ({ say, n })).sort((a, b) => b.n - a.n).slice(0, 12) } : {};
}
/** An app, as it's listed. */
function appOf(s: App, uses: Use[], now: number, here: string, who: Allows): Way {
  const reach = reachOf(s, now, 'app');
  return { id: s.id, kind: 'app', name: s.name, scopes: reach.scopes, ...(s.site ? { site: s.site } : {}), ...latelyOf(uses, s.id), created: iso(s.created), ...usedAt(s.used), here: s.id === here, reach, asked: askedOf(s), /* (left out for one from before that was noted) */ ...(s.known === null ? {} : { known: !!s.known }), ...(s.reach === null ? { first: true } : {}), ...heldOf(s, who) };
}
export const access = {
  async 'access.list'(c: C<'access.list'>) {
    const db = c.env.DB, a = c.actor.account, now = c.now.getTime(), q = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(a, ...v);
    const me = await accountOf(db, a), [devices, apps, tokens, own, locks, events, helping, ways, uses, allows] = (await db.batch([
      q('SELECT * FROM sessions WHERE account = ? AND seen > ? AND created > ? ORDER BY seen DESC', now - 180 * DAY, now - 365 * DAY), q('SELECT * FROM apps WHERE account = ? ORDER BY created DESC'), q('SELECT * FROM tokens WHERE account = ? AND expires > ? ORDER BY created DESC', now), q('SELECT * FROM passkeys WHERE account = ? ORDER BY created'),
      q(`SELECT w.id, w.kind, w.whose, w.created, a.name, w.shut, w.pub <> a.box AS changed FROM wraps w LEFT JOIN accounts a ON a.id = w.whose AND w.kind = 'trusted' WHERE w.account = ? AND w.kind IN ('recovery', 'trusted') AND (${OPENS} OR w.shut IS NOT NULL) ORDER BY w.created`), // (what can be done over and over never pushes out the rest)
      q(`SELECT at, say, place FROM (SELECT rowid AS n, at, say, place, kind, ROW_NUMBER() OVER (PARTITION BY kind ORDER BY at DESC, rowid DESC) AS nth FROM events WHERE account = ? AND at > ?) WHERE kind IS NULL OR nth <= ${FEW} ORDER BY at DESC, n DESC LIMIT 50`, now - 90 * DAY),
      q(`SELECT r.id, 'trusted' AS how, r.place, r.helped AS at, r.ready, h.name FROM recoveries r JOIN accounts h ON h.id = r.helper WHERE r.account = ? AND r.state = 'ready' AND r.expires > ? AND ${VIA}`, now), q(HELD_BACKS, now), q(LATELY, lately(now)), db.prepare(ALLOWS),
    ])).map((r) => r.results) as unknown as [Session[], App[], Kept[], PasskeyRow[], Lock[], { at: number; say: string; place: string | null }[], Held[], Held[], Use[], { v: string }[]];
    const all: Way[] = [
      ...devices.map((s) => ({ id: s.id, kind: 'device' as const, name: s.device, ...(s.place ? { detail: `Near ${s.place}` } : {}), created: iso(s.created), used: iso(s.seen), here: s.id === c.actor.access, ...(s.passkey ? { passkey: s.passkey } : {}) })),
      ...apps.map((s) => appOf(s, uses, now, c.actor.access, allowsOf(allows[0]?.v))),
      ...tokens.map((s) => ({ id: s.id, kind: 'token' as const, name: s.name, detail: `Runs out on ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: c.actor.zone }).format(s.expires)}`, scopes: reachOf(s, now, 'token').scopes, ...latelyOf(uses, s.id), created: iso(s.created), ...usedAt(s.used), here: s.id === c.actor.access })),
      ...own.map((p) => ({ id: p.id, kind: 'key' as const, name: p.label ?? 'Passkey', detail: p.rp === LEGACY_RP ? 'Passkey from InFlite’s old address. It can confirm it’s you, but not sign you in here' : 'Passkey', created: iso(p.created), ...usedAt(p.used), here: false })),
      ...locks.map((w) => ({ id: w.id, kind: 'key' as const, name: w.kind === 'recovery' ? 'Recovery key' : w.name ?? 'Someone who’s left', detail: w.kind === 'recovery' ? `Starts ${w.whose.slice(0, 4)}` : w.shut ? 'Has a new key, and can’t help just now. Choose them again' : w.changed ? 'Has a new key. Choose them again' : 'Can help you back in', created: iso(w.created), ...(w.kind === 'trusted' ? { account: w.whose } : {}), here: false })),
      ...(connected(c.env) && me.gen1 && !me.gen1_made && !me.gen1_gone ? [{ id: OLDER, kind: 'key' as const, name: 'The older InFlite', detail: me.gen1_shut ? 'Shut. Signing in there doesn’t let anyone in here' : 'Whoever signs in there can get in here', created: iso(me.created), here: false, off: !!me.gen1_shut }] : []),
    ];
    return { access: all, recent: events.map((e) => ({ at: iso(e.at), say: e.say, where: e.place })), held: [...helping, ...ways].sort((x, y) => x.ready - y.ready).map((r) => ({ id: r.id, how: r.how, by: r.name, where: r.place, at: iso(r.at), from: iso(r.ready) })) };
  },
  async 'access.end'(c: C<'access.end'>) {
    const db = c.env.DB, a = c.actor.account, id = c.params.id; if (id === OLDER) return shutOlder(c, true);
    const was = await db.prepare('SELECT device FROM sessions WHERE account = ? AND id = ?').bind(a, id).first<string>('device'), r = await db.batch<{ id: string; name?: string }>([...endSessions(db, a, 'id = ?2', id), db.prepare('DELETE FROM apps WHERE account = ? AND id = ? RETURNING id, name').bind(a, id), db.prepare('DELETE FROM tokens WHERE account = ? AND id = ? RETURNING id, name').bind(a, id), db.prepare('DELETE FROM did WHERE account = ? AND access = ?').bind(a, id)]);
    // (nor can it carry on from the older InFlite, until someone signs in there again)
    if (r[ENDED]!.results.length) { if (id === c.actor.access) c.cookie(dropCookie); else await db.batch([toRenew(db, a), endAsked(db, a), db.prepare('UPDATE accounts SET gen1_since = ? WHERE id = ?').bind(c.now.getTime(), a), noted(db, a, `Signed out ${was ?? 'a device'}`, c.place, c.now.getTime())]); c.touch(a, 'account'); return ok; }
    const gone = r[ENDED + 1]!.results[0] ?? r[ENDED + 2]!.results[0]; if (gone) { await noted(db, a, `Ended access for ${gone.name}`, c.place, c.now.getTime()).run(); c.touch(a, 'account'); return ok; }
    // (a key is a way back in, so taking one away is for someone who's just shown it's them)
    if (!c.actor.fresh) throw new Refused(c.actor.via === 'session' ? 'confirm' : 'not_found');
    return await db.prepare('SELECT 1 FROM passkeys WHERE account = ? AND id = ?').bind(a, id).first() ? passkeys['passkey.remove'](c) : keys['keys.unwrap'](c);
  },
  /** What an app may reach, from its next request on. It's never past what it asked for. Less is for anyone signed in as them; more only for someone who's just shown it's them. */
  async 'access.set'(c: C<'access.set'>) {
    const db = c.env.DB, a = c.actor.account, id = c.params.id, now = c.now.getTime(), b = c.body, find = () => db.prepare('SELECT * FROM apps WHERE account = ? AND id = ?').bind(a, id).first<App>();
    // (from what's there now each time: two changes at once, and the later would put back what the other had just taken away)
    for (let tries = 0; tries < 4; tries++) {
      const row = await find(); if (!row) throw new Refused('not_found', 'That app isn’t here any more.'); const asked = askedOf(row), was = keptOf(row, now, 'app');
      // (the front door's sign-in library lets go of an app for good the first time it's refused, so nothing said here would let it in again)
      if (isOver(was.until, now)) throw new Refused('cannot', 'Its time is up. To let it in again, connect it again from the app.');
      if ([...b.scopes ?? [], ...b.more?.scopes ?? []].some((s) => !asked.includes(s))) throw new Refused('cannot', 'It never asked for that. To give it more, connect it again from the app.', { field: 'scopes' });
      const to = changed(was, b, now, onceOf(row)); if (b.acts && b.acts !== 'ask' && (readsMail(to.scopes) || readsMail(to.more?.scopes ?? []))) throw new Refused('cannot', ASKS, { field: 'acts' });
      if (b.acts === 'chat' && !row.known) throw new Refused('cannot', UNKNOWN, { field: 'acts' });
      if (!c.actor.fresh && wider(was, to)) throw new Refused('confirm');
      // (that it could read Mail is never forgotten: it may still say something it read there)
      const mailed = hasReadMail(row) || readsMail([...to.scopes, ...to.more?.scopes ?? []]); if (mailed) await readBy(db, a, row.name).run();
      if (!await db.prepare("UPDATE apps SET reach = ?3, asked = ?4, scopes = '[]', mailed = CASE WHEN ?7 THEN 1 ELSE mailed END WHERE account = ?1 AND id = ?2 AND reach IS ?5 AND scopes = ?6 RETURNING id").bind(a, id, written(to, row), JSON.stringify(asked), row.reach, row.scopes, Number(mailed)).first()) continue;
      if (JSON.stringify(to) !== JSON.stringify(was)) { await noted(db, a, `Changed what ${row.name} may reach`, c.place, now, 'reach').run(); c.touch(a, 'account'); }
      return { access: appOf((await find()) ?? { ...row, reach: JSON.stringify(to) }, (await db.prepare(LATELY).bind(a, lately(now)).all<Use>()).results, now, c.actor.access, allowsOf(await db.prepare(ALLOWS).first<string>('v'))) };
    }
    throw new Refused('changed_elsewhere', 'Something was changed on another device at the same moment. Try again.');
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
      db.prepare('INSERT INTO tokens (id, hash, account, name, scopes, reach, created, expires, session) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, await hashText(token), c.actor.account, name, '[]', JSON.stringify({ scopes: [...new Set(b.scopes)], spaces: 'all', acts: 'ask', until: null } satisfies Reach), now, expires, session), noted(db, c.actor.account, `Made a token called ${name}`, c.place, now),
    ])) throw session && !await signed() ? new Refused('signed_out') : new Refused('cannot', 'You have 50 tokens. End one first.');
    // (one that ends with this device can do nothing its own sign-in couldn't, so it's only listed)
    if (session) c.touch(c.actor.account, 'account'); else warn(c, c.actor.account, 'A token was made', `It’s called ${name}. If that wasn’t you, open this and choose This wasn’t me.`); return { id, token, expires: iso(expires) };
  },
  async 'app.grant'(c: C<'app.grant'>) {
    const b = c.body, db = c.env.DB, a = await accountOf(db, c.actor.account), id = newId('app'), name = plain(b.name) || 'An app', now = c.now.getTime(); if (b.grant.length < 32) throw new Refused('bad_request'); await mayConnect(db, !!b.known);
    // (as they chose, put in order. Said nothing of, it's what it was let do, and nothing of anyone else's)
    const reach = changed({ scopes: [], spaces: [], acts: 'ask', until: null }, b.reach ?? { scopes: b.scopes }, now), asked = askedOf({ scopes: '[]', reach: '', asked: JSON.stringify([...b.asked ?? [], ...reach.scopes]) }); if (reach.acts === 'chat' && !b.known) reach.acts = 'ask';
    // (one that's connected again is a new row here, and still what it was: any by that name that has read their Mail, whether or not it's still let in, says so for it)
    const mailed = readsMail([...reach.scopes, ...reach.more?.scopes ?? []]) || !!await db.prepare('SELECT 1 FROM read_mail WHERE account = ? AND name = ?').bind(a.id, name).first() || (await db.prepare('SELECT scopes, reach, mailed FROM apps WHERE account = ? AND name = ?').bind(a.id, name).all<App>()).results.some(hasReadMail);
    await db.batch([...(mailed ? [readBy(db, a.id, name)] : []), db.prepare('INSERT INTO apps (id, hash, account, name, scopes, reach, asked, known, created, site, mailed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, await hashText(b.grant), a.id, name, '[]', JSON.stringify(reach), JSON.stringify(asked), Number(!!b.known), now, b.site ?? null, mailed ? 1 : null), noted(db, a.id, b.known ? `Let ${name} in` : `Let in an app that calls itself “${name}”`, c.place, now)]);
    warn(c, a.id, 'An app was let in', `${b.known ? name : `An app that calls itself “${name}”`} can now reach your account. If that wasn’t you, open this and choose This wasn’t me.`); return { access: id };
  },
  /** Whose it is comes from what's kept of the app or token, never from who asks. `held`: it's paused by now, by this or by anything else, so it isn't given what it asked for. */
  async 'access.used'(c: C<'access.used'>) {
    const { access: id, route, about } = c.body, now = c.now.getTime(), whose = 'FROM (SELECT account, id FROM apps WHERE id = ?1 UNION ALL SELECT account, id FROM tokens WHERE id = ?1) WHERE true', db = c.env.DB; if (!Object.hasOwn(routes, route)) throw new Refused('bad_request');
    // (the same change asked for again, when a connection dropped, is still the one)
    // (counted first, so that the one that was too many, which it's never given, isn't kept as something it was. A change is, as it's done)
    const count = paced(db, id, route, now), given = `${whose}${specOf(route)!.method === 'GET' ? ' AND NOT EXISTS (SELECT 1 FROM apps h WHERE h.id = ?1 AND h.held IS NOT NULL)' : ''}`;
    const r = await db.batch([...count, db.prepare(`INSERT INTO uses (account, access, day, route, n) SELECT account, id, ?2, ?3, 1 ${given} ON CONFLICT DO UPDATE SET n = n + 1`).bind(id, iso(now).slice(0, 10), route),
      ...(didOf(route) === null ? [] : [db.prepare(`INSERT INTO did (account, access, at, route, about) SELECT account, id, ?2, ?3, ?4 ${given} AND NOT (?3 = 'plans.make' AND EXISTS (SELECT 1 FROM did d WHERE d.access = ?1 AND d.route = ?3 AND d.about = ?4 AND ?4 <> '{}'))`).bind(id, now, route, JSON.stringify(about ?? {}))])]);
    return { held: await pacedOut(c, r.slice(0, count.length)) };
  },
  async 'access.done'(c: C<'access.done'>) {
    const db = c.env.DB, a = c.actor.account, id = c.params.id; if (!await db.prepare('SELECT 1 AS x FROM apps WHERE account = ?1 AND id = ?2 UNION ALL SELECT 1 FROM tokens WHERE account = ?1 AND id = ?2').bind(a, id).first()) throw new Refused('not_found', 'That app isn’t here any more.');
    const { results } = await db.prepare(`SELECT at, route, about FROM (SELECT *, row_number() OVER (PARTITION BY ${CHANGED} ORDER BY at DESC, id DESC) AS nth FROM did WHERE account = ?1 AND access = ?2 AND at > ?3) WHERE nth <= ${KEPT} ORDER BY at DESC, id DESC`).bind(a, id, c.now.getTime() - 30 * DAY).all<{ at: number; route: string; about: string }>();
    return { did: results.map((r) => ({ at: iso(r.at), route: r.route, say: didOf(r.route) ?? 'Used InFlite', about: JSON.parse(r.about) as object })) };
  },
};
/** Only once there's a passkey that signs in here by itself, or they'd be shutting themselves out. */
async function shutOlder(c: C<'access.older'> | C<'access.end'>, shut: boolean) {
  if (!c.actor.fresh) throw new Refused(c.actor.via === 'session' ? 'confirm' : 'not_found'); const db = c.env.DB, a = await accountOf(db, c.actor.account), now = c.now.getTime(); if (!connected(c.env) || !a.gen1 || a.gen1_made || a.gen1_gone) throw new Refused('not_found', 'This account isn’t joined to the older InFlite.');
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
  const used = c.actor.fresh ? own.find((p) => p.id === here.passkey) : undefined, sure = !!used, linked = !!a.gen1 && !a.gen1_made && !a.gen1_gone, joined = linked && connected(c.env), shut = linked && used?.rp === c.env.RP_ID;
  const bad = sure ? own.filter((p) => p !== used) : [];
  // (one from the old address doesn't sign them in here, so it can't take away one that does)
  if (bad.some((p) => p.rp === c.env.RP_ID) && used!.rp !== c.env.RP_ID && !joined) throw new Refused('confirm');
  // (a copy for a passkey that's gone is only here because nothing else could open the key, so it stays. But nobody may have that
  //  passkey any more, so it never counts as something that opens it)
  const lost = sure ? ways.filter((w) => w.kind !== 'passkey' || bad.some((p) => p.id === w.whose)) : [];
  // (something has to be left that opens the account key, or what it locks is lost for good: the recovery key's copy, which by itself lets
  //  nobody in, and whoever they've trusted longest of those who can open it, who's asked for nothing they may have lost. A passkey's own copy is kept then too, but never instead)
  const last = ways.every((w) => lost.includes(w) || (w.kind === 'passkey' && !own.some((p) => p.id === w.whose))), copy = last && lost.some((w) => w.kind === 'recovery'), trusted = lost.filter((w) => w.kind === 'trusted'), still = last ? trusted.find((w) => w.name && !w.left) ?? trusted.find((w) => w.name) ?? trusted[0] : undefined, helper = still?.left ? undefined : still?.name;
  const off = lost.filter((w) => !last || (w.kind === 'trusted' && w !== still)), cancelled = lost.some((w) => w.kind === 'recovery' && !w.left);
  // (all of that as it was read, this sign-in too: another device may be doing the same)
  const same = (what: string, ids: string[]) => must(db, `SELECT 1 WHERE (SELECT COUNT(*) FROM ${what}) = json_array_length(?2) AND NOT EXISTS (SELECT 1 FROM ${what} AND id NOT IN (SELECT value FROM json_each(?2)))`, a.id, JSON.stringify(ids));
  const as = [must(db, 'SELECT 1 FROM sessions WHERE id = ?1 AND account = ?2 AND passkey IS ?3', here.id, a.id, here.passkey), same('passkeys WHERE account = ?1', own.map((p) => p.id)), same("wraps WHERE account = ?1 AND kind <> 'device'", ways.map((w) => w.id))], r = await surely<{ id: string }>(db, [...as,
    ...endSessions(db, a.id, 'id <> ?2', here.id), db.prepare('DELETE FROM tokens WHERE account = ? RETURNING id').bind(a.id), db.prepare('DELETE FROM apps WHERE account = ? RETURNING id').bind(a.id), db.prepare('DELETE FROM did WHERE account = ? RETURNING id').bind(a.id),
    db.prepare('DELETE FROM invites WHERE by = ? AND used IS NULL').bind(a.id), db.prepare("DELETE FROM ceremonies WHERE account = ? AND kind <> 'recover'").bind(a.id), endAsked(db, a.id),
    ...(sure ? [...endBacks(db, a.id, now), db.prepare('DELETE FROM recoveries WHERE account = ?').bind(a.id),
      // (nor does a recovery key from before the account was started again let anyone in now. What it locks is kept)
      db.prepare("UPDATE old_keys SET body = json_set(body, '$.wraps', json((SELECT json_group_array(json(json_set(j.value, '$.proof', NULL))) FROM json_each(old_keys.body, '$.wraps') j))) WHERE account = ?1 AND json_array_length(body, '$.wraps') > 0").bind(a.id),
      // (an address that was put here these last days may be theirs: it's no way in until it's confirmed again, and of the links that put one back only the first, to what it was before any of that, still works)
      db.prepare('UPDATE accounts SET email_own = 0 WHERE id = ?1 AND EXISTS (SELECT 1 FROM email_undos WHERE account = ?1 AND expires > ?2)').bind(a.id, now), db.prepare('DELETE FROM email_undos WHERE account = ?1 AND hash <> (SELECT hash FROM email_undos WHERE account = ?1 AND expires > ?2 ORDER BY at LIMIT 1)').bind(a.id, now), db.prepare("UPDATE recoveries SET no = json_insert(no, '$[#]', ?1) WHERE state = 'waiting' AND (who IN (?1, ?2, lower(?3)) OR who IN (SELECT known FROM names WHERE account = ?1))").bind(a.id, a.known, a.email ?? a.known)] : []),
    ...(copy ? [db.prepare("UPDATE wraps SET proof = NULL WHERE account = ? AND kind = 'recovery'").bind(a.id)] : []), ...off.map((w) => db.prepare('DELETE FROM wraps WHERE account = ? AND id = ?').bind(a.id, w.id)), ...bad.flatMap((p) => drop(db, a.id, p.id, false)), toRenew(db, a.id),
    noted(db, a.id, `Ended everything but ${here.device}`, c.place, now, 'ended'), ...(cancelled ? [noted(db, a.id, copy ? 'Your recovery key can’t let anyone in now. Keep it until you replace your account key' : 'Your recovery key was cancelled. Make a new one', null, now)] : []),
    // (signing in there lets nobody in here from now on. The passkey they've just used is this account's own, whatever's done to it there)
    ...(shut ? [db.prepare('UPDATE accounts SET gen1_shut = 1 WHERE id = ?').bind(a.id), db.prepare('UPDATE passkeys SET carried = 0 WHERE id = ? AND account = ?').bind(used!.id, a.id)] : []),
    ...endOlder(db, a, now),
  ]); if (!r) return null;
  await afterEnding(c, a);
  warn(c, a.id, 'You ended everything else', `Only ${whereabouts(here.device, here.place)} is signed in now.${copy ? ' Keep your written recovery key until you replace your account key: it still opens your notes.' : cancelled ? ' Make a new recovery key next.' : ''}`);
  return { ended: [0, 1, 2].reduce((n, i) => n + r[as.length + ENDED + i]!.results.length, 0) + bad.length + lost.filter((w) => w.kind !== 'passkey' && w !== still && !w.left).length, keys: sure ? 'gone' as const : 'kept' as const, ...(helper ? { trusted: helper } : {}), ...(copy ? { recovery: true as const } : {}), ...(last && !copy && !helper && ways.some((w) => w.kind === 'passkey') ? { passkey: true as const } : {}), ...(joined ? { older: shut || a.gen1_shut ? 'shut' as const : 'open' as const } : {}) };
}
