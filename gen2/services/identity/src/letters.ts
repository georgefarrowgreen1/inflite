// What people write on the contact page. It goes to whoever runs InFlite and nowhere else, and only so much of it is taken in a day.
// Whoever wrote is never told it was too much, so that nobody can feel for the edge: the owner is, once a day.
import { Refused } from '@inflite/contract';
import { hashText, iso, newId, secret, type Handlers } from '@inflite/server';
import { DAY, type C, type Env } from './env.ts';
import { plain } from './store.ts';

/** Most in a day, most kept at once, and most from one address in a day. */
const A_DAY = 50, KEPT = 500, EACH = 5, ok = { ok: true as const }, GONE = 'That message isn’t here any more.';
/** (kept as they set it out: lines stay lines, and nothing that can't be seen stays) */
const written = (s: string) => s.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]|[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, '').replace(/\n{4,}/g, '\n\n\n').trim();
/** Today's salt. A new day makes a new one and forgets who sent anything before, whether or not the nightly tidying has run. */
async function salted(db: D1Database, from: string, now: number): Promise<{ who: string; day: string }> {
  const day = iso(now).slice(0, 10), [, , s] = await db.batch<{ v: string }>([
    db.prepare("INSERT INTO settings (k, v, at) VALUES ('salt', ?1, ?2) ON CONFLICT (k) DO UPDATE SET v = ?1, at = ?2 WHERE at < ?3").bind(secret(), now, Date.parse(day)), db.prepare('DELETE FROM senders WHERE day < ?').bind(day), db.prepare("SELECT v FROM settings WHERE k = 'salt'"),
  ]); return { who: await hashText(`${s!.results[0]!.v}\n${from}`), day };
}
const owners = async (db: D1Database) => (await db.prepare("SELECT id FROM accounts WHERE role = 'owner' AND gone IS NULL").all<{ id: string }>()).results;

export const letters: Pick<Handlers<'identity', Env>, 'letter.take' | 'letter.list' | 'letter.read' | 'letter.remove'> = {
  async 'letter.take'(c: C<'letter.take'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), name = plain(b.name), words = written(b.words), email = plain(b.email, 320); if (!name || !words || !email) throw new Refused('bad_request');
    const { who, day } = await salted(db, b.from, now);
    // (counted and kept in one go, so of two at once only one can be the last)
    const [, , put, unread] = await db.batch<{ n: number }>([
      db.prepare('INSERT INTO senders (who, day, n) VALUES (?1, ?2, 1) ON CONFLICT (who, day) DO UPDATE SET n = n + 1').bind(who, day), db.prepare('DELETE FROM letters WHERE at < ?').bind(now - 365 * DAY),
      db.prepare(`INSERT INTO letters (id, name, email, words, at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM letters WHERE at > ?5 - ${DAY}) < ${A_DAY} AND (SELECT COUNT(*) FROM letters) < ${KEPT} AND (SELECT n FROM senders WHERE who = ?6 AND day = ?7) <= ${EACH}`).bind(newId('let'), name, email, words, now, who, day),
      db.prepare('SELECT COUNT(*) AS n FROM letters WHERE read IS NULL'),
    ]);
    if (put!.meta.changes) {
      // (one notice until they've been read, however many come. Counted as it was kept, or two at once would each leave it to the other)
      const { n } = unread!.results[0]!; for (const o of await owners(db)) { if (n === 1) c.tell({ account: o.id, title: 'Someone wrote to you from the contact page', url: '/settings/people', tag: 'letters', kind: 'account' }); c.touch(o.id, 'account'); } return ok;
    }
    // (v: when the owner was last told. at: when the last was turned away)
    const [told] = await db.batch([db.prepare(`INSERT INTO settings (k, v, at) VALUES ('flooded', ?1, ?1) ON CONFLICT (k) DO UPDATE SET v = ?1 WHERE CAST(v AS INTEGER) <= ?1 - ${DAY}`).bind(now), db.prepare("UPDATE settings SET at = ? WHERE k = 'flooded'").bind(now)]);
    if (told!.meta.changes) for (const o of await owners(db)) { c.tell({ account: o.id, title: 'The contact form is being flooded', body: `Some messages weren’t kept, and one of those may have been real. InFlite keeps ${A_DAY} a day and ${KEPT} in all, so delete any you don’t need.`, url: '/settings/people', tag: 'flooded', kind: 'account' }); c.touch(o.id, 'account'); }
    return ok;
  },
  async 'letter.list'(c: C<'letter.list'>) {
    const db = c.env.DB, now = c.now.getTime(), { results } = await db.prepare(`SELECT * FROM letters WHERE at > ? ORDER BY at DESC, id DESC LIMIT ${KEPT}`).bind(now - 365 * DAY).all<{ id: string; name: string; email: string; words: string; at: number; read: number | null }>();
    const flooded = await db.prepare("SELECT at FROM settings WHERE k = 'flooded' AND at > ?").bind(now - 30 * DAY).first<number>('at');
    return { letters: results.map((l) => ({ id: l.id, name: l.name, email: l.email, words: l.words, at: iso(l.at), read: l.read !== null })), ...(flooded ? { flooded: iso(flooded) } : {}) };
  },
  /** (opening one isn't a change to anybody, so it doesn't ask who's there) */
  async 'letter.read'(c: C<'letter.read'>) {
    const r = await c.env.DB.prepare('UPDATE letters SET read = COALESCE(read, ?) WHERE id = ?').bind(c.now.getTime(), c.params.id).run(); if (!r.meta.changes) throw new Refused('not_found', GONE); c.touch(c.actor.account, 'account'); return ok;
  },
  async 'letter.remove'(c: C<'letter.remove'>) {
    if (!c.actor.fresh) throw new Refused('confirm'); const r = await c.env.DB.prepare('DELETE FROM letters WHERE id = ?').bind(c.params.id).run(); if (!r.meta.changes) throw new Refused('not_found', GONE); c.touch(c.actor.account, 'account'); return ok;
  },
};
