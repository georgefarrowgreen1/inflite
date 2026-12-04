import { createStore as Dt } from "./store.js";
import { operationId as Be } from "/roof/system-client.js";
import { localDay as N, addDays as K, eventDay as me, overlaps as qe, firstCalendarDay as we, lastCalendarDay as ye, validCalendarDay as Ue } from "./model.js";
const ae = { calendar: "Calendar", notes: "Notes", people: "People" }, St = { calendar: [["week", "Week"], ["agenda", "Month"]], notes: [["all", "All notes"]], people: [["contacts", "Contacts"]] };
async function Et(C, d, a) {
  const y = d.ui, o = y.el, p = await (d.workspace?.organiseStore?.(a) || Dt(d, a)), ne = d.signal, st = d.session.view?.user?.id || d.session.user?.id, w = () => !ne.aborted && (d.session.view?.user?.id || d.session.user?.id) === st;
  let ve = null, be = null, Ve = "", A = null, v = !1, E = !1, ze = 0, b = "", V = null, T = /* @__PURE__ */ new Set(), g = null, I = null, j = 0, D = !1, P = "", h = N(), m = St[a][0][0], re = 0, se = [], Q = "all", G = "list", Je = 0;
  const L = /* @__PURE__ */ new Map(), oe = /* @__PURE__ */ new Map(), R = /* @__PURE__ */ new Map();
  let ie = null, We = "", le = null, xe = "", Ce = !1, z = null, ce = null;
  C.classList.add("org"), C.dataset.organise = a, C.dataset.notesView = G;
  const de = (e) => () => {
    try {
      Promise.resolve(e()).catch((t) => {
        w() && d.toast(t.message);
      });
    } catch (t) {
      w() && d.toast(t.message);
    }
  }, B = (e, t, r = !1) => y.btn(e, { primary: r, run: de(t) }), De = () => {
    C.dataset.detail || (ve = scrollY, be = document.activeElement?.closest("[data-record]")?.dataset.record || null);
  }, H = (e, t, r = !1) => {
    De(), ce = t ? { id: e, ...t } : null, d.nav.go("/" + a + "/#item=" + e, { replace: r });
  }, Se = () => d.nav.go("/" + a + "/#" + m, { replace: !0, kind: "pop" }), Te = () => {
    De(), d.nav.go("/" + a + "/#new");
  }, J = (e, t) => w() && v && A === e && t === j;
  function ue(e, t, r) {
    J(e, t) && (d.toast(r.message), g && H(I, null, !0));
  }
  const Ye = a === "calendar" ? "New event" : a === "notes" ? "New note" : "Add person", X = o("input", { type: "search", class: "org-search", maxlength: 160, placeholder: a === "people" ? "Search contacts" : a === "notes" ? "Search notes" : "Search events", "aria-label": "Search " + ae[a] }), Le = o("p", { class: "org-status", role: "status" }), W = o("div", { class: "org-list" }), k = o("section", { class: "org-detail", hidden: !0, "aria-label": ae[a] + " editor" }), ke = B("Show more", () => M(!0)), pe = B("Try again", () => M()), $e = o("span", { class: "org-library-count" }), ot = y.btn(Ye, { icon: "plus", primary: !0, run: Te }), Ke = o("div", { class: "org-library-caption" }, a === "calendar" ? o("h2", { text: "Schedule" }) : null, $e), Ee = o("div", { class: "org-library-head" }, Ke, ot), fe = o("label", { class: "org-search-box" }, y.icon("search"), X), he = a === "notes" ? o("div", { class: "org-library-options" }, y.seg([["all", "All notes"], ["lists", "Checklists"]], Q, (e) => {
    Q = e, S();
  }, { label: "Notes collection" }), y.iconBtn("grid", { label: "Switch notes layout", run: () => {
    G = G === "list" ? "grid" : "list", C.dataset.notesView = G, S();
  } })) : null, _ = a === "people" ? o("p", { class: "org-muted", hidden: !0 }) : null, Ne = o("section", { class: "org-browser" }, Ee, fe, Le, pe, _, W, ke);
  pe.hidden = !0, Ee.hidden = fe.hidden = a !== "calendar", he && Ne.insertBefore(he, fe);
  const Ae = o("nav", { class: "org-week-strip", "aria-label": "Choose a date" }), Ge = o("h2"), Pe = o("div", { class: "org-month-grid" }), q = o("input", { type: "date", min: we, max: ye, value: h, "aria-label": "Calendar date" }), it = o("label", { class: "org-date-picker" }, Ge, q);
  function F(e) {
    if (!Ue(e) || e === h) return;
    const t = ee()[0];
    h = e, q.value = h, (E || D) && !P && ee()[0] === t ? S() : M();
  }
  function ge(e) {
    const t = /* @__PURE__ */ new Date(h + "T12:00:00");
    m === "week" ? t.setDate(t.getDate() + e * 7) : (t.setDate(1), t.setMonth(t.getMonth() + e));
    const r = N(t);
    return r < we ? we : r > ye ? ye : r;
  }
  const He = a === "calendar" && y.iconBtn("back", { label: "Previous", run: () => F(ge(-1)) }), Ze = a === "calendar" && y.iconBtn("chev", { label: "Next", run: () => F(ge(1)) }), je = a === "calendar" ? y.seg([["agenda", "Month"], ["week", "Week"]], m, (e) => {
    m = e, d.nav.go("/calendar/#" + e);
  }, { label: "Calendar view" }) : null;
  if (a === "calendar") {
    const e = o("div", { class: "org-month-nav" }, He, Ze), t = o("section", { class: "org-calendar-panel", "aria-label": "Calendar dates" }, o("div", { class: "org-month-head" }, it, e), o("div", { class: "org-calendar-controls" }, je, B("Today", () => F(N()))), Ae, Pe);
    Ne.prepend(t), q.addEventListener("change", () => {
      q.validity.valid && Ue(q.value) ? F(q.value) : q.value = h;
    });
  }
  const lt = o("div", { class: "org-layout" }, Ne, k);
  C.replaceChildren(lt);
  function ee() {
    const e = m === "week" ? h : h.slice(0, 8) + "01", t = K(e, -(((/* @__PURE__ */ new Date(e + "T12:00:00")).getDay() + 6) % 7));
    return [t, K(t, m === "week" ? 7 : 42)];
  }
  const Me = (e) => !b || [e.name, e.handle, "@" + e.handle].some((t) => t.toLocaleLowerCase().includes(b.toLocaleLowerCase())), Oe = (e, t = !0) => !b || t && T.has(e.id) || e.chatFriend && Me(e.chatFriend) || [e.title, e.preview, e.text, e.description, e.details, e.email, e.phone, e.organisation, ...(e.checklist || []).map((r) => r.text)].some((r) => r?.toLocaleLowerCase().includes(b.toLocaleLowerCase()));
  function Qe() {
    const e = /* @__PURE__ */ new Map(), t = new Map(p.snapshot().map((r) => [r.id, r]));
    for (const r of p.localForms()) t.set(r.id, r);
    for (const r of t.values()) for (const s of r.links || [])
      s.app === "chats" && L.has(s.id) && !e.has(s.id) && e.set(s.id, r);
    return e;
  }
  const ct = () => {
    const e = [...p.localForms(), ...p.pending()], t = new Map([...T].map((s) => {
      const i = p.view(s), l = oe.get(s);
      return [s, i && !i.pending && l?.version === i.version ? { ...i, matchPreview: l.text } : i];
    }));
    for (const s of e) t.set(s.id, s);
    if (a === "people" && L.size) {
      const s = Qe();
      for (const i of L.values()) {
        const l = s.get(i.id);
        l ? (t.has(l.id) || Me(i)) && t.set(l.id, { ...l, ...t.get(l.id), chatFriend: i }) : Me(i) && t.set("chat:" + i.id, { id: "chat:" + i.id, title: i.name, chatFriend: i, chatOnly: !0 });
      }
    }
    let r = [...t.values()].filter((s) => s && !s.deleted && Oe(s));
    if (a === "calendar") {
      const [s, i] = ee();
      r = r.filter((l) => qe(l, s, i)).concat(se.filter((l) => qe(l, s, i) && Oe(l))), r.sort((l, u) => me(l).localeCompare(me(u)) || (l.start || 0) - (u.start || 0));
    } else a === "people" ? r.sort((s, i) => s.title.localeCompare(i.title)) : r.sort((s, i) => i.updatedAt - s.updatedAt);
    return a === "notes" && Q === "lists" ? r.filter((s) => (s.checkCount ?? s.checklist?.length ?? 0) > 0) : r;
  };
  function dt() {
    d.header.set({ title: ae[a], back: { label: ["item", "new", "friend"].includes(A?.key) ? "Back to " + (a === "people" ? "Contacts" : ae[a]) : "Back" }, line: "", crumb: { text: "InFlite", app: a }, sections: null, section: m, acts: a === "calendar" ? [{ icon: "settings", label: "Connected calendars", run: () => d.workspace?.life?.calendars() }] : a === "people" ? [{ icon: "more", label: "Contacts actions", run: () => {
      const e = o("div", { class: "org" }, B("Import contacts", () => (t.now(), et()))), t = d.sheet.open({ sheet: "contacts-actions", title: "Contacts", body: e });
    } }] : [] });
  }
  function Z(e, t) {
    return (/* @__PURE__ */ new Date(e + "T12:00:00")).toLocaleDateString([], t);
  }
  function ut(e) {
    const t = N(), r = JSON.stringify([t, h, m, e.map((u) => [u.id, u.start, u.end, u.startDate, u.endDate])]);
    if (Ve === r) return;
    Ve = r, He.disabled = ge(-1) === h, Ze.disabled = ge(1) === h, Ge.textContent = Z(h, { month: "long", year: "numeric" }), Ae.hidden = m !== "week", Pe.hidden = m === "week";
    const s = C.contains(document.activeElement) ? document.activeElement?.dataset.date : null, [i] = ee(), l = m === "week" ? Ae : Pe;
    if (l.replaceChildren(), m !== "week") for (let u = 0; u < 7; u++) l.append(o("span", { class: "org-weekday", text: Z(K("2026-11-16", u), { weekday: "short" }) }));
    for (let u = 0; u < (m === "week" ? 7 : 42); u++) {
      const f = K(i, u), n = K(f, 1), c = (/* @__PURE__ */ new Date(f + "T00:00:00")).getTime(), x = (/* @__PURE__ */ new Date(n + "T00:00:00")).getTime(), O = e.reduce((Y, $) => Y + +($.allDay ? $.startDate < n && $.endDate > f : $.start < x && $.end > c), 0), U = o("button", { type: "button", class: "org-date", data: { date: f, outside: f.slice(0, 7) !== h.slice(0, 7), today: f === t }, disabled: f < we || f > ye, "aria-current": f === t ? "date" : null, "aria-label": Z(f, { weekday: "long", day: "numeric", month: "long" }) + " \xB7 " + O + (O === 1 ? " item" : " items"), "aria-pressed": String(h === f), on: { click: () => F(f) } }, m === "week" ? o("span", { text: Z(f, { weekday: "short" }) }) : null, o("strong", { text: (/* @__PURE__ */ new Date(f + "T12:00:00")).getDate() }), o("small", { class: O ? "org-date-dot" : "", "aria-hidden": !0 }));
      l.append(U);
    }
    s && l.querySelector('[data-date="' + CSS.escape(s) + '"]')?.focus({ preventScroll: !0 });
  }
  function S() {
    if (!w()) return;
    const e = W.contains(document.activeElement) ? document.activeElement?.closest("[data-record]")?.dataset.record : null;
    Le.textContent = P || (D && !E ? "Opening\u2026" : p.pending().some((n) => n.state === "conflict") ? "A change needs review. Open the marked item." : p.ready() ? "" : "Private device storage is unavailable. Editing is paused."), Le.dataset.tone = P ? "error" : "", ke.hidden = !V, ke.disabled = D, pe.hidden = !P, pe.disabled = D;
    const t = ct();
    let r = t;
    if (a === "calendar") {
      ut(t);
      const n = N(new Date(Number(h.slice(0, 4)), Number(h.slice(5, 7)), 1));
      r = t.filter((c) => qe(c, h, m === "week" ? K(h, 1) : n)), Ke.firstChild.textContent = m === "week" ? Z(h, { weekday: "long", day: "numeric", month: "short" }) : "Upcoming";
    }
    $e.textContent = r.length ? r.length + (V ? "+" : "") + " " + (a === "notes" ? r.length === 1 ? "note" : "notes" : a === "people" ? r.length === 1 ? "person" : "people" : r.length === 1 ? "item" : "items") : "";
    const s = E && !D && !b && !L.size && !p.snapshot().some((n) => !n.deleted) && !p.localForms().length, i = a !== "calendar" && !r.length && !b && (s || !E && D);
    if (Ee.hidden = i, fe.hidden = i, he && (he.hidden = i), a !== "calendar") {
      const n = JSON.stringify([b, I, G, Q, D, E, P, r.map((c) => [c.id, c.version, c.title, c.updatedAt, c.pending, c.state, c.formDraft, c.matchPreview, c.preview, c.checkCount, c.doneCount, c.organisation, c.email, c.phone, c.chatFriend, c.chatOnly])]);
      if (n === We) {
        g?.status();
        return;
      }
      We = n;
    }
    const l = W.cloneNode(!1);
    let u = "", f = l;
    if (!r.length && !D && !P) {
      const n = !b && a !== "calendar" && (a !== "notes" || Q === "all"), c = o("section", { class: n ? "org-welcome" : "org-empty" });
      if (n) {
        const x = o("div", { class: "org-welcome-art", "aria-hidden": !0 }, a === "notes" ? o("div", { class: "org-paper org-paper-back" }) : o("div", { class: "org-portrait org-portrait-back" }, y.avatar("M")), a === "notes" ? o("div", { class: "org-paper" }, o("span", { class: "org-paper-mark" }, y.icon("file")), o("i"), o("i"), o("i")) : o("div", { class: "org-portrait" }, y.avatar("R")), o("span", { class: "org-art-badge" }, y.icon(a === "notes" ? "plus" : "person")));
        c.append(x, o("h2", { text: a === "notes" ? "No notes yet" : "No contacts yet" }), o("p", { text: a === "notes" ? "Start writing or make a checklist." : "Add someone, or bring your contacts with you." }), B(Ye, Te, !0)), a === "notes" ? c.append(B("Start a checklist", () => te({ title: "Untitled checklist", text: "", checklist: [{ id: Be(), text: "", done: !1 }], links: [] }))) : c.append(B("Import contacts", () => et()));
      } else c.append(...[o("span", { class: "org-empty-icon" }, y.icon(a === "notes" ? "file" : a === "people" ? "person" : "calendar")), o("h3", { text: b ? "No results" : a === "notes" ? "No checklists yet" : "Nothing scheduled" }), o("p", { text: b ? "Try another name or title." : a === "notes" ? "Turn your next note into a list." : m === "week" ? "Nothing scheduled for this day." : "Nothing else scheduled this month." }), a === "notes" ? B("Start a checklist", () => te({ title: "Untitled checklist", text: "", checklist: [{ id: Be(), text: "", done: !1 }], links: [] })) : null].filter(Boolean));
      l.append(c);
    }
    for (const n of r) {
      const c = a === "calendar" ? me(n) < h ? h : me(n) : a === "people" ? (n.title.trim()[0] || "#").toLocaleUpperCase() : G === "list" ? N(n.updatedAt || Date.now()) === N() ? "Today" : N(n.updatedAt || Date.now()) === K(N(), -1) ? "Yesterday" : "Earlier" : "";
      c && c !== u && (u = c, l.append(o("h3", { class: "org-day-label", text: a === "calendar" ? Z(u, { weekday: "long", day: "numeric", month: "long" }) : u })), f = o("div", { class: "org-record-group" }), l.append(f));
      const x = o("button", { type: "button", class: "org-record", data: { record: n.id }, "aria-current": I === n.id ? "true" : null, on: { click: de(() => n.chatOnly ? ft(n.chatFriend.id) : n.source ? ht(n) : H(n.id)) } }), O = o("span", { class: "org-record-copy" }, o("strong", { text: n.title }));
      if (a === "calendar") {
        const U = n.ride ? "To plan" : n.allDay ? n.source ? "Date only" : "All day" : new Date(n.start).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        x.append(o("span", { class: "org-event-time" }, o("strong", { text: U }), !n.allDay && n.end - n.start > 6e4 ? o("small", { text: new Date(n.end).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) }) : null));
        const Y = n.source ? n.ride ? "Fitness \xB7 choose a time" : n.label : n.links?.length ? n.links.length + " linked " + (n.links.length === 1 ? "item" : "items") : "";
        Y && O.append(o("span", { class: "org-muted", text: Y })), x.dataset.source = n.source?.app || "calendar";
      } else if (a === "notes") {
        x.append(o("span", { class: "org-note-symbol" }, y.icon(n.checkCount ?? n.checklist?.length ?? 0 ? "check" : "file")));
        const U = (n.matchPreview ?? n.preview ?? n.text ?? "").trim();
        O.append(o("span", { class: "org-note-preview org-muted", text: U || "No additional text" }));
        const Y = n.checkCount ?? n.checklist?.length ?? 0, $ = n.doneCount ?? n.checklist?.filter((Ct) => Ct.done).length ?? 0;
        O.append(o("span", { class: "org-note-meta" }, o("span", { text: n.updatedAt ? new Date(n.updatedAt).toLocaleDateString([], { month: "short", day: "numeric" }) : "Just now" }), Y ? o("span", { text: $ + " / " + Y + " checked" }) : null));
      } else {
        x.append(o("span", { class: "org-record-avatar" }, y.avatar(n.title)));
        const U = n.organisation || n.email || n.phone || (n.chatFriend?.handle && n.title !== "@" + n.chatFriend.handle ? "@" + n.chatFriend.handle : "");
        O.append(o("span", { class: "org-muted", text: n.chatFriend ? [U, "Chat friend"].filter(Boolean).join(" \xB7 ") : U || "Contact" }));
      }
      x.append(O), a !== "notes" && x.append(y.icon("chev")), n.formDraft && x.append(o("span", { class: "org-pending", text: "Draft" })), n.pending && x.append(o("span", { class: "org-pending", text: n.state === "conflict" ? "Review" : n.state === "failed" ? "Retry" : "Saving" })), f.append(x);
    }
    (a === "calendar" || !W.isEqualNode(l)) && W.replaceChildren(...l.childNodes), e && document.activeElement?.dataset.record !== e && W.querySelector('[data-record="' + CSS.escape(e) + '"]')?.focus({ preventScroll: !0 }), g?.status();
  }
  function pt(e, t, r) {
    if (!(!w() || !v)) {
      xe = t, Ce = !!r, L.clear();
      for (const s of e) L.set(s.id, s);
      _.hidden = !["locked", "signin", "key", "unavailable"].includes(t), _.replaceChildren(o("a", { href: "/chats/#friends", text: t === "locked" ? "Unlock Chats to see friends" : "Open Chats to see friends" })), S(), Fe(), g?.refreshFriend();
    }
  }
  function Xe() {
    le?.(), le = null, L.clear(), xe = "", Ce = !1, _ && (_.hidden = !0), g?.refreshFriend(), z && (z = null, k.replaceChildren());
  }
  function ft(e) {
    !L.has(e) || !v || (De(), d.nav.go(d.nav.href("friend", e)));
  }
  const Ie = () => Promise.all([import("./editor.js"), import("/roof/modules.js").then((e) => e.loadStyles(new URL("./editor.css", import.meta.url).pathname))]).then(([e]) => e);
  async function _e(e) {
    const t = ++j;
    try {
      await g?.flush();
    } catch (i) {
      ue(e, t, i);
      return;
    }
    if (!J(e, t)) return;
    g?.destroy(), g = null, I = "chat:" + e.arg, k.hidden = !1, C.dataset.detail = "true", k.replaceChildren(o("p", { role: "status", text: "Opening contact\u2026" }));
    const r = z = { route: e, update: null }, s = () => w() && v && A === e && z === r;
    S();
    try {
      const { openFriendProfile: i } = await Ie();
      if (!s()) return;
      r.update = i(d, { detail: k, id: e.arg, current: s, store: p, go: H, findContact: () => Qe().get(e.arg)?.id }), Fe();
    } catch (i) {
      z === r && A === e && v && w() && k.replaceChildren(y.error({ title: "This contact couldn\u2019t open", body: i.message, acts: [{ label: "Try again", run: de(() => _e(e)) }] }));
    }
  }
  function Fe() {
    const e = z;
    e?.update?.(L.get(e.route.arg), xe, Ce);
  }
  async function et() {
    const [e] = await Promise.all([import("./import.js"), import("/roof/modules.js").then((t) => t.loadStyles(new URL("./editor.css", import.meta.url).pathname))]);
    w() && v && e.openImport({ F: d, store: p, onImported: () => M() });
  }
  async function M(e = !1) {
    if (!w()) return;
    const t = ++ze, r = a === "calendar" ? ee() : null, s = r && JSON.stringify([b, r]);
    ie?.abort();
    const i = ie = new AbortController(), l = () => w() && !i.signal.aborted && t === ze, u = !e && R.get(s);
    u && Date.now() - u.at < 6e4 && (T = new Set(u.ids), V = u.cursor, se = u.external, E = !0), D = !0, P = "", S();
    const f = r ? import("./connected.js").then(({ calendarSources: n }) => {
      if (!l() || !v) return null;
      const c = Date.now() - Je > 15 * 6e4;
      return c && (Je = Date.now()), n(d, r, { current: () => v && l(), refresh: c, onRefresh: () => {
        l() && M();
      } });
    }).then((n) => ({ rows: n }), (n) => ({ error: n })) : null;
    try {
      const n = await p.list({ q: b, cursor: e ? V : null, range: r, signal: i.signal });
      if (!l() || !n) return;
      e || (T = /* @__PURE__ */ new Set(), oe.clear());
      for (const c of n.records)
        T.add(c.id), c.matchPreview && oe.set(c.id, { version: c.version, text: c.matchPreview });
      if (V = n.cursor, E = !0, D = !1, S(), f) {
        const c = await f;
        if (!l()) return;
        if (c.error) throw c.error;
        c.rows && (se = c.rows), R.delete(s), R.set(s, { ids: [...T], cursor: V, external: se, at: Date.now() }), R.size > 4 && R.delete(R.keys().next().value);
      }
    } catch (n) {
      l() && (P = navigator.onLine === !1 ? "Offline \xB7 your pending changes are kept on this device." : n.message);
    } finally {
      l() && (D = !1, S());
    }
  }
  async function tt(e, { initial: t, chat: r } = {}) {
    const s = A, i = ++j;
    if (!(I === e && g && !r)) {
      try {
        await g?.flush();
      } catch (l) {
        ue(s, i, l);
        return;
      }
      if (J(s, i)) {
        g?.destroy(), g = null, I = e, k.hidden = !1, C.dataset.detail = "true", k.replaceChildren(o("p", { role: "status", text: "Opening\u2026" }));
        try {
          const [l, u] = await Promise.all([Ie(), t ? Promise.resolve(t) : p.get(e)]);
          if (!J(s, i)) return;
          if (r && !L.has(r.id)) {
            Se();
            return;
          }
          g = l.createEditor({ F: d, kind: a, id: e, value: u, store: p, detail: k, go: H, home: Se, date: h, chat: r, friendFor: (f) => L.get(f), onSaved: () => {
            const f = p.view(e);
            !b || f && Oe(f, !1) ? T.add(e) : T.delete(e), S();
          }, exportValue: gt, linkPicker: () => import("./links.js").then((f) => f.chooseLink(d, a)), prepareInvitation: mt }), S();
        } catch (l) {
          J(s, i) && k.replaceChildren(y.error({ title: "This item could not open", body: l.message, acts: [{ label: "Try again", run: () => {
            I = null, tt(e, { initial: t, chat: r });
          } }] }));
        }
      }
    }
  }
  async function te(e, { persist: t = a === "notes", current: r = () => w() && v } = {}) {
    if (!r()) return !1;
    if (!p.ready()) throw Error("Enable private device storage before creating an item.");
    const s = Be(), i = e || { title: a === "notes" ? "Untitled note" : "", links: [], ...a === "notes" ? { text: "", checklist: [] } : a === "people" ? { email: "", phone: "", organisation: "", details: "" } : { description: "", allDay: !1, start: (/* @__PURE__ */ new Date(h + "T09:00:00")).getTime(), end: (/* @__PURE__ */ new Date(h + "T10:00:00")).getTime(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } }, l = t ? await p.save(s, i, { version: 0 }) : { id: s, kind: a, ...i, version: 0 };
    return r() && H(s, { initial: l }, !0), !0;
  }
  async function ht(e) {
    const { openCalendarSource: t } = await import("./connected.js");
    w() && v && t(d, e, { create: te });
  }
  async function gt(e) {
    const t = await import("./actions.js");
    if (w() && v) return t.exportValue(d, a, e);
  }
  async function mt(e) {
    const t = await import("./actions.js");
    if (w() && v) return t.prepareInvitation(d, e);
  }
  const wt = () => {
    if (d.workspace?.changed(), !b) for (const e of p.snapshot()) !T.has(e.id) && e.updatedAt > Date.now() - 3e3 && T.add(e.id);
    S();
  }, yt = p.subscribe(wt);
  let Re = !1;
  function at(e) {
    clearTimeout(re), !(Re || e.isComposing) && (re = setTimeout(() => {
      const t = X.value.trim();
      t !== b && (b = t, T.clear(), oe.clear(), V = null, E = !1, M());
    }, 240));
  }
  X.addEventListener("compositionstart", () => {
    Re = !0, clearTimeout(re);
  }), X.addEventListener("compositionend", (e) => {
    Re = !1, at(e);
  }), X.addEventListener("input", at);
  const nt = (e) => ({ id: a + ":" + e.id, app: a, name: e.title + (a === "calendar" ? ".ics" : ".txt"), mime: a === "calendar" ? "text/calendar" : "text/plain", category: "document", objectId: e.id, intent: "open", downloadIntent: "download", modifiedAt: e.updatedAt }), vt = d.workspace?.provide({
    snapshot: () => ({ status: P ? "error" : "ready", availability: { local: p.ready(), pending: p.pending().length, saving: p.pending().some((e) => e.state === "saving"), draft: !!g?.dirty() || p.localForms().length > 0, error: p.pending().some((e) => ["failed", "conflict"].includes(e.state)) }, actions: [{ id: "new", label: a === "calendar" ? "New event" : a === "notes" ? "New note" : "Add person", enabled: p.ready() }], files: p.snapshot().filter((e) => !e.deleted).map(nt) }),
    async run(e, t, r = {}) {
      const s = () => w() && v && d.workspace.active() && !r.signal?.aborted && r.current?.() !== !1;
      if (!s()) return { ok: !1 };
      if (e === "handoff") {
        const i = d.workspace.handoffs?.take(t);
        if (!i || !["notes", "calendar"].includes(a) || i.kind !== (a === "notes" ? "note-draft" : "event-draft")) return { ok: !1 };
        const { openHiveDraft: l } = await Ie();
        if (!s()) return { ok: !1, cancelled: !0 };
        const u = A, n = l(d, a, i, { current: () => w() && v && A === u && d.workspace.active(), create: async (c, x) => (await g?.flush(), x() ? te(c, { persist: !0, current: x }) : !1) });
        return { ok: !!n, pending: !!n };
      }
      if (e === "new")
        return Te(), { ok: !0 };
      if (!/^[a-f0-9]{32}$/.test(t || "")) return { ok: !1 };
      if (e === "open")
        return H(t), { ok: !0 };
      if (e === "download") {
        const [{ downloadValue: i }, l] = await Promise.all([import("./actions.js"), p.get(t)]);
        if (s()) return i(d, C, a, l);
      }
      return { ok: !1 };
    },
    async search(e, t = {}) {
      const r = await p.list({ q: e, signal: t.signal });
      return r && w() && !t.signal?.aborted && (!t.current || t.current()) ? { status: "ready", entries: r.records.slice(0, 8).map((s) => ({ title: s.title, sub: s.matchPreview || s.preview || ae[a], path: "/" + a + "/#item=" + s.id })) } : { status: "error", entries: [] };
    },
    async files({ query: e = "", current: t = () => !0, signal: r } = {}) {
      const s = await p.list({ q: e, signal: r });
      return s && w() && t() ? { status: "ready", more: !!s.cursor, files: s.records.map(nt) } : { status: "error", files: [] };
    }
  }), bt = (e) => {
    w() && e.detail?.owner === (d.session.view?.user?.id || d.session.user?.id) && e.detail?.kind === a && (R.clear(), v ? M() : E = !1);
  };
  window.addEventListener("inflite:organise-change", bt, { signal: ne });
  const xt = () => {
    v && document.visibilityState === "visible" && M();
  };
  document.addEventListener("visibilitychange", xt, { signal: ne });
  const rt = () => {
    yt(), ie?.abort(), R.clear(), clearTimeout(re), Xe(), g?.destroy(), vt?.(), C.replaceChildren();
  };
  return ne.addEventListener("abort", rt, { once: !0 }), {
    show(e) {
      const t = !!C.dataset.detail;
      v = !0, A = e, z = null;
      const r = ce?.id === e.arg ? ce : void 0;
      if (ce = null, a === "people" && !le && (le = d.watchChatFriends?.(pt)), a === "calendar" && e.key === "date" && (h = Ue(e.arg) ? e.arg : N(), q.value = h, m = "week"), ["item", "new"].includes(e.key) || (m = e.section || m), je?.set(m), dt(), (!E && !D || a === "calendar") && M(), e.key === "new") {
        const l = ++j, u = () => J(e, l);
        Promise.resolve(g?.flush()).then(() => te(void 0, { current: u })).catch((f) => ue(e, l, f));
        return;
      }
      if (e.key === "item" && /^[a-f0-9]{32}$/.test(e.arg || "")) {
        tt(e.arg, r);
        return;
      }
      if (a === "people" && e.key === "friend" && /^[\w-]{1,40}$/.test(e.arg || "")) {
        de(() => _e(e))();
        return;
      }
      const s = ++j, i = g;
      Promise.resolve(i?.flush()).then(() => {
        J(e, s) && (i?.destroy(), g = null, I = null, k.hidden = !0, delete C.dataset.detail, S(), t && ve !== null && (scrollTo(0, ve), be && W.querySelector('[data-record="' + CSS.escape(be) + '"]')?.focus({ preventScroll: !0 })));
      }).catch((l) => ue(e, s, l));
    },
    hide() {
      v = !1, ie?.abort(), D = !1, Xe(), a === "people" && S(), g?.flush().catch((e) => {
        w() && d.toast(e.message);
      });
    },
    back() {
      return g ? (g.close(), !0) : A?.key === "friend" ? (Se(), !0) : !1;
    },
    busy: () => !!g?.dirty() || p.busy(),
    flush: async () => (await g?.flush(), p.flush()),
    sendable: () => null,
    workspace: () => null,
    unmount: rt
  };
}
export {
  Et as mountApp
};
