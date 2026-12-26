// A file of any size on its way into the Library. It's here and not in ../data.ts, as nothing that's drawn first sends one.
import type { Item } from '@inflite/contract';
import { CallFailed, call, changes, failed, flushItems, items, me, online, pause } from '../data.ts';
import type { Far, To } from './files-going.ts';

/** Until there's a connection again, or a moment has passed in case nobody noticed there is. */
const reconnected = (signal?: AbortSignal) => new Promise<void>((ok) => {
  const was = online.peek(), end = () => { clearTimeout(t); stop(); signal?.removeEventListener('abort', end); ok(); }, t = setTimeout(end, was ? 3000 : 15e3), stop = online.subscribe((on) => { if (on && !was) end(); }); signal?.addEventListener('abort', end);
});
/** Puts a file in the Library, a part at a time, four at once. `told` hears how much of it is up, 0 to 1, and whether it's
 *  waiting for a connection: it stays where it was, and carries on by itself. `far`: where it had got to before InFlite was closed,
 *  whose `note` is told each step as it's done. */
export async function upload(file: File, to: To = {}, told: (done: number, paused: boolean) => void = () => {}, signal?: AbortSignal, far?: Far & { note(p: Partial<Far>): Promise<void> }): Promise<Item> {
  const whose = me.peek()?.account; let sent = 0, paused = false; const say = (p = paused) => { paused = p; told(file.size ? sent / file.size : 1, p); };
  const send = async <T>(go: () => Promise<T>): Promise<T> => {
    // (it may have waited a while, and whoever's here by then isn't who chose it)
    for (let tries = 0, lost = 0, on = online.peek(); ; on = online.peek()) if (me.peek()?.account !== whose) throw new CallFailed('signed_out'); else try { const r = await go(); if (paused) say(false); return r; }
    catch (e) {
      const f = failed(e); if (signal?.aborted) throw e;
      // (lost again though everything else gets through, as on a connection that drops whatever's large: it's left longer each time, or it'd be sent over and over)
      if (f.code === 'offline') { say(true); lost = on ? lost + 1 : 0; if (lost > 1) await pause(Math.min(60, 2 ** lost) * 1000, signal); await reconnected(signal); if (signal?.aborted) throw e; continue; }
      if (tries >= 4 || !['busy', 'slow_down', 'broken'].includes(f.code)) throw e; await pause((f.retry ?? 2 ** tries++) * 1000, signal);
    }
  };
  const start = (t: To, key?: string) => send(async () => {
    // (a folder made here goes first)
    if (t.folder && changes.peek().get(t.folder)?.made) { await flushItems(); if (changes.peek().get(t.folder)?.made) throw new CallFailed('offline'); }
    return call('file.start', { body: { name: file.name.slice(0, 255) || 'File', size: file.size, mime: file.type || 'application/octet-stream', ...t }, signal, key });
  });
  // (its folder may have gone since, or the file it's to replace: it isn't lost for that)
  const up = far?.up ?? await start(to, far?.key).catch((e: unknown) => { const f = failed(e); if (signal?.aborted || !(to.folder || to.replaces) || (f.code !== 'not_found' && f.field !== 'folder')) throw e; const { folder: _, replaces: __, ...t } = to; return start(t); }), etags: (string | null)[] = far?.etags?.slice() ?? new Array<null>(up.parts).fill(null), sizeOf = (n: number) => Math.min(up.part, file.size - n * up.part);
  if (!far?.up) await far?.note({ up, etags }); sent = etags.reduce((n, e, i) => n + (e ? sizeOf(i) : 0), 0); if (sent) say(); const left = etags.flatMap((e, n) => e ? [] : [n]);
  const one = async () => {
    for (let n = left.shift(); n !== undefined; n = left.shift()) { const at = n, part = file.slice(at * up.part, (at + 1) * up.part); etags[at] = (await send(() => call('file.part', { params: { id: up.upload, n: at + 1 }, body: part, signal }))).etag; void far?.note({ etags: etags.slice() }); sent += part.size; say(); }
  };
  await Promise.all(Array.from({ length: Math.min(4, left.length) }, one));
  const { item } = await send(() => call('file.finish', { params: { id: up.upload }, body: { etags: etags as string[] }, signal })); void items.fetch(); return item;
}
