// Changes made here that core hasn't had yet. They show at once, are written down in the same moment, before anything that
// takes time, go in the order they were made, and each is done once. When someone else has changed the same thing they're put
// together field by field; where both wrote words, the person is asked. Several tabs share one queue: one sends at a time.
import { batch, computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import type { Item, NewItem, RouteName } from '@inflite/contract';
import { apart, drafted, inverse, nothing, patched, rebased, same, together, type Clash, type Patch } from './apply.ts';
import { CallFailed, failed, newId, type Call } from './call.ts';
import type { Db, Write } from './db.ts';
import type { Merged } from './clash.ts';
import type { Changes, Now } from './overlay.ts';

export interface Op {
  /** its place in the queue, and its name */
  n: string; id: string; did: 'make' | 'change' | 'remove' | 'undo'; at: number;
  /** whose it is: nobody else is shown it, and it's never sent as anyone else */ by?: string;
  /** just written down, and not yet put together with an earlier one for the same item */ loose?: boolean;
  /** it takes back the one of that name. If anyone has changed the item since, it's refused rather than done over their words */ undoes?: string;
  /** make: the item itself. change, remove: the item as this device was looking at it */
  from?: Item;
  /** remove: a folder and everything in it. `with` is what this device knew was there, folders before what's in them, so that it all goes from every screen at once */ all?: boolean; with?: string[];
  /** change: what's changed. undo of a change: the opposite of that change alone, for when it went to core together with others */
  patch?: Patch; /** how many of the person's changes are in this one */ merged: number;
  /** undo: the change it takes back, by its journal entry or its place here, and what that leaves if it's known */
  journal?: string; of?: string; to?: Item | null;
  /** remove: words written here just before it, on top of someone else's. They aren't sent over theirs: they're asked about if it's put back */ aside?: Aside;
  /** remove: the making it took out of the queue, before that had ever gone. Only in this page's memory */ took?: Op;
  /** the last request sent for it: the same one goes with the same key, so it's done once */
  sent?: { key: string; hash: string; /** remove: the version it was asked to remove */ version?: number }; tries: number;
  state: 'waiting' | 'asks' | 'refused'; why?: 'gone' | 'space' | 'both'; clashes?: Clash[]; theirs?: Item; message?: string; code?: string;
}
interface Aside { from: Item; patch: Patch }
/** What a request came to, written down as it leaves the queue: whoever undoes one of its changes, in whichever tab and whenever, goes by this. `merged`: how many changes went in it. `version`: what it left, whatever has come since; null when that's nothing. `mixed`: fields where what it left has someone else's words in it too */
interface Came { n: string; merged: number; version: number | null; journal?: string; mixed?: string[] }
export interface Done { id: string; item: Item | null; /** an undo of several things: those that stay as they are, as they've been changed since */ left?: string[]; /** the way back, when core gave one */ journal?: string; /** the version it left itself, or the one it removed */ at?: number; /** what went with a folder */ with?: string[] }
/** What a change gives back straight away. `saved` settles once core has it, however long that is. */
export interface Change { id: string; saved: Promise<Done>; /** settles once it's written on this device: closing now loses nothing */ kept: Promise<void>; undo(): Promise<void> }
/** Something only the person can settle. */
export interface Problem {
  n: string; id: string; title: string; kind: 'both-edited' | 'gone' | 'refused'; message: string;
  /** both-edited: which field, and each side's words */
  clashes: Clash[]; mine?: Item; theirs?: Item; /** how it was before either */ was?: Item;
  /** its space can't be changed from here any more: `own` keeps the words in the person's own space */ own: boolean; /** gone: its words can be kept as a new one. A file stays where it is, so only the change can be let go */ again: boolean;
  /** what's lost for good if it's let go: all of `it`, or only the `change`. Null: nothing that was made or written */ loses: 'it' | 'change' | null;
  /** both-edited: keep `mine`, keep `theirs`, or `both` (this device's words go in a copy); or a patch that puts them together.
   *  gone and refused: `again` (gone: as a new one), `own` or `drop` */
  answer(how: 'mine' | 'theirs' | 'both' | 'again' | 'own' | 'drop' | Patch): Promise<void>;
}
export interface QueueDeps {
  db: Db; call: Call; now(): number; account(): string;
  /** one at a time, across every tab */
  lock<T>(name: string, go: () => Promise<T>): Promise<T>;
  /** false while the device knows it has no connection */
  reachable(): boolean; later(go: () => void, ms: number): void;
  /** this item as core last had it */
  held(id: string): Signal<Item | null | undefined>;
  /** brings this device's items up to date: more has changed there than the answer said */ pull?(): void;
  /** the item as an answer on this device had it, for one that has no copy of its own here */
  seen(id: string): Item | null;
  /** core has it now: answers on the screen are put right in the same moment */
  settled(all: Map<string, Now>): void;
  tell(m: { t: 'queue' } | { t: 'done'; n: string; done?: Done; merged: number; error?: { code: string; message: string } }): void;
  say(text: string, undo?: () => void): void; signedOut(): void;
  /** a sealed note's words, locked again with the account key in use: for the same id, or for a copy's */ reseal?(sealed: string, from: string, to: string): Promise<string>;
  /** loads what isn't here yet, for someone who's waiting for it. `later`: before anyone is, so not until there's a connection */ part?: { <T>(from: () => Promise<T>): Promise<T>; later<T>(from: () => Promise<T>): Promise<T> };
}
const iso = (t: number) => new Date(t).toISOString();
const isFolder = (i?: Item | null) => i?.type === 'document' && i.data.kind === 'folder', folderOf = (i: Item) => i.type === 'document' ? i.data.folder : undefined;
/** What's in a folder, however far down, each folder before what's in it. (One that's somehow inside itself is met once.) Only what's in the folder's own space, as core has it:
    a sealed note, or someone else's thing, stays where it was when a folder is shared, and goes on naming it. */
function within(top: string, space: string | undefined, all: Item[]): Item[] {
  const by = new Map<string, Item[]>(); for (const i of all) { const f = folderOf(i); if (f && i.id !== top && i.space === space) by.set(f, [...by.get(f) ?? [], i]); }
  const out: Item[] = [], seen = new Set([top]); for (let at = [top]; at.length;) at = at.flatMap((f) => (by.get(f) ?? []).filter((i) => !seen.has(i.id) && !!seen.add(i.id))).map((i) => { out.push(i); return i.id; }); return out;
}
/** Enough to tell one request from another, without keeping it twice. */
export function hashOf(s: string) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return `${s.length.toString(36)}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`; }
/** Whether taking this back would touch words that aren't only theirs. */
const touches = (p: Patch | undefined, mixed?: string[]) => !!p && !!mixed?.some((k) => k in p || k in (p.data ?? {}));
const nameOf = (i?: Item | null) => i?.sealed ? 'A sealed note' : i?.title ? `“${[...i.title].slice(0, 60).join('')}”` : 'Something without a title';
/** Everything written here for an item from this change on, as one: what was typed after it is in it too. */
export const whole = (o: Op, all: Op[]): Item | undefined => o.from && all.reduce((i, y) => y.id === o.id && y.n >= o.n && y.did === 'change' ? patched(i, y.patch!, iso(y.at)) : i, o.from);
/** What's only needed when two changes meet: fetched when there's a moment, so that opening InFlite doesn't wait for it. */
const clever = () => import('./clash.ts').catch(() => { throw new CallFailed('offline'); });
/** Where words are kept that were written just before their item was removed, until it's put back. After that long it can't be. */
const ASIDE = 'aside ', PUT_BACK = 30 * 864e5;
/** Where it's kept what the last of them came to, and how many. */
const CAME = 'came', LAST = 100;
/** Not now, but it may well work later. */
const LATER = new Set(['offline', 'busy', 'slow_down', 'source_down', 'source_signed_out', 'broken']);
const byPlace = (a: Op, b: Op) => a.n < b.n ? -1 : 1, SINCE = 'It’s been changed since.', REMOVED = 'It’s been removed since.', UNHEARD = 'Look in its history, or in the Bin.', SHUT = 'You can’t get to that space any more.';

