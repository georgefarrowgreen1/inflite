import { operationId as w } from "/roof/system-client.js";
function N(s) {
  if (typeof s != "string" || s.length > 512 * 1024) throw Error("Choose a contacts file smaller than 512 KB.");
  const v = s.replace(/\r\n[ \t]|\n[ \t]/g, "").split(/\r?\n/), l = [];
  let t = null;
  const p = (e) => e.replace(/\\[nN]/g, `
`).replace(/\\([,;\\])/g, "$1");
  for (const e of v) {
    if (/^BEGIN:VCARD$/i.test(e)) {
      t = { title: "", email: "", phone: "", organisation: "", details: "", links: [] };
      continue;
    }
    if (/^END:VCARD$/i.test(e)) {
      if (t?.title.trim() && l.push(t), t = null, l.length > 100) throw Error("Import up to 100 contacts at a time.");
      continue;
    }
    if (!t) continue;
    const a = e.indexOf(":");
    if (a < 0) continue;
    const u = e.slice(0, a), o = u.split(";")[0].replace(/^.*\./, "").toUpperCase(), n = p(e.slice(a + 1));
    if (["FN", "N", "EMAIL", "TEL", "ORG", "NOTE"].includes(o)) {
      if (/ENCODING|CHARSET/i.test(u)) throw Error("Export this file as UTF-8 vCard 3.0 or 4.0, then try again.");
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(n)) throw Error("This file contains unsupported characters.");
      o === "FN" && (t.title = n.trim().slice(0, 160)), o === "N" && !t.title && (t.title = n.split(";").filter(Boolean).reverse().join(" ").trim().slice(0, 160)), o === "EMAIL" && !t.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(n) && n.length <= 254 && (t.email = n), o === "TEL" && !t.phone && (t.phone = n.replace(/^tel:/i, "").slice(0, 40)), o === "ORG" && (t.organisation = n.replace(/;/g, " \xB7 ").slice(0, 160)), o === "NOTE" && (t.details = n.slice(0, 4e3));
    }
  }
  if (!l.length) throw Error("No named contacts found. Choose a .vcf contacts file.");
  return l;
}
function L({ F: s, store: v, onImported: l }) {
  const { el: t } = s.ui, p = s.signal;
  let e = [], a = 0, u = !1, o = !1;
  const n = s.session.view?.user?.id || s.session.user?.id, c = () => !u && !p.aborted && !E?.closed && !E?.el.classList.contains("closing") && (s.session.view?.user?.id || s.session.user?.id) === n, h = t("input", { type: "file", accept: ".vcf,text/vcard,text/x-vcard", "aria-label": "Contacts file" }), f = t("p", { class: "org-status", role: "status" }), C = t("div", { class: "org-import-preview" }), d = s.ui.btn("Import contacts", { primary: !0, run: async () => {
    if (o || !e.length || !c()) return;
    o = !0, h.disabled = !0, d.disabled = !0;
    let r = 0;
    const g = e.length, m = [...e];
    try {
      for (const i of m) {
        if (!c()) break;
        await v.save(w(), i, { version: 0 }), e.shift(), r++, f.textContent = r + " of " + g + " kept";
      }
      c() && (f.textContent = r + " contacts added. Pending changes sync when connected.", e = [], l(), s.toast(r + " contacts added"));
    } catch (i) {
      c() && (f.textContent = i.message + " \xB7 " + r + " contacts were kept. You can retry the remaining contacts.");
    } finally {
      o = !1, c() && (h.disabled = !1, d.disabled = !e.length);
    }
  } });
  d.disabled = !0;
  const b = t("section", { class: "org" }, t("p", { class: "org-muted", text: "Choose a vCard (.vcf) file. Review the contacts, then add them to your private address book." }), t("label", { class: "org-field" }, t("span", { text: "Contacts file" }), h), f, C, d);
  function y() {
    u = !0, a++, e = [], p.removeEventListener("abort", x);
  }
  const x = () => E.now(), E = s.sheet.open({ sheet: "people-import", title: "Import contacts", body: b, onClose: y });
  h.addEventListener("change", async () => {
    const r = ++a;
    e = [], C.replaceChildren(), d.disabled = !0;
    const g = h.files?.[0];
    if (g)
      try {
        if (g.size > 512 * 1024) throw Error("Choose a contacts file smaller than 512 KB.");
        const m = await g.text();
        if (!c() || r !== a) return;
        e = N(m), f.textContent = e.length + " contacts ready to import. Existing contacts stay as they are.";
        for (const i of e) C.append(t("div", { class: "org-import-contact" }, s.ui.avatar(i.title), t("span", {}, t("strong", { text: i.title }), t("small", { class: "org-muted", text: i.email || i.phone || i.organisation }))));
        d.disabled = !1;
      } catch (m) {
        c() && r === a && (f.textContent = m.message);
      }
  }), p.addEventListener("abort", x, { once: !0 });
}
export {
  L as openImport,
  N as parseContacts
};
