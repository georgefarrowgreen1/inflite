// Someone's own Google Drive, as somewhere for InFlite to keep their files. It can see only what it puts there itself
// (the drive.file scope): everything else in their Drive is out of its reach. What to keep there, and when, is core's to
// say (services/core/src/drive.ts); this is only how each of those things is asked of Google.
import { NoRoom, SignedOut, TryLater, connector, oauth, type Api, type InStore, type Seen } from '@inflite/contract';
import { json } from './lib/json.ts';

interface File { id: string; size?: string; md5Checksum?: string; trashed?: boolean; parents?: string[] }
const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3/files', FOLDER = 'application/vnd.google-apps.folder', at = (file: string) => `${API}/files/${encodeURIComponent(file)}`;
const kept = (f: File): InStore => { if (!f.id || !f.md5Checksum) throw new TryLater(300, 'it didn’t say what it kept'); return { file: f.id, md5: f.md5Checksum, size: Number(f.size) }; };
/** What a no means, when it isn't about signing in or waiting. */
async function no(r: Response): Promise<never> {
  const said = (await r.text().catch(() => '')).slice(0, 4000);
  if (/storageQuotaExceeded|teamDriveFileLimitExceeded|activeItemCreationLimitExceeded/.test(said)) throw new NoRoom();
  if (r.status === 401 || r.status === 403 && /insufficient(?!FilePermissions)|authError|ACCESS_TOKEN_SCOPE/i.test(said)) throw new SignedOut();
  if (r.status >= 500 || r.status === 408 || r.status === 429 || r.status === 403 && /rate.?limit|quota/i.test(said)) throw new TryLater(r.status === 403 ? 120 : 300, `it answered ${r.status}`);
  throw Object.assign(new Error(`answered ${r.status}`), { status: r.status });
}
/** How a piece went: all of it's there, or how much of it is. Null: it has forgotten this upload. */
async function sofar(r: Response): Promise<{ at: number } | InStore | null> {
  if (r.status === 308) { r.body?.cancel().catch(() => {}); return { at: Number(/^bytes=0-(\d+)$/.exec(r.headers.get('range') ?? '')?.[1] ?? -1) + 1 }; }
  if (r.ok) return kept(await r.json() as File); if (r.status === 404 || r.status === 410) { r.body?.cancel().catch(() => {}); return null; } return no(r);
}
const look = async (api: Api, file: string) => { const r = await json<File>(api, `${at(file)}?fields=id,trashed,parents,md5Checksum,size`, { take: [404] }); return r.status === 404 ? null : r.body; };
const now = (f: File): Seen => ({ file: f.id, ...f.trashed ? { trashed: true } : {}, ...f.md5Checksum ? { md5: f.md5Checksum, size: Number(f.size) } : {} }), ALL = 'all ';

