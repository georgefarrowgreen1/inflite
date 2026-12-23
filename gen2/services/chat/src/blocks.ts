// Blocking. Nobody's told, and nothing they say or are sent gives it away.
import { Refused } from '@inflite/contract';
import type { C, Views } from './env.ts';
import { spread } from './feed.ts';
import { again, heard, here, must, owe, pairKey, peopleAround, personOf, sure, tie } from './store.ts';
import { isBlocked, takeBack, turnDown } from './asks.ts';

const done = { ok: true as const }, GONE = 'They aren’t in InFlite any more.';

export const blockViews: Views<'chat.blocks' | 'chat.block' | 'chat.unblock'> = {
  async 'chat.blocks'(c: C<'chat.blocks'>) { return { blocked: (await c.env.DB.prepare('SELECT b.who AS account, p.name FROM blocks b JOIN people p ON p.account = b.who WHERE b."by" = ?1 ORDER BY p.name COLLATE NOCASE, b.who').bind(c.actor.account).all<{ account: string; name: string }>()).results }; },
  async 'chat.block'(c: C<'chat.block'>) {
    const db = c.env.DB, me = c.actor.account, who = c.params.account, now = c.now.getTime(); if (who === me) throw new Refused('cannot', 'That’s you.'); if (!await personOf(db, who)) throw new Refused('not_found', GONE);
    return again(db, async () => {
      if (await isBlocked(db, me, who)) return done; const near = await knowing(db, me, who);
      const ok = await sure(db, [
        here(db), must(db, 'SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM blocks WHERE "by" = ?1 AND who = ?2)', me, who), db.prepare(`INSERT INTO blocks ("by", who, "at", reads) VALUES (?1, ?2, ?3, (SELECT json_group_object(m.chat, json_array(m."read", m.got, o."read", o.got, m.read_on, o.read_on)) FROM members m JOIN members o ON o.chat = m.chat AND o.account = ?2 WHERE m.account = ?1))`).bind(me, who, now),
        // (what they'd asked is as good as told no, and what was asked of them is taken back)
        ...await turnDown(db, who, me, now), ...await takeBack(db, me, who, now),
        // (a notice that's being held for later isn't given)
        db.prepare('UPDATE members SET owed = NULL, held = 0 WHERE chat = (SELECT id FROM chats WHERE pair = ?1)').bind(pairKey(me, who)),
        ...owe(db, me, who, 'block', now), ...tie(db, me, who, now), ...seen(db, near),
      ]);
      if (!ok) return null; heard(c, [me, ...near.map(([x]) => x)]); return done;
    });
  },
  async 'chat.unblock'(c: C<'chat.unblock'>) {
    const db = c.env.DB, me = c.actor.account, who = c.params.account, now = c.now.getTime();
    return again(db, async () => {
      if (!await isBlocked(db, me, who)) return done; const near = await knowing(db, me, who);
      const ok = await sure(db, [here(db), must(db, 'SELECT 1 FROM blocks WHERE "by" = ?1 AND who = ?2', me, who), db.prepare('DELETE FROM blocks WHERE "by" = ?1 AND who = ?2').bind(me, who), ...owe(db, me, who, 'unblock', now), ...tie(db, me, who, now), ...seen(db, near), ...reread(db, 'said', FADING, me, who), ...reread(db, 'chat', SHARED, me, who)]);
      if (!ok) return null; heard(c, [me, ...near.map(([x]) => x)]); return done;
    });
  },
};
type Near = [knows: string, whom: string][];
/** Which of these two knows the other. Someone who's never met whoever's blocked them hears nothing at all, not even that there may be something new. */
const knowing = async (db: D1Database, a: string, b: string): Promise<Near> => { const both: Near = [[a, b], [b, a]], know = await Promise.all(both.map(async ([x, y]) => (await peopleAround(db, x)).includes(y))); return both.filter((_, i) => know[i]); };
/** Each who knows the other hears that they're different: when they were last here shows, or doesn't, just as if that had been chosen in
 *  their settings. */
const seen = (db: D1Database, near: Near) => near.flatMap(([x, y]) => spread(db, 'person', y, null, { accounts: [x] }));
/** Once it's lifted, what says how far the other's read is as it is again: the chats they're both in, and what fades that either has read of the
 *  other's, which says when. Both hear of them, all at once however many there are. */
const SHARED = 'SELECT m.chat AS id, m.chat FROM members m JOIN members o ON o.chat = m.chat AND o.account = ?2 AND o.left IS NULL WHERE m.account = ?1 AND m.left IS NULL';
const FADING = `SELECT s.id, s.chat FROM said s JOIN wraps w ON w.msg = s.id AND w.read_on IS NOT NULL WHERE s.fade IS NOT NULL AND ((s."by" = ?1 AND w.account = ?2) OR (s."by" = ?2 AND w.account = ?1))`;
const reread = (db: D1Database, kind: 'chat' | 'said', of: string, a: string, b: string) => [
  db.prepare(`UPDATE people SET seq = seq + (SELECT count(*) FROM (${of})) WHERE account IN (?1, ?2)`).bind(a, b),
  db.prepare(`INSERT INTO feed (account, kind, id, chat, seq) SELECT p.account, ?3, t.id, t.chat, p.seq - t.all_of + t.nth FROM (SELECT id, chat, count(*) OVER () AS all_of, row_number() OVER (ORDER BY id) AS nth FROM (${of})) t JOIN people p ON p.account IN (?1, ?2) WHERE true
    ON CONFLICT (account, kind, id) DO UPDATE SET seq = excluded.seq, chat = excluded.chat`).bind(a, b, kind),
];
