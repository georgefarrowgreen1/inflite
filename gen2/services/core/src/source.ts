// One source giving what another gave: the same things, by the same names, so what's there is handed over as it is, with
// its id, its words, its notes and its links. (homes.ts makes a source's things the person's own, which is something else.)
import { Refused } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from './env.ts';
import { Stale, commit, type Row, type Write } from './store.ts';

/** Which of what's left is still to come: it starts after now, or its day or the day it's due is after today. What's under way, or has no date, isn't. */
const AHEAD = "CASE WHEN starts IS NOT NULL THEN starts > ?3 WHEN all_day IS NOT NULL THEN all_day > ?4 ELSE coalesce(json_extract(data, '$.due'), '') > ?4 END";
const hand: Handlers<'core', Env>['source.hand'] = async (c) => {
  const { from, to, day } = c.body, db = c.env.DB, me = c.actor.account, now = +c.now, refs = [...new Set(c.body.refs)], list = JSON.stringify(refs); if (from === to) throw new Refused('bad_request');
  for (let turn = 0; ; turn++) {
    const { results } = refs.length ? await db.prepare('SELECT * FROM items WHERE owner = ?1 AND source IN (?2, ?3) AND ref IN (SELECT value FROM json_each(?4))').bind(me, from, to, list).all<Row>() : { results: [] as Row[] };
    const theirs = new Map(results.filter((r) => r.source === to).map((r) => [r.ref, r])), left: Write[] = [], writes: Write[] = [], came: unknown[][] = [];
    for (const was of results) if (was.source === from) {
      // (one it gave before and let go of makes way for the one that's here. One they removed themselves doesn't)
      const had = theirs.get(was.ref); if (had && (had.deleted === null || had.gone === null)) continue;
      if (had) left.push({ was: had, now: { ...had, ref: null, mark: null, version: had.version + 1 } });
      // (no mark: what the new one says of it is read afresh, and only what's different is written)
      const next: Row = { ...was, source: to, mark: null, version: was.version + 1 }; writes.push({ was, now: next });
      came.push([was.ref, was.id, next.version, was.mark, was.chip, was.readonly, was.deleted !== null && was.gone === null ? 1 : 0]);
    }
    try {
      if (writes.length) await commit(db, [...left, ...writes], [
        // (settled: if the old one is ever read again, nothing it says of these is listened to, so none is made twice or taken back. Handed back, it's listened to again)
        db.prepare(`INSERT INTO came (account, source, ref, item, version, mark, chip, readonly, settled, gone, missing, at) SELECT ?1, ?2, json_extract(k.value, '$[0]'), json_extract(k.value, '$[1]'), json_extract(k.value, '$[2]'), json_extract(k.value, '$[3]'), json_extract(k.value, '$[4]'), json_extract(k.value, '$[5]'), 1, json_extract(k.value, '$[6]'), NULL, ?4 FROM json_each(?3) k WHERE true
          ON CONFLICT (account, source, ref) DO UPDATE SET item = excluded.item, version = excluded.version, mark = excluded.mark, chip = excluded.chip, readonly = excluded.readonly, settled = 1, gone = excluded.gone, missing = NULL, at = excluded.at`).bind(me, from, JSON.stringify(came), now),
        db.prepare('DELETE FROM came WHERE account = ?1 AND source = ?2 AND ref IN (SELECT json_extract(value, \'$[0]\') FROM json_each(?3))').bind(me, to, JSON.stringify(came)),
        db.prepare('DELETE FROM outbox WHERE account = ?1 AND connector = ?2 AND item IN (SELECT json_extract(value, \'$[1]\') FROM json_each(?3))').bind(me, from, JSON.stringify(came)),
      ]);
    } catch (e) { if (!(e instanceof Stale)) throw e; if (turn < 4) continue; throw new Refused('busy'); }
    for (const { now: r } of writes) c.touch(r.space, 'items', r.seq);
    // (all that have been handed over, by this or by a try before it that nobody heard the end of)
    const [moved, ahead] = await db.batch<{ ref: string }>([
      db.prepare('SELECT i.ref FROM items i JOIN came k ON k.account = i.owner AND k.source = ?2 AND k.ref = i.ref AND k.item = i.id WHERE i.owner = ?1 AND i.source = ?3 AND i.deleted IS NULL AND i.ref IN (SELECT value FROM json_each(?4)) ORDER BY i.ref').bind(me, from, to, list),
      db.prepare(`SELECT ref FROM items WHERE owner = ?1 AND source = ?2 AND ref IS NOT NULL AND deleted IS NULL AND repeats = 0 AND ${AHEAD} ORDER BY ref`).bind(me, from, Date.parse(c.body.at), day),
    ]);
    return { moved: moved!.results.map((r) => r.ref), ahead: ahead!.results.map((r) => r.ref) };
  }
};
export const sourceViews: Pick<Handlers<'core', Env>, 'source.hand'> = { 'source.hand': hand };
