import { operationId as N } from "/roof/system-client.js";
import { checkContact as y } from "./model.js";
function I(o) {
  if (typeof o != "string" || o.length > 512 * 1024) throw Error("Choose a contacts file smaller than 512 KB.");
  const v = o.replace(/\r\n[ \t]|\n[ \t]/g, "").split(/\r?\n/), f = [];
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
        if (f.length >= 100) throw Error("Import up to 100 contacts at a time.");
        try {
          y(t);
        } catch (n) {
          throw Error("Contact " + (f.length + 1) + " \xB7 " + n.message);
        }
        f.push(t);
      }
      t = null;
      continue;
    }
    if (!t) continue;
    const a = e.indexOf(":");
    if (a < 0) continue;
    const h = e.slice(0, a), i = h.split(";")[0].replace(/^.*\./, "").toUpperCase(), s = p(e.slice(a + 1));
    if (["FN", "N", "EMAIL", "TEL", "ORG", "NOTE"].includes(i)) {
      if (/ENCODING|CHARSET/i.test(h)) throw Error("Export this file as UTF-8 vCard 3.0 or 4.0, then try again.");
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(s)) throw Error("This file contains unsupported characters.");
      if (i === "FN" && (t.title = s.trim().slice(0, 160)), i === "N" && !t.title && (t.title = s.split(";").filter(Boolean).reverse().join(" ").trim().slice(0, 160)), i === "EMAIL" || i === "TEL") {
        const n = i === "EMAIL" ? "email" : "phone", c = n === "email" ? s.trim() : s.trim().replace(/^tel:/i, "").trim();
        if (!c) continue;
        if (t[n])
          try {
            y({ [n]: t[n] });
            continue;
          } catch {
          }
        t[n] = c;
      }
      i === "ORG" && (t.organisation = s.replace(/;/g, " \xB7 ").slice(0, 160)), i === "NOTE" && (t.details = s.slice(0, 4e3));
    }
  }
  if (!f.length) throw Error("No named contacts found. Choose a .vcf contacts file.");
  return f;
}
function O({ F: o, store: v, onImported: f }) {
  const { el: t } = o.ui, p = o.signal;
  let e = [], a = 0, h = !1, i = !1;
  const s = o.session.view?.user?.id || o.session.user?.id, n = () => !h && !p.aborted && !E?.closed && !E?.el.classList.contains("closing") && (o.session.view?.user?.id || o.session.user?.id) === s, c = t("input", { type: "file", accept: ".vcf,text/vcard,text/x-vcard", "aria-label": "Contacts file" }), d = t("p", { class: "org-status", role: "status" }), C = t("div", { class: "org-import-preview" }), u = o.ui.btn("Import contacts", { primary: !0, run: async () => {
    if (i || !e.length || !n()) return;
    i = !0, c.disabled = !0, u.disabled = !0;
    let l = 0;
    const m = e.length, g = [...e];
    try {
      for (const r of g) {
        if (!n()) break;
        await v.save(N(), r, { version: 0 }), e.shift(), l++, d.textContent = l + " of " + m + " kept";
      }
      n() && (d.textContent = l + " contacts added. Pending changes sync when connected.", e = [], f(), o.toast(l + " contacts added"));
    } catch (r) {
      n() && (d.textContent = r.message + " \xB7 " + l + " contacts were kept. You can retry the remaining contacts.");
    } finally {
      i = !1, n() && (c.disabled = !1, u.disabled = !e.length);
    }
  } });
  u.disabled = !0;
  const b = t("section", { class: "org" }, t("p", { class: "org-muted", text: "Choose a vCard (.vcf) file. Review the contacts before adding them. Only the first email and phone number for each contact are imported." }), t("label", { class: "org-field" }, t("span", { text: "Contacts file" }), c), d, C, u);
  function w() {
    h = !0, a++, e = [], p.removeEventListener("abort", x);
  }
  const x = () => E.now(), E = o.sheet.open({ sheet: "people-import", title: "Import contacts", body: b, onClose: w });
  c.addEventListener("change", async () => {
    const l = ++a;
    e = [], d.textContent = "", C.replaceChildren(), u.disabled = !0;
    const m = c.files?.[0];
    if (m)
      try {
        if (m.size > 512 * 1024) throw Error("Choose a contacts file smaller than 512 KB.");
        const g = await m.text();
        if (!n() || l !== a) return;
        e = I(g), d.textContent = e.length + " contacts ready to import. Existing contacts stay as they are.";
        for (const r of e) C.append(t("div", { class: "org-import-contact" }, o.ui.avatar(r.title), t("span", {}, t("strong", { text: r.title }), t("small", { class: "org-muted", text: r.email || r.phone || r.organisation }))));
        u.disabled = !1;
      } catch (g) {
        n() && l === a && (d.textContent = g.message);
      }
  }), p.addEventListener("abort", x, { once: !0 });
}
export {
  O as openImport,
  I as parseContacts
};
