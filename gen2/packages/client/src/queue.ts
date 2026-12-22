// Changes made here that core hasn't had yet. They show at once, survive closing, go in the order they were made, and
// each is done once. When someone else has changed the same thing they're put together field by field; where both
// wrote words, the person is asked. Several tabs share one queue: one sends at a time.
import { batch, computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import type { Item, NewItem, RouteName } from '@inflite/contract';
import { drafted, inverse, merge, nothing, patched, rebased, same, together, type Clash, type Patch } from './apply.ts';
import { CallFailed, failed, newId, type Call } from './call.ts';
import type { Db, Write } from './db.ts';
import type { Changes, Now } from './overlay.ts';

export interface Op {
  /** its place in the queue, and its name */
  n: string; id: string; did: 'make' | 'change' | 'remove' | 'undo'; at: number;
  /** make: the item itself. change, remove: the item as this device was looking at it */
  from?: Item;
  patch?: Patch; /** how many of the person's changes are in this one */ merged: number;
  /** undo: the change it takes back, by its journal entry or its place here, and what that leaves if it's known */
  journal?: string; of?: string; to?: Item | null;
  /** the last request sent for it: the same one goes with the same key, so it's done once */
  sent?: { key: string; hash: string }; tries: number;
  state: 'waiting' | 'asks' | 'refused'; why?: 'gone' | 'both'; clashes?: Clash[]; theirs?: Item; message?: string; code?: string;
}
export interface Done { id: string; item: Item | null; /** the way back, when core gave one */ journal?: string }
/** What a change gives back straight away. `saved` settles once core has it, however long that is. */
export interface Change { id: string; saved: Promise<Done>; /** settles once it's written on this device: closing now loses nothing */ kept: Promise<void>; undo(): Promise<void> }
/** Something only the person can settle. */
export interface Problem {
  n: string; id: string; title: string; kind: 'both-edited' | 'gone' | 'refused'; message: string;
  /** both-edited: which field, and each side's words */
  clashes: Clash[]; mine?: Item; theirs?: Item; /** how it was before either */ was?: Item;
  /** both-edited: keep `mine`, keep `theirs`, or `both` (this device's words go in a copy); or a patch that puts them together.
   *  gone and refused: `again` (gone: as a new one), or `drop` */
  answer(how: 'mine' | 'theirs' | 'both' | 'again' | 'drop' | Patch): Promise<void>;
}
export interface QueueDeps {
  db: Db; call: Call; now(): number; account(): string;
  /** one at a time, across every tab */
  lock<T>(name: string, go: () => Promise<T>): Promise<T>;
  /** false while the device knows it has no connection */
  reachable(): boolean; later(go: () => void, ms: number): void;
  /** this item as core last had it */
  held(id: string): Signal<Item | null | undefined>;
  /** the item as an answer on this device had it, for one that has no copy of its own here */
  seen(id: string): Item | null;
  /** core has it now: answers on the screen are put right in the same moment */
  settled(all: Map<string, Now>): void;
  tell(m: { t: 'queue' } | { t: 'done'; n: string; done?: Done; merged: number; error?: { code: string; message: string } }): void;
  say(text: string, undo?: () => void): void; signedOut(): void;
}
const iso = (t: number) => new Date(t).toISOString();
/** Enough to tell one request from another, without keeping it twice. */
export function hashOf(s: string) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return `${s.length.toString(36)}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`; }
const nameOf = (i?: Item | null) => i?.sealed ? 'A sealed note' : i?.title ? `“${[...i.title].slice(0, 60).join('')}”` : 'Something without a title';
/** Not now, but it may well work later. */
const LATER = new Set(['offline', 'busy', 'slow_down', 'source_down', 'source_signed_out', 'broken']);
const FIELD: Record<string, string> = { title: 'title', when: 'time', space: 'space', location: 'place', due: 'date', done: 'tick', amount: 'amount' };

