// Mail's explicit Atlas actions load only when requested. Every network read
// and native draft still belongs to the initiating account and presentation.
const ID = /^[\w-]{1,64}$/;
const clean = v => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 180) : "";

export async function runAtlas(ctx, action, value, current) {
  const { store, api, logic, fw } = ctx, sdk = fw.workspace;
  if (!current()) return { ok: false, cancelled: true };
  if (action === "ask-atlas") {
    const { id, threadId } = value;
    if (!ID.test(id || "") || id !== threadId) return { ok: false, error: "Choose a conversation in Mail first." };
    const present = () => current() && store.get().threadId === threadId;
    if (!present()) return { ok: false, cancelled: true };
    if (!sdk.handoffs?.can("atlas", "mail-context")) return { ok: false, error: "Atlas is not available in this workspace." };
    const result = await api.thread(id);
    if (!present()) return { ok: false, cancelled: true };
    const thread = result?.thread || result, messages = result?.messages || thread?.messages || [];
    if (thread?.id !== id || thread.trashed || !messages.some(m => ID.test(m.id || "") && !["trash", "drafts"].includes(m.folder))) return { ok: false, error: "That conversation is no longer available." };
    // Only the selected reference crosses the shell. Atlas fetches its bounded
    // context through its authenticated server endpoint when it is attached.
    return sdk.handoffs.send("atlas", "mail-context", { threadId: id, subject: clean(thread.subject) });
  }
  if (action !== "handoff" || value?.kind !== "mail-reply" || !ID.test(value.threadId || "") || !ID.test(value.messageId || "") || typeof value.text !== "string" || !value.text.trim() || value.text.length > 16000) return { ok: false };
  const result = await api.thread(value.threadId);
  if (!current()) return { ok: false, cancelled: true };
  const thread = result?.thread || result, messages = result?.messages || thread?.messages || [];
  if (thread?.id !== value.threadId || !messages.some(m => m.id === value.messageId && !["trash", "drafts"].includes(m.folder))) return { ok: false, error: "The source message is no longer available. Open the conversation in Mail." };
  const meta = await api.meta(value.messageId);
  if (!current()) return { ok: false, cancelled: true };
  if (meta?.id !== value.messageId || ["trash", "drafts"].includes(meta.folder) || meta.threadId !== value.threadId) return { ok: false, error: "The source reply could not be verified. Open the conversation in Mail." };
  // Addresses, quoting and headers are resolved by Mail; Atlas supplies text.
  return { ok: !!(await ctx.open.compose({ ...logic.replyDraft(meta, "reply", store.get().me), text: value.text }, current)), pending: true };
}

// Mail passes the draft to Atlas for this review and retains the editable copy.
// Closing the result cancels any in-flight analysis.
export async function reviewReply(ctx, source, draft, current) {
  const { fw, api, store } = ctx, { ui } = fw;
  const owner = fw.session.user?.id;
  const allowed = () => owner && fw.session.user?.id === owner && !fw.signal?.aborted &&
    store.get().access === "ok" && fw.workspace?.handoffs?.can("atlas", "mail-context") && current();
  if (!allowed() || !draft.trim()) return;
  if (draft.length > 12000) return fw.toast("Atlas can check replies up to 12,000 characters.");
  const cancel = new AbortController();
  const body = ui.el("div", { class: "mc-atlas-review", "aria-busy": "true" },
    ui.el("p", { role: "status", text: "Checking this conversation against your draft…" }));
  const sheet = fw.sheet.open({ sheet: "mail-reply-review", title: "Reply check", body, onClose: () => cancel.abort() });
  const visible = () => allowed() && !cancel.signal.aborted && !sheet.closed;
  try {
    let threadId = source.threadId;
    if (!threadId && ID.test(source.messageId || "")) {
      const meta = await api.meta(source.messageId);
      if (meta.id === source.messageId && !["trash", "drafts"].includes(meta.folder)) threadId = meta.threadId;
    }
    if (!ID.test(threadId || "")) throw new Error();
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("atlas-owner:" + owner));
    const marker = Array.from(new Uint8Array(hash).slice(0, 16), b => b.toString(16).padStart(2, "0")).join("");
    if (!visible()) return;
    const response = await fetch("/atlas/api/project-briefs/reply", {
      method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
      headers: { "Content-Type": "application/json", "X-Inflite": "1", "X-Atlas-Owner": marker },
      signal: AbortSignal.any([cancel.signal, fw.signal, AbortSignal.timeout(20000)].filter(Boolean)),
      body: JSON.stringify({ sources: [{ kind: "mail", id: threadId }], draft, confirm: true }),
    });
    if (!response.ok || response.headers.get("X-Atlas-Owner") !== marker) throw new Error();
    const { coverage, newPromises, partial, limitations } = await response.json();
    if (!Array.isArray(coverage) || !Array.isArray(newPromises)) throw new Error();
    if (!visible()) return;
    const status = { addressed: "Addressed", uncertain: "Check this answer", unanswered: "Unanswered" };
    const rows = coverage.map(item => ui.row({
      title: item.text, sub: item.draftExcerpt ? "In your draft · " + item.draftExcerpt : null,
      value: status[item.status] || status.uncertain,
    }));
    body.replaceChildren(
      ui.label("Questions in this conversation"),
      rows.length ? ui.list(rows) : ui.el("p", { text: "Atlas found no explicit questions in the selected messages." }),
      ui.label("New promises in this draft"),
      newPromises.length ? ui.list(newPromises.map(item => ui.row({ title: item.text, sub: item.due || null })))
        : ui.el("p", { text: "Atlas found no explicit new promises." })
    );
    if (partial) body.append(ui.el("small", { text: "Only part of this conversation was checked." }));
    if (limitations) body.append(ui.el("small", { text: limitations }));
  } catch {
    if (visible()) body.replaceChildren(ui.el("p", { role: "status", text: "Atlas couldn’t check this reply. Your draft is still open in Mail." }));
  } finally {
    body.removeAttribute("aria-busy");
    if (!sheet.closed && !visible()) sheet.close();
  }
}
