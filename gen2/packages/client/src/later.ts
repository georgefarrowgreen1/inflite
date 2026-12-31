// What follows the first screen: bringing this device's copy up to date, and putting right the answers that are written down. What to look at again when something
// changes, and what needn't be, is in trust.ts, which comes with it. It's no part of the first load, so store.ts fetches it when it's first wanted, and what was asked for meanwhile waits for it. The ways out aren't
// here (forget, empty, ended, signedOut): they have to work when nothing more can be loaded.
import { batch, type ReadonlySignal, type Signal } from '@preact/signals';
import type { Item, RouteName, Service } from '@inflite/contract';
import { same as alike } from './apply.ts'; import { factOf, failed } from './call.ts'; import type { Write } from './db.ts';
import { isBrief, isItem, overlay, type Changes, type Now } from './overlay.ts';
import type { Done } from './queue.ts';
import { CORE, MOST, leaves, type Entry, type Kept, type Me, type StoreDeps } from './store.ts';
import { EVERY, trust } from './trust.ts';

type Any = Record<string, unknown>;
/** Whether an answer still says anything of these items or spaces. A sealed item's own line says nothing of what's in it. */
export function speaks(v: unknown, of: ReadonlySet<string>, sealed: ReadonlySet<string>): boolean {
  if (typeof v === 'string') return of.has(v); if (!v || typeof v !== 'object') return false; if (Array.isArray(v)) return v.some((x) => speaks(x, of, sealed)); const o = v as Any;
  if (isItem(o) || isBrief(o)) return of.has(o.space as string) || (of.has(o.id as string) && !(sealed.has(o.id as string) && o.sealed));
  return Object.entries(o).some(([k, x]) => of.has(k) || speaks(x, of, sealed));
}

