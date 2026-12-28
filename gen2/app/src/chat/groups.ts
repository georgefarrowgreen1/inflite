// Who's in each group, and whether each of them is who they say, kept right as things come in. A device has its own list of a group, sealed to itself (`list:<chat>`), and changes it only
// by the notes in the chat that say somebody came or went (takeList and takeBare in packages/crypto). InFlite says who's there too, and the two have to be the same before anything's
// sealed. When they aren't, the likeliest reason is that this device is behind, so it looks again and reads back by itself before it says that anything's wrong.
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import { LockError, listHash, openSaid, sameList, takeBare, takeList, type Listed, type Mine } from '@inflite/crypto';
import type { ChatPerson, ChatRow, Said } from '@inflite/contract';
import type { ChatDb, Trouble, Write } from './store.ts';
import type { Keeping } from './kept.ts';
import { NO_KEYS, isThem, shown, trust, trusts, type GroupList, type InIt, type Keys, type ListSaid } from './trust.ts';

export interface GroupsDeps {
  db: ChatDb; account: string; /** this person's Chat keys, the one in use first */ me(): Promise<Mine[]>; kept: Pick<Keeping, 'get' | 'change' | 'heard'>;
  /** everything that's new (wire.ts) */ look(): Promise<void>; /** a page further back in a chat; true once it's all here */ older(chat: string): Promise<boolean>; online: ReadonlySignal<boolean>;
  /** a key was agreed to, or a list taken: what couldn't be opened or sent may be now */ told?(): void;
}
/** Whom something's sealed to, by account. `n`: in a group, the number of its list. */
export interface Toward { to: Record<string, string>; /** the second keys of those who have one */ seconds: Record<string, string>; n?: number; list?: ListSaid }
export type Who = { state: 'right' | 'looking' | 'wrong'; unknown: string[] };
export interface Groups {
  /** Reads what's here. Everything else may be asked at any time, and waits for it. */ start(): Promise<void>; stop(): void;
  keys: ReadonlySignal<Keys>; changed(account: string): boolean; checked(account: string): boolean; who(chat: string): Who; /** those whose keys aren't what they were */ warned: ReadonlySignal<string[]>;
  row(chat: string): ChatRow | undefined; person(account: string): ChatPerson | undefined;
  /** The one InFlite shows for them, or the one it had shown when they looked, from now on. */ agree(account: string, key?: string): Promise<void>; check(account: string, on: boolean): Promise<void>; /** Asks InFlite again. Settles when it's known. */ again(chat: string): Promise<void>;
  /** The second keys of these, of those who have one that goes with the key that's trusted for them. */ seconds(to: Record<string, string>): Record<string, string>;
  /** Whom to seal something to in a chat now, or why not. */ toward(chat: string): Promise<Toward | Trouble>;
  /** Whether whoever wrote this was in the group then. */ was(chat: string, at: string, by: InIt): Promise<boolean>;
  /** Something said in a group says which list it was sealed for. One that isn't the list here is looked into. */ says(s: Said, list: ListSaid | undefined): Promise<void>;
  /** This device's list, for making the next one. Null: it isn't right, so nothing's to be made from it. */ list(chat: string): Promise<GroupList | null>; /** The same, when all that's wrong is one person whom nobody added: the list without them, so that they can be taken out. */ without(chat: string, account: string): Promise<GroupList | null>; /** Everything's looked at again, with keys this device didn't have before: a list that wouldn't open may now. */ afresh(): Promise<void>; /** once whatever's come in has been seen to */ settled(): Promise<void>;
}
interface Span { after: string; all: InIt[] }
/** A list as it's kept here. `had`: who was in one they've left. */
type Held = GroupList & { had?: InIt[] };
const AGAIN = 20e3, PAIR = -1, RIGHT: Who = { state: 'right', unknown: [] }, LOOKING: Who = { state: 'looking', unknown: [] }, first = (name: string) => name.trim().split(/\s+/)[0] || 'They';
export const notInYet = (p: ChatPerson | undefined): Trouble => ({ why: 'key', said: `${first(p?.name ?? '')} ${p?.name ? 'hasn’t' : 'haven’t'} set up a key for messages yet, so this waits until then.` });

