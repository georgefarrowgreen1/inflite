// Which pages the iPhone app keeps, to open on before this one has started (ios/Native/NATIVE.md, `native.keep`). Today isn't one: the app keeps that by itself.
// Which they are is only said here, so it can change with no new app. Each is as it last said it may be, once it's been still for a moment, and good only for the
// day it was drawn on: a week or a month has today marked in it. Only run.tsx uses it.
import { fitting } from './cover.ts';
import type { Paper } from './paper.ts';

/** What's kept has no mail, money, message, vote, suggestion or anything that's sealed in it, nor what's gone wrong. A page that shows any of those says itself without them (`kept`, week-paper.ts
 *  and month-paper.ts: a month has only marks, and how many there are), and what's opened on is put right by the page a moment later. */
export const KEEPS: readonly string[] = ['/week', '/month'];
export interface Keeping { /** What may be kept of a path now, each time it's drawn; or that there's nothing. */ put: (path: string, paper: Omit<Paper, 'at'> | null) => void; /** They've signed out: the app has let go of all of them, and nothing that's waiting is sent. */ drop: () => void }
/** `can`: whether the app keeps any. `who`: whose they are, by account. `till`: the end of their day. */
export function keeping(to: { can: () => boolean; who: () => string | undefined; till: () => string; keep: (paper: Paper, till: string) => Promise<unknown> }, after = 3000): Keeping {
  const due = new Map<string, { is: string; wait: ReturnType<typeof setTimeout> }>(), sent = new Map<string, string>(), off = (path: string) => { clearTimeout(due.get(path)?.wait); due.delete(path); };
  return {
    drop() { for (const path of [...due.keys()]) off(path); sent.clear(); },
    put(path, paper) {
      // (one with nothing on it but "Try again" would be opened on in place of the good one there is)
      if (!KEEPS.includes(path)) return; const x = paper && !paper.waiting && paper.parts.some((p) => p.k !== 'acts') ? fitting(path, paper) : null; if (!x) return off(path);
      const who = to.who(), till = to.till(), is = `${who} ${till} ${x.json}`; if (due.get(path)?.is === is) return; off(path); if (sent.get(path) === is) return;
      due.set(path, { is, wait: setTimeout(() => { due.delete(path); if (!to.can() || !who || to.who() !== who || Date.parse(till) <= Date.now()) return; sent.set(path, is); to.keep(x.all, till).catch(() => { /* (it's asked again when there's something else on it) */ }); }, after) });
    },
  };
}
