// Files, kept in R2. They go up in parts, so that a big one can carry on where it stopped, and come back in ranges, so
// that a video can be skipped through. What's inside a file is never trusted: only kinds that can't do anything open in
// the browser, and everything else is handed over to be saved.
import { Refused, type Actor } from '@inflite/contract';
import { newId, notYet, spaceOf, type Handlers } from '@inflite/server';
import { broke, type Env } from '../env.ts';
import { canEdit, dataOf, find, make, toItem } from '../store.ts';
import { DAY } from './when.ts';

/** R2 wants every part but the last the same size, and at least 5 MB. */
export const PART = 8 * 1024 ** 2;
interface Upload { id: string; account: string; space: string; folder: string | null; name: string; mime: string; size: number; key: string; upload: string; parts: number; at: number }
/** A file's name as text, on one line, with nothing in it that hides what it is or where it goes. */
export function fileName(s: string): string {
  const all = [...s.normalize('NFC').replace(/[\p{Cc}\p{Surrogate}\p{Zl}\p{Zp}]|(?![\u200c\u200d])\p{Cf}/gu, '').replace(/[/\\]/g, '-').replace(/\s+/g, ' ').trim().replace(/^\.+/, '')]; if (all.length <= 200) return all.join('') || 'File';
  const dot = all.lastIndexOf('.'), end = dot > 0 && all.length - dot <= 12 ? all.slice(dot) : []; return all.slice(0, 200 - end.length).join('') + end.join('');
}
const mimeOf = (s: string) => { const m = s.split(';')[0]!.trim().toLowerCase(); return /^[a-z0-9][\w.+-]{0,60}\/[a-z0-9][\w.+-]{0,100}$/.test(m) ? m : 'application/octet-stream'; };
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
const itemId = (upload: string) => `itm_${upload.slice(upload.indexOf('_') + 1)}`;
async function mine(db: D1Database, actor: Actor, id: string): Promise<Upload> { const u = await db.prepare('SELECT * FROM uploads WHERE id = ?1 AND account = ?2').bind(id, actor.account).first<Upload>(); if (!u) throw new Refused('not_found', 'That upload isn’t here any more. Start it again.'); return u; }
/** Forgets an upload and everything stored for it, whether its parts are still apart or were joined already; unless it did become a file here. */
export async function drop(env: Env, u: Pick<Upload, 'id' | 'key' | 'upload'>) {
  if (!await env.DB.prepare('SELECT 1 AS x FROM items WHERE id = ?1').bind(itemId(u.id)).first()) { if (u.upload) await env.FILES.resumeMultipartUpload(u.key, u.upload).abort().catch(() => {}); await env.FILES.delete(u.key); }
  await env.DB.prepare('DELETE FROM uploads WHERE id = ?1').bind(u.id).run();
}
/** Uploads nobody finished, a week on. */
async function sweep(env: Env, account: string, now: number) {
  const { results } = await env.DB.prepare('SELECT id, key, upload FROM uploads WHERE account = ?1 AND at < ?2 LIMIT 20').bind(account, now - 7 * DAY).all<Upload>();
  for (const u of results) await drop(env, u);
}

