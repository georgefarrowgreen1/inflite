/* Mail: inflite's Liquid Glass mail client for iPhone and iPad. */
// (A module, in parts: public/app/, and InFlite's menu, public/shared/menu.js; built into one script, tools/build-assets.mjs.)
import { IFL } from "./shared/menu.js";
import { attName, avatar, dayMs, debounce, displayName, EMAIL_RE, escapeHtml, fmtListDate, fmtLongDate, fmtSize, h,
  hist, htmlToText, icon, linkify, locale, mailtoDraft, parseAddress, setKids, textToHtml, wait } from "./app/utils.js";
import { DEMO, draftKey, els, EMBED, MAIL_OWNER, S, store } from "./app/state.js";
import { handedIn, HUB, hubHeard, toHub, unsentDraft } from "./app/hub.js";
import { ApiError, isDark, STANDALONE, THEME_COLOR, upload, viewH } from "./app/api.js";
import { ensureSky, focusPlace, focusRow, gbtn, goBack, keepRowFocus, pushDepth, rowPlace, setPositions, undoFor } from "./app/ui.js";
import { ADDR_COLORS, addrColor, PUSH_OK, sigFor } from "./app/settings.js";
import { applyLens, clearSearch, dayLabel, dismissSwipeHint, DOT, dotState, draftRowEl, draftSig, emptySearch, FILTERS,
  fmtWhen, focusOf, fullQuery, leadAction, LEFT_W, lensCount, LENSES, listAsk, listTitle, MAILBOXES, markSelectedRow,
  outgoing, PARTS, peopleLine, RECENT_KEY, refocus, renderFooter, rightW, sayQuery, searchPart, setRowOffset,
  swipeHintEl, threadSig } from "./app/stream.js";
import { ATTRIBUTION, bodyLoads, cleanMail, DESIGNED, downloadUrl, editing, extOf, foldQuotes, inView, kindOf,
  loadFailed, PATCH, QR_KEY, quoteToggle, updateBadge } from "./app/conversation.js";
import { dataBlob, mine, pendingSends, replyDraft, UNSENT } from "./app/compose.js";
import { b64url, flightScene, GATE, MAIL_PAGE, VERIFIER_KEY } from "./app/login.js";

// ---------------------------------------------------------------------------
// API (real backend or in-memory demo)
// ---------------------------------------------------------------------------

// Mail's build, shown in the profile menu (raised with each release)
const BUILD = "2.34.1";
// (what's new in it, said once it's in)
const NEWS = "In InFlite, Mail has one Inbox for every address, with People and Updates under it, and Later, Done, Sent and Trash as tabs beside it. Drafts sit under Sent, and previews no longer show a sender’s stylesheet.";
function fromHubUnsent(e) {
  if (!EMBED || !hubHeard || e.source !== window.parent || e.origin !== HUB) return false;
  const d = e.data;
  if (!d || typeof d !== "object" || d.ifl !== "unsent" || d.v !== 2 || !Number.isFinite(d.at) || typeof d.owner !== "string" || !d.owner || d.owner.length > 128) return false;
  const draft = unsentDraft(d.draft), { at, owner } = d, key = `${owner}:${at}`;
  if (!draft || handedIn.has(key)) return false;
  handedIn.add(key);
  api.session().then((session) => {
    if (session?.access !== "ok" || session.user?.id !== owner) throw new Error("Confirm it’s you to use Mail.");
    return api.saveDraft({ ...draft, accountOwner: owner });
  }).then(() => {
    toHub({ ifl: "unsent", v: 2, owner, at, saved: true });
    try {
      toast("Draft Saved", { icon: "drafts" });
      if (S.me) {
        refreshCounts();
        loadList({ quiet: true });
      }
    } catch {}
  }, (error) => {
    handedIn.delete(key);
    if (error?.status === 409) toast(`${error.message} Your edits are kept on this device.`, { error: true });
  });
  return true;
}
if (EMBED) addEventListener("message", fromHubUnsent);

// (opened from the account's Notifications page to turn them on here: #notify, asked once Mail's open; never in the
// hub's frame, where InFlite's own notifications are the window's)
let ASK_NOTIFY = IFL.wantsAllow() && !EMBED;
let mailOwner = null, mailJournalOpen = false;
function currentMailOwner() {
  if (!mailJournalOpen) return null;
  try {
    const last = localStorage.getItem(MAIL_OWNER);
    if (last && last !== mailOwner) return null;
  } catch {}
  return mailOwner;
}
const canUseDrafts = () => DEMO || !!currentMailOwner();
addEventListener("storage", ({ key, newValue }) => {
  if (key === MAIL_OWNER && mailJournalOpen && newValue !== mailOwner) onSignedOut("signin");
});

function realApi() {
  async function req(method, path, body, opts = {}) {
    const headers = {
      "X-Inflite": "1",
      ...(STANDALONE && { "X-Home-Screen": "1" }),
      ...(body !== undefined && { "Content-Type": "application/json" }),
    };
    const text = body !== undefined ? JSON.stringify(body) : undefined;
    // (kept going as the page goes only if it's small enough for the browser to: 64 KB at most)
    const keepalive = !!opts.keepalive && (text || "").length < 64000 && new Blob([text || ""]).size < 64000;
    // (given up on after 20 seconds, so a request that hangs can't leave the list, or the page, waiting for ever; an
    // upload, once it stops moving)
    const res = await (opts.upload && !keepalive
      ? upload(method, path, headers, text)
      : fetch(path, {
          method,
          signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(20000) : undefined,
          credentials: "same-origin",
          keepalive,
          headers,
          body: text,
        })
    ).catch(() => {
      throw new ApiError(0, navigator.onLine === false ? "You’re offline." : "Couldn’t reach Mail. Try again in a moment.");
    });
    let data = null;
    try {
      data = await res.json();
    } catch {}
    if (!res.ok) {
      if (res.status === 401 && data?.access) onSignedOut(data.access);
      throw new ApiError(res.status, data?.error || `Request failed (${res.status})`);
    }
    return data;
  }
  const qs = (o) =>
    new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false)).toString();
  const writeDraft = (path, body, opts) => {
    const accountOwner = body.accountOwner || currentMailOwner();
    if (!accountOwner) return Promise.reject(new ApiError(401, "Confirm it’s you to use Mail."));
    return req("POST", path, { ...body, accountOwner }, { ...opts, upload: true });
  };
  return {
    session: () => req("GET", "/api/session"),
    handback: (code, verifier) => req("POST", "/api/auth/handback", { code, verifier }),
    logout: () => req("POST", "/api/logout", {}),
    me: () => req("GET", "/api/me"),
    version: () => req("GET", "/api/version"),
    counts: () => req("GET", "/api/counts"),
    threads: ({ view, filter, category, address, q, before }) => q || address
      ? req("POST", "/api/threads/search", { view, filter, category, address, q, before })
      : req("GET", `/api/threads?${qs({ view, filter, category, before })}`),
    // (how many conversations a search finds: { count })
    count: (q) => req("POST", "/api/threads/search", { view: "all", q, count: 1 }),
    thread: (id) => req("GET", `/api/threads/${id}`),
    threadAction: (id, body) => req("POST", `/api/threads/${id}`, body),
    threadBatch: (body) => req("POST", "/api/threads/batch", body),
    emptyTrash: () => req("POST", "/api/trash/empty", {}),
    pushKey: () => req("GET", "/api/push/key"),
    unsubInfo: (id) => req("GET", `/api/unsubscribe/${id}`),
    unsubscribe: (id) => req("POST", `/api/unsubscribe/${id}`, {}),
    pushSubscribe: (sub) => req("POST", "/api/push/subscribe", sub),
    pushUnsubscribe: (endpoint) => req("POST", "/api/push/unsubscribe", { endpoint }),
    message: (id) => req("GET", `/api/messages/${id}`),
    remove: (id) => req("DELETE", `/api/messages/${id}`),
    contacts: (q) => req("POST", "/api/contacts/find", { q }),
    send: (payload, opts) => writeDraft("/api/send", payload, opts),
    // (which of these, by the outbox's names for them, went after all: { sent })
    sent: (keys) => req("GET", `/api/sends?${qs({ keys: keys.join(",") })}`),
    saveDraft: (draft) => writeDraft("/api/drafts", draft),
    rawUrl: (id) => `/api/messages/${id}/raw`,
    settings: () => req("GET", "/api/settings"),
    saveSettings: (patch) => req("PATCH", "/api/settings", patch),
    spot: (id, body) => req("POST", `/api/spots/${encodeURIComponent(id)}`, body),
    checkAddress: (local) => req("POST", "/api/addresses/check", { local }),
    createAddress: (body) => req("POST", "/api/addresses", body),
    updateAddress: (email, patch) => req("PATCH", `/api/addresses/${encodeURIComponent(email)}`, patch),
    deleteAddress: (email) => req("DELETE", `/api/addresses/${encodeURIComponent(email)}`),
  };
}

// (the demo's, made up in memory, put in as it opens: start(), parts/demo.js)
const api = DEMO ? {} : realApi();
function lookOf(v) {
  v = v === "light" || v === "dark" ? v : "auto";
  const root = document.documentElement;
  if (root.dataset.theme === (v === "auto" ? undefined : v)) return;
  if (v === "auto") delete root.dataset.theme;
  else root.dataset.theme = v;
  try {
    localStorage.setItem("mail:appearance", v);
  } catch {}
  for (const m of document.querySelectorAll('meta[name="theme-color"]'))
    m.setAttribute("content", v === "auto" ? THEME_COLOR[m.media.includes("dark") ? "dark" : "light"] : THEME_COLOR[v]);
  // (email bodies are drawn for one look or the other)
  if (S.thread) renderDetail({ keepScroll: true });
}
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
  if (!document.documentElement.dataset.theme && S.thread) renderDetail({ keepScroll: true });
});

// ---------------------------------------------------------------------------
// Menus & toasts
// ---------------------------------------------------------------------------

let menuState = null;

// A tap outside a menu closes it; on what opened it, it closes it too, rather than closing and opening it again
function closeFromLayer(e) {
  const opener = menuState?.opener;
  const r = opener?.isConnected && opener.getBoundingClientRect();
  if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
    const swallow = (ev) => (ev.preventDefault(), ev.stopImmediatePropagation());
    opener.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => opener.removeEventListener("click", swallow, { capture: true }), 600);
  }
  closeMenu();
}

function showMenu(anchor, items, { title, dropdown } = {}) {
  closeMenu(true);
  const layer = h("div.menu-layer");
  const menu = h(
    "div.menu",
    { role: "menu", class: dropdown ? "dropdown" : null },
    title && h("div.menu-title", title),
    items.filter(Boolean).map((it) =>
      it === "-"
        ? h("div.menu-sep")
        : h(
            "button.menu-item",
            {
              role: "menuitem",
              class: [it.destructive && "destructive", it.checked && "checked"].filter(Boolean).join(" ") || null,
              disabled: it.disabled,
              onclick: () => {
                closeMenu();
                it.action?.();
              },
            },
            it.checked !== undefined && icon("check", "check"),
            it.dot && h("span.m-dot", { style: { background: it.dot } }),
            h("span.lbl", it.sub ? [h("span", it.label), h("small.m-sub", it.sub)] : it.label),
            it.hint && h("span.hint", it.hint),
            it.icon && icon(it.icon)
          )
    )
  );
  layer.addEventListener("pointerdown", (e) => {
    if (e.target === layer) closeFromLayer(e);
  });
  layer.append(menu);
  document.body.append(layer);

  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  const vw = window.innerWidth;
  const vh = viewH();
  const below = r.bottom + 8 + mh < vh - 12 || r.top < vh / 2;
  let top = below ? r.bottom + 8 : r.top - 8 - mh;
  top = Math.max(12, Math.min(top, vh - mh - 12));
  let left = r.left + r.width / 2 < vw / 2 ? r.left : r.right - mw;
  left = Math.max(12, Math.min(left, vw - mw - 12));
  Object.assign(menu.style, { top: `${top}px`, left: `${left}px` });
  // (a drop-down unfolds from the edge nearest what opened it; other menus grow from it)
  menu.style.transformOrigin = dropdown ? `${r.left + r.width / 2 - left}px ${below ? "0" : "100%"}` : `${r.left + r.width / 2 - left}px ${r.top + r.height / 2 - top}px`;
  anchor.classList.add("menu-open");
  anchor.setAttribute("aria-expanded", "true");
  requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add("open")));
  // (never a destructive choice first, so Return can't delete anything by accident)
  const choices = () => [...menu.querySelectorAll("button:not(:disabled)")];
  (choices().find((b) => !b.classList.contains("destructive")) || choices()[0])?.focus({ preventScroll: true });
  menu.addEventListener("keydown", (e) => {
    const list = choices();
    const i = list.indexOf(document.activeElement);
    const go = (j) => (e.preventDefault(), list[(j + list.length) % list.length]?.focus({ preventScroll: true }));
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
    else if (e.key === "Tab") (e.preventDefault(), closeMenu());
  });
  menuState = { layer, menu, opener: anchor };
}

function closeMenu(immediate) {
  if (!menuState) return;
  const { layer, menu, opener, onClose } = menuState;
  menuState = null;
  onClose?.();
  opener?.classList.remove("menu-open");
  if (opener?.hasAttribute("aria-expanded")) opener.setAttribute("aria-expanded", "false");
  layer.classList.remove("open");
  // Focus the row when its swipe actions disappear.
  const back = opener?.closest?.(".swipe-actions") ? opener.closest(".row-wrap")?.querySelector(".row") : opener;
  if (back?.isConnected && (menu.contains(document.activeElement) || document.activeElement === document.body)) {
    back.focus?.({ preventScroll: true });
    // Preserve focus across redraws.
    if (back.matches?.(".row[data-id]") && els.rows?.contains(back)) keepRowFocus(back);
  }
  if (immediate) return layer.remove();
  menu.classList.remove("open");
  menu.classList.add("closing");
  layer.style.pointerEvents = "none";
  setTimeout(() => layer.remove(), 260);
}

let toastEl = null;
let toastTimer = null;
let toastNow = null;

function toast(message, { icon: ic = "check", actionLabel, action, duration = 2600, error } = {}) {
  if (!toastEl) {
    toastEl = h("div.toast.glass.strong", { role: "status", "aria-live": "polite" });
    toastEl.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && holdToast("pointer", true));
    toastEl.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && holdToast("pointer", false));
    toastEl.addEventListener("focusin", () => holdToast("focus", true));
    toastEl.addEventListener("focusout", () => holdToast("focus", false));
    document.body.append(toastEl);
  }
  clearTimeout(toastTimer);
  const el = toastEl;
  toastEl.className = `toast glass strong${error ? " error" : ""}`;
  const run = () => {
    if (toastNow?.hide !== hide) return;
    hide();
    action?.();
  };
  setKids(toastEl, 
    icon(error ? "alert" : ic),
    h("span.msg", message),
    actionLabel && h("button.gbtn", { onclick: run }, actionLabel)
  );
  if (!actionLabel) toastEl.style.paddingRight = "20px";
  else toastEl.style.paddingRight = "";
  requestAnimationFrame(() => requestAnimationFrame(() => { if (toastNow?.hide === hide) el.classList.add("show"); }));
  const hide = () => {
    if (toastNow?.hide !== hide) return;
    clearTimeout(toastTimer);
    el.classList.remove("show");
    toastNow = null;
  };
  toastNow = { hide, undo: actionLabel === "Undo" ? run : null, ends: Date.now() + duration, pointer: false, focus: false };
  toastTimer = setTimeout(hide, duration);
  return { hide };
}

