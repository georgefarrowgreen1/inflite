// Leaving the address InFlite 2 had first for the one it has now. The server says when it's time, and this page when it's safe: a redirect from the server
// would hide whatever's on this device and not yet in InFlite, for good. It knows nothing of the page (moved-on.tsx joins them), so it's tested without one.
import { signal, type ReadonlySignal } from '@preact/signals';

export const DAY = 864e5, WEEK = 7 * DAY, KEPT = 30 * DAY; /** a try at sending that's taken this long had more to do: it's given five seconds at most */ const LONG = 4500;
/** The one place each first address may send anyone, whatever it's told. */
const HOMES = new Map([['2.inflite.ai', 'https://inflite.ai'], ['2-next.inflite.ai', 'https://1.2-next.inflite.ai']]);
export const homeFor = (hostname: string): string | null => HOMES.get(hostname) ?? null;
/** These bring what they're for in the address, so they're taken straight there, whatever else is here: a link to join, a code from another device, getting back in. */
const ERRAND = /^\/(join|undo|recover|qr\/|welcome\/)/;
/** Letting an outside app in is only ever done at the address it asked for, which is this one: what it asks is refused at the other. */
const LETTING = /^\/apps\/allow\b/, /** (and the pages between, for someone who has to sign in first) */ WAY_IN = /^\/(signin|recover|welcome)\b/;

/** `sending`: `n` things still to go. `stuck`: `n` that didn't. `sign-in`: `n` from a sign-in here that ran out, which only go when that person's back.
 *  `half`: all that's left is half written, which nothing can send: only they can finish it (half.ts has the names). The two before it may have some of it too.
 *  `ask`: Ask has things of theirs that only this device has, at this address, which they're told of once. `waits`: it's time, but there's no connection, or they're in the middle of something or said to stay. */
export type Step = { is: 'sending'; n: number } | { is: 'stuck' | 'sign-in'; n: number; half?: string[] } | { is: 'half'; half: string[] } | { is: 'icon' } | { is: 'ask' } | { is: 'waits'; for: 'connection' | 'them' };
/** What this device remembers of it. `went`: when anyone first went, in ms. `later`: when they last said “Not now”. `told`: they know what stays here of Ask's. */
export interface Note { due?: boolean; went?: number; later?: number; told?: boolean }
export interface MoverDeps {
  to: string; /** where InFlite says people should be; null when they needn't go, undefined when it couldn't be asked */ lives(): Promise<string | null | undefined>;
  who(): 'opening' | 'in' | 'out'; online(): boolean; /** opened from an icon, which goes on opening this address whatever it does */ icon(): boolean; /** nothing here would be lost or interrupted */ free(): Promise<boolean>;
  /** what's here of whoever's signed in and not in InFlite */ leaving(): Promise<{ left(): Promise<number>; /** how much of that is half written, by name */ half(): Promise<string[]>; send(): Promise<void> }>; /** how much of it only they can settle */ problems(): number; /** what's here of whoever's sign-in ran out: `n` to be sent, and what's half written */ behind(): Promise<{ n: number; half: string[] }>; /** they're where that's finished now */ finishing(half: string): boolean; /** whether Ask has anything of theirs, which goes nowhere else */ onlyHere(): Promise<boolean>;
  path(): string; hash(): string; /** stops notifications here, and says whether they were on */ handOver(): Promise<boolean>; /** signs out here, and empties it */ clear(): Promise<void>;
  notes: { get(): Note; set(n: Note): void }; now(): number; pause(ms: number): Promise<unknown>; go(to: string, icon: boolean): void;
}
export interface Mover { step: ReadonlySignal<Step | null>; /** looks whether it's time, and goes if it's safe */ look(): Promise<void>; /** they've asked to go. False: something here isn't finished. `anyway`: with what's left staying behind */ press(anyway?: boolean): Promise<boolean>; stay(): void; later(): void; /** they're signing in here, so nothing takes them away until they have */ signIn(): void; /** they've gone to finish what's half written, so they're only taken once it is */ finish(): void }

