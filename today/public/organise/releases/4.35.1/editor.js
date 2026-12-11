import { createSystemClient as Be, operationId as Re } from "/roof/system-client.js";
import { addDays as ne, localDay as Me, localInput as j, parseLocal as ce, zone as F, pathOf as de, checkEventRange as Pe } from "./model.js";
function Je(o, n, s, { current: i, create: h }) {
  if (!["notes", "calendar"].includes(n) || s?.kind !== (n === "notes" ? "note-draft" : "event-draft") || !i()) return null;
  const { el: p, btn: S } = o.ui, U = o.session.view?.user?.id || o.session.user?.id;
  if (!U || o.signal.aborted) return null;
  let m, g = !1, I = !1;
  const b = () => !g && !o.signal.aborted && (o.session.view?.user?.id || o.session.user?.id) === U && i() && !m?.closed && !m?.el?.classList?.contains("closing"), E = p("form", { class: "org-form" }), u = p("p", { class: "org-status", role: "status" }), t = (l, D, R, K, c = !1) => {
    const W = p(D === "textarea" ? "textarea" : "input", { ...D === "textarea" ? { rows: n === "notes" ? 10 : 4 } : { type: D }, maxlength: K, required: c, "aria-label": l });
    return W.value = R ?? "", E.append(p("label", { class: "org-field" }, p("span", { text: l }), W)), W;
  }, O = t("Title", "text", s.title, 160, !0), d = t(n === "notes" ? "Note" : "Description", "textarea", n === "notes" ? s.text : s.description, n === "notes" ? 64e3 : 4e3);
  let x, f;
  n === "calendar" && (x = t("Starts", "datetime-local", Number.isFinite(s.start) ? j(s.start) : "", null, !0), f = t("Ends", "datetime-local", Number.isFinite(s.end) ? j(s.end) : "", null, !0), E.append(p("p", { class: "org-muted", text: "Times shown in " + F() + ". Choose the date and time before creating this event." })));
  const B = s.source?.app === "mail" && /^[A-Za-z0-9_-]{1,64}$/.test(s.source.threadId || "") ? [{ app: "mail", id: s.source.threadId }] : [];
  B.length && E.append(p("p", { class: "org-muted", text: "The original Mail conversation will be linked to this " + (n === "notes" ? "note." : "event.") }));
  const y = S("Cancel", { run: () => {
    g = !0, m?.now();
  } }), C = S(n === "notes" ? "Create note" : "Create event", { primary: !0, run: L });
  async function L() {
    if (!(!b() || I)) {
      u.textContent = "";
      try {
        if (!E.checkValidity() || !O.value.trim() || O.value.length > 160 || d.value.length > (n === "notes" ? 64e3 : 4e3))
          throw E.reportValidity(), Error("Check the required fields before creating this " + (n === "notes" ? "note." : "event."));
        const l = { title: O.value.trim(), links: structuredClone(B) };
        if (n === "notes") Object.assign(l, { text: d.value, checklist: [] });
        else {
          const R = Number.isFinite(s.start) && x.value === j(s.start) ? s.start : ce(x.value), K = Number.isFinite(s.end) && f.value === j(s.end) ? s.end : ce(f.value);
          Pe({ start: R, end: K }), Object.assign(l, { description: d.value, allDay: !1, start: R, end: K, timezone: R === s.start && K === s.end ? s.timezone || F() : F() });
        }
        I = !0, C.disabled = y.disabled = !0, m?.setBusy(!0), await h(l, b) && b() && (g = !0, m.now());
      } catch (l) {
        b() && (u.textContent = l.message);
      } finally {
        I = !1, C.disabled = y.disabled = !1, b() && m?.setBusy(!1);
      }
    }
  }
  E.addEventListener("submit", (l) => {
    l.preventDefault(), L();
  });
  const T = p("section", { class: "org" }, p("p", { class: "org-muted", text: n === "notes" ? "Review the Hive draft. Creating it adds it to your Notes." : "Review the Hive draft. Creating it adds an event to your Calendar." }), E, u, p("div", { class: "org-toolbar" }, y, C));
  return m = o.sheet.open({ sheet: "hive-" + n + "-draft", title: n === "notes" ? "Create a note from Hive" : "Create an event from Hive", body: T, focus: O, onClose: () => {
    g = !0;
  } }), m;
}
function Ue(o, n, { value: s, handle: i, chat: h, edit: p, saveState: S }) {
  const { avatar: U, btn: m, el: g } = n.ui;
  o.classList.add("org-person");
  const I = g(
    "div",
    { class: "org-person-identity" },
    U(s.title),
    g("div", {}, g("h2", { text: s.title }), S)
  ), b = n.workspace?.handoffs, E = s.email ? "mailto:" + encodeURIComponent(s.email) : "", u = g(
    "div",
    { class: "org-person-actions" },
    h ? m("Message", { icon: "bubble", primary: !0, run: h }) : null,
    E ? m("Email", { icon: "mail", ...b?.can("mail", "text") ? { run: () => b.send("mail", "text", { subject: "Hello " + s.title, text: "", to: s.email }) } : { href: E } }) : null,
    m(p.label, { icon: "pen", primary: !h && !S, run: p.run })
  ), t = [
    ["Email", s.email],
    ["Phone", s.phone ? g("a", { href: "tel:" + encodeURIComponent(s.phone), text: s.phone }) : null],
    ["Organisation", s.organisation],
    ["Chat handle", i && s.title !== "@" + i ? "@" + i : null],
    ["Contact notes", s.details]
  ], O = g(
    "dl",
    { class: "org-person-details", "aria-label": "Contact details" },
    t.filter(([, d]) => d).map(([d, x]) => g("div", {}, g("dt", { text: d }), g("dd", {}, x)))
  );
  o.replaceChildren(I, u, O.childElementCount ? O : g("p", { class: "org-muted org-person-empty", text: "No contact details yet." }));
}
function Ve(o, { detail: n, id: s, current: i, store: h, go: p, findContact: S }) {
  const U = o.ui, m = U.el, g = { id: s }, I = Be(o, { prefix: "/api/organise/" });
  let b;
  async function E(u) {
    const t = S();
    if (t) return t;
    const { records: O } = await I.request("list", { method: "POST", body: { kind: "people", related: { app: "chats", id: s }, limit: 1 }, current: u });
    return O.find((d) => d.links?.some((x) => x.app === "chats" && x.id === s))?.id;
  }
  return (u, t, O) => {
    if (!i()) return;
    const d = u ? JSON.stringify([u.name, u.handle]) : "missing:" + (O ? "loaded" : t);
    if (d === b) return;
    if (b = d, !u) {
      const T = !O && (!t || t === "ready");
      n.replaceChildren(T ? m("p", { role: "status", text: "Opening contact\u2026" }) : U.empty({
        title: t === "locked" ? "Chats is locked" : "Chat friend unavailable",
        body: t === "locked" ? "Unlock Chats to view this profile." : "Open Chats to check your friends.",
        acts: [{ label: "Open Chats", href: "/chats/#friends" }]
      }));
      return;
    }
    const x = m("section", { class: "org-profile" }), f = m("details", { class: "org-extra org-people-extra" }, m("summary", { text: "More actions" })), B = m("p", { class: "org-status", role: "status" }), y = () => i() && n.contains(x);
    let C = !1;
    async function L(T) {
      if (!(!y() || C)) {
        C = !0, x.setAttribute("aria-busy", "true"), B.textContent = "";
        try {
          const l = await E(y);
          if (!y()) return;
          if (l) {
            p(l, null, !0);
            return;
          }
          if (T) {
            const { chooseLink: D } = await import("./links.js");
            if (!y()) return;
            const R = await D(o, "chats", { contactsOnly: !0 });
            R && y() && p(R.id, { chat: g }, !0);
          } else {
            if (!h.ready()) throw Error("Private device storage is unavailable. Try again before adding details.");
            const D = Re();
            p(D, { chat: g, initial: { id: D, kind: "people", title: u.name, links: [], version: 0 } }, !0);
          }
        } catch (l) {
          y() && (B.textContent = l.message);
        } finally {
          C = !1, x.removeAttribute("aria-busy");
        }
      }
    }
    Ue(x, o, {
      value: { title: u.name },
      handle: u.handle,
      edit: { label: "Add details", run: () => L(!1) },
      chat: () => {
        y() && o.nav.go(de({ app: "chats", id: s }));
      }
    }), f.append(m("div", { class: "org-toolbar" }, U.btn("Link to existing contact", { icon: "link", run: () => L(!0) }))), n.replaceChildren(x, B, f);
  };
}
function Ye({ F: o, kind: n, id: s, value: i, store: h, detail: p, home: S, onSaved: U, exportValue: m, linkPicker: g, prepareInvitation: I, chat: b, friendFor: E }) {
  const u = o.ui, t = u.el, O = o.signal, d = h.editBase(i);
  let x = !1, f = !!i.formDraft, B = !!i.formDraft, y = !1, C = 0, L = 0, T = Promise.resolve(), l = structuredClone(i.links || []), D = structuredClone(i.checklist || []), R = new Map((i.linkedLabels || []).map((e) => [e.app + ":" + e.id, e.unavailable ? "Unavailable " + e.app : e.title || e.app]));
  if (b && !l.some((e) => e.app === "chats" && e.id === b.id)) {
    if (l.length >= 12) throw Error("Remove a linked item before linking this Chat friend.");
    l.push({ app: "chats", id: b.id }), f = !0, B = !1;
  }
  const K = o.session.view?.user?.id || o.session.user?.id, c = () => !x && !O.aborted && (o.session.view?.user?.id || o.session.user?.id) === K, W = (e) => () => {
    try {
      Promise.resolve(e()).catch((a) => {
        c() && (q.textContent = a.message);
      });
    } catch (a) {
      c() && (q.textContent = a.message);
    }
  }, N = (e, a, r = !1) => u.btn(e, { primary: r, run: W(a) }), q = t("p", { role: "status", class: "org-status" }), se = t("span", { class: "org-save-state", role: "status" }), k = t("form", { class: "org-form" }), P = (e, a, r, w, v = !1) => {
    const H = t(a === "textarea" ? "textarea" : "input", { ...a === "textarea" ? { rows: e === "Note" ? 12 : 3 } : { type: a }, maxlength: w, required: v, "aria-label": e });
    return H.value = r ?? "", k.append(t("label", { class: "org-field" }, t("span", { text: e }), H)), H;
  }, A = P(n === "people" ? "Name" : "Title", "text", i.title, 160, !0);
  A.autocomplete = n === "people" ? "name" : "off", A.placeholder = n === "people" ? "Full name" : n === "notes" ? "Title" : "Event title";
  let J, ie, oe, pe, re, z, ee, te, Z, _, G = null;
  if (n === "notes" && (J = P("Note", "textarea", i.text || "", 64e3), J.classList.add("org-note-body"), J.placeholder = "Start writing\u2026", G = t("div", { class: "org-checklist" }), k.append(G), ue(), k.append(N("Add checklist item", () => {
    if (D.length >= 200) throw Error("Use up to 200 items.");
    D.push({ id: Re(), text: "", done: !1 }), ue(), M(), G.lastElementChild?.querySelector("input[type=text]")?.focus();
  }))), n === "people" && (b && k.append(t("p", { class: "org-muted", text: "These details are private to your InFlite account." })), pe = P("Organisation", "text", i.organisation, 160), ie = P("Email", "email", i.email, 254), ie.autocomplete = "email", oe = P("Phone", "tel", i.phone, 40), oe.autocomplete = "tel", J = P("Contact notes", "textarea", i.details, 4e3)), n === "calendar") {
    re = P("Description", "textarea", i.description, 4e3), z = t("input", { type: "checkbox", checked: i.allDay, "aria-label": "All-day event" }), k.append(t("label", { class: "org-check" }, z, t("span", { text: "All day" })));
    const e = i.allDay ? i.startDate : Me(i.start), a = i.allDay ? i.endDate : ne(e, 1);
    ee = P("Starts", "datetime-local", i.startLocal ?? j(i.start ?? (/* @__PURE__ */ new Date(e + "T09:00:00")).getTime())), te = P("Ends", "datetime-local", i.endLocal ?? j(i.end ?? (/* @__PURE__ */ new Date(e + "T10:00:00")).getTime())), Z = P("First day", "date", i.firstDay ?? e), _ = P("Last day", "date", i.lastDay ?? ne(a, -1)), k.append(re.closest("label")), k.append(t("p", { class: "org-muted", text: "Times shown in " + F() + ". All-day dates stay on the selected days." }));
    const r = () => {
      ee.closest("label").hidden = te.closest("label").hidden = z.checked, Z.closest("label").hidden = _.closest("label").hidden = !z.checked;
    };
    z.addEventListener("change", r), r();
  }
  const Q = t("div", { class: "org-links" });
  k.append(t("div", { class: "org-toolbar" }, t("h3", { text: "Linked items" }), N("Link an item", async () => {
    const e = await g();
    if (!c() || !e) return;
    if (l.length >= 12) throw Error("Link up to twelve items.");
    const { title: a, ...r } = e;
    a && R.set(r.app + ":" + r.id, a), l.some((w) => JSON.stringify(w) === JSON.stringify(r)) || l.push(r), fe(), M();
  })), Q), fe();
  function ue() {
    if (G) {
      G.replaceChildren();
      for (const e of D) {
        const a = t("input", { type: "checkbox", checked: e.done, "aria-label": "Complete checklist item" }), r = t("input", { type: "text", maxlength: 500, "aria-label": "Checklist item" });
        r.value = e.text, a.addEventListener("change", () => {
          e.done = a.checked, M();
        }), r.addEventListener("input", () => {
          e.text = r.value, M();
        }), G.append(t("div", { class: "org-check-row" }, a, r, u.iconBtn("x", { label: "Remove checklist item", run: () => {
          D = D.filter((w) => w !== e), ue(), M();
        } })));
      }
    }
  }
  function fe() {
    Q.replaceChildren(), l.length || Q.append(t("p", { class: "org-muted", text: "Link a file, note, person, event or app source." }));
    for (const e of l) {
      const a = t("span", { text: R.get(e.app + ":" + e.id) || e.app[0].toUpperCase() + e.app.slice(1) }), r = N("Open", () => e.app === "files" ? o.workspace?.openReference(e) : o.nav.go(de(e))), w = u.iconBtn("x", { label: "Remove link to " + e.app, run: () => {
        l = l.filter((v) => v !== e), fe(), M();
      } });
      Q.append(t("div", { class: "org-link" }, u.icon(e.app === "files" ? "file" : "open"), a, r, w));
    }
  }
  function V() {
    const e = { title: A.value.trim(), links: structuredClone(l) };
    if (n === "notes" && Object.assign(e, { text: J.value, checklist: structuredClone(D) }), n === "people" && Object.assign(e, { email: ie.value.trim(), phone: oe.value.trim(), organisation: pe.value, details: J.value }), n === "calendar") {
      if (Object.assign(e, { description: re.value, allDay: z.checked, timezone: F() }), e.allDay) {
        if (!Z.value || !_.value || _.value < Z.value) throw Error("Check the event dates.");
        e.startDate = Z.value, e.endDate = ne(_.value, 1);
      } else if (e.start = Number.isFinite(i.start) && ee.value === j(i.start) ? i.start : ce(ee.value), e.end = Number.isFinite(i.end) && te.value === j(i.end) ? i.end : ce(te.value), e.start === i.start && e.end === i.end && (e.timezone = i.timezone || F()), e.end <= e.start) throw Error("The end time must follow the start time.");
    }
    return e;
  }
  function Y() {
    if (!c()) return;
    const e = h.view(s);
    me.hidden = !d.version;
    const a = e?.pending;
    se.textContent = f ? y ? "Changes kept in this tab" : n === "notes" ? "Saving on this device\u2026" : B ? "Draft kept on this device" : "Unsaved changes" : a ? e.state === "conflict" ? "Needs review" : e.state === "failed" ? "Kept on this device \xB7 retry needed" : navigator.onLine === !1 ? "Kept on this device" : "Saving\u2026" : d.version ? "Saved to your account" : "Not saved yet", Le.hidden = !a || !["failed", "conflict"].includes(e.state), ke.hidden = e?.state === "conflict", Ee.hidden = e?.state !== "conflict", !y && a && e.error && (q.textContent = e.error);
  }
  function xe() {
    if (!A.value.trim() || !k.checkValidity())
      throw n !== "notes" && k.reportValidity(), Error("Check the required fields before saving.");
    const e = V();
    return n === "calendar" && Pe(e), e;
  }
  async function he() {
    if (!c() || !f) return;
    clearTimeout(L);
    const e = xe(), a = C;
    await h.save(s, e, { version: d.version, editorBase: d }), n !== "notes" && (a === C ? await h.dropForm(s) : await be()), c() && (f = a !== C, y = !1, q.textContent = "", U(), Y(), n !== "notes" && !f && le(!1));
  }
  async function be() {
    const e = C, a = { ...i, title: A.value, links: structuredClone(l), ...n === "people" ? { email: ie.value, phone: oe.value, organisation: pe.value, details: J.value } : { description: re.value, allDay: z.checked, startLocal: ee.value, endLocal: te.value, firstDay: Z.value, lastDay: _.value } };
    await h.keepForm(s, a, d.version), c() && e === C && (B = !0, y = !1, Y());
  }
  const Ce = () => n === "notes" ? he() : be();
  function De(e) {
    c() && (y = !0, Y(), q.textContent = e.message);
  }
  function M() {
    B = !1, y = !1, C++, f = !0, q.textContent = "", Y(), o.workspace?.changed(), clearTimeout(L), L = setTimeout(() => {
      T = T.catch(() => {
      }).then(Ce), T.catch(De);
    }, 250);
  }
  k.addEventListener("input", (e) => {
    e.target.closest(".org-checklist") || M();
  }), k.addEventListener("change", (e) => {
    e.target === z && M();
  }), k.addEventListener("submit", (e) => {
    e.preventDefault(), W(he)();
  });
  async function ae() {
    clearTimeout(L), T = T.catch(() => {
    }).then(async () => {
      for (; c() && f && (n === "notes" || !B); )
        clearTimeout(L), await Ce();
    });
    try {
      await T;
    } catch (e) {
      throw De(e), e;
    }
  }
  function Ae() {
    if (n === "notes") {
      ae().then(() => {
        c() && !f && S();
      }, () => {
      });
      return;
    }
    if (!f) return S();
    const e = o.sheet.open({ sheet: "organise-unsaved", title: "Keep editing?", body: t("p", { text: "This item has changes that have not been saved." }), acts: [{ label: "Keep editing", run: () => e.now() }, { label: "Keep draft & close", run: async () => {
      e.setBusy(!0);
      try {
        await ae(), e.now(), S();
      } catch (a) {
        o.toast(a.message);
      } finally {
        e.setBusy(!1);
      }
    } }, { label: "Discard changes", destructive: !0, run: async () => {
      clearTimeout(L), await T.catch(() => {
      }), !(!c() || e.closed) && (await h.dropForm(s), f = !1, e.now(), S());
    } }] });
  }
  async function He() {
    let e = null;
    try {
      e = await h.remote(s);
    } catch (H) {
      if (H.status !== 404) throw H;
    }
    if (!c()) return;
    const a = t("p", { class: "org-status", role: "status" });
    let r = !1;
    const w = async (H) => {
      if (!(r || !c() || v.closed)) {
        r = !0, a.textContent = "", v.setBusy(!0);
        try {
          await H();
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
      t("pre", { class: "org-conflict", text: JSON.stringify(V(), null, 2) }),
      t("h3", { text: "In your account" }),
      t("pre", { class: "org-conflict", text: e ? JSON.stringify(e, null, 2) : "This item was deleted." }),
      a
    ), acts: [
      { label: "Save my work as a new copy", run: () => w(async () => {
        if (clearTimeout(L), await T.catch(() => {
        }), !c() || v.closed) return;
        const H = xe(), we = C, Ne = () => c() && we === C, ze = await h.copy(s, H, Ne);
        Ne() && (f = y = !1, q.textContent = "", Y(), v.closed || (v.now(), o.nav.go("/" + n + "/#item=" + ze)));
      }) },
      { label: "Use account version", run: () => w(async () => {
        clearTimeout(L), await T.catch(() => {
        }), !(!c() || v.closed) && (await h.discard(s), v.now(), f = !1, S());
      }) }
    ] });
  }
  const ke = N("Retry save", () => h.retry(s)), Ee = N("Review account version", He), Le = t("div", { class: "org-recovery", hidden: !0 }, ke, Ee), me = N("Delete", () => {
    const e = o.sheet.open({ sheet: "organise-delete", title: "Delete this " + (n === "notes" ? "note" : n === "people" ? "person" : "event") + "?", body: t("p", { text: "Linked files and items in other apps will stay in place." }), acts: [{ label: "Cancel", run: () => e.now() }, { label: "Delete", destructive: !0, run: async () => {
      try {
        if (await ae(), h.view(s)?.pending) throw Error("Finish or review the pending save before deleting.");
        d.version && await h.save(s, V(), { version: d.version, deleted: !0 }), f = !1, e.now(), S();
      } catch (a) {
        o.toast(a.message);
      }
    } }] });
  });
  me.hidden = !d.version;
  const Te = N("Save", he, !0), ge = n === "calendar" ? N("Edit event", () => le(!0)) : null, ve = t("div", { class: "org-toolbar org-editor-tools" }, se, ge, n === "notes" ? null : Te), Ie = N("Use in another app", async () => {
    await ae(), c() && await o.workspace?.life?.share({ app: n, id: s });
  }), $ = t("section", { class: "org-profile" });
  let ye;
  function Se(e) {
    if (!e.length) return;
    const a = t("div", { class: "org-profile-links org-related" }, t("h3", { text: "Linked items" }));
    for (const r of e) a.append(N(R.get(r.app + ":" + r.id) || r.app[0].toUpperCase() + r.app.slice(1), () => r.app === "files" ? o.workspace?.openReference(r) : o.nav.go(de(r))));
    $.append(a);
  }
  function Oe() {
    const e = l.find((a) => a.app === "chats");
    ye = e && E?.(e.id)?.handle, Ue($, o, {
      value: V(),
      handle: ye,
      saveState: se,
      edit: { label: "Edit contact", run: () => le(!0) },
      chat: e ? () => o.nav.go(de(e)) : null
    }), Se(l.filter((a) => a !== e));
  }
  function le(e) {
    if (k.hidden = !e, $.hidden = e, Te.hidden = !e, ge && (ge.hidden = e), n === "people" && (ve.hidden = !e, e ? ve.prepend(se) : Oe()), e)
      queueMicrotask(() => {
        c() && o.workspace?.active() && A.focus({ preventScroll: !0 });
      });
    else {
      if (n === "people") return;
      const a = V(), r = t("div", { class: "org-contact-details" }), w = a.allDay ? /* @__PURE__ */ new Date(a.startDate + "T12:00:00") : new Date(a.start), v = a.allDay ? /* @__PURE__ */ new Date(ne(a.endDate, -1) + "T12:00:00") : new Date(a.end);
      r.append(...[t("div", {}, t("small", { text: a.allDay ? "Date" : "Starts" }), t("span", { text: w.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + (a.allDay ? " \xB7 All day" : " \xB7 " + w.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) })), !a.allDay || a.endDate > ne(a.startDate, 1) ? t("div", {}, t("small", { text: "Ends" }), t("span", { text: v.toLocaleDateString([], { day: "numeric", month: "long" }) + (a.allDay ? "" : " \xB7 " + v.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) })) : null].filter(Boolean)), a.description && r.append(t("div", {}, t("small", { text: "Details" }), t("span", { text: a.description }))), $.replaceChildren(t("span", { class: "org-empty-icon" }, u.icon("calendar")), t("h2", { text: a.title }), r), Se(l);
    }
  }
  const qe = t("div", { class: "org-toolbar org-editor-footer" }, Ie, N("Save a copy to Files", () => {
    if (!A.value.trim()) throw Error("Add a title first.");
    return m({ ...V(), id: s });
  }), me), X = t("details", { class: n === "people" ? "org-extra org-people-extra" : "org-extra" }, t("summary", { text: n === "notes" ? "Linked items & actions" : "More actions" }));
  if (n === "notes") {
    const e = Q.previousElementSibling;
    X.append(e, Q);
  }
  if (X.append(qe), p.replaceChildren(...[ve, $, k, q, Le, n === "calendar" ? N("Prepare invitation", () => I({ ...V(), id: s })) : null, X].filter(Boolean)), n === "calendar" && l.some((e) => e.app === "fitness" && /^r-[\w-]{8,64}$/.test(e.id || "")) && o.workspace?.watchesCalendarEvent && o.workspace.watchesCalendarEvent(s).then((e) => {
    e && c() && p.contains(X) && X.before(N("Open ride plan in Hive", () => {
      c() && o.nav.go("/hive/#ride-watch");
    }));
  }).catch(() => {
  }), n !== "notes" ? le(!d.version || f) : $.hidden = !0, n === "people" && d.version) {
    const e = t("section", { class: "org-related", hidden: !0 }, t("h3", { text: "Related notes and events" }));
    p.insertBefore(e, X);
    const a = Be(o, { prefix: "/api/organise/" });
    Promise.all(["notes", "calendar"].map((r) => a.request("list", { method: "POST", body: { kind: r, related: { app: "people", id: s }, limit: 12 } }).then((w) => w.records))).then((r) => {
      if (!c()) return;
      const w = r.flat();
      e.hidden = !w.length;
      for (const v of w) e.append(N(v.title, () => o.nav.go("/" + v.kind + "/#item=" + v.id)));
    }).catch(() => {
      c() && (e.hidden = !1, e.append(t("p", { class: "org-muted", text: "Related items couldn\u2019t load." })));
    });
  }
  return Y(), queueMicrotask(() => {
    c() && o.workspace?.active() && !k.hidden && (!i.version || n !== "notes") && (A.focus({ preventScroll: !0 }), n === "notes" && A.value === "Untitled note" && A.select());
  }), { status: Y, close: Ae, flush: ae, dirty: () => f, refreshFriend() {
    if (n !== "people" || !c() || $.hidden) return;
    const e = l.find((a) => a.app === "chats");
    ye !== (e && E?.(e.id)?.handle) && Oe();
  }, destroy() {
    x = !0, clearTimeout(L), p.replaceChildren();
  } };
}
export {
  Ye as createEditor,
  Ve as openFriendProfile,
  Je as openHiveDraft,
  Ue as renderPersonProfile
};
