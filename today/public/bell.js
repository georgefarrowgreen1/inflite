// The root worker owns this device's notification history and unread count. The inbox opens that history
// without changing it. Opening a notification marks its row read, and clearing a row removes it with Undo.
// The rows by day (Today, Yesterday, Earlier); several from one app that open in the same place (a conversation, a
// share, a place's weather) on the same day are one row, the newest, with "+2" to show the rest.
//   createBell(F, { count(n), go(url), settings(), actions(note) → [{ id, label, icon?, run() }] }) → { open(), refresh(), destroy() }
//   when(at, now, spoken) → "Now" | "5m" | "11:02" | "Yesterday" | "Mon" | "7 Nov"
//   group(list, now) → [{ key: "today" | "yesterday" | "earlier", label, stacks: [{ key, head, rest }] }]
//   draw(box, list, { ui, now, fresh, shown, open(ns, row, destination), clear(ns, row, dir), more(key) })
// Nothing here but builders through F.ui (data as text only) and custom properties set by setProperty; no storage of
// its own.

import { canonicalAppId } from "./roof/router.js";

const DAY = 864e5;
const UNDO_MS = 10000;
const formats = new Map();
function fmt(options) {
  const key = JSON.stringify(options);
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(undefined, options));
  return formats.get(key);
}
const startOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const daysAgo = (at, now) => Math.round((startOf(now) - startOf(at)) / DAY);
const NAME = { hive: "Hive", chat: "Chat", chats: "Chat", weather: "Weather", markets: "Markets", fitness: "Fitness", mail: "Mail", today: "Today", account: "Account" };
// (as it's shown, or as VoiceOver says it: "5 minutes ago", "Monday", "7 November")
export function when(at, now = Date.now(), spoken = false) {
  const s = (now - at) / 1000, days = daysAgo(at, now);
  if (s < 60) return spoken ? "Just now" : "Now";
  if (s < 3600) { const m = Math.floor(s / 60); return spoken ? `${m} minute${m === 1 ? "" : "s"} ago` : `${m}m`; }
  if (days <= 0) return fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  if (days === 1) return "Yesterday";
  if (days < 7) return fmt({ weekday: spoken ? "long" : "short" }).format(at);
  return fmt({ day: "numeric", month: spoken ? "long" : "short" }).format(at);
}

// the list (newest first) by day, and in each day those of one app that open in the same place as one stack
const LABEL = { today: "Today", yesterday: "Yesterday", earlier: "Earlier" };
export function group(list, now = Date.now()) {
  const secs = [], sections = new Map(), stacks = new Map();
  for (const n of list) {
    const d = daysAgo(n.at, now), k = d <= 0 ? "today" : d === 1 ? "yesterday" : "earlier";
    let s = sections.get(k);
    if (!s) { s = { key: k, label: LABEL[k], stacks: [] }; sections.set(k, s); secs.push(s); }
    const by = n.url ? `${n.app}|${n.url}|${startOf(n.at)}` : "";
    const st = by && stacks.get(by);
    if (st) st.rest.push(n);
    else {
      const stack = { key: by || `id|${n.id}`, head: n, rest: [] };
      s.stacks.push(stack);
      if (by) stacks.set(by, stack);
    }
  }
  return secs;
}

