// Files on their way to the Library. There's one list of them for the whole app, so leaving a screen neither stops them nor
// hides how they're getting on. Two go at a time; each waits out a lost connection and carries on from the part it was at.
import { effect, signal } from '@preact/signals';
import { say } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { failed, me, upload } from '../data.ts';
import type { Putting } from './pick.tsx';
import { count } from './words.ts';

export const uploads = signal<Putting[]>([]);
const queue: (() => Promise<void>)[] = []; let n = 0, going = 0, landed: { all: number; last: string } = { all: 0, last: '' };
const patch = (id: number, p: Partial<Putting>) => { uploads.value = uploads.peek().map((u) => u.id === id ? { ...u, ...p } : u); }, drop = (id: number) => { uploads.value = uploads.peek().filter((u) => u.id !== id); };
function next() {
  while (going < 2 && queue.length) { going++; void queue.shift()!().finally(() => { going--; next(); }); }
  if (!going && !queue.length && landed.all) { const { all, last } = landed; landed = { all: 0, last: '' }; say(all === 1 ? `“${last}” is in your Library` : `${count(all, 'file')} are in your Library`); }
}
/** Puts files up. `quiet` says nothing when they land: whoever asked will show them. Settles for each once it's in, or null when it was stopped. */
export function putUp(files: File[], to: { space?: string; folder?: string } = {}, quiet = false): Promise<(Item | null)[]> {
  const all = files.map((f) => new Promise<Item | null>((done) => {
    const id = ++n; let stop = new AbortController(); const stopped = () => { stop.abort(); drop(id); done(null); };
    const go = async () => {
      if (stop.signal.aborted) return; try { const item = await upload(f, to, (d, paused) => patch(id, { done: d, paused }), stop.signal); drop(id); if (!quiet) landed = { all: landed.all + 1, last: f.name }; done(item); }
      catch (e) { if (!stop.signal.aborted) patch(id, { error: failed(e), paused: false, again: () => { stop = new AbortController(); patch(id, { error: undefined, done: 0 }); queue.push(go); next(); } }); }
    };
    uploads.value = [...uploads.peek(), { id, name: f.name || 'File', done: 0, stop: stopped }]; queue.push(go);
  }));
  next(); return Promise.all(all);
}
// (signed out: they were someone else's)
effect(() => { if (!me.value) { queue.length = 0; for (const u of uploads.peek()) u.stop(); } });
// (closing the page is the one thing that does stop them)
const warn = (e: BeforeUnloadEvent) => e.preventDefault(); let warns = false;
effect(() => { const busy = uploads.value.some((u) => !u.error); if (busy === warns || !globalThis.addEventListener) return; warns = busy; if (busy) addEventListener('beforeunload', warn); else removeEventListener('beforeunload', warn); });
