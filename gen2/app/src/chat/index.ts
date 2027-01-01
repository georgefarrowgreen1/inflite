// Chat, now that it lives here: the only way in to it. Screens read the signals and call what's below; nothing else in this folder is theirs.
//
//   chats.value       every chat, newest first, with its last line; null until they're known
//   useTalk(id)       one chat, live: its lines, who's typing, what was being written. Looking at it doesn't mark it read: read() does
//   say, edit, mark…  each shows at once, works with no connection, and is done when this device has it. It goes by itself after that, in
//                     turn, and a line says how it's getting on (`going`)
//   link, ask, add…   those that need InFlite's answer need a connection. They throw CallFailed, ready to show
//
// Everything's sealed and opened on this device. Nothing a line holds is ever to be stored, put in an address or sent as it is. Whatever came from someone
// else is only ever drawn as text. Times here are in ms, as they are in ../parts/; someone's id is their account's, or old_<id> while they're still only in
// the older InFlite. The words for things are in ../parts/talk.ts, and which Chat is whose is in ./home.ts.
import { useEffect, useMemo } from 'preact/hooks';
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import type { AnswerOf, ChatMe, SendBody } from '@inflite/contract';
import { LockError, mineOf, type Mine as Pair } from '@inflite/crypto';
import { call, CallFailed, check as signedInStill, kept, load, lock, me, online, onFlush, onLive, onMissed, refresh, seen, state, writing } from '../data.ts';
import { faceOf } from '../parts/faces.ts';
import { inApp } from '../parts/in-app.ts';
import { home, homeIs } from './home.ts';
import { chatHere, type Here } from './here.ts';
import { clears, tellWorker, type Clears } from './notice.ts';
import { chatsHere } from './store.ts';
import type { Friend, KeyWarn, Mine, Outgoing, Request, SearchHit, Standing, TalkRow } from '../parts/talk.ts';
import type { Mine as Having } from './store.ts';
import type { ListSaid } from './trust.ts';

/* ---- what's inside a message ---- */
/** The JSON that's sealed. InFlite never sees it. A field that isn't known is left alone, and `v` over 1 is from a newer version: say so. */
export interface Body {
  v: 1; /** up to 8,000 letters */ t?: string; /** what it answers */ re?: { id: string; by: string; /** up to 120 */ t: string }; /** up to 10 */ files?: Sent[]; card?: Card; /** forwarded */ fwd?: true;
  /** names in the words */ at?: { who: string; from: number; to: number }[]; /** in a group: the list it was sealed for (trust.ts) */ list?: ListSaid;
}
export interface Sent {
  id: string; /** the key it's sealed under */ k: string; kind: 'photo' | 'video' | 'voice' | 'file'; name?: string; mime: string; size: number; w?: number; h?: number; /** a JPEG 24 across, to show until it's here */ tiny?: string;
  secs?: number; /** 48 of them, 0 to 31 */ peaks?: number[]; /** to be seen once */ once?: true; /** what it's of, for someone who can't see it */ alt?: string;
}
export type Card =
  | { is: 'event'; title: string; starts?: string; ends?: string; allDay?: string; zone?: string; place?: string; notes?: string; item?: string }
  | { is: 'times'; title: string; place?: string; /** 2 to 8 */ options: { id: string; starts: string; ends?: string }[]; settled?: string }
  | { is: 'note'; title: string; /** up to 6,000 letters */ text?: string; list?: { t: string; done: boolean }[] }
  | { is: 'place'; name: string; address?: string; lat?: number; lon?: number }
  /** something in a space everyone there is in: opened, not copied */
  | { is: 'item'; id: string; type: string; title: string; space: string };
/** One person's mark on a message: an emoji, an answer to an event, or the times that suit. */
export interface Mark { r?: string; say?: 'yes' | 'maybe' | 'no'; picks?: string[] }
/** What's changed of it, the rest staying as it is (a part that's undefined comes off), or how that's made of what it is. What's drawn may not be the last of it yet, so nothing's made of that. */
export type MarkTo = Mark | ((was: Mark) => Mark);

