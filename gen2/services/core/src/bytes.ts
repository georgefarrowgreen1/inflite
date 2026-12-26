// Reading a stored file, wherever its bytes are: here in R2, or in the Google Drive of whoever's it is. Nothing else
// needs to know which. What's in Drive is read through live, which has the sign-in; this only ever has the bytes.
import { Refused, type Actor, type Call, type ErrorCode } from '@inflite/contract';
import { ask, newId, rawCall } from '@inflite/server';
import type { Env } from './env.ts';

export interface Range { offset: number; length: number }
export interface Kept { size: number; /** as a header has it, quoted: other bytes, another one */ etag: string; /** null: it went as it was being asked for */ read(range?: Range): Promise<ReadableStream<Uint8Array> | null> }
interface There { place: string; holder: string; size: number; md5: string; lost: number | null }
/** InFlite acting by itself for an account. */
export const itself = (account: string): Actor => ({ account, name: 'InFlite', role: 'member', via: 'system', access: 'core', scopes: '*', fresh: false, zone: 'UTC' });
const thereNow = (env: Env, key: string) => env.DB.prepare('SELECT place, holder, size, md5, lost FROM stored WHERE key = ?1 AND place IS NOT NULL').bind(key).first<There>();
const LOST = 'That file isn’t in Google Drive any more, so it can’t be opened.';
/** What to say when a Drive can't be read: `me` is who's asking, and it may not be theirs. */
function shut(code: ErrorCode | undefined, mine: boolean): Refused {
  if (code === 'not_found') return new Refused('not_found', LOST);
  if (code === 'cannot') return new Refused('cannot', 'Google won’t let InFlite open that file. Try it in Google Drive.');
  if (code === 'source_signed_out') return new Refused('source_signed_out', mine ? 'That file’s in your Google Drive, which InFlite isn’t signed in to. Sign in again in Settings, under Storage.' : 'That file’s in someone else’s Google Drive, which InFlite can’t open just now. Ask whoever added it to sign in again.');
  return new Refused('source_down', 'That file’s in Google Drive, which isn’t answering. Try again in a minute.');
}
/** Bytes from someone's Drive. What's there may have been changed since it was last looked at: then live is asked to look, and this says so rather than sending something else's length with it. */
export async function fromDrive(env: Env, t: Pick<There, 'place' | 'holder' | 'size'>, range?: Range, me = t.holder): Promise<ReadableStream<Uint8Array>> {
  if (!t.holder || !env.LIVE) throw shut(t.holder ? 'source_down' : 'not_found', false);
  const call = rawCall({ route: 'drive.read', actor: itself(t.holder), params: {}, query: { file: t.place, ...range ? { from: range.offset, size: range.length } : {} }, body: undefined, request: newId('req'), origin: '' } as unknown as Call);
  const r = await env.LIVE.fetch(new Request('https://service/', { headers: { 'x-inflite-call': call } })).catch(() => null);
  if (r?.ok && r.body) {
    const long = r.headers.get('x-whole'); if (!long || Number(long) === t.size) return r.body as ReadableStream<Uint8Array>;
    r.body.cancel().catch(() => {}); await ask(env.LIVE, itself(t.holder), 'drive.tend').catch(() => {}); throw new Refused('busy', 'That file’s just been changed in Google Drive. Try again in a minute.', { retry: 60 });
  }
  throw shut((await r?.json().catch(() => null) as { error?: { code?: ErrorCode } } | null | undefined)?.error?.code, t.holder === me);
}
/** What's kept under a key, or null when nothing is. */
export async function kept(env: Env, key: string, me?: string): Promise<Kept | null> {
  const away = (t: There): Kept => ({ size: t.size, etag: `"${t.md5}-d"`, read: async (range) => t.size ? fromDrive(env, t, range, me) : new Response('').body });
  const there = await thereNow(env, key); if (there) { if (there.lost) throw new Refused('not_found', LOST); return away(there); }
  const head = await env.FILES.head(key); if (!head) { const now = await thereNow(env, key); return now && !now.lost ? away(now) : null; }
  return { size: head.size, etag: head.httpEtag, read: async (range) => {
    // (exactly what was looked at a moment ago, or nothing; unless it has just moved, when it's the same bytes there)
    const o = await env.FILES.get(key, { ...range ? { range } : {}, onlyIf: { etagMatches: head.etag } }); if (o && 'body' in o) return o.body as ReadableStream<Uint8Array>;
    const now = await thereNow(env, key); return now && !now.lost && now.size === head.size ? fromDrive(env, now, range, me) : null;
  } };
}
/** The MD5 of what's here in R2 under a key, as Google writes it. Null: it isn't here. */
export async function md5Of(env: Env, key: string): Promise<string | null> {
  const o = await env.FILES.get(key); if (!o || !('body' in o)) return null; const sum = new (crypto as unknown as { DigestStream: typeof DigestStream }).DigestStream('MD5');
  await (o as R2ObjectBody).body.pipeTo(sum); return [...new Uint8Array(await sum.digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
