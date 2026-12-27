// Files on their way up that are written down first, so that they go once there's a connection however long that takes, and
// though InFlite is closed in between. No browser in it: uploads.ts gives it one.
//
// Whichever tab has the lock sends them all, two at a time, and tells the others how each is getting on. When that tab closes the
// next one takes over, from the parts that are up already. The key a file was begun with is written down too: begun again after an
// answer that never came, it's the same upload, and the same one file.
import { signal } from '@preact/signals';
import type { Item } from '@inflite/contract';
import { CallFailed, failed, newId } from '@inflite/client';
import { keyFor, type FilesDb, type Put } from './files-db.ts';

export interface To { space?: string; folder?: string; /** a file it takes the place of */ replaces?: string; /** the first generation's id for it: one sent twice is one file */ from?: string }
/** How far a file has got, enough to carry on from. */
export interface Far { key: string; up?: { upload: string; part: number; parts: number }; etags?: (string | null)[] }
export interface Going extends Far { by: string; id: string; name: string; mime: string; size: number; to: To; at: number; /** it waited longer than it could here while somebody else had the browser: only word of it is left */ lost?: true }
export interface Sending { id: string; name: string; /** the file it takes the place of */ replaces?: string; done: number; paused?: boolean; error?: CallFailed; /** it isn't here any more, so it can't be tried again */ lost?: true }
export type GoNote = { by: string; id: string } & ({ t: 'at'; now: Sending } | { t: 'add' | 'stop' | 'again' } | { t: 'done'; item: Item | null });
export interface GoingDeps {
  db: FilesDb; account(): string; /** whether this browser is still theirs */ same(): Promise<boolean>; now(): number;
  lock<T>(name: string, go: () => Promise<T>): Promise<T>; tabs: { post(n: GoNote): void; hear(f: (n: GoNote) => void): void };
  /** sends it, from where it had got to; `note` is told each step, and written down */
  upload(file: File, to: To, told: (done: number, paused: boolean) => void, signal: AbortSignal, far: Far & { note(p: Partial<Far>): Promise<void> }): Promise<Item>;
  /** told before anything's written and after, so that the next opening knows to look */ marked(): void;
  /** one's in their Library: told in the tab it was added in, or in whichever sent it when that's closed since. `over`: the file it was to take the place of */ landed(id: string, name: string, item: Item, over?: string): void;
  say(text: string): void; /** the day something was added, as it's said */ day(at: number): string;
}