/* ---- who there is, and the chats with them ---- */
/** Someone in a chat. `avatar`: the address of their photo, when this person may see it. */
export interface Them { account: string; name: string; handle?: string; avatar: string | null; online: boolean; lastSeen: number | null; /** false: still only in the older InFlite, so it'll be there when they come */ came: boolean; keyChanged: boolean; checked: boolean }
/** Someone this person chats with. `id` is the chat's. */
export interface Pal extends Friend { account: string; came: boolean }
/** One chat, as a list has it. `line` is its last words, on this device alone; `avatar` an address. */
export interface Chat extends TalkRow {
  /** everyone in it but you */ people: Them[]; /** whoever runs the group, by account: you, or one of them */ runs?: string; typing: string[]; draft: boolean; /** what's being written, in one line, once it's known */ writing?: string; /** marked unread by hand */ again: boolean;
  quiet?: number | 'always'; only?: 'named' | 'none'; /** days after they're read that messages go, when that's before the 30 that everything's kept */ fade?: 1 | 7; /** it can be read, and not written in: ended, blocked, or you've left it */ over?: 'ended' | 'left';
  /** nothing's been said since you were put in it, or could chat: by whom */ fresh?: { by?: string }; who: WhoIsHere['state'];
}
/** Someone who's asked to chat, or been asked. Whoever's been asked is shown by their initial. */
export interface Asked extends Request { account: string; avatar: string | null }
/** `wrong`: InFlite's list of who's here isn't the group's own, so nothing's sent. `looking`: it may only be late, so nothing's said yet. */
export interface WhoIsHere { state: 'right' | 'looking' | 'wrong'; unknown: Them[] }
export interface Me extends Mine, Pick<ChatMe, 'receipts' | 'about' | 'typing' | 'notices'> { account: string }

/* ---- what's been said ---- */
/** A file in a message, as it is here. `seen`: one to see once that this person, or for your own whoever it was sent to, has seen. `gone`: InFlite hasn't got it any more. */
export interface Had extends Sent { seen?: true; gone?: true }
export interface Marked { /** by account */ by: string; name: string; mine: boolean; mark: Mark }
/** What there is in place of words. `opening`: they're being opened. `locked`: this device can't. `newer`: it takes a newer InFlite. `back`: taken back. `stranger`: from someone nobody in the group added. */
export type NotShown = 'opening' | 'locked' | 'newer' | 'back' | 'stranger';
/** Something that happened rather than something said, by `by` to `who`. */
export interface Happened { is: 'joined' | 'left' | 'out' | 'key' | 'named' | 'fades'; who: Them[]; name?: string; days?: number | null }
/** Something of yours that hasn't gone. `key`: until you've checked it's them. `who`: until who's here is right. `no`: InFlite wouldn't have it, as `said` says, and it waits for retry() or drop(). */
export interface Going { state: 'sending' | 'waiting' | 'stopped'; /** 0 to 1, while its files go up */ done?: number; why?: 'key' | 'who' | 'no'; said?: string }
export interface Line {
  id: string; at: number; mine: boolean; /** by account */ by: string; name: string; avatar: string | null; body?: Body; files: Had[]; not?: NotShown; happened?: Happened; marks: Marked[]; going?: Going;
  edited?: number; /** when it goes, for one that fades */ goes?: number; /** it names you, or answers you */ forYou?: true; /** for yours: how far it's got, and in a group by how many */ got?: 'sent' | 'delivered' | 'read'; readBy?: number;
  /** what may be done with it now: yours for a day, and nothing in a chat that's over */ can: { edit: boolean; back: boolean; forward: boolean; mark: boolean };
  /** what it was called in the older InFlite, for a link from there */ was?: string;
}
/** Who's read something of yours. `silent` are those who don't say, or all of them when you don't. */
export interface ReadBy { /** `at`: when, for the last thing they'd read */ read: { who: Them; at?: number }[]; got: Them[]; not: Them[]; silent: Them[] }

