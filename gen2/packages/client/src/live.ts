// The live stream: one WebSocket that says something changed and where, never what; or that someone's typing. While it's down the store looks
// for itself now and then, and once it's back it catches up, since anything may have been missed.
import type { LiveNote } from '@inflite/contract';
export interface LiveDeps {
  open(): WebSocket; /** every note, as it comes. Only `changed` is something to look for: `typing` is all there is to know, and the store hands it to whoever listens (onLive) */ heard(n: LiveNote): void; catchUp(): void;
  /** it's open, so InFlite can be reached, whatever the last thing asked of it came to */ opened?(): void;
  /** the page is on the screen, someone is signed in, and there's a connection */
  wanted(): boolean;
}
export const POLL = 60e3, QUIET = 90e3, OPENING = 10e3;
export function live(d: LiveDeps) {
  let ws: WebSocket | null = null, tries = 0, slow: ReturnType<typeof setTimeout> | undefined, timer: ReturnType<typeof setTimeout> | undefined, poll: ReturnType<typeof setInterval> | undefined, beat: ReturnType<typeof setInterval> | undefined, last = 0;
  const drop = () => { clearInterval(beat); clearTimeout(slow); const w = ws; ws = null; if (w) { w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch { /* never opened */ } } };
  function lost() { drop(); if (!d.wanted()) return; clearTimeout(timer); timer = setTimeout(start, Math.min(60e3, 1000 * 2 ** Math.min(tries++, 6)) * (.5 + Math.random() / 2)); poll ??= setInterval(() => { if (d.wanted()) d.catchUp(); }, POLL); }
  function start() {
    clearTimeout(timer); if (ws || !d.wanted()) return;
    let w: WebSocket; try { w = d.open(); } catch { return lost(); } ws = w; last = Date.now();
    // (one that hangs as it opens never says so either. It's given up on, sooner the first time, and what may have been missed is looked for meanwhile)
    slow = setTimeout(() => { if (!poll && d.wanted()) d.catchUp(); lost(); }, OPENING * Math.min(3, tries + 1));
    w.onopen = () => { clearTimeout(slow); tries = 0; last = Date.now(); clearInterval(poll); poll = undefined; d.opened?.();
      // (the first time too: what's on the screen was asked for before this could hear of a change, this device's own among them)
      d.catchUp();
      // (a network that has gone quietly never says so: ask, and give up on it when nothing comes back)
      beat = setInterval(() => { if (Date.now() - last > QUIET || /* it's closing, which can take a while to be said */ w.readyState > 1) return lost(); try { w.send('ping'); } catch { lost(); } }, QUIET / 3); };
    w.onmessage = (e) => { last = Date.now(); if (typeof e.data !== 'string' || e.data === 'pong') return; try { d.heard(JSON.parse(e.data) as LiveNote); } catch { /* not a note */ } };
    w.onclose = w.onerror = lost;
  }
  return { start, /** closes it until `start` */ stop() { clearTimeout(timer); clearInterval(poll); poll = undefined; drop(); }, get open() { return ws?.readyState === 1; } };
}
