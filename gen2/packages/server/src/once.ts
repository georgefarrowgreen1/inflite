// A write carries a key. The first time, the work is done and its answer kept for a day; sent again, the same answer
// comes back and nothing happens twice. Each service's database has the table (ONCE_TABLE).
import { Refused, type Call, type Reply } from '@inflite/contract';
import { hashText } from './seal.ts';
export const ONCE_TABLE = 'CREATE TABLE once (account TEXT NOT NULL, key TEXT NOT NULL, route TEXT NOT NULL, hash TEXT NOT NULL, reply TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, key)) WITHOUT ROWID';
const DAY = 864e5, STUCK = 60e3;
// (what's typed to connect a service holds a password, so nothing made from it is kept: only which service it was for)
const hashOf = (c: Call) => hashText(JSON.stringify([c.route, c.params, c.query, c.route === 'connections.start' ? null : c.body ?? null]));
export async function claim(db: D1Database, c: Call): Promise<Reply | null> {
  const who = c.actor!.account, now = Date.now(), hash = await hashOf(c);
  // (a claim left by a call that died, after a minute, may be taken over)
  const got = await db.prepare('INSERT INTO once (account, key, route, hash, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (account, key) DO UPDATE SET at = ?5, reply = NULL, hash = ?4, route = ?3 WHERE at < ?6 OR (reply IS NULL AND hash = ?4 AND at < ?7) RETURNING key').bind(who, c.key!, c.route, hash, now, now - DAY, now - STUCK).first();
  if (got) return null;
  const had = await db.prepare('SELECT hash, reply FROM once WHERE account = ?1 AND key = ?2').bind(who, c.key!).first<{ hash: string; reply: string | null }>();
  if (had && had.hash !== hash) throw new Refused('bad_request', 'That key was used for something else.');
  if (had?.reply) return JSON.parse(had.reply) as Reply;
  throw new Refused('busy', 'That’s still being done.', { retry: 2 });
}
export async function settle(db: D1Database, c: Call, r: Reply) {
  // (what to tell others was told the first time; an answer holding a secret shown once isn't kept)
  // (nor is what an answer gives the front door alone: a letter may have a code in it, and somebody taken out of a space since could be let back in)
  const body = r.ok && r.body && typeof r.body === 'object' && !Array.isArray(r.body) ? { ...r.body, post: undefined, enter: undefined, pal: undefined } : r.ok ? r.body : undefined;
  const text = JSON.stringify({ ...r, ...(r.ok ? { body } : {}), touched: [], tell: [], cookie: [] });
  // (what's said in a chat has an id its sender made, so it can be done again and be the same: a long one isn't kept twice over)
  if (/^chat\.(say|edit|later\.put)$/.test(c.route) && text.length > 4000) return void await release(db, c);
  await db.prepare('UPDATE once SET reply = ?3 WHERE account = ?1 AND key = ?2').bind(c.actor!.account, c.key!, text.length < 200000 && !['token.make', 'hooks.make', 'connections.start', 'invite.make', 'chat.link', 'identity.help'].includes(c.route) ? text : JSON.stringify({ ok: false, error: { code: 'already_done', message: 'That’s already been done.' } })).run();
}
export const release = (db: D1Database, c: Call) => db.prepare('DELETE FROM once WHERE account = ?1 AND key = ?2 AND reply IS NULL').bind(c.actor!.account, c.key!).run();
export const tidyOnce = (db: D1Database) => db.prepare('DELETE FROM once WHERE at < ?1').bind(Date.now() - DAY).run();
