// The first generation as a whole: whether it's joined to this InFlite at all, and bringing across the people in it.
import { Refused } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import { HOUR, MIN, type C, type Env } from './env.ts';
import { aliveOf, bringOne, connected, endThere, payOwed, type Alive } from './gen1.ts';
import { olderLeft } from './older-left.ts';
import { accountOf, haveCome, IDLE, LONGEST, must, sure, type Account } from './store.ts';

/** How long the answer is believed: opening or stopping it is felt everywhere within this. */
const KEPT = 10e3;
const known = new WeakMap<D1Database, { at: number; shut: boolean }>();
/** What everything here is given. Once the owner has stopped the first generation (`settings.first`), it's as if it had never been bound: every use of it already copes with that. */
export async function joined(env: Env, now = Date.now()): Promise<Env> {
  if (!env.GEN1) return env; let k = known.get(env.DB);
  // (it can't be read: what it last said, or that it's joined, as it is until somebody says otherwise. That isn't kept, so it's asked again next time)
  if (!k || now - k.at >= KEPT) { const v = await env.DB.prepare("SELECT v FROM settings WHERE k = 'first'").first<string>('v').catch(() => undefined); if (v !== undefined) known.set(env.DB, k = { at: now, shut: v === 'shut' }); }
  return k?.shut ? { ...env, GEN1: undefined } : env;
}
/** It's just been changed, so it's read again. */
export const rejoined = (env: Env) => { known.delete(env.DB); };

/* ---- bringing people ---- */
/** How many at a time, how long a copy of someone's old key is taken for the one they have there, and how long whoever couldn't be brought waits behind everyone else. */
const TEN = 10, STALE = 12 * HOUR, AGAIN = 10 * MIN;
/** What stopped someone, in a word. Not done, since they may still be brought: they're deleting their account there (going), it didn't
 *  answer for them (busy), it went wrong here (refused), or it says there's nobody by that id (gone), which the night has to hear too before
 *  they're nobody to wait for. Done: they were only made from here (made), or have left here (left). */
export type Why = 'going' | 'busy' | 'refused' | 'made' | 'gone' | 'left';
const DONE: Why[] = ['made', 'left'];
/** Whoever came from there and is still there. */
const CAME = 'a.gen1 IS NOT NULL AND a.gen1_made = 0 AND a.gen1_gone IS NULL AND a.gone IS NULL', HERE = 'EXISTS (SELECT 1 FROM accounts a WHERE a.gen1 = f.gen1)';
/** Everyone still to be brought, then whoever's here with no copy of their old key, or one from before ?1. Last, whoever couldn't be. (Anyone tried since ?2 has had their turn, or it would never end) */
const DUE = `SELECT f.gen1, CASE WHEN f.why IS NULL THEN 0 ELSE 2 END AS turn, f.at FROM found f WHERE f.done IS NULL AND (f.why IS NULL OR f.at < ?2)
  UNION ALL SELECT a.gen1, 1, COALESCE(o.at, 0) FROM accounts a LEFT JOIN older o ON o.account = a.id WHERE ${CAME} AND COALESCE(o.at, 0) < ?1 AND NOT EXISTS (SELECT 1 FROM found f WHERE f.gen1 = a.gen1 AND (f.done IS NULL OR f.at >= ?2))`;
const settle = (db: D1Database, gen1: string, why: Why | null, now: number) => db.prepare('INSERT INTO found (gen1, at, done, why) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (gen1) DO UPDATE SET at = ?2, done = ?3, why = ?4').bind(gen1, now, why && !DONE.includes(why) ? null : now, why);
/** Someone who came from there is being removed here, and isn't to be brought back. But one who'd never come hasn't left: it's bringing
 *  them that's been undone, so they're still to be brought, and nothing says otherwise until they are. What they were is kept, for if they carry on from there themselves (carry). */
