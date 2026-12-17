import { createSystemClient as We, operationId as Pe } from "/roof/system-client.js";
import { addDays as we, localDay as Ze, localInput as X, parseLocal as be, zone as re, pathOf as ue, checkEventRange as _e, allDayFields as nt, timedFields as st, checkContact as it } from "./model.js";
function lt(i, n, s, { current: r, create: w }) {
  if (!["notes", "calendar"].includes(n) || s?.kind !== (n === "notes" ? "note-draft" : "event-draft") || !r()) return null;
  const { el: b, btn: R } = i.ui, z = i.session.view?.user?.id || i.session.user?.id;
  if (!z || i.signal.aborted) return null;
  let x, v = !1, $ = !1;
  const D = () => !v && !i.signal.aborted && (i.session.view?.user?.id || i.session.user?.id) === z && r() && !x?.closed && !x?.el?.classList?.contains("closing"), L = b("form", { class: "org-form" }), m = b("p", { class: "org-status", role: "status" }), a = (d, p, M, F, u = !1) => {
    const ae = b(p === "textarea" ? "textarea" : "input", { ...p === "textarea" ? { rows: n === "notes" ? 10 : 4 } : { type: p }, maxlength: F, required: u, "aria-label": d });
    return ae.value = M ?? "", L.append(b("label", { class: "org-field" }, b("span", { text: d }), ae)), ae;
  }, A = a("Title", "text", s.title, 160, !0), f = a(n === "notes" ? "Note" : "Description", "textarea", n === "notes" ? s.text : s.description, n === "notes" ? 64e3 : 4e3);
  let C, h;
  n === "calendar" && (C = a("Starts", "datetime-local", Number.isFinite(s.start) ? X(s.start) : "", null, !0), h = a("Ends", "datetime-local", Number.isFinite(s.end) ? X(s.end) : "", null, !0), L.append(b("p", { class: "org-muted", text: "Times shown in " + re() + ". Choose the date and time before creating this event." })));
  const E = s.source?.app === "mail" && /^[A-Za-z0-9_-]{1,64}$/.test(s.source.threadId || "") ? [{ app: "mail", id: s.source.threadId }] : [];
  E.length && L.append(b("p", { class: "org-muted", text: "The original Mail conversation will be linked to this " + (n === "notes" ? "note." : "event.") }));
  const y = R("Cancel", { run: () => {
    v = !0, x?.now();
  } }), S = R(n === "notes" ? "Create note" : "Create event", { primary: !0, run: T });
  async function T() {
    if (!(!D() || $)) {
      m.textContent = "";
      try {
        if (!L.checkValidity() || !A.value.trim() || A.value.length > 160 || f.value.length > (n === "notes" ? 64e3 : 4e3))
          throw L.reportValidity(), Error("Check the required fields before creating this " + (n === "notes" ? "note." : "event."));
        const d = { title: A.value.trim(), links: structuredClone(E) };
        if (n === "notes") Object.assign(d, { text: f.value, checklist: [] });
        else {
          const M = Number.isFinite(s.start) && C.value === X(s.start) ? s.start : be(C.value), F = Number.isFinite(s.end) && h.value === X(s.end) ? s.end : be(h.value);
          _e({ start: M, end: F }), Object.assign(d, { description: f.value, allDay: !1, start: M, end: F, timezone: M === s.start && F === s.end ? s.timezone || re() : re() });
        }
        $ = !0, S.disabled = y.disabled = !0, x?.setBusy(!0), await w(d, D) && D() && (v = !0, x.now());
      } catch (d) {
        D() && (m.textContent = d.message);
      } finally {
        $ = !1, S.disabled = y.disabled = !1, D() && x?.setBusy(!1);
      }
    }
  }
  L.addEventListener("submit", (d) => {
    d.preventDefault(), T();
  });
  const N = b("section", { class: "org" }, b("p", { class: "org-muted", text: n === "notes" ? "Review the Hive draft. Creating it adds it to your Notes." : "Review the Hive draft. Creating it adds an event to your Calendar." }), L, m, b("div", { class: "org-toolbar" }, y, S));
  return x = i.sheet.open({ sheet: "hive-" + n + "-draft", title: n === "notes" ? "Create a note from Hive" : "Create an event from Hive", body: N, focus: A, onClose: () => {
    v = !0;
  } }), x;
}
function Ge(i, n, { value: s, handle: r, chat: w, edit: b, saveState: R }) {
  const { avatar: z, btn: x, el: v } = n.ui;
  i.classList.add("org-person");
  const $ = v(
    "div",
    { class: "org-person-identity" },
    z(s.title),
    v("div", {}, v("h2", { text: s.title }), R)
  ), D = n.workspace?.handoffs, L = s.email ? "mailto:" + encodeURIComponent(s.email) : "", m = v(
    "div",
    { class: "org-person-actions" },
    w ? x("Message", { icon: "bubble", primary: !0, run: w }) : null,
    L ? x("Email", { icon: "mail", ...D?.can("mail", "text") ? { run: () => D.send("mail", "text", { subject: "Hello " + s.title, text: "", to: s.email }) } : { href: L } }) : null,
    x(b.label, { icon: "pen", primary: !w && !R, run: b.run })
  ), a = [
    ["Email", s.email],
    ["Phone", s.phone ? v("a", { href: "tel:" + encodeURIComponent(s.phone), text: s.phone }) : null],
    ["Organisation", s.organisation],
    ["Chat handle", r && s.title !== "@" + r ? "@" + r : null],
    ["Contact notes", s.details]
  ], A = v(
    "dl",
    { class: "org-person-details", "aria-label": "Contact details" },
    a.filter(([, f]) => f).map(([f, C]) => {
      const h = ["Email", "Phone", "Chat handle"].includes(f) && navigator.clipboard?.writeText, E = v("dd", {}, typeof C == "string" ? v("span", { text: C }) : C);
      if (h) {
        const y = v("button", { class: "org-contact-copy", type: "button", text: "Copy", "aria-label": "Copy " + f.toLowerCase() });
        y.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(f === "Phone" ? s.phone : C), i.isConnected && n.toast(f + " copied");
          } catch {
            i.isConnected && n.toast("Select the text to copy it.");
          }
        }), E.classList.add("org-copyable"), E.append(y);
      }
      return v("div", {}, v("dt", { text: f }), E);
    })
  );
  i.replaceChildren($, m, A.childElementCount ? A : v("p", { class: "org-muted org-person-empty", text: "No contact details yet." }));
}
function ct(i, { detail: n, id: s, current: r, store: w, go: b, findContact: R }) {
  const z = i.ui, x = z.el, v = { id: s }, $ = We(i, { prefix: "/api/organise/" });
  let D;
  async function L(m) {
    const a = R();
    if (a) return a;
    const { records: A } = await $.request("list", { method: "POST", body: { kind: "people", related: { app: "chats", id: s }, limit: 1 }, current: m });
    return A.find((f) => f.links?.some((C) => C.app === "chats" && C.id === s))?.id;
  }
  return (m, a, A) => {
    if (!r()) return;
    const f = m ? JSON.stringify([m.name, m.handle]) : "missing:" + (A ? "loaded" : a);
    if (f === D) return;
    if (D = f, !m) {
      const N = !A && (!a || a === "ready");
      n.replaceChildren(N ? x("p", { role: "status", text: "Opening contact\u2026" }) : z.empty({
        title: a === "locked" ? "Chats is locked" : "Chat friend unavailable",
        body: a === "locked" ? "Unlock Chats to view this profile." : "Open Chats to check your friends.",
        acts: [{ label: "Open Chats", href: "/chats/#friends" }]
      }));
      return;
    }
    const C = x("section", { class: "org-profile" }), h = x("details", { class: "org-extra org-people-extra" }, x("summary", { text: "More actions" })), E = x("p", { class: "org-status", role: "status" }), y = () => r() && n.contains(C);
    let S = !1;
    async function T(N) {
      if (!(!y() || S)) {
        S = !0, C.setAttribute("aria-busy", "true"), E.textContent = "";
        try {
          const d = await L(y);
          if (!y()) return;
          if (d) {
            b(d, null, !0);
            return;
          }
          if (N) {
            const { chooseLink: p } = await import("./links.js");
            if (!y()) return;
            const M = await p(i, "chats", { contactsOnly: !0 });
            M && y() && b(M.id, { chat: v }, !0);
          } else {
            if (!w.ready()) throw Error("Private device storage is unavailable. Try again before adding details.");
            const p = Pe();
            b(p, { chat: v, initial: { id: p, kind: "people", title: m.name, links: [], version: 0 } }, !0);
          }
        } catch (d) {
          y() && (E.textContent = d.message);
        } finally {
          S = !1, C.removeAttribute("aria-busy");
        }
      }
    }
    Ge(C, i, {
      value: { title: m.name },
      handle: m.handle,
      edit: { label: "Add details", run: () => T(!1) },
      chat: () => {
        y() && i.nav.go(ue({ app: "chats", id: s }));
      }
    }), h.append(x("div", { class: "org-toolbar" }, z.btn("Link to existing contact", { icon: "link", run: () => T(!0) }))), n.replaceChildren(C, E, h);
  };
}
function dt({ F: i, kind: n, id: s, value: r, store: w, detail: b, home: R, onSaved: z, exportValue: x, linkPicker: v, prepareInvitation: $, chat: D, friendFor: L }) {
  const m = i.ui, a = m.el, A = i.signal, f = w.editBase(r);
  let C = !1, h = !!r.formDraft, E = !!r.formDraft, y = !1, S = 0, T = 0, N = Promise.resolve(), d = structuredClone(r.links || []), p = structuredClone(r.checklist || []), M = new Map((r.linkedLabels || []).map((e) => [e.app + ":" + e.id, e.unavailable ? "Unavailable " + e.app : e.title || e.app]));
  if (D && !d.some((e) => e.app === "chats" && e.id === D.id)) {
    if (d.length >= 12) throw Error("Remove a linked item before linking this Chat friend.");
    d.push({ app: "chats", id: D.id }), h = !0, E = !1;
  }
  const F = i.session.view?.user?.id || i.session.user?.id, u = () => !C && !A.aborted && (i.session.view?.user?.id || i.session.user?.id) === F, ae = (e) => () => {
    try {
      Promise.resolve(e()).catch((t) => {
        u() && (H.textContent = t.message);
      });
    } catch (t) {
      u() && (H.textContent = t.message);
    }
  }, O = (e, t, o = !1) => m.btn(e, { primary: o, run: ae(t) }), H = a("p", { role: "status", class: "org-status" }), fe = a("span", { class: "org-save-state", role: "status" }), P = a("form", { class: "org-form" }), j = (e, t, o, c, g = !1) => {
    const B = a(t === "textarea" ? "textarea" : "input", { ...t === "textarea" ? { rows: e === "Note" ? 12 : 3 } : { type: t }, maxlength: c, required: g, "aria-label": e });
    return B.value = o ?? "", P.append(a("label", { class: "org-field" }, a("span", { text: e }), B)), B;
  }, K = j(n === "people" ? "Name" : "Title", "text", r.title, 160, !0);
  K.autocomplete = n === "people" ? "name" : "off", K.placeholder = n === "people" ? "Full name" : n === "notes" ? "Title" : "Event title";
  let W, ne, he, xe, me, Y, Z, _, G, Q, ee = null, Ce, ke, ge, De, se = !1;
  if (n === "notes" && (W = j("Note", "textarea", r.text || "", 64e3), W.classList.add("org-note-body"), W.placeholder = "Start writing\u2026", ee = a("div", { class: "org-checklist" }), ke = a("span", { class: "org-muted", role: "status" }), ge = O("Hide completed", () => {
    se = !se, Le();
  }), Ce = a("div", { class: "org-check-tools" }, ke, ge), De = O("Add checklist item", () => Ie(p.length)), P.append(Ce, ee, De), ce()), n === "people" && (D && P.append(a("p", { class: "org-muted", text: "These details are private to your InFlite account." })), xe = j("Organisation", "text", r.organisation, 160), ne = j("Email", "email", r.email, 254), ne.autocomplete = "email", he = j("Phone", "tel", r.phone, 40), he.autocomplete = "tel", W = j("Contact notes", "textarea", r.details, 4e3)), n === "calendar") {
    let o = function() {
      for (const c of [Z, _]) c.disabled = c.closest("label").hidden = Y.checked;
      for (const c of [G, Q]) c.disabled = c.closest("label").hidden = !Y.checked;
    };
    me = j("Description", "textarea", r.description, 4e3), Y = a("input", { type: "checkbox", checked: r.allDay, "aria-label": "All-day event" }), P.append(a("label", { class: "org-check" }, Y, a("span", { text: "All day" })));
    const e = r.firstDay ?? (r.allDay ? r.startDate : Ze(r.start)), t = r.lastDay ?? (r.allDay ? we(r.endDate, -1) : e);
    Z = j("Starts", "datetime-local", r.startLocal ?? (r.allDay ? e + "T09:00" : X(r.start))), _ = j("Ends", "datetime-local", r.endLocal ?? (r.allDay ? t + "T10:00" : X(r.end))), G = j("First day", "date", e), Q = j("Last day", "date", t), P.append(me.closest("label"), a("p", { class: "org-muted", text: "Times shown in " + re() + ". All-day dates stay on the selected days." })), Y.addEventListener("change", () => {
      Y.checked ? [G.value, Q.value] = nt(Z.value, _.value) : [Z.value, _.value] = st(G.value, Q.value, Z.value, _.value), o();
    }), o();
  }
  const ie = a("div", { class: "org-links" });
  P.append(a("div", { class: "org-toolbar" }, a("h3", { text: "Linked items" }), O("Link an item", async () => {
    const e = await v();
    if (!u() || !e) return;
    if (d.length >= 12) throw Error("Link up to twelve items.");
    const { title: t, ...o } = e;
    t && M.set(o.app + ":" + o.id, t), d.some((c) => JSON.stringify(c) === JSON.stringify(o)) || d.push(o), Ee(), J();
  })), ie), Ee();
  function Le() {
    const e = p.filter((t) => t.done).length;
    Ce.hidden = !p.length, W.rows = p.length ? 3 : 12, ke.textContent = e + " of " + p.length + " complete", e || (se = !1), ge.hidden = !e, ge.textContent = se ? "Show completed" : "Hide completed";
    for (let t = 0; t < p.length; t++) ee.children[t].hidden = se && p[t].done;
  }
  function le(e) {
    ([...ee.children].find((o, c) => c >= e && !o.hidden)?.querySelector("input[type=text]") || De).focus();
  }
  function Ie(e) {
    if (p.length >= 200) {
      H.textContent = "Use up to 200 items.";
      return;
    }
    p.splice(e, 0, { id: Pe(), text: "", done: !1 }), ce(), J(), le(e);
  }
  function ce() {
    ee.replaceChildren(), p.forEach((e, t) => {
      const o = a("input", { type: "checkbox", checked: e.done, "aria-label": "Complete checklist item" }), c = a("input", { type: "text", maxlength: 500, "aria-label": "Checklist item" });
      c.value = e.text, o.addEventListener("change", () => {
        e.done = o.checked, Le(), J(), se && e.done && le(t + 1);
      }), c.setAttribute("aria-description", "Item " + (t + 1) + " of " + p.length);
      function g() {
        const k = "checklist item " + (t + 1) + (e.text.trim() ? " \xB7 " + e.text.trim() : "");
        o.setAttribute("aria-label", "Complete " + k), B.setAttribute("aria-label", "Remove " + k);
      }
      c.addEventListener("input", () => {
        e.text = c.value, g(), J();
      }), c.addEventListener("keydown", (k) => {
        k.key === "Enter" && !k.isComposing && k.keyCode !== 229 && (k.preventDefault(), Ie(t + 1));
      }), c.addEventListener("paste", (k) => {
        const V = k.clipboardData?.getData("text/plain");
        if (!V || !/[\r\n]/.test(V)) return;
        k.preventDefault();
        const l = (c.value.slice(0, c.selectionStart) + V.replace(/(?:\r\n?|\n)+$/, "") + c.value.slice(c.selectionEnd)).split(/\r\n?|\n/);
        if (p.length + l.length - 1 > 200 || l.some((I) => I.length > 500)) {
          H.textContent = "Paste up to 200 items in total, with 500 characters per line.";
          return;
        }
        e.text = l[0], p.splice(t + 1, 0, ...l.slice(1).map((I) => ({ id: Pe(), text: I, done: !1 }))), ce(), J(), le(t + l.length - 1);
      });
      const B = m.iconBtn("x", { label: "Remove checklist item", run: () => {
        p.splice(t, 1), ce(), J(), le(t), i.toast("Item removed", { action: { label: "Undo", run: () => {
          if (!u() || !ee.isConnected || p.includes(e)) return;
          if (p.length >= 200) {
            H.textContent = "Use up to 200 items.";
            return;
          }
          const k = Math.min(t, p.length);
          p.splice(k, 0, e), ce(), J(), le(k);
        } } });
      } });
      g(), ee.append(a("div", { class: "org-check-row" }, a("label", { class: "org-check-hit" }, o), c, B));
    }), Le();
  }
  function Ee() {
    ie.replaceChildren(), d.length || ie.append(a("p", { class: "org-muted", text: "Link a file, note, person, event or app source." }));
    for (const e of d) {
      const t = a("span", { text: M.get(e.app + ":" + e.id) || e.app[0].toUpperCase() + e.app.slice(1) }), o = O("Open", () => e.app === "files" ? i.workspace?.openReference(e) : i.nav.go(ue(e))), c = m.iconBtn("x", { label: "Remove link to " + e.app, run: () => {
        d = d.filter((g) => g !== e), Ee(), J();
      } });
      ie.append(a("div", { class: "org-link" }, m.icon(e.app === "files" ? "file" : "open"), t, o, c));
    }
  }
  function oe() {
    const e = { title: K.value.trim(), links: structuredClone(d) };
    if (n === "notes" && Object.assign(e, { text: W.value, checklist: structuredClone(p) }), n === "people" && Object.assign(e, { email: ne.value.trim(), phone: he.value.trim(), organisation: xe.value, details: W.value }), n === "calendar") {
      if (Object.assign(e, { description: me.value, allDay: Y.checked, timezone: re() }), e.allDay) {
        if (!G.value || !Q.value || Q.value < G.value) throw Error("Check the event dates.");
        e.startDate = G.value, e.endDate = we(Q.value, 1);
      } else if (e.start = Number.isFinite(r.start) && Z.value === X(r.start) ? r.start : be(Z.value), e.end = Number.isFinite(r.end) && _.value === X(r.end) ? r.end : be(_.value), e.start === r.start && e.end === r.end && (e.timezone = r.timezone || re()), e.end <= e.start) throw Error("The end time must follow the start time.");
    }
    return e;
  }
  function te() {
    if (!u()) return;
    const e = w.view(s);
    Ne.hidden = !f.version;
    const t = e?.pending;
    fe.textContent = h ? y ? "Changes kept in this tab" : n === "notes" ? "Saving on this device\u2026" : E ? "Draft kept on this device" : "Unsaved changes" : t ? e.state === "conflict" ? "Needs review" : e.state === "failed" ? "Kept on this device \xB7 retry needed" : navigator.onLine === !1 ? "Kept on this device" : "Saving\u2026" : f.version ? "Saved to your account" : "Not saved yet", ze.hidden = !t || !["failed", "conflict"].includes(e.state), je.hidden = e?.state === "conflict", qe.hidden = e?.state !== "conflict", !y && t && e.error && (H.textContent = e.error);
  }
  function Se() {
    if (!K.value.trim() || !P.checkValidity())
      throw n !== "notes" && P.reportValidity(), Error("Check the required fields before saving.");
    const e = oe();
    return n === "calendar" && _e(e), n === "people" && it(e), e;
  }
  async function Te() {
    if (!u() || !h) return;
    clearTimeout(T);
    const e = Se(), t = S;
    await w.save(s, e, { version: f.version, editorBase: f }), n !== "notes" && (t === S ? await w.dropForm(s) : await Me()), u() && (h = t !== S, y = !1, H.textContent = "", z(), te(), n !== "notes" && !h && ve(!1));
  }
  async function Me() {
    const e = S, t = { ...r, title: K.value, links: structuredClone(d), ...n === "people" ? { email: ne.value, phone: he.value, organisation: xe.value, details: W.value } : { description: me.value, allDay: Y.checked, startLocal: Z.value, endLocal: _.value, firstDay: G.value, lastDay: Q.value } };
    await w.keepForm(s, t, f.version), u() && e === S && (E = !0, y = !1, te());
  }
  const Ue = () => n === "notes" ? Te() : Me();
  function He(e) {
    u() && (y = !0, te(), H.textContent = e.message);
  }
  function J() {
    E = !1, y = !1, S++, h = !0, H.textContent = "", te(), i.workspace?.changed(), clearTimeout(T), T = setTimeout(() => {
      N = N.catch(() => {
      }).then(Ue), N.catch(He);
    }, 250);
  }
  P.addEventListener("input", (e) => {
    e.target.closest(".org-checklist") || J();
  }), P.addEventListener("change", (e) => {
    e.target === Y && J();
  }), P.addEventListener("submit", (e) => {
    e.preventDefault(), ae(Te)();
  });
  async function de() {
    clearTimeout(T), N = N.catch(() => {
    }).then(async () => {
      for (; u() && h && (n === "notes" || !E); )
        clearTimeout(T), await Ue();
    });
    try {
      await N;
    } catch (e) {
      throw He(e), e;
    }
  }
  function Qe() {
    if (n === "notes") {
      de().then(() => {
        u() && !h && R();
      }, () => {
      });
      return;
    }
    if (!h) return R();
    const e = i.sheet.open({ sheet: "organise-unsaved", title: "Keep editing?", body: a("p", { text: "This item has changes that have not been saved." }), acts: [{ label: "Keep editing", run: () => e.now() }, { label: "Keep draft & close", run: async () => {
      e.setBusy(!0);
      try {
        await de(), e.now(), R();
      } catch (t) {
        i.toast(t.message);
      } finally {
        e.setBusy(!1);
      }
    } }, { label: "Discard changes", destructive: !0, run: async () => {
      clearTimeout(T), await N.catch(() => {
      }), !(!u() || e.closed) && (await w.dropForm(s), h = !1, e.now(), R());
    } }] });
  }
  async function Xe() {
    let e = null;
    try {
      e = await w.remote(s);
    } catch (B) {
      if (B.status !== 404) throw B;
    }
    if (!u()) return;
    const t = a("p", { class: "org-status", role: "status" });
    let o = !1;
    const c = async (B) => {
      if (!(o || !u() || g.closed)) {
        o = !0, t.textContent = "", g.setBusy(!0);
        try {
          await B();
        } catch (k) {
          u() && !g.closed && (t.textContent = k.message);
        } finally {
          o = !1, g.setBusy(!1);
        }
      }
    }, g = i.sheet.open({ sheet: "organise-conflict", title: "Review conflicting changes", body: a(
      "div",
      { class: "org" },
      a("p", { text: w.view(s)?.unpersisted ? "Your edits are still open in this tab. Save a copy to keep them." : "Your local work is kept. Choose which copy to continue with." }),
      a("h3", { text: "On this device" }),
      a("pre", { class: "org-conflict", text: JSON.stringify(oe(), null, 2) }),
      a("h3", { text: "In your account" }),
      a("pre", { class: "org-conflict", text: e ? JSON.stringify(e, null, 2) : "This item was deleted." }),
      t
    ), acts: [
      { label: "Save my work as a new copy", run: () => c(async () => {
        if (clearTimeout(T), await N.catch(() => {
        }), !u() || g.closed) return;
        const B = Se(), k = S, V = () => u() && k === S, l = await w.copy(s, B, V);
        V() && (h = y = !1, H.textContent = "", te(), g.closed || (g.now(), i.nav.go("/" + n + "/#item=" + l)));
      }) },
      { label: "Use account version", run: () => c(async () => {
        clearTimeout(T), await N.catch(() => {
        }), !(!u() || g.closed) && (await w.discard(s), g.now(), h = !1, R());
      }) }
    ] });
  }
  const je = O("Retry save", () => w.retry(s)), qe = O("Review account version", Xe), ze = a("div", { class: "org-recovery", hidden: !0 }, je, qe), Ne = O("Delete", () => {
    const e = i.sheet.open({ sheet: "organise-delete", title: "Delete this " + (n === "notes" ? "note" : n === "people" ? "person" : "event") + "?", body: a("p", { text: "Linked files and items in other apps will stay in place." }), acts: [{ label: "Cancel", run: () => e.now() }, { label: "Delete", destructive: !0, run: async () => {
      try {
        if (await de(), w.view(s)?.pending) throw Error("Finish or review the pending save before deleting.");
        f.version && await w.save(s, oe(), { version: f.version, deleted: !0 }), h = !1, e.now(), R();
      } catch (t) {
        i.toast(t.message);
      }
    } }] });
  });
  Ne.hidden = !f.version;
  const Ke = O("Save", Te, !0), Oe = n === "calendar" ? O("Edit event", () => ve(!0)) : null, Be = a("div", { class: "org-toolbar org-editor-tools" }, fe, Oe, n === "notes" ? null : Ke), Fe = O("Use in another app", async () => {
    await de(), u() && await i.workspace?.life?.share({ app: n, id: s });
  }), q = a("section", { class: "org-profile" });
  let Re;
  function et(e) {
    if (!e.length) return;
    const t = a("div", { class: "org-profile-links org-related" }, a("h3", { text: "Linked items" }));
    for (const o of e) t.append(O(M.get(o.app + ":" + o.id) || o.app[0].toUpperCase() + o.app.slice(1), () => o.app === "files" ? i.workspace?.openReference(o) : i.nav.go(ue(o))));
    q.append(t);
  }
  let Je = [], Ve = !1;
  function $e() {
    const e = /* @__PURE__ */ new Map(), t = (l, I, U, Ae) => {
      const ye = l.app + ":" + l.id, at = I || M.get(ye) || { chats: "Conversation", files: "Linked file", mail: "Conversation", notes: "Linked note", calendar: "Linked event" }[l.app] || l.app;
      e.set(ye, { ...l, label: at, at: U, detail: Ae });
    };
    for (const l of d) t(l, l.app === "chats" && L?.(l.id)?.name);
    for (const l of Je) {
      const I = l.kind === "calendar" ? l.allDay ? +/* @__PURE__ */ new Date(l.startDate + "T00:00:00") : l.start : l.updatedAt;
      t({ app: l.kind, id: l.id }, l.title, I, l.allDay ? "All day" : "");
    }
    const o = a("section", { class: "org-timeline" }, a("h3", { text: "Together" })), c = (l, I) => {
      if (I.length) {
        o.append(a("h4", { text: l }));
        for (const U of I) {
          const Ae = { mail: "Mail", chats: "Chats", calendar: "Calendar", notes: "Notes", files: "Files" }[U.app] || U.app, ye = Number.isFinite(U.at) ? new Date(U.at).toLocaleString(void 0, {
            day: "numeric",
            month: "short",
            year: "numeric",
            ...!U.detail && U.app === "calendar" ? { hour: "2-digit", minute: "2-digit" } : {}
          }) : "";
          o.append(m.row({
            title: U.label,
            sub: [Ae, ye, U.detail].filter(Boolean).join(" \xB7 "),
            trail: "chevron",
            run: () => {
              u() && (U.app === "files" ? i.workspace?.openReference({ app: "files", id: U.id }) : i.nav.go(ue(U)));
            }
          }));
        }
      }
    }, g = [...e.values()], B = +/* @__PURE__ */ new Date(Ze() + "T00:00:00"), k = (l) => l.app === "calendar" && l.at >= (l.detail ? B : Date.now());
    c("Coming up", g.filter(k).sort((l, I) => l.at - I.at)), c("Notes and past events", g.filter((l) => l.at && !k(l)).sort((l, I) => I.at - l.at)), c("Linked items", g.filter((l) => !l.at)), Ve && o.append(a("p", { class: "org-muted", text: "Some notes or events could not be checked." }));
    const V = ne.value.trim();
    if (V && i.workspace?.contactMail) {
      const l = O("Recent mail", () => i.workspace.contactMail(V, { current: () => u() && o.isConnected && !q.hidden && ne.value.trim() === V }));
      o.append(l);
    }
    o.childElementCount > 1 && q.append(o);
  }
  function Ye() {
    const e = d.find((t) => t.app === "chats");
    Re = e && L?.(e.id)?.handle, Ge(q, i, {
      value: oe(),
      handle: Re,
      saveState: fe,
      edit: { label: "Edit contact", run: () => ve(!0) },
      chat: e ? () => i.nav.go(ue(e)) : null
    }), $e();
  }
  function ve(e) {
    if (P.hidden = !e, q.hidden = e, Ke.hidden = !e, Oe && (Oe.hidden = e), n === "people" && (Be.hidden = !e, e ? Be.prepend(fe) : Ye()), e)
      queueMicrotask(() => {
        u() && i.workspace?.active() && K.focus({ preventScroll: !0 });
      });
    else {
      if (n === "people") return;
      const t = oe(), o = a("div", { class: "org-contact-details" }), c = t.allDay ? /* @__PURE__ */ new Date(t.startDate + "T12:00:00") : new Date(t.start), g = t.allDay ? /* @__PURE__ */ new Date(we(t.endDate, -1) + "T12:00:00") : new Date(t.end);
      o.append(...[a("div", {}, a("small", { text: t.allDay ? "Date" : "Starts" }), a("span", { text: c.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + (t.allDay ? " \xB7 All day" : " \xB7 " + c.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) })), !t.allDay || t.endDate > we(t.startDate, 1) ? a("div", {}, a("small", { text: "Ends" }), a("span", { text: g.toLocaleDateString([], { day: "numeric", month: "long" }) + (t.allDay ? "" : " \xB7 " + g.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) })) : null].filter(Boolean)), t.description && o.append(a("div", {}, a("small", { text: "Details" }), a("span", { text: t.description }))), q.replaceChildren(a("span", { class: "org-empty-icon" }, m.icon("calendar")), a("h2", { text: t.title }), o), et(d);
    }
  }
  const tt = a("div", { class: "org-toolbar org-editor-footer" }, Fe, O("Save a copy to Files", () => {
    if (!K.value.trim()) throw Error("Add a title first.");
    return x({ ...oe(), id: s });
  }), Ne), pe = a("details", { class: n === "people" ? "org-extra org-people-extra" : "org-extra" }, a("summary", { text: n === "notes" ? "Linked items & actions" : "More actions" }));
  if (n === "notes") {
    const e = ie.previousElementSibling;
    pe.append(e, ie);
  }
  if (pe.append(tt), b.replaceChildren(...[Be, q, P, H, ze, n === "calendar" ? O("Prepare invitation", () => $({ ...Se(), id: s })) : null, pe].filter(Boolean)), n === "calendar" && d.some((e) => e.app === "fitness" && /^r-[\w-]{8,64}$/.test(e.id || "")) && i.workspace?.watchesCalendarEvent && i.workspace.watchesCalendarEvent(s).then((e) => {
    e && u() && b.contains(pe) && pe.before(O("Open ride plan in Hive", () => {
      u() && i.nav.go("/hive/#ride-watch");
    }));
  }).catch(() => {
  }), n !== "notes" ? ve(!f.version || h) : q.hidden = !0, n === "people" && f.version) {
    const e = We(i, { prefix: "/api/organise/" });
    Promise.allSettled(["notes", "calendar"].map((t) => e.request("list", { method: "POST", body: { kind: t, related: { app: "people", id: s }, limit: 12 } }))).then((t) => {
      u() && (Ve = t.some((o) => o.status === "rejected" || o.value.cursor), Je = t.flatMap((o) => o.value?.records || []), q.hidden || (q.querySelector(".org-timeline")?.remove(), $e()));
    });
  }
  return te(), queueMicrotask(() => {
    u() && i.workspace?.active() && !P.hidden && (!r.version || n !== "notes") && (K.focus({ preventScroll: !0 }), n === "notes" && K.value === "Untitled note" && K.select());
  }), { status: te, close: Qe, flush: de, dirty: () => h, refreshFriend() {
    if (n !== "people" || !u() || q.hidden) return;
    const e = d.find((t) => t.app === "chats");
    Re !== (e && L?.(e.id)?.handle) && Ye();
  }, destroy() {
    C = !0, clearTimeout(T), b.replaceChildren();
  } };
}
export {
  dt as createEditor,
  ct as openFriendProfile,
  lt as openHiveDraft,
  Ge as renderPersonProfile
};
