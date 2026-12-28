// Files, kept in R2. They go up in parts, so that a big one can carry on where it stopped, and come back in ranges, so
// that a video can be skipped through. What's inside a file is never trusted: only kinds that can't do anything open in
// the browser, and everything else is handed over to be saved.
import { Refused, type Actor, type ItemData } from '@inflite/contract';
import { newId, spaceOf, together, type Handlers } from '@inflite/server';
import { kept, type Kept } from '../bytes.ts';
import { tended } from '../drive.ts';
import { broke, type Ctx, type Env } from '../env.ts';
import { readInside } from '../inside.ts';
import { alikeAs, arrived, cameAs, forgotten, named, sentAs } from '../left.ts';
import { begin, goOn, room, type Upload } from '../room.ts';
import { reaches } from '../spaces.ts';
import { canEdit, dataOf, find, make, toItem, write, type Done, type Row } from '../store.ts';
import { GaveUp, blanking, placesIn, type Blank } from '../placeless.ts';
import { going, known, letGo } from '../stored.ts';
import { clip } from './say.ts';
import { DAY } from './when.ts';

/** R2 wants every part but the last the same size, and at least 5 MB. */
export const PART = 8 * 1024 ** 2;
/** All of it is here already: one part, with nothing in it, and then `file.finish` answers with the file. */
const ALL_HERE = { part: 0, parts: 1 };
/** A file's name as text, on one line, with nothing in it that hides what it is or where it goes. */
export function fileName(s: string): string {
  const all = [...s.normalize('NFC').replace(/[\p{Cc}\p{Surrogate}\p{Zl}\p{Zp}]|(?![\u200c\u200d])\p{Cf}/gu, '').replace(/[/\\]/g, '-').replace(/\s+/g, ' ').trim().replace(/^\.+/, '')]; if (all.length <= 200) return all.join('') || 'File';
  const dot = all.lastIndexOf('.'), end = dot > 0 && all.length - dot <= 12 ? all.slice(dot) : []; return all.slice(0, 200 - end.length).join('') + end.join('');
}
const mimeOf = (s: string) => { const m = s.split(';')[0]!.trim().toLowerCase(); return /^[a-z0-9][\w.+-]{0,60}\/[a-z0-9][\w.+-]{0,100}$/.test(m) ? m : 'application/octet-stream'; };
/** What a file of each kind is usually called, the first being the one it's given. */
const ENDS = new Map(Object.entries({
  'application/pdf': 'pdf', 'text/plain': 'txt text log', 'text/csv': 'csv', 'text/markdown': 'md markdown', 'application/json': 'json', 'text/html': 'html htm', 'text/calendar': 'ics', 'text/vcard': 'vcf', 'application/rtf': 'rtf', 'application/epub+zip': 'epub', 'application/zip': 'zip', 'application/gpx+xml': 'gpx',
  'image/png': 'png', 'image/jpeg': 'jpg jpeg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif', 'image/heic': 'heic', 'image/heif': 'heif heic', 'image/tiff': 'tiff tif', 'image/bmp': 'bmp', 'image/svg+xml': 'svg',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a mp4', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg oga', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/flac': 'flac', 'audio/webm': 'webm', 'video/mp4': 'mp4 m4v', 'video/quicktime': 'mov qt', 'video/webm': 'webm', 'video/ogg': 'ogv ogg',
  'application/msword': 'doc', 'application/vnd.ms-excel': 'xls csv', 'application/vnd.ms-powerpoint': 'ppt', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.oasis.opendocument.text': 'odt', 'application/vnd.oasis.opendocument.spreadsheet': 'ods', 'application/vnd.oasis.opendocument.presentation': 'odp',
}).map(([m, e]) => [m, e.split(' ')])), ALL = new Set([...ENDS.values()].flat());
const endOf = (name: string) => /[^.]\.((?=\d*[a-z])[a-z\d]{1,8})$/i.exec(name)?.[1];
/** A file's name once it holds something else: the same, with the ending of what it holds now. `name` is what that was called, if it's known. */
export function retitled(title: string, was: string, now: string, name?: string): string {
  const end = endOf(title), old = end?.toLowerCase(), usual = ENDS.get(now), to = (name && endOf(name)?.toLowerCase()) ?? (was === now ? undefined : usual?.[0]);
  // (what follows the last dot in “To St.Ives” isn't an ending: it has to be one that's known, or all there is to say what it was)
  return !old || !to || to === old || usual?.includes(old) || (!ALL.has(old) && ENDS.has(was)) ? title : fileName(title.slice(0, -old.length) + to);
}
const SHOWN = new Set(['application/pdf', 'text/plain', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/heic', 'image/bmp', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm', 'audio/flac', 'video/mp4', 'video/webm', 'video/ogg', 'video/quicktime']);
/** The headers a stored file goes out with. */
export function headersFor(name: string, mime: string, etag: string): Headers {
  const type = mimeOf(mime), shown = SHOWN.has(type), clean = fileName(name), plain = clean.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\%;]/g, '_').trim() || 'file';
  return new Headers({
    'content-type': !shown ? 'application/octet-stream' : type === 'text/plain' ? 'text/plain; charset=utf-8' : type, 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin', 'referrer-policy': 'no-referrer',
    // (a browser won't show a PDF in a sandbox; it runs nothing of ours or as us in any case)
    'content-security-policy': `default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'${type === 'application/pdf' ? '' : '; sandbox'}`,
    'content-disposition': `${shown ? 'inline' : 'attachment'}; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(clean).replace(/['()*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
    // (asked again each time, so that someone who has left a space can't go on opening what's in it)
    'cache-control': 'private, no-cache', 'accept-ranges': 'bytes', etag,
  });
}
/** One range of a file: null when none was asked for in a way that counts, 'none' when it's past the end. */
export function rangeOf(h: string | undefined, size: number): { offset: number; length: number } | 'none' | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(h?.trim() ?? ''); if (!m || (!m[1] && !m[2])) return null; const a = Number(m[1]), b = Number(m[2]);
  if (!m[1]) return b === 0 || size === 0 ? 'none' : { offset: Math.max(0, size - b), length: Math.min(b, size) };
  if (a >= size) return 'none'; if (m[2] && b < a) return null; return { offset: a, length: (m[2] ? Math.min(b, size - 1) : size - 1) - a + 1 };
}
const matches = (h: string | undefined, etag: string) => !!h && (h.trim() === '*' || h.split(',').some((x) => x.trim().replace(/^W\//, '') === etag));
const lengthOf = (u: Upload, n: number) => n < u.parts ? PART : u.size - PART * (u.parts - 1);
const itemId = (upload: string) => `itm_${upload.slice(upload.indexOf('_') + 1)}`, keyOf = (upload: string) => `files/${upload.slice(upload.indexOf('_') + 1)}`;
async function mine(db: D1Database, actor: Actor, id: string): Promise<Upload> { const u = await db.prepare('SELECT * FROM uploads WHERE id = ?1 AND account = ?2').bind(id, actor.account).first<Upload>(); if (!u || !reaches(actor, u.space)) throw new Refused('not_found', 'That upload isn’t here any more. Start it again.'); return u; }
/** Its parts have been put together already, and it only has to be made a file here. */
const joined = async (env: Env, u: Pick<Upload, 'key' | 'size'>) => u.size > 0 && (await env.FILES.head(u.key))?.size === u.size;
/** Forgets an upload and everything stored for it, whether its parts are still apart or were joined already; unless it did become a file here. */
export async function drop(env: Env, u: Pick<Upload, 'id' | 'key' | 'upload'>) {
  if (u.upload) await env.FILES.resumeMultipartUpload(u.key, u.upload).abort().catch(() => { /* its parts were joined, or have gone already */ });
  await letGo(env, [u.key]); await together(env.DB, [forgotten(env.DB, itemId(u.id)), env.DB.prepare('DELETE FROM uploads WHERE id = ?1').bind(u.id)]);
}
/** Uploads nobody finished, a week on. */
async function sweep(env: Env, account: string, now: number) {
  const { results } = await env.DB.prepare('SELECT id, key, upload FROM uploads WHERE account = ?1 AND at < ?2 LIMIT 20').bind(account, now - 7 * DAY).all<Upload>();
  for (const u of results) await drop(env, u);
}

type Doc = ItemData['document'];
const GONE = 'That file isn’t here any more.';
/** A file whose bytes are kept here, that they may see. */
export async function opened(c: Pick<Ctx, 'env' | 'actor'>, id: string): Promise<{ row: Row; d: Doc & { file: string } }> {
  const row = await find(c.env.DB, c.actor, id), d = row.type === 'document' ? dataOf<'document'>(row) : null; if (d?.kind !== 'file') throw new Refused('not_found', GONE);
  if (!d.file) throw new Refused('not_found', 'InFlite doesn’t keep that file itself. Open it where it comes from.'); return { row, d: d as Doc & { file: string } };
}
/** One they may change as well. */
export async function theirs(c: Pick<Ctx, 'env' | 'actor'>, id: string) { const f = await opened(c, id); if (!await canEdit(c.env.DB, c.actor, f.row.space)) throw new Refused('not_allowed', 'You can look at this space, but not change it.'); return f; }
/** The entry that says how a file came by what it holds: when it was made, or given these bytes. Never another, as it's the one that would be undone. */
const cameBy = async (db: D1Database, item: string, key: string) => await db.prepare(`SELECT id FROM journal WHERE item = ?1 AND ${HELD('after')} = ?2 AND ${HELD('before')} IS NOT ?2 ORDER BY at DESC LIMIT 1`).bind(item, key).first<string>('id') ?? newId('jrn');
const HELD = (row: string) => `json_extract(json_extract(${row}, '$.data'), '$.file')`;
/** Gives a file other bytes, whose place at the same moment someone else may be taking: then both are kept, the last in use. Null: there's nothing to give them to. */
export async function given(c: Ctx, id: string, b: { key: string; mime: string; size: number }, title: (row: Row, was: Doc) => string, say: (title: string) => string): Promise<Done | null> {
  for (let turn = 0; ; turn++) {
    const f = await theirs(c, id).catch((e: unknown) => { if (e instanceof Refused) return null; throw e; }); if (!f) return null; const { row, d } = f, name = title(row, d);
    // (asked twice at once, and the other was first: there's nothing to change, or to say in the history)
    if (d.file === b.key) return { item: toItem(row, c.actor), row, journal: await cameBy(c.env.DB, row.id, b.key) };
    try { return await write(c, row, { ...row, title: name, data: JSON.stringify({ ...d, file: b.key, mime: b.mime, size: b.size } satisfies Doc) }, {}, say(name || 'Untitled')); }
    catch (e) { if (turn < 4 && e instanceof Refused && e.code === 'changed_elsewhere') continue; throw e; }
  }
}
/** Somewhere they may put things, and the folder there. */
export async function folderIn(c: Pick<Ctx, 'env' | 'actor'>, id: string, space?: string): Promise<Row> {
  const f = await find(c.env.DB, c.actor, id); if (f.type !== 'document' || dataOf<'document'>(f).kind !== 'folder') throw new Refused('bad_request', 'That isn’t a folder.', { field: 'folder' });
  if (space !== undefined && f.space !== space) throw new Refused('cannot', 'That folder is in another space.', { field: 'folder' }); return f;
}
/** What an upload has already become: told twice, or its last step was never written down. It's in use, or an earlier version by now. */
async function landed(c: Ctx, id: string, key: string): Promise<{ item: Done['item']; journal: string } | null> {
  // (a copy made since names the same bytes, so of those that do, it's the one that came first)
  const db = c.env.DB, r = await db.prepare(`SELECT i.id, i.owner, i.deleted, (SELECT who FROM stored WHERE key = ?1) AS who FROM (SELECT id FROM items WHERE type = 'document' AND json_extract(data, '$.file') = ?1 UNION SELECT item FROM versions WHERE key = ?1 UNION SELECT id FROM items WHERE id = ?2) f JOIN items i ON i.id = f.id ORDER BY i.id = ?2 DESC, i.created, i.n LIMIT 1`).bind(key, itemId(id)).first<{ id: string; owner: string; deleted: number | null; who: string | null }>();
  if (!r || r.deleted !== null || (r.who ? r.who : r.owner) !== c.actor.account) return null; const row = await find(db, c.actor, r.id).catch(() => null);
  return row && { item: toItem(row, c.actor), journal: await cameBy(db, row.id, key) };
}
/** Whether it did become a file, whatever's been done with that since: removed, replaced, or moved where they can't see it. Said, or whoever's sending it couldn't tell that from one that was refused and forgotten, and is still only on their device. */
const became = async (db: D1Database, id: string) => !!await db.prepare("SELECT 1 AS x FROM items WHERE id = ?1 UNION ALL SELECT 1 FROM items WHERE type = 'document' AND json_extract(data, '$.file') = ?2 UNION ALL SELECT 1 FROM versions WHERE key = ?2 LIMIT 1").bind(itemId(id), keyOf(id)).first();
/** Where in a file it says where it was taken: found once, and kept for a month. (Only where to look is kept, never what's there) */
async function places(c: Pick<Ctx, 'env' | 'now'>, key: string, held: Kept): Promise<Blank[]> {
  const db = c.env.DB, name = `places1:${key}${held.etag.endsWith('-d"') ? held.etag.slice(1, -1) : ''}`, now = +c.now, had = await db.prepare('SELECT value FROM cache WHERE key = ?1 AND until > ?2').bind(name, now).first<string>('value'), cannot = () => new Refused('cannot', 'InFlite couldn’t be sure this doesn’t say where it was taken, so only whoever added it can open it.'); if (had !== null) { const all = JSON.parse(had) as Blank[] | null; if (!all) throw cannot(); return all; }
  const all = await placesIn(async (offset, length) => { const b = await held.read({ offset, length }); if (!b) throw new Refused('not_found', GONE); return new Uint8Array(await new Response(b as ReadableStream<Uint8Array<ArrayBuffer>>).arrayBuffer()); }, held.size).catch((e: unknown) => { if (e instanceof GaveUp) return null; throw e; });
  await db.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = excluded.value, until = excluded.until').bind(name, JSON.stringify(all), now + 30 * DAY).run(); if (!all) throw cannot(); return all;
}
/** The bytes under a key, or the piece of them that was asked for. A photo or a film goes to anyone but whoever put it here without where it was taken: they were
 *  shown a picture, not told where someone lives. `owner`: whose it is, for one from before that was kept. */
export async function handed(c: Pick<Ctx, 'env' | 'actor' | 'now'> & { headers: Record<string, string> }, key: string, name: string, mime: string, owner: string): Promise<Response> {
  const gone = () => new Refused('not_found', GONE), [held, who] = await Promise.all([kept(c.env, key, c.actor.account), c.env.DB.prepare('SELECT who FROM stored WHERE key = ?1').bind(key).first<string>('who')]); if (!held) throw gone();
  const without = (who || owner) === c.actor.account ? [] : await places(c, key, held), etag = without.length ? held.etag.replace(/"$/, '-p"') : held.etag, h = headersFor(name, mime, etag), ask = c.headers;
  if (matches(ask['if-none-match'], etag)) return new Response(null, { status: 304, headers: h });
  const range = ask['if-range'] && ask['if-range'].trim() !== etag ? null : rangeOf(ask.range, held.size);
  if (range === 'none') { h.set('content-range', `bytes */${held.size}`); h.delete('content-disposition'); return new Response(null, { status: 416, headers: h }); }
  const body = await held.read(range ?? undefined); if (!body) throw gone();
  const from = range?.offset ?? 0, length = range ? range.length : held.size, here = without.filter(([at, n]) => at < from + length && at + n > from);
  h.set('content-length', String(length)); if (range) h.set('content-range', `bytes ${range.offset}-${range.offset + range.length - 1}/${held.size}`);
  return new Response(here.length ? body.pipeThrough(blanking(from, here)).pipeThrough(new FixedLengthStream(length)) : body, { status: range ? 206 : 200, headers: h });
}

export const fileViews: Pick<Handlers<'core', Env>, 'file.start' | 'file.part' | 'file.finish' | 'file.get'> = {
  async 'file.start'(c) {
    // (`from` is for InFlite's own page on a device. What came of one may be somewhere an app wasn't given, so to that it says nothing)
    const { size } = c.body, from = c.actor.spaces === undefined && c.body.from || null, db = c.env.DB, type = mimeOf(c.body.mime), me = c.actor.account, now = +c.now, parts = Math.max(1, Math.ceil(size / PART)), was = from ? await sentAs(db, me, from) : null;
    // (here already: there's nothing to send, and `file.finish` answers with it)
    if (was?.item) { if (!await find(db, c.actor, was.item, { gone: true }).catch(() => null)) throw new Refused('already_done', 'That file came here before, and is somewhere you can’t open any more.'); return { upload: was.upload, ...ALL_HERE }; }
    // (one from there is a file of its own if it can't take the other's place, and goes to the top if its folder has gone since, or is where others are by now: it would never be sent otherwise)
    const rather = (e: unknown) => { if (from && e instanceof Refused) return null; throw e; }, over = c.body.replaces ? await theirs(c, c.body.replaces).catch(rather) : null, space = over?.row.space ?? spaceOf(c.actor, c.body.space);
    if (over) await known(c.env, { item: over.row.id }); else if (!await canEdit(db, c.actor, space)) throw new Refused('not_allowed', 'You can look at this space, but not change it.');
    const folder = over ? over.d.folder ?? null : c.body.folder ? await folderIn(c, c.body.folder, space).then((f) => f.id, rather) : null, name = over ? retitled(over.row.title, over.d.mime ?? '', type, c.body.name) : fileName(c.body.name);
    // (begun before, and its answer lost: the same one goes on, to where it's to go now, unless it's joined already and only has to be finished, or has stood too long)
    const goingOn = async () => { const b = was && await db.prepare('SELECT * FROM uploads WHERE id = ?1').bind(was.upload).first<Upload>(); if (!b) return null; if (b.size === size) { await db.prepare('UPDATE uploads SET space = ?2, folder = ?3, name = ?4, replaces = ?5 WHERE id = ?1').bind(b.id, space, folder, name, over?.row.id ?? null).run(); if (await joined(c.env, b)) return { upload: b.id, ...ALL_HERE }; if (b.at > now - DAY) return { upload: b.id, part: PART, parts }; } await drop(c.env, b); return null; }, begun = await goingOn(); if (begun) return begun;
    if ((await db.prepare('SELECT count(*) AS n FROM uploads WHERE account = ?1 AND at > ?2').bind(me, now - DAY).first<number>('n'))! >= 200) throw new Refused('slow_down', 'Too many files are part way up. Let some finish first.', { retry: 600 });
    const owner = over?.row.owner ?? me; await room(c.env, owner, me, size, now);
    // (its key is made from its own name, so that one that's been put in place can be found again by it. One from there has the same name each time, and a key that's been let go of is never used again: what it became is in `carried`)
    const id = was?.upload ?? newId('upl'), key = was ? keyOf(newId('f')) : keyOf(id), upload = size ? (await c.env.FILES.createMultipartUpload(key, { httpMetadata: { contentType: type } })).uploadId : '';
    const u: Upload = { id, account: me, space, folder, name, mime: type, size, key, upload, parts, at: now, replaces: over?.row.id ?? null };
    if (from) await named(db, me, from, itemId(id), size, now).run();
    if (!await begin(c.env, u, owner)) { if (upload) await c.env.FILES.resumeMultipartUpload(key, upload).abort().catch(() => {}); const other = await goingOn(); if (other) return other; await room(c.env, owner, me, size, now); throw new Refused('busy'); }
    c.later(sweep(c.env, me, now)); return { upload: id, part: PART, parts };
  },
  async 'file.part'(c) {
    const u = await mine(c.env.DB, c.actor, c.params.id).catch(async (e: unknown) => { if (c.actor.spaces === undefined && await cameAs(c.env.DB, c.mine, itemId(c.params.id))) return null; throw e; }), n = c.params.n;
    if (!u || (!c.raw || c.headers['content-length'] === '0') && await joined(c.env, u)) return { etag: 'here' }; if (n > u.parts) throw new Refused('bad_request', `This file has ${u.parts} ${u.parts === 1 ? 'part' : 'parts'}.`, { field: 'n' }); if (!u.size) return { etag: 'empty' }; await goOn(c.env, u, +c.now);
    const length = lengthOf(u, n), said = c.headers['content-length']; if (!c.raw || (said !== undefined && Number(said) !== length)) throw new Refused('bad_request', `Part ${n} should be ${length.toLocaleString('en-GB')} bytes.`);
    // (R2 has to know how long a stream is before it starts; one that turns out longer or shorter fails here)
    const sized = new FixedLengthStream(length); c.raw.pipeTo(sized.writable).catch(() => { /* told by the upload, below */ });
    try { return { etag: (await c.env.FILES.resumeMultipartUpload(u.key, u.upload).uploadPart(n, sized.readable)).etag }; }
    catch (e) {
      // (joined while this was on its way, by a finish whose answer never came)
      if (await joined(c.env, u)) return { etag: 'here' }; if (/FixedLengthStream/.test(String((e as Error).message))) throw new Refused('bad_request', `Part ${n} didn’t arrive whole. Send it again.`); if (/no ?such ?upload|does not exist/i.test(String((e as Error).message))) throw new Refused('not_found', 'That upload isn’t here any more. Start it again.'); throw e;
    }
  },
  async 'file.finish'(c) {
    const db = c.env.DB, id = itemId(c.params.id), u = await mine(db, c.actor, c.params.id).catch((e: unknown) => { if (e instanceof Refused) return null; throw e; }), forget = (r: Pick<Row, 'id' | 'version'>, ...more: D1PreparedStatement[]) => together(db, [arrived(db, c.mine, id, r), db.prepare('DELETE FROM uploads WHERE id = ?1').bind(c.params.id), ...more]), madeBy = async (r: Row) => await db.prepare("SELECT id FROM journal WHERE item = ?1 AND did = 'made' ORDER BY at LIMIT 1").bind(r.id).first<string>('id') ?? newId('jrn');
    // (finished already, and the answer was lost on its way back: it's the same file)
    const sent = !u && await cameAs(db, c.mine, id), r = sent ? await find(db, c.actor, sent, { gone: true }).catch(() => null) : null; if (r) return { item: toItem(r, c.actor), journal: await madeBy(r) };
    const had = await landed(c, c.params.id, u?.key ?? keyOf(c.params.id)); if (had) { if (u) await forget(had.item); return had; }
    if (!u) throw new Refused('not_found', 'That upload isn’t here any more. Start it again.', c.actor.spaces === undefined && await became(db, c.params.id) ? { field: 'landed' } : {});
    const over = u.replaces && await theirs(c, u.replaces).catch((e: unknown) => { if (e instanceof Refused) return null; throw e; });
    if (!over && !await canEdit(db, c.actor, u.space)) { await drop(c.env, u); throw new Refused('not_allowed', 'You can’t add to that space any more, so the file wasn’t kept.'); }
    await goOn(c.env, u, +c.now);
    if (!u.size) await c.env.FILES.put(u.key, new Uint8Array(0), { httpMetadata: { contentType: u.mime } });
    else if (!await c.env.FILES.head(u.key)) {
      if (c.body.etags.length !== u.parts) throw new Refused('bad_request', `${c.body.etags.length} of ${u.parts} parts are up.`, { field: 'etags' });
      try { await c.env.FILES.resumeMultipartUpload(u.key, u.upload).complete(c.body.etags.map((etag, i) => ({ partNumber: i + 1, etag }))); }
      catch (e) { if (!await c.env.FILES.head(u.key)) { broke('file.finish', e); throw new Refused('cannot', 'Some of that file didn’t arrive. Send it again.'); } /* told twice at once: the other has joined them */ }
    }
    if ((await c.env.FILES.head(u.key))?.size !== u.size) { await drop(c.env, u); throw new Refused('cannot', 'That file isn’t the size it said it was. Send it again.'); }
    const put = over && await given(c, u.replaces!, u, (r, was) => retitled(r.title, was.mime ?? '', u.mime, u.name), (t) => `Replaced “${clip(t, 80)}”`); if (put) { await forget(put.item); c.later(tended(c.env, put.row.owner)); return { item: put.item, journal: put.journal }; }
    // (what it was to replace has gone, or gone where they can't change it: it's a file of its own, and isn't lost)
    if (over && !await canEdit(db, c.actor, u.space)) { await drop(c.env, u); throw new Refused('not_allowed', 'You can’t add to that space any more, so the file wasn’t kept.'); }
    // (and it's theirs now, not whoever's that was, so it's their own room it has to have. Refused, it's kept, and can land once there is some)
    if (u.replaces) { await db.prepare('UPDATE uploads SET replaces = NULL, at = 0 WHERE id = ?1').bind(u.id).run(); await goOn(c.env, { ...u, replaces: null, at: 0 }, +c.now); }
    const folder = u.folder && await folderIn(c, u.folder, u.space).then(() => true, () => false) ? u.folder : null;
    // (come from there already: that's the file, and these bytes aren't needed)
    const same = u.replaces ? null : await alikeAs(c.env, c.mine, id, u, folder), as = same && await find(db, c.actor, same).catch(() => null); if (as) { await forget(as, ...going(db, [u.key], +c.now)); await letGo(c.env, [u.key], +c.now); return { item: toItem(as, c.actor), journal: await madeBy(as) }; }
    const { item, journal, row } = await make(c, { type: 'document', id, title: u.name, space: u.space === c.actor.account ? 'me' : u.space, data: { kind: 'file', file: u.key, mime: u.mime, size: u.size, ...(folder ? { folder } : {}) } }, { file: true });
    await forget(item); c.later(readInside(c.env, row).then(() => tended(c.env, row.owner))); return { item, journal };
  },
  async 'file.get'(c) { const { row, d } = await opened(c, c.params.id); return handed(c, d.file, row.title, d.mime ?? '', row.owner); },
};
