// What's kept for oneself: the keys this person trusts, each group's list, and what they're writing. It's sealed to nobody else, changed here at once, sent
// after, and the same on every device. Two devices may each have changed one: what the other made comes by chat.sync (wire.ts puts it beside ours, as
// `theirs`), and the two are put together here before ours is sent again. A box opens only with the number it was sealed for, which is one more than the one
// it was made from: so a row that's `mine` has the number it will have once it's sent.
//
// InFlite can't make a box that opens, but it could give back an older one, or none, and somebody whose keys were forgotten would trust the next one they're
// shown. So for the keys and the lists, what this device has isn't let go of for one that doesn't open or that's older: it's put back.
//
// The files of what's being written stay on this device, in `files`, sealed as they'll go (media.ts). `strip:<chat>` says which they are, and is never sent.
import type { ReadonlySignal } from '@preact/signals';
import { CallFailed, failed, type Call } from '@inflite/client';
import { LockError, openKept, sealKept, type Mine } from '@inflite/crypto';
import type { Draft, Put, Sent } from './index.ts';
import { inShort } from './body.ts';
import type { Media } from './media.ts';
import type { ChatDb, Kept, Write } from './store.ts';

export interface KeepingDeps {
  db: ChatDb; call: Call; lock<T>(name: string, go: () => Promise<T>): Promise<T>; /** this person's Chat keys, the one in use first */ me(): Promise<Mine[]>; /** looks at them again, in case another device has put a new one in their place */ renew?(): Promise<unknown>;
  /** two devices' `keys` put together (trust.ts, `merged`). A group's list and a draft are seen to here */ together(mine: unknown, theirs: unknown): unknown;
  /** asks InFlite for what's new (wire.ts), when it won't have ours because another device's came first */ look(): Promise<void>;
  files: Pick<Media, 'ready' | 'knows' | 'file' | 'drop'>; online: ReadonlySignal<boolean>; /** the page is being looked at: when it's put away, nothing waits */ seen: ReadonlySignal<boolean>; now?(): number; pause?(ms: number): Promise<unknown>;
}
export interface Keeping {
  /** `keys` or `list:<chat>`, opened, as this device has it now. Null: there's none, or it's put away. It isn't to be changed: see `change`. */ get<T>(name: string): Promise<T | null>;
  /** Changes it here at once, in one tab at a time, and sends it after. `to` may give back the very thing it was given, and then nothing's done. */ change<T>(name: string, to: (was: T | null) => T | null): Promise<T | null>;
  /** Hears the name of each that's changed, and whether that was done in this tab. */ heard(f: (name: string, here: boolean) => void): () => void;
  /** What's being written in a chat, its files too, as it is now. */ draft(chat: string): Promise<Draft | null>; /** once what's been written so far is on this device */ written(chat: string): Promise<void>;
  /** The same in one line, for the list. '' when there's nothing, or it can't be opened. */ brief(chat: string): Promise<string>;
  /** As it's typed. Settles once it's on this device, and throws only for a file that can't be sent, when the words are kept all the same. An empty one puts it away: when it's
   *  been said, that comes after it's in `out`, so that its files are known to be wanted. */ write(chat: string, what: Draft): Promise<void>;
  /** Sends whatever hasn't been. */ flush(): Promise<void>; stop(): void;
}
/** The ones that nothing may be taken out of by InFlite. */
export const isGuarded = (name: string) => /^(keys$|list:)/.test(name);
/** Held while any of it's read and then written. */
export const KEEPING = 'inflite:chat:kept', isSent = (name: string) => /^(keys$|(list|draft):)/.test(name);
const SENDING = 'inflite:chat:keep', /** how long after the last letter a draft's sent */ RESTS = 1500, SELDOM = 60e3, DAY = 864e5;

