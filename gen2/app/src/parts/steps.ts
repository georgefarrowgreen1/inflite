// Joining's steps, kept in the browser's history, so that Back goes to the step before for as long as that's still there to go to. Which step it is,
// is written on the history's own entry (beside what ../router.ts keeps there), so a page that's opened again goes on from it.
//
// Once something's been done (an account made, a code used, a key opened), nothing before it is shown again. Back then leaves the first steps for
// InFlite, as their own "Not now" does. A key that's on the screen stays there until they've said it's kept.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { at, go, heed, linkOf } from '../router.ts';
import { useInHand } from './in-hand.ts';

/** What an entry says of it. `b`: where joining began, and `f`: before what nothing's shown again, both by the router's own count; `p`: the step beneath; `w`: where they were going. */
export interface Mark { step?: string; sub?: string; p?: string; b: number; f?: number; w?: string }
/** Those that only come once something's been done. */
const DONE = new Set(['in-again', 'write', 'passkey', 'come-passkey', 'keys', 'chats', 'locked', 'no-key', 'bring', 'back', 'notices']), INSIDE = new Set([...DONE, 'back-device', 'back-key', 'back-trust', 'day']);
export interface Standing { /** they're in */ who: boolean; passkeys: boolean; /** they have an account key */ epoch: boolean; /** and it's open here */ open: boolean }
/** Whether a step that's come back to, or opened again, is still one to show. */
export function stillThere(step: string, { who, passkeys, epoch, open }: Standing): boolean {
  if (!who) return !INSIDE.has(step);
  return step === 'passkey' ? !passkeys : step === 'keys' ? !epoch : step === 'locked' || step === 'no-key' ? !open : step === 'ask' ? epoch && !open : INSIDE.has(step) && step !== 'write' && step !== 'bring';
}

type Kept = { n?: number; from?: string; join?: Mark };
const read = (): Kept => (history.state ?? {}) as Kept, count = () => read().n ?? 0;
const stamp = (join: Mark, url = location.href) => history.replaceState({ ...read(), join }, '', url), push = (join: Mark, url = location.href) => history.pushState({ n: count() + 1, join }, '', url);
const bare = () => location.pathname + location.search;

/** Something that's shown once and is on the screen now. Back and Forward leave it there, and the browser asks before the page goes. */
// (as it's drawn, not after: a press can come between the two)
// `stood`: how far along it was shown, which is where the browser's to be put back to
let held = 0, stood = 0; export function useHeld(on: boolean) { useInHand(on); useLayoutEffect(() => { if (!on) return; if (!held++) stood = count(); return () => { held--; }; }, [on]); }