// Pause on hover or focus. Allow at least 1.5s after release.
function holdToast(by, on) {
  const t = toastNow;
  if (!t || t[by] === on) return;
  const was = t.pointer || t.focus;
  t[by] = on;
  if (on && !was) {
    clearTimeout(toastTimer);
    t.left = Math.max(0, t.ends - Date.now());
  } else if (!on && was && !t.pointer && !t.focus) {
    t.ends = Date.now() + Math.max(t.left, 1500);
    toastTimer = setTimeout(t.hide, t.ends - Date.now());
  }
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

function updateLayout() {
  const w = window.innerWidth;
  // Keep landscape phones in a single pane.
  const phone = w < 700 || (window.innerHeight < 500 && w < 1000);
  const body = document.body;
  const was = S.layout;
  S.layout = phone ? "phone" : "pad";
  // Keep the open thread in front when the list collapses.
  if (phone && was === "pad" && S.thread && S.depth === 0) {
    S.depth = 1;
    hist("pushState", { depth: 1 });
  }
  body.classList.toggle("phone", phone);
  body.classList.toggle("pad", !phone);
  body.style.setProperty("--list-left", "0px");
  // Fit four folder tabs and search.
  if (!phone) body.style.setProperty("--list-w", `${Math.round(Math.min(370, Math.max(332, w * 0.30)))}px`);
  setPositions();
  renderNavButtons();
  if (was && was !== S.layout) markSelectedRow();
}

window.addEventListener("popstate", (e) => {
  if (sheetState) {
    // Back gesture while composing closes the sheet instead.
    hist("pushState", { depth: S.depth });
    return requestCloseCompose();
  }
  S.depth = e.state?.depth ?? 0;
  setPositions();
  if (S.depth === 0) focusRow(S.selectedId);
});

// Interactive edge swipe to go back on iPhone.
function setupEdgeSwipe() {
  // (once: it listens on the document, which outlives the app built again after signing back in)
  if (setupEdgeSwipe.done) return;
  setupEdgeSwipe.done = true;
  let g = null;
  const W = () => window.innerWidth;
  document.addEventListener(
    "touchstart",
    (e) => {
      if (S.layout !== "phone" || S.depth === 0 || sheetState || menuState) return;
      const t = e.touches[0];
      if (t.clientX > 24) return;
      g = { x0: t.clientX, y0: t.clientY, dx: 0, active: false, lastX: t.clientX, lastT: performance.now(), v: 0 };
      // (held only while a touch starts at the edge, so ordinary scrolling never waits on script)
      document.addEventListener("touchmove", move, { passive: false });
    },
    { passive: true }
  );
  const move = (e) => {
      if (!g) return;
      const t = e.touches[0];
      const dx = t.clientX - g.x0;
      const dy = t.clientY - g.y0;
      if (!g.active) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > dx) return (g = null);
        if (dx < 8) return;
        g.active = true;
        document.body.classList.add("dragging");
      }
      e.preventDefault();
      const now = performance.now();
      g.v = (t.clientX - g.lastX) / Math.max(1, now - g.lastT);
      g.lastX = t.clientX;
      g.lastT = now;
      g.dx = Math.max(0, dx);
      const p = g.dx / W();
      els.detail.style.transform = `translateX(${g.dx}px)`;
      els.list.style.transform = `translateX(${-28 * (1 - p)}%)`;
      els.list.style.opacity = String(Math.min(1, p * 1.4));
  };
  const end = () => {
    document.removeEventListener("touchmove", move, { passive: false });
    if (!g) return;
    const was = g;
    g = null;
    if (!was.active) return;
    document.body.classList.remove("dragging");
    els.detail.style.transform = "";
    els.list.style.transform = "";
    els.list.style.opacity = "";
    if (was.dx > W() * 0.33 || was.v > 0.45) goBack();
  };
  document.addEventListener("touchend", end, { passive: true });
  document.addEventListener("touchcancel", end, { passive: true });
}

function build() {
  ensureSky();
  document.getElementById("app")?.remove();
  const app = h("div", { id: "app" });

  // The stream
  els.listNav = h("div.navbar");
  els.listNavTitle = h("div.nav-title");
  els.listTitle = h("div.large-title");
  els.listSubtitle = h("div.subtitle");
  els.folders = h("div.mail-folders", { role: "group", "aria-label": "Mailboxes" },
    Object.entries(MAILBOXES).map(([k, label]) => h("button.mail-folder", {
      type: "button", "data-folder": k, onclick: () => setLens(k)
    }, label)));
  const find = h("button.mail-find", { type: "button", onclick: () => {
    setSearching(true);
    els.searchInput.focus();
  } }, icon("search"), "Search messages");
  els.searchHelp = h("div.search-help", { hidden: true });
  els.rows = h("div.rows", { role: "list" });
  els.listFooter = h("div");
  els.listScroll = h(
    "div.scroll",
    h("div.ptr", h("div.spinner")),
    els.folders,
    find,
    els.listSubtitle,
    els.searchHelp,
    els.rows,
    els.listFooter
  );
  els.listToolbar = h("div.toolbar");
  els.list = h("section.pane.list", { "aria-label": "Conversations" }, els.listNav, els.listNavTitle, els.listScroll, els.listToolbar);

  // A conversation
  els.detailNav = h("div.navbar");
  els.detailNavTitle = h("div.nav-title");
  els.detailScroll = h("div.scroll");
  els.detailToolbar = h("div.toolbar");
  els.detailEmpty = h("div.detail-empty", h("img", { src: "/inflite.svg", width: 52, height: 52, alt: "" }),
    h("b", "InFlite Mail"), h("span", "Choose a conversation to start reading."));
  els.detail = h(
    "section.pane.detail",
    { "aria-label": "Conversation" },
    els.detailEmpty,
    els.detailNav,
    els.detailNavTitle,
    els.detailScroll,
    els.detailToolbar
  );

  app.append(els.list, els.detail);
  document.body.append(app);

  for (const pane of [els.list, els.detail]) {
    const scroll = pane.querySelector(".scroll");
    scroll.addEventListener("scroll", () => pane.classList.toggle("scrolled", scroll.scrollTop > 28), { passive: true });
  }
  // (what's being read, scrolled: the updater waits, IFL.updates busy)
  els.detailScroll.addEventListener("scroll", () => (S.readAt = Date.now()), { passive: true });
  els.listScroll.addEventListener("scroll", onListScroll, { passive: true });
  els.listScroll.addEventListener("touchend", onListTouchEnd, { passive: true });
  setupRowGestures(els.rows);
  setupEdgeSwipe();

  buildListToolbar();
  renderListChrome();
  renderDetail();
  updateLayout();
}

function renderNavButtons() {
  if (!els.listNav) return;
  const me = S.me || {};
  setKids(
    els.listNav,
    // (in the hub's frame, nothing in your photo's place: You and your apps are the hub's there, and the hub's bar has
    // Back to Apps over Mail the whole time; Mail's own few are in the title's menu)
    EMBED
      ? null
      : h(
          "button.gbtn.glass.profile",
          { "aria-label": "Account", title: "Account", onclick: (e) => profileMenu(e.currentTarget) },
          avatar({ name: me.displayName, email: me.defaultFrom, me: true }, "sm")
        ),
    // (the title beside your photo, in the bar: it stays as the list scrolls)
    els.listTitle,
    h("div.spacer"),
    h("button.gbtn.glass.new-message", { type: "button", "aria-label": "New Message", title: "New Message",
      onpointerdown: () => part("compose").catch(() => {}), onclick: () => openCompose() },
      icon("compose"), h("span.compose-label", "New message"))
  );
  renderDetailChrome();
}

// Mail's account menu and device preferences.
function profileMenu(anchor) {
  closeMenu(true);
  warmPart("sheets");
  const me = S.me || {};
  const name = (me.account || {}).name || me.displayName || "";
  IFL.menu(anchor, {
    app: "mail",
    build: BUILD,
    me: { name: name || "Your account", line: me.defaultFrom || "", photo: avatar({ name, email: me.defaultFrom, me: true }, "p-photo") },
    rows: [
      // (what Mail tells you is set in your account, its Notifications page, every app's: here, whether this device's on)
      // (off here: turned on here, as only this device can; on: what it tells you, in your account, in this window, as
      // your card opens it, so a Home Screen Mail's sign-in goes with it)
      { key: "notify", icon: "bell", color: "red", label: "Notifications", value: S.pushOn ? "On" : "Off here", warn: !S.pushOn,
        open: () => (S.pushOn ? accountOrigin && location.assign(`${accountOrigin}/#from=mail&open=notify-mail`) : askNotify()) },
      { icon: "image", color: "blue", label: "Remote Images", on: !!S.remoteImages, toggle: () => (toggleRemoteImages(), !!S.remoteImages) },
      // (the address new mail goes from, chosen here; the signature under it, a tap from its page in Settings)
      (me.addresses || []).length > 1 && { icon: "at", color: "teal", label: "Send From", value: `${String(me.defaultFrom || "").split("@")[0]}@`, open: () => fromPart("sheets", "sendFromMenu")(anchor) },
      { icon: "pen", color: "orange", label: "Signature", value: sigFor(me.defaultFrom) ? "On" : "Off", open: () => openSettings("signature") },
      "-",
      { icon: "sliders", color: "grey", label: "Settings", open: openPreferences },
    ],
    account: () => accountOrigin && location.assign(`${accountOrigin}/`),
    signOut: () => signOut(),
    onClose: () => anchor.classList.remove("lit"),
  });
  anchor.classList.add("lit");
}

let setState = null;

function openPreferences() {
  const url = IFL.hub.settings("mail");
  return url ? location.assign(url) : openSettings();
}
function openSettings(at) {
  if (setState || sheetState) return;
  return fromPart("sheets", "openSettings")(at);
}
let swReg = null;

async function setupPush() {
  if (DEMO || !PUSH_OK) return;
  try {
    swReg = await navigator.serviceWorker.register("/sw.js");
    const sub = await swReg.pushManager.getSubscription();
    S.pushOn = !!sub && Notification.permission === "granted";
    // (keep the server's copy current: subscriptions can change under us)
    if (S.pushOn) api.pushSubscribe(sub.toJSON()).catch(() => {});
  } catch {}
}

// Notifications on this device, asked for here: the sheet every app has, whose tap turns them on (where this browser
// can't have them, or it's the demo, said why instead). What turns them on (parts/sheets.js) is here before the sheet
// is, so its tap asks the browser at once, while the tap still counts as one
function askNotify() {
  if (S.pushOn) return toast("Notifications are already on on this device", { icon: "bell" });
  if (!PUSH_OK || DEMO) return togglePush();
  part("sheets").then(
    () => IFL.allow("mail", "Mail tells you of new mail from people. What it tells you is set in your account.", async () => (await togglePush(), !!S.pushOn)),
    partFailed
  );
}
function togglePush() {
  return fromPart("sheets", "togglePush")();
}

// A notification tapped: its conversation
async function openFromUrl(url) {
  const p = new URLSearchParams(new URL(url, location.href).hash.slice(1));
  const id = p.get("thread");
  if (!id) return;
  await openThread(id);
  // (Reply, from the notice: straight into the reply at the foot)
  if (p.get("reply")) setTimeout(() => els.detailToolbar?.querySelector(".qr-field")?.focus(), 300);
}
if ("serviceWorker" in navigator)
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.open && S.me) openFromUrl(e.data.open);
  });
// (and an open Mail sent to one by its address, #thread=<id> (Today's Open Email, say), or to its settings, as boot does)
addEventListener("hashchange", () => {
  const set = location.hash === "#settings";
  if (!S.me || !(set || /thread=/.test(location.hash))) return;
  const url = location.href;
  try { history.replaceState({ depth: 0 }, "", location.pathname + location.search); } catch {}
  set ? openSettings() : openFromUrl(url);
});

function toggleRemoteImages() {
  S.remoteImages = !S.remoteImages;
  store.set("remoteImages", S.remoteImages);
  if (S.thread) renderDetail({ keepScroll: true });
}

