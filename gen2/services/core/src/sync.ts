// What a device needs to catch up: each space has one history, and a device says how far it had got in each.
import type { Handlers } from '@inflite/server';
import { spaceFor, spaceOf } from '@inflite/server';
import type { Env } from './env.ts';
import { toItem, visible, type Row } from './store.ts';
type Pulled = Awaited<ReturnType<Handlers<'core', Env>['sync.pull']>>['spaces'][number];
const ROWS = 500, BYTES = 4_000_000;
const parse = (since: string) => new Map(since.split(',').flatMap((s) => { const at = s.lastIndexOf(':'), n = Number(s.slice(at + 1)); return at > 0 && Number.isSafeInteger(n) && n >= 0 ? [[s.slice(0, at), n] as const] : []; }));

export const sync: Pick<Handlers<'core', Env>, 'sync.pull'> = {
  async 'sync.pull'(c) {
    const db = c.env.DB, since = new Map([...parse(c.query.since)].map(([s, n]) => [spaceOf(c.actor, s), n])), all = await visible(db, c.actor), spaces: Pulled[] = [], seen = new Set<string>(), said = all.filter((s) => since.has(s));
    // (how far each space the device knows has got, in one question: one that's no further than the device is has nothing to read)
    const reached = new Map(said.length ? (await db.prepare('SELECT space, seq FROM spaces_seq WHERE space IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(said)).all<{ space: string; seq: number }>()).results.map((r) => [r.space, r.seq]) : []);
    // (a space that isn't theirs any more: whatever the device kept of it goes)
    for (const s of since.keys()) if (!all.includes(s)) spaces.push({ space: s, seq: 0, items: [], gone: [], reset: true });
    let room = BYTES, rows = ROWS, more = false; const gone: { at: Pulled; ids: string[] }[] = [];
    for (const space of all) {
      let from = since.get(space) ?? 0;
      if (rows <= 0 || room <= 0) { more = true; break; }
      if (since.has(space) && (reached.get(space) ?? 0) === from) continue;
      const read = (after: number) => db.batch([
        db.prepare('SELECT coalesce((SELECT seq FROM spaces_seq WHERE space = ?1), 0) AS seq').bind(space),
        db.prepare('SELECT * FROM (SELECT *, sum(length(data)) OVER (ORDER BY seq ROWS UNBOUNDED PRECEDING) - length(data) AS before FROM (SELECT * FROM items WHERE space = ?1 AND seq > ?2 ORDER BY seq LIMIT ?3)) WHERE before < ?4').bind(space, after, rows + 1, room),
        db.prepare('SELECT item, seq FROM moved WHERE space = ?1 AND seq > ?2 ORDER BY seq LIMIT ?3').bind(space, after, rows + 1),
        db.prepare('SELECT count(*) AS n FROM items WHERE space = ?1 AND seq > ?2').bind(space, after),
      ]);
      let [seq, items, moved, count] = await read(from), now = (seq!.results[0] as { seq: number }).seq, reset = false;
      // (further on than the history goes: this database was put back to an earlier day, so start again)
      if (from > now) { from = 0; reset = true; [seq, items, moved, count] = await read(0); now = (seq!.results[0] as { seq: number }).seq; }
      const got = (items!.results as unknown as Row[]).slice(0, rows), left = moved!.results as { item: string; seq: number }[], whole = got.length === (count!.results[0] as { n: number }).n && left.length <= rows;
      const upto = whole ? now : Math.min(got.length === (count!.results[0] as { n: number }).n ? Infinity : got.at(-1)?.seq ?? from, left.length > rows ? left[rows - 1]!.seq : Infinity);
      const here = got.filter((r) => r.seq <= upto), live = here.filter((r) => r.deleted === null), at: Pulled = { space: spaceFor(c.actor, space), seq: upto, items: live.map((r) => toItem(r, c.actor)), gone: [], reset };
      for (const r of live) seen.add(r.id);
      // (a device starting from nothing has nothing to forget)
      gone.push({ at, ids: from === 0 ? [] : [...here.flatMap((r) => r.deleted === null ? [] : [r.id]), ...left.flatMap((l) => l.seq <= upto ? [l.item] : [])] });
      if (upto > from || reset || !since.has(space)) spaces.push(at);
      if (!whole) more = true; rows -= here.length + (from === 0 ? 0 : left.length); room -= here.reduce((n, r) => n + r.data.length, 0);
    }
    // (an item that moved to another of their spaces isn't gone, whichever of the two is read first)
    const ids = [...new Set(gone.flatMap((g) => g.ids))];
    if (ids.length) { const { results } = await db.prepare('SELECT id FROM items WHERE deleted IS NULL AND id IN (SELECT value FROM json_each(?1)) AND space IN (SELECT value FROM json_each(?2))').bind(JSON.stringify(ids), JSON.stringify(all)).all<{ id: string }>(); for (const r of results) seen.add(r.id); }
    for (const g of gone) g.at.gone = g.ids.filter((id) => !seen.has(id));
    return { spaces, more };
  },
};
