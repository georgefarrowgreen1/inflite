// What someone keeps at the top of their Library: theirs alone, even for something shared.
import { Refused } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from './env.ts';
import { reached } from './fitness/alone.ts';
import { find, visible, type Row } from './store.ts';

const MOST = 100;
/** What `account` has at the top, of the things (`i`) that match, the last one kept there first. */
export const pinned = async (db: D1Database, account: string, where: string, binds: unknown[]): Promise<Row[]> => (await db.prepare(`SELECT i.* FROM pins p JOIN items i ON i.id = p.item WHERE p.account = ?1 AND i.deleted IS NULL AND i.space IN (SELECT value FROM json_each(?2)) AND ${where} ORDER BY p.at DESC, p.item`).bind(account, ...binds).all<Row>()).results;
export const pinViews: Pick<Handlers<'core', Env>, 'items.pin'> = {
  async 'items.pin'(c) {
    const db = c.env.DB, me = c.actor.account, { id } = c.params;
    // (taken away whether or not it can still be seen)
    if (!c.body.on) { await db.prepare(`DELETE FROM pins WHERE account = ?1 AND item = ?2${reached(c.actor, 'pins.item')}`).bind(me, id).run(); c.touch(me); return { ok: true }; }
    const r = await find(db, c.actor, id); if (r.type !== 'document' && r.type !== 'trip') throw new Refused('cannot', 'Only what’s in your Library can be kept at the top.');
    const spaces = JSON.stringify(await visible(db, c.actor)); await db.prepare(`INSERT OR IGNORE INTO pins (account, item, at) SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM pins p JOIN items i ON i.id = p.item WHERE p.account = ?1 AND i.deleted IS NULL AND i.space IN (SELECT value FROM json_each(?4))) < ${MOST}`).bind(me, id, +c.now, spaces).run();
    if (!await db.prepare('SELECT 1 AS x FROM pins WHERE account = ?1 AND item = ?2').bind(me, id).first()) throw new Refused('cannot', 'You have a hundred things at the top already. Take one away first.');
    c.touch(me); return { ok: true };
  },
};
