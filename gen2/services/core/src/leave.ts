// What core holds about someone: all of it handed over, or all of it gone. And the tidying that forgets what can no longer be undone.
import { together, type Handlers } from '@inflite/server';
import { astraGone, astraOut, tidyAstra } from './astra/leave.ts';
import { driveGone } from './drive.ts';
import { broke, type Env } from './env.ts';
import { fitnessGone, fitnessOut } from './fitness/leave.ts';
import { depart } from './households.ts';
import { unread } from './inside.ts';
import { ASKS } from './asks.ts';
import { jobsOut } from './jobs.ts';
import { KEPT } from './journal.ts';
import { likesOut, swept } from './likes.ts';
import { ALERTED, sifted } from './own-alerts.ts';
import { toItem, visible, type Row } from './store.ts';
import { WENT, blanks, emptying, forsaken, known, letGo, strays } from './stored.ts';
import { unseen } from './views/versions.ts';
type Core = Handlers<'core', Env>;

const LOT = 200, DAY = 864e5;
/** SQL for what they removed that can still be put back. ?4: since when, ?5: what an emptied one of each type holds. */
const IN_BIN = "deleted > ?4 AND gone IS NULL AND type <> 'message' AND (title <> '' OR links <> '[]' OR data <> json_extract(?5, '$.' || type))";
/** How many answers about prices are kept, at most: everyone's together, as nobody's name is in them. */
const PRICES = 20_000;
export async function tidy(env: Env, account: string, now: number): Promise<void> {
  const db = env.DB, old = now - KEPT;
  // (once a day is plenty, however often this is asked)
  if (!await db.prepare("INSERT INTO cache (key, value, until) VALUES (?1, '1', ?2) ON CONFLICT (key) DO UPDATE SET until = excluded.until WHERE until <= ?3 RETURNING key").bind(`tidy:${account}`, now + 864e5, now).first()) return;
  await known(env, { account });
  const { results } = await db.prepare(`SELECT * FROM items WHERE owner = ?1 AND deleted < ?2 AND (title <> '' OR links <> '[]' OR data <> json_extract(?4, '$.' || type)
    OR EXISTS (SELECT 1 FROM versions v WHERE v.item = items.id) OR EXISTS (SELECT 1 FROM inside x WHERE x.item = items.id)) LIMIT ?3`).bind(account, old, LOT, blanks()).all<Row>(), gone = await emptying(db, results, now);
  await together(db, [
    ...gone.all,
    db.prepare('UPDATE journal SET before = NULL, after = NULL WHERE rowid IN (SELECT rowid FROM journal WHERE account = ?1 AND at < ?2 AND (before IS NOT NULL OR after IS NOT NULL) LIMIT 1000)').bind(account, old),
    // (and what was emptied before the history was cleared with it)
    db.prepare(`UPDATE journal SET before = NULL, after = NULL, why = NULL, say = ${WENT} WHERE rowid IN (SELECT j.rowid FROM items i JOIN journal j ON j.item = i.id WHERE i.owner = ?1 AND i.deleted < ?2 AND i.title = '' AND i.links = '[]' AND i.data = json_extract(?3, '$.' || i.type) AND j.say NOT IN (${WENT}, 'Changed something from a service you’ve disconnected', 'Changed something') LIMIT 1000)`).bind(account, old, blanks()),
    // (what was typed for a plan that's done or turned down, or that nobody answered in the week it had)
    db.prepare("UPDATE plans SET asked = NULL WHERE account = ?1 AND asked IS NOT NULL AND (state <> 'proposed' OR created < ?2)").bind(account, now - 7 * DAY),
    db.prepare('DELETE FROM asks WHERE account = ?1 AND at < ?2').bind(account, now - ASKS),
    db.prepare("DELETE FROM plans WHERE account = ?1 AND updated < ?2").bind(account, now - 90 * 864e5),
    // (and what an assistant suggested remembering, which nobody answered)
    swept(db, account, now),
    db.prepare('DELETE FROM cache WHERE until < ?1').bind(now - 864e5), db.prepare('DELETE FROM wholes WHERE at < ?1').bind(now - 864e5),
    // (what was only looked at goes after a week, and what someone holds once nobody has wanted it for two months. Past the most that's kept, the oldest go sooner, but never one somebody holds)
    db.prepare('DELETE FROM prices WHERE key IN (SELECT key FROM prices WHERE at < ?1 AND (held IS NULL OR held < ?2) ORDER BY at LIMIT 500)').bind(now - 7 * DAY, now - 60 * DAY),
    db.prepare('DELETE FROM prices WHERE key IN (SELECT key FROM prices WHERE held IS NULL OR held < ?1 ORDER BY at LIMIT min(500, max(0, (SELECT count(*) FROM prices) - ?2)))').bind(now - 60 * DAY, PRICES),
  ]);
  // (the bytes only once nothing says they're there: left behind for a day is better than a file with nothing in it)
  await letGo(env, gone.keys, now); await strays(env, account, now); await unread(env, account);
  await tidyAstra(env, account, now).catch((e) => broke('tidy:astra', e));
}
/** What came with 2.1: where things live now, the files as they were, what's kept at the top, and what's wanted from Weather. And with 2.4: Fitness and Astra. */
async function more(all: <T>(sql: string) => Promise<T[]>) {
  const [fitness, astra, homes, versions, pins, photo, wants] = await Promise.all([fitnessOut(all), astraOut(all), all('SELECT part, at, back FROM homes WHERE account = ?1'), all("SELECT v.item, i.title AS name, v.id, coalesce(s.made, v.at) AS made, v.at AS replaced, s.size, s.mime FROM versions v JOIN items i ON i.id = v.item LEFT JOIN stored s ON s.key = v.key WHERE i.deleted IS NULL AND (i.space = ?1 OR (i.owner = ?1 AND i.space IN (SELECT space FROM members WHERE account = ?1))) ORDER BY v.at"),
    all('SELECT item, at FROM pins WHERE account = ?1'), all('SELECT at, size FROM photos WHERE account = ?1 AND key IS NOT NULL'), all<{ data: string }>('SELECT data FROM weather_choices WHERE account = ?1')]);
  return { homes, versions, pins, photo: photo[0] ?? null, weather: { choices: wants[0] ? JSON.parse(wants[0].data) as unknown : null }, fitness, astra };
}
/** What came with 2.3: what they've chosen for looking ahead, and what they wrote here that going back to the first generation set aside, by the item it was on. */
async function savings(all: <T>(sql: string) => Promise<T[]>) {
  const [plan, aside] = await Promise.all([all('SELECT goal, adding, reinvest, growth, evening, amounts, updated FROM money_plans WHERE account = ?1'), all<{ aside: string }>("SELECT json_extract(was, '$.aside') AS aside FROM homes WHERE account = ?1 AND json_extract(was, '$.aside') IS NOT NULL")]);
  return { plan: plan[0] ?? null, aside: Object.assign({}, ...aside.map((x) => JSON.parse(x.aside) as object)) as object };
}
/** SQL: an event's `data` without what ?1 said to its times. */
const unvoted = (data: string) => `replace(replace(replace(${data}, '"' || ?1 || '",', ''), ',"' || ?1 || '"', ''), '"' || ?1 || '"', '')`;
export const leave: Pick<Core, 'core.export' | 'core.remove'> = {
  async 'core.export'(c) {
    const db = c.env.DB, a = c.actor, me = a.account, all = async <T>(sql: string) => (await db.prepare(sql).bind(me).all<T>()).results;
    // (what's theirs, in the places they're in: never anything they couldn't open)
    const spaces = JSON.stringify(await visible(db, a)), each = async (which: string, ...more: unknown[]) => {
      const out: unknown[] = []; let after = 0;
      for (;;) { const { results } = await db.prepare(`SELECT * FROM items WHERE n > ?2 AND ${which} AND (space = ?1 OR owner = ?1) AND space IN (SELECT value FROM json_each(?3)) ORDER BY n LIMIT 200`).bind(me, after, spaces, ...more).all<Row & { n: number }>(); if (!results.length) return out; out.push(...results.map((r) => toItem(r, a))); after = results.at(-1)!.n; }
    };
    // (and what's in the Bin, by itself: it can still be put back)
    const items = await each('deleted IS NULL'), bin = await each(IN_BIN, +c.now - KEPT, blanks());
    return {
      items, bin, spaces: await all('SELECT s.id, s.name, s.kind, m.role, m.joined FROM members m JOIN spaces s ON s.id = m.space WHERE m.account = ?1'),
      history: await all('SELECT id, at, space, item, by, who, app, why, say FROM journal WHERE account = ?1 ORDER BY at'), rules: await all('SELECT id, mode, last FROM rules WHERE account = ?1'),
      asks: (await all<{ wrote: string }>('SELECT item, wrote, at FROM asks WHERE account = ?1 ORDER BY at')).map((a) => ({ ...a, wrote: JSON.parse(a.wrote) as unknown })),
      plans: (await all<{ steps: string; results: string; wishes: string | null }>('SELECT id, title, asked, steps, state, results, wishes, by, app_name AS app, created FROM plans WHERE account = ?1 ORDER BY created')).map((p) => ({ ...p, steps: JSON.parse(p.steps) as unknown, results: JSON.parse(p.results) as unknown, wishes: p.wishes === null ? undefined : JSON.parse(p.wishes) as unknown })),
      // (whom they've blocked, and never who's blocked them)
      friends: await all('SELECT other, friends, blocked, at FROM ties WHERE account = ?1 ORDER BY other'),
      ...await more(all), money: await savings(all), jobs: await jobsOut(all), likes: await likesOut(all),
    };
  },
  async 'core.remove'(c) {
    const db = c.env.DB, me = c.actor.account; await unseen(db, me).run();
    // (each space first, while they're still in it: it finds itself someone else to run it, or closes)
    const { results: spaces } = await db.prepare('SELECT space FROM members WHERE account = ?1').bind(me).all<{ space: string }>(); for (const s of spaces) await depart(c, s.space, me, true);
    const { results: uploads } = await db.prepare('SELECT key, upload FROM uploads WHERE account = ?1').bind(me).all<{ key: string; upload: string }>();
    for (const u of uploads) if (u.upload) await c.env.FILES.resumeMultipartUpload(u.key, u.upload).abort().catch(() => { /* its parts were joined, or have gone already */ });
    // (someone may have a copy of a file of theirs, or run a space it's in now, so what's under each key goes only if it's nobody's)
    const [rides, roads] = await Promise.all([fitnessGone(c.env, me), astraGone(c, me)]), files = await forsaken(c.env, me, +c.now, [...uploads.map((u) => u.key), ...rides.keys, ...roads.keys]);
    // (their photo's key as it is when its row goes, and marked first: one sent from another device a moment ago would be left with nothing naming it)
    const [, photo] = await together(db, [
      db.prepare("INSERT INTO stored (key, account, size, mime, made, gone) SELECT key, '', 0, '', ?2, ?2 FROM photos WHERE account = ?1 AND key IS NOT NULL ON CONFLICT (key) DO UPDATE SET gone = excluded.gone").bind(me, +c.now), db.prepare('DELETE FROM photos WHERE account = ?1 RETURNING key').bind(me),
      ...rides.also, ...roads.also, db.prepare('DELETE FROM found WHERE rowid IN (SELECT n FROM items WHERE space = ?1)').bind(me), db.prepare('DELETE FROM items WHERE space = ?1').bind(me),
      db.prepare('DELETE FROM ties WHERE account = ?1 OR other = ?1').bind(me),
      // (what others in a space see of what they did stays, without their name)
      db.prepare('DELETE FROM journal WHERE space = ?1').bind(me), db.prepare("UPDATE journal SET who = 'Someone who has left', account = '', app = NULL, before = NULL, after = NULL, why = NULL, say = 'Changed something' WHERE account = ?1").bind(me),
      ...(['before', 'after'] as const).map((k) => db.prepare(`UPDATE journal SET ${k} = json_remove(${k}, '$.because') WHERE instr(${k}, ?1)`).bind(me)),
      db.prepare("UPDATE items SET because = NULL WHERE json_extract(because, '$.who') = ?1").bind(me),
      db.prepare(`UPDATE items SET data = ${unvoted('data')} WHERE type = 'event' AND json_extract(data, '$.poll') IS NOT NULL AND instr(data, ?1)`).bind(me),
      ...(['before', 'after'] as const).map((k) => db.prepare(`UPDATE journal SET ${k} = json_set(${k}, '$.data', ${unvoted(`json_extract(${k}, '$.data')`)}) WHERE instr(${k}, ?1) AND json_extract(${k}, '$.type') = 'event' AND json_extract(json_extract(${k}, '$.data'), '$.poll') IS NOT NULL`).bind(me)),
      // (and an alert of theirs that's still in anything, or in what a change can be put back from)
      db.prepare(`UPDATE items SET data = ${sifted('data', 'a.id <> ?1')} WHERE ${ALERTED} AND instr(data, ?1)`).bind(me),
      ...(['before', 'after'] as const).map((k) => db.prepare(`UPDATE journal SET ${k} = json_set(${k}, '$.data', ${sifted(`json_extract(${k}, '$.data')`, 'a.id <> ?1')} || '') WHERE instr(${k}, ?1) AND json_extract(${k}, '$.type') = 'money' AND json_extract(json_extract(${k}, '$.data'), '$.alerts') IS NOT NULL`).bind(me)),
      ...['plans', 'jobs', 'runs', 'rules', 'outbox', 'wholes', 'uploads', 'once', 'homes', 'came', 'pins', 'crossings', 'carried', 'weather_choices', 'weather_told', 'money_plans', 'likes', 'like_times', 'asks'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?1`).bind(me)),
      db.prepare('DELETE FROM moved WHERE space = ?1').bind(me), db.prepare('DELETE FROM spaces_seq WHERE space = ?1').bind(me), db.prepare("DELETE FROM cache WHERE instr(key, ?1)").bind(me), ...driveGone(db, me), ...files.rows,
    ]);
    await files.bytes((photo!.results as { key: string | null }[]).flatMap((p) => p.key ?? []));
    return { ok: true };
  },
};
