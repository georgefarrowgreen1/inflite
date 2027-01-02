// The way to Chat from the rest of the app, whichever home chats have (chat/home.ts): the first generation's, through its own client
// (chat-gen1.ts), or here (chat/index.ts), which is fetched once it's wanted. What's common to both is here, as signals that follow
// the change over by themselves. A chat's own screen asks its own side.
//
//   standing.value    how things are; the words for each are in parts/talk.ts:
//                       opening   finding out
//                       ready     connected
//                       offline   what's on this device; anything sent waits
//                       locked    the account key isn't open here: openKey() asks for the passkey, then this starts by itself
//                       unset     there's no account key yet: setUpKey()
//                       other     the conversations are locked with an older key: bring(password)
//                       none      this account has no chats: there's no first generation beside it, or it isn't connected
//                       away      there are, but they can't be reached
//   live.value        whether there's a client to ask: connected, or working from what's on this device
//   rows.value        every chat, with its last line when this device has opened it; null until they're known
//   unread.value      how many messages nobody has looked at
//   searchChats(q)    messages on this device
//   again()           has another go, after `away` or `none`
//   chatsShut()       they're locked on this iPhone (native/locks.ts). To everybody here it's as if they had none, and Chat itself goes on as it was
//   ask(method, …)    anything else the first generation's client can do, while chats are there. Throws CallFailed, ready to show
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { sifted } from '@inflite/client';
import * as gen1 from './chat-gen1.ts';
import { home } from './chat/home.ts';
import { CallFailed, kept, load, me } from './data.ts';
import type { Group, KeyWarn, Outgoing, SearchHit } from './parts/talk.ts';
export type { Blocked } from './chat-gen1.ts';

type Here = typeof import('./chat/index.ts');
const here = signal<Here | null>(null), lost = signal(false);
async function fetchIt(): Promise<void> { lost.value = false; try { here.value = await load.quietly(() => import('./chat/index.ts')); } catch { lost.value = true; } }
effect(() => { if (home.value === 'here' && !here.peek()) void fetchIt(); });
// (everyone's gone back, and things were said here on this device: they're put back there. chat/back.ts)
const wentBack = computed(() => home.value === 'gen1' ? me.value?.account ?? null : null); effect(() => { if (wentBack.value && !here.peek()) void kept.get('chat.been').then((been) => { if (been && wentBack.peek() && !here.peek()) return fetchIt(); }).catch(() => {}); });
addEventListener('online', () => { if (lost.peek() && home.peek() === 'here') void fetchIt(); });

/** Whoever takes something from chat/index.ts itself, for a page that isn't a chat, asks this first (test/native-locks.test.ts has who may). Follows it. */
export const chatsShut = (): boolean => !sifted('chats', true);
/** What it is on whichever side is theirs; `none` until that's here. (Only the side that's theirs is ever at work: the other is empty.) */
const either = <T>(there: ReadonlySignal<T>, now: (c: Here) => T, none: T) => computed<T>(() => chatsShut() ? none : home.value !== 'here' ? there.value : here.value ? now(here.value) : none);
export const standing = computed(() => chatsShut() ? 'none' : home.value !== 'here' ? gen1.standing.value : here.value ? here.value.standing.value : lost.value ? 'away' : 'opening');
export const live = either(gen1.live, (c) => c.live.value, false), rows = either(gen1.rows, (c) => c.chats.value, null), friends = either(gen1.friends, (c) => c.friends.value, []), requests = either(gen1.requests, (c) => c.asks.value, []);
export const unread = either(gen1.unread, (c) => c.unread.value, 0), mine = either(gen1.mine, (c) => c.mine.value, null), outgoing = either<Outgoing[]>(gen1.outgoing, (c) => c.outgoing.value, []), keywarn = either<KeyWarn>(gen1.keywarn, (c) => c.keywarn.value, { mine: false, friends: [] });
export const groups = either<Group[]>(gen1.groups, (c) => (c.chats.value ?? []).flatMap((x) => x.kind === 'group' && !x.over ? [{ id: x.id, name: x.name, members: x.people.map((p) => ({ id: p.account, name: p.name })), muted: x.quiet === 'always' }] : []), []);

/** The side that's theirs. */
async function side<T>(there: () => T | Promise<T>, now: (c: Here) => T | Promise<T>): Promise<T> {
  if (chatsShut()) throw new CallFailed('cannot', 'Chats are locked.'); if (home.peek() !== 'here') return there(); if (!here.peek()) await fetchIt(); const c = here.peek(); if (!c) throw new CallFailed('source_down', 'Chats can’t be reached just now. Try again in a minute.'); return now(c);
}
export const ask = <T = unknown>(method: string, ...a: unknown[]): Promise<T> => chatsShut() ? Promise.reject(new CallFailed('cannot', 'Chats are locked.')) : home.peek() !== 'here' ? gen1.ask<T>(method, ...a) : Promise.reject(new CallFailed('cannot', 'That can’t be done from here now that chats have moved. Open the chat itself.'));
export const caughtUp = () => side<void>(gen1.caughtUp, (c) => c.caughtUp());
export const again = () => side<void>(gen1.again, (c) => c.again());
/** Older conversations, opened with the password they were locked with. */
export const bring = (password: string) => side<void>(() => gen1.bring(password), async (c) => { await (await load(() => import('./session.ts'))).bringChat(password); await c.again(); });
export const searchChats = (q: string): Promise<SearchHit[]> => side<SearchHit[]>(() => gen1.searchChats(q), async (c) => c.live.peek() && q.trim().length > 1 ? c.search(q.trim().slice(0, 100)) : []).catch(() => []);
/** A friend's or a member's picture, from the `avatar` a row or a friend has. Here, that's its address already. */
export const pictureOf = (avatar: string | null | undefined): string | undefined => avatar?.startsWith('/') ? avatar : gen1.pictureOf(avatar);

/* ---- friends ---- */
const asked = (r: { state: 'asked' | 'friends' }) => r.state === 'friends' ? 'You can chat now.' : 'Asked. You can chat once they say yes.';
/** Asks someone to chat, by their name in Chat. Its answer is a sentence, whatever happened. */
export const befriend = (handle: string) => side(() => gen1.befriend(handle), async (c) => asked(await c.ask({ handle: handle.trim().replace(/^@/, '') })));
/** The same, for someone with an account here. Null: they aren't in Chats yet. */
export const befriendAccount = (account: string) => side<string | null>(() => gen1.befriendAccount(account), async (c) => asked(await c.ask({ account })));
export const answer = (id: string, yes: boolean) => side<unknown>(() => gen1.answer(id, yes), (c) => c.answer(id, yes));
/** Those this person has blocked, and blocking someone, by the id a friend or one of these has. */
export const blockedNow = () => side(gen1.blockedNow, async (c) => (await c.blocked()).map((x) => ({ id: x.account, handle: '', name: x.name })));
export const block = (id: string, on: boolean) => side<unknown>(() => gen1.block(id, on), (c) => c.block(c.friends.peek().find((f) => f.id === id)?.account ?? id, on));
