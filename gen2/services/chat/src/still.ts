// What someone was to be told, and wasn't at once: they'd asked for quiet, or were out. Asked as it's about to be told, so that what they've read
// since, or don't want to hear of any more, isn't. What isn't known here is left out of the answer, and is told.
import { ms } from '@inflite/server';
import type { C, Views } from './env.ts';
import { noBlock } from './store.ts';

/** They're in it, `m`, `c`, and want to hear of it. ?1 is them, and ?3 now. */
const HEARS = "m.left IS NULL AND coalesce(m.quiet, 0) <= ?3 AND m.only IS NOT 'none' AND c.ended IS NULL";
/** They haven't opened it since. (With nothing new to read, only having it open now says so) */
const UNSEEN = "coalesce(m.read_on, 0) < t.value ->> 'at' AND coalesce(m.here, 0) < t.value ->> 'at'";
const TOLD = 'json_each(?2) t';
/** What was said: there's something they haven't read, of someone they'd hear from. The same as ./tell.ts asks as it tells. */
const SAID = `SELECT t.value ->> 'tag' AS tag FROM ${TOLD} WHERE t.value ->> 'chat' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM members m JOIN chats c ON c.id = m.chat WHERE m.chat = t.value ->> 'chat' AND m.account = ?1 AND ${HEARS}
  AND EXISTS (SELECT 1 FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?1 WHERE s.chat = m.chat AND s."at" > m."read" AND s."by" <> ?1 AND s.back IS NULL AND s.note IS NULL AND (m.only IS NULL OR ?1 IN (SELECT value FROM json_each(s.named))) AND ${noBlock('s."by"', '?1')}))`;
/** Someone who asked to chat: it's still for them to answer. */
const ASKED = `SELECT t.value ->> 'tag' AS tag FROM ${TOLD} WHERE t.value ->> 'tag' LIKE 'ask %' AND NOT EXISTS (SELECT 1 FROM asks a WHERE a."to" = ?1 AND a."by" = substr(t.value ->> 'tag', 5) AND a.no IS NULL AND ${noBlock('a."by"', '?1')})`;
/** That there's a chat: with someone, or a group they were put in. */
const NEW = `SELECT t.value ->> 'tag' AS tag FROM ${TOLD} JOIN members m ON m.chat = t.value ->> 'tag' AND m.account = ?1 JOIN chats c ON c.id = m.chat WHERE t.value ->> 'chat' IS NULL
  AND NOT (${HEARS} AND ${UNSEEN} AND (c.kind <> 'pair' OR NOT EXISTS (SELECT 1 FROM members o WHERE o.chat = c.id AND o.account <> ?1 AND NOT ${noBlock('o.account', '?1')})))`;
/** A mark on what they said, or an answer to it: it's still there, from someone they'd hear from. */
const MARKED = `SELECT t.value ->> 'tag' AS tag FROM ${TOLD} JOIN said s ON s.id = t.value ->> 'tag' AND s."by" = ?1 LEFT JOIN members m ON m.chat = s.chat AND m.account = ?1 LEFT JOIN chats c ON c.id = m.chat WHERE t.value ->> 'chat' IS NULL
  AND (m.chat IS NULL OR NOT (${HEARS} AND ${UNSEEN} AND s.back IS NULL AND EXISTS (SELECT 1 FROM marks k WHERE k.msg = s.id AND k."by" <> ?1 AND k.body <> '' AND ${noBlock('k."by"', '?1')})))`;

async function still(c: C<'chat.still'>): Promise<{ over: string[] }> {
  const { env: { DB: db }, actor: { account: me } } = c, now = +c.now, told = JSON.stringify(c.body.told.map((t) => ({ ...t, at: ms(t.at) })));
  const all = await db.batch<{ tag: string }>([db.prepare(ASKED).bind(me, told), ...[SAID, NEW, MARKED].map((sql) => db.prepare(sql).bind(me, told, now))]);
  return { over: [...new Set(all.flatMap((r) => r.results.map((x) => x.tag)))] };
}
export const stillViews: Views<'chat.still'> = { 'chat.still': still };
