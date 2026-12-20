// Mail's app.js, in parts (public/app/, each brought in by it; one script again once built: tools/build-assets.mjs).
// Mail inside InFlite's window: what it says to the hub and hears from it, and a draft handed in.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, the list, a conversation and its sheets, which every part here is called from.)
import { EMBED } from "./state.js";

// (the hub: this site's own address, Mail's with its email. taken off (email.inflite.ai → inflite.ai), or the staging
// hub beside it (next.inflite.ai), the two Mail's Worker lets frame its page, HUB_ORIGIN)
const SITE = location.origin.replace("//email.", "//");
const HUBS = [SITE, SITE.replace("//", "//next."), SITE.replace("//", "//os.")];
// (which of the two holds the frame: as the browser says, when it's one of them (location.ancestorOrigins, Safari's and
// Chromium's); else the one that answers the hello. Until it has, nothing but the hello is said)
let HUB = (() => {
  try {
    const at = location.ancestorOrigins?.[0];
    return HUBS.includes(at) ? at : null;
  } catch {
    return null;
  }
})();
let hubHeard = false;

// A word to the hub (only in the frame, only once the hub has answered, and only to its address: anywhere else it goes
// nowhere). → whether it was said
function toHub(msg) {
  if (!EMBED || !hubHeard || !HUB) return false;
  try {
    window.parent.postMessage(msg, HUB);
    return true;
  } catch {
    return false;
  }
}

// The hello, to the hub's address, or to each of the two while it isn't known (one not holding the frame never gets
// it: the browser drops a message for another address)
function helloHub() {
  for (const at of HUB ? [HUB] : HUBS)
    try {
      window.parent.postMessage({ ifl: "hello", v: 1 }, at);
    } catch {}
}

// The hub's word, heard only from the window holding the frame, at the hub's address: its answer to hello, which fixes
// the hub as that address. → taken
function fromHub(e) {
  if (!EMBED || e.source !== window.parent || !HUBS.includes(e.origin) || (HUB && e.origin !== HUB)) return false;
  const d = e.data;
  if (!d || typeof d !== "object" || d.ifl !== "hello" || d.v !== 1) return false;
  HUB = e.origin;
  hubHeard = true;
  return true;
}

if (EMBED) {
  document.documentElement.classList.add("embed");
  addEventListener("message", fromHub);
  helloHub();
}

// What InFlite's Mail was writing when Mail's switch was turned off (One roof stage 4, §8): Mail's API answers no InFlite
// address from then on, so it couldn't be saved from there, and the hub's page that frames Mail hands it in from what
// InFlite's Mail keeps on the phone (its words, never files). Heard only from the window holding the frame, at the hub's
// address, once the hub has answered the hello; saved here as a draft (over the one it was, its files kept as Mail has
// them). Acknowledgement carries the owner and copy time so the hub can clear that copy.
function unsentDraft(d) {
  if (!d || typeof d !== "object") return null;
  const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
  const list = (l) => (Array.isArray(l) ? l : []).filter((p) => p && typeof p.email === "string" && p.email).slice(0, 100).map((p) => ({ name: str(p.name, 200), email: p.email.slice(0, 320) }));
  const refs = Array.isArray(d.references) ? d.references.filter((r) => typeof r === "string").join(" ") : d.references;
  const draft = { from: str(d.from, 320), to: list(d.to), cc: list(d.cc), bcc: list(d.bcc), subject: str(d.subject, 998), text: str(d.text, 200000),
    inReplyTo: str(d.inReplyTo, 998) || null, references: str(refs, 8000) || null, attachments: [] };
  if (!draft.subject && !draft.text.trim() && !draft.to.length && !draft.cc.length && !draft.bcc.length) return null;
  if (typeof d.draftId === "string" && /^[\w-]{1,64}$/.test(d.draftId)) Object.assign(draft, { id: d.draftId, keepAttachments: true,
    draftRevision: typeof d.draftRevision === "string" && /^[\w-]{1,64}$/.test(d.draftRevision) ? d.draftRevision : undefined });
  const q = d.quote;
  if (q && typeof q === "object" && typeof q.of === "string" && /^[\w-]{1,64}$/.test(q.of)) draft.quote = { of: q.of, mode: str(q.mode, 20) || "reply" };
  return draft;
}
const handedIn = new Set();

export { handedIn, HUB, hubHeard, toHub, unsentDraft };
