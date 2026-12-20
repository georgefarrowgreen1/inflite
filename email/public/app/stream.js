// Mail's app.js, in parts (public/app/, each brought in by it; one script again once built: tools/build-assets.mjs).
// The stream: its mailboxes, lenses and filters, search's pieces, its rows and their days, swiping a row, and Later's
// times.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, the list, a conversation and its sheets, which every part here is called from.)
import { avatar, dayMs, displayName, fmtListDate, h, icon, locale, setKids, startOfDay } from "./utils.js";
import { els, S, store } from "./state.js";

// ---------------------------------------------------------------------------
// The stream: its title, People or Updates, the views, search
// ---------------------------------------------------------------------------

// The lenses on the one stream: the one you're in is the title, and says its name in the row; the rest are icons
// with a count of what's waiting there
const MAILBOXES = { inbox: "Inbox", sent: "Sent", drafts: "Drafts" };
const outgoing = () => S.lens === "sent" || S.lens === "drafts";
const LENSES = [
  { k: "people", label: "People", icon: "person" },
  { k: "updates", label: "Updates", icon: "news" },
  { k: "later", label: "Later", icon: "clock" },
  { k: "done", label: "Done", icon: "check" },
];
// (in People and Updates, from the title: only these)
const FILTERS = [
  { k: "all", label: "All Mail" },
  { k: "unread", label: "Unread", icon: "envelopeBadge" },
  { k: "flagged", label: "Flagged", icon: "flag" },
  { k: "attachments", label: "With Attachments", icon: "clip" },
];
const lensCount = (k) =>
  k === "people" || k === "updates" ? S.counts[k]?.unread || 0 : k === "later" ? S.counts.snoozed || 0 : k === "flagged" ? S.counts.flagged || 0 : 0;

const listTitle = () =>
  S.query ? "Search" : S.lens[0].toUpperCase() + S.lens.slice(1);

// The dot beside the title, on every tab: one light for how the mailbox stands, the most pressing first. Tapped, it
// says why (and a message that didn't send is sent again).
const DOT = {
  failed: { cls: "red", say: () => `${S.failedSends.length === 1 ? "A message" : `${S.failedSends.length} messages`} didn't send. Tap to try again.` },
  offline: { cls: "grey", say: () => "Offline. Showing what was last loaded." },
  fresh: { cls: "blue", say: () => `${lensCount("people")} unread from people` },
  soon: { cls: "purple", say: () => `${displayName(S.counts.nextLater.from) || "A conversation"} comes back ${fmtWhen(S.counts.nextLater.at)}` },
  flagged: { cls: "orange", say: () => `${S.counts.flagged} flagged to follow up` },
  clear: { cls: "green", say: () => "Caught up. Nothing from people is waiting." },
};

function dotState() {
  if (S.offline || !navigator.onLine) return "offline";
  if (S.failedSends.length) return "failed";
  if (lensCount("people")) return "fresh";
  if (S.counts.nextLater && S.counts.nextLater.at - Date.now() < 3600000) return "soon";
  if (S.counts.flagged) return "flagged";
  return "clear";
}

// What has the focus in a part about to be drawn again, said so its new self can be found (a tab by its key, a button
// by its class and name): so the keyboard and VoiceOver stay where they were as the list's counts refresh
function focusOf(...parts) {
  const a = document.activeElement;
  if (!a || !parts.some((p) => p?.contains(a))) return null;
  return { k: a.dataset?.k, cls: a.className, label: a.getAttribute("aria-label") };
}
function refocus(f, ...parts) {
  if (!f) return;
  for (const p of parts) for (const el of p?.querySelectorAll("button") || [])
    if ((f.k && el.dataset.k === f.k) || (!f.k && el.className === f.cls && el.getAttribute("aria-label") === f.label)) return el.focus({ preventScroll: true });
}

