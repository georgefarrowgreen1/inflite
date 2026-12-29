// The ride that's open in Astra now, for whatever else shows it: the iPhone's own controls (native/astra.tsx), while the ride itself is on a TV.
// It's what a second screen's told and may ask (rules/pair.js), had here without going round by InFlite, and it goes by the same rules.
import { signal, type Signal } from '@preact/signals';
import type { Handle, Host } from '@inflite/astra';
import type { Asks } from '../../native.ts';

type Share = Host['net']['pair']['share'];
export type Phase = ReturnType<Handle['phase']>;
export interface Going extends Pick<Handle, 'resume' | 'finish'> { phase: Signal<Phase> }
export const going = signal<Going | null>(null);
/** How it is, and what may be asked of it. Null while it isn't being ridden. */
export const shared = signal<{ read: Parameters<Share>[0]; receive: Parameters<Share>[1] } | null>(null);
/** The ride's end of a second screen, and this one's hold of it for as long as that has one. */
export const sharing = (share: Share): Share => (read, receive, tell) => { const off = share(read, receive, tell), mine = shared.value = { read, receive }; return () => { if (shared.peek() === mine) shared.value = null; off(); }; };
/** They'd have it on the TV, when there's one. Said for the one that's there: another is another question. */
export const wanted = signal(true);

export interface TvDeps { ask(what: 'tv', body: { on: boolean }): Promise<Asks['tv'][1]>; tv: Signal<{ here: boolean; on: boolean }>; /** the app draws the controls */ can(): boolean; every(f: () => void, ms: number): () => void }
const SHOWN: Phase[] = ['countdown', 'recording', 'paused'];
/** Puts a ride on the TV once it's being ridden, and back in their hand to be set up, finished and saved: nothing on a TV can be pressed. */
export function followTv(d: TvDeps, ride: Handle): () => void {
  const g: Going = { phase: signal(ride.phase()), resume: () => ride.resume(), finish: () => ride.finish() }; let busy = false, over = false, wait = 0; going.value = g;
  const turn = async (on: boolean) => { busy = true; try { const is = d.tv.value = await d.ask('tv', { on }); /* (it's there, and wouldn't: not again at once) */ if (is.on !== on) wait = 12; } catch { d.tv.value = { here: false, on: false }; } finally { busy = false; if (over && d.tv.peek().on) void turn(false); } };
  // (nobody's told of a screen that was there already)
  void turn(d.tv.peek().on); let was = d.tv.peek().here, had = false;
  const look = () => { if (wait) wait--; const now = ride.phase(); if (now !== g.phase.peek()) g.phase.value = now; const { here, on } = d.tv.peek(); if (was && !here) wanted.value = true; /* (they took it back, by the button the phone has for when these controls don't come) */ if (had && !on && here && !busy) wanted.value = false; was = here; had = on; const should = here && wanted.peek() && d.can() && SHOWN.includes(now); if (should !== on && !busy && !wait) { had = false; void turn(should); } }, off = d.every(look, 250);
  return () => { over = true; off(); if (going.peek() === g) going.value = null; if (!busy && d.tv.peek().on) void turn(false); };
}
