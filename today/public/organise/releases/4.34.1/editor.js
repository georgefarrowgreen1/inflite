import { createSystemClient as Ae, operationId as Be } from "/roof/system-client.js";
import { addDays as ne, localDay as Me, localInput as J, parseLocal as ce, zone as F, pathOf as de } from "./model.js";
function Je(o, n, s, { current: i, create: h }) {
  if (!["notes", "calendar"].includes(n) || s?.kind !== (n === "notes" ? "note-draft" : "event-draft") || !i()) return null;
  const { el: p, btn: L } = o.ui, P = o.session.view?.user?.id || o.session.user?.id;
  if (!P || o.signal.aborted) return null;
  let m, g = !1, q = !1;
  const b = () => !g && !o.signal.aborted && (o.session.view?.user?.id || o.session.user?.id) === P && i() && !m?.closed && !m?.el?.classList?.contains("closing"), E = p("form", { class: "org-form" }), u = p("p", { class: "org-status", role: "status" }), t = (l, D, A, z, c = !1) => {
    const W = p(D === "textarea" ? "textarea" : "input", { ...D === "textarea" ? { rows: n === "notes" ? 10 : 4 } : { type: D }, maxlength: z, required: c, "aria-label": l });
    return W.value = A ?? "", E.append(p("label", { class: "org-field" }, p("span", { text: l }), W)), W;
  }, T = t("Title", "text", s.title, 160, !0), d = t(n === "notes" ? "Note" : "Description", "textarea", n === "notes" ? s.text : s.description, n === "notes" ? 64e3 : 4e3);
  let x, f;
  n === "calendar" && (x = t("Starts", "datetime-local", Number.isFinite(s.start) ? J(s.start) : "", null, !0), f = t("Ends", "datetime-local", Number.isFinite(s.end) ? J(s.end) : "", null, !0), E.append(p("p", { class: "org-muted", text: "Times shown in " + F() + ". Choose the date and time before creating this event." })));
  const B = s.source?.app === "mail" && /^[A-Za-z0-9_-]{1,64}$/.test(s.source.threadId || "") ? [{ app: "mail", id: s.source.threadId }] : [];
  B.length && E.append(p("p", { class: "org-muted", text: "The original Mail conversation will be linked to this " + (n === "notes" ? "note." : "event.") }));
  const y = L("Cancel", { run: () => {
    g = !0, m?.now();
  } }), C = L(n === "notes" ? "Create note" : "Create event", { primary: !0, run: S });
  async function S() {
    if (!(!b() || q)) {
      u.textContent = "";
      try {
        if (!E.checkValidity() || !T.value.trim() || T.value.length > 160 || d.value.length > (n === "notes" ? 64e3 : 4e3))
          throw E.reportValidity(), Error("Check the required fields before creating this " + (n === "notes" ? "note." : "event."));
        const l = { title: T.value.trim(), links: structuredClone(B) };
        if (n === "notes") Object.assign(l, { text: d.value, checklist: [] });
        else {
          const A = Number.isFinite(s.start) && x.value === J(s.start) ? s.start : ce(x.value), z = Number.isFinite(s.end) && f.value === J(s.end) ? s.end : ce(f.value);
          if (z <= A || z - A > 366 * 864e5) throw Error("Choose an end time after the start, within one year.");
          Object.assign(l, { description: d.value, allDay: !1, start: A, end: z, timezone: A === s.start && z === s.end ? s.timezone || F() : F() });
        }
        q = !0, C.disabled = y.disabled = !0, m?.setBusy(!0), await h(l, b) && b() && (g = !0, m.now());
      } catch (l) {
        b() && (u.textContent = l.message);
      } finally {
        q = !1, C.disabled = y.disabled = !1, b() && m?.setBusy(!1);
      }
    }
  }
  E.addEventListener("submit", (l) => {
    l.preventDefault(), S();
  });
  const N = p("section", { class: "org" }, p("p", { class: "org-muted", text: n === "notes" ? "Review the Atlas draft. Creating it adds it to your Notes." : "Review the Atlas draft. Creating it adds an event to your Calendar." }), E, u, p("div", { class: "org-toolbar" }, y, C));
  return m = o.sheet.open({ sheet: "atlas-" + n + "-draft", title: n === "notes" ? "Create a note from Atlas" : "Create an event from Atlas", body: N, focus: T, onClose: () => {
    g = !0;
  } }), m;
}
function Re(o, n, { value: s, handle: i, chat: h, edit: p, saveState: L }) {
  const { avatar: P, btn: m, el: g } = n.ui;
  o.classList.add("org-person");
  const q = g(
    "div",
    { class: "org-person-identity" },
    P(s.title),
    g("div", {}, g("h2", { text: s.title }), L)
  ), b = n.workspace?.handoffs, E = s.email ? "mailto:" + encodeURIComponent(s.email) : "", u = g(
    "div",
    { class: "org-person-actions" },
    h ? m("Message", { icon: "bubble", primary: !0, run: h }) : null,
    E ? m("Email", { icon: "mail", ...b?.can("mail", "text") ? { run: () => b.send("mail", "text", { subject: "Hello " + s.title, text: "", to: s.email }) } : { href: E } }) : null,
    m(p.label, { icon: "pen", primary: !h && !L, run: p.run })
  ), t = [
    ["Email", s.email],
    ["Phone", s.phone ? g("a", { href: "tel:" + encodeURIComponent(s.phone), text: s.phone }) : null],
    ["Organisation", s.organisation],
    ["Chat handle", i && s.title !== "@" + i ? "@" + i : null],
    ["Contact notes", s.details]
  ], T = g(
    "dl",
    { class: "org-person-details", "aria-label": "Contact details" },
    t.filter(([, d]) => d).map(([d, x]) => g("div", {}, g("dt", { text: d }), g("dd", {}, x)))
  );
  o.replaceChildren(q, u, T.childElementCount ? T : g("p", { class: "org-muted org-person-empty", text: "No contact details yet." }));
}
function Ve(o, { detail: n, id: s, current: i, store: h, go: p, findContact: L }) {
  const P = o.ui, m = P.el, g = { id: s }, q = Ae(o, { prefix: "/api/organise/" });
  let b;
  async function E(u) {
    const t = L();
    if (t) return t;
    const { records: T } = await q.request("list", { method: "POST", body: { kind: "people", related: { app: "chats", id: s }, limit: 1 }, current: u });
    return T.find((d) => d.links?.some((x) => x.app === "chats" && x.id === s))?.id;
  }
  return (u, t, T) => {
    if (!i()) return;
    const d = u ? JSON.stringify([u.name, u.handle]) : "missing:" + (T ? "loaded" : t);
    if (d === b) return;
    if (b = d, !u) {
      const N = !T && (!t || t === "ready");
      n.replaceChildren(N ? m("p", { role: "status", text: "Opening contact\u2026" }) : P.empty({
        title: t === "locked" ? "Chats is locked" : "Chat friend unavailable",
        body: t === "locked" ? "Unlock Chats to view this profile." : "Open Chats to check your friends.",
        acts: [{ label: "Open Chats", href: "/chats/#friends" }]
      }));
      return;
    }
    const x = m("section", { class: "org-profile" }), f = m("details", { class: "org-extra org-people-extra" }, m("summary", { text: "More actions" })), B = m("p", { class: "org-status", role: "status" }), y = () => i() && n.contains(x);
    let C = !1;
    async function S(N) {
      if (!(!y() || C)) {
        C = !0, x.setAttribute("aria-busy", "true"), B.textContent = "";
        try {
          const l = await E(y);
          if (!y()) return;
          if (l) {
            p(l, null, !0);
            return;
          }
          if (N) {
            const { chooseLink: D } = await import("./links.js");
            if (!y()) return;
            const A = await D(o, "chats", { contactsOnly: !0 });
            A && y() && p(A.id, { chat: g }, !0);
          } else {
            if (!h.ready()) throw Error("Private device storage is unavailable. Try again before adding details.");
            const D = Be();
            p(D, { chat: g, initial: { id: D, kind: "people", title: u.name, links: [], version: 0 } }, !0);
          }
        } catch (l) {
          y() && (B.textContent = l.message);
        } finally {
          C = !1, x.removeAttribute("aria-busy");
        }
      }
    }
    Re(x, o, {
      value: { title: u.name },
      handle: u.handle,
      edit: { label: "Add details", run: () => S(!1) },
      chat: () => {
        y() && o.nav.go(de({ app: "chats", id: s }));
      }
    }), f.append(m("div", { class: "org-toolbar" }, P.btn("Link to existing contact", { icon: "link", run: () => S(!0) }))), n.replaceChildren(x, B, f);
  };
}
function He({ F: o, kind: n, id: s, value: i, store: h, detail: p, home: L, onSaved: P, exportValue: m, linkPicker: g, prepareInvitation: q, chat: b, friendFor: E }) {
  const u = o.ui, t = u.el, T = o.signal, d = h.editBase(i);
  let x = !1, f = !!i.formDraft, B = !!i.formDraft, y = !1, C = 0, S = 0, N = Promise.resolve(), l = structuredClone(i.links || []), D = structuredClone(i.checklist || []), A = new Map((i.linkedLabels || []).map((e) => [e.app + ":" + e.id, e.unavailable ? "Unavailable " + e.app : e.title || e.app]));
  if (b && !l.some((e) => e.app === "chats" && e.id === b.id)) {
    if (l.length >= 12) throw Error("Remove a linked item before linking this Chat friend.");
    l.push({ app: "chats", id: b.id }), f = !0, B = !1;
  }
  const z = o.session.view?.user?.id || o.session.user?.id, c = () => !x && !T.aborted && (o.session.view?.user?.id || o.session.user?.id) === z, W = (e) => () => {
    try {
      Promise.resolve(e()).catch((a) => {
        c() && (M.textContent = a.message);
      });
    } catch (a) {
      c() && (M.textContent = a.message);
    }
  }, O = (e, a, r = !1) => u.btn(e, { primary: r, run: W(a) }), M = t("p", { role: "status", class: "org-status" }), se = t("span", { class: "org-save-state", role: "status" }), k = t("form", { class: "org-form" }), R = (e, a, r, w, v = !1) => {
    const I = t(a === "textarea" ? "textarea" : "input", { ...a === "textarea" ? { rows: e === "Note" ? 12 : 3 } : { type: a }, maxlength: w, required: v, "aria-label": e });
    return I.value = r ?? "", k.append(t("label", { class: "org-field" }, t("span", { text: e }), I)), I;
  }, U = R(n === "people" ? "Name" : "Title", "text", i.title, 160, !0);
  U.autocomplete = n === "people" ? "name" : "off", U.placeholder = n === "people" ? "Full name" : n === "notes" ? "Title" : "Event title";
  let V, ie, oe, pe, re, j, ee, te, Z, _, G = null;
  if (n === "notes" && (V = R("Note", "textarea", i.text || "", 64e3), V.classList.add("org-note-body"), V.placeholder = "Start writing\u2026", G = t("div", { class: "org-checklist" }), k.append(G), ue(), k.append(O("Add checklist item", () => {
    if (D.length >= 200) throw Error("Use up to 200 items.");
    D.push({ id: Be(), text: "", done: !1 }), ue(), K(), G.lastElementChild?.querySelector("input[type=text]")?.focus();
  }))), n === "people" && (b && k.append(t("p", { class: "org-muted", text: "These details are private to your InFlite account." })), pe = R("Organisation", "text", i.organisation, 160), ie = R("Email", "email", i.email, 254), ie.autocomplete = "email", oe = R("Phone", "tel", i.phone, 40), oe.autocomplete = "tel", V = R("Contact notes", "textarea", i.details, 4e3)), n === "calendar") {
    re = R("Description", "textarea", i.description, 4e3), j = t("input", { type: "checkbox", checked: i.allDay, "aria-label": "All-day event" }), k.append(t("label", { class: "org-check" }, j, t("span", { text: "All day" })));
    const e = i.allDay ? i.startDate : Me(i.start), a = i.allDay ? i.endDate : ne(e, 1);
    ee = R("Starts", "datetime-local", i.startLocal ?? J(i.start || (/* @__PURE__ */ new Date(e + "T09:00:00")).getTime())), te = R("Ends", "datetime-local", i.endLocal ?? J(i.end || (/* @__PURE__ */ new Date(e + "T10:00:00")).getTime())), Z = R("First day", "date", i.firstDay ?? e), _ = R("Last day", "date", i.lastDay ?? ne(a, -1)), k.append(re.closest("label")), k.append(t("p", { class: "org-muted", text: "Times shown in " + F() + ". All-day dates stay on the selected days." }));
    const r = () => {
      ee.closest("label").hidden = te.closest("label").hidden = j.checked, Z.closest("label").hidden = _.closest("label").hidden = !j.checked;
    };
    j.addEventListener("change", r), r();
  }
  const Q = t("div", { class: "org-links" });
  k.append(t("div", { class: "org-toolbar" }, t("h3", { text: "Linked items" }), O("Link an item", async () => {
    const e = await g();
    if (!c() || !e) return;
    if (l.length >= 12) throw Error("Link up to twelve items.");
    const { title: a, ...r } = e;
    a && A.set(r.app + ":" + r.id, a), l.some((w) => JSON.stringify(w) === JSON.stringify(r)) || l.push(r), fe(), K();
  })), Q), fe();
  function ue() {
    if (G) {
      G.replaceChildren();
      for (const e of D) {
        const a = t("input", { type: "checkbox", checked: e.done, "aria-label": "Complete checklist item" }), r = t("input", { type: "text", maxlength: 500, "aria-label": "Checklist item" });
        r.value = e.text, a.addEventListener("change", () => {
          e.done = a.checked, K();
        }), r.addEventListener("input", () => {
          e.text = r.value, K();
        }), G.append(t("div", { class: "org-check-row" }, a, r, u.iconBtn("x", { label: "Remove checklist item", run: () => {
          D = D.filter((w) => w !== e), ue(), K();
        } })));
      }
    }
  }
  function fe() {
    Q.replaceChildren(), l.length || Q.append(t("p", { class: "org-muted", text: "Link a file, note, person, event or app source." }));
    for (const e of l) {
      const a = t("span", { text: A.get(e.app + ":" + e.id) || e.app[0].toUpperCase() + e.app.slice(1) }), r = O("Open", () => e.app === "files" ? o.workspace?.openReference(e) : o.nav.go(de(e))), w = u.iconBtn("x", { label: "Remove link to " + e.app, run: () => {
        l = l.filter((v) => v !== e), fe(), K();
      } });
      Q.append(t("div", { class: "org-link" }, u.icon(e.app === "files" ? "file" : "open"), a, r, w));
    }
  }
  function H() {
    const e = { title: U.value.trim(), links: structuredClone(l) };
    if (n === "notes" && Object.assign(e, { text: V.value, checklist: structuredClone(D) }), n === "people" && Object.assign(e, { email: ie.value.trim(), phone: oe.value.trim(), organisation: pe.value, details: V.value }), n === "calendar") {
      if (Object.assign(e, { description: re.value, allDay: j.checked, timezone: F() }), e.allDay) {
        if (!Z.value || !_.value || _.value < Z.value) throw Error("Check the event dates.");
        e.startDate = Z.value, e.endDate = ne(_.value, 1);
      } else if (e.start = Number.isFinite(i.start) && ee.value === J(i.start) ? i.start : ce(ee.value), e.end = Number.isFinite(i.end) && te.value === J(i.end) ? i.end : ce(te.value), e.start === i.start && e.end === i.end && (e.timezone = i.timezone || F()), e.end <= e.start) throw Error("The end time must follow the start time.");
    }
    return e;
  }
  function Y() {
    if (!c()) return;
    const e = h.view(s);
    me.hidden = !d.version;
    const a = e?.pending;
    se.textContent = f ? y ? "Changes kept in this tab" : n === "notes" ? "Saving on this device\u2026" : B ? "Draft kept on this device" : "Unsaved changes" : a ? e.state === "conflict" ? "Needs review" : e.state === "failed" ? "Kept on this device \xB7 retry needed" : navigator.onLine === !1 ? "Kept on this device" : "Saving\u2026" : d.version ? "Saved to your account" : "Not saved yet", Le.hidden = !a || !["failed", "conflict"].includes(e.state), ke.hidden = e?.state === "conflict", Ee.hidden = e?.state !== "conflict", !y && a && e.error && (M.textContent = e.error);
  }
  function xe() {
    if (!U.value.trim() || !k.checkValidity())
      throw n !== "notes" && k.reportValidity(), Error("Check the required fields before saving.");
    return H();
  }
  async function he() {
    if (!c() || !f) return;
    clearTimeout(S);
    const e = xe(), a = C;
    await h.save(s, e, { version: d.version, editorBase: d }), n !== "notes" && (a === C ? await h.dropForm(s) : await be()), c() && (f = a !== C, y = !1, M.textContent = "", P(), Y(), n !== "notes" && !f && le(!1));
  }
  async function be() {
    const e = C, a = { ...i, title: U.value, links: structuredClone(l), ...n === "people" ? { email: ie.value, phone: oe.value, organisation: pe.value, details: V.value } : { description: re.value, allDay: j.checked, startLocal: ee.value, endLocal: te.value, firstDay: Z.value, lastDay: _.value } };
    await h.keepForm(s, a, d.version), c() && e === C && (B = !0, y = !1, Y());
  }
  const Ce = () => n === "notes" ? he() : be();
  function De(e) {
    c() && (y = !0, Y(), M.textContent = e.message);
  }
  function K() {
    B = !1, y = !1, C++, f = !0, M.textContent = "", Y(), o.workspace?.changed(), clearTimeout(S), S = setTimeout(() => {
      N = N.catch(() => {
      }).then(Ce), N.catch(De);
    }, 250);
  }
  k.addEventListener("input", (e) => {
    e.target.closest(".org-checklist") || K();
  }), k.addEventListener("change", (e) => {
    e.target === j && K();
  }), k.addEventListener("submit", (e) => {
    e.preventDefault(), W(he)();
  });
  async function ae() {
    clearTimeout(S), N = N.catch(() => {
    }).then(async () => {
      for (; c() && f && (n === "notes" || !B); )
        clearTimeout(S), await Ce();
    });
    try {
      await N;
    } catch (e) {
      throw De(e), e;
    }
  }
  function Pe() {
    if (n === "notes") {
      ae().then(() => {
        c() && !f && L();
      }, () => {
      });
      return;
    }
    if (!f) return L();
    const e = o.sheet.open({ sheet: "organise-unsaved", title: "Keep editing?", body: t("p", { text: "This item has changes that have not been saved." }), acts: [{ label: "Keep editing", run: () => e.now() }, { label: "Keep draft & close", run: async () => {
      e.setBusy(!0);
      try {
        await ae(), e.now(), L();
      } catch (a) {
        o.toast(a.message);
      } finally {
        e.setBusy(!1);
      }
    } }, { label: "Discard changes", destructive: !0, run: async () => {
      clearTimeout(S), await h.dropForm(s), f = !1, e.now(), L();
    } }] });
  }
  async function Ue() {
    let e = null;
    try {
      e = await h.remote(s);
    } catch (I) {
      if (I.status !== 404) throw I;
    }
    if (!c()) return;
    const a = t("p", { class: "org-status", role: "status" });
    let r = !1;
    const w = async (I) => {
      if (!(r || !c() || v.closed)) {
        r = !0, a.textContent = "", v.setBusy(!0);
        try {
          await I();
        } catch (we) {
          c() && !v.closed && (a.textContent = we.message);
        } finally {
          r = !1, v.setBusy(!1);
        }
      }
    }, v = o.sheet.open({ sheet: "organise-conflict", title: "Review conflicting changes", body: t(
      "div",
      { class: "org" },
      t("p", { text: h.view(s)?.unpersisted ? "Your edits are still open in this tab. Save a copy to keep them." : "Your local work is kept. Choose which copy to continue with." }),
      t("h3", { text: "On this device" }),
      t("pre", { class: "org-conflict", text: JSON.stringify(H(), null, 2) }),
      t("h3", { text: "In your account" }),
      t("pre", { class: "org-conflict", text: e ? JSON.stringify(e, null, 2) : "This item was deleted." }),
      a
    ), acts: [
      { label: "Save my work as a new copy", run: () => w(async () => {
        if (clearTimeout(S), await N.catch(() => {
        }), !c() || v.closed) return;
        const I = xe(), we = C, Ne = () => c() && we === C, ze = await h.copy(s, I, Ne);
        Ne() && (f = y = !1, M.textContent = "", Y(), v.closed || (v.now(), o.nav.go("/" + n + "/#item=" + ze)));
      }) },
      { label: "Use account version", run: () => w(async () => {
        await h.discard(s), v.now(), f = !1, L();
      }) }
    ] });
  }
  const ke = O("Retry save", () => h.retry(s)), Ee = O("Review account version", Ue), Le = t("div", { class: "org-recovery", hidden: !0 }, ke, Ee), me = O("Delete", () => {
    const e = o.sheet.open({ sheet: "organise-delete", title: "Delete this " + (n === "notes" ? "note" : n === "people" ? "person" : "event") + "?", body: t("p", { text: "Linked files and items in other apps will stay in place." }), acts: [{ label: "Cancel", run: () => e.now() }, { label: "Delete", destructive: !0, run: async () => {
      try {
        if (await ae(), h.view(s)?.pending) throw Error("Finish or review the pending save before deleting.");
        d.version && await h.save(s, H(), { version: d.version, deleted: !0 }), f = !1, e.now(), L();
      } catch (a) {
        o.toast(a.message);
      }
    } }] });
  });
  me.hidden = !d.version;
  const Te = O("Save", he, !0), ge = n === "calendar" ? O("Edit event", () => le(!0)) : null, ye = t("div", { class: "org-toolbar org-editor-tools" }, se, ge, n === "notes" ? null : Te), Ie = O("Use in another app", async () => {
    await ae(), c() && await o.workspace?.life?.share({ app: n, id: s });
  }), $ = t("section", { class: "org-profile" });
  let ve;
  function Se(e) {
    if (!e.length) return;
    const a = t("div", { class: "org-profile-links org-related" }, t("h3", { text: "Linked items" }));
    for (const r of e) a.append(O(A.get(r.app + ":" + r.id) || r.app[0].toUpperCase() + r.app.slice(1), () => r.app === "files" ? o.workspace?.openReference(r) : o.nav.go(de(r))));
    $.append(a);
  }
  function Oe() {
    const e = l.find((a) => a.app === "chats");
    ve = e && E?.(e.id)?.handle, Re($, o, {
      value: H(),
      handle: ve,
      saveState: se,
      edit: { label: "Edit contact", run: () => le(!0) },
      chat: e ? () => o.nav.go(de(e)) : null
    }), Se(l.filter((a) => a !== e));
  }
  function le(e) {
    if (k.hidden = !e, $.hidden = e, Te.hidden = !e, ge && (ge.hidden = e), n === "people" && (ye.hidden = !e, e ? ye.prepend(se) : Oe()), e)
      queueMicrotask(() => {
        c() && o.workspace?.active() && U.focus({ preventScroll: !0 });
      });
    else {
      if (n === "people") return;
      const a = H(), r = t("div", { class: "org-contact-details" }), w = a.allDay ? /* @__PURE__ */ new Date(a.startDate + "T12:00:00") : new Date(a.start), v = a.allDay ? /* @__PURE__ */ new Date(ne(a.endDate, -1) + "T12:00:00") : new Date(a.end);
      r.append(...[t("div", {}, t("small", { text: a.allDay ? "Date" : "Starts" }), t("span", { text: w.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + (a.allDay ? " \xB7 All day" : " \xB7 " + w.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) })), !a.allDay || a.endDate > ne(a.startDate, 1) ? t("div", {}, t("small", { text: "Ends" }), t("span", { text: v.toLocaleDateString([], { day: "numeric", month: "long" }) + (a.allDay ? "" : " \xB7 " + v.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) })) : null].filter(Boolean)), a.description && r.append(t("div", {}, t("small", { text: "Details" }), t("span", { text: a.description }))), $.replaceChildren(t("span", { class: "org-empty-icon" }, u.icon("calendar")), t("h2", { text: a.title }), r), Se(l);
    }
  }
  const qe = t("div", { class: "org-toolbar org-editor-footer" }, Ie, O("Save a copy to Files", () => {
    if (!U.value.trim()) throw Error("Add a title first.");
    return m({ ...H(), id: s });
  }), me), X = t("details", { class: n === "people" ? "org-extra org-people-extra" : "org-extra" }, t("summary", { text: n === "notes" ? "Linked items & actions" : "More actions" }));
  if (n === "notes") {
    const e = Q.previousElementSibling;
    X.append(e, Q);
  }
  if (X.append(qe), p.replaceChildren(...[ye, $, k, M, Le, n === "calendar" ? O("Prepare invitation", () => q({ ...H(), id: s })) : null, X].filter(Boolean)), n === "calendar" && l.some((e) => e.app === "fitness" && /^r-[\w-]{8,64}$/.test(e.id || "")) && o.workspace?.watchesCalendarEvent && o.workspace.watchesCalendarEvent(s).then((e) => {
    e && c() && p.contains(X) && X.before(O("Open ride plan in Atlas", () => {
      c() && o.nav.go("/atlas/#ride-watch");
    }));
  }).catch(() => {
  }), n !== "notes" ? le(!d.version || f) : $.hidden = !0, n === "people" && d.version) {
    const e = t("section", { class: "org-related", hidden: !0 }, t("h3", { text: "Related notes and events" }));
    p.insertBefore(e, X);
    const a = Ae(o, { prefix: "/api/organise/" });
    Promise.all(["notes", "calendar"].map((r) => a.request("list", { method: "POST", body: { kind: r, related: { app: "people", id: s }, limit: 12 } }).then((w) => w.records))).then((r) => {
      if (!c()) return;
      const w = r.flat();
      e.hidden = !w.length;
      for (const v of w) e.append(O(v.title, () => o.nav.go("/" + v.kind + "/#item=" + v.id)));
    }).catch(() => {
      c() && (e.hidden = !1, e.append(t("p", { class: "org-muted", text: "Related items couldn\u2019t load." })));
    });
  }
  return Y(), queueMicrotask(() => {
    c() && o.workspace?.active() && !k.hidden && (!i.version || n !== "notes") && (U.focus({ preventScroll: !0 }), n === "notes" && U.value === "Untitled note" && U.select());
  }), { status: Y, close: Pe, flush: ae, dirty: () => f, refreshFriend() {
    if (n !== "people" || !c() || $.hidden) return;
    const e = l.find((a) => a.app === "chats");
    ve !== (e && E?.(e.id)?.handle) && Oe();
  }, destroy() {
    x = !0, clearTimeout(S), p.replaceChildren();
  } };
}
export {
  He as createEditor,
  Je as openAtlasDraft,
  Ve as openFriendProfile,
  Re as renderPersonProfile
};