export function groups(d: GroupsDeps): Groups {
  const chats = new Map<string, ChatRow>(), people = new Map<string, ChatPerson>(), keys = signal<Keys>(NO_KEYS), whos = signal<ReadonlyMap<string, Who>>(new Map()), keyOf = signal<ReadonlyMap<string, string | null>>(new Map()), at = d.account;
  const lists = new Map<string, GroupList | null>(), spans = new Map<string, Promise<Span[]>>(), found = new Map<string, string>(), odd = new Map<string, { at: string; list: ListSaid | undefined }>(), /** when the last was said that was for the list here */ like = new Map<string, string>(), noted = new Map<string, Said[]>(), looking = new Map<string, Promise<void>>();
  let over = false, offs: (() => void)[] = [], begun: Promise<void> | null = null, busy: Promise<unknown> = Promise.resolve(), due = false, dirty = new Set<string>(), all = false, /** somebody's key has come that hasn't been met */ anew = false;
  const one = <T>(go: () => Promise<T>): Promise<T> => { const mine = busy.then(go, go); busy = mine.catch(() => {}); return mine; };
  const mine = async () => { const m = await d.me(); if (!m.length) throw new LockError('missing'); return m; };

  /* ---- what's here ---- */
  async function read() { for (const [m, t] of [[chats, 'chats'], [people, 'people']] as const) { m.clear(); for (const r of await d.db.all(t)) (m as Map<string, unknown>).set('account' in r ? r.account : r.id, r); } noted.clear(); anew = true; }
  /** Every note that changes a group's list, by when it was. */
  async function notes(chat: string): Promise<Said[]> { let n = noted.get(chat); if (!n) { n = (await d.db.page(chat, { most: Infinity })).filter((s) => s.note?.n !== undefined); noted.set(chat, n); } return n; }
  function heard(w: Write[]) {
    let changed = false; const touch = (chat: string) => { dirty.add(chat); changed = true; };
    for (const x of w) {
      if (x.in === 'chats') { if ('clear' in x) chats.clear(); else if ('drop' in x) { chats.delete(x.drop); lists.delete(x.drop); } else { const was = chats.get(x.put.id); chats.set(x.put.id, x.put); if (!was || was.list !== x.put.list || was.left !== x.put.left || was.people.map((p) => p.account).join() !== x.put.people.map((p) => p.account).join()) touch(x.put.id); } }
      else if (x.in === 'people') { if ('clear' in x) people.clear(); else if ('drop' in x) people.delete(x.drop); else { const was = people.get(x.put.account); people.set(x.put.account, x.put); if (!was || was.key !== x.put.key || was.gen1 !== x.put.gen1) { anew = changed = true; } } }
      else if (x.in === 'said') { if ('clear' in x) { noted.clear(); } else if ('put' in x && x.put.note?.n !== undefined) { const n = noted.get(x.put.chat), s = x.put; if (n) noted.set(s.chat, [...n.filter((y) => y.id !== s.id), s].sort((a, b) => a.at < b.at ? -1 : 1)); touch(s.chat); } }
    }
    if (changed) soon();
  }
  function soon() { if (due || over) return; due = true; void one(async () => { due = false; await tidy(); }).catch(() => {}); }

  /* ---- whose keys ---- */
  async function meet(): Promise<void> {
    const came = new Set([...people.values()].flatMap((p) => p.gen1 && p.account !== `old_${p.gen1}` ? [`old_${p.gen1}`] : [])), /* (who they were in the older InFlite is them, not somebody else) */ seen = [...people.values()].filter((p) => !came.has(p.account)), go = (was: Keys | null) => seen.reduce((h, p) => shown(h, p).held, { keys: was ?? NO_KEYS, lists: {} }).keys, now = await d.kept.get<Keys>('keys');
    const next = go(now) === (now ?? NO_KEYS) ? now ?? NO_KEYS : await d.kept.change<Keys>('keys', (was) => { const k = go(was); return k === NO_KEYS ? was : k; }) ?? NO_KEYS;
    keyOf.value = new Map(seen.map((p) => [p.account, p.key])); if (JSON.stringify(next) !== JSON.stringify(keys.peek())) { keys.value = next; all = true; spans.clear(); d.told?.(); }
  }
  const isNew = (account: string) => { const key = keyOf.value.get(account); return !!key && trust.met(keys.value, { account, key }).is === 'changed'; };

  /* ---- who's in a group ---- */
  /** People by what they're called now: a list from before a friend came across has them as they were, and mine from before I did has me.
   *  Somebody nobody's heard of any more was here under an account that's been taken away again: whoever has the key they had is them. */
  function named(had: GroupList, m: Mine[]): GroupList {
    const lost = (p: InIt) => p.account !== at && !p.account.startsWith('old_') && !people.has(p.account) ? [...people.values()].find((x) => x.key === p.key && x.account !== at && trust.opens(keys.peek(), x.account, null)[0] === p.key && !had.all.some((q) => q.account === x.account)) : undefined, l = had.all.some(lost) ? { n: had.n, all: had.all.map((p) => ({ ...p, account: lost(p)?.account ?? p.account })) } : had;
    let h = { keys: keys.peek(), lists: { l } }; for (const p of l.all) if (p.account.startsWith('old_')) { const now = [...people.values()].find((x) => x.gen1 && `old_${x.gen1}` === p.account && x.account !== p.account); if (now) h = { keys: h.keys, lists: shown(h, now).held.lists as { l: GroupList } }; }
    const mineToo = h.lists.l.all.some((p) => p.account === at); return mineToo ? h.lists.l : { n: l.n, all: h.lists.l.all.map((p) => p.account.startsWith('old_') && m.some((x) => x.key === p.key) ? { account: at, key: p.key } : p) };
  }
  const opened = (s: Said, m: Mine[]) => openSaid<Listed>(m, { kind: 'join', chat: s.chat, id: s.id, n: s.note!.n! }, s.key!, s.body!, s.wrap!).then((o) => o.what);
  const sealed = (s: Said) => !!(s.body && s.wrap && s.key);
  /** Who there was before this happened, by what it says: only for what was said back then, and never for sealing. */
  const undone = (all: InIt[], s: Said): InIt[] => { const n = s.note!, who = n.who ?? [], back = (accounts: string[]) => accounts.filter((a) => !all.some((p) => p.account === a)).map((account) => ({ account, key: trust.opens(keys.peek(), account, null)[0] ?? '' })); return n.is === 'joined' ? all.filter((p) => !who.includes(p.account)) : n.is === 'left' ? [...all, ...back([s.by])] : n.is === 'out' ? [...all, ...back(who)] : all; };
  /** A group from the older InFlite has nobody's sealed list to begin with. It begins with who was in it when a device first saw it, each with the key that's trusted for them. */
  function began(c: ChatRow, ns: Said[], m: Mine[]): GroupList | null {
    if (!c.was || ns.some((s) => s.note!.is === 'joined' && s.note!.who?.includes(at)) || c.list !== ns.length || ns.some((s, i) => s.note!.n !== i + 1)) return null;
    let all = c.people.map(({ account }) => ({ account, key: account === at ? m[0]!.key : trust.opens(keys.peek(), account, null)[0] ?? '' })); for (const s of ns.toReversed()) all = undone(all, s); return { n: 0, all: all.filter((p) => p.key) };
  }
  /** The note that somebody's key has changed says no more than that, and may come before the key does, here or with whoever sealed the next list: then theirs in it is one they had before. It's put
   *  right by the one there is now, once that's trusted, and by every device alike. */
  function caught(l: GroupList, ns: Said[], m: Mine[]): GroupList {
    const now = (p: InIt) => { const [is, ...old] = p.account === at ? m.map((x) => x.key) : trust.opens(keys.peek(), p.account, null); return is && is !== p.key && old.includes(p.key) && (p.account === at || people.get(p.account)?.key === is && !isNew(p.account)) && ns.some((s) => s.note!.is === 'key' && s.by === p.account) ? { ...p, key: is } : p; };
    const all = l.all.map(now); return all.some((p, i) => p !== l.all[i]) ? { n: l.n, all } : l;
  }
  /** Who a chat of two is with, kept from when it was first seen: InFlite's word that somebody else is in it too, or instead, isn't taken. `n` is less than any group's has, so neither can be shown as the other. */
  async function two(c: ChatRow): Promise<{ with: string[]; right: boolean }> {
    const others = c.people.filter((p) => p.account !== at), one = others.length === 1 ? others[0]!.account : null, name = `list:${c.id}`, held = await d.kept.get<Held>(name); if (held && held.n !== PAIR) return { with: [], right: false };
    if (!held) return { with: others.map((p) => p.account), right: !!one };
    // (somebody who's come across from the older InFlite is who they were there. Another key of theirs is asked about, as anybody's is)
    const is = named(held, await mine()).all[0]?.account ?? '', came = one && people.get(one)?.gen1, now = one && (one === is || !!came && is === `old_${came}`) ? one : null; return { with: now ? [is, now] : [is], right: !!now };
  }
  /** The first time one's sealed for, or sent in, who that's with is put down. */
  async function hold(c: ChatRow): Promise<boolean> {
    const { right } = await two(c), one = c.people.find((p) => p.account !== at); if (right) await d.kept.change<Held>(`list:${c.id}`, (was) => was ?? { n: PAIR, all: [{ account: one!.account, key: keyOf.peek().get(one!.account) ?? '' }] }); return right;
  }
  type Settled = { list: GroupList | null; stuck?: 'key' | 'behind' };
  async function settle(c: ChatRow): Promise<Settled> {
    const name = `list:${c.id}`, m = await mine(), held = await d.kept.get<Held>(name);
    // (whoever leaves keeps the number, with nobody in it, so that an older list can't be shown to them as a new one)
    if (c.left) { const n = Math.max(held?.n ?? 0, ...(await notes(c.id)).map((s) => s.note!.n!)); if (held?.all.length || !held) await d.kept.change<Held>(name, (was) => was && !was.all.length ? was : { n: Math.max(n, was?.n ?? 0), all: [], ...(was?.all.length ? { had: was.all } : {}) }); lists.set(c.id, null); return { list: null }; }
    const ns = await notes(c.id), ok = trusts(keys.peek(), at, m.map((x) => x.key)), friends = [at, ...[...chats.values()].filter((x) => x.kind === 'pair').flatMap((x) => x.people.map((p) => p.account))]
      // (back in one they'd left: only by somebody who was in it with them, or whose key they've checked)
      .filter((a) => a === at || !held?.had || held.had.some((p) => p.account === a) || trust.isChecked(keys.peek(), a)); let now = held ? named(held, m) : began(c, ns, m), stuck: Settled['stuck'];
    for (const s of ns) {
      const n = s.note!.n!; if (now && n <= now.n) continue; stuck = undefined;
      try {
        if (sealed(s)) { const t = takeList(now, await opened(s, m), s.key!, ok, friends); if ('list' in t) now = named(t.list, m); else if (t.no === 'key') { stuck = 'key'; break; } continue; }
        if (!now) continue; const by = s.by, t = s.note!.is === 'left' ? takeBare(now, n, { left: by }, ok) : s.note!.is === 'key' ? takeBare(now, n, { who: by, now: by === at ? m[0]!.key : people.get(by)?.key ?? '' }, ok) : { no: 'stranger' as const };
        if ('list' in t) now = t.list; else if (t.no === 'key') { stuck = 'key'; break; } else if (t.no === 'missed') stuck = 'behind';
      } catch (e) { if (!(e instanceof LockError)) throw e; /* (it doesn't open, or it isn't a list: it counts for nothing) */ }
    }
    if (now) now = caught(now, ns, m);
    if (now && JSON.stringify(now) !== JSON.stringify(held)) { const next = now; now = await d.kept.change<GroupList>(name, (was) => was && was.n > next.n ? was : next) ?? now; }
    const before = lists.get(c.id); if (JSON.stringify(before) !== JSON.stringify(now)) { lists.set(c.id, now); spans.delete(c.id); if (before !== undefined) d.told?.(); }
    return { list: now, ...(stuck ? { stuck } : now && now.n < c.list || !now ? { stuck: 'behind' as const } : {}) };
  }
  /** Something said since the last change to the list that wasn't sealed for the list here. */
  async function isOdd(c: ChatRow, l: GroupList): Promise<boolean> {
    const o = odd.get(c.id); if (!o) return false; const last = (await notes(c.id)).at(-1);
    // (in one nobody's sealed a list for yet, whoever's agreed to someone's new key has a different one from whoever hasn't)
    if (l.n !== c.list || last && o.at < last.at || l.n === 0 && l.all.some((p) => isNew(p.account) || trust.opens(keys.peek(), p.account, null).length > 1)) { if (last && o.at < last.at) odd.delete(c.id); return false; }
    if (await sameList(c.id, l, o.list)) { odd.delete(c.id); return false; } return true;
  }
  const say = (chat: string, w: Who) => { const was = whos.peek().get(chat); if (was && was.state === w.state && was.unknown.join() === w.unknown.join()) return; whos.value = new Map([...whos.peek(), [chat, w]]); if (was && w.state === 'right') d.told?.(); };
  /** Holds the list here against InFlite's. What isn't right is looked into once by itself; if it's no different after that, it's said. */
  async function judge(c: ChatRow, looked = false): Promise<void> {
    if (c.kind !== 'group' || c.left) { if (c.left && c.kind === 'group') await settle(c); if (c.kind !== 'group' && !c.left && !c.ended) await hold(c); found.delete(c.id); say(c.id, RIGHT); return; }
    const { list, stuck } = await settle(c), there = c.people.map(({ account }) => ({ account, key: account === at ? '' : keyOf.peek().get(account) ?? '' })), // (someone who came with a group from the older InFlite, and has never had a key, isn't in a list yet)
      m = trust.against(list, list?.n === 0 ? there.filter((p) => p.account === at || p.key || !people.has(p.account)) : there, c.list);
    // (it waits for somebody to say yes to a key, and that's asked about by itself)
    if (stuck === 'key' && c.people.some((p) => isNew(p.account)) || m.state === 'right' && !await isOdd(c, list!)) { found.delete(c.id); say(c.id, RIGHT); return; }
    const sig = JSON.stringify([c.list, list, c.people.map((p) => p.account), odd.get(c.id)]); if (looked) found.set(c.id, sig);
    if (found.get(c.id) === sig) { say(c.id, { state: 'wrong', unknown: list ? there.filter((p) => !list.all.some((x) => isThem(x, p.account, [p.key]))).map((p) => p.account) : [] }); return; } say(c.id, LOOKING); void into(c.id).catch(() => {});
  }
  /** Looks into one: whatever's new, then as far back as it takes to find what was missed. */
  function into(chat: string): Promise<void> {
    const was = looking.get(chat); if (was) return was; const go = (async () => {
      await Promise.resolve(); await d.look(); for (;;) { const c = chats.get(chat); if (!c || c.left || over) return; const s = await one(async () => { await meet(); return settle(c); }); if (s.stuck !== 'behind' || await d.older(chat)) break; }
      await one(async () => { const c = chats.get(chat); if (c) await judge(c, true); });
    })().catch((e) => { if (!over) again(); throw e; }).finally(() => looking.delete(chat)); looking.set(chat, go); return go;
  }
  let later: ReturnType<typeof setTimeout> | undefined;
  /** Those that couldn't be looked into are, once there's a connection, or in a while. */
  const restless = () => { for (const [id, w] of whos.peek()) if (w.state === 'looking' && !over) void into(id).catch(() => {}); }, again = () => { clearTimeout(later); later = setTimeout(restless, AGAIN); (later as { unref?(): void }).unref?.(); };
  async function tidy(): Promise<void> {
    if (over) return; // (what comes while they're met is for the next time round, which is waiting already)
    if (anew || all) { anew = false; all = true; await meet(); } const those = all ? [...chats.keys()] : [...dirty]; all = false; dirty = new Set(); for (const id of those) { const c = chats.get(id); if (c && !over) await judge(c); }
  }

  /* ---- back then ---- */
  /** Who was in a group from each change on, worked back from who is now. */
  async function built(chat: string): Promise<Span[]> {
    const c = chats.get(chat), ns = await notes(chat), m = await mine(), held = lists.get(chat), out: Span[] = []; let now: InIt[] = held?.all.length ? held.all : (c?.people ?? []).map(({ account }) => ({ account, key: account === at ? m[0]!.key : keyOf.peek().get(account) ?? '' }));
    const top = held?.all.length ? held.n : Infinity;
    for (let i = ns.length - 1; i >= 0; i--) { const s = ns[i]!; if (s.note!.n! > top) continue; out.unshift({ after: s.at, all: now }); const p = ns[i - 1]; now = p && sealed(p) && (p.by === at ? m.some((x) => x.key === p.key) : trust.opens(keys.peek(), p.by, null).includes(p.key!)) ? await opened(p, m).then((l) => named({ n: l.n, all: l.all }, m).all, () => undone(now, s)) : undone(now, s); }
    return [{ after: '', all: now }, ...out];
  }
  const start = () => begun ??= (async () => { offs = [d.db.heard(heard), d.kept.heard((name) => { if (name === 'keys') { anew = true; soon(); } else if (name.startsWith('list:')) { dirty.add(name.slice(5)); soon(); } })]; await one(async () => { await read(); await tidy(); });
    let was = d.online.peek(); offs.push(d.online.subscribe((on) => { if (on && !was) restless(); was = on; })); })();
  const settled = async () => { await start(); for (let b; b !== busy;) { b = busy; await b; } };

  const self: Groups = {
    start, stop() { over = true; clearTimeout(later); for (const f of offs) f(); }, settled, keys, row: (id) => chats.get(id), person: (a) => people.get(a), changed: isNew, checked: (a) => trust.isChecked(keys.value, a), who: (chat) => whos.value.get(chat) ?? (chats.get(chat)?.kind === 'group' ? LOOKING : RIGHT),
    warned: computed(() => [...keyOf.value.keys()].filter(isNew)),
    async agree(account, that) {
      await start(); const key = that ?? people.get(account)?.key; if (!key) return; await one(async () => {
        const before = await d.kept.get<Keys>('keys') ?? NO_KEYS; await d.kept.change<Keys>('keys', (was) => trust.agreed({ keys: was ?? NO_KEYS, lists: {} }, account, key).keys);
        // (in a list nobody's sealed yet, theirs is simply changed)
        for (const c of chats.values()) if (c.kind === 'group' && lists.get(c.id)?.n === 0) await d.kept.change<GroupList>(`list:${c.id}`, (l) => l && trust.agreed({ keys: before, lists: { l } }, account, key).lists.l!);
        anew = true; await tidy();
      });
    },
    async check(account, on) { await start(); await one(async () => { await d.kept.change<Keys>('keys', (was) => was && trust.checked(was, account, on, Date.now())); anew = true; await tidy(); }); },
    async afresh() { await start(); all = true; spans.clear(); found.clear(); soon(); await settled(); },
    async again(chat) { await start(); found.delete(chat); await into(chat); },
    seconds: (to) => Object.fromEntries(Object.entries(to).flatMap(([a, key]) => { const p = a === at ? undefined : people.get(a); return p?.kem && p.key === key ? [[a, p.kem]] : []; })),
    async toward(chat) {
      await settled(); for (let i = 0; i < 2 && self.who(chat).state === 'looking'; i++) { await into(chat).catch(() => {}); await settled(); } const c = chats.get(chat), m = await mine(); if (!c || c.left || c.ended) return { why: 'no', said: c?.left ? 'You’re not in this group any more.' : 'You can’t chat with them now.' };
      const l = c.kind === 'group' ? lists.get(chat) : null; if (c.kind === 'group' && (!l || self.who(chat).state !== 'right') || c.kind !== 'group' && !await one(() => hold(c))) return { why: 'who' };
      const none = c.people.find((p) => p.account !== at && !keyOf.peek().get(p.account)); if (none) return notInYet(people.get(none.account)); if (c.people.some((p) => p.account !== at && isNew(p.account))) return { why: 'key' };
      const theirs = (a: string) => trust.opens(keys.peek(), a, null)[0]!; const whole = (to: Record<string, string>) => ({ to, seconds: self.seconds(to) }); if (!l) return whole(Object.fromEntries([[at, m[0]!.key], ...c.people.flatMap((p) => p.account === at ? [] : [[p.account, theirs(p.account)]])]));
      if (l.n !== c.list) return { why: 'who' }; if (l.all.some((p) => p.key !== (p.account === at ? m[0]!.key : theirs(p.account)))) return { why: 'key' };
      return { ...whole(Object.fromEntries(l.all.map((p) => [p.account, p.key]))), n: l.n, list: { n: l.n, h: await listHash(chat, l.n, l.all.map((p) => p.key)) } };
    },
    async was(chat, place, by) {
      await start(); if (by.account === at) return true; const c = chats.get(chat); if (c && c.kind !== 'group') { const w = (await two(c)).with; return !w.length || w.includes(by.account); } let s = spans.get(chat); if (!s) { s = built(chat); spans.set(chat, s); s.catch(() => spans.delete(chat)); } const at_ = (await s).findLast((x) => x.after < place) ?? (await s)[0]!;
      return at_.all.some((p) => p.account === by.account || !!p.key && p.key === by.key);
    },
    async says(s, list) {
      const c = chats.get(s.chat), l = lists.get(s.chat); if (!c || c.kind !== 'group' || c.left || s.by === at || s.form !== 2 || s.n > 0 || !l) return; const o = odd.get(s.chat);
      // (they're opened several at once, and again each time they're shown: one from before the last that was right says nothing any more)
      if ((like.get(s.chat) ?? '') >= s.at || o && (o.at > s.at || o.at === s.at && o.list?.h === list?.h)) return;
      if (await sameList(s.chat, l, list)) { if (s.at > (like.get(s.chat) ?? '')) like.set(s.chat, s.at); const now = odd.get(s.chat); if (now && now.at <= s.at) { odd.delete(s.chat); dirty.add(s.chat); soon(); } return; } const last = (await notes(s.chat)).at(-1); if (last && s.at < last.at || (like.get(s.chat) ?? '') >= s.at || (odd.get(s.chat)?.at ?? '') > s.at) return; odd.set(s.chat, { at: s.at, list }); dirty.add(s.chat); soon();
    },
    async without(chat, who) {
      await settled(); const c = chats.get(chat), l = lists.get(chat), w = self.who(chat), m = await mine(); if (!c || !l || c.left || l.n !== c.list || w.state !== 'wrong' || w.unknown.join() !== who || c.people.length !== l.all.length + 1) return null;
      return l.all.every((p) => c.people.some((x) => x.account === p.account) && (p.account === at ? p.key === m[0]!.key : !isNew(p.account) && trust.opens(keys.peek(), p.account, null)[0] === p.key)) ? l : null;
    },
    async list(chat) { await settled(); const c = chats.get(chat), l = lists.get(chat); return c && l && !c.left && l.n === c.list && self.who(chat).state === 'right' ? l : null; },
  };
  return self;
}
