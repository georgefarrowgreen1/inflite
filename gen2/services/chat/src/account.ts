// Everything of someone's, to give them or to delete.
import { Refused } from '@inflite/contract';
import { iso } from '@inflite/server';
import { broke, keyOf, type C, type Env, type Views } from './env.ts';
import { drop, spread } from './feed.ts';
import { THOSE, lots, wiped, type Lot } from './gone.ts';
import { leaving } from './members.ts';
import { depart, oldId } from './move/arrive.ts';
import { asksFor, chatsFor, heard, homeOf, isOld, keptFor, laterFor, marksOn, must, peopleAround, peopleFor, personOf, saidFor, showMe, sure } from './store.ts';

/** Messages read at a time, and how many times one part reads: a request can only ask the database so many things. */
const PAGE = 100, READS = 250;

/** As JSON, written as it's read, so that however much there is only a little is ever held at once. What was said is as it's locked:
 *  only their own device can put the words in. A part ends by saying where the next begins: at which moment, of which chat. */
async function exported(c: C<'chat.export'>): Promise<Response> {
  const { env, actor: { account: me } } = c, db = env.DB, from = /^(\d{1,16})-(cht_[\w-]{1,80})$/.exec(c.query.cursor ?? ''); if (c.query.cursor && !from) throw new Refused('bad_request');
  const chats = (await db.prepare('SELECT chat FROM members WHERE account = ?1 ORDER BY chat').bind(me).all<{ chat: string }>()).results.map((r) => r.chat);
  const all = <T>(sql: string) => db.prepare(sql).bind(me).all<T>().then((r) => r.results), time = <T extends { at: number }>(r: T[]) => r.map((x) => ({ ...x, at: iso(x.at) }));
  const first = from ? null : { me: await personOf(db, me).then((p) => p && showMe(p)), people: await peopleFor(db, me, await peopleAround(db, me)), chats: await chatsFor(db, me), asks: await asksFor(db, me),
    blocked: await all('SELECT b.who AS account, p.name FROM blocks b LEFT JOIN people p ON p.account = b.who WHERE b."by" = ?1 ORDER BY b.who'), later: await laterFor(db, me), kept: await keptFor(db, me),
    reports: time(await all<{ at: number }>('SELECT who AS about, why, note, "at" FROM reports WHERE "by" = ?1 ORDER BY "at"')), files: time(await all<{ at: number }>('SELECT id, chat, msg, size, "at" FROM files WHERE "by" = ?1 AND "at" > 0 ORDER BY "at"')) };
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>(), w = writable.getWriter(), enc = new TextEncoder(), put = (s: string) => w.write(enc.encode(s));
  c.later((async () => {
    try {
      await put(first ? `${JSON.stringify(first).slice(0, -1)},"messages":[` : '{"messages":['); let n = 0, reads = 0, next: string | null = null;
      out: for (const chat of chats) {
        if (from && chat < from[2]!) continue;
        for (let at = from && chat === from[2] ? Number(from[1]) : -1; ;) {
          if (reads++ >= READS) { next = `${Math.max(0, at)}-${chat}`; break out; }
          const said = await saidFor(db, me, 's.chat = ?2 AND s."at" > ?3', [chat, at], 's."at"', PAGE); if (!said.length) break;
          const marks = await marksOn(db, me, said.map((s) => s.id)); for (const s of said) await put(`${n++ ? ',' : ''}${JSON.stringify({ ...s, marks: marks.filter((m) => m.msg === s.id && m.body).map(({ msg: _, chat: __, ...m }) => m) })}`);
          at = +new Date(said.at(-1)!.at); if (said.length < PAGE) break;
        }
      }
      await put(`],"next":${JSON.stringify(next)}}`); await w.close();
    } catch (e) { broke('export', e); await w.abort(e).catch(() => {}); }
  })());
  return new Response(readable, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

const some = async <T>(db: D1Database, me: string, sql: string, f: (r: T[]) => Promise<unknown>) => { for (;;) { const { results } = await db.prepare(sql).bind(me).all<T>(); if (!results.length) return; await f(results); } };
/** (The bytes first: once their rows have gone nothing says they were there) */
const bytes = async ({ DB: db, FILES }: Env, f: { id: string; chat: string }[]) => { const those = JSON.stringify(f.map((x) => x.id)); await FILES.delete(f.map((x) => keyOf.file(x.chat, x.id))); await db.batch([db.prepare(`DELETE FROM opened WHERE file IN ${THOSE}`).bind(those), db.prepare(`DELETE FROM files WHERE id IN ${THOSE}`).bind(those)]); };
/** A chat goes whole when nobody else who's ever been in it has an account here: they've deleted theirs too, or never came, and then theirs is still where it was. */
const alone = (env: Env, me: string) => some<{ chat: string }>(env.DB, me, `SELECT chat FROM members GROUP BY chat HAVING max(account = ?1) AND NOT max(account <> ?1 AND substr(account, 1, 4) <> 'old_') LIMIT 20`, async (all) => { const db = env.DB; for (const { chat } of all) {
  for (;;) { const { results } = await db.prepare('SELECT id, chat FROM files WHERE chat = ?1 LIMIT 500').bind(chat).all<{ id: string; chat: string }>(); if (!results.length) break; await bytes(env, results); }
  const picture = await db.prepare('SELECT picture FROM chats WHERE id = ?1').bind(chat).first<string>('picture'), them = await db.prepare('SELECT json_group_array(account) AS a FROM members WHERE chat = ?1').bind(chat).first<string>('a'); if (picture) await env.FILES.delete(keyOf.picture(chat, picture));
  await db.batch([db.prepare('DELETE FROM wraps WHERE msg IN (SELECT id FROM said WHERE chat = ?1)').bind(chat), ...['marks', 'later', 'feed', 'said', 'members'].map((t) => db.prepare(`DELETE FROM ${t} WHERE chat = ?1`).bind(chat)), db.prepare('DELETE FROM chats WHERE id = ?1').bind(chat),
    // (someone who was here only for this goes with it. The others' room is counted afresh by the clock)
    db.prepare(`DELETE FROM people WHERE account IN ${THOSE} AND substr(account, 1, 4) = 'old_' AND NOT EXISTS (SELECT 1 FROM members m WHERE m.account = people.account) AND NOT EXISTS (SELECT 1 FROM asks a WHERE people.account IN (a."by", a."to")) AND NOT EXISTS (SELECT 1 FROM blocks b WHERE people.account IN (b."by", b.who))`).bind(them),
    db.prepare(`DELETE FROM room WHERE account IN ${THOSE} AND substr(account, 1, 4) = 'old_' AND account NOT IN (SELECT account FROM people)`).bind(them), db.prepare(`UPDATE room SET looked = NULL WHERE account IN ${THOSE}`).bind(them)]);
} });

/** For someone who never came here themselves, and is only here because their chats were brought: they're a friend who's only in the older InFlite again. What was only
 *  ever theirs goes. What they said, the marks they put and their files are as much those of whoever they said it to, whose older Chat may have let go of them by now, so they stay. */
async function never(c: C<'chat.remove'>, gen1: string): Promise<void> {
  const { env, actor: { account: me } } = c, db = env.DB; await alone(env, me);
  // (in a group, what nobody else here has. It leaves no word that it's gone: if they come after all, it's brought with the rest)
  await some<{ id: string }>(db, me, 'SELECT w.msg AS id FROM wraps w WHERE w.account = ?1 AND NOT EXISTS (SELECT 1 FROM wraps o WHERE o.msg = w.msg AND o.account <> ?1) LIMIT 500', async (s) => {
    const those = JSON.stringify(s.map((x) => x.id)), files = (await db.prepare(`SELECT id, chat FROM files WHERE msg IN ${THOSE}`).bind(those).all<{ id: string; chat: string }>()).results; if (files.length) await bytes(env, files);
    await db.batch([db.prepare(`UPDATE room SET looked = NULL WHERE account IN (SELECT "by" FROM said WHERE id IN ${THOSE} UNION SELECT "by" FROM marks WHERE msg IN ${THOSE})`).bind(those), db.prepare(`DELETE FROM feed WHERE kind = 'mark' AND id IN (SELECT msg || ' ' || "by" FROM marks WHERE msg IN ${THOSE})`).bind(those),
      db.prepare(`DELETE FROM feed WHERE kind = 'said' AND id IN ${THOSE}`).bind(those), ...['marks WHERE msg', 'said WHERE id', 'wraps WHERE msg'].map((t) => db.prepare(`DELETE FROM ${t} IN ${THOSE}`).bind(those))]);
  });
  // (and their own way into the rest of a group's, which each person's own bringing puts there. With another person it was put there by either of them)
  const GROUPS = "(SELECT c.id FROM members m JOIN chats c ON c.id = m.chat WHERE m.account = ?1 AND c.kind = 'group')", theirs = `$."' || ?1 || '"`;
  await some<{ id: string }>(db, me, `SELECT s.id FROM wraps w JOIN said s ON s.id = w.msg WHERE w.account = ?1 AND s.form = 1 AND s.chat IN ${GROUPS} LIMIT 500`, (s) => { const those = JSON.stringify(s.map((x) => x.id)); return db.batch([
    db.prepare(`UPDATE room SET looked = NULL WHERE account IN (SELECT "by" FROM said WHERE id IN ${THOSE})`).bind(those), db.prepare(`UPDATE said SET size = max(0, size - (SELECT length(w.box) FROM wraps w WHERE w.msg = said.id AND w.account = ?2)) WHERE id IN ${THOSE}`).bind(those, me), db.prepare(`DELETE FROM wraps WHERE account = ?2 AND msg IN ${THOSE}`).bind(those, me),
  ]); });
  const sql = (s: string) => db.prepare(s).bind(me);
  heard(c, await depart(db, me, gen1, +c.now, [
    sql(`UPDATE room SET looked = NULL WHERE account IN (SELECT "by" FROM marks WHERE form = 1 AND chat IN ${GROUPS})`), sql(`UPDATE marks SET wraps = json_remove(wraps, '${theirs}') WHERE form = 1 AND chat IN ${GROUPS} AND json_type(wraps, '${theirs}') IS NOT NULL`),
    // (whom they've blocked is asked of the older Chat again if they come. And there's nobody here to tell of anything)
    ...['blocks', 'to_gen1', 'links', 'later', 'reports'].map((t) => sql(`DELETE FROM ${t} WHERE "by" = ?1`)), ...['kept', 'once', 'counts', 'moved'].map((t) => sql(`DELETE FROM ${t} WHERE account = ?1`)), sql("DELETE FROM feed WHERE account = ?1 AND kind IN ('me', 'kept', 'later')"),
    sql('UPDATE members SET owed = NULL, held = 0, here = NULL, told = NULL WHERE account = ?1'),
  ]));
}

/** All of it, a thousand at a time. Stopped anywhere, what's left is still found by whose it is, so asking again goes on from there: the row that says they were ever here goes last.
 *
 *  Their account in the older InFlite stays, and so do they in the older Chat of everyone they talked with there. So to those people they're what somebody who never
 *  came here is, `old_<id>`: the chat the two had is under that, with nothing of theirs in it, and what's said there still finds it (move/who.ts). */
async function removed(c: C<'chat.remove'>): Promise<void> {
  const { env, actor: { account: me } } = c, db = env.DB, now = +c.now, told = new Set<string>(), run = (...sql: string[]) => db.batch(sql.map((s) => db.prepare(s).bind(me)));
  const gen1 = (await personOf(db, me))?.gen1 ?? null; if (c.body?.never && gen1) return never(c, gen1); const old = gen1 && oldId(gen1), { been } = await homeOf(db);
  const members = async (chat: string) => { for (const m of (await db.prepare('SELECT account FROM members WHERE chat = ?1 AND left IS NULL').bind(chat).all<{ account: string }>()).results) told.add(m.account); };
  /** In a batch: these are different, for everyone who has them. */
  const again = (all: Lot[]) => all.flatMap((l) => { for (const a of l.accounts) told.add(a); return spread(db, 'said', l.ids, l.chat, { accounts: l.accounts }); });

  // Nobody's to say anything to them, or be kept waiting for them. Each chat with one other person has ended, and then they've left each group, which is a
  // change to its list: in that order, since only someone they can chat with could put them back in one.
  for (const { chat } of (await db.prepare("SELECT m.chat FROM members m JOIN chats c ON c.id = m.chat WHERE m.account = ?1 AND c.kind = 'pair' AND c.ended IS NULL").bind(me).all<{ chat: string }>()).results) { await members(chat); await db.batch([db.prepare('UPDATE chats SET ended = ?2 WHERE id = ?1').bind(chat, now), db.prepare('UPDATE members SET owed = NULL, held = 0, here = NULL WHERE chat = ?1').bind(chat), ...spread(db, 'chat', chat, chat, { chat })]); }
  // (until chats have lived here, who's in a group is for the older Chat to say, and they still are)
  if (been || !old) for (const { chat } of (await db.prepare("SELECT m.chat FROM members m JOIN chats c ON c.id = m.chat WHERE m.account = ?1 AND m.left IS NULL AND c.kind = 'group'").bind(me).all<{ chat: string }>()).results) { await members(chat); await sure(db, [must(db, 'SELECT 1 FROM members WHERE chat = ?1 AND account = ?2 AND left IS NULL', chat, me), ...leaving(db, chat, me, now)]); }
  const asks = (await db.prepare('SELECT id, CASE WHEN "by" = ?1 THEN "to" ELSE "by" END AS other FROM asks WHERE "by" = ?1 OR "to" = ?1').bind(me).all<{ id: string; other: string }>()).results;
  for (const a of asks) { told.add(a.other); if (been || !old || isOld(a.other)) await db.batch([db.prepare('DELETE FROM asks WHERE id = ?1').bind(a.id), ...drop(db, 'ask', a.id, null, { accounts: [a.other] }, now)]); }
  await run('DELETE FROM blocks WHERE "by" = ?1', 'DELETE FROM to_gen1 WHERE "by" = ?1', 'DELETE FROM links WHERE "by" = ?1', 'DELETE FROM later WHERE "by" = ?1', 'DELETE FROM reports WHERE "by" = ?1 OR who = ?1',
    // (core's told of the others' side that it's over, and forgets this side with the rest of what it has of them)
    'DELETE FROM ties WHERE account = ?1 OR (other = ?1 AND substr(account, 1, 4) = \'old_\')', `UPDATE ties SET friends = 0, blocked = 0, told = NULL, "at" = max(${now}, "at" + 1) WHERE other = ?1 AND (friends OR blocked)`);

  // What they said, and what they put on what others said.
  await some<{ id: string; chat: string }>(db, me, 'SELECT id, chat FROM files WHERE "by" = ?1 LIMIT 500', (f) => bytes(env, f));
  // (who came and went in a group in the older Chat is the group's own to say, and would only come again. So would a mark, but not one that's known to have been taken off)
  if (old) {
    const come = `form = 1 AND note IS NOT NULL AND ("by" = ?1 OR instr(note, '"' || ?1 || '"') > 0)`, all = await lots(db, (await db.prepare(`SELECT id FROM said WHERE ${come}`).bind(me).all<{ id: string }>()).results.map((r) => r.id));
    if (all.length) await db.batch([db.prepare(`UPDATE said SET "by" = CASE "by" WHEN ?1 THEN ?2 ELSE "by" END, note = replace(note, '"' || ?1 || '"', '"' || ?2 || '"') WHERE ${come}`).bind(me, old), ...again(all)]);
  }
  await some<{ msg: string }>(db, me, 'SELECT msg FROM marks WHERE "by" = ?1 LIMIT 500', async (m) => {
    // (a mark never comes to a device as gone, so what it was on comes again, without it)
    const msgs = m.map((x) => x.msg), all = await lots(db, msgs), those = JSON.stringify(msgs);
    await db.batch([db.prepare(`DELETE FROM feed WHERE kind = 'mark' AND id IN (SELECT value || ' ' || ?2 FROM json_each(?1))`).bind(those, me), old && db.prepare(`UPDATE OR REPLACE marks SET "by" = ?3, "key" = NULL, body = '', wraps = '{}', was = NULL WHERE "by" = ?2 AND form = 1 AND msg IN ${THOSE}`).bind(those, me, old),
      db.prepare(`DELETE FROM marks WHERE "by" = ?2 AND msg IN ${THOSE}`).bind(those, me), ...again(all)].filter((x) => !!x));
  });
  const wipe = async (s: { id: string }[]) => { for (const a of await wiped(env, s.map((x) => x.id), now) ?? []) told.add(a); };
  // (all but what a group's list is followed by: everyone else's device needs those, and who each is from, or it would take the list for one that's been tampered with)
  await some<{ id: string }>(db, me, `SELECT s.id FROM said s JOIN chats c ON c.id = s.chat WHERE s."by" = ?1 AND NOT (c.kind = 'group' AND s.note IS NOT NULL AND json_extract(s.note, '$.n') IS NOT NULL) LIMIT 1000`, wipe);
  // (and what somebody else said that they were the last to have: the others have each deleted it)
  await some<{ id: string }>(db, me, 'SELECT w.msg AS id FROM wraps w WHERE w.account = ?1 AND NOT EXISTS (SELECT 1 FROM wraps o WHERE o.msg = w.msg AND o.account <> ?1) LIMIT 1000', wipe);
  await alone(env, me);

  // What's left of the others' is different without them: whom it names, who's opened what came with it, and when the last of them read it.
  await some<{ id: string }>(db, me, `SELECT s.id FROM said s JOIN members m ON m.chat = s.chat AND m.account = ?1 WHERE instr(s.named, '"' || ?1 || '"') > 0 OR EXISTS (SELECT 1 FROM files f JOIN opened o ON o.file = f.id AND o.account = ?1 WHERE f.msg = s.id) OR EXISTS (SELECT 1 FROM wraps w JOIN wraps o ON o.msg = w.msg AND o.read_on IS NOT NULL WHERE w.msg = s.id AND w.account = ?1) LIMIT 500`, async (s) => {
    const ids = s.map((x) => x.id), all = await lots(db, ids); await db.batch([...[`UPDATE said SET answered = nullif(answered, ?2), named = (SELECT json_group_array(value) FROM json_each(named) WHERE value <> ?2) WHERE id IN ${THOSE} AND instr(named, ?2)`,
      `DELETE FROM opened WHERE account = ?2 AND file IN (SELECT id FROM files WHERE msg IN ${THOSE})`, `DELETE FROM wraps WHERE account = ?2 AND msg IN ${THOSE}`].map((x) => db.prepare(x).bind(JSON.stringify(ids), me)), ...again(all)]);
  });

  // Then every other place they're named, and them.
  const mine = 'chat IN (SELECT chat FROM members WHERE account = ?1)', without = (col: string) => `${col} = json_remove(${col}, '$."' || ?1 || '"')`, sql = (s: string, ...v: unknown[]) => db.prepare(s).bind(me, ...v);
  const around = await peopleAround(db, me); for (const a of around) told.add(a);
  const pairs = (await sql("SELECT c.id FROM members m JOIN chats c ON c.id = m.chat WHERE m.account = ?1 AND c.kind = 'pair'").all<{ id: string }>()).results.map((r) => r.id);
  await db.batch([
    ...[
      `UPDATE marks SET ${without('wraps')} WHERE ${mine} AND json_type(wraps, '$."' || ?1 || '"') IS NOT NULL`, `UPDATE later SET ${without('wraps')} WHERE ${mine}`,
      `UPDATE later SET named = (SELECT json_group_array(value) FROM json_each(named) WHERE value <> ?1) WHERE ${mine} AND instr(named, ?1)`,
      `UPDATE reports SET said = replace(said, '"' || ?1 || '"', '"acc_gone"') WHERE instr(said, ?1)`, 'DELETE FROM wraps WHERE account = ?1',
    ].map((s) => sql(s)),
    ...(old ? [
      sql(`INSERT OR REPLACE INTO members (chat, account, joined, left, name, "read", got) SELECT m.chat, ?2, m.joined, m.left, m.name, m."read", m.got FROM members m JOIN chats c ON c.id = m.chat WHERE m.account = ?1 AND (c.kind = 'pair' OR ?3)`, old, been ? 0 : 1),
      // (someone's account comes before anyone's old id in the two)
      sql("UPDATE chats SET pair = trim(replace(' ' || pair || ' ', ' ' || ?1 || ' ', ' ')) || ' ' || ?2 WHERE kind = 'pair' AND id IN (SELECT chat FROM members WHERE account = ?1)", old),
      ...(been ? [] : [sql('UPDATE chats SET runs = CASE WHEN runs = ?1 THEN ?2 ELSE runs END, fade_by = CASE WHEN fade_by = ?1 THEN ?2 ELSE fade_by END WHERE runs = ?1 OR fade_by = ?1', old), sql('UPDATE asks SET "by" = CASE WHEN "by" = ?1 THEN ?2 ELSE "by" END, "to" = CASE WHEN "to" = ?1 THEN ?2 ELSE "to" END WHERE "by" = ?1 OR "to" = ?1', old)]),
      // (a block is whoever made it's own, and one still to be made in the older Chat is made)
      ...['blocks', 'to_gen1'].map((t) => sql(`UPDATE OR REPLACE ${t} SET who = ?2 WHERE who = ?1`, old)),
    ] : ["UPDATE chats SET pair = NULL WHERE kind = 'pair' AND id IN (SELECT chat FROM members WHERE account = ?1)", 'DELETE FROM blocks WHERE who = ?1', 'DELETE FROM to_gen1 WHERE who = ?1'].map((s) => sql(s))),
    ...['UPDATE chats SET runs = CASE WHEN runs <> ?1 THEN runs END, fade_by = CASE WHEN fade_by <> ?1 THEN fade_by END WHERE runs = ?1 OR fade_by = ?1',
      ...['members', 'kept', 'once', 'counts', 'room', 'moved', 'feed'].map((t) => `DELETE FROM ${t} WHERE account = ?1`), "DELETE FROM feed WHERE kind = 'person' AND id = ?1", "DELETE FROM facts WHERE k = 'owner' AND v = ?1",
      // (what core's heard already needn't be kept to be told)
      'DELETE FROM ties WHERE other = ?1 AND told IS NOT NULL AND friends = 0 AND blocked = 0', 'DELETE FROM people WHERE account = ?1'].map((s) => sql(s)),
    // (who that is, what they're called and their key are for the older Chat to say again, if it does)
    old && db.prepare(`INSERT OR IGNORE INTO people (account, name, gen1, made) SELECT ?1, 'Someone', ?2, ?3 WHERE EXISTS (SELECT 1 FROM members WHERE account = ?1) OR EXISTS (SELECT 1 FROM blocks WHERE who = ?1) OR EXISTS (SELECT 1 FROM asks WHERE ?1 IN ("by", "to")) OR EXISTS (SELECT 1 FROM said WHERE "by" = ?1)`).bind(old, gen1, now),
    ...(old ? spread(db, 'person', old, null, { accounts: around }) : []),
    ...pairs.flatMap((id) => spread(db, 'chat', id, id, { chat: id })),
  ].filter((x) => !!x));
  told.delete(me); heard(c, told);
}
export const accountViews: Views<'chat.export' | 'chat.remove'> = { 'chat.export': exported, async 'chat.remove'(c) { await removed(c); return { ok: true }; } };
