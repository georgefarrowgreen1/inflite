// Mail's app.js, in parts (public/app/, each brought in by it; one script again once built: tools/build-assets.mjs).
// Where Mail is (inside InFlite's window, the demo), whose mail it is, its state (S) and its elements (els).
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, the list, a conversation and its sheets, which every part here is called from.)
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(`inflite:${k}`);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`inflite:${k}`, JSON.stringify(v));
    } catch {}
  },
};
// Mail in InFlite's window (Today First): framed by the hub's /mail/ page (inflite.ai/mail/, or the staging hub's,
// next.inflite.ai/mail/; its frame named ifl-mail), Mail stays at its own address, so its mail never shares the hub's
// origin. In the frame (html.embed): a hello to the hub as Mail opens (it answers the same, and from then on it's the
// hub Mail speaks to); the hub's bar keeps Back to Apps over Mail the whole time, so nothing's in your photo's place;
// Sign In keeps its word in this tab as ever and asks the hub to make the trip to the sign-in page (the code comes back
// into the frame's address), or, with no hub answering, opens Mail on its own to sign in there; and nothing that's the
// window's own: no notification asked for, no badge on the icon, no fitting to the Home Screen. Messages go to the
// hub's address alone, and are heard only from the window holding the frame, at that address. (Anywhere else, at its
// own address, Mail is exactly as it was.)
const EMBED = (() => {
  try {
    return window.parent !== window && window.name === "ifl-mail";
  } catch {
    return false;
  }
})();

const DEMO = !!window.INFLITE_DEMO || new URLSearchParams(location.search).has("demo");
const MAIL_OWNER = "mail:journal-owner";
const draftKey = (kind, owner) => `${kind}:v1:${owner}`;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const S = {
  me: null,
  counts: {},
  // (where you are: a lens, and whether only unread mail shows; the view and category the server is asked for follow)
  lens: "people",
  filter: "all",
  failedSends: [],
  offline: false,
  // (the list that couldn't be loaded: said in its place, with Try Again)
  listErr: null,
  // (when what's being read was last scrolled or touched, in its frames too: the updater waits for a quiet minute)
  readAt: 0,
  view: "all",
  pushOn: false,
  category: "people",
  address: null,
  query: "",
  threads: [],
  drafts: [],
  hasMore: false,
  nextBefore: null,
  loading: false,
  loadingMore: false,
  searching: false,
  selectedId: null,
  thread: null,
  bodies: new Map(),
  expanded: new Set(),
  depth: 0,
  updatedAt: 0,
  layout: "phone",
  remoteImages: store.get("remoteImages", false),
  listToken: 0,
  // (changes made here, and those Mail doesn't have yet: editing)
  edits: 0,
  acting: 0,
  listAgain: false,
  detailToken: 0,
  swiping: false,
  newIds: new Set(),
  // (the conversation that's open, acted on from its page on a phone, while it goes back to the list)
  leaving: null,
};

const els = {};

export { DEMO, draftKey, els, EMBED, MAIL_OWNER, S, store };
