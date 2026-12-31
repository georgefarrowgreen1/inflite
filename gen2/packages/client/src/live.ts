// The live stream: one WebSocket that says something changed and where, never what; or that someone's typing. While it's down the store looks
// for itself now and then, and once it's back it catches up, since anything may have been missed.
import type { LiveNote } from '@inflite/contract';
export interface LiveDeps {
  open(): WebSocket; /** every note, as it comes. Only `changed` is something to look for: `typing` is all there is to know, and the store hands it to whoever listens (onLive) */ heard(n: LiveNote): void; /** what may have been missed is to be looked for. `open`: there's a stream now, so it's only that */ catchUp(open?: boolean): void;
  /** it's open, so InFlite can be reached, whatever the last thing asked of it came to */ opened?(): void;
  /** the page is on the screen, someone is signed in, and there's a connection */
  wanted(): boolean;
}
/** Something's heard at least this often from a stream that works: an answer to `ping`, if nothing else. */
export const POLL = 60e3, QUIET = 90e3, OPENING = 10e3, SURE = 40e3, PROOF = 2e3;
export function live(d: LiveDeps) {
  let ws: WebSocket | null = null, tries = 0, slow: ReturnType<typeof setTimeout> | undefined, timer: ReturnType<typeof setTimeout> | undefined, poll: ReturnType<typeof setInterval> | undefined, beat: ReturnType<typeof setInterval> | undefined, last = 0;
  /** which stream it is; pings that haven't been answered; and whether it's still to show that it works, after being away. What had come before that proves nothing, so it's an answer to each that does */
  let nth = 0, owed = 0, proof: ReturnType<typeof setTimeout> | undefined, hello: LiveNote | undefined;
  const quiet = () => { const d = Date.now() - last; return d < 0 || d >= SURE; }, ping = () => { try { ws!.send('ping'); owed++; } catch { lost(); } };
  const drop = () => { clearInterval(beat); clearTimeout(slow); clearTimeout(proof); proof = hello = undefined; owed = 0; const w = ws; ws = null; if (w) { w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch { /* never opened */ } } };
  function lost() { drop(); if (!d.wanted()) return; clearTimeout(timer); timer = setTimeout(start, Math.min(60e3, 1000 * 2 ** Math.min(tries++, 6)) * (.5 + Math.random() / 2)); poll ??= setInterval(() => { if (d.wanted()) d.catchUp(); }, POLL); }
  function start() {
    clearTimeout(timer); if (ws || !d.wanted()) return;
    let w: WebSocket; try { w = d.open(); } catch { return lost(); } ws = w; nth++; last = Date.now();
    // (one that hangs as it opens never says so either. It's given up on, sooner the first time, and what may have been missed is looked for meanwhile)
    slow = setTimeout(() => { if (!poll && d.wanted()) d.catchUp(); lost(); }, OPENING * Math.min(3, tries + 1));
    w.onopen = () => { clearTimeout(slow); tries = 0; last = Date.now(); clearInterval(poll); poll = undefined; d.opened?.();
      // (the first time too: what's on the screen was asked for before this could hear of a change, this device's own among them)
      d.catchUp(true);
      // (a network that has gone quietly never says so: ask, and give up on it when nothing comes back)
      beat = setInterval(() => { if (Date.now() - last > QUIET || /* it's closing, which can take a while to be said */ w.readyState > 1) return lost(); ping(); }, QUIET / 3); };
    w.onmessage = (e) => {
      // (after a silence it's been asleep, or something has: what comes first may be from before)
      if (!proof && quiet()) prove(); if (e.data === 'pong' && owed) owed--; last = Date.now(); if (proof && !owed) { clearTimeout(proof); proof = undefined; d.catchUp(true); const n = hello; hello = undefined; if (n) d.heard(n); }
      // (how things stand, said while it's still to show that it works, is only gone by once it has)
      if (typeof e.data !== 'string' || e.data === 'pong') return; try { const n = JSON.parse(e.data) as LiveNote; if (proof && n.t === 'hello') hello = n; else d.heard(n); } catch { /* not a note */ } };
    w.onclose = w.onerror = lost;
  }
  /** Back at the page: a stream that says it's open may not be, so it's asked, and there's a new one if it doesn't answer. */
  function prove() { if (ws?.readyState !== 1) { if (ws && ws.readyState > 1) drop(); return start(); } if (proof) return; proof = setTimeout(() => { drop(); start(); }, PROOF); ping(); }
  return { start, prove, /** the one that's open, while it's sure to be hearing of changes; 0 when it isn't */ alive: () => ws?.readyState === 1 && !proof && !quiet() ? nth : 0, /** closes it until `start` */ stop() { clearTimeout(timer); clearInterval(poll); poll = undefined; drop(); }, get open() { return ws?.readyState === 1; } };
}
