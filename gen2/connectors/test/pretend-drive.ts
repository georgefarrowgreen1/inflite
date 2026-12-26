// A Google Drive that isn't: its sign-in, files, folders, uploads in pieces, bin, changes and room, as far as InFlite uses
// them. Used by the tests of the connector, of live and core together, and of the screens.
import { createHash } from 'node:crypto';

export interface Kept { id: string; name: string; mimeType: string; parents: string[]; bytes: Uint8Array; trashed: boolean }
const json = (v: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', ...headers } });
const md5 = (b: Uint8Array) => createHash('md5').update(b).digest('hex'), FOLDER = 'application/vnd.google-apps.folder', SCOPE = 'https://www.googleapis.com/auth/drive.file';
export function pretendDrive(o: { who?: string; limit?: number; lasts?: number; page?: number } = {}) {
  const files = new Map<string, Kept>(), uploads = new Map<string, { name: string; mimeType: string; parents: string[]; size: number; got: Uint8Array; done?: string }>(), changes: string[] = [], asked: { method: string; path: string; range: string | null }[] = [];
  let n = 0, tokens = 0, good = new Set<string>();
  const d = {
    files, uploads, asked, who: o.who ?? 'ada@example.com', limit: o.limit ?? 15e9, scope: SCOPE, used: 6.2e9, /** what a person does on its sign-in page */ revoked: 0, refresh: true, /** answers with this instead, once each */ trouble: [] as ((path: string, method: string) => Response | null)[], /** says it kept something else */ garble: false,
    of: (name: string) => [...files.values()].find((f) => f.name === name), names: (parent?: string) => [...files.values()].filter((f) => !f.trashed && f.mimeType !== FOLDER && (!parent || f.parents.includes(files.get(parent)?.id ?? parent))).map((f) => f.name).sort(),
    text: (id: string) => new TextDecoder().decode(files.get(id)!.bytes), touch: (id: string) => { changes.push(id); },
    /** by their own hand */ trash(id: string) { files.get(id)!.trashed = true; changes.push(id); }, erase(id: string) { files.delete(id); changes.push(id); }, edit(id: string, v: string) { files.get(id)!.bytes = new TextEncoder().encode(v); changes.push(id); }, signOut() { good = new Set(); d.refresh = false; },
    full: () => d.used + [...files.values()].reduce((s, f) => s + f.bytes.length, 0),
    async answer(url: string, init: RequestInit): Promise<Response> {
      const u = new URL(url), method = init.method ?? 'GET', h = new Headers(init.headers), path = u.pathname; asked.push({ method, path: path + u.search, range: h.get('content-range') ?? h.get('range') });
      for (const t of d.trouble) { const r = t(path, method); if (r) { d.trouble.splice(d.trouble.indexOf(t), 1); return r; } }
      if (u.host === 'oauth2.googleapis.com') {
        if (path === '/revoke') { d.revoked++; good = new Set(); return new Response(''); }
        const b = new URLSearchParams(init.body as string); if (b.get('grant_type') === 'refresh_token' ? !d.refresh || b.get('refresh_token') !== 'keep' : b.get('code') !== 'c0de') return json({ error: 'invalid_grant' }, 400);
        d.refresh = true; const t = `t${++tokens}`; good.add(t); return json({ access_token: t, expires_in: o.lasts ?? 3600, scope: d.scope, ...b.get('grant_type') === 'refresh_token' ? {} : { refresh_token: 'keep' } });
      }
      if (u.host !== 'www.googleapis.com') return new Response('', { status: 404 }); if (!good.has((h.get('authorization') ?? '').slice(7))) return json({ error: { code: 401 } }, 401);
      const told = (f: Kept) => ({ id: f.id, name: f.name, mimeType: f.mimeType, parents: f.parents, trashed: f.trashed, ...f.mimeType === FOLDER ? {} : { size: String(f.bytes.length), md5Checksum: d.garble ? 'f'.repeat(32) : md5(f.bytes) } });
      if (path === '/upload/drive/v3/files') {
        const up = u.searchParams.get('upload_id');
        if (!up) { const m = JSON.parse(init.body as string) as { name: string; mimeType: string; parents: string[] }, size = Number(h.get('x-upload-content-length')); if (d.full() + size > d.limit) return json({ error: { errors: [{ reason: 'storageQuotaExceeded' }] } }, 403); if (!files.has(m.parents[0]!)) return json({}, 404); const id = `up${++n}`; uploads.set(id, { ...m, size, got: new Uint8Array(0) }); return new Response('', { headers: { location: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=${id}` } }); }
        const it = uploads.get(up); if (!it) return new Response('', { status: 404 }); if (it.done) return json(told(files.get(it.done)!));
        const [, from, to] = /^bytes (\d+)-(\d+)\/\d+$/.exec(h.get('content-range')!) ?? [];
        if (from !== undefined) { const b = new Uint8Array(await new Response(init.body).arrayBuffer()); if (Number(from) !== it.got.length || Number(to) + 1 - Number(from) !== b.length || (Number(to) + 1 < it.size && b.length % (256 * 1024))) return new Response('', { status: 400 }); it.got = new Uint8Array([...it.got, ...b]); }
        if (it.got.length < it.size) return new Response(null, { status: 308, headers: it.got.length ? { range: `bytes=0-${it.got.length - 1}` } : {} });
        const f: Kept = { id: `file${++n}`, name: it.name, mimeType: it.mimeType, parents: it.parents, bytes: it.got, trashed: false }; files.set(f.id, f); it.done = f.id; changes.push(f.id); return json(told(f));
      }
      if (path.endsWith('/about')) return json({ user: { emailAddress: d.who }, storageQuota: { limit: String(d.limit), usage: String(d.full()) } });
      if (path.endsWith('/startPageToken')) return json({ startPageToken: String(changes.length) });
      if (path.endsWith('/changes')) { const at = Number(u.searchParams.get('pageToken')), some = changes.slice(at, at + 100), end = at + some.length; return json({ changes: some.map((id) => files.has(id) ? { fileId: id, removed: false, file: told(files.get(id)!) } : { fileId: id, removed: true }), ...end < changes.length ? { nextPageToken: String(end) } : { newStartPageToken: String(end) } }); }
      if (path === '/drive/v3/files' && method === 'GET') { const at = Number(u.searchParams.get('pageToken') ?? 0), all = [...files.values()], many = o.page ?? 500; return json({ files: all.slice(at, at + many).map(told), ...at + many < all.length ? { nextPageToken: String(at + many) } : {} }); }
      if (path === '/drive/v3/files' && method === 'POST') { const m = JSON.parse(init.body as string) as Kept, id = `folder${++n}`; files.set(id, { id, name: m.name, mimeType: m.mimeType, parents: m.parents ?? ['root'], bytes: new Uint8Array(0), trashed: false }); return json({ id }); }
      const f = files.get(decodeURIComponent(path.split('/').at(-1)!)); if (!f) return json({ error: { code: 404 } }, 404);
      if (method === 'PATCH') { const m = JSON.parse(init.body as string) as Partial<Kept>; if (m.name !== undefined) f.name = m.name; if (m.trashed !== undefined) f.trashed = m.trashed; const add = u.searchParams.get('addParents'); if (add) f.parents = [add]; changes.push(f.id); return json(told(f)); }
      if (u.searchParams.get('alt') === 'media') { const r = /^bytes=(\d+)-(\d*)$/.exec(h.get('range') ?? ''); if (!r) return new Response(f.bytes as Uint8Array<ArrayBuffer>, { headers: { 'content-length': String(f.bytes.length) } }); if (Number(r[1]) >= f.bytes.length) return new Response('', { status: 416 }); const b = f.bytes.slice(Number(r[1]), r[2] ? Number(r[2]) + 1 : undefined); return new Response(b as Uint8Array<ArrayBuffer>, { status: 206, headers: { 'content-range': `bytes ${r[1]}-${Number(r[1]) + b.length - 1}/${f.bytes.length}` } }); }
      return json(told(f));
    },
  };
  return d;
}
