// Stopping an assistant for now: by its person, by InFlite when it's reading far more than anyone's question needs, and by whoever runs InFlite for everyone's.
// Nothing's lost by any of them. What let it in is still there, so it carries on once it's let.
import { Allows, Refused, routes, type RouteName, type RouteSpec } from '@inflite/contract';
import { faultOf, iso, type Handlers } from '@inflite/server';
import { MIN, type Any, type C, type Env } from './env.ts';
import { isOver, keptOf, type Kept } from './reach.ts';
import { noted, parsed, type Way } from './store.ts';

/** The most in an hour: emails opened, and anything at all. One more, and it's paused before it's given it. */
export const MOST = { mail: 60, much: 600 } as const;
const ok = { ok: true as const };
interface Pause { why: 'you' | 'mail' | 'much'; at: number; from?: number; changed?: 0 | 1 }

/* ---- which are allowed at all ---- */
/** Where that's kept, in `settings`. Never chosen, it's anyone's, as it always was; and what can't be understood here, from a release that knows more, is none. */
export const ALLOWS = "SELECT v FROM settings WHERE k = 'assistants'";
export const allowsOf = (v: string | null | undefined): Allows => v === null || v === undefined ? 'anyone' : Allows.safeParse(v).data ?? 'off';
/** Whether that shuts one out, and which of the two ways. */
export const barred = (who: Allows, known: unknown): 'off' | 'checked' | null => who === 'off' ? 'off' : who === 'checked' && !known ? 'checked' : null;
/** The same in SQL, of a row of `apps`, by ?1. */
const BARRED = "(?1 = 'off' OR ?1 = 'checked' AND COALESCE(known, 0) = 0)";
/** Says no to one that isn't allowed, before it's let in. */
export async function mayConnect(db: D1Database, known: boolean): Promise<void> {
  const no = barred(allowsOf(await db.prepare(ALLOWS).first<string>('v')), known);
  if (no) throw new Refused('cannot', no === 'off' ? 'Whoever runs this InFlite has turned assistants off.' : 'Whoever runs this InFlite only allows assistants it can check.');
}

/* ---- reading far too much ---- */
/** What's opening an email: a conversation, or one message of it as it came. And asking to see more, which isn't a GET and changes nothing. Anything else that isn't one is taken for a change. */
const MAIL = new Set<string>(['mail.thread', 'mail.original']), ASKS = 'access.want', kindOf = (route: string) => MAIL.has(route) ? 'mail' : route === ASKS || (routes[route as RouteName] as unknown as RouteSpec).method === 'GET' ? 'read' : 'change';
/** What one from before any of this may reach is moved to where this release keeps it, once it's stopped. A release from before knows nothing of a pause, and goes by the older column alone: so if InFlite's ever put back to one, what's stopped has nothing there, and here it's as it was. */
const outOfOld = (db: D1Database) => { const had = "CASE WHEN scopes LIKE '%\"items:read\"%' AND scopes NOT LIKE '%\"notes:read\"%' THEN json_insert(scopes, '$[#]', 'notes:read') ELSE scopes END"; return db.prepare(`UPDATE apps SET asked = COALESCE(asked, ${had}), reach = json_object('scopes', json(${had}), 'spaces', 'all', 'acts', 'ask', 'until', NULL), scopes = '[]' WHERE held IS NOT NULL AND reach IS NULL AND json_valid(scopes)`); };
/** Counts one more, in the one batch with whether that was too many, so that of any number at once each is counted and only one is the one that pauses it. The last hour is the last sixty minutes by the clock. */
export function paced(db: D1Database, id: string, route: string, now: number): D1PreparedStatement[] {
  const minute = Math.floor(now / MIN), what = kindOf(route);
  return [
    db.prepare('INSERT INTO paces (access, minute, what, n) SELECT id, ?2, ?3, 1 FROM apps WHERE id = ?1 ON CONFLICT DO UPDATE SET n = n + 1').bind(id, minute, what),
    db.prepare(`UPDATE apps SET held = ?3, pause = h.pause FROM (SELECT json_object('why', CASE WHEN mail > ${MOST.mail} THEN 'mail' ELSE 'much' END, 'at', ?3, 'from', ${MIN} * CASE WHEN mail > ${MOST.mail} THEN opened ELSE began END, 'changed', changed) AS pause
      FROM (SELECT TOTAL(CASE what WHEN 'mail' THEN n END) AS mail, TOTAL(n) AS much, MIN(CASE what WHEN 'mail' THEN minute END) AS opened, MIN(minute) AS began, MAX(what = 'change') AS changed FROM paces WHERE access = ?1 AND minute > ?2 - 60) WHERE mail > ${MOST.mail} OR much > ${MOST.much}) AS h
      WHERE id = ?1 AND held IS NULL RETURNING id, account, name, pause`).bind(id, minute, now),
    // (one that was on its way as it was paused was still done)
    ...(what === 'change' ? [db.prepare("UPDATE apps SET pause = json_set(pause, '$.changed', 1) WHERE id = ? AND pause IS NOT NULL").bind(id)] : []),
    db.prepare('SELECT held FROM apps WHERE id = ?').bind(id),
  ];
}
/** What came of that: whether it's stopped now. Its person's told as it happens, once: how many and what sort of thing, and never which. */
export async function pacedOut(c: Any, r: D1Result[]): Promise<boolean> {
  const was = r[1]!.results[0] as { id: string; account: string; name: string; pause: string } | undefined;
  if (was) {
    await outOfOld(c.env.DB).run().catch((e: unknown) => console.error(JSON.stringify({ where: 'identity:pause', what: 'what it had wasn’t moved', ...faultOf(e) })));
    const say = parsed<Pause>(was.pause)?.why === 'mail' ? `It opened ${MOST.mail} emails in an hour.` : `It asked for ${MOST.much} things in an hour.`;
    // (told whatever becomes of the line in their history: it's paused by now, and nothing would tell them later)
    c.tell({ account: was.account, title: `${was.name} is paused`, body: `${say} Let it go on, or end it.`, url: `/settings/access/${encodeURIComponent(was.id)}`, tag: `held-${was.id}`, kind: 'account' }); c.touch(was.account, 'account');
    await noted(c.env.DB, was.account, `Paused ${was.name}. ${say}`, null, c.now.getTime()).run().catch((e: unknown) => console.error(JSON.stringify({ where: 'identity:pause', what: 'the line in their history wasn’t written', ...faultOf(e) })));
  }
  return !!(r.at(-1)!.results[0] as { held: number | null } | undefined)?.held;
}

