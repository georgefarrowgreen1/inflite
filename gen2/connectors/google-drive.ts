// Google Drive, and only the files someone picks: Google asks which as they sign in, and InFlite can see no others
// (the drive.file scope). They're listed here and stay there.
import { connector, oauth, type Found } from '@inflite/contract';
import { json } from './lib/json.ts';
import { cursorOf, titled } from './lib/text.ts';

interface File { id: string; name?: string; mimeType?: string; size?: string; version?: string; modifiedTime?: string; trashed?: boolean }
interface Cursor { changes?: string; /** the first reading: where changes start from, and the page it's on */ start?: string; page?: string }
const API = 'https://www.googleapis.com/drive/v3', FIELDS = 'id,name,mimeType,size,version,modifiedTime,trashed';
function found(f: File): Found {
  const size = Number(f.size), folder = f.mimeType === 'application/vnd.google-apps.folder';
  return { type: 'document', ref: f.id, title: titled(f.name, 'Untitled'), readonly: true, updated: f.version ?? f.modifiedTime, data: { kind: folder ? 'folder' : 'file', ...(folder || !f.mimeType ? {} : { mime: f.mimeType.slice(0, 200) }), ...(Number.isSafeInteger(size) && size >= 0 && f.size ? { size } : {}), outside: `https://drive.google.com/open?id=${encodeURIComponent(f.id)}` } };
}
export default connector({
  id: 'google-drive', name: 'Google Drive', kind: 'files', gives: 'Only the files you pick', label: 'Google Drive',
  signIn: oauth({ authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revoke: 'https://oauth2.googleapis.com/revoke', scopes: ['https://www.googleapis.com/auth/drive.file'], id: 'GOOGLE_ID', secret: 'GOOGLE_SECRET', extra: { access_type: 'offline', prompt: 'consent', trigger_onepick: 'true', allow_multiple: 'true' } }),
  reads: ['document'], hosts: ['www.googleapis.com'], every: 30,
  who: async ({ api }) => (await json<{ user?: { emailAddress?: string } }>(api, `${API}/about?fields=user(emailAddress)`)).body.user?.emailAddress ?? 'Google Drive',
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since);
    if (c.changes) {
      const { status, body: b } = await json<{ changes?: { fileId?: string; removed?: boolean; file?: File }[]; nextPageToken?: string; newStartPageToken?: string }>(api, `${API}/changes?pageToken=${encodeURIComponent(c.changes)}&includeRemoved=true&pageSize=500&fields=nextPageToken,newStartPageToken,changes(fileId,removed,file(${FIELDS}))`, { take: [400, 404, 410] });
      if (status < 300) {
        const items = new Map<string, Found>(), gone = new Set<string>(); for (const x of b.changes ?? []) { if (!x.fileId) continue; if (x.removed || !x.file || x.file.trashed) { gone.add(x.fileId); items.delete(x.fileId); } else { gone.delete(x.fileId); items.set(x.fileId, found(x.file)); } }
        return { items: [...items.values()], gone: [...gone], cursor: JSON.stringify({ changes: b.nextPageToken ?? b.newStartPageToken ?? c.changes }), ...(b.nextPageToken ? { more: true } : {}) };
      }
      // (it no longer knows that place in its list of changes, so everything is read again)
      c.page = c.start = undefined;
    }
    const start = c.start ?? (await json<{ startPageToken: string }>(api, `${API}/changes/startPageToken`)).body.startPageToken;
    const { body: b } = await json<{ files?: File[]; nextPageToken?: string }>(api, `${API}/files?q=${encodeURIComponent('trashed = false')}&pageSize=500&fields=nextPageToken,files(${FIELDS})${c.page ? `&pageToken=${encodeURIComponent(c.page)}` : ''}`);
    return { items: (b.files ?? []).map(found), whole: true, cursor: JSON.stringify(b.nextPageToken ? { start, page: b.nextPageToken } : { changes: start }), ...(b.nextPageToken ? { more: true } : {}) };
  },
});
