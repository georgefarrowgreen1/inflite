// What core holds about someone: all of it handed over, or all of it gone. And the tidying that forgets what can no longer be undone.
import { together, type Handlers } from '@inflite/server';
import { astraGone, astraOut, tidyAstra } from './astra/leave.ts';
import { broke, type Env } from './env.ts';
import { fitnessGone, fitnessOut, letGoOf } from './fitness/leave.ts';
import { depart } from './households.ts';
import { KEPT } from './journal.ts';
import { dataOf, emptied, toItem, visible, type Row } from './store.ts';
import { drop } from './views/files.ts';
type Core = Handlers<'core', Env>;

/** Removes stored files whose items are gone for good. */
export async function unstore(env: Env, files: string[]) { for (let i = 0; i < files.length; i += 1000) await env.FILES.delete(files.slice(i, i + 1000)); }
const LOT = 200;
export async function tidy(env: Env, account: string, now: number): Promise<void> {
  const db = env.DB, old = now - KEPT;
  // (once a day is plenty, however often this is asked)
  if (!await db.prepare("INSERT INTO cache (key, value, until) VALUES (?1, '1', ?2) ON CONFLICT (key) DO UPDATE SET until = excluded.until WHERE until <= ?3 RETURNING key").bind(`tidy:${account}`, now + 864e5, now).first()) return;
  const { results } = await db.prepare("SELECT * FROM items WHERE owner = ?1 AND deleted < ?2 AND (title <> '' OR links <> '[]' OR json_extract(data, '$.file') IS NOT NULL OR json_extract(data, '$.sealed') IS NOT NULL OR json_extract(data, '$.body') IS NOT NULL) LIMIT ?3").bind(account, old, LOT).all<Row>();
  const rides = await letGoOf(env, results.flatMap((r) => r.type === 'activity' ? [r.id] : []));
  await unstore(env, [...results.flatMap((r) => { const f = r.type === 'document' ? dataOf<'document'>(r).file : undefined; return f ? [f] : []; }), ...rides.keys]);
  await together(db, [
    ...results.map((r) => { const e = emptied(r.type); return db.prepare('UPDATE items SET title = ?2, links = ?3, data = ?4, because = NULL WHERE id = ?1 AND deleted IS NOT NULL').bind(r.id, e.title, e.links, e.data); }), ...rides.also,
    db.prepare('UPDATE journal SET before = NULL, after = NULL WHERE rowid IN (SELECT rowid FROM journal WHERE account = ?1 AND at < ?2 AND (before IS NOT NULL OR after IS NOT NULL) LIMIT 1000)').bind(account, old),
    db.prepare("DELETE FROM plans WHERE account = ?1 AND updated < ?2").bind(account, now - 90 * 864e5),
    db.prepare('DELETE FROM cache WHERE until < ?1').bind(now - 864e5), db.prepare('DELETE FROM wholes WHERE at < ?1').bind(now - 864e5),
  ]);
  await tidyAstra(env, account, now).catch((e) => broke('tidy:astra', e));
}
/** What came with 2.1: where things live now, the files as they were, what's kept at the top, and what's wanted from Weather. And with 2.4: Fitness and Astra. */
async function more(all: <T>(sql: string) => Promise<T[]>) {
  const [fitness, astra, homes, versions, pins, photo, wants] = await Promise.all([fitnessOut(all), astraOut(all), all('SELECT part, at, back FROM homes WHERE account = ?1'), all("SELECT v.item, v.id, v.at, s.size, s.mime FROM versions v JOIN items i ON i.id = v.item LEFT JOIN stored s ON s.key = v.key WHERE i.owner = ?1 AND i.space = ?1 AND i.deleted IS NULL ORDER BY v.at"),
    all('SELECT item, at FROM pins WHERE account = ?1'), all('SELECT at, size FROM photos WHERE account = ?1 AND key IS NOT NULL'), all<{ data: string }>('SELECT data FROM weather_choices WHERE account = ?1')]);
  return { homes, versions, pins, photo: photo[0] ?? null, weather: { choices: wants[0] ? JSON.parse(wants[0].data) as unknown : null }, fitness, astra };
}
export const leave: Pick<Core, 'core.export' | 'core.remove'> = {
  async 'core.export'(c) {
    const db = c.env.DB, a = c.actor, me = a.account, all = async <T>(sql: string) => (await db.prepare(sql).bind(me).all<T>()).results;
    // (what's theirs, in the places they're in: never anything they couldn't open)
    const items: unknown[] = [], spaces = JSON.stringify(await visible(db, a)); let after = 0;
    for (;;) { const { results } = await db.prepare('SELECT * FROM items WHERE n > ?2 AND deleted IS NULL AND (space = ?1 OR owner = ?1) AND space IN (SELECT value FROM json_each(?3)) ORDER BY n LIMIT 200').bind(me, after, spaces).all<Row & { n: number }>(); if (!results.length) break; items.push(...results.map((r) => toItem(r, a))); after = results.at(-1)!.n; }
    return {
      items, spaces: await all('SELECT s.id, s.name, s.kind, m.role, m.joined FROM members m JOIN spaces s ON s.id = m.space WHERE m.account = ?1'),
      history: await all('SELECT id, at, space, item, by, who, why, say FROM journal WHERE account = ?1 ORDER BY at'), rules: await all('SELECT id, mode, last FROM rules WHERE account = ?1'),
      plans: (await all<{ steps: string; results: string }>('SELECT id, title, asked, steps, state, results, by, created FROM plans WHERE account = ?1 ORDER BY created')).map((p) => ({ ...p, steps: JSON.parse(p.steps) as unknown, results: JSON.parse(p.results) as unknown })),
      ...await more(all),
    };
  },
  async 'core.remove'(c) {
    const db = c.env.DB, me = c.actor.account;
    // (each space first, while they're still in it: it finds itself someone else to run it, or closes)
    const { results: spaces } = await db.prepare('SELECT space FROM members WHERE account = ?1').bind(me).all<{ space: string }>(); for (const s of spaces) await depart(c, s.space, me);
    const { results: files } = await db.prepare("SELECT json_extract(data, '$.file') AS file FROM items WHERE space = ?1 AND type = 'document' AND json_extract(data, '$.file') IS NOT NULL").bind(me).all<{ file: string }>(), { results: uploads } = await db.prepare('SELECT id, key, upload FROM uploads WHERE account = ?1').bind(me).all<{ id: string; key: string; upload: string }>();
    const photo = await db.prepare('SELECT key FROM photos WHERE account = ?1 AND key IS NOT NULL').bind(me).first<string>('key'); const [rides, roads] = await Promise.all([fitnessGone(c.env, me), astraGone(c.env, me)]);
    await unstore(c.env, [...files.map((f) => f.file), ...photo ? [photo] : [], ...rides.keys, ...roads.keys]); for (const u of uploads) await drop(c.env, u);
    await together(db, [
      ...rides.also, ...roads.also, db.prepare('DELETE FROM found WHERE rowid IN (SELECT n FROM items WHERE space = ?1)').bind(me), db.prepare('DELETE FROM items WHERE space = ?1').bind(me),
      // (what others in a space see of what they did stays, without their name)
      db.prepare('DELETE FROM journal WHERE space = ?1').bind(me), db.prepare("UPDATE journal SET who = 'Someone who has left', account = '', before = NULL, after = NULL, say = 'Changed something' WHERE account = ?1").bind(me),
      ...(['before', 'after'] as const).map((k) => db.prepare(`UPDATE journal SET ${k} = json_remove(${k}, '$.because') WHERE instr(${k}, ?1)`).bind(me)),
      db.prepare("UPDATE items SET because = NULL WHERE json_extract(because, '$.who') = ?1").bind(me),
      db.prepare(`UPDATE items SET data = replace(replace(replace(data, '"' || ?1 || '",', ''), ',"' || ?1 || '"', ''), '"' || ?1 || '"', '') WHERE type = 'event' AND json_extract(data, '$.poll') IS NOT NULL AND instr(data, ?1)`).bind(me),
      ...['plans', 'rules', 'outbox', 'wholes', 'uploads', 'once', 'homes', 'came', 'pins', 'photos', 'crossings', 'carried', 'stored', 'weather_choices', 'weather_told'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?1`).bind(me)),
      db.prepare('DELETE FROM moved WHERE space = ?1').bind(me), db.prepare('DELETE FROM spaces_seq WHERE space = ?1').bind(me), db.prepare("DELETE FROM cache WHERE instr(key, ?1)").bind(me),
    ]);
    return { ok: true };
  },
};
