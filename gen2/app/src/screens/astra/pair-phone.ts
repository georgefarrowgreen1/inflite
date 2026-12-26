// The phone's end of the line to a ride (services/live/src/pair.ts has the middle of it, and packages/astra/rules/pair.js every word that's said on it). It keeps
// itself open while someone's looking, and says how old what it knows is. Nothing that's asked is ever sent twice: by then the junction's gone by.
import { signal, type ReadonlySignal } from '@preact/signals';
import { BEHIND, GONE, life, refused, type Bye, type Command, type Frame, type FromPhone, type ToPhone } from '@inflite/astra/rules/pair.js';

/** `link`: how the line is. `ride`: whether there's a ride; null until that's been said. `frame`: the last of it, `at` the moment it was so, by this device's clock. `moved`: when its own clock last went on. `nth`: which ride it is, of those seen here. */
export interface Seen { link: 'opening' | 'open' | 'lost' | 'many' | 'signed-out'; ride: boolean | null; frame: Frame | null; at: number; moved: number; nth: number; /** it was asked to pause, did, and hasn't gone on since */ paused: boolean; /** when this phone was last taken out: until it's heard something, it knows nothing of what went on meanwhile */ woke: number }
export type How = 'waiting' | 'live' | 'behind' | 'paused' | 'gone';
/** What to make of it at a moment. */
export function howIs(s: Seen, now: number): How {
  if (!s.frame) return 'waiting'; if (s.ride === false) return 'gone'; if (s.paused) return 'paused'; const old = now - s.at; if (old >= GONE && now - s.woke >= BEHIND) return 'gone';
  // (its clock says each second. One that's stopped while it goes on talking is a ride that was paused where it's ridden)
  return old >= BEHIND ? 'behind' : now - s.moved > 4000 ? 'paused' : 'live';
}
export interface Deps { open(): WebSocket; now(): number; /** and how to call it off */ later(f: () => void, ms: number): () => void; chance(): number }
/** Each ms: how often it's seen to; how long a ride may say nothing before it's asked afresh, and then between one time and the next; how long a phone may have been put away and still trust the line it had; and how long a ride takes to stop, once it's been asked: it finishes its second. */
const BEAT = 10e3, SILENT = 30e3, NAP = 5000, LONGEST = 15e3, STOPS = 2000;
const LOST = 'This phone has lost its connection. Try again in a moment.';

export interface PhoneLine { seen: ReadonlySignal<Seen>; /** null once the ride has done it, or why it couldn't */ ask(c: Command): Promise<string | null>; /** somebody's looking: opens it, or sees that it's still good */ look(): void; /** nobody is. `tell`: go on hearing of climbs and junctions, as notices; without it the line's closed */ away(tell: boolean): void; stop(): void }
export function phoneLine(d: Deps): PhoneLine {
  const seen = signal<Seen>({ link: 'opening', ride: null, frame: null, at: 0, moved: 0, nth: 0, paused: false, woke: 0 }), put = (x: Partial<Seen>) => { seen.value = { ...seen.peek(), ...x }; };
  let ws: WebSocket | null = null, up = false, looking = false, tries = 0, n = 0, heard = 0, hid = 0, left = 0, stopped = 0, again = () => {}, beat = () => {};
  const asked = new Map<number, { kind: Command['kind']; done: (why: string | null) => void }>(), send = (x: FromPhone) => { try { ws!.send(JSON.stringify(x)); return true; } catch { return false; } };
  const settle = (k: number, why: string | null) => { const a = asked.get(k); if (!a) return; asked.delete(k); if (a.kind === 'pause' && why === null) { stopped = d.now(); put({ paused: true }); } a.done(why); };
  const drop = () => { const w = ws; ws = null; up = false; again(); beat(); if (w) { w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch { /* it never opened */ } } for (const k of [...asked.keys()]) settle(k, LOST); };
  const lost = () => { drop(); if (!looking) return; put({ link: 'lost' }); again = d.later(start, Math.min(LONGEST, 500 * 2 ** Math.min(tries++, 6)) * (.5 + d.chance() / 2)); };
  function start() {
    drop(); let w: WebSocket; try { w = d.open(); } catch { return lost(); } ws = w; heard = d.now(); beat = d.later(see, BEAT);
    w.onopen = () => { up = true; heard = d.now(); left = 0; put({ link: 'open' }); if (!looking) send({ t: 'away', on: true }); };
    w.onmessage = (e) => { if (typeof e.data !== 'string') return; let m: ToPhone; try { m = JSON.parse(e.data) as ToPhone; } catch { return; } hear(m); };
    w.onclose = w.onerror = lost;
  }
  /** A line that's gone quietly never says so. What's still waiting to leave says it, and so does a ride that's said to be on and isn't heard. */
  function see() {
    beat = d.later(see, BEAT); if (!ws) return; if (!up) return lost(); if (left && ws.bufferedAmount >= left) return lost();
    if (looking) { if (seen.peek().ride && !seen.peek().paused && d.now() - heard > SILENT) return start(); send({ t: 'away', on: false }); } left = ws.bufferedAmount;
  }
  function hear(m: ToPhone) {
    heard = d.now(); tries = 0;
    if (m.t === 'f') { const was = seen.peek(), at = heard - m.age, f = m.data, other = !was.frame || f.seconds < was.frame.seconds - (was.ride === false ? 0 : 5), by = other ? null : f.seconds - was.frame!.seconds, stops = was.paused && by === 1 && heard - stopped < STOPS; put({ ride: true, frame: f, at, ...by !== 0 && { moved: at, paused: stops }, ...other && { nth: was.nth + 1 } }); }
    else if (m.t === 'ride') put({ ride: m.on }); else if (m.t === 'did') settle(m.n, null); else if (m.t === 'no') settle(m.n, m.message);
    else if (m.t === 'bye') { if (m.why === 'again') { if (looking) start(); else drop(); } else ended(m.why); }
  }
  const ended = (why: Exclude<Bye['why'], 'again'>) => { drop(); looking = false; put({ link: why === 'taken' ? 'many' : why, ride: null, frame: null, paused: false }); };
  return {
    seen,
    ask: (c) => new Promise((ok) => {
      const s = seen.peek(); if (!ws || !up) return ok(LOST); const why = refused(c, s.frame, d.now() - s.at); if (why) return ok(why);
      // (stopping can't wait for anything)
      if (asked.size && c.kind !== 'pause') return ok('One thing at a time. Try again in a moment.');
      const k = ++n; let call = () => {}; asked.set(k, { kind: c.kind, done: (x) => { call(); ok(x); } }); call = d.later(() => settle(k, 'Your ride didn’t answer. Try again.'), life(c.kind) + 1500); if (!send({ t: 'do', n: k, ...c })) lost();
    }),
    // (a phone freezes a page that's out of sight, and wakes it with a line it thinks is open)
    look() { const slept = hid && d.now() - hid > NAP; hid = 0; if (looking && ws && !slept) return; looking = true; if (!ws || slept) { tries = 0; put({ link: 'opening', woke: d.now() }); start(); } else send({ t: 'away', on: false }); },
    away(tell) { hid = d.now(); looking = false; again(); if (!tell) drop(); else if (ws && up) send({ t: 'away', on: true }); /* (it was between two tries: one more, to say so) */ else if (!ws && seen.peek().link === 'lost') start(); },
    stop() { looking = false; drop(); },
  };
}