// Search, past its field (parts/search.js: its filters, recent searches, suggestions as you type, a search said in
// words, and one that finds nothing), asked for as search opens, or is touched, and drawn once it's here; till then
// the search is what's typed, as it is with no filters on
const searchPart = () => PARTS.search?.mod;
const fullQuery = () => (searchPart() ? searchPart().fullQuery() : els.searchInput?.value.trim() || "");
const clearFilters = () => searchPart()?.clearFilters();
const sayQuery = (q) => (searchPart() ? searchPart().sayQuery(q) : q);
function emptySearch() {
  if (searchPart()) return searchPart().emptySearch();
  return h("div.empty.content-in.e-search", icon("search"), h("b", "No Results"), `Nothing matches “${S.query}”.`);
}
// (recent searches, kept in this browser: forgotten as you sign out)
const RECENT_KEY = "mail:recent-searches";

function clearSearch() {
  els.searchInput.value = "";
  clearFilters();
  els.searchInput.blur();
  S.searching = false;
  els.listToolbar.classList.remove("searching");
}

// (what the server is asked for, from where you are)
function applyLens() {
  const stream = S.lens === "people" || S.lens === "updates";
  S.view = stream ? S.filter : S.lens;
  S.category = stream ? S.lens : null;
}

// (the list you're in, as the server's asked for it)
const listAsk = () => ({ view: S.view, filter: S.view === "inbox" ? S.filter : undefined, category: S.query || S.view === "trash" ? null : S.category, address: S.address, q: S.query });

function renderFooter() {
  setKids(els.listFooter, S.loadingMore || (S.loading && !S.threads.length) ? h("div.load-more", h("div.spinner")) : null);
}

// What a row shows, so a row whose conversation hasn't changed is kept as it is (with its press state, and any tap
// under way) rather than built again on every refresh
const threadSig = (t) =>
  JSON.stringify([S.lens === "updates", t.date, t.unread, t.starred, t.count, t.snoozeUntil, t.done, t.trashed, t.category, t.subject, t.hasAttachments, t.latest?.snippet, t.people, t.latest?.to, t.latest?.cc]);
const draftSig = (d) => JSON.stringify([d.date, d.subject, d.snippet, d.to]);

// Today, Yesterday, This Week, then months
function dayLabel(ts) {
  const today = startOfDay(Date.now());
  if (ts >= today) return "Today";
  if (ts >= today - dayMs) return "Yesterday";
  if (ts >= today - 6 * dayMs) return "This Week";
  const d = new Date(ts);
  return d.toLocaleDateString(locale, d.getFullYear() === new Date().getFullYear() ? { month: "long" } : { month: "long", year: "numeric" });
}

function swipeHintEl() {
  // (in the words for what you have: a finger swipes; a mouse or trackpad drags, and right-clicks for the rest)
  const mouse = matchMedia("(pointer: fine)").matches && !matchMedia("(any-pointer: coarse)").matches;
  const el = h(
    "div.swipe-hint",
    { role: "listitem" },
    icon("check"),
    h(
      "span",
      mouse
        ? "Drag a conversation right when you've dealt with it, left to bring it back later. Right-click for more."
        : "Swipe right when you've dealt with something, left to bring it back later."
    ),
    h("button", { type: "button", "aria-label": "Dismiss Tip", onclick: () => dismissSwipeHint() }, icon("x"))
  );
  return el;
}

function dismissSwipeHint() {
  if (store.get("swipeHint", false)) return;
  store.set("swipeHint", true);
  const el = els.rows?.querySelector(".swipe-hint");
  el?.parentElement?.removeChild(el);
}

// Who's in a conversation, newest first: one person by full name, several by first names
function peopleLine(t) {
  const ps = t.people || [];
  if (ps.length === 1) return ps[0].me ? "You" : displayName(ps[0]) || "Unknown Sender";
  return ps
    .slice(0, 3)
    .map((p) => (p.me ? "You" : (p.name || p.email || "").split(/[\s@]/)[0]))
    .join(", ") + (ps.length > 3 ? ` +${ps.length - 3}` : "");
}

// What swiping right does here: Done, or back to the Inbox from Done, or out of the Trash
function leadAction(t) {
  if (t.trashed) return { act: "restore", cls: "a-inbox", ic: "inbox", label: "Restore" };
  if (t.done) return { act: "inbox", cls: "a-inbox", ic: "inbox", label: "Inbox" };
  return { act: "done", cls: "a-done", ic: "check", label: "Done" };
}

