// Keeping someone's files in their own Google Drive. Core says what's to be done, one thing at a time, and holds the
// files until each has been checked there; this carries them. A file goes in pieces, and where it had got to is written
// down after each, so that a large one stopped part way goes on from there.
import { NoRoom, Refused, SignedOut, TryLater, type Actor, type AnswerOf, type Api, type BodyOf, type InStore, type Seen, type Store, type Touched } from '@inflite/contract';
import { newId, rawCall } from '@inflite/server';
import { Stopped, apiFor } from './runtime.ts';
import { connectorOf } from './connections.ts';
import { asking, broke, inside, type Deps, type Env } from './types.ts';

export const STORE = 'google-drive';
/** A piece. Google wants a multiple of 256 KB, and one of these is held in memory at a time. */
const PIECE = 8 * 1024 ** 2, LONG = 3 * 60e3, FOLDER = 'InFlite', OLDER = 'Earlier versions', HOUR = 3600;
export interface Hands {
  env: Env; actor: Actor; store: Store; api: Api; now(): number; stopped(): void; touched(t: Touched[]): void; /** tells their screens so far */ flush(): Promise<void>;
  /** where a file had got to, kept over a restart */ recall(): string | undefined; remember(v: string): void; forget(): void;
  /** whose Drive this run is signed in to */ who: string; /** where its list of changes had got to */ since: string | null; got(cursor: string): Promise<void>;
}
interface Going { key: string; to: string; size: number }
async function core<N extends 'drive.next' | 'drive.did' | 'drive.told'>(h: Hands, name: N, body?: BodyOf<N>): Promise<AnswerOf<N>> { const r = await asking(h.env.CORE, h.actor, name, { body }); if (r.touched.length) { h.touched(r.touched); await h.flush(); } return r.body; }
/** The Drive their files are in, or null. */
export const holding = async (env: Env, actor: Actor) => (await asking(env.CORE, actor, 'files.room')).body.drive ?? null;
const handFor = (env: Env, d: Deps, actor: Actor) => {
  const c = connectorOf(d, STORE), token = (bad?: string) => inside(env, actor.account, 'access', STORE, bad);
  return { c, api: apiFor({ env, deps: d, connector: c, actor, fields: {}, signal: new AbortController().signal, token, wait: 60 * 60e3, most: 2 ** 31, say: () => {}, mail: async () => {}, reads: () => {} }) };
};
/** What one of their files there is now, for core. Nothing: it isn't there, or can't be seen. */
export async function lookAt(env: Env, d: Deps, actor: Actor, file: string): Promise<{ now?: Seen }> {
  const { c, api } = handFor(env, d, actor); try { const now = await c.store!.look({ api, file }); return now ? { now } : {}; } catch (e) { if (e instanceof Refused) throw e; throw new Refused(e instanceof SignedOut ? 'source_signed_out' : 'source_down'); }
}
/** The bytes of a file in someone's Drive, for core, which has already looked at who may have them. */
export async function readFrom(env: Env, d: Deps, actor: Actor, q: { file: string; from?: number; size?: number }): Promise<Response> {
  const { c, api } = handFor(env, d, actor);
  try { const r = await c.store!.read({ api, ...q }); if (!r) throw new Refused('not_found'); const long = /\/(\d+)$/.exec(r.headers.get('content-range') ?? '')?.[1] ?? (r.status === 200 && !r.headers.get('content-encoding') ? r.headers.get('content-length') : null);
    return new Response(r.body, { headers: { 'content-type': 'application/octet-stream', ...long ? { 'x-whole': long } : {} } }); } catch (e) {
    if (e instanceof Refused) throw e; if (e instanceof SignedOut) throw new Refused('source_signed_out'); if (!(e instanceof TryLater)) broke('store:read', e);
    // (a no that'd be a no again: asking later won't change it)
    const status = (e as { status?: number }).status ?? 0;
    // (there's no such piece of it now: it's shorter than it was, which core sees by its length)
    if (status === 416) return new Response(' ', { headers: { 'x-whole': '0' } });
    if (status >= 400 && status < 500) throw new Refused('cannot'); throw new Refused('source_down', undefined, { retry: e instanceof TryLater ? Math.ceil(e.seconds) : 60 });
  }
}
/** A piece of a file, from core. */
async function piece(h: Hands, key: string, from: number, size: number): Promise<Uint8Array<ArrayBuffer>> {
  const r = await h.env.CORE.fetch(new Request('https://service/', { headers: { 'x-inflite-call': rawCall({ route: 'drive.part', actor: h.actor, params: {}, query: { key, from, size }, body: undefined, request: newId('req'), origin: '' } as unknown as Parameters<typeof rawCall>[0]) } }));
  if (!r.ok) { r.body?.cancel().catch(() => {}); throw new Refused(r.status === 404 ? 'not_found' : 'busy'); }
  const b = new Uint8Array(await r.arrayBuffer()); if (b.byteLength !== size) throw new TryLater(60, 'a piece came short'); return b;
}
const whole = (x: { at: number } | InStore | null): x is InStore => !!x && 'file' in x;
async function send(h: Hands, job: { key: string; name: string; mime: string; size: number }, folder: string): Promise<InStore> {
  const was = h.recall(), had = was ? JSON.parse(was) as Going : null; let to = '', so: { at: number } | InStore | null = null;
  if (had?.key === job.key && had.size === job.size) { so = await h.store.at({ api: h.api, to: had.to, size: job.size }); to = had.to;
    // (finished a while ago, and never said to be: they may have deleted it or changed it there since, and then it isn't this file any more)
    if (whole(so)) { const now = await h.store.look({ api: h.api, file: so.file }); if (!now || now.trashed || now.md5 !== so.md5 || now.size !== so.size) so = null; }
  }
  if (!so) { h.forget(); to = await h.store.begin({ api: h.api, folder, name: job.name, mime: job.mime, size: job.size }); so = { at: 0 }; h.remember(JSON.stringify({ key: job.key, to, size: job.size } satisfies Going)); }
  for (let stuck = 0; !whole(so);) {
    h.stopped(); const from: number = so.at, size = Math.min(PIECE, job.size - from); if (size <= 0) throw new TryLater(300, 'it has it all, and won’t say so');
    const got: { at: number } | InStore | null = await h.store.send({ api: h.api, to, from, size: job.size, bytes: await piece(h, job.key, from, size) });
    if (!got) { h.forget(); throw new TryLater(60, 'it forgot an upload'); } if (!whole(got) && got.at <= from && ++stuck === 3) throw new TryLater(300, 'it isn’t taking any more'); so = got;
  }
  return so;
}
/** Sees to what's waiting. `more`: there's more to do, so again straight away. `end`: it's all back in InFlite, and the Drive's to be let go of. */
export async function tend(h: Hands): Promise<{ more: boolean; /** seconds until there may be more */ in?: number; end?: true; sent: number; back: number }> {
  const until = h.now() + LONG, sum = { sent: 0, back: 0 }, { store, api } = h; let looked = false, folder = '', older = '';
  const room = async () => { const r = await store.room({ api }); if (r) await core(h, 'drive.told', { used: r.used, most: r.most }); };
  // (first what they've done there themselves, so that nothing below is done with a file that has gone or changed)
  for (let since = h.since; ;) { h.stopped(); const c = await store.changes({ api, since }); if (c.changes.length) await core(h, 'drive.told', { changes: c.changes }); await h.got(since = c.next); if (!c.more) break; }
  await room();
  for (;;) {
    h.stopped(); const n = await core(h, 'drive.next'), job = n.job; if (job.do === 'none' || job.do === 'end') { if (sum.sent) await room(); return { more: false, ...job.do === 'end' ? { end: true } : job.in ? { in: job.in } : {}, ...sum }; }
    const folders = async (old: boolean) => {
      if (!looked) { folder = await store.folder({ api, had: n.folder, name: FOLDER }); if (folder !== n.folder) await core(h, 'drive.told', { folder }); looked = true; }
      if (old && !older) { older = await store.folder({ api, had: n.older, name: OLDER, within: folder }); if (older !== n.older) await core(h, 'drive.told', { older }); } return old ? older : folder;
    };
    try {
      if (job.do === 'bin') { await store.bin({ api, file: job.file }); await core(h, 'drive.did', { did: 'binned', key: job.key }); }
      else if (job.do === 'back') {
        // (as it is there now, so that what's brought is what they last put in it. One that isn't there has gone only if InFlite can still see the folder it was in: Google says the same of a file it won't show)
        const f = await store.look({ api, file: job.file }), gone = !f && !!n.folder && !!await store.look({ api, file: n.folder });
        if (f || gone) await core(h, 'drive.told', { changes: [f ?? { file: job.file, gone: true }] }); if (gone) continue;
        if (!f) await core(h, 'drive.did', { did: 'wait', key: job.key, seconds: 6 * HOUR }); else if ((await core(h, 'drive.did', { did: 'back', key: job.key })).ok) sum.back++;
      }
      else if (job.do === 'put') { const to = await folders(job.old); await store.put({ api, file: job.file, name: job.name, folder: to, other: job.old ? folder : n.older }); await core(h, 'drive.did', { did: 'put', key: job.key, name: job.name, old: job.old }); }
      else {
        const s = await send(h, job, await folders(job.old)); h.stopped(); const { ok } = await core(h, 'drive.did', { did: 'sent', key: job.key, file: s.file, md5: s.md5, size: s.size, who: h.who, name: job.name, old: job.old });
        // (it isn't what's here, or isn't wanted any more: the one there goes, and never the one here)
        if (ok) sum.sent++; else await store.bin({ api, file: s.file }); h.forget();
      }
    } catch (e) {
      if (e instanceof Stopped || e instanceof SignedOut || e instanceof TryLater) throw e;
      if (e instanceof NoRoom) { h.forget(); await core(h, 'drive.told', { full: true }); await room(); return { more: false, ...sum }; }
      if (e instanceof Refused && e.code === 'source_signed_out') throw e; if (e instanceof Refused && ['source_down', 'busy', 'slow_down'].includes(e.code)) throw new TryLater(e.extra.retry ?? 120, 'core couldn’t');
      // (one that won't go doesn't keep the rest from going)
      if (!(e instanceof Refused)) broke('store', e, { job: job.do });
      // (Google wouldn't have it: from the start next time. If it was core that didn't answer, what's there already is asked about again and not sent twice)
      if (!(e instanceof Refused) && (e as { status?: number }).status) h.forget(); looked = false; older = ''; await core(h, 'drive.did', { did: 'wait', key: job.key, seconds: e instanceof Refused && e.code !== 'cannot' ? 60 : 6 * HOUR });
    }
    if (h.now() > until) return { more: true, ...sum };
  }
}