async function signOut() {
  // (this device's notifications end with its sign-in, and what it searched for goes with it)
  try {
    const sub = await (swReg || (await navigator.serviceWorker?.getRegistration()))?.pushManager?.getSubscription();
    if (sub) {
      await api.pushUnsubscribe(sub.endpoint).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
  } catch {}
  // (and the replies left typed at conversations' feet: qrDrafts)
  S.qrDrafts = null;
  try {
    localStorage.removeItem(RECENT_KEY);
    const owner = currentMailOwner();
    if (owner) localStorage.removeItem(draftKey(QR_KEY, owner));
  } catch {}
  try {
    await api.logout();
  } catch {}
  if (DEMO) return toast("Demo mode — nothing to sign out of", { icon: "lock" });
  showGate("signin");
  // (the sign-in page is never framed: in the hub's frame, signed out here is all)
  if (!EMBED && authOrigin() !== accountOrigin) location.assign(`${authOrigin()}/#${new URLSearchParams({ signout: "mail", back: `${location.origin}/` })}`);
}

// From the title: what shows (in People and Updates), then everything else the list can do
function listMenu(anchor) {
  const items = [];
  if (S.lens === "people" || S.lens === "updates" || S.lens === "inbox")
    items.push(...FILTERS.map((f) => ({ label: f.label, checked: S.filter === f.k, action: () => setFilter(f.k) })), "-");
  if (S.lens === "flagged" || S.lens === "trash" || outgoing()) items.push({ label: "Back to People", icon: "person", action: () => setLens("people") }, "-");
  if (S.view !== "trash" && !outgoing())
    items.push({ label: "Mark All as Read", icon: "envelopeOpen", disabled: !S.threads.some((t) => t.unread) && !S.hasMore, action: markAllRead });
  // (each address mail has come to, once there's more than one: only its mail)
  const addrs = S.counts.addresses || [];
  if (S.view !== "trash" && addrs.length > 1)
    items.push(
      "-",
      ...addrs.map((a) => ({
        label: `Only Mail ${outgoing() ? "from" : "to"} ${a.address.split("@")[0]}@`,
        dot: addrColor(a.address),
        hint: a.unread && !outgoing() ? String(a.unread) : "",
        checked: S.address === a.address,
        action: () => setAddress(S.address === a.address ? null : a.address),
      }))
    );
  if (S.view === "trash") {
    items.push({ label: "Empty Trash", icon: "trash", destructive: true, disabled: !S.threads.length, action: () => emptyTrash(anchor) });
  } else {
    items.push("-", { label: S.counts.trash ? `Trash (${S.counts.trash})` : "Trash", icon: "trash", action: () => setView("trash") });
  }
  warmPart("sheets");
  // (in the hub's frame, where your photo isn't: Mail's own few from its menu, here instead)
  if (EMBED)
    items.push("-", { label: "Remote Images", checked: !!S.remoteImages, action: toggleRemoteImages }, { label: "Settings", icon: "sliders", action: openPreferences });
  showMenu(anchor, items);
}

function statusDot() {
  const k = dotState();
  const d = DOT[k];
  return h(`button.status-dot.${d.cls}`, {
    type: "button",
    "aria-label": d.say(),
    title: d.say(),
    onclick: (e) => {
      e.stopPropagation();
      if (k === "failed") return retryFailed();
      toast(d.say(), { icon: k === "clear" ? "check" : k === "soon" ? "clock" : k === "flagged" ? "flag" : k === "offline" ? "x" : "envelopeBadge" });
    },
  });
}

function retryFailed() {
  const jobs = S.failedSends.splice(0);
  renderListChrome();
  for (const job of jobs) {
    job.started = false;
    runSend(job);
  }
}

addEventListener("online", () => {
  S.offline = false;
  renderListChrome();
  // (a list that couldn't be loaded offline, loaded now)
  if (S.listErr && S.me && !S.loading) loadList();
});
addEventListener("offline", () => renderListChrome());
function renderListChrome() {
  if (!els.listTitle) return;
  const kept = focusOf(els.listTitle, els.listSubtitle, els.tabs);
  const title = listTitle();
  els.list.dataset.lens = S.lens;
  for (const button of els.folders.children) {
    const active = button.dataset.folder === S.lens;
    button.classList.toggle("on", active);
    button.setAttribute("aria-pressed", String(active));
  }
  els.searchInput.placeholder = MAILBOXES[S.lens] ? `Search ${MAILBOXES[S.lens]}` : "Search mail";
  const n = !S.query && (S.lens === "people" || S.lens === "updates") ? lensCount(S.lens) : 0;
  setKids(
    els.listTitle,
    S.query
      ? h("span", title)
      : h(
          "button.title-btn",
          { type: "button", "aria-haspopup": "menu", "aria-label": `${title}, filters and more`, onclick: (e) => listMenu(e.currentTarget) },
          h("span", title)
        ),
    S.query ? null : statusDot()
  );
  const about = {
    people: [n && `${n} unread`],
    updates: [n && `${n} unread`],
    inbox: [],
    sent: [],
    drafts: [],
    later: [],
    flagged: [S.counts.flagged && `${S.counts.flagged} flagged`],
    done: [],
    trash: [S.counts.trash ? `${S.counts.trash} conversation${S.counts.trash === 1 ? "" : "s"}` : "Empty"],
  }[S.lens];
  // (a search: what it is, in words, and how many it found, when it found any)
  const found = S.lens === "drafts" ? S.drafts.length : S.threads.length;
  const noun = S.lens === "drafts" ? "draft" : "conversation";
  const bits = S.query ? [MAILBOXES[S.lens], sayQuery(S.query), found && `${found}${S.hasMore ? "+" : ""} ${noun}${found === 1 && !S.hasMore ? "" : "s"}`] : about;
  setKids(
    els.listSubtitle,
    S.filter !== "all" && !S.query
      ? h("button.sub-tag", { type: "button", onclick: () => setFilter("all"), "aria-label": "Show all mail" }, FILTERS.find((f) => f.k === S.filter).label, icon("x"))
      : null,
    S.address && !S.query
      ? h("button.sub-tag", { type: "button", onclick: () => setAddress(null), "aria-label": "Show all addresses" }, `${outgoing() ? "from" : "to"} ${S.address.split("@")[0]}@`, icon("x"))
      : null,
    h("span", bits.filter(Boolean).join(" · "))
  );
  // (nothing to say: no line at all)
  els.listSubtitle.hidden = !els.listSubtitle.textContent.trim();
  setKids(els.listNavTitle, title, n ? h("small", `${n} unread`) : null);
  renderTabs();
  renderSearchHelp();
  refocus(kept, els.listTitle, els.listSubtitle, els.tabs);
}
function renderSearchHelp() {
  const s = searchPart();
  if (s) return s.renderSearchHelp();
  if (els.searchHelp) els.searchHelp.hidden = true;
  if (S.searching)
    part("search").then(() => {
      renderListChrome();
      // (a search that found nothing, said again in full)
      if (S.query && !S.threads.length && !S.loading) renderRows();
    }, () => {});
}
const rememberSearch = (q) => fromPart("search", "rememberSearch", { quiet: true })(q);
const suggestSoon = (q) => fromPart("search", "suggestSoon", { quiet: true })(q);

// The foot of the list: the tabs (People, Updates, Later, Done), and search beside them, which opens into a field
// while the tabs fold down to the one you're on (as iOS 26 apps have it)
function buildListToolbar() {
  els.searchInput = h("input", {
    type: "search",
    placeholder: "Search mail",
    enterkeyhint: "search",
    autocomplete: "off",
    autocorrect: "off",
    autocapitalize: "off",
    "aria-label": "Search mail",
    oninput: () => {
      renderSearchHelp();
      searchSoon(fullQuery());
      suggestSoon(els.searchInput.value);
    },
    onfocus: () => S.searching || setSearching(true),
    onkeydown: (e) => {
      if (e.key === "Escape") cancelSearch();
      else if (e.key === "Enter") {
        // (searched for: now, and kept among the recent ones)
        runSearch(fullQuery());
        rememberSearch(fullQuery());
        els.searchInput.blur();
      }
    },
  });
  els.tabs = h("div.tabs.glass", { role: "tablist", "aria-label": "Mail" });
  els.searchCap = h(
    "div.search.glass",
    {
      onpointerdown: () => part("search").catch(() => {}),
      onclick: (e) => {
        if (e.target.closest(".search-x")) return;
        // (opened and focused within the tap, so the keyboard comes up on iPhone)
        if (!S.searching) setSearching(true);
        els.searchInput.focus();
      },
    },
    icon("search"),
    // (whose mail it's searching, beside what's typed: renderSearchHelp)
    (els.searchTag = h("span.sq-tag", { hidden: true, "aria-hidden": "true" })),
    els.searchInput,
    h("button.search-x", { type: "button", "aria-label": "Cancel Search", onclick: cancelSearch }, icon("x"))
  );
  setKids(els.listToolbar, els.tabs, els.searchCap);
  renderTabs();
}

function renderTabs() {
  if (!els.tabs) return;
  const i = LENSES.findIndex((l) => l.k === S.lens);
  setKids(
    els.tabs,
    h("span.tab-pill", { "aria-hidden": "true", style: { transform: `translateX(${Math.max(0, i) * 100}%)`, opacity: i < 0 ? "0" : "" } }),
    LENSES.map((l) => {
      const n = lensCount(l.k);
      const on = S.lens === l.k;
      return h(
        "button.tab",
        {
          type: "button",
          role: "tab",
          "data-k": l.k,
          class: on ? "on" : null,
          "aria-selected": String(on),
          "aria-label": `${l.label}${n ? `, ${n}` : ""}`,
          // (the one you're on: back to the top)
          onclick: () => (on && !S.query ? els.listScroll.scrollTo({ top: 0, behavior: "smooth" }) : setLens(l.k)),
        },
        icon(l.icon),
        h("span.tab-l", l.label),
        n ? h("span.tab-n", n > 99 ? "99+" : n) : null
      );
    })
  );
}

function setSearching(on) {
  S.searching = on;
  els.listToolbar.classList.toggle("searching", on);
  renderListChrome();
}

function runSearch(q) {
  q = q.trim();
  if (q === S.query) return;
  S.query = q;
  resetList();
}
// A delayed keystroke must never restore a cancelled search in another mailbox.
const searchSoon = debounce((q) => {
  if (S.searching && els.searchInput && q === fullQuery()) runSearch(q);
}, 260);

function cancelSearch() {
  clearSearch();
  if (S.query) runSearch("");
  else renderListChrome();
}

function resetList() {
  S.threads = [];
  S.drafts = [];
  S.hasMore = false;
  S.nextBefore = null;
  els.listScroll.scrollTop = 0;
  loadList();
  renderListChrome();
}

function setLens(k) {
  if (S.searching || S.query) clearSearch();
  if (k === S.lens && !S.query) return renderListChrome();
  S.query = "";
  if (S.thread && (S.layout === "pad" || !S.depth) && k !== S.lens && (outgoing() || MAILBOXES[k])) {
    S.detailToken++;
    S.thread = S.selectedId = null;
    renderDetail();
  }
  S.lens = k;
  S.filter = "all";
  if (k !== "trash" && k !== "flagged") store.set("lens", k);
  applyLens();
  renderNavButtons();
  resetList();
}

function setFilter(f) {
  if (f === S.filter) return;
  S.filter = f;
  applyLens();
  renderNavButtons();
  resetList();
}

// (the older names, from the keyboard and menus)
const setView = (v) => setLens(v === "all" ? "people" : v);
const setCategory = (c) => setLens(c);

function setAddress(address) {
  S.address = address;
  resetList();
}

// → true once what Mail answered is what's shown
async function loadList({ more = false, quiet = false } = {}) {
  // (a page more asked for again while one's coming, or with none left: nothing, and nothing on its way put aside)
  if (more && (S.loadingMore || !S.hasMore)) return;
  const token = ++S.listToken;
  const edits = S.edits;
  let aside = false;
  if (more) {
    S.loadingMore = true;
  } else if (!quiet) {
    S.loading = true;
    if (!S.threads.length) renderRows();
  }
  renderFooter();
  try {
    const last = S.lens === "drafts" ? S.drafts.at(-1) : S.threads.at(-1);
    const params = { ...listAsk(), before: more && last ? S.nextBefore ?? last.sort ?? last.date : undefined };
    // (the first page, asked for on opening alongside everything else)
    const early = S.prefetch && JSON.stringify(S.prefetch.params) === JSON.stringify(params) ? S.prefetch.res : null;
    S.prefetch = null;
    const res = await (early || api.threads(params));
    if (token !== S.listToken) return;
    // (something changed here while it was on its way, which it may not have seen: asked for again once Mail has it)
    if (quiet && !more && S.edits !== edits) {
      if (!S.acting) return loadList({ quiet });
      S.listAgain = aside = true;
      return false;
    }
    const key = S.lens === "drafts" ? "drafts" : "threads";
    const items = S[key], page = res[key] || [];
    if (more) {
      const shown = new Set(items.map(t => t.id));
      S[key] = items.concat(page.filter(t => !shown.has(t.id)));
      S.hasMore = res.hasMore;
      S.nextBefore = res.nextBefore;
    } else {
      const known = new Set(items.map(t => t.id + ":" + t.date));
      S.newIds = quiet && items.length ? new Set(page.filter(t => !known.has(t.id + ":" + t.date)).map(t => t.id)) : new Set();
      // Keep older pages while refreshing the newest results.
      const oldest = page.at(-1);
      const fresh = new Set(page.map(t => t.id));
      const rank = S.view === "later" && !S.query ? t => -t.snoozeUntil : t => t.sort ?? t.date;
      const overlap = oldest && items.some(t => t.id === oldest.id);
      const older = quiet && overlap && res.hasMore ? items.filter(t => !fresh.has(t.id)
        && (rank(t) < rank(oldest) || (rank(t) === rank(oldest) && t.id > oldest.id))) : [];
      S[key] = page.concat(older);
      if (S.lens === "people") S.drafts = res.drafts || [];
      if (!older.length) { S.hasMore = res.hasMore; S.nextBefore = res.nextBefore; }
      S.listErr = null;
    }
    S.updatedAt = Date.now();
    return true;
  } catch (err) {
    // (nothing to show for it: said in the list's place, with Try Again (emptyEl); else over what was loaded before)
    if (token === S.listToken && err.status !== 401) {
      if (!more) S.listErr = err.message || "Couldn’t load your mail.";
      if (more || S.threads.length || S.drafts.length) toast(err.message, { error: true });
    }
  } finally {
    if (token === S.listToken) {
      S.loading = false;
      S.loadingMore = false;
      // (put aside: what's shown stays as it is meanwhile, a row going out still going)
      if (!aside) {
        renderRows();
        renderListChrome();
      }
    }
  }
}

function renderRows() {
  closeOpenSwipe(true);
  // (a row with the focus, or something in it, drawn again, moved or gone, however late the list comes: the focus kept on
  // its conversation's new row, or the one in its place, as keepRowFocus does; only while nothing else has taken it)
  const a = document.activeElement, had = els.rows.contains(a) ? a.closest(".row") : null;
  const place = had && rowPlace(had, a);
  // (a list while there are rows in it, each an item: nothing in it, what it says in their place isn't one)
  if (!S.drafts.length && !S.threads.length) {
    els.rows.removeAttribute("role");
    if (S.loading) setKids(els.rows);
    else setKids(els.rows, emptyEl());
  } else {
    els.rows.setAttribute("role", "list");
    const old = new Map();
    for (const el of [...els.rows.children]) el.dataset.key ? old.set(el.dataset.key, el) : el.remove();
    const want = S.drafts.map((d) => [`d:${d.id}`, draftSig(d), () => draftRowEl(d)]);
    if (S.lens === "people" && !S.query && S.threads.length && !store.get("swipeHint", false)) want.push(["hint", "", swipeHintEl]);
    // (by day, newest first; Later by when each comes back, so no days there)
    let day = null;
    for (const t of S.threads) {
      const d = S.lens === "later" && !S.query ? null : dayLabel(t.sort ?? t.date);
      if (d && d !== day) want.push([`h:${d}`, d, () => h("div.day", { role: "presentation" }, d)]);
      day = d;
      want.push([`t:${t.id}`, threadSig(t), () => threadRowEl(t)]);
    }
    let prev = null;
    for (const [key, sig, make] of want) {
      let el = old.get(key);
      if (el && el.dataset.sig === sig) old.delete(key);
      else el = make();
      const next = prev ? prev.nextSibling : els.rows.firstChild;
      if (el !== next) els.rows.insertBefore(el, next);
      prev = el;
    }
    for (const el of old.values()) el.remove();
    // (drafts but no conversations: the drafts, then what an empty list says, as one more item)
    if (S.lens !== "drafts" && !S.threads.length && !S.loading) {
      const said = emptyEl();
      said.setAttribute("role", "listitem");
      els.rows.append(said);
    }
    markSelectedRow();
  }
  if (place && document.activeElement !== a && (!document.activeElement || document.activeElement === document.body)) focusPlace(place);
  renderFooter();
  S.newIds = new Set();
}

function emptyEl() {
  // (not loaded: said, rather than that there's nothing here)
  if (S.listErr) return loadFailed(S.listErr, () => loadList());
  if (S.query) return MAILBOXES[S.lens]
    ? h("div.empty.content-in", icon("search"), h("b", "No Results"), `Nothing matches in ${MAILBOXES[S.lens]}.`, h("button.chip", { type: "button", onclick: cancelSearch }, "Clear search"))
    : emptySearch();
  // (People clear: nothing here at all; the dot beside the title says so)
  if (S.lens === "people" && S.filter === "all" && !S.address) return h("div.empty.quiet-empty", { "aria-label": "Caught up" });
  const [ic, said, more] = S.filter !== "all" && (S.lens === "people" || S.lens === "updates" || S.lens === "inbox")
    ? ["envelopeOpen", `Nothing ${S.filter === "unread" ? "unread" : S.filter === "flagged" ? "flagged" : "with attachments"} here`]
    : S.address
      ? ["inbox", outgoing() ? `Nothing from ${S.address}` : `Nothing waiting for ${S.address}`]
      : {
          inbox: ["inbox", "Your inbox is clear"],
          sent: ["sent", "No sent messages", "Messages you send will appear here."],
          drafts: ["drafts", "No drafts", "Saved drafts will appear here."],
          updates: ["news", "No updates waiting"],
          later: ["clock", "Nothing put off"],
          flagged: ["flag", "Nothing flagged"],
          done: ["check", "Nothing done yet"],
          trash: ["trash", "Trash is empty", "What you put here goes for good after 30 days."],
        }[S.lens];
  return h("div.empty.content-in", icon(ic), h("b", said), more || null);
}

function threadRowEl(t) {
  const sent = S.lens === "sent";
  const recipients = sent ? [...(t.latest?.to || []), ...(t.latest?.cc || [])] : [];
  const name = sent ? (recipients.length ? "To " + recipients.map(displayName).join(", ") : "Undisclosed recipients") : peopleLine(t);
  const row = h(
    "div.row",
    {
      role: "button",
      tabindex: "0",
      "data-id": t.id,
      class:
        [t.unread && "unread", t.starred && "starred", t.id === S.selectedId && S.layout === "pad" && "selected"].filter(Boolean).join(" ") || null,
      "aria-label": [
        t.unread && "Unread",
        t.starred && "Flagged",
        name,
        t.subject,
        t.hasAttachments && "Has attachments",
        t.snoozeUntil ? `Comes back ${fmtWhen(t.snoozeUntil)}` : fmtListDate(t.date),
      ]
        .filter(Boolean)
        .join(". "),
    },
    h("span.dot"),
    h("span.flag"),
    avatar(recipients[0] || t.from || t.people?.[0] || { name: "?" }),
    h(
      "div.body",
      h(
        "div.top",
        h("span.from", name),
        t.count > 1 ? h("span.count-badge", t.count) : null,
        t.snoozeUntil
          ? h("span.date.later", icon("clock"), fmtWhen(t.snoozeUntil))
          : h("span.date", fmtListDate(t.date), icon("chevronRight"))
      ),
      h(
        "div.subject",
        t.hasAttachments ? icon("clip") : null,
        h("span.subj-t", t.subject),
        // (in Updates, a sender that says how to stop: to tap. Inside the row, which is a button itself, VoiceOver and
        // the keyboard have it from the row's menu instead (unsubItem), as a button within a button can't be reached)
        t.canUnsub && t.category === "updates" && !t.done && !t.trashed && !S.query
          ? h("button.unsub-btn", { type: "button", tabindex: "-1", "aria-hidden": "true", onclick: (e) => (e.stopPropagation(), unsubSheet(t)) }, "Unsubscribe")
          : null
      ),
      h("div.preview", !sent && t.latest?.folder === "sent" ? h("span.you", "You: ") : null, t.latest?.snippet || " ")
    )
  );
  const lead = leadAction(t);
  // The context menu also exposes the swipe actions when the row is closed.
  const actions = h(
    "div.swipe-actions",
    h("div.side.left", { inert: true }, h(`button.${lead.cls}.lead`, { "data-act": lead.act, tabindex: "-1" }, icon(lead.ic), lead.label)),
    h(
      "div.side.right",
      { inert: true },
      h("button.a-more", { "data-act": "more", tabindex: "-1" }, icon("more"), "More"),
      t.trashed
        ? h("button.a-flag.lead", { "data-act": t.starred ? "unflag" : "flag", tabindex: "-1" }, icon(t.starred ? "flag" : "flagFill"), t.starred ? "Unflag" : "Flag")
        : h("button.a-later.lead", { "data-act": "later", tabindex: "-1" }, icon("clock"), "Later")
    )
  );
  const wrap = h("div.row-wrap", { role: "listitem", "data-id": t.id, "data-key": `t:${t.id}`, "data-sig": threadSig(t) }, actions, row);
  if (S.newIds.has(t.id)) wrap.classList.add("content-in");
  if (S.lens === "updates" && !S.query) row.classList.add("digest");
  return wrap;
}

function updateRow(id) {
  const t = S.threads.find((x) => x.id === id);
  const old = els.rows.querySelector(`.row-wrap[data-id="${CSS.escape(id)}"]`);
  if (!t || !old) return;
  // (the row with the focus, drawn again, as the next one opened is read: the focus kept on it, its ring only if it had one)
  const had = old.contains(document.activeElement), ring = had && document.activeElement.matches(":focus-visible");
  const el = threadRowEl(t);
  old.replaceWith(el);
  if (had) el.querySelector(".row")?.focus({ preventScroll: true, focusVisible: ring });
}

async function removeRow(id) {
  const wrap = els.rows.querySelector(`.row-wrap[data-id="${CSS.escape(id)}"]`);
  if (wrap) {
    wrap.style.height = `${wrap.offsetHeight}px`;
    wrap.offsetHeight;
    wrap.classList.add("removing");
    wrap.style.height = "0px";
    await wait(380);
    wrap.remove();
  }
  S.threads = S.threads.filter((t) => t.id !== id);
  // (again, so a day left with nothing in it loses its heading, and an empty list says so)
  renderRows();
}

// Pull to refresh & infinite scroll
let pullArmed = false;
function onListScroll() {
  const s = els.listScroll;
  if (s.scrollTop < -70) pullArmed = true;
  if (s.scrollHeight - s.scrollTop - s.clientHeight < 400 && S.hasMore && !S.loadingMore && !S.loading) loadList({ more: true });
}

async function onListTouchEnd() {
  if (!pullArmed) return;
  pullArmed = false;
  els.list.classList.add("refreshing");
  await Promise.all([loadList({ quiet: true }), refreshCounts(), wait(600)]);
  els.list.classList.remove("refreshing");
}
let openSwipe = null;

function closeOpenSwipe(immediate) {
  if (!openSwipe) return;
  const w = openSwipe;
  openSwipe = null;
  if (w.isConnected) setRowOffset(w, 0, { animate: !immediate });
}

function setupRowGestures(container) {
  let g = null;

  container.addEventListener("pointerdown", (e) => {
    const row = e.target.closest(".row");
    if (!row || row.dataset.draft || e.isPrimary === false || e.button > 0 || e.target.closest(".swipe-actions")) return;
    const wrap = row.parentElement;
    if (openSwipe && openSwipe !== wrap) {
      closeOpenSwipe();
      // (as in Mail: the tap that closes an open swipe opens nothing)
      row.dataset.swiped = "1";
      setTimeout(() => delete row.dataset.swiped, 400);
    }
    g = { width: 0, wrap, row, id: e.pointerId, x0: e.clientX, y0: e.clientY, base: Number(wrap.dataset.offset || 0), dir: null, lastX: e.clientX, lastT: performance.now(), v: 0, x: 0, full: null };
  });

  container.addEventListener("pointermove", (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x0;
    const dy = e.clientY - g.y0;
    if (!g.dir) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        g.dir = "h";
        g.width = g.wrap.offsetWidth;
        g.wrap.classList.add("swiping");
        S.swiping = true;
        try {
          g.row.setPointerCapture(e.pointerId);
        } catch {}
      } else if (Math.abs(dy) > 10) {
        g = null;
        return;
      } else return;
    }
    const now = performance.now();
    g.v = (e.clientX - g.lastX) / Math.max(1, now - g.lastT);
    g.lastX = e.clientX;
    g.lastT = now;
    const width = g.width;
    let x = g.base + dx;
    // (all the way: past half the row, and always well past its actions (40pt), open or not, so dragging far just to
    // show them never counts as all the way, on a narrow phone where they're most of the row: rightW)
    const fullAt = Math.max(width * 0.5, LEFT_W + 40), fullRight = -Math.max(width * 0.6, rightW(width) + 40);
    const prevFull = g.full;
    g.full = x > fullAt ? "left" : x < fullRight ? "right" : null;
    if (g.full !== prevFull && navigator.vibrate) navigator.vibrate(8);
    x = Math.max(-width, Math.min(width, x));
    g.x = x;
    const st = g;
    g.frame ||= requestAnimationFrame(() => {
      st.frame = 0;
      if (st.dir) setRowOffset(st.wrap, st.x, { full: st.full });
    });
  });

  const finish = (e, cancelled = false) => {
    if (!g || (e && e.pointerId !== g.id)) return;
    const st = g;
    g = null;
    if (st.dir !== "h") return;
    cancelAnimationFrame(st.frame);
    st.dir = "done";
    setTimeout(() => st.wrap.classList.remove("swiping"), 500);
    setTimeout(() => (S.swiping = false), 50);
    st.row.dataset.swiped = "1";
    setTimeout(() => delete st.row.dataset.swiped, 80);
    const id = st.wrap.dataset.id;
    const width = st.wrap.offsetWidth;
    if (cancelled) {
      setRowOffset(st.wrap, 0, { animate: true });
      openSwipe = null;
      return;
    }
    const t = S.threads.find((x) => x.id === id);
    if (st.full === "left" && t) {
      setRowOffset(st.wrap, width, { animate: true, full: "left" });
      openSwipe = null;
      setTimeout(() => act(id, leadAction(t).act), 200);
      return;
    }
    if (st.full === "right" && t) {
      openSwipe = null;
      setRowOffset(st.wrap, -width, { animate: true, full: "right" });
      setTimeout(() => {
        setRowOffset(st.wrap, 0, { animate: true });
        rightLead(t);
      }, 240);
      return;
    }
    let target = 0;
    if (st.x > LEFT_W / 2 || (st.v > 0.5 && st.x > 0)) target = LEFT_W;
    else if (st.x < -rightW(width) / 2 || (st.v < -0.5 && st.x < 0)) target = -rightW(width);
    if (st.base && Math.sign(st.v) === -Math.sign(st.base) && Math.abs(st.v) > 0.3) target = 0;
    setRowOffset(st.wrap, target, { animate: true });
    openSwipe = target ? st.wrap : null;
  };
  container.addEventListener("pointerup", finish);
  container.addEventListener("pointercancel", e => finish(e, true));
  container.addEventListener("lostpointercapture", e => finish(e, true));

  container.addEventListener("click", (e) => {
    const btn = e.target.closest(".swipe-actions button");
    if (btn) {
      const id = btn.closest(".row-wrap").dataset.id;
      const t = S.threads.find((x) => x.id === id);
      if (!t) return;
      if (btn.dataset.act === "more") return rowMoreMenu(btn, t);
      if (btn.dataset.act === "later") return laterMenu(btn, t);
      closeOpenSwipe();
      act(id, btn.dataset.act);
      return;
    }
    const row = e.target.closest(".row");
    if (!row || row.dataset.swiped) return;
    if (openSwipe) return closeOpenSwipe();
    if (row.dataset.draft) return openDraft(row.dataset.draft);
    openThread(row.dataset.id);
  });

  // (press and hold on a phone; right-click, or the menu key, anywhere)
  let hold = null;
  container.addEventListener("pointerdown", (e) => {
    const row = e.target.closest(".row[data-id]");
    if (!row || e.pointerType !== "touch" || e.target.closest(".swipe-actions")) return;
    const x0 = e.clientX, y0 = e.clientY;
    clearTimeout(hold?.timer);
    hold = {
      x0,
      y0,
      timer: setTimeout(() => {
        const t = S.threads.find((x) => x.id === row.dataset.id);
        if (!t || S.swiping) return;
        row.dataset.swiped = "1";
        setTimeout(() => delete row.dataset.swiped, 600);
        rowActions(row, t);
      }, 480),
    };
  });
  container.addEventListener("pointermove", (e) => {
    if (hold && Math.hypot(e.clientX - hold.x0, e.clientY - hold.y0) > 8) (clearTimeout(hold.timer), (hold = null));
  });
  const letGo = () => hold && (clearTimeout(hold.timer), (hold = null));
  container.addEventListener("pointerup", letGo);
  container.addEventListener("pointercancel", letGo);
  container.addEventListener("contextmenu", (e) => {
    const row = e.target.closest(".row[data-id]");
    if (!row) return;
    e.preventDefault();
    const t = S.threads.find((x) => x.id === row.dataset.id);
    if (t && !menuState) rowActions(row, t);
  });

  container.addEventListener("keydown", (e) => {
    const row = e.target.closest(".row");
    if (row?.dataset.id && (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey))) {
      e.preventDefault();
      const t = S.threads.find((x) => x.id === row.dataset.id);
      if (t) rowActions(row, t);
      return;
    }
    if (row && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      if (row.dataset.draft) openDraft(row.dataset.draft);
      else openThread(row.dataset.id);
    }
  });
}

