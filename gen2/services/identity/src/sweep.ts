// Once a day: tidy up, tell the first generation what it hasn't heard, and look for accounts deleted there. Whoever
// deleted theirs meant all of InFlite, but nothing's removed here: they're signed out and marked, and the front door
// removes them from every service (`identity.gone`, then each service's own remove).
import { Refused } from '@inflite/contract';
import { chunks, together } from '@inflite/server';
import { DAY, HOUR, type Env } from './env.ts';
import { aliveOf, connected, payOwed } from './gen1.ts';

export interface Swept { tidied: number; owed: number; asked: number; missing: number; marked: number; held: boolean }
export async function sweep(env: Env, now = Date.now()): Promise<Swept> {
  const db = env.DB, r = await together(db, [
    db.prepare('DELETE FROM ceremonies WHERE expires < ?').bind(now), db.prepare('DELETE FROM qr WHERE expires < ?').bind(now), db.prepare('DELETE FROM recoveries WHERE expires < ?').bind(now),
    db.prepare("DELETE FROM wraps WHERE kind = 'device' AND whose IN (SELECT id FROM sessions WHERE seen < ?1 OR created < ?2)").bind(now - 180 * DAY, now - 365 * DAY), db.prepare('DELETE FROM sessions WHERE seen < ? OR created < ?').bind(now - 180 * DAY, now - 365 * DAY), db.prepare('DELETE FROM tokens WHERE expires < ?').bind(now),
    db.prepare('DELETE FROM invites WHERE COALESCE(used, expires) < ?').bind(now - 30 * DAY), db.prepare('DELETE FROM events WHERE at < ?').bind(now - 365 * DAY), db.prepare('DELETE FROM once WHERE at < ?').bind(now - DAY),
    db.prepare('DELETE FROM notices WHERE at < ?').bind(now - 2 * DAY), db.prepare('DELETE FROM names WHERE until < ?').bind(now),
  ]);
  const out: Swept = { tidied: r.reduce((n, x) => n + x.meta.changes, 0), owed: 0, asked: 0, missing: 0, marked: 0, held: false };
  if (!connected(env)) return out;
  // (one that's failing says nothing about the rest)
  out.owed = await payOwed(env); const { results } = await db.prepare('SELECT gen1 FROM accounts WHERE gen1 IS NOT NULL AND gen1_wanted = 0 AND gone IS NULL').all<{ gen1: string }>(), here: string[] = [], gone: string[] = [];
  for (const some of chunks(results.map((x) => x.gen1), 200)) {
    const a = await aliveOf(env, some).catch((e: unknown) => { if (e instanceof Refused) return null; throw e; }); if (!a) return { ...out, held: true };
    here.push(...a.alive, ...a.deleting); gone.push(...a.gone.filter((id) => some.includes(id)));
  }
  out.asked = results.length; out.missing = gone.length;
  // (everyone gone at once is a first generation that's broken, or the wrong one, not everyone leaving)
  out.held = gone.length > 0 && (gone.length > Math.max(3, out.asked / 5) || !here.length && out.asked > 1);
  const list = JSON.stringify(gone), missing = 'gen1 IN (SELECT value FROM json_each(?1))';
  if (!out.held) {
    const m = await db.prepare(`UPDATE accounts SET gone = ?2 WHERE ${missing} AND gone IS NULL AND gen1_shut = 0 AND gone_seen < ?3`).bind(list, now, now - 20 * HOUR).run(); out.marked = m.meta.changes;
    // (with that way in shut, what's done there isn't taken as said by them)
    const shut = `FROM accounts WHERE ${missing} AND gone_seen IS NULL AND gen1_shut = 1`, say = 'Your older InFlite account was deleted';
    await db.batch([
      db.prepare(`INSERT INTO events (account, at, say) SELECT id, ?2, ?3 ${shut}`).bind(list, now, say), db.prepare(`INSERT INTO notices (account, at, title, body, tag) SELECT id, ?2, ?3, ?4, 'access' ${shut}`).bind(list, now, say, 'Everything here is as it was. If you meant to leave InFlite altogether, delete your account in Settings.'),
      db.prepare(`UPDATE accounts SET gone_seen = ?2 WHERE ${missing} AND gone_seen IS NULL`).bind(list, now), db.prepare(`UPDATE accounts SET gone_seen = NULL WHERE gone IS NULL AND gone_seen IS NOT NULL AND gen1 NOT IN (SELECT value FROM json_each(?1))`).bind(list),
      ...['sessions', 'tokens', 'apps'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account IN (SELECT id FROM accounts WHERE gone IS NOT NULL)`)),
    ]);
  }
  return out;
}
