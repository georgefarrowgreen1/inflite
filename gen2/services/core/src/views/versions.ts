// A file as it was before it was replaced, and copies of files and folders. Neither moves any bytes: an earlier version
// put back and a copy are both another name for what's stored already, and that's kept until nothing names it (stored.ts).
import { Refused, type ItemData, type NewItem } from '@inflite/contract';
import { iso, newId, spaceOf, type Handlers } from '@inflite/server';
import { notElsewhere } from '../drive.ts';
import { broke, type Ctx, type Env } from '../env.ts';
import { DEEP } from '../folders.ts';
import { alike } from '../inside.ts';
import { borrow } from '../room.ts';
import { Stale, canEdit, commit, dataOf, erase, explain, find, findAll, linksOf, makeAll, toItem, visible, type Done, type Row, type Why, mayRead } from '../store.ts';
import { known, letGo } from '../stored.ts';
import { sayRemoved } from '../words.ts';
import { fileName, folderIn, given, handed, opened, retitled, theirs } from './files.ts';
import { clip, count } from './say.ts';

type Doc = ItemData['document'];
interface Was { id: string; key: string; size: number; mime: string; made: number; who: string }
/** Whether an earlier version (`v`) was put aside while its item (`i`) was where it is now. As SQL.
 *  (The history says where it's been: one that says nothing of here is from here.) */
const HERE = `(v.at > coalesce((SELECT max(at) FROM journal WHERE item = i.id AND space <> i.space), -1) AND v.at >= coalesce((SELECT min(at) FROM journal WHERE item = i.id AND space = i.space), 0))`;
/** What a file was, newest first. What it was before it was shared, or while it was somewhere else, is only for whoever put it
 *  there, had it to themselves then, or made the file and still has it: sharing a letter shares what it says now, and so does leaving it to someone. */
async function earlier(c: Pick<Ctx, 'env' | 'actor'>, row: Row, id?: string): Promise<Was[]> {
  return (await c.env.DB.prepare(`SELECT v.id, v.key, s.size, s.mime, s.made, s.who FROM versions v JOIN items i ON i.id = v.item JOIN stored s ON s.key = v.key AND s.gone IS NULL WHERE v.item = ?1 AND (?2 IS NULL OR v.id = ?2)
    AND (s.who = ?3 OR EXISTS (SELECT 1 FROM journal j WHERE j.item = ?1 AND j.space = ?3 AND j.at = v.at) OR (i.owner = ?3 AND EXISTS (SELECT 1 FROM journal j WHERE j.item = ?1 AND j.did = 'made' AND j.account = ?3)) OR ${HERE}) ORDER BY v.at DESC, v.id DESC`).bind(row.id, id ?? null, c.actor.account).all<Was>()).results;
}
/** Someone's account goes: what only they could see of the files they leave to others goes too. Before those are passed on; its bytes go with the rest of theirs. */
export const unseen = (db: D1Database, account: string): D1PreparedStatement => db.prepare(`DELETE FROM versions WHERE id IN (SELECT v.id FROM items i JOIN versions v ON v.item = i.id LEFT JOIN stored s ON s.key = v.key WHERE i.owner = ?1 AND i.space <> ?1 AND coalesce(s.who, '') IN (?1, '') AND NOT ${HERE})`).bind(account);
/** The same, for one space that somebody's leaving, or that's closing (then for everyone in it): what they'd only had to themselves doesn't come to whoever has the file next. While the history that says so is still there. */
export const unseenIn = (db: D1Database, space: string, account: string | null): D1PreparedStatement => db.prepare(`DELETE FROM versions WHERE id IN (SELECT v.id FROM items i JOIN versions v ON v.item = i.id LEFT JOIN stored s ON s.key = v.key WHERE i.space = ?1 AND ${account ? "i.owner = ?2 AND coalesce(s.who, '') IN (?2, '')" : "CASE coalesce(s.who, '') WHEN '' THEN i.owner NOT IN (SELECT account FROM members WHERE space = ?1) ELSE s.who <> i.owner END"} AND NOT ${HERE})`).bind(...[space, ...account ? [account] : []]);
const KEPT = 'That version isn’t kept any more.';
async function version(c: Pick<Ctx, 'env' | 'actor'>, id: string, v: string) { const { row, d } = await opened(c, id), [was] = await earlier(c, row, v); if (!was) throw new Refused('not_found', KEPT); return { was, name: retitled(row.title, d.mime ?? '', was.mime), owner: row.owner }; }