export default connector({
  id: 'google-drive', name: 'Google Drive', kind: 'files', gives: 'Keeps your files in your own Drive', label: 'Google Drive',
  // (asked which account each time, and for leave each time: without that Google gives nothing to stay signed in with)
  signIn: oauth({ authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revoke: 'https://oauth2.googleapis.com/revoke', scopes: ['https://www.googleapis.com/auth/drive.file'], id: 'GOOGLE_ID', secret: 'GOOGLE_SECRET', extra: { access_type: 'offline', prompt: 'consent select_account' } }),
  reads: [], hosts: ['www.googleapis.com'], every: 30,
  who: async ({ api }) => (await json<{ user?: { emailAddress?: string } }>(api, `${API}/about?fields=user(emailAddress)`)).body.user?.emailAddress ?? 'Google Drive',
  store: {
    async folder({ api, had, name, within }) {
      if (had) { const f = await look(api, had); if (f && !f.trashed) return had; }
      return (await json<File>(api, `${API}/files?fields=id`, { method: 'POST', body: { name, mimeType: FOLDER, ...within ? { parents: [within] } : {} } })).body.id;
    },
    async begin({ api, folder, name, mime, size }) {
      const r = await api.fetch(`${UP}?uploadType=resumable&fields=id,size,md5Checksum`, { method: 'POST', headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': mime, 'x-upload-content-length': String(size) }, body: JSON.stringify({ name, mimeType: mime, parents: [folder] }) });
      if (!r.ok) return no(r); r.body?.cancel().catch(() => {}); const to = r.headers.get('location'); if (!to) throw new TryLater(300, 'it didn’t say where to send it'); return to;
    },
    send: async ({ api, to, from, size, bytes }) => sofar(await api.fetch(to, { method: 'PUT', redirect: 'manual', headers: { 'content-range': `bytes ${from}-${from + bytes.byteLength - 1}/${size}` }, body: bytes })),
    at: async ({ api, to, size }) => sofar(await api.fetch(to, { method: 'PUT', redirect: 'manual', headers: { 'content-range': `bytes */${size}` } })),
    async look({ api, file }) { const f = await look(api, file); return f && now(f); },
    async read({ api, file, from, size }) {
      const r = await api.fetch(`${at(file)}?alt=media`, { headers: from === undefined ? {} : { range: `bytes=${from}-${size === undefined ? '' : from + size - 1}` } });
      if (r.status === 404) { r.body?.cancel().catch(() => {}); return null; } if (!r.ok) return no(r);
      // (all of it, when a piece was asked for, would be put together wrongly)
      if (from && r.status !== 206) { r.body?.cancel().catch(() => {}); throw new TryLater(60, 'it sent more than was asked for'); } return r;
    },
    async put({ api, file, name, folder, other }) {
      const f = await look(api, file); if (!f) return false;
      // (somewhere they've put it themselves is where it stays)
      const from = f.parents ?? [], moves = !from.includes(folder) && (f.trashed || !!other && from.includes(other));
      await json(api, `${at(file)}?fields=id${moves ? `&addParents=${encodeURIComponent(folder)}${from.length ? `&removeParents=${from.map(encodeURIComponent).join(',')}` : ''}` : ''}`, { method: 'PATCH', body: { name, trashed: false } }); return true;
    },
    async bin({ api, file }) { await json(api, `${at(file)}?fields=id`, { method: 'PATCH', body: { trashed: true }, take: [404] }); },
    async room({ api }) { const q = (await json<{ storageQuota?: { limit?: string; usage?: string } }>(api, `${API}/about?fields=storageQuota(limit,usage)`)).body.storageQuota; return q?.usage === undefined ? null : { used: Number(q.usage), most: q.limit === undefined ? null : Number(q.limit) }; },
    async changes({ api, since }) {
      // (nothing to go from: first where its list of changes has got to, then a page at a time all that InFlite has there, so that what was done while it wasn't looking is known)
      const afresh = async () => ({ changes: [], next: `${ALL}${(await json<{ startPageToken: string }>(api, `${API}/changes/startPageToken`)).body.startPageToken} `, more: true }); if (!since) return afresh();
      if (since.startsWith(ALL)) {
        const [from = '', page = ''] = since.slice(ALL.length).split(' '), r = await json<{ files?: File[]; nextPageToken?: string }>(api, `${API}/files?pageSize=500&fields=nextPageToken,files(id,trashed,md5Checksum,size)${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, page ? { take: [400, 404, 410] } : {});
        if (r.status >= 300) return { changes: [], next: `${ALL}${from} `, more: true }; const { files = [], nextPageToken: then } = r.body;
        return { changes: files.filter((f) => f.md5Checksum).map(now), next: then ? `${ALL}${from} ${then}` : from, more: !!then };
      }
      const { status, body: b } = await json<{ changes?: { fileId?: string; removed?: boolean; file?: File }[]; nextPageToken?: string; newStartPageToken?: string }>(api, `${API}/changes?pageToken=${encodeURIComponent(since)}&includeRemoved=true&pageSize=500&fields=nextPageToken,newStartPageToken,changes(fileId,removed,file(id,trashed,md5Checksum,size))`, { take: [400, 404, 410] });
      // (it no longer knows that place in its list of changes)
      if (status >= 300) return afresh();
      // (only the last that's said of each is so now)
      const last = new Map((b.changes ?? []).flatMap((x) => x.fileId ? [[x.fileId, x.removed || !x.file ? { file: x.fileId, gone: true } : now({ ...x.file, id: x.fileId })]] : []));
      return { changes: [...last.values()], next: b.nextPageToken ?? b.newStartPageToken ?? since, more: !!b.nextPageToken };
    },
  },
});
