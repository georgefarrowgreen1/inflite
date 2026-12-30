// What was pressed on a notification of the iPhone app's that only this page can do: say that a chat's been read, and yes or no to
// someone who asks to chat. Everything else on one the app does itself.
import type { ReadonlySignal } from '@preact/signals';

/** `of`: the chat, or whoever asked. `at`: when the notification came, as only what had been said by then has been read. */
export interface NoticeAct { id: string; is: 'read' | 'yes' | 'no'; of: string; at: string }
export interface ChatFor { asks: ReadonlySignal<{ id: string; dir: 'in' | 'out'; account?: string }[]>; read(chat: string, upto: number): Promise<void>; answer(id: string, yes: boolean): Promise<string | undefined> }
const codeOf = (e: unknown) => (e as { code?: string } | null)?.code;

/** `done`: which the app may forget. One that couldn't reach InFlite is left for next time. `open`: the chat that a yes began. */
export async function doActs(acts: NoticeAct[], chat: ChatFor, wait = 15e3): Promise<{ done: string[]; open?: string }> {
  const done: string[] = []; let open: string | undefined;
  for (const act of acts) {
    try {
      if (act.is === 'read') { const at = Date.parse(act.at); if (at) await chat.read(act.of, at); }
      else {
        // (they may have asked since this device last heard. One that never comes was answered somewhere else)
        const ask = await asked(act.of, chat, wait), to = ask && await chat.answer(ask, act.is === 'yes'); if (to) open = to;
      }
      done.push(act.id);
    } catch (e) { if (codeOf(e) !== 'offline') done.push(act.id); }
  }
  return { done, ...(open ? { open } : {}) };
}
const asked = (account: string, { asks }: ChatFor, wait: number) => new Promise<string | null>((ok) => {
  let stop: (() => void) | undefined, over = false; const end = (id: string | null) => { if (over) return; over = true; clearTimeout(late); stop?.(); ok(id); }, late = setTimeout(() => end(null), wait);
  const off = asks.subscribe((all) => { const it = all.find((a) => a.dir === 'in' && a.account === account); if (it) end(it.id); }); if (over) off(); else stop = off;
});