export function mover(d: MoverDeps): Mover {
  const step = signal<Step | null>(null), waits = (why: 'connection' | 'them') => { step.value = { is: 'waits', for: why }; }; let going: Promise<boolean> | null = null, stays = false, asked = false, letting = false, ending = false;
  const notNow = () => stays || d.icon() && d.now() - (d.notes.get().later ?? -Infinity) < WEEK, busy = (): false => { waits('them'); return false; };
  /** (when it can't be looked at, it may have something) */ const ask = () => d.onlyHere().catch(() => true);
  /** Who's here. As a sign-in ends there's a moment before that's known. */
  const here = async () => { for (let i = 0; i < 50 && d.who() === 'opening'; i++) await d.pause(100); return d.who(); };
  const some = (half: string[]) => half.length ? { half } : {};
  /** Everything here that can go, into InFlite: then what's only half written, which can't. False when some of the rest won't go, or they'd rather stay. */
  async function sent(pressed: boolean): Promise<string[] | false> {
    const l = await d.leaving(); let half: string[] = []; const left = async () => { half = await l.half(); return await l.left() - half.length; }; let n = await left();
    // (what only they can settle won't go however often it's tried. The rest is given two tries that come to nothing, or ten when each takes all the time it has, as a long ride's do)
    for (let idle = 0; n > d.problems() && idle < 10 && !stays;) { step.value = { is: 'sending', n }; const from = d.now(); await l.send(); const now = await left(), long = d.now() - from >= LONG; idle = now < n ? 0 : idle + (long ? 1 : 5); if (idle === 5 && !long) await d.pause(1000); n = now; if (n && !d.online()) { waits('connection'); return false; } }
    if (stays) return busy(); if (n) { if (pressed || await d.free()) step.value = { is: 'stuck', n, ...some(half) }; else waits('them'); return false; } return half;
  }
  /** False only when something here isn't finished. */
  async function run(pressed: boolean, anyway: boolean): Promise<boolean> {
    if (d.who() === 'opening') return true; const note = d.notes.get(), lives = await d.lives();
    if (lives === undefined) { if (note.due) waits('connection'); return true; } if (lives !== d.to) { step.value = null; d.notes.set({}); return true; }
    d.notes.set({ ...note, due: true }); letting = LETTING.test(d.path()) || letting && d.who() !== 'in' && WAY_IN.test(d.path()); if (letting) { waits('them'); return true; }
    const icon = d.icon(); if (pressed) stays = false; else if (stays) { waits('them'); return true; } else if (icon) { if (notNow() || ending || !await d.free()) waits('them'); else step.value = { is: 'icon' }; return true; }
    if (!await d.free()) return busy(); const who = await here(), errand = ERRAND.test(d.path()); let unfinished = false;
    if (!anyway) {
      const mine = who === 'in' ? await sent(pressed) : [], { n, half } = who === 'in' || !asked && errand ? { n: 0, half: [] } : await d.behind(), theirs = n + half.length > 0;
      // (a sign-in that's found to have run out takes what's here out of sight with it: then nothing left here isn't that)
      if (await here() !== who) { step.value = null; return run(pressed, false); } if (theirs) { if (asked && !pressed) waits('them'); else step.value = { is: 'sign-in', n, ...some(half) }; } if (theirs || !mine) return true;
      if (stays || !await d.free()) { waits('them'); return stays; }
      // (it isn't lost by going, so it holds nobody up who's here for something the address brings: they're told of it another time)
      unfinished = mine.length > 0; if (unfinished && (pressed || !errand)) { if (!pressed && (ending || mine.some((x) => d.finishing(x)))) waits('them'); else step.value = { is: 'half', half: mine }; return true; }
      if (who === 'in' && !note.told && !(errand && !pressed) && await ask()) { step.value = { is: 'ask' }; return true; }
    }
    // (there's only room for one thing after the #, and an icon's page may have to ask before it's told anything there. Then they go on coming here: twice is better than not at all)
    const path = d.path(), hash = d.hash(), told = who === 'in' && !icon && !hash && await d.handOver().catch(() => false); if (icon) stays = true;
    else { const old = who === 'in' && !anyway && !unfinished && d.now() - (note.went ?? Infinity) >= KEPT && !await ask(); if (old) await d.clear().catch(() => {}); d.notes.set({ due: true, went: old ? d.now() : note.went ?? d.now(), ...(note.told ? { told: true } : {}) }); }
    if (icon) waits('them'); else step.value = null; d.go(d.to + path + (told ? '#notify=1' : hash), icon); return true;
  }
  const begin = (pressed: boolean, anyway: boolean) => { const mine = run(pressed, anyway).catch(() => { if (d.notes.get().due) waits('connection'); return true; }).finally(() => { if (going === mine) going = null; }); return going = mine; };
  return {
    step, look: async () => { const s = step.peek(); if (going || !(s?.is === 'waits' && s.for === 'them' && notNow())) await (going ?? begin(false, false)); }, press: async (anyway = false) => { while (going) await going; if (step.peek()?.is === 'ask') d.notes.set({ ...d.notes.get(), told: true }); return begin(true, anyway); },
    stay() { stays = true; waits('them'); }, later() { d.notes.set({ ...d.notes.get(), later: d.now() }); stays = true; waits('them'); }, signIn() { asked = true; waits('them'); }, finish() { ending = true; waits('them'); },
  };
}

/** How to have it there instead, on `device` (browser.ts). The same words as an old address's own page has. */
export const howTo = (device: string, host: string) => /^iP/.test(device) ? `To have it on your Home Screen, open ${host} in Safari, tap Share, then Add to Home Screen.` : /^Android/.test(device) ? `To have it on your Home screen, open ${host} in Chrome, then tap Install in its menu.` : `To have it as an app, open ${host} in your browser and choose Install.`;