// (a full swipe to the left: Later, or flag in the Trash)
function rightLead(t) {
  if (t.trashed) return act(t.id, t.starred ? "unflag" : "flag");
  const row = els.rows.querySelector(`.row[data-id="${CSS.escape(t.id)}"]`);
  laterMenu(row || els.rows, t);
}

// Unsubscribe, asked first, with how often you actually open them (parts/sheets.js)
function unsubSheet(t) {
  return fromPart("sheets", "unsubSheet")(t);
}
function edited() {
  if (--S.acting || !S.listAgain) return false;
  S.listAgain = false;
  loadList({ quiet: true });
  return true;
}

async function act(id, action, extra = {}, { quiet } = {}) {
  if (action === "done" || action === "snooze") dismissSwipeHint();
  const t = S.threads.find((x) => x.id === id);
  const patch = action === "category" ? { category: extra.category } : action === "snooze" ? { snoozeUntil: extra.until, done: false } : PATCH[action] || {};
  // (where it was, for Undo: put away till Later from Done goes back to Done)
  const wasDone = !!(t || (S.thread?.id === id ? S.thread : null))?.done;
  editing();
  try {
    if (t) Object.assign(t, patch);
    if (S.thread?.id === id) Object.assign(S.thread, patch);
    // (the one that's open, read by opening it, stays till the list's next asked for: else Unread takes it straight away)
    const leaving = !!t && !inView(t) && !(action === "read" && S.selectedId === id);
    if (leaving && S.selectedId === id) await leaveThread(id);
    if (leaving) removeRow(id);
    else updateRow(id);
    markSelectedRow();
    if (S.thread?.id === id) {
      renderDetailChrome();
      if (["snooze", "unsnooze", "category", "flag", "unflag"].includes(action)) renderConvHead();
    }
    if (!quiet) actionToast(id, action, extra, t, wasDone);
    try {
      await api.threadAction(id, { action, ...extra });
    } catch (err) {
      toast(err.message, { error: true });
      loadList({ quiet: true });
    }
    refreshCounts();
    // (back where it was, after an undo: in the list again)
    if (!t && ["inbox", "restore", "unsnooze", "done"].includes(action)) loadList({ quiet: true });
  } finally {
    edited();
  }
}

function actionToast(id, action, extra, t, wasDone) {
  const undo = (back) => ({ actionLabel: "Undo", duration: undoFor(), action: () => act(id, back) });
  if (action === "done") toast("Done", { icon: "check", ...undo("inbox") });
  else if (action === "inbox") toast("Back in Inbox", { icon: "inbox" });
  else if (action === "trash") toast("Moved to Trash", { icon: "trash", ...undo("restore") });
  else if (action === "restore") toast("Restored", { icon: "inbox" });
  else if (action === "snooze") toast(`Later: ${fmtWhen(extra.until)}`, { icon: "clock", ...undo(wasDone ? "done" : "unsnooze") });
  else if (action === "unsnooze") toast("Back in Inbox", { icon: "inbox" });
  else if (action === "category") {
    const where = extra.category === "people" ? "People" : "Updates";
    toast(extra.sender && t?.from ? `${displayName(t.from)} will always show in ${where}` : `Moved to ${where}`, { icon: extra.category === "people" ? "person" : "news" });
  }
}