interface Writing { v: 1; t: string; re?: string; card?: Draft['card']; at?: Draft['at']; /** when, in ms */ when: number }
interface Strip { v: 1; files: { put: string; sent: Sent }[]; /** what's too long to be kept with InFlite, so only this device has it */ long?: Writing }
const big = (e: unknown) => e instanceof LockError && e.code === 'too_big', same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b), bare = ({ when: _, ...x }: Writing) => x;
const writing = (x: unknown): Writing | null => { const w = x as Partial<Writing> | null; return w && typeof w === 'object' && typeof w.t === 'string' ? { v: 1, when: 0, ...w, t: w.t } : null; };

export function keeping(d: KeepingDeps): Keeping {
  const { db } = d, now = d.now ?? Date.now, pause = d.pause ?? ((ms: number) => new Promise((ok) => { setTimeout(ok, ms); }));
  let over = false; const hearers = new Set<(name: string, here: boolean) => void>(), /** those opened already */ known = new Map<string, { box: string; version: number; v: unknown }>(), renewed = new Set<string>();
  /** Null: it's put away. Undefined: none of their keys opens it, and none ever will. */
  async function opened(name: string, box: string, version: number): Promise<unknown> {
    if (!box) return null; const had = known.get(name); if (had?.box === box && had.version === version) return had.v;
    const go = async () => { try { const v = await openKept(await d.me(), name, version, box); known.set(name, { box, version, v }); return v; } catch (e) { if (e instanceof LockError) return undefined; throw e; } }, v = await go();
    // (locked by a device that has a newer key than this one: without it this would put its own in place of what that one knows. It looks once for each)
    if (v !== undefined || !isGuarded(name) || !d.renew || renewed.has(box)) return v; renewed.add(box); // (when it couldn't look, that's known of neither: the box waits, and it's looked for again)
    try { await d.renew(); } catch (e) { renewed.delete(box); throw e; } return go();
  }
  const sealed = async (name: string, version: number, v: unknown) => { if (v === null) return ''; const [me] = await d.me(); if (!me) throw new LockError('missing'); const box = await sealKept(me, name, version, v as object); known.set(name, { box, version, v }); return box; };
  const rowOf = async (name: string) => { const k = await db.get('kept', name); return k && { ...k, v: await opened(name, k.box, k.version) }; };
  let mine = 0; const write = async (w: Write[]) => { mine++; try { await db.write(w); } finally { mine--; } };
  const off = db.heard((all) => { for (const x of all) if (x.in === 'kept' && !('clear' in x)) { const name = 'put' in x ? x.put.name : x.drop, here = mine > 0; for (const f of hearers) f(name.replace(/^strip:/, 'draft:'), here); if (!here && 'put' in x && x.put.theirs) void settle(name).catch(() => again(RESTS)); } });

  type Row = NonNullable<Awaited<ReturnType<typeof rowOf>>>;
  const get = async <T>(name: string): Promise<T | null> => { const k = await rowOf(name); /* (one that can't be told yet leaves what's here as it is) */ return (k?.theirs ? await settle(name).catch((e) => { if (k.v === undefined || k.v === null) throw e; return k.v; }) : k?.v) as T | null | undefined ?? null; };
  const change = <T>(name: string, to: (was: T | null) => T | null): Promise<T | null> => d.lock(KEEPING, async () => {
    let k = await rowOf(name); /* (theirs may not be told yet: ours is changed all the same, and they're put together when it is) */ if (k?.theirs) { const had = k; k = await settled(had).catch((e) => { if (had.v === undefined || had.v === null) throw e; return had; }); } const was = (k?.v ?? null) as T | null, v = to(was); if (v === was || over) return was;
    const version = !k ? 1 : k.mine ? k.version : k.version + 1; await write([{ in: 'kept', put: { name, box: await sealed(name, version, v), version, mine: true, ...(k?.sent ? { sent: k.sent } : {}), ...(k?.top ? { top: k.top } : {}), ...(k?.theirs ? { theirs: k.theirs } : {}) } }]);
    if (isSent(name)) soon(name.startsWith('draft:') ? RESTS : 0); return v;
  });

  /* ---- sending ---- */
  /** Which of two devices' to have. What's put away never wins over what's been changed since: whoever put it away hadn't seen that. */
  function both(name: string, ours: unknown, theirs: unknown): unknown {
    if (ours === null || theirs === null) return ours ?? theirs; if (name === 'keys') return d.together(ours, theirs);
    if (name.startsWith('list:')) return (theirs as { n: number }).n > (ours as { n: number }).n ? theirs : ours; return (writing(theirs)?.when ?? 0) > (writing(ours)?.when ?? 0) ? theirs : ours;
  }
  /** Another device's put with ours. The lock's held. */
  async function settled(k: Row): Promise<Row> {
    // (`top`: the highest it's been. InFlite saying there's none, and then showing an old one again, doesn't make the old one new)
    const { name, theirs } = k, seen = Math.max(k.top ?? 0, k.version - (k.mine ? 1 : 0)), there = await opened(name, theirs!.box, theirs!.version), is = there !== undefined && same(k.v, there), was = !is && !!k.v && isGuarded(name) && (!there || theirs!.version <= seen), /* one of ours that got there, unheard: what's here was made since */ old = !!k.mine && !!k.sent?.includes(theirs!.box), v = was || old || !there && k.mine ? k.v ?? null : k.mine ? both(name, k.v ?? null, there) : there;
    const at = is || !was && same(v, there) ? { name, box: theirs!.box, version: theirs!.version } : { name, box: await sealed(name, theirs!.version + 1, v), version: theirs!.version + 1, mine: true as const };
    const put: Kept = { ...at, ...(isGuarded(name) && seen > at.version ? { top: seen } : {}) }; if (!over) await write([{ in: 'kept', put }]); if (at.mine) soon(0); return { ...put, v };
  }
  const settle = (name: string) => d.lock(KEEPING, async () => { const k = await rowOf(name); return (k?.theirs ? await settled(k) : k)?.v; });
  async function send(name: string): Promise<void> {
    for (let i = 0; i < 6 && !over; i++) {
      // (it's written down first that this one has set off: it may get there and its answer not be heard, or not before the next is made)
      const k = await d.lock(KEEPING, async () => { const is = await db.get('kept', name); if (!is?.mine || is.theirs || !is.box || is.sent?.includes(is.box) || over) return is; const to: Kept = { ...is, sent: [...is.sent ?? [], is.box].slice(-5) }; await write([{ in: 'kept', put: to }]); return to; });
      if (!k?.mine || over) return; if (k.theirs) { await settle(name); continue; }
      try {
        const { version } = await d.call('chat.keep', { params: { name }, body: { box: k.box, version: k.version - 1 } });
        await d.lock(KEEPING, async () => {
          const is = await rowOf(name); if (!is?.mine || over) return; if (is.box === k.box) return write([{ in: 'kept', put: { name, box: k.box, version: k.box ? k.version : version, ...(is.top ? { top: is.top } : {}), ...(is.theirs && is.theirs.version > version ? { mine: true, theirs: is.theirs } : {}) } }]);
          // (changed again while it was on its way: that's made from this one now)
          await write([{ in: 'kept', put: { name, box: await sealed(name, version + 1, is.v), version: version + 1, mine: true, ...(is.theirs && is.theirs.version > version ? { theirs: is.theirs } : {}) } }]);
        });
      } catch (e) {
        const f = failed(e); if (f.code === 'changed_elsewhere') {
          await d.look(); await d.lock(KEEPING, async () => { const is = await db.get('kept', name); if (is?.mine && is.box === k.box && is.version === k.version && !is.theirs && !over) await write([{ in: 'kept', put: { ...is, theirs: { box: '', version: f.current ?? 0 } } satisfies Kept }]); }); continue;
        }
        if (f.code === 'not_found') return gone(name);
        if (['offline', 'busy', 'slow_down', 'source_down', 'signed_out', 'broken'].includes(f.code)) throw f; return;
      }
    }
  }
  /** InFlite has nowhere to keep it: they aren't in that chat any more, so what was being written there goes, its files too. Whom they trust, and a list, only stay here. */
  const gone = (name: string) => d.lock(KEEPING, async () => {
    if (over) return; if (isGuarded(name)) { const k = await db.get('kept', name); if (k) await write([{ in: 'kept', put: { name, box: k.box, version: k.version } }]); return; }
    const strip = name.replace(/^draft:/, 'strip:'), files = (await get<Strip>(strip))?.files ?? []; await write([{ in: 'kept', drop: name }, { in: 'kept', drop: strip }]); if (files.length) await d.files.drop(files.map((f) => f.sent.id));
  });
  let turn = 0, tries = 0, first = 0, quick = false;
  /** At once, or when it's been left alone for so long, but not put off for ever by somebody who never stops typing. */
  function soon(ms: number): void {
    if (over || quick) return; const mine = ++turn, go = () => { if (mine !== turn || over) return; first = 0; quick = false; void flush().catch(() => {}); };
    if (!ms) { quick = true; queueMicrotask(go); return; } first ||= now(); void pause(Math.max(0, Math.min(ms, first + 8 * RESTS - now()))).then(go);
  }
  const again = (ms: number) => { const mine = turn; void pause(ms).then(() => { if (mine === turn && !over) void flush().catch(() => {}); }); };
  async function flush(): Promise<void> {
    if (!d.online.peek()) return;
    try { await d.lock(SENDING, async () => { let bad: unknown; for (const k of await db.all('kept')) if (isSent(k.name)) { if (k.theirs) try { await settle(k.name); } catch (e) { /* (only that one waits) */ bad ??= e; continue; } if (k.mine || k.theirs) await send(k.name); } if (bad) throw bad; }); tries = 0; }
    catch (e) { const f = failed(e); if (f.code !== 'signed_out' && !over) again(Math.max((f.retry ?? 0) * 1000, Math.min(SELDOM, 1000 * 2 ** tries++))); throw f; }
  }
  const stops = [off, d.online.subscribe((on) => { if (on) soon(0); }), d.seen.subscribe((on) => { if (!on) soon(0); })];

  /* ---- what's being written ---- */
  const draftOf = (chat: string) => `draft:${chat}`, stripOf = (chat: string) => `strip:${chat}`;
  // (read again when more was written meanwhile: whoever's writing would have an older one put back in the box, over what they've just typed)
  const wrote = new Map<string, number>();
  async function draft(chat: string): Promise<Draft | null> { for (;;) { await doing.get(chat)?.done.catch(() => {}); const n = wrote.get(chat), is = await drafted(chat); if (wrote.get(chat) === n || over) return is; } }
  async function drafted(chat: string): Promise<Draft | null> {
    const [words, strip] = await Promise.all([get<Writing>(draftOf(chat)), get<Strip>(stripOf(chat))]), short = writing(words), w = strip?.long && !(short && short.when > strip.long.when) ? strip.long : short; if (!w && !strip?.files.length) return null;
    const files = (await Promise.all((strip?.files ?? []).map(async ({ put, sent }): Promise<Put | null> => {
      const { id: _, k: _k, size: _s, mime: _m, ...of } = sent, file = await d.files.file({ id: '', chat, form: 2 }, sent).catch(() => null); if (!file) return null; const p: Put = { ...of, id: put, file }; d.files.knows(chat, p, sent); return p;
    }))).filter((p) => p !== null);
    return { t: w?.t ?? '', ...(w?.re ? { re: w.re } : {}), ...(w?.card ? { card: w.card } : {}), ...(w?.at ? { at: w.at } : {}), ...(files.length ? { files } : {}) };
  }
  async function brief(chat: string): Promise<string> {
    const [words, strip] = await Promise.all([get<Writing>(draftOf(chat)), get<Strip>(stripOf(chat))]), short = writing(words), w = strip?.long && !(short && short.when > strip.long.when) ? strip.long : short, files = strip?.files.map((f) => f.sent) ?? [];
    return w?.t.trim() || w?.card || files.length ? inShort({ v: 1, t: w?.t ?? '', ...(w?.card ? { card: w.card } : {}), files }) : w?.re ? 'An answer' : '';
  }
  async function put(chat: string, what: Draft): Promise<void> {
    const w: Writing = { v: 1, t: what.t, ...(what.re ? { re: what.re } : {}), ...(what.card ? { card: what.card } : {}), ...(what.at?.length ? { at: what.at } : {}), when: now() }, none = !what.t.trim() && !what.re && !what.card; let long: Writing | undefined;
    try { await change<Writing>(draftOf(chat), (x) => { const was = writing(x); return none ? null : was && same(bare(was), bare(w)) ? x : w; }); }
    catch (e) { if (!big(e)) throw e; long = w; }
    let bad: unknown; const files: Strip['files'] = []; for (const p of what.files ?? []) try { files.push({ put: p.id, sent: (await d.files.ready(chat, p)).sent }); } catch (e) { bad ??= e; }
    const had = (await get<Strip>(stripOf(chat)))?.files ?? [], to = files.length || long ? { v: 1 as const, files, ...(long ? { long } : {}) } : null; 
    try { await change<Strip>(stripOf(chat), (was) => same(was, to) ? was : to); } catch (e) { throw big(e) ? new CallFailed('too_big', 'That’s more than can be kept here until it’s sent. Keep a copy of it, or send it in parts.') : e; } if (long) await change(draftOf(chat), () => null);
    const left = had.flatMap((f) => files.some((x) => x.sent.id === f.sent.id) ? [] : [f.sent.id]); if (left.length) await d.files.drop(left); if (bad) throw bad;
  }
  /** One at a time in each chat, and only the newest of those that are waiting. */
  const doing = new Map<string, { next?: Draft; done: Promise<void> }>();
  function writes(chat: string, what: Draft): Promise<void> {
    wrote.set(chat, (wrote.get(chat) ?? 0) + 1); const at = doing.get(chat); if (at) { at.next = what; return at.done; } const one: { next?: Draft; done: Promise<void> } = { next: what, done: Promise.resolve() }; doing.set(chat, one);
    return one.done = (async () => { try { while (one.next) { const now = one.next; one.next = undefined; try { await put(chat, now); } catch (e) { if (!one.next) throw e; } } } finally { doing.delete(chat); } })();
  }
  /** Lets go of files that were being made ready as a page went, which nothing's come of: nothing else ever would. Not while there's something that can't be opened, which may want them. */
  const sweep = () => d.lock(KEEPING, async () => {
    const old = (await db.filesHere()).filter((f) => f.used === Infinity); if (!old.length || over) return; const wanted = new Set((await db.all('out')).flatMap((o) => 'files' in o ? o.files.map((f) => f.id) : []));
    for (const k of await db.all('kept')) if (k.name.startsWith('strip:') && k.box) { const s = await opened(k.name, k.box, k.version) as Strip | null | undefined; if (!s) return; for (const f of s.files) wanted.add(f.sent.id); }
    for (const { id } of old) if (!wanted.has(id)) { const f = await db.get('files', id); if (f && now() - (f.made ?? 0) > DAY && !over) await db.write([{ in: 'files', drop: id }]); }
  });
  void sweep().catch(() => {});
  return { get, change, draft, brief, written: async (chat) => { await doing.get(chat)?.done.catch(() => {}); }, write: writes, flush, heard(f) { hearers.add(f); return () => { hearers.delete(f); }; }, stop() { over = true; for (const f of stops) f(); hearers.clear(); known.clear(); } };
}
