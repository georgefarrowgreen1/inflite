// Notices about a chat go once it's been read, here or on any other device of theirs, or opened here. The page finds that out as it follows InFlite, and the service worker,
// which has the notices, takes them away (public/sw.js). With nothing of InFlite open here they stay until it's next opened: a browser won't let a worker be told of anything
// without its showing something. The iPhone app's notices are Apple's, and aren't these.
import type { ReadonlySignal } from '@preact/signals';
import type { ChatRow } from '@inflite/contract';
import type { ChatDb } from './store.ts';

export type Told = { t: 'read'; chats: string[] } | { t: 'out' };
export const tellWorker = (m: Told): void => { void navigator.serviceWorker?.getRegistration().then((r) => r?.active?.postMessage(m)).catch(() => {}); };
export interface Clears { /** Settles once it knows how things stood here before anything new's fetched. */ ready: Promise<void>; /** A chat's looked at, or not any more. `typing`: it's only being typed in, so it's said once. */ here(chat: string, open: boolean, typing?: boolean): void; stop(): void }
export function clears(db: Pick<ChatDb, 'all' | 'heard'>, seen: ReadonlySignal<boolean>, tell: (m: Told) => void = tellWorker): Clears {
  const had = new Map<string, ChatRow['mine']>(); let open: string | null = null;
  /** Read since it was last known here. Only that nothing's waiting in it isn't enough: someone's mark, or their yes, comes with nothing new to read. */
  const read = (c: ChatRow) => { const was = had.get(c.id); had.set(c.id, c.mine); return !!was && !c.mine.unread && !c.mine.again && (c.mine.read > was.read || was.unread > 0); };
  const off = [
    db.heard((all) => { const now = new Set(all.flatMap((x) => x.in !== 'chats' ? [] : 'put' in x ? read(x.put) ? [x.put.id] : [] : 'drop' in x && had.delete(x.drop) ? [x.drop] : [])); if (now.size) tell({ t: 'read', chats: [...now] }); }),
    seen.subscribe((on) => { if (on && open) tell({ t: 'read', chats: [open] }); }),
  ];
  return {
    ready: db.all('chats').then((all) => { for (const c of all) if (!had.has(c.id)) had.set(c.id, c.mine); }),
    here(chat, on, typing) { if (!on) { if (open === chat) open = null; return; } if (typing && open === chat) return; open = chat; if (seen.peek()) tell({ t: 'read', chats: [chat] }); }, stop() { for (const f of off) f(); },
  };
}