interface Added { o: Op; kept: Promise<void>; landed: Promise<string> }

export function queue(d: QueueDeps) {
  const kept = signal<Op[]>([]), fresh = signal<Op[]>([]), ops = computed(() => { const here = new Set(kept.value.map((o) => o.n)), more = fresh.value.filter((o) => !here.has(o.n)); return more.length ? [...kept.value, ...more].sort(byPlace) : kept.value; });
  /** How many things aren't on this device's disk yet: leaving now would lose them. */
  const unwritten = signal(0), writing = <T>(p: Promise<T>): Promise<T> => { unwritten.value++; const end = () => { unwritten.value--; }; p.then(end, end); return p; };
  let life = 0, last = 0; const waiters = new Map<string, { ok(x: Done): void; no(e: Error): void }[]>(), over = new Map<string, { done?: Done; merged: number; error?: CallFailed }>();
  /** Every item with something waiting, as it will be. */
  const changes: ReadonlySignal<Changes> = computed(() => {
    const all = new Map<string, Now>();
    for (const o of ops.value) {
      if (o.state === 'refused' || !o.id) continue;
      const had = all.get(o.id), from = had ? had.item : d.held(o.id).value ?? o.from, was = had?.was ?? from ?? undefined, made = had?.made ?? false;
      if (o.did === 'make') all.set(o.id, { item: o.from!, made: true });
      else if (o.did === 'remove') {
        // (one that's known by now to have been moved out of it stays)
        const gone = new Set([o.id]), kids = (o.with ?? []).flatMap((id) => { const c = all.get(id), i = c ? c.item : d.held(id).value; if (!i || !gone.has(folderOf(i) ?? '')) return []; gone.add(id); return [[id, { item: null, made: c?.made ?? false, was: c?.was ?? i, along: true }] as const]; });
        for (const [id, c] of kids) all.set(id, c); all.set(o.id, { item: null, made, was, at: o.at, inside: kids.length, mine: o.from?.owner === o.by });
      }
      else if (o.did === 'undo') { const item = o.patch && from ? patched(from, o.patch, iso(o.at)) : o.to; if (item !== undefined) all.set(o.id, { item, made, was }); }
      else if (from) all.set(o.id, { item: patched(from, o.patch!, iso(o.at)), made, was });
    }
    return all;
  });
  const waiting = computed(() => ops.value.filter((o) => o.state === 'waiting').length);

  const load = async () => (await d.db.all<Op>('queue')).flatMap(([, o]) => o.by === d.account() ? [o] : []);
  const put = (o: Op): Write => ({ in: 'queue', key: o.n, put: o }), gone = (o: Op): Write => ({ in: 'queue', key: o.n });
  async function show() { const mine = life, all = await load(); if (mine === life) { for (const o of all) { if (o.id) d.held(o.id); o.with?.forEach(d.held); } kept.value = all; } }
  /** Changes the queue, alone, and shows how it is after. */
  const edit = <T>(go: (all: Op[], write: (...w: Write[]) => void) => T | Promise<T>): Promise<T> => {
    const mine = life;
    return d.lock('inflite:queue', async () => {
      if (mine !== life) throw new CallFailed('signed_out'); const all = await load(), w: Write[] = [], r = await go(all, (...x) => { w.push(...x); });
      if (mine !== life) throw new CallFailed('signed_out'); await d.db.write(w, [], d.account()); await show(); if (w.length) d.tell({ t: 'queue' }); return r;
    });
  };
  const placeOf = (o?: Op) => o ? Number(o.n.split('.')[0]) : 0;
  /** After everything here, whatever the clock says. */
  const place = (after = placeOf(ops.peek().at(-1))) => { last = Math.max(d.now(), last + 1, after + 1); return `${String(last).padStart(15, '0')}.${newId('key').slice(0, 6)}`; };

  /** Adds a change. It's written down by itself in the moment it's made, with nothing read or waited for; `landed` gives the place it has
   *  once it's been put together with the last one for the same item, when that hasn't gone yet. */
  function add(x: Omit<Op, 'n' | 'merged' | 'tries' | 'state'>): Added {
    const o: Op = { merged: 1, tries: 0, state: 'waiting', ...x, n: place(), by: d.account(), loose: true }, mine = life; if (!o.by) { const no = Promise.reject(new CallFailed('signed_out')); no.catch(() => {}); return { o, kept: no, landed: no }; }
    fresh.value = [...fresh.value, o]; const kept = writing(d.db.write([put(o)])).catch((e) => { if (mine === life) d.say('That couldn’t be kept on this device, so it hasn’t been saved. Try again.'); throw failed(e); });
    const landed = (async () => {
      try {
        await kept; if (mine !== life) throw new CallFailed('signed_out');
        // (if it can't be put with the others it's still there, and goes after them)
        return await fold(o).catch(async (e) => { if (mine !== life) throw failed(e); await show().catch(() => { kept1(o); }); return o.n; });
      } finally { if (mine === life) fresh.value = fresh.value.filter((y) => y.n !== o.n); }
    })(); landed.catch(() => {}); return { o, kept, landed };
  }
  const kept1 = (o: Op) => { if (!kept.peek().some((x) => x.n === o.n)) kept.value = [...kept.peek(), o].sort(byPlace); };
  const fold = (o: Op) => edit((all, write) => {
    // (it may have been sent, or be on its way, already)
    const here = all.find((x) => x.n === o.n); if (!here) return o.n; if (here.sent || here.state !== 'waiting') { write(put({ ...here, loose: undefined })); return o.n; }
    const before = all.filter((x) => x.id === o.id && x.n < o.n).at(-1), open = before && !before.loose && !before.sent && before.state === 'waiting' && !before.undoes && (!here.undoes || here.undoes === before.n) ? before : undefined;
    let at: Op | null = { ...here, loose: undefined };
    if (open?.did === 'make' && here.did === 'change') at = { ...open, from: patched(open.from!, here.patch!, open.from!.updated), merged: open.merged + 1 };
    // (a folder with things in it is made there first all the same: what's in it may be there already, and goes with it)
    else if (open?.did === 'make' && here.did === 'remove' && !here.all) { write(gone(open)); at = null; o.took = open; finished(open.n, undefined, open.merged, new CallFailed('already_done', 'It was removed before it was saved.')); }
    else if (open?.did === 'change' && here.did === 'change') {
      const patch = together(open.patch!, here.patch!); at = { ...open, patch, merged: open.merged + 1, at: here.at };
      if (same(patched(open.from!, patch, ''), { ...open.from!, updated: '' })) { write(gone(open)); at = null; finished(open.n, { id: o.id, item: open.from! }, open.merged + 1); }
    }
    // (a change isn't dropped for the removal after it: it's sent first, so that putting the item back brings what was written)
    if (at?.n !== here.n) write(gone(here)); if (at) write(put(at)); return at?.n ?? '';
  });
  function finished(n: string, done: Done | undefined, merged: number, error?: CallFailed) {
    over.set(n, { done, merged, error }); if (over.size > 200) over.delete(over.keys().next().value!);
    for (const w of waiters.get(n) ?? []) if (error) w.no(error); else w.ok(done!); waiters.delete(n);
  }
  const outcome = (n: string) => new Promise<Done>((ok, no) => { const o = over.get(n); if (o) return o.error ? no(o.error) : ok(o.done!); waiters.set(n, [...waiters.get(n) ?? [], { ok, no }]); });
  /** What one that's left the queue came to: by what's written down, or else by what's been said. (A tab with an earlier release open only says it, and its word may be on the way.) Undefined: it can't be known. */
  const known = async (n: string) => await came(n) ?? (await Promise.race([outcome(n).catch(() => {}), new Promise<void>((ok) => { d.later(ok, 2000); })]), came(n));
  const came = async (n: string): Promise<(Came & { error?: CallFailed }) | undefined> => { const o = over.get(n); return (await d.db.get<Came[]>('meta', CAME))?.find((x) => x.n === n) ?? (o && { n, merged: o.merged, version: (o.done?.item && o.done.at) ?? o.done?.item?.version ?? null, journal: o.done?.journal, error: o.error }); };
  let undoing: Promise<unknown> = Promise.resolve();
  function given({ o, kept, landed }: Added): Change {
    const saved = landed.then((n) => n ? outcome(n) : { id: o.id, item: null }); saved.catch(() => {});
    // (pressed twice, it's undone once; and they're worked out in the order they were pressed, as each goes by what the last one left)
    let undone: Promise<void> | undefined; return { id: o.id, saved, kept, undo: () => { if (!undone) { undone = undoing.then(async () => { await takeBack(await landed, o); void flush(); }); undoing = undone.catch(() => { undone = undefined; }); } return undone; } };
  }
  /** What was written just before a removal, once it's been put back: a change like any other, so they're asked. */
  const asked = (id: string, x: Aside, all: Op[]): Op => ({ n: place(placeOf(all.at(-1))), id, did: 'change', at: d.now(), by: d.account(), from: x.from, patch: x.patch, merged: 1, tries: 0, state: 'waiting' });
  const back = async (id: string, all: Op[]): Promise<Write[]> => { const x = await d.db.get<Aside>('meta', ASIDE + id); return x ? [{ in: 'meta', key: ASIDE + id }, put(asked(id, x, all))] : []; };
  /** Shows an item as it's kept here, when the tab that put it there hasn't said so. */
  const asKept = (id: string, disk?: Item) => { const at = d.held(id); if (disk && d.account() && disk.version > (at.peek()?.version ?? 0)) at.value = disk; };
  /** Undoes one of this device's own changes: out of the queue if it's still here, otherwise with core's journal. */
  async function takeBack(n: string, o: Op) {
    const left = n && !over.has(n) ? (await load()).find((x) => x.n === n) : undefined, done = n && !left ? await known(n) : undefined, only = { id: o.id, at: d.now() };
    // (another tab may have sent it and not said so yet: how it is now goes by the disk)
    const disk = await d.db.get<Item>('items', o.id); if (o.by !== d.account()) throw new CallFailed('signed_out');
    const c = changes.value.get(o.id), held = d.held(o.id).value, ahead = !!disk && disk.version > (held?.version ?? 0), now = c ? c.item && ahead ? { ...c.item, version: disk.version } : c.item : ahead ? disk : held;
    const opposite = async () => { if (!now) { if (o.did === 'make') return; throw new CallFailed('cannot', REMOVED); } await add(o.did === 'make' ? { ...only, did: 'remove', from: now, undoes: n } : { ...only, did: 'change', from: now, patch: inverse(o.from!, o.patch!), undoes: n }).landed; };
    // (made and removed before it ever left: the making goes back where it was, with all that was put in it from any tab)
    if (!n) { if (o.did === 'change') await opposite(); else if (o.took) { const x = o.took; over.delete(x.n); await edit((_, write) => { write(put(x)); }); } return; }
    if (done?.error) return;
    // (nobody's said what it came to, so it can't be known what undoing it would take with it: nothing is, and they're told where it can be)
    if (!left && !done) { asKept(o.id, disk); throw new CallFailed('cannot', `${nameOf(disk ?? o.from)} couldn’t be put back. ${UNHEARD}`); }
    if (left && !left.sent) {
      if (o.did === 'remove') {
        // (it may have begun to go as this was being worked out: then it's put back once it has gone)
        const kept = await edit((all, write) => { const x = all.find((y) => y.n === n); if (!x || x.sent) return false; write(gone(x), ...x.aside ? [put(asked(x.id, x.aside, all))] : []); return true; }); if (!kept) return takeBack(n, o);
        finished(n, { id: o.id, item: o.from ?? null }, 1); return;
      }
      return opposite();
    }
    // (several changes went as one, or its entry isn't known: the opposite change, not the whole of it, and only to what this one left. What's been changed since that this one didn't touch is no matter)
    if (o.did !== 'remove' && ((done?.merged ?? left?.merged ?? 1) > 1 || (done && !done.journal))) {
      if (done && now && (done.version !== null && now.version > done.version && !(o.patch && !apart(patched(o.from!, o.patch), now, inverse(o.from!, o.patch)).length) || touches(o.patch, done.mixed))) throw new CallFailed('cannot', SINCE); return opposite();
    }
    await add({ ...only, did: 'undo', of: n, journal: done?.journal, to: o.did === 'make' ? null : o.from, patch: o.did === 'change' ? inverse(o.from!, o.patch!) : undefined }).landed;
  }

  /* ---- sending ---- */
  let going: Promise<void> | null = null, again = false, fails = 0, full = false;
  const tryLater = (least = 0) => { d.later(() => { void flush(); }, Math.max(least, Math.min(300e3, 2000 * 2 ** Math.min(fails++, 8))) * (.8 + Math.random() * .4)); };
  function flush(): Promise<void> {
    if (going) { again = true; return going; }
    const mine = life;
    return going = (async () => {
      try { do { again = false; await d.lock('inflite:send', sendAll); } while (again); full = false; }
      // (this device's own storage wouldn't have it: everything's still here, so it's tried again)
      catch (e) { if (mine !== life) return; if ((e as Error).name === 'QuotaExceededError' && !full) { full = true; d.say('This device is full, so your changes can’t be sent from it yet. Make some room and they’ll go by themselves.'); } tryLater(); }
      finally { going = null; }
    })();
  }
  async function sendAll() {
    const mine = life;
    while (mine === life && d.account() && d.reachable()) {
      // (another tab may have signed in as someone else: never send one person's changes as another's)
      if (await d.db.get('meta', 'account') !== d.account()) return;
      const all = await load(), stuck = new Set(all.filter((o) => o.state === 'asks' || (o.state === 'refused' && o.did === 'make')).map((o) => o.id));
      const o = all.find((x) => x.state === 'waiting' && !(x.id && stuck.has(x.id))); if (!o) return;
      try { await one(o); fails = 0; }
      catch (e) {
        if (mine !== life) return; if (e instanceof DOMException) throw e; const f = failed(e); if (f.code === 'signed_out') return d.signedOut();
        // (while an account's on its way out nothing's taken. It all waits, and goes if they keep it)
        if (f.field === 'leaving') return;
        // (one that keeps breaking there doesn't hold up the rest for ever)
        if (LATER.has(f.code) && !(f.code === 'broken' && o.tries >= 4)) { if (f.code === 'broken') await mark(o, (x) => { x.tries++; }); tryLater((f.retry ?? 0) * 1000); return; }
        // (nobody who's out of a space is told that they may look at it)
        await refuse(o, f.code === 'not_allowed' && o.from && await shutOut(o.from.space).catch(() => false) ? new CallFailed(f.code, SHUT) : f);
      }
    }
  }
  const mark = (o: Op, go: (x: Op) => void) => edit((all, write) => { const x = all.find((y) => y.n === o.n); if (x) { go(x); write(put(x)); } return x; });
  async function refuse(o: Op, f: CallFailed) {
    const there = await d.db.get<Item>('items', o.id);
    await edit((all, write) => {
      const x = all.find((y) => y.n === o.n); if (!x) return;
      // (what can't be put back now never can, and nothing they wrote goes with it: it's said, and there's nothing to decide)
      if (f.code === 'cannot' && (x.did === 'undo' || x.undoes)) { write(gone(x)); d.say(`${nameOf(there ?? x.from ?? x.to)} couldn’t be put back. ${f.message}`); return; }
      write(put({ ...x, state: 'refused', code: f.code, message: f.message }));
      // (what follows it stood on a change that never happened)
      if (o.did === 'change' && there) for (const y of all) if (y.id === o.id && y.n > o.n && y.did === 'change') write(put({ ...y, from: rebased(y.from!, o.patch!, o.from!, there) }));
    }); finished(o.n, undefined, o.merged, f); d.tell({ t: 'done', n: o.n, merged: o.merged, error: { code: f.code, message: f.message } });
  }
  const refused = (e: unknown, ...codes: string[]) => { const f = failed(e); if (!codes.includes(f.code)) throw f; return f; };
  const fetched = async (id: string): Promise<Item | null> => { try { return (await d.call('items.get', { params: { id } })).item; } catch (e) { refused(e, 'not_found'); return null; } };
  /** Whether this space is one they can't get to any more. */
  const shutOut = async (space: string) => space !== 'me' && !(await d.call('spaces.list')).spaces.some((s) => s.id === space);
  /** The item as it is there now, kept here too: what's asked about it, and what's sent next, start from that. `not`: the version core has just said it isn't. */
  const newest = async (id: string, not?: number) => { const mine = life; let i = await fetched(id); if (i) await d.lock('inflite:queue', async () => { i = await latest(i!, not); if (mine !== life) return; await d.db.write([{ in: 'items', key: id, put: i }], [], d.account()); if (mine === life) d.held(id).value = i; }); return i; };
  /** An answer, or what's kept here when that's newer: word of someone's later change may have come in first. (Newer, and not what core has: InFlite was put back to an earlier day) */
  const latest = async (i: Item, not?: number): Promise<Item> => { const had = await d.db.get<Item>('items', i.id); return had && had.version > i.version && had.version !== not ? had : i; };
  /** Whether the person has removed it since: these words are kept with the removal then, when there are any. */
  const leaving = (o: Op, aside?: Aside) => edit((all, write) => { const x = all.find((y) => y.id === o.id && y.n > o.n && y.did === 'remove'); if (x && aside) write(put({ ...x, aside: x.aside ? { from: x.aside.from, patch: together(x.aside.patch, aside.patch) } : aside })); return !!x; });
  /** Nothing to send, and nothing to ask. */
  const settled = (m: Merged) => nothing(m.patch) && !m.clashes.length;
  /** Sends one. Whatever it throws leaves it in the queue. Once they've signed out nothing more is sent, said or kept, whatever comes back. */
  async function one(first: Op) {
    const mine = life; let o = first, at = o.did === 'change' || o.did === 'remove' ? await d.db.get<Item>('items', o.id) ?? await fetched(o.id) : null, told: Clash[] = [], moved = '';
    /** whether an earlier try may have done it, and only its answer was lost */ const maybe = !!first.sent;
    for (let i = 0; i < 6; i++) {
      // (its answer was lost, and it's gone: the same is asked again, as only that answer has the way back)
      const now = at ?? (!i && o.sent?.version ? { ...o.from!, version: o.sent.version } : null); let ask: { name: RouteName; a: Record<string, unknown> } | null = null, clashes: Clash[] = [];
      if (o.did === 'make') { const { id, type, title, space, sealed, starts, ends, allDay, allDayUntil, links, data } = o.from!; ask = { name: 'items.make', a: { body: { id, type, title, space, sealed, starts, ends, allDay, allDayUntil, links, data } } }; }
      else if (o.did === 'undo') {
        const it = !o.journal && o.of ? await known(o.of) : undefined, id = o.journal ?? (it?.merged === 1 ? it.journal : undefined);
        if (id) ask = { name: 'journal.undo', a: { params: { id } } };
        else {
          // (core's entry is for all that went together. This was one of them, or it can't be known that it wasn't: only its own opposite, on what they left, or else it's said that it can't be)
          const there = await d.db.get<Item>('items', o.id), left = it && it.version !== null ? there ?? await fetched(o.id) : null; if (mine !== life) return;
          if (it?.error || (it && !left && o.to === null)) return finish(o, there ?? null, mine);
          if (!left || !it || !(o.to === null || o.patch)) { asKept(o.id, there); throw new CallFailed('cannot', it && !left && o.patch ? REMOVED : UNHEARD); }
          if (touches(o.patch, it.mixed)) throw new CallFailed('cannot', SINCE);
          const x = await mark(o, (y) => { Object.assign(y, { did: y.patch ? 'change' : 'remove', from: { ...left, version: it.version }, undoes: y.of, of: undefined, to: undefined, sent: undefined }); }); if (!x) return; o = x; at = left; continue;
        }
      }
      else if (!now) { if (o.did === 'remove' || await leaving(o)) return finish(o, null, mine); const lost = await shutOut(o.from!.space); if (o.undoes) throw new CallFailed('cannot', lost ? SHUT : REMOVED); const x = await mark(o, (y) => { y.state = 'asks'; y.why = lost ? 'space' : 'gone'; }); if (x) d.tell({ t: 'queue' }); return; }
      // (what it takes back was still on its way when this was written, and is all that's changed it since: this stands on what that left)
      else if (o.undoes && now.version !== o.from!.version && (was => was?.version === now.version && !touches(o.patch, was?.mixed))(await came(o.undoes))) { const x = await mark(o, (y) => { y.from = now; }); if (!x) return; o = x; continue; }
      else if (o.undoes && now.version !== o.from!.version && !(o.did === 'change' && settled((await clever()).merge(o.from!, o.patch!, now)))) throw new CallFailed('cannot', SINCE);
      else if (o.did === 'remove') ask = { name: 'items.remove', a: { params: { id: o.id }, query: { version: now.version, ...o.all ? { all: '1' } : {} } } };
      else {
        // (nobody else has changed it: it goes as it is, unless it comes to nothing)
        const as = o.undoes ? now : o.from!, m: Merged = now.version === o.from!.version ? { patch: same(patched(as, o.patch!, ''), { ...as, updated: '' }) ? {} : o.patch!, clashes: [], over: [] } : (await clever()).merge(o.from!, o.patch!, now); clashes = m.clashes; told = m.over;
        // (it's removed next, so there's nothing to ask unless it's put back: theirs stay as they are, and these are kept for then)
        if (clashes.length && await leaving(o, { from: o.from!, patch: { data: Object.fromEntries(clashes.map((c) => [c.field, c.mine])) } })) clashes = [];
        if (clashes.length) { await mark(o, (y) => { y.state = 'asks'; y.why = 'both'; y.clashes = clashes; y.theirs = now; }); return; }
        if (m.moved !== undefined) moved = (await clever()).movedSaid(m.moved, nameOf(now), maybe);
        if (nothing(m.patch)) { if (moved) d.say(moved); return finish(o, now, mine, maybe && now.version === o.from!.version + 1 ? now.version : undefined); }
        ask = { name: 'items.change', a: { params: { id: o.id }, body: { version: now.version, ...m.patch } } };
      }
      const hash = hashOf(JSON.stringify([ask.name, ask.a])), was = o, x = await mark(o, (y) => { if (y.merged === was.merged) y.sent = { key: y.sent?.hash === hash ? y.sent.key : newId('key'), hash, ...o.did === 'remove' ? { version: now!.version } : {} }; });
      if (!x || mine !== life) return; o = x; if (x.merged !== was.merged) continue;      // (more was added to it while this was being worked out)
      try {
        const r = await (d.call as (n: RouteName, a: unknown) => Promise<{ item?: Item | null; journal?: string; entry?: { id: string } }>)(ask.name, { ...ask.a, key: o.sent!.key }); if (mine !== life) return;
        if (told.length) d.say((await clever()).overSaid(told, nameOf(now)));
        if (moved) d.say(moved);
        // (asked before, the answer is the one it was given then; and an item that's left this device since may be gone: either way, how it is now is asked for)
        const id = o.id || r.item?.id || '', is = r.item && id && (maybe || o.did === 'change' && !await d.db.get('items', id)) ? await fetched(id) : r.item ?? null; return finish(o, is, mine, o.did === 'make' ? 1 : r.item?.version ?? now?.version, o.did === 'undo' ? undefined : r.journal, now);
      } catch (e) {
        if (mine !== life) return; const f = failed(e);
        if (f.code === 'changed_elsewhere') { at = await newest(o.id, now?.version); if (o.did === 'remove' && at && !o.undoes) d.say(`${nameOf(at)} had been changed on another device. It was removed all the same.`); continue; }
        if (f.code === 'not_found' && o.did === 'change') { at = null; continue; }
        // (one from the history, whose item isn't known here, was done the first time it was asked)
        if ((f.code === 'not_found' && o.did !== 'make' && o.id) || f.code === 'already_done') return finish(o, o.did === 'remove' || !o.id ? null : await fetched(o.id), mine);
        throw f;
      }
    }
    throw new CallFailed('busy');
  }
  /** Core has it: it leaves the queue, and what comes after it is moved on to what core made of it. `mine`: whose it was as it was sent. If they've gone since, nothing's written or shown.
      `at`: the version this left itself (or removed), when it's known that anything was done. `over`: the item as this was sent to change it, when core has answered. */
  async function finish(o: Op, item: Item | null, mine: number, at = o.from?.version, journal?: string, over?: Item | null) {
    const made = o.did === 'make', done: Done = { id: o.id, item, journal, at };
    const merged = await d.lock('inflite:queue', async () => {
      if (item) done.item = item = await latest(item);
      const all = await load(), alone = item?.version === at, now = all.find((x) => x.n === o.n) ?? o, w: Write[] = [gone(o)];
      for (const x of all) if (x.id === o.id && x.n > o.n) {
        // (one that went with others is settled when the undo's sent, by what's written down here)
        if (x.did === 'undo' && x.of === o.n && !x.journal && now.merged === 1) {
          if (journal) x.journal = journal;
          else if (!item) { w.push(gone(x)); if (!made && mine === life) d.say(`${nameOf(x.to)} couldn’t be put back. ${o.did === 'remove' ? UNHEARD : REMOVED}`); continue; }
          else if (o.did === 'change') Object.assign(x, { did: 'change', from: { ...item, version: at }, patch: inverse(o.from!, o.patch!), undoes: o.n, of: undefined, to: undefined });
          else if (made) Object.assign(x, { did: 'remove', from: { ...item, version: at }, undoes: o.n, of: undefined, to: undefined });
        // (only when nobody else's change is in it. One that is stays apart from it, so that the two are put together, or it's asked, or an undo's refused; but an undo may pass one that left alone what it puts back)
        } else if (item && x.from && !x.sent && (x.did === 'change' || x.undoes) && (made || o.did === 'change') && (alone && item.version <= x.from.version + (made ? 0 : 1) || x.undoes && x.patch && !apart(x.from, item, x.patch).length)) x.from = rebased(x.from, o.patch ?? {}, o.from!, item);
        // (what nobody else had touched moves on to what core made of this all the same, or one's own words would be taken for theirs)
        else if (item && over && alone && x.from && !x.sent && x.did === 'change' && !x.undoes && o.did === 'change') x.from = (await clever()).movedOn(x.from, o, over, item);
        w.push(put(x));
      }
      const kids = o.all && !item ? within(o.id, o.from?.space, (await d.db.all<Item>('items')).map(([, i]) => i)) : []; if (kids.length) done.with = kids.map((i) => i.id);
      const aside = o.did === 'remove' ? now.aside : undefined; if (aside) { const old = (await d.db.all<{ at?: number }>('meta')).filter(([k, v]) => k.startsWith(ASIDE) && (v.at ?? 0) < d.now() - PUT_BACK); w.push(...old.map(([key]): Write => ({ in: 'meta', key })), { in: 'meta', key: ASIDE + o.id, put: { ...aside, at: d.now() } }); }
      if (o.did === 'undo' && item) w.push(...await back(item.id, all));
      if (o.did !== 'undo') w.push({ in: 'meta', key: CAME, put: [...(await d.db.get<Came[]>('meta', CAME) ?? []).filter((x) => x.n !== o.n).slice(1 - LAST), { n: o.n, merged: now.merged, version: item && at!, journal, ...item && alone && o.patch && at !== o.from!.version + 1 ? { mixed: apart(patched(o.from!, o.patch), item, o.patch) } : {} }] });
      if (o.id) w.push({ in: 'items', key: o.id, put: item ?? undefined }, ...kids.map((i): Write => ({ in: 'items', key: i.id }))); if (mine !== life) return 0;
      await d.db.write(w, [], d.account()); const left = await load(); if (mine !== life) return 0;
      batch(() => {
        if (o.id) { const was = d.held(o.id).peek() ?? o.from; d.held(o.id).value = item; for (const i of kids) d.held(i.id).value = null; d.settled(new Map([[o.id, { item, made, was, ...o.did === 'remove' ? { at: o.at, inside: kids.length, mine: o.from?.owner === o.by } : {} }], ...kids.map((i): [string, Now] => [i.id, { item: null, made: false, was: i, along: true }])])); } kept.value = left;
      });
      return now.merged;
    });
    if (!merged) return; finished(o.n, done, merged); d.tell({ t: 'done', n: o.n, done, merged });
    // (what went with a folder has come back with it)
    if (o.did === 'undo' && (!o.id || isFolder(item))) d.pull?.();
  }

  /* ---- what only the person can settle ---- */
  const isFile = (i?: Item) => i?.type === 'document' && (i.data.kind === 'file' || !!i.data.file);
  const problems: ReadonlySignal<Problem[]> = computed(() => ops.value.filter((o) => o.state !== 'waiting').map((o): Problem => {
    const item = whole(o, ops.value) ?? o.to ?? undefined, name = nameOf(item), lost = o.why === 'space', file = isFile(item), data = item?.data as Record<string, unknown> | undefined;
    return { n: o.n, id: o.id, title: item?.title ?? '', kind: o.state === 'refused' ? 'refused' : o.why === 'both' ? 'both-edited' : 'gone', clashes: o.clashes?.map((c) => ({ ...c, mine: data?.[c.field] })) ?? [], mine: item, theirs: o.theirs, was: o.from, answer: (how) => settle(o, how),
      again: !file, loses: o.did === 'make' ? 'it' : o.did === 'change' && !o.undoes ? 'change' : null, own: !file && (o.did === 'make' || o.did === 'change') && o.from!.space !== 'me' && !o.patch?.space && (lost || o.code === 'not_allowed'),
      message: o.state === 'refused' ? `${name} couldn’t be ${o.did === 'remove' ? 'removed' : o.did === 'undo' || o.undoes ? 'put back' : 'saved'}. ${o.message ?? ''}`.trim() : lost ? file ? `You can’t get to that space any more. The file is still in it, but your changes to ${name} couldn’t be saved.` : `You can’t get to that space any more, so what you wrote in ${name} couldn’t be saved there.` : o.why === 'gone' ? `${file ? 'The file ' : ''}${name} was removed on another device after you changed it here.` : `${name} was changed on another device as well as this one.` };
  }));
  async function settle(o: Op, how: Parameters<Problem['answer']>[0]) {
    const { written } = await (d.part ? d.part(() => import('./clash.ts')) : clever()); await edit(async (all, write) => {
      const x = all.find((y) => y.n === o.n); if (!x) return; const { w, go, done } = await written(x, all, how, d, () => place(placeOf(all.at(-1)))); write(...w);
      for (const y of go) if (y.state !== 'refused') finished(y.n, done, y.merged, done ? undefined : new CallFailed('cannot', 'It was let go.'));
    });
    void flush();
  }

  /* ---- what a person does ---- */
  const base = (id: string): Item => { const c = changes.value.get(id), i = c ? c.item : d.held(id).peek() ?? d.seen(id); if (!i) throw new CallFailed('not_found'); return i; };
  function put1(x: Parameters<typeof add>[0]): Change { const a = add(x); a.landed.then(() => flush(), () => {}); return given(a); }
  function make(x: NewItem): Change { const id = x.id ?? newId(x.type), at = d.now(); d.held(id); return put1({ id, did: 'make', at, from: drafted({ ...x, id }, d.account(), iso(at)) }); }
  /** `from`: the item as the person was looking at it, when what's here now has moved on from that. Two people's words are then never written over. */
  const change = (id: string, patch: Patch, from?: Item): Change => put1({ id, did: 'change', at: d.now(), from: from ?? base(id), patch });
  /** `all`: a folder, and everything in it. Without it, one with anything in it is refused there. */
  function remove(id: string, { all }: { all?: boolean } = {}): Change {
    const from = base(id), a = add({ id, did: 'remove', at: d.now(), from, ...all && isFolder(from) ? { all } : {} }), mine = life; a.landed.then(() => flush(), () => {});
    // (written down first, as anything is. What's in it is looked for then: what's here, with what's been changed or made here)
    if (a.o.all) void d.db.all<Item>('items').then(async (had) => {
      if (mine !== life) return; const c = changes.peek(), kids = within(id, from.space, [...had.flatMap(([k, i]) => c.has(k) ? [] : [i]), ...[...c.values()].flatMap((x) => x.item ?? [])]); if (!kids.length) return;
      const know = (o: Op): Op => o.n === a.o.n ? { ...o, with: kids.map((i) => i.id) } : o; batch(() => { for (const i of kids) { const s = d.held(i.id); if (s.peek() === undefined && !c.get(i.id)?.made) s.value = i; } fresh.value = fresh.value.map(know); kept.value = kept.value.map(know); });
      await a.kept; await edit((ops, write) => { for (const o of ops) if (o.n === a.o.n) write(put(know(o))); });
    }).catch(() => {});
    return given(a);
  }
  /** Takes back a removal made here that core hasn't had yet, or whose answer hasn't come. False: there's none, so it's core's to put back. */
  async function unremove(id: string): Promise<boolean> { const o = (await load()).filter((x) => x.id === id && x.did === 'remove' && x.state === 'waiting').at(-1); if (!o) return false; await takeBack(o.n, o); void flush(); return true; }
  /** By its journal entry: a change made by a rule, another person or another device. */
  async function undoEntry(journal: string): Promise<Done> {
    const mine = life; try { const r = await d.call('journal.undo', { params: { id: journal } }), id = r.entry.item ?? ''; if (mine !== life) throw new CallFailed('signed_out'); if (id) { const was = d.held(id).peek() ?? undefined; await edit(async (all, write) => { if (r.item) r.item = await latest(r.item); write({ in: 'items', key: id, put: r.item ?? undefined }, ...r.item ? await back(id, all) : []); }); batch(() => { d.held(id).value = r.item; d.settled(new Map([[id, { item: r.item, made: false, was }]])); }); if (isFolder(r.item)) d.pull?.(); void flush(); } return { id, item: r.item, ...(r.left?.length ? { left: r.left } : {}) }; }
    catch (e) { const f = failed(e); if (f.code !== 'offline' || mine !== life) throw f; await add({ id: '', did: 'undo', at: d.now(), journal }).landed; void flush(); return { id: '', item: null }; }
  }

  return {
    ops, changes, waiting, ready: () => { (d.part ? d.part.later(() => import('./clash.ts')) : clever()).catch(() => {}); }, unwritten, writing, problems, show, flush, make, change, remove, unremove, undoEntry,
    /** another tab sent it, or heard */
    heard(m: { t: 'done'; n: string; done?: Done; merged: number; error?: { code: string; message: string } }) { finished(m.n, m.done, m.merged, m.error && new CallFailed(m.error.code as CallFailed['code'], m.error.message)); },
    /** forgets what's in memory; what's kept is the store's to delete */
    forget() { life++; batch(() => { kept.value = []; fresh.value = []; }); for (const all of waiters.values()) for (const w of all) w.no(new CallFailed('signed_out')); waiters.clear(); over.clear(); fails = 0; },
  };
}