/* ---- what's being written ---- */
/** A file on its way into a message, as it was chosen. A photo's made smaller, and where it was taken is left out, before it's shown here. */
export interface Put { /** this device's own, for the strip */ id: string; file: Blob; kind: Sent['kind']; name?: string; once?: boolean; alt?: string; secs?: number; peaks?: number[] }
export interface Draft { t: string; /** the message it answers */ re?: string; files?: Put[]; card?: Card; at?: Body['at'] }
/** Something to be said later. `stuck`: its time came and it couldn't go, so it's asked about. */
export interface Later { id: string; chat: string; due: number; body?: Body; files: Had[]; stuck?: 'keys' | 'people' | 'ended' | 'back' | 'missed'; going?: Going }
export interface Talk {
  /** undefined until it's known; null when it isn't there, or isn't any more */ chat: Chat | null | undefined; /** oldest first */ lines: Line[]; /** some have come that aren't among those yet, as their words are still being opened */ coming?: true; /** the first one that was new when it was opened, and it stays that while it is */ newFrom?: string;
  /** more either way: undefined when that's all there is. `waiting` while it's coming, `error` when it can't be reached just now */ older?: More; newer?: More; /** first names */ typing: string[]; draft: Draft; later: Later[]; who: WhoIsHere;
}
export interface More { waiting: boolean; error: CallFailed | null; get(): void }

/* ---- looking for something ---- */
/** `marks`: where in `sub` it matched, from and to. */
export interface Found extends SearchHit { msg: string; marks: [from: number, to: number][] }
export type Report = Omit<SendBody<'chat.report'>, 'about' | 'said'>;
/** One of somebody else's messages, as it was when it was chosen to go with a report. */
export interface Ticked { id: string; at: number; /** by account */ by: string; t: string }

