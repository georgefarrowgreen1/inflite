// Mail's app.js, in parts (public/app/, each brought in by it; one script again once built: tools/build-assets.mjs).
// Acting on a conversation, and a conversation itself: its messages' bodies, quotes, the mail's own HTML made safe to
// show, and attachments.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, the list, a conversation and its sheets, which every part here is called from.)
import { h, icon } from "./utils.js";
import { EMBED, S } from "./state.js";

// ---------------------------------------------------------------------------
// Acting on a conversation (at once on screen, then on the server)
// ---------------------------------------------------------------------------

const PATCH = {
  done: { done: true, snoozeUntil: null },
  inbox: { done: false },
  read: { unread: 0 },
  unread: { unread: 1 },
  flag: { starred: true },
  unflag: { starred: false },
  trash: { trashed: true, snoozeUntil: null },
  restore: { trashed: false },
  unsnooze: { snoozeUntil: null },
};

// Whether a conversation still belongs in the list being shown
function inView(t) {
  if (S.view === "inbox" && (t.done || t.snoozeUntil)) return false;
  if (S.query) return !t.trashed;
  if (S.view === "trash") return t.trashed;
  if (t.trashed) return false;
  if (S.category && t.category !== S.category) return false;
  switch (S.view === "inbox" ? S.filter : S.view) {
    case "all":
      return !t.done && !t.snoozeUntil;
    case "unread":
      return t.unread > 0 && !t.done && !t.snoozeUntil;
    case "flagged":
      return t.starred;
    case "attachments":
      return t.hasAttachments;
    case "done":
      return t.done;
    case "later":
      return !!t.snoozeUntil;
  }
  return true;
}

// A change shown here before Mail has it. A list that was asked for before Mail had it, landing meanwhile, would undo
// it on the screen (a conversation swiped away coming back), so one that lands then is asked for again once Mail has
// the change (loadList)
function editing() {
  S.edits++;
  S.acting++;
}

function updateBadge() {
  const n = S.counts.inbox?.unread || 0;
  document.title = n ? `Mail (${n})` : "Mail";
  // (not from the hub's frame: the icon's badge there is InFlite's, counted by its own worker)
  if (EMBED) return;
  try {
    if (navigator.setAppBadge) n ? navigator.setAppBadge(n) : navigator.clearAppBadge();
  } catch {}
}

// ---------------------------------------------------------------------------
// A conversation: every message in it, newest first; the newest (and any unread) open
// ---------------------------------------------------------------------------

// (each asked for once at a time, however many want it)
const bodyLoads = new Map();

// what couldn't load, said where it would have been, with a way to try again
const loadFailed = (said, again) => h("div.load-failed", h("p", said), h("button.chip", { type: "button", onclick: again }, "Try Again"));

// The replies typed at the foot, one for each conversation, kept on this device as the compose sheet's message is: so
// switching apps (iOS may close Mail meanwhile) or an update loses none of them. A fortnight at most, as that is; each
// change written as it's made
const QR_KEY = "mail:replies";

// Quoted replies ("On … wrote:" and what follows) are folded away behind a button, as in Mail.
function quoteToggle(onToggle) {
  let shown = false;
  const btn = h(
    "button.quote-toggle",
    {
      type: "button",
      "aria-expanded": "false",
      onclick: () => {
        shown = !shown;
        btn.setAttribute("aria-expanded", String(shown));
        btn.lastChild.textContent = shown ? "Hide Quoted Text" : "Show Quoted Text";
        onToggle(shown);
      },
    },
    icon("more"),
    h("span", "Show Quoted Text")
  );
  return btn;
}

const ATTRIBUTION = /^(on\b.+\bwrote:|-{2,}\s*original message\s*-{2,}|le .+ a écrit\s*:|am .+ schrieb .+:)\s*$/i;

// Designed emails (their own backgrounds) keep a white card; plain ones take the app's own colours, dark mode too.
const DESIGNED = /\bbgcolor\s*=|background(-color|-image)?\s*:|<(table|td|body)[^>]*\sbackground\s*=/i;

// The email's own HTML, parsed (inert: nothing loads) rather than matched, so a tag hidden inside another can't come
// back once the outer one's taken out: no scripts, and no link, meta or base (a preconnect or a base would reach the
// sender with Remote Images off). Its styles kept; its body's attributes carried over by the frame's own parser.
function cleanMail(html) {
  const d = new DOMParser().parseFromString(html, "text/html");
  d.querySelectorAll("script, link, meta, base, noscript").forEach((e) => e.remove());
  return [...d.head.querySelectorAll("style")].map((e) => e.outerHTML).join("") + d.body.outerHTML;
}

// Marks the quoted part of an HTML reply (Apple Mail, Gmail, Outlook) so it can be folded. → whether there was one
function foldQuotes(d) {
  if (!d?.body) return false;
  const marked = [];
  const mark = (el) => {
    el.classList.add("inflite-q");
    marked.push(el);
  };
  const candidates = [...d.querySelectorAll('blockquote[type="cite"], .gmail_quote, blockquote')];
  for (const el of candidates) if (!el.parentElement?.closest('blockquote, .gmail_quote, .inflite-q')) mark(el);
  // Outlook: everything from its reply header on
  const ol = d.querySelector('#divRplyFwdMsg, [id^="divRplyFwdMsg"], #appendonsend');
  if (ol) for (let el = ol; el; el = el.nextElementSibling) mark(el);
  // An "On … wrote:" line just before a quote
  for (const el of marked.slice()) {
    const prev = el.previousElementSibling;
    if (prev && !prev.classList.contains("inflite-q") && ATTRIBUTION.test((prev.textContent || "").trim())) mark(prev);
  }
  if (!marked.length) return false;
  // Never fold away the whole message (a forward, say).
  if (!(d.body.innerText || "").trim()) {
    marked.forEach((el) => el.classList.remove("inflite-q"));
    return false;
  }
  return true;
}

// A message's files: its pictures as a gallery, the rest as cards; a picture, PDF or video opens in the viewer
const kindOf = (a) =>
  /^image\/(png|jpe?g|gif|webp|avif|heic|heif|bmp|svg\+xml)$/i.test(a.type || "")
    ? "image"
    : /^application\/pdf$/i.test(a.type || "") || /\.pdf$/i.test(a.filename || "")
      ? "pdf"
      : /^video\/(mp4|quicktime|webm|x-m4v)$/i.test(a.type || "")
        ? "video"
        : null;
const downloadUrl = (url) => (url.startsWith("/api/") && !url.includes("?") ? `${url}?download` : url);
const extOf = (name) => (/\.([a-z0-9]{1,5})$/i.exec(name || "")?.[1] || "").toUpperCase();

export { ATTRIBUTION, bodyLoads, cleanMail, DESIGNED, downloadUrl, editing, extOf, foldQuotes, inView, kindOf,
  loadFailed, PATCH, QR_KEY, quoteToggle, updateBadge };