export function queue(d: QueueDeps) {
  const kept = signal<Op[]>([]), fresh = signal<Op[]>([]), ops = computed(() => fresh.value.length ? [...kept.value, ...fresh.value] : kept.value);
  let life = 0, last = 0; const waiters = new Map<string, { ok(x: Done): void; no(e: Error): void }[]>(), over = new Map<string, { done?: Done; merged: number; error?: CallFailed }>();
  /** Every item with something waiting, as it will be. */
  const changes: ReadonlySignal<Changes> = computed(() => {
    const all = new Map<string, Now>();
    for (const o of ops.value) {
      if (o.state === 'refused' || !o.id) continue;
      const had = all.get(o.id), from = had ? had.item : d.held(o.id).value ?? o.from, was = had?.was ?? from ?? undefined, made = had?.made ?? false;
      if (o.did === 'make') all.set(o.id, { item: o.from!, made: true });
      else if (o.did === 'remove') all.set(o.id, { item: null, made, was });
      else if (o.did === 'undo') { if (o.to !== undefined) all.set(o.id, { item: o.to, made, was }); }
      else if (from) all.set(o.id, { item: patched(from, o.patch!, iso(o.at)), made, was });
    }
    return all;
  });
  const waiting = computed(() => ops.value.filter((o) => o.state === 'waiting').length);

  const load = async () => (await d.db.all<Op>('queue')).map(([, o]) => o);
  const put = (o: Op): Write => ({ in: 'queue', key: o.n, put: o }), gone = (o: Op): Write => ({ in: 'queue', key: o.n });
  async function show() { const mine = life, all = await load(); if (mine === life) { for (const o of all) if (o.id) d.held(o.id); kept.value = all; } }
  /** Changes the queue, alone, and shows how it is after. */
  const edit = <T>(go: (all: Op[], write: (...w: Write[]) => void) => T | Promise<T>): Promise<T> => {
    const mine = life;
    return d.lock('inflite:queue', async () => {
      if (mine !== life) throw new CallFailed('signed_out'); const all = await load(), w: Write[] = [], r = await go(all, (...x) => { w.push(...x); });
      if (mine !== life) throw new CallFailed('signed_out'); await d.db.write(w); await show(); if (w.length) d.tell({ t: 'queue' }); return r;
    });
  };
  const place = (after = 0) => { last = Math.max(d.now(), last + 1, after + 1); return `${String(last).padStart(15, '0')}.${newId('key').slice(0, 6)}`; };
  const placeOf = (o?: Op) => o ? Number(o.n.split('.')[0]) : 0;

  /** Adds a change, into the last one for the same item when that hasn't gone yet. Gives the place it landed in. */
  async function add(o: Op): Promise<string> {
    fresh.value = [...fresh.value, o]; const mine = life;
    try {
      const n = await edit(async (all, write) => {
        const before = all.filter((x) => x.id === o.id).at(-1), open = before && !before.sent && before.state === 'waiting' ? before : undefined;
        let at: Op | null = { ...o, n: place(placeOf(all.at(-1))) };
        if (open?.did === 'make' && o.did === 'change') at = { ...open, from: patched(open.from!, o.patch!, open.from!.updated), merged: open.merged + 1 };
        else if (open?.did === 'make' && o.did === 'remove') { write(gone(open)); at = null; finished(open.n, undefined, open.merged, new CallFailed('already_done', 'It was removed before it was saved.')); }
        else if (open?.did === 'change' && o.did === 'change') {
          const patch = together(open.patch!, o.patch!); at = { ...open, patch, merged: open.merged + 1, at: o.at };
          if (same(patched(open.from!, patch, ''), { ...open.from!, updated: '' })) { write(gone(open)); at = null; finished(open.n, { id: o.id, item: open.from! }, open.merged + 1); }
        } else if (open?.did === 'change' && o.did === 'remove') { write(gone(open)); at.from = open.from; finished(open.n, { id: o.id, item: null }, open.merged); }
        if (at) write(put(at)); return at?.n ?? '';
      });
      return n;
    } catch (e) { if (mine === life && !(e instanceof CallFailed)) d.say('That couldn’t be kept on this device, so it hasn’t been saved. Try again.'); throw failed(e); }
    finally { if (mine === life) batch(() => { fresh.value = fresh.value.filter((x) => x.n !== o.n); }); }
  }
  function finished(n: string, done: Done | undefined, merged: number, error?: CallFailed) {
    over.set(n, { done, merged, error }); if (over.size > 200) over.delete(over.keys().next().value!);
    for (const w of waiters.get(n) ?? []) if (error) w.no(error); else w.ok(done!); waiters.delete(n);
  }
  const outcome = (n: string) => new Promise<Done>((ok, no) => { const o = over.get(n); if (o) return o.error ? no(o.error) : ok(o.done!); waiters.set(n, [...waiters.get(n) ?? [], { ok, no }]); });
  function given(id: string, landed: Promise<string>, o: Op): Change {
    const saved = landed.then((n) => n ? outcome(n) : { id, item: null }); saved.catch(() => {});
    const kept = landed.then(() => {}); kept.catch(() => {});
    return { id, saved, kept, undo: async () => { await takeBack(await landed, o); void flush(); } };
  }
  /** Undoes one of this device's own changes: out of the queue if it's still here, otherwise with core's journal. */
  async function takeBack(n: string, o: Op) {
    const opposite = (item: Item): Omit<Op, 'n'> => o.did === 'make' ? { id: o.id, did: 'remove', at: d.now(), from: item, merged: 1, tries: 0, state: 'waiting' } : { id: o.id, did: 'change', at: d.now(), from: item, patch: inverse(o.from!, o.patch!), merged: 1, tries: 0, state: 'waiting' };
    const now = changes.value.get(o.id)?.item ?? d.held(o.id).value, done = over.get(n);
    if (!n) { if (o.did === 'change' && now) await add({ ...opposite(now), n: place() }); return; }
    if (done?.error) return;
    const left = done ? null : (await load()).find((x) => x.n === n);
    if (left && !left.sent) {
      if (o.did === 'remove') { await edit((all, write) => { const x = all.find((y) => y.n === n); if (x) write(gone(x)); }); finished(n, { id: o.id, item: o.from ?? null }, 1); return; }
      if (now) await add({ ...opposite(now), n: place() }); return;
    }
    // (several changes went as one, or its entry isn't known: the opposite change, not the whole of it)
    if (o.did !== 'remove' && ((done?.merged ?? left?.merged ?? 1) > 1 || (done && !done.done?.journal))) { if (now) await add({ ...opposite(now), n: place() }); return; }
    await add({ n: place(), id: o.id, did: 'undo', at: d.now(), of: n, journal: done?.done?.journal, to: o.did === 'make' ? null : o.from, merged: 1, tries: 0, state: 'waiting' });
  }

  /* ---- sending ---- */
  let going: Promise<void> | null = null, again = false, fails = 0;
  function flush(): Promise<void> {
    if (going) { again = true; return going; }
    return going = (async () => { try { do { again = false; await d.lock('inflite:send', sendAll); } while (again); } finally { going = null; } })();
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
        const f = failed(e); if (mine !== life) return; if (f.code === 'signed_out') return d.signedOut();
        // (one that keeps breaking there doesn't hold up the rest for ever)
        if (LATER.has(f.code) && !(f.code === 'broken' && o.tries >= 4)) { if (f.code === 'broken') await mark(o, (x) => { x.tries++; }); d.later(() => { void flush(); }, Math.max((f.retry ?? 0) * 1000, Math.min(300e3, 2000 * 2 ** Math.min(fails++, 8))) * (.8 + Math.random() * .4)); return; }
        await refuse(o, f);
      }
    }
  }
  const mark = (o: Op, go: (x: Op) => void) => edit((all, write) => { const x = all.find((y) => y.n === o.n); if (x) { go(x); write(put(x)); } return x; });
  async function refuse(o: Op, f: CallFailed) {
    const there = await d.db.get<Item>('items', o.id);
    await edit((all, write) => {
      const x = all.find((y) => y.n === o.n); if (!x) return; write(put({ ...x, state: 'refused', code: f.code, message: f.message }));
      // (what follows it stood on a change that never happened)
      if (o.did === 'change' && there) for (const y of all) if (y.id === o.id && y.n > o.n && y.did === 'change') write(put({ ...y, from: rebased(y.from!, o.patch!, o.from!, there) }));
    }); finished(o.n, undefined, o.merged, f); d.tell({ t: 'done', n: o.n, merged: o.merged, error: { code: f.code, message: f.message } });
  }
  const refused = (e: unknown, ...codes: string[]) => { const f = failed(e); if (!codes.includes(f.code)) throw f; return f; };
  const fetched = async (id: string): Promise<Item | null> => { try { return (await d.call('items.get', { params: { id } })).item; } catch (e) { refused(e, 'not_found'); return null; } };
  /** The item as it is there now, kept here too: what's asked about it, and what's sent next, start from that. */
  const newest = async (id: string) => { const mine = life, i = await fetched(id); if (i && mine === life) { await d.db.write([{ in: 'items', key: id, put: i }]); if (mine === life) d.held(id).value = i; } return i; };
  /** Sends one. Whatever it throws leaves it in the queue. */
  async function one(first: Op) {
    let o = first, at = o.did === 'change' || o.did === 'remove' ? await d.db.get<Item>('items', o.id) ?? await fetched(o.id) : null, told: Clash[] = [];
    for (let i = 0; i < 6; i++) {
      const now = at; let ask: { name: RouteName; a: Record<string, unknown> } | null = null, clashes: Clash[] = [];
      if (o.did === 'make') { const { id, type, title, space, sealed, starts, ends, allDay, allDayUntil, links, data } = o.from!; ask = { name: 'items.make', a: { body: { id, type, title, space, sealed, starts, ends, allDay, allDayUntil, links, data } } }; }
      else if (o.did === 'undo') { if (!o.journal) return finish(o, d.held(o.id).value ?? null); ask = { name: 'journal.undo', a: { params: { id: o.journal } } }; }
      else if (!now) { if (o.did === 'remove') return finish(o, null); const x = await mark(o, (y) => { y.state = 'asks'; y.why = 'gone'; }); if (x) d.tell({ t: 'queue' }); return; }
      else if (o.did === 'remove') ask = { name: 'items.remove', a: { params: { id: o.id }, query: { version: now.version } } };
      else {
        const m = merge(o.from!, o.patch!, now); clashes = m.clashes; told = m.over;
        if (clashes.length) { await mark(o, (y) => { y.state = 'asks'; y.why = 'both'; y.clashes = clashes; y.theirs = now; }); return; }
        if (nothing(m.patch)) return finish(o, now);
        ask = { name: 'items.change', a: { params: { id: o.id }, body: { version: now.version, ...m.patch } } };
      }
      const hash = hashOf(JSON.stringify([ask.name, ask.a])), was = o, x = await mark(o, (y) => { if (y.merged === was.merged) y.sent = { key: y.sent?.hash === hash ? y.sent.key : newId('key'), hash }; });
      if (!x) return; o = x; if (x.merged !== was.merged) continue;      // (more was added to it while this was being worked out)
      try {
        const r = await (d.call as (n: RouteName, a: unknown) => Promise<{ item?: Item | null; journal?: string; entry?: { id: string } }>)(ask.name, { ...ask.a, key: o.sent!.key });
        if (told.length) d.say(`${nameOf(now)} was changed on another device too. The ${told.map((c) => FIELD[c.field] ?? c.field).join(' and ')} from this one ${told.length > 1 ? 'were' : 'was'} kept.`);
        return finish(o, r.item ?? null, o.did === 'undo' ? undefined : r.journal);
      } catch (e) {
        const f = failed(e);
        if (f.code === 'changed_elsewhere') { at = await newest(o.id); if (o.did === 'remove' && at) d.say(`${nameOf(at)} had been changed on another device. It was removed all the same.`); continue; }
        if (f.code === 'not_found' && o.did === 'change') { at = null; continue; }
        if ((f.code === 'not_found' && o.did !== 'make') || f.code === 'already_done') return finish(o, o.did === 'remove' ? null : await fetched(o.id));
        throw f;
      }
    }
    throw new CallFailed('busy');
  }
  /** Core has it: it leaves the queue, and what comes after it is moved on to what core made of it. */
  async function finish(o: Op, item: Item | null, journal?: string) {
    const made = o.did === 'make', done: Done = { id: o.id, item, journal };
    const merged = await d.lock('inflite:queue', async () => {
      const mine = life, all = await load(), now = all.find((x) => x.n === o.n) ?? o, w: Write[] = [gone(o)];
      for (const x of all) if (x.id === o.id && x.n > o.n) {
        if (x.did === 'undo' && x.of === o.n && !x.journal) {
          if (journal && now.merged === 1) x.journal = journal;
          else if (!item) { w.push(gone(x)); continue; }
          else if (o.did === 'change') Object.assign(x, { did: 'change', from: item, patch: inverse(o.from!, o.patch!), of: undefined, to: undefined });
          else if (made) Object.assign(x, { did: 'remove', from: item, of: undefined, to: undefined });
        } else if (item && x.from && !x.sent) x.from = x.did === 'change' && (made || o.did === 'change') ? rebased(x.from, o.patch ?? {}, o.from!, item) : x.from;
        w.push(put(x));
      }
      if (o.id) w.push({ in: 'items', key: o.id, put: item ?? undefined }); if (mine !== life) return 0;
      await d.db.write(w); const left = await load(); if (mine !== life) return 0;
      batch(() => { if (o.id) { const was = d.held(o.id).peek() ?? o.from; d.held(o.id).value = item; d.settled(new Map([[o.id, { item, made, was }]])); } kept.value = left; });
      return now.merged;
    });
    if (!merged) return; finished(o.n, done, merged); d.tell({ t: 'done', n: o.n, done, merged });
  }

  /* ---- what only the person can settle ---- */
  const problems: ReadonlySignal<Problem[]> = computed(() => ops.value.filter((o) => o.state !== 'waiting').map((o): Problem => {
    const item = o.did === 'change' && o.from ? patched(o.from, o.patch!, iso(o.at)) : o.from, name = nameOf(item);
    return { n: o.n, id: o.id, title: item?.title ?? '', kind: o.state === 'refused' ? 'refused' : o.why === 'gone' ? 'gone' : 'both-edited', clashes: o.clashes ?? [], mine: item, theirs: o.theirs, was: o.from, answer: (how) => settle(o, how),
      message: o.state === 'refused' ? `${name} couldn’t be ${o.did === 'remove' ? 'removed' : o.did === 'undo' ? 'put back' : 'saved'}. ${o.message ?? ''}`.trim() : o.why === 'gone' ? `${name} was removed on another device after you changed it here.` : `${name} was changed on another device as well as this one.` };
  }));
  async function settle(o: Op, how: Parameters<Problem['answer']>[0]) {
    let copy: Item | undefined;
    await edit((all, write) => {
      const x = all.find((y) => y.n === o.n), rest = all.filter((y) => y.id === o.id && y.n > o.n); if (!x) return;
      const drop = (...some: Op[]) => { for (const y of some) { write(gone(y)); if (y.state === 'waiting' || y.state === 'asks') finished(y.n, undefined, y.merged, new CallFailed('cannot', 'It was let go.')); } };
      if (x.state === 'refused') { if (how === 'again') write(put({ ...x, state: 'waiting', sent: undefined, tries: 0, message: undefined, code: undefined })); else drop(x, ...(x.did === 'make' ? rest : [])); return; }
      if (x.why === 'gone') { if (how === 'again') copy = rest.reduce((i, y) => y.patch ? patched(i, y.patch) : i, patched(x.from!, x.patch!)); drop(x, ...rest); return; }
      const next: Op = { ...x, state: 'waiting', why: undefined, clashes: undefined, theirs: undefined, sent: undefined }, theirs = x.theirs!;
      if (typeof how === 'object') { write(put({ ...next, from: theirs, patch: how })); return; }
      if (how === 'mine') { write(put({ ...next, from: agreed(x, theirs) })); return; }
      if (how === 'both') copy = patched(x.from!, x.patch!);
      const data = Object.fromEntries(Object.entries(x.patch!.data ?? {}).filter(([k]) => !x.clashes!.some((c) => c.field === k))), patch = { ...x.patch!, data };
      if (!Object.keys(data).length) delete (patch as Patch).data;
      if (nothing(patch)) { write(gone(x)); finished(x.n, { id: x.id, item: theirs }, x.merged); } else write(put({ ...next, patch }));
      // (what was typed after it stands on words that aren't there any more)
      for (const y of rest) if (y.did === 'change') write(put({ ...y, from: theirs, patch: { ...y.patch!, data: Object.fromEntries(Object.entries(y.patch!.data ?? {}).filter(([k]) => !x.clashes!.some((c) => c.field === k))) } }));
    });
    if (copy) { const { type, title, sealed, starts, ends, allDay, allDayUntil, links, data } = copy; make({ type, title: how === 'both' && title && !sealed ? `${title} (from this device)` : title, space: copy.space, sealed, starts, ends, allDay, allDayUntil, links, data } as NewItem); }
    void flush();
  }
  /** The item as this device saw it, but with the clashing words as they are there: so this device's now simply follow them. */
  const agreed = (x: Op, theirs: Item): Item => ({ ...x.from!, sealed: theirs.sealed, data: { ...x.from!.data, ...Object.fromEntries(x.clashes!.map((c) => [c.field, (theirs.data as Record<string, unknown>)[c.field]])) } } as Item);

  /* ---- what a person does ---- */
  const base = (id: string): Item => { const c = changes.value.get(id), i = c ? c.item : d.held(id).peek() ?? d.seen(id); if (!i) throw new CallFailed('not_found'); return i; };
  function put1(o: Op): Change { const landed = add(o); landed.then(() => flush(), () => {}); return given(o.id, landed, o); }
  function make(x: NewItem): Change { const id = x.id ?? newId(x.type), at = d.now(); d.held(id); return put1({ n: place(), id, did: 'make', at, from: drafted({ ...x, id }, d.account(), iso(at)), merged: 1, tries: 0, state: 'waiting' }); }
  /** `from`: the item as the person was looking at it, when what's here now has moved on from that. Two people's words are then never written over. */
  const change = (id: string, patch: Patch, from?: Item): Change => put1({ n: place(), id, did: 'change', at: d.now(), from: from ?? base(id), patch, merged: 1, tries: 0, state: 'waiting' });
  const remove = (id: string): Change => put1({ n: place(), id, did: 'remove', at: d.now(), from: base(id), merged: 1, tries: 0, state: 'waiting' });
  /** By its journal entry: a change made by a rule, another person or another device. */
  async function undoEntry(journal: string): Promise<Done> {
    try { const r = await d.call('journal.undo', { params: { id: journal } }), id = r.entry.item ?? ''; if (id) { const was = d.held(id).peek() ?? undefined; await d.db.write([{ in: 'items', key: id, put: r.item ?? undefined }]); batch(() => { d.held(id).value = r.item; d.settled(new Map([[id, { item: r.item, made: false, was }]])); }); } return { id, item: r.item }; }
    catch (e) { const f = failed(e); if (f.code !== 'offline') throw f; await add({ n: place(), id: '', did: 'undo', at: d.now(), journal, merged: 1, tries: 0, state: 'waiting' }); void flush(); return { id: '', item: null }; }
  }

  return {
    ops, changes, waiting, problems, show, flush, make, change, remove, undoEntry,
    /** another tab sent it, or heard */
    heard(m: { t: 'done'; n: string; done?: Done; merged: number; error?: { code: string; message: string } }) { finished(m.n, m.done, m.merged, m.error && new CallFailed(m.error.code as CallFailed['code'], m.error.message)); },
    /** forgets what's in memory; what's kept is the store's to delete */
    forget() { life++; batch(() => { kept.value = []; fresh.value = []; }); for (const all of waiters.values()) for (const w of all) w.no(new CallFailed('signed_out')); waiters.clear(); over.clear(); fails = 0; },
  };
}