export const leftHere = (db: D1Database, a: Pick<Account, 'gen1' | 'gen1_gone' | 'waiting' | 'role' | 'leaves_by'>, now: number) => a.waiting && !a.gen1_gone ? db.prepare('INSERT INTO found (gen1, at) VALUES (?1, ?2) ON CONFLICT (gen1) DO UPDATE SET at = ?2, done = NULL, why = NULL').bind(a.gen1, now) : db.prepare("INSERT INTO found (gen1, at, done, why, was) VALUES (?1, ?2, ?2, 'left', ?3) ON CONFLICT (gen1) DO UPDATE SET at = ?2, done = ?2, why = 'left', was = ?3").bind(a.gen1, now, a.leaves_by === 'owner' ? 'removed' : a.role === 'guest' ? 'guest' : null);
const NOBODY = 'The older InFlite isn’t answering, so nothing’s changed. Try again later.';
/** Who's still there of these. It has to answer for all of them, or nobody's touched. */
async function there(env: Env, ids: string[]): Promise<Alive> {
  const all: Alive = { alive: [], deleting: [], gone: [] };
  for (let i = 0; i < ids.length; i += 200) { const a = await aliveOf(env, ids.slice(i, i + 200)).catch((e: unknown) => { throw e instanceof Refused ? new Refused('source_down', NOBODY) : e; }); all.alive.push(...a.alive); all.deleting.push(...a.deleting); all.gone.push(...a.gone); }
  return all;
}
/** What the first generation takes for an account's id. Asked about one that isn't, it refuses the whole question, and so everyone else in it. */
const ID = /^[^]{1,64}$/;
/** One of them. Answers whether they're new here, or what stopped it. */
async function bring(env: Env, gen1: string, who: Alive, now: number): Promise<'first' | Why | null> {
  if (!ID.test(gen1)) return 'refused'; if (who.gone.includes(gen1)) return 'gone'; if (who.deleting.includes(gen1)) return 'going'; if (!who.alive.includes(gen1)) return 'busy';
  try { const r = await bringOne(env, gen1, now); return r === 'here' ? null : r; }
  catch (e) { if (e instanceof Refused) return e.code === 'source_down' ? 'busy' : 'refused'; console.error(JSON.stringify({ where: 'identity:bring', name: (e as Error)?.name })); return 'refused'; }
}
/** Someone who was deleting their account there, and has, or who was missed at least an hour ago and still is: nobody's waiting for them any more. Asked each night. */
export async function goneSince(env: Env, now = Date.now()): Promise<void> {
  const { results } = await env.DB.prepare("SELECT gen1 FROM found WHERE done IS NULL AND (why = 'going' OR why = 'gone' AND at < ?) LIMIT 200").bind(now - HOUR).all<{ gen1: string }>(); if (!results.length) return;
  const { gone } = await there(env, results.map((r) => r.gen1)); await env.DB.prepare("UPDATE found SET at = ?2, done = ?2, why = 'gone' WHERE gen1 IN (SELECT value FROM json_each(?1)) AND done IS NULL").bind(JSON.stringify(gone), now).run();
}

const people = (n: number) => n === 1 ? '1 person' : `${n} people`;
const logged = (db: D1Database, say: string, now: number) => db.prepare('INSERT INTO owner_log (at, say) VALUES (?, ?)').bind(now, say);
/** Signed in with nothing but the first generation, ?1 being what a passkey has to be for to work here. They'd be shut out at the next sign-out. (Not someone being removed here) */
const LEANS = 'SELECT 1 FROM sessions s WHERE s.lone = 1 AND s.seen > ?2 AND s.created > ?3 AND NOT EXISTS (SELECT 1 FROM passkeys p WHERE p.account = s.account AND p.rp = ?1) AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id = s.account AND a.gone IS NOT NULL)';