function draftRowEl(d) {
  const row = h(
    "div.row.draft",
    { role: "button", tabindex: "0", "data-draft": d.id, "aria-label": `Draft. ${d.subject}` },
    h("span.dot"),
    h("span.flag"),
    avatar(d.to[0] || d.from),
    h(
      "div.body",
      h("div.top", h("span.from", h("span.draft-tag", "Draft"), d.to.length ? d.to.map(displayName).join(", ") : "No Recipients"), h("span.date", fmtListDate(d.date), icon("chevronRight"))),
      h("div.subject", d.subject || "(No Subject)"),
      h("div.preview", d.snippet || " ")
    )
  );
  return h(
    "div.row-wrap",
    { role: "listitem", "data-draft": d.id, "data-key": `d:${d.id}`, "data-sig": draftSig(d) },
    h("div.swipe-actions", h("div.side.left"), h("div.side.right")),
    row
  );
}

function markSelectedRow() {
  els.rows.querySelectorAll(".row.selected").forEach((r) => r.classList.remove("selected"));
  if (S.layout === "pad" && S.selectedId) els.rows.querySelector(`.row[data-id="${CSS.escape(S.selectedId)}"]`)?.classList.add("selected");
}

// ---------------------------------------------------------------------------
// Swipe actions on rows
// ---------------------------------------------------------------------------

const LEFT_W = 88;
const rightW = (width) => Math.min(160, width - 52);

function setRowOffset(wrap, x, { animate = false, full = null } = {}) {
  const row = wrap.querySelector(".row");
  const left = wrap.querySelector(".swipe-actions .left");
  const right = wrap.querySelector(".swipe-actions .right");
  const duration = animate ? "var(--ifl-motion-layout, .28s)" : "0s";
  wrap.style.setProperty("--swipe-duration", duration);
  row.style.transform = x ? `translateX(${x}px)` : "";
  left.style.width = `${Math.max(0, x)}px`;
  right.style.width = `${Math.max(0, -x)}px`;
  left.classList.toggle("full", full === "left");
  right.classList.toggle("full", full === "right");
  left.inert = !animate || x <= 0 || full === "left";
  right.inert = !animate || x >= 0 || full === "right";
  wrap.dataset.offset = x;
}

// ---------------------------------------------------------------------------
// Later: out of the stream until a time, then back at the top, unread
// ---------------------------------------------------------------------------

// When something comes back, said briefly: "6:00 pm", "Tomorrow 8:00 am", "Sat 9:00 am", "12 Nov"
function fmtWhen(ts) {
  const d = new Date(ts);
  const time = d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  const today = startOfDay(Date.now());
  if (ts < today + dayMs) return time;
  if (ts < today + 2 * dayMs) return `Tomorrow ${time}`;
  if (ts < today + 7 * dayMs) return `${d.toLocaleDateString(locale, { weekday: "short" })} ${time}`;
  return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

// ---------------------------------------------------------------------------
// Mail's later parts: each a module of its own (public/parts/), loaded the first time it's needed
// ---------------------------------------------------------------------------

// What Mail opens to (signing in, the list, a conversation read, Done and Later) is this file; what's used later comes
// as it's wanted: the compose sheet, the viewer, search's help, Settings and the sheets used now and then, and the
// demo's made-up mail. Each is asked for as this Mail's own, /parts/<name>.js?b=<BUILD>, never another Mail's: Mail's
// Worker turns away a part asked for by a Mail that isn't the one deployed (a new one deployed while this one's open:
// put in then, partFailed), and Mail's service worker keeps each Mail's parts by its build, fetched as it keeps that
// Mail's app.js, so a part opens offline once Mail has opened online (sw.js). Where one's likely soon (the reply once
// a conversation's open, the viewer once there's a picture to see), it's asked for while nothing else is going on, or
// as what opens it is touched, so the tap doesn't wait for it.
const PARTS = {};

export { applyLens, clearSearch, dayLabel, dismissSwipeHint, DOT, dotState, draftRowEl, draftSig, emptySearch, FILTERS,
  fmtWhen, focusOf, fullQuery, leadAction, LEFT_W, lensCount, LENSES, listAsk, listTitle, MAILBOXES, markSelectedRow,
  outgoing, PARTS, peopleLine, RECENT_KEY, refocus, renderFooter, rightW, sayQuery, searchPart, setRowOffset,
  swipeHintEl, threadSig };
