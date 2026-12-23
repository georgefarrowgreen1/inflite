// Someone who was only in the older InFlite comes across: old_<id> becomes acc_…, in every table, in one batch. It changes whose
// things are, and nothing about them: whether their key is the one they had there is for whoever lets them in to see (me.ts).
import { must, pairKey, otherOf, recount, sure } from '../store.ts';
import { drop, spread } from '../feed.ts';

export const oldId = (gen1: string) => `old_${gen1}`;
/** Where one account is written, table by table. A test looks through every column there is for one that was missed. */
const WHOSE = [['members', 'account'], ['chats', 'runs'], ['chats', 'fade_by'], ['said', 'by'], ['said', 'answered'], ['wraps', 'account'], ['marks', 'by'], ['files', 'by'], ['opened', 'account'], ['later', 'by'], ['asks', 'by'], ['asks', 'to'], ['blocks', 'by'], ['blocks', 'who'], ['to_gen1', 'by'], ['to_gen1', 'who'],
  ['links', 'by'], ['reports', 'by'], ['reports', 'who'], ['kept', 'account'], ['counts', 'account'], ['room', 'account'], ['ties', 'account'], ['ties', 'other'], ['once', 'account'], ['moved', 'account']] as const;
/** And where it's inside something written as JSON: a name in quotes, which nothing anyone wrote can hold, since a quote of theirs has a stroke before it. */
const AMONG = [['said', 'named'], ['said', 'note'], ['marks', 'wraps'], ['later', 'wraps'], ['later', 'named'], ['reports', 'said']] as const;

/** Answers whom to tell, or null when nobody was waiting here under that id. It can be asked again. */
export async function arrive(db: D1Database, gen1: string, account: string, now: number): Promise<string[] | null> {
  const old = oldId(gen1);
  for (let tries = 0; tries < 3; tries++) {
    const [was, is, pairs, heard, sent] = await db.batch([
      db.prepare('SELECT account FROM people WHERE account = ?1').bind(old), db.prepare('SELECT account FROM people WHERE account = ?1').bind(account),
      db.prepare("SELECT c.id, c.pair, (SELECT count(*) FROM said s WHERE s.chat = c.id) + (SELECT count(*) FROM later l WHERE l.chat = c.id) AS n FROM chats c JOIN members m ON m.chat = c.id WHERE c.kind = 'pair' AND m.account IN (?1, ?2) GROUP BY c.id").bind(old, account),
      db.prepare('SELECT o.account, o.chat FROM members m JOIN members o ON o.chat = m.chat WHERE m.account = ?1 AND o.account <> ?1 UNION SELECT "to", NULL FROM asks WHERE "by" = ?1 UNION SELECT "by", NULL FROM asks WHERE "to" = ?1').bind(old),
      db.prepare('SELECT w.account, s.chat, json_group_array(s.id) AS ids FROM said s JOIN wraps w ON w.msg = s.id WHERE s."by" = ?1 AND w.account <> ?1 GROUP BY w.account, s.chat').bind(old),
    ]);
    if (!was!.results.length) return null;
    const rows = pairs!.results as { id: string; pair: string; n: number }[], mine = rows.filter((c) => c.pair.split(' ').includes(old)), others = new Map(rows.filter((c) => !mine.includes(c)).map((c) => [otherOf(c.pair, account), c]));
    const now2 = mine.map((c) => ({ id: c.id, pair: pairKey(account, otherOf(c.pair, old)), twin: others.get(otherOf(c.pair, old)) }));
    // (they were here already, and have a chat with the same person made here: one that's empty, with nothing waiting to be said in it, gives way to what's come across. Two that have
    // things in them can't be one, as what's locked says which chat it's in: then the older one stays under its old name)
    if (now2.some((c) => c.twin && c.twin.n > 0)) return null;
    const twins = JSON.stringify(now2.flatMap((c) => c.twin ? [c.twin.id] : [])), known = is!.results.length > 0;
    const near = (heard!.results as { account: string; chat: string | null }[]).filter((x) => x.account !== account), tell = [...new Set(near.map((x) => x.account))], chats = [...new Set(near.flatMap((x) => x.chat ? [x.chat] : []))];
    const ok = await sure(db, [
      must(db, 'SELECT 1 FROM people WHERE account = ?1', old), must(db, 'SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM said WHERE chat IN (SELECT value FROM json_each(?1))) AND NOT EXISTS (SELECT 1 FROM later WHERE chat IN (SELECT value FROM json_each(?1)))', twins),
      ...now2.flatMap((c) => c.twin ? drop(db, 'chat', c.twin.id, c.twin.id, { chat: c.twin.id }, now) : []), ...['members WHERE chat', 'chats WHERE id'].map((at) => db.prepare(`DELETE FROM ${at} IN (SELECT value FROM json_each(?1))`).bind(twins)),
      // (someone who was here keeps their own choices, and starts what's changed afresh: two orders can't be made into one)
      ...(known ? [db.prepare('DELETE FROM feed WHERE account = ?1').bind(old), db.prepare('DELETE FROM people WHERE account = ?1').bind(old), db.prepare('UPDATE people SET gen1 = ?2, seq = seq + 1, floor = seq + 1 WHERE account = ?1').bind(account, gen1)]
        : [db.prepare('UPDATE people SET account = ?2 WHERE account = ?1').bind(old, account), db.prepare('UPDATE feed SET account = ?2 WHERE account = ?1').bind(old, account)]),
      ...WHOSE.map(([t, col]) => db.prepare(`UPDATE OR REPLACE ${t} SET "${col}" = ?2 WHERE "${col}" = ?1`).bind(old, account)),
      ...AMONG.map(([t, col]) => db.prepare(`UPDATE ${t} SET "${col}" = replace("${col}", '"' || ?1 || '"', '"' || ?2 || '"') WHERE instr("${col}", '"' || ?1 || '"') > 0`).bind(old, account)),
      // (what they had here and what's come to them are kept together, so it's counted together)
      known ? recount(db, account, now) : null,
      ...now2.map((c) => db.prepare('UPDATE chats SET pair = ?2 WHERE id = ?1').bind(c.id, c.pair)),
      db.prepare('UPDATE OR REPLACE feed SET id = replace(id, ?1, ?2) WHERE instr(id, ?1) > 0').bind(old, account),
      // (core hears of them for the first time: until now there was nobody to tell it about)
      db.prepare('UPDATE ties SET told = NULL, "at" = max("at" + 1, ?2) WHERE account = ?1 OR other = ?1').bind(account, now),
      ...spread(db, 'person', account, null, { accounts: tell }), ...chats.flatMap((c) => spread(db, 'chat', c, c, { chat: c })),
      ...(sent!.results as { account: string; chat: string; ids: string }[]).flatMap((x) => spread(db, 'said', JSON.parse(x.ids) as string[], x.chat, { accounts: [x.account] })),
    ]);
    if (ok) return [...tell, account];
  }
  return null;
}