// If the conversation being acted on is open, move away from it first.
async function leaveThread(id) {
  if (S.selectedId !== id) return;
  if (S.layout === "phone") {
    if (S.depth === 1) {
      // (a key meanwhile, as it goes back to the list, does nothing to it: its own lead action is Inbox now, say)
      S.leaving = id;
      goBack();
      await wait(420);
      if (S.leaving === id) S.leaving = null;
      // (back on its row, where going back puts the focus: kept in the list as the row goes)
      const row = document.activeElement?.closest?.(".row[data-id]");
      if (row?.dataset.id === id) keepRowFocus(row);
    }
    S.selectedId = null;
    return;
  }
  const i = S.threads.findIndex((t) => t.id === id);
  const next = S.threads[i + 1] || S.threads[i - 1];
  // (the next one opened in its place; the focus left where it is, on the rows when it was on this one's: keepRowFocus;
  // from the conversation itself, Done or a key there, on to the next one's heading, as its own would be gone)
  const a = document.activeElement, inside = !!els.detail?.contains(a), ring = inside && a.matches(":focus-visible");
  if (next && next.id !== id) {
    openThread(next.id, { keepFocus: true });
    if (inside && document.activeElement === document.body) els.detailScroll.querySelector(".conv-head")?.focus({ preventScroll: true, focusVisible: ring });
  } else {
    S.selectedId = null;
    S.thread = null;
    renderDetail();
  }
}

async function refreshCounts() {
  try {
    const counts = await api.counts();
    if (!canUseDrafts()) return;
    S.counts = counts;
    renderListChrome();
    updateBadge();
    // (the caught-up screen shows these figures too)
    if (!S.threads.length && !S.drafts.length && !S.loading) renderRows();
  } catch {}
}
async function loadBody(id) {
  if (S.bodies.has(id)) {
    // (the most recently wanted kept longest)
    const m = S.bodies.get(id);
    S.bodies.delete(id);
    return S.bodies.set(id, m), m;
  }
  if (bodyLoads.has(id)) return bodyLoads.get(id);
  const loading = (async () => {
    let m;
    try { m = await api.message(id); S.bodyErr?.delete(id); }
    catch (err) { (S.bodyErr ||= new Map()).set(id, err.message || "Couldn't load it."); throw err; }
    // (the most recent few dozen kept: newsletters can be large)
    if (S.bodies.size >= 30) S.bodies.delete(S.bodies.keys().next().value);
    S.bodies.set(id, m);
    return m;
  })().finally(() => bodyLoads.delete(id));
  bodyLoads.set(id, loading);
  return loading;
}

// Replies go to the newest message someone else sent (or the newest, if it's all yours)
async function withReplyTarget(threadId, fn, messageId) {
  try {
    if (messageId) {
      await fn(await loadBody(messageId));
      return;
    }
    // (the open conversation being asked for again, as something's come in it: its newest, once that's here)
    await S.threadFresh;
    const t = S.thread?.id === threadId && S.thread.messages ? S.thread : await api.thread(threadId);
    const target = t.sentCopy || t.messages.find((m) => m.folder !== "sent") || t.messages[0];
    await fn(await loadBody(target.id));
  } catch (err) {
    toast(err.message, { error: true });
  }
}

async function openThread(id, { fromNav, keepFocus } = {}) {
  // (a search that found what you opened: kept among the recent ones)
  if (S.query) rememberSearch(S.query);
  S.selectedId = id;
  markSelectedRow();
  const t = S.threads.find((x) => x.id === id);
  S.thread = { ...(t || { id, people: [], subject: "" }), messages: null, loading: true };
  renderDetail();
  if (S.layout === "phone" && !fromNav) pushDepth(1);
  // (the conversation's heading takes the focus, so VoiceOver reads it and the keyboard carries on from there)
  if (!keepFocus && (S.layout === "phone" || document.activeElement?.closest?.(".row"))) els.detailScroll.querySelector(".conv-head")?.focus({ preventScroll: true });
  const token = ++S.detailToken;
  try {
    const full = await api.thread(id);
    if (token !== S.detailToken) return;
    const sent = S.lens === "sent" && t?.latestId;
    const selected = sent && full.messages.find(m => m.id === sent && m.folder === "sent");
    if (selected) {
      full.sentCopy = selected;
      full.subject = t.subject;
      full.timeChange = null;
      full.messages = [selected, ...full.messages.filter(m => m !== selected)];
    }
    S.expanded = new Set(full.messages.slice(0, 1).map(m => m.id));
    await Promise.all([...S.expanded].map((mid) => loadBody(mid).catch(() => null)));
    if (token !== S.detailToken) return;
    S.thread = full;
    // (its heading, given the focus as it opened, drawn again now it's all here: the focus given to it again)
    const head = els.detailScroll.querySelector(".conv-head"), had = !!head && head === document.activeElement, ring = had && head.matches(":focus-visible");
    renderDetail({ keepScroll: true });
    if (had && document.activeElement === document.body) els.detailScroll.querySelector(".conv-head")?.focus({ preventScroll: true, focusVisible: ring });
    els.detailScroll.scrollTop = 0;
    if (full.unread && !selected) act(id, "read", {}, { quiet: true });
    // (a reply's likely now: the compose sheet, which sends it, asked for while nothing else is going on)
    warmPart("compose");
  } catch (err) {
    if (token === S.detailToken) {
      S.thread = { ...S.thread, loading: false, failed: err.message || "Couldn't open it." };
      renderDetail({ keepScroll: true });
    }
  }
}

// Refresh the open conversation without moving its scroll position or interrupting a reply.
function refreshThread() {
  const t = S.thread, row = t && S.threads.find((x) => x.id === t.id);
  if (!row || t.sentCopy || t.loading || !t.messages || ((row.threadDate ?? row.date) === t.date && row.count === t.count)) return;
  const token = S.detailToken;
  S.threadFresh = (async () => {
    const full = await api.thread(t.id);
    const had = new Set(t.messages.map((m) => m.id)), fresh = full.messages.filter((m) => !had.has(m.id));
    const open = fresh.filter(m => m === full.messages[0]);
    await Promise.all(open.map((m) => loadBody(m.id).catch(() => null)));
    if (token !== S.detailToken || S.thread !== t) return;
    open.forEach((m) => S.expanded.add(m.id));
    S.thread = full;
    // Prepend new mail and fold the previous newest message in place.
    const box = els.detailScroll?.querySelector(".msgs"), newest = t.messages[0]?.date || 0;
    if (box && t.messages.every((m) => full.messages.some((x) => x.id === m.id)) && fresh.every((m) => m.date >= newest)) {
      if (fresh.length && t.messages[0]) {
        S.expanded.delete(t.messages[0].id);
        renderCard(t.messages[0].id);
      }
      for (const m of [...fresh].reverse()) box.prepend(messageCard(m));
      renderConvHead();
    } else renderDetail({ keepScroll: true });
    // Refresh the recipient label while retaining the live editor.
    renderDetailChrome();
    if (full.unread && !document.hidden && (S.layout !== "phone" || S.depth > 0)) act(full.id, "read", {}, { quiet: true });
  })()
    .catch(() => {})
    .finally(() => (S.threadFresh = null));
  return S.threadFresh;
}

function stepThread(dir) {
  const i = S.threads.findIndex((t) => t.id === S.selectedId);
  const next = S.threads[i + dir];
  if (next) openThread(next.id, { fromNav: true });
}

function renderDetailChrome() {
  if (!els.detailNav) return;
  const t = S.thread;
  const lead = t && leadAction(t);
  const i = t ? S.threads.findIndex((x) => x.id === t.id) : -1;
  // (a button in the bar with the focus, More after its Flag say, drawn again for the same conversation: kept on it)
  const a = document.activeElement, keep = t && els.detailNav.dataset.thread === t.id && els.detailNav.contains(a) ? a.getAttribute("aria-label") : null;
  const ring = !!keep && a.matches(":focus-visible");
  setKids(
    els.detailNav,
    S.layout === "phone" ? gbtn("chevronLeft", `Back to ${listTitle()}`, goBack) : null,
    // Keep the mailbox in the navigation bar and the subject in the reading pane.
    t
      ? h(
          "div.bar-title",
          {},
          t.starred ? icon("flagFill", "flag-ic") : null,
          h("span", listTitle()),
          // (on iPhone, where the list's title is out of sight, the dot comes with you)
          S.layout === "phone" ? statusDot() : null
        )
      : null,
    h("div.spacer"),
    // (on iPhone the subject has the room; going to the next conversation is back and another tap)
    t && S.layout !== "phone"
      ? h(
          "div.gcap.glass",
          h("button", { "aria-label": "Previous Conversation", disabled: i <= 0, onclick: () => stepThread(-1) }, icon("chevronUp")),
          h("button", { "aria-label": "Next Conversation", disabled: i < 0 || i >= S.threads.length - 1, onclick: () => stepThread(1) }, icon("chevronDown"))
        )
      : null,
    t && S.layout !== "phone" ? gbtn(lead.ic, lead.label, () => act(t.id, lead.act), { disabled: !!t.loading }) : null,
    t ? gbtn("more", "Conversation actions", (e) => detailMenu(e.currentTarget), { "aria-haspopup": "menu" }) : null
  );
  els.detailNav.dataset.thread = t?.id || "";
  if (keep && document.activeElement === document.body) els.detailNav.querySelector(`button[aria-label="${CSS.escape(keep)}"]`)?.focus({ preventScroll: true, focusVisible: ring });

  if (!t) { setKids(els.detailToolbar); return; }
  const quick = quickReply(t);
  if (quick.parentNode !== els.detailToolbar) setKids(els.detailToolbar, quick);

}

// A reply written in the bar at the foot of a conversation: to whoever wrote last, sent (with Undo) as the compose
// sheet sends; the button beside it opens Reply All, Forward and the full sheet
let qrKeep = null;
function quickReply(t) {
  // (the same field while the same conversation is open, so redrawing the bar keeps what's typed, and the focus)
  if (!qrKeep || qrKeep.id !== t.id) qrKeep = { id: t.id, el: buildQuickReply(t) };
  const last = t.sentCopy || t.messages?.find(m => m.folder !== "sent") || t.messages?.[0];
  const field = qrKeep.el.querySelector(".qr-field");
  if (last && (!field.value || !field.dataset.replyMessage)) {
    field.dataset.replyMessage = last.id;
    const recipient = last?.folder === "sent" ? last.to?.[0] : last?.from;
    const who = recipient ? displayName(recipient) : "";
    const via = last?.mailbox && last.mailbox !== S.me?.defaultFrom && mine(last.mailbox) ? ` from ${last.mailbox.split("@")[0]}@` : "";
    const label = (who ? "Reply to " + who : "Reply") + via;
    field.placeholder = label + "…";
    field.setAttribute("aria-label", label);
  } else if (!field.dataset.replyMessage) {
    field.placeholder = "Reply…";
    field.setAttribute("aria-label", "Reply");
  }
  for (const action of qrKeep.el.querySelectorAll(".qr-more")) action.disabled = !t.messages?.length;
  return qrKeep.el;
}
function qrDrafts() {
  if (S.qrDrafts) return S.qrDrafts;
  const owner = currentMailOwner();
  const key = owner && draftKey(QR_KEY, owner);
  const current = () => DEMO || !!owner && owner === currentMailOwner();
  let kept = null;
  try { if (key) kept = JSON.parse(localStorage.getItem(key) || "null"); } catch {}
  if (!kept || typeof kept !== "object" || Array.isArray(kept)) kept = {};
  for (const [id, d] of Object.entries(kept)) if (typeof d?.text !== "string" || !d.text || !(Date.now() - d.at < 14 * 864e5)) delete kept[id];
  const save = () => { try { if (key && current()) localStorage.setItem(key, JSON.stringify(kept)); } catch {} };
  const scope = (id) => {
    const draft = current() && kept[id];
    return draft ? draft.composeId || `reply-${draft.at}-${id}`.slice(0, 64) : null;
  };
  return (S.qrDrafts = {
    get: (id) => current() ? kept[id]?.text : undefined,
    scope,
    set: (id, text) => {
      const composeId = scope(id) || crypto.randomUUID?.() || `reply-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      kept[id] = { text, at: Date.now(), composeId };
      save();
    },
    delete: (id) => (delete kept[id], save()),
  });
}

function buildQuickReply(t) {
  // (what's typed is kept for each conversation, so a redraw, or going to another and back, never loses it; it goes
  // once the reply's on its way, and comes back if it couldn't be)
  const drafts = qrDrafts();
  // (Return on the keyboard makes a new line, as it does in a message, and says so; the arrow beside it sends)
  const field = h("textarea.qr-field", { rows: 1, enterkeyhint: "enter" });
  field.value = drafts.get(t.id) || "";
  const send = h("button.qr-send", { type: "button", "aria-label": "Send", disabled: true }, icon("arrowUp"));
  const grow = () => {
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 120)}px`;
    send.disabled = !field.value.trim();
  };
  field.addEventListener("input", () => { if (field.value) drafts.set(t.id, field.value); else drafts.delete(t.id); grow(); });
  if (field.value) requestAnimationFrame(grow);
  const go = () => {
    const text = field.value.trim();
    if (!text) return;
    const draftId = drafts.scope(t.id);
    field.value = "";
    grow();
    field.blur();
    let queued = false;
    withReplyTarget(t.id, (m) => {
      const c = replyDraft(m, "reply");
      const sig = sigFor(c.from);
      c.text = sig ? `${text}\n\n${sig}` : text;
      if (!DEMO && draftId) c.draftId = c.composeId = draftId;
      queueSend(c);
      queued = true;
      drafts.delete(t.id);
    }, field.dataset.replyMessage).then(() => {
      if (queued) return;
      drafts.set(t.id, text);
      if (field.isConnected && !field.value) { field.value = text; grow(); }
    });
  };
  send.addEventListener("click", go);
  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) (e.preventDefault(), go());
  });
  let expanding = false;
  async function expand() {
    if (expanding) return;
    expanding = true;
    const words = field.value;
    const selection = [field.selectionStart, field.selectionEnd, field.selectionDirection];
    const current = () => !sheetState && field.isConnected && S.thread?.id === t.id && field.value === words && (S.layout !== "phone" || S.depth > 0);
    try {
      await withReplyTarget(t.id, m => {
        if (!current()) return;
        return openCompose({ ...replyDraft(m, "reply"), text: words, quickSelection: selection,
          onQuickOwned() {
            if (drafts.get(t.id) === words) drafts.delete(t.id);
            if (field.value === words) { field.value = ""; grow(); }
          }
        }, current);
      }, field.dataset.replyMessage);
    } finally { expanding = false; }
  }
  return h(
    "div.qr.glass",
    h("button.qr-more", { type: "button", "aria-label": "Reply options", "aria-haspopup": "menu", title: "Reply options", disabled: !!t.loading, onclick: (e) => replyMenu(e.currentTarget, expand) }, icon("reply")),
    field,
    send
  );
}