// Render one row per stack, or each notification when its stack is expanded.
export function draw(box, list, { ui, now = Date.now(), fresh = new Set(), shown = new Set(), empty = "No notifications", open, clear, more = () => {}, actions = () => [], act = (_n, action) => action.run() }) {
  if (!list.length) return box.replaceChildren(ui.el("div", { class: "ifl-nt-none", role: "status" }, ui.icon("bell"), ui.el("p", { text: empty })));
  const row = (n, ns, st, sub) => {
    const k = ns.length - 1, isNew = ns.some((x) => fresh.has(x.id)), app = NAME[canonicalAppId(n.app)] || "";
    const say = [isNew ? "New" : "", n.title, n.body, [app, when(n.at, now, true)].filter(Boolean).join(", "), k ? `${k} more` : ""].filter(Boolean).join(". ");
    const moreCount = sub ? 0 : st?.rest.length || 0;
    let offered = [];
    try {
      const value = actions(n);
      if (Array.isArray(value)) offered = value.filter(a => a && typeof a.id === "string" && /^[a-z][a-z0-9-]{0,47}$/.test(a.id) && typeof a.label === "string" && a.label.trim() && typeof a.run === "function").slice(0, 3);
    } catch (_) {}
    const destination = offered.find(a => a.id === "app");
    const shortcuts = offered.filter(a => a !== destination);
    const navigates = !!destination || (typeof n.url === "string" && n.url.startsWith("/") && !n.url.startsWith("//"));
    const main = ui.el("button", { class: "ifl-nt-main", type: "button", "aria-label": say },
      ui.icon(null, { app: n.app === "chats" ? "chat" : n.app, size: 40 }),
      ui.el("span", { class: "ifl-nt-tx" },
        ui.el("span", { class: "ifl-nt-meta" }, app ? ui.el("span", { class: "ifl-nt-app", text: app }) : null,
          ui.el("time", { class: "ifl-nt-when", datetime: new Date(n.at).toISOString(), text: when(n.at, now) })),
        ui.el("b", { class: "ifl-nt-t", text: n.title || "" }),
        n.body ? ui.el("span", { class: "ifl-nt-b", text: n.body }) : null),
      navigates && !moreCount ? ui.el("span", { class: "ifl-nt-arrow" }, ui.icon("chev")) : null);
    const clearLabel = ns.length > 1 ? `Clear ${ns.length} notifications` : n.title ? `Clear ${n.title}` : "Clear notification";
    const x = ui.el("button", { class: "ifl-nt-x", type: "button", "aria-label": clearLabel, title: clearLabel }, ui.icon("x"));
    const expanded = moreCount > 0 && shown.has(st.key);
    const stackLabel = expanded ? "Collapse notifications" : `${moreCount} more notification${moreCount === 1 ? "" : "s"}`;
    const plus = moreCount
      ? ui.el("button", { class: "ifl-nt-more", type: "button", "aria-expanded": String(expanded), "aria-label": stackLabel, title: stackLabel },
        ui.el("span", { class: "ifl-nt-more-label" }, expanded ? null : `+${moreCount}`, ui.icon("chev")))
      : null;
    const card = ui.el("div", { class: "ifl-nt-card" }, main, plus, x);
    if (shortcuts.length) {
      card.classList.add("has-actions");
      card.append(ui.el("div", { class: "ifl-nt-actions", role: "group", "aria-label": "Notification actions" }, ...shortcuts.map(a => {
        const button = ui.el("button", { class: "ifl-nt-action", type: "button", data: { action: a.id }, "aria-label": `${a.label.slice(0, 80)} · ${String(n.title || app).slice(0, 120)}` }, a.icon ? ui.icon(a.icon) : null, ui.el("span", { text: a.label.slice(0, 80) }));
        button.addEventListener("click", () => { if (!li.dataset.dragged && !li.classList.contains("gone")) act(ns, a, li); });
        return button;
      })));
    }
    const side = () => ui.el("span", {}, ui.icon("trash"), ui.el("span", { text: "Clear" }));
    const li = ui.el("li", { class: `ifl-nt-row${sub ? " sub" : ""}`, data: { id: n.id, stack: st?.key || null, fresh: isNew ? "1" : null } },
      ui.el("div", { class: "ifl-nt-back", "aria-hidden": "true" }, side(), side()), card);
    main.addEventListener("click", () => { if (!li.dataset.dragged) open(ns, li, destination); });
    main.addEventListener("keydown", (e) => { if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); clear(ns, li); } });
    x.addEventListener("click", () => clear(ns, li));
    plus?.addEventListener("click", () => more(st.key));
    swipe(li, card, () => clear(ns, li, li.dataset.dir));
    return li;
  };
  box.replaceChildren(...group(list, now).map((s) => {
    const id = `ifl-nt-h-${s.key}`;
    return ui.el("section", { class: "ifl-nt-sec", data: { day: s.key } },
      ui.el("h3", { class: "ifl-nt-h", id, text: s.label }),
      ui.el("ul", { class: "ifl-nt", role: "list", "aria-labelledby": id }, s.stacks.flatMap((st) => {
        // (a stack shown: a row each, each its own; else the newest, standing for them all)
        if (!shown.has(st.key) || !st.rest.length) return [row(st.head, [st.head, ...st.rest], st, false)];
        return [row(st.head, [st.head], st, false), ...st.rest.map((n) => row(n, [n], st, true))];
      })));
  }));
}

