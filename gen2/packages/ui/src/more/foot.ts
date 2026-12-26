// Keeps what's at the foot of the screen there, on an iPhone's Home Screen. iOS can go on saying the page is as short as it was with the keyboard up, once
// it's gone: anything fixed to the foot, and `100dvh`, are then left halfway up until InFlite is closed (WebKit 297779 and 301857). Moving the page by a hair
// has it look again. If it still says the same, `--short` is how much is missing, and ../ui.css moves what's at the foot down by that.
const TALLEST = 'tallest', /** Less than this is a call's bar, or another small thing of the phone's own, and is so. */ SMALL = 40, /** A phone upright: on its side there's no dock. */ WIDE = 700;

/** Whether this is a phone's Home Screen, where nothing of the browser's comes and goes. In a tab the bars do, and the page is right to be shorter. */
export const onHome = () => (navigator as { standalone?: boolean }).standalone === true && Math.min(screen.width, screen.height) < 600;
/** How much is missing, or 0. `room`: how tall the page says it is. `tall`: the tallest it's been at this width. */
export const missing = (room: number, tall: number) => { const n = Math.round(tall - room); return n >= SMALL ? n : 0; };

const typing = () => { const e = document.activeElement; return e instanceof HTMLTextAreaElement || e instanceof HTMLInputElement && !/^(button|checkbox|radio|range|submit|reset|file|color|image)$/.test(e.type) || e instanceof HTMLElement && e.isContentEditable; };
const frame = () => new Promise((r) => requestAnimationFrame(r));

/** Starts looking, for as long as the page is open. */
export function keepFoot() {
  if (!onHome()) return; const root = document.documentElement, probe = document.createElement('div'), tallest = new Map<number, number>(); let timer = 0, turn = 0;
  // (measured as the dock is placed, by something fixed to both ends: what the window says of itself needn't agree with where things are)
  probe.style.cssText = 'position:fixed;inset-block:0;inset-inline-start:0;width:0;visibility:hidden;pointer-events:none'; probe.setAttribute('aria-hidden', 'true'); document.body.appendChild(probe);
  // (kept for this visit, since a new release opens the page again, and it may be short as it does)
  try { for (const [w, h] of JSON.parse(sessionStorage.getItem(TALLEST) ?? '[]') as [number, number][]) tallest.set(w, h); } catch { /* storage is off, or that isn't what's in it */ }
  const put = (n: number) => { if (n) root.style.setProperty('--short', `${n}px`); else root.style.removeProperty('--short'); };
  const room = () => probe.offsetHeight, lacks = () => { const w = innerWidth, h = room(), had = tallest.get(w) ?? 0; if (h > had) { tallest.set(w, h); try { sessionStorage.setItem(TALLEST, JSON.stringify([...tallest])); } catch { /* the same */ } } return w < WIDE ? missing(h, Math.max(h, had)) : 0; };
  async function look() {
    const mine = ++turn; if (typing() || (globalThis.visualViewport?.scale ?? 1) !== 1) return put(0); if (!lacks()) return put(0); if (root.style.getPropertyValue('--short')) return put(lacks());
    // (a page with nothing to scroll can't be moved, so it's a little longer for as long as that takes)
    const y = scrollY, was = document.body.style.minHeight; document.body.style.minHeight = `${root.scrollHeight + 4}px`; scrollTo(scrollX, y + 1); await frame(); await frame(); scrollTo(scrollX, y); document.body.style.minHeight = was; await frame(); await frame();
    if (mine === turn) later(150, () => { put(typing() ? 0 : lacks()); });
  }
  const later = (ms: number, f: () => void) => { clearTimeout(timer); timer = window.setTimeout(f, ms); }, soon = () => later(300, () => void look());
  // (the keyboard takes about a third of a second to go, and says so in one of these or none)
  addEventListener('focusin', () => { if (typing()) put(0); }); addEventListener('focusout', soon); addEventListener('resize', soon); addEventListener('pageshow', soon); document.addEventListener('visibilitychange', soon); globalThis.visualViewport?.addEventListener('resize', soon); soon();
}
