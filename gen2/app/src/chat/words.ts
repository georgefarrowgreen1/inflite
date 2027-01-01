// What's shown: the chats, and one chat with its lines, made of what this device keeps, what's still to go, and the words, which are opened as they're
// wanted and only ever in memory. It follows the store and never the network, so everything's the same with no connection. What's written is put in
// what's shown at the moment it's written, not read back: something that was waiting and is now said would otherwise be gone for a moment in between.
import { inShort } from './body.ts';
import { batch, computed, effect, signal, untracked, type ReadonlySignal, type Signal } from '@preact/signals';
import { addressOf, chatDays, failed, type CallFailed } from '@inflite/client';
import type { ChatAsk, ChatMe, ChatPerson, ChatRow, LaterRow, MarkRow, Said } from '@inflite/contract';
import type { Asked, Body, Chat, Draft, Going, Had, Happened, Later, Line, Mark, Marked, Me, More, NotShown, Pal, ReadBy, Talk, Them } from './index.ts';
import type { Outgoing } from '../parts/talk.ts';
import type { ChatDb, Kept, Out, Write } from './store.ts';
import type { Keeping } from './kept.ts';
import { UNDRAWN } from './once.ts';
import { KEEPS, goesBy, isPast, isWhole, sooner } from './days.ts';
import { goesAt, type Wire } from './wire.ts';

/** What came of opening something. */
export type Opened = { body: Body } | { not: Extract<NotShown, 'locked' | 'newer' | 'stranger'> };
/** open.ts: opens one thing at a time, by the keys and lists this device trusts, and never throws. */
export interface Opener {
  said(s: Said): Promise<Opened>; /** null: it can't be opened, was taken off, or whoever made it isn't in the group's list at its place */ mark(m: MarkRow): Promise<Mark | null>; later(l: LaterRow): Promise<Body | null>;
  /** what's in `box`, of one of ours that's waiting */ waiting(o: Out): Promise<Body | Mark | null>;
}
export interface ShownDeps {
  db: ChatDb; account: string; open: Opener; wire: Pick<Wire, 'older' | 'typing'>; kept: Pick<Keeping, 'draft' | 'brief' | 'heard'>;
  /** Each reads signals, so that what's shown follows them. */ trust: { changed(account: string): boolean; checked(account: string): boolean; /** `unknown` by account */ who(chat: string): { state: 'right' | 'looking' | 'wrong'; unknown: string[] } };
  /** Those of `out` being sent at this moment, by `turn`, and how much of their files is up, 0 to 1. */ going: ReadonlySignal<ReadonlyMap<string, number>>;
  online: ReadonlySignal<boolean>; seen: ReadonlySignal<boolean>; /** the address of someone's photo. It may read signals too */ face(account: string): string | null | undefined;
  /** body.ts: what stands for one in a line of a list, and the links in someone's words */ short(b: Body): string; links(t: string): { href: string }[]; now?(): number; pause?(ms: number): Promise<unknown>;
}
export interface Shown {
  chats: ReadonlySignal<Chat[] | null>; friends: ReadonlySignal<Pal[]>; asks: ReadonlySignal<Asked[]>; unread: ReadonlySignal<number>; mine: ReadonlySignal<Me | null>; outgoing: ReadonlySignal<Outgoing[]>;
  /** One chat, for useTalk to wrap: `use` while it's on the screen. The same `id` and `at` give the same one while anybody's using it. */ talk(id: string, at?: string): { talk: ReadonlySignal<Talk>; use(): () => void }; /** What's being written in it is read again, by whatever shows it: it was written here, and not in the web's own box. */ redraft(chat: string): void; /** Those at the top of the list are had ready from now on, so that they open at once. For a quiet moment */ ready(): void;
  /** What was said, opened: from memory, or a few at a time. For search, forwarding, reports. */ words(all: Said[]): Promise<Map<string, Opened>>;
  readBy(id: string): Promise<ReadBy>; allOf(chat: string, what: 'photos' | 'files' | 'links'): Promise<{ line: string; at: number; file?: Had; link?: string }[]>; line(id: string): Promise<Line | null>;
  /** A key was agreed to, or a list came: what couldn't be opened is tried again. */ again(): void; stop(): void;
}
/** How many are opened between two breaths, how many lines are fetched at once, and the most a chat's opened with when there's a lot that's new. */
export const AT_ONCE = 25, LINES = 50, NEW_MOST = 300, /** words are let go of after this long out of sight */ FORGET = 10 * 60e3;
/** What stands for what somebody answered, once that's gone; and a chat's last line when all that was said has. */
export const GONE = 'A message that isn’t here any more', EMPTY = `Nothing in the last ${chatDays} days`;
const TAIL = 12, DAY = 864e5, MINUTE = 60e3, HERE_NOW = 2 * MINUTE, LINGERS = 10e3, /** how many chats are had ready: more than a list shows at once, and as many as come with their messages at first */ READY = 20;
const ms = (s: string | undefined) => s ? Date.parse(s) : 0, first = (name: string) => name.trim().split(/\s+/)[0] || name, byAt = (a: Said, b: Said) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0;
const listed = (all: string[]) => all.length < 2 ? all[0] ?? '' : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;

/** What's shown of one chat's end, for the list: the newest few, oldest first. `unread`: how many there are past where this device has read to. */
interface Tail { said: Said[]; all: boolean; unread?: { upto: string; n: number } }
interface Window {
  id: string; at?: string; chat: Signal<string | null | undefined>; said: Signal<Said[]>; marks: Signal<Map<string, MarkRow[]>>; /** the last of these isn't the newest there is */ short: Signal<boolean>; /** there are more before */ more: Signal<boolean>;
  back: Signal<{ waiting: boolean; error: CallFailed | null }>; on: Signal<{ waiting: boolean; error: CallFailed | null }>; newFrom: Signal<string | undefined>; draft: Signal<Draft>; begun: boolean; ready: Signal<boolean>; used: number; left: boolean; over: boolean; talk: ReadonlySignal<Talk>;
}
const still = { waiting: false, error: null };

