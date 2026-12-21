// Mail's module: the list (One roof stage 4, spec §4.1, §2.1, S4-D9; app.js 3012–3943). view(el, ctx) → { draw, hide,
// destroy } (every Mail view's signature, B0-b).
//   The "Search Mail" field: typing narrows what's loaded, on this phone; Enter (or "Search Mail for …" from InFlite's
//   search) asks Mail by POST (actions.load, store query), never a URL, and nothing is remembered. The chips under it:
//   the filter, the address and the search, each with its ✕. Then what's being sent (the outbox, each with Undo or Try
//   Again), the rows by day (none in Later), Updates as a digest, Load More; or the caught-up screen (the next back from
//   Later, the newest Updates' senders), the empty words of each place (app.js emptyEl), a search's alternatives with
//   their counts (POST, count), or "Couldn’t reach Mail" with Try Again and Open Mail; the gate and offline words are mail.js's.
//   A row's tap: on a phone, the reader as a history entry (fw.nav.go("/mail/#thread=<id>"), S4-D6); on an iPad, the
//   pane (store threadId). A draft's tap opens it in compose.
import { threadRow, swipes } from "./rows.js";
import { MAIL_PAGE } from "./api.js";

export function view(el, ctx) {
  const { store, fw, logic, actions } = ctx, ui = fw.ui;
  const doc = el.ownerDocument;
  let typed = "", shownSig = "", shownView = "", searchOpener = null;
  // (the rows last built for each list, by what they show: a switch back to a place whose rows haven't changed puts the
  // same rows back, none built again; the six most recent kept)
  const built = new Map();
  let applied = "", filters = new Set(), submitted = "";
  const together = text => [text.trim(), ...filters].filter(Boolean).join(" ");
  const field = ui.field({ type: "search", placeholder: "Search Mail", label: "Search Mail",
    onInput: (v) => { typed = v; if (!v.trim() && submitted) search(together("")); else draw(); },
    onEnter: (v) => search(together(v)) });
  field.classList.add("ml-search");
  field.hidden = true;
  field.input.maxLength = 300;
  // The split under the tabs: Inbox's All, People and Updates; Sent's Sent and Drafts. Each keeps the place's tab.
  function switchSplit(value) {
    if (ctx.canRead?.() === false) return;
    const s = store.get(), place = logic.placeOf(s);
    // (the split that's on, chosen again: asked for afresh, as a pull would)
    if ((place === "sent" ? s.box : s.lens) === value && !s.query && !s.address) { actions.load({ quiet: true }); return; }
    adopt("");
    field.hidden = refinements.hidden = true;
    store.set(place === "sent" ? { box: value, filter: "all", address: null, query: "", threadId: s.layout === "pad" ? null : s.threadId }
      : { lens: value, box: null, address: null, query: "", threadId: s.layout === "pad" ? null : s.threadId }, "split");
    ctx.remember?.(value);
    actions.load();
  }
  const folders = ui.el("div", { class: "ml-folders", role: "group", "aria-label": "Show" });
  let splitKey = "";
  function drawSplit(s) {
    const split = logic.splitOf(s), c = s.counts || {};
    folders.hidden = !split;
    if (!split) { splitKey = ""; return; }
    const n = { people: c.people, updates: c.updates, drafts: c.drafts };
    const key = JSON.stringify([split.place, split.on, n]);
    if (key === splitKey) return;
    const had = folders.contains(doc.activeElement) ? doc.activeElement.dataset.folder : null;
    splitKey = key;
    folders.replaceChildren(...split.list.map(([value, text]) => {
      const on = value === split.on, count = Number(n[value]) || 0;
      const button = ui.el("button", { class: "ml-folder" + (on ? " on" : ""), type: "button", data: { folder: value }, "aria-pressed": String(on),
        "aria-label": count ? `${text}, ${count} ${value === "drafts" ? (count === 1 ? "draft" : "drafts") : "unread"}` : null },
        ui.el("span", { text }), count ? ui.el("span", { class: "ml-folder-n", "aria-hidden": "true", text: count > 99 ? "99+" : String(count) }) : null);
      button.addEventListener("click", () => switchSplit(value));
      return button;
    }));
    if (had) folders.querySelector(`[data-folder="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
  }
  // The Trash: how long things stay, and Empty Trash
  const emptyTrash = ui.btn("Empty Trash", { small: true, destructive: true, act: "empty", run: async () => {
    const s = store.get(), n = s.counts?.trash || s.list.rows.length;
    if (await ctx.open.confirm({ title: "Empty Trash?", text: `${n === 1 ? "1 conversation" : `${n || "All"} conversations`} will be deleted. This can’t be undone.`, yes: "Empty Trash", danger: true })) actions.emptyTrash();
  } });
  const trashBar = ui.el("div", { class: "ml-trashbar", hidden: true }, ui.el("p", { text: "Conversations in Trash are deleted after 30 days." }), emptyTrash);
  const findText = ui.el("span", { text: "Search all mail" });
  const find = ui.el("button", { class: "ml-find", type: "button" }, ui.icon("search"), findText);
  find.addEventListener("click", () => focusSearch(find));
  function focusSearch(button) {
    searchOpener = button || doc.activeElement;
    field.hidden = false;
    field.input.focus();
  }
  const refinements = ui.el("div", {class:"ml-refine",role:"group","aria-label":"Narrow search",hidden:true});
  const buttons = logic.quickSearch.map(([code,label]) => {
    const b = ui.el("button",{type:"button",text:label,"aria-pressed":"false"});
    b.addEventListener("click", () => {
      const parts=logic.searchParts(together(typed));
      if (parts.filters.has(code)) parts.filters.delete(code);
      else {
        if (code.startsWith("has:")) parts.filters.delete(code==="has:pdf" ? "has:attachment" : "has:pdf");
        parts.filters.add(code);
      }
      search([parts.text,...parts.filters].filter(Boolean).join(" "));
    });
    refinements.append(b);
    return [code,b];
  });
  function dismissIdle() {
    if (!typed && !store.get().query && field.input!==doc.activeElement && !refinements.contains(doc.activeElement))
      field.hidden=refinements.hidden=true;
  }
  field.input.addEventListener("focus", () => { field.hidden=false; refinements.hidden=store.get().box==="drafts"; });
  for (const part of [field,refinements]) part.addEventListener("focusout",()=>queueMicrotask(dismissIdle));
  // Keep the field open on touch browsers where tapping a button never focuses it.
  refinements.addEventListener("pointerdown", e=>{ if(e.target.closest("button")) e.preventDefault(); });
  for (const part of [field,refinements]) part.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.isComposing || event.keyCode===229) return;
    event.preventDefault();
    search("");
    field.hidden = refinements.hidden = true;
    field.input.blur();
    if (searchOpener?.isConnected) searchOpener.focus({ preventScroll: true });
  });
  field.input.setAttribute("enterkeyhint", "search");
  const chips = ui.el("div", { class: "ml-chips", role: "group", "aria-label": "Showing" });
  const box = ui.el("div", { class: "ml-out", "aria-live": "polite" });
  const rows = ui.el("div", { class: "ml-rows" });
  const foot = ui.el("div", { class: "ml-foot" });
  const sentinel = ui.el("div", { class: "ml-end", "aria-hidden": "true" });
  const reminders = ui.el("div", {class:"ml-reminders"});
  const local=fw.workspace?.local;
  const previews=()=>store.get().list.rows.filter(t=>t.unread && !t.trashed && !t.draft && t.latest?.folder!=='sent').slice(0,8).map(t=>({
    id:t.id,item:t.latestId,title:logic.displayName(t.latest?.from||t.from)||logic.peopleLine(t),text:[t.subject,t.snippet||t.latest?.snippet].filter(Boolean).join(' · ')
  }));
  const review=ui.btn('Summarise unread',{small:true,run:()=>{
    const rows=previews(),epoch=store.accessEpoch;
    local.review({rows,current:()=>epoch===store.accessEpoch && store.get().access==='ok' && ctx.canRead?.()!==false && JSON.stringify(rows)===JSON.stringify(previews())});
  }});
  review.classList.add('ci-unread');
  review.hidden=true;
  el.append(folders, trashBar, find, field, refinements, chips, review, box, reminders, rows, foot, sentinel);

  function adopt(value) {
    const parts=logic.searchParts(value);
    applied=value; filters=parts.filters;
    field.input.value=typed=submitted=parts.text;
    if(value) field.hidden=false;
  }
  function search(q) {
    q = String(q || "").trim();
    if (q.length>300 || (q.match(/[\w]+:("[^"]*"|\S+)|"[^"]*"|\S+/g)||[]).length>10) {
      fw.toast("Shorten your search to 10 terms and 300 characters, including filters.");
      return;
    }
    adopt(q);
    if (q === store.get().query) return draw();
    store.set({ query: q }, "search");
    actions.load();
  }
  const open = (id) => {
    if (!logic.idOk(id)) return;
    if (store.get().layout === "pad") store.set({ threadId: id }, "row");
    else fw.nav.go(fw.nav.href("thread", id));
  };
  const byId = (id) => store.get().list.rows.find((r) => r.id === id);
  const offSwipe = swipes(rows, ctx, {
    done: (id) => { const t = byId(id); if (t) actions.act([id], logic.leadAction(t).act); },
    later: (id) => { const t = byId(id); if (!t) return; if (t.trashed) actions.act([id], t.starred ? "unflag" : "flag"); else ctx.open.later([id]); },
    menu: (id) => { const t = byId(id); if (t) ctx.open.rowMenu(t); },
  });
  const click = (e) => {
    const row = e.target.closest?.(".ml-row");
    if (!row || row.dataset.swiped) return;
    if (offSwipe.close(row)) return;
    if (row.dataset.draft) return ctx.open.compose({ draftId: row.dataset.draft });
    open(row.dataset.thread);
  };
  const key = (e) => {
    const row = e.target.closest?.(".ml-row");
    if (row && e.target === row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); click({ target: row }); }
  };
  rows.addEventListener("click", click);
  rows.addEventListener("keydown", key);

  // (the next page as the foot comes into sight)
  const io = globalThis.IntersectionObserver ? new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting) && store.get().list.more) actions.load({ more: true }); }, { rootMargin: "400px" }) : null;
  io?.observe(sentinel);

  // (each place's empty words: a title alone, in the same place and style in every tab)
  const words = (s) => {
    if (s.box === "trash") return "Trash is empty";
    if (s.box === "drafts") return "No drafts";
    if (s.box === "sent") return "Nothing sent yet";
    if (s.filter !== "all" && logic.INBOX_LENSES.includes(s.lens)) return `Nothing ${s.filter === "unread" ? "unread" : s.filter === "flagged" ? "flagged" : "with attachments"} here`;
    if (s.address) return `Nothing waiting for ${s.address}`;
    return { updates: "No updates waiting", later: "Nothing in Later", done: "Nothing done yet" }[s.lens] || "Nothing here";
  };
  function caughtUp(s) {
    const c = s.counts || {}, n = c.nextLater, ups = [...new Set((c.updatesFrom || []).map((p) => logic.displayName(p).trim()).filter(Boolean))].slice(0, 3);
    return ui.el("div", { class: "ml-caught" },
      ui.empty({ title: "All caught up" }),
      n?.at ? ui.row({ lead: { time: logic.fmtWhen(n.at) }, title: `${logic.displayName(n.from) || "A conversation"} is back from Later`, sub: n.subject || "", run: () => fw.nav.section("later"), label: `Later: ${logic.displayName(n.from) || "a conversation"}, back ${logic.fmtWhen(n.at)}` }) : null,
      ups.length && s.lens === "people" ? ui.row({ lead: { icon: "bell" }, title: "Newest in Updates", sub: ups.join(", "), run: () => switchSplit("updates") }) : null);
  }
  // (a search that finds nothing: the searches beside it that do, each with its count, asked for by POST)
  let alts = { q: null, found: null };
  function noResults(s) {
    const q = s.query, inTrash = /\bin:trash\b/i.test(q);
    if (logic.MAILBOXES[s.box] && s.box !== "trash") return ui.empty({ title: "No Results", body: `Nothing matches in ${logic.MAILBOXES[s.box]}.` });
    const altBox = ui.el("div", { class: "ml-alts" });
    const fill = () => altBox.replaceChildren(...(alts.found?.length ? [ui.label("Try instead"), ui.list(alts.found.map((a) => ui.row({ title: a.label, sub: a.sub, value: a.n > 998 ? "999+" : String(a.n), trail: "chevron", run: () => search(a.q), label: `${a.label}: ${a.n} conversation${a.n === 1 ? "" : "s"}` })))] : []));
    if (alts.q !== q) {
      alts = { q, found: null };
      const list = inTrash ? [{ label: "Not in Trash", sub: "Everywhere else", q: q.replace(/\s*\bin:trash\b/i, "").trim() }] : [{ label: "In Trash", sub: "Deleted mail isn’t searched otherwise", q: `${q} in:trash` }];
      Promise.all(list.map((a) => (a.q ? ctx.api.search({ q: a.q, view: "all", count: true }).then((r) => (a.n = Number(r?.count) || 0), () => (a.n = 0)) : (a.n = 0)))).then(() => {
        if (alts.q !== q) return;
        alts.found = list.filter((a) => a.n > 0);
        const live = rows.querySelector(".ml-alts");
        if (live) { live.replaceWith(altBox); fill(); }
      });
    } else fill();
    return ui.el("div", { class: "ml-none" }, ui.empty({ title: "No Results", body: `Nothing matches “${logic.sayQuery(q)}”.` }), altBox);
  }

  function drawChips(s) {
    const c = [];
    if (s.filter !== "all" && !s.box && logic.INBOX_LENSES.includes(s.lens) && !s.query) c.push(ui.chip(logic.FILTERS.find((f) => f.k === s.filter)?.label || s.filter, { run: () => { store.set({ filter: "all" }, "chip"); actions.load(); }, label: "Show all mail" }));
    if (s.address && !s.query) c.push(ui.chip(`${logic.outgoing(s) ? "from" : "to"} ${s.address.split("@")[0]}@`, { run: () => { store.set({ address: null }, "chip"); actions.load(); }, label: "Show all addresses" }));
    if (s.query) c.push(ui.chip(logic.sayQuery(s.query), { run: () => search(""), label: "Clear Search" }));
    chips.replaceChildren(...c);
    chips.hidden = !c.length;
  }
  function drawOutbox(s) {
    const inline = s.outbox.filter(it => !it.undoInToast);
    const offline = s.offline || globalThis.navigator?.onLine === false;
    box.replaceChildren(...inline.map((it) => {
      const subj = it.draft?.subject || "(No Subject)";
      const retryable = (it.state === "failed" || it.state === "queued") && !it.checking && !offline;
      const act = it.state === "waiting" ? ui.btn("Undo", { small: true, act: "undo", run: () => ctx.outbox.undo(it.key) })
        : retryable ? ui.btn("Try Again", { small: true, act: "retry", run: () => ctx.outbox.retry(it.key) }) : null;
      const say = it.checking ? "Checking whether it was sent…" : {
        waiting: "Sending soon", sending: "Sending to Mail…",
        queued: offline ? "Queued · Sends when you’re back online" : "Queued · Waiting to send",
        failed: offline ? "Send unconfirmed · Try again when online" : "Send unconfirmed · Safe to retry",
      }[it.state] || "";
      return ui.el("div", { class: "ifl-row ml-sending", data: { key: it.key, state: it.state } }, ui.el("span", { class: "ifl-tx" }, ui.el("b", { text: subj }), ui.el("small", { text: say })), act ? ui.el("span", { class: "ifl-trail" }, act) : null);
    }));
    box.hidden = !inline.length;
  }

  // (Mail unreachable, or its switch off: Try Again, or Mail at its own address, in a new tab, spec §8)
  function unreached(err) {
    const e = ui.error({ title: "Couldn’t reach Mail", body: err, acts: [{ label: "Try Again", act: "retry", primary: true, run: () => actions.load() }, { label: "Open Mail", act: "own", href: MAIL_PAGE + "/" }] });
    const a = e.querySelector('a[data-act="own"]');
    if (a) { a.target = "_blank"; a.rel = "noopener"; }
    return e;
  }

  function drawRows(s) {
    const L = s.list;
    const filter = typed.trim() && typed.trim() !== submitted ? typed.trim().toLowerCase() : "";
    const list = filter ? L.rows.filter((t) => {
      const m = t.draft ? t : t.latest || {};
      const contacts = logic.outgoing(s) ? [...(m.to || []), ...(m.cc || [])] : t.people || [];
      return [t.subject, m.snippet, ...contacts.flatMap(p => [p.name, p.email])].some(x => String(x || "").toLowerCase().includes(filter));
    }) : L.rows;
    // (the day too: "Today" and "Yesterday" are said again after midnight even if nothing else changed)
    const sig = JSON.stringify([logic.startOfDay(Date.now()), s.layout, s.threadId, s.lens, s.box, s.address, s.filter, s.query, filter, L.followups?.length, L.loading, L.more, L.err, list.map(t => [t.id, t.date, t.unread, t.starred, t.snoozeUntil, t.done, t.trashed, t.count, t.subject, t.snippet, t.latest?.snippet, t.people, t.atts, t.category, t.matchedFiles, t.to, t.latest?.to, t.latest?.cc])]);
    if (sig === shownSig) return;
    shownSig = sig;
    offSwipe.reset();
    const kept = rows.contains(doc.activeElement) ? doc.activeElement.closest(".ml-row")?.dataset : null;
    if (!list.length) {
      rows.removeAttribute("role");
      if (L.loading) rows.replaceChildren(ui.skeleton("rows", 6));
      else if (L.err) rows.replaceChildren(unreached(L.err));
      else if (filter) rows.replaceChildren(ui.empty({ title: "Nothing loaded matches", body: logic.MAILBOXES[s.box] ? `Press Return to search ${logic.MAILBOXES[s.box]}.` : "Press Return to search all your mail." }));
      else if (s.query) rows.replaceChildren(noResults(s));
      else if (L.followups?.length && s.lens === "people" && s.filter === "all" && !s.address && !s.box) rows.replaceChildren();
      else if ((s.lens === "people" || s.lens === "inbox") && s.filter === "all" && !s.address && !s.box) rows.replaceChildren(caughtUp(s));
      else rows.replaceChildren(ui.empty({ title: words(s) }));
    } else {
      rows.setAttribute("role", "list");
      let out = built.get(sig);
      if (out) built.delete(sig);
      else {
        out = [];
        const files = s.query && !filter ? list.flatMap(thread => thread.matchedFiles || []) : [];
        if (files.length) {
          out.push(ui.label("Matching attachments"));
          for (const file of files) {
            out.push(ui.el("a", {class:"ml-file-hit", href:ctx.api.fileUrl(file.id), target:"_blank", rel:"noopener"},
              ui.el("b", {text:file.filename || "Attachment"}), ui.el("small", {text:file.sender + " · " + logic.fmtWhen(file.date)})));
          }
          out.push(ui.label("Conversations"));
        }
        let day = null;
        for (const t of list) {
          const d = s.lens === "later" && !s.query && !s.box ? null : logic.dayLabel(t.sort ?? t.date);
          if (d && d !== day) out.push(ui.el("div", { class: "ml-day", role: "presentation", text: d }));
          day = d;
          const w = threadRow(t, ctx);
          w.setAttribute("role", "listitem");
          out.push(w);
        }
      }
      built.set(sig, out);
      if (built.size > 6) built.delete(built.keys().next().value);
      rows.replaceChildren(...out);
    }
    if (kept) rows.querySelector(kept.thread ? `.ml-row[data-thread="${CSS.escape(kept.thread)}"]` : `.ml-row[data-draft="${CSS.escape(kept.draft || "")}"]`)?.focus({ preventScroll: true });
    foot.replaceChildren(L.more && list.length ? (L.loading ? ui.skeleton("rows", 1) : ui.btn("Load More", { act: "more", run: () => actions.load({ more: true }) })) : "");
  }

  function draw() {
    if (ctx.canRead?.() === false) return;
    const s = store.get();
    drawSplit(s);
    trashBar.hidden = s.box !== "trash" || !s.list.rows.length || !!s.query;
    field.input.placeholder = findText.textContent = logic.MAILBOXES[s.box] ? `Search ${logic.MAILBOXES[s.box]}` : "Search all mail";
    if (applied!==s.query) adopt(s.query || "");
    refinements.hidden=field.hidden || s.box==="drafts";
    for (const [code,b] of buttons) b.setAttribute("aria-pressed",String(filters.has(code)));
    const viewKey = JSON.stringify([s.box, s.lens, s.filter, s.address, s.query, typed, s.layout, s.threadId]);
    const restoreRow = viewKey === shownView ? ui.rememberVisibleRow?.(rows, ".ml-row", ({ dataset }) => dataset.thread || dataset.draft) : null;
    shownView = viewKey;
    const due = !s.query && s.lens === "people" && !s.box && !s.address ? s.list.followups || [] : [];
    reminders.replaceChildren(...(due.length ? [ui.label("Waiting for a reply"),ui.list(due.map(r=>ui.row({title:r.subject || "No subject",sub:"Follow-up due",trail:"chevron",run:()=>open(r.thread_id)})))] : []));
    review.hidden=!local?.enabled() || !!s.box || !!s.query || !!typed || !previews().length;
    drawChips(s);
    drawOutbox(s);
    drawRows(s);
    restoreRow?.();
  }
  const offs = ["list", "query", "lens", "filter", "address", "box", "counts", "outbox", "offline", "layout", "threadId", "access"].map((k) => store.on(k, () => draw()));

  function clear() {
    review.hidden=true;
    splitKey = "";
    offSwipe.reset();
    built.clear();
    shownView = "";
    alts = { q: null, found: null };
    shownSig = "";
    adopt("");
    field.hidden = refinements.hidden = true;
    for(const [,b] of buttons) b.setAttribute("aria-pressed","false");
    searchOpener = null;
    for (const part of [chips, box, reminders, rows, foot]) part.replaceChildren();
  }

  return {
    draw,
    clear,
    hide: offSwipe.reset,
    focusSearch,
    destroy() {
      built.clear();
      for (const f of offs) f();
      offSwipe();
      io?.disconnect();
      rows.removeEventListener("click", click);
      rows.removeEventListener("keydown", key);
      el.replaceChildren();
    },
    swiping: () => offSwipe.active(),
  };
}
