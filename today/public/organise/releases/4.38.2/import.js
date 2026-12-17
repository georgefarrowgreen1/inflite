import { operationId as w } from "/roof/system-client.js";
import { checkContact as N } from "./model.js";
function I(o) {
  if (typeof o != "string" || o.length > 512 * 1024) throw Error("Choose a contacts file smaller than 512 KB.");
  const v = o.replace(/\r\n[ \t]|\n[ \t]/g, "").split(/\r?\n/), l = [];
  let t = null;
  const p = (e) => e.replace(/\\[nN]/g, `
`).replace(/\\([,;\\])/g, "$1");
  for (const e of v) {
    if (/^BEGIN:VCARD$/i.test(e)) {
      t = { title: "", email: "", phone: "", organisation: "", details: "", links: [] };
      continue;
    }
    if (/^END:VCARD$/i.test(e)) {
      if (t?.title.trim()) {
        if (l.length >= 100) throw Error("Import up to 100 contacts at a time.");
        try {
          N(t);
        } catch (s) {
          throw Error("Contact " + (l.length + 1) + " \xB7 " + s.message);
        }
        l.push(t);
      }
      t = null;
      continue;
    }
    if (!t) continue;
    const a = e.indexOf(":");
    if (a < 0) continue;
    const u = e.slice(0, a), n = u.split(";")[0].replace(/^.*\./, "").toUpperCase(), i = p(e.slice(a + 1));
    if (["FN", "N", "EMAIL", "TEL", "ORG", "NOTE"].includes(n)) {
      if (/ENCODING|CHARSET/i.test(u)) throw Error("Export this file as UTF-8 vCard 3.0 or 4.0, then try again.");
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(i)) throw Error("This file contains unsupported characters.");
      n === "FN" && (t.title = i.trim().slice(0, 160)), n === "N" && !t.title && (t.title = i.split(";").filter(Boolean).reverse().join(" ").trim().slice(0, 160)), n === "EMAIL" && !t.email && (t.email = i.trim()), n === "TEL" && !t.phone && (t.phone = i.trim().replace(/^tel:/i, "").trim()), n === "ORG" && (t.organisation = i.replace(/;/g, " \xB7 ").slice(0, 160)), n === "NOTE" && (t.details = i.slice(0, 4e3));
    }
  }
  if (!l.length) throw Error("No named contacts found. Choose a .vcf contacts file.");
  return l;
}
function O({ F: o, store: v, onImported: l }) {
  const { el: t } = o.ui, p = o.signal;
  let e = [], a = 0, u = !1, n = !1;
  const i = o.session.view?.user?.id || o.session.user?.id, s = () => !u && !p.aborted && !E?.closed && !E?.el.classList.contains("closing") && (o.session.view?.user?.id || o.session.user?.id) === i, h = t("input", { type: "file", accept: ".vcf,text/vcard,text/x-vcard", "aria-label": "Contacts file" }), f = t("p", { class: "org-status", role: "status" }), C = t("div", { class: "org-import-preview" }), d = o.ui.btn("Import contacts", { primary: !0, run: async () => {
    if (n || !e.length || !s()) return;
    n = !0, h.disabled = !0, d.disabled = !0;
    let c = 0;
    const m = e.length, g = [...e];
    try {
      for (const r of g) {
        if (!s()) break;
        await v.save(w(), r, { version: 0 }), e.shift(), c++, f.textContent = c + " of " + m + " kept";
      }
      s() && (f.textContent = c + " contacts added. Pending changes sync when connected.", e = [], l(), o.toast(c + " contacts added"));
    } catch (r) {
      s() && (f.textContent = r.message + " \xB7 " + c + " contacts were kept. You can retry the remaining contacts.");
    } finally {
      n = !1, s() && (h.disabled = !1, d.disabled = !e.length);
    }
  } });
  d.disabled = !0;
  const b = t("section", { class: "org" }, t("p", { class: "org-muted", text: "Choose a vCard (.vcf) file. Review the contacts before adding them. Only the first email and phone number for each contact are imported." }), t("label", { class: "org-field" }, t("span", { text: "Contacts file" }), h), f, C, d);
  function y() {
    u = !0, a++, e = [], p.removeEventListener("abort", x);
  }
  const x = () => E.now(), E = o.sheet.open({ sheet: "people-import", title: "Import contacts", body: b, onClose: y });
  h.addEventListener("change", async () => {
    const c = ++a;
    e = [], f.textContent = "", C.replaceChildren(), d.disabled = !0;
    const m = h.files?.[0];
    if (m)
      try {
        if (m.size > 512 * 1024) throw Error("Choose a contacts file smaller than 512 KB.");
        const g = await m.text();
        if (!s() || c !== a) return;
        e = I(g), f.textContent = e.length + " contacts ready to import. Existing contacts stay as they are.";
        for (const r of e) C.append(t("div", { class: "org-import-contact" }, o.ui.avatar(r.title), t("span", {}, t("strong", { text: r.title }), t("small", { class: "org-muted", text: r.email || r.phone || r.organisation }))));
        d.disabled = !1;
      } catch (g) {
        s() && c === a && (f.textContent = g.message);
      }
  }), p.addEventListener("abort", x, { once: !0 });
}
export {
  O as openImport,
  I as parseContacts
};