/** What it has of the store it's for. */
export interface Rest {
  d: StoreDeps; entries: Map<string, Entry>; items: Map<string, Signal<Item | null | undefined>>;
  me: ReadonlySignal<Me | null>; /** whose store it is, or '' */ account(): string; /** goes up when they've gone: whatever began before that comes to nothing */ life(): number;
  /** how many changes have been settled here, with any more there are now */ commits(more?: number): number; /** an item here may have changed */ moved(): void;
  held(id: string): Signal<Item | null | undefined>; settled(all: Map<string, Now>): void;
  later(go: () => void, ms: number): void; write(w: Write[], mine?: number): Promise<void>; check(): Promise<unknown>; refresh(want: (name: RouteName, service: Service, e: Entry) => boolean): Promise<unknown>; /** all that's done after being away, when nothing says what's changed */ catchUp(): Promise<void>; /** something changed here is on its way to InFlite */ sending(): boolean;
}
export type Later = ReturnType<typeof rest>;
export function rest(kit: Rest) {
  const { d, entries, items, account, held, settled, life, commits, moved, later, write, check } = kit, now = d.now ?? Date.now, t = trust(kit, pull), { typeOf } = t;
  /** Something here has gone that a copy elsewhere may still tell of: somebody, what's in a note that's sealed now, or a thing of somebody else's space that this device didn't take away itself, which may have been kept back from them. */
  const leaving = (id: string, was?: Item | null, item?: Item | null) => item ? !!was && !was.sealed && item.sealed : typeOf(id, was) === 'item:person' || !!was && was.space !== 'me' && !t.went.has(id);
  const left = () => { for (const f of [...leaves]) f(); };
  /** The answers written down: put right, and the oldest let go. Changes settled within a moment of each other are one look. */
  let toDisk: Map<string, Now> | null = null, whose = 0, theirs = false;
  /** Which of each thing the last few syncs brought, and so had moved: this device's own answer about the same one says nothing new. */
  const brought = new Map<string, number>();
  function tidy(all: Changes) {
    // (what's just been changed here has moved, whether or not the stream comes to say so. One that another tab changed is for that one to write down)
    for (const [id, c] of all) if (!c.item && c.was) t.went.set(id, c.was.type); if (!theirs) void t.move([...all].flatMap(([id, c]) => c.item && brought.get(id) === c.item.version ? [] : [typeOf(id, c.was ?? c.item), ...c.item ? [`item:${c.item.type}`] : []])).catch(() => {});
    if ([...all].some(([id, c]) => leaving(id, c.was, c.item))) left();
    if (toDisk && whose === life()) { for (const [k, v] of all) toDisk.set(k, v); return; }
    const some = toDisk = new Map(all), mine = whose = life(); later(() => { if (toDisk === some) toDisk = null; if (mine === life()) void tidied(some).catch(() => {}); }, 1500);
  }
  async function tidied(changed: Changes) {
    const mine = life(), all = (await d.db.all<Kept>('answers')).sort(([, a], [, b]) => b.at - a.at);
    await write([...all.slice(0, MOST).flatMap(([key, k]): Write[] => { const e = entries.get(key), raw = overlay(k.name, k.ask as object, k.raw, changed); return raw === k.raw || (e && e.at.peek() > k.at) ? [] : [{ in: 'answers', key, put: { ...k, raw } }]; }), ...all.slice(MOST).map(([key]): Write => ({ in: 'answers', key }))], mine);
  }

  /** Takes what's gone, and what's in a note that's sealed now, out of every answer here. One that would still speak of either, or of a space that's
   *  been left, is let go. Any other change is core's to put in an answer, which may have it already. Gives what to write, so that it's done in the same moment as the items themselves. */
  async function righted(news: ReadonlyMap<string, Item | null>, left: string[]): Promise<Write[]> {
    const changed = new Map((await Promise.all([...news].map(async ([id, item]): Promise<[string, Now]> => [id, { item, made: false, was: !item || item.sealed ? await d.db.get<Item>('items', id) : undefined }]))).filter(([, c]) => !c.item || (c.item.sealed && !c.was?.sealed)));
    if (!changed.size && !left.length) return []; const all = await d.db.all<Kept>('answers'), sealed = new Set([...changed].flatMap(([id, c]) => c.item ? [id] : [])), of = new Set([...left, ...changed.keys()]);
    const right = (k: Pick<Kept, 'name' | 'ask'>, raw: unknown) => { const now = overlay(k.name, k.ask as object, raw, changed); return CORE.includes(factOf(k.name).service) && speaks([now, k.ask], k.name === 'bin.list' ? new Set(left) : of, sealed) ? undefined : now; };
    commits(1);
    batch(() => { for (const [key, e] of entries) { const raw = e.raw.peek(); if (raw === undefined) continue; const now = right(e, raw); if (now !== undefined) e.raw.value = now; else { e.old.value = true; if (!e.users) entries.delete(key); } } });
    return all.flatMap(([key, k]): Write[] => { const raw = right(k, k.raw); return raw === k.raw ? [] : [{ in: 'answers', key, put: raw === undefined ? undefined : { ...k, raw } }]; });
  }

  /** How far each space has got is written down twice: as `seq`, and with what's moved, as `seen`. They only ever differ when a tab from an earlier release, which knows nothing of what's moved, has brought things up to date by itself.
   *  What that was can't be known, so everything has. */
  const elsewhere = (mine: number): Promise<unknown> => d.lock('inflite:queue', async () => {
    const [seq = {}, seen = {}] = await Promise.all(['seq', 'seen'].map((k) => d.db.get<Record<string, number>>('meta', k))); if (alike(seq, seen) || mine !== life()) return;
    await write([...await t.moves(['core', EVERY]), { in: 'meta', key: 'seen', put: seq }], mine);
  });
  /** Everything that has changed since last time, a page at a time, into this device's copy. One tab does it for all. True once it's reached the last page. One that hasn't begun yet does for whoever asks meanwhile. */
  let next: { mine: number; is: Promise<boolean> } | undefined;
  function pull(): Promise<boolean> {
    const mine = life(); if (!account()) return Promise.resolve(false); if (next?.mine === mine) return next.is; const me = next = { mine, is: pulling(mine, () => { if (next === me) next = undefined; }) }; return me.is;
  }
  function pulling(mine: number, begun: () => void): Promise<boolean> {
    return d.lock('inflite:pull', async () => {
      begun(); await elsewhere(mine);
      for (let more = true; more && mine === life();) {
        const reached = async () => await d.db.get<Record<string, number>>('meta', 'seq') ?? {}, seqs = await reached(), seen = commits();
        const r = await d.call('sync.pull', { query: { since: Object.entries(seqs).map(([s, n]) => `${s}:${n}`).join(',') } }); if (mine !== life()) return false;
        const w: Write[] = [], news = new Map<string, Item | null>(), gone: string[] = [], next = { ...seqs }; let whole: [string, Item][] | null = null;
        for (const s of r.spaces) {
          if (s.reset) { whole ??= await d.db.all<Item>('items'); for (const [id, i] of whole) if (i.space === s.space) news.set(id, null); }
          for (const id of s.gone) news.set(id, null); if (s.reset && !s.seq && !s.items.length) { delete next[s.space]; gone.push(s.space); } else next[s.space] = s.seq;
        }
        for (const s of r.spaces) for (const i of s.items) news.set(i.id, i);
        // (nothing else is put away meanwhile, and what's here already isn't written over if it's newer: this device or another tab may have settled a change while the page was on its way. A space that begins again has been put back to an earlier day, and what it has now is how things are)
        const again = new Set(r.spaces.flatMap((s) => s.reset ? [s.space] : [])), fresh = !Object.keys(seqs).length;
        await d.lock('inflite:queue', async () => {
          // (all of it may have gone from here since that was asked, as another tab found the sign-in had ended: then this isn't the whole of what's missing, and it's asked for from there)
          if (!alike(await reached(), seqs)) return;
          const had = new Map(seen === commits() && fresh ? [] : await Promise.all([...news.keys()].map(async (id) => [id, await d.db.get<Item>('items', id)] as const)));
          // (each type of thing here has moved, as it was and as it is, and the spaces themselves when one's been left or begins again)
          const types = new Set([...news].flatMap(([id, i]) => { const was = had.get(id); return [...was || !i ? [typeOf(id, was)] : [], ...i ? [`item:${i.type}`] : []]; })); if (again.size) types.add('core');
          const goes = gone.length > 0 || [...news].some(([id, i]) => leaving(id, had.get(id), i));
          for (const [id, i] of [...news]) { const was = had.get(id); if (i && !again.has(i.space) && was && was.version > i.version) news.delete(id); }
          for (const [id, i] of news) w.push({ in: 'items', key: id, put: i ?? undefined });
          w.push(...await righted(news, gone), ...await t.moves(types)); await write([...w, { in: 'meta', key: 'seq', put: next }, { in: 'meta', key: 'seen', put: next }], mine); if (mine !== life()) return;
          if (brought.size > MOST) brought.clear(); for (const [id, i] of news) if (i) brought.set(id, i.version); else brought.delete(id);
          batch(() => { for (const [id, i] of news) { const s = items.get(id); if (s) s.value = i; } }); if (news.size) { moved(); d.tabs.post({ t: 'items', ids: [...news.keys()] }); } if (goes) left();
          more = r.more;
        }); if (mine !== life()) return false;
      }
      return mine === life();
    }).catch((e) => { begun(); const f = failed(e); if (mine === life() && f.code === 'signed_out') void check(); return false; });
  }

  /** Another tab has had an answer about a change: what it came to is shown here too. */
  function did(done?: Done) {
    if (!done?.id) return;
    // (its word may be late, and what's here newer)
    const { id, with: kids = [], at = Infinity } = done, was = items.get(id)?.peek() ?? undefined, item = was && was.version > (done.item?.version ?? at) ? was : done.item, along = kids.map((k): [string, Now] => [k, { item: null, made: false, was: items.get(k)?.peek() ?? undefined, along: true }]);
    theirs = true; try { batch(() => { held(id).value = item; for (const k of kids) held(k).value = null; settled(new Map([[id, { item, made: !was, was, ...item ? {} : { at: now(), inside: kids.length, mine: was?.owner === account() } }], ...along])); }); } finally { theirs = false; }
  }
  /** Another tab has brought these up to date, for them all. */
  function pulled(ids: string[]) {
    const mine = life(); for (const id of ids) { const s = items.get(id); if (s) d.db.get<Item>('items', id).then((i) => { if (mine === life()) s.value = i ?? null; }, () => {}); }
    moved(); void elsewhere(mine).then(() => mine === life() ? t.heed(['items']) : undefined).catch(() => {});
  }
  return { tidy, pull, did, pulled, good: t.good, hello: t.hello, changed: t.changed, back: t.back, first: t.first, echoed: t.echoed };
}
