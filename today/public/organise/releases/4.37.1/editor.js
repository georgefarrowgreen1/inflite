import { createSystemClient as je, operationId as Oe } from "/roof/system-client.js";
import { addDays as ce, localDay as Ze, localInput as J, parseLocal as ge, zone as ne, pathOf as ve, checkEventRange as Ke } from "./model.js";
function Qe(i, a, s, { current: o, create: w }) {
  if (!["notes", "calendar"].includes(a) || s?.kind !== (a === "notes" ? "note-draft" : "event-draft") || !o()) return null;
  const { el: h, btn: B } = i.ui, H = i.session.view?.user?.id || i.session.user?.id;
  if (!H || i.signal.aborted) return null;
  let x, m = !1, q = !1;
  const D = () => !m && !i.signal.aborted && (i.session.view?.user?.id || i.session.user?.id) === H && o() && !x?.closed && !x?.el?.classList?.contains("closing"), L = h("form", { class: "org-form" }), g = h("p", { class: "org-status", role: "status" }), n = (l, u, R, V, d = !1) => {
    const G = h(u === "textarea" ? "textarea" : "input", { ...u === "textarea" ? { rows: a === "notes" ? 10 : 4 } : { type: u }, maxlength: V, required: d, "aria-label": l });
    return G.value = R ?? "", L.append(h("label", { class: "org-field" }, h("span", { text: l }), G)), G;
  }, P = n("Title", "text", s.title, 160, !0), p = n(a === "notes" ? "Note" : "Description", "textarea", a === "notes" ? s.text : s.description, a === "notes" ? 64e3 : 4e3);
  let C, f;
  a === "calendar" && (C = n("Starts", "datetime-local", Number.isFinite(s.start) ? J(s.start) : "", null, !0), f = n("Ends", "datetime-local", Number.isFinite(s.end) ? J(s.end) : "", null, !0), L.append(h("p", { class: "org-muted", text: "Times shown in " + ne() + ". Choose the date and time before creating this event." })));
  const k = s.source?.app === "mail" && /^[A-Za-z0-9_-]{1,64}$/.test(s.source.threadId || "") ? [{ app: "mail", id: s.source.threadId }] : [];
  k.length && L.append(h("p", { class: "org-muted", text: "The original Mail conversation will be linked to this " + (a === "notes" ? "note." : "event.") }));
  const v = B("Cancel", { run: () => {
    m = !0, x?.now();
  } }), E = B(a === "notes" ? "Create note" : "Create event", { primary: !0, run: T });
  async function T() {
    if (!(!D() || q)) {
      g.textContent = "";
      try {
        if (!L.checkValidity() || !P.value.trim() || P.value.length > 160 || p.value.length > (a === "notes" ? 64e3 : 4e3))
          throw L.reportValidity(), Error("Check the required fields before creating this " + (a === "notes" ? "note." : "event."));
        const l = { title: P.value.trim(), links: structuredClone(k) };
        if (a === "notes") Object.assign(l, { text: p.value, checklist: [] });
        else {
          const R = Number.isFinite(s.start) && C.value === J(s.start) ? s.start : ge(C.value), V = Number.isFinite(s.end) && f.value === J(s.end) ? s.end : ge(f.value);
          Ke({ start: R, end: V }), Object.assign(l, { description: p.value, allDay: !1, start: R, end: V, timezone: R === s.start && V === s.end ? s.timezone || ne() : ne() });
        }
        q = !0, E.disabled = v.disabled = !0, x?.setBusy(!0), await w(l, D) && D() && (m = !0, x.now());
      } catch (l) {
        D() && (g.textContent = l.message);
      } finally {
        q = !1, E.disabled = v.disabled = !1, D() && x?.setBusy(!1);
      }
    }
  }
  L.addEventListener("submit", (l) => {
    l.preventDefault(), T();
  });
  const S = h("section", { class: "org" }, h("p", { class: "org-muted", text: a === "notes" ? "Review the Hive draft. Creating it adds it to your Notes." : "Review the Hive draft. Creating it adds an event to your Calendar." }), L, g, h("div", { class: "org-toolbar" }, v, E));
  return x = i.sheet.open({ sheet: "hive-" + a + "-draft", title: a === "notes" ? "Create a note from Hive" : "Create an event from Hive", body: S, focus: P, onClose: () => {
    m = !0;
  } }), x;
}
function Je(i, a, { value: s, handle: o, chat: w, edit: h, saveState: B }) {
  const { avatar: H, btn: x, el: m } = a.ui;
  i.classList.add("org-person");
  const q = m(
    "div",
    { class: "org-person-identity" },
    H(s.title),
    m("div", {}, m("h2", { text: s.title }), B)
  ), D = a.workspace?.handoffs, L = s.email ? "mailto:" + encodeURIComponent(s.email) : "", g = m(
    "div",
    { class: "org-person-actions" },
    w ? x("Message", { icon: "bubble", primary: !0, run: w }) : null,
    L ? x("Email", { icon: "mail", ...D?.can("mail", "text") ? { run: () => D.send("mail", "text", { subject: "Hello " + s.title, text: "", to: s.email }) } : { href: L } }) : null,
    x(h.label, { icon: "pen", primary: !w && !B, run: h.run })
  ), n = [
    ["Email", s.email],
    ["Phone", s.phone ? m("a", { href: "tel:" + encodeURIComponent(s.phone), text: s.phone }) : null],
    ["Organisation", s.organisation],
    ["Chat handle", o && s.title !== "@" + o ? "@" + o : null],
    ["Contact notes", s.details]
  ], P = m(
    "dl",
    { class: "org-person-details", "aria-label": "Contact details" },
    n.filter(([, p]) => p).map(([p, C]) => {
      const f = ["Email", "Phone", "Chat handle"].includes(p) && navigator.clipboard?.writeText, k = m("dd", {}, typeof C == "string" ? m("span", { text: C }) : C);
      if (f) {
        const v = m("button", { class: "org-contact-copy", type: "button", text: "Copy", "aria-label": "Copy " + p.toLowerCase() });
        v.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(p === "Phone" ? s.phone : C), i.isConnected && a.toast(p + " copied");
          } catch {
            i.isConnected && a.toast("Select the text to copy it.");
          }
        }), k.classList.add("org-copyable"), k.append(v);
      }
      return m("div", {}, m("dt", { text: p }), k);
    })
  );
  i.replaceChildren(q, g, P.childElementCount ? P : m("p", { class: "org-muted org-person-empty", text: "No contact details yet." }));
}
function Xe(i, { detail: a, id: s, current: o, store: w, go: h, findContact: B }) {
  const H = i.ui, x = H.el, m = { id: s }, q = je(i, { prefix: "/api/organise/" });
  let D;
  async function L(g) {
    const n = B();
    if (n) return n;
    const { records: P } = await q.request("list", { method: "POST", body: { kind: "people", related: { app: "chats", id: s }, limit: 1 }, current: g });
    return P.find((p) => p.links?.some((C) => C.app === "chats" && C.id === s))?.id;
  }
  return (g, n, P) => {
    if (!o()) return;
    const p = g ? JSON.stringify([g.name, g.handle]) : "missing:" + (P ? "loaded" : n);
    if (p === D) return;
    if (D = p, !g) {
      const S = !P && (!n || n === "ready");
      a.replaceChildren(S ? x("p", { role: "status", text: "Opening contact\u2026" }) : H.empty({
        title: n === "locked" ? "Chats is locked" : "Chat friend unavailable",
        body: n === "locked" ? "Unlock Chats to view this profile." : "Open Chats to check your friends.",
        acts: [{ label: "Open Chats", href: "/chats/#friends" }]
      }));
      return;
    }
    const C = x("section", { class: "org-profile" }), f = x("details", { class: "org-extra org-people-extra" }, x("summary", { text: "More actions" })), k = x("p", { class: "org-status", role: "status" }), v = () => o() && a.contains(C);
    let E = !1;
    async function T(S) {
      if (!(!v() || E)) {
        E = !0, C.setAttribute("aria-busy", "true"), k.textContent = "";
        try {
          const l = await L(v);
          if (!v()) return;
          if (l) {
            h(l, null, !0);
            return;
          }
          if (S) {
            const { chooseLink: u } = await import("./links.js");
            if (!v()) return;
            const R = await u(i, "chats", { contactsOnly: !0 });
            R && v() && h(R.id, { chat: m }, !0);
          } else {
            if (!w.ready()) throw Error("Private device storage is unavailable. Try again before adding details.");
            const u = Oe();
            h(u, { chat: m, initial: { id: u, kind: "people", title: g.name, links: [], version: 0 } }, !0);
          }
        } catch (l) {
          v() && (k.textContent = l.message);
        } finally {
          E = !1, C.removeAttribute("aria-busy");
        }
      }
    }
    Je(C, i, {
      value: { title: g.name },
      handle: g.handle,
      edit: { label: "Add details", run: () => T(!1) },
      chat: () => {
        v() && i.nav.go(ve({ app: "chats", id: s }));
      }
    }), f.append(x("div", { class: "org-toolbar" }, H.btn("Link to existing contact", { icon: "link", run: () => T(!0) }))), a.replaceChildren(C, k, f);
  };
}
function Fe({ F: i, kind: a, id: s, value: o, store: w, detail: h, home: B, onSaved: H, exportValue: x, linkPicker: m, prepareInvitation: q, chat: D, friendFor: L }) {
  const g = i.ui, n = g.el, P = i.signal, p = w.editBase(o);
  let C = !1, f = !!o.formDraft, k = !!o.formDraft, v = !1, E = 0, T = 0, S = Promise.resolve(), l = structuredClone(o.links || []), u = structuredClone(o.checklist || []), R = new Map((o.linkedLabels || []).map((e) => [e.app + ":" + e.id, e.unavailable ? "Unavailable " + e.app : e.title || e.app]));
  if (D && !l.some((e) => e.app === "chats" && e.id === D.id)) {
    if (l.length >= 12) throw Error("Remove a linked item before linking this Chat friend.");
    l.push({ app: "chats", id: D.id }), f = !0, k = !1;
  }
  const V = i.session.view?.user?.id || i.session.user?.id, d = () => !C && !P.aborted && (i.session.view?.user?.id || i.session.user?.id) === V, G = (e) => () => {
    try {
      Promise.resolve(e()).catch((t) => {
        d() && (I.textContent = t.message);
      });
    } catch (t) {
      d() && (I.textContent = t.message);
    }
  }, O = (e, t, r = !1) => g.btn(e, { primary: r, run: G(t) }), I = n("p", { role: "status", class: "org-status" }), de = n("span", { class: "org-save-state", role: "status" }), N = n("form", { class: "org-form" }), U = (e, t, r, c, y = !1) => {
    const b = n(t === "textarea" ? "textarea" : "input", { ...t === "textarea" ? { rows: e === "Note" ? 12 : 3 } : { type: t }, maxlength: c, required: y, "aria-label": e });
    return b.value = r ?? "", N.append(n("label", { class: "org-field" }, n("span", { text: e }), b)), b;
  }, A = U(a === "people" ? "Name" : "Title", "text", o.title, 160, !0);
  A.autocomplete = a === "people" ? "name" : "off", A.placeholder = a === "people" ? "Full name" : a === "notes" ? "Title" : "Event title";
  let z, pe, ue, ye, fe, j, ae, se, Q, X, $ = null, we, xe, he, be, F = !1;
  if (a === "notes" && (z = U("Note", "textarea", o.text || "", 64e3), z.classList.add("org-note-body"), z.placeholder = "Start writing\u2026", $ = n("div", { class: "org-checklist" }), xe = n("span", { class: "org-muted", role: "status" }), he = O("Hide completed", () => {
    F = !F, Ce();
  }), we = n("div", { class: "org-check-tools" }, xe, he), be = O("Add checklist item", () => Ne(u.length)), N.append(we, $, be), oe()), a === "people" && (D && N.append(n("p", { class: "org-muted", text: "These details are private to your InFlite account." })), ye = U("Organisation", "text", o.organisation, 160), pe = U("Email", "email", o.email, 254), pe.autocomplete = "email", ue = U("Phone", "tel", o.phone, 40), ue.autocomplete = "tel", z = U("Contact notes", "textarea", o.details, 4e3)), a === "calendar") {
    fe = U("Description", "textarea", o.description, 4e3), j = n("input", { type: "checkbox", checked: o.allDay, "aria-label": "All-day event" }), N.append(n("label", { class: "org-check" }, j, n("span", { text: "All day" })));
    const e = o.allDay ? o.startDate : Ze(o.start), t = o.allDay ? o.endDate : ce(e, 1);
    ae = U("Starts", "datetime-local", o.startLocal ?? J(o.start ?? (/* @__PURE__ */ new Date(e + "T09:00:00")).getTime())), se = U("Ends", "datetime-local", o.endLocal ?? J(o.end ?? (/* @__PURE__ */ new Date(e + "T10:00:00")).getTime())), Q = U("First day", "date", o.firstDay ?? e), X = U("Last day", "date", o.lastDay ?? ce(t, -1)), N.append(fe.closest("label")), N.append(n("p", { class: "org-muted", text: "Times shown in " + ne() + ". All-day dates stay on the selected days." }));
    const r = () => {
      ae.closest("label").hidden = se.closest("label").hidden = j.checked, Q.closest("label").hidden = X.closest("label").hidden = !j.checked;
    };
    j.addEventListener("change", r), r();
  }
  const ee = n("div", { class: "org-links" });
  N.append(n("div", { class: "org-toolbar" }, n("h3", { text: "Linked items" }), O("Link an item", async () => {
    const e = await m();
    if (!d() || !e) return;
    if (l.length >= 12) throw Error("Link up to twelve items.");
    const { title: t, ...r } = e;
    t && R.set(r.app + ":" + r.id, t), l.some((c) => JSON.stringify(c) === JSON.stringify(r)) || l.push(r), De(), M();
  })), ee), De();
  function Ce() {
    const e = u.filter((t) => t.done).length;
    we.hidden = !u.length, z.rows = u.length ? 3 : 12, xe.textContent = e + " of " + u.length + " complete", e || (F = !1), he.hidden = !e, he.textContent = F ? "Show completed" : "Hide completed";
    for (let t = 0; t < u.length; t++) $.children[t].hidden = F && u[t].done;
  }
  function ie(e) {
    ([...$.children].find((r, c) => c >= e && !r.hidden)?.querySelector("input[type=text]") || be).focus();
  }
  function Ne(e) {
    if (u.length >= 200) {
      I.textContent = "Use up to 200 items.";
      return;
    }
    u.splice(e, 0, { id: Oe(), text: "", done: !1 }), oe(), M(), ie(e);
  }
  function oe() {
    $.replaceChildren(), u.forEach((e, t) => {
      const r = n("input", { type: "checkbox", checked: e.done, "aria-label": "Complete checklist item" }), c = n("input", { type: "text", maxlength: 500, "aria-label": "Checklist item" });
      c.value = e.text, r.addEventListener("change", () => {
        e.done = r.checked, Ce(), M(), F && e.done && ie(t + 1);
      }), c.addEventListener("input", () => {
        e.text = c.value, M();
      }), c.addEventListener("keydown", (b) => {
        b.key === "Enter" && !b.isComposing && b.keyCode !== 229 && (b.preventDefault(), Ne(t + 1));
      }), c.addEventListener("paste", (b) => {
        const _ = b.clipboardData?.getData("text/plain");
        if (!_ || !/[\r\n]/.test(_)) return;
        b.preventDefault();
        const K = (c.value.slice(0, c.selectionStart) + _.replace(/(?:\r\n?|\n)+$/, "") + c.value.slice(c.selectionEnd)).split(/\r\n?|\n/);
        if (u.length + K.length - 1 > 200 || K.some((le) => le.length > 500)) {
          I.textContent = "Paste up to 200 items in total, with 500 characters per line.";
          return;
        }
        e.text = K[0], u.splice(t + 1, 0, ...K.slice(1).map((le) => ({ id: Oe(), text: le, done: !1 }))), oe(), M(), ie(t + K.length - 1);
      });
      const y = g.iconBtn("x", { label: "Remove checklist item", run: () => {
        u.splice(t, 1), oe(), M(), ie(t), i.toast("Item removed", { action: { label: "Undo", run: () => {
          if (!d() || !$.isConnected) return;
          if (u.length >= 200) {
            I.textContent = "Use up to 200 items.";
            return;
          }
          const b = Math.min(t, u.length);
          u.splice(b, 0, e), oe(), M(), ie(b);
        } } });
      } });
      $.append(n("div", { class: "org-check-row" }, r, c, y));
    }), Ce();
  }
  function De() {
    ee.replaceChildren(), l.length || ee.append(n("p", { class: "org-muted", text: "Link a file, note, person, event or app source." }));
    for (const e of l) {
      const t = n("span", { text: R.get(e.app + ":" + e.id) || e.app[0].toUpperCase() + e.app.slice(1) }), r = O("Open", () => e.app === "files" ? i.workspace?.openReference(e) : i.nav.go(ve(e))), c = g.iconBtn("x", { label: "Remove link to " + e.app, run: () => {
        l = l.filter((y) => y !== e), De(), M();
      } });
      ee.append(n("div", { class: "org-link" }, g.icon(e.app === "files" ? "file" : "open"), t, r, c));
    }
  }
  function Y() {
    const e = { title: A.value.trim(), links: structuredClone(l) };
    if (a === "notes" && Object.assign(e, { text: z.value, checklist: structuredClone(u) }), a === "people" && Object.assign(e, { email: pe.value.trim(), phone: ue.value.trim(), organisation: ye.value, details: z.value }), a === "calendar") {
      if (Object.assign(e, { description: fe.value, allDay: j.checked, timezone: ne() }), e.allDay) {
        if (!Q.value || !X.value || X.value < Q.value) throw Error("Check the event dates.");
        e.startDate = Q.value, e.endDate = ce(X.value, 1);
      } else if (e.start = Number.isFinite(o.start) && ae.value === J(o.start) ? o.start : ge(ae.value), e.end = Number.isFinite(o.end) && se.value === J(o.end) ? o.end : ge(se.value), e.start === o.start && e.end === o.end && (e.timezone = o.timezone || ne()), e.end <= e.start) throw Error("The end time must follow the start time.");
    }
    return e;
  }
  function W() {
    if (!d()) return;
    const e = w.view(s);
    Ee.hidden = !p.version;
    const t = e?.pending;
    de.textContent = f ? v ? "Changes kept in this tab" : a === "notes" ? "Saving on this device\u2026" : k ? "Draft kept on this device" : "Unsaved changes" : t ? e.state === "conflict" ? "Needs review" : e.state === "failed" ? "Kept on this device \xB7 retry needed" : navigator.onLine === !1 ? "Kept on this device" : "Saving\u2026" : p.version ? "Saved to your account" : "Not saved yet", Ae.hidden = !t || !["failed", "conflict"].includes(e.state), Ue.hidden = e?.state === "conflict", He.hidden = e?.state !== "conflict", !v && t && e.error && (I.textContent = e.error);
  }
  function Be() {
    if (!A.value.trim() || !N.checkValidity())
      throw a !== "notes" && N.reportValidity(), Error("Check the required fields before saving.");
    const e = Y();
    return a === "calendar" && Ke(e), e;
  }
  async function ke() {
    if (!d() || !f) return;
    clearTimeout(T);
    const e = Be(), t = E;
    await w.save(s, e, { version: p.version, editorBase: p }), a !== "notes" && (t === E ? await w.dropForm(s) : await Pe()), d() && (f = t !== E, v = !1, I.textContent = "", H(), W(), a !== "notes" && !f && me(!1));
  }
  async function Pe() {
    const e = E, t = { ...o, title: A.value, links: structuredClone(l), ...a === "people" ? { email: pe.value, phone: ue.value, organisation: ye.value, details: z.value } : { description: fe.value, allDay: j.checked, startLocal: ae.value, endLocal: se.value, firstDay: Q.value, lastDay: X.value } };
    await w.keepForm(s, t, p.version), d() && e === E && (k = !0, v = !1, W());
  }
  const Re = () => a === "notes" ? ke() : Pe();
  function Ie(e) {
    d() && (v = !0, W(), I.textContent = e.message);
  }
  function M() {
    k = !1, v = !1, E++, f = !0, I.textContent = "", W(), i.workspace?.changed(), clearTimeout(T), T = setTimeout(() => {
      S = S.catch(() => {
      }).then(Re), S.catch(Ie);
    }, 250);
  }
  N.addEventListener("input", (e) => {
    e.target.closest(".org-checklist") || M();
  }), N.addEventListener("change", (e) => {
    e.target === j && M();
  }), N.addEventListener("submit", (e) => {
    e.preventDefault(), G(ke)();
  });
  async function re() {
    clearTimeout(T), S = S.catch(() => {
    }).then(async () => {
      for (; d() && f && (a === "notes" || !k); )
        clearTimeout(T), await Re();
    });
    try {
      await S;
    } catch (e) {
      throw Ie(e), e;
    }
  }
  function Ve() {
    if (a === "notes") {
      re().then(() => {
        d() && !f && B();
      }, () => {
      });
      return;
    }
    if (!f) return B();
    const e = i.sheet.open({ sheet: "organise-unsaved", title: "Keep editing?", body: n("p", { text: "This item has changes that have not been saved." }), acts: [{ label: "Keep editing", run: () => e.now() }, { label: "Keep draft & close", run: async () => {
      e.setBusy(!0);
      try {
        await re(), e.now(), B();
      } catch (t) {
        i.toast(t.message);
      } finally {
        e.setBusy(!1);
      }
    } }, { label: "Discard changes", destructive: !0, run: async () => {
      clearTimeout(T), await S.catch(() => {
      }), !(!d() || e.closed) && (await w.dropForm(s), f = !1, e.now(), B());
    } }] });
  }
  async function $e() {
    let e = null;
    try {
      e = await w.remote(s);
    } catch (b) {
      if (b.status !== 404) throw b;
    }
    if (!d()) return;
    const t = n("p", { class: "org-status", role: "status" });
    let r = !1;
    const c = async (b) => {
      if (!(r || !d() || y.closed)) {
        r = !0, t.textContent = "", y.setBusy(!0);
        try {
          await b();
        } catch (_) {
          d() && !y.closed && (t.textContent = _.message);
        } finally {
          r = !1, y.setBusy(!1);
        }
      }
    }, y = i.sheet.open({ sheet: "organise-conflict", title: "Review conflicting changes", body: n(
      "div",
      { class: "org" },
      n("p", { text: w.view(s)?.unpersisted ? "Your edits are still open in this tab. Save a copy to keep them." : "Your local work is kept. Choose which copy to continue with." }),
      n("h3", { text: "On this device" }),
      n("pre", { class: "org-conflict", text: JSON.stringify(Y(), null, 2) }),
      n("h3", { text: "In your account" }),
      n("pre", { class: "org-conflict", text: e ? JSON.stringify(e, null, 2) : "This item was deleted." }),
      t
    ), acts: [
      { label: "Save my work as a new copy", run: () => c(async () => {
        if (clearTimeout(T), await S.catch(() => {
        }), !d() || y.closed) return;
        const b = Be(), _ = E, K = () => d() && _ === E, le = await w.copy(s, b, K);
        K() && (f = v = !1, I.textContent = "", W(), y.closed || (y.now(), i.nav.go("/" + a + "/#item=" + le)));
      }) },
      { label: "Use account version", run: () => c(async () => {
        clearTimeout(T), await S.catch(() => {
        }), !(!d() || y.closed) && (await w.discard(s), y.now(), f = !1, B());
      }) }
    ] });
  }
  const Ue = O("Retry save", () => w.retry(s)), He = O("Review account version", $e), Ae = n("div", { class: "org-recovery", hidden: !0 }, Ue, He), Ee = O("Delete", () => {
    const e = i.sheet.open({ sheet: "organise-delete", title: "Delete this " + (a === "notes" ? "note" : a === "people" ? "person" : "event") + "?", body: n("p", { text: "Linked files and items in other apps will stay in place." }), acts: [{ label: "Cancel", run: () => e.now() }, { label: "Delete", destructive: !0, run: async () => {
      try {
        if (await re(), w.view(s)?.pending) throw Error("Finish or review the pending save before deleting.");
        p.version && await w.save(s, Y(), { version: p.version, deleted: !0 }), f = !1, e.now(), B();
      } catch (t) {
        i.toast(t.message);
      }
    } }] });
  });
  Ee.hidden = !p.version;
  const Me = O("Save", ke, !0), Le = a === "calendar" ? O("Edit event", () => me(!0)) : null, Te = n("div", { class: "org-toolbar org-editor-tools" }, de, Le, a === "notes" ? null : Me), Ye = O("Use in another app", async () => {
    await re(), d() && await i.workspace?.life?.share({ app: a, id: s });
  }), Z = n("section", { class: "org-profile" });
  let Se;
  function qe(e) {
    if (!e.length) return;
    const t = n("div", { class: "org-profile-links org-related" }, n("h3", { text: "Linked items" }));
    for (const r of e) t.append(O(R.get(r.app + ":" + r.id) || r.app[0].toUpperCase() + r.app.slice(1), () => r.app === "files" ? i.workspace?.openReference(r) : i.nav.go(ve(r))));
    Z.append(t);
  }
  function ze() {
    const e = l.find((t) => t.app === "chats");
    Se = e && L?.(e.id)?.handle, Je(Z, i, {
      value: Y(),
      handle: Se,
      saveState: de,
      edit: { label: "Edit contact", run: () => me(!0) },
      chat: e ? () => i.nav.go(ve(e)) : null
    }), qe(l.filter((t) => t !== e));
  }
  function me(e) {
    if (N.hidden = !e, Z.hidden = e, Me.hidden = !e, Le && (Le.hidden = e), a === "people" && (Te.hidden = !e, e ? Te.prepend(de) : ze()), e)
      queueMicrotask(() => {
        d() && i.workspace?.active() && A.focus({ preventScroll: !0 });
      });
    else {
      if (a === "people") return;
      const t = Y(), r = n("div", { class: "org-contact-details" }), c = t.allDay ? /* @__PURE__ */ new Date(t.startDate + "T12:00:00") : new Date(t.start), y = t.allDay ? /* @__PURE__ */ new Date(ce(t.endDate, -1) + "T12:00:00") : new Date(t.end);
      r.append(...[n("div", {}, n("small", { text: t.allDay ? "Date" : "Starts" }), n("span", { text: c.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + (t.allDay ? " \xB7 All day" : " \xB7 " + c.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) })), !t.allDay || t.endDate > ce(t.startDate, 1) ? n("div", {}, n("small", { text: "Ends" }), n("span", { text: y.toLocaleDateString([], { day: "numeric", month: "long" }) + (t.allDay ? "" : " \xB7 " + y.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) })) : null].filter(Boolean)), t.description && r.append(n("div", {}, n("small", { text: "Details" }), n("span", { text: t.description }))), Z.replaceChildren(n("span", { class: "org-empty-icon" }, g.icon("calendar")), n("h2", { text: t.title }), r), qe(l);
    }
  }
  const We = n("div", { class: "org-toolbar org-editor-footer" }, Ye, O("Save a copy to Files", () => {
    if (!A.value.trim()) throw Error("Add a title first.");
    return x({ ...Y(), id: s });
  }), Ee), te = n("details", { class: a === "people" ? "org-extra org-people-extra" : "org-extra" }, n("summary", { text: a === "notes" ? "Linked items & actions" : "More actions" }));
  if (a === "notes") {
    const e = ee.previousElementSibling;
    te.append(e, ee);
  }
  if (te.append(We), h.replaceChildren(...[Te, Z, N, I, Ae, a === "calendar" ? O("Prepare invitation", () => q({ ...Y(), id: s })) : null, te].filter(Boolean)), a === "calendar" && l.some((e) => e.app === "fitness" && /^r-[\w-]{8,64}$/.test(e.id || "")) && i.workspace?.watchesCalendarEvent && i.workspace.watchesCalendarEvent(s).then((e) => {
    e && d() && h.contains(te) && te.before(O("Open ride plan in Hive", () => {
      d() && i.nav.go("/hive/#ride-watch");
    }));
  }).catch(() => {
  }), a !== "notes" ? me(!p.version || f) : Z.hidden = !0, a === "people" && p.version) {
    const e = n("section", { class: "org-related", hidden: !0 }, n("h3", { text: "Related notes and events" }));
    h.insertBefore(e, te);
    const t = je(i, { prefix: "/api/organise/" });
    Promise.all(["notes", "calendar"].map((r) => t.request("list", { method: "POST", body: { kind: r, related: { app: "people", id: s }, limit: 12 } }).then((c) => c.records))).then((r) => {
      if (!d()) return;
      const c = r.flat();
      e.hidden = !c.length;
      for (const y of c) e.append(O(y.title, () => i.nav.go("/" + y.kind + "/#item=" + y.id)));
    }).catch(() => {
      d() && (e.hidden = !1, e.append(n("p", { class: "org-muted", text: "Related items couldn\u2019t load." })));
    });
  }
  return W(), queueMicrotask(() => {
    d() && i.workspace?.active() && !N.hidden && (!o.version || a !== "notes") && (A.focus({ preventScroll: !0 }), a === "notes" && A.value === "Untitled note" && A.select());
  }), { status: W, close: Ve, flush: re, dirty: () => f, refreshFriend() {
    if (a !== "people" || !d() || Z.hidden) return;
    const e = l.find((t) => t.app === "chats");
    Se !== (e && L?.(e.id)?.handle) && ze();
  }, destroy() {
    C = !0, clearTimeout(T), h.replaceChildren();
  } };
}
export {
  Fe as createEditor,
  Xe as openFriendProfile,
  Qe as openHiveDraft,
  Je as renderPersonProfile
};
