// A photo to be seen once.
import { CallFailed, failed, type Call } from '@inflite/client';
import type { Said } from '@inflite/contract';
import { openFile } from '@inflite/crypto';
import type { Sent } from './index.ts';
import type { ChatDb } from './store.ts';

/** How long InFlite goes on giving it once it's been opened, and how long there is between two tries. */
const GRACE = 5 * 60e3, AGAIN = 1500;
/** This is the once. What it gives is never kept: let go of it when it's closed. If the connection goes while it's coming it's asked for again, which InFlite allows for five minutes. */
export async function seeOnce(d: { db: ChatDb; call: Call; account: string; pause?(ms: number): Promise<unknown>; now?(): number }, said: Said, sent: Sent): Promise<Blob> {
  const pause = d.pause ?? ((ms: number) => new Promise((ok) => { setTimeout(ok, ms); })), now = d.now ?? Date.now, began = now(); let data: ArrayBuffer | undefined, part = false;
  /** It's been opened, here and wherever else they look, before anyone's shown anything. */
  const seen = async () => { const s = await d.db.said(said.id); if (s?.files.some((f) => f.id === sent.id && !f.opened.includes(d.account))) await d.db.write([{ in: 'said', put: { ...s, files: s.files.map((f) => f.id === sent.id ? { ...f, opened: [...f.opened, d.account] } : f) } }]); };
  for (let n = 0; !data; n++) try {
    const r = await d.call('chat.file.once', { params: { id: said.chat, file: sent.id } }); part = true; await seen().catch(() => {}); data = await r.arrayBuffer().catch(() => { throw new CallFailed('offline'); });
  } catch (e) {
    // (with no connection to begin with, nothing's been opened: they can press it again when there is one)
    const f = failed(e); if (f.code === 'cannot' || f.code === 'not_found') await seen().catch(() => {}); if (f.code !== 'offline' || !part && n > 0 || now() - began > GRACE - 30e3) throw f; await pause(Math.min(15e3, AGAIN * 2 ** n));
  }
  return new Blob([await openFile(said.chat, sent.id, sent.k, new Uint8Array(data)) as Uint8Array<ArrayBuffer>], { type: sent.mime });
}
