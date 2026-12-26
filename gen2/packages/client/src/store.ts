// What this device knows: every item it may see, the last answer to each thing it asked, and what it hasn't sent yet.
// Screens read signals from here and never wait for the network to show what's already known. Signing out empties it.
import { batch, computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import type { AnswerOf, Item, LiveNote, RouteName, Service } from '@inflite/contract';
import { same as alike, type Patch } from './apply.ts';
import { CallFailed, factOf, failed, type Ask, type Call, type Extra } from './call.ts';
import type { Db, Table, Write } from './db.ts';
import { overlay, speaks, type Changes, type Now } from './overlay.ts';
import { queue, type Done } from './queue.ts';

export type Me = AnswerOf<'me.get'>;
/** What's among this device's own things because it hasn't been sent: mail on its way, a route being planned, and whatever's half written under `draft:`, as words not yet put in their note are. */
const UNSENT = /^(mail\.post$|money\.plan$|route\.draft$|draft:)/;
/** What stays here of someone who isn't: that, and the public half of the key it's locked to meanwhile (app/src/parts/locked.ts). */
const STAYS = RegExp(`${UNSENT.source}|^lock$`);
type Kind = Extract<LiveNote, { t: 'changed' }>['kind'];
/** Of those, what's only half written: nothing sends it, and only whoever began it can finish it or let it go. A name that isn't here is one that something
 *  sends by itself, from wherever InFlite is opened. What each is called, and where it's finished, is in app/src/parts/half.ts. */
const HALF = /^(route\.draft$|draft:(plan$|workout:|[a-z]{3}_))/;
export const isHalf = (name: string): boolean => HALF.test(name);
/** What tabs tell each other. */
export type TabNote = { t: 'queue' } | { t: 'done'; n: string; done?: Done; merged: number; error?: { code: string; message: string }; /** whose it was (an earlier release doesn't say) */ by?: string } | { t: 'items'; ids: string[] } | { t: 'me'; me: Me } | { t: 'out' } | { /** someone's signing out in another tab */ t: 'leaving' };
export interface StoreDeps {
  db: Db; call: Call; /** a sealed note's words, locked again with the account key in use, for this id */ reseal?(sealed: string, from: string, to: string): Promise<string>;
  /** loads a part of this that isn't here yet, for someone who's waiting for it. `later`: before anyone is, so not until there's a connection */ part?: { <T>(from: () => Promise<T>): Promise<T>; later<T>(from: () => Promise<T>): Promise<T> };
  lock<T>(name: string, go: () => Promise<T>): Promise<T>;
  tabs: { post(m: TabNote): void; hear(f: (m: TabNote) => void): void };
  say(text: string, undo?: () => void): void;
  /** this account's sign-in has ended. `whose`: this is the tab that wiped what was theirs, once it had; undefined when another did. `on purpose`: signed out here, so what they hadn't sent went too. Otherwise it waits for them to come back */
  out(whose?: string, how?: 'on purpose' | 'ended'): void;
  /** somebody else has come in, and what the last person here hadn't sent is still on this device */ left?(): void;
  now?(): number; reachable?(): boolean; later?(go: () => void, ms: number): void;
}
export interface RouteOptions { /** false: never written to this device */ keep?: boolean; /** ask again after this many ms while it's on the screen */ every?: number; /** an answer this young (ms) isn't asked for again */ fresh?: number }
/** One thing asked of InFlite, as signals. */
export interface Asked<T> {
  /** the answer, with this device's own changes in it; undefined until there is one */
  data: ReadonlySignal<T | undefined>;
  /** why the last try failed; there may still be `data` from before */
  error: ReadonlySignal<CallFailed | null>;
  /** nothing to show yet, and it's being asked for */
  waiting: ReadonlySignal<boolean>;
  /** `data` is from before, and hasn't been checked since */
  stale: ReadonlySignal<boolean>;
  /** when `data` was answered, ms */
  at: ReadonlySignal<number>;
  refresh(): Promise<void>;
}
interface Entry { key: string; name: RouteName; ask: Ask<RouteName>; raw: Signal<unknown>; data: ReadonlySignal<unknown>; error: Signal<CallFailed | null>; busy: Signal<boolean>; at: Signal<number>; old: Signal<boolean>; users: number; keep: boolean; disk?: Promise<void>; load?: Promise<void>; again: boolean; used: number; pub: Asked<unknown> }
interface Kept { name: RouteName; ask: Ask<RouteName>; raw: unknown; at: number; /** GREW, as it was then */ grew?: number }
/** Answers that aren't written down: keys, one-time things, and what someone typed to search for. */
export const NEVER: ReadonlySet<RouteName> = new Set<RouteName>(['keys.get', 'signin.qr.look', 'recover.asks', 'app.ask', 'invite.look', 'keys.of', 'search', 'weather.find', 'access.list', 'push.key', 'hooks.list', 'jobs.list', 'likes.waiting']);
/** Answers that say more than they did when an earlier release kept them, and how many times they've grown. A screen counts on all of it, so one that was kept
 *  before is passed over, and asked for again. test/answers.test.ts says when one is owed a place here. */
export const GREW: Partial<Record<RouteName, number>> = { 'money.get': 1, 'mail.addresses': 1, 'fitness.week': 1, 'fitness.get': 1, health: 1, 'weather.choices': 1, 'plans.list': 1 };
const ITEM = /^[a-z]{3}_[a-z0-9]{20}$/;
const MOST = 300, CORE: Service[] = ['core'];
const spell = (v: unknown): unknown => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== undefined && k !== 'signal' && k !== 'key').sort(([a], [b]) => a < b ? -1 : 1).map(([k, x]) => [k, spell(x)])) : v;
export const keyOf = (name: RouteName, ask: object = {}) => `${name} ${JSON.stringify(spell(ask))}`;