/** How one that's stopped is listed: when and why it was paused, and whether it's shut out here. One can be both. */
export function heldOf(row: { held: number | null; pause: string | null; known: number | null }, who: Allows): Pick<Way, 'paused' | 'barred'> {
  const no = barred(who, row.known), p = parsed<Pause>(row.pause) ?? (row.held && !no ? { why: 'you' as const, at: row.held } : null);
  return { ...(p ? { paused: { at: iso(p.at), why: p.why, ...(p.from ? { from: iso(p.from) } : {}), ...(p.why === 'you' ? {} : { changed: !!p.changed }) } } : {}), ...(no ? { barred: no } : {}) };
}

type Held = Kept & { name: string; held: number | null; pause: string | null };
const allowed = async (db: D1Database) => allowsOf(await db.prepare(ALLOWS).first<string>('v'));
export const holds: Pick<Handlers<'identity', Env>, 'access.hold' | 'assistants.get' | 'assistants.set'> = {
  /** Stopping it is for anyone signed in as them, and holds from its next request. Letting it go on is more than it had, so it's for someone who's just shown it's them, and its hour starts again. */
  async 'access.hold'(c: C<'access.hold'>) {
    const db = c.env.DB, a = c.actor.account, id = c.params.id, now = c.now.getTime(), { on } = c.body, row = await db.prepare('SELECT * FROM apps WHERE account = ? AND id = ?').bind(a, id).first<Held>(); if (!row) throw new Refused('not_found', 'That app isn’t here any more.');
    if (!on && !c.actor.fresh) throw new Refused('confirm');
    // (as `access.set` says: what it signed in with has gone)
    if (isOver(keptOf(row, now, 'app').until, now)) throw new Refused('cannot', 'Its time is up. To let it in again, connect it again from the app.');
    const r = on ? await db.batch([db.prepare("UPDATE apps SET held = COALESCE(held, ?1), pause = json_object('why', 'you', 'at', ?1) WHERE account = ?2 AND id = ?3 AND pause IS NULL RETURNING id").bind(now, a, id), outOfOld(db)])
      : await db.batch([db.prepare(`UPDATE apps SET pause = NULL, held = CASE WHEN ${BARRED} THEN held END WHERE account = ?2 AND id = ?3 AND held IS NOT NULL RETURNING id`).bind(await allowed(db), a, id), db.prepare('DELETE FROM paces WHERE access = (SELECT id FROM apps WHERE account = ? AND id = ?)').bind(a, id)]);
    if (r[0]!.results.length) { await noted(db, a, on ? `Paused ${row.name}` : `Let ${row.name} go on`, c.place, now, 'reach').run(); c.touch(a, 'account'); } return ok;
  },
  async 'assistants.get'(c: C<'assistants.get'>) { return standing(c.env.DB, c.now.getTime()); },
  /** For those connected already, too, from their next request. Each that isn't allowed is marked as well as shut out, for a release from before there was a choice: it knows only the mark. */
  async 'assistants.set'(c: C<'assistants.set'>) {
    const db = c.env.DB, now = c.now.getTime(), { who } = c.body, had = await allowed(db); if (who === had) return standing(db, now);
    const r = await db.batch<{ account: string }>([
      db.prepare("INSERT INTO settings (k, v, at) VALUES ('assistants', ?1, ?2) ON CONFLICT (k) DO UPDATE SET v = ?1, at = ?2").bind(who, now),
      db.prepare(`UPDATE apps SET held = CASE WHEN ${BARRED} THEN COALESCE(held, ?2) WHEN pause IS NULL THEN NULL ELSE held END`).bind(who, now),
      db.prepare('INSERT INTO owner_log (at, say) VALUES (?, ?)').bind(now, LOG[who]), db.prepare('SELECT DISTINCT account FROM apps'), outOfOld(db)]);
    for (const { account } of r[3]!.results) c.touch(account, 'account'); return standing(db, now);
  },
};
const LOG: Record<Allows, string> = { anyone: 'Let people connect any assistant', checked: 'Let people connect only checked assistants', off: 'Turned assistants off' };
/** How many people have one connected, and never who. One whose time is up isn't. */
async function standing(db: D1Database, now: number): Promise<{ who: Allows; connected: number }> {
  const { results } = await db.prepare('SELECT x.account, x.scopes, x.reach FROM apps x JOIN accounts a ON a.id = x.account WHERE a.gone IS NULL').all<Kept & { account: string }>();
  return { who: await allowed(db), connected: new Set(results.filter((r) => !isOver(keptOf(r, now, 'app').until, now)).map((r) => r.account)).size };
}
