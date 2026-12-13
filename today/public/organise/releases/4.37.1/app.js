import { operationId as Ze } from "/roof/system-client.js";
import { localDay as A, addDays as $, eventDay as De, overlaps as Se, calendarDraft as Mt, checklistState as je, matchingContacts as Bt, monthStep as qt, timeOptions as Ut, overlappingEvents as Vt, firstCalendarDay as Te, lastCalendarDay as Le, validCalendarDay as Ge } from "./model.js";
const ee = { calendar: "Calendar", notes: "Notes", people: "People" }, zt = { calendar: [["week", "Week"], ["agenda", "Month"]], notes: [["all", "All notes"]], people: [["contacts", "Contacts"]] };
async function Yt(N, c, t) {
  const v = c.ui, r = v.el, f = await (c.workspace?.organiseStore?.(t) || import("./store.js").then((e) => e.createStore(c, t))), re = c.signal, wt = c.session.view?.user?.id || c.session.user?.id, b = () => !re.aborted && (c.session.view?.user?.id || c.session.user?.id) === wt;
  let Ne = null, Ee = null, He = "", U = null, C = !1, P = !1, Qe = 0, D = "", k = null, O = /* @__PURE__ */ new Set(), m = null, M = null, te = 0, L = !1, B = "", h = A(), y = zt[t][0][0], oe = 0, le = [], K = "all", Z = "list", Xe = 0, ie = !1, _e = null, ke = "auto";
  const ce = (e) => new Date(e).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", ...ke === "auto" ? {} : { hour12: ke === "h12" } }), R = /* @__PURE__ */ new Map(), de = /* @__PURE__ */ new Map(), J = /* @__PURE__ */ new Map();
  let V = "all", ue = !1, Ae = !1, pe = null, Fe = "", fe = null, Pe = "", Oe = !1, j = null, he = null;
  N.classList.add("org"), N.dataset.organise = t, N.dataset.notesView = Z;
  const me = (e) => () => {
    try {
      Promise.resolve(e()).catch((a) => {
        b() && c.toast(a.message);
      });
    } catch (a) {
      b() && c.toast(a.message);
    }
  }, q = (e, a, o = !1) => v.btn(e, { primary: o, run: me(a) }), ge = () => {
    N.dataset.detail || (Ne = scrollY, Ee = document.activeElement?.closest("[data-record]")?.dataset.record || null);
  }, Q = (e, a, o = !1) => {
    ge(), he = a ? { id: e, ...a } : null, c.nav.go("/" + t + "/#item=" + e, { replace: o });
  }, Re = () => c.nav.go("/" + t + "/#" + y, { replace: !0, kind: "pop" }), Ie = () => {
    ge(), c.nav.go("/" + t + "/#new");
  }, G = (e, a) => b() && C && U === e && a === te;
  function we(e, a, o) {
    G(e, a) && (c.toast(o.message), m && Q(M, null, !0));
  }
  const et = t === "calendar" ? "New event" : t === "notes" ? "New note" : "Add person", X = r("input", { type: "search", class: "org-search", maxlength: 160, placeholder: t === "people" ? "Search contacts" : t === "notes" ? "Search notes" : "Search events", "aria-label": "Search " + ee[t] }), Me = r("p", { class: "org-status", role: "status" }), H = r("div", { class: "org-list" }), I = r("section", { class: "org-detail", hidden: !0, "aria-label": ee[t] + " editor" }), Be = q("Show more", () => z(!0)), ye = q("Try again", () => z()), tt = r("span", { class: "org-library-count" }), yt = v.btn(et, { icon: "plus", primary: !0, run: Ie }), at = r("div", { class: "org-library-caption" }, t === "calendar" ? r("h2", { text: "Schedule" }) : null, tt), qe = r("div", { class: "org-library-head" }, at, yt), _ = r("label", { class: "org-search-box" }, v.icon("search"), X), ve = t === "notes" ? r("div", { class: "org-library-options" }, v.seg([["all", "All notes"], ["lists", "Checklists"], ["open", "Open"]], K, (e) => {
    K = e, E();
  }, { label: "Notes collection" }), v.iconBtn("grid", { label: "Switch notes layout", run: () => {
    Z = Z === "list" ? "grid" : "list", N.dataset.notesView = Z, E();
  } })) : null, be = t === "people" ? r("div", { class: "org-library-options" }, v.seg([["all", "All"], ["chat", "Chat"], ["matches", "Duplicates"]], V, (e) => {
    V = e, E();
  }, { label: "Filter contacts" })) : null, ae = t === "people" ? r("p", { class: "org-muted", hidden: !0 }) : null, xe = r("section", { class: "org-browser" }, qe, _, Me, ye, ae, H, Be);
  ye.hidden = !0, qe.hidden = _.hidden = t !== "calendar", (ve || be) && xe.insertBefore(ve || be, _);
  const Ue = r("nav", { class: "org-week-strip", "aria-label": "Choose a date" }), nt = r("h2"), Ve = r("div", { class: "org-month-grid" }), W = r("input", { type: "date", min: Te, max: Le, value: h, "aria-label": "Calendar date" }), vt = r("label", { class: "org-date-picker" }, nt, W);
  function ne(e) {
    if (!Ge(e) || e === h) return;
    const a = se()[0];
    h = e, W.value = h, (P || L) && !B && se()[0] === a ? E() : z();
  }
  function Ce(e) {
    const a = /* @__PURE__ */ new Date(h + "T12:00:00");
    a.setDate(a.getDate() + e * 7);
    const o = y === "week" ? A(a) : qt(h, e);
    return o < Te ? Te : o > Le ? Le : o;
  }
  const st = t === "calendar" && v.iconBtn("back", { label: "Previous", run: () => ne(Ce(-1)) }), rt = t === "calendar" && v.iconBtn("chev", { label: "Next", run: () => ne(Ce(1)) }), ot = t === "calendar" ? v.seg([["agenda", "Month"], ["week", "Week"]], y, (e) => {
    y = e, c.nav.go("/calendar/#" + e);
  }, { label: "Calendar view" }) : null, lt = t === "calendar" && q("Find time", xt);
  if (t === "calendar") {
    const e = r("div", { class: "org-schedule-tools" });
    xe.insertBefore(e, _), e.append(_, lt);
    const a = r("div", { class: "org-month-nav" }, st, rt), o = r("section", { class: "org-calendar-panel", "aria-label": "Calendar dates" }, r("div", { class: "org-month-head" }, vt, a), r("div", { class: "org-calendar-controls" }, ot, q("Today", () => ne(A()))), Ue, Ve);
    xe.prepend(o), W.addEventListener("change", () => {
      W.validity.valid && Ge(W.value) ? ne(W.value) : W.value = h;
    });
  }
  const bt = r("div", { class: "org-layout" }, xe, I);
  N.replaceChildren(bt);
  function se() {
    const e = y === "week" ? h : h.slice(0, 8) + "01", a = $(e, -(((/* @__PURE__ */ new Date(e + "T12:00:00")).getDay() + (ie ? 0 : 6)) % 7));
    return [a, $(a, y === "week" ? 7 : 42)];
  }
  const ze = (e) => !D || [e.name, e.handle, "@" + e.handle].some((a) => a.toLocaleLowerCase().includes(D.toLocaleLowerCase())), Je = (e, a = !0) => !D || a && O.has(e.id) || e.chatFriend && ze(e.chatFriend) || [e.title, e.preview, e.text, e.description, e.details, e.email, e.phone, e.organisation, ...(e.checklist || []).map((o) => o.text)].some((o) => o?.toLocaleLowerCase().includes(D.toLocaleLowerCase()));
  function it() {
    const e = /* @__PURE__ */ new Map(), a = new Map(f.snapshot().map((o) => [o.id, o]));
    for (const o of f.localForms()) a.set(o.id, o);
    for (const o of a.values()) for (const n of o.links || [])
      n.app === "chats" && R.has(n.id) && !e.has(n.id) && e.set(n.id, o);
    return e;
  }
  const ct = () => {
    const e = [...f.localForms(), ...f.pending()], a = new Map([...O].map((n) => {
      const i = f.view(n), l = de.get(n);
      return [n, i && !i.pending && l?.version === i.version ? { ...i, matchPreview: l.text } : i];
    }));
    for (const n of e) a.set(n.id, t === "calendar" ? Mt(n) : n);
    if (t === "people" && R.size) {
      const n = it();
      for (const i of R.values()) {
        const l = n.get(i.id);
        l ? (a.has(l.id) || ze(i)) && a.set(l.id, { ...l, ...a.get(l.id), chatFriend: i }) : ze(i) && a.set("chat:" + i.id, { id: "chat:" + i.id, title: i.name, chatFriend: i, chatOnly: !0 });
      }
    }
    let o = [...a.values()].filter((n) => n && !n.deleted && Je(n));
    if (t === "calendar") {
      const [n, i] = se();
      o = o.filter((l) => Se(l, n, i)).concat(le.filter((l) => Se(l, n, i) && Je(l))), o.sort((l, u) => De(l).localeCompare(De(u)) || (l.start || 0) - (u.start || 0));
    } else t === "people" ? o.sort((n, i) => n.title.localeCompare(i.title)) : o.sort((n, i) => i.updatedAt - n.updatedAt);
    if (t === "notes" && K !== "all") return o.filter((n) => K === "open" ? je(n).remaining > 0 : je(n).total > 0);
    if (t === "people") {
      if (V === "chat") return o.filter((n) => n.chatFriend);
      if (V === "matches") {
        const n = Bt(o);
        return o.filter((i) => n.has(i.id)).map((i) => ({ ...i, sharedDetails: [...n.get(i.id)].join(" \xB7 ") }));
      }
    }
    return o;
  };
  function xt() {
    const e = h;
    let a = 60;
    const o = r("p", { class: "org-muted", text: Y(e, { weekday: "long", day: "numeric", month: "long" }) + " \xB7 08:00\u201318:00" }), n = r("div", { class: "org-slots", role: "group", "aria-label": "Suggested times" }), i = r("p", { role: "status", class: "org-muted" }), l = r("section", { class: "org org-time-finder" }, o, v.seg([["30", "30 min"], ["60", "1 hour"], ["90", "90 min"]], "60", (d) => {
      a = Number(d), s();
    }, { label: "Event length" }), i, n), u = c.sheet.open({ sheet: "calendar-times", title: "Find time", body: l }), p = () => b() && C && h === e && !M && !u.closed;
    function g() {
      if (X.value.trim() || D) return { message: "Clear your search to check the full schedule." };
      if (k) return { message: "Load all events with Show more, then try again." };
      if (B || Ae || !P || L || ue || navigator.onLine === !1)
        return { message: "The full calendar is unavailable. Refresh before choosing a time." };
      const d = (x) => Se(x, e, $(e, 1)), w = ct().filter(d);
      if (w.some((x) => x.formDraft || x.state === "conflict" || x.state === "failed") || f.localForms().some(d))
        return { message: "Review the pending event changes on this day before choosing a time." };
      const S = Ut(w, e, a), T = (S.length ? "Choose a start time to review a new event." : "No matching gaps left in these hours.") + (w.some((x) => x.allDay) ? " Check all-day and untimed items separately." : "");
      return { slots: S, message: T };
    }
    function s() {
      if (n.replaceChildren(), !p()) return;
      const { slots: d = [], message: w } = g();
      i.textContent = w;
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
  const We = () => c.settings ? [{ icon: "settings", label: ee[t] + " settings", run: () => c.settings() }] : [];
  function Ct() {
    c.header.set({ title: ee[t], back: { label: ["item", "new", "friend"].includes(U?.key) ? "Back to " + (t === "people" ? "Contacts" : ee[t]) : "Back" }, line: "", crumb: { text: "InFlite", app: t }, sections: null, section: y, acts: t === "calendar" ? [{ icon: "calendar", label: "Connected calendars", run: () => c.workspace?.life?.calendars() }, ...We()] : t === "people" ? [{ icon: "more", label: "Contacts actions", run: () => {
      const e = r("div", { class: "org" }, q("Import contacts", () => (a.now(), pt()))), a = c.sheet.open({ sheet: "contacts-actions", title: "Contacts", body: e });
    } }, ...We()] : We() });
  }
  function Y(e, a) {
    return (/* @__PURE__ */ new Date(e + "T12:00:00")).toLocaleDateString([], a);
  }
  function Dt(e) {
    const a = A(), o = JSON.stringify([a, h, y, ie, e.map((u) => [u.id, u.start, u.end, u.startDate, u.endDate])]);
    if (He === o) return;
    He = o, st.disabled = Ce(-1) === h, rt.disabled = Ce(1) === h, nt.textContent = Y(h, { month: "long", year: "numeric" }), Ue.hidden = y !== "week", Ve.hidden = y === "week";
    const n = N.contains(document.activeElement) ? document.activeElement?.dataset.date : null, [i] = se(), l = y === "week" ? Ue : Ve;
    if (l.replaceChildren(), y !== "week") for (let u = 0; u < 7; u++) l.append(r("span", { class: "org-weekday", text: Y($(ie ? "2026-11-15" : "2026-11-16", u), { weekday: "short" }) }));
    for (let u = 0; u < (y === "week" ? 7 : 42); u++) {
      const p = $(i, u), g = $(p, 1), s = (/* @__PURE__ */ new Date(p + "T00:00:00")).getTime(), d = (/* @__PURE__ */ new Date(g + "T00:00:00")).getTime(), w = e.reduce((T, x) => T + +(x.allDay ? x.startDate < g && x.endDate > p : x.start < d && x.end > s), 0), S = r("button", { type: "button", class: "org-date", data: { date: p, outside: p.slice(0, 7) !== h.slice(0, 7), today: p === a }, disabled: p < Te || p > Le, "aria-current": p === a ? "date" : null, "aria-label": Y(p, { weekday: "long", day: "numeric", month: "long" }) + " \xB7 " + w + (w === 1 ? " item" : " items"), "aria-pressed": String(h === p), on: { click: () => ne(p) } }, y === "week" ? r("span", { text: Y(p, { weekday: "short" }) }) : null, r("strong", { text: (/* @__PURE__ */ new Date(p + "T12:00:00")).getDate() }), r("small", { class: w ? "org-date-dot" : "", "aria-hidden": !0 }));
      l.append(S);
    }
    n && l.querySelector('[data-date="' + CSS.escape(n) + '"]')?.focus({ preventScroll: !0 });
  }
  function E() {
    if (!b()) return;
    const e = H.contains(document.activeElement) ? document.activeElement?.closest("[data-record]")?.dataset.record : null;
    Me.textContent = B || (L && !P ? "Opening\u2026" : f.pending().some((s) => s.state === "conflict") ? "A change needs review. Open the marked item." : f.ready() ? "" : "Private device storage is unavailable. Editing is paused."), Me.dataset.tone = B ? "error" : "", Be.hidden = !k, Be.disabled = L, ye.hidden = !B, ye.disabled = L;
    const a = ct(), o = t === "calendar" ? Vt(a) : null;
    let n = a;
    if (t === "calendar") {
      lt.disabled = L || ue || !!M, Dt(a);
      const s = A(new Date(Number(h.slice(0, 4)), Number(h.slice(5, 7)), 1));
      n = a.filter((d) => Se(d, h, y === "week" ? $(h, 1) : s)), at.firstChild.textContent = y === "week" ? Y(h, { weekday: "long", day: "numeric", month: "short" }) : "Upcoming";
    }
    tt.textContent = n.length ? n.length + (k ? "+" : "") + " " + (t === "notes" ? n.length === 1 ? "note" : "notes" : t === "people" ? n.length === 1 ? "person" : "people" : n.length === 1 ? "item" : "items") : "";
    const i = P && !L && !D && !R.size && !f.snapshot().some((s) => !s.deleted) && !f.localForms().length, l = t !== "calendar" && !n.length && !D && (i || !P && L);
    if (qe.hidden = l, _.hidden = l, ve && (ve.hidden = l), be && (be.hidden = l), t !== "calendar") {
      const s = JSON.stringify([D, M, Z, K, V, k, L, P, B, n.map((d) => [d.id, d.version, d.title, d.updatedAt, d.pending, d.state, d.formDraft, d.matchPreview, d.preview, d.checkCount, d.doneCount, d.sharedDetails, d.organisation, d.email, d.phone, d.chatFriend, d.chatOnly])]);
      if (s === Fe) {
        m?.status();
        return;
      }
      Fe = s;
    }
    const u = H.cloneNode(!1);
    let p = "", g = u;
    if (t === "people" && V === "matches" && n.length && u.append(r("p", { class: "org-muted org-match-hint", text: "These contacts share an email address or phone number. Review them individually." + (k ? " Load more to check the rest." : "") })), !n.length && !L && !B) {
      const s = !D && t !== "calendar" && K === "all" && V === "all", d = r("section", { class: s ? "org-welcome" : "org-empty" });
      if (s) {
        const w = r("div", { class: "org-welcome-art", "aria-hidden": !0 }, t === "notes" ? r("div", { class: "org-paper org-paper-back" }) : r("div", { class: "org-portrait org-portrait-back" }, v.avatar("M")), t === "notes" ? r("div", { class: "org-paper" }, r("span", { class: "org-paper-mark" }, v.icon("file")), r("i"), r("i"), r("i")) : r("div", { class: "org-portrait" }, v.avatar("R")), r("span", { class: "org-art-badge" }, v.icon(t === "notes" ? "plus" : "person")));
        d.append(w, r("h2", { text: t === "notes" ? "No notes yet" : "No contacts yet" }), r("p", { text: t === "notes" ? "Start writing or make a checklist." : "Add someone, or bring your contacts with you." }), q(et, Ie, !0)), t === "notes" ? d.append(q("Start a checklist", () => F({ title: "Untitled checklist", text: "", checklist: [{ id: Ze(), text: "", done: !1 }], links: [] }))) : d.append(q("Import contacts", () => pt()));
      } else !D && t === "people" ? d.append(
        r("h3", { text: V === "chat" ? "No Chat contacts here" : "No matching contacts" }),
        r("p", { text: k ? "Load more contacts to check the next page." : V === "chat" ? "Chat friends appear here when Chats is available." : "No shared email addresses or phone numbers found." })
      ) : !D && t === "notes" && K === "open" ? d.append(r("h3", { text: k ? "No open lists here" : "All caught up" }), r("p", { text: k ? "Load more notes to check the next page." : "No unfinished checklist items." })) : d.append(...[r("span", { class: "org-empty-icon" }, v.icon(t === "notes" ? "file" : t === "people" ? "person" : "calendar")), r("h3", { text: D ? "No results" : t === "notes" ? "No checklists yet" : "Nothing scheduled" }), r("p", { text: D ? "Try another name or title." : t === "notes" ? "Turn your next note into a list." : y === "week" ? "Nothing scheduled for this day." : "Nothing else scheduled this month." }), t === "notes" ? q("Start a checklist", () => F({ title: "Untitled checklist", text: "", checklist: [{ id: Ze(), text: "", done: !1 }], links: [] })) : null].filter(Boolean));
      u.append(d);
    }
    for (const s of n) {
      const d = t === "calendar" ? De(s) < h ? h : De(s) : t === "people" ? (s.title.trim()[0] || "#").toLocaleUpperCase() : Z === "list" ? A(s.updatedAt || Date.now()) === A() ? "Today" : A(s.updatedAt || Date.now()) === $(A(), -1) ? "Yesterday" : "Earlier" : "";
      d && d !== p && (p = d, u.append(r("h3", { class: "org-day-label", text: t === "calendar" ? Y(p, { weekday: "long", day: "numeric", month: "long" }) : p })), g = r("div", { class: "org-record-group" }), u.append(g));
      const w = r("button", { type: "button", class: "org-record", data: { record: s.id }, "aria-current": M === s.id ? "true" : null, on: { click: me(() => s.chatOnly ? Tt(s.chatFriend.id) : s.source ? Lt(s) : Q(s.id)) } }), S = r("span", { class: "org-record-copy" }, r("strong", { text: s.title }));
      if (t === "calendar") {
        o.has(s.id) && (w.dataset.overlap = "true", S.append(r("span", { class: "org-overlap", text: "Overlaps another event" })));
        const T = s.ride ? "To plan" : s.allDay ? s.source ? "Date only" : "All day" : A(s.start) < h ? "Ongoing" : ce(s.start);
        w.append(r("span", { class: "org-event-time" }, r("strong", { text: T }), !s.allDay && s.end - s.start > 6e4 ? r("small", { text: (A(s.end) > p ? Y(A(s.end), { day: "numeric", month: "short" }) + " " : "") + ce(s.end) }) : null));
        const x = s.source ? s.ride ? "Fitness \xB7 choose a time" : s.label : s.links?.length ? s.links.length + " linked " + (s.links.length === 1 ? "item" : "items") : "";
        x && S.append(r("span", { class: "org-muted", text: x })), w.dataset.source = s.source?.app || "calendar";
      } else if (t === "notes") {
        const { total: T, done: x } = je(s);
        w.append(r("span", { class: "org-note-symbol" }, v.icon(T ? "check" : "file")));
        const It = (s.matchPreview ?? s.preview ?? s.text ?? "").trim();
        S.append(r("span", { class: "org-note-preview org-muted", text: It || "No additional text" })), T && (w.dataset.complete = String(x === T), S.append(r("progress", { class: "org-note-progress", max: T, value: x, "aria-label": "Checklist progress" }))), S.append(r("span", { class: "org-note-meta" }, r("span", { text: s.updatedAt ? new Date(s.updatedAt).toLocaleDateString([], { month: "short", day: "numeric" }) : "Just now" }), T ? r("span", { text: x + " / " + T + " checked" }) : null));
      } else {
        w.append(r("span", { class: "org-record-avatar" }, v.avatar(s.title)));
        const T = s.sharedDetails || s.organisation || s.email || s.phone || (s.chatFriend?.handle && s.title !== "@" + s.chatFriend.handle ? "@" + s.chatFriend.handle : "");
        S.append(r("span", { class: "org-muted", text: s.chatFriend ? [T, "Chat friend"].filter(Boolean).join(" \xB7 ") : T || "Contact" }));
      }
      w.append(S), t !== "notes" && w.append(v.icon("chev")), s.formDraft && w.append(r("span", { class: "org-pending", text: "Draft" })), s.pending && w.append(r("span", { class: "org-pending", text: s.state === "conflict" ? "Review" : s.state === "failed" ? "Retry" : "Saving" })), g.append(w);
    }
    (t === "calendar" || !H.isEqualNode(u)) && H.replaceChildren(...u.childNodes), e && document.activeElement?.dataset.record !== e && H.querySelector('[data-record="' + CSS.escape(e) + '"]')?.focus({ preventScroll: !0 }), m?.status();
  }
  function St(e, a, o) {
    if (!(!b() || !C)) {
      Pe = a, Oe = !!o, R.clear();
      for (const n of e) R.set(n.id, n);
      ae.hidden = !["locked", "signin", "key", "unavailable"].includes(a), ae.replaceChildren(r("a", { href: "/chats/#friends", text: a === "locked" ? "Unlock Chats to see friends" : "Open Chats to see friends" })), E(), ut(), m?.refreshFriend();
    }
  }
  function Ye() {
    fe?.(), fe = null, R.clear(), Pe = "", Oe = !1, ae && (ae.hidden = !0), m?.refreshFriend(), j && (j = null, I.replaceChildren());
  }
  function Tt(e) {
    !R.has(e) || !C || (ge(), c.nav.go(c.nav.href("friend", e)));
  }
  const $e = () => Promise.all([import("./editor.js"), import("/roof/modules.js").then((e) => e.loadStyles(new URL("./editor.css", import.meta.url).pathname))]).then(([e]) => e);
  async function dt(e) {
    const a = ++te;
    try {
      await m?.flush();
    } catch (i) {
      we(e, a, i);
      return;
    }
    if (!G(e, a)) return;
    m?.destroy(), m = null, M = "chat:" + e.arg, I.hidden = !1, N.dataset.detail = "true", I.replaceChildren(r("p", { role: "status", text: "Opening contact\u2026" }));
    const o = j = { route: e, update: null }, n = () => b() && C && U === e && j === o;
    E();
    try {
      const { openFriendProfile: i } = await $e();
      if (!n()) return;
      o.update = i(c, { detail: I, id: e.arg, current: n, store: f, go: Q, findContact: () => it().get(e.arg)?.id }), ut();
    } catch (i) {
      j === o && U === e && C && b() && I.replaceChildren(v.error({ title: "This contact couldn\u2019t open", body: i.message, acts: [{ label: "Try again", run: me(() => dt(e)) }] }));
    }
  }
  function ut() {
    const e = j;
    e?.update?.(R.get(e.route.arg), Pe, Oe);
  }
  async function pt() {
    const [e] = await Promise.all([import("./import.js"), import("/roof/modules.js").then((a) => a.loadStyles(new URL("./editor.css", import.meta.url).pathname))]);
    b() && C && e.openImport({ F: c, store: f, onImported: () => z() });
  }
  async function z(e = !1) {
    if (!b()) return;
    const a = ++Qe, o = t === "calendar" ? se() : null, n = o && JSON.stringify([D, o]);
    pe?.abort();
    const i = pe = new AbortController(), l = () => b() && !i.signal.aborted && a === Qe, u = !e && J.get(n);
    u && Date.now() - u.at < 6e4 && (O = new Set(u.ids), k = u.cursor, le = u.external, P = !0), o && (ue = !0, Ae = !1), L = !0, B = "", E();
    const p = o ? import("./connected.js").then(({ calendarSources: g }) => {
      if (!l() || !C) return null;
      const s = Date.now() - Xe > 15 * 6e4;
      return s && (Xe = Date.now()), g(c, o, { current: () => C && l(), refresh: s, onPartial: () => {
        l() && (Ae = !0);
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
  async function ft(e, { initial: a, chat: o } = {}) {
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
          const [l, u] = await Promise.all([$e(), a ? Promise.resolve(a) : f.get(e)]);
          if (!G(n, i)) return;
          if (o && !R.has(o.id)) {
            Re();
            return;
          }
          m = l.createEditor({ F: c, kind: t, id: e, value: u, store: f, detail: I, go: Q, home: Re, date: h, chat: o, friendFor: (p) => R.get(p), onSaved: () => {
            const p = f.view(e);
            !D || p && Je(p, !1) ? O.add(e) : O.delete(e), E();
          }, exportValue: Nt, linkPicker: () => import("./links.js").then((p) => p.chooseLink(c, t)), prepareInvitation: Et }), E();
        } catch (l) {
          G(n, i) && I.replaceChildren(v.error({ title: "This item could not open", body: l.message, acts: [{ label: "Try again", run: () => {
            M = null, ft(e, { initial: a, chat: o });
          } }] }));
        }
      }
    }
  }
  async function F(e, { persist: a = t === "notes", current: o = () => b() && C } = {}) {
    if (!o()) return !1;
    if (!f.ready()) throw Error("Enable private device storage before creating an item.");
    const n = Ze(), i = e || { title: t === "notes" ? "Untitled note" : "", links: [], ...t === "notes" ? { text: "", checklist: [] } : t === "people" ? { email: "", phone: "", organisation: "", details: "" } : { description: "", allDay: !1, start: (/* @__PURE__ */ new Date(h + "T09:00:00")).getTime(), end: (/* @__PURE__ */ new Date(h + "T10:00:00")).getTime(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } }, l = a ? await f.save(n, i, { version: 0 }) : { id: n, kind: t, ...i, version: 0 };
    return o() && Q(n, { initial: l }, !0), !0;
  }
  async function Lt(e) {
    const { openCalendarSource: a } = await import("./connected.js");
    b() && C && a(c, e, { create: F });
  }
  async function Nt(e) {
    const a = await import("./actions.js");
    if (b() && C) return a.exportValue(c, t, e);
  }
  async function Et(e) {
    const a = await import("./actions.js");
    if (b() && C) return a.prepareInvitation(c, e);
  }
  const kt = () => {
    if (c.workspace?.changed(), !D) for (const e of f.snapshot()) !O.has(e.id) && e.updatedAt > Date.now() - 3e3 && O.add(e.id);
    E();
  }, At = f.subscribe(kt);
  let Ke = !1;
  function ht(e) {
    clearTimeout(oe), !(Ke || e.isComposing) && (oe = setTimeout(() => {
      const a = X.value.trim();
      a !== D && (D = a, O.clear(), de.clear(), k = null, P = !1, z());
    }, 240));
  }
  X.addEventListener("compositionstart", () => {
    Ke = !0, clearTimeout(oe);
  }), X.addEventListener("compositionend", (e) => {
    Ke = !1, ht(e);
  }), X.addEventListener("input", ht);
  const mt = (e) => ({ id: t + ":" + e.id, app: t, name: e.title + (t === "calendar" ? ".ics" : ".txt"), mime: t === "calendar" ? "text/calendar" : "text/plain", category: "document", objectId: e.id, intent: "open", downloadIntent: "download", modifiedAt: e.updatedAt }), Pt = c.workspace?.provide({
    snapshot: () => ({ status: B ? "error" : "ready", availability: { local: f.ready(), pending: f.pending().length, saving: f.pending().some((e) => e.state === "saving"), draft: !!m?.dirty() || f.localForms().length > 0, error: f.pending().some((e) => ["failed", "conflict"].includes(e.state)) }, actions: [{ id: "new", label: t === "calendar" ? "New event" : t === "notes" ? "New note" : "Add person", enabled: f.ready() }], files: f.snapshot().filter((e) => !e.deleted).map(mt) }),
    async run(e, a, o = {}) {
      const n = () => b() && C && c.workspace.active() && !o.signal?.aborted && o.current?.() !== !1;
      if (!n()) return { ok: !1 };
      if (e === "handoff") {
        const i = c.workspace.handoffs?.take(a);
        if (!i || !["notes", "calendar"].includes(t) || i.kind !== (t === "notes" ? "note-draft" : "event-draft")) return { ok: !1 };
        const { openHiveDraft: l } = await $e();
        if (!n()) return { ok: !1, cancelled: !0 };
        const u = U, g = l(c, t, i, { current: () => b() && C && U === u && c.workspace.active(), create: async (s, d) => (await m?.flush(), d() ? F(s, { persist: !0, current: d }) : !1) });
        return { ok: !!g, pending: !!g };
      }
      if (e === "new")
        return Ie(), { ok: !0 };
      if (!/^[a-f0-9]{32}$/.test(a || "")) return { ok: !1 };
      if (e === "open")
        return Q(a), { ok: !0 };
      if (e === "download") {
        const [{ downloadValue: i }, l] = await Promise.all([import("./actions.js"), f.get(a)]);
        if (n()) return i(c, N, t, l);
      }
      return { ok: !1 };
    },
    async search(e, a = {}) {
      const o = await f.list({ q: e, signal: a.signal });
      return o && b() && !a.signal?.aborted && (!a.current || a.current()) ? { status: "ready", entries: o.records.slice(0, 8).map((n) => ({ title: n.title, sub: n.matchPreview || n.preview || ee[t], path: "/" + t + "/#item=" + n.id })) } : { status: "error", entries: [] };
    },
    async files({ query: e = "", current: a = () => !0, signal: o } = {}) {
      const n = await f.list({ q: e, signal: o });
      return n && b() && a() ? { status: "ready", more: !!n.cursor, files: n.records.map(mt) } : { status: "error", files: [] };
    }
  }), Ot = (e) => {
    b() && e.detail?.owner === (c.session.view?.user?.id || c.session.user?.id) && e.detail?.kind === t && (J.clear(), C ? z() : P = !1);
  };
  window.addEventListener("inflite:organise-change", Ot, { signal: re });
  const Rt = () => {
    C && document.visibilityState === "visible" && z();
  };
  document.addEventListener("visibilitychange", Rt, { signal: re });
  const gt = () => {
    At(), pe?.abort(), J.clear(), clearTimeout(oe), Ye(), m?.destroy(), Pt?.(), N.replaceChildren();
  };
  return re.addEventListener("abort", gt, { once: !0 }), {
    show(e) {
      const a = !!N.dataset.detail;
      C = !0, U = e, j = null;
      const o = he?.id === e.arg ? he : void 0;
      if (he = null, t === "people" && (c.preference?.("friends") === !1 ? Ye() : fe || (fe = c.watchChatFriends?.(St))), t === "notes") {
        const l = c.preference?.("layout") === "grid" ? "grid" : "list";
        l !== _e && (Z = _e = l, N.dataset.notesView = l);
      }
      if (t === "calendar") {
        ie = c.preference?.("week") === "sun";
        const l = c.preference?.("time");
        ke = ["h12", "h24"].includes(l) ? l : "auto";
      }
      if (t === "calendar" && e.key === "date" && (h = Ge(e.arg) ? e.arg : A(), W.value = h, y = "week"), ["item", "new"].includes(e.key) || (y = e.section || y), t === "calendar" && e.key === "week" && !location.hash && c.preference?.("view") === "agenda" && (y = "agenda"), ot?.set(y), Ct(), (!P && !L || t === "calendar") && z(), e.key === "new") {
        const l = ++te, u = () => G(e, l);
        Promise.resolve(m?.flush()).then(() => F(void 0, { current: u })).catch((p) => we(e, l, p));
        return;
      }
      if (e.key === "item" && /^[a-f0-9]{32}$/.test(e.arg || "")) {
        ft(e.arg, o);
        return;
      }
      if (t === "people" && e.key === "friend" && /^[\w-]{1,40}$/.test(e.arg || "")) {
        me(() => dt(e))();
        return;
      }
      const n = ++te, i = m;
      Promise.resolve(i?.flush()).then(() => {
        G(e, n) && (i?.destroy(), m = null, M = null, I.hidden = !0, delete N.dataset.detail, E(), a && Ne !== null && (scrollTo(0, Ne), Ee && H.querySelector('[data-record="' + CSS.escape(Ee) + '"]')?.focus({ preventScroll: !0 })));
      }).catch((l) => we(e, n, l));
    },
    hide() {
      C = !1, pe?.abort(), L = !1, Ye(), t === "people" && E(), m?.flush().catch((e) => {
        b() && c.toast(e.message);
      });
    },
    back() {
      return m ? (m.close(), !0) : U?.key === "friend" ? (Re(), !0) : !1;
    },
    busy: () => !!m?.dirty() || f.busy(),
    flush: async () => (await m?.flush(), f.flush()),
    sendable: () => null,
    workspace: () => null,
    unmount: gt
  };
}
export {
  Yt as mountApp
};
