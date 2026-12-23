// Whose keys this person trusts, and who's in each group. A device never takes InFlite's word for either: a key is trusted because it's the first there
// was or because somebody checked it, and a group's list only changes by one that somebody in it sealed. What's kept is sealed to oneself (`keys`, and
// `list:<chat>`) and is the same on every device. All of it's worked out from what it's given, so it can be tried without a browser.
import type { ChatPerson } from '@inflite/contract';

/** A public Chat key: 65 bytes, as letters. */
export type Key = string;
export interface Trusted {
  key: Key; /** ones there were before: they open what was said then, and nothing's sealed with them */ old: Key[]; /** the key somebody checked, by comparing the digits */ checked?: Key; /** when that was, in ms */ when?: number;
  /** the one they've said they haven't checked after all, so that another device's word for it doesn't bring that back */ off?: Key; /** two devices had different ones, and nobody's said which is right: it's asked, as it is when one changes */ doubt?: true;
  /** how many times a key's been agreed to in place of another: of two devices' words, the one that came after more of them knew of the other's */ n?: number;
}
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
  /** This person has agreed to a key. The one before is kept to open what was said with it. It takes its place in a list nobody's sealed yet (0, a group's from the older InFlite); in any other
   *  that's the group's own next change, which is taken once the key's agreed to (takeBare in packages/crypto): writing it in sooner would make this device's list one that nobody else has. */ agreed(held: Held, account: string, key: Key): Held;
  /** Whether somebody's compared the digits. It's about the key, so another key isn't checked. */ checked(keys: Keys, account: string, on: boolean, when?: number): Keys;
  isChecked(keys: Keys, account: string): boolean;
  /** The keys that may open what they said, the likeliest first. `shown`: the one InFlite says they have, tried only if it's trusted. */ opens(keys: Keys, account: string, shown: Key | null): Key[];
  /** Two devices' together. Nothing's trusted, or called checked, that one of them had taken back. */ merged(mine: Keys, theirs: Keys): Keys;
  /** A friend has come across, so old_<id> is acc_… now. With the same key they're the same person, and only then is what was known of them theirs. */
  came(held: Held, them: Pick<ChatPerson, 'account' | 'key' | 'gen1'>): Held;
  /** The one InFlite shows for this person, against the one this device has. */ mineIsRight(mine: Key, shown: Key | null): boolean;
  /** Someone's left, or deleted their account, with nothing sealed to say so: a list only ever gets shorter that way. Null: that number has been passed. */ without(list: GroupList, account: string, n: number): GroupList | null;
  /** InFlite's own idea of who's in it, against the list. `at`: the number InFlite says it's at, so one that's higher is only not here yet. */ against(list: GroupList | null, shown: InIt[], at: number): Match;
}

const own = (keys: Keys, who: string): Trusted | undefined => Object.hasOwn(keys.who, who) ? keys.who[who] : undefined;
/** The most earlier ones kept for each. */
const MOST_OLD = 20;
const without = (all: readonly Key[], ...not: (Key | undefined)[]) => [...new Set(all)].filter((k) => !not.includes(k)).slice(0, MOST_OLD);
const made = (key: Key, old: readonly Key[], n: number, o: { checked?: Key; when?: number; off?: Key; doubt?: boolean } = {}): Trusted => ({ key, old: without(old, key), ...(o.checked === key ? { checked: key, ...(o.when ? { when: o.when } : {}) } : {}), ...(o.off === key && o.checked !== key ? { off: key } : {}), ...(o.doubt ? { doubt: true as const } : {}), ...(n ? { n } : {}) });
/** (one from before this was counted: each it had before was agreed to once) */
const times = (t: Trusted) => t.n ?? t.old.length;
const put = (keys: Keys, who: string, t: Trusted): Keys => ({ ...keys, who: { ...keys.who, [who]: t } });
const same = (a: Trusted, b: Trusted) => a === b || JSON.stringify([a.key, a.old, a.checked, a.off]) === JSON.stringify([b.key, b.old, b.checked, b.off]);

/** Two devices' word for one person. */
function both(mine: Trusted, theirs: Trusted): Trusted {
  const old = [...mine.old, ...theirs.old, mine.key, theirs.key], when = Math.max(mine.when ?? 0, theirs.when ?? 0), [m, t] = [times(mine), times(theirs)], checked = (a: Trusted, b: Trusted) => !a.doubt && a.checked === a.key && b.off !== a.key;
  if (m !== t) { const [is, was] = m > t ? [mine, theirs] : [theirs, mine]; return made(is.key, old, times(is), { checked: checked(is, was) || is.key === was.key && checked(was, is) ? is.key : undefined, when: is.when ?? was.when, off: is.off ?? was.off, doubt: is.doubt }); }
  if (mine.key === theirs.key) { const c = checked(mine, theirs) || checked(theirs, mine); return made(mine.key, old, m, { checked: c ? mine.key : undefined, when, off: mine.off ?? theirs.off, doubt: !c && (!!mine.doubt || !!theirs.doubt) }); }
  // (neither knew of the other's. The one somebody's compared is right, and if nobody has, nobody's word is taken for it)
  const [c, d] = [checked(mine, theirs), checked(theirs, mine)], is = c ? mine : theirs; return c !== d ? made(is.key, old, m, { checked: is.key, when: is.when }) : made([mine.key, theirs.key].sort()[0]!, old, m, { doubt: true });
}
/** Whether somebody in a list is this account: by the name it goes by now, or as the friend from the older InFlite who has the same key. */
export const isThem = (p: InIt, who: string, keys: readonly Key[]) => p.account === who || (p.account.startsWith('old_') !== who.startsWith('old_') && keys.includes(p.key));