function renderDetail({ keepScroll } = {}) {
  if (!els.detail) return;
  const t = S.thread;
  renderDetailChrome();
  els.detailEmpty.style.display = t ? "none" : "";
  const top = els.detailScroll.scrollTop;
  if (!t) {
    setKids(els.detailScroll);
    return;
  }
  const content = h(
    "div",
    { class: keepScroll ? null : "content-in" },
    convHead(t),
    // (a booking Mail spotted in it, Mail on Your Day: the strip, parts/spot.js)
    t.spots?.length ? spotSlot(t) : null,
    // Newest first, with older messages opened individually.
    t.failed ? loadFailed(t.failed, () => openThread(t.id, { fromNav: true }))
      : t.loading || !t.messages ? h("div.load-more", h("div.spinner")) : h("div.msgs", t.messages.map(messageCard))
  );
  setKids(els.detailScroll, content);
  els.detailScroll.scrollTop = keepScroll ? top : 0;
  els.detail.classList.toggle("scrolled", els.detailScroll.scrollTop > 28);
}

const spotSlot = (t) => { const el = h("div.spot-slot"); fromPart("spot", "strip", { quiet: true })(el, t); return el; };

// Only the conversation's heading again (flagged, Later, People or Updates), leaving its messages as they are
function renderConvHead() {
  const old = els.detailScroll?.querySelector(".conv-head");
  if (!old || !S.thread) return renderDetail({ keepScroll: true });
  // (with the focus, flagged by its key say: the focus kept on it)
  const had = old === document.activeElement, el = convHead(S.thread);
  old.replaceWith(el);
  if (had) el.focus({ preventScroll: true });
}

// Only one message again (opened or closed, remote images loaded); the others' frames keep their place
function renderCard(id) {
  const m = S.thread?.messages?.find((x) => x.id === id);
  const old = els.detailScroll?.querySelector(`.mcard[data-mid="${CSS.escape(id)}"]`);
  if (!m || !old) return renderDetail({ keepScroll: true });
  old.replaceWith(messageCard(m));
}

function convHead(t) {
  return h(
    "header.conv-head",
    { tabindex: "-1" },
    h("h1.conv-subject", t.subject || "(No Subject)"),
    t.trashed || t.done && !t.sentCopy ? h("div.conv-meta", t.trashed ? "In Trash" : "Done") : null,
    t.snoozeUntil
      ? h(
          "div.later-note",
          icon("clock"),
          h("span", `Comes back ${fmtWhen(t.snoozeUntil)}`),
          h("button", { type: "button", onclick: () => act(t.id, "unsnooze") }, "Bring Back Now")
        )
      : null
  );
}

function messageCard(m) {
  const open = S.expanded.has(m.id);
  const full = S.bodies.get(m.id);
  const me = m.folder === "sent";
  const newest = S.thread?.messages?.[0]?.id === m.id;
  const envelope = full || m;
  const addresses = h("div.msg-addresses", {hidden:newest},
    ...[["From", [envelope.from]], ["To", envelope.to], ["Cc", envelope.cc], ...(me ? [["Bcc", envelope.bcc]] : [])].map(([name, people]) => {
      const value = (people || []).map(p => p?.email).filter(Boolean).join(", ");
      return value ? h("div", name + ": " + value) : null;
    }), h("div", fmtLongDate(m.date)));
  const toLine = [m.to?.length && `to ${m.to.map((p) => (me ? displayName(p) : p.email === m.mailbox ? "you" : displayName(p))).join(", ")}`, m.cc?.length && `cc ${m.cc.map(displayName).join(", ")}`]
    .filter(Boolean)
    .join(" · ");
  return h(
    "article.mcard",
    { "data-mid": m.id, class: [open && "open", m.unread && m.folder === "inbox" && "unread"].filter(Boolean).join(" ") || null },
    open
      ? h(
          "button.msg-head",
          { type: "button", "aria-expanded": newest ? "false" : "true", onclick: event => {
            if (!newest) return toggleMessage(m.id);
            addresses.hidden = !addresses.hidden;
            event.currentTarget.setAttribute("aria-expanded", String(!addresses.hidden));
          } },
          avatar(m.from),
          h("div.msg-meta", h("div.msg-top", h("b", me ? "You" : displayName(m.from)), h("span", fmtListDate(m.date))), h("div.msg-sub", toLine || m.from.email))
        )
      : // (folded: one line, who and what they said)
        h(
          "button.msg-head.folded",
          { type: "button", "aria-expanded": "false", onclick: () => toggleMessage(m.id) },
          avatar(m.from, "fold-av"),
          h("div.msg-line", h("b", me ? "You" : displayName(m.from)), h("span", m.snippet || "")), h("small.msg-date", fmtListDate(m.date))
        ),
    newest ? addresses : open ? h("details.msg-envelope", h("summary", "Message details"), addresses) : null,
    open
      ? full
        ? [messageBody(full), full.attachments?.length ? attachmentsEl(full.attachments) : null]
        : S.bodyErr?.has(m.id)
          ? loadFailed(S.bodyErr.get(m.id), () => { S.bodyErr.delete(m.id); renderCard(m.id); loadBody(m.id).catch(() => {}).finally(() => renderCard(m.id)); })
          : (bodyAgain(m.id), h("div.load-more", h("div.spinner")))
      : null
  );
}

// (open with nothing to show, its body let go to make room for others', say: asked for, and drawn once it's here, if
// it's still open where it was)
function bodyAgain(id) {
  const t = S.thread;
  loadBody(id)
    .catch(() => {})
    .finally(() => S.thread === t && S.expanded.has(id) && els.detailScroll?.querySelector(`.mcard[data-mid="${CSS.escape(id)}"]`) && renderCard(id));
}

async function toggleMessage(id) {
  if (S.expanded.has(id)) S.expanded.delete(id);
  else {
    S.expanded.add(id);
    renderCard(id);
    try {
      await loadBody(id);
    } catch (err) {
      toast(err.message, { error: true });
    }
  }
  renderCard(id);
}

function messageBody(m) {
  if (m.html && m.html.trim()) return htmlFrame(m);
  const lines = (m.text || "").replace(/\r\n/g, "\n").split("\n");
  let cut = lines.findIndex((l, i) => /^\s*>/.test(l) || (ATTRIBUTION.test(l.trim()) && lines.slice(i + 1).some((x) => /^\s*>/.test(x))));
  if (cut > 0 && !lines.slice(0, cut).join("").trim()) cut = -1;
  const render = (ls) =>
    ls
      .map((l) => {
        const e = linkify(escapeHtml(l));
        return /^\s*&gt;/.test(e) ? `<span class="quote">${e.replace(/^\s*(&gt;\s?)+/, "")}</span>` : e;
      })
      .join("\n")
      .replace(/<\/span>\n<span class="quote">/g, "\n");
  if (cut < 0) {
    const html = render(lines).trim();
    return h("div.mail-body", { html: html || '<span style="color:var(--label-2)">This message has no content.</span>' });
  }
  const quoted = h("div.mail-body.quoted", { html: render(lines.slice(cut)).trim(), hidden: true });
  return [
    h("div.mail-body", { html: render(lines.slice(0, cut)).trimEnd() }),
    h("div.quote-row", quoteToggle((show) => (quoted.hidden = !show))),
    quoted,
  ];
}

