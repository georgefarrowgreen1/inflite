import { createSystemClient as We, operationId as Re } from "/roof/system-client.js";
import { addDays as ue, localDay as Ze, localInput as Z, parseLocal as xe, zone as ie, pathOf as fe, checkEventRange as _e } from "./model.js";
function it(i, a, s, { current: r, create: x }) {
  if (!["notes", "calendar"].includes(a) || s?.kind !== (a === "notes" ? "note-draft" : "event-draft") || !r()) return null;
  const { el: b, btn: P } = i.ui, q = i.session.view?.user?.id || i.session.user?.id;
  if (!q || i.signal.aborted) return null;
  let C, v = !1, $ = !1;
  const k = () => !v && !i.signal.aborted && (i.session.view?.user?.id || i.session.user?.id) === q && r() && !C?.closed && !C?.el?.classList?.contains("closing"), L = b("form", { class: "org-form" }), m = b("p", { class: "org-status", role: "status" }), n = (c, f, I, _, d = !1) => {
    const F = b(f === "textarea" ? "textarea" : "input", { ...f === "textarea" ? { rows: a === "notes" ? 10 : 4 } : { type: f }, maxlength: _, required: d, "aria-label": c });
    return F.value = I ?? "", L.append(b("label", { class: "org-field" }, b("span", { text: c }), F)), F;
  }, R = n("Title", "text", s.title, 160, !0), u = n(a === "notes" ? "Note" : "Description", "textarea", a === "notes" ? s.text : s.description, a === "notes" ? 64e3 : 4e3);
  let D, h;
  a === "calendar" && (D = n("Starts", "datetime-local", Number.isFinite(s.start) ? Z(s.start) : "", null, !0), h = n("Ends", "datetime-local", Number.isFinite(s.end) ? Z(s.end) : "", null, !0), L.append(b("p", { class: "org-muted", text: "Times shown in " + ie() + ". Choose the date and time before creating this event." })));
  const E = s.source?.app === "mail" && /^[A-Za-z0-9_-]{1,64}$/.test(s.source.threadId || "") ? [{ app: "mail", id: s.source.threadId }] : [];
  E.length && L.append(b("p", { class: "org-muted", text: "The original Mail conversation will be linked to this " + (a === "notes" ? "note." : "event.") }));
  const y = P("Cancel", { run: () => {
    v = !0, C?.now();
  } }), S = P(a === "notes" ? "Create note" : "Create event", { primary: !0, run: T });
  async function T() {
    if (!(!k() || $)) {
      m.textContent = "";
      try {
        if (!L.checkValidity() || !R.value.trim() || R.value.length > 160 || u.value.length > (a === "notes" ? 64e3 : 4e3))
          throw L.reportValidity(), Error("Check the required fields before creating this " + (a === "notes" ? "note." : "event."));
        const c = { title: R.value.trim(), links: structuredClone(E) };
        if (a === "notes") Object.assign(c, { text: u.value, checklist: [] });
        else {
          const I = Number.isFinite(s.start) && D.value === Z(s.start) ? s.start : xe(D.value), _ = Number.isFinite(s.end) && h.value === Z(s.end) ? s.end : xe(h.value);
          _e({ start: I, end: _ }), Object.assign(c, { description: u.value, allDay: !1, start: I, end: _, timezone: I === s.start && _ === s.end ? s.timezone || ie() : ie() });
        }
        $ = !0, S.disabled = y.disabled = !0, C?.setBusy(!0), await x(c, k) && k() && (v = !0, C.now());
      } catch (c) {
        k() && (m.textContent = c.message);
      } finally {
        $ = !1, S.disabled = y.disabled = !1, k() && C?.setBusy(!1);
      }
    }
  }
  L.addEventListener("submit", (c) => {
    c.preventDefault(), T();
  });
  const N = b("section", { class: "org" }, b("p", { class: "org-muted", text: a === "notes" ? "Review the Hive draft. Creating it adds it to your Notes." : "Review the Hive draft. Creating it adds an event to your Calendar." }), L, m, b("div", { class: "org-toolbar" }, y, S));
  return C = i.sheet.open({ sheet: "hive-" + a + "-draft", title: a === "notes" ? "Create a note from Hive" : "Create an event from Hive", body: N, focus: R, onClose: () => {
    v = !0;
  } }), C;
}
function Ge(i, a, { value: s, handle: r, chat: x, edit: b, saveState: P }) {
  const { avatar: q, btn: C, el: v } = a.ui;
  i.classList.add("org-person");
  const $ = v(
    "div",
    { class: "org-person-identity" },
    q(s.title),
    v("div", {}, v("h2", { text: s.title }), P)
  ), k = a.workspace?.handoffs, L = s.email ? "mailto:" + encodeURIComponent(s.email) : "", m = v(
    "div",
    { class: "org-person-actions" },
    x ? C("Message", { icon: "bubble", primary: !0, run: x }) : null,
    L ? C("Email", { icon: "mail", ...k?.can("mail", "text") ? { run: () => k.send("mail", "text", { subject: "Hello " + s.title, text: "", to: s.email }) } : { href: L } }) : null,
    C(b.label, { icon: "pen", primary: !x && !P, run: b.run })
  ), n = [
    ["Email", s.email],
    ["Phone", s.phone ? v("a", { href: "tel:" + encodeURIComponent(s.phone), text: s.phone }) : null],
    ["Organisation", s.organisation],
    ["Chat handle", r && s.title !== "@" + r ? "@" + r : null],
    ["Contact notes", s.details]
  ], R = v(
    "dl",
    { class: "org-person-details", "aria-label": "Contact details" },
    n.filter(([, u]) => u).map(([u, D]) => {
      const h = ["Email", "Phone", "Chat handle"].includes(u) && navigator.clipboard?.writeText, E = v("dd", {}, typeof D == "string" ? v("span", { text: D }) : D);
      if (h) {
        const y = v("button", { class: "org-contact-copy", type: "button", text: "Copy", "aria-label": "Copy " + u.toLowerCase() });
        y.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(u === "Phone" ? s.phone : D), i.isConnected && a.toast(u + " copied");
          } catch {
            i.isConnected && a.toast("Select the text to copy it.");
          }
        }), E.classList.add("org-copyable"), E.append(y);
      }
      return v("div", {}, v("dt", { text: u }), E);
    })
  );
  i.replaceChildren($, m, R.childElementCount ? R : v("p", { class: "org-muted org-person-empty", text: "No contact details yet." }));
}
function ot(i, { detail: a, id: s, current: r, store: x, go: b, findContact: P }) {
  const q = i.ui, C = q.el, v = { id: s }, $ = We(i, { prefix: "/api/organise/" });
  let k;
  async function L(m) {
    const n = P();
    if (n) return n;
    const { records: R } = await $.request("list", { method: "POST", body: { kind: "people", related: { app: "chats", id: s }, limit: 1 }, current: m });
    return R.find((u) => u.links?.some((D) => D.app === "chats" && D.id === s))?.id;
  }
  return (m, n, R) => {
    if (!r()) return;
    const u = m ? JSON.stringify([m.name, m.handle]) : "missing:" + (R ? "loaded" : n);
    if (u === k) return;
    if (k = u, !m) {
      const N = !R && (!n || n === "ready");
      a.replaceChildren(N ? C("p", { role: "status", text: "Opening contact\u2026" }) : q.empty({
        title: n === "locked" ? "Chats is locked" : "Chat friend unavailable",
        body: n === "locked" ? "Unlock Chats to view this profile." : "Open Chats to check your friends.",
        acts: [{ label: "Open Chats", href: "/chats/#friends" }]
      }));
      return;
    }
    const D = C("section", { class: "org-profile" }), h = C("details", { class: "org-extra org-people-extra" }, C("summary", { text: "More actions" })), E = C("p", { class: "org-status", role: "status" }), y = () => r() && a.contains(D);
    let S = !1;
    async function T(N) {
      if (!(!y() || S)) {
        S = !0, D.setAttribute("aria-busy", "true"), E.textContent = "";
        try {
          const c = await L(y);
          if (!y()) return;
          if (c) {
            b(c, null, !0);
            return;
          }
          if (N) {
            const { chooseLink: f } = await import("./links.js");
            if (!y()) return;
            const I = await f(i, "chats", { contactsOnly: !0 });
            I && y() && b(I.id, { chat: v }, !0);
          } else {
            if (!x.ready()) throw Error("Private device storage is unavailable. Try again before adding details.");
            const f = Re();
            b(f, { chat: v, initial: { id: f, kind: "people", title: m.name, links: [], version: 0 } }, !0);
          }
        } catch (c) {
          y() && (E.textContent = c.message);
        } finally {
          S = !1, D.removeAttribute("aria-busy");
        }
      }
    }
    Ge(D, i, {
      value: { title: m.name },
      handle: m.handle,
      edit: { label: "Add details", run: () => T(!1) },
      chat: () => {
        y() && i.nav.go(fe({ app: "chats", id: s }));
      }
    }), h.append(C("div", { class: "org-toolbar" }, q.btn("Link to existing contact", { icon: "link", run: () => T(!0) }))), a.replaceChildren(D, E, h);
  };
}
function rt({ F: i, kind: a, id: s, value: r, store: x, detail: b, home: P, onSaved: q, exportValue: C, linkPicker: v, prepareInvitation: $, chat: k, friendFor: L }) {
  const m = i.ui, n = m.el, R = i.signal, u = x.editBase(r);
  let D = !1, h = !!r.formDraft, E = !!r.formDraft, y = !1, S = 0, T = 0, N = Promise.resolve(), c = structuredClone(r.links || []), f = structuredClone(r.checklist || []), I = new Map((r.linkedLabels || []).map((e) => [e.app + ":" + e.id, e.unavailable ? "Unavailable " + e.app : e.title || e.app]));
  if (k && !c.some((e) => e.app === "chats" && e.id === k.id)) {
    if (c.length >= 12) throw Error("Remove a linked item before linking this Chat friend.");
    c.push({ app: "chats", id: k.id }), h = !0, E = !1;
  }
  const _ = i.session.view?.user?.id || i.session.user?.id, d = () => !D && !R.aborted && (i.session.view?.user?.id || i.session.user?.id) === _, F = (e) => () => {
    try {
      Promise.resolve(e()).catch((t) => {
        d() && (A.textContent = t.message);
      });
    } catch (t) {
      d() && (A.textContent = t.message);
    }
  }, O = (e, t, o = !1) => m.btn(e, { primary: o, run: F(t) }), A = n("p", { role: "status", class: "org-status" }), he = n("span", { class: "org-save-state", role: "status" }), B = n("form", { class: "org-form" }), H = (e, t, o, p, w = !1) => {
    const g = n(t === "textarea" ? "textarea" : "input", { ...t === "textarea" ? { rows: e === "Note" ? 12 : 3 } : { type: t }, maxlength: p, required: w, "aria-label": e });
    return g.value = o ?? "", B.append(n("label", { class: "org-field" }, n("span", { text: e }), g)), g;
  }, z = H(a === "people" ? "Name" : "Title", "text", r.title, 160, !0);
  z.autocomplete = a === "people" ? "name" : "off", z.placeholder = a === "people" ? "Full name" : a === "notes" ? "Title" : "Event title";
  let Y, ee, me, be, ge, W, oe, re, te, ne, G = null, Ce, De, ve, ke, ae = !1;
  if (a === "notes" && (Y = H("Note", "textarea", r.text || "", 64e3), Y.classList.add("org-note-body"), Y.placeholder = "Start writing\u2026", G = n("div", { class: "org-checklist" }), De = n("span", { class: "org-muted", role: "status" }), ve = O("Hide completed", () => {
    ae = !ae, Le();
  }), Ce = n("div", { class: "org-check-tools" }, De, ve), ke = O("Add checklist item", () => Ie(f.length)), B.append(Ce, G, ke), ce()), a === "people" && (k && B.append(n("p", { class: "org-muted", text: "These details are private to your InFlite account." })), be = H("Organisation", "text", r.organisation, 160), ee = H("Email", "email", r.email, 254), ee.autocomplete = "email", me = H("Phone", "tel", r.phone, 40), me.autocomplete = "tel", Y = H("Contact notes", "textarea", r.details, 4e3)), a === "calendar") {
    ge = H("Description", "textarea", r.description, 4e3), W = n("input", { type: "checkbox", checked: r.allDay, "aria-label": "All-day event" }), B.append(n("label", { class: "org-check" }, W, n("span", { text: "All day" })));
    const e = r.allDay ? r.startDate : Ze(r.start), t = r.allDay ? r.endDate : ue(e, 1);
    oe = H("Starts", "datetime-local", r.startLocal ?? Z(r.start ?? (/* @__PURE__ */ new Date(e + "T09:00:00")).getTime())), re = H("Ends", "datetime-local", r.endLocal ?? Z(r.end ?? (/* @__PURE__ */ new Date(e + "T10:00:00")).getTime())), te = H("First day", "date", r.firstDay ?? e), ne = H("Last day", "date", r.lastDay ?? ue(t, -1)), B.append(ge.closest("label")), B.append(n("p", { class: "org-muted", text: "Times shown in " + ie() + ". All-day dates stay on the selected days." }));
    const o = () => {
      oe.closest("label").hidden = re.closest("label").hidden = W.checked, te.closest("label").hidden = ne.closest("label").hidden = !W.checked;
    };
    W.addEventListener("change", o), o();
  }
  const se = n("div", { class: "org-links" });
  B.append(n("div", { class: "org-toolbar" }, n("h3", { text: "Linked items" }), O("Link an item", async () => {
    const e = await v();
    if (!d() || !e) return;
    if (c.length >= 12) throw Error("Link up to twelve items.");
    const { title: t, ...o } = e;
    t && I.set(o.app + ":" + o.id, t), c.some((p) => JSON.stringify(p) === JSON.stringify(o)) || c.push(o), Ee(), K();
  })), se), Ee();
  function Le() {
    const e = f.filter((t) => t.done).length;
    Ce.hidden = !f.length, Y.rows = f.length ? 3 : 12, De.textContent = e + " of " + f.length + " complete", e || (ae = !1), ve.hidden = !e, ve.textContent = ae ? "Show completed" : "Hide completed";
    for (let t = 0; t < f.length; t++) G.children[t].hidden = ae && f[t].done;
  }
  function le(e) {
    ([...G.children].find((o, p) => p >= e && !o.hidden)?.querySelector("input[type=text]") || ke).focus();
  }
  function Ie(e) {
    if (f.length >= 200) {
      A.textContent = "Use up to 200 items.";
      return;
    }
    f.splice(e, 0, { id: Re(), text: "", done: !1 }), ce(), K(), le(e);
  }
  function ce() {
    G.replaceChildren(), f.forEach((e, t) => {
      const o = n("input", { type: "checkbox", checked: e.done, "aria-label": "Complete checklist item" }), p = n("input", { type: "text", maxlength: 500, "aria-label": "Checklist item" });
      p.value = e.text, o.addEventListener("change", () => {
        e.done = o.checked, Le(), K(), ae && e.done && le(t + 1);
      }), p.addEventListener("input", () => {
        e.text = p.value, K();
      }), p.addEventListener("keydown", (g) => {
        g.key === "Enter" && !g.isComposing && g.keyCode !== 229 && (g.preventDefault(), Ie(t + 1));
      }), p.addEventListener("paste", (g) => {
        const J = g.clipboardData?.getData("text/plain");
        if (!J || !/[\r\n]/.test(J)) return;
        g.preventDefault();
        const U = (p.value.slice(0, p.selectionStart) + J.replace(/(?:\r\n?|\n)+$/, "") + p.value.slice(p.selectionEnd)).split(/\r\n?|\n/);
        if (f.length + U.length - 1 > 200 || U.some((l) => l.length > 500)) {
          A.textContent = "Paste up to 200 items in total, with 500 characters per line.";
          return;
        }
        e.text = U[0], f.splice(t + 1, 0, ...U.slice(1).map((l) => ({ id: Re(), text: l, done: !1 }))), ce(), K(), le(t + U.length - 1);
      });
      const w = m.iconBtn("x", { label: "Remove checklist item", run: () => {
        f.splice(t, 1), ce(), K(), le(t), i.toast("Item removed", { action: { label: "Undo", run: () => {
          if (!d() || !G.isConnected) return;
          if (f.length >= 200) {
            A.textContent = "Use up to 200 items.";
            return;
          }
          const g = Math.min(t, f.length);
          f.splice(g, 0, e), ce(), K(), le(g);
        } } });
      } });
      G.append(n("div", { class: "org-check-row" }, o, p, w));
    }), Le();
  }
  function Ee() {
    se.replaceChildren(), c.length || se.append(n("p", { class: "org-muted", text: "Link a file, note, person, event or app source." }));
    for (const e of c) {
      const t = n("span", { text: I.get(e.app + ":" + e.id) || e.app[0].toUpperCase() + e.app.slice(1) }), o = O("Open", () => e.app === "files" ? i.workspace?.openReference(e) : i.nav.go(fe(e))), p = m.iconBtn("x", { label: "Remove link to " + e.app, run: () => {
        c = c.filter((w) => w !== e), Ee(), K();
      } });
      se.append(n("div", { class: "org-link" }, m.icon(e.app === "files" ? "file" : "open"), t, o, p));
    }
  }
  function Q() {
    const e = { title: z.value.trim(), links: structuredClone(c) };
    if (a === "notes" && Object.assign(e, { text: Y.value, checklist: structuredClone(f) }), a === "people" && Object.assign(e, { email: ee.value.trim(), phone: me.value.trim(), organisation: be.value, details: Y.value }), a === "calendar") {
      if (Object.assign(e, { description: ge.value, allDay: W.checked, timezone: ie() }), e.allDay) {
        if (!te.value || !ne.value || ne.value < te.value) throw Error("Check the event dates.");
        e.startDate = te.value, e.endDate = ue(ne.value, 1);
      } else if (e.start = Number.isFinite(r.start) && oe.value === Z(r.start) ? r.start : xe(oe.value), e.end = Number.isFinite(r.end) && re.value === Z(r.end) ? r.end : xe(re.value), e.start === r.start && e.end === r.end && (e.timezone = r.timezone || ie()), e.end <= e.start) throw Error("The end time must follow the start time.");
    }
    return e;
  }
  function X() {
    if (!d()) return;
    const e = x.view(s);
    Te.hidden = !u.version;
    const t = e?.pending;
    he.textContent = h ? y ? "Changes kept in this tab" : a === "notes" ? "Saving on this device\u2026" : E ? "Draft kept on this device" : "Unsaved changes" : t ? e.state === "conflict" ? "Needs review" : e.state === "failed" ? "Kept on this device \xB7 retry needed" : navigator.onLine === !1 ? "Kept on this device" : "Saving\u2026" : u.version ? "Saved to your account" : "Not saved yet", ze.hidden = !t || !["failed", "conflict"].includes(e.state), je.hidden = e?.state === "conflict", qe.hidden = e?.state !== "conflict", !y && t && e.error && (A.textContent = e.error);
  }
  function Me() {
    if (!z.value.trim() || !B.checkValidity())
      throw a !== "notes" && B.reportValidity(), Error("Check the required fields before saving.");
    const e = Q();
    return a === "calendar" && _e(e), e;
  }
  async function Se() {
    if (!d() || !h) return;
    clearTimeout(T);
    const e = Me(), t = S;
    await x.save(s, e, { version: u.version, editorBase: u }), a !== "notes" && (t === S ? await x.dropForm(s) : await Ue()), d() && (h = t !== S, y = !1, A.textContent = "", q(), X(), a !== "notes" && !h && ye(!1));
  }
  async function Ue() {
    const e = S, t = { ...r, title: z.value, links: structuredClone(c), ...a === "people" ? { email: ee.value, phone: me.value, organisation: be.value, details: Y.value } : { description: ge.value, allDay: W.checked, startLocal: oe.value, endLocal: re.value, firstDay: te.value, lastDay: ne.value } };
    await x.keepForm(s, t, u.version), d() && e === S && (E = !0, y = !1, X());
  }
  const Ae = () => a === "notes" ? Se() : Ue();
  function He(e) {
    d() && (y = !0, X(), A.textContent = e.message);
  }
  function K() {
    E = !1, y = !1, S++, h = !0, A.textContent = "", X(), i.workspace?.changed(), clearTimeout(T), T = setTimeout(() => {
      N = N.catch(() => {
      }).then(Ae), N.catch(He);
    }, 250);
  }
  B.addEventListener("input", (e) => {
    e.target.closest(".org-checklist") || K();
  }), B.addEventListener("change", (e) => {
    e.target === W && K();
  }), B.addEventListener("submit", (e) => {
    e.preventDefault(), F(Se)();
  });
  async function de() {
    clearTimeout(T), N = N.catch(() => {
    }).then(async () => {
      for (; d() && h && (a === "notes" || !E); )
        clearTimeout(T), await Ae();
    });
    try {
      await N;
    } catch (e) {
      throw He(e), e;
    }
  }
  function Qe() {
    if (a === "notes") {
      de().then(() => {
        d() && !h && P();
      }, () => {
      });
      return;
    }
    if (!h) return P();
    const e = i.sheet.open({ sheet: "organise-unsaved", title: "Keep editing?", body: n("p", { text: "This item has changes that have not been saved." }), acts: [{ label: "Keep editing", run: () => e.now() }, { label: "Keep draft & close", run: async () => {
      e.setBusy(!0);
      try {
        await de(), e.now(), P();
      } catch (t) {
        i.toast(t.message);
      } finally {
        e.setBusy(!1);
      }
    } }, { label: "Discard changes", destructive: !0, run: async () => {
      clearTimeout(T), await N.catch(() => {
      }), !(!d() || e.closed) && (await x.dropForm(s), h = !1, e.now(), P());
    } }] });
  }
  async function Xe() {
    let e = null;
    try {
      e = await x.remote(s);
    } catch (g) {
      if (g.status !== 404) throw g;
    }
    if (!d()) return;
    const t = n("p", { class: "org-status", role: "status" });
    let o = !1;
    const p = async (g) => {
      if (!(o || !d() || w.closed)) {
        o = !0, t.textContent = "", w.setBusy(!0);
        try {
          await g();
        } catch (J) {
          d() && !w.closed && (t.textContent = J.message);
        } finally {
          o = !1, w.setBusy(!1);
        }
      }
    }, w = i.sheet.open({ sheet: "organise-conflict", title: "Review conflicting changes", body: n(
      "div",
      { class: "org" },
      n("p", { text: x.view(s)?.unpersisted ? "Your edits are still open in this tab. Save a copy to keep them." : "Your local work is kept. Choose which copy to continue with." }),
      n("h3", { text: "On this device" }),
      n("pre", { class: "org-conflict", text: JSON.stringify(Q(), null, 2) }),
      n("h3", { text: "In your account" }),
      n("pre", { class: "org-conflict", text: e ? JSON.stringify(e, null, 2) : "This item was deleted." }),
      t
    ), acts: [
      { label: "Save my work as a new copy", run: () => p(async () => {
        if (clearTimeout(T), await N.catch(() => {
        }), !d() || w.closed) return;
        const g = Me(), J = S, U = () => d() && J === S, l = await x.copy(s, g, U);
        U() && (h = y = !1, A.textContent = "", X(), w.closed || (w.now(), i.nav.go("/" + a + "/#item=" + l)));
      }) },
      { label: "Use account version", run: () => p(async () => {
        clearTimeout(T), await N.catch(() => {
        }), !(!d() || w.closed) && (await x.discard(s), w.now(), h = !1, P());
      }) }
    ] });
  }
  const je = O("Retry save", () => x.retry(s)), qe = O("Review account version", Xe), ze = n("div", { class: "org-recovery", hidden: !0 }, je, qe), Te = O("Delete", () => {
    const e = i.sheet.open({ sheet: "organise-delete", title: "Delete this " + (a === "notes" ? "note" : a === "people" ? "person" : "event") + "?", body: n("p", { text: "Linked files and items in other apps will stay in place." }), acts: [{ label: "Cancel", run: () => e.now() }, { label: "Delete", destructive: !0, run: async () => {
      try {
        if (await de(), x.view(s)?.pending) throw Error("Finish or review the pending save before deleting.");
        u.version && await x.save(s, Q(), { version: u.version, deleted: !0 }), h = !1, e.now(), P();
      } catch (t) {
        i.toast(t.message);
      }
    } }] });
  });
  Te.hidden = !u.version;
  const Ke = O("Save", Se, !0), Ne = a === "calendar" ? O("Edit event", () => ye(!0)) : null, Oe = n("div", { class: "org-toolbar org-editor-tools" }, he, Ne, a === "notes" ? null : Ke), Fe = O("Use in another app", async () => {
    await de(), d() && await i.workspace?.life?.share({ app: a, id: s });
  }), j = n("section", { class: "org-profile" });
  let Be;
  function et(e) {
    if (!e.length) return;
    const t = n("div", { class: "org-profile-links org-related" }, n("h3", { text: "Linked items" }));
    for (const o of e) t.append(O(I.get(o.app + ":" + o.id) || o.app[0].toUpperCase() + o.app.slice(1), () => o.app === "files" ? i.workspace?.openReference(o) : i.nav.go(fe(o))));
    j.append(t);
  }
  let Je = [], Ve = !1;
  function $e() {
    const e = /* @__PURE__ */ new Map(), t = (l, V, M, Pe) => {
      const we = l.app + ":" + l.id, nt = V || I.get(we) || { chats: "Conversation", files: "Linked file", mail: "Conversation", notes: "Linked note", calendar: "Linked event" }[l.app] || l.app;
      e.set(we, { ...l, label: nt, at: M, detail: Pe });
    };
    for (const l of c) t(l, l.app === "chats" && L?.(l.id)?.name);
    for (const l of Je) {
      const V = l.kind === "calendar" ? l.allDay ? +/* @__PURE__ */ new Date(l.startDate + "T00:00:00") : l.start : l.updatedAt;
      t({ app: l.kind, id: l.id }, l.title, V, l.allDay ? "All day" : "");
    }
    const o = n("section", { class: "org-timeline" }, n("h3", { text: "Together" })), p = (l, V) => {
      if (V.length) {
        o.append(n("h4", { text: l }));
        for (const M of V) {
          const Pe = { mail: "Mail", chats: "Chats", calendar: "Calendar", notes: "Notes", files: "Files" }[M.app] || M.app, we = Number.isFinite(M.at) ? new Date(M.at).toLocaleString(void 0, {
            day: "numeric",
            month: "short",
            year: "numeric",
            ...!M.detail && M.app === "calendar" ? { hour: "2-digit", minute: "2-digit" } : {}
          }) : "";
          o.append(m.row({
            title: M.label,
            sub: [Pe, we, M.detail].filter(Boolean).join(" \xB7 "),
            trail: "chevron",
            run: () => {
              d() && (M.app === "files" ? i.workspace?.openReference({ app: "files", id: M.id }) : i.nav.go(fe(M)));
            }
          }));
        }
      }
    }, w = [...e.values()], g = +/* @__PURE__ */ new Date(Ze() + "T00:00:00"), J = (l) => l.app === "calendar" && l.at >= (l.detail ? g : Date.now());
    p("Coming up", w.filter(J).sort((l, V) => l.at - V.at)), p("Notes and past events", w.filter((l) => l.at && !J(l)).sort((l, V) => V.at - l.at)), p("Linked items", w.filter((l) => !l.at)), Ve && o.append(n("p", { class: "org-muted", text: "Some notes or events could not be checked." }));
    const U = ee.value.trim();
    if (U && i.workspace?.contactMail) {
      const l = O("Recent mail", () => i.workspace.contactMail(U, { current: () => d() && o.isConnected && !j.hidden && ee.value.trim() === U }));
      o.append(l);
    }
    o.childElementCount > 1 && j.append(o);
  }
  function Ye() {
    const e = c.find((t) => t.app === "chats");
    Be = e && L?.(e.id)?.handle, Ge(j, i, {
      value: Q(),
      handle: Be,
      saveState: he,
      edit: { label: "Edit contact", run: () => ye(!0) },
      chat: e ? () => i.nav.go(fe(e)) : null
    }), $e();
  }
  function ye(e) {
    if (B.hidden = !e, j.hidden = e, Ke.hidden = !e, Ne && (Ne.hidden = e), a === "people" && (Oe.hidden = !e, e ? Oe.prepend(he) : Ye()), e)
      queueMicrotask(() => {
        d() && i.workspace?.active() && z.focus({ preventScroll: !0 });
      });
    else {
      if (a === "people") return;
      const t = Q(), o = n("div", { class: "org-contact-details" }), p = t.allDay ? /* @__PURE__ */ new Date(t.startDate + "T12:00:00") : new Date(t.start), w = t.allDay ? /* @__PURE__ */ new Date(ue(t.endDate, -1) + "T12:00:00") : new Date(t.end);
      o.append(...[n("div", {}, n("small", { text: t.allDay ? "Date" : "Starts" }), n("span", { text: p.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + (t.allDay ? " \xB7 All day" : " \xB7 " + p.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) })), !t.allDay || t.endDate > ue(t.startDate, 1) ? n("div", {}, n("small", { text: "Ends" }), n("span", { text: w.toLocaleDateString([], { day: "numeric", month: "long" }) + (t.allDay ? "" : " \xB7 " + w.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) })) : null].filter(Boolean)), t.description && o.append(n("div", {}, n("small", { text: "Details" }), n("span", { text: t.description }))), j.replaceChildren(n("span", { class: "org-empty-icon" }, m.icon("calendar")), n("h2", { text: t.title }), o), et(c);
    }
  }
  const tt = n("div", { class: "org-toolbar org-editor-footer" }, Fe, O("Save a copy to Files", () => {
    if (!z.value.trim()) throw Error("Add a title first.");
    return C({ ...Q(), id: s });
  }), Te), pe = n("details", { class: a === "people" ? "org-extra org-people-extra" : "org-extra" }, n("summary", { text: a === "notes" ? "Linked items & actions" : "More actions" }));
  if (a === "notes") {
    const e = se.previousElementSibling;
    pe.append(e, se);
  }
  if (pe.append(tt), b.replaceChildren(...[Oe, j, B, A, ze, a === "calendar" ? O("Prepare invitation", () => $({ ...Q(), id: s })) : null, pe].filter(Boolean)), a === "calendar" && c.some((e) => e.app === "fitness" && /^r-[\w-]{8,64}$/.test(e.id || "")) && i.workspace?.watchesCalendarEvent && i.workspace.watchesCalendarEvent(s).then((e) => {
    e && d() && b.contains(pe) && pe.before(O("Open ride plan in Hive", () => {
      d() && i.nav.go("/hive/#ride-watch");
    }));
  }).catch(() => {
  }), a !== "notes" ? ye(!u.version || h) : j.hidden = !0, a === "people" && u.version) {
    const e = We(i, { prefix: "/api/organise/" });
    Promise.allSettled(["notes", "calendar"].map((t) => e.request("list", { method: "POST", body: { kind: t, related: { app: "people", id: s }, limit: 12 } }))).then((t) => {
      d() && (Ve = t.some((o) => o.status === "rejected" || o.value.cursor), Je = t.flatMap((o) => o.value?.records || []), j.hidden || (j.querySelector(".org-timeline")?.remove(), $e()));
    });
  }
  return X(), queueMicrotask(() => {
    d() && i.workspace?.active() && !B.hidden && (!r.version || a !== "notes") && (z.focus({ preventScroll: !0 }), a === "notes" && z.value === "Untitled note" && z.select());
  }), { status: X, close: Qe, flush: de, dirty: () => h, refreshFriend() {
    if (a !== "people" || !d() || j.hidden) return;
    const e = c.find((t) => t.app === "chats");
    Be !== (e && L?.(e.id)?.handle) && Ye();
  }, destroy() {
    D = !0, clearTimeout(T), b.replaceChildren();
  } };
}
export {
  rt as createEditor,
  ot as openFriendProfile,
  it as openHiveDraft,
  Ge as renderPersonProfile
};
