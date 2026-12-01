// InFlite's toast (One roof, spec §3.9): the shared block's look (.ifm-note.ifl-toast), above the tab bar, one at a time
// (IFL's own toast, used by IFL.hub.sent, is let go first, so the two never stack), read out through the one aria-live
// region the shared block keeps (.ifm-say), never a second one: the shared block (in app.js, a module, so it runs with
// the body there) puts it in the page before anything can toast; a page without it gets the toast seen, not read out.
// 3.6 s; with an action { label, run } 6 s or until it's tapped; the timer waits while the toast is hovered or has the
// focus. Any action offered here is reachable elsewhere on the screen too (WCAG 2.2.1). text always through
// textContent; app scopes the accent to the toast.
// A dialog can provide its own live region while the page behind it is inert.
// toast(text, { action: { label, run }, app, duration, announceTo, announcement }) → { close() }
import { el } from "./ui.js";
let cur = null;
export function toast(text, { action = null, app = null, onClose = null, duration, announceTo, announcement = text } = {}) {
  const d = document;
  cur?.gone();
  for (const t of d.querySelectorAll(".ifl-toast")) t.remove();
  const say = () => announceTo?.() || d.querySelector(".ifm-say");
  const b = el("b", { text: String(text ?? "") });
  const t = el("div", { class: "ifm-note ifl-toast" + (action ? " has-act" : ""), role: "region", "aria-label": "Notification", data: { app } }, el("span", { class: "ifm-note-tx" }, b));
  if (action) {
    t.append(el("button", { type: "button", class: "ifl-toast-act", text: action.label, on: { click: () => {
      if (cur?.t !== t) return;
      gone();
      action.run?.();
    } } }));
  }
  d.body.append(t);
  let left = duration ?? (action ? 6000 : 3600), at = 0, timer = 0, held = 0;
  const run = () => { if (held) return; at = Date.now(); timer = setTimeout(gone, left); };
  const hold = () => { if (!held++) { clearTimeout(timer); left = Math.max(800, left - (Date.now() - at)); } };
  const free = () => { if (held && !--held) run(); };
  t.addEventListener("mouseenter", hold); t.addEventListener("mouseleave", free);
  t.addEventListener("focusin", hold); t.addEventListener("focusout", free);
  function gone() {
    clearTimeout(timer);
    if (cur?.t !== t) return;
    cur = null;
    t.inert = true;
    onClose?.();
    t.classList.remove("on");
    const region = say();
    if (region && region.textContent === announcement) region.textContent = "";
    setTimeout(() => t.remove(), 400);
  }
  cur = { t, gone };
  const region = say();
  if (region) region.textContent = "";
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (cur?.t !== t) return;
    t.classList.add("on");
    const live = say();
    if (live) live.textContent = announcement;
  }));
  run();
  return { close: () => { if (cur?.t === t) gone(); } };
}