function htmlFrame(m) {
  const remotePattern = /(src|background)\s*=\s*["']?\s*https?:|url\(\s*["']?https?:/i;
  const hasRemote = remotePattern.test(m.html);
  const allowRemote = S.remoteImages || m._loadRemote;
  const designed = DESIGNED.test(m.html);
  const adaptive = /<body\b[^>]*\bdata-ifl-personal\b/i.test(m.html);
  const csp = allowRemote
    ? "default-src 'none'; img-src 'self' data: https: http:; style-src 'unsafe-inline' https:; font-src data: https:; media-src https:"
    : "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; font-src data:";
  const dark = isDark();
  const css = getComputedStyle(document.documentElement);
  const v = (n) => css.getPropertyValue(n).trim();
  const scheme = designed && !adaptive ? "light" : dark ? "dark" : "light";
  const look = adaptive ? `:root{color-scheme:${scheme}}html,body{margin:0;padding:0}` : designed
    ? `:root{color-scheme:light}
html,body{margin:0;padding:0;background:#fff}
body{padding:16px;font:15px/1.5 -apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif;color:#1c1c1e}
blockquote{margin:8px 0;padding-left:12px;border-left:2px solid #c7c7cc;color:#555}
a{color:#0a84ff}`
    : `:root{color-scheme:${dark ? "dark" : "light"}}
html,body{margin:0;padding:0;background:transparent}
body{padding:14px 20px 8px;font:17px/1.45 -apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif;color:${v("--mail-text")}}
blockquote{margin:8px 0;padding-left:12px;border-left:2px solid ${v("--mail-rule")};color:${v("--mail-quote")}}
a{color:${v("--mail-link")}}
${dark ? `body *{color:inherit!important;background-color:transparent!important}
blockquote{border-left-color:${v("--mail-rule")}!important;color:${v("--mail-quote")}!important}
a,a *{color:${v("--mail-link")}!important}` : ""}`;
  const doc = `<!doctype html><html${adaptive ? ` data-ifl-mail-theme="${scheme}"` : ""}><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="x-dns-prefetch-control" content="off">
<base target="_blank">
<style>
${look}
html,body{touch-action:manipulation}
body{overflow-wrap:anywhere;-webkit-text-size-adjust:100%}
img{max-width:100%;height:auto}
pre{white-space:pre-wrap}
.inflite-q{display:none!important}
.inflite-showq .inflite-q{display:revert!important}
</style></head><body>${cleanMail(m.html)}</body></html>`;

  const frame = h("iframe.mail-frame", {
    style: { colorScheme: scheme },
    title: "Message content",
    sandbox: "allow-same-origin allow-popups allow-popups-to-escape-sandbox",
    referrerpolicy: "no-referrer",
    srcdoc: doc,
  });

  // Sized to its content, without ever collapsing it first (which would throw the reader's scroll back to the top):
  // wide newsletters are shrunk to fit, as in Mail; the height follows the body as images arrive.
  const fit = () => {
    const d = frame.contentDocument;
    if (!d?.body) return;
    const b = d.body.getBoundingClientRect();
    // (a template that holds the body to the page's height, html,body{height:100%}, overflows it instead: the
    // document's own height then says how tall it really is)
    const over = d.documentElement.scrollHeight > frame.offsetHeight + 1 ? d.documentElement.scrollHeight : 0;
    const px = Math.ceil(Math.max(b.bottom + (parseFloat(d.defaultView.getComputedStyle(d.body).marginBottom) || 0), over));
    if (Math.abs(px - frame.offsetHeight) > 1) frame.style.height = `${px}px`;
  };
  let lastWidth = 0;
  const fitWidth = () => {
    const d = frame.contentDocument;
    if (!d?.body) return;
    const avail = frame.clientWidth;
    if (!avail || avail === lastWidth) return fit();
    lastWidth = avail;
    d.body.style.zoom = "";
    const sw = d.documentElement.scrollWidth;
    // (shrunk no further than this, so its words stay readable: what's left is scrolled sideways, in the frame)
    if (sw > avail + 2) d.body.style.zoom = String(Math.max(0.6, avail / sw));
    fit();
  };

  const toggleRow = h("div.quote-row", { hidden: true });
  frame.addEventListener("load", () => {
    const d = frame.contentDocument;
    if (foldQuotes(d)) {
      setKids(
        toggleRow,
        quoteToggle((show) => {
          frame.contentDocument?.documentElement.classList.toggle("inflite-showq", show);
          fit();
        })
      );
      toggleRow.hidden = false;
    }
    lastWidth = 0;
    fitWidth();
    if (!d?.body) return;
    // (images arriving, fonts, quotes shown: whatever changes the body's size)
    const ro = new ResizeObserver(() => (frame.isConnected ? fit() : ro.disconnect()));
    ro.observe(d.body);
    const rw = new ResizeObserver(() => (frame.isConnected ? fitWidth() : rw.disconnect()));
    rw.observe(frame);
    d.addEventListener("load", fit, true);
    // (touched, scrolled sideways or read with the keys in here: the updater waits, as it does for a touch on the page)
    for (const ev of ["pointerdown", "wheel", "keydown", "scroll"]) d.addEventListener(ev, () => (S.readAt = Date.now()), { capture: true, passive: true });
    // (an email address in it, tapped: a message to it, written here rather than in another app)
    d.addEventListener("click", mailtoHere);

  });

  const parts = [];
  if (hasRemote && !allowRemote) {
    parts.push(
      h(
        "div.banner",
        icon("photo"),
        "Remote images are hidden to protect your privacy.",
        h(
          "button",
          {
            onclick: () => {
              m._loadRemote = true;
              renderCard(m.id);
            },
          },
          "Load"
        )
      )
    );
  }
  parts.push(h(`div.mail-frame-wrap${designed ? "" : ".plain"}${adaptive ? ".adaptive" : ""}`, frame), toggleRow);
  return parts;
}

function attachmentsEl(list) {
  const pics = list.filter((a) => kindOf(a) === "image");
  const files = list.filter((a) => kindOf(a) !== "image");
  // (something here the viewer opens: the viewer asked for while nothing else is going on, so the tap doesn't wait)
  if (list.some(kindOf)) warmPart("viewer");
  const shown = pics.slice(0, 6);
  return h(
    "div.attachments",
    pics.length
      ? h(
          "div.gallery",
          { class: `n${Math.min(shown.length, 3)}`, role: "list" },
          shown.map((a, i) =>
            h(
              "button.g-tile",
              { type: "button", role: "listitem", "aria-label": `${a.filename}, ${fmtSize(a.size)}`, onclick: (e) => openViewer(a, e.currentTarget) },
              h("img", { src: a.url, alt: "", loading: "lazy", decoding: "async" }),
              i === shown.length - 1 && pics.length > shown.length ? h("span.g-more", `+${pics.length - shown.length}`) : null
            )
          )
        )
      : null,
    files.length
      ? h(
          "div.files",
          files.map((a) => {
            const kind = kindOf(a);
            const ext = extOf(a.filename);
            const inner = [
              h("span.att-ic", { class: kind ? `k-${kind}` : null, "data-ext": ext.slice(0, 4) || null }, ext && ext.length <= 4 ? h("b", ext) : icon("doc")),
              h("div", attName(a.filename), h("div.att-size", [kind === "pdf" ? "PDF Document" : kind === "video" ? "Video" : null, fmtSize(a.size)].filter(Boolean).join(" · "))),
              icon(kind ? "chevronRight" : "download", "att-go"),
            ];
            if (/\.vcf$/i.test(a.filename) || /^text\/(?:x-)?vcard(?:;|$)/i.test(a.type)) {
              const currentThread=S.thread?.id;
              return h("div.mail-vcard",h("span.mail-card-identity",icon("doc"),h("span",h("small","Contact card"),h("strong",(a.filename || "Contact").replace(/\.vcf$/i,"")))),
                h("div.mail-card-actions",
                h("button.pill",{type:"button",onclick:(e)=>{
                  const anchor=e.currentTarget;
                  return fromPart("sheets", "saveContactAttachment")(a, anchor, currentThread);
                }},"Save to People"),h("a.pill",{href:downloadUrl(a.url),download:a.filename},"Download vCard")));
            }
            return kind
              ? h("button.att", { type: "button", onclick: (e) => openViewer(a, e.currentTarget) }, inner)
              : h("a.att", { href: downloadUrl(a.url), download: a.filename, rel: "noopener" }, inner);
          })
        )
      : null
  );
}

// ---------------------------------------------------------------------------
// The viewer: a conversation's pictures, PDFs and videos, full screen, swiped through, pinched to zoom (parts/viewer.js)
// ---------------------------------------------------------------------------

// (the viewer open: { close, el })
let viewer = null;
function openViewer(a, from) {
  return fromPart("viewer", "openViewer")(a, from);
}

// ---------------------------------------------------------------------------
// Compose: the sheet, its files and sending them are parts/compose.js, loaded the first time it's needed (asked for
// ahead as a conversation opens, or New Message is touched); the reply drafted, the outbox and what's on its way here
// ---------------------------------------------------------------------------

// (the compose sheet open: { c, dirty, close, saveDraft, deleteDraft, … })
let sheetState = null;

// The sheet's fields take the focus within the tap that opens it, so the keyboard comes up on iPhone: a tap before it's
// here holds the keyboard up meanwhile, in a field of its own that the sheet's own takes over from (holdKeyboard)
function openCompose(init, current = () => true) {
  const ready = () => canUseDrafts() && current();
  if (!ready()) return;
  if (PARTS.compose?.mod) return PARTS.compose.mod.openCompose(init);
  if (sheetState) return;
  const held = holdKeyboard();
  return part("compose")
    .then((m) => ready() && m.openCompose(init), partFailed)
    .finally(() => held && (held.el.remove(), (keyHeld = null)));
}
const openDraft = (id) => fromPart("compose", "openDraft")(id);
const requestCloseCompose = () => fromPart("compose", "requestCloseCompose")();
const runSend = (job, o) => fromPart("compose", "runSend")(job, o);
// (a reply from the foot of a conversation: if what sends it can't be had, it's kept, as a message that didn't go is,
// and offered again as Mail next opens)
function queueSend(c, o) {
  if (!canUseDrafts()) return;
  if (PARTS.compose?.mod) return PARTS.compose.mod.queueSend(c, o);
  part("compose").then((m) => canUseDrafts() && m.queueSend(c, o), (err) => (keepUnsent(c), partFailed(err)));
}
// What the outbox kept from before, offered (parts/compose.js), only if it kept anything. → whether anything was said
async function offerOutbox() {
  if (!(await outbox.all()).length || !canUseDrafts()) return false;
  const compose = await part("compose").catch(() => null);
  return canUseDrafts() && compose?.offerOutbox();
}

// (a field holding the keyboard up for a part on its way, on a touch screen, and what had the focus before it: the
// part's sheet gives the focus back there as it closes, as it would have without it)
let keyHeld = null;
function holdKeyboard() {
  if (!matchMedia("(pointer: coarse)").matches) return null;
  const el = h("input.kb-hold", { type: "text", tabindex: "-1", "aria-hidden": "true", autocomplete: "off",
    style: { position: "fixed", top: "0", left: "0", width: "1px", height: "1px", opacity: "0", border: "0", padding: "0", fontSize: "16px", pointerEvents: "none" } });
  keyHeld = { el, from: document.activeElement };
  document.body.append(el);
  el.focus({ preventScroll: true });
  return keyHeld;
}
const focusedBefore = () => (keyHeld && document.activeElement === keyHeld.el ? keyHeld.from : document.activeElement);
let demoUnsent = null;
function readUnsent(owner) {
  try { return DEMO ? demoUnsent : JSON.parse(localStorage.getItem(draftKey(UNSENT, owner)) || "null"); } catch { return null; }
}
function keepUnsent(c, owner = currentMailOwner(), { ifEmpty = false } = {}) {
  if (!owner && !DEMO) return false;
  if (ifEmpty && readUnsent(owner)) return false;
  const { mode, from, to, cc, bcc, subject, text, quote, inReplyTo, references, threadId, draftId, draftRevision, composeId } = c;
  const stamp = crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const draft = { mode, from, to, cc, bcc, subject, text, quote, inReplyTo, references, threadId, draftId, draftRevision, composeId, stamp, at: Date.now() };
  if (DEMO) { demoUnsent = draft; return stamp; }
  try { localStorage.setItem(draftKey(UNSENT, owner), JSON.stringify(draft)); return stamp; } catch { return false; }
}
function forgetUnsent(stamp) {
  const owner = currentMailOwner();
  if (!stamp || (!owner && !DEMO) || readUnsent(owner)?.stamp !== stamp) return;
  if (DEMO) { demoUnsent = null; return; }
  try { localStorage.removeItem(draftKey(UNSENT, owner)); } catch {}
}
function offerUnsent() {
  const owner = currentMailOwner();
  if (!owner && !DEMO) return;
  const u = readUnsent(owner);
  if (!u?.stamp) return;
  if (!(Date.now() - u.at < 14 * 864e5)) return forgetUnsent(u.stamp);
  toast(u.subject ? `“${u.subject.slice(0, 40)}” wasn’t sent or saved` : "A message wasn’t sent or saved", { icon: "drafts", actionLabel: "Open", duration: 9000, action: () => {
    openCompose(u, () => owner === currentMailOwner() && readUnsent(owner)?.stamp === u.stamp);
  } });
}

// The outbox: each message sent from here (waiting out its few seconds of Undo, on its way, or not sent), kept on this
// device with its files (in IndexedDB, as localStorage can't hold them) till Mail has it: so closing Mail, iOS putting
// it away, or an update loses none of them, and each is offered again as Mail next opens (offerOutbox). Where the
// browser keeps nothing, or doesn't answer, the one copy above as before (job.kept: whether the outbox has it); never in
// the demo, whose page shares this address's storage with the real Mail
const outbox = (() => {
  let db = null;
  const writes = new Map();
  function write(owner, id, operation) {
    const key = `${owner}:${id}`;
    const task = (writes.get(key) || Promise.resolve()).then(operation);
    writes.set(key, task);
    return task.finally(() => { if (writes.get(key) === task) writes.delete(key); });
  }
  const open = () =>
    (db ||= Promise.race([
      new Promise((ok, no) => {
        // A new database keeps older pages and ownerless entries outside this journal.
        const r = indexedDB.open("mail-outbox", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("outbox", { keyPath: ["owner", "id"] }).createIndex("owner", "owner");
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      }),
      wait(3000).then(() => null),
    ]).catch(() => null));
  // (one request, in a transaction of its own: its answer once it's written, or null if it couldn't be)
  const one = async (mode, ask) => {
    if (DEMO || typeof indexedDB === "undefined") return null;
    const d = await open();
    if (!d) return null;
    return new Promise((ok) => {
      try {
        const t = d.transaction("outbox", mode), r = ask(t.objectStore("outbox"));
        t.oncomplete = () => ok(r?.result ?? null);
        t.onerror = t.onabort = () => ok(null);
      } catch {
        ok(null);
      }
    });
  };
  return {
    async keep(id, record) {
      const owner = currentMailOwner();
      if (!owner) return null;
      // An accepted write can finish in its original owner's partition after a session change.
      const snapshot = record().catch(() => null);
      return write(owner, id, async () => {
        const kept = await snapshot;
        return kept && one("readwrite", s => s.put({ ...kept, owner }));
      });
    },
    drop(id) {
      const owner = currentMailOwner();
      return owner && write(owner, id, () => one("readwrite", s => owner === currentMailOwner() ? s.delete([owner, id]) : null));
    },
    async all() {
      const owner = currentMailOwner();
      if (!owner) return [];
      const records = await one("readonly", s => owner === currentMailOwner() ? s.index("owner").getAll(owner) : null);
      if (!records || owner !== currentMailOwner()) return [];
      for (const { c } of records) c.attachments = c.attachments.map(({ bytes, ...attachment }) => ({
        ...attachment, file: bytes ? new Blob([bytes], { type: attachment.type }) : null,
      }));
      return records;
    },
  };
})();


function confirmMenu(anchor, title, label, { destructive } = {}) {
  return new Promise((resolve) => {
    showMenu(anchor, [
      { label, destructive, icon: destructive ? "trash" : "arrowUp", action: () => resolve(true) },
      { label: "Cancel", action: () => resolve(false) },
    ], { title });
    // closeMenu runs just before the chosen action. Let that action settle first,
    // then cancel any unresolved confirmation on Escape, Tab or dismissal.
    menuState.onClose = () => queueMicrotask(() => resolve(false));
  });
}

// Don't lose a queued message if the app is closed or put away during the undo window: it goes at once (iOS often only
// suspends a Home Screen app as it's put away, with no pagehide; it's in the outbox meanwhile either way)
function sendNow() {
  if (sheetState?.dirty()) sheetState.keepDraft();
  for (const job of pendingSends) {
    clearTimeout(job.timer);
    runSend(job, { keepalive: true });
  }
}
window.addEventListener("pagehide", sendNow);
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && sendNow());

// An email address tapped (a mailto: link, in a message or in its text, linkify): a message to it, written here, not
// in another app (or an alert that there's no mail app)
function mailtoHere(e) {
  const a = e.target.closest?.("a[href]");
  const draft = a && mailtoDraft(a.getAttribute("href"));
  if (!draft) return;
  e.preventDefault();
  if (!sheetState) openCompose(draft);
}
document.addEventListener("click", mailtoHere);

// ---------------------------------------------------------------------------
// Keyboard shortcuts (iPad with a keyboard, desktop)
// ---------------------------------------------------------------------------

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (menuState) return closeMenu();
    if (sheetState) return requestCloseCompose();
    if (setState) return setState.back();
    if (S.layout === "phone" && S.depth > 0) return goBack();
  }
  const typing = e.target.closest?.("input,textarea,[contenteditable]");
  // (z, or ⌘Z, while a toast offers Undo: undone from wherever the keyboard is, as its button's at the page's end)
  if (toastNow?.undo && (e.key === "z" || e.key === "Z") && !e.shiftKey && !e.altKey && !typing && !sheetState && !setState && !menuState)
    return e.preventDefault(), toastNow.undo();
  if (typing || sheetState || setState || menuState || e.metaKey || e.ctrlKey || e.altKey || !els.list) return;
  // (a row with the focus: what's done is done to its conversation, not the one that's open; to nothing, on a draft's)
  const row = els.rows?.contains(document.activeElement) ? document.activeElement.closest(".row") : null;
  const t = row ? S.threads.find((x) => x.id === row.dataset.id) || null : S.thread && !S.thread.loading ? S.thread : null;
  const k = e.key;
  if (k === "c" || k === "n") return e.preventDefault(), openCompose();
  if (k === "/") return e.preventDefault(), els.searchInput.focus();
  if (k === "1") return setCategory("people");
  if (k === "2") return setCategory("updates");
  // (the arrows scroll what's being read, where the focus is in it; j and k always go to the next and the one before)
  if ((k === "ArrowDown" || k === "ArrowUp") && els.detail?.contains(document.activeElement)) return;
  if (k === "j" || k === "ArrowDown") {
    e.preventDefault();
    if (S.selectedId) stepThread(1);
    else if (S.threads[0]) openThread(S.threads[0].id);
    return;
  }
  if (k === "k" || k === "ArrowUp") return e.preventDefault(), stepThread(-1);
  if (!t) return;
  if (["r", "a", "f"].includes(k)) {
    e.preventDefault();
    const mode = k === "r" ? "reply" : k === "a" ? "replyAll" : "forward";
    return withReplyTarget(t.id, (m) => openCompose(replyDraft(m, mode)), row && S.lens === "sent" ? t.latestId : undefined);
  }
  if (!["e", "#", "Delete", "u", "l"].includes(k)) return;
  // (the conversation done with from its own page, on a phone, going back to the list: again, nothing (leaveThread))
  if (t.id === S.leaving) return;
  if (row) keepRowFocus(row);
  if (k === "e") return act(t.id, leadAction(t).act);
  if (k === "#" || k === "Delete") return t.trashed ? confirmDelete(row || els.detailToolbar, t.id) : act(t.id, "trash");
  if (k === "u") return act(t.id, t.unread ? "read" : "unread");
  if (k === "l") return act(t.id, t.starred ? "unflag" : "flag");
});

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

// Signing in happens on inflite's sign-in page (auth.inflite.ai, beside the account's page). Mail sends you there with
// the hash of a word it keeps in this tab; the page sends you back with a code that's good once, and only with that
// word. Signing out ends there too, which says so and offers the way back. (Locally, the account's page does both.)
let accountOrigin = "";
const authOrigin = () => /(^|\.)inflite\.ai$/.test(location.hostname) ? "https://inflite.ai/auth" : (/\/\/account\.localhost(:|$)/.test(accountOrigin) ? accountOrigin : accountOrigin.replace("//account.", "//auth."));

function onSignedOut(access) {
  if (mailJournalOpen || !document.querySelector(".login")) showGate(access);
}

// (in the hub's frame, the word kept just the same, in this tab, and the hub asked to make the trip, the whole window
// to the sign-in page, which is never framed: the code comes back to the hub's /mail/, which hands it to this frame.
// With no hub answering there, Mail on its own, in a window of its own, to sign in as ever: no word's made, as it
// couldn't go with it. → whether the trip was asked)
async function goToAccount() {
  if (EMBED && !hubHeard) return window.open(MAIL_PAGE, "_blank", "noopener"), false;
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const ask = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  try {
    sessionStorage.setItem(VERIFIER_KEY, verifier);
  } catch {}
  if (EMBED) return toHub({ ifl: "signin", ask });
  const back = `${location.origin}/`;
  location.assign(`${authOrigin()}/#${new URLSearchParams({ signin: "mail", ask, back })}`);
  return true;
}

// Back from the account's page with a code: swapped for the site's sign-in. Returns the session, or null.
async function finishSignIn() {
  const p = new URLSearchParams(location.hash.slice(1));
  const code = p.get("signin");
  if (!code) return null;
  try {
    history.replaceState(history.state, "", location.pathname + location.search);
  } catch {}
  let verifier = null;
  try {
    verifier = sessionStorage.getItem(VERIFIER_KEY);
    sessionStorage.removeItem(VERIFIER_KEY);
  } catch {}
  if (!verifier) return null;
  return api.handback(code, verifier);
}