// a row slid away either way: it follows the finger, a little stiffly for the first few pixels; past a third of its
// width, or flicked, it's gone; short of that it comes back. The bin behind grows as it nears the point of going.
const give = (d) => { const a = Math.abs(d); return Math.sign(d) * (a <= 40 ? a * 0.6 : a - 16); };
function swipe(row, card, done) {
  let dragging = false;
  card.addEventListener("pointerdown", (e) => {
    if (dragging || e.isPrimary === false || e.button || row.classList.contains("gone") || e.target.closest?.(".ifl-nt-more, .ifl-nt-x, .ifl-nt-action")) return;
    dragging = true;
    const x0 = e.clientX, y0 = e.clientY, t0 = performance.now(), w = card.offsetWidth || 1, id = e.pointerId;
    let dx = 0, axis = null;
    delete row.dataset.dragged;
    const ac = new AbortController(), o = { signal: ac.signal };
    const reset = () => { ac.abort(); dragging = false; row.classList.remove("dragging", "far"); card.style.setProperty("--dx", "0px"); row.style.setProperty("--p", "0"); setTimeout(() => delete row.dataset.dragged, 0); };
    const move = (m) => {
      if (m.pointerId !== id) return;
      dx = m.clientX - x0;
      if (!axis) {
        const dy = m.clientY - y0;
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) { axis = "x"; try { card.setPointerCapture(id); } catch (_) {} row.classList.add("dragging"); }
        else if (Math.abs(dy) > 8) return reset();
        else return;
      }
      m.preventDefault?.();
      row.dataset.dragged = "1";
      row.dataset.dir = dx < 0 ? "left" : "right";
      card.style.setProperty("--dx", `${give(dx)}px`);
      row.style.setProperty("--p", Math.min(1, Math.abs(dx) / (w / 3)).toFixed(3));
      row.classList.toggle("far", Math.abs(dx) > w / 3);
    };
    const up = (u) => {
      if (u.pointerId !== id) return;
      ac.abort(); dragging = false;
      row.classList.remove("dragging", "far");
      if (axis !== "x") return;
      const fast = Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, performance.now() - t0) > 0.6;
      if (u.type !== "pointercancel" && row.isConnected && (Math.abs(dx) > w / 3 || fast)) { row.style.setProperty("--p", "1"); done(); }
      else { card.style.setProperty("--dx", "0px"); row.style.setProperty("--p", "0"); }
      // (the click that follows a drag isn't a tap)
      setTimeout(() => delete row.dataset.dragged, 0);
    };
    addEventListener("pointermove", move, o);
    addEventListener("pointerup", up, o);
    addEventListener("pointercancel", up, o);
    addEventListener("blur", reset, o);
    row.closest("dialog")?.addEventListener("close", reset, o);
    document.addEventListener("visibilitychange", () => { if (document.hidden) reset(); }, o);
  });
}

