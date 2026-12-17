import { operationId as He } from "/roof/system-client.js";
import { localDay as A, addDays as $, eventDay as Se, overlaps as Te, calendarDraft as Bt, checklistState as Qe, matchingContacts as qt, monthStep as Ut, timeOptions as Vt, overlappingEvents as zt, firstCalendarDay as Le, lastCalendarDay as Ne, validCalendarDay as Xe } from "./model.js";
const ee = { calendar: "Calendar", notes: "Notes", people: "People" }, Jt = { calendar: [["week", "Week"], ["agenda", "Month"]], notes: [["all", "All notes"]], people: [["contacts", "Contacts"]] };
async function $t(N, c, a) {
  const v = c.ui, r = v.el, f = await (c.workspace?.organiseStore?.(a) || import("./store.js").then((e) => e.createStore(c, a))), re = c.signal, yt = c.session.view?.user?.id || c.session.user?.id, w = () => !re.aborted && (c.session.view?.user?.id || c.session.user?.id) === yt;
  let Ee = null, ke = null, _e = "", U = null, x = !1, P = !1, Fe = 0, D = "", k = null, O = /* @__PURE__ */ new Set(), m = null, M = null, te = 0, L = !1, B = "", h = A(), b = Jt[a][0][0], oe = 0, le = [], K = "all", Z = "list", et = 0, ie = !1, tt = null, Ae = "auto";
  const ce = (e) => new Date(e).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", ...Ae === "auto" ? {} : { hour12: Ae === "h12" } }), R = /* @__PURE__ */ new Map(), de = /* @__PURE__ */ new Map(), J = /* @__PURE__ */ new Map();
  let V = "all", ue = !1, Pe = !1, pe = null, at = "", fe = null, Oe = "", Re = !1, j = null, he = null;
  N.classList.add("org"), N.dataset.organise = a, N.dataset.notesView = Z;
  const me = (e) => () => {
    try {
      Promise.resolve(e()).catch((t) => {
        w() && c.toast(t.message);
      });
    } catch (t) {
      w() && c.toast(t.message);
    }
  }, q = (e, t, o = !1) => v.btn(e, { primary: o, run: me(t) }), ge = () => {
    N.dataset.detail || (Ee = scrollY, ke = document.activeElement?.closest("[data-record]")?.dataset.record || null);
  }, Q = (e, t, o = !1) => {
    ge(), he = t ? { id: e, ...t } : null, c.nav.go("/" + a + "/#item=" + e, { replace: o });
  }, Ie = () => c.nav.go("/" + a + "/#" + b, { replace: !0, kind: "pop" }), Me = () => {
    ge(), c.nav.go("/" + a + "/#new");
  }, G = (e, t) => w() && x && U === e && t === te;
  function we(e, t, o) {
    G(e, t) && (c.toast(o.message), m && Q(M, null, !0));
  }
  const nt = a === "calendar" ? "New event" : a === "notes" ? "New note" : "Add person", X = r("input", { type: "search", class: "org-search", maxlength: 160, placeholder: a === "people" ? "Search contacts" : a === "notes" ? "Search notes" : "Search events", "aria-label": "Search " + ee[a] }), Be = r("p", { class: "org-status", role: "status" }), H = r("div", { class: "org-list" }), I = r("section", { class: "org-detail", hidden: !0, "aria-label": ee[a] + " editor" }), qe = q("Show more", () => z(!0)), ye = q("Try again", () => z()), st = r("span", { class: "org-library-count" }), vt = v.btn(nt, { icon: "plus", primary: !0, run: Me }), Ue = r("div", { class: "org-library-caption" }, a === "calendar" ? r("h2", { text: "Schedule" }) : null, st), Ve = r("div", { class: "org-library-head" }, Ue, vt), _ = r("label", { class: "org-search-box" }, v.icon("search"), X), ve = a === "notes" ? r("div", { class: "org-library-options" }, v.seg([["all", "All notes"], ["lists", "Checklists"], ["open", "Open"]], K, (e) => {
    K = e, E();
  }, { label: "Notes collection" }), v.iconBtn("grid", { label: "Switch notes layout", run: () => {
    Z = Z === "list" ? "grid" : "list", N.dataset.notesView = Z, E();
  } })) : null, be = a === "people" ? r("div", { class: "org-library-options" }, v.seg([["all", "All"], ["chat", "Chat"], ["matches", "Duplicates"]], V, (e) => {
    V = e, E();
  }, { label: "Filter contacts" })) : null, xe = a === "notes" && c.workspace?.local ? v.btn("Topics", { small: !0, run: () => {
    const e = $e().filter((t) => t.id && t.title).map((t) => ({ title: t.title, open: () => w() && c.nav.go("/notes/#item=" + t.id) }));
    c.workspace.local.review({ items: e, current: () => w() && x });
  } }) : null;
  xe && Ue.append(xe);
  const ae = a === "people" ? r("p", { class: "org-muted", hidden: !0 }) : null, Ce = r("section", { class: "org-browser" }, Ve, _, Be, ye, ae, H, qe);
  ye.hidden = !0, Ve.hidden = _.hidden = a !== "calendar", (ve || be) && Ce.insertBefore(ve || be, _);
  const ze = r("nav", { class: "org-week-strip", "aria-label": "Choose a date" }), rt = r("h2"), Je = r("div", { class: "org-month-grid" }), W = r("input", { type: "date", min: Le, max: Ne, value: h, "aria-label": "Calendar date" }), bt = r("label", { class: "org-date-picker" }, rt, W);
  function ne(e) {
    if (!Xe(e) || e === h) return;
    const t = se()[0];
    h = e, W.value = h, (P || L) && !B && se()[0] === t ? E() : z();
  }
  function De(e) {
    const t = /* @__PURE__ */ new Date(h + "T12:00:00");
    t.setDate(t.getDate() + e * 7);
    const o = b === "week" ? A(t) : Ut(h, e);
    return o < Le ? Le : o > Ne ? Ne : o;
  }
  const ot = a === "calendar" && v.iconBtn("back", { label: "Previous", run: () => ne(De(-1)) }), lt = a === "calendar" && v.iconBtn("chev", { label: "Next", run: () => ne(De(1)) }), it = a === "calendar" ? v.seg([["agenda", "Month"], ["week", "Week"]], b, (e) => {
    b = e, c.nav.go("/calendar/#" + e);
  }, { label: "Calendar view" }) : null, ct = a === "calendar" && q("Find time", Ct);
  if (a === "calendar") {
    const e = r("div", { class: "org-schedule-tools" });
    Ce.insertBefore(e, _), e.append(_, ct);
    const t = r("div", { class: "org-month-nav" }, ot, lt), o = r("section", { class: "org-calendar-panel", "aria-label": "Calendar dates" }, r("div", { class: "org-month-head" }, bt, t), r("div", { class: "org-calendar-controls" }, it, q("Today", () => ne(A()))), ze, Je);
    Ce.prepend(o), W.addEventListener("change", () => {
      W.validity.valid && Xe(W.value) ? ne(W.value) : W.value = h;
    });
  }
  const xt = r("div", { class: "org-layout" }, Ce, I);
  N.replaceChildren(xt);
  function se() {
    const e = b === "week" ? h : h.slice(0, 8) + "01", t = $(e, -(((/* @__PURE__ */ new Date(e + "T12:00:00")).getDay() + (ie ? 0 : 6)) % 7));
    return [t, $(t, b === "week" ? 7 : 42)];
  }
  const We = (e) => !D || [e.name, e.handle, "@" + e.handle].some((t) => t.toLocaleLowerCase().includes(D.toLocaleLowerCase())), Ye = (e, t = !0) => !D || t && O.has(e.id) || e.chatFriend && We(e.chatFriend) || [e.title, e.preview, e.text, e.description, e.details, e.email, e.phone, e.organisation, ...(e.checklist || []).map((o) => o.text)].some((o) => o?.toLocaleLowerCase().includes(D.toLocaleLowerCase()));
  function dt() {
    const e = /* @__PURE__ */ new Map(), t = new Map(f.snapshot().map((o) => [o.id, o]));
    for (const o of f.localForms()) t.set(o.id, o);
    for (const o of t.values()) for (const n of o.links || [])
      n.app === "chats" && R.has(n.id) && !e.has(n.id) && e.set(n.id, o);
    return e;
  }
  const $e = () => {
    const e = [...f.localForms(), ...f.pending()], t = new Map([...O].map((n) => {
      const i = f.view(n), l = de.get(n);
      return [n, i && !i.pending && l?.version === i.version ? { ...i, matchPreview: l.text } : i];
    }));
    for (const n of e) t.set(n.id, a === "calendar" ? Bt(n) : n);
    if (a === "people" && R.size) {
      const n = dt();
      for (const i of R.values()) {
        const l = n.get(i.id);
        l ? (t.has(l.id) || We(i)) && t.set(l.id, { ...l, ...t.get(l.id), chatFriend: i }) : We(i) && t.set("chat:" + i.id, { id: "chat:" + i.id, title: i.name, chatFriend: i, chatOnly: !0 });
      }
    }
    let o = [...t.values()].filter((n) => n && !n.deleted && Ye(n));
    if (a === "calendar") {
      const [n, i] = se();
      o = o.filter((l) => Te(l, n, i)).concat(le.filter((l) => Te(l, n, i) && Ye(l))), o.sort((l, u) => Se(l).localeCompare(Se(u)) || (l.start || 0) - (u.start || 0));
    } else a === "people" ? o.sort((n, i) => n.title.localeCompare(i.title)) : o.sort((n, i) => i.updatedAt - n.updatedAt);
    if (a === "notes" && K !== "all") return o.filter((n) => K === "open" ? Qe(n).remaining > 0 : Qe(n).total > 0);
    if (a === "people") {
      if (V === "chat") return o.filter((n) => n.chatFriend);
      if (V === "matches") {
        const n = qt(o);
        return o.filter((i) => n.has(i.id)).map((i) => ({ ...i, sharedDetails: [...n.get(i.id)].join(" \xB7 ") }));
      }
    }
    return o;
  };
  function Ct() {
    const e = h;
    let t = 60;
    const o = r("p", { class: "org-muted", text: Y(e, { weekday: "long", day: "numeric", month: "long" }) + " \xB7 08:00\u201318:00" }), n = r("div", { class: "org-slots", role: "group", "aria-label": "Suggested times" }), i = r("p", { role: "status", class: "org-muted" }), l = r("section", { class: "org org-time-finder" }, o, v.seg([["30", "30 min"], ["60", "1 hour"], ["90", "90 min"]], "60", (d) => {
      t = Number(d), s();
    }, { label: "Event length" }), i, n), u = c.sheet.open({ sheet: "calendar-times", title: "Find time", body: l }), p = () => w() && x && h === e && !M && !u.closed;
    function g() {
      if (X.value.trim() || D) return { message: "Clear your search to check the full schedule." };
      if (k) return { message: "Load all events with Show more, then try again." };
      if (B || Pe || !P || L || ue || navigator.onLine === !1)
        return { message: "The full calendar is unavailable. Refresh before choosing a time." };
      const d = (C) => Te(C, e, $(e, 1)), y = $e().filter(d);
      if (y.some((C) => C.formDraft || C.state === "conflict" || C.state === "failed") || f.localForms().some(d))
        return { message: "Review the pending event changes on this day before choosing a time." };
      const S = Vt(y, e, t), T = (S.length ? "Choose a start time to review a new event." : "No matching gaps left in these hours.") + (y.some((C) => C.allDay) ? " Check all-day and untimed items separately." : "");
      return { slots: S, message: T };
    }
    function s() {
      if (n.replaceChildren(), !p()) return;
      const { slots: d = [], message: y } = g();
      i.textContent = y;
      for (const S of d)
        n.append(q(ce(S.start) + " \u2013 " + ce(S.end), async () => {
          if (p()) {
            if (!g().slots?.some((T) => T.start === S.start && T.end === S.end)) {
              s();
              return;
            }
            ge(), u.now(), await F({ title: "", description: "", links: [], allDay: !1, ...S, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
          }
        }));
    }
    s();
  }
  const Ke = () => c.settings ? [{ icon: "settings", label: ee[a] + " settings", run: () => c.settings() }] : [];
  function Dt() {
    c.header.set({ title: ee[a], back: { label: ["item", "new", "friend"].includes(U?.key) ? "Back to " + (a === "people" ? "Contacts" : ee[a]) : "Back" }, line: "", crumb: { text: "InFlite", app: a }, sections: null, section: b, acts: a === "calendar" ? [{ icon: "calendar", label: "Connected calendars", run: () => c.workspace?.life?.calendars() }, ...Ke()] : a === "people" ? [{ icon: "more", label: "Contacts actions", run: () => {
      const e = r("div", { class: "org" }, q("Import contacts", () => (t.now(), ft()))), t = c.sheet.open({ sheet: "contacts-actions", title: "Contacts", body: e });
    } }, ...Ke()] : Ke() });
  }
  function Y(e, t) {
    return (/* @__PURE__ */ new Date(e + "T12:00:00")).toLocaleDateString([], t);
  }
  function St(e) {
    const t = A(), o = JSON.stringify([t, h, b, ie, e.map((u) => [u.id, u.start, u.end, u.startDate, u.endDate])]);
    if (_e === o) return;
    _e = o, ot.disabled = De(-1) === h, lt.disabled = De(1) === h, rt.textContent = Y(h, { month: "long", year: "numeric" }), ze.hidden = b !== "week", Je.hidden = b === "week";
    const n = N.contains(document.activeElement) ? document.activeElement?.dataset.date : null, [i] = se(), l = b === "week" ? ze : Je;
    if (l.replaceChildren(), b !== "week") for (let u = 0; u < 7; u++) l.append(r("span", { class: "org-weekday", text: Y($(ie ? "2026-11-15" : "2026-11-16", u), { weekday: "short" }) }));
    for (let u = 0; u < (b === "week" ? 7 : 42); u++) {
      const p = $(i, u), g = $(p, 1), s = (/* @__PURE__ */ new Date(p + "T00:00:00")).getTime(), d = (/* @__PURE__ */ new Date(g + "T00:00:00")).getTime(), y = e.reduce((T, C) => T + +(C.allDay ? C.startDate < g && C.endDate > p : C.start < d && C.end > s), 0), S = r("button", { type: "button", class: "org-date", data: { date: p, outside: p.slice(0, 7) !== h.slice(0, 7), today: p === t }, disabled: p < Le || p > Ne, "aria-current": p === t ? "date" : null, "aria-label": Y(p, { weekday: "long", day: "numeric", month: "long" }) + " \xB7 " + y + (y === 1 ? " item" : " items"), "aria-pressed": String(h === p), on: { click: () => ne(p) } }, b === "week" ? r("span", { text: Y(p, { weekday: "short" }) }) : null, r("strong", { text: (/* @__PURE__ */ new Date(p + "T12:00:00")).getDate() }), r("small", { class: y ? "org-date-dot" : "", "aria-hidden": !0 }));
      l.append(S);
    }
    n && l.querySelector('[data-date="' + CSS.escape(n) + '"]')?.focus({ preventScroll: !0 });
  }
  function E() {
    if (!w()) return;
    const e = H.contains(document.activeElement) ? document.activeElement?.closest("[data-record]")?.dataset.record : null;
    Be.textContent = B || (L && !P ? "Opening\u2026" : f.pending().some((s) => s.state === "conflict") ? "A change needs review. Open the marked item." : f.ready() ? "" : "Private device storage is unavailable. Editing is paused."), Be.dataset.tone = B ? "error" : "", qe.hidden = !k, qe.disabled = L, ye.hidden = !B, ye.disabled = L;
    const t = $e();
    xe && (xe.hidden = !t.length || !c.workspace.local.enabled());
    const o = a === "calendar" ? zt(t) : null;
    let n = t;
    if (a === "calendar") {
      ct.disabled = L || ue || !!M, St(t);
      const s = A(new Date(Number(h.slice(0, 4)), Number(h.slice(5, 7)), 1));
      n = t.filter((d) => Te(d, h, b === "week" ? $(h, 1) : s)), Ue.firstChild.textContent = b === "week" ? Y(h, { weekday: "long", day: "numeric", month: "short" }) : "Upcoming";
    }
    st.textContent = n.length ? n.length + (k ? "+" : "") + " " + (a === "notes" ? n.length === 1 ? "note" : "notes" : a === "people" ? n.length === 1 ? "person" : "people" : n.length === 1 ? "item" : "items") : "";
    const i = P && !L && !D && !R.size && !f.snapshot().some((s) => !s.deleted) && !f.localForms().length, l = a !== "calendar" && !n.length && !D && (i || !P && L);
    if (Ve.hidden = l, _.hidden = l, ve && (ve.hidden = l), be && (be.hidden = l), a !== "calendar") {
      const s = JSON.stringify([D, M, Z, K, V, k, L, P, B, n.map((d) => [d.id, d.version, d.title, d.updatedAt, d.pending, d.state, d.formDraft, d.matchPreview, d.preview, d.checkCount, d.doneCount, d.sharedDetails, d.organisation, d.email, d.phone, d.chatFriend, d.chatOnly])]);
      if (s === at) {
        m?.status();
        return;
      }
      at = s;
    }
    const u = H.cloneNode(!1);
    let p = "", g = u;
    if (a === "people" && V === "matches" && n.length && u.append(r("p", { class: "org-muted org-match-hint", text: "These contacts share an email address or phone number. Review them individually." + (k ? " Load more to check the rest." : "") })), !n.length && !L && !B) {
      const s = !D && a !== "calendar" && K === "all" && V === "all", d = r("section", { class: s ? "org-welcome" : "org-empty" });
      if (s) {
        const y = r("div", { class: "org-welcome-art", "aria-hidden": !0 }, a === "notes" ? r("div", { class: "org-paper org-paper-back" }) : r("div", { class: "org-portrait org-portrait-back" }, v.avatar("M")), a === "notes" ? r("div", { class: "org-paper" }, r("span", { class: "org-paper-mark" }, v.icon("file")), r("i"), r("i"), r("i")) : r("div", { class: "org-portrait" }, v.avatar("R")), r("span", { class: "org-art-badge" }, v.icon(a === "notes" ? "plus" : "person")));
        d.append(y, r("h2", { text: a === "notes" ? "No notes yet" : "No contacts yet" }), r("p", { text: a === "notes" ? "Start writing or make a checklist." : "Add someone, or bring your contacts with you." }), q(nt, Me, !0)), a === "notes" ? d.append(q("Start a checklist", () => F({ title: "Untitled checklist", text: "", checklist: [{ id: He(), text: "", done: !1 }], links: [] }))) : d.append(q("Import contacts", () => ft()));
      } else !D && a === "people" ? d.append(
        r("h3", { text: V === "chat" ? "No Chat contacts here" : "No matching contacts" }),
        r("p", { text: k ? "Load more contacts to check the next page." : V === "chat" ? "Chat friends appear here when Chats is available." : "No shared email addresses or phone numbers found." })
      ) : !D && a === "notes" && K === "open" ? d.append(r("h3", { text: k ? "No open lists here" : "All caught up" }), r("p", { text: k ? "Load more notes to check the next page." : "No unfinished checklist items." })) : d.append(...[r("span", { class: "org-empty-icon" }, v.icon(a === "notes" ? "file" : a === "people" ? "person" : "calendar")), r("h3", { text: D ? "No results" : a === "notes" ? "No checklists yet" : "Nothing scheduled" }), r("p", { text: D ? "Try another name or title." : a === "notes" ? "Turn your next note into a list." : b === "week" ? "Nothing scheduled for this day." : "Nothing else scheduled this month." }), a === "notes" ? q("Start a checklist", () => F({ title: "Untitled checklist", text: "", checklist: [{ id: He(), text: "", done: !1 }], links: [] })) : null].filter(Boolean));
      u.append(d);
    }
    for (const s of n) {
      const d = a === "calendar" ? Se(s) < h ? h : Se(s) : a === "people" ? (s.title.trim()[0] || "#").toLocaleUpperCase() : Z === "list" ? A(s.updatedAt || Date.now()) === A() ? "Today" : A(s.updatedAt || Date.now()) === $(A(), -1) ? "Yesterday" : "Earlier" : "";
      d && d !== p && (p = d, u.append(r("h3", { class: "org-day-label", text: a === "calendar" ? Y(p, { weekday: "long", day: "numeric", month: "long" }) : p })), g = r("div", { class: "org-record-group" }), u.append(g));
      const y = r("button", { type: "button", class: "org-record", data: { record: s.id }, "aria-current": M === s.id ? "true" : null, on: { click: me(() => s.chatOnly ? Lt(s.chatFriend.id) : s.source ? Nt(s) : Q(s.id)) } }), S = r("span", { class: "org-record-copy" }, r("strong", { text: s.title }));
      if (a === "calendar") {
        o.has(s.id) && (y.dataset.overlap = "true", S.append(r("span", { class: "org-overlap", text: "Overlaps another event" })));
        const T = s.ride ? "To plan" : s.allDay ? s.source ? "Date only" : "All day" : A(s.start) < h ? "Ongoing" : ce(s.start);
        y.append(r("span", { class: "org-event-time" }, r("strong", { text: T }), !s.allDay && s.end - s.start > 6e4 ? r("small", { text: (A(s.end) > p ? Y(A(s.end), { day: "numeric", month: "short" }) + " " : "") + ce(s.end) }) : null));
        const C = s.source ? s.ride ? "Fitness \xB7 choose a time" : s.label : s.links?.length ? s.links.length + " linked " + (s.links.length === 1 ? "item" : "items") : "";
        C && S.append(r("span", { class: "org-muted", text: C })), y.dataset.source = s.source?.app || "calendar";
      } else if (a === "notes") {
        const { total: T, done: C } = Qe(s);
        y.append(r("span", { class: "org-note-symbol" }, v.icon(T ? "check" : "file")));
        const Mt = (s.matchPreview ?? s.preview ?? s.text ?? "").trim();
        S.append(r("span", { class: "org-note-preview org-muted", text: Mt || "No additional text" })), T && (y.dataset.complete = String(C === T), S.append(r("progress", { class: "org-note-progress", max: T, value: C, "aria-label": "Checklist progress" }))), S.append(r("span", { class: "org-note-meta" }, r("span", { text: s.updatedAt ? new Date(s.updatedAt).toLocaleDateString([], { month: "short", day: "numeric" }) : "Just now" }), T ? r("span", { text: C + " / " + T + " checked" }) : null));
      } else {
        y.append(r("span", { class: "org-record-avatar" }, v.avatar(s.title)));
        const T = s.sharedDetails || s.organisation || s.email || s.phone || (s.chatFriend?.handle && s.title !== "@" + s.chatFriend.handle ? "@" + s.chatFriend.handle : "");
        S.append(r("span", { class: "org-muted", text: s.chatFriend ? [T, "Chat friend"].filter(Boolean).join(" \xB7 ") : T || "Contact" }));
      }
      y.append(S), a !== "notes" && y.append(v.icon("chev")), s.formDraft && y.append(r("span", { class: "org-pending", text: "Draft" })), s.pending && y.append(r("span", { class: "org-pending", text: s.state === "conflict" ? "Review" : s.state === "failed" ? "Retry" : "Saving" })), g.append(y);
    }
    (a === "calendar" || !H.isEqualNode(u)) && H.replaceChildren(...u.childNodes), e && document.activeElement?.dataset.record !== e && H.querySelector('[data-record="' + CSS.escape(e) + '"]')?.focus({ preventScroll: !0 }), m?.status();
  }
  function Tt(e, t, o) {
    if (!(!w() || !x)) {
      Oe = t, Re = !!o, R.clear();
      for (const n of e) R.set(n.id, n);
      ae.hidden = !["locked", "signin", "key", "unavailable"].includes(t), ae.replaceChildren(r("a", { href: "/chats/#friends", text: t === "locked" ? "Unlock Chats to see friends" : "Open Chats to see friends" })), E(), pt(), m?.refreshFriend();
    }
  }
  function Ze() {
    fe?.(), fe = null, R.clear(), Oe = "", Re = !1, ae && (ae.hidden = !0), m?.refreshFriend(), j && (j = null, I.replaceChildren());
  }
  function Lt(e) {
    !R.has(e) || !x || (ge(), c.nav.go(c.nav.href("friend", e)));
  }
  const je = () => Promise.all([import("./editor.js"), import("/roof/modules.js").then((e) => e.loadStyles(new URL("./editor.css", import.meta.url).pathname))]).then(([e]) => e);
  async function ut(e) {
    const t = ++te;
    try {
      await m?.flush();
    } catch (i) {
      we(e, t, i);
      return;
    }
    if (!G(e, t)) return;
    m?.destroy(), m = null, M = "chat:" + e.arg, I.hidden = !1, N.dataset.detail = "true", I.replaceChildren(r("p", { role: "status", text: "Opening contact\u2026" }));
    const o = j = { route: e, update: null }, n = () => w() && x && U === e && j === o;
    E();
    try {
      const { openFriendProfile: i } = await je();
      if (!n()) return;
      o.update = i(c, { detail: I, id: e.arg, current: n, store: f, go: Q, findContact: () => dt().get(e.arg)?.id }), pt();
    } catch (i) {
      j === o && U === e && x && w() && I.replaceChildren(v.error({ title: "This contact couldn\u2019t open", body: i.message, acts: [{ label: "Try again", run: me(() => ut(e)) }] }));
    }
  }
  function pt() {
    const e = j;
    e?.update?.(R.get(e.route.arg), Oe, Re);
  }
  async function ft() {
    const [e] = await Promise.all([import("./import.js"), import("/roof/modules.js").then((t) => t.loadStyles(new URL("./editor.css", import.meta.url).pathname))]);
    w() && x && e.openImport({ F: c, store: f, onImported: () => z() });
  }
  async function z(e = !1) {
    if (!w()) return;
    const t = ++Fe, o = a === "calendar" ? se() : null, n = o && JSON.stringify([D, o]);
    pe?.abort();
    const i = pe = new AbortController(), l = () => w() && !i.signal.aborted && t === Fe, u = !e && J.get(n);
    u && Date.now() - u.at < 6e4 && (O = new Set(u.ids), k = u.cursor, le = u.external, P = !0), o && (ue = !0, Pe = !1), L = !0, B = "", E();
    const p = o ? import("./connected.js").then(({ calendarSources: g }) => {
      if (!l() || !x) return null;
      const s = Date.now() - et > 15 * 6e4;
      return s && (et = Date.now()), g(c, o, { current: () => x && l(), refresh: s, onPartial: () => {
        l() && (Pe = !0);
      }, onRefresh: () => {
        l() && z();
      } });
    }).then((g) => ({ rows: g }), (g) => ({ error: g })) : null;
    try {
      const g = await f.list({ q: D, cursor: e ? k : null, range: o, signal: i.signal });
      if (!l() || !g) return;
      e || (O = /* @__PURE__ */ new Set(), de.clear());
      for (const s of g.records)
        O.add(s.id), s.matchPreview && de.set(s.id, { version: s.version, text: s.matchPreview });
      if (k = g.cursor, P = !0, L = !1, E(), p) {
        const s = await p;
        if (!l()) return;
        if (s.error) throw s.error;
        s.rows && (le = s.rows), J.delete(n), J.set(n, { ids: [...O], cursor: k, external: le, at: Date.now() }), J.size > 4 && J.delete(J.keys().next().value);
      }
    } catch (g) {
      l() && (B = navigator.onLine === !1 ? "Offline \xB7 your pending changes are kept on this device." : g.message);
    } finally {
      l() && (ue = !1, L = !1, E());
    }
  }
  async function ht(e, { initial: t, chat: o } = {}) {
    const n = U, i = ++te;
    if (!(M === e && m && !o)) {
      try {
        await m?.flush();
      } catch (l) {
        we(n, i, l);
        return;
      }
      if (G(n, i)) {
        m?.destroy(), m = null, M = e, I.hidden = !1, N.dataset.detail = "true", I.replaceChildren(r("p", { role: "status", text: "Opening\u2026" }));
        try {
          const [l, u] = await Promise.all([je(), t ? Promise.resolve(t) : f.get(e)]);
          if (!G(n, i)) return;
          if (o && !R.has(o.id)) {
            Ie();
            return;
          }
          m = l.createEditor({ F: c, kind: a, id: e, value: u, store: f, detail: I, go: Q, home: Ie, date: h, chat: o, friendFor: (p) => R.get(p), onSaved: () => {
            const p = f.view(e);
            !D || p && Ye(p, !1) ? O.add(e) : O.delete(e), E();
          }, exportValue: Et, linkPicker: () => import("./links.js").then((p) => p.chooseLink(c, a)), prepareInvitation: kt }), E();
        } catch (l) {
          G(n, i) && I.replaceChildren(v.error({ title: "This item could not open", body: l.message, acts: [{ label: "Try again", run: () => {
            M = null, ht(e, { initial: t, chat: o });
          } }] }));
        }
      }
    }
  }
  async function F(e, { persist: t = a === "notes", current: o = () => w() && x } = {}) {
    if (!o()) return !1;
    if (!f.ready()) throw Error("Enable private device storage before creating an item.");
    const n = He(), i = e || { title: a === "notes" ? "Untitled note" : "", links: [], ...a === "notes" ? { text: "", checklist: [] } : a === "people" ? { email: "", phone: "", organisation: "", details: "" } : { description: "", allDay: !1, start: (/* @__PURE__ */ new Date(h + "T09:00:00")).getTime(), end: (/* @__PURE__ */ new Date(h + "T10:00:00")).getTime(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } }, l = t ? await f.save(n, i, { version: 0 }) : { id: n, kind: a, ...i, version: 0 };
    return o() && Q(n, { initial: l }, !0), !0;
  }
  async function Nt(e) {
    const { openCalendarSource: t } = await import("./connected.js");
    w() && x && t(c, e, { create: F });
  }
  async function Et(e) {
    const t = await import("./actions.js");
    if (w() && x) return t.exportValue(c, a, e);
  }
  async function kt(e) {
    const t = await import("./actions.js");
    if (w() && x) return t.prepareInvitation(c, e);
  }
  const At = () => {
    if (c.workspace?.changed(), !D) for (const e of f.snapshot()) !O.has(e.id) && e.updatedAt > Date.now() - 3e3 && O.add(e.id);
    E();
  }, Pt = f.subscribe(At);
  let Ge = !1;
  function mt(e) {
    clearTimeout(oe), !(Ge || e.isComposing) && (oe = setTimeout(() => {
      const t = X.value.trim();
      t !== D && (D = t, O.clear(), de.clear(), k = null, P = !1, z());
    }, 240));
  }
  X.addEventListener("compositionstart", () => {
    Ge = !0, clearTimeout(oe);
  }), X.addEventListener("compositionend", (e) => {
    Ge = !1, mt(e);
  }), X.addEventListener("input", mt);
  const gt = (e) => ({ id: a + ":" + e.id, app: a, name: e.title + (a === "calendar" ? ".ics" : ".txt"), mime: a === "calendar" ? "text/calendar" : "text/plain", category: "document", objectId: e.id, intent: "open", downloadIntent: "download", modifiedAt: e.updatedAt }), Ot = c.workspace?.provide({
    snapshot: () => ({ status: B ? "error" : "ready", availability: { local: f.ready(), pending: f.pending().length, saving: f.pending().some((e) => e.state === "saving"), draft: !!m?.dirty() || f.localForms().length > 0, error: f.pending().some((e) => ["failed", "conflict"].includes(e.state)) }, actions: [{ id: "new", label: a === "calendar" ? "New event" : a === "notes" ? "New note" : "Add person", enabled: f.ready() }], files: f.snapshot().filter((e) => !e.deleted).map(gt) }),
    async run(e, t, o = {}) {
      const n = () => w() && x && c.workspace.active() && !o.signal?.aborted && o.current?.() !== !1;
      if (!n()) return { ok: !1 };
      if (e === "handoff") {
        const i = c.workspace.handoffs?.take(t);
        if (!i || !["notes", "calendar"].includes(a) || i.kind !== (a === "notes" ? "note-draft" : "event-draft")) return { ok: !1 };
        const { openHiveDraft: l } = await je();
        if (!n()) return { ok: !1, cancelled: !0 };
        const u = U, g = l(c, a, i, { current: () => w() && x && U === u && c.workspace.active(), create: async (s, d) => (await m?.flush(), d() ? F(s, { persist: !0, current: d }) : !1) });
        return { ok: !!g, pending: !!g };
      }
      if (e === "new")
        return Me(), { ok: !0 };
      if (!/^[a-f0-9]{32}$/.test(t || "")) return { ok: !1 };
      if (e === "open")
        return Q(t), { ok: !0 };
      if (e === "download") {
        const [{ downloadValue: i }, l] = await Promise.all([import("./actions.js"), f.get(t)]);
        if (n()) return i(c, N, a, l);
      }
      return { ok: !1 };
    },
    async search(e, t = {}) {
      const o = await f.list({ q: e, signal: t.signal });
      return o && w() && !t.signal?.aborted && (!t.current || t.current()) ? { status: "ready", entries: o.records.slice(0, 8).map((n) => ({ title: n.title, sub: n.matchPreview || n.preview || ee[a], path: "/" + a + "/#item=" + n.id })) } : { status: "error", entries: [] };
    },
    async files({ query: e = "", current: t = () => !0, signal: o } = {}) {
      const n = await f.list({ q: e, signal: o });
      return n && w() && t() ? { status: "ready", more: !!n.cursor, files: n.records.map(gt) } : { status: "error", files: [] };
    }
  }), Rt = (e) => {
    w() && e.detail?.owner === (c.session.view?.user?.id || c.session.user?.id) && e.detail?.kind === a && (J.clear(), x ? z() : P = !1);
  };
  window.addEventListener("inflite:organise-change", Rt, { signal: re });
  const It = () => {
    x && document.visibilityState === "visible" && z();
  };
  document.addEventListener("visibilitychange", It, { signal: re });
  const wt = () => {
    Pt(), pe?.abort(), J.clear(), clearTimeout(oe), Ze(), m?.destroy(), Ot?.(), N.replaceChildren();
  };
  return re.addEventListener("abort", wt, { once: !0 }), {
    show(e) {
      const t = !!N.dataset.detail;
      x = !0, U = e, j = null;
      const o = he?.id === e.arg ? he : void 0;
      if (he = null, a === "people" && (c.preference?.("friends") === !1 ? Ze() : fe || (fe = c.watchChatFriends?.(Tt))), a === "notes") {
        const l = c.preference?.("layout") === "grid" ? "grid" : "list";
        l !== tt && (Z = tt = l, N.dataset.notesView = l);
      }
      if (a === "calendar") {
        ie = c.preference?.("week") === "sun";
        const l = c.preference?.("time");
        Ae = ["h12", "h24"].includes(l) ? l : "auto";
      }
      if (a === "calendar" && e.key === "date" && (h = Xe(e.arg) ? e.arg : A(), W.value = h, b = "week"), ["item", "new"].includes(e.key) || (b = e.section || b), a === "calendar" && e.key === "week" && !location.hash && c.preference?.("view") === "agenda" && (b = "agenda"), it?.set(b), Dt(), (!P && !L || a === "calendar") && z(), e.key === "new") {
        const l = ++te, u = () => G(e, l);
        Promise.resolve(m?.flush()).then(() => F(void 0, { current: u })).catch((p) => we(e, l, p));
        return;
      }
      if (e.key === "item" && /^[a-f0-9]{32}$/.test(e.arg || "")) {
        ht(e.arg, o);
        return;
      }
      if (a === "people" && e.key === "friend" && /^[\w-]{1,40}$/.test(e.arg || "")) {
        me(() => ut(e))();
        return;
      }
      const n = ++te, i = m;
      Promise.resolve(i?.flush()).then(() => {
        G(e, n) && (i?.destroy(), m = null, M = null, I.hidden = !0, delete N.dataset.detail, E(), t && Ee !== null && (scrollTo(0, Ee), ke && H.querySelector('[data-record="' + CSS.escape(ke) + '"]')?.focus({ preventScroll: !0 })));
      }).catch((l) => we(e, n, l));
    },
    hide() {
      x = !1, pe?.abort(), L = !1, Ze(), a === "people" && E(), m?.flush().catch((e) => {
        w() && c.toast(e.message);
      });
    },
    back() {
      return m ? (m.close(), !0) : U?.key === "friend" ? (Ie(), !0) : !1;
    },
    busy: () => !!m?.dirty() || f.busy(),
    flush: async () => (await m?.flush(), f.flush()),
    sendable: () => null,
    workspace: () => null,
    unmount: wt
  };
}
export {
  $t as mountApp
};