export const first: Pick<Handlers<'identity', Env>, 'first.bring' | 'identity.join'> = {
  async 'first.bring'(c: C<'first.bring'>) {
    if (!c.actor.fresh) throw new Refused('confirm'); if (!connected(c.env)) throw new Refused('cannot', 'InFlite isn’t using the older InFlite, so there’s nobody to bring.');
    const db = c.env.DB, now = c.now.getTime(), stale = now - STALE, some = async (sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<{ gen1: string }>()).results.map((r) => r.gen1);
    await haveCome(db).run(); let ids = await some(`${DUE} ORDER BY 2, 3, 1 LIMIT ${TEN}`, stale, now - AGAIN);
    // (only those it's just failed for are left, and they're being asked for again)
    if (!ids.length) ids = await some(`SELECT gen1 FROM found WHERE done IS NULL ORDER BY at, gen1 LIMIT ${TEN}`);
    let brought = 0;
    if (ids.length) {
      const who = await there(c.env, ids.filter((id) => ID.test(id))), did = await Promise.all(ids.map((id) => bring(c.env, id, who, now))); brought = did.filter((r) => r === 'first').length;
      await db.batch([...ids.map((id, i) => settle(db, id, did[i] === 'first' ? null : did[i] as Why | null, now)), ...(brought ? [logged(db, `Brought ${people(brought)} across from the older InFlite`, now)] : [])]);
    }
    const n = (await db.prepare(`SELECT (SELECT COUNT(*) FROM (${DUE})) AS due, (SELECT COUNT(*) FROM found f WHERE f.done IS NULL AND f.why IS NOT NULL AND NOT ${HERE}) AS stuck`).bind(stale, now - AGAIN).first<{ due: number; stuck: number }>())!;
    c.touch(c.actor.account, 'account'); return { brought, left: n.due, stuck: n.stuck };
  },
  /** Asked by the front door, for the owner, once everyone else has said that nothing's left. */
  async 'identity.join'(c: C<'identity.join'>) {
    const db = c.env.DB, now = c.now.getTime(), shut = await db.prepare("SELECT v FROM settings WHERE k = 'first'").first<string>('v') === 'shut'; if ((await accountOf(db, c.actor.account)).role !== 'owner') throw new Refused('not_allowed');
    if (shut !== (c.body.to === 'shut')) { if (shut) await open(c, now); else await stop(c, now); rejoined(c.env); c.touch(c.actor.account, 'account'); }
    return { ok: true as const };
  },
};
const set = (db: D1Database, v: 'on' | 'shut', now: number) => db.prepare("INSERT INTO settings (k, v, at) VALUES ('first', ?1, ?2) ON CONFLICT (k) DO UPDATE SET v = ?1, at = ?2").bind(v, now);
/** Everyone's given a sign-in there on their next visit. Whoever shut that way in to their own account finds it as they left it. */
const open = (c: C<'identity.join'>, now: number) => sure(c.env.DB, [must(c.env.DB, "SELECT 1 FROM settings WHERE k = 'first' AND v = 'shut'"), c.env.DB.prepare('UPDATE accounts SET gen1_kept = NULL, gen1_checked = 0 WHERE gen1 IS NOT NULL'), logged(c.env.DB, 'Started using the older InFlite again', now), set(c.env.DB, 'on', now)]);
/** Stopped part-way, it's still joined, nobody's been signed out, and it can be pressed again: that's what the order is for. */
async function stop(c: C<'identity.join'>, now: number) {
  const { env } = c, db = env.DB, down = () => new Refused('source_down', NOBODY); if (!connected(env)) throw new Refused('cannot', 'The older InFlite isn’t joined to this one.');
  // 1. It hears everything it hasn't been told.
  for (;;) { const n = await db.prepare('SELECT COUNT(*) AS n FROM owed').first<number>('n'); if (!n) break; if (await payOwed(env)) throw down(); }
  // 2. Everyone's old key is kept as it is now, since they may have changed their password there since it was copied.
  const { results: old } = await db.prepare(`SELECT a.gen1 FROM accounts a LEFT JOIN older o ON o.account = a.id WHERE ${CAME} AND COALESCE(o.at, 0) < ?1`).bind(now - STALE).all<{ gen1: string }>(), who = await there(env, old.map((a) => a.gen1));
  await inTens(who.alive, async (id) => { if (['busy', 'refused'].includes(await bring(env, id, who, now) ?? '')) throw down(); });
  // 3. Nothing's left, asked afresh.
  const { rest } = await olderLeft['identity.older'](c as unknown as C<'identity.older'>); if (rest[0]) throw new Refused('cannot', rest[0].say, { field: rest[0].what });
  // 4. InFlite 2's own sign-ins there end. What's kept of them goes first: kept, an ended one would read as each person's own doing, and sign them
  //    out. `gen1_checked` is ahead of time, so that nobody's given another meanwhile, or by a part of InFlite that hasn't heard yet.
  const hold = (until: number, kept: 'gen1_kept' | 'NULL') => db.prepare(`UPDATE accounts SET gen1_kept = ${kept}, gen1_checked = ?1 WHERE gen1 IS NOT NULL`).bind(until), again = () => hold(Date.now() - 9 * MIN, 'gen1_kept').run();
  const { results: all } = await db.prepare('SELECT gen1 FROM accounts WHERE gen1 IS NOT NULL AND gen1_wanted = 0 AND gen1_gone IS NULL').all<{ gen1: string }>(); await hold(Date.now() + 2 * MIN, 'NULL').run();
  try { await inTens(all.map((a) => a.gen1), (id) => endThere(env, id)); } catch (e) { await again(); throw e instanceof Refused ? down() : e; }
  // 5. The switch, last, and only if nobody's come to lean on it meanwhile, or come with an old key that isn't kept yet. (Whoever was still to be given an account there never will be. Pressed twice at once, the second finds it done, and says so)
  const stopped = "SELECT 1 FROM settings WHERE k = 'first' AND v = 'shut'"; if (!await sure(db, [must(db, `SELECT 1 WHERE NOT EXISTS (${stopped})`), must(db, `SELECT 1 WHERE NOT EXISTS (${LEANS}) AND NOT EXISTS (SELECT 1 FROM owed) AND NOT EXISTS (SELECT 1 FROM accounts a WHERE ${CAME} AND NOT EXISTS (SELECT 1 FROM older o WHERE o.account = a.id))`, env.RP_ID, now - IDLE, now - LONGEST),
    db.prepare('UPDATE sessions SET lone = 0 WHERE lone = 1 AND EXISTS (SELECT 1 FROM passkeys p WHERE p.account = sessions.account AND p.rp = ?)').bind(env.RP_ID), db.prepare('UPDATE accounts SET gen1 = NULL, gen1_made = 0, gen1_wanted = 0 WHERE gen1_wanted = 1'),
    logged(db, 'Stopped using the older InFlite', now), set(db, 'shut', now)])) { if (await db.prepare(stopped).first()) return; await again(); throw new Refused('changed_elsewhere', 'Someone used the older InFlite while it was being stopped, so it’s still in use. Look again.'); }
}
/** (each ten is over before anything's said of it: nothing's still on its way there once this has failed) */
async function inTens<T>(all: T[], f: (x: T) => Promise<unknown>) { for (let i = 0; i < all.length; i += TEN) for (const r of await Promise.allSettled(all.slice(i, i + TEN).map(f))) if (r.status === 'rejected') throw r.reason; }