/* ---- whose it is, and when it's at work ---- */
/** The one that's at work, for whoever's signed in, once their account key's open here. */
const at = signal<Here | null>(null), /** what there is to say while there's none */ stood = signal<Standing>('opening'), TRIES = 20e3;
type Session = typeof import('../session.ts');
/** Their Chat keys, the one in use first. (What was locked with one they had before the account key was replaced still opens, where that's been kept.) */
async function pairs(session: Session, anew: boolean): Promise<Pair[]> {
  const { chat, box, was, kems } = await session.account(anew), all = await Promise.all([chat, box, ...was].map((p) => mineOf(p, kems))); return all.filter((m, i) => all.findIndex((x) => x.key === m.key) === i);
}
let turn = 0, tries = 0, later_: ReturnType<typeof setTimeout> | undefined, waits: (() => void)[] = [], /** what takes a chat's notices away */ told: Clears | null = null;
function stop() { turn++; clearTimeout(later_); for (const f of waits.splice(0)) f(); const h = at.peek(); at.value = null; h?.stop(); }
/** Another go by itself, for what may only be a moment's trouble. */
function settle(s: Standing) { stood.value = s; if (s === 'away' || s === 'offline') later_ = setTimeout(() => { void start(); }, Math.min(300e3, TRIES * 2 ** tries++)); }
const sparing = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData, /** the older Chat, as this person, through InFlite's own door, by the name that's only ours: at inflite.ai the older pages' own is told to wait */ older = (path: string, init: RequestInit = {}) => fetch(`/gen1/api/pigeon/${path}`, { ...init, headers: { accept: 'application/json', ...init.headers } });
async function start(): Promise<void> {
  stop(); const mine = turn, account = me.peek()?.account; stood.value = 'opening'; const where = home.peek(); if (!account || !where) return; const still = () => mine === turn;
  try {
    // (while they're in the older one there's nothing to do here, unless they've been here on this device: then what was said here is put back there)
    if (where === 'gen1' && !await kept.get('chat.been')) return; if (where === 'here') void kept.set('chat.been', true); if (!still()) return;
    const session = await load.quietly(() => import('../session.ts')), key = await session.lookForKey(); if (!still()) return;
    // (it goes on by itself when the key's opened, and stops if that's taken away: another device has put a new one in its place)
    let was = key; waits.push(session.keyState.subscribe((k) => { if (!still() || k === was || !k) return; was = k; queueMicrotask(() => { if (still()) void start(); }); }));
    if (key !== 'open') return settle(key === 'none' ? 'unset' : 'locked');
    let is = session.keyIs.peek(), keys = pairs(session, false); await keys; const renew = async () => { const next = await pairs(session, true); keys = Promise.resolve(next); }; const db = await chatsHere.open(account); if (!still()) return;
    const n = clears(db, seen, tellWorker, inApp() ? (chats, at) => { void load.quietly(() => import('../native.ts')).then((x) => x.chatsRead(chats, at)).catch(() => {}); } : undefined); waits.push(() => { n.stop(); if (told === n) told = null; }); await n.ready; if (!still()) return; told = n;
    const h = chatHere({
      db, account, call, lock, me: () => keys, renew, homeIs, live: onLive, missed: onMissed, online, seen, face: faceOf, ended: () => { void signedInStill().catch(() => {}); },
      sparing, ...(where === 'gen1' ? { reads: true } : {}),
    });
    await h.start; if (!still()) return h.stop(); tries = 0; const both = { here: h, account, call, lock, me: () => keys, ask: older, online };
    if (where === 'gen1') { waits.push(() => h.stop()); const b = await load.quietly(() => import('./back.ts')); if (still()) waits.push(b.begin({ ...both, still: () => still() && home.peek() === 'gen1' })); return; }
    void load.quietly(() => import('./bring.ts')).then((b) => { if (still()) waits.push(b.begin({ ...both, renew, sparing, old: b.oldHere(), was: async () => (await kept.get<{ id: string }>('chat'))?.id, moved: async () => (await call('moves.list')).moves.some((m) => m.id === 'chat' && m.state === 'moved') })); }, () => {});
    waits.push(onFlush(() => h.flush())); at.value = h;
    // (another account key, or a second one put beside it, while this was open: `keyState` stays as it was)
    waits.push(session.keyIs.subscribe((k) => { if (!still() || k === is || session.keyState.peek() !== 'open') return; is = k; void pairs(session, false).then((next) => { if (!still()) return; keys = Promise.resolve(next); return h.rekeyed(); }).catch(() => {}); }));
  } catch { if (still()) settle(online.peek() ? 'away' : 'offline'); }
}
// (only who it is and where chats live: nothing else that changes about them is a reason to begin again)
const whose = computed(() => home.value && me.value ? `${home.value} ${me.value.account}` : null); effect(() => { void whose.value; queueMicrotask(() => { void start(); }); });
// (nobody's in here any more, or somebody else is: what's been said to whoever was isn't left where it can be read. Their sign-in may have been over before this was loaded)
let whoWas: string | null = null; effect(() => { const now = me.value?.account ?? null; if (whoWas && now !== whoWas || state.value === 'out') tellWorker({ t: 'out' }); whoWas = now; });
addEventListener('online', () => { if (!at.peek() && (stood.peek() === 'offline' || stood.peek() === 'away')) void start(); });
const WHY: Partial<Record<Standing, string>> = { locked: 'Your account key isn’t open on this device yet. Confirm it’s you to open it.', unset: 'You need an account key before you can chat. Set one up in Settings.', away: 'Chats can’t be reached just now. Try again in a minute.' };
/** The one at work, waited for while it's being opened. */
function now(): Promise<Here> {
  return new Promise((ok, no) => {
    let off = () => {}, done = false; const end = () => { done = true; queueMicrotask(() => off()); };
    off = effect(() => { const h = at.value, s = home.value === 'gen1' || state.value === 'out' ? 'away' : stood.value; if (done) return; if (h) { end(); ok(h); } else if (s !== 'opening') { end(); no(s === 'offline' ? new CallFailed('offline') : new CallFailed('cannot', WHY[s])); } });
  });
}
/** Does it, and says what went wrong in words that can be shown. */
const does = async <T>(go: (h: Here) => T | Promise<T>): Promise<T> => { try { return await go(await now()); } catch (e) { throw e instanceof LockError ? new CallFailed('cannot', e.message) : e; } };
/** The same for something that'd be lost if the page went before it was on this device. */
const keeps = <T>(go: (h: Here) => T | Promise<T>): Promise<T> => writing(does(go));
const from = <T>(of: (h: Here) => ReadonlySignal<T>, none: T): ReadonlySignal<T> => computed(() => at.value ? of(at.value).value : none);

