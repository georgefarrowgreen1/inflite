// Which pages the iPhone app keeps, to open on before this one has started (ios/Native/NATIVE.md, `native.keep`). Today isn't one: the app keeps that by itself.
// Which they are is only said here, so it can change with no new app. Each is as it last said it may be, once it's been still for a moment, and good only for the
// day it was drawn on: a week or a month has today marked in it, and Fitness is today's answer. Only run.tsx uses it, and a page that's kept asks `sure`.
import { signal } from '@preact/signals'; import { fitting } from './cover.ts';
import type { Paper } from './paper.ts';

/** Each that's kept, and what it's called with nothing else on it. What's kept has no mail, money, message, vote, suggestion or anything that's sealed in it, nor what's gone wrong: a page says itself again
 *  without them (`kept`). People, Fitness and Library's front page are made from a list of what may be kept, and nothing they come to say later is on it until it's put there (people-paper.ts, keptPeople;
 *  fitness-paper.ts, keptFitness, and for an app with the seven pages fits-kept.ts, keptFits; rooms-paper.ts, keptRooms, and for an app with the seven pages shelf-kept.ts, keptShelf). Of Library, whichever it is, it's the names of notes, lists and files and the day a file came, and never what's in one; what can't be said without that isn't said to be empty or done, but to be on its way. A month has only marks, and how many there are. What's opened on is put right by the page a moment later. */
const NAMES: Readonly<Record<string, string>> = { '/week': 'Your week', '/month': 'Your month', '/people': 'People', '/fitness': 'Fitness', '/library': 'Library' };
export const KEEPS: readonly string[] = Object.keys(NAMES);
export interface Keeping {
  /** What may be kept of a path now, each time it's drawn; or that there's nothing. */ put: (path: string, paper: Omit<Paper, 'at'> | null) => void;
  /** Something here isn't theirs to see any more: somebody's been taken away, they've left a space, a thing's been sealed, or something shared or read has gone; or Money's been hidden, and there may be an amount in what something's called. Every page that's kept is written over at once with one that has nothing on it, and that
   *  the app throws away the next time it opens. What each says after that is kept without the wait, so they're to be drawn again. */ again: () => void;
  /** Something's been locked on this iPhone (./locks.ts). What the app has kept was never said with any of it open, as it takes none then, so that stays; and each is kept again as it's next said, the same as it was or not. */ anew: () => void;
  /** They've signed out: the app has let go of all of them, and nothing that's waiting is sent. `gone`: it's known to be so, and not only that nobody's here yet. */ drop: (gone?: boolean) => void;
  /** Something's just been locked for the first time, and the app has thrown away all it had kept: there's none until each is kept again. */ forgot: () => void;
  /** Today as the app was just given it, which it keeps by itself; or that what it was given is only what stands in for it. */ today: (is: boolean) => void;
  /** Whether the app has that page to show, from the last time it was open, before this one's said anything of it. */ has: (path: string) => boolean;
}
/** Which the app's keeping, as far as this page knows: only whose each is and how long it's good for, in this phone's own storage. Where there's none, the app has nothing to show until it's told something, and only waits so long. */
const KEPT = 'inflite:native-kept', marks = (): Record<string, [who: string, till: number]> => { try { return JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Record<string, [string, number]> ?? {}; } catch { return {}; } };
const mark = (path: string, its?: [string, number]): void => { const all = marks(), was = all[path]; if (its ? was?.[0] === its[0] && Math.abs(was[1] - its[1]) < 6e4 : !was) return; if (its) all[path] = its; else delete all[path]; try { localStorage.setItem(KEPT, JSON.stringify(all)); } catch { /* storage is off */ } };
/** How long the app opens on Today as it was left, in ms, and never on another day. */
const LEFT = 12 * 36e5;
/** How often something's been taken back since this page opened (`again`). Whatever page asks `sure` is drawn again when it is, so the one that's on the screen is kept again too, with nothing new to say. */
const taken = signal(0);
/** Whether what a page is made from may be kept. An answer from before is as good as any, with no connection say, until something's been taken back: that may be on it still, so then it's asked for again first. */
export const sure = (...all: { stale: boolean }[]): boolean => !taken.value || all.every((r) => !r.stale);
/** How long an empty one's good for, in ms: the app takes none that's over already. */
const BARE = 2000;
/** `can`: whether the app keeps any. `who`: whose they are, by account. `till`: the end of their day. */
export function keeping(to: { can: () => boolean; who: () => string | undefined; till: () => string; keep: (paper: Paper, till: string) => Promise<unknown>; /** whether something that's locked is open just now: the app keeps nothing until it's shut, though it's told, and has the one from before still */ open?: () => boolean }, after = 3000): Keeping {
  const due = new Map<string, { is: string; wait: ReturnType<typeof setTimeout> }>(), sent = new Map<string, string>(), off = (path: string) => { clearTimeout(due.get(path)?.wait); due.delete(path); };
  /** Those that were taken back, until they're kept again. */
  const bared = new Set<string>();
  // (an app that was slow to get to it had none that was good any more, and so has the old one still: it's told again)
  const bare = (path: string, tries = 3): void => { mark(path); const who = to.who(), till = Date.now() + BARE; void to.keep({ at: path, title: NAMES[path]!, look: 'plain', parts: [] }, new Date(till).toISOString()).catch(() => {}).then(() => { if (Date.now() >= till && tries > 1 && bared.has(path) && to.who() === who) bare(path, tries - 1); }); };
  return {
    anew() { for (const path of KEEPS) { off(path); sent.delete(path); /* (what was taken back while something was open wasn't heard: it is now) */ if (bared.has(path) && to.can() && to.who()) bare(path); } },
    drop(gone) { for (const path of [...due.keys()]) off(path); sent.clear(); bared.clear(); taken.value = 0; if (gone) for (const path of Object.keys(marks())) mark(path); },
    forgot() { sent.clear(); for (const path of Object.keys(marks())) mark(path); },
    today(is) { const who = to.who(); if (is && to.open?.()) return; mark('/', is && who && to.can() ? [who, Math.min(Date.now() + LEFT, Date.parse(to.till()))] : undefined); },
    has(path) { const its = marks()[path]; return !!its && to.can() && its[0] === to.who() && its[1] > Date.now(); },
    again() { for (const path of KEEPS) { off(path); sent.delete(path); bared.add(path); if (to.can() && to.who()) bare(path); } taken.value++; },
    put(path, paper) {
      // (one with nothing on it but "Try again" would be opened on in place of the good one there is)
      if (!KEEPS.includes(path)) return; const x = paper && !paper.waiting && paper.parts.some((p) => p.k !== 'acts') ? fitting(path, paper) : null; if (!x) return off(path);
      const who = to.who(), till = to.till(), is = `${who} ${till} ${x.json}`; if (due.get(path)?.is === is) return; off(path); if (sent.get(path) === is) return;
      due.set(path, { is, wait: setTimeout(() => { due.delete(path); if (!to.can() || !who || to.who() !== who || Date.parse(till) <= Date.now()) return; bared.delete(path); sent.set(path, is); const unkept = !!to.open?.(); to.keep(x.all, till).then(() => { if (!unkept && !to.open?.() && to.who() === who && !bared.has(path)) mark(path, [who, Date.parse(till)]); }, () => { /* (it's asked again when there's something else on it) */ }); }, bared.has(path) ? 0 : after) });
    },
  };
}