export function createBell(F, { count = () => {}, go = (u) => F.nav.go(u, { from: "notification" }), settings = () => go("/#you=phone"), actions = () => [] } = {}) {
  const owner = F.session?.view?.user?.id;
  let list = [], unread = 0, h = null, box = null, all = null, mark = null, filters = null, said = null, gone = false, busy = 0, tick = 0;
  let filter = "all", shown = new Set(), back = new Set();
  let epoch = null, generation = 0, sent = 0, applied = 0;
  const clearing = new Set();
  // (the last clearing, for the toast's Undo: what's cleared within its few seconds joins it)
  let undo = null, toasted = null, feedbackHandle = null;
  const pending = new Set();
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sw = navigator.serviceWorker;
  const newest = (a, b) => b.at - a.at;
  const owned = () => !!owner && !gone && !F.signal?.aborted && F.session?.view?.user?.id === owner;
  // The worker replies on a dedicated port. A timeout or missing worker yields null.
  function ask(msg) {
    const order = ++sent, scope = epoch, version = generation;
    return new Promise((ok) => {
      let done = false, ch = null;
      const fin = (data) => { if (done) return; done = true; clearTimeout(t); pending.delete(fin); ch?.port1.close?.(); ch?.port2.close?.(); ok({ data, order }); };
      const t = setTimeout(() => fin(null), 6000);
      pending.add(fin);
      if (!owned()) return fin(null);
      Promise.resolve(sw?.getRegistration?.("/")).then((r) => {
        if (done || !owned() || (msg.ifl !== "notes" && (version !== generation || scope !== epoch))) return fin(null);
        const w = r?.active;
        if (!w) return fin(null);
        ch = new MessageChannel();
        ch.port1.onmessage = (e) => fin(e.data?.ifl === "notes" ? e.data : null);
        try { w.postMessage({ ...msg, owner, epoch: scope }, [ch.port2]); } catch (_) { fin(null); }
      }, () => fin(null));
    });
  }
  function reset() {
    generation++;
    clearing.clear();
    epoch = null;
    list = []; unread = 0; undo = null;
    const node = toasted;
    feedbackHandle?.close();
    node?.remove();
    count(0);
    if (h) paint();
  }
  function take({ data, order }, focus = null) {
    if (!owned() || order <= applied) return;
    applied = order;
    if (data?.kept !== true || data.owner !== owner || !/^[a-f\d]{64}$/.test(data.epoch || "") || !Array.isArray(data.list)) return reset();
    if (epoch && data.epoch !== epoch) reset();
    epoch = data.epoch;
    list = data.list.filter(n => n && typeof n.id === "string" && Number.isFinite(n.at) && !clearing.has(n.id)).sort(newest);
    unread = list.filter(n => !n.seen).length;
    count(unread);
    // (not while a row's going: it's drawn again once it's gone)
    if (h && (!busy || focus)) paint(focus);
  }
  const refresh = () => ask({ ifl: "notes" }).then(take);
  function markRead(notes) {
    const ids = notes.filter(n => !n.seen).map(n => n.id);
    if (ids.length) return ask({ ifl: "notes-seen", ids }).then(take);
  }
  async function launch(notes, run) {
    unlift();
    h?.now();
    try {
      const result = await run();
      if (!owned() || result?.cancelled) return;
      if (result === false || result === null || result?.ok === false) {
        if (!result?.error) F.toast("That action couldn’t open. Try again.");
        return;
      }
      await markRead(notes);
    } catch (_) { if (owned()) F.toast("That action couldn’t open. Try again."); }
  }
  // (drawn again; focus: what to put the focus on after, a selector or the first of several found; else, where it was
  // in the list, the same again)
  function paint(focus = null) {
    if (!box) return;
    const a = document.activeElement, r = box.contains(a) && a.closest(".ifl-nt-row");
    if (!focus && r) {
      const target = a.dataset.action ? `[data-action="${CSS.escape(a.dataset.action)}"]` : `.${a.classList[0]}`;
      focus = [`.ifl-nt-row[data-id="${CSS.escape(r.dataset.id)}"] ${target}`, ".ifl-nt-main"];
    }
    const sheet = h;
    const scroller = sheet.body;
    const top = scroller.scrollTop;
    const viewportTop = top > 0 ? scroller.getBoundingClientRect().top : 0;
    const anchor = top > 0 && [...box.querySelectorAll(".ifl-nt-row:not(.gone)")].find(row => row.getBoundingClientRect().bottom > viewportTop);
    const anchorTop = anchor ? anchor.getBoundingClientRect().top : 0;
    const fresh = new Set(list.filter(n => !n.seen).map(n => n.id));
    const activeRow = (ns, row) => owned() && h === sheet && !!sheet && !sheet.closed && row?.isConnected && !row.classList.contains("gone") && sheet.el.contains(row) && list.some(n => n.id === ns[0]?.id);
    const onlyUnread = filter === "unread";
    draw(box, onlyUnread ? list.filter(n => !n.seen) : list, {
      ui: F.ui, fresh, shown, empty: onlyUnread ? "No unread notifications" : "No notifications",
      open: (ns, row, destination) => { if (activeRow(ns, row)) tapped(ns, destination); },
      clear: (ns, row, dir) => { if (activeRow(ns, row)) clear(ns, row, dir); },
      more: key => { if (owned() && h === sheet && !sheet.closed) more(key); },
      actions: n => owned() ? actions(n) : [],
      act: (ns, action, row) => { if (activeRow(ns, row)) void launch([ns[0]], () => action.run()); },
    });
    for (const id of back) box.querySelector(`.ifl-nt-row[data-id="${CSS.escape(id)}"]`)?.classList.add("back");
    back = new Set();
    all.hidden = onlyUnread || !list.length;
    mark.hidden = !unread;
    const unreadFilter = filters.querySelector('[data-value="unread"]');
    const unreadCount = unreadFilter.querySelector(".ifl-nt-count");
    unreadCount.hidden = !unread;
    unreadCount.textContent = unread;
    unreadFilter.setAttribute("aria-label", unread ? `Unread · ${unread}` : "Unread");
    if ((a === mark && mark.hidden) || (a === all && all.hidden)) filters.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
    else if (focus) ([].concat(focus).map((q) => box.querySelector(q)).find(Boolean) || sheet.el.querySelector("h2"))?.focus({ preventScroll: true });
    const restored = anchor && box.querySelector(`.ifl-nt-row[data-id="${CSS.escape(anchor.dataset.id)}"]`);
    scroller.scrollTop = restored ? scroller.scrollTop + restored.getBoundingClientRect().top - anchorTop : top;
  }
  // (the times kept true while it's open: "Now" becomes "1m")
  function retime() {
    for (const t of box?.querySelectorAll(".ifl-nt-when") || []) t.textContent = when(Date.parse(t.getAttribute("datetime")));
  }
  function more(key) {
    if (!owned()) return;
    if (shown.has(key)) shown.delete(key); else shown.add(key);
    paint(`.ifl-nt-row[data-stack="${CSS.escape(key)}"] .ifl-nt-more`);
  }
  // (cleared: the row slides away, the rows below close up into its place, and the worker clears them, their
  // notifications too; the toast offers them back)
  function clear(ns, row, dir = "left") {
    if (!owned()) return;
    const sheet = h;
    const ids = ns.map((n) => n.id);
    const next = row?.nextElementSibling || row?.closest(".ifl-nt-sec")?.nextElementSibling?.querySelector(".ifl-nt-row");
    const to = next?.dataset.id ? `.ifl-nt-row[data-id="${CSS.escape(next.dataset.id)}"] .ifl-nt-main` : ".ifl-nt-main";
    const out = () => {
      if (owned() && !busy) paint(h === sheet && row?.contains(document.activeElement) && !list.some(n => ids.includes(n.id)) ? to : null);
    };
    clearNotes(ns);
    if (!row || reduced()) return out();
    busy++;
    row.classList.add("gone", dir === "right" ? "to-right" : "to-left");
    row.style.setProperty("--h", `${row.offsetHeight}px`);
    // (the last of its day: the day's heading closes up with it)
    const sec = row.closest(".ifl-nt-sec");
    const last = sec && ![...sec.querySelectorAll(".ifl-nt-row")].some((r) => r !== row && !r.classList.contains("gone"));
    if (last) { sec.style.setProperty("--h", `${sec.offsetHeight}px`); sec.classList.add("gone"); }
    requestAnimationFrame(() => requestAnimationFrame(() => { row.classList.add("shut"); if (last) sec.classList.add("shut"); }));
    setTimeout(() => { busy--; out(); }, 340);
  }
  function clearNotes(ns) {
    const requested = new Set(ns.map(n => n.id));
    const notes = list.filter(n => requested.has(n.id));
    if (!notes.length) return;
    const ids = notes.map(n => n.id);
    for (const id of ids) clearing.add(id);
    list = list.filter(n => !clearing.has(n.id));
    unread = list.filter(n => !n.seen).length;
    count(unread);
    const version = generation;
    const cleared = ask({ ifl: "notes-clear", ids }).then(reply => {
      if (!owned() || version !== generation) return [];
      for (const id of ids) clearing.delete(id);
      take(reply);
      if (!epoch && owned()) feedback("Couldn’t confirm the clear. Reopen Notifications to check.");
      const data = reply.data;
      if (version !== generation || data?.owner !== owner || data?.epoch !== epoch || !data.kept || !Array.isArray(data.list)) return [];
      const remaining = new Set(data.list.map(n => n?.id));
      return notes.filter(n => !remaining.has(n.id));
    });
    const t = Date.now();
    const had = undo && (toasted ? toasted.isConnected && !toasted.inert : t - undo.t < UNDO_MS) ? undo : null;
    // Another window can restore an item and let it be cleared again during this Undo window.
    const merge = (older, newer) => older.filter(n => !requested.has(n.id)).concat(newer);
    const ready = Promise.all([had?.ready || [], cleared]).then(([older, newer]) => merge(older, newer));
    const batch = { list: merge(had?.list || [], notes), ready, version, t };
    const n = batch.list.length;
    offer(batch, n === 1 ? "Notification cleared" : `${n} notifications cleared`);
    ready.then(confirmed => {
      if (undo !== batch || !owned() || version !== generation || confirmed.length === n) return;
      if (confirmed.length) offer({ ...batch, list: confirmed }, `${confirmed.length} of ${n} notifications cleared`);
      else { undo = null; feedback("Couldn’t clear the notifications. Try again."); }
    });
  }
  function offer(batch, text) {
    undo = batch;
    feedback(text, { label: "Undo", run: () => putBack(batch) }, () => {
      // A tap dismisses the toast before running its action in the same event.
      queueMicrotask(() => { if (undo === batch) undo = null; });
    });
  }
  async function putBack(batch) {
    if (!owned() || undo !== batch) return;
    undo = null;
    const sheet = h, focus = document.activeElement;
    const fromSheet = sheet?.el.contains(focus);
    const notes = await batch.ready;
    if (!owned() || generation !== batch.version) return;
    if (!notes.length) { if (!undo) feedback("Couldn’t clear the notifications. Try again."); return; }
    const reply = await ask({ ifl: "notes-back", list: notes.map(({ id, app, title, body, url, tag, at, seen }) => ({ id, app, title, body, url, tag, at, seen: !!seen })) });
    if (!owned() || generation !== batch.version) return;
    const data = reply.data;
    const confirmed = data?.kept && data.owner === owner && data.epoch === epoch && Array.isArray(data.list);
    const ids = new Set(confirmed ? data.list.map(n => n?.id) : []);
    const restored = notes.filter(n => ids.has(n.id) && !clearing.has(n.id)).sort(newest);
    if (!reduced()) for (const note of restored) back.add(note.id);
    const returnFocus = fromSheet && h === sheet && (document.activeElement === focus || document.activeElement === sheet.el || document.activeElement === document.body);
    box?.classList.remove("out");
    const target = !undo && returnFocus && restored.length ? `.ifl-nt-row[data-id="${CSS.escape(restored[0].id)}"] .ifl-nt-main` : null;
    take(reply, target);
    if (undo) return;
    if (!confirmed) feedback("Couldn’t confirm Undo. Reopen Notifications to check.");
    else if (!restored.length) feedback("These notifications can no longer be restored.");
    else if (restored.length < notes.length) feedback(`${restored.length} of ${notes.length} notifications restored`);
    else feedback(restored.length === 1 ? "Notification restored" : `${restored.length} notifications restored`);
  }
  // (the toast let go of the sheet as it shuts, so it's still there to Undo with, if it's still up)
  function placeFeedback(parent) {
    if (!toasted || toasted.inert) return;
    const button = toasted.querySelector(".ifl-toast-act");
    if (parent === document.body) button?.removeAttribute("aria-keyshortcuts");
    else button?.setAttribute("aria-keyshortcuts", "Control+Z Meta+Z");
    parent.append(toasted);
  }
  function unlift() { if (h?.el.contains(toasted)) placeFeedback(document.body); }
  function feedback(text, action = null, onClose) {
    const handle = F.toast(text, { action, duration: action ? UNDO_MS : undefined, announceTo: () => said,
      announcement: action ? `${text}. Undo available.` : text,
      onClose() {
        onClose?.();
        if (feedbackHandle === handle) { feedbackHandle = null; toasted = null; }
      }
    });
    feedbackHandle = handle;
    // The shared toast has one active element and exposes a close-only handle.
    toasted = handle ? document.querySelector(".ifl-toast:not([inert])") : null;
    if (toasted) {
      toasted.classList.add("ifl-nt-feedback");
      if (h && !h.closed) placeFeedback(h.el);
    }
    return toasted;
  }
  function tapped(ns, destination) {
    if (!owned()) return;
    if (destination) return void launch(ns, () => destination.run());
    const { url } = ns[0];
    if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) void launch(ns, () => go(url));
    else void markRead(ns);
  }
  function clearAll() {
    if (!owned()) return;
    const sheet = h;
    const was = list.slice();
    if (!was.length) return;
    clearNotes(was);
    if (reduced() || !box) return paint();
    busy++;
    box.classList.add("out");
    setTimeout(() => {
      busy--;
      if (h === sheet) box?.classList.remove("out");
      if (!busy) paint();
    }, 200);
  }
  function open() {
    if (!owned()) return null;
    if (h) return h;
    shown = new Set();
    filter = "all";
    box = F.ui.el("div", { class: "ifl-nts" });
    const set = F.ui.el("button", { class: "ifs-btn ifl-nt-set", type: "button", "aria-label": "Notification Settings", title: "Notification Settings" }, F.ui.icon("settings"), F.ui.el("span", { class: "vh", text: "Notification Settings" }));
    filters = F.ui.seg([["all", "All"], ["unread", "Unread"]], filter, value => {
      if (!active()) return;
      filter = value;
      sheet.body.scrollTop = 0;
      paint();
    }, { label: "Show notifications" });
    filters.querySelector('[data-value="unread"]').append(F.ui.el("span", { class: "ifl-nt-count", "aria-hidden": "true", hidden: true }));
    mark = F.ui.el("button", { class: "ifl-nt-mark", type: "button" }, "Mark all read");
    all = F.ui.el("button", { class: "ifl-nt-all", type: "button", text: "Clear all" });
    said = F.ui.el("p", { class: "vh", role: "status" });
    const controls = F.ui.el("div", { class: "ifl-nt-controls" }, filters, F.ui.el("div", { class: "ifl-nt-tools" }, mark, all));
    const body = F.ui.el("div", {}, box, said);
    h = F.sheet.open({ sheet: "notifications", title: "Notifications", body, onClose: () => {
      unlift();
      clearInterval(tick);
      h = box = all = mark = filters = said = null;
    } });
    const sheet = h;
    const active = () => owned() && h === sheet && !sheet.closed;
    set.addEventListener("click", () => { if (!active()) return; unlift(); sheet.now(); settings(); });
    mark.addEventListener("click", () => { if (active()) void markRead(list); });
    all.addEventListener("click", () => { if (active() && filter === "all") clearAll(); });
    sheet.el.addEventListener("keydown", event => {
      // Arrow keys move through messages, leaving Tab for actions in each row.
      if (active() && !event.defaultPrevented && !event.isComposing && !event.shiftKey && !event.altKey &&
          !event.ctrlKey && !event.metaKey && event.target.matches?.(".ifl-nt-main") &&
          ["ArrowUp","ArrowDown","Home","End"].includes(event.key)) {
        const rows = [...sheet.el.querySelectorAll(".ifl-nt-main")].filter(x=>!x.disabled && !x.closest(".gone,[hidden],[inert]"));
        const i=rows.indexOf(event.target);
        if (i<0) return;
        event.preventDefault();
        const to=event.key==="Home"?0:event.key==="End"?rows.length-1:i+(event.key==="ArrowUp"?-1:1);
        rows[to]?.focus();
        return;
      }
      if (!active() || !undo || event.defaultPrevented || event.isComposing || event.shiftKey || event.altKey
          || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      const button = sheet.el.querySelector(".ifl-nt-feedback:not([inert]) .ifl-toast-act");
      if (button) { event.preventDefault(); button.click(); }
    });
    h.el.querySelector(".ifs-head [data-close]")?.before(set);
    h.body.before(controls);
    if (toasted?.isConnected) placeFeedback(h.el);
    // Do not render cached text while a newly opened inbox is checking its session.
    list = [];
    paint();
    tick = setInterval(retime, 30e3);
    refresh();
    return h;
  }
  const heard = (e) => {
    if (!owned()) return;
    if (e.data?.ifl === "notes-reset") { applied = sent; reset(); }
    if (["notes-updated", "notes-reset"].includes(e.data?.ifl)) refresh();
  };
  const seen = () => { if (document.visibilityState === "visible") refresh(); };
  const changed = e => {
    if (e.key !== "today:session") return;
    let id;
    try { id = JSON.parse(e.newValue)?.id; } catch {}
    if (id !== owner) destroy();
  };
  sw?.addEventListener?.("message", heard);
  document.addEventListener("visibilitychange", seen);
  addEventListener("storage", changed);
  F.signal?.addEventListener?.("abort", destroy, { once: true });
  if (F.signal?.aborted) destroy(); else refresh();
  function destroy() {
    if (gone) return;
    gone = true; clearInterval(tick); for (const fin of [...pending]) fin(null); sw?.removeEventListener?.("message", heard); document.removeEventListener("visibilitychange", seen); removeEventListener("storage", changed); F.signal?.removeEventListener?.("abort", destroy); reset(); h?.now();
  }
  return {
    open, refresh, epoch: () => owned() ? epoch : null,
    destroy,
  };
}
