// Mail's app.js, in parts (public/app/, each brought in by it; one script again once built: tools/build-assets.mjs).
// Menus, toasts and keys: what was used last, the layout's moves and Back, the skeleton's buttons and the sky, and
// where focus goes as rows come and go.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, the list, a conversation and its sheets, which every part here is called from.)
import { h, hist, icon } from "./utils.js";
import { els, EMBED, S } from "./state.js";

// Allow more time for Undo with a keyboard, VoiceOver or Switch Control.
let byKeys = false, pointedAt = 0;
addEventListener("pointerdown", (e) => e.isTrusted && ((byKeys = false), (pointedAt = Date.now())), true);
addEventListener("keydown", (e) => e.isTrusted && !["Shift", "Control", "Alt", "Meta"].includes(e.key) && (byKeys = true), true);
addEventListener("click", (e) => e.isTrusted && (e.detail === 0 || Date.now() - pointedAt > 1500) && (byKeys = true), true);
const undoFor = () => (byKeys ? 10000 : 4000);

let movingTimer;
function setPositions() {
  if (!els.list) return;
  // Keep sliding panes opaque.
  if (S.layout === "phone" && els.list?.dataset.pos && els.detail.dataset.pos !== (S.depth ? "current" : "ahead")) {
    document.body.classList.add("moving");
    clearTimeout(movingTimer);
    movingTimer = setTimeout(() => document.body.classList.remove("moving"), 560);
  }
  [els.list, els.detail].forEach((p, i) => {
    if (S.layout !== "phone") {
      p.removeAttribute("data-pos");
      p.inert = false;
      return;
    }
    p.dataset.pos = i < S.depth ? "behind" : i === S.depth ? "current" : "ahead";
    document.body.classList.toggle("deep", S.depth > 0);
    p.inert = i !== S.depth;
  });
}

function pushDepth(depth) {
  if (S.layout !== "phone") return;
  S.depth = depth;
  hist("pushState", { depth });
  setPositions();
}

function goBack() {
  if (S.layout !== "phone") return;
  if ((history.state?.depth ?? 0) > 0 && history.state.depth === S.depth) history.back();
  else {
    S.depth = Math.max(0, S.depth - 1);
    setPositions();
    if (S.depth === 0) focusRow(S.selectedId);
  }
}

// (back in the list: on the row that was open, for keyboards and VoiceOver)
function focusRow(id) {
  if (!id) return;
  setTimeout(() => {
    if (!S.depth && document.activeElement === document.body)
      els.rows?.querySelector(`.row[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }, 60);
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function gbtn(name, label, onclick, extra = {}) {
  return h("button.gbtn.glass", { "aria-label": label, title: label, onclick, ...extra }, icon(name));
}

// The site's sky (styles in app.css), once, behind the app and the sign-in card alike
// (its canvas is in the page, for InFlite's orbs: wallpaper/wallpaper.js paints them, as behind Fitness. In the hub's
// frame the hub's own orbs are behind, so none here)
function ensureSky() {
  if (document.querySelector(".sky")) return;
  document.body.prepend(h("div.sky", { "aria-hidden": "true" }));
}
if (EMBED) document.querySelector(".sky > canvas")?.remove();

// (the row a key or its menu acted on, drawn again or gone from the list: the focus kept on it, or moved on to the next
// (the one before, if it was the last), or to the list once there's none, so the keys and VoiceOver carry on from there
// rather than falling back to the conversation that's open, or to nothing. Its ring shown again only if it had one, so
// a pointer sees none appear)
function keepRowFocus(row) {
  const place = rowPlace(row);
  const back = () => {
    const a = document.activeElement;
    // (or left where a tap elsewhere put it, closing the row's menu say, while the row's still there)
    if ((a && a !== document.body && a !== row) || !rowGone(row)) return;
    focusPlace(place);
  };
  setTimeout(back, 0);
  setTimeout(back, 450);
}
// (where a row is in the list, so the focus can be put back on its new self, or the one in its place: each row by what
// it's for, a conversation or a draft; and whether what had the focus showed its ring)
function rowPlace(row, had = row) {
  const of = (r) => (r.dataset.id ? `.row[data-id="${CSS.escape(r.dataset.id)}"]` : `.row[data-draft="${CSS.escape(r.dataset.draft || "")}"]`);
  const rows = [...els.rows.querySelectorAll(".row")].map(of);
  return { rows, i: rows.indexOf(of(row)), ring: had.matches(":focus-visible") };
}
// (a row on its way out, folding away, counted as gone: so a second key at once acts on the next, not on it again)
function rowGone(r) {
  return !r.isConnected || !!r.closest(".removing");
}
function focusPlace({ rows, i, ring }) {
  const r = [rows[i], rows[i + 1], rows[i - 1]].map((s) => s && els.rows?.querySelector(s)).find((x) => x && !rowGone(x));
  if (r) return r.focus({ preventScroll: true, focusVisible: ring });
  // (the list can have the focus only till it's moved on from)
  if (!els.rows?.isConnected) return;
  els.rows.tabIndex = -1;
  els.rows.addEventListener("blur", () => els.rows.removeAttribute("tabindex"), { once: true });
  els.rows.focus({ preventScroll: true, focusVisible: ring });
}

export { ensureSky, focusPlace, focusRow, gbtn, goBack, keepRowFocus, pushDepth, rowPlace, setPositions, undoFor };
