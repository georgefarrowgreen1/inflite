// Whose keys this person trusts, and who's in each group. A device never takes InFlite's word for either: a key is trusted because it's the first there
// was or because somebody checked it, and a group's list only changes by one that somebody in it sealed. What's kept is sealed to oneself (`keys`, and
// `list:<chat>`) and is the same on every device. All of it's worked out from what it's given, so it can be tried without a browser.
import type { ChatPerson } from '@inflite/contract';

/** A public Chat key: 65 bytes, as letters. */
export type Key = string;
export interface Trusted { key: Key; /** ones there were before: they open what was said then, and nothing's sealed with them */ old: Key[]; /** the key somebody checked, by comparing the digits */ checked?: Key }
/** What `keys` holds. By account, or old_<id> for a friend who hasn't come across from the older InFlite. */
export interface Keys { v: 1; who: Record<string, Trusted> }
export const NO_KEYS: Keys = { v: 1, who: {} };
export interface InIt { account: string; key: Key }
/** What `list:<chat>` holds: who's in a group, the key each has in it, and the number of the change that made it so. */
export interface GroupList { n: number; all: InIt[] }
/** What trust works on: the keys, and every group's list, by chat. */
export interface Held { keys: Keys; lists: Record<string, GroupList> }
/** What a message in a group says of the list it was sealed for: its number, and what it comes to (listHash in packages/crypto). */
export interface ListSaid { n: number; h: string }

/** How someone's key is, against the one that's trusted. `new`: there was none, so it's trusted from now on. `changed`: nothing's sent until it's agreed to. */
export type Known = 'new' | 'same' | 'changed';
/** Whether a group's list is InFlite's. `looking`: this device may only be behind. `wrong`: nothing's sealed, and `unknown` are those nobody in it added. */
export type Match = { state: 'right' | 'looking' | 'wrong'; unknown: string[] };

/** What this file does. Each gives what to keep from now on, and changes nothing it was given. */
export interface Trust {
  /** Someone InFlite shows, with the key it says they have. */ met(keys: Keys, them: { account: string; key: Key }): { keys: Keys; is: Known };
  /** This person has agreed to a key. The one before is kept to open what was said with it, and it takes its place in their groups' lists too. */ agreed(held: Held, account: string, key: Key): Held;
  /** Whether somebody's compared the digits. It's about the key, so another key isn't checked. */ checked(keys: Keys, account: string, on: boolean): Keys;
  isChecked(keys: Keys, account: string): boolean;
  /** The keys that may open what they said, the likeliest first. `shown`: the one InFlite says they have, tried only if it's trusted. */ opens(keys: Keys, account: string, shown: Key | null): Key[];
  /** Two devices' together. Nothing's trusted, or called checked, that one of them had taken back. */ merged(mine: Keys, theirs: Keys): Keys;
  /** A friend has come across, so old_<id> is acc_… now. With the same key they're the same person, and only then is what was known of them theirs. */
  came(held: Held, them: Pick<ChatPerson, 'account' | 'key' | 'gen1'>): Held;
  /** The one InFlite shows for this person, against the one this device has. */ mineIsRight(mine: Key, shown: Key | null): boolean;
  /** Someone's left, or deleted their account, with nothing sealed to say so: a list only ever gets shorter that way. Null: that number has been passed. */ without(list: GroupList, account: string, n: number): GroupList | null;
  /** InFlite's own idea of who's in it, against the list. `at`: the number InFlite says it's at, so one that's higher is only not here yet. */ against(list: GroupList | null, shown: InIt[], at: number): Match;
}
