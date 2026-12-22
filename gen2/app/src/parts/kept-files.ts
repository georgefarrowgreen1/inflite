// A file's own bytes: from this device when they're kept here, and from InFlite when they aren't. Whatever shows a file, or sends
// one on, asks here, so that it needn't know which.
import type { Item } from '@inflite/contract';
import { CallFailed, addressOf, call } from '../data.ts';

export type FileItem = Extract<Item, { type: 'document' }>;
/** Where a file is shown from. Read it while drawing: the screen is drawn again when it changes. Undefined while this device is still looking. */
export const srcOf = (item: FileItem): string | undefined => addressOf('file.get', { params: { id: item.id } });
/** The file itself, just as if it had been chosen on this device. */
export async function bytesOf(item: FileItem, signal?: AbortSignal): Promise<File> {
  if (!item.data.file) throw new CallFailed('cannot', 'This one is kept somewhere else, so only its page can be opened here.');
  // (it's still arriving after it's answered, so it can be lost on the way)
  const r = await call('file.get', { params: { id: item.id }, signal }), got = await r.blob().catch((e: unknown) => { throw signal?.aborted ? e : new CallFailed('offline'); }); return new File([got], item.title || 'File', { type: item.data.mime || got.type });
}
