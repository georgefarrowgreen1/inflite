import { createSystemClient as V, operationId as B } from "/roof/system-client.js";
import { openOfflineStore as X } from "/roof/offline-store.js";
async function ee(A, u) {
  const m = V(A, { prefix: "/api/organise/" }), h = /* @__PURE__ */ new Map(), n = /* @__PURE__ */ new Map(), c = /* @__PURE__ */ new Map(), R = /* @__PURE__ */ new WeakMap(), D = /* @__PURE__ */ new Set();
  let l = null, M = !1, P = Promise.resolve(), k = 0;
  const b = /* @__PURE__ */ new Map(), T = /* @__PURE__ */ new WeakMap(), p = m.live, f = () => {
    if (p()) for (const e of D) e();
  }, q = (e) => structuredClone(e), S = "A newer draft was kept in another tab. Keep this edit open or copy it before reopening the item.";
  try {
    l = await X(m.owner, { signal: A.signal });
    for (const e of await l.list("organise-" + u)) n.set(e.id, { ...e, state: e.state === "conflict" ? "conflict" : "queued" });
    for (const e of await l.list("organise-form-" + u)) c.set(e.recordId, e);
  } catch {
  }
  if (!p())
    throw l?.close(), new DOMException("Released", "AbortError");
  function j(e) {
    return u !== "notes" || (typeof e.text == "string" && (e.preview = e.text.slice(0, 180)), Array.isArray(e.checklist) && (e.checkCount = e.checklist.length, e.doneCount = e.checklist.filter((t) => t.done).length)), e;
  }
  function L(e) {
    if (!e || !/^[a-f0-9]{32}$/.test(e.id) || e.kind !== u || !Number.isSafeInteger(e.version)) return;
    const t = h.get(e.id);
    if (t && t.version > e.version) return;
    const { matchPreview: r, ...a } = e;
    h.set(e.id, { ...t?.version === e.version ? t : null, ...j(a) }), k++;
  }
  function C(e, t) {
    return b.has(e) || b.set(e, { version: t, editors: /* @__PURE__ */ new Set() }), b.get(e);
  }
  const W = (e, t) => (t && e.version === t.version && T.set(e, C(e.id, t.version)), e), _ = (e) => T.get(e) || { version: e.version || 0 }, w = (e) => {
    const t = n.get(e);
    return t ? W({ ...h.get(e), id: e, kind: u, ...j(q(t.value)), version: t.version, deleted: t.deleted && t.state !== "failed" && t.state !== "conflict", pending: !0, state: t.state, error: t.error, unpersisted: !!t.unpersisted, updatedAt: t.updatedAt }, t) : h.get(e);
  };
  async function $({ q: e = "", cursor: t = null, range: r = null, signal: a } = {}) {
    const s = k, i = r ? { fromDate: r[0], toDate: r[1], ...(await import("./model.js")).rangeTimes(r) } : {}, o = await m.request("list", { method: "POST", signal: a, body: { kind: u, q: e, cursor: t, ...i } });
    if (!p() || a?.aborted) return null;
    for (const d of o.records) L(d);
    f();
    const g = o.records.map((d) => {
      const y = w(d.id);
      return e && d.matchPreview && y?.version === d.version && !y.pending ? { ...y, matchPreview: d.matchPreview } : y;
    });
    return { ...o, records: g, start: s };
  }
  async function z(e) {
    if (n.get(e)?.deleted) {
      const r = w(e);
      if (r.deleted) throw Error("This item is being deleted.");
      return r;
    }
    if (c.has(e)) {
      const r = c.get(e);
      return W({ id: e, kind: u, ...q(r.value), version: r.version, formDraft: !0 }, n.get(e));
    }
    if (n.has(e)) return w(e);
    const t = await m.request("record", { query: { kind: u, id: e } });
    return p() && L(t.record), n.has(e) ? w(e) : t.record;
  }
  async function x(e, t) {
    if (!l) throw Error("Private device storage is unavailable. Keep this page open and try again.");
    const r = B();
    return await l.put({ ...e, journalStamp: r }, t) ? (e.journalStamp = r, !0) : !1;
  }
  async function E(e, t) {
    return await x(t, e) ? (n.set(t.id, t), !0) : (n.set(e.id, { ...e, state: "conflict", error: S, unpersisted: !0 }), !1);
  }
  function v(e) {
    const t = P.catch(() => {
    }).then(() => {
      if (!p()) throw new DOMException("Released", "AbortError");
      return e();
    });
    return P = t, t;
  }
  async function K(e, t, { version: r = 0, deleted: a = !1, editorBase: s } = {}) {
    if (!p()) throw new DOMException("Released", "AbortError");
    const i = n.get(e)?.operation;
    return v(async () => {
      const o = n.get(e), g = i?.version === r ? R.get(i) : null, d = { ...o, id: e, kind: "organise-" + u, version: o?.version ?? g ?? r, value: q(t), deleted: a, revision: (o?.revision || 0) + 1, updatedAt: Date.now(), state: o?.state === "conflict" ? "conflict" : "queued", error: o?.state === "conflict" ? o.error : "", operation: o?.operation || null, unpersisted: !1 };
      if (o?.state === "failed" && o.status >= 400 && o.status < 500 && ![408, 429].includes(o.status) && (d.operation = null), !await x(d, o ?? null))
        throw n.set(e, { ...d, state: "conflict", error: S, unpersisted: !0 }), f(), Error(S);
      if (p()) {
        const y = C(e, d.version);
        s && y !== s && y.editors.add(s), n.set(e, d), k++, f(), queueMicrotask(I);
      }
      return w(e);
    });
  }
  async function I() {
    if (!(M || !p() || navigator.onLine === !1)) {
      M = !0;
      try {
        for (const [e] of n)
          for (; p() && navigator.onLine !== !1; ) {
            let t = n.get(e);
            if (!t || t.state !== "queued") break;
            try {
              const r = await v(async () => {
                if (t = n.get(e), !t || t.state !== "queued") return null;
                if (!t.operation) {
                  const s = { ...t, operation: { operationId: B(), version: t.version, value: q(t.value), deleted: t.deleted, revision: t.revision } };
                  if (!await E(t, s)) return null;
                  t = s;
                }
                return t.state = "saving", f(), t.operation;
              });
              if (!r) break;
              const a = await m.request("record", { method: "PUT", body: { kind: u, id: e, version: r.version, operationId: r.operationId, value: r.value, deleted: r.deleted } });
              await v(async () => {
                if (!p()) return;
                L(a.record), R.set(r, a.record.version);
                const s = C(e, r.version);
                s.version = a.record.version;
                for (const g of s.editors) g.version = s.version;
                const i = c.get(e);
                if (r.deleted && i)
                  await l.remove(i.id, i), c.delete(e);
                else if (i && i.version === r.version) {
                  const g = { ...i, version: a.record.version };
                  await x(g, i) && c.set(e, g);
                }
                window.dispatchEvent(new CustomEvent("inflite:organise-change", { detail: { owner: m.owner, kind: u } }));
                const o = n.get(e);
                o && (o.revision === r.revision ? (await l.remove(e, o), n.delete(e), b.delete(e)) : await E(o, { ...o, version: a.record.version, operation: null, state: "queued", error: "" }), f());
              });
            } catch (r) {
              if (!p() || !await v(async () => {
                const s = n.get(e);
                if (!s) return !1;
                if ([400, 422].includes(r.status) && s.operation && s.revision > s.operation.revision) {
                  const o = await E(s, { ...s, operation: null, state: "queued", error: "" });
                  return f(), o;
                }
                const i = { ...s, state: [409, 410].includes(r.status) ? "conflict" : "failed", status: r.status || 0, error: r.message || "Retry when connected." };
                return await E(s, i), f(), !1;
              }).catch(() => !1)) break;
            }
          }
      } finally {
        M = !1, f();
      }
    }
  }
  async function N(e) {
    await v(async () => {
      const t = n.get(e);
      !t || t.state === "conflict" || (await E(t, { ...t, state: "queued", error: "" }), f());
    }), I();
  }
  async function U(e, t) {
    await v(async () => {
      const r = n.get(e);
      if (t && (!t.current() || r !== t.row || c.get(e) !== t.form)) return;
      if (r?.state === "saving") throw Error("Wait for the current save.");
      r && await l?.remove(e, r);
      const a = c.get(e);
      a && (await l?.remove(a.id, a), c.delete(e)), n.delete(e), b.delete(e), f();
    });
  }
  async function F(e, t, r) {
    const a = { row: n.get(e), form: c.get(e), current: r }, s = B(), i = " (copy)", o = t.title.length + i.length <= 160 ? t.title + i : t.title;
    return await K(s, { ...t, title: o }, { version: 0 }), await U(e, a), s;
  }
  const G = () => {
    for (const e of n.values()) e.state === "failed" && (!e.status || e.status >= 500 || [408, 429].includes(e.status)) && N(e.id).catch(() => {
    });
    I();
  };
  window.addEventListener("online", G, { signal: A.signal }), A.signal.addEventListener("abort", () => {
    l?.close(), h.clear(), n.clear(), b.clear(), c.clear(), D.clear();
  }, { once: !0 }), queueMicrotask(I);
  async function H(e, t, r) {
    return v(async () => {
      const a = { id: "form:" + e, recordId: e, kind: "organise-form-" + u, value: q(t), version: r, updatedAt: Date.now() };
      if (!await x(a, c.get(e) ?? null)) throw Error(S);
      c.set(e, a), f();
    });
  }
  async function J(e) {
    return v(async () => {
      const t = c.get(e);
      t && await l?.remove("form:" + e, t), c.delete(e), f();
    });
  }
  const O = () => [...n.values()].filter((e) => e.unpersisted).length;
  async function Q() {
    try {
      await P;
    } catch (e) {
      if (!O()) throw e;
    }
    return { lost: O() };
  }
  return { list: $, get: z, save: K, retry: N, discard: U, copy: F, view: w, editBase: _, keepForm: H, dropForm: J, localForms: () => [...c.values()].filter((e) => !n.get(e.recordId)?.deleted).map((e) => ({ id: e.recordId, kind: u, ...q(e.value), version: e.version, formDraft: !0, updatedAt: e.updatedAt })), ready: () => !!l, subscribe(e) {
    return D.add(e), () => D.delete(e);
  }, pending: () => [...n.keys()].map(w), snapshot: () => [.../* @__PURE__ */ new Set([...h.keys(), ...n.keys()])].map(w).filter((e) => !e.deleted), busy: () => M || O() > 0, flush: Q, remote: async (e) => (await m.request("record", { query: { kind: u, id: e } })).record };
}
export {
  ee as createStore
};