/* ---- how things are ---- */
/** As ../parts/talk.ts has it: `other` and `none` are only ever said of the older Chat. */
export const standing: ReadonlySignal<Standing> = computed(() => at.value ? at.value.wire.state.value : stood.value);
export const chats: ReadonlySignal<Chat[] | null> = from((h) => h.shown.chats, null);
/** Whether there's anything to ask: connected, or working from what's on this device. */
export const live: ReadonlySignal<boolean> = computed(() => chats.value !== null);
export const friends: ReadonlySignal<Pal[]> = from((h) => h.shown.friends, []);
export const asks: ReadonlySignal<Asked[]> = from((h) => h.shown.asks, []);
/** How many messages nobody's looked at, in chats that aren't quiet. */
export const unread: ReadonlySignal<number> = from((h) => h.shown.unread, 0);
export const mine: ReadonlySignal<Me | null> = from((h) => h.shown.mine, null);
/** Keys that aren't what they were: this person's own, or by account a friend's. */
export const keywarn: ReadonlySignal<KeyWarn> = computed(() => ({ mine: at.value ? !at.value.right.value : false, friends: at.value?.warned.value ?? [] }));
export const outgoing: ReadonlySignal<Outgoing[]> = from((h) => h.shown.outgoing, []);
/** Older messages are still coming, so not everything's found yet: from this day on it is. */
export const lookingBack: ReadonlySignal<string | null> = from((h) => h.wire.lookingBack, null);

