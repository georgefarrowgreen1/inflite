// The number on InFlite's icon while InFlite's shut, counted here on the device, by the service worker (public/sw.js), when something's come. A notice never says how many there are: this asks
// for what the app would ask for, as the person who's signed in, and counts as the app counts (parts/icon-count.ts). No words come with it that this can open, and it keeps nothing but the number.
//
// When it can't be counted, and what came was a message, the icon has a plain dot: that something's waiting is all that's known. What's read on another device is only found out the
// next time something comes, or InFlite's opened, as nothing's sent to say so.
import type { AnswerOf, ChatRow } from '@inflite/contract';
import type { Out } from './chat/store.ts';
import { chatWaits, hushed, shownOn, type IconNote } from './parts/icon-count.ts';

export interface IconDeps {
  note(): Promise<IconNote | null>; keep(n: IconNote | null): Promise<void>; /** whoever this device has as signed in */ whose(): Promise<string | undefined>;
  /** Chat's own store here: how far it had followed, its chats, and what's been done here and hasn't gone. Null when there isn't one. */ held(account: string): Promise<{ seq: number; chats: ChatRow[]; out: Out[] } | null>;
  /** null: nobody's signed in, or somebody else is */ ask<T>(path: string, who: string, signal: AbortSignal): Promise<T | null>;
  /** null: a plain dot. 0: nothing */ put(n: number | null): Promise<void>; now(): number; pause(ms: number): Promise<unknown>;
}
/** How long the counting may take, all of it: a browser lets a worker go on for only so long after a notice. */
export const SOON = 6000; const PAGES = 4, GONE = Symbol();
/** Both addresses, written out: the list of them all is longer than the rest of this. (A test holds them together) */
export const syncAt = (since: number) => `/v2/chats/sync?since=${since}`, LETTERS = '/v2/mail/threads?limit=1';

/** How many chats have something new: as this device last had them, with what's changed since, and what's been done here that InFlite hasn't heard. Null: it can't be told. */
async function chatsOf(d: IconDeps, who: string, signal: AbortSignal): Promise<number | null | typeof GONE> {
  const had = await d.held(who); if (!had) return null; const all = new Map(had.chats.map((c) => [c.id, c])); let since = had.seq;
  for (let i = 0; ; i++) {
    const s = await d.ask<AnswerOf<'chat.sync'>>(syncAt(since), who, signal); if (!s) return GONE; if (s.home !== 'here' || s.again || i === PAGES) return null;
    for (const c of s.chats) all.set(c.id, c); for (const id of s.out.chats) all.delete(id); since = s.seq; if (!s.more) break;
  }
  return [...all.values()].filter((c) => {
    let { unread, again, quiet, only } = c.mine; for (const o of had.out) if (o.chat === c.id) { if (o.do === 'read') { again = false; if (o.upto >= (c.last ?? '')) unread = 0; } else if (o.do === 'mine') { again = o.set.again ?? again; if (o.set.quiet !== undefined) quiet = o.set.quiet ?? undefined; if (o.set.only !== undefined) only = o.set.only ?? undefined; } }
    return chatWaits({ unread, again, only, quiet: quiet === 'always' || !!quiet && Date.parse(quiet) > d.now() });
  }).length;
}
/** How many letters from people haven't been read. The first of them comes with the number, and is let go of. */
async function lettersOf(d: IconDeps, who: string, signal: AbortSignal): Promise<number | null | typeof GONE> { const m = await d.ask<AnswerOf<'mail.list'>>(LETTERS, who, signal); return m ? m.missing.length ? null : m.split?.people ?? null : GONE; }

/** Puts it right. `message`: what came was one, so there's at least something. It never throws. */
export const iconOf = (d: IconDeps) => async (message: boolean): Promise<void> => {
  try {
    const note = await d.note(); if (!note) return; const gone = async () => { await d.keep(null); await d.put(0); }; if (await d.whose() !== note.who) return await gone();
    const late = new AbortController(), none = () => null, all = await Promise.race([Promise.all([note.chats ? chatsOf(d, note.who, late.signal).catch(none) : 0, note.mail ? lettersOf(d, note.who, late.signal).catch(none) : 0]), d.pause(SOON).then(() => [null, null] as const)]); late.abort();
    // (they may have signed out, or turned it off, while this was counting)
    const now = await d.note(); if (now?.who !== note.who) return; if (all.some((x) => x === GONE)) return await gone();
    const [a, b] = all as [number | null, number | null], quiet = hushed(now.quiet, now.zone, d.now()); if ((a === null || b === null) && (!message || quiet)) return;
    const n = a === null || b === null ? null : shownOn(a + b, now.n, quiet); await d.keep({ ...now, n }); await d.put(n);
  } catch { /* the icon stays as it was until InFlite's opened */ }
};
