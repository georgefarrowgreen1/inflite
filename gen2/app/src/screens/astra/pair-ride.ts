// The ride's end of a second screen: how it is, sent as often as anyone's looking, and what the phone asks, done and answered. services/live's pair passes both on, and
// checks both; what's said is in packages/astra/rules/pair.d.ts.
import { ALONE, WATCHED, command, life, type ToRide } from '@inflite/astra/rules/pair.js';
import type { Host } from '@inflite/astra';
import type { Line } from './world.ts';

export interface PairDeps { open(): Line; now(): number; later(go: () => void, ms: number): () => void }
const FIRST = 1600, LONGEST = 30_000, FULL = 64 * 1024;
const TAKEN: Record<string, string> = { taken: 'Your phone’s showing a ride on another screen now.', 'signed-out': 'Your phone can’t show this ride: you’re signed out here.' };

/** Until what it gives is called. One that's lost is opened again; one that another screen has taken isn't, or the two would take it from each other for ever. */
export function shareRide(d: PairDeps, read: Parameters<Host['net']['pair']['share']>[0], receive: Parameters<Host['net']['pair']['share']>[1], say: (words: string) => void): () => void {
  let line: Line | null = null, phones = 0, tries = 0, over = false, off = () => {}, again = () => {};
  const send = (m: object) => { try { line?.send(JSON.stringify(m)); } catch { /* it's closing, and will say so */ } };
  // (one that can't keep up is given less to catch up on)
  const beat = () => { off(); if (line?.readyState !== 1) return; if (line.bufferedAmount < FULL) { let data: object | null = null; try { data = read(); } catch { /* between two moments of the ride: the next will do */ } if (data) send({ t: 'f', data }); } off = d.later(beat, phones ? WATCHED : ALONE); };
  function heard(m: ToRide) {
    if (m.t === 'phones') { const more = m.n > phones; phones = m.n; if (more) beat(); }
    else if (m.t === 'do') { const c = command(m); let did = false; try { did = !!c && m.age <= life(c.kind) && receive(c); } catch { /* it can't be done now */ } send({ t: did ? 'did' : 'no', n: m.n }); if (did) beat(); }
    else if (m.t === 'bye' && m.why !== 'again') { over = true; if (TAKEN[m.why]) say(TAKEN[m.why]!); }
  }
  function open() {
    if (over) return; let l: Line; try { l = d.open(); } catch { return wait(); } line = l; const gone = () => { if (line !== l) return; line = null; off(); phones = 0; if (!over) wait(); };
    l.onopen = () => { if (line === l) beat(); }; l.onmessage = (e) => { if (line !== l || typeof e.data !== 'string') return; tries = 0; try { heard(JSON.parse(e.data) as ToRide); } catch { /* not for us */ } if (over) stop(); }; l.onclose = l.onerror = gone;
  }
  const wait = () => { again(); again = d.later(open, Math.min(LONGEST, FIRST * 2 ** tries++)); };
  function stop() { over = true; off(); again(); const l = line; line = null; if (l) { l.onopen = l.onmessage = l.onclose = l.onerror = null; try { l.close(); } catch { /* it already is */ } } }
  open(); return stop;
}