export function filesGoing(d: GoingDeps) {
  const list = signal<Sending[]>([]), asked = new Map<string, (i: Item | null) => void>(), stops = new Map<string, AbortController>(), stopped = new Set<string>(), elsewhere = new Set<string>(); let life = 0, wake = () => {};
  const key = (id: string) => keyFor(d.account(), id), patch = (id: string, p: Partial<Sending>) => { list.value = list.peek().map((s) => s.id === id ? { ...s, ...p } : s); }, at = (id: string) => list.peek().find((s) => s.id === id);
  const drop = (id: string) => { list.value = list.peek().filter((s) => s.id !== id); }, answer = (id: string, i: Item | null) => { asked.get(id)?.(i); asked.delete(id); }, tell = (id: string) => { const now = at(id); if (now) d.tabs.post({ t: 'at', by: d.account(), id, now }); };
  const all = async () => (await d.db.all<Going>('going', d.account())).map(([, g]) => g).sort((a, b) => a.at - b.at), away = (id: string): Put[] => [{ in: 'going', key: key(id) }, { in: 'bytes', key: key(id) }];
  /** Shows what's written down that isn't shown yet. */
  function show(rows: Going[]) { const new_ = rows.filter((g) => !at(g.id)); if (new_.length) list.value = [...list.peek(), ...new_.map((g) => g.lost ? { id: g.id, name: `A file from ${d.day(g.at)}`, done: 0, lost: g.lost, error: new CallFailed('cannot', 'It wasn’t sent in the month it could wait here, so it’s gone from this device. Add it again.') } : { id: g.id, name: g.name, replaces: g.to.replaces, done: farOf(g) })]; }
  const farOf = (g: Going) => !g.up || !g.size ? 0 : Math.min(1, (g.etags ?? []).reduce((n, e, i) => n + (e ? Math.min(g.up!.part, g.size - i * g.up!.part) : 0), 0) / g.size);

  d.tabs.hear((n) => {
    if (n.by !== d.account()) return;
    if (n.t === 'at') { if (at(n.id)) patch(n.id, n.now); else list.value = [...list.peek(), n.now]; } else if (n.t === 'done') { const s = at(n.id), mine = asked.has(n.id); drop(n.id); answer(n.id, n.item); if (mine && n.item) d.landed(n.id, s?.name ?? n.item.title, n.item, s?.replaces); } else if (n.t === 'stop') { stopped.add(n.id); stops.get(n.id)?.abort(); drop(n.id); answer(n.id, null); }
    else { if (n.t === 'again') patch(n.id, { error: undefined, done: 0 }); else { elsewhere.add(n.id); const mine = life; void all().then((rows) => { if (mine === life) show(rows.filter((g) => g.id === n.id && !stopped.has(g.id))); }, () => {}); } wake(); void drain(); }
  });

  let holding: Promise<void> | null = null, more = false;
  /** Sends what's written down, once it's this tab's turn. */
  function drain(): Promise<void> {
    more = true; return holding ??= (async () => { const mine = life; await d.lock('inflite:going', async () => { while (more && mine === life) { more = false; await round(); } }); })().catch(() => {}).finally(() => { holding = null; if (more && d.account()) void drain(); });
  }
  async function round() {
    const mine = life, busy = new Map<string, Promise<void>>();
    for (;;) {
      const woken = new Promise<void>((ok) => { wake = ok; }), rows = (await all()).filter((g) => !stopped.has(g.id)); if (mine !== life || !rows.length && !busy.size || !await d.same()) return; show(rows.filter((g) => !stopped.has(g.id)));
      // (one that failed waits until it's asked for again, or InFlite is next opened)
      const next = rows.filter((g) => !busy.has(g.id) && !at(g.id)?.error); while (busy.size < 2 && next.length) { const g = next.shift()!; busy.set(g.id, send(g).catch((e) => { patch(g.id, { error: failed(e) }); }).finally(() => busy.delete(g.id))); }
      if (!busy.size) return; await Promise.race([woken, ...busy.values()]);
    }
  }
  async function send(g: Going): Promise<void> {
    const mine = life, stop = new AbortController(); stops.set(g.id, stop); let now = g, writing: Promise<unknown> = Promise.resolve(); const live = () => mine === life && !stop.signal.aborted;
    // (one after another, and never once it's been stopped, which would bring it back)
    const note = (p: Partial<Far>) => { now = { ...now, ...p }; const put = now; return writing = writing.then(() => live() ? d.db.write([{ in: 'going', key: key(g.id), put }]) : undefined).catch(() => {}) as Promise<void>; }, afresh = () => note({ key: newId('key'), up: undefined, etags: undefined });
    const done = async (item: Item | null) => { await writing; if (!live()) return; await d.db.write(away(g.id)); if (!live()) return; drop(g.id); answer(g.id, item); d.tabs.post({ t: 'done', by: g.by, id: g.id, item }); if (item && !elsewhere.has(g.id)) d.landed(g.id, g.name, item, g.to.replaces); };
    try {
      const blob = await d.db.get<Blob>('bytes', key(g.id)); if (!live()) return;
      if (!blob) { d.say(`This browser didn’t keep “${g.name}”, so it isn’t in your Library. Add it again.`); await done(null); return; }
      const file = new File([blob], g.name, { type: g.mime }), told = (n: number, paused: boolean) => { if (!live()) return; const was = at(g.id); if (was && was.done === n && !!was.paused === paused) return; patch(g.id, { done: n, paused }); tell(g.id); };
      for (let i = 0; ; i++) try { const item = await d.upload(file, g.to, told, stop.signal, { ...now, note }); await done(item); return; }
      catch (e) {
        if (!live()) return; const f = failed(e); if (f.code !== 'not_found' || !now.up || i > 2) { // (InFlite has let go of what was up)
          if (['cannot', 'not_found', 'not_allowed'].includes(f.code) && f.field !== 'leaving') await afresh(); patch(g.id, { error: f, paused: false }); tell(g.id); return; }
        // (it became a file, whose answer was lost, and that's been removed since. Core has to say so: anything else that's gone from there is only here now)
        if (f.field === 'landed') { await done(null); return; }
        // (it waited longer than InFlite keeps the start of a file, or was refused there and nobody heard why: it's asked again from the start, and says)
        if (!await d.same()) return; await afresh(); told(0, false);
      }
    } finally { if (stops.get(g.id) === stop) stops.delete(g.id); }
  }

  return {
    list, drain,
    /** Writes it down, then sends it. Rejects when it couldn't be written, and then nothing's been done. */
    async add(file: File, to: To): Promise<{ id: string; item: Promise<Item | null> }> {
      const mine = life, id = newId('key'), g: Going = { by: d.account(), id, name: file.name || 'File', mime: file.type, size: file.size, to, at: d.now(), key: newId('key') }; d.marked();
      await d.db.write([{ in: 'going', key: key(id), put: g }, { in: 'bytes', key: key(id), put: file.slice(0, file.size, file.type) }]); if (mine !== life) return { id, item: Promise.resolve(null) }; d.marked();
      const item = new Promise<Item | null>((ok) => { asked.set(id, ok); }); show([g]); d.tabs.post({ t: 'add', by: g.by, id }); wake(); void drain(); return { id, item };
    },
    async stop(id: string): Promise<void> { stopped.add(id); stops.get(id)?.abort(); drop(id); answer(id, null); d.tabs.post({ t: 'stop', by: d.account(), id }); await d.db.write(away(id)); wake(); },
    again(id: string): void { patch(id, { error: undefined, done: 0 }); d.tabs.post({ t: 'again', by: d.account(), id }); wake(); void drain(); },
    /** The account was to be deleted, and isn't now: what was refused only for that goes on. */
    stays(): void { for (const s of list.peek()) if (s.error?.field === 'leaving') this.again(s.id); },
    /** How many InFlite hasn't got yet, and could still have. */
    left: async (): Promise<number> => (await all()).filter((g) => !g.lost).length,
    /** Somebody's here: what they left is shown at once, and goes when it can. */
    async begin(): Promise<void> { const mine = life, rows = d.account() ? await all().catch(() => []) : []; if (mine === life && rows.length) { show(rows); void drain(); } },
    /** Nobody's here any more. What's written down stays as it is: whoever ended the sign-in sees to that. */
    forget(): void { life++; more = false; for (const s of stops.values()) s.abort(); stops.clear(); elsewhere.clear(); for (const id of [...asked.keys()]) answer(id, null); list.value = []; wake(); },
  };
}