/* ---- one chat ---- */
const NOTHING: Talk = { chat: undefined, lines: [], typing: [], draft: { t: '' }, later: [], who: { state: 'right', unknown: [] } }, day = (ms: number) => new Date(ms).toISOString();
/** `at`: a message to be at, whatever's newest. `id` may be one from the older InFlite: the chat it gives has its own. */
export function useTalk(id: string, line?: string): Talk {
  const h = at.value, t = useMemo(() => h?.shown.talk(id, line), [h, id, line]); useEffect(() => t?.use(), [t]); return t ? t.talk.value : NOTHING;
}
export const say = (chat: string, what: Draft): Promise<void> => keeps((h) => h.say(chat, what));
export const edit = (id: string, what: Draft): Promise<void> => keeps((h) => h.send.edit(id, what));
export const takeBack = (id: string): Promise<void> => keeps((h) => h.send.takeBack(id));
/** From this person's devices only. */
export const hide = (ids: string[]): Promise<void> => keeps((h) => h.send.hide(ids));
/** Null takes theirs off. */
export const mark = (id: string, m: MarkTo | null): Promise<void> => keeps((h) => h.mark(id, m));
/** Sealed and sent again, files and all, in each of these: the old key never goes to a new chat. */
export const forward = (ids: string[], chats: string[], words?: string): Promise<void> => keeps((h) => h.forward(ids, chats, words));
export const later = (chat: string, what: Draft, due: number): Promise<void> => keeps((h) => h.later(chat, what, due));
export const changeLater = (id: string, to: { what?: Draft; /** 'now' sends it */ due?: number | 'now' }): Promise<void> => keeps((h) => h.send.changeLater(id, to));
export const dropLater = (id: string): Promise<void> => keeps((h) => h.send.dropLater(id));
/** One that's stopped: another go, or none. */
export const retry = (id: string): Promise<void> => keeps((h) => h.send.retry(id));
export const drop = (id: string): Promise<void> => keeps((h) => h.send.drop(id));
/** Read as far as this line. */
export const read = (chat: string, upto: number): Promise<void> => keeps((h) => h.send.read(chat, day(upto)));
/** On opening it, every 45 seconds while it's looked at, and on leaving. */
export const here = (chat: string, open: boolean, typing?: boolean): void => { at.peek()?.wire.here(chat, open, typing); told?.here(chat, open, typing !== undefined); };
/** What's being written, as it's written. The words are on their other devices too; files stay on this one. */
export const draft = (chat: string, what: Draft): Promise<void> => keeps((h) => h.kept.write(chat, what));
/** What's kept of it is read again. For what's written in the app's own box, so that the web's, under it, has the same. */
export const redraft = (chat: string): void => { at.peek()?.shown.redraft(chat); };
export const setChat = (chat: string, { quiet, ...to }: Omit<Having, 'quiet'> & { /** until then */ quiet?: number | 'always' | null }): Promise<void> => keeps((h) => h.send.mine(chat, { ...to, ...(quiet === undefined ? {} : { quiet: typeof quiet === 'number' ? day(quiet) : quiet }) }));
export const fade = (chat: string, days: 1 | 7 | 30 | null): Promise<void> => does((h) => h.fade(chat, days));
/** Read it while drawing: it's nobody at all for a moment, and then who it is, and it follows them. */
export const readBy = (id: string): ReadBy => at.value?.readBy(id) ?? { read: [], got: [], not: [], silent: [] };
/** A file from a message, as an address for this page alone. Undefined while it's coming; null when it can't be had here now. */
export function usePhoto(line: string, file: string): string | null | undefined {
  const h = at.value, p = useMemo(() => h?.photo(line, file), [h, line, file]); useEffect(() => p?.use(), [p]); return p?.url.value;
}
/** The file itself, to save or to send on. */
export const fileOf = (line: string, file: string): Promise<File> => does((h) => h.fileOf(line, file));
/** One to be seen once. This is the once, so only when they've pressed for it. It's never kept: let go of what it gives when it's closed. */
export const openOnce = (line: string, file: string): Promise<Blob> => does((h) => h.openOnce(line, file));
/** They can see it now. Until this is said it may be pressed again for a few minutes, in case it never got that far. */
export const drawnOnce = (file: string): Promise<void> => keeps((h) => h.drawnOnce(file));
/** Everything of one kind in a chat, newest first, from what's on this device. */
export const allOf = (chat: string, what: 'photos' | 'files' | 'links'): Promise<{ line: string; at: number; file?: Had; link?: string }[]> => does((h) => h.shown.allOf(chat, what));
export const search = (q: string, chat?: string): Promise<Found[]> => does((h) => h.search(q, chat));

/* ---- whether it's them ---- */
/** Twelve groups of five digits. For someone who's only in the older InFlite, it's the number that shows them. */
export const safety = (account: string): Promise<{ digits: string[]; checked?: number; changed: boolean }> => does((h) => h.safety(account));
/** Goes on with a key that's changed. */
export const trust = (account: string): Promise<void> => keeps((h) => h.trust(account));
export const check = (account: string, on: boolean): Promise<void> => keeps((h) => h.check(account, on));
/** Whether `key`, as InFlite gives it, is the one this device trusts for them. */
export const isTheirs = (account: string, key: string): Promise<boolean> => does((h) => h.isTheirs(account, key));
/** Asks InFlite again who's here, and reads back as far as it has to. */
export const lookAgain = (chat: string): Promise<void> => does((h) => h.groups.again(chat));

