import { operationId as ze } from "/roof/system-client.js";
import { localDay as N, addDays as G, eventDay as we, overlaps as Je, firstCalendarDay as ye, lastCalendarDay as ve, validCalendarDay as We } from "./model.js";
const j = { calendar: "Calendar", notes: "Notes", people: "People" }, Et = { calendar: [["week", "Week"], ["agenda", "Month"]], notes: [["all", "All notes"]], people: [["contacts", "Contacts"]] };
async function Pt(C, c, a) {
  const y = c.ui, o = y.el, p = await (c.workspace?.organiseStore?.(a) || import("./store.js").then((e) => e.createStore(c, a))), ne = c.signal, dt = c.session.view?.user?.id || c.session.user?.id, w = () => !ne.aborted && (c.session.view?.user?.id || c.session.user?.id) === dt;
  let be = null, xe = null, Ye = "", A = null, v = !1, E = !1, $e = 0, b = "", V = null, T = /* @__PURE__ */ new Set(), g = null, I = null, Q = 0, D = !1, P = "", h = N(), m = Et[a][0][0], re = 0, se = [], X = "all", z = "list", Ke = 0, oe = !1, Ge = null, Ce = "auto";
  const He = (e) => new Date(e).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", ...Ce === "auto" ? {} : { hour12: Ce === "h12" } }), L = /* @__PURE__ */ new Map(), le = /* @__PURE__ */ new Map(), R = /* @__PURE__ */ new Map();
  let ie = null, Ze = "", ce = null, De = "", Se = !1, J = null, de = null;
  C.classList.add("org"), C.dataset.organise = a, C.dataset.notesView = z;
  const ue = (e) => () => {
    try {
      Promise.resolve(e()).catch((t) => {
        w() && c.toast(t.message);
      });
    } catch (t) {
      w() && c.toast(t.message);
    }
  }, B = (e, t, r = !1) => y.btn(e, { primary: r, run: ue(t) }), Te = () => {
    C.dataset.detail || (be = scrollY, xe = document.activeElement?.closest("[data-record]")?.dataset.record || null);
  }, H = (e, t, r = !1) => {
    Te(), de = t ? { id: e, ...t } : null, c.nav.go("/" + a + "/#item=" + e, { replace: r });
  }, Le = () => c.nav.go("/" + a + "/#" + m, { replace: !0, kind: "pop" }), ke = () => {
    Te(), c.nav.go("/" + a + "/#new");
  }, W = (e, t) => w() && v && A === e && t === Q;
  function pe(e, t, r) {
    W(e, t) && (c.toast(r.message), g && H(I, null, !0));
  }
  const je = a === "calendar" ? "New event" : a === "notes" ? "New note" : "Add person", _ = o("input", { type: "search", class: "org-search", maxlength: 160, placeholder: a === "people" ? "Search contacts" : a === "notes" ? "Search notes" : "Search events", "aria-label": "Search " + j[a] }), Ee = o("p", { class: "org-status", role: "status" }), Y = o("div", { class: "org-list" }), k = o("section", { class: "org-detail", hidden: !0, "aria-label": j[a] + " editor" }), Ne = B("Show more", () => M(!0)), fe = B("Try again", () => M()), Qe = o("span", { class: "org-library-count" }), ut = y.btn(je, { icon: "plus", primary: !0, run: ke }), Xe = o("div", { class: "org-library-caption" }, a === "calendar" ? o("h2", { text: "Schedule" }) : null, Qe), Ae = o("div", { class: "org-library-head" }, Xe, ut), he = o("label", { class: "org-search-box" }, y.icon("search"), _), ge = a === "notes" ? o("div", { class: "org-library-options" }, y.seg([["all", "All notes"], ["lists", "Checklists"]], X, (e) => {
    X = e, S();
  }, { label: "Notes collection" }), y.iconBtn("grid", { label: "Switch notes layout", run: () => {
    z = z === "list" ? "grid" : "list", C.dataset.notesView = z, S();
  } })) : null, F = a === "people" ? o("p", { class: "org-muted", hidden: !0 }) : null, Pe = o("section", { class: "org-browser" }, Ae, he, Ee, fe, F, Y, Ne);
  fe.hidden = !0, Ae.hidden = he.hidden = a !== "calendar", ge && Pe.insertBefore(ge, he);
  const Me = o("nav", { class: "org-week-strip", "aria-label": "Choose a date" }), _e = o("h2"), Oe = o("div", { class: "org-month-grid" }), q = o("input", { type: "date", min: ye, max: ve, value: h, "aria-label": "Calendar date" }), pt = o("label", { class: "org-date-picker" }, _e, q);
  function ee(e) {
    if (!We(e) || e === h) return;
    const t = te()[0];
    h = e, q.value = h, (E || D) && !P && te()[0] === t ? S() : M();
  }
  function me(e) {
    const t = /* @__PURE__ */ new Date(h + "T12:00:00");
    m === "week" ? t.setDate(t.getDate() + e * 7) : (t.setDate(1), t.setMonth(t.getMonth() + e));
    const r = N(t);
    return r < ye ? ye : r > ve ? ve : r;
  }
  const Fe = a === "calendar" && y.iconBtn("back", { label: "Previous", run: () => ee(me(-1)) }), et = a === "calendar" && y.iconBtn("chev", { label: "Next", run: () => ee(me(1)) }), tt = a === "calendar" ? y.seg([["agenda", "Month"], ["week", "Week"]], m, (e) => {
    m = e, c.nav.go("/calendar/#" + e);
  }, { label: "Calendar view" }) : null;
  if (a === "calendar") {
    const e = o("div", { class: "org-month-nav" }, Fe, et), t = o("section", { class: "org-calendar-panel", "aria-label": "Calendar dates" }, o("div", { class: "org-month-head" }, pt, e), o("div", { class: "org-calendar-controls" }, tt, B("Today", () => ee(N()))), Me, Oe);
    Pe.prepend(t), q.addEventListener("change", () => {
      q.validity.valid && We(q.value) ? ee(q.value) : q.value = h;
    });
  }
  const ft = o("div", { class: "org-layout" }, Pe, k);
  C.replaceChildren(ft);
  function te() {
    const e = m === "week" ? h : h.slice(0, 8) + "01", t = G(e, -(((/* @__PURE__ */ new Date(e + "T12:00:00")).getDay() + (oe ? 0 : 6)) % 7));
    return [t, G(t, m === "week" ? 7 : 42)];
  }
  const Ie = (e) => !b || [e.name, e.handle, "@" + e.handle].some((t) => t.toLocaleLowerCase().includes(b.toLocaleLowerCase())), Re = (e, t = !0) => !b || t && T.has(e.id) || e.chatFriend && Ie(e.chatFriend) || [e.title, e.preview, e.text, e.description, e.details, e.email, e.phone, e.organisation, ...(e.checklist || []).map((r) => r.text)].some((r) => r?.toLocaleLowerCase().includes(b.toLocaleLowerCase()));
  function at() {
    const e = /* @__PURE__ */ new Map(), t = new Map(p.snapshot().map((r) => [r.id, r]));
    for (const r of p.localForms()) t.set(r.id, r);
    for (const r of t.values()) for (const s of r.links || [])
      s.app === "chats" && L.has(s.id) && !e.has(s.id) && e.set(s.id, r);
    return e;
  }
  const ht = () => {
    const e = [...p.localForms(), ...p.pending()], t = new Map([...T].map((s) => {
      const i = p.view(s), l = le.get(s);
      return [s, i && !i.pending && l?.version === i.version ? { ...i, matchPreview: l.text } : i];
    }));
    for (const s of e) t.set(s.id, s);
    if (a === "people" && L.size) {
      const s = at();
      for (const i of L.values()) {
        const l = s.get(i.id);
        l ? (t.has(l.id) || Ie(i)) && t.set(l.id, { ...l, ...t.get(l.id), chatFriend: i }) : Ie(i) && t.set("chat:" + i.id, { id: "chat:" + i.id, title: i.name, chatFriend: i, chatOnly: !0 });
      }
    }
    let r = [...t.values()].filter((s) => s && !s.deleted && Re(s));
    if (a === "calendar") {
      const [s, i] = te();
      r = r.filter((l) => Je(l, s, i)).concat(se.filter((l) => Je(l, s, i) && Re(l))), r.sort((l, u) => we(l).localeCompare(we(u)) || (l.start || 0) - (u.start || 0));
    } else a === "people" ? r.sort((s, i) => s.title.localeCompare(i.title)) : r.sort((s, i) => i.updatedAt - s.updatedAt);
    return a === "notes" && X === "lists" ? r.filter((s) => (s.checkCount ?? s.checklist?.length ?? 0) > 0) : r;
  }, Be = () => c.settings ? [{ icon: "settings", label: j[a] + " settings", run: () => c.settings() }] : [];
  function gt() {
    c.header.set({ title: j[a], back: { label: ["item", "new", "friend"].includes(A?.key) ? "Back to " + (a === "people" ? "Contacts" : j[a]) : "Back" }, line: "", crumb: { text: "InFlite", app: a }, sections: null, section: m, acts: a === "calendar" ? [{ icon: "calendar", label: "Connected calendars", run: () => c.workspace?.life?.calendars() }, ...Be()] : a === "people" ? [{ icon: "more", label: "Contacts actions", run: () => {
      const e = o("div", { class: "org" }, B("Import contacts", () => (t.now(), st()))), t = c.sheet.open({ sheet: "contacts-actions", title: "Contacts", body: e });
    } }, ...Be()] : Be() });
  }
  function Z(e, t) {
    return (/* @__PURE__ */ new Date(e + "T12:00:00")).toLocaleDateString([], t);
  }
  function mt(e) {
    const t = N(), r = JSON.stringify([t, h, m, oe, e.map((u) => [u.id, u.start, u.end, u.startDate, u.endDate])]);
    if (Ye === r) return;
    Ye = r, Fe.disabled = me(-1) === h, et.disabled = me(1) === h, _e.textContent = Z(h, { month: "long", year: "numeric" }), Me.hidden = m !== "week", Oe.hidden = m === "week";
    const s = C.contains(document.activeElement) ? document.activeElement?.dataset.date : null, [i] = te(), l = m === "week" ? Me : Oe;
    if (l.replaceChildren(), m !== "week") for (let u = 0; u < 7; u++) l.append(o("span", { class: "org-weekday", text: Z(G(oe ? "2026-11-15" : "2026-11-16", u), { weekday: "short" }) }));
    for (let u = 0; u < (m === "week" ? 7 : 42); u++) {
      const f = G(i, u), n = G(f, 1), d = (/* @__PURE__ */ new Date(f + "T00:00:00")).getTime(), x = (/* @__PURE__ */ new Date(n + "T00:00:00")).getTime(), O = e.reduce(($, K) => $ + +(K.allDay ? K.startDate < n && K.endDate > f : K.start < x && K.end > d), 0), U = o("button", { type: "button", class: "org-date", data: { date: f, outside: f.slice(0, 7) !== h.slice(0, 7), today: f === t }, disabled: f < ye || f > ve, "aria-current": f === t ? "date" : null, "aria-label": Z(f, { weekday: "long", day: "numeric", month: "long" }) + " \xB7 " + O + (O === 1 ? " item" : " items"), "aria-pressed": String(h === f), on: { click: () => ee(f) } }, m === "week" ? o("span", { text: Z(f, { weekday: "short" }) }) : null, o("strong", { text: (/* @__PURE__ */ new Date(f + "T12:00:00")).getDate() }), o("small", { class: O ? "org-date-dot" : "", "aria-hidden": !0 }));
      l.append(U);
    }
    s && l.querySelector('[data-date="' + CSS.escape(s) + '"]')?.focus({ preventScroll: !0 });
  }
  function S() {
    if (!w()) return;
    const e = Y.contains(document.activeElement) ? document.activeElement?.closest("[data-record]")?.dataset.record : null;
    Ee.textContent = P || (D && !E ? "Opening\u2026" : p.pending().some((n) => n.state === "conflict") ? "A change needs review. Open the marked item." : p.ready() ? "" : "Private device storage is unavailable. Editing is paused."), Ee.dataset.tone = P ? "error" : "", Ne.hidden = !V, Ne.disabled = D, fe.hidden = !P, fe.disabled = D;
    const t = ht();
    let r = t;
    if (a === "calendar") {
      mt(t);
      const n = N(new Date(Number(h.slice(0, 4)), Number(h.slice(5, 7)), 1));
      r = t.filter((d) => Je(d, h, m === "week" ? G(h, 1) : n)), Xe.firstChild.textContent = m === "week" ? Z(h, { weekday: "long", day: "numeric", month: "short" }) : "Upcoming";
    }
    Qe.textContent = r.length ? r.length + (V ? "+" : "") + " " + (a === "notes" ? r.length === 1 ? "note" : "notes" : a === "people" ? r.length === 1 ? "person" : "people" : r.length === 1 ? "item" : "items") : "";
    const s = E && !D && !b && !L.size && !p.snapshot().some((n) => !n.deleted) && !p.localForms().length, i = a !== "calendar" && !r.length && !b && (s || !E && D);
    if (Ae.hidden = i, he.hidden = i, ge && (ge.hidden = i), a !== "calendar") {
      const n = JSON.stringify([b, I, z, X, D, E, P, r.map((d) => [d.id, d.version, d.title, d.updatedAt, d.pending, d.state, d.formDraft, d.matchPreview, d.preview, d.checkCount, d.doneCount, d.organisation, d.email, d.phone, d.chatFriend, d.chatOnly])]);
      if (n === Ze) {
        g?.status();
        return;
      }
      Ze = n;
    }
    const l = Y.cloneNode(!1);
    let u = "", f = l;
    if (!r.length && !D && !P) {
      const n = !b && a !== "calendar" && (a !== "notes" || X === "all"), d = o("section", { class: n ? "org-welcome" : "org-empty" });
      if (n) {
        const x = o("div", { class: "org-welcome-art", "aria-hidden": !0 }, a === "notes" ? o("div", { class: "org-paper org-paper-back" }) : o("div", { class: "org-portrait org-portrait-back" }, y.avatar("M")), a === "notes" ? o("div", { class: "org-paper" }, o("span", { class: "org-paper-mark" }, y.icon("file")), o("i"), o("i"), o("i")) : o("div", { class: "org-portrait" }, y.avatar("R")), o("span", { class: "org-art-badge" }, y.icon(a === "notes" ? "plus" : "person")));
        d.append(x, o("h2", { text: a === "notes" ? "No notes yet" : "No contacts yet" }), o("p", { text: a === "notes" ? "Start writing or make a checklist." : "Add someone, or bring your contacts with you." }), B(je, ke, !0)), a === "notes" ? d.append(B("Start a checklist", () => ae({ title: "Untitled checklist", text: "", checklist: [{ id: ze(), text: "", done: !1 }], links: [] }))) : d.append(B("Import contacts", () => st()));
      } else d.append(...[o("span", { class: "org-empty-icon" }, y.icon(a === "notes" ? "file" : a === "people" ? "person" : "calendar")), o("h3", { text: b ? "No results" : a === "notes" ? "No checklists yet" : "Nothing scheduled" }), o("p", { text: b ? "Try another name or title." : a === "notes" ? "Turn your next note into a list." : m === "week" ? "Nothing scheduled for this day." : "Nothing else scheduled this month." }), a === "notes" ? B("Start a checklist", () => ae({ title: "Untitled checklist", text: "", checklist: [{ id: ze(), text: "", done: !1 }], links: [] })) : null].filter(Boolean));
      l.append(d);
    }
    for (const n of r) {
      const d = a === "calendar" ? we(n) < h ? h : we(n) : a === "people" ? (n.title.trim()[0] || "#").toLocaleUpperCase() : z === "list" ? N(n.updatedAt || Date.now()) === N() ? "Today" : N(n.updatedAt || Date.now()) === G(N(), -1) ? "Yesterday" : "Earlier" : "";
      d && d !== u && (u = d, l.append(o("h3", { class: "org-day-label", text: a === "calendar" ? Z(u, { weekday: "long", day: "numeric", month: "long" }) : u })), f = o("div", { class: "org-record-group" }), l.append(f));
      const x = o("button", { type: "button", class: "org-record", data: { record: n.id }, "aria-current": I === n.id ? "true" : null, on: { click: ue(() => n.chatOnly ? yt(n.chatFriend.id) : n.source ? vt(n) : H(n.id)) } }), O = o("span", { class: "org-record-copy" }, o("strong", { text: n.title }));
      if (a === "calendar") {
        const U = n.ride ? "To plan" : n.allDay ? n.source ? "Date only" : "All day" : He(n.start);
        x.append(o("span", { class: "org-event-time" }, o("strong", { text: U }), !n.allDay && n.end - n.start > 6e4 ? o("small", { text: He(n.end) }) : null));
        const $ = n.source ? n.ride ? "Fitness \xB7 choose a time" : n.label : n.links?.length ? n.links.length + " linked " + (n.links.length === 1 ? "item" : "items") : "";
        $ && O.append(o("span", { class: "org-muted", text: $ })), x.dataset.source = n.source?.app || "calendar";
      } else if (a === "notes") {
        x.append(o("span", { class: "org-note-symbol" }, y.icon(n.checkCount ?? n.checklist?.length ?? 0 ? "check" : "file")));
        const U = (n.matchPreview ?? n.preview ?? n.text ?? "").trim();
        O.append(o("span", { class: "org-note-preview org-muted", text: U || "No additional text" }));
        const $ = n.checkCount ?? n.checklist?.length ?? 0, K = n.doneCount ?? n.checklist?.filter((kt) => kt.done).length ?? 0;
        O.append(o("span", { class: "org-note-meta" }, o("span", { text: n.updatedAt ? new Date(n.updatedAt).toLocaleDateString([], { month: "short", day: "numeric" }) : "Just now" }), $ ? o("span", { text: K + " / " + $ + " checked" }) : null));
      } else {
        x.append(o("span", { class: "org-record-avatar" }, y.avatar(n.title)));
        const U = n.organisation || n.email || n.phone || (n.chatFriend?.handle && n.title !== "@" + n.chatFriend.handle ? "@" + n.chatFriend.handle : "");
        O.append(o("span", { class: "org-muted", text: n.chatFriend ? [U, "Chat friend"].filter(Boolean).join(" \xB7 ") : U || "Contact" }));
      }
      x.append(O), a !== "notes" && x.append(y.icon("chev")), n.formDraft && x.append(o("span", { class: "org-pending", text: "Draft" })), n.pending && x.append(o("span", { class: "org-pending", text: n.state === "conflict" ? "Review" : n.state === "failed" ? "Retry" : "Saving" })), f.append(x);
    }
    (a === "calendar" || !Y.isEqualNode(l)) && Y.replaceChildren(...l.childNodes), e && document.activeElement?.dataset.record !== e && Y.querySelector('[data-record="' + CSS.escape(e) + '"]')?.focus({ preventScroll: !0 }), g?.status();
  }
  function wt(e, t, r) {
    if (!(!w() || !v)) {
      De = t, Se = !!r, L.clear();
      for (const s of e) L.set(s.id, s);
      F.hidden = !["locked", "signin", "key", "unavailable"].includes(t), F.replaceChildren(o("a", { href: "/chats/#friends", text: t === "locked" ? "Unlock Chats to see friends" : "Open Chats to see friends" })), S(), rt(), g?.refreshFriend();
    }
  }
  function qe() {
    ce?.(), ce = null, L.clear(), De = "", Se = !1, F && (F.hidden = !0), g?.refreshFriend(), J && (J = null, k.replaceChildren());
  }
  function yt(e) {
    !L.has(e) || !v || (Te(), c.nav.go(c.nav.href("friend", e)));
  }
  const Ue = () => Promise.all([import("./editor.js"), import("/roof/modules.js").then((e) => e.loadStyles(new URL("./editor.css", import.meta.url).pathname))]).then(([e]) => e);
  async function nt(e) {
    const t = ++Q;
    try {
      await g?.flush();
    } catch (i) {
      pe(e, t, i);
      return;
    }
    if (!W(e, t)) return;
    g?.destroy(), g = null, I = "chat:" + e.arg, k.hidden = !1, C.dataset.detail = "true", k.replaceChildren(o("p", { role: "status", text: "Opening contact\u2026" }));
    const r = J = { route: e, update: null }, s = () => w() && v && A === e && J === r;
    S();
    try {
      const { openFriendProfile: i } = await Ue();
      if (!s()) return;
      r.update = i(c, { detail: k, id: e.arg, current: s, store: p, go: H, findContact: () => at().get(e.arg)?.id }), rt();
    } catch (i) {
      J === r && A === e && v && w() && k.replaceChildren(y.error({ title: "This contact couldn\u2019t open", body: i.message, acts: [{ label: "Try again", run: ue(() => nt(e)) }] }));
    }
  }
  function rt() {
    const e = J;
    e?.update?.(L.get(e.route.arg), De, Se);
  }
  async function st() {
    const [e] = await Promise.all([import("./import.js"), import("/roof/modules.js").then((t) => t.loadStyles(new URL("./editor.css", import.meta.url).pathname))]);
    w() && v && e.openImport({ F: c, store: p, onImported: () => M() });
  }
  async function M(e = !1) {
    if (!w()) return;
    const t = ++$e, r = a === "calendar" ? te() : null, s = r && JSON.stringify([b, r]);
    ie?.abort();
    const i = ie = new AbortController(), l = () => w() && !i.signal.aborted && t === $e, u = !e && R.get(s);
    u && Date.now() - u.at < 6e4 && (T = new Set(u.ids), V = u.cursor, se = u.external, E = !0), D = !0, P = "", S();
    const f = r ? import("./connected.js").then(({ calendarSources: n }) => {
      if (!l() || !v) return null;
      const d = Date.now() - Ke > 15 * 6e4;
      return d && (Ke = Date.now()), n(c, r, { current: () => v && l(), refresh: d, onRefresh: () => {
        l() && M();
      } });
    }).then((n) => ({ rows: n }), (n) => ({ error: n })) : null;
    try {
      const n = await p.list({ q: b, cursor: e ? V : null, range: r, signal: i.signal });
      if (!l() || !n) return;
      e || (T = /* @__PURE__ */ new Set(), le.clear());
      for (const d of n.records)
        T.add(d.id), d.matchPreview && le.set(d.id, { version: d.version, text: d.matchPreview });
      if (V = n.cursor, E = !0, D = !1, S(), f) {
        const d = await f;
        if (!l()) return;
        if (d.error) throw d.error;
        d.rows && (se = d.rows), R.delete(s), R.set(s, { ids: [...T], cursor: V, external: se, at: Date.now() }), R.size > 4 && R.delete(R.keys().next().value);
      }
    } catch (n) {
      l() && (P = navigator.onLine === !1 ? "Offline \xB7 your pending changes are kept on this device." : n.message);
    } finally {
      l() && (D = !1, S());
    }
  }
  async function ot(e, { initial: t, chat: r } = {}) {
    const s = A, i = ++Q;
    if (!(I === e && g && !r)) {
      try {
        await g?.flush();
      } catch (l) {
        pe(s, i, l);
        return;
      }
      if (W(s, i)) {
        g?.destroy(), g = null, I = e, k.hidden = !1, C.dataset.detail = "true", k.replaceChildren(o("p", { role: "status", text: "Opening\u2026" }));
        try {
          const [l, u] = await Promise.all([Ue(), t ? Promise.resolve(t) : p.get(e)]);
          if (!W(s, i)) return;
          if (r && !L.has(r.id)) {
            Le();
            return;
          }
          g = l.createEditor({ F: c, kind: a, id: e, value: u, store: p, detail: k, go: H, home: Le, date: h, chat: r, friendFor: (f) => L.get(f), onSaved: () => {
            const f = p.view(e);
            !b || f && Re(f, !1) ? T.add(e) : T.delete(e), S();
          }, exportValue: bt, linkPicker: () => import("./links.js").then((f) => f.chooseLink(c, a)), prepareInvitation: xt }), S();
        } catch (l) {
          W(s, i) && k.replaceChildren(y.error({ title: "This item could not open", body: l.message, acts: [{ label: "Try again", run: () => {
            I = null, ot(e, { initial: t, chat: r });
          } }] }));
        }
      }
    }
  }
  async function ae(e, { persist: t = a === "notes", current: r = () => w() && v } = {}) {
    if (!r()) return !1;
    if (!p.ready()) throw Error("Enable private device storage before creating an item.");
    const s = ze(), i = e || { title: a === "notes" ? "Untitled note" : "", links: [], ...a === "notes" ? { text: "", checklist: [] } : a === "people" ? { email: "", phone: "", organisation: "", details: "" } : { description: "", allDay: !1, start: (/* @__PURE__ */ new Date(h + "T09:00:00")).getTime(), end: (/* @__PURE__ */ new Date(h + "T10:00:00")).getTime(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } }, l = t ? await p.save(s, i, { version: 0 }) : { id: s, kind: a, ...i, version: 0 };
    return r() && H(s, { initial: l }, !0), !0;
  }
  async function vt(e) {
    const { openCalendarSource: t } = await import("./connected.js");
    w() && v && t(c, e, { create: ae });
  }
  async function bt(e) {
    const t = await import("./actions.js");
    if (w() && v) return t.exportValue(c, a, e);
  }
  async function xt(e) {
    const t = await import("./actions.js");
    if (w() && v) return t.prepareInvitation(c, e);
  }
  const Ct = () => {
    if (c.workspace?.changed(), !b) for (const e of p.snapshot()) !T.has(e.id) && e.updatedAt > Date.now() - 3e3 && T.add(e.id);
    S();
  }, Dt = p.subscribe(Ct);
  let Ve = !1;
  function lt(e) {
    clearTimeout(re), !(Ve || e.isComposing) && (re = setTimeout(() => {
      const t = _.value.trim();
      t !== b && (b = t, T.clear(), le.clear(), V = null, E = !1, M());
    }, 240));
  }
  _.addEventListener("compositionstart", () => {
    Ve = !0, clearTimeout(re);
  }), _.addEventListener("compositionend", (e) => {
    Ve = !1, lt(e);
  }), _.addEventListener("input", lt);
  const it = (e) => ({ id: a + ":" + e.id, app: a, name: e.title + (a === "calendar" ? ".ics" : ".txt"), mime: a === "calendar" ? "text/calendar" : "text/plain", category: "document", objectId: e.id, intent: "open", downloadIntent: "download", modifiedAt: e.updatedAt }), St = c.workspace?.provide({
    snapshot: () => ({ status: P ? "error" : "ready", availability: { local: p.ready(), pending: p.pending().length, saving: p.pending().some((e) => e.state === "saving"), draft: !!g?.dirty() || p.localForms().length > 0, error: p.pending().some((e) => ["failed", "conflict"].includes(e.state)) }, actions: [{ id: "new", label: a === "calendar" ? "New event" : a === "notes" ? "New note" : "Add person", enabled: p.ready() }], files: p.snapshot().filter((e) => !e.deleted).map(it) }),
    async run(e, t, r = {}) {
      const s = () => w() && v && c.workspace.active() && !r.signal?.aborted && r.current?.() !== !1;
      if (!s()) return { ok: !1 };
      if (e === "handoff") {
        const i = c.workspace.handoffs?.take(t);
        if (!i || !["notes", "calendar"].includes(a) || i.kind !== (a === "notes" ? "note-draft" : "event-draft")) return { ok: !1 };
        const { openHiveDraft: l } = await Ue();
        if (!s()) return { ok: !1, cancelled: !0 };
        const u = A, n = l(c, a, i, { current: () => w() && v && A === u && c.workspace.active(), create: async (d, x) => (await g?.flush(), x() ? ae(d, { persist: !0, current: x }) : !1) });
        return { ok: !!n, pending: !!n };
      }
      if (e === "new")
        return ke(), { ok: !0 };
      if (!/^[a-f0-9]{32}$/.test(t || "")) return { ok: !1 };
      if (e === "open")
        return H(t), { ok: !0 };
      if (e === "download") {
        const [{ downloadValue: i }, l] = await Promise.all([import("./actions.js"), p.get(t)]);
        if (s()) return i(c, C, a, l);
      }
      return { ok: !1 };
    },
    async search(e, t = {}) {
      const r = await p.list({ q: e, signal: t.signal });
      return r && w() && !t.signal?.aborted && (!t.current || t.current()) ? { status: "ready", entries: r.records.slice(0, 8).map((s) => ({ title: s.title, sub: s.matchPreview || s.preview || j[a], path: "/" + a + "/#item=" + s.id })) } : { status: "error", entries: [] };
    },
    async files({ query: e = "", current: t = () => !0, signal: r } = {}) {
      const s = await p.list({ q: e, signal: r });
      return s && w() && t() ? { status: "ready", more: !!s.cursor, files: s.records.map(it) } : { status: "error", files: [] };
    }
  }), Tt = (e) => {
    w() && e.detail?.owner === (c.session.view?.user?.id || c.session.user?.id) && e.detail?.kind === a && (R.clear(), v ? M() : E = !1);
  };
  window.addEventListener("inflite:organise-change", Tt, { signal: ne });
  const Lt = () => {
    v && document.visibilityState === "visible" && M();
  };
  document.addEventListener("visibilitychange", Lt, { signal: ne });
  const ct = () => {
    Dt(), ie?.abort(), R.clear(), clearTimeout(re), qe(), g?.destroy(), St?.(), C.replaceChildren();
  };
  return ne.addEventListener("abort", ct, { once: !0 }), {
    show(e) {
      const t = !!C.dataset.detail;
      v = !0, A = e, J = null;
      const r = de?.id === e.arg ? de : void 0;
      if (de = null, a === "people" && (c.preference?.("friends") === !1 ? qe() : ce || (ce = c.watchChatFriends?.(wt))), a === "notes") {
        const l = c.preference?.("layout") === "grid" ? "grid" : "list";
        l !== Ge && (z = Ge = l, C.dataset.notesView = l);
      }
      if (a === "calendar") {
        oe = c.preference?.("week") === "sun";
        const l = c.preference?.("time");
        Ce = ["h12", "h24"].includes(l) ? l : "auto";
      }
      if (a === "calendar" && e.key === "date" && (h = We(e.arg) ? e.arg : N(), q.value = h, m = "week"), ["item", "new"].includes(e.key) || (m = e.section || m), a === "calendar" && e.key === "week" && !location.hash && c.preference?.("view") === "agenda" && (m = "agenda"), tt?.set(m), gt(), (!E && !D || a === "calendar") && M(), e.key === "new") {
        const l = ++Q, u = () => W(e, l);
        Promise.resolve(g?.flush()).then(() => ae(void 0, { current: u })).catch((f) => pe(e, l, f));
        return;
      }
      if (e.key === "item" && /^[a-f0-9]{32}$/.test(e.arg || "")) {
        ot(e.arg, r);
        return;
      }
      if (a === "people" && e.key === "friend" && /^[\w-]{1,40}$/.test(e.arg || "")) {
        ue(() => nt(e))();
        return;
      }
      const s = ++Q, i = g;
      Promise.resolve(i?.flush()).then(() => {
        W(e, s) && (i?.destroy(), g = null, I = null, k.hidden = !0, delete C.dataset.detail, S(), t && be !== null && (scrollTo(0, be), xe && Y.querySelector('[data-record="' + CSS.escape(xe) + '"]')?.focus({ preventScroll: !0 })));
      }).catch((l) => pe(e, s, l));
    },
    hide() {
      v = !1, ie?.abort(), D = !1, qe(), a === "people" && S(), g?.flush().catch((e) => {
        w() && c.toast(e.message);
      });
    },
    back() {
      return g ? (g.close(), !0) : A?.key === "friend" ? (Le(), !0) : !1;
    },
    busy: () => !!g?.dirty() || p.busy(),
    flush: async () => (await g?.flush(), p.flush()),
    sendable: () => null,
    workspace: () => null,
    unmount: ct
  };
}
export {
  Pt as mountApp
};