const MOST = 500, /** as text, all of it at once */ HEAVY = 8e6;
/** A folder and all that's in it, itself first, each with how far down it is. */
async function within(db: D1Database, top: Row): Promise<{ row: Row; deep: number }[]> {
  const { results } = await db.prepare(`WITH RECURSIVE t (id, deep) AS (SELECT ?1, 1 UNION SELECT i.id, t.deep + 1 FROM t JOIN items i ON i.type = 'document' AND json_extract(i.data, '$.folder') = +t.id WHERE i.deleted IS NULL AND i.space = ?2 AND t.deep <= ${DEEP})
    SELECT t.id, t.deep, length(i.data) AS size FROM t JOIN items i ON i.id = t.id LIMIT ${MOST * 2}`).bind(top.id, top.space).all<{ id: string; deep: number; size: number }>(), deep = new Map<string, number>();
  for (const r of results) { if (deep.has(r.id)) throw new Refused('cannot', 'That folder is inside itself. Move it out first.'); deep.set(r.id, r.deep); }
  if (deep.size > MOST + 1) throw new Refused('cannot', 'That folder has more than 500 things in it. Copy what’s inside a part at a time.');
  if (results.reduce((n, r) => n + r.size, 0) > HEAVY) throw new Refused('too_big', 'There’s too much in that folder to copy at once. Copy what’s inside a part at a time.');
  const rows = await findAll(db, [...deep.keys()]); return [...deep].flatMap(([id, n]) => rows.has(id) ? [{ row: rows.get(id)!, deep: n }] : []).sort((a, b) => a.deep - b.deep);
}
/** How many folders deep a folder is, itself counted. */
const depthOf = async (db: D1Database, folder: string) => (await db.prepare(`WITH RECURSIVE t (id, n) AS (SELECT ?1, 1 UNION SELECT json_extract(i.data, '$.folder'), t.n + 1 FROM t JOIN items i ON i.id = t.id WHERE json_extract(i.data, '$.folder') IS NOT NULL AND t.n <= ${DEEP}) SELECT max(n) AS n FROM t`).bind(folder).first<number>('n'))!;
/** What's to do in these lists, as lines of the list itself: copied as to-dos they'd ring again. */
async function toDos(db: D1Database, lists: string[]): Promise<Map<string, NonNullable<Doc['checks']>>> {
  const out = new Map<string, NonNullable<Doc['checks']>>(); if (!lists.length) return out;
  const { results } = await db.prepare("SELECT l.other AS list, i.title, json_extract(i.data, '$.done') AS done FROM links l JOIN items i ON i.id = l.item JOIN items o ON o.id = l.other AND o.space = i.space WHERE l.other IN (SELECT value FROM json_each(?1)) AND i.type = 'task' AND i.deleted IS NULL AND json_extract(i.data, '$.list') = l.other ORDER BY i.created, i.n").bind(JSON.stringify(lists)).all<{ list: string; title: string; done: string | null }>();
  for (const t of results) out.set(t.list, [...out.get(t.list) ?? [], { id: newId('chk'), text: t.title.slice(0, 500), done: !!t.done }]); return out;
}
/** Undoes something being made. A copied folder goes with all that was copied with it, as one thing in the Bin, unless something's been done in it since. */
export async function unmade(c: Ctx, was: Row, because: Why, undoes: string): Promise<Done> {
  // (what was copied with it was made at the same moment. A folder made by hand has nothing like that in it, and what's been put there since is left)
  const db = c.env.DB, same = (r: Row) => r.created === was.created && r.owner === was.owner, first = "SELECT 1 AS x FROM items i WHERE i.type = 'document' AND json_extract(i.data, '$.folder') = ?1 AND i.created = ?2 AND i.owner = ?3 AND i.deleted IS NULL LIMIT 1";
  if (was.type !== 'document' || dataOf<'document'>(was).kind !== 'folder' || !await db.prepare(first).bind(was.id, was.created, was.owner).first()) return erase(c, was, because, undoes);
  const all = await within(db, was).then((x) => x.slice(1).map((y) => y.row), (e: unknown) => { if (e instanceof Refused) return null; throw e; });
  if (!all?.every((r) => same(r) && r.updated === r.created)) throw new Refused('cannot', 'Something in it has changed since. Remove the folder instead.');
  const now = +c.now, off = (r: Row): Row => ({ ...r, version: r.version + 1, updated: now, deleted: now, gone: null, because: null }), top = off(was), entry = explain(c, 'removed', was, top, `${sayRemoved(toItem(was, c.actor))} and ${what(all.length)}`, because, undoes); top.because = null;
  try { await commit(c.env.DB, [{ was, now: top, entry, push: true }, ...all.map((r) => ({ was: r, now: off(r), push: true }))]); } catch (e) { if (e instanceof Stale) throw new Refused('changed_elsewhere'); throw e; }
  c.touch(top.space, 'items', top.seq); return { item: toItem(top, c.actor), row: top, journal: entry.id };
}
const what = (n: number) => `the ${n === 1 ? 'one thing' : count(n, 'thing')} in it`;

