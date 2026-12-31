// What's seen to once it's known who's here (data.ts, state): what a page that went too soon left of somebody else's chats, and how long it's been since InFlite last said
// it's them, for as long as this page stays open. In every tab, however it came to know.
import { unsay } from '@inflite/ui';
import { CHATS, anyFiled, filed, hushed, inHand, lapsed, load, lookAgain, me, online, shut, state } from '../data.ts';
import { at } from '../router.ts';

/** Chats that were left when a page couldn't see to it: only what hadn't been sent stays, sealed, for when they're back. */
async function swept(): Promise<void> {
  try { for (const { name } of await indexedDB.databases()) if (name?.startsWith(CHATS) && name !== CHATS + me.peek()?.account) await (await load.quietly(() => import('../chat/store.ts'))).chatsHere.ended(name.slice(CHATS.length)).catch(() => {}); } catch { /* not every browser can say what there is */ }
}
/** A page that stays open has as long as one that's opened: once InFlite hasn't said for 30 days who's here (packages/client/src/away.ts), what's on it goes too, until it has. What was being typed there, and is
 *  kept nowhere else, isn't lost with it: then the page is only covered (./veil.tsx). */
async function lapse(): Promise<void> {
  if (state.peek() !== 'in' || !await lapsed().catch(() => false)) return; unsay(); const over = inHand() ? await load.quietly(() => import('./veil.tsx')).catch(() => null) : null;
  // (it may have been heard from meanwhile)
  if (!shut() || state.peek() !== 'in') return; if (over) over.veil(); else state.value = 'shut';
}
/** How often it's looked at, how often the clock is while the page is only left open (nothing says that a computer's been asleep), and how often InFlite's asked. In ms. */
const OFTEN = 10 * 60e3, TICK = 20e3, DAY = 864e5; let on = false, last = 0, asked = 0;
/** Whatever's done here, it's looked at when it hasn't been for ten minutes by the clock, or the clock's been put back. */
function look(sure = false): void {
  const now = Date.now(); if (!sure && now >= last && now - last < OFTEN) return; last = now; void lapse();
  // (one that's left in view with a connection asks once a day, as nothing else would, so it's never shut for want of asking)
  if (online.peek() && state.peek() === 'in' && Math.abs(now - asked) >= DAY) { asked = now; void lookAgain(); }
}
export function stillThem(): void {
  // (the page they were signed out on may have gone before it could)
  if (state.peek() === 'out') try { if (localStorage.getItem('inflite:notices')) hushed(); } catch { /* storage is off, so none were on */ }
  void swept();
  // (what was on its way up goes on, and what's kept here is put right)
  if (state.peek() === 'in') {
    if (filed.has('left')) void load.later(() => import('./left-unsent-here.ts')).then((m) => m.othersHere()).catch(() => {});
    if (filed.has('going')) void load.later(() => import('./uploads.ts')).catch(() => {}); if (anyFiled()) void load.later(() => import('./kept-files.ts')).catch(() => {});
  }
  if (on) return; on = true; asked = last = Date.now(); setInterval(look, TICK);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look(true); });
  for (const e of ['focus', 'pageshow', 'online', 'offline', 'pointerdown', 'keydown']) addEventListener(e, () => { look(); }, { capture: true, passive: true }); at.subscribe(() => { look(); });
}