// Signed out (or not let in): as the site's other apps have it, the mark high on the page, out of a glow; the name a
// letter at a time; a line; and Sign in at the foot, pulsing gently. Mail's own scene along the bottom: soft clouds and
// a paper plane flying its dotted route. again: shown before in this visit (after signing out): no slow start.
function showGate(access = "signin", { user, error } = {}) {
  IFL.warm();                  // (Sign in's connection to the sign-in page made ahead, while it's on the screen)
  clearInterval(pollTimer);
  forgetMail();
  const g = GATE[access] || GATE.signin;
  const who = user && access !== "signin" ? `Signed in as @${user.handle}` : "";
  const go = h(
    "button.w-go.ifl-go",
    {
      type: "button",
      onclick: () => {
        go.disabled = true;
        if (access === "offline") startAgain();
        // (the account's page is never framed: from the hub's frame, opened on its own)
        else if (access === "passkey") EMBED ? window.open(`${accountOrigin}/`, "_blank", "noopener") : location.assign(`${accountOrigin}/`);
        else goToAccount();
        // (in the hub's frame, the page stays: Sign In can be tapped again in a moment, should the hub not have gone)
        if (EMBED && access !== "offline") setTimeout(() => (go.disabled = false), 4000);
      },
    },
    g.button
  );
  const again = !!showGate.shown;
  showGate.shown = true;
  ensureSky();
  const login = h(
    `div.login.welcome.ifl-in${again ? ".again" : ""}`,
    { role: "main", "aria-labelledby": "login-title", "data-access": access },
    flightScene(),
    // (where each part sits is InFlite's way in, shared by every app: copied into app.css from the georgefarrowgreen
    // repository's .tools/inflite/signin.css by its .tools/signin.mjs)
    h(
      "div.w-top.ifl-top",
      h("div.wlogo.ifl-logo", h("img.mark", { src: "/icon.svg", alt: "", width: 96, height: 96 })),
      h("h1.wtitle.ifl-title", { id: "login-title", "aria-label": "Mail" }, [..."Mail"].map((c) => h("span", { "aria-hidden": "true" }, c))),
      g.text ? h("p.tagline.ifl-tagline", g.text) : null
    ),
    h(
      "div.w-cta.ifl-cta",
      error || who ? h("p.said", { role: error ? "alert" : "status" }, error || who) : null,
      // (InFlite, whose one account signs you in to every app: its mark and name, over Sign in)
      h("p.wbrand.ifl-brand", h("img", { src: "/inflite.svg", alt: "", width: 22, height: 22 }), "Powered by InFlite"),
      go
    )
  );
  document.querySelector(".login")?.remove();
  document.body.append(login);
  document.title = "Mail";
}

// Signed out: nothing of the mailbox stays on screen or in memory (the app, any open sheet or menu, what was loaded)
function forgetMail() {
  // (a message being written kept first: it's offered again once signed in)
  if (mailJournalOpen && sheetState?.dirty()) sheetState.keepDraft(mailOwner);
  mailJournalOpen = false;
  clearInterval(sheetState?.keepT);
  for (const job of [...pendingSends, ...S.failedSends]) {
    job.cancelled = job.gone = true;
    clearTimeout(job.timer);
    job.letGo?.();
  }
  pendingSends.clear();
  PARTS.compose?.mod?.releaseDrafts?.();
  S.failedSends = [];
  S.qrDrafts = qrKeep = null;
  S.listToken++;
  S.detailToken++;
  viewer?.close({ immediate: true });
  closeMenu(true);
  document.querySelectorAll(".sheet, .sheet-scrim, .toast, .viewer.closing").forEach((el) => el.remove());
  document.body.classList.remove("sheet-open", "dragging", "moving");
  sheetState = null;
  clearTimeout(toastTimer);
  toastEl = toastNow = null;
  document.getElementById("app")?.remove();
  for (const k of Object.keys(els)) delete els[k];
  Object.assign(S, { me: null, counts: {}, threads: [], drafts: [], thread: null, selectedId: null, query: "", address: null, version: null, prefetch: null, depth: 0, listErr: null });
  S.bodies.clear();
  S.expanded.clear();
  try {
    if (!EMBED) navigator.clearAppBadge?.();
  } catch {}
}

async function enter() {
  const login = document.querySelector(".login");
  await boot();
  if (!canUseDrafts()) return;
  // (what didn't go last time, from the outbox; else a message that was being written)
  // (not the one copy, though, while it's a message being written or waiting out its Undo: that's this one, not last time's)
  setTimeout(() => offerOutbox().then((said) => said || sheetState || pendingSends.size || offerUnsent()), 1200);
  if (login) {
    login.style.transition = "opacity .5s var(--ease), transform .6s var(--ease)";
    login.style.opacity = "0";
    login.style.transform = "scale(1.06)";
    setTimeout(() => login.remove(), 500);
  }
}
let partTries = 0;
function part(name) {
  const p = (PARTS[name] ||= { mod: null, loading: null });
  if (p.mod) return Promise.resolve(p.mod);
  // (asked again after it couldn't be had, by another address: a browser can keep a module that failed as failed)
  return (p.loading ||= import(`/parts/${name}.js?b=${encodeURIComponent(BUILD)}${partTries ? `&r=${partTries}` : ""}`).then(
    (m) => (p.mod = m.default(partsContext())),
    (err) => {
      p.loading = null;
      partTries++;
      throw err;
    }
  ));
}
// (one of a part's functions: at once where the part's here, as a tap needs it (a field focused, so the keyboard comes
// up; notifications asked for, while the tap still counts as one); else once it's come. quiet: nothing said if it
// can't be had, for what Mail does by itself)
const fromPart = (name, fn, { quiet } = {}) => (...args) => {
  const p = PARTS[name];
  if (p?.mod) return p.mod[fn](...args);
  return part(name).then((m) => m[fn](...args), (err) => (quiet ? undefined : partFailed(err)));
};
// (asked for while nothing else is going on)
function warmPart(name) {
  if (PARTS[name]?.mod || PARTS[name]?.loading) return;
  const go = () => part(name).catch(() => {});
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2500 });
  else setTimeout(go, 1200);
}
// A part that couldn't be had: offline, with none kept, said as anything else that needs Mail is; this Mail no longer
// the one deployed, the new one put in now, where you are kept (IFL.updates); else, as when Mail can't be reached
async function partFailed() {
  if (navigator.onLine === false) return toast("You’re offline.", { error: true });
  const v = await api.version().catch(() => null);
  if (v?.app && v.app !== BUILD) {
    IFL.offer(v.app, v.min);
    if (IFL.updateReady()) return IFL.update();
  }
  toast("Couldn’t reach Mail. Try again in a moment.", { error: true });
}

// What a part uses of Mail's own: given once, as the first is loaded. What changes as Mail goes (a menu open, a sheet,
// the viewer) read, and set, through it as it is now
let partsCtx = null;
const rowActions = fromPart("sheets", "rowActions");
const rowMoreMenu = fromPart("sheets", "rowMoreMenu");
const detailMenu = fromPart("sheets", "detailMenu");
const replyMenu = fromPart("sheets", "replyMenu");
const contactCard = fromPart("sheets", "contactCard");
const laterMenu = fromPart("sheets", "laterMenu");
const confirmDelete = fromPart("sheets", "confirmDelete");
const emptyTrash = fromPart("sheets", "emptyTrash");
const markAllRead = fromPart("sheets", "markAllRead");
function partsContext() {
  return (partsCtx ||= {
    contactCard, icon, h, setKids, avatar, displayName, locale, debounce, wait, dayMs, fmtSize, extOf, kindOf, downloadUrl,
    textToHtml, htmlToText, parseAddress, EMAIL_RE, dataBlob,
    IFL, DEMO, STANDALONE, PUSH_OK, ApiError, api, S, els, ADDR_COLORS, RECENT_KEY,
    showMenu, closeMenu, confirmMenu, undoFor, toast, sigFor, addrColor, mine, focusedBefore,
    renderListChrome, loadList, refreshCounts, openThread, retryFailed, runSearch,
    withReplyTarget, openCompose, replyDraft, leadAction,
    keepUnsent, forgetUnsent, outbox, pendingSends, canUseDrafts,
    act, closeOpenSwipe, fmtWhen, editing, edited, leaveThread, removeRow, renderRows, renderDetail, listAsk,
    get menuState() { return menuState; },
    set menuState(v) { menuState = v; },
    get sheetState() { return sheetState; },
    set sheetState(v) { sheetState = v; },
    get setState() { return setState; },
    set setState(v) { setState = v; },
    get swReg() { return swReg; },
    set swReg(v) { swReg = v; },
    get viewer() { return viewer; },
    set viewer(v) { viewer = v; },
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

let pollTimer = null;
let polling = false, pollAfterResume = false;

async function boot() {
  const last = store.get("lens", "people");
  if (["people", "updates", "later", "flagged", "done", ...Object.keys(MAILBOXES)].includes(last)) S.lens = last;
  applyLens();
  const params = listAsk();
  S.prefetch = { params, res: api.threads(params) };
  S.prefetch.res.catch(() => {});
  const [me, counts, v] = await Promise.all([api.me(), api.counts(), api.version().catch(() => null)]);
  if (!canUseDrafts()) return;
  S.version = v?.v;
  S.build = v?.build || null;
  S.me = me;
  // (its version, said once when it's new, as every app does, with what's new)
  IFL.built("mail", BUILD, NEWS);
  // (a new version put in by itself, the same in every app: never while you're writing, sending, swiping, searching or
  // in a menu or sheet; the conversation you were in kept for it, in the address, and opened again. The version
  // deployed is handed over as Mail syncs: poll, below)
  IFL.updates({ app: "mail", build: BUILD, url: "/api/version", field: "app", files: ["/", "/app.js", "/app.css", "/theme.js"],
    // (reading counts as touching it: scrolling a message, or touching it, happens in its own frame, out of the
    // updater's sight; and the viewer open, a film playing in it say, needs no touching at all)
    busy: () => !!(sheetState || setState || pendingSends.size || menuState || viewer || S.swiping || openSwipe || S.searching ||
      Date.now() - S.readAt < (window.__iflQuiet || 60e3) || els.detailToolbar?.querySelector(".qr-field")?.value.trim()),
    save: () => {
      const at = S.thread && !S.thread.loading ? `#thread=${encodeURIComponent(S.thread.id)}` : "";
      try { history.replaceState(null, "", location.pathname + location.search + at); } catch {}
      return null;
    } });
  if (v?.app) IFL.offer(v.app, v.min);
  globalThis.InFliteAppearance?.fromApp(me.account);
  if (me.account?.appearance) lookOf(me.account.appearance);
  S.counts = counts;
  if (!els.list || !els.list.isConnected) build();
  else {
    renderNavButtons();
    renderListChrome();
  }
  hist("replaceState", { depth: 0 });
  S.depth = 0;
  setPositions();
  updateBadge();
  await loadList();
  if (!canUseDrafts()) return;
  setupPush();
  // (opened at its settings, from the account page)
  if (location.hash === "#settings") {
    try {
      history.replaceState(history.state, "", location.pathname + location.search);
    } catch {}
    openSettings();
  }
  // (opened from a notification)
  if (/thread=/.test(location.hash)) {
    const url = location.href;
    try {
      history.replaceState(history.state, "", location.pathname + location.search);
    } catch {}
    openFromUrl(url);
  }
  clearInterval(pollTimer);
  pollTimer = setInterval(poll, 30000);
}

async function poll() {
  if (polling || document.hidden || !S.me || !canUseDrafts()) return;
  const owner = currentMailOwner();
  polling = true;
  try {
    if (!DEMO) {
      let session;
      try { session = await api.session(); } catch (err) {
        if (owner === currentMailOwner() && !err.status) {
          S.offline = true;
          renderListChrome();
        }
        return;
      }
      if (owner !== currentMailOwner()) return;
      if (session?.access !== "ok" || session.user?.id !== owner) {
        onSignedOut(session?.access && session.access !== "ok" ? session.access : "signin");
        return;
      }
    }
    await refreshMailbox();
  } finally {
    polling = false;
    if (pollAfterResume) {
      pollAfterResume = false;
      queueMicrotask(poll);
    }
  }
}

async function refreshMailbox() {
  renderListChrome();
  if (S.swiping || openSwipe || S.loading) return;
  // (nothing has changed since last time: nothing more to ask. The version's taken as seen only once the list it
  // brought has landed: a list put aside (by a page more being asked for, say) is asked for again next time)
  let seen;
  try {
    const { v, build, app } = await api.version();
    if (!canUseDrafts()) return;
    if (S.offline) ((S.offline = false), renderListChrome());
    // (the Mail deployed, handed to the updater every app shares: IFL.updates)
    if (app) IFL.offer(app);
    S.build ||= build;
    // (unless the list couldn't be loaded last time: asked for again now Mail's answering)
    if (v && v === S.version && !S.listErr) {
      S.updatedAt = Date.now();
      return renderListChrome();
    }
    seen = v;
  } catch (err) {
    // (no answer at all, rather than an error from Mail: offline)
    if (!err.status) ((S.offline = true), renderListChrome());
  }
  if (!canUseDrafts()) return;
  const before = S.counts.people?.unread || 0;
  await refreshCounts();
  if (!canUseDrafts()) return;
  const loaded = S.query || await loadList({ quiet: true });
  if (!canUseDrafts()) return;
  if (loaded) S.version = seen ?? S.version;
  await refreshThread();
  if (!canUseDrafts()) return;
  const after = S.counts.people?.unread || 0;
  // (new conversations in People, while looking elsewhere)
  if (after > before && (S.lens !== "people" || S.filter !== "all")) toast(`${after - before} New in People`, { icon: "person" });
}

function resumeMail() {
  if (document.hidden || !S.me) return;
  if (polling) pollAfterResume = true;
  else poll();
}
document.addEventListener("visibilitychange", resumeMail);
window.addEventListener("focus", resumeMail);
window.addEventListener("pageshow", event => { if (event.persisted) resumeMail(); });

window.addEventListener("resize", () => {
  if (els.list) updateLayout();
});

async function start() {
  let s;
  try {
    // (the demo's mail, made up, put in first: parts/demo.js)
    if (DEMO && !api.session) Object.assign(api, (await part("demo")).demoApi());
    let error = null;
    try {
      s = await finishSignIn();
    } catch (err) {
      error = err.message;
    }
    s ||= await api.session();
    accountOrigin = /(^|\.)inflite\.ai$/.test(location.hostname) ? "https://inflite.ai/account" : s.accountOrigin || accountOrigin;
    if (s.user?.appearance) lookOf(s.user.appearance);
    if (s.access !== "ok") return showGate(s.access, { user: s.user, error });
    if (!DEMO) {
      const owner = s.user?.id;
      if (typeof owner !== "string" || !owner) return showGate("offline", { error: "Mail is updating. Try again in a moment." });
      if (mailOwner && mailOwner !== owner) return showGate("signin");
      mailOwner = owner;
      mailJournalOpen = true;
      try { localStorage.setItem(MAIL_OWNER, owner); } catch {}
    }
    await enter();
    if (ASK_NOTIFY) {
      ASK_NOTIFY = false;
      setTimeout(askNotify, 600);
    }
  } catch (err) {
    // (no answer, or Mail or the account not answering: said so, with Try Again, and tried again by itself as the
    // connection comes back, rather than sent off to sign in when you're signed in already)
    if (!s) showGate(!err.status || err.status >= 500 ? "offline" : "signin", { error: err.message || "Can’t reach Mail right now." });
    else toast(err.message || "Can’t reach Mail right now.", { error: true, actionLabel: "Try Again", duration: 120000, action: () => location.reload() });
  }
}

// (Mail couldn't be reached as it opened: tried again from Try Again, as the connection comes back, or as Mail's
// brought back to the screen, once at a time)
let starting = null;
function startAgain() {
  if (starting || !document.querySelector('.login[data-access="offline"]')) return;
  starting = start().finally(() => (starting = null));
}
addEventListener("online", startAgain);
document.addEventListener("visibilitychange", () => !document.hidden && startAgain());

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