export function shown(d: ShownDeps): Shown {
  const { db, account, open: opener } = d, now = d.now ?? Date.now, pause = d.pause ?? ((n: number) => new Promise((ok) => { setTimeout(ok, n); })); let over = false;
  /** Every so often, for what only time changes: who's here, what's quiet, what's faded. */ const clock = signal(now()), /** those to be seen once that have been asked for here and not drawn, by file, and when */ undrawn = signal<ReadonlyMap<string, number>>(new Map());

  /* ---- what there is ---- */
  const rows = signal<ReadonlyMap<string, ChatRow>>(new Map()), people = signal<ReadonlyMap<string, ChatPerson>>(new Map()), me = signal<ChatMe | null>(null), asked = signal<ReadonlyMap<string, ChatAsk>>(new Map()), laters = signal<ReadonlyMap<string, LaterRow>>(new Map());
  const out = signal<readonly Out[]>([]), backs = signal<ReadonlyMap<string, string | true>>(new Map()), drafts = signal<ReadonlySet<string>>(new Set()), /** each in one line */ writing = signal<ReadonlyMap<string, string>>(new Map()), tails = signal<ReadonlyMap<string, Tail>>(new Map()), /** it's been told what there is, once at least */ told = signal(false), loaded = signal(false);
  /** How far this device has read in each, once it's said so: InFlite's own number may come later than one that was on its way. */ const readTo = new Map<string, string>();
  const windows = new Map<string, Window>(), outOf = (chat: string) => out.value.filter((o) => o.chat === chat);
  const changed = <K, V>(s: Signal<ReadonlyMap<K, V>>, go: (m: Map<K, V>) => void) => { const m = new Map(s.peek()); go(m); s.value = m; };

  /* ---- opening ---- */
  type Had1 = { sig: string; v: unknown }; const opened = new Map<string, Had1>(), /** goes up as more are opened */ more = signal(0);
  type Want = { key: string; sig: string; at: string; go(): Promise<unknown> }; const wanted = new Map<string, Want>(), waiters: { keys: Set<string>; ok(): void }[] = []; let busy = false, asleep = false;
  const sigOf = (s: Said) => `${s.form} ${s.n} ${s.body?.length ?? ''}`, had = <T>(key: string, sig: string): T | undefined => { const o = opened.get(key); return o?.sig === sig ? o.v as T : undefined; };
  const forSaid = (s: Said): Want => ({ key: s.id, sig: sigOf(s), at: s.at, go: () => opener.said(s).then((o) => quoting(o, s.chat)) }), forMark = (m: MarkRow): Want => ({ key: `${m.msg} ${m.by}`, sig: `${m.id} ${m.body.length}`, at: m.at, go: () => opener.mark(m) });
  const forLater = (l: LaterRow): Want => ({ key: `later ${l.id}`, sig: `${l.version}`, at: '', go: () => opener.later(l) }), forOut = (o: Out): Want => ({ key: `out ${o.turn}`, sig: 'box' in o ? o.box ?? '' : '', at: '~', go: () => opener.waiting(o) });
  const isWords = (s: Said) => !s.back && !s.note;
  /** Whoever waits for what isn't wanted any more has it. */ const done = () => { for (const x of [...waiters]) { for (const k of x.keys) if (!wanted.has(k)) x.keys.delete(k); if (!x.keys.size) { waiters.splice(waiters.indexOf(x), 1); x.ok(); } } };
  function want(all: Want[], wake = false): void {
    if (over || asleep && !wake) return; for (const w of all) if (opened.get(w.key)?.sig !== w.sig && wanted.get(w.key)?.sig !== w.sig) wanted.set(w.key, w); if (busy || !wanted.size) return; busy = true;
    void (async () => {
      while (wanted.size && !over) {
        // (what's still to go and what's in the chat that's open, however old it is; then the newest)
        const here = new Set([...windows.values()].flatMap((w) => w.used ? w.said.peek().map((s) => s.id) : [])), now = (w: Want) => Number(w.at === '~' || here.has(w.key)), some = [...wanted.values()].sort((a, b) => now(b) - now(a) || (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, AT_ONCE); await Promise.all(some.map(async (w) => { let v: unknown; try { v = await w.go(); } catch { v = null; } /* (what's been changed since isn't put back to this) */ if (wanted.get(w.key) === w) { opened.set(w.key, { sig: w.sig, v }); wanted.delete(w.key); } }));
        done(); more.value++; if (wanted.size) await pause(0);
      }
      busy = false;
    })();
  }
  const until = (all: Want[]) => new Promise<void>((ok) => { if (over) return ok(); const keys = new Set(all.filter((w) => opened.get(w.key)?.sig !== w.sig).map((w) => w.key)); if (!keys.size) return ok(); waiters.push({ keys, ok }); want(all, true); });
  /** Everything that's shown now, or would be. */
  const need = () => { if (!asleep) want([...[...tails.peek().values()].flatMap((t) => t.said.slice(-2).filter(isWords).map(forSaid)), ...out.peek().filter((o) => 'box' in o && o.box).map(forOut), ...[...windows.values()].flatMap((w) => w.used || !w.left || early.has(w) ? [...w.said.peek().filter(isWords).map(forSaid), ...[...w.marks.peek().values()].flat().map(forMark), ...[...laters.peek().values()].filter((l) => l.chat === w.chat.peek()).map(forLater)] : [])]); };
  /** Everything that's still in a chat is here. */ const wholly = (chat: string) => isWhole(backs.value.get(chat), clock.value);
  /** What somebody's answered goes from their answer too, once it's gone: only that there was something is left. (Not while it may not have come yet, or was before this person was in the group.) */
  async function quoting(o: Opened, chat: string): Promise<Opened> {
    // (who said it, and what, are as it is here itself: an answer could say anything of either)
    const as = 'body' in o ? o.body.re : undefined, from = as && await db.said(as.id), its = from && opened.get(from.id)?.v as Opened | null | undefined, true_ = as && from && { ...as, by: from.by, ...(its && 'body' in its ? { t: inShort(its.body) } : {}) };
    if (true_ && (true_.by !== as.by || true_.t !== as.t)) return { body: { ...(o as { body: Body }).body, re: true_ } };
    const re = as, c = rows.peek().get(chat); if (!re || re.t === GONE || !isWhole(backs.peek().get(chat), now()) || !c || c.kind === 'group' && joinedAt(c) + KEEPS > now()) return o;
    return await db.said(re.id) || out.peek().some((x) => x.id === re.id) ? o : { body: { ...(o as { body: Body }).body, re: { ...re, t: GONE } } };
  }
  /** Looks again, as something's gone or there's nothing more to come. */
  async function requote(): Promise<void> {
    let some = false; for (const w of windows.values()) { const chat = w.chat.peek(); if (chat) for (const s of w.said.peek()) { const had = opened.get(s.id), o = had?.v as Opened | null | undefined; if (!o || !('body' in o) || !o.body.re) continue; const to = await quoting(o, chat); if (over) return; if (to !== o && opened.get(s.id) === had) { opened.set(s.id, { ...had!, v: to }); some = true; } } } if (some) more.value++;
  }
  const saidIn = (s: Said): Opened | undefined => had<Opened | null>(s.id, sigOf(s)) ?? (opened.get(s.id)?.sig === sigOf(s) ? { not: 'locked' } : undefined);
  let slept = 0; const joinedAt = (c: ChatRow) => ms(c.people.find((p) => p.account === account)?.joined);

  /* ---- people ---- */
  const nameOf = (a: string) => a === account ? me.value?.name ?? '' : people.value.get(a)?.name || 'Someone';
  function them(a: string): Them {
    const p = people.value.get(a), seen = p?.seen ? Date.parse(p.seen) : null;
    return { account: a, name: nameOf(a), ...(p?.handle ? { handle: p.handle } : {}), avatar: d.face(a) ?? null, online: seen !== null && clock.value - seen < HERE_NOW, lastSeen: seen, came: a === account || (p?.came ?? true), keyChanged: a !== account && d.trust.changed(a), checked: a !== account && d.trust.checked(a) };
  }
  const others = (c: ChatRow) => c.people.filter((p) => p.account !== account);
  const chatName = (c: ChatRow) => { if (c.kind === 'group') return c.name || listed(others(c).map((p) => first(nameOf(p.account)))) || 'A group'; const o = others(c)[0]; return o ? nameOf(o.account) : 'Someone'; };
  function whoIn(chat: string): Chat['who'] { return d.trust.who(chat).state; }

  /* ---- a chat, in the list ---- */
  /** Someone's own way of having it, with what's been changed here and hasn't gone. */
  function mineIn(c: ChatRow): { unread: number; again: boolean; pinned: boolean; quiet?: number | 'always'; only?: 'named' | 'none' } {
    let { again, pinned, quiet, only } = c.mine, upto = readTo.get(c.id) ?? ''; for (const o of outOf(c.id)) { if (o.do === 'read') { if (o.upto > upto) upto = o.upto; again = false; } else if (o.do === 'mine') { if (o.set.again !== undefined) again = o.set.again; if (o.set.pinned !== undefined) pinned = o.set.pinned; if (o.set.quiet !== undefined) quiet = o.set.quiet ?? undefined; if (o.set.only !== undefined) only = o.set.only ?? undefined; } }
    const t = tails.value.get(c.id), read = upto <= c.mine.read ? c.mine.unread : upto >= (c.last ?? '') ? 0 : Math.min(c.mine.unread, t?.unread?.upto === upto ? t.unread.n : t ? newIn(t.said, upto) : c.mine.unread);
    // (InFlite said how many when it was last asked: what's gone since isn't one of them, as far as the end of it that's here goes)
    const first = [upto, c.mine.read].sort().at(-1)!, unread = read && t && (t.all || !!t.said[0] && (t.said[0].at <= first || isPast(t.said[0], clock.value))) ? Math.min(read, newIn(t.said, first)) : read;
    const q = quiet === undefined || quiet === 'always' ? quiet : Date.parse(quiet); return { unread, again, pinned, ...(q === undefined || q !== 'always' && q <= clock.value ? {} : { quiet: q }), ...(only ? { only } : {}) };
  }
  const newIn = (all: Said[], upto: string) => all.filter((s) => s.at > upto && s.by !== account && !s.note && !s.back && !isPast(s, clock.value)).length;
  /** (or it's past the 30 days that anything's kept) */
  const faded = (s: Said, c: ChatRow | undefined) => { if (isPast(s, clock.value)) return true; const at = goesAt(s, c, { account, receipts: me.value?.receipts ?? true }); return at !== undefined && at <= clock.value; };
  const said = (n: Happened, by: string): string => {
    const who = listed(n.who.map((p) => p.account === account ? 'you' : first(p.name))), one = by === account ? 'You' : first(nameOf(by)), self = n.who.length === 1 && n.who[0]!.account === by;
    switch (n.is) {
      case 'joined': return self ? `${one} joined` : `${one} added ${who}`; case 'left': return `${one} left`; case 'out': return self ? `${one} left` : `${one} took ${who} out`;
      case 'key': return self && by === account ? 'Your key changed' : `${self ? `${one}’s` : `${who}’s`} key changed`; case 'named': return n.name?.trim() ? `${one} changed the name to ${n.name}` : `${one} took the name away`;
      case 'fades': return n.days && n.days < chatDays ? `Messages fade ${n.days === 1 ? 'a day' : `${n.days} days`} after they’re read` : `Messages stay for ${chatDays} days from now on`;
    }
  };
  const happened = (s: Said): Happened => ({ is: s.note!.is, who: (s.note!.who ?? [s.by]).map(them), ...(s.note!.name === undefined ? {} : { name: s.note!.name }), ...(s.note!.days === undefined ? {} : { days: s.note!.days }) });
  /** What's waiting to be said, as it was last changed, or as it `was` while that's being opened: undefined if it wasn't anything yet, null when it can't be. */
  const waitingWords = (o: Out & { do: 'say' }, mine: Out[], was?: Body): Body | null | undefined => { const e = mine.filter((x): x is Out & { do: 'edit' } => x.do === 'edit' && x.id === o.id && x.trouble?.why !== 'no').at(-1), to = e ? had<Body | null>(`out ${e.turn}`, e.box) : null; if (to || to === undefined && was) return to ?? was; const b = had<Body | null>(`out ${o.turn}`, o.box); return b === undefined ? was : b; };
  /** The words that each chat's line in the list was last made of, and whose: they stay until what they're changed to is open, as in the chat. */ const lined = new Map<string, { id: string; body: Body | undefined }>();
  function lastLine(c: ChatRow, mine: Out[]): { line?: string; at: number; fresh?: { by?: string } } {
    const tail = tails.value.get(c.id), hidden = new Set(mine.flatMap((o) => o.do === 'hide' ? [o.id] : [])), all = (tail?.said ?? []).filter((s) => !hidden.has(s.id) && !faded(s, c)), s = all.at(-1), waits = mine.filter((o): o is Out & { do: 'say' } => o.do === 'say' && !all.some((x) => x.id === o.id)).at(-1), group = c.kind === 'group';
    const wasOf = (id: string) => { const was = asleep ? undefined : lined.get(c.id); return was?.id === id ? was.body : undefined; }, lead = (by: string, words: string) => !group ? words : `${by === account ? 'You' : first(nameOf(by))}: ${words}`;
    if (waits) { const b = waitingWords(waits, mine, wasOf(waits.id)); lined.set(c.id, { id: waits.id, body: b ?? undefined }); return { ...(b ? { line: lead(account, d.short(b)) } : b === null ? { line: '' } : {}), at: Math.max(waits.at, ms(s?.at)) }; }
    const joined = joinedAt(c), at = Math.max(ms(s?.at), ms(c.last)) || joined, been = joined + KEEPS <= clock.value;
    // (all that was said has gone, though there's still a chat)
    if (tail && !s && been && (tail.all || wholly(c.id))) return { at, line: EMPTY }; if (!tail || !s && c.last) return { at };
    // (nothing's been said yet that this person has: only that there's a chat)
    if (!been && tail.all && all.every((x) => x.note)) { const by = [...all].reverse().find((x) => x.note!.is === 'joined' && (x.note!.who ?? [x.by]).includes(account))?.by ?? (group ? c.runs : undefined); return { at, fresh: by && by !== account ? { by } : {}, line: !group ? 'You can chat now' : by && by !== account ? `${first(nameOf(by))} added you` : s && s.note!.is !== 'joined' ? said(happened(s), s.by) : 'You made this group' }; }
    if (!s) return { at }; if (s.note) return { at, line: said(happened(s), s.by) }; if (s.back || mine.some((o) => o.do === 'back' && o.id === s.id && o.trouble?.why !== 'no')) return { at, line: s.by === account ? 'You took this back' : lead(s.by, 'Taken back') };
    const edit = mine.filter((o) => o.do === 'edit' && o.id === s.id).at(-1), e = edit ? had<Body | null>(`out ${edit.turn}`, 'box' in edit ? edit.box ?? '' : '') : null, was = wasOf(s.id), o = saidIn(s) ?? (was && { body: was }), b = (e === undefined ? was : e) ?? (o && 'body' in o ? o.body : undefined); lined.set(c.id, { id: s.id, body: b });
    return { at, ...(b ? { line: lead(s.by, d.short(b)) } : o ? { line: '' } : {}) };
  }
  function chatOf(c: ChatRow): Chat {
    const mine = outOf(c.id), all = others(c).map((p) => them(p.account)), pal = c.kind === 'pair' ? all[0] : undefined, { line, at, fresh } = lastLine(c, mine), how = mineIn(c);
    return {
      id: c.id, kind: c.kind === 'pair' ? 'friend' : 'group', name: chatName(c), avatar: c.kind === 'pair' ? pal?.avatar ?? null : c.picture ? addressOf('chat.picture.get', { params: { id: c.id, hash: c.picture } }) : null, unread: how.unread, flying: 0, pinned: how.pinned, at, keyChanged: all.some((p) => p.keyChanged), ...(line === undefined ? {} : { line }),
      people: all, ...(c.runs ? { runs: c.runs } : {}), typing: (d.wire.typing.value.get(c.id) ?? []).filter((a) => a !== account).map((a) => first(nameOf(a))), draft: drafts.value.has(c.id), ...(drafts.value.has(c.id) && writing.value.get(c.id) ? { writing: writing.value.get(c.id)! } : {}), again: how.again, ...(how.quiet === undefined ? {} : { quiet: how.quiet }), ...(how.only ? { only: how.only } : {}), ...(sooner(c.fade) ? { fade: sooner(c.fade)! } : {}),
      ...(c.left ? { over: 'left' as const } : c.ended ? { over: 'ended' as const } : {}), ...(fresh ? { fresh } : {}), who: whoIn(c.id),
    };
  }
  const chats = computed<Chat[] | null>(() => { void more.value; return loaded.value && (told.value || rows.value.size) ? [...rows.value.values()].map(chatOf).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at - a.at || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1)) : null; });
  const friends = computed<Pal[]>(() => [...rows.value.values()].filter((c) => c.kind === 'pair' && !c.ended && !c.left && others(c).length).map((c) => { const p = them(others(c)[0]!.account); return { id: c.id, account: p.account, handle: p.handle ?? '', name: p.name, avatar: p.avatar, online: p.online, lastSeen: p.lastSeen, keyChanged: p.keyChanged, verified: p.checked, blocked: false, came: p.came }; }).sort((a, b) => a.name.localeCompare(b.name)));
  const asks = computed<Asked[]>(() => [...asked.value.values()].map((a) => ({ id: a.id, account: a.who.account, handle: a.who.handle ?? '', name: a.who.name, at: ms(a.at), dir: a.dir, avatar: a.dir === 'in' ? d.face(a.who.account) ?? null : null })).sort((a, b) => b.at - a.at));
  const unread = computed(() => (chats.value ?? []).reduce((n, c) => c.quiet || c.only || c.over ? n : n + (c.unread || Number(c.again)), 0));
  const mine = computed<Me | null>(() => { const m = me.value; return m && { id: account, account, name: m.name, handle: m.handle ?? '', avatar: d.face(account) ?? null, pigeons: false, receipts: m.receipts, about: m.about, typing: m.typing, notices: m.notices }; });
  const outgoing = computed<Outgoing[]>(() => out.value.flatMap((o) => o.do === 'say' ? [{ id: o.id, chatId: o.chat, state: d.going.value.has(o.turn) ? 'sending' as const : o.trouble?.why === 'no' ? 'failed' as const : 'queued' as const }] : []));

  /* ---- a line ---- */
  function goingOf(o: Out): Going {
    const done = d.going.value.get(o.turn); if (done !== undefined) return { state: 'sending', ...('files' in o && o.files.length ? { done } : {}) };
    return o.trouble ? { state: 'stopped', why: o.trouble.why, ...(o.trouble.said ? { said: o.trouble.said } : {}) } : { state: 'waiting' };
  }
  const waits = (b: Body): Had[] => (b.files ?? []).map((f) => ({ ...f }));
  function lineOfOut(o: Out & { do: 'say' }, mine: Out[], was?: Line): Line {
    const b = waitingWords(o, mine, was?.body), known = opened.get(`out ${o.turn}`)?.sig === o.box;
    return { id: o.id, at: o.at, mine: true, by: account, name: nameOf(account), avatar: d.face(account) ?? null, ...(b ? { body: b } : { not: known ? 'locked' as const : 'opening' as const }), files: b ? waits(b) : [], marks: [], going: goingOf(o), can: { edit: false, back: false, forward: false, mark: false } };
  }
  /** `was`: the line as it's drawn now. What's been changed stays as it was until what it was changed to is open, so that nothing's gone for a moment. */
  function lineOf(s: Said, on: MarkRow[], c: ChatRow, mine: Out[], was?: Line): Line {
    const of = mine.filter((o) => o.id === s.id), last = <D extends Out['do']>(what: D) => of.filter((o): o is Out & { do: D } => o.do === what).at(-1), going = of.filter((o) => o.trouble?.why === 'no' || o.do === 'edit').at(-1), took = last('back'), edit = last('edit'), my = s.by === account, back = !!s.back || !!took && took.trouble?.why !== 'no';
    const o = isWords(s) && !back ? saidIn(s) ?? (was?.body && { body: was.body }) : undefined, to = edit && edit.trouble?.why !== 'no' ? had<Body | null>(`out ${edit.turn}`, edit.box) : null, changed = to === undefined && was?.edited ? was.body : to, body = back || s.note ? undefined : changed ?? (o && 'body' in o ? o.body : undefined), open = !c.ended && !c.left;
    // (a file it names that InFlite doesn't have with it isn't there for anyone)
    const files = (body?.files ?? []).map((f): Had => { const is = s.files.find((x) => x.id === f.id), seen = !!is?.once && (my ? is.opened.some((a) => a !== account) : is.opened.includes(account) && !(clock.value - (undrawn.value.get(f.id) ?? -Infinity) < UNDRAWN)); return { ...f, ...(is?.once ? { once: true as const } : {}), ...(seen ? { seen: true as const } : {}), ...(!is || is.gone ? { gone: true as const } : {}) }; });
    const mark = last('mark'), markOf = (key: string, sig: string, by: string) => { const v = had<Mark | null>(key, sig); return v === undefined ? was?.marks.find((m) => m.by === by)?.mark : v; }, marks = on.filter((m) => m.by !== account || !mark || mark.trouble?.why === 'no').flatMap((m): Marked[] => { const v = markOf(`${m.msg} ${m.by}`, `${m.id} ${m.body.length}`, m.by); return v ? [{ by: m.by, name: nameOf(m.by), mine: m.by === account, mark: v }] : []; }); if (mark?.box && mark.trouble?.why !== 'no') { const v = markOf(`out ${mark.turn}`, mark.box, account); if (v) marks.push({ by: account, name: nameOf(account), mine: true, mark: v }); }
    const them = others(c).filter((p) => p.joined <= s.at), read = them.filter((p) => p.read && p.read >= s.at).length, reached = them.filter((p) => p.got && p.got >= s.at || p.read && p.read >= s.at).length, fades = goesAt(s, c, { account, receipts: me.value?.receipts ?? true }), goes = fades && Math.min(fades, goesBy(s)), young = my && s.form !== 1 && open && !back && !s.note && clock.value - ms(s.at) < DAY;
    return {
      id: s.id, at: ms(s.at), mine: my, by: s.by, name: nameOf(s.by), avatar: d.face(s.by) ?? null, ...(body ? { body } : s.note ? { happened: happened(s) } : { not: back ? 'back' as const : !o ? 'opening' as const : 'not' in o ? o.not : 'locked' as const }), files, marks: back ? [] : marks, ...(going ? { going: goingOf(going) } : {}),
      ...(s.edited || changed ? { edited: ms(s.edited) || edit!.at } : {}), ...(goes === undefined ? {} : { goes }), ...(!my && !back && (s.named?.includes(account) || body?.re?.by === account) ? { forYou: true as const } : {}),
      ...(my && !s.note && !back ? { got: them.length && read === them.length ? 'read' as const : them.length && reached === them.length ? 'delivered' as const : 'sent' as const, ...(c.kind === 'group' ? { readBy: read } : {}) } : {}),
      can: { edit: young && !!body, back: young, forward: open && !!body && !sooner(c.fade) && !sooner(s.fade) && !files.some((f) => f.once || f.gone), mark: open && !!body }, ...(s.was ? { was: s.was.id } : {}),
    };
  }

  /* ---- one chat ---- */
  /** The chat that's meant: one from the older InFlite has its own id now. */
  const idOf = (id: string): string | undefined => { const all = rows.peek(); if (all.has(id)) return id; for (const c of all.values()) if (c.was === id || c.kind === 'pair' && others(c).some((p) => p.account === id || people.peek().get(p.account)?.gen1 === id)) return c.id; return undefined; };
  /** From here on there's nothing missing between two of them. */
  const from = (chat: string) => { const b = backs.peek().get(chat); return b === true ? '' : b ?? rows.peek().get(chat)?.last ?? ''; };
  const marksOf = async (all: Said[]) => { const m = new Map<string, MarkRow[]>(); for (const x of all.length ? await db.marksOn(all.map((s) => s.id)) : []) m.set(x.msg, [...m.get(x.msg) ?? [], x]); return m; };
  /** Shows what there is from one place to another, or to the newest, as it is once it's been read: something may be written meanwhile. */
  async function show(w: Window, a: string | undefined, z?: string, to: { short?: boolean; /** what there is from there on, when it's just been read, and what `wrote` was before it was */ had?: { n: number; all: Said[] } } = {}): Promise<void> {
    const chat = w.chat.peek()!;
    // (whatever doesn't need the one before it is asked for with it: on a slow phone each wait on the disk is a good part of how long a chat takes to open)
    for (let { had } = to; ; had = undefined) {
      const n = had?.n ?? wrote, all = had?.all ?? (a === undefined ? await db.page(chat, { ...(z ? { before: z } : {}), most: Infinity }) : (await Promise.all([db.get('said', [chat, a]), db.page(chat, { after: a, ...(z ? { before: z } : {}), most: Infinity }), z && z !== a ? db.get('said', [chat, z]) : undefined])).flat().filter((x): x is Said => !!x));
      const is = all.filter((x) => x.at >= from(chat)), [marks, before] = await Promise.all([marksOf(is), is[0] ? db.page(chat, { before: is[0].at, most: 1 }) : []]); if (w.over) return; if (n !== wrote) continue;
      batch(() => { w.said.value = is; w.marks.value = marks; if (to.short !== undefined) w.short.value = to.short; w.more.value = !isWhole(backs.peek().get(chat), now()) || !!before[0] && before[0].at >= from(chat); }); need(); void requote(); return;
    }
  }
  /** What's shown when it's opened: the newest, with all that's new if that isn't too much; or what's round one message. */
  async function begin(w: Window): Promise<void> {
    if (w.begun || w.over) return; const chat = idOf(w.id); if (chat === undefined) { if (told.peek() && loaded.peek()) w.chat.value = null; return; } w.begun = true; w.chat.value = chat;
    const c = rows.peek().get(chat)!, how = mineIn(c), upto = [c.mine.read, readTo.get(chat) ?? ''].sort().at(-1)!; void draft(w, chat);
    if (w.at) {
      const s = await find(w, chat, w.at); if (w.over) return;
      if (s) { const [a, b] = await Promise.all([db.page(chat, { before: s.at, most: LINES / 2 }), db.page(chat, { after: s.at, most: LINES / 2 + 1 })]), more = b.length > LINES / 2; if (w.over) return; await show(w, a[0]?.at ?? s.at, more ? b.at(-2)!.at : undefined, { short: more }); newAt(w, how.unread, upto); w.ready.value = true; return; }
    }
    const n = wrote, all = (await db.page(chat, { most: Math.max(LINES, Math.min(NEW_MOST, how.unread + 10)) })).filter((s) => s.at >= from(chat)); if (w.over) return; await show(w, all[0]?.at, undefined, { short: false, had: { n, all } }); newAt(w, how.unread, upto); w.ready.value = true;
    // (this device may have next to nothing of it yet)
    if (all.length < 10 && !isWhole(backs.peek().get(chat), now())) void older(w);
  }
  const newAt = (w: Window, unread: number, upto: string) => { w.newFrom.value = unread ? w.said.peek().find((s) => s.at > upto && s.by !== account && !s.note)?.id : undefined; };
  /** A message by its id, going back as far as it takes. Null: it isn't in this chat any more, or can't be reached now. */
  async function find(w: Window, chat: string, id: string): Promise<Said | null> {
    let error: CallFailed | null = null; try {
      for (let all = isWhole(backs.peek().get(chat), now()); ;) {
        const s = await db.said(id) ?? await db.said(`msg_${id}`); if (s && (s.chat !== chat || all || s.at >= from(chat))) return s.chat === chat ? s : null; if (all || w.over) return null;
        w.back.value = { waiting: true, error: null }; w.ready.value = true; all = await d.wire.older(chat);
      }
    } catch (e) { error = failed(e); return null; } finally { if (!w.over) w.back.value = { waiting: false, error }; }
  }
  /** They're brought once they can be read, so that they come together. (One that's slow is left to come by itself.) */ const opens = (all: Said[]) => Promise.race([until(all.filter(isWords).map(forSaid)), pause(2000)]);
  async function older(w: Window): Promise<void> {
    const chat = w.chat.peek(); if (!chat || w.back.peek().waiting || w.over) return; w.back.value = { waiting: true, error: null }; let error: CallFailed | null = null; const end = () => w.short.peek() ? w.said.peek().at(-1)?.at : undefined;
    try {
      for (;;) {
        const at = w.said.peek().find((s) => s.at >= from(chat))?.at, here = (await db.page(chat, { ...(at ? { before: at } : {}), most: LINES })).filter((s) => s.at >= from(chat)), all = isWhole(backs.peek().get(chat), now()); if (w.over) return;
        if (here.length >= LINES || all) { await show(w, here[0]?.at ?? at, end()); await opens(here); break; } let whole = false; try { whole = await d.wire.older(chat); } catch (e) { if (here.length) { await show(w, here[0]!.at, end()); await opens(here); } else error = failed(e); break; }
        if (whole && backs.peek().get(chat) !== true) changed(backs, (m) => m.set(chat, true));
      }
    } catch (e) { error = failed(e); } finally { if (!w.over) w.back.value = { waiting: false, error }; }
  }
  async function newer(w: Window): Promise<void> {
    const chat = w.chat.peek(), is = w.said.peek(), at = is.at(-1)?.at; if (!chat || w.on.peek().waiting || w.over || !w.short.peek()) return; w.on.value = { waiting: true, error: null };
    try { const next = await db.page(chat, { ...(at ? { after: at } : {}), most: LINES + 1 }), more = next.length > LINES; if (!w.over) { await show(w, is[0]?.at, more ? next.at(-2)!.at : undefined, { short: more }); await opens(next.slice(0, LINES)); } } finally { w.on.value = still; }
  }
  /** All of it again as it is on this device: everything there was has been replaced. */
  async function afresh(w: Window): Promise<void> {
    const chat = w.chat.peek(); if (!w.begun || !chat) return begin(w); if (w.over || !w.ready.peek() || !rows.peek().has(chat)) return; const is = w.said.peek(), z = is.at(-1)?.at;
    if (w.short.peek() && z && z >= from(chat)) return show(w, is[0]!.at, z); const end = (await db.page(chat, { most: LINES }))[0]?.at, a = is[0]?.at; if (!w.over) await show(w, a && end && a < end ? a : end, undefined, { short: false });
  }
  async function draft(w: Window, chat: string): Promise<void> { const is = await d.kept.draft(chat).catch(() => null); if (!w.over) w.draft.value = is ?? { t: '' }; }
  function windowOf(id: string, at?: string): Window {
    const key = `${id} ${at ?? ''}`, there = windows.get(key); if (there) return there; const lines = new Map<string, { sig: string; line: Line }>(); let drawn = false, coming = false;
    const w: Window = { id, ...(at ? { at } : {}), chat: signal(undefined), said: signal([]), marks: signal(new Map()), short: signal(false), more: signal(false), back: signal(still), on: signal(still), newFrom: signal(undefined), draft: signal({ t: '' }), begun: false, ready: signal(false), used: 0, left: false, over: false, talk: null as never };
    /** The same line while it's the same, so that only what's changed is drawn again. */
    const same = (l: Line): Line => { const sig = JSON.stringify({ ...l, body: undefined }), was = lines.get(l.id); if (was?.sig === sig && was.line.body === l.body) return was.line; lines.set(l.id, { sig, line: l }); return l; };
    const all = computed<Line[]>(() => {
      void more.value; const c = rows.value.get(w.chat.value ?? ''); if (!c) return []; const mine = outOf(c.id), hidden = new Set(mine.flatMap((o) => o.do === 'hide' ? [o.id] : [])), is = w.said.value.filter((s) => !hidden.has(s.id) && !faded(s, c)), has = new Set(is.map((s) => s.id));
      // (what comes once there's something to look at is drawn when its words are open: drawn before, it'd be read out without them, and grow under whoever's reading)
      const was = (id: string) => asleep ? undefined : lines.get(id)?.line, at = is.map((s) => lineOf(s, w.marks.value.get(s.id) ?? [], c, mine, was(s.id))); if (!drawn) drawn = w.ready.value && at.every((l) => l.not !== 'opening');
      const here = drawn ? at.filter((l) => l.not !== 'opening' || lines.has(l.id)) : at; coming = here.length < at.length;
      return [...here.map(same), ...(w.short.value ? [] : mine.flatMap((o) => o.do === 'say' && !has.has(o.id) && !hidden.has(o.id) ? [same(lineOfOut(o, mine, was(o.id)))] : []))];
    });
    let waited: Later[] = []; const later = computed<Later[]>(() => {
      const bodyOf = (id: string, key: string, sig: string) => { const b = had<Body | null>(key, sig); return b === undefined && !asleep ? waited.find((x) => x.id === id)?.body : b; };
      void more.value; const id = w.chat.value, mine = out.value.filter((o) => o.chat === id), l = new Map<string, Later>(); for (const r of laters.value.values()) if (r.chat === id) { const b = bodyOf(r.id, `later ${r.id}`, `${r.version}`); l.set(r.id, { id: r.id, chat: r.chat, due: ms(r.due), ...(b ? { body: b } : {}), files: b ? waits(b) : [], ...(r.stuck ? { stuck: r.stuck } : {}) }); }
      for (const o of mine) { if (o.do === 'say' || o.do === 'drop' && o.trouble?.why !== 'no') l.delete(o.id); if (o.do === 'later') { const b = bodyOf(o.id, `out ${o.turn}`, o.box); l.set(o.id, { id: o.id, chat: o.chat, due: ms(o.due), ...(b ? { body: b } : {}), files: b ? waits(b) : [], going: goingOf(o) }); } } return waited = [...l.values()].sort((a, b) => a.due - b.due);
    });
    const goBack = () => { void older(w); }, goOn = () => { void newer(w); }, chat = computed<Chat | null | undefined>(() => { const id = w.chat.value; return typeof id === 'string' ? w.ready.value ? chats.value?.find((c) => c.id === id) ?? null : undefined : id; });
    const back = computed<More | undefined>(() => w.more.value || w.back.value.waiting ? { ...w.back.value, get: goBack } : undefined), on = computed<More | undefined>(() => w.short.value ? { ...w.on.value, get: goOn } : undefined);
    (w as { talk: ReadonlySignal<Talk> }).talk = computed<Talk>(() => {
      const c = chat.value, its = c ? all.value : [], trust = typeof w.chat.value === 'string' ? d.trust.who(w.chat.value) : null, o = back.value, n = on.value;
      return { chat: c, lines: its, ...(c && coming ? { coming } : {}), ...(w.newFrom.value ? { newFrom: w.newFrom.value } : {}), ...(o ? { older: o } : {}), ...(n ? { newer: n } : {}), typing: c?.typing ?? [], draft: w.draft.value, later: later.value, who: { state: trust?.state ?? 'looking', unknown: (trust?.unknown ?? []).map(them) } };
    });
    windows.set(key, w); void begin(w); void letGo(key, w); return w;
  }
  /** Those that are ready and nobody's opened yet. One that's opened is let go of as any is, and then had ready again. */
  const early = new Set<Window>(); let wants = false;
  const ready = () => { if (!wants || over) return; const top = (chats.peek() ?? []).slice(0, READY).map((c) => c.id); for (const w of early) if (!top.includes(w.id) || windows.get(`${w.id} `) !== w) { early.delete(w); w.over = true; if (windows.get(`${w.id} `) === w) windows.delete(`${w.id} `); } for (const id of top) if (!windows.has(`${id} `)) { const w = windowOf(id); w.left = true; early.add(w); } };
  /** Once nobody's been looking at it for a little. */
  const letGo = async (key: string, w: Window) => { await pause(LINGERS); if (!w.used && windows.get(key) === w && !early.has(w)) { w.over = true; windows.delete(key); ready(); } };

  /* ---- following what's written ---- */
  const upsert = (all: Said[], s: Said): Said[] => { const i = all.findIndex((x) => x.id === s.id); if (i >= 0) { const to = [...all]; to[i] = s; return all[i]!.at === s.at ? to : to.sort(byAt); } return !all.length || s.at > all.at(-1)!.at ? [...all, s] : [...all, s].sort(byAt); };
  /** Goes up as anything's written that a chat is made of. */ let wrote = 0;
  /** What's just gone was written here, so it needn't be opened to be read: a line would be without its words for a moment. */
  function known(all: Write[]): void {
    const knows = (key: string, o: Had1) => { opened.set(key, o); if (wanted.delete(key)) done(); }, is = out.peek(), went = new Set(all.flatMap((x) => x.in === 'out' && 'drop' in x ? [x.drop] : [])); if (!is.length) return;
    for (const x of all) if ('put' in x && x.in === 'said') { const s = x.put, o = is.filter((o) => o.id === s.id && (o.do === 'say' && !s.edited || o.do === 'edit' && went.has(o.turn))).at(-1), b = o && 'box' in o && had<Body | null>(`out ${o.turn}`, o.box ?? ''); if (b && isWords(s) && opened.get(s.id)?.sig !== sigOf(s)) knows(s.id, { sig: sigOf(s), v: { body: b } satisfies Opened }); }
      else if ('put' in x && x.in === 'marks' && x.put.by === account) { const m = x.put, o = is.filter((o) => o.do === 'mark' && o.mark === m.id && went.has(o.turn)).at(-1), v = o && 'box' in o && o.box && had<Mark | null>(`out ${o.turn}`, o.box); if (v) knows(`${m.msg} ${m.by}`, { sig: `${m.id} ${m.body.length}`, v }); }
  }
  const draftName = (k: string) => /^(?:draft|strip):(.*)$/.exec(k)?.[1], hasDraft = new Map<string, boolean>();
  const drafted = () => { const is = new Set([...hasDraft].flatMap(([k, on]) => on ? [draftName(k)!] : [])); if (is.size !== drafts.peek().size || [...is].some((c) => !drafts.peek().has(c))) drafts.value = is; };
  const briefs = new Map<string, number>();
  /** What's being written in one, for its line in the list. (It's changed as it's typed, and only the newest of it is wanted.) */
  async function brief(chat: string): Promise<void> { const n = (briefs.get(chat) ?? 0) + 1; briefs.set(chat, n); const t = await d.kept.brief(chat).catch(() => ''); if (!over && briefs.get(chat) === n && (writing.peek().get(chat) ?? '') !== t) changed(writing, (m) => { if (t) m.set(chat, t); else m.delete(chat); }); }
  /** The end of each of these, read again. */
  async function retail(all: string[]): Promise<void> {
    const n = wrote, got = await Promise.all(all.map(async (id) => [id, await db.page(id, { most: TAIL })] as const)); if (over) return; if (n !== wrote) return retail(all);
    changed(tails, (m) => { for (const [id, s] of got) if (rows.peek().has(id)) m.set(id, { ...m.get(id), said: s, all: s.length < TAIL && isWhole(backs.peek().get(id), now()) }); else m.delete(id); }); need();
  }
  /** Where something's been read here and not told yet, what's left can only be counted. */
  async function recount(chat: string): Promise<void> { const upto = readTo.get(chat), c = rows.peek().get(chat); if (!upto || !c || upto >= (c.last ?? '')) return; const n = newIn(await db.page(chat, { after: upto, most: Infinity }), upto); if (!over && readTo.get(chat) === upto) changed(tails, (m) => { const t = m.get(chat); if (t) m.set(chat, { ...t, unread: { upto, n } }); }); }
  function follow(all: Write[]): void {
    if (all.some((x) => x.in === 'said' || x.in === 'marks' || x.in === 'chats')) wrote++; known(all); const again = new Set<string>(), count = new Set<string>(); let whole = false;
    batch(() => {
      const r = new Map(rows.peek()), p = new Map(people.peek()), a = new Map(asked.peek()), l = new Map(laters.peek()), b = new Map(backs.peek()), t = new Map(tails.peek()), hit = new Set<string>(); let o = out.peek() as Out[]; const saids = new Map<Window, Said[]>(), marks = new Map<Window, Map<string, MarkRow[]>>();
      const openIn = (chat: string) => [...windows.values()].filter((w) => w.chat.peek() === chat && w.begun), saidOf = (w: Window) => saids.get(w) ?? w.said.peek(), marksIn = (w: Window) => { let m = marks.get(w); if (!m) marks.set(w, m = new Map(w.marks.peek())); return m; };
      const one = <K, V>(m: Map<K, V>, x: { put?: V; drop?: K; clear?: true }, key: (v: V) => K) => { if (x.clear) m.clear(); else if (x.put) m.set(key(x.put), x.put); else m.delete(x.drop!); };
      for (const x of all) { hit.add(x.in); const any = x as never; switch (x.in) {
        case 'chats': one(r, any, (c) => c.id); if ('put' in x) again.add(x.put.id); break; case 'people': one(p, any, (c) => c.account); break; case 'asks': one(a, any, (c) => c.id); break; case 'later': one(l, any, (c) => c.id); break;
        case 'out': if ('clear' in x) o = []; else if ('drop' in x) o = o.filter((e) => e.turn !== x.drop); else { o = [...o.filter((e) => e.turn !== x.put.turn), x.put].sort((c, e) => c.turn < e.turn ? -1 : 1); if (x.put.do === 'read' && x.put.upto > (readTo.get(x.put.chat) ?? '')) { readTo.set(x.put.chat, x.put.upto); count.add(x.put.chat); } } break;
        case 'kept': if ('clear' in x) hasDraft.clear(); else { const k = 'put' in x ? (x.put as Kept).name : x.drop; const chat = draftName(k); if (chat) { hasDraft.set(k, 'put' in x && !!x.put.box); void brief(chat); } } break;
        case 'meta': if ('put' in x) { if (x.put.k === 'me') me.value = x.put.v as ChatMe; else if (x.put.k === 'seq') told.value = true; else if (x.put.k.startsWith('once:')) undrawn.value = new Map([...undrawn.peek(), [x.put.k.slice(5), x.put.v as number]]); else if (x.put.k.startsWith('back:')) { const c = x.put.k.slice(5); b.set(c, x.put.v as string | true); const e = t.get(c); if (e && !e.all && isWhole(x.put.v as string | true, now()) && e.said.length < TAIL) t.set(c, { ...e, all: true }); } } else if ('drop' in x) { if (x.drop.startsWith('back:')) b.delete(x.drop.slice(5)); else if (x.drop.startsWith('once:')) { const m = new Map(undrawn.peek()); m.delete(x.drop.slice(5)); undrawn.value = m; } } else { b.clear(); told.value = false; me.value = null; undrawn.value = new Map(); } break;
        case 'said':
          if ('clear' in x) { whole = true; break; } if ('put' in x && isPast(x.put, now())) break;
          if ('put' in x) {
            const s = x.put, e = t.get(s.chat); if (e) { /* (what's all here isn't, once there's more of it than is looked at) */ if (e.all || !e.said.length || s.at >= e.said[0]!.at) { const is = upsert(e.said, s); t.set(s.chat, { ...e, said: is.slice(-TAIL), all: e.all && is.length <= TAIL }); } else if (e.said.some((z) => z.id === s.id)) again.add(s.chat); } else again.add(s.chat); if (readTo.has(s.chat)) count.add(s.chat); if (whole) break;
            for (const w of openIn(s.chat)) { const is = saidOf(w); if (is.some((z) => z.id === s.id) || (!is.length ? w.ready.peek() && s.at >= from(s.chat) : s.at > is[0]!.at) && !(w.short.peek() && s.at > is.at(-1)!.at)) saids.set(w, upsert(is, s)); else if (is.length && s.at < is[0]!.at && !w.more.peek()) w.more.value = true; }
          } else { const [chat, at] = x.drop, e = t.get(chat); if (e?.said.some((s) => s.at === at)) { t.set(chat, { ...e, said: e.said.filter((s) => s.at !== at) }); again.add(chat); } for (const w of openIn(chat)) if (saidOf(w).some((s) => s.at === at)) saids.set(w, saidOf(w).filter((s) => s.at !== at)); }
          break;
        case 'marks':
          if ('clear' in x) break; { const msg = 'put' in x ? x.put.msg : x.drop[0], by = 'put' in x ? x.put.by : x.drop[1]; for (const w of windows.values()) if (saidOf(w).some((s) => s.id === msg)) { const m = marksIn(w), left = (m.get(msg) ?? []).filter((y) => y.by !== by); m.set(msg, 'put' in x ? [...left, x.put].sort((c, e) => c.at < e.at ? -1 : 1) : left); } } break;
        case 'files': break;
      } }
      if (hit.has('chats')) { rows.value = r; for (const id of [...t.keys()]) if (!r.has(id)) t.delete(id); } if (hit.has('people')) people.value = p; if (hit.has('asks')) asked.value = a; if (hit.has('later')) laters.value = l; if (hit.has('out')) out.value = o; if (hit.has('kept')) drafted(); if (hit.has('meta')) backs.value = b; if (hit.has('said') || hit.has('meta') || hit.has('chats')) tails.value = t;
      for (const [w, s] of saids) w.said.value = s; for (const [w, m] of marks) w.marks.value = m;
    });
    const ends = whole ? [...rows.peek().keys()] : [...again].filter((c) => !tails.peek().has(c) || tails.peek().get(c)!.said.length < 3 && !tails.peek().get(c)!.all); if (ends.length) void retail(ends); for (const c of count) void recount(c);
    for (const w of windows.values()) { if (whole) void afresh(w); else if (!w.begun) void begin(w); } need(); if (all.some((x) => x.in === 'said' && 'drop' in x || x.in === 'meta' && 'put' in x && x.put.k.startsWith('back:'))) void requote();
  }

  /* ---- starting ---- */
  let waiting: Write[][] | null = [];
  const off = [
    db.heard((all) => { if (waiting) waiting.push(all); else follow(all); }),
    d.kept.heard((name, here) => { const chat = draftName(name); if (!here && chat) for (const w of windows.values()) if (w.chat.peek() === chat) void draft(w, chat); }),
    effect(() => { void chats.value; untracked(ready); }),
    effect(() => { if (d.seen.value) { slept++; clock.value = now(); if (asleep) { asleep = false; queueMicrotask(need); } } else { const n = ++slept; void pause(FORGET).then(() => { if (n !== slept || over) return; asleep = true; for (const k of [...wanted.keys()]) if (!waiters.some((x) => x.keys.has(k))) wanted.delete(k); opened.clear(); more.value++; }); } }),
  ];
  void (async () => { while (!over) { await pause(MINUTE); if (!over && d.seen.peek()) { clock.value = now(); void requote(); } } })();
  const start = (async () => {
    const [c, p, a, l, o, k, m] = await Promise.all([db.all('chats'), db.all('people'), db.all('asks'), db.all('later'), db.all('out'), db.all('kept'), db.all('meta')]); if (over) return;
    const w = [...c.map((put): Write => ({ in: 'chats', put })), ...p.map((put): Write => ({ in: 'people', put })), ...a.map((put): Write => ({ in: 'asks', put })), ...l.map((put): Write => ({ in: 'later', put })), ...o.map((put): Write => ({ in: 'out', put })), ...k.map((put): Write => ({ in: 'kept', put })), ...m.map((put): Write => ({ in: 'meta', put }))]; const ends = await Promise.all(c.map(async (x) => [x.id, await db.page(x.id, { most: TAIL })] as const)); if (over) return;
    const late = waiting ?? []; waiting = null; batch(() => { const whole = new Map(m.flatMap((x) => x.k.startsWith('back:') ? [[x.k.slice(5), x.v]] : [])); tails.value = new Map(ends.map(([id, s]) => [id, { said: s, all: s.length < TAIL && isWhole(whole.get(id) as string | true | undefined, now()) }])); follow(w); for (const x of late) follow(x); loaded.value = true; }); for (const x of windows.values()) void begin(x);
  })();
  start.catch(() => {});

  const words = async (all: Said[]): Promise<Map<string, Opened>> => {
    const of = all.filter(isWords), got = new Map<string, Opened>(); // (what's been opened is let go of when the page is put away, so what's gone by then is opened again)
    for (let left = of; left.length;) { await until(left.map(forSaid)); left = left.filter((s) => { const o = saidIn(s) ?? (over ? { not: 'locked' as const } : undefined); if (o) got.set(s.id, o); return !o; }); } return got;
  };
  const whole = async (id: string): Promise<{ s: Said; c: ChatRow } | null> => { await start; const s = await db.said(id), c = s && rows.peek().get(s.chat); return s && c ? { s, c } : null; };
  return {
    chats, friends, asks, unread, mine, outgoing, words, redraft(chat) { for (const w of windows.values()) if (w.chat.peek() === chat) void draft(w, chat); }, ready() { wants = true; ready(); },
    talk(id, at) {
      const w = windowOf(id, at), key = `${id} ${at ?? ''}`;
      return { talk: w.talk, use() { if (w.over && !over) { w.over = w.left = w.begun = false; w.ready.value = false; windows.set(key, w); void begin(w); } w.used++; early.delete(w); if (w.left) { w.left = false; const c = rows.peek().get(w.chat.peek() ?? ''); if (c) { newAt(w, mineIn(c).unread, [c.mine.read, readTo.get(c.id) ?? ''].sort().at(-1)!); void draft(w, c.id); void afresh(w); /* (it may have been had ready while there was no connection) */ if (w.back.peek().error) void older(w); } } let done = false; return () => { if (done) return; done = true; if (!--w.used) { w.left = true; void letGo(key, w); } }; } };
    },
    async line(id) {
      // (what's waiting may go while it's being opened, and then it's what was written in its place that's to be open)
      for (;;) {
        const n = wrote, f = await whole(id); if (!f) { const its = () => out.peek().filter((x) => x.id === id), o = its().find((x) => x.do === 'say'); if (!o) return null; await until(its().filter((x) => 'box' in x && x.box).map(forOut)); return lineOfOut(o, its()); }
        const on = await db.marksOn([id]), of = out.peek().filter((o) => o.id === id && 'box' in o && o.box); await until([...(isWords(f.s) ? [forSaid(f.s)] : []), ...on.map(forMark), ...of.map(forOut)]); if (n === wrote || over) return lineOf(f.s, on, f.c, out.peek().filter((o) => o.chat === f.c.id));
      }
    },
    async readBy(id) {
      const f = await whole(id), r: ReadBy = { read: [], got: [], not: [], silent: [] }; if (!f) return r; const { s, c } = f, hides = me.peek()?.receipts === false, /* whoever was there first of those who've read it */ all = others(c).filter((p) => p.joined <= s.at).sort((a, b) => (a.read ?? '').localeCompare(b.read ?? ''));
      // (when is known of the last they'd read, and in a chat of two of one that fades: of any before it, only that it's been read)
      for (const p of all) { const who = them(p.account); if (hides || p.read === undefined && p.got === undefined) r.silent.push(who); else if (p.read && p.read >= s.at) { const on = p.read === s.at ? p.readOn : all.length === 1 ? s.readOn : undefined; r.read.push({ who, ...(on ? { at: ms(on) } : {}) }); } else if (p.got && p.got >= s.at) r.got.push(who); else r.not.push(who); } return r;
    },
    async allOf(chat, what) {
      await start; const id = idOf(chat), c = rows.peek().get(id ?? ''), all: { line: string; at: number; file?: Had; link?: string }[] = []; if (!c) return all;
      for (let before: string | undefined; !over;) {
        const page = await db.page(c.id, { ...(before ? { before } : {}), most: 200 }); if (!page.length) break; before = page[0]!.at; await until(page.filter(isWords).map(forSaid)); const mine = out.peek().filter((o) => o.chat === c.id), hidden = new Set(mine.flatMap((o) => o.do === 'hide' ? [o.id] : []));
        for (const s of page.reverse()) { if (hidden.has(s.id)) continue; const l = lineOf(s, [], c, mine); if (what === 'links') for (const { href } of l.body?.t ? d.links(l.body.t) : []) all.push({ line: l.id, at: l.at, link: href }); else for (const f of l.files) if (!f.once && !f.gone && (what === 'photos' ? f.kind === 'photo' || f.kind === 'video' : f.kind === 'file')) all.push({ line: l.id, at: l.at, file: f }); }
        if (page.length < 200) break;
      } return all;
    },
    again() { for (const [k, o] of opened) if (o.v === null || (o.v as { not?: string }).not) opened.delete(k); /* (nor is what's being opened with what was trusted before) */ for (const [k, w] of wanted) wanted.set(k, { ...w }); more.value++; need(); },
    stop() { over = true; for (const f of off) f(); for (const w of windows.values()) w.over = true; windows.clear(); wanted.clear(); opened.clear(); for (const x of waiters.splice(0)) x.ok(); },
  };
}