export const trust: Trust = {
  met(keys, { account, key }) { const t = own(keys, account); return !t ? { keys: put(keys, account, { key, old: [] }), is: 'new' } : { keys, is: t.key === key && !t.doubt ? 'same' : 'changed' }; },
  agreed({ keys, lists }, account, key) {
    const t = own(keys, account), before = t ? [t.key, ...t.old] : [], next = t?.key === key && !t.doubt ? keys : put(keys, account, made(key, before, t ? times(t) + 1 : 0, { checked: t?.checked, when: t?.when, off: t?.off }));
    return { keys: next, lists: Object.fromEntries(Object.entries(lists).map(([chat, l]) => [chat, l.n === 0 && l.all.some((p) => isThem(p, account, before) && (p.key !== key || p.account !== account)) ? { n: 0, all: l.all.map((p) => isThem(p, account, before) ? { account, key } : p) } : l])) };
  },
  checked(keys, account, on, when) { const t = own(keys, account); if (!t || t.doubt) return keys; const next = made(t.key, t.old, times(t), on ? { checked: t.key, when } : { off: t.checked === t.key ? t.key : t.off }); return same(t, next) ? keys : put(keys, account, next); },
  isChecked(keys, account) { const t = own(keys, account); return !!t && !t.doubt && t.checked === t.key; },
  opens(keys, account, shown) { const t = own(keys, account), all = t ? [t.key, ...t.old] : []; return shown && all.includes(shown) ? [shown, ...all.filter((k) => k !== shown)] : all; },
  merged(mine, theirs) { const who: Keys['who'] = { ...theirs.who }; for (const [a, t] of Object.entries(mine.who)) { const o = own(theirs, a); who[a] = o ? both(t, o) : t; } return { ...theirs, ...mine, v: 1, who }; },
  came({ keys, lists }, { account, key, gen1 }) {
    const as = gen1 && `old_${gen1}`, was = as ? own(keys, as) : undefined; if (!as || as === account) return { keys, lists }; const now = own(keys, account);
    // (their key, for these two: whichever of them this device has met by it)
    const known = was?.key === key ? was : now && now.key === key && !now.doubt ? now : null; if (!key || !known) return { keys, lists };
    const all = was?.key === key ? (() => { const { [as]: _, ...who } = keys.who; return { ...keys, who: { ...who, [account]: now ? both(now, was) : was } }; })() : keys, theirs = [key, ...known.old];
    return { keys: all, lists: Object.fromEntries(Object.entries(lists).map(([chat, l]) => [chat, l.all.some((p) => p.account === as && theirs.includes(p.key)) && !l.all.some((p) => p.account === account) ? { n: l.n, all: l.all.map((p) => p.account === as && theirs.includes(p.key) ? { account, key: p.key } : p) } : l])) };
  },
  mineIsRight: (mine, shown) => shown === null || shown === mine,
  without: (list, account, n) => n <= list.n ? null : { n, all: list.all.filter((p) => p.account !== account) },
  against(list, shown, at) {
    if (!list || at !== list.n) return { state: 'looking', unknown: [] }; const inIt = (s: InIt) => list.all.some((p) => isThem(p, s.account, [s.key])), unknown = shown.filter((s) => !inIt(s)).map((s) => s.account);
    return { state: unknown.length || list.all.some((p) => !shown.some((s) => isThem(p, s.account, [s.key]))) ? 'wrong' : 'right', unknown };
  },
};
/** Someone InFlite shows, as they're met here: `came`, then `met`. A friend from the older InFlite who comes across with another key than theirs isn't taken for them, nor for somebody new, who'd be
 *  trusted at once: it's a key that's changed, and it's asked about. */
export function shown(held: Held, them: Pick<ChatPerson, 'account' | 'key' | 'gen1'>): { held: Held; is: Known | null } {
  let h = trust.came(held, them); const { account, key } = them; if (!key) return { held: h, is: null };
  const as = them.gen1 && `old_${them.gen1}`, was = as && as !== account ? own(h.keys, as) : undefined; if (was && !own(h.keys, account)) h = { ...h, keys: put(h.keys, account, was) };
  const { keys, is } = trust.met(h.keys, { account, key }); return { held: keys === h.keys ? h : { ...h, keys }, is };
}
/** Every key trusted for each, as packages/crypto takes them, with this person's own. */
export const trusts = (keys: Keys, me: string, mine: readonly Key[]): Record<string, readonly Key[]> => ({ ...Object.fromEntries(Object.keys(keys.who).map((a) => [a, trust.opens(keys, a, null)])), [me]: mine });
