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
import { signal, type ReadonlySignal } from '@preact/signals';
import { CallFailed } from '@inflite/client';
import type { AnswerOf, ChatMe, SendBody } from '@inflite/contract';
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

/* ---- who there is, and the chats with them ---- */
/** Someone in a chat. `avatar`: the address of their photo, when this person may see it. */
export interface Them { account: string; name: string; handle?: string; avatar: string | null; online: boolean; lastSeen: number | null; /** false: still only in the older InFlite, so it'll be there when they come */ came: boolean; keyChanged: boolean; checked: boolean }
/** Someone this person chats with. `id` is the chat's. */
export interface Pal extends Friend { account: string; came: boolean }
/** One chat, as a list has it. `line` is its last words, on this device alone; `avatar` an address. */
export interface Chat extends TalkRow {
  /** everyone in it but you */ people: Them[]; /** whoever runs the group, by account: you, or one of them */ runs?: string; typing: string[]; draft: boolean; /** marked unread by hand */ again: boolean;
  quiet?: number | 'always'; only?: 'named' | 'none'; /** days after they're read that messages go */ fade?: 1 | 7 | 30; /** it can be read, and not written in: ended, blocked, or you've left it */ over?: 'ended' | 'left';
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
export interface ReadBy { read: { who: Them; at: number }[]; got: Them[]; not: Them[]; silent: Them[] }

/* ---- what's being written ---- */
/** A file on its way into a message, as it was chosen. A photo's made smaller, and where it was taken is left out, before it's shown here. */
export interface Put { /** this device's own, for the strip */ id: string; file: Blob; kind: Sent['kind']; name?: string; once?: boolean; alt?: string; secs?: number; peaks?: number[] }
export interface Draft { t: string; /** the message it answers */ re?: string; files?: Put[]; card?: Card; at?: Body['at'] }
/** Something to be said later. `stuck`: its time came and it couldn't go, so it's asked about. */
export interface Later { id: string; chat: string; due: number; body?: Body; files: Had[]; stuck?: 'keys' | 'people' | 'ended' | 'back' | 'missed'; going?: Going }
export interface Talk {
  /** undefined until it's known; null when it isn't there, or isn't any more */ chat: Chat | null | undefined; /** oldest first */ lines: Line[]; /** the first one that was new when it was opened, and it stays that while it is */ newFrom?: string;
  /** more either way: undefined when that's all there is. `waiting` while it's coming, `error` when it can't be reached just now */ older?: More; newer?: More; /** first names */ typing: string[]; draft: Draft; later: Later[]; who: WhoIsHere;
}
export interface More { waiting: boolean; error: CallFailed | null; get(): void }

/* ---- looking for something ---- */
/** `marks`: where in `sub` it matched, from and to. */
export interface Found extends SearchHit { msg: string; marks: [from: number, to: number][] }
export type Report = Omit<SendBody<'chat.report'>, 'about' | 'said'>;

/* ---- how things are ---- */
const none = <T>(v: T): ReadonlySignal<T> => signal(v);
/** As ../parts/talk.ts has it: `other` and `none` are only ever said of the older Chat. */
export const standing: ReadonlySignal<Standing> = none('opening');
/** Whether there's anything to ask: connected, or working from what's on this device. */
export const live: ReadonlySignal<boolean> = none(false);
export const chats: ReadonlySignal<Chat[] | null> = none(null);
export const friends: ReadonlySignal<Pal[]> = none([]);
export const asks: ReadonlySignal<Asked[]> = none([]);
/** How many messages nobody's looked at, in chats that aren't quiet. */
export const unread: ReadonlySignal<number> = none(0);
export const mine: ReadonlySignal<Me | null> = none(null);
/** Keys that aren't what they were: this person's own, or by account a friend's. */
export const keywarn: ReadonlySignal<KeyWarn> = none({ mine: false, friends: [] });
export const outgoing: ReadonlySignal<Outgoing[]> = none([]);
/** Older messages are still coming, so not everything's found yet: from this day on it is. */
export const lookingBack: ReadonlySignal<string | null> = none(null);

/* ---- one chat ---- */
const notYet = (): never => { throw new CallFailed('cannot', 'Chats haven’t moved here yet.'); }, no = async (): Promise<never> => notYet();
/** `at`: a message to be at, whatever's newest. `id` may be one from the older InFlite: the chat it gives has its own. */
export const useTalk = (_id: string, _at?: string): Talk => notYet();
export const say: (chat: string, what: Draft) => Promise<void> = no;
export const edit: (id: string, what: Draft) => Promise<void> = no;
export const takeBack: (id: string) => Promise<void> = no;
/** From this person's devices only. */
export const hide: (ids: string[]) => Promise<void> = no;
/** Null takes theirs off. */
export const mark: (id: string, m: Mark | null) => Promise<void> = no;
/** Sealed and sent again, files and all, in each of these: the old key never goes to a new chat. */
export const forward: (ids: string[], chats: string[], words?: string) => Promise<void> = no;
export const later: (chat: string, what: Draft, due: number) => Promise<void> = no;
export const changeLater: (id: string, to: { what?: Draft; /** 'now' sends it */ due?: number | 'now' }) => Promise<void> = no;
export const dropLater: (id: string) => Promise<void> = no;
/** One that's stopped: another go, or none. */
export const retry: (id: string) => Promise<void> = no;
export const drop: (id: string) => Promise<void> = no;
/** Read as far as this line. */
export const read: (chat: string, at: number) => Promise<void> = no;
/** On opening it, every 45 seconds while it's looked at, and on leaving. */
export const here: (chat: string, open: boolean, typing?: boolean) => void = notYet;
/** What's being written, as it's written. The words are on their other devices too; files stay on this one. */
export const draft: (chat: string, what: Draft) => Promise<void> = no;
export const setChat: (chat: string, to: Omit<Having, 'quiet'> & { /** until then */ quiet?: number | 'always' | null }) => Promise<void> = no;
export const fade: (chat: string, days: 1 | 7 | 30 | null) => Promise<void> = no;
export const readBy: (id: string) => ReadBy = notYet;
/** A file from a message, as an address for this page alone. Undefined while it's coming; null when it can't be had here now. */
export const usePhoto = (_line: string, _file: string): string | null | undefined => notYet();
/** The file itself, to save or to send on. */
export const fileOf: (line: string, file: string) => Promise<File> = no;
/** One to be seen once. This is the once, so only when they've pressed for it. It's never kept: let go of what it gives when it's closed. */
export const openOnce: (line: string, file: string) => Promise<Blob> = no;
/** Everything of one kind in a chat, newest first, from what's on this device. */
export const allOf: (chat: string, what: 'photos' | 'files' | 'links') => Promise<{ line: string; at: number; file?: Had; link?: string }[]> = no;
export const search: (q: string, chat?: string) => Promise<Found[]> = no;

/* ---- whether it's them ---- */
/** Twelve groups of five digits. For someone who's only in the older InFlite, it's the number that shows them. */
export const safety: (account: string) => Promise<{ digits: string[]; checked?: number; changed: boolean }> = no;
/** Goes on with a key that's changed. */
export const trust: (account: string) => Promise<void> = no;
export const check: (account: string, on: boolean) => Promise<void> = no;
/** Whether `key`, as InFlite gives it, is the one this device trusts for them. */
export const isTheirs: (account: string, key: string) => Promise<boolean> = no;
/** Asks InFlite again who's here, and reads back as far as it has to. */
export const lookAgain: (chat: string) => Promise<void> = no;

/* ---- starting, and stopping ---- */
export const ask: (who: { account: string } | { handle: string }) => Promise<{ state: 'asked' | 'friends'; chat?: string }> = no;
/** The chat, when it's yes. */
export const answer: (id: string, yes: boolean) => Promise<string | undefined> = no;
export const unask: (id: string) => Promise<void> = no;
/** For one person, once, for a week. */
export const link: () => Promise<{ url: string; until: number }> = no;
/** Who a link's from. `own`: this person made it. `chat`: they chat already. Nothing's agreed to by looking. */
export const linkFrom: (code: string) => Promise<{ account: string; name: string; own: boolean; chat?: string }> = no;
/** Says yes to it, and gives the chat. */
export const takeLink: (code: string) => Promise<string> = no;
/** Each of these seals the group's new list to everyone in it. `group` gives the chat. */
export const group: (name: string, who: string[]) => Promise<string> = no;
export const add: (chat: string, who: string[]) => Promise<void> = no;
/** Someone else, by whoever runs it. */
export const takeOut: (chat: string, account: string) => Promise<void> = no;
export const leave: (chat: string) => Promise<void> = no;
export const rename: (chat: string, name: string) => Promise<void> = no;
export const picture: (chat: string, photo: Blob) => Promise<void> = no;
export const end: (chat: string) => Promise<void> = no;
export const block: (account: string, on: boolean) => Promise<void> = no;
export const blocked: () => Promise<AnswerOf<'chat.blocks'>['blocked']> = no;
/** Only the lines that were ticked, each with the key to it alone. */
export const report: (account: string, what: Report, lines: string[]) => Promise<void> = no;

/* ---- all of it ---- */
export const setMe: (to: SendBody<'chat.set'>) => Promise<void> = no;
/** What's here, and in all: messages, and bytes of files. */
export const onDevice: () => Promise<{ messages: number; files: number }> = no;
/** They come back when they're next looked at. */
export const clearFiles: () => Promise<void> = no;
/** Has another go, after `away`. */
export const again: () => Promise<void> = no;
/** Everything as it is now, after something that changed it elsewhere. */
export const caughtUp: () => Promise<void> = no;