export interface Steps {
  step?: string; /** they've come to this by going back or forward, so it doesn't go on by itself */ came: boolean;
  to(step: string, from: string): void; /** to the step before, or to an address when there's none */ back(or: string): void;
  /** to another address, on the same step */ move(to: string): void; /** back to where joining began, and then on: what's between isn't left behind them */ settle(then: () => void): void;
}
/** `now`: how they stand, once that's known. `out`: on to InFlite, when they go back past something that's been done. */
export const wantedBefore = () => read().join?.w ?? '/';
export function useSteps(now: Standing | null, wanted: string, out: () => void): Steps {
  void at.value; const [, draw] = useState(0), came = useRef(false), looked = useRef(false), last = useRef<Mark | null>(null), then = useRef<(() => void) | null>(null), of = useRef({ now, wanted, out }); of.current = { now, wanted, out };
  const mark = (): Mark => { const n = count(), l = last.current; return last.current = read().join ?? { b: Math.min(l?.b ?? n, n), f: l?.f, w: of.current.wanted }; };
  /** A step that was left behind here may not be one to show any more. */
  const check = () => { const m = mark(), who = of.current.now; if (who && m.step && !stillThere(m.step, who)) stamp({ ...m, step: m.step === 'write' && who.who ? 'back' : undefined, sub: undefined }); };
  if (now && !looked.current) { looked.current = true; check(); }
  // (so that where it began is still known when they come back from a page that isn't one of these. An address somebody typed has no count of its own, and is left as it is)
  useEffect(() => { if (read().n !== undefined && !read().join) stamp(mark()); }, [at.value]);
  const steps = useMemo((): Steps => { const again = () => draw((n) => n + 1); return { came: false,
    to(step, from) {
      const m = mark(), n = count(); came.current = false;
      if (m.p === step && !m.sub) return history.back();
      if (DONE.has(step)) { const next = { b: m.b, w: m.w, step }; if (n > m.b) stamp({ ...next, f: n }); else push({ ...next, f: n + 1 }); }
      else if (step === 'recover' && location.pathname !== '/recover') { go('/recover'); stamp({ b: m.b, w: m.w, f: m.f, p: from }); }
      else push({ b: m.b, w: m.w, f: m.f, step, p: from }, bare());
      again();
    },
    back(or) { if (count() > mark().b) history.back(); else go(or, { replace: true }); },
    move(to) { if (location.pathname === to) return; const m = mark(); go(to, { replace: true }); stamp(m); },
    // (a browser keeps only so many entries, so it may never get there)
    settle(go) { const by = mark().b - count(); if (by >= 0) return go(); const done = () => { if (then.current === done) { then.current = null; go(); } }; then.current = done; setTimeout(done, 1000); history.go(by); },
  }; }, []);
  useEffect(() => {
    // (true: it's been seen to here, and the router shows nothing for it)
    const pop = (): boolean => {
      const l = last.current, { n, join } = read();
      if (then.current) { then.current(); return true; }
      if (held) { if (n !== stood) history.go(n === undefined ? -1 : stood - n); return true; }
      if (of.current.now?.who && l?.f !== undefined && n !== undefined && n >= l.b && n < l.f) { if (!join) stamp({ ...l, step: undefined, sub: undefined }); steps.settle(of.current.out); return true; }
      came.current = true; check(); return false;
    };
    heed.pop = pop; return () => { if (heed.pop === pop) heed.pop = undefined; };
  }, []);
  // (something that's held stays though they've pressed Back, and until the browser's here again its entry says another step: drawn from that, a key would be gone)
  const { step } = held && last.current && count() !== stood ? last.current : mark(); return { ...steps, step: !now?.who && step && INSIDE.has(step) ? undefined : step, came: came.current };
}

/** A step inside one of these: the name while they're on it. `open` goes to it, `shut` back from it, and so does the browser's Back. */
export function useSub(): { sub?: string; open(name: string): void; shut(): void } {
  void at.value; const [, draw] = useState(0);
  // (an invitation is in the address of the page they're on, to be opened somewhere else, and not in the one they've left)
  return { sub: read().join?.sub, open(sub) { const m = read().join ?? { b: count() }, url = location.href; leaveCode(); push({ ...m, sub }, url); draw((n) => n + 1); }, shut() { if (read().join?.sub) history.back(); } };
}
/** It's used, or left for somebody else. */
export const leaveCode = () => { if (location.hash) history.replaceState(history.state, '', bare()); };
/** While an invitation is on the screen its code is in the address, as in the link they were sent, and goes from it as they go on to another page. */
export function useCodeHere(code: string | null, sub?: string) {
  useEffect(() => { if (!code) return; if (location.pathname === '/join' && location.hash !== `#${code}`) history.replaceState(history.state, '', `${bare()}#${code}`); const f = (e: MouseEvent) => { if (linkOf(e) !== null) leaveCode(); }; addEventListener('click', f, true); return () => removeEventListener('click', f, true); }, [code, sub]);
}

/** What's been typed on a step, for as long as they're on their way in and this page is open. Never a password or a key. */
const typed = new Map<string, string>(); export const forgetTyped = () => typed.clear();
export function useTyped(name: string): [string, (v: string) => void] { const [v, set] = useState(() => typed.get(name) ?? ''); return [v, (x) => { typed.set(name, x); set(x); }]; }