export function store(d: StoreDeps) {
  const now = d.now ?? Date.now, later = d.later ?? ((go: () => void, ms: number) => { setTimeout(go, ms); }), reachable = d.reachable ?? (() => true);
  const me = signal<Me | null>(null), online = signal(true), ready = signal(false);
  let life = 0, commits = 0;
  /** While what was kept for whoever's just gone is being taken away, nothing's read from this device: a page that's drawn again meanwhile would be shown it. */
  let going: Promise<unknown> | undefined; const goes = <T>(x: Promise<T>) => { going = x; return x; }, read = <T>(t: Table, k: string) => Promise.resolve(going).then(() => d.db.get<T>(t, k));
  /** Goes up whenever an item here may have changed, for what follows them all: files kept on this device. */
  const stirred = signal(0), moved = () => { stirred.value++; };
  const items = new Map<string, Signal<Item | null | undefined>>(), entries = new Map<string, Entry>(), hearers = new Set<(n: LiveNote) => void>();
  const account = () => me.peek()?.account ?? '';

  /** The item as core last had it: undefined until this device has looked, null when it isn't there. */
  function held(id: string): Signal<Item | null | undefined> {
    let s = items.get(id); if (s) return s; items.set(id, s = signal(undefined)); const at = s, mine = life;
    read<Item>('items', id).then((i) => { if (mine === life && at.peek() === undefined) at.value = i ?? null; }, () => { if (mine === life && at.peek() === undefined) at.value = null; }); return s;
  }

  /** Brings what an answer names into reach, so that a line can be acted on the moment it's shown, with no connection too. */
  function warm(v: unknown): void { if (typeof v === 'string') { if (ITEM.test(v)) held(v); } else if (v && typeof v === 'object') for (const x of Object.values(v)) warm(x); }
  /** An item as an answer had it, for one this device has no copy of. */
  function seen(id: string): Item | null {
    const find = (v: unknown): Item | null => { if (!v || typeof v !== 'object') return null; const o = v as Partial<Item>; if (o.id === id && o.type && o.version && o.data && o.space) return o as Item; for (const x of Object.values(v)) { const r = find(x); if (r) return r; } return null; };
    let best: Item | null = null; for (const e of entries.values()) { const i = find(e.raw.peek()); if (i && (!best || i.version > best.version)) best = i; } return best;
  }

  /* ---- answers ---- */
  const q = queue({ db: d.db, call: d.call, now, account, lock: d.lock, reachable, later, held, seen, settled, pull: () => { void pull(); }, reseal: d.reseal, part: d.part, tell: (m) => d.tabs.post(m.t === 'done' ? { ...m, by: account() } : m), say: d.say, signedOut: () => { void nobodys(); } });
  function entry(name: RouteName, ask: Ask<RouteName>, o: RouteOptions): Entry {
    const key = keyOf(name, ask), had = entries.get(key); if (had) { had.used = now(); return had; }
    if (entries.size > MOST) for (const [k, e] of [...entries].sort(([, a], [, b]) => a.used - b.used).slice(0, 50)) if (!e.users) entries.delete(k);
    const raw = signal<unknown>(undefined), error = signal<CallFailed | null>(null), busy = signal(false), at = signal(0), old = signal(false);
    const data = computed(() => raw.value === undefined ? undefined : overlay(name, ask as object, raw.value, q.changes.value));
    const e: Entry = { key, name, ask, raw, data, error, busy, at, old, users: 0, keep: o.keep !== false && !NEVER.has(name) && factOf(name).raw === undefined, again: false, used: now(),
      pub: { data, error, at, stale: old, waiting: computed(() => raw.value === undefined && (busy.value || !error.value)), refresh: () => load(e, true) } };
    entries.set(key, e);
    if (e.keep) e.disk = read<Kept>('answers', key).then((had) => { const k = had && (had.grew ?? 0) >= (GREW[name] ?? 0) ? had : undefined; if (k && raw.peek() === undefined && entries.get(key) === e) batch(() => { raw.value = k.raw; at.value = k.at; old.value = true; }); if (k && CORE.includes(factOf(name).service)) warm(k.raw); }, () => {});
    return e;
  }
  function load(e: Entry, force = false): Promise<void> {
    if (e.load) { if (force) e.again = true; return e.load; }
    const mine = life; e.busy.value = true;
    return e.load = (async () => {
      try {
        await e.disk;
        for (let i = 0; i < 4; i++) {
          e.again = false; const seen = commits;
          let raw: unknown; try { raw = await (d.call as (n: RouteName, a: unknown) => Promise<unknown>)(e.name, e.ask); } catch (x) { if (mine === life && e.again && i < 3) continue; throw x; } if (mine !== life) return;
          // (a change of ours was settled while this was on its way, so this may be from before it)
          if ((seen !== commits && CORE.includes(factOf(e.name).service) || e.again) && i < 3) continue;
          batch(() => { e.raw.value = raw; e.error.value = null; e.old.value = false; e.at.value = now(); }); if (CORE.includes(factOf(e.name).service)) warm(raw);
          if (e.keep) await write([{ in: 'answers', key: e.key, put: { name: e.name, ask: spell(e.ask), raw, at: e.at.peek(), grew: GREW[e.name] } }], mine).catch(() => {});
          // (and it may have been asked for again while it was being put away)
          if (mine !== life || !e.again) return;
        }
      } catch (x) {
        if (mine !== life) return; const f = failed(x); batch(() => { e.error.value = f; if (e.raw.peek() !== undefined) e.old.value = true; });
        if (f.code === 'signed_out' && account()) void check();
      } finally { if (mine === life) e.busy.value = false; e.load = undefined; }
    })();
  }
  /** An answer to keep and watch. It's asked for once, however many places show it. */
  function route<N extends RouteName>(name: N, ask: Ask<N> & Extra = {} as never, o: RouteOptions = {}): Asked<AnswerOf<N>> & { use(): () => void } {
    const e = entry(name, ask as Ask<RouteName>, o);
    return { ...e.pub as Asked<AnswerOf<N>>, use: () => {
      e.users++; e.used = now(); const due = () => now() - e.at.peek() >= (o.fresh ?? 3000) || e.old.peek(); if (due()) void load(e);
      let on = true; const again = () => { if (!on) return; if (e.users) void load(e); later(again, o.every!); }; if (o.every) later(again, o.every);
      return () => { on = false; e.users--; e.used = now(); };
    } };
  }
  /** Asks again for what's on the screen; the rest is asked for when it's next looked at. */
  function refresh(want: (name: RouteName, service: Service) => boolean): Promise<unknown> { return Promise.all([...entries.values()].map((e) => { if (!want(e.name, factOf(e.name).service)) return; if (e.users) return load(e, true); e.old.value = true; return; })); }
  const write = async (w: Write[], mine = life, clear?: Table[]) => { if (mine === life) await d.db.write(w, clear, account() || undefined); };
  /** Puts a settled change into every answer that has the item, so nothing flickers back while core is asked again. */
  let toDisk: Map<string, Now> | null = null;
  function settled(all: Map<string, Now>) {
    commits++; moved(); for (const e of entries.values()) if (e.raw.peek() !== undefined) e.raw.value = overlay(e.name, e.ask as object, e.raw.peek(), all);
    // (what wasn't there may be now: it was asked for before core had it)
    for (const e of entries.values()) if (e.users && e.error.peek()?.code === 'not_found' && [...all].some(([id, c]) => c.item && e.key.includes(id))) void load(e, true);
    if (toDisk) { for (const [k, v] of all) toDisk.set(k, v); return; }
    toDisk = new Map(all); const mine = life;
    later(() => { const some = toDisk ?? new Map(); toDisk = null; if (mine === life) void tidy(some).catch(() => {}); }, 1500);
  }
  /** The answers written down: put right, and the oldest let go. */
  async function tidy(changed: Changes) {
    const mine = life, all = (await d.db.all<Kept>('answers')).sort(([, a], [, b]) => b.at - a.at);
    await write([...all.slice(0, MOST).flatMap(([key, k]): Write[] => { const e = entries.get(key), raw = overlay(k.name, k.ask as object, k.raw, changed); return raw === k.raw || (e && e.at.peek() > k.at) ? [] : [{ in: 'answers', key, put: { ...k, raw } }]; }), ...all.slice(MOST).map(([key]): Write => ({ in: 'answers', key }))], mine);
  }

  /** Takes what's gone, and what's in a note that's sealed now, out of every answer here. One that would still speak of either, or of a space that's
   *  been left, is let go. Any other change is core's to put in an answer, which may have it already. Gives what to write, so that it's done in the same moment as the items themselves. */
  async function righted(news: ReadonlyMap<string, Item | null>, left: string[]): Promise<Write[]> {
    const changed = new Map((await Promise.all([...news].map(async ([id, item]): Promise<[string, Now]> => [id, { item, made: false, was: !item || item.sealed ? await d.db.get<Item>('items', id) : undefined }]))).filter(([, c]) => !c.item || (c.item.sealed && !c.was?.sealed)));
    if (!changed.size && !left.length) return []; const all = await d.db.all<Kept>('answers'), sealed = new Set([...changed].flatMap(([id, c]) => c.item ? [id] : [])), of = new Set([...left, ...changed.keys()]);
    const right = (k: Pick<Kept, 'name' | 'ask'>, raw: unknown) => { const now = overlay(k.name, k.ask as object, raw, changed); return CORE.includes(factOf(k.name).service) && speaks([now, k.ask], k.name === 'bin.list' ? new Set(left) : of, sealed) ? undefined : now; };
    commits++;
    batch(() => { for (const [key, e] of entries) { const raw = e.raw.peek(); if (raw === undefined) continue; const now = right(e, raw); if (now !== undefined) e.raw.value = now; else if (e.users) e.old.value = true; else entries.delete(key); } });
    return all.flatMap(([key, k]): Write[] => { const raw = right(k, k.raw); return raw === k.raw ? [] : [{ in: 'answers', key, put: raw === undefined ? undefined : { ...k, raw } }]; });
  }

  /* ---- items ---- */
  /** Everything that has changed since last time, a page at a time, into this device's copy. One tab does it for all. */
  function pull(): Promise<void> {
    const mine = life; if (!account()) return Promise.resolve();
    return d.lock('inflite:pull', async () => {
      for (let more = true; more && mine === life;) {
        const reached = async () => await d.db.get<Record<string, number>>('meta', 'seq') ?? {}, seqs = await reached(), seen = commits;
        const r = await d.call('sync.pull', { query: { since: Object.entries(seqs).map(([s, n]) => `${s}:${n}`).join(',') } }); if (mine !== life) return;
        const w: Write[] = [], news = new Map<string, Item | null>(), left: string[] = [], next = { ...seqs }; let whole: [string, Item][] | null = null;
        for (const s of r.spaces) {
          if (s.reset) { whole ??= await d.db.all<Item>('items'); for (const [id, i] of whole) if (i.space === s.space) news.set(id, null); }
          for (const id of s.gone) news.set(id, null); if (s.reset && !s.seq && !s.items.length) { delete next[s.space]; left.push(s.space); } else next[s.space] = s.seq;
        }
        for (const s of r.spaces) for (const i of s.items) news.set(i.id, i);
        // (nothing else is put away meanwhile, and what's here already isn't written over if it's newer: this device or another tab may have settled a change while the page was on its way. A space that begins again has been put back to an earlier day, and what it has now is how things are)
        const again = new Set(r.spaces.flatMap((s) => s.reset ? [s.space] : []));
        await d.lock('inflite:queue', async () => {
          // (all of it may have gone from here since that was asked, as another tab found the sign-in had ended: then this isn't the whole of what's missing, and it's asked for from there)
          if (!alike(await reached(), seqs)) return;
          if (seen !== commits || Object.keys(seqs).length) await Promise.all([...news].map(async ([id, i]) => { const had = i && !again.has(i.space) && await d.db.get<Item>('items', id); if (had && had.version > i.version) news.delete(id); }));
          for (const [id, i] of news) w.push({ in: 'items', key: id, put: i ?? undefined });
          w.push(...await righted(news, left)); await write([...w, { in: 'meta', key: 'seq', put: next }], mine); if (mine !== life) return;
          batch(() => { for (const [id, i] of news) { const s = items.get(id); if (s) s.value = i; } }); if (news.size) { moved(); d.tabs.post({ t: 'items', ids: [...news.keys()] }); }
          more = r.more;
        }); if (mine !== life) return;
      }
    }).catch((e) => { const f = failed(e); if (mine === life && f.code === 'signed_out') void check(); });
  }
  const all = async (want: (i: Item) => boolean = () => true): Promise<Item[]> => { const c = q.changes.peek(), out = (await d.db.all<Item>('items')).flatMap(([id, i]) => c.has(id) ? [] : [i]); for (const n of c.values()) if (n.item) out.push(n.item); return out.filter(want); };

  /* ---- who ---- */
  /** Someone is signed in: `me` is them. What a different person left on this device goes first, but for what they hadn't sent. */
  let told = 0;
  async function signedIn(who: Me): Promise<void> {
    told++; let mine = life; const again = account() === who.account, had = await d.db.get<string>('meta', 'account') ?? (again ? who.account : undefined);
    // (what's said of someone who's here already doesn't sign them in again, if they've gone since it was asked)
    if (again && mine !== life) return; if (again && !had) { forget(); return d.out(); }
    if (had !== who.account) { forget(); await goes(empty()); if ((await d.db.all('keys')).length + (await d.db.all('queue')).length) d.left?.(); if (had) d.tabs.post({ t: 'out' }); } else if (account() && !again) forget();
    mine = life; await d.db.write([{ in: 'meta', key: 'account', put: who.account }, { in: 'meta', key: 'me', put: who }], [], again && had === who.account ? had : undefined); if (again && mine !== life) return;
    me.value = who; d.tabs.post({ t: 'me', me: who }); await q.show(); ready.value = true; void q.flush(); void pull(); later(q.ready, 5000);
  }
  /** Opens what's kept, before anything is asked: the person who was here last, or null. */
  async function start(): Promise<Me | null> {
    const [who, had] = await Promise.all([d.db.get<Me>('meta', 'me'), d.db.get<string>('meta', 'account')]).catch(() => [undefined, undefined]);
    if (who && who.account === had) { me.value = who; await q.show(); ready.value = true; return who; }
    ready.value = true; return null;
  }
  /** Asks who this is, and writes it down before any tab can sign out: afterwards there would be nobody to wipe it. Gives null when nobody is signed in; keeps going with what's here when it can't be asked. */
  let checking: Promise<Me | null> | null = null, turn = 0, giveUp = () => {};
  /** Whoever's asking, or waiting to, stops: someone's signing out, and it's for them to have the lock. */
  const noMore = () => { turn++; giveUp(); };
  function check(): Promise<Me | null> {
    const at = turn; return checking ??= d.lock('inflite:who', async () => {
      if (at !== turn) return me.peek(); const mine = life, over = new Promise<never>((_, no) => { giveUp = () => no(new CallFailed('offline')); });
      // (told of a change of theirs while this was on its way, it may be from before it)
      try { for (let i = 0; ; i++) { const n = told, who = await Promise.race([d.call('me.get'), over]); if (mine === life && n !== told && i < 3) continue; if (mine === life) await signedIn(who); return who; } }
      catch (e) { if (failed(e).code !== 'signed_out') return me.peek(); if (mine === life && account()) await ended(); return null; }
    }).finally(() => { checking = null; });
  }
  function forget() { life++; noMore(); commits++; toDisk = null; batch(() => { me.value = null; for (const e of entries.values()) { e.raw.value = undefined; e.error.value = null; } for (const s of items.values()) s.value = null; }); entries.clear(); items.clear(); q.forget(); }
  /** One of their own things. It's handed over before anything's looked at, as the page may be going; then it goes again if this browser isn't theirs any more. */
  async function putOwn(who: string, key: string, put: unknown): Promise<void> {
    await d.db.write([{ in: 'keys', key, put }]); const had = await d.db.get<string>('meta', 'account').catch(() => who);
    // (nobody's name is here when the browser has cleared its storage: it's theirs again)
    if (had === undefined) await d.db.write([{ in: 'meta', key: 'account', put: who }], [], who); else if (had !== who) { await d.db.write([{ in: 'keys', key }]); if (!had) void nobodys(); }
  }
  /** This tab may have missed that they've signed out in another: InFlite's asked, and with no answer the browser's own word is taken. */
  async function nobodys() { if (!account()) return; await check(); if (account() && await d.db.get('meta', 'account').catch(() => 0) === '') { forget(); d.out(); } }
  /** Takes everything there is to read off this device, which stays marked as whose it is, or as `name`'s, or is nobody's: a tab that hasn't heard yet can't write there, as it could if it named no one (storage the browser has cleared doesn't).
   *  What anybody hadn't sent waits for them to come back, but for `gone`, who's signing out. `whose`: '' leaves someone who's come since alone. */
  const empty = (name = '', gone?: string, whose?: '') => d.lock('inflite:queue', async () => {
    // (looked at once: what another tab keeps after that is left alone)
    const [queue, keys, had] = await Promise.all([d.db.all<{ by?: string }>('queue'), d.db.all('keys'), d.db.get<string>('meta', 'account')]), who = name && (had ?? name), of = (k: string) => k.split(' ', 1)[0]!, no = (t: Table, all: string[]) => all.map((key): Write => ({ in: t, key }));
    await d.db.write([{ in: 'meta', key: 'account', put: who }, ...no('queue', queue.flatMap(([k, o]) => o.by && o.by !== gone ? [] : [k])), ...no('keys', keys.flatMap(([k]) => of(k) !== gone && STAYS.test(k.slice(of(k).length + 1)) ? [] : [k]))], ['items', 'answers', 'meta'], whose); return who;
  });
  /** This account's own things in the `keys` table, by their names. Each is kept under whose it is, so that nobody else can read it. */
  const own = async () => { const who = account(); return (await d.db.all('keys')).flatMap(([k, v]): [string, unknown][] => who && k.startsWith(`${who} `) ? [[k.slice(who.length + 1), v]] : []); };
  /** How many things signing out would lose: changes not sent or waiting for an answer, mail, and words not yet kept in their note. */
  const unsent = async () => { await q.show(); return q.ops.peek().length + (await own()).reduce((n, [k, v]) => n + (UNSENT.test(k) ? Array.isArray(v) ? v.length : 1 : 0), 0); };
  /** Which of those are only half written, by the names they're kept under: they're never sent, so there's no trying again. */
  const half = async (): Promise<string[]> => (await own()).flatMap(([k]) => isHalf(k) ? [k] : []);
  /** The sign-in was ended from somewhere else, or ran out. Nothing of theirs stays to be read, but what they hadn't sent waits for them to come back. */
  async function ended() {
    const was = account(); forget(); const who = await goes(empty(was)); d.tabs.post({ t: 'out' }); d.out(who, 'ended');
  }
  /** Signs this device out for good, once the server has: unsent changes go too, so ask first. */
  async function signedOut() {
    const who = account() || await d.db.get<string>('meta', 'account'); forget();
    // (said before the wait as well: a tab that's asking who this is, and gets no answer, has the lock until it hears)
    d.tabs.post({ t: 'leaving' }); await goes(d.lock('inflite:who', () => { forget(); return empty('', who); })); d.db.erase?.(); d.tabs.post({ t: 'out' }); d.out(who, 'on purpose');
    // (another tab may have been writing as it was told)
    await new Promise<void>((ok) => { later(ok, 300); }); if (!account()) await empty('', who, '');
  }

  /* ---- the stream, and other tabs ---- */
  const about: Record<Kind, (n: RouteName, s: Service) => boolean> = { items: (_, s) => s === 'core', mail: (n, s) => s === 'mail' || n === 'people.get', connections: (n, s) => s === 'live' && n !== 'notices.older' || n === 'access.list' || n === 'day.get', /* (the older InFlite is asked for its morning each time, so only when that may have changed) */ account: (n, s) => s === 'identity' || /^(weather\.(choices|more)|mail\.people|chat\.reports|notices\.older|jobs\.list|likes\.(get|waiting))$/.test(n), chat: () => false, photos: (n) => n === 'photo.list',
    fitness: (n) => /^(fitness|session|workouts|goals|races|gear|share)\./.test(n) || n === 'plan.get', astra: (n) => n.startsWith('astra.') };
  const due = new Set<Kind>(); let soon = false;
  /** Something changed, somewhere. Several in a moment are one look. */
  function changed(kind: Kind) {
    due.add(kind); if (soon) return; soon = true; const mine = life;
    later(() => { soon = false; if (mine !== life) return; const kinds = [...due]; due.clear(); void (async () => { if (kinds.includes('items')) await pull(); if (kinds.includes('account')) void check(); await refresh((n, s) => kinds.some((k) => about[k]?.(n, s))); })(); }, 60);
  }
  function heard(n: LiveNote) { for (const f of hearers) f(n); if (n.t === 'changed') changed(n.kind); else if (n.t === 'signed-out') void check(); }
  /** Back after being away, asleep or offline: anything may have changed. */
  async function catchUp() {
    if (!account()) return;
    // (what they've chosen may have changed while nothing could say so: how it looks, their units, or whether they're still leaving)
    void check();
    await Promise.all([q.flush(), pull()]); await refresh(() => true);
  }
  d.tabs.hear((m) => {
    if (m.t === 'queue') void q.show(); else if (m.t === 'leaving') noMore(); else if (m.t === 'out') { if (account()) { forget(); d.out(); } }
    else if (m.t === 'me') { if (!account()) { const mine = life; d.db.get('meta', 'account').then((a) => { if (mine !== life || account() || a !== m.me.account) return; me.value = m.me; void q.show(); }, () => {}); } else if (m.me.account === account()) me.value = m.me; else { forget(); d.out(); } }
    else if (!account()) return;
    else if (m.t === 'done') { if (m.by && m.by !== account()) return; q.heard(m); if (m.done?.id) {
      // (its word may be late, and what's here newer)
      const { id, with: kids = [], at = Infinity } = m.done, was = items.get(id)?.peek() ?? undefined, item = was && was.version > (m.done.item?.version ?? at) ? was : m.done.item, along = kids.map((k): [string, Now] => [k, { item: null, made: false, was: items.get(k)?.peek() ?? undefined, along: true }]); batch(() => { held(id).value = item; for (const k of kids) held(k).value = null; settled(new Map([[id, { item, made: !was, was, ...item ? {} : { at: now(), inside: kids.length, mine: was?.owner === account() } }], ...along])); }); } void q.show(); }
    else if (m.t === 'items') { const mine = life; for (const id of m.ids) { const s = items.get(id); if (s) d.db.get<Item>('items', id).then((i) => { if (mine === life) s.value = i ?? null; }, () => {}); } moved(); void refresh((_, s) => s === 'core'); }
  });

  /** One item, as it is on this device now. Asks core when this device hasn't got it. */
  function item(id: string): { item: ReadonlySignal<Item | null | undefined>; look(): void } {
    const at = held(id), view = computed(() => { const c = q.changes.value.get(id); return c ? c.item : at.value; });
    return { item: view, look: () => { const mine = life; void d.db.get<Item>('items', id).then(async (i) => { if (i || mine !== life || q.changes.peek().has(id)) return; at.value = undefined; try { const r = await d.call('items.get', { params: { id } }); if (mine === life && !(await d.db.get('items', id))) { await write([{ in: 'items', key: id, put: r.item }], mine); if (mine === life) at.value = r.item; } } catch (e) { if (mine === life && at.peek() === undefined) at.value = null; if (failed(e).code === 'signed_out') void check(); } }).catch(() => {}); } };
  }
  return {
    me: me as ReadonlySignal<Me | null>, online: online as ReadonlySignal<boolean>, ready: ready as ReadonlySignal<boolean>, waiting: q.waiting, unwritten: q.unwritten as ReadonlySignal<number>, writing: q.writing, unsent, half, problems: q.problems, changes: q.changes,
    route, refresh, item, pull, flush: q.flush, catchUp, changed, heard, start, check, signedIn, signedOut, ended,
    /** whether InFlite answered last time */
    reached(yes: boolean) { if (online.peek() === yes) return; online.value = yes; if (yes) void catchUp(); },
    /** what the stream says, for anything that isn't an item or an answer: chats, say */
    onLive(f: (n: LiveNote) => void) { hearers.add(f); return () => { hearers.delete(f); }; },
    items: { make: q.make, change: q.change, remove: q.remove, unremove: q.unremove, undoEntry: q.undoEntry, all }, /** goes up whenever an item here may have changed */ stirred: stirred as ReadonlySignal<number>,
    /** whether this browser is still this person's: another tab may have signed in as someone else, and nothing's sent as them */ same: async () => !!account() && await d.db.get('meta', 'account') === account(),
    /** for keys and the like: this device's own table, wiped with the rest */
    kept: { get: <T>(k: string) => d.db.get<T>('keys', `${account()} ${k}`), set: (k: string, v: unknown) => account() ? q.writing(putOwn(account(), `${account()} ${k}`, v)) : Promise.reject(new CallFailed('signed_out')) },
    /** Whoever this browser is signed in as, whichever tab said so last. */
    whose: () => d.db.get<string>('meta', 'account'), lasting: d.db.lasting,
  };
}
export type Store = ReturnType<typeof store>;
export type { Patch };