export const versionViews: Pick<Handlers<'core', Env>, 'file.versions' | 'file.version' | 'file.back' | 'file.copy' | 'versions.empty'> = {
  async 'file.versions'(c) {
    const db = c.env.DB, { row, d } = await opened(c, c.params.id); await known(c.env, { item: row.id });
    const [now, all] = await Promise.all([db.prepare('SELECT who, made FROM stored WHERE key = ?1').bind(d.file).first<{ who: string; made: number }>(), earlier(c, row)]);
    const { results } = await db.prepare('SELECT account, name FROM members WHERE account IN (SELECT value FROM json_each(?1)) AND space IN (SELECT value FROM json_each(?2))').bind(JSON.stringify([...new Set([now?.who, ...all.map((v) => v.who)].filter(Boolean))]), JSON.stringify(await visible(db, c.actor))).all<{ account: string; name: string }>(), names = new Map([...results.map((m) => [m.account, m.name] as const), [c.actor.account, c.actor.name] as const]);
    const say = (id: string, v: Omit<Was, 'id' | 'key'>) => ({ id, name: retitled(row.title, d.mime ?? '', v.mime), size: v.size, mime: v.mime, made: iso(v.made), ...(names.has(v.who) ? { who: names.get(v.who)! } : {}) });
    return { now: say(row.id, { size: d.size ?? 0, mime: d.mime ?? 'application/octet-stream', made: now?.made ?? row.created, who: now?.who ?? '' }), versions: all.map((v) => say(v.id, v)) };
  },
  async 'file.version'(c) { const { was, name, owner } = await version(c, c.params.id, c.params.version); return handed(c, was.key, name, was.mime, was.who || owner); },
  async 'file.back'(c) {
    const { id } = c.params; await theirs(c, id); const { was } = await version(c, id, c.params.version);
    const done = await given(c, id, was, (r, d) => retitled(r.title, d.mime ?? '', was.mime), (t) => `Put an earlier version of “${clip(t, 80)}” back`); if (!done) throw new Refused('not_found', 'That file isn’t here any more.'); return { item: done.item, journal: done.journal };
  },
  async 'versions.empty'(c) {
    const { before, item } = c.body; if (item && (await opened(c, item)).row.owner !== c.actor.account) throw new Refused('not_allowed', 'Only whoever has that file can clear what it was before.');
    const { results } = await c.env.DB.prepare("DELETE FROM versions WHERE at <= ?2 AND item IN (SELECT id FROM items WHERE owner = ?1 AND type = 'document' AND deleted IS NULL AND (?3 IS NULL OR id = ?3)) RETURNING key").bind(c.actor.account, Date.parse(before), item ?? null).all<{ key: string }>();
    await letGo(c.env, results.map((r) => r.key), +c.now); if (results.length) c.touch(c.actor.account); return { count: results.length };
  },
  async 'file.copy'(c) {
    const db = c.env.DB, me = c.actor.account, b = c.body, src = await find(db, c.actor, c.params.id), d = src.type === 'document' ? dataOf<'document'>(src) : null; if (d?.kind !== 'file' && d?.kind !== 'folder') throw new Refused('cannot', 'Only files and folders can be copied.'); if (d.kind === 'file') await opened(c, src.id);
    // (left unsaid, it goes beside the first one, or in their own Library if they only look at that space)
    const into = b.folder ? await folderIn(c, b.folder, b.space && spaceOf(c.actor, b.space)) : null, space = into?.space ?? (b.space ? spaceOf(c.actor, b.space) : await canEdit(db, c.actor, src.space) ? src.space : me); if (!await canEdit(db, c.actor, space)) throw new Refused('not_allowed', 'You can look at this space, but not change it.');
    const folder = into?.id ?? (b.folder === undefined && space === src.space && d.folder && await folderIn(c, d.folder, space).then(() => true, () => false) ? d.folder : undefined), all = d.kind === 'folder' ? await within(db, src) : [{ row: src, deep: 1 }], rows = all.map((x) => x.row);
    if (rows.some((r) => r.sealed)) throw new Refused('cannot', 'There’s a sealed note in that folder, which only your devices can open, so InFlite can’t copy it. Move it out first.');
    const down = Math.max(0, ...all.flatMap((x) => dataOf<'document'>(x.row).kind === 'folder' ? [x.deep] : [])); if (down && (folder ? await depthOf(db, folder) : 0) + down > DEEP) throw new Refused('cannot', 'That’s too many folders deep. Sixteen is the most.');
    for (const account of new Set(rows.flatMap((r) => dataOf<'document'>(r).file ? [r.owner] : []))) await known(c.env, { account });
    await notElsewhere(db, me, rows.flatMap((r) => dataOf<'document'>(r).file ?? [])); await borrow(c.env, me, rows.flatMap((r) => dataOf<'document'>(r).file ?? []), +c.now);
    const ids = new Map(rows.map((r) => [r.id, newId('itm')])), lines = await toDos(db, !mayRead(c.actor, 'task') ? [] : rows.flatMap((r) => dataOf<'document'>(r).kind === 'list' ? [r.id] : [])), called = b.name ?? `Copy of ${src.title || 'Untitled'}`, title = d.kind === 'file' ? fileName(called) : called.slice(0, 200);
    const items = rows.map((r): NewItem => {
      const { folder: was, ...x } = dataOf<'document'>(r), to = r.id === src.id ? folder : ids.get(was!), checks = [...x.checks ?? [], ...lines.get(r.id) ?? []].slice(0, 500);
      return { type: 'document', id: ids.get(r.id)!, title: r.id === src.id ? title : r.title, space: space === me ? 'me' : space, links: linksOf(r).flatMap((l) => ids.get(l) ?? (space === src.space ? l : [])), data: { ...x, ...(checks.length ? { checks } : {}), ...(to ? { folder: to } : {}) } } as NewItem;
    });
    const done = await makeAll(c, items, { file: true, fresh: true, one: true, say: `Copied “${clip(title, 80)}”${rows.length > 1 ? ` and ${what(rows.length - 1)}` : ''}` });
    const files = done.map((x) => x.row).filter((r) => dataOf<'document'>(r).file); if (files.length) await alike(db, rows.map((r) => [ids.get(r.id)!, r.id]), files).catch((e: unknown) => broke('inside', e));
    return { item: done[0]!.item, journal: done[0]!.journal, count: done.length };
  },
};
