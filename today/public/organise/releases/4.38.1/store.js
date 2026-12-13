import { onConnectionResume as Y } from "/roof/tasks.js";
import { createSystemClient as Z, operationId as j } from "/roof/system-client.js";
import { openOfflineStore as ee } from "/roof/offline-store.js";
const B = (w) => w?.state === "failed" && w.status >= 400 && w.status < 500 && ![408, 429].includes(w.status);
async function oe(w, u) {
  const y = Z(w, { prefix: "/api/organise/" }), b = /* @__PURE__ */ new Map(), n = /* @__PURE__ */ new Map(), c = /* @__PURE__ */ new Map(), T = /* @__PURE__ */ new WeakMap(), D = /* @__PURE__ */ new Set();
  let f = null, S = !1, I = !1, P = Promise.resolve(), C = 0;
  const q = /* @__PURE__ */ new Map(), W = /* @__PURE__ */ new WeakMap(), p = y.live, l = () => {
    if (p()) for (const e of D) e();
  }, E = (e) => structuredClone(e), k = "A newer draft was kept in another tab. Keep this edit open or copy it before reopening the item.";
  try {
    f = await ee(y.owner, { signal: w.signal });
    for (const e of await f.list("organise-" + u)) n.set(e.id, { ...e, state: e.state === "conflict" || B(e) ? e.state : "queued" });
    for (const e of await f.list("organise-form-" + u)) c.set(e.recordId, e);
  } catch {
  }
  if (!p())
    throw f?.close(), new DOMException("Released", "AbortError");
  function K(e) {
    return u !== "notes" || (typeof e.text == "string" && (e.preview = e.text.slice(0, 180)), Array.isArray(e.checklist) && (e.checkCount = e.checklist.length, e.doneCount = e.checklist.filter((t) => t.done).length)), e;
  }
  function L(e) {
    if (!e || !/^[a-f0-9]{32}$/.test(e.id) || e.kind !== u || !Number.isSafeInteger(e.version)) return;
    const t = b.get(e.id);
    if (t && t.version > e.version) return;
    const { matchPreview: r, ...a } = e;
    b.set(e.id, { ...t?.version === e.version ? t : null, ...K(a) }), C++;
  }
  function O(e, t) {
    return q.has(e) || q.set(e, { version: t, editors: /* @__PURE__ */ new Set() }), q.get(e);
  }
  const N = (e, t) => (t && e.version === t.version && W.set(e, O(e.id, t.version)), e), z = (e) => W.get(e) || { version: e.version || 0 }, v = (e) => {
    const t = n.get(e);
    return t ? N({ ...b.get(e), id: e, kind: u, ...K(E(t.value)), version: t.version, deleted: t.deleted && t.state !== "failed" && t.state !== "conflict", pending: !0, state: t.state, error: t.error, unpersisted: !!t.unpersisted, updatedAt: t.updatedAt }, t) : b.get(e);
  };
  async function F({ q: e = "", cursor: t = null, range: r = null, signal: a } = {}) {
    const o = C, i = r ? { fromDate: r[0], toDate: r[1], ...(await import("./model.js")).rangeTimes(r) } : {}, s = await y.request("list", { method: "POST", signal: a, body: { kind: u, q: e, cursor: t, ...i } });
    if (!p() || a?.aborted) return null;
    for (const d of s.records) L(d);
    l();
    const m = s.records.map((d) => {
      const h = v(d.id);
      return e && d.matchPreview && h?.version === d.version && !h.pending ? { ...h, matchPreview: d.matchPreview } : h;
    });
    return { ...s, records: m, start: o };
  }
  async function G(e) {
    if (n.get(e)?.deleted) {
      const r = v(e);
      if (r.deleted) throw Error("This item is being deleted.");
      return r;
    }
    if (c.has(e)) {
      const r = c.get(e);
      return N({ id: e, kind: u, ...E(r.value), version: r.version, formDraft: !0 }, n.get(e));
    }
    if (n.has(e)) return v(e);
    const t = await y.request("record", { query: { kind: u, id: e } });
    return p() && L(t.record), n.has(e) ? v(e) : t.record;
  }
  async function x(e, t) {
    if (!f) throw Error("Private device storage is unavailable. Keep this page open and try again.");
    const r = j();
    return await f.put({ ...e, journalStamp: r }, t) ? (e.journalStamp = r, !0) : !1;
  }
  async function A(e, t) {
    return await x(t, e) ? (n.set(t.id, t), !0) : (n.set(e.id, { ...e, state: "conflict", error: k, unpersisted: !0 }), !1);
  }
  function g(e) {
    const t = P.catch(() => {
    }).then(() => {
      if (!p()) throw new DOMException("Released", "AbortError");
      return e();
    });
    return P = t, t;
  }
  async function U(e, t, { version: r = 0, deleted: a = !1, editorBase: o } = {}) {
    if (!p()) throw new DOMException("Released", "AbortError");
    const i = n.get(e)?.operation;
    return g(async () => {
      const s = n.get(e), m = i?.version === r ? T.get(i) : null, d = { ...s, id: e, kind: "organise-" + u, version: s?.version ?? m ?? r, value: E(t), deleted: a, revision: (s?.revision || 0) + 1, updatedAt: Date.now(), state: s?.state === "conflict" ? "conflict" : "queued", error: s?.state === "conflict" ? s.error : "", operation: s?.operation || null, unpersisted: !1 };
      if (B(s) && (d.operation = null), !await x(d, s ?? null))
        throw n.set(e, { ...d, state: "conflict", error: k, unpersisted: !0 }), l(), Error(k);
      if (p()) {
        const h = O(e, d.version);
        o && h !== o && h.editors.add(o), n.set(e, d), C++, l(), queueMicrotask(M);
      }
      return v(e);
    });
  }
  async function M() {
    if (!(!p() || navigator.onLine === !1)) {
      if (S) {
        I = !0;
        return;
      }
      S = !0, I = !1;
      try {
        for (const [e] of n)
          for (; p() && navigator.onLine !== !1; ) {
            let t = n.get(e);
            if (!t || t.state !== "queued") break;
            try {
              const r = await g(async () => {
                if (t = n.get(e), !t || t.state !== "queued") return null;
                if (!t.operation) {
                  const o = { ...t, operation: { operationId: j(), version: t.version, value: E(t.value), deleted: t.deleted, revision: t.revision } };
                  if (!await A(t, o)) return null;
                  t = o;
                }
                return t.state = "saving", l(), t.operation;
              });
              if (!r) break;
              const a = await y.request("record", { method: "PUT", body: { kind: u, id: e, version: r.version, operationId: r.operationId, value: r.value, deleted: r.deleted } });
              await g(async () => {
                if (!p()) return;
                L(a.record), T.set(r, a.record.version);
                const o = O(e, r.version);
                o.version = a.record.version;
                for (const m of o.editors) m.version = o.version;
                const i = c.get(e);
                if (r.deleted && i)
                  await f.remove(i.id, i), c.delete(e);
                else if (i && i.version === r.version) {
                  const m = { ...i, version: a.record.version };
                  await x(m, i) && c.set(e, m);
                }
                window.dispatchEvent(new CustomEvent("inflite:organise-change", { detail: { owner: y.owner, kind: u } }));
                const s = n.get(e);
                s && (s.revision === r.revision ? (await f.remove(e, s), n.delete(e), q.delete(e)) : await A(s, { ...s, version: a.record.version, operation: null, state: "queued", error: "" }), l());
              });
            } catch (r) {
              if (!p() || !await g(async () => {
                const o = n.get(e);
                if (!o) return !1;
                if ([400, 422].includes(r.status) && o.operation && o.revision > o.operation.revision) {
                  const s = await A(o, { ...o, operation: null, state: "queued", error: "" });
                  return l(), s;
                }
                const i = { ...o, state: [409, 410].includes(r.status) ? "conflict" : "failed", status: r.status || 0, error: r.message || "Retry when connected." };
                return await A(o, i), l(), !1;
              }).catch(() => !1)) break;
            }
          }
      } finally {
        S = !1, l(), I && queueMicrotask(M);
      }
    }
  }
  async function _(e) {
    await g(async () => {
      const t = n.get(e);
      !t || t.state === "conflict" || (await A(t, { ...t, state: "queued", error: "" }), l());
    }), M();
  }
  async function $(e, t) {
    await g(async () => {
      const r = n.get(e);
      if (t && (!t.current() || r !== t.row || c.get(e) !== t.form)) return;
      if (r?.state === "saving") throw Error("Wait for the current save.");
      r && await f?.remove(e, r);
      const a = c.get(e);
      a && (await f?.remove(a.id, a), c.delete(e)), n.delete(e), q.delete(e), l();
    });
  }
  async function H(e, t, r) {
    const a = { row: n.get(e), form: c.get(e), current: r }, o = j(), i = " (copy)", s = t.title.length + i.length <= 160 ? t.title + i : t.title;
    return await U(o, { ...t, title: s }, { version: 0 }), await $(e, a), o;
  }
  const J = () => {
    for (const e of n.values()) e.state === "failed" && !B(e) && _(e.id).catch(() => {
    });
    M();
  };
  Y(w.signal, J), w.signal.addEventListener("abort", () => {
    f?.close(), b.clear(), n.clear(), q.clear(), c.clear(), D.clear();
  }, { once: !0 }), queueMicrotask(M);
  async function Q(e, t, r) {
    return g(async () => {
      const a = { id: "form:" + e, recordId: e, kind: "organise-form-" + u, value: E(t), version: r, updatedAt: Date.now() };
      if (!await x(a, c.get(e) ?? null)) throw Error(k);
      c.set(e, a), l();
    });
  }
  async function V(e) {
    return g(async () => {
      const t = c.get(e);
      t && await f?.remove("form:" + e, t), c.delete(e), l();
    });
  }
  const R = () => [...n.values()].filter((e) => e.unpersisted).length;
  async function X() {
    try {
      await P;
    } catch (e) {
      if (!R()) throw e;
    }
    return { lost: R() };
  }
  return { list: F, get: G, save: U, retry: _, discard: $, copy: H, view: v, editBase: z, keepForm: Q, dropForm: V, localForms: () => [...c.values()].filter((e) => !n.get(e.recordId)?.deleted).map((e) => ({ id: e.recordId, kind: u, ...E(e.value), version: e.version, formDraft: !0, updatedAt: e.updatedAt })), ready: () => !!f, subscribe(e) {
    return D.add(e), () => D.delete(e);
  }, pending: () => [...n.keys()].map(v), snapshot: () => [.../* @__PURE__ */ new Set([...b.keys(), ...n.keys()])].map(v).filter((e) => !e.deleted), busy: () => S || R() > 0, flush: X, remote: async (e) => (await y.request("record", { query: { kind: u, id: e } })).record };
}
export {
  oe as createStore
};