export const fileViews: Pick<Handlers<'core', Env>, 'file.start' | 'file.part' | 'file.finish' | 'file.get'> = {
  async 'file.start'(c) {
    // (refused rather than kept as a second file: 2.1-21 builds `replaces`, and 2.5-09 builds `from`)
    if (c.body.replaces || c.body.from) return notYet();
    const { name, size, mime, folder } = c.body, db = c.env.DB, space = spaceOf(c.actor, c.body.space); if (!await canEdit(db, c.actor, space)) throw new Refused('not_allowed', 'You can look at this space, but not change it.');
    if (folder) { const f = await find(db, c.actor, folder); if (f.type !== 'document' || dataOf<'document'>(f).kind !== 'folder') throw new Refused('bad_request', 'That isn’t a folder.', { field: 'folder' }); if (f.space !== space) throw new Refused('cannot', 'That folder is in another space.', { field: 'folder' }); }
    if ((await db.prepare('SELECT count(*) AS n FROM uploads WHERE account = ?1 AND at > ?2').bind(c.actor.account, +c.now - DAY).first<number>('n'))! >= 200) throw new Refused('slow_down', 'Too many files are part way up. Let some finish first.', { retry: 600 });
    const id = newId('upl'), key = `files/${newId('f').slice(2)}`, parts = Math.max(1, Math.ceil(size / PART)), type = mimeOf(mime), upload = size ? (await c.env.FILES.createMultipartUpload(key, { httpMetadata: { contentType: type } })).uploadId : '';
    await db.prepare('INSERT INTO uploads (id, account, space, folder, name, mime, size, key, upload, parts, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)').bind(id, c.actor.account, space, folder ?? null, fileName(name), type, size, key, upload, parts, +c.now).run();
    c.later(sweep(c.env, c.actor.account, +c.now)); return { upload: id, part: PART, parts };
  },
  async 'file.part'(c) {
    const u = await mine(c.env.DB, c.actor, c.params.id), n = c.params.n; if (n > u.parts) throw new Refused('bad_request', `This file has ${u.parts} ${u.parts === 1 ? 'part' : 'parts'}.`, { field: 'n' }); if (!u.size) return { etag: 'empty' };
    const length = lengthOf(u, n), said = c.headers['content-length']; if (!c.raw || (said !== undefined && Number(said) !== length)) throw new Refused('bad_request', `Part ${n} should be ${length.toLocaleString('en-GB')} bytes.`);
    // (R2 has to know how long a stream is before it starts; one that turns out longer or shorter fails here)
    const sized = new FixedLengthStream(length); c.raw.pipeTo(sized.writable).catch(() => { /* told by the upload, below */ });
    try { return { etag: (await c.env.FILES.resumeMultipartUpload(u.key, u.upload).uploadPart(n, sized.readable)).etag }; }
    catch (e) { if (/FixedLengthStream/.test(String((e as Error).message))) throw new Refused('bad_request', `Part ${n} didn’t arrive whole. Send it again.`); if (/no ?such ?upload|does not exist/i.test(String((e as Error).message))) throw new Refused('not_found', 'That upload isn’t here any more. Start it again.'); throw e; }
  },
  async 'file.finish'(c) {
    const db = c.env.DB, id = itemId(c.params.id);
    const u = await mine(db, c.actor, c.params.id).catch((e: unknown) => { if (e instanceof Refused) return null; throw e; });
    // (finished already, and the answer was lost on its way back: it's the same file)
    if (!u) { const r = await find(db, c.actor, id).catch(() => { throw new Refused('not_found', 'That upload isn’t here any more. Start it again.'); }), j = await db.prepare("SELECT id FROM journal WHERE item = ?1 AND did = 'made' ORDER BY at LIMIT 1").bind(id).first<string>('id'); if (r.owner !== c.actor.account) throw new Refused('not_found'); return { item: toItem(r, c.actor), journal: j ?? newId('jrn') }; }
    if (!await canEdit(db, c.actor, u.space)) { await drop(c.env, u); throw new Refused('not_allowed', 'You can’t add to that space any more, so the file wasn’t kept.'); }
    if (!u.size) await c.env.FILES.put(u.key, new Uint8Array(0), { httpMetadata: { contentType: u.mime } });
    else if (!await c.env.FILES.head(u.key)) {
      if (c.body.etags.length !== u.parts) throw new Refused('bad_request', `${c.body.etags.length} of ${u.parts} parts are up.`, { field: 'etags' });
      try { await c.env.FILES.resumeMultipartUpload(u.key, u.upload).complete(c.body.etags.map((etag, i) => ({ partNumber: i + 1, etag }))); }
      catch (e) { broke('file.finish', e); throw new Refused('cannot', 'Some of that file didn’t arrive. Send it again.'); }
    }
    if ((await c.env.FILES.head(u.key))?.size !== u.size) { await drop(c.env, u); throw new Refused('cannot', 'That file isn’t the size it said it was. Send it again.'); }
    const folder = u.folder && await find(db, c.actor, u.folder).then((f) => f.space === u.space, () => false) ? u.folder : null;
    const { item, journal } = await make(c, { type: 'document', id, title: u.name, space: u.space === c.actor.account ? 'me' : u.space, data: { kind: 'file', file: u.key, mime: u.mime, size: u.size, ...(folder ? { folder } : {}) } }, { file: true });
    await db.prepare('DELETE FROM uploads WHERE id = ?1').bind(u.id).run(); return { item, journal };
  },
  async 'file.get'(c) {
    const r = await find(c.env.DB, c.actor, c.params.id), d = r.type === 'document' ? dataOf<'document'>(r) : null, gone = () => new Refused('not_found', 'That file isn’t here any more.'); if (!d?.file || d.kind !== 'file') throw gone();
    const head = await c.env.FILES.head(d.file); if (!head) throw gone(); const h = headersFor(r.title, d.mime ?? '', head.httpEtag), ask = c.headers;
    if (matches(ask['if-none-match'], head.httpEtag)) return new Response(null, { status: 304, headers: h });
    const range = ask['if-range'] && ask['if-range'].trim() !== head.httpEtag ? null : rangeOf(ask.range, head.size);
    if (range === 'none') { h.set('content-range', `bytes */${head.size}`); h.delete('content-disposition'); return new Response(null, { status: 416, headers: h }); }
    // (exactly what was looked at a moment ago, or nothing)
    const o = await c.env.FILES.get(d.file, { ...(range ? { range } : {}), onlyIf: { etagMatches: head.etag } }); if (!o || !('body' in o)) throw gone();
    h.set('content-length', String(range ? range.length : head.size)); if (range) h.set('content-range', `bytes ${range.offset}-${range.offset + range.length - 1}/${head.size}`);
    return new Response(o.body, { status: range ? 206 : 200, headers: h });
  },
};