/* ---- starting, and stopping ---- */
export const ask = (who: { account: string } | { handle: string }): Promise<{ state: 'asked' | 'friends'; chat?: string }> => does((h) => h.ask(who));
/** The chat, when it's yes. */
export const answer = (id: string, yes: boolean): Promise<string | undefined> => does((h) => h.answer(id, yes));
export const unask = (id: string): Promise<void> => does((h) => h.unask(id));
/** For one person, once, for a week. */
export const link = (): Promise<{ url: string; until: number }> => does((h) => h.link());
/** Who a link's from. `own`: this person made it. `chat`: they chat already. Nothing's agreed to by looking. */
export const linkFrom = (code: string): Promise<{ account: string; name: string; own: boolean; chat?: string }> => does((h) => h.linkFrom(code));
/** Says yes to it, and gives the chat. */
export const takeLink = (code: string): Promise<string> => does((h) => h.takeLink(code));
/** Each of these seals the group's new list to everyone in it. `group` gives the chat. */
export const group = (name: string, who: string[]): Promise<string> => does((h) => h.group(name, who));
export const add = (chat: string, who: string[]): Promise<void> => does((h) => h.add(chat, who));
/** Someone else, by whoever runs it. */
export const takeOut = (chat: string, account: string): Promise<void> => does((h) => h.takeOut(chat, account));
export const leave = (chat: string): Promise<void> => does((h) => h.leave(chat));
export const rename = (chat: string, name: string): Promise<void> => does((h) => h.rename(chat, name));
/** As it's drawn in a round: a square from the middle of it, and nothing of what the camera wrote. */
async function square(photo: Blob, most = 640): Promise<Blob> {
  const p = await createImageBitmap(photo, { imageOrientation: 'from-image' }).catch(() => { throw new CallFailed('cannot', 'That picture can’t be opened. Try a JPEG or a PNG.'); }), side = Math.min(p.width, p.height), size = Math.max(1, Math.min(most, side)), c = new OffscreenCanvas(size, size), to = c.getContext('2d')!;
  to.fillStyle = 'white'; to.fillRect(0, 0, size, size); to.drawImage(p, (p.width - side) / 2, (p.height - side) / 2, side, side, 0, 0, size, size); p.close(); return c.convertToBlob({ type: 'image/jpeg', quality: .84 });
}
export const picture = (chat: string, photo: Blob): Promise<void> => does(async (h) => h.picture(chat, await square(photo)));
export const end = (chat: string): Promise<void> => does((h) => h.end(chat));
export const block = async (account: string, on: boolean): Promise<void> => { await does((h) => h.block(account, on)); /* (whatever shows whom they've blocked does at once) */ await refresh((n) => n === 'chat.blocks').catch(() => {}); };
export const blocked = (): Promise<AnswerOf<'chat.blocks'>['blocked']> => does((h) => h.blocked());
/** Only the lines that were ticked, each with the key to it alone. One that's been taken back since goes as it was. */
export const report = (account: string, what: Report, lines: Ticked[]): Promise<void> => does((h) => h.report(account, what, lines));

/* ---- all of it ---- */
export const setMe = (to: SendBody<'chat.set'>): Promise<void> => does((h) => h.setMe(to));
/** What's here, and in all: messages, and bytes of files. */
export const onDevice = (): Promise<{ messages: number; files: number }> => does((h) => h.onDevice());
/** They come back when they're next looked at. */
export const clearFiles = (): Promise<void> => does((h) => h.media.clear());
/** Has another go, after `away`, and from the beginning: with the account key as it is now, too. */
export const again = async (): Promise<void> => { tries = 0; await start(); };
/** Everything as it is now, after something that changed it elsewhere. */
export const caughtUp = async (): Promise<void> => { await at.peek()?.look(); };
