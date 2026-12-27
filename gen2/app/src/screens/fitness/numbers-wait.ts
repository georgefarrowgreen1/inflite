// Numbers changed with no connection. Each is written down on this device, shows at once, and goes when there's a connection: a number is a whole
// one for a day, so the last said for it is all that need go, and going twice does no harm. Pure: ./numbers-kept.ts gives it what it needs.
import { signal, type ReadonlySignal } from '@preact/signals';
import type { AnswerOf, NumberName } from '@inflite/contract';
import { CallFailed, failed } from '@inflite/client';

/** `value` null: that day's is taken out. */
export interface Held { what: NumberName; day: string; value: number | null }
export type Saved = AnswerOf<'fitness.number.set'>;
export interface WaitDeps {
  /** whoever's signed in here, and whether this browser is still theirs */ who(): string | undefined; same(): Promise<boolean>;
  /** what's written down here, for whoever's signed in */ read(): Promise<Held[] | undefined>; write(all: Held[] | undefined): Promise<unknown>;
  call(h: Held): Promise<Saved>; online(): boolean; /** one tab at a time */ lock<T>(go: () => Promise<T>): Promise<T>; later(go: () => void, ms: number): void;
  /** some have gone, and what's shown is behind */ gone(): void; /** one InFlite won't have, and why */ refused(h: Held, why: CallFailed): void;
}
export interface Waiter { all: ReadonlySignal<Held[]>; /** what's written down here, read again: someone else may be signed in */ open(): Promise<void>; /** Sends it, or keeps it until it can go: null. It throws what InFlite says is wrong with it. */ put(h: Held): Promise<Saved | null>; send(): Promise<void> }

/** It may well go later: nothing's wrong with the number. */
const LATER = new Set<CallFailed['code']>(['offline', 'busy', 'slow_down', 'source_down', 'broken', 'signed_out']);
const sameDay = (a: Held, b: Held) => a.what === b.what && a.day === b.day;
export function waiter(d: WaitDeps): Waiter {
  const all = signal<Held[]>([]); let again = false, whose: string | undefined;
  const now = async (mine: string | undefined) => { const had = await d.read() ?? []; if (d.who() === mine) all.value = had; return had; }, keep = async (next: Held[]) => { await d.write(next.length ? next : undefined); all.value = next; };
  const soon = () => { if (again) return; again = true; d.later(() => { again = false; void send(); }, 60e3); };
  const send = async () => { const mine = d.who(); if (mine) await d.lock(async () => {
    if (d.who() !== mine) return; let left = await now(mine), some = false;
    for (const h of left.slice()) {
      // (somebody else may be signed in by now, here or in another tab: theirs isn't the number to change)
      if (!d.online() || d.who() !== mine || !await d.same()) break; let no: CallFailed | undefined;
      try { await d.call(h); some = true; } catch (e) { no = failed(e); } if (d.who() !== mine) return;
      if (no && (LATER.has(no.code) || no.field === 'leaving')) { if (no.code !== 'offline' && no.code !== 'signed_out' && no.field !== 'leaving') soon(); if (no.code === 'broken') continue; break; }
      if (no) d.refused(h, no); await keep(left = left.filter((x) => !sameDay(x, h)));
    }
    if (some) d.gone();
  }); };
  // (the last one's go from the page at once, not when there's been time to look for the next one's)
  const open = async () => { const mine = d.who(); if (whose !== mine) { whose = mine; all.value = []; } if (mine) await d.lock(async () => { if (d.who() === mine) await now(mine); }); };
  return { all, open, send, put: (h) => { const mine = d.who(); return d.lock(async () => {
    if (d.who() !== mine) throw new CallFailed('signed_out'); const was = await now(mine), rest = was.filter((x) => !sameDay(x, h));
    if (d.online()) try { const got = await d.call(h); if (rest.length < was.length && d.who() === mine) await keep(rest); return got; } catch (e) { if (failed(e).code !== 'offline') throw e; }
    if (d.who() !== mine) throw new CallFailed('signed_out'); await keep([...rest, h]); return null;
  }); } };
}
